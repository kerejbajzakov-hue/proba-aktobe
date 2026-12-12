/*
 * sw.js — сервис-воркер для офлайн-режима и медленного интернета.
 * При первом открытии сохраняет файлы приложения в телефоне,
 * дальше открывает их из памяти, даже без сети.
 * Меняйте VERSION при каждом обновлении файлов, иначе телефоны покажут старую версию.
 */
var VERSION = 'proba-v1';
var FILES = [
  './', 'index.html', 'css/style.css', 'js/i18n.js', 'js/rules.js', 'js/app.js',
  'data/probas.json', 'manifest.webmanifest', 'icon.svg'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

// Сначала берём из памяти телефона, если нет — из сети
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
    return hit || fetch(e.request);
  }));
});
