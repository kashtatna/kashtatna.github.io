/* How the weather page rates a stretch of hours for a kashta. Pure functions with no page
   code, so the same rules run in the page and in the tests.

   The rules were agreed with Abdullah and come from his own notes on past nights:
   - Cold never lowers the rating; it only adds a reminder to bring a لحاف.
   - Green hour: wind up to 15 km/h, gusts up to 25, no rain, no dust.
   - Red hour: wind 20 or more, gusts 35 or more, thunder, heavy rain, or thick dust.
     (The night of 7 Nov in السالمي, wind 18 to 21 with gusts 26 to 36, was «غير محتمل».)
   - Yellow hour: anything in between, or stifling humidity, fog, or heat above 38.
   - The stretch is red when two or more hours are red; yellow when one hour is red or a third
     of the hours are yellow; green otherwise.
   Dust is the CAMS forecast of dust near the ground. Its levels here were set against a real
   day: about 950 µg/m³ while Kuwait airport saw 3.4 km of visibility in rain, so 400 is where
   dust starts to show in the air and 1000 is a dusty day. */
(function (root) {
  "use strict";

  var T = {
    windYellow: 15, windRed: 20,         // km/h, sustained: yellow above 15, red from 20
    gustYellow: 25, gustRed: 35,         // km/h: yellow above 25, red from 35
    rainYellow: 0.1, rainRed: 2,         // mm in the hour
    chanceYellow: 50,                    // percent chance of rain
    dustLight: 150, dustYellow: 400, dustRed: 1000,   // µg/m³ near the ground
    dewYellow: 24,                       // °C dew point: stifling from here
    visYellow: 1000,                     // m
    heatYellow: 38,                      // °C
    coldNote: 12                         // °C: from this down, remind them of a لحاف
  };
  var GREEN = 0, YELLOW = 1, RED = 2;
  var LABELS = ["ممتاز", "نص ونص", "سيئ جداً"];
  var DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  var DIRS = ["شمالي", "شمالي شرقي", "شرقي", "جنوبي شرقي", "جنوبي", "جنوبي غربي", "غربي", "شمالي غربي"];

  function num(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function round(v) { return Math.round(v); }

  /* One hour: {wind, gust, code, rain, chance, dust, dew, vis, temp} → {level, score, flags}. */
  function rateHour(h) {
    var w = num(h.wind), g = num(h.gust), code = num(h.code), rain = num(h.rain);
    var chance = num(h.chance), dust = num(h.dust), dew = num(h.dew), vis = num(h.vis), temp = num(h.temp);
    var flags = [];
    function flag(k, level) { flags.push({ k: k, level: level }); }

    if (w !== null && w >= T.windRed) flag("wind", RED);
    else if (w !== null && w > T.windYellow) flag("wind", YELLOW);
    if (g !== null && g >= T.gustRed) flag("gust", RED);
    else if (g !== null && g > T.gustYellow) flag("gust", YELLOW);
    var thunder = code !== null && code >= 95;
    if (thunder) flag("thunder", RED);
    if (rain !== null && rain >= T.rainRed) flag("rainHeavy", RED);
    else if (!thunder && rain !== null && rain >= T.rainYellow) flag("rain", YELLOW);
    else if (!thunder && chance !== null && chance >= T.chanceYellow) flag("chance", YELLOW);
    if (dust !== null && dust >= T.dustRed) flag("dustHeavy", RED);
    else if (dust !== null && dust >= T.dustYellow) flag("dust", YELLOW);
    if (dew !== null && dew >= T.dewYellow) flag("humid", YELLOW);
    if (code === 45 || code === 48) flag("fog", YELLOW);
    else if (vis !== null && vis < T.visYellow) flag("vis", YELLOW);
    if (temp !== null && temp > T.heatYellow) flag("heat", YELLOW);

    var level = GREEN;
    flags.forEach(function (f) { if (f.level > level) level = f.level; });
    var score;
    if (level === RED) score = 3;
    else if (level === YELLOW) score = 6;
    else if ((w === null || w <= 8) && (g === null || g <= 15)) score = 10;
    else if ((w === null || w <= 12) && (g === null || g <= 20)) score = 9;
    else score = 8;
    return { level: level, score: score, flags: flags };
  }

  /* The whole stretch: the agreed rule, and a score out of 10 that stays inside its colour. */
  function overall(rated) {
    var n = rated.length, reds = 0, yellows = 0, sum = 0;
    rated.forEach(function (r) {
      if (r.level === RED) reds++;
      else if (r.level === YELLOW) yellows++;
      sum += r.score;
    });
    if (!n) return { level: null, score: null, reds: 0, yellows: 0, hours: 0 };
    var level = reds >= 2 ? RED : (reds === 1 || yellows * 3 >= n) ? YELLOW : GREEN;
    return { level: level, score: inBand(level, sum / n), reds: reds, yellows: yellows, hours: n };
  }
  var BANDS = [[8, 10], [5, 7.5], [1, 4.5]];
  function inBand(level, v) {
    var band = BANDS[level];
    return Math.round(Math.min(band[1], Math.max(band[0], v)) * 2) / 2;
  }

  /* "7 المغرب", "12 بالليل", "4 الفجر"… */
  function hourLabel(h) {
    var n = h % 12 === 0 ? 12 : h % 12;
    var part = h < 4 ? "بالليل" : h < 6 ? "الفجر" : h < 12 ? "الصبح" : h < 15 ? "الظهر" : h < 18 ? "العصر" : h < 20 ? "المغرب" : "بالليل";
    return n + " " + part;
  }
  function dayName(iso) { return DAYS[new Date(iso.slice(0, 10) + "T00:00:00Z").getUTCDay()]; }
  /* "2026-12-03T19:00" → "الخميس 7 المغرب" (the day only when asked for). The small hours
     belong to the night before, as people say it: Friday 1:00 is "ليلة الجمعة 1 بالليل". */
  function timeLabel(iso, withDay, dw) {
    var h = +iso.slice(11, 13);
    if (!withDay) return hourLabel(h);
    return (h < 4 ? "ليلة " + dayName(iso) : (dw || dayName)(iso)) + " " + hourLabel(h);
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

  /* When something happens, said the short way: "اليوم من 4 العصر لين 11 بالليل", and a night
     that runs past midnight ends "لين 2 بالليل" without naming the next day. dw names a day
     ("اليوم", "باجر"…); without it, the weekday. */
  function span(idx, hours, withDay, dw) {
    var a = hours[idx[0]].time, b = hours[idx[idx.length - 1]].time;
    var ha = +a.slice(11, 13), hb = +b.slice(11, 13);
    if (idx.length === 1) return withDay ? (ha < 4 ? "ليلة " + dayName(a) : (dw || dayName)(a)) + " الساعة " + hourLabel(ha) : "الساعة " + hourLabel(ha);
    if (!withDay) return "من " + hourLabel(ha) + " لين " + hourLabel(hb);
    if (a.slice(0, 10) === b.slice(0, 10)) return (ha < 4 ? "ليلة " + dayName(a) : (dw || dayName)(a)) + " من " + hourLabel(ha) + " لين " + hourLabel(hb);
    var nextDay = Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10)) === 864e5;
    if (nextDay && ha >= 4 && hb < 4) return "من " + timeLabel(a, true, dw) + " لين " + hourLabel(hb);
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
    list.sort(function (a, b) { return b.level - a.level || b.idx.length - a.idx.length; });
    var out = list.slice(0, 2).map(function (e) {
      var when = spanOf(e.idx, hours, withDay, dw);
      switch (e.k) {
        case "wind": return (e.level === RED ? "هوا قوي يوصل " : "هوا متوسط يوصل ") + round(peak(hours, e.idx, "wind")) + " كيلو بالساعة، " + when + ".";
        case "gust": return "هبات توصل " + round(peak(hours, e.idx, "gust")) + " كيلو بالساعة، " + when + ".";
        case "thunder": return "رعد ومطر، " + when + ".";
        case "rainHeavy": return "مطر قوي، " + when + ".";
        case "rain": return "مطر خفيف، " + when + ".";
        case "chance": return "احتمال مطر يوصل " + round(peak(hours, e.idx, "chance")) + " بالمية، " + when + ".";
        case "dustHeavy": return "غبار كثيف، " + when + ".";
        case "dust": return "غبار، " + when + ".";
        case "humid": return "رطوبة خانقة، " + when + ".";
        case "fog": return "ضباب، " + when + ".";
        case "vis": return "رؤية ضعيفة، " + when + ".";
        case "heat": return "حر يوصل " + degrees(round(peak(hours, e.idx, "temp"))) + "، " + when + ".";
      }
      return "";
    });
    if (!out.length) {
      var maxW = peak(hours, hours.map(function (h, i) { return i; }), "wind");
      var anyDust = hours.some(function (h) { return num(h.dust) !== null; });
      out.push("هوا خفيف لين " + round(maxW || 0) + " كيلو بالساعة، وما فيه مطر" + (anyDust ? " ولا غبار." : "."));
    } else if (overall(rated).level === GREEN) {
      /* A good stretch with a short bad patch: lead with the good, then the exception. */
      var calm = [];
      rated.forEach(function (r, i) { if (r.level === GREEN) calm.push(i); });
      out = ["أغلب الوقت هوا خفيف لين " + round(peak(hours, calm, "wind") || 0) + " كيلو بالساعة.", "بس " + out[0]];
    }
    return out;
  }

  function stat(hours, field) {
    var min = null, max = null, n = 0;
    hours.forEach(function (h) {
      var v = num(h[field]);
      if (v === null) return;
      n++;
      if (min === null || v < min) min = v;
      if (max === null || v > max) max = v;
    });
    return n ? { min: min, max: max, n: n } : null;
  }
  function fromTo(s) {
    var a = round(s.min), b = round(s.max);
    return a === b ? String(b) : "من " + a + " إلى " + b;
  }

  /* The detail rows under the verdict, and the cold reminder. */
  function details(hours) {
    var t = stat(hours, "temp"), w = stat(hours, "wind"), g = stat(hours, "gust");
    var ch = stat(hours, "chance"), d = stat(hours, "dust"), dew = stat(hours, "dew");
    var rows = [];
    if (t) {
      var lo = round(t.min), hi = round(t.max);
      rows.push(["الحرارة", lo === hi ? degrees(hi) : "من " + lo + " إلى " + hi + " " + degWord(hi)]);
    }
    if (w) {
      var v = fromTo(w) + " كيلو بالساعة", dn = mainDir(hours);
      if (dn) v += "، " + dn;
      if (g) v += "، والهبات لين " + round(g.max);
      rows.push(["الهوا", v]);
    }
    var sum = 0;
    hours.forEach(function (h) { sum += num(h.rain) || 0; });
    var thunder = hours.some(function (h) { return num(h.code) !== null && h.code >= 95; });
    var r = [];
    if (thunder) r.push("فيه رعد");
    if (sum >= T.rainYellow) r.push(sum < 1 ? "مطر خفيف أقل من ملم" : "مطر حوالي " + round(sum) + " ملم");
    else if (ch && ch.max >= 20) r.push("احتماله يوصل " + round(ch.max) + " بالمية");
    rows.push(["المطر", r.length ? r.join("، و") : "ما فيه"]);
    if (d) rows.push(["الغبار", dustWord(d.max) + (d.n < hours.length ? "، والباقي ما ينعرف ليلحين" : "")]);
    else rows.push(["الغبار", "ما ينعرف ليلحين. توقعه يطلع قبلها بخمس أيام"]);
    if (dew && dew.max >= T.dewYellow) rows.push(["الرطوبة", "خانقة"]);
    var cold = t && t.min <= T.coldNote ? "برد، الحرارة تنزل لين " + degrees(round(t.min)) + ". جيبوا لحاف." : "";
    return { rows: rows, cold: cold };
  }

  /* ---------- trips of more than one night ---------- */

  function nightsWord(n) { return n === 1 ? "ليلة وحدة" : n === 2 ? "ليلتين" : n <= 10 ? n + " ليالي" : n + " ليلة"; }

  /* Cut a stretch into kashta days, noon to noon, so each piece holds one night, named the way
     people say it: Thursday 4 pm to Friday noon is "ليلة الجمعة". A piece with no night in it
     (a morning at the start, an afternoon at the end) joins its neighbour. */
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
      var night = nightIn(p);
      return { a: p[0], b: p[1], label: night ? "ليلة " + dayName(night) : (dw || dayName)(hours[p[0]].time) };
    });
  }

  /* A trip: each night rated on its own with the agreed rule; the trip is red when more than
     half the nights are red, green when every night is green, yellow otherwise. */
  function tripOverall(nights) {
    var n = nights.length, reds = 0, greens = 0, sum = 0;
    nights.forEach(function (x) {
      if (x.level === RED) reds++;
      if (x.level === GREEN) greens++;
      sum += x.score;
    });
    var level = reds * 2 > n ? RED : greens === n ? GREEN : YELLOW;
    return { level: level, score: inBand(level, sum / n), reds: reds };
  }

  /* The verdict for any stretch: one night as agreed, or a trip night by night. */
  function judge(hours, rated, dw) {
    var multi = hours[0].time.slice(0, 10) !== hours[hours.length - 1].time.slice(0, 10);
    var parts = splitNights(hours, dw);
    if (parts.length < 2) {
      var o = overall(rated);
      o.reasons = reasons(hours, rated, multi, dw);
      o.nights = null;
      return o;
    }
    var nights = parts.map(function (p) {
      var h = hours.slice(p.a, p.b + 1), r = rated.slice(p.a, p.b + 1), x = overall(r);
      var m = h[0].time.slice(0, 10) !== h[h.length - 1].time.slice(0, 10);
      return { label: p.label, a: p.a, b: p.b, start: h[0].time, level: x.level, score: x.score, reasons: reasons(h, r, m, dw) };
    });
    var t = tripOverall(nights);
    var counts = [0, 0, 0];
    nights.forEach(function (x) { counts[x.level]++; });
    var said = [];
    [GREEN, YELLOW, RED].forEach(function (l) { if (counts[l]) said.push(LABELS[l] + " " + nightsWord(counts[l])); });
    var worst = nights.slice().sort(function (x, y) { return y.level - x.level || x.score - y.score; })[0];
    t.reasons = [said.join("، و") + ".", worst.level === GREEN ? reasons(hours, rated, multi, dw)[0] : "أسوأها " + worst.label + ": " + worst.reasons[0]];
    t.nights = nights;
    return t;
  }

  /* Days between today and the start: high up to 2, medium up to 7, low after that. */
  function confidence(daysAhead) {
    return daysAhead <= 2 ? "عالية" : daysAhead <= 7 ? "متوسطة" : "ضعيفة";
  }

  var api = {
    T: T, GREEN: GREEN, YELLOW: YELLOW, RED: RED, LABELS: LABELS, DAYS: DAYS,
    rateHour: rateHour, overall: overall, reasons: reasons, details: details, confidence: confidence,
    splitNights: splitNights, tripOverall: tripOverall, judge: judge, nightsWord: nightsWord,
    hourLabel: hourLabel, timeLabel: timeLabel, dayName: dayName, dirName: dirName, mainDir: mainDir,
    degrees: degrees, dustWord: dustWord
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WX = api;
})(this);
