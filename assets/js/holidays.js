/* Cambodian public holidays.
   2026: Sub-Decree No. 167 (2025), as summarised by Andersen Cambodia.
   2027: Sub-Decree No. 198, as listed by Cambodia Handbook; timeanddate.com agrees on every date.
   2028 to 2040: expected, there is no sub-decree yet. The fixed days as in 2027, the others worked out from the lunar calendar
   and the moment of the Khmer New Year. The same rules give the published dates of 2026 and 2027, and those of 2023 to 2025 that were checked.
   Lunar holidays can be moved by government announcement: check the official notice if a date matters. */
(function (root) {
  const N = {
    ny: ['New Year\'s Day', 'ទិវាចូលឆ្នាំសកល'],
    vg: ['Victory over Genocide Day', 'ទិវាជ័យជម្នះលើរបបប្រល័យពូជសាសន៍'],
    wd: ['International Women\'s Day', 'ទិវានារីអន្តរជាតិ'],
    kny: ['Khmer New Year', 'ពិធីបុណ្យចូលឆ្នាំថ្មីប្រពៃណីជាតិ'],
    lab: ['International Labour Day', 'ទិវាពលកម្មអន្តរជាតិ'],
    labv: ['Labour Day and Visak Bochea', 'ទិវាពលកម្មអន្តរជាតិ និងពិធីបុណ្យវិសាខបូជា'],
    vb: ['Visak Bochea', 'ពិធីបុណ្យវិសាខបូជា'],
    rp: ['Royal Ploughing Ceremony', 'ព្រះរាជពិធីច្រត់ព្រះនង្គ័ល'],
    kb: ['King\'s Birthday', 'ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្មព្រះមហាក្សត្រ'],
    qm: ['King\'s Mother\'s Birthday', 'ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្មព្រះវររាជមាតា'],
    con: ['Constitution Day', 'ទិវាប្រកាសរដ្ឋធម្មនុញ្ញ'],
    pb: ['Pchum Ben', 'ពិធីបុណ្យភ្ជុំបិណ្ឌ'],
    kf: ['King Father Commemoration Day', 'ទិវាប្រារព្ធពិធីគោរពព្រះវិញ្ញាណក្ខន្ធព្រះបរមរតនកោដ្ឋ'],
    cor: ['Coronation Day', 'ព្រះរាជពិធីគ្រងព្រះបរមរាជសម្បត្តិ'],
    ind: ['Independence Day', 'ពិធីបុណ្យឯករាជ្យជាតិ'],
    wf: ['Water Festival', 'ព្រះរាជពិធីបុណ្យអុំទូក'],
    pd: ['Peace Day', 'ទិវាសន្តិភាពនៅកម្ពុជា']
  };
  const L = {
    '2026-01-01': 'ny', '2026-01-07': 'vg', '2026-03-08': 'wd',
    '2026-04-14': 'kny', '2026-04-15': 'kny', '2026-04-16': 'kny',
    '2026-05-01': 'labv', '2026-05-05': 'rp', '2026-05-14': 'kb', '2026-06-18': 'qm',
    '2026-09-24': 'con', '2026-10-10': 'pb', '2026-10-11': 'pb', '2026-10-12': 'pb',
    '2026-10-15': 'kf', '2026-10-29': 'cor', '2026-11-09': 'ind',
    '2026-11-23': 'wf', '2026-11-24': 'wf', '2026-11-25': 'wf', '2026-12-29': 'pd',
    '2027-01-01': 'ny', '2027-01-07': 'vg', '2027-03-08': 'wd',
    '2027-04-14': 'kny', '2027-04-15': 'kny', '2027-04-16': 'kny',
    '2027-05-01': 'lab', '2027-05-14': 'kb', '2027-05-20': 'vb', '2027-05-24': 'rp', '2027-06-18': 'qm',
    '2027-09-24': 'con', '2027-09-29': 'pb', '2027-09-30': 'pb', '2027-10-01': 'pb',
    '2027-10-15': 'kf', '2027-10-29': 'cor', '2027-11-09': 'ind',
    '2027-11-12': 'wf', '2027-11-13': 'wf', '2027-11-14': 'wf', '2027-12-29': 'pd'
  };
  const LAST = 2027, END = 2040, cache = {}, MOVES = ['kny', 'vb', 'rp', 'pb', 'wf'];
  const FIXED = { '01-01': 'ny', '01-07': 'vg', '03-08': 'wd', '05-01': 'lab', '05-14': 'kb', '06-18': 'qm', '09-24': 'con', '10-15': 'kf', '10-29': 'cor', '11-09': 'ind', '12-29': 'pd' };
  /* Month, day and half of the moon month (true: waxing), as in lunar.js. */
  const MOON = [[5, 15, true, 'vb'], [5, 4, false, 'rp'], [9, 14, false, 'pb'], [9, 15, false, 'pb'], [10, 1, true, 'pb'], [11, 14, true, 'wf'], [11, 15, true, 'wf'], [11, 1, false, 'wf']];
  /* The Khmer New Year lasts until 16 April. It begins on the 14th, or on the 13th when the new year comes before midnight, as in 2024:
     2.165 days before the first day of the new era year, which is (292207 * year + 373) / 800 days after the start of the era. */
  const newYear = y => new Date(((((y - 638) * 292207 + 373) / 800 + 1954167.5 - 2.165) - 2440587.5) * 86400000).getUTCDate();
  /* The holidays of a year by the rules: { day: [codes] }. */
  function rules(y) {
    const out = {}, M = root.LUNAR, add = (md, c) => { (out[y + '-' + md] = out[y + '-' + md] || []).push(c); };
    for (const md in FIXED) add(md, FIXED[md]);
    for (let d = newYear(y); d <= 16; d++) add('04-' + d, 'kny');
    if (M) for (let n = Date.UTC(y, 3, 1); n < Date.UTC(y, 11, 31); n += 86400000) {
      const md = new Date(n).toISOString().slice(5, 10), r = M.get(y + '-' + md);
      for (const [m, d, up, c] of MOON) if (r && r.m === m && r.d === d && r.up === up) add(md, c);
    }
    return out;
  }
  const codes = k => { if (L[k]) return [L[k]]; const y = +String(k).slice(0, 4); return y > LAST && y <= END ? (cache[y] = cache[y] || rules(y))[k] || [] : []; };
  root.HOLIDAYS = {
    get(k, lang) { return codes(k).map(c => N[c][lang === 'km' ? 1 : 0]).join(' · '); },
    /* A date that is worked out and can still move. */
    expected: k => +String(k).slice(0, 4) > LAST && codes(k).some(c => MOVES.includes(c)),
    rules
  };
})(typeof window !== 'undefined' ? window : globalThis);
