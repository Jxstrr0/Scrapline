#!/usr/bin/env node
/* Scrapline: pictures of the bots, for judging a change to how they look. Draws the game's own opponents (and one bot per
 * body, front, back or wheel layout with -k) through the real SCRAP_VIS on a local copy of the built page, into contact
 * sheets of labelled tiles. Nothing is committed by it; run node build.js first.
 *
 *   node tools/bot-shots.js OUT.jpg [-t lite|full|ultra] [-v front|back|top|arena|side] [-k opps|bodies|weapons|attach|wheels]
 *                                   [-o id,id,...] [-c columns] [-p tile px] [-r other checkout]
 *
 *   -t tier (full)   -v the camera (front; "arena" is the fight camera's steep angle)   -k what to draw (opps: all of them)
 *   -o only these ids   -r draw another checkout's built page, for a "before" sheet: git worktree add /tmp/before main
 * It also prints each bot's triangles and draw calls, and the page's errors. Needs Playwright, as tools/make-icons.js does. */
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), http = require("http");
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; };
const OUT = A[0] && A[0][0] !== "-" ? A[0] : "/tmp/bots.jpg", TIER = opt("-t", "full"), VIEW = opt("-v", "front"), KIND = opt("-k", "opps");
const ONLY = opt("-o", ""), PX = +opt("-p", 420), ROOT = path.resolve(opt("-r", path.join(__dirname, "..")));
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/json", ".glb": "model/gltf-binary", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp3": "audio/mpeg" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise(d => srv.listen(0, "127.0.0.1", d));
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const p = await b.newPage({ viewport: { width: 640, height: 640 }, deviceScaleFactor: 1 }), errs = [];
  p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/ERR_FAILED/.test(m.text()) || /^model /.test(m.text())) errs.push(m.text()); });
  /* only three.js and its addons come from outside: no visit counts, no sign-in check */
  await p.route(u => !/^(127\.0\.0\.1|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net)$/.test(u.hostname) && u.protocol !== "blob:" && u.protocol !== "data:", r => r.abort());
  await p.goto("http://127.0.0.1:" + srv.address().port + "/index.html");
  await p.waitForFunction(() => typeof SCRAP_VIS !== "undefined" && typeof lvOpp === "function" && SCRAP_VIS._state.mats, null, { timeout: 60000 });
  const list = await p.evaluate(([kind, only]) => {
    const S = SCRAP_SIM, L = [], base = c => S.normCfg(Object.assign({}, JSON.parse(JSON.stringify(S.DEFAULT_CFG)), c));
    const each = (slot, more) => Object.keys(S.PARTS[slot]).forEach(id => L.push({ id, name: S.PARTS[slot][id].name || id, cfg: base(Object.assign({ [slot]: id }, more || {})) }));
    if (kind === "bodies") { each("body", { weapon: "none" }); each("body", { weapon: "vsp" }); }
    else if (kind === "weapons") each("weapon"); else if (kind === "wheels") { each("wheels", { weapon: "wedge" }); each("wheelbase", { weapon: "wedge" }); }
    else if (kind === "attach") { each("front", { weapon: "none" }); each("back", { weapon: "none" }); }
    else S.OPPONENTS.forEach(o => L.push({ id: o.id, name: o.name + " (" + o.cls + ")", cfg: S.opponentCfg(o), opp: 1 }));
    const w = only ? only.split(",") : null; window.__shots = w ? L.filter(x => w.includes(x.id)) : L; return window.__shots.length;
  }, [KIND, ONLY]);
  /* the draw loop off; then one pass over every bot so each asks for the model kits it needs, and wait for those to land */
  await p.evaluate(t => { SCRAP_VIS.setQuality(t); SCRAP_VIS.setView("workshop"); SCRAP_VIS.setRun({ paused: true });
    window.__b = window.__shots.map(x => SCRAP_SIM.evalBuild(x.cfg)); __b.forEach(b => SCRAP_VIS.setBot(b)); }, TIER);
  if (TIER !== "lite") { await p.waitForFunction(() => window.THREE && THREE.GLTFLoader, null, { timeout: 60000 });
    for (let i = 0; i < 2; i++) { await p.evaluate(() => { __b.forEach(b => SCRAP_VIS.setBot(b)); }); await p.waitForTimeout(1500); } await p.waitForLoadState("networkidle"); }
  const cols = +opt("-c", Math.min(4, list)), info = [];
  await p.evaluate(([cols, px, n]) => { const c = window.__sheet = document.createElement("canvas"); c.width = cols * px; c.height = Math.ceil(n / cols) * px * .75;
    const V = SCRAP_VIS._state; V.r.setPixelRatio(1); V.r.setSize(px * 1.5, px * .75 * 1.5, false); if (V.comp) { V.comp.setPixelRatio(1); V.comp.setSize(px * 1.5, px * .75 * 1.5); } V.r.info.autoReset = false; }, [cols, PX, list]);
  for (let i = 0; i < list; i++) info.push(await p.evaluate(([i, cols, px, view]) => {
    const x = __shots[i], V = SCRAP_VIS._state, W = { front: [-.75, .42, 6.2], back: [2.4, .5, 6.2], top: [-.001, 1.45, 6.6], arena: [-.5, .98, 6.6], side: [-1.5, .12, 6] }[view], c = V.cam;
    SCRAP_VIS.setLivery(x.opp ? lvOpp(x.id) : lvMine()); SCRAP_VIS.setBot(__b[i]);
    c.fov = 26; c.near = .1; c.far = 100; c.aspect = 4 / 3; c.updateProjectionMatrix(); const cp = Math.cos(W[1]);
    c.position.set(Math.sin(W[0]) * cp * W[2], .3 + Math.sin(W[1]) * W[2], Math.cos(W[0]) * cp * W[2]); c.lookAt(0, .3, 0);
    V.r.info.reset(); if (V.comp) V.comp.render(); else V.r.render(V.scene, c);
    let tris = 0, calls = 0; V.bot.traverse(o => { if (!o.isMesh || !o.visible) return; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; calls++; });
    const g = __sheet.getContext("2d"), X = i % cols * px, Y = Math.floor(i / cols) * px * .75; g.drawImage(V.canvas, X, Y, px, px * .75);
    g.fillStyle = "#fff"; g.font = "600 " + Math.round(px / 24) + "px sans-serif"; g.fillText(x.name, X + px * .03, Y + px * .06);
    return x.id + " " + Math.round(tris) + " tris, " + calls + " meshes";
  }, [i, cols, PX, VIEW]));
  const u = await p.evaluate(() => __sheet.toDataURL("image/jpeg", .9)); fs.writeFileSync(OUT, Buffer.from(u.split(",")[1], "base64"));
  console.log(info.join("\n")); console.log("wrote " + OUT); for (const e of new Set(errs)) console.log("page: " + e.slice(0, 300));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
