/* Pull down to refresh, for the site added to the iPhone home screen: there it has no address bar
   and no refresh button, and the phone does not do it by itself as Safari does. So this runs only
   there. Pull from the top of the page past the mark and let go: the page loads again. A page can
   set window.ptrReady to a function that answers false while something is still being saved; the
   reload then waits for it, for a few seconds at most. */
(function () {
  var standalone = navigator.standalone === true ||
    (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  if (!standalone || !("ontouchstart" in window)) return;

  var MARK = 64, MAX = 100, SIZE = 40;
  var box = document.createElement("div");
  box.className = "ptr";
  box.setAttribute("aria-hidden", "true");
  box.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
  var css = document.createElement("style");
  css.textContent =
    ".ptr{position:fixed;top:0;left:50%;z-index:9999;width:" + SIZE + "px;height:" + SIZE + "px;margin-left:-" + SIZE / 2 + "px;" +
    "border-radius:50%;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0;" +
    "background:var(--surface,var(--card,#fff));color:var(--accent,var(--brand,#0F6B5C));border:1px solid var(--line,rgba(0,0,0,.12));" +
    "box-shadow:0 2px 10px rgba(0,0,0,.15);transform:translateY(-" + SIZE + "px)}" +
    ".ptr svg{width:22px;height:22px;transition:transform .15s}" +
    ".ptr.ready svg{transform:rotate(180deg)}" +
    ".ptr.back{transition:transform .2s,opacity .2s}" +
    ".ptr.spin svg{animation:ptrspin .8s linear infinite}" +
    "@keyframes ptrspin{to{transform:rotate(360deg)}}";
  document.head.appendChild(css);
  document.body.appendChild(box);

  var startY = null, dist = 0, busy = false;

  function place(d) {
    var top = Math.max(0, d) - SIZE + 10;
    box.style.transform = "translateY(" + top + "px)";
    box.style.opacity = d > 8 ? String(Math.min(1, d / MARK)) : "0";
    box.classList.toggle("ready", d >= MARK);
  }

  /* Somewhere a drag means something else: a map, a frame, a text box, or a box that scrolls on
     its own and is not at its top. */
  function skip(t) {
    for (var n = t; n && n !== document.body; n = n.parentNode) {
      if (n.nodeType !== 1) continue;
      if (n.matches && n.matches(".leaflet-container, iframe, input, textarea, select, [data-no-ptr]")) return true;
      if (n.scrollTop > 0) return true;
    }
    return false;
  }

  document.addEventListener("touchstart", function (e) {
    if (busy || e.touches.length !== 1 || window.scrollY > 0 || skip(e.target)) { startY = null; return; }
    startY = e.touches[0].clientY;
    dist = 0;
    box.classList.remove("back");
  }, { passive: true });

  document.addEventListener("touchmove", function (e) {
    if (startY === null || busy) return;
    var dy = e.touches[0].clientY - startY;
    if (dy <= 0 || window.scrollY > 0) {
      if (dist) { dist = 0; place(0); }
      if (dy < 0) startY = null;
      return;
    }
    dist = Math.min(MAX, dy * 0.5);
    place(dist);
    if (e.cancelable) e.preventDefault();
  }, { passive: false });

  function end() {
    if (startY === null || busy) return;
    startY = null;
    if (dist >= MARK) {
      busy = true;
      box.classList.add("spin");
      box.classList.remove("ready");
      place(MARK);
      var waited = 0;
      (function go() {
        var ready = typeof window.ptrReady !== "function" || window.ptrReady();
        if (ready || waited >= 5000) { window.location.reload(); return; }
        waited += 200;
        setTimeout(go, 200);
      })();
      return;
    }
    dist = 0;
    box.classList.add("back");
    place(0);
  }
  document.addEventListener("touchend", end, { passive: true });
  document.addEventListener("touchcancel", end, { passive: true });
})();
