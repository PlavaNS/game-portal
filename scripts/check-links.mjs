// Internal link check on the built site: every <a href> that points inside the site must lead to a file that exists,
// and must not lead to one of the "this page moved" stubs. Writes dist/assets/linkcheck.json (read by the weekly self-check)
// and prints GitHub warnings. It never fails the build: a broken link must not stop the daily game refresh.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const ORIGIN = String(process.env.SITE_URL || cfg.url || '').replace(/\/$/, '');
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.html')) files.push(p); } })(DIST);
const seen = new Map();
const exists = p => { if (seen.has(p)) return seen.get(p); let r = false; try { const s = fs.statSync(path.join(DIST, p)); r = s.isDirectory() ? fs.existsSync(path.join(DIST, p, 'index.html')) : true; } catch {} seen.set(p, r); return r; };
const stub = new Set();
for (const f of files) { if (fs.statSync(f).size < 1500 && /http-equiv="refresh"/.test(fs.readFileSync(f, 'utf8'))) stub.add('/' + path.relative(DIST, f).split(path.sep).join('/').replace(/index\.html$/, '')); }
const broken = {}, toStub = {};
let links = 0, pages = 0;
for (const f of files) {
  const from = '/' + path.relative(DIST, f).split(path.sep).join('/').replace(/index\.html$/, '');
  if (stub.has(from)) continue;
  pages++;
  const h = fs.readFileSync(f, 'utf8');
  for (const m of h.matchAll(/<a\s[^>]*?href="([^"#?]+)[^"]*"/g)) {
    let t = m[1];
    if (ORIGIN && t.startsWith(ORIGIN)) t = t.slice(ORIGIN.length) || '/';
    if (!t.startsWith('/') || t.startsWith('//')) continue;
    links++;
    let p; try { p = decodeURI(t); } catch { p = t; }
    if (!exists(p)) (broken[p] ||= []).push(from);
    else if (stub.has(p.endsWith('/') ? p : p + '/')) (toStub[p] ||= []).push(from);
  }
}
const top = o => Object.entries(o).sort((a, b) => b[1].length - a[1].length).slice(0, 50).map(([target, from]) => ({ target, links: from.length, from: from.slice(0, 3) }));
const sum = o => Object.values(o).reduce((s, x) => s + x.length, 0);
const out = { checked: new Date().toISOString(), pages, moved_stubs: stub.size, internal_links: links,
  broken_targets: Object.keys(broken).length, broken_links: sum(broken), links_to_moved_targets: Object.keys(toStub).length, links_to_moved: sum(toStub),
  broken: top(broken), to_moved: top(toStub) };
fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'assets/linkcheck.json'), JSON.stringify(out, null, 1));
console.log(`link check: ${pages} pages, ${links} internal links, ${out.broken_links} broken (${out.broken_targets} targets), ${out.links_to_moved} to moved pages (${out.links_to_moved_targets} targets)`);
for (const b of out.broken.slice(0, 20)) console.log(`::warning::broken internal link ${b.target} (${b.links}x) from ${b.from.join(' ')}`);
for (const b of out.to_moved.slice(0, 10)) console.log(`::warning::internal link to a moved page ${b.target} (${b.links}x) from ${b.from.join(' ')}`);
