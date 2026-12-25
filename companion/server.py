"""To-do Calendar companion for the PC (Python 3.8+, standard library only).

- Runs the app in a PC browser:           http://localhost:8787
- Lets the phone use the PC's Ollama:     POST /api/chat
- Copies a small Ollama model to the phone: GET /api/model?name=...
- Syncs tasks between phone and PC:       POST /api/sync

Phone requests must carry the key shown at start-up in the X-Key header. Requests from this PC
itself (localhost) need no key. Ollama stays on localhost: the phone never reaches it directly.

Usage:  python server.py [--host 0.0.0.0] [--port 8787]
"""
import argparse
import hmac
import json
import mimetypes
import os
import secrets
import socket
import struct
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / 'assets'
DATA = HERE / 'data'
CONFIG = HERE / 'config.json'
OLLAMA = os.environ.get('OLLAMA_URL', 'http://127.0.0.1:11434')
MODELS_DIR = Path(os.environ.get('OLLAMA_MODELS') or Path.home() / '.ollama' / 'models')
PHONE_ARCHS = {'gemma3', 'gemma2', 'qwen35', 'qwen3', 'qwen2', 'llama', 'phi3', 'smollm3'}
PHONE_MAX_BYTES = 3_500_000_000
KHMER_MODELS = ('qwen3.5:2b', 'qwen3.5:4b', 'qwen3.5:9b')
MAX_BODY = 25_000_000

lock = threading.Lock()


def load_config():
    try:
        cfg = json.loads(CONFIG.read_text('utf-8'))
    except (OSError, ValueError):
        cfg = {}
    if not cfg.get('key'):
        cfg['key'] = secrets.token_urlsafe(9)
        CONFIG.write_text(json.dumps(cfg, indent=1), 'utf-8')
    return cfg


def lan_ips():
    ips = set()
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('10.255.255.255', 1))
        ips.add(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    return sorted(ip for ip in ips if not ip.startswith('127.'))


# ---------- Ollama ----------
def ollama_up():
    try:
        with urllib.request.urlopen(OLLAMA + '/api/version', timeout=2) as r:
            return r.status == 200
    except (urllib.error.URLError, OSError):
        return False


def ensure_ollama():
    if ollama_up():
        return True
    try:
        flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
        subprocess.Popen(['ollama', 'serve'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=flags)
    except OSError:
        return False
    for _ in range(20):
        time.sleep(0.5)
        if ollama_up():
            return True
    return False


def ollama_models():
    try:
        with urllib.request.urlopen(OLLAMA + '/api/tags', timeout=3) as r:
            return sorted(m['name'] for m in json.load(r).get('models', []))
    except (urllib.error.URLError, OSError, ValueError):
        return []


def gguf_arch(path):
    """Reads general.architecture from a GGUF header, or None."""
    try:
        with open(path, 'rb') as f:
            if f.read(4) != b'GGUF':
                return None
            f.read(4 + 8)
            nkv = struct.unpack('<Q', f.read(8))[0]
            for _ in range(min(nkv, 8)):
                klen = struct.unpack('<Q', f.read(8))[0]
                key = f.read(klen).decode('utf-8', 'replace')
                vtype = struct.unpack('<I', f.read(4))[0]
                if vtype != 8:
                    return None
                vlen = struct.unpack('<Q', f.read(8))[0]
                val = f.read(vlen).decode('utf-8', 'replace')
                if key == 'general.architecture':
                    return val
    except (OSError, struct.error):
        return None
    return None


def phone_models():
    """Installed Ollama models small enough, and of a kind, that the phone engine can run."""
    out = []
    lib = MODELS_DIR / 'manifests' / 'registry.ollama.ai' / 'library'
    if not lib.is_dir():
        return out
    for mdir in lib.iterdir():
        if not mdir.is_dir():
            continue
        for tag in mdir.iterdir():
            try:
                man = json.loads(tag.read_text('utf-8'))
            except (OSError, ValueError):
                continue
            layers = [l for l in man.get('layers', []) if l.get('mediaType', '').endswith('.model')]
            if len(layers) != 1:  # a vision projector, if any, is a separate layer: the text model works alone
                continue
            blob = MODELS_DIR / 'blobs' / layers[0]['digest'].replace(':', '-')
            size = layers[0].get('size', 0)
            if not blob.is_file() or size > PHONE_MAX_BYTES:
                continue
            arch = gguf_arch(blob)
            if arch not in PHONE_ARCHS:
                continue
            name = f'{mdir.name}:{tag.name}'
            if 'coder' in name:
                continue
            out.append({'name': name, 'size': size, 'arch': arch, 'khmer': name in KHMER_MODELS, 'path': str(blob)})
    return sorted(out, key=lambda m: m['size'])


# ---------- stored tasks ----------
def read_store():
    try:
        return json.loads((DATA / 'store.json').read_text('utf-8'))
    except (OSError, ValueError):
        return None


def write_store(obj):
    DATA.mkdir(exist_ok=True)
    tmp = DATA / 'store.json.tmp'
    tmp.write_text(json.dumps(obj, ensure_ascii=False), 'utf-8')
    os.replace(tmp, DATA / 'store.json')


def merge_by_id(a, b):
    m = {}
    for x in a or []:
        if isinstance(x, dict) and x.get('id'):
            m[x['id']] = x
    for x in b or []:
        if not isinstance(x, dict) or not x.get('id'):
            continue
        o = m.get(x['id'])
        if o is None or (x.get('up') or 0) > (o.get('up') or 0):
            m[x['id']] = x
    return list(m.values())


def merge_gone(*maps):
    """Ids deleted for good and when (see mergeGone in assets/js/logic.js): they must not come back from the other copy."""
    out = {}
    for m in maps:
        for k, at in (m.items() if isinstance(m, dict) else ()):
            if isinstance(at, (int, float)) and at > out.get(k, 0):
                out[k] = at
    return out


def sync(incoming):
    with lock:
        store = read_store()
        if not isinstance(store, dict) or store.get('v') != 2:
            store = {'v': 2, 'tasks': [], 'cats': [], 'focus': [], 'settings': {}}
        for k in ('tasks', 'cats', 'focus'):
            store[k] = merge_by_id(store.get(k), incoming.get(k))
        now = time.time() * 1000
        cut = now - 30 * 86400_000
        old = [t for t in store['tasks'] if t.get('deleted') and t['deleted'] <= cut]
        gone = merge_gone(store.get('gone'), incoming.get('gone'), {t['id']: max(t['deleted'], t.get('up') or 0) for t in old})
        for k in ('tasks', 'cats'):
            store[k] = [x for x in store[k] if not (x['id'] in gone and gone[x['id']] >= (x.get('up') or 0))]
        store['gone'] = {k: at for k, at in gone.items() if now - at < 400 * 86400_000}
        write_store(store)
        return {k: store[k] for k in ('tasks', 'cats', 'focus', 'gone')}


# ---------- HTTP ----------
class Handler(BaseHTTPRequestHandler):
    server_version = 'TodoCompanion/2'
    protocol_version = 'HTTP/1.1'

    def log_message(self, fmt, *args):
        if self.server.verbose:
            sys.stderr.write('%s %s\n' % (self.address_string(), fmt % args))

    def local(self):
        return self.client_address[0] in ('127.0.0.1', '::1')

    def authed(self):
        if self.local():
            return True
        given = self.headers.get('X-Key', '')
        return hmac.compare_digest(given.encode(), self.server.key.encode())

    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Key')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')

    def send(self, code, body=b'', ctype='application/json; charset=utf-8'):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False).encode('utf-8')
        elif isinstance(body, str):
            body = body.encode('utf-8')
        self.send_response(code)
        self.cors()
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n > MAX_BODY:
            raise ValueError('too large')
        return self.rfile.read(n) if n else b''

    def do_OPTIONS(self):
        self.send(204)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path.startswith('/api/'):
            if not self.authed():
                return self.send(401, {'error': 'wrong key'})
            if u.path == '/api/ping':
                pm = [{k: m[k] for k in ('name', 'size', 'khmer')} for m in phone_models()]
                return self.send(200, {'ok': True, 'name': socket.gethostname(), 'ollama': ollama_up(),
                                       'models': ollama_models(), 'phoneModels': pm, 'version': 2})
            if u.path == '/api/data':
                with lock:
                    s = read_store()
                return self.send(200, s if s is not None else b'')
            if u.path == '/api/model':
                return self.model(parse_qs(u.query).get('name', [''])[0])
            return self.send(404, {'error': 'not found'})
        return self.static(u.path)

    def do_POST(self):
        u = urlparse(self.path)
        if not self.authed():
            return self.send(401, {'error': 'wrong key'})
        try:
            raw = self.body()
        except ValueError:
            return self.send(413, {'error': 'too large'})
        if u.path == '/api/data':
            if not self.local():
                return self.send(403, {'error': 'only from this PC'})
            try:
                obj = json.loads(raw)
            except ValueError:
                return self.send(400, {'error': 'bad json'})
            with lock:
                write_store(obj)
            return self.send(200, {'ok': True})
        if u.path == '/api/sync':
            try:
                obj = json.loads(raw)
            except ValueError:
                return self.send(400, {'error': 'bad json'})
            return self.send(200, sync(obj))
        if u.path == '/api/chat':
            return self.chat(raw)
        return self.send(404, {'error': 'not found'})

    def chat(self, raw):
        if not ensure_ollama():
            return self.send(503, {'error': 'Ollama is not running on the PC'})
        try:
            req = json.loads(raw)
        except ValueError:
            return self.send(400, {'error': 'bad json'})
        req = {k: req[k] for k in ('model', 'messages', 'stream', 'format', 'options', 'think', 'keep_alive') if k in req}
        req['stream'] = True
        r = urllib.request.Request(OLLAMA + '/api/chat', data=json.dumps(req).encode('utf-8'),
                                   headers={'Content-Type': 'application/json'}, method='POST')
        try:
            up = urllib.request.urlopen(r, timeout=300)
        except urllib.error.HTTPError as e:
            msg = e.read().decode('utf-8', 'replace')[:300]
            if e.code == 400 and 'think' in req:  # model that cannot switch thinking off
                req.pop('think')
                try:
                    up = urllib.request.urlopen(urllib.request.Request(OLLAMA + '/api/chat', data=json.dumps(req).encode('utf-8'),
                                                                       headers={'Content-Type': 'application/json'}, method='POST'), timeout=300)
                except urllib.error.URLError as e2:
                    return self.send(502, {'error': str(e2)})
            else:
                return self.send(e.code, {'error': msg})
        except (urllib.error.URLError, OSError) as e:
            return self.send(502, {'error': str(e)})
        self.send_response(200)
        self.cors()
        self.send_header('Content-Type', 'application/x-ndjson')
        self.send_header('Transfer-Encoding', 'chunked')
        self.end_headers()
        try:
            with up:
                for line in up:
                    if not line.strip():
                        continue
                    self.wfile.write(b'%x\r\n%s\r\n' % (len(line), line))
                    self.wfile.flush()
            self.wfile.write(b'0\r\n\r\n')
        except (BrokenPipeError, ConnectionResetError):
            pass

    def model(self, name):
        m = next((x for x in phone_models() if x['name'] == name), None)
        if m is None:
            return self.send(404, {'error': 'model not available for the phone'})
        path = Path(m['path'])
        size = path.stat().st_size
        self.send_response(200)
        self.cors()
        self.send_header('Content-Type', 'application/octet-stream')
        self.send_header('Content-Length', str(size))
        self.send_header('Content-Disposition', 'attachment; filename="%s.gguf"' % name.replace(':', '-'))
        self.end_headers()
        try:
            with open(path, 'rb') as f:
                while True:
                    b = f.read(1 << 20)
                    if not b:
                        break
                    self.wfile.write(b)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def static(self, path):
        if path in ('', '/'):
            path = '/index.html'
        target = (ASSETS / path.lstrip('/')).resolve()
        if ASSETS.resolve() not in target.parents or not target.is_file():
            return self.send(404, 'not found', 'text/plain; charset=utf-8')
        ctype = mimetypes.guess_type(str(target))[0] or 'application/octet-stream'
        if ctype.startswith('text/') or ctype.endswith('javascript'):
            ctype += '; charset=utf-8'
        return self.send(200, target.read_bytes(), ctype)

    do_HEAD = do_GET


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--host', default='0.0.0.0', help='0.0.0.0 lets the phone connect; 127.0.0.1 keeps it to this PC')
    ap.add_argument('--port', type=int, default=8787)
    ap.add_argument('--verbose', action='store_true')
    a = ap.parse_args()
    mimetypes.add_type('text/javascript', '.js')
    cfg = load_config()
    srv = ThreadingHTTPServer((a.host, a.port), Handler)
    srv.daemon_threads = True
    srv.key, srv.verbose = cfg['key'], a.verbose
    print('To-do Calendar companion is running.')
    print(f'  On this PC, open:  http://localhost:{a.port}')
    if a.host != '127.0.0.1':
        for ip in lan_ips():
            print(f'  Phone address:     {ip}:{a.port}')
    print(f'  Phone key:         {cfg["key"]}')
    print('  Ollama:            ' + ('running' if ollama_up() else 'not running (starts when the AI is used)'))
    pm = phone_models()
    if pm:
        print('  Models the phone can copy: ' + ', '.join(f'{m["name"]} ({m["size"] / 1e9:.1f} GB)' for m in pm))
    print('Keep this window open. Press Ctrl+C to stop.')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
