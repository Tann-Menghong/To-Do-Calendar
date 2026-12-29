'use strict';
// Countdowns: the day they are over, the years of a birthday, and counting up after a day.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');
const at = (k, t = '12:00') => L.hm(L.pk(k), t).getTime();
const T = o => L.normTask(Object.assign({ title: 'x', kind: 'event', created: 1 }, o));

test('without a time a countdown is over when its day begins, and stays in view that day', () => {
  const x = T({ date: '2026-12-29' }), y = T({ date: '2026-12-29', time: '14:30' });
  assert.equal(L.startAt(x, x.date), at('2026-12-29', '00:00'));
  assert.equal(L.startAt(y, y.date), at('2026-12-29', '14:30'));
  assert.equal(L.upcoming([x], at('2026-12-29', '20:00')).length, 1);
  assert.equal(L.upcoming([x], at('2026-12-30', '00:01')).length, 0);
});
test('years: only for a countdown that comes back each year', () => {
  const b = T({ date: '1967-12-29', repeat: { f: 'year', n: 1 } });
  assert.equal(L.nextOcc(b, '2026-12-30'), '2027-12-29');
  assert.equal(L.yearsOn(b, '2027-12-29'), 60);
  assert.equal(L.yearsOn(b, '1967-12-29'), 0);
  assert.equal(L.yearsOn(T({ date: '2020-01-05' }), '2027-01-05'), 0);
  assert.equal(L.yearsOn(T({ date: '2020-01-05', repeat: { f: 'month', n: 1 } }), '2027-01-05'), 0);
  assert.equal(L.yearsOn(T({ kind: 'task', date: '2020-01-05', repeat: { f: 'year', n: 1 } }), '2027-01-05'), 0);
  const leap = T({ date: '2000-02-29', repeat: { f: 'year', n: 1 } });
  assert.equal(L.nextOcc(leap, '2027-01-01'), '2027-02-28');
  assert.equal(L.yearsOn(leap, '2027-02-28'), 27);
});
test('counting up belongs to a countdown that does not repeat', () => {
  assert.equal(L.countsUp(T({ date: '2020-01-05', since: true })), true);
  assert.equal(L.countsUp(T({ date: '2020-01-05' })), false);
  assert.ok(!('since' in T({ kind: 'task', date: '2020-01-05', since: true })));
  assert.ok(!('since' in T({ date: '2020-01-05', since: true, repeat: { f: 'year', n: 1 } })));
});
test('days since a moment change at its time of day', () => {
  const s = at('2023-08-12', '18:00');
  assert.deepEqual(L.elapsed(s, at('2023-08-12', '18:00')), { days: 0, rest: 0 });
  assert.deepEqual(L.elapsed(s, at('2023-08-13', '17:00')), { days: 0, rest: 23 * 3600000 });
  assert.deepEqual(L.elapsed(s, at('2023-08-13', '18:05')), { days: 1, rest: 5 * 60000 });
  assert.deepEqual(L.elapsed(at('2023-08-12', '00:00'), at('2026-12-29', '09:00')), { days: 1235, rest: 9 * 3600000 });
});
test('whole years, months and days', () => {
  const s = (a, b) => { const x = L.span(a, b); return [x.y, x.m, x.d]; };
  assert.deepEqual(s('2023-08-12', '2026-12-29'), [3, 4, 17]);
  assert.deepEqual(s('2023-08-12', '2026-08-11'), [2, 11, 30]);
  assert.deepEqual(s('2023-08-12', '2026-08-12'), [3, 0, 0]);
  assert.deepEqual(s('2026-01-31', '2026-02-28'), [0, 1, 0]);
  assert.deepEqual(s('2026-01-31', '2026-03-01'), [0, 1, 1]);
  assert.deepEqual(s('2024-02-29', '2025-02-28'), [1, 0, 0]);
  assert.deepEqual(s('2026-12-29', '2026-12-29'), [0, 0, 0]);
});
