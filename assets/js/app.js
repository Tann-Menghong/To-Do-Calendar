/* To-do Calendar: the interface. Logic lives in logic.js, text in i18n.js, Android in native.js. */
{
'use strict';
const L = window.TL, I = window.I18N, N = window.NATIVE, H = window.HOLIDAYS, LU = window.LUNAR, t = I.t;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VERSION = N.version();
const REPO = 'Tann-Menghong/To-Do-Calendar';
const ACCENTS = { // light hot, light hot2, dark hot, dark hot2
  vermilion: ['#d63a22', '#b52d18', '#b8321d', '#922615'], ocean: ['#1f6fb2', '#185a91', '#1d5f99', '#144a78'],
  plum: ['#8e3b8f', '#73306f', '#7a3279', '#5e255d'], forest: ['#2e7d4f', '#246640', '#2a6e46', '#1d5232'],
  graphite: ['#3c4048', '#2c2f35', '#4a4f59', '#363a42'] };
const REM_CHOICES = [0, 5, 10, 30, 60, 120, 1440, 2880];
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const FLAG = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>';
const STARI = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z"/></svg>';
const X = '<svg class="ic" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>';

let store, S;
const ui = { page: 'today', view: 'day', sel: L.todayKey(), month: null, cat: '', select: false, picked: new Set(), editing: null, occ: null, subs: new Set(), fin: false, now: 0,
  draft: null, heroKey: null, heroDue: 0, lastTick: Date.now(), lastDay: L.todayKey(), awayAt: 0, panel: null, undo: null, suppress: 0, focus: null };

const mk = (t, k) => ({ t, k, due: L.dueAt(t, k), done: L.isDone(t, k), key: t.id + '@' + k });
const live = () => store.tasks.filter(x => !x.deleted);
const catOf = id => store.cats.find(c => c.id === id);
const catName = c => c ? (S.lang === 'km' && c.km ? c.km : c.name) : '';
const byId = id => store.tasks.find(x => x.id === id);
const firstOfMonth = k => { const d = L.pk(k); d.setDate(1); return d; };

/* ---------- storage ---------- */
/* What you earn is kept apart from the tasks, in a file that Android's backup to your Google account leaves out: it stays on this phone. */
const PAY = ['payType', 'payRate', 'payCur', 'payDay'];
function save() {
  const pay = JSON.stringify(Object.fromEntries(PAY.map(k => [k, S[k]])));
  if (sent.pay !== pay && N.setPay(pay)) sent.pay = pay;
  N.save(JSON.stringify(sent.pay === pay ? Object.assign({}, store, { settings: Object.assign({}, S, { payType: '', payRate: 0, payDay: 0 }) }) : store));
}
function persist() { save(); syncNative(); }
function applyInbox() {
  const box = N.takeInbox(); let n = 0;
  for (const a of box) {
    const x = byId(a.id); if (!x) continue;
    if (a.a === 'done') { setDone(x, a.occ || x.date, true, a.at); n++; }
    else if (a.a === 'snooze') { x.snooze[a.occ || x.date] = a.at; x.up = Date.now(); n++; }
  }
  if (n) { dropUndo(); persist(); }
  return n;
}
const dropUndo = () => { if (ui.undo) { ui.undo = null; $('#toast').hidden = true; } };       // the tasks changed from outside: an old copy must not come back

/* ---------- text helpers ---------- */
function pill(ms) {
  const { abs } = Math, s = Math.floor(abs(ms) / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  const n = I.num;
  const v = d ? `${n(d)}d ${n(h)}h` : h ? `${n(h)}h ${n(m)}m` : m ? `${n(m)}m ${n(String(x).padStart(2, '0'))}s` : `${n(x)}s`;
  return S.lang === 'km' ? v.replace(/d/g, 'ថ').replace(/h/g, 'ម').replace(/m/g, 'ន').replace(/s/g, 'វ') : v;
}
const thousand = n => String(n).replace(/\B(?=(\d{3})+$)/g, ','), daysText = n => t(n === 1 ? 'uDay1' : 'uDays', { n: thousand(n) });
/* What a countdown says: "3d 4h" to a time, whole days to a day. After it: how long ago that was or, when it counts up, the days since. */
function evText(x, k, now) {
  const at = L.startAt(x, k), d = L.dayDiff(L.todayKey(now), k);
  if (x.time && at >= now) return pill(at - now);
  if (d > 0) return d === 1 ? t('tomorrowW') : daysText(d);
  if (!x.time && !d) return t('today');
  if (L.countsUp(x)) { const e = L.elapsed(at, now); return e.days ? daysText(e.days) : pill(e.rest); }
  return !d ? t('ago', { t: pill(now - at) }) : d === -1 ? t('yesterdayW') : t('daysAgo', { n: thousand(-d) });
}
const yearsText = n => t(n === 1 ? 'nYear1' : 'nYears', { n }), LD = { weekday: 'long', month: 'short', day: 'numeric' };
const ageText = (x, k) => { const n = L.yearsOn(x, k); return n ? ' · ' + yearsText(n) : ''; };
/* "3 years, 4 months" or "4 months, 17 days"; nothing in the first month, when the days say it all. */
function spanText(a, b) {
  const s = L.span(a, b), mo = s.m ? t(s.m === 1 ? 'nMonth1' : 'nMonths', { n: s.m }) : '', w = s.y ? [yearsText(s.y), mo] : s.m ? [mo, s.d ? daysText(s.d) : ''] : [];
  return w.filter(Boolean).join(S.lang === 'km' ? ' ' : ', ');
}
const sinceText = (x, o) => t('sinceD', { d: I.fDate(x.date, o, true) });
/* The countdowns that count up now, the latest first. */
const counting = now => live().filter(x => L.countsUp(x) && L.dueAt(x, x.date) < now).map(x => mk(x, x.date)).sort((a, b) => b.due - a.due);
const whenText = i => I.fDate(i.k, LD, true) + ' · ' + I.fTime(i.t.time) + ageText(i.t, i.k);
const remText = (x, k) => (x.time ? t('remDue', { t: I.fTime(x.time) }) : t('allDay')) + ' · ' + I.fDate(k, LD, true) + ageText(x, k);
const clock = ms => { const d = new Date(ms); return I.fTime(L.pad(d.getHours()) + ':' + L.pad(d.getMinutes())); };
const workText = (kind, p, next) => ({
  start: { title: t('wRemIn'), text: t('wRemInT', { t: clock(p.start) }) },
  go: { title: t('wRemGo'), text: t('wRemGoT', { t: clock(p.start), n: I.num(S.workTravel | 0) }) },
  back: { title: t('wRemBack'), text: t('wRemBackT', { t: clock(p.start) }) },
  break: { title: t('wRemBreak'), text: next ? t('wRemBreakT', { t: clock(next.start) }) : '' },
  end: { title: t('wRemOut'), text: t('wRemOutT') },
  rest: { title: t('wRest'), text: t('wRestT') }
}[kind]);
/* Morning summary: that day's work hours (or why it is off), then its tasks. */
/* eve: the evening preview of day k (tomorrow), which also goes out when k has work but no tasks. */
const sumText = (list, k, eve) => {
  const ps = S.work && k ? L.workPeriods(S, k) : [], why = S.work && k ? L.offDay(S, k) : '', tr = L.travelMs(S);
  const go = ps.length && tr ? ' (' + t('wGoAt', { t: clock(ps[0].rs - tr) }) + ')' : '';
  const work = ps.length ? '💼 ' + ps.map(span).join(', ') + go : why ? '💼 ' + (why === 'off' ? t('dayOff') : why) : '', mo = moon(k), holy = mo && mo.holy ? moonText(mo) : '';
  const tasks = list.slice(0, 6).map(i => (i.t.time ? I.fTime(i.t.time) + ' ' : '') + i.t.title).join(', ');
  const title = eve ? t('eveTitle', { d: I.fDate(k, { weekday: 'long', month: 'short', day: 'numeric' }) })
    : t(list.length === 1 ? 'sumTitle1' : 'sumTitle', { n: list.length });
  return { title, text: [holy, work, tasks || (eve ? t('eveNone') : '')].filter(Boolean).join(' · ') };
};

/* ---------- native sync: reminders, countdown, widget, badge ---------- */
/* Android calls are batched and skipped when nothing changed: rescheduling alarms is slow, and a tap
   must never wait for it. */
let syncTimer = 0;
const sent = {};
function once(name, obj, fn) { const j = JSON.stringify(obj); if (sent[name] === j) return; sent[name] = j; fn(obj); }
function syncNative(now) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { try { doSyncNative(Date.now()); } catch (e) { window.__showErr && window.__showErr('sync: ' + e.message); } }, now === true ? 0 : 250);
}
function doSyncNative(now) {
  const today = L.todayKey(now), late = L.lateList(store.tasks, now).length;
  if (N.isApp || N.bell.state() === 'on') once('rem', { items: L.reminders(store, now, remText, sumText, workText).slice(0, 400), open: L.reminded(store, now),
    labels: { done: t('complete'), snooze: t('uMin', { n: S.snoozeMin }), hour: t('in60'), dismiss: t('close'), snoozeMin: S.snoozeMin, app: t('app') } }, N.setReminders);
  if (!N.isApp) { once('badge', late, N.setBadge); return; }
  const up = L.upcoming(store.tasks, now, 7).slice(0, 60).map(i => ({ id: i.t.id, occ: i.k, title: i.t.title, at: i.due, when: whenText(i), ...(i.t.kind === 'event' && !i.t.time ? { day: true } : {}) }));
  const count = { today: t('today'), tomorrow: t('tomorrowW'), day: t('uDay1'), days: t('uDays'), kh: !!S.khNum };        // Java puts in the number: it changes at midnight
  if (S.work && S.workWidget !== false) {
    const wt = { go: 'wmGo', start: 'wmStart', back: 'wmBack', break: 'wmBreak', leave: 'wmLeave' };
    const marks = L.workMarks(S, now, 7).map(m => ({ title: '💼 ' + t(wt[m.kind]), at: m.at,
      when: (m.k === today ? '' : I.fDate(m.k, { weekday: 'short' }) + ' · ') + clock(m.at) }));
    up.push(...marks); up.sort((a, b) => a.at - b.at); up.length = Math.min(up.length, 60);
  }
  // the widget gets a week of days, so it is right each morning without opening the app
  const days = [0, 1, 2, 3, 4, 5, 6].map(j => {
    const k = L.addDays(today, j), list = L.lateList(store.tasks, j ? L.pk(k).getTime() : now), row = (i, late) => Object.assign({ id: i.t.id, occ: i.k, key: i.key, title: i.t.title,
      time: late ? I.fDate(i.k, { month: 'short', day: 'numeric' }) : i.t.time ? I.fTime(i.t.time) : '' }, late ? { late: true } : {});
    const old = list.filter(i => i.k < k).map(i => row(i, true)), own = L.instances(store.tasks, k, k).filter(i => !i.done && i.t.kind !== 'event').sort((a, b) => a.due - b.due).map(i => row(i));
    return { k, rows: [...old.slice(0, 3), ...own, ...old.slice(3)].slice(0, 12), n: list.length, late: list.length ? t('overdueN', { n: list.length }) : '' };
  });
  const h = heroItem(now);
  const ac = ACCENTS[S.accent] || ACCENTS.vermilion;
  once('widget', { label: t('nextUp'), empty: t('allClear'), pin: h && h.t.pin ? { id: h.t.id, occ: h.k, title: h.t.title, at: h.due, when: whenText(h), ...(h.t.kind === 'event' && !h.t.time ? { day: true } : {}),
      ...(L.countsUp(h.t) ? { start: L.startAt(h.t, h.k), since: sinceText(h.t, LD), up: t('sinceW') } : {}) } : null, count,
    up: up.slice(0, 40), days, clear: t('eDay'), badge: !!S.badge, color: ac[0] }, N.setWidget);
  once('cd', S.ongoing ? up : [], N.setCountdown);                    // after the widget: the notification uses its words
  once('months', monthData(today), N.setMonths);
  once('badge', [S.badge ? late : 0, t('overdueN', { n: late })], b => N.setBadge(b[0], b[1]));
}

/* For the month widget: last month to half a year ahead, so that it can leaf through them on its own. Counting the tasks of so many days
   takes a moment, so that is done only while the widget is on the home screen. h and q have one digit for each day. */
function monthData(today) {
  const firsts = [L.addDays(today.slice(0, 8) + '01', -1).slice(0, 8) + '01'];
  while (firsts.length < 8) firsts.push(L.addDays(L.monthEnd(firsts[firsts.length - 1]), 1));
  const count = N.hasMonths(), map = count ? byDay(firsts[0], L.monthEnd(firsts[7])) : {};
  const months = firsts.map(a => {
    const z = L.monthEnd(a), ks = []; for (let k = a; k <= z; k = L.addDays(k, 1)) ks.push(k);
    const n = done => ks.map(k => (map[k] || []).filter(i => i.done === done).length);
    return Object.assign({ m: a.slice(0, 7), t: I.fMonth(L.pk(a)), s: moonMonths(a, z), h: ks.map(k => hol(k) ? 1 : 0).join(''), q: ks.map(k => (moon(k) || {}).holy || 0).join('') },
      count ? { o: n(false), f: n(true) } : {});
  });
  return { ws: S.weekStart | 0, wd: I.fWeekdays(S.weekStart), nn: t('bkN', { n: '{n}' }), n1: t('bkN1'), nums: Array.from({ length: 31 }, (_, i) => String(I.num(i + 1))), months };
}

/* ---------- theme and text ---------- */
function dark() { return !ui.paper && (S.theme === 'dark' || (S.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)); }
function applyTheme() {
  const d = dark(), ac = ACCENTS[S.accent] || ACCENTS.vermilion, r = document.documentElement;
  r.dataset.theme = d ? 'dark' : 'light';
  r.style.setProperty('--hot', d ? ac[2] : ac[0]);
  r.style.setProperty('--hot2', d ? ac[3] : ac[1]);
  const fs = ui.paper === 'side' ? 1 : (S.size || 100) / 100, z = N.fontScale();         // the phone's own font size comes on top (Android adds it by itself)
  r.style.setProperty('--fs', fs); r.style.setProperty('--z', z);
  PX = Math.round(56 * Math.max(1, fs * z)); ui.zoom = fs * z;
  r.lang = S.lang === 'km' ? 'km' : 'en';
  room(); syncBars();
}
/* What the screen has room for, with large text counted in. data-big: large text on a narrow screen, where rows need more lines.
   data-wide (a PC, a tablet, a phone on its side): the pages in a bar at the side and two columns.
   data-roomy: also the names of the tasks in the month; ui.big is the height for that. */
function room() {
  if (ui.paper) { ui.big = SHEET; for (const a of ['big', 'short', 'wide', 'roomy']) document.documentElement.removeAttribute('data-' + a); return true; }
  if (document.body.classList.contains('kb') && ui.width === innerWidth) return false;          // lower only because of the keyboard on the screen
  const r = document.documentElement, z = Math.max(1, ui.zoom || 1), w = (ui.width = innerWidth) / z, h = innerHeight / z, short = h <= 480 && screen.width > screen.height && w >= 560;
  r.toggleAttribute('data-big', ui.zoom > 1.2 && w < 760); r.toggleAttribute('data-short', short); r.toggleAttribute('data-wide', short || w >= 760);
  const big = w >= 1000 && h >= 560 ? innerHeight : 0, was = ui.big; ui.big = big; r.toggleAttribute('data-roomy', !!big);
  return was !== big;
}
/* On paper (Ctrl+P on the PC): the month, the week and the year fill one sheet on its side, everything else is an upright list. The page is
   drawn for the paper and put back afterwards. The sizes, in px and without the margins, fit A4 and Letter. */
const SHEET = 706, SHEET_UP = 960;
function paper(on) {
  if (on === !!ui.paper || !ui.ready) return;
  const cal = ui.page === 'cal' && $('#sheet').hidden, y = scrollY; let st = $('#paper');
  ui.paper = on && (cal && !/day|agenda/.test(S.calMode || 'month') ? 'side' : 'up');
  if (!st) { st = document.createElement('style'); st.id = 'paper'; document.head.append(st); }
  st.textContent = on ? `@page{size:${ui.paper === 'side' ? 'landscape' : 'portrait'};margin:10mm}` : '';
  applyTheme(); renderAll();
  if (on) document.title = t('app') + ' ' + (cal ? $('#mon').firstChild.textContent : L.todayKey()); else scrollTo(0, y);      // the name of a PDF
}
const fitPaper = (free, a, b) => { if (ui.paper) PX = Math.max(20, Math.min(56, Math.floor(free / (b - a)))); };       // the hours fit on the sheet
addEventListener('beforeprint', () => paper(true)); addEventListener('afterprint', () => paper(false));
/* The lock and welcome screens are full-screen accent colour: give the phone's bars the same colour there. */
function syncBars() {
  const d = dark(), ac = ACCENTS[S.accent] || ACCENTS.vermilion, full = !$('#lock').hidden || !$('#ob').hidden;
  if (full) N.setBars(d ? ac[2] : ac[0], d ? ac[2] : ac[0], false);
  else N.setBars(d ? '#131011' : '#f6f4f1', d ? '#1d1816' : '#ffffff', !d);
}
function applyText() {
  I.S.lang = S.lang; I.S.khNum = S.khNum; I.S.h24 = !!S.h24;
  $$('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  $$('[data-tp]').forEach(e => { e.placeholder = t(e.dataset.tp); });
  $$('[data-ta]').forEach(e => { e.setAttribute('aria-label', t(e.dataset.ta)); if (!N.isApp && e.matches('button')) e.title = t(e.dataset.ta); });       // a mouse shows what a button does
  document.title = t('app');
}

/* ---------- hero countdown ---------- */
function heroItem(now, up = L.upcoming(store.tasks, now, 1)) {
  return up.find(i => i.t.pin) || counting(now).find(i => i.t.pin) || up.find(i => i.t.kind !== 'event') || up[0] || null;
}
function renderHero(now) {
  const up = L.upcoming(store.tasks, now, 1), h = heroItem(now, up), ev = h && h.t.kind === 'event', at = !h ? 0 : ev ? L.startAt(h.t, h.k) : h.due, since = !!h && h.due < now;
  const today = L.todayKey(now), onDay = ev && !since && at <= now, k = h ? [h.key, h.t.title, h.t.time, h.t.pin, h.t.date, since, onDay, today].join() : '';
  if (k !== ui.heroKey) {
    ui.heroKey = k; ui.heroDue = since ? 0 : at; ui.heroDay = ev && !h.t.time;
    $('#h-lab').textContent = h ? t(since ? 'sinceW' : h.t.pin ? 'pinned' : 'nextUp') : t('nothingUp');
    $('#h-title').textContent = h ? h.t.title : t('allClear');
    $('#h-when').textContent = !h ? t('addHint') : since ? [sinceText(h.t, LD), spanText(h.k, today)].filter(Boolean).join(' · ') : whenText(h);
    $('#nu').classList.toggle('none', !h); $('#nu').classList.toggle('onday', !!onDay);
  }
  const evs = [...up.filter(i => i.t.kind === 'event').slice(0, 10), ...counting(now).slice(0, 5)].filter(i => !h || i.key !== h.key), ek = JSON.stringify(evs.map(i => [i.key, i.due, i.t.title]));
  if (ek !== ui.evsKey) {
    ui.evsKey = ek;
    $('#evs').innerHTML = evs.map(i => `<button data-id="${esc(i.t.id)}" data-k="${i.k}"><b class="num"></b><span>${esc(i.t.title)}</span></button>`).join('');
  }
  const e = since ? L.elapsed(at, now) : null, s = Math.floor((e ? e.rest : Math.max(0, at - now)) / 1000), dd = (e ? e.days : 0) + Math.floor(s / 86400);
  const p = n => I.num(String(n).padStart(2, '0'));
  $('#nu .cd').classList.toggle('far', dd > 999); $('#cd-d').textContent = dd > 999 ? I.num(thousand(dd)) : p(dd); $('#cd-h').textContent = p(Math.floor(s % 86400 / 3600));
  $('#cd-m').textContent = p(Math.floor(s % 3600 / 60)); $('#cd-s').textContent = p(s % 60);
  for (const b of $$('#evs button')) { const x = byId(b.dataset.id); if (x) b.firstChild.textContent = (L.countsUp(x) && L.dueAt(x, x.date) < now ? '+' : '') + evText(x, b.dataset.k, now); }
  const todayN = L.instances(store.tasks, today, today).filter(i => !i.done && i.t.kind !== 'event').length, lateN = L.lateList(store.tasks, now).length;
  const html = (todayN ? `<span>${esc(t('leftToday', { n: todayN }))}</span>` : '') + (lateN ? `<span class="lt">${esc(t('overdueN', { n: lateN }))}</span>` : '');
  if ($('#h-sum').innerHTML !== html) $('#h-sum').innerHTML = html;
  const dl = I.fDate(today, { weekday: 'long', month: 'long', day: 'numeric' }), ml = moonText(moon(today));
  if ($('#h-date').textContent !== dl) $('#h-date').textContent = dl;
  if ($('#h-moon').textContent !== ml) $('#h-moon').textContent = ml;
  const nl = $('#nav-late'), nt = lateN ? I.num(lateN) : '';
  if (nl.textContent !== nt) { nl.textContent = nt; nl.hidden = !lateN; if (!N.isApp) syncNative(); }
  if (!N.isApp && !ui.paper) document.title = (nt ? `(${nt}) ` : '') + t('app');                    // in the browser's tab: how many are overdue
  renderWork(now);
}

/* ---------- work hours ---------- */
const dur = ms => { const m = Math.round(ms / 60000); return t('durHM', { h: Math.floor(m / 60), m: m % 60 }); };
const hms = ms => {
  const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), r = s % 86400;
  return (d ? t('dShort', { n: d }) + ' ' : '') + I.num(Math.floor(r / 3600) + ':' + L.pad(Math.floor(r % 3600 / 60)) + ':' + L.pad(r % 60));
};
const span = p => clock(p.rs) + '–' + clock(p.re);
function renderWork(now) {
  const box = $('#work'), w = L.workState(S, now);
  box.hidden = !w; ui.work = w;
  $('#w-setup').hidden = !!S.work || !!S.workHint;
  if (!w) return;
  let lab = t('wTodayLeft'), big = hms(w.dayLeft), state = '', sub = '', pin = false, pout = false, off = false;
  const at = ms => ' · ' + clock(ms);
  switch (w.phase) {
    case 'work':
      state = t('wsWork'); pout = true; pin = !w.p.in && now - w.p.start < 3600000;   // late arrival only
      sub = (w.last ? t('wLeaveIn') : t('wBreakIn')) + ' ' + hms(w.left) + at(w.p.re); break;
    case 'over':
      state = t('wsOver'); lab = t('wOver'); big = '+' + hms(w.over); pout = true;
      sub = w.next ? t('wCanBreak', { t: clock(w.next.rs) }) : t('wCanLeave'); break;
    case 'break': state = t('wsBreak'); pin = true; sub = t('wBack') + ' ' + hms(w.left) + at(w.p.rs); break;
    case 'before': {
      const go = w.p.rs - L.travelMs(S);
      state = t('wsBefore'); pin = true;
      sub = go < w.p.rs && now < go ? t('wGoIn') + ' ' + hms(go - now) + at(go) + ' · ' + t('wStartsAt', { t: clock(w.p.rs) })
        : t('wBefore') + ' ' + hms(w.left) + at(w.p.rs);
      break;
    }
    case 'next': {
      const why = L.offDay(S, L.todayKey(now));
      off = true; state = why && why !== 'off' ? why : w.dayTotal ? t('wsDone') : t('dayOff'); lab = t('wNext'); big = hms(w.left);
      sub = I.fDate(w.p.k, { weekday: 'short', month: 'short', day: 'numeric' }) + at(w.p.start)
        + (L.travelMs(S) ? ' · ' + t('wGoAt', { t: clock(w.p.rs - L.travelMs(S)) }) : '')
        + (w.worked > 60000 ? ' · ' + t('wWorkedToday', { d: dur(w.worked) }) : ''); break;
    }
  }
  box.classList.toggle('over', w.phase === 'over'); box.classList.toggle('off', off);
  $('#w-lab').textContent = '💼 ' + lab; $('#w-state').textContent = state;
  $('#w-time').textContent = big; $('#w-sub').textContent = sub;
  const pct = w.phase === 'over' ? 1 : w.dayTotal ? 1 - w.dayLeft / w.dayTotal : 0;
  $('#w-bar').style.width = Math.round(Math.min(1, Math.max(0, pct)) * 100) + '%'; box.querySelector('.wbar').hidden = off;
  const steps = off ? '' : L.workPeriods(S, L.todayKey(now)).map(p => {
    const done = p.out || now >= p.re, cur = !done && p.rs <= now;
    return `<span class="${done ? 'done' : cur ? 'now' : ''}">${done ? '✓ ' : ''}${esc(span(p))}</span>`;
  }).join('');
  if ($('#w-steps').innerHTML !== steps) $('#w-steps').innerHTML = steps;
  const bi = $('#w-in'), bo = $('#w-out'), bf = $('#w-off'), today = L.todayKey(now);
  bi.hidden = !pin; bo.hidden = !pout;
  // before work: "Day off today"; on a day off that has work hours: "Work today" to undo
  const offNow = !!L.offDay(S, today) && (L.schedOf(S)[L.pk(today).getDay()] || []).length > 0;
  const canOff = w.phase === 'before' && w.p.k === today && !Object.keys((S.workLog || {})[today] || {}).length;
  bf.hidden = !(canOff || (w.phase === 'next' && offNow));
  bf.textContent = canOff ? t('wOffToday') : t('wWorkToday');
  renderPay(now);
  bi.textContent = t('wStart'); bo.textContent = w.phase === 'work' && !w.last ? t('wBreakNow') : t('wLeave');
}
const money = v => S.payCur === '៛' ? I.num(Math.floor(v).toLocaleString('en-US')) + ' ៛' : '$' + I.num((Math.floor(v * 100 + 1e-6) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
let payPast = {};                                    // the month up to yesterday: worked out once a minute, today every second
function monthPay(now) {
  const today = L.todayKey(now), first = today.slice(0, 8) + '01', id = today + Math.floor(now / 60000);
  if (payPast.id !== id || payPast.log !== S.workLog || payPast.rate !== S.payType + S.payRate) payPast = { id, log: S.workLog, rate: S.payType + S.payRate, v: today === first ? 0 : L.earned(S, first, L.addDays(today, -1), now) };
  return payPast.v + L.earned(S, today, today, now);
}
function renderPay(now) {
  const b = $('#w-pay'); b.hidden = !L.payOn(S); if (b.hidden) return;
  const today = L.todayKey(now), pd = L.nextPayday(S.payDay, today), n = pd ? L.dayDiff(today, pd) : 0, v = S.payHide ? 0 : L.earned(S, today, today, now), bits = [];
  if (S.payHide) bits.push('••••');
  else { if (v) bits.push(t('payToday', { m: `<b class="num">${money(v)}</b>` })); bits.push(t('payMonth', { m: `<b class="num">${money(monthPay(now))}</b>` })); }
  if (pd) bits.push(esc(n ? t(n === 1 ? 'payIn1' : 'payIn', { n: I.num(n) }) : t('payNow')));
  const h = '💵 ' + bits.map(x => `<span>${x}</span>`).join('');
  if (b.innerHTML !== h) b.innerHTML = h;
}
function dayOffTap() {
  const today = L.todayKey(), before = { off: S.workOff, on: S.workOn };
  S.workOff = L.pruneDays(S.workOff, today); S.workOn = L.pruneDays(S.workOn, today);
  if (L.offDay(S, today)) {                                       // off today: work after all
    S.workOff = S.workOff.filter(k => k !== today);
    if (L.offDay(S, today)) S.workOn = L.pruneDays([...S.workOn, today], today);   // a holiday
    toast(t('wOnT'));
  } else {
    S.workOn = S.workOn.filter(k => k !== today); S.workOff = L.pruneDays([...S.workOff, today], today);
    toast(t('wOffT'), () => { S.workOff = before.off; S.workOn = before.on; persist(); renderHero(Date.now()); });
  }
  N.vibrate(20); persist(); renderHero(Date.now());
}
function workTap(out) {
  const now = Date.now(), w = L.workState(S, now); if (!w || w.phase === 'next') return;
  const working = w.phase === 'work' || w.phase === 'over';
  if (out && !working) return;                                              // Leave/Break only while working
  if (!out && (w.phase === 'over' || (w.phase === 'work' && (w.p.in || now - w.p.start >= 3600000)))) return;   // Start: before, break, or late
  const p = w.p, log = S.workLog = L.pruneWorkLog(S.workLog, L.todayKey(now)), day = log[p.k] = Object.assign({}, log[p.k]);
  if (!out) { day[p.i] = { in: now }; toast(t('wStartedT', { t: clock(now + p.len) })); }
  else {
    const before = JSON.stringify(log[p.k]);
    day[p.i] = Object.assign({ in: p.rs }, day[p.i], { out: now });
    toast(t('wLeftT', { d: dur(now - day[p.i].in) }), () => { S.workLog[p.k] = JSON.parse(before); persist(); renderHero(Date.now()); });
  }
  N.vibrate(20); persist(); renderHero(now);
}

/* ---------- calendar ---------- */
function weekStartOf(k) { const d = L.pk(k); return L.addDays(k, -((d.getDay() - S.weekStart + 7) % 7)); }
function byDay(from, to) {
  const m = {};
  for (const i of L.instances(store.tasks, from, to)) (m[i.k] || (m[i.k] = [])).push(i);
  return m;
}
const hol = k => S.holidays ? H.get(k, S.lang) : '', holFull = k => { const n = hol(k); return n && H.expected(k) ? `${n} (${t('expectedW')})` : n; };
/* The Khmer lunar day: "🌓 Holy day · 8 waxing, Migasir". Holy days are the days of the half, full and no moon. */
const moon = k => (S.lunar && LU.get(k)) || null;
const MOONS = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];
const moonText = (r, year) => !r ? '' : [MOONS[Math.round((r.up ? r.d : r.d + 15) * 8 / 30) % 8] + (r.holy ? ' ' + t('holyDay') + ' ·' : ''),
  t(r.up ? 'moonUp' : 'moonDown', { d: r.d, m: LU.month(r.m, S.lang) }), year ? '· ' + t('beY', { y: r.be }) : ''].join(' ').trim();
/* ---------- events of the phone's own calendars (Android, when switched on) ---------- */
/* Only in memory: they are never saved, synced, backed up or given to the AI. A month is asked for when it is first shown, and again each time
   the app comes back to the screen; until the answer is there, the old one stays. */
const cals = { on: false, raw: {}, days: {}, asked: new Set(), timer: 0 };
function calsReset() {
  cals.on = N.cal.can() && !!N.cal.info().on; cals.asked.clear();
  if (!cals.on) { cals.raw = {}; cals.days = {}; }
}
function calsWant(from, to = from) {
  if (!cals.on || !L.validKey(from)) return;
  for (let a = from.slice(0, 8) + '01'; a <= to; a = L.addDays(L.monthEnd(a), 1)) {
    const m = a.slice(0, 7), z = L.monthEnd(a); if (cals.asked.has(m)) continue;
    cals.asked.add(m);
    N.cal.read(L.pk(a).getTime() - 86400000, L.pk(z).getTime() + 172800000).then(raw => {
      const s = JSON.stringify(raw); if (!cals.on || cals.raw[m] === s) return;
      cals.raw[m] = s; for (const k of Object.keys(cals.days)) if (k.startsWith(m)) delete cals.days[k];
      Object.assign(cals.days, L.phoneDays(raw, a, z)); calsDraw();
    }, () => {});
  }
}
function calsDraw() { clearTimeout(cals.timer); cals.timer = setTimeout(() => { if (G.mode) calsDraw(); else renderAll(); }, 40); }
/* Those of day k, without the ones that are tasks here too (exported to Google Calendar, for example). own: the tasks of that day. */
function phoneOn(k, own) {
  const all = cals.on && cals.days[k]; if (!all) return [];
  const list = own || L.instances(store.tasks, k, k), name = s => s.trim().toLowerCase();
  return all.filter(e => !list.some(i => name(i.t.title) === name(e.t) && (e.a ? !i.t.time : !!i.t.time && i.due === e.s)));
}
/* The ones that take up time from day k to the next, for "What now?", Plan my day and "clashes with". */
function phoneBusy(k) { calsWant(k, L.addDays(k, 1)); return cals.on ? [...new Set([k, L.addDays(k, 1)].flatMap(d => phoneOn(d)).filter(e => !e.a && !e.f))].sort((a, b) => a.s - b.s) : []; }
const phName = e => e.t.trim() || t('phNoName');
const phC = e => '--c:' + (/^#[0-9a-f]{6}$/.test(e.c) ? e.c : 'var(--mute)'), phAt = (e, css = '') => `data-ph="${esc(e.id)}:${+e.s}:${+e.e}" style="${css}${phC(e)}"`;
/* "09:00 – 10:00" on day k, or only "09:00". Of an event over several days: "22:00 →", "All day", "→ 06:00". */
function phTime(e, k, short) {
  const a = L.pk(k).getTime(), b = L.pk(L.addDays(k, 1)).getTime(), s = e.s >= a, z = e.e <= b;
  return e.a || (!s && !z) ? t('allDay') : s && z ? clock(e.s) + (e.e > e.s && !short ? ' – ' + clock(e.e) : '') : s ? clock(e.s) + ' →' : '→ ' + clock(e.e);
}
const chip = (i, when = i.t.time ? I.fTime(i.t.time) + ' ' : '') => `<span class="chip${i.done ? ' done' : ''}" title="${esc((i.t.time ? I.fTime(i.t.time) + ' ' : '') + i.t.title)}" data-id="${esc(i.t.id)}" data-k="${i.k}" data-key="${esc(i.key)}"><i style="background:${esc((catOf(i.t.cat) || {}).color || 'var(--hot)')}"></i><span>${esc(when + i.t.title)}</span></span>`;
const phRow = (e, k) => `<li class="phr"><button ${phAt(e)}><em class="num">${esc(phTime(e, k))}</em><span>${esc(phName(e))}${e.p ? `<small>${esc(e.p)}</small>` : ''}</span></button></li>`;
const phChip = (e, k, f = s => s) => `<span class="chip pe" role="button" tabindex="0" title="${esc((e.a ? '' : phTime(e, k) + ' ') + phName(e))}" ${phAt(e)}><i></i><span>${esc((e.a ? '' : f(phTime(e, k, true)) + ' ') + phName(e))}</span></span>`;
/* The day's tasks and those events together, in the order of time. finished: the finished tasks are at the end of the list. */
function together(items, evs, row, phone, finished) {
  const ev = evs.slice(); let h = '';
  for (const i of items) { while (ev.length && (ev[0].a || ev[0].s < i.due || (finished && i.done))) h += phone(ev.shift()); h += row(i); }
  return h + ev.map(phone).join('');
}
function openPhone(b) { const [id, s, e] = b.dataset.ph.split(':'); N.cal.open(id, +s, +e).catch(() => toast(t('phCalApp'))); }
const moonMonths = (a, z) => [...new Set([a, L.addDays(a, 14), z].map(moon).filter(Boolean).map(r => LU.month(r.m, S.lang)))].join(' – ');
const holyTag = k => { const r = moon(k); return r && r.holy ? `<span class="moontag">${esc(moonText(r))}</span>` : ''; };
function dots(list, evs = []) {
  const open = list.filter(i => !i.done).sort((a, b) => b.t.prio - a.t.prio).slice(0, 3);
  const done = list.filter(i => i.done).slice(0, 3 - open.length);
  return open.map(i => { const c = catOf(i.t.cat); return `<u class="p${i.t.prio}"${c && i.t.prio === 1 ? ` style="background:${esc(c.color)}"` : ''}></u>`; }).join('') + '<u class="d"></u>'.repeat(done.length) +
    evs.slice(0, Math.max(1, 3 - open.length - done.length)).map(e => `<u class="pe" style="${phC(e)}"></u>`).join('');
}
function renderCal() {
  const mode = S.calMode || 'month', today = ui.paper ? '' : L.todayKey(), sel = ui.paper ? '' : ui.sel;
  $$('#calmode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === mode));
  const box = $('#calbody');
  if (mode === 'month') {
    const y = ui.month.getFullYear(), m = ui.month.getMonth();
    const first = L.key(new Date(y, m, 1)), last = L.key(new Date(y, m + 1, 0)), lm = moonMonths(first, last);
    $('#mon').innerHTML = esc(I.fMonth(ui.month)) + (lm ? `<small>${esc(lm)}</small>` : '');
    const lead = (new Date(y, m, 1).getDay() - S.weekStart + 7) % 7, map = byDay(first, last); calsWant(first, last);
    const fits = ui.big ? bigMonth(Math.ceil((lead + L.dim(y, m)) / 7)) : 0;
    let h = '<div class="wk">' + I.fWeekdays(S.weekStart, !!ui.big).map(d => `<span>${esc(d)}</span>`).join('') + `</div><div class="grid${fits ? ` bigm" style="--ch:${fits.h}px` : ''}">` + '<span></span>'.repeat(lead);
    for (let d = 1; d <= L.dim(y, m); d++) {
      const k = L.key(new Date(y, m, d)), list = map[k] || [], hn = hol(k), mo = moon(k), ph = phoneOn(k, list);
      const tasks = list.filter(i => i.t.kind !== 'event'), deg = tasks.length ? Math.round(360 * tasks.filter(i => i.done).length / tasks.length) : 0;
      const lab = I.fDate(k, { weekday: 'long', month: 'long', day: 'numeric' }) + (list.length ? `, ${list.length}` : '') + (ph.length ? ', ' + t('phN', { n: ph.length }) : '') + (hn ? ', ' + hn : '') + (mo && mo.holy ? ', ' + t('holyDay') : '');
      const cls = `day${k === today ? ' today' : ''}${k === sel ? ' sel' : ''}${hn ? ' hol' : ''}${mo && mo.holy ? ' mo' + mo.holy : ''}`;
      if (fits) { h += bigDay(k, cls, lab, list, ph, hn, mo, fits.n); continue; }
      h += `<button class="${cls}" data-k="${k}" data-drop aria-label="${esc(lab)}"><b${deg ? ` class="pr" style="--p:${deg}deg"` : ''}>${I.num(d)}</b><i>${dots(list, ph)}</i></button>`;
    }
    box.innerHTML = h + '</div>';
  } else if (mode === 'week') {
    const a = weekStartOf(ui.sel), b = L.addDays(a, 6), map = byDay(a, b); calsWant(a, b);
    $('#mon').textContent = I.fDate(a, { month: 'short', day: 'numeric' }) + ' – ' + I.fDate(b, { month: 'short', day: 'numeric', year: 'numeric' });
    if (ui.big) return weekPlan(box, a);
    let h = '';
    for (let i = 0; i < 7; i++) {
      const k = L.addDays(a, i), list = (map[k] || []).sort((x, y) => x.due - y.due), hn = hol(k);
      h += `<div class="wrow${k === today ? ' today' : ''}${k === ui.sel ? ' sel' : ''}" data-k="${k}" data-drop role="button" tabindex="0">
        <div class="wd"><small>${esc(I.fDate(k, { weekday: 'short' }))}</small><b>${I.num(L.pk(k).getDate())}</b></div>
        <div class="wl">${hn ? `<span class="holtag">${esc(hn)}</span>` : ''}${holyTag(k)}${together(list, phoneOn(k, list), i => chip(i), e => phChip(e, k))}</div></div>`;
    }
    box.innerHTML = h;
  } else if (mode === 'day') {
    dayView(box);
  } else if (mode === 'agenda') {
    const a = ui.sel, b = L.addDays(a, 30), map = byDay(a, b); calsWant(a, b);
    $('#mon').textContent = I.fDate(a, { month: 'short', day: 'numeric' }) + ' – ' + I.fDate(b, { month: 'short', day: 'numeric' });
    let h = '';
    for (let i = 0; i <= 30; i++) {
      const k = L.addDays(a, i), list = (map[k] || []).sort((x, y) => x.due - y.due), hn = hol(k), ph = phoneOn(k, list);
      if (!list.length && !hn && !ph.length) continue;
      h += `<h3>${esc(I.fDate(k, { weekday: 'long', month: 'short', day: 'numeric' }))}${hn ? `<small>${esc(hn)}</small>` : ''}${holyTag(k)}</h3>` +
        together(list, ph, i => `<button data-id="${esc(i.t.id)}" data-k="${i.k}"><em>${esc(I.fTime(i.t.time))}</em><span${i.done ? ' style="text-decoration:line-through;opacity:.6"' : ''}>${esc(i.t.title)}</span></button>`,
          e => `<button class="pe" ${phAt(e)}><em>${esc(phTime(e, k, true))}</em><span>${esc(phName(e))}</span></button>`);
    }
    box.innerHTML = `<div class="ag">${h || `<p class="note">${esc(t('eUp'))}</p>`}</div>`;
  } else {
    const y = ui.month.getFullYear(), map = byDay(`${y}-01-01`, `${y}-12-31`);
    $('#mon').textContent = I.num(y);
    let h = '<div class="yr">';
    for (let m = 0; m < 12; m++) {
      const lead = (new Date(y, m, 1).getDay() - S.weekStart + 7) % 7;
      let cells = (ui.paper ? I.fWeekdays(S.weekStart).map(d => `<s class="w">${esc(d)}</s>`).join('') : '') + '<s class="e"></s>'.repeat(lead);
      for (let d = 1; d <= L.dim(y, m); d++) {
        const k = L.key(new Date(y, m, d)), n = (map[k] || []).length;
        cells += `<s class="${n ? 'h' + Math.min(n, 3) : ''}${k === today ? ' t' : ''}${ui.paper && hol(k) ? ' hol' : ''}">${ui.paper ? I.num(d) : ''}</s>`;
      }
      h += `<button class="ym" data-mon="${m}"><h4>${esc(I.fmt(new Date(y, m, 1), { month: 'long' }))}</h4><div>${cells}</div></button>`;
    }
    box.innerHTML = h + '</div>' + (ui.paper ? holidaysOf(y) : '');
  }
}
/* The big month: how tall a day is, so that all weeks fit on the screen, and how many lines fit below its number. */
/* The public holidays of a year with their names, for the printed year. */
function holidaysOf(y) {
  const runs = []; let last;
  for (let k = `${y}-01-01`; k <= `${y}-12-31`; k = L.addDays(k, 1)) { const n = holFull(k); if (n && last && last.n === n && L.addDays(last.b, 1) === k) last.b = k; else if (n) runs.push(last = { n, a: k, b: k }); }
  const d = k => I.fDate(k, { month: 'short', day: 'numeric' });
  return `<p class="yh">${runs.map(r => `<span><b>${esc(d(r.a) + (r.b > r.a ? ' – ' + d(r.b) : ''))}</b> ${esc(r.n)}</span>`).join('')}</p>`;
}
function bigMonth(weeks) {
  const em = 16 * ui.zoom, [day, name, top] = ui.paper ? [1.3, 1.05, 4.1] : [1.5, 1.35, 13.9], line = name * em + 2;
  const h = Math.floor(Math.max(day * em + 9 + 2 * line, (ui.big - top * em - 5 * weeks) / weeks));
  return { h, n: Math.floor((h - day * em - 7) / line) };
}
const moonDay = mo => mo ? `<small class="ml${mo.holy ? ' h' : ''}">${mo.holy ? MOONS[mo.holy * 2 % 8] + ' ' : ''}${esc(t(mo.up ? 'moonUpS' : 'moonDownS', { d: mo.d }))}</small>` : '';
function bigDay(k, cls, lab, list, ph, hn, mo, n) {
  list = list.slice().sort((a, b) => a.done - b.done || a.due - b.due);
  const short = s => s.replace(/([\d០-៩])\s\S+/, '$1');                      // "9:00" and not "9:00 AM": the name needs the room (a mouse on it shows all)
  const all = []; together(list, ph, i => (all.push(chip(i, i.t.time ? short(I.fTime(i.t.time)) + ' ' : '')), ''), e => (all.push(phChip(e, k, short)), ''));
  if (hn) n--;
  const show = all.length > n ? all.slice(0, Math.max(0, n - 1)) : all, more = all.length - show.length;
  return `<div class="${cls} bigd" data-k="${k}" data-drop role="button" tabindex="0" aria-label="${esc(lab)}"><div class="dt"><b>${I.num(L.pk(k).getDate())}</b>${moonDay(mo)}</div>` +
    `${hn ? `<span class="holtag" title="${esc(hn)}">${esc(hn)}</span>` : ''}${show.join('')}${more ? `<em class="more">${esc(t('moreN', { n: I.num(more) }))}</em>` : ''}</div>`;
}
/* A time line: work hours shaded, tasks as tall as the time they need, a line for now. One for a day, seven side by side for a week. */
let PX = 56;                                       // the height of an hour, more with large text
const H1 = 3600000, tight = s => s.replace(/([\d០-៩]) /g, '$1\u00a0');       // "2:00 PM" stays on one line
function lineOf(k) {
  const base = L.pk(k).getTime(), end = L.pk(L.addDays(k, 1)).getTime(), all = L.instances(store.tasks, k, k).sort((a, b) => a.due - b.due), phone = phoneOn(k, all), whole = e => e.a || (e.s <= base && e.e >= end);
  const timed = all.filter(i => i.t.time).map(i => ({ i, s: i.due, e: i.due + Math.max(i.t.est || 30, 30) * 60000 }));
  for (const e of phone) if (!whole(e)) timed.push({ p: e, s: Math.max(e.s, base), e: Math.min(end, Math.max(e.e, e.s + 1800000)) });
  return { k, base, timed: timed.sort((x, y) => x.s - y.s), loose: all.filter(i => !i.t.time), days: phone.filter(whole), work: S.work ? L.workPeriods(S, k) : [], hr: ms => (ms - base) / H1 };
}
/* From 7 to 21, or longer when something is earlier or later. */
function hoursOf(lines) {
  let a = 7, b = 21; for (const d of lines) for (const [s, e] of [...d.timed.map(x => [x.s, x.e]), ...d.work.map(p => [p.rs, p.re])]) { a = Math.min(a, Math.floor(d.hr(s))); b = Math.max(b, Math.ceil(d.hr(e))); }
  return [Math.max(0, a), Math.min(24, b)];
}
function lineHtml(d, a, b, left) {                 // left: the room for the hours
  const y = ms => Math.round((Math.min(b, Math.max(a, d.hr(ms))) - a) * PX), now = Date.now();
  let h = `<div class="tline" data-a="${a}" data-k="${d.k}" data-drop style="height:${(b - a) * PX}px;--l:${left}">`;
  for (let i = a; i < b; i++) h += `<div class="tlh" style="top:${(i - a) * PX}px">${left === '0px' ? '' : `<small class="num">${esc(hh(i))}</small>`}</div>`;
  h += d.work.map(p => `<div class="tlw" style="top:${y(p.rs)}px;height:${y(p.re) - y(p.rs)}px"><small>💼</small></div>`).join('');
  /* Name and time in whole lines: one that does not fit is left out, not cut in half. */
  const wk = left === '0px', lh = wk ? 1.25 : 1.3, em = 16 * (ui.zoom || 1), fit = (html, ht, one) => one ? html : `<span class="tlt" style="max-height:${Math.max(1, Math.floor((ht - (wk ? .2 : .3) * em) / ((wk ? .78 : .85) * em * lh) + .05)) * lh}em">${html}</span>`;
  h += L.lanes(d.timed).map(x => { const top = y(x.s), ht = Math.max(Math.round(PX * .46), y(x.e) - top - 2), one = ht < (left === '0px' ? 34 : 40) * Math.max(1, ui.zoom) ? ' one' : '', at = `top:${top}px;height:${ht}px;left:calc(var(--l) + (100% - var(--l)) * ${x.lane / x.of});width:calc((100% - var(--l)) / ${x.of} - 3px);`;
    if (x.p) return `<button class="tlb pe${one}" ${phAt(x.p, at)}>${fit(`<b>${esc(phName(x.p))}</b> <small class="num">${esc(tight(phTime(x.p, d.k)))}</small>`, ht, one)}</button>`;
    const c = catOf(x.i.t.cat); return `<button class="tlb${one}${x.i.done ? ' done' : ''}" data-id="${esc(x.i.t.id)}" data-k="${x.i.k}" style="${at}--c:${esc(c ? c.color : 'var(--hot)')}">${fit(`<b>${esc(x.i.t.title)}</b> <small class="num">${esc(tight(I.fTime(x.i.t.time)))}</small>`, ht, one)}</button>`; }).join('');
  if (d.k === L.todayKey(now)) h += `<div class="tln" id="tl-now" data-base="${d.base}" style="top:${y(now)}px"${d.hr(now) < a || d.hr(now) > b ? ' hidden' : ''}></div>`;
  return h + '</div>';
}
function dayView(box) {
  const k = ui.sel, hn = hol(k); calsWant(k);
  const d = lineOf(k), [a, b] = hoursOf([d]); fitPaper(SHEET_UP - 150, a, b);
  $('#mon').textContent = I.fDate(k, { weekday: 'short', month: 'short', day: 'numeric' });
  box.innerHTML = `<div class="tlt">${hn ? `<span class="holtag">${esc(hn)}</span>` : ''}${holyTag(k)}${d.days.map(e => phChip(e, k)).join('')}${d.loose.map(i => chip(i)).join('')}</div>` +
    (k >= L.todayKey() && L.planTasks(store.tasks, k).length ? `<button class="btn sm planb" data-plan="${k}">🗓 ${esc(t('planDay'))}</button>` : '') +
    lineHtml(d, a, b, '3.9rem') + `<p class="hint tlhint">${esc(t('tlHint'))}</p>`;
}
/* The week on a big screen: the days, what lasts all day, and a time line for each day. */
function weekPlan(box, from) {
  const today = ui.paper ? '' : L.todayKey(), sel = ui.paper ? '' : ui.sel, days = [0, 1, 2, 3, 4, 5, 6].map(i => lineOf(L.addDays(from, i))), [a, b] = hoursOf(days);
  fitPaper(SHEET - 140 - 20 * Math.max(...days.map(d => d.days.length + d.loose.length + (hol(d.k) ? 1 : 0))), a, b);
  const head = days.map(({ k }) => { const mo = moon(k), hn = hol(k); return `<button class="wkd${k === today ? ' today' : ''}${k === sel ? ' sel' : ''}${hn ? ' hol' : ''}" data-k="${k}" data-drop><small>${esc(I.fDate(k, { weekday: 'short' }))}</small><b>${I.num(L.pk(k).getDate())}</b>${moonDay(mo)}</button>`; });
  const rows = days.map(d => { const hn = hol(d.k); return `<div data-k="${d.k}" data-drop>${hn ? `<span class="holtag" title="${esc(hn)}">${esc(hn)}</span>` : ''}${d.days.map(e => phChip(e, d.k)).join('')}${d.loose.map(i => chip(i)).join('')}</div>`; });
  let hours = ''; for (let i = a; i < b; i++) hours += `<small class="num" style="top:${(i - a) * PX}px">${esc(hh(i).replace(/:(?:00|០០)(?=\s)/, ''))}</small>`;
  box.innerHTML = `<div class="wkp"><div class="wkh"><i></i>${head.join('')}</div><div class="wka"><small>${esc(t('allDay'))}</small>${rows.join('')}</div>` +
    `<div class="wkt"><div class="wkn">${hours}</div>${days.map(d => lineHtml(d, a, b, '0px')).join('')}</div></div><p class="hint tlhint">${esc(t('wkHint'))}</p>`;
}
function calNav(dir) {
  const mode = S.calMode || 'month';
  if (mode === 'month') ui.month.setMonth(ui.month.getMonth() + dir);
  else if (mode === 'week') ui.sel = L.addDays(ui.sel, 7 * dir);
  else if (mode === 'day') ui.sel = L.addDays(ui.sel, dir);
  else if (mode === 'agenda') ui.sel = L.addDays(ui.sel, 30 * dir);
  else ui.month.setFullYear(ui.month.getFullYear() + dir);
  if (mode === 'week' || mode === 'agenda' || mode === 'day') { ui.month = firstOfMonth(ui.sel); renderList(); }
  renderCal();
}
function goTo(k) { ui.sel = k; ui.month = firstOfMonth(k); }
/* Three pages: Today (work + next up + today's tasks), Calendar (a day's tasks), Tasks (lists and filters). */
const PAGE_T = { today: 'today', cal: 'pCal', tasks: 'pTasks' };
function setPage(p, k) {
  if (!PAGE_T[p]) p = 'today';
  const was = ui.page; ui.page = p; document.body.dataset.page = p;
  if (p === 'today') { ui.view = 'day'; goTo(L.todayKey()); }
  else if (p === 'cal') { ui.view = 'day'; if (k) goTo(k); }
  else if (ui.view === 'day') ui.view = 'all';
  $('#pg-title').dataset.t = PAGE_T[p]; $('#pg-title').textContent = t(PAGE_T[p]);
  $$('#nav button').forEach(b => { if (b.dataset.pg === p) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (ui.select) endSelect();
  if (was !== p) window.scrollTo(0, 0);
  renderAll();
}

/* ---------- list ---------- */
/* On the Tasks page ui.cat is the open list: a list id, '' for all lists or STAR. Other pages always show every list. */
const STAR = '*';
const onTasks = () => ui.page === 'tasks';
const listId = () => onTasks() && ui.cat !== STAR ? ui.cat : '';
const query = () => onTasks() ? $('#q').value.trim() : '';
const plain = () => onTasks() && (ui.view === 'all' || ui.view === 'none');      // views that take new undated tasks and own order
const listTitle = () => ui.cat === STAR ? t('starred') : ui.cat && catOf(ui.cat) ? catName(catOf(ui.cat)) : t('allTasks');
const estText = m => m % 60 === 0 ? t('uHr', { n: I.num(m / 60) }) : m < 60 ? t('uMin', { n: I.num(m) }) : t('uHr', { n: I.num(Math.floor(m / 60)) }) + ' ' + t('uMin', { n: I.num(m % 60) });
const EMPTY = { none: 'eNone', day: 'eDay', up: 'eUp', late: 'eLate', all: 'eAll', done: 'eDone', events: 'eEvents' };
function listItems(now) {
  const today = L.todayKey(now); let items;
  switch (ui.view) {
    case 'day': items = L.instances(store.tasks, ui.sel, ui.sel); break;
    case 'up': items = L.upcoming(store.tasks, now, 3).filter(i => i.t.kind !== 'event'); break;
    case 'late': items = L.lateList(store.tasks, now); break;
    case 'events': items = live().filter(x => x.kind === 'event').map(x => mk(x, L.nextOcc(x, today) || x.date)); break;
    case 'done': items = [];
      for (const x of live()) {
        if (x.kind === 'event') continue;
        if (x.repeat) for (const k of Object.keys(x.doneOn || {})) items.push(mk(x, k)); else if (x.done) items.push(mk(x, x.date));
      }
      items.sort((a, b) => b.due - a.due); items = items.slice(0, 300); break;
    case 'none': items = live().filter(x => !x.date).map(x => mk(x, '')); break;
    default: items = live().filter(x => x.kind !== 'event' || L.nextOcc(x, today)).map(x => { const i = mk(x, L.showOcc(x, now)); if (!L.single(x) && x.kind !== 'event' && !L.nextOcc(x, today)) i.done = true; return i; });   // a repeat that has ended counts as finished
  }
  const q = query().toLowerCase();
  if (q) items = items.filter(i => (i.t.title + ' ' + (i.t.notes || '') + ' ' + i.t.subs.map(s => s.t).join(' ')).toLowerCase().includes(q));
  if (onTasks() && ui.cat) items = items.filter(i => ui.cat === STAR ? i.t.star : i.t.cat === ui.cat);
  if (ui.view !== 'done') {
    const s = S.sort === 'my' && !plain() ? 'time' : S.sort;       // own order belongs to the lists
    items.sort((a, b) => (a.done - b.done) || (s === 'my' ? L.byOrder(a.t, b.t) : s === 'prio' ? b.t.prio - a.t.prio || a.due - b.due : s === 'name' ? a.t.title.localeCompare(b.t.title) : a.due - b.due || L.byOrder(a.t, b.t)));
  }
  return items;
}
function rowHtml(i, now) {
  const x = i.t, ev = x.kind === 'event', late = L.isLate(i, now), c = catOf(x.cat);
  const missed = !i.done && !ev && x.repeat && i.due < now && !late;
  const up = ev && L.countsUp(x) && i.due < now, meta = !i.k ? [] : up ? [sinceText(x), spanText(i.k, L.todayKey(now))].filter(Boolean) : [ui.view === 'day' && i.k === ui.sel ? I.fTime(x.time) : I.fDate(i.k) + (x.time ? ' · ' + I.fTime(x.time) : '')];
  if (x.est) meta.push('⏱ ' + estText(x.est));
  if (x.repeat) { meta.push(I.repeatLabel(x.repeat)); const s = ev ? 0 : L.habitStreak(x, L.todayKey(now)); if (s >= 2) meta.push('🔥 ' + I.num(s)); if (L.yearsOn(x, i.k)) meta.push(yearsText(L.yearsOn(x, i.k))); }
  if (x.notes) meta.push(x.notes.split('\n')[0].slice(0, 60));
  const open = !i.done && x.subs.length > 0 && !ui.select && (ui.paper || ui.subs.has(x.id) !== onTasks());   // steps show on Tasks, fold on other pages; a tap flips it
  const steps = x.subs.length ? `<button class="stp num" data-steps aria-expanded="${open}" aria-label="${esc(t('fSubs'))}">${esc(I.num(x.subs.filter(s => s.d).length) + '/' + I.num(x.subs.length))}<svg class="ic" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>` : '';
  return `<li class="row${i.done ? ' done' : ''} p${x.prio}" data-id="${esc(x.id)}" data-k="${i.k}" data-key="${esc(i.key)}">
    ${ui.select ? `<button class="pick" aria-pressed="${ui.picked.has(i.key)}" aria-label="${esc(t('select'))}"><i>${CHECK}</i></button>` : ''}
    <button class="chk${ev ? ' ev' : ''}" aria-label="${esc(ev ? t('kindEvent') : i.done ? t('tUp') : t('complete'))}"><i>${ev ? FLAG : CHECK}</i></button>
    <button class="body"><span class="tt">${x.prio === 2 ? '<b>!</b>' : ''}${esc(x.title)}</span><span class="meta">${c ? `<i style="--c:${esc(c.color)}">${esc(catName(c))}</i>` : ''}${meta.map(m => `<span>${esc(m)}</span>`).join('')}</span></button>
    <span class="pill num${missed ? ' ms' : ''}" data-due="${i.due}" data-done="${i.done ? 1 : 0}" data-missed="${missed ? 1 : 0}"${ev ? ` data-ev="${i.k}"` : ''}${i.k ? '' : ' hidden'}></span>${ev || ui.select ? '' : `<button class="star" aria-pressed="${!!x.star}" aria-label="${esc(t('starW'))}">${STARI}</button>`}
    ${steps && !i.done ? `<div class="stw">${steps}${open ? `<ul class="stl">${x.subs.map((s, n) => `<li><button data-sub="${n}" aria-pressed="${!!s.d}"><i>${CHECK}</i><span>${esc(s.t)}</span></button></li>`).join('')}</ul>` : ''}</div>` : ''}</li>`;
}
const GROUPS = { late: 'tLate', today: 'today', tomorrow: 'tomorrowW', week: 'gWeek', later: 'gLater', none: 'noDate' };
function rowsHtml(items, now) {
  if (ui.view === 'events') {                                      // what is coming, then what has passed (the latest first)
    const old = items.filter(i => i.due < now); if (S.sort !== 'name' && S.sort !== 'prio') old.reverse();
    const part = (k, l) => l.length ? `<li class="gh none">${esc(t(k))}</li>` + l.map(i => rowHtml(i, now)).join('') : '';
    return items.filter(i => i.due >= now).map(i => rowHtml(i, now)).join('') + part('sinceW', old.filter(i => L.countsUp(i.t))) + part('pastW', old.filter(i => !L.countsUp(i.t)));
  }
  if (!onTasks() || S.sort !== 'time' || (ui.view !== 'all' && ui.view !== 'up')) return items.map(i => rowHtml(i, now)).join('');
  let g = '';
  return items.map(i => { const k = L.groupOf(i, now), head = k === g ? '' : `<li class="gh ${k}">${esc(t(GROUPS[k]))}</li>`; g = k; return head + rowHtml(i, now); }).join('');
}
/* Today starts with the tasks left over from earlier days, and one button that moves them all to today. */
const OLD_MAX = 5;
function oldHtml(now) {
  const today = L.todayKey(now), old = ui.page === 'today' ? L.lateList(store.tasks, now).filter(i => i.k < today) : [];
  if (!old.length) return '';
  return `<li class="gh late"><span>${esc(t('tLate'))} (${I.num(old.length)})</span><button class="btn sm" data-tip="late">${esc(t('toToday'))}</button></li>` + old.slice(0, OLD_MAX).map(i => rowHtml(i, now)).join('') +
    (old.length > OLD_MAX ? `<li class="fin"><button data-old>${esc(t('moreN', { n: old.length - OLD_MAX }))}${CHEV}</button></li>` : '') + `<li class="gh today">${esc(t('today'))}</li>`;
}
function renderList() {
  const now = Date.now(); let items = listItems(now), fin = [];
  if (ui.view === 'day') calsWant(ui.sel);
  const ph = ui.view === 'day' && !ui.select ? phoneOn(ui.sel, items) : [];
  if (plain()) { fin = items.filter(i => i.done).sort((a, b) => (b.t.doneAt || 0) - (a.t.doneAt || 0)); items = items.filter(i => !i.done); }
  $$('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === ui.view));
  const lateN = L.lateList(store.tasks, now).length;
  $('#tab-late').innerHTML = esc(t('tLate')) + (lateN ? `<em>${I.num(lateN)}</em>` : '');
  const left = {}; for (const x of store.tasks) if (!x.deleted && x.kind !== 'event' && (x.repeat || !x.done)) left[x.cat] = (left[x.cat] || 0) + 1;
  $('#cats').innerHTML = `<button data-c="${STAR}" aria-pressed="${ui.cat === STAR}" aria-label="${esc(t('starred'))}">${STARI}<span class="wo">${esc(t('starred'))}</span></button><button data-c="" aria-pressed="${!ui.cat}">${esc(t('allTasks'))}</button>` +
    store.cats.map(c => `<button data-c="${esc(c.id)}" aria-pressed="${ui.cat === c.id}"><i style="background:${esc(c.color)}"></i>${esc(catName(c))}${left[c.id] ? `<small class="num">${I.num(left[c.id])}</small>` : ''}</button>`).join('') +
    `<button data-newlist>+ ${esc(t('newList'))}</button>`;
  $('#lh').textContent = ui.page === 'today' ? t('todayTasks') : ui.view === 'day' ? I.fDate(ui.sel, { weekday: 'long', month: 'long', day: 'numeric' }) :
    listTitle();
  const pl = ui.page === 'today' ? L.planLoad(store.tasks, L.todayKey(now), now) : { min: 0 };
  $('#lplan').textContent = pl.min ? '⏱ ' + t('planned', { t: estText(pl.min) }) : '';
  const hd = ui.view === 'day' ? holFull(ui.sel) : '', md = ui.page === 'cal' ? moonText(moon(ui.sel), true) : '';      // Today has its moon day in the header
  $('#hol').innerHTML = (hd ? `<b>${esc(hd)}</b>` : '') + (md ? `<span>${esc(md)}</span>` : '');
  $('#sort').value = S.sort;
  $('#selb').setAttribute('aria-pressed', ui.select);
  const empty = query() ? 'noMatch' : ui.page === 'today' ? 'eToday' : onTasks() && ui.cat === STAR ? 'eStar' : plain() && fin.length ? 'eAllDone' : ui.view === 'all' && ui.cat ? 'eList' : EMPTY[ui.view];
  const only = !items.length && fin.length && query(), finT = esc(t('completedN', { n: I.num(fin.length) }));     // a search that finds only finished tasks shows them at once
  $('#list').innerHTML = oldHtml(now) + (ph.length && !(items.length && S.sort === 'time') ? ph.map(e => phRow(e, ui.sel)).join('') : '') +
    (items.length ? ph.length && S.sort === 'time' ? together(items, ph, i => rowHtml(i, now), e => phRow(e, ui.sel), true) : rowsHtml(items, now) : only ? '' : `<li class="empty">${esc(t(empty))}</li>`) +
    (fin.length ? (only ? `<li class="gh none">${finT}</li>` : `<li class="fin"><button data-fin aria-expanded="${!!ui.fin}">${finT}<svg class="ic" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button></li>`) + (ui.fin || only ? fin.slice(0, 100).map(i => rowHtml(i, now)).join('') : '') : '');
  renderTips(now);
  renderBulk();
  tick(true);
}

/* ---------- smart tips (rule-based, offline) ---------- */
const hh = h => I.fTime(L.pad(h) + ':00');
function renderTips(now) {
  const box = $('#tips'), today = L.todayKey(now);
  const show = S.tips && ui.view === 'day' && ui.sel === today && S.tipsOff !== today && !ui.select;
  const ins = show ? L.insights(store, now) : [];
  box.hidden = !ins.length; if (!ins.length) { box.innerHTML = ''; return; }
  const line = x => {
    switch (x.type) {
      case 'plan': return [t('tipPlan', { n: I.num(x.n) }), `<button class="btn sm" data-tip="plan">${esc(t('planDay'))}</button>`];
      case 'busy': return [t('tipBusy', { n: x.n, m: x.move }), `<button class="btn sm" data-tip="spread">${esc(t('spreadOut'))}</button>`];
      case 'habit': return [t('tipHabit', { n: x.n, x: x.title }), `<button class="btn sm" data-tip="habit" data-id="${esc(x.id)}">${esc(t('complete'))}</button>`];
      case 'best': return [t('tipBest', { a: hh(x.from), b: hh(x.to) }), ''];
    }
    return ['', ''];
  };
  box.innerHTML = `<div class="th"><b>✨ ${esc(t('tipsTitle'))}</b><button class="ib" data-tip="off" aria-label="${esc(t('hideToday'))}">✕</button></div>` +
    ins.map(x => { const [txt, btn] = line(x); return `<p><span>${esc(txt)}</span>${btn}</p>`; }).join('');
}
function tipAction(b) {
  const now = Date.now(), today = L.todayKey(now), before = snapshot();
  switch (b.dataset.tip) {
    case 'plan': openPlan(today); return;
    case 'off': S.tipsOff = today; persist(); renderList(); return;
    case 'late': {
      const late = L.lateList(store.tasks, now).filter(i => L.single(i.t) && i.k < today);
      for (const i of late) { i.t.date = today; i.t.snooze = {}; i.t.up = now; }
      persist(); renderAll(); withUndo(t('movedN', { n: late.length }), before); return;
    }
    case 'spread': {
      const moves = L.spreadDay(store.tasks, L.addDays(today, 1), 5);
      for (const [x, d] of moves) { x.date = d; x.snooze = {}; x.up = now; }
      persist(); renderAll(); withUndo(t('spreadDone', { n: moves.length }), before); return;
    }
    case 'habit': { const x = byId(b.dataset.id); if (x) toggle(mk(x, today)); return; }
  }
}
function renderAll() { renderCal(); renderList(); renderHero(Date.now()); }

/* ---------- ticking ---------- */
function tick(quiet) {
  const now = Date.now();
  for (const p of $$('#list .pill')) {
    if (p.dataset.done === '1') { p.textContent = t('doneW'); continue; }
    if (p.dataset.missed === '1') { p.textContent = t('missed'); continue; }
    const ms = +p.dataset.due - now, ev = p.dataset.ev, x = ev && byId(p.closest('li').dataset.id);
    if (ev) { if (x) p.textContent = evText(x, ev, now); continue; }
    p.textContent = ms >= 0 ? pill(ms) : pill(ms) + ' ' + t('late');
    p.classList.toggle('lt', ms < 0);
  }
  const nl = $('#tl-now'); if (nl) nl.style.top = Math.round(((now - nl.dataset.base) / 3600000 - nl.parentNode.dataset.a) * PX) + 'px';
  if (!quiet && ui.heroDue && ui.heroDue > ui.lastTick && ui.heroDue <= now) timesUp(now);          // first: renderHero already goes on to what is next
  if (!(now < ui.heroHold)) renderHero(now);
  ui.lastTick = now;
  focusTick(now);
}
function timesUp(now) {
  ui.heroHold = now + 1200; for (const x of 'dhms') $('#cd-' + x).textContent = I.num('00');
  const h = $('#nu'); h.classList.remove('boom'); void h.offsetWidth; h.classList.add('boom');
  N.vibrate(700);
  toast(t(ui.heroDay ? 'today' : 'timesUp') + ': ' + $('#h-title').textContent);
  setTimeout(() => { ui.heroHold = 0; ui.heroKey = null; renderAll(); }, 1200);
}

/* ---------- actions on tasks ---------- */
function setDone(x, k, on, at) {
  if (x.repeat && L.single(x)) {                  // repeat after done: finishing sets the next date
    const d = L.todayKey(at || Date.now());
    if (on) { x.doneOn[d] = at || Date.now(); x.date = L.nextAfter(x.repeat, d); x.snooze = {}; x.subs.forEach(s => { s.d = false; }); }
    else { delete x.doneOn[k]; x.date = k; }
    x.up = Date.now(); return;
  }
  if (x.repeat) { if (on) { x.doneOn[k] = at || Date.now(); x.subs.forEach(s => { s.d = false; }); } else delete x.doneOn[k]; }   // next time starts with fresh steps
  else { x.done = on; x.doneAt = on ? (at || Date.now()) : 0; }
  if (on && x.snooze) delete x.snooze[k];
  x.up = Date.now();
}
function snapshot() { return JSON.stringify(store.tasks); }
function withUndo(msg, before) { toast(msg, () => { store.tasks = JSON.parse(before).map(L.normTask); persist(); renderAll(); }); }
function toggle(i) {
  if (i.t.kind === 'event') return openEdit(i.t, i.k);
  const before = snapshot(), on = !i.done;
  setDone(i.t, i.k, on);
  persist(); renderAll();
  if (on) { withUndo(i.t.repeat && L.single(i.t) ? t('nextOn', { d: I.fDate(i.t.date) }) : t('markedDone'), before); N.vibrate(20); }
}
function trashTask(x) {
  const before = snapshot();
  x.deleted = Date.now(); x.up = Date.now(); x.pin = false;
  persist(); renderAll();
  withUndo(t('trashed'), before);
}
/* One day of a repeating task: taken out of the series, or moved as a task of its own. The others stay. */
function skipOne(x, k) {
  const before = snapshot(); x.skip = Object.assign({}, x.skip, { [k]: 1 }); delete x.snooze[k]; x.up = Date.now();
  persist(); renderAll(); withUndo(t('skipped', { d: I.fDate(k) }), before);
}
function moveOne(x, k, to, time) {
  if (!L.validKey(to) || (to === k && time === x.time)) return false;
  const before = snapshot(), now = Date.now(), c = L.normTask(JSON.parse(JSON.stringify(x)));
  Object.assign(c, { id: L.uid(), repeat: null, date: to, time, doneOn: {}, snooze: {}, skip: undefined, pin: false, ord: null, focusMin: 0, created: now, up: now }); delete c.skip;
  x.skip = Object.assign({}, x.skip, { [k]: 1 }); delete x.snooze[k]; x.up = now; store.tasks.push(c);
  persist(); renderAll(); withUndo(t('movedOne', { d: movedText(k, x.time, to, time) }) + clashNote(c, to), before);
  return true;
}
const movedText = (k, was, to, time) => [to === k ? '' : I.fDate(to), time === was ? '' : I.fTime(time)].filter(Boolean).join(' · ');
/* The task of day k goes to another day, another time or both. Of a repeating task only that day moves. */
function moveTo(x, k, to, time = x.time) {
  if (!L.single(x)) return moveOne(x, k, to, time);
  if (!L.validKey(to) || (x.date === to && x.time === time)) return false;
  const before = snapshot(), msg = movedText(x.date, x.time, to, time);
  Object.assign(x, { date: to, time, snooze: {}, up: Date.now() });
  persist(); renderAll(); withUndo(t('movedTo', { d: msg }) + (time ? clashNote(x, to) : ''), before);
  return true;
}
function newTask(o) {
  return L.normTask(Object.assign({ rems: S.rems.slice(), created: Date.now(), up: Date.now() }, o));
}
function addTasks(list) {
  for (const o of list) store.tasks.push(newTask(o));
  persist(); renderAll();
}

/* ---------- quick add ---------- */
function quickParse() { return L.parseQuick($('#qa-in').value, Date.now(), store.cats); }
function quickPreview() {
  const v = $('#qa-in').value.trim();
  if (!v) { $('#qa-prev').innerHTML = ''; return; }
  const r = quickParse(), bits = [];
  if (r.star) bits.push('★');
  if (r.date) { bits.push(I.fDate(r.date)); calsWant(r.date); } else if (plain()) bits.push(t('noDate'));
  if (r.time) bits.push(I.fTime(r.time));
  if (r.repeat) bits.push(I.repeatLabel(r.repeat, true));
  if (r.est) bits.push('⏱ ' + estText(r.est));
  const g = listId() ? { cat: '', prio: guesses(r).prio } : guesses(r);
  if (r.cat) bits.push('#' + catName(catOf(r.cat)));
  if (r.catName) bits.push('#' + r.catName);
  if (g.cat) bits.push('✨ #' + catName(catOf(g.cat)));
  const p = r.prio ?? g.prio;
  if (p === 2) bits.push((r.prio == null ? '✨ ' : '') + t('pHigh')); else if (p === 0) bits.push((r.prio == null ? '✨ ' : '') + t('pLow'));
  $('#qa-prev').innerHTML = bits.map(b => `<span>${esc(b)}</span>`).join('');
}
/* Smart guesses for what quick add did not say: category learned from your tasks, priority from words. */
function guesses(r) {
  if (!S.smartGuess) return { cat: '', prio: null };
  return { cat: r.cat || r.catName ? '' : L.guessCat(store.tasks, r.title, store.cats), prio: r.prio == null ? L.guessPrio(r.title) : null };
}
function clashNote(x, k) {
  const c = L.clashes(store.tasks, x, k)[0], p = c || !k ? null : L.phoneClash(phoneBusy(k), x, k);
  return c || p ? ' · ' + t('clash', { x: c ? c.title : phName(p), time: c ? I.fTime(c.time) : clock(p.s) }) : '';
}
/* Date for a new task: the open day, no date in a list, else today. */
const newDate = () => ui.view === 'day' ? ui.sel : plain() ? '' : L.todayKey();
/* The day to show for a task: its own, or the next day of its repeat. */
const dayOf = x => !x.date || L.single(x) ? x.date : L.nextOcc(x, x.date > L.todayKey() ? x.date : L.todayKey()) || x.date;
/* When a task takes place, to see whether an edit changed it. */
const whenKey = x => { const r = x.repeat; return [x.date, ...(r ? [r.f, r.n || 1, r.f === 'week' ? (r.days && r.days.length ? r.days.slice().sort() : L.pk(x.date).getDay()) : '', r.nth || '', r.dow ?? '', r.until || '', !!r.after] : [])].join(); };
/* The calendar goes to the day of a task you add or change. Today stays on today, so the message names the day instead. */
function showDay(date) {
  if (!date) return '';
  if (ui.page === 'cal') goTo(date);
  return ui.page === 'today' && date !== L.todayKey() ? ' · ' + I.fDate(date) : '';
}
function quickAdd(e) {
  e.preventDefault();
  if (!$('#qa-in').value.trim()) return openEdit(null, newDate());
  const x = fromQuick(quickParse()), date = dayOf(x);
  store.tasks.push(x);
  $('#qa-in').value = ''; quickPreview();
  const day = showDay(date);
  persist(); renderAll();
  toast(t('added') + day + clashNote(x, date));
}
function fromQuick(r) {
  const g = guesses(r);
  let cat = r.cat || listId() || g.cat || '';
  if (r.catName) {
    const c = { id: L.uid(), name: r.catName, color: ['#2f6fde', '#d68a00', '#8b4fd6', '#d63a8a', '#1f8a8a'][store.cats.length % 5], up: Date.now() };
    store.cats.push(c); cat = c.id;
  }
  const date = r.date || newDate();
  return newTask({ title: r.title.slice(0, 140), date, time: r.time, repeat: r.repeat, prio: r.prio ?? g.prio ?? 1, cat, est: r.est, star: r.star || (onTasks() && ui.cat === STAR) });
}

/* ---------- a pasted list: many tasks, or one task with steps ---------- */
function openPaste(text) {
  $('#p-paste').innerHTML = `<div class="ph"><h2>${esc(t('pasteT'))}</h2><button class="ib" data-close aria-label="${esc(t('close'))}">${X}</button></div>
    <textarea id="pt-in" rows="8" maxlength="20000" placeholder="${esc(t('pastePh'))}" aria-label="${esc(t('pasteT'))}"></textarea>
    <p class="note">${esc(t('pasteNote'))}</p>
    <div class="acts pbtn"><button class="btn" data-pt="one"></button><button class="btn pri" data-pt="many"></button></div>`;
  $('#pt-in').value = text || ''; openPanel('p-paste'); pasteUi();
  if (!text) setTimeout(() => $('#pt-in').focus(), 60);
}
function pasteUi() {
  const n = L.parseLines($('#pt-in').value).items.length, many = $('[data-pt=many]'), one = $('[data-pt=one]');
  many.textContent = t(n === 1 ? 'pasteMany1' : 'pasteMany', { n: I.num(n) }); one.textContent = t('pasteOne');
  many.disabled = !n; one.disabled = n < 2;
}
$('#p-paste').addEventListener('input', pasteUi);
$('#p-paste').addEventListener('click', e => {
  const b = e.target.closest('[data-pt]'); if (!b) return;
  const r = L.parseLines($('#pt-in').value); if (!r.items.length) return;
  if (b.dataset.pt === 'one') {
    openEdit(null, newDate()); $('#e-title').value = r.head.slice(0, 140);
    ui.draft.subs = r.items.map(x => ({ t: x.slice(0, 140), d: false })); subsHtml(); return;
  }
  const before = snapshot();
  for (const l of r.items) store.tasks.push(fromQuick(L.parseQuick(l, Date.now(), store.cats)));
  closeSheet(); persist(); renderAll(); withUndo(t('pastedN', { n: I.num(r.items.length) }), before);
});

/* ---------- sheets ---------- */
function openPanel(id) {
  $$('#sheet .panel').forEach(p => { p.hidden = p.id !== id; });
  $('#sheet').hidden = false; ui.panel = id;
  $('#' + id).scrollTop = 0;
}
function closeSheet() {
  if (ui.panel === 'p-ai' && window.AI.isBusy()) window.AI.stop();
  $('#sheet').hidden = true; ui.panel = null; ui.editing = null;
  const n = ui.next; ui.next = null; if (n) setTimeout(() => window.onIntent(n));       // what was tapped while a form was open
}
/* Closed by the person: X, Cancel, Back or a tap beside the form. What was typed can come back. */
function dismiss() {
  const f = typed() && formState(); closeSheet();
  if (f) toast(t('notSaved'), () => bringBack(f));
}
/* The open form with everything in it, for Undo and for when Android closes the app meanwhile. */
function formState() {
  if (ui.panel === 'p-paste') return { paste: $('#pt-in').value };
  return { id: ui.editing, occ: ui.occ, draft: ui.draft, v: Object.fromEntries(formFields().map(e => [e.id, e.type === 'checkbox' ? e.checked : e.value])) };
}
function bringBack(f) {
  if (f.paste) return openPaste(f.paste);
  const x = byId(f.id); openEdit(x && !x.deleted ? x : null, f.occ);
  ui.draft = f.draft; kindUi(); remChips(ui.draft.rems); dayChips(ui.draft.days); subsHtml(); starUi();
  formFields().forEach(e => { if (e.id in f.v) { if (e.type === 'checkbox') e.checked = f.v[e.id]; else e.value = f.v[e.id]; } });
  dateUi(); repUi(); linksUi();
}

/* edit */
/* Reminder times, in a task and in Settings: the usual ones, your own, and a row to add one ("3 days before"). */
const REM_UNITS = [[1, 'minutesW'], [60, 'hours'], [1440, 'days'], [10080, 'uweek']], byNum = (a, b) => a - b;
function remHtml(sel) {
  return [...new Set([...REM_CHOICES, ...S.rems, ...sel])].sort(byNum).map(m => `<button type="button" data-m="${m}" aria-pressed="${sel.includes(m)}">${esc(I.remLabel(m))}</button>`).join('') +
    `<button type="button" data-remx aria-expanded="false">+ ${esc(t('remOther'))}</button><span class="remx" hidden><input type="number" min="1" max="99" inputmode="numeric" placeholder="3" aria-label="${esc(t('remOther'))}">
    <select aria-label="${esc(t('before'))}">${REM_UNITS.map(([v, k]) => `<option value="${v}"${v === 1440 ? ' selected' : ''}>${esc(t(k) + ' ' + t('before'))}</option>`).join('')}</select><button type="button" class="btn sm pri" data-remadd>${esc(t('add'))}</button></span>`;
}
const remTyped = box => { const n = box.querySelector('.remx').hidden ? 0 : Math.round(+box.querySelector('.remx input').value); return n > 0 ? Math.min(99, n) * box.querySelector('.remx select').value : 0; };
function remTap(e, box, sel, set) {
  const b = e.target.closest('button'), x = box.querySelector('.remx'), inp = x.querySelector('input'); if (!b) return;
  if ('remx' in b.dataset) { x.hidden = !x.hidden; b.setAttribute('aria-expanded', !x.hidden); if (!x.hidden) inp.focus(); return; }
  const add = 'remadd' in b.dataset, m = add ? remTyped(box) : +b.dataset.m;
  if (add && !m) { inp.focus(); return; }
  const has = sel.includes(m), r = add && has ? sel : has ? sel.filter(v => v !== m) : [...sel, m].sort(byNum);
  set(r); if (add) box.innerHTML = remHtml(r); else b.setAttribute('aria-pressed', !has);
}
const remChips = sel => { $('#e-rems').innerHTML = remHtml(sel); };
/* A step or a reminder time that was typed but not added yet is saved too. */
function takeTyped() {
  const s = $('#e-sub').value.trim(), m = remTyped($('#e-rems')), d = ui.draft;
  if (s) { d.subs.push({ t: s, d: false }); $('#e-sub').value = ''; }
  if (m && !d.rems.includes(m)) d.rems.push(m);
}
function dayChips(days) {
  const names = [];
  for (let i = 0; i < 7; i++) names.push((S.weekStart + i) % 7);
  $('#e-days').innerHTML = names.map(d => `<button type="button" data-d="${d}" aria-pressed="${days.includes(d)}">${esc(I.fmt(new Date(2026, 1, 1 + d), { weekday: 'short' }))}</button>`).join('');
}
function subsHtml() {
  $('#e-subs').innerHTML = ui.draft.subs.map((s, i) => `<div class="sub"><input type="checkbox" data-i="${i}" ${s.d ? 'checked' : ''} aria-label="${esc(t('complete'))}"><input type="text" data-si="${i}" maxlength="140"><button type="button" data-x="${i}" aria-label="${esc(t('del'))}">${X}</button></div>`).join('');
  $$('#e-subs input[type=text]').forEach(inp => { inp.value = ui.draft.subs[+inp.dataset.si].t; });
}
const repUnit = () => { const v = $('#e-rep').value; return v === 'custom' ? $('#e-unit').value : v; };
function repUi() {
  const v = $('#e-rep').value, unit = repUnit();
  $('#e-custom').hidden = v !== 'custom';
  const can = !!v && v !== 'wkd' && v !== 'holy' && ui.draft.kind !== 'event', after = can && $('#e-after').checked;
  $('#e-afterw').hidden = !can;
  $('#e-dayswrap').hidden = after || unit !== 'week';
  $('#e-nthw').hidden = after || !(unit === 'month' || unit === 'year'); nthUi();
  $('#e-untilw').hidden = !v || after; evUi();
}
/* A month or a year: on the day of the date above, or on "the 1st Monday". */
function nthUi() {
  const k = $('#e-date').value, d = L.pk(k && L.validKey(k) ? k : L.todayKey()), on = !!$('#e-nth').value;
  $('#e-nth').options[0].textContent = repUnit() === 'year' ? I.fmt(d, { month: 'short', day: 'numeric' }) : t('dayN', { n: d.getDate() });
  $('#e-dowl').hidden = !on; if (!on) $('#e-dow').value = String(d.getDay());
}
/* Put a repeat into the form. */
function setRepeat(r) {
  $('#e-rep').querySelector('[value=holy]').hidden = !S.lunar && !(r && r.f === 'holy');
  $('#e-rep').value = !r ? '' : (r.n > 1 ? 'custom' : r.f);
  $('#e-n').value = r && r.n > 1 ? r.n : 2; $('#e-unit').value = r && !['wkd', 'holy'].includes(r.f) ? r.f : 'day';
  $('#e-until').value = (r && r.until) || ''; $('#e-after').checked = !!(r && r.after);
  $('#e-dow').innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i => (S.weekStart + i) % 7).map(d => `<option value="${d}">${esc(I.fmt(new Date(2026, 1, 1 + d), { weekday: 'long' }))}</option>`).join('') + `<option value="">${esc(t('nthDay'))}</option>`;
  $('#e-nth').value = r && r.nth ? String(r.nth) : ''; if (r && r.nth) $('#e-dow').value = r.dow == null ? '' : String(r.dow);
}
function kindUi() {
  const ev = ui.draft.kind === 'event';
  $$('#e-kind button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === ui.draft.kind));
  $('#e-star').hidden = ev; $('#e-done').hidden = ev || !ui.editing; dateUi(); repUi();
  $('#e-h').textContent = t(ui.editing ? (ev ? 'editEvent' : 'editTask') : (ev ? 'newEvent' : 'newTask'));
}
/* quick dates: today, tomorrow, next Monday, or none */
function quickDates() {
  const td = L.todayKey(), wd = L.pk(td).getDay();
  return [[td, 'today'], [L.addDays(td, 1), 'tomorrowW'], [L.addDays(td, ((8 - wd) % 7) || 7), 'nextMon'], ['', 'noDate']];
}
function dateUi() {
  const v = $('#e-date').value, ev = ui.draft.kind === 'event', seen = new Set(); calsWant(v);
  $('#e-dq').innerHTML = quickDates().filter(([k]) => !(ev && !k) && !seen.has(k) && seen.add(k)).map(([k, l]) => `<button type="button" data-dq="${k}" aria-pressed="${v === k}">${esc(t(l))}</button>`).join('');
  $('#e-undated').hidden = !!v || ev; nthUi(); evUi();
}
/* A countdown: the switch to count up (on by itself for a past day), and the age or the days while the date is chosen. */
function evUi() {
  const ev = ui.draft.kind === 'event', k = $('#e-date').value, r = ev ? readRepeat() : null, today = L.todayKey(), ok = L.validKey(k); let s = '';
  $('#e-sincew').hidden = !ev || !!r;
  if (ui.draft.since == null) $('#e-since').checked = ev && !r && ok && k < today;
  if (ev && r && ok) { const x = { kind: 'event', date: k, repeat: r }, n = L.nextOcc(x, today); if (n && L.yearsOn(x, n)) s = t('evNext', { d: I.fDate(n) }) + ageText(x, n); }
  else if (ev && ok && k < today) s = [daysText(L.dayDiff(k, today)), spanText(k, today)].filter(Boolean).join(' · ');
  $('#e-evh').hidden = !ev; $('#e-evh').textContent = s || t('evHint'); $('#e-evh').classList.toggle('on', !!s);
}
$('#e-since').addEventListener('change', e => { ui.draft.since = e.target.checked; });
const LICON = { web: '🔗', mail: '✉️', tel: '📞' };
function linksUi() {
  const l = L.links($('#e-title').value + '\n' + $('#e-notes').value);
  $('#e-links').hidden = !l.length;
  $('#e-links').innerHTML = l.map(x => `<button type="button" data-url="${esc(x.url)}">${LICON[x.type]} ${esc(x.show.length > 34 ? x.show.slice(0, 33) + '…' : x.show)}</button>`).join('');
}
function starUi() { $('#e-star').setAttribute('aria-pressed', !!ui.draft.star); $('#e-star').innerHTML = STARI; }
const EST = [0, 10, 15, 30, 45, 60, 90, 120, 180, 240];
function estUi(v = 0) {
  const o = EST.includes(v) ? EST : [...EST, v].sort((a, b) => a - b);
  $('#e-est').innerHTML = o.map(m => `<option value="${m}">${esc(m ? estText(m) : t('estNone'))}</option>`).join(''); $('#e-est').value = String(v);
}
function openEdit(x, k, kind) {
  ui.editing = x ? x.id : null; ui.occ = k || (x ? x.date : ui.sel);
  const base = x || newTask({ date: k ?? ui.sel, cat: listId(), star: onTasks() && ui.cat === STAR, kind: kind || (ui.view === 'events' ? 'event' : 'task'), rems: kind === 'event' || ui.view === 'events' ? [1440] : S.rems.slice() });
  ui.draft = { kind: base.kind, subs: base.subs.map(s => ({ t: s.t, d: !!s.d })), rems: base.rems.slice(), days: (base.repeat && base.repeat.days) || [L.pk(base.date || L.todayKey()).getDay()], star: !!base.star, since: x && x.kind === 'event' ? !!x.since : null };
  $('#e-since').checked = !!base.since;
  $('#e-title').value = base.title; $('#e-date').value = base.date; $('#e-time').value = base.time;
  setRepeat(base.repeat);
  $('#e-nag').innerHTML = [0, 5, 10, 15, 30].map(n => `<option value="${n}">${esc(n ? t('nagEvery', { n }) : t('off'))}</option>`).join('');
  $('#e-nag').value = String(base.nag || 0);
  $('#e-prio').value = String(base.prio); $('#e-alarm').checked = !!base.alarm; $('#e-pin').checked = !!base.pin;
  $('#e-cat').innerHTML = `<option value="">${esc(t('noCat'))}</option>` + store.cats.map(c => `<option value="${esc(c.id)}">${esc(catName(c))}</option>`).join('');
  $('#e-cat').value = base.cat || '';
  $('#e-notes').value = base.notes || ''; $('#e-sub').value = '';
  estUi(base.est); starUi(); dateUi(); linksUi();
  remChips(ui.draft.rems); dayChips(ui.draft.days); subsHtml(); repUi(); kindUi(); tplChips();
  $('#e-del').hidden = !x; $$('#e-more [data-ex]').forEach(b => { b.hidden = !x; });
  const sk = x && !L.single(x) ? (L.occursOn(x, ui.occ) ? ui.occ : L.nextOcc(x, L.todayKey())) : null, sb = $('#e-skip');
  sb.hidden = !sk || L.isDone(x, sk); sb.dataset.k = sk || ''; if (sk) sb.textContent = t('skipOne', { d: I.fDate(sk, { month: 'short', day: 'numeric' }) });
  if (x) {
    const done = $('#e-done'), d = occOf(x, ui.occ), on = L.isDone(x, d); done.setAttribute('aria-pressed', on);
    done.textContent = (on ? '✓ ' + t('doneW') : t('complete')) + (x.repeat ? ' · ' + I.fDate(d, { weekday: 'short', month: 'short', day: 'numeric' }) : '');
  }
  openPanel('p-edit'); ui.clean = formKey();
  if (!x) setTimeout(() => $('#e-title').focus(), 60);
}
/* The day that is meant when x was opened on day k: a repeating task does not fall on every day. */
const occOf = (x, k) => !x.repeat || x.doneOn[k] || L.occursOn(x, k) ? k : L.showOcc(x, Date.now()) || x.date;
/* Is something typed in the open form that is not saved yet? */
const formFields = () => $$('#p-edit input[id], #p-edit select[id], #p-edit textarea[id]');
const formKey = () => JSON.stringify([ui.draft, ...$$('#p-edit input, #p-edit select, #p-edit textarea').map(e => e.type === 'checkbox' ? e.checked : e.value)]);
const unsaved = () => ui.panel === 'p-edit' ? formKey() !== ui.clean : ui.panel === 'p-paste' && !!$('#pt-in').value.trim();
/* The same, but a new task that has no text yet is no loss. */
const typed = () => unsaved() && (ui.panel !== 'p-edit' || !!ui.editing || ui.draft.subs.length > 0 || ['#e-title', '#e-notes', '#e-sub'].some(s => !!$(s).value.trim()));
/* A button in the form that leads somewhere else: what was typed is saved first. */
const leave = go => () => {
  const x = byId(ui.editing), k = ui.occ; if (!x) return;
  if (unsaved()) { saveEdit(new Event('submit')); if (ui.panel) return; }          // it can't be saved yet (no title): the form stays open
  ui.editing = x.id; ui.occ = k; go(x, k);
};
/* A tap on a reminder, the countdown or a task on the widget: "id@day". */
function openFrom(ref) {
  const at = ref.lastIndexOf('@'), x = byId(ref.slice(0, at)), k = ref.slice(at + 1);
  if (x && !x.deleted) return openEdit(x, L.validKey(k) ? k : x.date);
  closeSheet(); setPage('today'); toast(t('taskGone'));
}
function readRepeat() {
  const v = $('#e-rep').value; if (!v) return null;
  const r = v === 'custom' ? { f: repUnit(), n: Math.max(1, Math.min(99, parseInt($('#e-n').value, 10) || 1)) } : { f: v, n: 1 };
  if (!$('#e-afterw').hidden && $('#e-after').checked) { r.after = true; return r; }
  if (r.f === 'week') r.days = ui.draft.days.slice().sort();
  if (!$('#e-nthw').hidden && $('#e-nth').value) { r.nth = +$('#e-nth').value; if ($('#e-dow').value) r.dow = +$('#e-dow').value; }
  if ($('#e-until').value) r.until = $('#e-until').value;
  return r;
}
function saveEdit(e) {
  e.preventDefault();
  const title = $('#e-title').value.trim(); let date = $('#e-date').value;
  if (!title) { toast(t('noTitle')); $('#e-title').focus(); return; }
  if (!date && (ui.draft.kind === 'event' || $('#e-time').value || $('#e-rep').value || $('#e-pin').checked)) date = L.todayKey();   // these need a day
  if (date && !L.validKey(date)) { $('#e-date').focus(); return; }
  const before = snapshot(); takeTyped();
  const v = { title, date, time: $('#e-time').value, kind: ui.draft.kind, repeat: readRepeat(), rems: ui.draft.rems.slice().sort(byNum),
    nag: +$('#e-nag').value, alarm: $('#e-alarm').checked, prio: +$('#e-prio').value, cat: $('#e-cat').value,
    subs: ui.draft.subs.filter(s => s.t.trim()), notes: $('#e-notes').value.trim(), pin: $('#e-pin').checked, est: +$('#e-est').value || 0, star: ui.draft.star && ui.draft.kind !== 'event', up: Date.now() };
  if (v.kind === 'event') Object.assign(v, { done: false, doneAt: 0, doneOn: {} });
  v.since = v.kind === 'event' && !v.repeat && ($('#e-since').checked || (v.pin && v.date < L.todayKey())) || undefined;       // a past day in the big countdown can only count up
  if (v.pin) store.tasks.forEach(x => { if (x.pin) { x.pin = false; x.up = Date.now(); } });
  const ex = ui.editing && byId(ui.editing), moved = !ex || whenKey(ex) !== whenKey(v);
  let x = ex;
  if (ex) { if (ex.date !== v.date || ex.time !== v.time) ex.snooze = {}; if (moved) delete ex.skip; Object.assign(ex, v); }
  else { x = newTask(v); store.tasks.push(x); }
  ui.draft.id = x.id;
  const k = dayOf(x), cn = (moved ? showDay(k) : '') + clashNote(x, k);
  closeSheet(); persist(); renderAll();
  if (ex) withUndo(t('saved') + cn, before); else toast(t('added') + cn);
}

/* Fill the open editor from a template or shared text; fields left out stay as they are. */
function fillEdit(v) {
  if (v.kind && v.kind !== ui.draft.kind) { ui.draft.kind = v.kind; kindUi(); }
  if (v.title != null) $('#e-title').value = v.title;
  if (v.date && L.validKey(v.date)) $('#e-date').value = v.date;
  if (v.time != null) $('#e-time').value = v.time;
  if ((v.time || v.repeat) && !$('#e-date').value) $('#e-date').value = L.todayKey();
  if (v.est != null) estUi(v.est);
  dateUi();
  if ('repeat' in v) {
    const r = v.repeat; setRepeat(r);
    if (r && r.days) { ui.draft.days = r.days.slice(); dayChips(ui.draft.days); }
    repUi();
  }
  if (v.rems) { ui.draft.rems = v.rems.slice(); remChips(ui.draft.rems); }
  if (v.nag != null) $('#e-nag').value = String(v.nag);
  if (v.alarm != null) $('#e-alarm').checked = !!v.alarm;
  if (v.prio != null) $('#e-prio').value = String(v.prio);
  if (v.cat != null) $('#e-cat').value = store.cats.some(c => c.id === v.cat) ? v.cat : '';
  if (v.subs) { ui.draft.subs = v.subs.map(s => ({ t: s.t, d: false })); subsHtml(); }
  if (v.notes != null) $('#e-notes').value = v.notes;
}
/* templates: a saved task setup (title, time, repeat, reminders, category, checklist...) to start new tasks from */
function tplChips() {
  const box = $('#e-tpls'), list = S.tpl || [];
  box.hidden = !!ui.editing || !list.length;
  box.innerHTML = list.map(x => `<button type="button" data-tpl="${esc(x.id)}">📋 ${esc(x.title)}</button>`).join('');
}
function saveTpl() {
  const title = $('#e-title').value.trim();
  if (!title) { toast(t('noTitle')); $('#e-title').focus(); return; }
  takeTyped(); subsHtml(); remChips(ui.draft.rems);
  const r = readRepeat(); if (r) delete r.until;
  const v = { id: L.uid(), title, kind: ui.draft.kind, time: $('#e-time').value, repeat: r, rems: ui.draft.rems.slice().sort(byNum),
    nag: +$('#e-nag').value, alarm: $('#e-alarm').checked, prio: +$('#e-prio').value, cat: $('#e-cat').value,
    subs: ui.draft.subs.filter(s => s.t.trim()).map(s => ({ t: s.t.trim(), d: false })), notes: $('#e-notes').value.trim(), est: +$('#e-est').value || 0 };
  S.tpl = [v, ...(S.tpl || []).filter(x => x.title.toLowerCase() !== title.toLowerCase())].slice(0, 20);
  persist(); tplChips(); N.vibrate(15); toast(t('tplSaved', { t: title }));
}
/* Text shared from another app: a new task from its first line (dates and times understood), the rest in the notes. */
function shareIn(text) {
  text = String(text || '').trim(); if (!text || !store) return;
  if (L.parseLines(text).bullets > 1) { closeSheet(); setPage('today'); openPaste(text); return; }     // a list
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean), first = lines[0].slice(0, 300);
  const q = L.parseQuick(first, Date.now(), store.cats);
  closeSheet(); setPage('today');
  openEdit(null, q.date || L.todayKey());
  if (q.star) { ui.draft.star = true; starUi(); }
  fillEdit({ title: (q.title || first).slice(0, 140), est: q.est, time: q.time || '', prio: q.prio, cat: q.cat || null,
    repeat: q.repeat || null, notes: lines.length > 1 || first.length > 140 ? text.slice(0, 1000) : '' });
}

/* snooze, duplicate, share */
function snooze(how) {
  const x = byId(ui.editing); if (!x) return;
  const k = ui.occ || x.date;
  let at;
  if (how === 'tm') { const d = L.hm(L.pk(L.addDays(L.todayKey(), 1)), S.allDayTime || '09:00'); at = d.getTime(); }
  else at = Date.now() + (+how) * 60000;
  if (!x.date) { const d = new Date(at); x.date = L.todayKey(at); x.time = L.pad(d.getHours()) + ':' + L.pad(d.getMinutes()); if (!x.rems.includes(0)) x.rems.push(0); }   // no date yet: this gives it one
  else x.snooze[k] = at;
  x.up = Date.now();
  closeSheet(); persist(); renderAll();
  const d = new Date(at);
  toast(t('snoozed', { t: (L.todayKey(at) === L.todayKey() ? '' : I.fDate(L.todayKey(at)) + ' ') + I.fClock(d) }));
}
function duplicate() {
  const x = byId(ui.editing); if (!x) return;
  const c = L.normTask(JSON.parse(JSON.stringify(x)));
  Object.assign(c, { id: L.uid(), title: x.title, done: false, doneAt: 0, doneOn: {}, snooze: {}, pin: false, ord: null, focusMin: 0, created: Date.now(), up: Date.now() });
  c.subs.forEach(s => { s.d = false; });
  store.tasks.push(c); persist(); closeSheet(); renderAll(); toast(t('copied'));
  openEdit(c, c.date);
}
function shareTask() {
  const x = byId(ui.editing); if (!x) return;
  const lines = [x.title]; if (x.date) lines.push(I.fDate(ui.occ || x.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) + ' · ' + I.fTime(x.time));
  if (x.repeat) lines.push(I.repeatLabel(x.repeat, true));
  if (x.subs.length) lines.push(...x.subs.map(s => (s.d ? '[x] ' : '[ ] ') + s.t));
  if (x.notes) lines.push('', x.notes);
  N.share(lines.join('\n'));
}

/* bulk */
function renderBulk() {
  $('#bulk').hidden = !ui.select; $('#add').hidden = ui.select;
  $('#bulk-n').textContent = t('nSelected', { n: ui.picked.size });
}
function pickedItems() {
  return [...ui.picked].map(key => { const [id, k] = key.split('@'); const x = byId(id); return x ? mk(x, k) : null; }).filter(Boolean);
}
function endSelect() { ui.select = false; ui.picked.clear(); renderList(); }

/* ---------- one list: name, colour, share, tidy up ---------- */
const newCat = name => ({ id: L.uid(), name: name.slice(0, 30), color: ['#2f6fde', '#d68a00', '#8b4fd6', '#d63a8a', '#1f8a8a', '#3f8f3f'][store.cats.length % 6], up: Date.now() });
const inList = (x, id) => !x.deleted && (id === STAR ? x.star : !id || x.cat === id);
function openList(id) {
  const c = id && id !== STAR ? catOf(id) : null, isNew = id === null; ui.list = id;
  const done = isNew ? 0 : store.tasks.filter(x => inList(x, id) && x.kind !== 'event' && !x.repeat && x.done).length;
  $('#p-list').innerHTML = `<div class="ph"><h2>${esc(isNew ? t('newList') : listTitle())}</h2><button class="ib" data-close aria-label="${esc(t('close'))}">${X}</button></div>
    ${isNew || c ? `<form class="catrow" id="l-form"><input type="color" id="l-col" value="${esc(c ? c.color : newCat('').color)}" aria-label="${esc(t('accent'))}"><input id="l-name" maxlength="30" value="${esc(catName(c))}" placeholder="${esc(t('listName'))}" aria-label="${esc(t('listName'))}" enterkeyhint="done"><button class="btn pri" id="l-save">${esc(t('save'))}</button></form>` : ''}
    ${isNew ? '' : `<div class="sgroup"><button class="srow" data-l="paste"><i class="sic" aria-hidden="true">📋</i><span class="st"><b>${esc(t('pasteT'))}</b><small>${esc(t('pasteS'))}</small></span></button>
      <button class="srow" data-l="share"><i class="sic" aria-hidden="true">📤</i><span class="st"><b>${esc(t('shareList'))}</b><small>${esc(t('shareListN'))}</small></span></button>
      ${done ? `<button class="srow" data-l="clear"><i class="sic" aria-hidden="true">🧹</i><span class="st"><b>${esc(t('clearDone'))}</b><small>${esc(t('clearDoneN', { n: I.num(done) }))}</small></span></button>` : ''}
      ${c ? `<button class="srow" data-l="del"><i class="sic" aria-hidden="true">🗑️</i><span class="st"><b>${esc(t('delList'))}</b><small>${esc(t('delListN'))}</small></span></button>` : ''}</div>`}`;
  openPanel('p-list');
  if (isNew) setTimeout(() => $('#l-name').focus(), 60);
}
$('#p-list').addEventListener('submit', e => {
  e.preventDefault(); const name = $('#l-name').value.trim(); if (!name) { $('#l-name').focus(); return; }
  let c = ui.list ? catOf(ui.list) : null;
  if (!c) { c = newCat(name); store.cats.push(c); if (S.lang === 'km') c.km = name; }
  else if (S.lang === 'km') c.km = name; else c.name = name;
  c.color = $('#l-col').value; c.up = Date.now(); ui.cat = c.id; if (ui.view !== 'none') ui.view = 'all';
  closeSheet(); persist(); renderAll();
  const b = $('#cats [aria-pressed=true]'); if (b) b.scrollIntoView({ inline: 'center', block: 'nearest' });
});
$('#p-list').addEventListener('click', e => {
  const b = e.target.closest('[data-l]'); if (!b) return;
  const id = ui.list, before = snapshot(), now = Date.now();
  if (b.dataset.l === 'paste') { openPaste(''); return; }
  if (b.dataset.l === 'share') {
    const its = store.tasks.filter(x => inList(x, id) && x.kind !== 'event' && (x.repeat || !x.done)).sort(L.byOrder);
    if (!its.length) { toast(t('eList')); return; }
    N.share([listTitle(), ...its.map(x => '☐ ' + x.title + (x.date ? ' (' + I.fDate(L.showOcc(x)) + (x.time ? ' ' + I.fTime(x.time) : '') + ')' : '') + x.subs.map(s => '\n   ' + (s.d ? '☑ ' : '☐ ') + s.t).join(''))].join('\n')); return;
  }
  if (b.dataset.l === 'clear') {
    let n = 0; for (const x of store.tasks) if (inList(x, id) && x.kind !== 'event' && !x.repeat && x.done) { x.deleted = now; x.up = now; n++; }
    closeSheet(); persist(); renderAll(); withUndo(t('clearedN', { n: I.num(n) }), before); return;
  }
  closeSheet(); dropList(id);
});
/* Deletes a list; its tasks stay, without a list. */
function dropList(id) {
  const before = snapshot(), { cats, gone } = store, now = Date.now();
  for (const x of store.tasks) if (x.cat === id) { x.cat = ''; x.up = now; }
  L.forget(store, [id], now); if (ui.cat === id) ui.cat = '';
  persist(); renderAll();
  toast(t('listGone'), () => {
    store.cats = cats.map(c => c.id === id ? Object.assign({}, c, { up: Date.now() }) : c); store.gone = gone; store.tasks = JSON.parse(before).map(L.normTask);
    persist(); renderAll(); if (ui.panel === 'p-set') renderSettings();
  });
}

/* ---------- what now? ---------- */
const FREE = { go: 'wmGo', start: 'wmStart', back: 'wmBack', break: 'wmBreak', leave: 'wmLeave' };
function openNow() {
  const now = Date.now(), r = L.whatNow(store, now, false, phoneBusy(L.todayKey(now))), f = r.free, n = r.list.length, x = n ? r.list[ui.now % n] : null;
  const free = f ? t('freeFor', { t: estText(f.min), x: FREE[f.kind] ? t(FREE[f.kind]) : f.title.trim() || t('phNoName') }) + ' · ' + clock(f.at) : t('freeOpen');
  const why = w => w === 'long' ? t('yLong', { t: estText(x.i.t.est) }) : w === 'fits' ? t('yFits', { t: estText(x.i.t.est) }) : t({ late: 'yLate', soon: 'ySoon', today: 'yToday', high: 'pHigh', star: 'starred', quick: 'yQuick' }[w]);
  $('#p-now').innerHTML = `<div class="ph"><h2>${esc(t('whatNow'))}</h2><button class="ib" data-close aria-label="${esc(t('close'))}">${X}</button></div>
    <p class="note">${esc(free)}</p>` + (x ? `<div class="pick1" data-id="${esc(x.i.t.id)}" data-k="${x.i.k}"><b>${esc(x.i.t.title)}</b><small>${esc([x.i.k ? I.fDate(x.i.k) + (x.i.t.time ? ' · ' + I.fTime(x.i.t.time) : '') : t('noDate'), catName(catOf(x.i.t.cat))].filter(Boolean).join(' · '))}</small>
      <div class="chips">${x.why.map(w => `<span${w === 'late' || w === 'long' ? ' class="bad"' : ''}>${esc(why(w))}</span>`).join('')}</div></div>
    <div class="acts"><button class="btn pri" data-n="focus">${esc(t('focus'))}</button><button class="btn" data-n="done">${esc(t('complete'))}</button><button class="btn" data-n="open">${esc(t('openW'))}</button><span class="sp"></span>${n > 1 ? `<button class="btn" data-n="next">${esc(t('another'))}</button>` : ''}</div>`
    : `<p>${esc(t('nowNone'))}</p>`) + `<button class="btn" data-n="plan">🗓 ${esc(t('planDay'))}</button>`;
  openPanel('p-now');
}
$('#p-now').addEventListener('click', e => {
  const b = e.target.closest('[data-n]'), p = $('#p-now .pick1'); if (b && b.dataset.n === 'plan') return openPlan(L.todayKey()); if (!b || !p) return;
  if (b.dataset.n === 'next') { ui.now++; openNow(); return; }
  const x = byId(p.dataset.id); if (!x) return closeSheet();
  if (b.dataset.n === 'focus') openFocus(x);
  else if (b.dataset.n === 'open') openEdit(x, p.dataset.k);
  else { closeSheet(); toggle(mk(x, p.dataset.k)); }
});

/* ---------- plan my day ---------- */
function openPlan(k) {
  const now = Date.now(), today = L.todayKey(now), tm = L.addDays(today, 1); ui.plan = k; ui.planOff = ui.planOff && ui.planOff.k === k ? ui.planOff : { k, ids: new Set() };
  const r = L.planDay(store, k, now, phoneBusy(k)), off = ui.planOff.ids, on = r.items.filter(x => !off.has(x.t.id)).length;
  const row = x => `<label class="prop"><input type="checkbox" data-pt="${esc(x.t.id)}" ${off.has(x.t.id) ? '' : 'checked'}><div><b>${esc(x.t.title)}</b><small class="num">${esc(clock(x.at) + ' – ' + clock(x.at + x.min * 60000) + ' · ' + estText(x.min) + (x.t.est ? '' : ' ' + t('estGuess')))}</small></div></label>`;
  $('#p-plan').innerHTML = `<div class="ph"><h2>${esc(t('planDay'))}</h2><button class="ib" data-close aria-label="${esc(t('close'))}">${X}</button></div>
    <div class="seg">${[...new Set([today, tm, k])].map(d => `<button data-pd="${d}" aria-pressed="${d === k}">${esc(d === today ? t('today') : d === tm ? t('tomorrowW') : I.fDate(d))}</button>`).join('')}</div>
    <div class="row2 even"><label><span>${esc(t('planFrom'))}</span><input type="time" data-pw="planFrom" value="${esc(S.planFrom)}"></label><label><span>${esc(t('planTo'))}</span><input type="time" data-pw="planTo" value="${esc(S.planTo)}"></label></div>
    ${r.items.map(row).join('') || `<p>${esc(t(r.left.length ? 'planNoRoom' : 'planNone'))}</p>`}
    ${r.items.length && r.left.length ? `<p class="note">${esc(t('planLeft', { x: r.left.map(v => v.title).join(', ') }))}</p>` : ''}
    <p class="note">${esc(t(S.work ? 'planNoteW' : 'planNote'))}</p>
    ${r.items.length ? `<div class="acts"><span class="sp"></span><button class="btn pri" data-pgo ${on ? '' : 'disabled'}>${esc(t('planUse', { n: I.num(on) }))}</button></div>` : ''}`;
  openPanel('p-plan'); ui.planItems = r.items;
}
$('#p-plan').addEventListener('click', e => {
  const d = e.target.closest('[data-pd]'); if (d) return openPlan(d.dataset.pd);
  if (!e.target.closest('[data-pgo]')) return;
  const before = snapshot(), use = ui.planItems.filter(x => !ui.planOff.ids.has(x.t.id));
  for (const { t: x, time } of use) { x.date = ui.plan; x.time = time; x.snooze = {}; x.up = Date.now(); }
  closeSheet(); persist(); renderAll(); withUndo(t('planDone', { n: I.num(use.length) }), before);
});
$('#p-plan').addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.pt) {
    const s = ui.planOff.ids; el.checked ? s.delete(el.dataset.pt) : s.add(el.dataset.pt);
    const n = ui.planItems.filter(x => !s.has(x.t.id)).length, b = $('#p-plan [data-pgo]'); b.disabled = !n; b.textContent = t('planUse', { n: I.num(n) }); return;
  }
  else if (el.dataset.pw && el.value) { S[el.dataset.pw] = el.value; persist(); }
  openPlan(ui.plan);
});

/* ---------- toast ---------- */
let toastT = 0;
function toast(msg, undo, label) {
  $('#tmsg').textContent = msg; ui.undo = undo || null; $('#undo').hidden = !undo; $('#undo').textContent = label || t('undo'); $('#toast').hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { $('#toast').hidden = true; ui.undo = null; }, undo ? 6000 : 3500);
}

/* ---------- gestures: swipe rows, long-press to drag, long-press days ---------- */
const G = { el: null, x: 0, y: 0, mode: null, timer: 0, item: null, drop: null, kind: null };
function gStart(e) {
  G.mouse = e.pointerType === 'mouse'; if (e.button > 0 || ui.select) return;
  const row = e.target.closest('#list .row, #calbody .chip, #calbody .day, #calbody .tlb');
  if (!row || row.classList.contains('pe')) return;
  G.el = row; G.x = e.clientX; G.y = e.clientY; G.mode = null; G.kind = row.classList.contains('day') ? 'day' : 'task';
  clearTimeout(G.timer);
  G.timer = setTimeout(gHold, 450);
}
/* Held for a moment (or with a mouse: moved with the button down): a day gets a new task, a task can be moved or picked. */
function gHold() {
  const row = G.el; if (G.mode || !row) return;
  if (G.kind === 'day') { G.mode = 'press'; N.vibrate(25); ui.suppress = Date.now(); openEdit(null, row.dataset.k); return; }
  const x = byId(row.dataset.id); if (!x) return;
  if (plain() && !row.classList.contains('done')) { G.mode = 'order'; G.moved = false; row.classList.add('lift'); $('#list').classList.add('ordering'); N.vibrate(30); return; }
  if (ui.page !== 'cal') { G.mode = 'press'; ui.suppress = Date.now(); N.vibrate(25); ui.select = true; ui.picked = new Set([row.dataset.key]); renderList(); return; }
  G.k = row.dataset.k;
  if (!L.single(x) && (!G.k || L.isDone(x, G.k))) { toast(t('repeats') + ': ' + I.repeatLabel(x.repeat)); G.mode = 'press'; ui.suppress = Date.now(); return; }
  if (row.classList.contains('tlb')) {
    G.mode = 'slide'; G.item = x; G.m0 = G.m = +x.time.slice(0, 2) * 60 + +x.time.slice(3); G.y0 = G.y + scrollY; G.py = G.y; row.classList.add('lift'); N.vibrate(30); return;
  }
  G.mode = 'drag'; G.item = x; N.vibrate(30);
  const g = $('#ghost'); g.textContent = x.title + '  ·  ' + t('dragHint'); g.hidden = false;
  g.style.left = G.x + 'px'; g.style.top = G.y + 'px';
}
/* Day view: the held task slides along the time line in steps of 15 minutes; near the edges the page scrolls. */
function slideMove(x, y) {
  G.px = x; G.py = y; let line = G.el.parentNode; if (!line) return;
  const to = $$('#calbody .tline').find(l => { const r = l.getBoundingClientRect(); return x >= r.left && x < r.right; });
  if (to && to !== line) { to.appendChild(G.el); G.el.style.left = 'var(--l)'; G.el.style.width = 'calc(100% - var(--l) - 3px)'; line = to; }        // another day of the week
  const a = +line.dataset.a, b = a + line.offsetHeight / PX, m = G.m0 + Math.round((y + scrollY - G.y0) / PX * 4) * 15;
  G.m = Math.max(a * 60, Math.min(b * 60 - 15, m));
  G.el.style.top = Math.round((G.m / 60 - a) * PX) + 'px';
  G.el.querySelector('small').textContent = I.fTime(L.pad(Math.floor(G.m / 60)) + ':' + L.pad(G.m % 60));
  gRoll('slide', () => slideMove(G.px, G.py));
}
/* While something is dragged, the page scrolls near the upper and lower edge. again() moves it along with the page. */
function gRoll(mode, again) {
  if (!G.roll) G.roll = setInterval(() => {
    if (G.mode !== mode) { clearInterval(G.roll); G.roll = 0; return; }
    const wide = document.documentElement.hasAttribute('data-wide'), days = ui.page === 'cal' && $('#calbody .wkh'), top = days ? days.getBoundingClientRect().bottom : wide ? 80 : 110;
    const d = G.py < top ? -9 : G.py > innerHeight - (wide ? 40 : 130) ? 9 : 0;
    if (d) { window.scrollBy(0, d); again(); }
  }, 16);
}
/* A task held above the calendar: the day or the hour under it is where it goes. */
function dragMove(x, y) {
  G.px = x; G.py = y;
  const g = $('#ghost'); g.style.left = x + 'px'; g.style.top = y + 'px';
  const over = document.elementFromPoint(x, y), d = over && over.closest('[data-drop]');
  if (G.drop !== d) { G.drop && G.drop.classList.remove('drop'); G.drop = d; d && d.classList.add('drop'); }
  gRoll('drag', () => dragMove(G.px, G.py));
}
/* The drag is over and nothing changes: Android took the touch away, or Esc was pressed. */
function gCancel() {
  clearTimeout(G.timer); clearInterval(G.roll); G.roll = 0;
  if (G.mode === 'order') orderEnd(false); else if (G.mode === 'slide') renderCal();
  if (G.el) { G.el.style.transform = ''; G.el.classList.remove('swr', 'swl'); }
  if (G.drop) G.drop.classList.remove('drop');
  $('#ghost').hidden = true; G.el = G.mode = G.drop = G.item = null;
}
/* The time at this height of a time line, in steps of 15 minutes. */
function timeAt(line, y) {
  const m = Math.round((+line.dataset.a + (y - line.getBoundingClientRect().top) / PX) * 4) * 15, c = Math.max(0, Math.min(1425, m));
  return L.pad(Math.floor(c / 60)) + ':' + L.pad(c % 60);
}
/* Own order: the held row moves through the list under the finger; near the edges the page scrolls. */
function orderMove(y) {
  G.py = y;
  const box = $('#list').getBoundingClientRect(), o = document.elementFromPoint(box.left + box.width / 2, y), row = o && o.closest('#list>.row');
  if (row && row !== G.el && !row.classList.contains('done')) {
    const r = row.getBoundingClientRect(), after = y > r.top + r.height / 2, ref = after ? row.nextSibling : row;
    if (ref !== G.el && !(after && row.nextElementSibling === G.el) && !(!after && row.previousElementSibling === G.el)) { row.parentNode.insertBefore(G.el, ref); G.moved = true; }
  }
  gRoll('order', () => orderMove(G.py));
}
function orderEnd(save) {
  const el = G.el; clearInterval(G.roll); G.roll = 0;
  el.classList.remove('lift'); $('#list').classList.remove('ordering');
  if (!save || !G.moved) { renderList(); return; }
  const before = snapshot(), was = S.sort, ids = [...new Set($$('#list>.row:not(.done)').map(r => r.dataset.id))];
  L.reorder(ids.map(byId).filter(Boolean)); S.sort = 'my';
  persist(); renderList();
  toast(t(was === 'my' ? 'orderSaved' : 'orderOn'), () => { S.sort = was; store.tasks = JSON.parse(before).map(L.normTask); persist(); renderAll(); });
}
function gMove(e) {
  if (!G.el) return;
  if (G.mode === 'order') return orderMove(e.clientY);
  if (G.mode === 'slide') return slideMove(e.clientX, e.clientY);
  const dx = e.clientX - G.x, dy = e.clientY - G.y;
  if (G.mouse && !G.mode && Math.hypot(dx, dy) > 6) {            // a mouse does not swipe; it drags at once
    clearTimeout(G.timer);
    if (G.kind === 'day' || !(ui.page === 'cal' || plain())) G.mode = 'scroll'; else { gHold(); if (G.mode !== 'drag') return; }
  }
  if (G.mode === 'drag') return dragMove(e.clientX, e.clientY);
  if (!G.mode && G.kind === 'task' && G.el.classList.contains('row') && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.5) G.mode = 'swipe';
  else if (!G.mode && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) { clearTimeout(G.timer); G.mode = 'scroll'; }
  if (G.mode === 'swipe') {
    G.el.style.transform = `translateX(${dx}px)`;
    G.el.classList.toggle('swr', dx > 90); G.el.classList.toggle('swl', dx < -90);
  }
}
function gEnd(e) {
  clearTimeout(G.timer);
  const el = G.el; if (!el) { if (G.esc) ui.suppress = Date.now(); G.esc = false; return; }
  const dx = (e.clientX || G.x) - G.x;
  if (G.mode === 'swipe') {
    el.style.transform = ''; el.classList.remove('swr', 'swl'); ui.suppress = Date.now();
    const x = byId(el.dataset.id);
    if (x && dx > 90) toggle(mk(x, el.dataset.k));
    else if (x && dx < -90) trashTask(x);
  } else if (G.mode === 'order') { ui.suppress = Date.now(); orderEnd(true); }
  else if (G.mode === 'slide') {
    ui.suppress = Date.now();
    const to = el.parentNode ? el.parentNode.dataset.k : G.k; if (!moveTo(G.item, G.k, to, L.pad(Math.floor(G.m / 60)) + ':' + L.pad(G.m % 60))) renderCal();
  }
  else if (G.mode === 'drag') {
    $('#ghost').hidden = true; ui.suppress = Date.now();
    if (G.drop) { G.drop.classList.remove('drop'); moveTo(G.item, G.k, G.drop.dataset.k, G.drop.matches('.tline') ? timeAt(G.drop, e.clientY) : G.item.time); }        // on a time line it gets that time
  }
  else if (G.mouse && G.mode === 'scroll') ui.suppress = Date.now();          // the mouse was moved with the button down: not a click
  clearInterval(G.roll); G.roll = 0; G.el = G.mode = G.drop = G.item = null;
}
document.addEventListener('pointerdown', gStart);
document.addEventListener('pointermove', gMove);
document.addEventListener('pointerup', gEnd);
document.addEventListener('pointercancel', gCancel);
document.addEventListener('touchmove', e => { if (G.mode === 'drag' || G.mode === 'swipe' || G.mode === 'order' || G.mode === 'slide') e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => { if (e.target.closest('#list, #calbody')) e.preventDefault(); });
const suppressed = () => Date.now() - ui.suppress < 400;

/* swipe the calendar to change month/week */
let cx = null, cy = null;
$('#calbody').addEventListener('touchstart', e => { cx = e.touches[0].clientX; cy = e.touches[0].clientY; }, { passive: true });
$('#calbody').addEventListener('touchend', e => {
  if (cx == null || G.mode === 'drag' || G.mode === 'slide' || suppressed()) return;
  const dx = e.changedTouches[0].clientX - cx, dy = e.changedTouches[0].clientY - cy; cx = null;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) { ui.suppress = Date.now(); calNav(dx < 0 ? 1 : -1); }
}, { passive: true });

/* ---------- focus timer ---------- */
function focusState() { return store.run || null; }
function openFocus(x) {
  if (!store.run || store.run.task !== (x ? x.id : '')) {
    store.run = { task: x ? x.id : '', title: x ? x.title : '', phase: 'work', left: S.focusWork * 60000, endAt: 0, start: 0 };
  }
  renderFocus(); openPanel('p-focus');
}
function renderFocus() {
  const r = store.run; if (!r) return;
  const now = Date.now(), left = r.endAt ? Math.max(0, r.endAt - now) : r.left, total = (r.phase === 'work' ? S.focusWork : S.focusBreak) * 60000;
  const s = Math.ceil(left / 1000);
  $('#f-time').textContent = I.num(String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'));
  $('#f-phase').textContent = r.phase === 'work' ? t('focusing') : t('breakW');
  $('#f-ring').style.setProperty('--p', Math.round(360 * (1 - left / total)) + 'deg');
  $('#f-task').textContent = r.title ? t('focusOn', { t: r.title }) : t('focusFree');
  $('#f-go').textContent = r.endAt ? t('pause') : (r.left < total ? t('resume') : t('start'));
}
function focusRing() { const r = store.run; if (r && r.endAt > Date.now()) N.focusAlarm(r.endAt, t(r.phase === 'work' ? 'focusDone' : 'breakDone'), r.title || t('focusFree')); }
function focusGo() {
  const r = store.run; if (!r) return;
  if (r.endAt) { r.left = Math.max(0, r.endAt - Date.now()); r.endAt = 0; N.focusCancel(); }
  else {
    r.endAt = Date.now() + r.left; if (!r.start) r.start = Date.now();
    focusRing();
  }
  N.save(JSON.stringify(store)); renderFocus();
}
function focusStop() { N.focusCancel(); store.run = null; N.save(JSON.stringify(store)); closeSheet(); }
function focusTick(now) {
  const r = store.run; if (!r || !r.endAt) { if (ui.panel === 'p-focus') renderFocus(); return; }
  if (r.endAt <= now) {
    if (r.phase === 'work') {
      const min = S.focusWork;
      store.focus.push({ id: L.uid(), task: r.task, start: r.start || now - min * 60000, min, up: now });
      const x = byId(r.task); if (x) { x.focusMin = (x.focusMin || 0) + min; x.up = now; }
      Object.assign(r, { phase: 'break', left: S.focusBreak * 60000, endAt: 0, start: 0 });
      toast(t('focusDone'));
    } else { Object.assign(r, { phase: 'work', left: S.focusWork * 60000, endAt: 0, start: 0 }); toast(t('breakDone')); }
    N.vibrate(500); persist();
  }
  if (ui.panel === 'p-focus') renderFocus();
}

/* ---------- stats ---------- */
function openStats() {
  const s = L.stats(store), max = Math.max(1, ...s.weeks.map(w => w.n));
  const cats = Object.entries(s.byCat).sort((a, b) => b[1] - a[1]), cmax = Math.max(1, ...cats.map(c => c[1]));
  $('#p-stats').innerHTML = `<div class="ph"><h2>${esc(t('stats'))}</h2><button class="ib" data-close aria-label="${esc(t('close'))}">${X}</button></div>
    <div class="big"><div><b class="num">${I.num(s.thisWeek)}</b><span>${esc(t('doneWeek'))}</span></div><div><b class="num">${I.num(s.streak)}</b><span>${esc(t('streak'))}</span></div>
    <div><b class="num">${I.num(s.onTime)}%</b><span>${esc(t('onTime'))}</span></div><div><b class="num">${I.num(s.focusWeek)}</b><span>${esc(t('focusWeek'))} (${esc(t('minutesW'))})</span></div></div>
    ${habitsHtml()}
    ${workReportHtml()}
    <div class="sec"><h3>${esc(t('weeksTitle'))}</h3><div class="bars">${s.weeks.map(w => `<div class="bar"><span>${esc(I.fDate(w.start, { month: 'short', day: 'numeric' }))}</span><div><i style="width:${100 * w.n / max}%"></i></div><b class="num">${I.num(w.n)}</b></div>`).join('')}</div></div>
    ${cats.length ? `<div class="sec"><h3>${esc(t('byCat'))}</h3><div class="bars">${cats.map(([id, n]) => { const c = catOf(id); return `<div class="bar"><span>${esc(c ? catName(c) : t('noCat'))}</span><div><i style="width:${100 * n / cmax}%;${c ? 'background:' + esc(c.color) : ''}"></i></div><b class="num">${I.num(n)}</b></div>`; }).join('')}</div></div>` : ''}
    <p class="note">${esc(t('totalDone', { n: s.total }))}</p>`;
  openPanel('p-stats');
}

/* Habits: the last 7 days (tap one you forgot to tick), and 12 weeks folded away. A tick or an empty ring, never colour alone. */
const HAB = { done: ['✓', 'habDone'], miss: ['', 'habMiss'], open: ['', 'habOpen'], none: ['', 'habNone'], later: ['', 'habNone'] };
function habitsHtml() {
  const list = L.habits(store, L.todayKey()), day = (k, o) => I.fDate(k, o), tip = c => day(c.k, { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + t(HAB[c.s][1]);
  return `<div class="sec"><h3>🔥 ${esc(t('habT'))}</h3>${list.length ? list.map(h => `<div class="hab"><div class="habh"><b>${esc(h.title)}</b><span class="num">${h.streak ? '🔥 ' + I.num(h.streak) + ' · ' : ''}${esc(t('habBest', { n: I.num(h.best) }))}</span></div>
    <div class="hab7">${h.week.map(c => { const in_ = `<small>${esc(day(c.k, { weekday: 'short' }))}</small><i class="hc ${c.s}">${HAB[c.s][0]}</i>`; return c.s === 'none' ? `<span title="${esc(tip(c))}">${in_}</span>` : `<button data-hab="${esc(h.id)}" data-k="${c.k}" aria-pressed="${c.s === 'done'}" aria-label="${esc(h.title + ', ' + tip(c))}">${in_}</button>`; }).join('')}</div>
    <details${(ui.habOpen || (ui.habOpen = new Set())).has(h.id) ? ' open' : ''} data-hid="${esc(h.id)}"><summary>${esc(t('habRate', { a: I.num(h.done), b: I.num(h.due), d: I.num(30) }))}</summary><div class="hab12">${h.grid.map(c => `<i class="hc ${c.s}" title="${esc(tip(c))}">${HAB[c.s][0]}</i>`).join('')}</div>
    <p class="hint">${esc(t('habKey', { w: I.num(12) }))}</p></details></div>`).join('') + `<p class="note">${esc(t('habNote'))}</p>` : `<p class="note">${esc(t('habEmpty'))}</p>`}</div>`;
}
$('#p-stats').addEventListener('toggle', e => { const id = e.target.dataset.hid; if (id) e.target.open ? ui.habOpen.add(id) : ui.habOpen.delete(id); }, true);
$('#p-stats').addEventListener('click', e => {
  const b = e.target.closest('[data-hab]'), x = b && byId(b.dataset.hab); if (!x) return;
  const k = b.dataset.k, now = Date.now(), on = !L.isDone(x, k), again = () => { const y = $('#p-stats').scrollTop; openStats(); $('#p-stats').scrollTop = y; };
  setDone(x, k, on, k === L.todayKey(now) ? now : L.hm(L.pk(k), x.time || '12:00').getTime());
  N.vibrate(20); persist(); renderAll(); again();
});

function workReportHtml() {
  if (!S.work) return '';
  const now = Date.now(), today = L.todayKey(now), back = (new Date(now).getDay() - (S.weekStart | 0) + 7) % 7;
  const ws = L.addDays(today, -back), wk = L.workReport(S, ws, L.addDays(ws, 6), now);
  const ms = today.slice(0, 8) + '01', me = L.addDays(L.addDays(ms, 32).slice(0, 8) + '01', -1), mo = L.workReport(S, ms, me, now);
  const max = Math.max(1, ...wk.list.map(d => Math.max(d.planned, d.worked)));
  const rows = wk.list.map(d => {
    const fut = d.k > today, v = fut && d.planned ? dur(d.planned) : d.planned || d.worked ? dur(d.worked) : '–';
    const tip = d.off ? (d.off === 'off' ? t('dayOff') : d.off) : '';
    return `<div class="bar${d.k === today ? ' cur' : ''}" title="${esc(tip)}"><span>${esc(I.fDate(d.k, { weekday: 'short', day: 'numeric' }))}${tip ? ' 🏖️' : ''}</span>
      <div class="wk"><i class="plan" style="width:${100 * d.planned / max}%"></i><i style="width:${100 * d.worked / max}%"></i></div><b class="num${fut ? ' fut' : ''}">${esc(v)}</b></div>`;
  }).join('');
  return `<div class="sec"><h3>💼 ${esc(t('wrTitle'))}</h3>
    <div class="big"><div><b class="num">${esc(dur(wk.worked))}</b><span>${esc(t('wrWeek', { d: dur(wk.planned) }))}</span></div>
    <div><b class="num">${esc(dur(mo.worked))}</b><span>${esc(t('wrMonth', { n: I.num(mo.days) }))}</span></div>
    <div><b class="num">${I.num(mo.late)}</b><span>${esc(t('wrLate'))}</span></div>
    <div><b class="num">${esc(mo.over ? '+' + dur(mo.over) : dur(0))}</b><span>${esc(t('wrOver'))}</span></div></div>
    ${L.payOn(S) && !S.payHide ? `<p class="payr">💵 ${t('payWeek', { m: `<b class="num">${money(L.earned(S, ws, L.addDays(ws, 6), now))}</b>` })} · ${t('payMonth', { m: `<b class="num">${money(monthPay(now))}</b>` })}</p>` : ''}
    <div class="bars wbars">${rows}</div><p class="note">${esc(t('wrNote'))}</p></div>`;
}

/* ---------- trash ---------- */
function openTrash() {
  const list = store.tasks.filter(x => x.deleted).sort((a, b) => b.deleted - a.deleted);
  $('#p-trash').innerHTML = `<div class="ph"><h2>${esc(t('trash'))}</h2><button class="ib" data-close aria-label="${esc(t('close'))}">${X}</button></div>
    <p class="note">${esc(t('trashNote'))}</p>
    ${list.length ? list.map(x => `<div class="trow"><span>${esc(x.title)}<br><small class="note">${esc(x.date ? I.fDate(x.date) : t('noDate'))}</small></span><button class="btn sm" data-rest="${esc(x.id)}">${esc(t('restoreW'))}</button><button class="btn sm danger" data-kill="${esc(x.id)}">${esc(t('delForever'))}</button></div>`).join('') +
      `<button class="btn danger" data-kill="*">${esc(t('emptyTrash'))}</button>` : `<p>${esc(t('trashEmpty'))}</p>`}`;
  openPanel('p-trash');
}
$('#p-trash').addEventListener('click', e => {
  const r = e.target.closest('[data-rest]'), k = e.target.closest('[data-kill]');
  if (r) { const x = byId(r.dataset.rest); if (x) { x.deleted = 0; x.up = Date.now(); } }
  else if (k) L.forget(store, k.dataset.kill === '*' ? store.tasks.filter(x => x.deleted).map(x => x.id) : [k.dataset.kill]);
  else return;
  persist(); renderAll(); openTrash();
});

/* ---------- settings ---------- */
function ck(label, ok, which) { return `<button class="ck" data-open="${which}"><span>${esc(label)}</span><b class="${ok ? '' : 'bad'}">${esc(ok ? t('ckOk') : t('ckFix'))}</b></button>`; }
function sw(key, label) { return `<label class="sw"><span>${esc(label)}</span><input type="checkbox" data-set="${key}" ${S[key] ? 'checked' : ''}></label>`; }
function sel(key, label, opts) { return `<label><span>${esc(label)}</span><select data-set="${key}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(S[key]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`; }
/* Settings: a short list of groups, each opening its own page (ui.sp). Back returns to the list. */
const CHEV = '<svg class="ic chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
const BACKI = '<svg class="ic" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>';
const SET_PAGES = [   // id, icon, title key, group
  ['work', '💼', 'sWork', 0], ['rem', '🔔', 'sReminders', 0],
  ['look', '🎨', 'sLook', 1], ['lang', '🌐', 'sLang', 1], ['smart', '✨', 'sSmart', 1], ['cats', '🏷️', 'sCatsT', 1],
  ['ai', '🤖', 'sAI', 2], ['data', '💾', 'sDataT', 2], ['lock', '🔒', 'sSecurity', 2], ['focus', '⏱️', 'sFocus', 2],
  ['about', 'ℹ️', 'sAbout', 3]
];
const card = (title, body) => `<div class="sec">${title ? `<h3>${esc(title)}</h3>` : ''}${body}</div>`;
function remProblems(st) { return N.isApp ? ['notif', 'exact', 'battery', 'fullscreen'].filter(k => st[k] === false).length : 0; }
function setSummary(id, st) {
  const onOff = v => t(v ? 'on' : 'off'), clk = v => v ? I.fTime(v) : '';
  switch (id) {
    case 'work': {
      if (!S.work) return t('off');
      const n = L.schedOf(S).filter(d => (d || []).length).length;
      return [t('on'), t('nDaysWk', { n: I.num(n) }), S.workTravel ? '🚗 ' + t('uMin', { n: I.num(S.workTravel) }) : ''].filter(Boolean).join(' · ');
    }
    case 'rem': {
      if (!N.isApp && N.bell.state() !== 'on') return t('webRemOff');
      const bad = remProblems(st);
      if (bad) return '⚠️ ' + t('needsFix');
      return [S.rems.length ? S.rems.map(m => I.remLabel(m)).slice(0, 2).join(', ') : t('off'),
        S.summary ? '☀️ ' + clk(S.summary) : '', S.evening ? '🌙 ' + clk(S.evening) : ''].filter(Boolean).join(' · ');
    }
    case 'look': return [t({ system: 'tSystem', light: 'tLight', dark: 'tDark' }[S.theme] || 'tSystem'), { 90: 'A−', 100: 'A', 115: 'A+', 130: 'A++' }[S.size] || 'A'].join(' · ');
    case 'lang': return [S.lang === 'km' ? 'ខ្មែរ' : 'English', S.weekStart ? t('monday') : t('sunday'), S.holidays ? '🇰🇭' : '', S.lunar ? '🌕' : ''].filter(Boolean).join(' · ');
    case 'smart': return S.tips || S.smartGuess ? t('on') : t('off');
    case 'cats': return [t(store.cats.length === 1 ? 'nCat1' : 'nCats', { n: I.num(store.cats.length) }), t((S.tpl || []).length === 1 ? 'nTpl1' : 'nTpls', { n: I.num((S.tpl || []).length) })].join(' · ');
    case 'ai': return t({ auto: 'eAuto', phone: 'ePhone', pc: 'ePC' }[S.aiEngine] || 'eAuto');
    case 'data': if (N.folder.info().name) return N.folder.info().bad ? '⚠️ ' + t('foldStop') : t('foldOn', { f: N.folder.info().name });
      return N.isWeb || !S.lastSync ? t('dataSum') : t('lastSync', { t: S.lastSync ? I.fDate(L.todayKey(S.lastSync), { month: 'short', day: 'numeric' }) : t('never') });
    case 'lock': return S.lock && S.pinHash ? (S.bio && N.bioAvailable() ? t('lockBio') : t('lockPin')) : t('off');
    case 'focus': return t('focusSum', { w: I.num(S.focusWork), b: I.num(S.focusBreak) });
    case 'about': return t('version', { v: VERSION }) + (ui.updNew ? ' · ' + t('updAvail', { v: ui.updNew }) : '');
  }
  return '';
}
function settingsHome(st) {
  const h = [`<div class="ph"><h2>${esc(t('settings'))}</h2><button class="ib" data-close aria-label="${esc(t('close'))}">${X}</button></div>`];
  if (remProblems(st)) h.push(`<button class="swarn" data-sp="rem"><b>⚠️ ${esc(t('remWarnT'))}</b><span>${esc(t('remWarn'))}</span></button>`);
  if (N.folder.info().bad) h.push(`<button class="swarn" data-sp="data"><b>⚠️ ${esc(t('foldStop'))}</b><span>${esc(t('foldBad'))}</span></button>`);
  for (let g = 0; g <= 3; g++) {
    h.push(`<div class="sgroup">${SET_PAGES.filter(x => x[3] === g).map(([id, ic, tk]) => `<button class="srow" data-sp="${id}">
      <i class="sic sic-${id}" aria-hidden="true">${ic}</i><span class="st"><b>${esc(t(tk))}</b><small>${esc(setSummary(id, st))}</small></span>${CHEV}</button>`).join('')}</div>`);
  }
  return h.join('');
}
function folderCard() {
  if (!N.folder.can()) return '';
  const f = N.folder.info(), at = f.at ? t('foldLast', { t: I.fDate(L.todayKey(f.at), { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + I.fClock(new Date(f.at)) }) : t('foldNone');
  return card(t('foldT'), (f.name ? `<div class="bkrow"><span><b>📁 ${esc(f.name)}</b>${f.bad ? `<small class="lt">${esc(t('foldBad'))}</small>` : ''}<small>${esc(at)}</small></span></div>` : '')
    + `<p class="note">${esc(t('foldNote'))}</p><div class="acts"><button class="btn sm${f.name && !f.bad ? '' : ' pri'}" data-act="folder">${esc(t(f.name && !f.bad ? 'foldOther' : 'foldPick'))}</button>${f.name ? `<button class="btn sm" data-act="folderoff">${esc(t('foldOff'))}</button>` : ''}</div>`);
}
/* The page on the PC: reminders in this browser. */
function bellCard() {
  const b = N.bell.state();
  return card(t('webRemT'), `<label class="sw"><span>${esc(t('webRem'))}</span><input type="checkbox" id="s-bell" ${b === 'on' ? 'checked' : ''}${b === 'no' ? ' disabled' : ''}></label>
    <p class="note">${esc(t(b === 'no' ? 'webRemNo' : b === 'denied' ? 'webRemDenied' : 'webRemNote'))}</p>` + (b === 'on' ? `<div class="acts"><button class="btn sm" data-act="test">${esc(t('testRem'))}</button></div>` : ''));
}
function settingsPage(id, st, ai) {
  const mins = n => t('uMin', { n: I.num(n) });
  switch (id) {
    case 'work': {
      const sched = L.schedOf(S), wd = d => I.fDate(L.addDays('2026-12-20', d), { weekday: 'short' });
      return card('', sw('work', t('workOn')) + `<p class="note">${esc(t('workNote'))}</p>`)
        + card(t('cWeekly'), `<div id="s-ws">${[0, 1, 2, 3, 4, 5, 6].map(i => (i + (S.weekStart | 0)) % 7).map(d => `<div class="wday"><div class="wdh"><b>${esc(wd(d))}</b><button class="btn sm" data-wadd="${d}">+ ${esc(t('addPeriod'))}</button></div><div class="wps">
      ${(sched[d] || []).map((p, i) => `<span class="wp"><input type="time" data-wt="${d}:${i}:0" value="${esc(p[0])}" aria-label="${esc(t('wFrom'))}"><i>–</i><input type="time" data-wt="${d}:${i}:1" value="${esc(p[1])}" aria-label="${esc(t('wTo'))}"><button class="ib" data-wdel="${d}:${i}" aria-label="${esc(t('del'))}">${X}</button></span>`).join('') || `<span class="note">${esc(t('dayOff'))}</span>`}</div></div>`).join('')}</div>
    <div class="acts"><button class="btn sm" data-wcopy="1">${esc(t('copyWk', { d: wd(1) }))}</button></div>`)
        + card(t('cDaysOff'), sw('workHol', t('wHolOff')) + nextHolNote()
          + `<div class="fl"><span>${esc(t('wDaysOff'))}</span><div class="chips">${L.pruneDays(S.workOff, L.todayKey()).filter(k => k >= L.todayKey()).map(k => `<button data-woffdel="${k}" aria-label="${esc(t('del'))}">${esc(I.fDate(k, { weekday: 'short', month: 'short', day: 'numeric' }))} ✕</button>`).join('') || `<span class="note">${esc(t('wNoDaysOff'))}</span>`}</div></div>
    <label><span>${esc(t('wAddOff'))}</span><input type="date" id="s-woff" min="${L.todayKey()}"></label>`)
        + card(t('cPay'), sel('payType', t('payType'), [['', t('off')], ['hour', t('payHour')], ['day', t('payDay_')], ['month', t('payMon')]])
          + (S.payType ? `<div class="row2"><label><span>${esc(t('payRate'))}</span><input type="number" inputmode="decimal" min="0" step="any" data-set="payRate" value="${esc(S.payRate || '')}"></label>${sel('payCur', t('payCur'), [['$', '$ USD'], ['៛', '៛ KHR']])}</div>`
            + sel('payDay', t('payDayL'), [[0, t('off')], ...Array.from({ length: 31 }, (_, i) => [i + 1, i === 30 ? t('payLast') : I.num(i + 1)])]) : '')
          + `<p class="hint">${esc(t('payHint'))}</p>`)
        + card(t('cTravel'), sel('workTravel', t('wTravel'), [0, 5, 10, 15, 20, 25, 30, 40, 45, 60, 90].map(m => [m, m ? mins(m) : t('off')]))
          + `<p class="hint">${esc(t('wTravelHint'))}</p>`
          + (N.isApp || N.bell.state() === 'on' ? sw('workRemind', t('workRemind')) + sel('workAhead', t('workAhead'), [0, 5, 10, 15, 30].map(m => [m, m ? mins(m) : t('remAt')])) + sel('workBreaks', t('wBreaks'), [0, 30, 45, 60, 90, 120].map(m => [m, m ? t('everyMin', { n: I.num(m) }) : t('off')])) : '') + (N.isApp ? sw('workWidget', t('wsWidget')) : ''));
    }
    case 'rem':
      return (N.isApp ? '' : bellCard()) + (N.isApp ? card(t('cCheck'), ck(t('ckNotif'), st.notif !== false, 'notif') + ck(t('ckExact'), st.exact !== false, 'exact') + ck(t('ckBatt'), st.battery !== false, 'battery') + ck(t('ckFull'), st.fullscreen !== false, 'fullscreen')
          + `<p class="note">${esc(/vivo|iqoo/i.test(st.maker || '') ? t('vivoNote') : t('battNote'))}</p><div class="acts"><button class="btn sm" data-open="appinfo">${esc(t('appInfo'))}</button></div>`) : '')
        + card(t('cDefaults'), `<div class="fl"><span>${esc(t('defRems'))}</span><div class="chips" id="s-rems">${remHtml(S.rems)}</div></div>
    <label><span>${esc(t('allDayTime'))}</span><input type="time" data-set="allDayTime" value="${esc(S.allDayTime)}"></label>
    ${sel('snoozeMin', t('snoozeLen'), [5, 10, 15, 30].map(n => [n, mins(n)]))}`)
        + card(t('cDaily'), `<label><span>☀️ ${esc(t('summaryT'))}</span><input type="time" data-set="summary" value="${esc(S.summary)}"></label>
    <p class="hint">${esc(t('sumHint'))}</p>
    <label><span>🌙 ${esc(t('eveT'))}</span><input type="time" data-set="evening" value="${esc(S.evening)}"></label>
    <p class="hint">${esc(t('eveHint'))}</p>`)
        + (N.isApp ? card(t('cBar'), sw('ongoing', t('ongoing')) + sw('badge', t('badge')) + `<p class="note">${esc(t('badgeNote'))}</p>`)
          + card(t('cSound'), `<div class="acts"><button class="btn sm" data-act="test">${esc(t('testRem'))}</button><button class="btn sm" data-open="sound">${esc(t('soundRem'))}</button><button class="btn sm" data-open="alarmsound">${esc(t('soundAlarm'))}</button></div>`) : '');
    case 'look':
      return card(t('theme'), `<div class="seg" role="radiogroup">${[['system', 'tSystem'], ['light', 'tLight'], ['dark', 'tDark']].map(([v, k]) => `<button data-thm="${v}" aria-pressed="${S.theme === v}">${esc(t(k))}</button>`).join('')}</div>`)
        + card(t('accent'), `<div class="sws">${Object.keys(ACCENTS).map(a => `<button data-accent="${a}" aria-pressed="${S.accent === a}" aria-label="${a}" style="background:${ACCENTS[a][0]}"></button>`).join('')}</div>`)
        + card(t('textSize'), `<div class="seg">${[[90, 'A−'], [100, 'A'], [115, 'A+'], [130, 'A++']].map(([v, l]) => `<button data-tsz="${v}" aria-pressed="${+S.size === v}">${l}</button>`).join('')}</div><p class="note sizeprev">${esc(t('sizePrev'))}</p>`)
        + (N.isApp ? card(t('widgetT'), `<div class="acts"><button class="btn sm" data-act="widget">+ ${esc(t('addWidget'))}</button><button class="btn sm" data-act="widgetm">+ ${esc(t('addMonthW'))}</button></div><p class="note">${esc(t('widgetNote'))}</p>`) : '');
    case 'lang':
      return card(t('language'), `<div class="seg">${[['en', 'English'], ['km', 'ខ្មែរ']].map(([v, l]) => `<button data-lng="${v}" aria-pressed="${S.lang === v}">${l}</button>`).join('')}</div>` + sw('khNum', t('khNum')))
        + card(t('cCal'), sel('weekStart', t('weekStart'), [[0, t('sunday')], [1, t('monday')]]) + sw('h24', t('h24'))
          + sw('holidays', t('holidays')) + `<p class="note">${esc(t('holNote'))}</p>` + sw('lunar', t('lunar')) + `<p class="note">${esc(t('lunarNote'))}</p>`) + phoneCard();
    case 'smart':
      return card('', sw('tips', t('smartTips')) + sw('smartGuess', t('smartGuess')) + `<p class="note">${esc(t('smartNote'))}</p>`);
    case 'cats':
      return card(t('sCats'), `${store.cats.map(c => `<div class="catrow"><input type="color" value="${esc(c.color)}" data-cc="${esc(c.id)}" aria-label="${esc(t('accent'))}"><input data-cn="${esc(c.id)}" value="${esc(catName(c))}" maxlength="30" aria-label="${esc(t('catName'))}"><button data-cdel="${esc(c.id)}" aria-label="${esc(t('del'))}">${X}</button></div>`).join('')}
    <div class="acts"><button class="btn sm" data-act="addcat">+ ${esc(t('addCat'))}</button></div>`)
        + card(t('tpls'), `<div class="chips">${(S.tpl || []).map(x => `<button data-tpldel="${esc(x.id)}" aria-label="${esc(t('del'))}">📋 ${esc(x.title)} ✕</button>`).join('') || `<span class="note">${esc(t('tplNone'))}</span>`}</div>
    <p class="hint">${esc(t('tplNote'))}</p>`);
    case 'ai':
      return card(t('aiEngine'), `<div class="radios">${[['auto', 'eAuto'], ['phone', 'ePhone'], ['pc', 'ePC']].map(([v, k]) => `<button data-eng="${v}" aria-pressed="${S.aiEngine === v}">${esc(t(k))}</button>`).join('')}</div>`)
        + (N.isApp ? card(t('cPhoneAI'), ai ? `<div class="kv"><span>${esc(t('phoneModel'))}</span><b>${esc(ai.installed ? (ai.name || 'gemma3 1B') + ' · ' + t('installedSz', { s: (ai.size / 1048576).toFixed(0) + ' MB' }) : t('notInstalled'))}</b></div>
      <label><span>${esc(t('dlModel'))}</span><select id="s-phm"><option value="">${esc(t('connectFirst'))}</option></select></label>
      <p class="note">${esc(t('recFor', { m: recModel(st) }))}</p>
      <div class="prog" id="s-prog" hidden><i></i></div><p class="note" id="s-progt"></p>
      <div class="acts"><button class="btn sm" data-act="aidl">${esc(t('getFromPC'))}</button><button class="btn sm" data-act="aiimp">${esc(t('importModel'))}</button>${ai.installed ? `<button class="btn sm danger" data-act="airm">${esc(t('removeModel'))}</button>` : ''}</div>` : `<p class="note">${esc(t('noEngine'))}</p>`) : '')
        + card(t('cPC'), `${N.isWeb ? '' : `<label><span>${esc(t('pcAddr'))}</span><input data-set="pcUrl" value="${esc(S.pcUrl)}" placeholder="192.168.1.20:8787" inputmode="url" autocapitalize="off"></label>
    <label><span>${esc(t('pcKey'))}</span><input data-set="pcKey" value="${esc(S.pcKey)}" autocapitalize="off" autocomplete="off"></label>`}
    <label><span>${esc(t('pcModel'))}</span><select data-set="pcModel" id="s-pcm"><option>${esc(S.pcModel)}</option></select></label>
    <div class="acts"><button class="btn sm" data-act="ping">${esc(t('testConn'))}</button></div><p class="note" id="s-ping"></p>
    ${N.isWeb ? '' : `<p class="note">${esc(t('pcHelp'))}</p>`}`);
    case 'data':
      return (ui.newSet ? card(t('setT'), `<p class="note">${esc(t('setQ'))}</p><div class="acts"><button class="btn sm" data-act="setno">${esc(t('setNo'))}</button><button class="btn sm pri" data-act="setyes">${esc(t('setYes'))}</button></div>`) : '')
        + card(t('sData'), `<div class="acts"><button class="btn sm" data-act="backup">${esc(t('backup'))}</button><button class="btn sm" data-act="restore">${esc(t('restore'))}</button></div><p class="note">${esc(t('backupNote'))}</p>`)
        + folderCard()
        + card(t('bkT'), `<p class="note">${esc(t('bkNote'))}</p>` + N.backups().map(b => { const [, k, bef, n] = /^([\d-]{10})(b?)_(\d+)$/.exec(b) || []; return k ? `<div class="bkrow"><span><b>${esc(I.fDate(k, { weekday: 'short', month: 'short', day: 'numeric' }))}</b><small>${esc((bef ? t('bkBefore') + ' · ' : '') + t(n === '1' ? 'bkN1' : 'bkN', { n: I.num(n) }))}</small></span><button class="btn sm" data-bk="${esc(b)}">${esc(t('bkGo'))}</button></div>` : ''; }).join(''))
        + card(t('cMove'), `<div class="acts"><button class="btn sm" data-act="csv">${esc(t('exportCsv'))}</button><button class="btn sm" data-act="icsout">${esc(t('exportIcs'))}</button></div><p class="note">${esc(t('icsNote'))}</p>
    <div class="acts"><button class="btn sm" data-act="ics">${esc(t('importIcs'))}</button><button class="btn sm" data-act="gt">${esc(t('importGt'))}</button></div><p class="note">${esc(t('gtNote'))}</p>`)
        + card(t('trash'), `<button class="srow in" data-act="trash"><i class="sic" aria-hidden="true">🗑️</i><span class="st"><b>${esc(t('trash'))}</b><small>${esc(t('nInTrash', { n: I.num(store.tasks.filter(x => x.deleted).length) }))}</small></span>${CHEV}</button>`)
        + (N.isWeb ? '' : card(t('sSync'), sw('autoSync', t('autoSync')) + `<p class="note">${esc(t('lastSync', { t: S.lastSync ? I.fDate(L.todayKey(S.lastSync)) + ' ' + I.fClock(new Date(S.lastSync)) : t('never') }))}</p>
    <div class="acts"><button class="btn sm" data-act="sync">${esc(t('syncNow'))}</button></div>`));
    case 'lock':
      return card('', `<label class="sw"><span>${esc(t('lockOn'))}</span><input type="checkbox" id="s-lock" ${S.lock && S.pinHash ? 'checked' : ''}></label>
    ${S.lock && S.pinHash ? `${N.bioAvailable() ? sw('bio', t('useBio')) : ''}<div class="acts"><button class="btn sm" data-act="pin">${esc(t('changePin'))}</button></div>` : `<p class="note">${esc(t('lockNote'))}</p>`}`);
    case 'focus':
      return card('', `<div class="row2">${sel('focusWork', t('focusWork'), [15, 20, 25, 30, 45, 50, 60].map(n => [n, mins(n)]))}${sel('focusBreak', t('focusBreak'), [3, 5, 10, 15].map(n => [n, mins(n)]))}</div>
    <div class="acts"><button class="btn sm pri" data-act="focus">${esc(t('start'))}</button></div>`);
    case 'about':
      return card('', `<div class="about"><b>${esc(t('app'))}</b><span>${esc(t('version', { v: VERSION }))}</span></div>`)
        + card(t('cUpd'), sw('updateCheck', t('autoUpd')) + (N.canInstall() ? sw('autoInstall', t('autoInst')) : '') + `<p class="note" id="s-upd"></p><p class="note" id="s-updlog"></p>
    <div class="acts"><button class="btn sm pri" data-act="upd">${esc(t('checkUpd'))}</button></div>`)
        + card('', `<div class="acts"><button class="btn sm" data-act="gh">${esc(t('projectPage'))}</button><button class="btn sm" data-act="guide">${esc(t('guide'))}</button>${N.isApp ? '' : `<button class="btn sm" data-act="keys">${esc(t('keysT'))}</button>`}</div>`);
  }
  return '';
}
/* What an open settings page shows of the phone itself: it is drawn again when this has changed in Android's settings. */
const phoneState = () => JSON.stringify([N.status(), N.cal.can && N.cal.info()]);
function renderSettings() {
  ui.setSt = phoneState();
  const st = N.status(), ai = N.isApp && N.ai.has() ? N.ai.status() : null;
  const pg = SET_PAGES.find(x => x[0] === ui.sp);
  if (!pg) ui.sp = '';
  const el = $('#p-set');
  el.classList.toggle('subpg', !!pg);
  el.innerHTML = pg ? `<div class="ph"><button class="ib" data-sp="" aria-label="${esc(t('back'))}">${BACKI}</button><h2>${esc(t(pg[2]))}</h2><button class="ib" data-close aria-label="${esc(t('close'))}">${X}</button></div>`
    + settingsPage(pg[0], st, ai) : settingsHome(st);
  if (ui.sp === 'ai') loadPcModels();
  if (ui.sp === 'about') showUpdLog();
}
function recModel(st) { const gb = st.ram || 0; return gb >= 7 ? 'qwen3.5:4b' : gb >= 5 ? 'qwen3.5:2b' : 'gemma3:1b'; }
async function loadPcModels() {
  const p = await window.AI.ping(); const s = $('#s-pcm'); if (!s) return;
  const models = (p.ok && p.info && p.info.models) || [];
  const list = [...new Set([S.pcModel, ...models])];
  s.innerHTML = list.map(m => `<option ${m === S.pcModel ? 'selected' : ''}>${esc(m)}</option>`).join('');
  const ph = $('#s-phm'), pm = (p.ok && p.info && p.info.phoneModels) || [];
  if (ph && pm.length) {
    const rec = recModel(N.status());
    ph.innerHTML = pm.map(m => `<option value="${esc(m.name)}" ${m.name === rec ? 'selected' : ''}>${esc(m.name)} · ${(m.size / 1073741824).toFixed(1)} GB${m.khmer ? ' · ខ្មែរ' : ''}</option>`).join('');
  }
  const out = $('#s-ping'); if (out && p.ok) out.textContent = t('connOk', { n: p.info.name || 'PC' });
}
function phoneCard() {
  if (!N.cal.can()) return '';
  const c = N.cal.info(), row = x => `<label class="sw"><i class="cdot" style="background:${/^#[0-9a-f]{6}$/.test(x.color) ? x.color : 'var(--mute)'}"></i><span>${esc(x.name)}</span><input type="checkbox" data-cal="${esc(x.id)}" ${x.on ? 'checked' : ''}></label>`;
  return card(t('phCalT'), `<label class="sw"><span>${esc(t('phCal'))}</span><input type="checkbox" id="s-cal" ${c.on ? 'checked' : ''}></label>`
    + (c.on ? c.list.map(row).join('') || `<p class="note">${esc(t('phCalNone'))}</p>` : ui.calNo ? `<p class="note">${esc(t('phCalNo'))}</p><div class="acts"><button class="btn sm" data-open="appinfo">${esc(t('appInfo'))}</button></div>` : '')
    + `<p class="note">${esc(t('phCalNote'))}</p>`);
}
/* Android asks the user the first time. */
async function phoneSwitch(on) {
  if (on) ui.calNo = await N.cal.ask().then(() => false, () => true);
  N.cal.show('', on && !ui.calNo); calsReset(); renderAll(); renderSettings();
}
function nextHolNote() {
  if (S.workHol === false) return '';
  const today = L.todayKey();
  for (let i = 0; i <= 120; i++) {
    const k = L.addDays(today, i), n = S.holidays !== false ? H.get(k, S.lang) : '';
    if (n && (L.schedOf(S)[L.pk(k).getDay()] || []).length) return `<p class="note">${esc(t('wNextHol', { d: I.fDate(k, { weekday: 'short', month: 'short', day: 'numeric' }), n }))}</p>`;
  }
  return '';
}
function openSettings(sp) { ui.sp = sp || ''; ui.newSet = null; renderSettings(); openPanel('p-set'); }
const SET_NUM = new Set(['payRate', 'payDay', 'workBreaks', 'workTravel', 'workAhead', 'weekStart', 'size', 'snoozeMin', 'focusWork', 'focusBreak']);
$('#p-set').addEventListener('change', e => {
  const el = e.target, k = el.dataset.set;
  if (el.id === 's-lock') { if (el.checked) setPin(); else { S.lock = false; S.pinHash = ''; persist(); renderSettings(); } return; }
  if (el.dataset.cc) { const c = catOf(el.dataset.cc); if (c) { c.color = el.value; c.up = Date.now(); persist(); renderList(); } return; }
  if (el.dataset.cn) { const c = catOf(el.dataset.cn); if (c && el.value.trim()) { if (S.lang === 'km') c.km = el.value.trim(); else c.name = el.value.trim(); c.up = Date.now(); persist(); renderList(); } return; }
  if (el.id === 's-bell') { el.disabled = true; N.bell.turn(el.checked).then(() => { delete sent.rem; syncNative(true); focusRing(); if (ui.panel === 'p-set') renderSettings(); }); return; }
  if (el.id === 's-cal') { el.disabled = true; phoneSwitch(el.checked); return; }
  if (el.dataset.cal) { N.cal.show(el.dataset.cal, el.checked); calsReset(); renderAll(); return; }
  if (el.id === 's-woff') {
    const k = el.value, today = L.todayKey();
    if (L.validKey(k) && k >= today) { S.workOff = L.pruneDays([...(S.workOff || []), k], today); S.workOn = (S.workOn || []).filter(x => x !== k); persist(); renderSettings(); renderHero(Date.now()); toast(t('wOffAdded', { d: I.fDate(k, { weekday: 'short', month: 'short', day: 'numeric' }) })); }
    return;
  }
  if (el.dataset.wt) {
    const [d, i, j] = el.dataset.wt.split(':').map(Number), sc = L.schedOf(S).map(x => (x || []).map(p => p.slice()));
    if (sc[d] && sc[d][i] && L.validTime(el.value) && el.value) { sc[d][i][j] = el.value; S.workSched = sc; persist(); renderHero(Date.now()); }
    return;
  }
  if (!k) return;
  S[k] = el.type === 'checkbox' ? el.checked : SET_NUM.has(k) ? +el.value : el.value.trim();
  if (k === 'pcUrl' || k === 'pcKey') window.AI.ping(true);
  persist();
  if (k.startsWith('work') || k.startsWith('pay')) renderHero(Date.now());
  if (k === 'payType') renderSettings();
  if (['lang', 'khNum', 'theme', 'size', 'weekStart', 'holidays', 'lunar', 'h24'].includes(k)) { applyTheme(); applyText(); ui.heroKey = null; renderAll(); renderSettings(); }
});
$('#p-set').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sp != null) { ui.sp = b.dataset.sp; renderSettings(); $('#p-set').scrollTop = 0; return; }
  const pick = (k, v) => { S[k] = v; persist(); applyTheme(); applyText(); ui.heroKey = null; renderAll(); renderSettings(); };
  if (b.dataset.bk) return goBackTo(b.dataset.bk);
  if (b.dataset.thm) return pick('theme', b.dataset.thm);
  if (b.dataset.tsz) return pick('size', +b.dataset.tsz);
  if (b.dataset.lng) return pick('lang', b.dataset.lng);
  if (b.dataset.eng) { S.aiEngine = b.dataset.eng; persist(); renderSettings(); return; }
  if (b.dataset.accent) { S.accent = b.dataset.accent; persist(); applyTheme(); renderSettings(); return; }
  if (b.closest('#s-rems')) { remTap(e, $('#s-rems'), S.rems, r => { S.rems = r; persist(); }); return; }
  if (b.dataset.tpldel) { S.tpl = (S.tpl || []).filter(x => x.id !== b.dataset.tpldel); persist(); renderSettings(); return; }
  if (b.dataset.woffdel) { S.workOff = (S.workOff || []).filter(k => k !== b.dataset.woffdel); persist(); renderSettings(); renderHero(Date.now()); return; }
  if (b.dataset.wadd || b.dataset.wdel || b.dataset.wcopy) {
    const sc = L.schedOf(S).map(d => (d || []).map(p => p.slice()));          // copy: never change the defaults in place
    if (b.dataset.wadd) { const d = sc[+b.dataset.wadd], last = d[d.length - 1]; d.push(last ? [last[1] < '13:00' ? '13:30' : last[1], '17:30'] : ['07:30', '11:30']); }
    if (b.dataset.wdel) { const [d, i] = b.dataset.wdel.split(':').map(Number); sc[d].splice(i, 1); }
    if (b.dataset.wcopy) for (const d of [2, 3, 4, 5]) sc[d] = sc[1].map(p => p.slice());
    S.workSched = sc; persist(); renderSettings(); renderHero(Date.now()); return;
  }
  if (b.dataset.open) { N.openSettings(b.dataset.open); return; }
  if (b.dataset.cdel) { dropList(b.dataset.cdel); renderSettings(); return; }
  const act = b.dataset.act; if (!act) return;
  try { await settingsAction(act); } catch (err) { if (err.message !== 'cancelled') toast(err.message); }
});
async function settingsAction(act) {
  switch (act) {
    case 'test': N.testReminder(t('app'), t('testBody')); toast(t('testSent')); break;
    case 'addcat': store.cats.push({ id: L.uid(), name: t('fCat') + ' ' + (store.cats.length + 1), color: '#1f8a8a', up: Date.now() }); persist(); renderSettings(); renderList(); break;
    case 'ping': { const p = await window.AI.ping(true); $('#s-ping').textContent = p.ok ? t('connOk', { n: p.info.name || 'PC' }) : t('connFail', { e: p.err || '?' }); loadPcModels(); break; }
    case 'aidl': {
      const base = window.AI.pcBase(), name = $('#s-phm') && $('#s-phm').value;
      if (!base || !name) { $('#s-ping').textContent = t('connectFirst'); break; }
      const pr = $('#s-prog'); pr.hidden = false;
      await N.ai.download(base + '/api/model?name=' + encodeURIComponent(name), S.pcKey, name, p => { pr.firstElementChild.style.width = p + '%'; $('#s-progt').textContent = t('downloading', { p }); });
      renderSettings(); break;
    }
    case 'aiimp': {
      const pr = $('#s-prog'); pr.hidden = false;
      await N.ai.importFile(p => { pr.firstElementChild.style.width = p + '%'; $('#s-progt').textContent = t('copying', { p }); });
      renderSettings(); break;
    }
    case 'airm': N.ai.remove(); renderSettings(); break;
    case 'sync': await syncPC(false); renderSettings(); break;
    case 'backup': await N.saveFile(`todo-calendar-backup-${L.todayKey()}.json`, 'application/json', backupFile(1)); toast(t('backedUp')); break;
    case 'restore': {
      const f = await N.openFile(['application/json', 'text/plain', '*/*']);
      let j; try { j = JSON.parse(f.text); } catch (e) { throw new Error(t('badFile')); }
      if (!j || !Array.isArray(j.tasks)) throw new Error(t('badFile'));
      const n = j.tasks.length, set = L.joinSettings(S, L.pickSettings(j.settings)); Object.assign(store, L.restore(store, j)); persist(); renderAll(); toast(t('restored', { n }));
      ui.newSet = Object.keys(set).some(k => JSON.stringify(set[k]) !== JSON.stringify(S[k])) ? set : null;      // ask before the settings change too
      renderSettings(); $('#p-set').scrollTop = 0; break;
    }
    case 'folder':
      try { await N.folder.pick(); } catch (e) { throw e.message === 'unavailable' ? new Error(t('foldNo')) : e; }
      S.folderTold = ''; await folderCopy(); renderSettings(); if (!N.folder.info().bad) toast(t('foldSet')); break;
    case 'folderoff': N.folder.off(); renderSettings(); break;
    case 'setno': ui.newSet = null; renderSettings(); break;
    case 'setyes': {
      const before = L.pickSettings(S), use = v => { Object.assign(S, v); persist(); applyTheme(); applyText(); ui.heroKey = null; renderAll(); if (ui.panel === 'p-set') renderSettings(); };
      const set = ui.newSet; ui.newSet = null; use(set); toast(t('setDone'), () => use(before)); break;
    }
    case 'icsout': { const f = L.toICS(store); await N.saveFile(`todo-calendar-${L.todayKey()}.ics`, 'text/calendar', f.text); toast(t('icsSaved', { n: f.n })); break; }
    case 'csv': await N.saveFile(`todo-calendar-${L.todayKey()}.csv`, 'text/csv', L.csv(store, { repeat: r => I.repeatLabel(r, true) })); toast(t('backedUp')); break;
    case 'ics': {
      const f = await N.openFile(['text/calendar', 'text/plain', '*/*']);
      const evs = L.parseICS(f.text, Date.now(), S.allDayTime);
      if (!evs.length) throw new Error(t('badFile'));
      const have = new Set(store.tasks.map(x => x.title + '|' + x.date + '|' + x.time));
      let n = 0;
      for (const ev of evs) { if (have.has(ev.title + '|' + ev.date + '|' + (ev.time || ''))) continue; store.tasks.push(newTask(Object.assign({ notes: '' }, ev))); n++; }
      persist(); renderAll(); toast(t('imported', { n })); break;
    }
    case 'gt': {
      const f = await N.openFile(['application/json', 'text/plain', '*/*']);
      const lists = L.parseGTasks(f.text);
      if (!lists.length) throw new Error(t('badFile'));
      const have = new Set(store.tasks.map(x => x.id)); let n = 0;
      for (const l of lists) {
        const add = l.tasks.filter(x => !have.has(x.id)); if (!add.length) continue;
        let c = store.cats.find(x => [x.name, x.km].some(v => v && v.toLowerCase() === l.name.toLowerCase()));
        if (!c && l.name) { c = newCat(l.name); store.cats.push(c); }
        for (const x of add) { x.cat = c ? c.id : ''; store.tasks.push(x); have.add(x.id); n++; }
      }
      persist(); renderAll(); toast(t('importedT', { n: I.num(n) })); break;
    }
    case 'widget': case 'widgetm': if (!N.pinWidget(act === 'widgetm')) toast(t('widgetNo')); break;
    case 'trash': openTrash(); break;
    case 'pin': setPin(); break;
    case 'focus': openFocus(null); break;
    case 'upd': await checkUpdate(true); break;
    case 'gh': N.openUrl('https://github.com/' + REPO); break;
    case 'guide': closeSheet(); showOnboarding(); break;
    case 'keys': showKeys(); break;
  }
}

/* ---------- PC sync ---------- */
/* A copy of the tasks once a day, kept on the phone. It is made before the day's first change. */
const backupData = () => ({ app: 'todo-calendar', v: 2, tasks: store.tasks, cats: store.cats, focus: store.focus }), backupJson = () => JSON.stringify(backupData());
const backupFile = space => JSON.stringify({ ...backupData(), settings: L.pickSettings(S) }, null, space);
const liveCount = () => store.tasks.filter(x => !x.deleted).length;
function autoBackup() {
  const k = L.todayKey(), n = liveCount();
  if (n && !N.backups().some(b => b.startsWith(k + '_'))) N.backupSave(k + '_' + n, backupJson());
}
/* The copy in the folder the person picked: each day, and when leaving the app after a change. (Without a change the phone writes nothing.) */
async function folderCopy() {
  if (!N.folder.can() || !N.folder.info().name || !liveCount()) return;
  await N.folder.save(L.todayKey(), backupFile()).catch(() => {});
  if (ui.panel === 'p-set' && ui.sp === 'data') renderSettings();
  folderWarn();
}
/* The folder is gone or full: told once a day, and not over an open form. */
function folderWarn() {
  if (!N.folder.can() || !N.folder.info().bad || S.folderTold === L.todayKey() || ui.panel || !$('#lock').hidden || document.hidden) return;
  S.folderTold = L.todayKey(); save(); toast(t('foldStop'), () => openSettings('data'), t('fix'));
}
function goBackTo(name) {
  let j; try { j = JSON.parse(N.backupRead(name)); } catch (e) { }
  if (!j || !Array.isArray(j.tasks)) { toast(t('badFile')); return; }
  const before = snapshot(), n = liveCount();
  if (n) N.backupSave(L.todayKey() + 'b_' + n, backupJson());
  Object.assign(store, L.goBack(store, j)); persist(); renderAll(); renderSettings();
  withUndo(t('bkDone', { d: I.fDate(name.slice(0, 10), { month: 'short', day: 'numeric' }) }), before);
}
/* On the PC: the phone synced with the companion while this page was open. */
window.onRemote = j => { dropUndo(); Object.assign(store, L.merge(store, j)); ui.heroKey = null; if (!G.mode) renderAll(); syncNative(); };
const look = async () => { const j = !G.mode && await N.pull(); if (j) window.onRemote(j); };
async function syncPC(quiet) {
  if (N.isWeb || !S.pcUrl || !S.pcKey) { if (!quiet) toast(t('syncFail', { e: t('pcAddr') })); return; }
  try {
    const r = await window.AI.pcFetch('/api/sync', { method: 'POST', body: JSON.stringify({ tasks: store.tasks, cats: store.cats, focus: store.focus, gone: store.gone }) }, 8000);
    const j = await r.json();
    dropUndo(); Object.assign(store, L.merge(store, j));
    S.lastSync = Date.now(); persist(); renderAll();
    if (!quiet) toast(t('synced'));
  } catch (e) { if (!quiet) toast(t('syncFail', { e: e.message })); }
}

/* ---------- updates ---------- */
const newer = (a, b) => { const p = s => String(s).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0); const x = p(a), y = p(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
async function checkUpdate(manual) {
  const out = $('#s-upd');
  try {
    const r = await N.checkUpdate(REPO);
    S.lastUpdateCheck = Date.now(); save();
    if (newer(r.tag, VERSION)) {
      const v = String(r.tag).replace(/^v/, ''), go = $('#upd-go');
      $('#upd-t').textContent = t('updAvail', { v }); $('#upd').hidden = false;
      ui.updNew = v; if (out) out.textContent = t('updAvail', { v });
      const apk = /\.apk(\?|$)/i.test(r.url || '');
      if (N.canInstall() && apk) {
        go.textContent = t('update'); go.onclick = () => installUpdate(r, v);
        if (!manual && S.autoInstall) installUpdate(r, v);
      } else go.onclick = () => N.openUrl(r.url || r.page);
    } else if (out) out.textContent = t('upToDate');
  } catch (e) { if (manual && out) out.textContent = t('updFail'); }
}

/* Download and install inside the app. If the phone refuses the in-app install (some brands do),
   the next try opens the file in the phone's own installer; the browser is the last resort. */
async function installUpdate(r, v, mode) {
  if (ui.updating) return;
  ui.updating = true; ui.updWait = null;
  const go = $('#upd-go'), tx = $('#upd-t'); go.disabled = true;
  try {
    const res = await N.installUpdate(r.url, r.api, mode || ui.updMode || 'auto',
      p => { tx.textContent = p > 100 ? t('updConfirm') : t('updDl', { v, p: p < 0 ? '…' : p + '%' }); });
    tx.textContent = res === 'opened' ? t('updOpened') : t('updDone');
    go.textContent = t('update'); go.onclick = () => installUpdate(r, v, 'view');
  } catch (e) {
    const m = e.message || '';
    if (m === 'permission') { tx.textContent = t('updPerm'); toast(t('updPerm')); ui.updWait = { r, v }; }
    else {
      ui.updMode = 'view';
      if (m === 'cancelled') { tx.textContent = t('updCancelled'); go.textContent = t('update'); go.onclick = () => installUpdate(r, v, 'view'); }
      else {
        tx.textContent = t('updErr', { e: /^download/.test(m) ? t('updNet') + ' (' + m.replace(/^download: /, '') + ')' : m });
        go.textContent = t('openBrowser'); go.onclick = () => N.openUrl(r.url || r.page);
      }
    }
  } finally { ui.updating = false; go.disabled = false; showUpdLog(); }
}
function showUpdLog() {
  const el = $('#s-updlog'), l = N.isApp && N.updateLog();
  if (!el) return;
  el.textContent = l && l.at ? t('updLast', { t: I.fDate(L.todayKey(l.at), { month: 'short', day: 'numeric' }) + ' ' + clock(l.at), s: l.step + (l.msg ? ': ' + l.msg : '') }) : '';
}

/* ---------- app lock ---------- */
function sha256(str) {
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const b = [...new TextEncoder().encode(str)], l = b.length * 8;
  b.push(0x80); while (b.length % 64 !== 56) b.push(0);
  for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (l >>> (i * 8)) & 255);
  let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < b.length; o += 64) {
    const w = [];
    for (let i = 0; i < 16; i++) w[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3];
    for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    let [a, bb, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    h = h.map((v, i) => (v + [a, bb, c, d, e, f, g, hh][i]) | 0);
  }
  return h.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
const pinHash = p => { if (!S.pinSalt) S.pinSalt = L.uid(); return sha256(S.pinSalt + ':' + p); };
const LK = { mode: 'unlock', entry: '', first: '' };
function lockUi() {
  $('#lock-h').textContent = t(LK.mode === 'unlock' ? 'enterPin' : LK.mode === 'new' ? 'newPin' : 'confirmPin');
  $('#lock-dots').innerHTML = Array.from({ length: Math.max(4, LK.entry.length) }, (_, i) => `<i class="${i < LK.entry.length ? 'on' : ''}"></i>`).join('');
  $('#lock-bio').hidden = !(LK.mode === 'unlock' && S.bio && N.bioAvailable());
  $('#lock-x').hidden = LK.mode === 'unlock';
}
function showLock(mode) {
  LK.mode = mode; LK.entry = ''; LK.first = ''; $('#lock-msg').textContent = '';
  $('#pad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 'ok', 0, '<'].map(k => `<button data-p="${k}" aria-label="${k === '<' ? 'Delete' : k === 'ok' ? t('unlock') : k}">${k === '<' ? '&#9003;' : k === 'ok' ? '&#10003;' : I.num(k)}</button>`).join('');
  $('#lock').hidden = false; ui.locked = mode === 'unlock'; lockUi();
  if (mode === 'unlock' && S.bio && N.bioAvailable()) tryBio();
}
function tryBio() { N.bio(t('app'), t('cancel')).then(() => { $('#lock').hidden = true; ui.locked = false; }, () => {}); }
function pinEnter() {
  const p = LK.entry;
  if (LK.mode === 'unlock') {
    if (pinHash(p) === S.pinHash) { $('#lock').hidden = true; ui.locked = false; }
    else { $('#lock-msg').textContent = t('wrongPin'); N.vibrate(200); }
  } else if (LK.mode === 'new') {
    if (p.length < 4) return;
    LK.first = p; LK.mode = 'confirm';
  } else {
    if (p !== LK.first) { $('#lock-msg').textContent = t('pinMismatch'); LK.mode = 'new'; }
    else { S.pinHash = pinHash(p); S.lock = true; persist(); $('#lock').hidden = true; if (ui.panel === 'p-set') renderSettings(); }
  }
  LK.entry = ''; lockUi();
}
function setPin() { showLock('new'); }
$('#pad').addEventListener('click', e => {
  const b = e.target.closest('[data-p]'); if (!b) return;
  const k = b.dataset.p;
  if (k === '<') LK.entry = LK.entry.slice(0, -1);
  else if (k === 'ok') return pinEnter();
  else if (LK.entry.length < 6) LK.entry += k;
  $('#lock-msg').textContent = ''; lockUi();
  if (LK.mode === 'unlock' && LK.entry.length >= 4 && pinHash(LK.entry) === S.pinHash) pinEnter();
});
$('#lock-bio').addEventListener('click', tryBio);
$('#lock-x').addEventListener('click', () => { $('#lock').hidden = true; if (ui.panel === 'p-set') renderSettings(); });

/* ---------- onboarding ---------- */
function showOnboarding() {
  $('#ob').hidden = false; $('#ob-track').scrollLeft = 0; obDots(0);
  $('#ob-batt').hidden = !N.isApp || N.status().battery !== false;
}
function obIndex() { const tr = $('#ob-track'); return Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)); }
function obDots(i) { $$('#ob-dots i').forEach((d, j) => d.classList.toggle('on', j === i)); $('#ob-next').textContent = i >= 2 ? t('begin') : t('next'); }
function obDone() { $('#ob').hidden = true; S.onboarded = true; persist(); }
$('#ob-track').addEventListener('scroll', () => obDots(obIndex()), { passive: true });
$('#ob-next').addEventListener('click', () => { const i = obIndex(); if (i >= 2) obDone(); else $('#ob-track').scrollTo({ left: (i + 1) * $('#ob-track').clientWidth, behavior: 'smooth' }); });
$('#ob-skip').addEventListener('click', obDone);
$('#ob-batt').addEventListener('click', () => N.openSettings('battery'));

/* ---------- voice ---------- */
function listen(cb) {
  if (!N.isApp) { toast(t('voiceFail')); return; }
  N.voice(S.lang === 'km' ? 'km-KH' : 'en-US').then(txt => { if (txt) cb(txt); }, e => { if (e.message !== 'cancelled') toast(t('voiceFail')); });
}

/* ---------- events ---------- */
$('#qa').addEventListener('submit', quickAdd);
$('#qa-in').addEventListener('input', quickPreview);
$('#qa-in').addEventListener('paste', e => {              // several lines: a list, not one long title
  const s = (e.clipboardData && e.clipboardData.getData('text')) || '';
  if (L.parseLines(s).items.length > 1) { e.preventDefault(); openPaste(s); }
});
$('#qa-mic').addEventListener('click', () => listen(txt => { $('#qa-in').value = txt; quickPreview(); $('#qa-in').focus(); }));
$('#add').addEventListener('click', () => openEdit(null, newDate()));
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ui.view = b.dataset.v; if (ui.view === 'day') goTo(ui.sel); renderList(); });
$('#cats').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if ('newlist' in b.dataset) return openList(null); ui.cat = b.dataset.c; if (ui.view !== 'up' && ui.view !== 'none') ui.view = 'all'; renderList(); });
$('#lmenu').addEventListener('click', () => openList(ui.cat));
$('#now').addEventListener('click', () => { ui.now = 0; openNow(); });
$('#q').addEventListener('input', renderList);
$('#sort').addEventListener('change', e => { S.sort = e.target.value; persist(); renderList(); });
$('#selb').addEventListener('click', () => { ui.select = !ui.select; ui.picked.clear(); renderList(); });
$('#w-in').addEventListener('click', () => workTap(false));
$('#w-out').addEventListener('click', () => workTap(true));
$('#w-off').addEventListener('click', dayOffTap);
$('#tips').addEventListener('click', e => { const b = e.target.closest('[data-tip]'); if (b) tipAction(b); });
$('#list').addEventListener('click', e => {
  if (suppressed()) return;
  if (e.target.closest('[data-fin]')) { ui.fin = !ui.fin; renderList(); return; }
  if (e.target.closest('[data-old]')) { ui.cat = ''; ui.view = 'late'; setPage('tasks'); return; }
  const mv = e.target.closest('[data-tip]'); if (mv) { tipAction(mv); return; }
  const pe = e.target.closest('[data-ph]'); if (pe) { openPhone(pe); return; }
  const li = e.target.closest('li[data-id]'); if (!li) return;
  const x = byId(li.dataset.id); if (!x) return;
  const i = mk(x, li.dataset.k);
  if (ui.select) { ui.picked.has(i.key) ? ui.picked.delete(i.key) : ui.picked.add(i.key); renderList(); return; }
  const sb = e.target.closest('[data-sub]');
  if (sb) { const s = x.subs[+sb.dataset.sub]; if (s) { s.d = !s.d; x.up = Date.now(); persist(); renderList(); if (s.d) N.vibrate(12); if (x.subs.every(v => v.d)) toast(t('stepsDone')); } return; }
  if (e.target.closest('[data-steps]')) { ui.subs.has(x.id) ? ui.subs.delete(x.id) : ui.subs.add(x.id); renderList(); return; }
  if (e.target.closest('.star')) { x.star = !x.star; x.up = Date.now(); persist(); renderList(); N.vibrate(12); return; }
  if (e.target.closest('.chk')) toggle(i); else if (e.target.closest('.body')) openEdit(x, i.k);
});
$('#bk-done').addEventListener('click', () => { const before = snapshot(), its = pickedItems().filter(i => i.t.kind !== 'event'); its.forEach(i => setDone(i.t, i.k, true)); endSelect(); persist(); renderAll(); withUndo(t(its.length ? 'markedDone' : 'noneChanged'), before); });
$('#bk-del').addEventListener('click', () => { const before = snapshot(); new Set(pickedItems().map(i => i.t)).forEach(x => { x.deleted = Date.now(); x.up = Date.now(); }); endSelect(); persist(); renderAll(); withUndo(t('trashed'), before); });
$('#bk-move').addEventListener('click', () => {
  if (!ui.picked.size) return toast(t('nSelected', { n: 0 }));
  $('#mv-date').value = '';
  $('#mv-dq').innerHTML = quickDates().map(([k, l]) => `<button data-md="${k}">${esc(t(l))}</button>`).join('');
  $('#mv-cats').innerHTML = store.cats.map(c => `<button data-mc="${esc(c.id)}"><i style="background:${esc(c.color)}"></i>${esc(catName(c))}</button>`).join('') + `<button data-mc="">${esc(t('noCat'))}</button>`;
  $('#mv-star').innerHTML = `<button data-ms="1">★ ${esc(t('starW'))}</button><button data-ms="">☆ ${esc(t('unstar'))}</button>`;
  openPanel('p-move');
});
/* Change every picked task (each once) and offer Undo. fn returns false for a task it leaves alone. */
function bulkDo(fn, msg) {
  const before = snapshot(), n = [...new Set(pickedItems().map(i => i.t))].filter(x => fn(x) !== false && (x.up = Date.now())).length;
  closeSheet(); endSelect(); persist(); renderAll(); withUndo(n ? msg : t('noneChanged'), before);
}
function bulkDate(k) {
  bulkDo(x => { if (!L.single(x) || (!k && (x.kind === 'event' || x.repeat))) return false; x.date = k; x.snooze = {}; if (!k) { x.time = ''; x.pin = false; } }, t('movedTo', { d: I.fDate(k) }));
}
$('#p-move').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.md != null) bulkDate(b.dataset.md);
  else if (b.dataset.mc != null) { const c = b.dataset.mc; bulkDo(x => { x.cat = c; }, t('listChanged')); }
  else if (b.dataset.ms != null) { const on = !!b.dataset.ms; bulkDo(x => { if (x.kind === 'event') return false; x.star = on; }, t('saved')); }
});
$('#bk-x').addEventListener('click', endSelect);
$('#mv-go').addEventListener('click', () => {
  const k = $('#mv-date').value; if (L.validKey(k)) bulkDate(k); else $('#mv-date').focus();
});
$('#calmode').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; S.calMode = b.dataset.m; ui.month = firstOfMonth(ui.sel); persist(); renderCal(); });
$('#prev').addEventListener('click', () => calNav(-1));
$('#next').addEventListener('click', () => calNav(1));
$('#todayb').addEventListener('click', () => { goTo(L.todayKey()); ui.view = 'day'; renderAll(); });
$('#nav').addEventListener('click', e => { const b = e.target.closest('[data-pg]'); if (b) setPage(b.dataset.pg); });
$('#w-on').addEventListener('click', () => { S.work = true; persist(); syncNative(); renderHero(Date.now()); toast(t('workOnT')); });
$('#w-pay').addEventListener('click', () => { S.payHide = !S.payHide; persist(); renderHero(Date.now()); });
$('#w-nohint').addEventListener('click', () => { S.workHint = 1; persist(); renderHero(Date.now()); });
$('#calbody').addEventListener('click', e => {
  if (suppressed()) return;
  const pb = e.target.closest('[data-plan]'); if (pb) return openPlan(pb.dataset.plan);
  const pe = e.target.closest('[data-ph]'); if (pe) return openPhone(pe);
  const tl = e.target.closest('.tline');
  if (tl && !e.target.closest('.tlb')) {          // an empty place on the time line: a new task at that half hour
    const m = Math.max(0, Math.min(1410, Math.floor((+tl.dataset.a + (e.clientY - tl.getBoundingClientRect().top) / PX) * 2) * 30));
    openEdit(null, tl.dataset.k); $('#e-time').value = L.pad(Math.floor(m / 60)) + ':' + L.pad(m % 60); return;
  }
  const chip = e.target.closest('.chip, .ag button, .tlb');
  if (chip) { const x = byId(chip.dataset.id); if (x) openEdit(x, chip.dataset.k); return; }
  const ym = e.target.closest('.ym');
  if (ym) { ui.month = new Date(ui.month.getFullYear(), +ym.dataset.mon, 1); S.calMode = 'month'; persist(); renderCal(); return; }
  const d = e.target.closest('[data-k]');
  if (!d) return;
  const k = d.dataset.k, twice = e.detail && G.mouse && ui.sel === k && Date.now() - ui.clickAt < 450; ui.clickAt = Date.now();       // no dblclick event: the first click draws the day again
  ui.sel = k; ui.view = 'day'; renderAll();
  if (!e.detail) { const n = $(`#calbody [data-k="${k}"]`); if (n) n.focus(); }                 // chosen with the keyboard: it stays there
  if (twice) openEdit(null, k);
});
$('#h-main').addEventListener('click', () => {
  const h = heroItem(Date.now()); if (!h) return openEdit(null, L.todayKey());
  if (h.due < Date.now()) return openEdit(h.t, h.k);
  if (h.k === L.todayKey()) { $('#lh').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  setPage('cal', h.k);
});
$('#evs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const x = byId(b.dataset.id); if (x) openEdit(x, b.dataset.k); });
$('#b-set').addEventListener('click', openSettings);
$('#b-stats').addEventListener('click', openStats);
$('#b-ai').addEventListener('click', () => { openPanel('p-ai'); window.AI.open(); });
$('#upd-x').addEventListener('click', () => { $('#upd').hidden = true; });
$('#scrim').addEventListener('click', dismiss);
$('#sheet').addEventListener('click', e => { if (e.target.closest('[data-close]')) dismiss(); });
$('#undo').addEventListener('click', () => { const f = ui.undo; $('#toast').hidden = true; ui.undo = null; if (f) f(); });

/* edit sheet controls */
$('#p-edit').addEventListener('submit', saveEdit);
$('#e-kind').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; ui.draft.kind = b.dataset.k; kindUi(); });
$('#e-rep').addEventListener('change', repUi);
$('#e-unit').addEventListener('change', repUi);
$('#e-nth').addEventListener('change', nthUi);
$('#e-dq').addEventListener('click', e => { const b = e.target.closest('[data-dq]'); if (!b) return;
  if (!b.dataset.dq) { $('#e-time').value = ''; $('#e-rep').value = ''; repUi(); }
  $('#e-date').value = b.dataset.dq; $('#e-date').dispatchEvent(new Event('change')); });
$('#e-after').addEventListener('change', repUi);
for (const s of ['#e-title', '#e-notes']) $(s).addEventListener('input', linksUi);
$('#e-links').addEventListener('click', e => { const b = e.target.closest('[data-url]'); if (b) N.openUrl(b.dataset.url); });
$('#e-star').addEventListener('click', () => { ui.draft.star = !ui.draft.star; starUi(); });
for (const s of ['#e-time', '#e-rep']) $(s).addEventListener('change', e => { if (e.target.value && !$('#e-date').value) { $('#e-date').value = L.todayKey(); dateUi(); } });
$('#e-date').addEventListener('change', dateUi);
$('#e-date').addEventListener('change', () => { if (!ui.editing && ui.draft.days.length <= 1 && L.validKey($('#e-date').value)) { ui.draft.days = [L.pk($('#e-date').value).getDay()]; dayChips(ui.draft.days); } });
$('#e-days').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; const d = +b.dataset.d, ds = ui.draft.days; ui.draft.days = ds.includes(d) ? (ds.length > 1 ? ds.filter(x => x !== d) : ds) : [...ds, d]; dayChips(ui.draft.days); });
$('#e-rems').addEventListener('click', e => remTap(e, $('#e-rems'), ui.draft.rems, r => { ui.draft.rems = r; }));
$('#sheet').addEventListener('keydown', e => { const x = e.key === 'Enter' && e.target.closest('.remx'); if (x) { e.preventDefault(); x.querySelector('[data-remadd]').click(); } });
$('#e-subs').addEventListener('change', e => { const i = e.target.dataset.i; if (i != null) ui.draft.subs[+i].d = e.target.checked; });
$('#e-subs').addEventListener('input', e => { const i = e.target.dataset.si; if (i != null) ui.draft.subs[+i].t = e.target.value; });
$('#e-subs').addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; ui.draft.subs.splice(+b.dataset.x, 1); subsHtml(); });
const addSub = () => { const v = $('#e-sub').value.trim(); if (!v) return; ui.draft.subs.push({ t: v, d: false }); $('#e-sub').value = ''; subsHtml(); $('#e-sub').focus(); };
$('#e-subadd').addEventListener('click', addSub);
$('#e-sub').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addSub(); } });
$('#e-aisteps').addEventListener('click', async () => {
  const title = $('#e-title').value.trim(); if (!title) { toast(t('noTitle')); return; }
  const b = $('#e-aisteps'), d = ui.draft; b.disabled = true; b.textContent = t('aiThinking');
  try {
    const st = (await window.AI.steps(title, $('#e-notes').value.trim())).map(s => ({ t: s, d: false })), x = byId(d.id);
    const here = ui.draft === d && ui.panel === 'p-edit';                  // the AI takes its time: the form may be closed by now, or show another task
    if (here) { d.subs.push(...st); subsHtml(); }
    else if (x) { x.subs.push(...st); x.up = Date.now(); persist(); renderAll(); }        // saved meanwhile: the steps go to that task
    if (here || x) toast(st.length ? t('aiStepsAdded', { n: st.length }) : t('aiNoTasks'));
  } catch (e) { toast(e.message === t('aiNone') ? e.message : t('aiErr', { e: e.message })); }
  b.disabled = false; b.textContent = t('aiSteps');
});
$('#e-savetpl').addEventListener('click', saveTpl);
$('#e-tpls').addEventListener('click', e => { const b = e.target.closest('[data-tpl]'); if (!b) return; const x = (S.tpl || []).find(v => v.id === b.dataset.tpl); if (x) { fillEdit(x); N.vibrate(10); } });
$('#e-skip').addEventListener('click', leave(x => { const k = $('#e-skip').dataset.k; closeSheet(); if (k && L.occursOn(x, k)) skipOne(x, k); }));
$('#e-del').addEventListener('click', () => { const x = byId(ui.editing); closeSheet(); if (x) trashTask(x); });
$('#e-done').addEventListener('click', leave((x, k) => { const d = occOf(x, k); closeSheet(); toggle({ t: x, k: d, done: L.isDone(x, d) }); }));
$('#e-dup').addEventListener('click', leave(duplicate));
$('#e-share').addEventListener('click', shareTask);
$('#e-later').addEventListener('click', leave(() => openPanel('p-later')));
$('#e-focus').addEventListener('click', leave(openFocus));
$('#p-later').addEventListener('click', e => { const b = e.target.closest('[data-snz]'); if (b) snooze(b.dataset.snz); });
$('#f-go').addEventListener('click', focusGo);
$('#f-stop').addEventListener('click', focusStop);
/* ---------- a mouse and a keyboard ---------- */
/* One key each, only while nothing is typed and no panel is open. By place on the keyboard (e.code), so they also work with a Khmer layout. */
const KEYS = {
  KeyN: () => openEdit(null, newDate()), KeyQ: () => { if (ui.page === 'cal') setPage('today'); $('#qa-in').focus(); },
  Slash: () => { setPage('tasks'); $('#q').focus(); }, KeyT: () => { if (ui.page === 'cal') $('#todayb').click(); else setPage('today'); },
  Digit1: () => setPage('today'), Digit2: () => setPage('cal'), Digit3: () => setPage('tasks'),
  KeyM: () => calView('month'), KeyW: () => calView('week'), KeyD: () => calView('day'), KeyA: () => calView('agenda'), KeyY: () => calView('year'),
  PageUp: () => calOnly(() => calNav(-1)), PageDown: () => calOnly(() => calNav(1)),
  ArrowLeft: () => calOnly(() => calStep(-1)), ArrowRight: () => calOnly(() => calStep(1)), ArrowUp: () => calStep(-7), ArrowDown: () => calStep(7),
  KeyS: openSettings
};
function showKeys() {
  const rows = [['N', t('newTask')], ['Q', t('kQuick')], ['/', t('search')], ['1 2 3', ['today', 'pCal', 'pTasks'].map(k => t(k)).join(' · ')], ['M W D A Y', ['month', 'week', 'tDay', 'agenda', 'year'].map(k => t(k)).join(' · ')], ['T', t('today')],
    ['← → ↑ ↓', t('kDay')], ['PageUp PageDown', t('kPage')], ['S', t('settings')], ['Ctrl+Enter', t('save')], ['Esc', t('close')], ['Ctrl+P', t('kPrint')], ['?', t('keysT')]];
  $('#p-keys').innerHTML = `<div class="ph"><h2>${esc(t('keysT'))}</h2><button class="ib" data-close aria-label="${esc(t('close'))}">${X}</button></div>
    <dl class="keys">${rows.map(([k, s]) => `<dt>${k.split(' ').map(x => x.split('+').map(y => `<kbd>${esc(y)}</kbd>`).join('+')).join(' ')}</dt><dd>${esc(s)}</dd>`).join('')}</dl><p class="note">${esc(t('kMouse'))}</p>`;
  openPanel('p-keys');
}
function calView(m) { S.calMode = m; ui.month = firstOfMonth(ui.sel); persist(); setPage('cal', ui.sel); }
const calOnly = fn => { if (ui.page !== 'cal') return false; fn(); };
/* The arrows go from day to day; up and down from week to week, but only in the month: elsewhere they scroll the page. */
function calStep(n) {
  const m = S.calMode || 'month'; if (ui.page !== 'cal' || (Math.abs(n) > 1 && m !== 'month')) return false;
  if (m === 'agenda' || m === 'year') return calNav(n);
  goTo(L.addDays(ui.sel, n)); renderAll();
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (G.el && G.mode) { gCancel(); G.esc = true; } else if (!$('#sheet').hidden) dismiss(); else if (ui.select) endSelect(); else if (e.target.matches('main input')) e.target.blur(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && ui.panel === 'p-edit') { e.preventDefault(); $('#p-edit').requestSubmit(); return; }
  if (!ui.ready || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !$('#sheet').hidden || !$('#lock').hidden || !$('#ob').hidden || e.target.matches('input,select,textarea')) return;
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('#calbody [role=button]')) { e.preventDefault(); e.target.click(); return; }
  if (e.key === '?' || (e.shiftKey && e.code === 'Slash')) { e.preventDefault(); showKeys(); return; }
  if (e.shiftKey || (e.repeat && !/^Arrow|^Page/.test(e.code))) return;
  const f = KEYS[e.code]; if (f && f() !== false) e.preventDefault();
});

/* Android hooks */
window.onBack = () => {
  if (!$('#lock').hidden && ui.locked) return false;
  if (!$('#lock').hidden) { $('#lock').hidden = true; return true; }
  if (!$('#ob').hidden) { obDone(); return true; }
  if (!$('#sheet').hidden && ui.panel === 'p-set' && ui.sp) { ui.sp = ''; renderSettings(); $('#p-set').scrollTop = 0; return true; }
  if (!$('#sheet').hidden) { dismiss(); return true; }
  if (ui.select) { endSelect(); return true; }
  if (ui.page !== 'today') { setPage('today'); return true; }
  return false;
};
/* The notification shade closed: Done or Snooze may have been tapped there while the app stayed open. */
window.onAppFocus = () => { if (ui.ready && !G.mode && applyInbox()) { ui.heroKey = null; renderAll(); } };
/* Android may close the app while you look something up in another one: what is typed so far is kept, and is back at the next start. */
function keepDraft() {
  if (!ui.ready) return;
  const f = typed() ? formState() : null, qa = $('#qa-in').value.trim();
  N.keepDraft(f || qa ? JSON.stringify({ at: Date.now(), f, qa }) : '');
}
function takeDraft() {
  let d; try { d = JSON.parse(N.takeDraft()); } catch (e) { }
  if (!d || !(Date.now() - d.at < 86400000)) return;
  if (d.qa) { $('#qa-in').value = d.qa; quickPreview(); }
  if (d.f) { bringBack(d.f); toast(t('draftBack')); }
}
window.onAppPause = () => { ui.awayAt = Date.now(); keepDraft(); if (ui.ready) folderCopy(); };
window.onAppResume = () => {
  if (!store) return;
  N.keepDraft('');                    // still running: the form is open as it was
  delete sent.rem;                    // exact alarms may have been allowed meanwhile: hand the reminders over again (only changes cost time)
  applyInbox();
  if (S.lock && S.pinHash && ui.awayAt && Date.now() - ui.awayAt > 30000 && $('#lock').hidden) showLock('unlock');
  calsReset(); ui.heroKey = null; renderAll(); syncNative();
  if (ui.panel === 'p-set' && ui.setSt !== phoneState() && !(document.activeElement || {}).matches?.('#p-set input:not([type=checkbox]):not([type=color]), #p-set textarea')) renderSettings();
  // back from "Install unknown apps": carry on with the update by itself
  folderWarn();
  if (ui.updWait && N.canInstallNow()) { const w = ui.updWait; ui.updWait = null; installUpdate(w.r, w.v); }
};
window.onIntent = what => {
  if (!ui.ready) { ui.wait = what; return; }       // still starting: done at the end of boot
  if (typed()) {                                   // what you are typing is not thrown away: this comes after it
    if (!ui.editing || !what.startsWith('task:' + ui.editing + '@')) { ui.next = what; toast(t('saveFirst')); }
    return;
  }
  if (what === 'add') openEdit(null, L.todayKey());
  else if (what === 'today') { closeSheet(); setPage('today'); }
  else if (what === 'ai') { openPanel('p-ai'); window.AI.open(); }
  else if (what === 'settings') openSettings();
  else if (what === 'share') shareIn(N.takeShared());
  else if (what === 'stats') openStats();
  else if (what.startsWith('task:')) openFrom(what.slice(5));
  else if (what.startsWith('day:') && L.validKey(what.slice(4))) { closeSheet(); if (S.calMode === 'year') S.calMode = 'month'; setPage('cal', what.slice(4)); }
};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.theme === 'system') applyTheme(); });

window.APP = { store: () => store, addTasks, toast, closeSheet, listen, shareIn };

new MutationObserver(() => { if (S) syncBars(); }).observe($('#lock'), { attributes: true, attributeFilter: ['hidden'] });
new MutationObserver(() => { if (S) syncBars(); }).observe($('#ob'), { attributes: true, attributeFilter: ['hidden'] });
/* While typing on the page (quick add, search), the keyboard would push the bottom bar and + up over the text: hide them. */
const typing = e => e && e.matches && e.matches('main input:not([type=checkbox]):not([type=radio]):not([type=color]), main textarea');
// Android's Back closes the keyboard but keeps the focus, so go by the screen height: the keyboard makes it much shorter.
let fullH = window.innerHeight;
function kbCheck() {
  const h = window.innerHeight; if (h > fullH) fullH = h;
  document.body.classList.toggle('kb', typing(document.activeElement) && h < fullH * 0.8);
}
window.addEventListener('resize', kbCheck);
let fitT = 0;
window.addEventListener('resize', () => { if (S && room()) { clearTimeout(fitT); fitT = setTimeout(renderCal, 60); } });
window.addEventListener('orientationchange', () => { fullH = 0; setTimeout(kbCheck, 300); });
document.addEventListener('focusin', () => setTimeout(kbCheck, 350));
document.addEventListener('focusout', () => setTimeout(kbCheck, 60));
/* The + button hides while the quick-add bar is on screen, so it never covers that bar's Add button. */
if ('IntersectionObserver' in window) {
  new IntersectionObserver(es => { for (const e of es) $('#add').classList.toggle('away', e.isIntersecting); }, { threshold: 0.01 }).observe($('#qa'));
}

/* ---------- boot ---------- */
(async () => {
  store = L.migrate(await N.load()); S = store.settings;
  if (!S.payType) Object.assign(S, N.pay());
  L.purge(store);
  ui.month = firstOfMonth(ui.sel);
  applyTheme(); applyText();
  autoBackup();
  applyInbox();
  window.AI.bind();
  calsReset(); setPage('today');
  persist();
  if (S.lock && S.pinHash) showLock('unlock');
  else if (!S.onboarded) showOnboarding();
  setInterval(() => {
    tick();
    const k = L.todayKey();
    if (k !== ui.lastDay) { ui.lastDay = k; ui.heroKey = null; autoBackup(); folderCopy(); if (ui.page === 'today') goTo(k); renderAll(); syncNative(); }
  }, 1000);
  setInterval(() => { if (!G.mode) renderList(); }, 60000);        // not while a row is being moved
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !N.isApp) { ui.heroKey = null; renderAll(); look(); } });
  if (!N.isApp) document.addEventListener('visibilitychange', () => { if (document.hidden) keepDraft(); else N.keepDraft(''); });
  if (N.isWeb) { window.addEventListener('focus', look); setInterval(() => { if (!document.hidden || N.bell.state() === 'on') look(); }, 20000); }
  if (S.autoSync) syncPC(true);
  setTimeout(folderCopy, 1500);
  if (S.updateCheck && Date.now() - (S.lastUpdateCheck || 0) > 86400000) checkUpdate(false);
  if (store.run && store.run.endAt) focusTick(Date.now());
  if (!N.isApp) focusRing();                                       // Android keeps this alarm by itself
  const i = new URLSearchParams(location.search).get('open') || ui.wait; ui.ready = true; takeDraft(); if (i) window.onIntent(i);
})();
}
