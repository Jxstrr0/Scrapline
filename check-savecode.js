#!/usr/bin/env node
/* Scrapline: checks for the Back up / Restore save codes (src/app/savecode.js). Same shape as PEW's check-savecode.js.
 *
 *   node check-savecode.js        run every check, print one line each, exit 1 if any fail
 *
 * It loads src/app/savecode.js on its own with a pretend localStorage and small stand-ins for the game functions it calls
 * (snapshot, hydrate, ...), so it runs in plain node with no browser. hydrate is a copy of the real one's rule (false without a
 * numeric v no newer than SAVE_V, a settings object and a bots object). It also makes sure index.html was rebuilt with the current savecode.js.
 * cleanStr and cleanText (the pass that makes a save's text harmless) are lifted out of src/app/state.js, one line each.
 * So are saveTrim (a save keeps only the fields the game has) and the freshState() it reads, with SAVE_V, freshSettings and freshTeam.
 * Keys checked: scr-save, scr-slot1 .. scr-slot3. A new localStorage key goes into KEYS here as well as buMake / buWrite.
 * Zero dependencies (node >= 16).
 */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const ROOT = __dirname, SRC = path.join(ROOT, "src", "app", "savecode.js"), STATE = path.join(ROOT, "src", "app", "state.js");

/* ---- a pretend browser: localStorage in a Map, plus the game bits savecode.js calls ---- */
function fakeStorage() {
  const m = new Map();
  return {
    quota: Infinity,   // like a real browser's storage limit: a setItem that would go over it throws
    used: () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0),
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem(k, v) { v = String(v); const was = m.has(k) ? k.length + m.get(k).length : 0;
      if (this.used() - was + k.length + v.length > this.quota) throw new Error("QuotaExceededError"); m.set(k, v); },
    removeItem: k => { m.delete(k); },
    clear: () => m.clear(),
    dump: () => Object.fromEntries([...m].sort())
  };
}
function load() {
  const code = fs.readFileSync(SRC, "utf8"), state = fs.readFileSync(STATE, "utf8");
  const cln = [/^function cleanStr\(.*$/m.exec(state), /^function cleanText\(.*$/m.exec(state)];
  if (!cln[0] || !cln[1]) throw new Error("cleanStr / cleanText not found in src/app/state.js");
  /* saveTrim and what it reads: the real freshState(), so the check knows the game's own list of save fields */
  const trim = [/^const SAVE_V=\d+;$/m, /^function freshSettings\(.*$/m, /^function freshTeam\(.*$/m, /^function freshState\(\)\{[\s\S]*?^  lastBackup:0\};\}$/m, /^function saveTrim\(.*$/m].map(re => re.exec(state));
  if (trim.some(m => !m)) throw new Error("SAVE_V / freshSettings / freshTeam / freshState / saveTrim not found in src/app/state.js");
  const ctx = {
    localStorage: fakeStorage(), TextEncoder, TextDecoder, Uint8Array,
    SLOTS: 3, slotKey: i => "scr-slot" + i, VERSION: "test", WORLD: { startYear: 2026 },
    S: null, live: null, TUT_ON: false, TUT: { bak: null },
    snapshot() { return JSON.parse(JSON.stringify(ctx.live)); },
    /* like the real hydrate: false without a numeric v (no newer than SAVE_V, 7), a settings object and a bots object */
    hydrate(o) { const obj = x => !!x && typeof x === "object" && !Array.isArray(x);
      if (!obj(o) || typeof o.v !== "number" || o.v > 7 || !obj(o.settings) || !obj(o.bots)) return false; ctx.S = Object.assign({}, o); return true; },
    fmt$: n => String(Math.round(n))
  };
  vm.createContext(ctx);
  vm.runInContext(cln[0][0] + "\n" + cln[1][0], ctx, { filename: "state.js (cleanStr, cleanText)" });
  vm.runInContext(trim.map(m => m[0]).join("\n"), ctx, { filename: "state.js (freshState, saveTrim)" });
  vm.runInContext(code, ctx, { filename: "savecode.js" });
  return ctx;
}

/* ---- realistic saves ---- */
function game(over) {
  return Object.assign({
    v: 1, settings: { seen: true, theme: "light", gfx: "lite", gfxAuto: true, reduce: null, sound: true, tab: "bench" },
    career: { year: 2028, week: 27, act: "circuit", money: 48250, loan: 0, hours: 12, driverXp: 340, rep: { club: 12, circuit: 40 },
      events: [{ wk: 26, id: "stahl-open", place: 2 }], results: Array.from({ length: 30 }, (_, i) => ({ wk: i, won: i % 3 > 0, ko: i % 4 === 0 })) },
    bots: { beetle: { cfg: { cls: "beetle", chassis: "alu", weapon: "vsp", armour: { front: "hdpe10", top: "none" } }, damage: { wheel0: 0.4 }, draft: { cls: "beetle", chassis: "alu", weapon: "drum" } } },
    designs: { beetle: [{ name: "Grauwald drum · Kiste ⚙", cfg: { cls: "beetle", weapon: "drum" } }] },
    unlocks: { tools: { drill: true, printer: true }, rnd: {} },
    staff: [], sponsors: [{ id: "haldis-tool", paint: "#2f6fb0", target: 3 }], rivals: { "jonas-r": { met: 4, won: 2 } },
    lastFight: null, lastBackup: 0
  }, over || {});
}
/* the same game as it is now saved (SAVE_V 7): the career in crFresh()'s shape (app/career.js) */
function game7(over) {
  const g = game({ v: 7 });
  g.career = Object.assign({ seed: 12345, year: 2027, week: 14, season: 1, act: 0, money: 3200, loan: { taken: true, owed: 900 }, hours: 30, driverXp: 120,
    rep: 18, stage: "corner", events: { "s1-club-1": { place: 2 } }, entered: null, day: null, results: [{ wk: 3, place: 1 }], ledger: [], broke: 1,
    over: false, done: false, seasons: [], rnd: { cur: null, put: {} }, offers: [], kit: null, repY0: 0, trophies: [] }, (over && over.career) || {});
  return Object.assign(g, over ? Object.assign({}, over, { career: g.career }) : {});
}
const seed = st => {
  st.clear();
  st.setItem("scr-save", JSON.stringify(game()));
  /* a slot is the game as it was saved (shop.js), nothing more: a field the game doesn't have would be dropped on restore */
  st.setItem("scr-slot1", JSON.stringify(game({ career: null })));
  st.setItem("scr-slot3", JSON.stringify(game({ career: Object.assign(game().career, { week: 3, money: 9000 }) })));
};
const plain = o => JSON.parse(JSON.stringify(o));   // objects made inside the vm have their own Object/Array, so copy them out before comparing
const msg = (ctx, text) => { try { ctx.buRead(text); } catch (e) { return e.bu || "crash:" + e.message; } return "ok"; };
const KEYS = ["scr-save", "scr-slot1", "scr-slot2", "scr-slot3"];

/* ---- the checks ---- */
const checks = [];
const check = (name, fn) => checks.push([name, fn]);

check("index.html carries the current savecode.js (run `node build.js` if not)", () => {
  /* the page ships without comments (tools/shrink.js), so look for savecode.js with its comments taken out the same way */
  const { shrinkJs } = require("./tools/shrink.js");
  assert(fs.readFileSync(path.join(ROOT, "index.html"), "latin1").includes(shrinkJs(fs.readFileSync(SRC, "latin1"), false)));
});
check("the save keys in savecode.js are the scr- keys this check knows", () => {
  const code = fs.readFileSync(SRC, "utf8");
  assert(/BU_KEY="scr-save"/.test(code), "current game key");
  const state = fs.readFileSync(path.join(ROOT, "src", "app", "state.js"), "utf8");
  assert(/slotKey=i=>"scr-slot"\+i/.test(state), "slot keys in app/state.js");
  const keys = new Set([...fs.readFileSync(path.join(ROOT, "index.html"), "utf8").matchAll(/localStorage\.(?:get|set|remove)Item\("([^"]+)"/g)].map(m => m[1]));
  for (const k of keys) assert(KEYS.includes(k), "index.html uses localStorage key " + k + ", which backups don't carry (add it to buMake / buWrite and KEYS)");
});
check("round trip: everything comes back on a fresh browser", () => {
  const a = load(); seed(a.localStorage); a.live = game();
  const code = a.buCode(), before = a.localStorage.dump();
  assert(code.startsWith("SCR1:") && /^SCR1:[A-Za-z0-9_-]+$/.test(code), "only base64url characters after SCR1:");
  const b = load();   // another phone: nothing saved yet
  const r = b.buRead(code);
  assert.strictEqual(r.kind, "full");
  assert.deepStrictEqual(plain(r.data.save), game());
  assert.strictEqual(r.data.slots.length, 3);
  assert.strictEqual(r.data.slots[1], null, "empty slot 2 stays empty");
  assert(b.buWrite(r.data));
  assert.deepStrictEqual(Object.keys(b.localStorage.dump()).sort(), KEYS.filter(k => k !== "scr-slot2").sort());
  for (const k of ["scr-slot1", "scr-slot3"]) assert.deepStrictEqual(JSON.parse(b.localStorage.getItem(k)), JSON.parse(before[k]), k);
  assert.deepStrictEqual(JSON.parse(b.localStorage.getItem("scr-save")), game());
});
check("an empty save (brand-new player, no career yet) round trips, and restoring it clears the slots", () => {
  const a = load(); a.live = { v: 1, settings: { seen: false, theme: "dark", gfx: null, gfxAuto: true, reduce: null, sound: true, tab: "build" },
    career: null, bots: {}, designs: {}, unlocks: { tools: {}, rnd: {} }, staff: [], sponsors: [], rivals: {}, lastFight: null, lastBackup: 0 };
  const code = a.buCode(), r = a.buRead(code).data;
  assert.deepStrictEqual(plain(r.save), a.live);
  assert.deepStrictEqual(plain(r.slots), [null, null, null]);
  const b = load(); seed(b.localStorage);
  assert(b.buWrite(r));
  assert.deepStrictEqual(Object.keys(b.localStorage.dump()), ["scr-save"]);
});
check("code is much shorter than the save it holds", () => {
  const a = load(); seed(a.localStorage); a.live = game();
  const raw = JSON.stringify(a.buMake()).length, code = a.buCode().length;
  assert(code < raw * 0.75, `code ${code} vs JSON ${raw}`);
});
check("spaces, line breaks and text around the code are fine", () => {
  const a = load(); seed(a.localStorage); a.live = game();
  const code = a.buCode(), mid = code.length >> 1;
  const messy = "here's my save:\n  " + code.slice(0, mid) + "\n ​" + code.slice(mid, mid + 40) + "  " + code.slice(mid + 40) + '" thanks!';
  assert.strictEqual(a.buRead(messy).kind, "full");
});
check("a damaged code is rejected (one character changed)", () => {
  const a = load(); seed(a.localStorage); a.live = game();
  const code = a.buCode();
  for (const at of [6, code.length >> 1, code.length - 3]) {
    const c = code[at] === "A" ? "B" : "A";
    assert.strictEqual(msg(a, code.slice(0, at) + c + code.slice(at + 1)), "damaged", "changed at " + at);
  }
});
check("a cut-off code is rejected", () => {
  const a = load(); seed(a.localStorage); a.live = game();
  const code = a.buCode();
  for (const n of [1, 6, 7, 50, code.length >> 1, code.length - 6]) assert.strictEqual(msg(a, code.slice(0, code.length - n)), "damaged", "cut " + n);
  assert.strictEqual(msg(a, code.slice(0, 200) + code.slice(260)), "damaged", "chunk missing from the middle");
  assert.strictEqual(msg(a, "SCR1:"), "damaged");
});
check("a code from another game is rejected (PEW, Garage to Glory)", () => {
  const a = load();
  assert.strictEqual(msg(a, "PEW1:CYQwLiBcIAQBYA6s9ccc5z"), "other");
  assert.strictEqual(msg(a, "GG1:CYQwLiBcIAQBYA6s9ccc5z"), "other");
});
check("a code from a newer version gets its own message", () => {
  const a = load(); a.live = game();
  const body = a.buCode().slice(5);
  assert.strictEqual(msg(a, "SCR2:" + body), "newer");
  assert.strictEqual(msg(a, "SCR12:" + body), "newer");
});
check("empty and junk pastes get a friendly message, never a crash", () => {
  const a = load();
  assert.strictEqual(msg(a, ""), "empty");
  assert.strictEqual(msg(a, "   \n "), "empty");
  assert.strictEqual(msg(a, null), "empty");
  assert.strictEqual(msg(a, "hello there"), "notcode");
  assert.strictEqual(msg(a, "SCR1:!!!!!!!!!!!!"), "damaged");
  assert.strictEqual(msg(a, "SCR0:" + "A".repeat(20)), "notcode");
});
const pack = (a, d) => { const body = a.buZip(new TextEncoder().encode(JSON.stringify(d))); return "SCR1:" + body + a.buSum(body); };
check("a well-formed code with a broken save inside is refused and nothing is written", () => {
  const a = load(); seed(a.localStorage); const before = a.localStorage.dump();
  const bad = [
    { v: 1, save: { career: {} }, slots: [] },                                    // no v, settings or bots
    { v: 1, save: game({ settings: [1, 2] }), slots: [] },                        // settings not an object
    { v: 1, save: game({ bots: null }), slots: [] },                              // bots missing
    { v: 1, save: game({ v: 9 }), slots: [] },                                    // save from a newer version
    { v: 1, save: game({ v: "1" }), slots: [] },                                  // v not a number
    { v: 1, save: game(), slots: [null, null, null, null] },                      // too many slots
    { v: 1, save: game(), slots: [{ v: 1, settings: {}, bots: "plain" }] },      // slot bots not an object
    { v: 1, save: game7({ career: { money: "lots" } }), slots: [] },              // money not a number
    { v: 1, save: game7({ career: { year: "2028" } }), slots: [] },               // year not a number
    { v: 1, save: game7({ career: { events: [1] } }), slots: [] },                // events not an object
    { v: 1, save: game7({ career: { rep: { club: 5 } } }), slots: [] },           // rep not a number
    { v: 1, save: game7({ career: { loan: 0 } }), slots: [] },                    // loan not an object
    { v: 1, save: game7({ career: { results: {} } }), slots: [] },                // results not a list
    { v: 1, save: game({ career: "started" }), slots: [] },                       // career not an object
    { v: 1, save: game({ staff: { a: 1 } }), slots: [] },                         // staff not a list
    { v: 1, save: game({ designs: [1] }), slots: [] },                            // designs not an object
    { v: 1, save: game(), slots: "none" },
    { v: 2, save: game(), slots: [] },
    [game()], "just a string", 42, null
  ];
  for (const d of bad) assert.strictEqual(msg(a, pack(a, d)), "bad", JSON.stringify(d).slice(0, 80));
  assert.strictEqual(msg(a, pack(a, { v: 1, save: game(), slots: [] })), "ok", "and the same thing done right passes");
  assert.strictEqual(msg(a, pack(a, { v: 1, save: game7(), slots: [game7(), null, null] })), "ok", "a save with a career in today's shape passes");
  assert.deepStrictEqual(a.localStorage.dump(), before);
});
check("a write that fails half way (storage full) puts every key back the way it was", () => {
  const a = load(); seed(a.localStorage); a.localStorage.setItem("scr-slot2", '{"v":1,"settings":{},"bots":{}}');
  const before = a.localStorage.dump();
  const huge = game({ notes: Array.from({ length: 400 }, (_, i) => ({ name: "design" + i, cfg: { cls: "hobby", massG: 5400 + i } })) });
  const r = { v: 1, save: game({ theme: "dark" }), slots: [game(), null, huge] };   // slot 3 won't fit
  a.localStorage.quota = a.localStorage.used() + 2000;
  assert.strictEqual(a.buWrite(r), false);
  assert.deepStrictEqual(a.localStorage.dump(), before);
  a.localStorage.quota = Infinity;
  assert.strictEqual(a.buWrite(r), true);
  assert.deepStrictEqual(JSON.parse(a.localStorage.getItem("scr-slot3")), huge);
});
check("trial load never changes the running game", () => {
  const a = load(); a.live = game(); const running = { v: 1, settings: {}, bots: { ant: {} } };
  a.S = running;
  a.buRead(a.buCode());
  assert.strictEqual(a.S, running);
});
check("packing survives big, varied saves (LZW dictionary fills up)", () => {
  const a = load();
  let x = 12345; const rnd = () => (x = (x * 1103515245 + 12345) >>> 0) / 4294967296;
  /* the bulk sits in a field the game has (the hall of fame): one it doesn't have would be dropped on reading */
  const big = game({ hall: Array.from({ length: 4000 }, (_, i) => ({ name: "p" + i + "_" + rnd().toString(36), rate: rnd() * 20 - 10, note: "é ü ⚙ Stahlbrück " + i })) });
  a.live = big;
  const code = a.buCode();
  assert.deepStrictEqual(plain(a.buRead(code).data.save), big);
  const bytes = new TextEncoder().encode("abababababababababab");
  assert.deepStrictEqual(Array.from(a.buUnzip(a.buZip(bytes))), Array.from(bytes), "KwKwK case");
  assert.deepStrictEqual(plain(a.buUnzip(a.buZip(new Uint8Array(0)))), []);
});

check("a short code built to unpack to gigabytes is stopped early and reads as damaged", () => {
  const a = load();
  /* 40 MB of one letter packs to a few thousand characters (buZip is the game's own packer) */
  const body = a.buZip(new Uint8Array(40e6).fill(97)), code = "SCR1:" + body + a.buSum(body);
  assert(code.length < 40000, "the test code should be short, it is " + code.length);
  let n = 0; try { n = a.buUnzip(body).length; } catch (e) { n = -1; }
  assert.strictEqual(n, -1, "unpacked " + n + " bytes instead of stopping");
  assert.throws(() => a.buRead(code), e => e && e.bu === "damaged");
  assert.strictEqual(a.buUnzip(a.buZip(new Uint8Array(2e6).fill(97))).length, 2e6);   // a big real backup still unpacks
});
check("a backup file (the code plus a line break) reads back, and its name carries the local date", () => {
  const a = load(); seed(a.localStorage); a.live = game();
  const file = a.buCode() + "\r\n";
  assert.deepStrictEqual(plain(a.buRead(file).data.save), game());
  assert.strictEqual(a.buFileName(new Date(2026, 0, 5, 23, 30)), "scrapline-backup-2026-01-05.txt");
});

check("a code that hides markup is made harmless: nothing restored keeps < or >, or a double quote next to an =", () => {
  const a = load(); seed(a.localStorage);
  const H = "\"><img src=x onerror=alert(1)>";
  /* markup in names, in ids, in a key, and in fields the game expects to be numbers */
  const g = game7({ designs: { beetle: [{ name: "Kiste" + H, cfg: { cls: "beetle", weapon: "drum" + H } }] }, rivals: { ["jonas-r" + H]: { w: H, l: 2, msgs: [{ y: H, wk: H, k: "lost" }] } },
    career: { results: [{ y: H, w: H, place: H, name: "Cup" + H, kind: "club" }], ledger: [{ w: H, what: "Rent" + H, amt: -150 }], trophies: [{ y: H, name: H, cls: "beetle" }] } });
  g.bots.beetle.name = "It's \"Rost & Co\" <3" + H; g.hall = [{ team: H, y0: H, y1: H, wins: H, events: H, rep: H, seasons: H, titles: [H] }];
  g.daily = { last: "2026-11-19", best: { score: H, txt: H }, tries: H }; g.reel = { m: { m1: { id: H, title: H } }, cur: [], last: ["m1"], best: [], sb: [], lastY: H, n: 1 };
  const d = { v: 1, at: 1760000000000, ver: "test", save: g, slots: [plain(g), null, null] };
  const code = "SCR1:" + (body => body + a.buSum(body))(a.buZip(new TextEncoder().encode(JSON.stringify(d))));
  /* a number field of the career itself holding text is refused outright */
  const g2 = plain(g); g2.career.week = H;
  const code2 = "SCR1:" + (body => body + a.buSum(body))(a.buZip(new TextEncoder().encode(JSON.stringify({ v: 1, at: 1, ver: "test", save: g2, slots: [] }))));
  assert.strictEqual(msg(a, code2), "bad");
  const r = a.buRead(code); assert.strictEqual(r.kind, "full");
  assert.strictEqual(a.buWrite(r.data), true);
  const risky = t => /[<>]/.test(t) || (t.includes("\"") && t.includes("=")), walk = (v, where) => {
    if (typeof v === "string") assert(!risky(v), where + " still holds markup characters: " + v.slice(0, 60));
    else if (v && typeof v === "object") for (const k of Object.keys(v)) { assert(!risky(k), where + " has a risky key"); walk(v[k], where + "." + k); }
  };
  for (const k of Object.keys(a.localStorage.dump())) walk(JSON.parse(a.localStorage.getItem(k)), k);
  assert.strictEqual(JSON.parse(a.localStorage.getItem("scr-save")).bots.beetle.name, "It's ”Rost & Co” ‹3”›‹img src=x onerror=alert(1)›");
  /* and a save the game wrote itself comes through untouched: an apostrophe, an ampersand and quotes in names, and a bench
     fingerprint (full of quotes, no =) */
  const own = game7(); own.bots.beetle.name = "Kelbo's \"Rost & Co\""; own.bots.beetle.bench = { sig: JSON.stringify({ cls: "beetle", weapon: "vsp", layout: { battery: [1, 2] } }), done: ["weigh"] };
  assert.deepStrictEqual(plain(a.cleanText(plain(own))), own);
  /* a key named __proto__ (no real save has one) is dropped */
  const p = a.cleanText(JSON.parse('{"a":{"__proto__":{"x":1},"b":2}}'));
  assert.deepStrictEqual(Object.keys(p.a), ["b"]); assert.strictEqual(p.a.x, undefined);
});
check("a field the game doesn't have is left behind: a restored game and its slots keep only the game's own fields", () => {
  const a = load(); seed(a.localStorage);
  const own = Object.keys(plain(a.freshState()));
  /* a stray field at the top of the game and of a slot: a note, and a big lump that would ride along in every backup */
  const g = game7(), slot = game7();
  g.supportNote = "call this number about your save"; g.extra = { lump: "x".repeat(5000) }; slot.supportNote = "and here"; slot.constructor = "odd";
  const code = "SCR1:" + (body => body + a.buSum(body))(a.buZip(new TextEncoder().encode(JSON.stringify({ v: 1, at: 1760000000000, ver: "test", save: g, slots: [null, slot, null] }))));
  const r = a.buRead(code); assert.strictEqual(r.kind, "full");
  assert.strictEqual(a.buWrite(r.data), true);
  for (const k of ["scr-save", "scr-slot2"]) {
    const o = JSON.parse(a.localStorage.getItem(k));
    for (const f of Object.keys(o)) assert(own.includes(f), k + " kept a field the game doesn't have: " + f);
    assert.deepStrictEqual(o, game7(), k + " lost something of its own");
  }
  /* and the stray text is nowhere in what was stored, or in the next backup made from it */
  assert(!JSON.stringify(a.localStorage.dump()).includes("supportNote"));
  a.S = JSON.parse(a.localStorage.getItem("scr-save")); a.live = a.S;
  const again = a.buRead(a.buCode()).data;
  assert(!JSON.stringify(plain(again)).includes("supportNote"));
  /* a save the game wrote itself, with every field it has, comes through untouched */
  const full = Object.assign(plain(a.freshState()), game7());
  assert.deepStrictEqual(plain(a.saveTrim(plain(full))), full);
  assert.deepStrictEqual(Object.keys(plain(a.saveTrim(plain(a.freshState())))), own);
});
check("a career year no real game could reach is put back, and the title count never walks year by year to it (0.1.69.1)", () => {
  /* the real crTitle (app/career.js) and the real year line in hydrate (app/state.js), lifted out on their own */
  const career = fs.readFileSync(path.join(ROOT, "src", "app", "career.js"), "utf8"), state = fs.readFileSync(STATE, "utf8");
  const ct = /^function crTitle\(c\)\{[\s\S]*?out\.level=Math\.min\(LEGACY\.maxLevel,r\);return out;\}$/m.exec(career);
  const yl = /^  if\(buObjS\(n\.career\)&&"year" in n\.career&&.*$/m.exec(state);
  const lg = /^const LEGACY=\{\n  final:"([^"]+)"[\s\S]*?maxLevel:(\d+)/m.exec(state), sy = /startYear:(\d+)/.exec(state);
  assert(ct && yl && lg && sy, "crTitle, the year line, LEGACY or startYear not found");
  const ctx = { S: {}, LEGACY: { final: lg[1], maxLevel: +lg[2] }, WORLD: { startYear: +sy[1] }, buObjS: o => !!o && typeof o === "object" && !Array.isArray(o) };
  vm.createContext(ctx);
  vm.runInContext(ct[0] + "\nfunction fixYear(n){" + yl[0] + "\nreturn n;}", ctx);
  const Y = ctx.WORLD.startYear, F = ctx.LEGACY.final;
  /* a year far past anything playable is put back to the start; one a real career reaches is kept */
  for (const bad of [2 ** 53, 1e308, Y - 1, Y + 10000, 2030.5]) assert.strictEqual(ctx.fixYear({ career: { year: bad } }).career.year, Y, "year " + bad + " kept");
  for (const ok of [Y, Y + 7, Y + 9999]) assert.strictEqual(ctx.fixYear({ career: { year: ok } }).career.year, ok);
  /* the title count answers at once even for a year far ahead, and gives the same answer as walking every year */
  const ev = (y, place) => ({ [y + ":" + F]: { place } });
  const t0 = Date.now(); const big = ctx.crTitle({ year: 2 ** 53, events: ev(Y, 1) });
  assert(Date.now() - t0 < 200, "crTitle took too long on a far-off year"); assert.strictEqual(big.run, 0);
  const walk = c => { const won = {}; let y0 = c.year; for (const k in c.events) { const p = k.split(":"), y = +p[0]; if (p[1] !== F || !(y > 0)) continue; won[y] = c.events[k].place === 1; if (y < y0) y0 = y; }
    let r = 0, best = 0; const wins = []; for (let y = y0; y <= c.year; y++) { if (won[y]) { wins.push(y); r++; if (r > best) best = r; } else if (y < c.year || won[y] === false) r = 0; } return { wins, run: r, best }; };
  let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let i = 0; i < 3000; i++) {
    const year = Y + rnd(12), events = {};
    for (let y = Y; y <= year; y++) if (rnd(4)) Object.assign(events, ev(y, rnd(3) ? 1 : 2 + rnd(3)));
    const c = { year, events }, got = ctx.crTitle(c), want = walk(c);
    assert.deepStrictEqual([plain(got.wins), got.run, got.best], [want.wins, want.run, want.best], JSON.stringify(c));
  }
});

check("a code reads with text around it, broken over lines, or with a mail footer under it (0.1.82.2)", () => {
  const ctx = load(); ctx.live = game(); ctx.S = ctx.live;
  const code = ctx.buCode(), want = JSON.stringify(ctx.buRead(code).data), wrapped = code.replace(/(.{76})/g, "$1\r\n");
  for (const t of ["Here it is: " + code, code + "\n\nSent from my phone", code + " thanks", wrapped + "\n--\nSent from my phone\non a bus", "Hi\n" + wrapped + "\n\nSee you Friday"])
    assert.strictEqual(JSON.stringify(ctx.buRead(t).data), want, t.slice(-40));
  for (const t of [code.slice(0, -1) + "\nSent from my phone", code.slice(0, -3)]) assert.throws(() => ctx.buRead(t), e => e.bu === "damaged");
});

check("a long damaged paste in many lines is refused quickly (0.1.82.5)", () => {
  const ctx = load(), t = "SCR1:" + ("a".repeat(200) + "\n").repeat(2000); ctx.n = 0;
  vm.runInContext("const h0=buHash;buHash=(s,a,b,h)=>{n+=b-a;return h0(s,a,b,h);}", ctx);
  assert.throws(() => ctx.buRead(t), e => e.bu === "damaged"); assert(ctx.n > 0 && ctx.n <= t.length, "walked " + ctx.n + " characters of " + t.length);
});
check("a game from a newer version inside a code says so (0.1.82.5)", () => {
  const ctx = load(); ctx.live = game(); ctx.S = ctx.live;
  assert.strictEqual(msg(ctx, ctx.buCode({ v: 1, save: game({ v: 99 }), slots: [null, null, null] })), "newer");
  assert.strictEqual(msg(ctx, ctx.buCode({ v: 1, save: game(), slots: [game({ v: 99 }), null, null] })), "newer");
});

/* ---- cloud backup (src/app/cloud.js): the code, this phone's key, and what a backup holds ---- */
function loadCloud(store, itch) {
  const ctx = { localStorage: store || fakeStorage(), crypto: require("crypto").webcrypto, S: null, navigator: {}, setTimeout, clearTimeout, toast() {} };
  if (itch) ctx.ON_ITCH = true;   // the itch.io copy (app/state.js sets it from the address)
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "src", "app", "cloud.js"), "utf8") + "\nthis.api={clClean,clShow,clNew,clState,clFp,clHtml,clStore,clSoon,clSend,setDirty(){clDirty=true;clForce=true;}};", ctx, { filename: "cloud.js" });
  ctx.api.ctx = ctx;
  return ctx.api;
}
check("cloud codes are 16 letters and numbers nobody can misread; typed ones are tidied, bad ones refused", () => {
  const c = loadCloud();
  const seen = new Set();
  for (let i = 0; i < 200; i++) { const k = c.clNew(); assert(/^[2-9A-HJKMNP-Z]{16}$/.test(k), k); seen.add(k); }
  assert.strictEqual(seen.size, 200);
  assert.strictEqual(c.clClean(" k7qf-2mxp-9wcd-ht4r "), "K7QF2MXP9WCDHT4R");
  assert.strictEqual(c.clShow("K7QF2MXP9WCDHT4R"), "K7QF-2MXP-9WCD-HT4R");
  for (const bad of ["", "K7QF2MXP9WCDHT4", "K7QF2MXP9WCDHT4R2", "K7QF2MXP9WCDHT4O", "K7QF2MXP9WCDHT41", null, {}]) assert.strictEqual(c.clClean(bad), null, String(bad));
});
check("this phone's cloud key: anything odd in it reads as off with no code, and nothing from it reaches the page as markup", () => {
  for (const raw of ["{nope", "[1,2]", "null", '{"code":"<b>x</b>","on":"yes","last":-5,"fp":"zz<>"}', '{"on":true,"last":1e99}']) {
    const st = fakeStorage(); st.setItem("scr-cloud", raw);
    const api = loadCloud(st), s = api.clState();
    assert.strictEqual(s.code, null, raw); assert.strictEqual(s.last, 0, raw); assert(/^[0-9a-f]*$/.test(s.fp), raw);
    if (raw.includes('"yes"')) assert.strictEqual(s.on, false);
    assert(!api.clHtml().includes("<b>x"), raw);
  }
  const st = fakeStorage(); st.setItem("scr-cloud", '{"code":"K7QF-2MXP-9WCD-HT4R","on":true,"last":5,"fp":"ab12"}');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(loadCloud(st).clState())), { code: "K7QF2MXP9WCDHT4R", on: true, last: 5, fp: "ab12" });
  const c = loadCloud();
  assert.strictEqual(c.clFp(JSON.stringify({ a: 1, at: 0 })), c.clFp(JSON.stringify({ a: 1, at: 0 })));
  assert.notStrictEqual(c.clFp(JSON.stringify({ a: 1 })), c.clFp(JSON.stringify({ a: 2 })));
});
check("the itch.io copy never reads, writes or sends with a cloud key, even one another itch game planted", () => {
  const planted = '{"code":"K7QF-2MXP-9WCD-HT4R","on":true,"last":5,"fp":"ab12"}';
  const st = fakeStorage(); st.setItem("scr-cloud", planted);
  const c = loadCloud(st, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c.clState())), { code: null, on: false, last: 0, fp: "" });
  const html = c.clHtml();
  assert(html.includes("data-cl-restore") && !/data-cl-seg|data-cl-now|data-cl-box|data-cl-copy|K7QF/.test(html), "the itch block is not restore-only");
  let sent = 0; c.ctx.fetch = () => { sent++; return Promise.resolve({ ok: true, status: 200 }); };
  c.ctx.buMake = () => ({ at: 1 }); c.ctx.buCode = () => "SCR1:x";
  c.clState().on = true; c.clState().code = "K7QF2MXP9WCDHT4R";   // even if something flips the switch in memory
  c.clStore(); c.clSoon(); c.setDirty(); c.clSend(false); c.clSend(true);   // clSend reaches fetch (or not) before its first await
  assert.strictEqual(sent, 0, "a copy was sent from the itch copy");
  assert.strictEqual(st.getItem("scr-cloud"), planted, "the itch copy wrote the cloud key");
  /* the same key on the game's own address still reads as before, with the switch */
  const st2 = fakeStorage(); st2.setItem("scr-cloud", planted);
  const d = loadCloud(st2);
  assert.strictEqual(d.clState().code, "K7QF2MXP9WCDHT4R"); assert(d.clHtml().includes("data-cl-seg"));
});
check("a backup code never carries this phone's cloud code", () => {
  const ctx = load(); ctx.live = game(); ctx.S = ctx.live;
  ctx.localStorage.setItem("scr-cloud", JSON.stringify({ code: "K7QF2MXP9WCDHT4R", on: true, last: 1, fp: "" }));
  const code = ctx.buCode(), back = ctx.buRead(code);
  assert(!JSON.stringify(back).includes("K7QF2MXP9WCDHT4R"));
  assert(!code.includes("K7QF2MXP9WCDHT4R"));
});
check("a backup code never carries this phone's Longlight Supporter answer", () => {
  const ctx = load(); ctx.live = game(); ctx.S = ctx.live;
  ctx.localStorage.setItem("scr-supporter", JSON.stringify({ yes: true, at: 1765200000000 }));
  const code = ctx.buCode(), back = ctx.buRead(code);
  assert(!JSON.stringify(back).includes("scr-supporter") && !JSON.stringify(back).includes("1765200000000"));
});
/* ---- anonymous play counts (src/app/analytics.js, 0.1.77.0): loaded on its own with a pretend page, on a given address ---- */
function loadAnalytics(host, st) {
  const sent = [], timers = [];
  const ctx = {
    localStorage: st || fakeStorage(), URL, Blob: class { constructor(p) { this.text = p.join(""); } }, Intl, JSON, Math, Date, Object, isFinite,
    location: { hostname: host, host, pathname: "/", origin: "https://" + host },
    navigator: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1", language: "en-CA",
      sendBeacon: (u, b) => { sent.push({ url: u, body: b.text, beacon: true }); return true; } },
    document: { referrer: "https://longlight.games/games.html?x=1#y", visibilityState: "visible", addEventListener() {} },
    window: { addEventListener() {}, matchMedia: () => ({ matches: false }) }, matchMedia: () => ({ matches: false }),
    screen: { width: 390, height: 844 }, innerWidth: 390, innerHeight: 844,
    fetch: (u, o) => { sent.push({ url: u, body: o.body, opts: o }); return Promise.resolve({ ok: true }); },
    setTimeout: fn => { timers.push(fn); return timers.length; }, clearTimeout() {},
    VERSION: "test", ON_ITCH: /(^|\.)(itch\.zone|itch\.io|hwcdn\.net)$/.test(host),
    tier: "lite", gfxTier: () => ctx.tier
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "src", "app", "analytics.js"), "utf8") +
    "\nthis.api={anTrack,anClean,anOn,anSet,anPref,anSend,AN_KEY,AN_Q,anFps,anFpsWord,anRan,AN_FPS};", ctx, { filename: "analytics.js" });
  return Object.assign(ctx.api, { ctx, sent, flush: () => { while (timers.length) timers.shift()(); } });
}
check("play counts: only plain facts pass the filter, never a code, a name with odd characters or a typed text", () => {
  const a = loadAnalytics("scrapline.longlight.games");
  const out = JSON.parse(JSON.stringify(a.anClean({ won: true, week: 12, how: "ko", load_s: 1.4, bad_num: Infinity, nan: NaN,
    code: "SCR1:abc/def==", name: "<b>x</b>", long: "x".repeat(41), BadKey: 1, "two-words": 1, obj: { a: 1 }, arr: [1], nul: null })));
  assert.deepStrictEqual(out, { won: true, week: 12, how: "ko", load_s: 1.4 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a.anClean(null))), {});
  a.anTrack("Bad Name"); a.anTrack("x".repeat(33)); a.anTrack(42);
  assert.strictEqual(a.AN_Q.length, 1, "only the page view is queued");   // the $pageview made at load
});
check("play counts: sent only from scrapline.longlight.games, never on itch, a local copy or a preview, and never once switched off", () => {
  for (const host of ["localhost", "127.0.0.1", "html-classic.itch.zone", "kelbo.itch.io", "jxstrr0.github.io", "scrapline.longlight.games.evil.com", "preview.scrapline.longlight.games"]) {
    const a = loadAnalytics(host); a.anTrack("game_ready", { load_s: 1 }); a.flush(); a.anSend(true);
    assert.strictEqual(a.sent.length, 0, host); assert.strictEqual(a.anOn(), false, host);
  }
  const a = loadAnalytics("scrapline.longlight.games");
  assert.strictEqual(a.anOn(), true); assert.strictEqual(a.ctx.localStorage.getItem(a.AN_KEY), null, "nothing stored while on");
  a.anTrack("game_started", { how: "career", first: true }); a.flush();
  assert.strictEqual(a.sent.length, 1);
  const s = a.sent[0], body = JSON.parse(s.body);
  assert.strictEqual(s.url, "https://us.i.posthog.com/i/v0/e/");
  assert.strictEqual(s.opts.credentials, "omit"); assert.strictEqual(s.opts.keepalive, true); assert.strictEqual(s.opts.headers["Content-Type"], "text/plain");
  assert.strictEqual(body.api_key, "phc_pu8YscfDveLzvjrL9YFFZUVsnMKpKj5unJZwBQKvpbAP");
  assert.deepStrictEqual(body.batch.map(n => n.event), ["$pageview", "game_started"]);
  const p = body.batch[1].properties;
  assert.strictEqual(p.distinct_id, "$posthog_cookieless"); assert.strictEqual(p.$cookieless_mode, true); assert.strictEqual(p.$process_person_profile, false);
  assert.strictEqual(p.site, "scrapline.longlight.games"); assert.strictEqual(p.version, "test"); assert.strictEqual(p.how, "career"); assert.strictEqual(p.first, true);
  assert.strictEqual(p.$referrer, "https://longlight.games/games.html", "the referrer keeps no query or #"); assert(typeof p.played_s === "number");
  a.anTrack("week_closed", { week: 3 });
  a.anSet(false);
  assert.strictEqual(a.ctx.localStorage.getItem(a.AN_KEY), "off"); assert.strictEqual(a.AN_Q.length, 0, "switching off drops what was waiting");
  a.anTrack("week_closed", { week: 4 }); a.flush(); a.anSend(true);
  assert.strictEqual(a.sent.length, 1, "a note went out after Off");
  a.anSet(true); assert.strictEqual(a.ctx.localStorage.getItem(a.AN_KEY), null, "On removes the key"); assert.strictEqual(a.anOn(), true);
  const st = fakeStorage(); st.setItem("scr-analytics", "off");
  const b = loadAnalytics("scrapline.longlight.games", st); b.flush(); b.anSend(true);
  assert.strictEqual(b.sent.length, 0, "a phone switched off sent its page view");
});
check("play counts: how smoothly it ran is one word against what the tier was trying to draw, and only after five seconds of play", () => {
  const a = loadAnalytics("scrapline.longlight.games"), w = a.anFpsWord;
  assert.strictEqual(w([1, 1, 1, 1]), "", "four seconds say nothing"); assert.strictEqual(w([]), ""); assert.strictEqual(w(null), "");
  assert.strictEqual(w([1, 1, 1, 1, 1]), "smooth"); assert.strictEqual(w([0.85, 0.85, 0.85, 0.85, 0.85]), "smooth");
  assert.strictEqual(w([0.84, 0.84, 0.84, 0.84, 0.84]), "okay"); assert.strictEqual(w([0.55, 0.55, 0.55, 0.55, 0.55, 0.55]), "okay");
  assert.strictEqual(w([0.54, 0.54, 0.54, 0.54, 0.54]), "slow");
  assert.strictEqual(w([0.1, 0.1, 1, 1, 1]), "smooth", "the middle second, not the mean"); assert.strictEqual(w([0.5, 0.5, 0.6, 0.9, 0.9, 0.9]), "okay");
  /* one reading a second from the 3D view; at is when it was made. Lite is judged against its own cap of 30 */
  let at = 5000; const sec = (fps, gap) => { at += gap || 1000; const f = { fps, at }; a.anFps(f); a.anFps(f); };   // the same reading twice counts once
  assert.deepStrictEqual(plain(a.anRan(false)), { tier: "lite" }, "no play yet: the tier alone");
  sec(30); assert.strictEqual(a.AN_FPS.length, 0, "the first reading may hold time before the fight");
  for (let i = 0; i < 4; i++) sec(30);
  assert.strictEqual(plain(a.anRan(true)).fps, undefined, "four seconds");
  sec(29); assert.deepStrictEqual(plain(a.anRan(true)), { fps: "smooth", tier: "lite" }, "30 a second on Lite is smooth, not slow");
  sec(2, 9000); assert.strictEqual(a.AN_FPS.length, 5, "a reading that spans a pause or a hidden page is left out");
  assert.deepStrictEqual(plain(a.anRan(false)), { fps: "smooth", tier: "lite" });
  assert.deepStrictEqual(plain(a.anRan(false)), { tier: "lite" }, "a fight's word covers only the fights since the last note");
  a.ctx.tier = "full"; for (let i = 0; i < 6; i++) sec(30);
  assert.deepStrictEqual(plain(a.anRan(false)), { fps: "slow", tier: "full" }, "30 a second on Full is half of what it tries for");
  for (let i = 0; i < 5; i++) sec(45); assert.strictEqual(plain(a.anRan(false)).fps, "okay");
  for (let i = 0; i < 5; i++) sec(120); assert.strictEqual(plain(a.anRan(false)).fps, "smooth");
  assert.deepStrictEqual(Object.keys(a.anClean(a.anRan(true))).sort(), ["fps", "tier"], "both facts pass the filter, and nothing else is added");
  for (const bent of ["my own words", "constructor", { a: 1 }, 7]) { a.ctx.tier = bent; assert.strictEqual(plain(a.anRan(true)).tier, "lite", "a tier from a bent save went out"); }
  a.ctx.tier = "full";
  a.AN_Q.length = 0; a.anTrack("fight_finished", Object.assign({ won: true }, a.anRan(true))); a.flush();
  const p = JSON.parse(a.sent[0].body).batch[0].properties;
  assert(["smooth", "okay", "slow"].includes(p.fps)); assert.strictEqual(p.tier, "full"); assert.strictEqual(p.won, true);
  /* switched off, on itch or on another address nothing is even counted */
  a.anSet(false); const n = a.AN_FPS.length; for (let i = 0; i < 6; i++) sec(60); assert.strictEqual(a.AN_FPS.length, n, "counted while switched off");
  const b = loadAnalytics("localhost"); let t = 0; for (let i = 0; i < 8; i++) b.anFps({ fps: 60, at: t += 1000 });
  assert.strictEqual(b.AN_FPS.length, 0, "counted on a local copy"); assert.strictEqual(plain(b.anRan(true)).fps, undefined);
});
check("a backup code never carries this phone's Play counts choice", () => {
  const ctx = load(); ctx.live = game(); ctx.S = ctx.live;
  ctx.localStorage.setItem("scr-analytics", "off");
  const code = ctx.buCode(), back = ctx.buRead(code);
  assert(!JSON.stringify(back).includes("scr-analytics") && !JSON.stringify(plain(ctx.buMake())).includes("scr-analytics"));
});

let bad = 0;
for (const [name, fn] of checks) {
  try { fn(); console.log("ok   " + name); }
  catch (e) { bad++; console.log("FAIL " + name + "\n     " + String(e && e.message || e).split("\n").join("\n     ")); }
}
console.log(bad ? `\n${bad} of ${checks.length} checks failed` : `\nall ${checks.length} save code checks passed`);
process.exit(bad ? 1 : 0);
