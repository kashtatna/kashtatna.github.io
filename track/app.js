/* Track me: record a path in the desert, go back along it, mark places, send where you are.
   Everything stays on the phone and works without the net; the satellite map shows only when
   there is net. (Asked for by Abdullah, 8 Dec 2026.) */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var R = 6371000, RAD = Math.PI / 180;
  var AREAS = ["recArea", "goArea", "allArea"];
  /* What a saved place is: the kashta, the turn off the road into the desert, a water well, or
     anything else he names. Each has its own small picture. */
  var KINDS = [
    { k: "camp", t: "الكشتة", svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 20 12 4l9 16z"/><path d="M9.5 20 12 15l2.5 5"/></svg>' },
    { k: "entry", t: "الدخلة", svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 21V12a4 4 0 0 1 4-4h8"/><path d="m15 4 4 4-4 4"/></svg>' },
    { k: "well", t: "بئر ماء", svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/></svg>' },
    { k: "pin", t: "غيره", svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>' }
  ];
  function kindOf(k) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i].k === k) return KINDS[i]; return KINDS[3]; }
  /* A saved path's own small picture, in the colour paths are drawn in. */
  var TRACK_IC = '<span class="kic k-track" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8.5a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H16"/></svg></span>';
  function kic(k) { var x = kindOf(k); return '<span class="kic k-' + x.k + '" aria-hidden="true">' + x.svg + "</span>"; }
  var K_TRACKS = "trackme-tracks", K_MARKS = "trackme-marks", K_LIVE = "trackme-live", K_GO = "trackme-go";
  var MIN_STEP = 8;        /* metres between kept points */
  var GAP_S = 20, GAP_M = 50;   /* no fix this many seconds, then this many metres off: not recorded */
  var MAX_ACC = 50;        /* worse fixes are not kept */
  var OFF_PATH = 50;       /* metres from the path before saying he left it */
  var ARRIVED = 30;        /* metres from the end */

  /* ---------- small helpers ---------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function rawGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function load(k, d) {
    if (k === K_TRACKS) return loadTracks();
    try { var v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; }
  }
  function save(k, v) {
    if (k === K_TRACKS) return saveTracks(v);
    try { localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch (e) { full(); return false; }
  }
  function full() { toast("ذاكرة المتصفح ممتلية، امسح مسارات قديمة"); }
  /* The saved paths: a list (names, dates), and apart from it the points of each. The points are
     plain digits, which the phone keeps in half the room that text with Arabic in it takes, so
     about twice as many paths fit. Read once, then kept in memory. */
  var P_PRE = "trackme-p:", TC = { raw: undefined, list: [] };
  function copy(t) { var x = {}; for (var key in t) x[key] = t[key]; return x; }
  function loadTracks() {
    var raw = rawGet(K_TRACKS);
    if (raw !== TC.raw) {
      var meta = [];
      try { meta = JSON.parse(raw) || []; } catch (e) {}
      TC.list = meta.map(function (t) {
        var x = copy(t);
        if (!x.pts) { try { x.pts = JSON.parse(rawGet(P_PRE + x.id)) || []; } catch (e) { x.pts = []; } }
        return x;
      });
      TC.raw = raw;
    }
    return TC.list.map(copy);
  }
  function saveTracks(arr) {
    var was = {};
    try { (JSON.parse(rawGet(K_TRACKS)) || []).forEach(function (t) { was[t.id] = true; }); } catch (e) {}
    var meta = arr.map(function (t) {
      var x = copy(t);
      if (rawGet(P_PRE + t.id) === null) {
        try { localStorage.setItem(P_PRE + t.id, JSON.stringify(t.pts)); delete x.pts; } catch (e) {}   /* no room apart: it stays in the list */
      } else delete x.pts;
      return x;
    });
    try { localStorage.setItem(K_TRACKS, JSON.stringify(meta)); }
    catch (e) {
      arr.forEach(function (t) { if (!was[t.id]) try { localStorage.removeItem(P_PRE + t.id); } catch (x) {} });
      full(); return false;
    }
    var keep = {};
    arr.forEach(function (t) { keep[t.id] = true; });
    Object.keys(was).forEach(function (id) { if (!keep[id]) try { localStorage.removeItem(P_PRE + id); } catch (e) {} });
    TC.raw = undefined;
    return true;
  }
  /* Paths saved before were kept whole in the list: their points move out, as many at a time as
     there is room for, so it works even with the storage nearly full. */
  function moveOut() {
    for (var round = 0; round < 60; round++) {
      var meta, moved = 0;
      try { meta = JSON.parse(rawGet(K_TRACKS)) || []; } catch (e) { return; }
      for (var i = 0; i < meta.length; i++) {
        if (!meta[i].pts) continue;
        try { localStorage.setItem(P_PRE + meta[i].id, JSON.stringify(meta[i].pts)); delete meta[i].pts; moved++; } catch (e) { break; }
      }
      if (!moved) return;
      try { localStorage.setItem(K_TRACKS, JSON.stringify(meta)); } catch (e) { return; }
      if (!meta.some(function (t) { return t.pts; })) return;
    }
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  var toastT = 0;
  function toast(t) {
    var b = $("toast"); b.textContent = t; b.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { b.hidden = true; }, 3200);
  }
  function dist(a, b) {
    var dLat = (b[0] - a[0]) * RAD, dLon = (b[1] - a[1]) * RAD;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function bearing(a, b) {
    var y = Math.sin((b[1] - a[1]) * RAD) * Math.cos(b[0] * RAD);
    var x = Math.cos(a[0] * RAD) * Math.sin(b[0] * RAD) - Math.sin(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.cos((b[1] - a[1]) * RAD);
    return (Math.atan2(y, x) / RAD + 360) % 360;
  }
  /* Metres east and north of a reference point: plenty exact over a desert trip. */
  function xy(ref, p) { return [(p[1] - ref[1]) * RAD * R * Math.cos(ref[0] * RAD), (p[0] - ref[0]) * RAD * R]; }
  function pathLen(pts) { var s = 0; for (var i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; }
  function distWord(m) {
    if (m < 1000) return Math.round(m) + " متر";
    return (m / 1000).toFixed(m < 10000 ? 1 : 0).replace(/\.0$/, "") + " كيلو";
  }
  function timeWord(ms) {
    var s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    var p = function (n) { return n < 10 ? "0" + n : String(n); };
    return h ? h + ":" + p(m) + ":" + p(x) : m + ":" + p(x);
  }
  function gapWord(s) {
    var m = Math.round(s / 60), h = Math.round(s / 3600);
    if (m < 1) return "أقل من دقيقة";
    if (m < 60) return m === 1 ? "دقيقة" : m === 2 ? "دقيقتين" : m <= 10 ? m + " دقايق" : m + " دقيقة";
    return h <= 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? h + " ساعات" : h + " ساعة";
  }
  /* The stretches that were not recorded: a grey dotted line, with how long it was cut. */
  function withGaps(paths) {
    var out = [], dots = [];
    paths.forEach(function (p) {
      if (p.cls === "line") { out.push(p); return; }
      var seg = [];
      p.pts.forEach(function (q, i) {
        if (i && q[3] === 1 && seg.length) {
          var a = p.pts[i - 1];
          out.push({ pts: seg, cls: p.cls, tid: p.tid }, { pts: [a, q], cls: "gap" });
          seg = [];
          if (p.cls !== "done" && p.cls !== "saved") dots.push({ p: [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2], cls: "gapdot", label: "" });   /* just the grey dots, no words (Abdullah, 11 Dec 2026) */
        }
        seg.push(q);
      });
      out.push({ pts: seg, cls: p.cls, tid: p.tid });
    });
    return { paths: out, dots: dots };
  }
  /* "3:35 PM": AM and PM, so a time is never taken for the wrong half of the day (Abdullah). */
  function clock(d) { var h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + ":" + (m < 10 ? "0" : "") + m + (h < 12 ? " AM" : " PM"); }
  function dateName(t) {
    var d = new Date(t), w = "";
    try { w = new Intl.DateTimeFormat("ar-u-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(d).replace("،", ""); } catch (e) { w = d.toDateString(); }
    return w + " " + clock(d);
  }
  var DIR8 = ["شمال", "شمال شرق", "شرق", "جنوب شرق", "جنوب", "جنوب غرب", "غرب", "شمال غرب"];
  function dir8(deg) { return DIR8[Math.round((((deg % 360) + 360) % 360) / 45) % 8]; }
  function marksWord(n) { return n === 1 ? "موقع واحد" : n === 2 ? "موقعين" : n <= 10 ? n + " مواقع" : n + " موقع"; }
  /* «اليوم 1:29 بالليل», «أمس 8:58 بالليل», «الخميس 6:43 العصر», older: «3 ديسمبر». */
  function relWhen(t) {
    var d = new Date(t), now = new Date(), day0 = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
    var back = Math.round((day0(now) - day0(d)) / 864e5), h = d.getHours(), m = d.getMinutes(), w;
    var fmt = function (o) { try { return new Intl.DateTimeFormat("ar-u-nu-latn", o).format(d); } catch (e) { return d.toDateString(); } };
    if (back < 0 || back > 6) return fmt({ day: "numeric", month: "long" });
    w = back === 0 ? "اليوم" : back === 1 ? "أمس" : fmt({ weekday: "long" });
    return w + " " + (h % 12 || 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h < 4 ? "بالليل" : h < 6 ? "الفجر" : h < 12 ? "الصبح" : h < 15 ? "الظهر" : h < 18 ? "العصر" : "بالليل");
  }
  function tracksWord(n) { return n === 1 ? "مسار واحد" : n === 2 ? "مسارين" : n <= 10 ? n + " مسارات" : n + " مسار"; }
  function r5(v) { return Math.round(v * 1e5) / 1e5; }

  /* Douglas–Peucker in metres: drops points that add nothing to the shape. */
  function simplify(pts, tol) {
    if (pts.length < 3) return pts.slice();
    var ref = pts[0], P = pts.map(function (p) { return xy(ref, p); }), keep = new Array(pts.length), stack = [[0, pts.length - 1]];
    keep[0] = keep[pts.length - 1] = true;
    while (stack.length) {
      var s = stack.pop(), a = s[0], b = s[1], best = -1, bi = -1;
      var ax = P[a][0], ay = P[a][1], dx = P[b][0] - ax, dy = P[b][1] - ay, L = dx * dx + dy * dy;
      for (var i = a + 1; i < b; i++) {
        var t = L ? Math.max(0, Math.min(1, ((P[i][0] - ax) * dx + (P[i][1] - ay) * dy) / L)) : 0;
        var ex = ax + t * dx - P[i][0], ey = ay + t * dy - P[i][1], d = ex * ex + ey * ey;
        if (d > best) { best = d; bi = i; }
      }
      if (bi > 0 && best > tol * tol) { keep[bi] = true; stack.push([a, bi], [bi, b]); }
    }
    for (var g = 1; g < pts.length; g++) if (pts[g][3] === 1) keep[g] = keep[g - 1] = true;   /* a gap keeps both its ends */
    return pts.filter(function (p, i) { return keep[i]; });
  }

  /* ---------- where he is ---------- */
  var G = { watch: null, fix: null, users: 0, cbs: [], at: 0, since: 0, asked: 0, dog: 0, denied: false };
  var GEO = { enableHighAccuracy: true, maximumAge: 0 };   /* no time limit: a slow fix is never an error that could end the watch */
  function geoErr(e) {
    G.denied = !!(e && e.code === 1);
    var t = G.denied ? "الموقع مقفول. فعّله لهالصفحة من إعدادات التلفون." : "ما فيه إشارة. جرّب في مكان مفتوح.";
    ["gps", "gps2", "gps3"].forEach(function (id) { $(id).hidden = false; $(id).className = "gps bad"; $(id).textContent = t; });
  }
  function showGps() {
    var f = G.fix, t = !f ? "ندوّر على الإشارة…" : "دقة الموقع " + Math.round(f.acc) + " متر";
    ["gps", "gps2", "gps3"].forEach(function (id) { $(id).hidden = false; $(id).className = "gps" + (f && f.acc > MAX_ACC ? " bad" : ""); $(id).textContent = t; });
  }
  var hereSaved = 0;
  function setFix(p) {
    var c = p.coords;
    if (Date.now() - hereSaved > 60000) { hereSaved = Date.now(); try { localStorage.setItem("trackme-here", JSON.stringify({ p: [c.latitude, c.longitude], t: Date.now() })); } catch (e) {} }
    G.fix = { p: [c.latitude, c.longitude], acc: typeof c.accuracy === "number" && isFinite(c.accuracy) ? c.accuracy : 999, t: p.timestamp || Date.now(),
      head: c.heading !== null && !isNaN(c.heading) && c.speed !== null && c.speed >= 2.5 ? c.heading : null,
      spd: typeof c.speed === "number" && isFinite(c.speed) && c.speed >= 0 ? c.speed : null };
  }
  function onFix(p) {
    G.at = Date.now(); G.denied = false;
    setFix(p);
    showGps();
    G.cbs.slice().forEach(function (f) { f(G.fix); });
    if (G.fix.head !== null) turnMaps();
  }
  function watchOn(cb) {
    if (cb) G.cbs.push(cb);
    if (G.watch !== null || !navigator.geolocation) { if (!navigator.geolocation) geoErr({ code: 2 }); return; }
    showGps();
    G.since = Date.now();
    G.watch = navigator.geolocation.watchPosition(onFix, geoErr, GEO);
    if (!G.dog) G.dog = setInterval(geoDog, 5000);
  }
  /* If the phone's location goes quiet (it happens after the page comes back), say so, and after
     a minute and a half ask the phone again. */
  function geoDog() {
    if (G.watch === null) { clearInterval(G.dog); G.dog = 0; return; }
    if (document.hidden || G.denied) return;
    var quiet = Date.now() - Math.max(G.at, G.since);
    if (quiet > 30000) ["gps", "gps2", "gps3"].forEach(function (id) { $(id).hidden = false; $(id).className = "gps bad"; $(id).textContent = "ما فيه إشارة من " + Math.round(quiet / 1000) + " ثانية. جرّب في مكان مفتوح."; });
    if (quiet > 90000 && Date.now() - G.asked > 90000) {
      G.asked = Date.now();
      try { navigator.geolocation.clearWatch(G.watch); } catch (e) {}
      G.watch = navigator.geolocation.watchPosition(onFix, geoErr, GEO);
    }
  }
  function watchOff(cb) {
    G.cbs = G.cbs.filter(function (f) { return f !== cb; });
    if (G.cbs.length || G.watch === null) return;
    navigator.geolocation.clearWatch(G.watch);
    G.watch = null;
    $("gps").hidden = true;
  }
  /* One good fix now: the live one if it is fresh, else ask the phone. */
  function fixNow() {
    return new Promise(function (ok, bad) {
      if (G.watch !== null && G.fix && Date.now() - G.fix.t < 20000 && G.fix.acc <= 100) return ok(G.fix);
      if (!navigator.geolocation) return bad({ code: 2 });
      toast("ندوّر على موقعك…");
      navigator.geolocation.getCurrentPosition(function (p) { onFix(p); ok(G.fix); }, function (e) { geoErr(e); bad(e); },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 25000 });
    });
  }

  /* Keep the screen on while recording or going back: the phone stops the location when it locks. */
  var lock = null, lockTold = false;
  function noLock() {   /* this phone will not keep the screen on for a page: say how, once */
    if (lockTold) return;
    lockTold = true;
    setTimeout(function () { toast("خل الشاشة شغالة: من الإعدادات، الشاشة والإضاءة، القفل التلقائي، أبداً"); }, 2600);
  }
  function wakeOn() {
    if (lock || document.hidden) return;
    if (!("wakeLock" in navigator)) { noLock(); return; }
    navigator.wakeLock.request("screen").then(function (l) { lock = l; l.addEventListener("release", function () { lock = null; }); }, noLock);
  }
  function wakeOff() { if (lock) { lock.release().catch(function () {}); lock = null; } }
  function busy() { return !!LIVE || !!GO; }

  /* ---------- the drawing, and the map when there is net ---------- */
  var leaflet = null, NET = { ok: navigator.onLine !== false };
  function loadLeaflet() {
    if (leaflet) return leaflet;
    leaflet = new Promise(function (ok, bad) {
      var css = el("link"); css.rel = "stylesheet"; css.href = "../weather/vendor/leaflet.css?v=1.9.4"; document.head.appendChild(css);
      var js = el("script"); js.src = "../weather/vendor/leaflet.js?v=1.9.4";
      js.onload = function () { ok(window.L); }; js.onerror = function () { leaflet = null; bad(new Error("leaflet")); };
      document.head.appendChild(js);
    });
    return leaflet;
  }
  /* d: { paths: [{pts, cls}], me: [lat, lon] | null, dots: [{p, cls, name}], follow: bool } */
  /* North up, or the way he faces up. Turned, the map is a square big enough to cover the
     screen at any angle, centred where he is shown, and spun under him. */
  var ORIENT = load("trackme-orient", "north") === "head" ? "head" : "north";
  /* How he shows on the map (Abdullah, 9 Dec 2026): the blue dot, an arrow, an arrow in a circle,
     or a black pickup seen from above (no make's badge). All but the dot turn the way he goes.
     Drawn around 0,0 with north up; «px» is its size on the map. */
  var ME_SHAPES = [
    { k: "dot", t: "نقطة", px: 22, svg: '<circle r="9" fill="#1E88E5" stroke="#fff" stroke-width="3.5"/>' },
    { k: "arrow", t: "سهم", px: 34, svg: '<path d="M0,-24 L17,20 L0,10 L-17,20 Z" fill="#2F7BF6" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>' },
    { k: "ring", t: "سهم بدائرة", px: 36, svg: '<circle r="24" fill="#0E6B5B" stroke="#fff" stroke-width="3"/><path d="M0,-16 L11,12 L0,5 L-11,12 Z" fill="#fff"/>' },
    { k: "pickup", t: "وانيت أسود", px: 50, svg: '<g class="truck"><rect x="-21.5" y="-47.5" width="43" height="95" rx="8" fill="#fff" opacity=".9"/><rect x="-24" y="-30" width="5" height="4" rx="1.5" fill="#121212" stroke="#fff" stroke-width="1"/><rect x="19" y="-30" width="5" height="4" rx="1.5" fill="#121212" stroke="#fff" stroke-width="1"/><rect x="-20" y="-46" width="40" height="92" rx="7" fill="#121212" stroke="#3a3a3a" stroke-width="1"/><rect x="-17" y="-45" width="34" height="9" rx="3" fill="#1a1a1a"/><path d="M-18 -44.5 h6 v3 h-7 z M18 -44.5 h-6 v3 h7 z" fill="#f4f4f4"/><path d="M-16,-34 Q0,-38 16,-34 L14,-24 L-14,-24 Z" fill="#5d6b75"/><rect x="-15" y="-24" width="30" height="20" rx="2" fill="#1c1c1c"/><rect x="-14" y="-5" width="28" height="5" rx="1.5" fill="#5d6b75"/><rect x="-17" y="4" width="34" height="38" rx="2" fill="#0a0a0a" stroke="#2a2a2a" stroke-width="1"/><path d="M-12 8 v30 M0 8 v30 M12 8 v30" stroke="#262626" stroke-width="1.5"/><rect x="-19" y="42.5" width="6" height="3" rx="1" fill="#d42a2a"/><rect x="13" y="42.5" width="6" height="3" rx="1" fill="#d42a2a"/></g>' }
  ];
  /* The arrow unless he picked another (Abdullah, 11 Dec 2026). */
  function meShape() { var k = load("trackme-me", "arrow"); for (var i = 0; i < ME_SHAPES.length; i++) if (ME_SHAPES[i].k === k) return ME_SHAPES[i]; return ME_SHAPES[1]; }
  /* The shape as a picture: «size» px wide, turned «deg» degrees from north. */
  function meSvg(sh, size, deg) {
    var box = sh.k === "pickup" ? 104 : sh.k === "dot" ? 26 : 56;
    return '<svg class="meshape" width="' + size + '" height="' + size + '" viewBox="' + (-box / 2) + " " + (-box / 2) + " " + box + " " + box + '" aria-hidden="true" focusable="false"><g' + (deg ? ' transform="rotate(' + deg.toFixed(1) + ')"' : "") + ">" + sh.svg + "</g></svg>";
  }
  /* The way he goes, kept when the phone has none for a moment, so the shape does not jump north. */
  var ME_DEG = 0;
  function meDeg() { var h = heading(); if (h !== null) ME_DEG = h; return ME_DEG; }
  function headNow() { var h = heading(); return h === null ? 0 : h; }
  /* The map of everything is for looking around: always north up, so it moves under a finger
     (Abdullah, 9 Dec 2026: turned, it could only zoom). The way being made or followed turns with
     him when he chooses, and stays on him. */
  function turned(area) { return ORIENT === "head" && area.id !== "allArea"; }
  function orientBox(area) {
    var M = area._map, box = area.querySelector(".map");
    if (!M) return;
    if (turned(area)) {
      var r = area.getBoundingClientRect(), P = pads(area), cx = r.width / 2, cy = P.t + (r.height - P.t - P.b) / 2;
      var D = 2 * Math.ceil(Math.max(Math.hypot(cx, cy), Math.hypot(cx, r.height - cy)));
      if (box._D !== D || box._cy !== cy) {
        box.style.left = cx - D / 2 + "px"; box.style.top = cy - D / 2 + "px"; box.style.width = box.style.height = D + "px";
        box.style.right = box.style.bottom = "auto";
        box._D = D; box._cy = cy; M.map.invalidateSize();
      }
      M.map.dragging.disable();
      M.map.options.touchZoom = M.map.options.doubleClickZoom = M.map.options.scrollWheelZoom = "center";
    } else {
      if (box._D) { box.style.left = box.style.top = box.style.width = box.style.height = box.style.right = box.style.bottom = ""; box._D = 0; M.map.invalidateSize(); }
      box.style.transform = "";
      M.map.dragging.enable();
      M.map.options.touchZoom = M.map.options.doubleClickZoom = M.map.options.scrollWheelZoom = true;
    }
  }
  /* The shape turns with the way he goes; on a map turned to his heading it then points up. */
  function meTurn(area) {
    var M = area._map, g = M && M.me && M.me.getElement && M.me.getElement();
    g = g && g.querySelector(".meshape g");
    if (g) g.setAttribute("transform", "rotate(" + meDeg().toFixed(1) + ")");
    var sg = area.querySelector(".draw .meg");
    if (sg) sg.setAttribute("transform", sg.getAttribute("data-at") + " rotate(" + meDeg().toFixed(1) + ")");
  }
  function area_rotate(area) {
    var h = turned(area) ? headNow() : 0, view = area.parentNode;
    var nd = view.querySelector(".orient svg");
    if (nd) nd.style.transform = "rotate(" + (-h).toFixed(1) + "deg)";
    view.querySelector(".orient").classList.toggle("on", ORIENT === "head");
    var box = area.querySelector(".map"), svg = area.querySelector(".draw");
    area.classList.toggle("turned", turned(area));
    meTurn(area);
    if (area._map && !box.hidden) box.style.transform = turned(area) ? "rotate(" + (-h).toFixed(1) + "deg)" : "";
    var g = svg.querySelector(".rotg");
    if (g && svg._rc) g.setAttribute("transform", h ? "rotate(" + (-h).toFixed(1) + " " + svg._rc[0] + " " + svg._rc[1] + ")" : "");
  }
  var turnRaf = 0;
  function turnMaps() {
    if (turnRaf || ORIENT !== "head") return;
    turnRaf = requestAnimationFrame(function () {
      turnRaf = 0;
      AREAS.forEach(function (id) { var a = $(id); if (!a.closest("[hidden]")) area_rotate(a); });
    });
  }
  function setOrient(o) {
    ORIENT = o; save("trackme-orient", o);
    if (o === "head") startHeading();
    else if (!GO) stopHeading();
    AREAS.forEach(function (id) {
      var a = $(id);
      if (a._map) a._map.follow = false;
      if (a._d && !a.closest("[hidden]")) paint(a, a._d); else area_rotate(a);
    });
    toast(o === "head" ? "الخريطة على اتجاهك" : "الخريطة على الشمال");
  }
  /* The satellite picture, on or off (his choice, kept on the phone). Off, it is the very same
     map with the picture taken from under it (Abdullah, 8 Dec 2026): it moves, zooms and follows
     him the same way, on the page's own colour, and spares the net and the battery. */
  var SAT = load("trackme-sat", "on") !== "off";
  function satLayer(area) {
    var M = area._map;
    if (!M) return;
    var on = SAT && NET.ok && navigator.onLine !== false && !M.tilesBad;
    if (on && !M.map.hasLayer(M.tiles)) M.tiles.addTo(M.map);
    if (!on && M.map.hasLayer(M.tiles)) M.tiles.remove();
    area.classList.toggle("plain", !on);
    area.parentNode.querySelector(".attr").hidden = !on;
  }
  /* All his saved paths on the map, when he wants them (his choice, kept on the phone): under
     everything else, each with a dot at its end; a tap on either opens the path. */
  var TRK = load("trackme-showtracks", "off") === "on";
  function withSaved(area, d) {
    if (!TRK) return d;
    var skip = GO && GO.kind === "track" ? GO.tid : null, names = area.id === "allArea", paths = [], dots = [];
    load(K_TRACKS, []).forEach(function (t) {
      if (!t.pts || t.pts.length < 2 || t.id === skip) return;
      paths.push({ pts: t.pts, cls: "saved", tid: t.id });
      dots.push({ p: t.pts[t.pts.length - 1], cls: "savedend", tid: t.id, label: names ? t.name : "" });
    });
    return { paths: paths.concat(d.paths), dots: dots.concat(d.dots), me: d.me, follow: d.follow, zoom: d.zoom };
  }
  function allTitle() { $("vAll").querySelector(".pill").textContent = TRK ? "مواقعي ومساراتي" : "مواقعي المحفوظة"; }
  function setTrk(on, quiet) {
    TRK = on; save("trackme-showtracks", on ? "on" : "off");
    Array.prototype.forEach.call(document.querySelectorAll(".ctl.trk"), function (b) { b.setAttribute("aria-pressed", String(on)); });
    allTitle();
    AREAS.forEach(function (id) {
      var a = $(id);
      if (id === "allArea" && a._map) a._map.fitted = false;   /* the map of everything fits them in, or out */
      if (a._d && !a.closest("[hidden]")) paint(a, a._d);
    });
    if (!quiet) toast(on ? "مساراتك المحفوظة ظاهرة" : "مساراتك المحفوظة مخفية");
  }
  function setSat(on) {
    SAT = on; save("trackme-sat", on ? "on" : "off");
    Array.prototype.forEach.call(document.querySelectorAll(".ctl.sat"), function (b) { b.setAttribute("aria-pressed", String(on)); });
    AREAS.forEach(function (id) {
      var a = $(id);
      if (a._map) { a._map.tilesBad = false; a._map.errs = 0; satLayer(a); }
      else if (a._d && !a.closest("[hidden]")) paint(a, a._d);
    });
    toast(on ? "صور الأقمار الصناعية شغالة" : "صور الأقمار الصناعية طافية");
  }
  function toMe(area) {
    var M = area._map;
    if (!G.fix) { toast("ندوّر على موقعك…"); return; }
    /* Back on him at the zoom he left it (Abdullah, 11 Dec 2026: zoomed out, the button zoomed him in again). */
    if (M) { M.follow = false; M.keepZoom = true; free(area, false); }
    area.querySelector(".draw")._v = null;
    if (area._d) { area._d.me = G.fix.p; area._d.follow = true; paint(area, area._d); }
  }

  /* A finger on the map lets it go (Abdullah, 11 Dec 2026: on the way to a coordinate he could
     not look around, the map stayed on his car). Once he drags or pinches, the map stays where he
     puts it and the button «ارجع لموقعي» lights up; a tap on it takes the map back to him and it
     follows him again. The arrow and the distance at the bottom go on as before. */
  function free(area, on) {
    var M = area._map;
    if (M) M.free = on;
    var b = area.parentNode.querySelector('[data-act="me"]');
    if (b) b.classList.toggle("free", !!on);
  }
  /* The turned map cannot be dragged by Leaflet (the picture is spun under it), so a finger on
     it moves it here, the finger's way turned back into the map's own. */
  function hand(area, box) {
    var M = area._map, pts = {}, last = null, moved = false;
    var lets = function () { if (M.follow && !M.free) free(area, true); };
    area.addEventListener("pointerdown", function (e) {
      pts[e.pointerId] = [e.clientX, e.clientY];
      var n = Object.keys(pts).length;
      if (n === 1) { last = [e.clientX, e.clientY]; moved = false; }
      else { last = null; lets(); }   /* two fingers: a pinch */
    }, true);
    area.addEventListener("pointermove", function (e) {
      if (!(e.pointerId in pts) || !last || Object.keys(pts).length !== 1) return;
      var dx = e.clientX - last[0], dy = e.clientY - last[1];
      if (!moved && Math.hypot(e.clientX - pts[e.pointerId][0], e.clientY - pts[e.pointerId][1]) < 6) return;
      if (!moved) { moved = true; lets(); }
      last = [e.clientX, e.clientY];
      if (!turned(area)) return;   /* north up: Leaflet drags it itself */
      var a = headNow() * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
      M.map.panBy([-(dx * c - dy * sn), -(dx * sn + dy * c)], { animate: false });
    }, true);
    var up = function (e) { delete pts[e.pointerId]; if (!Object.keys(pts).length) last = null; };
    area.addEventListener("pointerup", up, true); area.addEventListener("pointercancel", up, true);
    box.addEventListener("wheel", lets, { passive: true });
    box.addEventListener("dblclick", lets);
  }

  /* How much of the screen the bar on top and the panel at the bottom cover. */
  function pads(area) {
    var v = area.parentNode, top = v.querySelector(".top"), bot = v.querySelector(".bottom:not([hidden])"), r = area.getBoundingClientRect();
    return { t: top ? top.getBoundingClientRect().bottom - r.top + 10 : 20, b: bot ? r.bottom - bot.getBoundingClientRect().top + 10 : 20 };
  }
  function paint(area, d) {
    area._d = d;
    if (area.closest("[hidden]")) return;
    var svg = area.querySelector(".draw"), box = area.querySelector(".map");
    /* Always the map (kept on the phone with the page); the simple drawing is only for a phone
       that could not load it at all. */
    if (!area._mapBad) {
      if (!area._map) svg.style.visibility = "hidden";
      loadLeaflet().then(function (L) { if (area._d === d) paintMap(area, box, svg, L, d); }, function () { area._mapBad = true; paint(area, d); });
      return;
    }
    area.parentNode.querySelector(".attr").hidden = true;
    box.hidden = true; svg.style.visibility = "";
    paintSvg(svg, d);
  }
  function paintMap(area, box, svg, L, d) {
    var M = area._map;
    if (!M) {
      box.hidden = false;
      M = area._map = { map: L.map(box, { zoomControl: false, attributionControl: false, maxZoom: 19 }), lines: [], dots: [], slines: [], sdots: [], skey: null, me: null, fitted: false, loads: 0, errs: 0 };
      /* The picture is a layer under the map; when it will not load, the map goes on without it. */
      M.tiles = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, maxNativeZoom: 18, attribution: "Esri" })
        .on("tileload", function () { M.loads++; })
        .on("tileerror", function () { M.errs++; if (M.errs >= 4 && !M.loads) { M.tilesBad = true; satLayer(area); } });
      hand(area, box);
    }
    box.hidden = false; svg.style.visibility = "hidden";
    satLayer(area);
    area.parentNode.querySelector(".attr").style.bottom = pads(area).b + "px";
    d = withSaved(area, d);
    orientBox(area);
    area_rotate(area);
    M.map.invalidateSize();
    /* Leaflet takes [lat, lon] (or with a height); a point that carries a gap mark has four. */
    var ll = function (q) { return [q[0], q[1]]; };
    var still = function (x) { return !!x.kind || x.cls === "savedend"; };
    var lineOf = function (p) {
      if (p.cls === "saved") return L.polyline(p.pts, { color: "#8E6CEF", weight: 4, opacity: 0.9 }).on("click", function () { trackSheet(p.tid); });
      return L.polyline(p.pts, p.cls === "line" ? { color: "#E53935", weight: 3.5, opacity: 0.95, dashArray: "9 8" } :
        p.cls === "gap" ? { color: "#C9CFCB", weight: 4, opacity: 0.95, dashArray: "1 9", lineCap: "round", className: "gapln" } :
        p.cls === "route" ? { color: "#E0A526", weight: 5, opacity: 0.95 } : { color: p.cls === "done" ? "#9AA59F" : "#4CC2A6", weight: 5, opacity: 0.95 });
    };
    var dotOf = function (x) {
      var mk;
      if (x.kind) mk = L.marker(x.p, { icon: L.divIcon({ className: "mkr", html: kic(x.kind), iconSize: [30, 30], iconAnchor: [15, 15] }), keyboard: false });
      else {
        var c = x.cls === "start" ? "#2E7D32" : x.cls === "end" ? "#C62828" : x.cls === "gapdot" ? "#9AA59F" : x.cls === "savedend" ? "#8E6CEF" : "#E0A526";
        mk = L.circleMarker(x.p, { radius: x.cls === "gapdot" ? 4 : x.cls === "savedend" ? 6 : 7, color: "#fff", weight: x.cls === "gapdot" ? 1.5 : 2.5, fillColor: c, fillOpacity: 1 });
      }
      if (x.label) mk.bindTooltip(x.label, { permanent: true, direction: "top", offset: [0, -14], className: "mklabel" });
      if (x.id) mk.on("click", function () { markSheet(x.id); });
      if (x.tid) mk.on("click", function () { trackSheet(x.tid); });
      return mk;
    };
    var drawn = function (paths) {
      var gx = withGaps(paths);
      return { lines: gx.paths.filter(function (p) { return p.pts.length > 1; }).map(function (p) { return lineOf({ pts: p.pts.map(ll), cls: p.cls, tid: p.tid }); }), dots: gx.dots };
    };
    /* What does not change from one fix to the next (saved places, saved paths) is drawn once
       and kept; the way being made or followed, and where he is, are drawn anew each time. */
    M.lines.forEach(function (l) { l.remove(); }); M.dots.forEach(function (l) { l.remove(); });
    var sp = d.paths.filter(function (p) { return p.cls === "saved"; }), sd = d.dots.filter(still);
    var skey = JSON.stringify(sd.map(function (x) { return [x.p, x.kind, x.id, x.tid, x.label]; })) + "|" + sp.map(function (p) { return p.tid + ":" + p.pts.length; }).join(",");
    if (M.skey !== skey) {
      M.slines.forEach(function (l) { l.remove(); }); M.sdots.forEach(function (l) { l.remove(); });
      var st = drawn(sp);
      M.slines = st.lines.map(function (l) { return l.addTo(M.map); });
      M.sdots = sd.map(function (x) { return dotOf(x).addTo(M.map); });
      M.skey = skey;
    }
    var dy = drawn(d.paths.filter(function (p) { return p.cls !== "saved"; }));
    M.lines = dy.lines.map(function (l) { return l.addTo(M.map); });
    M.dots = d.dots.filter(function (x) { return !still(x); }).concat(dy.dots).map(function (x) { return dotOf(x).addTo(M.map); });
    if (d.me) {
      var sh = meShape();
      if (M.me && M.meK !== sh.k) { M.me.remove(); M.me = null; }
      if (M.me) M.me.setLatLng(d.me);
      else if (sh.k === "dot") M.me = L.circleMarker(d.me, { radius: 8, color: "#fff", weight: 3, fillColor: "#1E88E5", fillOpacity: 1 }).addTo(M.map);
      else M.me = L.marker(d.me, { icon: L.divIcon({ className: "meic", html: meSvg(sh, sh.px, 0), iconSize: [sh.px, sh.px], iconAnchor: [sh.px / 2, sh.px / 2] }), keyboard: false, interactive: false, zIndexOffset: 1000 }).addTo(M.map);
      M.meK = sh.k;
      if (M.me._path) M.me.bringToFront();   /* above the way drawn anew (once the map has a view) */
      meTurn(area);
    } else if (M.me) { M.me.remove(); M.me = null; }
    var P = pads(area);
    /* Keep him in the middle of what the bar and the panel leave uncovered. */
    var centerOn = function (p, z) {
      if (turned(area)) { M.map.setView(p, z, { animate: false }); return; }   /* the turned map is already centred there */
      var pt = M.map.project(p, z).add([0, (P.b - P.t) / 2]); M.map.setView(M.map.unproject(pt, z), z, { animate: false });
    };
    if (d.follow && d.me) {
      if (!M.follow) { centerOn(d.me, M.keepZoom && M.fitted ? M.map.getZoom() : d.zoom || 17); M.keepZoom = false; M.follow = M.fitted = true; free(area, false); }
      else if (!M.free) centerOn(d.me, M.map.getZoom());
      return;
    }
    if (area._pickAt) { centerOn(area._pickAt, 15); M.fitted = true; area._pickAt = null; return; }
    if (!M.fitted) {
      var all = [];
      d.paths.forEach(function (p) { p.pts.forEach(function (q) { all.push(ll(q)); }); });
      d.dots.forEach(function (x) { all.push(x.p); });
      if (d.me) all.push(d.me);
      if (!all.length) return;
      if (all.length === 1) centerOn(all[0], 17);
      else M.map.fitBounds(L.latLngBounds(all), { paddingTopLeft: [24, P.t], paddingBottomRight: [24, P.b], maxZoom: 17 });
      M.fitted = true;
    }
  }
  function paintSvg(svg, d) {
    d = withSaved(svg.parentNode, d);
    var W = Math.round(svg.clientWidth) || 300, H = Math.round(svg.clientHeight) || 300, pad = 26, P = pads(svg.parentNode);
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    var all = [];
    d.paths.forEach(function (p) { all = all.concat(p.pts); });
    d.dots.forEach(function (x) { all.push(x.p); });
    if (d.me) all.push(d.me);
    if (!all.length) { svg.innerHTML = ""; return; }
    /* Fitted to the way and him, until his fingers move it (then it holds still, as he left it). */
    var V = svg._v || (svg._v = { k: 1, x: 0, y: 0 }), F = svg._fit;
    if (!V.held || !F) {
      var ref = all[0], Q = all.map(function (p) { return xy(ref, p); });
      var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      Q.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
      var bw = W - 2 * pad, bh = Math.max(60, H - P.t - P.b);
      F = svg._fit = { ref: ref, W: W, midY: P.t + bh / 2, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2,
        s: Math.min(bw / Math.max(x1 - x0, 1e-6), bh / Math.max(y1 - y0, 1e-6), Math.min(bw, bh) / 150) * (turned(svg.parentNode) ? 0.7 : 1) };
    }
    var k = F.s * V.k, ox = F.W / 2 + V.x, oy = F.midY + V.y;
    function at(p) { var q = xy(F.ref, p); return [(ox + (q[0] - F.cx) * k).toFixed(1), (oy - (q[1] - F.cy) * k).toFixed(1)]; }
    var o = [];
    svg._rc = [ox, oy];
    o.push('<g class="zoomg"><g class="rotg">');
    var gx = withGaps(d.paths);
    gx.paths.forEach(function (p) {
      if (p.pts.length < 2) return;
      o.push('<polyline class="' + (p.cls || "path") + '" points="' + p.pts.map(function (q) { return at(q).join(","); }).join(" ") + '"/>');
    });
    d.dots.concat(gx.dots).forEach(function (x) {
      var a = at(x.p);
      o.push('<circle class="' + (x.kind ? "mark k-" + x.kind : x.cls) + '"' + (x.id ? ' data-id="' + esc(x.id) + '"' : "") + ' cx="' + a[0] + '" cy="' + a[1] + '" r="' + (x.kind ? 9 : x.cls === "gapdot" ? 4 : 7) + '"/>');
      if (x.label) o.push('<text class="lbl" x="' + a[0] + '" y="' + (+a[1] - 14) + '" text-anchor="middle">' + esc(x.label) + "</text>");
    });
    if (d.me) {
      var m = at(d.me), ms = meShape(), sc = ms.px / (ms.k === "pickup" ? 104 : ms.k === "dot" ? 26 : 56);
      if (ms.k === "dot") o.push('<circle class="me" cx="' + m[0] + '" cy="' + m[1] + '" r="8"/>');
      else o.push('<g class="meg" data-at="translate(' + m[0] + " " + m[1] + ") scale(" + sc.toFixed(3) + ')" transform="translate(' + m[0] + " " + m[1] + ") scale(" + sc.toFixed(3) + ") rotate(" + meDeg().toFixed(1) + ')">' + ms.svg + "</g>");
    }
    o.push("</g></g>");
    svg.innerHTML = o.join("");
    area_rotate(svg.parentNode);
  }
  /* The plain map under his fingers: one drags it, two pinch it, a double tap brings it closer.
     While the fingers move only a transform changes; when they lift it is drawn anew. */
  function svgGestures(svg) {
    var pts = {}, base = null, lastTap = 0;
    function list() { return Object.keys(pts).map(function (id) { return pts[id]; }); }
    function frame() {
      var l = list();
      if (l.length > 1) return { c: [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2], d: Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) || 1 };
      return l.length ? { c: l[0], d: 0 } : null;
    }
    function now() { var f = frame(); return base && f ? { sc: base.d && f.d ? f.d / base.d : 1, c0: base.c, c1: f.c } : null; }
    function fold(g) {
      if (!g || !svg._fit) return;
      var V = svg._v || (svg._v = { k: 1, x: 0, y: 0 }), sc = Math.max(0.05 / V.k, Math.min(40 / V.k, g.sc));
      var C = [svg._fit.W / 2, svg._fit.midY];
      V.x = g.c1[0] + sc * (C[0] + V.x - g.c0[0]) - C[0];
      V.y = g.c1[1] + sc * (C[1] + V.y - g.c0[1]) - C[1];
      V.k *= sc; V.held = true;
    }
    function pos(e) { var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, q = vb && vb.width ? vb.width / r.width : 1; return [(e.clientX - r.left) * q, (e.clientY - r.top) * q]; }
    function redraw() { var z = svg.querySelector(".zoomg"); if (z) z.removeAttribute("transform"); var a = svg.parentNode; if (a._d) paintSvg(svg, a._d); }
    svg.addEventListener("pointerdown", function (e) {
      if (!svg._fit) return;
      fold(now());
      pts[e.pointerId] = pos(e); base = frame(); base.t = Date.now(); base.moved = false;
      try { svg.setPointerCapture(e.pointerId); } catch (x) {}
    });
    svg.addEventListener("pointermove", function (e) {
      if (!(e.pointerId in pts)) return;
      pts[e.pointerId] = pos(e);
      var g = now(), z = svg.querySelector(".zoomg");
      if (!g || !z) return;
      if (Math.hypot(g.c1[0] - g.c0[0], g.c1[1] - g.c0[1]) > 4 || Math.abs(g.sc - 1) > 0.02) base.moved = true;
      if (base.moved) z.setAttribute("transform", "translate(" + g.c1[0] + " " + g.c1[1] + ") scale(" + g.sc + ") translate(" + -g.c0[0] + " " + -g.c0[1] + ")");
    });
    function up(e) {
      if (!(e.pointerId in pts)) return;
      var g = now(), moved = base && base.moved, single = list().length === 1;
      if (moved) fold(g);
      delete pts[e.pointerId];
      base = frame(); if (base) { base.t = Date.now(); base.moved = false; }
      if (moved) { redraw(); return; }
      if (single && e.type === "pointerup") {
        if (Date.now() - lastTap < 320) { lastTap = 0; var p = pos(e); fold({ sc: 2, c0: p, c1: p }); redraw(); }
        else lastTap = Date.now();
      }
    }
    svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
    /* The iPhone would otherwise take the fingers for the page (scroll, zoom) and cancel these. */
    /* (A single touch start is left alone, so tapping a saved place still opens it.) */
    svg.addEventListener("touchstart", function (e) { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
    svg.addEventListener("touchmove", function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  }
  /* The page itself never zooms (the iPhone would zoom the whole screen and hide the panel). */
  ["gesturestart", "gesturechange"].forEach(function (t) { document.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false }); });
  window.addEventListener("online", function () { NET.ok = true; repaint(); });
  window.addEventListener("offline", function () { NET.ok = false; repaint(); });
  function repaint() {
    AREAS.forEach(function (id) {
      var a = $(id);
      if (a._map) { if (NET.ok) { a._map.tilesBad = false; a._map.errs = 0; } satLayer(a); return; }
      if (NET.ok) a._mapBad = false;   /* the map could not load before; try again now there is net */
      if (a._d && !a.closest("[hidden]")) paint(a, a._d);
    });
  }

  /* ---------- the three screens ---------- */
  var VIEW = "home";
  function show(v, push) {
    VIEW = v;
    $("vHome").hidden = v !== "home"; $("vRec").hidden = v !== "rec"; $("vGo").hidden = v !== "go"; $("vAll").hidden = v !== "all";
    document.body.classList.toggle("full-on", v !== "home");
    $("recBtn").hidden = !!LIVE; $("recOpen").hidden = !LIVE;
    paintGoBars();
    var a = v === "rec" ? $("recArea") : v === "go" ? $("goArea") : v === "all" ? $("allArea") : null;
    if (a) {
      a.querySelector(".draw")._v = null;   /* each time a screen opens, the plain map fits again */
      if (a._map) a._map.map.invalidateSize();
      if (a._d) paint(a, a._d);
    } else paintLists();
    if (push) try { history.pushState({ v: v }, "", location.href); } catch (e) {}
  }
  function openAll() {
    closeShared();
    var a = $("allArea");
    if (a._map) a._map.fitted = a._map.follow = false;
    a._d = { paths: [], dots: markDots(true), me: G.fix && Date.now() - G.fix.t < 300000 ? G.fix.p : null, follow: false };
    show("all", true);
    paint(a, a._d);
  }
  function back() { if (history.state && history.state.v) history.back(); else { if (GO) stopGo(); show("home"); } }

  /* ---------- recording ---------- */
  var LIVE = null, liveTimer = 0, liveSaved = 0;
  function startRec(resume) {
    if (GO) stopGo();
    if (!resume) LIVE = { id: uid(), start: Date.now(), pts: [] };
    save(K_LIVE, LIVE);
    if ($("recArea")._map) $("recArea")._map.fitted = $("recArea")._map.follow = false;
    if (ORIENT === "head" && !resume) startHeading();
    show("rec", !(resume && history.state && history.state.v === "rec"));
    liveOn();
  }
  function liveOn() {
    watchOn(onRecFix);
    wakeOn();
    clearInterval(liveTimer);
    liveTimer = setInterval(paintRec, 1000);
    paintRec();
  }
  function onRecFix(f) {
    if (!LIVE) return;
    var last = LIVE.pts[LIVE.pts.length - 1];
    if (f.acc > (LIVE.pts.length ? MAX_ACC : 100)) return;
    if (last && dist(last, f.p) < Math.max(MIN_STEP, f.acc * 0.5)) return;
    var np = [r5(f.p[0]), r5(f.p[1]), Math.round(f.t / 1000)];
    /* No fixes for a while and then far off: the page was away (Safari left, screen locked), so
       this stretch was not recorded. A fourth 1 marks it; it is drawn as a gap, not as the way. */
    if (last && last[2] && np[2] - last[2] >= GAP_S && dist(last, np) >= GAP_M) np.push(1);
    LIVE.pts.push(np);
    /* A long recording is thinned as it grows: points that add nothing to its shape go (the last
       few hundred stay as they are), so a whole day's drive still fits on the phone. */
    if (LIVE.pts.length > (LIVE.packAt || 3000)) {
      var cut = LIVE.pts.length - 300;
      LIVE.pts = simplify(LIVE.pts.slice(0, cut + 1), 2).concat(LIVE.pts.slice(cut + 1));
      LIVE.packAt = LIVE.pts.length + 1500;
    }

    /* Every point is kept on the phone as it comes (Abdullah, 9 Dec 2026: in the desert the phone
       gets hot and throws the page away), so a page that comes back can carry on. */
    liveSaved = Date.now(); save(K_LIVE, LIVE);
    paintRec();
    if (GO && VIEW === "go") paintGo(f.p);
  }
  function paintRec() {
    if (!LIVE) return;
    $("recDist").textContent = distWord(pathLen(LIVE.pts));
    $("recTime").textContent = timeWord(Date.now() - LIVE.start);
    var area = $("recArea");
    if (!area._last || area._last !== LIVE.pts.length || (G.fix && area._me !== G.fix.t)) {
      area._last = LIVE.pts.length; area._me = G.fix && G.fix.t;
      var me = G.fix ? G.fix.p : null, o = goLayers(me);
      paint(area, { paths: o.paths.concat([{ pts: LIVE.pts, cls: "path" }]), dots: (LIVE.pts.length ? [{ p: LIVE.pts[0], cls: "start" }] : []).concat(o.dots), me: me, follow: true, zoom: 17 });
    }
  }
  function stopRec() {
    if (!LIVE) return;
    save(K_LIVE, LIVE);
    var pts = LIVE.pts, def = dateName(LIVE.start);
    if (pts.length < 2) {
      sheet({ title: "ما تسجّل شي بعد", meta: "لازم تمشي شوي عشان ينحفظ المسار.",
        acts: [{ t: "كمّل التسجيل", main: true }, { t: "وقّف بدون حفظ", danger: true, fn: endRec }] });
      return;
    }
    sheet({ title: "احفظ المسار", meta: distWord(pathLen(pts)) + "، " + timeWord(Date.now() - LIVE.start), input: "", placeholder: def,
      acts: [{ t: "احفظ", main: true, fn: function (name) {
        var one = saveLive(name);
        if (!one) return false;
        endRec();
        keepFile(one);
      } }, { t: "كمّل التسجيل" }, { t: "لا تحفظ", danger: true, fn: function () {
        sheet({ title: "أكيد ما تبي تحفظه؟", acts: [{ t: "لا تحفظ", danger: true, main: true, fn: endRec }, { t: "ارجع" }] });
        return false;
      } }] });
  }
  function saveLive(name, end) {
    var clean = simplify(LIVE.pts, 3), def = dateName(LIVE.start), tr = load(K_TRACKS, []);
    var one = { id: LIVE.id, name: (name || "").trim() || def, at: LIVE.start, end: end || Date.now(), pts: clean, len: Math.round(pathLen(clean)) };
    tr.unshift(one);
    if (!save(K_TRACKS, tr)) return null;
    /* The saved path starts there, so its start mark is no longer needed. */
    if (typeof LIVE.marked === "string") save(K_MARKS, load(K_MARKS, []).filter(function (m) { return m.id !== LIVE.marked; }));
    toast("انحفظ المسار");
    return one;
  }
  /* After every saved path, the offer to keep it on the phone as a file too (Abdullah, 9 Dec
     2026): in the phone's Files, it stays even if the browser's data goes. (A tap is needed: the
     phone's share sheet opens only from one.) */
  function keepFile(tr) {
    setTimeout(function () {
      sheet({ title: "نزّل المسار على تلفونك؟", meta: "ينحفظ ملف المسار في ملفات التلفون، ويبقى عندك حتى لو انمسحت بيانات الموقع.",
        acts: [{ t: "نزّل الملف", main: true, fn: function () { shareTrack(tr); } }, { t: "بعدين" }] });
    }, 450);
  }
  function endRec() {
    LIVE = null;
    if (!GO) stopHeading();
    try { localStorage.removeItem(K_LIVE); } catch (e) {}
    clearInterval(liveTimer);
    watchOff(onRecFix);
    if (!busy()) wakeOff();
    if (VIEW === "rec") back(); else show(VIEW);
    $("goRec").hidden = true;
  }

  /* ---------- marks ---------- */
  /* Saving a place: what it is (one tap), and its name, which starts as the kind's own name. */
  function placeSheet(title, meta, p, after, name) {
    var kind = name ? "pin" : "camp";   /* a place found by its name keeps that name, as «غيره» */
    sheet({ title: title, meta: meta, input: name || kindOf(kind).t, placeholder: name ? "اكتب اسمه" : kindOf(kind).t, chips: { value: kind, on: function (k) {
      var inp = $("sheetInput"), was = KINDS.some(function (x) { return x.k !== "pin" && x.t === inp.value.trim(); }) || !inp.value.trim();
      kind = k;
      if (was) inp.value = k === "pin" ? "" : kindOf(k).t;
      inp.placeholder = k === "pin" ? "اكتب اسمه" : kindOf(k).t;
      if (k === "pin") inp.focus();
    } }, acts: [{ t: "احفظ", main: true, fn: function (name) {
      var nm = (name || "").trim() || (kind === "pin" ? "موقع " + clock(new Date()) : kindOf(kind).t);
      var m = load(K_MARKS, []);
      m.unshift({ id: uid(), name: nm, kind: kind, lat: r5(p[0]), lon: r5(p[1]), at: Date.now() });
      if (!save(K_MARKS, m)) return false;
      paintLists(); toast("انحفظ الموقع");
      if (after) after();
    } }, { t: "إلغاء" }] });
  }
  function addMark() {
    fixNow().then(function (f) { placeSheet("احفظ موقعك", "دقة الموقع " + Math.round(f.acc) + " متر", f.p, function () { if (LIVE && VIEW === "rec") { $("recArea")._last = null; paintRec(); } }); }, function () {});
  }

  /* ---------- sending where he is ---------- */
  function dms(v, pos, neg) {
    var a = Math.abs(v), d = Math.floor(a), mf = (a - d) * 60, m = Math.floor(mf), s = ((mf - m) * 60).toFixed(1);
    if (s === "60.0") { s = "0.0"; m++; } if (m === 60) { m = 0; d++; }
    return d + "°" + (m < 10 ? "0" : "") + m + "'" + (s.length < 4 ? "0" : "") + s + '"' + (v >= 0 ? pos : neg);
  }
  function message(p, title, acc, noLink) {
    var la = p[0].toFixed(6), lo = p[1].toFixed(6);
    return [title + ":"].concat(noLink ? [] : ["https://maps.google.com/?q=" + la + "," + lo, ""])
      .concat([la + ", " + lo, dms(p[0], "N", "S") + " " + dms(p[1], "E", "W")])
      .concat(acc ? ["الدقة تقريباً " + Math.round(acc) + " متر"] : []).join("\n");
  }
  /* Is there net? Two quick checks (Google's and Apple's), the first to answer wins. Only a clear
     «no» counts as no net: a slow answer (a phone waking its radio can take over a second) is
     taken as net, so the Google link is not dropped by mistake (Abdullah, 9 Dec 2026). And the
     link itself carries the numbers, so even a link alone still says where. */
  function netUp() {
    if (navigator.onLine === false) return Promise.resolve(false);
    return new Promise(function (ok) {
      var left = 2, done = false, end = function (v) { if (!done) { done = true; clearTimeout(t); ok(v); } };
      var t = setTimeout(function () { end(true); }, 2500);
      ["https://www.google.com/generate_204", "https://captive.apple.com/hotspot-detect.html"].forEach(function (u) {
        fetch(u, { mode: "no-cors", cache: "no-store", credentials: "omit" }).then(function () { end(true); }, function () { if (--left === 0) end(false); });
      });
    });
  }
  /* Without net, WhatsApp cannot make the preview of a link, and then keeps the link alone and
     drops the rest (seen on Abdullah's iPhone, 8 Dec 2026). So with no net the message goes
     without the link: the numbers in both forms, which work anywhere. */
  function waMessage(p, title, acc) {
    return netUp().then(function (up) { return message(p, title, acc, !up); });
  }
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var MOBILE = IOS || /Android/i.test(navigator.userAgent);
  function sendWa(text) { window.location.href = (MOBILE ? "whatsapp://send?text=" : "https://wa.me/?text=") + encodeURIComponent(text); }
  function sendSms(text) { window.location.href = "sms:" + (IOS ? "&" : "?") + "body=" + encodeURIComponent(text); }
  function sendMine(how) {
    fixNow().then(function (f) {
      if (how === "sms") sendSms(message(f.p, "موقعي الحين", f.acc));
      else waMessage(f.p, "موقعي الحين", f.acc).then(sendWa);
    }, function () {});
  }

  /* ---------- sounds: the iPhone cannot vibrate for a web page, so it beeps ---------- */
  var AC = null;
  function audioOn() {      /* must run inside a tap, or Safari keeps it silent */
    try {
      if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (C) AC = new C(); }
      if (AC && AC.state === "suspended") AC.resume();
    } catch (e) {}
  }
  function beep(kind) {
    if (!AC) return;
    try {
      if (AC.state === "suspended") AC.resume();
      var notes = kind === "here" ? [660, 880, 1100] : [440, 330], t0 = AC.currentTime + 0.02;
      notes.forEach(function (f, i) {
        var o = AC.createOscillator(), g = AC.createGain(), t = t0 + i * 0.22;
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + 0.21);
      });
    } catch (e) {}
  }

  /* ---------- going back: along a path, or straight to a mark ---------- */
  var GO = null, H = { compass: null, smooth: null, gps: null, gpsAt: 0, on: false };
  function startHeading() {
    if (H.on) return;
    H.on = true;
    var add = function () {
      if ("ondeviceorientationabsolute" in window) window.addEventListener("deviceorientationabsolute", onOri);
      else window.addEventListener("deviceorientation", onOri);
    };
    var D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === "function") D.requestPermission().then(function (s) { if (s === "granted") add(); }, function () {});
    else add();
  }
  function stopHeading() {
    H.on = false;
    window.removeEventListener("deviceorientationabsolute", onOri);
    window.removeEventListener("deviceorientation", onOri);
  }
  function onOri(e) {
    var h = null;
    if (typeof e.webkitCompassHeading === "number" && !isNaN(e.webkitCompassHeading)) h = e.webkitCompassHeading;
    else if ((e.absolute || e.type === "deviceorientationabsolute") && e.alpha !== null) h = 360 - e.alpha;
    if (h === null) return;
    var so = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    h = (h + so + 360) % 360;
    if (H.smooth === null) H.smooth = h;
    else { var d = ((h - H.smooth + 540) % 360) - 180; H.smooth = (H.smooth + d * 0.25 + 360) % 360; }
    H.compass = H.smooth;
    drawArrow();
    turnMaps();
  }
  /* Driving, the compass inside a car is not to be trusted: the way the car moves is. */
  function heading() { return G.fix && G.fix.head !== null && Date.now() - G.fix.t < 5000 ? G.fix.head : H.compass; }
  var arrowRaf = 0;
  function drawArrow() {
    if (arrowRaf || !GO) return;
    arrowRaf = requestAnimationFrame(function () {
      arrowRaf = 0;
      if (!GO) return;
      var hd = heading(), h = hd === null ? 0 : hd;
      $("dialRot").setAttribute("transform", "rotate(" + (-h).toFixed(1) + ")");
      $("arrowRot").setAttribute("transform", "rotate(" + (GO.brg === null ? 0 : GO.brg - h).toFixed(1) + ")");
      $("arrowRot").style.visibility = GO.brg === null ? "hidden" : "";
    });
  }

  /* to: "start" (back along it) or "end" (along it, as a friend drove it). */
  function goTrack(tr, to) {
    if (!tr.pts || tr.pts.length < 2) { toast("هالمسار ما فيه نقاط"); return; }
    var route = to === "start" ? tr.pts.slice().reverse() : tr.pts.slice();
    var cum = [0];
    for (var i = 1; i < route.length; i++) cum.push(cum[i - 1] + dist(route[i - 1], route[i]));
    startGo({ kind: "track", tid: tr.id || null, name: tr.name, title: to === "start" ? "ردّني لأوله" : "ودّني لآخره", route: route, cum: cum, idx: -1, done: 0, brg: null });
  }
  function backNow() {
    if (!LIVE || LIVE.pts.length < 2) { toast("ما مشيت شي بعد"); return; }
    goTrack({ name: "أول التسجيل", pts: LIVE.pts.slice() }, "start");
  }
  function goMark(m) { startGo({ kind: "mark", name: m.name, title: "ودّني له", goal: [m.lat, m.lon], brg: null }); }
  /* A destination stays until he cancels it or gets there, whichever screen he is on, and over
     a reload. If he is not recording, it starts a recording of the way he goes (no start mark),
     and at the end he is asked whether to keep it. Both show on both screens. */
  function startGo(g, restoring) {
    if (!restoring) { audioOn(); startHeading(); }   /* while the tap still counts: Safari asks for the compass only then */
    GO = g;
    if (!LIVE) { LIVE = { id: uid(), start: Date.now(), pts: [], auto: true, marked: true }; save(K_LIVE, LIVE); liveOn(); }
    saveGo();
    $("goTitle").textContent = g.name;
    $("goDist").textContent = "…"; $("goSub").textContent = "ندوّر على موقعك…";
    if ($("goArea")._map) $("goArea")._map.fitted = $("goArea")._map.follow = false;
    $("goArea")._d = null;
    $("goRec").hidden = !LIVE;
    show("go", !(restoring && history.state && history.state.v === "go"));
    var watching = G.watch !== null;
    watchOn(onGoFix);
    wakeOn();
    if (watching && G.fix && Date.now() - G.fix.t < 15000) onGoFix(G.fix);
    else paintGo(null);
  }
  function saveGo() {
    if (!GO) { try { localStorage.removeItem(K_GO); } catch (e) {} return; }
    save(K_GO, { kind: GO.kind, tid: GO.tid || null, name: GO.name, title: GO.title, goal: GO.goal, route: GO.route });
  }
  /* Done with the destination: arrived, or cancelled. A recording it started is offered for saving. */
  function finishGo(arrived) {
    if (!GO) return;
    var auto = LIVE && LIVE.auto;
    if (auto && LIVE.pts.length >= 2) {
      var def = dateName(LIVE.start);
      sheet({ title: arrived ? "وصلت، تحفظ المسار؟" : "تحفظ المسار اللي مشيته؟", meta: distWord(pathLen(LIVE.pts)) + "، " + timeWord(Date.now() - LIVE.start),
        input: "", placeholder: def, acts: [
          { t: "احفظ المسار", main: true, fn: function (name) { var one = saveLive(name); if (!one) return false; endRec(); stopGo(); paintLists(); keepFile(one); } },
          { t: "لا تحفظ", fn: function () { endRec(); stopGo(); } },
          { t: arrived ? "كمّل" : "ارجع" }] });
      return;
    }
    if (auto) endRec();
    stopGo();
  }
  function stopGo() {
    if (!GO) return;
    GO = null;
    saveGo();
    watchOff(onGoFix);
    if (!(LIVE && ORIENT === "head")) stopHeading();
    if (!busy()) wakeOff();
    if (VIEW === "go") { if (history.state && history.state.v === "go") history.back(); else show(LIVE ? "rec" : "home"); }
    else show(VIEW);
  }
  /* His average speed on the way, from the last quarter of an hour of the recording (or all of
     it if shorter), stops included; and from it, the time left. Nothing until he has gone a
     minute and fifty metres. */
  /* His speed and the time left: both on the last three minutes (Abdullah, 9 Dec 2026: ten was
     too slow to follow him). */
  var SPEED_S = 180;
  /* His speed right now (Abdullah, 9 Dec 2026: the average alone read 59 while he drove 90): as the
     phone gives it, else from his last two points; no new point for fifteen seconds is standing. */
  function speedHere() {
    if (G.fix && Date.now() - G.at < 10000 && G.fix.spd !== null) return G.fix.spd;
    if (!LIVE || LIVE.pts.length < 2) return null;
    var a = LIVE.pts[LIVE.pts.length - 2], b = LIVE.pts[LIVE.pts.length - 1], now = Date.now() / 1000;
    if (!b[2] || !a[2]) return null;
    if (now - b[2] > 15) return 0;
    return b[2] > a[2] ? dist(a, b) / (b[2] - a[2]) : null;
  }
  /* Stops do not count (Abdullah, 9 Dec 2026: at a red light the time left grew from a quarter
     of an hour to an hour and a half). Only the stretches where he moved at two km an hour or more
     make the average and the time left, over his last three minutes of moving, however long ago
     they started; so standing still keeps the last sensible numbers. Two, not five, so a walk
     still counts. */
  var MOVING = 2 / 3.6;   /* metres a second */
  /* His last three minutes of moving, newest first: [from, to, metres, seconds]; «me» (where he
     is now) closes the list. */
  function movedLast(me) {
    var pts = LIVE ? LIVE.pts.filter(function (p) { return p[2]; }) : [], out = [], t = 0;
    if (me) pts = pts.concat([[me[0], me[1], Date.now() / 1000]]);
    for (var i = pts.length - 1; i > 0 && t < SPEED_S; i--) {
      var a = pts[i - 1], b = pts[i], dt = b[2] - a[2], d = dt > 0 ? dist(a, b) : 0;
      /* A stretch the page was away for (marked 1) is not his speed either. */
      if (dt > 0 && b[3] !== 1 && d / dt >= MOVING) { out.push([a, b, d, dt]); t += dt; }
      else out.push([a, b, d, 0]);
    }
    return out;
  }
  function speedNow() {
    if (!LIVE || LIVE.pts.length < 2) return null;
    var d = 0, t = 0;
    movedLast(null).forEach(function (s) { if (s[3]) { d += s[2]; t += s[3]; } });
    if (t < 60 || d < 50) return null;
    return d / t;   /* metres a second */
  }
  /* How fast the distance to the place is really shrinking (Abdullah, 8 Dec 2026), on the last
     three minutes, so a place on his right side does not look near because he drives fast, and a
     turn shows within a minute or so. Metres a second; 0 or less when he is not getting closer;
     null too early (less than a minute moving). */
  var APPROACH_S = SPEED_S;
  function approachNow(target, me) {
    if (!LIVE || !target || !me) return null;
    /* The clock here runs only while he moves: a stop adds no time. */
    /* Only since the last stretch the page was away for (Abdullah, 11 Dec 2026: 40 km at 117 km an
       hour showed 8 minutes). Across it the distance jumps with no time, which made him look three
       times faster; with under a minute since, his speed stands in. */
    var segs = movedLast(me), c = 0, S = [[0, dist(me, target)]], gap = false;
    for (var i = 0; i < segs.length; i++) {
      var sg = segs[i];
      if (sg[1][3] === 1) { gap = true; break; }
      if (!sg[3]) continue;
      c -= sg[3]; S.unshift([c, dist(sg[0], target)]);
    }
    if (S.length < 3 || -c < 60) return gap ? speedNow() : null;
    var st = 0, sr = 0;
    S.forEach(function (x) { st += x[0]; sr += x[1]; });
    var mt = st / S.length, mr = sr / S.length, num = 0, den = 0;   /* the straight line that fits the distance over time */
    S.forEach(function (x) { num += (x[0] - mt) * (x[1] - mr); den += (x[0] - mt) * (x[0] - mt); });
    return den ? -num / den : null;
  }
  function minsWord(n) { return n === 1 ? "دقيقة" : n === 2 ? "دقيقتين" : n <= 10 ? n + " دقايق" : n + " دقيقة"; }
  function etaWord(sec) {
    var m = Math.max(1, Math.round(sec / 60)), h = Math.floor(m / 60), r = m % 60;
    if (!h) return minsWord(m);
    var hw = h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? h + " ساعات" : h + " ساعة";
    return r ? hw + " و" + minsWord(r) : hw;
  }
  /* What the destination adds to a map: the straight line to a coordinate, or the path to follow. */
  function markDots(labels) {
    return load(K_MARKS, []).map(function (m) { return { p: [m.lat, m.lon], kind: m.kind || "pin", id: m.id, label: labels ? m.name : "" }; });
  }
  function goLayers(me) {
    if (!GO) return { paths: [], dots: markDots(false) };
    if (GO.kind === "mark") return { paths: [{ pts: me ? [me, GO.goal] : [], cls: "line" }], dots: markDots(false).concat([{ p: GO.goal, cls: "mark" }]) };
    var r = GO.route, k = Math.max(0, GO.idx) + 1;
    return { paths: [{ pts: r.slice(0, k + 1), cls: "done" }, { pts: r.slice(Math.max(0, k - 1)), cls: "route" }, { pts: me ? [me, r[r.length - 1]] : [], cls: "line" }], dots: markDots(false).concat([{ p: r[r.length - 1], cls: "end" }]) };
  }
  /* The destination, in a line, on the recording screen and the main list. */
  /* The card on the right: what is left and when he gets there (only when going somewhere and
     getting closer), his speed now and the average of the last three minutes; «-» for what is
     not known yet. Filled on every fix and every second. */
  function paintStats() {
    if (VIEW !== "rec" && VIEW !== "go") return;
    var two = function (n) { return (n < 10 ? "0" : "") + n; };
    var set = function (k, v, u) {
      Array.prototype.forEach.call(document.querySelectorAll('.stats [data-s="' + k + '"]'), function (c) {
        c.classList.toggle("none", v === null);
        c.querySelector(".v").textContent = v === null ? "-" : v;
        c.querySelector(".u").textContent = v === null ? "" : u;
      });
    };
    var eta = GO && !GO.here && GO.eta && Date.now() - GO.etaAt < 30000 ? GO.eta : null;
    if (eta !== null) {
      var m = Math.max(1, Math.round(eta / 60)), at = new Date(Date.now() + eta * 1000), h = at.getHours();
      if (m < 60) set("left", String(m), m === 1 || m > 10 ? "دقيقة" : "دقايق");
      else set("left", Math.floor(m / 60) + ":" + two(m % 60), "ساعة");
      set("eta", (h % 12 || 12) + ":" + two(at.getMinutes()), h < 12 ? "AM" : "PM");
    } else { set("left", null); set("eta", null); }
    var vh = speedHere(), av = speedNow();
    set("spd", vh === null ? null : String(Math.round(vh * 3.6)), "كيلو");
    set("avg", av === null || av === undefined ? null : String(Math.round(av * 3.6)), "كيلو");
  }
  setInterval(paintStats, 1000);
  function paintGoBars() {
    var t = GO ? GO.name + "، " + (GO.summary || "…") : "";
    $("goChip").hidden = !GO; $("goChip").textContent = t;
    $("goOpen").hidden = !GO || VIEW !== "home"; $("goOpen").textContent = GO ? "رايح " + t : "";
  }
  /* Where along the route he is: the nearest bit of it, near where he was last. */
  function nearest(route, me, from, to) {
    var best = { d: Infinity, j: 0, t: 0 };
    for (var j = Math.max(0, from); j < Math.min(route.length - 1, to); j++) {
      var A = xy(me, route[j]), B = xy(me, route[j + 1]), dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy;
      var t = L ? Math.max(0, Math.min(1, -(A[0] * dx + A[1] * dy) / L)) : 0;
      var px = A[0] + t * dx, py = A[1] + t * dy, d = Math.sqrt(px * px + py * py);
      if (d < best.d) best = { d: d, j: j, t: t };
    }
    return best;
  }
  function pointAt(route, cum, s) {
    if (s >= cum[cum.length - 1]) return route[route.length - 1];
    var j = 0;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    var seg = cum[j + 1] - cum[j], t = seg ? (s - cum[j]) / seg : 0;
    return [route[j][0] + (route[j + 1][0] - route[j][0]) * t, route[j][1] + (route[j + 1][1] - route[j][1]) * t];
  }
  function onGoFix(f) {
    if (!GO) return;
    var me = f.p, card = document.querySelector(".go"), sub, left, off = false, here = false;
    var tgt = GO.kind === "mark" ? GO.goal : GO.route[GO.route.length - 1];
    if (GO.kind === "mark") {
      left = dist(me, GO.goal);
      GO.brg = bearing(me, GO.goal);
      here = left <= Math.max(ARRIVED, f.acc);
      sub = here ? "وصلت" : dir8(GO.brg);
    } else {
      var r = GO.route, n;
      if (r.length < 2) { GO.brg = bearing(me, r[0]); left = dist(me, r[0]); }
      else {
        n = GO.idx < 0 ? null : nearest(r, me, GO.idx - 20, GO.idx + 400);
        if (!n || n.d > 200) n = nearest(r, me, 0, r.length);
        GO.idx = n.j;
        var s = GO.cum[n.j] + n.t * (GO.cum[n.j + 1] - GO.cum[n.j]), on = r.length > 1 ? n.d : 0;
        GO.done = s;
        /* The path is shown, but he need not keep to it (Abdullah, 8 Dec 2026): the arrow and the
           dashed line point straight at its end, and how far is straight there. */
        var end = r[r.length - 1], away = on > Math.max(OFF_PATH, f.acc * 1.5);
        left = dist(me, end);
        here = left <= Math.max(ARRIVED, f.acc);
        GO.brg = bearing(me, end);
        sub = here ? "وصلت" : dir8(GO.brg) + (away ? "، بعيد عن المسار " + distWord(on) : "، على المسار");
      }
    }
    if (here && !GO.arrived) { beep("here"); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
    if (off && !here && (!GO.offAt || Date.now() - GO.offAt > 45000)) { GO.offAt = Date.now(); beep("off"); if (navigator.vibrate) navigator.vibrate([400]); }
    if (!off) GO.offAt = 0;
    if (here && !GO.arrived && LIVE && LIVE.auto && !GO.asked && LIVE.pts.length >= 2) { GO.asked = true; finishGo(true); }
    GO.arrived = here;
    card.classList.toggle("off", off && !here);
    card.classList.toggle("here", here);
    $("goDist").textContent = here ? "وصلت" : "باقي " + distWord(left);
    var v = here ? null : speedNow(), a = here || !v ? null : approachNow(tgt, me);
    var near = a !== null && a > 0.3, eta = near ? left / a : null;   /* 0.3 m/s: about one km an hour */
    GO.eta = eta; GO.etaAt = Date.now(); GO.here = here;   /* for the card on the right */
    paintStats();
    GO.summary = here ? "وصلت" : "باقي " + distWord(left) + (eta ? "، توصل بعد " + etaWord(eta) : GO.brg !== null ? "، " + dir8(GO.brg) : "");
    paintGoBars();
    $("goSub").textContent = here ? "" : sub;
    drawArrow();
    paintGo(me);
  }
  function paintGo(me) {
    if (!GO) return;
    var o = goLayers(me), walk = LIVE ? LIVE.pts : [];
    paint($("goArea"), { paths: o.paths.concat([{ pts: walk, cls: "walk" }]), dots: (walk.length ? [{ p: walk[0], cls: "start" }] : []).concat(o.dots), me: me, follow: true, zoom: 16 });
  }

  /* ---------- going to a coordinate he was sent ---------- */
  /* Every way a place gets passed around: "29.1, 47.5" (Arabic digits too), degrees with
     minutes and seconds and N/E or ش/ق, a link from Google, Apple, Waze or OsmAnd, geo:,
     a plus code, UTM or MGRS. Short Google links are opened by the backend (needs net). */
  var OLC = "23456789CFGHJMPQRVWX", OLC_RES = [20, 1, 0.05, 0.0025, 0.000125];
  function olcDecode(code) {
    var c = code.toUpperCase().replace("+", "").replace(/0+$/, ""), la = -90, lo = -180, r = 20;
    for (var i = 0; i < Math.min(c.length, 10); i += 2) {
      r = OLC_RES[i / 2];
      la += OLC.indexOf(c[i]) * r;
      if (i + 1 < c.length) lo += OLC.indexOf(c[i + 1]) * r;
    }
    return [la + r / 2, lo + r / 2];
  }
  function olcEncode(la, lo) {
    la = Math.min(89.9999999, Math.max(-90, la)) + 90; lo = ((lo + 180) % 360 + 360) % 360;
    var out = "";
    for (var i = 0; i < 5; i++) {
      var r = OLC_RES[i], a = Math.floor(la / r + 1e-9), b = Math.floor(lo / r + 1e-9);
      la -= a * r; lo -= b * r; out += OLC[a] + OLC[b];
      if (i === 3) out += "+";
    }
    return out;
  }
  /* A short plus code ("9XGG+9X") is completed from where he is, or from Kuwait. */
  function olcRecover(code, ref) {
    code = code.toUpperCase();
    var pad = 8 - code.indexOf("+");
    if (pad <= 0) return olcDecode(code);
    var res = Math.pow(20, 2 - pad / 2), half = res / 2;
    var p = olcDecode(olcEncode(ref[0], ref[1]).slice(0, pad) + code);
    if (p[0] - ref[0] > half) p[0] -= res; else if (p[0] - ref[0] < -half) p[0] += res;
    if (p[1] - ref[1] > half) p[1] -= res; else if (p[1] - ref[1] < -half) p[1] += res;
    return p;
  }
  /* UTM to latitude and longitude (WGS 84). */
  var UA = 6378137, UF = 1 / 298.257223563, UK = 0.9996, UE2 = UF * (2 - UF), UEP = UE2 / (1 - UE2);
  function meridian(phi) {
    var e2 = UE2;
    return UA * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 * e2 * e2 / 256) * phi - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 * e2 * e2 / 1024) * Math.sin(2 * phi) +
      (15 * e2 * e2 / 256 + 45 * e2 * e2 * e2 / 1024) * Math.sin(4 * phi) - (35 * e2 * e2 * e2 / 3072) * Math.sin(6 * phi));
  }
  function utmToLL(zone, south, E, N) {
    var x = E - 500000, y = south ? N - 10000000 : N, e2 = UE2;
    var mu = y / UK / (UA * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 * e2 * e2 / 256));
    var e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
    var p = mu + (3 * e1 / 2 - 27 * Math.pow(e1, 3) / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * Math.pow(e1, 4) / 32) * Math.sin(4 * mu) +
      (151 * Math.pow(e1, 3) / 96) * Math.sin(6 * mu) + (1097 * Math.pow(e1, 4) / 512) * Math.sin(8 * mu);
    var sp = Math.sin(p), cp = Math.cos(p), tp = Math.tan(p);
    var N1 = UA / Math.sqrt(1 - e2 * sp * sp), T1 = tp * tp, C1 = UEP * cp * cp, R1 = UA * (1 - e2) / Math.pow(1 - e2 * sp * sp, 1.5), D = x / (N1 * UK);
    var lat = p - (N1 * tp / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * UEP) * Math.pow(D, 4) / 24 +
      (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * UEP - 3 * C1 * C1) * Math.pow(D, 6) / 720);
    var lon = (D - (1 + 2 * T1 + C1) * Math.pow(D, 3) / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * UEP + 24 * T1 * T1) * Math.pow(D, 5) / 120) / cp;
    return [lat / RAD, (zone - 1) * 6 - 180 + 3 + lon / RAD];
  }
  var BANDS = "CDEFGHJKLMNPQRSTUVWX";
  function mgrsToLL(zone, band, sq, digits) {
    var k = digits.length / 2, f = Math.pow(10, 5 - k);
    var col = ["ABCDEFGH", "JKLMNPQR", "STUVWXYZ"][(zone - 1) % 3].indexOf(sq[0]);
    var row = ("ABCDEFGHJKLMNPQRSTUV".indexOf(sq[1]) - (zone % 2 === 0 ? 5 : 0) + 20) % 20;
    if (col < 0 || row < 0) return null;
    var E = (col + 1) * 100000 + +digits.slice(0, k) * f + f / 2, n = row * 100000 + +digits.slice(k) * f + f / 2;
    var bi = BANDS.indexOf(band), south = bi < 10, minLat = -80 + 8 * bi;
    var minN = UK * meridian(Math.abs(minLat + (south ? 8 : 0)) * RAD) * (south ? -1 : 1) + (south ? 10000000 : 0) - 100000;
    while (n < minN) n += 2000000;
    return utmToLL(zone, south, E, n);
  }
  function parseCoord(text) {
    var s = String(text || "").replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 0x660; })
      .replace(/[۰-۹]/g, function (c) { return c.charCodeAt(0) - 0x6F0; })
      .replace(/٫/g, ".").replace(/[،٬]/g, ",").trim();
    if (/https?:|www\./i.test(s)) try { s = decodeURIComponent(s.replace(/\+/g, " ")); } catch (e) {}
    var num = "(-?\\d+(?:\\.\\d+)?)", m;
    var ok = function (a, b) { return isFinite(a) && isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 && (a || b) ? [a, b] : null; };
    /* Links: a dropped pin, the usual parameters, geo:, then any pair of long decimals in it. */
    if ((m = s.match(new RegExp("!3d" + num + "!4d" + num)))) return ok(+m[1], +m[2]);
    if ((m = s.match(new RegExp("[?&](?:q|query|ll|sll|daddr|destination|coordinate|center|pin|dest|to)=(?:loc:)?\\s*" + num + "\\s*,\\s*" + num)))) return ok(+m[1], +m[2]);
    if ((m = s.match(new RegExp("[?&]lat=" + num + "&(?:lon|lng|long)=" + num)))) return ok(+m[1], +m[2]);
    if ((m = s.match(new RegExp("geo:" + num + "\\s*,\\s*" + num)))) return ok(+m[1], +m[2]);
    if (/\/maps\/dir\//.test(s)) {
      /* Directions (/dir/from/to): the last place is where he is going, not the map's view (@). */
      var legs = s.replace(/\/@[^/]*/, "").match(/-?\d{1,2}\.\d+\s*,\s*-?\d{1,3}\.\d+/g);
      if (legs) { m = legs[legs.length - 1].split(","); return ok(+m[0], +m[1]); }
    }
    if ((m = s.match(new RegExp("@" + num + "," + num)))) return ok(+m[1], +m[2]);
    if (/https?:|www\.|\.com\/|\.gl\//i.test(s)) {
      m = s.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
      return m ? ok(+m[1], +m[2]) : null;
    }
    /* A plus code, short ones completed from here. */
    if ((m = s.match(/(^|[^0-9A-Z])([23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{0,3})(?![0-9A-Z])/i)) && m[2].indexOf("+") >= 2) {
      var ref = G.fix ? G.fix.p : [29.34, 47.68];
      var pc = m[2].indexOf("+") === 8 ? olcDecode(m[2]) : olcRecover(m[2], ref);
      return ok(pc[0], pc[1]);
    }
    var up = s.toUpperCase();
    /* MGRS: 38R QT 89011 53318, or all run together. */
    if ((m = up.match(/(?:^|[^0-9A-Z])(\d{1,2})\s*([C-HJ-NP-X])\s*([A-HJ-NP-Z])([A-HJ-NP-V])\s*(\d{1,5})\s*(\d{1,5})?(?![0-9A-Z])/))) {
      var dg = m[5] + (m[6] || "");
      if (dg.length % 2 === 0 && dg.length >= 2 && +m[1] >= 1 && +m[1] <= 60 && (!m[6] || m[5].length === m[6].length)) {
        var g = mgrsToLL(+m[1], m[2], m[3] + m[4], dg);
        if (g) return ok(g[0], g[1]);
      }
    }
    /* UTM: 38R 789011 3253318 (easting, then northing). */
    if ((m = up.match(/(?:^|[^0-9A-Z])(\d{1,2})\s*([C-HJ-NP-X])\s+(\d{6}(?:\.\d+)?)\s*M?\s*E?\s*,?\s+(\d{7}(?:\.\d+)?)\s*M?\s*N?(?![0-9A-Z])/))) {
      if (+m[1] >= 1 && +m[1] <= 60) { var u = utmToLL(+m[1], BANDS.indexOf(m[2]) < 10, +m[3], +m[4]); return ok(u[0], u[1]); }
    }
    /* N/S/E/W (or ش ج ق غ, شمال جنوب شرق غرب) before or after the numbers of each half. */
    var ar = up.replace(/شمالا?|ش(?![ا-ي])/g, " N ").replace(/جنوبا?|ج(?![ا-ي])/g, " S ").replace(/شرقا?|ق(?![ا-ي])/g, " E ").replace(/غربا?|غ(?![ا-ي])/g, " W ");
    var toks = ar.replace(/[A-Z]{2,}/g, " ").match(/[NSEW]|\d+(?:\.\d+)?|-/g) || [], hem = toks.filter(function (t) { return /^[NSEW]$/.test(t); });
    var deg = function (ns, neg) { var v = (ns[0] || 0) + (ns[1] || 0) / 60 + (ns[2] || 0) / 3600; return neg ? -v : v; };
    if (hem.length === 2) {
      var pre = /^[NSEW]$/.test(toks[0]), groups = [], cur = null;
      toks.forEach(function (t) {
        if (/^[NSEW]$/.test(t)) {
          if (pre) { cur = { h: t, n: [] }; groups.push(cur); } else if (cur) { cur.h = t; cur = null; }
        } else if (t !== "-") {
          if (!pre && !cur) { cur = { h: null, n: [] }; groups.push(cur); }
          if (cur && cur.n.length < 3) cur.n.push(+t);
        }
      });
      if (groups.length !== 2 || !groups[0].h || !groups[1].h) return null;
      var la = null, lo = null;
      groups.forEach(function (g) { if (/[NS]/.test(g.h)) la = deg(g.n, g.h === "S"); else lo = deg(g.n, g.h === "W"); });
      return la === null || lo === null ? null : ok(la, lo);
    }
    if (hem.length) return null;
    var n = s.match(/-?\d+(?:\.\d+)?/g) || [];
    if (n.length === 2) return ok(+n[0], +n[1]);
    if (n.length === 4 || n.length === 6) {
      var k = n.length / 2, a = n.slice(0, k).map(Number), b = n.slice(k).map(Number);
      return ok(deg(a.map(Math.abs), a[0] < 0), deg(b.map(Math.abs), b[0] < 0));
    }
    return null;
  }
  /* A short Google link (maps.app.goo.gl, goo.gl/maps) only says where it goes when opened,
     and a page may not open it itself; the kashta backend does, and sends back the full link. */
  var API_URL = "https://script.google.com/macros/s/AKfycbwut5GXOptvwtevGKaK68E0LcyDpaDStXCOuZVQK2Fr-kAke0t8rQYhJ1Tw3Cou53gf4A/exec";
  function isShort(s) { return /(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|maps\.google\.com\/\?cid=|share\.google)/i.test(s); }
  function resolveShort(url) {
    return fetch(API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, credentials: "omit",
      body: JSON.stringify({ fn: "resolveMapLink", args: [url] }) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res || !res.ok || !res.data) throw new Error("no");
        var d = res.data, p = d.url ? parseCoord(d.url) : null;
        if (!p && isFinite(d.lat) && isFinite(d.lon)) p = [+d.lat, +d.lon];
        if (!p) throw new Error("no");
        return p;
      });
  }
  /* A place by its name, when there is net (Abdullah, 9 Dec 2026): Google's own finder through the
     kashta backend (best for areas and towns), and OpenStreetMap's (it also knows places such as
     «مخفر شرطة العبدلي»), both nearest to where he is. Google's first, then OpenStreetMap's that
     are not the same spot; up to six, each with its name, the area it is in, and its point. */
  function findPlace(q) {
    var me = G.fix ? G.fix.p : null;
    var google = fetch(API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, credentials: "omit",
      body: JSON.stringify({ fn: "findPlace", args: [q, me ? me[0] : null, me ? me[1] : null] }) })
      .then(function (r) { return r.json(); })
      .then(function (res) { if (!res || !res.ok || !res.data || !Array.isArray(res.data.list)) throw new Error("no"); return res.data.list; });
    var u = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=ar&q=" + encodeURIComponent(q);
    if (me) u += "&viewbox=" + [me[1] - 1.5, me[0] + 1.5, me[1] + 1.5, me[0] - 1.5].map(function (x) { return x.toFixed(3); }).join(",");
    var osm = fetch(u, { credentials: "omit" }).then(function (r) { return r.json(); }).then(function (a) {
      return (Array.isArray(a) ? a : []).map(function (x) {
        var dn = String(x.display_name || "");
        return { name: x.name || dn.split(/[،,]/)[0], addr: dn, lat: +x.lat, lon: +x.lon };
      });
    });
    var good = function (x) { return x && isFinite(x.lat) && isFinite(x.lon) && Math.abs(x.lat) <= 90 && Math.abs(x.lon) <= 180; };
    var none = function () { return null; };
    return Promise.all([google.catch(none), osm.catch(none)]).then(function (r) {
      if (!r[0] && !r[1]) throw new Error("no answer");   /* neither answered (the net, or both down) */
      var out = (r[0] || []).filter(good);
      (r[1] || []).filter(good).forEach(function (x) {
        if (!out.some(function (y) { return dist([y.lat, y.lon], [x.lat, x.lon]) < 300; })) out.push(x);
      });
      return out.slice(0, 6);
    });
  }
  /* Where he is, roughly and quickly (at most two seconds), so a search looks near him first and
     the places found say how far they are. */
  function roughFix() {
    if (G.fix && Date.now() - G.at < 120000) return Promise.resolve(G.fix);
    return new Promise(function (ok) {
      var done = false, end = function () { if (!done) { done = true; ok(G.fix); } };
      setTimeout(end, 2000);
      try { navigator.geolocation.getCurrentPosition(function (p) { setFix(p); G.at = Date.now(); end(); }, end, { enableHighAccuracy: false, maximumAge: 300000, timeout: 10000 }); }
      catch (e) { end(); }
    });
  }
  function coordSheet() {
    var got = null, asked = "", waiting = false, gotName = "", timer = 0, waitWord = "", near = roughFix();
    var found = $("sheetFound");
    var show = function (p) {
      var mt = $("sheetMeta");
      mt.className = "sheet-meta";
      mt.textContent = p[0].toFixed(5) + "، " + p[1].toFixed(5) + (G.fix ? " · " + distWord(dist(G.fix.p, p)) + " " + dir8(bearing(G.fix.p, p)) : "");
    };
    /* The places found: tap one to choose it (the first is chosen to begin with). */
    var pick = function (x, b) {
      got = [x.lat, x.lon]; gotName = x.name;
      Array.prototype.forEach.call(found.children, function (c) { c.setAttribute("aria-pressed", String(c === b)); });
      show(got);
    };
    var list = function (a) {
      found.textContent = "";
      found.hidden = !a.length;
      a.forEach(function (x) {
        var b = el("button");
        b.type = "button";
        b.appendChild(el("span", "n", x.name));
        var where = x.addr && x.addr !== x.name ? x.addr : "";
        if (G.fix) where = distWord(dist(G.fix.p, [x.lat, x.lon])) + " " + dir8(bearing(G.fix.p, [x.lat, x.lon])) + (where ? " · " + where : "");
        if (where) b.appendChild(el("span", "m", where));
        b.addEventListener("click", function () { pick(x, b); });
        found.appendChild(b);
      });
      if (a.length) pick(a[0], found.firstChild);
    };
    var search = function (t) {
      timer = 0;
      near.then(function () { return findPlace(t); }).then(function (a) {
        if (asked !== t) return;
        waiting = false;
        if (!a.length) { $("sheetMeta").textContent = "ما لقينا مكان بهالاسم"; $("sheetMeta").className = "sheet-meta bad"; return; }
        list(a);
      }, function () {
        if (asked !== t) return;
        waiting = false;
        $("sheetMeta").textContent = "ما قدرنا ندوّر الحين، جرّب بعد شوي"; $("sheetMeta").className = "sheet-meta bad";
      });
    };
    var meta = function (v) {
      var mt = $("sheetMeta"), t = v.trim();
      got = parseCoord(v);
      waiting = false; gotName = "";
      clearTimeout(timer); timer = 0;
      found.hidden = true; found.textContent = "";
      if (!t) { mt.textContent = ""; mt.className = "sheet-meta"; return; }
      if (got) { show(got); return; }
      var link = (t.match(/https?:\/\/\S+/) || [t])[0];
      /* A short link, or a full Google Maps link with no numbers in it (a place by name): opened by the backend. */
      if (isShort(link) || /^https:\/\/(www\.)?google\.[a-z.]+\/maps/i.test(link)) {
        if (navigator.onLine === false) { mt.textContent = "الرابط المختصر يحتاج نت، أو انسخ الأرقام نفسها"; mt.className = "sheet-meta bad"; return; }
        waiting = true; asked = link; waitWord = "لحظة، نفتح الرابط…";
        mt.textContent = "نفتح الرابط…"; mt.className = "sheet-meta";
        resolveShort(link).then(function (p) {
          if (asked !== link) return;
          waiting = false; got = p; show(p);
        }, function () {
          if (asked !== link) return;
          waiting = false;
          mt.textContent = "ما قدرنا نفتح الرابط. افتحه في قوقل ماب وانسخ الأرقام"; mt.className = "sheet-meta bad";
        });
        return;
      }
      if (/^https?:\/\//i.test(link)) { mt.textContent = "ما فهمت الرابط. افتحه في قوقل ماب وانسخ الأرقام"; mt.className = "sheet-meta bad"; return; }
      /* Words, not numbers: a place's name, looked for when he stops typing. */
      if (/[A-Za-z\u0621-\u064A]{2}/.test(t)) {
        if (navigator.onLine === false) { mt.textContent = "البحث بالاسم يحتاج نت، أو اكتب الإحداثية"; mt.className = "sheet-meta bad"; return; }
        waiting = true; asked = t; waitWord = "لحظة، ندوّر على المكان…";
        mt.textContent = "ندوّر…"; mt.className = "sheet-meta";
        timer = setTimeout(function () { search(t); }, 700);
        return;
      }
      mt.textContent = "ما فهمت الإحداثية"; mt.className = "sheet-meta bad";
    };
    var need = function () {
      if (timer) { clearTimeout(timer); search(asked); }   /* «روح» before the pause: look now */
      if (waiting) { toast(waitWord); return false; }
      if (!got) { toast(/[A-Za-z\u0621-\u064A]{2}/.test(asked) ? "اختار مكان من القائمة" : "ما فهمت الإحداثية"); return false; }
      return true;
    };
    var named = function () { return gotName || got[0].toFixed(5) + "، " + got[1].toFixed(5); };
    sheet({ title: "روح لإحداثية", input: "", placeholder: "إحداثية، رابط، أو اسم مكان", onInput: meta, acts: [
      { t: "روح", main: true, fn: function (v) { if (!got && !waiting) meta(v); if (!need()) return false; goMark({ name: named(), lat: got[0], lon: got[1] }); } },
      { t: "اختر من الخريطة", fn: openPick },
      { t: "احفظها في مواقعي", fn: function (v) {
        if (!got && !waiting) meta(v); if (!need()) return false;
        placeSheet(gotName ? "احفظ المكان" : "احفظ الإحداثية", got[0].toFixed(5) + "، " + got[1].toFixed(5), got, null, gotName);
        return false;
      } },
      { t: "إلغاء" }] });
  }

  /* ---------- the files friends send each other (GPX) ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function gpxOf(tr) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Track me - kashtatna.github.io" xmlns="http://www.topografix.com/GPX/1/1">\n' +
      "<trk><name>" + esc(tr.name) + "</name><trkseg>\n" +
      tr.pts.map(function (p, i) { return (i && p[3] === 1 ? "</trkseg><trkseg>\n" : "") + '<trkpt lat="' + p[0] + '" lon="' + p[1] + '">' + (p[2] ? "<time>" + new Date(p[2] * 1000).toISOString() + "</time>" : "") + "</trkpt>"; }).join("\n") +
      "\n</trkseg></trk>\n</gpx>\n";
  }
  /* Everything in one file: the way to keep it safe, or to move it from Safari to the icon on
     the home screen (they do not share what they keep). */
  function backupGpx() {
    var tr = load(K_TRACKS, []), mk = load(K_MARKS, []);
    var head = '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Track me - kashtatna.github.io" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><desc>Track me backup</desc></metadata>\n';
    var w = mk.map(function (m) { return '<wpt lat="' + m.lat + '" lon="' + m.lon + '"><name>' + esc(m.name) + "</name><time>" + new Date(m.at).toISOString() + "</time><type>" + (m.kind || "pin") + "</type></wpt>"; }).join("\n");
    var t = tr.map(function (x) {
      return "<trk><name>" + esc(x.name) + "</name><desc>" + x.at + "</desc>" + (x.imported ? "<type>file</type>" : "") + "<trkseg>\n" + x.pts.map(function (p, i) {
        var ts = p[2] ? p[2] * 1000 : i === 0 ? x.at : 0;
        return (i && p[3] === 1 ? "</trkseg><trkseg>\n" : "") + '<trkpt lat="' + p[0] + '" lon="' + p[1] + '">' + (ts ? "<time>" + new Date(ts).toISOString() + "</time>" : "") + "</trkpt>";
      }).join("\n") + "\n</trkseg></trk>";
    }).join("\n");
    return head + w + (w ? "\n" : "") + t + "\n</gpx>\n";
  }
  function backup() {
    var tr = load(K_TRACKS, []), mk = load(K_MARKS, []);
    if (!tr.length && !mk.length) { toast("ما فيه شي محفوظ"); return; }
    var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
    shareFile("سجل مساري " + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + ".gpx", backupGpx(), "سجّل مساري");
  }
  function shareTrack(tr) { shareFile((tr.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "track") + ".gpx", gpxOf(tr), tr.name); }
  function shareFile(name, text, title) {
    var tr = { name: title };
    var blob = new Blob([text], { type: "application/gpx+xml" }), file = null;
    try { file = new File([blob], name, { type: "application/gpx+xml" }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: tr.name }).catch(function () {});
      return;
    }
    var a = el("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  function importGpx(text, fileName) {
    var doc = new DOMParser().parseFromString(text, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) { toast("الملف مو ملف مسار"); return; }
    var pick = function (tag) { return Array.prototype.slice.call(doc.getElementsByTagName(tag)); };
    var pt = function (n) {
      var tm = n.getElementsByTagName("time")[0], ts = tm ? Date.parse(tm.textContent) : NaN;
      var p = [r5(parseFloat(n.getAttribute("lat"))), r5(parseFloat(n.getAttribute("lon")))];
      if (isFinite(ts)) p.push(Math.round(ts / 1000));
      return p;
    };
    var same = function (a, b) { return Math.abs(a[0] - b[0]) < 2e-5 && Math.abs(a[1] - b[1]) < 2e-5; };
    var ok = function (p) { return isFinite(p[0]) && isFinite(p[1]) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180; };
    var nameOf = function (n) { var x = n && n.getElementsByTagName("name")[0]; return x ? x.textContent.trim() : ""; };
    var base = (fileName || "").replace(/\.[^.]+$/, ""), backupFile = text.indexOf("Track me backup") >= 0;
    var tracks = load(K_TRACKS, []), marks = load(K_MARKS, []), nT = 0, nM = 0;
    pick("trk").concat(pick("rte")).forEach(function (t) {
      /* Each new segment of a track starts after a stretch that was not recorded. */
      var segs = t.tagName === "trk" && t.getElementsByTagName("trkseg").length ? Array.prototype.slice.call(t.getElementsByTagName("trkseg")) : [t], pts = [];
      segs.forEach(function (sg) {
        var sp = Array.prototype.slice.call(sg.getElementsByTagName(t.tagName === "rte" ? "rtept" : "trkpt")).map(pt).filter(ok);
        if (sp.length && pts.length) { sp[0][2] = sp[0][2] || 0; sp[0][3] = 1; }
        pts = pts.concat(sp);
      });
      if (pts.length < 2) return;
      pts = simplify(pts, 3);
      var nm = nameOf(t) || base || dateName(Date.now()), ty = t.getElementsByTagName("type")[0];
      /* Already here (a backup opened twice): skip it. */
      if (tracks.some(function (x) { return x.name === nm && same(x.pts[0], pts[0]) && same(x.pts[x.pts.length - 1], pts[pts.length - 1]); })) return;
      var ds = t.getElementsByTagName("desc")[0], at0 = backupFile && ds ? +ds.textContent : NaN;
      var mine = backupFile && !(ty && ty.textContent === "file");
      tracks.push({ id: uid(), name: nm, at: !backupFile ? Date.now() : isFinite(at0) && at0 > 0 ? at0 : pts[0][2] ? pts[0][2] * 1000 : Date.now(), pts: pts, len: Math.round(pathLen(pts)), imported: !mine });
      nT++;
    });
    pick("wpt").forEach(function (w) {
      var p = pt(w), nm = nameOf(w) || "علامة", ty = w.getElementsByTagName("type")[0], kd = ty ? ty.textContent.trim() : "";
      if (!ok(p) || marks.some(function (m) { return m.name === nm && same([m.lat, m.lon], p); })) return;
      /* What the place is: as the backup kept it, or from a name like «الكشتة». */
      if (!KINDS.some(function (x) { return x.k === kd; })) kd = (KINDS.filter(function (x) { return x.k !== "pin" && x.t === nm; })[0] || KINDS[3]).k;
      marks.push({ id: uid(), name: nm, kind: kd, lat: p[0], lon: p[1], at: p[2] ? p[2] * 1000 : Date.now() });
      nM++;
    });
    if (!nT && !nM) { toast(pick("trk").length + pick("rte").length + pick("wpt").length ? "كل اللي في الملف موجود عندك" : "ما لقيت مسار في الملف"); return; }
    var newest = function (a, b) { return (b.at || 0) - (a.at || 0); };
    tracks.sort(newest); marks.sort(newest);
    if (save(K_TRACKS, tracks) && save(K_MARKS, marks)) {
      paintLists();
      toast("انضاف " + (nT ? tracksWord(nT) : "") + (nT && nM ? " و" : "") + (nM ? (nM === 1 ? "موقع واحد" : nM === 2 ? "موقعين" : nM + " مواقع") : ""));
    }
  }

  /* ---------- the lists ---------- */
  var CHEV = '<svg class="go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 6l-6 6 6 6"/></svg>';
  /* tight: one line, the name and beside it the number (km), no chevron. */
  function row(name, meta, fn, icon, tight) {
    var li = el("li"), b = el("button"), s = el("span");
    b.type = "button";
    if (icon) b.insertAdjacentHTML("afterbegin", icon);
    s.appendChild(el("span", "n", name));
    (Array.isArray(meta) ? meta : [meta]).forEach(function (t) { if (t) (tight ? b : s).appendChild(el("span", "m", t)); });
    if (tight) b.insertBefore(s, b.querySelector(".m")); else b.appendChild(s);
    if (!tight) b.insertAdjacentHTML("beforeend", CHEV);
    b.addEventListener("click", fn);
    li.appendChild(b);
    return li;
  }
  function paintLists() {
    var tr = load(K_TRACKS, []), mk = load(K_MARKS, []);
    var tl = $("trackList"), ml = $("markList");
    tl.textContent = ""; ml.textContent = "";
    tr.forEach(function (t) {
      tl.appendChild(row(t.name, distWord(t.len || pathLen(t.pts)), function () { trackSheet(t.id); }, TRACK_IC, true));
    });
    var newest = mk[0];
    var here = G.fix && Date.now() - G.fix.t < 300000 ? G.fix.p : null;
    if (here) mk = mk.slice().sort(function (a, b) { return dist(here, [a.lat, a.lon]) - dist(here, [b.lat, b.lon]); });
    mk.forEach(function (m) {
      /* Beside the name: how far from here, when there is a fresh fix. */
      ml.appendChild(row(m.name, here ? distWord(dist(here, [m.lat, m.lon])) : "", function () { markSheet(m.id); }, kic(m.kind || "pin"), true));
    });
    /* The closed cards say how many, and the latest (or, for places, the nearest). */
    $("trkFrom").textContent = tr.length ? tracksWord(tr.length) + "، آخرها " + relWhen(tr[0].at) : "";
    $("mrkFrom").textContent = mk.length ? marksWord(mk.length) + (here ? "، أقربها «" + mk[0].name + "»" : "، آخرها «" + newest.name + "»") : "";
    $("tracksBox").hidden = !tr.length; $("marksBox").hidden = !mk.length;
    paintPts(here || lastHere());
  }
  /* Where he was last, for the suggested points only (they are far apart, so a while-old place
     still gives the right order and a fair distance): the last fix this page had, kept on the
     phone, or the main page's location, up to a day old. The saved places still need a fresh fix. */
  var K_HERE = "trackme-here";
  function lastHere() {
    var day = 24 * 3600e3, h = load(K_HERE, null), l = load("kashta-loc", null);
    if (G.fix) return G.fix.p;
    var a = h && h.p && Date.now() - h.t < day ? h : null;
    var b = l && isFinite(l.lat) && isFinite(l.lon) && l.at && Date.now() - l.at < day ? { p: [+l.lat, +l.lon], t: l.at } : null;
    var best = a && b ? (a.t >= b.t ? a : b) : a || b;
    return best ? best.p : null;
  }
  /* The points the leader suggested on the kashta opened last (Abdullah, 9 Dec 2026), kept on
     the phone by the kashta page; none, no box. */
  function suggested() {
    var k = load("kashta-points", null);
    if (!k || !Array.isArray(k.pts)) return { name: "", pts: [] };
    /* «بانتظار النت» only while the point is still waiting on this phone (the main page sends it
       up and takes it off that list): the copy here may be older. */
    var w = load("kashta-pts-wait", {}), q = {};
    ((w && w[k.code]) || []).forEach(function (p) { if (p) q[p.name + "|" + p.lat + "," + p.lon] = p.full ? "full" : "wait"; });
    return { name: k.name || "", pts: k.pts.filter(function (p) { return p && isFinite(p.lat) && isFinite(p.lon) && p.name; }).map(function (p) {
      var st = q[p.name + "|" + p.lat + "," + p.lon];
      return { name: p.name, lat: p.lat, lon: p.lon, wait: st || "" };   /* not on the list any more: sent up */
    }) };
  }
  /* In groups by area, like the kashta page (Abdullah, 10 Dec 2026): the area you are in first,
     every group closed until tapped. A point the leader added without net says so. */
  var grpOpen = {}, DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6"/></svg>';
  function paintPts(here) {
    var k = suggested(), box = $("ptsList");
    box.textContent = "";
    var groups = window.KashtaPts ? KashtaPts.group(k.pts.slice(), here) : [{ name: "", pts: k.pts }];
    groups.forEach(function (g, gi) {
      var d = el("details", "ptsgrp"), sm = el("summary"), ul = el("ul");
      sm.appendChild(el("span", null, g.name));
      sm.appendChild(el("small", null, (window.KashtaPts ? KashtaPts.count(g.pts.length) : "") + (g.near ? "، قريبة منك" : "")));
      sm.insertAdjacentHTML("beforeend", DOWN);
      d.appendChild(sm);
      g.pts.forEach(function (p) {
        var meta = [here ? distWord(dist(here, [p.lat, p.lon])) + "، " + dir8(bearing(here, [p.lat, p.lon])) : "", p.wait === "full" ? "ما انرفعت: معلومات الرحلة طويلة" : p.wait ? "بانتظار النت" : ""];
        ul.appendChild(row(p.name, meta, function () { ptSheet(p); }, kic("pin")));
      });
      d.appendChild(ul);
      /* All closed until tapped (Abdullah, 10 Dec 2026: «ابيها تكون مغلقة وانا افتحها»). */
      d.open = !!grpOpen[g.name];
      sm.addEventListener("click", function () { grpOpen[g.name] = !d.open; });
      box.appendChild(d);
    });
    var cnt = window.KashtaPts ? KashtaPts.count(k.pts.length) : k.pts.length + "";
    $("ptsFrom").textContent = cnt + (k.name ? " من «" + k.name + "»" : "");
    $("ptsBox").hidden = !k.pts.length;
  }
  /* ---------- sharing (Abdullah, 11 Dec 2026) ---------- */
  /* The phone's own share (WhatsApp, messages, and the rest); without it the text is copied. */
  /* A place to share (Abdullah, 11 Dec 2026): a link that opens this page on the way to it, and
     Google's for those who want it. «s» marks a sent link; «f» is who sent it. */
  function myName() { try { var n = localStorage.getItem("kashta-group-name") || ""; try { var j = JSON.parse(n); if (typeof j === "string") n = j; } catch (e) {} return String(n).trim().slice(0, 30); } catch (e) { return ""; } }
  function placeLink(lat, lon, name) {
    var f = myName();
    return location.origin + location.pathname.replace(/[^/]*$/, "") + "#go=" + (+lat).toFixed(5) + "," + (+lon).toFixed(5) + "," + encodeURIComponent(name || "") + "&s" + (f ? "=" + encodeURIComponent(f) : "");
  }
  function placeText(lat, lon, name) {
    var la = (+lat).toFixed(6), lo = (+lon).toFixed(6);
    return [name, "افتح الرابط وروح له على طول:", placeLink(lat, lon, name), "", "أو بقوقل مابس:", "https://maps.google.com/?q=" + la + "," + lo, "", la + ", " + lo].join("\n");
  }
  /* A place someone sent: kept with his places, and one tap takes him there (the iPhone asks for
     his location only after a tap). Kept for this tab too, so an update reload does not lose it. */
  var K_IN = "trackme-incoming";
  function incomingSave(o) {
    var marks = load(K_MARKS, []);
    if (!marks.some(function (m) { return Math.abs(m.lat - o.lat) < 2e-5 && Math.abs(m.lon - o.lon) < 2e-5; })) {
      marks.unshift({ id: uid(), name: o.name, kind: "pin", lat: o.lat, lon: o.lon, at: Date.now() });
      if (save(K_MARKS, marks)) paintLists();
    }
  }
  function incoming(o) {
    try { sessionStorage.setItem(K_IN, JSON.stringify(o)); } catch (e) {}
    incomingSave(o);
    quietFix();   /* how far, if the phone already lets this page know where he is */
    var title = (o.from ? o.from + " أرسل لك" : "وصلك موقع") + " «" + o.name + "»";
    var meta = function () { return G.fix ? distWord(dist(G.fix.p, [o.lat, o.lon])) + "، " + dir8(bearing(G.fix.p, [o.lat, o.lon])) : "انحفظ بمواقعك المحفوظة"; };
    var done = function () { try { sessionStorage.removeItem(K_IN); } catch (e) {} };
    sheet({ title: title, meta: meta(), acts: [
      { t: "يلا روح لها", main: true, fn: function () { done(); goMark({ name: o.name, lat: o.lat, lon: o.lon }); } },
      { t: "مو الحين", fn: done }] });
    $("sheetActs").classList.add("incoming");
    var tries = 0, tick = setInterval(function () {
      if ($("sheet").hidden || $("sheetTitle").textContent !== title || ++tries > 60) { clearInterval(tick); $("sheetActs").classList.remove("incoming"); return; }
      $("sheetMeta").textContent = meta();
    }, 500);
  }
  function shareText(text) {
    if (navigator.share) { navigator.share({ text: text }).catch(function () {}); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(function () { toast("انسخ، الصقه وين ما تبي"); }, function () { sendWa(text); }); return; }
    sendWa(text);
  }
  /* A path in a link: its points as one short line of letters (Google's polyline), thinned till
     the link stays short enough for WhatsApp. Opened, it shows on the map here. */
  function polyEnc(pts) {
    var out = "", pl = 0, pn = 0;
    var one = function (v) { v = v < 0 ? ~(v << 1) : v << 1; var r = ""; while (v >= 0x20) { r += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return r + String.fromCharCode(v + 63); };
    pts.forEach(function (p) { var la = Math.round(p[0] * 1e5), lo = Math.round(p[1] * 1e5); out += one(la - pl) + one(lo - pn); pl = la; pn = lo; });
    return out;
  }
  function polyDec(str) {
    var pts = [], i = 0, la = 0, lo = 0;
    var one = function () { var r = 0, sh = 0, b; do { if (i >= str.length) throw new Error("short"); b = str.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < str.length) { la += one(); lo += one(); pts.push([la / 1e5, lo / 1e5]); }
    return pts;
  }
  var LINK_MAX = 1800;   /* letters of the path in the link */
  function trackLink(tr) {
    var pts = tr.pts.map(function (p) { return [p[0], p[1]]; }), tol = 3, enc = polyEnc(pts);
    while (enc.length > LINK_MAX && tol < 5000) { tol *= 2; enc = polyEnc(simplify(pts, tol)); }
    return location.origin + location.pathname.replace(/[^/]*$/, "") + "#trk=" + encodeURIComponent(tr.name) + "/" + encodeURIComponent(enc);
  }
  /* The short link (Abdullah, 11 Dec 2026): the path is kept by the backend, which gives a short
     code back (track/#t=a7k2). Made once per path and kept on the phone; without net, the long
     link that carries the path itself. */
  function apiCall(fn, args) {
    return fetch(API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, credentials: "omit", body: JSON.stringify({ fn: fn, args: args }) })
      .then(function (r) { return r.json(); })
      .then(function (res) { if (!res || !res.ok || !res.data) throw new Error("no"); return res.data; });
  }
  var K_SHORT = "trackme-short", SHORT_MAX = 40000;
  function shortLink(t) {
    var key = t.name + "|" + t.pts.length + "|" + (t.pts[t.pts.length - 1] || []).join(","), kept = load(K_SHORT, {});
    var base = location.origin + location.pathname.replace(/[^/]*$/, "") + "#t=";
    if (kept[t.id] && kept[t.id].k === key) return Promise.resolve(base + kept[t.id].c);
    var pts = t.pts.map(function (p) { return [p[0], p[1]]; }), tol = 1, enc = polyEnc(pts);
    while (enc.length > SHORT_MAX && tol < 5000) { tol *= 2; enc = polyEnc(simplify(pts, tol)); }
    return apiCall("trackPut", [t.name, enc]).then(function (d) {
      if (!d.ok || !d.code) throw new Error("no");
      var k = load(K_SHORT, {}); k[t.id] = { k: key, c: d.code }; save(K_SHORT, k);
      return base + d.code;
    });
  }
  function trackText(t, url) { return "مسار «" + t.name + "»، افتحه وتشوفه على الخريطة:\n" + url; }
  function shareTrackSheet(t) {
    /* Asked for as the sheet opens, so the link is usually ready by the tap (the phone's share
       needs the tap itself, not a wait after it). */
    var url = null, failed = false, waiting = false;
    var pend = (navigator.onLine === false ? Promise.reject(new Error("off")) : shortLink(t)).then(function (u) { url = u; return u; }, function () { failed = true; return null; });
    pend.then(function () {
      if (!waiting) return;
      waiting = false;
      sheet({ title: "رابط المسار جاهز", meta: url ? url.replace(/^https?:\/\//, "") : "بدون نت، الرابط بيكون طويل", acts: [
        { t: "ارسل الرابط", main: true, fn: function () { shareText(trackText(t, url || trackLink(t))); } }, { t: "إلغاء" }] });
    });
    sheet({ title: "شارك المسار", meta: "الرابط يفتح المسار على الخريطة هني، والملف ينفتح ببرامج الخرائط مثل قايا", acts: [
      { t: "ارسل رابط المسار", main: true, fn: function () {
        if (url || failed) { shareText(trackText(t, url || trackLink(t))); return; }
        waiting = true; $("sheetMeta").textContent = "لحظة، نجهز الرابط…"; return false;
      } },
      { t: "ارسل ملف المسار", fn: function () { shareTrack(t); } },
      { t: "إلغاء" }] });
  }
  /* A path someone sent: on the map, read only, with «احفظه عندي» and «روح لأوله». */
  var SHARED = null;
  function openShared(name, pts) {
    pickOff();
    SHARED = { name: name, pts: pts };
    var a = $("allArea");
    if (a._map) a._map.fitted = a._map.follow = false;
    a._d = { paths: [{ pts: pts, cls: "route" }], dots: [{ p: pts[0], cls: "start" }, { p: pts[pts.length - 1], cls: "end" }], me: G.fix && Date.now() - G.fix.t < 300000 ? G.fix.p : null, follow: false };
    $("vAll").querySelector(".pill").textContent = name;
    $("sharedName").textContent = name; $("sharedLen").textContent = distWord(pathLen(pts));
    $("sharedBar").hidden = false; $("sharedSave").disabled = false; $("sharedSave").textContent = "احفظه عندي";
    show("all", true);
    paint(a, a._d);
  }
  function closeShared() { SHARED = null; $("sharedBar").hidden = true; pickOff(); allTitle(); }
  /* A place picked on the map (Abdullah, 11 Dec 2026): a pin stays in the middle, he moves the
     map under it, and goes there or keeps it. */
  var PICK = false;
  function pickOff() { PICK = false; $("pickBar").hidden = true; $("pickPin").hidden = true; }
  function pickXY() {
    var a = $("allArea"), r = a.getBoundingClientRect(), P = pads(a);
    return [r.width / 2, P.t + (r.height - P.t - P.b) / 2];
  }
  function pickAt() {
    var M = $("allArea")._map;
    if (!M) return null;
    var ll = M.map.containerPointToLatLng(pickXY());
    return [ll.lat, ll.lng];
  }
  function pickPaint() {
    if (!PICK) return;
    var xy = pickXY(), pin = $("pickPin"), p = pickAt();
    pin.style.left = xy[0] + "px"; pin.style.top = xy[1] + "px"; pin.hidden = false;
    $("pickDist").textContent = p && G.fix ? (dist(G.fix.p, p) < 20 ? "مكانك" : distWord(dist(G.fix.p, p)) + "، " + dir8(bearing(G.fix.p, p))) : p ? p[0].toFixed(5) + "، " + p[1].toFixed(5) : "";
  }
  function openPick() {
    closeShared();
    var a = $("allArea"), me = G.fix ? G.fix.p : null;
    if (a._map) a._map.fitted = a._map.follow = false;
    a._pickAt = me || [29.3375, 47.6581];   /* where he is, or the middle of Kuwait */
    a._d = { paths: [], dots: markDots(true), me: me, follow: false };
    PICK = true;
    $("vAll").querySelector(".pill").textContent = "اختر مكان";
    $("pickBar").hidden = false;
    show("all", true);
    paint(a, a._d);
    loadLeaflet().then(function () {
      var M = a._map;
      if (M && !M.pickOn) { M.pickOn = true; M.map.on("move", pickPaint); }
      pickPaint();
    }, function () { toast("الخريطة تحتاج نت أول مرة"); });
    roughFix().then(function (f) { if (PICK && f && !me) { a._d.me = f.p; a._pickAt = f.p; if (a._map) a._map.fitted = false; paint(a, a._d); } pickPaint(); });
  }
  function pickName(p) { return p[0].toFixed(5) + "، " + p[1].toFixed(5); }
  function saveShared() {
    if (!SHARED) return;
    var tracks = load(K_TRACKS, []), sh = SHARED;
    var have = tracks.filter(function (t) { return t.name === sh.name && t.pts.length === sh.pts.length; })[0];
    var isNew = !have;
    if (isNew) {
      have = { id: uid(), name: sh.name, at: Date.now(), pts: sh.pts.map(function (p) { return [r5(p[0]), r5(p[1])]; }), imported: true };
      have.len = Math.round(pathLen(have.pts));
      tracks.unshift(have);
      if (!save(K_TRACKS, tracks)) return;
      paintLists();
    }
    toast(isNew ? "انحفظ بمساراتك" : "عندك هالمسار من قبل");
    $("sharedSave").disabled = true; $("sharedSave").textContent = "محفوظ عندك";
  }
  function ptSheet(p) {
    sheet({ title: p.name, meta: p.lat.toFixed(5) + ", " + p.lon.toFixed(5), acts: [
      { t: "روح لها", main: true, fn: function () { goMark({ name: p.name, lat: p.lat, lon: p.lon }); } },
      { t: "شارك الموقع", fn: function () { shareText(placeText(p.lat, p.lon, p.name)); } },
      { t: "افتحها بقوقل مابس", fn: function () { window.open("https://www.google.com/maps/search/?api=1&query=" + p.lat + "," + p.lon, "_blank", "noopener"); } },
      { t: "إلغاء" }] });
  }
  function find(k, id) { var a = load(k, []); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function change(k, id, fn) {
    var a = load(k, []);
    a = fn ? a.map(function (x) { return x.id === id ? fn(x) : x; }) : a.filter(function (x) { return x.id !== id; });
    save(k, a); paintLists();
    if (VIEW === "all" && k === K_MARKS) { var al = $("allArea"); al._d.dots = markDots(true); paint(al, al._d); }
    if (VIEW === "all" && k === K_TRACKS && TRK) paint($("allArea"), $("allArea")._d);
  }
  function renameSheet(k, item) {
    sheet({ title: "غيّر الاسم", input: item.name, placeholder: item.name, acts: [{ t: "احفظ", main: true, fn: function (v) {
      v = (v || "").trim(); if (v) change(k, item.id, function (x) { x.name = v; return x; });
    } }, { t: "إلغاء" }] });
  }
  function renameMark(m) {
    var kind = m.kind || "pin";
    sheet({ title: "غيّر الاسم أو النوع", input: m.name, placeholder: m.name, chips: { value: kind, on: function (k) { kind = k; } },
      acts: [{ t: "احفظ", main: true, fn: function (v) {
        v = (v || "").trim();
        change(K_MARKS, m.id, function (x) { if (v) x.name = v; x.kind = kind; return x; });
      } }, { t: "إلغاء" }] });
  }
  function delSheet(k, item) {
    sheet({ title: "تمسح «" + item.name + "»؟", acts: [{ t: "امسح", danger: true, main: true, fn: function () { change(k, item.id, null); toast("انمسح"); } }, { t: "لا" }] });
  }
  function trackSheet(id) {
    var t = find(K_TRACKS, id);
    if (!t) return;
    sheet({ title: t.name, meta: distWord(t.len || pathLen(t.pts)) + (t.imported ? "" : "، " + dateName(t.at)), acts: [
      { t: "ردّني لأوله", main: true, fn: function () { goTrack(t, "start"); } },
      { t: "ودّني لآخره", fn: function () { goTrack(t, "end"); } },
      { t: "شارك المسار", fn: function () { shareTrackSheet(t); return false; } },
      { t: "غيّر الاسم", fn: function () { renameSheet(K_TRACKS, t); return false; } },
      { t: "امسح", danger: true, fn: function () { delSheet(K_TRACKS, t); return false; } },
      { t: "إلغاء" }] });
  }
  function markSheet(id) {
    var m = find(K_MARKS, id);
    if (!m) return;
    var text = function () { return message([m.lat, m.lon], m.name); };
    sheet({ title: m.name, meta: dateName(m.at), acts: [
      { t: "ودّني له", main: true, fn: function () { goMark(m); } },
      { t: "شارك الموقع", fn: function () { shareText(placeText(m.lat, m.lon, m.name)); } },
      { t: "غيّر الاسم أو النوع", fn: function () { renameMark(m); return false; } },
      { t: "امسح", danger: true, fn: function () { delSheet(K_MARKS, m); return false; } },
      { t: "إلغاء" }] });
  }

  /* ---------- the sheet ---------- */
  function sheet(o) {
    var sh = $("sheet"), inp = $("sheetInput"), acts = $("sheetActs");
    $("sheetTitle").textContent = o.title;
    $("sheetMeta").textContent = o.meta || "";
    inp.hidden = o.input === undefined;
    inp.value = o.input || ""; inp.placeholder = o.placeholder || "";
    inp.oninput = o.onInput ? function () { o.onInput(inp.value); } : null;
    inp.setAttribute("dir", o.ltr ? "ltr" : "auto");
    $("sheetMeta").className = "sheet-meta";
    var chips = $("sheetChips");
    chips.hidden = !o.chips; chips.textContent = "";
    $("sheetFound").hidden = true; $("sheetFound").textContent = "";
    if (o.chips) KINDS.forEach(function (x) {
      var b = el("button");
      b.type = "button";
      b.setAttribute("aria-pressed", String(x.k === o.chips.value));
      b.innerHTML = kic(x.k);
      b.appendChild(el("span", null, x.t));
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(chips.children, function (c) { c.setAttribute("aria-pressed", String(c === b)); });
        o.chips.on(x.k);
      });
      chips.appendChild(b);
    });
    acts.textContent = ""; acts.classList.remove("incoming");
    o.acts.forEach(function (a) {
      var b = el("button", (a.main ? "main" : "") + (a.danger ? " danger" : ""), a.t);
      b.type = "button";
      b.addEventListener("click", function () {
        var keep = a.fn ? a.fn(inp.value) === false : false;
        if (!keep && $("sheetTitle").textContent === o.title) sh.hidden = true;
      });
      acts.appendChild(b);
    });
    sh.classList.remove("must");
    sh.hidden = false;
    if (!inp.hidden) setTimeout(function () { inp.focus(); }, 50);
  }
  $("sheet").addEventListener("click", function (e) { if (e.target === this && !this.classList.contains("must")) this.hidden = true; });
  $("sheetInput").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); var m = $("sheetActs").querySelector(".main"); if (m) m.click(); } });

  /* ---------- wiring ---------- */
  /* The picker on the main list: each choice shows its shape. */
  function paintMePick() {
    var box = $("mePick"), cur = meShape().k;
    if (!box) return;
    box.textContent = "";
    ME_SHAPES.forEach(function (sh) {
      var b = el("button");
      b.type = "button";
      b.setAttribute("aria-pressed", String(sh.k === cur));
      b.innerHTML = meSvg(sh, sh.k === "pickup" ? 76 : 44, 0);
      b.appendChild(el("span", null, sh.t));
      b.addEventListener("click", function () { save("trackme-me", sh.k); paintMePick(); });
      box.appendChild(b);
    });
  }
  paintMePick();
  $("recBtn").addEventListener("click", function () { startRec(false); });
  $("stopBtn").addEventListener("click", stopRec);
  $("markBtn").addEventListener("click", addMark);
  $("coordBtn").addEventListener("click", coordSheet);
  $("backNow").addEventListener("click", backNow);
  $("backupBtn").addEventListener("click", backup);
  $("recBtn").addEventListener("click", audioOn);
  Array.prototype.forEach.call(document.querySelectorAll(".mapctl"), function (c) {
    var area = c.parentNode.querySelector(".area");
    c.querySelector('[data-act="me"]').addEventListener("click", function () { toMe(area); });
    c.querySelector('[data-act="orient"]').addEventListener("click", function () { setOrient(ORIENT === "head" ? "north" : "head"); });
    c.querySelector('[data-act="sat"]').addEventListener("click", function () { setSat(!SAT); });
    c.querySelector('[data-act="sat"]').setAttribute("aria-pressed", String(SAT));
    c.querySelector('[data-act="tracks"]').addEventListener("click", function () { setTrk(!TRK); });
    c.querySelector('[data-act="tracks"]').setAttribute("aria-pressed", String(TRK));
  });
  $("allTrkBtn").addEventListener("click", function () { setTrk(true, true); openAll(); });
  allTitle();
  $("waBtn").addEventListener("click", function () { sendMine("wa"); });
  $("smsBtn").addEventListener("click", function () { sendMine("sms"); });
  $("importBtn").addEventListener("click", function () { $("importFile").click(); });
  $("importFile").addEventListener("change", function () {
    var f = this.files && this.files[0], inp = this;
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function () { importGpx(String(rd.result), f.name); inp.value = ""; };
    rd.readAsText(f);
  });
  $("goBack").addEventListener("click", back);
  $("allBack").addEventListener("click", back);
  $("sharedSave").addEventListener("click", saveShared);
  $("pickGo").addEventListener("click", function () { var p = pickAt(); if (!p) return; pickOff(); goMark({ name: pickName(p), lat: r5(p[0]), lon: r5(p[1]) }); });
  $("pickSave").addEventListener("click", function () { var p = pickAt(); if (p) placeSheet("احفظ المكان", pickName(p), p, null, ""); });
  $("sharedGo").addEventListener("click", function () { if (SHARED) { var sh = SHARED; closeShared(); goTrack({ name: sh.name, pts: sh.pts }, "start"); } });
  $("allBtn").addEventListener("click", openAll);
  AREAS.forEach(function (id) { svgGestures($(id).querySelector(".draw")); });
  $("allArea").querySelector(".draw").addEventListener("click", function (e) { var c = e.target.closest("[data-id]"); if (c) markSheet(c.getAttribute("data-id")); });
  $("goCancel").addEventListener("click", function () { finishGo(false); });
  $("goChip").addEventListener("click", function () { show("go", true); if (G.fix) onGoFix(G.fix); });
  $("goOpen").addEventListener("click", function () { show("go", true); if (G.fix) onGoFix(G.fix); });
  $("dial").addEventListener("click", function () { audioOn(); startHeading(); });
  $("recMenu").addEventListener("click", back);
  $("recOpen").addEventListener("click", function () { show("rec", true); });
  $("markBtn2").addEventListener("click", addMark);
  $("sendBtn2").addEventListener("click", function () {
    sheet({ title: "ارسل موقعي", acts: [{ t: "واتساب", main: true, fn: function () { sendMine("wa"); } }, { t: "رسالة نصية", fn: function () { sendMine("sms"); } }, { t: "إلغاء" }] });
  });
  window.addEventListener("popstate", function (e) {
    var v = e.state && e.state.v;
    if (!v || (v === "rec" && !LIVE) || (v === "go" && !GO)) { if (VIEW !== "home") show("home"); }
    else if (v === "all" && VIEW !== "all") openAll();
    else if (v !== VIEW) show(v);
  });
  window.addEventListener("resize", function () { repaint(); });
  var awayAt = 0;
  function cutNote(s) { if (s >= GAP_S) toast("انقطع التسجيل " + gapWord(s) + " وانت برا الصفحة"); }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { awayAt = LIVE ? Date.now() : 0; if (LIVE) { LIVE.seen = Date.now(); save(K_LIVE, LIVE); } return; }
    G.since = Date.now();
    if (LIVE && awayAt) cutNote((Date.now() - awayAt) / 1000);
    awayAt = 0;
    if (busy()) wakeOn();
    if (LIVE) paintRec();
  });
  /* Before the phone throws the page away, keep the last points. */
  window.addEventListener("pagehide", function () { if (LIVE) { LIVE.seen = Date.now(); save(K_LIVE, LIVE); } });

  /* If the phone already lets the page know where he is, ask quietly, to sort the marks. */
  function quietFix() {
    if (!navigator.geolocation || !navigator.permissions || !(load(K_MARKS, []).length || suggested().pts.length) || G.watch !== null) return;
    navigator.permissions.query({ name: "geolocation" }).then(function (p) {
      if (p.state !== "granted") return;
      navigator.geolocation.getCurrentPosition(function (pos) { if (!G.fix || G.fix.t < pos.timestamp) setFix(pos); if (VIEW === "home") paintLists(); }, function () {}, { enableHighAccuracy: false, maximumAge: 120000, timeout: 15000 });
    }, function () {});
  }
  /* The start of every recording used to be saved as a place («بداية …»); they piled up, so
     they go, once. */
  if (!load("trackme-clean1", false)) {
    save(K_MARKS, load(K_MARKS, []).filter(function (m) { return !/^بداية .+ \d{1,2}:\d\d$/.test(m.name); }));
    save("trackme-clean1", true);
  }
  moveOut();
  /* Ask the phone to keep what is saved here (it may otherwise clear a site not opened for a while). */
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
  paintLists();
  /* Something came from his account (../sync.js): show it. */
  window.addEventListener("kashta-sync", function () { if (VIEW === "home") paintLists(); paintMePick(); });
  quietFix();
  var live = load(K_LIVE, null), go = load(K_GO, null);
  function restoreGo(g) {
    if (g && (g.goal || (g.route && g.route.length > 1))) {
      if (g.kind === "track") { g.cum = [0]; for (var gi = 1; gi < g.route.length; gi++) g.cum.push(g.cum[gi - 1] + dist(g.route[gi - 1], g.route[gi])); g.idx = -1; }
      g.brg = null;
      startGo(g, true);
      return true;
    }
    if (g) saveGo();
    return false;
  }
  /* After the page comes back by itself, the iPhone gives sound (the beep on arrival) and the
     compass again only after one touch: they come on with the first touch anywhere. */
  function afterBack() {
    var D0 = window.DeviceOrientationEvent, ask = D0 && typeof D0.requestPermission === "function", touched = false;
    if (!ask && (GO || ORIENT === "head")) startHeading();
    var once = function () {
      document.removeEventListener("touchend", once, true); document.removeEventListener("click", once, true);
      touched = true;
      audioOn();
      if (ask && (GO || ORIENT === "head")) startHeading();
    };
    document.addEventListener("touchend", once, true); document.addEventListener("click", once, true);
    if (GO && ask) setTimeout(function () { if (!touched) toast("المس الشاشة مرة عشان يرجع الصوت والبوصلة"); }, 4600);
  }
  /* Carry on with a recording (and the place he was going to) where it stopped; the time away
     shows as a gap once he moves on. */
  function resumeLive(g, lastAt) {
    if (hopped) try { history.replaceState({ v: g ? "go" : "rec" }, "", location.href); } catch (e) {}
    LIVE = live; if (restoreGo(g)) liveOn(); else startRec(true);
    if (hopped) { show("home"); try { history.replaceState(null, "", location.href); } catch (e) {} }   /* back where he left, the list */
    if (lastAt) setTimeout(function () { cutNote((Date.now() - lastAt) / 1000); }, 1200);
    afterBack();
  }
  /* Left by the bar at the bottom while recording (Abdullah, 11 Dec 2026): back here it carries on
     without asking; the time on the other page shows as the grey dots. */
  var hopped = false;
  try { hopped = !!sessionStorage.getItem("trackme-hop"); sessionStorage.removeItem("trackme-hop"); } catch (e) {}
  Array.prototype.forEach.call(document.querySelectorAll(".tabbar .tab"), function (t) {
    t.addEventListener("click", function (e) {
      var k = t.getAttribute("data-tab");
      if (!k) { e.preventDefault(); window.scrollTo(0, 0); return; }   /* this page */
      try { sessionStorage.setItem("kashta-open", k); if (LIVE) sessionStorage.setItem("trackme-hop", "1"); } catch (x) {}
    });
  });
  if (live && live.pts) {
    /* Away since the page was last seen, or since the last point if it closed without a word
       (standing still adds no points, so the last point alone would claim a cut that was not). */
    var lp = live.pts[live.pts.length - 1], lastAt = Math.max(live.seen || 0, lp && lp[2] ? lp[2] * 1000 : 0, live.start || 0);
    var gone = lastAt ? (Date.now() - lastAt) / 1000 : 0;
    if (gone > 86400) {
      /* More than a day: the old one goes to his saved paths, and the page starts clean. */
      LIVE = live;
      var kept = LIVE.pts.length >= 2 && saveLive("", lastAt);
      LIVE = null;
      try { localStorage.removeItem(K_LIVE); localStorage.removeItem(K_GO); } catch (e) {}
      paintLists();
      setTimeout(function () { toast(kept ? "مسارك اللي ما خلص من قبل انحفظ بمساراتك" : "مسارك اللي ما خلص من قبل كان فاضي"); }, 600);
    } else if (gone >= 60 && !hopped) {
      /* The page was gone a while (the phone shut it): ask before carrying on (Abdullah, 9 Dec 2026). */
      sheet({ title: "عندك مسار ما خلص، كمّل؟", meta: distWord(pathLen(live.pts)) + "، وقف قبل " + gapWord(gone) + (go && go.name ? "، ورايح لـ«" + go.name + "»" : ""),
        acts: [{ t: "كمّل", main: true, fn: function () { resumeLive(go, lastAt); } },
          { t: "ابدأ جديد", fn: function () {
            LIVE = live;
            if (LIVE.pts.length >= 2) saveLive("", lastAt);
            LIVE = null;
            try { localStorage.removeItem(K_LIVE); localStorage.removeItem(K_GO); } catch (e) {}
            paintLists();
            startRec(false);
          } }] });
      $("sheet").classList.add("must");
    } else resumeLive(go, lastAt);
  } else if (restoreGo(go)) afterBack();
  /* «روح لها» on the kashta page opens this page at #go=lat,lon,name. */
  function goFromHash() {
    var sc = /^#t=([A-Za-z0-9]{4,8})$/.exec(location.hash || "");
    if (sc) {
      try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {}
      if (navigator.onLine === false) { toast("رابط المسار يحتاج نت عشان ينفتح"); return; }
      toast("لحظة، نفتح المسار…");
      apiCall("trackGet", [sc[1]]).then(function (d) {
        var tp = [];
        if (d.ok) try { tp = polyDec(d.poly).filter(function (p) { return Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180; }); } catch (e) { tp = []; }
        if (tp.length < 2) { toast("ما لقينا هالمسار، اطلب منه يرسله مرة ثانية"); return; }
        if (!$("sheet").hidden && $("sheet").classList.contains("must")) return;
        $("toast").hidden = true;
        openShared(d.name || "مسار وصلك", tp);
      }, function () { toast("ما قدرنا نفتح المسار، شيك على النت وجرب مرة ثانية"); });
      return;
    }
    var tk = /^#trk=([^/]*)\/(.+)$/.exec(location.hash || "");
    if (tk) {
      try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {}
      var tn = "", tp = [];
      try { tn = decodeURIComponent(tk[1]); tp = polyDec(decodeURIComponent(tk[2])); } catch (e) { tp = []; }
      tp = tp.filter(function (p) { return Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180; });
      if (tp.length < 2) { toast("الرابط ناقص، اطلب منه يرسله مرة ثانية"); return; }
      if (!$("sheet").hidden && $("sheet").classList.contains("must")) return;
      openShared(tn || "مسار وصلك", tp);
      return;
    }
    var m = /^#go=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,(.*))?$/.exec(location.hash || "");
    if (!m) return;
    try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {}
    var name = "", sent = /&s(?:=([^&]*))?$/.exec(m[3] || ""), from = "";
    if (sent) { m[3] = m[3].slice(0, sent.index); try { from = decodeURIComponent(sent[1] || ""); } catch (e) {} }
    try { name = decodeURIComponent(m[3] || ""); } catch (e) {}
    if (sent) {
      if (Math.abs(+m[1]) > 90 || Math.abs(+m[2]) > 180) return;
      if (!$("sheet").hidden && $("sheet").classList.contains("must")) { incomingSave({ name: name || "الإحداثية", lat: +m[1], lon: +m[2] }); toast("وصلك موقع «" + (name || "الإحداثية") + "»، انحفظ بمواقعك"); return; }
      incoming({ name: name || "الإحداثية", lat: +m[1], lon: +m[2], from: from.trim().slice(0, 30) });
      return;
    }
    if (Math.abs(+m[1]) > 90 || Math.abs(+m[2]) > 180) return;
    if (!$("sheet").hidden && $("sheet").classList.contains("must")) return;
    goMark({ name: name || "الإحداثية", lat: +m[1], lon: +m[2] });
  }
  goFromHash();
  window.addEventListener("hashchange", goFromHash);
  /* A place that came by a link, still not answered when the page reloaded (an update). */
  (function () {
    var o = null;
    try { o = JSON.parse(sessionStorage.getItem(K_IN) || "null"); } catch (e) {}
    if (o && isFinite(o.lat) && isFinite(o.lon) && $("sheet").hidden && !GO) incoming(o);
  })();

  /* Kept on the phone for no net. When a new version arrives, the page reloads itself once to
     show it (a recording carries on after the reload). */
  if ("serviceWorker" in navigator) {
    var hadSW = !!navigator.serviceWorker.controller, reloaded = false, later = false;
    var reloadNow = function () { if (reloaded) return; reloaded = true; if (LIVE) save(K_LIVE, LIVE); location.reload(); };
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadSW || reloaded) return;
      /* Not in the middle of a recording, a way back or a sheet: then it waits till the page is put away. */
      if (busy() || !$("sheet").hidden) later = true; else reloadNow();
    });
    document.addEventListener("visibilitychange", function () { if (later && document.hidden && !busy()) reloadNow(); });
    navigator.serviceWorker.register("sw.js").then(function (reg) { if (reg && reg.update) reg.update().catch(function () {}); }, function () {});
  }
  window.TrackMe = { busy: busy, waMessage: waMessage, isShort: isShort, backupGpx: backupGpx, importGpx: importGpx, gpxOf: gpxOf, simplify: simplify, message: message, parseCoord: parseCoord, trackLink: trackLink, polyDec: polyDec,
    /* for the tests: how fast he closes in, on a given recording */
    approach: function (pts, me, tgt) { var o = LIVE; LIVE = { pts: pts }; try { return approachNow(tgt, me); } finally { LIVE = o; } } };
})();
