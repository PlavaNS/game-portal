// Copies a developer's screenshots into the site and lists them as "screens" of that game in data/community-games.json.
// Runs in CI (workflow import-screens.yml), which can reach Supabase and the developers' sites.
// Inputs: SLUG; URLS (space-separated): either authenticated object URLs from game_submissions.screenshots (up to 3),
// or the developer's own official screenshots on the host of that game's studioUrl (up to 6);
// ALTS (optional, separated by |): alt text for each screenshot, in the same order.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const KEY = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
const slug = (process.env.SLUG || '').trim();
const urls = (process.env.URLS || '').split(/\s+/).filter(Boolean);
const alts = (process.env.ALTS || '').split('|').map(a => a.trim()).filter(Boolean);
const SHOTS = 'https://pxjlcbjwdalctlyeljql.supabase.co/storage/v1/object/submission-shots/';
if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('SLUG missing or invalid');

const FILE = path.join(ROOT, 'data/community-games.json');
let text = fs.readFileSync(FILE, 'utf8');
const games = JSON.parse(text);
const game = games.find(g => g.slug === slug);
if (!game) throw new Error('No community game with slug ' + slug);
const poster = (process.env.POSTER || '').trim();
if (poster) {
  // the vertical card art from the submit form: submission-shots/<submission id>/poster.<ext>
  if (!poster.startsWith(SHOTS)) throw new Error('POSTER must be a submission-shots URL');
  const r = await fetch(poster, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
  if (!r.ok) throw new Error(`Download failed (${r.status}): ${poster}`);
  const pdir = path.join(ROOT, 'static/assets/community/poster');
  fs.mkdirSync(pdir, { recursive: true });
  await sharp(Buffer.from(await r.arrayBuffer())).rotate().resize(600, 900, { fit: 'cover' }).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(pdir, slug + '.jpg'));
  console.log('poster for', slug);
  if (!urls.length) process.exit(0);
}
const devHost = game.studioUrl ? new URL(game.studioUrl).host : null;
const fromBucket = urls.every(u => u.startsWith(SHOTS));
const fromDev = !!devHost && urls.every(u => { const x = new URL(u); return x.protocol === 'https:' && x.host === devHost; });
if (!fromBucket && !fromDev) throw new Error(`URLS must all be submission-shots URLs or all be on ${devHost || 'the studio site'}`);
if (!urls.length || urls.length > (fromBucket ? 3 : 6)) throw new Error(`URLS must hold 1 to ${fromBucket ? 3 : 6} screenshot URLs`);
if (alts.length && alts.length !== urls.length) throw new Error('ALTS must give one alt text per URL');

const dir = path.join(ROOT, 'static/assets/community/screens');
fs.mkdirSync(dir, { recursive: true });
const out = [];
for (let i = 0; i < urls.length; i++) {
  const r = await fetch(urls[i], fromBucket ? { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } } : {});
  if (!r.ok) throw new Error(`Download failed (${r.status}): ${urls[i]}`);
  const buf = Buffer.from(await r.arrayBuffer());
  const name = `${slug}-${i + 1}.jpg`;
  await sharp(buf).rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(dir, name));
  const src = `https://ilovewebgames.com/assets/community/screens/${name}`;
  out.push(alts.length ? { src, alt: alts[i] } : src);
}

// insert or replace one "screens" line in that game's object without re-serialising the whole file
const start = text.indexOf(`"slug": "${slug}",`);
const end = text.indexOf('\n  }', start);
let block = text.slice(start, end);
const line = `"screens": ${JSON.stringify(out)},`;
block = /"screens": \[[^\]]*\],/.test(block) ? block.replace(/"screens": \[[^\]]*\],/, line) : block.replace(`"slug": "${slug}",`, `"slug": "${slug}",\n    ${line}`);
text = text.slice(0, start) + block + text.slice(end);
JSON.parse(text);
fs.writeFileSync(FILE, text);
console.log(`screens for ${slug}:`, out);
