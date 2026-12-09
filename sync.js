/* حسابي (Abdullah, 9 Dec 2026: «مساراتي ومواقعي تكون محفوظة على حسب المستخدم»).
   Optional. With an account, what the site keeps on this phone (paths and places, trips, kashtas,
   settings) is also kept with the account, so the same name and code on another phone or iPad
   bring it all back. Everything still lives on the phone and works without net; this only sends
   what changed when there is net, and takes what changed on the other devices.

   How: every page loads this file. It notices when the page saves one of the keys below and,
   a moment later, sends it. For each key it remembers the copy last agreed with the account (a
   short fingerprint, and for lists each item's fingerprint), so it knows what changed here and
   what changed there. A list that changed on both sides is put together item by item: what was
   added on either side stays, what was deleted on either side goes. Anything else that changed on
   both: this phone wins, except right after signing in, when the account wins.

   window.KashtaAcct: state(), create(name, pin), login(name, pin), setPin(pin), logout(), sync(), counts(). A
   page that wants to redraw when something arrives listens for the "kashta-sync" event
   (detail.keys: what changed). */
(function () {
  var API_URL = "https://script.google.com/macros/s/AKfycbwut5GXOptvwtevGKaK68E0LcyDpaDStXCOuZVQK2Fr-kAke0t8rQYhJ1Tw3Cou53gf4A/exec";
  var ACCT = "kashta-acct", META = "kashta-acct-meta";
  var KEYS = ["trackme-tracks", "trackme-marks", "trackme-me", "trackme-orient", "trackme-sat", "trackme-showtracks",
    "kashta-plans", "kashta-group-list", "kashta-group-name", "kashta-last", "kashta-points", "kashta-theme",
    "kashta-calc-v1", "wxSaved", "wxPlace", "kashta-wxwatch"];
  var PREFIX = ["trackme-p:", "kashta-group-pin:"];
  var LISTS = { "trackme-tracks": 1, "trackme-marks": 1, "kashta-plans": 1, "kashta-group-list": 1, "wxSaved": 1, "kashta-wxwatch": 1 };
  var PUSH_MAX = 800000;     /* letters per request, so a first sync with many paths goes in parts */

  var LS;
  try { LS = window.localStorage; } catch (e) { return; }
  if (!LS) return;
  var proto = Object.getPrototypeOf(LS), rawSet = proto.setItem, rawRemove = proto.removeItem;

  function synced(k) {
    if (KEYS.indexOf(k) >= 0) return true;
    for (var i = 0; i < PREFIX.length; i++) if (k.indexOf(PREFIX[i]) === 0) return true;
    return false;
  }
  function get(k) { try { return LS.getItem(k); } catch (e) { return null; } }
  function json(s, d) { try { var v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } }
  function put(k, v) {
    APPLYING = true;
    try { if (v == null) rawRemove.call(LS, k); else rawSet.call(LS, k, v); return true; }
    catch (e) { return false; }
    finally { APPLYING = false; }
  }
  /* A short fingerprint of a text (FNV-1a), enough to tell whether it changed. */
  function fp(s) {
    if (s == null) return "0";
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(36) + "." + s.length.toString(36);
  }
  function idOf(x) { return typeof x === "string" ? "s:" + x : x && typeof x === "object" && x.id != null ? "i:" + x.id : null; }
  function ids(s) {
    var a = json(s, null), out = {};
    if (!Array.isArray(a)) return null;
    a.forEach(function (x) { var id = idOf(x); if (id) out[id] = fp(JSON.stringify(x)); });
    return out;
  }

  var acct = json(get(ACCT), null), meta = json(get(META), {}) || {};
  var APPLYING = false, timer = 0, running = null, again = false;
  function saveAcct() { put(ACCT, acct ? JSON.stringify(acct) : null); }
  function saveMeta() { put(META, JSON.stringify(meta)); }
  function remember(k, v, r) {
    var m = { h: fp(v), r: r || 0 };
    if (LISTS[k]) m.ids = ids(v) || {};
    meta[k] = m;
  }
  function changedHere(k) {
    var m = meta[k], v = get(k);
    return m ? fp(v) !== m.h : v != null;
  }

  /* The page saved something: send it in a moment (several saves in a row go together). */
  function touched(k) {
    if (APPLYING || !acct || !synced(k)) return;
    clearTimeout(timer);
    timer = setTimeout(sync, 2500);
    say();
  }
  proto.setItem = function (k, v) { rawSet.call(this, k, v); if (this === LS) touched(String(k)); };
  proto.removeItem = function (k) { rawRemove.call(this, k); if (this === LS) touched(String(k)); };

  /* A list changed on both sides: put it together item by item. */
  function mergeList(k, here, there, base) {
    var a = json(here, []), b = json(there, []);
    if (!Array.isArray(a)) a = [];
    if (!Array.isArray(b)) b = [];
    base = base || {};
    var inA = {}, inB = {}, out = [], seen = {};
    a.forEach(function (x) { var id = idOf(x); if (id) inA[id] = x; });
    b.forEach(function (x) { var id = idOf(x); if (id) inB[id] = x; });
    function pick(id) {
      var x = inA[id], y = inB[id];
      if (x && y) return base[id] && fp(JSON.stringify(x)) !== base[id] ? x : y;   /* edited here: here */
      if (x) return base[id] && fp(JSON.stringify(x)) === base[id] ? null : x;      /* gone there, kept here unless edited */
      return base[id] ? null : y;                                                    /* new there, or gone here */
    }
    a.forEach(function (x) {
      var id = idOf(x);
      if (!id || seen[id]) return;
      seen[id] = 1;
      var p = pick(id);
      if (p) out.push(p);
    });
    b.forEach(function (y, i) {
      var id = idOf(y);
      if (!id || seen[id]) return;
      seen[id] = 1;
      var p = pick(id);
      if (p) { if (i === 0) out.unshift(p); else out.push(p); }
    });
    return JSON.stringify(out);
  }

  /* What came from the account for one key. Returns true if this phone's copy changed. */
  function take(k, it, fresh) {
    if (!synced(k)) return false;
    var here = get(k), m = meta[k];
    if (!changedHere(k) || here === it.v) {
      remember(k, it.v, it.r);
      if (here === it.v) return false;
      put(k, it.v);
      return true;
    }
    if (LISTS[k] && it.v != null && here != null) {
      var both = mergeList(k, here, it.v, m && m.ids);
      remember(k, it.v, it.r);           /* agreed with the account up to its copy; ours is sent next */
      if (both === here) return false;
      put(k, both);
      return true;
    }
    if (fresh && !m) { remember(k, it.v, it.r); put(k, it.v); return true; }   /* just signed in: the account wins */
    meta[k] = { h: (m && m.h) || "", r: it.r, ids: m && m.ids };               /* this phone wins: sent next */
    return false;
  }

  function call(fn, args) {
    return fetch(API_URL, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, credentials: "omit",
      body: JSON.stringify({ fn: fn, args: args || [] })
    }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (res) { if (!res || res.ok !== true) throw new Error((res && res.error) || "no answer"); return res.data; });
  }
  function signedOut(res) {
    if (res && res.reason === "token") { acct = null; saveAcct(); meta = {}; saveMeta(); say(); throw new Error("token"); }
    return res;
  }

  function localKeys() {
    var out = [];
    for (var i = 0; i < LS.length; i++) { var k = LS.key(i); if (k && synced(k)) out.push(k); }
    Object.keys(meta).forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); });
    return out;
  }

  function pull(fresh, changed) {
    return call("acctPull", [acct.token, acct.since || 0]).then(signedOut).then(function (res) {
      Object.keys(res.items || {}).forEach(function (k) { if (take(k, res.items[k], fresh)) changed[k] = 1; });
      acct.since = res.now || acct.since || 0;
      saveMeta(); saveAcct();
      if (res.more) return pull(fresh, changed);
    });
  }
  function push(changed, round) {
    var batch = {}, size = 0, sent = {}, left = false;
    localKeys().forEach(function (k) {
      if (!changedHere(k)) return;
      var v = get(k), n = v ? v.length : 0;
      if (size && (size + n > PUSH_MAX || Object.keys(batch).length >= 250)) { left = true; return; }
      batch[k] = { v: v, r: (meta[k] && meta[k].r) || 0 };
      sent[k] = v; size += n;
    });
    if (!Object.keys(batch).length) return Promise.resolve();
    return call("acctPush", [acct.token, batch]).then(signedOut).then(function (res) {
      Object.keys(res.saved || {}).forEach(function (k) { remember(k, sent[k], res.saved[k]); });
      (res.skipped || []).forEach(function (k) { remember(k, sent[k], (meta[k] && meta[k].r) || 0); });
      var clash = Object.keys(res.conflict || {});
      clash.forEach(function (k) { if (take(k, res.conflict[k], false)) changed[k] = 1; });
      saveMeta();
      if ((clash.length || left) && round < 40) return push(changed, round + 1);
    });
  }

  /* One round: take what changed there, then send what changed here. */
  function sync(fresh) {
    if (!acct) return Promise.resolve(false);
    if (running) { again = true; return running; }
    clearTimeout(timer);
    if (navigator.onLine === false) { say(); return Promise.resolve(false); }
    var changed = {};
    STATE = "busy"; say();
    running = pull(fresh === true, changed).then(function () { return push(changed, 0); }).then(function () {
      if (acct) { acct.at = Date.now(); saveAcct(); }
      STATE = "ok";
    }, function () { STATE = acct ? "fail" : "out"; }).then(function () {
      running = null;
      var keys = Object.keys(changed);
      if (keys.length) {
        if (changed["kashta-theme"]) document.documentElement.setAttribute("data-theme", get("kashta-theme") === "dark" ? "dark" : "light");
        try { window.dispatchEvent(new CustomEvent("kashta-sync", { detail: { keys: keys } })); } catch (e) {}
      }
      say();
      if (again) { again = false; setTimeout(sync, 500); }
      return keys.length > 0;
    });
    return running;
  }

  var STATE = "idle", watchers = [];
  function pending() { return !!acct && localKeys().some(changedHere); }
  function state() {
    return acct ? { name: acct.name, at: acct.at || 0, busy: STATE === "busy", failed: STATE === "fail", waiting: pending() } : null;
  }
  function say() { var s = state(); watchers.forEach(function (fn) { try { fn(s); } catch (e) {} }); }

  function signIn(fn, name, pin) {
    return call(fn, [name, pin]).then(function (res) {
      if (!res.ok) return res;
      acct = { name: res.name, token: res.token, since: 0, at: 0 };
      meta = {};
      saveAcct(); saveMeta();
      return sync(fn === "acctLogin").then(function (changed) { return { ok: true, changed: changed, failed: STATE === "fail", reset: !!res.reset }; });
    });
  }

  function counts() {
    var n = function (k) { var a = json(get(k), []); return Array.isArray(a) ? a.length : 0; };
    return { tracks: n("trackme-tracks"), marks: n("trackme-marks"), trips: n("kashta-plans"), kashtas: n("kashta-group-list") };
  }

  window.KashtaAcct = {
    state: state,
    create: function (name, pin) { return signIn("acctCreate", name, pin); },
    login: function (name, pin) { return signIn("acctLogin", name, pin); },
    setPin: function (pin) {
      if (!acct) return Promise.resolve({ ok: false, reason: "token" });
      return call("acctSetPin", [acct.token, pin]).then(function (res) { if (res && res.reason === "token") signedOut(res); return res; });
    },
    logout: function () { acct = null; meta = {}; saveAcct(); put(META, null); STATE = "idle"; say(); },
    sync: sync,
    counts: counts,
    watch: function (fn) { watchers.push(fn); }
  };

  window.addEventListener("online", function () { if (acct) sync(); });
  document.addEventListener("visibilitychange", function () { if (acct && document.visibilityState === "visible") sync(); });
  if (acct) setTimeout(sync, 800);
})();
