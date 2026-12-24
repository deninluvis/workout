// Offline support: app files come from the cache at once and refresh in the background;
// exercise photos are kept once seen.
const APP = 'app-1', PHOTOS = 'photos-1', KEEP = 200;
const FILES = ['./', 'app.js', 'ui.js', 'format.js', 'style.css', 'manifest.webmanifest', 'data/exercises.json', 'data/common-workouts.json',
  ...['calc', 'catalog', 'store', 'plan', 'files'].map(f => `lib/${f}.js`),
  ...['setup', 'home', 'choose', 'editor', 'picker', 'log', 'history', 'progress', 'settings', 'programs'].map(f => `screens/${f}.js`),
  ...['barlow-latin-400', 'barlow-latin-500', 'barlow-latin-600', 'barlow-condensed-latin-600', 'barlow-condensed-latin-700'].map(f => `fonts/${f}-normal.woff2`),
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(APP).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if ((k.startsWith('app-') && k !== APP) || (k.startsWith('photos-') && k !== PHOTOS)) await caches.delete(k);
  await self.clients.claim();
})()));

async function appFile(e) {
  const cache = await caches.open(APP), key = e.request.mode === 'navigate' ? './' : e.request;
  const hit = await cache.match(key, { ignoreSearch: true });
  const fresh = fetch(e.request.url, { cache: 'no-cache' }).then(async r => { if (r.ok) await cache.put(key, r.clone()); return r; });
  if (!hit) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return hit;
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
