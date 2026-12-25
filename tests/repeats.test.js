// Repeats with long gaps between two days.
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');
const at = (k, t = '12:00') => L.hm(L.pk(k), t).getTime(), D = '2026-12-22', now = at(D);
const T = o => L.normTask(Object.assign({ title: 'x' }, o));

test('nextOcc finds days that are years away', () => {
  const pass = T({ date: '2025-03-10', repeat: { f: 'year', n: 10 } }), three = T({ date: '2026-06-01', repeat: { f: 'year', n: 3 } });
  assert.equal(L.nextOcc(pass, D), '2035-03-10'); assert.equal(L.nextOcc(three, D), '2029-06-01');
  assert.equal(L.nextOcc(T({ date: '2026-01-31', repeat: { f: 'month', n: 30 } }), D), '2028-07-31');
  assert.equal(L.nextOcc(T({ date: '2024-02-29', repeat: { f: 'year' } }), D), '2027-02-28');
  assert.deepEqual(L.upcoming([pass, three], now).map(i => i.k), ['2029-06-01', '2035-03-10']);
  assert.equal(L.showOcc(pass, now), '2035-03-10');
});

test('nextOcc by month and year agrees with the calendar, day by day', () => {
  for (const [date, f, n] of [['2026-01-31', 'month', 1], ['2026-11-30', 'month', 3], ['2024-02-29', 'year', 1], ['2026-12-22', 'month', 2], ['2025-08-15', 'year', 2]]) {
    const t = T({ date, repeat: { f, n } }), days = L.occurrences(t, date, '2029-12-31');           // it looks 1500 days ahead
    for (let k = '2025-01-01', j = 0; k < '2027-03-01'; k = L.addDays(k, 11)) { while (days[j] < k) j++; assert.equal(L.nextOcc(t, k), days[j], `${date} every ${n} ${f} from ${k}`); }
  }
});

test('nextOcc stops at the end date and steps over skipped days', () => {
  assert.equal(L.nextOcc(T({ date: '2026-06-01', repeat: { f: 'year', n: 3, until: '2029-05-31' } }), D), null);
  assert.equal(L.nextOcc(T({ date: '2026-01-05', repeat: { f: 'month' }, skip: { '2027-01-05': 1 } }), D), '2027-02-05');
  assert.equal(L.nextOcc(T({ date: '2026-12-22', repeat: { f: 'week', n: 99 }, skip: { '2028-11-14': 1 } }), '2026-12-23'), '2030-10-08');
});
