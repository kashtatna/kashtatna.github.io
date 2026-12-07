/* The forecast for any set of points, shared by the weather view and the main page: Open-Meteo's
   three models hour by hour, each hour averaged across them, and the CAMS dust forecast near the
   ground. Times are Kuwait time (Kuwait and Saudi are on UTC+3 all year). */
(function () {
  "use strict";
  var HOURLY = "temperature_2m,dew_point_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,cloud_cover";
  /* Three weather models, averaged; when they disagree, the page says so. */
  var MODELS = [["ecmwf_ifs025", "الأوروبي"], ["gfs_seamless", "الأمريكي"], ["icon_seamless", "الألماني"]];
  var DAYS_AHEAD = 16;
  var VARS = {
    temp: "temperature_2m", dew: "dew_point_2m", rain: "precipitation", chance: "precipitation_probability", code: "weather_code",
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
  /* Kuwait and Saudi are on UTC+3 all year, whatever zone the phone is set to. */
  function kNow() { return new Date(Date.now() + 3 * 3600 * 1000); }

  window.WXData = { load: load, getJSON: getJSON, MODELS: MODELS, DAYS_AHEAD: DAYS_AHEAD, kNow: kNow };
})();
