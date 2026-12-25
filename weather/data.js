/* The forecast for any set of points, shared by the weather view and the main page: Open-Meteo's
   three models hour by hour, each hour averaged across them (wind and gusts: the middle one), and the CAMS dust forecast near the
   ground. Times are Kuwait time (Kuwait and Saudi are on UTC+3 all year). */
(function () {
  "use strict";
  var HOURLY = "temperature_2m,apparent_temperature,dew_point_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,cloud_cover";
  /* Three weather models, averaged; when they disagree, the page says so. */
  var MODELS = [["ecmwf_ifs025", "الأوروبي"], ["gfs_seamless", "الأمريكي"], ["icon_seamless", "الألماني"]];
  var DAYS_AHEAD = 16;
  var VARS = {
    temp: "temperature_2m", feel: "apparent_temperature", dew: "dew_point_2m", rain: "precipitation", chance: "precipitation_probability", code: "weather_code",
    wind: "wind_speed_10m", dir: "wind_direction_10m", gust: "wind_gusts_10m", vis: "visibility", cloud: "cloud_cover"
  };

  function getJSON(url) {
    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 20000) : 0;
    return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }, function (e) { clearTimeout(timer); throw e; });
  }
  /* days: how far ahead (16 when not given); hourly: fewer columns. The rating map asks for 2 days
     and only what the rating reads. */
  function load(pts, days, hourly) {
    var n = days || DAYS_AHEAD;
    var q = "latitude=" + pts.map(function (p) { return p.lat; }).join(",") +
      "&longitude=" + pts.map(function (p) { return p.lon; }).join(",") + "&timezone=Asia%2FKuwait";
    var f = getJSON("https://api.open-meteo.com/v1/forecast?" + q + "&hourly=" + (hourly || HOURLY) + "&wind_speed_unit=kmh&forecast_days=" + n +
      "&models=" + MODELS.map(function (m) { return m[0]; }).join(","));
    var a = getJSON("https://air-quality-api.open-meteo.com/v1/air-quality?" + q + "&hourly=dust&forecast_days=" + Math.min(7, n)).catch(function () { return null; });
    return Promise.all([f, a]).then(function (res) {
      var fs = [].concat(res[0]), as = res[1] ? [].concat(res[1]) : [];
      if (n === DAYS_AHEAD && !hourly) keep(pts, fs, as);
      return fs.map(function (x, i) { return merge(x, as[i]); });
    });
  }
  /* The last full forecasts, kept on the phone for the desert (25 Dec 2026): one entry per question,
     named after its points. kept(pts) gives {at, list} with, for each point, the forecast of the
     nearest kept one (within 30 km), from today on; null when one of them has none. */
  var STORE = "kashta-wxdata", STORE_MAX = 10, NEAR_KM = 30;
  function keep(pts, fs, as) {
    if (!window.caches) return;
    var url = new URL("/kept/wx/" + pts.map(function (p) { return p.lat + "," + p.lon; }).join(";"), window.location.href).href;
    window.caches.open(STORE).then(function (c) {
      return c.delete(url).then(function () { return c.put(url, new Response(JSON.stringify({ at: Date.now(), f: fs, a: as }))); })
        .then(function () { return c.keys(); })
        .then(function (ks) { return Promise.all(ks.slice(0, Math.max(0, ks.length - STORE_MAX)).map(function (k) { return c.delete(k); })); });
    }).then(null, function () {});
  }
  function km(a, lat, lon) {
    var y = (a.lat - lat) * 111.2, x = (a.lon - lon) * 111.2 * Math.cos(a.lat * Math.PI / 180);
    return Math.sqrt(x * x + y * y);
  }
  function fromToday(x) {
    if (!x || !x.hourly) return x;
    var t = kNow().toISOString().slice(0, 10), i = 0, H = {};
    while (i < x.hourly.time.length && x.hourly.time[i].slice(0, 10) < t) i++;
    Object.keys(x.hourly).forEach(function (k) { H[k] = x.hourly[k].slice(i); });
    return { hourly: H };
  }
  function kept(pts) {
    if (!window.caches) return Promise.resolve(null);
    return window.caches.open(STORE).then(function (c) {
      return c.keys().then(function (ks) {
        return Promise.all(ks.map(function (k) { return c.match(k).then(function (r) { return r.json(); }); })).then(function (all) {
          var at = Infinity, list = pts.map(function (p) {
            var best = null;
            ks.forEach(function (k, e) {
              decodeURIComponent(k.url.split("/kept/wx/")[1] || "").split(";").forEach(function (s, i) {
                var q = s.split(","), d = km(p, +q[0], +q[1]);
                if (d <= NEAR_KM && all[e].f[i] && (!best || d < best.d - 1 || (d < best.d + 1 && all[e].at > best.at))) best = { d: d, at: all[e].at, f: all[e].f[i], a: all[e].a[i] };
              });
            });
            if (!best) return null;
            var f = fromToday(best.f);
            if (!f.hourly.time.length) return null;
            at = Math.min(at, best.at);
            return merge(f, fromToday(best.a));
          });
          return list.length && list.every(Boolean) ? { at: at, list: list } : null;
        });
      });
    }).then(null, function () { return null; });
  }
  function mean(hs, k) {
    var sum = 0, n = 0;
    hs.forEach(function (h) { if (h[k] !== null) { sum += h[k]; n++; } });
    return n ? sum / n : null;
  }
  /* Wind and gusts take the middle of the models, so one model far above the others (the American
     one ran 7 km/h over the airport on 10 Dec 2026) does not lift the number. With two, their mean. */
  function mid(hs, k) {
    var v = hs.map(function (h) { return h[k]; }).filter(function (x) { return x !== null; }).sort(function (a, b) { return a - b; });
    var n = v.length;
    return !n ? null : n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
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
      ["temp", "feel", "dew", "rain", "chance", "vis", "cloud"].forEach(function (k) { h[k] = mean(hs, k); });
      h.wind = mid(hs, "wind");
      h.gust = mid(hs, "gust");
      /* Thunder or fog only when most of the models see it. */
      var codes = hs.map(function (x) { return x.code; }).filter(function (c) { return c !== null; });
      var thunder = codes.filter(function (c) { return c >= 95; }).length;
      var fog = codes.filter(function (c) { return c === 45 || c === 48; }).length;
      h.code = !codes.length ? null : thunder * 2 >= codes.length ? 95 : fog * 2 >= codes.length ? 45 : 1;
      return h;
    });
    return { hours: hours, models: models };
  }
  /* Kuwait and Saudi are on UTC+3 all year, whatever zone the phone is set to. */
  function kNow() { return new Date(Date.now() + 3 * 3600 * 1000); }

  /* The places offered on the weather page and the main page. */
  var PLACES = [
    { id: "west", name: "السالمي", lat: 29.4411, lon: 47.3282, country: "kw" },
    { id: "wafra", name: "الوفرة", lat: 28.6392, lon: 47.9306, country: "kw" },
    { id: "subiya", name: "الصبية", lat: 29.60, lon: 47.90, country: "kw" },
    { id: "dhubaiya", name: "الضباعية", lat: 28.9409, lon: 48.1959, country: "kw" },
    /* Abdullah, 10 Dec 2026. */
    { id: "mabdullah", name: "ميناء عبدالله", lat: 28.9665158, lon: 48.1724330, country: "kw" },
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
  window.WXData = { load: load, kept: kept, getJSON: getJSON, MODELS: MODELS, DAYS_AHEAD: DAYS_AHEAD, kNow: kNow, PLACES: PLACES };
})();
