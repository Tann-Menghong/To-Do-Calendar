/* Cambodian public holidays.
   2026: Sub-Decree No. 167 (2025), as summarised by Andersen Cambodia.
   2027: Sub-Decree No. 198, as listed by Cambodia Handbook; timeanddate.com agrees on every date.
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
  root.HOLIDAYS = {
    get(k, lang) { const c = L[k]; return c ? N[c][lang === 'km' ? 1 : 0] : ''; },
    years: [2026, 2027]
  };
})(typeof window !== 'undefined' ? window : globalThis);
