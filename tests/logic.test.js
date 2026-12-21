// Run: node --test tests/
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
