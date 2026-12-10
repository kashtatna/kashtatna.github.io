/* «إحداثيات مقترحة» in groups by area (Abdullah, 10 Dec 2026: «حايل مع بعض والزلفي مع بعض
   وتبوك مع بعض»). Used by the kashta page and سجّل مساري, and works without the net: the town
   names are here, nothing is asked of anyone.

   Points less than 50 km from one another go in one group (one at a time, so a chain of points
   along a road stays together). A group is named after the town nearest its middle, from the
   list below, and groups named after the same town are one. Groups go nearest to Kuwait first. When where you are is known and you are within
   50 km of a group, that group goes first. Inside each group the points go nearest to you first,
   or nearest to Kuwait first when where you are is not known. */
(function () {
  "use strict";
  var NEAR = 50, KUWAIT = [29.3759, 47.9774];
  /* Names people use for where they camp: Kuwait's areas, and the towns of the Saudi regions. */
  var TOWNS = [
    ["الكويت", 29.3759, 47.9774], ["الجهراء", 29.337, 47.658], ["الأحمدي", 29.077, 48.083], ["الوفرة", 28.57, 47.93],
    ["الخيران", 28.66, 48.36], ["العبدلي", 30.0, 47.72], ["الصبية", 29.58, 47.79], ["السالمي", 29.07, 46.71],
    ["كبد", 29.18, 47.70], ["الروضتين", 29.83, 47.68],
    ["حفر الباطن", 28.434, 45.964], ["القيصومة", 28.31, 46.13], ["النعيرية", 27.47, 48.49], ["قرية العليا", 27.55, 47.70],
    ["الخفجي", 28.439, 48.491], ["الجبيل", 27.017, 49.623], ["الدمام", 26.421, 50.089], ["الأحساء", 25.383, 49.587],
    ["رماح", 25.57, 47.16], ["الرياض", 24.714, 46.675], ["الخرج", 24.155, 47.334], ["ثادق", 25.29, 45.87],
    ["حوطة سدير", 25.59, 45.62], ["المجمعة", 25.904, 45.345], ["الأرطاوية", 26.505, 45.35], ["الزلفي", 26.299, 44.816],
    ["الغاط", 26.027, 44.96], ["شقراء", 25.249, 45.253], ["الدوادمي", 24.5, 44.39], ["عفيف", 23.9, 42.92],
    ["بريدة", 26.326, 43.975], ["عنيزة", 26.084, 43.99], ["الرس", 25.869, 43.497], ["حايل", 27.511, 41.721],
    ["بقعاء", 27.89, 42.41], ["رفحاء", 29.62, 43.495], ["عرعر", 30.975, 41.038], ["طريف", 31.673, 38.664],
    ["القريات", 31.332, 37.343], ["سكاكا", 29.97, 40.206], ["دومة الجندل", 29.81, 39.87], ["تبوك", 28.384, 36.555],
    ["تيماء", 27.63, 38.54], ["ضباء", 27.35, 35.69], ["العلا", 26.609, 37.923], ["خيبر", 25.70, 39.29],
    ["المدينة", 24.467, 39.611], ["ينبع", 24.089, 38.06], ["مكة", 21.389, 39.858], ["جدة", 21.486, 39.193],
    ["الطائف", 21.27, 40.41], ["الباحة", 20.013, 41.468], ["بيشة", 19.98, 42.6], ["أبها", 18.216, 42.505],
    ["نجران", 17.492, 44.128], ["جازان", 16.889, 42.551], ["وادي الدواسر", 20.47, 44.78], ["شرورة", 17.48, 47.11],
    ["البحرين", 26.228, 50.586], ["قطر", 25.285, 51.531], ["البصرة", 30.508, 47.783]
  ];
  function km(a, b) {
    var r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function town(c) {
    var best = null, bd = Infinity;
    TOWNS.forEach(function (t) { var d = km(c, [t[1], t[2]]); if (d < bd) { bd = d; best = t[0]; } });
    return best;
  }
  /* pts: [{lat, lon, ...}] (anything else on them is kept). here: [lat, lon] or null.
     Gives [{ name, pts, near }] in the order to show. */
  function group(pts, here) {
    var n = pts.length, up = [];
    for (var i = 0; i < n; i++) up.push(i);
    function top(i) { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }
    for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++)
      if (km([pts[a].lat, pts[a].lon], [pts[b].lat, pts[b].lon]) < NEAR) up[top(a)] = top(b);
    var by = {}, out = [];
    pts.forEach(function (p, i) {
      var t = top(i);
      if (!by[t]) { by[t] = { pts: [] }; out.push(by[t]); }
      by[t].pts.push(p);
    });
    out.forEach(function (g) {
      var la = 0, lo = 0;
      g.pts.forEach(function (p) { la += p.lat; lo += p.lon; });
      g.mid = [la / g.pts.length, lo / g.pts.length];
      g.name = town(g.mid);
      g.far = km(KUWAIT, g.mid);
      g.near = false;
      if (here) {
        g.me = Infinity;
        g.pts.forEach(function (p) { g.me = Math.min(g.me, km(here, [p.lat, p.lon])); });
      }
    });
    /* Two areas near the same town are one group: «تبوك» once, however far apart its points. */
    var named = {};
    out = out.filter(function (g) {
      var h = named[g.name];
      if (!h) { named[g.name] = g; return true; }
      h.pts = h.pts.concat(g.pts);
      var la = 0, lo = 0;
      h.pts.forEach(function (p) { la += p.lat; lo += p.lon; });
      h.mid = [la / h.pts.length, lo / h.pts.length];
      h.far = km(KUWAIT, h.mid);
      if (here) h.me = Math.min(h.me, g.me);
      return false;
    });
    out.sort(function (x, y) { return x.far - y.far; });
    if (here) {
      var mine = null;
      out.forEach(function (g) { if (g.me < NEAR && (!mine || g.me < mine.me)) mine = g; });
      if (mine) {
        mine.near = true;
        out.splice(out.indexOf(mine), 1);
        out.unshift(mine);
      }
    }
    /* Inside every group, nearest to you first; where you are not known, nearest to Kuwait first
       (Abdullah, 10 Dec 2026: «كأن في وحده مو مترتبه حسب المسافة»). */
    var from = here || KUWAIT;
    out.forEach(function (g) { g.pts.sort(function (x, y) { return km(from, [x.lat, x.lon]) - km(from, [y.lat, y.lon]); }); });
    return out.map(function (g) { return { name: g.name, pts: g.pts, near: g.near }; });
  }
  function count(n) { return n === 1 ? "نقطة وحدة" : n === 2 ? "نقطتين" : n + (n <= 10 ? " نقاط" : " نقطة"); }
  window.KashtaPts = { group: group, km: km, count: count };
})();
