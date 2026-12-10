#!/usr/bin/env node
/* tools/itch-zip.js: packs the game for itch.io (0.1.76.2, Kelbo, 9 December 2026).
   Adapted from 350Chev tools/itch-zip.js (2026-12-09).
   Itch takes an HTML game as one .zip with index.html at the top (at most 1,000 files, 500 MB unpacked, 200 MB a file,
   no paths that start with "/"). This writes itch/scrapline-<version>.zip from the built page and the media folders. sw.js is left out (the page never registers it on itch, see ON_ITCH in
   src/app/state.js) and so is the Passport bridge page (the itch copy has no Passport button and the studio's Passport could not reach it there; its storage is shared with every other itch game, see docs/ITCH.md).
     node build.js && node tools/itch-zip.js
   Then upload the zip on the game's itch.io edit page under Uploads, tick "This file will be played in the browser", and set
   the embed options listed in docs/ITCH.md. Plain node, no packages: the zip is written by hand below (deflate from zlib). */
"use strict";
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const ROOT = path.join(__dirname, "..");
const FILES = ["index.html", "manifest.webmanifest"];
const DIRS = ["icons", "sounds", "models", "textures"];
const LIMIT = { files: 1000, total: 500 * 1024 * 1024, one: 200 * 1024 * 1024 };

const version = (fs.readFileSync(path.join(ROOT, "src/app/state.js"), "utf8").match(/const VERSION="([\d.]+)"/) || [])[1] || "dev";
function walk(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) throw new Error("missing: " + rel + " (run node build.js first)");
  if (fs.statSync(abs).isFile()) return [rel];
  return fs.readdirSync(abs).sort().flatMap(n => n.startsWith(".") ? [] : walk(path.posix.join(rel, n)));
}
const list = [...FILES, ...DIRS].flatMap(walk);

// CRC-32 (the zip format's checksum), table-driven so it runs on any node
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

const parts = [], central = []; let offset = 0, total = 0;
const STORE = /\.(mp3|ogg|jpg|jpeg|png|webp|glb|woff2?)$/i;   // already squeezed: storing them is as small and much quicker
for (const rel of list) {
  const data = fs.readFileSync(path.join(ROOT, rel)); total += data.length;
  if (data.length > LIMIT.one) throw new Error(rel + " is over itch's 200 MB a file");
  const deflate = !STORE.test(rel), body = deflate ? zlib.deflateRawSync(data, { level: 9 }) : data;
  const name = Buffer.from(rel, "utf8"), crc = crc32(data), method = deflate ? 8 : 0;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(method, 8);
  local.writeUInt16LE(0, 10); local.writeUInt16LE(0x21, 12);   // time 00:00, date 1980-01-01: the same zip from the same files
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(method, 10);
  cen.writeUInt16LE(0, 12); cen.writeUInt16LE(0x21, 14); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(body.length, 20); cen.writeUInt32LE(data.length, 24);
  cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE(offset, 42);
  parts.push(local, name, body); central.push(cen, name); offset += 30 + name.length + body.length;
}
if (list.length > LIMIT.files) throw new Error(list.length + " files: itch takes 1,000 at most");
if (total > LIMIT.total) throw new Error("over itch's 500 MB unpacked");
const cenBuf = Buffer.concat(central), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10);
end.writeUInt32LE(cenBuf.length, 12); end.writeUInt32LE(offset, 16);
const out = path.join(ROOT, "itch", `scrapline-${version}.zip`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.concat([...parts, cenBuf, end]));
console.log(`${path.relative(ROOT, out)}: ${list.length} files, ${(total / 1048576).toFixed(1)} MB unpacked, ${(fs.statSync(out).size / 1048576).toFixed(1)} MB zipped`);
