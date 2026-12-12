// Тесты калькулятора SUS. Запуск: npm test
const test = require('node:test');
const assert = require('node:assert');
const { susScore } = require('../tools/sus.js');

test('SUS: пример из docs/sus.md даёт 85', () => {
  assert.strictEqual(susScore([4, 2, 5, 1, 4, 2, 4, 1, 5, 2]), 85);
});

test('SUS: крайние значения — 100 и 0, нейтральные ответы — 50', () => {
  assert.strictEqual(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100);
  assert.strictEqual(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5]), 0);
  assert.strictEqual(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]), 50);
});

test('SUS: неверный ввод — понятная ошибка', () => {
  assert.throws(() => susScore([1, 2, 3]), /ровно 10/);
  assert.throws(() => susScore([4, 2, 5, 1, 4, 2, 4, 1, 5, 6]), /№10/);
  assert.throws(() => susScore(['4', 'x', 5, 1, 4, 2, 4, 1, 5, 2]), /№2/);
});
