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

  var SPHERES = ['med', 'auto', 'it', 'food', 'factory', 'trade', 'build', 'edu', 'agro', 'finance', 'other'];
  var SHOW = ['process', 'clients', 'equipment', 'numbers', 'task'];
  var HAZARDS = ['machines', 'chemicals', 'height', 'patients'];
  var HIGH_HAZARDS = ['machines', 'chemicals', 'height'];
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

  function sanitize(a) {
    a = a || {};
    var sphere = SPHERES.indexOf(a.sphere) !== -1 ? a.sphere : 'other';
    return {
      org: cleanText(a.org, 80),
      bin: cleanText(a.bin, 12),
      phone: cleanText(a.phone, 20),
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
      slot: SLOTS.indexOf(a.slot) !== -1 ? a.slot : 'saturday',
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
    if (highHazard && a.show.indexOf('equipment') !== -1) notices.push({ code: 'equipmentObserve' });
    if (a.hazards.indexOf('patients') !== -1 && a.show.indexOf('clients') !== -1) notices.push({ code: 'clientsLimited' });

    // 6. Программа и чек-лист
    var program = buildProgram(format, hours, start, highHazard);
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

    // Проставляем время начала каждого блока
    var t = start * 60;
    blocks.forEach(function (b) {
      b.at = formatTime(t);
      t += b.minutes;
    });
    return blocks;
  }

  function buildChecklist(a, highHazard, sessions) {
    var list = ['teacher', 'mentor', 'briefing', 'consent', 'groupOnly', 'noContacts', 'complaint'];
    if (a.hazards.indexOf('machines') !== -1) list.push('machines');
    if (a.hazards.indexOf('chemicals') !== -1) list.push('chemicals');
    if (a.hazards.indexOf('height') !== -1) list.push('height');
    if (a.hazards.indexOf('patients') !== -1) list.push('patients');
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
    var errors = [];
    if (SIGNUP_CLASSES.indexOf(cls) === -1) errors.push({ code: 'signupClass' });
    if (!(count >= MIN_GROUP)) errors.push({ code: 'signupMin', params: { min: MIN_GROUP } });
    else if (count > r.group) errors.push({ code: 'signupTooMany', params: { max: r.group } });
    if (!form.age14) errors.push({ code: 'signupAge' });
    // Дата необязательна. Если указана — не в прошлом и в тот день недели, который предложил работодатель.
    // form.date и form.today — строки 'ГГГГ-ММ-ДД' (today передаёт страница, так правило можно проверить тестом).
    var date = parseDate(form.date);
    if (form.date && !date) errors.push({ code: 'signupDate' });
    else if (date) {
      if (form.today && form.date < form.today) errors.push({ code: 'signupPast' });
      var day = date.getUTCDay(); // 0 — воскресенье, 6 — суббота
      var slot = r.answers && r.answers.slot;
      if (slot === 'weekday' && (day === 0 || day === 6)) errors.push({ code: 'signupWeekday' });
      if (slot === 'saturday' && day !== 6) errors.push({ code: 'signupSaturday' });
    }
    return { ok: errors.length === 0, count: count, cls: cls, date: date ? formatDate(form.date) : '', errors: errors };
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

  // Ближайшие n дат, подходящих под слот работодателя, начиная с завтрашнего дня.
  // Учитель выбирает дату из списка — и не может ошибиться днём недели.
  // Для каникул дни заранее не известны — пустой список (тогда страница показывает обычный календарь).
  function upcomingDates(slot, today, n) {
    var d = parseDate(today);
    if (!d || (slot !== 'weekday' && slot !== 'saturday')) return [];
    var out = [];
    while (out.length < n) {
      d = new Date(d.getTime() + 864e5); // +1 день
      var day = d.getUTCDay();
      var fits = slot === 'saturday' ? day === 6 : day !== 0 && day !== 6;
      if (fits) out.push(d.toISOString().slice(0, 10));
    }
    return out;
  }

  var api = {
    evaluate: evaluate,
    checkSignup: checkSignup,
    upcomingDates: upcomingDates,
    SIGNUP_CLASSES: SIGNUP_CLASSES,
    sanitize: sanitize,
    isValidBin: isValidBin,
    normalizePhone: normalizePhone,
    encodeCard: encodeCard,
    decodeCard: decodeCard,
    MAX_HOURS: MAX_HOURS,
    SPHERES: SPHERES,
    SHOW: SHOW,
    HAZARDS: HAZARDS
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rules = api;
})(this);
