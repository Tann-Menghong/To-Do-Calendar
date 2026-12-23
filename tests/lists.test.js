// Tasks with no date, own order, date groups, time needed, "what now?" and the Google Tasks import.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');
const at = (k, t = '12:00') => L.hm(L.pk(k), t).getTime();
const T = o => L.normTask(Object.assign({ title: 'x' }, o));
const D = '2026-12-22', now = at(D, '10:00');               // a Tuesday
const store = (tasks, settings = {}) => L.migrate({ tasks, settings });

test('a task may have no date, but a repeat, a time or a countdown needs one', () => {
  assert.equal(T({ date: '' }).date, '');
  assert.equal(L.migrate(JSON.stringify({ tasks: [T({ date: '' })] })).tasks[0].date, '');
  const today = L.todayKey();
  assert.equal(T({ date: '', repeat: { f: 'day', n: 1 } }).date, today);
  assert.equal(T({ date: '', time: '09:00' }).date, today);
  assert.equal(T({ date: '', kind: 'event' }).date, today);
  assert.equal(T({ date: 'junk' }).date, today);
  assert.equal(T({}).date, today);
});

test('a task with no date is never late, never upcoming, never on a day and never rings', () => {
  const t = T({ id: 'u', date: '', rems: [0, 60] }), st = store([t]);
  assert.deepEqual(L.lateList(st.tasks, now), []);
  assert.deepEqual(L.upcoming(st.tasks, now), []);
  assert.deepEqual(L.instances(st.tasks, '2000-01-01', '2100-01-01'), []);
  assert.deepEqual(L.reminders(st, now, () => 'x'), []);
  assert.equal(L.nextOcc(t, D), null);
  assert.deepEqual(L.clashes(st.tasks, t, ''), []);
  assert.deepEqual(L.insights(st, now), []);
  assert.match(L.csv(st, { repeat: () => '' }), /x,task,,,/);
});

test('finished tasks with no date count as done but not as on time', () => {
  const st = store([T({ date: '', done: true, doneAt: now }), T({ date: D, done: true, doneAt: now }), T({ date: '2026-12-20', done: true, doneAt: now })]);
  const s = L.stats(st, now);
  assert.equal(s.total, 3); assert.equal(s.onTime, 50);
});

test('own order: newest on top, moves stick, hidden tasks keep their place', () => {
  const a = T({ id: 'a', created: 1000 }), b = T({ id: 'b', created: 2000 }), c = T({ id: 'c', created: 3000 }), h = T({ id: 'h', created: 2500 });
  const ids = () => [a, b, c, h].sort(L.byOrder).map(t => t.id).join('');
  assert.equal(ids(), 'chba');
  assert.equal(L.reorder([a, c, b], 5), 3);                 // h is filtered out
  assert.equal(ids(), 'ahcb');
  assert.equal(a.up, 5);
  assert.equal(L.reorder([a, c, b]), 0);
  const same = [1, 2, 3].map(i => T({ id: 's' + i, created: 1766380000000 }));
  L.reorder([same[2], same[0], same[1]]);
  assert.deepEqual(same.slice().sort(L.byOrder).map(t => t.id), ['s3', 's1', 's2']);
});

test('date groups', () => {
  const g = (o, k) => { const t = T(o); return L.groupOf({ t, k: k ?? t.date, due: L.dueAt(t, k ?? t.date), done: false }, now); };
  assert.equal(g({ date: '' }), 'none');
  assert.equal(g({ date: '2026-12-21' }), 'late');
  assert.equal(g({ date: D, time: '08:00' }), 'late');
  assert.equal(g({ date: D }), 'today');
  assert.equal(g({ date: '2026-12-23' }), 'tomorrow');
  assert.equal(g({ date: '2026-12-29' }), 'week');
  assert.equal(g({ date: '2026-12-30' }), 'later');
});

test('a repeating task moves to its next day once today is done', () => {
  const t = T({ date: '2026-12-01', repeat: { f: 'day', n: 1 } });
  assert.equal(L.showOcc(t, now), D);
  t.doneOn[D] = now;
  assert.equal(L.showOcc(t, now), '2026-12-23');
});

test('quick add: star and time needed', () => {
  const r = L.parseQuick('Write report ~45m * tomorrow', now);
  assert.equal(r.title, 'Write report'); assert.equal(r.star, true); assert.equal(r.est, 45); assert.equal(r.date, '2026-12-23');
  assert.equal(L.parseQuick('Clean ~2h', now).est, 120);
  assert.equal(L.parseQuick('Clean ~1.5 hours', now).est, 90);
  const p = L.parseQuick('Buy 5*3 tiles', now);
  assert.equal(p.star, false); assert.equal(p.title, 'Buy 5*3 tiles'); assert.equal(p.date, null);
});

test('minutes planned today include overdue tasks once, not done ones or countdowns', () => {
  const ts = [T({ date: D, est: 30 }), T({ date: D, time: '08:00', est: 15 }), T({ date: '2026-12-20', est: 60 }), T({ date: D, est: 99, done: true }), T({ date: D, est: 99, kind: 'event' }), T({ date: '', est: 99 }), T({ date: D })];
  assert.deepEqual(L.planLoad(ts, D, now), { min: 105, n: 4 });
});

test('what now: free time runs to the next work time or timed task', () => {
  assert.equal(L.freeTime(store([]), now), null);
  const w = L.freeTime(store([], { work: true }), now);
  assert.equal(w.kind, 'break'); assert.equal(w.min, 90);     // work until 11:30
  const f = L.freeTime(store([T({ title: 'Call', date: D, time: '10:40' })], { work: true }), now);
  assert.equal(f.kind, 'task'); assert.equal(f.title, 'Call'); assert.equal(f.min, 40);
  assert.equal(L.freeTime(store([], { work: true }), at(D, '20:00')), null);   // tomorrow's work is far away
});

test('what now: urgent first, too long last, never done, far or repeated-and-done tasks', () => {
  const run = { f: 'day', n: 1 };
  const st = store([
    T({ id: 'far', date: '2027-02-01', prio: 2 }), T({ id: 'done', date: D, done: true }), T({ id: 'habit', date: '2026-12-01', repeat: run, doneOn: { [D]: 1 } }),
    T({ id: 'idea', date: '' }), T({ id: 'big', date: D, est: 240 }), T({ id: 'fits', date: D, est: 30 }), T({ id: 'late', date: '2026-12-20', prio: 2 }), T({ id: 'star', date: '', star: true })
  ], { work: true });
  const r = L.whatNow(st, now);
  assert.deepEqual(r.list.map(x => x.i.t.id), ['late', 'fits', 'star', 'idea', 'big']);
  assert.deepEqual(r.list[0].why, ['late', 'high']);
  assert.ok(r.list[1].why.includes('fits')); assert.ok(r.list[4].why.includes('long'));
});

test('Google Tasks export: lists, steps, stars, dates, done; junk is refused', () => {
  const j = { kind: 'tasks#taskLists', items: [
    { title: 'My Tasks', items: [
      { id: 'A', title: 'Trip', status: 'needsAction', due: '2026-12-25T00:00:00Z', notes: 'pack', updated: '2026-12-01T10:00:00Z', starred: true },
      { id: 'B', title: 'Passport', parent: 'A', status: 'completed' }, { id: 'C', title: 'Photo', parent: 'B', status: 'needsAction' },
      { id: 'E', title: 'Old', status: 'completed', completed: '2026-12-02T10:00:00Z' }, { id: 'F', title: '  ' }, { id: 'G', title: 'gone', deleted: true },
      { id: 'H', title: 'Timed', status: 'needsAction', scheduled_time: [{ current: true, start: '2026-12-26T09:30:00' }] } ] },
    { title: 'Empty', items: [] }, { title: 'No items' } ] };
  const r = L.parseGTasks(JSON.stringify(j));
  assert.equal(r.length, 1); assert.equal(r[0].name, 'My Tasks');
  const [trip, old, timed] = r[0].tasks;
  assert.equal(r[0].tasks.length, 3);
  assert.equal(trip.id, 'gt-A'); assert.equal(trip.date, '2026-12-25'); assert.equal(trip.time, ''); assert.equal(trip.star, true); assert.equal(trip.notes, 'pack');
  assert.deepEqual(trip.subs, [{ t: 'Passport', d: true }, { t: 'Photo', d: false }]);
  assert.equal(old.done, true); assert.equal(old.date, ''); assert.equal(old.doneAt, Date.parse('2026-12-02T10:00:00Z'));
  assert.equal(timed.date, '2026-12-26'); assert.equal(timed.time, '09:30');
  assert.deepEqual(L.parseGTasks('nope'), []);
  assert.deepEqual(L.parseGTasks('{"tasks":[]}'), []);
  assert.deepEqual(L.parseGTasks('null'), []);
});
