/* دليل الكشتة without the net (Abdullah, 9 Dec 2026: opened in airplane mode, Safari said there
   is no internet). The main page and every file it needs are kept on the phone, so the app opens
   in the desert and leads to سجّل مساري, which keeps its own copy (track/sw.js).
   With net, everything comes from the site as usual, so a new version shows at once; without it,
   or when the net takes more than three seconds, from what was kept. The kept copy of the main
   page is replaced only once every file the new page asks for is kept too, so it never opens
   half there. The pages it links to (PAGES) and the two PDF guides (GUIDES) are kept as well, even
   if never opened. Nothing to change here when a page changes: the files to keep are read from the
   page itself. */
var V = "kashta-site-3";
var FONTS = "kashta-fonts";
var ICONS = ["manifest.webmanifest", "icon-32.png", "icon-192.png", "apple-touch-icon.png"];
/* Pages the main page leads to that must open in the desert even if never opened with net
   (Abdullah, 25 Dec 2026). Each is kept with the files it asks for, and again when the site's
   version (ver.js?v=) is newer than the kept one's. */
var PAGES = ["knots.html", "plan.html", "shuwaikh.html", "weather/"];
/* The PDF guides, about 4 MB together: kept once, last, so they never hold back the pages. */
var GUIDES = ["guides/central.pdf", "guides/north.pdf"];

/* The page's own versioned files («home/app.js?v=25»), wherever the page names them (also the
   weather files it loads later). */
function filesOf(html) {
  var seen = {}, out = [];
  (html.match(/["'][a-z0-9_\/.-]+\.(?:js|css|json)\?v=[0-9.]+["']/gi) || []).forEach(function (q) {
    var f = q.slice(1, -1).replace(/^\.\//, "");
    if (/^(?:https?:)?\/\//i.test(f) || seen[f]) return;
    seen[f] = true; out.push(f);
  });
  return out;
}
function fresh(u) { return fetch(new Request(u, { cache: "reload" })).then(function (r) { if (!r.ok) throw new Error(u); return r; }); }
function verOf(html) { return (html.match(/ver\.js\?v=([0-9.]+)/) || [])[1] || ""; }
function has(c, f) { return c.match(f).then(function (hit) { return hit || fresh(f).then(function (r) { return c.put(f, r); }); }); }
/* Keep one of PAGES: its files first, then the page, so it never opens half there. */
function keepLinked(c, page, ver) {
  return c.match(page).then(function (hit) { return hit ? hit.text() : ""; }).then(function (old) {
    if (old && verOf(old) === ver) return null;
    return fresh(page).then(function (res) {
      return res.clone().text().then(function (html) {
        return Promise.all(filesOf(html).map(function (f) { return has(c, new URL(f, new URL(page, self.registration.scope)).href); }));
      }).then(function () { return c.put(page, res); });
    });
  });
}
function keepGuides(c) { return Promise.all(GUIDES.map(function (f) { return has(c, f).catch(function () {}); })); }
/* Keep the main page: first every file it asks for (a versioned file never changes, so one kept
   already is kept), then the page itself. */
function keepPage(c, res) {
  var need, ver;
  return res.clone().text().then(function (html) {
    need = filesOf(html).concat(ICONS);
    ver = verOf(html);
    return Promise.all(need.map(function (f) {
      return c.match(f).then(function (hit) { return hit && /\?v=/.test(f) ? null : fresh(f).then(function (r) { return c.put(f, r); }); });
    }));
  }).then(function () {
    /* What the scripts load themselves (the adhkar texts, the weather map): kept too, as far as
       they can be found; a miss here does not stop the page being kept. */
    return Promise.all(need.filter(function (f) { return /\.js\?/.test(f); }).map(function (js) {
      var dir = js.replace(/[^\/]*$/, "");
      return c.match(js).then(function (hit) { return hit ? hit.text() : ""; }).then(function (code) {
        return Promise.all(filesOf(code).map(function (f) {
          return [dir + f, f].reduce(function (p, u) {
            return p.then(function (done) {
              if (done) return true;
              return c.match(u).then(function (hit) { return hit || fresh(u).then(function (r) { return c.put(u, r); }); }).then(function () { return true; }, function () { return false; });
            });
          }, Promise.resolve(false));
        }));
      });
    })).catch(function () {});
  }).then(function () {
    return Promise.all(PAGES.map(function (f) { return keepLinked(c, f, ver).catch(function () {}); }));
  }).then(function () { return c.put("./", res); });
}

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(V).then(function (c) { return fresh("./").then(function (res) { return keepPage(c, res); })
    .then(function () {
      /* The guides: on a slow net the worker does not wait for them; the next opening asks again. */
      return Promise.race([keepGuides(c), new Promise(function (ok) { setTimeout(ok, 20000); })]);
    }); })
    .then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf("kashta-site-") === 0 && k !== V; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* Work to finish after the answer (kept alive while the page is still waiting; if the kept copy
   answered first, it still runs, it may only be cut short). */
function later(e, p) { p = p.catch(function () {}); try { e.waitUntil(p); } catch (x) {} }
/* From the net within three seconds, else what was kept (if anything was); a net that answers
   later still wins when nothing was kept. `net` is the request to the net, already sent. */
function netFirst(net, kept) {
  return new Promise(function (ok, bad) {
    var done = false;
    var give = function (res) { if (done || !res) return false; done = true; ok(res); return true; };
    var t = setTimeout(function () { kept().then(give); }, 3000);
    net.then(function (res) {
      clearTimeout(t);
      if (res && res.ok) give(res);
      else kept().then(function (hit) { give(hit || res); });   /* the site answered with an error: the kept copy if any */
    }, function () {
      clearTimeout(t);
      kept().then(function (hit) { if (!give(hit) && !done) { done = true; bad(new TypeError("no net, and nothing kept")); } });
    });
  });
}

self.addEventListener("fetch", function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  /* The version line asking the site for its newest number (ver.js): never kept. */
  if (u.searchParams.has("latest")) return;
  /* The fonts: kept, refreshed in the background. */
  if (u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.open(FONTS).then(function (c) {
      return c.match(r).then(function (hit) {
        var net = fetch(r).then(function (res) { if (res && (res.ok || res.type === "opaque")) c.put(r, res.clone()); return res; });
        if (hit) { e.waitUntil(net.catch(function () {})); return hit; }
        return net;
      });
    }));
    return;
  }
  if (u.origin !== location.origin) return;
  var home = u.pathname === "/" || u.pathname === "/index.html";
  /* The main page: fresh from the net when there is net (and kept again in the background,
     with its files), else the kept copy. */
  if (r.mode === "navigate" && home) {
    e.respondWith(caches.open(V).then(function (c) {
      var net = fetch(r).then(function (res) {
        if (res && res.ok && res.type === "basic" && !res.redirected) later(e, keepPage(c, res.clone()).then(function () { return keepGuides(c); }));
        return res;
      });
      return netFirst(net, function () { return c.match("./"); });
    }));
    return;
  }
  /* A versioned file never changes: the kept one if there is one. */
  if (/[?&]v=/.test(u.search)) {
    e.respondWith(caches.open(V).then(function (c) {
      return c.match(r).then(function (hit) {
        return hit || fetch(r).then(function (res) { if (res && res.ok) c.put(r, res.clone()); return res; })
          .catch(function () { return c.match(r, { ignoreSearch: true }).then(function (any) { return any || Response.error(); }); });
      });
    }));
    return;
  }
  /* Anything else of the site (other pages, guides, pictures): from the net, kept as it comes,
     and the kept one without net. */
  e.respondWith(caches.open(V).then(function (c) {
    var net = fetch(r).then(function (res) {
      if (res && res.ok && res.type === "basic" && !res.redirected) later(e, c.put(r, res.clone()));
      return res;
    });
    return netFirst(net, function () { return c.match(r, { ignoreSearch: r.mode === "navigate" }); });
  }));
});
