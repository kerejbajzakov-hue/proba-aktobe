/*
 * sw.js — сервис-воркер для офлайн-режима и медленного интернета.
 * При первом открытии сохраняет файлы приложения в телефоне.
 * Дальше сначала пробует взять свежую версию из сети (чтобы исправления
 * сразу доходили до тестировщиков), а если сети нет или она отвечает
 * дольше 3 секунд — открывает сохранённую копию.
 */
var VERSION = 'synau-v6';
var NETWORK_TIMEOUT = 3000;
var FILES = [
  './', 'index.html', 'css/style.css', 'js/i18n.js', 'js/rules.js', 'js/store.js', 'js/art.js', 'js/app.js',
  'data/probas.json', 'data/businesses.json', 'manifest.webmanifest', 'icon.svg'
];

self.addEventListener('install', function (e) {
  // cache: 'reload' — берём файлы с сервера, а не из кэша браузера
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

// Сначала сеть (с ограничением по времени), при неудаче — память телефона.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;

  // cache: 'no-cache' — браузер спрашивает сервер, изменился ли файл
  // (если нет, сервер отвечает коротким «304», трафика почти нет)
  var fromNetwork = fetch(e.request.url, { cache: 'no-cache' }).then(function (res) {
    if (res && res.ok) {
      var copy = res.clone();
      caches.open(VERSION).then(function (c) { c.put(e.request, copy); });
    }
    return res;
  });
  var fromCache = function () { return caches.match(e.request, { ignoreSearch: true }); };

  e.respondWith(new Promise(function (resolve) {
    var done = false;
    function finish(res) { if (!done && res) { done = true; resolve(res); } }
    // Медленная сеть: через 3 секунды отдаём копию из памяти, если она есть
    var timer = setTimeout(function () { fromCache().then(finish); }, NETWORK_TIMEOUT);
    fromNetwork.then(function (res) { clearTimeout(timer); finish(res); }, function () {
      clearTimeout(timer);
      fromCache().then(function (hit) { finish(hit || Response.error()); });
    });
  }));
});
