// Repeat after done, plan my day, the day view's side-by-side places, and links in notes.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');
const at = (k, t = '12:00') => L.hm(L.pk(k), t).getTime();
const T = o => L.normTask(Object.assign({ title: 'x', created: 1 }, o));        // made at the same moment, so the order never depends on the clock
const D = '2026-12-22', now = at(D, '10:02');               // a Tuesday, during morning work
const store = (tasks, settings = {}) => L.migrate({ tasks, settings });
const plan = (tasks, s, k = D, n = now) => { const r = L.planDay(store(tasks, s), k, n); return [r.items.map(x => x.t.id + ' ' + x.time), r.left.map(t => t.id)]; };

test('next date after done', () => {
  assert.equal(L.nextAfter({ f: 'day', n: 10 }, D), '2027-01-01');
  assert.equal(L.nextAfter({ f: 'week', n: 2 }, D), '2027-01-05');
  assert.equal(L.nextAfter({ f: 'month', n: 1 }, '2027-01-31'), '2027-02-28');
  assert.equal(L.nextAfter({ f: 'month', n: 14 }, '2026-12-15'), '2028-02-15');
  assert.equal(L.nextAfter({ f: 'year', n: 1 }, '2028-02-29'), '2029-02-28');
});

test('a repeat-after-done task has one date, stays late until done, and shows on the days it was done', () => {
  const t = T({ id: 'a', date: '2026-12-19', repeat: { f: 'week', n: 1, after: true }, doneOn: { '2026-12-10': 5 } }), st = store([t]);
  assert.deepEqual(L.lateList(st.tasks, now).map(i => i.k), ['2026-12-19']);
  assert.deepEqual(L.occurrences(t, '2026-12-01', '2027-02-01'), ['2026-12-10', '2026-12-19']);
  assert.equal(L.nextOcc(t, D), null); assert.equal(L.showOcc(t, now), '2026-12-19'); assert.equal(L.habitStreak(t, D), 0);
  st.tasks[0].date = '2026-12-30';
  assert.deepEqual(L.upcoming(st.tasks, now).map(i => i.k), ['2026-12-30']);
  assert.equal(L.reminders(st, now, () => 'x').length, 1);
  const ev = T({ kind: 'event', date: '2026-01-05', repeat: { f: 'year', n: 1, after: true } });
  assert.equal(L.nextOcc(ev, D), '2027-01-05');               // countdowns repeat by the calendar
});

test('quick add understands "after done"', () => {
  const r = L.parseQuick('Water plants every 3 days after done', now);
  assert.equal(r.title, 'Water plants'); assert.deepEqual(r.repeat, { f: 'day', n: 3, after: true });
  assert.equal(L.parseQuick('Eat after done work', now).repeat, null);
});

test('plan: fits around timed tasks, best first, with gaps, from now on', () => {
  const ts = [T({ id: 'mid', date: D, time: '10:30', est: 60 }), T({ id: 'late', date: '2026-12-20', prio: 2, est: 20 }), T({ id: 'a', date: D, est: 90 }), T({ id: 'b', date: D }),
    T({ id: 'done', date: D, done: true }), T({ id: 'free', date: '' }), T({ id: 'tom', date: '2026-12-23' }), T({ id: 'ev', date: D, kind: 'event' })];
  const [items, left] = plan(ts, { planTo: '13:30' });
  assert.deepEqual(items, ['late 10:05', 'a 11:35']);          // "a" ends 13:05, "b" (30 min) needs until 13:40
  assert.deepEqual(left, ['b']);
});

test('plan: work tasks inside work hours, the others outside; travel time kept free', () => {
  const ts = [T({ id: 'w', cat: 'work', date: D, est: 60 }), T({ id: 'w2', cat: 'work', date: D, est: 45 }), T({ id: 'h', cat: 'home', date: D, est: 30 }), T({ id: 'big', cat: 'home', date: D, est: 200 })];
  const [items, left] = plan(ts, { work: true });
  assert.deepEqual(items, ['w 10:05', 'h 11:35', 'w2 13:30', 'big 17:35']);
  assert.deepEqual(left, []);
  const [tom] = plan([T({ id: 'm', date: '2026-12-23', est: 30 })], { work: true, workTravel: 25, planFrom: '07:00' }, '2026-12-23');
  assert.deepEqual(tom, ['m 11:35']);                         // 7:00-7:05 is all that is left before leaving home
  const [wk] = plan([T({ id: 'w', cat: 'work', date: D, est: 30 })], {}, D, at(D, '18:00'));
  assert.deepEqual(wk, ['w 18:00']);                          // no work hours set: no limits
  assert.deepEqual(plan([T({ id: 'x', date: D })], {}, D, at(D, '22:00')), [[], ['x']]);
});

test('plan: nothing overlaps on a full day', () => {
  const ts = Array.from({ length: 14 }, (_, i) => T({ id: 't' + i, date: D, est: 15 + (i * 25) % 100, cat: i % 3 ? 'home' : 'work', time: i % 5 === 4 ? '1' + (i % 9) + ':20' : '' }));
  const st = store(ts, { work: true }), r = L.planDay(st, D, now), M = 60000;
  const all = r.items.map(x => [x.at, x.at + x.min * M]).concat(ts.filter(t => t.time).map(t => [L.dueAt(t, D), L.dueAt(t, D) + t.est * M]).filter(x => x[1] > now)).sort((a, b) => a[0] - b[0]);
  for (const x of r.items) for (const y of all) if (y[0] !== x.at) assert.ok(y[1] <= x.at || y[0] >= x.at + x.min * M, x.t.id);
  assert.equal(r.items.length + r.left.length, ts.filter(t => !t.time).length);
});

test('tip offers a plan when two or more tasks have no time', () => {
  assert.ok(L.insights(store([T({ date: D }), T({ date: D })]), now).some(x => x.type === 'plan' && x.n === 2));
  assert.ok(!L.insights(store([T({ date: D }), T({ date: D, time: '15:00' })]), now).some(x => x.type === 'plan'));
});

test('side-by-side places', () => {
  const b = L.lanes([[1, 4], [2, 3], [3, 5], [5, 6], [9, 10]].map(([s, e]) => ({ s, e })));
  assert.deepEqual(b.map(x => [x.lane, x.of]), [[0, 2], [1, 2], [1, 2], [0, 1], [0, 1]]);
  assert.deepEqual(L.lanes([]), []);
});

test('links, mails and phone numbers', () => {
  const r = L.links('See https://www.example.com/a?b=1. or www.test.org, mail a.b@c.com, call 012 345 678 or +855 12-345-679 by 2026-12-25 10:30, order 123456789012');
  assert.deepEqual(r.map(x => x.url), ['https://www.example.com/a?b=1', 'https://www.test.org', 'mailto:a.b@c.com', 'tel:012345678', 'tel:+85512345679']);
  assert.equal(r[0].show, 'example.com/a?b=1');
  assert.deepEqual(L.links('Gym at 6pm'), []); assert.deepEqual(L.links(null), []);
});
