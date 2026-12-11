/* The version line at the bottom of every page (Abdullah, 9 Dec 2026: «عشان اعرف اذا الموقع
   تحدث او لا»): "Kashta App · v2.0", small and centred. One number for the whole site.

   The number shown is the one this page was published with: it is read from this file's own
   address («ver.js?v=2.0»), which each page writes, so a page kept on the phone from before shows
   its old number. LATEST below is the newest one; with net, the page asks for this file fresh and,
   when the site has a newer number than the page, the line says so in Arabic and a tap reloads.
   A tap on the plain line shows the date of that version.

   On every publish: raise LATEST (2.0, 2.1 … 2.9, 2.10; a big change 3.0), add its date to DATES,
   and write the same number in «ver.js?v=» on every page (tests/ver_test.js checks they agree).
   A page can say where the line goes with an element marked data-appver; else it goes last. */
(function () {
  "use strict";
  var LATEST = "2.27";
  var DATES = { "2.0": "2026-12-09", "2.1": "2026-12-10", "2.2": "2026-12-10", "2.3": "2026-12-10", "2.4": "2026-12-10", "2.5": "2026-12-10", "2.6": "2026-12-10", "2.7": "2026-12-10", "2.8": "2026-12-10", "2.9": "2026-12-10", "2.10": "2026-12-10", "2.11": "2026-12-10", "2.12": "2026-12-10", "2.13": "2026-12-10", "2.14": "2026-12-10", "2.15": "2026-12-11", "2.16": "2026-12-11", "2.17": "2026-12-11", "2.18": "2026-12-11", "2.19": "2026-12-11", "2.20": "2026-12-11", "2.21": "2026-12-11", "2.22": "2026-12-11", "2.23": "2026-12-11", "2.24": "2026-12-11", "2.25": "2026-12-11", "2.26": "2026-12-11", "2.27": "2026-12-11" };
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

  var btn = null, state = "plain";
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
  function update() {
    btn.textContent = "نحدّث…";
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
  function check() {
    if (navigator.onLine === false || !window.fetch) return;
    /* «latest»: never kept by the pages' workers, so this is always the site's own copy. */
    fetch(ROOT + "ver.js?latest=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var x = String(t).match(/var LATEST = "(\d+(?:\.\d+)*)"/);
      if (x && newer(x[1], RUN)) offerUpdate();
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
    check();
  }
  window.KashtaVer = { run: RUN, latest: LATEST, newer: newer };
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
})();
