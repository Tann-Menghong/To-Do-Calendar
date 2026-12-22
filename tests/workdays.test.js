// Days off for the work countdown: public holidays, days marked off, days worked anyway. Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');
require('../assets/js/holidays.js');                       // sets globalThis.HOLIDAYS, as in the app

const at = (k, t = '12:00') => L.hm(L.pk(k), t).getTime();
const W = o => Object.assign({}, L.DEFAULT_SETTINGS, { work: true, workSched: L.DEF_SCHED(), workLog: {} }, o);
const H = 3600000;

test('a public holiday is a day off: Peace Day, Tuesday 29 December 2026', () => {
  const s = W();
  assert.equal(L.offDay(s, '2026-12-29'), 'Peace Day');
  assert.deepEqual(L.workPeriods(s, '2026-12-29'), []);
  const w = L.workState(s, at('2026-12-28', '18:00'));               // Monday evening
  assert.equal(w.phase, 'next'); assert.equal(w.p.k, '2026-12-30'); assert.equal(w.left, 13.5 * H + 24 * H);
  assert.equal(L.workState(s, at('2026-12-29', '10:00')).phase, 'next');   // no countdown to work on the holiday
});

test('holidays can be switched off, or worked one day at a time', () => {
  assert.equal(L.workPeriods(W({ workHol: false }), '2026-12-29').length, 2);
  assert.equal(L.workPeriods(W({ workOn: ['2026-12-29'] }), '2026-12-29').length, 2);
  const clocked = W({ workLog: { '2026-12-29': { 0: { in: at('2026-12-29', '07:40') } } } });   // tapped Start now anyway
  assert.equal(L.workPeriods(clocked, '2026-12-29').length, 2);
});

test('a day marked off skips work, its countdown and its reminders', () => {
  const s = W({ workOff: ['2026-12-23'] });
  assert.equal(L.offDay(s, '2026-12-23'), 'off');
  const w = L.workState(s, at('2026-12-22', '18:00'));
  assert.equal(w.p.k, '2026-12-24');
  const store = { settings: s, tasks: [] };
  const rem = L.reminders(store, at('2026-12-22', '18:00'), () => '', () => '', k => k);
  assert.ok(!rem.some(r => r.id === 'work' && L.todayKey(r.at) === '2026-12-23'), 'no work reminder on the day off');
  assert.ok(rem.some(r => r.id === 'work' && L.todayKey(r.at) === '2026-12-24'), 'work reminders carry on the next day');
});

test('Khmer New Year 2027 (Wed-Fri) counts down to Saturday morning', () => {
  const w = L.workState(W(), at('2027-04-13', '18:00'));
  assert.equal(w.p.k, '2027-04-17'); assert.equal(w.phase, 'next');
});

test('work moments for the widget: break, back, leave, then the next start, skipping a holiday', () => {
  const m = L.workMarks(W(), at('2026-12-22', '10:00'), 2);
  assert.deepEqual(m.slice(0, 4).map(x => [x.kind, new Date(x.at).getHours() + ':' + String(new Date(x.at).getMinutes()).padStart(2, '0')]),
    [['break', '11:30'], ['back', '13:30'], ['leave', '17:30'], ['start', '7:30']]);
  const hol = L.workMarks(W(), at('2026-12-28', '18:00'), 2);
  assert.ok(!hol.some(x => x.k === '2026-12-29'), 'nothing on Peace Day');
  assert.equal(hol[0].k, '2026-12-30');
  assert.deepEqual(L.workMarks(W({ work: false }), at('2026-12-22', '10:00')), []);
});

test('old days off are tidied away', () => {
  assert.deepEqual(L.pruneDays(['2026-01-01', '2026-12-29', '2026-12-29', 'bad'], '2026-12-22'), ['2026-12-29']);
});
