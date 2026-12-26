'use strict';
/* Events of the phone's own calendars: which days they are on, and that free time, Plan my day and "clashes with" know them. */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/logic.js');
const at = (k, t) => L.hm(L.pk(k), t).getTime(), utc = k => Date.parse(k + 'T00:00:00Z');
const ev = (t, s, e, o = {}) => Object.assign({ id: '1', t, s, e }, o);
const titles = m => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.map(e => e.t)]));

test('events of the phone go to their days', () => {
  const raw = [
    ev('Meeting', at('2026-12-25', '10:00'), at('2026-12-25', '11:00')),
    ev('Night bus', at('2026-12-25', '22:00'), at('2026-12-26', '06:00')),
    ev('Until midnight', at('2026-12-27', '20:00'), at('2026-12-28', '00:00')),
    ev('A moment', at('2026-12-29', '08:00'), at('2026-12-29', '08:00')),
    ev('Conference', utc('2026-12-30'), utc('2027-01-02'), { a: 1 }),
    ev('Birthday', utc('2026-12-25'), utc('2026-12-26'), { a: 1 }), null, { t: 'no times' }, ev('ends before it starts', 9e12, 8e12)
  ];
  assert.deepEqual(titles(L.phoneDays(raw, '2026-12-01', '2026-12-31')), {
    '2026-12-25': ['Birthday', 'Meeting', 'Night bus'], '2026-12-26': ['Night bus'], '2026-12-27': ['Until midnight'], '2026-12-29': ['A moment'],
    '2026-12-30': ['Conference'], '2026-12-31': ['Conference'] });
  assert.deepEqual(titles(L.phoneDays(raw, '2027-01-01', '2027-01-31')), { '2027-01-01': ['Conference'] });
  assert.deepEqual(L.phoneDays('broken', '2026-12-01', '2026-12-31'), {});
});

test('the phone\'s events count as taken time', () => {
  const now = at('2026-12-25', '09:00'), store = L.migrate({ tasks: [
    { id: 'a', title: 'Call', date: '2026-12-25', est: 60, prio: 2 }, { id: 'b', title: 'Clean', date: '2026-12-25', est: 30 }], settings: { planFrom: '07:00', planTo: '21:30' } });
  const phone = [ev('Meeting', at('2026-12-25', '09:30'), at('2026-12-25', '11:00'))];
  assert.equal(L.freeTime(store, now), null);
  assert.deepEqual(L.freeTime(store, now, phone), { min: 30, at: phone[0].s, kind: 'phone', title: 'Meeting' });
  assert.deepEqual(L.whatNow(store, now).list.map(x => [x.i.t.title, ...x.why]), [['Call', 'today', 'high'], ['Clean', 'today']]);
  assert.deepEqual(L.whatNow(store, now, false, phone).list.map(x => [x.i.t.title, ...x.why]), [['Clean', 'today', 'fits'], ['Call', 'today', 'high', 'long']]);      // what fits before the meeting comes first
  const plan = more => L.planDay(store, '2026-12-25', now, more).items.map(x => x.time + ' ' + x.t.title);
  assert.deepEqual(plan([]), ['09:00 Call', '10:05 Clean']);
  assert.deepEqual(plan(phone), ['11:05 Call', '12:10 Clean']);
});

test('a task at the same time as an event of the phone', () => {
  const phone = [ev('Meeting', at('2026-12-25', '10:00'), at('2026-12-25', '10:45')), ev('A moment', at('2026-12-25', '15:00'), at('2026-12-25', '15:00'))];
  const hit = (time, est) => (L.phoneClash(phone, { time, est }, '2026-12-25') || {}).t;
  assert.equal(hit('10:30'), 'Meeting'); assert.equal(hit('09:45'), 'Meeting'); assert.equal(hit('09:30'), undefined); assert.equal(hit('10:45'), undefined);
  assert.equal(hit('09:00', 90), 'Meeting'); assert.equal(hit('14:45'), 'A moment'); assert.equal(hit('15:00'), 'A moment'); assert.equal(hit('15:05'), undefined); assert.equal(hit(''), undefined);
  assert.equal(L.phoneClash(phone, { time: '10:30' }, '2026-12-26'), null);
});
