// Калькулятор SUS. Запуск: node tools/sus.js 4 2 5 1 4 2 4 1 5 2
// Подробно о том, как считается, — в docs/sus.md.

function susScore(answers) {
  if (!Array.isArray(answers) || answers.length !== 10) {
    throw new Error('Нужно ровно 10 ответов');
  }
  var sum = 0;
  answers.forEach(function (raw, i) {
    var a = Number(raw);
    if (!Number.isInteger(a) || a < 1 || a > 5) {
      throw new Error('Ответ №' + (i + 1) + ' должен быть числом от 1 до 5');
    }
    // i — с нуля, поэтому чётный индекс = нечётное утверждение (1, 3, 5, 7, 9)
    sum += i % 2 === 0 ? a - 1 : 5 - a;
  });
  return sum * 2.5;
}

module.exports = { susScore: susScore };

if (require.main === module) {
  try {
    var score = susScore(process.argv.slice(2));
    console.log('SUS: ' + score + (score >= 68 ? ' (выше среднего 68)' : ' (ниже среднего 68)'));
  } catch (e) {
    console.error(e.message);
    console.error('Пример: node tools/sus.js 4 2 5 1 4 2 4 1 5 2');
    process.exitCode = 1;
  }
}
