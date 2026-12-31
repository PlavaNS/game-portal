#!/usr/bin/env node
// Top 100 indie games (Marko 31.12.2026: our opinion and the players', arrows show the movement).
// Score = half our rating (studioRating, given after playing: gameplay, controls, visuals) and half the players
// (starts on our site, the last 7 days counted extra, plus thumbs). Ranked once a week, on Monday; the file keeps
// each game's previous position. A game we have not scored, or that was in the paid Sponsored row, is left out.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteCounts } from './site-counts.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const OUT = 'data/top100.json';

// counts: { slug: [starts in 28 days, starts in 7 days, thumbs up, thumbs down] }
export function rank(week, counts, previous) {
  const from = new Date(Date.parse(week) - 28 * 864e5).toISOString().slice(0, 10);
  const paid = new Set(read('data/featured.json').active.filter(x => x.from < week && x.until >= from).map(x => x.slug));
  // only games that are on the site: the same ones build.mjs drops (hidden, gone, refusing the frame) stay off the list
  const embed = read('data/embed-status.json');
  const gone = x => x?.status === 'blocked' || (x?.status === 'error' && !/429/.test(x.reason) && (/HTTP 40[4]|HTTP 410/.test(x.reason) || x.since < x.checked));
  const rows = read('data/community-games.json')
    .filter(g => g.studioRating && !g.hidden && !g.external && !gone(embed[g.slug]) && !paid.has(g.slug))
    .map(g => {
      const [p28 = 0, p7 = 0, up = 0, down = 0] = counts[g.slug] || [];
      const r = g.studioRating;
      return { slug: g.slug, our: (r.gameplay + r.controls + r.visuals) / 3, points: Math.max(0, p28 + 2 * p7 + 5 * (up - down)) };
    })
    .filter(x => x.points > 0);
  const max = Math.max(...rows.map(x => x.points));
  const round = n => Math.round(n * 10) / 10;
  for (const x of rows) { x.players = 10 * Math.sqrt(x.points / max); x.score = (x.our + x.players) / 2; }
  const before = new Map((previous || []).map((x, i) => [x.slug, i + 1]));
  return rows.sort((a, b) => b.score - a.score || b.points - a.points || a.slug.localeCompare(b.slug)).slice(0, 100)
    .map(x => ({ slug: x.slug, prev: before.get(x.slug) || null, our: round(x.our), players: round(x.players) }));
}

const monday = d => { const x = new Date(d); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.toISOString().slice(0, 10); };

async function counts() {
  const K = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
  const rpc = async (name, body) => {
    const r = await fetch(`https://pxjlcbjwdalctlyeljql.supabase.co/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    return r.json();
  };
  const out = {};
  const row = s => out[s] ||= [0, 0, 0, 0];
  for (const [days, i] of [[28, 0], [7, 1]]) for (const x of await siteCounts(days)) if (x.kind === 'play') row(x.slug)[i] = Number(x.n);
  for (const x of await rpc('game_votes', {})) { row(x.slug)[2] = Number(x.up); row(x.slug)[3] = Number(x.down); }
  if (!Object.values(out).some(v => v[0])) throw new Error('no plays returned');
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const week = monday(new Date().toISOString().slice(0, 10));
  const last = read(OUT);
  if (last.week === week) console.log(`top 100: week ${week} already ranked`);
  else {
    const rows = rank(week, await counts(), last.rows);
    fs.writeFileSync(path.join(ROOT, OUT), JSON.stringify({ week, rows }, null, 1) + '\n');
    console.log(`top 100: ranked ${rows.length} games for week ${week}`);
  }
}
