// Run: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');

const at = (k, t = '12:00') => L.hm(L.pk(k), t).getTime();
const T = o => L.normTask(Object.assign({ title: 'x' }, o));

test('date keys survive month ends, leap years and DST-free day maths', () => {
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(L.addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(L.dayDiff('2026-01-01', '2027-01-01'), 365);
  assert.equal(L.dayDiff('2028-01-01', '2029-01-01'), 366);
  assert.ok(L.validKey('2028-02-29'));
  assert.ok(!L.validKey('2027-02-29'));
  assert.ok(!L.validKey('2026-13-01'));
});

test('all-day tasks are due at the very end of the day', () => {
  const t = T({ date: '2026-12-22', time: '' });
  assert.equal(new Date(L.dueAt(t, t.date)).getHours(), 23);
  assert.equal(new Date(L.dueAt(t, t.date)).getMinutes(), 59);
  assert.equal(new Date(L.dueAt(t, t.date)).getSeconds(), 59);
  assert.equal(L.dueAt(T({ date: '2026-12-22', time: '06:30' }), '2026-12-22'), at('2026-12-22', '06:30'));
});

test('repeat rules', () => {
  const daily2 = T({ date: '2026-12-01', repeat: { f: 'day', n: 2 } });
  assert.deepEqual(L.occurrences(daily2, '2026-12-01', '2026-12-07'), ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07']);
  const wkd = T({ date: '2026-12-18', repeat: { f: 'wkd' } }); // Fri
  assert.deepEqual(L.occurrences(wkd, '2026-12-18', '2026-12-22'), ['2026-12-18', '2026-12-21', '2026-12-22']);
  const mwf = T({ date: '2026-12-21', repeat: { f: 'week', days: [1, 3, 5] } });
  assert.deepEqual(L.occurrences(mwf, '2026-12-20', '2026-12-27'), ['2026-12-21', '2026-12-23', '2026-12-25']);
  const biweekly = T({ date: '2026-12-21', repeat: { f: 'week', n: 2 } });
  assert.deepEqual(L.occurrences(biweekly, '2026-12-21', '2027-01-20'), ['2026-12-21', '2027-01-04', '2027-01-18']);
  const m31 = T({ date: '2027-01-31', repeat: { f: 'month' } });
  assert.deepEqual(L.occurrences(m31, '2027-01-01', '2027-04-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  const leap = T({ date: '2028-02-29', repeat: { f: 'year' } });
  assert.deepEqual(L.occurrences(leap, '2028-01-01', '2030-12-31'), ['2028-02-29', '2029-02-28', '2030-02-28']);
  const until = T({ date: '2026-12-01', repeat: { f: 'day', until: '2026-12-03' } });
  assert.deepEqual(L.occurrences(until, '2026-11-01', '2026-12-31'), ['2026-12-01', '2026-12-02', '2026-12-03']);
  assert.equal(L.nextOcc(mwf, '2026-12-26'), '2026-12-28');
});

test('done state per occurrence for repeats', () => {
  const t = T({ date: '2026-12-21', repeat: { f: 'day' }, doneOn: { '2026-12-21': 1 } });
  assert.ok(L.isDone(t, '2026-12-21'));
  assert.ok(!L.isDone(t, '2026-12-22'));
});

test('late and upcoming lists', () => {
  const now = at('2026-12-22', '12:00');
  const tasks = [
    T({ id: 'a', date: '2026-12-21', time: '09:00' }),                    // late one-off
    T({ id: 'b', date: '2026-12-22', time: '18:00' }),                    // upcoming
    T({ id: 'c', date: '2026-12-01', repeat: { f: 'day' }, time: '08:00' }), // repeat: only today's counts as late
    T({ id: 'd', date: '2026-12-25', kind: 'event' }),
    T({ id: 'e', date: '2026-12-20', deleted: now })
  ];
  assert.deepEqual(L.lateList(tasks, now).map(i => i.key), ['a@2026-12-21', 'c@2026-12-22']);
  const up = L.upcoming(tasks, now).map(i => i.key);
  assert.deepEqual(up.slice(0, 3), ['b@2026-12-22', 'c@2026-12-23', 'c@2026-12-24']);
  assert.ok(up.includes('d@2026-12-25'));
  assert.ok(!up.some(k => k.startsWith('e@')));
});

test('reminders: several per task, nag on the last, snooze, summary, done skipped', () => {
  const now = at('2026-12-22', '08:00');
  const store = L.migrate({ tasks: [
    { id: 'a', title: 'Pay bill', date: '2026-12-22', time: '18:30', rems: [0, 60], nag: 10 },
    { id: 'b', title: 'Done one', date: '2026-12-22', time: '19:00', rems: [0], done: true },
    { id: 'c', title: 'All day', date: '2026-12-23', time: '', rems: [0] },
    { id: 'd', title: 'Snoozed', date: '2026-12-22', time: '07:00', rems: [0], snooze: { '2026-12-22': at('2026-12-22', '08:30') } }
  ], settings: { summary: '07:30', allDayTime: '09:00' } });
  const r = L.reminders(store, now, t => t.title, (list, k) => ({ title: list.length + ' tasks', text: k }));
  const keys = r.map(x => x.key);
  assert.ok(keys.includes('a@2026-12-22#60') && keys.includes('a@2026-12-22#0'));
  assert.equal(r.find(x => x.key === 'a@2026-12-22#60').nag, 0);
  assert.equal(r.find(x => x.key === 'a@2026-12-22#0').nag, 10);
  assert.ok(!keys.some(k => k.startsWith('b@')));
  assert.equal(r.find(x => x.key === 'c@2026-12-23#0').local, '2026-12-23T09:00');
  assert.ok(keys.includes('d@2026-12-22#s'));
  assert.ok(!keys.includes('summary@2026-12-22'), 'summary time already passed today');
  assert.ok(keys.includes('summary@2026-12-23'));
  assert.ok(r.every((x, i) => i === 0 || r[i - 1].at <= x.at), 'sorted by time');
});

test('v1 data migrates', () => {
  const s = L.migrate(JSON.stringify([{ id: 'a', title: 'Old', date: '2026-12-22', time: '', rem: -1, done: true }, { id: 'b', title: 'Old2', date: '2026-12-22', time: '09:00', rem: 10 }]));
  assert.equal(s.v, 2);
  assert.deepEqual(s.tasks[0].rems, []);
  assert.deepEqual(s.tasks[1].rems, [10]);
  assert.ok(s.tasks[0].doneAt > 0);
  assert.equal(s.cats.length, 4);
  assert.equal(s.settings.lang, 'en');
});

test('quick add parsing', () => {
  const now = at('2026-12-22', '10:00'); // Tuesday
  const cats = L.DEFAULT_CATS;
  const p = s => L.parseQuick(s, now, cats);
  let r = p('Meeting tomorrow 9am');
  assert.equal(r.title, 'Meeting'); assert.equal(r.date, '2026-12-23'); assert.equal(r.time, '09:00');
  r = p('Gym every mon wed fri 6pm #personal !high');
  assert.equal(r.title, 'Gym'); assert.deepEqual(r.repeat, { f: 'week', n: 1, days: [1, 3, 5] });
  assert.equal(r.date, '2026-12-23'); assert.equal(r.time, '18:00'); assert.equal(r.cat, 'personal'); assert.equal(r.prio, 2);
  r = p('Call mom next friday at 3:30pm');
  assert.equal(r.title, 'Call mom'); assert.equal(r.date, '2026-12-25'); assert.equal(r.time, '15:30');
  r = p('Pay rent every month');
  assert.equal(r.title, 'Pay rent'); assert.equal(r.repeat.f, 'month'); assert.equal(r.date, '2026-12-22');
  r = p('Party dec 31 8pm');
  assert.equal(r.date, '2026-12-31'); assert.equal(r.time, '20:00'); assert.equal(r.title, 'Party');
  r = p('Exam 15 jan');
  assert.equal(r.date, '2027-01-15');
  r = p('Visa renewal 5/1');
  assert.equal(r.date, '2027-01-05', 'day/month, rolls to next year');
  r = p('Take a break in 2 hours');
  assert.equal(r.date, '2026-12-22'); assert.equal(r.time, '12:00'); assert.equal(r.title, 'Take a break');
  r = p('Water plants every 3 days');
  assert.deepEqual(r.repeat, { f: 'day', n: 3 });
  r = p('Standup weekdays at 9');
  assert.equal(r.repeat.f, 'wkd'); assert.equal(r.time, '09:00');
  r = p('Breakfast 8am');
  assert.equal(r.date, '2026-12-23', 'time already passed today -> tomorrow');
  r = p('Read monthly report');  // "monthly" is a repeat word, the rest stays
  assert.equal(r.repeat.f, 'month');
  r = p('Buy wedding gift');     // must not match "wed"
  assert.equal(r.date, null); assert.equal(r.title, 'Buy wedding gift');
  r = p('ប្រជុំ ថ្ងៃស្អែក ម៉ោង៩ ព្រឹក');
  assert.equal(r.date, '2026-12-23'); assert.equal(r.time, '09:00'); assert.equal(r.title, 'ប្រជុំ');
  r = p('ហាត់ប្រាណ រាល់ថ្ងៃ ម៉ោង ៥ ល្ងាច');
  assert.equal(r.repeat.f, 'day'); assert.equal(r.time, '17:00');
  r = p('Lunch with #friends');
  assert.equal(r.catName, 'friends'); assert.equal(r.title, 'Lunch with');
});

test('reminders weeks before a repeating task are planned in time', () => {
  const now = at('2026-12-22', '12:00'), st = o => ({ settings: L.DEFAULT_SETTINGS, tasks: [T(Object.assign({ id: 'a', time: '10:00', rems: [0, 28 * 1440] }, o))] });
  const long = o => L.reminders(st(o), now, () => '').filter(r => r.before).map(r => r.occ);
  assert.equal(long({ date: '2026-12-01', repeat: { f: 'week', n: 1 } })[0], '2027-01-26');       // 28 days before is 29 December
  assert.equal(long({ date: '2026-12-01', repeat: { f: 'day', n: 1 } })[0], '2027-01-20');
  assert.equal(long({ date: '2026-12-01', repeat: { f: 'day', n: 1 } }).length, 21);              // three weeks ahead, like the others
  assert.deepEqual(long({ date: '2027-03-01' }), ['2027-03-01']);
});

test('ics import', () => {
  const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'SUMMARY:Team sync\\, weekly', 'DTSTART;TZID=Asia/Phnom_Penh:20270104T090000',
    'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270301T000000Z', 'DESCRIPTION:Room 2\\nBring notes', 'END:VEVENT',
    'BEGIN:VEVENT', 'SUMMARY:Holiday', 'DTSTART;VALUE=DATE:20270414', 'END:VEVENT',
    'BEGIN:VEVENT', 'SUMMARY:Very old', 'DTSTART:20200101T000000Z', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const ev = L.parseICS(ics, at('2026-12-22'));
  assert.equal(ev.length, 2);
  assert.equal(ev[0].title, 'Team sync, weekly');
  assert.equal(ev[0].time, '09:00');
  assert.deepEqual(ev[0].repeat, { f: 'week', n: 1, days: [1, 3], until: '2027-03-01' });
  assert.equal(ev[0].notes, 'Room 2\nBring notes');
  assert.equal(ev[1].date, '2027-04-14'); assert.equal(ev[1].time, '');
});

test('sync merge keeps the newest copy of each item, including deletions', () => {
  const a = L.migrate({ tasks: [{ id: '1', title: 'A old', up: 1 }, { id: '2', title: 'Only A', up: 5 }] });
  const b = { tasks: [{ id: '1', title: 'A new', up: 2 }, { id: '3', title: 'Only B', up: 3, deleted: 3 }] };
  const m = L.merge(a, b);
  assert.equal(m.tasks.find(t => t.id === '1').title, 'A new');
  assert.ok(m.tasks.find(t => t.id === '2'));
  assert.ok(m.tasks.find(t => t.id === '3').deleted);
  const p = L.purge(m, 40 * 86400000);
  assert.ok(!p.tasks.find(t => t.id === '3'), 'old trash is purged');
});

test('stats: streak, weekly counts, on-time rate', () => {
  const now = at('2026-12-22', '20:00');
  const store = L.migrate({ tasks: [
    { id: 'a', title: 'a', date: '2026-12-22', time: '18:00', done: true, doneAt: at('2026-12-22', '17:00') },
    { id: 'b', title: 'b', date: '2026-12-21', time: '09:00', done: true, doneAt: at('2026-12-21', '10:00') },
    { id: 'c', title: 'c', date: '2026-12-01', repeat: { f: 'day' }, doneOn: { '2026-12-20': at('2026-12-20', '08:00') } }
  ] });
  const s = L.stats(store, now);
  assert.equal(s.total, 3);
  assert.equal(s.streak, 3);
  assert.equal(s.onTime, 67);
  assert.equal(s.weeks.length, 8);
  assert.equal(s.thisWeek, 3, 'week starts Sunday Dec 20');
});

test('csv escapes and labels', () => {
  const store = L.migrate({ tasks: [{ id: 'a', title: 'Say "hi", then go', date: '2026-12-22' }] });
  const out = L.csv(store, { repeat: () => '' });
  assert.ok(out.includes('"Say ""hi"", then go"'));
});

/* ---------- smart helpers ---------- */
const CATS = [{ id: 'health' }, { id: 'work' }, { id: 'home' }];

test('guessCat learns the category you usually use for a word', () => {
  const ts = [T({ title: 'Gym legs', cat: 'health' }), T({ title: 'gym with Dara', cat: 'health' }), T({ title: 'Gym', cat: 'health' }),
    T({ title: 'Send report', cat: 'work' }), T({ title: 'report draft', cat: 'work' })];
  assert.equal(L.guessCat(ts, 'gym tomorrow', CATS), 'health');
  assert.equal(L.guessCat(ts, 'Finish the REPORT', CATS), 'work');
  assert.equal(L.guessCat(ts, 'buy milk', CATS), '');
  // a single old task is not enough, and a deleted category is ignored
  assert.equal(L.guessCat([T({ title: 'piano', cat: 'home' })], 'piano', CATS), '');
  assert.equal(L.guessCat(ts, 'gym', [{ id: 'work' }]), '');
  // mixed history: no clear winner -> no guess
  const mixed = [T({ title: 'call mom', cat: 'home' }), T({ title: 'call boss', cat: 'work' }), T({ title: 'call bank', cat: 'health' })];
  assert.equal(L.guessCat(mixed, 'call', CATS), '');
});

test('guessCat keeps Khmer words whole (vowel signs are not split off)', () => {
  const ts = [T({ title: 'ហាត់ប្រាណ ព្រឹក', cat: 'health' }), T({ title: 'ហាត់ប្រាណ', cat: 'health' })];
  assert.equal(L.guessCat(ts, 'ហាត់ប្រាណ ស្អែក', CATS), 'health');
  assert.ok(L.words('ហាត់ប្រាណ').includes('ហាត់ប្រាណ'));
});

test('guessPrio spots urgent and optional words', () => {
  assert.equal(L.guessPrio('Exam revision'), 2);
  assert.equal(L.guessPrio('URGENT call bank'), 2);
  assert.equal(L.guessPrio('ការងារបន្ទាន់'), 2);
  assert.equal(L.guessPrio('maybe clean garage'), 0);
  assert.equal(L.guessPrio('buy milk'), null);
  assert.equal(L.guessPrio('examine'), null);
});

test('clashes finds open timed tasks within 30 minutes on that day', () => {
  const a = T({ id: 'a', title: 'Meeting', date: '2026-12-23', time: '18:00' });
  const b = T({ id: 'b', title: 'Gym', date: '2026-12-23', time: '18:20' });
  const c = T({ id: 'c', title: 'Dinner', date: '2026-12-23', time: '19:00' });
  const d = T({ id: 'd', title: 'Done one', date: '2026-12-23', time: '18:10', done: true });
  const e = T({ id: 'e', title: 'Daily standup', date: '2026-12-01', time: '17:45', repeat: { f: 'day', n: 1 } });
  const ts = [a, b, c, d, e];
  assert.deepEqual(L.clashes(ts, a, '2026-12-23').map(x => x.id), ['e', 'b']);
  assert.deepEqual(L.clashes(ts, c, '2026-12-23').map(x => x.id), []);
  assert.deepEqual(L.clashes(ts, T({ title: 'no time', date: '2026-12-23' }), '2026-12-23'), []);
});

test('habitStreak counts done repeats in a row; an unfinished today does not break it', () => {
  const t = T({ title: 'Gym', date: '2026-12-01', repeat: { f: 'day', n: 1 },
    doneOn: { '2026-12-18': 1, '2026-12-19': 1, '2026-12-20': 1, '2026-12-21': 1 } });
  assert.equal(L.habitStreak(t, '2026-12-22'), 4);
  t.doneOn['2026-12-22'] = 1;
  assert.equal(L.habitStreak(t, '2026-12-22'), 5);
  assert.equal(L.habitStreak(t, '2026-12-24'), 0);           // missed the 23rd
  const wk = T({ title: 'Piano', date: '2026-12-01', repeat: { f: 'week', n: 1 }, doneOn: { '2026-12-08': 1, '2026-12-15': 1 } });
  assert.equal(L.habitStreak(wk, '2026-12-22'), 2);           // only real occurrences count
  assert.equal(L.habitStreak(T({ title: 'one-off', done: true }), '2026-12-22'), 0);
});

test('spreadDay moves only low/normal, untimed, one-off tasks to lighter days', () => {
  const k = '2026-12-23', ts = [];
  for (let i = 0; i < 4; i++) ts.push(T({ title: 'low ' + i, date: k, prio: 0 }));
  ts.push(T({ title: 'high', date: k, prio: 2 }), T({ title: 'timed', date: k, time: '09:00', prio: 0 }),
    T({ title: 'pinned', date: k, prio: 0, pin: true }), T({ title: 'normal', date: k, prio: 1 }));
  for (let i = 0; i < 5; i++) ts.push(T({ title: 'full ' + i, date: '2026-12-24' }));
  const moves = L.spreadDay(ts, k, 5);
  assert.equal(moves.length, 3);                               // 8 open -> 5
  assert.ok(moves.every(([t]) => !t.time && !t.pin && t.prio < 2));
  assert.ok(moves.every(([, d]) => d > '2026-12-24'));         // the full day is skipped
  assert.equal(new Set(moves.map(([, d]) => d)).size, 3);      // spread over different days
  assert.deepEqual(L.spreadDay(ts.slice(0, 3), k, 5), []);
});

test('insights: busy tomorrow, habit at risk, best hours', () => {
  const now = at('2026-12-22', '08:00'), done = [];
  for (let i = 0; i < 20; i++) done.push(T({ title: 'd' + i, date: '2026-12-10', done: true, doneAt: at('2026-12-10', i < 14 ? '19:30' : '08:00') }));
  const store = { settings: {}, tasks: [
    T({ title: 'late one', date: '2026-12-20' }),
    T({ title: 'Gym', date: '2026-12-01', repeat: { f: 'day', n: 1 }, doneOn: { '2026-12-19': 1, '2026-12-20': 1, '2026-12-21': 1 } }),
    ...Array.from({ length: 7 }, (_, i) => T({ title: 'tm' + i, date: '2026-12-23', prio: 0 })),
    ...done] };
  const ins = L.insights(store, now), by = Object.fromEntries(ins.map(x => [x.type, x]));
  assert.ok(!by.late, 'overdue tasks are a group at the top of Today, not a tip');
  assert.equal(by.busy.n, 8);                                   // 7 one-offs + the daily Gym
  assert.ok(by.busy.move >= 1);
  assert.equal(by.habit.title, 'Gym'); assert.equal(by.habit.n, 3);
  assert.deepEqual([by.best.from, by.best.to], [17, 20]);
  assert.deepEqual(L.insights({ settings: {}, tasks: [] }, now), []);
});

/* ---------- work hours (the user's real week: Mon-Fri 7:30-11:30 + 13:30-17:30, Sat 7:30-11:30) ---------- */
const W = o => Object.assign({}, L.DEFAULT_SETTINGS, { work: true, workSched: L.DEF_SCHED(), workLog: {} }, o);
const H = 3600000, M = 60000;

test('default schedule is Mon-Fri morning + afternoon, Saturday morning, Sunday off', () => {
  const s = W();
  assert.equal(L.workPeriods(s, '2026-12-22').length, 2);       // Tuesday
  assert.equal(L.workPeriods(s, '2026-12-26').length, 1);       // Saturday
  assert.equal(L.workPeriods(s, '2026-12-27').length, 0);       // Sunday
  assert.equal(L.workState(Object.assign({}, s, { work: false }), at('2026-12-22')), null);
});

test('countdowns through a weekday: start, lunch break, back to work, leave, next day', () => {
  const s = W(), st = t => L.workState(s, at('2026-12-22', t));
  let w = st('07:00'); assert.equal(w.phase, 'before'); assert.equal(w.left, 30 * M);
  w = st('10:00'); assert.equal(w.phase, 'work'); assert.equal(w.last, false); assert.equal(w.left, 90 * M);
  assert.equal(w.dayLeft, 90 * M + 4 * H); assert.ok(Math.abs(w.pct - 2.5 / 4) < 1e-9);
  w = st('12:00'); assert.equal(w.phase, 'break'); assert.equal(w.left, 90 * M); assert.equal(w.worked, 4 * H);
  w = st('16:00'); assert.equal(w.phase, 'work'); assert.equal(w.last, true); assert.equal(w.left, 90 * M);
  w = st('18:00'); assert.equal(w.phase, 'next'); assert.equal(w.p.k, '2026-12-23'); assert.equal(w.left, 13.5 * H); assert.equal(w.worked, 8 * H);
});

test('Saturday ends at 11:30; Sunday counts down to Monday 7:30', () => {
  const s = W();
  let w = L.workState(s, at('2026-12-26', '09:00'));
  assert.equal(w.phase, 'work'); assert.equal(w.last, true); assert.equal(w.left, 150 * M);
  w = L.workState(s, at('2026-12-26', '12:00'));
  assert.equal(w.phase, 'next'); assert.equal(w.p.k, '2026-12-28');
  w = L.workState(s, at('2026-12-27', '20:00'));
  assert.equal(w.phase, 'next'); assert.equal(w.left, 11.5 * H);
});

test('Start now late keeps the full period; Leave early starts the break countdown', () => {
  const s = W({ workLog: { '2026-12-22': { 0: { in: at('2026-12-22', '07:45') } } } });
  let w = L.workState(s, at('2026-12-22', '11:40'));
  assert.equal(w.phase, 'work'); assert.equal(w.p.re, at('2026-12-22', '11:45')); assert.equal(w.left, 5 * M);
  w = L.workState(s, at('2026-12-22', '11:50'));
  assert.equal(w.phase, 'over'); assert.equal(w.over, 5 * M);
  s.workLog['2026-12-22'][0].out = at('2026-12-22', '11:50');
  w = L.workState(s, at('2026-12-22', '12:00'));
  assert.equal(w.phase, 'break'); assert.equal(w.p.i, 1); assert.equal(w.left, 90 * M);
  s.workLog['2026-12-22'][1] = { in: at('2026-12-22', '13:20') };   // back early
  w = L.workState(s, at('2026-12-22', '13:25'));
  assert.equal(w.phase, 'work'); assert.equal(w.p.re, at('2026-12-22', '17:20'));
});

test('work reminders: 10 min before each start, at each break and at leaving; none after Leave', () => {
  const s = W(), store = { tasks: [], settings: s }, txt = (kind, p) => ({ title: kind, text: String(p.i) });
  const r = L.reminders(store, at('2026-12-22', '06:00'), () => '', null, txt).filter(x => x.occ === '2026-12-22');
  assert.deepEqual(r.map(x => [x.title, x.at]), [
    ['start', at('2026-12-22', '07:20')], ['break', at('2026-12-22', '11:30')],
    ['back', at('2026-12-22', '13:20')], ['end', at('2026-12-22', '17:30')]]);
  const sat = L.reminders(store, at('2026-12-26', '06:00'), () => '', null, txt).filter(x => x.occ === '2026-12-26');
  assert.deepEqual(sat.map(x => x.title), ['start', 'end']);
  s.workLog = { '2026-12-22': { 1: { in: at('2026-12-22', '13:40'), out: at('2026-12-22', '16:00') } } };
  const r2 = L.reminders(store, at('2026-12-22', '13:00'), () => '', null, txt).filter(x => x.occ === '2026-12-22');
  assert.deepEqual(r2, []);
  s.workRemind = false;
  assert.equal(L.reminders(store, at('2026-12-22', '06:00'), () => '', null, txt).filter(x => x.id === 'work').length, 0);
});

test('night shifts run past midnight', () => {
  const s = W({ workSched: [[], [['22:00', '06:00']], [], [], [], [], []] });   // Monday night
  const w = L.workState(s, at('2026-12-22', '02:00'));
  assert.equal(w.phase, 'work'); assert.equal(w.p.k, '2026-12-21'); assert.equal(w.left, 4 * H);
});

test('workWeek adds this week\'s work time; 2.0.3 settings move to the weekly plan', () => {
  const s = W({ weekStart: 1 });
  assert.equal(L.workWeek(s, at('2026-12-22', '12:00')), 12 * H);   // Mon 8h + Tue morning 4h
  const old = { workStart: '08:00', workEnd: '17:00', workDays: [1, 2, 3, 4, 5], workLog: { '2026-12-22': { in: 5, out: 9 } } };
  const m = L.migrate({ tasks: [], settings: old }).settings;
  assert.deepEqual(m.workSched[1], [['08:00', '17:00']]); assert.deepEqual(m.workSched[0], []);
  assert.deepEqual(m.workLog['2026-12-22'], { 0: { in: 5, out: 9 } });
  assert.equal(m.workStart, undefined);
  assert.deepEqual(Object.keys(L.pruneWorkLog({ '2026-09-01': {}, '2026-12-01': {} }, '2026-12-22')), ['2026-12-01']);
});

test('work left today counts all of today, without breaks, at every moment of a weekday', () => {
  const s = W(), st = t => L.workState(s, at('2026-12-22', t));
  let w = st('07:00'); assert.equal(w.dayLeft, 8 * H); assert.equal(w.dayTotal, 8 * H);           // not started: the full 8 h
  w = st('10:00'); assert.equal(w.dayLeft, 5.5 * H); assert.equal(w.dayTotal, 8 * H);             // 1:30 of the morning + 4 h afternoon
  w = st('12:00'); assert.equal(w.dayLeft, 4 * H);                                                // lunch: the clock waits at 4 h
  w = st('13:00'); assert.equal(w.dayLeft, 4 * H);
  w = st('16:00'); assert.equal(w.dayLeft, 1.5 * H);
  w = st('18:00'); assert.equal(w.dayLeft, 0); assert.equal(w.worked, 8 * H);                     // done for today
  w = L.workState(s, at('2026-12-26', '09:00')); assert.equal(w.dayLeft, 150 * M); assert.equal(w.dayTotal, 4 * H);   // Saturday
});

test('work left today follows a late start and an early leave', () => {
  const s = W({ workLog: { '2026-12-22': { 0: { in: at('2026-12-22', '08:00') } } } });
  let w = L.workState(s, at('2026-12-22', '10:00'));                     // came at 8:00: morning runs to 12:00
  assert.equal(w.left, 2 * H); assert.equal(w.dayLeft, 6 * H);
  const e = W({ workLog: { '2026-12-22': { 0: { in: at('2026-12-22', '07:30'), out: at('2026-12-22', '11:00') } } } });
  w = L.workState(e, at('2026-12-22', '12:00'));                         // left the morning at 11:00
  assert.equal(w.phase, 'break'); assert.equal(w.dayLeft, 4 * H); assert.equal(w.worked, 3.5 * H);
});

test('quick add: a lone "!" marks high priority and leaves the title clean', () => {
  const r = L.parseQuick('call mum tomorrow 7pm !', at('2026-12-22'));
  assert.equal(r.prio, 2); assert.equal(r.title, 'call mum'); assert.equal(r.time, '19:00');
  assert.equal(L.parseQuick('wow! great', at('2026-12-22')).prio, null);      // "!" inside a word is just text
  assert.equal(L.parseQuick('tidy desk !low', at('2026-12-22')).prio, 0);
});

test('which reminded tasks are still open: the phone stops repeating all others', () => {
  const now = at('2026-12-22', '10:00'), at8 = { date: '2026-12-22', time: '08:00', rems: [0] };
  const open = tasks => L.reminded(L.migrate({ tasks: tasks.map(t => Object.assign({ id: 'a', title: 'x' }, t)), settings: { allDayTime: '09:00' } }), now);
  assert.deepEqual(open([at8]), ['a@2026-12-22']);
  assert.deepEqual(open([{ ...at8, done: true }]), [], 'done');
  assert.deepEqual(open([{ ...at8, deleted: 5 }]), [], 'deleted');
  assert.deepEqual(open([{ ...at8, rems: [] }]), [], 'no reminder');
  assert.deepEqual(open([{ ...at8, date: '2026-12-23' }]), [], 'moved to another day');
  assert.deepEqual(open([{ ...at8, time: '12:00' }]), [], 'moved to later today');
  assert.deepEqual(open([{ ...at8, time: '12:00', rems: [0, 180] }]), ['a@2026-12-22'], 'the first of two reminders has come');
  assert.deepEqual(open([{ ...at8, date: '2026-12-24', rems: [2880] }]), ['a@2026-12-24'], 'reminded two days ahead');
  assert.deepEqual(open([{ ...at8, time: '' }]), ['a@2026-12-22'], 'all day: from the time set for such tasks');
  assert.deepEqual(open([{ ...at8, date: '2026-12-01' }]), ['a@2026-12-01'], 'late for weeks');
  assert.deepEqual(open([{ ...at8, snooze: { '2026-12-22': at('2026-12-22', '10:30') } }]), [], 'snoozed: quiet until then');
  assert.deepEqual(open([{ ...at8, snooze: { '2026-12-22': at('2026-12-22', '09:50') } }]), ['a@2026-12-22'], 'the snooze is over');
  assert.deepEqual(open([{ ...at8, date: '2026-12-20', repeat: { f: 'day', n: 1 }, doneOn: { '2026-12-21': 1 } }]), ['a@2026-12-20', 'a@2026-12-22'], 'each day of a repeat on its own');
});
