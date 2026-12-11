/* «التقييم» on the weather map (Abdullah, 11 Dec 2026): a real map you can zoom and drag,
   under a soft colour layer that says how good TONIGHT is for a kashta everywhere, by the same rule
   as the rest of the page (rate.js). Dark green ممتاز جداً, light green ممتاز, yellow نص ونص, light
   red غير مناسب, dark red غير مناسب أبداً. A tap anywhere gives the place's name and its score out
   of 10; a blue dot is where you are. A bar under the map picks the hour, from «الحين» to four
   days ahead; each hour is rated on its own, by the same rule as an hour on the page.
   The forecast is fetched for a grid of points over whatever is on the screen (every 0.25°, about 25 km, the European model's
   own grid, when zoomed in; farther apart when zoomed out), each point rated hour by hour, and the scores are blended between
   the points, so there are no squares.
   Loaded by weather/app.js the first time «التقييم» is pressed. */
(function () {
  "use strict";
  /* Whatever is on the screen is coloured (Abdullah, 11 Dec 2026: Saudi too, not only Kuwait). When
     the map stops moving, the visible area gets a grid of points; the farther out you zoom, the
     farther apart the points, so a view never asks for more than 100. Each point's hours are
     kept on this phone for an hour, by place, so going back costs nothing, and a coarse point is
     reused when you zoom in (every 0.5° point is also a 0.25° point). */
  var STEPS = [0.25, 0.5, 1, 2, 4], MAXPTS = 100, BATCH = 50;
  var CACHE = "kashta-wxrate4", FRESH = 60 * 60 * 1000, KEEP = 800;
  /* Only what the rating reads, so the request costs less. */
  var RATE_VARS = "temperature_2m,dew_point_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,visibility,cloud_cover";
  /* Kuwait's border with its islands and waters (OpenStreetMap, simplified): only for the map's first view and the name fallback. */
  var KW = [[46.553, 29.1], [47.465, 29.0], [47.585, 28.836], [47.605, 28.655], [47.704, 28.524], [48.43, 28.534], [48.688, 28.697],
    [49.005, 28.806], [48.995, 28.877], [48.932, 28.965], [48.833, 29.013], [48.714, 29.011], [48.708, 29.146], [48.614, 29.244],
    [48.666, 29.332], [48.664, 29.431], [48.539, 29.575], [48.578, 29.639], [48.455, 29.832], [48.164, 30.022], [47.95, 29.992],
    [47.683, 30.103], [47.371, 30.104], [47.173, 30.017], [46.866, 29.437], [46.553, 29.1]];
  /* The five colours, ممتاز جداً first. */
  var COL = [[14, 107, 52], [124, 203, 143], [242, 194, 48], [240, 128, 104], [163, 35, 26]];
  var HEX = ["#0E6B34", "#7CCB8F", "#F2C230", "#F08068", "#A3231A"];

  function inKuwait(lat, lon) {
    var inside = false;
    for (var i = 0, j = KW.length - 1; i < KW.length; j = i++) {
      var xi = KW[i][0], yi = KW[i][1], xj = KW[j][0], yj = KW[j][1];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  /* The grid for an area: the smallest step that keeps it at MAXPTS points or fewer, just past each edge. */
  function gridFor(s, w, n, e) {
    for (var k = 0; k < STEPS.length; k++) {
      var st = STEPS[k], i0 = Math.floor(s / st), i1 = Math.ceil(n / st), j0 = Math.floor(w / st), j1 = Math.ceil(e / st);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) <= MAXPTS || k === STEPS.length - 1)
        return { st: st, la0: i0 * st, lo0: j0 * st, ni: i1 - i0 + 1, nj: j1 - j0 + 1 };
    }
  }
  function ptKey(lat, lon) { return lat.toFixed(2) + "," + lon.toFixed(2); }
  function points(gr) {
    var pts = [];
    for (var i = 0; i < gr.ni; i++) for (var j = 0; j < gr.nj; j++) {
      var lat = gr.la0 + i * gr.st, lon = gr.lo0 + j * gr.st;
      pts.push({ lat: +lat.toFixed(2), lon: +lon.toFixed(2), k: ptKey(lat, lon) });
    }
    return pts;
  }
  /* The score at a spot, smooth between the grid points: a cubic curve through the four points on
     each side (so a coarse grid gives round patches, not diamonds), or the plain blend of the nearest
     four where some of those sixteen are missing. g: a grid with v, one score per point. With cover,
     also how much of the nearest four the phone has (0 to 1), so the colour fades where points are missing. */
  function cubic(p0, p1, p2, p3, t) {
    return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  }
  function scoreAt(g, lat, lon, cover) {
    var fi = (lat - g.la0) / g.st, fj = (lon - g.lo0) / g.st, NI = g.ni, NJ = g.nj;
    if (fi < 0 || fj < 0 || fi > NI - 1 || fj > NJ - 1) { if (cover) cover.w = 0; return null; }
    var i = Math.min(NI - 2, Math.floor(fi)), j = Math.min(NJ - 2, Math.floor(fj)), a = fi - i, b = fj - j;
    function V(r, c) {
      r = Math.max(0, Math.min(NI - 1, r)); c = Math.max(0, Math.min(NJ - 1, c));
      var v = g.v[r * NJ + c];
      return v === undefined ? null : v;
    }
    var pts = [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]];
    var s = 0, w = 0;
    pts.forEach(function (p) { var v = V(p[0], p[1]); if (v !== null) { s += v * p[2]; w += p[2]; } });
    if (cover) cover.w = w;
    if (!w) return null;
    var rows = [];
    for (var r = -1; r <= 2; r++) {
      var q = [V(i + r, j - 1), V(i + r, j), V(i + r, j + 1), V(i + r, j + 2)];
      if (q.indexOf(null) >= 0) return s / w;
      rows.push(cubic(q[0], q[1], q[2], q[3], b));
    }
    return Math.max(1, Math.min(10, cubic(rows[0], rows[1], rows[2], rows[3], a)));
  }
  /* The score as the page shows it (rate.js): its colour from the score, then to the nearest half
     inside that colour, and the word from that. */
  var BANDS = [[7.5, 10], [5.5, 7], [1, 5]];
  function shownOf(s) {
    var cls = s >= 7.45 ? 0 : s >= 5.45 ? 1 : 2, b = BANDS[cls];
    return Math.min(b[1], Math.max(b[0], Math.round(s * 2) / 2));
  }
  function levelOf(s) { return window.WX.gradeOf(shownOf(s)); }
  /* Where the word changes, on the score before rounding. */
  var EDGES = [8.75, 7.45, 5.45, 3.25];
  function colourOf(s) {
    var lv = 0;
    while (lv < 4 && s < EDGES[lv]) lv++;
    var c = COL[lv], W = 0.18;
    /* A short blend across each line, so the colours flow into each other. */
    if (lv > 0 && s > EDGES[lv - 1] - W) return mix(COL[lv - 1], c, (EDGES[lv - 1] - s) / W * 0.5 + 0.5);
    if (lv < 4 && s < EDGES[lv] + W) return mix(COL[lv + 1], c, (s - EDGES[lv]) / W * 0.5 + 0.5);
    return c;
  }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  var DAYS = 5;
  function nowHour() { return window.WXData.kNow().getUTCHours(); }
  function today() { return window.WXData.kNow().toISOString().slice(0, 10); }
  /* One hour's score, in that hour's own colour. overall() needs two red hours for a red stretch,
     so the hour is given twice: same colour, same average. */
  function hourScore(h) { var r = window.WX.rateHour(h); return window.WX.overall([r, r]).score; }

  /* The phone's copy: { day, P: { "lat,lon": [fetched at, [score per hour from midnight today]] } }.
     Older than an hour is fetched again; with no net, today's older ones still show. */
  try { localStorage.removeItem("kashta-wxrate3"); } catch (e) {}   /* the old Kuwait-only copy */
  function readCache() {
    var c = null;
    try { c = JSON.parse(localStorage.getItem(CACHE) || "null"); } catch (e) {}
    return c && c.day === today() && c.P ? c : { day: today(), P: {} };
  }
  function writeCache(c) {
    var ks = Object.keys(c.P);
    if (ks.length > KEEP) ks.sort(function (a, b) { return c.P[a][0] - c.P[b][0]; }).slice(0, ks.length - KEEP).forEach(function (k) { delete c.P[k]; });
    try { localStorage.setItem(CACHE, JSON.stringify(c)); } catch (e) {}
  }
  /* The points of a grid this phone does not have from the last hour, fetched BATCH at a time, one
     after another (Open-Meteo turns away a big burst). each() after every batch. */
  function fetchGrid(gr, each) {
    var c = readCache(), now = Date.now();
    var miss = points(gr).filter(function (p) { var x = c.P[p.k]; return !x || now - x[0] > FRESH; });
    var chunks = [];
    for (var n = 0; n < miss.length; n += BATCH) chunks.push(miss.slice(n, n + BATCH));
    var failed = false;
    return chunks.reduce(function (pr, ch) {
      return pr.then(function () {
        if (failed) return;
        return window.WXData.load(ch, DAYS, RATE_VARS).then(function (all) {
          var c2 = readCache(), at = Date.now();
          all.forEach(function (d, i) {
            c2.P[ch[i].k] = [at, d.hours.map(function (h) { var v = hourScore(h); return v === null ? null : Math.round(v * 10) / 10; })];
          });
          writeCache(c2);
          if (each) each();
        }, function () { failed = true; });
      });
    }, Promise.resolve()).then(function () { return { asked: miss.length, failed: failed }; });
  }
  /* The grid's scores at hour i (null where this phone has nothing). */
  function at(gr, i) {
    var P = readCache().P;
    return { st: gr.st, la0: gr.la0, lo0: gr.lo0, ni: gr.ni, nj: gr.nj, v: points(gr).map(function (p) {
      var x = P[p.k];
      return x && x[1][i] !== undefined ? x[1][i] : null;
    }) };
  }

  /* The colour layer as a picture, row by row in the map's own projection. */
  function merc(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function unmerc(y) { return (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI; }
  function bounds(g) { return [[g.la0, g.lo0], [g.la0 + (g.ni - 1) * g.st, g.lo0 + (g.nj - 1) * g.st]]; }
  function picture(g) {
    var bb = bounds(g), LA0 = bb[0][0], LO0 = bb[0][1], TOP = bb[1][0], RIGHT = bb[1][1];
    var W = 480, yT = merc(TOP), yB = merc(LA0), xs = (RIGHT - LO0) * Math.PI / 180;
    var H = Math.max(2, Math.min(960, Math.round(W * (yT - yB) / xs)));
    var cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    var ctx = cv.getContext("2d"), img = ctx.createImageData(W, H), d = img.data, cov = {};
    for (var r = 0; r < H; r++) {
      var lat = unmerc(yT - (yT - yB) * (r + 0.5) / H);
      for (var q = 0; q < W; q++) {
        var lon = LO0 + (RIGHT - LO0) * (q + 0.5) / W, s = scoreAt(g, lat, lon, cov);
        if (s === null) continue;
        var c = colourOf(s), k = (r * W + q) * 4;
        d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = Math.round(255 * cov.w);
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL("image/png");
  }

  function create(box, bar, deps) {
    var L = deps.L, map = null, layer = null, me = null, pop = null, cur = null, shown = null, busy = false, again = false, seq = 0, idle = 0;
    var H = nowHour(), lastLL = null, names = {}, exact = {}, frame = 0;
    var mapEl = box.querySelector(".rm-map"), msg = box.querySelector(".rm-msg");
    /* The bar: a row of days to tap, then the hours of that day to drag. */
    bar.innerHTML = '<div class="rm-top"><p class="rm-when" aria-live="polite"></p>' +
      '<button type="button" class="rm-now">الحين</button></div>' +
      '<div class="rm-dayrow" role="group" aria-label="اليوم"></div>' +
      '<input type="range" class="rm-range" dir="rtl" step="1" aria-label="الساعة">' +
      '<div class="rm-hours" dir="rtl"></div>';
    var range = bar.querySelector(".rm-range"), when = bar.querySelector(".rm-when"), nowBtn = bar.querySelector(".rm-now");
    var dayRow = bar.querySelector(".rm-dayrow");
    function iso(i) {
      var d = new Date(today() + "T00:00:00Z");
      d.setUTCHours(i);
      return d.toISOString().slice(0, 13) + ":00";
    }
    function dayOfH() { return Math.floor(H / 24); }
    function setupBar() {
      if (H < nowHour()) H = nowHour();
      var html = "";
      for (var k = 0; k < DAYS; k++) html += '<button type="button" data-d="' + k + '">' + deps.dw(iso(k * 24 + 12)) + "</button>";
      dayRow.innerHTML = html;
      syncBar();
    }
    /* The hours of the chosen day; today from this hour. */
    function syncBar() {
      var d = dayOfH(), a = d === 0 ? nowHour() : 0;
      range.min = String(d * 24 + a);
      range.max = String(d * 24 + 23);
      range.value = String(H);
      var marks = [0, 8, 16, 23].filter(function (h) { return h >= a; });
      if (marks[0] !== a) marks.unshift(a);
      if (marks.length > 1 && marks[1] - marks[0] < 5) marks.splice(1, 1);
      bar.querySelector(".rm-hours").innerHTML = marks.map(function (h) {
        var pos = 23 === a ? 50 : (h - a) / (23 - a) * 100;
        return '<span style="right:' + pos.toFixed(1) + '%">' + window.WX.hourLabel(h) + "</span>";
      }).join("");
      Array.prototype.forEach.call(dayRow.children, function (c) { c.setAttribute("aria-pressed", String(+c.getAttribute("data-d") === d)); });
      label();
    }
    function label() {
      var isNow = H === nowHour();
      when.textContent = isNow ? "الحين، " + window.WX.hourLabel(H % 24) : deps.dw(iso(dayOfH() * 24 + 12)) + " " + window.WX.hourLabel(H % 24);
      nowBtn.setAttribute("aria-pressed", String(isNow));
    }
    function say(t) { msg.textContent = t || ""; msg.hidden = !t; }
    function build() {
      map = L.map(mapEl, { zoomControl: true, minZoom: 4, maxZoom: 14, zoomSnap: 0.25, attributionControl: true });
      map.attributionControl.setPrefix("");
      window.WXRateMap.map = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 17, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Open-Meteo'
      }).addTo(map);
      map.fitBounds([[28.52, 46.55], [30.1, 48.45]], { padding: [4, 4] });
      map.on("click", function (e) { tap(e.latlng, true); });
      /* Panned or zoomed: once it rests, colour what is on the screen. */
      map.on("moveend", function () { clearTimeout(idle); idle = setTimeout(refresh, 350); });
      range.addEventListener("input", function () {
        H = +range.value;
        label();
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(redraw);
      });
      nowBtn.addEventListener("click", function () { H = nowHour(); syncBar(); redraw(); });
      /* Another day keeps the same hour (from now, today). */
      dayRow.addEventListener("click", function (e) {
        var btn = e.target.closest("button");
        if (!btn) return;
        var d = +btn.getAttribute("data-d"), h = H % 24;
        H = Math.max(nowHour(), d * 24 + h);
        syncBar();
        redraw();
      });
    }
    /* The grid for what is on the screen now. */
    function view() {
      var b = map.getBounds();
      return gridFor(Math.max(-80, b.getSouth()), b.getWest(), Math.min(80, b.getNorth()), b.getEast());
    }
    function redraw() {
      if (!shown) return;
      var g = at(shown, H);
      var url = picture(g);
      if (layer) { layer.setUrl(url); layer.setBounds(L.latLngBounds(bounds(g))); }
      else layer = L.imageOverlay(url, bounds(g), { className: "rm-layer", interactive: false }).addTo(map);
      if (lastLL && pop && map.hasLayer(pop)) tap(lastLL, false);
    }
    /* Fetch what this view lacks (a batch at a time, painting as each comes), then paint it. If the
       map moved meanwhile, go again for the new view. */
    function refresh() {
      if (!map) return;
      if (busy) { again = true; return; }
      var gr = view();
      cur = gr;
      busy = true;
      again = false;
      var any = at(gr, H).v.some(function (v) { return v !== null; });
      if (any) { shown = gr; redraw(); }
      fetchGrid(gr, function () { if (cur === gr && !again) { shown = gr; redraw(); say(""); } }).then(function (r) {
        busy = false;
        if (again) return refresh();
        shown = gr;
        var has = at(gr, H).v.some(function (v) { return v !== null; });
        if (has) redraw();
        say(r.failed && !has ? "ما قدرنا نجيب التقييم. شيك على النت وجرب مرة ثانية." : "");
      });
      if (!any) say("نجيب التقييم…");
    }
    function key(ll) { return ll.lat.toFixed(2) + "," + ll.lng.toFixed(2); }
    /* The popup: the place's name and its score at the hour on the bar. The score comes from the
       forecast for that exact spot (the same one the forecast page uses), and from the blended
       grid until that arrives. */
    function tap(ll, fresh) {
      var lat = ll.lat, lon = ll.lng, n = fresh ? ++seq : seq, k = key(ll);
      lastLL = ll;
      var body = document.createElement("div");
      body.className = "rm-pop";
      body.dir = "rtl";
      var nm = document.createElement("b");
      nm.textContent = names[k] || "…";
      var rt = document.createElement("span");
      function fill(s) {
        if (s === null || s === undefined) { rt.textContent = "…"; return; }
        var lv = levelOf(s);
        rt.innerHTML = '<i style="background:' + HEX[lv] + '"></i>' + window.WX.LABELS[lv] + " · " + shownOf(s) + " من 10";
      }
      fill(exact[k] ? exact[k][H] : shown ? scoreAt(at(shown, H), lat, lon) : null);
      body.appendChild(nm);
      body.appendChild(rt);
      if (pop && map.hasLayer(pop) && !fresh) pop.setContent(body);
      else {
        if (pop) pop.remove();
        pop = L.popup({ closeButton: false, autoPan: fresh, offset: [0, -4] }).setLatLng(ll).setContent(body).openOn(map);
      }
      if (!fresh) return;
      if (!exact[k]) window.WXData.load([{ lat: +lat.toFixed(2), lon: +lon.toFixed(2) }], DAYS, RATE_VARS).then(function (r) {
        exact[k] = r[0].hours.map(hourScore);
        if (n === seq) tap(ll, false);
      }, function () { if (n === seq && rt.textContent === "…") rt.textContent = "ما قدرنا نجيب التقييم هني"; });
      if (!names[k]) deps.osm("reverse?format=jsonv2&zoom=12&accept-language=ar&lat=" + lat.toFixed(3) + "&lon=" + lon.toFixed(3)).then(function (j) {
        var a = (j && j.address) || {};
        var near = a.village || a.town || a.city || a.hamlet || a.suburb || a.neighbourhood;
        var area = a.county || a.state_district || a.state;
        names[k] = near ? "قرب " + near : area ? "بر " + area : inKuwait(lat, lon) ? "بر الكويت" : "نقطة على الخريطة";
        if (n === seq) tap(ll, false);
      }, function () { names[k] = names[k] || "نقطة على الخريطة"; if (n === seq) tap(ll, false); });
    }
    function locate() {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(function (p) {
        var ll = [p.coords.latitude, p.coords.longitude];
        if (me) me.setLatLng(ll);
        else me = L.circleMarker(ll, { radius: 8, color: "#FFFFFF", weight: 3, fillColor: "#1E7BE6", fillOpacity: 1, interactive: false }).addTo(map);
      }, function () {}, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
    }
    function show() {
      if (!map) build();
      setupBar();
      setTimeout(function () { map.invalidateSize(); }, 30);
      locate();
      refresh();
    }
    return { show: show };
  }

  window.WXRateMap = { create: create, at: at, gridFor: gridFor, points: points, hourScore: hourScore, scoreAt: scoreAt, shownOf: shownOf, levelOf: levelOf, inKuwait: inKuwait, colourOf: colourOf, HEX: HEX };
})();
