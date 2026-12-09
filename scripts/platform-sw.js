const prefix = 'arcade-platform:';
const cacheName = prefix + '__CACHE_VERSION__';
const assets = __ASSET_PATHS__;
const base = new URL(self.registration.scope);
const urls = new Set(assets.map(path => new URL(path, base).href));
const cachedUrl = (url) => new URL(url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname, url).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...urls].map(url =>
    new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const lookup = cachedUrl(url);
  if (event.request.method !== 'GET' || url.origin !== base.origin || !urls.has(lookup)) return;
  event.respondWith(caches.open(cacheName).then(cache => cache.match(lookup)).then(match => match ?? fetch(event.request)));
});
