#!/usr/bin/env node
/* Scrapline: checks for the game's app code (src/app/): saves, the career's sums, Build and the Shop (0.1.82.2).
 *
 *   node tools/app-test.js        run every check, one line each, exit 1 if any fail (about ten seconds)
 *
 * It runs the script blocks of the built index.html in plain node with a pretend page: every element is a stand-in that
 * takes whatever it is given, the 3D view and the sound do nothing, there is no network (a check can hand in its own fetch)
 * and timers only run when a check says so. So it can't see how anything looks: that still needs a phone. Rebuild first
 * (node build.js); node tools/app-test.js <folder> tests another copy.
 * Zero dependencies (node >= 16). */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const ROOT = process.argv[2] || path.join(__dirname, "..");
const BLOCKS = [...fs.readFileSync(path.join(ROOT, "index.html"), "utf8").matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => !/^\s*[{[]/.test(s));

/* a stand-in element: keeps what is written to it, answers anything else with nothing */
function element(named) {
  const cls = new Set(), kept = { dataset: {}, hidden: false, innerHTML: "", textContent: "", value: "", children: [], childNodes: [], width: 0, height: 0, clientWidth: 390, clientHeight: 300, scrollTop: 0, parentNode: null, firstChild: null,
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), contains: c => cls.has(c), toggle: (c, on) => { on = on === undefined ? !cls.has(c) : !!on; if (on) cls.add(c); else cls.delete(c); return on; } },
    style: new Proxy({ setProperty() {}, removeProperty() {} }, { get: (o, k) => k in o ? o[k] : "", set: (o, k, v) => { o[k] = v; return true; } }),
    querySelector: () => element(), querySelectorAll: () => [], getElementsByTagName: () => [], closest: () => null, contains: () => false, getAttribute: () => null, hasAttribute: () => false,
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }) };
  return new Proxy(function () {}, { has: () => true, apply: () => element(), set: (o, k, v, self) => { kept[k] = v; if (k === "id" && named) named(v, self); return true; },
    get: (o, k) => k in kept ? kept[k] : k === Symbol.toPrimitive ? () => "" : k === Symbol.iterator ? function* () {} : k === "length" ? 0 : k === "then" ? undefined : (kept[k] = element()) });
}
/* load(stored, opts): the game, opened on that storage. Returns run(code), which runs code among the game's own names */
function load(stored, opts) {
  opts = opts || {}; const ls = Object.assign({}, stored), els = {}, T = { toasts: [], timers: [], said: [], on: {} };
  const localStorage = { getItem: k => k in ls ? ls[k] : null, setItem(k, v) { if (opts.full) throw new Error("QuotaExceededError"); ls[k] = String(v); }, removeItem: k => { delete ls[k]; }, key: i => Object.keys(ls)[i], get length() { return Object.keys(ls).length; } };
  const none = new Set(["coach", "fov", "bkBar", "svBar"]);   // drawn only when needed, so not on the page yet
  const document = { getElementById: id => els[id] || (none.has(id) ? null : els[id] = element()), createElement: () => element((id, e) => { els[id] = e; }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, execCommand: () => true,
    documentElement: element(), body: element(), head: element(), hidden: false, readyState: "loading", activeElement: null, fonts: { load: async () => [], ready: Promise.resolve() } };
  const g = { console, T, localStorage, document, navigator: { userAgent: "node", onLine: true }, location: { href: "http://127.0.0.1/", hostname: "127.0.0.1", search: "", hash: "", protocol: "http:", origin: "http://127.0.0.1", reload() { T.reloaded = true; } },
    performance: { now: () => Date.now() }, setTimeout: f => { T.timers.push(f); return T.timers.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener(k, f) { (T.on[k] = T.on[k] || []).push(f); }, removeEventListener() {}, getComputedStyle: () => ({ getPropertyValue: () => "", display: "block" }), confirm: m => { T.said.push(m); return opts.no !== true; },
    fetch: opts.fetch || (() => Promise.reject(new Error("no network here"))), TextEncoder, TextDecoder, atob, btoa, URL, URLSearchParams, Blob, crypto: require("crypto").webcrypto, screen: { width: 390, height: 844 }, innerWidth: 390, innerHeight: 844, devicePixelRatio: 2,
    Audio: function () { return element(); }, Image: function () { return element(); }, MutationObserver: class { observe() {} }, ResizeObserver: class { observe() {} disconnect() {} }, __ld() {}, __ldFail() {}, __ldDone() {}, __ldGo(f) { g.__start = f; } };
  g.window = g; g.self = g; g.globalThis = g; vm.createContext(g);
  /* a block that needs three.js or a real page stops here on its own; the ones this file tests (the sim and the app) must not */
  BLOCKS.forEach((s, i) => { try { vm.runInContext(s, g, { filename: "block" + i }); } catch (e) { if (/const TABS=|SCRAP_SIM=\(/.test(s)) throw e; } });
  const run = c => vm.runInContext(c, g);
  run("toast=function(m){T.toasts.push(String(m));};toast.hold=false;__ldGo=f=>{};");
  Object.assign(run, { T, ls, els, start() { run("start()"); return run; }, json: c => JSON.parse(run("JSON.stringify(" + c + ")")) });
  return run;
}
/* a new career with the starter bot fitted, two weeks in, in a page that has been opened before */
const career = (stored, opts) => { const r = load(stored, opts); r("loadSaved();ST().sound=false;ST().seen=true;ST().tutDone=true;S.mode='career';crStart();S.career.seed=77;(()=>{const b=bBot('beetle');b.cfg=clone(b.draft);bNormed.add(b.cfg);})();ST().buildCls='beetle';save();"); return r; };
const wait = () => new Promise(r => setTimeout(r, 15));

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

/* ---- saving (app/state.js) ---- */
check("a tab left open never saves over a newer game from another tab (1.1)", () => {
  const a = career(), b = load(a.ls); b("loadSaved();S.career.week=9;S.career.money=7777;save();");
  Object.assign(a.ls, b.ls);   // the two tabs share one storage
  a("S.career.week=2;save();");
  assert.strictEqual(JSON.parse(a.ls["scr-save"]).career.week, 9, "the old tab wrote over week 9");
  assert.strictEqual(a("savSt"), "other"); assert(/another tab/.test(a("SAV_BAR[savSt][0]")));
  const c = career(); c("S.career.week=5;save();S.career.week=6;save();");   // one tab on its own just saves
  assert.strictEqual(JSON.parse(c.ls["scr-save"]).career.week, 6); assert.strictEqual(c("savSt"), "");
});
check("a save the game can't read stays where it is until the player starts over or restores (1.10)", () => {
  const good = career().ls["scr-save"], newer = JSON.stringify(Object.assign(JSON.parse(good), { v: 99 }));
  for (const bad of [newer, good.slice(0, -40)]) {
    const r = load({ "scr-save": bad }).start(); r("ST().seen=true;S.mode='career';crStart();save();showTab('shop');");
    assert.strictEqual(r.ls["scr-save"], bad, "the unread save was written over"); assert.strictEqual(r("savSt"), "unread");
    const code = load({ "scr-save": good }); code("loadSaved()"); const c = code("buCode()");
    assert.strictEqual(r(`buRestore(${JSON.stringify(c)},{textContent:"",scrollIntoView(){}})`), true);
    assert.strictEqual(r("savSt"), ""); assert.strictEqual(JSON.parse(r.ls["scr-save"]).career.week, 1);
  }
});
check("when the browser won't save, the game says so until a save works (1.11)", () => {
  const o = {}, r = career(null, o); assert.strictEqual(r("mSafe().txt"), "Only on this phone");
  o.full = true; r("save()"); assert.strictEqual(r("savSt"), "fail"); assert.strictEqual(r("mSafe().txt"), "Not saving"); assert(!/Saved as you play/.test(r("mPhoneNote()")));
  o.full = false; r("save()"); assert.strictEqual(r("savSt"), ""); assert(/Saved as you play/.test(r("mPhoneNote()")));
});

/* ---- cloud backup (app/cloud.js): the Worker is a stand-in here, with the real one's rule for `over` (Kelbo.Website
   .github/worker/saves.js). lose: the next copy lands but its answer doesn't come back; before: runs as the next copy
   arrives, just ahead of it; old: answers carry no receivedAt; off: no network ---- */
const worker = () => { const w = { copy: null, puts: 0, looks: 0, sent: [], at: 1e12 };
  const say = (status, o) => ({ ok: status < 400, status, json: async () => { const a = Object.assign({}, o); if (w.old) delete a.receivedAt; return a; } });
  w.fetch = async (u, o) => {
    if (w.off || !u.startsWith("https://saves.longlight.games/v1/scrapline/")) throw new Error("offline");
    if (!o || !o.method) { w.looks++; return w.copy ? say(200, w.copy) : say(404, {}); }
    const b = JSON.parse(o.body), first = w.before; w.sent.push(b); w.before = null; if (first) await first();
    if (b.over !== undefined && b.over !== (w.copy ? w.copy.receivedAt : 0)) return say(409, { error: "another copy is there", receivedAt: w.copy ? w.copy.receivedAt : 0 });
    w.puts++; w.copy = { savedAt: b.savedAt, code: b.code, receivedAt: ++w.at };
    if (w.lose) { w.lose = false; throw new Error("the answer got lost"); }
    return say(200, { ok: true, receivedAt: w.copy.receivedAt }); };
  return w; };
const online = (r, w) => r.json(`buRead(${JSON.stringify(w.copy.code)}).data.save.career.week`);
check("two phones on one cloud code: the older one never writes over the newer game, and asks which to keep (1.2)", async () => {
  const w = worker(), a = career(null, w); a("S.career.week=3;save();clState().on=true;clDirty=true;clSend(false)"); await wait();
  assert.strictEqual(online(a, w), 3); assert(a("clState().last") > 0); assert.strictEqual(a("clErr"), "");
  const b = career(null, w); b(`clFind(${JSON.stringify(a("clState().code"))},document.getElementById("clErr"))`); await wait();
  assert.strictEqual(b("S.career.week"), 3); b("S.career.week=8;save();clSend(false)"); await wait(); assert.strictEqual(online(a, w), 8, "phone B's own next copy should go up");
  const a2 = load(a.ls, w).start(); a2("showTab('shop');S.career.money+=1;save();clSend(false)"); await wait();
  assert.strictEqual(online(a, w), 8, "the old phone wrote over week 8"); assert.strictEqual(a2("clStatus()"), "Paused");
  assert(/week 8/.test(a2("clInfo()")) && /week 3/.test(a2("clInfo()"))); assert(!/data-cl-two hidden/.test(a2("clHtml()"))); assert.strictEqual(a2("mPlaces()"), 1);
  a2("clDirty=true;clSend(true)"); await wait(); assert.strictEqual(online(a, w), 8, "it went up as the page closed");
  a2("clKeep()"); await wait(); assert.strictEqual(online(a, w), 3); assert.strictEqual(a2("clErr"), "");
  b("S.career.week=9;save();clSend(false)"); await wait(); assert.strictEqual(b("clStatus()"), "Paused");
});
check("a phone that restored before 0.1.82.2 (no fingerprint) still sends its next copy (1.2)", async () => {
  const w = worker(), a = career(null, w); a("clState().on=true;clDirty=true;clSend(false)"); await wait();
  a("clState().fp='';clState().last=" + w.copy.savedAt + ";S.career.week=4;save();clSend(false)"); await wait(); assert.strictEqual(online(a, w), 4);
});
check("a save the game couldn't read never sends an empty game to the cloud (1.10)", async () => {
  const w = worker(), a = career(null, w); a("S.career.week=5;save();clState().on=true;clDirty=true;clSend(false)"); await wait();
  const r = load(Object.assign({}, a.ls, { "scr-save": a.ls["scr-save"].slice(0, -40) }), w).start(); r("showTab('shop');clForce=clDirty=true;clSend(false)"); await wait();
  assert.strictEqual(online(a, w), 5);
});
check("a copy made by a newer version of the game is never replaced (0.1.82.5)", async () => {
  const w = worker(), a = career(null, w); a("S.career.week=3;save();clState().on=true;clDirty=true;clSend(false)"); await wait();
  const own = w.copy.code;
  for (const code of [own.replace("SCR1:", "SCR2:"), a("(()=>{const d=buMake();d.save.v=99;return buCode(d)})()")]) {
    w.copy = Object.assign({}, w.copy, { code }); const puts = w.puts;
    a("S.career.week++;save();clSend(false)"); await wait(); assert.strictEqual(w.puts, puts); assert.strictEqual(w.copy.code, code); assert.strictEqual(a("clErr"), "failed"); }
  w.copy = Object.assign({}, w.copy, { code: own }); a("clSend(false)"); await wait(); assert.strictEqual(a("clErr"), ""); assert.strictEqual(online(a, w), 5);
});
/* two phones on one code, both up to date: a at week 3, b restored from it */
const pair = async w => { const a = career(null, w); a("S.career.week=3;save();clState().on=true;clDirty=true;clSend(false)"); await wait();
  const b = career(null, w); b(`clFind(${JSON.stringify(a("clState().code"))},document.getElementById("clErr"))`); await wait(); return [a, b]; };
const play = (r, week, leaving) => r(`S.career.week=${week};save();clSend(${!!leaving})`);
const quiet = (r, why) => { assert.strictEqual(r("clErr"), "", why); assert.strictEqual(r("clThere"), null, why); assert(!/Another phone/.test(r("T.toasts.join()")), why); };
check("two phones saving in the same second: the second copy is refused and that phone is asked (0.1.82.4)", async () => {
  const w = worker(), [a, b] = await pair(w); assert.strictEqual(w.sent[0].over, 0, "the first copy says there was none");
  w.before = async () => { play(b, 8); await wait(); }; play(a, 4); await wait(); await wait();
  assert.strictEqual(online(a, w), 8, "phone A wrote over phone B"); assert.strictEqual(a("clStatus()"), "Paused"); assert(/week 8/.test(a("clInfo()"))); quiet(b);
  /* keep this one replaces only the copy that was shown */
  play(b, 9); await wait(); a("clKeep()"); await wait(); assert.strictEqual(online(a, w), 9); assert(/week 9/.test(a("clInfo()")));
  w.before = async () => { play(b, 10); await wait(); }; a("clKeep()"); await wait(); await wait(); assert.strictEqual(online(a, w), 10); assert(/week 10/.test(a("clInfo()")));
  a("clKeep()"); await wait(); assert.strictEqual(online(a, w), 4); assert.strictEqual(a("clStatus()"), "Backed up just now");
});
check("two phones making the first copy under one code at once: neither is lost (0.1.82.4)", async () => {
  const w = worker(), [a, b] = await pair(w); w.copy = null; w.before = async () => { play(b, 8); await wait(); }; play(a, 4); await wait(); await wait();
  assert.strictEqual(online(a, w), 8); assert.strictEqual(a("clStatus()"), "Paused");
});
check("a copy that landed without its answer is this phone's own: no alarm, then or after a reload (0.1.82.4)", async () => {
  const w = worker(), [a] = await pair(w); w.lose = true; play(a, 4); await wait(); assert.strictEqual(online(a, w), 4); assert.strictEqual(a("clErr"), "failed");
  a("clSend(false)"); await wait(); quiet(a); play(a, 5); await wait(); quiet(a); assert.strictEqual(online(a, w), 5);
  /* lost again, then the page closes on a newer game: that one is refused, and the next visit sorts it out */
  w.lose = true; play(a, 6); await wait(); play(a, 7, true); await wait(); assert.strictEqual(online(a, w), 6);
  const a2 = load(a.ls, w).start(); a2("showTab('shop');S.career.money+=1"); play(a2, 7); await wait(); quiet(a2, "its own copy looked like another phone's"); assert.strictEqual(online(a2, w), 7);
});
check("a copy sent as the page closes says what it replaces, and the next visit is quiet (0.1.82.4)", async () => {
  const w = worker(), [a, b] = await pair(w); const at = w.copy.receivedAt; w.lose = true; play(a, 4, true); await wait();
  assert.strictEqual(w.sent[w.sent.length - 1].over, at); assert.strictEqual(online(a, w), 4);
  const a2 = load(a.ls, w).start(); a2("showTab('shop')"); play(a2, 5); await wait(); quiet(a2); assert.strictEqual(online(a2, w), 5);
  play(b, 8, true); await wait(); assert.strictEqual(online(a2, w), 5, "a closing page wrote over the other phone"); 
  b("clSend(false)"); await wait(); assert.strictEqual(b("clStatus()"), "Paused");   // still open after all: it looks and asks
});
check("a copy still on its way when the game is opened again is no other phone's (0.1.82.4)", async () => {
  const w = worker(), [a] = await pair(w); let a2; const hold = w.fetch; let land;
  w.fetch = (u, o) => o && o.method ? new Promise(r => { land = () => r(hold(u, o)); }) : hold(u, o);
  const c = load(a.ls, w).start(); c("showTab('shop');clOkAt=Date.now();clOver=" + w.copy.receivedAt); play(c, 4, true); await wait(); w.fetch = hold;
  a2 = load(c.ls, w).start(); a2("showTab('shop')"); w.before = async () => { land(); await wait(); }; play(a2, 5); await wait(); await wait();
  quiet(a2); assert.strictEqual(online(a2, w), 5);
});
check("a refused copy looks once more, never in a loop, and normal play makes no extra requests (0.1.82.4)", async () => {
  const w = worker(), [a] = await pair(w); let l = w.looks, n = w.sent.length; play(a, 4); await wait(); assert.deepStrictEqual([w.looks - l, w.sent.length - n], [1, 1]);
  const real = w.fetch; l = w.looks; n = w.sent.length; w.fetch = async (u, o) => o && o.method ? (w.sent.push(1), { ok: false, status: 409, json: async () => ({ receivedAt: 5 }) }) : real(u, o);
  const b = load(a.ls, w).start(); b("showTab('shop')"); play(b, 5); await wait(); assert.deepStrictEqual([w.looks - l, w.sent.length - n], [2, 2]); assert.strictEqual(b("clErr"), "failed");
});
check("a cloud answer with no receivedAt: copies go up as they always did (0.1.82.4)", async () => {
  const w = worker(); w.old = true; const [a, b] = await pair(w); play(a, 4); await wait(); assert.strictEqual(online(a, w), 4); assert(!("over" in w.sent[w.sent.length - 1])); quiet(a);
  play(b, 8); await wait(); assert.strictEqual(b("clStatus()"), "Paused");
});
check("a second tab's copy is this phone's own (0.1.82.4)", async () => {
  const w = worker(), [a] = await pair(w), b = load(a.ls, w).start(); b("showTab('shop')");
  w.lose = true; play(a, 4); await wait(); Object.assign(b.ls, a.ls); b.T.on.storage.forEach(f => f({ key: "scr-cloud", newValue: a.ls["scr-cloud"] }));
  b("clForce=clDirty=true;clSend(false)"); await wait(); quiet(b);
});
check("switched off or offline, nothing is lost and nothing is sent (0.1.82.4)", async () => {
  const w = worker(), [a] = await pair(w); w.off = true; play(a, 4); await wait(); assert.strictEqual(online(a, w), 3); w.off = false; a("clSend(false)"); await wait(); quiet(a); assert.strictEqual(online(a, w), 4);
  const n = w.puts; a("S.career.week=5;save();clSend(false);clState().on=false"); await wait(); assert.strictEqual(w.puts, n, "it went up after backup was switched off"); play(a, 6); play(a, 7, true); await wait(); assert.strictEqual(w.puts, n);
  /* the key of an older version, with one unanswered copy, still loads */
  assert.deepStrictEqual(load({ "scr-cloud": '{"code":"K7QF2MXP9WCDHT4R","on":true,"last":5,"fp":"ab","tryFp":"cd"}' }).json("clState().tryFp"), ["cd"]);
});
check("cloud backup counts as a safe place only once a copy has gone up (1.12)", () => {
  const r = career(); r("clState().on=true;clState().code=clNew();"); assert.strictEqual(r("mPlaces()"), 1); r("clState().last=Date.now();"); assert.strictEqual(r("mPlaces()"), 2);
});

/* ---- damage and fitting (app/build.js, app/career.js) ---- */
const fit = "(cfg=>{const b=bBot('beetle');b.draft=Object.assign(clone(b.cfg),cfg);bNormed.add(b.draft);S.career.money=9000;S.career.hours=60;bFitDo();return b;})";
check("a new controller, battery or weapon doesn't carry the old one's failure (1.4)", () => {
  const r = career(), F = "S.bots.beetle.flags={esc:'right',smoke:true,cell:true,bent:true};S.bots.beetle.damage={electronics:3,battery:3,weapon:1};";
  r(F + fit + "({electronics:'failsafe'})"); assert.deepStrictEqual(r.json("S.bots.beetle.flags"), { smoke: true, cell: true, bent: true });
  r(F + fit + "({battery:'med'})"); assert.deepStrictEqual(r.json("S.bots.beetle.flags"), { esc: "right", bent: true });
  r(F + fit + "({weapon:'drum'})"); assert.deepStrictEqual(r.json("S.bots.beetle.flags"), { esc: "right", smoke: true, cell: true });
  /* a save already stuck is mended as it loads; a real failure stays */
  r("S.bots.beetle.flags={esc:'right',smoke:true};S.bots.beetle.damage={battery:3};S.parked={ant:{cfg:null,damage:{},flags:{cell:true}}};save();loadSaved();");
  assert.deepStrictEqual(r.json("S.bots.beetle.flags"), { smoke: true }); assert.deepStrictEqual(r.json("S.parked.ant.flags"), {});
});
check("another metal keeps the weapon's share of its damage (1.6)", () => {
  const r = career(); r("S.bots.beetle.damage={weapon:pitHp(SIM.evalBuild(S.bots.beetle.cfg),'weapon')};" + fit + "({weaponMaterial:'alu'})");
  assert.strictEqual(r("crBill('beetle').lines.find(l=>l.key==='weapon').state"), "destroyed");
  r("S.bots.beetle.damage={weapon:pitHp(SIM.evalBuild(S.bots.beetle.cfg),'weapon')/2};" + fit + "({weaponMaterial:'steel'})");
  assert(Math.abs(r("crBill('beetle').lines.find(l=>l.key==='weapon').lost") - 0.5) < 0.01);
  r(fit + "({weapon:'drum'})"); assert.strictEqual(r("S.bots.beetle.damage.weapon"), undefined, "a new weapon is whole");
});
check("the day's damage comes home whatever is done with the dials, and dials wait for the end of an event (1.5)", () => {
  const day = turn => { const r = career(); r("S.career.week=3;S.career.money=2000;CR.kit='none';crEnter();crQuick();"); assert(r("!!S.career.day"));
    if (turn === "tap") { r("T.toasts.length=0;bSet(c=>{c.tune=Object.assign({},c.tune,{bias:-1});})"); assert(/at an event/.test(r("T.toasts.join()"))); assert.strictEqual(r("S.bots.beetle.cfg.tune.bias"), 0); }
    if (turn === "old") r("S.bots.beetle.cfg.tune=Object.assign({},S.bots.beetle.cfg.tune,{bias:-1})");   // a save from before, already turned
    r("for(let k=0;S.career.day&&k<9;k++)crQuick();"); return r("crBill('beetle').cost"); };
  const home = day(); assert(home > 0); assert.strictEqual(day("tap"), home); assert(day("old") > 0);
});

check("a drawn league fight changes neither side's record with a rival (1.24)", () => {
  const r = career(); r("S.career.week=3;S.career.money=2000;CR.kit='none';crEnter();var DAY=S.career.day;DAY.field[1].rival=RIVALS[0].id;S.rivals={};");
  r("var nx={idx:[0,1],teams:null,bo:1,label:'first fight'},res=crSimMatch(DAY,nx.idx,null,1,true);res.Fs[0].winner=null;res.Fs[0].reason='judges';res.wt=res.teams[0];var XP=S.career.driverXp;crAfterMine(DAY,nx,res,false,false);");
  assert.strictEqual(r("DAY.fights[0].draw"), true); assert.deepStrictEqual(r.json("S.rivals"), {}); assert.strictEqual(r("S.career.driverXp-XP"), r("TIME.xp.sim"));
});
check("losing the tag team is no podium for a sponsor (1.19)", () => {
  const r = career(); r("S.career.results=[{y:S.career.year,w:20,seq:5,kind:'tag',place:2},{y:S.career.year,w:21,seq:6,kind:'club',place:2}];S.career.rep=999;");
  assert.strictEqual(r("tmProgress({id:SPONSORS.find(s=>s.target.top).id,y:S.career.year,seq:0}).have"), 1);
  assert.strictEqual(r("tmAfterEvent({kind:'tag',key:'x'},2)"), null); assert(r("tmAfterEvent({kind:'tag',key:'x'},1)"));
});
check("the pit checks fronts and dials against this season's limit (1.14)", () => {
  const r = career(); r("S.career.season=3;var C=clone(S.bots.beetle.cfg);C.armour={front:'alu',back:'alu',left:'alu',right:'alu',top:'alu'};");
  const g = r("bEv(C).totalG"); assert(g > 1500 && g < 1600, "the test bot should weigh between the two limits: " + g);
  assert(r("pitTunes(C).find(t=>t.k==='bias').steps.some(s=>s.ok)")); r("S.career.season=0"); assert(!r("pitTunes(C).find(t=>t.k==='bias').steps.some(s=>s.ok)"));
});

/* ---- buttons (Shop, start screen, tutorial) ---- */
check("a double tap never answers its own Sure? (1.3)", () => {
  const r = career(); r("var clock=1000;performance.now=()=>clock;S.career.week=16;save();var tapOn=k=>crClick({target:{closest:s=>s.startsWith('[data-cr]')?{dataset:{cr:k},disabled:false}:null}});");
  assert.strictEqual(r("shSure('ld:1')"), false); r("clock+=130"); assert.strictEqual(r("shSure('ld:1')"), false); r("clock+=600"); assert.strictEqual(r("shSure('ld:1')"), true);
  assert.strictEqual(r("tmSure('fire:x')"), false); r("clock+=130"); assert.strictEqual(r("tmSure('fire:x')"), false); r("clock+=600"); assert.strictEqual(r("tmSure('fire:x')"), true);
  r("tapOn('restart-ask');clock+=130;tapOn('restart-ask')"); assert.strictEqual(r("S.career.week"), 16); r("clock+=600;tapOn('restart-ask')"); assert.strictEqual(r("S.career.week"), 1);
  r("bDesigns().push({name:'Keeper',cfg:clone(draft())});var del=()=>bClick({target:{closest:s=>s==='[data-del]'?{dataset:{del:'d0'}}:null}});del();clock+=130;del()"); assert.strictEqual(r("bDesigns().length"), 1); r("clock+=600;del()"); assert.strictEqual(r("bDesigns().length"), 0);
});
check("a slot can't be loaded over a fight (1.18)", () => {
  const r = career(); r("S.career.week=7;localStorage.setItem(slotKey(1),JSON.stringify(S));S.career.week=2;document.documentElement.classList.add('infight');SH.ask='ld:1';shClick({target:{closest:s=>/shload/.test(s)?{dataset:{shload:'1'}}:null}});");
  assert.strictEqual(r("S.career.week"), 2); assert(/fight finish/.test(r("T.toasts.join()")));
});
check("a design saved during the tutorial is still there after it (1.15)", () => {
  const r = career(); r("tutStart();bDesigns().push({name:'Mine',cfg:clone(draft())});tutStop();");
  assert.deepStrictEqual(r.json("S.designs.beetle.map(d=>d.name)"), ["Mine"]); assert.strictEqual(r("S.career.week"), 1);
});
check("a restore or a loaded slot redraws the start screen under it (1.17)", () => {
  const code = career(); code("S.career.week=9;save()"); const c = code("buCode()"), r = load().start(); assert(/Twenty seasons/.test(r.els.introMain.innerHTML));
  r(`buRestore(${JSON.stringify(c)},{textContent:"",scrollIntoView(){}})`); assert(/week 9/.test(r.els.introMain.innerHTML));
});
check("without the 3D library a fight still opens (1.13)", () => {
  const r = career(); r("window.SCRAP_VIS=undefined;"); assert.strictEqual(r("ftGL()"), false); r("showTab('fight');ftStart();"); assert(r("FT.on&&FT.view2d"));
});

/* ---- codes (app/daily.js, app/reel.js) ---- */
check("a club-box fight from season 3 on can be shared and kept as a highlight; an arena made up by a code can't (1.8)", () => {
  const r = career(); r("S.career.season=2;var R=crFightRules('beetle','gemeinde'),c=S.bots.beetle.cfg,F=SIM.newFight({seed:5,arena:R.arena,rules:R.rules,bots:[{cfg:c,driver:{style:'auto',skill:0.9}},{cfg:c,driver:{style:'auto',skill:0.9}}]});for(let i=0;i<600;i++)SIM.stepFight(F);var L=SIM.fightResult(F).log;");
  assert.strictEqual(r("typeof R.arena"), "object"); assert.strictEqual(r("rcRead(rcCode(L)).arena.hazards.length"), 2); assert.strictEqual(r("rlSafeLog(L).arena.hazards.length"), 2);
  r("L.arena=Object.assign({},L.arena,{sizeM:50,hazards:L.arena.hazards.concat(Array(500).fill({type:'spinner',at:[0,0],J:1e9}))})"); assert.deepStrictEqual(r.json("rcRead(rcCode(L)).arena"), r.json("R.arena"));
  assert.throws(() => r("rcRead(rcCode(Object.assign({},L,{arena:{id:'__proto__',hazards:[]}})))"), /bad/);
  assert.strictEqual(r("rcRead(rcCode(L)+'\\n\\nSent from my phone').steps"), r("L.steps"));   // 1.16: the same reader
});

check("from season 2 Build shows the disc as the season's energy cap lets it turn (1.20)", () => {
  const r = career(); r("var C=clone(S.bots.beetle.cfg);C.weapon='vsp';C.tune=Object.assign({},C.tune,{volt:2});");
  assert(r("bEv(C).weapon.storedJ") > 150 && r("bnBuild(C).b.weapon.storedJ") > 150);
  r("S.career.season=2;");
  const w = r.json("bEv(C).weapon"); assert.strictEqual(w.storedJ, 150); assert(w.hitMaxJ < 150 && w.spinUpS > 0);
  assert.strictEqual(r("bnBuild(C).b.weapon.storedJ"), 150, "the bench kept last season's disc");
  r("var F=SIM.newFight({seed:1,rules:crFightRules('beetle').rules,bots:[{cfg:C},{cfg:SIM.TEST_BUILDS[0].cfg}]})");
  assert(Math.abs(r("F.bots[0].b.weapon.rpm") - w.rpm) < 1e-6, "Build and the fight disagree");
});

check("a test-dummy replay makes a code that can be watched, capped or not (1.20)", () => {
  const r = career(); r("var C=clone(S.bots.beetle.cfg);C.weapon='vsp';C.tune=Object.assign({},C.tune,{volt:2});");
  for (const season of [0, 2]) {   // 0: before the cap, 2: capped
    r(`S.career.season=${season};var F=SIM.newFight(SIM.benchDummySpec(bnBuild(C).b,SIM.BENCH_DUMMIES[0]));for(let i=0;i<60;i++)SIM.stepFight(F);var L=SIM.fightResult(F).log;`);
    assert.strictEqual(r("rcRead(rcCode(L)).rules.capJ"), season ? 150 : undefined, "season " + season);
  }
});

check("a career spar is fought under the season's disc cap, both sides and every round; the Sandbox is not (0.1.82.3)", () => {
  const r = career(); r("ftGo=F=>{FT.F=F;};var hot=c=>{c=clone(c);c.weapon='vsp';c.tune=Object.assign({},c.tune,{volt:2});return c;};var C=S.bots.beetle.cfg=hot(S.bots.beetle.cfg);bNormed.add(C);var opp0=ftOpp;ftOpp=(c,i)=>{const o=opp0(c,i);o.cfg=hot(o.cfg);return o;};");
  const disc = () => r.json("FT.F.bots.filter(o=>!o.mini).map(o=>o.b.weapon.storedJ)"), all = (list, ok) => list.length >= 2 && list.every(ok);
  const code = () => { r("for(let i=0;i<90;i++)SIM.stepFight(FT.F);var L=SIM.fightResult(FT.F).log,D=rcRead(rcCode(L));"); return r.json("D.rules"); };
  for (const mode of ["duel", "bo3"]) {
    r(`FT.mode='${mode}';S.mode='career';S.career.season=0;ftStart();`); assert(all(disc(), j => j > 150), "a cap in season 1"); assert.deepStrictEqual(code(), {});
    r("S.career.season=1;ftStart();"); assert(all(disc(), j => j === 150), mode + ": " + disc());
    assert.deepStrictEqual(code(), { capJ: 150 });
    if (mode === "bo3") { r("FT.bout.n=1;FT.bout.pits.push({mine:[],lost:null,theirs:[]});ftNextRound();"); assert(all(disc(), j => j === 150), "round 2: " + disc()); }
    r("S.mode='sandbox';S.bots.beetle={cfg:C,draft:clone(C)};ftStart();"); assert(all(disc(), j => j > 150), "a cap in the Sandbox"); assert.deepStrictEqual(code(), {});
  }
});

check("a spar's replay and code play out the same: a new one with its cap, an old one without (0.1.82.3)", () => {
  const r = career(); r("ftGo=F=>{FT.F=F;};var C=S.bots.beetle.cfg;C.weapon='vsp';C.tune=Object.assign({},C.tune,{volt:2});FT.style='auto';S.career.season=1;ftStart();");
  r("var run=F=>{while(!F.over)SIM.stepFight(F);return F;},sum=F=>JSON.stringify([F.n,F.reason,F.winner,F.bots.map(o=>[o.x,o.y,o.stats,SIM.damageTaken(o.b,o.st)])]);");
  r("var N=run(FT.F),NL=SIM.fightResult(N).log,O=run(SIM.newFight({seed:NL.seed,arena:NL.arena,bots:NL.bots})),OL=SIM.fightResult(O).log;");   // O: the same spar as it was fought before 0.1.82.3
  assert.notStrictEqual(r("sum(N)"), r("sum(O)"), "the cap made no difference, so this proves nothing");
  for (const [F, L] of [["N", "NL"], ["O", "OL"]]) {
    assert.strictEqual(r(`sum(ftRpFight(${L},${L}.steps))`), r(`sum(${F})`), F + ": the replay differs");
    assert.strictEqual(r(`sum(ftRpFight(rcRead(rcCode(${L})),${L}.steps))`), r(`sum(${F})`), F + ": the code differs");
    assert.strictEqual(r(`sum(ftRpFight(rlSafeLog(rlLog(${F},${F}.endT)),${L}.steps))`), r(`sum(${F})`), F + ": the highlight differs");
  }
});

check("an off-centre bot gets no pulls warning or drift reading, since no fight drifts (1.21)", () => {
  const r = career(); r("var OC=SIM.evalBuild(clone(S.bots.beetle.cfg));OC.com={x:OC.widthM*0.2,y:OC.com.y};");
  assert(!/pull/i.test(r("JSON.stringify(SIM.stressReport(OC))"))); assert.strictEqual(r("SIM.runBench(OC,'drive').driftMm"), undefined);
  assert(!/pull|straight/i.test(r("BN_TEXT.drive(SIM.runBench(OC,'drive'),OC).join(' ')")));
});

check("Controls and Hand changed from a paused fight apply on Resume (1.22)", () => {
  const r = career(); r("var BOT={b:{weapon:{type:'spinner'},back:{},height:{}}};FT.F={over:false,bots:[BOT]};FT.on=true;FT.you=true;ftOverlay=ftLoop=ftInsets=()=>{};ctlButtons=()=>{};ctlMount(document.body);CTL.wToggle=false;");
  r("ftPause(true);ST().controls='tactical';ST().leftHanded=true;ftPause(false);");
  assert.strictEqual(r("CTL.scheme+CTL.left+CTL.wToggle"), "tacticaltruefalse");
});

check("the end of the twentieth season is saved and counted right (1.23)", () => {
  const r = career(); r("var c=S.career;c.season=19;c.year+=19;c.week=TIME.weeks;c.money=9999;for(let i=0;i<50;i++)c.events[(2026+i%10)+':x'+i]={place:i<30?1:2};crRender=()=>{};save();var endY=c.year;crClose(true);");
  assert.strictEqual(JSON.parse(r.ls["scr-save"]).career.over, true); assert.strictEqual(r.json("S.hall")[0].y1, r("endY"));
  assert(/^20 seasons · 50 events · 30 won/.test(r("crSummary()")), r("crSummary()"));
});

check("the Sandbox says a fit is free there, and no card claims a career that isn't as it says (1.28, 1.29)", () => {
  const r = career(); r("setMode('sandbox');var SB=bBot('beetle');SB.cfg=null;bFitBar(bEval());");
  assert(/Free here · €\d+ in a career/.test(r("$('fitBar').innerHTML")), r("$('fitBar').innerHTML"));
  r("TUT.bak={mode:'career',career:{}};TUT_ON=true;S.career=null;"); assert(!/No career yet/.test(r("crSandboxCard()"))); assert(/comes back/.test(r("crSandboxCard()")));
  r("TUT_ON=false;introPaint();"); assert(!/your career garage/.test(r("$('introMore').innerHTML")));
});

/* ---- run them ---- */
(async () => {
  let bad = 0;
  for (const [name, fn] of checks) { try { await fn(); console.log("ok   " + name); } catch (e) { bad++; console.log("FAIL " + name + "\n     " + String(e && e.stack || e).split("\n").slice(0, 4).join("\n     ")); } }
  console.log(bad ? `\n${bad} of ${checks.length} app checks FAILED` : `\nall ${checks.length} app checks passed`);
  process.exit(bad ? 1 : 0);
})();
