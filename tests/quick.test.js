// Quick add in everyday English and Khmer, and repeats such as "the first Monday", "the last day" and holy days.
const test = require('node:test'), assert = require('node:assert/strict');
require('../assets/js/lunar.js');
const L = require('../assets/js/logic.js');
const at = (k, t = '10:00') => L.hm(L.pk(k), t).getTime(), D = '2026-12-26', now = at(D);              // a Saturday
const T = o => L.normTask(Object.assign({ title: 'x', id: 'a' }, o));
const q = (s, n = now) => { const r = L.parseQuick(s, n, L.DEFAULT_CATS); return [r.title, r.date, r.time, r.repeat]; };
const same = (list, n) => { for (const [s, ...want] of list) assert.deepEqual(q(s, n), [want[0], want[1], want[2] || '', want[3] || null], s); };
const wk = (...days) => ({ f: 'week', n: 1, days }), nth = (n, dow) => ({ f: 'month', n: 1, nth: n, dow }), END = { f: 'month', n: 1, nth: -1 }, M = { f: 'month', n: 1 }, DAY = { f: 'day', n: 1 };

test('quick add: repeats on the first Monday, the last day, every other week', () => same([
  ['Team lunch every first friday', 'Team lunch', '2027-01-01', '', nth(1, 5)],
  ['Report first monday of every month at 9', 'Report', '2027-01-04', '09:00', nth(1, 1)],
  ['Club every 3rd thursday of the month', 'Club', '2027-01-21', '', nth(3, 4)],
  ['Club every second thursday of the month', 'Club', '2027-01-14', '', nth(2, 4)],
  ['Pay loan every month on the last friday', 'Pay loan', '2027-01-29', '', nth(-1, 5)],
  ['Pay staff every last day of the month', 'Pay staff', '2026-12-31', '', END], ['Backup every month end', 'Backup', '2026-12-31', '', END], ['Backup at the end of every month', 'Backup', '2026-12-31', '', END],
  ['Rent every 1st', 'Rent', '2027-01-01', '', M], ['Rent the 15th of every month', 'Rent', '2027-01-15', '', M], ['Rent every first of the month', 'Rent', '2027-01-01', '', M],
  ['Vitamins every other monday 8am', 'Vitamins', '2026-12-28', '08:00', { f: 'week', n: 2, days: [1] }], ['Vitamins every second monday', 'Vitamins', '2026-12-28', '', { f: 'week', n: 2, days: [1] }],
  ['Water plants every second day', 'Water plants', D, '', { f: 'day', n: 2 }], ['Check oil every 2nd month', 'Check oil', D, '', { f: 'month', n: 2 }],
  ['Work every mon to fri', 'Work', '2026-12-28', '', { f: 'wkd', n: 1 }], ['Clean every weekend', 'Clean', D, '', wk(0, 6)], ['Yoga on tuesdays and thursdays', 'Yoga', '2026-12-29', '', wk(2, 4)],
  ['Pagoda every holy day', 'Pagoda', '2027-01-01', '', { f: 'holy', n: 1 }]
]));

test('quick add: "until" and "for 5 days" end a repeat, they are not its first day', () => same([
  ['Take medicine every day until jan 10', 'Take medicine', D, '', Object.assign({}, DAY, { until: '2027-01-10' })],
  ['Take medicine every day for 5 days', 'Take medicine', D, '', Object.assign({}, DAY, { until: '2026-12-30' })],
  ['Course every monday until the end of next month', 'Course', '2026-12-28', '', Object.assign(wk(1), { until: '2027-01-31' })],
  ['Course every day for 2 weeks at 8pm', 'Course', D, '20:00', Object.assign({}, DAY, { until: '2027-01-08' })],
  ['Paint every 2 days until friday', 'Paint', D, '', { f: 'day', n: 2, until: '2027-01-01' }],
  ['Wait for 5 days', 'Wait for 5 days', null]
]));

test('quick add: the part of the day tells 8 in the evening from 8 in the morning', () => {
  same([
    ['Dinner tonight at 8', 'Dinner', D, '20:00'], ['Run tomorrow morning at 6', 'Run', '2026-12-27', '06:00'], ['Movie this evening at 7', 'Movie', D, '19:00'], ['Gym at 6 in the morning', 'Gym', '2026-12-27', '06:00'],
    ['Take medicine every morning', 'Take medicine', '2026-12-27', '09:00', DAY], ['Take medicine every morning at 6', 'Take medicine', '2026-12-27', '06:00', DAY], ['Lock the shop every night', 'Lock the shop', D, '20:00', DAY],
    ['Party friday night', 'Party', '2027-01-01', '20:00'], ['Meeting tomorrow morning 9am', 'Meeting', '2026-12-27', '09:00'], ['Call at 5', 'Call', D, '17:00'], ['Call at 5:30', 'Call', '2026-12-27', '05:30'],
    // the word stays when it is part of the title
    ['Buy evening dress', 'Buy evening dress', null], ['Movie night friday', 'Movie night', '2027-01-01', ''], ['Morning run tomorrow', 'Morning run', '2026-12-27', '09:00'], ['Morning run', 'Morning run', null], ['Lunch at noon with Bob', 'Lunch with Bob', D, '12:00']
  ]);
  same([['Dinner this evening', 'Dinner', D, ''], ['Dinner tonight at 1', 'Dinner', '2026-12-27', '01:00']], at(D, '21:30'));
});

test('quick add: days of this and next month, next week', () => same([
  ['Meeting last friday of the month 3pm', 'Meeting', '2027-01-29', '15:00'], ['Send bills end of the month', 'Send bills', '2026-12-31'], ['Send bills by the end of next month', 'Send bills', '2027-01-31'], ['Exam first monday of next month', 'Exam', '2027-01-04'],
  ['Meeting friday next week', 'Meeting', '2027-01-01'], ['Meeting next week', 'Meeting', '2026-12-28'], ['Trip this weekend', 'Trip', D], ['Call in half an hour', 'Call', D, '10:30'], ['Check in 2 months', 'Check', '2027-02-26']
]));

test('quick add in Khmer: repeats', () => same([
  ['ប្រជុំ រាល់ថ្ងៃច័ន្ទ ម៉ោង ៩ ព្រឹក', 'ប្រជុំ', '2026-12-28', '09:00', wk(1)], ['ប្រជុំរាល់ថ្ងៃច័ន្ទ និង ពុធ', 'ប្រជុំ', '2026-12-28', '', wk(1, 3)], ['ធ្វើការ រាល់ថ្ងៃច័ន្ទ ដល់ សុក្រ', 'ធ្វើការ', '2026-12-28', '', { f: 'wkd', n: 1 }],
  ['ធ្វើការ រាល់ថ្ងៃធ្វើការ', 'ធ្វើការ', '2026-12-28', '', { f: 'wkd', n: 1 }], ['ហាត់ប្រាណ រៀងរាល់ថ្ងៃ', 'ហាត់ប្រាណ', D, '', DAY], ['លេបថ្នាំ រាល់ព្រឹក', 'លេបថ្នាំ', '2026-12-27', '07:00', DAY], ['លេបថ្នាំ រាល់ព្រឹក ម៉ោង ៦', 'លេបថ្នាំ', '2026-12-27', '06:00', DAY],
  ['បង់ថ្លៃផ្ទះ រាល់ថ្ងៃទី១', 'បង់ថ្លៃផ្ទះ', '2027-01-01', '', M], ['បង់ថ្លៃផ្ទះ ថ្ងៃទី ១៥ រាល់ខែ', 'បង់ថ្លៃផ្ទះ', '2027-01-15', '', M], ['បង់ប្រាក់ រាល់ចុងខែ', 'បង់ប្រាក់', '2026-12-31', '', END], ['បង់ប្រាក់ រាល់ដើមខែ', 'បង់ប្រាក់', '2027-01-01', '', M],
  ['ប្រជុំ រាល់ថ្ងៃច័ន្ទទី១ នៃខែ', 'ប្រជុំ', '2027-01-04', '', nth(1, 1)], ['ប្រជុំ រាល់ខែ ថ្ងៃសុក្រចុងក្រោយ', 'ប្រជុំ', '2027-01-29', '', nth(-1, 5)], ['ប្រជុំ ថ្ងៃសុក្រដំបូងនៃរាល់ខែ', 'ប្រជុំ', '2027-01-01', '', nth(1, 5)],
  ['ទៅវត្ត រាល់ថ្ងៃសីល', 'ទៅវត្ត', '2027-01-01', '', { f: 'holy', n: 1 }], ['ស្រោចផ្កា រាល់ ៣ ថ្ងៃ', 'ស្រោចផ្កា', D, '', { f: 'day', n: 3 }], ['ស្រោចផ្កា បីថ្ងៃម្តង', 'ស្រោចផ្កា', D, '', { f: 'day', n: 3 }],
  ['ប្រជុំ រាល់អាទិត្យ', 'ប្រជុំ', D, '', { f: 'week', n: 1 }], ['ទៅលេងម៉ាក់ រាល់ថ្ងៃអាទិត្យ', 'ទៅលេងម៉ាក់', '2026-12-27', '', wk(0)], ['សម្អាតផ្ទះ រាល់ចុងសប្តាហ៍', 'សម្អាតផ្ទះ', D, '', wk(0, 6)],
  ['លេបថ្នាំ រាល់ថ្ងៃ រហូតដល់ថ្ងៃទី ១០ ខែមករា', 'លេបថ្នាំ', D, '', Object.assign({}, DAY, { until: '2027-01-10' })], ['លេបថ្នាំ រាល់ថ្ងៃ រយៈពេល ៥ ថ្ងៃ', 'លេបថ្នាំ', D, '', Object.assign({}, DAY, { until: '2026-12-30' })],
  ['ស្រោចផ្កា រាល់ ៣ ថ្ងៃ ក្រោយធ្វើរួច', 'ស្រោចផ្កា', D, '', { f: 'day', n: 3, after: true }]
]));

test('quick add in Khmer: dates and times', () => same([
  ['ពិធីមង្គលការ ថ្ងៃទី ១៥ ខែមករា', 'ពិធីមង្គលការ', '2027-01-15'], ['ពិធីមង្គលការ ថ្ងៃទី១៥ ខែ២ ឆ្នាំ២០២៨', 'ពិធីមង្គលការ', '2028-02-15'], ['បង់ពន្ធ ថ្ងៃទី ២០', 'បង់ពន្ធ', '2027-01-20'], ['បង់ពន្ធ ថ្ងៃទី ៥ ខែក្រោយ', 'បង់ពន្ធ', '2027-01-05'], ['បង់ពន្ធ ចុងខែកុម្ភៈ', 'បង់ពន្ធ', '2027-02-28'],
  ['យកឡាន ៣ ថ្ងៃទៀត', 'យកឡាន', '2026-12-29'], ['យកឡាន ពីរសប្តាហ៍ទៀត', 'យកឡាន', '2027-01-09'], ['ទូរស័ព្ទទៅម៉ាក់ ២ ម៉ោងទៀត', 'ទូរស័ព្ទទៅម៉ាក់', D, '12:00'], ['ទូរស័ព្ទទៅម៉ាក់ កន្លះម៉ោងទៀត', 'ទូរស័ព្ទទៅម៉ាក់', D, '10:30'],
  ['ប្រជុំ សប្តាហ៍ក្រោយ', 'ប្រជុំ', '2026-12-28'], ['ប្រជុំ ថ្ងៃពុធ សប្តាហ៍ក្រោយ', 'ប្រជុំ', '2026-12-30'], ['ប្រជុំ ថ្ងៃសៅរ៍ក្រោយ', 'ប្រជុំ', '2027-01-02'], ['ធ្វើដំណើរ ខែក្រោយ', 'ធ្វើដំណើរ', '2027-01-01'], ['ប្រជុំខានស្អែក', 'ប្រជុំ', '2026-12-28'],
  ['ញ៉ាំបាយ ល្ងាចនេះ', 'ញ៉ាំបាយ', D, '17:00'], ['ជួបពេទ្យ ម៉ោង ៣ កន្លះ រសៀល', 'ជួបពេទ្យ', D, '15:30'], ['ជួបពេទ្យ ម៉ោង ៨ និង ១៥ នាទី ព្រឹក', 'ជួបពេទ្យ', '2026-12-27', '08:15'], ['ដំណេក ម៉ោង ១២ យប់', 'ដំណេក', D, '23:59'], ['ហោះហើរ ម៉ោង ២ យប់', 'ហោះហើរ', '2026-12-27', '02:00'],
  ['ញ៉ាំបាយ ថ្ងៃស្អែក ថ្ងៃត្រង់', 'ញ៉ាំបាយ', '2026-12-27', '12:00'], ['ប្រជុំនៅថ្ងៃចន្ទ នៅម៉ោង ៩ ព្រឹក', 'ប្រជុំ', '2026-12-28', '09:00'], ['ប្រជុំព្រឹកស្អែក ម៉ោង ៦', 'ប្រជុំ', '2026-12-27', '06:00'],
  ['ប្រជុំ\u200Bថ្ងៃ\u200Bស្អែក\u200Bម៉ោង\u200B៩\u200Bព្រឹក', 'ប្រជុំ', '2026-12-27', '09:00'],
  // words that only look like a day or a time
  ['ទិញសៀវភៅលេខ ៥ ថ្ងៃស្អែក', 'ទិញសៀវភៅលេខ ៥', '2026-12-27'], ['បើកប្រាក់ខែក្រោយ', 'បើកប្រាក់ខែក្រោយ', null], ['អាហារពេលព្រឹក ជាមួយម៉ាក់', 'អាហារពេលព្រឹក ជាមួយម៉ាក់', null], ['សម្រាកមួយអាទិត្យ', 'សម្រាកមួយអាទិត្យ', null], ['ទៅតុលាការ', 'ទៅតុលាការ', null]
]));

test('quick add in Khmer: a time with a part of the day, in every order and spacing', () => {
  const p2 = n => String(n).padStart(2, '0'), kh = n => p2(n).replace(/\d/g, c => String.fromCharCode(0x17E0 + +c)), T = 'ប្រជុំ';
  for (const [w, h, h24] of [['ព្រឹក', 9, 9], ['រសៀល', 3, 15], ['ល្ងាច', 6, 18], ['យប់', 8, 20], ['យប់', 2, 2]]) for (const s of ['', ' ']) for (const num of [p2, kh]) for (const mi of [0, 30]) {
    const H = num(h), M = num(mi), forms = [`ម៉ោង${s}${H}:${M}${s}${w}`, `${H}:${M}${s}${w}`, `នៅម៉ោង${s}${H}.${M}${s}${w}`, `${w}${s}ម៉ោង${s}${H}:${M}`, `ម៉ោង${s}${H}:${M}${s}ពេល${w}`, `ម៉ោង${s}${H}${s}${mi ? 'កន្លះ' : 'គត់'}${s}${w}`];
    for (const f of forms) for (const text of [`${T} ${f}`, `${f} ${T}`, `${T} ថ្ងៃស្អែក ${f}`]) { const r = L.parseQuick(text, now); assert.deepEqual([r.title, r.time], [T, p2(h24) + ':' + p2(mi)], text); }
  }
});
test('quick add: "sharp" and "o\'clock"', () => same([
  ["Meeting at 8 o'clock", 'Meeting', '2026-12-27', '08:00'], ["Meeting tomorrow 5 o’clock in the evening", 'Meeting', '2026-12-27', '17:00'], ['Meeting tomorrow 8am sharp', 'Meeting', '2026-12-27', '08:00'], ['Buy sharp knives tomorrow', 'Buy sharp knives', '2026-12-27']
]));

test('month and year repeats on a weekday or the last day agree with a day-by-day search', () => {
  const right = (r, k) => { const d = L.pk(k), n = L.dim(d.getFullYear(), d.getMonth()), day = d.getDate(); return r.dow == null ? day === n : d.getDay() === r.dow && (r.nth < 0 ? day > n - 7 : Math.ceil(day / 7) === r.nth); };
  for (const [date, r] of [['2026-12-26', nth(1, 1)], ['2026-01-31', nth(-1, 5)], ['2026-02-03', nth(4, 0)], ['2026-12-26', END], ['2026-05-20', { f: 'year', n: 1, nth: 2, dow: 0 }], ['2026-02-01', { f: 'year', n: 1, nth: -1 }]]) {
    const t = T({ date, repeat: r }), want = []; for (let k = date; k <= '2030-01-31'; k = L.addDays(k, 1)) if (right(r, k) && (r.f === 'month' || k.slice(5, 7) === date.slice(5, 7))) want.push(k);
    assert.deepEqual(L.occurrences(t, date, '2030-01-31'), want.filter(k => L.dayDiff(date, k) < 1500), JSON.stringify(r));
    for (let k = date, j = 0; k < '2028-06-01'; k = L.addDays(k, 9)) { while (want[j] < k) j++; assert.equal(L.nextOcc(t, k), want[j]); }
  }
  assert.deepEqual(L.occurrences(T({ date: '2026-12-26', repeat: { f: 'month', n: 2, nth: 1, dow: 5 } }), '2026-12-26', '2027-07-01'), ['2027-02-05', '2027-04-02', '2027-06-04']);
  assert.equal(L.nextOcc(T({ date: '2026-12-26', repeat: Object.assign({ until: '2027-01-30' }, END) }), '2027-01-01'), null);
});

test('every holy day: the four days of each lunar month', () => {
  const t = T({ date: D, repeat: { f: 'holy', n: 1 } }), ks = L.occurrences(t, D, '2027-12-31');
  assert.ok(ks.every(k => globalThis.LUNAR.get(k).holy)); assert.ok(ks.length > 47 && ks.length < 51);
  for (let i = 1; i < ks.length; i++) assert.ok([6, 7, 8].includes(L.dayDiff(ks[i - 1], ks[i])), ks[i]);
  assert.equal(L.nextOcc(T({ date: D, repeat: t.repeat, skip: { [ks[0]]: 1 } }), D), ks[1]);
});

test('calendar file: the first Monday, the last day and holy days go out and come back', () => {
  const ts = [nth(1, 1), nth(-1, 5), END, { f: 'year', n: 1, nth: 2, dow: 0 }, { f: 'month', n: 3, nth: 2, dow: 2 }, { f: 'holy', n: 1 }].map((repeat, i) => T({ id: 't' + i, title: 't' + i, date: '2027-01-01', repeat }));
  const text = L.toICS(L.migrate({ tasks: ts }), now).text.replace(/\r\n /g, ''), rules = text.match(/RRULE:.*|X-TODO.*/g);
  assert.deepEqual(rules, ['RRULE:FREQ=MONTHLY;BYDAY=1MO', 'RRULE:FREQ=MONTHLY;BYDAY=-1FR', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1', 'RRULE:FREQ=YEARLY;BYMONTH=1;BYDAY=2SU', 'RRULE:FREQ=MONTHLY;INTERVAL=3;BYDAY=2TU', 'X-TODO-REPEAT:HOLY']);
  const back = L.parseICS(text, now).map(T); assert.deepEqual(back.map(t => t.repeat), ts.map(t => t.repeat));
  back.forEach((t, i) => assert.deepEqual(L.occurrences(t, '2027-01-01', '2028-06-30'), L.occurrences(ts[i], '2027-01-01', '2028-06-30')));
  const days = /RDATE;VALUE=DATE:(.*)/.exec(text)[1].split(','); assert.ok(days.length > 95); assert.equal(days[0], '20270107');
});

test('calendar file: "first Monday" and "last weekday" rules of other calendars', () => {
  const one = r => L.parseICS('BEGIN:VEVENT\r\nSUMMARY:x\r\nDTSTART;VALUE=DATE:20270104\r\nRRULE:' + r + '\r\nEND:VEVENT', now)[0].repeat;
  assert.deepEqual(one('FREQ=MONTHLY;BYDAY=1MO'), nth(1, 1)); assert.deepEqual(one('FREQ=MONTHLY;BYDAY=MO;BYSETPOS=1'), nth(1, 1)); assert.deepEqual(one('FREQ=MONTHLY;BYDAY=-1FR'), nth(-1, 5)); assert.deepEqual(one('FREQ=MONTHLY;BYDAY=5FR'), nth(-1, 5));
  assert.deepEqual(one('FREQ=YEARLY;BYMONTH=11;BYDAY=4TH'), { f: 'year', n: 1, nth: 4, dow: 4 }); assert.deepEqual(one('FREQ=MONTHLY;BYMONTHDAY=-1'), END); assert.deepEqual(one('FREQ=MONTHLY;BYMONTHDAY=4'), M);
  assert.equal(one('FREQ=MONTHLY;BYDAY=1MO;COUNT=3').until, '2027-03-01');
});
