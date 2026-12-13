// Тесты хранения предприятий на устройстве. Запуск: npm test
const test = require('node:test');
const assert = require('node:assert');
const Store = require('../js/store.js');

// Замена localStorage: хранит строки в обычном объекте
function memory() {
  const data = {};
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, data };
}
const PHOTO = 'data:image/jpeg;base64,AAAA';
const ANSWERS = { org: 'Тест-кофейня', sphere: 'food', slot: 'saturday', dates: ['2026-12-19', '2026-12-26'], mentor: true };

test('Предприятие: сохраняется, меняется и удаляется', () => {
  const s = Store.create(memory());
  const id = s.save('', ANSWERS, PHOTO);
  assert.strictEqual(s.get(id).answers.org, 'Тест-кофейня');
  assert.strictEqual(s.get(id).photo, PHOTO);
  assert.strictEqual(s.save(id, Object.assign({}, ANSWERS, { org: 'Новое имя' }), PHOTO), id);
  assert.deepStrictEqual(s.list().map((b) => b.answers.org), ['Новое имя']);
  s.remove(id);
  assert.strictEqual(s.get(id), null);
});

test('Предприятие: занятую дату можно убрать и вернуть, остальное не меняется', () => {
  const s = Store.create(memory());
  const id = s.save('', ANSWERS, PHOTO);
  s.setBusy(id, '2026-12-19', true);
  assert.deepStrictEqual(s.get(id).answers.busy, ['2026-12-19']);
  assert.deepStrictEqual(s.get(id).answers.dates, ANSWERS.dates);
  assert.strictEqual(s.get(id).photo, PHOTO);
  s.setBusy(id, '2026-12-19', false);
  assert.deepStrictEqual(s.get(id).answers.busy, []);
});

test('Предприятие: в фото принимаем только JPEG, который сделало приложение', () => {
  const s = Store.create(memory());
  const id = s.save('', ANSWERS, 'https://example.com/a.jpg');
  assert.strictEqual(s.get(id).photo, '');
  assert.strictEqual(s.get(s.save(id, ANSWERS, 'data:image/svg+xml;base64,AAAA')).photo, '');
});

test('Предприятие: память переполнена, запрещена или испорчена — приложение не падает', () => {
  const full = Store.create({ getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); } });
  assert.strictEqual(full.save('', ANSWERS, PHOTO), null);
  assert.deepStrictEqual(Store.create(null).list(), []);
  assert.deepStrictEqual(Store.create({ getItem: () => '{мусор', setItem() {} }).list(), []);
});

test('Город: запоминается, чужое значение не подходит, без памяти не падает', () => {
  const m = memory();
  assert.strictEqual(Store.create(m).getCity(), '');
  Store.create(m).setCity('karaganda');
  assert.strictEqual(Store.create(m).getCity(), 'karaganda');
  m.setItem('synau-city', 'paris');
  assert.strictEqual(Store.create(m).getCity(), '');
  const s = Store.create(null);
  s.setCity('taraz');
  assert.strictEqual(s.getCity(), 'taraz');
});

test('Роль: помним выбор, чужое значение не принимаем, город при этом не меняется', () => {
  const mem = memory();
  const s = Store.create(mem);
  assert.strictEqual(s.getRole(), '');
  s.setCity('taraz');
  s.setRole('teacher');
  assert.strictEqual(Store.create(mem).getRole(), 'teacher');
  assert.strictEqual(Store.create(mem).getCity(), 'taraz');
  s.setRole('admin');
  assert.strictEqual(s.getRole(), '');
});
