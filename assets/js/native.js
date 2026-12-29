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

/* The page on the PC keeps its tasks in the companion's store, which the phone's sync changes too. One save goes out at a time, with the
   number (rev) of the copy this page had last: if the phone was faster, the companion joins the two and sends them back. What it has not
   got yet is marked in this browser, so a closed tab or a companion that is not running loses nothing. */
let rev = 0, sending = false, unsent = null;
const mark = on => { try { if (on) localStorage.setItem(KEY + '-new', '1'); else localStorage.removeItem(KEY + '-new'); } catch (e) {} };
async function push() {
  if (sending) return;
  sending = true;
  while (unsent != null) {
    const body = unsent; unsent = null;
    try {
      const r = await fetch('api/data', { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Rev': rev } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(); rev = j.rev || 0;
      if (unsent == null) mark(false);
      if (j.tasks && root.onRemote) root.onRemote(j);
    } catch (e) { if (unsent == null) unsent = body; break; }          // goes out with the next change or look
  }
  sending = false;
}
/* Reminders of the page on the PC. The browser shows them while this page is open, also in a tab in the background; sw.js gives them their
   buttons. Off until it is switched on, for each browser on its own. The list is the same one that Android gets. */
const MAX_NAGS = 12, taskOf = r => r.key.split('#')[0];
const bell = {
  list: [], labels: {}, again: new Map(), inbox: [], focus: null, clock: null, sw: null,
  can: () => web && !!root.isSecureContext && 'Notification' in root,
  state() {
    if (!this.can()) return 'no';
    let on = false; try { on = localStorage.getItem(KEY + '-bell') === '1'; } catch (e) {}
    return Notification.permission === 'denied' ? 'denied' : on && Notification.permission === 'granted' ? 'on' : 'off';
  },
  async turn(on) {
    if (on && Notification.permission === 'default') await Notification.requestPermission();
    try { if (on && Notification.permission === 'granted') localStorage.setItem(KEY + '-bell', '1'); else localStorage.removeItem(KEY + '-bell'); } catch (e) {}
    if (this.state() === 'on') this.start();
    else { this.list = []; this.again.clear(); const r = await this.sw; this.sw = null; if (r) r.unregister(); }
    return this.state();
  },
  start() {
    if (this.sw || this.state() !== 'on') return;
    this.sw = navigator.serviceWorker ? navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).catch(() => null) : Promise.resolve(null);
  },
  /* What was reminded of and is done, moved or deleted by now: its notification goes, and it is not repeated any more. */
  async set(o) {
    this.start(); const now = this.tick();                          // first what is due: it is not in the new list
    this.list = o.items.filter(r => r.at > now); this.labels = o.labels; this.tick();
    const open = new Set(o.open.concat(o.items.filter(r => r.at <= now).map(taskOf)));
    for (const k of [...this.again.keys()]) if (!open.has(k)) this.again.delete(k);
    const r = await this.sw; if (r) for (const n of await r.getNotifications()) if (n.data && n.data.id && !open.has(n.data.id + '@' + n.data.occ)) n.close();
  },
  tick() {
    const now = Date.now(), all = [...this.list, ...this.again.values(), ...(this.focus ? [this.focus] : [])];
    this.list = this.list.filter(r => r.at > now); if (this.focus && this.focus.at <= now) this.focus = null;
    for (const r of all) if (r.at <= now) { this.again.delete(taskOf(r)); if (now - r.at < 3600000) this.show(r); }     // older ones, from while the PC slept, are under Overdue
    const next = Math.min(...[...this.list, ...this.again.values(), this.focus || { at: Infinity }].map(r => r.at));
    this.wait(Math.max(50, Math.min(next - now, 60000)));           // at the latest in a minute: the PC may sleep or change its clock
    return now;
  },
  /* The clock is in a worker of its own: a browser lets a page in the background look at the time only once a minute. */
  wait(ms) {
    if (!this.clock) {
      try {
        this.clock = new Worker(URL.createObjectURL(new Blob(['let t;onmessage=e=>{clearTimeout(t);t=setTimeout(()=>postMessage(0),e.data)}'], { type: 'text/javascript' })));
        this.clock.onmessage = () => this.tick();
      } catch (e) { let t; this.clock = { postMessage: ms => { clearTimeout(t); t = setTimeout(() => this.tick(), ms); } }; }
    }
    this.clock.postMessage(ms);
  },
  async show(r) {
    const key = taskOf(r), own = r.kind === 'task' || r.kind === 'event', l = this.labels, data = { id: own ? r.id : '', occ: r.occ || '', at: r.at }, step = r.nag * 60000;
    if (own && step > 0 && (r.n | 0) < MAX_NAGS) this.again.set(key, Object.assign({}, r, { at: r.at + step * (Math.floor((Date.now() - r.at) / step) + 1), n: (r.n | 0) + 1 }));
    const o = { body: r.text, tag: key, renotify: true, icon: 'icon.png', requireInteraction: !!r.alarm, data };
    if (r.kind === 'task') o.actions = [{ action: 'done', title: l.done }, { action: String(l.snoozeMin), title: l.snooze }];
    const reg = await this.sw, put = async () => { if (!(await reg.getNotifications({ tag: key })).some(n => n.data.at === r.at)) await reg.showNotification(r.title, o); };
    try { if (reg) return await (navigator.locks ? navigator.locks.request('todo-bell', put) : put()); } catch (e) {}       // open in two tabs: it rings once
    delete o.actions; try { const n = new Notification(r.title, o); n.onclick = () => { root.focus(); n.close(); this.clicked(Object.assign({ bell: 'open' }, data)); }; } catch (e) {}
  },
  clicked(m) {
    const key = m.id + '@' + m.occ, min = +m.bell;
    if (m.bell === 'open') { root.onIntent(m.id ? 'task:' + key : 'today'); return; }
    this.again.delete(key);
    this.inbox.push({ a: min ? 'snooze' : 'done', id: m.id, occ: m.occ, at: Date.now() + (min || 0) * 60000 }); root.onAppFocus();
  }
};
if (web && navigator.serviceWorker) { navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.bell) bell.clicked(e.data); }); navigator.serviceWorker.startMessages(); }

const N = {
  isApp: !!A, isWeb: web,
  version() { return safe('version') || '2.0.18'; },

  async load() {
    if (A) return safe('load') || '';
    let mine = ''; try { mine = localStorage.getItem(KEY) || ''; } catch (e) {}
    if (web) try {
      const r = await fetch('api/data', { cache: 'no-store' }), text = r.ok ? await r.text() : null;
      if (text != null) {
        const j = text ? JSON.parse(text) : {}; rev = j.rev || 0;
        if (!localStorage.getItem(KEY + '-new') || !mine) return text;
        return JSON.stringify(j.v === 2 ? root.TL.merge(root.TL.migrate(mine), j) : JSON.parse(mine));       // with what was not sent last time
      }
    } catch (e) {}
    return mine;
  },
  save(json) {
    if (A) return safe('save', json);
    try { localStorage.setItem(KEY, json); } catch (e) {}
    if (web) { mark(true); unsent = json; push(); }
  },
  /* On the PC: what the phone has synced since the last look, or null. */
  async pull() {
    if (!web || sending) return null;
    if (unsent != null) { push(); return null; }
    try {
      const r = await fetch('api/data?rev=' + rev, { cache: 'no-store' }), j = r.ok ? await r.json() : {};
      if (!j.tasks || j.rev === rev || sending || unsent != null) return null;
      rev = j.rev; return j;
    } catch (e) { return null; }
  },
  /* What you earn, in the phone's own file. Not on the PC, where the page is not on a phone. */
  pay() { try { return JSON.parse(safe('pay') || '{}'); } catch (e) { return {}; } },
  setPay(json) { return safe('setPay', json) === true; },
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
  /* What was typed but not saved when the app went to the background ('' = nothing). */
  keepDraft(json) { if (A) { safe('keepDraft', json); return; } try { if (json) localStorage.setItem(KEY + '-draft', json); else localStorage.removeItem(KEY + '-draft'); } catch (e) {} },
  takeDraft() { if (A) return safe('takeDraft') || ''; try { const s = localStorage.getItem(KEY + '-draft') || ''; localStorage.removeItem(KEY + '-draft'); return s; } catch (e) { return ''; } },
  takeInbox() { if (!A) return bell.inbox.splice(0); try { return JSON.parse(safe('takeInbox') || '[]'); } catch (e) { return []; } },
  takeShared() { return A ? String(safe('takeShared') || '') : ''; },

  /* On the PC: 'on', 'off', 'denied' (the browser has blocked them) or 'no' (this browser or address cannot). */
  bell: { state: () => bell.state(), turn: on => bell.turn(on) },
  setReminders(list) { if (A) safe('setReminders', JSON.stringify(list)); else if (bell.state() === 'on') bell.set(list); },
  setCountdown(list) { safe('setCountdown', JSON.stringify(list)); },
  pinWidget(month) { return safe('pinWidget', !!month) === true; },
  setWidget(obj) { safe('setWidget', JSON.stringify(obj)); },
  setMonths(obj) { safe('setMonths', JSON.stringify(obj)); },
  hasMonths() { return safe('hasMonths') === true; },
  setBadge(n, text) { if (A) safe('setBadge', n | 0, text || ''); else if (navigator.setAppBadge) navigator.setAppBadge(n | 0).catch(() => {}); },       // on the PC: only when installed
  vibrate(ms) { if (A) safe('vibrate', ms | 0); else if (navigator.vibrate) navigator.vibrate(ms); },
  status() { try { return JSON.parse(safe('status') || '{}'); } catch (e) { return {}; } },
  fontScale() { const f = +N.status().font; return f > 0 ? f : 1; },
  openSettings(which) { safe('openSettings', which); },
  testReminder(title, text) { if (A) safe('testReminder', title, text); else setTimeout(() => bell.show({ key: 'test', at: Date.now(), title, text, kind: 'test' }), 5000); },
  setBars(status, nav, lightNav) { safe('setBars', status, nav, !!lightNav); },
  focusAlarm(at, title, text) { if (A) safe('focusAlarm', at, title, text); else if (bell.state() === 'on') { bell.focus = { key: 'focus', at, title, text, kind: 'focus' }; bell.start(); bell.tick(); } },
  focusCancel() { safe('focusCancel'); bell.focus = null; },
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
  /* The phone's own calendars: only read, and nothing of them is kept. */
  cal: {
    can() { return !!(A && typeof A.calInfo === 'function'); },
    info() { try { return JSON.parse(safe('calInfo') || '{}'); } catch (e) { return {}; } },
    show(id, on) { safe('calShow', id, !!on); },
    ask() { return call('calAsk'); },
    async read(from, to) { return JSON.parse(await call('calRead', [from, to])); },
    open(id, from, to) { return call('calOpen', [id, from, to]); }
  },
  /* Automatic copies in a folder the person picked, only on the phone. info(): { name, at, bad }, or {} when none is chosen. */
  folder: {
    can() { return !!(A && typeof A.folderInfo === 'function'); },
    info() { try { return JSON.parse(safe('folderInfo') || '{}'); } catch (e) { return {}; } },
    pick() { return call('folderPick'); },
    off() { safe('folderOff'); },
    save(day, json) { return call('folderSave', [day, json]); }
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
