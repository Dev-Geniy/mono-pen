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
    const page = event.request.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname);
    const hit = await cache.match(page ? './' : event.request, { ignoreSearch: true });
    return hit || fetch(event.request);
  }));
});
