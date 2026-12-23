// Pay, stretch reminders, habits, pasted lists and going back to a backup.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');
const at = (k, t = '12:00') => L.hm(L.pk(k), t).getTime();
const T = o => L.normTask(Object.assign({ title: 'x' }, o));
const D = '2026-12-22';                                     // a Tuesday
const W = [['07:30', '11:30'], ['13:30', '17:30']], SCHED = [[], W, W, W, W, W, [['07:30', '11:30']]];
const S = o => Object.assign({}, L.DEFAULT_SETTINGS, { work: true, workSched: SCHED, workHol: false }, o);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test('pay per hour and per day follow the clock, and stop during lunch', () => {
  const h = S({ payType: 'hour', payRate: 3 }), d = S({ payType: 'day', payRate: 20 });
  near(L.earned(h, D, D, at(D, '07:00')), 0); near(L.earned(h, D, D, at(D, '09:30')), 6);
  near(L.earned(h, D, D, at(D, '12:30')), 12); near(L.earned(h, D, D, at(D, '20:00')), 24);
  near(L.earned(d, D, D, at(D, '20:00')), 20); near(L.earned(d, '2026-12-19', '2026-12-19', at(D)), 10);      // Saturday is a half day
  near(L.earned(S({ payType: '', payRate: 3 }), D, D, at(D)), 0); near(L.earned(S({ work: false, payType: 'hour', payRate: 3 }), D, D, at(D)), 0);
});
test('leaving early earns less by the hour', () => {
  near(L.earned(S({ payType: 'hour', payRate: 3, workLog: { [D]: { 1: { in: at(D, '13:30'), out: at(D, '15:30') } } } }), D, D, at(D, '20:00')), 18);
});
test('a monthly salary adds up to the whole salary, also with days off', () => {
  const end = at('2027-01-01');
  near(L.earned(S({ payType: 'month', payRate: 300 }), '2026-12-01', '2026-12-31', end), 300);
  near(L.earned(S({ payType: 'month', payRate: 300, workOff: ['2026-12-24', '2026-12-25'] }), '2026-12-01', '2026-12-31', end), 300);
});
test('next payday, with short months and the end of the year', () => {
  assert.equal(L.nextPayday(25, D), '2026-12-25'); assert.equal(L.nextPayday(22, D), D); assert.equal(L.nextPayday(5, D), '2027-01-05');
  assert.equal(L.nextPayday(31, '2027-02-10'), '2027-02-28'); assert.equal(L.nextPayday(30, '2028-02-10'), '2028-02-29');
  assert.equal(L.nextPayday(0, D), ''); assert.equal(L.nextPayday(40, D), '');
});
test('stretch reminders only during work and not just before a stop', () => {
  const txt = k => ({ title: k, text: '' }), run = o => L.reminders(L.migrate({ tasks: [], settings: S(o) }), at(D, '07:00'), () => '', null, txt).filter(r => r.id === 'rest');
  const today = run({ workBreaks: 60 }).filter(r => r.occ === D).map(r => new Date(r.at).getHours() + ':' + L.pad(new Date(r.at).getMinutes()));
  assert.deepEqual(today, ['8:30', '9:30', '10:30', '14:30', '15:30', '16:30']);
  assert.equal(run({ workBreaks: 0 }).length, 0); assert.equal(run({ workBreaks: 60, work: false }).length, 0);
  assert.equal(new Set(run({ workBreaks: 30 }).map(r => r.key)).size, run({ workBreaks: 30 }).length);
});
test('habit streak, best and the last 30 days', () => {
  const doneOn = {}; for (const i of [1, 2, 3, 5, 6, 7, 8, 9]) doneOn[L.addDays(D, -i)] = 1;
  const h = L.habitStats(T({ id: 'r', date: '2026-12-12', repeat: { f: 'day', n: 1 }, doneOn }), D);
  assert.deepEqual([h.streak, h.best, h.done, h.due], [3, 5, 8, 10]);
  assert.deepEqual(h.week.map(c => c.s), ['done', 'done', 'miss', 'done', 'done', 'done', 'open']);
  assert.equal(h.grid.length, 84); assert.equal(h.grid[0].k, '2026-10-04'); assert.equal(h.grid[83].s, 'later');
  assert.equal(L.habitStats(T({ date: D }), D), null); assert.equal(L.habitStats(T({ date: D, repeat: { f: 'day', n: 1, after: true } }), D), null);
  assert.equal(L.habitStats(T({ date: '2026-12-30', repeat: { f: 'day', n: 1 } }), D), null);
});
test('a habit on some weekdays leaves the other days empty', () => {
  const h = L.habitStats(T({ date: '2026-12-01', repeat: { f: 'week', n: 1, days: [1, 3] } }), D);
  assert.deepEqual(h.week.map(c => c.s), ['miss', 'none', 'none', 'none', 'none', 'miss', 'none']);
});
test('pasted lists lose their bullets and numbers, not their text', () => {
  const p = L.parseLines('Shopping:\n- eggs\n* rice\n\n1. milk\n២) fish\n☐ soap\n- [x] tea\n✅ salt\r\n3.5 kg beef\n-5 degrees freezer');
  assert.equal(p.head, 'Shopping'); assert.deepEqual(p.items, ['eggs', 'rice', 'milk', 'fish', 'soap', 'tea', 'salt', '3.5 kg beef', '-5 degrees freezer']);
  assert.deepEqual(L.parseLines('Trip\n☐ a\n☐ b'), { head: 'Trip', items: ['a', 'b'], bullets: 2 });
  assert.deepEqual(L.parseLines('one\ntwo'), { head: '', items: ['one', 'two'], bullets: 0 }); assert.deepEqual(L.parseLines(' \n').items, []);
});
test('going back restores tasks and puts newer ones in the trash', () => {
  const now = at(D), st = L.migrate({ tasks: [T({ id: 'a', title: 'changed', up: 5 }), T({ id: 'n', title: 'new', up: 6 })], cats: [{ id: 'c2', name: 'New list', up: 1 }], settings: {} });
  const r = L.goBack(st, { tasks: [{ id: 'a', title: 'first', up: 1 }, { id: 'b', title: 'was deleted', up: 1 }], cats: [{ id: 'c1', name: 'Old', up: 1 }], focus: [] }, now);
  assert.deepEqual(r.tasks.map(t => [t.id, t.title, !!t.deleted]), [['a', 'first', false], ['b', 'was deleted', false], ['n', 'new', true]]);
  assert.ok(r.tasks.every(t => t.up === now)); assert.deepEqual(r.cats.map(c => c.id), ['c1', 'c2']);
});
