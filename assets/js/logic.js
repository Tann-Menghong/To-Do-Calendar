/* Pure logic for To-do Calendar: dates, repeats, reminders, quick-add parsing,
   .ics import, sync merge and stats. No DOM here, so tests/logic.test.js can run it in Node. */
(function (root) {
'use strict';

const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pk = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = pk(k); d.setDate(d.getDate() + n); return key(d); };
const dayDiff = (a, b) => Math.round((pk(b) - pk(a)) / 86400000);
const dim = (y, m) => new Date(y, m + 1, 0).getDate();
const hm = (d, t) => { const [h, m] = t.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };
const todayKey = (now = Date.now()) => key(new Date(now));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const validKey = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && key(pk(k)) === k;
const validTime = t => t === '' || (typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t));

/* ---------- store shape ---------- */
const DEFAULT_SETTINGS = {
  lang: 'en', khNum: false, h24: false, weekStart: 0, holidays: true, lunar: true,
  theme: 'system', accent: 'vermilion', size: 100,
  rems: [0], allDayTime: '09:00', snoozeMin: 10, summary: '', ongoing: false, badge: false,
  aiEngine: 'auto', pcUrl: '', pcKey: '', pcModel: 'qwen3.5:4b',
  autoSync: true, lastSync: 0,
  lock: false, pinHash: '', bio: true,
  focusWork: 25, focusBreak: 5,
  updateCheck: true, autoInstall: true, lastUpdateCheck: 0,
  tips: true, tipsOff: '', smartGuess: true,
  work: false, workSched: DEF_SCHED(), workAhead: 10, workRemind: true, workLog: {}, workHol: true, workOff: [], workOn: [], workWidget: true,
  workTravel: 0, evening: '', tpl: [], planFrom: '07:00', planTo: '21:30',
  payType: '', payRate: 0, payCur: '$', payDay: 0, payHide: false, workBreaks: 0,
  onboarded: false, sort: 'time', calMode: 'month'
};
const DEFAULT_CATS = [
  { id: 'work', name: 'Work', km: 'ការងារ', color: '#2f6fde' },
  { id: 'home', name: 'Home', km: 'ផ្ទះ', color: '#d68a00' },
  { id: 'school', name: 'School', km: 'សាលា', color: '#8b4fd6' },
  { id: 'personal', name: 'Personal', km: 'ផ្ទាល់ខ្លួន', color: '#d63a8a' }
];

/* A task may have no date (date ''): it waits in its list and never becomes late. FAR stands in for its due time. */
const FAR = 8.64e15;
function normTask(t) {
  const n = Object.assign({
    id: uid(), title: '', kind: 'task', date: todayKey(), time: '', rems: [0], nag: 0, alarm: false,
    prio: 1, cat: '', notes: '', subs: [], repeat: null, done: false, doneAt: 0, doneOn: {},
    snooze: {}, pin: false, created: Date.now(), up: Date.now(), deleted: 0, focusMin: 0,
    star: false, ord: null, est: 0
  }, t);
  if (!Array.isArray(n.rems)) n.rems = [];
  if ('rem' in n) { const r = Number(n.rem); n.rems = r < 0 ? [] : [r]; delete n.rem; }
  if (!validTime(n.time)) n.time = '';
  if (n.date === '' && n.kind !== 'event' && !n.repeat && !n.time) { n.pin = false; n.snooze = {}; }
  else if (!validKey(n.date)) n.date = todayKey();
  n.star = !!n.star;
  if (typeof n.ord !== 'number' || !isFinite(n.ord)) n.ord = null;
  n.est = Math.max(0, Math.min(1440, Math.round(+n.est) || 0));
  if (!n.doneOn || typeof n.doneOn !== 'object') n.doneOn = {};
  if (!n.snooze || typeof n.snooze !== 'object') n.snooze = {};
  if (n.skip && typeof n.skip !== 'object') delete n.skip;
  if (!Array.isArray(n.subs)) n.subs = [];
  if (n.kind === 'event') { n.done = false; n.doneAt = 0; n.doneOn = {}; }      // a countdown passes, it is never ticked off
  if (n.since && n.kind === 'event' && !n.repeat) n.since = true; else delete n.since;
  if (n.done && !n.doneAt) n.doneAt = n.up || Date.now();
  return n;
}
/* The focus timer as it was when Android closed the app, or null. */
const runOf = r => r && ['work', 'break'].includes(r.phase) && r.left >= 0 && r.endAt >= 0 ? r : null;

function migrate(raw) {
  let s = raw;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { s = null; } }
  if (Array.isArray(s)) s = { tasks: s };                 // version 1 kept a bare array
  if (!s || typeof s !== 'object') s = {};
  return {
    v: 2,
    tasks: (Array.isArray(s.tasks) ? s.tasks : []).filter(t => t && t.title).map(normTask),
    cats: Array.isArray(s.cats) ? s.cats : DEFAULT_CATS.map(c => Object.assign({ up: 1 }, c)),
    focus: Array.isArray(s.focus) ? s.focus : [],
    run: runOf(s.run), gone: mergeGone(s.gone),
    settings: Object.assign({}, DEFAULT_SETTINGS, migrateWork(s.settings) || {})
  };
}

/* ---------- repeats ---------- */
/* "Repeat after done": the task has one date at a time. Finishing it sets the next date, counted from the day it
   was finished, and doneOn keeps the finishing days. So it can be late, like a task that does not repeat. */
const single = t => !t.repeat || (!!t.repeat.after && t.kind !== 'event');
function nextAfter(r, from) {
  const n = Math.max(1, (r.n | 0) || 1), d = pk(from);
  if (r.f === 'week') return addDays(from, 7 * n);
  if (r.f === 'month' || r.f === 'year') {
    const m = d.getMonth() + (r.f === 'year' ? 12 * n : n), y = d.getFullYear() + Math.floor(m / 12), mm = m % 12;
    return key(new Date(y, mm, Math.min(d.getDate(), dim(y, mm))));
  }
  return addDays(from, n);
}
/* The day a monthly or yearly repeat falls on in month m: the day of the start (d), the 1st to 4th or last (-1) weekday
   (nth and dow), or without a weekday the last day. */
function monthDay(r, y, m, d) {
  const len = dim(y, m), nth = r.nth | 0; if (!nth) return Math.min(d, len);
  if (r.dow == null) return nth < 0 ? len : Math.min(nth, len);
  return nth < 0 ? len - (new Date(y, m, len).getDay() - r.dow + 7) % 7 : 1 + (r.dow - new Date(y, m, 1).getDay() + 7) % 7 + 7 * (nth - 1);
}
function occursOn(t, k) {
  if (!t.date || k < t.date) return false;
  const r = t.repeat;
  if (single(t)) return k === t.date;
  if ((r.until && k > r.until) || (t.skip && t.skip[k])) return false;          // skip: one day taken out of the series
  const n = Math.max(1, (r.n | 0) || 1), d = pk(k), s = pk(t.date);
  switch (r.f) {
    case 'day': return dayDiff(t.date, k) % n === 0;
    case 'wkd': { const w = d.getDay(); return w > 0 && w < 6; }
    case 'week': {
      const days = r.days && r.days.length ? r.days : [s.getDay()];
      if (!days.includes(d.getDay())) return false;
      const ws = addDays(t.date, -s.getDay()), wk = addDays(k, -d.getDay());
      return (dayDiff(ws, wk) / 7) % n === 0;
    }
    case 'month': {
      const months = (d.getFullYear() - s.getFullYear()) * 12 + d.getMonth() - s.getMonth();
      if (months % n) return false;
      return d.getDate() === monthDay(r, d.getFullYear(), d.getMonth(), s.getDate());
    }
    case 'year': {
      if ((d.getFullYear() - s.getFullYear()) % n || d.getMonth() !== s.getMonth()) return false;
      return d.getDate() === monthDay(r, d.getFullYear(), d.getMonth(), s.getDate());
    }
    case 'holy': { const m = globalThis.LUNAR && globalThis.LUNAR.get(k); return !!m && m.holy > 0; }      // the four Buddhist holy days of a lunar month
  }
  return false;
}
function occurrences(t, from, to) {
  if (!t.repeat) return t.date >= from && t.date <= to ? [t.date] : [];
  if (single(t)) return [...new Set([...Object.keys(t.doneOn || {}), t.date])].filter(k => k >= from && k <= to).sort();
  const out = [];
  let k = t.date > from ? t.date : from;
  const end = t.repeat.until && t.repeat.until < to ? t.repeat.until : to;
  for (let i = 0; k <= end && i < 1500; i++, k = addDays(k, 1)) if (occursOn(t, k)) out.push(k);
  return out;
}
/* The first day from `from` on that the task falls on. Months and years are stepped over whole, so "every 10 years" is found too. */
function nextOcc(t, from, limit = 1500) {
  if (single(t)) return t.date >= from ? t.date : null;
  const r = t.repeat, start = t.date > from ? t.date : from;
  if (r.f === 'month' || r.f === 'year') {
    const s = pk(t.date), a = pk(start), step = Math.max(1, (r.n | 0) || 1) * (r.f === 'year' ? 12 : 1);
    let m = Math.floor(((a.getFullYear() - s.getFullYear()) * 12 + a.getMonth() - s.getMonth()) / step) * step;
    for (let i = 0; i < limit; i++, m += step) {
      const y = s.getFullYear() + Math.floor((s.getMonth() + m) / 12), mo = (s.getMonth() + m) % 12, k = key(new Date(y, mo, monthDay(r, y, mo, s.getDate())));
      if (r.until && k > r.until) return null;
      if (k >= start && occursOn(t, k)) return k;
    }
    return null;
  }
  for (let i = 0, k = start; i < limit; i++, k = addDays(k, 1)) {
    if (r.until && k > r.until) return null;
    if (occursOn(t, k)) return k;
  }
  return null;
}

const isDone = (t, k) => t.repeat ? !!(t.doneOn && t.doneOn[k]) : !!t.done;
const dueAt = (t, k) => !k ? FAR : (t.time ? hm(pk(k), t.time) : hm(pk(k), '23:59')).getTime() + (t.time ? 0 : 59000);
const remBase = (t, k, allDay = '09:00') => hm(pk(k), t.time || allDay).getTime();

function inst(t, k) { return { t, k, due: dueAt(t, k), done: isDone(t, k), key: t.id + '@' + k }; }
function instances(tasks, from, to) {
  const out = [];
  for (const t of tasks) if (!t.deleted) for (const k of occurrences(t, from, to)) out.push(inst(t, k));
  return out;
}
function isLate(i, now) {
  return !i.done && i.t.kind !== 'event' && i.due < now && (single(i.t) || i.k === todayKey(now));
}
/* ---------- countdowns ---------- */
/* When a countdown is over: at its time, or when its day begins. (Its `due` is the end of that day: it stays in view until then.) */
const startAt = (t, k) => t.time ? dueAt(t, k) : pk(k).getTime();
/* One that comes back each year, like a birthday: how many years it is on day k, or 0. */
const yearsOn = (t, k) => t.kind === 'event' && t.repeat && t.repeat.f === 'year' && k > t.date ? k.slice(0, 4) - t.date.slice(0, 4) : 0;
/* One that counts up after its day. */
const countsUp = t => !!t.since && t.kind === 'event' && !t.repeat;
/* The time since a moment: whole days and the rest in milliseconds. By the calendar, so summer time adds or takes no day. */
function elapsed(at, now) {
  const a = new Date(at), x = new Date(now); x.setHours(a.getHours(), a.getMinutes(), a.getSeconds(), 0);
  if (x > now) x.setDate(x.getDate() - 1);
  return { days: dayDiff(todayKey(at), key(x)), rest: now - x };
}
/* The whole years, months and days from day a to day b. */
function span(a, b) {
  const s = pk(a), e = pk(b), to = n => { const y = s.getFullYear() + Math.floor((s.getMonth() + n) / 12), m = (s.getMonth() + n) % 12; return key(new Date(y, m, Math.min(s.getDate(), dim(y, m)))); };
  let m = (e.getFullYear() - s.getFullYear()) * 12 + e.getMonth() - s.getMonth(); if (m > 0 && to(m) > b) m--;
  return { y: Math.floor(m / 12), m: m % 12, d: dayDiff(to(m), b) };
}
/* Upcoming open items: every one-off task in the future, the next few of each repeat. */
function upcoming(tasks, now, perRepeat = 3) {
  const today = todayKey(now), out = [];
  for (const t of tasks) {
    if (t.deleted || !t.date) continue;
    if (single(t)) { const i = inst(t, t.date); if (!i.done && i.due >= now) out.push(i); continue; }
    let k = today;
    for (let n = 0; n < perRepeat; n++) {
      k = nextOcc(t, k); if (!k) break;
      const i = inst(t, k);
      if (!i.done && i.due >= now) out.push(i); else n--;
      k = addDays(k, 1);
      if (dayDiff(today, k) > 800) break;
    }
  }
  return out.sort((a, b) => a.due - b.due);
}
function lateList(tasks, now) {
  const today = todayKey(now), out = [];
  for (const t of tasks) {
    if (t.deleted || t.kind === 'event') continue;
    if (single(t)) { const i = inst(t, t.date); if (isLate(i, now)) out.push(i); }
    else if (occursOn(t, today)) { const i = inst(t, today); if (isLate(i, now)) out.push(i); }
  }
  return out.sort((a, b) => a.due - b.due);
}

/* ---------- work hours ---------- */
/* workSched[day 0-6] = list of [start, end] periods, e.g. a morning and an afternoon with lunch between.
   workLog[date][period index] = { in, out } when the user taps Start now / Leave. */
function DEF_SCHED() { const wk = () => [['07:30', '11:30'], ['13:30', '17:30']]; return [[], wk(), wk(), wk(), wk(), wk(), [['07:30', '11:30']]]; }
const schedOf = s => Array.isArray(s.workSched) && s.workSched.length === 7 ? s.workSched : DEF_SCHED();
const isWorkDay = (s, k) => (schedOf(s)[pk(k).getDay()] || []).some(p => p && validTime(p[0]) && validTime(p[1]) && p[0] && p[1]);
/* Periods of day k with real times: rs/re are the actual start/end after Start now (keeps the full length) or Leave. */
/* Why a day is off work: the public holiday's name, 'off' for a day you marked off, or '' for a work day.
   Days you chose to work (workOn) always count; holidays count unless workHol is switched off. */
function offDay(s, k) {
  if ((s.workOn || []).includes(k)) return '';
  if ((s.workOff || []).includes(k)) return 'off';
  const H = globalThis.HOLIDAYS;
  return s.workHol !== false && H ? H.get(k, s.lang) || '' : '';
}
const pruneDays = (a, today, keep = 62) => [...new Set((a || []).filter(k => validKey(k) && dayDiff(k, today) <= keep))].sort();
function workPeriods(s, k) {
  const log = (s.workLog || {})[k] || {};
  if (offDay(s, k) && !Object.keys(log).length) return [];          // a day off, unless you clocked in anyway
  return (schedOf(s)[pk(k).getDay()] || []).map((p, i) => {
    if (!p || !validTime(p[0]) || !validTime(p[1]) || !p[0] || !p[1]) return null;
    const start = hm(pk(k), p[0]).getTime();
    let end = hm(pk(k), p[1]).getTime();
    if (end <= start) end = hm(pk(addDays(k, 1)), p[1]).getTime();         // night shift
    const len = end - start, e = log[i] || {};
    return { k, i, start, end, len, in: e.in || 0, out: e.out || 0, rs: e.in || start, re: e.out || (e.in ? e.in + len : end) };
  }).filter(Boolean).sort((a, b) => a.rs - b.rs);
}
const GAP = 6 * 3600000;   // periods closer than this are one work day with a break between
/* Phases: work (counting down to a break or to leaving), over (clocked in past the end), break and before
   (counting down to start), next (counting down to the next work day). */
function workState(s, now = Date.now()) {
  if (!s.work) return null;
  const today = todayKey(now), midnight = pk(today).getTime();
  const list = [...workPeriods(s, addDays(today, -1)).filter(p => p.re > midnight), ...workPeriods(s, today)];
  const after = p => list.filter(q => q !== p && q.rs >= p.re && q.rs - p.re < GAP && !q.out);
  const len = q => q.re - q.rs;
  // dayTotal: all of today's work; dayLeft: work still to do today, breaks not counted (it only runs while working)
  const day = list.filter(p => p.k === today || p.re > midnight);
  const dayTotal = day.reduce((n, p) => n + len(p), 0);
  const cur = list.find(p => !p.out && p.rs <= now && now < p.re);
  if (cur) {
    const later = after(cur), next = later[0] || null, dayLeft = cur.re - now + later.reduce((n, q) => n + len(q), 0);
    return { phase: 'work', p: cur, next, last: !next, left: cur.re - now, pct: (now - cur.rs) / len(cur),
      dayLeft, dayTotal: Math.max(dayTotal, dayLeft) };
  }
  const over = list.find(p => p.in && !p.out && now >= p.re && now - p.re < GAP);
  if (over) {
    const later = after(over);
    return { phase: 'over', p: over, next: later[0] || null, over: now - over.re, pct: 1, dayLeft: later.reduce((n, q) => n + len(q), 0), dayTotal };
  }
  const worked = day.reduce((n, p) => n + Math.max(0, Math.min(now, p.out || p.re) - p.rs), 0);
  const nxt = list.find(p => !p.out && p.rs > now);
  if (nxt) {
    const brk = list.some(p => p.re <= now && nxt.rs - p.re < GAP), dayLeft = len(nxt) + after(nxt).reduce((n, q) => n + len(q), 0);
    return { phase: brk ? 'break' : 'before', p: nxt, left: nxt.rs - now, worked, dayLeft, dayTotal: Math.max(dayTotal, dayLeft + worked) };
  }
  for (let i = 1; i <= 14; i++) {                                    // 14: Khmer New Year or Pchum Ben plus a weekend
    const ps = workPeriods(s, addDays(today, i));
    if (ps.length) return { phase: 'next', p: ps[0], left: ps[0].rs - now, worked, dayLeft: 0, dayTotal };
  }
  return null;                                                         // no work days set
}
/* The next work moments (start, back from break, break, leave), for the home-screen widget and countdown notification. */
function workMarks(s, now = Date.now(), days = 2) {
  if (!s.work) return [];
  const today = todayKey(now), out = [];
  const ps = []; for (let i = -1; i <= days; i++) ps.push(...workPeriods(s, addDays(today, i)));
  ps.sort((a, b) => a.rs - b.rs);
  ps.forEach((p, j) => {
    const prev = ps[j - 1], next = ps[j + 1];
    const joinedBefore = prev && p.rs >= prev.re && p.rs - prev.re < GAP, joinedAfter = next && next.rs >= p.re && next.rs - p.re < GAP;
    if (!p.in && p.rs > now) out.push({ at: p.rs, kind: joinedBefore ? 'back' : 'start', k: p.k });
    const go = p.rs - travelMs(s);
    if (!joinedBefore && !p.in && go < p.rs && go > now) out.push({ at: go, kind: 'go', k: p.k });
    if (!p.out && p.re > now) out.push({ at: p.re, kind: joinedAfter ? 'break' : 'leave', k: p.k });
  });
  return out.sort((a, b) => a.at - b.at);
}
/* Work time so far this week (scheduled periods, or the real times when Start now / Leave were tapped). */
function workWeek(s, now = Date.now()) {
  const today = todayKey(now), back = (new Date(now).getDay() - (s.weekStart | 0) + 7) % 7;
  let ms = 0;
  for (let i = back; i >= 0; i--) for (const p of workPeriods(s, addDays(today, -i))) ms += Math.max(0, Math.min(now, p.re) - p.rs);
  return ms;
}
const travelMs = s => Math.max(0, Math.min(240, s.workTravel | 0)) * 60000;
/* Work report for the days from..to (date keys, inclusive): time planned and worked, late starts (Start tapped more
   than 5 minutes late) and overtime (worked longer than planned, after Leave), with one row per day. */
function workReport(s, from, to, now = Date.now()) {
  const r = { planned: 0, worked: 0, late: 0, over: 0, days: 0, list: [] };
  if (!validKey(from) || !validKey(to)) return r;
  for (let k = from, n = 0; k <= to && n < 62; k = addDays(k, 1), n++) {
    const d = { k, planned: 0, worked: 0, late: 0, over: 0, off: offDay(s, k) };
    for (const p of workPeriods(s, k)) {
      d.planned += p.len;
      if (p.rs > now) continue;
      const w = Math.max(0, Math.min(now, p.re) - p.rs);
      d.worked += w;
      if (p.in && p.in - p.start > 5 * 60000) d.late++;
      if (p.out && p.re <= now) d.over += Math.max(0, w - p.len);
    }
    r.planned += d.planned; r.worked += d.worked; r.late += d.late; r.over += d.over; if (d.worked > 0) r.days++;
    r.list.push(d);
  }
  return r;
}
const pruneWorkLog = (log, today, keep = 62) => Object.fromEntries(Object.entries(log || {}).filter(([k]) => dayDiff(k, today) <= keep));
/* 2.0.3 had one shift for all work days and a flat log; turn that into the weekly plan. */
function migrateWork(st) {
  if (!st || Array.isArray(st.workSched) || !st.workStart) return st;
  const days = Array.isArray(st.workDays) ? st.workDays : [1, 2, 3, 4, 5];
  st.workSched = [0, 1, 2, 3, 4, 5, 6].map(d => days.includes(d) ? [[st.workStart, st.workEnd || '17:00']] : []);
  for (const [k, e] of Object.entries(st.workLog || {})) if (e && e.in) st.workLog[k] = { 0: { in: e.in, out: e.out || 0 } };
  delete st.workStart; delete st.workEnd; delete st.workDays;
  return st;
}

/* ---------- reminders handed to Android ---------- */
function reminders(store, now, text, summary, workText) {
  const s = store.settings, out = [], today = todayKey(now);
  for (const t of store.tasks) {
    if (t.deleted || !t.date) continue;
    const rems = [...new Set((t.rems || []).map(Number))].filter(r => r >= 0).sort((a, b) => b - a);
    const horizon = addDays(today, 21 + Math.ceil((rems[0] || 0) / 1440));             // far enough for a reminder weeks before
    const ks = single(t) ? [t.date] : occurrences(t, addDays(today, -1), horizon);
    if (!single(t)) for (let k = addDays(ks.length ? ks[ks.length - 1] : today, 1); ks.filter(x => x > today).length < 2; k = addDays(k, 1)) {
      k = nextOcc(t, k); if (!k) break; ks.push(k);                 // monthly, yearly...: always the next two, also beyond the horizon
    }
    for (const k of ks) {
      if (isDone(t, k)) continue;
      const base = remBase(t, k, s.allDayTime), msg = text(t, k);
      rems.forEach((r, i) => {
        const at = base - r * 60000;
        if (at <= now) return;
        const last = i === rems.length - 1;
        out.push({ key: `${t.id}@${k}#${r}`, id: t.id, occ: k, title: t.title, text: msg,
          local: `${k}T${t.time || s.allDayTime}`, before: r, at,
          nag: last ? (t.nag | 0) : 0, alarm: last && !!t.alarm, kind: t.kind || 'task' });
      });
      const sn = t.snooze && t.snooze[k];
      if (sn && sn > now) out.push({ key: `${t.id}@${k}#s`, id: t.id, occ: k, title: t.title, text: msg,
        abs: sn, at: sn, nag: t.nag | 0, alarm: !!t.alarm, kind: t.kind || 'task' });
    }
  }
  if (s.summary && validTime(s.summary) && summary) {
    for (let i = 0; i < 14; i++) {
      const k = addDays(today, i), at = hm(pk(k), s.summary).getTime();
      if (at <= now) continue;
      const list = instances(store.tasks, k, k).filter(x => !x.done && x.t.kind !== 'event').sort((a, b) => a.due - b.due);
      if (!list.length) continue;
      const m = summary(list, k);
      out.push({ key: 'summary@' + k, id: 'summary', occ: k, title: m.title, text: m.text,
        local: `${k}T${s.summary}`, before: 0, at, nag: 0, alarm: false, kind: 'summary' });
    }
  }
  if (s.evening && validTime(s.evening) && summary) {           // evening preview of the next day
    for (let i = 0; i < 14; i++) {
      const k = addDays(today, i), k1 = addDays(k, 1), at = hm(pk(k), s.evening).getTime();
      if (at <= now) continue;
      const list = instances(store.tasks, k1, k1).filter(x => !x.done).sort((a, b) => a.due - b.due);
      const work = s.work && (workPeriods(s, k1).length || offDay(s, k1));
      if (!list.length && !work) continue;
      const m = summary(list, k1, true);
      out.push({ key: 'evening@' + k, id: 'evening', occ: k1, title: m.title, text: m.text,
        local: `${k}T${s.evening}`, before: 0, at, nag: 0, alarm: false, kind: 'summary' });
    }
  }
  if (s.work && s.workRemind && workText) {
    const ahead = Math.max(0, s.workAhead | 0) * 60000;
    for (let i = -1; i < 14; i++) {
      const k = addDays(today, i), ps = workPeriods(s, k);
      ps.forEach((p, j) => {
        const prev = ps[j - 1], next = ps[j + 1], first = !prev || p.rs - prev.re >= GAP, last = !next || next.rs - p.re >= GAP;
        const go = first ? travelMs(s) : 0, at1 = p.start - go - ahead;
        if (!p.in && !p.out && at1 > now) { const m = workText(first ? (go ? 'go' : 'start') : 'back', p, next); out.push({ key: `work@${k}#${p.i}in`, id: 'work', occ: k, title: m.title, text: m.text, abs: at1, at: at1, nag: 0, alarm: false, kind: 'summary' }); }
        if (!p.out && p.re > now) { const m = workText(last ? 'end' : 'break', p, next); out.push({ key: `work@${k}#${p.i}out`, id: 'work', occ: k, title: m.title, text: m.text, abs: p.re, at: p.re, nag: 0, alarm: false, kind: 'summary' }); }
      });
    }
  }
  const every = s.work && workText ? Math.max(0, s.workBreaks | 0) * 60000 : 0;
  if (every >= 15 * 60000) for (let i = -1; i < 7; i++) {        // stretch and water: counted from each start, none just before a stop
    const k = addDays(today, i);
    for (const p of workPeriods(s, k)) for (let at = p.rs + every, n = 1; at <= p.re - 10 * 60000; at += every, n++) {
      if (at <= now) continue;
      const m = workText('rest', p); out.push({ key: `rest@${k}#${p.i}#${n}`, id: 'rest', occ: k, title: m.title, text: m.text, abs: at, at, nag: 0, alarm: false, kind: 'summary' });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
/* The tasks that were reminded of and still wait, as "id@day". Of all others (done, moved or deleted since) the notification goes away and
   "keep reminding" ends. */
function reminded(store, now) {
  const out = [], today = todayKey(now), day = store.settings.allDayTime;
  for (const t of store.tasks) {
    if (t.deleted || !t.date) continue;
    const first = Math.max(-1, ...(t.rems || []).map(Number)), snooze = t.snooze || {};
    if (first < 0 && !Object.keys(snooze).length) continue;
    for (const k of single(t) ? [t.date] : occurrences(t, addDays(today, -7), addDays(today, Math.ceil(Math.max(0, first) / 1440) + 1))) {
      if (isDone(t, k)) continue;
      if (snooze[k] ? snooze[k] <= now : first >= 0 && remBase(t, k, day) - first * 60000 <= now) out.push(t.id + '@' + k);
    }
  }
  return out;
}

/* ---------- quick add ---------- */
const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const MON_IDX = m => ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m.slice(0, 3));
const DAYS = 'sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?';
const DOW_IDX = d => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(d.slice(0, 3));
const ORD = { '1st': 1, first: 1, '2nd': 2, second: 2, '3rd': 3, third: 3, '4th': 4, fourth: 4, last: -1 }, ORDS = Object.keys(ORD).join('|');
const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }, NUMS = '\\d{1,4}|' + Object.keys(NUMW).reverse().join('|');
/* Khmer has no spaces between words, and some names are written in more than one way. GO: the word does not go on after this. */
const GO = '(?![\\u17B6-\\u17D3])', KM_WEEK = 'សប្[តដ]ាហ៍?', KM_UNITS = `ថ្ងៃ|${KM_WEEK}|អាទិត្យ|ខែ|ឆ្នាំ`;
const KM_DAYS = `(?:អាទិត្យ|ច័ន្ទ|អង្គារ៍?|ពុធ|ព្រហស្បត(?:្តិ៍?|ិ៍?|្ណ៍)|សុក្រ|សៅរ(?:ិ៍|៍))${GO}`, KM_DAY = `(?:${KM_DAYS}|ចន្ទ(?!គតិ))`;
const KM_DOW = w => ['អា', 'ច', 'អង', 'ពុ', 'ព្រ', 'សុ', 'សៅ'].findIndex(p => w.startsWith(p));
const KM_MONTHS = `(?:មករា|កុម្ភ[ៈះ:]?|មីនា|មេសា|ឧសភា|មិថុនា|កក្កដា|សីហា|កញ្ញា|តុលា(?!ការ)|វិច្ឆិកា|ធ្នូ)${GO}`;
const KM_MON_IDX = w => ['មក', 'កុ', 'មី', 'មេ', 'ឧ', 'មិ', 'កក', 'សី', 'កញ', 'តុ', 'វិ', 'ធ្'].findIndex(p => w.startsWith(p));
const KM_NUMW = ['', 'មួយ', 'ពីរ', 'បី', 'បួន', 'ប្រាំ', 'ប្រាំមួយ', 'ប្រាំពីរ', 'ប្រាំបី', 'ប្រាំបួន', 'ដប់'], KM_NUMS = '\\d{1,3}|' + KM_NUMW.slice(1).sort((a, b) => b.length - a.length).join('|');
const KM_NUM = w => KM_NUMW.indexOf(w) > 0 ? KM_NUMW.indexOf(w) : +w;
const KM_UNIT = u => u.startsWith('ថ្ងៃ') ? 'day' : u.startsWith('ខែ') ? 'month' : u.startsWith('ឆ្នាំ') ? 'year' : 'week';
const PART = { 'ព្រឹក': 'morning', 'ថ្ងៃត្រង់': 'noon', 'រសៀល': 'afternoon', 'ល្ងាច': 'evening', 'យប់': 'night' };
const PART_AT = { morning: '09:00', afternoon: '14:00', evening: '18:00', night: '20:00', 'ព្រឹក': '07:00', 'រសៀល': '14:00', 'ល្ងាច': '17:00', 'យប់': '20:00' };
const khDigits = s => s.replace(/[\u17E0-\u17E9]/g, c => String(c.charCodeAt(0) - 0x17E0));

function parseQuick(input, now = Date.now(), cats = []) {
  let src = String(input || ''), low = khDigits(src).replace(/[\u200B-\u200D\u2060]/g, ' ').toLowerCase();       // Khmer text often has invisible spaces
  if (low.length !== src.length) low = src;               // keep offsets aligned
  const nowD = new Date(now), today = key(nowD), cuts = [], rx = s => new RegExp(s);
  const r = { title: '', date: null, time: '', repeat: null, prio: null, cat: null, catName: null, star: false, est: 0 };
  let part = '', dayDefault = '', thisPart = false, span = null;          // part: morning, noon, afternoon, evening or night
  const cut = m => {
    const a = m.index, b = a + m[0].length;
    src = src.slice(0, a) + ' '.repeat(b - a) + src.slice(b);
    low = low.slice(0, a) + ' '.repeat(b - a) + low.slice(b);
    cuts.push([a, b]);
  };
  const take = (re, fn) => { const m = re.exec(low); if (m && fn(m) !== false) { cut(m); return true; } return false; };
  const after = (m, re) => re.test(low.slice(0, m.index));                // what stands before a match
  const setDate = k => { if (!r.date) r.date = k; };
  const setPart = w => { part = PART[w] || w; dayDefault = PART_AT[w] || ''; };
  const ymd = (y, m, d) => (m >= 0 && m < 12 && d >= 1 && d <= dim(y, m)) ? key(new Date(y, m, d)) : null;
  const future = (m, d, y) => {
    if (y) return ymd(y < 100 ? 2000 + y : y, m, d);
    let k = ymd(nowD.getFullYear(), m, d);
    if (k && k < today) k = ymd(nowD.getFullYear() + 1, m, d);
    return k;
  };
  const nextDow = (w, strict) => { let diff = (w - nowD.getDay() + 7) % 7; if (strict && diff === 0) diff = 7; return addDays(today, diff); };
  const inNextWeek = w => addDays(nextDow(1, true), (w + 6) % 7);
  const month = i => { const f = new Date(nowD.getFullYear(), nowD.getMonth() + i, 1); return [f.getFullYear(), f.getMonth()]; };
  const nextDom = d => { for (let i = 0; i < 13; i++) { const k = ymd(...month(i), d); if (k && k >= today) return k; } return null; };       // the next day with this number
  const inMonth = (o, next) => { const at = i => { const [y, m] = month(i); return key(new Date(y, m, monthDay(o, y, m, 1))); }; return next || at(0) < today ? at(1) : at(0); };   // "the last Friday of the month"

  // star ("*") and time needed ("~30m", "~2h")
  take(/(^|\s)[*★](?=\s|$)/, () => { r.star = true; });
  take(/(^|\s)~\s*(\d{1,3}(?:\.\d)?)\s*(h|hr|hrs|hours?|m|min|mins|minutes?|ម៉ោង|នាទី)?(?=\s|$)/, m => { r.est = Math.min(1440, Math.round(+m[2] * (/^(h|ម៉)/.test(m[3] || 'm') ? 60 : 1))); });
  // tags and priority
  take(/(^|\s)!(?:high|urgent|!|1)?(?=\s|$)/, () => { r.prio = 2; });            // "!" alone works too
  take(/(^|\s)!(?:low|3)(?=\s|$)/, () => { r.prio = 0; });
  take(/(^|\s)!(?:normal|2)(?=\s|$)/, () => { r.prio = 1; });
  take(/(^|\s)#([^\s#]+)/, m => {
    const name = m[2].toLowerCase();
    const c = cats.find(c => (c.name || '').toLowerCase() === name || c.km === m[2])
      || cats.find(c => (c.name || '').toLowerCase().startsWith(name));
    if (c) r.cat = c.id; else r.catName = src.substr(m.index + m[1].length + 1, m[2].length);
  });

  // repeats
  const rep = o => { r.repeat = Object.assign({ f: o.f, n: 1 }, o); }, every = (n, f) => rep({ f, n: Math.max(1, Math.min(99, n || 1)) });
  const weekly = (days, n = 1) => { days = [...new Set(days)].sort(); rep(n === 1 && String(days) === '1,2,3,4,5' ? { f: 'wkd' } : { f: 'week', n, days }); };
  const range = (a, b) => { const out = [a]; while (a !== b) out.push(a = (a + 1) % 7); if (out.length > 6) rep({ f: 'day' }); else weekly(out); };
  const nth = (n, w) => rep({ f: 'month', nth: n, dow: w }), monthEnd = () => rep({ f: 'month', nth: -1 });
  const onDom = d => { const k = nextDom(d); if (!k) return false; rep({ f: 'month' }); setDate(k); };
  const dow = `(${DAYS})(?:days?)?`, eachMonth = '(?:(?:every|each)\\s+month|monthly)', ofMonth = `(?:(?:of|in)\\s+(?:the|every|each)\\s+month|${eachMonth})`;
  take(/\bevery\s+holy\s*days?\b/, () => rep({ f: 'holy' })) ||
  take(rx(`\\bevery\\s+(${ORDS})\\s+${dow}\\b(\\s+${ofMonth}\\b)?`), m => ORD[m[1]] === 2 && !m[3] ? weekly([DOW_IDX(m[2])], 2) : nth(ORD[m[1]], DOW_IDX(m[2]))) ||      // "every second Monday" is every other week
  take(rx(`\\b(?:on\\s+)?(?:the\\s+)?(${ORDS})\\s+${dow}\\s+(?:of\\s+|in\\s+)?${eachMonth}\\b`), m => nth(ORD[m[1]], DOW_IDX(m[2]))) ||
  take(rx(`\\b${eachMonth}\\s+(?:on\\s+)?(?:the\\s+)?(${ORDS})\\s+${dow}\\b`), m => nth(ORD[m[1]], DOW_IDX(m[2]))) ||
  take(rx(`\\bevery\\s+(?:last\\s+day(?:\\s+${ofMonth})?|month'?s?[\\s-]+end|end\\s+of\\s+(?:the\\s+)?month)\\b|\\b(?:on\\s+|at\\s+)?(?:the\\s+)?(?:last\\s+day|end)\\s+(?:of\\s+)?${eachMonth}\\b|\\b${eachMonth}\\s+(?:on\\s+)?(?:the\\s+)?last\\s+day\\b`), monthEnd) ||
  take(rx(`\\bevery\\s+(\\d{1,2})(?:st|nd|rd|th)\\b(?!\\s+(?:day|week|month|year|${DAYS}))(?:\\s+${ofMonth}\\b)?`), m => onDom(+m[1])) ||
  take(rx(`\\b(?:on\\s+)?(?:the\\s+)?(\\d{1,2}(?:st|nd|rd|th)|first)\\s+(?:day\\s+)?(?:of\\s+)?${eachMonth}\\b|\\bevery\\s+first\\s+(?:day\\s+)?of\\s+the\\s+month\\b`), m => onDom(parseInt(m[1], 10) || 1)) ||
  take(/\bevery\s+(other\s+|second\s+)?(third\s+)?(?:(\d{1,3})(?:st|nd|rd|th)?\s+)?(day|week|month|year)s?\b/, m => every(m[1] ? 2 : m[2] ? 3 : +m[3], m[4])) ||
  take(rx(`\\bevery\\s+${dow}\\s*(?:-|–|to|through)\\s*${dow}\\b`), m => range(DOW_IDX(m[1]), DOW_IDX(m[2]))) ||
  take(rx(`\\bevery\\s+(other\\s+)?((?:(?:${DAYS})(?:days?)?(?:\\s*(?:,|and|&)\\s*|\\s+|$))+)|\\b(?:on\\s+)?((?:${DAYS})days(?:\\s*(?:,|and|&)\\s*(?:${DAYS})days)*)\\b`), m => weekly((m[2] || m[3]).match(new RegExp(DAYS, 'g')).map(DOW_IDX), m[1] ? 2 : 1)) ||
  take(/\b(?:every\s+(?:week|work(?:ing)?\s*)day|weekdays)\b/, () => rep({ f: 'wkd' })) ||
  take(/\bevery\s+weekend\b/, () => weekly([0, 6])) ||
  take(/\bevery\s+(morning|afternoon|evening|night)\b/, m => { rep({ f: 'day' }); setPart(m[1]); }) ||
  take(/\b(daily|weekly|monthly|yearly|annually)\b/, m => rep({ f: { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year', annually: 'year' }[m[1]] }));
  // the same in Khmer. អាទិត្យ is Sunday after ថ្ងៃ, and a week without it
  const EV = '(?:រៀង)?រាល់\\s*', AT = '(?:នៅ\\s*)?', OF = '(?:នៃ|ក្នុង|របស់)?\\s*', D = '(?:ថ្ងៃ\\s*)?', kmNth = `(${KM_DAY})\\s*(?:${KM_WEEK}\\s*)?(ដំបូង|ចុងក្រោយ|ទី\\s*[1-4](?!\\d))`;
  const onNth = m => nth(m[2] === 'ដំបូង' ? 1 : +m[2].slice(-1) || -1, KM_DOW(m[1]));
  if (!r.repeat) take(rx(`${EV}ថ្ងៃ\\s*សីល`), () => rep({ f: 'holy' })) ||
    take(rx(`${EV}ថ្ងៃ\\s*ធ្វើការ`), () => rep({ f: 'wkd' })) ||
    take(rx(`${EV}${D}${kmNth}(?:\\s*${OF}(?:${EV})?ខែ)?`), onNth) || take(rx(`${AT}${D}${kmNth}\\s*${OF}${EV}ខែ`), onNth) || take(rx(`${EV}ខែ\\s*${AT}${D}${kmNth}`), onNth) ||
    take(rx(`${EV}ចុង\\s*${KM_WEEK}`), () => weekly([0, 6])) ||
    take(rx(`${EV}${D}(?:ចុងក្រោយ|ចុង)\\s*${OF}ខែ|${AT}${D}(?:ចុងក្រោយ|ចុង)\\s*${OF}${EV}ខែ`), monthEnd) ||
    take(rx(`${EV}ដើម\\s*ខែ|${AT}ដើម\\s*${EV}ខែ`), () => onDom(1)) ||
    take(rx(`${EV}ថ្ងៃ\\s*ទី\\s*(\\d{1,2})(?!\\d)(?:\\s*${OF}(?:${EV})?ខែ)?|${AT}ថ្ងៃ\\s*ទី\\s*(\\d{1,2})\\s*${OF}${EV}ខែ`), m => onDom(+(m[1] || m[2]))) ||
    take(rx(`${EV}ថ្ងៃ\\s*(${KM_DAY})\\s*(?:ដល់|-|–)\\s*${D}(${KM_DAY})`), m => range(KM_DOW(m[1]), KM_DOW(m[2]))) ||
    take(rx(`${EV}(?!អាទិត្យ)${D}(${KM_DAY}(?:\\s*(?:,|និង|&)?\\s*${D}${KM_DAY})*)`), m => weekly(m[1].match(new RegExp(KM_DAY, 'g')).map(KM_DOW))) ||
    take(rx(`${EV}(ព្រឹក|រសៀល|ល្ងាច|យប់)`), m => { rep({ f: 'day' }); setPart(m[1]); }) ||
    take(rx(`${EV}(?:(${KM_NUMS})\\s*)?(${KM_UNITS})(?:\\s*ម្[តដ]ង)?|(${KM_NUMS})\\s*(${KM_UNITS})\\s*ម្[តដ]ង`), m => every(KM_NUM(m[1] || m[3]), KM_UNIT(m[2] || m[4])));
  // how long it goes on: "for 5 days"
  if (r.repeat) take(rx(`\\bfor\\s+(${NUMS})\\s+(day|week|month|year)s?\\b|(?:ក្នុង\\s*|អស់\\s*)?រយៈ\\s*ពេល\\s*(${KM_NUMS})\\s*(${KM_UNITS})`), m => { span = m[1] ? { n: NUMW[m[1]] || +m[1], f: m[2] } : { n: KM_NUM(m[3]), f: KM_UNIT(m[4]) }; });

  // relative amounts: "in 2 hours", "in 3 days", "៣ ថ្ងៃទៀត"
  const ahead = (n, u) => {
    if (u !== 'min' && u !== 'hour') return setDate(nextAfter({ f: u, n }, today));
    const d = new Date(now + n * (u === 'min' ? 60000 : 3600000));
    setDate(key(d)); r.time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  take(rx(`\\bin\\s+(${NUMS})\\s+(min(?:ute)?s?|hours?|hrs?|h|days?|weeks?|months?|years?)\\b`), m => ahead(NUMW[m[1]] || +m[1], m[2].startsWith('mi') ? 'min' : m[2][0] === 'h' ? 'hour' : m[2].replace(/s$/, ''))) ||
  take(/\bin\s+half\s+an\s+hour\b|កន្លះ\s*ម៉ោង\s*ទៀត/, () => ahead(30, 'min')) ||
  take(rx(`(${KM_NUMS})\\s*(នាទី|ម៉ោង)\\s*(កន្លះ)?\\s*ទៀត`), m => ahead(KM_NUM(m[1]) + (m[3] ? 0.5 : 0), m[2] === 'នាទី' ? 'min' : 'hour')) ||
  take(rx(`(${KM_NUMS})\\s*(${KM_UNITS})\\s*(?:ទៀត|ក្រោយ(?!\\s*ធ្វើ)|ខាងមុខ)`), m => after(m, /ទី\s*$/) ? false : ahead(KM_NUM(m[1]), KM_UNIT(m[2])));              // ថ្ងៃទី ៥ ខែក្រោយ is a date

  // explicit dates
  const next = w => /next|ក្រោយ|មុខ/.test(w || '');
  const dates = [
    [/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, m => ymd(+m[1], m[2] - 1, +m[3])],
    [/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, m => future(m[2] - 1, +m[1], m[3] && +m[3])],
    [rx(`\\b(${MONTHS})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`), m => future(MON_IDX(m[1]), +m[2], m[3] && +m[3])],
    [rx(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTHS})\\b(?:,?\\s+(\\d{4}))?`), m => future(MON_IDX(m[2]), +m[1], m[3] && +m[3])],
    [rx(`\\b(?:on\\s+)?(?:the\\s+)?(${ORDS})\\s+${dow}\\s+(?:of|in)\\s+(the|this|next)\\s+month\\b`), m => inMonth({ nth: ORD[m[1]], dow: DOW_IDX(m[2]) }, next(m[3]))],
    [/\b(?:on\s+|at\s+|by\s+)?(?:the\s+)?(?:last\s+day|end)\s+of\s+(the|this|next)\s+month\b/, m => inMonth({ nth: -1 }, next(m[1]))],
    [/\b(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\b/, m => nextDom(+m[1])],
    [rx(`${AT}${D}(?:ទី\\s*)?(\\d{1,2})(?!\\d)\\s*(?:ខែ\\s*)?(${KM_MONTHS})(?:\\s*(?:ឆ្នាំ\\s*)?(\\d{4}))?`), m => (m[3] || /ថ្ងៃ|ទី|ខែ/.test(m[0])) && !after(m, /\d$/) ? future(KM_MON_IDX(m[2]), +m[1], m[3] && +m[3]) : null],
    [rx(`${AT}${D}ទី\\s*(\\d{1,2})(?!\\d)\\s*ខែ\\s*(\\d{1,2})(?!\\d)(?:\\s*(?:ឆ្នាំ\\s*)?(\\d{4}))?`), m => future(m[2] - 1, +m[1], m[3] && +m[3])],
    [rx(`${AT}${D}(ចុង|ដើម)\\s*ខែ\\s*(?:(${KM_MONTHS})|(នេះ|ក្រោយ))?`), m => {
      const end = m[1] === 'ចុង', i = m[2] ? KM_MON_IDX(m[2]) : 0;
      return m[2] ? future(i, end ? dim(nowD.getFullYear() + (i < nowD.getMonth() ? 1 : 0), i) : 1) : inMonth({ nth: end ? -1 : 1 }, next(m[3]));
    }],
    [rx(`${AT}ថ្ងៃ\\s*ទី\\s*(\\d{1,2})(?!\\d)(?:\\s*ខែ\\s*(នេះ|ក្រោយ))?`), m => m[2] ? ymd(...month(next(m[2]) ? 1 : 0), +m[1]) : nextDom(+m[1])],
    [rx(`${AT}${D}(${KM_DAY})\\s*(?:${KM_WEEK}|អាទិត្យ)\\s*(?:ក្រោយ|ខាងមុខ)|\\b(?:on\\s+)?${dow}\\s+(?:of\\s+)?next\\s+week\\b|\\bnext\\s+week\\s+(?:on\\s+)?${dow}\\b`), m => inNextWeek(m[1] ? KM_DOW(m[1]) : DOW_IDX(m[2] || m[3]))]
  ];
  const weekdays = [
    [rx(`\\b(?:on\\s+)?(next\\s+|this\\s+)?(${DAYS})(?:day)?\\b`), m => nextDow(DOW_IDX(m[2]), next(m[1]))],
    [rx(`${AT}(?:ថ្ងៃ\\s*(${KM_DAY})|(${KM_DAYS}))(?:\\s*(ក្រោយ(?!\\s*ធ្វើ)|ខាងមុខ|នេះ))?`), m => m[2] && after(m, rx(`(?:${KM_NUMS})\\s*$`)) ? null : nextDow(KM_DOW(m[1] || m[2]), next(m[3]))]       // មួយអាទិត្យ is one week
  ];
  const day = (re, f, set) => take(re, m => { const k = f(m); if (!k) return false; set(k); });
  if (r.repeat) [...dates, ...weekdays].some(([re, f]) => day(rx(`(?:\\b(?:until|till?|through)\\s+|(?:រហូត\\s*)?ដល់\\s*)${re.source}`), f, k => { r.repeat.until = k; }));       // "until 30 January" is where it ends, not where it starts
  for (const [re, f] of dates) day(re, f, setDate);

  // relative words
  take(/\bday\s+after\s+tomorrow\b|(?:ថ្ងៃ\s*)?ខាន\s*ស្អែក/, () => setDate(addDays(today, 2)));
  take(/\b(?:tomorrow|tmrw|tmr|tomorow)\b|(?:ថ្ងៃ\s*)?ស្អែក/, () => setDate(addDays(today, 1)));
  take(/\btonight\b|យប់\s*នេះ/, () => { setDate(today); setPart('night'); thisPart = true; });
  take(/\bthis\s+(morning|afternoon|evening)\b|(ព្រឹក|រសៀល|ល្ងាច)\s*នេះ/, m => { setDate(today); setPart(m[1] || m[2]); thisPart = true; });
  take(/\btoday\b|ថ្ងៃ\s*នេះ/, () => setDate(today));
  take(rx(`\\bnext\\s+week\\b|${AT}(?:${KM_WEEK}|អាទិត្យ)\\s*(?:ក្រោយ(?!\\s*ធ្វើ)|ខាងមុខ)`), m => { if (after(m, /ថ្ងៃ\s*$/)) return false; setDate(nextDow(1, true)); });
  take(rx(`\\bnext\\s+month\\b|${AT}ខែ\\s*(?:ក្រោយ(?!\\s*ធ្វើ)|ខាងមុខ)`), m => { if (after(m, /ប្រាក់\s*$/)) return false; setDate(ymd(...month(1), 1)); });               // ប្រាក់ខែ is a salary
  take(rx(`\\bthis\\s+weekend\\b|${AT}ចុង\\s*${KM_WEEK}\\s*នេះ`), () => setDate(nowD.getDay() ? nextDow(6) : today));
  for (const [re, f] of weekdays) day(re, f, setDate);

  // times. A part of the day tells morning from evening: "tonight at 8", "tomorrow morning at 6"
  const setTime = (h, mi) => { if (h > 23 || mi > 59) return false; r.time = `${pad(h)}:${pad(mi)}`; };
  const clock = (h, mi, p, guess) => {
    if (h > 12 || !p) return setTime(guess && h <= 6 ? h + 12 : h, mi);
    if (p === 'night') return h === 12 ? (mi ? setTime(0, mi) : setTime(23, 59)) : setTime(h < 5 ? h : h + 12, mi);
    return setTime(p === 'morning' || h === 12 || (p === 'noon' && h > 9) ? h : h + 12, mi);
  };
  /* The word stays in the title when it is part of it: "Morning run", "Movie night", "Buy an evening dress". */
  const findPart = () => {
    const m = /\b(?:in\s+the\s+(morning|afternoon|evening)|at\s+(night))\b|\b(morning|afternoon|evening|night)\b|(?:នៅ\s*)?(?:ពេល\s*)?(ព្រឹក|រសៀល|ល្ងាច|យប់)/.exec(low); if (!m || after(m, /(?:អាហារ|បាយ|កណ្[តដ]ាល)\s*$/)) return;
    const w = m[1] || m[2] || m[3] || m[4], a = m.index, b = a + m[0].length, end = cuts.some(c => c[1] <= a && a - c[1] < 2), day = w !== 'night' && (cuts.some(c => c[0] >= b && c[0] - b < 2) || !low.slice(b).trim());
    const said = !m[3] || end || day;
    if (said || (!low.slice(0, a).trim() && (r.date || r.repeat || /\d/.test(low)))) setPart(w);
    if (said) cut(m);
  };
  const kmTime = /(?:(?:នៅ|វេលា)\s*)?ម៉ោង\s*(\d{1,2})(?!\d)(?:\s*[:.]\s*(\d{2})(?!\d)(?:\s*នាទី)?|\s*(កន្លះ)|\s*(?:និង\s*)?(\d{1,2})\s*នាទី)?(?:\s*គត់)?(?:\s*(ព្រឹក|ថ្ងៃ\s*ត្រង់|រសៀល|ល្ងាច|យប់)(\s*នេះ)?)?(?:\s*គត់)?/, own = kmTime.exec(low);
  if (!part && !r.time && !(own && own[5])) findPart();
  take(/\b(?:at\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])(?:\s+sharp\b)?/, m => {
    let h = +m[1] % 12; if (m[3][0] === 'p') h += 12; return setTime(h, +(m[2] || 0));
  }) ||
  take(/\bat\s+(\d{1,2})(?::(\d{2}))?\b(?:\s*o['’]?\s?clock\b)?(?:\s+sharp\b)?|\b(\d{1,2})\s*o['’]?\s?clock\b(?:\s+sharp\b)?/, m => clock(+(m[1] || m[3]), +(m[2] || 0), part, !m[2])) ||
  take(kmTime, m => { if (m[6]) setDate(today); return clock(+m[1], m[3] ? 30 : +(m[2] || m[4] || 0), m[5] ? part = PART[m[5].replace(/\s/g, '')] : part, !m[2]); }) ||
  take(/\b(\d{1,2}):(\d{2})\b/, m => clock(+m[1], +m[2], part)) ||
  take(/\b(?:at\s+)?noon\b|(?:នៅ\s*)?ថ្ងៃ\s*ត្រង់/, () => setTime(12, 0)) || take(/\b(?:at\s+)?midnight\b|អាធ្រាត្រ|កណ្[តដ]ាល\s*យប់/, () => setTime(23, 59));
  if (!r.time && dayDefault && !(thisPart && hm(pk(today), dayDefault).getTime() <= now)) r.time = dayDefault;          // "this evening", said at 19:00, has no time

  if (r.repeat && r.repeat.f !== 'holy') take(/\bafter\s+(?:it'?s\s+|i'?m\s+)?(?:done|finish(?:ed|ing)?|complet(?:ed|ion))\b|ក្រោយ\s*ធ្វើ\s*រួច/, () => { r.repeat = { f: r.repeat.f === 'wkd' ? 'day' : r.repeat.f, n: r.repeat.n || 1, after: true }; });
  // fill in the date where only a time or repeat was given
  if (!r.date && r.repeat) {
    const t = { date: today, repeat: Object.assign({}, r.repeat, { n: 1 }), time: r.time };       // n: "every other Monday" starts with the next Monday
    let k = nextOcc(t, today);
    if (k === today && r.time && hm(pk(today), r.time).getTime() <= now) k = nextOcc(t, addDays(today, 1));
    r.date = k || today;
  } else if (!r.date && r.time) {
    r.date = hm(pk(today), r.time).getTime() > now ? today : addDays(today, 1);
  } else if (thisPart && part === 'night' && r.time && r.time < '05:00') r.date = addDays(r.date, 1);          // "tonight at 1"
  if (span && !r.repeat.after) r.repeat.until = addDays(nextAfter(span, r.date), -1);

  let title = src.replace(/\s+/g, ' ').replace(/^[\s\u200B]+|[\s\u200B]+$/g, '');
  for (let i = 0; i < 3; i++) title = title.replace(/^(?:at|on|by|in|from|every)\s+|\s+(?:at|on|by|in|from|every)$/i, '').replace(/^[,.\-–\s]+|[,.\-–\s]+$/g, '');
  r.title = title || String(input || '').trim();
  return r;
}

/* ---------- .ics export ---------- */
/* Open tasks and countdowns with a date, as a calendar file: { n, text }. "Repeat after done" has no fixed days, so only
   its next day goes out. Times name the time zone, unless its clock changes in summer: then they are plain local times. */
const ICS_DAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
function toICS(store, now = Date.now()) {
  const esc = s => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, '\\$&'), utc = ms => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');
  const off = m => -new Date(new Date(now).getFullYear(), m, 1).getTimezoneOffset(), o = off(0), tz = o === off(6) ? Intl.DateTimeFormat().resolvedOptions().timeZone || '' : '';
  const day = (k, time) => k.replace(/-/g, '') + (time ? 'T' + time.replace(':', '') + '00' : ''), when = (name, ks, t) => name + (t.time ? (tz && ';TZID=' + tz) + ':' : ';VALUE=DATE:') + ks.map(k => day(k, t.time)).join(',');
  const fold = s => { let o = '', n = 0; for (const c of s) { const p = c.codePointAt(0), b = p < 128 ? 1 : p < 2048 ? 2 : p < 65536 ? 3 : 4; if (n + b > 75) { o += '\r\n '; n = 1; } o += c; n += b; } return o; };
  const rule = t => {
    const r = t.repeat, d = pk(t.date), n = r.n > 1 ? ';INTERVAL=' + r.n : '', dd = d.getDate(), on = !r.nth ? '' : r.dow == null ? ';BYMONTHDAY=' + r.nth : ';BYDAY=' + r.nth + ICS_DAY[r.dow];
    return { day: 'DAILY' + n, wkd: 'WEEKLY;BYDAY=MO,TU,WE,TH,FR', week: 'WEEKLY' + n + ';WKST=SU;BYDAY=' + (r.days && r.days.length ? r.days : [d.getDay()]).map(i => ICS_DAY[i]),
      month: 'MONTHLY' + n + (on || (dd > 28 ? ';BYMONTHDAY=' + (dd === 31 ? -1 : dd) : '')), year: 'YEARLY' + n + (on ? ';BYMONTH=' + (d.getMonth() + 1) + on : dd === 29 && d.getMonth() === 1 ? ';BYMONTH=2;BYMONTHDAY=-1' : '') }[r.f] + (r.until ? ';UNTIL=' + (tz && t.time ? utc(hm(pk(r.until), '23:59').getTime()) : day(r.until, t.time && '23:59')) : '');
  };
  // "Every month on the 30th" is the last day of February here. Other calendars leave February out, so ten years of them are added.
  const feb = (t, k) => t.repeat.f !== 'month' || t.repeat.nth || pk(t.date).getDate() < 29 || t.date.endsWith('31') ? [] : Array.from({ length: 10 }, (_, i) => key(new Date(+k.slice(0, 4) + i, 2, 0)))
    .filter(x => x >= k && x.slice(8) < t.date.slice(8) && occursOn(t, x));
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//To-do Calendar//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:To-do Calendar'], allDay = minOf(store.settings.allDayTime || '09:00'); let n = 0;
  if (tz) { const z = (o < 0 ? '-' : '+') + pad(Math.floor(Math.abs(o) / 60)) + pad(Math.abs(o) % 60); out.push('BEGIN:VTIMEZONE', 'TZID:' + tz, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:' + z, 'TZOFFSETTO:' + z, 'END:STANDARD', 'END:VTIMEZONE'); }
  for (const t of store.tasks) {
    if (t.deleted || !t.date || (!t.repeat && t.done)) continue;
    const holy = !!t.repeat && t.repeat.f === 'holy', k = single(t) ? t.date : nextOcc(t, holy && t.date < todayKey(now) ? todayKey(now) : t.date); if (!k) continue;
    const c = store.cats.find(x => x.id === t.cat), info = [t.notes, ...t.subs.map(s => (s.d ? '☑ ' : '☐ ') + s.t)].filter(Boolean).join('\n'), skip = Object.keys(t.skip || {}).filter(x => x > k).sort();
    out.push('BEGIN:VEVENT', 'UID:' + esc(t.id) + '@todo-calendar', 'DTSTAMP:' + utc(now), when('DTSTART', [k], t), ...(t.time ? [`DURATION:PT${t.est || 30}M`] : []), 'SUMMARY:' + esc(t.title));
    if (holy) { const more = occurrences(t, addDays(k, 1), addDays(k, 730)); out.push('X-TODO-REPEAT:HOLY' + (t.repeat.until ? ' ' + day(t.repeat.until) : '')); if (more.length) out.push(when('RDATE', more, t)); }       // no rule can say it: the days of two years
    else if (!single(t)) { const more = feb(t, k); out.push('RRULE:FREQ=' + rule(t)); if (more.length) out.push(when('RDATE', more, t)); }
    if (!single(t) && skip.length) out.push(when('EXDATE', skip, t));
    if (info) out.push('DESCRIPTION:' + esc(info));
    if (c) out.push('CATEGORIES:' + esc(c.name));
    if (t.prio !== 1) out.push('PRIORITY:' + (t.prio ? 1 : 9));
    for (const r of t.rems) { const m = (t.time ? 0 : allDay) - r; out.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(t.title), `TRIGGER:${m < 0 ? '-' : ''}PT${Math.abs(m)}M`, 'END:VALARM'); }
    out.push('END:VEVENT'); n++;
  }
  return { n, text: [...out, 'END:VCALENDAR', ''].map(fold).join('\r\n') };
}

/* ---------- .ics import ---------- */
function parseICS(text, now = Date.now(), allDay = '09:00') {
  const lines = String(text).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out = [], unesc = s => s.replace(/\\([nN,;\\])/g, (_, c) => /n/i.test(c) ? '\n' : c);
  let ev = null, bell = false;                                      // bell: inside a reminder, which has a description of its own
  const len = v => { const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(v.trim()); return m ? (m[1] === '-' ? -1 : 1) * ((m[2] | 0) * 10080 + (m[3] | 0) * 1440 + (m[4] | 0) * 60 + (m[5] | 0)) : null; };
  const dt = v => {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v.trim());
    if (!m) return null;
    if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: '' };
    const d = m[7] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])) : new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
    return { date: key(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
  };
  const finish = ({ end, bells, count, ...e }) => {                 // the length and the reminders can come before the start
    if (!e.title || !e.date) return;
    if (count) { const x = normTask(Object.assign({}, e, { skip: null })); let k = nextOcc(x, x.date); for (let i = 1; k && i < Math.min(count, 2000); i++) k = nextOcc(x, addDays(k, 1)); if (k) e.repeat.until = k; }   // "10 times"
    if (e.time && end) { const m = typeof end === 'number' ? end : (hm(pk(end.date), end.time || '00:00') - hm(pk(e.date), e.time)) / 60000; if (m > 0 && m <= 1440) e.est = m; }
    if (bells) e.rems = [...new Set(bells.map(m => Math.max(0, (e.time ? 0 : minOf(allDay)) - m)))].sort((a, b) => a - b);
    out.push(e);
  };
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = {}; bell = false; continue; }
    if (line === 'END:VEVENT') { if (ev) finish(ev); ev = null; continue; }
    if (!ev) continue;
    if (line === 'BEGIN:VALARM' || line === 'END:VALARM') { bell = line[0] === 'B'; continue; }
    const i = line.indexOf(':'); if (i < 0) continue;
    const name = line.slice(0, i).split(';')[0].toUpperCase(), val = line.slice(i + 1);
    if (bell) { const m = name === 'TRIGGER' ? len(val) : null; if (m !== null) (ev.bells = ev.bells || []).push(m); continue; }
    if (name === 'DURATION') ev.end = len(val);
    else if (name === 'DTEND') ev.end = dt(val);
    else if (name === 'SUMMARY') ev.title = unesc(val).trim().slice(0, 140);
    else if (name === 'DESCRIPTION') ev.notes = unesc(val).trim().slice(0, 1000);
    else if (name === 'DTSTART') { const d = dt(val); if (d) Object.assign(ev, d); }
    else if (name === 'EXDATE') for (const v of val.split(',')) { const d = dt(v); if (d) (ev.skip = ev.skip || {})[d.date] = 1; }        // days taken out of the series
    else if (name === 'X-TODO-REPEAT') { const [f, u] = val.trim().split(' '), end = u && dt(u); if (f === 'HOLY') ev.repeat = Object.assign({ f: 'holy', n: 1 }, end ? { until: end.date } : {}); }
    else if (name === 'RRULE') {
      const p = Object.fromEntries(val.split(';').map(x => x.split('=')));
      const f = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[p.FREQ];
      if (f) {
        ev.repeat = { f, n: parseInt(p.INTERVAL, 10) || 1 };
        if (f === 'week' && p.BYDAY) ev.repeat.days = p.BYDAY.split(',').map(d => ICS_DAY.indexOf(d.slice(-2))).filter(x => x >= 0);
        const on = f === 'month' || f === 'year' ? /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(p.BYDAY || '') : null, nth = on ? +on[1] || +p.BYSETPOS || 0 : 0;       // "the first Monday", "the last Friday"
        if (nth === -1 || (nth > 0 && nth < 6)) Object.assign(ev.repeat, { nth: nth > 4 ? -1 : nth, dow: ICS_DAY.indexOf(on[2]) });
        else if ((f === 'month' || f === 'year') && !p.BYDAY && +p.BYMONTHDAY === -1) ev.repeat.nth = -1;
        if (f === 'week' && ev.repeat.n === 1 && String((ev.repeat.days || []).slice().sort()) === '1,2,3,4,5') ev.repeat = { f: 'wkd', n: 1 };
        if (p.UNTIL) { const u = dt(p.UNTIL); if (u) ev.repeat.until = u.date; } else ev.count = parseInt(p.COUNT, 10) || 0;
      }
    }
  }
  const old = addDays(todayKey(now), -365);
  return out.filter(e => e.repeat || e.date >= old);
}

/* ---------- sync merge ---------- */
function mergeById(a = [], b = []) {
  const m = new Map();
  for (const x of a) if (x && x.id) m.set(x.id, x);
  for (const x of b) { if (!x || !x.id) continue; const o = m.get(x.id); if (!o || (x.up || 0) > (o.up || 0)) m.set(x.id, x); }
  return [...m.values()];
}
/* store.gone keeps the id of everything deleted for good, and when. Without it the copy on the PC would bring the item back
   at the next sync. An item changed after that time stays: it was restored. Ids are forgotten after about a year. */
function mergeGone(...maps) {
  const out = {};
  for (const m of maps) if (m && typeof m === 'object') for (const [id, at] of Object.entries(m)) if (at > (out[id] || 0)) out[id] = at;
  return out;
}
const isGone = (gone, x) => !!gone[x.id] && gone[x.id] >= (x.up || 0);
function forget(store, ids, now = Date.now()) {
  store.gone = mergeGone(store.gone, Object.fromEntries(ids.map(id => [id, now])));
  const out = new Set(ids);
  store.tasks = store.tasks.filter(t => !out.has(t.id)); store.cats = store.cats.filter(c => !out.has(c.id));
  return store;
}
function merge(local, remote) {
  const gone = mergeGone(local.gone, remote.gone);
  return Object.assign({}, local, {
    tasks: mergeById(local.tasks, (remote.tasks || []).map(normTask)).filter(t => !isGone(gone, t)),
    cats: mergeById(local.cats, remote.cats).filter(c => !isGone(gone, c)),
    focus: mergeById(local.focus, remote.focus), gone
  });
}
/* A backup file joins the store; the newer copy of each item wins. What was deleted for good since then comes back. */
function restore(store, j, now = Date.now()) {
  const gone = mergeGone(store.gone);
  const back = x => { if (!gone[x.id]) return x; delete gone[x.id]; return Object.assign({}, x, { up: now }); };
  const tasks = (j.tasks || []).filter(t => t && t.title).map(back), cats = (Array.isArray(j.cats) ? j.cats : []).filter(c => c && c.id).map(back);
  return merge(Object.assign({}, store, { gone }), { tasks, cats, focus: Array.isArray(j.focus) ? j.focus : [] });
}
/* The settings that go into a backup file. The PIN, the pay and the PC address and key never do. What comes back from a file
   is checked first: a damaged file must not stop the app. */
const TAKE = ('lang khNum h24 weekStart holidays lunar theme accent size rems allDayTime snoozeMin summary evening ongoing badge focusWork focusBreak tips smartGuess ' +
  'work workSched workAhead workRemind workLog workHol workOff workOn workWidget workTravel workBreaks tpl planFrom planTo sort calMode').split(' ');
const isTime = v => v !== '' && validTime(v);
const oneOf = (...ok) => v => ok.includes(v);
const SOUND = { lang: oneOf('en', 'km'), sort: oneOf('my', 'time', 'prio', 'name'), calMode: oneOf('month', 'week', 'day', 'agenda', 'year'), size: v => v >= 80 && v <= 200, allDayTime: isTime, planFrom: isTime, planTo: isTime, summary: validTime, evening: validTime,
  rems: v => v.every(m => m >= 0), workOff: v => v.every(validKey), workOn: v => v.every(validKey), tpl: v => v.every(x => x && x.id && typeof x.title === 'string'),
  workSched: v => v.length === 7 && v.every(d => Array.isArray(d) && d.every(p => Array.isArray(p) && isTime(p[0]) && isTime(p[1]))),
  workLog: v => Object.entries(v).every(([k, d]) => validKey(k) && d && typeof d === 'object') };
function pickSettings(s) {
  const kind = v => v === null ? 'none' : Array.isArray(v) ? 'list' : typeof v, out = {};
  for (const k of TAKE) if (s && kind(s[k]) === kind(DEFAULT_SETTINGS[k]) && (!SOUND[k] || SOUND[k](s[k]))) out[k] = s[k];
  return out;
}
/* The file's settings replace yours; the record of your work hours and your templates are joined, so nothing you have is lost. */
const joinSettings = (mine, file) => Object.assign({}, file, file.workLog && { workLog: Object.assign({}, file.workLog, mine.workLog) },
  file.tpl && { tpl: [...(mine.tpl || []), ...file.tpl.filter(x => !(mine.tpl || []).some(y => y.id === x.id || y.title.toLowerCase() === x.title.toLowerCase()))].slice(0, 20) });
function purge(store, now = Date.now(), days = 30) {
  const cut = now - days * 86400000, old = store.tasks.filter(t => t.deleted && t.deleted <= cut);
  const gone = mergeGone(store.gone, Object.fromEntries(old.map(t => [t.id, Math.max(t.deleted, t.up || 0)])));
  store.gone = Object.fromEntries(Object.entries(gone).filter(([, at]) => now - at < 400 * 86400000));
  store.tasks = store.tasks.filter(t => !old.includes(t));
  return store;
}

/* ---------- stats ---------- */
function completions(tasks) {
  const out = [];
  for (const t of tasks) {
    if (t.deleted || t.kind === 'event') continue;
    if (t.repeat) for (const [k, at] of Object.entries(t.doneOn || {})) out.push({ at: +at || dueAt(t, k), due: dueAt(t, k), t });
    else if (t.done) out.push({ at: t.doneAt || t.up, due: dueAt(t, t.date), t });
  }
  return out;
}
function stats(store, now = Date.now()) {
  const c = completions(store.tasks), today = todayKey(now), ws = store.settings.weekStart | 0;
  const d0 = new Date(now), back = (d0.getDay() - ws + 7) % 7, week0 = addDays(today, -back);
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const a = addDays(week0, -7 * i), b = addDays(a, 6);
    weeks.push({ start: a, n: c.filter(x => { const k = todayKey(x.at); return k >= a && k <= b; }).length });
  }
  const days = new Set(c.map(x => todayKey(x.at)));
  let streak = 0, k = days.has(today) ? today : addDays(today, -1);
  while (days.has(k)) { streak++; k = addDays(k, -1); }
  const dated = c.filter(x => x.due < FAR);                   // a task with no date cannot be early or late
  const onTime = dated.length ? Math.round(100 * dated.filter(x => x.at <= x.due).length / dated.length) : 0;
  const byCat = {};
  for (const x of c) byCat[x.t.cat || ''] = (byCat[x.t.cat || ''] || 0) + 1;
  const focusWeek = (store.focus || []).filter(f => todayKey(f.start) >= week0).reduce((s, f) => s + (f.min || 0), 0);
  return { total: c.length, thisWeek: weeks[weeks.length - 1].n, weeks, streak, onTime, byCat, focusWeek };
}

/* ---------- smart helpers (offline, instant: no AI needed) ---------- */
const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'about', 'this', 'that', 'some', 'have', 'get', 'go', 'to', 'do', 'my', 'a', 'an', 'at', 'on', 'in', 'of']);
// Khmer vowel signs are marks (\p{M}): keep them inside words.
const words = s => String(s || '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w.length >= 3 && !STOP.has(w));

/* Category the user usually gives tasks with these words, or ''. Learns from the last 600 tasks. */
function guessCat(tasks, title, cats = []) {
  const ws = new Set(words(title)); if (!ws.size) return '';
  const valid = new Set(cats.map(c => c.id)), seen = {}, total = {};
  for (const t of tasks.slice(-600)) {
    if (t.deleted || !t.cat || (valid.size && !valid.has(t.cat))) continue;
    for (const w of new Set(words(t.title))) {
      if (!ws.has(w)) continue;
      total[w] = (total[w] || 0) + 1;
      (seen[w] = seen[w] || {})[t.cat] = (seen[w][t.cat] || 0) + 1;
    }
  }
  const score = {};
  for (const w of Object.keys(total)) {
    if (total[w] < 2) continue;                                   // one old task is not a habit yet
    for (const [c, n] of Object.entries(seen[w])) if (n / total[w] >= 0.6) score[c] = (score[c] || 0) + n / total[w] * Math.min(total[w], 5);
  }
  let best = '', top = 0;
  for (const [c, v] of Object.entries(score)) if (v > top) { best = c; top = v; }
  return top >= 1.2 ? best : '';
}

const HIGH = /\b(urgent|asap|important|critical|deadline|exam|interview|emergency)\b|បន្ទាន់|សំខាន់|ប្រឡង/i;
const LOW = /\b(maybe|someday|sometime|optional|if\s+time)\b|ប្រហែល/i;
/* 2 = high, 0 = low, null = no hint. */
const guessPrio = title => HIGH.test(title) ? 2 : LOW.test(title) ? 0 : null;

/* Other open timed items on day k that meet task t: the one that starts first still runs (its time needed, or `win` minutes) when the other starts. */
const minOf = time => +time.slice(0, 2) * 60 + +time.slice(3, 5);
function clashes(tasks, t, k, win = 30) {
  if (!t.time) return [];
  const out = [];
  for (const x of tasks) {
    if (x.deleted || x.id === t.id || !x.time || isDone(x, k) || !occursOn(x, k)) continue;
    const d = minOf(x.time) - minOf(t.time), first = d > 0 ? t : x;
    if (Math.abs(d) < (first.est || win)) out.push(x);
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}

/* ---------- events of the phone's own calendars: only shown, never stored ---------- */
/* raw: [{ id, s, e, a: all day, f: takes no time, t, p: place, c: colour }] as PhoneCal.java gives them. All-day times are midnights in UTC.
   Returns { day: [events] } for the days from..to: all-day events first, then by time. An event of several days is on each of them. */
function phoneDays(raw, from, to) {
  const out = {}, utc = ms => new Date(ms).toISOString().slice(0, 10);
  for (const r of Array.isArray(raw) ? raw : []) {
    if (!r || !(r.s > 0) || !(r.e >= r.s)) continue;
    const day = r.a ? utc : ms => todayKey(ms), a = day(r.s), b = day(Math.max(r.s, r.e - 1));
    for (let k = a < from ? from : a; k <= b && k <= to; k = addDays(k, 1)) (out[k] || (out[k] = [])).push(r);
  }
  for (const k of Object.keys(out)) out[k].sort((x, y) => (y.a ? 1 : 0) - (x.a ? 1 : 0) || x.s - y.s || x.e - y.e);
  return out;
}
/* The first of those events that runs while task t does on day k. */
function phoneClash(events, t, k, win = 30) {
  if (!t.time) return null;
  const s = hm(pk(k), t.time).getTime(), e = s + (t.est || win) * 60000;
  return events.find(x => x.s < e && Math.max(x.e, x.s + 60000) > s) || null;
}

/* How many times in a row a repeating task was done, counting back from today
   (today only counts once it is done, so the streak is not "lost" in the morning). */
function habitStreak(t, today, max = 400) {
  if (single(t) || t.kind === 'event') return 0;
  const from = addDays(today, -max), ks = occurrences(t, from < t.date ? t.date : from, today);
  let n = 0;
  for (let i = ks.length - 1; i >= 0; i--) {
    if (isDone(t, ks[i])) n++;
    else if (ks[i] === today) continue;
    else break;
  }
  return n;
}

/* Open, movable (one-off, not pinned, no fixed time) tasks on day k, least important first. */
function movable(tasks, k) {
  return tasks.filter(t => !t.deleted && !t.repeat && !t.pin && t.kind !== 'event' && !t.time && !t.done && t.date === k)
    .sort((a, b) => a.prio - b.prio || (a.up || 0) - (b.up || 0));
}
const load = (tasks, k) => instances(tasks, k, k).filter(i => !i.done && i.t.kind !== 'event').length;

/* Move low-priority tasks off a busy day to the lightest of the next 6 days. Returns [[task, newDate]]. */
function spreadDay(tasks, k, max = 5) {
  const moves = [], extra = {}, n = load(tasks, k);
  if (n <= max) return moves;
  const days = [1, 2, 3, 4, 5, 6].map(i => addDays(k, i));
  for (const t of movable(tasks, k).filter(t => t.prio < 2)) {
    if (n - moves.length <= max) break;
    const to = days.map(d => [d, load(tasks, d) + (extra[d] || 0)]).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))[0];
    if (to[1] >= max) break;
    extra[to[0]] = (extra[to[0]] || 0) + 1; moves.push([t, to[0]]);
  }
  return moves;
}

/* Hours of the day the user most often finishes tasks: [start, end) of the best 3-hour window, or null. */
function bestHours(tasks, min = 15) {
  const c = completions(tasks).filter(x => x.at); if (c.length < min) return null;
  const h = new Array(24).fill(0);
  for (const x of c) h[new Date(x.at).getHours()]++;
  let best = 0, top = -1;
  for (let i = 0; i < 24; i++) { const v = h[i] + h[(i + 1) % 24] + h[(i + 2) % 24]; if (v > top) { top = v; best = i; } }
  return top / c.length >= 0.3 ? [best, (best + 3) % 24] : null;
}

/* Tips for today's view. Each: { type, ... } — the page turns them into text and buttons. */
function insights(store, now = Date.now(), busyMax = 5) {
  const tasks = store.tasks, today = todayKey(now), tm = addDays(today, 1), out = [];
  const loose = planTasks(tasks, today, now).length;
  if (loose > 1) out.push({ type: 'plan', n: loose });
  const tmLoad = load(tasks, tm), spread = spreadDay(tasks, tm, busyMax);
  if (tmLoad > busyMax && spread.length) out.push({ type: 'busy', n: tmLoad, move: spread.length });
  let habit = null;
  for (const t of tasks) {
    if (t.deleted || !t.repeat || !occursOn(t, today) || isDone(t, today)) continue;
    const s = habitStreak(t, today);
    if (s >= 3 && (!habit || s > habit.n)) habit = { type: 'habit', n: s, id: t.id, title: t.title };
  }
  if (habit) out.push(habit);
  const bh = bestHours(tasks);
  if (bh) out.push({ type: 'best', from: bh[0], to: bh[1] });
  return out;
}

/* ---------- lists: own order, date groups ---------- */
/* Own order: smaller comes first. A task that was never moved sorts by when it was made, newest on top. */
const ordOf = t => t.ord == null ? -(t.created || 0) : t.ord;
const byOrder = (a, b) => ordOf(a) - ordOf(b) || String(a.id).localeCompare(String(b.id));
/* Put these tasks in this order. They share out the places they already had, so tasks that are hidden by a
   filter keep theirs. Returns how many changed. */
function reorder(tasks, now = Date.now()) {
  const v = tasks.map(ordOf).sort((a, b) => a - b);
  for (let i = 1; i < v.length; i++) if (v[i] <= v[i - 1]) v[i] = v[i - 1] + 0.01;
  let n = 0;
  tasks.forEach((t, i) => { if (ordOf(t) !== v[i]) { t.ord = v[i]; t.up = now; n++; } });
  return n;
}
/* Which heading an open item goes under. */
function groupOf(i, now = Date.now()) {
  if (!i.k) return 'none';
  const today = todayKey(now);
  if (i.k < today || isLate(i, now)) return i.t.kind === 'event' && i.k >= today ? 'today' : 'late';
  if (i.k === today) return 'today';
  if (i.k === addDays(today, 1)) return 'tomorrow';
  return i.k <= addDays(today, 7) ? 'week' : 'later';
}
/* The occurrence to show for a task in a list: a repeating task moves on once today's is done. */
function showOcc(t, now = Date.now()) {
  if (single(t)) return t.date;
  const today = todayKey(now), k = nextOcc(t, today);
  if (!k) return t.date;
  return isDone(t, k) ? nextOcc(t, addDays(k, 1)) || k : k;
}

/* ---------- time needed and "what now?" ---------- */
/* Minutes of work still planned on day k (for today, overdue tasks count too). */
function planLoad(tasks, k, now = Date.now()) {
  const seen = new Set(), items = instances(tasks, k, k).concat(k === todayKey(now) ? lateList(tasks, now) : []);
  let min = 0, n = 0;
  for (const i of items) {
    if (i.done || i.t.kind === 'event' || seen.has(i.key)) continue;
    seen.add(i.key); n++; min += i.t.est || 0;
  }
  return { min, n };
}
/* Free time from now to the next fixed thing: a work time (start, break, leave) or a task with a time.
   null when nothing comes in the next 6 hours. */
function freeTime(store, now = Date.now(), phone = []) {
  const c = workMarks(store.settings, now, 1).map(m => ({ at: m.at, kind: m.kind }));
  for (const i of upcoming(store.tasks, now, 1)) if (i.t.time) c.push({ at: i.due, kind: 'task', title: i.t.title, id: i.t.id });
  for (const e of phone) c.push({ at: e.s, kind: 'phone', title: e.t });
  c.sort((a, b) => a.at - b.at);
  const x = c.find(e => e.at - now >= 60000);
  if (!x || x.at - now > 6 * 3600000) return null;
  return Object.assign({ min: Math.floor((x.at - now) / 60000) }, x);
}
/* Open tasks worth doing right now, best first, each with the reasons for its place. */
function whatNow(store, now = Date.now(), wholeDay = false, phone = []) {       // wholeDay: rank for a day plan, whatever fits right now
  const today = todayKey(now), soon = addDays(today, 7), free = wholeDay ? null : freeTime(store, now, phone), out = [];
  for (const t of store.tasks) {
    if (t.deleted || t.kind === 'event' || (!t.repeat && t.done)) continue;
    let k = t.date;
    if (!single(t)) { if (!occursOn(t, today) || isDone(t, today)) continue; k = today; }
    if (k > soon) continue;
    const i = inst(t, k), why = [];
    let s = 0;
    if (isLate(i, now)) { s += 40; why.push('late'); }
    else if (k === today) {
      const m = (i.due - now) / 60000;
      if (t.time && m <= 60) { s += 50; why.push('soon'); }
      else if (t.time) s -= 10;                               // it has its own time later today
      else { s += 22; why.push('today'); }
    } else if (!k) s += 4;
    else s += 3 - dayDiff(today, k) * 0.3;
    if (t.prio === 2) { s += 30; why.push('high'); } else if (t.prio === 0) s -= 12;
    if (t.star) { s += 20; why.push('star'); }
    if (t.est && free && free.id !== t.id) {
      if (t.est <= free.min) { s += 12; why.push('fits'); } else { s -= 45; why.push('long'); }
    } else if (t.est && t.est <= 15) { s += 5; why.push('quick'); }
    out.push({ i, s, why });
  }
  out.sort((a, b) => b.s - a.s || a.i.due - b.i.due || byOrder(a.i.t, b.i.t));
  return { free, list: out };
}

/* ---------- plan my day ---------- */
const PLAN_MIN = 30, PLAN_GAP = 5;             // minutes for a task with no "time needed", and between two tasks
/* Tasks that can be given a time on day k: its open tasks with no time and, for today, overdue ones. */
function planTasks(tasks, k, now = Date.now()) {
  const today = todayKey(now);
  return tasks.filter(t => !t.deleted && t.kind !== 'event' && single(t) && t.date && !isDone(t, t.date) &&
    (t.date === k ? !t.time : k === today && t.date < today));
}
const isWorkList = (cats, id) => id === 'work' || /^(work|job|office|ការងារ)$/i.test(((cats || []).find(c => c.id === id) || {}).name || '');
/* Fits those tasks into the free time of day k, most important first, each at the earliest place it fits.
   Tasks of the Work list go inside work hours and all others outside them, on days with work hours left.
   Returns { items: [{ t, at, time, min }], left: [tasks that did not fit] }. Nothing is changed. */
function planDay(store, k, now = Date.now(), phone = []) {
  const s = store.settings, M = 60000, today = todayKey(now);
  let from = hm(pk(k), validTime(s.planFrom) && s.planFrom || '07:00').getTime(), to = hm(pk(k), validTime(s.planTo) && s.planTo || '21:30').getTime();
  if (k === today) from = Math.max(from, now);
  from = Math.ceil(from / (5 * M)) * 5 * M;
  const rank = new Map(whatNow(store, now, true).list.map((x, i) => [x.i.t.id, i]));
  const todo = planTasks(store.tasks, k, now).sort((a, b) => (rank.get(a.id) ?? 1e6) - (rank.get(b.id) ?? 1e6) || b.prio - a.prio || byOrder(a, b));
  const work = s.work ? workPeriods(s, k).map(p => [p.rs, p.re]).filter(p => p[1] > from) : [];
  const busy = instances(store.tasks, k, k).filter(i => i.t.time && !i.done && i.t.kind !== 'event').map(i => [i.due, i.due + (i.t.est || PLAN_MIN) * M]);
  for (const e of phone) busy.push([e.s, e.e]);
  if (work.length && travelMs(s)) busy.push([work[0][0] - travelMs(s), work[0][0]]);
  const items = [], left = [];
  for (const t of todo) {
    const len = (t.est || PLAN_MIN) * M, inWork = work.length && isWorkList(store.cats, t.cat);
    const taken = busy.concat(items.map(x => [x.at, x.at + x.min * M]), inWork ? [] : work).sort((a, b) => a[0] - b[0]);
    let got = 0;
    for (const [a, b] of inWork ? work : [[from, to]]) {
      let at = Math.max(a, from);
      for (const [x, y] of taken) if (x < at + len + PLAN_GAP * M && y + PLAN_GAP * M > at) at = Math.max(at, y + (y === a ? 0 : PLAN_GAP * M));
      if (at + len <= b) { got = at; break; }
    }
    if (!got) { left.push(t); continue; }
    const d = new Date(got); items.push({ t, at: got, time: pad(d.getHours()) + ':' + pad(d.getMinutes()), min: len / M });
  }
  return { items: items.sort((a, b) => a.at - b.at), left };
}
/* Side-by-side places for blocks that overlap. blocks: [{ s, e }] sorted by s; adds lane and of (lanes in its group). */
function lanes(blocks) {
  let group = [], end = -Infinity, ends = [];
  const close = () => { for (const b of group) b.of = ends.length; group = []; ends = []; };
  for (const b of blocks) {
    if (b.s >= end) close();
    let l = ends.findIndex(e => e <= b.s); if (l < 0) l = ends.length;
    ends[l] = b.e; b.lane = l; group.push(b); end = Math.max(end, b.e);
    if (group.length === 1) end = b.e;
  }
  close();
  return blocks;
}
/* Web links, e-mail addresses and phone numbers in a text, to open with one tap. */
function links(text) {
  const out = [], seen = new Set(); let s = String(text || '');
  const add = (type, show, url) => { if (!seen.has(url)) { seen.add(url); out.push({ type, show, url }); } };
  s = s.replace(/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi, m => { const u = m.replace(/[.,;:!?)\]]+$/, ''); add('web', u.replace(/^https?:\/\/(www\.)?|^www\./i, '').replace(/\/$/, ''), /^www/i.test(u) ? 'https://' + u : u); return ' '; });
  s = s.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, m => { add('mail', m, 'mailto:' + m); return ' '; });
  s.replace(/(^|[^\d+])((?:\+\d|0)[\d \-]{7,15}\d)(?!\d)/g, (m, a, n) => { const d = n.replace(/[^\d+]/g, ''); if (d.length >= 9 && d.length <= 14) add('tel', n.trim(), 'tel:' + d); return m; });
  return out.slice(0, 6);
}

/* ---------- import: Tasks.json from a Google Takeout export ---------- */
/* Returns [{ name, tasks }]. Sub-tasks become steps. Ids are stable, so importing twice adds nothing twice. */
function parseGTasks(text) {
  let j; try { j = typeof text === 'string' ? JSON.parse(text.replace(/^\ufeff/, '')) : text; } catch (e) { return []; }
  const lists = j && Array.isArray(j.items) ? j.items : [];
  if (!lists.some(l => l && Array.isArray(l.items))) return [];
  const when = x => {
    const cur = Array.isArray(x.scheduled_time) ? x.scheduled_time.find(s => s && s.current) || x.scheduled_time[0] : null;
    const v = String((cur && cur.start) || x.due || ''), d = v.slice(0, 10);
    if (!validKey(d)) return { date: '', time: '' };
    if (/^.{10}(T00:00(:00(\.0+)?)?(Z|\+00:00)?)?$/.test(v)) return { date: d, time: '' };
    const D = new Date(v); if (isNaN(D)) return { date: d, time: '' };
    return { date: key(D), time: pad(D.getHours()) + ':' + pad(D.getMinutes()) };
  };
  const ms = v => { const n = Date.parse(v || ''); return isNaN(n) ? 0 : n; };
  return lists.filter(l => l && Array.isArray(l.items)).map(l => {
    const items = l.items.filter(x => x && x.id && !x.deleted && String(x.title || '').trim()), ids = new Set(items.map(x => x.id)), top = new Map();
    for (const x of items) {
      if (x.parent && ids.has(x.parent)) continue;
      const w = when(x), done = x.status === 'completed', at = ms(x.completed) || ms(x.updated);
      top.set(x.id, normTask({ id: 'gt-' + x.id, title: String(x.title).trim().slice(0, 140), notes: String(x.notes || '').trim().slice(0, 1000),
        date: w.date, time: w.time, rems: w.date ? [0] : [], star: !!x.starred, done, doneAt: done ? at || 1 : 0,
        created: ms(x.created) || ms(x.updated) || Date.now(), up: Date.now() }));
    }
    const root = x => { for (let i = 0; i < 9 && x && !top.has(x.id); i++) x = items.find(y => y.id === x.parent); return x && top.get(x.id); };
    for (const x of items) {
      if (top.has(x.id)) continue;
      const p = root(x); if (p) p.subs.push({ t: String(x.title).trim().slice(0, 140), d: x.status === 'completed' });
    }
    return { name: String(l.title || '').trim().slice(0, 30), tasks: [...top.values()] };
  }).filter(l => l.tasks.length);
}

/* ---------- csv ---------- */
function csv(store, label) {
  const q = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  const rows = [['Title', 'Type', 'Date', 'Time', 'Repeat', 'Priority', 'List', 'Done', 'Notes', 'Starred', 'Minutes needed']];
  for (const t of store.tasks) {
    if (t.deleted) continue;
    const cat = (store.cats.find(c => c.id === t.cat) || {}).name || '';
    rows.push([t.title, t.kind, t.date, t.time || (t.date ? 'All day' : ''), t.repeat ? label.repeat(t.repeat) : '', ['Low', 'Normal', 'High'][t.prio] || 'Normal', cat,
      t.repeat ? Object.keys(t.doneOn || {}).length + ' times' : (t.done ? 'Yes' : 'No'), t.notes || '', t.star ? 'Yes' : '', t.est || '']);
  }
  return '\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n');
}

/* ---------- pay ---------- */
/* An estimate from the work hours. Per day: the longest day of the week is a full day, a shorter one earns its share.
   Per month: the salary is spread over that month's planned hours, so days off and holidays do not lower it. */
const payOn = s => !!(s.work && ['hour', 'day', 'month'].includes(s.payType) && s.payRate > 0);
const plannedMs = (s, from, to) => { let n = 0; for (let k = from; k <= to; k = addDays(k, 1)) for (const p of workPeriods(s, k)) n += p.len; return n; };
const monthEnd = k => { const d = pk(k); return k.slice(0, 8) + pad(dim(d.getFullYear(), d.getMonth())); };
function earned(s, from, to, now = Date.now()) {
  if (!payOn(s)) return 0;
  const mins = p => { const [a, b] = p.map(v => +v.slice(0, 2) * 60 + +v.slice(3, 5)); return b > a ? b - a : b - a + 1440; };
  const full = Math.max(0, ...schedOf(s).map(d => (d || []).filter(p => p && p[0] && p[1]).reduce((n, p) => n + mins(p), 0))) * 60000, per = {};
  let sum = 0;
  for (const d of workReport(s, from, to, now).list) {
    if (!d.worked) continue;
    const m = d.k.slice(0, 7), base = s.payType === 'hour' ? 3600000 : s.payType === 'day' ? full : per[m] ?? (per[m] = plannedMs(s, m + '-01', monthEnd(d.k)));
    if (base) sum += d.worked / base * s.payRate;
  }
  return sum;
}
function nextPayday(day, today) {
  day |= 0; if (day < 1 || day > 31) return '';
  const on = k => { const e = monthEnd(k); return k.slice(0, 8) + pad(Math.min(day, +e.slice(8))); };
  return on(today) >= today ? on(today) : on(addDays(monthEnd(today), 1));
}

/* ---------- habits ---------- */
/* Every repeating task: its last days, streaks and how often it was done in the last 30 days (today counts once done). */
function habitStats(t, today, weekStart = 0, weeks = 12) {
  if (!t || t.deleted || !t.date || single(t) || t.kind === 'event' || t.date > today) return null;
  const far = addDays(today, -400), ks = occurrences(t, t.date > far ? t.date : far, today), due = new Set(ks);
  let best = 0, run = 0, a = 0, b = 0;
  for (const k of ks) {
    const d = isDone(t, k); if (d) best = Math.max(best, ++run); else if (k !== today) run = 0;
    if (dayDiff(k, today) < 30 && (d || k !== today)) { b++; if (d) a++; }
  }
  const cell = k => ({ k, s: k > today ? 'later' : !due.has(k) ? 'none' : isDone(t, k) ? 'done' : k === today ? 'open' : 'miss' });
  const from = addDays(today, -((pk(today).getDay() - weekStart + 7) % 7) - 7 * (weeks - 1));
  return { id: t.id, title: t.title, streak: habitStreak(t, today), best, done: a, due: b,
    week: [6, 5, 4, 3, 2, 1, 0].map(i => cell(addDays(today, -i))), grid: Array.from({ length: weeks * 7 }, (_, i) => cell(addDays(from, i))) };
}
const habits = (store, today) => store.tasks.map(t => habitStats(t, today, store.settings.weekStart | 0)).filter(Boolean).sort((a, b) => b.streak - a.streak || b.done - a.done);

/* ---------- a pasted list ---------- */
const BULLET = /^[\s>]*(?:(?:[-*+–—](?=\s)|[•·●▪◦‣☐☑☒✓✔✅▢□]\uFE0F?|\[[ xX]?\]|[\d០-៩]{1,3}[.)](?=\s))\s*)+/u;
function parseLines(text) {
  const raw = String(text || '').split(/\r\n|\r|\n/).filter(l => l.trim()).slice(0, 200);
  const items = raw.map(l => ({ b: BULLET.test(l), t: l.replace(BULLET, '').trim() })).filter(x => x.t);
  let head = '';
  if (items.length > 1 && !items[0].b && (/[:៖]$/.test(items[0].t) || items.slice(1).every(x => x.b))) head = items.shift().t.replace(/\s*[:៖]$/, '');
  return { head, items: items.map(x => x.t), bullets: items.filter(x => x.b).length };
}

/* ---------- going back to a daily backup ---------- */
/* The tasks become what they were. Tasks made since then go to the trash, not away. "up" is now, so a sync keeps this. */
function goBack(store, old, now = Date.now()) {
  const tasks = (old.tasks || []).filter(t => t && t.title).map(t => Object.assign(normTask(t), { up: now })), have = new Set(tasks.map(t => t.id));
  const cats = (old.cats || []).map(c => Object.assign({}, c, { up: now })), cids = new Set(cats.map(c => c.id));
  for (const t of store.tasks) if (!have.has(t.id)) tasks.push(Object.assign({}, t, t.deleted ? {} : { deleted: now, up: now }));
  return { tasks, cats: [...cats, ...store.cats.filter(c => !cids.has(c.id))], focus: mergeById(store.focus, old.focus) };
}

const api = { pad, key, pk, addDays, dayDiff, dim, hm, todayKey, uid, validKey, validTime,
  DEFAULT_SETTINGS, DEFAULT_CATS, normTask, migrate, occursOn, occurrences, nextOcc, isDone, dueAt, remBase,
  instances, isLate, startAt, yearsOn, countsUp, elapsed, span, upcoming, lateList, reminders, reminded, parseQuick, parseICS, khDigits, mergeById, merge, purge,
  completions, stats, csv, words, guessCat, guessPrio, clashes, habitStreak, spreadDay, bestHours, insights, isWorkDay, schedOf, DEF_SCHED, workPeriods, workState, workWeek, pruneWorkLog, migrateWork, offDay, pruneDays, workMarks, workReport, travelMs,
  FAR, ordOf, byOrder, reorder, groupOf, showOcc, planLoad, freeTime, whatNow, parseGTasks,
  single, nextAfter, forget, restore, toICS, pickSettings, joinSettings, planTasks, planDay, PLAN_MIN, lanes, links,
  payOn, earned, nextPayday, habitStats, habits, parseLines, goBack, phoneDays, phoneClash, monthEnd };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TL = api;
})(typeof window !== 'undefined' ? window : globalThis);
