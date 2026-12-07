/* The weather view: the forecast for a place and a time, rated for a kashta, with the map.
   Used on its own page (weather/index.html) and as the «حالة الجو» tab of the main page.
   WXApp.mount(root) builds it inside root; activate() and deactivate() switch the page tint
   on and off when the view is shown or hidden. Needs rate.js loaded first, and app.css. */
(function () {
  "use strict";
  /* Where this file lives, so the map library loads from here on any page. */
  var BASE = ((document.currentScript && document.currentScript.src) || "").replace(/[^/]*$/, "");
  var TEMPLATE = "  <div class=\"wx-tabs\" role=\"tablist\" aria-label=\"حالة الجو\">\n    <button type=\"button\" class=\"wx-tab\" role=\"tab\" id=\"wx-tabCheck\" aria-controls=\"wx-viewCheck\" aria-selected=\"true\">التوقع</button>\n    <button type=\"button\" class=\"wx-tab\" role=\"tab\" id=\"wx-tabMap\" aria-controls=\"wx-viewMap\" aria-selected=\"false\">الخريطة</button>\n  </div>\n<div id=\"wx-viewCheck\" class=\"view\" role=\"tabpanel\" aria-labelledby=\"wx-tabCheck\">\n  <div class=\"card\">\n    <h2 class=\"mini\">وين؟</h2>\n    <div class=\"ctry\" id=\"wx-ctry\" role=\"group\" aria-label=\"الدولة\">\n      <button type=\"button\" data-c=\"kw\" aria-pressed=\"false\">الكويت</button>\n      <button type=\"button\" data-c=\"sa\" aria-pressed=\"false\">السعودية</button>\n    </div>\n    <div class=\"places\" id=\"wx-places\" role=\"group\" aria-label=\"المكان\"></div>\n    <div class=\"acts\">\n      <button type=\"button\" id=\"wx-meBtn\" aria-pressed=\"false\"><span id=\"wx-meText\">موقعي الحين</span></button>\n      <button type=\"button\" id=\"wx-pickBtn\" aria-pressed=\"false\">من الخريطة</button>\n      <button type=\"button\" id=\"wx-compareBtn\" aria-pressed=\"false\" aria-label=\"قارن المناطق\">قارن الكل</button>\n    </div>\n    <form class=\"search\" id=\"wx-searchForm\" role=\"search\">\n      <input type=\"search\" id=\"wx-q\" placeholder=\"اسم مكان أو إحداثية\" enterkeyhint=\"search\" autocomplete=\"off\" aria-label=\"اسم المكان\">\n      <button type=\"submit\">دوّر</button>\n    </form>\n    <div class=\"results\" id=\"wx-results\" hidden></div>\n    <div class=\"placebar\" id=\"wx-placeBar\" hidden></div>\n    <h2 class=\"mini\">متى؟</h2>\n    <div class=\"quick\" id=\"wx-quick\" role=\"group\" aria-label=\"وقت سريع\">\n      <button type=\"button\" data-q=\"now\" aria-pressed=\"false\">الحين</button><button type=\"button\" data-q=\"tonight\" aria-pressed=\"false\">الليلة</button>\n      <button type=\"button\" data-q=\"tomorrow\" aria-pressed=\"false\">باجر</button>\n      <button type=\"button\" data-q=\"weekend\" aria-pressed=\"false\">الويكند</button>\n    </div>\n    <div class=\"when\">\n      <span class=\"lab\" id=\"wx-labFrom\">من</span>\n      <span class=\"sel\"><select id=\"wx-day\" aria-labelledby=\"wx-labFrom\"></select></span>\n      <span class=\"sel\"><select id=\"wx-from\" aria-label=\"ساعة البداية\"></select></span>\n      <span class=\"lab\" id=\"wx-labTo\">لين</span>\n      <span class=\"sel\"><select id=\"wx-toDay\" aria-labelledby=\"wx-labTo\"></select></span>\n      <span class=\"sel\"><select id=\"wx-to\" aria-label=\"ساعة النهاية\"></select></span>\n    </div>\n    <p class=\"note\" id=\"wx-span\"></p>\n  </div>\n\n  <div id=\"wx-out\" class=\"view\" aria-live=\"polite\"></div>\n\n  <div class=\"foot\">\n    <p class=\"src\"><span id=\"wx-updated\"></span> <button type=\"button\" class=\"linkish\" id=\"wx-refresh\" hidden>حدّث</button></p>\n    <p class=\"src\">مصدر البيانات:</p>\n    <p class=\"src\" dir=\"ltr\" lang=\"en\"><a href=\"https://open-meteo.com/\" rel=\"noopener\">Open-Meteo</a> · <a href=\"https://atmosphere.copernicus.eu/\" rel=\"noopener\">Copernicus CAMS</a> · <a href=\"https://www.openstreetmap.org/copyright\" rel=\"noopener\">OpenStreetMap</a></p>\n  </div>\n</div>\n\n<section id=\"wx-viewMap\" class=\"view\" role=\"tabpanel\" aria-labelledby=\"wx-tabMap\" hidden>\n  <div class=\"layers\" id=\"wx-layers\" role=\"group\" aria-label=\"طبقة الخريطة\">\n    <button type=\"button\" data-o=\"rain\" aria-pressed=\"true\">المطر والرعد</button>\n    <button type=\"button\" data-o=\"clouds\" aria-pressed=\"false\">الغيوم</button>\n    <button type=\"button\" data-o=\"wind\" aria-pressed=\"false\">الهوا</button>\n  </div>\n  <p class=\"note\" id=\"wx-mapWhere\"></p>\n  <div class=\"mapbox\"><iframe id=\"wx-map\" title=\"خريطة المطر والغيوم\" referrerpolicy=\"strict-origin-when-cross-origin\" allowfullscreen></iframe></div>\n  <p class=\"note\">هذا توقع وليس رادار. اضغط زر التشغيل اللي تحت الخريطة، وتشوف حركة المطر والغيوم بالساعات الياية.</p>\n</section>\n<div class=\"picker\" id=\"wx-picker\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"wx-pickTitle\" hidden>\n<div class=\"pk-head\">\n  <h2 id=\"wx-pickTitle\">اختار مكان الكشتة</h2>\n  <button type=\"button\" class=\"pk-close\" id=\"wx-pickClose\" aria-label=\"سكّر الخريطة\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M6 6l12 12M18 6L6 18\"/></svg></button>\n</div>\n<p class=\"note pk-hint\" id=\"wx-pickHint\"></p>\n<div class=\"pk-map\" id=\"wx-pickMap\" dir=\"ltr\"></div>\n<div class=\"pk-foot\"><button type=\"button\" class=\"pk-ok\" id=\"wx-pickOk\" disabled>اعتمد هالمكان</button></div>\n</div>\n<div id=\"wx-toast\" class=\"toast\" role=\"status\" aria-live=\"polite\" hidden></div>\n";
  var LOADING = "<div class=\"card loading\" role=\"status\"><svg class=\"gear\" viewBox=\"0 0 100 100\" aria-hidden=\"true\" focusable=\"false\"><path fill=\"currentColor\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linejoin=\"round\" fill-rule=\"evenodd\" d=\"M41.9 14.92L43.88 6.43A44 44 0 0 1 56.12 6.43L58.1 14.92A36 36 0 0 1 69.08 19.47L76.48 14.86A44 44 0 0 1 85.14 23.52L80.53 30.92A36 36 0 0 1 85.08 41.9L93.57 43.88A44 44 0 0 1 93.57 56.12L85.08 58.1A36 36 0 0 1 80.53 69.08L85.14 76.48A44 44 0 0 1 76.48 85.14L69.08 80.53A36 36 0 0 1 58.1 85.08L56.12 93.57A44 44 0 0 1 43.88 93.57L41.9 85.08A36 36 0 0 1 30.92 80.53L23.52 85.14A44 44 0 0 1 14.86 76.48L19.47 69.08A36 36 0 0 1 14.92 58.1L6.43 56.12A44 44 0 0 1 6.43 43.88L14.92 41.9A36 36 0 0 1 19.47 30.92L14.86 23.52A44 44 0 0 1 23.52 14.86L30.92 19.47A36 36 0 0 1 41.9 14.92ZM65 50 A15 15 0 1 0 35 50 A15 15 0 1 0 65 50 Z\"/></svg><span>نجيب حالة الجو…</span></div>";

  function mount(root) {

    "use strict";
    /* The weather view. It asks Open-Meteo for the six places in one call (and dust in a second
       call), rates the chosen hours with rate.js, and tints the page by the verdict. Any other
       place can be found by name or picked on a map (both through OpenStreetMap), or taken from
       the phone's location, and kept under any name. Nothing leaves the phone: his places and
       the last place chosen are kept on it. */
    var WX = window.WX;
    root.innerHTML = TEMPLATE;
    function $(id) { return document.getElementById("wx-" + id); }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    function each(list, fn) { Array.prototype.forEach.call(list, fn); }

    var PLACES = [
      { id: "west", name: "السالمي", lat: 29.4411, lon: 47.3282, country: "kw" },
      { id: "wafra", name: "الوفرة", lat: 28.6392, lon: 47.9306, country: "kw" },
      { id: "subiya", name: "الصبية", lat: 29.60, lon: 47.90, country: "kw" },
      { id: "dhubaiya", name: "الضباعية", lat: 28.9409, lon: 48.1959, country: "kw" },
      { id: "khiran", name: "الخيران", lat: 28.65, lon: 48.30, country: "kw" },
      { id: "abdali", name: "العبدلي", lat: 29.95, lon: 47.75, country: "kw" },
      { id: "mashthoba", name: "مشذوبة", lat: 26.75, lon: 45.35, country: "sa" },
      { id: "zulfi", name: "الزلفي", lat: 26.30, lon: 44.80, country: "sa" },
      { id: "hail", name: "حايل", lat: 27.50, lon: 41.50, country: "sa" },
      /* The edge of the Dahna sands nearest to Dammam, by the Riyadh road. */
      { id: "dahna", name: "الدهناء", lat: 25.85, lon: 47.95, country: "sa" },
      { id: "ula", name: "العلا", lat: 26.61, lon: 37.92, country: "sa" },
      { id: "tabuk", name: "تبوك", lat: 28.40, lon: 36.57, country: "sa" }
    ];
    var COUNTRY = { kw: "الكويت", sa: "السعودية", all: "الكويت والسعودية" };
    /* Kuwait or Saudi for any point: a box around Kuwait, the rest counts as Saudi. */
    function countryOf(p) {
      if (!p) return "kw";
      if (p.country) return p.country;
      return p.lat >= 28.5 && p.lat <= 30.15 && p.lon >= 46.5 && p.lon <= 48.6 ? "kw" : "sa";
    }
    var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
    var HOURLY = "temperature_2m,dew_point_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,cloud_cover";
    /* Three weather models, averaged; when they disagree, the page says so. */
    var MODELS = [["ecmwf_ifs025", "الأوروبي"], ["gfs_seamless", "الأمريكي"], ["icon_seamless", "الألماني"]];
    var VARS = {
      temp: "temperature_2m", dew: "dew_point_2m", rain: "precipitation", chance: "precipitation_probability", code: "weather_code",
      wind: "wind_speed_10m", dir: "wind_direction_10m", gust: "wind_gusts_10m", vis: "visibility", cloud: "cloud_cover"
    };
    var CONF = ["عالية", "متوسطة", "ضعيفة"];
    var OSM = "https://nominatim.openstreetmap.org/";
    var DAYS_AHEAD = 16;
    var STALE_MS = 30 * 60 * 1000;
    var HOUR_HINT = "الرقم بالمربع هو سرعة الهوا. اضغط على أي ساعة تشوف تفاصيلها.";
    var PICK_HINT = "اضغط على مكان الكشتة بالخريطة. تقدر تقرب وتبعد بأصبعين.";
    var TINT = { light: ["#D6EFDD", "#E9F5EC", "#FAEFC9", "#FCE4CF", "#F7DDD9", "#F2F4EE"], dark: ["#0A2315", "#12261A", "#231C07", "#2A1B0B", "#2A1311", "#111614"] };

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }

    /* Kuwait and Saudi are on UTC+3 all year, whatever zone the phone is set to. */
    function kNow() { return new Date(Date.now() + 3 * 3600 * 1000); }
    function isoDay(d) { return d.toISOString().slice(0, 10); }
    function addDays(iso, n) { var d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return isoDay(d); }
    function daysBetween(a, b) { return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5); }
    /* My places: kept on this phone only, named as he likes, and removable. */
    var SAVED_KEY = "wxSaved", MAX_SAVED = 12;
    var SAVED = (function () {
      try {
        var list = JSON.parse(lsGet(SAVED_KEY) || "[]");
        return (Array.isArray(list) ? list : []).filter(function (p) {
          return p && typeof p.id === "string" && typeof p.name === "string" && isFinite(p.lat) && isFinite(p.lon);
        }).map(function (p) { return { id: p.id, name: p.name, lat: +p.lat, lon: +p.lon, mine: true }; });
      } catch (e) { return []; }
    })();
    function storeSaved() {
      lsSet(SAVED_KEY, JSON.stringify(SAVED.map(function (p) { return { id: p.id, name: p.name, lat: p.lat, lon: p.lon }; })));
    }
    function allPlaces() { return PLACES.concat(SAVED); }
    function findPlace(id) { var all = allPlaces(); for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; }
    /* About a kilometre: plenty for a forecast, and it keeps an exact spot private. */
    function round2(v) { return Math.round(v * 100) / 100; }

    var saved = lsGet("wxPlace");
    var S = {
      place: findPlace(saved) ? saved : "west",   /* one of the six, one of mine, or "pt" for S.pt */
      compare: false,
      today: isoDay(kNow()),
      day: 0, from: 16, to: 8, toDay: 1, quick: null, clamped: false,
      data: null, err: false, loadedAt: 0, editing: null,
      pt: null,   /* { kind: "me" | "search" | "map", name, lat, lon, data, err } */
      locating: false,
      view: "check", overlay: "rain", mapSrc: ""
    };
    S.country = countryOf(findPlace(S.place));   /* which country's places show */
    S.cmp = S.country;                            /* what «قارن» compares: kw, sa or all */

    /* ---------- the time controls ---------- */
    function dayWord(i) { return i === 0 ? "اليوم" : i === 1 ? "باجر" : WX.dayName(addDays(S.today, i)); }
    function dayWordIso(iso) { return dayWord(daysBetween(S.today, iso.slice(0, 10))); }
    function dayOption(i) {
      var iso = addDays(S.today, i), d = new Date(iso + "T00:00:00Z"), dn = WX.dayName(iso);
      if (i === 0) return "اليوم، " + dn;
      if (i === 1) return "باجر، " + dn;
      return dn + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()];
    }
    function fillSelects() {
      var day = $("day");
      day.innerHTML = "";
      for (var i = 0; i < DAYS_AHEAD; i++) day.add(new Option(dayOption(i), String(i)));
      ["from", "to"].forEach(function (id) {
        var sel = $(id);
        if (sel.options.length) return;
        for (var h = 0; h < 24; h++) sel.add(new Option(WX.hourLabel(h), String(h)));
      });
    }
    function hoursWord(n) { return n === 1 ? "ساعة وحدة" : n === 2 ? "ساعتين" : n <= 10 ? n + " ساعات" : n + " ساعة"; }
    /* A point in time as people say it; the small hours belong to the night before. */
    function at(dayIdx, h) {
      return dayWord(h < 4 ? dayIdx - 1 : dayIdx) + " " + WX.hourLabel(h);
    }
    function spanText(long) {
      var now = kNow();
      var start = S.day === 0 && S.from === now.getUTCHours() && S.today === isoDay(now) ? "الحين" : at(S.day, S.from);
      var end = S.toDay === 0 || (S.toDay === 1 && S.to < 4) ? WX.hourLabel(S.to) : at(S.day + S.toDay, S.to);
      var t = "من " + start + " لين " + end;
      if (!long) return t;
      var nights = S.toDay + (S.from === 0 ? 1 : 0);   /* midnights inside the stretch */
      var size = nights >= 2 ? WX.nightsWord(nights) : hoursWord(S.toDay * 24 + S.to - S.from);
      return "يعني " + t + "، " + size + "." + (S.clamped ? " التوقع يوصل لين هني بس." : "");
    }
    function syncWhen() {
      $("day").value = String(S.day);
      $("from").value = String(S.from);
      $("to").value = String(S.to);
      var td = $("toDay");
      td.innerHTML = "";
      for (var k = 0; S.day + k < DAYS_AHEAD; k++) td.add(new Option(dayOption(S.day + k), String(k)));
      td.value = String(S.toDay);
      each(document.querySelectorAll("#wx-quick button"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-q") === S.quick)); });
      $("span").textContent = spanText(true);
    }
    /* The end must come after the start (a night carries into the next day), and inside the 16 days. */
    function fixEnd() {
      if (S.toDay === 0 && S.to <= S.from) S.toDay = 1;
      S.clamped = false;
      if ((S.day + S.toDay) * 24 + S.to > DAYS_AHEAD * 24 - 1) {
        S.toDay = DAYS_AHEAD - 1 - S.day;
        S.to = 23;
        if (S.toDay === 0 && S.from > 21) S.from = 21;
        S.clamped = true;
      }
    }
    function preset(q, quiet) {
      var now = kNow(), h = now.getUTCHours(), dow = now.getUTCDay();
      if (q === "now") {
        /* «الحين»: this hour and the two after it. */
        S.day = 0; S.from = h;
        if (h <= 21) { S.toDay = 0; S.to = h + 2; } else { S.toDay = 1; S.to = h - 22; }
      } else if (q === "tonight") {
        if (h < 6) { S.day = 0; S.from = h; S.toDay = 0; S.to = 8; }
        else { S.day = 0; S.from = Math.max(16, h); S.toDay = 1; S.to = 8; }
      } else if (q === "tomorrow") {
        S.day = 1; S.from = 16; S.toDay = 1; S.to = 8;
      } else if (q === "weekend") {
        /* Thursday 4 العصر لين Saturday 12 الظهر; when we are already in it, from now. */
        var inside = (dow === 4 && h >= 16) || dow === 5 || (dow === 6 && h < 12);
        if (inside) { S.day = 0; S.from = h; S.toDay = 6 - dow; S.to = 12; }
        else { S.day = (4 - dow + 7) % 7; S.from = 16; S.toDay = 2; S.to = 12; }
      }
      S.quick = q;
      fixEnd();
      if (!quiet) { syncWhen(); render(); }
    }
    function onWhen() { S.quick = null; fixEnd(); syncWhen(); render(); }

    /* ---------- data ---------- */
    function getJSON(url) {
      var ctl = typeof AbortController === "function" ? new AbortController() : null;
      var timer = ctl ? setTimeout(function () { ctl.abort(); }, 20000) : 0;
      return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) {
        clearTimeout(timer);
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }, function (e) { clearTimeout(timer); throw e; });
    }
    function load(pts) {
      var q = "latitude=" + pts.map(function (p) { return p.lat; }).join(",") +
        "&longitude=" + pts.map(function (p) { return p.lon; }).join(",") + "&timezone=Asia%2FKuwait";
      var f = getJSON("https://api.open-meteo.com/v1/forecast?" + q + "&hourly=" + HOURLY + "&wind_speed_unit=kmh&forecast_days=" + DAYS_AHEAD +
        "&models=" + MODELS.map(function (m) { return m[0]; }).join(","));
      var a = getJSON("https://air-quality-api.open-meteo.com/v1/air-quality?" + q + "&hourly=dust&forecast_days=7").catch(function () { return null; });
      return Promise.all([f, a]).then(function (res) {
        var fs = [].concat(res[0]), as = res[1] ? [].concat(res[1]) : [];
        return fs.map(function (x, i) { return merge(x, as[i]); });
      });
    }
    function mean(hs, k) {
      var sum = 0, n = 0;
      hs.forEach(function (h) { if (h[k] !== null) { sum += h[k]; n++; } });
      return n ? sum / n : null;
    }
    function meanDir(hs) {
      var x = 0, y = 0;
      hs.forEach(function (h) {
        if (h.dir === null || h.wind === null) return;
        x += h.wind * Math.sin(h.dir * Math.PI / 180);
        y += h.wind * Math.cos(h.dir * Math.PI / 180);
      });
      return x || y ? (Math.atan2(x, y) * 180 / Math.PI + 360) % 360 : null;
    }
    /* One place: each model's own hours, and the hours of the models averaged. */
    function merge(f, a) {
      var H = f.hourly, dust = {}, models = {};
      if (a && a.hourly && a.hourly.dust) a.hourly.time.forEach(function (t, i) { dust[t] = a.hourly.dust[i]; });
      var have = MODELS.filter(function (m) { return H[VARS.wind + "_" + m[0]]; });
      (have.length ? have : [["", ""]]).forEach(function (m) {
        var suffix = m[0] ? "_" + m[0] : "";
        if (!H[VARS.wind + suffix]) return;
        models[m[0] || "best"] = H.time.map(function (t, i) {
          var h = { time: t, dust: dust[t] == null ? null : dust[t] };
          Object.keys(VARS).forEach(function (k) {
            var col = H[VARS[k] + suffix];
            h[k] = col && col[i] != null ? col[i] : null;
          });
          return h;
        });
      });
      var ids = Object.keys(models);
      var hours = H.time.map(function (t, i) {
        var hs = ids.map(function (id) { return models[id][i]; }).filter(function (h) { return h.wind !== null; });
        var h = { time: t, dust: dust[t] == null ? null : dust[t], dir: meanDir(hs) };
        ["temp", "dew", "rain", "chance", "wind", "gust", "vis", "cloud"].forEach(function (k) { h[k] = mean(hs, k); });
        /* Thunder or fog only when most of the models see it. */
        var codes = hs.map(function (x) { return x.code; }).filter(function (c) { return c !== null; });
        var thunder = codes.filter(function (c) { return c >= 95; }).length;
        var fog = codes.filter(function (c) { return c === 45 || c === 48; }).length;
        h.code = !codes.length ? null : thunder * 2 >= codes.length ? 95 : fog * 2 >= codes.length ? 45 : 1;
        return h;
      });
      return { hours: hours, models: models };
    }
    function clock(d) {
      var m = d.getUTCMinutes();
      return WX.hourLabel(d.getUTCHours()).replace(/^\d+/, function (n) { return n + ":" + (m < 10 ? "0" : "") + m; });
    }
    function loadFixed() {
      S.err = false;
      if (!S.data) render();
      var places = allPlaces();
      return load(places).then(function (all) {
        var data = {};
        places.forEach(function (p, i) { data[p.id] = all[i]; });
        /* A place saved while this was loading keeps the forecast it already has. */
        allPlaces().forEach(function (p) { if (!data[p.id] && S.data && S.data[p.id]) data[p.id] = S.data[p.id]; });
        S.data = data;
        S.loadedAt = Date.now();
        var first = all[0].hours[0].time.slice(0, 10);
        if (first !== S.today) { S.today = first; fillSelects(); syncWhen(); }
        $("updated").textContent = "آخر تحديث: " + clock(kNow());
        $("refresh").hidden = false;
        render();
      }, function () {
        /* A failed refresh keeps the numbers already on screen. */
        if (S.data) toast("ما قدرنا نحدّث. شيك على النت وجرب مرة ثانية.");
        else { S.err = true; render(); }
      });
    }
    /* The extra point: my location, a place found by name, or a spot picked on the map. */
    function loadPt(keep) {
      var pt = S.pt;
      pt.err = false;
      if (keep !== true) { pt.data = null; render(); }
      return load([pt]).then(function (r) {
        if (S.pt !== pt) return;
        pt.data = r[0];
        render();
      }, function () {
        if (S.pt !== pt) return;
        if (keep === true && pt.data) toast("ما قدرنا نحدّث. شيك على النت وجرب مرة ثانية.");
        else { pt.err = true; render(); }
      });
    }
    function usePoint(pt) {
      S.editing = null;
      S.pt = pt;
      S.compare = false;
      S.place = "pt";
      loadPt();
      mapUpdate();
    }
    function refresh() {
      var today = isoDay(kNow());
      if (today !== S.today) {
        S.day = Math.max(0, S.day - daysBetween(S.today, today));
        S.today = today;
        fillSelects();
        if (S.quick) preset(S.quick, true); else fixEnd();
        syncWhen();
      }
      loadFixed();
      if (S.place === "pt" && S.pt) loadPt(true);
    }

    /* ---------- rating and drawing ---------- */
    function analyse(data) {
      var hours = data.hours;
      var a = S.day * 24 + S.from, b = Math.min(hours.length - 1, (S.day + S.toDay) * 24 + S.to);
      var slice = hours.slice(a, b + 1);
      if (!slice.length) return null;
      var rated = slice.map(WX.rateHour);
      var o = WX.judge(slice, rated, dayWordIso);
      o.det = WX.details(slice, dayWordIso);
      o.slice = slice;
      o.rated = rated;
      /* What each model says on its own, when it covers these hours. */
      o.models = [];
      MODELS.forEach(function (m) {
        var hs = data.models[m[0]];
        if (!hs) return;
        var part = hs.slice(a, b + 1);
        if (part.filter(function (h) { return h.wind !== null; }).length < part.length * 0.8) return;
        var j = WX.judge(part, part.map(WX.rateHour), dayWordIso);
        o.models.push({ name: m[1], level: j.level, cls: j.cls });
      });
      return o;
    }
    /* The page tint and the phone's bar colour follow the verdict, only while the view is shown. */
    var shown = null, active = false, metas = null;
    function paint() {
      if (!active) return;
      var none = shown === null || shown === undefined;
      document.body.setAttribute("data-level", none ? "" : String(shown));
      setBar(none ? 5 : shown);
    }
    /* The phone's bar colour: the tint, or the page colour (index 5) for light or dark. */
    function setBar(i) {
      if (!metas) metas = document.querySelectorAll('meta[name="theme-color"]');
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      Array.prototype.forEach.call(metas, function (m) { m.setAttribute("content", TINT[dark ? "dark" : "light"][i]); });
    }
    function tint(level) { shown = level; paint(); }
    function activate() {
      active = true;
      paint();
      if (S.loadedAt && Date.now() - S.loadedAt > STALE_MS) refresh();
      mapUpdate();
    }
    function deactivate() {
      active = false;
      document.body.removeAttribute("data-level");
      setBar(5);
    }
    /* How sure: by how far ahead it is, one step lower when the models disagree. */
    function confHTML(o) {
      var c = CONF.indexOf(WX.confidence(S.day)), ms = o.models || [];
      var agree = ms.every(function (m) { return m.cls === ms[0].cls; });
      if (ms.length >= 2 && !agree) c = Math.min(2, c + 1);
      var said = ms.length < 2 ? "" : agree ? (ms.length === 3 ? " النماذج الثلاثة متفقة." : " النموذجين متفقين.") :
        " النماذج مختلفة: " + ms.map(function (m) { return m.name + " " + WX.LABELS[m.level]; }).join("، و") + ".";
      /* «Check again two days before» only means something when it is further off than that. */
      var more = c === 0 || S.day <= 2 ? "" : c === 1 ? " شيك عليه مرة ثانية قبلها بيومين." : " خذه كفكرة وشيك عليه قبلها بيومين.";
      return '<p class="conf">دقة التوقع: <b>' + CONF[c] + "</b>." + said + more + "</p>";
    }
    function rnd(v) { return v === null || v === undefined ? "؟" : Math.round(v); }
    function dustShort(v) { return v >= WX.T.dustRed ? "كثيف" : v >= WX.T.dustYellow ? "متوسط" : v >= WX.T.dustLight ? "خفيف" : "ما فيه"; }
    function hourInfo(h, r) {
      var p = [];
      if (h.wind !== null) p.push("الهوا " + rnd(h.wind) + " كيلو بالساعة" + (h.dir !== null ? " " + WX.dirName(h.dir) : ""));
      if (h.gust !== null) p.push("الهبات " + rnd(h.gust));
      if (h.temp !== null) p.push("الحرارة " + WX.degrees(rnd(h.temp)));
      if (h.code !== null && h.code >= 95) p.push("رعد");
      if (h.rain !== null && h.rain >= 0.1) p.push("مطر " + Math.round(h.rain * 10) / 10 + " ملم");
      else if (h.chance !== null) p.push("احتمال المطر " + rnd(h.chance) + " بالمية");
      if (h.cloud !== null) p.push("الغيوم " + rnd(h.cloud) + " بالمية");
      if (h.dust !== null) p.push("الغبار " + dustShort(h.dust));
      return WX.timeLabel(h.time, true, dayWordIso) + ": " + WX.LABELS[r.level] + ". " + p.join("، ") + ".";
    }
    function cells(o) {
      /* A day name sits over the first hour of each day; it is dropped when the next one is too
         close to fit (a stretch that starts at 11 بالليل). */
      var marks = [];
      o.slice.forEach(function (h, i) { if (i === 0 || WX.ownDay(h.time) !== WX.ownDay(o.slice[i - 1].time)) marks.push(i); });
      var show = {};
      marks.forEach(function (i, k) { if (k + 1 >= marks.length || marks[k + 1] - i >= 4) show[i] = true; });
      return o.slice.map(function (h, i) {
        var hr = +h.time.slice(11, 13), lv = o.rated[i].level;
        var top = show[i] ? dayWordIso(WX.ownDay(h.time)) : "";
        return '<button type="button" class="cell" data-i="' + i + '" data-l="' + lv + '" aria-pressed="false" aria-label="' +
          esc(WX.timeLabel(h.time, true, dayWordIso) + "، " + WX.LABELS[lv]) + '"><span class="cday" aria-hidden="true">' + esc(top) +
          '</span><b aria-hidden="true">' + rnd(h.wind) + '</b><span class="chr" aria-hidden="true">' + (hr % 12 || 12) + "</span></button>";
      }).join("");
    }
    function render() {
      if (S.place === "pt" ? !S.pt : !findPlace(S.place)) S.place = "west";
      syncPlaces();
      syncBar();
      var out = $("out"), pt = !S.compare && S.place === "pt" ? S.pt : null;
      if (pt ? pt.err : S.err) return showError(out, !!pt);
      var data = S.compare ? S.data : pt ? pt.data : S.data && S.data[S.place];
      if (!data) { tint(null); out.innerHTML = LOADING; return; }
      if (S.compare) renderCompare(out);
      else renderOne(out, data, pt ? pt.name : findPlace(S.place).name);
    }
    function showError(out, isPt) {
      tint(null);
      out.innerHTML = '<div class="card"><p class="note">ما قدرنا نجيب حالة الجو. شيك على النت وجرب مرة ثانية.</p>' +
        '<button type="button" id="wx-retry">جرب مرة ثانية</button></div>';
      $("retry").addEventListener("click", function () { if (isPt) loadPt(); else loadFixed(); });
    }
    function nightsHTML(o) {
      return '<div class="card"><h2>ليلة بليلة</h2><ol class="rank nights">' + o.nights.map(function (x) {
        var far = daysBetween(S.today, x.start.slice(0, 10)) > 7;
        return '<li><span class="dot" data-l="' + x.level + '"></span><span class="rtext"><span class="rname">' + esc(x.label) +
          '</span><span class="rwhy">' + esc((far ? "بعيد، خذه كفكرة. " : "") + x.reasons.join(" ")) + '</span></span><span class="rscore">' +
          WX.LABELS[x.level] + "<br><b>" + x.score + "</b></span></li>";
      }).join("") + "</ol></div>";
    }
    function renderOne(out, data, name) {
      var o = analyse(data);
      if (!o) { tint(null); out.innerHTML = '<div class="card"><p class="note">ما فيه توقع لهالوقت.</p></div>'; return; }
      tint(o.level);
      out.innerHTML =
        '<div class="card verdict">' +
          '<p class="vwhere">' + esc(name) + "، " + esc(spanText(false)) + "</p>" +
          '<div class="vhead"><strong class="vlabel">' + WX.LABELS[o.level] + '</strong><span class="vscore">' + o.score + " <small>من 10</small></span></div>" +
          '<ul class="reasons">' + o.reasons.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" +
          o.det.tips.map(function (t) { return '<p class="tip">' + esc(t) + "</p>"; }).join("") +
          confHTML(o) +
        "</div>" +
        (o.nights ? nightsHTML(o) : "") +
        '<div class="card"><h2>التفاصيل</h2><dl class="rows">' +
          o.det.rows.map(function (r) { return "<dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd>"; }).join("") +
        "</dl></div>" +
        '<div class="card"><h2>ساعة بساعة</h2><div class="strip" id="wx-strip" role="group" aria-label="ساعة بساعة">' + cells(o) + "</div>" +
          '<p class="note hourinfo" id="wx-hourInfo">' + HOUR_HINT + "</p></div>";
      $("strip").addEventListener("click", function (e) {
        var b = e.target.closest(".cell");
        if (!b) return;
        var i = +b.getAttribute("data-i");
        each(this.querySelectorAll(".cell"), function (c) { c.setAttribute("aria-pressed", String(c === b)); });
        $("hourInfo").textContent = hourInfo(o.slice[i], o.rated[i]);
      });
    }
    function renderCompare(out) {
      var list = [];
      allPlaces().forEach(function (p) {
        if (S.cmp !== "all" && countryOf(p) !== S.cmp) return;
        var d = S.data[p.id], o = d && analyse(d);
        if (o) list.push({ p: p, o: o });
      });
      var scope = '<div class="scope" id="wx-scope" role="group" aria-label="قارن">' + ["kw", "sa", "all"].map(function (c) {
        return '<button type="button" data-c="' + c + '" aria-pressed="' + (S.cmp === c) + '">' + COUNTRY[c] + "</button>";
      }).join("") + "</div>";
      if (!list.length) { tint(null); out.innerHTML = '<div class="card">' + scope + '<p class="note">ما فيه توقع لهالوقت.</p></div>'; bindScope(); return; }
      list.sort(function (x, y) { return x.o.level - y.o.level || y.o.score - x.o.score; });
      var best = list[0];
      tint(best.o.level);
      var head = best.o.cls === WX.RED ? "كل الأماكن سيئة بهالوقت" : "أحسن مكان: " + best.p.name;
      out.innerHTML =
        '<div class="card verdict">' + scope +
          '<p class="vwhere">' + (S.cmp === "all" ? "الكويت والسعودية" : "مناطق " + COUNTRY[S.cmp]) + "، " + esc(spanText(false)) + "</p>" +
          '<strong class="vlabel small">' + esc(head) + "</strong>" +
          '<p class="vsub">' + WX.LABELS[best.o.level] + "، " + best.o.score + " من 10. " + esc(best.o.reasons[0]) + "</p>" +
          confHTML(best.o) +
        "</div>" +
        '<div class="card"><h2>الترتيب</h2><ol class="rank" id="wx-rank">' +
          list.map(function (x) {
            return '<li><button type="button" data-id="' + x.p.id + '"><span class="dot" data-l="' + x.o.level + '"></span>' +
              '<span class="rtext"><span class="rname">' + esc(x.p.name) + '</span><span class="rwhy">' + esc(x.o.reasons[0]) + "</span></span>" +
              '<span class="rscore">' + WX.LABELS[x.o.level] + "<br><b>" + x.o.score + "</b></span></button></li>";
          }).join("") +
        '</ol><p class="note">اضغط على أي مكان تشوف تفاصيله.</p></div>';
      $("rank").addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (!b) return;
        choosePlace(b.getAttribute("data-id"));
        showOut();
      });
      bindScope();
    }
    function bindScope() {
      $("scope").addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (!b) return;
        S.cmp = b.getAttribute("data-c");
        if (S.cmp !== "all" && S.cmp !== S.country) { S.country = S.cmp; buildPlaces(); }
        render();
        mapUpdate();
      });
    }
    function showOut() { $("out").scrollIntoView({ behavior: "smooth", block: "start" }); }

    /* ---------- places ---------- */
    var MARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 4h10v16l-5-4-5 4z"/></svg>';
    function buildPlaces() {
      $("places").innerHTML = allPlaces().filter(function (p) { return countryOf(p) === S.country; }).map(function (p) {
        return '<button type="button" data-id="' + esc(p.id) + '"' + (p.mine ? ' class="mine"' : "") + ">" +
          (p.mine ? MARK : "") + "<span>" + esc(p.name) + "</span></button>";
      }).join("");
      syncPlaces();
    }
    /* Under the places: save the point he is on, or rename or remove one of his places. */
    function syncBar() {
      var bar = $("placeBar");
      if (S.editing) return;   /* leave an open form alone while he types */
      var mine = !S.compare && S.place !== "pt" ? findPlace(S.place) : null;
      var pt = !S.compare && S.place === "pt" ? S.pt : null;
      if (mine && !mine.mine) mine = null;
      if (!mine && !(pt && pt.data)) { bar.hidden = true; bar.innerHTML = ""; return; }
      bar.hidden = false;
      bar.innerHTML = mine ?
        '<span class="pb-name">' + MARK + esc(mine.name) + '</span><button type="button" data-a="rename">غيّر الاسم</button><button type="button" data-a="delete">امسحه</button>' :
        '<span class="pb-name">' + esc(pt.name) + '</span><button type="button" data-a="save">احفظ المكان</button>';
    }
    function nameForm(value) {
      $("placeBar").innerHTML = '<form class="pb-form" id="wx-nameForm"><input id="wx-nameIn" maxlength="30" autocomplete="off" enterkeyhint="done" aria-label="اسم المكان" value="' +
        esc(value) + '"><button type="submit" class="pb-ok">احفظ</button><button type="button" data-a="cancel">إلغاء</button></form>';
      var input = $("nameIn");
      input.focus();
      input.select();
    }
    function syncPlaces() {
      var pt = !S.compare && S.place === "pt" ? S.pt : null;
      each($("places").children, function (b) { b.setAttribute("aria-pressed", String(!S.compare && S.place === b.getAttribute("data-id"))); });
      $("meBtn").setAttribute("aria-pressed", String(!!pt && pt.kind === "me"));
      $("pickBtn").setAttribute("aria-pressed", String(!!pt && pt.kind === "map"));
      $("compareBtn").setAttribute("aria-pressed", String(S.compare));
      each($("ctry").children, function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-c") === S.country)); });
    }
    function choosePlace(id) {
      S.editing = null;
      var cp = countryOf(findPlace(id));
      if (cp !== S.country) { S.country = cp; buildPlaces(); }
      S.compare = false;
      S.place = id;
      lsSet("wxPlace", id);
      render();
      mapUpdate();
    }
    function locate() {
      if (S.locating) return;
      if (!navigator.geolocation) { toast("جهازك ما يقدر يحدد الموقع."); return; }
      var btn = $("meBtn");
      S.locating = true;
      btn.setAttribute("aria-busy", "true");
      $("meText").textContent = "ندور موقعك…";
      function done() { S.locating = false; btn.removeAttribute("aria-busy"); $("meText").textContent = "موقعي الحين"; }
      navigator.geolocation.getCurrentPosition(function (pos) {
        done();
        var lat = round2(pos.coords.latitude), lon = round2(pos.coords.longitude), p = S.pt;
        if (p && p.kind === "me" && p.lat === lat && p.lon === lon && p.data) {
          S.compare = false;
          S.place = "pt";
          render();
          mapUpdate();
        } else usePoint({ kind: "me", name: "موقعك", lat: lat, lon: lon });
      }, function (err) {
        done();
        toast(err && err.code === 1 ? "ما عطيت المتصفح إذن الموقع. فعّله من الإعدادات وجرب مرة ثانية." : "ما قدرنا نعرف موقعك. جرب مرة ثانية.");
      }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
    }

    /* ---------- find a place by name: OpenStreetMap, Kuwait and Saudi only ---------- */
    var lastOsm = 0, found = [];
    /* OpenStreetMap asks for one request a second at most. */
    function osm(path) {
      var wait = Math.max(0, lastOsm + 1100 - Date.now());
      lastOsm = Date.now() + wait;
      return new Promise(function (ok) { setTimeout(ok, wait); }).then(function () { return getJSON(OSM + path); });
    }
    function search(q) {
      var box = $("results");
      box.hidden = false;
      box.innerHTML = '<p class="note">ندور…</p>';
      osm("search?format=jsonv2&limit=6&countrycodes=kw,sa,ae,qa,bh,om,jo&accept-language=ar&q=" + encodeURIComponent(q)).then(function (list) {
        found = (list || []).map(function (x) {
          var parts = String(x.display_name || "").split(/\s*[,،]\s*/).filter(function (p) { return p && !/^[\d\s-]+$/.test(p); });
          var name = x.name || parts[0] || q;
          var rest = parts.slice(1).filter(function (p) { return p !== name; });
          return { name: name, where: rest.slice(-3).join("، "), lat: +x.lat, lon: +x.lon };
        }).filter(function (r) { return isFinite(r.lat) && isFinite(r.lon); });
        if (!found.length) { box.innerHTML = '<p class="note">ما لقيت مكان بهالاسم. جرب اسم ثاني، أو الصق إحداثية من خرايط قوقل.</p>'; return; }
        box.innerHTML = found.map(function (r, i) {
          return '<button type="button" data-i="' + i + '"><span class="rname">' + esc(r.name) + '</span><span class="rwhy">' + esc(r.where) + "</span></button>";
        }).join("");
      }, function () { box.innerHTML = '<p class="note">ما قدرنا ندور الحين. شيك على النت وجرب مرة ثانية.</p>'; });
    }

    /* ---------- pick a spot on a map ---------- */
    var leaflet = null, pick = { map: null, dot: null, at: null };
    function loadLeaflet() {
      if (leaflet) return leaflet;
      leaflet = new Promise(function (ok, bad) {
        var css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = BASE + "vendor/leaflet.css?v=1.9.4";
        document.head.appendChild(css);
        var js = document.createElement("script");
        js.src = BASE + "vendor/leaflet.js?v=1.9.4";
        js.onload = function () { ok(window.L); };
        js.onerror = function () { leaflet = null; bad(new Error("leaflet")); };
        document.head.appendChild(js);
      });
      return leaflet;
    }
    /* Where the page is now: the extra point, or one of the six. */
    function here() {
      if (S.place === "pt" && S.pt) return S.pt;
      return findPlace(S.place) || PLACES[0];
    }
    function openPicker() {
      $("picker").hidden = false;
      document.documentElement.classList.add("noscroll");
      pick.at = null;
      $("pickOk").disabled = true;
      $("pickHint").textContent = PICK_HINT;
      loadLeaflet().then(function (L) {
        var c = here();
        if (!pick.map) {
          pick.map = L.map($("pickMap"), { zoomControl: true }).setView([c.lat, c.lon], 8);
          pick.map.attributionControl.setPrefix("");
          L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 17, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          }).addTo(pick.map);
          pick.map.on("click", function (e) { setPick(L, e.latlng.wrap()); });
        } else pick.map.setView([c.lat, c.lon], 8);
        if (pick.dot) { pick.dot.remove(); pick.dot = null; }
        setTimeout(function () { pick.map.invalidateSize(); }, 50);
      }, function () {
        closePicker();
        toast("ما قدرنا نفتح الخريطة. شيك على النت وجرب مرة ثانية.");
      });
    }
    function setPick(L, ll) {
      pick.at = ll;
      if (pick.dot) pick.dot.setLatLng(ll);
      else pick.dot = L.circleMarker(ll, { radius: 10, color: "#FFFFFF", weight: 3, fillColor: "#C5372B", fillOpacity: 1 }).addTo(pick.map);
      $("pickOk").disabled = false;
      $("pickHint").textContent = "تمام. اضغط «اعتمد هالمكان»، أو اضغط على مكان ثاني.";
    }
    function closePicker() {
      $("picker").hidden = true;
      document.documentElement.classList.remove("noscroll");
    }
    function confirmPick() {
      if (!pick.at) return;
      var pt = { kind: "map", name: "نقطة على الخريطة", lat: round2(pick.at.lat), lon: round2(pick.at.lng) };
      closePicker();
      usePoint(pt);
      showOut();
      nameNear(pt);
    }
    /* Give a spot a name people know: the nearest village, or the area it is in. */
    function nameNear(pt) {
      osm("reverse?format=jsonv2&zoom=12&accept-language=ar&lat=" + pt.lat + "&lon=" + pt.lon).then(function (j) {
        var a = (j && j.address) || {};
        var near = a.village || a.town || a.city || a.hamlet || a.suburb;
        var area = a.county || a.state_district || a.state;
        var name = near ? "قرب " + near : area ? "بر " + area : "";
        if (!name || S.pt !== pt) return;
        pt.name = name;
        render();
        mapUpdate();
      }, function () {});
    }

    /* ---------- the weather map ---------- */
    function mapCenter() {
      if (S.compare) return S.cmp === "kw" ? { lat: 29.3, lon: 47.7, zoom: 7, marker: false, name: "الكويت" } :
        S.cmp === "sa" ? { lat: 26.9, lon: 43.6, zoom: 6, marker: false, name: "السعودية" } :
        { lat: 27.8, lon: 45.2, zoom: 5, marker: false, name: "الكويت والسعودية" };
      var c = here();
      return { lat: c.lat, lon: c.lon, zoom: 6, marker: true, name: c.name };
    }
    function mapUpdate() {
      if (S.view !== "map" || !active) return;
      var c = mapCenter();
      $("mapWhere").textContent = "الخريطة على " + c.name + ". تغيّر المكان من التوقع.";
      var src = "https://embed.windy.com/embed2.html?lat=" + c.lat + "&lon=" + c.lon + "&detailLat=" + c.lat + "&detailLon=" + c.lon +
        "&zoom=" + c.zoom + "&level=surface&overlay=" + S.overlay + "&product=ecmwf&menu=&message=&marker=" + (c.marker ? "true" : "") +
        "&calendar=now&pressure=&type=map&location=coordinates&detail=&metricWind=km%2Fh&metricTemp=%C2%B0C&radarRange=-1";
      if (src !== S.mapSrc) { S.mapSrc = src; $("map").src = src; }
    }
    function showView(v) {
      S.view = v;
      $("viewCheck").hidden = v !== "check";
      $("viewMap").hidden = v !== "map";
      $("tabCheck").setAttribute("aria-selected", String(v === "check"));
      $("tabMap").setAttribute("aria-selected", String(v === "map"));
      mapUpdate();
    }

    var toastTimer = 0;
    function toast(msg) {
      var t = $("toast");
      t.textContent = msg;
      t.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { t.hidden = true; }, 5000);
    }

    /* ---------- start ---------- */
    buildPlaces();
    $("placeBar").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-a]");
      if (!b) return;
      var a = b.getAttribute("data-a"), mine = findPlace(S.place);
      if (a === "save") {
        if (SAVED.length >= MAX_SAVED) { toast("وصلت للحد، " + MAX_SAVED + " مكان. امسح واحد عشان تحفظ غيره."); return; }
        S.editing = "save";
        nameForm(S.pt.name);
      } else if (a === "rename" && mine) {
        S.editing = "rename";
        nameForm(mine.name);
      } else if (a === "delete" && mine) {
        S.editing = "delete";
        this.innerHTML = '<span class="pb-name">تمسح «' + esc(mine.name) + '»؟</span><button type="button" data-a="really" class="pb-del">إي امسحه</button><button type="button" data-a="cancel">لا</button>';
      } else if (a === "really" && mine) {
        SAVED = SAVED.filter(function (p) { return p.id !== mine.id; });
        storeSaved();
        if (S.data) delete S.data[mine.id];
        S.editing = null;
        S.place = "west";
        lsSet("wxPlace", "west");
        buildPlaces();
        render();
        mapUpdate();
        toast("انمسح «" + mine.name + "».");
      } else if (a === "cancel") {
        S.editing = null;
        syncBar();
      }
    });
    $("placeBar").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("nameIn").value.replace(/\s+/g, " ").trim();
      if (S.editing === "save" && S.pt) {
        var pt = S.pt, p = { id: "s" + Date.now().toString(36), name: name || pt.name, lat: pt.lat, lon: pt.lon, mine: true };
        SAVED.push(p);
        storeSaved();
        S.data = S.data || {};
        S.data[p.id] = pt.data;
        S.editing = null;
        S.place = p.id;
        lsSet("wxPlace", p.id);
        S.country = countryOf(p);
        buildPlaces();
        render();
        mapUpdate();
        toast("انحفظ «" + p.name + "» بأماكنك.");
      } else if (S.editing === "rename") {
        var m = findPlace(S.place);
        if (name && m && m.mine) { m.name = name; storeSaved(); }
        S.editing = null;
        buildPlaces();
        render();
        mapUpdate();
      }
    });
    $("places").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) choosePlace(b.getAttribute("data-id")); });
    $("meBtn").addEventListener("click", locate);
    $("pickBtn").addEventListener("click", openPicker);
    $("pickClose").addEventListener("click", closePicker);
    $("pickOk").addEventListener("click", confirmPick);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("picker").hidden) closePicker(); });
    $("compareBtn").addEventListener("click", function () { S.editing = null; S.compare = !S.compare; S.cmp = S.country; render(); mapUpdate(); });
    $("ctry").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      S.country = b.getAttribute("data-c");
      if (S.compare) S.cmp = S.country;
      S.editing = null;
      buildPlaces();
      render();
      mapUpdate();
    });
    /* A point pasted from Google Maps: "27.5357537, 36.4295523", "(27.53, 36.42)", or a link with "@27.53,36.42". */
    function parseCoords(text) {
      var t = String(text || "").replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
        .replace(/،/g, ",").replace(/٫/g, ".");
      var m = t.match(/@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/) ||
        t.match(/(?:^|[^\d.\-])(-?\d{1,2}\.\d+)\s*[,\s]\s*(-?\d{1,3}\.\d+)(?![\d.])/);
      if (!m) return null;
      var lat = +m[1], lon = +m[2];
      return lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 ? { lat: lat, lon: lon } : null;
    }
    $("searchForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var q = $("q").value.trim();
      var c = parseCoords(q);
      if (c) {
        $("q").blur();
        $("results").hidden = true;
        var pt = { kind: "map", name: "نقطة", lat: round2(c.lat), lon: round2(c.lon) };
        usePoint(pt);
        showOut();
        nameNear(pt);
        return;
      }
      if (q.length < 2) { toast("اكتب اسم المكان أول."); return; }
      $("q").blur();
      search(q);
    });
    $("results").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      var r = found[+b.getAttribute("data-i")];
      $("results").hidden = true;
      usePoint({ kind: "search", name: r.name, lat: round2(r.lat), lon: round2(r.lon) });
      showOut();
    });
    $("quick").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) preset(b.getAttribute("data-q")); });
    $("day").addEventListener("change", function () { S.day = +this.value; onWhen(); });
    $("from").addEventListener("change", function () { S.from = +this.value; onWhen(); });
    $("to").addEventListener("change", function () { S.to = +this.value; onWhen(); });
    $("toDay").addEventListener("change", function () { S.toDay = +this.value; onWhen(); });
    $("tabCheck").addEventListener("click", function () { showView("check"); });
    $("tabMap").addEventListener("click", function () { showView("map"); });
    $("layers").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      S.overlay = b.getAttribute("data-o");
      each(this.children, function (c) { c.setAttribute("aria-pressed", String(c === b)); });
      mapUpdate();
    });
    $("refresh").addEventListener("click", refresh);
    document.addEventListener("visibilitychange", function () {
      if (active && document.visibilityState === "visible" && S.loadedAt && Date.now() - S.loadedAt > STALE_MS) refresh();
    });

    fillSelects();
    preset("tonight", true);
    /* Opened from «خطط حق رحلتك» for one stop: ?lat=&lon=&name=&from=YYYY-MM-DD&nights=. It shows
       that spot from the evening they get there to noon on the day they leave, or the daytime for a
       stop with no night. */
    var asked = (function () {
      try {
        var q = new URLSearchParams(window.location.search);
        var lat = parseFloat(q.get("lat")), lon = parseFloat(q.get("lon"));
        if (!(lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180)) return null;
        return { lat: round2(lat), lon: round2(lon), name: String(q.get("name") || "").slice(0, 40) || "نقطة",
          from: /^\d{4}-\d{2}-\d{2}$/.test(q.get("from") || "") ? q.get("from") : null,
          nights: Math.max(0, Math.min(15, parseInt(q.get("nights"), 10) || 0)) };
      } catch (e) { return null; }
    })();
    if (asked) {
      var ahead = asked.from ? daysBetween(S.today, asked.from) : -1;
      if (ahead >= 0 && ahead < DAYS_AHEAD) {
        S.quick = null;
        S.day = ahead;
        if (asked.nights >= 1) { S.from = 16; S.toDay = asked.nights; S.to = 12; }
        else { S.from = 9; S.toDay = 0; S.to = 18; }
        fixEnd();
      }
    }
    syncWhen();
    loadFixed();
    if (asked) {
      usePoint({ kind: "search", name: asked.name, lat: asked.lat, lon: asked.lon });
    }

    return { activate: activate, deactivate: deactivate };
  }

  var api = null;
  window.WXApp = {
    mount: function (root) { if (!api) api = mount(root); return window.WXApp; },
    activate: function () { if (api) api.activate(); },
    deactivate: function () { if (api) api.deactivate(); }
  };
})();
