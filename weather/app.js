/* The weather view: the forecast for a place and a time, rated for a kashta, with the map.
   Used on its own page (weather/index.html) and as the «حالة الجو» tab of the main page.
   WXApp.mount(root) builds it inside root; activate() and deactivate() switch the page tint
   on and off when the view is shown or hidden. Needs rate.js loaded first, and app.css. */
(function () {
  "use strict";
  /* Where this file lives, so the map library loads from here on any page. */
  var BASE = ((document.currentScript && document.currentScript.src) || "").replace(/[^/]*$/, "");
  var TEMPLATE = "  <div class=\"wx-tabs\" role=\"tablist\" aria-label=\"حالة الجو\">\n    <button type=\"button\" class=\"wx-tab\" role=\"tab\" id=\"wx-tabCheck\" aria-controls=\"wx-viewCheck\" aria-selected=\"true\">التوقع</button>\n    <button type=\"button\" class=\"wx-tab\" role=\"tab\" id=\"wx-tabMap\" aria-controls=\"wx-viewMap\" aria-selected=\"false\">الخريطة</button>\n  </div>\n<div id=\"wx-viewCheck\" class=\"view\" role=\"tabpanel\" aria-labelledby=\"wx-tabCheck\">\n  <div class=\"sum\" id=\"wx-sum\"><span class=\"sum-ic\" id=\"wx-sumIc\" aria-hidden=\"true\"></span><div class=\"sum-txt\" aria-live=\"polite\"><p class=\"sum-l\">وين بتكشت؟</p><p class=\"sum-t\" id=\"wx-sumText\"></p><p class=\"sum-w\" id=\"wx-sumWhen\"></p></div><button type=\"button\" class=\"sum-b\" id=\"wx-change\" aria-expanded=\"false\" aria-controls=\"wx-form\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z\"/><circle cx=\"12\" cy=\"9.5\" r=\"2.5\"/></svg><span id=\"wx-changeText\">غيّر المكان أو الوقت</span></button></div>\n  <div class=\"card\" id=\"wx-form\" hidden>\n    <h2 class=\"mini\">وين؟</h2>\n    <span class=\"sel placesel\"><select id=\"wx-place\" aria-label=\"المكان\"></select></span>\n    <div class=\"acts\">\n      <button type=\"button\" id=\"wx-meBtn\" aria-pressed=\"false\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"12\" cy=\"12\" r=\"6.5\"/><circle cx=\"12\" cy=\"12\" r=\"2\" fill=\"currentColor\"/><path d=\"M12 2v3M12 19v3M2 12h3M19 12h3\"/></svg><span id=\"wx-meText\">موقعي الحين</span></button>\n      <button type=\"button\" id=\"wx-pickBtn\" aria-pressed=\"false\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z\"/><circle cx=\"12\" cy=\"9.5\" r=\"2.5\"/></svg><span>من الخريطة</span></button>\n      <button type=\"button\" id=\"wx-compareBtn\" aria-pressed=\"false\" aria-label=\"قارن المناطق\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M5 20V11M12 20V4M19 20v-6\"/></svg><span>قارن الكل</span></button>\n    </div>\n    <form class=\"search\" id=\"wx-searchForm\" role=\"search\">\n      <input type=\"search\" id=\"wx-q\" placeholder=\"اسم مكان أو إحداثية\" enterkeyhint=\"search\" autocomplete=\"off\" aria-label=\"اسم المكان\">\n      <button type=\"submit\">دوّر</button>\n    </form>\n    <div class=\"results\" id=\"wx-results\" hidden></div>\n    <div class=\"placebar\" id=\"wx-placeBar\" hidden></div>\n    <h2 class=\"mini\">متى؟</h2>\n    <div class=\"quick\" id=\"wx-quick\" role=\"group\" aria-label=\"وقت سريع\">\n      <button type=\"button\" data-q=\"now\" aria-pressed=\"false\">الحين</button><button type=\"button\" data-q=\"tonight\" aria-pressed=\"false\">الليلة</button>\n      <button type=\"button\" data-q=\"tomorrow\" aria-pressed=\"false\">باجر</button>\n      <button type=\"button\" data-q=\"weekend\" aria-pressed=\"false\">الويكند</button>\n    </div>\n    <div class=\"when\">\n      <span class=\"lab\" id=\"wx-labFrom\">من</span>\n      <span class=\"sel\"><select id=\"wx-day\" aria-labelledby=\"wx-labFrom\"></select></span>\n      <span class=\"sel\"><select id=\"wx-from\" aria-label=\"ساعة البداية\"></select></span>\n      <span class=\"lab\" id=\"wx-labTo\">لين</span>\n      <span class=\"sel\"><select id=\"wx-toDay\" aria-labelledby=\"wx-labTo\"></select></span>\n      <span class=\"sel\"><select id=\"wx-to\" aria-label=\"ساعة النهاية\"></select></span>\n    </div>\n    <p class=\"note\" id=\"wx-span\"></p>\n    <button type=\"button\" class=\"done\" id=\"wx-done\">تم</button>\n  </div>\n\n  <div id=\"wx-out\" class=\"view\" aria-live=\"polite\"></div>\n\n  <div class=\"card wt\" id=\"wx-watch\">\n    <div class=\"wt-head\"><h2>راقب الجو</h2><button type=\"button\" class=\"wt-add\" id=\"wx-wAdd\">+ أضف</button></div>\n    <div class=\"wt-list\" id=\"wx-wList\"></div>\n    <button type=\"button\" class=\"wt-plan\" id=\"wx-wPlan\" hidden>من خطتي</button>\n  </div>\n\n  <div class=\"foot\">\n    <p class=\"src\"><span id=\"wx-updated\"></span> <button type=\"button\" class=\"linkish\" id=\"wx-refresh\" hidden>حدّث</button></p>\n    <p class=\"src\">مصدر البيانات:</p>\n    <p class=\"src\" dir=\"ltr\" lang=\"en\"><a href=\"https://open-meteo.com/\" rel=\"noopener\">Open-Meteo</a> · <a href=\"https://atmosphere.copernicus.eu/\" rel=\"noopener\">Copernicus CAMS</a> · <a href=\"https://www.openstreetmap.org/copyright\" rel=\"noopener\">OpenStreetMap</a></p>\n  </div>\n</div>\n\n<section id=\"wx-viewMap\" class=\"view\" role=\"tabpanel\" aria-labelledby=\"wx-tabMap\" hidden>\n  <div class=\"layers\" id=\"wx-layers\" role=\"group\" aria-label=\"طبقة الخريطة\">\n    <button type=\"button\" data-o=\"rain\" aria-pressed=\"true\">المطر والرعد</button>\n    <button type=\"button\" data-o=\"clouds\" aria-pressed=\"false\">الغيوم</button>\n    <button type=\"button\" data-o=\"wind\" aria-pressed=\"false\">الهوا</button>\n    <button type=\"button\" data-o=\"rate\" aria-pressed=\"false\">التقييم</button>\n  </div>\n  <p class=\"note\" id=\"wx-mapWhere\"></p>\n  <div class=\"mapbox\"><iframe id=\"wx-map\" title=\"خريطة المطر والغيوم\" referrerpolicy=\"strict-origin-when-cross-origin\" allowfullscreen></iframe><div class=\"rm\" id=\"wx-rate\" hidden><div class=\"rm-map\" dir=\"ltr\"></div><p class=\"rm-msg\" hidden></p></div></div>\n  <div class=\"rm-time\" id=\"wx-rateTime\" hidden></div>\n  <p class=\"rm-key\" id=\"wx-rateKey\" hidden><span><i class=\"k0\"></i>ممتاز جداً</span><span><i class=\"k1\"></i>ممتاز</span><span><i class=\"k2\"></i>نص ونص</span><span><i class=\"k3\"></i>غير مناسب</span><span><i class=\"k4\"></i>غير مناسب أبداً</span></p>\n  \n</section>\n<div class=\"picker\" id=\"wx-picker\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"wx-pickTitle\" hidden>\n<div class=\"pk-head\">\n  <h2 id=\"wx-pickTitle\">اختار مكان الكشتة</h2>\n  <button type=\"button\" class=\"pk-close\" id=\"wx-pickClose\" aria-label=\"سكّر الخريطة\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M6 6l12 12M18 6L6 18\"/></svg></button>\n</div>\n<div class=\"pk-map\" id=\"wx-pickMap\" dir=\"ltr\"></div>\n<div class=\"pk-foot\"><button type=\"button\" class=\"pk-ok\" id=\"wx-pickOk\" disabled>اعتمد هالمكان</button></div>\n</div>\n<div class=\"wt-dim\" id=\"wx-wDim\" hidden></div>\n<div class=\"wt-sheet\" id=\"wx-wSheet\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"wx-wTitle\" hidden>\n  <div class=\"wt-grab\" aria-hidden=\"true\"></div>\n  <h3 id=\"wx-wTitle\">راقب جو مكان</h3>\n  <label class=\"wt-lbl\" for=\"wx-wPlace\">وين؟</label>\n  <span class=\"sel placesel\"><select id=\"wx-wPlace\"></select></span>\n  <div class=\"wt-two\">\n    <div><label class=\"wt-lbl\" for=\"wx-wFrom\">من</label><input type=\"date\" id=\"wx-wFrom\"><p class=\"wt-dw\" id=\"wx-wFromW\"></p></div>\n    <div><label class=\"wt-lbl\" for=\"wx-wTo\">لين</label><input type=\"date\" id=\"wx-wTo\"><p class=\"wt-dw\" id=\"wx-wToW\"></p></div>\n  </div>\n  <p class=\"wt-err\" id=\"wx-wErr\" role=\"alert\" hidden></p>\n  <button type=\"button\" class=\"wt-main\" id=\"wx-wOk\">أضفه للمراقبة</button>\n  <div id=\"wx-wTrips\" hidden><p class=\"wt-or\">أو خذها من رحلة بخطتك</p><div class=\"wt-chips\" id=\"wx-wChips\"></div></div>\n  <button type=\"button\" class=\"linkish wt-cancel\" id=\"wx-wCancel\">إلغاء</button>\n</div>\n<div id=\"wx-toast\" class=\"toast\" role=\"status\" aria-live=\"polite\" hidden></div>\n";
  var LOADING = "<div class=\"card loading\" role=\"status\"><svg class=\"gear\" viewBox=\"0 0 100 100\" aria-hidden=\"true\" focusable=\"false\"><path fill=\"currentColor\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linejoin=\"round\" fill-rule=\"evenodd\" d=\"M41.9 14.92L43.88 6.43A44 44 0 0 1 56.12 6.43L58.1 14.92A36 36 0 0 1 69.08 19.47L76.48 14.86A44 44 0 0 1 85.14 23.52L80.53 30.92A36 36 0 0 1 85.08 41.9L93.57 43.88A44 44 0 0 1 93.57 56.12L85.08 58.1A36 36 0 0 1 80.53 69.08L85.14 76.48A44 44 0 0 1 76.48 85.14L69.08 80.53A36 36 0 0 1 58.1 85.08L56.12 93.57A44 44 0 0 1 43.88 93.57L41.9 85.08A36 36 0 0 1 30.92 80.53L23.52 85.14A44 44 0 0 1 14.86 76.48L19.47 69.08A36 36 0 0 1 14.92 58.1L6.43 56.12A44 44 0 0 1 6.43 43.88L14.92 41.9A36 36 0 0 1 19.47 30.92L14.86 23.52A44 44 0 0 1 23.52 14.86L30.92 19.47A36 36 0 0 1 41.9 14.92ZM65 50 A15 15 0 1 0 35 50 A15 15 0 1 0 65 50 Z\"/></svg><span>نشوف حالة الجو…</span></div>";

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

    var PLACES = window.WXData.PLACES;   /* the thirteen places, in data.js (the main page lists them too) */
    var COUNTRY = { kw: "الكويت", sa: "السعودية", all: "الكويت والسعودية" };
    /* Kuwait or Saudi for any point: a box around Kuwait, the rest counts as Saudi. */
    function countryOf(p) {
      if (!p) return "kw";
      if (p.country) return p.country;
      return p.lat >= 28.5 && p.lat <= 30.15 && p.lon >= 46.5 && p.lon <= 48.6 ? "kw" : "sa";
    }
    var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
    var D = window.WXData;
    var MODELS = D.MODELS, DAYS_AHEAD = D.DAYS_AHEAD, getJSON = D.getJSON, load = D.load;
    var CONF = ["عالية", "متوسطة", "ضعيفة"];
    var OSM = "https://nominatim.openstreetmap.org/";
    var STALE_MS = 30 * 60 * 1000;
    var HOUR_HINT = "الرقم بالمربع هو سرعة الهوا. اضغط على أي ساعة تشوف تفاصيلها.";
    var TINT = { light: ["#D6EFDD", "#E9F5EC", "#FAEFC9", "#FCE4CF", "#F7DDD9", "#F2F4EE"], dark: ["#0A2315", "#12261A", "#231C07", "#2A1B0B", "#2A1311", "#111614"] };

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }

    var kNow = D.kNow;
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
      locating: false, open: false,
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
      syncSum();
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
        /* The night: from 5 المغرب (or now) to 2 الفجر. */
        if (h < 2) { S.day = 0; S.from = h; S.toDay = 0; S.to = 2; }
        else { S.day = 0; S.from = Math.max(17, h); S.toDay = 1; S.to = 2; }
      } else if (q === "tomorrow") {
        S.day = 1; S.from = 17; S.toDay = 1; S.to = 2;
      } else if (typeof q === "object") {
        /* A night picked on the main page: from 5 المغرب (or now, tonight) to 2 الفجر. */
        S.day = q.day; S.from = q.day === 0 ? Math.max(17, h) : 17; S.toDay = 1; S.to = 2;
        /* «المطرة الياية» on the main page: the rain's own hours that day. */
        if (q.from !== undefined) { S.from = q.day === 0 ? Math.max(q.from, h) : q.from; S.toDay = q.toDay; S.to = q.to; }
        q = null;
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
    function onWhen() { S.gotTime = true; S.quick = null; fixEnd(); syncWhen(); render(); }

    /* ---------- the line on top: where and when, and «غيّر» (Abdullah, 9 Dec 2026) ----------
       The answer comes first. The inputs open only with «غيّر», and close again once a place or
       a time is picked; the hours (من and لين) can be set one after the other, so those leave them
       open, and «خلاص» closes them. */
    function whenShort() {
      if (S.quick === "tonight" && S.day === 0) return "الليلة من " + WX.hourLabel(S.from) + " لين " + WX.hourLabel(S.to);
      if (S.quick === "weekend") return "الويكند، " + spanText(false);
      return spanText(false);
    }
    function syncSum() {
      var where = S.locating && !(S.place === "pt" && S.pt) ? "ندور موقعك…" :
        S.compare ? "قارن " + COUNTRY[S.cmp] : S.place === "pt" && S.pt ? S.pt.name : (findPlace(S.place) || {}).name || "";
      $("sumText").textContent = where;
      $("sumWhen").textContent = whenShort();
      var me = S.locating || (S.place === "pt" && S.pt && S.pt.kind === "me");
      $("sumIc").innerHTML = me ? ICON_ME : ICON_PIN;
    }
    function setForm(open) {
      if (open && !S.open) { S.gotPlace = false; S.gotTime = false; }
      S.open = !!open;
      var was = !$("form").hidden;
      $("form").hidden = !S.open;
      /* While the inputs are open the card on top only repeats them, so it hides, and «خلاص»
         sits under «متى؟» (Abdullah, 11 Dec 2026). It comes back with the new choice. */
      $("sum").hidden = S.open;
      $("changeText").textContent = "غيّر المكان أو الوقت";
      $("change").setAttribute("aria-expanded", String(S.open));
      if (was && !S.open && document.activeElement && $("form").contains(document.activeElement)) $("change").focus();
    }
    /* Any place or time he chooses counts, so a late answer from the phone's location does not
       replace it. */
    var CHOSE = 0;
    /* The inputs stay open until he has picked both a place and a time (Abdullah, 9 Dec 2026:
       picking the place closed them before he could pick the time). The hour lists count as a
       time but never close them on their own, since «من» and «لين» are set one after the other. */
    function picked(what) {
      CHOSE++;
      if (what === "place") S.gotPlace = true;
      if (what === "time") S.gotTime = true;
      if (S.open && (!what || (S.gotPlace && S.gotTime))) setForm(false);
    }
    var ICON_ME = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';
    var ICON_PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';

    /* ---------- data ---------- */
    function clock(d) {
      var m = d.getUTCMinutes();
      return WX.hourLabel(d.getUTCHours()).replace(/^\d+/, function (n) { return n + ":" + (m < 10 ? "0" : "") + m; });
    }
    function loadFixed() {
      S.err = false;
      if (!S.data) render();
      var places = allPlaces();
      function got(all, at) {
        var data = {};
        S.old = at || 0;
        places.forEach(function (p, i) { data[p.id] = all[i]; });
        /* A place saved while this was loading keeps the forecast it already has. */
        allPlaces().forEach(function (p) { if (!data[p.id] && S.data && S.data[p.id]) data[p.id] = S.data[p.id]; });
        S.data = data;
        S.loadedAt = Date.now();
        var first = all[0].hours[0].time.slice(0, 10);
        if (first !== S.today) { S.today = first; fillSelects(); syncWhen(); }
        $("updated").textContent = "آخر تحديث: " + (at ? oldWhen(at) : clock(kNow()));
        $("refresh").hidden = false;
        render();
      }
      return load(places).then(function (all) { got(all, 0); }, function () {
        /* A failed refresh keeps the numbers already on screen. */
        if (S.data) { toast("ما قدرنا نحدّث. شيك على النت وجرب مرة ثانية."); return null; }
        return window.WXData.kept(places).then(function (k) {
          if (S.data) return;
          if (k) got(k.list, k.at); else { S.err = true; render(); }
        });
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
        pt.old = 0;
        render();
      }, function () {
        if (S.pt !== pt) return null;
        if (keep === true && pt.data) { toast("ما قدرنا نحدّث. شيك على النت وجرب مرة ثانية."); return null; }
        return window.WXData.kept([pt]).then(function (k) {
          if (S.pt !== pt) return;
          if (k) { pt.data = k.list[0]; pt.old = k.at; } else pt.err = true;
          render();
        });
      });
    }
    /* A forecast kept on the phone, shown without net: when it is from. */
    function oldWhen(at) {
      var d = new Date(at + 3 * 3600e3), iso = isoDay(d), n = daysBetween(iso, isoDay(kNow()));
      return (n === 0 ? "" : n === 1 ? "أمس " : WX.dayName(iso) + " ") + clock(d);
    }
    function oldNote() {
      var at = !S.compare && S.place === "pt" ? S.pt && S.pt.old : S.old;
      return at ? '<p class="note oldwx">ما فيه نت، وهذا آخر توقع عندك (' + esc(oldWhen(at)) + ").</p>" : "";
    }
    function usePoint(pt) {
      picked("place");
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
      loadWatch(true);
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
      /* Only the word shows; a tap opens what each model says (Abdullah, 11 Dec 2026). */
      var why = (said + more).trim();
      if (!why) return '<p class="conf">دقة التوقع: <b>' + CONF[c] + "</b></p>";
      return '<details class="conf"><summary>دقة التوقع: <b>' + CONF[c] + "</b></summary><p>" + why + "</p></details>";
    }
    /* One short plain line in place of the reasons list and the لحاف box (Abdullah, 11 Dec 2026):
       "هبات لين 29، غبار لين 8 بالليل، برد جيبوا لحاف". A trip of several nights keeps its two
       sentences (the nights list under it says the rest). */
    function briefHTML(o) {
      var parts = o.brief ? o.brief.slice() : null;
      if (parts && o.det.coldShort) parts.push(o.det.coldShort);
      var text = parts ? parts.join("، ") : o.reasons.join(" ");
      return '<p class="brief">' + esc(text) + "</p>";
    }
    function rnd(v) { return v === null || v === undefined ? "؟" : Math.round(v); }
    function dustShort(v) { return v >= WX.T.dustRed ? "كثيف" : v >= WX.T.dustYellow ? "متوسط" : v >= WX.T.dustLight ? "خفيف" : "ما فيه"; }
    /* «المحسوسة» under the temperature row (Abdullah, 10 Dec 2026), like the main page: only when
       it is two degrees or more off; three or more and it turns blue (colder) or orange (hotter). */
    function feelHTML(hs) {
      var t = [], a = [];
      hs.forEach(function (h) { if (h.temp !== null && h.feel != null) { t.push(h.temp); a.push(h.feel); } });
      if (!a.length) return "";
      var lo = Math.round(Math.min.apply(Math, a)), hi = Math.round(Math.max.apply(Math, a));
      var tlo = Math.round(Math.min.apply(Math, t)), thi = Math.round(Math.max.apply(Math, t));
      var d = Math.abs(lo - tlo) >= Math.abs(hi - thi) ? lo - tlo : hi - thi;
      if (Math.abs(d) <= 1) return "";
      var cls = d <= -3 ? " f-cold" : d >= 3 ? " f-hot" : "";
      return '<span class="feel">المحسوسة <b class="fv' + cls + '">' + (lo === hi ? lo : "من " + lo + " إلى " + hi) + "</b></span>";
    }
    /* «ساعة بساعة» counts to 24 (Abdullah, 23 Dec 2026: a bare 5 could be العصر or الفجر). The small
       hours go with the night before, so they say بالليل: «الجمعة بالليل الساعة 01:00». */
    function hour24(iso) {
      return dayWordIso(WX.ownDay(iso)) + (+iso.slice(11, 13) < 4 ? " بالليل" : "") + " الساعة " + iso.slice(11, 13) + ":00";
    }
    function hourInfo(h, r) {
      var p = [];
      if (h.wind !== null) p.push("الهوا " + rnd(h.wind) + " كيلو بالساعة" + (h.dir !== null ? " " + WX.dirName(h.dir) : ""));
      if (h.gust !== null) p.push("الهبات " + rnd(h.gust));
      if (h.temp !== null) p.push("الحرارة " + WX.degrees(rnd(h.temp)));
      if (h.temp !== null && h.feel != null && Math.abs(Math.round(h.feel) - Math.round(h.temp)) > 1) p.push("المحسوسة " + rnd(h.feel));
      if (h.code !== null && h.code >= 95) p.push("رعد");
      if (h.rain !== null && h.rain >= 0.1) p.push("مطر " + Math.round(h.rain * 10) / 10 + " ملم");
      else if (h.chance !== null) p.push("احتمال المطر " + rnd(h.chance) + " بالمية");
      if (h.cloud !== null) p.push("الغيوم " + rnd(h.cloud) + " بالمية");
      if (h.dust !== null) p.push("الغبار " + dustShort(h.dust));
      return hour24(h.time) + ": " + WX.LABELS[r.level] + ". " + p.join("، ") + ".";
    }
    /* The sky in pictures (weather/sky.js), when it is loaded. */
    function dayOf(h) { return WX.isDayHour(+h.time.slice(11, 13)); }
    function skyIcon(kind) { return window.Sky ? window.Sky.ICONS[kind] || "" : ""; }
    function rowMark(label, o) {
      var Sk = window.Sky;
      if (!Sk) return "";
      if (label === "الحرارة") return Sk.MARKS.temp;
      if (label === "الهوا") {
        var x = 0, y = 0;
        o.slice.forEach(function (h) { if (h.wind !== null && h.dir !== null) { x += h.wind * Math.sin(h.dir * Math.PI / 180); y += h.wind * Math.cos(h.dir * Math.PI / 180); } });
        var d = x || y ? Math.atan2(x, y) * 180 / Math.PI : null;
        /* Like the wind tile on the main page: the arrow goes the way the wind blows. */
        return d === null ? Sk.MARKS.wind : Sk.MARKS.wind.replace("<svg ", '<svg style="transform:rotate(' + Math.round(d + 180) + 'deg)" ');
      }
      if (label === "الغيوم") {
        var calm = o.slice.map(function (h) { return { cloud: h.cloud, time: h.time, code: null, rain: null, dust: null, vis: null, wind: null, gust: null }; });
        return Sk.ICONS[Sk.over(calm, dayOf)[0]];
      }
      if (label === "المطر") return Sk.MARKS.rain;
      if (label === "الغبار") return Sk.ICONS.dust;
      if (label === "الرطوبة") return Sk.MARKS.damp;
      return "";
    }
    function cells(o) {
      /* A day name sits over the first hour of each day; it is dropped when the next one is too
         close to fit (a stretch that starts at 11 بالليل). */
      var marks = [];
      o.slice.forEach(function (h, i) { if (i === 0 || WX.ownDay(h.time) !== WX.ownDay(o.slice[i - 1].time)) marks.push(i); });
      var show = {};
      marks.forEach(function (i, k) { if (k + 1 >= marks.length || marks[k + 1] - i >= 4) show[i] = true; });
      return o.slice.map(function (h, i) {
        var lv = o.rated[i].level;
        var top = show[i] ? dayWordIso(WX.ownDay(h.time)) : "";
        return '<button type="button" class="cell" data-i="' + i + '" data-l="' + lv + '" aria-pressed="false" aria-label="' +
          esc(hour24(h.time) + "، " + WX.LABELS[lv]) + '"><span class="cday" aria-hidden="true">' + esc(top) +
          '</span><span class="cic" aria-hidden="true">' + (window.Sky ? skyIcon(window.Sky.of(h, dayOf(h))[0]) : "") + '</span><b aria-hidden="true">' + rnd(h.wind) + '</b><span class="chr" aria-hidden="true">' + h.time.slice(11, 13) + "</span></button>";
      }).join("");
    }
    /* The score as shown: already to the nearest half (rate.js). */
    function out10(o) { return String(o.shown !== undefined ? o.shown : o.score); }
    function render() {
      if (S.place === "pt" ? !S.pt : !findPlace(S.place)) S.place = "west";
      syncPlaces();
      syncBar();
      syncSum();
      var out = $("out"), pt = !S.compare && S.place === "pt" ? S.pt : null, sp = here();
      if (sp && isFinite(sp.lat)) WX.place(sp.lat, sp.lon);
      if (pt ? pt.err : S.err) return showError(out, !!pt);
      var data = S.compare ? S.data : pt ? pt.data : S.data && S.data[S.place];
      if (!data) { tint(null); out.innerHTML = LOADING; return; }
      if (S.compare) renderCompare(out);
      else renderOne(out, data, pt ? pt.name : findPlace(S.place).name);
    }
    function showError(out, isPt) {
      tint(null);
      out.innerHTML = '<div class="card"><p class="note">ما قدرنا نشوف حالة الجو. شيك على النت وجرب مرة ثانية.</p>' +
        '<button type="button" id="wx-retry">جرب مرة ثانية</button></div>';
      $("retry").addEventListener("click", function () { if (isPt) loadPt(); else loadFixed(); });
    }
    function nightsHTML(o) {
      return '<div class="card"><h2>ليلة بليلة</h2><ol class="rank nights">' + o.nights.map(function (x) {
        var far = daysBetween(S.today, x.start.slice(0, 10)) > 7;
        return '<li><span class="dot" data-l="' + x.level + '"></span><span class="rtext"><span class="rname">' + esc(x.label) +
          '</span><span class="rwhy">' + esc((far ? "بعيد، خذه كفكرة. " : "") + x.reasons.join(" ")) + '</span></span><span class="rscore">' +
          WX.LABELS[x.level] + "<br><b>" + out10(x) + "</b><small> من 10</small></span></li>";
      }).join("") + "</ol></div>";
    }
    function renderOne(out, data, name) {
      var o = analyse(data);
      if (!o) { tint(null); out.innerHTML = '<div class="card"><p class="note">ما فيه توقع لهالوقت.</p></div>'; return; }
      tint(o.level);
      out.innerHTML = oldNote() +
        '<div class="card verdict">' +
          '<div class="vtop"><div class="vmain">' +
          '<p class="vwhere">' + esc(name) + "، " + esc(spanText(false)) + "</p>" +
          '<div class="vhead"><strong class="vlabel">' + WX.LABELS[o.level] + '</strong><span class="vscore">' + out10(o) + " <small>من 10</small></span></div>" +
          "</div>" + (window.Sky ? '<span class="vicon" title="' + esc(window.Sky.over(o.slice, dayOf)[1]) + '">' + skyIcon(window.Sky.over(o.slice, dayOf)[0]) + "</span>" : "") + "</div>" +
          briefHTML(o) +
          (o.det.severe ? '<p class="tip f-severe">' + esc(o.det.severe) + "</p>" : "") +
          o.det.tips.filter(function (t) { return t.indexOf("برد") !== 0; }).map(function (t) { return '<p class="tip">' + esc(t) + "</p>"; }).join("") +
          confHTML(o) +
        "</div>" +
        (o.nights ? nightsHTML(o) : "") +
        '<div class="card"><h2>التفاصيل</h2><dl class="rows">' +
          o.det.rows.map(function (r) {
            var m = rowMark(r[0], o), dd = "<dd>" + esc(r[1]) + (r[0] === "الحرارة" ? feelHTML(o.slice) : "") + "</dd>";
            return m ? '<dt class="ic">' + m + '<span class="vh">' + esc(r[0]) + "</span></dt>" + dd : "<dt>" + esc(r[0]) + "</dt>" + dd;
          }).join("") +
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
      var head = best.o.cls === WX.RED ? "كل الأماكن غير مناسبة بهالوقت" : "أحسن مكان: " + best.p.name;
      out.innerHTML =
        '<div class="card verdict">' + scope +
          '<p class="vwhere">' + (S.cmp === "all" ? "الكويت والسعودية" : "مناطق " + COUNTRY[S.cmp]) + "، " + esc(spanText(false)) + "</p>" +
          '<strong class="vlabel small">' + esc(head) + "</strong>" +
          '<p class="vsub">' + WX.LABELS[best.o.level] + "، " + out10(best.o) + " من 10. " + esc(best.o.reasons[0]) + "</p>" +
          confHTML(best.o) +
        "</div>" +
        '<div class="card"><h2>الترتيب</h2><ol class="rank" id="wx-rank">' +
          list.map(function (x) {
            return '<li><button type="button" data-id="' + x.p.id + '"><span class="dot" data-l="' + x.o.level + '"></span>' +
              '<span class="rtext"><span class="rname">' + esc(x.p.name) + '</span><span class="rwhy">' + esc(x.o.reasons[0]) + "</span></span>" +
              '<span class="rscore">' + WX.LABELS[x.o.level] + "<br><b>" + out10(x.o) + "</b><small> من 10</small></span></button></li>";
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
    /* One list for all places, by country, then his own; the point he is on (his location, a
       pick on the map, a search) sits on top while it is chosen. */
    function buildPlaces() {
      var group = function (label, list) {
        return list.length ? '<optgroup label="' + esc(label) + '">' + list.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + "</option>"; }).join("") + "</optgroup>" : "";
      };
      var top = "";
      if (S.compare) top = '<option value="cmp">قارن الكل</option>';
      else if (S.place === "pt" && S.pt) top = '<option value="pt">' + esc(S.pt.name || "موقعي") + "</option>";
      $("place").innerHTML = top +
        group(COUNTRY.kw, PLACES.filter(function (p) { return p.country === "kw"; })) +
        group(COUNTRY.sa, PLACES.filter(function (p) { return p.country === "sa"; })) +
        group("أماكني", SAVED);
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
      var want = S.compare ? "cmp" : S.place === "pt" ? "pt" : S.place;
      if (!$("place").querySelector('option[value="' + want + '"]')) { buildPlaces(); return; }
      if ($("place").value !== want) $("place").value = want;
      if (want !== "cmp" && $("place").querySelector('option[value="cmp"]')) { buildPlaces(); return; }
      if (want !== "pt" && $("place").querySelector('option[value="pt"]')) { buildPlaces(); return; }
      $("meBtn").setAttribute("aria-pressed", String(!!pt && pt.kind === "me"));
      $("pickBtn").setAttribute("aria-pressed", String(!!pt && pt.kind === "map"));
      $("compareBtn").setAttribute("aria-pressed", String(S.compare));

    }
    function choosePlace(id) {
      picked("place");
      S.editing = null;
      var cp = countryOf(findPlace(id));
      S.country = cp;
      S.compare = false;
      S.place = id;
      lsSet("wxPlace", id);
      render();
      mapUpdate();
    }
    function locate(auto) {
      if (S.locating) return;
      var at = CHOSE;
      if (!navigator.geolocation) { setForm(true); toast("جهازك ما يقدر يحدد الموقع."); return; }
      var btn = $("meBtn");
      S.locating = true;
      btn.setAttribute("aria-busy", "true");
      $("meText").textContent = "ندور موقعك…";
      syncSum();
      function done() { S.locating = false; btn.removeAttribute("aria-busy"); $("meText").textContent = "موقعي الحين"; syncSum(); }
      navigator.geolocation.getCurrentPosition(function (pos) {
        done();
        if (auto && CHOSE !== at) return;
        var lat = round2(pos.coords.latitude), lon = round2(pos.coords.longitude), p = S.pt;
        if (p && p.kind === "me" && p.lat === lat && p.lon === lon && p.data) {
          picked("place");
          S.compare = false;
          S.place = "pt";
          render();
          mapUpdate();
        } else usePoint({ kind: "me", name: "موقعك", lat: lat, lon: lon });
      }, function (err) {
        done();
        if (auto && CHOSE !== at) return;
        /* No location: the inputs open, to pick a place by hand. */
        setForm(true);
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
    /* «التقييم» (Abdullah, 11 Dec 2026): the rating over whatever is on the screen (Kuwait, Saudi…), on our own map
       (weather/ratemap.js, loaded the first time). */
    var rateMap = null, rateLoading = null;
    function rateUpdate(on) {
      $("map").hidden = on;
      $("rate").hidden = !on;
      $("rateKey").hidden = !on;
      $("rateTime").hidden = !on;
      $("mapWhere").hidden = on;
      $("map").parentNode.classList.toggle("rate", on);
      if (!on) return;
      if (rateMap) { rateMap.show(); return; }
      if (!rateLoading) rateLoading = loadLeaflet().then(function (L) {
        return new Promise(function (ok, bad) {
          if (window.WXRateMap) return ok(L);
          var js = document.createElement("script");
          js.src = BASE + "ratemap.js?v=5";
          js.onload = function () { ok(L); };
          js.onerror = function () { bad(new Error("ratemap")); };
          document.head.appendChild(js);
        });
      }).then(function (L) {
        rateMap = window.WXRateMap.create($("rate"), $("rateTime"), { L: L, osm: osm, dw: dayWordIso });
        if (S.view === "map" && S.overlay === "rate" && active) rateMap.show();
      }, function () {
        rateLoading = null;
        toast("ما قدرنا نفتح الخريطة. شيك على النت وجرب مرة ثانية.");
      });
    }
    function mapUpdate() {
      if (S.view !== "map" || !active) return;
      rateUpdate(S.overlay === "rate");
      if (S.overlay === "rate") return;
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

    /* ---------- «راقب الجو» (Abdullah, 9 Dec 2026) ----------
       A list under the forecast: a place and the days of a coming kashta, one coloured box for
       each evening, from 5 in the evening of the first day to 4 in the afternoon of the day they
       go home. The row takes the colour of its worst box, and says «تغيّر» when a box moved
       since he last opened it. Kept on this phone (kashta-wxwatch); a period that is over goes. */
    var WATCH_KEY = "kashta-wxwatch", MAX_WATCH = 20, W_START = 17, W_END = 16, W_NIGHTS = 14;
    var WATCH = (function () {
      try {
        var list = JSON.parse(lsGet(WATCH_KEY) || "[]"), ok = /^\d{4}-\d{2}-\d{2}$/;
        return (Array.isArray(list) ? list : []).filter(function (w) {
          return w && typeof w.name === "string" && isFinite(w.lat) && isFinite(w.lon) && ok.test(w.from) && ok.test(w.to) && w.to > w.from;
        }).map(function (w) {
          return { id: String(w.id || Math.random().toString(36).slice(2, 9)), name: w.name.slice(0, 40), lat: +w.lat, lon: +w.lon,
            pid: typeof w.pid === "string" ? w.pid : null, from: w.from, to: w.to, seen: Array.isArray(w.seen) ? w.seen : null };
        });
      } catch (e) { return []; }
    })();
    var WD = {}, WERR = false, wSeq = 0;
    function storeWatch() { lsSet(WATCH_KEY, JSON.stringify(WATCH)); }
    function wKey(w) { return w.lat + "," + w.lon; }
    /* Over once 4 in the afternoon of the last day has passed. */
    function wOver(w) {
      var now = kNow(), today = isoDay(now);
      return w.to < today || (w.to === today && now.getUTCHours() >= W_END);
    }
    /* The forecast reaches the first box when the first evening is at most 14 days away. */
    function wFar(w) { return daysBetween(S.today, w.from) > W_NIGHTS; }
    function dateWord(iso, month) {
      var d = new Date(iso + "T00:00:00Z");
      return WX.dayName(iso) + " " + d.getUTCDate() + (month ? " " + MONTHS[d.getUTCMonth()] : "");
    }
    function wWhen(w) { return "من " + dateWord(w.from) + " المغرب لين " + dateWord(w.to) + " العصر"; }
    /* The boxes: evening to evening, the last one to 4 in the afternoon. null where the forecast
       does not reach yet. */
    function wBoxes(w, data) {
      var n = daysBetween(w.from, w.to), boxes = [];
      for (var k = 0; k < n; k++) {
        var eve = addDays(w.from, k), a = daysBetween(S.today, eve) * 24 + W_START, b = a + 23;
        var label = eve === S.today ? "الليلة" : WX.dayName(eve);
        if (b < 0) continue;   /* already behind us */
        if (!data || b > data.hours.length - 1) { boxes.push({ label: label, eve: eve, x: null }); continue; }
        var h = data.hours.slice(Math.max(0, a), b + 1), r = h.map(WX.rateHour), x = WX.overall(r);
        x.reasons = WX.reasons(h, r, true, dayWordIso);
        boxes.push({ label: label, eve: eve, x: x, cold: WX.severeCold(h) });
      }
      return boxes;
    }
    /* A blue mark on a night of «برد شديد» (Abdullah, 10 Dec 2026). */
    var COLD_MARK = '<span class="wt-cold" role="img" aria-label="برد شديد" title="برد شديد"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/></svg></span>';
    function wSig(boxes) { return boxes.map(function (bx) { return bx.x ? bx.x.level : null; }); }
    /* A box he has seen whose colour moved since. Boxes that only now came in range just join. */
    function wChanged(w, sig) {
      var seen = w.seen || [], moved = false, add = false;
      sig.forEach(function (l, i) {
        if (l === null) return;
        if (seen[i] === null || seen[i] === undefined) { add = true; return; }
        if (seen[i] !== l) moved = true;
      });
      if (!moved && (add || !w.seen)) {
        w.seen = sig.map(function (l, i) { return l === null ? (seen[i] === undefined ? null : seen[i]) : l; });
        storeWatch();
      }
      return moved;
    }
    /* Changing the days of a row (Abdullah, 12 Dec 2026: «اذا ابي اعدل تواريخ التوقع لمنطقة معينة
       ليش ما اقدر؟»): a tap on any row opens «من» and «لين» under it with its days, and «احفظ»
       keeps the new days and rates them at once; a second tap on the row closes it. Opening it
       counts as seeing the row, so «تغيّر» goes as before. The whole forecast on top, which the tap
       used to open, is the link under «احفظ». */
    var wEd = null;   /* { id, from, to, err }: the open row and what is in its boxes */
    function wEditor(w) {
      var minFrom = w.from < S.today ? w.from : S.today;
      function box(id, lab, v, min) {
        return '<div><label class="wt-lbl" for="wx-' + id + '">' + lab + '</label><input type="date" id="wx-' + id + '" value="' + esc(v) + '" min="' + min + '">' +
          '<p class="wt-dw" id="wx-' + id + 'W">' + esc(wDay(v)) + "</p></div>";
      }
      return '<div class="wt-ed" id="wx-wEd">' +
        '<div class="wt-two">' + box("wEFrom", "من", wEd.from, minFrom) + box("wETo", "لين", wEd.to, S.today) + "</div>" +
        '<p class="wt-err" id="wx-wEErr" role="alert"' + (wEd.err ? "" : " hidden") + ">" + esc(wEd.err || "") + "</p>" +
        '<button type="button" class="wt-main" id="wx-wESave">احفظ</button>' +
        (wFar(w) ? "" : '<button type="button" class="linkish wt-full" id="wx-wEOpen">شوف التوقع بالتفصيل</button>') +
        "</div>";
    }
    /* The day of a date box in words, whatever way the phone writes the date. */
    function wDay(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? dateWord(v, true) : ""; }
    function wRow(id) {
      var rows = $("wList").querySelectorAll(".wt-row");
      for (var i = 0; i < rows.length; i++) if (rows[i].getAttribute("data-id") === id) return rows[i];
      return null;
    }
    function renderWatch() {
      var before = WATCH.length;
      WATCH = WATCH.filter(function (w) { return !wOver(w); });
      if (WATCH.length !== before) storeWatch();
      WATCH.sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
      $("wPlan").hidden = !planTrips().length;
      var list = $("wList");
      if (wEd && !findWatch(wEd.id)) wEd = null;
      /* A forecast that comes in while the days are open draws the list again: he stays where he was. */
      var act = document.activeElement, back = null;
      if (act && act !== list && list.contains(act)) {
        var r = act.closest(".wt-row");
        back = { id: act.id, row: r && r.getAttribute("data-id"), hit: act.classList.contains("wt-hit") };
      }
      if (!WATCH.length) {
        list.innerHTML = '<p class="wt-empty">ما فيه شي تراقبه. اضغط «+ أضف» وحط المكان والأيام، ونقولك شلون الجو أول ما يوصله التوقع.</p>';
        return;
      }
      list.innerHTML = WATCH.map(function (w) {
        /* Compact rows (Abdullah, 11 Dec 2026): name + word on one line, the dates under it small,
           then the nights as small pills with the day inside; «×» in the corner removes it. */
        var cls = "lg", verd, chg = false, days = "", why = "";
        var del = '<button type="button" class="wt-del" data-del="' + esc(w.id) + '" aria-label="شيل ' + esc(w.name) + ' من المراقبة"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M7 7l10 10M17 7L7 17"/></svg></button>';
        var data = WD[wKey(w)];
        if (wFar(w)) {
          var reach = new Date(addDays(w.from, -W_NIGHTS) + "T00:00:00Z");
          verd = "يوصلها التوقع " + reach.getUTCDate() + " " + MONTHS[reach.getUTCMonth()];
        } else if (!data) {
          verd = WERR ? "ما وصلنا" : "نجيب…";
          if (WERR) why = "ما قدرنا نجيب الجو. شيك على النت.";
        } else {
          var boxes = wBoxes(w, data), got = boxes.filter(function (bx) { return bx.x; });
          var worst = got.slice().sort(function (p, q) { return q.x.level - p.x.level || p.x.score - q.x.score; })[0];
          var lv = worst.x.level;
          cls = "l" + lv;
          verd = WX.LABELS[lv];
          chg = wChanged(w, wSig(boxes));
          why = lv >= 2 ? (boxes.length > 1 ? worst.label + ": " : "") + (worst.x.reasons[0] || "") : "";
          days = '<div class="wt-days">' + boxes.map(function (bx) {
            return '<div class="wt-d wt-box ' + (bx.x ? "c" + bx.x.level : "cg") + '">' + (bx.cold ? COLD_MARK : "") + '<span class="wt-dl">' + esc(bx.label) + '</span><span class="wt-n">' + (bx.x ? out10(bx.x) : "؟") + "</span></div>";
          }).join("") + "</div>";
        }
        var open = !!(wEd && wEd.id === w.id);
        return '<div class="wt-row ' + cls + (open ? " open" : "") + '" data-id="' + esc(w.id) + '">' + del +
          '<div class="wt-hit" role="button" tabindex="0" aria-expanded="' + open + '"' + (open ? ' aria-controls="wx-wEd"' : "") +
          ' aria-label="' + esc(w.name + "، " + verd + "، " + wWhen(w) + "، عدّل الأيام") + '">' +
          '<div class="wt-top"><span class="wt-who"><span class="wt-city">' + esc(w.name) + "</span>" + (chg ? '<span class="wt-chg">تغيّر</span>' : "") + "</span>" +
          '<span class="wt-verd">' + esc(verd) + "</span></div>" +
          '<div class="wt-when">' + esc(wWhen(w)) + "</div>" + days +
          (why ? '<p class="wt-why">' + esc(why) + "</p>" : "") + "</div>" +
          (open ? wEditor(w) : "") + "</div>";
      }).join("");
      if (back) {
        var el = back.id ? document.getElementById(back.id) : null, row = back.row ? wRow(back.row) : null;
        if (!el && row) el = back.hit ? row.querySelector(".wt-hit") : null;
        if (el) el.focus({ preventScroll: true });
      }
    }
    /* One call for every place in range that has no forecast yet (or all of them on «حدّث»). */
    function loadWatch(all) {
      var need = [], seen = {};
      WATCH.forEach(function (w) {
        var k = wKey(w);
        if (wOver(w) || wFar(w) || seen[k] || (!all && WD[k])) return;
        seen[k] = 1;
        need.push({ lat: w.lat, lon: w.lon, k: k });
      });
      renderWatch();
      if (!need.length) return;
      var seq = ++wSeq;
      WERR = false;
      load(need).then(function (res) {
        need.forEach(function (p, i) { WD[p.k] = res[i]; });
        if (seq === wSeq) renderWatch();
      }, function () {
        if (seq !== wSeq) return;
        WERR = true;
        renderWatch();
      });
    }
    function findWatch(id) { for (var i = 0; i < WATCH.length; i++) if (WATCH[i].id === id) return WATCH[i]; return null; }
    /* A row opens its whole forecast on top: that place, from 5 the first evening to 4 the last day. */
    function openWatch(w) {
      if (wFar(w)) { toast("بعيد، التوقع ما وصل لها للحين."); return; }
      var off = daysBetween(S.today, w.from);
      S.quick = null;
      if (off >= 0) { S.day = off; S.from = W_START; }
      else { S.day = 0; S.from = kNow().getUTCHours(); }
      S.toDay = daysBetween(addDays(S.today, S.day), w.to);
      S.to = W_END;
      fixEnd();
      syncWhen();
      var data = WD[wKey(w)], boxes = wBoxes(w, data);
      w.seen = wSig(boxes);
      storeWatch();
      if (w.pid && findPlace(w.pid)) choosePlace(w.pid);
      else {
        usePoint({ kind: "search", name: w.name, lat: w.lat, lon: w.lon });
        if (data) { S.pt.data = data; render(); }
      }
      picked();
      renderWatch();
      root.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    /* The trips in «خطط حق رحلتك» on this phone: each stop with nights, with its own days. */
    function planTrips() {
      var list;
      try { list = JSON.parse(lsGet("kashta-plans") || "[]"); } catch (e) { list = []; }
      if (!Array.isArray(list)) return [];
      return list.map(function (t) {
        var p = t && t.p, stops = [];
        if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(p.d || "") || !Array.isArray(p.x)) return null;
        var day = 0;
        p.x.forEach(function (x) {
          if (!Array.isArray(x) || !isFinite(x[1]) || !isFinite(x[2])) return;
          var n = Math.max(0, Math.min(30, Math.round(+x[3] || 0)));
          if (n >= 1) {
            var s = { name: String(x[0] || "نقطة").slice(0, 40), lat: round2(+x[1]), lon: round2(+x[2]), from: addDays(p.d, day), to: addDays(p.d, day + Math.min(n, W_NIGHTS)) };
            if (!wOver(s)) stops.push(s);
          }
          day += n;
        });
        return stops.length ? { name: String(t.n || "رحلة").slice(0, 40), stops: stops } : null;
      }).filter(Boolean);
    }
    function addWatch(w) {
      var same = WATCH.filter(function (o) { return o.lat === w.lat && o.lon === w.lon && o.from === w.from && o.to === w.to; });
      if (same.length) return false;
      w.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      w.seen = null;
      WATCH.push(w);
      if (WATCH.length > MAX_WATCH) WATCH.shift();
      storeWatch();
      return true;
    }
    /* The next Thursday (today when it is Thursday) to the Saturday after. */
    function nextWeekend() {
      var d = new Date(S.today + "T00:00:00Z"), k = (4 - d.getUTCDay() + 7) % 7;
      return addDays(S.today, k);
    }
    var sheetBack = null;
    function openSheet(toTrips) {
      var sel = $("wPlace");
      sel.innerHTML = "";
      if (S.pt) sel.add(new Option(S.pt.name, "pt"));
      allPlaces().forEach(function (p) { sel.add(new Option(p.name, p.id)); });
      sel.value = S.place === "pt" && S.pt ? "pt" : S.place;
      if (sel.selectedIndex < 0) sel.selectedIndex = 0;
      var f = nextWeekend();
      $("wFrom").min = S.today;
      $("wTo").min = addDays(S.today, 1);
      $("wFrom").value = f;
      $("wTo").value = addDays(f, 2);
      $("wErr").hidden = true;
      dateHints();
      var trips = planTrips();
      $("wTrips").hidden = !trips.length;
      $("wChips").innerHTML = trips.map(function (t, i) {
        return '<button type="button" class="wt-chip" data-t="' + i + '">' + esc(t.name) + ": " +
          (t.stops.length === 1 ? "محطة وحدة" : t.stops.length === 2 ? "محطتين" : t.stops.length + " محطات") + "</button>";
      }).join("");
      sheetBack = document.activeElement;
      $("wDim").hidden = false;
      $("wSheet").hidden = false;
      if (toTrips && trips.length) $("wChips").querySelector("button").focus();
      else sel.focus();
    }
    function closeSheet() {
      $("wDim").hidden = true;
      $("wSheet").hidden = true;
      if (sheetBack && sheetBack.focus) sheetBack.focus();
    }
    /* The date under each box in words, whatever way the phone writes the date. */
    function dateHints() {
      ["wFrom", "wTo"].forEach(function (id) {
        var v = $(id).value;
        $(id + "W").textContent = /^\d{4}-\d{2}-\d{2}$/.test(v) ? dateWord(v, true) : "";
      });
    }
    $("wFrom").addEventListener("input", dateHints);
    $("wTo").addEventListener("input", dateHints);
    $("wFrom").addEventListener("change", function () {
      if (this.value && $("wTo").value <= this.value) $("wTo").value = addDays(this.value, 2);
      dateHints();
    });
    $("wTo").addEventListener("change", dateHints);
    function sheetErr(t) { $("wErr").textContent = t; $("wErr").hidden = false; }
    $("wAdd").addEventListener("click", function () { openSheet(false); });
    $("wPlan").addEventListener("click", function () { openSheet(true); });
    $("wCancel").addEventListener("click", closeSheet);
    $("wDim").addEventListener("click", closeSheet);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("wSheet").hidden) closeSheet(); });
    $("wOk").addEventListener("click", function () {
      var from = $("wFrom").value, to = $("wTo").value, v = $("wPlace").value;
      if (!from || !to) return sheetErr("اختار «من» و«لين».");
      if (to <= from) return sheetErr("«لين» لازم يكون بعد «من» بيوم على الأقل.");
      if (to < S.today) return sheetErr("هالأيام راحت.");
      if (daysBetween(from, to) > W_NIGHTS) return sheetErr("أطول شي أسبوعين.");
      var p = v === "pt" ? S.pt : findPlace(v);
      if (!p) return sheetErr("اختار المكان.");
      var ok = addWatch({ name: p.name, lat: round2(p.lat), lon: round2(p.lon), pid: v === "pt" ? null : v, from: from, to: to });
      closeSheet();
      if (!ok) { toast("هذي موجودة بالقائمة."); return; }
      loadWatch();
      toast("أضفنا " + p.name + " للمراقبة.");
    });
    $("wChips").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      var t = planTrips()[+b.getAttribute("data-t")];
      if (!t) return;
      var n = 0;
      t.stops.forEach(function (s) { if (addWatch({ name: s.name, lat: s.lat, lon: s.lon, pid: null, from: s.from, to: s.to })) n++; });
      closeSheet();
      loadWatch();
      toast(n ? "أضفنا " + (n === 1 ? "مكان واحد" : n === 2 ? "مكانين" : n + " أماكن") + " من «" + t.name + "»." : "أماكن هالرحلة موجودة بالقائمة.");
    });
    /* The days of a row: open under it, or closed again by a second tap. */
    function toggleEdit(w) {
      if (wEd && wEd.id === w.id) wEd = null;
      else {
        wEd = { id: w.id, from: w.from, to: w.to, err: "" };
        var data = WD[wKey(w)];
        if (data && !wFar(w)) { w.seen = wSig(wBoxes(w, data)); storeWatch(); }
      }
      renderWatch();
      var row = wRow(w.id);
      if (!row) return;
      row.querySelector(".wt-hit").focus({ preventScroll: true });
      if (wEd && row.scrollIntoView) row.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    function closeEdit() {
      var id = wEd && wEd.id;
      wEd = null;
      renderWatch();
      var row = id && wRow(id);
      if (row) row.querySelector(".wt-hit").focus({ preventScroll: true });
    }
    function edErr(t) {
      if (wEd) wEd.err = t;
      var p = $("wEErr");
      if (p) { p.textContent = t; p.hidden = !t; }
    }
    /* «احفظ»: the same checks as adding one; the row takes its new days and is rated again at
       once from the forecast already here (a place that only now comes in range is fetched). */
    function saveEdit() {
      var w = wEd && findWatch(wEd.id);
      if (!w) return;
      var from = $("wEFrom").value, to = $("wETo").value;
      if (!from || !to) return edErr("اختار «من» و«لين».");
      if (to <= from) return edErr("«لين» لازم يكون بعد «من» بيوم على الأقل.");
      if (wOver({ to: to })) return edErr("هالأيام راحت.");
      if (daysBetween(from, to) > W_NIGHTS) return edErr("أطول شي أسبوعين.");
      var twin = WATCH.some(function (o) { return o !== w && o.lat === w.lat && o.lon === w.lon && o.from === from && o.to === to; });
      if (twin) return edErr("هذي الأيام موجودة بالقائمة لنفس المكان.");
      var moved = from !== w.from || to !== w.to;
      wEd = null;
      if (moved) { w.from = from; w.to = to; w.seen = null; storeWatch(); }
      loadWatch();
      var row = wRow(w.id);
      if (row) {
        row.querySelector(".wt-hit").focus({ preventScroll: true });
        if (row.scrollIntoView) row.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
      if (moved) toast("تم تعديل أيام " + w.name + ".");
    }
    $("wList").addEventListener("click", function (e) {
      var d = e.target.closest("[data-del]");
      if (d) {
        var gone = findWatch(d.getAttribute("data-del"));
        WATCH = WATCH.filter(function (w) { return w !== gone; });
        if (gone && wEd && wEd.id === gone.id) wEd = null;
        storeWatch();
        renderWatch();
        if (gone) toast("شلنا " + gone.name + " من المراقبة.");
        return;
      }
      if (e.target.closest("#wx-wESave")) { saveEdit(); return; }
      if (e.target.closest("#wx-wEOpen")) {
        var shown = wEd && findWatch(wEd.id);
        wEd = null;
        if (shown) openWatch(shown);
        return;
      }
      if (e.target.closest(".wt-ed")) return;
      var row = e.target.closest(".wt-row");
      if (row) { var w = findWatch(row.getAttribute("data-id")); if (w) toggleEdit(w); }
    });
    $("wList").addEventListener("keydown", function (e) {
      if (wEd && e.key === "Escape" && e.target.closest(".wt-ed")) { e.preventDefault(); closeEdit(); return; }
      if (wEd && e.key === "Enter" && (e.target.id === "wx-wEFrom" || e.target.id === "wx-wETo")) { e.preventDefault(); saveEdit(); return; }
      if (e.key !== "Enter" && e.key !== " ") return;
      var hit = e.target.closest(".wt-hit");
      if (hit && e.target === hit) { e.preventDefault(); var w = findWatch(hit.parentNode.getAttribute("data-id")); if (w) toggleEdit(w); }
    });
    /* What is in the boxes stays if the list is drawn again; the day in words follows. When «من»
       passes «لين», «لين» moves to keep the same number of nights. */
    $("wList").addEventListener("input", function (e) {
      if (!wEd || (e.target.id !== "wx-wEFrom" && e.target.id !== "wx-wETo")) return;
      wEd[e.target.id === "wx-wEFrom" ? "from" : "to"] = e.target.value;
      $(e.target.id.slice(3) + "W").textContent = wDay(e.target.value);
    });
    $("wList").addEventListener("change", function (e) {
      if (!wEd || (e.target.id !== "wx-wEFrom" && e.target.id !== "wx-wETo")) return;
      var w = findWatch(wEd.id), from = $("wEFrom"), to = $("wETo");
      if (e.target === from && from.value && to.value <= from.value && w) {
        to.value = addDays(from.value, Math.max(1, Math.min(W_NIGHTS, daysBetween(w.from, w.to))));
      }
      wEd.from = from.value;
      wEd.to = to.value;
      $("wEFromW").textContent = wDay(from.value);
      $("wEToW").textContent = wDay(to.value);
      edErr("");
    });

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
    $("meBtn").addEventListener("click", locate);
    $("pickBtn").addEventListener("click", openPicker);
    $("pickClose").addEventListener("click", closePicker);
    $("pickOk").addEventListener("click", confirmPick);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("picker").hidden) closePicker(); });
    $("compareBtn").addEventListener("click", function () { S.editing = null; S.compare = !S.compare; S.cmp = S.country; picked("place"); render(); mapUpdate(); });
    $("change").addEventListener("click", function () { setForm(!S.open); });
    $("done").addEventListener("click", function () { setForm(false); });
    $("place").addEventListener("change", function () {
      var v = this.value;
      if (v === "cmp") return;
      if (v === "pt") { S.compare = false; picked("place"); render(); mapUpdate(); return; }
      choosePlace(v);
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
    $("quick").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { preset(b.getAttribute("data-q")); picked("time"); } });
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
    loadWatch();
    if (asked) {
      usePoint({ kind: "search", name: asked.name, lat: asked.lat, lon: asked.lon });
    } else {
      /* Every time the weather opens: where he is now (Abdullah, 9 Dec 2026). A place he picks
         stays only while the page is open; without the location, the last place he picked. */
      locate(true);
    }

    /* Opened from the main page on his location, at «الحين» or «الليلة». The forecast the main
       page already has comes along, so it is not asked for twice. */
    function focus(pt, q) {
      picked();
      if (q) preset(q, true);
      syncWhen();
      S.editing = null;
      S.compare = false;
      S.place = "pt";
      var p = S.pt;
      if (p && p.kind === "me" && p.lat === pt.lat && p.lon === pt.lon) {
        if (pt.name) p.name = pt.name;
        if (pt.data) { p.data = pt.data; p.old = pt.old || 0; }
      } else {
        p = S.pt = { kind: "me", name: pt.name || "موقعك", lat: pt.lat, lon: pt.lon, data: pt.data || null, old: pt.old || 0 };
      }
      if (p.data) render(); else loadPt();
      mapUpdate();
    }

    return { activate: activate, deactivate: deactivate, focus: focus };
  }

  var api = null;
  window.WXApp = {
    mount: function (root) { if (!api) api = mount(root); return window.WXApp; },
    activate: function () { if (api) api.activate(); },
    deactivate: function () { if (api) api.deactivate(); },
    focus: function (pt, q) { if (api) api.focus(pt, q); }
  };
})();
