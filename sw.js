// Offline support: each version's files are cached together and swapped in as one set.
// Phones only get an update when VERSION changes. Exercise photos are kept once seen.
const VERSION = '1.8.1', APP = 'app-' + VERSION, PHOTOS = 'photos-1', KEEP = 200;
const FILES = ['./', 'app.js', 'ui.js', 'format.js', 'style.css', 'manifest.webmanifest', 'data/exercises.json', 'data/common-workouts.json',
  ...['calc', 'catalog', 'store', 'plan', 'files', 'changes'].map(f => `lib/${f}.js`),
  ...['setup', 'home', 'choose', 'editor', 'picker', 'log', 'history', 'progress', 'settings', 'programs'].map(f => `screens/${f}.js`),
  ...['barlow-latin-400', 'barlow-latin-500', 'barlow-latin-600', 'barlow-condensed-latin-600', 'barlow-condensed-latin-700'].map(f => `fonts/${f}-normal.woff2`),
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(APP).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if ((k.startsWith('app-') && k !== APP) || (k.startsWith('photos-') && k !== PHOTOS)) await caches.delete(k);
  await self.clients.claim();
})()));

async function appFile(e) {
  const cache = await caches.open(APP), page = e.request.mode === 'navigate';
  // about.html is a normal page for visitors, so it comes from the network. Without one, the app opens.
  if (page && new URL(e.request.url).pathname.endsWith('/about.html')) return fetch(e.request).catch(() => cache.match('./'));
  return (await cache.match(page ? './' : e.request, { ignoreSearch: true })) ?? fetch(e.request);
}
async function photo(request) {
  const cache = await caches.open(PHOTOS), hit = await cache.match(request);
  if (hit) return hit;
  const r = await fetch(request);
  if (r.ok) {
    await cache.put(request, r.clone());
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - KEEP)).map(k => cache.delete(k)));
  }
  return r;
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) e.respondWith(appFile(e));
  else if (url.hostname === 'raw.githubusercontent.com') e.respondWith(photo(e.request));
});
