/* «قطية الرحلة» (Abdullah, 24 Dec 2026): inside every kashta, for whoever wants it. Anyone logs
   what they bought and how much; the page splits it over the kashta's people and says who pays
   whom, in as few payments as can be. An expense is in dinars or riyals. With any riyals in it,
   everything is counted together at one rate, fixed for the kashta, and what is owed shows in
   both, so it can be paid in either («20 دينار أو 240 ريال»); all in dinars, only dinars show.
   He asked for it to stay plain: one page, one button to add, the rest a tap away.
   What is written lives in the sheet (splitGet, splitSave… in Code.gs); the sums are done here.
   Without net an expense is kept on the phone, shows «بانتظار النت», and goes up by itself once
   there is net and the site is open (Abdullah, 25 Dec 2026). */
(function () {
  "use strict";

  /* ---------- the sums, in fils ---------- */

  function filsOf(e, rate) { return Math.round(e.cur === "sar" ? e.amt * 1000 / (rate || 1) : e.amt * 1000); }
  /* A few fils left over from dividing are nothing to pay. */
  var DUST = 10;

  /* st: {people, rate, ex, paid}. Gives {total, share: {name: fils}, each, both, pay: [{from, to, amt}]}. */
  function calc(st) {
    var people = st.people, bal = {}, share = {}, total = 0, even = true;
    function add(o, n, v) { o[n] = (o[n] || 0) + v; }
    people.forEach(function (n) { bal[n] = 0; share[n] = 0; });
    st.ex.forEach(function (e) {
      var f = filsOf(e, st.rate), on = e.on && e.on.length ? e.on : people;
      if (!on.length) return;
      var base = Math.floor(f / on.length), left = f - base * on.length;
      total += f;
      add(bal, e.by, f);
      on.forEach(function (n, i) { var s = base + (i < left ? 1 : 0); add(bal, n, -s); add(share, n, s); });
    });
    var all = Object.keys(share), top = Math.max.apply(null, all.map(function (n) { return share[n]; }).concat(0)),
      low = Math.min.apply(null, all.map(function (n) { return share[n]; }).concat(top));
    even = top - low <= st.ex.length;
    st.paid.forEach(function (p) { add(bal, p.from, p.amt); add(bal, p.to, -p.amt); });
    return { total: total, share: share, each: even && all.length ? Math.round(total / all.length) : null,
      both: st.ex.some(function (e) { return e.cur === "sar"; }), pay: settle(bal) };
  }

  /* The fewest payments: the people are parted into as many groups as can be that come out even
     among themselves, and a group of n needs n - 1 payments. Within a group the names go in a
     fixed order, so marking one payment as done leaves the others as they were. */
  function settle(bal) {
    var names = Object.keys(bal).filter(function (n) { return Math.abs(bal[n]) >= DUST; }).sort();
    var groups = [], n = names.length;
    if (n > 14) groups = [names];
    else if (n) {
      var size = 1 << n, sum = new Array(size), best = new Array(size), from = new Array(size), m, i;
      sum[0] = 0; best[0] = 0; from[0] = 0;
      for (m = 1; m < size; m++) {
        var bit = m & -m;
        sum[m] = sum[m ^ bit] + bal[names[Math.round(Math.log(bit) / Math.LN2)]];
        best[m] = -1;
        for (i = 0; i < n; i++) if (m & (1 << i) && best[m ^ (1 << i)] > best[m]) { best[m] = best[m ^ (1 << i)]; from[m] = i; }
        if (Math.abs(sum[m]) < DUST) best[m]++;
      }
      /* Walking back from everyone: a group ends each time what is left comes out even. */
      var g = [];
      for (m = size - 1; m; m ^= 1 << from[m]) {
        if (Math.abs(sum[m]) < DUST && g.length) { groups.push(g); g = []; }
        g.push(names[from[m]]);
      }
      groups.push(g);
    }
    var out = [];
    groups.forEach(function (g) {
      g.sort();
      var owe = g.filter(function (x) { return bal[x] < 0; }).map(function (x) { return { n: x, v: -bal[x] }; });
      var due = g.filter(function (x) { return bal[x] > 0; }).map(function (x) { return { n: x, v: bal[x] }; });
      while (owe.length && due.length) {
        var v = Math.min(owe[0].v, due[0].v);
        /* What a few fils of rounding would leave goes with this payment. */
        if (owe[0].v - v < DUST) v = Math.max(v, Math.min(owe[0].v, due[0].v + DUST));
        if (v >= DUST) out.push({ from: owe[0].n, to: due[0].n, amt: v });
        owe[0].v -= v; due[0].v -= v;
        if (owe[0].v < DUST) owe.shift();
        if (due[0].v < DUST) due.shift();
      }
    });
    return out;
  }

  /* ---------- the words ---------- */

  function num(v, d) {
    var p = v.toFixed(d).split("."), dec = (p[1] || "").replace(/0+$/, "");
    return p[0].replace(/\B(?=(\d{3})+$)/g, ",") + (dec ? "." + dec : "");
  }
  function kwd(f) { return num(f / 1000, 3); }
  /* What fils are in riyals: whole riyals, unless it is only a few. */
  function sar(f, rate) { var v = f * rate / 1000; return num(v, v >= 5 ? 0 : 2); }
  function money(f, both, rate) { return kwd(f) + " دينار" + (both ? " أو " + sar(f, rate) + " ريال" : ""); }
  function exMoney(e) { return e.cur === "sar" ? [num(e.amt, 2), "ريال"] : [num(e.amt, 3), "دينار"]; }
  function toName(n) { return /^ال/.test(n) ? "لل" + n.slice(2) : /^[ء-ي]/.test(n) ? "ل" + n : "لـ " + n; }
  function persons(n) { return n === 1 ? "شخص واحد" : n === 2 ? "شخصين" : n + (n > 10 ? " شخص" : " أشخاص"); }
  function western(t) {
    return String(t || "").replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 0x660; }).replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 0x6F0; });
  }
  /* A typed amount: any digits, «٫» or a comma for the point, thousands separators left out. */
  function amount(t) {
    t = western(t).replace(/[\s٬]/g, "").replace(/٫/g, ".");
    if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) t = t.replace(/,/g, "");
    t = t.replace(",", ".");
    return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : 0;
  }

  function summary(st, name, link) {
    var c = calc(st), out = ["*قطية " + name + "*", "المجموع " + money(c.total, c.both, st.rate) + "، على " + persons(st.people.length)];
    if (c.each != null) out.push("نصيب كل واحد " + money(c.each, c.both, st.rate));
    out.push("");
    if (c.pay.length) {
      out.push("*منو يدفع لمنو*");
      c.pay.forEach(function (p) { out.push("• " + p.from + " يدفع " + toName(p.to) + ": " + money(p.amt, c.both, st.rate)); });
    } else out.push("كل واحد دفع اللي عليه.");
    out.push("", "*المصاريف*");
    st.ex.forEach(function (e) {
      out.push("• " + e.what + ": " + exMoney(e).join(" ") + "، دفعها " + e.by + (e.on.length ? " (على " + e.on.join(" و") + ")" : ""));
    });
    if (c.both) out.push("", "الدينار بـ" + num(st.rate, 2) + " ريال");
    if (link) out.push("", link);
    return out.join("\n");
  }

  if (typeof module !== "undefined" && module.exports) { module.exports = { calc: calc, settle: settle, amount: amount, summary: summary, money: money, toName: toName }; return; }

  /* ---------- the page ---------- */

  var CUR_KEY = "kashta-split-cur", KEEP = "kashta-split:", RATE_KEY = "kashta-split-rate";
  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var WAIT_KEY = "kashta-split-wait", KEPT_MSG = "انحفظ بتلفونك، وينرفع إذا رجع النت.", SLOW_MS = 8000;
  /* RAW is what the sheet last said; S is that with this phone's waiting expenses in it. */
  var CODE = "", RAW = null, S = null, stale = false, step = 0, timer = null, box = null, sheet = null;

  function K() { return window.Kashta; }
  function me() { return K().me(); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(cls, text, fn, aria) {
    var b = el("button", cls, text);
    b.type = "button";
    if (aria) b.setAttribute("aria-label", aria);
    b.addEventListener("click", fn);
    return b;
  }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8).replace(/[^a-z0-9]/g, "0"); }

  function norm(s) {
    s = s && typeof s === "object" ? s : {};
    return { people: Array.isArray(s.people) ? s.people : [], rate: Number(s.rate) || 0,
      ex: (Array.isArray(s.ex) ? s.ex : []).map(function (e) { e.on = Array.isArray(e.on) ? e.on : []; e.amt = Number(e.amt) || 0; return e; }),
      paid: Array.isArray(s.paid) ? s.paid : [] };
  }
  function readKept(code) { try { var k = JSON.parse(lsGet(KEEP + code) || "null"); return k ? norm(k) : null; } catch (e) { return null; } }
  function show(raw) { RAW = raw; S = merge(raw, CODE); draw(); }
  function take(s) { stale = false; s = norm(s); lsSet(KEEP + CODE, JSON.stringify(s)); show(s); }

  /* ---------- waiting for the net ---------- */

  /* What this phone wrote and the sheet does not have yet, one entry per expense, taken off only
     when the sheet has answered. The expense's id is made here and the sheet keeps one row per id,
     so sending one again (its answer got lost on the way) never writes it twice.
     Entry: {code, me, id, x: the expense, del, edit: the sheet had it before, rate, typed: he wrote
     the rate himself, wait, tried: the rev last sent, again: changed after a try, bad: why the sheet turned it away, rev}. */
  var mem = null;
  function ops() {
    if (mem) return mem;
    try { var a = JSON.parse(lsGet(WAIT_KEY) || "[]"); return Array.isArray(a) ? a.filter(function (o) { return o && o.code && o.id && (o.x || o.del); }) : []; } catch (e) { return []; }
  }
  function saveOps(a) {
    try {
      if (a.length) window.localStorage.setItem(WAIT_KEY, JSON.stringify(a)); else window.localStorage.removeItem(WAIT_KEY);
      mem = null;
    } catch (e) { mem = a; }   /* no room on the phone: at least while the page is open */
  }
  function opOf(code, id, list) { return (list || ops()).filter(function (o) { return o.code === code && o.id === id; })[0] || null; }
  function waiting(code) { return ops().some(function (o) { return o.code === code; }); }
  /* `fn(entry)` alters the entry as it is now; giving back false takes it off the list. */
  function editOp(o, fn) {
    var a = ops(), cur = opOf(o.code, o.id, a);
    if (cur && fn(cur) === false) a = a.filter(function (x) { return x !== cur; });
    saveOps(a);
  }
  function putOp(o) {
    var a = ops(), old = opOf(o.code, o.id, a);
    if (old) {
      a = a.filter(function (x) { return x !== old; });
      /* Never sent: gone from the phone is gone. */
      if (o.del && !old.edit && !old.tried) { saveOps(a); return; }
      o.edit = old.edit; o.tried = old.tried; o.me = old.me; o.again = !!old.tried;
    }
    o.rev = newId();
    o.wait = navigator.onLine === false;
    a.push(o);
    saveOps(a);
  }
  function merge(raw, code) {
    var s = { people: raw.people, rate: raw.rate, ex: raw.ex.slice(), paid: raw.paid, guess: raw.guess };
    ops().forEach(function (o) {
      if (o.code !== code) return;
      var at = -1;
      s.ex.forEach(function (e, i) { if (e.id === o.id) at = i; });
      if (o.del) { if (at >= 0) s.ex.splice(at, 1); return; }
      var e = { id: o.id, what: o.x.what, amt: o.x.amt, cur: o.x.cur, by: o.x.by, on: o.x.on || [], who: at >= 0 ? s.ex[at].who : o.me, wait: o.wait, bad: o.bad };
      if (at >= 0) s.ex[at] = e; else s.ex.push(e);
      if (e.cur === "sar" && !s.rate) s.rate = o.rate;
    });
    return s;
  }
  function same(a, b) { return a.what === b.what && Number(a.amt) === Number(b.amt) && a.cur === b.cur && a.by === b.by && (a.on || []).join("|") === (b.on || []).join("|"); }
  function redraw() { if (RAW && CODE) { S = merge(RAW, CODE); draw(); } }
  function markWait() {
    var a = ops(), n = 0;
    a.forEach(function (o) { if (!o.wait) { o.wait = true; n++; } });
    if (n) { saveOps(a); redraw(); }
  }
  /* Everything sent to the sheet from here goes one at a time, so answers come in order. A call
     that never answers must not hold the rest for good. */
  var line = Promise.resolve();
  function inLine(fn, args) {
    var p = line.then(function () {
      return new Promise(function (ok, no) {
        var t = setTimeout(function () { no(new Error("slow")); }, 45000);
        K().call(fn, args).then(function (r) { clearTimeout(t); ok(r); }, function (e) { clearTimeout(t); no(e); });
      });
    });
    line = p.then(function () {}, function () {});
    return p;
  }

  /* Sends the waiting ones until none is left or the net fails. The same promise for whoever asks
     while it is at it. */
  var running = null;
  function flush() {
    if (running) return running;
    if (navigator.onLine === false || !ops().some(function (o) { return !o.bad; })) return Promise.resolve();
    var sent = 0;
    function store(o, split) {
      if (!split) return;
      if (o.code === CODE) take(split); else lsSet(KEEP + o.code, JSON.stringify(norm(split)));
    }
    function off(o) { editOp(o, function (c) { if (c.rev === o.rev) return false; }); if (o.wait) sent++; }
    function next() {
      var o = ops().filter(function (x) { return !x.bad; })[0];
      if (!o) return Promise.resolve();
      return one(o).then(next);
    }
    function one(o) {
      step++;
      /* Sent before without an answer: it may be there already. */
      var first = o.tried === o.rev && !o.del && !o.edit ? inLine("splitGet", [o.code]) : Promise.resolve(null);
      return first.then(function (r) {
        if (r && r.ok && r.split) {
          /* Changed after an earlier try, the one there may be from before the change. */
          if (norm(r.split).ex.some(function (e) { return e.id === o.id && (!o.again || same(e, o.x)); })) { step++; off(o); store(o, r.split); return; }
          lsSet(KEEP + o.code, JSON.stringify(norm(r.split)));
        }
        var pin = lsGet("kashta-group-pin:" + o.code) || "", kept = readKept(o.code);
        /* The first riyals of a kashta fix its rate: today's, unless he wrote one himself. */
        var rate = o.del || o.x.cur !== "sar" || (kept && kept.rate) ? Promise.resolve(o.rate || 0)
          : o.typed ? Promise.resolve(o.rate) : getRate().then(function (v) { return v || o.rate; });
        return rate.then(function (v) {
          var cur = opOf(o.code, o.id);
          if (!cur || cur.rev !== o.rev) return;   /* changed meanwhile: the next round has it */
          editOp(o, function (c) { c.tried = o.rev; });
          return (o.del ? inLine("splitDel", [o.me, pin, o.id, o.code]) : inLine("splitSave", [o.me, pin, { id: o.id, what: o.x.what, amt: o.x.amt, cur: o.x.cur, by: o.x.by, on: o.x.on }, !!o.edit, v, o.code])).then(function (r) {
            step++;
            if (!r || typeof r !== "object" || r.ok === undefined) throw new Error("no answer");
            if (r.ok) off(o);
            else if (r.reason === "rate") throw new Error("rate");
            else {
              /* No room in the sheet: it stays on the phone, and says why. The rest is over for good. */
              editOp(o, function (c) { if (c.rev !== o.rev) return; if (r.reason !== "many") return false; c.bad = r.reason; });
              K().toast((o.x ? "«" + o.x.what + "»: " : "") + (WHY[r.reason] || "ما انحفظ. جرب مرة ثانية."));
            }
            if (r.split) store(o, r.split); else if (o.code === CODE) redraw();
          });
        });
      });
    }
    var slow = setTimeout(markWait, SLOW_MS);
    running = next().then(function () {
      clearTimeout(slow);
      running = null;
      if (sent) K().toast("انرفع اللي كان بانتظار النت.");
    }, function () {
      clearTimeout(slow);
      step++;
      running = null;
      markWait();
    });
    return running;
  }
  /* What is written, up to the sheet: gives true when it got there (or was turned away) and false
     when it stays on the phone for now. Weak net does not keep him waiting. */
  function send1(o) {
    putOp(o);
    redraw();
    var got = flush().then(function () { return !opOf(o.code, o.id); });
    return Promise.race([got, new Promise(function (r) { setTimeout(function () { r(!opOf(o.code, o.id)); }, SLOW_MS); })]);
  }

  var WHY = {
    notyours: "بس اللي كتبه أو مدير الكشتة يقدر يغيّره.", gone: "هالمصروف انحذف.", already: "سبقك أحد وأشّر عليها.",
    dup: "هالاسم موجود.", money: "له مبلغ مسجل، ما ينشال.", pin: "رمز الإدارة تغيّر.", many: "وصلت الحد من المصاريف.",
    nokashta: "ما لقيت هالكشتة."
  };
  /* One change to the sheet. Gives back the answer, or null when it did not get there. */
  function change(fn, args) {
    var code = CODE;
    step++;
    return inLine(fn, args.concat([code])).then(function (r) {
      step++;
      if (code !== CODE) return null;
      if (r && r.split) take(r.split);
      if (!r || !r.ok) K().toast((r && WHY[r.reason]) || "ما انحفظ. جرب مرة ثانية.");
      return r;
    }, function () {
      step++;
      if (code === CODE) K().toast("ما انحفظ. تأكد من النت وجرب مرة ثانية.");
      return null;
    });
  }
  /* The sheet did not answer: the last kept, or else only the kashta's people, so that an expense
     can be written down even where «القطية» was never opened with net. */
  function noAnswer() {
    stale = true;
    var p = K().members();
    if (!RAW && p.length) {
      if (p.indexOf(me()) < 0) p.push(me());
      show({ people: p, rate: 0, ex: [], paid: [], guess: true });
    } else draw();
  }
  function ask() {
    var code = CODE, at = step;
    if (!code) return;
    var slow = setTimeout(function () { if (code === CODE && at === step && !stale) noAnswer(); }, SLOW_MS);
    K().call("splitGet", [code]).then(function (r) {
      clearTimeout(slow);
      if (code !== CODE || at !== step) return;
      if (r && r.ok) { take(r.split); flush(); }
      else if (!S) { stale = true; draw(); }
    }, function () { clearTimeout(slow); if (code === CODE && at === step) noAnswer(); });
  }

  /* Today's riyals to one dinar. Two addresses of the same free list; else the last one this
     phone got. 0 when there is none: the form then asks him for it. */
  var rateAsk = null;
  function getRate() {
    if (rateAsk) return rateAsk;
    function from(u) {
      return fetch(u, { credentials: "omit" }).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }).then(function (j) {
        var v = j && j.kwd && Number(j.kwd.sar);
        if (!(v > 5 && v < 30)) throw new Error("rate");
        return Math.round(v * 100) / 100;
      });
    }
    var got = from("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/kwd.min.json")
      .then(null, function () { return from("https://latest.currency-api.pages.dev/v1/currencies/kwd.min.json"); })
      .then(function (v) { lsSet(RATE_KEY, String(v)); return v; }, function () { rateAsk = null; return Number(lsGet(RATE_KEY)) || 0; });
    rateAsk = Promise.race([got, new Promise(function (r) { setTimeout(function () { rateAsk = null; r(Number(lsGet(RATE_KEY)) || 0); }, SLOW_MS); })])
      .then(function (v) { if (!v) rateAsk = null; return v; });
    return rateAsk;
  }

  function txt(l1, l2, big) {
    var t = el("span", "sp-txt");
    t.appendChild(el("b", "sp-t1", l1));
    if (big) t.appendChild(big);
    if (l2) t.appendChild(el("i", "sp-t2", l2));
    return t;
  }

  function draw() {
    if (!box) return;
    var main = box.firstChild, bar = box.children[1];
    main.textContent = "";
    bar.hidden = !S;
    if (!S) {
      main.appendChild(el("p", "sp-hint", stale ? "ما قدرت أفتح القطية. تأكد من النت وجرب مرة ثانية." : "لحظة…"));
      return;
    }
    if (stale || S.guess) main.appendChild(el("p", "sp-hint sp-off", S.guess ? "ما فيه نت، ومصاريف الربع ما تبين للحين. اللي تضيفه ينحفظ وينرفع إذا رجع النت." : "ما فيه نت، وهذا آخر شي عندك."));
    var c = calc(S), any = S.ex.length > 0;
    bar.lastChild.hidden = !any;

    /* The total, what each one's part is, and the people. */
    var card = el("div", "sp-card");
    if (any) {
      var sum = el("div", "sp-sum");
      [["المجموع", c.total], c.each != null ? ["نصيب كل واحد", c.each] : ["نصيبك", c.share[me()] || 0]].forEach(function (x) {
        var d = el("div"), v = el("span", "sp-v", kwd(x[1]) + " ");
        d.appendChild(el("span", "sp-k", x[0]));
        v.appendChild(el("small", null, "دينار"));
        d.appendChild(v);
        if (c.both) d.appendChild(el("span", "sp-alt", sar(x[1], S.rate) + " ريال"));
        sum.appendChild(d);
      });
      card.appendChild(sum);
    } else {
      var e = el("div", "sp-empty");
      if (!S.guess) e.appendChild(el("b", null, "ما فيه مصاريف للحين"));
      e.appendChild(el("p", null, "اللي يشتري شي يضيفه هني، والحسبة تطلع بروحها."));
      card.appendChild(e);
    }
    var ppl = btn("sp-ppl", null, openPeople);
    ppl.appendChild(el("span", null, "القطية على " + persons(S.people.length)));
    ppl.appendChild(el("b", null, "منو؟"));
    card.appendChild(ppl);
    main.appendChild(card);
    if (S.people.length < 2) main.appendChild(el("p", "sp-hint", "اللي يفتح رابط الكشتة ينضاف بروحه. وتقدر تضيف ربعك بالاسم من «منو؟»."));
    if (!any && !S.paid.length) return;

    main.appendChild(el("h2", null, "منو يدفع لمنو"));
    var pays = el("div", "sp-card");
    c.pay.forEach(function (p) {
      var mine = p.from === me(), row = el("div", "sp-row" + (mine ? " me" : ""));
      var big = el("b", "sp-big", kwd(p.amt) + " دينار");
      if (c.both) big.appendChild(el("small", null, " أو " + sar(p.amt, S.rate) + " ريال"));
      row.appendChild(txt(mine ? "تدفع " + toName(p.to) : p.to === me() ? p.from + " يدفع لك" : p.from + " يدفع " + toName(p.to), "", big));
      var b = btn("sp-pay", "تم الدفع", function () {
        b.disabled = true;
        /* What others do not see yet cannot be settled: it goes up first. */
        if (waiting(CODE)) {
          flush().then(function () {
            b.disabled = false;
            K().toast(waiting(CODE) ? "فيه مصروف بانتظار النت. أشّر «تم الدفع» بعد ما ينرفع." : "انرفعت المصاريف. شيك على المبلغ واضغط مرة ثانية.");
          });
          return;
        }
        var seen = S.paid.map(function (x) { return x.id; }), id = newId();
        change("splitPaid", [me(), { id: id, from: p.from, to: p.to, amt: p.amt }, seen]).then(function () { b.disabled = false; });
      }, "تم الدفع: " + p.from + " " + toName(p.to));
      row.appendChild(b);
      pays.appendChild(row);
    });
    if (!c.pay.length) pays.appendChild(el("p", "sp-even", S.paid.length ? "خلصت القطية، كل واحد دفع اللي عليه." : "ما على أحد شي."));
    S.paid.forEach(function (p) {
      var row = el("div", "sp-row paid");
      row.innerHTML = CHECK;
      row.appendChild(txt((p.from === me() ? "دفعت " : p.from + " دفع ") + (p.to === me() ? "لك" : toName(p.to)) + " " + money(p.amt, false)));
      var b = btn("sp-undo", "إلغاء", function () { b.disabled = true; change("splitUnpaid", [p.id]).then(function () { b.disabled = false; }); }, "إلغاء الدفعة");
      row.appendChild(b);
      pays.appendChild(row);
    });
    main.appendChild(pays);

    if (any) {
      main.appendChild(el("h2", null, "المصاريف"));
      var list = el("div", "sp-card");
      S.ex.slice().reverse().forEach(function (e) {
        var can = e.who === me() || !!K().ownerPin(), row = can ? btn("sp-row sp-ex", null, function () { openForm(e); }, "عدّل " + e.what) : el("div", "sp-row");
        row.appendChild(txt(e.what, "دفعها " + (e.by === me() ? "أنت" : e.by) + (e.on.length ? "، على " + e.on.join(" و") : "")));
        if (e.wait || e.bad) row.lastChild.appendChild(el("i", "sp-t2 sp-wait", e.bad ? "ما انرفع. " + (WHY[e.bad] || "") : "بانتظار النت"));
        var m = exMoney(e), a = el("span", "sp-amt", m[0] + " ");
        a.appendChild(el("small", null, m[1]));
        row.appendChild(a);
        list.appendChild(row);
      });
      main.appendChild(list);
    }
    if (c.both) {
      var r = el("div", "sp-rate");
      r.appendChild(el("span", null, "الدينار بـ" + num(S.rate, 2) + " ريال"));
      if (K().ownerPin() && RAW.rate) r.appendChild(btn(null, "عدّل السعر", openRate));
      main.appendChild(r);
    }
  }

  /* ---------- the sheets ---------- */

  /* The field lets go of the keyboard before it goes: an iPhone can leave the page out of place
     when a field goes with its keyboard still up. */
  function closeSheet() { if (sheet) { var a = document.activeElement; if (a && sheet.contains(a)) a.blur(); sheet.parentNode.removeChild(sheet); sheet = null; } }
  function openSheet(title, onSubmit) {
    closeSheet();
    sheet = el("div", "pk-sheetwrap");
    var dim = el("div", "pk-dim"), f = el("form", "pk-sheet sp-sheet");
    dim.addEventListener("click", closeSheet);
    f.setAttribute("role", "dialog");
    f.setAttribute("aria-modal", "true");
    f.setAttribute("aria-label", title);
    f.noValidate = true;
    f.appendChild(el("div", "pk-grab"));
    f.appendChild(el("h3", null, title));
    f.addEventListener("submit", function (e) { e.preventDefault(); onSubmit(); });
    sheet.appendChild(dim);
    sheet.appendChild(f);
    box.appendChild(sheet);
    return f;
  }
  function field(f, label, max, mode) {
    var l = el("label", "pk-lbl", label), i = el("input"), id = "sp" + newId();
    l.setAttribute("for", id);
    i.id = id; i.type = "text"; i.maxLength = max; i.autocomplete = "off";
    if (mode) {
      i.setAttribute("inputmode", mode);
      /* Digits show one way on the whole site, whatever the keyboard gives. */
      i.addEventListener("input", function () { var v = western(i.value); if (v !== i.value) i.value = v; });
    }
    f.appendChild(l);
    f.appendChild(i);
    return i;
  }
  function submitBtn(f, text) { var b = el("button", "pk-main", text); b.type = "submit"; f.appendChild(b); return b; }
  /* A row of names (or currencies): `is(x)` says which are on, `tap(x)` changes it. */
  function choices(wrap, list, role, is, tap, label) {
    function paint() {
      wrap.textContent = "";
      list.forEach(function (x) {
        var b = btn(null, label ? label(x) : x, function () { tap(x); paint(); });
        b.setAttribute("role", role);
        b.setAttribute("aria-checked", is(x) ? "true" : "false");
        wrap.appendChild(b);
      });
    }
    paint();
  }
  function meLabel(n) { return n === me() ? "أنا" : n; }
  /* This phone's own name first. */
  function names() { var a = S.people.slice(), i = a.indexOf(me()); if (i > 0) { a.splice(i, 1); a.unshift(me()); } return a; }

  function openForm(old) {
    var by = old ? old.by : S.people.indexOf(me()) >= 0 ? me() : S.people[0], cur = old ? old.cur : lsGet(CUR_KEY) === "sar" ? "sar" : "kwd";
    var id = old ? old.id : newId(), saving = false, code = CODE;
    var inSheet = !!old && RAW.ex.some(function (e) { return e.id === old.id; });
    var f = openSheet(old ? "عدّل المصروف" : "أضف مصروف", save);
    var what = field(f, "شنو شريت؟", 40);
    what.placeholder = "مثلاً أغراض الجمعية";
    var amt = field(f, "المبلغ", 12, "decimal"), m = el("div", "sp-money"), cs = el("div", "sp-cur");
    f.appendChild(m);
    m.appendChild(amt);
    m.appendChild(cs);
    cs.setAttribute("role", "radiogroup");
    cs.setAttribute("aria-label", "العملة");
    var rateIn = null;
    choices(cs, ["kwd", "sar"], "radio", function (x) { return x === cur; }, function (x) { cur = x; if (x === "sar" && !RAW.rate) getRate(); }, function (x) { return x === "sar" ? "ريال" : "دينار"; });
    if (cur === "sar" && !RAW.rate) getRate();
    var bl = el("p", "pk-lbl", "منو دفع؟"), bc = el("div", "pk-chips"), all = names();
    if (all.indexOf(by) < 0) all.unshift(by);
    bc.setAttribute("role", "radiogroup");
    bc.setAttribute("aria-label", "منو دفع؟");
    f.appendChild(bl);
    f.appendChild(bc);
    choices(bc, all, "radio", function (x) { return x === by; }, function (x) { by = x; }, meLabel);
    /* Everyone, unless he says otherwise. */
    var pool = names(), on = {}, open = !!(old && old.on.length);
    if (old) old.on.forEach(function (n) { if (pool.indexOf(n) < 0) pool.push(n); });
    pool.forEach(function (n) { on[n] = !open || old.on.indexOf(n) >= 0; });
    var line = el("div", "sp-on"), oc = el("div", "pk-chips");
    f.appendChild(line);
    f.appendChild(oc);
    function paintOn() {
      line.textContent = "";
      line.appendChild(el("span", null, open ? "على منو؟" : "على الكل، " + persons(pool.length)));
      if (!open && pool.length > 1) line.appendChild(btn(null, "غيّر", function () { open = true; paintOn(); }, "غيّر على منو"));
      oc.hidden = !open;
      if (open) choices(oc, pool, "checkbox", function (x) { return on[x]; }, function (x) { on[x] = !on[x]; }, meLabel);
    }
    paintOn();
    var rateBox = el("div");
    f.appendChild(rateBox);
    var ok = submitBtn(f, "احفظ");
    if (old) {
      what.value = old.what;
      amt.value = String(old.amt);
      var sure = false, del = btn("sp-del", "احذف المصروف", function () {
        if (!sure) { sure = true; del.textContent = "أكيد؟ اضغط مرة ثانية"; return; }
        del.disabled = ok.disabled = true;
        var mine = sheet, op = { code: CODE, me: me(), id: old.id, del: true, edit: inSheet };
        send1(op).then(function (done) {
          if (sheet === mine) closeSheet();
          if (!done) K().toast("انحذف من تلفونك، وينحذف عند الكل إذا رجع النت.");
        });
      });
      f.appendChild(del);
    } else setTimeout(function () { try { what.focus(); } catch (e) {} }, 50);

    function save() {
      if (saving) return;
      var w = what.value.replace(/\s+/g, " ").trim(), a = amount(amt.value);
      if (!w) { K().toast("اكتب شنو شريت."); what.focus(); return; }
      if (!(a > 0)) { K().toast("اكتب المبلغ بالأرقام."); amt.focus(); return; }
      if (a > 100000) { K().toast("المبلغ وايد كبير."); amt.focus(); return; }
      var who = pool.filter(function (n) { return on[n]; });
      if (!who.length) { K().toast("اختار على منو."); return; }
      saving = ok.disabled = true;
      ok.textContent = "لحظة…";
      function again() { saving = ok.disabled = false; ok.textContent = "احفظ"; }
      var mine = sheet;
      /* For riyals before the kashta has a rate: what he wrote, else the last one this phone got
         (a fresh one is asked for when it goes up), else ask. */
      var typed = rateIn ? amount(rateIn.value) : 0, need = cur === "sar" && !RAW.rate, known = typed || Number(lsGet(RATE_KEY)) || (S.rate || 0);
      (need && !known ? getRate() : Promise.resolve(need ? known : 0)).then(function (rate) {
        if (sheet !== mine) return;
        if (need && !(rate >= 1 && rate <= 100)) {
          again();
          if (!rateIn) rateIn = field(rateBox, "الدينار بكم ريال؟", 8, "decimal");
          K().toast("ما قدرت أجيب سعر الصرف، اكتبه.");
          rateIn.focus();
          return;
        }
        var op = { code: code, me: me(), id: id, x: { what: w, amt: a, cur: cur, by: by, on: who.length === pool.length ? [] : who }, edit: inSheet, rate: rate, typed: !!typed };
        lsSet(CUR_KEY, cur);
        send1(op).then(function (done) {
          if (sheet === mine) closeSheet();
          if (!done) K().toast(KEPT_MSG);
        });
      });
    }
  }

  function openPeople() {
    if (!S) return;
    var f = openSheet("القطية على منو؟", add), list = el("div", "sp-names"), pin = K().ownerPin();
    f.appendChild(list);
    function paint() {
      list.textContent = "";
      names().forEach(function (n) {
        var row = el("div", "sp-row");
        row.appendChild(txt(n + (n === me() ? " (أنت)" : "")));
        if (pin && n !== me()) {
          var b = btn("sp-undo", "شيله", function () { b.disabled = true; change("splitPerson", [pin, n, false]).then(function () { if (sheet && list.isConnected) paint(); }); }, "شيل " + n + " من القطية");
          row.appendChild(b);
        }
        list.appendChild(row);
      });
    }
    paint();
    var w = el("div", "sp-add"), i = el("input"), b = el("button", null, "أضف"), busy = false;
    i.type = "text"; i.maxLength = 30; i.autocomplete = "off"; i.placeholder = "اسم شخص ثاني وياكم";
    i.setAttribute("aria-label", "اسم الشخص");
    b.type = "submit";
    w.appendChild(i);
    w.appendChild(b);
    f.appendChild(w);
    var done = btn("pk-main", "تم", closeSheet);
    f.appendChild(done);
    function add() {
      var n = i.value.replace(/\s+/g, " ").trim();
      if (!n || busy) { i.focus(); return; }
      busy = b.disabled = true;
      change("splitPerson", ["", n, true]).then(function (r) {
        busy = b.disabled = false;
        if (r && r.ok) i.value = "";
        if (sheet && list.isConnected) paint();
      });
    }
  }

  function openRate() {
    var f = openSheet("سعر الصرف", function () {
      var v = amount(i.value);
      if (!(v >= 1 && v <= 100)) { K().toast("اكتب السعر بالأرقام."); i.focus(); return; }
      ok.disabled = true;
      change("splitRate", [K().ownerPin(), v]).then(function (r) { if (r && r.ok) closeSheet(); else ok.disabled = false; });
    });
    var i = field(f, "الدينار بكم ريال؟", 8, "decimal"), ok = submitBtn(f, "احفظ");
    i.value = num(S.rate, 2);
    setTimeout(function () { try { i.focus(); i.select(); } catch (e) {} }, 50);
  }

  function send() {
    if (!S) return;
    var t = encodeURIComponent(summary(S, K().name() || "الكشتة", K().link()));
    window.location.href = (/iPhone|iPad|Android/i.test(navigator.userAgent) ? "whatsapp://send?text=" : "https://wa.me/?text=") + t;
  }

  window.KashtaSplit = {
    open: function (code) {
      CODE = code; stale = false; step++;
      RAW = readKept(code);
      S = RAW ? merge(RAW, code) : null;
      if (!box) {
        box = document.getElementById("splitView");
        box.appendChild(el("div"));
        var bar = el("div", "pk-bar");
        /* Back is here too: on Abdullah's iPhone the top bar was stuck under the clock and could
           not be tapped (25 Dec 2026), and this page has no tabs to leave by. */
        var back = btn("sp-back", null, function () { document.getElementById("backHome").click(); }, "رجوع للكشتة");
        back.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12h15M13 6l6 6-6 6"/></svg><span>رجوع</span>';
        bar.appendChild(back);
        bar.appendChild(btn("pk-main", "أضف مصروف", function () { openForm(null); }));
        bar.appendChild(btn("pk-sec", "واتساب", send, "أرسل القطية واتساب"));
        box.appendChild(bar);
      }
      draw();
      ask();
      clearInterval(timer);
      timer = setInterval(function () { if (!document.hidden && !sheet) ask(); }, 30000);
    },
    close: function () { CODE = ""; RAW = S = null; step++; clearInterval(timer); closeSheet(); }
  };
  (window.KashtaBusy = window.KashtaBusy || []).push(function () { return !!sheet; });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheet(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && CODE && !sheet) ask(); });

  /* What waits goes up whichever page of the site is open here, not only «القطية». */
  markWait();
  function later() { if (!document.hidden && ops().length) flush(); }
  setTimeout(later, 4000);
  setInterval(later, 60000);
  window.addEventListener("online", function () { setTimeout(function () { later(); if (CODE && !sheet) ask(); }, 1000); });
  document.addEventListener("visibilitychange", later);
})();
