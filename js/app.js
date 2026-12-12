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

  // Любой текст от пользователя выводим только через esc(),
  // чтобы нельзя было вставить в страницу чужой код через ссылку.
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function hh(h) { return (h < 10 ? '0' : '') + h + ':00'; }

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

  function renderHeader() {
    document.documentElement.lang = I18N.getLang() === 'kz' ? 'kk' : 'ru';
    document.title = t('app.name') + ' · ' + t('app.city');
    document.getElementById('brand').textContent = t('app.name') + ' · ' + t('app.city');
    document.getElementById('nav').innerHTML =
      '<a href="#/">' + t('nav.home') + '</a>' +
      '<a href="#/new">' + t('nav.new') + '</a>' +
      '<a href="#/catalog">' + t('nav.catalog') + '</a>' +
      '<a href="#/safety">' + t('nav.safety') + '</a>';
    document.getElementById('lang').textContent = t('lang.other');
    document.getElementById('footer').textContent = t('footer');
  }

  // ---------- Главная ----------

  function viewHome() {
    app.innerHTML =
      '<section class="hero">' +
        '<p class="tag">' + t('app.tagline') + '</p>' +
        '<h1>' + t('home.title') + '</h1>' +
        '<p>' + t('home.lead') + '</p>' +
        '<a class="btn primary" href="#/new">' + t('home.employer') + '</a>' +
        '<a class="btn" href="#/catalog">' + t('home.teacher') + '</a>' +
      '</section>' +
      '<ol class="steps">' +
        '<li>' + t('home.step1') + '</li>' +
        '<li>' + t('home.step2') + '</li>' +
        '<li>' + t('home.step3') + '</li>' +
      '</ol>' +
      '<p class="muted">' + t('home.noreg') + '</p>';
  }

  // ---------- Анкета работодателя ----------

  function checkboxes(name, values, prefix, selected) {
    return values.map(function (v) {
      var on = selected.indexOf(v) !== -1 ? ' checked' : '';
      return '<label class="check"><input type="checkbox" name="' + name + '" value="' + v + '"' + on + '> ' + t(prefix + v) + '</label>';
    }).join('');
  }

  function viewForm(code) {
    // Если пришли «изменить ответы», подставляем старые
    var a = (code && Rules.decodeCard(code)) || Rules.sanitize({ show: ['process'], mentor: true });

    var sphereOptions = Rules.SPHERES.map(function (s) {
      return '<option value="' + s + '"' + (a.sphere === s ? ' selected' : '') + '>' + esc(I18N.sphere(s).name) + '</option>';
    }).join('');

    var slotOptions = ['saturday', 'weekday', 'holidays'].map(function (s) {
      return '<option value="' + s + '"' + (a.slot === s ? ' selected' : '') + '>' + t('slot.' + s) + '</option>';
    }).join('');

    var hourOptions = [1, 2, 3, 4].map(function (h) {
      return '<option value="' + h + '"' + (a.hours === h ? ' selected' : '') + '>' + h + '</option>';
    }).join('');

    var startOptions = [9, 10, 11, 12, 13, 14, 15, 16, 17].map(function (h) {
      return '<option value="' + h + '"' + (a.start === h ? ' selected' : '') + '>' + hh(h) + '</option>';
    }).join('');

    app.innerHTML =
      '<h1>' + t('form.title') + '</h1>' +
      '<form id="f" novalidate>' +
        field(t('form.org'), '<input name="org" maxlength="80" autocomplete="organization" value="' + esc(a.org) + '">') +
        field(t('form.bin'), '<input name="bin" inputmode="numeric" maxlength="12" value="' + esc(a.bin) + '">', t('form.binHint')) +
        field(t('form.phone'), '<input name="phone" type="tel" inputmode="tel" maxlength="20" placeholder="+7 7__ ___ __ __" value="' + esc(a.phone) + '">') +
        field(t('form.sphere'), '<select name="sphere">' + sphereOptions + '</select>') +
        '<fieldset><legend>' + t('form.show') + '</legend>' + checkboxes('show', Rules.SHOW, 'show.', a.show) + '</fieldset>' +
        '<fieldset><legend>' + t('form.hazards') + '</legend>' + checkboxes('hazards', Rules.HAZARDS, 'hz.', a.hazards) +
          '<small>' + t('form.hazardsHint') + '</small></fieldset>' +
        '<div class="row">' +
          field(t('form.slot'), '<select name="slot">' + slotOptions + '</select>') +
          field(t('form.start'), '<select name="start">' + startOptions + '</select>') +
          field(t('form.hours'), '<select name="hours">' + hourOptions + '</select>') +
        '</div>' +
        field(t('form.group'), '<input name="group" type="number" inputmode="numeric" min="1" max="40" value="' + a.group + '">') +
        '<label class="check strong"><input type="checkbox" name="mentor"' + (a.mentor ? ' checked' : '') + '> ' + t('form.mentor') + '</label>' +
        field(t('form.salary'), '<input name="salary" type="number" inputmode="numeric" min="0" step="10000" value="' + (a.salary || '') + '">', t('form.salaryHint')) +
        '<div id="errors"></div>' +
        '<button class="btn primary" type="submit">' + t('form.submit') + '</button>' +
      '</form>';

    document.getElementById('f').addEventListener('submit', function (e) {
      e.preventDefault();
      var answers = readForm(e.target);
      var result = Rules.evaluate(answers);
      if (result.status === 'blocked') {
        document.getElementById('errors').innerHTML = listBox('bad', t('card.blockers'),
          result.blockers.map(function (b) { return t('b.' + b.code); }));
        document.getElementById('errors').scrollIntoView({ behavior: 'smooth' });
        return;
      }
      location.hash = '#/p/' + Rules.encodeCard(result.answers);
    });
  }

  function field(label, input, hint) {
    return '<label class="field"><span>' + label + '</span>' + input + (hint ? '<small>' + hint + '</small>' : '') + '</label>';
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
      salary: f.salary.value
    };
  }

  // ---------- Карточка пробы ----------

  function listBox(kind, title, items) {
    if (!items.length) return '';
    return '<div class="box ' + kind + '"><h3>' + title + '</h3><ul>' +
      items.map(function (i) { return '<li>' + i + '</li>'; }).join('') + '</ul></div>';
  }

  function noticeText(n) {
    if (n.code === 'taskReplaced') return t('n.taskReplaced.' + n.params.reason);
    return t('n.' + n.code, n.params);
  }

  function viewCard(code) {
    var answers = Rules.decodeCard(code);
    if (!answers) { app.innerHTML = '<div class="box bad">' + t('card.bad') + '</div>'; return; }

    var r = Rules.evaluate(answers);
    var a = r.answers;
    var sp = I18N.sphere(a.sphere);
    var formatName = t('format.' + r.format);

    var program = r.program.map(function (b) {
      return '<li><time>' + b.at + '</time><span>' +
        t('p.' + b.key, { safeAction: esc(sp.safeAction), task: esc(sp.task) }) +
        '</span><em>' + t('card.min', { n: b.minutes }) + '</em></li>';
    }).join('');

    var groupLine = r.sessions > 1
      ? t('card.sessions', { sessions: r.sessions, size: r.sessionSize })
      : t('card.group', { size: r.group });

    var html =
      (a.demo ? '<div class="demo">' + t('card.demo') + '</div>' : '') +
      '<div class="status ' + r.status + '">' + t('status.' + r.status) + '</div>' +
      '<p class="tag">' + esc(sp.name) + '</p>' +
      '<h1>' + esc(a.org) + '</h1>' +
      '<div class="format"><strong>' + formatName + '</strong><p>' + t('format.desc.' + r.format) + '</p>' +
        '<p>' + t('card.when', { slot: t('slot.' + a.slot), start: hh(r.start), end: hh(r.end) }) + ' · ' + groupLine + '</p></div>' +
      listBox('bad', t('card.blockers'), r.blockers.map(function (b) { return t('b.' + b.code); })) +
      listBox('info', t('card.notices'), r.notices.map(noticeText)) +
      '<h2>' + t('card.program') + '</h2><ol class="program">' + program + '</ol>' +
      '<h2>' + t('card.roles') + '</h2><ul class="roles">' +
        sp.roles.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      (a.salary ? '<p><strong>' + t('card.salary', { salary: a.salary.toLocaleString('ru-RU') }) + '</strong></p>' : '') +
      listBox('ok', t('card.checklist'), r.checklist.map(function (c) { return t('c.' + c); })) +
      (!a.demo && a.bin ? '<p class="muted">' + t('card.bin', { bin: esc(a.bin) }) + '</p>' : '');

    if (r.status !== 'blocked') {
      var url = cardUrl(code);
      var shareText = t('share.msg', { format: formatName, org: a.org, url: url });
      html +=
        '<div class="actions no-print">' +
          '<a class="btn primary" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(shareText) + '">' + t('card.share') + ' · WhatsApp</a>' +
          '<a class="btn" target="_blank" rel="noopener" href="https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(shareText) + '">Telegram</a>' +
          '<button class="btn" id="copy">' + t('card.copy') + '</button>' +
          '<button class="btn" id="print">' + t('card.print') + '</button>' +
          '<a class="btn ghost" href="#/new/' + code + '">' + t('card.edit') + '</a>' +
        '</div>' +
        signupForm(a, r);
    }

    app.innerHTML = html;

    var copy = document.getElementById('copy');
    if (copy) copy.addEventListener('click', function () { copyText(cardUrl(code), copy); });
    var print = document.getElementById('print');
    if (print) print.addEventListener('click', function () {
      // В Android-приложении window.print() не работает — печатаем через свой плагин Printer (MainActivity.java)
      if (NATIVE && window.Capacitor.Plugins.Printer) window.Capacitor.Plugins.Printer.print();
      else window.print();
    });
    var sf = document.getElementById('signup');
    if (sf) sf.addEventListener('submit', function (e) { e.preventDefault(); sendSignup(e.target, a, r, formatName); });
  }

  // Форма для учителя: собирает только класс, число и дату — и открывает WhatsApp работодателя.
  // Проверку заявки делает Rules.checkSignup: класс 8–11, от 3 учеников и не больше,
  // чем принимает работодатель, и подтверждение, что всем уже есть 14 лет.
  function signupForm(a, r) {
    var today = new Date().toISOString().slice(0, 10);
    var disabled = a.demo ? ' disabled' : '';
    var start = Math.min(5, r.group);
    return '<form id="signup" class="box signup no-print" novalidate>' +
      '<h2>' + t('signup.title') + '</h2>' +
      '<div class="row">' +
        field(t('signup.class'), '<select name="cls">' + Rules.SIGNUP_CLASSES.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select>') +
        field(t('signup.count'), '<input name="count" type="number" inputmode="numeric" min="3" max="' + r.group + '" value="' + start + '">',
          t('signup.capacity', { max: r.group })) +
      '</div>' +
      field(t('signup.date'), '<input name="date" type="date" min="' + today + '">') +
      '<label class="check"><input type="checkbox" name="age14"> ' + t('signup.age') + '</label>' +
      '<small>' + t('signup.note') + '</small>' +
      '<div id="signup-errors" role="alert"></div>' +
      (a.demo ? '<p class="demo">' + t('card.demo') + '</p>' : '') +
      '<button class="btn primary" type="submit"' + disabled + '>' + t('signup.send') + '</button>' +
    '</form>';
  }

  function sendSignup(f, a, r, formatName) {
    var phone = Rules.normalizePhone(a.phone);
    if (!phone) return;
    var check = Rules.checkSignup(r, { cls: f.cls.value, count: f.count.value, age14: f.age14.checked });
    var box = document.getElementById('signup-errors');
    box.innerHTML = check.ok ? '' : listBox('bad', t('signup.fix'), check.errors.map(function (e) { return t('b.' + e.code, e.params); }));
    if (!check.ok) return;
    var msg = t('signup.msg', {
      format: formatName, org: a.org, cls: check.cls, count: check.count,
      date: f.date.value || '—'
    });
    openExternal('https://wa.me/' + phone + '?text=' + encodeURIComponent(msg));
  }

  function copyText(text, btn) {
    function done() { btn.textContent = t('card.copied'); }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { window.prompt('', text); });
    } else {
      window.prompt('', text);
    }
  }

  // ---------- Каталог ----------

  var catalogCache = null;

  function viewCatalog() {
    app.innerHTML = '<h1>' + t('catalog.title') + '</h1><p class="muted">' + t('catalog.lead') + '</p><div id="list">…</div>';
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
        return '<a class="item" href="#/p/' + Rules.encodeCard(a) + '">' +
          (a.demo ? '<span class="badge">DEMO</span>' : '') +
          '<strong>' + esc(a.org) + '</strong>' +
          '<span>' + esc(I18N.sphere(a.sphere).name) + ' · ' + t('format.' + r.format) + '</span>' +
          '<span class="muted">' + t('slot.' + a.slot) + ', ' + hh(r.start) + '–' + hh(r.end) + '</span>' +
        '</a>';
      }).join('');
    }).catch(function () {
      var list = document.getElementById('list');
      if (list) list.innerHTML = '<div class="box bad">' + t('catalog.error') + '</div>';
    });
  }

  // ---------- Безопасность ----------

  function viewSafety() {
    app.innerHTML =
      '<h1>' + t('safety.title') + '</h1>' +
      '<p>' + t('safety.p1') + '</p><p>' + t('safety.p2') + '</p><p>' + t('safety.p3') + '</p>' +
      listBox('ok', t('safety.rules'), [
        t('r.hours', Rules.MAX_HOURS), t('r.time'), t('r.group'), t('r.hazard'), t('r.bin')
      ]);
  }

  // ---------- Роутер ----------

  function route() {
    renderHeader();
    var h = location.hash.replace(/^#\/?/, '');
    var parts = h.split('/');
    if (parts[0] === 'new') viewForm(parts[1]);
    else if (parts[0] === 'p' && parts[1]) viewCard(parts[1]);
    else if (parts[0] === 'catalog') viewCatalog();
    else if (parts[0] === 'safety') viewSafety();
    else viewHome();
    window.scrollTo(0, 0);
  }

  document.getElementById('lang').addEventListener('click', function () {
    I18N.setLang(I18N.getLang() === 'ru' ? 'kz' : 'ru');
    route();
  });

  window.addEventListener('hashchange', route);
  route();

  // Офлайн-режим: сохраняем файлы приложения в телефоне (работает только по https или localhost).
  // В Android-приложении файлы и так лежат внутри APK — сервис-воркер там не нужен.
  if (!NATIVE && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* без офлайна тоже работает */ });
  }
})();
