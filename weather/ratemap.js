/* «التقييم» on the weather map (Abdullah, 11 Dec 2026): a real map of Kuwait you can zoom and drag,
   under a soft colour layer that says how good TONIGHT is for a kashta everywhere, by the same rule
   as the rest of the page (rate.js). Dark green ممتاز جداً, light green ممتاز, yellow نص ونص, light
   red غير مناسب, dark red غير مناسب أبداً. A tap anywhere gives the place's name and its score out
   of 10; a blue dot is where you are. A bar under the map picks the hour, from «الحين» to four
   days ahead; each hour is rated on its own, by the same rule as an hour on the page.
   The forecast is fetched for a grid of points every 0.25° (about 25 km, the European model's own grid) over Kuwait, each point
   rated hour by hour, and the scores are blended between the points, so there are no squares.
   Loaded by weather/app.js the first time «التقييم» is pressed. */
(function () {
  "use strict";
  var LA0 = 28.5, LO0 = 46.5, STEP = 0.25, NI = 8, NJ = 11;   /* 28.5 to 30.25, 46.5 to 49 */
  var CACHE = "kashta-wxrate3", FRESH = 60 * 60 * 1000;
  /* Only what the rating reads, so the request costs less. */
  var RATE_VARS = "temperature_2m,dew_point_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,visibility,cloud_cover";
  /* Kuwait's border with its islands and waters (OpenStreetMap, simplified). */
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
  /* The score blended between the four grid points around a spot. */
  function scoreAt(g, lat, lon) {
    var fi = (lat - LA0) / STEP, fj = (lon - LO0) / STEP;
    if (fi < 0 || fj < 0 || fi > NI - 1 || fj > NJ - 1) return null;
    var i = Math.min(NI - 2, Math.floor(fi)), j = Math.min(NJ - 2, Math.floor(fj)), a = fi - i, b = fj - j;
    var pts = [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]];
    var s = 0, w = 0;
    pts.forEach(function (p) { var v = g[p[0] * NJ + p[1]]; if (v !== null && v !== undefined) { s += v * p[2]; w += p[2]; } });
    return w ? s / w : null;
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
  /* The grid points that touch Kuwait (their own square or the next one), by index. Only these
     are fetched: the forecast counts each point. */
  function near(lat, lon) {
    for (var a = -1; a <= 1; a += 0.5) for (var b = -1; b <= 1; b += 0.5) if (inKuwait(lat + a * STEP, lon + b * STEP)) return true;
    return false;
  }
  function grid() {
    var pts = [];
    for (var i = 0; i < NI; i++) for (var j = 0; j < NJ; j++) {
      var lat = LA0 + i * STEP, lon = LO0 + j * STEP;
      if (near(lat, lon)) pts.push({ k: i * NJ + j, lat: +lat.toFixed(2), lon: +lon.toFixed(2) });
    }
    return pts;
  }
  function readCache() { try { return JSON.parse(localStorage.getItem(CACHE) || "null"); } catch (e) { return null; } }
  /* Each grid point's score for every hour from midnight today, five days; from this phone if
     fetched in the last hour. G[k][i] is point k at hour i. */
  function scores() {
    var day = today(), c = readCache();
    if (c && c.day === day && Date.now() - c.at < FRESH && Array.isArray(c.G)) return Promise.resolve(c.G);
    var pts = grid();
    return window.WXData.load(pts, DAYS, RATE_VARS).then(function (all) {
      var G = [];
      for (var n = 0; n < NI * NJ; n++) G.push(null);
      all.forEach(function (d, n) {
        G[pts[n].k] = d.hours.map(function (h) { var v = hourScore(h); return v === null ? null : Math.round(v * 10) / 10; });
      });
      try { localStorage.setItem(CACHE, JSON.stringify({ day: day, at: Date.now(), G: G })); } catch (e) {}
      return G;
    }, function (e) {
      if (c && c.day === day && Array.isArray(c.G)) return c.G;   /* no net: the last one today */
      throw e;
    });
  }
  function at(G, i) { return G.map(function (row) { return row ? (row[i] === undefined ? null : row[i]) : null; }); }

  /* The colour layer as a picture, row by row in the map's own projection, faded at the border. */
  function merc(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function unmerc(y) { return (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI; }
  var TOP = LA0 + (NI - 1) * STEP, RIGHT = LO0 + (NJ - 1) * STEP;
  function picture(g) {
    var W = 480, yT = merc(TOP), yB = merc(LA0), xs = (RIGHT - LO0) * Math.PI / 180;
    var H = Math.round(W * (yT - yB) / xs);
    var cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    var ctx = cv.getContext("2d"), img = ctx.createImageData(W, H), d = img.data;
    for (var r = 0; r < H; r++) {
      var lat = unmerc(yT - (yT - yB) * (r + 0.5) / H);
      for (var q = 0; q < W; q++) {
        var lon = LO0 + (RIGHT - LO0) * (q + 0.5) / W, s = scoreAt(g, lat, lon);
        if (s === null) continue;
        var c = colourOf(s), k = (r * W + q) * 4;
        d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    /* Keep Kuwait only, with a soft edge: a blurred shadow of the border as the mask. */
    var m = document.createElement("canvas");
    m.width = W; m.height = H;
    var mc = m.getContext("2d");
    mc.shadowColor = "#000"; mc.shadowBlur = 5; mc.shadowOffsetX = W;
    mc.beginPath();
    KW.forEach(function (p, n) {
      var x = (p[0] - LO0) / (RIGHT - LO0) * W - W, y = (yT - merc(p[1])) / (yT - yB) * H;
      if (n) mc.lineTo(x, y); else mc.moveTo(x, y);
    });
    mc.closePath();
    mc.fill();
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(m, 0, 0);
    return cv.toDataURL("image/png");
  }

  function create(box, bar, deps) {
    var L = deps.L, map = null, layer = null, me = null, pop = null, G = null, busy = false, seq = 0;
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
      map = L.map(mapEl, { zoomControl: true, minZoom: 6, maxZoom: 14, zoomSnap: 0.25, attributionControl: true });
      map.attributionControl.setPrefix("");
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 17, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Open-Meteo'
      }).addTo(map);
      map.fitBounds([[28.52, 46.55], [30.1, 48.45]], { padding: [4, 4] });
      map.on("click", function (e) { tap(e.latlng, true); });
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
    function redraw() {
      if (!G) return;
      var url = picture(at(G, H));
      if (layer) layer.setUrl(url);
      else layer = L.imageOverlay(url, [[LA0, LO0], [TOP, RIGHT]], { className: "rm-layer", interactive: false }).addTo(map);
      if (lastLL && pop && map.hasLayer(pop)) tap(lastLL, false);
    }
    function key(ll) { return ll.lat.toFixed(2) + "," + ll.lng.toFixed(2); }
    /* The popup: the place's name and its score at the hour on the bar. The score comes from the
       forecast for that exact spot (the same one the forecast page uses), and from the blended
       grid until that arrives. */
    function tap(ll, fresh) {
      var lat = ll.lat, lon = ll.lng, n = ++seq, k = key(ll);
      lastLL = ll;
      var out = !inKuwait(lat, lon);
      var body = document.createElement("div");
      body.className = "rm-pop";
      body.dir = "rtl";
      var nm = document.createElement("b");
      nm.textContent = names[k] || "…";
      var rt = document.createElement("span");
      function fill(s) {
        if (s === null || s === undefined) { rt.textContent = out ? "برا الكويت" : "ما فيه تقييم هني"; return; }
        var lv = levelOf(s);
        rt.innerHTML = '<i style="background:' + HEX[lv] + '"></i>' + window.WX.LABELS[lv] + " · " + shownOf(s) + " من 10";
      }
      fill(out ? null : exact[k] ? exact[k][H] : G ? scoreAt(at(G, H), lat, lon) : null);
      body.appendChild(nm);
      body.appendChild(rt);
      if (pop && map.hasLayer(pop) && !fresh) pop.setContent(body);
      else {
        if (pop) pop.remove();
        pop = L.popup({ closeButton: false, autoPan: fresh, offset: [0, -4] }).setLatLng(ll).setContent(body).openOn(map);
      }
      if (!fresh) return;
      if (!out && !exact[k]) window.WXData.load([{ lat: +lat.toFixed(2), lon: +lon.toFixed(2) }], DAYS, RATE_VARS).then(function (r) {
        exact[k] = r[0].hours.map(hourScore);
        if (n === seq) fill(exact[k][H]);
      }, function () {});
      if (!names[k]) deps.osm("reverse?format=jsonv2&zoom=12&accept-language=ar&lat=" + lat.toFixed(3) + "&lon=" + lon.toFixed(3)).then(function (j) {
        var a = (j && j.address) || {};
        var near = a.village || a.town || a.city || a.hamlet || a.suburb || a.neighbourhood;
        var area = a.county || a.state_district || a.state;
        names[k] = near ? "قرب " + near : area ? "بر " + area : out ? "نقطة على الخريطة" : "بر الكويت";
        if (n === seq) { nm.textContent = names[k]; pop.update(); }
      }, function () { if (n === seq) { nm.textContent = "نقطة على الخريطة"; pop.update(); } });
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
      if (busy) return;
      var c = readCache();
      if (G && c && c.day === today() && Date.now() - c.at < FRESH) { redraw(); return; }
      busy = true;
      if (!G) say("نجيب التقييم…");
      scores().then(function (res) {
        busy = false;
        G = res;
        say("");
        redraw();
      }, function () {
        busy = false;
        if (!G) say("ما قدرنا نجيب التقييم. شيك على النت وجرب مرة ثانية.");
      });
    }
    return { show: show };
  }

  window.WXRateMap = { create: create, at: at, hourScore: hourScore, scoreAt: scoreAt, shownOf: shownOf, levelOf: levelOf, inKuwait: inKuwait, colourOf: colourOf, HEX: HEX };
})();
