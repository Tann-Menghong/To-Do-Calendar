// What goes out to a file and comes back: the calendar file, the settings in a backup, and tasks that clash.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');
const T = o => L.normTask(Object.assign({ title: 'x', created: 1 }, o));
const now = new Date(2026, 11, 25, 14, 0).getTime();
const out = (tasks, settings = {}) => { const r = L.toICS(L.migrate({ tasks, settings }), now); return Object.assign(r, { lines: r.text.replace(/\r\n /g, '').split('\r\n').map(l => l.replace(/;TZID=[^:;]+/, '')) }); };
const has = (r, ...ls) => ls.forEach(l => assert.ok(r.lines.includes(l), l + '\nnot in\n' + r.lines.join('\n')));

test('calendar file: a task with a time, notes, steps, a list and reminders', () => {
  const r = out([T({ id: 'a', title: 'Buy rice, eggs; oil', date: '2026-12-26', time: '18:05', est: 45, rems: [0, 90], cat: 'home', prio: 2, notes: 'one\ntwo \\ three', subs: [{ t: 'rice', d: true }, { t: 'oil', d: false }] })]);
  has(r, 'UID:a@todo-calendar', 'DTSTART:20261226T180500', 'DURATION:PT45M', 'SUMMARY:Buy rice\\, eggs\\; oil', 'DESCRIPTION:one\\ntwo \\\\ three\\n☑ rice\\n☐ oil', 'CATEGORIES:Home', 'PRIORITY:1', 'TRIGGER:PT0M', 'TRIGGER:-PT90M');
  assert.equal(r.n, 1);
});

test('calendar file: only open things with a day go out; whole days have no time', () => {
  const r = out([T({ id: 'a', date: '2026-12-26', rems: [0, 1440] }), T({ id: 'done', date: '2026-12-26', done: true }), T({ id: 'bin', date: '2026-12-26', deleted: 5 }), T({ id: 'free', date: '' }),
    T({ id: 'ev', kind: 'event', date: '2027-02-14' })], { allDayTime: '08:00' });
  assert.equal(r.n, 2);
  has(r, 'DTSTART;VALUE=DATE:20261226', 'DTSTART;VALUE=DATE:20270214', 'TRIGGER:PT480M', 'TRIGGER:-PT960M');            // 8:00 that day, 8:00 the day before
  assert.ok(!r.text.includes('DURATION'));
});

test('calendar file: repeats, their end, skipped days, and the end of the month', () => {
  const rule = o => out([T(Object.assign({ id: 'a' }, o))]).lines.join('|').split('BEGIN:VEVENT|')[1].split('|').filter(l => /^(DTSTART|RRULE|RDATE|EXDATE)/.test(l));
  assert.deepEqual(rule({ date: '2026-12-22', repeat: { f: 'week', n: 2, days: [1, 5], until: '2027-03-01' }, skip: { '2027-01-04': 1 } }),
    ['DTSTART;VALUE=DATE:20261225', 'RRULE:FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=MO,FR;UNTIL=20270301', 'EXDATE;VALUE=DATE:20270104']);
  assert.deepEqual(rule({ date: '2026-12-26', repeat: { f: 'wkd', n: 1 } }), ['DTSTART;VALUE=DATE:20261228', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR']);   // a Saturday: starts on Monday
  assert.deepEqual(rule({ date: '2026-12-31', repeat: { f: 'month', n: 1 } }), ['DTSTART;VALUE=DATE:20261231', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1']);
  const feb = rule({ date: '2026-12-30', repeat: { f: 'month', n: 1, until: '2028-12-31' } });
  assert.deepEqual(feb.slice(1), ['RRULE:FREQ=MONTHLY;BYMONTHDAY=30;UNTIL=20281231', 'RDATE;VALUE=DATE:20270228,20280229']);
  assert.deepEqual(rule({ date: '2028-02-29', repeat: { f: 'year', n: 1 } }), ['DTSTART;VALUE=DATE:20280229', 'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1']);
  assert.deepEqual(rule({ date: '2026-12-28', repeat: { f: 'day', n: 3, after: true } }), ['DTSTART;VALUE=DATE:20261228']);                // the next day depends on when it is done
});

test('calendar file: long lines are folded between letters, also in Khmer', () => {
  const title = 'ប្រជុំក្រុមការងារប្រចាំខែ 🎉 '.repeat(5).trim(), r = out([T({ id: 'a', title, date: '2026-12-26' })]);
  assert.ok(r.text.split('\r\n').every(l => Buffer.byteLength(l) <= 75)); assert.ok(!r.text.includes('\ufffd'));
  has(r, 'SUMMARY:' + title);
});

test('calendar file: what goes out comes back in', () => {
  const ts = [T({ id: 'a', title: 'Path C:\\new; a, b', date: '2026-12-28', time: '07:30', est: 90, rems: [10, 1440], notes: 'x\ny' }), T({ id: 'b', title: 'Gym', date: '2026-12-25', repeat: { f: 'wkd', n: 1, until: '2027-02-01' }, skip: { '2026-12-29': 1 }, rems: [0] }),
    T({ id: 'c', title: 'Rent', date: '2026-12-30', time: '09:00', repeat: { f: 'month', n: 1 }, rems: [4320] })];
  const back = L.parseICS(out(ts).text, now, '09:00').map(T);
  back.forEach((b, i) => { for (const k of ['title', 'date', 'time', 'notes', 'rems', 'repeat', 'skip']) assert.deepEqual(b[k], ts[i][k], ts[i].title + ' ' + k); });
  assert.deepEqual(back.map(b => b.est), [90, 0, 30]);
  const rent = T({ id: 'd', title: 'On the 31st', date: '2026-12-31', repeat: { f: 'month', n: 1 } }), same = L.parseICS(out([rent]).text, now, '09:00').map(T)[0];       // comes back as "the last day": the same days
  assert.equal(same.repeat.nth, -1); assert.deepEqual(L.occurrences(same, rent.date, '2028-12-31'), L.occurrences(rent, rent.date, '2028-12-31'));
});

test('ics import: "10 times", taken-out days, the length and the reminders of the event', () => {
  const one = s => L.parseICS('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:x\r\n' + s.join('\r\n') + '\r\nEND:VEVENT\r\nEND:VCALENDAR', now, '09:00')[0];
  assert.equal(one(['DTSTART:20261228T090000', 'RRULE:FREQ=WEEKLY;COUNT=3;BYDAY=MO,WE']).repeat.until, '2027-01-04');
  assert.equal(one(['RRULE:FREQ=MONTHLY;COUNT=2', 'DTSTART;VALUE=DATE:20261231', 'EXDATE;VALUE=DATE:20261231']).repeat.until, '2027-01-31');       // a taken-out day still counts
  const e = one(['DTSTART:20261228T090000', 'DTEND:20261228T101500', 'BEGIN:VALARM', 'TRIGGER:-P0DT0H30M0S', 'DESCRIPTION:This is an event reminder', 'END:VALARM', 'BEGIN:VALARM', 'TRIGGER:-P1W', 'END:VALARM', 'DESCRIPTION:mine']);
  assert.equal(e.est, 75); assert.deepEqual(e.rems, [30, 10080]); assert.equal(e.notes, 'mine');
  assert.deepEqual(one(['DTSTART;VALUE=DATE:20261228', 'BEGIN:VALARM', 'TRIGGER:-PT15H', 'END:VALARM', 'BEGIN:VALARM', 'TRIGGER:PT10H', 'END:VALARM']).rems, [0, 1440]);
  assert.equal(one(['DTSTART:20261228T090000']).rems, undefined);
});

test('backup: settings go in, but never the PIN, the pay or the PC', () => {
  const mine = L.migrate({ tasks: [], settings: { lang: 'km', lunar: false, rems: [0, 4320], work: true, pinHash: 'h', pinSalt: 's', lock: true, payType: 'hour', payRate: 5, payDay: 25, pcUrl: 'http://192.168.1.5', pcKey: 'k', lastSync: 9 } }).settings;
  const f = JSON.parse(JSON.stringify(L.pickSettings(mine)));
  assert.equal(f.lang, 'km'); assert.equal(f.lunar, false); assert.deepEqual(f.rems, [0, 4320]); assert.equal(f.work, true);
  assert.deepEqual(Object.keys(f).filter(k => /pin|pay|^pc|lock|sync|bio|update|install|onboard/i.test(k)), []);
});

test('backup: damaged or unknown settings in a file are left out', () => {
  const bad = { lang: 'xx', size: 'big', rems: [0, -5], workSched: [[], []], workOff: ['tomorrow'], workLog: { a: 1 }, tpl: [null], allDayTime: '', summary: '25:00', weekStart: '1', accent: null, sort: 'size', calMode: 'xyz', pcKey: 'k', lock: true, __proto__: { x: 1 }, khNum: true };
  assert.deepEqual(L.pickSettings(bad), { khNum: true });
  for (const s of [undefined, null, 5, 'x', []]) assert.deepEqual(L.pickSettings(s), {});
  for (const m of ['month', 'week', 'day', 'agenda', 'year']) assert.equal(L.pickSettings({ calMode: m }).calMode, m);
  for (const m of ['my', 'time', 'prio', 'name']) assert.equal(L.pickSettings({ sort: m }).sort, m);
  const all = L.migrate({ tasks: [], settings: {} }).settings; assert.deepEqual(L.pickSettings(L.pickSettings(all)), L.pickSettings(all));
});

test('backup: hours at work and templates are joined, the rest is replaced', () => {
  const mine = { lang: 'en', workLog: { '2026-12-24': { 0: { in: 1, out: 2 } } }, tpl: [{ id: 'a', title: 'Shop' }] };
  const r = L.joinSettings(mine, { lang: 'km', workLog: { '2026-12-24': { 0: { in: 9, out: 9 } }, '2026-12-01': { 0: { in: 3, out: 4 } } }, tpl: [{ id: 'b', title: 'shop' }, { id: 'c', title: 'Gym' }] });
  assert.equal(r.lang, 'km'); assert.deepEqual(r.workLog, { '2026-12-01': { 0: { in: 3, out: 4 } }, '2026-12-24': { 0: { in: 1, out: 2 } } });
  assert.deepEqual(r.tpl.map(x => x.title), ['Shop', 'Gym']); assert.deepEqual(L.joinSettings(mine, {}), {});
});

test('a clash also means that one task still runs when the other starts', () => {
  const D = '2026-12-28', a = T({ id: 'a', date: D, time: '09:00', est: 120 }), b = T({ id: 'b', date: D, time: '10:30' }), c = T({ id: 'c', date: D, time: '11:00' });
  assert.deepEqual(L.clashes([a, b, c], a, D).map(x => x.id), ['b']);                    // 9:00-11:00; 11:00 is free again
  assert.deepEqual(L.clashes([a, b, c], b, D).map(x => x.id), ['a']);
  assert.deepEqual(L.clashes([a, c], c, D), []);
  const q = T({ id: 'q', date: D, time: '08:50', est: 10 });                                  // over by 9:00; without a time needed it counts as half an hour
  assert.deepEqual(L.clashes([a, q], a, D), []); q.est = 0; assert.deepEqual(L.clashes([a, q], a, D).map(x => x.id), ['q']);
});
