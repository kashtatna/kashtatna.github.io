/* The main page: what he needs today, wherever he is. The weather now and tonight (the weather
   page's own forecast and rules), the next prayer, the qibla, the wind, the sun, the moon, and his
   last kashta. All of it is worked out on the phone from his location: the prayer times with
   adhan.js (each country's own method), the sun and the moon with suncalc.js.

   His location is asked for on the first visit, then kept on the phone and asked for again only
   after three hours, or when he taps the place name. Without it the page shows Kuwait City. */
(function () {
  "use strict";
  // iOS Safari only shows :active (the press effect on home cards) when the page listens to touches.
  document.addEventListener("touchstart", function () {}, { passive: true });
  var WX = window.WX, D = window.WXData, AD = window.adhan, SC = window.SunCalc, K = window.Kashta;
  if (!WX || !D || !AD || !SC || !K) return;
  function $(id) { return document.getElementById(id); }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }

  /* The adhkar tile (Abdullah reviewed the list on 8 Dec 2026). */
  var ADHKAR = true;

  var LOC_KEY = "kashta-loc", WX_KEY = "kashta-wx", PICK_KEY = "kashta-pick";
  var LOC_MS = 2 * 3600e3;        /* after two hours, «حدّث موقعك» shows by the place name */
  var NO_LOC_MS = 3 * 864e5;      /* after a refusal, wait three days before asking on its own */
  var WX_MS = 30 * 60e3;          /* a forecast older than half an hour is fetched again */
  var CITY = { lat: 29.37, lon: 47.98, name: "الكويت", cc: "kw", none: true };
  var OSM = "https://nominatim.openstreetmap.org/";
  var DIR8 = ["شمال", "شمال شرق", "شرق", "جنوب شرق", "جنوب", "جنوب غرب", "غرب", "شمال غرب"];

  var S = { loc: null, locating: false, wx: null, wxErr: false, shown: false, minute: -1, peekAt: 0, peeking: "" };

  /* ---------- small helpers ---------- */
  function round2(v) { return Math.round(v * 100) / 100; }   /* about a kilometre: enough, and private */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function nearestMin(d) { return new Date(Math.round(d.getTime() / 6e4) * 6e4); }
  function hm(d) { return (d.getHours() % 12 || 12) + ":" + pad(d.getMinutes()); }
  /* "11:40 بالليل", "5:02 الفجر": the clock the way people say it. */
  function clockWord(d) { d = nearestMin(d); return WX.hourLabel(d.getHours(), d.getMinutes()).replace(/^\d+/, hm(d)); }
  function hoursWord(n) { return n === 1 ? "ساعة" : n === 2 ? "ساعتين" : n <= 10 ? n + " ساعات" : n + " ساعة"; }
  function minsWord(n) { return n === 1 ? "دقيقة" : n === 2 ? "دقيقتين" : n <= 10 ? n + " دقايق" : n + " دقيقة"; }
  function inWords(ms) {
    var m = Math.ceil(ms / 6e4);
    if (m <= 0) return "الحين";
    var h = Math.floor(m / 60), r = m % 60;
    return "بعد " + (h ? hoursWord(h) + (r ? " و" + minsWord(r) : "") : minsWord(r));
  }
  /* The tile's short wait, on one line (Abdullah, 21 Dec 2026): «بعد 29 دقيقة», or «بعد 2:09». */
  function inShort(ms) {
    var m = Math.ceil(ms / 6e4);
    if (m <= 0) return "الحين";
    return m < 60 ? "بعد " + minsWord(m) : "بعد " + Math.floor(m / 60) + ":" + ("0" + m % 60).slice(-2);
  }
  function dir8(deg) { return DIR8[Math.round((((deg % 360) + 360) % 360) / 45) % 8]; }
  function km(a, b) {
    var r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function addDay(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function noon(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); }

  /* ---------- where he is ---------- */
  /* Until the map service names the place, a rough box says which country it is in. */
  function guessCC(lat, lon) {
    if (lat >= 28.5 && lat <= 30.15 && lon >= 46.5 && lon <= 48.6) return "kw";
    if (lat >= 25.75 && lat <= 26.35 && lon >= 50.35 && lon <= 50.85) return "bh";
    if (lat >= 24.45 && lat <= 26.2 && lon >= 50.7 && lon <= 51.7) return "qa";
    if (lat >= 22.6 && lat <= 26.1 && lon >= 51.5 && lon <= 56.4) return "ae";
    return "sa";
  }
  function savedLoc() {
    try {
      var o = JSON.parse(lsGet(LOC_KEY) || "null");
      if (o && isFinite(o.lat) && isFinite(o.lon)) return o;
    } catch (e) {}
    return null;
  }
  /* Where the page is: where he is (kept in LOC_KEY), unless he picked another place from the
     list on the place name (kept in PICK_KEY until he picks «موقعي الحين» again). */
  function saveLoc() { if (!S.loc.picked) lsSet(LOC_KEY, JSON.stringify(S.loc)); }
  function setLoc(loc) {
    S.real = loc;
    if (S.loc && S.loc.picked) { lsSet(LOC_KEY, JSON.stringify(loc)); return; }
    var moved = !S.loc || S.loc.lat !== loc.lat || S.loc.lon !== loc.lon;
    S.loc = loc;
    saveLoc();
    paintPlace();
    paintSky();
    if (moved) { S.wx = null; getWeather(true); }
  }
  /* Asked for on its own only on the first visit (or, when he said no, three days later). After
     that he taps «حدّث موقعك», which shows once the place is two hours old. */
  function due() {
    var l = S.loc;
    return !l.picked && l.none && Date.now() - (l.at || 0) > NO_LOC_MS;
  }
  function stale() { return !S.loc.picked && !S.loc.none && Date.now() - (S.loc.at || 0) > LOC_MS; }
  /* The list on the place name: his own location first, then the places of the weather page, his
     places from there, and the places he saved in Track me. */
  function pickList() {
    var out = [], P = (D && D.PLACES) || [];
    var add = function (group, id, name, lat, lon, cc) { if (isFinite(lat) && isFinite(lon) && name) out.push({ group: group, id: id, name: String(name).slice(0, 40), lat: +lat, lon: +lon, cc: cc }); };
    P.forEach(function (p) { add(p.country === "kw" ? "الكويت" : "السعودية", "p:" + p.id, p.name, p.lat, p.lon, p.country); });
    try { (JSON.parse(lsGet("wxSaved") || "[]") || []).forEach(function (p) { add("أماكني", "w:" + p.id, p.name, p.lat, p.lon); }); } catch (e) {}
    try { (JSON.parse(lsGet("trackme-marks") || "[]") || []).forEach(function (m) { add("مواقعي المحفوظة", "t:" + m.id, m.name, m.lat, m.lon); }); } catch (e) {}
    return out;
  }
  function buildPick() {
    var sel = $("hmPlaceSel"), list = pickList(), groups = {}, order = [];
    list.forEach(function (x) { if (!groups[x.group]) { groups[x.group] = []; order.push(x.group); } groups[x.group].push(x); });
    var html = '<option value="me">موقعي الحين</option>';
    order.forEach(function (g) {
      html += '<optgroup label="' + esc(g) + '">' + groups[g].map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + "</option>"; }).join("") + "</optgroup>";
    });
    sel.innerHTML = html;
    var want = S.loc.picked ? S.loc.pickId : "me";
    sel.value = sel.querySelector('option[value="' + want + '"]') ? want : "me";
    S.picks = list;
  }
  function choose(v) {
    if (v === "me") {
      lsSet(PICK_KEY, "");
      S.loc = S.real || JSON.parse(JSON.stringify(CITY));
      S.wx = null;
      paintPlace(); paintSky(); getWeather(true);
      locate(true);
      return;
    }
    var x = (S.picks || pickList()).filter(function (p) { return p.id === v; })[0];
    if (!x) return;
    var loc = { lat: x.lat, lon: x.lon, name: x.name, cc: x.cc || guessCC(x.lat, x.lon), at: Date.now(), picked: true, pickId: x.id };
    lsSet(PICK_KEY, JSON.stringify(loc));
    S.loc = loc; S.wx = null;
    paintPlace(); paintSky(); getWeather(true);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function locate(asked) {
    if (S.locating) return;
    if (!navigator.geolocation) {
      if (asked) K.toast("جهازك ما يقدر يحدد الموقع.");
      if (!S.wx) getWeather(true);
      return;
    }
    S.locating = true;
    paintPlace();
    navigator.geolocation.getCurrentPosition(function (pos) {
      S.locating = false;
      var lat = round2(pos.coords.latitude), lon = round2(pos.coords.longitude), old = S.loc;
      var same = old && !old.none && km(old, { lat: lat, lon: lon }) < 3 && old.name;
      setLoc({ lat: lat, lon: lon, at: Date.now(), name: same ? old.name : "", cc: same ? old.cc : guessCC(lat, lon) });
      if (!same) nameIt(S.loc);
    }, function (err) {
      S.locating = false;
      if (S.loc.none) { S.loc.at = Date.now(); saveLoc(); }
      paintPlace();
      if (!S.wx) getWeather(true);
      if (asked) K.toast(err && err.code === 1 ? "الموقع مقفول عن المتصفح. افتحه من إعدادات الجهاز وجرب مرة ثانية." : "ما قدرنا نعرف موقعك. جرب مرة ثانية.");
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: asked ? 0 : 5 * 60e3 });
  }
  /* The town he is in (or the area, out in the desert), and its country, for the prayer method. */
  function nameIt(loc) {
    D.getJSON(OSM + "reverse?format=jsonv2&zoom=10&accept-language=ar&lat=" + loc.lat + "&lon=" + loc.lon).then(function (j) {
      var a = (j && j.address) || {};
      var name = a.city || a.town || a.village || a.hamlet || a.suburb || a.county || a.state_district || a.state || a.country || "";
      if (S.loc !== loc) return;
      if (name) loc.name = String(name).slice(0, 40);
      if (a.country_code) loc.cc = String(a.country_code).toLowerCase();
      saveLoc();
      paintPlace();
      paintSky();
    }, function () {});
  }
  function paintPlace() {
    var b = $("hmPlace"), loc = S.loc;
    b.setAttribute("aria-busy", S.locating ? "true" : "false");
    $("hmPlaceName").textContent = S.locating && loc.none ? "ندوّر موقعك…" : loc.name || "موقعك";
    var old = !S.locating && stale(), none = !S.locating && !loc.picked && loc.none;
    $("hmPlaceNote").textContent = loc.picked || S.locating || loc.none || old ? "" : loc.name ? "، موقعك" : "";
    $("hmPlaceOld").hidden = !(old || none);
    $("hmPlaceOld").textContent = none ? "حدد موقعك" : "حدّث موقعك";
    b.classList.toggle("old", old || none);
    buildPick();
  }

  /* ---------- the weather ---------- */
  function hourKey(d) { return d.toISOString().slice(0, 13) + ":00"; }   /* d in Kuwait time, as WXData gives it */
  function indexOf(hours, key) {
    for (var i = 0; i < hours.length; i++) if (hours[i].time === key) return i;
    return -1;
  }
  function savedWx() {
    try {
      var o = JSON.parse(lsGet(WX_KEY) || "null");
      if (o && Array.isArray(o.hours) && o.hours.length) return o;
    } catch (e) {}
    return null;
  }
  /* Two days of hours from now are kept, so the page opens with numbers while it asks again. */
  function saveWx() {
    var w = S.wx, i = indexOf(w.hours, hourKey(D.kNow()));
    lsSet(WX_KEY, JSON.stringify({ lat: w.lat, lon: w.lon, at: w.at, hours: w.hours.slice(Math.max(0, i), Math.max(0, i) + 48) }));
  }
  var wxBusy = false;
  function getWeather(force) {
    var loc = S.loc;
    if (wxBusy) return;
    if (!force && S.wx && S.wx.full && Date.now() - S.wx.at < WX_MS) return;
    wxBusy = true;
    S.wxErr = false;
    if (!S.wx) paintWeather();
    D.load([{ lat: loc.lat, lon: loc.lon }]).then(function (r) {
      wxBusy = false;
      if (S.loc.lat !== loc.lat || S.loc.lon !== loc.lon) { getWeather(true); return; }
      S.wx = { lat: loc.lat, lon: loc.lon, at: Date.now(), hours: r[0].hours, full: r[0] };
      saveWx();
      paintWeather();
    }, function () {
      /* No net: the last forecast kept on the phone for here, with the time it is from. */
      (S.wx && S.wx.full ? Promise.resolve(null) : D.kept([{ lat: loc.lat, lon: loc.lon }])).then(function (k) {
        wxBusy = false;
        S.wxErr = true;
        if (k && S.loc.lat === loc.lat && S.loc.lon === loc.lon) S.wx = { lat: loc.lat, lon: loc.lon, at: k.at, hours: k.list[0].hours, full: k.list[0] };
        paintWeather();
      });
    });
  }
  function dayWord(iso) {
    var t = D.kNow().toISOString().slice(0, 10), x = new Date(Date.parse(t + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);
    return iso === t ? "اليوم" : iso === x ? "باجر" : WX.dayName(iso);
  }
  function judge(slice) {
    if (!slice.length) return null;
    return WX.judge(slice, slice.map(WX.rateHour), dayWord);
  }
  function stat(hours, k, fn) {
    var v = hours.map(function (h) { return h[k]; }).filter(function (x) { return x !== null && x !== undefined; });
    return v.length ? Math.round(fn.apply(Math, v)) : null;
  }
  /* What the sky is doing this hour, in a word, and its picture (weather/sky.js). */
  function sky(h, day) { return window.Sky.of(h, day); }
  function paintWeather() {
    var w = S.wx, now = new Date();
    var upd = $("hmUpdated");
    if (!w) {
      upd.textContent = S.wxErr ? "" : "ندوّر…";
      $("hmTemp").textContent = "–";
      $("hmDesc").textContent = "";
      paintFeel(null, null);
      $("hmHL").textContent = "";
      $("hmIcon").innerHTML = "";
      /* No forecast and none kept: say so plainly instead of a card of empty boxes. */
      $("hmRainT").textContent = S.wxErr ? "ما قدرنا نجيب الجو. اضغط هني وجرب مرة ثانية." : "";
      $("hmRain").classList.toggle("retry", S.wxErr);
      $("hmNow").parentNode.classList.toggle("wx-fail", S.wxErr);
      rateRow($("hmNow"), null);
      rateRow($("hmNight"), null);
      $("hmSevere").hidden = true;
      paintWind(null);
      return;
    }
    var kn = D.kNow(), hours = w.hours, i = indexOf(hours, hourKey(kn));
    if (i < 0) {
      /* A kept forecast that has run out: ask again. A new one without this hour: say so. */
      S.wx = null;
      if (w.full) { S.wxErr = true; paintWeather(); } else getWeather(true);
      return;
    }
    $("hmRain").classList.remove("retry");
    $("hmNow").parentNode.classList.remove("wx-fail");
    /* Out with no net it can be from days back: then the day too. */
    var age = Math.round((Date.parse(kn.toISOString().slice(0, 10)) - Date.parse(new Date(w.at + 3 * 3600e3).toISOString().slice(0, 10))) / 864e5);
    upd.textContent = "تحدّث " + (age === 1 ? "أمس " : age > 1 ? WX.dayName(new Date(w.at + 3 * 3600e3).toISOString().slice(0, 10)) + " " : "") + hm(new Date(w.at));
    var h = hours[i], next = hours[i + 1] || h, f = kn.getUTCMinutes() / 60;
    var temp = h.temp === null ? null : next.temp === null ? h.temp : h.temp + (next.temp - h.temp) * f;
    $("hmTemp").textContent = temp === null ? "–" : String(Math.round(temp));
    var feel = h.feel == null ? null : next.feel == null ? h.feel : h.feel + (next.feel - h.feel) * f;
    paintFeel(temp, feel);
    var day = SC.getPosition(now, S.loc.lat, S.loc.lon).altitude > -0.8;
    var s = sky(h, day);
    $("hmDesc").textContent = s[1];
    $("hmIcon").innerHTML = ICONS[s[0]];
    /* Highs and lows: the rest of the day and tonight, or tonight and tomorrow. */
    var hr = kn.getUTCHours();
    function at(dayOff, hour) {
      return indexOf(hours, hourKey(new Date(Date.UTC(kn.getUTCFullYear(), kn.getUTCMonth(), kn.getUTCDate() + dayOff, hour))));
    }
    function part(a, b) { return a < 0 || b < 0 || b < a ? [] : hours.slice(a, b + 1); }
    /* «العظمى 18، الصغرى 10» (Abdullah, 11 Dec 2026: «أعلى» did not read well in the sentence). */
    function minMax(hi, lo) {
      return [hi !== null ? "العظمى " + hi : "", lo !== null ? "الصغرى " + lo : ""].filter(Boolean).join("، ");
    }
    var hl = "";
    if (hr >= 4 && hr < 15) {
      var hi = stat(part(i, at(0, 17)), "temp", Math.max), lo = stat(part(at(0, 18), at(1, 7)), "temp", Math.min);
      hl = minMax(hi, lo);
    } else {
      var off = hr >= 15 ? 1 : 0;
      var lo2 = stat(part(hr >= 18 || hr < 4 ? i : at(0, 18), at(off, 7)), "temp", Math.min), hi2 = stat(part(at(off, 9), at(off, 17)), "temp", Math.max);
      hl = minMax(hi2, lo2);
    }
    $("hmHL").textContent = hl;
    /* Rain in the next five hours, said yes or no (Abdullah, 8 Dec 2026): rain in the forecast,
       or a chance of 30 in a hundred or more in any of them. */
    var soon = hours.slice(i, i + 6), chance = stat(soon, "chance", Math.max) || 0;
    var wet = soon.slice(1).some(function (x) { return x.rain !== null && x.rain >= 0.1; });
    $("hmRainT").textContent = h.rain !== null && h.rain >= 0.1 ? "تمطر الحين" : wet || chance >= 30 ? "فيه مطر" : "ما فيه مطر";
    /* «الحين»: this hour and the two after it. «الليلة»: from 5 المغرب (or now) to 2 الفجر. */
    rateRow($("hmNow"), judge(hours.slice(i, i + 3)));
    var a = hr < 2 ? i : at(0, Math.max(17, hr)), b = hr < 2 ? at(0, 2) : at(1, 2);
    rateRow($("hmNight"), judge(part(a, b)));
    /* «برد شديد الليلة» (Abdullah, 10 Dec 2026): المحسوسة 5 or less in the same hours as «الليلة». */
    var sev = $("hmSevere"), cold = WX.severeCold(part(a, b));
    sev.hidden = !cold;
    sev.textContent = cold ? "برد شديد الليلة، " + WX.SEVERE_TIP : "";
    paintRain(hours, kn);
    paintWind(h);
    drawCompass();
  }
  /* «المحسوسة N» under the sky word (Abdullah, 10 Dec 2026): only when it is two degrees or more
     off the temperature; three or more and the number turns blue (colder) or orange (hotter). */
  function paintFeel(temp, feel) {
    var p = $("hmFeel"), v = $("hmFeelV");
    var t = temp === null ? null : Math.round(temp), a = feel === null || feel === undefined ? null : Math.round(feel);
    var d = t === null || a === null ? 0 : a - t;
    p.hidden = Math.abs(d) <= 1;
    v.textContent = a === null ? "" : String(a);
    v.className = d <= -3 ? "f-cold" : d >= 3 ? "f-hot" : "";
  }
  /* «المطرة الياية» (Abdullah, 12 Dec 2026, in place of «أحسن ليلة هالأسبوع»): the first day in
     the next 16 with rain, light rain too (Abdullah, 12 Dec 2026: «حتى لو مطر خفيف اذكره بالمربع»).
     A day counts when the models, on average, give it 0.2 ملم or more: each model's rain over the
     day (from now, today) is added up, and the totals of the models that cover it are averaged.
     Two earlier rules missed the light showers of Monday 14 Dec: a chance of 50 or more (it was about
     30), then two models wet in the same hour (south of the city the European had them after
     midnight and the German in the morning, the American none). Light showers come at different
     hours in each model, so the day is what they are compared on.
     Shown as the day, then when in it and how much: «بالليل، خفيف». The day is named, with its date
     from a week ahead, so it is not taken for this week's (Abdullah, 12 Dec 2026). */
  var rainNext = null;
  var RAIN_DAY = 0.2;
  /* One day's rain, hours a to b-1: the models' average total, and its hours (an hour with 0.1 ملم or
     more in any model, or 0.05 on average; failing those, any rain at all). */
  function rainDay(full, hours, a, b) {
    var ms = full.models ? Object.keys(full.models).map(function (id) { return full.models[id]; }) : [];
    var tots = [], wet = [], any = [];
    ms.forEach(function (m) {
      var t = 0, n = 0;
      for (var j = a; j < b; j++) { var x = m[j]; if (x && x.rain !== null) { t += x.rain; n++; } }
      if (n) tots.push(t);
    });
    var total = 0, j;
    if (tots.length) total = tots.reduce(function (s, t) { return s + t; }, 0) / tots.length;
    else for (j = a; j < b; j++) total += hours[j].rain || 0;
    for (j = a; j < b; j++) {
      var h = hours[j], r = h.rain || 0;
      var one = ms.some(function (m) { var x = m[j]; return x && x.rain !== null && x.rain >= 0.1; });
      if (one || r >= 0.05) wet.push(j);
      else if (r >= 0.01) any.push(j);
    }
    return { total: total, hours: wet.length ? wet : any };
  }
  function rainWhen(hrs) {
    /* Parts of the day by the Kuwait clock; the last one is «لين الليل» after «من». */
    var parts = [[0, 4, "آخر الليل", "آخر الليل"], [4, 11, "الصبح", "الصبح"], [11, 15, "الظهر", "الظهر"], [15, 18, "العصر", "العصر"], [18, 24, "بالليل", "الليل"]];
    var hit = parts.filter(function (p) { return hrs.some(function (x) { return x >= p[0] && x < p[1]; }); });
    if (hit.length >= 4) return "طول اليوم";
    /* Three parts: showers on and off, «من آخر الليل لين الظهر» («لين» stays with its part when the
       line wraps in the tile). */
    if (hit.length === 3) return "من " + hit[0][2] + " لين\u00a0" + hit[2][3].replace(/ /g, "\u00a0");
    return hit.map(function (p) { return p[2]; }).join(" و");
  }
  /* The days from this hour on, each with its rain by the tile's rule: [{iso, a, b, r, amount, hrs}],
     r = rainDay(); amount and hrs only on a day that counts. */
  function rainDays(hours, kn) {
    if (!hours || !S.wx || !S.wx.full) return null;
    var full = S.wx.full, i0 = indexOf(hours, hourKey(kn));
    if (i0 < 0) return null;
    var out = [];
    for (var a = i0; a < hours.length; ) {
      var iso = hours[a].time.slice(0, 10), b = a;
      while (b < hours.length && hours[b].time.slice(0, 10) === iso) b++;
      var r = rainDay(full, hours, a, b), d = { iso: iso, a: a, b: b, r: r, wet: r.total >= RAIN_DAY && r.hours.length > 0 };
      if (d.wet) {
        var top = 0;
        r.hours.forEach(function (j) { top = Math.max(top, hours[j].rain || 0); });
        d.amount = top >= WX.T.torrent || r.total >= 10 ? "غزير" : r.total >= 3 ? "متوسط" : "خفيف";
        d.hrs = r.hours.map(function (j) { return +hours[j].time.slice(11, 13); });
      }
      out.push(d);
      a = b;
    }
    out.i0 = i0;
    return out;
  }
  function paintRain(hours, kn) {
    rainNext = null;
    var v = $("hmRainNV"), sm = $("hmRainNS");
    var days = rainDays(hours, kn);
    if (!days) { v.textContent = "…"; sm.textContent = ""; return; }
    var i0 = days.i0, day0 = days[0].iso, found = null;
    for (var k = 0; k < days.length && !found; k++) if (days[k].wet) found = days[k];
    /* One value on the tile (Abdullah, 21 Dec 2026); when and how much are in the sheet. */
    sm.textContent = "";
    if (!found) { v.textContent = "ما فيه مطر"; return; }
    var day = found.iso, hrs = found.hrs;
    var d = Math.round((Date.parse(day + "T00:00:00Z") - Date.parse(day0 + "T00:00:00Z")) / 864e5);
    var first = hrs[0], last = hrs[hrs.length - 1];
    rainNext = { day: d, from: first, toDay: last + 1 > 23 ? 1 : 0, to: last + 1 > 23 ? 0 : last + 1 };
    v.textContent = d === 0 ? (found.r.hours[0] === i0 ? "الحين" : "اليوم") : d === 1 ? "باجر" : WX.dayName(day) + (d >= 7 ? " " + (+day.slice(8, 10)) : "");
  }
  /* «المطر بالأسبوعين القادمين» (Abdullah, 17 Dec 2026): a tap on the tile opens a sheet over the
     home page, not the weather page: one row a day for fourteen days at the home page's place, by
     the tile's rule. Rain days show a cloud with one, two or three drops (خفيف، متوسط، غزير) and
     «بالليل، خفيف»; dry days are faded «ما فيه مطر». Closed by «تم», a tap outside, or a swipe down. */
  var MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  function rainIcon(n) {
    var drops = ["M12 17.5l-1 2.5", "M8.5 17.5l-1 2.5M15.5 17.5l-1 2.5", "M8 17.5l-1 2.5M12 17.5l-1 2.5M16 17.5l-1 2.5"][n - 1];
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 14.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 7.6a3.5 3.5 0 0 0 0 6.9z"/><path class="drops" d="' + drops + '"/></svg>';
  }
  function openRainSheet() {
    var days = S.wx ? rainDays(S.wx.hours, D.kNow()) : null;
    var list = $("rnList");
    list.innerHTML = "";
    $("rnPlace").textContent = S.loc.none ? "الكويت" : S.loc.name || "موقعك";
    if (!days) {
      var li0 = document.createElement("li");
      li0.className = "rn-empty";
      li0.textContent = S.wxErr ? "ما قدرنا نجيب الجو. جرب مرة ثانية." : "نشوف حالة الجو…";
      list.appendChild(li0);
    } else days.slice(0, 14).forEach(function (d, k) {
      var li = document.createElement("li"), dt = new Date(d.iso + "T00:00:00Z");
      li.className = d.wet ? "rn-wet" : "rn-dry";
      var name = k === 0 ? "اليوم" : k === 1 ? "باجر" : WX.dayName(d.iso);
      var n = d.wet ? (d.amount === "غزير" ? 3 : d.amount === "متوسط" ? 2 : 1) : 0;
      li.innerHTML = '<span class="rn-day"><b></b><small></small></span><span class="rn-ic"></span><span class="rn-what"></span>';
      li.querySelector("b").textContent = name;
      li.querySelector("small").textContent = dt.getUTCDate() + " " + MONTHS_AR[dt.getUTCMonth()];
      if (n) li.querySelector(".rn-ic").innerHTML = rainIcon(n);
      li.querySelector(".rn-what").textContent = d.wet ? rainWhen(d.hrs).replace(/\u00a0/g, " ") + "، " + d.amount : "ما فيه مطر";
      list.appendChild(li);
    });
    var sh = $("rnSheet");
    sh.hidden = false;
    $("rnBox").style.transform = "";
    $("rnList").scrollTop = 0;
    $("rnOk").focus({ preventScroll: true });
  }
  function closeRainSheet() {
    var sh = $("rnSheet");
    if (sh.hidden) return;
    sh.hidden = true;
    $("rnBox").style.transform = "";
    $("hmRainN").focus({ preventScroll: true });
  }
  function rainSheetWire() {
    var sh = $("rnSheet"), box = $("rnBox"), list = $("rnList"), y0 = null, dy = 0;
    $("rnOk").addEventListener("click", closeRainSheet);
    sh.addEventListener("click", function (e) { if (e.target === sh) closeRainSheet(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeRainSheet(); });
    /* Swipe down: from the grab bar or header anywhere, from the list only when it is at its top. */
    box.addEventListener("touchstart", function (e) {
      var inList = list.contains(e.target);
      y0 = inList && list.scrollTop > 0 ? null : e.touches[0].clientY;
      dy = 0;
      box.style.transition = "none";
    }, { passive: true });
    box.addEventListener("touchmove", function (e) {
      if (y0 === null) return;
      dy = e.touches[0].clientY - y0;
      if (dy > 0) { box.style.transform = "translateY(" + dy + "px)"; if (e.cancelable) e.preventDefault(); }
      else { dy = 0; box.style.transform = ""; }
    }, { passive: false });
    box.addEventListener("touchend", function () {
      if (y0 === null) return;
      y0 = null;
      box.style.transition = "";
      if (dy > 90) closeRainSheet(); else box.style.transform = "";
    });
  }
  /* Today, by the calendar and by Umm al-Qura's. */
  function paintDate(now) {
    var g = "", hj = "";
    try { g = new Intl.DateTimeFormat("ar-u-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(now).replace("،", ""); } catch (e) {}
    try { hj = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "long", year: "numeric" }).format(now).replace(/\s*هـ\s*$/, ""); } catch (e) {}
    $("hmDate").textContent = g && hj ? g + "، " + hj : g || hj;
  }
  /* The score as shown: already to the nearest half (rate.js). */
  function out10(o) { return String(o.shown !== undefined ? o.shown : o.score); }
  function rateRow(btn, o) {
    var v = btn.querySelector(".v");
    if (!o) {
      btn.removeAttribute("data-l");
      v.textContent = S.wxErr && !S.wx ? "" : "…";
      return;
    }
    btn.setAttribute("data-l", String(o.level));
    v.textContent = WX.LABELS[o.level] + " ";
    v.appendChild(el("b", null, String(out10(o))));
    v.appendChild(document.createTextNode(" من 10"));
  }
  function paintWind(h) {
    if (!h || h.wind === null) {
      mcSet("w", null);
      $("hmWindT").removeAttribute("data-l");
      $("hmWindV").textContent = "…";
      $("hmWindS").textContent = "";
      return;
    }
    /* The direction is on the little compass (Abdullah, 12 Dec 2026: no «شمالي غربي» here). */
    var w = Math.round(h.wind), v = $("hmWindV");
    v.textContent = "";
    if (w < 2 || h.dir === null) v.textContent = "ساكن";
    else v.appendChild(el("span", "nw", w + " كيلو"));
    /* The gusts are inside, on the wind page (Abdullah, 21 Dec 2026); they still colour the tile. */
    $("hmWindS").textContent = "";
    /* Green, yellow or red, by the weather page's own lines for wind and gusts. */
    var T = WX.T, g = h.gust === null ? 0 : h.gust;
    $("hmWindT").setAttribute("data-l", h.wind >= T.windRed || g >= T.gustRed ? "3" : h.wind > T.windYellow || g > T.gustYellow ? "2" : "0");
    mcSet("w", w < 2 || h.dir === null ? null : norm(h.dir + 180));
  }

  /* ---------- prayer, qibla, sun and moon ---------- */
  /* Each country's own method, as its ministry publishes: Umm al-Qura in Saudi (Isha half an hour
     later in Ramadan), Qatar's and Dubai's, and Kuwait's for Kuwait and everywhere else. Asr and
     Maghrib are rounded up to the minute and the others to the nearest, the way the published
     tables do. */
  function ramadan(d) {
    try {
      return +String(new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { month: "numeric" }).format(d)).replace(/\D/g, "") === 9;
    } catch (e) { return false; }
  }
  function prayers(loc, day) {
    var M = AD.CalculationMethod, cc = loc.cc || guessCC(loc.lat, loc.lon);
    var p = cc === "sa" ? M.UmmAlQura() : cc === "qa" ? M.Qatar() : cc === "ae" ? M.Dubai() : M.Kuwait();
    p.rounding = AD.Rounding.None;
    if (cc === "sa" && ramadan(day)) p.adjustments.isha = 30;
    var t = new AD.PrayerTimes(new AD.Coordinates(loc.lat, loc.lon), day, p);
    var out = [["الفجر", t.fajr, false], ["الظهر", t.dhuhr, false], ["العصر", t.asr, true], ["المغرب", t.maghrib, true], ["العشاء", t.isha, false]]
      .map(function (x) { var ms = x[1].getTime(); return { name: x[0], at: new Date((x[2] ? Math.ceil(ms / 6e4) : Math.round(ms / 6e4)) * 6e4) }; });
    /* The sunrise by the same method, for the day's list (not a prayer, so never «the next prayer»). */
    out.rise = { name: "الشروق", at: new Date(Math.round(t.sunrise.getTime() / 6e4) * 6e4), rise: true };
    return out;
  }
  var today = null;   /* today's prayers and sun, worked out again when the day or the place changes */
  function dayInfo(now) {
    var key = now.toDateString() + S.loc.lat + "," + S.loc.lon + S.loc.cc;
    if (today && today.key === key) return today;
    var off = -now.getTimezoneOffset(), loc = S.loc, d0 = noon(now), d1 = addDay(d0, 1);
    var t0 = SC.getTimes(d0, loc.lat, loc.lon, 0, off), t1 = SC.getTimes(d1, loc.lat, loc.lon, 0, off);
    today = {
      key: key, pr: prayers(loc, d0), pr1: prayers(loc, d1),
      rise: t0.sunrise, set: t0.sunset, rise1: t1.sunrise, set1: t1.sunset,
      moon: [SC.getMoonTimes(d0, loc.lat, loc.lon, off), SC.getMoonTimes(d1, loc.lat, loc.lon, off)]
    };
    return today;
  }
  function paintSky() {
    if (!S.loc) return;
    var now = new Date(), t = dayInfo(now);
    paintDate(now);
    /* The next prayer; after العشاء, tomorrow's الفجر. */
    var next = null;
    t.pr.forEach(function (p) { if (!next && p.at > now) next = p; });
    if (!next) next = t.pr1[0];
    /* Its name and how long till it (Abdullah, 21 Dec 2026); the time is on the prayers page. */
    $("hmPrayerV").textContent = next.name;
    $("hmPrayerS").textContent = inShort(next.at - now);
    /* The qibla, from north. */
    var q = AD.Qibla(new AD.Coordinates(S.loc.lat, S.loc.lon));
    /* The direction in words only (Abdullah, 21 Dec 2026); the degrees are on the compass. */
    $("hmQiblaV").textContent = dir8(q);
    mcSet("q", q);
    /* The sun's arrow: where it is, or (faint) where it will rise. */
    var spos = SC.getPosition(now, S.loc.lat, S.loc.lon), srise = t.rise && now < t.rise ? t.rise : t.rise1;
    if (spos.altitude > 0) mcSet("s", spos.azimuth, false);
    else mcSet("s", srise ? SC.getPosition(srise, S.loc.lat, S.loc.lon).azimuth : null, true);
    /* The sun: its next rise or set only (Abdullah, 21 Dec 2026). */
    var sv;
    if (t.rise && now < t.rise) sv = "تشرق " + hm(nearestMin(t.rise));
    else if (t.set && now < t.set) sv = "تغرب " + hm(nearestMin(t.set));
    else sv = t.rise1 ? "تشرق " + hm(nearestMin(t.rise1)) : "–";
    $("hmSunV").textContent = sv;
    paintMoon(now, t);
    paintAdhkar(now, t);
  }
  /* The moon: its phase, and what it does tonight, which matters out in the desert. */
  function moonName(p) {
    return p < 0.03 || p > 0.97 ? "محاق" : p < 0.22 ? "هلال" : p < 0.28 ? "تربيع أول" : p < 0.47 ? "أحدب متزايد" :
      p < 0.53 ? "بدر" : p < 0.72 ? "أحدب متناقص" : p < 0.78 ? "تربيع ثاني" : "هلال";
  }
  function paintMoon(now, t) {
    var il = SC.getMoonIllumination(now);
    $("hmMoonV").textContent = moonName(il.phase);
    $("hmMoonIc").innerHTML = moonArc(now, il.phase);
    /* The phase only (Abdullah, 21 Dec 2026); its rise and set are on the moon page. */
    $("hmMoonS").textContent = "";
  }
  /* The moon's rises and sets around now: yesterday's, today's, tomorrow's and the day after's. */
  function moonEvents(now) {
    var off = -now.getTimezoneOffset(), loc = S.loc, ev = [];
    for (var i = -1; i <= 2; i++) {
      var m = SC.getMoonTimes(addDay(noon(now), i), loc.lat, loc.lon, off);
      if (m.rise) ev.push({ at: m.rise, rise: true });
      if (m.set) ev.push({ at: m.set, rise: false });
    }
    return ev.sort(function (x, y) { return x.at - y.at; });
  }
  /* The tile's small sky (11 Dec, like the sun's): the moon on its arc, as far along as it has
     come since it rose (rising on the right); under the horizon, faint, when it is down. */
  function moonArc(now, phase) {
    var up = SC.getMoonPosition(now, S.loc.lat, S.loc.lon).altitude > 0, x = 16, y = 27.4, ev = moonEvents(now);
    if (up) {
      var r = null, st = null;
      ev.forEach(function (e) { if (e.rise && e.at <= now) r = e.at; if (!e.rise && e.at > now && !st) st = e.at; });
      var f = r && st ? Math.min(1, Math.max(0, (now - r) / (st - r))) : 0.5, a = Math.PI * f;
      x = 16 + 12 * Math.cos(a); y = 23 - 12 * Math.sin(a);
    }
    return '<svg viewBox="0 0 32 32" fill="none" stroke-linecap="round" aria-hidden="true" focusable="false">' +
      '<path d="M4 23a12 12 0 0 1 24 0" stroke="var(--line)" stroke-width="1.8" stroke-dasharray="2 3"/><path d="M3 23h26" stroke="currentColor" stroke-width="1.8"/>' +
      '<g class="' + (up ? "mo-up" : "mo-down") + '" transform="translate(' + (x - 6.4).toFixed(2) + " " + (y - 6.4).toFixed(2) + ') scale(.4)">' +
      '<circle cx="16" cy="16" r="14.5" class="mo-ring"/>' + moonShapes(phase) + "</g></svg>";
  }
  /* The lit part: the limb on one side, the terminator an ellipse. Waxing is lit on the right. */
  function moonSVG(phase) {
    return '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">' + moonShapes(phase) + "</svg>";
  }
  function moonShapes(phase) {
    var r = 12, f = (1 - Math.cos(2 * Math.PI * phase)) / 2, waxing = phase < 0.5;
    var k = Math.abs(1 - 2 * f) * r;
    var lit = f < 0.01 ? "" : f > 0.99 ? '<circle cx="16" cy="16" r="12" fill="#EFCB6A"/>' :
      '<path fill="#EFCB6A" d="M16 4A12 12 0 0 ' + (waxing ? 1 : 0) + " 16 28A" + k.toFixed(2) + " 12 0 0 " + ((f > 0.5) === waxing ? 1 : 0) + ' 16 4Z"/>';
    return '<circle cx="16" cy="16" r="12" class="moon-dark"/>' + lit;
  }

  /* ---------- the adhkar ---------- */
  var adhkarKey = "sabah";
  function paintAdhkar(now, t) {
    var tile = $("hmAdhkar");
    tile.hidden = !ADHKAR || !window.Adhkar;
    if (tile.hidden) return;
    adhkarKey = window.Adhkar.pick(now, t.pr[0].at, t.pr[1].at);
    $("hmAdhkarV").textContent = "أذكار " + window.Adhkar.NAMES[adhkarKey];
    /* No count under it (21 Dec 2026), like the other tiles. */
    $("hmAdhkarS").textContent = "";
  }
  function showAdhkar(key) {
    adhkarKey = key;
    try { sessionStorage.setItem("kashta-sub", key); } catch (e) {}
    Array.prototype.forEach.call($("adhkarSeg").children, function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-k") === key)); });
    var box = $("adhkarList");
    window.Adhkar.load().then(function (d) { if (adhkarKey === key) window.Adhkar.render(box, d[key]); }, function () {
      box.textContent = "";
      box.appendChild(el("p", "note", "ما قدرنا نفتح الأذكار. تأكد من النت وجرب مرة ثانية."));
    });
  }
  function openAdhkar() {
    K.show("adhkar");
    showAdhkar(adhkarKey);
    if (!(window.history.state && window.history.state.adhkar)) { try { window.history.pushState({ k: K.code(), adhkar: 1 }, "", window.location.href); } catch (e) {} }
    window.scrollTo(0, 0);
  }
  window.addEventListener("popstate", function (e) {
    if (document.body.getAttribute("data-view") === "adhkar" && !(e.state && e.state.adhkar)) K.show("main");
  });
  /* Leaving by the bar takes the adhkar's own step out of Back. */
  document.querySelector(".tabbar").addEventListener("click", function () {
    var v = document.body.getAttribute("data-view"), st = window.history.state;
    if (st && ((v === "adhkar" && st.adhkar) || (v === "compass" && st.compass) || (v === "prayers" && st.prayers) || (v === "moon" && st.moon))) window.history.back();
  }, true);

  /* ---------- the compass: the qibla, the wind and the sun around him ---------- */
  /* The phone's heading: Safari gives it straight (after he allows motion, which it asks for
     only from a tap: the tile that opens this page is that tap); other phones give an absolute
     alpha. The dial turns so where the phone points is at the top. */
  var C = { heading: null, smooth: null, raf: 0, listening: false, state: "", built: null, text: {} };
  function norm(a) { return ((a % 360) + 360) % 360; }
  function turn(a) { a = norm(a); return a > 180 ? a - 360 : a; }      /* + is to his right */
  function where(d) {
    var a = Math.abs(d), side = d > 0 ? "اليمين" : "اليسار";
    return a <= 20 ? "قدامك" : a <= 70 ? "قدامك على " + side : a <= 110 ? (d > 0 ? "على يمينك" : "على يسارك") : a <= 160 ? "وراك على " + side : "وراك";
  }
  function from(d) {
    var a = Math.abs(d), side = d > 0 ? "اليمين" : "اليسار";
    return a <= 20 ? "من قدامك" : a <= 70 ? "من قدامك على " + side : a <= 110 ? (d > 0 ? "من يمينك" : "من يسارك") : a <= 160 ? "من وراك على " + side : "من وراك";
  }
  function nowHour() {
    if (!S.wx) return null;
    var i = indexOf(S.wx.hours, hourKey(D.kNow()));
    return i < 0 ? null : S.wx.hours[i];
  }
  function onOrient(e) {
    var h = null;
    if (typeof e.webkitCompassHeading === "number" && e.webkitCompassHeading >= 0) h = e.webkitCompassHeading;
    else if (e.absolute && e.alpha !== null) h = 360 - e.alpha;
    if (h === null) return;
    var so = (window.screen.orientation && window.screen.orientation.angle) || window.orientation || 0;
    C.heading = norm(h + so);
    C.state = "on";
    if (!C.raf) C.raf = window.requestAnimationFrame(frame);
  }
  function frame() {
    C.raf = 0;
    if (C.heading === null) return;
    C.smooth = C.smooth === null ? C.heading : norm(C.smooth + turn(C.heading - C.smooth) * 0.2);
    drawCompass();
    if (Math.abs(turn(C.heading - C.smooth)) > 0.2) C.raf = window.requestAnimationFrame(frame);
  }
  function listen() {
    if (C.listening) return;
    C.listening = true;
    C.ev = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(C.ev, onOrient);
    /* Nothing after two seconds: this device has no compass. */
    setTimeout(function () { if (C.heading === null && C.listening) { C.state = "none"; drawCompass(); } }, 2000);
  }
  function stopCompass() {
    if (C.listening) window.removeEventListener(C.ev, onOrient);
    C.listening = false;
    C.heading = C.smooth = null;
    if (C.raf) window.cancelAnimationFrame(C.raf);
    C.raf = 0;
  }
  function startCompass() {
    var DO = window.DeviceOrientationEvent;
    $("cmpStart").hidden = true;
    if (DO && typeof DO.requestPermission === "function") {
      var p;
      try { p = DO.requestPermission(); } catch (e) { p = Promise.reject(e); }
      p.then(function (r) {
        if (r === "granted") listen(); else { C.state = "off"; drawCompass(); }
      }, function () { C.state = "tap"; drawCompass(); });
    } else if (DO) listen();
    else { C.state = "none"; drawCompass(); }
  }
  /* ---------- the little compasses on the tiles ---------- */
  /* Abdullah, 12 Dec 2026: the qibla, the sun and the wind tiles each carry a small compass that
     turns with the phone, its red mark on north and its arrow on the qibla, the sun (faint at
     where it will rise when it is down) or where the wind is going. The big page keeps the rest.
     iPhone asks for leave once, from a tap: the strip «فعّل البوصلة» above the tiles; once given,
     the strip never comes back, and on later opens the first touch anywhere asks again quietly
     (Safari forgets between visits but does not ask him twice). Off the main page it stops. */
  var MC = { heading: null, smooth: null, raf: 0, on: false, ev: "", az: {}, el: null, touchAsk: false, wait: 0 };
  var MC_KEY = "kashta-cmp-ok";
  function mcSvg(tip) {
    var ticks = "";
    for (var a = 0; a < 360; a += 45) {
      var p1 = pos(a, 19.5), p2 = pos(a, a % 90 ? 18 : 16.5);
      ticks += '<line class="tick" x1="' + p1[0] + '" y1="' + p1[1] + '" x2="' + p2[0] + '" y2="' + p2[1] + '"/>';
    }
    return '<g transform="translate(23 23)"><circle class="ring" r="21"/><g class="dial">' + ticks + '<path class="north" d="M0 -22.2l3 5h-6z"/></g>' +
      '<g class="needle"><path class="arr" d="M0 10V-12"/><path class="arr" d="M-5 -7l5 -5 5 5"/>' + tip + '</g></g>';
  }
  function mcBuild() {
    if (MC.el) return;
    MC.el = {};
    [["q", "mcQ", '<rect x="-3.5" y="-21.2" width="7" height="7" rx="1" class="kaaba"/>'],
     ["s", "mcS", '<circle class="sun" cy="-17.8" r="4"/>'],
     ["w", "mcW", ""]].forEach(function (x) {
      var s = $(x[1]);
      s.innerHTML = mcSvg(x[2]);
      MC.el[x[0]] = { svg: s, dial: s.querySelector(".dial"), needle: s.querySelector(".needle") };
    });
  }
  /* Where each arrow points, from north: called when the sky or the wind is painted. */
  function mcSet(k, az, faint) {
    mcBuild();
    MC.az[k] = az;
    var e = MC.el[k];
    e.needle.style.visibility = az === null ? "hidden" : "";
    e.svg.classList.toggle("faint", !!faint);
    mcDraw();
  }
  function mcDraw() {
    if (!MC.el) return;
    var hd = MC.smooth === null ? 0 : MC.smooth;
    ["q", "s", "w"].forEach(function (k) {
      var e = MC.el[k], az = MC.az[k];
      e.dial.setAttribute("transform", "rotate(" + (-hd).toFixed(1) + ")");
      if (az !== null && az !== undefined) e.needle.setAttribute("transform", "rotate(" + norm(az - hd).toFixed(1) + ")");
    });
  }
  function mcOrient(e) {
    var h = null;
    if (typeof e.webkitCompassHeading === "number" && e.webkitCompassHeading >= 0) h = e.webkitCompassHeading;
    else if (e.absolute && e.alpha !== null) h = 360 - e.alpha;
    if (h === null) return;
    var so = (window.screen.orientation && window.screen.orientation.angle) || window.orientation || 0;
    MC.heading = norm(h + so);
    $("cmpPill").hidden = true;
    if (!MC.raf) MC.raf = window.requestAnimationFrame(mcFrame);
  }
  function mcFrame() {
    MC.raf = 0;
    if (MC.heading === null) return;
    MC.smooth = MC.smooth === null ? MC.heading : norm(MC.smooth + turn(MC.heading - MC.smooth) * 0.2);
    mcDraw();
    if (Math.abs(turn(MC.heading - MC.smooth)) > 0.2) MC.raf = window.requestAnimationFrame(mcFrame);
  }
  function mcNeedsAsk() {
    var DO = window.DeviceOrientationEvent;
    return !!(DO && typeof DO.requestPermission === "function");
  }
  function mcListen() {
    if (MC.on || !window.DeviceOrientationEvent) return;
    MC.on = true;
    MC.ev = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(MC.ev, mcOrient);
  }
  function mcStop() {
    if (MC.on) window.removeEventListener(MC.ev, mcOrient);
    MC.on = false;
    MC.heading = MC.smooth = null;
    if (MC.raf) window.cancelAnimationFrame(MC.raf);
    MC.raf = 0;
    mcDraw();
  }
  function mcAsk(quiet) {
    var p;
    try { p = window.DeviceOrientationEvent.requestPermission(); } catch (e) { p = Promise.reject(e); }
    return p.then(function (r) {
      if (r !== "granted") { if (!quiet) lsDel(MC_KEY); return; }
      lsSet(MC_KEY, "1");
      $("cmpPill").hidden = true;
    }, function () {});
  }
  function mcTouch() {
    document.removeEventListener("click", mcTouch, true);
    MC.touchAsk = false;
    if (MC.heading === null && lsGet(MC_KEY)) mcAsk(true);
  }
  /* The main page shown or hidden (or the app put away). It listens first; only a phone that
     says nothing in a second and has to ask (iPhone) gets the strip, or, once he gave leave
     before, a quiet ask on his next touch. */
  function mcShown(on) {
    clearTimeout(MC.wait);
    if (!on) { mcStop(); return; }
    mcListen();
    MC.wait = setTimeout(function () {
      if (MC.heading !== null || !MC.on || !mcNeedsAsk()) return;
      if (!lsGet(MC_KEY)) { $("cmpPill").hidden = false; return; }
      if (!MC.touchAsk) { MC.touchAsk = true; document.addEventListener("click", mcTouch, true); }
    }, 1000);
  }
  /* One compass each: the qibla, the wind or the sun, from the tile he tapped. */
  var TITLES = { qibla: "القبلة", wind: "الهوا", sun: "الشمس", moon: "القمر" };
  function openCompass(e) {
    var b = e && e.currentTarget;
    C.mode = b && b.id === "hmWindT" ? "wind" : b && b.id === "hmSunT" ? "sun" : b && b.id === "hmMoonT" ? "moon" : "qibla";
    C.state = "";
    C.built = null;
    C.text = {};
    $("cmpTitle").textContent = TITLES[C.mode];
    ["qibla", "wind", "sun", "moon"].forEach(function (m) { $("cmpRow-" + m).hidden = m !== C.mode; });
    $("cmpCam").hidden = C.mode !== "sun";
    $("cmpMoonMore").hidden = C.mode !== "moon";
    K.show("compass");
    try { sessionStorage.setItem("kashta-sub", C.mode); } catch (e) {}
    startCompass();
    drawCompass();
    if (!(window.history.state && window.history.state.compass)) { try { window.history.pushState({ k: K.code(), compass: 1 }, "", window.location.href); } catch (e) {} }
    window.scrollTo(0, 0);
  }
  function pos(b, r) { var t = b * Math.PI / 180; return [Math.round(r * Math.sin(t) * 10) / 10, Math.round(-r * Math.cos(t) * 10) / 10]; }
  /* The dial is drawn once for the place and the hour, then only turned. */
  function buildDial(q, w, sun, moon) {
    if (C.mode !== "wind") w = null;
    if (C.mode !== "moon") moon = null;
    if (C.mode !== "sun") sun = null;
    var o = [], up = [];
    o.push('<circle r="150" class="cd-face"/>');
    for (var d = 0; d < 360; d += 10) {
      var a = pos(d, 150), b = pos(d, d % 30 ? 142 : 133);
      o.push('<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" class="' + (d % 90 ? "cd-tick" : "cd-tick4") + '"/>');
    }
    [["شمال", 0], ["شرق", 90], ["جنوب", 180], ["غرب", 270]].forEach(function (c) {
      var p = pos(c[1], sun && sun.hours ? 84 : C.mode === "moon" ? 96 : 108);
      up.push(p);
      o.push('<g class="cd-up" transform="translate(' + p[0] + " " + p[1] + ')"><text y="8" text-anchor="middle" class="' + (c[1] ? "cd-l" : "cd-l cd-n") + '">' + c[0] + "</text></g>");
    });
    if (w) {
      var w1 = pos(w.dir, 98), w2 = pos(w.dir + 180, 98);
      o.push('<line x1="' + w1[0] + '" y1="' + w1[1] + '" x2="' + w2[0] + '" y2="' + w2[1] + '" class="cd-wind"/>');
      o.push('<path transform="translate(' + w2[0] + " " + w2[1] + ") rotate(" + Math.round(w.dir + 180) + ')" d="M0 -12 L-11 6 L11 6 Z" class="cd-windh"/>');
    }
    if (sun && sun.hours) sun.hours.forEach(function (x) {
      /* Where the sun is at each whole hour it is up, written on the rim; the letters move in. */
      var p = pos(x.az, 121);
      up.push(p);
      o.push('<g class="cd-up" transform="translate(' + p[0] + " " + p[1] + ')"><text y="5.5" text-anchor="middle" class="cd-hr">' + (x.h % 12 || 12) + "</text></g>");
    });
    if (sun) {
      var s = pos(sun.az, sun.hours ? 143 : 132);
      o.push('<circle cx="' + s[0] + '" cy="' + s[1] + '" r="11" class="' + (sun.up ? "cd-sun" : "cd-sun cd-sunoff") + '"/>');
    }
    if (moon) {
      /* The moon: a line from the middle to it on the rim, and the moon itself as it looks tonight. */
      var m1 = pos(moon.az, 122), m0 = pos(moon.az, 20), mp = pos(moon.az, 140);
      o.push('<line x1="' + m0[0] + '" y1="' + m0[1] + '" x2="' + m1[0] + '" y2="' + m1[1] + '" class="' + (moon.up ? "cd-mline" : "cd-mline cd-moff") + '"/>');
      up.push(mp);
      o.push('<g class="cd-up' + (moon.up ? "" : " cd-moff") + '" transform="translate(' + mp[0] + " " + mp[1] + ')"><g transform="translate(-13 -13) scale(.8125)"><circle cx="16" cy="16" r="15.5" class="mo-ring"/>' + moonShapes(moon.phase) + "</g></g>");
    }
    var k = pos(q, 74), k0 = pos(q, 20);
    if (C.mode === "qibla") o.push('<line x1="' + k0[0] + '" y1="' + k0[1] + '" x2="' + k[0] + '" y2="' + k[1] + '" class="cd-qline"/>');
    if (C.mode === "qibla") up.push(k);
    if (C.mode === "qibla") o.push('<g class="cd-up" transform="translate(' + k[0] + " " + k[1] + ')"><rect x="-13" y="-13" width="26" height="26" rx="2.5" class="kaaba"/><line x1="-13" y1="-5" x2="13" y2="-5" stroke="#C9A227" stroke-width="3"/></g>');
    var svg = $("cmpDial");
    svg.innerHTML = '<g id="cmpRot">' + o.join("") + '</g><path d="M0 -158 L-9 -172 L9 -172 Z" class="cd-me"/><circle r="5" class="cd-hub"/>';
    C.rot = $("cmpRot");
    C.up = Array.prototype.slice.call(svg.querySelectorAll(".cd-up")).map(function (g, i) { return [g, up[i]]; });
  }
  /* The whole hours between this sunrise and sunset (today's, or tomorrow's after sunset). */
  function sunHours(rise, set) {
    if (!rise || !set || !(set > rise)) return [];
    var out = [], at = new Date(rise.getTime());
    at.setMinutes(0, 0, 0);
    if (at < rise) at.setHours(at.getHours() + 1);
    for (; at < set; at = new Date(at.getTime() + 36e5))
      out.push({ h: at.getHours(), az: SC.getPosition(at, S.loc.lat, S.loc.lon).azimuth });
    return out;
  }
  function setText(id, t) { if (C.text[id] !== t) { C.text[id] = t; $(id).textContent = t; } }
  function drawCompass() {
    if (!S.loc || document.body.getAttribute("data-view") !== "compass") return;
    var now = new Date(), loc = S.loc, t = dayInfo(now), h = nowHour();
    var q = AD.Qibla(new AD.Coordinates(loc.lat, loc.lon));
    var sp = SC.getPosition(now, loc.lat, loc.lon), up = sp.altitude > 0;
    var next = !up ? (t.rise && now < t.rise ? t.rise : t.rise1) : t.set;
    var sun = up ? { az: sp.azimuth, up: true } : next ? { az: SC.getPosition(next, loc.lat, loc.lon).azimuth, up: false } : null;
    if (sun && C.mode === "sun") sun.hours = sunHours(now < t.set || !t.rise1 ? t.rise : t.rise1, now < t.set || !t.set1 ? t.set : t.set1);
    var w = h && h.dir !== null && h.wind !== null && h.wind >= 2 ? { dir: h.dir } : null;
    var moon = null, mev = [];
    if (C.mode === "moon") {
      var mpos = SC.getMoonPosition(now, loc.lat, loc.lon);
      mev = moonEvents(now).filter(function (e) { return e.at > now; });
      var nr = null;
      mev.forEach(function (e) { if (e.rise && !nr) nr = e.at; });
      moon = mpos.altitude > 0 ? { az: mpos.azimuth, up: true } : nr ? { az: SC.getMoonPosition(nr, loc.lat, loc.lon).azimuth, up: false } : { az: mpos.azimuth, up: false };
      moon.phase = SC.getMoonIllumination(now).phase;
    }
    var key = [C.mode, moon ? Math.round(moon.az) + (moon.up ? "u" : "d") + Math.round(moon.phase * 100) : "-", loc.lat, loc.lon, w ? Math.round(w.dir) : "-", sun ? Math.round(sun.az) + (sun.up ? "u" : "d") + (sun.hours ? sun.hours.length + "@" + (sun.hours[0] || {}).h : "") : "-"].join(",");
    if (C.built !== key) { C.built = key; buildDial(q, w, sun, moon); }
    var hd = C.smooth === null ? 0 : C.smooth;
    C.rot.setAttribute("transform", "rotate(" + (-hd).toFixed(1) + ")");
    C.up.forEach(function (x) { x[0].setAttribute("transform", "translate(" + x[1][0] + " " + x[1][1] + ") rotate(" + hd.toFixed(1) + ")"); });
    var on = C.smooth !== null, dq = turn(q - hd);
    var st = $("cmpStatus"), calm = !h || h.wind === null || h.wind < 2 || h.dir === null;
    if (C.mode === "moon" && !moon.up) {
      st.className = "cmp-status";
      setText("cmpStatus", "القمر غايب");
    } else if (on && C.mode === "moon") {
      st.className = "cmp-status";
      setText("cmpStatus", "القمر " + where(turn(moon.az - hd)));
    } else if (C.mode === "sun" && !up) {
      st.className = "cmp-status";
      setText("cmpStatus", "الشمس غايبة");
    } else if (on && C.mode === "wind") {
      st.className = "cmp-status";
      setText("cmpStatus", !h || h.wind === null ? "" : calm ? "الهوا ساكن" : "الهوا جاي " + from(turn(h.dir - hd)));
    } else if (on && C.mode === "sun") {
      st.className = "cmp-status";
      setText("cmpStatus", "الشمس " + where(turn(sp.azimuth - hd)));
    } else if (on) {
      st.className = "cmp-status" + (Math.abs(dq) <= 5 ? " good" : "");
      setText("cmpStatus", Math.abs(dq) <= 5 ? "القبلة قدامك" : "لف " + (dq > 0 ? "يمين " : "يسار ") + Math.round(Math.abs(dq)) + " درجة");
    } else {
      st.className = "cmp-status muted";
      setText("cmpStatus", C.state === "none" ? "جهازك ما فيه بوصلة، الشمال فوق" : C.state === "off" ? "البوصلة مقفولة عن المتصفح" : "");
    }
    $("cmpStart").hidden = !(C.state === "tap" || C.state === "off");
    setText("cmpQiblaT", Math.round(q) + " درجة");
    setText("cmpQiblaS", dir8(q));
    if (h && h.wind !== null) {
      setText("cmpWindT", calm ? "ساكن" : WX.dirName(h.dir) + " " + Math.round(h.wind) + " كيلو");
      setText("cmpWindS", calm || h.gust === null ? "" : "الهبات لين " + Math.round(h.gust));
    } else { setText("cmpWindT", "…"); setText("cmpWindS", ""); }
    if (C.mode === "moon") {
      /* Its next rise and set, by the clock. */
      var w2 = mev.slice(0, 2).map(function (e) { return (e.rise ? "يطلع " : "يغيب ") + clockWord(e.at); });
      setText("cmpMoonT", w2[0] || "–");
      setText("cmpMoonS", w2[1] || "");
      $("cmpMoonIc").innerHTML = moonSVG(moon.phase);
    }
    if (up) {
      setText("cmpSunT", t.set ? "تغرب " + hm(nearestMin(t.set)) : "");
      setText("cmpSunS", t.set ? dir8(SC.getPosition(t.set, loc.lat, loc.lon).azimuth) : "");
    } else {
      setText("cmpSunT", next ? "تشرق " + hm(nearestMin(next)) : "");
      setText("cmpSunS", next ? dir8(sun.az) : "");
    }
  }

  /* ---------- the sun's path over the camera ---------- */
  /* The camera's view, with today's path of the sun drawn on it (tomorrow's after sunset): the
     hours along it, where it rises and sets, and the sun now. Where the phone points comes from
     its orientation: alpha, beta and gamma give the phone in the world (east, north, up); Safari's
     alpha is not tied to north, so it is turned by the difference from its compass heading. */
  var CAM = { stream: null, o: null, off: null, raf: 0, path: null, f: 0 };
  function camOrient(e) {
    if (e.alpha === null || e.beta === null) return;
    var a = e.alpha;
    if (typeof e.webkitCompassHeading === "number" && e.webkitCompassHeading >= 0) {
      var off = turn(360 - e.webkitCompassHeading - e.alpha);
      CAM.off = CAM.off === null ? off : norm(CAM.off + turn(off - CAM.off) * 0.05);
      a = e.alpha + CAM.off;
    } else if (!e.absolute && CAM.ev === "deviceorientation") return;
    CAM.o = [a, e.beta, e.gamma || 0];
  }
  /* The phone's axes in the world, from alpha, beta, gamma (the W3C order: z, then x, then y). */
  function axes(o) {
    var r = Math.PI / 180, a = o[0] * r, b = o[1] * r, g = o[2] * r;
    var ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    var m = [ca * cg - sa * sb * sg, -cb * sa, ca * sg + cg * sa * sb,
             cg * sa + ca * sb * sg, ca * cb, sa * sg - ca * cg * sb,
             -cb * sg, sb, cb * cg];
    var right = [m[0], m[3], m[6]], up = [m[1], m[4], m[7]], back = [m[2], m[5], m[8]];
    var turnS = ((window.screen.orientation && window.screen.orientation.angle) || window.orientation || 0) * r;
    var c = Math.cos(turnS), s = Math.sin(turnS);
    return { right: [right[0] * c - up[0] * s, right[1] * c - up[1] * s, right[2] * c - up[2] * s],
             up: [right[0] * s + up[0] * c, right[1] * s + up[1] * c, right[2] * s + up[2] * c],
             fwd: [-back[0], -back[1], -back[2]] };
  }
  function dirOf(az, alt) {
    var r = Math.PI / 180;
    return [Math.cos(alt * r) * Math.sin(az * r), Math.cos(alt * r) * Math.cos(az * r), Math.sin(alt * r)];
  }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function sunPath() {
    var loc = S.loc, now = new Date(), t = dayInfo(now);
    var day = t.set && now < t.set ? [t.rise, t.set] : [t.rise1, t.set1];
    if (!day[0] || !day[1]) return null;
    var pts = [], hours = [];
    for (var m = day[0].getTime(); m <= day[1].getTime(); m += 5 * 6e4) {
      var p = SC.getPosition(new Date(m), loc.lat, loc.lon);
      pts.push(dirOf(p.azimuth, p.altitude));
    }
    var h0 = new Date(day[0].getTime()); h0.setMinutes(0, 0, 0);
    for (var hm2 = h0.getTime() + 36e5; hm2 < day[1].getTime(); hm2 += 36e5) {
      var q = SC.getPosition(new Date(hm2), loc.lat, loc.lon), hh = new Date(hm2).getHours();
      hours.push([dirOf(q.azimuth, q.altitude), String(hh % 12 || 12)]);
    }
    var rz = SC.getPosition(day[0], loc.lat, loc.lon), st = SC.getPosition(day[1], loc.lat, loc.lon);
    return { pts: pts, hours: hours,
      rise: [dirOf(rz.azimuth, 0), "تشرق " + hm(nearestMin(day[0]))],
      set: [dirOf(st.azimuth, 0), "تغرب " + hm(nearestMin(day[1]))] };
  }
  function camFrame() {
    CAM.raf = window.requestAnimationFrame(camFrame);
    var cv = $("scCanvas"), v = $("scVideo"), dpr = window.devicePixelRatio || 1;
    var W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var c = cv.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    if (!CAM.o || !CAM.path) return;
    /* The camera's long side sees about 65 degrees; the video fills the screen and is cut to it. */
    var vw = v.videoWidth || 3, vh = v.videoHeight || 4, k = Math.max(W / vw, H / vh);
    var f = (Math.max(vw, vh) * k / 2) / Math.tan(32.5 * Math.PI / 180);
    var A = axes(CAM.o);
    if (CAM.A) ["right", "up", "fwd"].forEach(function (n) { for (var i = 0; i < 3; i++) A[n][i] = CAM.A[n][i] + (A[n][i] - CAM.A[n][i]) * 0.3; });
    CAM.A = A;
    function at(d) {
      var z = dot(d, A.fwd);
      if (z < 0.05) return null;
      return [W / 2 + f * dot(d, A.right) / z, H / 2 - f * dot(d, A.up) / z];
    }
    function line(list, style, width, dash) {
      c.strokeStyle = style; c.lineWidth = width; c.setLineDash(dash || []);
      c.beginPath();
      var on = false;
      list.forEach(function (d) { var p = at(d); if (!p) { on = false; return; } if (on) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); on = true; });
      c.stroke();
      c.setLineDash([]);
    }
    function label(p, text, color, size) {
      c.font = "700 " + size + "px " + getComputedStyle(document.body).fontFamily;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.lineWidth = 4; c.strokeStyle = "rgba(0,0,0,.55)"; c.strokeText(text, p[0], p[1]);
      c.fillStyle = color; c.fillText(text, p[0], p[1]);
    }
    /* The horizon, and the four directions on it. */
    var hz = [];
    for (var az = 0; az <= 360; az += 3) hz.push(dirOf(az, 0));
    line(hz, "rgba(255,255,255,.55)", 1.5, [6, 6]);
    [["شمال", 0], ["شرق", 90], ["جنوب", 180], ["غرب", 270]].forEach(function (x) { var p = at(dirOf(x[1], 0)); if (p) label([p[0], p[1] + 18], x[0], x[1] ? "#fff" : "#FF8A80", 20); });
    /* The path, its hours, sunrise and sunset. */
    line(CAM.path.pts, "rgba(244,183,64,.95)", 4);
    CAM.path.hours.forEach(function (x) {
      var p = at(x[0]);
      if (!p) return;
      c.fillStyle = "#F4B740"; c.beginPath(); c.arc(p[0], p[1], 5, 0, 7); c.fill();
      label([p[0], p[1] - 18], x[1], "#fff", 16);
    });
    [CAM.path.rise, CAM.path.set].forEach(function (x) {
      var p = at(x[0]);
      if (!p) return;
      c.fillStyle = "#F4B740"; c.beginPath(); c.arc(p[0], p[1], 7, 0, 7); c.fill();
      label([p[0], p[1] + 40], x[1], "#FFE08A", 17);
    });
    /* The sun now, if it is up. */
    var sp = SC.getPosition(new Date(), S.loc.lat, S.loc.lon);
    if (sp.altitude > -1) {
      var p = at(dirOf(sp.azimuth, sp.altitude));
      if (p) {
        c.fillStyle = "rgba(244,183,64,.35)"; c.beginPath(); c.arc(p[0], p[1], 26, 0, 7); c.fill();
        c.fillStyle = "#F4B740"; c.beginPath(); c.arc(p[0], p[1], 15, 0, 7); c.fill();
      }
    }
  }
  function camMsg(t) { $("scMsg").textContent = t; $("scMsg").hidden = !t; }
  function openCam() {
    var box = $("sunCam");
    box.hidden = false;
    document.body.classList.add("cam-open");
    camMsg("");
    CAM.o = null; CAM.off = null; CAM.A = null;
    CAM.path = sunPath();
    try { window.history.pushState({ k: K.code(), compass: 1, cam: 1 }, "", window.location.href); } catch (e) {}
    /* Both permissions are asked for from this tap. */
    var DO = window.DeviceOrientationEvent, perm;
    if (DO && typeof DO.requestPermission === "function") {
      try { perm = DO.requestPermission(); } catch (e) { perm = Promise.resolve("denied"); }
    } else perm = Promise.resolve("granted");
    var md = navigator.mediaDevices;
    var video = md && md.getUserMedia ? md.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }) : Promise.reject(new Error("none"));
    video.then(function (st) {
      if (box.hidden) { st.getTracks().forEach(function (t) { t.stop(); }); return; }
      CAM.stream = st;
      var v = $("scVideo");
      v.srcObject = st;
      var pl = v.play();
      if (pl && pl.catch) pl.catch(function () {});
    }, function (e) {
      camMsg(e && e.name === "NotAllowedError" ? "الكاميرا مقفولة عن المتصفح" : "ما قدرنا نفتح الكاميرا");
    });
    perm.then(function (r) {
      if (r !== "granted") { camMsg("البوصلة مقفولة عن المتصفح"); return; }
      CAM.ev = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
      window.addEventListener(CAM.ev, camOrient);
    }, function () { camMsg("البوصلة مقفولة عن المتصفح"); });
    if (!CAM.raf) CAM.raf = window.requestAnimationFrame(camFrame);
  }
  function stopCam() {
    if (CAM.ev) window.removeEventListener(CAM.ev, camOrient);
    CAM.ev = null;
    if (CAM.stream) CAM.stream.getTracks().forEach(function (t) { t.stop(); });
    CAM.stream = null;
    $("scVideo").srcObject = null;
    if (CAM.raf) window.cancelAnimationFrame(CAM.raf);
    CAM.raf = 0;
    $("sunCam").hidden = true;
    document.body.classList.remove("cam-open");
  }
  function closeCam() {
    if (window.history.state && window.history.state.cam) window.history.back();
    else stopCam();
  }

  /* ---------- the day's prayers, with their sunan rawatib ---------- */
  /* Umm Habiba's hadith (Muslim 728, at-Tirmidhi 415): four before Dhuhr and two after, two after
     Maghrib, two after Isha, two before Fajr; Ibn Umar's (al-Bukhari 1180) has two before Dhuhr. */
  var RAWATIB = ["ركعتين قبلها", "أربع قبلها أو ركعتين، وركعتين بعدها", "ما لها راتبة", "ركعتين بعدها", "ركعتين بعدها"];
  function paintPrayers() {
    if (document.body.getAttribute("data-view") !== "prayers") return;
    var now = new Date(), t = dayInfo(now), done = t.pr[4].at <= now, day = done ? t.pr1 : t.pr;
    var list = [day[0], day.rise].concat(day.slice(1)), next = null;
    day.forEach(function (p) { if (!next && p.at > now) next = p; });
    $("prWhere").textContent = (S.loc.none ? "الكويت" : S.loc.name || "موقعك") + "، " + (done ? "باجر" : "اليوم");
    var ol = $("prList");
    ol.textContent = "";
    list.forEach(function (p) {
      var li = el("li", ((p === next ? "next" : p.at <= now ? "past" : "") + (p.rise ? " rise" : "")).trim());
      var d = el("div");
      d.appendChild(el("p", "n", p.name));
      if (!p.rise) d.appendChild(el("p", "r", RAWATIB[day.indexOf(p)]));
      li.appendChild(d);
      li.appendChild(el("span", "t", hm(p.at)));
      ol.appendChild(li);
    });
  }
  function openPrayers() {
    K.show("prayers");
    paintPrayers();
    if (!(window.history.state && window.history.state.prayers)) { try { window.history.pushState({ k: K.code(), prayers: 1 }, "", window.location.href); } catch (e) {} }
    window.scrollTo(0, 0);
  }

  /* ---------- the moon: tonight, the nights ahead, the dates ---------- */
  /* One night, from the end of dusk to the start of dawn (the sun 12 degrees down), looked at
     every ten minutes: when is the sky dark, with the moon down or only a thin crescent? */
  function nightDark(day) {
    var loc = S.loc, from = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 16), segs = [], cur = null, night = 0, dark = 0, first = null, last = null;
    for (var k = 0; k <= 16 * 6; k++) {
      var at = new Date(from.getTime() + k * 6e5);
      if (SC.getPosition(at, loc.lat, loc.lon).altitude > -12) { if (night) break; continue; }
      night++; if (!first) first = at; last = at;
      var lit = SC.getMoonPosition(at, loc.lat, loc.lon).altitude > 0 && SC.getMoonIllumination(at).fraction >= 0.15;
      if (!lit) { dark++; if (!cur) { cur = [at, at]; segs.push(cur); } else cur[1] = at; } else cur = null;
    }
    return { segs: segs, night: night, dark: dark, first: first, last: last };
  }
  function darkWord(n) {
    if (!n.night) return "";
    if (n.dark >= n.night - 2) return "ظلمة طول الليل";
    if (n.dark <= 2) return "مضوية طول الليل";
    return n.segs.filter(function (s) { return (s[1] - s[0]) >= 18e5; }).map(function (s) {
      var a = s[0] - n.first < 6e5, b = n.last - s[1] < 6e5;
      return a ? "ظلمة لين " + clockWord(s[1]) : b ? "ظلمة من " + clockWord(s[0]) : "ظلمة من " + clockWord(s[0]) + " لين " + clockWord(s[1]);
    }).join("، و") || "مضوية أغلب الليل";
  }
  function dateWord(d) {
    try { return new Intl.DateTimeFormat("ar-u-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(d).replace("،", ""); } catch (e) { return d.toDateString(); }
  }
  function hijri(d, o) {
    try { return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", o).format(d).replace(/\s*هـ\s*$/, ""); } catch (e) { return ""; }
  }
  /* The next moonrise or moonset after now, said with its day and where on the horizon. */
  function moonEvent(now, which) {
    var loc = S.loc, off = -now.getTimezoneOffset();
    for (var i = 0; i < 3; i++) {
      var day = addDay(noon(now), i), m = SC.getMoonTimes(day, loc.lat, loc.lon, off)[which];
      if (m && m > now) {
        var gap = Math.round((noon(m) - noon(now)) / 864e5), early = m.getHours() < 5;
        var dw = gap === 0 ? "اليوم" : gap === 1 && early ? "الليلة" : gap === 1 ? "باجر" : "بعد باجر";
        return dw + " " + clockWord(m) + "، " + dir8(SC.getMoonPosition(m, loc.lat, loc.lon).azimuth);
      }
    }
    return "";
  }
  /* The next full and new moon, to the hour, and the white days (13, 14 and 15 of the hijri month). */
  function moonDates(now) {
    var full = null, nw = null, prev = SC.getMoonIllumination(now).phase;
    for (var h = 1; h <= 32 * 24 && !(full && nw); h++) {
      var at = new Date(now.getTime() + h * 36e5), p = SC.getMoonIllumination(at).phase;
      if (!full && prev < 0.5 && p >= 0.5) full = at;
      if (!nw && prev > 0.8 && p < 0.2) nw = at;
      prev = p;
    }
    var white = "";
    for (var i = 0; i < 35; i++) {
      var d = addDay(noon(now), i), n = +hijri(d, { day: "numeric" });
      if (n >= 13 && n <= 15) {
        var end = addDay(d, 15 - n);
        var a = dateWord(d), b = dateWord(end), sameMonth = d.getMonth() === end.getMonth();
        white = i === 0 ? "الحين، لين " + b : "من " + (sameMonth ? a.replace(/ [^ ]+$/, "") : a) + " لين " + b;
        break;
      }
    }
    return { full: full, nw: nw, white: white };
  }
  function paintMoonPage() {
    if (document.body.getAttribute("data-view") !== "moon" || !S.loc) return;
    var now = new Date(), t = dayInfo(now), il = SC.getMoonIllumination(now);
    $("moWhere").textContent = S.loc.none ? "الكويت" : S.loc.name || "موقعك";
    $("moIc").innerHTML = moonSVG(il.phase);
    $("moName").textContent = moonName(il.phase);
    $("moSub").textContent = "منوّر " + Math.round(il.fraction * 100) + " بالمية، عمره " + Math.floor(il.phase * 29.53) + " يوم";
    $("moRise").textContent = moonEvent(now, "rise");
    $("moSet").textContent = moonEvent(now, "set");
    /* Tonight; before sunrise, the night we are still in. */
    var start = t.rise && now < t.rise ? -1 : 0;
    var ol = $("moList");
    ol.textContent = "";
    for (var i = start; i < start + 14; i++) {
      var day = addDay(noon(now), i), n = nightDark(day), m = SC.getMoonIllumination(new Date(day.getTime() + 11 * 36e5));
      if (i === start) $("moDark").textContent = darkWord(n);
      var li = el("li", n.night && n.dark >= n.night * 0.8 ? "dark" : n.night && n.dark <= n.night * 0.2 ? "bright" : "");
      var ic = el("span", "ic"); ic.innerHTML = moonSVG(m.phase); li.appendChild(ic);
      li.appendChild(el("span", "n", i === start ? "الليلة" : i === start + 1 ? "باجر" : dateWord(day).replace(/ [^ ]+$/, "")));
      li.appendChild(el("span", "d", darkWord(n)));
      ol.appendChild(li);
    }
    var md = moonDates(now);
    $("moFull").textContent = md.full ? dateWord(md.full) : "";
    $("moNew").textContent = md.nw ? dateWord(md.nw) : "";
    $("moWhite").textContent = md.white;
  }
  function openMoon() {
    K.show("moon");
    paintMoonPage();
    if (!(window.history.state && window.history.state.moon)) { try { window.history.pushState({ k: K.code(), moon: 1 }, "", window.location.href); } catch (e) {} }
    window.scrollTo(0, 0);
  }

  /* ---------- his last kashta, one line under the date ---------- */
  /* Only what nobody has said they will bring (Abdullah, 9 Dec 2026). */
  function gapsWord(n) {
    return n === 0 ? "كل شي له أحد" : n === 1 ? "ناقص غرض" : n === 2 ? "ناقص غرضين" :
      n <= 10 ? "ناقص " + n + " أغراض" : "ناقص " + n + " غرض";
  }
  function paintLast() {
    var btn = $("hmLast"), last = K.me() ? K.current() || K.last() : null;
    /* No kashta yet: no card (making one is under «الأغراض»). */
    btn.hidden = !last;
    if (!last) return;
    $("hmLastN").textContent = last.name || "…";
    var m = $("hmLastM");
    m.textContent = typeof last.gaps === "number" ? gapsWord(last.gaps) : "";
    m.className = last.gaps ? "m" : "m ok";
    btn.setAttribute("aria-label", "آخر كشتة فتحتها: " + (last.name || "") + (m.textContent ? "، " + m.textContent : ""));
    /* Not open now: ask the sheet how it stands, at most once a minute. */
    if (!K.current() && (S.peeking !== last.code || Date.now() - S.peekAt > 60e3)) {
      S.peeking = last.code;
      S.peekAt = Date.now();
      K.peek(last.code).then(function () { if (S.shown) paintLast(); }, function () {});
    }
  }
  /* It opens the kashta on «الناقص», when something is missing. */
  $("hmLast").addEventListener("click", function () {
    var last = K.me() ? K.current() || K.last() : null;
    if (last) K.open(last.code, !!last.gaps);
  });

  /* ---------- the page ---------- */
  var ICONS = window.Sky.ICONS;

  function tick() {
    if (document.hidden) return;
    if (document.body.getAttribute("data-view") === "compass") { drawCompass(); return; }
    if (document.body.getAttribute("data-view") === "prayers") { paintPrayers(); return; }
    if (document.body.getAttribute("data-view") === "moon") { var mn = new Date().getMinutes(); if (mn % 10 === 0 && S.moonMin !== mn) { S.moonMin = mn; paintMoonPage(); } return; }
    if (!S.shown) return;
    var now = new Date();
    if (now.getMinutes() === S.minute) return;
    var hourChanged = S.minute === -1 || now.getMinutes() < S.minute;
    S.minute = now.getMinutes();
    paintPlace();
    paintSky();
    drawCompass();
    if (S.wx && (hourChanged || Date.now() - S.wx.at > WX_MS)) { paintWeather(); if (Date.now() - S.wx.at > WX_MS || !S.wx.full) getWeather(true); }
  }
  /* Called by the page when the main page is shown or hidden. The location is asked for only
     here, so a friend opening a kashta's link is not asked for it. */
  function shown(on) {
    S.shown = on;
    mcShown(on && !document.hidden);
    if (!on) return;
    S.minute = -1;
    tick();
    paintWeather();
    paintLast();
    var asking = due() && !S.locating;
    if (asking) locate(false);
    /* With no location yet, the forecast waits for the phone's answer (or eight seconds). */
    if (asking && S.loc.none && !S.wx) setTimeout(function () { if (!S.wx && S.shown) getWeather(true); }, 8000);
    else if (!S.wx || !S.wx.full || Date.now() - S.wx.at > WX_MS) getWeather(true);
  }

  /* Track me keeps its page on the phone (track/sw.js), and an old copy could linger there. The
     main page, which is never kept, asks for the newest worker each time it opens: once it is in,
     it clears the old copies itself and Track me opens new. (Nothing is cleared without net.) */
  function freshTrack() {
    try {
      if (navigator.serviceWorker && navigator.onLine !== false) navigator.serviceWorker.getRegistrations().then(function (rs) {
        rs.forEach(function (r) { if (/\/track\/$/.test(r.scope)) r.update().catch(function () {}); });
      });
    } catch (e) {}
  }
  function start() {
    freshTrack();
    S.real = savedLoc() || JSON.parse(JSON.stringify(CITY));
    var pk = null;
    try { pk = JSON.parse(lsGet(PICK_KEY) || "null"); } catch (e) {}
    S.loc = pk && isFinite(pk.lat) && isFinite(pk.lon) ? pk : S.real;
    var w = savedWx();
    if (w && w.lat === S.loc.lat && w.lon === S.loc.lon && Date.now() - w.at < 6 * 3600e3) S.wx = { lat: w.lat, lon: w.lon, at: w.at, hours: w.hours };
    paintPlace();
    $("hmPlaceOld").addEventListener("click", function () { locate(true); });
    /* The time it was updated is also the button that updates: where he is (unless he picked a
       place) and the weather. */
    $("hmRefresh").addEventListener("click", function () {
      var b = this;
      b.setAttribute("aria-busy", "true");
      setTimeout(function () { b.removeAttribute("aria-busy"); }, 1500);
      if (!S.loc.picked) locate(true);
      getWeather(true);
    });
    $("hmPlaceSel").addEventListener("focus", buildPick);
    $("hmPlaceSel").addEventListener("change", function () { choose(this.value); });
    $("hmRain").addEventListener("click", function () { if (S.wxErr && !S.wx) getWeather(true); });
    ["hmNow", "hmNight"].forEach(function (id) {
      $(id).addEventListener("click", function () {
        K.weather({ lat: S.loc.lat, lon: S.loc.lon, name: S.loc.none ? "" : S.loc.name, data: S.wx && S.wx.full ? S.wx.full : null, old: S.wx && S.wxErr ? S.wx.at : 0 }, $(id).getAttribute("data-q"));
      });
    });
    $("hmAdhkar").addEventListener("click", openAdhkar);
    $("hmPrayerT").addEventListener("click", openPrayers);
    $("cmpMoonMore").addEventListener("click", openMoon);
    window.addEventListener("popstate", function (e) {
      if (document.body.getAttribute("data-view") !== "moon" || (e.state && e.state.moon)) return;
      /* The moon page opens from the moon's compass: Back goes there again. */
      if (e.state && e.state.compass) openCompass({ currentTarget: { id: "hmMoonT" } }); else K.show("main");
    });
    window.addEventListener("popstate", function (e) {
      if (document.body.getAttribute("data-view") === "prayers" && !(e.state && e.state.prayers)) K.show("main");
    });
    $("hmRainN").addEventListener("click", openRainSheet);
    rainSheetWire();
    Array.prototype.forEach.call(document.querySelectorAll(".cmp-open"), function (b) { b.addEventListener("click", openCompass); });
    $("cmpStart").addEventListener("click", startCompass);
    $("cmpPill").addEventListener("click", function () { mcAsk(false); });
    document.addEventListener("visibilitychange", function () { mcShown(S.shown && !document.hidden); });
    $("cmpCam").addEventListener("click", openCam);
    $("scClose").addEventListener("click", closeCam);
    window.addEventListener("popstate", function (e) { if (!$("sunCam").hidden && !(e.state && e.state.cam)) stopCam(); });
    window.addEventListener("popstate", function (e) {
      if (document.body.getAttribute("data-view") === "compass" && !(e.state && e.state.compass)) K.show("main");
    });
    /* Off the compass page the phone stops reporting its heading. */
    new MutationObserver(function () {
      if (document.body.getAttribute("data-view") !== "compass") { stopCompass(); if (!$("sunCam").hidden) stopCam(); }
    }).observe(document.body, { attributes: true, attributeFilter: ["data-view"] });
    $("adhkarSeg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) showAdhkar(b.getAttribute("data-k")); });
    setInterval(tick, 15000);
    document.addEventListener("visibilitychange", function () {
      /* Leaving the app closes the camera, so it is never left on in the background. */
      if (document.hidden && !$("sunCam").hidden) {
        if (window.history.state && window.history.state.cam) window.history.back(); else stopCam();
      }
      if (document.hidden || !S.shown) return;
      S.minute = -1;
      tick();
      if (due()) locate(false);
      if (S.wx && Date.now() - S.wx.at > WX_MS) getWeather(true);
    });
    window.HomeApp = { shown: shown, kashtaChanged: function () { if (S.shown) paintLast(); },
      /* After a refresh: the inner page he was on, as it was (which adhkar, which compass). */
      reopen: function (v) {
        var sub = "";
        try { sub = sessionStorage.getItem("kashta-sub") || ""; } catch (e) {}
        if (v === "adhkar") { if (/^(sabah|masa|nawm|dua)$/.test(sub)) adhkarKey = sub; openAdhkar(); }
        else if (v === "compass") openCompass({ currentTarget: { id: sub === "wind" ? "hmWindT" : sub === "sun" ? "hmSunT" : sub === "moon" ? "hmMoonT" : "" } });
        else if (v === "prayers") openPrayers();
        else if (v === "moon") openMoon();
      } };
    shown(document.body.getAttribute("data-view") === "main");
  }
  start();
})();
