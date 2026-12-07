/* The main page: what he needs today, wherever he is. The weather now and tonight (the weather
   page's own forecast and rules), the next prayer, the qibla, the wind, the sun, the moon, and his
   last kashta. All of it is worked out on the phone from his location: the prayer times with
   adhan.js (each country's own method), the sun and the moon with suncalc.js.

   His location is asked for on the first visit, then kept on the phone and asked for again only
   after three hours, or when he taps the place name. Without it the page shows Kuwait City. */
(function () {
  "use strict";
  var WX = window.WX, D = window.WXData, AD = window.adhan, SC = window.SunCalc, K = window.Kashta;
  if (!WX || !D || !AD || !SC || !K) return;
  function $(id) { return document.getElementById(id); }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }

  /* The adhkar tile (Abdullah reviewed the list on 8 Dec 2026). */
  var ADHKAR = true;

  var LOC_KEY = "kashta-loc", WX_KEY = "kashta-wx";
  var LOC_MS = 3 * 3600e3;        /* ask the phone where it is again after three hours */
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
  function clockWord(d) { d = nearestMin(d); return WX.hourLabel(d.getHours()).replace(/^\d+/, hm(d)); }
  function hoursWord(n) { return n === 1 ? "ساعة" : n === 2 ? "ساعتين" : n <= 10 ? n + " ساعات" : n + " ساعة"; }
  function minsWord(n) { return n === 1 ? "دقيقة" : n === 2 ? "دقيقتين" : n <= 10 ? n + " دقايق" : n + " دقيقة"; }
  function inWords(ms) {
    var m = Math.ceil(ms / 6e4);
    if (m <= 0) return "الحين";
    var h = Math.floor(m / 60), r = m % 60;
    return "بعد " + (h ? hoursWord(h) + (r ? " و" + minsWord(r) : "") : minsWord(r));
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
  function saveLoc() { lsSet(LOC_KEY, JSON.stringify(S.loc)); }
  function setLoc(loc) {
    var moved = !S.loc || S.loc.lat !== loc.lat || S.loc.lon !== loc.lon;
    S.loc = loc;
    saveLoc();
    paintPlace();
    paintSky();
    if (moved) { S.wx = null; getWeather(true); }
  }
  /* On the first visit, after three hours, or (when he said no) after three days. */
  function due() {
    var l = S.loc;
    return Date.now() - (l.at || 0) > (l.none ? NO_LOC_MS : LOC_MS);
  }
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
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 30 * 60e3 });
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
    $("hmPlaceNote").textContent = S.locating && loc.none ? "" : loc.none ? "، اضغط وحدد موقعك" : loc.name ? "، موقعك" : "";
    b.setAttribute("aria-label", loc.none ? "حدد موقعك" : "حدّث موقعك");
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
      wxBusy = false;
      S.wxErr = true;
      paintWeather();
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
  /* What the sky is doing this hour, in a word, and its picture. */
  function sky(h, day) {
    var T = WX.T;
    if (h.code !== null && h.code >= 95) return ["thunder", h.rain >= 0.1 ? "رعد ومطر" : "رعد"];
    if (h.rain !== null && h.rain >= 0.1) return ["rain", h.rain >= 4 ? "مطر غزير" : h.rain >= 1 ? "مطر" : "مطر خفيف"];
    if (h.dust !== null && h.dust >= T.dustRed) return ["dust", "غبار كثيف"];
    if (h.dust !== null && h.dust >= T.dustYellow) return ["dust", "غبار"];
    if (h.code === 45 || (h.vis !== null && h.vis < T.visYellow)) return ["fog", "ضباب"];
    if ((h.wind !== null && h.wind >= T.windRed) || (h.gust !== null && h.gust >= T.gustRed)) return ["wind", "هوا قوي"];
    var c = h.cloud === null ? 0 : h.cloud;
    var word = WX.skyWord(c);
    return [c < 20 ? (day ? "sun" : "moon") : c < 50 ? (day ? "partsun" : "partmoon") : c < 80 ? "cloud" : "clouds", word];
  }
  function paintWeather() {
    var w = S.wx, now = new Date();
    var upd = $("hmUpdated");
    if (!w) {
      upd.textContent = S.wxErr ? "" : "ندوّر…";
      $("hmTemp").textContent = "–";
      $("hmDesc").textContent = "";
      $("hmHL").textContent = "";
      $("hmIcon").innerHTML = "";
      $("hmRainT").textContent = S.wxErr ? "ما قدرنا نجيب حالة الجو. اضغط هني وجرب مرة ثانية." : "";
      $("hmRain").classList.toggle("retry", S.wxErr);
      rateRow($("hmNow"), null);
      rateRow($("hmNight"), null);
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
    upd.textContent = "تحدّث " + hm(new Date(w.at));
    var h = hours[i], next = hours[i + 1] || h, f = kn.getUTCMinutes() / 60;
    var temp = h.temp === null ? null : next.temp === null ? h.temp : h.temp + (next.temp - h.temp) * f;
    $("hmTemp").textContent = temp === null ? "–" : String(Math.round(temp));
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
    var hl = "";
    if (hr >= 4 && hr < 15) {
      var hi = stat(part(i, at(0, 17)), "temp", Math.max), lo = stat(part(at(0, 18), at(1, 7)), "temp", Math.min);
      hl = (hi !== null ? "أعلى " + hi : "") + (lo !== null ? (hi !== null ? "، والليلة تنزل لين " : "الليلة تنزل لين ") + lo : "");
    } else {
      var off = hr >= 15 ? 1 : 0;
      var lo2 = stat(part(hr >= 18 || hr < 4 ? i : at(0, 18), at(off, 7)), "temp", Math.min), hi2 = stat(part(at(off, 9), at(off, 17)), "temp", Math.max);
      hl = (lo2 !== null ? "الليلة تنزل لين " + lo2 : "") + (hi2 !== null ? (lo2 !== null ? "، و" : "") + (off ? "باجر يوصل " : "النهار يوصل ") + hi2 : "");
    }
    $("hmHL").textContent = hl;
    /* Rain in the next two hours. */
    var soon = hours.slice(i, i + 3), chance = stat(soon, "chance", Math.max) || 0;
    var wet = soon.slice(1).some(function (x) { return x.rain !== null && x.rain >= 0.1; });
    $("hmRainT").textContent = h.rain !== null && h.rain >= 0.1 ? "تمطر الحين" :
      chance < 10 && !wet ? "ما فيه مطر خلال الساعتين الياية" : "احتمال المطر خلال الساعتين الياية " + Math.max(chance, 10) + " بالمية";
    /* «الكشتة الحين»: this hour and the two after it. «الليلة»: from 4 العصر (or now) to 8 الصبح. */
    rateRow($("hmNow"), judge(hours.slice(i, i + 3)));
    var a = hr < 6 ? i : at(0, Math.max(16, hr)), b = hr < 6 ? at(0, 8) : at(1, 8);
    rateRow($("hmNight"), judge(part(a, b)), true);
    paintWind(h);
  }
  function rateRow(btn, o, why) {
    var v = btn.querySelector(".v"), small = btn.querySelector("small");
    if (!o) {
      btn.removeAttribute("data-l");
      v.textContent = S.wxErr && !S.wx ? "" : "…";
      if (small) small.textContent = "";
      return;
    }
    btn.setAttribute("data-l", String(o.level));
    v.textContent = WX.LABELS[o.level] + " ";
    v.appendChild(el("b", null, String(o.score)));
    if (small) small.textContent = why ? o.reasons[0] || "" : "";
  }
  function paintWind(h) {
    if (!h || h.wind === null) {
      $("hmWindV").textContent = "…";
      $("hmWindS").textContent = "";
      return;
    }
    var w = Math.round(h.wind), v = $("hmWindV");
    v.textContent = "";
    if (w < 2 || h.dir === null) v.textContent = "ساكن";
    else {
      v.appendChild(document.createTextNode(WX.dirName(h.dir) + " "));
      v.appendChild(el("span", "nw", w + " كيلو"));
    }
    $("hmWindS").textContent = h.gust !== null ? "الهبات لين " + Math.round(h.gust) : "";
    $("hmWindIc").style.transform = h.dir === null ? "" : "rotate(" + Math.round(h.dir + 180) + "deg)";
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
    return [["الفجر", t.fajr, false], ["الظهر", t.dhuhr, false], ["العصر", t.asr, true], ["المغرب", t.maghrib, true], ["العشاء", t.isha, false]]
      .map(function (x) { var ms = x[1].getTime(); return { name: x[0], at: new Date((x[2] ? Math.ceil(ms / 6e4) : Math.round(ms / 6e4)) * 6e4) }; });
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
    /* The next prayer; after العشاء, tomorrow's الفجر. */
    var next = null;
    t.pr.forEach(function (p) { if (!next && p.at > now) next = p; });
    if (!next) next = t.pr1[0];
    var v = $("hmPrayerV");
    v.textContent = next.name + " ";
    v.appendChild(el("span", "nw", hm(next.at)));
    $("hmPrayerS").textContent = inWords(next.at - now);
    /* The qibla, from north. */
    var q = AD.Qibla(new AD.Coordinates(S.loc.lat, S.loc.lon));
    $("hmQiblaV").textContent = Math.round(q) + "°";
    $("hmQiblaS").textContent = dir8(q);
    /* The sun: its next rise or set, then the one after. */
    var sv, ss;
    if (t.rise && now < t.rise) { sv = "تشرق " + hm(nearestMin(t.rise)); ss = t.set ? "تغرب " + hm(nearestMin(t.set)) : ""; }
    else if (t.set && now < t.set) { sv = "تغرب " + hm(nearestMin(t.set)); ss = t.rise1 ? "تشرق باجر " + hm(nearestMin(t.rise1)) : ""; }
    else { sv = t.rise1 ? "تشرق " + hm(nearestMin(t.rise1)) : "–"; ss = t.set1 ? "تغرب باجر " + hm(nearestMin(t.set1)) : ""; }
    $("hmSunV").textContent = sv;
    $("hmSunS").textContent = ss;
    paintMoon(now, t);
    paintAdhkar(now, t);
  }
  /* The moon: its phase, and what it does tonight, which matters out in the desert. */
  function moonName(p) {
    return p < 0.03 || p > 0.97 ? "محاق" : p < 0.22 ? "هلال" : p < 0.28 ? "تربيع أول" : p < 0.47 ? "أحدب متزايد" :
      p < 0.53 ? "بدر" : p < 0.72 ? "أحدب متناقص" : p < 0.78 ? "تربيع ثاني" : "هلال";
  }
  function paintMoon(now, t) {
    var il = SC.getMoonIllumination(now), loc = S.loc;
    $("hmMoonV").textContent = moonName(il.phase);
    $("hmMoonIc").innerHTML = moonSVG(il.phase);
    /* The night ahead: from sunset (or now, if it is already dark) to the next sunrise. */
    var a, b;
    if (t.rise && now < t.rise) { a = now; b = t.rise; }
    else if (t.set && now < t.set) { a = t.set; b = t.rise1; }
    else { a = now; b = t.rise1; }
    var s;
    if (!a || !b) s = "";
    else if (il.fraction < 0.2) s = "الليلة ظلمة، زينة للنجوم";
    else {
      var ev = [];
      t.moon.forEach(function (m) {
        if (m.rise) ev.push([m.rise, "يطلع "]);
        if (m.set) ev.push([m.set, "يغيب "]);
      });
      ev = ev.filter(function (e) { return e[0] >= a && e[0] <= b; }).sort(function (x, y) { return x[0] - y[0]; });
      var up = SC.getMoonPosition(a, loc.lat, loc.lon).altitude > 0;
      s = ev.length ? ev[0][1] + clockWord(ev[0][0]) :
        up ? (il.fraction >= 0.85 ? "الليلة مضوية، طالع طول الليل" : "طالع طول الليل") : "ما يطلع الليلة، زينة للنجوم";
    }
    $("hmMoonS").textContent = s;
  }
  /* The lit part: the limb on one side, the terminator an ellipse. Waxing is lit on the right. */
  function moonSVG(phase) {
    var r = 12, f = (1 - Math.cos(2 * Math.PI * phase)) / 2, waxing = phase < 0.5;
    var k = Math.abs(1 - 2 * f) * r;
    var lit = f < 0.01 ? "" : f > 0.99 ? '<circle cx="16" cy="16" r="12" fill="#EFCB6A"/>' :
      '<path fill="#EFCB6A" d="M16 4A12 12 0 0 ' + (waxing ? 1 : 0) + " 16 28A" + k.toFixed(2) + " 12 0 0 " + ((f > 0.5) === waxing ? 1 : 0) + ' 16 4Z"/>';
    return '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><circle cx="16" cy="16" r="12" class="moon-dark"/>' + lit + "</svg>";
  }

  /* ---------- the adhkar ---------- */
  var adhkarKey = "sabah";
  function paintAdhkar(now, t) {
    var tile = $("hmAdhkar");
    tile.hidden = !ADHKAR || !window.Adhkar;
    if (tile.hidden) return;
    adhkarKey = window.Adhkar.pick(now, t.pr[0].at, t.pr[1].at);
    $("hmAdhkarV").textContent = window.Adhkar.NAMES[adhkarKey];
    window.Adhkar.load().then(function (d) {
      var n = d[adhkarKey].length;
      $("hmAdhkarS").textContent = n + (n > 10 ? " ذكر" : " أذكار");
    }, function () {});
  }
  function showAdhkar(key) {
    adhkarKey = key;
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
    try { window.history.pushState({ k: K.code(), adhkar: 1 }, "", window.location.href); } catch (e) {}
    window.scrollTo(0, 0);
  }
  function closeAdhkar() {
    if (window.history.state && window.history.state.adhkar) window.history.back();
    else K.show("main");
  }
  window.addEventListener("popstate", function (e) {
    if (document.body.getAttribute("data-view") === "adhkar" && !(e.state && e.state.adhkar)) K.show("main");
  });
  /* Leaving by the bar takes the adhkar's own step out of Back. */
  document.querySelector(".tabbar").addEventListener("click", function () {
    if (document.body.getAttribute("data-view") === "adhkar" && window.history.state && window.history.state.adhkar) window.history.back();
  }, true);

  /* ---------- his last kashta, or making the first one ---------- */
  function gapsWord(n) {
    return n === 0 ? "كل الأغراض لها أحد" : n === 1 ? "ناقص غرض واحد محد قال عليه" : n === 2 ? "ناقص غرضين محد قال عليهم" :
      n <= 10 ? "ناقص " + n + " أغراض محد قال عليها" : "ناقص " + n + " غرض محد قال عليه";
  }
  function paintLast() {
    var btn = $("hmLast"), last = K.me() ? K.current() || K.last() : null;
    btn.classList.toggle("new", !last);
    if (!last) {
      $("hmLastK").hidden = true;
      $("hmLastN").textContent = "أنشئ كشتة";
      $("hmLastM").textContent = "قائمة أغراض لك ولربعك، وكل واحد يقول شنو راح اييب.";
      $("hmLastM").className = "m";
      return;
    }
    $("hmLastK").hidden = false;
    $("hmLastN").textContent = last.name || "…";
    var m = $("hmLastM");
    m.textContent = typeof last.gaps === "number" ? gapsWord(last.gaps) : "";
    m.className = last.gaps ? "m" : "m ok";
    /* Not open now: ask the sheet how it stands, at most once a minute. */
    if (!K.current() && (S.peeking !== last.code || Date.now() - S.peekAt > 60e3)) {
      S.peeking = last.code;
      S.peekAt = Date.now();
      K.peek(last.code).then(function () { if (S.shown) paintLast(); }, function () {});
    }
  }
  $("hmLast").addEventListener("click", function () {
    var last = K.me() ? K.current() || K.last() : null;
    if (last) K.open(last.code); else K.create();
  });

  /* ---------- the page ---------- */
  var ICONS = (function () {
    var sun = '<circle cx="32" cy="32" r="11" fill="#F4B740"/><g fill="none" stroke="#F4B740" stroke-width="3.5" stroke-linecap="round"><path d="M32 8v6M32 50v6M8 32h6M50 32h6M15 15l4.2 4.2M44.8 44.8 49 49M15 49l4.2-4.2M44.8 19.2 49 15"/></g>';
    var moon = '<path d="M41 44a17 17 0 0 1-17-25 17 17 0 1 0 25 17 17 17 0 0 1-8 8z" fill="#EFCB6A"/><g fill="#EFCB6A"><circle cx="46" cy="14" r="1.8"/><circle cx="53" cy="24" r="1.3"/><circle cx="16" cy="12" r="1.3"/></g>';
    var cloud = function (x, y, s, fill) {
      return '<path transform="translate(' + x + " " + y + ") scale(" + s + ')" d="M14 34a10 10 0 0 1 1-20 13 13 0 0 1 25 3 8.5 8.5 0 0 1 1 17z" fill="' + fill + '"/>';
    };
    var light = "var(--cloud-a)", dark = "var(--cloud-b)";
    var drops = '<g fill="none" stroke="#4A90D9" stroke-width="3" stroke-linecap="round"><path d="M22 50l-3 7M32 50l-3 7M42 50l-3 7"/></g>';
    var bolt = '<path d="M33 44l-7 11h6l-3 8 10-13h-6l3-6z" fill="#F4B740"/>';
    var lines = function (c) { return '<g fill="none" stroke="' + c + '" stroke-width="3.5" stroke-linecap="round"><path d="M10 26h30a6 6 0 1 0-6-6"/><path d="M8 36h40a6 6 0 1 1-6 6"/><path d="M14 46h16"/></g>'; };
    function svg(inner) { return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' + inner + "</svg>"; }
    return {
      sun: svg(sun),
      moon: svg(moon),
      partsun: svg('<g transform="translate(8 -6) scale(.8)">' + sun + "</g>" + cloud(4, 14, 1.15, light)),
      partmoon: svg('<g transform="translate(10 -4) scale(.75)">' + moon + "</g>" + cloud(4, 14, 1.15, light)),
      cloud: svg(cloud(2, 8, 1.3, light)),
      clouds: svg(cloud(14, 0, 1, dark) + cloud(0, 12, 1.25, light)),
      rain: svg(cloud(2, 0, 1.3, light) + drops),
      thunder: svg(cloud(2, 0, 1.3, dark) + bolt),
      wind: svg(lines("var(--accent)")),
      dust: svg('<circle cx="40" cy="22" r="9" fill="#E9C46A" opacity=".75"/>' + lines("#C8A165")),
      fog: svg('<g fill="none" stroke="var(--muted)" stroke-width="3.5" stroke-linecap="round"><path d="M12 24h40M8 34h48M14 44h36"/></g>')
    };
  })();

  function tick() {
    if (!S.shown || document.hidden) return;
    var now = new Date();
    if (now.getMinutes() === S.minute) return;
    var hourChanged = S.minute === -1 || now.getMinutes() < S.minute;
    S.minute = now.getMinutes();
    paintSky();
    if (S.wx && (hourChanged || Date.now() - S.wx.at > WX_MS)) { paintWeather(); if (Date.now() - S.wx.at > WX_MS || !S.wx.full) getWeather(true); }
  }
  /* Called by the page when the main page is shown or hidden. The location is asked for only
     here, so a friend opening a kashta's link is not asked for it. */
  function shown(on) {
    S.shown = on;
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

  function start() {
    S.loc = savedLoc() || JSON.parse(JSON.stringify(CITY));
    var w = savedWx();
    if (w && w.lat === S.loc.lat && w.lon === S.loc.lon && Date.now() - w.at < 6 * 3600e3) S.wx = { lat: w.lat, lon: w.lon, at: w.at, hours: w.hours };
    paintPlace();
    $("hmPlace").addEventListener("click", function () { locate(true); });
    $("hmRain").addEventListener("click", function () { if (S.wxErr && !S.wx) getWeather(true); });
    ["hmNow", "hmNight"].forEach(function (id) {
      $(id).addEventListener("click", function () {
        K.weather({ lat: S.loc.lat, lon: S.loc.lon, name: S.loc.none ? "" : S.loc.name, data: S.wx && S.wx.full ? S.wx.full : null }, $(id).getAttribute("data-q"));
      });
    });
    $("hmAdhkar").addEventListener("click", openAdhkar);
    $("adhkarBack").addEventListener("click", closeAdhkar);
    $("adhkarSeg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) showAdhkar(b.getAttribute("data-k")); });
    setInterval(tick, 15000);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden || !S.shown) return;
      S.minute = -1;
      tick();
      if (due()) locate(false);
      if (S.wx && Date.now() - S.wx.at > WX_MS) getWeather(true);
    });
    window.HomeApp = { shown: shown, kashtaChanged: function () { if (S.shown) paintLast(); } };
    shown(document.body.getAttribute("data-view") === "main");
  }
  start();
})();
