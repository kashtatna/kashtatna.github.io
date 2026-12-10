/* «خطط حق رحلتك»: a start, the places to go with the nights at each, and the way back. The page puts
   the places in the order with the shortest road distance (or keeps his own order), then lays the
   trip out day by day from the day they leave.

   Road distances and times come from OSRM's public server. A place out in the desert is joined to its
   nearest road in a straight line, and that part is counted at desert speed. When the server does not
   answer, distances are straight lines stretched a little for the roads, and the page says they are
   rough. Places are found with OpenStreetMap's search, in the Gulf and Jordan. */
(function (root) {
  "use strict";

  /* ---------- the sums, kept apart so they can be tested without a page ---------- */
  var DESERT_KMH = 30, ROUGH_STRETCH = 1.25, ROUGH_KMH = 90, LONG_DAY_MIN = 9 * 60, MAX_DEST = 12;

  /* Petrol, 95, in Kuwaiti dinars a litre: Kuwait 0.105; Saudi 2.33 riyals, about 0.19 dinar
     (unchanged through November 2026). Litres a kilometre: Abdullah's F-150, about 14.6 for 100 km.
     Then a fifth more for driving about in the desert. A leg is priced half by where it starts and
     half by where it ends: in Kuwait, or else at the Saudi price. */
  var FUEL_KW = 0.105, FUEL_SA = 0.19, L_PER_KM = 0.146, DESERT_EXTRA = 1.2;
  function inKuwait(p) { return p.lat >= 28.5 && p.lat <= 30.15 && p.lon >= 46.5 && p.lon <= 48.6; }
  function fuelKwd(a, b, km) {
    var price = ((inKuwait(a) ? FUEL_KW : FUEL_SA) + (inKuwait(b) ? FUEL_KW : FUEL_SA)) / 2;
    return km * L_PER_KM * price * DESERT_EXTRA;
  }

  /* "27.5357537, 36.4295523", "(27.53, 36.42)", or a Google Maps link with "@27.53,36.42". */
  function parseCoords(text) {
    var s = String(text || "").replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/،/g, ",").replace(/٫/g, ".");
    var m = s.match(/@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/) ||
      s.match(/(?:^|[^\d.\-])(-?\d{1,2}\.\d+)\s*[,\s]\s*(-?\d{1,3}\.\d+)(?![\d.])/);
    if (!m) return null;
    var lat = +m[1], lon = +m[2];
    if (!(lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180)) return null;
    return { lat: lat, lon: lon };
  }

  function haversine(a, b) {
    var R = 6371, t = Math.PI / 180;
    var dl = (b.lat - a.lat) * t, dn = (b.lon - a.lon) * t;
    var x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dn / 2) * Math.sin(dn / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }

  /* The distance and time between every two points: from the road server's table when it has one,
     otherwise rough. km[i][j], min[i][j], off[i][j] (the part with no road), rough[i][j]. */
  function matrix(points, table) {
    var n = points.length, km = [], min = [], off = [], rough = [];
    for (var i = 0; i < n; i++) {
      km.push([]); min.push([]); off.push([]); rough.push([]);
      for (var j = 0; j < n; j++) {
        var d = table && table.distances && table.distances[i] ? table.distances[i][j] : null;
        var s = table && table.durations && table.durations[i] ? table.durations[i][j] : null;
        if (i === j) { km[i].push(0); min[i].push(0); off[i].push(0); rough[i].push(false); continue; }
        if (d == null || s == null) {
          var k = haversine(points[i], points[j]) * ROUGH_STRETCH;
          km[i].push(k); min[i].push(k / ROUGH_KMH * 60); off[i].push(0); rough[i].push(true);
          continue;
        }
        var snap = ((table.sources[i] || {}).distance || 0) + ((table.destinations[j] || {}).distance || 0);
        var o = snap / 1000;
        km[i].push(d / 1000 + o);
        min[i].push(s / 60 + o / DESERT_KMH * 60);
        off[i].push(o);
        rough[i].push(false);
      }
    }
    return { km: km, min: min, off: off, rough: rough };
  }

  /* The order of the places (1..n) between the start (0) and the end (n + 1) with the least
     distance in all: every order is tried, which is quick up to a dozen places.

     A place put in twice is one on the way there and one on the way back. «groups» lists such
     places: the node numbers of each one's copies, in the order they were added. The copies keep
     that order, so each keeps its own nights; and the place farthest from the start (of the rest)
     comes between the first and the last copy, so the trip goes out past it and comes back past it.
     When nothing else is farther, the copies are only kept apart. */
  function bestOrder(n, km, groups) {
    if (n <= 1) return n ? [1] : [];
    groups = (groups || []).filter(function (g) { return g.length > 1; });
    var groupOf = {}, prev = {}, needFirst = {}, needFar = {};
    groups.forEach(function (g, gi) {
      g.forEach(function (x, k) { groupOf[x] = gi; if (k) prev[x] = g[k - 1]; });
      var far = -1;
      for (var x = 1; x <= n; x++) {
        if (groupOf[x] === gi) continue;
        if (far < 0 || km[0][x] > km[0][far]) far = x;
      }
      if (far > 0 && km[0][far] > km[0][g[0]]) {
        needFirst[far] = (needFirst[far] || []).concat([g[0]]);
        needFar[g[g.length - 1]] = (needFar[g[g.length - 1]] || []).concat([far]);
      }
    });
    function bit(x) { return 1 << (x - 1); }
    function canAdd(mask, j, k, apart) {
      if (prev[k] && !(mask & bit(prev[k]))) return false;
      var a = needFirst[k] || [], b = needFar[k] || [], i;
      for (i = 0; i < a.length; i++) if (!(mask & bit(a[i]))) return false;
      for (i = 0; i < b.length; i++) if (!(mask & bit(b[i]))) return false;
      if (apart && j > 0 && groupOf[j] !== undefined && groupOf[j] === groupOf[k]) return false;
      return true;
    }
    function solve(apart) {
      var FULL = (1 << n) - 1, INF = 1e15;
      var dp = new Array((FULL + 1) * n), from = new Array((FULL + 1) * n);
      for (var x = 0; x < dp.length; x++) dp[x] = INF;
      for (var j = 0; j < n; j++) if (canAdd(0, 0, j + 1, apart)) dp[(1 << j) * n + j] = km[0][j + 1];
      for (var mask = 1; mask <= FULL; mask++) {
        for (j = 0; j < n; j++) {
          var v = dp[mask * n + j];
          if (!(mask & (1 << j)) || v >= INF) continue;
          for (var k = 0; k < n; k++) {
            if (mask & (1 << k) || !canAdd(mask, j + 1, k + 1, apart)) continue;
            var nm = mask | (1 << k), c = v + km[j + 1][k + 1];
            if (c < dp[nm * n + k]) { dp[nm * n + k] = c; from[nm * n + k] = j; }
          }
        }
      }
      var best = INF, last = -1;
      for (j = 0; j < n; j++) {
        var t = dp[FULL * n + j] + km[j + 1][n + 1];
        if (t < best) { best = t; last = j; }
      }
      if (last < 0) return null;
      var order = [], m2 = FULL;
      while (last >= 0 && m2) {
        order.unshift(last + 1);
        var p = from[m2 * n + last];
        m2 &= ~(1 << last);
        last = m2 ? p : -1;
      }
      return order;
    }
    function valid(o) {
      var mask = 0;
      for (var i = 0; i < o.length; i++) {
        if (!canAdd(mask, i ? o[i - 1] : 0, o[i], true)) return false;
        mask |= bit(o[i]);
      }
      return true;
    }
    function cost(o) {
      var c = km[0][o[0]] + km[o[o.length - 1]][n + 1];
      for (var i = 1; i < o.length; i++) c += km[o[i - 1]][o[i]];
      return c;
    }
    /* Copies side by side only when there is no other way, like a place put in twice and nothing else. */
    var order = solve(true) || solve(false);
    /* A round trip can go either way for about the same distance: then start with the nearer place. */
    var back = order.slice().reverse();
    if (km[0][back[0]] < km[0][order[0]] && cost(back) <= cost(order) * 1.005 && valid(back)) return back;
    return order;
  }

  /* Day by day. The day they leave is day 0. A place with nights keeps them there that many nights,
     and they drive on the morning after; a place with none is a stop on the way, the same day.
     route: point indices from start to end. Each day: { drives: [{a, b, km, min, off, rough}], sleep }. */
  function schedule(route, nights, mx) {
    var days = [{ drives: [], sleep: null }], t = 0;
    for (var i = 1; i < route.length; i++) {
      var a = route[i - 1], b = route[i];
      days[t].drives.push({ a: a, b: b, km: mx.km[a][b], min: mx.min[a][b], off: mx.off[a][b], rough: mx.rough[a][b] });
      if (i === route.length - 1) break;
      var n = nights[b] || 0;
      for (var k = 0; k < n; k++) {
        days[t].sleep = b;
        t++;
        days[t] = { drives: [], sleep: null };
      }
    }
    return days;
  }

  var Core = { parseCoords: parseCoords, haversine: haversine, matrix: matrix, bestOrder: bestOrder, schedule: schedule, fuelKwd: fuelKwd };
  if (typeof module !== "undefined" && module.exports) { module.exports = Core; return; }

  /* ---------- the page ---------- */
  var doc = root.document;
  function $(id) { return doc.getElementById(id); }
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function lsGet(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); } catch (e) {} }

  var KEY = "kashta-plan";
  var OSM = "https://nominatim.openstreetmap.org/";
  var OSRM = "https://router.project-osrm.org/";
  var COUNTRIES = "kw,sa,ae,qa,bh,om,jo";
  var KUWAIT = { name: "الكويت", lat: 29.3759, lon: 47.9774 };
  var DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  /* The camping spots of «حالة الجو», for picking quickly. */
  var SPOTS = [
    { name: "السالمي", lat: 29.4411, lon: 47.3282 }, { name: "الوفرة", lat: 28.6392, lon: 47.9306 },
    { name: "الصبية", lat: 29.60, lon: 47.90 }, { name: "الضباعية", lat: 28.9409, lon: 48.1959 },
    { name: "الخيران", lat: 28.65, lon: 48.30 }, { name: "العبدلي", lat: 29.95, lon: 47.75 },
    { name: "مشذوبة", lat: 26.75, lon: 45.35 }, { name: "الزلفي", lat: 26.30, lon: 44.80 },
    { name: "حايل", lat: 27.50, lon: 41.50 }, { name: "الدهناء", lat: 25.85, lon: 47.95 },
    { name: "العلا", lat: 26.61, lon: 37.92 }, { name: "تبوك", lat: 28.40, lon: 36.57 }
  ];

  function kNow() { return new Date(Date.now() + 3 * 3600 * 1000); }
  function isoDay(d) { return d.toISOString().slice(0, 10); }
  function addDays(iso, n) { var d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return isoDay(d); }
  function daysBetween(a, b) { return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5); }
  function nextThursday() {
    var d = kNow(), dow = d.getUTCDay();
    return addDays(isoDay(d), (4 - dow + 7) % 7);
  }
  function dateLabel(iso) {
    var d = new Date(iso + "T00:00:00Z");
    return DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()];
  }
  function nightsWord(n) {
    return n === 0 ? "بدون نوم" : n === 1 ? "ليلة" : n === 2 ? "ليلتين" : n <= 10 ? n + " ليالي" : n + " ليلة";
  }
  function daysWord(n) { return n === 1 ? "يوم واحد" : n === 2 ? "يومين" : n <= 10 ? n + " أيام" : n + " يوم"; }
  function kmText(k) { return Math.round(k).toLocaleString("en-US") + " كيلو"; }
  function timeText(m) {
    m = Math.round(m / 15) * 15;
    var h = Math.floor(m / 60), r = m % 60;
    var hs = h === 0 ? "" : h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? h + " ساعات" : h + " ساعة";
    if (!r) return hs || "ربع ساعة";
    var rs = r === 15 ? "ربع" : r === 30 ? "نص" : "إلا ربع";
    if (r === 45) {
      h += 1;
      hs = h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? h + " ساعات" : h + " ساعة";
      return hs + " إلا ربع";
    }
    return hs ? hs + " و" + rs : rs + " ساعة";
  }
  function round4(v) { return Math.round(v * 1e4) / 1e4; }
  function pointOk(p) { return p && typeof p.name === "string" && isFinite(p.lat) && isFinite(p.lon); }
  function clean(p) { return { name: String(p.name).slice(0, 40), lat: round4(+p.lat), lon: round4(+p.lon) }; }

  /* ---------- the trips: many kept on this phone; one opened from a shared link is only shown ---------- */
  var TRIPS_KEY = "kashta-plans";
  function freshPlan() { return { start: KUWAIT, same: true, end: null, date: nextThursday(), dests: [], lock: false }; }
  var P = freshPlan();
  var MODE = "list";        /* "list", "edit" (his own trip), or "view" (a trip from someone's link) */
  var TRIP = null;          /* the trip being edited: { id, n: name, a: name is automatic, t: last edit, p: the plan, km, days } */
  var SHARED = null;        /* a trip from a link: { n, w: who sent it } */
  var TRIPS = [];

  function unpack(raw) {
    var p = freshPlan();
    if (!raw || typeof raw !== "object") return p;
    if (Array.isArray(raw.s) && pointOk({ name: raw.s[0], lat: raw.s[1], lon: raw.s[2] })) p.start = clean({ name: raw.s[0], lat: raw.s[1], lon: raw.s[2] });
    p.same = !Array.isArray(raw.e);
    if (!p.same && pointOk({ name: raw.e[0], lat: raw.e[1], lon: raw.e[2] })) p.end = clean({ name: raw.e[0], lat: raw.e[1], lon: raw.e[2] });
    if (typeof raw.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.d)) p.date = raw.d;
    if (Array.isArray(raw.x)) {
      p.dests = raw.x.filter(function (x) { return Array.isArray(x) && pointOk({ name: x[0], lat: x[1], lon: x[2] }); })
        .slice(0, MAX_DEST).map(function (x) {
          var q = clean({ name: x[0], lat: x[1], lon: x[2] });
          q.nights = Math.max(0, Math.min(30, Math.round(+x[3] || 0)));
          return q;
        });
    }
    p.lock = !!raw.l;
    return p;
  }
  function packed(p) {
    p = p || P;
    return {
      s: [p.start.name, p.start.lat, p.start.lon],
      e: p.same || !p.end ? null : [p.end.name, p.end.lat, p.end.lon],
      d: p.date,
      x: p.dests.map(function (q) { return [q.name, q.lat, q.lon, q.nights]; }),
      l: p.lock ? 1 : 0
    };
  }
  function cleanName(v) { return String(v || "").replace(/\s+/g, " ").trim().slice(0, 40); }
  /* «رحلة الزلفي», «رحلة الزلفي وتبوك», «رحلة الزلفي وتبوك وغيرها». */
  function autoName(p) {
    var d = p.dests;
    if (!d.length) return "رحلة جديدة";
    return "رحلة " + d[0].name + (d.length > 1 ? " و" + d[1].name : "") + (d.length > 2 ? " وغيرها" : "");
  }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function loadTrips() {
    var list = null;
    try { list = JSON.parse(lsGet(TRIPS_KEY) || "null"); } catch (e) { list = null; }
    if (!Array.isArray(list)) {
      list = [];
      /* Before 9 Dec 2026 the page kept one plan only: it becomes the first trip in the list. */
      var old = null;
      try { old = JSON.parse(lsGet("kashta-plan") || "null"); } catch (e) { old = null; }
      if (old && Array.isArray(old.x) && old.x.length) {
        var p = unpack(old);
        list.push({ id: newId(), n: autoName(p), a: 1, t: Date.now(), p: packed(p) });
      }
      TRIPS = list;
      saveTrips();
      try { root.localStorage.removeItem("kashta-plan"); } catch (e) {}
    }
    TRIPS = list.filter(function (t) { return t && typeof t.id === "string" && t.p && typeof t.p === "object"; });
  }
  function saveTrips() { lsSet(TRIPS_KEY, JSON.stringify(TRIPS)); }
  function tripById(id) { for (var i = 0; i < TRIPS.length; i++) if (TRIPS[i].id === id) return TRIPS[i]; return null; }

  /* A new trip goes in the list once it has a place to go, or a name of his own. */
  function savePlan() {
    if (MODE !== "edit" || !TRIP) return;
    TRIP.p = packed();
    if (TRIP.a) TRIP.n = autoName(P);
    TRIP.t = Date.now();
    if (!tripById(TRIP.id)) {
      if (!P.dests.length && TRIP.a) return;
      TRIPS.unshift(TRIP);
      try { root.history.replaceState(null, "", root.location.pathname + root.location.search + "#t=" + TRIP.id); } catch (e) {}
    }
    saveTrips();
    $("tbTitle").textContent = TRIP.n;
    if (TRIP.a) $("tripName").placeholder = TRIP.n;
  }
  function saveStats(km, days) {
    if (MODE !== "edit" || !TRIP || !tripById(TRIP.id)) return;
    if (TRIP.km === Math.round(km) && TRIP.days === days) return;
    TRIP.km = Math.round(km);
    TRIP.days = days;
    saveTrips();
  }
  function shareLink() {
    var data = packed();
    data.n = TRIP ? TRIP.n : autoName(P);
    var me = cleanName(lsGet("kashta-group-name"));
    if (me) data.w = me;
    var b64 = root.btoa(unescape(encodeURIComponent(JSON.stringify(data))));
    return root.location.origin + root.location.pathname + "#p=" + b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function readLink(hash) {
    var h = hash.match(/^#p=([A-Za-z0-9_-]+)/);
    if (!h) return null;
    try {
      var b64 = h[1].replace(/-/g, "+").replace(/_/g, "/");
      var raw = JSON.parse(decodeURIComponent(escape(root.atob(b64))));
      return raw && typeof raw === "object" ? raw : null;
    } catch (e) { return null; }
  }

  /* ---------- toast, with an optional button (like «تراجع») ---------- */
  var toastTimer = 0;
  function toast(msg, action, onAction) {
    var t = $("toast");
    t.textContent = "";
    t.appendChild(el("span", null, msg));
    if (action) {
      var b = el("button", "tact", action);
      b.type = "button";
      b.addEventListener("click", function () { t.hidden = true; clearTimeout(toastTimer); onAction(); });
      t.appendChild(b);
    }
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, action ? 6000 : 4000);
  }

  /* ---------- OpenStreetMap search, at most one ask a second ---------- */
  var lastOsm = 0;
  function getJSON(url) {
    return root.fetch(url, { headers: { Accept: "application/json" } }).then(function (r) {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    });
  }
  function osm(path) {
    var wait = Math.max(0, lastOsm + 1100 - Date.now());
    lastOsm = Date.now() + wait;
    return new Promise(function (ok) { setTimeout(ok, wait); }).then(function () { return getJSON(OSM + path); });
  }
  function nearName(pt) {
    return osm("reverse?format=jsonv2&zoom=12&accept-language=ar&lat=" + pt.lat + "&lon=" + pt.lon).then(function (j) {
      var a = (j && j.address) || {};
      var near = a.village || a.town || a.city || a.hamlet || a.suburb;
      var area = a.county || a.state_district || a.state;
      return near ? "قرب " + near : area ? "بر " + area : "";
    });
  }

  /* ---------- picking a place ---------- */
  var pickFor = null;   /* "start", "end", or "dest" */
  var pickPt = null;    /* a pasted point waiting for its name */
  var nameTouched = false;
  function savedPlaces() {
    try {
      var list = JSON.parse(lsGet("wxSaved") || "[]");
      return (Array.isArray(list) ? list : []).filter(pointOk).map(clean);
    } catch (e) { return []; }
  }
  function openPick(forWhat) {
    pickFor = forWhat;
    pickPt = null;
    $("pickTitle").textContent = forWhat === "start" ? "مكان الانطلاق" : forWhat === "end" ? "مكان الرجعة" : "أضف وجهة";
    $("pickQ").value = "";
    $("pickResults").textContent = "";
    $("pickResults").hidden = true;
    $("pickName").hidden = true;
    var q = $("pickQuick");
    q.textContent = "";
    var mine = savedPlaces(), list = [];
    if (forWhat !== "dest") list.push(KUWAIT);
    list = list.concat(mine, SPOTS);
    var seen = {};
    list.forEach(function (p) {
      var k = p.name + p.lat + p.lon;
      if (seen[k]) return;
      seen[k] = true;
      var b = el("button", "chip", p.name);
      b.type = "button";
      b.addEventListener("click", function () { choose(p); });
      q.appendChild(b);
    });
    $("pickSheet").hidden = false;
    doc.documentElement.classList.add("noscroll");
    setTimeout(function () { try { $("pickQ").focus(); } catch (e) {} }, 50);
  }
  function closePick() {
    $("pickSheet").hidden = true;
    doc.documentElement.classList.remove("noscroll");
    pickFor = null;
  }
  function choose(p) {
    p = clean(p);
    if (pickFor === "start") P.start = p;
    else if (pickFor === "end") P.end = p;
    else if (pickFor === "dest") {
      if (P.dests.length >= MAX_DEST) { toast("الحد " + MAX_DEST + " وجهات."); return; }
      p.nights = 1;
      P.dests.push(p);
    }
    closePick();
    changed();
  }
  function search() {
    var text = $("pickQ").value.trim();
    if (!text) return;
    var c = parseCoords(text);
    var box = $("pickResults");
    if (c) {
      /* A pasted point: suggest a name from the nearest place, and let him change it. */
      box.hidden = true;
      pickPt = { lat: c.lat, lon: c.lon };
      nameTouched = false;
      $("pickName").hidden = false;
      $("pickNameIn").value = "نقطة";
      var pt = pickPt;
      nearName(pt).then(function (n) {
        if (n && pickPt === pt && !nameTouched) $("pickNameIn").value = n;
      }, function () {});
      setTimeout(function () { try { $("pickNameIn").select(); } catch (e) {} }, 30);
      return;
    }
    $("pickName").hidden = true;
    box.hidden = false;
    box.textContent = "";
    box.appendChild(el("p", "note", "ندور…"));
    osm("search?format=jsonv2&limit=6&countrycodes=" + COUNTRIES + "&accept-language=ar&q=" + encodeURIComponent(text)).then(function (list) {
      box.textContent = "";
      list = Array.isArray(list) ? list : [];
      if (!list.length) {
        box.appendChild(el("p", "note", "ما لقيت شي. جرب اسم ثاني، أو الصق إحداثية من خرايط قوقل."));
        return;
      }
      list.forEach(function (x) {
        var parts = String(x.display_name || "").split(/,\s*/);
        var name = x.name || parts[0] || text;
        var b = el("button", "result");
        b.type = "button";
        b.appendChild(el("strong", null, name));
        b.appendChild(el("span", null, parts.slice(1, 3).join("، ")));
        b.addEventListener("click", function () { choose({ name: name, lat: +x.lat, lon: +x.lon }); });
        box.appendChild(b);
      });
    }, function () {
      box.textContent = "";
      box.appendChild(el("p", "note", "ما قدرت أدوّر. شيك على النت وجرب مرة ثانية."));
    });
  }

  /* ---------- the list of places ---------- */
  function placeBtn(btn, p, empty) {
    btn.textContent = "";
    btn.appendChild(el("span", "pname", p ? p.name : empty));
    btn.appendChild(el("span", "pchange", p ? "غيّر" : "اختار"));
  }
  function stepper(p) {
    var box = el("div", "stepper");
    var minus = el("button", null, "−"), plus = el("button", null, "+"), val = el("span", "nval", nightsWord(p.nights));
    minus.type = plus.type = "button";
    minus.setAttribute("aria-label", "ليلة أقل بـ" + p.name);
    plus.setAttribute("aria-label", "ليلة زيادة بـ" + p.name);
    minus.disabled = p.nights <= 0;
    minus.addEventListener("click", function () { if (p.nights > 0) { p.nights--; changed(); } });
    plus.addEventListener("click", function () { if (p.nights < 30) { p.nights++; changed(); } });
    box.appendChild(minus); box.appendChild(val); box.appendChild(plus);
    return box;
  }
  function drawDests() {
    var ul = $("destList");
    ul.textContent = "";
    P.dests.forEach(function (p, i) {
      var li = el("li", "dest");
      var top = el("div", "drow");
      var num = el("span", "num", String(i + 1));
      var name = el("input", "dname");
      name.type = "text";
      name.value = p.name;
      name.maxLength = 40;
      name.setAttribute("aria-label", "اسم الوجهة " + (i + 1));
      name.addEventListener("change", function () {
        var v = name.value.replace(/\s+/g, " ").trim();
        if (v) p.name = v.slice(0, 40); else name.value = p.name;
        changed(true);
      });
      var del = el("button", "del", "×");
      del.type = "button";
      del.setAttribute("aria-label", "شيل " + p.name);
      del.addEventListener("click", function () { P.dests.splice(P.dests.indexOf(p), 1); changed(); });
      top.appendChild(num); top.appendChild(name); top.appendChild(del);
      li.appendChild(top);
      var bottom = el("div", "drow2");
      bottom.appendChild(stepper(p));
      if (P.lock) {
        var mv = el("span", "moves");
        var up = el("button", null, "↑"), down = el("button", null, "↓");
        up.type = down.type = "button";
        up.setAttribute("aria-label", "طلّع " + p.name + " فوق");
        down.setAttribute("aria-label", "نزّل " + p.name + " تحت");
        up.disabled = i === 0;
        down.disabled = i === P.dests.length - 1;
        up.addEventListener("click", function () { move(p, -1); });
        down.addEventListener("click", function () { move(p, 1); });
        mv.appendChild(up); mv.appendChild(down);
        bottom.appendChild(mv);
      }
      li.appendChild(bottom);
      ul.appendChild(li);
    });
    $("destEmpty").hidden = P.dests.length > 0;
    $("addDest").disabled = P.dests.length >= MAX_DEST;
  }
  function move(p, by) {
    var i = P.dests.indexOf(p), j = i + by;
    if (j < 0 || j >= P.dests.length) return;
    P.dests[i] = P.dests[j];
    P.dests[j] = p;
    changed();
  }
  function drawTop() {
    placeBtn($("startBtn"), P.start, "اختار مكان الانطلاق");
    $("sameEnd").checked = P.same;
    $("endRow").hidden = P.same;
    placeBtn($("endBtn"), P.end, "اختار مكان الرجعة");
    $("date").value = P.date;
    $("modeAuto").setAttribute("aria-pressed", String(!P.lock));
    $("modeLock").setAttribute("aria-pressed", String(P.lock));
  }

  /* ---------- working out the plan ---------- */
  var tableCache = {}, routeCache = {}, planTimer = 0, planSeq = 0;
  function points() {
    var end = P.same ? P.start : P.end;
    return [P.start].concat(P.dests, end ? [end] : []);
  }
  /* Places put in more than once: copies less than a kilometre apart, by node number (1..n). */
  function sameGroups() {
    var groups = [], seen = {};
    P.dests.forEach(function (p, i) {
      if (seen[i]) return;
      var g = [i + 1];
      for (var j = i + 1; j < P.dests.length; j++) {
        if (!seen[j] && haversine(p, P.dests[j]) < 1) { g.push(j + 1); seen[j] = true; }
      }
      if (g.length > 1) groups.push(g);
    });
    return groups;
  }
  function coordsOf(list) { return list.map(function (p) { return p.lon + "," + p.lat; }).join(";"); }
  function fetchTable(list) {
    var key = coordsOf(list);
    if (tableCache[key]) return Promise.resolve(tableCache[key]);
    return getJSON(OSRM + "table/v1/driving/" + key + "?annotations=distance,duration").then(function (j) {
      if (!j || j.code !== "Ok") throw new Error("table");
      tableCache[key] = j;
      return j;
    });
  }
  function fetchRoute(list) {
    var key = coordsOf(list);
    if (routeCache[key]) return Promise.resolve(routeCache[key]);
    return getJSON(OSRM + "route/v1/driving/" + key + "?overview=simplified&geometries=geojson").then(function (j) {
      if (!j || j.code !== "Ok" || !j.routes || !j.routes[0]) throw new Error("route");
      routeCache[key] = j.routes[0].geometry.coordinates;
      return routeCache[key];
    });
  }
  function changed(nameOnly) {
    savePlan();
    drawTop();
    drawDests();
    clearTimeout(planTimer);
    planTimer = setTimeout(work, nameOnly ? 0 : 300);
  }
  function work() {
    var pts = points();
    var out = $("result");
    if (!P.dests.length || pts.length < 3) {
      out.hidden = true;
      return;
    }
    var seq = ++planSeq;
    out.hidden = false;
    if (!out.firstChild) out.appendChild(el("p", "note", "أحسب…"));
    fetchTable(pts).then(function (t) { return t; }, function () { return null; }).then(function (table) {
      if (seq !== planSeq) return;
      var mx = matrix(pts, table);
      var n = P.dests.length;
      var order = P.lock ? P.dests.map(function (p, i) { return i + 1; }) : bestOrder(n, mx.km, sameGroups());
      var route = [0].concat(order, [n + 1]);
      var nights = {};
      P.dests.forEach(function (p, i) { nights[i + 1] = p.nights; });
      var days = schedule(route, nights, mx);
      drawPlan(pts, route, days, !table);
      if (!P.lock && order.some(function (v, i) { return v !== i + 1; })) {
        P.dests = order.map(function (i) { return pts[i]; });
        savePlan();
        drawDests();
      }
    });
  }

  /* ---------- drawing the plan ---------- */
  function weatherLink(p, dayIdx) {
    var start = addDays(P.date, dayIdx), ahead = daysBetween(isoDay(kNow()), start);
    if (ahead < 0 || ahead > 14) return null;
    var a = el("a", "wx", "حالة الجو");
    a.target = "_blank";
    a.rel = "noopener";
    a.href = "weather/?lat=" + p.lat + "&lon=" + p.lon + "&name=" + encodeURIComponent(p.name) + "&from=" + start + "&nights=" + (p.nights || 0);
    return a;
  }
  /* «برد شديد بالليل» under a night of the trip when المحسوسة there gets to 5 or less, 5 in the
     evening to 6 in the morning (Abdullah, 10 Dec 2026). Only nights the forecast reaches; nothing
     without the net. Forecasts are kept for half an hour so editing the plan does not ask again. */
  var COLD = {}, COLD_MS = 30 * 60 * 1000;
  function coldMarks(list) {
    var W = root.WX, D = root.WXData;
    list = list.filter(function (c) { return c.ahead >= 0 && c.ahead <= 14; });
    if (!W || !D || !W.severeCold || !list.length) return;
    function key(p) { return p.lat + "," + p.lon; }
    function mark() {
      var hr = kNow().getUTCHours();
      list.forEach(function (c) {
        var got = COLD[key(c.p)];
        if (!got || !got.data || !c.li.isConnected) return;
        var a = c.ahead * 24 + 17, b = a + 13;
        if (c.ahead === 0) a = Math.max(a, hr);
        var h = got.data.hours.slice(a, b + 1);
        if (h.length && W.severeCold(h)) c.li.appendChild(el("p", "f-severe", "برد شديد بالليل، " + W.SEVERE_TIP));
      });
    }
    var need = [], seen = {};
    list.forEach(function (c) {
      var k = key(c.p), got = COLD[k];
      if (seen[k] || (got && Date.now() - got.at < COLD_MS)) return;
      seen[k] = 1;
      need.push({ lat: c.p.lat, lon: c.p.lon, k: k });
    });
    if (!need.length) { mark(); return; }
    D.load(need).then(function (res) {
      need.forEach(function (p, i) { COLD[p.k] = { at: Date.now(), data: res[i] }; });
      mark();
    }, function () {});
  }
  /* One Google Maps link for each leg, from one place straight to the next, with no stops in between. */
  function gmapsLinks(pts, route) {
    var ll = function (p) { return p.lat + "," + p.lon; }, out = [];
    for (var i = 1; i < route.length; i++) {
      var a = pts[route[i - 1]], b = pts[route[i]];
      out.push({ url: "https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=" + ll(a) + "&destination=" + ll(b), from: a.name, to: b.name });
    }
    return out;
  }
  function drawPlan(pts, route, days, rough) {
    var out = $("result");
    out.textContent = "";
    var totalKm = 0, totalMin = 0, fuel = 0, anyRough = rough;
    days.forEach(function (d) {
      d.drives.forEach(function (x) {
        totalKm += x.km; totalMin += x.min; fuel += fuelKwd(pts[x.a], pts[x.b], x.km);
        if (x.rough) anyRough = true;
      });
    });

    var sum = el("section", "card summary");
    sum.appendChild(el("h2", null, "الخطة"));
    sum.appendChild(el("p", "big", daysWord(days.length) + "، " + kmText(totalKm) + "، حوالي " + timeText(totalMin) + " سواقة، " +
      Math.max(1, Math.round(fuel)) + " دينار بانزين تقريباً"));
    sum.appendChild(el("p", "order", (P.lock ? "ترتيبك: " : "أحسن ترتيب: ") + route.map(function (i) { return pts[i].name; }).join(" ← ")));
    if (anyRough) sum.appendChild(el("p", "note", "المسافات تقريبية، لأن حساب الشوارع ما رد. اسحب الصفحة لتحت بعد شوي علشان تتحدّث."));
    out.appendChild(sum);
    saveStats(totalKm, days.length);

    var list = el("ol", "days"), colds = [];
    days.forEach(function (d, t) {
      var li = el("li", "day");
      var iso = addDays(P.date, t);
      var head = el("div", "dhead");
      head.appendChild(el("span", "dnum", "اليوم " + (t + 1)));
      head.appendChild(el("span", "ddate", dateLabel(iso)));
      li.appendChild(head);
      var mins = 0;
      d.drives.forEach(function (x) {
        mins += x.min;
        var row = el("div", "drive");
        row.appendChild(el("span", "dtext", "من " + pts[x.a].name + " إلى " + pts[x.b].name + "، " + kmText(x.km) + "، حوالي " + timeText(x.min)));
        if (x.off >= 2) row.appendChild(el("span", "dnote", "منها " + kmText(x.off) + " بدون طريق"));
        li.appendChild(row);
        var bi = x.b;
        if (bi > 0 && bi <= P.dests.length) {
          var w = weatherLink(pts[bi], t);
          if (w) li.appendChild(w);
        }
      });
      if (mins > LONG_DAY_MIN) li.appendChild(el("p", "warn", "سواقة طويلة. فكروا توقفون ليلة بالنص."));
      if (d.sleep != null) li.appendChild(el("p", "sleep", (d.drives.length ? "تنامون بـ" : "بـ") + pts[d.sleep].name));
      if (d.sleep != null && d.sleep > 0 && d.sleep <= P.dests.length) colds.push({ li: li, p: pts[d.sleep], ahead: daysBetween(isoDay(kNow()), iso) });
      else if (t === days.length - 1) li.appendChild(el("p", "sleep", "توصلون " + pts[route[route.length - 1]].name));
      list.appendChild(li);
    });
    out.appendChild(list);
    coldMarks(colds);

    var acts = el("section", "card acts");
    gmapsLinks(pts, route).forEach(function (g, i, all) {
      var a = el("a", "btn", "خرايط قوقل: من " + g.from + " إلى " + g.to);
      a.href = g.url;
      a.target = "_blank";
      a.rel = "noopener";
      acts.appendChild(a);
    });
    if (MODE === "edit") {
      var sh = el("button", "btn ghost", "شارك الخطة");
      sh.type = "button";
      sh.addEventListener("click", share);
      acts.appendChild(sh);
    }
    out.appendChild(acts);

    var mapBox = el("section", "card mapcard");
    var m = el("div", "map");
    m.id = "planMap";
    mapBox.appendChild(m);
    out.appendChild(mapBox);
    drawMap(pts, route);
  }

  /* ---------- the map ---------- */
  var leaflet = null, map = null;
  function loadLeaflet() {
    if (root.L) return Promise.resolve(root.L);
    if (leaflet) return leaflet;
    leaflet = new Promise(function (ok, bad) {
      var css = doc.createElement("link");
      css.rel = "stylesheet";
      css.href = "weather/vendor/leaflet.css?v=1.9.4";
      doc.head.appendChild(css);
      var js = doc.createElement("script");
      js.src = "weather/vendor/leaflet.js?v=1.9.4";
      js.onload = function () { ok(root.L); };
      js.onerror = function () { leaflet = null; bad(new Error("leaflet")); };
      doc.head.appendChild(js);
    });
    return leaflet;
  }
  function drawMap(pts, route) {
    var seq = route.map(function (i) { return pts[i]; });
    loadLeaflet().then(function (L) {
      var box = $("planMap");
      if (!box) return;
      if (map) { map.remove(); map = null; }
      map = L.map(box, { zoomControl: true, attributionControl: true });
      map.attributionControl.setPrefix("");
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 17, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      var ll = seq.map(function (p) { return [p.lat, p.lon]; });
      map.fitBounds(L.latLngBounds(ll).pad(0.15));
      var line = L.polyline(ll, { color: "#0E6B5B", weight: 3, opacity: 0.5, dashArray: "6 8" }).addTo(map);
      route.forEach(function (idx, k) {
        if (k === route.length - 1 && P.same) return;
        var label = k === 0 ? "ب" : k === route.length - 1 ? "ن" : String(k);
        L.marker([pts[idx].lat, pts[idx].lon], {
          icon: L.divIcon({ className: "pin", html: "<span>" + label + "</span>", iconSize: [28, 28], iconAnchor: [14, 14] }),
          title: pts[idx].name
        }).addTo(map);
      });
      fetchRoute(seq).then(function (coords) {
        if (!map || !doc.body.contains(box)) return;
        line.remove();
        L.polyline(coords.map(function (c) { return [c[1], c[0]]; }), { color: "#0E6B5B", weight: 4, opacity: 0.85 }).addTo(map);
      }, function () {});
    }, function () {
      var box = $("planMap");
      if (box) box.parentNode.hidden = true;
    });
  }

  /* ---------- sharing ---------- */
  function share() {
    var url = shareLink();
    function copied() { toast("نسخت لنك الخطة."); }
    function copy() {
      if (root.navigator.clipboard && root.navigator.clipboard.writeText) root.navigator.clipboard.writeText(url).then(copied, fallback);
      else fallback();
    }
    function fallback() {
      var t = el("textarea");
      t.value = url; t.style.position = "fixed"; t.style.opacity = "0";
      doc.body.appendChild(t); t.select();
      try { doc.execCommand("copy"); copied(); } catch (e) { toast(url); }
      doc.body.removeChild(t);
    }
    if (root.navigator.share) root.navigator.share({ url: url }).catch(function (e) { if (!e || e.name !== "AbortError") copy(); });
    else copy();
  }

  /* ---------- wiring ---------- */
  function wire() {
    $("startBtn").addEventListener("click", function () { openPick("start"); });
    $("endBtn").addEventListener("click", function () { openPick("end"); });
    $("addDest").addEventListener("click", function () { openPick("dest"); });
    $("sameEnd").addEventListener("change", function () {
      P.same = this.checked;
      if (!P.same && !P.end) { changed(); openPick("end"); return; }
      changed();
    });
    $("date").addEventListener("change", function () {
      if (/^\d{4}-\d{2}-\d{2}$/.test(this.value)) { P.date = this.value; changed(); }
      else this.value = P.date;
    });
    /* «رتّبهم تلقائي» puts the list itself in the shortest order, and keeps it so as places are
       added; «ثبّت ترتيبي» keeps the list as it is, with arrows to move places. */
    $("modeAuto").addEventListener("click", function () { if (P.lock) { P.lock = false; changed(); } });
    $("modeLock").addEventListener("click", function () { if (!P.lock) { P.lock = true; changed(); } });
    $("pickForm").addEventListener("submit", function (e) { e.preventDefault(); search(); });
    $("pickClose").addEventListener("click", closePick);
    $("pickSheet").addEventListener("click", function (e) { if (e.target === this) closePick(); });
    $("pickNameIn").addEventListener("input", function () { nameTouched = true; });
    $("pickAdd").addEventListener("click", function () {
      if (!pickPt) return;
      var name = $("pickNameIn").value.replace(/\s+/g, " ").trim() || "نقطة";
      choose({ name: name, lat: pickPt.lat, lon: pickPt.lon });
    });
    doc.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("pickSheet").hidden) closePick(); });
  }

  /* ---------- the list of trips ---------- */
  function editedWord(t) {
    var day = isoDay(new Date(t + 3 * 3600 * 1000)), today = isoDay(kNow());
    var ago = daysBetween(day, today);
    if (ago <= 0) return "عدّلتها اليوم";
    if (ago === 1) return "عدّلتها أمس";
    var d = new Date(day + "T00:00:00Z");
    return "عدّلتها " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()];
  }
  function tripLine(t) {
    var p = unpack(t.p), bits = [];
    if (t.days) bits.push(daysWord(t.days));
    if (t.km) bits.push(kmText(t.km));
    var d = new Date(p.date + "T00:00:00Z");
    bits.push("تطلعون " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()]);
    return bits.join("، ");
  }
  var TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';
  function drawTrips() {
    var ul = $("tripList");
    ul.textContent = "";
    TRIPS.slice().sort(function (a, b) { return b.t - a.t; }).forEach(function (t) {
      var li = el("li", "trip");
      var open = el("a", "topen");
      open.href = "#t=" + t.id;
      open.appendChild(el("strong", "tname", t.n));
      var p = unpack(t.p);
      open.appendChild(el("span", "tdests", p.dests.map(function (q) { return q.name; }).join(" ← ")));
      open.appendChild(el("span", "tline", tripLine(t)));
      open.appendChild(el("span", "tedit", editedWord(t.t)));
      li.appendChild(open);
      var acts = el("div", "tacts");
      var cp = el("button", "tbtn", "نسخ");
      cp.type = "button";
      cp.setAttribute("aria-label", "نسخ " + t.n);
      cp.addEventListener("click", function () { copyTrip(t); });
      var del = el("button", "tbtn tdel");
      del.type = "button";
      del.innerHTML = TRASH;
      del.setAttribute("aria-label", "امسح " + t.n);
      del.addEventListener("click", function () { deleteTrip(t); });
      acts.appendChild(cp); acts.appendChild(del);
      li.appendChild(acts);
      ul.appendChild(li);
    });
  }
  function copyTrip(t) {
    var c = JSON.parse(JSON.stringify(t));
    c.id = newId();
    c.t = Date.now();
    c.a = 0;
    c.n = ("نسخة من " + t.n).slice(0, 40);
    TRIPS.unshift(c);
    saveTrips();
    drawTrips();
    toast("انسخت. تلقاها فوق.");
  }
  function deleteTrip(t) {
    var at = TRIPS.indexOf(t);
    if (at < 0) return;
    TRIPS.splice(at, 1);
    saveTrips();
    route();
    toast("انمسحت «" + t.n + "».", "تراجع", function () {
      if (tripById(t.id)) return;
      TRIPS.splice(Math.min(at, TRIPS.length), 0, t);
      saveTrips();
      if (MODE === "list" || MODE === "edit") route();
    });
  }

  /* ---------- which screen: the list, one of his trips, or a trip from a link ---------- */
  var cameFromList = false;
  function show(mode) {
    MODE = mode;
    doc.body.setAttribute("data-mode", mode);
    $("listView").hidden = mode !== "list";
    $("editView").hidden = mode === "list";
    $("viewHead").hidden = mode !== "view";
    $("nameCard").hidden = mode !== "edit";
    $("startCard").hidden = $("destCard").hidden = mode === "view";
    if (map && mode === "list") { map.remove(); map = null; }
    root.scrollTo(0, 0);
  }
  function openPlan(p) {
    P = p;
    $("result").textContent = "";
    $("result").hidden = true;
    drawTop();
    drawDests();
    work();
  }
  function route() {
    closePick();
    var hash = root.location.hash;
    var raw = readLink(hash);
    if (raw) {
      SHARED = { n: cleanName(raw.n), w: cleanName(raw.w) };
      TRIP = null;
      show("view");
      var p = unpack(raw);
      if (!SHARED.n) SHARED.n = autoName(p);
      $("tbTitle").textContent = "خطط حق رحلتك";
      $("vhWho").textContent = SHARED.w ? "خطة " + SHARED.w : "خطة وصلتك";
      $("vhName").textContent = SHARED.n;
      $("vhLine").textContent = "من " + p.start.name + "، تطلعون " + dateLabel(p.date);
      openPlan(p);
      return;
    }
    SHARED = null;
    var m = hash.match(/^#t=([a-z0-9]+)/);
    var t = m && tripById(m[1]);
    if (!t && (hash === "#new" || !TRIPS.length)) {
      t = { id: newId(), n: "رحلة جديدة", a: 1, t: Date.now(), p: null };
    }
    if (t) {
      TRIP = t;
      show("edit");
      $("tbTitle").textContent = t.n;
      $("tripName").value = t.a ? "" : t.n;
      $("tripName").placeholder = t.a ? t.n : "";
      openPlan(unpack(t.p));
      return;
    }
    TRIP = null;
    show("list");
    $("tbTitle").textContent = "خطط حق رحلتك";
    drawTrips();
  }
  /* The arrow: from a trip back to the list; from the list (or a trip with no list) back home. */
  root.planBack = function () {
    if (MODE === "edit" && TRIPS.length) {
      if (cameFromList) root.history.back();
      else root.location.replace(root.location.pathname + root.location.search + "#");
      return true;
    }
    return false;
  };
  function saveCopy() {
    var t = { id: newId(), n: SHARED.n, a: 0, t: Date.now(), p: packed() };
    TRIPS.unshift(t);
    saveTrips();
    root.location.replace(root.location.pathname + root.location.search + "#t=" + t.id);
    toast("انحفظت عندك. تقدر تعدّلها الحين.");
  }
  function wireTrips() {
    $("newTrip").addEventListener("click", function () { cameFromList = true; root.location.hash = "#new"; });
    $("tripList").addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("a.topen")) cameFromList = true;
    });
    $("tripName").addEventListener("change", function () {
      if (!TRIP) return;
      var v = cleanName(this.value);
      TRIP.a = v ? 0 : 1;
      if (v) TRIP.n = v;
      savePlan();
      this.placeholder = TRIP.a ? TRIP.n : "";
      if (!v) this.value = "";
    });
    $("saveCopy").addEventListener("click", saveCopy);
    root.addEventListener("hashchange", function () {
      if (!/^#(t=|new|p=)/.test(root.location.hash)) cameFromList = false;
      route();
    });
  }

  /* Trips that came from his account (sync.js): the list shows them. */
  root.addEventListener("kashta-sync", function (e) {
    if (e.detail && e.detail.keys.indexOf(TRIPS_KEY) >= 0 && MODE === "list") { loadTrips(); route(); }
  });
  loadTrips();
  wire();
  wireTrips();
  route();
})(this);
