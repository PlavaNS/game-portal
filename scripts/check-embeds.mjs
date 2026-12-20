// Checks every indie game's embed URL before each build (runs in CI, which can reach the developers' sites).
// A site that forbids being framed (X-Frame-Options or CSP frame-ancestors) shows "refused to connect" inside
// our player, so build.mjs leaves those games off the site until the site allows framing (it reads
// data/embed-status.json). The request carries our Referer and Sec-Fetch-Dest: iframe like a real framed load, so sites that allow-list us by referer (e.g. sachess.com/embed) pass. Sites that do not answer are only reported: one failed request is not proof.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'data/embed-status.json');
const HOST = 'ilovewebgames.com';
const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/community-games.json'), 'utf8'));
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const today = new Date().toISOString().slice(0, 10);

// Browsers ignore X-Frame-Options when the page also sends CSP frame-ancestors, so that one decides first.
function framingBlock(h) {
  const csp = h.get('content-security-policy') || '';
  const fa = csp.split(';').map(s => s.trim()).find(s => /^frame-ancestors\b/i.test(s));
  if (fa) {
    const src = fa.split(/\s+/).slice(1);
    const ok = src.some(s => s === '*' || s === 'https:' || s.replace(/^https?:\/\//, '').replace(/^\*\./, '').split('/')[0] === HOST);
    return ok ? null : `CSP ${fa}`;
  }
  const xfo = (h.get('x-frame-options') || '').trim().toLowerCase();
  if (xfo === 'deny' || xfo === 'sameorigin') return `X-Frame-Options: ${xfo}`;
  return null;
}

async function check(url) {
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', accept: 'text/html,*/*', referer: 'https://ilovewebgames.com/', 'sec-fetch-dest': 'iframe' } });
    const block = framingBlock(r.headers);
    if (block) return { status: 'blocked', reason: block };
    if (r.status >= 400) return { status: 'error', reason: `HTTP ${r.status}` };
    return { status: 'ok' };
  } catch (e) {
    return { status: 'error', reason: e.name === 'TimeoutError' ? 'timeout' : String(e.cause?.code || e.message).slice(0, 80) };
  }
}

const list = games.filter(g => g.embed && !g.external);
const out = {};
for (let i = 0; i < list.length; i += 8) {
  await Promise.all(list.slice(i, i + 8).map(async g => {
    const res = await check(g.embed);
    out[g.slug] = { ...res, checked: today, since: prev[g.slug]?.status === res.status ? prev[g.slug].since : today };
  }));
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
const bad = Object.entries(out).filter(([, v]) => v.status !== 'ok');
console.log(`embeds checked: ${list.length}, ok: ${list.length - bad.length}`);
for (const [slug, v] of bad) console.log(`  ${v.status.toUpperCase()} ${slug}: ${v.reason}`);
