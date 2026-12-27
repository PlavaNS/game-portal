// Weekly self-check of the built site (run after build.mjs): finds what a visitor or another AI would notice first.
// Prints problems grouped by type; exits 1 when there are any. It does not change anything.
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'dist');
if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('dist/ is missing: run node scripts/build.mjs first');
const problems = new Map();
const add = (type, page, detail) => {
  const k = `${type}: ${detail}`;
  if (!problems.has(k)) problems.set(k, []);
  problems.get(k).push(page);
};

const pages = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === 'index.html') pages.push(p);
  }
})(DIST);

const urlOf = f => '/' + path.relative(DIST, path.dirname(f)).split(path.sep).join('/') + (path.dirname(f) === DIST ? '' : '/');
const moved = new Set(), live = [];
for (const f of pages) {
  const head = fs.readFileSync(f, 'utf8');
  if (urlOf(f).startsWith('/embed/')) continue; // bare game frames, not pages people read
  if (/http-equiv="refresh"/.test(head)) moved.add(urlOf(f)); else live.push([urlOf(f), head]);
}
const all = new Set(pages.map(urlOf));
const titles = new Map();
for (const [url, h] of live) {
  const title = (h.match(/<title>([^<]*)/) || [])[1];
  if (!title) add('no title', url, '-');
  const noindex = /name="robots" content="noindex/.test(h); // bare game files and legal pages, not search results
  if (!noindex && !/<meta name="description" content="[^"]{20,}/.test(h)) add('no description', url, '-');
  if (!noindex && title) titles.set(title, [...(titles.get(title) || []), url]);
  if (!noindex && (h.match(/<h1[\s>]/g) || []).length !== 1) add('h1 count is not 1', url, '-');
  for (const m of h.matchAll(/<img(?![^>]*\salt=)[^>]*>/g)) add('img without alt', url, m[0].slice(0, 80));
  for (const m of h.matchAll(/<a [^>]*href="(?:https:\/\/ilovewebgames\.com)?(\/[^"#?]*)/g)) {
    const to = m[1];
    if (moved.has(to)) add('link to a hidden or moved page', url, to);
    else if (to.endsWith('/') ? !all.has(to) : !fs.existsSync(path.join(DIST, to))) add('broken link', url, to);
  }
  for (const m of h.matchAll(/\s(?:src|poster|data-poster)="(?:https:\/\/ilovewebgames\.com)?(\/assets\/[^"?]+)/g))
    if (!fs.existsSync(path.join(DIST, m[1]))) add('missing file', url, m[1]);
  if (/\bundefined\b|\{\{[A-Z]+\}\}|\bNaN\b/.test(h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' '))) add('undefined or unfilled text', url, '-');
}
// the number of indie games we state must be the number we list (27.12.2026: 281 stated, 247 listed)
const listed = ((live.find(([u]) => u === '/indie-games/') || [])[1]?.match(/<article class="il-/g) || []).length;
if (!listed) add('indie games list is empty or its markup changed', '/indie-games/', '-');
for (const [url, h] of live) {
  const text = h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  if (/^\/($|submit-game|developers|featured|indie-games|about|faq)/.test(url))
    for (const m of text.matchAll(/\b([\d,]+) indie games\b/gi)) if (Number(m[1].replace(/,/g, '')) !== listed) add('indie game count differs from the list', url, `${m[0]} stated, ${listed} listed`);
  // English labels left on translated pages
  if (/^\/(es|pt|de|fr|zh)\//.test(url)) for (const en of ['Our game', 'Random game', 'or browse the most played games']) if (text.includes(` ${en} `)) add('English label on a translated page', url, en);
}
// a developer who uploads a new itch.io build gets a new embed number, the old one turns 404 and the game drops off the site
// (27.12.2026: 3 games): take the new number from the html/<number> on the game's itch page
const ROOT = path.join(DIST, '..');
const embeds = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/embed-status.json'), 'utf8'));
for (const g of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/community-games.json'), 'utf8')))
  if (!g.hidden && !g.external && /itch\.io/.test(g.embed) && /HTTP 40[4]|HTTP 410/.test(embeds[g.slug]?.reason || '')) add('itch game off the site, embed number changed', g.slug, g.embed);
for (const [t, u] of titles) if (u.length > 1) add('same title on several pages', u[0], `${t} (${u.length})`);

console.log(`Audit: ${live.length} live pages, ${moved.size} moved, ${problems.size} problems`);
const byType = {};
for (const [k, p] of problems) (byType[k.split(':')[0]] ||= []).push(`${k} | ${p.length} pages, e.g. ${p[0]}`);
for (const [t, l] of Object.entries(byType)) { console.log(`\n${t}: ${l.length}`); l.slice(0, 15).forEach(x => console.log('  ' + x)); }
process.exitCode = problems.size ? 1 : 0;
