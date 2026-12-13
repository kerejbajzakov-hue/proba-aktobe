/*
 * store.js — где хранятся предприятия, созданные на этом устройстве.
 *
 * Сервера нет, поэтому профили лежат в localStorage — это память браузера,
 * которая остаётся после закрытия страницы. Другие люди их не видят:
 * школе предприятие отправляет ссылку (см. encodeCard в rules.js).
 *
 * Весь доступ к хранилищу идёт через этот файл. Если команда подключит общую
 * базу данных, менять нужно будет только его.
 *
 * Одна запись: { id, answers, photo }
 *   answers — ответы анкеты (проходят очистку sanitize),
 *   photo   — уменьшенная картинка в виде текста data:image/jpeg;base64,… или ''.
 *
 * Здесь же хранятся выбранный город (getCity, setCity) и роль (getRole, setRole).
 */
(function (root) {
  'use strict';

  var Rules = typeof module !== 'undefined' && module.exports ? require('./rules.js') : root.Rules;
  var KEY = 'synau-businesses';
  var CITY = 'synau-city'; // город, который выбрал человек; геолокацию не спрашиваем
  var ROLE = 'synau-role'; // предприниматель, учитель или школьник

  // Пускаем только картинку JPEG, которую сделало само приложение
  function cleanPhoto(p) {
    return typeof p === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(p) ? p : '';
  }

  // storage — localStorage в браузере или его замена в тестах
  function create(storage) {
    function list() {
      try {
        var items = JSON.parse(storage.getItem(KEY) || '[]');
        return items.filter(function (b) { return b && typeof b.id === 'string'; }).map(function (b) {
          return { id: b.id, answers: Rules.sanitize(b.answers), photo: cleanPhoto(b.photo) };
        });
      } catch (e) { return []; }
    }

    // false — не получилось сохранить (память переполнена или запрещена)
    function write(items) {
      try { storage.setItem(KEY, JSON.stringify(items)); return true; } catch (e) { return false; }
    }

    function get(id) {
      return list().filter(function (b) { return b.id === id; })[0] || null;
    }

    // Новое предприятие (id пустой) или изменение старого. Возвращает id или null, если не сохранилось.
    function save(id, answers, photo) {
      var items = list();
      var item = { id: id || 'b' + Date.now().toString(36), answers: Rules.sanitize(answers), photo: cleanPhoto(photo) };
      var i = items.map(function (b) { return b.id; }).indexOf(item.id);
      if (i === -1) items.unshift(item); else items[i] = item;
      return write(items) ? item.id : null;
    }

    function remove(id) {
      return write(list().filter(function (b) { return b.id !== id; }));
    }

    // Убрать дату (на неё уже записались) или вернуть её обратно
    function setBusy(id, date, busy) {
      var b = get(id);
      if (!b) return false;
      var others = b.answers.busy.filter(function (d) { return d !== date; });
      b.answers.busy = busy ? others.concat(date) : others;
      return !!save(id, b.answers, b.photo);
    }

    // Один выбор из списка allowed. get вернёт '', если человек ещё не выбирал
    function choice(key, allowed) {
      var now = '';
      try { now = storage.getItem(key) || ''; } catch (e) { /* память запрещена: помним до закрытия страницы */ }
      return {
        get: function () { return allowed.indexOf(now) === -1 ? '' : now; },
        set: function (id) {
          now = id;
          try { storage.setItem(key, id); } catch (e) { /* ничего */ }
        }
      };
    }
    var city = choice(CITY, Rules.CITIES);
    var role = choice(ROLE, Rules.ROLES);

    return { list: list, get: get, save: save, remove: remove, setBusy: setBusy,
      getCity: city.get, setCity: city.set, getRole: role.get, setRole: role.set };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { create: create };
  else {
    var local = null;
    try { local = root.localStorage; } catch (e) { /* память запрещена: список будет пустым */ }
    root.Store = create(local);
  }
})(this);
