// 2.0.9: travel time to work, the evening preview of tomorrow, and the work hours report. Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');
require('../assets/js/holidays.js');                       // sets globalThis.HOLIDAYS, as in the app

const at = (k, t = '12:00') => L.hm(L.pk(k), t).getTime();
const W = o => Object.assign({}, L.DEFAULT_SETTINGS, { work: true, workSched: L.DEF_SCHED(), workLog: {} }, o);
const M = 60000, H = 60 * M;
const sum = (list, k, eve) => ({ title: (eve ? 'eve ' : 'sum ') + k, text: list.map(i => i.t.title).join(',') });
const wt = kind => ({ title: kind, text: '' });

test('travel time: the start reminder and the widget mark come earlier, only before the first period', () => {
  const s = W({ workTravel: 25, workAhead: 10 });
  const now = at('2026-12-22', '06:00');                                     // Tuesday
  const rem = L.reminders({ settings: s, tasks: [] }, now, () => '', sum, wt).filter(r => r.id === 'work' && L.todayKey(r.at) === '2026-12-22');
  const go = rem.find(r => r.title === 'go');
  assert.ok(go, 'a go-to-work reminder'); assert.equal(go.at, at('2026-12-22', '06:55'));   // 7:30 - 25 min - 10 min
  const back = rem.find(r => r.title === 'back');
  assert.equal(back.at, at('2026-12-22', '13:20'), 'after lunch: no travel time');
  const marks = L.workMarks(s, now, 1).filter(m => m.k === '2026-12-22');
  assert.deepEqual(marks.slice(0, 2).map(m => [m.kind, m.at]), [['go', at('2026-12-22', '07:05')], ['start', at('2026-12-22', '07:30')]]);
  assert.ok(!marks.some(m => m.kind === 'go' && m.at > at('2026-12-22', '12:00')), 'no leave-home mark after lunch');
  assert.ok(!L.workMarks(W(), now, 1).some(m => m.kind === 'go'), 'no travel time set: no mark');
});

test('travel time: no leave-home mark once Start now was tapped', () => {
  const s = W({ workTravel: 30, workLog: { '2026-12-22': { 0: { in: at('2026-12-22', '06:50') } } } });
  assert.ok(!L.workMarks(s, at('2026-12-22', '06:40'), 0).some(m => m.kind === 'go'));
});

test('evening preview: goes out the evening before, for work days and holidays, not for empty days', () => {
  const tasks = [L.normTask({ id: 'a', title: 'Dentist', date: '2026-12-23', time: '15:00' })];
  const s = W({ evening: '20:00' });
  const rem = L.reminders({ settings: s, tasks }, at('2026-12-22', '19:00'), () => '', sum, wt).filter(r => r.id === 'evening');
  const first = rem[0];
  assert.equal(first.at, at('2026-12-22', '20:00')); assert.equal(first.occ, '2026-12-23');
  assert.equal(first.title, 'eve 2026-12-23'); assert.equal(first.text, 'Dentist');
  assert.ok(rem.some(r => r.occ === '2026-12-29'), 'the evening before Peace Day says so');
  assert.ok(rem.some(r => r.occ === '2026-12-24'), 'a work day with no tasks still gets a preview');
  const noWork = L.reminders({ settings: W({ work: false, evening: '20:00' }), tasks }, at('2026-12-22', '19:00'), () => '', sum, wt).filter(r => r.id === 'evening');
  assert.deepEqual(noWork.map(r => r.occ), ['2026-12-23'], 'without work hours: only days with tasks');
  assert.equal(L.reminders({ settings: W(), tasks }, at('2026-12-22', '19:00'), () => '', sum, wt).filter(r => r.id === 'evening').length, 0, 'off by default');
});

test('work report: planned and worked time, late starts and overtime', () => {
  const k = '2026-12-21';                                                     // Monday
  const s = W({ workLog: { [k]: { 0: { in: at(k, '07:45') }, 1: { out: at(k, '18:30') } } } });
  const r = L.workReport(s, k, k, at('2026-12-22', '09:00'));
  assert.equal(r.planned, 8 * H);
  assert.equal(r.worked, 4 * H + 5 * H);                                     // 7:45 start keeps 4 h; left 18:30 = 5 h
  assert.equal(r.late, 1); assert.equal(r.over, H); assert.equal(r.days, 1);
});

test('work report: a week counts only time already worked, and holidays plan nothing', () => {
  const r = L.workReport(W(), '2026-12-27', '2027-01-02', at('2026-12-28', '10:00'));   // Sun 27 Dec - Sat 2 Jan
  const by = Object.fromEntries(r.list.map(d => [d.k, d]));
  assert.equal(by['2026-12-28'].worked, 2.5 * H);                            // Monday so far
  assert.equal(by['2026-12-29'].planned, 0); assert.equal(by['2026-12-29'].off, 'Peace Day');
  assert.equal(by['2027-01-01'].off, "New Year's Day");
  assert.equal(r.list.length, 7); assert.equal(r.late, 0); assert.equal(r.over, 0);
});
