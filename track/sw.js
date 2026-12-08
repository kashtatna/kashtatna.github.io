/* Track me works without the net: its page and files are kept on the phone and served from
   here first; with net, a newer page is fetched in the background for next time. The satellite
   map tiles are never kept. Change V when any of FILES changes. */
var V = "trackme-24";
var FILES = ["./", "app.css?v=17", "app.js?v=22", "manifest.webmanifest",
  "../weather/vendor/leaflet.js?v=1.9.4", "../weather/vendor/leaflet.css?v=1.9.4",
  "../icon-32.png", "../icon-192.png", "../apple-touch-icon.png"];
var FONTS = "trackme-fonts";

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(V).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf("trackme-") === 0 && k !== V && k !== FONTS; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  /* The page itself: from the net when there is net (so a new version shows at once), from the
     phone when there is none or the net takes more than three seconds. */
  if (r.mode === "navigate" && u.origin === location.origin) {
    e.respondWith(caches.open(V).then(function (c) {
      var net = fetch(r).then(function (res) { if (res && res.ok) c.put("./", res.clone()); return res; });
      e.waitUntil(net.catch(function () {}));
      return new Promise(function (ok) {
        var done = false;
        var give = function (res) { if (!done && res) { done = true; ok(res); } };
        var t = setTimeout(function () { c.match("./").then(give); }, 3000);
        net.then(function (res) { clearTimeout(t); give(res); }, function () {
          clearTimeout(t);
          c.match("./").then(function (hit) { give(hit || Response.error()); });
        });
      });
    }));
    return;
  }
  if (u.origin === location.origin) {
    e.respondWith(caches.match(r, { ignoreSearch: false }).then(function (hit) { return hit || fetch(r); }));
    return;
  }
  /* The Arabic font: kept after the first time, so the page looks the same in the desert. */
  if (u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.open(FONTS).then(function (c) {
      return c.match(r).then(function (hit) {
        var net = fetch(r).then(function (res) { if (res && (res.ok || res.type === "opaque")) c.put(r, res.clone()); return res; });
        if (hit) { e.waitUntil(net.catch(function () {})); return hit; }
        return net;
      });
    }));
  }
});
