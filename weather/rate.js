/* How the weather page rates a stretch of hours for a kashta. Pure functions with no page
   code, so the same rules run in the page and in the tests.

   Colours, agreed with Abdullah from his notes on real nights:
   - Red hour: wind 20 km/h or more, gusts 35 or more, or thick dust.
     (The night of 7 Nov in السالمي, wind 18 to 21 with gusts 26 to 36, was «غير محتمل».)
     Wind from 20 to under 22 with gusts under 32 is yellow, not red: the forecast is that close
     to the line. (النويصيب, 10 Dec 2026, 10 pm: forecast 21 with gusts 30, the airport measured
     17, and Abdullah felt it but it did not bother him. السالمي at 9 pm on 7 Nov, wind 20 with
     gusts 33, stays red.)
   - Yellow hour: wind above 15, gusts above 25, dust, stifling humidity, fog, heat above 38;
     and, for safety, thunder (lightning) and torrential rain (floods in the شعبان).
   - Green hour otherwise. Rain, clouds and cold never make an hour worse: he likes them.
   - A night is red with two red hours or more; yellow with one red hour, any thunder or
     torrential rain, or a third of its time yellow (evening hours count double); green
     otherwise.
   Dust is the CAMS forecast of dust near the ground: about 950 µg/m³ came with 3.4 km of
   visibility at Kuwait airport in rain, so 400 is where dust shows and 1000 is a dusty day.

   Five words, from the score: ممتاز جداً from 9, ممتاز from 7.5, نص ونص from 5.5, غير مناسب from
   3.5, غير مناسب أبداً below. The colour rules above decide the range a stretch can land in: green
   gives ممتاز جداً or ممتاز, yellow gives نص ونص, red gives غير مناسب or غير مناسب أبداً.

   The score out of 10 stays inside its colour. Each hour starts at 10 and loses a little at a
   time for wind, gusts, dust, humidity and heat, and gains a little for cold, clouds and rain;
   calm wind loses nothing. The hours people sit outside, 3 pm to midnight, count double. The
   average is then spread across the colour's range (not cut at its edge), so two places only
   get the same score when their hours really are the same.

   Days are named the way people say them: the small hours belong to the night before, so
   Friday 1:00 is "الخميس 1 بالليل", and the night from Thursday evening is "الخميس بالليل". */
(function (root) {
  "use strict";

  var T = {
    windYellow: 15, windRed: 20,         // km/h, sustained: yellow above 15, red from 20
    windEdge: 22, gustEdge: 32,          // km/h: wind under 22 with gusts under 32 is still yellow
    gustYellow: 25, gustRed: 35,         // km/h: yellow above 25, red from 35
    dustLight: 150, dustYellow: 400, dustRed: 1000,   // µg/m³ near the ground
    dewYellow: 24,                       // °C dew point: stifling from here
    visYellow: 1000,                     // m
    heatYellow: 38,                      // °C
    torrent: 8,                          // mm in one hour: flash-flood rain
    coldNote: 12,                        // °C: from this down, remind them of a لحاف
    severeFeel: 5                        // °C المحسوسة: from this down, «برد شديد»
  };
  var GREEN = 0, YELLOW = 1, RED = 2;
  var LABELS = ["ممتاز جداً", "ممتاز", "نص ونص", "غير مناسب", "غير مناسب أبداً"];
  var BANDS = [[7.5, 10], [5.5, 7.4], [1, 5.4]];
  /* The usual range of the hour average for each colour, spread over that colour's band. */
  var SPANS = [[7, 11], [3, 10.5], [-3, 9.5]];
  var DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  var DIRS = ["شمالي", "شمالي شرقي", "شرقي", "جنوبي شرقي", "جنوبي", "جنوبي غربي", "غربي", "شمالي غربي"];

  function num(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function round(v) { return Math.round(v); }
  function gradeOf(score) { return score >= 9 ? 0 : score >= 7.5 ? 1 : score >= 5.5 ? 2 : score >= 3.5 ? 3 : 4; }
  /* An hour's own word: its colour, split by how good or bad it is. */
  function hourLevel(cls, raw) { return cls === GREEN ? (raw >= 9.5 ? 0 : 1) : cls === YELLOW ? 2 : (raw >= 2 ? 3 : 4); }
  /* The score as shown, to the nearest half (Abdullah, 9 Dec 2026): 8.9 is 9 and so ممتاز جداً.
     It stays inside its colour: a yellow night tops out at 7, a red one at 5. The word comes from
     this number. */
  function half(cls, s) {
    var b = BANDS[cls], r = Math.round(s * 2) / 2;
    return Math.min(Math.floor(b[1] * 2) / 2, Math.max(Math.ceil(b[0] * 2) / 2, r));
  }
  function inBand(level, q) {
    var b = BANDS[level], r = SPANS[level];
    var f = Math.min(1, Math.max(0, (q - r[0]) / (r[1] - r[0])));
    return Math.round((b[0] + (b[1] - b[0]) * f) * 10) / 10;
  }
  /* The hours people sit outside count double. */
  function weightOf(iso) { return +String(iso).slice(11, 13) >= 15 ? 2 : 1; }

  /* One hour: {time, wind, gust, code, rain, chance, dust, dew, vis, temp, cloud}
     → {cls (colour 0 to 2), level (word 0 to 4), score, flags, w}. */
  function rateHour(h) {
    var w = num(h.wind), g = num(h.gust), code = num(h.code), rain = num(h.rain), dust = num(h.dust);
    var dew = num(h.dew), vis = num(h.vis), temp = num(h.temp), cloud = num(h.cloud);
    var thunder = code !== null && code >= 95, fogCode = code === 45 || code === 48;
    var fog = fogCode || (vis !== null && vis < T.visYellow);
    var flags = [];
    function flag(k, level) { flags.push({ k: k, level: level }); }

    var edge = w !== null && w < T.windEdge && g !== null && g < T.gustEdge;
    if (w !== null && w >= T.windRed && !edge) flag("wind", RED);
    else if (w !== null && w > T.windYellow) flag("wind", YELLOW);
    if (g !== null && g >= T.gustRed) flag("gust", RED);
    else if (g !== null && g > T.gustYellow) flag("gust", YELLOW);
    if (dust !== null && dust >= T.dustRed) flag("dustHeavy", RED);
    else if (dust !== null && dust >= T.dustYellow) flag("dust", YELLOW);
    if (thunder) flag("thunder", YELLOW);
    if (rain !== null && rain >= T.torrent) flag("torrent", YELLOW);
    if (dew !== null && dew >= T.dewYellow) flag("humid", YELLOW);
    if (fog) flag(fogCode ? "fog" : "vis", YELLOW);
    if (temp !== null && temp > T.heatYellow) flag("heat", YELLOW);
    var cls = GREEN;
    flags.forEach(function (f) { if (f.level > cls) cls = f.level; });

    /* Points lost, a little at a time, steeper past each colour line. */
    var pw = w === null || w <= 5 ? 0 : w <= 15 ? 0.2 * (w - 5) : w < 20 ? 2.5 + 0.5 * (w - 15) : 5.5 + 0.25 * (w - 20);
    var pg = g === null || g <= 12 ? 0 : g <= 25 ? 0.08 * (g - 12) : g < 35 ? 2.5 + 0.25 * (g - 25) : 5.5 + 0.15 * (g - 35);
    var pd = dust === null || dust < T.dustLight ? 0 : dust < T.dustYellow ? 0.004 * (dust - T.dustLight) :
      dust < T.dustRed ? 2.5 + 0.004 * (dust - T.dustYellow) : 5.5 + 0.002 * (dust - T.dustRed);
    var ph = dew === null || dew < 20 ? 0 : dew < T.dewYellow ? 0.25 * (dew - 20) : 2.5 + 0.5 * (dew - T.dewYellow);
    var pt = temp === null || temp <= 28 ? 0 : temp <= T.heatYellow ? 0.15 * (temp - 28) : 2.5 + 0.5 * (temp - T.heatYellow);
    var pc = (thunder ? 2.5 : 0) + (rain !== null && rain >= T.torrent ? 2.5 : 0) + (fog ? 2.5 : 0);
    /* Points gained: cold, rain, clouds. */
    var plus = 0;
    if (temp !== null && temp < 22) plus += Math.min(0.8, 0.08 * (22 - temp));
    if (rain !== null && rain >= 0.1 && rain < T.torrent) plus += 0.6;
    else if (cloud !== null && cloud >= 40) plus += cloud >= 70 ? 0.5 : 0.3;
    var raw = 10 - (Math.max(pw, pg) + 0.25 * Math.min(pw, pg)) - pd - ph - pt - pc + plus;
    return { cls: cls, level: hourLevel(cls, raw), score: raw, flags: flags, w: weightOf(h.time) };
  }

  /* A night or any short stretch: the agreed rule, and a score out of 10 inside its colour. */
  function overall(rated) {
    var n = rated.length, reds = 0, wAll = 0, wYellow = 0, sum = 0, caution = false;
    rated.forEach(function (r) {
      var w = r.w || 1;
      if (r.cls === RED) reds++;
      else if (r.cls === YELLOW) wYellow += w;
      r.flags.forEach(function (f) { if (f.k === "thunder" || f.k === "torrent") caution = true; });
      wAll += w;
      sum += w * r.score;
    });
    if (!n) return { cls: null, level: null, score: null, q: null, reds: 0, hours: 0 };
    var cls = reds >= 2 ? RED : (reds === 1 || caution || wYellow * 3 >= wAll) ? YELLOW : GREEN;
    var score = inBand(cls, sum / wAll), shown = half(cls, score);
    return { cls: cls, level: gradeOf(shown), score: score, shown: shown, q: sum / wAll, reds: reds, hours: n };
  }

  /* Sunrise and sunset today at the place being looked at, in Kuwait time (hours), so an hour is
     named by the real sun: 5 is المغرب in December and still العصر in June. Kuwait City until told. */
  var SUN = null;
  function place(lat, lon, when) {
    var d = new Date((when ? +when : Date.now()) + 3 * 36e5), y0 = Date.UTC(d.getUTCFullYear(), 0, 0);
    var n = Math.floor((d - y0) / 864e5), rad = Math.PI / 180;
    var decl = 23.44 * Math.sin(2 * Math.PI * (284 + n) / 365) * rad, B = 2 * Math.PI * (n - 81) / 364;
    var eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
    var noon = 15 - lon / 15 - eot / 60, f = lat * rad;
    var c = (Math.sin(-0.833 * rad) - Math.sin(f) * Math.sin(decl)) / (Math.cos(f) * Math.cos(decl));
    var half = Math.acos(Math.max(-1, Math.min(1, c))) / rad / 15;
    SUN = { rise: noon - half, set: noon + half };
  }
  /* Is the sun up for most of this hour (a Kuwait-time hour of the day)? */
  function isDayHour(h) { if (!SUN) place(29.37, 47.98); return h + 0.5 >= SUN.rise && h + 0.5 < SUN.set; }
  /* "7 المغرب", "12 بالليل", "5 الفجر"… An hour goes with the part of the day most of it is in. */
  function hourLabel(h, min) {
    if (!SUN) place(29.37, 47.98);
    var n = h % 12 === 0 ? 12 : h % 12, m = min === undefined ? h + 0.5 : h + min / 60;
    var part = m >= SUN.set + 2 ? "بالليل" : m >= SUN.set ? "المغرب" : h >= 15 ? "العصر" : h >= 12 ? "الظهر" :
      m >= SUN.rise ? "الصبح" : h >= SUN.rise - 2 ? "الفجر" : "بالليل";
    return n + " " + part;
  }
  function dayName(iso) { return DAYS[new Date(iso.slice(0, 10) + "T00:00:00Z").getUTCDay()]; }
  function prevDay(iso) {
    var d = new Date(iso.slice(0, 10) + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10) + String(iso).slice(10);
  }
  /* The day an hour belongs to, as people count it: the small hours go with the night before.
     dw names a day ("اليوم", "باجر"…); without it, the weekday. */
  function ownDay(iso) { return +iso.slice(11, 13) < 4 ? prevDay(iso).slice(0, 10) : iso.slice(0, 10); }
  function dayOf(iso, dw) { return (dw || dayName)(ownDay(iso)); }
  /* "2026-12-03T19:00" → "الخميس 7 المغرب" (the day only when asked for). */
  function timeLabel(iso, withDay, dw) {
    var h = +iso.slice(11, 13);
    return withDay ? dayOf(iso, dw) + " " + hourLabel(h) : hourLabel(h);
  }
  function dirName(deg) { return DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]; }
  /* The main wind direction over the hours, weighted by speed. */
  function mainDir(hours) {
    var x = 0, y = 0;
    hours.forEach(function (h) {
      var w = num(h.wind), d = num(h.dir);
      if (w === null || d === null) return;
      x += w * Math.sin(d * Math.PI / 180);
      y += w * Math.cos(d * Math.PI / 180);
    });
    if (Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9) return "";
    return dirName(Math.atan2(x, y) * 180 / Math.PI);
  }
  /* Arabic counting: 3 to 10 take the plural; 1 and 2 have their own words. */
  function degWord(n) { var a = Math.abs(n); return a >= 3 && a <= 10 ? "درجات" : "درجة"; }
  function degrees(n) {
    if (n < 0) return degrees(-n) + " تحت الصفر";
    if (n === 0) return "صفر";
    if (n === 1) return "درجة وحدة";
    if (n === 2) return "درجتين";
    return n + " " + degWord(n);
  }
  function dustWord(v) {
    return v >= T.dustRed ? "كثيف" : v >= T.dustYellow ? "فيه غبار" : v >= T.dustLight ? "خفيف، ما يأثر" : "ما فيه";
  }
  function skyWord(c) { return c < 20 ? "صافي" : c < 50 ? "غيوم خفيفة" : c < 80 ? "غيوم" : "غايم"; }

  /* When something happens, said the short way: "اليوم من 6 المغرب لين 2 بالليل". */
  function span(idx, hours, withDay, dw) {
    var a = hours[idx[0]].time, b = hours[idx[idx.length - 1]].time;
    var ha = +a.slice(11, 13), hb = +b.slice(11, 13);
    if (idx.length === 1) return withDay ? dayOf(a, dw) + " الساعة " + hourLabel(ha) : "الساعة " + hourLabel(ha);
    if (!withDay) return "من " + hourLabel(ha) + " لين " + hourLabel(hb);
    if (ownDay(a) === ownDay(b)) return dayOf(a, dw) + " من " + hourLabel(ha) + " لين " + hourLabel(hb);
    return "من " + timeLabel(a, true, dw) + " لين " + timeLabel(b, true, dw);
  }
  /* The same, saying "على فترات" when it comes and goes inside that stretch. */
  function spanOf(idx, hours, withDay, dw) {
    var gaps = idx[idx.length - 1] - idx[0] + 1 > idx.length;
    return span(idx, hours, withDay, dw) + (gaps ? " على فترات" : "");
  }
  function peak(hours, idx, field) {
    var m = null;
    idx.forEach(function (i) { var v = num(hours[i][field]); if (v !== null && (m === null || v > m)) m = v; });
    return m;
  }
  function stat(hours, field) {
    var min = null, max = null, n = 0, sum = 0;
    hours.forEach(function (h) {
      var v = num(h[field]);
      if (v === null) return;
      n++;
      sum += v;
      if (min === null || v < min) min = v;
      if (max === null || v > max) max = v;
    });
    return n ? { min: min, max: max, n: n, mean: sum / n } : null;
  }
  function rainSum(hours) { var s = 0; hours.forEach(function (h) { s += num(h.rain) || 0; }); return s; }

  /* The good side of a stretch: "هوا خفيف لين 9 كيلو بالساعة، والجو بارد وغايم، وما فيه غبار." */
  /* «all» is the whole stretch when «hours» is only its good part: "ما فيه غبار" is said only when
     none of it is dusty, so it never sits next to a dusty hour said elsewhere. */
  function calmLine(hours, all) {
    var w = stat(hours, "wind"), t = stat(hours, "temp"), c = stat(hours, "cloud"), d = stat(all || hours, "dust");
    var s = "هوا خفيف لين " + round(w ? w.max : 0) + " كيلو بالساعة";
    var sky = [];
    if (t && t.min <= 16) sky.push("بارد");
    if (rainSum(hours) >= 0.1) sky.push("فيه مطر");
    else if (c && c.mean >= 60) sky.push("غايم");
    else if (c && c.mean >= 30) sky.push("فيه غيوم");
    if (sky.length) s += "، والجو " + sky.join(" و");
    if (d && d.max < T.dustYellow) s += "، وما فيه غبار";
    return s + ".";
  }

  /* Up to two short lines saying why, worst first, with when it happens. */
  function reasons(hours, rated, withDay, dw) {
    var byKind = {};
    rated.forEach(function (r, i) {
      r.flags.forEach(function (f) {
        var e = byKind[f.k] || (byKind[f.k] = { k: f.k, level: 0, idx: [] });
        if (f.level > e.level) e.level = f.level;
        e.idx.push(i);
      });
    });
    var list = Object.keys(byKind).map(function (k) { return byKind[k]; });
    var safety = { thunder: 1, torrent: 1 };
    list.sort(function (a, b) { return b.level - a.level || (safety[b.k] || 0) - (safety[a.k] || 0) || b.idx.length - a.idx.length; });
    /* The two worst, and dust always when there is any: it is what spoils packing and sitting out. */
    var top = list.slice(0, 2);
    list.forEach(function (e) { if ((e.k === "dust" || e.k === "dustHeavy") && top.indexOf(e) < 0) top.push(e); });
    var dustAt = -1;
    var out = top.map(function (e, n) {
      if (e.k === "dust" || e.k === "dustHeavy") dustAt = n;
      var when = spanOf(e.idx, hours, withDay, dw);
      switch (e.k) {
        case "wind": return (e.level === RED ? "هوا قوي يوصل " : "هوا متوسط يوصل ") + round(peak(hours, e.idx, "wind")) + " كيلو بالساعة، " + when + ".";
        case "gust": return "هبات توصل " + round(peak(hours, e.idx, "gust")) + " كيلو بالساعة، " + when + ".";
        case "thunder": return "رعد وبرق، " + when + ".";
        case "torrent": return "مطر غزير، " + when + ".";
        case "dustHeavy": return "غبار كثيف، " + when + ".";
        case "dust": return "غبار، " + when + ".";
        case "humid": return "رطوبة خانقة، " + when + ".";
        case "fog": return "ضباب، " + when + ".";
        case "vis": return "رؤية ضعيفة، " + when + ".";
        case "heat": return "حر يوصل " + degrees(round(peak(hours, e.idx, "temp"))) + "، " + when + ".";
      }
      return "";
    });
    if (!out.length) out.push(calmLine(hours));
    else if (overall(rated).cls === GREEN) {
      /* A good stretch with a short bad patch: lead with the good, then the exception. */
      var calm = hours.filter(function (h, i) { return rated[i].cls === GREEN; });
      var but = ["أغلب الوقت " + calmLine(calm, hours), "بس " + out[0]];
      if (dustAt > 0) but.push("و" + out[dustAt]);
      out = but;
    }
    return out;
  }

  /* The one short line under the verdict on the weather page (Abdullah, 11 Dec 2026: the boxes
     were crowded): "هبات لين 29، غبار لين 8 بالليل". Numbers say how strong, without the time;
     the rest say when, only when it is not the whole stretch. The long sentences stay for the
     main page, the nights and «راقب الجو». */
  function brief(hours, rated, withDay, dw) {
    var byKind = {}, order = [];
    rated.forEach(function (r, i) {
      r.flags.forEach(function (f) {
        var e = byKind[f.k];
        if (!e) { e = byKind[f.k] = { k: f.k, level: 0, idx: [] }; order.push(e); }
        if (f.level > e.level) e.level = f.level;
        e.idx.push(i);
      });
    });
    if (byKind.dustHeavy && byKind.dust) order.splice(order.indexOf(byKind.dust), 1);
    var safety = { thunder: 1, torrent: 1 };
    order.sort(function (a, b) { return b.level - a.level || (safety[b.k] || 0) - (safety[a.k] || 0) || b.idx.length - a.idx.length; });
    var n = hours.length;
    function when(idx) {
      var a = idx[0], b = idx[idx.length - 1];
      if (a === 0 && b === n - 1) return "";
      if (withDay) return " " + span(idx, hours, true, dw);
      var ha = +hours[a].time.slice(11, 13), hb = +hours[b].time.slice(11, 13);
      if (a === b) return " الساعة " + hourLabel(ha);
      if (a === 0) return " لين " + hourLabel(hb);
      if (b === n - 1) return " من " + hourLabel(ha);
      return " من " + hourLabel(ha) + " لين " + hourLabel(hb);
    }
    var out = order.map(function (e) {
      switch (e.k) {
        case "wind": return (e.level === RED ? "هوا قوي لين " : "هوا لين ") + round(peak(hours, e.idx, "wind"));
        case "gust": return "هبات لين " + round(peak(hours, e.idx, "gust"));
        case "heat": return "حر لين " + round(peak(hours, e.idx, "temp"));
        case "thunder": return "رعد وبرق" + when(e.idx);
        case "torrent": return "مطر غزير" + when(e.idx);
        case "dustHeavy": return "غبار كثيف" + when(e.idx);
        case "dust": return "غبار" + when(e.idx);
        case "humid": return "رطوبة خانقة" + when(e.idx);
        case "fog": return "ضباب" + when(e.idx);
        case "vis": return "رؤية ضعيفة" + when(e.idx);
      }
      return "";
    }).filter(Boolean);
    if (!out.length) {
      /* A calm stretch: "هوا خفيف لين 9، بارد وغايم، ما فيه غبار". */
      var w = stat(hours, "wind"), t = stat(hours, "temp"), c = stat(hours, "cloud"), d = stat(hours, "dust");
      out.push("هوا خفيف لين " + round(w ? w.max : 0));
      var sky = [];
      /* «بارد» only when the cold tip («برد جيبوا لحاف» or the blue line) does not say it already. */
      if (t && t.min <= 16 && t.min > T.coldNote && !severeCold(hours)) sky.push("بارد");
      if (rainSum(hours) >= 0.1) sky.push("فيه مطر");
      else if (c && c.mean >= 60) sky.push("غايم");
      else if (c && c.mean >= 30) sky.push("فيه غيوم");
      if (sky.length) out.push(sky.join(" و"));
      if (d && d.max < T.dustYellow) out.push("ما فيه غبار");
    }
    return out;
  }

  /* The detail rows under the verdict, and the tips (cold, lightning, floods). */
  function details(hours, dw) {
    var t = stat(hours, "temp"), w = stat(hours, "wind"), g = stat(hours, "gust"), c = stat(hours, "cloud");
    var ch = stat(hours, "chance"), d = stat(hours, "dust"), dew = stat(hours, "dew");
    var rows = [], tips = [];
    if (t) {
      var lo = round(t.min), hi = round(t.max);
      rows.push(["الحرارة", lo === hi ? degrees(hi) : "من " + lo + " إلى " + hi + " " + degWord(hi)]);
    }
    if (w) {
      var a = round(w.min), b = round(w.max), dn = mainDir(hours);
      var v = (a === b ? String(b) : "من " + a + " إلى " + b) + " كيلو بالساعة";
      if (dn) v += "، " + dn;
      if (g) v += "، والهبات لين " + round(g.max);
      rows.push(["الهوا", v]);
    }
    if (c) rows.push(["الغيوم", skyWord(c.mean)]);
    var sum = rainSum(hours);
    var thunder = hours.some(function (h) { return num(h.code) !== null && h.code >= 95; });
    var torrent = hours.some(function (h) { return num(h.rain) !== null && h.rain >= T.torrent; });
    var r = [];
    if (thunder) r.push("فيه رعد");
    if (sum >= 0.1) r.push(sum < 1 ? "مطر خفيف أقل من ملم" : (torrent ? "مطر غزير حوالي " : "مطر حوالي ") + round(sum) + " ملم");
    else if (ch && ch.max >= 20) r.push("احتماله يوصل " + round(ch.max) + " بالمية");
    rows.push(["المطر", r.length ? r.join("، و") : "ما فيه"]);
    if (d) {
      /* When it is dusty, say when, so it can be matched with the nights. */
      var dv = dustWord(d.max), di = [];
      if (d.max >= T.dustYellow) {
        hours.forEach(function (h, i) { var v = num(h.dust); if (v !== null && v >= T.dustYellow) di.push(i); });
        dv += "، " + spanOf(di, hours, ownDay(hours[0].time) !== ownDay(hours[hours.length - 1].time), dw);
      }
      rows.push(["الغبار", dv + (d.n < hours.length ? "، والباقي ما ينعرف ليلحين" : "")]);
    }
    else rows.push(["الغبار", "ما ينعرف ليلحين. توقعه يطلع قبلها بخمس أيام"]);
    if (dew && dew.max >= T.dewYellow) rows.push(["الرطوبة", "خانقة"]);
    var sev = coldWord(hours, dw);
    if (!sev && t && t.min <= T.coldNote) tips.push("برد، الحرارة تنزل لين " + degrees(round(t.min)) + ". جيبوا لحاف.");
    /* The same cold tip, short, for the one line on the weather page. */
    var coldShort = !sev && t && t.min <= T.coldNote ? "برد جيبوا لحاف" : "";
    if (thunder) tips.push("فيه رعد وبرق: وقت العاصفة خلكم بالسيارات، وابعدوا عن الأماكن العالية.");
    if (torrent) tips.push("مطر غزير: لا تخيمون بالشعبان ولا بالأماكن المنخفضة.");
    return { rows: rows, tips: tips, severe: sev, coldShort: coldShort, thunder: thunder, torrent: torrent };
  }

  /* «برد شديد» (Abdullah, 10 Dec 2026, النويصيب: «الليلة الكشتة كانت باردة برودة شديدة». The
     models' المحسوسة went down to about 4 after midnight; علي السالم measured 7 degrees, feeling
     like 1 to 3). Any hour whose المحسوسة is 5 or less. In place of the لحاف tip, one line, no list
     (he did not want a list crowding the page). */
  var SEVERE_TIP = "جيبوا لبس ثقيل ودفايات";
  function severeCold(hours) {
    var f = stat(hours, "feel");
    return !!f && f.min <= T.severeFeel;
  }
  /* "برد شديد الليلة، جيبوا…", naming the nights it hits when the stretch has more than one. */
  function coldWord(hours, dw) {
    if (!hours || !hours.length || !severeCold(hours)) return null;
    var parts = splitNights(hours, dw), hit = parts.filter(function (p) { return severeCold(hours.slice(p.a, p.b + 1)); });
    var when;
    if (parts.length > 1 && hit.length === parts.length) when = "كل الليالي";
    else {
      var night = false, names = hit.map(function (p) {
        if (/ بالليل$/.test(p.label)) { night = true; return p.label.replace(/ بالليل$/, ""); }
        return p.label;
      });
      when = names.join(" و") + (night ? " بالليل" : "");
    }
    return "برد شديد " + when + "، " + SEVERE_TIP;
  }

  /* ---------- trips of more than one night ---------- */

  function nightsWord(n) { return n === 1 ? "ليلة وحدة" : n === 2 ? "ليلتين" : n <= 10 ? n + " ليالي" : n + " ليلة"; }

  /* Cut a stretch into kashta days, noon to noon, so each piece holds one night, named after
     its evening: Thursday 4 pm to Friday noon is "الخميس بالليل" (or "الليلة" for tonight).
     A piece with no night in it (a morning at the start, an afternoon at the end) joins its
     neighbour. */
  function splitNights(hours, dw) {
    var cuts = [0];
    for (var i = 1; i < hours.length; i++) if (+hours[i].time.slice(11, 13) === 12) cuts.push(i);
    var parts = cuts.map(function (a, k) { return [a, (k + 1 < cuts.length ? cuts[k + 1] : hours.length) - 1]; });
    function nightIn(p) {
      for (var j = p[0]; j <= p[1]; j++) if (+hours[j].time.slice(11, 13) === 0) return hours[j].time;
      return null;
    }
    for (var k = 0; k < parts.length && parts.length > 1;) {
      if (nightIn(parts[k])) { k++; continue; }
      if (k > 0) { parts[k - 1][1] = parts[k][1]; parts.splice(k, 1); }
      else { parts[1][0] = parts[0][0]; parts.splice(0, 1); }
    }
    return parts.map(function (p) {
      var night = nightIn(p), label;
      if (night) {
        var eve = (dw || dayName)(prevDay(night));
        label = eve === "اليوم" ? "الليلة" : eve + " بالليل";
      } else label = (dw || dayName)(hours[p[0]].time);
      return { a: p[0], b: p[1], label: label };
    });
  }

  /* A trip: each night rated on its own; the trip is red when more than half the nights are
     red, green when every night is green, yellow otherwise. */
  function tripOverall(nights) {
    var n = nights.length, reds = 0, greens = 0, sum = 0;
    nights.forEach(function (x) {
      if (x.cls === RED) reds++;
      if (x.cls === GREEN) greens++;
      sum += x.q !== undefined ? x.q : x.score;
    });
    var cls = reds * 2 > n ? RED : greens === n ? GREEN : YELLOW;
    var score = inBand(cls, sum / n), shown = half(cls, score);
    return { cls: cls, level: gradeOf(shown), score: score, shown: shown, q: sum / n, reds: reds };
  }

  /* The verdict for any stretch: one night as agreed, or a trip night by night. */
  function judge(hours, rated, dw) {
    var multi = ownDay(hours[0].time) !== ownDay(hours[hours.length - 1].time);
    var parts = splitNights(hours, dw);
    if (parts.length < 2) {
      var o = overall(rated);
      o.reasons = reasons(hours, rated, multi, dw);
      o.brief = brief(hours, rated, multi, dw);
      o.nights = null;
      return o;
    }
    var nights = parts.map(function (p) {
      var h = hours.slice(p.a, p.b + 1), r = rated.slice(p.a, p.b + 1), x = overall(r);
      var m = ownDay(h[0].time) !== ownDay(h[h.length - 1].time);
      return { label: p.label, a: p.a, b: p.b, start: h[0].time, cls: x.cls, level: x.level, score: x.score, shown: x.shown, q: x.q, reasons: reasons(h, r, m, dw) };
    });
    var t = tripOverall(nights);
    var counts = [0, 0, 0, 0, 0];
    nights.forEach(function (x) { counts[x.level]++; });
    var said = [];
    counts.forEach(function (c, l) { if (c) said.push(LABELS[l] + " " + nightsWord(c)); });
    var worst = nights.slice().sort(function (x, y) { return y.level - x.level || x.score - y.score; })[0];
    t.reasons = [said.join("، و") + ".", worst.cls === GREEN ? reasons(hours, rated, multi, dw)[0] : "أصعبها " + worst.label + ": " + worst.reasons[0]];
    t.nights = nights;
    return t;
  }

  /* Days between today and the start: high up to 2, medium up to 7, low after that. */
  function confidence(daysAhead) {
    return daysAhead <= 2 ? "عالية" : daysAhead <= 7 ? "متوسطة" : "ضعيفة";
  }

  var api = {
    T: T, GREEN: GREEN, YELLOW: YELLOW, RED: RED, LABELS: LABELS, DAYS: DAYS,
    rateHour: rateHour, overall: overall, reasons: reasons, brief: brief, details: details, confidence: confidence,
    splitNights: splitNights, tripOverall: tripOverall, judge: judge, nightsWord: nightsWord, weightOf: weightOf, gradeOf: gradeOf,
    hourLabel: hourLabel, place: place, isDayHour: isDayHour, timeLabel: timeLabel, dayName: dayName, ownDay: ownDay, dirName: dirName, mainDir: mainDir,
    degrees: degrees, dustWord: dustWord, skyWord: skyWord, severeCold: severeCold, coldWord: coldWord, SEVERE_TIP: SEVERE_TIP
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WX = api;
})(this);
