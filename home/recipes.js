/* «الطبخات» (Abdullah, 12 Dec 2026): recipes for the kashta, an inner page of «المزيد». Three
   tabs (ريوق، غدا وعشا، سويت); each recipe is a closed card (name, how many it serves, how long it
   takes) that opens to its ingredients and steps. The site's own recipes are in recipes.json, so
   they open with no net. Friends can send a recipe («اقترح طبخة»); it reaches the sheet and shows
   here only once Abdullah ticks it there. «أضف مكوناتها لكشتة» puts what a kashta does not have
   yet inside the role for that meal (ريوق → «الريوق»; غدا وعشا and سويت → «الغدا والعشا»), each
   item with the dish's name beside it («جميد سائل جاهز، علبتين (منسف)»); a kashta without that
   role gets a role named after the dish. What its list already has (salt, rice, spices…) is
   left out. What a dish can do without is marked «اختياري» (o:1): it goes in only when he taps
   it. A tab can end with a group of its own (23 Dec 2026: «ريوق خيمة السقف» under ريوق): a
   heading, a warning that always shows, its recipes, and cards that are not recipes (the tea and
   coffee, the gear). Every text is drawn as text, never as markup. */
(function () {
  "use strict";
  var BASE = ((document.currentScript && document.currentScript.src) || "").replace(/[^/]*$/, "");
  var SEC_KEY = "kashta-rcp-sec", FRIENDS_KEY = "kashta-rcp", DRAFT_KEY = "kashta-rcp-draft";
  var FRIENDS_AGE = 10 * 60 * 1000;
  var SECS = [{ k: "rq", n: "ريوق" }, { k: "gh", n: "غدا وعشا" }, { k: "sw", n: "سويت" }];
  var data = null, loading = null, friends = [], friendsAt = 0, friendsAsk = null;
  var sec = "rq", built = false, formOn = false;
  var root, seg, list, more, form, sheet;

  function $(id) { return document.getElementById(id); }
  function K() { return window.Kashta; }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function toast(t) { if (K() && K().toast) K().toast(t); }

  /* ---------- the names, for telling what a kashta already has ---------- */

  function digits(s) {
    return String(s == null ? "" : s).replace(/[٠-٩۰-۹]/g, function (d) {
      var c = d.charCodeAt(0);
      return String(c >= 0x6F0 ? c - 0x6F0 : c - 0x660);
    });
  }
  /* One spelling for the letters people write differently («بيضة/بيضه», «أرز/ارز», «چاي/جاي»). */
  function norm(s) {
    return digits(s).toLowerCase()
      .replace(/[ً-ٰٟـ]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
      .replace(/چ/g, "ج").replace(/ڤ/g, "ف").replace(/گ/g, "ك").replace(/پ/g, "ب");
  }
  /* The words of a name, without «ال» («الدجاج» is «دجاج»); «ماي ورد» is one word. */
  function words(s) {
    var t = norm(s).replace(/(^|\s)(?:ماي|ماء|مويه)\s+(?:ال)?(ورد|زهر)/g, "$1ما$2");
    return t.split(/[^ء-يa-z0-9]+/).filter(Boolean).map(function (w) {
      return w.length > 3 && w.indexOf("ال") === 0 ? w.slice(2) : w;
    });
  }
  /* A list item can name several things: «لحم أو دجاج», «بهارات عدلة (لومي، هيل، دارسين…)». */
  var SPLIT = /\s+(?:أو|او)\s+|[،,؛;()[\]\/+&:]|\s+و\s+|\s[-–]\s/;
  function parts(name) {
    return String(name == null ? "" : name).split(SPLIT).map(words).filter(function (w) { return w.length; });
  }
  /* Two names are the same thing when one starts with the other: «هيل» and «هيل مطحون». */
  function same(a, b) {
    var n = Math.min(a.length, b.length);
    if (!n) return false;
    for (var i = 0; i < n; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  /* What the kashta has: every item on its list (an extra meal only when it is on), and its
     «قائمة الجمعية». An item a recipe put there carries the dish's name, «بصل (مموش لحم)»: that
     name is left out, or «(بيض وطماط)» would look like egg and tomato are there already. */
  var LABEL = /\s*\(([^()]+)\)\s*$/;
  function dishKeys() {
    var keys = {};
    var mine = data && Array.isArray(data.list) ? data.list : [];
    mine.concat(friends.map(friendRecipe)).forEach(function (r) {
      if (r && r.n) keys[words(r.n).join(" ")] = true;
    });
    return keys;
  }
  function kashtaNames(st) {
    var out = [], on = (st && st.shared && Array.isArray(st.shared.extras)) ? st.shared.extras : [];
    var dishes = dishKeys();
    var bare = function (x) {
      var m = LABEL.exec(x);
      return m && m.index > 0 && dishes[words(m[1]).join(" ")] ? x.slice(0, m.index) : x;
    };
    (st && Array.isArray(st.catalog) ? st.catalog : []).forEach(function (s) {
      if (!s || !Array.isArray(s.items)) return;
      if (s.kind === "extra" && on.indexOf(s.name) < 0) return;
      s.items.forEach(function (it) { if (it && it.name) out.push(bare(String(it.name))); });
    });
    var shop = st && st.list && Array.isArray(st.list.shop) ? st.list.shop : [];
    shop.forEach(function (x) { if (x) out.push(bare(String(x))); });
    return out;
  }
  /* The role for the recipe's meal on this kashta: the sheet's «الريوق» for breakfast, its
     «الغدا والعشا» for lunch, dinner and sweets. None (taken off, or a kashta that started
     empty): "", and the items go under a role named after the dish. */
  var MEAL = { rq: /ريوق|فطور/, gh: /غدا|عشا/, sw: /غدا|عشا/ };
  function mealRole(st, s) {
    var re = MEAL[s], roles = (st && Array.isArray(st.catalog) ? st.catalog : []).filter(function (x) {
      return x && x.kind === "role" && x.name && re && re.test(norm(x.name));
    });
    var hit = roles.filter(function (x) { return !x.added; })[0] || roles[0];
    return hit ? String(hit.name) : "";
  }
  /* Splits a recipe's ingredients into what goes in, what the kashta has (with the item that
     has it), and what it can do without and the kashta does not have (in only when he taps it).
     Water and the like never go in. */
  function sortOut(recipe, names) {
    var have = names.map(function (n) { return { name: n, parts: parts(n) }; });
    var add = [], got = [], opt = [];
    recipe.i.forEach(function (ing) {
      if (ing.x) return;
      var keys = parts(ing.n).concat((ing.k || []).map(words).filter(function (w) { return w.length; }));
      var hit = null;
      have.some(function (h) {
        var ok = h.parts.some(function (p) { return keys.some(function (k) { return same(k, p); }); });
        if (ok) hit = h.name;
        return ok;
      });
      if (hit) got.push({ ing: ing, by: hit }); else if (ing.o) opt.push(ing); else add.push(ing);
    });
    return { add: add, got: got, opt: opt };
  }
  /* The item as it goes on the list: «صدور دجاج، 1 كيلو (مجبوس دجاج)». Inside a meal's role the
     dish's name goes with it; a long one drops the amount first, then the name. */
  function itemText(ing, dish) {
    var t = String(ing.n || "").replace(/›/g, "-"), q = ing.q ? "، " + ing.q : "";
    var d = dish ? " (" + String(dish).replace(/›/g, "-") + ")" : "";
    var c = [t + q + d, t + d, t + q, t];
    for (var i = 0; i < c.length; i++) if (c[i].length <= 40) return c[i];
    return t.slice(0, 40);
  }
  function count(n) { return n === 1 ? "غرض واحد" : n === 2 ? "غرضين" : n <= 10 ? n + " أغراض" : n + " غرض"; }

  /* ---------- the recipes ---------- */

  function load() {
    if (data) return Promise.resolve(data);
    if (!loading) {
      loading = fetch(BASE + "recipes.json?v=5").then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }).then(function (d) { data = d; return d; });
      loading.catch(function () { loading = null; });
    }
    return loading;
  }
  /* A friend's recipe as the sheet keeps it: one ingredient a line («دجاج، حبتين»), one step a
     line. */
  var UNIT = /^((?:\d+(?:[.,/]\d+)?|نص|ربع|ثلث)\s*(?:كوب|أكواب|اكواب|ملعقة|ملعقه|ملاعق|كيلو|غرام|جرام|حبة|حبه|حبات|علبة|علبه|علب|رشة|رشه|لتر|كيس)?(?:\s+(?:كبيرة|كبيره|كبار|صغيرة|صغيره|صغار))?)\s+(.+)$/;
  var OPT = /\s*[(\[]?\s*[اإ]ختياري(?![ء-ي])\s*[)\]]?\s*/;
  function ingLine(line) {
    var t = digits(line).replace(/^[\s\-–•*·.]+/, "").trim(), o = OPT.test(t);
    if (o) t = t.replace(OPT, " ").replace(/\s*[،,:\-–]\s*$/, "").replace(/^\s*[،,:\-–]\s*/, "").replace(/\s+([،,:])/g, "$1").trim();
    if (!t) return null;
    var m = t.match(/^(.+?)\s*[:،,]\s*(.+)$/) || t.match(/^(.+?)\s+[-–]\s+(.+)$/), n = t, a = "";
    if (m) { n = m[1]; a = m[2]; } else if ((m = t.match(UNIT))) { a = m[1]; n = m[2]; }
    n = n.trim().slice(0, 40);
    a = a.trim().slice(0, 40);
    var ing = { n: n, a: a };
    if (a && a.length <= 14) ing.q = a;
    if (o) ing.o = 1;
    var w = words(n);
    if (/^(ماي|ماء|مويه)$/.test(w[0] || "") && w.length <= 2) ing.x = 1;
    return n ? ing : null;
  }
  function friendRecipe(f, i) {
    var s = SECS.filter(function (x) { return x.n === f.sec; })[0];
    if (!s || !f.name) return null;
    var lines = function (t) { return String(t || "").split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean); };
    return {
      id: "f" + i, s: s.k, n: digits(f.name), p: digits(f.people || ""), t: digits(f.time || ""), by: f.by || "",
      i: lines(f.ing).map(ingLine).filter(Boolean),
      m: lines(f.steps).map(function (l) { return digits(l).replace(/^\s*\d+\s*[-.)–:]\s*/, ""); }).filter(Boolean)
    };
  }
  function keptFriends() {
    try {
      var o = JSON.parse(lsGet(FRIENDS_KEY) || "null");
      if (o && Array.isArray(o.list)) { friends = o.list; friendsAt = Number(o.at) || 0; }
    } catch (e) {}
  }
  /* The approved friends' recipes: kept on the phone, asked again every ten minutes. */
  function askFriends() {
    if (friendsAsk || Date.now() - friendsAt < FRIENDS_AGE || !K() || !K().call) return;
    friendsAsk = K().call("recipeList", []).then(function (res) {
      friendsAsk = null;
      var l = res && Array.isArray(res.list) ? res.list : [];
      var was = JSON.stringify(friends);
      friends = l.slice(0, 200);
      friendsAt = Date.now();
      lsSet(FRIENDS_KEY, JSON.stringify({ at: friendsAt, list: friends }));
      /* Drawn again only when they changed: a card he just opened stays open. */
      if (built && !formOn && JSON.stringify(friends) !== was) render();
    }, function () { friendsAsk = null; });
  }

  /* ---------- the page ---------- */

  function svg(path, cls) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("fill", "none");
    s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2");
    s.setAttribute("stroke-linecap", "round");
    s.setAttribute("stroke-linejoin", "round");
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("focusable", "false");
    if (cls) s.setAttribute("class", cls);
    path.split("|").forEach(function (d) {
      var p = document.createElementNS(ns, "path");
      p.setAttribute("d", d);
      s.appendChild(p);
    });
    return s;
  }
  var IC_PEOPLE = "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20|M10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z|M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35|M15 4.6a3.5 3.5 0 0 1 0 6.8";
  var IC_TIME = "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M12 7v5l3 2";
  var IC_CHEV = "M6 9l6 6 6-6";
  var IC_PLUS = "M12 5v14|M5 12h14", IC_CHECK = "M5 12.5l4.5 4.5L19 7.5";
  var IC_WARN = "M12 3.5 2.5 20h19L12 3.5z|M12 10v4.5|M12 17.4v.1";

  function build() {
    if (built) return;
    root = $("rcRoot");
    if (!root) return;
    built = true;
    seg = el("div", "seg rc-seg");
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", "أي طبخات");
    SECS.forEach(function (s) {
      var b = el("button", null, s.n);
      b.type = "button";
      b.setAttribute("data-k", s.k);
      b.addEventListener("click", function () {
        if (sec === s.k) return;
        sec = s.k;
        lsSet(SEC_KEY, sec);
        render();
      });
      seg.appendChild(b);
    });
    list = el("div", "rc-list");
    list.id = "rcList";
    list.setAttribute("aria-live", "polite");
    more = el("button", "rc-sug", "اقترح طبخة");
    more.type = "button";
    more.id = "rcSuggest";
    more.insertBefore(svg("M12 5v14|M5 12h14"), more.firstChild);
    more.addEventListener("click", function () { openForm(false); });
    root.appendChild(seg);
    root.appendChild(list);
    root.appendChild(more);
    buildForm();
    var kept = lsGet(SEC_KEY);
    if (SECS.some(function (s) { return s.k === kept; })) sec = kept;
    keptFriends();
  }

  function meta(r) {
    var m = el("span", "rc-meta");
    var p = String(r.p == null ? "" : r.p).trim();
    if (p) {
      var a = el("span");
      a.appendChild(svg(IC_PEOPLE));
      a.appendChild(document.createTextNode(/^\d/.test(p) ? "تكفي " + p : p));
      m.appendChild(a);
    }
    if (r.t) {
      var b = el("span");
      b.appendChild(svg(IC_TIME));
      b.appendChild(document.createTextNode(String(r.t)));
      m.appendChild(b);
    }
    if (r.by) m.appendChild(el("span", "rc-by", "من " + r.by));
    return m;
  }
  function card(r) {
    var d = el("details", "card rc-card");
    d.setAttribute("data-id", r.id);
    var s = el("summary");
    var head = el("span", "rc-head");
    head.appendChild(el("strong", "rc-name", r.n));
    head.appendChild(meta(r));
    s.appendChild(head);
    s.appendChild(svg(IC_CHEV, "rc-chev"));
    d.appendChild(s);
    var body = el("div", "rc-body");
    if (r.i.length) {
      body.appendChild(el("h3", "rc-h", "المكونات"));
      var ul = el("ul", "rc-ing");
      r.i.forEach(function (ing) {
        var li = el("li"), nm = el("span", "rc-in", ing.n);
        if (ing.o) { li.className = "rc-o"; nm.appendChild(document.createTextNode(" ")); nm.appendChild(el("span", "rc-opt", "اختياري")); }
        li.appendChild(nm);
        if (ing.a) li.appendChild(el("span", "rc-amt", ing.a));
        ul.appendChild(li);
      });
      body.appendChild(ul);
    }
    if (r.m.length) {
      body.appendChild(el("h3", "rc-h", "الطريقة"));
      var ol = el("ol", "rc-steps");
      r.m.forEach(function (step) {
        var li = el("li"), m = /^\s*اختياري\s*[:：،]\s*/.exec(step);
        if (m) {
          var tx = el("span", "rc-st");
          tx.appendChild(el("span", "rc-opt", "اختياري"));
          tx.appendChild(document.createTextNode(" " + step.slice(m[0].length)));
          li.appendChild(tx);
        } else li.textContent = step;
        ol.appendChild(li);
      });
      body.appendChild(ol);
    }
    if (r.i.some(function (ing) { return !ing.x; })) {
      var add = el("button", "rc-add", "أضف مكوناتها لكشتة");
      add.type = "button";
      add.addEventListener("click", function () { openAdd(r, add); });
      body.appendChild(add);
    }
    d.appendChild(body);
    return d;
  }
  /* A card of a group that is not a recipe: lists (the gear, each list with its heading) and
     steps (how the tea and coffee are made). */
  function noteCard(n) {
    var d = el("details", "card rc-card rc-note");
    d.setAttribute("data-id", n.id);
    var s = el("summary"), head = el("span", "rc-head");
    head.appendChild(el("strong", "rc-name", n.n));
    var lists = Array.isArray(n.lists) ? n.lists : [];
    var all = lists.reduce(function (c, l) { return c + (Array.isArray(l.i) ? l.i.length : 0); }, 0);
    if (all) head.appendChild(el("span", "rc-meta", count(all)));
    s.appendChild(head);
    s.appendChild(svg(IC_CHEV, "rc-chev"));
    d.appendChild(s);
    var body = el("div", "rc-body");
    lists.forEach(function (l) {
      if (l.h) body.appendChild(el("h3", "rc-h", l.h));
      var ul = el("ul", "rc-ing");
      (Array.isArray(l.i) ? l.i : []).forEach(function (it) {
        var li = el("li"), nm = el("span", "rc-in", it.n);
        if (it.o) { li.className = "rc-o"; nm.appendChild(document.createTextNode(" ")); nm.appendChild(el("span", "rc-opt", "اختياري")); }
        li.appendChild(nm);
        ul.appendChild(li);
      });
      body.appendChild(ul);
    });
    if (Array.isArray(n.m) && n.m.length) {
      body.appendChild(el("h3", "rc-h", "الطريقة"));
      var ol = el("ol", "rc-steps");
      n.m.forEach(function (step) { ol.appendChild(el("li", null, step)); });
      body.appendChild(ol);
    }
    d.appendChild(body);
    return d;
  }
  function warning(text) {
    var w = el("div", "rc-warn");
    w.setAttribute("role", "note");
    w.appendChild(svg(IC_WARN));
    w.appendChild(el("p", null, text));
    return w;
  }
  function render() {
    if (!built) return;
    Array.prototype.forEach.call(seg.children, function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-k") === sec ? "true" : "false");
    });
    /* The cards he has open stay open when the list is drawn again. */
    var open = {};
    Array.prototype.forEach.call(list.querySelectorAll(".rc-card[open]"), function (d) {
      var nm = d.querySelector(".rc-name");
      open[d.getAttribute("data-id") + "|" + (nm ? nm.textContent : "")] = true;
    });
    list.textContent = "";
    if (!data) {
      list.appendChild(el("p", "rc-wait", "نجيب الطبخات…"));
      load().then(function () { if (!formOn) render(); }, function () {
        list.textContent = "";
        list.appendChild(el("p", "rc-wait", "ما قدرت أجيب الطبخات. تأكد من النت وجرب مرة ثانية."));
        var again = el("button", "rc-again", "جرب مرة ثانية");
        again.type = "button";
        again.addEventListener("click", render);
        list.appendChild(again);
      });
      return;
    }
    var every = Array.isArray(data.list) ? data.list : [];
    var mine = every.filter(function (r) { return r.s === sec && !r.g; });
    var theirs = friends.map(friendRecipe).filter(function (r) { return r && r.s === sec; });
    var add = function (c, key) {
      if (open[key]) c.open = true;
      list.appendChild(c);
    };
    mine.concat(theirs).forEach(function (r) { add(card(r), r.id + "|" + r.n); });
    /* The tab's own groups, after its recipes: «ريوق خيمة السقف». */
    (Array.isArray(data.groups) ? data.groups : []).forEach(function (g) {
      if (!g || g.s !== sec) return;
      list.appendChild(el("h2", "rc-gh", g.n));
      if (g.warn) list.appendChild(warning(g.warn));
      every.filter(function (r) { return r.g === g.k; }).forEach(function (r) { add(card(r), r.id + "|" + r.n); });
      (Array.isArray(g.notes) ? g.notes : []).forEach(function (n) { add(noteCard(n), n.id + "|" + n.n); });
    });
    if (!list.firstChild) list.appendChild(el("p", "rc-wait", "ما فيه طبخات بهالقسم للحين."));
  }

  /* ---------- «أضف مكوناتها لكشتة» ---------- */

  var adding = null;   /* {recipe, from (the button), kashtas, k, res, busy} */
  function buildSheet() {
    if (sheet) return;
    sheet = el("div", "shsheet rc-sheet");
    sheet.id = "rcSheet";
    sheet.hidden = true;
    var box = el("div", "shbox rc-box");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "rcSheetHead");
    var grab = el("div", "pk-grab");
    grab.setAttribute("aria-hidden", "true");
    box.appendChild(grab);
    var h = el("h3");
    h.id = "rcSheetHead";
    box.appendChild(h);
    box.appendChild(el("div", "rc-sbody"));
    box.appendChild(el("div", "sh-btns"));
    sheet.appendChild(box);
    sheet.addEventListener("click", function (e) { if (e.target === sheet) closeAdd(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && sheet && !sheet.hidden) closeAdd(); });
    document.body.appendChild(sheet);
    (window.KashtaBusy = window.KashtaBusy || []).push(function () { return !!sheet && !sheet.hidden; });
  }
  /* One step of the sheet: its words and its buttons ([text, what it does, main?]). */
  function step(head, fill, btns) {
    $("rcSheetHead").textContent = head;
    var body = sheet.querySelector(".rc-sbody"), row = sheet.querySelector(".sh-btns");
    body.textContent = "";
    row.textContent = "";
    fill(body);
    btns.forEach(function (b) {
      var x = el("button", b[2] ? "sh-go" : "sh-ok", b[0]);
      x.type = "button";
      x.addEventListener("click", b[1]);
      row.appendChild(x);
    });
    var first = row.querySelector("button");
    if (first) first.focus();
  }
  function line(box, cls, text) { box.appendChild(el("p", cls, text)); }
  function openAdd(recipe, from) {
    buildSheet();
    adding = { recipe: recipe, from: from, kashtas: null };
    sheet.hidden = false;
    pickKashta();
  }
  function closeAdd() {
    if (!sheet || sheet.hidden) return;
    sheet.hidden = true;
    var from = adding && adding.from;
    adding = null;
    if (from && document.body.contains(from)) from.focus();
  }
  function title() { return "أضف مكونات «" + adding.recipe.n + "»"; }
  function pickKashta() {
    var a = adding;
    if (a.kashtas) return showKashtas();
    step(title(), function (b) { line(b, "rc-wait", "نجيب كشتاتك…"); }, [["إلغاء", closeAdd]]);
    K().kashtas().then(function (l) {
      if (adding !== a) return;
      /* The kashta open now, or the last one opened, comes first. */
      var cur = K().current() || K().last(), first = cur && cur.code;
      a.kashtas = l.slice().sort(function (x, y) { return (y.code === first) - (x.code === first); });
      if (a.kashtas.length === 1) return check(a.kashtas[0]);
      showKashtas();
    }, function () {
      if (adding !== a) return;
      step(title(), function (b) { line(b, "rc-wait", "ما قدرت أجيب كشتاتك. تأكد من النت وجرب مرة ثانية."); },
        [["جرب مرة ثانية", pickKashta, true], ["إلغاء", closeAdd]]);
    });
  }
  function showKashtas() {
    var a = adding;
    if (!a.kashtas.length) {
      step(title(), function (b) { line(b, "rc-wait", "ما عندك كشتات للحين. سوّ كشتة من «الأغراض» وارجع هنا."); }, [["تمام", closeAdd]]);
      return;
    }
    step(title(), function (b) {
      line(b, "rc-ask", "لأي كشتة؟");
      var ul = el("ul", "rc-kl");
      a.kashtas.forEach(function (k) {
        var li = el("li"), btn = el("button");
        btn.type = "button";
        btn.appendChild(el("span", "rc-kn", k.name || "كشتة"));
        if (k.by) btn.appendChild(el("span", "rc-kby", "سواها " + k.by));
        btn.addEventListener("click", function () { check(k); });
        li.appendChild(btn);
        ul.appendChild(li);
      });
      b.appendChild(ul);
    }, [["إلغاء", closeAdd]]);
    var firstK = sheet.querySelector(".rc-kl button");
    if (firstK) firstK.focus();
  }
  function chips(box, label, cls, list) {
    if (!list.length) return;
    box.appendChild(el("p", "rc-glbl", label));
    var w = el("div", "rc-chips " + cls);
    list.forEach(function (x) {
      var c = el("span", null, x.text);
      if (x.title) c.title = x.title;
      w.appendChild(c);
    });
    box.appendChild(w);
  }
  function check(k) {
    var a = adding;
    a.k = k;
    var back = a.kashtas && a.kashtas.length > 1 ? [["كشتة ثانية", showKashtas]] : [];
    step(title(), function (b) { line(b, "rc-wait", "نشوف شنو موجود بكشتة «" + (k.name || "") + "»…"); }, [["إلغاء", closeAdd]]);
    K().call("poll", [k.code]).then(function (st) {
      if (adding !== a) return;
      if (!st || st.missing) {
        step(title(), function (b) { line(b, "rc-wait", "ما لقيت هالكشتة. يمكن انحذفت."); }, back.concat([["إلغاء", closeAdd]]));
        return;
      }
      a.res = sortOut(a.recipe, kashtaNames(st));
      a.meal = mealRole(st, a.recipe.s);
      a.pick = a.res.opt.map(function () { return false; });
      sorted((st.kashta && st.kashta.name) || k.name || "", back);
    }, function () {
      if (adding !== a) return;
      step(title(), function (b) { line(b, "rc-wait", "ما قدرت أفتح الكشتة. تأكد من النت وجرب مرة ثانية."); },
        [["جرب مرة ثانية", function () { check(k); }, true]].concat(back, [["إلغاء", closeAdd]]));
    });
  }
  /* What goes in and what is there; what the dish can do without is a chip he taps to put it in. */
  function sorted(name, back) {
    var a = adding, res = a.res, sum = null, go = null;
    var picked = function () { return res.opt.filter(function (x, i) { return a.pick[i]; }); };
    var n = function () { return res.add.length + picked().length; };
    var paint = function () {
      var c = n();
      sum.textContent = c ? "ينضاف " + c + "، وموجود " + res.got.length
        : res.opt.length ? "مكوناتها الأساسية موجودة بكشتة «" + name + "»"
        : "كل مكوناتها موجودة بكشتة «" + name + "»";
      go.textContent = c ? "أضف " + count(c) : "تمام";
    };
    var have = res.got.map(function (g) { return { text: g.ing.n, title: g.by }; });
    step(title(), function (b) {
      sum = el("p", "rc-sum");
      b.appendChild(sum);
      chips(b, "ينضاف", "rc-new", res.add.map(function (ing) { return { text: ing.n }; }));
      if (res.opt.length) {
        b.appendChild(el("p", "rc-glbl", "اختياري، اضغط على اللي تبيه"));
        var w = el("div", "rc-chips rc-pick");
        res.opt.forEach(function (ing, i) {
          var c = el("button");
          c.type = "button";
          c.setAttribute("aria-pressed", "false");
          c.appendChild(svg(IC_PLUS));
          c.appendChild(document.createTextNode(ing.n));
          c.addEventListener("click", function () {
            a.pick[i] = !a.pick[i];
            c.setAttribute("aria-pressed", a.pick[i] ? "true" : "false");
            c.replaceChild(svg(a.pick[i] ? IC_CHECK : IC_PLUS), c.firstChild);
            paint();
          });
          w.appendChild(c);
        });
        b.appendChild(w);
      }
      chips(b, "موجود بالكشتة", "rc-have", have);
      if (res.add.length || res.opt.length) {
        line(b, "rc-where", a.meal ? "تنضاف داخل مسؤولية «" + a.meal + "» بكشتة «" + name + "»، وجنبها اسم الطبخة."
          : "تنضاف تحت مسؤولية «" + a.recipe.n + "» بكشتة «" + name + "».");
      }
    }, [["", function () { if (n()) put(name, picked()); else closeAdd(); }, true]].concat(back, res.add.length ? [["إلغاء", closeAdd]] : []));
    go = sheet.querySelector(".sh-go");
    paint();
  }
  function put(name, extra) {
    var a = adding;
    if (a.busy) return;
    a.busy = true;
    var go = sheet.querySelector(".sh-go");
    if (go) go.disabled = true;
    var dish = a.meal ? a.recipe.n : "";
    var items = a.res.add.concat(extra || []).map(function (ing) { return itemText(ing, dish); });
    K().call("recipeAdd", [a.k.code, a.recipe.n, items, a.meal || ""]).then(function (r) {
      a.busy = false;
      if (adding !== a) return;
      if (!r || r.ok === false) {
        var why = r && r.reason;
        step(title(), function (b) {
          line(b, "rc-wait", why === "many" ? "الكشتة وصلت حدها من المسؤوليات."
            : why === "nokashta" ? "ما لقيت هالكشتة. يمكن انحذفت."
            : "ما انضافت. جرب مرة ثانية.");
        }, [["تمام", closeAdd]]);
        return;
      }
      var n = Array.isArray(r.added) ? r.added.length : items.length;
      var role = r.role || a.recipe.n;
      if (K().refresh) K().refresh(a.k.code);
      step(title(), function (b) {
        line(b, "rc-sum", n ? "انضاف " + count(n) + " لكشتة «" + name + "»" : "كل مكوناتها موجودة بكشتة «" + name + "»");
        if (n) line(b, "rc-where", (a.meal && role === a.meal ? "داخل" : "تحت") + " مسؤولية «" + role + "»، واللي ياخذها تطلع له بقائمة الجمعية.");
      }, [["افتح الكشتة", function () { var code = a.k.code; closeAdd(); K().open(code); }, true], ["تمام", closeAdd]]);
    }, function () {
      a.busy = false;
      if (adding !== a) return;
      if (go) go.disabled = false;
      toast("ما انضافت. تأكد من النت وجرب مرة ثانية.");
    });
  }

  /* ---------- «اقترح طبخة» ---------- */

  var F = {};
  function field(box, id, label, tag, attrs) {
    var l = el("label", "pk-lbl", label);
    l.setAttribute("for", id);
    box.appendChild(l);
    var x = document.createElement(tag);
    x.id = id;
    Object.keys(attrs || {}).forEach(function (k) { x.setAttribute(k, attrs[k]); });
    box.appendChild(x);
    return x;
  }
  function buildForm() {
    form = el("form", "rc-form");
    form.id = "rcForm";
    form.hidden = true;
    form.noValidate = true;
    F.name = field(form, "rcfName", "اسم الطبخة", "input", { type: "text", maxlength: "40", autocomplete: "off" });
    var sl = el("span", "pk-lbl", "القسم");
    sl.id = "rcfSecL";
    form.appendChild(sl);
    F.sec = el("div", "pk-chips");
    F.sec.setAttribute("role", "radiogroup");
    F.sec.setAttribute("aria-labelledby", "rcfSecL");
    SECS.forEach(function (s) {
      var b = el("button", null, s.n);
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("data-k", s.k);
      b.setAttribute("aria-checked", "false");
      b.addEventListener("click", function () { pickSec(s.k); saveDraft(); });
      F.sec.appendChild(b);
    });
    form.appendChild(F.sec);
    var two = el("div", "rc-two"), c1 = el("div"), c2 = el("div");
    F.people = field(c1, "rcfPeople", "تكفي كم شخص", "input", { type: "text", maxlength: "20", inputmode: "numeric", autocomplete: "off" });
    F.time = field(c2, "rcfTime", "كم تاخذ وقت", "input", { type: "text", maxlength: "30", placeholder: "مثل: ساعة", autocomplete: "off" });
    two.appendChild(c1);
    two.appendChild(c2);
    form.appendChild(two);
    F.ing = field(form, "rcfIng", "المكونات", "textarea", { rows: "6", maxlength: "2000", placeholder: "كل مكون بسطر مع كميته، مثل:\nدجاج، حبتين\nعيش، 4 أكواب" });
    F.steps = field(form, "rcfSteps", "الطريقة", "textarea", { rows: "6", maxlength: "4000", placeholder: "كل خطوة بسطر" });
    F.by = field(form, "rcfBy", "اسمك", "input", { type: "text", maxlength: "30", autocomplete: "nickname" });
    F.send = el("button", "rc-send", "ارسل الطبخة");
    F.send.type = "submit";
    form.appendChild(F.send);
    form.appendChild(el("p", "rc-fnote", "تطلع للكل بعد موافقة صاحب الموقع."));
    form.addEventListener("input", saveDraft);
    form.addEventListener("submit", function (e) { e.preventDefault(); send(); });
    root.appendChild(form);
  }
  function pickSec(k) {
    Array.prototype.forEach.call(F.sec.children, function (b) {
      b.setAttribute("aria-checked", b.getAttribute("data-k") === k ? "true" : "false");
    });
  }
  function secPicked() {
    var b = F.sec.querySelector('[aria-checked="true"]');
    return b ? b.getAttribute("data-k") : "";
  }
  function saveDraft() {
    lsSet(DRAFT_KEY, JSON.stringify({ name: F.name.value, sec: secPicked(), people: F.people.value, time: F.time.value, ing: F.ing.value, steps: F.steps.value, by: F.by.value }));
  }
  function fillForm() {
    var d = null;
    try { d = JSON.parse(lsGet(DRAFT_KEY) || "null"); } catch (e) {}
    d = d && typeof d === "object" ? d : {};
    F.name.value = d.name || "";
    F.people.value = d.people || "";
    F.time.value = d.time || "";
    F.ing.value = d.ing || "";
    F.steps.value = d.steps || "";
    F.by.value = d.by || (K() && K().me ? K().me() || "" : "");
    pickSec(SECS.some(function (s) { return s.k === d.sec; }) ? d.sec : sec);
  }
  function setTitle(t) {
    var h = $("rcTitle");
    if (h) h.textContent = t;
    if (K() && K().head) K().head();
  }
  /* The form is one more step inside the page: Back (the arrow, the phone's own) closes it. */
  function openForm(again) {
    if (!built) return;
    formOn = true;
    fillForm();
    seg.hidden = list.hidden = more.hidden = true;
    form.hidden = false;
    setTitle("اقترح طبخة");
    var st = window.history.state;
    if (!again && !(st && st.rcForm)) {
      try { window.history.pushState({ k: (K() && K().code()) || "", recipes: 1, rcForm: 1 }, "", window.location.href); } catch (e) {}
    }
    window.scrollTo(0, 0);
  }
  function closeForm() {
    if (!formOn) return;
    formOn = false;
    form.hidden = true;
    seg.hidden = list.hidden = more.hidden = false;
    setTitle("الطبخات");
    render();
    window.scrollTo(0, 0);
  }
  function send() {
    var name = F.name.value.trim(), ing = F.ing.value.trim(), steps = F.steps.value.trim(), s = secPicked();
    if (!name) { toast("اكتب اسم الطبخة."); F.name.focus(); return; }
    if (!s) { toast("اختر القسم."); return; }
    if (!ing) { toast("اكتب المكونات."); F.ing.focus(); return; }
    if (!steps) { toast("اكتب الطريقة."); F.steps.focus(); return; }
    var secName = SECS.filter(function (x) { return x.k === s; })[0].n;
    F.send.disabled = true;
    K().call("recipeSend", [{ sec: secName, name: name, people: F.people.value.trim(), time: F.time.value.trim(), ing: ing, steps: steps, by: F.by.value.trim() }]).then(function (r) {
      F.send.disabled = false;
      if (!r || r.ok === false) {
        toast(r && r.reason === "many" ? "وصلنا الحد من الطبخات اللي تنتظر الموافقة." : "ما انرسلت. جرب مرة ثانية.");
        return;
      }
      try { window.localStorage.removeItem(DRAFT_KEY); } catch (e) {}
      F.name.value = F.ing.value = F.steps.value = F.people.value = F.time.value = "";
      toast("وصلت الطبخة، تطلع للكل بعد الموافقة.");
      var st = window.history.state;
      if (st && st.rcForm) window.history.back(); else closeForm();
    }, function () {
      F.send.disabled = false;
      toast("ما انرسلت. تأكد من النت وجرب مرة ثانية.");
    });
  }
  window.addEventListener("popstate", function (e) {
    if (formOn && !(e.state && e.state.rcForm)) closeForm();
  });

  /* ---------- what index.html asks of this page ---------- */

  function shown(on) {
    if (!on) {
      closeAdd();
      if (formOn) { formOn = false; form.hidden = true; seg.hidden = list.hidden = more.hidden = false; setTitle("الطبخات"); }
      return;
    }
    build();
    if (!built) return;
    var st = window.history.state;
    if (st && st.rcForm && !formOn) openForm(true);
    else if (!formOn) render();
    askFriends();
  }
  window.Recipes = {
    shown: shown,
    /* For the tests: how a recipe's ingredients sort out against a kashta's list. */
    sortOut: function (recipe, st) { return sortOut(recipe, kashtaNames(st)); },
    meal: function (st, s) { return mealRole(st, s); },
    item: function (ing, dish) { return itemText(ing, dish); }
  };
  if (document.body.getAttribute("data-view") === "recipes") shown(true);
})();
