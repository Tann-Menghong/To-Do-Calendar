/* Bridge to the Android app (window.Android), with browser fallbacks so the same page also runs
   on the PC (served by companion/server.py) and in a plain browser for testing. */
(function (root) {
'use strict';
const A = root.Android || null;
const web = !A && /^https?:/.test(location.protocol);
const waits = new Map(), progs = new Map(), ais = new Map();
let seq = 0;

// Java -> JS
root.__cb = (id, ok, data) => { const w = waits.get(id); if (!w) return; waits.delete(id); progs.delete(id); ok ? w.res(data) : w.rej(new Error(data || 'failed')); };
root.__prog = (id, p) => { const f = progs.get(id); if (f) f(p); };
root.__ai = (id, kind, text) => {
  const h = ais.get(id); if (!h) return;
  if (kind === 'tok') { h.text += text; h.onTok && h.onTok(text, h.text); }
  else { ais.delete(id); kind === 'done' ? h.res(h.text) : h.rej(new Error(text || 'AI failed')); }
};
const call = (m, args = [], onProg) => new Promise((res, rej) => {
  if (!A || typeof A[m] !== 'function') return rej(new Error('not available'));
  const id = ++seq; waits.set(id, { res, rej }); if (onProg) progs.set(id, onProg);
  try { A[m](id, ...args); } catch (e) { waits.delete(id); rej(e); }
});
const safe = (m, ...a) => { try { return A && typeof A[m] === 'function' ? A[m](...a) : undefined; } catch (e) { return undefined; } };
const KEY = 'todo-cal-v2';

const bk = () => { try { return JSON.parse(localStorage.getItem(KEY + '-bk')) || {}; } catch (e) { return {}; } };

let saveTimer = 0, pending = null;
const N = {
  isApp: !!A, isWeb: web,
  version() { return safe('version') || '2.0.13'; },

  async load() {
    if (A) return safe('load') || '';
    if (web) { try { const r = await fetch('api/data', { cache: 'no-store' }); if (r.ok) return await r.text(); } catch (e) {} }
    try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; }
  },
  save(json) {
    if (A) return safe('save', json);
    try { localStorage.setItem(KEY, json); } catch (e) {}
    if (web) { pending = json; clearTimeout(saveTimer); saveTimer = setTimeout(() => { fetch('api/data', { method: 'POST', body: pending, headers: { 'Content-Type': 'application/json' } }).catch(() => {}); }, 400); }
  },
  /* Daily backups: names like 2026-12-23_45 (day_tasks), newest first. */
  backups() {
    if (A) { try { return JSON.parse(safe('backups') || '[]'); } catch (e) { return []; } }
    return Object.keys(bk()).sort().reverse();
  },
  backupSave(name, json) {
    if (A) { safe('backupSave', name, json); return; }
    const m = bk(), day = name.split('_')[0] + '_'; for (const k of Object.keys(m)) if (k.startsWith(day)) delete m[k];
    m[name] = json; for (const k of Object.keys(m).sort().reverse().slice(8)) delete m[k];
    try { localStorage.setItem(KEY + '-bk', JSON.stringify(m)); } catch (e) {}
  },
  backupRead(name) { return A ? safe('backupRead', name) || '' : bk()[name] || ''; },
  takeInbox() { try { return JSON.parse(safe('takeInbox') || '[]'); } catch (e) { return []; } },
  takeShared() { return A ? String(safe('takeShared') || '') : ''; },

  setReminders(list) { safe('setReminders', JSON.stringify(list)); },
  setCountdown(list) { safe('setCountdown', JSON.stringify(list)); },
  pinWidget() { try { return !!(A && A.pinWidget()); } catch (e) { return false; } },
  setWidget(obj) { safe('setWidget', JSON.stringify(obj)); },
  setBadge(n, text) { safe('setBadge', n | 0, text || ''); },
  vibrate(ms) { if (A) safe('vibrate', ms | 0); else if (navigator.vibrate) navigator.vibrate(ms); },
  status() { try { return JSON.parse(safe('status') || '{}'); } catch (e) { return {}; } },
  openSettings(which) { safe('openSettings', which); },
  testReminder(title, text) { safe('testReminder', title, text); },
  setBars(status, nav, lightNav) { safe('setBars', status, nav, !!lightNav); },
  focusAlarm(at, title, text) { safe('focusAlarm', at, title, text); },
  focusCancel() { safe('focusCancel'); },
  openUrl(url) { if (A) safe('openUrl', url); else window.open(url, '_blank', 'noopener'); },

  async saveFile(name, mime, text) {
    if (A) return call('saveFile', [name, mime, text]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return 'ok';
  },
  async openFile(mimes) {
    if (A) { const r = await call('openFile', [mimes]); return JSON.parse(r); }
    return new Promise((res, rej) => {
      const i = document.createElement('input'); i.type = 'file';
      i.onchange = () => { const f = i.files[0]; if (!f) return rej(new Error('cancelled')); f.text().then(text => res({ name: f.name, text }), rej); };
      i.click();
    });
  },
  share(text) {
    if (A) return safe('share', text);
    if (navigator.share) return navigator.share({ text }).catch(() => {});
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  },
  voice(lang) { return call('voice', [lang]); },
  bioAvailable() { return !!safe('bioAvailable'); },
  bio(title, cancel) { return call('bio', [title, cancel]); },
  canInstall() { return !!(A && typeof A.installUpdate === 'function'); },
  installUpdate(url, alt, mode, onProg) { return call('installUpdate', [url, alt || '', mode || 'auto'], onProg); },
  canInstallNow() { return safe('canInstallPackages') !== false; },
  updateLog() { try { return JSON.parse(safe('updateLog') || 'null'); } catch (e) { return null; } },
  async checkUpdate(repo) {
    if (A) return JSON.parse(await call('checkUpdate', [repo]));
    const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(), a = (j.assets || []).find(x => /\.apk$/i.test(x.name));
    return { tag: j.tag_name, page: j.html_url, url: a ? a.browser_download_url : j.html_url, api: a ? a.url : '' };
  },

  ai: {
    has() { return !!safe('aiHasEngine'); },
    status() { try { return JSON.parse(safe('aiStatus') || '{}'); } catch (e) { return {}; } },
    download(url, key, name, onProg) { return call('aiDownload', [url, key, name], onProg); },
    importFile(onProg) { return call('aiImport', [], onProg); },
    remove() { safe('aiRemove'); },
    unload() { safe('aiUnload'); },
    generate(sys, user, grammar, max, temp, onTok) {
      return new Promise((res, rej) => {
        if (!A || !A.aiGenerate) return rej(new Error('no phone engine'));
        const id = ++seq; ais.set(id, { res, rej, onTok, text: '' });
        try { A.aiGenerate(id, sys, user, grammar || '', max | 0, +temp || 0.4); } catch (e) { ais.delete(id); rej(e); }
      });
    },
    stop() { safe('aiStop'); }
  }
};
root.NATIVE = N;
})(window);
