/* The Khmer lunar calendar (ចន្ទគតិ), 1900 to 2100: the moon day of any date, and the four holy days of each month.
   A normal year has 354 days. A month (a second Asadh) or one day (in Jesth) is added by the traditional reckoning:
   a year is 292207/800 days, and the moon gains 11/692 of a day each day. Official holidays can still differ by a day. */
(function (root) {
  const M = [['Migasir', 'មិគសិរ'], ['Boss', 'បុស្ស'], ['Meak', 'មាឃ'], ['Phalkun', 'ផល្គុន'], ['Cheit', 'ចេត្រ'], ['Pisakh', 'ពិសាខ'],
    ['Jesth', 'ជេស្ឋ'], ['Asadh', 'អាសាឍ'], ['Srap', 'ស្រាពណ៍'], ['Phatrabot', 'ភទ្របទ'], ['Assoch', 'អស្សុជ'], ['Kadeuk', 'កត្ដិក'],
    ['First Asadh', 'បឋមាសាឍ'], ['Second Asadh', 'ទុតិយាសាឍ']];
  const days = y => Math.floor((y * 292207 + 499) / 800) + 4, moon = y => days(y) * 11 + 25;      // y: Buddhist year
  const part = y => moon(y) % 692, age = y => (Math.floor(moon(y) / 692) + days(y) + 29) % 30;
  function longMonth(y) {                                                       // 13 months
    const a = age(y), b = age(y + 1);
    if (a === 25 && b === 5) return false;
    return a > 24 || a < 6 || (a === 24 && b === 6);
  }
  const wantsDay = y => 800 - (y * 292207 + 499) % 800 <= 207 ? part(y) < 127 : part(y) < 137 || (part(y) === 137 && part(y + 1) > 0);
  const longDay = y => !longMonth(y) && (wantsDay(y) || (longMonth(y - 1) && wantsDay(y - 1)));   // never both in one year: the day waits for the next

  let table = null;                                                             // every month: [first day, length, month, Buddhist year when it starts]
  function months() {
    const out = []; let at = 0, m = 1;                                          // day 0, 1 January 1900, is the first day of Boss
    for (let y = 1900; y < 2102; y++, m = 0) {
      const list = longMonth(y + 544) ? [0, 1, 2, 3, 4, 5, 6, 12, 13, 8, 9, 10, 11] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      for (const i of list) {
        if (i < m) continue;
        const len = i === 6 && longDay(y + 544) ? 30 : i > 11 || i % 2 ? 30 : 29;
        out.push([at, len, i, y + (i > 5 ? 544 : 543)]); at += len;
      }
    }
    return out;
  }
  const num = k => Math.round((Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) - Date.UTC(1900, 0, 1)) / 86400000);
  /* '2026-12-25' -> { d: 1-15, up: growing moon, m: month, be: Buddhist year, holy: 0, or 1-4 for half, full, half and no moon } */
  function get(k) {
    const n = num(k); if (!(n >= 0) || k > '2100-12-31') return null;
    table = table || months();
    let a = 0, b = table.length - 1;
    while (a < b) { const c = (a + b + 1) >> 1; if (table[c][0] <= n) a = c; else b = c - 1; }
    const [at, len, m, be] = table[a], d = n - at + 1;
    return { d: d > 15 ? d - 15 : d, up: d <= 15, m, be: be + (m === 5 && d > 15 ? 1 : 0), holy: d === 8 ? 1 : d === 15 ? 2 : d === 23 ? 3 : d === len ? 4 : 0 };
  }
  root.LUNAR = { get, month: (m, lang) => M[m][lang === 'km' ? 1 : 0] };
})(typeof window !== 'undefined' ? window : globalThis);
