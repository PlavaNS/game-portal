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

for (const d of ['community', 'our']) {
  const dir = path.join(ROOT, 'static/assets', d);
  let files = [];
  try { files = fs.readdirSync(dir); } catch { continue; }
  for (const f of files.sort()) {
    if (!f.endsWith('-s.jpg')) continue;
    const src = path.join(dir, f);
    const out = src.replace(/-s\.jpg$/, '-s.webp');
    if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs) { skipped++; continue; }
    const meta = await sharp(src).metadata();
    await sharp(src).webp({ quality: 80, effort: 5 }).toFile(out);
    const got = await sharp(out).metadata();
    if (got.width !== meta.width || got.height !== meta.height) {
      console.log(`${f}: size changed ${meta.width}x${meta.height} -> ${got.width}x${got.height}, dropping the copy`);
      fs.unlinkSync(out);
      continue;
    }
    // Keep the JPEG if WebP somehow came out bigger.
    if (fs.statSync(out).size >= fs.statSync(src).size) { fs.unlinkSync(out); skipped++; continue; }
    before += fs.statSync(src).size; after += fs.statSync(out).size; made++;
  }
}
console.log(`webp covers: ${made} written, ${skipped} left alone` +
  (made ? `, ${(before / 1024).toFixed(0)} KiB -> ${(after / 1024).toFixed(0)} KiB (-${(100 - after / before * 100).toFixed(0)}%)` : ''));
