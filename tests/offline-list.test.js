import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('every app file is available offline', () => {
  const root = new URL('../', import.meta.url), source = readFileSync(new URL('sw.js', root), 'utf8');
  const listed = new Function('self', source.split('self.addEventListener')[0] + 'return FILES;')({});
  const needed = ['app.js', 'ui.js', 'format.js', 'style.css', ...['lib', 'screens', 'data'].flatMap(d => readdirSync(new URL(d, root)).map(f => `${d}/${f}`)), ...readdirSync(new URL('fonts', root)).filter(f => f.endsWith('.woff2')).map(f => 'fonts/' + f)];
  assert.deepEqual(needed.filter(f => !listed.includes(f)), []);
  for (const f of listed.filter(f => f !== './')) readFileSync(new URL(f, root));
});
