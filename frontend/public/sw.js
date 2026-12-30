const VERSION = 'afrodar-static-v1';
const APP_ROOT = '/afrodar-app/';
const MAX_STATIC_ENTRIES = 100;
const MAX_IMAGE_ENTRIES = 60;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    try { await cache.add(new Request(APP_ROOT, { cache: 'reload' })); } catch {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('afrodar-static-') && key !== VERSION).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  await Promise.all(keys.slice(0, keys.length - maxEntries).map(key => cache.delete(key)));
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache authentication, database, edge-function, or storage API responses.
  if (/\/auth\/v1\/|\/rest\/v1\/|\/functions\/v1\/|\/storage\/v1\//.test(url.pathname)) return;

  const isNavigation = request.mode === 'navigate';
  const isAsset = /\/assets\/.*\.(?:js|css|woff2?|ttf|otf)(?:$|\?)/i.test(url.pathname + url.search);
  const isImage = /\.(?:png|jpe?g|webp|avif|gif|svg)(?:$|\?)/i.test(url.pathname + url.search);
  if (!isNavigation && !isAsset && !isImage) return;

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    if (isNavigation) {
      try {
        const fresh = await fetch(request);
        if (fresh.ok) await cache.put(request, fresh.clone());
        return fresh;
      } catch {
        return (await cache.match(request)) || (await cache.match(APP_ROOT)) || Response.error();
      }
    }

    const cached = await cache.match(request);
    if (cached) return cached;

    const fresh = await fetch(request);
    if (fresh.ok && fresh.type === 'basic') {
      await cache.put(request, fresh.clone());
      await trimCache(cache, isImage ? MAX_IMAGE_ENTRIES : MAX_STATIC_ENTRIES);
    }
    return fresh;
  })());
});
