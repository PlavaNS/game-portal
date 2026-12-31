#!/usr/bin/env node
// Top 100 indie games. Marko 31.12.2026: no ratings (ours or the players'), one score worked out the same
// way for every game from how often it is really played here; arrows show the movement. Score 0-100 =
// square root of (starts in 28 days + 2 x starts in 7 days), the most played game being 100.
// A game that was in the paid Sponsored row is left out.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteCounts } from './site-counts.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const OUT = 'data/top100.json';

// counts: { slug: [starts in 28 days, starts in 7 days] }
export function rank(day, counts, previous) {
  const from = new Date(Date.parse(day) - 28 * 864e5).toISOString().slice(0, 10);
  const paid = new Set(read('data/featured.json').active.filter(x => x.from < day && x.until >= from).map(x => x.slug));
  // only games that are on the site: the same ones build.mjs drops (hidden, gone, refusing the frame) stay off the list
  const embed = read('data/embed-status.json');
  const gone = x => x?.status === 'blocked' || (x?.status === 'error' && !/429/.test(x.reason) && (/HTTP 40[4]|HTTP 410/.test(x.reason) || x.since < x.checked));
  const rows = read('data/community-games.json')
    .filter(g => !g.hidden && !g.external && !gone(embed[g.slug]) && !paid.has(g.slug))
    .map(g => {
      const [p28 = 0, p7 = 0] = counts[g.slug] || [];
      return { slug: g.slug, points: p28 + 2 * p7 };
    })
    .filter(x => x.points > 0);
  const max = Math.max(...rows.map(x => x.points));
  const before = new Map((previous || []).map((x, i) => [x.slug, i + 1]));
  return rows.sort((a, b) => b.points - a.points || a.slug.localeCompare(b.slug)).slice(0, 100)
    .map(x => ({ slug: x.slug, prev: before.get(x.slug) || null, score: Math.round(100 * Math.sqrt(x.points / max)) }));
}

async function counts() {
  const out = {};
  for (const [days, i] of [[28, 0], [7, 1]]) for (const x of await siteCounts(days)) if (x.kind === 'play') (out[x.slug] ||= [0, 0])[i] = Number(x.n);
  if (!Object.values(out).some(v => v[0])) throw new Error('no plays returned');
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const day = new Date().toISOString().slice(0, 10);
  const last = read(OUT);
  if (last.day === day) console.log(`top 100: ${day} already ranked`);
  else {
    const rows = rank(day, await counts(), last.rows);
    fs.writeFileSync(path.join(ROOT, OUT), JSON.stringify({ day, rows }, null, 1) + '\n');
    console.log(`top 100: ranked ${rows.length} games for ${day}`);
  }
}
