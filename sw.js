/* Офлайн-режим и обновления: вся версия кладётся в отдельный кэш и включается целиком. */
importScripts('js/version.js', 'js/assets.js');

const PREFIX = 'mono-';
const CACHE = PREFIX + self.MONO_VERSION;

self.addEventListener('install', (event) => {
  // cache: 'reload' обходит HTTP-кэш, чтобы в новую версию не попали старые файлы.
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(['./'].concat(self.MONO_ASSETS).map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  // На github.io адрес общий для всех ваших сайтов, поэтому чужие кэши не трогаем.
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Новая версия включается только по кнопке «Обновить».
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (url.searchParams.has('fresh')) return; // проверка новой версии идёт в сеть
  event.respondWith(caches.open(CACHE).then(async (cache) => {
    // Редактор — только корень сайта. Другие страницы (например landing/) отдаются своими файлами.
    const scope = new URL(self.registration.scope).pathname;
    let key = event.request;
    if (event.request.mode === 'navigate') {
      if (url.pathname === scope || url.pathname === scope + 'index.html') key = './';
      else {
        // Лендинг и другие страницы: сначала свежая версия из сети, без сети — из кэша.
        try { return await fetch(event.request, { cache: 'no-cache' }); }
        catch (e) { key = url.pathname.endsWith('/') ? url.pathname + 'index.html' : event.request; }
      }
    }
    const hit = await cache.match(key, { ignoreSearch: true });
    return hit || fetch(event.request);
  }));
});
