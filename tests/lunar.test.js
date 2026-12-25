// The Khmer lunar calendar. The dates of the lunar holidays are the published ones for 2026 and 2027.
const test = require('node:test'), assert = require('node:assert/strict');
require('../assets/js/holidays.js'); require('../assets/js/lunar.js');
const L = require('../assets/js/logic.js'), M = globalThis.LUNAR, H = globalThis.HOLIDAYS;
const is = (k, d, up, month) => { const r = M.get(k); assert.deepEqual([r.d, r.up, M.month(r.m, 'en')], [d, up, month], k); };

test('lunar holidays fall on their moon day', () => {
  for (const k of ['2026-05-01', '2027-05-20']) { assert.match(H.get(k, 'en'), /Visak Bochea/); is(k, 15, true, 'Pisakh'); }
  for (const k of ['2026-05-05', '2027-05-24']) { assert.match(H.get(k, 'en'), /Ploughing/); is(k, 4, false, 'Pisakh'); }
  for (const k of ['2026-10-11', '2027-09-30']) { assert.match(H.get(k, 'en'), /Pchum Ben/); is(k, 15, false, 'Phatrabot'); }
  for (const k of ['2026-11-24', '2027-11-13']) { assert.match(H.get(k, 'en'), /Water Festival/); is(k, 15, true, 'Kadeuk'); }
});

test('the Buddhist year changes the day after Visak Bochea', () => {
  assert.deepEqual(['2026-05-01', '2026-05-02', '2026-12-25', '2027-05-20', '2027-05-21'].map(k => M.get(k).be), [2569, 2570, 2570, 2570, 2571]);
});

test('a year with a second Asadh has 13 months, a long Jesth has 30 days', () => {
  const months = y => { const out = []; for (let k = `${y}-01-01`; k <= `${y}-12-31`; k = L.addDays(k, 1)) { const r = M.get(k); if (r.d === 1 && r.up) out.push(M.month(r.m, 'en')); } return out; };
  assert.ok(months(2026).includes('Second Asadh') && !months(2026).includes('Asadh'));
  assert.ok(months(2027).includes('Asadh') && !months(2027).includes('First Asadh'));
  assert.equal(M.get('2025-06-25').holy, 4); is('2025-06-25', 15, false, 'Jesth');
});

test('201 years: no day is missing, four holy days a month, and 15 waxing is the full moon', () => {
  let prev = null, holy = [], len = 0, off = 0;
  for (let t = Date.UTC(1900, 0, 1); t <= Date.UTC(2100, 11, 31); t += 86400000) {
    const k = new Date(t).toISOString().slice(0, 10), r = M.get(k), first = r.d === 1 && r.up;
    if (prev && first) { assert.ok((len === 29 || len === 30) && prev.holy === 4, k); assert.deepEqual(holy, [1, 2, 3, 4], k); holy = []; len = 0; }
    else if (prev) assert.ok(r.m === prev.m && (r.d === prev.d + 1 || (r.d === 1 && !r.up && prev.d === 15)), k);
    if (r.holy) holy.push(r.holy);
    if (r.holy === 2) { const age = ((t + 43200000 - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 % 29.530588853 + 29.530588853) % 29.530588853; off = Math.max(off, Math.abs(age - 14.765)); }
    prev = r; len++;
  }
  assert.ok(off < 2, 'days from the mean full moon: ' + off);
});

test('outside 1900-2100 there is no moon day', () => {
  assert.equal(M.get('1899-12-31'), null); assert.equal(M.get('2101-01-01'), null); assert.equal(M.get(''), null);
  is('1900-01-01', 1, true, 'Boss'); assert.ok(M.get('2100-12-31')); assert.equal(M.month(0, 'km'), 'មិគសិរ');
});
