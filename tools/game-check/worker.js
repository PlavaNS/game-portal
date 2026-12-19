// I Love Web Games: "Is your HTML5 game portal-ready?" checker (Cloudflare Worker).
// GET /check?url=https://... -> JSON with the checks a portal runs before it can embed a game.
// Source of truth lives in the game-portal repo (tools/game-check/worker.js); paste it into the
// Cloudflare dashboard worker "ilwg-game-check" when it changes.

const ALLOW_ORIGINS = ['https://ilovewebgames.com', 'http://localhost:8765'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36 ILWG-GameCheck/1.0';

function cors(origin) {
  const o = ALLOW_ORIGINS.includes(origin) ? origin : ALLOW_ORIGINS[0];
  return { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Vary': 'Origin' };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(origin) } });
}

function framing(h) {
  const xfo = (h.get('x-frame-options') || '').trim().toLowerCase();
  const csp = h.get('content-security-policy') || '';
  const fa = csp.split(';').map(s => s.trim()).find(s => /^frame-ancestors\b/i.test(s)) || '';
  if (fa) {
    const src = fa.split(/\s+/).slice(1);
    const open = src.some(s => s === '*' || s === 'https:');
    return { ok: open, detail: open ? `Content-Security-Policy allows any site to embed it (${fa}).` : `Content-Security-Policy only lets these sites embed it: ${fa}. Portals will show "refused to connect". Add the portals you want, or remove the rule.` };
  }
  if (xfo === 'deny' || xfo === 'sameorigin') return { ok: false, detail: `X-Frame-Options: ${xfo.toUpperCase()} blocks every other site from embedding the game. Remove it (or replace it with a frame-ancestors rule that lists the portals).` };
  return { ok: true, detail: 'No X-Frame-Options or frame-ancestors rule: portals can embed it.' };
}

async function check(target) {
  const t0 = Date.now();
  const res = await fetch(target, { redirect: 'follow', headers: { 'User-Agent': UA, 'Accept': 'text/html,*/*' }, cf: { cacheTtl: 0 } });
  const ms = Date.now() - t0;
  const finalUrl = res.url || target;
  const buf = await res.arrayBuffer();
  const kb = Math.round(buf.byteLength / 1024);
  const html = new TextDecoder('utf-8', { fatal: false }).decode(buf.slice(0, 400000));
  const lower = html.toLowerCase();
  const fr = framing(res.headers);
  const checks = [];
  const add = (id, label, ok, detail, weight = 1, warn = false) => checks.push({ id, label, status: ok ? 'pass' : (warn ? 'warn' : 'fail'), detail, weight });

  add('reachable', 'The link opens', res.ok, res.ok ? `HTTP ${res.status}.` : `The server answered HTTP ${res.status}. A portal can't embed a page that doesn't load.`, 3);
  add('https', 'Served over HTTPS', finalUrl.startsWith('https://'), finalUrl.startsWith('https://') ? 'Yes.' : 'The game ends up on http://. Every portal is on HTTPS, so browsers block it as mixed content.', 3);
  add('framing', 'Can be embedded in an iframe', fr.ok, fr.detail, 4);
  const httpRes = (html.match(/\s(?:src|href)=["']http:\/\/[^"']+/gi) || []).filter(s => !/http:\/\/(www\.)?w3\.org/i.test(s));
  add('mixed', 'No http:// files inside the page', httpRes.length === 0, httpRes.length ? `${httpRes.length} file(s) load over http://, for example ${httpRes[0].trim().slice(0, 90)}. Browsers block these inside an HTTPS portal.` : 'None found in the first page.', 2);
  const vp = /<meta[^>]+name=["']viewport["']/i.test(html);
  add('viewport', 'Set up for phones (viewport tag)', vp, vp ? 'Has a viewport meta tag.' : 'No viewport meta tag, so phones show a zoomed-out desktop page. Add <meta name="viewport" content="width=device-width, initial-scale=1">.', 2, true);
  add('speed', 'First response time', ms < 1500, `${ms} ms to load the first page${ms >= 1500 ? '. Over 1.5 s; players leave before slow games start. Use a CDN or smaller first file.' : '.'}`, 1, ms < 4000);
  add('size', 'First page weight', kb < 2048, `${kb} KB for the first page${kb >= 2048 ? '. Keep the first file small and load the rest after the menu shows.' : '.'}`, 1, true);
  const title = (html.match(/<title[^>]*>([^<]{0,120})/i) || [])[1]?.trim() || '';
  add('title', 'Has a page title', !!title, title ? `"${title}"` : 'No <title>. Portals and Google show the title; add one with the game name.', 1, true);
  const loginWall = /(sign\s?up|log\s?in|create an account)/i.test(lower.slice(0, 20000)) && /(password|e-?mail)/i.test(lower.slice(0, 20000));
  add('login', 'Plays without an account', !loginWall, loginWall ? 'The first page asks for a login or an e-mail. Most portals reject games that need an account before playing.' : 'No sign-up form on the first page.', 2, true);
  const extNav = (html.match(/target=["']_blank["']/gi) || []).length;
  add('links', 'Few links that leave the game', extNav <= 3, extNav <= 3 ? `${extNav} link(s) open a new tab.` : `${extNav} links open new tabs. Portals often refuse games full of outgoing links (stores, socials, other sites).`, 1, true);
  const sdk = /(playgama|gamedistribution|gamemonetize|gamepix|crazygames|poki|yandex.*sdk)/i.exec(lower);
  add('sdk', 'Portal SDK', true, sdk ? `Found a ${sdk[1]} script. Some portals require their own SDK and remove others.` : 'No portal SDK found. Fine for most portals; some (Poki, CrazyGames) ask for theirs.', 0);

  const total = checks.reduce((s, c) => s + c.weight, 0);
  const got = checks.reduce((s, c) => s + (c.status === 'pass' ? c.weight : c.status === 'warn' ? c.weight / 2 : 0), 0);
  // A game portals cannot embed is not "almost ready", whatever else passes.
  const blocker = checks.some(c => ['reachable', 'https', 'framing'].includes(c.id) && c.status === 'fail');
  const score = Math.round((got / total) * 100);
  return { url: target, finalUrl, score: blocker ? Math.min(score, 40) : score, ms, kb, title, checks, checkedAt: new Date().toISOString() };
}

export default {
  async fetch(req) {
    const origin = req.headers.get('Origin') || '';
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(origin) });
    const u = new URL(req.url);
    if (u.pathname !== '/check') return json({ error: 'Use /check?url=https://your-game' }, 404, origin);
    const target = (u.searchParams.get('url') || '').trim();
    let parsed;
    try { parsed = new URL(target); } catch { return json({ error: 'That is not a valid link. Paste the full address, starting with https://' }, 400, origin); }
    if (!/^https?:$/.test(parsed.protocol)) return json({ error: 'Only http and https links can be checked.' }, 400, origin);
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(parsed.hostname) || parsed.hostname.endsWith('.local')) return json({ error: 'That address is private and cannot be checked from the internet.' }, 400, origin);
    try {
      return json(await check(parsed.toString()), 200, origin);
    } catch (e) {
      return json({ error: `We could not open that link (${String(e.message || e).slice(0, 120)}). Check that it works in a browser.` }, 502, origin);
    }
  },
};
