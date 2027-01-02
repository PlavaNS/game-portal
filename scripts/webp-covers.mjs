// Makes a WebP copy of every small ("-s.jpg") cover we host ourselves.
//
// Covers shown in cards and on the player stage all go through small() in build.mjs,
// which serves the "-s" copy. Those were JPEGs, and PageSpeed (03.12.2026) listed nine
// of them on the homepage alone as "Improve image delivery - use a modern image format",
// 76 KiB of 199 KiB total. WebP at q80 keeps the exact pixel size (no resize, no crop,
// so titles on covers stay whole - Marko, 30.10.2026) and saves roughly a third.
//
// The JPEGs stay in the repo: build.mjs only switches a card to .webp when the .webp
// file really exists (WEBP_SET), so a missing or failed conversion silently falls back
// to the JPEG and a cover can never go blank. Full-size covers keep their .jpg name
// because they are the og:image / schema image that social scrapers read.
//
// Needs sharp, like localize-thumbs.mjs, so it runs in that same workflow.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.join(import.meta.dirname, '..');
let made = 0, skipped = 0, before = 0, after = 0;
let smalls = 0;

// 10.12.2026: a flat quality of 80 left the busiest covers at 28-37 KiB each, and PageSpeed
// (mobile, homepage) listed three of them under "Improve image delivery" - 56 KiB of savings -
// while the LCP element itself is the "-s" cover of the first trio card. A card cover is never
// shown larger than about 360 CSS px, so the byte budget matters more than the last few percent
// of quality: encode at the highest quality that fits TARGET, and stop at FLOOR so a noisy
// screenshot can never be crushed. Quiet covers already under TARGET keep quality 80.
const TARGET = 20 * 1024;
const QUALITIES = [80, 76, 70, 64, 60, 58];
const FLOOR = QUALITIES[QUALITIES.length - 1];
async function encodeWebp(src) {
  for (const quality of QUALITIES) {
    const buf = await sharp(src).webp({ quality, effort: 6 }).toBuffer();
    if (buf.length <= TARGET || quality === FLOOR) return { buf, quality };
  }
}

async function samePicture(a, b) {
  const [x, y] = await Promise.all([a, b].map(f => sharp(f).removeAlpha().resize(32, 24, { fit: 'fill' }).raw().toBuffer()));
  return x.reduce((sum, v, i) => sum + Math.abs(v - y[i]), 0) / x.length < 10;
}

// First: a card cover with no "-s" copy at all is served full size in the cards.
// PageSpeed (07.12.2026) caught two of those on the homepage, 122 and 118 KiB each,
// because nothing makes the small copy when a cover is added by hand or by make-cover.mjs.
// The "-s" copy is a plain 400px-wide resize - same aspect ratio, no crop, so the title
// painted on the cover stays whole (Marko, 30.10.2026).
//
// Only the covers the data files really use as a card thumb get one. Screenshots and
// press art in static/assets/our are shown large, and small() in build.mjs swaps in the
// "-s" copy for ANY cover path it finds on disk, so making "-s" files for those would
// quietly downgrade a full-size screenshot.
const thumbNames = new Set();
for (const f of ['data/community-games.json', 'data/our-games.json']) {
  let raw;
  try { raw = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch { continue; }
  const list = Array.isArray(raw) ? raw : Object.values(raw).flat();
  for (const g of list) {
    const m = /\/assets\/(community|our)\/([^/?]+)\.jpg/.exec(String(g && g.thumb || ''));
    if (m) thumbNames.add(`${m[1]}/${m[2]}`);
  }
}

for (const d of ['community', 'our']) {
  const dir = path.join(ROOT, 'static/assets', d);
  let files = [];
  try { files = fs.readdirSync(dir); } catch { continue; }
  for (const f of files.sort()) {
    if (!f.endsWith('.jpg') || f.endsWith('-s.jpg')) continue;
    const base = f.slice(0, -4);
    if (!thumbNames.has(`${d}/${base}`)) continue;
    if (files.some(x => x === `${base}-s.jpg` || x === `${base}-s.webp`)) continue;
    const src = path.join(dir, f);
    const out = path.join(dir, `${base}-s.jpg`);
    const meta = await sharp(src).metadata();
    if (!meta.width || meta.width <= 400) continue; // already small enough to serve as is
    await sharp(src).resize({ width: 400, withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(out);
    const got = await sharp(out).metadata();
    // The resize must keep the aspect ratio, or the cover would be squashed - drop it if it did not.
    if (Math.abs(got.width / got.height - meta.width / meta.height) > 0.01) {
      console.log(`${f}: aspect changed ${meta.width}x${meta.height} -> ${got.width}x${got.height}, dropping the copy`);
      fs.unlinkSync(out);
      continue;
    }
    console.log(`${f}: small copy ${got.width}x${got.height}, ${(fs.statSync(src).size / 1024).toFixed(0)} -> ${(fs.statSync(out).size / 1024).toFixed(0)} KiB`);
    smalls++;
  }
}

for (const d of ['community', 'our']) {
  const dir = path.join(ROOT, 'static/assets', d);
  let files = [];
  try { files = fs.readdirSync(dir); } catch { continue; }
  for (const f of files.sort()) {
    if (!f.endsWith('-s.jpg')) continue;
    const src = path.join(dir, f);
    const out = src.replace(/-s\.jpg$/, '-s.webp');
    // Re-encode a copy that shows another picture than its JPEG, and one still over the byte budget.
    // File times cannot tell: a fresh CI checkout gives every file the same one (2.1.2027, a replaced
    // cover kept its old .webp in the cards).
    if (fs.existsSync(out) && fs.statSync(out).size <= TARGET && await samePicture(src, out)) { skipped++; continue; }
    const meta = await sharp(src).metadata();
    const enc = await encodeWebp(src);
    fs.writeFileSync(out, enc.buf);
    const got = await sharp(out).metadata();
    if (got.width !== meta.width || got.height !== meta.height) {
      console.log(`${f}: size changed ${meta.width}x${meta.height} -> ${got.width}x${got.height}, dropping the copy`);
      fs.unlinkSync(out);
      continue;
    }
    // Keep the JPEG if WebP somehow came out bigger.
    if (fs.statSync(out).size >= fs.statSync(src).size) { fs.unlinkSync(out); skipped++; continue; }
    console.log(`${f}: q${enc.quality}, ${(fs.statSync(src).size / 1024).toFixed(1)} -> ${(fs.statSync(out).size / 1024).toFixed(1)} KiB`);
    before += fs.statSync(src).size; after += fs.statSync(out).size; made++;
  }
}
console.log(`webp covers: ${smalls} small copies, ${made} written, ${skipped} left alone` +
  (made ? `, ${(before / 1024).toFixed(0)} KiB -> ${(after / 1024).toFixed(0)} KiB (-${(100 - after / before * 100).toFixed(0)}%)` : ''));
