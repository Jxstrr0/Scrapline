#!/usr/bin/env node
/* Scrapline: the build-maths test (plan section 4e). Run from the repo root after `node build.js`:
     node tools/sim-test.js          the checks, plus a table of DEFAULT_CFG and every TEST_BUILDS build in every class
     node tools/sim-test.js -q       the checks only
     node tools/sim-test.js beetle   one class's table
   It cuts SCRAP_SIM out of the built index.html (so it tests what ships), runs evalBuild, and exits 1 if:
   src/sim/ calls Math.random, Date.now or performance.now (determinism, plan section 0); a part is missing a field; a test
   build is over the limit, can't be laid out, or (apart from "sloppy" and "glass") comes in more than 5% under; a result holds NaN;
   evalBuild isn't repeatable or changes its input; or an archetype has lost what makes it that archetype. */
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const args = process.argv.slice(2), quiet = args.includes("-q"), only = args.find(a => !a.startsWith("-"));
let fails = 0;
const fail = (m) => { fails++; console.log("FAIL " + m); };

/* ---- 1. banned calls in src/sim (comments stripped first, so the rule can be written down) ---- */
for (const f of fs.readdirSync(path.join(ROOT, "src/sim"))) {
  const src = fs.readFileSync(path.join(ROOT, "src/sim", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
  for (const bad of ["Math.random", "Date.now", "performance.now", "new Date"]) if (src.includes(bad)) fail(`src/sim/${f} uses ${bad}`);
}

/* ---- load the sim from the built page ---- */
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), at = html.indexOf("Scrapline: robot sim core");
if (at < 0) { console.log("FAIL no sim block in index.html (run node build.js)"); process.exit(1); }
const code = html.slice(html.lastIndexOf("<script>", at) + 8, html.indexOf("</script>", at));
const mod = { exports: {} };
new Function("module", "exports", code)(mod, mod.exports);
const SIM = mod.exports;

/* ---- 2. every part has its fields ---- */
const NEED = {
  chassis: ["massPerCell", "hp", "flex", "heightMm"], armour: ["thickMm", "density", "absorbPerG", "hpPerG", "deflect"],
  drive: ["pods", "massG", "speedMs", "forceN", "powerW", "heatW", "hp", "motorFrac"], wheels: ["massG", "grip", "radiusMm", "exposure", "hp"],
  battery: ["massG", "capacityWs", "dischargeW", "hp"], electronics: ["massG", "maxPowerW", "heatW", "coolingW", "idleW", "hp"],
  weapon: ["massG", "motorMassG", "powerW", "heatW", "hp"], weaponMaterial: ["massMult", "hp", "shearMult", "bite"], extras: ["massG", "hp"]
};
for (const slot in NEED) {
  if (!Array.isArray(SIM.PARTS[slot])) { fail("PARTS." + slot + " missing"); continue; }
  const ids = new Set();
  for (const p of SIM.PARTS[slot]) {
    if (ids.has(p.id)) fail(`PARTS.${slot} has ${p.id} twice`); ids.add(p.id);
    for (const k of ["id", "name", "unlock"]) if (typeof p[k] !== "string") fail(`PARTS.${slot}.${p.id} has no ${k}`);
    if (!/^(start|tool:[a-z]+|rnd:[a-z]+)$/.test(p.unlock || "")) fail(`PARTS.${slot}.${p.id} unlock "${p.unlock}"`);
    for (const k of ["cost", "hours"].concat(NEED[slot])) if (!Number.isFinite(p[k])) fail(`PARTS.${slot}.${p.id}.${k} is not a number`);
    if (p.type === "spear") for (const k of ["shots", "forceN", "strokeMm", "rechargeS"]) if (!Number.isFinite(p[k])) fail(`PARTS.weapon.${p.id}.${k}`);
    if (p.type === "spinner" || p.type === "saw") for (const k of ["discMass", p.bodyR ? "bodyR" : p.boomMm ? "boomMm" : "radius", "rpmMax", "shapeK", "bite", "recoil"]) if (!Number.isFinite(p[k])) fail(`PARTS.weapon.${p.id}.${k}`);
  }
}

/* ---- helpers ---- */
function walk(o, where) {   // NaN, undefined or a non-finite number anywhere (Infinity only where it means "never")
  if (typeof o === "number") { if (Number.isNaN(o)) fail(where + " is NaN"); return; }
  if (o === undefined) { fail(where + " is undefined"); return; }
  if (o && typeof o === "object") for (const k in o) walk(o[k], where + "." + k);
}
const n = (v, d) => v == null ? "never" : !Number.isFinite(v) ? "-" : v.toFixed(d || 0);
const sevs = (b, s) => b.stress.filter((x) => x.sev === s).length;

/* ---- 3. every build in every class ---- */
const builds = [{ id: "default", name: "DEFAULT_CFG", cfg: SIM.DEFAULT_CFG }].concat(SIM.TEST_BUILDS);
const head = "build      grams      %   m/s  turn  wpn J  spin  edge  clr inv  run s heat s weak   exp    Th   hrs  bad warn";
for (const cls of SIM.CLASS_IDS) {
  const rows = [];
  for (const t of builds) {
    const cfg = Object.assign({}, t.cfg, { cls }), before = JSON.stringify(cfg);
    const b = SIM.evalBuild(cfg), again = SIM.evalBuild(cfg);
    const tag = `${cls}/${t.id}`;
    if (JSON.stringify(cfg) !== before) fail(tag + ": evalBuild changed its input");
    if (JSON.stringify(b) !== JSON.stringify(again)) fail(tag + ": evalBuild is not repeatable");
    walk(b, tag);
    if (!b.valid) fail(tag + ": " + b.errors.join("; "));
    if (b.layout.unplaced.length) fail(tag + ": no room for " + b.layout.unplaced.join(", "));
    if (t.id === "sloppy" || t.id === "glass") { if (!b.stress.some((s) => s.id === "under")) fail(tag + ": should be flagged as under budget"); }
    else if (b.underBudgetPct > 5) fail(`${tag}: ${b.underBudgetPct.toFixed(1)}% under the limit`);
    /* archetypes keep their point */
    const g = SIM.WEDGE_GAUGES[cls];
    if (t.id === "wedge" && b.height.frontEdgeMm > g[0]) fail(`${tag}: wedge edge ${b.height.frontEdgeMm} mm is above the lowest gauge`);
    if (t.id === "flipper" && b.weapon.canLiftKg < b.limitKg) fail(`${tag}: flipper can't lift a class-limit bot`);
    if (["hsp", "vsp", "drum", "under"].includes(t.id) && b.weapon.spinUpS > 4) fail(`${tag}: spin-up ${b.weapon.spinUpS.toFixed(1)} s`);
    if (t.id === "invert" && !b.height.drivesInverted) fail(`${tag}: invertible box can't drive upside down`);
    if (t.id !== "glass" && t.id !== "sloppy" && b.runtimeS < 90) fail(`${tag}: runtime ${b.runtimeS.toFixed(0)} s`);
    rows.push(`${t.id.padEnd(9)} ${n(b.totalG).padStart(6)} ${(100 * b.totalG / b.limitG).toFixed(1).padStart(6)} ${n(b.driveSpeed, 1).padStart(5)} ${n(b.turnRate, 1).padStart(5)} ${n(b.weapon.energyJ).padStart(6)} ${n(b.weapon.spinUpS, 1).padStart(5)} ${n(b.height.frontEdgeMm, 1).padStart(5)} ${n(b.height.clearanceMm, 1).padStart(4)} ${(b.height.drivesInverted ? "yes" : b.height.invertible ? "srt" : "no").padStart(3)} ${n(b.runtimeS).padStart(6)} ${n(b.heat.fightDerateS).padStart(6)} ${b.weakestFace.padEnd(5)} ${n(b.exposureScore, 2).padStart(5)} ${n(b.cost).padStart(5)} ${n(b.buildHours, 1).padStart(5)} ${String(sevs(b, "bad")).padStart(4)} ${String(sevs(b, "warn")).padStart(4)}`);
  }
  if (!quiet && (!only || only === cls)) console.log(`\n${SIM.CLASSES[cls].name} (${SIM.CLASSES[cls].limitG} g)\n${head}\n${rows.join("\n")}`);
}

/* ---- 4. the layout moves the COM; an illegal place is fixed, not trusted ---- */
{
  const base = SIM.evalBuild(SIM.DEFAULT_CFG), moved = SIM.evalBuild(Object.assign({}, SIM.DEFAULT_CFG, { layout: { battery: [0, 3], electronics: [0, 2] } }));
  if (!(moved.com.x < base.com.x - 0.002)) fail(`moving the battery left didn't move the COM left (${base.com.x} -> ${moved.com.x})`);
  if (moved.stress.some((s) => /pulls/i.test(s.text))) fail("an off-centre bot should get no pulls warning: a fight never drifts (Kelbo, 26 December 2026)");
  const bad = SIM.evalBuild(Object.assign({}, SIM.DEFAULT_CFG, { layout: { weapon: [1, 4], battery: [9, 9] } }));
  if (!bad.valid || bad.layout.place.weapon[1] !== 0) fail("an illegal weapon place should be moved back to the front row");
  const over = SIM.evalBuild(Object.assign({}, SIM.DEFAULT_CFG, { armour: { front: "ar500", back: "ar500", left: "ar500", right: "ar500", top: "ar500" }, chassis: "steel" }));
  if (over.valid || over.verdict !== "over") fail("an all-AR500 steel beetle should be over the limit");
  const odd = SIM.evalBuild({ cls: "beetle", weapon: "laser" });
  if (odd.valid || !odd.errors.some((e) => /laser/.test(e))) fail("an unknown part should be reported");
  /* unknown ids from a damaged save: reported, swapped for the default part, never a crash, and mass and cost agree */
  for (const bad of [{ armour: { front: "plate9" } }, { battery: "zzz", electronics: "basic" }, { electronics: "zzz" }, { chassis: "zzz" }, { extras: ["jet"] }, { wheels: "mecanum", weapon: "zap" }]) {
    const cfg = Object.assign({}, SIM.DEFAULT_CFG, bad), lbl = JSON.stringify(bad);
    let r; try { r = SIM.evalBuild(cfg); } catch (e) { fail(`${lbl}: evalBuild threw ${e.message}`); continue; }
    if (r.valid || !r.errors.some((e) => /^Unknown/.test(e))) fail(`${lbl}: the unknown id should be reported`);
    const fixed = SIM.evalBuild(SIM.normCfg(cfg));
    if (!fixed.valid || Math.abs(fixed.totalG - r.totalG) > 1e-6) fail(`${lbl}: the default part's mass should stand in (${r.totalG} vs ${fixed.totalG})`);
    if (SIM.fitBill(null, cfg).cost !== r.cost) fail(`${lbl}: fitBill and evalBuild disagree on cost`);
  }
}

/* ---- 5. pay on fit: the whole bot from nothing is evalBuild's cost; one change pays for that part only ---- */
{
  for (const cls of SIM.CLASS_IDS) {
    const cfg = Object.assign({}, SIM.DEFAULT_CFG, { cls }), all = SIM.fitBill(null, cfg);
    if (all.cost !== SIM.evalBuild(cfg).cost) fail(`${cls}: fitBill(null) ${all.cost} != evalBuild cost ${SIM.evalBuild(cfg).cost}`);
    if (SIM.fitBill(cfg, cfg).lines.length) fail(`${cls}: an unchanged bot should cost nothing to fit`);
  }
  const a = SIM.DEFAULT_CFG, b = Object.assign({}, a, { battery: "small", armour: Object.assign({}, a.armour, { top: "none", back: "steel" }), extras: ["skid"] });
  const bill = SIM.fitBill(a, b), ids = bill.lines.map((l) => l.slot + ":" + l.id).sort().join(" ");
  if (ids !== "armour:steel battery:small extras:skid") fail("fitBill lines " + ids);
  if (!SIM.sameParts(a, Object.assign({}, a, { layout: { battery: [0, 3] } })) || SIM.sameParts(a, b)) fail("sameParts");
  const w = SIM.fitBill(a, Object.assign({}, a, { weapon: "drum" }));
  if (!w.lines.some((l) => l.slot === "weaponMaterial")) fail("a new weapon should pay for its material");
  /* taking things off: listed as removed, never as a €0 line; with no weapon the material doesn't matter */
  const off = SIM.fitBill(a, Object.assign({}, a, { weapon: "none", armour: Object.assign({}, a.armour, { back: "none" }) }));
  if (off.lines.length || off.removed.map((l) => l.slot).sort().join() !== "armour,weapon") fail("taking the weapon and a plate off: " + JSON.stringify(off));
  const pusher = Object.assign({}, a, { weapon: "none" });
  if (!SIM.sameParts(pusher, Object.assign({}, pusher, { weaponMaterial: "ti" }))) fail("with no weapon, the material shouldn't count as a change");
}

/* ---- 6. the bench (PR 3): every test on every build in every class, repeatable and finite; the measured numbers agree
   with the predictions where they should, and the impact, gauge and drop tests say what they should ---- */
{
  const finite = (o, path) => { if (typeof o === "number") { if (!isFinite(o)) return path; return null; }
    if (o && typeof o === "object") for (const k in o) { const r = finite(o[k], path + "." + k); if (r) return r; } return null; };
  for (const cls of SIM.CLASS_IDS) for (const t of SIM.TEST_BUILDS) {
    const b = SIM.evalBuild(Object.assign({}, t.cfg, { cls })), r = SIM.runBench(b), lbl = `${cls}/${t.id}`;
    if (JSON.stringify(r) !== JSON.stringify(SIM.runBench(SIM.evalBuild(Object.assign({}, t.cfg, { cls }))))) fail(`${lbl}: bench not repeatable`);
    const bad = finite(r, "bench"); if (bad) fail(`${lbl}: ${bad} is not finite`);
    if (!(r.drive.topSpeed > 0) || r.drive.topSpeed > r.drive.predicted + 1e-6 || r.drive.timeS == null) fail(`${lbl}: drive test ${r.drive.topSpeed} vs ${r.drive.predicted}`);
    if (r.weapon.kind === "spin" && !(r.weapon.spinUpS >= r.weapon.predicted * 0.99 && r.weapon.spinUpS < 10)) fail(`${lbl}: spin-up ${r.weapon.spinUpS} vs predicted ${r.weapon.predicted}`);
    if (r.weapon.kind === "flip") { const h = r.weapon.rows.map((q) => q.heightM); if (!r.weapon.rows[2].lifts || h[0] < h[1] || h[1] < h[2]) fail(`${lbl}: flipper test masses ${h}`); }
    for (const f of ["front", "back", "left", "right"]) if (r.impact.faces[f].failJ == null) fail(`${lbl}: nothing broke behind the ${f} face`);
    if (!r.impact.weakest) fail(`${lbl}: no weakest face`);
    if (r.weapon.kind === "spin" && r.endurance.derateS == null && r.endurance.runtimeS != null && Math.abs(r.endurance.runtimeS / b.runtimeS - 1) > 0.1) fail(`${lbl}: endurance ${r.endurance.runtimeS} s vs predicted ${b.runtimeS} s`);
    const m = SIM.stressReport(b, r); if (!m.some((l) => l.measured) || !m.some((l) => l.id === "impact")) fail(`${lbl}: the stress report should use the bench`);
  }
  const B = (cfg) => SIM.evalBuild(Object.assign({}, SIM.DEFAULT_CFG, cfg));
  if (SIM.runBench(SIM.evalBuild(SIM.TEST_BUILDS.find((t) => t.id === "wedge").cfg), "gauge").under !== 0) fail("nothing should get under the wedge");
  const bare = SIM.runBench(B({ armour: Object.assign({}, SIM.DEFAULT_CFG.armour, { back: "none" }) }), "impact").faces.back;
  const steel = SIM.runBench(B({ armour: Object.assign({}, SIM.DEFAULT_CFG.armour, { back: "steel" }) }), "impact").faces.back;
  if (!(bare.failJ < steel.failJ) || bare.plateJ !== 0) fail(`a bare rear should break sooner than a steel one (${bare.failJ} vs ${steel.failJ})`);
  const d = B({}), e = d.armourMapJ.front.absorbJ, h1 = SIM.hitFace(d, "front", e * SIM.DAMAGE.yieldAt * 0.9), h0 = SIM.hitFace(d, "front", e * 0.9);
  if (h1.plate || h1.parts.length) fail("a hit the front plate springs back from should do no damage");
  if (!(h0.plate > 0) || h0.plateBroken || h0.parts.length) fail("a hit the front plate absorbs should dent it and reach nothing behind it");
  /* bending: a side hit reaches the wheel, the wheel's side pulls, a battered plate absorbs less, and hard plate gives least */
  {
    const s1 = SIM.damageState(d), side = d.armourMapJ.left.absorbJ; let hits = 0;
    while (SIM.damageEffects(d, s1).sides.left.bend < 0.3 && hits++ < 200) SIM.hitFace(d, "left", side, s1);
    const fx = SIM.damageEffects(d, s1);
    if (!(fx.pull > 0) || fx.sides.right.bend !== 0 || !(fx.drag > 1)) fail(`hits on the left should bend the left wheels and pull left (pull ${fx.pull}, drag ${fx.drag})`);
    const fresh = SIM.hitFace(d, "left", side * 2), worn = SIM.hitFace(d, "left", side * 2, Object.assign(SIM.damageState(d), { armour: Object.assign(SIM.damageState(d).armour, { left: d.armourMapJ.left.hpJ * 0.3 }) }));
    if (!(worn.absorbed < fresh.absorbed)) fail("a crumpled plate should absorb less");
    const ar = B({ armour: Object.assign({}, SIM.DEFAULT_CFG.armour, { left: "ar500" }) }), al = B({ armour: Object.assign({}, SIM.DEFAULT_CFG.armour, { left: "alu" }) }),
      dent = (b) => SIM.hitFace(b, "left", b.armourMapJ.left.absorbJ).plate / b.armourMapJ.left.absorbJ;
    if (!(dent(ar) < dent(al))) fail("AR500 should dent less than aluminium");
    console.log(`bending: ${hits} hits at the plate's own absorb bend the left wheels to ${fx.sides.left.bend.toFixed(2)}; a plate at 30% absorbs ${(100 * worn.absorbed / fresh.absorbed).toFixed(0)}% of what a new one does`);
  }
  const st = SIM.damageState(d), big = e + d.armourMapJ.front.hpJ * 0.6; SIM.hitFace(d, "front", big, st); const h2 = SIM.hitFace(d, "front", big, st);
  if (!h2.plateBroken || !h2.parts.length) fail("two big hits should break the front plate and reach the parts behind it");
  if (SIM.runBench(SIM.evalBuild(SIM.TEST_BUILDS.find((t) => t.id === "invert").cfg), "drop").inverted.outcome !== "drives") fail("the invertible box should drive away upside down");
  if (SIM.runBench(SIM.evalBuild(SIM.TEST_BUILDS.find((t) => t.id === "hsp").cfg), "drop").inverted.outcome !== "rights") fail("the self-righter should put the hsp back");
  if (SIM.runBench(B({ wheels: "tracks" }), "drop").inverted.outcome !== "stuck") fail("tracks, a vertical spinner and no self-righter should be stuck upside down");
  const capped = B({ electronics: "basic", battery: "small" }), ce = SIM.runBench(capped, "endurance");
  if (!(capped.powerScale < 0.9) || Math.abs(ce.runtimeS / capped.runtimeS - 1) > 0.1) fail(`a power-capped bot's endurance (${ce.runtimeS} s) should match its prediction (${capped.runtimeS} s)`);
  const slow = Object.assign({}, B({}), {}); slow.weapon = Object.assign({}, slow.weapon, { spinPowerW: 0.5 });
  const sw = SIM.runBench(slow, "weapon"); if (sw.spinUpS !== null || !SIM.stressReport(slow, { weapon: sw }).some((l) => l.id === "spinup" && /never/.test(l.text))) fail("a disc that never gets to full speed should say so");
  if (SIM.BENCH_TESTS.length !== 7 || SIM.BENCH_TESTS.filter((t) => t.hours === 0).map((t) => t.id).join() !== "drive,weapon") fail("seven tests, the drive and weapon tests free");
}

/* ---- PR 8: your own disc profile, the high-pressure flipper, minibots, the season's rules ---- */
{
  const B = (cfg) => SIM.evalBuild(Object.assign({}, SIM.DEFAULT_CFG, cfg));
  const st = B({}), mid = B({ disc: { name: "Two", teeth: 2, rim: "mid" } });
  if (Math.abs(mid.weapon.storedJ - st.weapon.storedJ) > 1e-6 || Math.abs(mid.weapon.bite - st.weapon.bite) > 1e-9 || mid.totalG !== st.totalG) fail("two teeth and a medium rim should be the stock disc");
  const heavy = B({ tune: { teeth: -1 }, disc: { name: "Heavy", rim: "heavy" } }), light = B({ tune: { teeth: 1 }, disc: { name: "Light", rim: "light" } });   // 0.1.48: the teeth are the Tooth count dial
  if (!(heavy.weapon.storedJ > st.weapon.storedJ && heavy.weapon.spinUpS > st.weapon.spinUpS && heavy.weapon.bite > st.weapon.bite)) fail("a one-tooth heavy rim should store more, spin up slower and bite deeper");
  if (!(light.weapon.storedJ < st.weapon.storedJ && light.weapon.bite < st.weapon.bite && light.totalG < st.totalG)) fail("a three-tooth light rim should store less, bite less and weigh less");
  if (SIM.normCfg(Object.assign({}, SIM.DEFAULT_CFG, { weapon: "wedge", disc: { teeth: 1, rim: "mid" } })).disc) fail("a disc profile belongs on a spinner only");
  if (SIM.normCfg({ disc: { teeth: 1, rim: "gold" } }).disc) fail("a disc profile with an unknown rim should be dropped");
  if (SIM.normCfg({ disc: { teeth: 1, rim: "mid", name: "<b>" + "x".repeat(40) } }).disc.name.length > SIM.DISC_PROFILES.nameMax || /</.test(SIM.normCfg({ disc: { teeth: 1, rim: "mid", name: "<b>" } }).disc.name)) fail("a disc name is cleaned and cut short");
  const nd = Object.assign({}, SIM.DEFAULT_CFG, { disc: { name: "A", teeth: 1, rim: "mid" } });
  if (SIM.sameParts(SIM.DEFAULT_CFG, nd) || !SIM.fitBill(SIM.DEFAULT_CFG, nd).lines.some((l) => l.slot === "weaponMaterial")) fail("a new disc profile is a new disc on the bill");
  const fl = SIM.evalBuild(Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === "flipper").cfg, { cls: "beetle", weapon: "flipper2" })), f1 = SIM.evalBuild(Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === "flipper").cfg, { cls: "beetle" }));
  if (!fl.valid || !(fl.weapon.shots > f1.weapon.shots && fl.weapon.launchJ > f1.weapon.launchJ)) fail("the high-pressure flipper should fit the flipper build with more shots and a harder throw");
  if (SIM.evalBuild(Object.assign({}, SIM.DEFAULT_CFG, { cls: "ant", extras: ["minibot"] })).valid) fail("an antweight can't carry a minibot");
  for (const cls of ["beetle", "hobby", "feather", "heavy"]) { const m = SIM.evalBuild(Object.assign({}, SIM.MINIBOT.cfg, { cls: SIM.MINIBOT.cls[cls] })); if (!m.valid) fail(`the ${cls}'s minibot should be a valid build: ${m.errors.join("; ")}`); }
  if (SIM.evalBuild(SIM.DEFAULT_CFG, { limitG: 1600 }).limitG !== 1600 || heavy.valid || !SIM.evalBuild(heavy.cfg, { limitG: 1600 }).valid) fail("a season's limit should change the class limit");
  const F = SIM.newFight({ seed: 3, rules: { capJ: 50 }, bots: [{ cfg: SIM.DEFAULT_CFG, driver: { style: "auto", skill: 0.5 } }, { cfg: SIM.DEFAULT_CFG, driver: { style: "auto", skill: 0.5 } }] });
  if (Math.abs(0.5 * F.bots[0].b.weapon.inertia * F.bots[0].b.weapon.omega ** 2 - 50) > 0.01) fail("an energy cap should bring the disc's top speed down to store the cap");
  console.log("PR 8 checks: disc profiles, the high-pressure flipper, minibots, season rules");
}

/* ---- 0.1.15.3: the weapon bay (b.bay) and an open bay as a weak spot ---- */
{
  const KIND = { vsp: "slot", drisk: "slot", saw: "slot", drum: "pocket", beater: "pocket", hsp: "well", under: "underwell", hammer: "deck", flipper: "deck", flipper2: "deck",
    lifter: "deck", grabber: "deck", clamp: "deck", crusher: "deck", wedge: "none", none: "none", shell: "none", ring: "none", melty: "none", thwack: "none", spear: "none", flame: "none" }, eps = 1e-9;
  for (const cls of SIM.CLASS_IDS) for (const w of SIM.PARTS.weapon) {
    const b = SIM.evalBuild(Object.assign({}, SIM.DEFAULT_CFG, { cls, weapon: w.id, disc: null })), y = b.bay, lbl = `${cls}/${w.id}`;
    if (!y) { fail(`${lbl}: no bay`); continue; }
    if (y.kind !== (KIND[w.id] || "?")) fail(`${lbl}: bay ${y.kind}, should be ${KIND[w.id]}`);
    const W = b.widthM, L = b.lengthM;
    for (const k of ["topFrac", "belowFrac"]) if (!(y[k] >= 0 && y[k] <= 1)) fail(`${lbl}: ${k} ${y[k]} outside 0..1`);
    if (!y.openTop && y.topFrac !== 0) fail(`${lbl}: topFrac ${y.topFrac} on a bay that isn't open from above`);
    if (!y.openBelow && y.belowFrac !== 0) fail(`${lbl}: belowFrac ${y.belowFrac} on a bay that isn't open from below`);
    if (y.kind === "none") { if (y.rect || y.u || y.openTop || y.openBelow) fail(`${lbl}: no bay, but a rect or an opening`); continue; }
    const r = y.rect;
    if (!r || r[0] < -W / 2 - eps || r[2] > W / 2 + eps || r[1] < -L / 2 - eps || r[3] > L / 2 + eps || !(r[2] > r[0]) || !(r[3] > r[1])) fail(`${lbl}: bay rect ${r} outside the body ${W} x ${L}`);
    const u = y.u && y.u.rect, want = r && [r[0] / W, -r[3] / L, r[2] / W, -r[1] / L];
    if (!u || u.some((v, i) => Math.abs(v - want[i]) > eps)) fail(`${lbl}: bay u ${u} should be ${want}`);
    if ((y.kind === "slot" || y.kind === "pocket" || y.kind === "well") !== y.openTop) fail(`${lbl}: a ${y.kind} should${y.openTop ? " not" : ""} be open from above`);
    if ((w.id === "vsp" || w.id === "drum" || w.id === "under" || w.id === "beater" || w.id === "drisk") !== y.openBelow) fail(`${lbl}: openBelow ${y.openBelow}`);
    if (y.openTop && !(y.topFrac > 0)) fail(`${lbl}: an open bay with no share of the top`);
  }
  /* a hit from above into the bay skips the plate and lands on the weapon first */
  const b = SIM.evalBuild(Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === "hsp").cfg, { cls: "beetle" })), A = b.armourMapJ.top, E = A.absorbJ + A.hpJ * 0.5;
  const onPlate = SIM.hitFace(b, "top", E), intoBay = SIM.hitFace(b, "top", E, null, 1, true), wd = (h) => h.parts.filter((p) => p.key === "weapon").reduce((a, p) => a + p.dmg, 0);
  if (!(A.absorbJ > 0) || onPlate.parts.length || !(onPlate.plate > 0)) fail("a hit the top plate holds should do no damage behind it");
  if (intoBay.plate || intoBay.absorbed || !intoBay.bay || !intoBay.parts.length || intoBay.parts[0].key !== "weapon" || !(wd(intoBay) > wd(onPlate))) fail("a hit into the open bay should skip the plate and land on the weapon first");
  /* in a fight: no open bay, no draws (the fight is the same whatever bayMul is); a hammer finds a horizontal disc's well */
  const T = (id) => SIM.TEST_BUILDS.find((t) => t.id === id).cfg, run = (a, d, seed) => SIM.runFight({ seed, arena: "box", bots: [{ cfg: T(a), driver: { style: "auto", skill: 0.85 } }, { cfg: T(d), driver: { style: "auto", skill: 0.85 } }] });
  const mul = SIM.DAMAGE.bayMul, logOf = (a, d, seed) => JSON.stringify(run(a, d, seed).log);
  SIM.DAMAGE.bayMul = 1; const flat1 = logOf("hammer", "flipper", 5); SIM.DAMAGE.bayMul = 3; const flat3 = logOf("hammer", "flipper", 5);
  let bayHits = 0; for (let s = 1; s <= 12 && !bayHits; s++) bayHits += run("hammer", "hsp", s).log.entries.filter((e) => e.bay && e.v === 1).length;
  SIM.DAMAGE.bayMul = mul;
  if (flat1 !== flat3) fail("a fight with no open bay should not change with DAMAGE.bayMul");
  if (!bayHits) fail("a hammer should land in a horizontal disc's well now and then");
  console.log("0.1.15.3 checks: weapon bays in every class, hits into the bay");
}

/* 0.1.32: front attachments, the back slot, the grabber */
{
  const T = (id) => Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === id).cfg, { cls: "beetle" });
  for (const f of SIM.PARTS.front) for (const k of SIM.PARTS.back) {
    const b = SIM.evalBuild(Object.assign(T("vsp"), { front: f.id, back: k.id }));
    if (!b.front || b.front.id !== f.id || !b.back || b.back.id !== k.id) fail(`vsp + ${f.id} + ${k.id}: front/back missing from evalBuild`);
    if (!(b.height.frontEdgeMm > 0) || !(b.height.backEdgeMm > 0) || !(b.height.frontBareMm >= b.height.frontEdgeMm - 1e-9)) fail(`vsp + ${f.id} + ${k.id}: edges ${b.height.frontEdgeMm} / ${b.height.backEdgeMm} / ${b.height.frontBareMm}`);
    if (f.id !== "none" && !b.parts.some((p) => p.key === "front")) fail(`vsp + ${f.id}: the front isn't a part that can be hit`);
    if (k.id !== "none" && !b.parts.some((p) => p.key === "back")) fail(`vsp + ${k.id}: the back part isn't a part that can be hit`);
  }
  const base = SIM.evalBuild(T("vsp")), wl = SIM.evalBuild(Object.assign(T("vsp"), { front: "wedgelets" }));
  if (!(wl.height.frontEdgeMm < base.height.frontEdgeMm) && base.height.frontEdgeMm > 1) fail("wedgelets should lower a box's front edge");
  if (Math.abs(wl.totalG - base.totalG - SIM.part("front", "wedgelets").massG) > 1) fail(`wedgelets should weigh ${SIM.part("front", "wedgelets").massG} g, added ${wl.totalG - base.totalG}`);
  for (const w of ["wedge", "lifter", "flipper", "grabber"]) { const b = SIM.evalBuild(Object.assign(T("lifter"), { weapon: w, front: "spike" }));
    if (b.valid || !b.errors.some((e) => /own front/.test(e))) fail(`a ${w} with a front attachment should be refused`); }
  const kk = SIM.evalBuild(Object.assign(T("hsp"), { back: "kicker" }));
  if (!kk.back.kick || !(kk.back.kick.canLiftKg > 0) || !kk.height.selfRight) fail("a kicker should flick, and self-right a bot with no other righter");
  if (!(kk.power.idleW > base.power.idleW - 1e-9)) fail("a kicker should draw from the battery");
  const gb = SIM.evalBuild(T("lifter")), gr = SIM.evalBuild(Object.assign(T("lifter"), { weapon: "grabber" }));
  if (!gr.valid) fail(`the lifter test build with a grabber should be valid: ${gr.errors.join("; ")}`);
  if (!(gr.weapon.canLiftKg >= SIM.CLASSES.beetle.limitG / 1000)) fail(`a beetle grabber should lift a beetle (${gr.weapon.canLiftKg} kg)`);
  /* a grabber fight and a kicker fight replay the same from their logs; a grabber gets a grab in */
  const fight = (a, b, seed) => SIM.runFight({ seed, arena: "clubbox", bots: [{ cfg: a, driver: { style: "auto", skill: 0.8 } }, { cfg: b, driver: { style: "auto", skill: 0.8 } }] });
  let grabs = 0, kicks = 0;
  for (let s = 1; s <= 6; s++) {
    const r = fight(Object.assign(T("lifter"), { weapon: "grabber" }), T("brick"), s), r2 = fight(Object.assign(T("hsp"), { back: "kicker", front: "plow" }), T("flipper"), s);
    for (const x of [r, r2]) { const rp = SIM.replayFight(JSON.parse(JSON.stringify(x.log))); if (!rp || rp.winner !== x.winner || rp.timeS !== x.timeS) fail(`seed ${s}: a 0.1.32 fight replays differently`); }
    grabs += r.log.entries.filter((e) => e.k === "grab" && e.a === 0).length; kicks += r2.log.entries.filter((e) => e.k === "kick" && e.a === 0).length;
  }
  if (!grabs) fail("a grabber should grab in six fights against the brick");
  console.log(`0.1.32 checks: fronts x backs, own fronts, the kicker, the grabber (${grabs} grabs, ${kicks} kicks in 6 fights; replays match)`);
}

/* 0.1.34: the odd bodies (shell, ring, meltybrain, shuffler legs) */
{
  const T = (id) => Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === id).cfg, { cls: "beetle" });
  for (const id of SIM.ALL_ROUND) {
    const c = Object.assign(T("hsp"), { weapon: id, front: "none", back: "none" }), b = SIM.evalBuild(c);
    if (!b.weapon.allRound || b.weapon.mountM[0] !== 0 || b.weapon.mountM[1] !== 0) fail(`${id}: not all round at the middle`);
    if (!(b.weapon.storedJ > 60 && b.weapon.storedJ < 260)) fail(`${id}: beetle stores ${b.weapon.storedJ} J`);
    for (const k of [{ front: "spike" }, { back: "rearspike" }]) { const r = SIM.evalBuild(Object.assign({}, c, k));
      if (r.valid || !r.errors.some((e) => /all the way round/.test(e))) fail(`${id} with ${JSON.stringify(k)} should be refused`); }
    if (b.bay && b.bay.kind !== "none") fail(`${id}: bay ${b.bay.kind}`);
  }
  if (!SIM.evalBuild(Object.assign(T("hsp"), { weapon: "melty", front: "none", back: "none" })).height.drivesInverted) fail("a meltybrain should drive either way up");
  const lw = SIM.evalBuild(Object.assign(T("vsp"), { wheelbase: "legs" })), sw = SIM.evalBuild(T("vsp")), L = SIM.part("wheelbase", "legs");
  if (lw.limitG !== Math.round(sw.limitG * L.limitMul)) fail(`legs: limit ${lw.limitG}, should be ${sw.limitG} x ${L.limitMul}`);
  if (!(lw.driveSpeed < sw.driveSpeed * 0.6)) fail(`legs should be slow: ${lw.driveSpeed} vs ${sw.driveSpeed}`);
  /* fights replay the same; a meltybrain loses its sync at least once in a few fights against heavy hitters */
  const fight = (a, b, seed) => SIM.runFight({ seed, arena: "clubbox", bots: [{ cfg: a, driver: { style: "auto", skill: 0.8 } }, { cfg: b, driver: { style: "auto", skill: 0.8 } }] });
  let sync = 0;
  for (let s = 1; s <= 6; s++) for (const [a, b] of [[Object.assign(T("hsp"), { weapon: "melty", front: "none", back: "none" }), T(s % 2 ? "vsp" : "drum")],
    [Object.assign(T("hsp"), { weapon: s % 2 ? "shell" : "ring", front: "none", back: "none" }), T("wedge")], [Object.assign(T("vsp"), { wheelbase: "legs" }), T("brick")]]) {
    const r = fight(a, b, s), rp = SIM.replayFight(JSON.parse(JSON.stringify(r.log)));
    if (!rp || rp.winner !== r.winner || rp.timeS !== r.timeS) fail(`seed ${s}: a 0.1.34 fight (${a.weapon}/${a.wheelbase}) replays differently`);
    sync += r.log.entries.filter((e) => e.k === "self" && e.what === "sync").length;
  }
  if (!sync) fail("a meltybrain should lose its sync at least once in six fights against spinners");
  console.log(`0.1.34 checks: shell, ring and meltybrain all round, legs (limit x${L.limitMul}), ${sync} lost syncs in 6 fights; replays match`);
}

/* 0.1.35: the AI driving audit. A spun-up shell or a heavyweight's disc can still pivot at full lock (the gyro
   takes most of the turn, never all of it); AI drivers don't drive themselves into the pit; fights replay the same */
{
  const T = (id, cls) => Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === id).cfg, { cls });
  for (const [name, cfg] of [["beetle shell", Object.assign(T("hsp", "beetle"), { weapon: "shell", front: "none", back: "none" })],
    ["heavy vertical disc", T("vsp", "heavy")]]) {
    const F = SIM.newFight({ seed: 7, arena: "clubbox", bots: [{ cfg }, { cfg: T("brick", cfg.cls), driver: { style: "auto", skill: 0 } }] });
    const me = F.bots[0];
    for (let i = 0; i < 120; i++) SIM.stepFight(F, [{ weapon: 1 }, {}]);   // spin it up standing still
    const h0 = me.h;
    for (let i = 0; i < 120; i++) SIM.stepFight(F, [{ weapon: 1, steer: 1 }, {}]);
    const turned = Math.abs(me.h - h0);
    if (!(turned > 0.3)) fail(`${name}: turned only ${turned.toFixed(2)} rad in 2 s at full lock with the weapon up`);
    else console.log(`  ${name}: ${turned.toFixed(2)} rad in 2 s at full lock, weapon spun up`);
  }
  /* self-inflicted pit falls: a fall with no touch, no air and no hit in the second before */
  let selfPit = 0, n = 0;
  const ids = ["wedge", "hsp", "vsp", "flipper", "drum", "invert"];
  for (let s = 1; s <= 8; s++) {
    const a = T(ids[s % ids.length], "beetle"), b = T(ids[(s + 2) % ids.length], "beetle");
    const F = SIM.newFight({ seed: s, arena: s % 2 ? "clubbox" : "tabletop", bots: [{ cfg: a, driver: { style: "auto", skill: 0.8 } }, { cfg: b, driver: { style: "auto", skill: 0.8 } }] });
    const last = [-9, -9];let seen = 0;
    while (!F.over) {
      SIM.stepFight(F);
      for (const o of F.bots) { const t = F.bots[1 - o.i]; if (o.touch[t.i] != null && F.t - o.touch[t.i] < 0.05) last[o.i] = F.t; if (o.air) last[o.i] = F.t; }
      for (; seen < F.log.length; seen++) { const e = F.log[seen]; if (e.k === "hit") last[e.v] = F.t;   // a blade can reach a bot the body never touches (0.1.53)
        if (e.k === "pit" && F.t - last[e.v] > 1) selfPit++; }
    }
    n++;
    const r = SIM.fightResult(F), rp = SIM.replayFight(JSON.parse(JSON.stringify(r.log)));
    if (!rp || rp.winner !== r.winner || rp.timeS !== r.timeS) fail(`seed ${s}: a 0.1.35 fight replays differently`);
  }
  if (selfPit) fail(`${selfPit} self-inflicted pit falls in ${n} AI fights`);
  console.log(`0.1.35 checks: spun-up spinners pivot; ${selfPit} self-inflicted pit falls in ${n} AI fights; replays match`);
}

/* ---------- 0.1.37: flame grates ---------- */
{
  const T = (id, cls) => Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === id).cfg, { cls });
  let grates = 0;
  for (const arena of SIM.ARENA_IDS) {
    const F = SIM.newFight({ seed: 3, arena, bots: [{ cfg: Object.assign(T("brick", "beetle"), { extras: [] }) }, { cfg: T("wedge", "beetle") }] });   // no skid plate: that soaks the burn up (not the heat)
    const gi = F.arena.haz.findIndex((h) => h.type === "flame"); if (gi < 0) continue;
    grates++;
    const h = F.arena.haz[gi], me = F.bots[0], cx = (h.rect[0] + h.rect[2]) / 2, cy = (h.rect[1] + h.rect[3]) / 2;
    const ph = (t) => SIM.flamePhase({ t }, h);
    if (ph(h.startS - 0.1) !== 0 || ph(h.startS + 0.1) !== 1 || ph(h.startS + h.warnS + 0.1) !== 2 || ph(h.startS + h.warnS + h.activeS + 0.1) !== 0)
      fail(`${arena}: the flame grate's cold / pilot / burn timing is off`);
    let hp0 = null, heat0 = null, licks = 0;
    while (F.t < h.startS + h.periodS && !F.over) {
      me.x = cx; me.y = cy; me.vx = 0; me.vy = 0;
      if (hp0 == null && F.t >= h.startS) { hp0 = me.stats.taken; heat0 = me.heat.d; }
      SIM.stepFight(F, [{}, {}]);
    }
    for (const e of F.log) if (e.k === "flame") licks++;
    const lost = me.stats.taken - hp0, heat = me.heat.d - heat0, bud = me.b.heat.drive.budgetJ;
    if (licks !== 1) fail(`${arena}: ${licks} flame bursts logged in one cycle, expected 1`);
    if (!(lost > 0)) fail(`${arena}: a bot parked on the burning grate took no damage`);
    if (!(heat > 0.3 * bud)) fail(`${arena}: a bot parked on the burning grate only gained ${(100 * heat / bud).toFixed(0)}% of its drive heat budget`);
    if (me.heat.d > bud * SIM.FIGHT.flameCap + 1e-6) fail(`${arena}: flame heat ran past the cap`);
    console.log(`  ${arena}: one burn costs a parked beetle brick ${lost.toFixed(1)} J of damage and ${(100 * heat / bud).toFixed(0)}% of its drive heat budget`);
  }
  if (grates < 2) fail(`only ${grates} arenas have a flame grate, expected 2`);
  let n = 0;
  for (let s = 1; s <= 6; s++) {
    const r = SIM.runFight({ seed: s, arena: s % 2 ? "stahl" : "eisenhalle", bots: [{ cfg: T(s % 2 ? "hsp" : "drum", "beetle"), driver: { style: "auto", skill: 0.8 } }, { cfg: T("wedge", "beetle"), driver: { style: "auto", skill: 0.8 } }] });
    const rp = SIM.replayFight(JSON.parse(JSON.stringify(r.log))); n++;
    if (!rp || rp.winner !== r.winner || rp.timeS !== r.timeS) fail(`seed ${s}: a flame-grate fight replays differently`);
  }
  console.log(`0.1.37 checks: ${grates} flame grates burn on time, heat and damage a parked bot, stay under the cap; ${n}/${n} replays match`);
}

/* ---------- 0.1.38: the bench test dummy ---------- */
{
  const T = (id, cls) => Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === id).cfg, { cls });
  for (const cls of SIM.CLASS_IDS) for (const d of SIM.BENCH_DUMMIES) { const b = SIM.evalBuild(Object.assign({}, d.cfg, { cls })); if (!b.valid) fail(`the ${d.name} isn't a legal ${cls} (${b.totalG} g of ${b.limitG})`); }
  let n = 0;
  for (const cls of ["ant", "beetle", "heavy"]) for (const id of ["hsp", "vsp", "wedge", "flipper", "hammer"]) {
    const cfg = T(id, cls), r = SIM.runBench(cfg, "dummy"), r2 = SIM.runBench(cfg, "dummy"); n++;
    walk(r, `dummy ${cls} ${id}`);
    if (JSON.stringify(r) !== JSON.stringify(r2)) fail(`${cls} ${id}: the dummy test gave two different answers`);
    if (r.rows.length !== 3) fail(`${cls} ${id}: ${r.rows.length} dummies, expected 3`);
    for (const q of r.rows) {
      if (!(q.share >= 0 && q.share <= 1) || !(q.ranS <= r.S + 1e-6) || q.trace.length < 2) fail(`${cls} ${id} vs ${q.id}: a bad dummy row`);
      const b = SIM.evalBuild(cfg), d = SIM.BENCH_DUMMIES.find((x) => x.id === q.id), sp = SIM.benchDummySpec(b, d), F = SIM.newFight(sp);
      while (F.n < q.steps && !F.over) SIM.stepFight(F, null);
      if (Math.abs(SIM.damageShare(F.bots[1].b, F.bots[1].st) - q.share) > 1e-9) fail(`${cls} ${id} vs ${q.id}: the spec doesn't play back to the same damage`);
    }
    if (id === "hsp" && !(r.rows[0].share > r.rows[2].share)) fail(`${cls} hsp: the plywood box (${(r.rows[0].share * 100).toFixed(0)}%) should take more than the brick (${(r.rows[2].share * 100).toFixed(0)}%)`);
    if (id === "hsp" && !(r.rows[0].hits > 0)) fail(`${cls} hsp: no hits on the plywood box`);
  }
  const h = SIM.runBench(T("hsp", "beetle"), "dummy").rows;
  console.log(`0.1.38 checks: 3 legal dummies in every class; ${n} dummy tests repeat and play back; beetle spinner does ${h.map((q) => (q.share * 100).toFixed(0) + "%").join(" / ")} to ply / alu / brick`);
}

/* ---- 0.1.47: the driving school. Every drill's bots are legal beetles; the instructor (drillAuto) finishes each one with
   a medal, twice the same; the run plays back from its log to the same score; hands off the stick scores no time drill;
   the medal tables are in order; an ordinary fight has no drill in it ---- */
{
  const line = [];
  if ((SIM.SCHOOL.seed >>> 4) & 3) fail("SCHOOL.seed turns the floor: bits 4 and 5 must be clear");
  for (const d of SIM.DRILLS) {
    const tag = `drill ${d.id}`;
    for (const c of [d.bot].concat((d.others || []).map((o) => o.cfg))) { const b = SIM.evalBuild(c); if (!b.valid || b.cls !== SIM.SCHOOL.cls) fail(`${tag}: a bot isn't a legal ${SIM.SCHOOL.cls} (${Math.round(b.totalG)} g of ${b.limitG})`); }
    const m = d.medals, asc = d.kind === "time";
    if (m.length !== 3 || !(asc ? m[0] < m[1] && m[1] < m[2] : m[0] > m[1] && m[1] > m[2])) fail(`${tag}: medals out of order`);
    if (SIM.drillMedal(d, m[0]) !== 3 || SIM.drillMedal(d, m[1]) !== 2 || SIM.drillMedal(d, m[2]) !== 1 || SIM.drillMedal(d, asc ? m[2] + 1 : m[2] - 1) !== 0 || SIM.drillMedal(d, null) !== 0) fail(`${tag}: drillMedal doesn't follow the table`);
    const run = () => { const F = SIM.newFight(SIM.drillSpec(d.id)); let k = 0; while (!F.over && k++ < 60 * 120) SIM.stepFight(F, { 0: SIM.drillAuto(F) }); return F; };
    const A = run(), B = run(), D = A.drill;
    if (!A.over || A.reason !== "drill") fail(`${tag}: the instructor's run didn't end as a drill`);
    if (!D.pass || D.medal < 2) fail(`${tag}: the instructor only got medal ${D.medal} (score ${D.score}, ${D.why})`);
    if (D.score !== B.drill.score || A.n !== B.n) fail(`${tag}: two runs differ (${D.score} and ${B.drill.score})`);
    if (asc && D.k !== D.n) fail(`${tag}: finished on step ${D.k} of ${D.n}`);
    const log = SIM.fightResult(A).log;
    if (log.drill !== d.id || log.noReplay) fail(`${tag}: the log doesn't carry the drill`);
    const play = {}; for (const i in log.inputs) play[i] = SIM.unpackInputs(log.inputs[i]);
    const R = SIM.newFight({ seed: log.seed, arena: log.arena, rules: log.rules, drill: log.drill, bots: log.bots, play });
    while (R.n < log.steps && !R.over) SIM.stepFight(R, null);
    if (!R.over || R.drill.score !== D.score || R.drill.medal !== D.medal) fail(`${tag}: the replay scores ${R.drill.score}, the run ${D.score}`);
    const I = SIM.newFight(SIM.drillSpec(d.id)); while (!I.over) SIM.stepFight(I, null);
    if (asc && (I.drill.pass || I.drill.score != null || I.winner != null)) fail(`${tag}: hands off the stick still passed`);
    if (!asc && I.drill.medal > 1) fail(`${tag}: hands off the stick got medal ${I.drill.medal} (${I.drill.score})`);
    line.push(`${d.id} ${D.score}${d.kind === "hit" ? " J" : " s"}`);
  }
  const T = (id, cls) => Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === id).cfg, { cls });
  const N = SIM.newFight({ seed: 5, arena: "box", bots: [{ cfg: T("wedge", "beetle") }, { cfg: T("brick", "beetle") }] });
  if (N.drill || N.spec.drill) fail("an ordinary fight has a drill in it");
  let threw = false; try { SIM.newFight({ seed: 5, bots: [{ cfg: T("wedge", "beetle") }] }); } catch (e) { threw = true; }
  if (!threw) fail("newFight took one bot without a drill");
  console.log(`0.1.47 checks: ${SIM.DRILLS.length} drills, the instructor medals in each and replays to the same score: ${line.join(", ")}`);
}

/* ---- 0.1.48: the Tooth count dial ---- */
{
  const D = SIM.DEFAULT_CFG, B = (cfg) => SIM.evalBuild(Object.assign({}, D, cfg)), tn = (n) => ({ tune: { teeth: n } });
  const T = SIM.TUNE.teeth, st = B({});
  if (SIM.TUNE_IDS.indexOf("teeth") < 0 || T.labels.length !== T.max - T.min + 1 || T.base + T.min !== 1 || T.base + T.max !== 5) fail("the Tooth count dial should run from one tooth to five");
  if (st.weapon.teeth !== 2 || st.weapon.hitGap !== 1 || B(tn(0)).weapon.bite !== st.weapon.bite) fail("two teeth are stock");
  let prev = null; const row = [];
  for (let n = T.min; n <= T.max; n++) {
    const b = B(tn(n)), w = b.weapon;
    if (!b.valid || w.teeth !== T.base + n || b.totalG !== st.totalG || Math.abs(w.storedJ - st.weapon.storedJ) > 1e-9) fail(`tooth count ${T.base + n}: the dial should change no weight and no stored energy`);
    if (prev && !(w.bite < prev.bite && w.recoil < prev.recoil && w.hitGap < prev.hitGap && w.minSpin < prev.minSpin && w.bendJ > prev.bendJ && w.shearJ > prev.shearJ)) fail(`tooth count ${T.base + n}: more teeth should bite less, kick less, hit again sooner, bite at a lower speed and be harder to bend`);
    prev = w; row.push(`${w.teeth}: bite ${w.bite.toFixed(2)}, ${(w.storedJ * w.bite).toFixed(0)} J a hit, kick x${(w.recoil / st.weapon.recoil).toFixed(2)}, gap ${(w.hitGap * SIM.FIGHT.hitGapS).toFixed(2)} s`);
  }
  if (SIM.normCfg(Object.assign({}, D, tn(9))).tune.teeth !== T.max || SIM.normCfg(Object.assign({}, D, tn(-9))).tune.teeth !== T.min) fail("the dial is kept inside its range");
  for (const w of ["wedge", "hammer", "saw", "shell", "ring", "melty", "none"]) {
    if (SIM.tuneOn("teeth", w) || SIM.normCfg(Object.assign({}, D, { weapon: w }, tn(2))).tune.teeth !== 0) fail(`${w}: the Tooth count dial is for a disc or a drum only`);
  }
  for (const w of ["hsp", "vsp", "drum", "beater", "drisk", "under"]) if (!SIM.tuneOn("teeth", w)) fail(`${w} should have the Tooth count dial`);
  if (!SIM.tuneOn("volt", "wedge")) fail("the other dials are for every bot");
  /* a disc profile from before the dial carried its teeth: they move onto the dial, and the bot hits as it did */
  const old = SIM.normCfg(Object.assign({}, D, { tune: { volt: 1, wheel: 0, bias: 0 }, disc: { name: "Old", teeth: 1, rim: "heavy" } }));
  if (old.tune.teeth !== -1 || old.tune.volt !== 1 || old.disc.teeth !== undefined || old.disc.rim !== "heavy") fail("an old disc profile's teeth should move onto the dial");
  const ob = SIM.evalBuild(old), nb = B({ tune: { volt: 1, teeth: -1 }, disc: { name: "Old", rim: "heavy" } });
  if (ob.weapon.bendJ !== nb.weapon.bendJ || ob.weapon.bite !== nb.weapon.bite || ob.weapon.storedJ !== nb.weapon.storedJ || ob.weapon.recoil !== nb.weapon.recoil) fail("an old one-tooth disc should hit the same from the dial");
  if (SIM.normCfg(Object.assign({}, D, { tune: { teeth: 2 }, disc: { name: "Old", teeth: 1, rim: "mid" } })).tune.teeth !== 2) fail("a cfg with the dial keeps the dial, not the old profile's teeth");
  if (!SIM.sameParts(D, Object.assign({}, D, tn(3))) || SIM.fitBill(D, Object.assign({}, D, tn(3))).lines.length) fail("the dial is free: no new parts, nothing on the bill");
  /* in a fight: the dial changes how it goes, and the same dial gives the same fight (the numbers are printed, not enforced) */
  const tgt = SIM.TEST_BUILDS.find((t) => t.id === "brick").cfg, run = (n) => {
    let hits = 0, best = 0;
    for (let s = 1; s <= 6; s++) { const F = SIM.runFight({ seed: 40 + s, arena: "box", bots: [{ cfg: Object.assign({}, D, tn(n)), driver: { style: "auto", skill: 0.8 } }, { cfg: Object.assign({}, tgt, { cls: "beetle" }), driver: { style: "auto", skill: 0.8 } }] });
      hits += F.bots[0].stats.hits; best += F.bots[0].stats.dealt; }
    return { hits, best };
  };
  const one = run(-1), five = run(3);
  const again = run(-1);
  if (again.hits !== one.hits || again.best !== one.best) fail("the same fights with the same dial should come out the same");
  if (one.hits === five.hits && one.best === five.best) fail("the Tooth count dial changed nothing in a fight");
  console.log(`0.1.48 checks: tooth count ${row.join("; ")}. Six fights against the brick: one tooth ${one.hits} hits (${one.best.toFixed(0)} J dealt), five teeth ${five.hits} hits (${five.best.toFixed(0)} J dealt)`);
}

/* 0.1.63: the thwackbot tail and the two-wheel drum */
{
  const T = (id) => Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === id).cfg, { cls: "beetle" });
  const tail = Object.assign({}, SIM.DEFAULT_CFG, { weapon: "thwack", weaponMaterial: "steel", front: "none", back: "none" }), drum = Object.assign({}, tail, { body: "cylinder" });
  for (const cls of SIM.CLASS_IDS) {
    const b = SIM.evalBuild(Object.assign({}, tail, { cls })), w = b.weapon;
    if (!b.valid) fail(`${cls} tail: ${b.errors.join("; ")}`);
    if (!w.thwack || w.melty || w.allRound) fail(`${cls} tail: flags thwack ${w.thwack}, melty ${w.melty}, allRound ${w.allRound}`);
    if (Math.abs(w.mountM[0] - b.com.x) > 1e-9 || Math.abs(w.mountM[1] - b.com.y) > 1e-9) fail(`${cls} tail: it should spin about the centre of mass`);
    if (!(w.radiusM > b.lengthM / 2 + w.boomM + b.com.y - 1e-6)) fail(`${cls} tail: its reach ${w.radiusM} m stops short of its head`);
    if (!(w.storedJ > 0 && w.spinUpS > 0 && w.spinUpS < 4)) fail(`${cls} tail: ${w.storedJ} J, spin-up ${w.spinUpS} s`);
  }
  const bk = SIM.evalBuild(Object.assign({}, tail, { back: "rearwedge" }));
  if (bk.valid || !bk.errors.some((e) => /boom takes the back/.test(e))) fail("a tail with a rear wedge should be refused");
  const fr = SIM.evalBuild(Object.assign({}, tail, { front: "plow" }));
  if (!fr.valid) fail(`a tail with a plow should be fine: ${fr.errors.join("; ")}`);
  for (const k of [{ wheelbase: "six" }, { wheels: "tracks" }]) { const r = SIM.evalBuild(Object.assign({}, drum, k));
    if (r.valid || !r.errors.some((e) => /two-wheel drum/i.test(e))) fail(`a drum with ${JSON.stringify(k)} should be refused`); }
  const db = SIM.evalBuild(drum), pb = SIM.evalBuild(tail);
  if (!db.valid) fail(`the drum: ${db.errors.join("; ")}`);
  if (!db.height.drivesInverted) fail("a two-wheel drum should drive either way up");
  if (!(db.turnRate > pb.turnRate)) fail(`a two-wheel drum should turn faster: ${db.turnRate} vs ${pb.turnRate}`);
  if (!(db.wheelRadiusMm > pb.wheelRadiusMm)) fail("a two-wheel drum's wheels should be bigger");
  /* fights replay the same; a spun-up tail holds still (no yaw of its own) while it hits */
  const fight = (a, b, seed) => SIM.runFight({ seed, arena: "clubbox", bots: [{ cfg: a, driver: { style: "auto", skill: 0.8 } }, { cfg: b, driver: { style: "auto", skill: 0.8 } }] });
  let hits = 0;
  for (let s = 1; s <= 4; s++) for (const b of [T("vsp"), T("wedge")]) {
    const r = fight(Object.assign({}, drum, { cls: "beetle" }), b, s), rp = SIM.replayFight(JSON.parse(JSON.stringify(r.log)));
    if (!rp || rp.winner !== r.winner || rp.timeS !== r.timeS) fail(`seed ${s}: a 0.1.63 fight replays differently`);
    hits += r.bots[0].stats.hits;
  }
  if (!hits) fail("a tail should land hits in eight fights");
  console.log(`0.1.63 checks: the tail spins about the centre of mass in every class (beetle ${pb.weapon.storedJ.toFixed(0)} J, reach ${(pb.weapon.radiusM * 1000).toFixed(0)} mm), the drum turns ${db.turnRate.toFixed(0)} vs ${pb.turnRate.toFixed(0)} and drives either way up; ${hits} tail hits in 8 fights; replays match`);
}

/* 0.1.64: the piston spear */
{
  const T = (id, cls) => Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === id).cfg, { cls: cls || "beetle" });
  const sp = (cls) => Object.assign(T("hammer", cls), { weapon: "spear" }), row = [];
  for (const cls of SIM.CLASS_IDS) {
    const b = SIM.evalBuild(sp(cls)), h = SIM.evalBuild(T("hammer", cls)), w = b.weapon, M = SIM.classMult(cls);
    if (!b.valid) fail(`${cls} spear: ${b.errors.join("; ")}`);
    if (!(w.energyJ > 0 && w.shots > 0 && w.rechargeS > 0 && w.reachM > 0)) fail(`${cls} spear: ${JSON.stringify(w)}`);
    /* its energy goes with the class's mass, as the hammer's does, so it keeps the same place against the armour in every class */
    if (Math.abs(w.energyJ / M.mass - SIM.part("weapon", "spear").forceN * SIM.part("weapon", "spear").strokeMm / 1000) > 1e-6) fail(`${cls} spear: ${w.energyJ} J doesn't go with the class's mass`);
    row.push(`${cls} ${w.energyJ.toFixed(0)} J`);
  }
  for (const f of ["wedgelets", "plow", "forks"]) { const r = SIM.evalBuild(Object.assign(sp(), { front: f })); if (r.errors.some((e) => /no room/.test(e)) || r.front.id !== f) fail(`a spear should take ${f} as a front: ${r.errors.join("; ")}`); }
  /* fights replay the same; holding the button stabs once a recharge, and a bot in the stroke takes the hit */
  const fight = (a, b, seed) => SIM.runFight({ seed, arena: "clubbox", bots: [{ cfg: a, driver: { style: "auto", skill: 0.8 } }, { cfg: b, driver: { style: "auto", skill: 0.8 } }] });
  let hits = 0, shots = 0;
  for (let s = 1; s <= 4; s++) for (const o of [T("vsp"), T("wedge")]) {
    const r = fight(sp(), o, s), rp = SIM.replayFight(JSON.parse(JSON.stringify(r.log)));
    if (!rp || rp.winner !== r.winner || rp.timeS !== r.timeS) fail(`seed ${s}: a 0.1.64 fight replays differently`);
    hits += r.bots[0].stats.hits;
  }
  const F = SIM.newFight({ seed: 3, arena: "clubbox", bots: [{ cfg: sp(), driver: null }, { cfg: T("brick"), driver: null }] }), a = F.bots[0], t = F.bots[1];
  const n0 = a.wp.shots; t.x = a.x + Math.cos(a.h) * (a.b.lengthM / 2 + t.b.lengthM / 2 + a.b.weapon.reachM * 0.5); t.y = a.y + Math.sin(a.h) * (a.b.lengthM / 2 + t.b.lengthM / 2 + a.b.weapon.reachM * 0.5); t.h = a.h + Math.PI;
  SIM.stepFight(F, [{}, {}]);   // the moved bot's outline is brought up to date on a step
  for (let i = 0; i < 30; i++) SIM.stepFight(F, [{ throttle: 0, steer: 0, weapon: 1, selfRight: 0 }, { throttle: 0, steer: 0, weapon: 0, selfRight: 0 }]);
  shots = n0 - a.wp.shots;
  if (shots !== 1) fail(`holding the button for half a second should stab once (the recharge), not ${shots} times`);
  if (!F.log.some((e) => e.k === "hit" && e.a === 0 && e.v === 1 && e.E > 0)) fail("a bot in the spear's stroke should take a hit");
  if (!hits) fail("a spear should land hits in eight fights");
  console.log(`0.1.64 checks: the spear stabs ${row.join(", ")}, takes a wedgelet, plow or forks front, fires once a recharge and hurts a bot in its stroke; ${hits} hits in 8 fights; replays match`);
}

/* 0.1.65: the clamp and lift */
{
  const T = (id, cls) => Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === id).cfg, { cls: cls || "beetle" });
  const cl = (cls) => Object.assign(T("lifter", cls), { weapon: "clamp" }), row = [];
  for (const cls of SIM.CLASS_IDS) {
    const b = SIM.evalBuild(cl(cls)), g = SIM.evalBuild(Object.assign(T("lifter", cls), { weapon: "grabber" })), w = b.weapon;
    if (!b.valid) fail(`${cls} clamp: ${b.errors.join("; ")}`);
    if (!w.clamp || w.type !== "grabber") fail(`${cls} clamp: should be a grabber with clamp set`);
    /* it raises a bot at the weight limit, and higher than the grabber */
    if (!(w.canLiftKg >= b.limitKg)) fail(`${cls} clamp: lifts ${w.canLiftKg} kg, under the ${b.limitKg} kg limit`);
    if (!(w.liftM > g.weapon.liftM * 2)) fail(`${cls} clamp: lifts ${w.liftM} m, not well above the grabber's ${g.weapon.liftM} m`);
    row.push(`${cls} ${(w.liftM * 1000).toFixed(0)} mm`);
  }
  if (!SIM.evalBuild(Object.assign(cl(), { front: "wedgelets" })).errors.length) fail("a clamp and lift is its own front: it should refuse wedgelets");
  const fight = (a, b, seed) => SIM.runFight({ seed, arena: "clubbox", bots: [{ cfg: a, driver: { style: "auto", skill: 0.8 } }, { cfg: b, driver: { style: "auto", skill: 0.8 } }] });
  let grabs = 0, drops = 0;
  for (let s = 1; s <= 4; s++) for (const o of [T("vsp"), T("brick")]) {
    const r = fight(cl(), o, s), rp = SIM.replayFight(JSON.parse(JSON.stringify(r.log)));
    if (!rp || rp.winner !== r.winner || rp.timeS !== r.timeS) fail(`seed ${s}: a 0.1.65 fight replays differently`);
    grabs += r.log.entries.filter((e) => e.k === "grab" && e.a === 0).length;
  }
  /* by hand: a dead bot in front is clamped, raised to the full lift, held, and dropped from there when the button goes */
  const F = SIM.newFight({ seed: 3, arena: "box", bots: [{ cfg: cl(), driver: null }, { cfg: T("brick"), driver: null }] }), a = F.bots[0], t = F.bots[1];
  const gap = a.b.lengthM / 2 + t.b.lengthM / 2 + a.b.weapon.reachM * 0.4;
  t.x = a.x + Math.cos(a.h) * gap; t.y = a.y + Math.sin(a.h) * gap; t.h = a.h + Math.PI;
  const on = { throttle: 0, steer: 0, weapon: 1, selfRight: 0 }, off = { throttle: 0, steer: 0, weapon: 0, selfRight: 0 };
  SIM.stepFight(F, [{}, {}]);
  const slip = SIM.FIGHT.clamp.slip; SIM.FIGHT.clamp.slip = 0;   // no wriggling out while the arm goes up, for this test
  for (let i = 0; i < 60 * 3; i++) SIM.stepFight(F, [on, off]);
  if (a.wp.held !== 1) fail("the clamp should hold a bot parked in front of it");
  else if (Math.abs(t.z - a.b.weapon.liftM) > 1e-6) fail(`a held bot should be up at the full lift (${a.b.weapon.liftM} m), not ${t.z} m`);
  for (let i = 0; i < 3; i++) SIM.stepFight(F, [off, off]);   // the inputs are read every other step
  const d = F.log.find((e) => e.k === "drop" && e.a === 0);
  if (!d || !t.air || a.wp.held != null) fail("letting go of the button should drop the bot from the arm");
  else drops++;
  for (let i = 0; i < 60; i++) SIM.stepFight(F, [off, off]);
  SIM.FIGHT.clamp.slip = slip;
  if (!F.log.some((e) => e.k === "land" || (e.k === "inv" && e.v === 1)) && t.air) fail("a dropped bot should land");
  if (!grabs) fail("a clamp and lift should grab something in eight fights");
  console.log(`0.1.65 checks: the clamp lifts ${row.join(", ")}, refuses a front, holds a bot up at the full lift and drops it when let go; ${grabs} grabs in 8 fights; replays match`);
}

/* 0.1.66: the flamethrower, the flame nozzle and the saucer */
{
  const T = (id, cls) => Object.assign({}, SIM.TEST_BUILDS.find((t) => t.id === id).cfg, { cls: cls || "beetle" });
  const fl = (cls) => Object.assign(T("hammer", cls), { weapon: "flame" }), row = [];
  const sc = (cls) => Object.assign(T("drum", cls), { body: "saucer" });
  for (const cls of SIM.CLASS_IDS) {
    const b = SIM.evalBuild(fl(cls)), s = SIM.evalBuild(sc(cls)), box = SIM.evalBuild(T("drum", cls));
    if (!b.valid) fail(`${cls} flamethrower: ${b.errors.join("; ")}`);
    if (!b.flame || b.flame.src !== "weapon" || !(b.flame.fuelS > 0) || !(b.flame.reachM > 0)) fail(`${cls} flamethrower: no flame on the build`);
    if (!s.valid) fail(`${cls} saucer: ${s.errors.join("; ")}`);
    if (!s.round || s.polygon.length !== 8) fail(`${cls} saucer: should have an eight-sided outline`);
    if (!s.height.drivesInverted) fail(`${cls} saucer: should drive either way up`);
    if (!(s.height.rimMm < box.height.clearanceMm)) fail(`${cls} saucer: its rim (${s.height.rimMm} mm) should sit under a box's clearance (${box.height.clearanceMm} mm)`);
    let n = 0, m = 0; const c = SIM.CLASSES[cls];
    for (let y = 0; y < c.gridH; y++) for (let x = 0; x < c.gridW; x++) { if (SIM.cellOn(cls, "hdpe", x, y, "saucer")) n++; if (SIM.cellOn(cls, "hdpe", x, y)) m++; }
    if (n !== m - 4 * c.fp * c.fp) fail(`${cls} saucer: should lose its four corner cells (${n} of ${m})`);
    row.push(`${cls} ${(b.flame.reachM * 1000).toFixed(0)} mm`);
  }
  if (!SIM.evalBuild(Object.assign(fl(), { front: "nozzle" })).errors.length) fail("a flamethrower should refuse a flame nozzle");
  const nz = SIM.evalBuild(Object.assign(T("vsp"), { front: "nozzle" }));
  if (!nz.flame || nz.flame.src !== "front") fail("a flame nozzle should put a flame on a vertical spinner: " + nz.errors.join("; "));
  const fight = (a, b, seed) => SIM.runFight({ seed, arena: "clubbox", bots: [{ cfg: a, driver: { style: "auto", skill: 0.8 } }, { cfg: b, driver: { style: "auto", skill: 0.8 } }] });
  let burns = 0, fires = 0;
  for (let s = 1; s <= 4; s++) for (const [a, o] of [[fl(), T("vsp")], [Object.assign(T("vsp"), { front: "nozzle" }), T("brick")], [sc(), T("wedge")], [sc(), T("flipper")]]) {
    const r = fight(a, o, s), rp = SIM.replayFight(JSON.parse(JSON.stringify(r.log)));
    if (!rp || rp.winner !== r.winner || rp.timeS !== r.timeS) fail(`seed ${s}: a 0.1.66 fight replays differently`);
    burns += r.log.entries.filter((e) => e.k === "burn" && e.a === 0).length; fires += r.log.entries.filter((e) => e.k === "fire" && e.a === 0).length;
  }
  /* by hand: a dead bot parked in front heats up and burns, and the fuel runs out */
  const F = SIM.newFight({ seed: 3, arena: "box", bots: [{ cfg: fl(), driver: null }, { cfg: T("brick"), driver: null }] }), a = F.bots[0], t = F.bots[1];
  const gap = a.b.lengthM / 2 + t.b.lengthM / 2 + a.b.flame.reachM * 0.5;
  t.x = a.x + Math.cos(a.h) * gap; t.y = a.y + Math.sin(a.h) * gap; t.h = a.h + Math.PI;
  const on = { throttle: 0, steer: 0, weapon: 1, selfRight: 0 }, off = { throttle: 0, steer: 0, weapon: 0, selfRight: 0 };
  for (let i = 0; i < 60 * 4; i++) SIM.stepFight(F, [on, off]);
  const heat = t.heat.d / t.b.heat.drive.budgetJ, burnt = t.stats.taken;
  if (!(heat > 0.8)) fail(`4 s in the flame should heat a parked bot's drive near its budget, not ${heat.toFixed(2)}`);
  if (!(burnt > 0)) fail("the flame should burn a parked bot");
  if (!(a.jd.contact > 3)) fail(`the judges should count the flame as contact (${a.jd.contact.toFixed(2)} s)`);
  for (let i = 0; i < 60 * 12; i++) SIM.stepFight(F, [on, off]);
  if (a.fl.fuel > 0 || a.fl.on) fail("the flame should run out of fuel");
  if (!fires || !burns) fail(`flames should light and burn in 16 fights (${fires} lit, ${burns} burns)`);
  console.log(`0.1.66 checks: the flame reaches ${row.join(", ")}; a parked brick in it is at ${(heat * 100).toFixed(0)}% of its drive heat after 4 s and has taken ${burnt.toFixed(1)} J; ${fires} lit and ${burns} burns in 16 fights; the saucer drives either way up on an eight-sided outline; replays match`);
}

if (fails) { console.log(`\n${fails} failed`); process.exit(1); }
console.log("\nsim-test: all checks pass");
