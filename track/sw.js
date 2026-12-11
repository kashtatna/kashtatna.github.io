/* سجّل مساري works without the net: its page and files are kept on the phone. The page comes
   from the net when there is net (so a new version shows at once) and from the phone when there
   is none; its files come from the phone first. The satellite pictures are never kept.
   Change V when any of FILES changes. */
var V = "trackme-59";
var FILES = ["./", "app.css?v=33", "app.js?v=48", "manifest.webmanifest", "../site.css?v=3", "../sync.js?v=3", "../pts-group.js?v=2",
  "../weather/vendor/leaflet.js?v=1.9.4", "../weather/vendor/leaflet.css?v=1.9.4",
  "../icon-32.png", "../icon-192.png", "../apple-touch-icon.png"];
var FONTS = "trackme-fonts";

/* Kept fresh from the site, never from the browser's own short-term copy: a page kept here must
   ask for exactly the files kept with it, or it would open without them where there is no net.
   If the page fetched does not ask for this app.js, the install fails and the old copy stays. */
var APP = FILES.filter(function (f) { return /^app\.js\?/.test(f); })[0];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(V).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: "reload" }); }))
      .then(function () { return c.match("./"); })
      .then(function (res) { return res.text(); })
      .then(function (html) { if (html.indexOf(APP) < 0) throw new Error("the page is not the one these files belong to"); });
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf("trackme-") === 0 && k !== V && k !== FONTS; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  /* The version line asking the site for its newest number (ver.js): never kept. */
  if (u.searchParams.has("latest")) return;
  /* The page itself: from the net when there is net (so a new version shows at once), from the
     phone when there is none or the net takes more than three seconds. */
  if (r.mode === "navigate" && u.origin === location.origin) {
    e.respondWith(caches.open(V).then(function (c) {
      var net = fetch(r);   /* (not kept: the kept page is the one installed with its files) */
      return new Promise(function (ok) {
        var done = false;
        var give = function (res) { if (!done && res) { done = true; ok(res); } };
        var t = setTimeout(function () { c.match("./").then(give); }, 3000);
        net.then(function (res) {
          clearTimeout(t);
          if (res && res.ok) give(res); else c.match("./").then(function (hit) { give(hit || res); });   /* the site down: the kept page */
        }, function () {
          clearTimeout(t);
          c.match("./").then(function (hit) { give(hit || Response.error()); });
        });
      });
    }));
    return;
  }
  if (u.origin === location.origin) {
    e.respondWith(caches.match(r).then(function (hit) {
      return hit || fetch(r).catch(function () { return caches.match(r, { ignoreSearch: true }).then(function (any) { return any || Response.error(); }); });
    }));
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
