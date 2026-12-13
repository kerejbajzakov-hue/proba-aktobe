// Тесты публикации в общий список. Запуск: npm test
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/rules.js');
const P = require('../tools/publish.js');

// Вымышленный БИН с верной контрольной цифрой, но не тестовый
const BIN = Array.from({ length: 10 }, (_, i) => '21034000555' + i).find(R.isValidBin);
const a = R.sanitize({ org: 'ТОО Пример', bin: BIN, phone: '87011112233', sphere: 'it', show: ['process'], mentor: true, slot: 'saturday', dates: ['2026-12-19'] });
const link = (x) => 'https://example.kz/#/p/' + R.encodeCard(x);

test('Публикация: ссылка из заявки читается полностью', () => {
  assert.deepStrictEqual(P.readLink(link(a)), a);
});

test('Публикация: тестовые, демо, повреждённые и не прошедшие правила не принимаются', () => {
  assert.throws(() => P.readLink(link(R.testBusiness('2026-12-14'))), /тестовые/);
  assert.throws(() => P.readLink(link(Object.assign({}, a, { demo: true }))), /демо/);
  assert.throws(() => P.readLink('https://example.kz/#/p/%%%'), /повреждена/);
  assert.throws(() => P.readLink(link(Object.assign({}, a, { bin: '123456789012' }))), /binInvalid/);
});

test('Публикация: один БИН — одна запись, фото при обновлении сохраняется', () => {
  const first = P.addTo([], a, '2026-12-14', 'data/photos/1.jpg');
  const second = P.addTo(first, Object.assign({}, a, { org: 'Новое имя' }), '2026-12-15', '');
  assert.strictEqual(second.length, 1);
  assert.deepStrictEqual([second[0].org, second[0].checked, second[0].photo, second[0].id], ['Новое имя', '2026-12-15', 'data/photos/1.jpg', BIN]);
});

test('Опубликованный список: у каждого верный БИН, дата проверки и нет тестовых', () => {
  require('../data/businesses.json').forEach((b) => {
    assert.ok(R.isValidBin(b.bin) && b.checked && b.id === b.bin, b.org);
    assert.ok(!R.isTest(R.sanitize(b)), b.org);
  });
});
