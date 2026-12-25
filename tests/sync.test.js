// Things that must stay gone, and things that must survive a restart.
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');
const at = (k, t = '12:00') => L.hm(L.pk(k), t).getTime(), D = '2026-12-22', now = at(D), DAY = 86400000;
const store = (tasks, o) => L.migrate(Object.assign({ tasks }, o));

test('a task or list deleted for good does not come back from the PC copy', () => {
  const pc = { tasks: [{ id: 'a', title: 'A', up: 5 }, { id: 'b', title: 'B', up: 5 }], cats: [{ id: 'work', name: 'Work', up: 1 }, { id: 'home', name: 'Home', up: 1 }] };
  const phone = store(JSON.parse(JSON.stringify(pc.tasks)), { cats: JSON.parse(JSON.stringify(pc.cats)) });
  L.forget(phone, ['a', 'work'], now);
  assert.deepEqual([phone.tasks.map(t => t.id), phone.cats.map(c => c.id)], [['b'], ['home']]);
  const m = L.merge(phone, pc);
  assert.deepEqual([m.tasks.map(t => t.id), m.cats.map(c => c.id)], [['b'], ['home']]);
  assert.equal(m.gone.a, now);
  // the other side learns it too, and passes it on
  const other = L.merge(store(pc.tasks, { cats: pc.cats }), { tasks: phone.tasks, cats: phone.cats, gone: phone.gone });
  assert.deepEqual([other.tasks.map(t => t.id), other.cats.map(c => c.id)], [['b'], ['home']]);
});

test('an item changed after it was deleted for good stays', () => {
  const m = L.merge(store([], { gone: { a: now } }), { tasks: [{ id: 'a', title: 'A', up: now + 1 }] });
  assert.deepEqual(m.tasks.map(t => t.id), ['a']);
});

test('trash emptied after 30 days is remembered for about a year, then forgotten', () => {
  const s = store([{ id: 'old', title: 'O', up: now - 31 * DAY, deleted: now - 31 * DAY }, { id: 'new', title: 'N', up: now, deleted: now }], { gone: { ancient: now - 500 * DAY } });
  L.purge(s, now);
  assert.deepEqual(s.tasks.map(t => t.id), ['new']); assert.deepEqual(Object.keys(s.gone), ['old']);
  assert.deepEqual(L.merge(s, { tasks: [{ id: 'old', title: 'O', up: now - 60 * DAY }] }).tasks.map(t => t.id), ['new']);
});

test('the focus timer survives a restart; broken data does not', () => {
  const run = { task: 'a', title: 'A', phase: 'work', left: 1500000, endAt: now + 60000, start: now };
  assert.deepEqual(L.migrate(JSON.stringify({ tasks: [], run })).run, run);
  for (const bad of [undefined, null, 'x', {}, { phase: 'work' }, { phase: 'nap', left: 1, endAt: 0 }]) assert.equal(L.migrate({ tasks: [], run: bad }).run, null);
});

test('a countdown is never done', () => {
  const t = L.normTask({ title: 'Trip', kind: 'event', date: D, done: true, doneAt: 5, doneOn: { [D]: 1 } });
  assert.deepEqual([t.done, t.doneAt, t.doneOn], [false, 0, {}]);
});
