/*
 * build-www.js — собирает папку www/ для Android-приложения.
 *
 * Сайт лежит в корне репозитория (так его отдаёт GitHub Pages).
 * Capacitor копирует в APK одну папку целиком, поэтому кладём в www/
 * только файлы сайта — без тестов, документов, node_modules и android/.
 *
 * Запуск: node tools/build-www.js   (обычно через npm run android:sync)
 */
'use strict';

var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
var out = path.join(root, 'www');

// Всё, что нужно сайту. Добавили новый файл или папку сайта — допиши сюда.
var FILES = ['index.html', 'icon.svg', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'data', 'img'];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);

FILES.forEach(function (name) {
  var from = path.join(root, name);
  if (!fs.existsSync(from)) throw new Error('Нет файла сайта: ' + name);
  fs.cpSync(from, path.join(out, name), { recursive: true });
});

console.log('www/ готова: ' + FILES.join(', '));
