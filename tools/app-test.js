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
function element() {
  const cls = new Set(), kept = { dataset: {}, hidden: false, innerHTML: "", textContent: "", value: "", children: [], childNodes: [], width: 0, height: 0, clientWidth: 390, clientHeight: 300, scrollTop: 0, parentNode: null, firstChild: null,
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), contains: c => cls.has(c), toggle: (c, on) => { on = on === undefined ? !cls.has(c) : !!on; if (on) cls.add(c); else cls.delete(c); return on; } },
    style: new Proxy({ setProperty() {}, removeProperty() {} }, { get: (o, k) => k in o ? o[k] : "", set: (o, k, v) => { o[k] = v; return true; } }),
    querySelector: () => element(), querySelectorAll: () => [], getElementsByTagName: () => [], closest: () => null, contains: () => false, getAttribute: () => null, hasAttribute: () => false,
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }) };
  return new Proxy(function () {}, { has: () => true, apply: () => element(), set: (o, k, v) => { kept[k] = v; return true; },
    get: (o, k) => k in kept ? kept[k] : k === Symbol.toPrimitive ? () => "" : k === Symbol.iterator ? function* () {} : k === "length" ? 0 : k === "then" ? undefined : (kept[k] = element()) });
}
/* load(stored, opts): the game, opened on that storage. Returns run(code), which runs code among the game's own names */
function load(stored, opts) {
  opts = opts || {}; const ls = Object.assign({}, stored), els = {}, T = { toasts: [], timers: [], said: [] };
  const localStorage = { getItem: k => k in ls ? ls[k] : null, setItem(k, v) { if (opts.full) throw new Error("QuotaExceededError"); ls[k] = String(v); }, removeItem: k => { delete ls[k]; }, key: i => Object.keys(ls)[i], get length() { return Object.keys(ls).length; } };
  const none = new Set(["coach", "fov", "bkBar", "svBar"]);   // drawn only when needed, so not on the page yet
  const document = { getElementById: id => els[id] || (none.has(id) ? null : els[id] = element()), createElement: () => element(), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, execCommand: () => true,
    documentElement: element(), body: element(), head: element(), hidden: false, readyState: "loading", activeElement: null, fonts: { load: async () => [], ready: Promise.resolve() } };
  const g = { console, T, localStorage, document, navigator: { userAgent: "node", onLine: true }, location: { href: "http://127.0.0.1/", hostname: "127.0.0.1", search: "", hash: "", protocol: "http:", origin: "http://127.0.0.1", reload() { T.reloaded = true; } },
    performance: { now: () => Date.now() }, setTimeout: f => { T.timers.push(f); return T.timers.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, removeEventListener() {}, getComputedStyle: () => ({ getPropertyValue: () => "", display: "block" }), confirm: m => { T.said.push(m); return opts.no !== true; },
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

/* ---- cloud backup (app/cloud.js): the Worker is a variable here ---- */
const worker = () => { const w = { copy: null, puts: 0 }; w.fetch = async (u, o) => { if (!o || !o.method) return { ok: !!w.copy, status: w.copy ? 200 : 404, json: async () => w.copy }; w.copy = JSON.parse(o.body); w.puts++; return { ok: true, status: 200, json: async () => ({}) }; }; return w; };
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

/* ---- run them ---- */
(async () => {
  let bad = 0;
  for (const [name, fn] of checks) { try { await fn(); console.log("ok   " + name); } catch (e) { bad++; console.log("FAIL " + name + "\n     " + String(e && e.stack || e).split("\n").slice(0, 4).join("\n     ")); } }
  console.log(bad ? `\n${bad} of ${checks.length} app checks FAILED` : `\nall ${checks.length} app checks passed`);
  process.exit(bad ? 1 : 0);
})();
