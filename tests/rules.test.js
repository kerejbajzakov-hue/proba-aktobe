// Тесты движка правил. Запуск: npm test  (или node --test tests/rules.test.js)
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/rules.js');

// Собирает БИН с правильной контрольной цифрой из 11 первых цифр (только для тестов).
function makeBin(first11) {
  const d = first11.split('').map(Number);
  const w1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const w2 = [3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2];
  let c = d.reduce((s, x, i) => s + x * w1[i], 0) % 11;
  if (c === 10) c = d.reduce((s, x, i) => s + x * w2[i], 0) % 11;
  return first11 + c;
}

const BIN = makeBin('21034000123');

function base(extra) {
  return Object.assign({
    org: 'ТОО Тест', bin: BIN, phone: '8 701 123 45 67', sphere: 'auto',
    show: ['process'], hazards: [], hours: 2, group: 6, start: 11,
    slot: 'saturday', mentor: true
  }, extra);
}

test('БИН: правильный проходит, испорченная цифра — нет', () => {
  assert.strictEqual(R.isValidBin(BIN), true);
  const broken = BIN.slice(0, 11) + ((Number(BIN[11]) + 1) % 10);
  assert.strictEqual(R.isValidBin(broken), false);
});

test('БИН: месяц 00 и не 12 цифр — неверно', () => {
  assert.strictEqual(R.isValidBin('000000000000'), false);
  assert.strictEqual(R.isValidBin('12345'), false);
});

test('телефон: 8 и +7 приводятся к 7XXXXXXXXXX', () => {
  assert.strictEqual(R.normalizePhone('8 (701) 123-45-67'), '77011234567');
  assert.strictEqual(R.normalizePhone('+7 701 123 45 67'), '77011234567');
  assert.strictEqual(R.normalizePhone('123'), null);
});

test('обычная проба в субботу проходит без замечаний', () => {
  const r = R.evaluate(base());
  assert.strictEqual(r.status, 'ok');
  assert.strictEqual(r.format, 'day');
});

test('без наставника проба запрещена', () => {
  const r = R.evaluate(base({ mentor: false }));
  assert.strictEqual(r.status, 'blocked');
  assert.ok(r.blockers.some(b => b.code === 'noMentor'));
});

test('в будни больше 2 часов нельзя — подрезаем', () => {
  const r = R.evaluate(base({ slot: 'weekday', hours: 5 }));
  assert.strictEqual(r.hours, 2);
  assert.ok(r.notices.some(n => n.code === 'hoursCut'));
});

test('проба не заканчивается позже 18:00', () => {
  const r = R.evaluate(base({ start: 17, hours: 3 }));
  assert.ok(r.end <= 18);
  assert.strictEqual(r.start, 15);
});

test('группа из 1 человека поднимается до 3 (нет встреч один на один)', () => {
  const r = R.evaluate(base({ group: 1 }));
  assert.strictEqual(r.group, 3);
});

test('группа 25 делится на 3 захода', () => {
  const r = R.evaluate(base({ group: 25 }));
  assert.strictEqual(r.sessions, 3);
  assert.ok(r.sessionSize <= 10);
  assert.ok(r.checklist.includes('split'));
});

test('учебная задача при опасном оборудовании заменяется', () => {
  const r = R.evaluate(base({ show: ['task'], hazards: ['machines'] }));
  assert.notStrictEqual(r.format, 'task');
  assert.ok(r.notices.some(n => n.code === 'taskReplaced' && n.params.reason === 'hazard'));
  assert.ok(r.checklist.includes('machines'));
  assert.ok(r.checklist.includes('ppe'));
});

test('учебная задача без опасностей остаётся задачей', () => {
  const r = R.evaluate(base({ show: ['task'], sphere: 'it' }));
  assert.strictEqual(r.format, 'task');
});

test('1 час — только экскурсия', () => {
  const r = R.evaluate(base({ hours: 1 }));
  assert.strictEqual(r.format, 'excursion');
});

test('сумма минут программы всегда равна длительности', () => {
  for (const format of [['process'], ['task'], ['numbers']]) {
    for (const hours of [1, 2, 3, 4]) {
      const r = R.evaluate(base({ show: format, hours, slot: 'holidays' }));
      const sum = r.program.reduce((s, b) => s + b.minutes, 0);
      assert.strictEqual(sum, r.hours * 60, `show=${format} hours=${hours}`);
      assert.ok(r.program.every(b => b.minutes > 0));
    }
  }
});

test('ссылка-карточка: упаковка и распаковка дают то же самое (с кириллицей)', () => {
  const a = R.sanitize(base({ org: 'ТОО «Ақтөбе Авто»' }));
  const back = R.decodeCard(R.encodeCard(a));
  assert.deepStrictEqual(back, a);
});

test('переводы: у казахского и русского одинаковые ключи', () => {
  const { STR } = require('../js/i18n.js').I18N;
  const ru = Object.keys(STR.ru).sort();
  const kz = Object.keys(STR.kz).sort();
  assert.deepStrictEqual(kz, ru);
});

test('демо-данные каталога проходят проверку без блокировок', () => {
  const items = require('../data/probas.json');
  items.filter((p) => p.photo).forEach((p) => assert.ok(require('fs').existsSync(require('path').join(__dirname, '..', p.photo)), 'нет картинки ' + p.photo));
  for (const it of items) {
    const r = R.evaluate(it);
    assert.notStrictEqual(r.status, 'blocked', it.org);
    assert.strictEqual(r.answers.demo, true, 'все записи каталога пока демо');
  }
});

test('поддельная ссылка не ломает приложение', () => {
  assert.strictEqual(R.decodeCard('%%%мусор'), null);
  const r = R.sanitize({ sphere: '<script>', show: ['hack'], hours: 999 });
  assert.strictEqual(r.sphere, 'other');
  assert.deepStrictEqual(r.show, []);
  assert.strictEqual(r.hours, 8);
});

// ---------- Заявка учителя ----------
const codes = (res) => res.errors.map((e) => e.code);

test('Заявка учителя: нормальная заявка проходит', () => {
  const r = R.evaluate(base({ group: 6 }));
  const res = R.checkSignup(r, { school: 'Школа 1', cls: '9', count: '6', age14: true, adult: true });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.count, 6);
});

test('Заявка учителя: больше учеников, чем принимает работодатель, — отказ с лимитом', () => {
  const r = R.evaluate(base({ group: 6 }));
  const res = R.checkSignup(r, { school: 'Школа 1', cls: '9', count: '20', age14: true, adult: true });
  assert.deepStrictEqual(codes(res), ['signupTooMany']);
  assert.strictEqual(res.errors[0].params.max, 6);
});

test('Заявка учителя: лимит учитывает все заходы, а не один', () => {
  const r = R.evaluate(base({ group: 14 })); // 2 захода по 7
  assert.strictEqual(R.checkSignup(r, { school: 'Школа 1', cls: '10', count: '14', age14: true, adult: true }).ok, true);
  assert.deepStrictEqual(codes(R.checkSignup(r, { school: 'Школа 1', cls: '10', count: '15', age14: true, adult: true })), ['signupTooMany']);
});

test('Заявка учителя: меньше 3 учеников и пустое число — отказ', () => {
  const r = R.evaluate(base());
  assert.deepStrictEqual(codes(R.checkSignup(r, { school: 'Школа 1', cls: '9', count: '2', age14: true, adult: true })), ['signupMin']);
  assert.deepStrictEqual(codes(R.checkSignup(r, { school: 'Школа 1', cls: '9', count: '', age14: true, adult: true })), ['signupMin']);
});

test('Заявка учителя: без ответственного взрослого — отказ (интервью №1)', () => {
  const r = R.evaluate(base());
  const form = { school: 'Школа 1', cls: '9', count: '5', age14: true };
  assert.deepStrictEqual(codes(R.checkSignup(r, form)), ['signupAdult']);
  assert.strictEqual(R.checkSignup(r, Object.assign({ adult: true }, form)).ok, true);
});

test('Заявка учителя: 7 класс и без подтверждения 14 лет — отказ', () => {
  const r = R.evaluate(base());
  assert.deepStrictEqual(codes(R.checkSignup(r, { school: 'Школа 1', cls: '7', count: '5', age14: false, adult: true })), ['signupClass', 'signupAge']);
  assert.deepStrictEqual(R.SIGNUP_CLASSES, [8, 9, 10, 11]);
});

// Даты: 2026-12-14 — понедельник, 2026-12-19 — суббота, 2026-12-20 — воскресенье
const TODAY = '2026-12-13';

test('Заявка учителя: дата в прошлом — отказ', () => {
  const r = R.evaluate(base({ slot: 'holidays' }));
  const ok = { school: 'Школа 1', cls: '9', count: '5', age14: true, adult: true, today: TODAY };
  assert.deepStrictEqual(codes(R.checkSignup(r, Object.assign({ date: '2026-12-12' }, ok))), ['signupPast']);
  assert.strictEqual(R.checkSignup(r, Object.assign({ date: '2026-12-13' }, ok)).ok, true);
});

test('Заявка учителя: день недели должен совпадать с тем, что предложил работодатель', () => {
  const ok = { school: 'Школа 1', cls: '9', count: '5', age14: true, adult: true, today: TODAY };
  const weekday = R.evaluate(base({ slot: 'weekday' }));
  assert.strictEqual(R.checkSignup(weekday, Object.assign({ date: '2026-12-14' }, ok)).ok, true);
  assert.deepStrictEqual(codes(R.checkSignup(weekday, Object.assign({ date: '2026-12-20' }, ok))), ['signupWeekday']);
  const saturday = R.evaluate(base({ slot: 'saturday' }));
  assert.strictEqual(R.checkSignup(saturday, Object.assign({ date: '2026-12-19' }, ok)).ok, true);
  assert.deepStrictEqual(codes(R.checkSignup(saturday, Object.assign({ date: '2026-12-14' }, ok))), ['signupSaturday']);
});

test('Заявка учителя: без даты можно, неверная дата — отказ, в сообщении ДД.ММ.ГГГГ', () => {
  const r = R.evaluate(base({ slot: 'holidays' }));
  const ok = { school: 'Школа 1', cls: '9', count: '5', age14: true, adult: true, today: TODAY };
  const noDate = R.checkSignup(r, Object.assign({ date: '' }, ok));
  assert.strictEqual(noDate.ok, true);
  assert.strictEqual(noDate.date, '');
  assert.deepStrictEqual(codes(R.checkSignup(r, Object.assign({ date: '2027-02-31' }, ok))), ['signupDate']);
  assert.strictEqual(R.checkSignup(r, Object.assign({ date: '2027-01-05' }, ok)).date, '05.01.2027');
});

test('Даты для учителя: только подходящие дни, с завтрашнего, для каникул — пусто', () => {
  // 13.12.2026 — воскресенье
  assert.deepStrictEqual(R.upcomingDates('saturday', '2026-12-13', 3), ['2026-12-19', '2026-12-26', '2027-01-02']);
  assert.deepStrictEqual(R.upcomingDates('weekday', '2026-12-18', 3), ['2026-12-21', '2026-12-22', '2026-12-23']);
  assert.deepStrictEqual(R.upcomingDates('holidays', '2026-12-13', 3), []);
  // Каждая предложенная дата проходит проверку заявки
  const sat = R.evaluate(base({ slot: 'saturday' }));
  R.upcomingDates('saturday', '2026-12-13', 6).forEach((date) => {
    assert.strictEqual(R.checkSignup(sat, { school: 'Школа 1', cls: '9', count: '5', age14: true, adult: true, today: '2026-12-13', date }).ok, true);
  });
});

test('«Другое» в «Что можно показать»: свой вариант считается, проба не блокируется', () => {
  const r = R.evaluate(base({ show: [], showOther: 'Как собирают заказ на складе' }));
  assert.strictEqual(r.status, 'ok');
  assert.strictEqual(r.format, 'day');
  assert.deepStrictEqual(R.evaluate(base({ show: [], showOther: '   ' })).blockers.map((b) => b.code), ['nothingToShow']);
});

test('«Другое» в рисках: свой риск считается серьёзным — без задачи, со своим пунктом чек-листа', () => {
  const r = R.evaluate(base({ show: ['process', 'task'], hazardOther: 'Горячий цех' }));
  assert.strictEqual(r.format, 'day');
  assert.deepStrictEqual(r.notices.map((n) => n.code), ['taskReplaced']);
  assert.ok(r.checklist.includes('otherHazard'));
  assert.ok(r.checklist.includes('ppe'));
  assert.ok(r.program.some((b) => b.key === 'trySafeZone'));
});

test('«Другое» в сфере: текст хранится только при сфере «Другое», длина обрезается, ссылка его сохраняет', () => {
  assert.strictEqual(R.sanitize({ sphere: 'auto', sphereOther: 'Ветклиника' }).sphereOther, '');
  assert.strictEqual(R.sanitize({ sphere: 'other', sphereOther: 'x'.repeat(100) }).sphereOther.length, 60);
  const a = base({ sphere: 'other', sphereOther: 'Ветклиника', showOther: 'Приём животных', hazardOther: 'Животные' });
  const back = R.decodeCard(R.encodeCard(a));
  assert.deepStrictEqual([back.sphereOther, back.showOther, back.hazardOther], ['Ветклиника', 'Приём животных', 'Животные']);
});

// ---------- Вопросы по сферам, описание и даты ----------

test('Вопросы по сферам: в общепите нет клиентов, высоты и пациентов, у каждой сферы есть что спросить', () => {
  const food = R.questionsFor('food');
  assert.ok(!food.show.includes('clients'));
  assert.deepStrictEqual(food.hazards, ['hot', 'sharp']);
  R.SPHERES.forEach((s) => {
    const q = R.questionsFor(s);
    assert.ok(q.show.length >= 3 && q.hazards.length >= 1, s);
    assert.ok(q.show.every((x) => R.SHOW.includes(x)) && q.hazards.every((x) => R.HAZARDS.includes(x)), s);
  });
  assert.deepStrictEqual(R.questionsFor('other'), { show: R.SHOW, hazards: R.HAZARDS });
});

test('Переводы: у каждого риска есть название и пункт чек-листа', () => {
  const { STR } = require('../js/i18n.js').I18N;
  R.HAZARDS.forEach((h) => assert.ok(STR.ru['hz.' + h] && STR.ru['c.' + h], h));
});

test('Горячее и ножи: задачу не запрещают, но добавляют пункты чек-листа', () => {
  const r = R.evaluate(base({ sphere: 'food', show: ['task'], hazards: ['hot', 'sharp'] }));
  assert.strictEqual(r.format, 'task');
  assert.ok(r.checklist.includes('hot') && r.checklist.includes('sharp'));
  assert.ok(!r.checklist.includes('ppe'));
});

test('Описание обрезается до лимита и сохраняется в ссылке', () => {
  const back = R.decodeCard(R.encodeCard(base({ about: 'я'.repeat(500) })));
  assert.strictEqual(back.about.length, R.MAX_ABOUT);
});

test('Даты: чужие, повторные и не подходящие под слот отбрасываются', () => {
  const dates = ['2026-12-26', '2026-12-19', '2026-12-19', '2026-12-20', '2026-02-31', 'мусор', 5];
  assert.deepStrictEqual(R.sanitize({ slot: 'saturday', dates }).dates, ['2026-12-19', '2026-12-26']);
  assert.strictEqual(R.sanitize({ slot: 'saturday' }).dates, null);
});

test('Свободные даты: без прошедших и без убранных', () => {
  const a = R.sanitize({ slot: 'saturday', dates: ['2026-12-12', '2026-12-19', '2026-12-26'], busy: ['2026-12-19'] });
  assert.deepStrictEqual(R.openDates(a, TODAY), ['2026-12-26']);
  // Работодатель дат не называл — предлагаем ближайшие подходящие
  assert.strictEqual(R.openDates(R.sanitize({ slot: 'saturday' }), TODAY).length, 6);
  // Все даты убраны — не подставляем новые сами
  assert.deepStrictEqual(R.openDates(R.sanitize({ slot: 'saturday', dates: [] }), TODAY), []);
});

test('Заявка учителя: на убранную или не названную дату записаться нельзя', () => {
  const r = R.evaluate(base({ dates: ['2026-12-19', '2026-12-26'], busy: ['2026-12-19'] }));
  const form = (date) => ({ school: 'Школа 1', cls: '9', count: '5', age14: true, adult: true, today: TODAY, date });
  assert.deepStrictEqual(codes(R.checkSignup(r, form('2026-12-19'))), ['signupBusy']);
  assert.deepStrictEqual(codes(R.checkSignup(r, form('2027-01-02'))), ['signupBusy']);
  assert.strictEqual(R.checkSignup(r, form('2026-12-26')).ok, true);
});

// ---------- Тестовые данные и школа в заявке ----------

test('Тестовое предприятие проходит все правила и помечено как тестовое', () => {
  const x = R.testBusiness(TODAY);
  assert.notStrictEqual(R.evaluate(x).status, 'blocked');
  assert.strictEqual(x.dates.length, 3);
  assert.ok(R.isTest(x) && R.isTestPhone(x));
  // Тестировщик может вписать свой номер: заявка придёт ему, но опубликовать предприятие нельзя
  const own = Object.assign({}, x, { phone: '87011112233' });
  assert.ok(R.isTest(own) && !R.isTestPhone(own));
});

test('Заявка учителя: без школы — отказ', () => {
  const r = R.evaluate(base());
  assert.deepStrictEqual(codes(R.checkSignup(r, { school: ' ', cls: '9', count: '5', age14: true, adult: true })), ['signupSchool']);
});

test('Города: без Астаны, Алматы и Шымкента, у каждого есть название на двух языках, неизвестный город — город пилота', () => {
  const { I18N } = require('../js/i18n.js');
  assert.strictEqual(R.CITIES[0], 'aktobe');
  // Условие кейса: место — не Астана, не Алматы и не Шымкент
  ['astana', 'almaty', 'shymkent'].forEach((c) => assert.ok(!R.CITIES.includes(c), c));
  for (const c of R.CITIES) assert.ok(I18N.CITY[c].ru && I18N.CITY[c].kz, c);
  assert.deepStrictEqual(Object.keys(I18N.CITY), R.CITIES);
  assert.strictEqual(R.sanitize({}).city, 'aktobe'); // старые ссылки без города
  assert.strictEqual(R.sanitize({ city: '<b>' }).city, 'aktobe');
  assert.strictEqual(R.decodeCard(R.encodeCard(base({ city: 'karaganda' }))).city, 'karaganda');
});

test('Тестовая база: в каждом городе 5 предприятий из разных сфер, всё помечено и заполнено', () => {
  const items = require('../data/probas.json');
  assert.strictEqual(new Set(items.map((p) => p.id)).size, items.length, 'id повторяются');
  for (const c of R.CITIES) {
    const here = items.filter((p) => p.city === c);
    assert.strictEqual(here.length, 5, c);
    assert.strictEqual(new Set(here.map((p) => p.sphere)).size, 5, c + ': сферы повторяются');
  }
  for (const p of items) {
    assert.ok(p.demo === true && p.org.includes('Демо'), p.id + ': не видно, что это пример');
    assert.ok(p.about && p.aboutKz && p.about.length <= R.MAX_ABOUT && p.aboutKz.length <= R.MAX_ABOUT, p.id);
    assert.ok(!p.bin && !p.phone, p.id + ': у примера не должно быть БИН и телефона');
    const q = R.questionsFor(p.sphere);
    assert.ok(p.show.every((x) => q.show.includes(x)) && p.hazards.every((x) => q.hazards.includes(x)), p.id + ': ответ не из вопросов этой сферы');
  }
});

test('Своя программа: заменяет готовую, едет в ссылке, время считается само', () => {
  const own = [{ key: 'intro', minutes: 15 }, { text: ' Тушим учебный очаг ', minutes: 60 }, { key: 'qa', minutes: 10 }];
  const r = R.evaluate(R.decodeCard(R.encodeCard(base({ program: own }))));
  assert.strictEqual(r.status, 'ok');
  assert.ok(r.ownProgram);
  assert.deepStrictEqual(r.program.map((s) => [s.at, s.key || s.text]), [['11:00', 'intro'], ['11:15', 'Тушим учебный очаг'], ['12:15', 'qa']]);
  // Не меняли — программу составляют правила
  assert.strictEqual(R.evaluate(base()).ownProgram, false);
  assert.strictEqual(R.sanitize(base({ program: [] })).program, null);
});

test('Своя программа: инструктаж не убрать, длиннее пробы нельзя, пункты и текст ограничены', () => {
  const noIntro = R.evaluate(base({ program: [{ text: 'Экскурсия', minutes: 30 }] }));
  assert.strictEqual(noIntro.program[0].key, 'intro');
  const long = R.evaluate(base({ program: [{ key: 'intro', minutes: 15 }, { text: 'Экскурсия', minutes: 120 }] }));
  assert.deepStrictEqual(long.blockers, [{ code: 'programLong', params: { over: 15 } }]);
  const many = R.sanitize(base({ program: Array.from({ length: 50 }, () => ({ text: 'я'.repeat(500), minutes: 1 })) })).program;
  assert.strictEqual(many.length, R.MAX_STEPS);
  assert.ok(many.slice(1).every((s) => s.text.length === R.MAX_STEP_TEXT && s.minutes === 5));
});

test('Своя программа: при серьёзном риске «попробовать» остаётся в безопасной зоне', () => {
  const own = [{ key: 'intro', minutes: 15 }, { key: 'try', minutes: 20 }, { key: 'task', minutes: 20 }];
  const keys = R.evaluate(base({ hazards: ['machines'], program: own })).program.map((s) => s.key);
  assert.deepStrictEqual(keys, ['intro', 'trySafeZone', 'trySafeZone']);
});

test('Готовые пункты программы помещаются в поле анкеты на двух языках', () => {
  const { I18N } = require('../js/i18n.js');
  for (const lang of ['ru', 'kz']) {
    I18N.setLang(lang);
    for (const s of R.SPHERES) for (const key of ['tour', 'observe', 'try', 'trySafeZone', 'task', 'career', 'qa']) {
      const sp = I18N.sphere(s);
      const text = I18N.t('p.' + key, { safeAction: sp.safeAction, task: sp.task });
      assert.ok(text.length <= R.MAX_STEP_TEXT, lang + ' ' + s + ' ' + key + ': ' + text.length);
    }
  }
  I18N.setLang('ru');
});
