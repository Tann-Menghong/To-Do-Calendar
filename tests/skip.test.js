// One day skipped in a repeating task, and reminders for tasks that repeat rarely.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');
const D = '2026-12-22', now = L.hm(L.pk(D), '10:00').getTime();
const T = o => L.normTask(Object.assign({ id: 'a', title: 'x' }, o));
const days = tasks => L.reminders(L.migrate({ tasks, settings: { allDayTime: '09:00' } }), now, () => '', null, null).map(r => r.occ);

test('a skipped day is gone, the others stay, and a streak goes on over it', () => {
  const t = T({ date: '2026-12-19', time: '18:00', repeat: { f: 'day', n: 1 }, skip: { '2026-12-21': 1, '2026-12-23': 1 }, doneOn: { '2026-12-19': 1, '2026-12-20': 1 } });
  assert.deepEqual(L.occurrences(t, '2026-12-19', '2026-12-25'), ['2026-12-19', '2026-12-20', '2026-12-22', '2026-12-24', '2026-12-25']);
  assert.equal(L.nextOcc(t, '2026-12-23'), '2026-12-24'); assert.equal(L.habitStreak(t, D), 2);
  assert.ok(!days([t]).includes('2026-12-23')); assert.deepEqual(L.lateList([t], L.hm(L.pk('2026-12-23'), '20:00').getTime()), []);
  assert.equal(L.normTask({ title: 'x', skip: 'bad' }).skip, undefined);
});
test('rare repeats always have their next two reminders', () => {
  assert.deepEqual(days([T({ date: '2026-01-20', repeat: { f: 'month', n: 1 } })]), ['2027-01-20', '2027-02-20']);
  assert.deepEqual(days([T({ date: '2020-12-01', repeat: { f: 'year', n: 1 } })]), ['2027-12-01', '2028-12-01']);
  assert.deepEqual(days([T({ date: '2026-12-01', repeat: { f: 'month', n: 1, until: '2027-01-15' } })]), ['2027-01-01']);
  assert.equal(new Set(days([T({ date: '2026-12-01', repeat: { f: 'day', n: 1 } })])).size, 21);
});
