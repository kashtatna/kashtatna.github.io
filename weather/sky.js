/* The sky in pictures, shared by the main page and the weather page: what an hour is doing in a
   word, and the drawing for it (sun, moon, clouds, rain, thunder, wind, dust, fog). Pure: no page
   code. Clouds take --cloud-a and --cloud-b from the page. */
(function (root) {
  "use strict";
  var WX = root.WX;
  var sun = '<circle cx="32" cy="32" r="11" fill="#F4B740"/><g fill="none" stroke="#F4B740" stroke-width="3.5" stroke-linecap="round"><path d="M32 8v6M32 50v6M8 32h6M50 32h6M15 15l4.2 4.2M44.8 44.8 49 49M15 49l4.2-4.2M44.8 19.2 49 15"/></g>';
  var moon = '<path d="M41 44a17 17 0 0 1-17-25 17 17 0 1 0 25 17 17 17 0 0 1-8 8z" fill="#EFCB6A"/><g fill="#EFCB6A"><circle cx="46" cy="14" r="1.8"/><circle cx="53" cy="24" r="1.3"/><circle cx="16" cy="12" r="1.3"/></g>';
  var cloud = function (x, y, s, fill) {
    return '<path transform="translate(' + x + " " + y + ") scale(" + s + ')" d="M14 34a10 10 0 0 1 1-20 13 13 0 0 1 25 3 8.5 8.5 0 0 1 1 17z" fill="' + fill + '"/>';
  };
  var light = "var(--cloud-a, #D3DAD4)", dark = "var(--cloud-b, #A9B4AC)";
  var drops = '<g fill="none" stroke="#4A90D9" stroke-width="3" stroke-linecap="round"><path d="M22 50l-3 7M32 50l-3 7M42 50l-3 7"/></g>';
  var bolt = '<path d="M33 44l-7 11h6l-3 8 10-13h-6l3-6z" fill="#F4B740"/>';
  var lines = function (c) { return '<g fill="none" stroke="' + c + '" stroke-width="3.5" stroke-linecap="round"><path d="M10 26h30a6 6 0 1 0-6-6"/><path d="M8 36h40a6 6 0 1 1-6 6"/><path d="M14 46h16"/></g>'; };
  function svg(inner) { return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' + inner + "</svg>"; }
  var ICONS = {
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
  /* Small marks for the details rows. */
  var MARKS = {
    temp: '<svg viewBox="0 0 24 24" fill="none" stroke="#E07A3F" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M10 13.5V5a2 2 0 1 1 4 0v8.5a4 4 0 1 1-4 0z"/><path d="M12 9v7" stroke-width="2.6"/></svg>',
    wind: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 20V4"/><path d="M6.5 9.5 12 4l5.5 5.5"/></svg>',
    rain: '<svg viewBox="0 0 24 24" fill="none" stroke="#4A90D9" stroke-width="2" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/></svg>',
    damp: '<svg viewBox="0 0 24 24" fill="none" stroke="#4A90D9" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M8 4s4 5 4 8a4 4 0 0 1-8 0c0-3 4-8 4-8z"/><path d="M17 9s3 3.5 3 5.5a3 3 0 0 1-6 0c0-2 3-5.5 3-5.5z"/></svg>'
  };
  /* What the sky is doing this hour: the picture's name, and the word for it. */
  function of(h, day) {
    var T = WX.T;
    if (h.code !== null && h.code >= 95) return ["thunder", h.rain >= 0.1 ? "رعد ومطر" : "رعد"];
    if (h.rain !== null && h.rain >= 0.1) return ["rain", h.rain >= 4 ? "مطر غزير" : h.rain >= 1 ? "مطر" : "مطر خفيف"];
    if (h.dust !== null && h.dust >= T.dustRed) return ["dust", "غبار كثيف"];
    if (h.dust !== null && h.dust >= T.dustYellow) return ["dust", "غبار"];
    if (h.code === 45 || (h.vis !== null && h.vis < T.visYellow)) return ["fog", "ضباب"];
    if ((h.wind !== null && h.wind >= T.windRed) || (h.gust !== null && h.gust >= T.gustRed)) return ["wind", "هوا قوي"];
    var c = h.cloud === null ? 0 : h.cloud;
    return [c < 20 ? (day ? "sun" : "moon") : c < 50 ? (day ? "partsun" : "partmoon") : c < 80 ? "cloud" : "clouds", WX.skyWord(c)];
  }
  /* One picture for a stretch of hours: thunder or rain if any hour has it, dust, fog or strong
     wind if a third of them do, otherwise the clouds on average, by day or night as most of it is. */
  function over(hours, isDay) {
    if (!hours.length) return ["sun", ""];
    var k = hours.map(function (h) { return of(h, isDay(h))[0]; }), n = hours.length;
    var count = function (x) { return k.filter(function (y) { return y === x; }).length; };
    if (count("thunder")) return ["thunder", "رعد"];
    if (count("rain")) return ["rain", "مطر"];
    var top = ["dust", "fog", "wind"].filter(function (x) { return count(x) * 3 >= n; })[0];
    if (top) return [top, top === "dust" ? "غبار" : top === "fog" ? "ضباب" : "هوا قوي"];
    var cs = hours.map(function (h) { return h.cloud; }).filter(function (c) { return c !== null && c !== undefined; });
    var c = cs.length ? cs.reduce(function (a, b) { return a + b; }, 0) / cs.length : 0;
    var day = hours.filter(isDay).length * 2 > n;
    return [c < 20 ? (day ? "sun" : "moon") : c < 50 ? (day ? "partsun" : "partmoon") : c < 80 ? "cloud" : "clouds", WX.skyWord(c)];
  }
  var api = { ICONS: ICONS, MARKS: MARKS, of: of, over: over };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Sky = api;
})(this);
