/*
 * publish.js — добавляет предприятие в общий список после проверки командой.
 *
 * Предприятие нажимает «Опубликовать для всех», и команде приходит ссылка на профиль.
 *   1) node tools/publish.js "<ссылка>"
 *      показывает, что внутри и что проверить. Ничего не записывает.
 *   2) Найдите телефон компании в 2GIS или на её сайте (не берите из заявки!) и позвоните:
 *      правда ли они подали заявку и согласны ли на публикацию.
 *   3) node tools/publish.js "<ссылка>" --checked [--photo фото.jpg]
 *      записывает предприятие в data/businesses.json. Дальше — коммит и push.
 *
 * Один БИН — одна запись: повторная публикация заменяет старую.
 */
'use strict';

var fs = require('fs');
var path = require('path');
var Rules = require('../js/rules.js');

var LIST = path.join(__dirname, '..', 'data', 'businesses.json');
var PHOTOS = path.join(__dirname, '..', 'data', 'photos');
var MAX_PHOTO = 300 * 1024; // фото грузят все посетители, в том числе с медленным интернетом

// Ссылка или сам код → ответы анкеты. Ошибка, если публиковать нельзя.
function readLink(link) {
  var code = String(link || '').split('#/p/').pop().trim();
  var a = Rules.decodeCard(code);
  if (!a || !a.org) throw new Error('Ссылка повреждена. Попросите прислать её ещё раз.');
  if (Rules.isTest(a)) throw new Error('Это тестовые или демо-данные, публиковать их нельзя.');
  var r = Rules.evaluate(a);
  if (r.status === 'blocked') {
    throw new Error('Профиль не прошёл правила: ' + r.blockers.map(function (b) { return b.code; }).join(', '));
  }
  return a;
}

// Новый список: предприятие с этим БИН заменяем, нового ставим первым
function addTo(list, a, today, photo) {
  var old = list.filter(function (b) { return b.bin === a.bin; })[0];
  var item = { id: a.bin, checked: today };
  Object.keys(a).forEach(function (k) { if (k !== 'demo') item[k] = a[k]; });
  if (photo || (old && old.photo)) item.photo = photo || old.photo;
  return [item].concat(list.filter(function (b) { return b.bin !== a.bin; }));
}

function main(args) {
  var a = readLink(args[0]);
  var list = JSON.parse(fs.readFileSync(LIST, 'utf8'));
  var exists = list.some(function (b) { return b.bin === a.bin; });
  console.log('Организация: ' + a.org + '\nГород: ' + a.city + '\nБИН: ' + a.bin + '\nТелефон из заявки: ' + a.phone +
    '\nОписание: ' + (a.about || '—') + '\nДаты: ' + ((a.dates || []).join(', ') || '—') +
    (exists ? '\nТакой БИН уже опубликован: запись будет заменена.' : ''));

  if (args.indexOf('--checked') === -1) {
    console.log('\nПока ничего не записано. Проверьте:\n' +
      ' 1. БИН и название совпадают на stat.gov.kz.\n' +
      ' 2. Позвоните по номеру из 2GIS или с сайта компании, а не из заявки.\n' +
      ' 3. Компания подтверждает заявку и согласна на открытую публикацию.\n' +
      'Затем повторите команду с --checked.');
    return;
  }

  var photo = '';
  var i = args.indexOf('--photo');
  if (i !== -1) {
    var data = fs.readFileSync(args[i + 1]);
    if (data[0] !== 0xFF || data[1] !== 0xD8) throw new Error('Фото должно быть в формате JPG.');
    if (data.length > MAX_PHOTO) throw new Error('Фото больше 300 КБ. Уменьшите его.');
    fs.mkdirSync(PHOTOS, { recursive: true });
    fs.writeFileSync(path.join(PHOTOS, a.bin + '.jpg'), data);
    photo = 'data/photos/' + a.bin + '.jpg';
  }
  var today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(LIST, JSON.stringify(addTo(list, a, today, photo), null, 2) + '\n');
  console.log('\nЗаписано в data/businesses.json. Все увидят предприятие после коммита и push.');
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}

module.exports = { readLink: readLink, addTo: addTo };
