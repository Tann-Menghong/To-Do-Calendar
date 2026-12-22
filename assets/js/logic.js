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
  lang: 'en', khNum: false, weekStart: 0, holidays: true,
  theme: 'system', accent: 'vermilion', size: 100,
  rems: [0], allDayTime: '09:00', snoozeMin: 10, summary: '', ongoing: false, badge: false,
  aiEngine: 'auto', pcUrl: '', pcKey: '', pcModel: 'qwen3.5:4b',
  autoSync: true, lastSync: 0,
  lock: false, pinHash: '', bio: true,
  focusWork: 25, focusBreak: 5,
  updateCheck: true, autoInstall: true, lastUpdateCheck: 0,
  onboarded: false, sort: 'time', calMode: 'month'
};
const DEFAULT_CATS = [
  { id: 'work', name: 'Work', km: 'ការងារ', color: '#2f6fde' },
  { id: 'home', name: 'Home', km: 'ផ្ទះ', color: '#d68a00' },
  { id: 'school', name: 'School', km: 'សាលា', color: '#8b4fd6' },
  { id: 'personal', name: 'Personal', km: 'ផ្ទាល់ខ្លួន', color: '#d63a8a' }
];

function normTask(t) {
  const n = Object.assign({
    id: uid(), title: '', kind: 'task', date: todayKey(), time: '', rems: [0], nag: 0, alarm: false,
    prio: 1, cat: '', notes: '', subs: [], repeat: null, done: false, doneAt: 0, doneOn: {},
    snooze: {}, pin: false, created: Date.now(), up: Date.now(), deleted: 0, focusMin: 0
  }, t);
  if (!Array.isArray(n.rems)) n.rems = [];
  if ('rem' in n) { const r = Number(n.rem); n.rems = r < 0 ? [] : [r]; delete n.rem; }
  if (!validTime(n.time)) n.time = '';
  if (!validKey(n.date)) n.date = todayKey();
  if (!n.doneOn || typeof n.doneOn !== 'object') n.doneOn = {};
  if (!n.snooze || typeof n.snooze !== 'object') n.snooze = {};
  if (!Array.isArray(n.subs)) n.subs = [];
  if (n.done && !n.doneAt) n.doneAt = n.up || Date.now();
  return n;
}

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
    settings: Object.assign({}, DEFAULT_SETTINGS, s.settings || {})
  };
}

/* ---------- repeats ---------- */
function occursOn(t, k) {
  if (!t.date || k < t.date) return false;
  const r = t.repeat;
  if (!r) return k === t.date;
  if (r.until && k > r.until) return false;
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
      return d.getDate() === Math.min(s.getDate(), dim(d.getFullYear(), d.getMonth()));
    }
    case 'year': {
      if ((d.getFullYear() - s.getFullYear()) % n || d.getMonth() !== s.getMonth()) return false;
      return d.getDate() === Math.min(s.getDate(), dim(d.getFullYear(), d.getMonth()));
    }
  }
  return false;
}
function occurrences(t, from, to) {
  if (!t.repeat) return t.date >= from && t.date <= to ? [t.date] : [];
  const out = [];
  let k = t.date > from ? t.date : from;
  const end = t.repeat.until && t.repeat.until < to ? t.repeat.until : to;
  for (let i = 0; k <= end && i < 1500; i++, k = addDays(k, 1)) if (occursOn(t, k)) out.push(k);
  return out;
}
function nextOcc(t, from, limit = 800) {
  if (!t.repeat) return t.date >= from ? t.date : null;
  let k = t.date > from ? t.date : from;
  for (let i = 0; i < limit; i++, k = addDays(k, 1)) {
    if (t.repeat.until && k > t.repeat.until) return null;
    if (occursOn(t, k)) return k;
  }
  return null;
}

const isDone = (t, k) => t.repeat ? !!(t.doneOn && t.doneOn[k]) : !!t.done;
const dueAt = (t, k) => (t.time ? hm(pk(k), t.time) : hm(pk(k), '23:59')).getTime() + (t.time ? 0 : 59000);
const remBase = (t, k, allDay = '09:00') => hm(pk(k), t.time || allDay).getTime();

function inst(t, k) { return { t, k, due: dueAt(t, k), done: isDone(t, k), key: t.id + '@' + k }; }
function instances(tasks, from, to) {
  const out = [];
  for (const t of tasks) if (!t.deleted) for (const k of occurrences(t, from, to)) out.push(inst(t, k));
  return out;
}
function isLate(i, now) {
  return !i.done && i.t.kind !== 'event' && i.due < now && (!i.t.repeat || i.k === todayKey(now));
}
/* Upcoming open items: every one-off task in the future, the next few of each repeat. */
function upcoming(tasks, now, perRepeat = 3) {
  const today = todayKey(now), out = [];
  for (const t of tasks) {
    if (t.deleted) continue;
    if (!t.repeat) { const i = inst(t, t.date); if (!i.done && i.due >= now) out.push(i); continue; }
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
    if (!t.repeat) { const i = inst(t, t.date); if (isLate(i, now)) out.push(i); }
    else if (occursOn(t, today)) { const i = inst(t, today); if (isLate(i, now)) out.push(i); }
  }
  return out.sort((a, b) => a.due - b.due);
}

/* ---------- reminders handed to Android ---------- */
function reminders(store, now, text, summary) {
  const s = store.settings, out = [], today = todayKey(now), horizon = addDays(today, 21);
  for (const t of store.tasks) {
    if (t.deleted) continue;
    const ks = t.repeat ? occurrences(t, addDays(today, -1), horizon) : [t.date];
    const rems = [...new Set((t.rems || []).map(Number))].filter(r => r >= 0).sort((a, b) => b - a);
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
  return out.sort((a, b) => a.at - b.at);
}

/* ---------- quick add ---------- */
const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const MON_IDX = m => ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m.slice(0, 3));
const DAYS = 'sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?';
const DOW_IDX = d => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(d.slice(0, 3));
const KM_DAYS = [['អាទិត្យ', 0], ['ច័ន្ទ', 1], ['អង្គារ', 2], ['ពុធ', 3], ['ព្រហស្បតិ៍', 4], ['សុក្រ', 5], ['សៅរ៍', 6]];
const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const khDigits = s => s.replace(/[\u17E0-\u17E9]/g, c => String(c.charCodeAt(0) - 0x17E0));

function parseQuick(input, now = Date.now(), cats = []) {
  let src = khDigits(String(input || '')), low = src.toLowerCase();
  if (low.length !== src.length) low = src;               // keep offsets aligned
  const nowD = new Date(now), today = key(nowD);
  const r = { title: '', date: null, time: '', repeat: null, prio: null, cat: null, catName: null, hits: [] };
  let dayDefault = '';
  const cut = m => {
    const a = m.index, b = a + m[0].length;
    src = src.slice(0, a) + ' '.repeat(b - a) + src.slice(b);
    low = low.slice(0, a) + ' '.repeat(b - a) + low.slice(b);
    r.hits.push(m[0].trim());
  };
  const take = (re, fn) => { const m = re.exec(low); if (m && fn(m) !== false) { cut(m); return true; } return false; };
  const setDate = k => { if (!r.date) r.date = k; };
  const ymd = (y, m, d) => (m >= 0 && m < 12 && d >= 1 && d <= dim(y, m)) ? key(new Date(y, m, d)) : null;
  const future = (m, d, y) => {
    if (y) return ymd(y < 100 ? 2000 + y : y, m, d);
    let k = ymd(nowD.getFullYear(), m, d);
    if (k && k < today) k = ymd(nowD.getFullYear() + 1, m, d);
    return k;
  };
  const nextDow = (w, strict) => { let diff = (w - nowD.getDay() + 7) % 7; if (strict && diff === 0) diff = 7; return addDays(today, diff); };

  // tags and priority
  take(/(^|\s)!(?:high|urgent|!|1)(?=\s|$)/, () => { r.prio = 2; });
  take(/(^|\s)!(?:low|3)(?=\s|$)/, () => { r.prio = 0; });
  take(/(^|\s)!(?:normal|2)(?=\s|$)/, () => { r.prio = 1; });
  take(/(^|\s)#([^\s#]+)/, m => {
    const name = m[2].toLowerCase();
    const c = cats.find(c => (c.name || '').toLowerCase() === name || c.km === m[2])
      || cats.find(c => (c.name || '').toLowerCase().startsWith(name));
    if (c) r.cat = c.id; else r.catName = src.substr(m.index + m[1].length + 1, m[2].length);
  });

  // repeats
  take(/\bevery\s+(other\s+)?(\d+\s+)?(day|week|month|year)s?\b/, m => {
    r.repeat = { f: m[3], n: m[1] ? 2 : (parseInt(m[2], 10) || 1) };
  }) ||
  take(new RegExp(`\\bevery\\s+((?:(?:${DAYS})(?:day)?(?:\\s*(?:,|and|&)\\s*|\\s+|$))+)`), m => {
    const days = [...new Set((m[1].match(new RegExp(DAYS, 'g')) || []).map(DOW_IDX))].sort();
    r.repeat = { f: 'week', n: 1, days };
  }) ||
  take(/\b(?:every\s+weekday|weekdays)\b/, () => { r.repeat = { f: 'wkd', n: 1 }; }) ||
  take(/\b(daily|weekly|monthly|yearly|annually)\b/, m => {
    r.repeat = { f: { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year', annually: 'year' }[m[1]], n: 1 };
  }) ||
  take(/រាល់(ថ្ងៃ|សប្តាហ៍|សប្ដាហ៍|ខែ|ឆ្នាំ)/, m => {
    r.repeat = { f: { 'ថ្ងៃ': 'day', 'សប្តាហ៍': 'week', 'សប្ដាហ៍': 'week', 'ខែ': 'month', 'ឆ្នាំ': 'year' }[m[1]], n: 1 };
  });

  // relative amounts: "in 2 hours", "in 3 days"
  take(/\bin\s+(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten)\s+(min(?:ute)?s?|hours?|hrs?|h|days?|weeks?|months?)\b/, m => {
    const n = NUMW[m[1]] || parseInt(m[1], 10), u = m[2];
    if (/^(min|h)/.test(u)) {
      const d = new Date(now + n * (u[0] === 'm' ? 60000 : 3600000));
      setDate(key(d)); r.time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } else if (u[0] === 'd') setDate(addDays(today, n));
    else if (u[0] === 'w') setDate(addDays(today, 7 * n));
    else { const d = new Date(nowD); d.setMonth(d.getMonth() + n); setDate(key(d)); }
  });

  // explicit dates
  take(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, m => { const k = ymd(+m[1], m[2] - 1, +m[3]); if (!k) return false; setDate(k); });
  take(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, m => { const k = future(m[2] - 1, +m[1], m[3] && +m[3]); if (!k) return false; setDate(k); });
  take(new RegExp(`\\b(${MONTHS})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`), m => {
    const k = future(MON_IDX(m[1]), +m[2], m[3] && +m[3]); if (!k) return false; setDate(k);
  });
  take(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTHS})\\b(?:,?\\s+(\\d{4}))?`), m => {
    const k = future(MON_IDX(m[2]), +m[1], m[3] && +m[3]); if (!k) return false; setDate(k);
  });
  take(/\b(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\b/, m => {
    const d = +m[1]; if (d < 1 || d > 31) return false;
    let y = nowD.getFullYear(), mo = nowD.getMonth();
    for (let i = 0; i < 13; i++) {
      const k = ymd(y, mo, d);
      if (k && k >= today) { setDate(k); return; }
      if (++mo > 11) { mo = 0; y++; }
    }
    return false;
  });

  // relative words
  take(/\bday\s+after\s+tomorrow\b/, () => setDate(addDays(today, 2))) || take(/ខានស្អែក/, () => setDate(addDays(today, 2)));
  take(/\b(?:tomorrow|tmrw|tmr|tomorow)\b/, () => setDate(addDays(today, 1))) || take(/(?:ថ្ងៃ)?ស្អែក/, () => setDate(addDays(today, 1)));
  take(/\btonight\b/, () => { setDate(today); dayDefault = '20:00'; }) || take(/យប់នេះ/, () => { setDate(today); dayDefault = '20:00'; });
  take(/\btoday\b/, () => setDate(today)) || take(/ថ្ងៃនេះ/, () => setDate(today));
  take(/\bnext\s+week\b/, () => setDate(nextDow(1, true)));
  take(/\bnext\s+month\b/, () => { const d = new Date(nowD.getFullYear(), nowD.getMonth() + 1, 1); setDate(key(d)); });
  take(new RegExp(`\\b(?:on\\s+)?(next\\s+|this\\s+)?(${DAYS})(?:day)?\\b`), m => setDate(nextDow(DOW_IDX(m[2]), !!(m[1] && m[1].startsWith('next')))));
  for (const [w, i] of KM_DAYS) if (take(new RegExp('(?:ថ្ងៃ)?' + w), () => setDate(nextDow(i, false)))) break;

  // times
  const setTime = (h, mi) => { if (h > 23 || mi > 59) return false; r.time = `${pad(h)}:${pad(mi)}`; };
  take(/\b(?:at\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/, m => {
    let h = +m[1] % 12; if (m[3][0] === 'p') h += 12; return setTime(h, +(m[2] || 0));
  }) ||
  take(/\bat\s+(\d{1,2})(?::(\d{2}))?\b/, m => { let h = +m[1]; if (h <= 6 && !m[2]) h += 12; return setTime(h, +(m[2] || 0)); }) ||
  take(/\b(\d{1,2}):(\d{2})\b/, m => setTime(+m[1], +m[2])) ||
  take(/ម៉ោង\s*(\d{1,2})(?:[:.](\d{2}))?\s*(ព្រឹក|រសៀល|ល្ងាច|យប់)?/, m => {
    let h = +m[1]; if (m[3] && m[3] !== 'ព្រឹក' && h < 12) h += 12; return setTime(h, +(m[2] || 0));
  }) ||
  take(/\bnoon\b/, () => setTime(12, 0)) || take(/\bmidnight\b/, () => setTime(23, 59));
  if (!r.time) {
    take(/\b(?:in\s+the\s+|this\s+)?(morning|afternoon|evening)\b/, m => { dayDefault = { morning: '09:00', afternoon: '14:00', evening: '18:00' }[m[1]]; }) ||
    take(/(ព្រឹក|រសៀល|ល្ងាច|យប់)/, m => { dayDefault = { 'ព្រឹក': '07:00', 'រសៀល': '14:00', 'ល្ងាច': '17:00', 'យប់': '20:00' }[m[1]]; });
    if (dayDefault) r.time = dayDefault;
  }

  // fill in the date where only a time or repeat was given
  if (!r.date && r.repeat) {
    const t = { date: today, repeat: r.repeat, time: r.time };
    let k = nextOcc(t, today);
    if (k === today && r.time && hm(pk(today), r.time).getTime() <= now) k = nextOcc(t, addDays(today, 1));
    r.date = k || today;
  } else if (!r.date && r.time) {
    r.date = hm(pk(today), r.time).getTime() > now ? today : addDays(today, 1);
  }

  let title = src.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) title = title.replace(/^(?:at|on|by|in|from|every)\s+|\s+(?:at|on|by|in|from|every)$/i, '').replace(/^[,.\-–\s]+|[,.\-–\s]+$/g, '');
  r.title = title || String(input || '').trim();
  return r;
}

/* ---------- .ics import ---------- */
function parseICS(text, now = Date.now()) {
  const lines = String(text).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out = [], unesc = s => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  let ev = null;
  const dt = v => {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v.trim());
    if (!m) return null;
    if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: '' };
    const d = m[7] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])) : new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
    return { date: key(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
  };
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = {}; continue; }
    if (line === 'END:VEVENT') { if (ev && ev.title && ev.date) out.push(ev); ev = null; continue; }
    if (!ev) continue;
    const i = line.indexOf(':'); if (i < 0) continue;
    const name = line.slice(0, i).split(';')[0].toUpperCase(), val = line.slice(i + 1);
    if (name === 'SUMMARY') ev.title = unesc(val).trim().slice(0, 140);
    else if (name === 'DESCRIPTION') ev.notes = unesc(val).trim().slice(0, 1000);
    else if (name === 'DTSTART') { const d = dt(val); if (d) Object.assign(ev, d); }
    else if (name === 'RRULE') {
      const p = Object.fromEntries(val.split(';').map(x => x.split('=')));
      const f = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[p.FREQ];
      if (f) {
        ev.repeat = { f, n: parseInt(p.INTERVAL, 10) || 1 };
        if (f === 'week' && p.BYDAY) ev.repeat.days = p.BYDAY.split(',').map(d => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'].indexOf(d.slice(-2))).filter(x => x >= 0);
        if (p.UNTIL) { const u = dt(p.UNTIL); if (u) ev.repeat.until = u.date; }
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
function merge(local, remote) {
  return Object.assign({}, local, {
    tasks: mergeById(local.tasks, (remote.tasks || []).map(normTask)),
    cats: mergeById(local.cats, remote.cats),
    focus: mergeById(local.focus, remote.focus)
  });
}
function purge(store, now = Date.now(), days = 30) {
  const cut = now - days * 86400000;
  store.tasks = store.tasks.filter(t => !t.deleted || t.deleted > cut);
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
  const onTime = c.length ? Math.round(100 * c.filter(x => x.at <= x.due).length / c.length) : 0;
  const byCat = {};
  for (const x of c) byCat[x.t.cat || ''] = (byCat[x.t.cat || ''] || 0) + 1;
  const focusWeek = (store.focus || []).filter(f => todayKey(f.start) >= week0).reduce((s, f) => s + (f.min || 0), 0);
  return { total: c.length, thisWeek: weeks[weeks.length - 1].n, weeks, streak, onTime, byCat, focusWeek };
}

/* ---------- csv ---------- */
function csv(store, label) {
  const q = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  const rows = [['Title', 'Type', 'Date', 'Time', 'Repeat', 'Priority', 'Category', 'Done', 'Notes']];
  for (const t of store.tasks) {
    if (t.deleted) continue;
    const cat = (store.cats.find(c => c.id === t.cat) || {}).name || '';
    rows.push([t.title, t.kind, t.date, t.time || 'All day', t.repeat ? label.repeat(t.repeat) : '', ['Low', 'Normal', 'High'][t.prio] || 'Normal', cat,
      t.repeat ? Object.keys(t.doneOn || {}).length + ' times' : (t.done ? 'Yes' : 'No'), t.notes || '']);
  }
  return '\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n');
}

const api = { pad, key, pk, addDays, dayDiff, dim, hm, todayKey, uid, validKey, validTime,
  DEFAULT_SETTINGS, DEFAULT_CATS, normTask, migrate, occursOn, occurrences, nextOcc, isDone, dueAt, remBase,
  instances, isLate, upcoming, lateList, reminders, parseQuick, parseICS, khDigits, mergeById, merge, purge,
  completions, stats, csv };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TL = api;
})(typeof window !== 'undefined' ? window : globalThis);
