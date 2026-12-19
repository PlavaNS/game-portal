// Copies a developer's submitted screenshots (private Supabase bucket "submission-shots") into the site
// and lists them as "screens" of that game in data/community-games.json. Runs in CI (workflow import-screens.yml),
// which can reach Supabase. Inputs: SLUG, URLS (space-separated authenticated object URLs from game_submissions.screenshots).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const KEY = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
const slug = (process.env.SLUG || '').trim();
const urls = (process.env.URLS || '').split(/\s+/).filter(Boolean);
if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('SLUG missing or invalid');
if (!urls.length || urls.length > 3) throw new Error('URLS must hold 1 to 3 screenshot URLs');
for (const u of urls) if (!u.startsWith('https://pxjlcbjwdalctlyeljql.supabase.co/storage/v1/object/submission-shots/')) throw new Error('Not a submission-shots URL: ' + u);

const FILE = path.join(ROOT, 'data/community-games.json');
let text = fs.readFileSync(FILE, 'utf8');
const games = JSON.parse(text);
const game = games.find(g => g.slug === slug);
if (!game) throw new Error('No community game with slug ' + slug);

const dir = path.join(ROOT, 'static/assets/community/screens');
fs.mkdirSync(dir, { recursive: true });
const out = [];
for (let i = 0; i < urls.length; i++) {
  const r = await fetch(urls[i], { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
  if (!r.ok) throw new Error(`Download failed (${r.status}): ${urls[i]}`);
  const buf = Buffer.from(await r.arrayBuffer());
  const name = `${slug}-${i + 1}.jpg`;
  await sharp(buf).rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(dir, name));
  out.push(`https://ilovewebgames.com/assets/community/screens/${name}`);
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
