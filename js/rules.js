/*
 * rules.js — «мозг» приложения.
 *
 * Получает ответы работодателя (answers) и решает:
 *   1) можно ли проводить пробу (blockers — что мешает);
 *   2) какой формат безопасен: экскурсия, день на работе или учебная задача;
 *   3) сколько длится проба и во сколько начинается (подрезает до безопасных лимитов);
 *   4) программу по минутам;
 *   5) чек-лист безопасности под конкретные риски.
 *
 * Файл не трогает страницу (нет document/window), поэтому его можно
 * проверять тестами в Node: см. tests/rules.test.js.
 */
(function (root) {
  'use strict';

  // ---------- Константы-правила (консервативные, проверить на adilet.zan.kz) ----------

  // Максимум часов пробы в зависимости от того, когда она проходит.
  // В будни у школьника уроки, поэтому меньше.
  var MAX_HOURS = { weekday: 2, saturday: 3, holidays: 4 };
  var EARLIEST_START = 9;   // не раньше 09:00
  var LATEST_END = 18;      // закончить не позже 18:00
  var MIN_GROUP = 3;        // никаких встреч один на один
  var MAX_SESSION = 10;     // больше 10 человек одному наставнику не уследить
  var MAX_STEPS = 10;       // программа, которую предприятие составило само: не больше 10 пунктов
  var MAX_STEP_TEXT = 140;  // и не длиннее 140 символов каждый
  // Готовые пункты программы: их тексты (p.intro, p.tour …) есть на двух языках в i18n.js
  var STEP_KEYS = ['intro', 'tour', 'observe', 'try', 'trySafeZone', 'taskBrief', 'task', 'present', 'career', 'qa'];
  var MAX_ABOUT = 300;      // длина описания: оно едет в ссылке, а длинные ссылки рвутся в мессенджерах
  var MAX_DATES = 20;

  // Кто пользуется сайтом. В тестовой версии роль человек выбирает сам, в рабочей её нужно будет подтвердить
  var ROLES = ['business', 'teacher', 'student'];

  // Города. Астаны, Алматы и Шымкента нет намеренно: молодёжь уезжает туда, а мы помогаем остальным городам.
  // Первый — город пилота: он же подставляется в старые ссылки, где города ещё не было
  var CITIES = ['aktobe', 'karaganda', 'oral', 'atyrau', 'kostanay', 'pavlodar', 'oskemen', 'taraz'];
  var SPHERES = ['med', 'auto', 'it', 'food', 'factory', 'trade', 'build', 'edu', 'agro', 'finance', 'other'];
  var SHOW = ['process', 'clients', 'equipment', 'numbers', 'task'];
  var HAZARDS = ['machines', 'chemicals', 'height', 'transport', 'patients', 'data', 'hot', 'sharp', 'animals'];
  // Серьёзные риски: при них школьники только наблюдают, учебной задачи нет
  var HIGH_HAZARDS = ['machines', 'chemicals', 'height', 'transport'];

  // Вопросы анкеты под каждую сферу: что можно показать и какие риски там бывают.
  // В кофейне нет высоты и пациентов, в IT-студии нет станков — лишнего не спрашиваем.
  // Если чего-то не хватает, работодатель пишет свой вариант в «Другое».
  var SPHERE_QUESTIONS = {
    med:     { show: ['process', 'clients', 'equipment', 'numbers', 'task'], hazards: ['patients', 'chemicals'] },
    auto:    { show: ['process', 'clients', 'equipment', 'numbers', 'task'], hazards: ['machines', 'chemicals', 'transport'] },
    it:      { show: ['process', 'numbers', 'task'],                         hazards: ['data'] },
    food:    { show: ['process', 'equipment', 'numbers', 'task'],            hazards: ['hot', 'sharp'] },
    factory: { show: ['process', 'equipment', 'numbers', 'task'],            hazards: ['machines', 'chemicals', 'height', 'transport'] },
    trade:   { show: ['process', 'clients', 'numbers', 'task'],              hazards: ['transport'] },
    build:   { show: ['process', 'equipment', 'numbers', 'task'],            hazards: ['height', 'machines', 'transport'] },
    edu:     { show: ['process', 'clients', 'numbers', 'task'],              hazards: ['data'] },
    agro:    { show: ['process', 'equipment', 'numbers', 'task'],            hazards: ['machines', 'chemicals', 'animals'] },
    finance: { show: ['process', 'clients', 'numbers', 'task'],              hazards: ['data'] },
    other:   { show: SHOW, hazards: HAZARDS }
  };

  function questionsFor(sphere) { return SPHERE_QUESTIONS[sphere] || SPHERE_QUESTIONS.other; }
  var SLOTS = ['weekday', 'saturday', 'holidays'];

  // ---------- Проверки ----------

  /**
   * Проверка БИН (12 цифр) по контрольной сумме, как у ИИН/БИН в Казахстане.
   * 1-2 цифры — год, 3-4 — месяц регистрации (01..12), 12-я — контрольная.
   */
  function isValidBin(bin) {
    if (typeof bin !== 'string' || !/^\d{12}$/.test(bin)) return false;
    var d = bin.split('').map(Number);
    var month = d[2] * 10 + d[3];
    if (month < 1 || month > 12) return false;
    var w1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    var w2 = [3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2];
    var c = weightedMod11(d, w1);
    if (c === 10) {
      c = weightedMod11(d, w2);
      if (c === 10) return false;
    }
    return c === d[11];
  }

  function weightedMod11(digits, weights) {
    var s = 0;
    for (var i = 0; i < 11; i++) s += digits[i] * weights[i];
    return s % 11;
  }

  /** Приводит телефон к виду 7XXXXXXXXXX (для ссылки WhatsApp). null — если не похоже на номер РК. */
  function normalizePhone(phone) {
    if (typeof phone !== 'string') return null;
    var p = phone.replace(/\D/g, '');
    if (p.length === 11 && p.charAt(0) === '8') p = '7' + p.slice(1);
    if (p.length === 10) p = '7' + p;
    return /^7\d{10}$/.test(p) ? p : null;
  }

  // ---------- Очистка входных данных ----------
  // Ответы могут прийти из ссылки, которую кто-то подделал, поэтому
  // берём только известные значения и обрезаем длину текста.

  function pickList(list, allowed) {
    if (!Array.isArray(list)) return [];
    return allowed.filter(function (x) { return list.indexOf(x) !== -1; });
  }

  function clampInt(v, min, max, def) {
    var n = parseInt(v, 10);
    if (isNaN(n)) return def;
    return Math.max(min, Math.min(max, n));
  }

  function cleanText(v, max) {
    return typeof v === 'string' ? v.trim().slice(0, max) : '';
  }

  // Даты 'ГГГГ-ММ-ДД': только настоящие, подходящие под выбранные дни, без повторов, по порядку
  function cleanDates(list, slot) {
    return list.filter(function (d, i) {
      var date = typeof d === 'string' && parseDate(d);
      return date && fitsSlot(date, slot) && list.indexOf(d) === i;
    }).sort().slice(0, MAX_DATES);
  }

  // Программа предприятия: список пунктов { key, minutes } (готовый текст) или { text, minutes } (свой текст).
  // null — предприятие ничего не меняло, программу составляет buildProgram.
  // Знакомство и инструктаж по безопасности всегда стоят первыми: убрать их нельзя.
  function cleanProgram(list) {
    if (!Array.isArray(list)) return null;
    var steps = list.map(function (s) {
      s = s || {};
      var step = STEP_KEYS.indexOf(s.key) !== -1 ? { key: s.key } : { text: cleanText(s.text, MAX_STEP_TEXT) };
      step.minutes = clampInt(s.minutes, 5, 240, 15);
      return step;
    }).filter(function (s) { return s.key || s.text; });
    if (!steps.length) return null;
    var intro = steps.filter(function (s) { return s.key === 'intro'; })[0] || { key: 'intro', minutes: 15 };
    return [intro].concat(steps.filter(function (s) { return s.key !== 'intro'; })).slice(0, MAX_STEPS);
  }

  function sanitize(a) {
    a = a || {};
    var sphere = SPHERES.indexOf(a.sphere) !== -1 ? a.sphere : 'other';
    var slot = SLOTS.indexOf(a.slot) !== -1 ? a.slot : 'saturday';
    return {
      org: cleanText(a.org, 80),
      city: CITIES.indexOf(a.city) !== -1 ? a.city : CITIES[0],
      bin: cleanText(a.bin, 12),
      phone: cleanText(a.phone, 20),
      about: cleanText(a.about, MAX_ABOUT),
      sphere: sphere,
      // «Другое»: работодатель пишет свой вариант, если ничего из списка не подошло
      sphereOther: sphere === 'other' ? cleanText(a.sphereOther, 60) : '',
      show: pickList(a.show, SHOW),
      showOther: cleanText(a.showOther, 80),
      hazards: pickList(a.hazards, HAZARDS),
      hazardOther: cleanText(a.hazardOther, 80),
      hours: clampInt(a.hours, 1, 8, 2),
      group: clampInt(a.group, 1, 40, 5),
      start: clampInt(a.start, 0, 23, 15),
      slot: slot,
      // dates — даты, которые назвал работодатель; null — не называл (тогда предлагаем ближайшие подходящие дни)
      dates: Array.isArray(a.dates) ? cleanDates(a.dates, slot) : null,
      // busy — даты, которые работодатель убрал, потому что на них уже записались
      busy: Array.isArray(a.busy) ? cleanDates(a.busy, slot) : [],
      program: cleanProgram(a.program),
      mentor: a.mentor === true,
      salary: clampInt(a.salary, 0, 5000000, 0),
      demo: a.demo === true
    };
  }

  // ---------- Главная функция ----------

  function evaluate(raw) {
    var a = sanitize(raw);
    var blockers = [];
    var notices = [];

    // 1. Что делает пробу невозможной
    if (!a.org) blockers.push({ code: 'noOrg' });
    if (!a.demo && !isValidBin(a.bin)) blockers.push({ code: 'binInvalid' });
    if (!a.demo && !normalizePhone(a.phone)) blockers.push({ code: 'phoneInvalid' });
    if (!a.mentor) blockers.push({ code: 'noMentor' });
    if (a.show.length === 0 && !a.showOther) blockers.push({ code: 'nothingToShow' });

    // 2. Длительность: подрезаем до лимита
    var limit = MAX_HOURS[a.slot];
    var hours = a.hours;
    if (hours > limit) {
      notices.push({ code: 'hoursCut', params: { from: a.hours, to: limit } });
      hours = limit;
    }

    // 3. Время начала: в пределах 09:00–18:00
    var start = a.start;
    if (start < EARLIEST_START) {
      notices.push({ code: 'startMoved', params: { from: a.start, to: EARLIEST_START } });
      start = EARLIEST_START;
    }
    if (start + hours > LATEST_END) {
      var newStart = LATEST_END - hours;
      notices.push({ code: 'startMoved', params: { from: start, to: newStart } });
      start = newStart;
    }

    // 4. Группа: не меньше 3, не больше 10 за один раз
    var group = a.group;
    if (group < MIN_GROUP) {
      notices.push({ code: 'groupMin', params: { from: group, to: MIN_GROUP } });
      group = MIN_GROUP;
    }
    var sessions = Math.ceil(group / MAX_SESSION);
    var sessionSize = Math.ceil(group / sessions);
    if (sessions > 1) notices.push({ code: 'groupSplit', params: { sessions: sessions, size: sessionSize } });

    // 5. Формат
    // Свой риск («Другое») мы не можем оценить, поэтому считаем его серьёзным — как станки или химию
    var highHazard = !!a.hazardOther || a.hazards.some(function (h) { return HIGH_HAZARDS.indexOf(h) !== -1; });
    var wantsTask = a.show.indexOf('task') !== -1;
    var hasWork = !!a.showOther || a.show.some(function (s) { return s === 'process' || s === 'clients' || s === 'equipment'; });
    var format;
    if (wantsTask && !highHazard && hours >= 2) format = 'task';
    else if (hours >= 2 && (hasWork || wantsTask)) format = 'day';
    else format = 'excursion';

    if (wantsTask && format !== 'task') {
      notices.push({ code: 'taskReplaced', params: { reason: highHazard ? 'hazard' : 'time' } });
    }
    function risk(h) { return a.hazards.indexOf(h) !== -1; }
    if ((highHazard || risk('hot') || risk('sharp')) && a.show.indexOf('equipment') !== -1) notices.push({ code: 'equipmentObserve' });
    if ((risk('patients') || risk('data')) && a.show.indexOf('clients') !== -1) notices.push({ code: 'clientsLimited' });

    // 6. Программа и чек-лист
    var program = a.program ? ownProgram(a.program, start, highHazard) : buildProgram(format, hours, start, highHazard);
    // Своя программа должна уместиться в часы пробы: их предел связан с безопасностью
    if (a.program && programMinutes(program) > hours * 60) {
      blockers.push({ code: 'programLong', params: { over: programMinutes(program) - hours * 60 } });
    }
    var checklist = buildChecklist(a, highHazard, sessions);

    var status = blockers.length ? 'blocked' : (notices.length ? 'adjusted' : 'ok');

    return {
      status: status,
      answers: a,
      format: format,
      hours: hours,
      start: start,
      end: start + hours,
      group: group,
      sessions: sessions,
      sessionSize: sessionSize,
      program: program,
      ownProgram: !!a.program,
      highHazard: highHazard,
      checklist: checklist,
      notices: notices,
      blockers: blockers
    };
  }

  /** Раскладывает время пробы на блоки. Сумма минут всегда равна hours * 60. */
  function buildProgram(format, hours, start, highHazard) {
    var total = hours * 60;
    var blocks = [{ key: 'intro', minutes: 15 }];
    var fixedEnd = [{ key: 'career', minutes: 20 }, { key: 'qa', minutes: 10 }];
    var rest = total - 15 - 30;

    if (format === 'excursion') {
      blocks.push({ key: 'tour', minutes: rest });
    } else if (format === 'day') {
      var tour = round5(rest * 0.3);
      var tryIt = round5(rest * 0.35);
      blocks.push({ key: 'tour', minutes: tour });
      blocks.push({ key: 'observe', minutes: rest - tour - tryIt });
      blocks.push({ key: highHazard ? 'trySafeZone' : 'try', minutes: tryIt });
    } else { // task
      var tourT = round5(rest * 0.25);
      blocks.push({ key: 'tour', minutes: tourT });
      blocks.push({ key: 'taskBrief', minutes: 10 });
      blocks.push({ key: 'task', minutes: rest - tourT - 20 });
      blocks.push({ key: 'present', minutes: 10 });
    }
    blocks = blocks.concat(fixedEnd);

    return setTimes(blocks, start);
  }

  /** Проставляет время начала каждого пункта. */
  function setTimes(blocks, start) {
    var t = start * 60;
    blocks.forEach(function (b) {
      b.at = formatTime(t);
      t += b.minutes;
    });
    return blocks;
  }

  /**
   * Программа, которую составило предприятие. Если на месте серьёзный риск, готовые пункты
   * «попробовать» и «учебная задача» всё равно превращаются в действие в безопасной зоне.
   */
  function ownProgram(steps, start, highHazard) {
    return setTimes(steps.map(function (s) {
      var key = safeKey(s.key, highHazard);
      return key ? { key: key, minutes: s.minutes } : { text: s.text, minutes: s.minutes };
    }), start);
  }

  function safeKey(key, highHazard) { return highHazard && (key === 'try' || key === 'task') ? 'trySafeZone' : key; }

  function programMinutes(steps) { return steps.reduce(function (sum, s) { return sum + s.minutes; }, 0); }

  function buildChecklist(a, highHazard, sessions) {
    var list = ['teacher', 'mentor', 'briefing', 'consent', 'groupOnly', 'noContacts', 'complaint'];
    // У каждого риска — свой пункт чек-листа с тем же именем (тексты c.machines, c.hot и т. д. в i18n.js)
    list = list.concat(a.hazards);
    if (a.hazardOther) list.push('otherHazard');
    if (highHazard) list.push('ppe');
    if (sessions > 1) list.push('split');
    return list;
  }

  function round5(x) { return Math.round(x / 5) * 5; }

  function formatTime(totalMinutes) {
    var h = Math.floor(totalMinutes / 60);
    var m = totalMinutes % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  // ---------- Тестовые данные ----------
  // Чтобы посмотреть сервис, не вводя данные настоящей компании. БИН вымышленный,
  // но с верной контрольной цифрой; телефон — заглушка, на него ничего не отправляется.
  var TEST_BIN = '210340001239';
  var TEST_PHONE = '+7 700 000 00 00';

  function testBusiness(today, city) {
    return sanitize({
      org: 'Тестовая кофейня', city: city, bin: TEST_BIN, phone: TEST_PHONE,
      about: 'Варим кофе и печём десерты. Покажем, как работает бариста и из чего складывается цена чашки.',
      sphere: 'food', show: ['process', 'equipment', 'task'], hazards: ['hot'],
      slot: 'saturday', dates: upcomingDates('saturday', today, 3), start: 11, hours: 2, group: 8,
      mentor: true, salary: 150000
    });
  }

  // Телефон-заглушка или демо: сообщения не отправляем, а показываем их текст
  function isTestPhone(a) { return a.demo || normalizePhone(a.phone) === normalizePhone(TEST_PHONE); }
  // Тестовое предприятие нельзя опубликовать в общем списке
  function isTest(a) { return isTestPhone(a) || a.bin === TEST_BIN; }

  // ---------- Ссылка-карточка ----------
  // Ответы упаковываются прямо в ссылку. Сервера нет, поэтому
  // приложение ничего не хранит, а данные детей в ссылку не попадают вообще.

  function encodeCard(answers) {
    var json = JSON.stringify(sanitize(answers));
    var bytes = new TextEncoder().encode(json);
    var bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeCard(code) {
    try {
      var b64 = String(code).replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return sanitize(JSON.parse(new TextDecoder().decode(bytes)));
    } catch (e) {
      return null;
    }
  }

  // ---------- Заявка учителя ----------
  // Проверяет заявку школы на конкретную пробу (r — результат evaluate).
  // Пробы для 14–17 лет, поэтому записывают только 8–11 классы,
  // и учитель подтверждает, что всем ученикам группы уже есть 14.
  var SIGNUP_CLASSES = [8, 9, 10, 11];

  function checkSignup(r, form) {
    var count = parseInt(form.count, 10);
    var cls = parseInt(form.cls, 10);
    var school = cleanText(form.school, 60);
    var errors = [];
    // Предприятие должно видеть, кто пишет: школу можно найти и перезвонить
    if (school.length < 2) errors.push({ code: 'signupSchool' });
    if (SIGNUP_CLASSES.indexOf(cls) === -1) errors.push({ code: 'signupClass' });
    if (!(count >= MIN_GROUP)) errors.push({ code: 'signupMin', params: { min: MIN_GROUP } });
    else if (count > r.group) errors.push({ code: 'signupTooMany', params: { max: r.group } });
    if (!form.age14) errors.push({ code: 'signupAge' });
    // Интервью №1: работодатель согласен, если за группой стоит ответственный человек и дети идут сами
    if (!form.adult) errors.push({ code: 'signupAdult' });
    // Дата необязательна. Если указана — не в прошлом и в тот день недели, который предложил работодатель.
    // form.date и form.today — строки 'ГГГГ-ММ-ДД' (today передаёт страница, так правило можно проверить тестом).
    var date = parseDate(form.date);
    if (form.date && !date) errors.push({ code: 'signupDate' });
    else if (date) {
      if (form.today && form.date < form.today) errors.push({ code: 'signupPast' });
      var a = r.answers;
      if (!fitsSlot(date, a.slot)) errors.push({ code: a.slot === 'weekday' ? 'signupWeekday' : 'signupSaturday' });
      // Работодатель убрал эту дату или не называл её
      else if (a.busy.indexOf(form.date) !== -1 || (a.dates && a.dates.indexOf(form.date) === -1)) errors.push({ code: 'signupBusy' });
    }
    return { ok: errors.length === 0, school: school, count: count, cls: cls, date: date ? formatDate(form.date) : '', errors: errors };
  }

  // 'ГГГГ-ММ-ДД' → дата (в UTC, чтобы день недели не зависел от часового пояса) или null
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 ? d : null; // отсекаем 31 февраля и т. п.
  }

  // 'ГГГГ-ММ-ДД' → 'ДД.ММ.ГГГГ' — так дату привычнее читать в WhatsApp
  function formatDate(s) {
    return s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4);
  }

  // Подходит ли день недели: будни — пн–пт, суббота — сб, каникулы — любой день
  function fitsSlot(date, slot) {
    var day = date.getUTCDay(); // 0 — воскресенье, 6 — суббота
    if (slot === 'saturday') return day === 6;
    if (slot === 'weekday') return day !== 0 && day !== 6;
    return true;
  }

  // Свободные даты предприятия: названные работодателем (или ближайшие подходящие),
  // без прошедших и без тех, что он убрал.
  function openDates(a, today) {
    var list = a.dates || upcomingDates(a.slot, today, a.slot === 'saturday' ? 6 : 10);
    return list.filter(function (d) { return d > today && a.busy.indexOf(d) === -1; });
  }

  // Ближайшие n дат, подходящих под слот работодателя, начиная с завтрашнего дня.
  // Учитель выбирает дату из списка — и не может ошибиться днём недели.
  // Для каникул дни заранее не известны — пустой список (тогда страница показывает обычный календарь).
  function upcomingDates(slot, today, n) {
    var d = parseDate(today);
    if (!d || (slot !== 'weekday' && slot !== 'saturday')) return [];
    var out = [];
    while (out.length < n) {
      d = new Date(d.getTime() + 864e5); // +1 день
      if (fitsSlot(d, slot)) out.push(d.toISOString().slice(0, 10));
    }
    return out;
  }

  var api = {
    evaluate: evaluate,
    checkSignup: checkSignup,
    upcomingDates: upcomingDates,
    openDates: openDates,
    questionsFor: questionsFor,
    testBusiness: testBusiness,
    isTestPhone: isTestPhone,
    isTest: isTest,
    SIGNUP_CLASSES: SIGNUP_CLASSES,
    sanitize: sanitize,
    isValidBin: isValidBin,
    normalizePhone: normalizePhone,
    encodeCard: encodeCard,
    decodeCard: decodeCard,
    MAX_HOURS: MAX_HOURS,
    MAX_ABOUT: MAX_ABOUT,
    MAX_STEPS: MAX_STEPS,
    MAX_STEP_TEXT: MAX_STEP_TEXT,
    programMinutes: programMinutes,
    safeKey: safeKey,
    formatTime: formatTime,
    CITIES: CITIES,
    ROLES: ROLES,
    SPHERES: SPHERES,
    SHOW: SHOW,
    HAZARDS: HAZARDS
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rules = api;
})(this);
