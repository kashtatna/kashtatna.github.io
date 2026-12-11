/* Morning, evening and bedtime adhkar, and «أدعية أخرى» (riding, stopping at a place, travel). Every text in adhkar.json is copied letter for letter from
   the book named under it (Bukhari, Muslim, Abu Dawud, at-Tirmidhi, Ibn Majah, Ahmad, an-Nasa'i),
   and only what is sahih or hasan is in; the verses are the Madinah mushaf text (King Fahd
   Complex), shown in the Amiri Quran font. The texts are drawn as text, never as markup. */
(function () {
  "use strict";
  var BASE = ((document.currentScript && document.currentScript.src) || "").replace(/[^/]*$/, "");
  var KEYS = ["sabah", "masa", "nawm", "dua"];
  var NAMES = { sabah: "الصباح", masa: "المساء", nawm: "النوم", dua: "أدعية أخرى" };
  var data = null, loading = null, fontAsked = false;

  function load() {
    if (data) return Promise.resolve(data);
    if (!loading) {
      loading = fetch(BASE + "adhkar.json?v=2").then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }).then(function (d) { data = d; return d; });
      loading.catch(function () { loading = null; });
    }
    return loading;
  }
  /* The Quran font comes only when the verses are first shown. */
  function quranFont() {
    if (fontAsked) return;
    fontAsked = true;
    var l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Amiri+Quran&display=swap";
    document.head.appendChild(l);
  }
  /* «3 مرات», «33 مرة», «100 مرة». */
  function times(n) { return n >= 3 && n <= 10 ? n + " مرات" : n + " مرة"; }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function verses(box, lines) {
    lines.forEach(function (t, i) { box.appendChild(el("p", "dk-q" + (lines.length > 1 && i === 0 ? " dk-bas" : ""), t)); });
  }
  function card(it) {
    var c = el("article", "dk");
    if (it.n > 1) c.appendChild(el("span", "dk-n", times(it.n)));
    if (it.h) c.appendChild(el("h3", "dk-h", it.h));
    if (it.q) { quranFont(); verses(c, it.q); }
    if (it.parts) {
      quranFont();
      it.parts.forEach(function (p) {
        var s = el("section", "dk-part");
        s.appendChild(el("h3", "dk-h", p.h));
        verses(s, p.q);
        c.appendChild(s);
      });
    }
    if (it.t) it.t.split("\n").forEach(function (t) { c.appendChild(el("p", "dk-t", t)); });
    if (it.list) {
      var ul = el("ul", "dk-list");
      it.list.forEach(function (r) {
        var li = el("li");
        li.appendChild(el("span", "dk-t", r[0]));
        li.appendChild(el("span", "dk-c", times(r[1])));
        ul.appendChild(li);
      });
      c.appendChild(ul);
    }
    if (it["do"]) c.appendChild(el("p", "dk-do", it["do"]));
    if (it.note) c.appendChild(el("p", "dk-note", it.note));
    c.appendChild(el("p", "dk-ref", it.ref));
    return c;
  }
  function render(box, list) {
    box.textContent = "";
    list.forEach(function (it) { box.appendChild(card(it)); });
  }
  /* Which list fits the hour: morning from the dawn prayer to noon, evening from noon to nine at
     night, and the bedtime list from then to dawn. The other two are one tap away. */
  function pick(now, fajr, dhuhr) {
    if (fajr && dhuhr) {
      if (now >= fajr && now < dhuhr) return "sabah";
      if (now >= dhuhr && now.getHours() < 21) return "masa";
      return "nawm";
    }
    var h = now.getHours();
    return h >= 4 && h < 12 ? "sabah" : h >= 12 && h < 21 ? "masa" : "nawm";
  }

  window.Adhkar = { load: load, render: render, pick: pick, times: times, KEYS: KEYS, NAMES: NAMES };
})();
