import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8'), SITE = 'https://deninluvis.github.io/workout/';
test('both pages tell search engines who they are, and every address exists', () => {
  const sitemap = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(sitemap, [SITE, SITE + 'about.html']);
  for (const url of sitemap) {
    const page = read(url.slice(SITE.length) || 'index.html');
    assert.equal(page.match(/rel="canonical" href="(.*?)"/)[1], url);
    assert.ok(page.match(/<title>(.*?)<\/title>/)[1].length <= 65); assert.ok(page.match(/name="description" content="(.*?)"/)[1].length <= 185);
    for (const [, f] of page.matchAll(new RegExp(`"${SITE}([^"]+)"`, 'g'))) assert.ok(existsSync(new URL(f, root)), f);
    for (const [, f] of page.matchAll(/(?:src|href)="((?!https?:)[^"]+)"/g)) assert.ok(existsSync(new URL(f, root)), f);
  }
  JSON.parse(read('about.html').match(/ld\+json">([\s\S]*?)<\/script>/)[1]);
});
