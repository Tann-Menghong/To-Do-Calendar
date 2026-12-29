'use strict';
/* The style rules of the page: things that are easily undone by a later rule. Run with: node --test */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'assets', 'index.html'), 'utf8');
const css = html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>')).replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ on: m[1].split(',').map(s => s.trim()), css: m[2] }));

test('the text size chosen in Settings is the only one the page gets', () => {
  const root = rules.filter(r => r.on.some(s => s === 'html' || s === ':root') && /(^|;)\s*font(-size)?\s*:/.test(r.css));
  assert.deepEqual(root.map(r => r.css), ['font-size:calc(16px * var(--fs))']);          // until 2.0.16 "html,body{font:1rem…}" undid it
});
test('events of the phone do not take the style of a panel header', () => {
  assert.ok(rules.some(r => r.on.includes('.ph')) && rules.some(r => r.on.includes('.tlb.pe')));
  assert.deepEqual(rules.flatMap(r => r.on).filter(s => /\.(tlb|chip)\.ph\b/.test(s)), []);
});
