/* The version line at the bottom of every page (Abdullah, 9 Dec 2026: «عشان اعرف اذا الموقع
   تحدث او لا»): "Kashta App · v2.0", small and centred. One number for the whole site.

   The number shown is the one this page was published with: it is read from this file's own
   address («ver.js?v=2.0»), which each page writes, so a page kept on the phone from before shows
   its old number. LATEST below is the newest one; with net, the page asks for this file fresh and,
   when the site has a newer number than the page, the line says so in Arabic and a tap reloads.
   A tap on the plain line shows the date of that version.

   On every publish: raise LATEST (2.0, 2.1 … 2.9, 2.10; a big change 3.0), add its date to DATES,
   and write the same number in «ver.js?v=» on every page (tests/ver_test.js checks they agree).
   A page can say where the line goes with an element marked data-appver; else it goes last.

   Updating by itself (Abdullah, 11 Dec 2026: people with the app on the home screen kept old
   versions): each time a page opens or comes back to the screen with net, if the site is newer it
   updates the kept copies and loads again, with no tap, then says «تم التحديث» for a moment. Not
   while busy (a recording or a way to a point on سجّل مساري, something typed and not sent, items
   picked and not added): then a small bar on top says «فيه تحديث، حدّث» for when he wants it.
   One try per new number every half hour, so a site slow to hand out the new page never loops. */
(function () {
  "use strict";
  var LATEST = "2.63";
  var DATES = { "2.0": "2026-12-09", "2.1": "2026-12-10", "2.2": "2026-12-10", "2.3": "2026-12-10", "2.4": "2026-12-10", "2.5": "2026-12-10", "2.6": "2026-12-10", "2.7": "2026-12-10", "2.8": "2026-12-10", "2.9": "2026-12-10", "2.10": "2026-12-10", "2.11": "2026-12-10", "2.12": "2026-12-10", "2.13": "2026-12-10", "2.14": "2026-12-10", "2.15": "2026-12-11", "2.16": "2026-12-11", "2.17": "2026-12-11", "2.18": "2026-12-11", "2.19": "2026-12-11", "2.20": "2026-12-11", "2.21": "2026-12-11", "2.22": "2026-12-11", "2.23": "2026-12-11", "2.24": "2026-12-11", "2.25": "2026-12-11", "2.26": "2026-12-11", "2.27": "2026-12-11", "2.28": "2026-12-11", "2.29": "2026-12-11", "2.30": "2026-12-11", "2.31": "2026-12-11", "2.32": "2026-12-11", "2.33": "2026-12-11", "2.34": "2026-12-11", "2.35": "2026-12-11", "2.36": "2026-12-11", "2.37": "2026-12-11", "2.38": "2026-12-12", "2.39": "2026-12-12", "2.40": "2026-12-12", "2.41": "2026-12-12", "2.42": "2026-12-12", "2.43": "2026-12-12", "2.44": "2026-12-12", "2.45": "2026-12-12", "2.46": "2026-12-12", "2.47": "2026-12-12", "2.48": "2026-12-12", "2.49": "2026-12-12", "2.50": "2026-12-17", "2.51": "2026-12-17", "2.52": "2026-12-20", "2.53": "2026-12-21", "2.54": "2026-12-21", "2.55": "2026-12-23", "2.56": "2026-12-24", "2.57": "2026-12-24", "2.58": "2026-12-24", "2.59": "2026-12-25", "2.60": "2026-12-25", "2.61": "2026-12-25", "2.62": "2026-12-25", "2.63": "2026-12-25" };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  var me = document.currentScript, src = (me && me.src) || "";
  var m = src.match(/[?&]v=(\d+(?:\.\d+)*)/), RUN = m ? m[1] : LATEST;
  var ROOT = src.replace(/ver\.js(?:[?#].*)?$/, "");
  function parts(v) { return String(v).split(".").map(function (n) { return parseInt(n, 10) || 0; }); }
  function newer(a, b) {
    var x = parts(a), y = parts(b);
    for (var i = 0; i < Math.max(x.length, y.length); i++) {
      if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    }
    return false;
  }
  function dateText(v) {
    var d = DATES[v];
    if (!d) return "";
    var p = d.split("-");
    return "Updated " + (+p[2]) + " " + MONTHS[+p[1] - 1] + " " + p[0];
  }

  var CSS = ".appver-wrap{display:flex;justify-content:center;padding:22px 16px calc(14px + env(safe-area-inset-bottom));margin:0;clear:both}" +
    ".appver{appearance:none;-webkit-appearance:none;background:none;border:0;margin:0;padding:6px 10px;min-height:32px;" +
    "font:500 12px/1.4 \"IBM Plex Sans Arabic\",system-ui,-apple-system,sans-serif;letter-spacing:.04em;" +
    "color:var(--muted,#6B7570);opacity:.85;cursor:pointer;border-radius:8px;font-variant-numeric:tabular-nums}" +
    ".appver .av-dot{margin:0 .45em;opacity:.6}" +
    ".appver.av-new{opacity:1;color:var(--accent,#146C3A);font-weight:600;letter-spacing:0;text-decoration:underline;text-underline-offset:3px}" +
    ".appver:focus-visible{outline:3px solid var(--accent,#146C3A);outline-offset:2px}";

  CSS += ".av-bar,.av-toast{position:fixed;left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top));z-index:2147483000;" +
    "max-width:calc(100% - 32px);box-sizing:border-box;border-radius:999px;font:600 15px/1.4 \"IBM Plex Sans Arabic\",system-ui,-apple-system,sans-serif;" +
    "box-shadow:0 6px 20px rgba(0,0,0,.2);white-space:nowrap}" +
    ".av-bar{top:calc(var(--av-top,10px) + env(safe-area-inset-top));appearance:none;-webkit-appearance:none;border:0;margin:0;padding:8px 18px;min-height:40px;cursor:pointer;" +
    "background:var(--accent,#0E6B5B);color:var(--on-accent,#fff)}" +
    ".av-bar:focus-visible{outline:3px solid var(--ink,#1B2420);outline-offset:2px}" +
    ".av-toast{padding:8px 18px;background:var(--ink,#1B2420);color:var(--bg,#F2F4EE);pointer-events:none;transition:opacity .3s}" +
    ".av-toast.av-out{opacity:0}" +
    "@media (prefers-reduced-motion:reduce){.av-toast{transition:none}}";

  var btn = null, state = "plain", bar = null, LATEST_SEEN = "";
  var K_DONE = "kashta-upd", K_TRY = "kashta-upd-try";
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function setItem(st, k, v) { try { st.setItem(k, v); } catch (e) {} }

  /* Busy: the update must wait for a tap. Pages can add their own check to window.KashtaBusy. */
  var typed = [];
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && !/^(checkbox|radio|range|button|submit|file|color)$/i.test(t.type))) && typed.indexOf(t) < 0) typed.push(t);
  }, true);
  function busy() {
    try {
      if (window.TrackMe && typeof window.TrackMe.busy === "function" && window.TrackMe.busy()) return true;
      var fs = window.KashtaBusy || [];
      for (var i = 0; i < fs.length; i++) if (fs[i]()) return true;
      for (var j = 0; j < typed.length; j++) {
        var t = typed[j];
        if (document.documentElement.contains(t) && String(t.value || "").trim() && t.value !== t.defaultValue) return true;
      }
    } catch (e) {}
    return false;
  }
  function plain(withDate) {
    state = withDate ? "date" : "plain";
    btn.className = "appver";
    btn.setAttribute("dir", "ltr");
    btn.setAttribute("lang", "en");
    btn.innerHTML = "Kashta App<span class=\"av-dot\" aria-hidden=\"true\">·</span>v" + RUN +
      (withDate && DATES[RUN] ? "<span class=\"av-dot\" aria-hidden=\"true\">·</span>" + dateText(RUN) : "");
    btn.setAttribute("aria-label", "Kashta App version " + RUN + (withDate && DATES[RUN] ? ", " + dateText(RUN) : ""));
  }
  function offerUpdate() {
    state = "new";
    btn.className = "appver av-new";
    btn.setAttribute("dir", "rtl");
    btn.setAttribute("lang", "ar");
    btn.textContent = "فيه تحديث، اضغط عشان تحدّث";
    btn.removeAttribute("aria-label");
  }
  /* The newest pages: ask each kept copy (sw.js, track/sw.js) for its newest worker, then load again. */
  function update(to) {
    if (btn && state === "new") btn.textContent = "نحدّث…";
    if (bar) bar.textContent = "نحدّث…";
    setItem(sessionStorage, K_DONE, JSON.stringify({ from: RUN, to: to || LATEST_SEEN || LATEST }));
    var done = false, go = function () { if (!done) { done = true; window.location.reload(); } };
    setTimeout(go, 3000);
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        navigator.serviceWorker.getRegistrations().then(function (rs) {
          return Promise.all(rs.map(function (r) { return r.update().catch(function () {}); }));
        }).then(go, go);
        return;
      }
    } catch (e) {}
    go();
  }
  function showBar() {
    if (bar) return;
    bar = document.createElement("button");
    bar.type = "button";
    bar.className = "av-bar";
    bar.id = "appUpdBar";
    bar.setAttribute("dir", "rtl");
    bar.setAttribute("lang", "ar");
    bar.textContent = "فيه تحديث، حدّث";
    bar.addEventListener("click", function () { update(); });
    document.body.appendChild(bar);
  }
  /* The site is newer: update now, or (busy, or already tried for this number) offer it. */
  function found(v) {
    LATEST_SEEN = v;
    offerUpdate();
    var tried = null;
    try { tried = JSON.parse(lsGet(K_TRY) || "null"); } catch (e) {}
    if (busy()) { showBar(); return; }
    if (tried && tried.to === v && Date.now() - tried.at < 30 * 60e3) return;
    setItem(localStorage, K_TRY, JSON.stringify({ to: v, at: Date.now() }));
    update(v);
  }
  /* Just updated: a short «تم التحديث». */
  function said() {
    var d = null;
    try { d = JSON.parse(ssGet(K_DONE) || "null"); } catch (e) {}
    if (!d) return;
    try { sessionStorage.removeItem(K_DONE); } catch (e) {}
    if (!newer(RUN, d.from)) return;
    var t = document.createElement("div");
    t.className = "av-toast";
    t.id = "appUpdToast";
    t.setAttribute("role", "status");
    t.setAttribute("dir", "rtl");
    t.setAttribute("lang", "ar");
    t.textContent = "تم التحديث";
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add("av-out"); }, 2500);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2900);
  }
  var lastCheck = 0;
  function check() {
    if (navigator.onLine === false || !window.fetch) return;
    lastCheck = Date.now();
    /* «latest»: never kept by the pages' workers, so this is always the site's own copy. */
    fetch(ROOT + "ver.js?latest=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var x = String(t).match(/var LATEST = "(\d+(?:\.\d+)*)"/);
      if (x && newer(x[1], RUN)) found(x[1]);
    }, function () {});
  }
  function mount() {
    if (document.getElementById("appVer")) return;
    var st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    btn = document.createElement("button");
    btn.type = "button";
    btn.id = "appVer";
    plain(false);
    btn.addEventListener("click", function () {
      if (state === "new") update();
      else plain(state !== "date");
    });
    var host = document.querySelector("[data-appver]");
    if (host) { host.classList.add("appver-wrap"); host.appendChild(btn); }
    else {
      var f = document.createElement("footer");
      f.className = "appver-wrap";
      f.appendChild(btn);
      document.body.appendChild(f);
    }
    said();
    check();
    /* Back on the screen (the app is often left open for days): look again, at most once a minute. */
    document.addEventListener("visibilitychange", function () { if (!document.hidden && Date.now() - lastCheck > 60e3) check(); });
    window.addEventListener("pageshow", function (e) { if (e.persisted && Date.now() - lastCheck > 60e3) check(); });
  }
  window.KashtaVer = { run: RUN, latest: LATEST, newer: newer, busy: busy, check: check };
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
})();
