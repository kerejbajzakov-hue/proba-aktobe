/*
 * app.js — экраны приложения.
 *
 * Адрес после # определяет экран (это называется «роутер»):
 *   #/            — главная: выбор предприятия в своём городе
 *   #/c/<id>      — предприятие из общего списка: его смотрят ученики, телефона здесь нет
 *   #/p/<код>     — профиль по ссылке, которую предприятие само отправило в школу: с контактами
 *   #/new         — анкета предприятия (#/new/<id> — изменить, #/new/<id>/5 — сразу с 5-го шага)
 *   #/my/<id>     — профиль глазами владельца: даты, фото, ссылка для школы
 *   #/safety      — безопасность и данные
 *
 * Вся логика решений живёт в rules.js, тексты — в i18n.js, память устройства — в store.js.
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
  // toISOString() не подходит: он даёт дату по Гринвичу, а в Казахстане UTC+5 — до 05:00 там ещё «вчера».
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

  // Номер WhatsApp команды, куда приходят заявки на публикацию: '7XXXXXXXXXX'.
  // Пусто — WhatsApp сам спросит, какому чату отправить.
  var TEAM_WHATSAPP = '';

  function pageUrl(hash) {
    return (NATIVE ? PUBLIC_URL : location.origin + location.pathname) + hash;
  }

  // WhatsApp и Telegram: на сайте — новая вкладка, в приложении — переход по адресу,
  // который Android сам открывает в WhatsApp, Telegram или браузере.
  function openExternal(url) {
    if (NATIVE) location.href = url;
    else window.open(url, '_blank', 'noopener');
  }

  // Выбранный город; пока человек не выбрал — город пилота
  function cityNow() { return Store.getCity() || Rules.CITIES[0]; }

  // ---------- Шапка ----------
  // Слева «назад» (не на главной), по центру заголовок экрана, справа роль (на главной) и язык.

  var CHEVRON = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

  function renderHeader(title) {
    var home = !title;
    document.documentElement.lang = I18N.getLang() === 'kz' ? 'kk' : 'ru';
    document.title = t('app.name') + ' · ' + I18N.city(cityNow());
    var brand = document.getElementById('brand');
    brand.innerHTML = home ? t('app.name') : esc(title);
    document.getElementById('city').innerHTML = home && Store.getRole() !== 'business' ? cityButton() : ''; // город предприятия спрашивает анкета
    brand.className = 'brand' + (home ? ' is-home' : '');
    document.getElementById('back').hidden = home;
    document.getElementById('back').setAttribute('aria-label', t('nav.back'));
    var role = document.getElementById('role');
    role.hidden = !home || !Store.getRole();
    role.innerHTML = role.hidden ? '' : t('role.' + Store.getRole()) + CHEVRON;
    document.getElementById('lang').textContent = t('lang.other');
  }

  // ---------- Предприятие в списке ----------

  // Простые иконки прямо в коде: не нужно ничего скачивать
  function icon(path) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>'; }
  var SHIELD = icon('M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6l8-3Zm-3.5 9 2.5 2.5 4.5-5');

  var PIN = icon('M12 21s-7-5.8-7-11.4a7 7 0 0 1 14 0C19 15.2 12 21 12 21Zm0-8.8a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z');

  // Если владелец не поставил фото, на обложке — значок сферы
  var SPHERE_ICON = {
    med: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5V4Z',
    auto: 'M3 17v-4l2-1 2-5h10l2 5 2 1v4H3Zm2-5h14M6 17v2m12-2v2M7 14.5h.01M17 14.5h.01',
    it: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12',
    food: 'M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9Zm11 1h2a2.5 2.5 0 0 1 0 5h-2M8.5 3v3M12.5 3v3',
    factory: 'M3 20V10l6 4v-4l6 4V5h5v15H3Zm4-3h.01M12 17h.01M16.5 17h.01',
    trade: 'M5 8h14l1 12H4L5 8Zm4 0a3 3 0 0 1 6 0',
    build: 'M3 18h18M5 18v-3a7 7 0 0 1 14 0v3M10 9V6h4v3',
    edu: 'M12 4 2 9l10 5 10-5-10-5Zm-6 7.2V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.8',
    agro: 'M12 20v-9m0 0c0-4-3-6-7-6 0 4 3 6 7 6Zm0 3c0-3 3-5 7-5 0 3-3 5-7 5Z',
    finance: 'M5 20V10M12 20V4M19 20v-7',
    other: 'M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8L12 4Z'
  };
  function cover(a, photo) {
    return '<span class="cover s-' + a.sphere + '">' + (photo ? '<img src="' + esc(photo) + '" alt="" loading="lazy" decoding="async">' : icon(SPHERE_ICON[a.sphere])) + '</span>';
  }

  function sphereName(a) { return esc(a.sphereOther || I18N.sphere(a.sphere).name); }

  // Когда можно прийти: ближайшая свободная дата
  function whenText(a) {
    var open = Rules.openDates(a, localToday());
    if (open.length) return dayLabel(open[0]);
    return a.dates || a.slot !== 'holidays' ? t('home.noDates') : t('slot.holidays');
  }

  // Строка списка: обложка, название с описанием и три факта, по которым выбирают
  function placeCard(a, href, photo, tag) {
    var r = Rules.evaluate(a);
    function fact(label, value) { return '<span><small>' + label + '</small><b>' + value + '</b></span>'; }
    return '<a class="place" href="' + href + '">' +
      '<span class="place-top">' + cover(a, photo) +
        '<span class="place-title"><small>' + sphereName(a) + '</small><strong>' + esc(a.org) + '</strong></span>' +
        (tag ? '<em class="tag">' + tag + '</em>' : '') +
      '</span>' +
      '<span class="place-text">' +
        '<b>' + t('format.' + r.format) + '</b>' +
        (a.about ? '<span class="place-about">' + esc(a.about) + '</span>' : '') +
        '<span class="place-more">' + t('home.more') + CHEVRON + '</span>' +
      '</span>' +
      '<span class="place-facts">' +
        fact(t('home.lblNearest'), whenText(a)) +
        fact(t('card.lblGroup'), t('card.upTo', { size: r.group })) +
        (a.salary ? fact(t('home.lblSalary'), money(a.salary)) : '') +
      '</span></a>';
  }

  function money(n) { return n.toLocaleString('ru-RU') + ' ₸'; }

  // ---------- Главная: выбор предприятия ----------

  var placesCache = null; // общий список загружаем один раз
  var filter = '';      // выбранная сфера; '' — все
  var homeScroll = 0;   // где человек остановился на главной: после «назад» возвращаем его туда же

  function getJson(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error(res.status);
      return res.json();
    });
  }

  // Общий список: сначала проверенные предприятия (их добавляет команда, см. tools/publish.js), потом демо
  function loadPlaces() {
    var raw = placesCache ? Promise.resolve(placesCache)
      : Promise.all([getJson('data/businesses.json'), getJson('data/probas.json')]).then(function (x) {
        placesCache = x[0].concat(x[1]);
        return placesCache;
      });
    return raw.then(function (items) {
      return items.map(function (item) {
        var a = Rules.sanitize(item);
        if (I18N.getLang() === 'kz' && item.aboutKz) a.about = item.aboutKz;
        return {
          id: item.id, a: a, href: '#/c/' + item.id,
          // Фото предприятий кладёт tools/publish.js, картинки для демо лежат в img/
          photo: /^(data\/photos\/\d+\.jpg|img\/demo-[a-z]+\.webp)$/.test(item.photo) ? item.photo : '',
          tag: t(a.demo ? 'home.demoTag' : 'home.checkedTag')
        };
      });
    });
  }

  // Три шага «Как это работает»: у каждой роли свои (тексты how.<роль>.1 … 3)
  function howSteps(role) {
    return '<section class="wrap"><h2 class="home-title">' + t('how.title') + '</h2><ol class="how">' +
      [1, 2, 3].map(function (n) {
        return '<li><i>0' + n + '</i><strong>' + t('how.' + role + '.' + n) + '</strong><p>' + t('how.' + role + '.' + n + 't') + '</p></li>';
      }).join('') + '</ol></section>';
  }

  // Конец главной и пустая шторка для выбора города или роли
  function homeEnd() {
    return '<div class="wrap"><a class="note-link" href="#/safety">' + SHIELD + '<span>' + t('home.noreg') + '</span>' + CHEVRON + '</a></div>' +
      '<dialog id="sheet" class="sheet from-top" aria-labelledby="sheet-title"></dialog>';
  }

  // Главная предпринимателя: добавить предприятие и список своих
  function viewBusinessHome() {
    renderHeader();
    var mine = Store.list();
    app.innerHTML =
      '<section class="splash is-short sky-' + Art.daytime(new Date().getHours()) + '">' + Art.scene() +
        '<div class="wrap"><h1>' + t('biz.title') + '</h1><p class="lead">' + t('biz.text') + '</p>' +
          '<a class="btn primary" href="#/new">' + t('biz.go') + '</a></div></section>' +
      (mine.length ? '<section class="wrap"><h2 class="home-title">' + t('my.title') + '</h2><div class="places">' +
        mine.map(function (b) {
          return placeCard(b.answers, '#/my/' + b.id, b.photo, I18N.city(b.answers.city));
        }).join('') + '</div><p class="muted">' + t('my.note') + '</p></section>' : '') +
      howSteps('business') +
      '<section class="band"><img src="img/craft.webp" alt="" loading="lazy" decoding="async"><div class="wrap">' +
        Art.shanyrak() + '<h2 class="home-title">' + t('biz.call') + '</h2><p>' + t('biz.callText') + '</p>' +
      '</div></section>' + homeEnd();
    window.scrollTo(0, homeScroll);
  }

  // Главная учителя и школьника: город, шар с профессиями и список предприятий
  function viewHome(role) {
    renderHeader();
    app.innerHTML =
      '<section class="splash sky-' + Art.daytime(new Date().getHours()) + '">' + Art.scene() +
        '<div class="wrap">' +
          '<p class="overline">' + cityButton() + '<span>' + t('home.over') + '</span></p>' +
          '<h1>' + t('home.hero.' + role) + '</h1>' +
          '<div class="orbit" id="orbit" role="group" aria-label="' + t('home.pick') + '">' +
            '<div class="orb">' + Art.ball() + '<span id="orb-icon"></span></div>' +
            '<div id="spots"></div>' +
          '</div>' +
          '<div id="try" class="try"></div>' +
          '<button class="btn primary" type="button" id="go">' + t('home.go') + '</button>' +
        '</div></section>' +
      '<section class="wrap" id="choose">' +
        '<h2 class="home-title">' + t('home.title') + '</h2>' +
        '<p class="city-line">' + cityButton(t('city.change')) + '</p>' +
        '<div id="filters" class="chips scroll"></div>' +
        '<div id="list" class="places"></div>' +
        '<p class="muted">' + t('home.demoNote') + '</p>' +
      '</section>' +
      howSteps(role) + homeEnd();
    startOrbit(Object.keys(TRY).slice(0, 5));
    document.getElementById('go').addEventListener('click', function () {
      // Профессию выбрали на шаре — сразу включаем этот фильтр в списке
      var chip = tryPicked && document.querySelector('#filters [data-sphere="' + trySet[tryNow] + '"]');
      if (chip) chip.click();
      document.querySelector('#choose h2').scrollIntoView({ behavior: 'smooth' });
    });

    // Сначала предприятия с этого же устройства (открываем так, как их видит школа), потом общий список
    var city = cityNow();
    var mine = Store.list().filter(function (b) { return b.answers.city === city; }).map(function (b) {
      return { a: b.answers, href: '#/p/' + publicCode(b.answers), photo: b.photo, tag: t('home.mine') };
    });
    drawPlaces(mine, '');
    loadPlaces().then(function (items) {
      // Своё предприятие, которое уже опубликовано, второй раз не показываем
      var all = mine.concat(items.filter(function (i) {
        return i.a.city === city && (i.a.demo || !mine.some(function (m) { return m.a.bin === i.a.bin; }));
      }));
      if (!document.getElementById('orbit')) return; // пока список загружался, человек ушёл с главной
      startOrbit(spheresOf(all));
      // Выбранной сферы больше нет (своё предприятие удалили) — показываем все
      if (!all.some(function (i) { return i.a.sphere === filter; })) filter = '';
      drawPlaces(all, all.length ? '' : '<p class="panel">' + t('city.empty') + '</p>');
      // Вернулись на главную с выбранной сферой — прокручиваем фильтр к ней
      var on = document.querySelector('#filters [aria-pressed="true"]');
      if (on) on.parentNode.scrollLeft = on.offsetLeft - 16;
      window.scrollTo(0, homeScroll);
      paintHeader();
    }, function () { drawPlaces(mine, '<div class="box bad">' + t('catalog.error') + '</div>'); });
  }

  // ---------- Шар на первом экране ----------
  // На орбите до пяти профессий — из тех сфер, которые есть в выбранном городе. Выбранная приезжает вниз, шар меняет цвет и значок,
  // а под ним написано, что можно попробовать. Тексты те же, что в программе (i18n.js).
  // role — какую из трёх профессий сферы показать, color — цвет шара.
  var TRY = {
    food: { role: 1, color: '#ffa04d' },
    auto: { role: 0, color: '#4fc3ff' },
    it: { role: 0, color: '#a98bff' },
    med: { role: 0, color: '#ff7d9c' },
    factory: { role: 2, color: '#4be3b5' },
    agro: { role: 0, color: '#9be070' },
    build: { role: 2, color: '#ffc95e' },
    trade: { role: 0, color: '#5fdbe8' },
    edu: { role: 2, color: '#8ab8ff' },
    finance: { role: 0, color: '#72e3c4' },
    other: { role: 0, color: '#c9d6ea' }
  };
  var trySet = [];       // сферы, которые сейчас стоят на орбите
  var tryNow = 0;        // какая профессия сейчас внизу
  var tryPicked = false; // человек выбрал сам — больше не крутим автоматически
  var tryTimer = null;

  // Разные сферы предприятий города, не больше пяти — столько помещается на орбите
  function spheresOf(items) {
    return Object.keys(TRY).filter(function (s) {
      return items.some(function (i) { return i.a.sphere === s; });
    }).slice(0, 5);
  }

  function startOrbit(spheres) {
    var box = document.getElementById('orbit');
    // В городе пока пусто или набор не изменился — оставляем то, что уже крутится
    if (!spheres.length || (box.getAttribute('data-set') === spheres.join())) return;
    box.setAttribute('data-set', spheres.join());
    trySet = spheres;
    var total = spheres.length;
    var angle = 360 / total; // расстояние между соседними значками
    var turn = 0; // на сколько градусов уже повёрнута орбита
    tryPicked = false;
    tryNow = tryNow % total;
    document.getElementById('spots').innerHTML = spheres.map(function (s, i) {
      return '<button type="button" class="spot" data-spot="' + i + '" aria-label="' + esc(I18N.sphere(s).roles[TRY[s].role]) + '">' + icon(SPHERE_ICON[s]) + '</button>';
    }).join('');

    function show(n) {
      // Крутим в ту сторону, куда ближе
      var steps = (n - tryNow + total) % total;
      turn -= (steps > total / 2 ? steps - total : steps) * angle;
      tryNow = n;
      var x = TRY[trySet[n]], sp = I18N.sphere(trySet[n]);
      document.querySelector('.splash').style.setProperty('--orb', x.color);
      [].forEach.call(box.querySelectorAll('.spot'), function (b, i) {
        b.style.setProperty('--a', (180 + i * angle + turn) + 'deg');
        b.setAttribute('aria-pressed', i === n);
      });
      document.getElementById('orb-icon').innerHTML = icon(SPHERE_ICON[trySet[n]]);
      document.getElementById('try').innerHTML = '<strong>' + esc(sp.roles[x.role]) + '</strong><p>' + t('home.try', { action: esc(sp.safeAction) }) + '</p>';
      document.getElementById('go').textContent = tryPicked ? t('home.goSphere', { name: sp.name }) : t('home.go');
    }

    function next() {
      if (tryPicked || !document.contains(box)) return; // ушли с главной или выбрали сами
      if (!document.hidden && window.scrollY < 300) show((tryNow + 1) % total);
      tryTimer = setTimeout(next, 4200);
    }

    turn = -tryNow * angle;
    show(tryNow);
    clearTimeout(tryTimer);
    // Кто просил систему «уменьшить движение» — крутит только сам
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) tryTimer = setTimeout(next, 4200);
    // onclick, а не addEventListener: орбиту могут запустить второй раз, и обработчик должен остаться один
    box.onclick = function (e) {
      var b = e.target.closest('.spot');
      if (!b) return;
      tryPicked = true;
      show(+b.getAttribute('data-spot'));
    };
  }

  function drawPlaces(items, after) {
    var list = document.getElementById('list');
    if (!list) return; // пользователь уже ушёл с экрана
    var spheres = Rules.SPHERES.filter(function (s) { return items.some(function (i) { return i.a.sphere === s; }); });
    list.innerHTML = items.filter(function (i) { return !filter || i.a.sphere === filter; }).map(function (i) {
      return placeCard(i.a, i.href, i.photo, i.tag);
    }).join('') + after;

    var box = document.getElementById('filters');
    box.innerHTML = spheres.length < 2 ? '' : [''].concat(spheres).map(function (s) {
      return '<button type="button" class="chip" data-sphere="' + s + '" aria-pressed="' + (s === filter) + '">' +
        (s ? esc(I18N.sphere(s).name) : t('home.all')) + '</button>';
    }).join('');
    [].forEach.call(box.querySelectorAll('[data-sphere]'), function (b) {
      b.addEventListener('click', function () {
        filter = b.getAttribute('data-sphere');
        var left = box.scrollLeft;
        drawPlaces(items, after);
        box.scrollLeft = left;
      });
    });
  }

  // Первый запуск: выбор языка, после него — роли (viewRole) и города (viewCity). Текст сразу на двух языках — человек ещё не выбрал.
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

  // ---------- Выбор роли (тестовая версия) ----------
  // Роль решает, что человек видит: предприниматель — анкету и свои предприятия,
  // учитель — список и запись класса, школьник — только просмотр.
  // Это не защита: роль никто не проверяет. В рабочей версии предприятие подтвердит звонок, а учителя — код школы.

  var ROLE_ICON = {
    business: 'M4 8h16v12H4V8Zm5 0V5h6v3M4 13h16M12 12v2',
    teacher: 'M4 5h16v10H4V5Zm8 10v5m-4 0h8M8 9h8M8 12h5',
    student: SPHERE_ICON.edu
  };

  function roleGrid() {
    var now = Store.getRole();
    return '<div class="role-grid">' + Rules.ROLES.map(function (r) {
      return '<button class="role-card" type="button" data-role="' + r + '"' + (r === now ? ' aria-current="true"' : '') + '>' +
        '<i>' + icon(ROLE_ICON[r]) + '</i><span><strong>' + t('role.i.' + r) + '</strong><small>' + t('role.text.' + r) + '</small></span></button>';
    }).join('') + '</div><p class="muted">' + t('role.note') + '</p>';
  }

  function bindRoles(box, onPick) {
    [].forEach.call(box.querySelectorAll('[data-role]'), function (b) {
      b.addEventListener('click', function () { Store.setRole(b.getAttribute('data-role')); onPick(); });
    });
  }

  function viewRole() {
    app.innerHTML = '<section class="intro"><h1>' + t('role.title') + '</h1>' + roleGrid() + '</section>';
    bindRoles(app, route);
  }

  // Шторка сверху: и для городов, и для ролей. bind — bindCities или bindRoles, done — что сделать после выбора
  function openTop(title, content, bind, done) {
    var d = document.getElementById('sheet');
    d.innerHTML = '<div class="sheet-head"><h2 id="sheet-title">' + title + '</h2>' + closeButton() + '</div>' +
      '<div class="sheet-body">' + content + '</div>';
    bind(d, function () {
      afterSheet = done; // сначала шторка закроется, потом рисуем главную заново
      dismissSheet();
    });
    openSheet();
    var now = d.querySelector('[aria-current]');
    if (now) now.focus({ preventScroll: true });
  }

  function openRoles() {
    openTop(t('role.title'), roleGrid(), bindRoles, function () { window.scrollTo(0, 0); route(); });
  }

  // ---------- Выбор города ----------

  // Кнопка с названием города: в шапке, на первом экране и над списком. Открывает список городов сверху
  function cityButton(label) {
    return '<button class="city-link" type="button" data-cities aria-haspopup="dialog">' + PIN + '<b>' + I18N.city(cityNow()) + '</b>' + (label ? '<span>' + label + '</span>' : '') + CHEVRON + '</button>';
  }

  // Карточки городов: название, короткий факт и какие сферы там можно попробовать
  function cityGrid() {
    var now = Store.getCity();
    return '<div class="city-grid">' + Rules.CITIES.map(function (c, i) {
      return '<button class="city-card" type="button" data-city="' + c + '"' + (c === now ? ' aria-current="true"' : '') + '>' +
        '<strong>' + I18N.city(c) + (i ? '' : ' <em>' + t('city.first') + '</em>') + '</strong>' +
        '<span>' + t('city.about.' + c) + '</span><small></small></button>';
    }).join('') + '</div><p class="muted">' + t('city.note') + '</p>';
  }

  // box — где лежат карточки, onPick — что сделать после выбора
  function bindCities(box, onPick) {
    var cards = [].slice.call(box.querySelectorAll('[data-city]'));
    cards.forEach(function (b) {
      b.addEventListener('click', function () {
        Store.setCity(b.getAttribute('data-city'));
        filter = '';
        tryNow = 0;
        onPick();
      });
    });
    // Что есть в каждом городе — дописываем, когда загрузится список
    loadPlaces().then(function (items) {
      cards.forEach(function (b) {
        var here = items.filter(function (i) { return i.a.city === b.getAttribute('data-city'); });
        var demo = here.filter(function (i) { return i.a.demo; }).length;
        var text = here.length > demo ? [t('city.checked', { n: here.length - demo })] : [];
        if (demo) text.push(t('city.count', { n: demo }));
        b.querySelector('small').innerHTML = spheresOf(here).map(function (s) {
          return '<i class="s-' + s + '" title="' + I18N.sphere(s).name + '">' + icon(SPHERE_ICON[s]) + '</i>';
        }).join('') + text.join(' · ');
      });
    }, function () { /* без этого тоже можно выбрать */ });
  }

  // Самый первый запуск: сразу после выбора роли, без шапки
  function viewCity() {
    app.innerHTML = '<section class="intro"><h1>' + t('city.title') + '</h1>' + cityGrid() + '</section>';
    bindCities(app, route);
  }

  // Список городов на главной — та же шторка, что и запись класса, только выезжает сверху
  function openCities() {
    // Остаёмся на том же месте страницы
    openTop(t('city.title'), cityGrid(), bindCities, function () { langSwitch = true; route(); });
  }

  // ---------- Анкета работодателя ----------

  function checkboxes(name, values, label, selected) {
    return values.map(function (v) {
      var on = selected.indexOf(v) !== -1 ? ' checked' : '';
      return '<label class="check"><input type="checkbox" name="' + name + '" value="' + v + '"' + on + '> ' + label(v) + '</label>';
    }).join('');
  }

  // Вопросы второго шага зависят от сферы: список берём из Rules.questionsFor
  function sphereQuestions(a) {
    var q = Rules.questionsFor(a.sphere);
    return '<fieldset data-field="show"><legend>' + t('form.show') + '</legend>' +
        checkboxes('show', q.show, function (v) { return I18N.showLabel(a.sphere, v); }, a.show) +
        otherCheck('showOther', a.showOther) + '</fieldset>' +
      '<fieldset data-field="hazards"><legend>' + t('form.hazards') + '</legend>' +
        checkboxes('hazards', q.hazards, function (v) { return t('hz.' + v); }, a.hazards) +
        otherCheck('hazardOther', a.hazardOther) +
        '<small>' + t('form.hazardsHint') + '</small></fieldset>';
  }

  // Даты кнопками: ближайшие подходящие дни и те, что уже выбраны
  function dateChips(slot, selected) {
    var today = localToday();
    var all = Rules.upcomingDates(slot, today, slot === 'saturday' ? 6 : 10);
    selected.forEach(function (d) { if (d > today && all.indexOf(d) === -1) all.push(d); });
    return all.sort().map(function (d) {
      return '<label class="chip"><input type="checkbox" name="dates" value="' + d + '"' + (selected.indexOf(d) !== -1 ? ' checked' : '') + '>' +
        '<span>' + dayLabel(d) + '</span></label>';
    }).join('');
  }

  // Фото с телефона весит несколько мегабайт. Уменьшаем его до 960 точек по длинной стороне:
  // так оно помещается в память браузера. Заодно пропадают скрытые данные снимка (место съёмки).
  function shrinkPhoto(file, done) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var k = Math.min(1, 960 / Math.max(img.width, img.height));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; // у PNG бывает прозрачный фон
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      done(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = function () { URL.revokeObjectURL(url); done(''); };
    img.src = url;
  }

  // Пункт «Другое»: галочка и поле, куда работодатель пишет свой вариант (поле видно, только когда галочка стоит)
  function otherCheck(name, value) {
    return '<label class="check"><input type="checkbox" data-other="' + name + '"' + (value ? ' checked' : '') + '> ' + t('form.other') + '</label>' +
      '<div class="other-input" data-field="' + name + '"' + (value ? '' : ' hidden') + '>' +
        '<input name="' + name + '" maxlength="80" placeholder="' + t('form.otherPh') + '" value="' + esc(value) + '"></div>';
  }

  // Анкета разбита на 6 шагов: на телефоне так легче, чем один длинный список.
  // Ошибки показываем прямо под полем, к которому они относятся.
  var STEP_FIELDS = { 1: ['org', 'city', 'bin', 'phone'], 2: ['sphere', 'show', 'hazards'], 3: ['slot', 'dates', 'start', 'hours', 'group'], 4: ['mentor', 'salary'], 5: ['program'], 6: ['about', 'photo'] };
  var BLOCKER_FIELD = { noOrg: 'org', binInvalid: 'bin', phoneInvalid: 'phone', nothingToShow: 'show', noMentor: 'mentor', programLong: 'program' };
  var STEPS = 6;
  var savedId = null; // предприятие, которое только что сохранили: на его профиле объясняем, что поправили правила

  function viewForm(id, firstStep) {
    var old = id ? Store.get(id) : null; // изменяем своё предприятие — подставляем старые ответы
    if (id && !old) { viewNotFound(); return; }
    renderHeader(t(old ? 'form.editTitle' : 'form.title'));
    var a = old ? old.answers : loadDraft() || Rules.sanitize({ show: ['process'], mentor: true, city: cityNow() });
    var photo = old ? old.photo : '';
    var program = a.program; // null — программу составляем сами, список — предприятие её изменило

    function options(values, current, label) {
      return values.map(function (v) {
        return '<option value="' + v + '"' + (String(current) === String(v) ? ' selected' : '') + '>' + label(v) + '</option>';
      }).join('');
    }
    var sphereOptions = options(Rules.SPHERES, a.sphere, function (s) { return esc(I18N.sphere(s).name); });
    var cityOptions = options(Rules.CITIES, a.city, I18N.city);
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
          field(t('form.city'), '<select name="city">' + cityOptions + '</select>', '', 'city') +
          field(t('form.bin'), '<input name="bin" inputmode="numeric" maxlength="12" value="' + esc(a.bin) + '">', t('form.binHint'), 'bin') +
          field(t('form.phone'), '<input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="+7 7__ ___ __ __" value="' + esc(a.phone) + '">', '', 'phone') +
          (old ? '' : '<div class="try-test"><span>' + t('form.test') + '</span><button class="btn small" type="button" id="fill-test">' + t('form.testFill') + '</button></div>')) +
        step(2,
          field(t('form.sphere'), '<select name="sphere">' + sphereOptions + '</select>', '', 'sphere') +
          '<div class="field other-input" data-field="sphereOther"' + (a.sphere === 'other' ? '' : ' hidden') + '>' +
            '<input name="sphereOther" maxlength="60" placeholder="' + t('form.sphereOtherPh') + '" value="' + esc(a.sphereOther) + '"></div>' +
          '<div id="questions">' + sphereQuestions(a) + '</div>') +
        step(3,
          field(t('form.slot'), '<select name="slot">' + slotOptions + '</select>', '', 'slot') +
          '<div class="field" data-field="dates"><span>' + t('form.dates') + '</span>' +
            '<small class="above">' + t('form.datesHint') + '</small>' +
            '<div id="date-chips" class="chips">' + dateChips(a.slot, openOf(a)) + '</div>' +
            '<div class="add-date"><label><small>' + t('form.dateOther') + '</small><input id="new-date" type="date" min="' + localToday() + '"></label>' +
            '<button class="btn small" type="button" id="add-date">' + t('form.dateAdd') + '</button></div></div>' +
          '<div class="row">' +
            field(t('form.start'), '<select name="start">' + startOptions + '</select>', '', 'start') +
            field(t('form.hours'), '<select name="hours">' + hourOptions + '</select>', '', 'hours') +
          '</div>' +
          field(t('form.group'), stepper('group', a.group, 1, 40), '', 'group')) +
        step(4,
          '<div data-field="mentor"><label class="check strong"><input type="checkbox" name="mentor"' + (a.mentor ? ' checked' : '') + '> ' + t('form.mentor') + '</label></div>' +
          field(t('form.salary'), '<input name="salary" type="number" inputmode="numeric" min="0" step="10000" placeholder="' + t('form.salaryPh') + '" value="' + (a.salary || '') + '">', t('form.salaryHint'), 'salary')) +
        step(5,
          '<p class="muted">' + t('prog.hint') + '</p><p class="panel" id="prog-safe">' + t('prog.safe') + '</p>' +
          '<div data-field="program"><ol id="program" class="prog"></ol><p id="prog-sum" class="prog-sum" aria-live="polite"></p></div>' +
          '<button class="btn" type="button" id="prog-add">' + t('prog.add') + '</button>' +
          '<button class="btn" type="button" id="prog-reset">' + t('prog.reset') + '</button>') +
        step(6,
          field(t('form.about'), '<textarea name="about" rows="4" maxlength="' + Rules.MAX_ABOUT + '" placeholder="' + t('form.aboutPh') + '">' + esc(a.about) + '</textarea>', t('form.aboutHint', { max: Rules.MAX_ABOUT }), 'about') +
          '<div class="field" data-field="photo"><span>' + t('form.photo') + '</span><div id="photo-box"></div>' +
            '<small>' + t('form.photoHint') + '</small></div>') +
      '</form>';
    dock.innerHTML =
      '<div class="bottombar">' +
        '<button class="btn" type="button" id="prev">' + t('nav.back') + '</button>' +
        '<button class="btn primary" type="submit" form="f" id="next"></button>' +
      '</div>';
    document.body.classList.add('has-bar');

    var f = document.getElementById('f');
    var current = 1;

    // Все ответы: поля анкеты и программа (её пункты лежат в переменной program, а не в полях формы)
    function read() {
      var x = readForm(f);
      x.program = program;
      return x;
    }

    // Ответы анкеты. Убранные даты («уже записались») показываем не здесь, а в профиле, поэтому сохраняем их как есть
    function answers() {
      var x = read();
      x.busy = a.busy;
      x.dates = x.dates.concat(a.busy);
      return x;
    }

    function drawPhoto() {
      var box = document.getElementById('photo-box');
      box.innerHTML = (photo ? '<img class="photo-preview" src="' + esc(photo) + '" alt="">' : '') +
        '<label class="btn file"><input id="photo-file" type="file" accept="image/*">' + t(photo ? 'form.photoChange' : 'form.photoAdd') + '</label>' +
        (photo ? '<button class="btn" type="button" id="photo-remove">' + t('form.photoRemove') + '</button>' : '');
      document.getElementById('photo-file').addEventListener('change', function (e) {
        if (!e.target.files[0]) return;
        shrinkPhoto(e.target.files[0], function (data) {
          if (!document.body.contains(box)) return; // пока фото открывалось, человек ушёл с анкеты
          if (!data) { showErrors([{ code: 'photoBad', field: 'photo' }]); return; }
          clearErrors();
          photo = data;
          drawPhoto();
        });
      });
      var remove = document.getElementById('photo-remove');
      if (remove) remove.addEventListener('click', function () { photo = ''; clearErrors(); drawPhoto(); });
    }
    drawPhoto();

    // ---------- Программа пробы ----------
    // Пока предприятие ничего не меняло (program === null), показываем то, что составили правила.
    // Первое же изменение копирует эти пункты в program, и дальше правится уже копия.
    var progBox = document.getElementById('program');

    function progSteps() { return program || Rules.evaluate(read()).program; }
    function ownSteps() {
      if (!program) program = progSteps().map(function (s) { return { key: s.key, minutes: s.minutes }; });
      return program;
    }

    function drawProgram() {
      var sp = I18N.sphere(f.sphere.value);
      var steps = progSteps();
      var risky = Rules.evaluate(read()).highHazard;
      function text(s) { return esc(stepText({ key: Rules.safeKey(s.key, risky), text: s.text }, sp)); }
      progBox.innerHTML = steps.map(function (s, i) {
        var intro = s.key === 'intro'; // инструктаж по безопасности нельзя убрать, подвинуть или переписать
        return '<li data-i="' + i + '"><div class="prog-top"><time></time>' +
            (intro ? '' :
              (i > 1 ? '<button type="button" class="icon-btn" data-up aria-label="' + t('prog.up') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button>' : '') +
              (steps.length > 2 ? '<button type="button" class="icon-btn" data-del aria-label="' + t('prog.del') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' : '')) +
            '<label class="prog-min"><input type="number" inputmode="numeric" min="5" max="240" step="5" value="' + s.minutes + '" aria-label="' + t('prog.min') + '"> ' + t('prog.min') + '</label></div>' +
          (intro ? '<p>' + text(s) + '</p>'
            : '<textarea rows="2" maxlength="' + Rules.MAX_STEP_TEXT + '" placeholder="' + t('prog.ph') + '" aria-label="' + t('prog.ph') + '">' + text(s) + '</textarea>') + '</li>';
      }).join('');
      document.getElementById('prog-safe').hidden = !risky;
      document.getElementById('prog-add').hidden = steps.length >= Rules.MAX_STEPS;
      paintTimes();
    }

    // Время каждого пункта и сколько минут занято: пересчитываем, не перерисовывая поля
    function paintTimes() {
      var steps = progSteps();
      var r = Rules.evaluate(read());
      var max = r.hours * 60, n = Rules.programMinutes(steps), at = r.start * 60;
      [].forEach.call(progBox.querySelectorAll('time'), function (el, i) {
        el.textContent = Rules.formatTime(at);
        at += steps[i].minutes;
      });
      var sum = document.getElementById('prog-sum');
      sum.textContent = t(n > max ? 'prog.over' : n === max ? 'prog.full' : 'prog.left', { n: n, max: max, over: n - max });
      sum.classList.toggle('is-over', n > max);
      document.getElementById('prog-reset').hidden = !program;
    }

    progBox.addEventListener('input', function (e) {
      var s = ownSteps()[+e.target.closest('li').getAttribute('data-i')];
      if (e.target.tagName === 'TEXTAREA') { delete s.key; s.text = e.target.value; }
      else s.minutes = Math.max(5, Math.min(240, parseInt(e.target.value, 10) || 5));
      paintTimes();
    });
    // Закончили вводить минуты — показываем то, что записали (не меньше 5)
    progBox.addEventListener('change', function (e) {
      if (e.target.type === 'number') e.target.value = ownSteps()[+e.target.closest('li').getAttribute('data-i')].minutes;
    });
    progBox.addEventListener('click', function (e) {
      var b = e.target.closest('[data-up], [data-del]');
      if (!b) return;
      var i = +b.closest('li').getAttribute('data-i');
      var steps = ownSteps();
      if (b.hasAttribute('data-del')) steps.splice(i, 1);
      else steps.splice(i - 1, 0, steps.splice(i, 1)[0]);
      clearErrors();
      drawProgram();
      keepDraft();
    });
    document.getElementById('prog-add').addEventListener('click', function () {
      ownSteps().push({ text: '', minutes: 10 });
      clearErrors();
      drawProgram();
      progBox.lastChild.querySelector('textarea').focus();
    });
    document.getElementById('prog-reset').addEventListener('click', function () {
      program = null;
      clearErrors();
      drawProgram();
      keepDraft();
    });

    // Пустой пункт молча не выбрасываем, а просим дописать
    function emptySteps() {
      return current === 5 && program && program.some(function (s) { return !s.key && !s.text.trim(); }) ? [{ code: 'programEmpty', field: 'program' }] : [];
    }

    // Тестовые данные кладём в черновик и открываем анкету заново
    var fill = document.getElementById('fill-test');
    if (fill) fill.addEventListener('click', function () {
      saveDraft(Rules.encodeCard(Rules.testBusiness(localToday(), f.city.value)));
      viewForm();
    });

    document.getElementById('add-date').addEventListener('click', function () {
      var d = document.getElementById('new-date').value;
      var slot = f.slot.value;
      // sanitize сам отбросит дату, которая не подходит под выбранные дни
      if (!d || d <= localToday() || !Rules.sanitize({ slot: slot, dates: [d] }).dates.length) {
        showErrors([{ code: 'dateWrong', field: 'dates' }]);
        return;
      }
      clearErrors();
      document.getElementById('date-chips').innerHTML = dateChips(slot, readForm(f).dates.concat(d));
      document.getElementById('new-date').value = '';
      keepDraft();
    });

    function show(n) {
      var dir = n > current ? 'fwd' : n < current ? 'back' : null;
      if (n === 5) drawProgram(); // программа зависит от ответов на прошлых шагах
      current = n;
      [].forEach.call(f.querySelectorAll('.step'), function (el) {
        el.hidden = +el.getAttribute('data-step') !== n;
        if (!el.hidden && dir) animate(el, dir);
      });
      document.getElementById('progress-bar').style.width = (n / STEPS * 100) + '%';
      document.getElementById('prev').hidden = n === 1;
      document.getElementById('next').textContent = n === STEPS ? t(old ? 'form.save' : 'form.submit') : t('form.next');
      window.scrollTo(0, 0);
    }

    // Ошибки по полям: берём «блокеры» из rules.js и оставляем те, что относятся к полям этого шага
    function errorsFor(fields) {
      return Rules.evaluate(read()).blockers.filter(function (b) {
        return fields.indexOf(BLOCKER_FIELD[b.code]) !== -1;
      });
    }

    // Один БИН — одно предприятие (тестовый БИН можно использовать сколько угодно)
    function usedBin() {
      var x = Rules.sanitize(readForm(f));
      var used = current === 1 && x.bin && !Rules.isTest(x) && Store.list().some(function (b) { return b.id !== id && b.answers.bin === x.bin; });
      return used ? [{ code: 'binUsed', field: 'bin' }] : [];
    }

    // Даты: нужна хотя бы одна
    function noDates() {
      return current === 3 && !answers().dates.length ? [{ code: 'noDates', field: 'dates' }] : [];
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
      var first = f.querySelector('.has-error input, .has-error select, .has-error textarea');
      if (first) first.focus();
    }

    // «Другое»: показываем поле для своего варианта, когда его выбрали
    f.addEventListener('change', function (e) {
      var box = null;
      if (e.target.name === 'sphere') {
        box = f.querySelector('[data-field="sphereOther"]');
        box.hidden = e.target.value !== 'other';
        // Другая сфера — другие вопросы. Отмеченное раньше сохраняем, если такой вопрос есть и здесь
        document.getElementById('questions').innerHTML = sphereQuestions(Rules.sanitize(readForm(f)));
      }
      if (e.target.name === 'slot') {
        var x = Rules.sanitize(readForm(f)); // даты, которые не подходят под новые дни, sanitize уберёт
        document.getElementById('date-chips').innerHTML = dateChips(x.slot, x.dates);
      }
      var other = e.target.getAttribute && e.target.getAttribute('data-other');
      if (other) { box = f.querySelector('.other-input[data-field="' + other + '"]'); box.hidden = !e.target.checked; }
      if (box && !box.hidden) box.querySelector('input').focus();
    });

    // Черновик: если телефон выгрузит страницу (ушли в WhatsApp посмотреть БИН), ответы не пропадут
    function keepDraft() { if (!old) saveDraft(Rules.encodeCard(read())); }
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
      var errs = errorsFor(STEP_FIELDS[current]).concat(usedBin(), noDates(), emptyOthers(), emptySteps());
      if (errs.length) { showErrors(errs); return; }
      if (current < STEPS) { show(current + 1); return; }
      var result = Rules.evaluate(answers());
      if (result.status === 'blocked') {
        // На всякий случай: ошибка на прошлом шаге — возвращаемся к нему
        var bad = result.blockers[0];
        for (var n = 1; n <= STEPS; n++) {
          if (STEP_FIELDS[n].indexOf(BLOCKER_FIELD[bad.code]) !== -1) { show(n); showErrors(errorsFor(STEP_FIELDS[n])); return; }
        }
        return;
      }
      savedId = Store.save(id, result.answers, photo);
      if (!savedId) { showErrors([{ code: 'saveFailed', field: 'photo' }]); return; }
      if (!old) saveDraft('');
      Store.setCity(result.answers.city); // чтобы на главной сразу был город этого предприятия
      // replace, а не новый адрес: кнопка «назад» с профиля не должна возвращать в анкету
      location.replace('#/my/' + savedId);
    });

    show(Math.max(1, Math.min(STEPS, parseInt(firstStep, 10) || 1)));
  }

  // Текст пункта программы: свой или готовый (с примером из сферы)
  function stepText(s, sp) { return s.key ? t('p.' + s.key, { safeAction: sp.safeAction, task: sp.task }) : s.text; }

  function openOf(a) { return a.dates ? Rules.openDates(a, localToday()) : []; }

  // Черновик анкеты хранится только в sessionStorage — он стирается, когда вкладку закрывают
  var DRAFT = 'synau-draft';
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
      city: f.city.value,
      bin: f.bin.value.replace(/\D/g, ''),
      phone: f.phone.value,
      sphere: f.sphere.value,
      show: all('show'),
      hazards: all('hazards'),
      slot: f.slot.value,
      dates: all('dates'),
      about: f.about.value,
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

  // ---------- Профиль предприятия ----------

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
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Zm9.5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/>',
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

  // Профиль по ссылке от предприятия: всё, что нужно, лежит в самой ссылке
  function viewCard(code) {
    var answers = Rules.decodeCard(code);
    renderHeader(t('app.name'));
    if (!answers) { app.innerHTML = '<div class="box bad">' + t('card.bad') + '</div>'; return; }
    drawProfile(answers, { code: code });
  }

  // Предприятие из общего списка. Его открывают и ученики, поэтому телефона здесь нет
  function viewPlace(id) {
    var hash = location.hash;
    renderHeader(t('app.name'));
    app.innerHTML = '<p class="muted">…</p>';
    loadPlaces().then(function (items) {
      if (location.hash !== hash) return; // пока список загружался, человек ушёл с экрана
      var place = items.filter(function (i) { return i.id === id; })[0];
      if (place) drawProfile(place.a, { place: place });
      else app.innerHTML = '<div class="box bad">' + t('card.bad') + '</div>';
    }, function () {
      if (location.hash === hash) app.innerHTML = '<div class="box bad">' + t('catalog.error') + '</div>';
    });
  }

  function viewNotFound() {
    renderHeader(t('my.title'));
    app.innerHTML = '<div class="box bad">' + t('my.notFound') + '</div>';
  }

  // Список своих предприятий
  function viewMy(id) {
    var b = Store.get(id);
    if (!b) { viewNotFound(); return; }
    renderHeader(t('my.title'));
    drawProfile(b.answers, { code: publicCode(b.answers), business: b });
    drawPublish(b);
  }

  // То, что видят другие: в ссылку кладём только свободные даты
  function publicCode(answers) {
    var pub = Rules.sanitize(answers);
    pub.dates = openOf(pub);
    pub.busy = [];
    return Rules.encodeCard(pub);
  }

  // Блок «Общий список» в профиле владельца: черновик, опубликовано или изменено после публикации.
  // Публикует не сама кнопка, а команда — после звонка в компанию. Так чужой БИН в список не попадёт.
  function drawPublish(b) {
    var a = b.answers;
    var box = document.getElementById('publish');
    if (Rules.isTest(a)) { box.innerHTML = '<p>' + t('pub.test') + '</p>'; return; }
    loadPlaces().then(function (items) {
      var live = items.filter(function (i) { return !i.a.demo && i.a.bin === a.bin; })[0];
      var same = live && publicCode(live.a) === publicCode(a);
      var msg = t('pub.msg', { org: a.org, bin: a.bin, url: pageUrl('#/p/' + publicCode(a)) });
      box.innerHTML = '<p><strong>' + t(same ? 'pub.done' : live ? 'pub.changed' : 'pub.draft') + '</strong></p>' +
        (same ? '' :
          '<a class="btn" target="_blank" rel="noopener" href="https://wa.me/' + TEAM_WHATSAPP + '?text=' + encodeURIComponent(msg) + '">' + t(live ? 'pub.resend' : 'pub.send') + '</a>' +
          '<p class="muted">' + t('pub.note') + (TEAM_WHATSAPP ? '' : ' ' + t('pub.pick')) + '</p>');
    }).catch(function () { box.innerHTML = '<p>' + t('catalog.error') + '</p>'; });
  }

  // Даты для владельца: у каждой кнопка «убрать» или «вернуть»
  function ownerDates(a) {
    var today = localToday();
    var all = openOf(a).concat(a.busy.filter(function (d) { return d > today; })).sort();
    return (openOf(a).length ? '' : '<p class="muted">' + t('dates.noneOwner') + '</p>') +
      (all.length ? '<ul class="date-list">' + all.map(function (d) {
        var busy = a.busy.indexOf(d) !== -1;
        return '<li' + (busy ? ' class="is-busy"' : '') + '><span>' + dayLabel(d) + (busy ? '<small>' + t('dates.busy') + '</small>' : '') + '</span>' +
          '<button type="button" class="btn small" data-date="' + d + '" data-busy="' + (busy ? '' : '1') + '">' + t(busy ? 'dates.back' : 'dates.take') + '</button></li>';
      }).join('') + '</ul>' : '') +
      '<p class="muted">' + t('dates.ownerHint') + '</p>';
  }

  // Даты для школы: нажал на дату — открылась запись класса с этой датой
  // Ученик (canPick = false) даты только видит
  function schoolDates(a, canPick) {
    var open = Rules.openDates(a, localToday());
    if (!open.length) return '<p class="muted">' + t(!a.dates && a.slot === 'holidays' ? 'dates.holidays' : 'dates.none') + '</p>';
    return '<div class="chips">' + open.map(function (d) {
      return canPick
        ? '<button type="button" class="chip" data-pick="' + d + '">' + dayLabel(d) + '</button>'
        : '<span class="chip"><span>' + dayLabel(d) + '</span></span>';
    }).join('') + '</div>' + (canPick ? '<p class="muted no-print">' + t('dates.pick') + '</p>' : '');
  }

  function contactsBlock(a) {
    var phone = Rules.normalizePhone(a.phone);
    if (!phone || Rules.isTestPhone(a)) return '<p class="muted">' + t('contacts.demo') + '</p>';
    var pretty = '+7 ' + phone.slice(1, 4) + ' ' + phone.slice(4, 7) + ' ' + phone.slice(7, 9) + ' ' + phone.slice(9);
    return '<div class="list">' +
      '<a class="row-link" href="tel:+' + phone + '"><span><strong>' + pretty + '</strong><small>' + t('contacts.call') + '</small></span>' + CHEVRON + '</a>' +
      '<a class="row-link no-print" target="_blank" rel="noopener" href="https://wa.me/' + phone + '"><span><strong>WhatsApp</strong><small>' + t('contacts.wa') + '</small></span>' + CHEVRON + '</a>' +
    '</div>';
  }

  // Один и тот же профиль для трёх случаев:
  //   from.business — владелец: видит всё и управляет датами;
  //   from.place    — общий список, смотрит ученик: телефона нет, главная кнопка «Показать учителю»;
  //   только from.code — учитель открыл ссылку от предприятия: видит контакты и записывает класс.
  function drawProfile(answers, from) {
    var business = from.business;
    var place = from.place;
    // Роль меняет только вид. Без роли (открыли по ссылке) показываем обе кнопки
    var student = !business && Store.getRole() === 'student';
    var teacher = Store.getRole() === 'teacher';
    var r = Rules.evaluate(answers);
    var a = r.answers;
    var sp = I18N.sphere(a.sphere);
    var formatName = t('format.' + r.format);
    var photo = (business || place || {}).photo;

    // Программа — лента времени: время слева, точка на линии, что происходит и сколько минут
    var program = r.program.map(function (b) {
      return '<li><time>' + b.at + '</time><i aria-hidden="true"></i><div>' +
        esc(stepText(b, sp)) +
        '<em>' + t('card.min', { n: b.minutes }) + '</em></div></li>';
    }).join('');

    var groupLine = r.sessions > 1
      ? t('card.sessions', { sessions: r.sessions, size: r.sessionSize })
      : t('card.group', { size: r.group });

    var ready = r.status !== 'blocked';
    var url = pageUrl(place ? '#/c/' + place.id : '#/p/' + from.code);
    var shareText = t('share.msg', { format: formatName, org: a.org, city: I18N.city(a.city), url: url });
    var waShare = 'https://wa.me/?text=' + encodeURIComponent(place || student ? t('view.msg', { org: a.org, url: url }) : shareText);
    var copyTool = tool('button', 'type="button" id="copy"', TOOL.link, t('card.copyShort'));
    var printTool = tool('button', 'type="button" id="print"', TOOL.print, t('card.printShort'));
    var actions = !ready ? '' :
      '<div class="tools no-print">' + (business
        ? tool('a', 'target="_blank" rel="noopener" href="https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(shareText) + '"', TOOL.send, 'Telegram') +
          copyTool + printTool +
          tool('a', 'href="#/p/' + from.code + '"', TOOL.eye, t('my.view')) +
          tool('a', 'href="#/new/' + business.id + '"', TOOL.edit, t('card.editShort'))
        : copyTool + printTool) +
      '</div>';

    // Главная кнопка внизу экрана (в зоне большого пальца):
    // владелец отправляет ссылку в школу, ученик — своему учителю, учитель записывает класс.
    var bar = !ready ? '' : '<div class="bottombar no-print">' + (business
      ? '<a class="btn primary" target="_blank" rel="noopener" href="' + waShare + '">' + t('card.share') + '</a>'
      : student || (place && !teacher)
        ? (student ? '' : '<button class="btn" type="button" id="to-signup">' + t('view.teacher') + '</button>') +
          '<a class="btn primary" target="_blank" rel="noopener" href="' + waShare + '">' + t('view.show') + '</a>'
        : '<button class="btn primary" type="button" id="to-signup">' + t('card.toSignup') + '</button>') + '</div>';

    // Главные факты — крупно, чтобы учитель за секунду понял «когда» и «сколько»
    function fact(label, value, sub, wide) {
      return '<div' + (wide ? ' class="wide"' : '') + '><dt>' + label + '</dt><dd>' + value +
        (sub ? '<small>' + sub + '</small>' : '') + '</dd></div>';
    }
    function section(title, body) { return '<h2 class="sec">' + title + '</h2>' + body; }
    var fresh = business && savedId === business.id;

    app.innerHTML =
      (Rules.isTest(a) ? '<div class="demo">' + t('card.demo') + (a.demo && photo ? '. ' + t('card.aiPhoto') : '') + '</div>' : '') +
      (!ready ? '<p class="status blocked">' + t('status.blocked') + '</p>' : '') +
      '<section class="hero"><div class="hero-top">' + cover(a, photo) +
        '<div class="hero-title"><p class="overline">' + sphereName(a) + ' · ' + I18N.city(a.city) + '</p>' +
        '<h1>' + esc(a.org) + '</h1></div></div>' +
        (a.about ? '<p class="about">' + esc(a.about) + '</p>' : '') +
        (business && (!photo || !a.about) ? '<a class="btn small no-print" href="#/new/' + business.id + '/6">' + t('my.photo') + '</a>' : '') +
        '<div class="format"><strong>' + formatName + '</strong><span>' + t('format.desc.' + r.format) + '</span>' +
          (a.showOther ? '<span class="also">' + t('card.alsoShow', { text: esc(a.showOther) }) + '</span>' : '') + '</div>' +
        '<dl class="facts">' +
          fact(t('card.lblWhen'), t('slot.' + a.slot), hh(r.start) + '–' + hh(r.end)) +
          fact(t('card.lblGroup'), t('card.upTo', { size: r.group }), r.sessions > 1 ? groupLine : '') +
          (a.salary ? fact(t('card.lblSalary'), money(a.salary), '', true) : '') +
        '</dl>' +
      '</section>' +
      (fresh ? '<p class="next-step no-print">' + t('card.nextStep') + '</p>' : '') +
      listBox('bad', t('card.blockers'), r.blockers.map(function (b) { return t('b.' + b.code); })) +
      // «Что мы поправили» — объяснение для работодателя; учителю итог уже виден в фактах и чек-листе
      (fresh ? listBox('info', t('card.notices'), r.notices.map(noticeText)) : '') +
      actions +
      (ready ? section(t('dates.title'), business ? ownerDates(a) : schoolDates(a, teacher || (!place && !student))) : '') +
      (business ? section(t('pub.title'), '<div id="publish" class="panel no-print">…</div>') : '') +
      (place || student ? section(t('view.how'), '<p class="panel">' + t(teacher ? 'view.howTeacher' : 'view.howText') + '</p>') : section(t('contacts.title'), contactsBlock(a))) +
      section(t('card.program'), '<ol class="timeline">' + program + '</ol>' +
        (r.ownProgram ? '<p class="muted">' + t('prog.own') + (r.highHazard ? ' ' + t('prog.safe') : '') + '</p>' : '') +
        (business ? '<a class="btn small no-print" href="#/new/' + business.id + '/5">' + t('prog.edit') + '</a>' : '')) +
      '<div class="folds">' +
        fold(t('card.checklist'), r.checklist.length, '<ul class="ticks">' + r.checklist.map(function (c) { return '<li>' + t('c.' + c, { text: esc(a.hazardOther) }) + '</li>'; }).join('') + '</ul>') +
        fold(t('card.roles'), sp.roles.length, '<ul class="ticks plain">' + sp.roles.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>') +
      '</div>' +
      (!a.demo && a.bin ? '<p class="muted bin">' + t('card.bin', { bin: esc(a.bin) }) + '</p>' : '') +
      (business ? '<p class="muted no-print">' + t('my.note') + '</p>' +
        '<button class="btn danger no-print" type="button" id="delete">' + t('my.delete') + '</button>' : '');

    // Шторка с записью класса живёт в #dock рядом с нижней кнопкой и исчезает вместе с ней при смене экрана
    dock.innerHTML = bar + (ready && !business && !student ? signupForm(a, r) : '');
    if (bar) document.body.classList.add('has-bar');

    if (business) bindOwner(business);
    var toSignup = document.getElementById('to-signup');
    if (toSignup) toSignup.addEventListener('click', function () { openSheet(''); });
    [].forEach.call(app.querySelectorAll('[data-pick]'), function (b) {
      b.addEventListener('click', function () { openSheet(b.getAttribute('data-pick')); });
    });

    var copy = document.getElementById('copy');
    if (copy) copy.addEventListener('click', function () { copyText(url, copy); });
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

  // Кнопки владельца: убрать или вернуть дату, удалить предприятие
  function bindOwner(business) {
    [].forEach.call(app.querySelectorAll('[data-date]'), function (b) {
      b.addEventListener('click', function () {
        var date = b.getAttribute('data-date');
        if (!Store.setBusy(business.id, date, !!b.getAttribute('data-busy'))) { window.alert(t('b.saveFailed')); return; }
        // Перерисовываем профиль целиком: вместе с датами меняется и ссылка для школы
        document.body.classList.add('no-anim');
        viewMy(business.id);
        var same = app.querySelector('[data-date="' + date + '"]');
        if (same) same.focus({ preventScroll: true });
      });
    });
    document.getElementById('delete').addEventListener('click', function () {
      if (!window.confirm(t('my.deleteAsk', { org: business.answers.org }))) return;
      Store.remove(business.id);
      location.replace('#/');
    });
  }

  // ---------- Шторка (модальное окно: запись класса — снизу, города — сверху) ----------
  // <dialog> — встроенное окно браузера: само затемняет фон и не пускает фокус на страницу под ним.
  // Кнопка «назад» телефона должна закрывать шторку, а не уводить с карточки,
  // поэтому при открытии добавляем запись в историю, а «назад» её снимает.
  // date — дата, на которую нажали в профиле ('' — ещё не выбрана).
  var afterSheet = null; // что сделать, когда шторка закроется

  function closeButton() {
    return '<button class="icon-btn" type="button" data-close aria-label="' + t('signup.close') + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
  }

  function openSheet(date) {
    var d = document.getElementById('sheet');
    if (!d) return;
    if (date) document.getElementById('signup').date.value = date;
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
      var next = afterSheet;
      afterSheet = null;
      if (next) next();
    }, 180);
  }

  // «Назад» телефона или history.back() — закрываем шторку (адрес не меняется, экран остаётся)
  window.addEventListener('popstate', closeSheet);

  // Крестик, нажатие на затемнённый фон, Esc — снимаем свою запись из истории, это вызовет closeSheet
  function dismissSheet() {
    if (history.state && history.state.sheet) history.back(); else closeSheet();
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-cities]')) { openCities(); return; }
    if (e.target.closest && e.target.closest('[data-roles]')) { openRoles(); return; }
    var d = document.getElementById('sheet');
    if (!d) return;
    if (e.target === d || (e.target.closest && e.target.closest('[data-close]'))) dismissSheet();
  });
  document.addEventListener('cancel', function (e) {
    if (e.target.id === 'sheet') { e.preventDefault(); dismissSheet(); }
  }, true);

  // Форма для учителя: собирает школу, класс, число и дату — и открывает WhatsApp работодателя.
  // Проверку заявки делает Rules.checkSignup: класс 8–11, от 3 учеников и не больше,
  // чем принимает работодатель, и подтверждение, что всем уже есть 14 лет.
  function signupForm(a, r) {
    var today = localToday();
    var start = Math.min(5, r.group);
    // Список свободных дат предприятия. Календарь — только если это каникулы и даты не названы
    var dates = Rules.openDates(a, today);
    var calendar = !a.dates && a.slot === 'holidays';
    return '<dialog id="sheet" class="sheet no-print" aria-labelledby="sheet-title"><form id="signup" novalidate>' +
      '<div class="sheet-head"><h2 id="sheet-title">' + t('signup.title') + '</h2>' +
        closeButton() + '</div>' +
      '<div class="sheet-body">' +
        field(t('signup.school'), '<input name="school" maxlength="60" placeholder="' + t('signup.schoolPh') + '">') +
        '<div class="row">' +
          field(t('signup.class'), '<select name="cls">' + Rules.SIGNUP_CLASSES.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select>') +
          field(t('signup.count', { max: r.group }), stepper('count', start, 3, r.group)) +
        '</div>' +
        field(t('signup.date'), !calendar
          ? '<select name="date"><option value="">' + t('signup.dateLater') + '</option>' +
              dates.map(function (d) { return '<option value="' + d + '">' + dayLabel(d) + '</option>'; }).join('') + '</select>'
          : '<input name="date" type="date" min="' + today + '">') +
        '<label class="check"><input type="checkbox" name="age14"> ' + t('signup.age') + '</label>' +
        '<label class="check"><input type="checkbox" name="adult"> ' + t('signup.adult') + '</label>' +
        '<p class="muted">' + t('signup.note') + '</p>' +
        '<div id="signup-errors" role="alert"></div>' +
        '<div id="signup-sent" class="sent" role="status" hidden></div>' +
      '</div>' +
      '<div class="sheet-foot">' +
        '<button class="btn primary" type="submit">' + t('signup.send') + '</button>' +
      '</div>' +
    '</form></dialog>';
  }

  // '2026-12-19' → «Сб, 19 декабря» на языке интерфейса
  function dayLabel(iso) {
    var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
    return t('day.' + d.getUTCDay()) + ', ' + d.getUTCDate() + ' ' + t('month.' + d.getUTCMonth());
  }

  function sendSignup(f, a, r, formatName) {
    var check = Rules.checkSignup(r, { school: f.school.value, cls: f.cls.value, count: f.count.value, age14: f.age14.checked, adult: f.adult.checked, date: f.date.value, today: localToday() });
    var box = document.getElementById('signup-errors');
    box.innerHTML = check.ok ? '' : listBox('bad', t('signup.fix'), check.errors.map(function (e) { return t('b.' + e.code, e.params); }));
    if (!check.ok) return;
    var msg = t('signup.msg', {
      format: formatName, org: a.org, school: check.school, cls: check.cls, count: check.count,
      date: check.date || '—'
    });
    var sent = document.getElementById('signup-sent');
    var test = Rules.isTestPhone(a); // демо и тестовый номер: никому не пишем, показываем текст заявки
    sent.innerHTML = test ? t('signup.testSent') + '<p class="message">' + esc(msg) + '</p>' : t('signup.sent');
    sent.hidden = false;
    sent.scrollIntoView({ block: 'nearest' });
    if (!test) openExternal('https://wa.me/' + Rules.normalizePhone(a.phone) + '?text=' + encodeURIComponent(msg));
  }

  function copyText(text, btn) {
    function done() { btn.querySelector('span').textContent = t('card.copiedShort'); btn.classList.add('is-done'); }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { window.prompt('', text); });
    } else {
      window.prompt('', text);
    }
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
    if (document.body.classList.contains('page-home')) homeScroll = window.scrollY;
    dock.innerHTML = '';
    var parts = h.split('/');
    // Класс экрана на body: заодно убирает has-bar с прошлого экрана; page-… нужен для раскладки на компьютере
    // Профиль владельца выглядит как профиль для школы, поэтому класс у них один
    var page = parts[0] === 'c' || (parts[0] === 'my' && parts[1]) ? 'p' : /^(new|p|safety)$/.test(parts[0]) ? parts[0] : 'home';
    // Первый запуск: язык, роль, город (предпринимателю город задаст анкета).
    // Только на главной — по ссылке на профиль ничего не спрашиваем
    var role = Store.getRole();
    var intro = page === 'home' && (!I18N.hasChosen() ? 'lang' : !role ? 'role' : role !== 'business' && !Store.getCity() ? 'city' : '');
    document.body.className = intro ? 'is-intro' : 'page-' + page;
    if (intro) renderHeader();
    if (intro === 'lang') viewLang();
    else if (intro === 'role') viewRole();
    else if (intro) viewCity();
    else if (parts[0] === 'new') viewForm(parts[1], parts[2]);
    else if (parts[0] === 'my' && parts[1]) viewMy(parts[1]);
    else if (parts[0] === 'p' && parts[1]) viewCard(parts[1]);
    else if (parts[0] === 'c' && parts[1]) viewPlace(parts[1]);
    else if (parts[0] === 'safety') viewSafety();
    else if (role === 'business') viewBusinessHome();
    else viewHome(role || 'student');
    animate(app, dir);
    window.scrollTo(0, 0);
    paintHeader();
  }

  // На главной шапка прозрачная, пока за ней небо; после прокрутки — тёмная, чтобы текст читался
  function paintHeader() {
    document.querySelector('header').classList.toggle('is-clear', document.body.classList.contains('page-home') && window.scrollY < 60);
  }
  window.addEventListener('scroll', paintHeader, { passive: true });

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
