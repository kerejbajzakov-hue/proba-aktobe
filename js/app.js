/*
 * app.js — экраны приложения.
 *
 * Адрес после # определяет экран (это называется «роутер»):
 *   #/            — главная
 *   #/new         — анкета работодателя (#/new/<код> — изменить готовую)
 *   #/p/<код>     — карточка пробы (её получает школа)
 *   #/catalog     — список проб (пока демо)
 *   #/safety      — безопасность и данные
 *
 * Вся логика решений живёт в rules.js, тексты — в i18n.js.
 * Здесь только показываем результат и собираем ответы.
 */
(function () {
  'use strict';

  var t = I18N.t;
  var app = document.getElementById('app');
  // Нижняя панель с главной кнопкой живёт вне #app: #app двигается при переходе,
  // а «прибитая» к низу экрана панель внутри двигающегося блока прыгала бы.
  var dock = document.getElementById('dock');

  // Любой текст от пользователя выводим только через esc(),
  // чтобы нельзя было вставить в страницу чужой код через ссылку.
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function hh(h) { return (h < 10 ? '0' : '') + h + ':00'; }

  // Сегодняшняя дата 'ГГГГ-ММ-ДД' по часам телефона.
  // toISOString() не подходит: он даёт дату по Гринвичу, а в Актобе UTC+5 — до 05:00 там ещё «вчера».
  function localToday() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  // Android-приложение (Capacitor) открывает те же файлы, но с адреса https://localhost.
  // Такую ссылку учитель у себя не откроет, поэтому в приложении
  // ссылки на карточку ведут на сайт в интернете.
  var NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  var PUBLIC_URL = 'https://kerejbajzakov-hue.github.io/proba-aktobe/';

  function cardUrl(code) {
    var base = NATIVE ? PUBLIC_URL : location.origin + location.pathname;
    return base + '#/p/' + code;
  }

  // WhatsApp и Telegram: на сайте — новая вкладка, в приложении — переход по адресу,
  // который Android сам открывает в WhatsApp, Telegram или браузере.
  function openExternal(url) {
    if (NATIVE) location.href = url;
    else window.open(url, '_blank', 'noopener');
  }

  // ---------- Шапка ----------
  // Как в приложении: слева «назад» (не на главной), по центру заголовок экрана, справа язык.

  var CHEVRON = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

  function renderHeader(title) {
    var home = !title;
    document.documentElement.lang = I18N.getLang() === 'kz' ? 'kk' : 'ru';
    document.title = t('app.name') + ' · ' + t('app.city');
    document.getElementById('brand').textContent = home ? t('app.name') + ' · ' + t('app.city') : title;
    document.getElementById('brand').className = 'brand' + (home ? ' is-home' : '');
    document.getElementById('back').hidden = home;
    document.getElementById('back').setAttribute('aria-label', t('nav.back'));
    document.getElementById('lang').textContent = t('lang.other');
  }

  // ---------- Главная ----------

  // Простые иконки прямо в коде: не нужно ничего скачивать
  var ICON = {
    work: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6m-11 0h16a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a1 1 0 0 1 1-1Zm-1 6h18"/></svg>',
    school: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 2 9l10 5 10-5-10-5Zm-6 7.2V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.8M22 9v6"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6l8-3Zm-3.5 9 2.5 2.5 4.5-5"/></svg>'
  };

  // Главная: заголовок в одну мысль и две большие кнопки ролей. Больше ничего —
  // всё остальное человек узнает по ходу анкеты.
  function viewHome() {
    renderHeader();
    app.innerHTML =
      '<h1 class="home-title">' + t('home.title') + '</h1>' +
      '<p class="lead">' + t('home.lead') + '</p>' +
      '<div class="tiles">' +
        '<a class="tile primary" href="#/new">' + ICON.work +
          '<strong>' + t('home.employer') + '</strong><small>' + t('home.employerSub') + '</small></a>' +
        '<a class="tile" href="#/catalog">' + ICON.school +
          '<strong>' + t('home.teacher') + '</strong><small>' + t('home.teacherSub') + '</small></a>' +
      '</div>' +
      '<a class="note-link" href="#/safety">' + ICON.shield + '<span>' + t('home.noreg') + '</span>' + CHEVRON + '</a>';
  }

  // Первый запуск: выбор языка. Текст сразу на двух языках — человек ещё не выбрал.
  // Показываем только на главной: учитель, открывший ссылку на карточку, сразу видит пробу.
  function viewLang() {
    app.innerHTML =
      '<section class="intro">' +
        '<img class="intro-icon" src="icon.svg" alt="" width="56" height="56">' +
        '<h1>Тілді таңдаңыз</h1>' +
        '<p class="lead">Выберите язык</p>' +
        '<div class="list">' +
          '<button class="row-link" type="button" data-lang="kz"><span><strong>Қазақша</strong></span>' + CHEVRON + '</button>' +
          '<button class="row-link" type="button" data-lang="ru"><span><strong>Русский</strong></span>' + CHEVRON + '</button>' +
        '</div>' +
      '</section>';
    [].forEach.call(app.querySelectorAll('[data-lang]'), function (b) {
      b.addEventListener('click', function () { I18N.setLang(b.getAttribute('data-lang')); langSwitch = true; route(); });
    });
  }

  // ---------- Анкета работодателя ----------

  function checkboxes(name, values, prefix, selected) {
    return values.map(function (v) {
      var on = selected.indexOf(v) !== -1 ? ' checked' : '';
      return '<label class="check"><input type="checkbox" name="' + name + '" value="' + v + '"' + on + '> ' + t(prefix + v) + '</label>';
    }).join('');
  }

  // Пункт «Другое»: галочка и поле, куда работодатель пишет свой вариант (поле видно, только когда галочка стоит)
  function otherCheck(name, value) {
    return '<label class="check"><input type="checkbox" data-other="' + name + '"' + (value ? ' checked' : '') + '> ' + t('form.other') + '</label>' +
      '<div class="other-input" data-field="' + name + '"' + (value ? '' : ' hidden') + '>' +
        '<input name="' + name + '" maxlength="80" placeholder="' + t('form.otherPh') + '" value="' + esc(value) + '"></div>';
  }

  // Анкета разбита на 4 шага: на телефоне так легче, чем один длинный список.
  // Ошибки показываем прямо под полем, к которому они относятся.
  var STEP_FIELDS = { 1: ['org', 'bin', 'phone'], 2: ['sphere', 'show', 'hazards'], 3: ['slot', 'start', 'hours', 'group'], 4: ['mentor', 'salary'] };
  var BLOCKER_FIELD = { noOrg: 'org', binInvalid: 'bin', phoneInvalid: 'phone', nothingToShow: 'show', noMentor: 'mentor' };
  var STEPS = 4;
  var createdCode = null; // код карточки, которую только что создали в анкете (тогда на карточке главная кнопка — «Отправить в школу»)

  function viewForm(code) {
    renderHeader(t('form.title'));
    // Если пришли «изменить ответы», подставляем старые
    var a = (code && Rules.decodeCard(code)) || (!code && loadDraft()) || Rules.sanitize({ show: ['process'], mentor: true });

    function options(values, current, label) {
      return values.map(function (v) {
        return '<option value="' + v + '"' + (String(current) === String(v) ? ' selected' : '') + '>' + label(v) + '</option>';
      }).join('');
    }
    var sphereOptions = options(Rules.SPHERES, a.sphere, function (s) { return esc(I18N.sphere(s).name); });
    var slotOptions = options(['saturday', 'weekday', 'holidays'], a.slot, function (s) { return t('slot.' + s); });
    var hourOptions = options([1, 2, 3, 4], a.hours, function (h) { return t('form.hoursN', { n: h }); });
    var startOptions = options([9, 10, 11, 12, 13, 14, 15, 16, 17], a.start, hh);

    function step(n, body) {
      return '<section class="step" data-step="' + n + '"' + (n > 1 ? ' hidden' : '') + '>' +
        '<h1>' + t('form.s' + n) + '</h1>' + body + '</section>';
    }

    app.innerHTML =
      '<div class="progress" aria-hidden="true"><span id="progress-bar"></span></div>' +
      '<form id="f" novalidate>' +
        step(1,
          field(t('form.org'), '<input name="org" maxlength="80" autocomplete="organization" value="' + esc(a.org) + '">', '', 'org') +
          field(t('form.bin'), '<input name="bin" inputmode="numeric" maxlength="12" value="' + esc(a.bin) + '">', t('form.binHint'), 'bin') +
          field(t('form.phone'), '<input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="+7 7__ ___ __ __" value="' + esc(a.phone) + '">', '', 'phone')) +
        step(2,
          field(t('form.sphere'), '<select name="sphere">' + sphereOptions + '</select>', '', 'sphere') +
          '<div class="field other-input" data-field="sphereOther"' + (a.sphere === 'other' ? '' : ' hidden') + '>' +
            '<input name="sphereOther" maxlength="60" placeholder="' + t('form.sphereOtherPh') + '" value="' + esc(a.sphereOther) + '"></div>' +
          '<fieldset data-field="show"><legend>' + t('form.show') + '</legend>' + checkboxes('show', Rules.SHOW, 'show.', a.show) +
            otherCheck('showOther', a.showOther) + '</fieldset>' +
          '<fieldset data-field="hazards"><legend>' + t('form.hazards') + '</legend>' + checkboxes('hazards', Rules.HAZARDS, 'hz.', a.hazards) +
            otherCheck('hazardOther', a.hazardOther) +
            '<small>' + t('form.hazardsHint') + '</small></fieldset>') +
        step(3,
          field(t('form.slot'), '<select name="slot">' + slotOptions + '</select>', '', 'slot') +
          '<div class="row">' +
            field(t('form.start'), '<select name="start">' + startOptions + '</select>', '', 'start') +
            field(t('form.hours'), '<select name="hours">' + hourOptions + '</select>', '', 'hours') +
          '</div>' +
          field(t('form.group'), stepper('group', a.group, 1, 40), '', 'group')) +
        step(4,
          '<div data-field="mentor"><label class="check strong"><input type="checkbox" name="mentor"' + (a.mentor ? ' checked' : '') + '> ' + t('form.mentor') + '</label></div>' +
          field(t('form.salary'), '<input name="salary" type="number" inputmode="numeric" min="0" step="10000" placeholder="' + t('form.salaryPh') + '" value="' + (a.salary || '') + '">', t('form.salaryHint'), 'salary')) +
      '</form>';
    dock.innerHTML =
      '<div class="bottombar">' +
        '<button class="btn" type="button" id="prev">' + t('nav.back') + '</button>' +
        '<button class="btn primary" type="submit" form="f" id="next"></button>' +
      '</div>';
    document.body.classList.add('has-bar');

    var f = document.getElementById('f');
    var current = 1;

    function show(n) {
      var dir = n > current ? 'fwd' : n < current ? 'back' : null;
      current = n;
      [].forEach.call(f.querySelectorAll('.step'), function (el) {
        el.hidden = +el.getAttribute('data-step') !== n;
        if (!el.hidden && dir) animate(el, dir);
      });
      document.getElementById('progress-bar').style.width = (n / STEPS * 100) + '%';
      document.getElementById('prev').hidden = n === 1;
      document.getElementById('next').textContent = n === STEPS ? t('form.submit') : t('form.next');
      window.scrollTo(0, 0);
    }

    // Ошибки по полям: берём «блокеры» из rules.js и оставляем те, что относятся к полям этого шага
    function errorsFor(fields) {
      return Rules.evaluate(readForm(f)).blockers.filter(function (b) {
        return fields.indexOf(BLOCKER_FIELD[b.code]) !== -1;
      });
    }

    // Выбрали «Другое», но ничего не написали — просим дописать (иначе вариант молча потеряется)
    function emptyOthers() {
      return [].filter.call(f.querySelectorAll('.step:not([hidden]) fieldset .other-input:not([hidden]) input'), function (i) {
        return !i.value.trim();
      }).map(function (i) { return { code: 'otherEmpty', field: i.name }; });
    }

    function clearErrors() {
      [].forEach.call(f.querySelectorAll('.has-error'), function (el) { el.classList.remove('has-error'); });
      [].forEach.call(f.querySelectorAll('.err'), function (el) { el.parentNode.removeChild(el); });
    }

    function showErrors(list) {
      clearErrors();
      list.forEach(function (b) {
        var box = f.querySelector('[data-field="' + (b.field || BLOCKER_FIELD[b.code]) + '"]');
        if (!box) return;
        box.classList.remove('shake');
        void box.offsetWidth;
        box.classList.add('has-error', 'shake');
        var p = document.createElement('p');
        p.className = 'err';
        p.setAttribute('role', 'alert');
        p.textContent = t('b.' + b.code);
        box.appendChild(p);
      });
      var first = f.querySelector('.has-error input, .has-error select');
      if (first) first.focus();
    }

    // «Другое»: показываем поле для своего варианта, когда его выбрали
    f.addEventListener('change', function (e) {
      var box = null;
      if (e.target.name === 'sphere') {
        box = f.querySelector('[data-field="sphereOther"]');
        box.hidden = e.target.value !== 'other';
      }
      var other = e.target.getAttribute && e.target.getAttribute('data-other');
      if (other) { box = f.querySelector('.other-input[data-field="' + other + '"]'); box.hidden = !e.target.checked; }
      if (box && !box.hidden) box.querySelector('input').focus();
    });

    // Черновик: если телефон выгрузит страницу (ушли в WhatsApp посмотреть БИН), ответы не пропадут
    function keepDraft() { saveDraft(Rules.encodeCard(Rules.sanitize(readForm(f)))); }
    f.addEventListener('change', keepDraft);
    f.addEventListener('input', function (e) {
      keepDraft();
      var box = e.target.closest && e.target.closest('.has-error');
      if (box) { box.classList.remove('has-error'); var er = box.querySelector('.err'); if (er) er.parentNode.removeChild(er); }
    });

    document.getElementById('prev').addEventListener('click', function () {
      clearErrors();
      if (current > 1) show(current - 1);
      else history.back();
    });

    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var errs = errorsFor(STEP_FIELDS[current]).concat(emptyOthers());
      if (errs.length) { showErrors(errs); return; }
      if (current < STEPS) { show(current + 1); return; }
      var result = Rules.evaluate(readForm(f));
      if (result.status === 'blocked') {
        // На всякий случай: ошибка на прошлом шаге — возвращаемся к нему
        var bad = result.blockers[0];
        for (var n = 1; n <= STEPS; n++) {
          if (STEP_FIELDS[n].indexOf(BLOCKER_FIELD[bad.code]) !== -1) { show(n); showErrors(errorsFor(STEP_FIELDS[n])); return; }
        }
        return;
      }
      createdCode = Rules.encodeCard(result.answers);
      saveDraft('');
      location.hash = '#/p/' + createdCode;
    });

    show(1);
  }

  // Черновик анкеты хранится только в sessionStorage — он стирается, когда вкладку закрывают
  var DRAFT = 'proba-draft';
  function saveDraft(code) { try { if (code) sessionStorage.setItem(DRAFT, code); else sessionStorage.removeItem(DRAFT); } catch (e) {} }
  function loadDraft() { try { return Rules.decodeCard(sessionStorage.getItem(DRAFT) || ''); } catch (e) { return null; } }

  // Поле числа с кнопками «−» и «+»: на телефоне не нужно открывать клавиатуру
  function stepper(name, value, min, max) {
    return '<div class="stepper">' +
      '<button type="button" class="step-btn" data-inc="-1" aria-label="−1">−</button>' +
      '<input name="' + name + '" type="number" inputmode="numeric" min="' + min + '" max="' + max + '" value="' + value + '">' +
      '<button type="button" class="step-btn" data-inc="1" aria-label="+1">+</button></div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-inc]');
    if (!b) return;
    var input = b.parentNode.querySelector('input');
    var v = (parseInt(input.value, 10) || 0) + +b.getAttribute('data-inc');
    input.value = Math.max(+input.min, Math.min(+input.max, v));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  // name — имя поля для показа ошибки под ним (data-field)
  function field(label, input, hint, name) {
    return '<div class="field"' + (name ? ' data-field="' + name + '"' : '') + '><label><span>' + label + '</span>' + input + '</label>' +
      (hint ? '<small>' + hint + '</small>' : '') + '</div>';
  }

  // Текст «Другое» берём, только если галочка стоит
  function otherValue(f, name) {
    var on = f.querySelector('[data-other="' + name + '"]');
    return on && on.checked ? f[name].value : '';
  }

  function readForm(f) {
    function all(name) {
      return Array.prototype.slice.call(f.querySelectorAll('input[name="' + name + '"]:checked')).map(function (i) { return i.value; });
    }
    return {
      org: f.org.value,
      bin: f.bin.value.replace(/\D/g, ''),
      phone: f.phone.value,
      sphere: f.sphere.value,
      show: all('show'),
      hazards: all('hazards'),
      slot: f.slot.value,
      start: f.start.value,
      hours: f.hours.value,
      group: f.group.value,
      mentor: f.mentor.checked,
      salary: f.salary.value,
      sphereOther: f.sphere.value === 'other' ? f.sphereOther.value : '',
      showOther: otherValue(f, 'showOther'),
      hazardOther: otherValue(f, 'hazardOther')
    };
  }

  // ---------- Карточка пробы ----------

  function listBox(kind, title, items) {
    if (!items.length) return '';
    return '<div class="box ' + kind + '"><h3>' + title + '</h3><ul>' +
      items.map(function (i) { return '<li>' + i + '</li>'; }).join('') + '</ul></div>';
  }

  // Раскрывающийся блок: заголовок и счётчик видны сразу, подробности — по нажатию.
  // <details> — встроенный в браузер элемент, работает без JavaScript и в печати раскрывается (см. CSS).
  function fold(title, meta, body) {
    return '<details class="fold"><summary><span>' + title + '</span><em>' + meta + '</em>' + CHEVRON + '</summary>' +
      '<div class="fold-body">' + body + '</div></details>';
  }

  // Панель действий карточки: значок и короткая подпись, как в приложениях телефона
  var TOOL = {
    chat: '<path d="M4 19.5 5.3 16A8 8 0 1 1 8 18.7Z"/>',
    send: '<path d="M21 3 3 10.5l7 2.5 2.5 7L21 3Zm-11 10 5-5"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4"/>'
  };
  function tool(tag, attrs, icon, label) {
    return '<' + tag + ' class="tool" ' + attrs + '><svg viewBox="0 0 24 24" aria-hidden="true">' + icon + '</svg><span>' + label + '</span></' + tag + '>';
  }

  // На бумаге свёрнутых блоков не бывает: перед печатью раскрываем все
  function openFolds() {
    [].forEach.call(document.querySelectorAll('details.fold'), function (d) { d.open = true; });
  }
  window.addEventListener('beforeprint', openFolds);

  function noticeText(n) {
    if (n.code === 'taskReplaced') return t('n.taskReplaced.' + n.params.reason);
    return t('n.' + n.code, n.params);
  }

  function viewCard(code) {
    renderHeader(t('app.name'));
    var answers = Rules.decodeCard(code);
    if (!answers) { app.innerHTML = '<div class="box bad">' + t('card.bad') + '</div>'; return; }

    var r = Rules.evaluate(answers);
    var a = r.answers;
    var sp = I18N.sphere(a.sphere);
    var formatName = t('format.' + r.format);

    // Программа — лента времени: время слева, точка на линии, что происходит и сколько минут
    var program = r.program.map(function (b) {
      return '<li><time>' + b.at + '</time><i aria-hidden="true"></i><div>' +
        t('p.' + b.key, { safeAction: esc(sp.safeAction), task: esc(sp.task) }) +
        '<em>' + t('card.min', { n: b.minutes }) + '</em></div></li>';
    }).join('');

    var groupLine = r.sessions > 1
      ? t('card.sessions', { sessions: r.sessions, size: r.sessionSize })
      : t('card.group', { size: r.group });

    var ready = r.status !== 'blocked';
    var url = cardUrl(code);
    var shareText = t('share.msg', { format: formatName, org: a.org, url: url });
    var waShare = 'https://wa.me/?text=' + encodeURIComponent(shareText);
    var employer = code === createdCode;
    var actions = !ready ? '' :
      '<div class="tools no-print' + (employer ? ' four' : '') + '">' +
        (employer ? '' : tool('a', 'target="_blank" rel="noopener" href="' + waShare + '"', TOOL.chat, 'WhatsApp')) +
        tool('a', 'target="_blank" rel="noopener" href="https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(shareText) + '"', TOOL.send, 'Telegram') +
        tool('button', 'type="button" id="copy"', TOOL.link, t('card.copyShort')) +
        tool('button', 'type="button" id="print"', TOOL.print, t('card.printShort')) +
        tool('a', 'href="#/new/' + code + '"', TOOL.edit, t('card.editShort')) +
      '</div>';

    // Главная кнопка внизу экрана (в зоне большого пальца):
    // работодатель, только что создавший пробу, — отправляет её в школу; учитель — записывает класс.
    var bar = !ready ? '' : '<div class="bottombar no-print">' + (employer
      ? '<a class="btn primary" target="_blank" rel="noopener" href="' + waShare + '">' + t('card.share') + '</a>'
      : '<button class="btn primary" type="button" id="to-signup">' + t('card.toSignup') + '</button>') + '</div>';

    // Главные факты — крупно, чтобы учитель за секунду понял «когда» и «сколько»
    function fact(label, value, sub, wide) {
      return '<div' + (wide ? ' class="wide"' : '') + '><dt>' + label + '</dt><dd>' + value +
        (sub ? '<small>' + sub + '</small>' : '') + '</dd></div>';
    }

    var html =
      (a.demo ? '<div class="demo">' + t('card.demo') + '</div>' : '') +
      (r.status === 'blocked' ? '<p class="status blocked">' + t('status.blocked') + '</p>' : '') +
      '<section class="hero">' +
        '<p class="overline">' + esc(a.sphereOther || sp.name) + '</p>' +
        '<h1>' + esc(a.org) + '</h1>' +
        '<div class="format"><strong>' + formatName + '</strong><span>' + t('format.desc.' + r.format) + '</span>' +
          (a.showOther ? '<span class="also">' + t('card.alsoShow', { text: esc(a.showOther) }) + '</span>' : '') + '</div>' +
        '<dl class="facts">' +
          fact(t('card.lblWhen'), t('slot.' + a.slot), hh(r.start) + '–' + hh(r.end)) +
          fact(t('card.lblGroup'), t('card.upTo', { size: r.group }), r.sessions > 1 ? groupLine : '') +
          (a.salary ? fact(t('card.lblSalary'), a.salary.toLocaleString('ru-RU') + ' ₸', '', true) : '') +
        '</dl>' +
      '</section>' +
      (employer && ready ? '<p class="next-step no-print">' + t('card.nextStep') + '</p>' : '') +
      listBox('bad', t('card.blockers'), r.blockers.map(function (b) { return t('b.' + b.code); })) +
      // «Что мы поправили» — объяснение для работодателя; учителю итог уже виден в фактах и чек-листе
      (employer ? listBox('info', t('card.notices'), r.notices.map(noticeText)) : '') +
      actions +
      '<h2 class="sec">' + t('card.program') + '</h2>' +
      '<ol class="timeline">' + program + '</ol>' +
      '<div class="folds">' +
        fold(t('card.checklist'), r.checklist.length, '<ul class="ticks">' + r.checklist.map(function (c) { return '<li>' + t('c.' + c, { text: esc(a.hazardOther) }) + '</li>'; }).join('') + '</ul>') +
        fold(t('card.roles'), sp.roles.length, '<ul class="ticks plain">' + sp.roles.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>') +
      '</div>' +
      (!a.demo && a.bin ? '<p class="muted bin">' + t('card.bin', { bin: esc(a.bin) }) + '</p>' : '');

    app.innerHTML = html;
    // Шторка с записью класса живёт в #dock рядом с нижней кнопкой и исчезает вместе с ней при смене экрана
    dock.innerHTML = bar + (ready && !employer ? signupForm(a, r) : '');
    if (bar) document.body.classList.add('has-bar');

    var toSignup = document.getElementById('to-signup');
    if (toSignup) toSignup.addEventListener('click', openSheet);

    var copy = document.getElementById('copy');
    if (copy) copy.addEventListener('click', function () { copyText(cardUrl(code), copy); });
    var print = document.getElementById('print');
    if (print) print.addEventListener('click', function () {
      openFolds();
      // В Android-приложении window.print() не работает — печатаем через свой плагин Printer (MainActivity.java)
      if (NATIVE && window.Capacitor.Plugins.Printer) window.Capacitor.Plugins.Printer.print();
      else window.print();
    });
    var sf = document.getElementById('signup');
    if (sf) sf.addEventListener('submit', function (e) { e.preventDefault(); sendSignup(e.target, a, r, formatName); });
  }

  // ---------- Шторка (нижнее модальное окно) ----------
  // <dialog> — встроенное окно браузера: само затемняет фон и не пускает фокус на страницу под ним.
  // Кнопка «назад» телефона должна закрывать шторку, а не уводить с карточки,
  // поэтому при открытии добавляем запись в историю, а «назад» её снимает.
  function openSheet() {
    var d = document.getElementById('sheet');
    if (!d) return;
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    history.pushState({ sheet: true }, '');
  }

  function closeSheet() {
    var d = document.getElementById('sheet');
    if (!d || !d.hasAttribute('open') || d.classList.contains('is-closing')) return;
    d.classList.add('is-closing'); // сначала анимация «уехать вниз», потом закрытие
    setTimeout(function () {
      d.classList.remove('is-closing');
      if (d.close) d.close(); else d.removeAttribute('open');
    }, 180);
  }

  // «Назад» телефона или history.back() — закрываем шторку (адрес не меняется, экран остаётся)
  window.addEventListener('popstate', closeSheet);

  // Крестик, нажатие на затемнённый фон, Esc — снимаем свою запись из истории, это вызовет closeSheet
  function dismissSheet() {
    if (history.state && history.state.sheet) history.back(); else closeSheet();
  }

  document.addEventListener('click', function (e) {
    var d = document.getElementById('sheet');
    if (!d) return;
    if (e.target === d || (e.target.closest && e.target.closest('[data-close]'))) dismissSheet();
  });
  document.addEventListener('cancel', function (e) {
    if (e.target.id === 'sheet') { e.preventDefault(); dismissSheet(); }
  }, true);

  // Форма для учителя: собирает только класс, число и дату — и открывает WhatsApp работодателя.
  // Проверку заявки делает Rules.checkSignup: класс 8–11, от 3 учеников и не больше,
  // чем принимает работодатель, и подтверждение, что всем уже есть 14 лет.
  function signupForm(a, r) {
    var today = localToday();
    var disabled = a.demo ? ' disabled' : '';
    var start = Math.min(5, r.group);
    // Будни и субботы — готовый список ближайших подходящих дат; каникулы — обычный календарь
    var dates = Rules.upcomingDates(a.slot, today, a.slot === 'saturday' ? 6 : 10);
    return '<dialog id="sheet" class="sheet no-print" aria-labelledby="sheet-title"><form id="signup" novalidate>' +
      '<div class="sheet-head"><h2 id="sheet-title">' + t('signup.title') + '</h2>' +
        '<button class="icon-btn" type="button" data-close aria-label="' + t('signup.close') + '">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
      '<div class="sheet-body">' +
        '<div class="row">' +
          field(t('signup.class'), '<select name="cls">' + Rules.SIGNUP_CLASSES.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select>') +
          field(t('signup.count', { max: r.group }), stepper('count', start, 3, r.group)) +
        '</div>' +
        field(t('signup.date'), dates.length
          ? '<select name="date"><option value="">' + t('signup.dateLater') + '</option>' +
              dates.map(function (d) { return '<option value="' + d + '">' + dayLabel(d) + '</option>'; }).join('') + '</select>'
          : '<input name="date" type="date" min="' + today + '">') +
        '<label class="check"><input type="checkbox" name="age14"> ' + t('signup.age') + '</label>' +
        '<p class="muted">' + t('signup.note') + '</p>' +
        '<div id="signup-errors" role="alert"></div>' +
        '<p id="signup-sent" class="sent" hidden>' + t('signup.sent') + '</p>' +
      '</div>' +
      '<div class="sheet-foot">' +
        (a.demo ? '<p class="muted">' + t('signup.demoOff') + '</p>' : '') +
        '<button class="btn primary" type="submit"' + disabled + '>' + t('signup.send') + '</button>' +
      '</div>' +
    '</form></dialog>';
  }

  // '2026-12-19' → «Сб, 19 декабря» на языке интерфейса
  function dayLabel(iso) {
    var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
    return t('day.' + d.getUTCDay()) + ', ' + d.getUTCDate() + ' ' + t('month.' + d.getUTCMonth());
  }

  function sendSignup(f, a, r, formatName) {
    var phone = Rules.normalizePhone(a.phone);
    if (!phone) return;
    var check = Rules.checkSignup(r, { cls: f.cls.value, count: f.count.value, age14: f.age14.checked, date: f.date.value, today: localToday() });
    var box = document.getElementById('signup-errors');
    box.innerHTML = check.ok ? '' : listBox('bad', t('signup.fix'), check.errors.map(function (e) { return t('b.' + e.code, e.params); }));
    if (!check.ok) return;
    var msg = t('signup.msg', {
      format: formatName, org: a.org, cls: check.cls, count: check.count,
      date: check.date || '—'
    });
    openExternal('https://wa.me/' + phone + '?text=' + encodeURIComponent(msg));
    document.getElementById('signup-sent').hidden = false;
  }

  function copyText(text, btn) {
    function done() { btn.querySelector('span').textContent = t('card.copiedShort'); btn.classList.add('is-done'); }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { window.prompt('', text); });
    } else {
      window.prompt('', text);
    }
  }

  // ---------- Каталог ----------

  var catalogCache = null;

  function viewCatalog() {
    renderHeader(t('catalog.title'));
    app.innerHTML = '<p class="lead page-lead">' + t('catalog.lead') + '</p><div id="list" class="list">…</div>';
    var p = catalogCache ? Promise.resolve(catalogCache) : fetch('data/probas.json').then(function (res) {
      if (!res.ok) throw new Error(res.status);
      return res.json();
    });
    p.then(function (items) {
      catalogCache = items;
      var list = document.getElementById('list');
      if (!list) return; // пользователь уже ушёл с экрана
      list.innerHTML = items.map(function (raw) {
        var r = Rules.evaluate(raw);
        var a = r.answers;
        return '<a class="row-link" href="#/p/' + Rules.encodeCard(a) + '"><span>' +
          '<strong>' + esc(a.org) + '</strong>' +
          '<small>' + esc(I18N.sphere(a.sphere).name) + ' · ' + t('format.' + r.format) + '</small>' +
          '<small>' + t('slot.' + a.slot) + ', ' + hh(r.start) + '–' + hh(r.end) + '</small>' +
        '</span>' + CHEVRON + '</a>';
      }).join('');
    }).catch(function () {
      var list = document.getElementById('list');
      if (list) list.innerHTML = '<div class="box bad">' + t('catalog.error') + '</div>';
    });
  }

  // ---------- Безопасность ----------

  function viewSafety() {
    renderHeader(t('safety.title'));
    app.innerHTML =
      '<p>' + t('safety.p1') + '</p><p>' + t('safety.p2') + '</p><p>' + t('safety.p3') + '</p>' +
      listBox('ok', t('safety.rules'), [
        t('r.hours', Rules.MAX_HOURS), t('r.time'), t('r.group'), t('r.hazard'), t('r.bin')
      ]) +
      '<p class="muted">' + t('footer') + '</p>';
  }

  // ---------- Роутер ----------

  // ---------- Анимация переходов ----------
  // Только transform и opacity — их видеокарта двигает сама, это не тормозит даже на дешёвом телефоне.
  // Вперёд — экран въезжает справа, назад — слева. Направление узнаём по истории посещённых адресов.
  var visited = [];
  var langSwitch = false; // смена языка — тот же экран, просто плавно меняем текст

  function direction(h) {
    if (langSwitch) { langSwitch = false; return 'fade'; }
    if (visited.length > 1 && visited[visited.length - 2] === h) { visited.pop(); return 'back'; }
    if (visited[visited.length - 1] !== h) visited.push(h);
    return visited.length === 1 ? 'fade' : 'fwd';
  }

  // Перезапуск CSS-анимации: убрать класс, заставить браузер это «заметить», вернуть класс
  function animate(el, cls) {
    el.classList.remove('enter-fwd', 'enter-back', 'enter-fade');
    void el.offsetWidth;
    el.classList.add('enter-' + cls);
  }

  function route() {
    var h = location.hash.replace(/^#\/?/, '');
    var dir = direction(h);
    dock.innerHTML = '';
    var parts = h.split('/');
    var intro = !I18N.hasChosen() && parts[0] === '';
    // Класс экрана на body: заодно убирает has-bar с прошлого экрана; page-… нужен для раскладки на компьютере
    document.body.className = intro ? 'is-intro' : 'page-' + (parts[0] || 'home');
    if (intro) renderHeader();
    if (intro) viewLang();
    else if (parts[0] === 'new') viewForm(parts[1]);
    else if (parts[0] === 'p' && parts[1]) viewCard(parts[1]);
    else if (parts[0] === 'catalog') viewCatalog();
    else if (parts[0] === 'safety') viewSafety();
    else viewHome();
    animate(app, dir);
    window.scrollTo(0, 0);
  }

  document.getElementById('lang').addEventListener('click', function () {
    I18N.setLang(I18N.getLang() === 'ru' ? 'kz' : 'ru');
    langSwitch = true;
    route();
  });

  // «Назад» в шапке: как кнопка «назад» телефона; если истории нет (открыли по ссылке) — на главную
  document.getElementById('back').addEventListener('click', function () {
    if (history.length > 1) history.back();
    else location.hash = '#/';
  });

  window.addEventListener('hashchange', route);
  route();

  // Офлайн-режим: сохраняем файлы приложения в телефоне (работает только по https или localhost).
  // В Android-приложении файлы и так лежат внутри APK — сервис-воркер там не нужен.
  if (!NATIVE && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* без офлайна тоже работает */ });
  }
})();
