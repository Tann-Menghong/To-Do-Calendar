// Every label the app shows must have English and Khmer text, so the screen never shows a raw key.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const js = f => fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', f), 'utf8');

test('every t() label used by the app is defined in i18n.js', () => {
  const i18n = js('i18n.js');
  const defined = new Map([...i18n.matchAll(/(?:^\s+|, )([A-Za-z0-9_]+): \[('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")\s*,\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")\]/gm)]
    .map(m => [m[1], [m[2], m[3]]]));
  const used = new Set();
  for (const f of ['app.js', 'native.js', 'ai.js']) for (const m of js(f).matchAll(/\bt\('([A-Za-z0-9_]+)'/g)) used.add(m[1]);
  const html = fs.readFileSync(path.join(__dirname, '..', 'assets', 'index.html'), 'utf8');
  for (const m of html.matchAll(/data-t[pa]?="([A-Za-z0-9_]+)"/g)) used.add(m[1]);
  const missing = [...used].filter(k => !defined.has(k));
  assert.deepStrictEqual(missing, [], 'labels with no text: ' + missing.join(', '));
  const empty = [...defined].filter(([, v]) => v.some(s => s.length <= 2)).map(([k]) => k);
  assert.deepStrictEqual(empty, [], 'labels missing English or Khmer: ' + empty.join(', '));
});
