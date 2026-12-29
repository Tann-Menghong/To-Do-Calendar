"""To-do Calendar companion for the PC (Python 3.8+, standard library only).

- Runs the app in a PC browser:           http://localhost:8787
- Lets the phone use the PC's Ollama:     POST /api/chat
- Copies a small Ollama model to the phone: GET /api/model?name=...
- Syncs tasks between phone and PC:       POST /api/sync

Phone requests must carry the key shown at start-up in the X-Key header. The app's own page on this PC
(localhost) needs no key; other web pages that are open on this PC get nothing. Ollama stays on
localhost: the phone never reaches it directly.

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
def revision(store):
    rev = store.get('rev') if isinstance(store, dict) else 0
    return rev if isinstance(rev, int) else 0


def read_store():
    try:
        return json.loads((DATA / 'store.json').read_text('utf-8'))
    except (OSError, ValueError):
        return None


def write_store(obj):
    """Every save gets the next number ("rev"): the page on this PC sees by it that the phone has synced."""
    DATA.mkdir(exist_ok=True)
    obj['rev'] = revision(obj) + 1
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


def join(store, incoming):
    """Two copies in one: the newer version of each item, without what was deleted for good."""
    out = {k: merge_by_id(store.get(k), incoming.get(k)) for k in ('tasks', 'cats', 'focus')}
    now = time.time() * 1000
    cut = now - 30 * 86400_000
    old = [t for t in out['tasks'] if t.get('deleted') and t['deleted'] <= cut]
    gone = merge_gone(store.get('gone'), incoming.get('gone'), {t['id']: max(t['deleted'], t.get('up') or 0) for t in old})
    for k in ('tasks', 'cats'):
        out[k] = [x for x in out[k] if not (x['id'] in gone and gone[x['id']] >= (x.get('up') or 0))]
    out['gone'] = {k: at for k, at in gone.items() if now - at < 400 * 86400_000}
    return out


def usable(store):
    return isinstance(store, dict) and store.get('v') == 2


def sync(incoming):
    """The phone sends its tasks and gets both copies back."""
    with lock:
        store = read_store()
        if not usable(store):
            store = {'v': 2, 'tasks': [], 'cats': [], 'focus': [], 'settings': {}}
        both = join(store, incoming)
        if any(store.get(k) != both[k] for k in both):
            store.update(both)
            write_store(store)
        return both


def save_page(obj, rev):
    """The page on this PC saves its whole copy. If the phone synced since that page looked (another rev), both are joined and sent back."""
    with lock:
        store = read_store()
        both = join(store, obj) if usable(store) and revision(store) != rev else {}
        obj.update(both, rev=revision(store))
        write_store(obj)
        return dict(both, ok=True, rev=obj['rev'])


# ---------- HTTP ----------
class Handler(BaseHTTPRequestHandler):
    server_version = 'TodoCompanion/2'
    protocol_version = 'HTTP/1.1'

    def log_message(self, fmt, *args):
        if self.server.verbose:
            sys.stderr.write('%s %s\n' % (self.address_string(), fmt % args))

    def local(self):
        """The app's page on this PC, or a program here. Any other web page that is open on this PC can send requests to
        localhost too: the browser then names that page in Origin, or the address it was reached by in Host."""
        origin = self.headers.get('Origin')
        return (self.client_address[0] in ('127.0.0.1', '::1') and self.own('http://' + self.headers.get('Host', ''))
                and (origin is None or self.own(origin)))

    def own(self, address):
        try:
            u = urlparse(address)
            return u.hostname in ('localhost', '127.0.0.1', '::1') and (u.port or 80) == self.server.server_port
        except ValueError:
            return False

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
                if s is not None and parse_qs(u.query).get('rev') == [str(revision(s))]:
                    return self.send(200, {'rev': revision(s)})     # the page already has this copy
                return self.send(200, s if s is not None else b'')
            if u.path == '/api/model':
                return self.model(parse_qs(u.query).get('name', [''])[0])
            return self.send(404, {'error': 'not found'})
        return self.static(u.path)

    def do_POST(self):
        u = urlparse(self.path)
        try:
            raw = self.body()       # read in any case: what is left unread would be taken for the next request
        except ValueError:
            self.close_connection = True
            return self.send(413, {'error': 'too large'})
        if not self.authed():
            return self.send(401, {'error': 'wrong key'})
        if u.path == '/api/data':
            if not self.local():
                return self.send(403, {'error': 'only from this PC'})
            try:
                obj = json.loads(raw)
            except ValueError:
                obj = None
            if not isinstance(obj, dict):
                return self.send(400, {'error': 'bad json'})
            rev = self.headers.get('X-Rev', '')
            return self.send(200, save_page(obj, int(rev) if rev.isdecimal() else None))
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
        except ConnectionError:         # Stop was pressed, or the phone went away: Ollama stops too
            self.close_connection = True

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
        except ConnectionError:
            self.close_connection = True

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
    mimetypes.add_type('application/manifest+json', '.webmanifest')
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
