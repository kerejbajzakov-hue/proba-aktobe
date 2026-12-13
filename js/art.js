/*
 * art.js — рисунки главной страницы. Это SVG: картинка описана кодом, а не фотографией,
 * поэтому весит пару килобайт, чёткая на любом экране и работает без интернета.
 *
 *   Art.daytime(час)  — 'dawn' | 'day' | 'evening' | 'night': какое сейчас небо
 *   Art.scene()       — небо, облака, город и степь; цвета берёт из CSS (.sky-day, .sky-night…)
 *   Art.ball()        — стеклянный шар; цвет свечения — переменная --orb
 *   Art.shanyrak()    — шанырак, верх юрты: узор на полосе для предприятий
 */
(function (root) {
  'use strict';

  function daytime(hour) {
    return hour < 6 || hour >= 20 ? 'night' : hour < 9 ? 'dawn' : hour < 16 ? 'day' : 'evening';
  }

  // Облако — сильно вытянутый эллипс, прозрачный к краям
  function cloud(x, y, rx, ry, turn) {
    return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="url(#cloud)" transform="rotate(' + turn + ' ' + x + ' ' + y + ')"/>';
  }

  // Звёзды: видны только ночью. Места — псевдослучайные: каждое число считается из прошлого,
  // поэтому небо всегда одинаковое и не нужно хранить длинный список
  function stars() {
    var s = '', seed = 11;
    function next(max) { seed = (seed * 16807) % 2147483647; return seed % max; }
    for (var i = 0; i < 90; i++) {
      s += '<circle cx="' + next(1440) + '" cy="' + next(480) + '" r="' + (i % 6 === 0 ? 2 : 1.1) + '"/>';
    }
    return '<g class="stars" fill="#fff">' + s + '</g>';
  }

  // Город на горизонте: [x, ширина, высота]. Это просто дома, а не точная копия улиц Актобе
  var HOUSES = [[96, 58, 64], [160, 44, 96], [210, 70, 52], [330, 46, 84], [382, 62, 120], [450, 40, 74], [496, 74, 58],
    [588, 44, 104], [638, 58, 70], [760, 40, 92], [806, 66, 132], [880, 48, 80], [934, 76, 56], [1040, 42, 110], [1088, 64, 72], [1190, 48, 90], [1244, 70, 60]];

  function city() {
    return '<g>' + HOUSES.map(function (h, n) {
      var top = 628 - h[2];
      var lights = '';
      for (var y = top + 12; y < 612; y += 16) {
        for (var x = h[0] + 8; x < h[0] + h[1] - 8; x += 13) {
          if ((x * 7 + y * 3 + n) % 5 < 3) lights += '<rect x="' + x + '" y="' + y + '" width="6" height="8"/>';
        }
      }
      return '<rect class="house" x="' + h[0] + '" y="' + top + '" width="' + h[1] + '" height="' + (h[2] + 60) + '"/><g class="lights">' + lights + '</g>';
    }).join('') + '</g>';
  }

  function stop(offset, name) { return '<stop offset="' + offset + '" style="stop-color:var(--' + name + ')"/>'; }

  function scene() {
    return '<svg class="art scene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
      '<defs>' +
        '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">' + stop(0, 'sky1') + stop('.4', 'sky2') + stop('.7', 'sky3') + '</linearGradient>' +
        '<radialGradient id="cloud"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="h1" x1="0" y1="0" x2="0" y2="1">' + stop(0, 'far1') + stop(1, 'far2') + '</linearGradient>' +
        '<linearGradient id="h2" x1="0" y1="0" x2="1" y2="1">' + stop(0, 'near1') + stop('.7', 'near2') + '</linearGradient>' +
        '<linearGradient id="h3" x1="1" y1="0" x2="0" y2="1">' + stop(0, 'near1') + stop('.5', 'near2') + stop(1, 'sky1') + '</linearGradient>' +
      '</defs>' +
      '<rect width="1440" height="900" fill="url(#sky)"/>' + stars() +
      '<g class="clouds">' +
        cloud(260, 190, 420, 34, -9) + cloud(1120, 130, 460, 40, -7) + cloud(760, 300, 520, 26, -5) +
        cloud(1250, 330, 360, 24, -8) + cloud(160, 390, 380, 22, -4) + cloud(900, 440, 560, 20, -2) +
      '</g>' + city() +
      '<path fill="url(#h1)" d="M0 606C200 586 330 596 520 606S900 630 1080 600 1330 580 1440 590V900H0Z"/>' +
      '<path fill="url(#h2)" d="M0 720C240 580 520 580 760 670S1200 740 1440 650V900H0Z"/>' +
      '<path fill="url(#h3)" d="M1440 680C1180 660 1000 770 720 800S240 770 0 810V900H1440Z"/>' +
    '</svg>';
  }

  function ball() {
    return '<svg class="art ball" viewBox="0 0 400 400" aria-hidden="true">' +
      '<defs>' +
        '<radialGradient id="ball" cx=".36" cy=".28" r=".8"><stop offset="0" stop-color="#4f97ff"/><stop offset=".3" stop-color="#1349b4"/><stop offset=".68" stop-color="#071a45"/><stop offset="1" stop-color="#020817"/></radialGradient>' +
        '<radialGradient id="glow"><stop offset="0" style="stop-color:var(--orb)" stop-opacity=".95"/><stop offset="1" style="stop-color:var(--orb)" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="shine"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
        '<clipPath id="round"><circle cx="200" cy="200" r="140"/></clipPath>' +
      '</defs>' +
      '<circle cx="200" cy="200" r="200" fill="url(#glow)" opacity=".5"/>' +
      '<circle cx="200" cy="200" r="198" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.5" stroke-dasharray="3 9" stroke-linecap="round"/>' +
      '<circle cx="200" cy="200" r="140" fill="url(#ball)"/>' +
      '<g clip-path="url(#round)">' +
        '<ellipse cx="262" cy="306" rx="150" ry="86" fill="url(#glow)" transform="rotate(-30 262 306)"/>' +
        '<path d="M52 236C126 306 252 268 350 112V410H52Z" fill="#020a20" opacity=".3"/>' +
        '<ellipse cx="146" cy="104" rx="80" ry="34" fill="url(#shine)" transform="rotate(-32 146 104)"/>' +
      '</g>' +
      // Блик по краю делает шар стеклянным
      '<path d="M92 284A136 136 0 0 0 322 262" fill="none" style="stroke:var(--orb)" stroke-opacity=".85" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="200" cy="200" r="139" fill="none" stroke="#cfe4ff" stroke-opacity=".5" stroke-width="2"/>' +
    '</svg>';
  }

  function shanyrak() {
    // Три перекладины рядом; повёрнутые на 90°, они дают перекрестье
    var bars = [-24, 0, 24].map(function (d) {
      return '<path d="M' + (200 + d) + ' 43V357"/>';
    }).join('');
    return '<svg class="art shanyrak" viewBox="0 0 400 400" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="7">' +
      '<circle cx="200" cy="200" r="160" stroke-width="12"/>' + bars + '<g transform="rotate(90 200 200)">' + bars + '</g>' +
      '<circle cx="200" cy="200" r="184" stroke-width="28" stroke-dasharray="6 18.08"/></g></svg>';
  }

  root.Art = { daytime: daytime, scene: scene, ball: ball, shanyrak: shanyrak };
})(this);
