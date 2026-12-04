// One-off cover maker for a community game whose own share image does not carry the game's title:
// crops a region of a source image to 4:3 and writes the title on it, then saves the 800x600 cover
// and the 400px "-s" copy the cards use. Needs sharp (run from the make-cover workflow).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { SRC, SLUG, TITLE = '', CROP = '' } = process.env;
if (!SRC || !/^[a-z0-9-]+$/.test(SLUG || '')) { console.error('SRC and SLUG are required'); process.exit(1); }
const r = await fetch(SRC, { headers: { 'user-agent': 'ilovewebgames-thumbs/1.0' } });
if (!r.ok) { console.error('HTTP ' + r.status); process.exit(1); }
let img = sharp(Buffer.from(await r.arrayBuffer()));
if (CROP) { const [left, top, width, height] = CROP.split(',').map(Number); img = img.extract({ left, top, width, height }); }
// 800x600 cover: the picture is fitted whole into the top 500px (never cropped, never cut) over a
// blurred copy of itself, and the title sits in a solid band underneath - so it can never land on
// top of a title the developer already baked into their own image.
const art = await img.resize(800, 500, { fit: 'inside' }).toBuffer();
const am = await sharp(art).metadata();
const bg = await img.resize(800, 500, { fit: 'cover' }).blur(16).modulate({ brightness: 0.5 }).toBuffer();
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const size = Math.min(62, Math.floor(690 / (Math.max(6, TITLE.length) * 0.56)));
const band = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect y="500" width="800" height="100" fill="#140a24"/><text x="400" y="${500 + 50 + size * 0.36}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="800" font-size="${size}" fill="#ffffff">${esc(TITLE)}</text></svg>`;
const layers = [{ input: bg, top: 0, left: 0 }, { input: art, top: Math.round((500 - am.height) / 2), left: Math.round((800 - am.width) / 2) }];
if (TITLE) layers.push({ input: Buffer.from(band), top: 0, left: 0 });
const out = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#140a24' } })
  .composite(layers).jpeg({ quality: 86 }).toBuffer();
const dir = path.join(ROOT, 'static/assets/community');
fs.writeFileSync(path.join(dir, SLUG + '.jpg'), out);
fs.writeFileSync(path.join(dir, SLUG + '-s.jpg'), await sharp(out).resize(400, 300).jpeg({ quality: 80 }).toBuffer());
console.log('wrote', SLUG, out.length);
