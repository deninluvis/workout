import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHANGES, VERSION, changesSince } from '../lib/changes.js';
import { blank, checkState } from '../lib/store.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('CHANGELOG.md, the offline cache and the app agree on the version', () => {
  const text = '# Change log\n\n' + CHANGES.map(c => `## ${c.version} (${c.date})\n\n${c.items.map(i => `- ${i}\n`).join('')}`).join('\n');
  assert.equal(read('CHANGELOG.md'), text);
  assert.equal(VERSION, CHANGES[0].version);
  assert.ok(read('sw.js').includes(`const VERSION = '${VERSION}'`), 'bump VERSION in sw.js');
});

test('only versions the person has not seen are shown', () => {
  const list = ['3', '2', '1.0.0'].map(version => ({ version }));
  assert.deepEqual(changesSince('2', list).map(c => c.version), ['3']);
  assert.deepEqual(changesSince('3', list), []);
  assert.deepEqual(changesSince(null, list).map(c => c.version), ['3', '2'], 'version 1.0.0 did not record what was seen');
  assert.deepEqual(changesSince('9', list).map(c => c.version), ['3']);
});

test('data saved by version 1.0.0 still loads', () => {
  const old = blank(); delete old.seenVersion;
  assert.equal(checkState(old).seenVersion, null);
});
