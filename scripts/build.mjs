// Static site generator for the game portal. No dependencies.
// node scripts/build.mjs  ->  dist/
import fs from 'node:fs';
import path from 'node:path';
import { emitArticles } from './emit-articles.mjs';
import { coverCheckBody } from './cover-check-page.mjs';
import { siteCounts } from './site-counts.mjs';

const ROOT = path.resolve('.');
const DIST = path.join(ROOT, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
if (process.env.SITE_URL) cfg.url = process.env.SITE_URL;
if (process.env.SITE_BASE !== undefined) cfg.base = process.env.SITE_BASE;
cfg.url = cfg.url.replace(/\/$/, '');
const B = cfg.base.replace(/\/$/, '');           // path prefix for links
const ABS = cfg.url + B;                          // absolute site root
const YEAR = new Date().getFullYear();
const BUILD_ID = Date.now().toString(36);

// ---------------------------------------------------------------- helpers
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', eacute: 'é', egrave: 'è', ecirc: 'ê', aacute: 'á', agrave: 'à', acirc: 'â', auml: 'ä', ouml: 'ö', uuml: 'ü', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', ccedil: 'ç', szlig: 'ß', trade: '™', copy: '©', reg: '®', deg: '°', times: '×', laquo: '«', raquo: '»' };
const decode = s => String(s ?? '')
  .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENT[e.toLowerCase()] ?? m;
  });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = s => decode(decode(s))
  .replace(/<[^>]*>/g, ' ')
  .replace(/\*\*|__/g, '')
  .replace(/\b(web\s*dev|website|visit|play more( games)? (at|on))\s*:?\s*https?:\/\/\S+/gi, ' ')
  .replace(/https?:\/\/\S+|www\.\S+/gi, ' ')
  .replace(/\s+/g, ' ').trim();
const STUDIO_SLUGS = new Map();
const slugify = s => decode(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'game';
const titleCase = s => s.replace(/\s+/g, ' ').trim();
// hero text: only whole sentences, as many as fit; a first sentence longer than that is cut by trunc
const lead = (s, n) => s.split(/(?<=[.!?])\s+|(?<=[\u3002\uff01\uff1f])/).reduce((t, x) => (t.done || (t.text + x).length > n ? { ...t, done: true } : { text: `${t.text}${x} ` }), { text: '' }).text.trim() || trunc(s, n);
const trunc = (s, n) => {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (end >= n * 0.5) return cut.slice(0, end + 1);
  const words = cut.replace(/\s+\S*$/, '').replace(/[\s,;:-]+$/, '').replace(/(\s+(and|or|the|a|an|to|of|with|in|on|for|that|which|where|while|as|by|at|from|your|you|is|are))+$/i, '');
  return words + '…';
};
// ---------------------------------------------------------------- languages
// The site is built once per language. English keeps the paths it always had; every other
// language lives under /<code>/ and reuses the same data with translated text layered on top.
// (readJSON below is a hoisted function declaration, so it can be used here.)
const LANGS = readJSON(path.join(ROOT, 'data/i18n/langs.json'), []);
const UI = {}, CATTR = {}, GAMETR = {};
for (const l of LANGS) {
  UI[l.code] = readJSON(path.join(ROOT, `data/i18n/ui/${l.code}.json`), {});
  CATTR[l.code] = readJSON(path.join(ROOT, `data/i18n/cats/${l.code}.json`), {});
  GAMETR[l.code] = readJSON(path.join(ROOT, `data/i18n/games/${l.code}.json`), {});
}
let LANG = 'en';
const uiLangs = () => LANGS.filter(l => Object.keys(UI[l.code] || {}).length >= 20).map(l => l.code);
const PFX = () => (LANG === 'en' ? '' : '/' + LANG);
// every phrase that reaches tr() is recorded, so scripts/translate.mjs always knows what to translate
const PHRASES = new Set();
const tr = s => { const k = String(s ?? ''); PHRASES.add(k); return LANG === 'en' ? k : (UI[LANG][k] || k); };
// a game's text in the current language; an untranslated game simply keeps its English text
const tgame = g => (LANG === 'en' ? null : (GAMETR[LANG] || {})[g.slug] || null);
const gDesc = g => { const t = tgame(g); return (t && t.description) || (REWRITES[g.slug] && REWRITES[g.slug].join(' ')) || g.description; };
// Our own notes from actually playing a game (slug -> text). Written by hand after playing, never invented.
const PLAY_NOTES = readJSON(path.join(ROOT, 'data/play-notes.json'), {});
const gInstr = g => { const t = tgame(g); return (t && t.instructions) || g.instructions; };
const langsFor = g => LANGS.filter(l => (GAMETR[l.code] || {})[g.slug]);
const catTr = key => (LANG === 'en' ? null : (CATTR[LANG] || {})[key] || null);
const CAT_GUIDES = readJSON(path.join(ROOT, 'data/cat-guides.json'), {});
const catIntro = slug => { const v = (catTr(slug) || {}).intro; return (Array.isArray(v) ? v.join(' ') : v) || CAT_INTRO[slug] || ''; };

const u = p => B + PFX() + p;                      // internal link (language aware)
const ur = p => B + p;                             // shared file at the site root (assets, icons)
// What we check before publishing a submitted game. Shown on /developers/ and in the yearly report (one source).
const SUBMIT_CHECKS = [
  ['The link opens the game itself.', 'Not a store page, a portal page or a landing page with menus around it. Usually that is the index.html of the build; on itch.io it is the embed link of the HTML build.'],
  ['It plays inside a frame.', 'No X-Frame-Options DENY or SAMEORIGIN and no frame-ancestors \'self\' on your server, or the game shows a blank box on every other site.'],
  ['Everything loads over HTTPS.', 'The game and every file it loads: scripts, images, audio, fonts and API calls.'],
  ['Nothing stands between the player and the game.', 'No account, payment, invite code or age gate before the first round.'],
  ['It can be played in English.', 'Other languages are welcome as an option.'],
  ['Phones get touch controls.', 'If you tick that it works on mobile, it has to be playable by touch, not only with a keyboard.'],
  ['It is finished and has something to come back to.', 'Not a demo of a few levels, a one-minute toy or one more daily guess game.'],
  ['It is family-friendly and yours.', 'No gambling, crypto or adult content, and no characters, teams or logos you do not have the rights to.'],
];
const submitChecksHtml = () => `<ol class="dev-steps">${SUBMIT_CHECKS.map(([t, d]) => `<li><strong>${esc(t)}</strong> ${esc(d)}</li>`).join('')}</ol>
<p>Not sure about the first three? Paste your link into our <a href="${ur('/game-check/')}">free game check</a>. We check every game we get, usually within two days, and a game we turned down can be fixed and sent again.</p>`;
const gHref = g => (LANG === 'en' || (GAMETR[LANG] || {})[g.slug]) ? u(`/games/${g.slug}/`) : ur(`/games/${g.slug}/`);
const cHref = slug => (LANG === 'en' || (CATTR[LANG] || {})[slug]) ? u(`/c/${slug}/`) : ur(`/c/${slug}/`);
// 23.12.2026: thirteen collections repeated a category (/puzzle-games/ and /c/puzzle/ both answered "puzzle games"), so they competed with each other.
// "into" in data/topics.json names the category that stays: every link goes there and the old address redirects.
const TOPIC_INTO = Object.fromEntries(readJSON(path.join(ROOT, 'data/topics.json'), []).filter(t => t.into).map(t => [t.slug, t.into]));
const tHref = slug => TOPIC_INTO[slug] ? cHref(TOPIC_INTO[slug]) : (LANG === 'en' || (CATTR[LANG] || {})['topic:' + slug]) ? u(`/${slug}/`) : ur(`/${slug}/`);
const abs = p => ABS + PFX() + p;
const absIn = (lang, p) => ABS + (lang === 'en' ? '' : '/' + lang) + p;
// Every plain-text "Door 404" in a page links to the studio's main site (Marko 07.11 + 20.12.2026: "Gde god ima Door 404 na sajtu, linkuj").
// Text inside links, headings, buttons, form fields, scripts and the <head> is left alone.
const D404_URL = 'https://www.escaperoom.co.rs/';
function linkDoor404(html) {
  const bodyAt = html.indexOf('</head>');
  if (bodyAt < 0 || !html.includes('Door 404', bodyAt)) return html;
  const SKIP = /^(a|title|h[1-6]|button|textarea|select|option|label|noscript|svg)$/;
  const stack = [];
  const body = html.slice(bodyAt).replace(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]+>)|([^<]+)/g, (m, tag, text) => {
    if (tag && /^<(script|style)\b/i.test(tag)) return tag;
    if (tag) {
      const t = /^<(\/?)([a-zA-Z0-9]+)/.exec(tag);
      if (t && SKIP.test(t[2].toLowerCase()) && !/\/>$/.test(tag)) { if (t[1]) { const i = stack.lastIndexOf(t[2].toLowerCase()); if (i > -1) stack.splice(i, 1); } else stack.push(t[2].toLowerCase()); }
      return tag;
    }
    return stack.length ? text : text.replace(/Door 404/g, `<a href="${D404_URL}" target="_blank" rel="noopener">Door 404</a>`);
  });
  return html.slice(0, bodyAt) + body;
}
function write(rel, content) {
  const f = path.join(DIST, LANG === 'en' ? rel : path.join(LANG, rel));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, rel.endsWith('.html') ? linkDoor404(heroFans(content, rel)) : content);
}
// every blue hero with room carries fanned covers that pop up on hover (Marko 31.12.2026)
let fanPool;
function heroFans(html, key) {
  if (!html.includes('class="dev-hero')) return html;
  let n = [...key].reduce((a, c) => a + c.charCodeAt(0), 0);
  return html.replace(/<(header|section) class="(dev-hero[^"]*)"([^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, cls, attrs, inner) => {
    if (cls.includes('home-hero')) return m;
    if (inner.includes('hx-fan')) return `<${tag} class="${cls}"${attrs}>${inner}</${tag}>`;
    // paid games take the fan first, taking turns for the big middle place (Marko 1.1.2027)
    const today = new Date().toISOString().slice(0, 10);
    const paid = (FEATURED.active || []).filter(x => !x.gift && x.from <= today && x.until >= today)
      .map(x => ({ x, g: all.find(g => g.slug === x.slug) || saleGames().find(g => g.slug === x.slug) })).filter(p => p.g)
      .sort((a, b) => (b.x.package === 'top') - (a.x.package === 'top')).slice(0, 5);
    if (paid.length) {
      const slots = [2, 1, 3, 0, 4].slice(0, paid.length), order = [];
      paid.forEach((p, i) => { order[slots[i]] = p; });
      const imgs = order.filter(Boolean).map(p => `<img data-sp="${p.x.package === 'top' ? 'top' : 'on'}" data-href="${gHref(p.g)}" src="${esc(small(p.g.cover || p.g.thumb))}" alt="${esc(p.g.title)}" title="${esc(p.g.title)}" loading="lazy" decoding="async">`).join('');
      return `<${tag} class="${cls}"${attrs}>${inner}<div class="hx-fan sq paid">${imgs}<small class="hx-spon">${esc(tr('Sponsored'))}</small></div>${ROTATE}</${tag}>`;
    }
    fanPool ||= fanGames(30).map(g => small(g.cover || g.thumb));
    const fan = [0, 1, 2, 3, 4].map(i => `<img src="${esc(fanPool[(n + i * 7) % fanPool.length])}" alt="" loading="lazy" decoding="async">`).join(''); n += 29;
    return `<${tag} class="${cls}"${attrs}>${inner}<div class="hx-fan sq" aria-hidden="true">${fan}</div></${tag}>`;
  });
}
function readJSON(f, def) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } }

// ---------------------------------------------------------------- content rules
// Games named after or copying famous brands/characters are skipped (trademark risk),
// as are adult-themed games.
const BLOCK = [
  'among us', 'amogus', 'impostor', 'imposter', 'crewmate', 'minecraft', 'mine-craft', 'minescraft', 'minecraf', 'herobrine', 'creeper', 'steve ',
  'skibidi', 'toilet', 'huggy', 'poppy', 'playtime', 'baldi', 'pou ', 'pou online', 'talking tom', 'tom & jerry', 'tom and jerry', 'squid game',
  'homescapes', 'gardenscapes', 'bitlife', 'temple run', 'subway surf', 'mario', 'luigi', 'sonic', 'candy crush', 'teen titans', 'spider man',
  'spiderman', 'spider-man', 'batman', 'superman', 'avengers', 'hulk', 'marvel', 'disney', 'pixar', 'frozen', 'elsa', 'barbie', 'barbee', 'ken doll',
  'pokemon', 'pokémon', 'pikachu', 'roblox', 'fortnite', 'gta', 'grand theft', 'pubg', 'free fire', 'call of duty', 'counter strike', 'cs:go', 'csgo',
  'stumble guys', 'fall guys', 'angry birds', 'cut the rope', 'fireboy', 'watergirl', 'red ball', 'paw patrol', 'peppa', 'hello kitty', 'fnaf',
  'five nights', 'freddy', 'sprunki', 'incredibox', 'shrek', 'naruto', 'dragon ball', 'one piece', 'pac-man', 'pacman', 'tetris', 'zelda', 'kirby',
  'bluey', 'cocomelon', 'spongebob', 'sponge bob', 'simpsons', 'scooby', 'smurf', 'minion', 'harry potter', 'hogwarts', 'star wars', 'jurassic',
  'transformers', 'lego', 'hot wheels', 'nerf', 'ferrari', 'lamborghini', 'bugatti', 'porsche', 'bentley', 'bmw', 'audi', 'mercedes', 'tesla',
  'fifa', 'uefa', 'world cup', 'worldcup', 'nba', 'nfl', 'mlb', 'nhl', 'wwe', 'olympic', 'pou', 'tiktok', 'youtube', 'mrbeast', 'mr beast',
  'messi', 'ronaldo', 'neymar', 'trump', 'biden', 'putin', 'wednesday addams', 'labubu', 'garten of banban', 'banban', 'rainbow friends',
  'doors roblox', 'bloxburg', 'brookhaven', 'blox', 'fruit ninja', 'flappy bird', 'geometry dash', 'slither', 'agar.io', 'paper.io', 'hole.io',
  'happy glass', 'love balls', 'hunter assassin', 'save the doge', 'helix jump', 'stack ball', 'bowmasters', 'clash of', 'brawl stars', 'plants vs',
  'pvz', 'zombie tsunami', 'cookie clicker', 'wordle', 'hearthstone', 'genshin', 'valorant', 'apex legends', 'overwatch', 'kick the buddy',
  'adult', 'sexy', 'sex', 'nsfw', 'nude', 'strip', 'hentai', 'bikini', 'lingerie', 'dating', 'kissing', 'kiss ', 'erotic', 'casino', 'slot machine',
  'gambling', 'poker', 'blackjack', 'roulette', 'bet ', 'drunk', 'beer', 'cigarette', 'weed', 'gore', 'bloody', 'killer clown', 'suicide', 'hitler', 'nazi',
  'unblocked', 'hacked', 'cheat'
];
BLOCK.push('amongus', 'among', 'shadowgun', 'plants vs zombies', 'pvz', 'sprunki', 'brainrot', 'tralalero', 'drunken', 'kiss', 'bet', 'double dragon', 'left dead', 'left 4 dead', 'mortal kombat', 'street fighter', 'tekken', 'resident evil', 'half-life', 'halo', 'bioshock', 'cuphead', 'ben10', 'ben 10', 'friday night funkin', 'fnf', 'masha', 'hugi wugi', 'hugie wugie', 'pregnant', 'slot machines');
const BLOCK_RE = new RegExp('(^|[^a-z0-9])(' + [...new Set(BLOCK.map(w => w.trim()))].map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?=$|[^a-z0-9])', 'i');
// single feed games taken off by hand, by exact title: other people's brands the word list misses, and a few that do not fit a family site (23.12.2026)
const BLOCK_TITLES = new Set(readJSON(path.join(ROOT, 'data/blocked-titles.json'), []));
const isBlocked = g => BLOCK_TITLES.has(g.title) || BLOCK_RE.test(g.title) || BLOCK_RE.test(g.tags.join(' , '));

const CATS = [
  { slug: 'action', name: 'Action', h1: 'Action Games', cats: ['action', 'fighting', 'boys'], tags: ['action', 'fighting', 'fight', 'battle', 'ninja'] },
  { slug: 'shooting', name: 'Shooting', h1: 'Shooting Games', cats: ['shooting'], tags: ['shooting', 'shooter', 'gun', 'sniper', 'fps', 'tank'] },
  { slug: 'racing', name: 'Car & Racing', h1: 'Car & Racing Games', cats: ['racing'], tags: ['racing', 'car', 'cars', 'driving', 'drift', 'bike', 'motorbike', 'truck', 'parking'] },
  { slug: 'puzzle', name: 'Puzzle', h1: 'Puzzle Games', cats: ['puzzles', 'puzzle', 'bejeweled'], tags: ['puzzle', 'logic', 'brain', 'match 3', 'match3', 'sudoku', 'mahjong', 'jigsaw', 'word', 'quiz'] },
  { slug: 'clicker-idle', name: 'Clicker & Idle', h1: 'Clicker & Idle Games', cats: ['clicker'], tags: ['clicker', 'idle', 'tycoon', 'incremental', 'merge'] },
  { slug: 'arcade', name: 'Arcade', h1: 'Arcade Games', cats: ['arcade'], tags: ['arcade', 'retro', 'classic'] },
  { slug: 'adventure', name: 'Adventure', h1: 'Adventure Games', cats: ['adventure'], tags: ['adventure', 'platform', 'platformer', 'parkour', 'obby', 'escape'] },
  { slug: 'sports', name: 'Sports', h1: 'Sports Games', cats: ['sports', 'soccer'], tags: ['sports', 'football', 'soccer', 'basketball', 'golf', 'tennis', 'baseball', 'pool', 'billiards', 'bowling'] },
  { slug: 'two-player', name: '2 Player', h1: '2 Player Games', cats: ['2 player'], tags: ['2 player', '2 players', 'two player', '2player', 'two players', 'local multiplayer', 'pvp'] },
  { slug: 'multiplayer', name: 'Multiplayer & .io', h1: 'Multiplayer & .io Games', cats: ['multiplayer', '.io'], tags: ['multiplayer', 'io', '.io', 'online multiplayer'] },
  { slug: 'girls', name: 'Girls', h1: 'Games for Girls', cats: ['girls'], tags: ['girls', 'dress up', 'dressup', 'makeup', 'fashion', 'princess', 'nail', 'hair salon', 'makeover'] },
  { slug: 'hypercasual', name: 'Casual', h1: 'Casual & Hypercasual Games', cats: ['hypercasual'], tags: ['hypercasual', 'casual', 'relaxing', 'satisfying'] },
  { slug: 'stickman', name: 'Stickman', h1: 'Stickman Games', cats: ['stickman'], tags: ['stickman', 'stick'] },
  { slug: 'zombie', name: 'Zombie', h1: 'Zombie Games', cats: [], tags: ['zombie', 'zombies', 'undead'] },
  { slug: '3d', name: '3D', h1: '3D Games', cats: ['3d'], tags: ['3d', 'webgl', 'unity3d'] },
  { slug: 'cooking', name: 'Cooking', h1: 'Cooking Games', cats: ['cooking'], tags: ['cooking', 'food', 'restaurant', 'cake', 'pizza', 'burger', 'chef'] },
  { slug: 'kids', name: 'Kids', h1: 'Games for Kids', cats: [], tags: ['kids', 'kid', 'children', 'educational', 'coloring', 'baby'] },
  { slug: 'mobile', name: 'Mobile', h1: 'Mobile Games', cats: [], tags: [] },
];
const CAT_BY = Object.fromEntries(CATS.map(c => [c.slug, c]));
const CAT_ICON = { action: '⚔️', shooting: '🎯', racing: '🏎️', puzzle: '🧩', 'clicker-idle': '👆', arcade: '🕹️', adventure: '🗺️', sports: '⚽', 'two-player': '👥', multiplayer: '🌐', girls: '👗', hypercasual: '✨', stickman: '🕴️', zombie: '🧟', '3d': '🧊', cooking: '🍳', kids: '🧸', mobile: '📱' };
// one emoji per collection, matched on the slug; anything unmatched gets the tag glyph
const TAG_ICON = [[/bored|relax/, '😌'], [/car-crash|crash|demolition/, '💥'], [/mahjong|tile/, '🀄'], [/solitaire|card/, '🃏'], [/chess|board/, '♟️'], [/word|typing/, '🔤'], [/sudoku|number|math|2048/, '🔢'], [/match-3|merge|jewel|gem/, '💎'], [/bubble/, '🫧'], [/hidden-object/, '🔎'], [/escape/, '🚪'], [/idle|tycoon|clicker/, '💰'], [/parking/, '🅿️'], [/truck|bus/, '🚚'], [/motorcycle|bike|moto/, '🏍️'], [/drift|racing|race/, '🏁'], [/soccer|football/, '⚽'], [/basketball/, '🏀'], [/golf|pool|billiard/, '🎱'], [/sniper|gun|shoot/, '🎯'], [/tank|war|army|military/, '🪖'], [/tower-defense|defense/, '🏰'], [/ninja|fight|box/, '🥋'], [/monster-truck/, '🛻'], [/fishing|fish/, '🎣'], [/color|draw|paint/, '🎨'], [/dress-up|makeup|fashion/, '👗'], [/cook|restaurant|food|cafe/, '🍳'], [/animal|pet|cat|dog/, '🐾'], [/jigsaw|puzzle/, '🧩'], [/snake/, '🐍'], [/parkour|obby|platform/, '🏃'], [/horror|scary|ghost/, '👻'], [/2-player|two-player/, '👥'], [/io-games|\bio\b/, '🌐'], [/stickman/, '🕴️'], [/zombie/, '🧟'], [/multiplayer/, '🎮'], [/girls/, '🎀'], [/kids|preschool|learning/, '🧸'], [/brain|logic|memory/, '🧠'], [/block|sort|stack/, '🧱'], [/simulator|sim/, '🕹️'], [/space|planet|galaxy/, '🚀'], [/archery|bow/, '🏹'], [/farm|garden|grow/, '🌱'], [/halloween|pumpkin/, '🎃'], [/christmas|winter|snow/, '❄️'], [/pirate/, '🏴‍☠️'], [/thanksgiving|autumn/, '🍂'], [/witch|wizard|magic|dragon/, '🪄'], [/build|craft|sandbox/, '🔨'], [/candy|cake|sweet/, '🍬'], [/robot/, '🤖'], [/police|thief|steal/, '🚓'], [/doctor|hospital/, '🩺'], [/mining|miner/, '⛏️'], [/boat|ship/, '⛵'], [/plane|airplane|flight/, '✈️'], [/ragdoll/, '🤸'], [/bee|insect/, '🐝'], [/evolution/, '🧬'], [/open-world/, '🗺️'], [/clean/, '🧽'], [/black-hole/, '🕳️'], [/brainrot/, '🤪'], [/3d/, '🧊'], [/screw/, '🔩'], [/home-design|decorat/, '🛋️'], [/flag|geography/, '🌍'], [/dinosaur/, '🦖'], [/running|run/, '🏃'], [/physics/, '⚙️'], [/princess/, '👑'], [/bubble-shooter/, '🎈']];
const tagIcon = slug => (TAG_ICON.find(([re]) => re.test(slug)) || [, '🏷️'])[1];
const CAT_INTRO = {
  action: 'Fight, dodge and battle your way through fast-paced action games. Every game runs right in your browser on PC, tablet and phone.',
  shooting: 'Aim, fire and take down your targets. From sniper missions to tank battles, these free shooting games load instantly with no download.',
  racing: 'Hit the gas in free car and racing games: drift, park, race motorbikes and drive monster trucks straight from your browser.',
  puzzle: 'Train your brain with free puzzle games: logic, match-3, physics puzzles and brain teasers you can play in seconds.',
  'clicker-idle': 'Tap, upgrade and watch the numbers grow. Our clicker and idle games keep progressing, so every visit pays off.',
  arcade: 'Quick, addictive arcade games for a short break or a long session. Easy to learn, hard to put down.',
  adventure: 'Explore new worlds, jump through platform levels and escape tricky traps in free adventure games.',
  sports: 'Score goals, sink putts and shoot hoops. Play free sports games online with no sign-up.',
  'two-player': 'Grab a friend and play on the same keyboard or screen. The best free 2 player games for head-to-head fun.',
  multiplayer: 'Compete with real players in multiplayer and .io games. Jump in, grow, and climb the leaderboard.',
  girls: 'Dress up, design, style and create. Fun games for girls (and everyone) with fashion, makeup and makeovers.',
  hypercasual: 'Simple one-tap games that are instantly fun. Perfect for a quick break on your phone or computer.',
  stickman: 'Stickman fights, parkour and adventures. Free stickman games that run smoothly on any device.',
  zombie: 'Survive the undead in free zombie games: shoot, build defenses and escape the horde.',
  '3d': 'Free 3D games running right in your browser: racing, shooting, parkour and more, with no install needed.',
  cooking: 'Run restaurants, bake cakes and serve hungry customers in free cooking games.',
  kids: 'Friendly, colorful games for kids: coloring, simple puzzles and easy-to-play fun.',
  mobile: 'Free games that work great on your phone and tablet. Tap to play instantly in your browser on Android or iPhone — no app, no download.',
};

function catsFor(g) {
  const primary = g.rawCat.toLowerCase();
  const tags = g.tags.map(t => t.toLowerCase());
  const words = ' ' + g.title.toLowerCase().replace(/[^a-z0-9.]+/g, ' ') + ' ';
  const out = [];
  for (const c of CATS) {
    if (c.cats.includes(primary) || tags.some(t => c.tags.includes(t)) || c.tags.some(t => t.length > 3 && words.includes(' ' + t + ' '))) out.push(c.slug);
  }
  // primary first
  const p = CATS.find(c => c.cats.includes(primary));
  const main = p ? p.slug : (out[0] || 'arcade');
  return { main, all: [main, ...out.filter(s => s !== main)] };
}

// ---------------------------------------------------------------- load feeds
const RAW = path.join(ROOT, 'data/raw');
const list = n => readJSON(path.join(RAW, `gm-${n}.json`), []);
const feeds = { most: list('mostplayed'), hot: list('hotgames'), best: list('bestgames'), picks: list('editorpicks'), newest: list('newest') };
if (!feeds.most.length && !feeds.newest.length) { console.error('No feed data in data/raw. Run: node scripts/fetch-feeds.mjs'); process.exit(1); }
const rank = {};
for (const [k, arr] of Object.entries(feeds)) { rank[k] = new Map(); arr.forEach((g, i) => { if (!rank[k].has(g.id)) rank[k].set(String(g.id), i); }); }

const pool = new Map();
for (const arr of Object.values(feeds)) for (const g of arr) if (!pool.has(String(g.id))) pool.set(String(g.id), g);

function normalize(g, source) {
  const title = titleCase(clean(g.title));
  const tags = String(g.tags || '').split(',').map(t => clean(t)).filter(Boolean);
  return {
    id: source + '-' + g.id, srcId: String(g.id), source, title,
    description: clean(g.description), instructions: clean(g.instructions),
    embed: String(g.url || '').replace(/^http:/, 'https:'), thumb: String(g.thumb || '').replace(/^http:/, 'https:'),
    w: +g.width || 800, h: +g.height || 600, rawCat: clean(g.category), tags,
  };
}

let games = [];
const seenTitle = new Set();
const gmMobile = new Set(readJSON(path.join(RAW, 'gm-mobile.json'), []));
for (const g0 of pool.values()) {
  const g = normalize(g0, 'gm');
  // the mobile feed is capped, so a game is also mobile when its own text says it plays by touch
  g.mobile = gmMobile.size ? (gmMobile.has(g.srcId) || /\b(touch ?screen|touch controls?|mobile|phone|tablet|swipe|tap)\b/i.test(g.description + " " + (g.instructions || ""))) : true;
  if (!g.title || !g.embed.startsWith('https://') || !g.thumb || g.description.length < 30) continue;
  if (isBlocked(g)) continue;
  const key = g.title.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (seenTitle.has(key)) continue;
  const r = id => (rank[id].has(g.srcId) ? rank[id].get(g.srcId) : Infinity);
  // 14.11.2026: quality bar — only games GameMonetize itself ranked as most played, hot, best or an editor pick.
  // "newest"-only games (never promoted by GM's own curation) are excluded so the catalogue stays top-quality.
  if (r('most') === Infinity && r('hot') === Infinity && r('best') === Infinity && r('picks') === Infinity) continue;
  g.score = Math.min(r('most'), r('hot') * 2, r('best') * 2.5, r('picks') * 4, r('newest') * 5);
  if (!Number.isFinite(g.score)) continue;
  g.r = { most: r('most'), hot: r('hot'), best: r('best'), newest: r('newest') };
  seenTitle.add(key);
  games.push(g);
}

// optional GameDistribution feed (publisher dashboard export), tolerant field mapping
const gd = readJSON(path.join(RAW, 'gd.json'), null);
if (Array.isArray(gd) || Array.isArray(gd?.data) || Array.isArray(gd?.result)) {
  const arr = Array.isArray(gd) ? gd : (gd.data || gd.result);
  arr.forEach((x, i) => {
    const pick = (...ks) => { for (const k of ks) if (x[k] != null && x[k] !== '') return x[k]; return ''; };
    const asset = [].concat(pick('Asset', 'assets', 'Assets', 'images') || []);
    const g = normalize({
      id: pick('Md5', 'md5', 'id', 'Id', 'gameId'), title: pick('Title', 'title', 'name'), description: pick('Description', 'description'),
      instructions: pick('Instructions', 'instructions'), url: pick('Url', 'url', 'embedUrl'),
      thumb: (asset.find(a => /512x384|512x512/.test(a)) || asset[0] || pick('thumb', 'image')),
      category: [].concat(pick('Category', 'category', 'categories'))[0] || '', tags: [].concat(pick('Tag', 'tags', 'Tags')).join(','),
      width: pick('Width', 'width'), height: pick('Height', 'height'),
    }, 'gd');
    if (!g.title || !g.embed.startsWith('https://') || !g.thumb || isBlocked(g)) return;
    const key = g.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seenTitle.has(key)) return;
    seenTitle.add(key);
    g.score = i * 2; g.r = { most: Infinity, hot: Infinity, best: Infinity, newest: Infinity };
    games.push(g);
  });
}

// Playgama partner catalogue (embed URL carries our partner clid so revenue is attributed)
const pg = readJSON(path.join(RAW, 'pg.json'), []);
if (cfg.playgamaClid && pg.length) {
  const GENRE_MAP = { puzzle: 'Puzzles', match3: 'Puzzles', merge: 'Puzzles', mahjong: 'Puzzles', solitaire: 'Puzzles', cards: 'Puzzles', word: 'Puzzles', educational: 'Puzzles', racing: 'Racing', cars: 'Racing', shooter: 'Shooting', shooting: 'Shooting', sports: 'Sports', football: 'Soccer', soccer: 'Soccer', io: '.io', '2_player': '2 Player', 'two-player': '2 Player', girls: 'Girls', 'dress-up': 'Girls', cooking: 'Cooking', clicker: 'Clicker', idle: 'Clicker', action: 'Action', fighting: 'Action', adventure: 'Adventure', platformer: 'Adventure', arcade: 'Arcade', hypercasual: 'Hypercasual', casual: 'Hypercasual', stickman: 'Stickman', multiplayer: 'Multiplayer' };
  const nice = s => String(s).replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  pg.forEach((x, i) => {
    if (!(x.supportedLanguages || []).some(l => /^en/i.test(l))) return;
    const genres = (x.genres || []).map(String);
    const rawCat = (genres.map(gn => GENRE_MAP[gn.toLowerCase()]).find(Boolean)) || nice(genres[0] || 'Arcade');
    const paras = String(x.description || '').split(/\n+/).map(s => clean(s)).filter(Boolean);
    const g = {
      id: 'pg-' + x.id, srcId: String(x.id), source: 'pg', pgSlug: x.slug ? String(x.slug) : '', title: titleCase(clean(x.title)),
      description: paras.join(' '), paras, instructions: clean(x.howToPlayText || ''),
      embed: `${String(x.gameURL || '').replace(/^http:/, 'https:')}?clid=${encodeURIComponent(cfg.playgamaClid)}`,
      thumb: String((x.images || [])[0] || ''), w: x.screenOrientation?.vertical && !x.screenOrientation?.horizontal ? 600 : 1280,
      h: x.screenOrientation?.vertical && !x.screenOrientation?.horizontal ? 1000 : 720,
      rawCat, tags: genres.map(nice), mobile: (x.mobileReady || []).some(m => /android|ios/i.test(m)),
    };
    if (!g.title || !x.gameURL || !g.thumb || g.description.length < 30 || isBlocked(g)) return;
    const key = g.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seenTitle.has(key)) return;
    seenTitle.add(key);
    // Playgama is our preferred partner: its ranking is boosted ahead of GameMonetize
    g.score = i * 0.5; g.r = { most: i * 0.7, hot: i * 0.7, best: i * 0.8, newest: Infinity };
    games.push(g);
  });
}

// GamePix publisher catalogue (embed URL carries our property sid)
const gpx = readJSON(path.join(RAW, 'gpx.json'), []);
if (cfg.gamepixSid && gpx.length) {
  const GPX_MAP = { puzzle: 'Puzzles', 'match-3': 'Puzzles', merge: 'Puzzles', mahjong: 'Puzzles', solitaire: 'Puzzles', cards: 'Puzzles', board: 'Puzzles', word: 'Puzzles', quiz: 'Puzzles', educational: 'Puzzles', racing: 'Racing', driving: 'Racing', shooter: 'Shooting', shooting: 'Shooting', sports: 'Sports', soccer: 'Soccer', football: 'Soccer', io: '.io', 'two-players': '2 Player', '2-player': '2 Player', girls: 'Girls', 'dress-up': 'Girls', cooking: 'Cooking', clicker: 'Clicker', idle: 'Clicker', action: 'Action', fighting: 'Action', adventure: 'Adventure', platform: 'Adventure', arcade: 'Arcade', casual: 'Hypercasual', hypercasual: 'Hypercasual', stickman: 'Stickman', multiplayer: 'Multiplayer', strategy: 'Puzzles', simulation: 'Arcade', 'tower-defense': 'Action', runner: 'Arcade', skill: 'Arcade', classics: 'Arcade', jigsaw: 'Puzzles', bubble: 'Puzzles' };
  const nice = s => String(s).replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  gpx.forEach((x, i) => {
    const cat = String(x.category || 'arcade').toLowerCase();
    const portrait = x.orientation === 'portrait';
    const g = {
      id: 'gpx-' + x.id, srcId: String(x.id), source: 'gpx', title: titleCase(clean(x.title)),
      description: clean(x.description || ''), instructions: '',
      embed: String(x.url || '').replace(/^http:/, 'https:'),
      thumb: String(x.banner || '').replace(/([?&])w=\d+/, '$1w=512'),
      w: portrait ? 600 : (x.width || 1280), h: portrait ? 1000 : (x.height || 720),
      rawCat: GPX_MAP[cat] || nice(cat), tags: [nice(cat)], mobile: true,
    };
    if (!g.title || !g.embed || !/sid=/.test(g.embed) || !g.thumb || g.description.length < 30 || isBlocked(g)) return;
    const key = g.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seenTitle.has(key)) return;
    seenTitle.add(key);
    g.score = i * 0.6 + 0.3; g.r = { most: i * 0.8, hot: i * 0.8, best: i * 0.7, newest: Infinity };
    games.push(g);
  });
}

// our own counts from the site's anonymous counter (Supabase site_events, last 28 days); the build runs in CI where this is reachable
const SITE_COUNTS = { cat: {}, play: {} };
try {
  for (const x of await siteCounts(28)) if (SITE_COUNTS[x.kind]) SITE_COUNTS[x.kind][x.slug] = Number(x.n) || 0;
  console.log(`site counts: ${Object.keys(SITE_COUNTS.cat).length} categories, ${Object.keys(SITE_COUNTS.play).length} games played`);
} catch (e) { console.log('site counts unavailable:', e.message); }
// A second, 90-day window used only to decide what stays in the catalogue: the 28-day counts above
// drive "hot" and ordering, but a game somebody played five weeks ago should not be cut for being quiet since.
const PLAY_90 = {};
try {
  for (const x of await siteCounts(90)) if (x.kind === 'play') PLAY_90[x.slug] = Number(x.n) || 0;
  console.log(`play counts (90 days): ${Object.keys(PLAY_90).length} games`);
} catch (e) { console.log('90-day play counts unavailable:', e.message); }
// Trending = starts in the last 7 days (Indie Spotlight is every indie game, newest first)
const PLAY_7 = {};
try {
  for (const x of await siteCounts(7)) if (x.kind === 'play') PLAY_7[x.slug] = Number(x.n) || 0;
} catch (e) { console.log('7-day play counts unavailable:', e.message); }
// how many games developers have sent us (Supabase rpc submission_counts); shown rounded down, e.g. "1,350+"
let SUBMITTED = 0, SUB_PUBLISHED = 0;
try {
  const K = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
  const r = await fetch('https://pxjlcbjwdalctlyeljql.supabase.co/rest/v1/rpc/submission_counts', { method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(15000) });
  if (r.ok) { const j = await r.json(); SUBMITTED = Number(j.total) || 0; SUB_PUBLISHED = Number(j.published) || 0; }
  console.log(`submissions: ${SUBMITTED}`);
} catch (e) { console.log('submission count unavailable:', e.message); }
// game plays counted by our own counter in the last 28 days (site_events), shown on /developers/ and /featured/
const PLAYS_28 = Object.values(SITE_COUNTS.play).reduce((a, b) => a + b, 0);
// how many submissions make it in, e.g. 7 for "one in seven"; 0 when the database could not be read
const ACCEPT_1_IN = SUB_PUBLISHED ? Math.round(SUBMITTED / SUB_PUBLISHED) : 0;
const ACCEPT_WORD = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][ACCEPT_1_IN] || String(ACCEPT_1_IN);
const submittedLabel = () => SUBMITTED >= 100 ? (Math.floor(SUBMITTED / 50) * 50).toLocaleString('en-US') + '+' : '';
games.sort((a, b) => a.score - b.score);
// every game page we ever published (data/published.txt) stays published while the game is still in a feed,
// so pages don't flip between 200 and 404 when feed rankings shift around the maxGames cut-off
const PUBLISHED_FILE = path.join(ROOT, 'data/published.txt');
const published = new Set(fs.existsSync(PUBLISHED_FILE)
  ? fs.readFileSync(PUBLISHED_FILE, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean) : []);
const wasPublished = g => { const s = slugify(g.title); return published.has(s) || published.has(`${s}-${g.srcId}`.slice(0, 80)); };
// every filtered Playgama game stays; previously published games stay; other sources fill the rest up to maxGames
{
  // cfg.freezeFeeds (19.11.2026): catalogue is full (10,000+ imported games), no new feed games, only already published pages stay
  const keep = g => cfg.freezeFeeds ? wasPublished(g) : (g.source === 'pg' || g.source === 'gpx' || wasPublished(g));
  const keptCount = games.filter(keep).length;
  let room = cfg.freezeFeeds ? 0 : Math.max(0, cfg.maxGames - keptCount);
  // the cap is already full of published pages, so always let the newest feed games in (a few dozen per daily build)
  const fresh = new Set(cfg.freezeFeeds ? [] : games.filter(g => !keep(g) && Number.isFinite(g.r?.newest)).sort((x, y) => x.r.newest - y.r.newest).slice(0, cfg.newPerBuild || 30));
  games = games.filter(g => keep(g) || fresh.has(g) || room-- > 0);
}

// 26.11.2026: the catalogue is cut from ~9,600 feed games to about cfg.catalogMax of the best.
// Google told us the same thing twice: Search indexed 3.4k of ~57k URLs ("Discovered - currently not indexed" 52k)
// and AdSense refused the site as "Low value content". Guides on every page did not move either number,
// so the long tail goes: a small catalogue we can stand behind instead of a huge one nobody crawls.
// Never dropped: pages Google has shown (data/keep-slugs.txt, data/priority-slugs.txt) and games our own visitors play.
// plus the best 24 games of every collection page. The rest is filled by rank, games with a guide first. Dropped pages become the usual "retired" redirect,
// and raising catalogMax brings them back (published.txt still remembers every slug).
if (cfg.catalogMax) {
  const lines = f => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith('#')).join(',').split(',').map(x => x.trim()).filter(Boolean); } catch { return []; } };
  const KEEP = new Set([...lines('data/keep-slugs.txt'), ...lines('data/priority-slugs.txt')]);
  const G0 = readJSON(path.join(ROOT, 'data/guides.json'), {});
  const sl = g => { const s = slugify(g.title); return [s, `${s}-${g.srcId}`.slice(0, 80)]; };
  // 27.11.2026: the first cut kept games with 2+ plays inside a 28-day window, and 57 games that real
  // visitors had played were dropped anyway (96 plays, including one with ten). One play in 90 days is
  // proof enough that somebody wants the game. Musts are forced in before the rank fill, so this swaps
  // rank-picked games for player-picked ones without making the catalogue any bigger.
  const must = g => sl(g).some(s => KEEP.has(s) || (PLAY_90[s] || 0) >= 1 || (SITE_COUNTS.play[s] || 0) >= 1);
  // every keyword collection page (data/topics.json) keeps its best 24 games: those hubs are the pages Google ranks us for
  const topicKeep = new Set();
  for (const t of readJSON(path.join(ROOT, 'data/topics.json'), [])) {
    if (!t.match) continue;
    const re = new RegExp('(^|[^a-z0-9])(' + t.match + ')(?=$|[^a-z0-9])', 'i');
    games.filter(g => re.test(g.title) || (!t.titleOnly && re.test((g.tags || []).join(' , ')))).slice(0, 24).forEach(g => topicKeep.add(g));
  }
  const musts = games.filter(g => must(g) || topicKeep.has(g));
  const rest = games.filter(g => !must(g) && !topicKeep.has(g));
  const ranked = [...rest.filter(g => sl(g).some(s => G0[s])), ...rest.filter(g => !sl(g).some(s => G0[s]))];
  const pick = new Set([...musts, ...ranked.slice(0, Math.max(0, cfg.catalogMax - musts.length))]);
  const before = games.length;
  games = games.filter(g => pick.has(g));
  console.log(`catalogue cut: ${before} -> ${games.length} feed games (${musts.length} kept for Google impressions, our own plays or a collection page)`);
}

// hand-written tips/FAQ for selected games (data/guides.json, keyed by slug)
const GUIDES = readJSON(path.join(ROOT, 'data/guides.json'), {});
// partner descriptions rewritten in our own words, so the About text is not the same on every portal (data/rewrites.json)
const REWRITES = readJSON(path.join(ROOT, 'data/rewrites.json'), {});
// hand-written EN title/description for game pages that get impressions but few clicks in Search Console
const SEO_TITLES = readJSON(path.join(ROOT, 'data/seo-titles.json'), {});
// "where to start" picks and an FAQ for each collection page (data/topic-guides.json)
const TGUIDES = readJSON(path.join(ROOT, 'data/topic-guides.json'), {});
// original long-form articles for the /guides/ section (data/articles.json)
const ARTICLES = readJSON(path.join(ROOT, 'data/articles.json'), {});
// same rule as emit-articles.mjs: an article is only built (and so only linked) while at least 3 of its picks are still live
let _liveSlugs = null;
const artsOf = slug => { _liveSlugs ||= new Set(all.map(g => g.slug)); return Object.entries(ARTICLES).filter(([, a]) => a.topic === slug && (a.picks || []).filter(p => _liveSlugs.has(p.slug)).length >= 3); };

// our own games always first
const ours = readJSON(path.join(ROOT, 'data/our-games.json'), []).map(o => ({
  id: 'our-' + o.slug, own: true, slug: o.slug, title: o.title, description: o.description, instructions: o.instructions, short: o.short,
  embed: o.gmEmbedUrl || u(o.embed), thumb: u(o.thumb), cover: u(o.cover), video: o.video ? u(o.video) : null, screens: (o.screens || []).map(u),
  w: o.orientation === 'portrait' ? 600 : 1280, h: o.orientation === 'portrait' ? 1000 : 720, rawCat: o.category, tags: o.tags, studio: o.studio, studioUrl: o.studioUrl || null, promo: o.promo || null,
  score: -1, r: { most: -1, hot: -1, best: -1, newest: -1 }, cats: { main: o.category, all: [o.category] }, mobile: true,
}));

// games submitted by outside developers (data/community-games.json), embedded from their own site.
// data/embed-status.json (scripts/check-embeds.mjs, run before every CI build) lists sites that refuse to be framed:
// those are left off the site (see COMMUNITY_RAW) instead of showing "refused to connect" in our player.
const EMBED_STATUS = readJSON(path.join(ROOT, 'data/embed-status.json'), {});
// A game whose page is gone (404/410) leaves at once; one that does not answer leaves after failing on two different days.
// Rate limits (429) never count. Hidden games become the usual retired redirect.
const embedDead = s => { const x = EMBED_STATUS[s]; if (!x || x.status !== 'error' || /429/.test(x.reason)) return false; return /HTTP 40[4]|HTTP 410/.test(x.reason) || x.since < x.checked; };
// 19.12.2026 (Marko): every game must play on our own page. A game whose site refuses to be framed, or that only opens
// on the developer's site, is not shown at all (retired redirect) until the developer sends an embeddable link.
const COMMUNITY_RAW = readJSON(path.join(ROOT, 'data/community-games.json'), []).filter(o => !o.hidden && !o.external && !embedDead(o.slug) && EMBED_STATUS[o.slug]?.status !== 'blocked');
// 26.12.2026 (Marko: numbers on the site always update themselves): one count of published indie games and their
// developers for every page, counted on each build from the games that are live right now. Not from game_submissions:
// its "published" rows include re-sent games and games taken down since (281 there, 247 listed, 27.12.2026).
const INDIE_N = COMMUNITY_RAW.length;
// an indie game that does not come from an ad network runs the developer's own build, so we cannot say it shows ads
const NETWORK_EMBED = /^https:\/\/([\w-]+\.)*(playgama\.com|gamepix\.com|gamemonetize\.(com|co|games))\//;
const Y26 = readJSON(path.join(ROOT, 'data/year-2026.json'), null);
if (!Y26) throw new Error('data/year-2026.json missing');
const INDIE_STUDIOS = new Set(COMMUNITY_RAW.map(g => (g.studio || '').trim().toLowerCase()).filter(Boolean)).size;
const community = COMMUNITY_RAW.map(o => ({
  id: 'com-' + o.slug, own: false, community: true, source: 'community', slug: o.slug, title: o.title, description: o.description, instructions: o.instructions, short: o.short,
  embed: o.embed, thumb: o.thumb, cover: o.cover || o.thumb, video: o.video ? u(o.video) : null, screens: o.screens || [],
  // optional per-game frame size (e.g. tall dashboard games that get cut off in 16:9)
  w: o.w || (o.orientation === 'portrait' ? 600 : 1280), h: o.h || (o.orientation === 'portrait' ? 1000 : 720), rawCat: o.category, tags: o.tags, studio: o.studio, studioUrl: o.studioUrl || null, added: o.added || '', devNote: o.devNote || null,
  // approvedOnly: the developer allows only the text and pictures they sent, so no guide, notes, FAQ or translations of ours
  approvedOnly: !!o.approvedOnly, status: o.status || null, orient: o.orientation || null,
  // pageCover (FOCUSCo, 27.12.2026): the developer lets their cover show ONLY on the game's own page, unchanged.
  // thumb is then our own text tile, so cards, news, search, og:image and studio pages never carry their art.
  pageCover: o.pageCover || null,
  noAds: !!o.ownerRules,
  score: 0.5, r: { most: 0.5, hot: 0.5, best: 0.5, newest: -0.5 }, cats: { main: o.category, all: [o.category, ...(o.extraCats || [])] }, mobile: o.mobile !== false,
}));
// a partner feed sometimes carries the same game a developer sent us (Block Bloom, 19.12.2026): the developer's own copy wins
{ const ck = new Set(community.map(c => c.title.toLowerCase().replace(/[^a-z0-9]/g, ''))); games = games.filter(g => !ck.has(g.title.toLowerCase().replace(/[^a-z0-9]/g, ''))); }
games.unshift(...community);

// first day each game appeared on our site (data/first-seen.json, kept by CI) -> drives "New games"
const FIRST_SEEN_FILE = path.join(ROOT, 'data/first-seen.json');
const firstSeen = readJSON(FIRST_SEEN_FILE, {});
const TODAY = new Date().toISOString().slice(0, 10);

// slugs
const usedSlugs = new Set([...ours, ...community].map(o => o.slug));
for (const g of games) {
  if (g.community) continue;
  let s = slugify(g.title);
  if (usedSlugs.has(s)) s = `${s}-${g.srcId}`.slice(0, 80);
  usedSlugs.add(s); g.slug = s; g.cats = catsFor(g);
}
// must run after the slugs exist: before 06.12.2026 it ran first, so every feed game looked up firstSeen[undefined],
// got today's date, and the sitemap told Google each day that ~2,100 game pages had changed today
for (const g of games) {
  if (g.own) continue;
  if (g.community) g.firstSeen = g.added || firstSeen[g.slug] || TODAY;
  else g.firstSeen = firstSeen[g.slug] || TODAY;
}
// partner control lists that were wrong when we played the game (data/instructions.json: slug -> corrected text)
const INSTRUCTIONS = readJSON(path.join(ROOT, 'data/instructions.json'), {});
for (const g of games) if (INSTRUCTIONS[g.slug]) g.instructions = INSTRUCTIONS[g.slug];
const all = [...ours, ...games];
// 14.11.2026: marketing copy says "10,000+" (floor to the nearest thousand) instead of the exact,
// slightly-fluctuating live count, to match the "Top 10,000" positioning without ever overclaiming.
const roundedCount = all.length >= 2000 ? Math.floor(all.length / 1000) * 1000 : Math.floor(all.length / 100) * 100;
const TOPN = (cfg.slogan.match(/[\d,]+/) || ['10,000'])[0];
// game index for scripts/write-guides.mjs (not deployed; .cache/ is gitignored)
try {
  fs.mkdirSync(path.join(ROOT, '.cache'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, '.cache/games.json'), JSON.stringify([...ours, ...games].map(g => ({
    slug: g.slug, title: g.title, source: g.source, cat: g.rawCat, tags: g.tags, score: g.score,
    description: g.description, instructions: g.instructions, approvedOnly: g.approvedOnly,
  }))));
} catch (e) { console.warn('games index not written: ' + e.message); }
const byCat = Object.fromEntries(CATS.map(c => [c.slug, []]));
for (const g of all) for (const c of g.cats.all) byCat[c]?.push(g);
byCat.mobile = all.filter(g => g.mobile);
// what visitors actually type into our search box (last 28 days, at least 2 times)
const SEARCHES = [];
try {
  const K = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
  const r = await fetch('https://pxjlcbjwdalctlyeljql.supabase.co/rest/v1/rpc/top_searches', { method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' }, body: JSON.stringify({ days: 28, lim: 24 }), signal: AbortSignal.timeout(15000) });
  if (r.ok) for (const x of await r.json()) SEARCHES.push({ q: String(x.slug).replace(/-/g, ' '), n: Number(x.n) || 0 });
  console.log(`top searches: ${SEARCHES.length}`);
} catch (e) { console.log('top searches unavailable:', e.message); }
// thumbs up / down from the same counter (all time)
const VOTES = {};
try {
  const K = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
  const r = await fetch('https://pxjlcbjwdalctlyeljql.supabase.co/rest/v1/rpc/game_votes', { method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(15000) });
  if (r.ok) for (const x of await r.json()) VOTES[x.slug] = { up: Number(x.up) || 0, down: Number(x.down) || 0 };
  console.log(`votes: ${Object.keys(VOTES).length} games rated`);
} catch (e) { console.log('votes unavailable:', e.message); }
// comments visitors left under the games: only the ones scripts/moderate-comments.mjs has cleared
const COMMENTS = {}, COMMENTS_HIDDEN = {};
const COMMENT_BLOCK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|ru|ly|gg|co|me|info|top|site|online|shop|app|biz)\b|fuck|shit|cunt|nigg|fagg|porn|xxx|casino|viagra|escort|bitcoin|crypto|telegram|whatsapp)/i;
try {
  const okMap = readJSON(path.join(ROOT, 'data/comments-ok.json'), {});
  const K = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
  const r = await fetch('https://pxjlcbjwdalctlyeljql.supabase.co/rest/v1/game_comments?select=id,slug,name,body,created_at&order=created_at.desc&limit=5000', { headers: { apikey: K, Authorization: 'Bearer ' + K }, signal: AbortSignal.timeout(15000) });
  // Marko 19.12.2026: comments show right away. Shown = passes the filter and not rejected by the nightly moderation.
  // Keep COMMENT_BLOCK in step with the same regex in static/assets/app.js.
  if (r.ok) for (const c of await r.json()) {
    if (okMap[String(c.id)] === false) { (COMMENTS_HIDDEN[c.slug] = COMMENTS_HIDDEN[c.slug] || []).push(c.id); continue; }
    if (COMMENT_BLOCK.test(c.name + ' ' + c.body)) continue;
    (COMMENTS[c.slug] = COMMENTS[c.slug] || []).push(c);
  }
  console.log(`comments: ${Object.values(COMMENTS).reduce((a, b) => a + b.length, 0)} shown on ${Object.keys(COMMENTS).length} games`);
} catch (e) { console.log('comments unavailable:', e.message); }

const voteScore = g => { const v = VOTES[g.slug]; return v && v.up + v.down >= 3 ? v.up / (v.up + v.down) : -1; };
// HOT = the 12 most started games on our site this month (at least 3 starts)
const HOT = new Set(Object.entries(SITE_COUNTS.play).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([s]) => s));
const isHot = g => !g.own && HOT.has(g.slug);
// menu order: our own category views once there is enough data, until then the GA snapshot in data/cat-order.json
const ownCatViews = Object.values(SITE_COUNTS.cat).reduce((a, b) => a + b, 0);
const CAT_ORDER = ownCatViews >= 30 ? SITE_COUNTS.cat : ((readJSON(path.join(ROOT, 'data/cat-order.json'), {}).views) || {});
// menu order: most visited category pages first (GA data in data/cat-order.json), then by number of games
// Marko (03.11.2026): categories listed alphabetically, not by popularity
const activeCats = CATS.filter(c => byCat[c.slug].length >= 8)
  .sort((a, b) => a.name.localeCompare(b.name, 'en'));
const top = (key, n) => games.filter(g => !g.community && Number.isFinite(g.r[key])).sort((a, b) => a.r[key] - b.r[key]).slice(0, n);
// Most played = games most started on OUR site (at least 2 plays in 28 days), then the networks' own ranking
const mostPlayed = n => { const seen = new Set(); const out = [];
  for (const g of games.filter(g => !g.own && (SITE_COUNTS.play[g.slug] || 0) >= 2).sort((a, b) => SITE_COUNTS.play[b.slug] - SITE_COUNTS.play[a.slug])) { seen.add(g.slug); out.push(g); }
  for (const g of top('most', n + out.length + 40)) if (!g.community && !g.own && !seen.has(g.slug)) { seen.add(g.slug); out.push(g); }
  return out.slice(0, n); };
// covers fanned on the Promote and Submit heroes (Marko 30.12.2026: the best games, not only our own):
// the editorial picks first, then what is played most here
const fanGames = n => { const rec = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/recommended.json'), 'utf8')).games;
  return [...new Set([...rec.map(s => games.find(g => g.slug === s)).filter(Boolean), ...mostPlayed(n)])].filter(g => g.cover || g.thumb); };
const fanArt = () => { const best = fanGames(12).slice(0, 5);
  return [3, 1, 0, 2, 4].map(i => best[i]).filter(Boolean).map(g => small(g.cover || g.thumb)); };
// newest on OUR site first (first-seen date), then the network's own 'newest' order
const fin = x => Number.isFinite(x) ? x : 1e9;
const newestOnSite = n => games.filter(g => !g.own && g.firstSeen).sort((a, b) => b.firstSeen.localeCompare(a.firstSeen) || fin(a.r.newest) - fin(b.r.newest) || fin(a.r.most) - fin(b.r.most)).slice(0, n);
const NEW_SET = new Set(newestOnSite(48).filter(g => (Date.now() - Date.parse(g.firstSeen)) < 7 * 864e5 && g.firstSeen > '2026-10-01').map(g => g.slug));

// keyword collections ("mahjong", "escape room games"...): root-level SEO landing pages
const topics = readJSON(path.join(ROOT, 'data/topics.json'), []).map(t => {
  let list;
  if (t.only) { const by = new Map(all.map(g => [g.slug, g])); list = t.only.map(s => by.get(s)).filter(Boolean); }
  else if (t.match) {
    const re = new RegExp('(^|[^a-z0-9])(' + t.match + ')(?=$|[^a-z0-9])', 'i');
    list = all.filter(g => re.test(g.title) || (!t.titleOnly && re.test(g.tags.join(' , '))));
    // 04.12.2026: "pin" lists games that belong in the collection but don't say so in their title
    // (e.g. Kaido, a robot platformer, for /robot-games/); they go first so the page links them
    if (t.pin) { const ps = new Set(t.pin); list = [...all.filter(g => ps.has(g.slug)), ...list.filter(g => !ps.has(g.slug))]; }
  } else {
    const seen = new Set(); list = [];
    for (const g of [...ours, ...top('best', 60), ...top('hot', 60), ...top('most', 60)]) if (!seen.has(g.id)) { seen.add(g.id); list.push(g); }
  }
  return { ...t, list: list.slice(0, 120) };
}).filter(t => t.list.length >= 8);

// ---------------------------------------------------------------- templates
// The header logo is the owl picture Marko chose (2.1.2027); favicon.svg holds only its head, readable in a browser tab.
const LOGO_IMG = `<img src="${ur('/assets/logo-full.webp')}" width="263" height="240" alt="I Love Web Games">`;

// Adsterra display + native banners (27.12.2026, Marko): only these two formats, never popunder, social bar,
// smartlink or redirects. Slots sit outside the game frame; app.js fills them. No ads on kids pages or on pages
// of games whose developer limits how their page is used (ownerRules, e.g. FOCUSCo).
const KID_TOPICS = new Set(['kids-games', 'preschool-and-learning-games']);
const adSlot = kind => `<div class="ad ad-${kind}" data-ad="${kind}"></div>`;
// a second banner inside a long list of games, after 5 rows of 8 cards (Marko 27.12.2026: "PROFIT pod jedan")
const midAd = cards => cards.length > 48 ? [...cards.slice(0, 40), adSlot('lead'), ...cards.slice(40)] : cards;
// put a banner after the n-th closing tag of a list of items, when the list is long enough
const afterNth = (html, tag, n, slot) => { let i = -1; for (let k = 0; k < n; k++) { i = html.indexOf(tag, i + 1); if (i < 0) return html; } i += tag.length; return html.slice(0, i) + slot + html.slice(i); };
// New Year decoration on the home page, from 1 December to 14 January (Serbian Orthodox New Year)
const XMAS = (d => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 14))(new Date());
const noEmoji = h => h.replace(/(?![©®™★♥♡▶☀☾])\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}]*[ \u00a0]?/gu, '').replace(/<i( aria-hidden="true")?><\/i>/g, '');
function layout({ title, desc, canonical, body, jsonld = [], ogImage, noindex = false, bodyClass = '', preload = '', altPath = null, altLangs = null, altTags = '', ads = false }) {
  if (title.length > 65) title = title.replace(` | ${cfg.name}`, '');
  if (title.length > 65) title = title.slice(0, 62).replace(/\s+\S*$/, '') + '…';
  // desc too short: pad with a generic but accurate sentence
  desc = String(desc || '');
  if (desc.length < 110) desc = (desc + (desc ? ' ' : '') + `Play free online at ${cfg.name}: no download, no sign-up, works on PC and mobile.`).slice(0, 160);
  const img = ogImage || ABS + '/assets/og-v10.png'; // assets are not copied per language
  // hreflang: every language this exact page exists in, so Google serves the right one per country
  const langsHere = altPath ? ['en', ...(altLangs || LANGS.map(l => l.code))] : [];
  const alt = langsHere.length > 1
    ? langsHere.map(l => `<link rel="alternate" hreflang="${esc(l === 'en' ? 'en' : (LANGS.find(x => x.code === l) || {}).hreflang || l)}" href="${esc(absIn(l, altPath))}">`).join('\n')
      + `\n<link rel="alternate" hreflang="x-default" href="${esc(absIn('en', altPath))}">`
    : altTags;
  return `<!doctype html>
<html lang="${esc(LANG === 'en' ? 'en' : ((LANGS.find(x => x.code === LANG) || {}).hreflang || LANG))}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<script>try{if(localStorage.getItem('theme')!=='dark')document.documentElement.dataset.theme='light'}catch(e){}</script>
<title>${esc(title)}</title>
<meta name="description" content="${esc(trunc(String(desc || ''), 158))}">
<link rel="canonical" href="${esc(canonical)}">
${alt}
<meta name="robots" content="${noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large,max-snippet:-1'}">
${[].concat(preload || []).map(p => `<link rel="preload" as="image" href="${esc(p)}" fetchpriority="high">`).join('\n')}
${cfg.ga4 ? `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',region:['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH']});try{var c=JSON.parse(localStorage.getItem('consent')||'null');if(c&&c.v==='all')gtag('consent','update',{ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted',analytics_storage:'granted'})}catch(e){}gtag('js',new Date());gtag('config','${esc(cfg.ga4)}');</script>
<script>(function(){var d=document,w=window,done=0;function go(){if(done)return;done=1;[['https://www.googletagmanager.com/gtag/js?id=${esc(cfg.ga4)}']${cfg.adsenseClient ? `,['https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(cfg.adsenseClient)}',1]` : ''}].forEach(function(x){var s=d.createElement('script');s.async=1;if(x[1])s.crossOrigin='anonymous';s.src=x[0];d.head.appendChild(s)})}
function soon(){if(done)return;('requestAnimationFrame'in w)?w.requestAnimationFrame(function(){setTimeout(go,200)}):setTimeout(go,200)}
['pointerdown','keydown','touchstart','wheel','scroll'].forEach(function(e){w.addEventListener(e,soon,{once:true,passive:true})});
w.addEventListener('pagehide',go,{once:true});
function after(){('requestIdleCallback'in w)?w.requestIdleCallback(go,{timeout:1500}):setTimeout(go,600)}
if(d.readyState==='complete')after();else w.addEventListener('load',function(){setTimeout(after,600)},{once:true});})();</script>` : ''}
${cfg.ahrefsAnalytics ? `<script src="https://analytics.ahrefs.com/analytics.js" data-key="${esc(cfg.ahrefsAnalytics)}" async></script>` : ''}
${cfg.adsenseClient ? `<meta name="google-adsense-account" content="${esc(cfg.adsenseClient)}">` : ''}
<meta name="application-name" content="${esc(cfg.name)}">
<meta name="apple-mobile-web-app-title" content="${esc(cfg.shortName)}">
<link rel="apple-touch-icon" href="${ur('/assets/icon-180.png')}">
<meta property="og:locale" content="en_US">
<meta property="og:image:alt" content="${esc(title)}">${cfg.gsc ? `\n<meta name="google-site-verification" content="${esc(cfg.gsc)}">` : ''}${cfg.bing ? `\n<meta name="msvalidate.01" content="${esc(cfg.bing)}">` : ''}${cfg.ahrefs ? `\n<meta name="ahrefs-site-verification" content="${esc(cfg.ahrefs)}">` : ''}${cfg.publisuites ? `\n<meta name="publisuites-verify-code" content="${esc(cfg.publisuites)}" />` : ''}${cfg.adsy ? `\n<!-- ${esc(cfg.adsy)} -->` : ''}
<meta name="theme-color" content="#030508">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(cfg.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@ILoveWebGames">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(img)}">
<link rel="icon" href="${ur('/favicon.svg')}" type="image/svg+xml">
<link rel="manifest" href="${ur('/manifest.webmanifest')}">
<link rel="preconnect" href="https://wsrv.nl" crossorigin>
<link rel="preconnect" href="https://img.gamemonetize.com" crossorigin>
<link rel="preconnect" href="https://static.playgama.com" crossorigin>
<link rel="preconnect" href="https://img.gamepix.com" crossorigin>
<link rel="dns-prefetch" href="https://static.playgama.com">
<link rel="dns-prefetch" href="https://img.gamepix.com">
<link rel="stylesheet" href="${ur('/assets/style.css')}?v=${BUILD_ID}">
<link rel="stylesheet" href="${ur('/assets/hero.css')}?v=${BUILD_ID}">
${jsonld.map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body class="${XMAS ? 'xmas-hat ' : ''}${bodyClass}">
<a class="skip" href="#main">${esc(tr('Skip to content'))}</a>
<header class="top">
  <div class="top-l"><a class="logo" href="${u('/')}" aria-label="${esc(cfg.name)}">${LOGO_IMG}<span>${esc(cfg.name)}</span></a></div>
  <nav class="top-nav" aria-label="${esc(tr('Menu'))}"><a href="${u('/new/')}">${esc(tr('New'))}</a><a href="${ur('/top-100/')}">Top 100</a><a href="${ur('/indie-games/')}">Indie Spotlight</a><a href="${ur('/our-games/')}">${esc(tr('Our games'))}</a><a href="${ur('/trending/')}">${esc(tr('Trending'))}</a><a href="${u('/categories/')}">${esc(tr('Categories'))}</a><a class="tn-news" href="${ur('/news/')}">${esc(tr('News'))}</a><a class="tn-hot" href="${ur('/featured/')}">Promote</a>${HAS_SHOP ? `<a href="${ur('/shop/')}">Shop</a>` : ''}<a href="${ur('/sell/')}">Sell your game</a><a href="${ur('/jam/')}">Game jam</a></nav>
  <form class="search" action="${u('/search/')}" role="search">
    <input type="search" name="q" placeholder="${esc(tr('Search'))}" aria-label="${esc(tr('Search games'))}" autocomplete="off">
  </form>
  <div class="top-r"><button class="theme-btn" type="button" data-theme-toggle aria-label="Switch light / dark mode" title="Light / dark mode"><span class="t-dark">&#9790;</span><span class="t-light">&#9728;&#65038;</span></button>
  <a class="sg-btn" href="${ur('/submit-game/')}" title="${esc(tr('Submit your game'))}"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><span>${esc(tr('Submit'))}</span></a>
  <button class="burger" type="button" data-menu aria-label="${esc(tr('Menu'))}" aria-expanded="false"><span></span><span></span><span></span></button></div>
</header>
<div class="drawer-bg" data-menu-close hidden></div>
<aside class="drawer" id="menu" aria-label="${esc(tr('Menu'))}" hidden>
  <div class="drawer-top"><b>${esc(tr('Menu'))}</b><button class="icon" type="button" data-menu-close aria-label="${esc(tr('Close'))}">&#10005;</button></div>
  <form class="drawer-search" action="${u('/search/')}" role="search"><input type="search" name="q" placeholder="${esc(tr('Search'))}" aria-label="${esc(tr('Search games'))}" autocomplete="off"></form>
  <nav class="drawer-nav">
    <a href="${u('/new/')}">${esc(tr('New'))}</a>
    <a href="${ur('/top-100/')}">Top 100</a>
    <a href="${ur('/indie-games/')}">Indie Spotlight</a>
    <a href="${ur('/our-games/')}">${esc(tr('Our games'))}</a>
    <a href="${ur('/trending/')}">${esc(tr('Trending'))}</a>
    <a href="${u('/categories/')}">${esc(tr('Categories'))}</a>
    <a href="${u('/all/')}">${esc(tr('All games'))}</a>
    <a class="tn-hot" href="${ur('/featured/')}">Promote</a>${HAS_SHOP ? `<a href="${ur('/shop/')}">Shop</a>` : ''}<a href="${ur('/sell/')}">Sell your game</a>
    <hr>
    <a href="${ur('/submit-game/')}">${esc(tr('Submit your game'))}</a>
    <a href="${ur('/jam/')}">Game jam</a>
    <a href="${ur('/game-check/')}">Free game check</a>
    <a href="${ur('/custom-games/')}">Custom games</a>
    <a href="${ur('/publish-html5-game/')}">${esc(tr('Where to publish your HTML5 game'))}</a>
    <a href="${ur('/news/')}">${esc(tr('News & Updates'))}</a>
    <a href="${ur('/faq/')}">FAQ</a>
    <a href="${ur('/about/')}">${esc(tr('About'))}</a>
    <a href="${ur('/contact/')}">${esc(tr('Contact'))}</a>
  </nav>
</aside>
<div class="wrap">
<main id="main">
${body}
${ads && !bodyClass.includes('game-page') ? adSlot('lead') : ''}
</main>
</div>
${HAS_SHOP ? '<i hidden data-prices="https://pxjlcbjwdalctlyeljql.supabase.co/rest/v1/rpc/public_prices" data-key="sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k"></i>' : ''}
<footer class="foot">
  <p><strong>${esc(cfg.name)}</strong> — ${esc(cfg.slogan)} ${roundedCount.toLocaleString('en-US')}+ ${esc(tr('free web games — no downloads, no sign-up.'))}</p>
  <div class="foot-cols"><div><b>${esc(tr('Play'))}</b><a href="${u('/all/')}">All games</a><a href="${ur('/indie-games/')}">Indie games</a><a href="${ur('/top-100/')}">Top 100 indie games</a><a href="${ur('/sell/')}">Sell your game</a><a href="${ur('/tags/')}">${esc(tr('All tags'))}</a><a href="${ur('/news/')}">${esc(tr('News & Updates'))}</a>${Object.keys(ARTICLES).length ? `<a href="${ur('/guides/')}">${LANG === 'en' ? 'Game guides and tips' : 'Guides'}</a>` : ''}<a href="${ur('/state-of-indie-web-games-2026/')}">State of Indie Web Games 2026</a></div><div><b>${esc(tr('For developers'))}</b><a href="${ur('/developers/')}">For developers</a><a href="${ur('/submit-game/')}">${esc(tr('Submit your game'))}</a><a href="${ur('/jam/')}">Game jam</a><a href="${ur('/badge/')}">Badges for developers</a><a href="${ur('/game-check/')}">Free game check</a><a href="${ur('/publish-html5-game/')}">Where to publish your HTML5 game</a></div><div><b>${esc(tr('For business'))}</b><a href="${ur('/featured/')}">Promote</a><a href="${ur('/featured/#sponsored-article')}">Advertise</a><a href="${ur('/game-review/')}">Game review</a><a href="${ur('/custom-games/')}">Custom games for brands and gifts</a></div><div><b>${esc(tr('About and legal'))}</b><a href="${ur('/about/')}">${esc(tr('About'))}</a><a href="${ur('/contact/')}">${esc(tr('Contact'))}</a><a href="${ur('/faq/')}">FAQ</a><a href="${ur('/privacy/')}">${esc(tr('Privacy Policy'))}</a><a href="${ur('/terms/')}">Terms</a><a href="${ur('/refund-policy/')}">Refund policy</a><a href="#" data-consent-open>Cookie settings</a><a href="https://iloveallbooks.com" target="_blank" rel="noopener">Free eBooks: I Love All Books</a></div></div>
  <p class="foot-social"><a href="https://www.youtube.com/@ILoveWebGames" target="_blank" rel="noopener" aria-label="I Love Web Games on YouTube" title="YouTube"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg></a><a href="https://x.com/ILoveWebGames" target="_blank" rel="noopener" aria-label="I Love Web Games on X" title="X"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M18.2 2.3h3.4l-7.4 8.4 8.7 11.5h-6.8l-5.3-7-6.1 7H1.3l7.9-9L.8 2.3h7l4.8 6.4 5.6-6.4zm-1.2 17.9h1.9L7.1 4.2H5.1L17 20.2z"/></svg></a></p>
  ${langsHere.length > 1 ? `<p class="foot-langs">${langsHere.map(l => l === LANG ? `<strong>${esc(l === 'en' ? 'English' : (LANGS.find(x => x.code === l) || {}).name || l)}</strong>` : `<a href="${esc(absIn(l, altPath))}" hreflang="${esc(l)}">${esc(l === 'en' ? 'English' : (LANGS.find(x => x.code === l) || {}).name || l)}</a>`).join(' · ')}</p>` : ''}
  <p class="foot-topics">${topics.filter(t => LANG === 'en' || (CATTR[LANG] || {})['topic:' + t.slug]).slice(0, 14).map(t => `<a href="${tHref(t.slug)}">${esc((catTr('topic:' + t.slug) || {}).h1 || t.h1)}</a>`).join(' · ')}</p>
  <p class="foot-badge"><a href="https://twelve.tools" target="_blank" rel="noopener"><img src="https://twelve.tools/badge0-white.svg" alt="Featured on Twelve Tools" width="148" height="40" loading="lazy" decoding="async"></a><a href="https://fazier.com/launches/i-love-web-games" target="_blank" rel="noopener"><img src="https://fazier.com/api/v1/public/badges/embed_image.svg?launch_id=17079&amp;badge_type=daily" alt="#2 Product of the Day on Fazier" width="213" height="45" loading="lazy" decoding="async"></a><a href="https://turbo0.com/item/i-love-web-games" target="_blank" rel="noopener"><img src="https://img.turbo0.com/badge-listed-light.svg" alt="Listed on Turbo0" width="162" height="54" loading="lazy" decoding="async"></a></p>
  <p class="foot-studio"><a href="https://www.escaperoom.co.rs/" target="_blank" rel="noopener"><img src="${B}/assets/badge-door404.svg" alt="Made by Door 404" width="160" height="56" loading="lazy" decoding="async"></a></p>
  <p class="muted">© ${YEAR} ${esc(cfg.name)} by ${esc(cfg.studio)}. All games are the property of their respective developers and are provided through official distribution partners.</p>
</footer>
${cfg.adsenseClient && !cfg.ownConsent ? '' : `<div class="consent" hidden data-consent>
  <p>We and our game partners use cookies to run the site, show ads inside games and measure performance. You can accept or reject non-essential cookies. <a href="${ur('/privacy/')}">Privacy Policy</a></p>
  <div><button class="btn ghost" data-consent-reject>Reject</button><button class="btn" data-consent-accept>Accept</button></div>
</div>`}
<script>window.SITE={base:${JSON.stringify(B)}};</script>
<script src="${ur('/assets/app.js')}?v=${BUILD_ID}" defer></script>
</body>
</html>`;
}

// NEW ribbon for 7 days after a game first appeared on the site
const isNew = g => !g.own && NEW_SET.has(g.slug);
// the partner image servers can resize for us: a card is about 170px wide, so 320 is plenty
// our own covers also ship a 400px-wide "-s" copy; use it wherever the image is shown small or blurred
const SMALL_SET = new Set();
// scripts/webp-covers.mjs writes a same-size WebP next to each "-s.jpg"; serve that instead
// where it exists (saves about a third of the bytes). A cover with no WebP copy keeps its
// JPEG, so a failed or missing conversion can never leave a card blank.
const WEBP_SET = new Set();
for (const d of ['community', 'our']) {
  try {
    for (const f of fs.readdirSync(path.join(ROOT, 'static/assets', d))) {
      if (f.endsWith('-s.jpg')) SMALL_SET.add(`/assets/${d}/${f}`);
      else if (f.endsWith('-s.webp')) WEBP_SET.add(`/assets/${d}/${f}`);
    }
  } catch { }
}
// /assets/<dir>/<name>-s.jpg -> the same path with .webp, when that file is on disk
const preferWebp = u => u.replace(/\/assets\/(community|our)\/([^/?]+)-s\.jpg/, (m, d, n) =>
  WEBP_SET.has(`/assets/${d}/${n}-s.webp`) ? `/assets/${d}/${n}-s.webp` : m);
// GameMonetize only serves 512x384 / 512x512 covers (~250 KB each) and has no size parameter,
// so those go through a resizing image proxy; every other host gives us a small size directly.
// Community games that use their own domain for og.png also need proxying (hotlink protection).
// app.js falls back to the original URL if the proxy ever fails. Set gmThumbProxy:false in
// site.config.json to turn this off.
const GM_HOST = /^https?:\/\/img\.gamemonetize\.com\//i;
const GM_PROXY = cfg.gmThumbProxy !== false;
// Playgama serves ~50 KB JPEGs even when we ask for ?width=320 (measured 27.12.2026:
// 57.4 KB for one cover). The same picture through the proxy as webp q=72 is 20.2 KB, 65% less,
// and a game page carries about twenty of them. Only the small card covers go through the proxy:
// the big cover on a game page is the LCP element, so it keeps coming straight from Playgama's
// own CDN and a cold proxy cache can never delay first paint. Set pgThumbProxy:false to turn off.
const PG_HOST = /^https?:\/\/static\.playgama\.com\//i;
const PG_PROXY = cfg.pgThumbProxy !== false;
// ask Playgama for 512px so the proxy has enough pixels for its 400px output, never less
const pgWide = s => /[?&]width=\d+/.test(s) ? s.replace(/([?&])width=\d+/, '$1width=512') : s + (s.includes('?') ? '&' : '?') + 'width=512';
// Known reliable CDNs that serve images without hotlink protection
const KNOWN_CDN = /^https?:\/\/(ilovewebgames\.com|img\.gamemonetize\.com|img\.gamepix\.com|static\.playgama\.com|m\.gjcdn\.net|wsrv\.nl)\//i;
const proxied = u => `https://wsrv.nl/?url=${encodeURIComponent(String(u).replace(/^https?:\/\//, ''))}&w=400&output=webp&q=72`;
const small = (u, hero = false) => {
  const s = String(u || '');
  if (GM_PROXY && GM_HOST.test(s)) return proxied(s);
  if (PG_PROXY && !hero && PG_HOST.test(s)) return proxied(pgWide(s));
  // Proxy thumbnails from unknown domains (community games with their own og.png etc.)
  if (s.startsWith('https://') && !KNOWN_CDN.test(s)) return proxied(s);
  return preferWebp(s.replace(/([?&])width=\d+/, '$1width=320').replace(/([?&])w=\d+/, '$1w=320')
    .replace(/\/assets\/(community|our)\/([^/?]+)\.jpg/, (m, d, n) => SMALL_SET.has(`/assets/${d}/${n}-s.jpg`) ? `/assets/${d}/${n}-s.jpg` : m));
};
// The cover on a game's own page is shown large, so it needs the full picture, not the 400px card thumbnail (Marko 30.12.2026: "mutno").
const big = u => {
  const s = String(u || '');
  if (GM_HOST.test(s) || (s.startsWith('https://') && !KNOWN_CDN.test(s))) return `https://wsrv.nl/?url=${encodeURIComponent(s.replace(/^https?:\/\//, ''))}&w=1000&we&output=webp&q=85`;
  // Playgama serves this cover as a raw JPEG (300+ KB) and it is the page's LCP image.
  // Same 1000px picture, webp q=85, through the proxy the other covers already use (30.12.2026).
  if (PG_PROXY && PG_HOST.test(s)) {
    const wide = /[?&]width=\d+/.test(s) ? s.replace(/([?&])width=\d+/, '$1width=1000') : s + (s.includes('?') ? '&' : '?') + 'width=1000';
    return `https://wsrv.nl/?url=${encodeURIComponent(wide.replace(/^https?:\/\//, ''))}&w=1000&we&output=webp&q=85`;
  }
  return s.replace(/([?&])(width|w)=\d+/, '$1$2=1000');
};
// Games/books for sale (Marko 1.1.2027): price per slug in data/shop.json. The buyer pays our PayPal,
// we email the download within 24 hours, the maker gets 80% of what is left after PayPal's fee.
const SHOP = JSON.parse(fs.readFileSync('data/shop.json', 'utf8'));
const OWN_SALE = SHOP.own || [];
const HAS_SHOP = OWN_SALE.length > 0 || Object.keys(SHOP.items).length > 0;
const payLink = (slug, title, price, currency = 'USD') => `https://www.paypal.com/cgi-bin/webscr?cmd=_xclick&business=contact%40ilovewebgames.com&item_name=${encodeURIComponent(`${title} [${slug}]`)}&amount=${price.toFixed(2)}&currency_code=${currency}&no_shipping=1`;
// A developer's discount: items.<slug>.sale = { "price": 2.99, "until": "2027-01-15" } (the last day counts; the daily build ends it).
const deal = slug => { const it = SHOP.items[slug], s = it.sale; if (s && !(s.price >= 1 && s.price < it.price && /^\d{4}-\d\d-\d\d$/.test(s.until))) throw new Error('shop.json: bad sale for ' + slug);
  const on = s && s.until >= new Date().toISOString().slice(0, 10); return { now: on ? s.price : it.price, was: on ? it.price : null, until: on ? s.until : null }; };
const priceHtml = slug => { const d = deal(slug); return `${d.was ? `<s>$${d.was.toFixed(2)}</s> ` : ''}$${d.now.toFixed(2)}`; };
const saleUntil = slug => { const d = deal(slug); return d.until ? `Discount until ${new Date(d.until + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. ` : ''; };
const buyLink = (slug, title) => payLink(slug, title, deal(slug).now);
// our own games that are sold (data/shop.json "own"): "checkout" is a site that delivers by itself, otherwise PayPal and we email by hand
const ownDeal = o => { const x = o.sale, on = x && x.until >= new Date().toISOString().slice(0, 10); return { now: on ? x.price : o.price, was: on ? o.price : null, until: on ? x.until : null }; };
const money = o => { const c = o.currency === 'EUR' ? '\u20ac' : '$', d = ownDeal(o); return `${d.was ? `<s>${c}${d.was.toFixed(2)}</s> ` : ''}${c}${d.now.toFixed(2)}${d.was ? ` <b class="off">-${Math.round(100 - 100 * d.now / d.was)}%</b>` : ''}`; };
const ownUntil = o => { const d = ownDeal(o); return d.until ? ` \u00b7 Discount until ${new Date(d.until + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : ''; };
const priceTag = (slug, html) => `<span data-price="${esc(slug)}">${html}</span>`;
const buyOwn = o => `<a class="btn big" data-buy="${esc(o.slug)}" href="${esc(o.checkout || payLink(o.slug, o.title, ownDeal(o).now, o.currency))}" target="_blank" rel="noopener">Buy Now &mdash; ${priceTag(o.slug, money(o))}</a>`;
const saleCard = o => `<article class="il-card il-own">
<a class="il-media" href="${u(`/games/${o.slug}/`)}" style="--t:url('${esc(u(o.cover))}')" aria-label="${esc(o.title)}"><img src="${esc(u(o.cover))}" alt="${esc(o.title)}" width="512" height="384" loading="lazy" decoding="async"></a>
<div class="il-body"><h3><a href="${u(`/games/${o.slug}/`)}">${esc(o.title)}</a></h3>
<p class="il-by">by ${esc(cfg.studio)}</p>
<p class="il-desc">${esc(o.short)}</p>
<div class="il-foot"><span class="il-date">${priceTag(o.slug, money(o))} ${esc(o.unit)}</span><a class="btn" href="${u(`/games/${o.slug}/`)}">Buy</a></div></div>
</article>`;
const card = (g, eager = false) => `<a data-p="${esc(tr('Play now'))}" class="card${g.own ? ' own' : ''}${g.video ? ' has-video' : ''}${g.community ? ' fit' : ''}${g.mobile ? '' : ' dm'}"${g.video ? ` data-video="${esc(g.video)}"` : ''} href="${gHref(g)}"${g.community ? ` style="--t:url('${esc(small(g.thumb))}')"` : ''}><img src="${esc(small(g.thumb))}" alt="${esc(g.title)}" width="512" height="384" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"><span>${esc(g.title)}</span>${g.studio || g.own ? `<small class="by">${esc(tr('by'))} ${esc(g.studio || cfg.studio)}</small>` : ''}${SHOP.items[g.slug] ? `<i class="badge price">${priceHtml(g.slug)}</i>` : g.own ? `<i class="badge">${LANG === 'en' ? 'Our game' : esc(tr('Our game (ribbon)'))}</i>` : isHot(g) ? '<i class="badge hot">🔥 HOT</i>' : isNew(g) ? '<i class="badge new">NEW</i>' : ''}</a>`;
const grid = (list, eager = false) => list.length ? `<section class="row"><div class="grid">${list.map((g, i) => card(g, eager && i < 4)).join('')}</div></section>` : '';
const row = (title, href, list, eager = false) => list.length ? `<section class="row"><div class="row-h"><h2>${esc(title)}</h2>${href ? `<a href="${href}">See all ›</a>` : ''}</div><div class="grid">${list.map((g, i) => card(g, eager && i < 4)).join('')}</div></section>` : '';
// homepage category showcase: a colourful tile (name, count, 3 real covers fanned out) + the 5 most played games of that category + "more"
const CAT_HUE = { action: 350, shooting: 25, racing: 200, puzzle: 265, 'clicker-idle': 45, arcade: 320, adventure: 130, sports: 95, 'two-player': 180, multiplayer: 215, girls: 335, hypercasual: 55, stickman: 0, zombie: 110, '3d': 240, cooking: 20, kids: 150, mobile: 190 };
const catRowUsed = new Set(); // each game shows in one category row only
const catRow = c => {
  const list = byCat[c.slug].filter(g => !g.community && !g.own);
  const pick = list.slice().sort((a, b) => (SITE_COUNTS.play[b.slug] || 0) - (SITE_COUNTS.play[a.slug] || 0) || fin(a.r.most) - fin(b.r.most)).filter(g => !catRowUsed.has(g.slug)).slice(0, 12);
  pick.forEach(g => catRowUsed.add(g.slug));
  const name = (catTr(c.slug) || {}).name || c.name;
  return `<div class="cat-row">${catTile(c)}<div class="cat-games">${pick.map(g => card(g)).join('')}</div><a class="cat-more" href="${cHref(c.slug)}" aria-label="${esc(tr('More'))} ${esc(name)}">›</a></div>`;
};
const catTile = c => {
  const name = (catTr(c.slug) || {}).name || c.name, h = CAT_HUE[c.slug] ?? 260;
  return `<a class="cat-tile" href="${cHref(c.slug)}" style="--h:${h}"><img class="ct-art" src="${B}/assets/cat/${c.slug}.svg" alt="${esc(name)}" width="200" height="200" loading="lazy" decoding="async"><span class="ct-text"><b>${esc(name)}</b><small>${byCat[c.slug].length.toLocaleString(LANG === 'en' ? 'en-US' : LANG)} ${esc(tr('games'))}</small></span></a>`;
};
const crumbs = items => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })) });

function pager(baseHref, page, pages) {
  if (pages <= 1) return '';
  const href = p => p === 1 ? baseHref : `${baseHref}${p}/`;
  let h = '<nav class="pager" aria-label="Pages">';
  if (page > 1) h += `<a href="${href(page - 1)}" rel="prev">‹ Prev</a>`;
  for (let p = 1; p <= pages; p++) h += p === page ? `<span aria-current="page">${p}</span>` : `<a href="${href(p)}">${p}</a>`;
  if (page < pages) h += `<a href="${href(page + 1)}" rel="next">Next ›</a>`;
  return h + '</nav>';
}

const sitemap = [];
const addUrl = (p, prio = 0.5, image = null, lastmod = null) => sitemap.push({ loc: abs(p), prio, image, lastmod });

// ---------------------------------------------------------------- build
// empty dist without removing the folder itself (Windows may lock the folder handle)
fs.mkdirSync(DIST, { recursive: true });
for (const f of fs.readdirSync(DIST)) fs.rmSync(path.join(DIST, f), { recursive: true, force: true, maxRetries: 5 });
fs.cpSync(path.join(ROOT, 'static'), DIST, { recursive: true });

// Paid "Featured" slots (Marko 14.12.2026): developers of games we already accepted can pay to be shown
// in a clearly labelled Sponsored row. data/featured.json is the single source; the sales page and the
// homepage Sponsored row shows whatever is in "active". Payment is a PayPal payment link (Paddle
// declined the domain 14.12.2026): one link for the promo price, one for the regular price.
const FEATURED = readJSON(path.join(ROOT, 'data/featured.json'), { active: [], paypal: {} });
const FEATURED_PROMO = FEATURED.promo && FEATURED.promo.until >= new Date().toISOString().slice(0, 10) ? FEATURED.promo : null;
// Monthly game jam (Marko 1.1.2027). data/jam.json is the single source. An entry is a normal submission sent from
// /submit-game/?jam=<month>, so game_submissions.referrer carries it. winner = {slug, from, until} puts the winner's
// slide in the large homepage banner for those days, after the paid games.
const JAM = readJSON(path.join(ROOT, 'data/jam.json'), null);
// Paid Sponsored games get a 2x2 tile on page one of All games and their categories, clearly labelled (18.12.2026)
const SPON_NOW = new Set((FEATURED.active || []).filter(x => x.until >= new Date().toISOString().slice(0, 10)).map(x => x.slug));
// Marko 1.1.2027: sponsors take turns. Every page load starts the Sponsored places at a random one (the same one in
// the banner and in the rows below), so each is first equally often. Paid Top spot games stay ahead of the others.
const ROTATE = `<script>(function(c){var r=window.spR=window.spR||Math.random();['top','on'].forEach(function(k){var a=[].slice.call(c.querySelectorAll('[data-sp="'+k+'"]'));if(a.length<2)return;var m=a.map(function(e){var x=document.createTextNode('');e.replaceWith(x);return x}),n=Math.floor(r*a.length);m.forEach(function(x,i){x.replaceWith(a[(i+n)%a.length])})})})(document.currentScript.previousElementSibling)</script>`;
const spKey = g => { const now = new Date().toISOString().slice(0, 10), tops = (FEATURED.active || []).filter(x => x.package === 'top' && (x.from || '') <= now && x.until >= now), paid = tops.filter(x => !x.gift); return (paid.length ? paid : tops).some(x => x.slug === g.slug) ? 'top' : 'on'; };
const cardSpon = g => card(g, true).replace('class="card', () => `data-sp="${spKey(g)}" class="card card-spon`).replace(`src="${esc(small(g.thumb))}"`, `src="${esc(g.community ? small(g.thumb) : g.cover || g.thumb)}"`).replace(/<\/a>$/, `<em class="spon-tag">${esc(tr('Sponsored'))}</em></a>`);
const saleGames = () => OWN_SALE.map(o => ({ slug: o.slug, title: o.title, studio: cfg.studio, short: o.short, thumb: u(o.cover), cover: u(o.cover), video: o.video, own: true, approvedOnly: true, mobile: true, tags: [], cats: { main: 'puzzle', all: ['puzzle'] } }));
const FEATURED_PRICE_NOW = (FEATURED_PROMO && FEATURED_PROMO.price) || FEATURED.price || '$9';
// Sponsored article (data/featured.json "article"): a purple block on /featured/ (#sponsored-article), ordered by email
const ART_ORDER = FEATURED.article ? `mailto:${cfg.contactEmail}?subject=${encodeURIComponent('Sponsored article on ' + cfg.name)}` : '';
// Category sponsor (data/category-sponsors.json, Marko 26.12.2026): one banner at the top of a category page, live only from..until,
// so the daily build takes it down by itself. One sponsor per category; a taken category shows "Booked until" on /featured/.
const CATSPON = readJSON(path.join(ROOT, 'data/category-sponsors.json'), { active: [] });
const CATSPON_NOW = new Map((CATSPON.active || []).filter(x => x.cat && x.url && x.from <= TODAY && x.until >= TODAY).map(x => [x.cat, x]));
const CATSPON_ORDER = CATSPON.price ? `mailto:${cfg.contactEmail}?subject=${encodeURIComponent('Category sponsor on ' + cfg.name)}` : '';
const dayLabel = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const catSponBanner = slug => {
  const x = CATSPON_NOW.get(slug); if (!x) return '';
  const img = x.image ? ` style="background-image:url('${esc(x.image)}')"` : '';
  return `<aside class="cat-spon"${img}><a href="${esc(x.url)}" rel="sponsored noopener" target="_blank"><span class="cat-spon-lbl">Sponsored</span><b>${esc(x.name)}</b>${x.text ? `<span class="cat-spon-txt">${esc(x.text)}</span>` : ''}<span class="cat-spon-go">Visit ›</span></a></aside>`;
};
const FEATURED_PAY_LINK = ((FEATURED.paypal || {})[FEATURED_PROMO ? 'promoLink' : 'regularLink']) || '';
// Everything below is produced once per language: English at the root, each other language under /<code>/.
function emitContent() {
  // A language appears on the site only once its text exists. Until then it emits nothing,
  // so Google never sees an English page duplicated under /es/, /de/ and so on.
  if (LANG !== 'en' && Object.keys(UI[LANG] || {}).length < 20) return;
  const catOK = c => LANG === 'en' || !!catTr(c);
  const gameOK = g => LANG === 'en' || (!g.approvedOnly && !!tgame(g));
  const findPromoted = slug => all.find(g => g.slug === slug) || saleGames().find(g => g.slug === slug);
  // HOME
  {
    const o = ours.find(g => g.slug === cfg.heroGame) || ours[0];
    const feat = (kind, eyebrow, g, why, byHtml, eager = false) => { const d = String(why || '').replace(/\s+/g, ' ').trim();
      return `<article class="trio-item trio-${kind}" style="--t:url('${esc(small(g.cover || g.thumb))}')">
    <a class="trio-media" href="${gHref(g)}" aria-label="${esc(g.title)}" style="--t:url('${esc(small(g.cover || g.thumb))}')">${g.video ? `<video src="${esc(g.video)}" ${kind === 'spon' ? 'poster' : 'data-poster'}="${esc(small(g.own || g.community ? g.thumb : g.cover || g.thumb))}" muted loop playsinline preload="none" data-trio-hover></video><span class="sr-only">${esc(g.title)}</span>` : `<img src="${esc(small(g.own || g.community ? g.thumb : g.cover || g.thumb))}" alt="${esc(g.title)}" width="512" height="384" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`}</a>
    <div class="trio-text">
      <p class="eyebrow">${eyebrow}</p>
      <p class="trio-tags">${((g.cats || {}).all || []).filter(c => CAT_BY[c]).slice(0, 3).map(c => `<span>${esc((catTr(c) || {}).name || CAT_BY[c].name)}</span>`).join('')}</p>
      <p class="trio-h"><a href="${gHref(g)}">${esc(g.title)}</a></p>
      ${byHtml ? `<p class="trio-by">${byHtml}</p>` : ''}
      ${d ? `<p class="trio-desc">${esc(d.length > 128 ? d.slice(0, 125).replace(/\s+\S*$/, '') + '\u2026' : d)}</p>` : ''}
      <a class="btn" href="${gHref(g)}" aria-label="${esc(tr('Play now'))}: ${esc(g.title)}">\u25B6 ${esc(tr('Play now'))}</a>
    </div>
  </article>`; };
    // Short dates in the card labels (Marko 14.12.2026: "skrati datume"): 14 Dec, Dec 2026, Week 2 · Dec
    const loc = LANG === 'en' ? 'en-GB' : LANG;
    const dfmt = d => { try { return new Date(d).toLocaleDateString(loc, { day: 'numeric', month: 'short' }); } catch { return d; } };
    const mfmt = ym => { try { const [y, m] = String(ym).split('-'); return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString(loc, { month: 'short', year: 'numeric' }); } catch { return ym; } };
    const wfmt = d => { try { const dt = new Date(d); const week = Math.ceil(dt.getDate() / 7); return `${tr('Week')} ${week} · ${dt.toLocaleDateString(loc, { month: 'short' })}`; } catch { return d; } };
    const gotwCfg = readJSON(path.join(ROOT, 'data/game-of-week.json'), null);
    const gw = gotwCfg && all.find(g => g.slug === gotwCfg.slug);
    const gotw = gw ? feat('iweek', `${esc(tr('Indie Game of the Week'))}${gotwCfg.since ? ` <time datetime="${esc(gotwCfg.since)}">${esc(wfmt(gotwCfg.since))}</time>` : ''}`, gw, (LANG === 'en' && gotwCfg.why ? gotwCfg.why : gw.short), `${esc(tr('by'))} ${gw.studioUrl ? `<a href="${esc(gw.studioUrl)}" rel="noopener" target="_blank">${esc(gw.studio)}</a>` : esc(gw.studio)}`) : '';
    const gotwFeat = gw ? feat('week', `${esc(tr('Game of the Week'))}${gotwCfg.since ? ` <time datetime="${esc(gotwCfg.since)}">${esc(wfmt(gotwCfg.since))}</time>` : ''}`, gw, (LANG === 'en' && gotwCfg.why ? gotwCfg.why : gw.short), `${esc(tr('by'))} ${gw.studioUrl ? `<a href="${esc(gw.studioUrl)}" rel="noopener" target="_blank">${esc(gw.studio)}</a>` : esc(gw.studio)}`) : '';
    // Indie Game of the Day / Week / Month (community-submission badges). Marko 19.11.2026: this must
    // be its own clearly separate category/window on the homepage, not mixed in with the general
    // "Game of the day"/"Game of the Month" (those move to a secondary row below, see indieFeat below).
    const indieFeat = (kind, dataFile, eyebrow, eager = false, dateField = null, dateFn = dfmt) => {
      const c = readJSON(path.join(ROOT, `data/${dataFile}`), null);
      const g = c && all.find(x => x.slug === c.slug);
      if (!g) return '';
      const dateHtml = (dateField && c[dateField]) ? ` <time datetime="${esc(c[dateField])}">${esc(dateFn(c[dateField]))}</time>` : '';
      return feat(kind, eyebrow + dateHtml, g, (LANG === 'en' && c.why ? c.why : g.short), `${esc(tr('by'))} ${g.studioUrl ? `<a href="${esc(g.studioUrl)}" rel="noopener" target="_blank">${esc(g.studio)}</a>` : esc(g.studio)}`, eager);
    };
    const gotdIndie = indieFeat('iday', 'game-of-day-badge.json', `\u{1F3AF} ${esc(tr('Indie Game of the Day'))}`, true, 'date', dfmt);
    const gotmIndie = indieFeat('imonth', 'game-of-month.json', `\u{1F4C5} ${esc(tr('Indie Game of the Month'))}`, false, 'month', mfmt);
    // Indie Spotlight on the home page = the newest indie games, latest first (Marko 29.12.2026).
    // Day/week/month picks are still worked out above, for the results sent to developers.
    const inNewRow = new Set(newestOnSite(10));
    const newestI = all.filter(g => g.community && gameOK(g) && !inNewRow.has(g)).reverse().sort((x, y) => (y.added || '').localeCompare(x.added || '')).slice(0, 12);
    const newestIndie = newestI.map((g, i) => feat('inew', `\u{2728} ${esc(tr('New indie game'))}`, g, g.short, `${esc(tr('by'))} ${g.studioUrl ? `<a href="${esc(g.studioUrl)}" rel="noopener" target="_blank">${esc(g.studio)}</a>` : esc(g.studio)}`)).join('');
    // Paid Sponsored row (data/featured.json). Shown only while a slot is active; links to the
    // developer carry rel="sponsored" because the placement is paid.
    const sponGames = [...new Set((FEATURED.active || []).filter(x => !x.gift && x.until >= new Date().toISOString().slice(0, 10)).map(x => findPromoted(x.slug)).filter(g => g && gameOK(g)))].slice(0, FEATURED.maxActive || 5).sort((a, b) => (spKey(b) === 'top') - (spKey(a) === 'top'));
    const sponHtml = sponGames.length ? `<section class="trio trio-spon trio-s${sponGames.length}"><div class="trio-head"><a class="banner bn-spon" href="${B}/featured/"><i class="bn-art l" aria-hidden="true"></i><span class="bn-text"><b>${esc(tr('Sponsored'))}</b><small>${esc(tr('Games featured by their developers'))}</small></span></a></div>${sponGames.map(g => feat('spon', `${esc(tr('Sponsored'))} <span class="live-dot">${esc(tr('Live'))}</span>`, g, g.short, g.studio ? `${esc(tr('by'))} ${g.studioUrl ? `<a href="${esc(g.studioUrl)}" rel="sponsored noopener" target="_blank">${esc(g.studio)}</a>` : esc(g.studio)}` : '').replace('<article ', () => `<article data-sp="${spKey(g)}" `)).join('')}</section>${ROTATE}` : '';
    const indieHead = newestIndie ? `<div class="trio-head"><a class="banner bn-indie-head" href="${ur('/indie-games/')}"><i class="bn-art l" aria-hidden="true"></i><span class="bn-text"><b>${esc(tr('Indie Spotlight'))}</b><small>${esc(tr('{n} indie games, each played by our team before it went live').replace('{n}', INDIE_N.toLocaleString(LANG === 'en' ? 'en-US' : LANG)))}</small></span></a></div>` : '';
    // Game of the day: a different one every day, worked out from the date so it needs no state
    // and never lands on the same game twice in a row through the list.
    // never headline a game that leans on someone else's character or brand
    const BRANDY = /\b(cuphead|mario|luigi|sonic|pokemon|pokémon|pikachu|minecraft|roblox|among ?us|squid ?game|huggy|poppy playtime|fnaf|five nights|granny|subway surf|temple run|gta|grand theft|fortnite|spider ?man|batman|superman|barbie|frozen|elsa|anna|hello kitty|naruto|dragon ?ball|goku|ben ?10|paw patrol|peppa|tom and jerry|angry birds|flappy|slither|zelda|pac ?-?man|tetris|sponge ?bob|mickey|disney|marvel|avengers|star wars|harry potter|minions|skibidi|rainbow friends|geometry dash|stumble guys|brawl stars|clash royale|fall guys|friday night funkin|undertale|terraria|doom|halo|zombie tsunami|talking tom|angela)\b/i;
    // and nothing scary: this sits at the top of a family homepage
    const SCARY = /(siren ?head|\bscp\b|slender|\bmomo\b|ice ?scream|creepy|horror|scary|haunted|evil nun|backrooms|jumpscare|nightmare|\bgore\b|killer|murder)/i;
    // nothing with guns or fighting in the homepage slot either
    const ROUGH = /(shoot|sniper|gun|war\b|army|military|combat|kill|blood|fight|battle royale|clash|strike|assault|weapon)/i;
    const safe = x => !BRANDY.test(x.title) && !SCARY.test(x.title) && !ROUGH.test(x.title)
      && !SCARY.test((x.tags || []).join(' ')) && !(x.cats.all || []).some(c => /horror|scary|shooting|zombie/.test(c));
    let gotdSlug = '';
    const gotd = (() => {
      const pool = mostPlayed(300).filter(x => !x.own && !x.community && x !== gw && safe(x));
      if (!pool.length) return '';
      const g = pool[(Math.floor(Date.now() / 864e5) * 7919) % pool.length];
      gotdSlug = g.slug;
      const d = (g.short || g.description || '').replace(/\s+/g, ' ').trim();
      const day = new Date().toISOString().slice(0, 10);
      return feat('day', `\u{1F3AF} ${esc(tr('Game of the day'))} <time datetime="${day}">${esc(dfmt(day))}</time>`, g, d, '');
    })();
    // Game of the month: the most played game here this month, with the best rated of those first
    const gotm = (() => {
      const pool = games.filter(x => !x.own && !x.community && x.slug !== gotdSlug && x !== gw && safe(x));
      if (!pool.length) return '';
      // Marko (04.11.2026): the month's pick is simply the game with the most thumbs up from our players
      const ups = x => (VOTES[x.slug] || { up: 0 }).up;
      const liked = pool.filter(x => ups(x) > 0).sort((a, b) => ups(b) - ups(a) || voteScore(b) - voteScore(a));
      const g = liked[0] || mostPlayed(80).filter(x => !x.own && !x.community && x.slug !== gotdSlug && x !== gw && safe(x))[0] || pool[0];
      const d = (g.short || g.description || '').replace(/\s+/g, ' ').trim();
      const now = new Date(), mon = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      let label = mon; try { label = now.toLocaleDateString(LANG === 'en' ? 'en-GB' : LANG, { month: 'short', year: 'numeric' }); } catch {}
      return feat('month', `\u{1F4C5} ${esc(tr('Game of the Month'))} <time datetime="${mon}">${esc(label)}</time>`, g, d, '');
    })();
    const featHead = (gotd || gotwFeat || gotm) ? `<div class="trio-head"><a class="banner bn-feat-head" href="${ur('/')}"><i class="bn-art l" aria-hidden="true"></i><span class="bn-text"><b>${esc(tr('Our picks'))}</b><small>${esc(tr('Game of the Day, Week & Month'))}</small></span></a></div>` : '';
    const catTiles = `<section class="row"><div class="row-h"><h2>${esc(tr('Categories'))}</h2></div><div class="cats">${activeCats.filter(c => catOK(c.slug)).map(c => `<a href="${cHref(c.slug)}"><i>${CAT_ICON[c.slug] || '🎮'}</i>${esc((catTr(c.slug) || {}).name || c.name)}<small>${byCat[c.slug].length}</small></a>`).join('')}</div></section>`;
    // section heading: a plain coloured bar with the title in the middle, nothing else in it
    const banner = (cls, href, title, sub, _pics, id = '') => {
      return `<a class="banner ${cls}"${id ? ` id="${id}"` : ''} href="${href}"><i class="bn-art l" aria-hidden="true"></i><span class="bn-text"><b>${esc(title)}</b><small>${esc(sub)}</small></span></a>`; };
    const bnOwn = banner('bn-own', ur('/our-games/'), tr('Our games'), `${ours.length} ${tr('games made by')} ${cfg.studio}`, ours);
    // Marko (18.12.2026): one more homepage row that pushes indie games, ranked by plays on our site, then thumbs up, then newest
    const indieHot = all.filter(g => g.community && gameOK(g)).sort((a, b) => (PLAY_7[b.slug] || 0) - (PLAY_7[a.slug] || 0)
      || ((VOTES[b.slug] || {}).up || 0) - ((VOTES[a.slug] || {}).up || 0) || (b.firstSeen || b.added || '').localeCompare(a.firstSeen || a.added || '')).slice(0, 18);
    const bnIndie = indieHot.length >= 6 ? banner('bn-indie', ur('/trending/'), tr('Trending'), tr('Indie games played the most in the last 7 days'), indieHot) : '';
    const bnTop = banner('bn-pop', ur('/top-100/'), 'Top 100', tr('The most played indie games, ranked every day'), []);
    const top100 = readJSON(path.join(ROOT, 'data/top100.json'), null).rows.map(r => all.find(g => g.slug === r.slug)).filter(g => g && gameOK(g)).slice(0, 10);
    const bnNew = banner('bn-new', ur('/new/'), tr('New'), tr('Added in the last few days'), newestOnSite(4));
    const bnCats = banner('bn-cats', u('/categories/'), tr('Browse by category'), `${activeCats.length} ${tr('categories')} · ${roundedCount.toLocaleString(LANG === 'en' ? 'en-US' : LANG)}+ ${tr('games')}`, activeCats.slice(0, 4).map(c => byCat[c.slug][0]).filter(Boolean), 'categories');
    const duoArt = (slug, name) => `<img class="duo-art" src="${B}/assets/cat/${slug}.svg" alt="${esc(name)}" width="200" height="200" loading="lazy" decoding="async">`;
    const duo = (cls, title, a, b) => `<div class="duo ${cls}"><div class="duo-h"><b>${esc(title)}</b></div><div class="duo-opts"><a href="${a[1]}">${duoArt(a[2], a[0])}<span>${esc(a[0])}</span><em>${esc(tr('Explore'))}</em></a><a href="${b[1]}">${duoArt(b[2], b[0])}<span>${esc(b[0])}</span><em>${esc(tr('Explore'))}</em></a></div></div>`;
    const newsItems = [...all.filter(g => g.community), ...newestOnSite(12)]
      .filter((g, i, a) => a.findIndex(x => x.slug === g.slug) === i)
      .sort((a, b) => (b.firstSeen || '').localeCompare(a.firstSeen || '')).slice(0, 5);
    const bnNews = newsItems.length ? banner('bn-news', ur('/news/'), tr('News & Updates'), tr('New indie games and site news'), newsItems) : '';
    const news = newsItems.length ? `${bnNews}<section class="row news">
    ${newsItems.map(g => `<article class="news-item"><a class="news-thumb" href="${gHref(g)}" style="--t:url('${esc(small(g.thumb))}')"><img src="${esc(small(g.thumb))}" alt="${esc(g.title)}" width="200" height="150" loading="lazy" decoding="async"></a>
      <div class="news-text"><p class="news-h">${isNew(g) ? `<i class="news-tag">${esc(tr('NEW'))}</i>` : ''} <strong>${g.community ? esc(tr('New indie game')) : esc(tr('New game'))}: ${esc(g.title)}</strong></p>
      <p class="news-date">${esc(dfmt(g.firstSeen))}${g.community && g.studio ? ` · ${esc(tr('by'))} ${esc(g.studio)}` : ''}</p></div>
      <a class="btn ghost news-cta" href="${gHref(g)}" aria-label="${esc(tr('Play now'))}: ${esc(g.title)}">${esc(tr('Play now'))}</a></article>`).join('')}
  </section>` : '';
    const duos = `<div class="duos">
    ${duo('duo-friends', tr('Play online with friends'), [tr('2 player games'), cHref('two-player'), 'two-player'], [tr('Online multiplayer'), cHref('multiplayer'), 'multiplayer'])}
    ${duo('duo-kids', tr('Games for the whole family'), [tr('Games for kids'), cHref('kids'), 'kids'], [tr('Casual games'), cHref('hypercasual'), 'hypercasual'])}
  </div>`;
    const heroTitle = esc(tr('The Top 10,000 Web Games, Ever.')).replace(/10[.,\s\u00a0\u202f]?000|1万/, m => `<span class="hero-num">${m === '1万' ? TOPN.replace(/,/g, '') : TOPN}</span>`);
    const nfmt = n => n.toLocaleString(LANG === 'en' ? 'en-US' : LANG);
    const newSince = days => all.filter(g => g.firstSeen && g.firstSeen > new Date(Date.parse(TODAY) - days * 864e5).toISOString().slice(0, 10)).length;
    const newWeek = newSince(7), newMonth = newSince(30);
    // Recommended game beside the headline (Marko 29.12.2026): hand-picked in data/recommended.json
    const recData = readJSON(path.join(ROOT, 'data/recommended.json'), { games: [] });
    const recs = recData.games.map(s => all.find(g => g.slug === s)).filter(g => g && gameOK(g));
    // The home cover rotates (Marko 29.12.2026): paid games only, labelled Sponsored
    const day0 = new Date().toISOString().slice(0, 10);
    // A gift Top spot (Marko 2.1.2027) holds the first slide only while no paid Top spot runs
    const topNow = (FEATURED.active || []).filter(x => x.package === 'top' && (x.from || '') <= day0 && x.until >= day0);
    const topGames = (topNow.some(x => !x.gift) ? topNow.filter(x => !x.gift) : topNow)
      .map(x => findPromoted(x.slug)).filter(g => g && gameOK(g));
    // Top of the home page, Prime Video layout (Marko 29.12.2026): a row of large cards with dots.
    // Order: paid Top spot, then the other sponsored games. Three fit on a wide screen.
    const pvCard = g => { const clip = (recData.clips || {})[g.slug]; const img = esc((clip && clip.image) || g.cover || g.thumb);
      const paid = topGames.includes(g) || sponGames.includes(g);
      const by = g.studio ? `${esc(tr('by'))} ${g.studioUrl ? `<a href="${esc(g.studioUrl)}" rel="${paid ? 'sponsored ' : ''}noopener" target="_blank">${esc(g.studio)}</a>` : esc(g.studio)}` : '';
      const video = clip && (clip.youtube || clip.file);
      const sale = OWN_SALE.find(o => o.slug === g.slug);
      return `<article${paid ? ` data-sp="${topGames.includes(g) ? 'top' : 'on'}"` : ''} class="pv-card${g.mobile ? '' : ' pv-desk'}${video ? ' pv-video' : ''}"><a class="pv-media" style="--t:url('${img}')"${clip && clip.youtube ? ` data-yt="${esc(clip.youtube)}" data-from="${clip.from}" data-to="${clip.to}"` : ''} href="${gHref(g)}" aria-label="${esc(g.title)}">${clip && clip.file ? `<video src="${u(clip.file)}" poster="${img}" preload="none" muted loop playsinline aria-label="${esc(g.title)}"></video>` : `<img src="${img}" alt="${esc(g.title)}" width="800" height="450" decoding="async">`}</a>
      ${sale ? `<b class="pv-price">${money(sale)}</b>` : ''}
      <div class="pv-meta"><div class="pv-txt"><p class="${paid ? 'pv-spon' : ''}">${esc(tr(paid ? 'Sponsored' : g.slug === JAM.winner?.slug ? 'Jam winner' : 'Recommended game'))}</p><h2><a href="${gHref(g)}">${esc(g.title)}</a></h2>${by ? `<small>${by}</small>` : ''}${sale?.tagline ? `<em class="pv-tag">${esc(sale.tagline)}</em>` : ''}</div><a class="btn pv-play" href="${gHref(g)}" aria-label="${esc(tr('Play now'))}: ${esc(g.title)}">\u25B6 ${esc(tr('Play'))}</a></div></article>`; };
    const paidGames = [...new Set([...topGames, ...sponGames])]; // every paid game is always shown
    const dayJ = new Date().toISOString().slice(0, 10), w = JAM.winner;
    const jamWin = w && w.from <= dayJ && w.until >= dayJ ? all.find(g => g.slug === w.slug && gameOK(g)) : null;
    const slides = [...(paidGames.length ? paidGames : recs), ...(jamWin && !paidGames.includes(jamWin) ? [jamWin] : [])]; // Marko 30.12.2026: sponsors only; our picks show while no slot is sold
    const pvTop = slides.length ? `<section class="pv-top"><div class="pv-track">${slides.map(pvCard).join('')}</div><nav class="pv-dots" aria-label="${esc(tr('Menu'))}"></nav></section>${ROTATE}` : '';
    // Today's 10 games (Marko 29.12.2026): a new set every day, picked in the browser from this pool; Boost, Month and Top spot games take turns in one labelled Sponsored place
    const t10Row = g => [gHref(g), small(g.thumb), g.title, g.mobile ? 1 : 0];
    const t10Spon = (FEATURED.active || []).filter(x => !x.gift && ['boost', 'month', 'top'].includes(x.package) && (x.from || '') <= day0 && x.until >= day0).map(x => findPromoted(x.slug)).filter(g => g && gameOK(g));
    const t10Pool = [...new Set([...top('hot', 40), ...all.filter(g => g.community && gameOK(g)).sort((x, y) => (y.firstSeen || '').localeCompare(x.firstSeen || '')).slice(0, 40)])].filter(g => !t10Spon.includes(g));
    const t10Data = { pool: t10Pool.map(t10Row), spon: t10Spon.map(t10Row), labels: { title: tr("Today's 10 games"), next: tr('Next game'), in: tr('New set in'), done: tr('All 10 played. New set tomorrow.'), spon: tr('Sponsored') } };
    const t10Html = `<section class="tenbox"><div><h2>${esc(tr("Today's 10 games"))}</h2><p>${esc(tr('Ten picks, one after another. A new set every day.'))}</p><a class="btn tenbox-start" href="${ur('/top-100/')}">\u25B6 ${esc(tr('Start'))}</a></div><div class="tenbox-art" aria-hidden="true"></div><script type="application/json" id="tenData">${JSON.stringify(t10Data).replace(/</g, '\\u003c')}</script></section>`;
    const forSale = all.filter(g => SHOP.items[g.slug]);
    const shopRow = HAS_SHOP ? `<section><h2><a href="${ur('/shop/')}">Games for sale</a></h2>${OWN_SALE.length ? `<div class="il-grid">${OWN_SALE.map(saleCard).join('')}</div>` : ''}<div class="grid">${forSale.slice(0, 6).map(g => card(g)).join('')}</div></section>` : '';
    // Banner for developers above News & Updates (Marko 29.12.2026)
    const devBox = `${LANG === 'en' ? sellBanner('h2', `${B}/sell/`) : ''}<section class="tenbox devbox"><div><h2>${esc(tr('Made a browser game?'))}</h2><p>${esc(tr('Submit it for free, or promote it at the top of our homepage.'))}</p><p class="devbox-cta"><a class="btn" href="${B}/featured/">\u25B6 ${esc(tr('Promote'))}</a> <a class="btn ghost" href="${B}/submit-game/">${esc(tr('Submit your game'))}</a>${LANG === 'en' ? ` <a class="btn ghost" href="${B}/sell/">Sell your game</a>` : ''}</p></div><svg class="card-ic" viewBox="0 0 84 84" aria-hidden="true"><defs><linearGradient id="cic" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d6f0ff"/><stop offset=".45" stop-color="#5cbcff"/><stop offset="1" stop-color="#1a7fe6"/></linearGradient></defs><circle cx="42" cy="42" r="30" fill="url(#cic)"/><path d="M42 58V28M29 40l13-13 13 13" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></section>`;
    const body = `<h1 class="sr-only">${heroTitle}</h1>${pvTop}
  ${sponHtml}
  ${bnNew}
  ${grid(newestOnSite(10))}
  ${t10Html}
  ${bnTop}
  <section class="row ranked"><div class="grid">${top100.map((g, i) => card(g).replace(/<\/a>$/, `<i class="bignum" aria-hidden="true">${i + 1}</i></a>`)).join('')}</div></section>
  <section class="trio trio-indie">${indieHead}${newestIndie}</section>
  ${adSlot('lead')}
  ${bnOwn}
  <section class="trio trio-ours" style="--own-cols:${Math.min(ours.length + (LANG === 'en' ? OWN_SALE.length : 0), 4)}">${[...(LANG === 'en' ? saleGames() : []), ...ours].map((g, i) => feat('own', `${esc(tr('Our game'))}`, g, LANG === 'en' ? (g.short || '') : (g.short || ''), `<a href="${ur('/our-games/')}">${esc(cfg.studio)}</a>`, i === 0)).join('')}</section>
  ${'' /* Our picks row (catalog game of day/week/month) removed from the homepage 19.12.2026, Marko: not needed next to Indie Spotlight */}
  ${bnIndie}
  ${bnIndie ? grid(indieHot) : ''}
  ${bnCats}
  <section class="row"><div class="cat-rows">${activeCats.filter(c => catOK(c.slug)).map(c => catRow(c)).join('\n')}</div></section>
  ${devBox}
  ${news}
  <section class="rnd" id="rnd"><div class="rnd-in"><b>\u{1F3B2} ${esc(tr('Play a random game'))}</b>
    <p>${esc(tr('Not sure what to play? Let us pick one for you.'))}</p>
    <button class="btn big" type="button" data-random>\u{1F500} ${esc(tr('Hit the button'))}</button></div>${adSlot('box')}</section>
  ${duos}
  ${(() => { const indie = all.filter(g => g.community).slice().sort((x, y) => (y.added || '').localeCompare(x.added || '')).slice(0, 12);
    return indie.length ? `<section class="row indie-row"><div class="row-h"><h2>${esc(tr('New from indie developers'))}</h2><a class="btn sg-cta" href="${ur('/submit-game/')}">📤 ${esc(tr('Made a game? Submit it free'))}</a></div><p class="indie-note">${esc(tr('Games sent to us by independent developers. Every one is played and checked by our team.'))} <a href="${ur('/publish-html5-game/')}">${esc(tr('Where to publish your HTML5 game'))} ›</a></p><div class="grid">${indie.map(g => card(g)).join('')}</div></section>` : ''; })()}
  <section class="row tagbox"><div class="tagbox-in"><b class="tagbox-h">${esc(tr('Top tags'))}</b>${topics.filter(t => catOK('topic:' + t.slug)).slice(0, 44).map(t => `<a class="tag" href="${tHref(t.slug)}"><i>${tagIcon(t.slug)}</i>${esc(((catTr('topic:' + t.slug) || {}).h1 || t.h1).replace(/ Games$/i, ''))}</a>`).join('')}<a class="tag tag-all" href="${ur('/tags/')}">${esc(tr('All tags'))}</a></div></section>
  ${SEARCHES.length >= 8 ? `<section class="row tagbox searchbox"><div class="tagbox-in"><b class="tagbox-h">🔍 ${esc(tr('Top searches'))}</b>${SEARCHES.slice(0, 22).map(x => `<a class="tag" href="${u('/search/')}?q=${encodeURIComponent(x.q)}"><i>🔎</i>${esc(x.q)}</a>`).join('')}</div></section>` : ''}
  <section class="seo-text about-site">
    <div class="as-head"><div><h2>${esc(tr('Play free online games on'))} ${esc(cfg.name)}</h2><p class="as-sub">${esc(tr('Hand-picked browser games you can play instantly. No downloads, no sign-up.'))}</p></div></div>
    <div class="as-cols">
      <div class="as-c" style="--ico:url(${ur('/assets/')}ico/gamepad.svg)"><h3>${roundedCount.toLocaleString('en-US')}+ ${esc(tr('free games, in one place'))}</h3><p>${esc(cfg.name)} ${esc(tr('is a curated collection of free HTML5 and WebGL games that run straight in your browser, on a computer, a tablet or a phone. There is nothing to install and no account to make: you click a game and it starts.'))} ${esc(tr('Making games?'))} <a href="${ur('/submit-game/')}">${esc(tr('Submit yours for free.'))}</a></p></div>
      <div class="as-c" style="--ico:url(${ur('/assets/')}ico/compass.svg)"><h3>${esc(tr('Every kind of game'))}</h3><p>${activeCats.slice(0, 8).map(c => `<a href="${cHref(c.slug)}">${esc((catTr(c.slug) || {}).name || c.name)}</a>`).join(', ')} ${esc(tr('and more, plus themed collections like'))} ${topics.slice(0, 4).map(t => `<a href="${tHref(t.slug)}">${esc(((catTr('topic:' + t.slug) || {}).h1 || t.h1).replace(/ Games$/i, ''))}</a>`).join(', ')}. ${esc(tr('Browse the full list on the'))} <a href="${ur('/tags/')}">${esc(tr('tags page'))}</a>.</p></div>
      <div class="as-c" style="--ico:url(${ur('/assets/')}ico/stopwatch.svg)"><h3>${esc(tr('New games every day'))}</h3><p>${esc(tr('The catalogue refreshes itself daily from our distribution partners, and independent developers send us games directly. Everything new lands on the'))} <a href="${u('/new/')}">${esc(tr('New games'))}</a> ${esc(tr('page, and the busiest titles end up in'))} <a href="${ur('/top-100/')}">Top 100</a>.</p></div>
      <div class="as-c" style="--ico:url(${ur('/assets/')}ico/house.svg)"><h3>${esc(tr('Made by a real studio'))}</h3><p>${esc(tr('The site is run by'))} ${esc(cfg.studio)} (<a href="${ur('/about/')}" rel="author">Marko Plav\u0161i\u0107</a>), ${esc(tr('an escape room and game studio from Novi Sad, Serbia. We build our own games too'))} &mdash; <a href="${ur('/our-games/')}">${ours.map(o => esc(o.title)).join(', ')}</a> &mdash; ${esc(tr('and our team plays every developer game we publish.'))}${LANG === 'en' ? ` <q>I have been designing escape rooms since 2016 and I have been a gamer my whole life, which is the real reason this site exists.</q> &mdash; <a href="${ur('/about/')}">Marko</a>` : ''}</p></div>
      <div class="as-c" style="--ico:url(${ur('/assets/')}ico/lock.svg)"><h3>${esc(tr('Are the games safe?'))}</h3><p>${esc(tr('We only publish family-friendly games: no adult content, no gambling, no hate. Games for younger players sit in'))} <a href="${cHref('kids')}">${esc(tr('Kids'))}</a>. ${esc(tr('Short ads inside the games are what keeps everything free. More answers on the'))} <a href="${ur('/faq/')}">FAQ</a>.</p></div>
      <div class="as-c" style="--ico:url(${ur('/assets/')}ico/upload.svg)"><h3>${esc(tr('Made a game?'))}</h3><p>${esc(tr('Send it to us: free, non-exclusive, your own build stays on your own server, and your page credits you and links back.'))} <a href="${ur('/submit-game/')}">${esc(tr('Submit your game'))}</a> ${esc(tr('or read our guide on'))} <a href="${ur('/publish-html5-game/')}">${esc(tr('where to publish an HTML5 game'))}</a>.</p></div>
    </div>
    <p class="share-row"><a href="https://x.com/intent/tweet?url=https%3A%2F%2Filovewebgames.com%2F" target="_blank" rel="noopener">Share on X</a> <a href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Filovewebgames.com%2F" target="_blank" rel="noopener">Share on Facebook</a> <a href="https://www.reddit.com/submit?url=https%3A%2F%2Filovewebgames.com%2F" target="_blank" rel="noopener">Share on Reddit</a> <a href="https://wa.me/?text=https%3A%2F%2Filovewebgames.com%2F" target="_blank" rel="noopener">Share on WhatsApp</a> <a href="https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Filovewebgames.com%2F" target="_blank" rel="noopener">Share on LinkedIn</a></p>
  </section>`;
    write('index.html', layout({
      title: `${cfg.name} — ${tr('Free Online Games, Play Instantly')}`,
      desc: `${tr('Play {n}+').replace('{n}', roundedCount.toLocaleString({ de: 'de-DE', es: 'es-ES', fr: 'fr-FR', pt: 'pt-BR', zh: 'zh-CN' }[LANG] || 'en'))} ${tr('free web games instantly: action, puzzle, racing, 2 player and more. No download, no sign-up. Made a game? Submit it free.')}`,
      canonical: abs('/'), body: noEmoji(body), bodyClass: XMAS ? 'home xmas' : 'home', ads: true, // the first pictures on screen: the sponsored games, or our own top game while no slot is sold
      preload: (sponGames.length ? [] : ours.slice(0, 1)).map(g => small(g.cover || g.thumb)), altPath: '/', altLangs: LANGS.filter(l => Object.keys(UI[l.code] || {}).length >= 20).map(l => l.code),
      jsonld: [{ '@context': 'https://schema.org', '@type': 'Person', '@id': 'https://ilovewebgames.com/about/#marko', name: 'Marko Plav\u0161i\u0107', url: abs('/about/'), jobTitle: 'Founder of I Love Web Games and Door 404',
          worksFor: { '@id': abs('/#organization') }, sameAs: ['https://www.linkedin.com/in/marko-plav%C5%A1i%C4%87-6629709b/', 'https://plavans.itch.io'] },
        { '@context': 'https://schema.org', '@type': 'WebSite', name: cfg.name, alternateName: cfg.name.replace(/\s+/g, ''), url: abs('/'), potentialAction: { '@type': 'SearchAction', target: abs('/search/') + '?q={search_term_string}', 'query-input': 'required name=search_term_string' } },
        { '@context': 'https://schema.org', '@type': 'Organization', '@id': abs('/#organization'), name: cfg.name, alternateName: cfg.shortName, url: abs('/'),
          logo: { '@type': 'ImageObject', url: abs('/assets/icon-512.png'), width: 512, height: 512 }, image: ABS + '/assets/og-v10.png',
          description: `${cfg.name} is a free HTML5 game portal with ${roundedCount.toLocaleString('en-US')}+ browser games you can play instantly on desktop and mobile, with no downloads and no sign-up.`,
          slogan: cfg.slogan, email: cfg.contactEmail,
          contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: cfg.contactEmail, availableLanguage: ['English'] },
          foundingDate: '2026', areaServed: 'Worldwide',
          sameAs: ['https://www.youtube.com/@ILoveWebGames', 'https://x.com/ILoveWebGames', 'https://plavans.itch.io', 'https://www.escaperoom.co.rs/', 'https://ballsofglory.app'],
          founder: { '@type': 'Person', '@id': 'https://ilovewebgames.com/about/#marko', url: 'https://ilovewebgames.com/about/', name: 'Marko Plav\u0161i\u0107', jobTitle: 'Game designer and escape room owner',
            description: 'Owner of Door 404 escape room in Novi Sad since 2016; graduate engineer in entrepreneurial management; designs escape games and publishes Android and web games.',
            sameAs: ['https://www.linkedin.com/in/marko-plav%C5%A1i%C4%87-6629709b/', 'https://plavans.itch.io'] },
          parentOrganization: { '@type': 'Organization', name: cfg.studio, url: 'https://www.escaperoom.co.rs/', address: { '@type': 'PostalAddress', addressLocality: 'Novi Sad', addressCountry: 'RS' } } }],
    }));
    addUrl('/', 1.0);
  }

  // LIST PAGES (category, popular, new, all)
  function listPages(basePath, list, { title, h1, intro, desc, altPath = null, altLangs = null, guide = null, articles = [], introLink = '', sponsorCat = null, ads = true, sponAll = false }) {
    const size = cfg.gridPageSize;
    const pages = Math.max(1, Math.ceil(list.length / size));
    for (let p = 1; p <= pages; p++) {
      // New and All games carry every paid game, whether or not it is in that list (Marko 1.1.2027: ENVARA and BWA were missing on New)
      const paid = sponAll ? (FEATURED.active || []).filter(x => !x.gift && (x.from || '') <= TODAY && x.until >= TODAY).map(x => findPromoted(x.slug)).filter(g => g && gameOK(g)) : list.filter(g => SPON_NOW.has(g.slug));
      const spon = p === 1 ? paid : [];
      const slice = p === 1 && spon.length ? [...spon, ...list.filter(g => !spon.some(x => x.slug === g.slug)).slice(0, size - spon.length)] : list.slice((p - 1) * size, p * size);
      const pagePath = p === 1 ? basePath : `${basePath}${p}/`;
      const body = `<nav class="crumbs"><a href="${u('/')}">${esc(tr('Home'))}</a> › <span>${esc(h1)}</span></nav>
  <header class="page-h"><h1>${esc(h1)}${p > 1 ? ` — ${tr('page')} ${p}` : ''}</h1>${p === 1 ? `${guide ? `<p class="cat-lead">${esc(guide.lead)}</p>` : ''}<p>${esc(intro)}</p>${introLink}` : ''}</header>${ads ? adSlot('lead') : ''}${p === 1 && sponsorCat ? catSponBanner(sponsorCat) : ''}
  <div class="grid">${(ads ? midAd : x => x)(slice.map((g, i) => spon.some(x => x.slug === g.slug) ? cardSpon(g) : card(g, i < 8))).join('')}</div>${spon.length ? ROTATE : ''}
  ${pager(u(basePath), p, pages)}${p === 1 && guide ? `
  <section class="topic-guide">
    <h2>${esc(tr('Most played'))}: ${esc(h1)}</h2>
    <ul class="picks">${guide.picks.map(g => `<li><a href="${gHref(g)}">${esc(g.title)}</a>${g.short ? ` — ${esc(trunc(g.short, 110))}` : ''}</li>`).join('')}</ul>
    <h2>${esc(tr('FAQ'))}</h2>${guide.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}
  </section>` : ''}${p === 1 && articles.length ? `
  <section class="topic-guide"><h2>Guides</h2><ul class="picks">${articles.map(([s, o]) => `<li><a href="${ur(`/guides/${s}/`)}">${esc(o.title)}</a></li>`).join('')}</ul></section>` : ''}`;
      write(path.join(pagePath, 'index.html'), layout({
        title: p === 1 ? title : `${h1} — ${tr('Page')} ${p} | ${cfg.name}`,
        desc: p === 1 ? desc : `${tr('Page')} ${p}: ${desc}`, canonical: abs(pagePath), body, // banners are in the body
        ...(p === 1 && altPath ? { altPath, altLangs } : {}),
        jsonld: [crumbs([[tr('Home'), abs('/')], [h1, abs(basePath)]]),
          { '@context': 'https://schema.org', '@type': 'CollectionPage', name: h1, url: abs(pagePath),
            mainEntity: { '@type': 'ItemList', numberOfItems: Math.min(slice.length, 20), itemListElement: slice.slice(0, 20).map((g, i) => ({ '@type': 'ListItem', position: (p - 1) * size + i + 1, url: abs(`/games/${g.slug}/`), name: g.title })) } },
          ...(p === 1 && guide ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: guide.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] : [])],
      }));
      if (p === 1) addUrl(pagePath, 0.8);
    }
  }
  const topicH1s = new Set(topics.filter(t => !t.into).map(t => String(t.h1).toLowerCase()));
  for (const c of activeCats) {
    if (!catOK(c.slug)) continue;
    listPages(`/c/${c.slug}/`, byCat[c.slug], {
      sponsorCat: c.slug, ads: c.slug !== 'kids',
      // a collection page (/kids-games/) can carry the same h1 as the category (/c/kids/): the game count keeps the two titles apart
      title: `${(catTr(c.slug) || {}).h1 || c.h1}${topicH1s.has(String(c.h1).toLowerCase()) ? ` (${byCat[c.slug].length}+)` : ''} — ${tr('Play Free Online')} | ${cfg.name}`,
      h1: (catTr(c.slug) || {}).h1 || c.h1, intro: catIntro(c.slug),
      desc: trunc(`${tr('Play')} ${byCat[c.slug].length}+ ${tr('free')} ${((catTr(c.slug) || {}).h1 || c.h1).toLowerCase()} ${tr('online.')} ${catIntro(c.slug)}`, 158),
      articles: LANG === 'en' ? topics.filter(t => t.into === c.slug).flatMap(t => artsOf(t.slug)) : [],
      altPath: `/c/${c.slug}/`, altLangs: LANGS.filter(l => (CATTR[l.code] || {})[c.slug]).map(l => l.code),
      guide: (LANG === 'en' ? CAT_GUIDES[c.slug] : (catTr(c.slug) || {}).guide) ? { lead: (LANG === 'en' ? CAT_GUIDES[c.slug] : catTr(c.slug).guide).lead.replace('{n}', (Math.floor(byCat[c.slug].length / 10) * 10 || byCat[c.slug].length).toLocaleString(LANG === 'en' ? 'en-US' : LANG)), faq: (LANG === 'en' ? CAT_GUIDES[c.slug] : catTr(c.slug).guide).faq,
        picks: byCat[c.slug].filter(g => !g.own && !g.community && Number.isFinite(g.r?.most)).sort((a, b) => a.r.most - b.r.most).slice(0, 6) } : null,
    });
  }
  // Marko 31.12.2026: the Most played pages are gone, the Top 100 replaces them
  for (const p of ['popular', ...[2, 3, 4, 5, 6, 7].map(n => `popular/${n}`)]) write(`${p}/index.html`, `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><title>Top 100 | ${esc(cfg.name)}</title><link rel="canonical" href="${abs('/top-100/')}"><meta http-equiv="refresh" content="0;url=${ur('/top-100/')}"></head><body><a href="${ur('/top-100/')}">Top 100 indie web games</a></body></html>`);
  const trending = all.filter(g => g.community && gameOK(g) && PLAY_7[g.slug]).sort((a, b) => PLAY_7[b.slug] - PLAY_7[a.slug] || a.title.localeCompare(b.title)).slice(0, 48);
  listPages('/trending/', trending, { title: `Trending Indie Games This Week | ${cfg.name}`, h1: tr('Trending'), intro: tr('Indie games played the most in the last 7 days'), desc: `The indie browser games played the most on ${cfg.name} in the last 7 days. Free, no download.` });
  listPages('/new/', newestOnSite(192), { sponAll: true, altPath: '/new/', altLangs: uiLangs(), title: `${tr('New Free Online Games')} | ${cfg.name}`, h1: tr('New games'), intro: tr('Fresh games added to the collection. Check back daily.'), introLink: `<p class="new-indie-link">${esc(tr('Only games from independent developers'))} → <a href="${ur('/indie-games/')}">${esc(tr('New indie games'))}</a></p>`, desc: tr('Brand new free online games, added every day. Play instantly on PC and mobile.') });
  listPages('/all/', [...all].sort((a, b) => a.title.localeCompare(b.title)), { sponAll: true, altPath: '/all/', altLangs: uiLangs(), title: `${tr('All Games A–Z')} | ${cfg.name}`, h1: tr('All games A–Z'), intro: `${tr('Every game on')} ${cfg.name}, ${tr('sorted alphabetically.')}`, desc: `${tr('Browse all')} ${all.length} ${tr('free online games on')} ${cfg.name} ${tr('from A to Z.')}` });
  write('categories/index.html', layout({
    title: `${tr('Browse by category')} | ${cfg.name}`, desc: `${tr('Browse by category')}: ${activeCats.filter(c => catOK(c.slug)).slice(0, 8).map(c => (catTr(c.slug) || {}).name || c.name).join(', ')}. ${tr('Play Free Online')}.`,
    canonical: abs('/categories/'), bodyClass: 'cats-page', altPath: '/categories/', altLangs: uiLangs(),
    body: `<nav class="crumbs"><a href="${u('/')}">${esc(tr('Home'))}</a> › <span>${esc(tr('Categories'))}</span></nav>
  <header class="page-h"><h1>${esc(tr('Categories'))}</h1></header>
  <section class="row cat-grid-wrap"><div class="cat-grid">${activeCats.filter(c => catOK(c.slug)).map(c => catTile(c)).join('')}</div></section>`,
    jsonld: [crumbs([[tr('Home'), abs('/')], [tr('Categories'), abs('/categories/')]])],
  }));
  addUrl('/categories/', 0.7);

  // TOPIC PAGES
  const slugSet = new Set(all.map(g => g.slug));
  const topicOf = new Map();
  for (const t of topics) for (const g of t.list) if (!topicOf.has(g.id)) topicOf.set(g.id, t);
  // every collection a game belongs to (not just the first), and tag -> collection, for internal links
  const topicsOf = new Map();
  const isKid = g => g.cats.all.includes('kids') || (topicsOf.get(g.id) || []).some(t => KID_TOPICS.has(t.slug));
  for (const t of topics) for (const g of t.list) { const a = topicsOf.get(g.id); if (a) { if (a.length < 3) a.push(t); } else topicsOf.set(g.id, [t]); }
  const tagTopics = topics.filter(t => t.match).map(t => ({ t, re: new RegExp('(^|[^a-z0-9])(' + t.match + ')(?=$|[^a-z0-9])', 'i') }));
  // guides may carry one in-text link written as [[collection-slug|natural anchor words]]: a link when that collection page
  // exists in this language, plain words otherwise
  const topicBySlug = new Map(topics.map(t => [t.slug, t]));
  const unmark = s => String(s || '').replace(/\[\[[a-z0-9-]+\|([^\]]+)\]\]/g, '$1');
  const linkMarks = s => esc(String(s || '')).replace(/\[\[([a-z0-9-]+)\|([^\]]+)\]\]/g, (m, slug, words) =>
    topicBySlug.has(slug) && catOK('topic:' + slug) ? `<a href="${tHref(slug)}">${words}</a>` : words);
  const topicForTag = (tag, g) => (tagTopics.find(x => x.re.test(tag) || x.re.test(g.title)) || {}).t;
  for (const t of topics) {
    if (!catOK('topic:' + t.slug)) continue;
    if (t.into) {
      const to = cHref(t.into), full = ABS + to.slice(B.length);
      write(`${t.slug}/index.html`, `<!doctype html>\n<html lang="${LANG}"><head><meta charset="utf-8"><title>${esc(t.h1)} | ${esc(cfg.name)}</title><link rel="canonical" href="${esc(full)}"><meta http-equiv="refresh" content="0; url=${esc(to)}"></head><body><p><a href="${esc(to)}">${esc(t.h1)}</a></p></body></html>\n`);
      continue;
    }
    const TT = catTr('topic:' + t.slug) || {};
    const TG0 = LANG === 'en' ? TGUIDES[t.slug] : ((catTr('topic:' + t.slug) || {}).guide || null);
    // Picks whose game was retired are topped up from the collection itself, so the FAQ block never silently disappears (18.12.2026)
    const TG = TG0 ? (() => { const own = t.only && new Set(t.only), picks = (TG0.picks || []).filter(p => slugSet.has(p.slug) && (!own || own.has(p.slug)));
      for (const g of t.list) { if (picks.length >= 3) break; const ln = String((LANG !== 'en' && (tgame(g) || {}).description) || g.short || g.description || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').trim().split(/(?<=\.)\s/)[0].slice(0, 160); if (!picks.some(p => p.slug === g.slug) && ln) picks.push({ slug: g.slug, title: g.title, line: ln }); }
      return picks.length >= 3 && (TG0.faq || []).length ? { ...TG0, picks } : null; })() : null;
    const th1 = TT.h1 || t.h1, tkw = TT.kw || t.kw;
    const tintro = Array.isArray(TT.intro) ? TT.intro : (typeof TT.intro === 'string' ? [TT.intro] : t.intro);
    const others = topics.filter(o => o.slug !== t.slug && !o.into).slice(0, 12);
    const tAds = !KID_TOPICS.has(t.slug);
    const body = `<nav class="crumbs"><a href="${u('/')}">${esc(tr('Home'))}</a> › <span>${esc(th1)}</span></nav>
  <header class="page-h"><h1>${esc(th1)}</h1>${tintro.map(p => `<p>${esc(p)}</p>`).join('')}</header>
  ${tAds ? adSlot('lead') : ''}
  ${t.promo && LANG === 'en' ? `<section class="topic-guide topic-promo">${t.promo}</section>` : ''}
  <div class="grid">${(tAds ? midAd : x => x)(t.list.map((g, i) => card(g, i < 8))).join('')}</div>
  ${TG ? `<section class="topic-guide">
    <h2>${esc(tr('Where to start'))}</h2>
    <ul class="picks">${TG.picks.map(p => `<li><a href="${gHref({ slug: p.slug })}">${esc(p.title)}</a> — ${esc(p.line)}</li>`).join('')}</ul>
    <h2>${esc(tr('FAQ'))}</h2>${TG.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}
  </section>` : ''}
  ${t.tips && LANG === 'en' ? `<section class="topic-guide"><h2>${esc(t.tips.h2)}</h2><ul class="picks">${t.tips.items.map(([b, x]) => `<li><strong>${esc(b)}</strong> ${esc(x)}</li>`).join('')}</ul></section>` : ''}
  ${LANG === 'en' && artsOf(t.slug).length ? `<section class="topic-guide"><h2>Guides</h2><ul class="picks">${artsOf(t.slug).map(([s, o]) => `<li><a href="${ur(`/guides/${s}/`)}">${esc(o.title)}</a></li>`).join('')}</ul></section>` : ''}
  <section class="row" style="margin-top:28px"><div class="row-h"><h2>${esc(tr('More collections'))}</h2></div><p class="chips">${others.map(o => `<a class="chip" href="${tHref(o.slug)}">${esc((catTr('topic:' + o.slug) || {}).h1 || o.h1)}</a>`).join('')}</p></section>`;
    write(`${t.slug}/index.html`, layout({
      title: (LANG === 'en' && t.title) ? `${t.title} | ${cfg.name}` : `${th1} — ${tr('Play Free Online')} | ${cfg.name}`,
      desc: trunc(`${t.list.length}+ ${tr('free')} ${tkw}. ${tintro[0]}`, 158), canonical: abs(`/${t.slug}/`), body, // banners are in the body
      altPath: `/${t.slug}/`, altLangs: LANGS.filter(l => (CATTR[l.code] || {})['topic:' + t.slug]).map(l => l.code),
      jsonld: [crumbs([[tr('Home'), abs('/')], [th1, abs(`/${t.slug}/`)]]),
        ...(TG && TG.faq.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: TG.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] : []),
        { '@context': 'https://schema.org', '@type': 'CollectionPage', name: th1, url: abs(`/${t.slug}/`), description: tintro[0],
          mainEntity: { '@type': 'ItemList', numberOfItems: Math.min(t.list.length, 20), itemListElement: t.list.slice(0, 20).map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(`/games/${g.slug}/`), name: g.title })) } }],
    }));
    addUrl(`/${t.slug}/`, 0.8);
  }

  // GAME PAGES
  const catIndex = Object.fromEntries(Object.entries(byCat).map(([k, v]) => [k, new Map(v.map((g, i) => [g.id, i]))]));
  for (const g of all) {
    if (!gameOK(g)) continue;
    const main = CAT_BY[g.cats.main] || CATS[0];
    const pool = byCat[main.slug];
    const idx = catIndex[main.slug].get(g.id) ?? 0;
    // rank by shared tags and categories; ties keep the category's own order
    const myTags = new Set(g.tags.map(t => t.toLowerCase())), myCats = new Set(g.cats.all);
    const score = s => { let n = 0; for (const t of s.tags) if (myTags.has(t.toLowerCase())) n += 3; for (const c of s.cats.all) if (myCats.has(c)) n += 2; return n; };
    const similar = pool.filter(s => s.id !== g.id).map((s, i) => ({ s, n: score(s), i })).sort((x, y) => y.n - x.n || x.i - y.i).map(x => x.s).slice(0, 12);
    if (similar.length < 12) { // thin category: pull the closest games from the rest of the site
      const have = new Set([g.id, ...similar.map(s => s.id)]);
      for (const x of all.filter(s => !have.has(s.id) && gameOK(s)).map((s, i) => ({ s, n: score(s), i })).filter(x => x.n > 0).sort((x, y) => y.n - x.n || x.i - y.i)) { if (similar.length >= 12) break; similar.push(x.s); }
      for (let k = 1; similar.length < 12 && k < pool.length; k++) { const s = pool[(idx + k) % pool.length]; if (s.id !== g.id && !similar.includes(s)) similar.push(s); }
    }
    if (!g.own && ours.length) similar.splice(1, 0, ours.find(o => o.cats.main === g.cats.main) || ours[0]);
    const sim = similar.slice(0, 12);

    const portrait = g.h > g.w * 1.05;
    const pageUrl = abs(`/games/${g.slug}/`);
    // pages with a guide get a more specific snippet (the guide intro) and a title that promises tips, which app-store results do not offer
    const GD = g.approvedOnly ? null : (tgame(g) || {}).guide || (LANG === 'en' ? GUIDES[g.slug] : null);
    const gdesc = gDesc(g), ginstr = gInstr(g);
    const SEO = LANG === 'en' ? SEO_TITLES[g.slug] : null;
    const desc = SEO && SEO.desc ? SEO.desc : trunc(`${tr('Play')} ${g.title} ${tr('online for free.')} ${GD && GD.intro ? unmark(GD.intro) + " " : ""}${gdesc}`, 158);
    // A name over 45 characters pushes the translated part out of the title (cut at 65 in layout), which leaves
    // the same title in every language: there the name is shortened and the short translated ending kept.
    const longTail = tr('Play Online for Free');
    const longName = LANG !== 'en' && g.title.length > 45;
    const pageTitle = SEO && SEO.title ? `${SEO.title} | ${cfg.name}` : longName ? `${g.title.slice(0, 61 - longTail.length).replace(/\s+\S*$/, '').replace(/[\s:,&–—-]+$/, '')}… — ${longTail}` : GD ? `${g.title} — ${tr('Play Free Online, Tips & FAQ')} | ${cfg.name}` : `${g.title} — ${tr('Play Online for Free')} | ${cfg.name}`;
    const tps = (topicsOf.get(g.id) || []).filter(t => catOK('topic:' + t.slug));
    const gAds = !g.noAds && !isKid(g);
    // One chip per page: a topic folded into a category (e.g. "Games for Kids" → /c/kids/) or a tag
    // pointing at a page already linked (tag "3D" → /c/3d/) would repeat that chip, so it is left out.
    const hrefSeen = new Set();
    const chipOnce = (href, label, cls = 'chip') => { if (hrefSeen.has(href)) return ''; hrefSeen.add(href); return `<a class="${cls}" href="${href}">${esc(label)}</a>`; };
    const catLinks = tps.map(tp => chipOnce(tHref(tp.slug), (catTr('topic:' + tp.slug) || {}).h1 || tp.h1)).join('') + g.cats.all.filter(c => CAT_BY[c]).map(c => chipOnce(cHref(c), (catTr(c) || {}).name || CAT_BY[c].name)).join('');
    const tagSeen = new Set(tps.map(t => t.slug));
    const tagText = g.tags.slice(0, 8).map(t => { const tt = topicForTag(t, g);
      if (tt && catOK('topic:' + tt.slug) && !tagSeen.has(tt.slug)) { tagSeen.add(tt.slug); return chipOnce(tHref(tt.slug), t, 'chip ghost'); }
      return `<span class="chip ghost">${esc(t)}</span>`; }).join('');
    const body = `<nav class="crumbs"><a href="${u('/')}">${esc(tr('Home'))}</a> › <a href="${cHref(main.slug)}">${esc((catTr(main.slug) || {}).h1 || main.h1)}</a> › <span>${esc(g.title)}</span></nav>
  ${gAds ? `<div class="ad ad-rail" data-ad="rail"></div><div class="ad ad-top" data-ad="lead" data-dev="d"></div>` : ''}
  <section class="player card-player${portrait ? ' portrait' : ''}" data-player data-orient="${g.own || g.orient === 'any' ? 'any' : portrait ? 'portrait' : 'landscape'}"${g.community ? ' data-scroll="1"' : ''} data-src="${esc(g.embed)}" data-id="${esc(g.slug)}" data-title="${esc(g.title)}" data-thumb="${esc(g.thumb)}" style="--ar:${g.w}/${g.h}">
    <div class="stage">
      <div class="stage-ui">
        <div class="pc-media game">
          <img class="pc-back" src="${esc(small(g.thumb, true))}" alt="" aria-hidden="true">
          <img class="pc-cover" src="${esc(g.pageCover || big(g.thumb))}" alt="${esc(g.title)}" width="512" height="384" fetchpriority="high">
          <button class="pc-play" type="button" data-play>${esc(tr('Play now'))} <span aria-hidden="true">\u25B6</span></button>
          <div class="bh-icons pc-acts">
            <span class="vote" data-vote data-slug="${esc(g.slug)}"><button class="icon up" data-up aria-label="${esc(tr('Like'))}" title="${esc(tr('Like'))}"><i class="ic ic-h-heart" aria-hidden="true"></i><em>${esc(tr('Like'))}</em><b${(VOTES[g.slug] || {}).up ? '' : ' hidden'}>${(VOTES[g.slug] || {}).up || 0}</b></button></span>
            <button class="icon" data-share aria-label="${esc(tr('Share'))}" title="${esc(tr('Share'))}"><i class="ic ic-h-share" aria-hidden="true"></i><em>${esc(tr('Share'))}</em></button>${ginstr ? `
            <a class="icon" href="#about"><i class="ic ic-h-book" aria-hidden="true"></i><em>${esc(tr('How to play'))}</em></a>` : ''}
            <button class="icon" data-like aria-label="${esc(tr('Bookmark'))}" title="${esc(tr('Add to favorites'))}"><i class="ic ic-h-mark" aria-hidden="true"></i><em>${esc(tr('Bookmark'))}</em></button>
          </div>
        </div>
        <div class="pc-info">
          <p class="pc-chips"><span>${esc((catTr(main.slug) || {}).name || main.name)}</span><span>${esc(g.mobile ? tr('Phone and computer') : tr('Best on computer'))}</span><span>${esc(tr('Free'))}</span></p>
          <h1>${esc(g.title)}</h1>${g.studio ? `
          <p class="pc-by">${esc(g.community ? tr('Indie game by') : tr('Developer'))} ${g.community && slugify(g.studio) ? `<a href="${ur('/studio/' + slugify(g.studio) + '/')}">${esc(g.studio)}</a>` : esc(g.studio)}</p>` : ''}
          <p class="pc-desc">${esc(lead(gdesc, 220))}</p>${SHOP.items[g.slug] ? `
          <p class="pc-buy"><a class="btn big" data-buy="${esc(g.slug)}" href="${esc(buyLink(g.slug, g.title))}" rel="noopener" target="_blank">Buy Now &mdash; ${priceTag(g.slug, priceHtml(g.slug))}</a><img class="pay-marks" src="https://www.paypalobjects.com/webstatic/mktg/Logo/AM_mc_vs_ms_ae_UK.png" alt="PayPal, Visa, Mastercard, Maestro and American Express accepted" loading="lazy" decoding="async"><small>${saleUntil(g.slug)}PayPal or card. The download comes by email within 24 hours. <a href="${ur('/sell/')}">How selling works</a></small></p>` : ''}
          <p class="pc-meta">${esc(tr('No download'))} <i>\u2022</i> ${esc(tr('No sign-up'))}</p>
        </div>
      </div>
    </div>
    <div class="bar">
      <strong>${esc(g.title)}</strong>
      <span class="spacer"></span>
      <button class="icon" data-fs aria-label="${esc(tr('Full screen'))}" title="${esc(tr('Full screen'))}">⛶</button>
    </div>
  </section>
  <section class="play-next"><h2>${esc(tr('Play next'))}</h2>${LANG === 'en' ? `<p class="muted">More games you might enjoy</p>` : ''}<div class="grid next">${sim.slice(0, 6).map(s => card(s)).join('')}</div></section>${gAds ? `<div class="ad ad-lead" data-ad="lead" data-dev="m"></div>` : ''}
  <div class="game-cols">
    <article class="about" id="about">
      <h2>${LANG === 'en' ? 'About' : esc(tr('About (game)'))} ${esc(g.title)}</h2>
      ${(LANG === 'en' && REWRITES[g.slug] ? REWRITES[g.slug] : LANG === 'en' && g.paras && g.paras.length > 1 ? g.paras : [gdesc]).map(p => `<p>${esc(p)}</p>`).join('\n    ')}
      ${ginstr ? `<h2>${esc(tr('How to play'))}</h2><p>${esc(ginstr)}</p>` : ''}
      ${(g.screens || []).length ? `<h2>${esc(tr('Screenshots'))}</h2><div class="g-shots${g.approvedOnly ? ' whole' : ''}">${g.screens.slice(0, 6).map((s, i) => [s.src || s, s.alt || `${g.title} screenshot ${i + 1}`]).map(([src, alt]) => `<a href="${esc(src)}" target="_blank" rel="noopener"><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async"></a>`).join('')}</div>` : ''}
      ${PLAY_NOTES[g.slug] && !g.approvedOnly ? `<div class="g-note"><h2>${esc(tr('From playing it'))}</h2><p>${esc(PLAY_NOTES[g.slug])}</p><p class="g-note-by">&mdash; ${esc(cfg.name)}</p></div>` : ''}
      ${g.devNote ? `<div class="g-note g-dev"><h2>${esc(tr('From the developer'))}</h2><p>&ldquo;${esc(g.devNote)}&rdquo;</p><p class="g-note-by">&mdash; ${esc(g.studio || tr('the developer'))}</p></div>` : ''}
      ${GD ? `<h2>${esc(tr('Tips and tricks for'))} ${esc(g.title)}</h2>${GD.intro && GD.intro.includes('[[') ? `<p>${linkMarks(GD.intro)}</p>` : ''}<ul class="tips">${(GD.tips || []).map(t => `<li>${linkMarks(t)}</li>`).join('')}</ul>` : ''}
      <p class="chips">${catLinks}${tagText}</p>
      <h2>${esc(tr('Game info'))}</h2>
      <dl class="info">
        <dt>${esc(tr('Genre'))}</dt><dd>${g.cats.all.filter(c => CAT_BY[c]).slice(0, 4).map(c => esc((catTr(c) || {}).name || CAT_BY[c].name)).join(', ')}</dd>
        <dt>${esc(tr('Platform'))}</dt><dd>${esc(g.mobile ? tr('Web browser (PC, Mac, Android, iPhone, tablet)') : tr('Web browser — best on PC / Mac'))}</dd>
        ${g.status ? `<dt>Status</dt><dd>${esc(g.status)}</dd>` : ''}
        <dt>${esc(tr('Price'))}</dt><dd>${esc(tr('Free'))}</dd>
        <dt>${esc(tr('Screen'))}</dt><dd>${esc(portrait ? tr('Portrait — great on phones') : tr('Landscape'))}</dd>
        ${g.studio ? `<dt>${esc(tr('Developer'))}</dt><dd>${g.community && slugify(g.studio) ? `<a href="${ur('/studio/' + slugify(g.studio) + '/')}">${esc(g.studio)}</a>${g.studioUrl ? ` &middot; <a href="${esc(g.studioUrl)}" rel="noopener" target="_blank">${esc(tr('their site'))}</a>` : ''}` : (g.studioUrl ? `<a href="${esc(g.studioUrl)}" rel="noopener" target="_blank">${esc(g.studio)}</a>` : esc(g.studio))}</dd>` : ''}
        ${g.pgSlug ? `<dt>${esc(tr('Also on'))}</dt><dd><a href="https://playgama.com/game/${encodeURIComponent(g.pgSlug)}?clid=${encodeURIComponent(cfg.playgamaClid)}" rel="sponsored noopener" target="_blank">Playgama ↗</a></dd>` : ''}
      </dl>
      <p class="dev-cta">${esc(tr('Made a game like this?'))} <a href="${ur('/submit-game/')}">${esc(tr('Submit your HTML5 game'))}</a> ${esc(tr('— free, non-exclusive, and we link back to your site.'))}</p>
      ${g.community && LANG === 'en' ? `<p class="dev-own">Are you the developer of ${esc(g.title)}? <a href="${u('/badge/')}?game=${esc(g.slug)}" rel="nofollow">Get the badge for your own site</a> &mdash; the code is ready to paste and links to this page.</p>` : ''}
      ${g.own ? (() => { const code = `<iframe src="${abs(`/embed/${g.slug}/`)}" width="960" height="600" style="width:100%;max-width:960px;aspect-ratio:${portrait ? '9/16' : '16/10'};height:auto;border:0;border-radius:12px" allow="fullscreen; autoplay; gamepad" allowfullscreen loading="lazy" title="${esc(g.title)}"></iframe>\n<p><a href="${pageUrl}">Play ${esc(g.title)}</a> and more free games at <a href="${abs('/')}">I Love Web Games</a></p>`;
        return `<h2>${esc(tr('Embed this game'))}</h2><p>${esc(tr('Put this game on your own website or blog for free. Copy the code below and paste it into your page.'))}</p>
      <textarea class="embed-code" aria-label="${esc(tr('Embed code'))}" readonly rows="4" onclick="this.select()">${esc(code)}</textarea>
      <button class="btn ghost embed-copy" type="button" onclick="var t=this.previousElementSibling;t.select();navigator.clipboard&&navigator.clipboard.writeText(t.value);this.textContent='✓ ${esc(tr('Copied'))}'">📋 ${esc(tr('Copy code'))}</button>`; })() : ''}
      ${g.approvedOnly ? '' : `<h2>${esc(tr('FAQ'))}</h2>${GD ? (GD.faq || []).map(([q, a]) => `<h3>${esc(unmark(q))}</h3><p>${esc(unmark(a))}</p>`).join('') : ''}
      <h3>${esc(tr('Is this game free to play?'))}</h3><p>${esc(tr(g.community && !NETWORK_EMBED.test(g.embed) ? 'Yes. You can play it here for free.' : 'Yes. It is completely free here. The game is supported by short ads.'))}</p>
      <h3>${esc(tr('Can I play this game on my phone?'))}</h3><p>${g.mobile ? tr('Yes. It runs in the browser on Android phones, iPhones and tablets as well as on PC and Mac — tap “Play now” and the game opens full screen.') : `${esc(g.title)} is made for computers and plays best with a keyboard and mouse. For phones, check out our <a href="${u('/c/mobile/')}">mobile games</a>.`}</p>
      <h3>${esc(tr('Do I need to download or sign up?'))}</h3><p>${esc(tr('No. There is nothing to install and no account needed. The game loads instantly in your browser.'))}</p>`}
      <p class="muted">${g.own ? `Made by ${g.studioUrl ? `<a href="${esc(g.studioUrl)}" rel="noopener" target="_blank">${esc(g.studio)}</a>` : esc(g.studio)} — the team behind ${esc(cfg.name)}.${g.promo && LANG === 'en' ? ` ${g.promo}` : ''}` : `${esc(tr('Like this game? Try more'))} <a href="${cHref(main.slug)}">${esc(((catTr(main.slug) || {}).h1 || main.h1).toLowerCase())}</a> ${esc(tr('or browse our {a}Top 100 indie games{/a}.')).replace('{a}', `<a href="${ur('/top-100/')}">`).replace('{/a}', '</a>')}`}</p>
      ${gAds ? adSlot('native') : ''}
      ${(() => { const cs = COMMENTS[g.slug] || [];
        return `<section class="talk" id="comments">
        <h2>\u{1F4AC} ${esc(tr('Comments'))} <span class="talk-n">${cs.length ? `(${cs.length})` : ''}</span></h2>
        <form class="talk-form" data-comment data-slug="${esc(g.slug)}" data-hide="${(COMMENTS_HIDDEN[g.slug] || []).join(',')}">
          <input type="text" name="name" maxlength="24" placeholder="${esc(tr('Your name'))}" aria-label="${esc(tr('Your name'))}" required>
          <textarea name="body" maxlength="800" rows="3" placeholder="${esc(tr('What did you think of this game?'))}" aria-label="${esc(tr('Your comment'))}" required></textarea>
          <input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
          <div class="talk-send"><button class="btn" type="submit">${esc(tr('Post comment'))}</button>
          <span class="talk-note">${esc(tr('Your comment appears right away. No links, and keep it friendly: we remove anything that breaks this.'))}</span></div>
        </form>
        ${cs.length ? `<ol class="talk-list">${cs.map(c => `<li><div class="talk-h"><b>${esc(c.name)}</b><time datetime="${esc(String(c.created_at).slice(0, 10))}">${esc(String(c.created_at).slice(0, 10))}</time></div><p>${esc(c.body)}</p></li>`).join('')}</ol>`
          : `<p class="muted talk-empty">${esc(tr('No comments yet. Be the first to say something about this game.'))}</p>`}
      </section>`; })()}
    </article>
    <aside class="similar">${gAds ? adSlot('side') : ''}<h2>${esc(tr('Similar games'))}</h2><div class="grid small">${sim.map(s => card(s)).join('')}</div></aside>
  </div>`;
    const ld = {
      '@context': 'https://schema.org', '@type': 'VideoGame', name: g.title, url: pageUrl, image: g.thumb.startsWith('http') ? g.thumb : abs(g.thumb.slice(B.length)),
      description: trunc(gdesc, 300), ...((g.screens || []).length ? { screenshot: g.screens.slice(0, 6).map(x => x.src || x) } : {}), genre: g.cats.all.filter(c => CAT_BY[c]).map(c => CAT_BY[c].name), gamePlatform: ['Web browser', 'PC', 'Mobile'],
      applicationCategory: 'Game', operatingSystem: 'Any', ...(g.cats.all.includes('two-player') || g.cats.all.includes('multiplayer') ? { playMode: 'MultiPlayer' } : {}),
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', availability: 'https://schema.org/InStock' },
      ...(g.studio ? { author: { '@type': 'Organization', name: g.studio } } : {}),
    };
    // a feed game whose page still carries only the feed's own text (no guide yet) is the same page twenty other portals have:
    // keep it for players, but noindex it and leave it out of the sitemap until its guide exists, so Google only sees our own pages
    const thin = !g.own && !g.community && !GD;
    write(`games/${g.slug}/index.html`, layout({
      title: pageTitle, desc, canonical: pageUrl, body, bodyClass: 'game-page', preload: g.pageCover || big(g.thumb), noindex: thin,
      altPath: `/games/${g.slug}/`, altLangs: langsFor(g).map(l => l.code),
      ogImage: g.thumb.startsWith('http') ? g.thumb : abs(g.thumb.slice(B.length)),
      jsonld: [ld, crumbs([['Home', abs('/')], [main.h1, abs(`/c/${main.slug}/`)], [g.title, pageUrl]])],
    }));
    if (!thin) addUrl(`/games/${g.slug}/`, g.own ? 0.9 : 0.6, { img: g.thumb.startsWith('http') ? g.thumb : abs(g.thumb.slice(B.length)), title: g.title }, g.firstSeen);
  }
  // EMBED PAGES for our own games: what other sites put in their iframe (game + a small branded bar linking back to us)
  if (LANG === 'en') for (const g of ours) {
    const src = g.embed.startsWith('http') ? g.embed : g.embed;
    write(`embed/${g.slug}/index.html`, `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><link rel="canonical" href="${esc(abs(`/games/${g.slug}/`))}"><title>${esc(g.title)} | ${esc(cfg.name)}</title>
<style>html,body{margin:0;height:100%;background:#0f1720;font-family:system-ui,Arial,sans-serif}body{display:flex;flex-direction:column}iframe{flex:1;width:100%;border:0;display:block}.b{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 10px;background:#0f1720;color:#c9d4e0;font-size:13px}.b a{color:#fff;text-decoration:none;font-weight:700}.b a span{color:#5ab8ff}.b .m{color:#ffd23f;font-weight:700}</style></head>
<body><iframe sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-pointer-lock allow-modals allow-orientation-lock allow-presentation allow-downloads allow-storage-access-by-user-activation" src="${esc(src)}" allow="fullscreen; autoplay; gamepad" allowfullscreen title="${esc(g.title)}"></iframe>
<div class="b"><a href="${esc(abs(`/games/${g.slug}/`))}?utm_source=embed" target="_blank" rel="noopener">${esc(g.title)}</a><a class="m" href="${esc(abs('/'))}?utm_source=embed" target="_blank" rel="noopener">More free games at <span>♥</span> I Love Web Games ›</a></div></body></html>
`);
  }

  // SEARCH
  // every game that has a video, for the hover trailer on any card (Marko 1.1.2027)
  if (LANG === 'en') { const clips = readJSON(path.join(ROOT, 'data/recommended.json'), {}).clips || {}; const vids = {};
    for (const g of all) if (g.video) vids[g.slug] = g.video;
    for (const [slug, c] of Object.entries(clips)) if (c.file) vids[slug] = u(c.file); else if (c.youtube) vids[slug] = { yt: c.youtube, from: c.from, to: c.to };
    for (const o of OWN_SALE) if (o.video) vids[o.slug] = o.video;
    write('videos.json', JSON.stringify(vids)); }
  if (LANG === 'en') write('search.json', JSON.stringify(all.map(g => [g.slug, g.title, g.thumb, g.cats.main, g.tags.slice(0, 6).join(' '), g.studio || '', isKid(g) ? 1 : 0])));
  write('search/index.html', layout({
    title: `${tr('Search Games')} | ${cfg.name}`, desc: `${tr('Search')} ${all.length} ${tr('free online games.')}`, canonical: abs('/search/'), noindex: true,
    body: `<header class="page-h"><h1>${esc(tr('Search games'))}</h1></header><form class="search big" action="${u('/search/')}" role="search"><input type="search" name="q" placeholder="Type a game name or genre…" aria-label="Search" data-search-input autofocus></form><p class="muted" data-search-count></p><div class="grid" data-search-results></div>`,
  }));

}
for (const lang of ['en', ...LANGS.map(l => l.code)]) { LANG = lang; emitContent(); }
LANG = 'en';

// STATIC TEXT PAGES
// "Sell your game" banner (Marko 2.1.2027), same look as on I Love All Books
function sellBanner(h, to) { return `<section class="sellbn"><div><span class="sellbn-k">For developers</span><${h} class="sellbn-h">Sell your game.</${h}><p>Upload your game and keep <b>80%</b> of every sale after PayPal fees.</p><a class="sellbn-btn" href="${to}">Upload your game</a><small>Free listing • Paid via PayPal • You keep all rights</small></div><img src="${ur('/assets/sell-art.webp')}?v=${BUILD_ID}" width="880" height="590" loading="lazy" alt="A game on a laptop, tablet and phone"></section>`; }
const textPage = (slug, title, html, desc, jsonld = [], prio = 0.2, hero = null) => {
  // hero = { eyebrow, lead, cta } renders a coloured band carrying the h1 instead of a bare heading
  const head = hero && hero.banner
    ? hero.banner
    : hero && hero.lead
    ? `<header class="dev-hero">${hero.eyebrow ? `<span class="eyebrow">${esc(hero.eyebrow)}</span>` : ''}<h1>${esc(title)}</h1><p>${hero.lead}</p>${hero.cta ? `<div class="hero-cta">${hero.cta}</div>` : ''}${hero.art ? `<div class="hx-fan sq" aria-hidden="true">${hero.art.map(src => `<img src="${esc(src)}" alt="">`).join('')}</div>` : ''}${hero.ours ? `<div class="hx-fan ours">${hero.ours.map(([href, src, alt]) => `<a href="${href}"><img src="${esc(src)}" alt="${esc(alt)}" width="400" height="300"></a>`).join('')}</div>` : ''}</header>`
    : `<h1>${esc(title)}</h1>`;
  write(`${slug}/index.html`, layout({ title: `${(hero && hero.seoTitle) || title} | ${cfg.name}`, desc, canonical: abs(`/${slug}/`), body: `<article class="text${hero && hero.lead ? ' wide' : ''}">${head}${html}</article>`, jsonld, altTags: (hero && hero.altTags) || '' }));
  addUrl(`/${slug}/`, prio);
};
const today = new Date().toISOString().slice(0, 10);
const jamDay = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const jamCta = today < JAM.from ? `<span class="btn ghost">Entries open ${jamDay(JAM.from)}</span>` : today <= JAM.until ? `<a class="btn" href="${ur('/submit-game/')}?jam=${JAM.from.slice(0, 7)}">Enter your game</a>` : `<span class="btn ghost">Entries are closed</span>`;
textPage('jam', `Game Jam: ${JAM.theme}`, `<h2>Theme: ${esc(JAM.theme)}</h2>
<p>Make a browser game you can play with one button: one key, one mouse button or one tap. Any genre, any engine.</p>
<h2>Dates</h2>
<ul><li>Entries: ${jamDay(JAM.from)} to ${jamDay(JAM.until)}</li><li>Winner announced by ${jamDay(JAM.winnerBy)}</li></ul>
<h2>Prize</h2>
<p>The winning jam entry gets a slide in the large banner at the top of our homepage for 7 days, labelled Jam winner, and a post in our <a href="${ur('/news/')}">news</a>. The prize is for that game only, not for your other games.</p>
<h2>Rules</h2>
<ul><li>Entry is free.</li><li>The game is made for this jam, during the entry dates.</li><li>One entry per developer or team.</li><li>It runs in the browser: send a link or a ZIP through the <a href="${ur('/submit-game/')}">submit form</a>, opened from the button on this page. Only games sent that way count as entries.</li><li>The same standards as for every game on the site: we check it before it goes live, and not every game is accepted.</li><li>You keep all rights.</li><li>Our team plays every accepted entry and picks the winner.</li></ul>
<div class="dev-end"><p>Questions? Write to <a href="mailto:${cfg.contactEmail}">${cfg.contactEmail}</a>.</p>${jamCta}</div>`,
  'A free monthly browser game jam: make a one-button game in February 2027 and win a week at the top of our homepage.', [], 0.6,
  { eyebrow: 'Monthly game jam', lead: `One month, one theme: <strong>${esc(JAM.theme)}</strong>. Free to enter.`, cta: jamCta, seoTitle: `${JAM.theme} Game Jam, February 2027` });

// What a seller writes for the page (shop.json "info"): one card per filled field, new lines become paragraphs
const PAGE_INFO = [['about', 'About this game'], ['features', 'Key features'], ['included', 'What you get'], ['characters', 'Characters'], ['languages', 'Languages'], ['before', 'Before you play'], ['faq', 'Questions and answers'], ['note', 'Developer note']];
const piBody = (k, text) => {
  const lines = text.split('\n').filter(Boolean);
  if (k === 'features' || k === 'included') return `<ul>${lines.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  if (k === 'faq') return lines.map(t => { const i = t.indexOf('?') + 1; return i ? `<p><b>${esc(t.slice(0, i))}</b> ${esc(t.slice(i).trim())}</p>` : `<p>${esc(t)}</p>`; }).join('');
  return lines.map(t => `<p>${esc(t)}</p>`).join('');
};
const pageInfo = info => info ? `<div class="pi-grid">${PAGE_INFO.filter(([k]) => info[k]).map(([k, h]) => `<section class="pi pi-${k}"><h2>${h}</h2>${piBody(k, info[k])}</section>`).join('')}</div>` : '';
// The pages of our own games for sale (Marko 2.1.2027): a wide sharp banner with the price, then picture cards of one shape
const S_IMG = f => `${B}/assets/our/sale/${f}.webp`;
const saleCards = (cls, list) => `<div class="sp-cards ${cls}">${list.map(([img, title, text]) => `<figure class="sp-card"><div><img src="${S_IMG(img)}" alt="${esc(title)}" loading="lazy" decoding="async"></div><figcaption><b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ''}</figcaption></figure>`).join('')}</div>`;
for (const o of OWN_SALE) {
  const art = o.banner.length > 1
    ? `<div class="sp-art covers">${o.banner.map(f => `<img src="${S_IMG(f)}" alt="" width="900" height="1273">`).join('')}</div>`
    : `<div class="sp-art photo"><img src="${S_IMG(o.banner[0])}" alt="${esc(o.title)}"></div>`;
  write(`games/${o.slug}/index.html`, layout({ title: `${o.title} | ${cfg.name}`, desc: o.short, canonical: abs(`/games/${o.slug}/`), jsonld: [], body: `<article class="text wide sp">
<header class="sp-hero">${art}<div class="sp-in"><span class="eyebrow">${esc(o.eyebrow)}</span><h1>${esc(o.title)}</h1><p>${esc(o.short)}</p><ul class="sp-facts">${o.facts.map(([n, t]) => `<li><b>${esc(n)}</b> ${esc(t)}</li>`).join('')}</ul>${buyOwn(o)}<span class="sale-note">PayPal or card${ownUntil(o)}</span></div></header>
${o.video ? `<video class="sale-video" controls preload="none" playsinline poster="${esc(o.hero)}" src="${esc(o.video)}"></video>` : ''}
${o.sections.map(x => `<h2>${esc(x.title)}</h2>${saleCards(x.shape, x.cards)}`).join('')}
${pageInfo(o.info)}
<div class="pi-grid"><section class="pi pi-how"><h2>How you play</h2><p>${esc(o.how)}</p></section></div>
<div class="dev-end" id="buy"><p>${esc(o.delivery)}</p>${buyOwn(o)}</div></article>` }));
  addUrl(`/games/${o.slug}/`, 0.6);
}
textPage('our-games', 'Our Games', `<div class="sg-proof"><div><b>${ours.length + OWN_SALE.length}</b><span>games made by us</span></div><div><b>0</b><span>downloads needed</span></div><div><b>2016</b><span>making puzzles since</span></div><a href="${u('/new/')}"><b>${roundedCount.toLocaleString('en-US')}+</b><span>more games on the site</span></a></div>
<div class="il-grid">${OWN_SALE.map(saleCard).join('')}${ours.map(o => { const gameUrl = u(`/games/${o.slug}/`); const img = esc(small(o.cover || o.thumb || ''));
  const cats = [...new Set([o.rawCat, ...(o.tags || [])].filter(Boolean).map(c => String(c).toLowerCase()))].slice(0, 3).map(c => `<span class="tag">${esc(c)}</span>`).join(' ');
  return `<article class="il-card il-own">
<a class="il-media" href="${gameUrl}" style="--t:url('${img}')" aria-label="${esc(o.title)}"><img src="${img}" alt="${esc(o.title)}" width="512" height="384" loading="lazy" decoding="async"></a>
<div class="il-body"><h3><a href="${gameUrl}">${esc(o.title)}</a></h3>
<p class="il-by">by ${esc(cfg.studio)}</p>
<p class="il-desc">${esc(o.short || '')}</p>
<p class="il-cats">${cats}</p>
<div class="il-foot"><span class="il-date">Free \u00b7 no download</span><a class="btn" href="${gameUrl}">\u25B6 Play</a></div></div>
</article>`; }).join('')}</div>
<h2>Who is ${esc(cfg.studio)}?</h2>
<div class="dev-hub">
<a class="dev-tile" data-ico="\u{1F512}" href="https://www.escaperoom.co.rs/" rel="noopener" target="_blank"><b>Escape room roots</b><span>${esc(cfg.studio)} started as a live escape room in Novi Sad, Serbia. Years of building puzzle rooms taught us clear rules, fair challenges and instant feedback.</span></a>
<div class="dev-tile" data-ico="\u{1F3AE}"><b>Built in-house</b><span>Artwork, code, music and mechanics, all made by our own team. Every game runs at full speed in Chrome, Firefox, Safari and Edge, on desktop and phone.</span></div>
<div class="dev-tile" data-ico="\u{23F1}"><b>Free, instant, no sign-up</b><span>No app store, no install, no account. Open a game and you are playing in seconds.</span></div>
<a class="dev-tile" data-ico="\u{1F381}" href="${ur('/custom-games/')}"><b>Made to order</b><span>We also build custom browser games for brands and as personal gifts. See what we make.</span></a>
</div>
<h2>About our games</h2>
<div class="faq-list">${ours.map(o => `<details class="faq-item"><summary>${esc(o.title)}</summary><p>${esc(o.description || o.short || '')}</p>${o.instructions ? `<p><strong>How to play:</strong> ${esc(o.instructions)}</p>` : ''}<p><a class="btn" href="${u(`/games/${o.slug}/`)}">\u25B6 Play</a></p></details>`).join('')}</div>
<div class="dev-end"><p>Want more? ${roundedCount.toLocaleString('en-US')}+ free browser games from around the web.</p><a class="btn" href="${u('/all/')}">Browse all games</a></div>`, `Free browser games by ${cfg.studio} — the team behind ${cfg.name}: ${ours.map(o => o.title).join(', ')}. Play free, no download.`, [], 0.5, { ours: [...saleGames(), ...ours].map(g => [u(`/games/${g.slug}/`), small(g.cover || g.thumb), g.title]), eyebrow: `Made by ${cfg.studio}`, lead: `Every game on this page is ours, built by our own team in Novi Sad, Serbia. Nothing to download.`, cta: `<a class="btn" href="${u('/all/')}">All games</a><a class="ghost-cta" href="${ur('/indie-games/')}">Indie games</a>` });

// /custom-games/: custom browser games made to order, for businesses and as personal gifts (Marko 26.12.2026).
// One public price: branded mini games from $299 (Marko 31.12.2026); everything else is quoted. Enquiries go by email to contact@.
{
  const mail = (subject, body) => `mailto:${esc(cfg.contactEmail)}?subject=${encodeURIComponent(subject)}&amp;body=${encodeURIComponent(body)}`;
  const bizMail = mail('Custom game for our brand', 'Hi,\n\nCompany / brand:\nWhat the game is for (campaign, event, giveaway, website...):\nWho will play it:\nWhen it should go live:\nAnything you already have in mind:\n\nThanks,\n');
  const giftMail = mail('Custom game as a gift', 'Hi,\n\nWho the game is for:\nThe occasion (birthday, proposal, anniversary...):\nThe date you need it by:\nA few things about them (hobbies, inside jokes, places):\n\nThanks,\n');
  const card = o => { const gameUrl = u(`/games/${o.slug}/`); const img = esc(small(o.cover || o.thumb || ''));
    return `<article class="il-card il-own">
<a class="il-media" href="${gameUrl}" style="--t:url('${img}')" aria-label="${esc(o.title)}"><img src="${img}" alt="${esc(o.title)}" width="512" height="384" loading="lazy" decoding="async"></a>
<div class="il-body"><h3><a href="${gameUrl}">${esc(o.title)}</a></h3>
<p class="il-desc">${esc(o.short || '')}</p>
<div class="il-foot"><span class="il-date">Made by ${esc(cfg.studio)}</span><a class="btn" href="${gameUrl}">\u25B6 Play</a></div></div>
</article>`; };
  const faq = [
    ['Do players need to download anything?', 'No. The game opens in the browser from one link, on a phone, tablet or computer. No app store, no install, no account.'],
    ['Can you use our logo, colours, products or photos?', 'Yes. Your logo, colours, products, characters, photos and texts can all go into the game. Send us only material you have the rights to use.'],
    ['Can the game run on our own website?', 'Yes. We can host it for you on its own link, or give you a version to embed on your site or landing page.'],
    ['Will the game show up on I Love Web Games?', 'Only if you want it to. A brand game or a gift stays on its own private link unless you ask us to publish it here.'],
    ['How long does it take?', 'Most games are ready in 2–3 weeks. You get the exact date before we start, and you see the game at each step on the way.'],
    ['How much does it cost?', 'Branded mini games for businesses start at $299. Every game is different, so we send a fixed quote once we know what you need. Write to us and tell us about your idea.'],
    ['Which languages?', 'English and Serbian, or any language you send us the texts in.'],
    ['Can we track how the campaign does?', 'Yes. A campaign game can get its own links with UTM tags for each ad, post or QR code, so you see the visits in your own Google Analytics. Gift games are kept out of search engines with noindex and open only from their private link.'],
    ['Who owns the game, and how long does it stay online?', 'Ownership, how long we host the game and whether you also get the source files to host it yourself are agreed for each project before we start, and written into the quote.'],
  ];
  const SB_URL = 'https://pxjlcbjwdalctlyeljql.supabase.co', SB_KEY = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
  const inquiryForm = `<form id="cg" class="sg-form" novalidate>
<div class="sg-two">
<div class="sg-row"><label for="cg-kind">What is the game for? <b>*</b></label><select id="cg-kind" name="kind" required><option value="">Choose&hellip;</option><option value="brand">A brand, campaign or event</option><option value="gift">A personal gift</option><option value="team">Team building</option></select></div>
<div class="sg-row"><label for="cg-pkg">Starting point</label><select id="cg-pkg" name="package"><option value="">Not sure yet</option><option>Starter gift / mini-game</option><option>Campaign &amp; QR event</option><option>Full custom escape / puzzle</option></select></div>
</div>
<div class="sg-row"><label for="cg-deadline">When do you need it?</label><input id="cg-deadline" name="deadline" maxlength="80" placeholder="A date, or &ldquo;no rush&rdquo;" autocomplete="off"></div>
<div class="sg-row"><label for="cg-note">Budget or a short note</label><textarea id="cg-note" name="budget_note" rows="4" maxlength="2000" placeholder="A rough budget, who will play it, an idea you already have&hellip;"></textarea></div>
<div class="sg-two">
<div class="sg-row"><label for="cg-name">Your name <b>*</b></label><input id="cg-name" name="name" maxlength="100" autocomplete="name" required></div>
<div class="sg-row"><label for="cg-email">Your email <b>*</b></label><input id="cg-email" name="email" type="email" maxlength="160" autocomplete="email" required><small>We reply here.</small></div>
</div>
<p class="sg-hp"><label>Leave this field empty <input name="nickname" tabindex="-1" autocomplete="off"></label></p>
<p><button class="btn big" type="submit" id="cg-send">Send my inquiry</button></p>
<p class="sg-msg" id="cg-msg" role="status" aria-live="polite"></p>
</form>
<div class="sg-done" id="cg-done" hidden><h2>Thanks, we got it!</h2><p>We read every inquiry ourselves and reply by email. If you do not see our reply, check your spam folder or write to <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a>.</p></div>
<script>
(function(){
  var f = document.getElementById('cg'); if (!f) return;
  var msg = document.getElementById('cg-msg'), btn = document.getElementById('cg-send'), MAIL = '${esc(cfg.contactEmail)}';
  document.querySelectorAll('a[href="#inquiry"][data-kind]').forEach(function(a){ a.addEventListener('click', function(){
    f.elements.kind.value = a.getAttribute('data-kind'); if (a.getAttribute('data-pkg')) f.elements['package'].value = a.getAttribute('data-pkg'); }); });
  function v(n){ var el = f.elements[n]; return el ? String(el.value || '').trim() : ''; }
  function say(t, ok){ msg.textContent = t; msg.className = 'sg-msg ' + (ok ? 'ok' : 'bad'); }
  f.addEventListener('submit', function(e){
    e.preventDefault();
    if (v('nickname')) return;
    var d = { kind: v('kind'), package: v('package') || null, deadline: v('deadline') || null, budget_note: v('budget_note') || null,
              name: v('name'), email: v('email'), status: 'new', referrer: ((document.referrer || '') + ' | ' + (location.search || '')).slice(0, 300) };
    if (!d.kind) return say('Please choose what the game is for.', false);
    if (d.name.length < 2) return say('Please tell us your name.', false);
    if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(d.email)) return say('Please add an email address we can reply to.', false);
    btn.disabled = true; say('Sending\u2026', true);
    fetch('${SB_URL}/rest/v1/custom_game_inquiries', { method: 'POST', headers: { 'apikey': '${SB_KEY}', 'Authorization': 'Bearer ${SB_KEY}', 'Content-Type': 'application/json', 'Prefer': 'return=minimal' }, body: JSON.stringify(d) })
      .then(function(r){
        if (!r.ok) throw new Error('http ' + r.status);
        f.hidden = true; var done = document.getElementById('cg-done'); done.hidden = false;
        try { if (window.gtag) window.gtag('event', 'custom_game_inquiry', { kind: d.kind }); } catch (err) {}
        done.scrollIntoView({ behavior: 'smooth', block: 'center' });
      })
      .catch(function(){
        btn.disabled = false;
        var body = 'Type: ' + d.kind + '\\nStarting point: ' + (d.package || '-') + '\\nDeadline: ' + (d.deadline || '-') + '\\nName: ' + d.name + '\\n\\n' + (d.budget_note || '');
        msg.className = 'sg-msg bad'; msg.textContent = 'We could not send that from your browser. ';
        var a = document.createElement('a'); a.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Custom game inquiry') + '&body=' + encodeURIComponent(body); a.textContent = 'Send it by email instead';
        msg.appendChild(a);
      });
  });
})();
<\/script>`;
  textPage('custom-games', 'Custom Games for Brands and People', `<div class="sg-proof"><div><b>10</b><span>years experience</span></div><a href="${ur('/our-games/')}"><b>${ours.length}</b><span>in-house games</span></a><div><b>No app</b><span>plays in any browser</span></div><div><b>100%</b><span>your brand &amp; story</span></div></div>
<p class="cg-ready">Ready in 2–3 weeks</p>
<h2 id="brands">For businesses</h2>
<p>A short game people actually want to play keeps them with your brand for minutes, not seconds. We build it around your product, your colours and your goal. <strong>Branded mini games start at $299.</strong></p>
<div class="dev-hub">
<div class="dev-tile" data-ico="\u{1F4E3}"><b>Campaign games</b><span>A branded game for a product launch, a season or a campaign, with your logo, products and message built into the gameplay.</span></div>
<div class="dev-tile" data-ico="\u{1F3C6}"><b>Prize games and giveaways</b><span>A score to beat, a leaderboard or a reward screen at the end, made for a contest on your website or social media.</span></div>
<div class="dev-tile" data-ico="\u{1F4F1}"><b>Events and fairs</b><span>A game on a screen or tablet at your stand, or a QR code that visitors scan and play on their own phone.</span></div>
<div class="dev-tile" data-ico="\u{1F512}"><b>Team building puzzles</b><span>An escape room style game for your team, online or in the office, from the people who build real escape rooms.</span></div>
<div class="dev-tile" data-ico="\u{1F310}"><b>A game for your website</b><span>A playable page that gives visitors a reason to stay, come back and share it with friends.</span></div>
<div class="dev-tile" data-ico="\u{2705}"><b>Works everywhere</b><span>Phone, tablet and computer, in every modern browser. One link for ads, posts, newsletters and print.</span></div>
</div>
<h3>Example: a game at your stand</h3>
<ol class="dev-steps"><li><strong>Scan.</strong> Visitors scan a QR code on your stand or poster and the game opens on their own phone.</li><li><strong>Play.</strong> About two minutes of a game built around your product, with your logo and colours.</li><li><strong>Win.</strong> At the end they get a coupon code or a place on the leaderboard, and a reason to come back to your stand.</li></ol>
<div class="dev-end"><p>Have a campaign or an event coming up? Tell us about it.</p><a class="btn" href="#inquiry" data-kind="brand">Ask about a brand game</a></div>
<h2 id="gift">As a personal gift</h2>
<p>A game made for one person, full of their names, places and inside jokes. It is a gift they can open on their phone and play again whenever they want.</p>
<div class="dev-hub">
<div class="dev-tile" data-ico="\u{1F381}"><b>Birthday game</b><span>Levels built from their life, with a birthday message waiting at the end.</span></div>
<div class="dev-tile" data-ico="\u{2709}\u{FE0F}"><b>Proposal game</b><span>A puzzle game where the last level asks the big question.</span></div>
<div class="dev-tile" data-ico="\u{1F5BC}"><b>Anniversary or wedding</b><span>Your story as a game: where you met, your trips, your photos, your song.</span></div>
<div class="dev-tile" data-ico="\u{1F3AE}"><b>A game about a friend</b><span>Your friend as the hero, inside jokes as obstacles. Made for a birthday, a farewell or just for fun.</span></div>
<div class="dev-tile" data-ico="\u{1F9ED}"><b>Escape room gift</b><span>Riddles only they can solve, because the answers come from your life together.</span></div>
<div class="dev-tile" data-ico="\u{1F517}"><b>Private by default</b><span>The game lives on its own private link. Only the people you send it to can play it.</span></div>
</div>
<h3>Example: a birthday game</h3>
<ol class="dev-steps"><li><strong>Open.</strong> They get a link on their birthday and the game starts with their name on the screen.</li><li><strong>Play.</strong> Three to five short challenges built from their life: a riddle about your first trip, a quiz about their favourite band, a puzzle made from your photos.</li><li><strong>Unlock.</strong> The last challenge opens your message, a photo or a video, or the real gift you are about to hand over.</li></ol>
<div class="dev-end"><p>Planning a surprise? Tell us who it is for.</p><a class="btn" href="#inquiry" data-kind="gift">Ask about a gift game</a></div>
<h2 id="packages">Where to start</h2>
<p>Three common starting points. Every game still gets its own fixed quote once we know what you need.</p>
<div class="dev-hub">
<a class="dev-tile" data-ico="\u{1F381}" href="#inquiry" data-kind="gift" data-pkg="Starter gift / mini-game"><b>Starter gift / mini-game</b><span>One short game for one person or one moment: a few levels or riddles, their names and photos, and a message at the end.</span></a>
<a class="dev-tile" data-ico="\u{1F4E3}" href="#inquiry" data-kind="brand" data-pkg="Campaign &amp; QR event"><b>Campaign &amp; QR event</b><span>A branded game for a campaign, a contest or a stand: your logo and products in the game, a QR code to start it, and a reward or score screen at the end.</span></a>
<a class="dev-tile" data-ico="\u{1F9ED}" href="#inquiry" data-kind="team" data-pkg="Full custom escape / puzzle"><b>Full custom escape / puzzle</b><span>A bigger escape room style game with its own story and puzzles, for a team, a launch or a special gift, from the people who design real escape rooms.</span></a>
</div>
<h2 id="inquiry">Tell us about your game</h2>
<p>Four quick answers are enough to start. We reply by email with questions or a first idea.</p>
${inquiryForm}
<h2>Games we have made</h2>
<p>Every game here was designed and built by our own team. Play a few to see what we can do.</p>
<div class="il-grid">${ours.map(card).join('')}</div>
<h2>Who makes them</h2>
<div class="dev-hub">
<a class="dev-tile" data-ico="\u{1F512}" href="https://www.escaperoom.co.rs/" rel="noopener" target="_blank"><b>Escape room designers</b><span>Door 404 is an escape room and game studio from Novi Sad, Serbia. Marko Plav\u0161i\u0107 has been designing escape rooms and puzzles since 2016.</span></a>
<div class="dev-tile" data-ico="\u{1F3AE}"><b>Game makers</b><span>Design, code, art and music are done by our own team. We also run this site and play every game we publish on it.</span></div>
</div>
<h2>How it works</h2>
<ol class="dev-steps"><li><strong>Brief.</strong> You write to us: what the game is for, who will play it and when you need it.</li><li><strong>Design.</strong> We send you the game idea, how it plays and how it looks, with a fixed quote and a date.</li><li><strong>Build.</strong> We make the game and you play it while it is being built, so changes happen early.</li><li><strong>Launch.</strong> You get the finished game on its own link or on your website, ready to share.</li></ol>
<h2>What you get</h2>
<div class="dev-hub">
<div class="dev-tile" data-ico="\u{1F5BC}"><b>Your branding and visuals</b><span>Your logo, colours, products, photos and texts, designed into the game and not just pasted on top.</span></div>
<div class="dev-tile" data-ico="\u{1F4F1}"><b>Phone, tablet and computer</b><span>One game that plays in every modern browser, with touch and mouse controls.</span></div>
<div class="dev-tile" data-ico="\u{1F3C6}"><b>A reward or leaderboard screen</b><span>An end screen with a coupon code, a prize message or a leaderboard, whichever fits your goal.</span></div>
<div class="dev-tile" data-ico="\u{1F517}"><b>Private link or embed</b><span>Hosted on its own link, or a version to embed on your website or landing page.</span></div>
<div class="dev-tile" data-ico="\u{1F501}"><b>A round of changes</b><span>An agreed round of changes after you play it, so the finished game is what you had in mind.</span></div>
<div class="dev-tile" data-ico="\u{1F30D}"><b>Your language</b><span>English, Serbian, or any language you send us the texts in.</span></div>
</div>
<h2>Questions</h2>
<div class="faq-list">${faq.map(([q, a]) => `<details class="faq-item"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
<div class="dev-end"><p>Write to us at <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a> and tell us about your idea.</p><div class="dev-next-b"><a class="btn" href="${bizMail}">For a business</a><a class="btn" href="${giftMail}">As a gift</a></div></div>`,
    `Custom browser games made to order by ${cfg.studio}: branded games for campaigns, events and giveaways, and personal games as gifts for birthdays, proposals and anniversaries. Play on any phone, no download.`, [], 0.6,
    { eyebrow: `Made to order by ${cfg.studio}`, seoTitle: 'Custom Browser Games for Brands, Events and Gifts',
      lead: 'We design and build browser games to order: branded games for campaigns, events and giveaways, and personal games made as a gift for someone special. They play on any phone or computer, with no download.',
      cta: `<a class="btn" href="#brands">For businesses</a><a class="ghost-cta" href="#gift">As a gift</a>` });
}

{
  const badgeBlock = (file, w, h, label, slug, blurb) => {
    if (!slug || !all.find(x => x.slug === slug)) return '';
    return `<h2>${esc(label)} badge</h2>
<p>${blurb}</p>
<p class="bdg-prev"><img src="${B}/assets/${file}.svg" alt="${esc(label)} on ${esc(cfg.name)}" width="${w}" height="${h}"></p>
<pre class="bdg-code"><code data-badge="${abs(`/assets/${file}.svg`)}" data-alt="${esc(label)} on ${esc(cfg.name)}" data-w="${w}" data-h="${h}">&lt;a href="${abs('/')}" target="_blank" rel="noopener"&gt;&lt;img src="${abs(`/assets/${file}.svg`)}" alt="${esc(label)} on ${esc(cfg.name)}" width="${w}" height="${h}"&gt;&lt;/a&gt;</code></pre>
<p class="bdg-copy"><button type="button" class="btn bdg-btn">Copy the code</button></p>
`;
  };
  const gotwCfg2 = readJSON(path.join(ROOT, 'data/game-of-week.json'), null);
  const gotdCfg = readJSON(path.join(ROOT, 'data/game-of-day-badge.json'), null);
  const gotmCfg = readJSON(path.join(ROOT, 'data/game-of-month.json'), null);
  const gotyAll = readJSON(path.join(ROOT, 'data/game-of-year.json'), {});
  const gotyCfg = gotyAll[String(new Date().getFullYear())];
  const weekSection = badgeBlock('game-of-the-week-badge', 250, 56, 'Indie Game of the Week', gotwCfg2 && gotwCfg2.slug, 'Goes each week to the submitted game with the most thumbs-up from players that has not had it yet. A game cannot win while it is in the paid Sponsored row. If that is yours, you earned it.');
  const daySection = badgeBlock('game-of-the-day-badge', 240, 56, 'Indie Game of the Day', gotdCfg && gotdCfg.slug, 'A different submitted game gets this every day, picked automatically. If it is yours today, grab it while it is fresh.');
  const monthSection = badgeBlock('game-of-the-month-badge', 260, 56, 'Indie Game of the Month', gotmCfg && gotmCfg.slug, "Only for the one game we pick each month out of that month's Indie Game of the Week winners. If that is yours, you earned it.");
  const yearSection = badgeBlock('game-of-the-year-badge', 260, 56, 'Indie Game of the Year', gotyCfg && gotyCfg.slug, 'Picked once a year from that year’s Indie Game of the Month winners. The one, if there is one.');
  // Best of 2026: for the games listed in /state-of-indie-web-games-2026/#best-of-2026 (26.12.2026)
  const bestOfSection = `<h2 id="best-of-2026">Best of 2026 badge</h2>
<p>For the 20 games on our <a href="${ur('/state-of-indie-web-games-2026/')}#best-of-2026">Best indie web games of 2026</a> list. Picked from players' plays and thumbs-up, and a paid placement never buys a spot. If yours is on it, this one is yours to keep.</p>
<p class="bdg-prev"><img src="${B}/assets/best-of-2026-badge.svg" alt="Best of 2026 on ${esc(cfg.name)}" width="250" height="56"></p>
<pre class="bdg-code"><code data-badge="${abs('/assets/best-of-2026-badge.svg')}" data-alt="Best of 2026 on ${esc(cfg.name)}" data-w="250" data-h="56">&lt;a href="${abs('/')}" target="_blank" rel="noopener"&gt;&lt;img src="${abs('/assets/best-of-2026-badge.svg')}" alt="Best of 2026 on ${esc(cfg.name)}" width="250" height="56"&gt;&lt;/a&gt;</code></pre>
<p class="bdg-copy"><button type="button" class="btn bdg-btn">Copy the code</button></p>
`;
  const bdgGames = all.filter(g => g.community).sort((a, b) => String(a.title).localeCompare(String(b.title)));
  const bdgPick = `<div class="bdg-pick"><label for="bdg-game"><b>Pick your game</b> &mdash; the code below will link straight to its page here.</label>
<select id="bdg-game"><option value="${abs('/')}">${esc(cfg.name)} home page</option>${bdgGames.map(g => `<option value="${abs('/games/' + g.slug + '/')}">${esc(g.title)}${g.studio ? ' &mdash; ' + esc(g.studio) : ''}</option>`).join('')}</select>
<p class="muted">Not in the list? Your game page link works the same: <code>${abs('/games/your-game/')}</code>.</p><p class="bdg-color"><b>Badge color</b> <label><input type="radio" name="bdg-color" value="" checked> Dark</label> <label><input type="radio" name="bdg-color" value="-white"> White</label></p></div>`;
  const bdgJs = `<script>(function(){
  var sel = document.getElementById('bdg-game'); if (!sel) return;
  var blocks = [].slice.call(document.querySelectorAll('.bdg-code code'));
  function paint(){
    var href = sel.value;
    blocks.forEach(function(c){
      if (c.dataset.text) { c.textContent = '<a href="' + href + '" target="_blank" rel="noopener">' + c.dataset.text + '</a>'; return; }
      c.textContent = '<a href="' + href + '" target="_blank" rel="noopener"><img src="' + c.dataset.badge + '" alt="' + c.dataset.alt + '" width="' + c.dataset.w + '" height="' + c.dataset.h + '"></a>';
    });
  }
  var want = /[?&]game=([a-z0-9-]+)/.exec(location.search);
  if (want) [].slice.call(sel.options).forEach(function(o){ if (o.value.indexOf('/games/' + want[1] + '/') > -1) sel.value = o.value; });
  sel.addEventListener('change', paint); paint();
  [].slice.call(document.querySelectorAll('input[name="bdg-color"]')).forEach(function(r){
    r.addEventListener('change', function(){
      var swap = function(u){ return u.replace(/(-white)?\.svg$/, r.value + '.svg'); };
      blocks.forEach(function(c){ if (c.dataset.badge) c.dataset.badge = swap(c.dataset.badge); });
      [].slice.call(document.querySelectorAll('.bdg-prev img')).forEach(function(i){ i.src = swap(i.getAttribute('src')); });
      paint();
    });
  });
  [].slice.call(document.querySelectorAll('.bdg-btn')).forEach(function(b){
    b.addEventListener('click', function(){
      var code = b.closest('p').previousElementSibling.querySelector('code');
      var done = function(){ var t = b.textContent; b.textContent = 'Copied'; setTimeout(function(){ b.textContent = t; }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(code.textContent).then(done, done); }
      else { var r = document.createRange(); r.selectNodeContents(code); var s2 = getSelection(); s2.removeAllRanges(); s2.addRange(r); try { document.execCommand('copy'); } catch (e) {} done(); }
    });
  });
})();<\/script>`;
  textPage('badge', 'Badges for developers', `<h2>Why put one on your site</h2>
<ul class="bdg-why">
<li><strong>We already link to you.</strong> Every game page here credits the developer and links to your site, and that link is followed, not nofollowed. A link back makes it an honest exchange between two real sites.</li>
<li><strong>Your visitors can play without downloading.</strong> The badge points at a page where your game runs in the browser. People who are not ready to install anything can try it in one click, and the ones who like it come back to you.</li>
<li><strong>It is a credential, not an advert.</strong> "Indie Game of the Week" on your press page tells publishers and jam judges that someone outside your own circle played the game and picked it.</li>
<li><strong>It costs nothing and never expires.</strong> One line of HTML. We do not track it, there is no script, and we will not take it away if you stop sending us games.</li>
</ul>
${bdgPick}
<h2>Featured badge</h2>
<p class="bdg-prev"><img src="${B}/assets/featured-badge.svg" alt="Play it on ${esc(cfg.name)}" width="230" height="56"></p>
<pre class="bdg-code"><code data-badge="${abs('/assets/featured-badge.svg')}" data-alt="Play it on ${esc(cfg.name)}" data-w="230" data-h="56">&lt;a href="${abs('/')}" target="_blank" rel="noopener"&gt;&lt;img src="${abs('/assets/featured-badge.svg')}" alt="Play it on ${esc(cfg.name)}" width="230" height="56"&gt;&lt;/a&gt;</code></pre>
<p class="bdg-copy"><button type="button" class="btn bdg-btn">Copy the code</button></p>
<h2>Rather use a text link?</h2>
<p>A plain link is just as welcome as a badge. No image needed.</p>
<pre class="bdg-code"><code data-text="Play it on ${esc(cfg.name)}">&lt;a href="${abs('/')}" target="_blank" rel="noopener"&gt;Play it on ${esc(cfg.name)}&lt;/a&gt;</code></pre>
<p class="bdg-copy"><button type="button" class="btn bdg-btn">Copy the code</button></p>
${weekSection}${daySection}${monthSection}${yearSection}${bestOfSection}<h2>Not on the site yet?</h2>
<p><a href="${ur('/submit-game/')}">Send us your game</a>. It is free and non-exclusive, our team plays every game we publish, and accepted games get their own page with credit and a link back to you.</p>
${bdgJs}`, `Free badges for developers whose games are on ${cfg.name}: copy the code and link back from your own site.`, [], 0.2,
  { eyebrow: 'For game developers', lead: `Your game is on ${esc(cfg.name)}. These badges are yours to use on your own site. They are free, you do not have to ask, and there is nothing to install.`,
    cta: `<a class="ghost-cta" href="${ur('/developers/')}">Everything for developers</a>` });
}

// /indie-games/ — chronological list of all community-submitted indie games
{
  const communityGames = COMMUNITY_RAW;
  const sorted = [...communityGames].sort((a, b) => (b.added || '').localeCompare(a.added || ''));
  const byMonth = {};
  for (const g of sorted) {
    const mon = (g.added || '').slice(0, 7);
    if (!byMonth[mon]) byMonth[mon] = [];
    byMonth[mon].push(g);
  }
  const monthLabel = mon => {
    if (!mon) return 'Unknown';
    try { return new Date(mon + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }); } catch { return mon; }
  };
  const indieRows = Object.keys(byMonth).sort((a,b) => b.localeCompare(a)).map(mon => {
    const games = byMonth[mon];
    const rows = games.map(g => {
      const cats = [g.category, ...(g.extraCats || [])].filter(Boolean).map(c => `<span class="tag">${esc(c)}</span>`).join(' ');
      const sSlug = g.studio ? slugify(g.studio) : '';
      const studio = sSlug ? `<a href="${ur('/studio/' + sSlug + '/')}">${esc(g.studio)}</a>` : (g.studioUrl ? `<a href="${esc(g.studioUrl)}" rel="noopener" target="_blank">${esc(g.studio || g.title)}</a>` : esc(g.studio || ''));
      const gameUrl = u('/games/' + g.slug + '/');
      const thumbSrc = esc(g.thumb || '');
      const img = esc(small(g.cover || g.thumb || ''));
      const day = (() => { try { return new Date(g.added + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); } catch { return g.added || ''; } })();
      // Poster card (Marko 29.12.2026): the description stays in the page and shows on hover.
      return `<article class="pc">
<a class="pc-art" href="${gameUrl}" style="--t:url('${img}')" aria-label="${esc(g.title)}"><img src="${img}" alt="${esc(g.title)}" width="400" height="300" loading="lazy" decoding="async"><span class="pc-over"><span>${esc(g.short || '')}</span><span>${cats}</span></span></a>
<h3><a href="${gameUrl}">${esc(g.title)}</a></h3>
${studio ? `<p class="il-by">by ${studio}</p>` : ''}
</article>`;
    }).join('');
    return `<h2 class="il-month">${esc(monthLabel(mon))} <small>(${games.length} games)</small></h2><div class="posters">${rows}</div>`;
  }).join('');
  const indieHtml = `<div class="sg-proof"><div><b>${INDIE_N.toLocaleString('en-US')}</b><span>indie games published</span></div><div><b>${INDIE_STUDIOS.toLocaleString('en-US')}</b><span>independent developers</span></div>${ACCEPT_1_IN ? `<div><b>1 in ${ACCEPT_1_IN}</b><span>submissions accepted</span></div>` : ''}<div><b>${esc(today)}</b><span>last updated</span></div></div>
${adSlot('lead')}${afterNth(indieRows, '</article>', 12, adSlot('lead'))}`;
  textPage('indie-games', 'Indie Browser Games', indieHtml, `A complete list of indie browser games on ${cfg.name} — submitted by independent developers, free to play, sorted by release date.`, [], 0.6,
    { eyebrow: 'Indie spotlight', lead: `Every browser game submitted by an independent developer and accepted onto <strong>${esc(cfg.name)}</strong>. We check every submission, and our team plays every game we publish.`,
      cta: `<a class="btn" href="${ur('/submit-game/')}">Submit your game &mdash; it&rsquo;s free</a><a class="ghost-cta" href="${ur('/developers/')}">Everything for developers</a>` });
}

// /top-100/ — indie games ranked by our rating and the players' (scripts/rank-top100.mjs, once a day)
if (LANG === 'en') {
  const top = readJSON(path.join(ROOT, 'data/top100.json'), null);
  const bySlug = new Map(COMMUNITY_RAW.map(g => [g.slug, g]));
  const move = (r, i) => !r.prev ? '<span class="t1-move new">NEW</span>' : r.prev > i + 1 ? `<span class="t1-move up" title="Up ${r.prev - i - 1}">&#9650; ${r.prev - i - 1}</span>` : r.prev < i + 1 ? `<span class="t1-move down" title="Down ${i + 1 - r.prev}">&#9660; ${i + 1 - r.prev}</span>` : '<span class="t1-move" title="No change">&ndash;</span>';
  // a game taken off the site since Monday drops out and the ones below close the gap
  const rows = top.rows.filter(r => bySlug.has(r.slug)).map((r, i) => {
    const g = bySlug.get(r.slug);
    const href = u(`/games/${g.slug}/`);
    return `<li class="t1-row"><b class="t1-rank">${i + 1}</b>${move(r, i)}<a class="t1-art" href="${href}" tabindex="-1" aria-hidden="true"><img src="${esc(small(g.cover || g.thumb))}" alt="" width="112" height="84" loading="lazy" decoding="async"></a><div class="t1-name"><a href="${href}">${esc(g.title)}</a>${g.studio ? `<span>by <a href="${ur('/studio/' + slugify(g.studio) + '/')}">${esc(g.studio)}</a></span>` : ''}</div><div class="t1-score"><span>Score <b>${r.score}</b></span></div></li>`;
  }).join('');
  const day = new Date(top.day + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  textPage('top-100', 'Top 100 Indie Web Games', `<p class="t1-week">Ranked on ${day}. The list is ranked again every day; arrows show the change from the ranking before.</p><ol class="t1-list">${rows}</ol><h2>How the ranking works</h2><p>Every game gets one score from 0 to 100, worked out the same way for all of them from how often it was really played on our site in the last 28 days, with the last 7 days counted extra. The most played game has 100. Games that ran in the paid Sponsored row in that period are left out. A place on the list cannot be bought.</p>`,
    'The 100 best indie browser games right now, ranked every day by how much they are really played. Free, no download.', [], 0.8,
    { eyebrow: 'Updated every day', lead: 'Browser games by independent developers, ranked by how much they are played. Free to play, no download.', cta: `<a class="btn" href="${ur('/submit-game/')}">Submit your game</a><a class="ghost-cta" href="${ur('/indie-games/')}">All indie games</a>` });
}

// /studio/<name>/ — one page per developer whose games we host: their games, our notes from playing,
// a followed link to their own site, and badge code already pointing at their page here. English only:
// a translated copy would be thin, and these pages exist to be linked to by the developer.
if (LANG === 'en') {
  const cg = COMMUNITY_RAW;
  const byStudio = new Map();
  for (const g of cg) {
    const name = (g.studio || '').trim();
    if (!name) continue;
    if (!byStudio.has(name)) byStudio.set(name, []);
    byStudio.get(name).push(g);
  }
  STUDIO_SLUGS.clear();
  for (const [name, games] of byStudio) {
    const sslug = slugify(name);
    if (!sslug) continue;
    STUDIO_SLUGS.set(name, sslug);
    const list = [...games].sort((a, b) => String(b.added).localeCompare(String(a.added)));
    const first = list[list.length - 1], latest = list[0];
    const site = games.find(x => x.studioUrl)?.studioUrl || '';
    const live = list.filter(g => all.some(x => x.slug === g.slug));
    const badgeTarget = live.length > 1 ? abs(`/studio/${sslug}/`) : abs(`/games/${(live[0] || list[0]).slug}/`);
    const cards = list.map(g => {
      const href = u('/games/' + g.slug + '/');
      const img = esc(small(g.cover || g.thumb || ''));
      const r = g.studioRating;
      const note = r && r.note ? `<p class="st-note">&ldquo;${esc(r.note)}&rdquo;</p>` : '';
      const gone = !all.some(x => x.slug === g.slug);
      const cats = [g.category, ...(g.extraCats || [])].filter(Boolean).map(c => `<span class="tag">${esc(c)}</span>`).join(' ');
      const day = (() => { try { return new Date(g.added + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return g.added || ''; } })();
      return `<article class="il-card il-own">
<a class="il-media" href="${href}" style="--t:url('${img}')" aria-label="${esc(g.title)}"><img src="${img}" alt="${esc(g.title)}" width="512" height="384" loading="lazy" decoding="async"></a>
<div class="il-body"><h3><a href="${href}">${esc(g.title)}</a>${gone ? ' <span class="muted">(not currently listed)</span>' : ''}</h3>
<p class="il-desc">${esc(g.short || '')}</p>${note}
<p class="il-cats">${cats}</p>
<div class="il-foot"><span class="il-date">Added ${esc(day)}</span>${gone ? '' : `<a class="btn" href="${href}">\u25B6 Play</a>`}${!gone && SHOP.items[g.slug] ? `<a class="btn" href="${esc(buyLink(g.slug, g.title))}" rel="noopener" target="_blank">Buy \u2014 ${priceHtml(g.slug)}</a>` : ''}</div></div>
</article>`;
    }).join('');
    const siteHost = site ? esc(site.replace(/^https?:\/\//, '').replace(/\/$/, '')) : '';
    const n = list.length;
    const fmt = d => { try { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return d || ''; } };
    const html = `<div class="sg-proof"><div><b>${n}</b><span>${n === 1 ? 'game' : 'games'} on ${esc(cfg.name)}</span></div><div><b>${esc(fmt(first.added))}</b><span>first published here</span></div>${n > 1 ? `<div><b>${esc(fmt(latest.added))}</b><span>most recent</span></div>` : ''}<div><b>Played</b><span>by a person here</span></div></div>
${(() => { const ab = (list.find(g => g.studioAbout) || {}).studioAbout; return ab ? `<div class="g-note g-dev"><h2>About ${esc(name)}</h2><p>${esc(ab)}</p><p class="g-note-by">&mdash; in their own words</p></div>` : ''; })()}
<h2>${n === 1 ? 'The game' : 'The games'}</h2>
<div class="il-grid">${cards}</div>
${site ? '' : `<p class="muted">We do not have a website on file for ${esc(name)}. If this is you, <a href="mailto:${esc(cfg.contactEmail)}">send us the link</a> and we will add it.</p>`}
<section class="st-for"><h2>For ${esc(name)}</h2>
<p>This page is yours as much as ours. If you want to point at it from your own site or press kit, here is the badge:</p>
<p><img src="${abs('/assets/featured-badge.svg')}" alt="Play it on ${esc(cfg.name)}" width="230" height="56"></p>
<pre class="bdg-code"><code>&lt;a href="${badgeTarget}" target="_blank" rel="noopener"&gt;&lt;img src="${abs('/assets/featured-badge.svg')}" alt="Play it on ${esc(cfg.name)}" width="230" height="56"&gt;&lt;/a&gt;</code></pre>
<p>More badges, including the Indie Game of the Week and Month ones, are on the <a href="${u('/badge/')}">badges page</a>. Made something new? <a href="${u('/submit-game/')}">Send it over</a>: same deal, free and non-exclusive.</p></section>`;
    const studioHero = { eyebrow: 'Indie studio', seoTitle: `${name}: games on ${cfg.name}`,
      lead: `${n === 1 ? 'One game' : n + ' games'} by ${esc(name)}, sent in by the developer and played by a person here.${list.some(g => (g.studioRating || {}).note) ? ' The notes are ours, written after playing.' : ''}`,
      cta: `${site ? `<a class="btn" href="${esc(site)}" rel="noopener" target="_blank">Visit ${siteHost}</a>` : ''}<a class="ghost-cta" href="${ur('/indie-games/')}">All indie games</a>` };
    const ld = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${name} games on ${cfg.name}`,
      url: abs(`/studio/${sslug}/`),
      about: { '@type': 'Organization', name, ...(site ? { url: site } : {}) },
      hasPart: list.map(g => ({ '@type': 'VideoGame', name: g.title, url: abs('/games/' + g.slug + '/') })) };
    textPage(`studio/${sslug}`, name,
      html,
      `Every browser game by ${name} published on ${cfg.name}: what each one is, how it plays and where to find the developer. Free, no download.`,
      [ld], 0.5, studioHero);
  }
}

// /state-of-indie-web-games-2026/: yearly report from our own submission data plus the Best of 2026 list (Marko approved 26.12.2026).
// Every number comes from data/year-2026.json (a snapshot of the game_submissions and site_events tables); rates are computed here.
{
  const Y = readJSON(path.join(ROOT, 'data/year-2026.json'), null);
  if (!Y) throw new Error('data/year-2026.json missing');
  const T = Y.totals;
  const fmt = n => Number(n).toLocaleString('en-US');
  const pct = (a, b) => (b ? (100 * a / b) : 0).toFixed(1).replace(/\.0$/, '');
  const pctW = (a, b) => (b ? Math.max(0.6, 100 * a / b) : 0).toFixed(2);
  const legend = `<p class="yr-legend"><span><i class="yr-k-all"></i>Submitted</span><span><i class="yr-k-pub"></i>Published</span></p>`;
  // two-layer bars: grey = submitted, accent = published; right side shows "published of total · rate"
  const pubChart = (title, rows, method) => {
    const max = Math.max(...rows.map(r => r.total));
    return `<figure class="yr-chart"><figcaption>${esc(title)}</figcaption>${legend}${rows.map(r => `<div class="yr-row"><span class="yr-l">${esc(r.label)}${r.partial ? ' <em>(to 26 Dec)</em>' : ''}</span><span class="yr-track" aria-hidden="true"><i style="width:${pctW(r.total, max)}%"></i><i class="p" style="width:${r.published ? pctW(r.published, max) : 0}%"></i></span><span class="yr-n"><b>${fmt(r.published)}</b> of ${fmt(r.total)} \u00b7 ${pct(r.published, r.total)}%</span></div>`).join('')}${method ? `<p class="yr-method">${method}</p>` : ''}</figure>`;
  };
  const countChart = (title, rows, of, method) => {
    const max = Math.max(...rows.map(r => r.count));
    return `<figure class="yr-chart"><figcaption>${esc(title)}</figcaption>${rows.map(r => `<div class="yr-row"><span class="yr-l">${esc(r.label)}</span><span class="yr-track" aria-hidden="true"><i class="p" style="width:${pctW(r.count, max)}%"></i></span><span class="yr-n"><b>${fmt(r.count)}</b> \u00b7 ${pct(r.count, of)}%</span></div>`).join('')}${method ? `<p class="yr-method">${method}</p>` : ''}</figure>`;
  };
  const g = Object.fromEntries(Y.genres.map(r => [r.label, r]));
  const h = Object.fromEntries(Y.hosting.map(r => [r.label, r]));
  const nw = Object.fromEntries(Y.networks.map(r => [r.label, r]));
  const nov = Y.months.find(m => m.label === 'November'), dec = Y.months.find(m => m.label.startsWith('December'));
  const rejTotal = Y.rejections.reduce((s, r) => s + r.count, 0);
  if (rejTotal !== T.rejected) throw new Error(`year-2026: rejection reasons add up to ${rejTotal}, not ${T.rejected}`);
  const dmy = d => d.split('-').reverse().join('.');
  const dmyLong = (d, year) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
  if (T.published + T.rejected + T.removed + T.inReview !== T.submissions) throw new Error('year-2026.json: totals do not add up');
  const fixable = Y.rejections.filter(r => /^(Not a clean|Blocked|Not in English|Needs an account|No touch)/.test(r.label)).reduce((s, r) => s + r.count, 0);
  const fv = Y.foundVia, fvAi = fv.rows.find(r => r.label === 'An AI assistant');
  const onNet = Y.networks.filter(r => r.label !== 'Not on any network').reduce((s, r) => ({ total: s.total + r.total, published: s.published + r.published }), { total: 0, published: 0 });
  const noNet = nw['Not on any network'];
  const URL_PATH = '/state-of-indie-web-games-2026/';

  // Best of 2026: order and signals are fixed in the data file; a game that is no longer live is skipped
  const live = new Map(COMMUNITY_RAW.map(o => [o.slug, o]));
  const yearWhy = readJSON(path.join(ROOT, 'data/game-of-year.json'), {})[String(Y.year)];
  const lineFor = slug => {
    const note = PLAY_NOTES[slug] || (yearWhy && yearWhy.slug === slug ? yearWhy.why : '');
    if (!note) throw new Error(`year-2026: no play note for ${slug}`);
    const parts = String(note).match(/.+?[.!?](?=\s+[A-Z"\u201C']|\s*$)/g) || [String(note)];
    let out = '';
    for (const p of parts) { if (out && (out + p).length > 230) break; out += p; }
    return out.trim();
  };
  const best = Y.best.games.filter(x => live.has(x.slug)).map((x, i) => ({ ...x, g: live.get(x.slug), rank: i + 1, line: lineFor(x.slug) }));
  for (const x of Y.best.games) if (!live.has(x.slug)) console.warn(`year-2026: best-of game not live, skipped: ${x.slug}`);
  const bestCard = x => {
    const gg = x.g, gameUrl = u('/games/' + gg.slug + '/'), img = esc(small(gg.cover || gg.thumb || ''));
    const sSlug = gg.studio ? STUDIO_SLUGS.get(gg.studio) : '';
    const studio = sSlug ? `<a href="${ur('/studio/' + sSlug + '/')}">${esc(gg.studio)}</a>` : esc(gg.studio || '');
    const tags = x.awards.length ? x.awards.map(a => `<span class="tag yr-award">${esc(a)}</span>`).join('') : `<span class="tag">${esc(gg.category || 'Indie')}</span>`;
    return `<article class="il-card">
<a class="il-media" href="${gameUrl}" style="--t:url('${img}')" aria-label="${esc(gg.title)}"><img src="${img}" alt="${esc(gg.title)}" width="512" height="384" loading="lazy" decoding="async"></a>
<div class="il-body"><h3><a href="${gameUrl}">${esc(gg.title)}</a></h3>
${studio ? `<p class="il-by">by ${studio}</p>` : ''}
<p class="il-desc">${esc(x.line)}</p>
<p class="il-cats">${tags}</p>
<div class="il-foot"><span class="il-date yr-rank">No. ${x.rank} of ${best.length}</span><a class="btn" href="${gameUrl}">\u25B6 Play</a></div></div>
</article>`;
  };

  const faq = [
    ['Where do these numbers come from?', `From our own database: every game sent through our submit form between ${esc(Y.window.from.split('-').reverse().join('.'))} and ${esc(Y.window.to.split('-').reverse().join('.'))}, and every play and thumbs-up logged on our game pages since 1 November. We counted them on ${esc(Y.snapshot.split('-').reverse().join('.'))}. Nothing here is a survey, an estimate or a guess.`],
    ['Do the totals add up?', `Yes. ${fmt(T.submissions)} submissions = ${fmt(T.published)} published + ${fmt(T.rejected)} turned down + ${fmt(T.removed)} taken down after going live in our first week + ${fmt(T.inReview)} still in review on ${dmy(Y.snapshot)}.`],
    ['What are the limits of this data?', `It covers ${dmy(Y.window.from)} to ${dmy(Y.window.to)}, the first two months of our submit form, and only games sent to us. Differences between groups show what happened here, not what causes it: games already on a network, for example, are often already packaged for portals.`],
    ['How is a developer counted?', `One email address on the form counts as one developer. ${fmt(T.developers)} different addresses sent at least one game; ${fmt(T.studios)} different studio names were typed.`],
    ['Why does the site list fewer indie games than were published here?', `These numbers count submissions, not unique games. Some developers sent the same game more than once, for example with a new build or a fixed link, and a few games were taken down later because they stopped loading or the developer asked. So the list of indie games live on the site is shorter than the ${fmt(T.published)} accepted submissions.`],
    ['How was the genre counted?', 'Developers type their own genre. We took the first genre they wrote and sorted it by keyword into one group, so each game counts once.'],
    ['How were rejection reasons counted?', `Every rejected game got a written reason from us. Each one is counted once, under the first matching reason in this order: duplicate, gambling or adult, not a game, account or payment needed, did not load, not in English, no touch controls, game link problem, daily word format, template or copy, too small.`],
    ['How was hosting counted?', 'By the web address of the game link the developer sent. Network membership and phone support are what the developer told us on the form.'],
    ['Why is there no chart for game engines?', 'Our form does not ask which engine a game was made with, and we only show what we actually measured.'],
    ['How were the Best of 2026 games picked?', `Plays plus three points for every thumbs-up from players on our site since 1 November, plus a bonus for our Indie Game of the Week (5), Month (10) and Year (20) picks. Games that ran in our paid Sponsored row were left out, because paying never buys a place on a list here. Every game on the list has a note we wrote after playing it.`],
    ['Can I use these numbers?', `Yes. Quote them, chart them, put them in your article or video. Please link to this page as the source. The raw numbers are in <a href="${ur(URL_PATH + 'data.json')}">data.json</a>.`],
  ];

  const html = `<div class="sg-proof"><div><b>${fmt(T.submissions)}</b><span>games submitted in two months</span></div><div><b>${fmt(T.developers)}</b><span>developers sent a game</span></div><a href="${ur('/indie-games/')}"><b>${fmt(T.published)}</b><span>published (${pct(T.published, T.submissions)}%)</span></a><div><b>${pct(fvAi.count, fv.answered)}%</b><span>of answers named an AI assistant</span></div></div>
<h2>Seven things the data shows</h2>
<ol class="dev-steps yr-key">
<li><strong>December brought twice as many games as November.</strong> ${fmt(nov.total)} games came in November and ${fmt(dec.total)} in December, before the month was even over.</li>
<li><strong>Most games do not get in.</strong> ${fmt(T.published)} of ${fmt(T.submissions)} were published, ${pct(T.published, T.submissions)}%, and ${fmt(T.rejected)} were turned down, each with a written reason. The other ${fmt(T.removed + T.inReview)}: ${fmt(T.removed)} went live in our first week and were taken down again, and ${fmt(T.inReview)} were still being checked when we counted.</li>
<li><strong>The link matters more than the game.</strong> The top reason for a no was a link that opened a portal page, a menu or a store instead of the game itself: ${fmt(Y.rejections[0].count)} games, ${pct(Y.rejections[0].count, T.rejected)}% of all rejections.</li>
<li><strong>Puzzle is the most crowded genre.</strong> ${fmt(g.Puzzle.total)} puzzle games came in and ${pct(g.Puzzle.published, g.Puzzle.total)}% got in. Action and horror got in at ${pct(g['Action and horror'].published, g['Action and horror'].total)}%, adventure and RPG at ${pct(g['Adventure, RPG and story'].published, g['Adventure, RPG and story'].total)}%.</li>
<li><strong>Daily word games had a hard year.</strong> ${fmt(g.Word.total)} word games and ${fmt(g['Trivia and quiz'].total)} trivia games came in; ${g.Word.published + g['Trivia and quiz'].published} were published. Daily guess games were also a reason of their own: ${fmt(Y.rejections.find(r => r.label.startsWith('Daily')).count)} games were turned down for being one more daily word or guess format.</li>
<li><strong>Games already on a network did better.</strong> Developers who said their game was already on Playgama, GamePix or another network got in at ${pct(onNet.published, onNet.total)}%, against ${pct(noNet.published, noNet.total)}% for everyone else. itch.io links got in at ${pct(h['itch.io'].published, h['itch.io'].total)}%, own domains at ${pct(h['Own domain'].published, h['Own domain'].total)}%.</li>
<li><strong>AI assistants send more developers than search.</strong> Of the answers to “How did you find us?”, ${pct(fvAi.count, fv.answered)}% named an AI assistant. Web search was ${pct(fv.rows.find(r => r.label === 'Web search').count, fv.answered)}%.</li>
</ol>
<p class="yr-jump"><a class="btn" href="#best-of-2026">See the 20 best indie games of 2026</a></p>
<h2 id="submissions">Submissions every week</h2>
<p>We opened the submit form at the end of October. Weeks start on Monday.</p>
${pubChart('Games submitted and published per week, 2026', Y.weeks, 'Counted by the day the game was submitted. Published means live on the site, whenever it went live.')}
<h2 id="genres">Genres: what came in and what got in</h2>
<p>Puzzle games were ${pct(g.Puzzle.total, T.submissions)}% of everything we received. Action, adventure, simulation and multiplayer games got in about three times as often as puzzle games.</p>
${pubChart('Submitted and published by genre', Y.genres, 'Genre as typed by the developer, first genre only, grouped by keyword.')}
<h2 id="rejections">Why games were turned down</h2>
<p>${fmt(T.rejected)} games were turned down. ${fmt(fixable)} of them, ${pct(fixable, T.rejected)}%, were turned down for something a developer can fix: a direct game link, a build that loads inside a frame, no account wall, touch controls, an English version. If you are about to submit anywhere, run your link through our <a href="${ur('/game-check/')}">free game check</a> and go through the <a href="#before-you-submit">eight checks below</a> first.</p>
${countChart('Reasons for rejection, each game counted once', Y.rejections, T.rejected, `Share of all ${fmt(T.rejected)} rejected games. Counted from the written reason in our review notes.`)}
<h2 id="hosting">Where the games were hosted</h2>
<p>${pct(h['Own domain'].total, T.submissions)}% of games came on the developer's own domain. itch.io, Cloudflare Pages, Netlify, GitHub Pages and Vercel together sent ${fmt(['itch.io', 'Cloudflare Pages', 'Netlify', 'GitHub Pages', 'Vercel'].reduce((s, k) => s + h[k].total, 0))} games.</p>
${pubChart('Submitted and published by where the game link pointed', Y.hosting, 'Grouped by the address of the game link.')}
${pubChart('Already on a game network?', Y.networks, 'As told by the developer on the form.')}
<p class="yr-note"><strong>Read this with care.</strong> These are two months of data, ${dmy(Y.window.from)} to ${dmy(Y.window.to)}. A game that is already on Playgama or GamePix has usually been packaged for portals once already: a direct link, a build that plays in a frame, touch controls. Part of its higher pass rate may come from that, not from the network itself.</p>
${pubChart('Does it work on phones?', Y.mobile, `As told by the developer on the form; ${fmt(T.submissions - Y.mobile.reduce((s, r) => s + r.total, 0))} left it blank.`)}
<h2 id="before-you-submit">Before you submit: eight checks</h2>
<p>Most games come from the developer's own domain, and own domains got in less often than itch.io or network links. These are the eight things we check before a game goes live.</p>
${submitChecksHtml()}
<h2 id="found-via">How developers found us</h2>
<p>We added this question to the form on ${esc(fv.since.split('-').reverse().join('.'))}. Since then ${fmt(fv.asked)} games came in and ${fmt(fv.answered)} of the forms had an answer.</p>
${countChart('How did you find us?', fv.rows, fv.answered, `Share of the ${fmt(fv.answered)} answers.`)}
<h2 id="best-of-2026">Best indie web games of 2026</h2>
<p>The ${best.length} indie games our players liked most this year. All of them are free, play in the browser and need no download. Every one of them is made by an independent developer.</p>
<div class="il-grid">${best.map(bestCard).join('')}</div>
<p class="yr-method">Picked by plays and thumbs-up from players on our site since 1 November, plus a bonus for our Indie Game of the Week, Month and Year picks. Games that ran in the paid Sponsored row were left out, because paying never buys a place on a list here.</p>
<div class="dev-end"><p>Is your game on the list? Put the Best of 2026 badge on your site.</p><a class="btn" href="${ur('/badge/')}#best-of-2026">Get the badge</a></div>
<h2 id="method">How we counted</h2>
<div class="faq-list">${faq.map(([q, a]) => `<details class="faq-item"><summary>${esc(q)}</summary><p>${a}</p></details>`).join('')}</div>
<h2>Quote this report</h2>
<pre class="bdg-code yr-cite"><code>State of Indie Web Games 2026, ${esc(cfg.name)}: ${abs(URL_PATH)}</code></pre>
<div class="dev-end"><p>Made a browser game? Send it in for 2027. It is free and non-exclusive.</p><a class="btn" href="${ur('/submit-game/')}">Submit your game</a></div>`;

  const title = 'State of Indie Web Games 2026';
  const desc = `${fmt(T.submissions)} indie browser games from ${fmt(T.developers)} developers in two months: what got in, why ${pct(T.rejected, T.submissions)}% did not, genres, hosting, and the ${best.length} best indie web games of 2026.`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Article', headline: `${title}: stats and the best indie browser games`, description: desc, url: abs(URL_PATH), datePublished: Y.snapshot, dateModified: Y.snapshot, inLanguage: 'en',
      author: { '@type': 'Organization', name: cfg.studio }, publisher: { '@type': 'Organization', name: cfg.name, url: abs('/') } },
    { '@context': 'https://schema.org', '@type': 'Dataset', name: `${title} submission data`, description: `Counts of indie web game submissions to ${cfg.name} by week, genre, hosting, network, phone support, rejection reason and discovery channel.`,
      url: abs(URL_PATH), distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: abs(URL_PATH + 'data.json') }],
      temporalCoverage: `${Y.window.from}/${Y.window.to}`, creator: { '@type': 'Organization', name: cfg.name, url: abs('/') }, isAccessibleForFree: true },
    { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Best indie web games of 2026', itemListOrder: 'https://schema.org/ItemListOrderDescending',
      itemListElement: best.map(x => ({ '@type': 'ListItem', position: x.rank, url: abs('/games/' + x.slug + '/'), name: x.g.title })) },
  ];
  textPage('state-of-indie-web-games-2026', title, html, desc, ld, 0.7, {
    eyebrow: 'Yearly report \u00b7 2026',
    seoTitle: 'State of Indie Web Games 2026: Stats and the Best Indie Browser Games',
    lead: `${fmt(T.submissions)} indie browser games reached us from ${dmyLong(Y.window.from)} to ${dmyLong(Y.window.to, true)}. Here is what got in, what did not and why, counted from our own data. Plus the ${best.length} best indie web games of the year.`,
    cta: `<a class="btn" href="#best-of-2026">Best of 2026</a><a class="ghost-cta" href="#submissions">The numbers</a>`,
  });
  const { best: _b, ...pub } = Y;
  write('state-of-indie-web-games-2026/data.json', JSON.stringify({ ...pub, best: best.map(x => ({ rank: x.rank, title: x.g.title, studio: x.g.studio || '', url: abs('/games/' + x.slug + '/'), awards: x.awards })), source: abs(URL_PATH) }, null, 1));
  globalThis.YEAR_REPORT = { url: URL_PATH, best };
}

textPage('about', 'About us', `<div class="sg-proof home-proof"><a href="${u('/all/')}"><b>${roundedCount.toLocaleString('en-US')}+</b><span>games</span></a><a href="${u('/all/')}"><b>${activeCats.length}</b><span>categories</span></a><a href="${ur('/indie-games/')}"><b>${INDIE_N.toLocaleString('en-US')}</b><span>indie games</span></a><a href="${ur('/our-games/')}"><b>${ours.length}</b><span>made by us</span></a></div>
<h2>Our team</h2>
<div class="ab-who"><div class="ab-badge" aria-hidden="true">MP</div><div class="ab-who-t">
<p class="ab-name">Marko Plav\u0161i\u0107 <span>Founder, ${esc(cfg.studio)} \u00b7 Novi Sad, Serbia</span></p>
<p>Graduate engineer in entrepreneurial management. Since 2016 I have owned and run <a href="https://www.escaperoom.co.rs/" rel="noopener" target="_blank">Door 404</a>, an escape room in Novi Sad.</p>
<p>Designing an escape room is the same work as designing a game: you build puzzles, watch real people try them, and rewrite whatever does not work. That is why every developer game we publish gets played by a person.</p>
<p>I also design escape games and outdoor adventures, have published Android and web games, wrote a book, and have run SEO and Google Ads for my own businesses since 2016 (Google Ads certified). Before that, six years in banking. And a gamer my whole life, which is the real reason this site exists.</p>
<p class="ab-links"><a class="ghost-cta" href="https://www.linkedin.com/in/marko-plav%C5%A1i%C4%87-6629709b/" rel="noopener" target="_blank">LinkedIn</a><a class="ghost-cta" href="${u('/contact/')}">contact@ilovewebgames.com</a></p>
</div></div>
<div class="ab-who"><div class="ab-badge" aria-hidden="true">I</div><div class="ab-who-t">
<p class="ab-name">Ivana <span>Games and books reviewer</span></p>
<p>Ivana reviews the games sent to us here and the books on <a href="https://iloveallbooks.com/" rel="noopener" target="_blank">I Love All Books</a>.</p>
</div></div>
<h2>How a game gets on this site</h2>
<div class="dev-hub">
<div class="dev-tile" data-ico="\u{1F501}"><b>From our partners, every day</b><span>Most of the catalogue comes from Playgama, GameMonetize and GamePix. The list refreshes daily, family filters run on every game, and we write our own tips and FAQ for each page.</span></div>
<a class="dev-tile" data-ico="\u{1F50E}" href="${ur('/submit-game/')}"><b>From developers, played by a person</b><span>Games sent through the submit form are checked to see that they run, embed and are family-friendly, and a person plays every one we publish. Copies of other people's characters, empty games, non-English games and games without a cover we may show on their card are turned down.</span></a>
<div class="dev-tile" data-ico="\u{1F3C5}"><b>Credit where it belongs</b><span>Every accepted indie game gets its own page that names the developer and links back to them. We take no share of what the developer earns.</span></div>
</div>
<h2>What makes us different</h2>
<div class="dev-hub">
<div class="dev-tile" data-ico="\u{1F512}"><b>Family-friendly</b><span>No adult content, gambling or hate. Games for younger players have their own Kids category.</span></div>
<div class="dev-tile" data-ico="\u{23F1}"><b>Instant play</b><span>No downloads, no account, no installs. Click and play.</span></div>
<div class="dev-tile" data-ico="\u{1F30D}"><b>Fast on phones</b><span>A light site that works on slow connections, in six languages.</span></div>
</div>
<p>The games are free for you because they show short ads, which support the developers who make them and keep this site running.</p>
<div class="dev-end"><p>Questions, ideas or a game of your own?</p><a class="btn" href="${u('/contact/')}">Get in touch</a></div>`, `About ${cfg.name}: free online games by ${cfg.studio}.`, [{ '@context': 'https://schema.org', '@type': 'ProfilePage', url: abs('/about/'), name: `About ${cfg.name}`,
    mainEntity: { '@type': 'Person', '@id': 'https://ilovewebgames.com/about/#marko', name: 'Marko Plav\u0161i\u0107', url: abs('/about/'),
      jobTitle: 'Founder of I Love Web Games and Door 404', description: 'Owner of Door 404 escape room in Novi Sad since 2016; graduate engineer in entrepreneurial management; designs escape games and publishes Android and web games.',
      alumniOf: { '@type': 'CollegeOrUniversity', name: 'Univerzitet za menad\u017ement Bra\u0107a Kari\u0107' },
      worksFor: { '@type': 'Organization', name: cfg.studio, url: 'https://www.escaperoom.co.rs/' },
      knowsAbout: ['Game design', 'Escape room design', 'HTML5 games', 'SEO', 'Google Ads'],
      sameAs: ['https://www.linkedin.com/in/marko-plav%C5%A1i%C4%87-6629709b/', 'https://plavans.itch.io', 'https://x.com/ILoveWebGames'] } }], 0.2, { eyebrow: 'About us', lead: `${esc(cfg.name)} is a free online games website made by <strong>${esc(cfg.studio)}</strong>, an independent game studio from Novi Sad, Serbia. We build our own browser games and bring you the best free HTML5 games from trusted partners and indie developers.`, cta: `<a class="btn" href="${ur('/our-games/')}">Our games</a><a class="ghost-cta" href="${ur('/indie-games/')}">Indie games</a>` });

{
  const subj = encodeURIComponent('Game submission: <your game title>');
  const body = encodeURIComponent('Game title:\nGame URL (HTML5, playable in an iframe):\nStudio / developer name:\nYour website or store page:\nGenre:\nWorks on mobile? (yes/no):\nShort description (2-3 sentences):\nHow to play:\nThumbnail / cover image link (512x384 or larger):\n\nI confirm I made this game or have the rights to publish it: yes\n');
  const SB_URL = 'https://pxjlcbjwdalctlyeljql.supabase.co';
  const SB_KEY = 'sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k';
  const JAM_FORM = readJSON(path.join(ROOT, 'data/jam.json'), null);
  const form = `<p class="sg-jam" id="sg-jam" hidden><b>Game Jam entry: ${esc((JAM_FORM || {}).theme || '')}</b> This game is entered in the jam.</p>
<script>(function(){var m=/[?&]jam=([0-9-]+)/.exec(location.search),d=new Date().toISOString().slice(0,10);if(m&&m[1]===${JSON.stringify((JAM_FORM || {}).from || '').replace(/</g, '')}.slice(0,7)&&d>=${JSON.stringify((JAM_FORM || {}).from || '')}&&d<=${JSON.stringify((JAM_FORM || {}).until || '')})document.getElementById('sg-jam').hidden=false;})();</script>
<form id="sg" class="sg-form" novalidate>
<div class="sg-row"><label for="sg-title">Game title <b>*</b></label><input id="sg-title" name="title" maxlength="120" autocomplete="off" required></div>
<div class="sg-row"><label for="sg-url">Game URL</label><input id="sg-url" name="url" type="url" maxlength="400" placeholder="https://" autocomplete="off"><small>Direct link to the playable build, embeddable in an iframe. Keep your own ad and analytics tags in it.</small></div>
<div class="sg-row"><label for="sg-zip">Or upload your build</label><input id="sg-zip" name="zip" type="file" accept=".zip"><small>No hosted link? A ZIP with index.html, 50 MB max. Only our team can see it, and nothing is published before we check it.</small></div>
<div class="sg-row"><label for="sg-cover">Cover image</label><input id="sg-cover" name="cover" type="file" accept="image/jpeg,image/png,image/webp"><small>JPG, PNG or WebP, 2 MB max. 1280&times;800 (16:10) works best. Every game needs a cover we may show on its card (or screenshots we can make one from). Without it we do not list the game.</small></div>
<div class="sg-row"><label for="sg-thumb">Or a link to the cover image</label><input id="sg-thumb" name="thumb" type="url" maxlength="400" placeholder="https://" autocomplete="off"></div>
<div class="cc-mini" id="cc-mini" hidden></div>
<script>(function(){var f=document.getElementById('sg-thumb'),file=document.getElementById('sg-cover'),box=document.getElementById('cc-mini');if(!f||!box)return;var last='';
function show(html){box.hidden=false;box.innerHTML=html;}
function check(){var u=file.files[0]?URL.createObjectURL(file.files[0]):f.value.trim();if(!u||u===last)return;last=u;if(!/^(https?|blob):/i.test(u)){box.hidden=true;return;}
var img=new Image();img.onload=function(){var W=img.naturalWidth,H=img.naturalHeight,ar=W/H,items=[];
items.push(W>=1280&&H>=800?['ok','Size '+W+'x'+H+': sharp on every screen.']:W>=640&&H>=400?['warn','Size '+W+'x'+H+': fine, but 1280x800 or more looks sharper.']:['bad','Size '+W+'x'+H+': too small, it will look blurry. Use at least 640x400.']);
items.push(Math.abs(ar-1.6)<.08?['ok','Shape 16:10: fills the card.']:['warn','Shape is not 16:10. The whole image still shows, with a darker fill around it.']);
var esc=function(t){return String(t).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
show('<div class="cc-mini-t" style="--bg:url(&quot;'+esc(u)+'&quot;)"><img src="'+esc(u)+'" alt=""></div><div><b>Your cover in our grid</b><ul>'+items.map(function(i){return '<li class="cc-'+i[0]+'">'+(i[0]==='ok'?'\u2705 ':i[0]==='warn'?'\u26A0\uFE0F ':'\u274C ')+esc(i[1])+'</li>';}).join('')+'</ul><a href="${ur('/cover-check/')}" target="_blank" rel="noopener">Full cover check (contrast, borders, Poki and CrazyGames sizes) \u203A</a></div>');};
img.onerror=function(){show('<div><b>We could not open that image.</b><ul><li>\u26A0\uFE0F Check that the link opens the image itself (it should end in .png, .jpg or .webp).</li></ul></div>');};img.src=u;}
f.addEventListener('change',check);file.addEventListener('change',check);f.addEventListener('blur',check);})();</script>
<div class="sg-row"><label for="sg-trailer">Trailer or gameplay video (optional)</label><input id="sg-trailer" name="trailer_url" type="url" maxlength="400" placeholder="https://youtube.com/&hellip;" autocomplete="off"><small>YouTube, itch, a video file, anything. If your game gets a YouTube Short on our channel, we cut it from your trailer in our style. We may also use short clips from it in videos that promote our site, with your game&rsquo;s name.</small></div>
<!--price-->
<div class="sg-two">
<div class="sg-row"><label for="sg-studio">Studio / developer</label><input id="sg-studio" name="studio" maxlength="120" autocomplete="off"><small>The name we credit you under.</small></div>
<div class="sg-row"><label for="sg-site">Your website or store page</label><input id="sg-site" name="site" type="url" maxlength="300" placeholder="https://" autocomplete="off"><small>We link to it from your game page.</small></div>
</div>
<div class="sg-two">
<div class="sg-row"><label for="sg-genre">Genre</label><input id="sg-genre" name="genre" maxlength="60" placeholder="puzzle, racing, .io&hellip;" autocomplete="off"></div>
<div class="sg-row"><label for="sg-mobile">Works on mobile?</label><select id="sg-mobile" name="mobile"><option value="">Select&hellip;</option><option value="yes">Yes, touch controls</option><option value="no">Desktop only</option></select></div>
</div>
<fieldset class="sg-net">
<legend>Is your game already on a distribution network?</legend>
<p class="sg-net-why">If it is on Playgama, GameMonetize or GamePix, we take that version &mdash; the network then pays you for every play on our site too, on top of what the game already earns for you elsewhere.</p>
<div class="sg-two">
<div class="sg-row"><label for="sg-network">Network</label><select id="sg-network" name="network"><option value="">Not yet / not sure</option><option value="playgama">Playgama</option><option value="gamemonetize">GameMonetize</option><option value="gamepix">GamePix</option><option value="other">Another network</option></select></div>
<div class="sg-row"><label for="sg-network-url">Link to the game on that network</label><input id="sg-network-url" name="network_url" type="url" maxlength="400" placeholder="https://" autocomplete="off"></div>
</div>
<label class="sg-check"><input type="checkbox" id="sg-help" name="help_network"> <span>Not on a network yet &mdash; show me how to get on one. It is free, it takes about an afternoon, and it is money your game is not collecting today.</span></label>
</fieldset>
<div class="sg-row"><label for="sg-email">Your email <b>*</b></label><input id="sg-email" name="email" type="email" maxlength="160" autocomplete="email" required><small>We reply here with the link to your live game page.</small></div>
<div class="sg-row"><label for="sg-found">How did you find us?</label><select id="sg-found" name="found_via"><option value="">Choose (optional)</option><option value="search">Google or another search engine</option><option value="email">An email from you</option><option value="ai">An AI assistant (ChatGPT, Claude, Gemini…)</option><option value="developer">Another developer told me</option><option value="community">Reddit, Discord or a forum</option><option value="list">A list of game portals</option><option value="social">YouTube or social media</option><option value="other">Somewhere else</option></select></div>
<div class="sg-row"><label for="sg-desc">Short description <b>*</b></label><textarea id="sg-desc" name="description" rows="4" maxlength="3000" required></textarea><small>2&ndash;3 sentences in English, as you would like them to appear on the game page.</small></div>
<div class="sg-row"><label for="sg-instr">How to play</label><textarea id="sg-instr" name="instructions" rows="3" maxlength="2000"></textarea><small>Controls, goal, anything a new player should know.</small></div>
<div class="sg-row"><label for="sg-devnote">A note from you (optional)</label><textarea id="sg-devnote" name="dev_note" rows="3" maxlength="600" placeholder="How the game started, what you are proud of, what to try first&hellip;"></textarea><small>One to three sentences in your own words. We show it on your game page as a quote from the developer.</small></div>
<div class="sg-row"><label for="sg-shots">Screenshots (optional)</label><input id="sg-shots" name="shots" type="file" accept="image/jpeg,image/png,image/webp" multiple><small>Up to 3 images from the game, JPG, PNG or WebP, 2 MB each. We use them on your game page and for the cover.</small></div>
<div class="sg-row"><label for="sg-studioabout">About your studio (optional)</label><textarea id="sg-studioabout" name="studio_about" rows="3" maxlength="600" placeholder="Who you are, where you are based, what else you have made&hellip;"></textarea><small>A few lines for your studio page on our site.</small></div>
<label class="sg-check"><input type="checkbox" id="sg-rights" name="rights" required> <span>I made this game or I have the rights to publish it, and it contains no adult content, gambling or hate. <b>*</b></span></label>
<p class="sg-row sg-sellnote">Want to sell it too? <a href="${ur('/sell/')}">Use the Sell your game form</a>.</p>
<p class="sg-hp"><label>Leave this field empty <input name="nickname" tabindex="-1" autocomplete="off"></label></p>
<p><button class="btn big" type="submit" id="sg-send">Submit my game</button></p>
<p class="sg-msg" id="sg-msg" role="status" aria-live="polite"></p>
</form>
<div class="sg-done" id="sg-done" hidden><h2>Thanks &mdash; got it!</h2><p>Your game is in our review queue. We check every submission, usually within two days, and our team plays every game we publish. If we publish it, you get one email that already contains the link to the live game page. If you do not get an email saying your game is live, it was most likely not selected for one of the reasons listed further down under "What kind of games get rejected?".</p><p>Once your game is live, you can put it at the top of our homepage for ${FEATURED.days || 7} days.</p><p><a class="btn big" href="${ur('/featured/#ft-buy')}">Promote it: ${esc(FEATURED_PRICE_NOW)} / ${FEATURED.days || 7} days</a></p><p>Or <a href="${ur('/game-review/')}">get a review from our team</a> before you launch it elsewhere.</p><p id="sg-track-p" hidden><strong>Track your submission:</strong> <a id="sg-track-a" href="#"></a><br><small>Bookmark this link. It shows whether the game is in review, published or not selected.</small></p></div>
<script>
(function(){
  var f = document.getElementById('sg'); if (!f) return;
  var msg = document.getElementById('sg-msg'), btn = document.getElementById('sg-send');
  var EP = '${SB_URL}/rest/v1/game_submissions', KEY = '${SB_KEY}';
  var MAIL = '${esc(cfg.contactEmail)}';
  var PUB = ${JSON.stringify(Object.fromEntries(all.filter(g => g.community).map(g => [String(g.title).toLowerCase().replace(/[^a-z0-9]+/g, ''), g.slug]))).replace(/</g, '\\u003c')};
  (function(){
    var m = /[?&]track=([0-9a-f-]{36})/i.exec(location.search), box = document.getElementById('sg-status'); if (!m || !box) return;
    box.hidden = false; box.textContent = 'Checking your submission…';
    fetch('${SB_URL}/rest/v1/rpc/submission_status', { method: 'POST', headers: { 'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: m[1] }) })
      .then(function(r){ return r.ok ? r.json() : []; }).then(function(rows){
        var r = rows && rows[0];
        if (!r) { box.textContent = 'We could not find a submission for this link. If you sent it by email, just reply to that email and we will tell you where it stands.'; return; }
        var T = { in_review: ['In review', 'It is in our queue. We check every game, usually within two days of submission, and our team plays each one we publish.'],
                  published: ['Published', 'Your game is live. The link is in the email we sent you, and the game is on our indie games list.'],
                  removed: ['Removed', 'This game was published and later taken down. Reply to our email if you want to know why or send an updated build.'],
                  not_selected: ['Not selected this time', 'We checked it and decided not to publish this build. The usual reasons: it does not load inside an iframe, it is unfinished, or it is too close to a template. You are welcome to send an improved version or another game.'] }[r.status] || ['In review', ''];
        box.innerHTML = ''; var h = document.createElement('strong'); h.textContent = r.title + ' — ' + T[0]; var p2 = document.createElement('p'); p2.textContent = T[1] + ' (Submitted ' + r.submitted + '.)';
        box.appendChild(h); box.appendChild(p2); box.className = 'sg-status st-' + r.status;
        if (r.status === 'published') {
          var slug = PUB[String(r.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '')];
          if (slug) {
            var gu = '${abs('/games/')}' + slug + '/';
            var p3 = document.createElement('p'); var ga = document.createElement('a'); ga.href = gu; ga.textContent = gu; p3.appendChild(document.createTextNode('Your game page: ')); p3.appendChild(ga); box.appendChild(p3);
            var p4 = document.createElement('p'); p4.textContent = 'Want your visitors to see it is featured here? Paste this on your site. It links straight to your game page:'; box.appendChild(p4);
            var code = '<a href="' + gu + '" target="_blank" rel="noopener"><img src="${abs('/assets/featured-badge.svg')}" alt="Play it on ${esc(cfg.name)}" width="230" height="56"></a>';
            var pre = document.createElement('pre'); pre.className = 'bdg-code'; var cd = document.createElement('code'); cd.textContent = code; pre.appendChild(cd); box.appendChild(pre);
            var p5 = document.createElement('p'); var cb = document.createElement('button'); cb.type = 'button'; cb.className = 'btn'; cb.textContent = 'Copy the code';
            cb.addEventListener('click', function(){ var done = function(){ cb.textContent = 'Copied'; setTimeout(function(){ cb.textContent = 'Copy the code'; }, 1500); };
              if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, done);
              else { var rg = document.createRange(); rg.selectNodeContents(cd); var se = getSelection(); se.removeAllRanges(); se.addRange(rg); try { document.execCommand('copy'); } catch (e2) {} done(); } });
            p5.appendChild(cb); var more = document.createElement('a'); more.href = '${ur('/badge/')}?game=' + slug; more.textContent = 'More badges'; more.style.marginLeft = '14px'; p5.appendChild(more); box.appendChild(p5);
          } else { var a = document.createElement('a'); a.href = '${ur('/indie-games/')}'; a.textContent = 'See the indie games list'; box.appendChild(a); }
        }
        box.scrollIntoView({ block: 'center' });
      }).catch(function(){ box.textContent = 'We could not check the status right now. Please try again in a minute.'; });
  })();
  function v(n){ var el = f.elements[n]; return el ? String(el.value || '').trim() : ''; }
  function say(t, ok){ msg.textContent = t; msg.className = 'sg-msg ' + (ok ? 'ok' : 'bad'); }
  f.addEventListener('submit', function(e){
    e.preventDefault();
    if (v('nickname')) return;
    var d = { title: v('title'), url: v('url'), studio: v('studio'), site: v('site'), genre: v('genre'), mobile: v('mobile'),
              network: v('network'), network_url: v('network_url'), help_network: !!(f.elements['help_network'] && f.elements['help_network'].checked),
              description: v('description'), instructions: v('instructions'), thumb: v('thumb'), email: v('email'),
              rights: !!f.elements['rights'].checked, status: 'new',
              id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : undefined,
              found_via: v('found_via') || null, dev_note: v('dev_note') || null, trailer_url: v('trailer_url') || null, studio_about: v('studio_about') || null, referrer: ((v('price') ? 'sell=' + v('price') + ' | ' : '') + (v('paypal') ? 'paypal=' + v('paypal') + ' | ' : '') + (v('sale') ? 'discount=' + v('sale') + ' until ' + v('sale_until') + ' | ' : '') + (document.referrer || '') + ' | ' + (location.search || '')).slice(0, 300) };
    var info = {}; ['about','features','included','characters','languages','before','faq','note'].forEach(function(k){ if (v('info_' + k)) info[k] = v('info_' + k); });
    if (Object.keys(info).length) d.page_info = info;
    if (f.elements['paypal'] && !(Number(v('price')) >= 1 && /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(v('paypal')))) return say('Please add your price (from $1) and your PayPal email.', false);
    if ((v('sale') || v('sale_until')) && !(Number(v('sale')) >= 1 && Number(v('sale')) < Number(v('price')) && v('sale_until'))) return say('A discount needs a price lower than your price, and a last day.', false);
    if (d.title.length < 2) return say('Please tell us the title of your game.', false);
    var zip = f.elements['zip'].files[0];
    if (zip && !/\\.zip$/i.test(zip.name)) return say('The build must be a ZIP file.', false);
    if (zip && zip.size > 52428800) return say('The ZIP must be under 50 MB.', false);
    if (zip && !d.id) return say('This browser cannot upload files. Please send us a link instead.', false);
    if (zip && !d.url) d.url = '${SB_URL}/storage/v1/object/submissions/' + d.id + '/game.zip';
    if (!/^https?:\\/\\/.+\\..+/i.test(d.url)) return say('Please add a full link to the playable game, starting with https://, or upload a ZIP.', false);
    if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(d.email)) return say('Please add an email address we can reply to.', false);
    if (d.description.length < 30) return say('Please add a short description, at least a sentence or two.', false);
    if (!d.rights) return say('Please confirm you have the rights to publish this game.', false);
    if (d.site && !/^https?:\\/\\//i.test(d.site)) return say('Your website link should start with https://', false);
    if (d.network_url && !/^https?:\\/\\//i.test(d.network_url)) return say('The network link should start with https://', false);
    if (d.thumb && !/^https?:\\/\\//i.test(d.thumb)) return say('The thumbnail link should start with https://', false);
    if (d.trailer_url && !/^https?:\\/\\//i.test(d.trailer_url)) return say('The trailer link should start with https://', false);
    var cover = f.elements['cover'].files[0];
    if (cover && !/^image\\/(jpeg|png|webp)$/.test(cover.type)) return say('The cover must be JPG, PNG or WebP.', false);
    if (cover && cover.size > 2097152) return say('The cover must be under 2 MB.', false);
    if (f.elements['paypal'] && !cover && !d.thumb) return say('Please add a cover image: upload it or paste a link.', false);
    var files = Array.prototype.slice.call((f.elements['shots'] && f.elements['shots'].files) || []);
    if (files.length > 3) return say('Please choose up to 3 screenshots.', false);
    for (var i = 0; i < files.length; i++) {
      if (!/^image\\/(jpeg|png|webp)$/.test(files[i].type)) return say('Screenshots must be JPG, PNG or WebP.', false);
      if (files[i].size > 2097152) return say('Each screenshot must be under 2 MB.', false);
    }
    btn.disabled = true; say('Uploading images…', true);
    var folder = d.id || String(Date.now());
    var build = !zip ? Promise.resolve() : fetch('${SB_URL}/storage/v1/object/submissions/' + d.id + '/game.zip', { method: 'POST', headers: { 'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/zip', 'x-upsert': 'false' }, body: zip })
      .then(function(r){ if (!r.ok && r.status !== 409) throw new Error('upload ' + r.status); });
    var art = !cover ? Promise.resolve() : build.then(function(){ var p = folder + '/cover.' + cover.type.split('/')[1].replace('jpeg', 'jpg');
      return fetch('${SB_URL}/storage/v1/object/submission-shots/' + p, { method: 'POST', headers: { 'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': cover.type, 'x-upsert': 'false' }, body: cover })
        .then(function(r){ if (!r.ok) throw new Error('upload ' + r.status); d.thumb = '${SB_URL}/storage/v1/object/submission-shots/' + p; }); });
    (cover ? art : build).then(function(){ return Promise.all(files.map(function(file, i){
      var path = folder + '/' + (i + 1) + '.' + file.type.split('/')[1].replace('jpeg', 'jpg');
      return fetch('${SB_URL}/storage/v1/object/submission-shots/' + path, { method: 'POST', headers: { 'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': file.type, 'x-upsert': 'false' }, body: file })
        .then(function(r){ if (!r.ok) throw new Error('upload ' + r.status); return '${SB_URL}/storage/v1/object/submission-shots/' + path; });
    })); }).then(function(urls){ if (urls.length) d.screenshots = urls; say('Sending…', true); return fetch(EP, { method: 'POST', headers: { 'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' }, body: JSON.stringify(d) }); })
      .then(function(r){
        if (!r.ok) throw new Error('http ' + r.status);
        f.hidden = true; document.getElementById('sg-done').hidden = false;
        if (d.id) { var tl = '${abs('/submit-game/')}?track=' + d.id, ta = document.getElementById('sg-track-a'); ta.href = tl; ta.textContent = tl; document.getElementById('sg-track-p').hidden = false; }
        try { if (window.gtag) window.gtag('event', 'game_submission'); } catch (err) {}
        document.getElementById('sg-done').scrollIntoView({ behavior: 'smooth', block: 'center' });
      })
      .catch(function(){
        btn.disabled = false;
        say('We could not send that from your browser. Please email the same details to ' + MAIL + ' and we will pick it up from there.', false);
      });
  });
})();
<\/script>`;
  const sgFaq = [
    ['Can I sell my game here?', `Yes. Set a price in US dollars and we add a Buy button to your game page. The buyer pays with PayPal or a card, we email the download, and you get 80% of what we receive after PayPal's fee. See the Sell your game page.`],
    ['Does it cost anything to submit a game?', `No. Submitting is free, we do not charge a listing or review fee, and we do not take a share of what your game earns elsewhere. If you choose to sell it here, we keep 20% of those sales.`],
    ['Do I have to give you exclusivity?', `No. Your game can stay on your own site, on itch.io and on any other portal. Nothing you sign here stops you publishing it anywhere else.`],
    ['Do I get paid for the plays my game gets on your site?', `If your game is distributed through Playgama, GameMonetize or GamePix, yes: we take the network version, and the network pays you your developer share for every play here, the same way it does on any other portal. If you send us a direct link instead, we embed your own build from your own URL, so your own ad tags keep running and that revenue stays entirely yours.`],
    ['I am not on any network. Can you help me get on one?', `Yes, and it costs you nothing. Tick the box in the form and we will walk you through signing up and uploading your build. It usually takes an afternoon, and for most small games it is revenue that is simply not being collected today.`],
    ['Will you ever change or remove the ads in my game?', `Never. We do not repackage your build, we do not touch anyone's ad code, and a game sent as a link is not re-hosted. That is a rule here, and it is also a condition of every network we work with.`],
    ['Will you link back to my site?', `Yes. Every game we accept from a developer credits them, and if you give us your website or store page we link your name to it, so players who like the game can find the rest of your work.`],
    ['How long does the review take?', `Usually within two days. We check the game: it has to run, load in an iframe and be family-friendly. Our team plays every game we publish. You get one reply that already contains the link to your live game page. If you do not get an email saying your game is live, it was most likely not selected for one of the reasons listed below under rejected games.`],
    ['How do I know what happened to my submission?', `When you submit through the form you get a private tracking link. It shows whether the game is in review, published or not selected. We only send an email when a game is published, so the tracking link is the quickest way to check.`],
    ['What do you need from me — files, a build, a zip?', `Just a link to a playable HTML5 build. That means a URL that opens the game directly in a browser — something like yourdomain.com/game/index.html, your itch.io embed URL, your Newgrounds embed URL (the one that ends in /embed), or your Playgama, GameMonetize or GamePix game page. A link to a GameJolt or App Store page does not work on its own, because those do not give us an embeddable build. Send the link plus a short description and a cover image if you have one.`],
    ['Can I update or remove the game later?', `Yes. Because the game is loaded from your server, any update you publish is live here immediately, and one email is enough to have the page taken down.`],
    ['What kind of games get rejected?', `Games that will not load in an iframe, broken or unfinished builds (alpha or early beta), adult or gambling content, games that are not in English, and clones that reuse another studio's art, characters or title. If the game is still in development, finish it first — we can't hold a spot for a build that is not ready for players.`],
  ];
  const sgFaqHtml = sgFaq.map(([q, a]) => `<details class="faq-item"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
  const sgLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: sgFaq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  const sgIndie = all.filter(g => g.community).sort((a, b) => String(b.added).localeCompare(String(a.added)));
  // /game-check/: free portal-readiness check (Cloudflare Worker, tools/game-check/worker.js) + paid review by a person (19.12.2026)
  {
    const RV = readJSON(path.join(ROOT, 'data/review.json'), {});
    const promo = RV.promoUntil && TODAY <= RV.promoUntil && RV.promoPrice;
    const price = promo ? RV.promoPrice : RV.price;
    const payLink = (promo ? RV.promoLink : RV.regularLink) || '';
    // Review + Retest package (Marko 20.12.2026): retest within 7 days of the review
    const RT = RV.retest || null;
    const rtPrice = RT ? (promo && RT.promoPrice ? RT.promoPrice : RT.price) : '';
    const rtLink = RT ? ((promo && RT.promoPrice ? RT.promoLink : RT.regularLink) || '') : '';
    const rtBox = RT && rtLink ? `<div class="rv-pkg"><div><span class="eyebrow">Review + Retest</span><h3>Fix it, then let us check it again</h3><p>Everything in the review, plus a second round after you update the game: we play the new version the same way, check every fix one by one, give you a new score and a before/after video. Send the update within ${RT.days || 7} days of your report.</p><p class="gc-price">${promo && RT.promoPrice ? `<s>${esc(RT.price)}</s> ` : ''}<strong>${esc(rtPrice)}</strong> \u00b7 review + one retest${promo && RT.promoPrice ? ' \u00b7 Christmas price' : ''} \u00b7 <a href="${ur('/game-review/sample/retest/')}">see a sample retest</a></p></div><a class="btn big" href="${esc(rtLink)}" target="_blank" rel="noopener">Order review + retest \u2014 ${esc(rtPrice)}</a></div>` : '';
    // Launch Help (Marko 31.12.2026, $99): review + retest, portal kit and the Month promotion. Without a PayPal link the order goes by email.
    const LH = RV.launch;
    const lhBox = `<div class="rv-pkg" id="launch-help"><div><span class="eyebrow">Launch Help</span><h3>Get your game ready, then get it seen</h3><p>Review + Retest, a portal kit for up to three portals you choose (covers cut to the sizes they ask for from your art or screenshots, a title and description written for each, and a list of what each one still needs) and the <a href="${ur('/featured/')}">Month promotion</a> on ${esc(cfg.name)}. No portal or publication here is guaranteed. The promotion starts once your game is published here; if we do not publish it, we refund $29.</p><p class="gc-price"><strong>${esc(LH.price)}</strong> \u00b7 one-time</p></div><a class="btn big" href="${LH.link ? esc(LH.link) + '" target="_blank" rel="noopener' : `mailto:${esc(cfg.contactEmail)}?subject=${encodeURIComponent('Launch Help order')}&body=${encodeURIComponent('Game link:\nPortals you are aiming for:\n\nPlease send me a payment link.\n')}`}">Order Launch Help \u2014 ${esc(LH.price)}</a></div>`;
    const buyBtn = payLink
      ? `<a class="btn big" href="${esc(payLink)}" target="_blank" rel="noopener">Order a review \u2014 ${esc(price)}</a>`
      : `<a class="btn big" href="mailto:${esc(cfg.contactEmail)}?subject=${encodeURIComponent('Game review order')}&body=${encodeURIComponent('Game link:\n')}">Order a review \u2014 ${esc(price)}</a>`;
    textPage('game-review', 'HTML5 game review by our team', `
<div class="sg-proof"><div><b>30+ min</b><span>of play, computer and phone</span></div><div><b>${RV.days || 2} days</b><span>report by email</span></div><div><b>11</b><span>sections in every report</span></div><div><b>${esc(price)}</b><span>${promo ? 'Christmas price' : 'one-time'}</span></div></div>
<section class="gc-review" id="order">
<span class="eyebrow">Played by our team</span>
<h2>What is in the report</h2>
<p>Our team plays your game for at least 30 minutes, in two sessions, first as a new player who has never seen it and then again on a phone. You get a report that shows your game through a player's eyes, before you send it to Poki, CrazyGames, Playgama or any other portal.</p>
<div class="gc-grid">
<div><b>Score and verdict</b><span>A score out of 100 with separate marks for gameplay, controls, visuals and mobile, and a straight answer: ready for portals or not yet.</span></div>
<div><b>First-play diary</b><span>What we understood, where we got stuck, when it got fun and the exact moment a new player would quit, with timestamps.</span></div>
<div><b>The first 10 seconds</b><span>Would a portal player stay or close the tab? What the opening shows, and what to change so it holds people.</span></div>
<div><b>Cover, title and description</b><span>How your listing looks next to other games on a portal, scored, with a new title and description written for you.</span></div>
<div><b>Difficulty and progression</b><span>Is the tutorial clear, does it get harder at the right pace, is there a reason to keep playing.</span></div>
<div><b>Bugs, with steps</b><span>Every bug we hit, with how to reproduce it and a screenshot.</span></div>
<div><b>Phone and tablet</b><span>Touch controls, orientation, loading time and frame drops on a real phone.</span></div>
<div><b>Portal readiness</b><span>The full technical check explained, and which portals suit your game and what each will ask for.</span></div>
<div><b>Top 5 fixes</b><span>The five changes that will make the biggest difference, most important first.</span></div>
<div><b>Video of our playthrough</b><span>A private link to the recording of our first session, so you can watch a real player meet your game.</span></div>
<div><b>Ideas to make it stand out</b><span>Creative ideas from people who design games and escape rooms: a new look, power-ups, a story behind the game, a cover concept. Clearly marked as ideas, apart from the fixes.</span></div>
</div>
<p class="gc-price">${promo ? `<s>${esc(RV.price)}</s> ` : ''}<strong>${esc(price)}</strong> \u00b7 report by email within ${RV.days || 2} days${promo ? ` \u00b7 Christmas price until ${esc(new Date(RV.promoUntil + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }))}` : ''}</p>
${buyBtn}
${rtBox}
${lhBox}
<p class="gc-note">A review is a separate service. Buying one has no effect on whether we publish your game on ${esc(cfg.name)}: <a href="${ur('/submit-game/')}">submitting a game</a> stays free and every game is judged the same way.</p>
</section>
<h2>What a report looks like</h2>
<div class="gc-sample">
<p class="gc-s-h"><b>Example: 82/100</b> <span>Ready for portals, fix 2 things first</span></p>
<p class="gc-s-m">Gameplay 8 \u00b7 Controls 7 \u00b7 Visuals 9 \u00b7 Mobile 6</p>
<ul><li><b>0:00\u20130:40</b> The menu is clear and the first level starts fast.</li><li><b>2:10</b> We did not know where to go next. A new player would leave here.</li><li><b>6:00</b> The first boss is the best moment so far. Show it in your cover.</li></ul>
<p><b>Top 5 fixes</b> 1. Add an arrow to the first goal \u00b7 2. Bigger touch buttons \u00b7 3. \u2026</p>
<p><b>Your portal listing, rewritten</b> A new title and a 2-line description that say what the game is in one look.</p>
<p class="muted">Example layout. Your report is written for your game after we play it. <a href="${ur('/game-review/sample/')}">Read a full sample report \u2192</a> &middot; <a href="${ur('/game-review/sample/retest/')}">See a before/after retest \u2192</a></p>
</div>
<h2>How it works</h2>
<ol class="dev-steps"><li><strong>Order and paste your game link</strong> at checkout.</li><li><strong>We play it</strong> twice: once as a new player, once on a phone, and record the first session.</li><li><strong>You get the report</strong> by email within ${RV.days || 2} days, with the video link.</li></ol>
<h2>FAQ</h2>
<div class="faq-list">
<details class="faq-item"><summary>What do I get in a review?</summary><p>Our team plays your game for at least 30 minutes on a computer and a phone. You get an email report with a score, a first-play diary with timestamps, notes on the first 10 seconds, a new title and description, bugs with steps, the top 5 fixes, creative ideas (look, power-ups, story, cover concept) and a private video of our first session. It takes up to ${RV.days || 2} days.</p></details>\n<details class="faq-item"><summary>Can my game still be early or unfinished?</summary><p>Yes. A playable build is enough. The earlier you hear how a new player reacts, the cheaper it is to fix.</p></details>
<details class="faq-item"><summary>Does a review help my game get published here?</summary><p>No. Publishing is free and every submitted game is judged the same way. A review is only for you.</p></details>
${RT ? `<details class="faq-item"><summary>How does the retest work?</summary><p>With the Review + Retest package, you update your game after the report and send us the new link within ${RT.days || 7} days of the report. We play it again the same way and send a short follow-up: a new score, each fix checked, any new bugs and a before/after video.</p></details>` : ''}
<details class="faq-item"><summary>What if my game does not load?</summary><p>We tell you what went wrong and refund you in full, or review it once you send a working link. You can also change your mind: ask for a full refund any time before we send the report.</p></details>
</div>
<div class="dev-end"><p>Not sure portals can embed your build? Start with the free check.</p><a class="btn" href="${ur('/game-check/')}">Free game check</a></div>`, 'HTML5 game review by our team: we play your browser game for 30+ minutes on desktop and phone and send a report with a score, bugs, top fixes and a playthrough video.', [], 0.6, { eyebrow: 'For game developers', seoTitle: 'HTML5 Game Review Service: Full Report in 2 Days', lead: 'Find out how a new player really meets your game before you send it to Poki, CrazyGames or Playgama. Score, bugs, top 5 fixes and a video of our playthrough.', cta: `<a class="btn" href="#order">Order a review \u2014 ${esc(price)}</a><a class="ghost-cta" href="${ur('/game-review/sample/')}">See a sample report</a>` });
    textPage('game-review/sample', 'Sample game review: Ball Ball Away', fs.readFileSync(path.join(ROOT, 'data/review-sample.html'), 'utf8') + `<div class="dev-end"><p>Want this report for your game? Our team plays it for 30+ minutes on desktop and phone.</p><p class="muted">The team updated the game after this report.</p><div class="dev-next-b"><a class="btn" href="${ur('/game-review/')}#order">Order a review \u2014 ${esc(price)}</a><a class="btn" href="${ur('/game-review/sample/retest/')}">\u{1F501} See the retest: before and after</a></div></div>`, 'A real sample of our HTML5 game review: score, first-play diary, first 10 seconds, new title and description, difficulty, bugs with steps, phone check, portal readiness, top 5 fixes and a playthrough video.', [], 0.5, { eyebrow: 'Sample report', seoTitle: 'Sample HTML5 Game Review Report (Ball Ball Away)', lead: 'This is what a review from our team looks like, done on one of our own games. Every section, every bug and every screenshot is from real play.', cta: `<a class="btn" href="${ur('/game-review/')}#order">Get a review for your game</a><a class="ghost-cta" href="#rv-video">Watch the playthrough</a>` });
    // /cover-check/: free cover checker, runs in the browser, rules from Poki and CrazyGames docs (Marko 19.12.2026)
    textPage('cover-check', 'Will your game cover stand out?', coverCheckBody({ esc, ur, price, neighbours: ours.slice(0, 5).map(g => small(g.thumb)) }), 'Free game cover checker: size for Poki and CrazyGames, borders, contrast and clutter at thumbnail size, and a preview next to other games. Runs in your browser, nothing is uploaded.', [], 0.5, { eyebrow: 'Free tool for game developers', seoTitle: 'Free Game Cover Checker for Poki and CrazyGames', lead: 'Drop in your cover and see it the way players will: at real tile size, next to other games, checked against what Poki and CrazyGames ask for.' });
    // /game-review/sample/retest/: before/after retest of Ball Ball Away after the update (Marko 19.12.2026)
    textPage('game-review/sample/retest', 'Sample retest: Ball Ball Away, before and after', fs.readFileSync(path.join(ROOT, 'data/review-retest-sample.html'), 'utf8') + `<div class="dev-end"><p>Want to know what to fix first in your game? Our team plays it for 30+ minutes on desktop and phone.</p><a class="btn" href="${ur('/game-review/')}#order">Order a review \u2014 ${esc(price)}</a></div>`, 'Before and after: we retested Ball Ball Away after its update. New score 88/100 (was 74), the five fixes checked one by one, test-run numbers, new bugs and a side-by-side video.', [], 0.5, { eyebrow: 'Sample retest', seoTitle: 'Game Review Retest: Before and After (Ball Ball Away)', lead: 'The team fixed what our first report found. We played the new version the same way and measured what changed.', cta: `<a class="btn" href="#rv-video">Watch before and after</a><a class="ghost-cta" href="${ur('/game-review/sample/')}">Read the first report</a>` });
    textPage('game-check', 'Is your HTML5 game portal-ready?', `
<form class="gc-form" id="gc-form" autocomplete="off">
<label for="gc-url">Your game's link</label>
<div class="gc-row"><input id="gc-url" name="url" type="text" inputmode="url" spellcheck="false" autocapitalize="off" placeholder="https://yourgame.com/" required><button class="btn" type="submit">Check my game</button></div>
<small>The same link you would give a portal to embed. We load it once, the way a portal does; nothing is stored.</small>
</form>
<div class="gc-out" id="gc-out" hidden></div>
<h2>What the check looks at</h2>
<div class="dev-hub">
<div class="dev-tile" data-ico="\u{1F5BC}"><b>Can portals embed it?</b><span>X-Frame-Options and frame-ancestors rules that make portals show "refused to connect". The most common reason good games get turned down.</span></div>
<div class="dev-tile" data-ico="\u{1F512}"><b>HTTPS and mixed content</b><span>Portals run on HTTPS, so a game on http:// or one that loads http:// files is blocked by the browser.</span></div>
<div class="dev-tile" data-ico="\u23F1"><b>Phones, speed and weight</b><span>Viewport tag, first response time and how heavy the first page is, because most players arrive on a phone.</span></div>
<div class="dev-tile" data-ico="\u{1F517}"><b>No walls</b><span>Sign-up forms before play and pages full of outgoing links, two things most portals refuse.</span></div>
</div>
<h2>Four things to check yourself</h2>
<p>Our tool reads the page, it does not play the game. Before you submit, put your game in a frame on any test page and try these:</p>
<div class="dev-hub">
<div class="dev-tile" data-ico="\u2328\uFE0F"><b>Arrow keys and Space</b><span>They should move your player, not scroll the page around the game. Call preventDefault() on the keys you use.</span></div>
<div class="dev-tile" data-ico="\u{1F50A}"><b>Sound</b><span>Start it on the first click or tap, because browsers block it before that. Add a mute button.</span></div>
<div class="dev-tile" data-ico="\u{1F4F1}"><b>Phone screen</b><span>Play it upright and sideways. No button should be cut off, and nothing should need a keyboard.</span></div>
<div class="dev-tile" data-ico="\u{1F501}"><b>Restart</b><span>Lose and restart five times. If the game speeds up or slows down, an old loop is still running.</span></div>
</div>
<div class="dev-next"><p>Checking your listing too? The free cover check shows your cover at real tile size next to other games.</p><div class="dev-next-b"><a class="btn" href="${ur('/cover-check/')}">Free cover check</a></div></div>
<aside class="sg-feature gc-teaser"><div><p class="sg-feature-k">Played by our team</p><p class="sg-feature-t">The check reads your page. A <strong>review</strong> is our team playing your game for 30+ minutes on a computer and a phone: score, first-play diary, bugs, top 5 fixes and a video of our playthrough. ${promo ? `<s>${esc(RV.price)}</s> ` : ''}<strong>${esc(price)}</strong>.</p></div><a class="btn big" href="${ur('/game-review/')}">Get a review</a></aside>
<h2>FAQ</h2>
<div class="faq-list">
<details class="faq-item"><summary>Is the check really free?</summary><p>Yes. Use it as often as you like. It runs a few automatic checks on the first page of your game; it does not play the game.</p></details>
<details class="faq-item"><summary>My game passed. Will it be accepted on ${esc(cfg.name)}?</summary><p>Passing means a portal can technically embed it. We still check every submitted game and only publish complete, polished games with real depth${ACCEPT_1_IN ? `, about one in ${ACCEPT_WORD}` : ''}. Submitting is free.</p></details>
<details class="faq-item"><summary>Do you store my game link?</summary><p>No. The free check does not store anything.</p></details>
</div>
<div class="dev-end"><p>Ready? Send your game to ${esc(cfg.name)}. It's free and non-exclusive.</p><a class="btn" href="${ur('/submit-game/')}">Submit your game</a></div>
<script>
(function(){
  var API=${JSON.stringify(RV.checkerUrl || '')}, f=document.getElementById('gc-form'), out=document.getElementById('gc-out');
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  f.addEventListener('submit',function(e){
    e.preventDefault();
    var url=f.url.value.trim(); if(!/^https?:\\/\\//i.test(url)) url='https://'+url;
    var btn=f.querySelector('button'); btn.disabled=true; btn.textContent='Checking\u2026';
    out.hidden=false; out.innerHTML='<p class="gc-wait">Loading your game the way a portal does\u2026</p>';
    fetch(API+'?url='+encodeURIComponent(url)).then(function(r){return r.json();}).then(function(d){
      if(d.error){ out.innerHTML='<p class="gc-err">'+esc(d.error)+'</p>'; return; }
      var cls=d.score>=85?'ok':d.score>=60?'mid':'bad';
      var verdict=d.score>=85?'Portal-ready':d.score>=60?'Almost there':'Needs fixes before portals';
      var rows=d.checks.map(function(c){var ic=c.status==='pass'?'\u2705':c.status==='warn'?'\u26A0\uFE0F':'\u274C';return '<li class="gc-'+c.status+'"><span class="gc-ic">'+ic+'</span><div><b>'+esc(c.label)+'</b><span>'+esc(c.detail)+'</span></div></li>';}).join('');
      out.innerHTML='<div class="gc-score gc-'+cls+'"><b>'+d.score+'</b><div><strong>'+verdict+'</strong><span>'+esc(d.title||d.finalUrl)+'</span></div></div><ul class="gc-checks">'+rows+'</ul><p class="gc-next">'+(d.score>=85?'Looks good. <a href="${ur('/submit-game/')}">Submit it to us</a>, free.':'Want to know exactly what to fix? <a href="${ur('/game-review/')}">Get a review from our team</a>.')+'</p>';
      try{ window.gtag && gtag('event','game_check',{score:d.score}); }catch(e){}
    }).catch(function(){ out.innerHTML='<p class="gc-err">The checker could not be reached. Try again in a minute.</p>'; })
    .then(function(){ btn.disabled=false; btn.textContent='Check my game'; });
  });
})();
</script>`, 'Free check: can portals embed your HTML5 game? X-Frame-Options, HTTPS, mobile, speed. Plus a paid review where our team plays your game and tells you what to fix.', [], 0.6, { eyebrow: 'Free tool for game developers', seoTitle: 'HTML5 Game Portal Checker: Is Your Game Ready to Embed?', lead: 'Paste your game link and see in seconds whether Poki, CrazyGames, Playgama and other portals can embed it, and what to fix if they can\u2019t.', cta: `<a class="btn" href="#gc-url">Check my game</a><a class="ghost-cta" href="${ur('/game-review/')}">Get a review</a>` });
  }
  // /sell/: the submit form itself (one form, one script), with the price and the PayPal address on top
  const sellRows = `<div class="sg-two"><div class="sg-row"><label for="sg-price">Your price in US dollars <b>*</b></label><input id="sg-price" name="price" type="number" min="1" max="200" step="0.01" placeholder="4.99" required></div>
<div class="sg-row"><label for="sg-paypal">Your PayPal email <b>*</b></label><input id="sg-paypal" name="paypal" type="email" maxlength="120" required><small>We pay you here.</small></div></div>
<div class="sg-two"><div class="sg-row"><label for="sg-sale">Discount price</label><input id="sg-sale" name="sale" type="number" min="1" max="200" step="0.01" placeholder="2.99"><small>Optional. It needs both the price and the last day.</small></div>
<div class="sg-row"><label for="sg-sale-until">Discount until</label><input id="sg-sale-until" name="sale_until" type="date"></div></div>
<p class="sg-row"><small>The ZIP above is the full game, the one buyers get. If it does not run in a browser, add a link to a playable demo.</small></p>`;
  // /seller/ exists only once the Google client ID is in site.config.json (no dead sign-in button).
  if (cfg.googleClientId) textPage('seller', 'Seller dashboard', `<div id="seller" data-sb="${SB_URL}" data-key="${SB_KEY}" data-client="${esc(cfg.googleClientId)}"><p>For developers who sell here. Sign in with the Google account that uses the e-mail from your sell form.</p><div class="sl-login"></div><p class="sl-msg" role="status"></p><div class="sl-dash"></div></div><script src="${u('/assets/seller.js')}" defer></script>`, 'Your sales, earnings and payouts.');
  const infoRows = `<h3 class="sg-h">Your game page (optional, but it sells)</h3><div class="sg-row"><label for="sg-i-about">About this game</label><textarea id="sg-i-about" name="info_about" rows="6" maxlength="2500" placeholder="The story, what the buyer does, why it is worth the money"></textarea></div><div class="sg-row"><label for="sg-i-features">Key features</label><textarea id="sg-i-features" name="info_features" rows="3" maxlength="900" placeholder="One per line, what makes it special"></textarea></div><div class="sg-row"><label for="sg-i-included">What you get</label><textarea id="sg-i-included" name="info_included" rows="3" maxlength="900" placeholder="One per line: files, chapters, levels, extras"></textarea></div><div class="sg-row"><label for="sg-i-characters">Characters</label><textarea id="sg-i-characters" name="info_characters" rows="3" maxlength="900" placeholder="One per line: name, then who they are"></textarea></div><div class="sg-row"><label for="sg-i-languages">Languages</label><textarea id="sg-i-languages" name="info_languages" rows="1" maxlength="900" placeholder="English, Serbian"></textarea></div><div class="sg-row"><label for="sg-i-before">Before you play</label><textarea id="sg-i-before" name="info_before" rows="3" maxlength="900" placeholder="What the buyer needs, how long it takes, anything to know"></textarea></div><div class="sg-row"><label for="sg-i-faq">Questions and answers</label><textarea id="sg-i-faq" name="info_faq" rows="3" maxlength="900" placeholder="One per line: the question, then the answer"></textarea></div><div class="sg-row"><label for="sg-i-note">Developer note</label><textarea id="sg-i-note" name="info_note" rows="3" maxlength="900" placeholder="A few words from you"></textarea></div>\n`;
  const sellForm = form.replace(/<p class="sg-row sg-sellnote">.*?<\/p>\n/, '').replace('<label class="sg-check"><input type="checkbox" id="sg-rights"', m => infoRows + m).replace('<!--price-->', () => sellRows).replace('>Cover image</label>', '>Cover image <b>*</b></label>').replace('Submit my game', 'Sell my game').replace(/<fieldset class="sg-net">[\s\S]*?<\/fieldset>\n?/, '');
  if (!sellForm.includes('name="paypal"') || sellForm.split('name="price"').length !== 2 || sellForm.includes('sg-network')) throw new Error('sell form: price or PayPal field missing');
  textPage('sell', 'Sell your game', `<div class="sg-proof"><div><b>80%</b><span>is yours</span></div><div><b>$1+</b><span>you set the price</span></div><div><b>$10</b><span>monthly payout from</span></div><div><b>0</b><span>listing fee</span></div></div>
<div class="sg-send" id="sell-form"><div class="sg-card">${sellForm}</div>
<aside><p><a href="${ur('/games/better-world-alliance/')}">See an example of a game page</a></p><h3>How it works</h3>
<ol class="dev-steps"><li>Upload your game and its cover, set the price and add your PayPal email.</li><li>We check the game and put a Buy button on its page.</li><li>The buyer pays with PayPal or a card. We email the download within 24 hours.</li><li>Once a month we send you your money, when your balance is $10 or more.</li></ol>
${cfg.googleClientId ? `<h3>Already selling?</h3><p><a href="${ur('/seller/')}">Open your seller dashboard</a>: sales, earnings and payouts.</p>` : ''}
<h3>What you get</h3>
<ul><li>Your game page with your name, a Buy button and your price.</li><li>Your own studio page that lists all your games, with a link to your site.</li><li>A <a href="${ur('/badge/')}">badge</a> for your website that links to your game page.</li><li>Everything a free submission gets: a place in our New and Indie Spotlight lists, and your game can reach the Top 100 and become Indie Game of the Week.</li><li>A place for your game in our Shop, with the price on its card.</li><li>A link to follow your submission.</li></ul>
<p>The game page needs a version that plays in the browser: a free demo is enough.</p>
<h3>Good to know</h3>
<p>You get 80% of what we receive after PayPal's fee, and refunds are taken out of that balance. The game stays yours: sell it anywhere else too, and ask us to stop at any time. Sell only what you made or have the right to sell. To start or change a discount later, just email us the sale price and the last day.</p>
<p>If a download does not arrive or does not work, the buyer gets a full refund within 14 days.</p>
<p class="muted">Questions: <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a></p></aside></div>`, `Sell your indie game on ${cfg.name}: upload it, set the price and get 80%.`, [], 0.5, { banner: sellBanner('h1', '#sell-form') });
  textPage('submit-game', 'Submit Your HTML5 Game', `<div class="sg-status" id="sg-status" hidden></div>
<div class="sg-proof">${submittedLabel() ? `<div><b>${submittedLabel()}</b><span>games submitted</span></div>` : `<div><b>${INDIE_STUDIOS.toLocaleString('en-US')}</b><span>independent developers</span></div>`}<div><b>${INDIE_N.toLocaleString('en-US')}</b><span>indie games published</span></div><div><b>2 days</b><span>typical review time</span></div><div><b>$0</b><span>fees, and no revenue cut</span></div></div>
<aside class="sg-feature${/christmas/i.test(FEATURED_PROMO?.label || '') ? ' sg-xmas' : ''}"><div>${/christmas/i.test(FEATURED_PROMO?.label || '') ? `<b class="sg-xmas-h">${esc(FEATURED_PROMO.label)}</b>` : ''}<p class="sg-feature-k">Already published here?</p><p class="sg-feature-t">Put your game in the large banner and the <strong>Sponsored</strong> row at the top of the homepage for ${FEATURED.days || 7} days${FEATURED_PROMO ? ` — <s>${esc(FEATURED.price || '$9')}</s> <strong>${esc(FEATURED_PROMO.price)}</strong> until ${esc(new Date(FEATURED_PROMO.until + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }))}` : `, ${esc(FEATURED.price || '$9')}`}. Never required, and never part of the review.</p></div><a class="btn big" href="${ur('/featured/')}">Promote</a></aside>
<div class="dev-next"><p>Not sure portals can embed your build? The free portal check takes a few seconds. Want to hear how players see it? Our team can review it.</p><div class="dev-next-b"><a class="btn" href="${ur('/game-check/')}">Free portal check</a><a class="ghost-cta" href="${ur('/game-review/')}">Get a review</a></div></div>
<h2>Recently published from developers like you</h2>
<div class="grid">${sgIndie.slice(0, 6).map(g => card(g)).join('')}</div>
<p><a href="${ur('/indie-games/')}">See all indie games</a></p>
<h2>What you get</h2>
<div class="dev-hub sg-get">
<div class="dev-tile" data-ico="\u{1F4B8}"><b>It costs nothing</b><span>No listing fee and no review fee. We take no share of what your game earns elsewhere.</span></div>
<div class="dev-tile" data-ico="\u{1F6D2}"><b>Sell it here, if you want</b><span>Set your price and get 80% of every sale after PayPal's fee. <a href="${ur('/sell/')}">How selling works</a></span></div>
<div class="dev-tile" data-ico="\u{1F512}"><b>Your build stays yours, untouched</b><span>We never repackage a game and never strip anyone's ads. If you send us a direct link, it is not re-hosted: it is embedded from your own URL and your own ad tags keep running exactly as they do on your site.</span></div>
<div class="dev-tile" data-ico="\u{1F501}"><b>Non-exclusive, and reversible</b><span>Publish the same game anywhere else you like, and one email is enough to have it removed.</span></div>
<div class="dev-tile" data-ico="\u{1F4B0}"><b>You get paid for the plays you get here</b><span>If your game is on Playgama, GameMonetize or GamePix, we take that version, and the network pays you your developer share for every play on our site &mdash; on top of whatever the game already earns you elsewhere. Not on a network yet? Tick the box in the form and we will walk you through it for free.</span></div>
<div class="dev-tile" data-ico="\u{1F4C4}"><b>Your own game page</b><span>Title, description, how to play, FAQ and screenshots &mdash; built to be found on Google, not buried in a list.</span></div>
<div class="dev-tile" data-ico="\u{1F4DD}"><b>A guide written from actually playing your game</b><span>We play it, then write the tips and FAQ on your page ourselves, so the page says something real about your game instead of repeating your store text.</span></div>
<div class="dev-tile" data-ico="\u{1F3E0}"><b>Your own studio page</b><span>Every developer we publish gets a page of their own at <code>/studio/your-name/</code>: all your games here, our notes from playing them, and a dofollow link to your site. See <a href="${ur('/studio/panda-games/')}">Panda Games</a> or <a href="${ur('/studio/splinters/')}">Splinters</a> for how it looks.</span></div>
<div class="dev-tile" data-ico="\u{1F30D}"><b>Your page in six languages</b><span>We translate the game page into Spanish, Portuguese, German, French and Chinese at no cost to you.</span></div>
<div class="dev-tile" data-ico="\u{1F517}"><b>A link back to you</b><span>Your game page credits you as the developer and links your name to your site or store page. If you want to return the favor, we have <a href="${ur('/badge/')}">free badges</a> you can paste on your own site.</span></div>
<div class="dev-tile" data-ico="\u{1F4F0}"><b>News here and a post on X</b><span>Every game we publish gets its own item on our <a href="${ur('/news/')}">News page</a> and a post on <a href="https://x.com/ILoveWebGames" rel="noopener" target="_blank">our X account</a>, tagging you if you are on X.</span></div>
<div class="dev-tile" data-ico="\u{1F9ED}"><b>Listed where players look</b><span>Your game is placed in the matching categories and themed collections, next to games people already play here.</span></div>
<div class="dev-tile" data-ico="\u{1F3C6}"><b>A shot at an award</b><span>Indie Game of the Day, Week and Month are picked only from developer submissions, each with a <a href="${ur('/badge/')}">winner badge</a> you can put on your own site.</span></div>
<div class="dev-tile" data-ico="\u{1F50E}"><b>A tracking link</b><span>After you submit you get a private link that shows whether your game is in review, published or not selected. No guessing, no chasing us by email.</span></div>
<div class="dev-tile" data-ico="\u{1F4E3}"><b>Optional: a featured slot</b><span>Once your game is live you can put it in the Sponsored row of our homepage for ${FEATURED.days || 7} days, ${esc(FEATURED_PRICE_NOW)}. Never required, never part of the review. <a href="${ur('/featured/')}">How it works</a>.</span></div>
</div>
<h2>What we are looking for</h2>
<ul class="dev-nots dev-yes"><li>HTML5 / WebGL games that run in a browser and can be embedded in an iframe</li><li>Games you made yourself or have the rights to publish</li><li>Family-friendly content: no adult content, gambling or hate</li><li>Works on desktop; mobile support is a big plus</li></ul>
<h2>What we turn down</h2>
<p>${ACCEPT_1_IN ? `We publish roughly one game in ${ACCEPT_WORD}, so` : 'Many games do not make it, so'} here is what usually does not make it. Check before you spend time on the form:</p>
<ul class="dev-nots dev-long"><li><strong>Daily guess-the-word, guess-the-number or guess-the-picture clones.</strong> One puzzle a day built on a familiar template is not enough for a game page.</li><li><strong>A handful of levels.</strong> Three or four small puzzles, or a demo that ends after a minute, is too thin. Send it when there is a real game to play.</li><li><strong>Pure-luck toys, joke pages and parody sites.</strong> If the player has no decisions to make, it is not for us.</li><li><strong>A whole site instead of a game.</strong> Links to another portal, or to a page with sign-up, log-in and premium menus around the game, cannot be embedded. Send the direct link to the game alone.</li><li><strong>Menus that are not in English.</strong> Other languages are welcome as an option, but a player must be able to start and play in English.</li><li><strong>Other people's brands.</strong> Games built on characters, teams or logos you do not have the rights to.</li></ul>
<p>Not selected does not mean never: fix the reason and send the game again. Before you send it, go through our <a href="${ur('/developers/#before-you-submit')}">eight technical checks</a>.</p>
<p><strong>Still a prototype?</strong> Get feedback first on <a href="https://gogashare.com/en/" target="_blank" rel="noopener">Gogashare</a>, a free site from Japan where makers play each other's unfinished browser games. When the game is finished, send it to us.</p>
<h2>Send us your game</h2>
<div class="sg-send"><div class="sg-card">${form}</div>
<aside><h3>How it works</h3>
<ol class="dev-steps"><li>You fill in the form (or email <a href="mailto:${esc(cfg.contactEmail)}?subject=${subj}&amp;body=${body}">${esc(cfg.contactEmail)}</a> if you prefer) and get a tracking link.</li><li>We check quality, performance and content, usually within two days, and our team plays every game we publish. Not sure your build will load inside another site? Run through our <a href="${ur('/html5-game-iframe-checklist/')}">iframe checklist</a> first.</li><li>If it fits, we publish it with a link and credit back to you, and reply with the link to the live game page.</li></ol>
<h3>Good to know</h3>
<p>With a direct link, the game stays on your server or your distribution platform. If you upload a ZIP, we host the files you send. Either way you can ask us to remove your game at any time. Games from other people that you do not own will not be accepted.</p>
<p class="muted">We only use the details you send here to review your game and reply to you. Nothing is shared with third parties. See our <a href="${ur('/privacy/')}">privacy policy</a>.</p>
</aside></div>
<h2>Questions developers ask</h2>
<div class="faq-list">${sgFaqHtml}</div>
<h2>Where else should you publish?</h2>
<p>We are non-exclusive, so put your game everywhere it fits. Our <a href="${ur('/publish-html5-game/')}">guide to HTML5 game portals</a> compares revenue share, exclusivity and payouts on Poki, CrazyGames, Playgama, GamePix, GameMonetize, itch.io and more.</p>
<div class="dev-end"><p>Already published here? Pin your game at the top of the homepage for a week, with a YouTube Short and 3 posts on X.</p><a class="btn" href="${ur('/featured/')}">Promote</a></div>`,
    `Free place to publish your HTML5 or WebGL browser game: non-exclusive, your ads untouched, and you can sell it here. We check it within about two days, and if it fits you get your own game page with a dofollow link back.`,
    [sgLd], 0.9,
    { art: fanArt(), eyebrow: 'For game developers', seoTitle: 'Submit Your HTML5 Game Free: Reviewed in 2 Days',
      lead: `Made a browser game? Put it in front of the players on <strong>${esc(cfg.name)}</strong> &mdash; free and non-exclusive, and you can sell it here too. We check every game that comes in, usually within two days, and our team plays every game we publish.`,
      cta: `<a class="btn" href="#sg">Submit your game</a><a class="ghost-cta" href="${ur('/developers/')}">Everything for developers</a>` });
}

// DEVELOPER HUB + IFRAME CHECKLIST
{
  const n = INDIE_N.toLocaleString('en-US');
  // Japanese developers page, translated by Masato of Gogashare (23.12.2026); counts and price come from the build
  const devAlt = ['en', 'ja', 'x-default'].map(l => `<link rel="alternate" hreflang="${l}" href="${abs(l === 'ja' ? '/ja/developers/' : '/developers/')}">`).join('\n');
  {
    const ja = fs.readFileSync(path.join(ROOT, 'data/pages/developers-ja.html'), 'utf8')
      .replaceAll('{{BASE}}', B).replaceAll('{{INDIE}}', String(n)).replaceAll('{{DAYS}}', String(FEATURED.days || 7)).replaceAll('{{PRICE}}', esc(FEATURED_PRICE_NOW));
    if (ja.includes('{{')) throw new Error('developers-ja.html: unknown token');
    write('ja/developers/index.html', layout({ title: `ゲーム開発者の方へ | ${cfg.name}`,
      desc: 'I Love Web Gamesは、HTML5／WebGLゲームを厳選して掲載するポータルです。インディー開発者がブラウザゲームを無料で公開できます。非独占で、収益から差し引くこともありません。投稿の流れ、チェックツール、公開先の比較など、必要な情報をまとめています。',
      canonical: abs('/ja/developers/'), body: ja, altTags: devAlt }).replace('<html lang="en">', '<html lang="ja">'));
    addUrl('/ja/developers/', 0.6);
  }
  textPage('developers', 'For Game Developers', `<div class="sg-proof"><div><b>${n}</b><span>indie games published</span></div><div><b>${INDIE_STUDIOS.toLocaleString('en-US')}</b><span>independent developers</span></div>${submittedLabel() ? `<div><b>${submittedLabel()}</b><span>games submitted</span></div>` : ''}${PLAYS_28 ? `<div><b>${PLAYS_28.toLocaleString('en-US')}</b><span>game plays in the last 28 days</span></div>` : ''}</div>
<div class="dev-hub">
<a class="dev-tile" data-ico="\u{1F4E4}" href="${ur('/submit-game/')}"><b>Submit your game</b><span>Free, non-exclusive, no revenue cut. We check it, usually within two days, and our team plays every game we publish. ${n} indie games published so far.</span></a>
<a class="dev-tile" data-ico="\u{1F50E}" href="${ur('/game-check/')}"><b>Free portal check</b><span>Paste your game link and see in seconds whether portals can embed it: iframe rules, HTTPS, mobile, speed.</span></a>
<a class="dev-tile" data-ico="\u{1F5BC}" href="${ur('/cover-check/')}"><b>Free cover check</b><span>Drop in your cover and see it at real tile size next to other games, checked against what Poki and CrazyGames ask for.</span></a>
<a class="dev-tile" data-ico="\u{1F3AE}" href="${ur('/game-review/')}"><b>Get a review</b><span>Our team plays your game for 30+ minutes on a computer and a phone and sends a report with bugs, top fixes and a playthrough video.</span></a>
<a class="dev-tile" data-ico="\u{2705}" href="${ur('/html5-game-iframe-checklist/')}"><b>Iframe checklist</b><span>Ten things to check so your build loads and plays correctly inside any portal, not only ours.</span></a>
<a class="dev-tile" data-ico="\u{1F310}" href="${ur('/publish-html5-game/')}"><b>Where to publish an HTML5 game</b><span>Poki, CrazyGames, Playgama, GamePix, itch.io and more, compared: revenue share, exclusivity, review, payouts.</span></a>
<a class="dev-tile" data-ico="\u{1F3AE}" href="${ur('/indie-games/')}"><b>Indie games on the site</b><span>Every developer-submitted game we have published, by month, with credit and a link to each developer.</span></a>
<a class="dev-tile" data-ico="\u{1F3C6}" href="${ur('/state-of-indie-web-games-2026/')}"><b>State of Indie Web Games 2026</b><span>What ${Y26.totals.submissions.toLocaleString('en-US')} submissions (up to ${new Date(Y26.window.to + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}) taught us: what gets in, the top reasons for a no, genres, hosting, and the 20 best indie games of the year.</span></a>
<a class="dev-tile" data-ico="\u{1F3C5}" href="${ur('/badge/')}"><b>Badges</b><span>"Featured on" and Indie Game of the Day, Week, Month and Year badges for your own site.</span></a>
<a class="dev-tile" data-ico="\u{1F4E3}" href="${ur('/featured/')}"><b>Pin your game at the top</b><span>Already published here? ${FEATURED.days || 7} days at the top of our homepage, plus a YouTube Short and 3 posts on X, ${esc(FEATURED_PRICE_NOW)}.</span></a>
<a class="dev-tile" data-ico="\u{2709}\u{FE0F}" href="mailto:${esc(cfg.contactEmail)}"><b>Talk to us</b><span>${esc(cfg.contactEmail)}. Updates, removals, a new build, a question about your page.</span></a>
</div>
<h2>How publishing here works</h2>
<ol class="dev-steps"><li><strong>You send a link</strong> to a playable build through the <a href="${ur('/submit-game/')}">submit form</a> and get a private tracking link.</li><li><strong>We check it.</strong> It has to load in an iframe, be finished and be family-friendly.</li><li><strong>We build your page.</strong> Title, description, how to play, plus tips and an FAQ we write ourselves after playing. The page credits you and links to your site, and you also get a <a href="${ur('/studio/panda-games/')}">studio page</a> that collects all your games here with our notes.</li><li><strong>It goes live</strong> in the matching categories, on the indie games list, on our <a href="${ur('/news/')}">News page</a> and on our X account, and in the rotation for Indie Game of the Day, Week and Month.</li><li><strong>You stay in control.</strong> The game keeps loading from your server or your network, your ads are untouched, and one email removes it.</li></ol>
<h2 id="before-you-submit">Before you submit: eight checks</h2>
<p>These are the things we check before a game goes live. In our <a href="${ur('/state-of-indie-web-games-2026/#rejections')}">2026 numbers</a>, four in ten turned-down games failed one of the first six.</p>
${submitChecksHtml()}
<p><strong>Still a prototype?</strong> Get feedback first on <a href="https://gogashare.com/en/" target="_blank" rel="noopener">Gogashare</a>, where makers play each other's unfinished browser games for free. We only publish finished games, so come back when yours is ready.</p>
<h2>What developers say</h2>
<blockquote class="dev-quote"><p>"What I loved about I Love Web Games is your standard: unfinished games are not accepted; finish it first, then send it."</p><footer>Masato, <a href="https://gogashare.com/en/" target="_blank" rel="noopener">Gogashare</a></footer></blockquote>
<blockquote class="dev-quote"><p>"I really appreciate the personal approach and genuine support offered by I Love Web Games. As an independent game developer, it means a lot to find people who take the time to discover our creations, share constructive feedback and help our games reach new players."</p><footer>Philippe Siadous, creator of <a href="https://pokduel.com" target="_blank" rel="noopener">POKDUEL</a></footer></blockquote>
<blockquote class="dev-quote"><p>"Thanks for explaining, and for being so helpful and responsive."</p><footer>Christine Berlier, Founder and Creative Director of SapienIQ LLC, makers of <a href="${ur('/games/ink-and-alibi/')}">Ink &amp; Alibi: Two-Case Demo</a></footer></blockquote>
<blockquote class="dev-quote"><p>"I decided to take another look and realized a large part of the fault lies on my side. It is always the creator of the software who is the last to see the problem."</p><footer>Pascal Junger, developer of <a href="https://yard-life.app/" rel="noopener" target="_blank">Yard Life</a>, after reading our notes on his game</footer></blockquote>
<blockquote class="dev-quote"><p>"I really appreciate what you're doing to help little games like mine get discovered."</p><footer>Eric Claeys, developer of <a href="https://playurtle.com/" target="_blank" rel="noopener">Urtle</a></footer></blockquote>
<blockquote class="dev-quote"><p>"Thanks a lot for catching this and sending such a clear repro!"</p><footer>David, <a href="https://creasegameonline.com/" target="_blank" rel="noopener">Crease Game Online</a>, after we sent a bug report</footer></blockquote>
<blockquote class="dev-quote"><p>"Your portal comparison is the clearest I've seen &mdash; especially separating published shares from unpublished ones."</p><footer>Minghai, <a href="https://boomjoygames.com" target="_blank" rel="noopener">BoomJoy Games</a></footer></blockquote>
<blockquote class="dev-quote"><p>"That was a nice surprise, and the write-up reads great."</p><footer>MoZa Games, makers of <a href="https://funox.com/en/game/neon-leap" target="_blank" rel="noopener">Neon Leap</a>, about their studio page here</footer></blockquote>
<blockquote class="dev-quote"><p>"We checked out I Love Web Games and really like what you're building with the studio pages and indie spotlight."</p><footer>Mirage Interactive, <a href="https://mirageinteractive.itch.io/" target="_blank" rel="noopener">mirageinteractive.itch.io</a></footer></blockquote>
<h2>What we do not do</h2>
<ul class="dev-nots"><li>Charge anything, now or later</li><li>Take a share of your revenue</li><li>Re-host, repackage or modify your build</li><li>Ask for exclusivity</li></ul>
<p>Have your own game site? You can earn from its traffic with <a href="https://beta.publishers.adsterra.com/referral/55gNNGJT8i" rel="sponsored nofollow noopener" target="_blank">Adsterra</a>, an ad network for website owners (referral link).</p>
<div class="dev-end"><p>Ready when you are &mdash; it takes about two minutes.</p><a class="btn" href="${ur('/submit-game/')}">Submit your game</a></div>
<p class="muted">This page is also available in <a href="${ur('/ja/developers/')}" hreflang="ja">Japanese (<span lang="ja">日本語</span>)</a>.</p>`,
    `For HTML5 game developers: submit your browser game to ${cfg.name} for free, check the iframe checklist, compare game portals and get badges. Non-exclusive, no revenue cut.`, [], 0.8,
    { eyebrow: 'Developer hub',
      altTags: devAlt,
      lead: `${esc(cfg.name)} is a curated portal for HTML5 and WebGL games, and a place where independent developers publish their browser games for free. Everything you need is on this page.`,
      cta: `<a class="btn" href="${ur('/submit-game/')}">Submit your game</a><a class="ghost-cta" href="${ur('/html5-game-iframe-checklist/')}">Iframe checklist</a>` });

  const ck = [
    ['Serve the game over HTTPS', `Portals are served over HTTPS, and browsers block an http:// game inside an https:// page as mixed content. Every file the game loads has to be HTTPS too: scripts, images, audio, fonts and API calls.`],
    ['Allow the game to be framed', `If your server sends X-Frame-Options: DENY or SAMEORIGIN, or a Content-Security-Policy with frame-ancestors 'self', the game shows a blank box on every other site. Remove X-Frame-Options and either drop frame-ancestors or list the portals you allow. This is the most common reason a good game cannot be published.`],
    ['Give a direct link to the build', `A portal needs the URL that opens the game itself, usually an index.html, not a store page or a landing page with a Play button. On itch.io that is the embed URL of the HTML build; on Newgrounds it is the embed link.`],
    ['Use relative paths', `Load assets with relative paths (assets/sprite.png), not absolute ones (/assets/sprite.png). Absolute paths break as soon as the build sits in a subfolder or behind a CDN.`],
    ['Scale to the frame, not to the screen', `Size the canvas from window.innerWidth and innerHeight and listen for resize. Do not read screen.width: inside an iframe the screen is not your space. Keep the aspect ratio and letterbox rather than stretch.`],
    ['Take keyboard focus on click', `An iframe does not receive key presses until the player clicks inside it. Show a "Click to play" overlay, and call preventDefault on arrow keys and space so the page behind the game does not scroll while someone plays.`],
    ['Start audio after the first tap', `Browsers block sound until the user interacts with the frame. Create or resume your AudioContext on the first click or touch, and do not make loading wait for audio that cannot play yet.`],
    ['Do not depend on storage', `In a third-party iframe, localStorage and cookies can be partitioned or blocked. Wrap every read and write in try/catch and let the game run without a save instead of crashing on the first line.`],
    ['Pause when the player leaves', `Listen for visibilitychange and blur, then pause the loop and mute the sound. A game that keeps playing music in a background tab gets closed, and portals reject it.`],
    ['No pop-ups, redirects or forced logins', `Do not open new windows, do not navigate the top page (window.top.location), and do not put the game behind a sign-in. Links to your own site are fine when the player chooses to click them.`],
  ];
  const ckLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: ck.map(([q, a]) => ({ '@type': 'Question', name: q + '?', acceptedAnswer: { '@type': 'Answer', text: a } })) };
  textPage('html5-game-iframe-checklist', 'HTML5 Game Iframe Checklist', `<ol class="ck">${ck.map(([q, a]) => `<li><h3>${esc(q)}</h3><p>${esc(a)}</p></li>`).join('')}</ol>
<h2>Test it yourself in one minute</h2>
<p>Save this as a local HTML file, put your own link in it, and open it in a browser. If the game loads, takes keyboard input after a click and plays sound, it will work on a portal.</p>
<pre><code>${esc('<iframe src="https://your-site.com/your-game/index.html"\n        width="960" height="600"\n        allow="fullscreen; autoplay; gamepad"\n        allowfullscreen></iframe>')}</code></pre>
<p>A blank frame usually means point 1 or 2. Open the browser console: it names the header that blocked the frame.</p>
<h2>Ready?</h2>
<p>To compare other places to publish, see <a href="${ur('/publish-html5-game/')}">where to publish your HTML5 game</a>, or go to <a href="${ur('/developers/')}">everything for developers</a>.</p>
<div class="dev-end"><p>Passes all ten? We check it within two days.</p><a class="btn" href="${ur('/submit-game/')}">Submit your game</a></div>`,
    `Ten checks before you submit an HTML5 game to any portal: HTTPS, X-Frame-Options and frame-ancestors, direct build link, scaling, keyboard focus, audio, storage and more.`, [ckLd], 0.7,
    { eyebrow: 'Before you submit anywhere',
      lead: `Portals do not copy your files &mdash; they load your game inside an iframe. A game that runs perfectly on your own page can still show a blank box, ignore the keyboard or stay silent once it is embedded. These ten checks cover what we see most often when reviewing submissions, and they apply to every portal, not only ours.`,
      cta: `<a class="ghost-cta" href="${ur('/developers/')}">Developer hub</a>` });
}
// DEV GUIDE: where to publish an HTML5 game (facts checked Nov 2026, sources linked on the page)
{
  const ext = (href, t) => `<a href="${href}" rel="noopener" target="_blank">${t}</a>`;
  const rows = [
    [cfg.name, 'We take nothing. Your own ads keep running, or your network pays you its share', 'No', 'We check every game, usually within two days', 'Paid by your own ads or network'],
    ['Poki', '100% of revenue from players you bring, 50% from players Poki brings', 'Yes, web-exclusive (5 years by default). A non-exclusive one-time license fee also exists', 'Hand-picked; they offer a deal if the game fits', 'Set in your agreement'],
    ['CrazyGames', 'Ad revenue share after Full Launch (percentage not published)', 'No', 'Open submission &rarr; Basic Launch (no monetization) &rarr; Full Launch for selected games', '&euro;100, monthly, PayPal or wire'],
    ['Playgama', '50% on playgama.com and its partner network', 'No', 'Sandbox with real players first, then review', '$100, PayPal, Wise, crypto or bank'],
    ['GamePix', '50% of net revenue', 'No', 'SDK integration, then approval', 'Not published'],
    ['GameMonetize', '45% (90% if you also own the site it plays on)', 'No', 'Manual review by their testers', '$30, PayPal or USDT, Net 30'],
    ['GameDistribution', '33% of net revenue (in-game ads and in-game purchases)', 'No (non-exclusive licence), but the build must match your latest version elsewhere', 'Developer game licence agreement', 'EUR 100 threshold, paid within 60 days after the monthly report'],
    ['BoomJoy Games', '65% of net ad revenue. Sharing begins when their ad monetization launches; earlier private tests earn no payout', 'No', 'Verified account, SDK QA and automatic scans, then auto-publish or manual review', 'US$50, Net-45, methods confirmed before the first payout'],
    ['Y8', '50% of eligible in-game ad revenue', 'Not stated', 'Open upload, then approval; studio and support request to enable revenue share', 'Not published'],
    ['Kongregate', 'Time-limited 2026 program: 70% of net ad revenue for games approved after April 6, 2026', 'Not stated', 'Apply as a developer, then review in Alpha &rarr; Beta &rarr; Publish', 'Not published'],
    ['Armor Games', 'Deal by agreement: paid branding (their logo and links), in-game purchases through their API, or timed site exclusivity; no percentage published', 'Optional: timed site exclusivity is one of their best-paying options', 'Email the game to mygame@armorgames.com; HTML5 only (iframe for multiplayer or MMO)', 'Not published'],
    ['YouTube Playables', 'No revenue share published; only YouTube-provided ads are allowed', 'Not stated', 'Early access: interest form, invitation only', '&mdash;'],
    ['Google GameSnacks', 'A share of the ad revenue GameSnacks earns, set in their developer licensing agreement; percentage not published', 'Not stated', 'Strict technical certification (GameSnacks SDK, no outside calls)', '&mdash;'],
    ['itch.io', 'You choose; default 90% of sales to you', 'No', 'None, upload a zip with index.html', 'Sales and tips only, no ad revenue'],
    ['Game Jolt', 'Marketplace cut of up to 10%, you can set it lower', 'No', 'None, upload a zip', 'Sales only, no ad revenue'],
    ['Newgrounds', 'No ad revenue share at the moment; cash prizes for monthly awards and jams', 'No', 'Community voting', '&mdash;'],
  ];
  const table = `<div class="tbl-wrap" id="cmp"><table class="cmp"><thead><tr><th>Portal</th><th>What you earn</th><th>Exclusive?</th><th>How you get in</th><th>Payout</th></tr></thead><tbody>${rows.map((r, i) => `<tr${i === 0 ? ' class="us"' : ''}><th scope="row">${r[0]}</th><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td></tr>`).join('')}</tbody></table></div>`;
  const faq = [
    ['Can I publish the same HTML5 game on several portals?', 'Yes, as long as none of your deals is exclusive. CrazyGames, Playgama, GamePix, GameMonetize, itch.io, Game Jolt, Newgrounds and I Love Web Games are all non-exclusive. A Poki web-exclusive deal is the exception: it rules out other websites for the length of the deal (5 years by default), but not Steam, app stores or consoles.'],
    ['Which portal pays the most?', 'There is no single answer, because earnings depend on traffic, play time and ad shows per play, not just the percentage. Poki gives the best terms for traffic you bring yourself (100%), but only for games they pick and in exchange for web exclusivity. Among non-exclusive networks the published shares sit around 45 to 50%.'],
    ['Do I need an SDK?', 'For ad revenue, usually yes. Poki, GamePix, GameMonetize and the CrazyGames Full Launch all require their SDK. Playgama works through its own SDK as well. itch.io, Game Jolt and Newgrounds need nothing: you upload a zip with an index.html.'],
    ['Do portals accept AI-made games?', 'Policies differ and they change. As of late 2026, GameMonetize review notes say it no longer accepts AI-generated games and that repeated low-quality submissions can get an account suspended. Others judge the game itself. Whatever you used to build it, the safest path is a game with real depth, polish and good retention in the first two minutes.'],
    ['What is the fastest way to get first players?', 'itch.io and Newgrounds give you players and feedback within days. Free curated portals that embed your own build, like I Love Web Games, add a page that ranks on Google and a link back to your site. Networks such as Playgama and CrazyGames bring the biggest numbers, but only after their test phase.'],
    ['What does Google GameSnacks require from an HTML5 game?', 'GameSnacks is Google\'s distribution platform for HTML5 games. Its published requirements say the game must use the GameSnacks Developer SDK and must not load ad tags itself, must not make any external network calls, must not collect user data or use cookies or localStorage, must support 9:16 portrait, must keep every file under 10 MiB, the whole game under 100 MiB and the initial download under 15 MiB, and must not target children. GameSnacks runs the ads and pays developers a share under its licensing agreement; the percentage is not public.'],
    ['Can I get my HTML5 game on YouTube Playables?', 'Only by invitation for now. Google says developer access is in early access and you register interest through the Playables interest form. Games must be fully self-contained (no calls to outside URLs except Google and YouTube APIs), playable in every aspect ratio, with every file under 30 MiB and the whole bundle under 250 MiB.'],
    ['Is Kongregate still open to new web games?', 'Yes, but not as an open upload. You first apply and get approved as a developer, then each game goes through review. Third-party ads, outside microtransaction systems and your own account systems are not allowed; Kongregate provides an API for those.'],
    ['Does Armor Games still accept HTML5 games?', 'Yes. Armor Games says it currently accepts only HTML5 games, plus iframe hosting for multiplayer games and MMOs. You send the game by email to mygame@armorgames.com. Instead of a fixed revenue share it offers paid branding, in-game purchases through its API, or a better-paid timed site exclusivity deal; the percentages are not public.'],
    ['What does GameDistribution pay, and is it exclusive?', 'Its developer agreement (last updated 19 June 2025) says 33% of net revenue, where net revenue is in-game ad revenue and in-game purchase revenue. The licence is non-exclusive, but the version on GameDistribution must stay identical to your latest version elsewhere. Payment is within 60 days after the monthly report once your share reaches EUR 100.'],
    ['How much does it cost to submit?', 'Nothing. None of the portals in this guide charges a submission or listing fee.'],
  ];
  const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  const artLd = { '@context': 'https://schema.org', '@type': 'Article', headline: 'Where to publish your HTML5 game: portals compared', dateModified: '2026-12-20', author: { '@type': 'Organization', name: cfg.studio }, publisher: { '@type': 'Organization', name: cfg.name, url: cfg.url } };
  const pubRaw = `<p class="muted">We run one of these portals ourselves (${esc(cfg.name)}), so we say where we fit and where we don't. Terms change: check each portal's own page before you sign anything.</p>
<h2>The short version</h2>
${table}
<h2>Portal by portal</h2>
<h3>${esc(cfg.name)}</h3>
<p>That's us, so we put ourselves first, but judge for yourself. We are a curated portal: our team plays every game we publish, and accepted games get their own page with credit and a link back to your site. We take no share. Either we embed your own build from your own URL, so your ads keep running, or we embed your Playgama, GameMonetize or GamePix version and the network pays you your usual share for every play here. It's free and non-exclusive, so it stacks with everything above except a Poki exclusive. <a href="${ur('/submit-game/')}">Submit your game</a>.</p>
<h3>Poki</h3>
<p>The biggest audience and the best terms for strong games: you keep 100% of revenue from players you bring yourself (for example people who search your game's name) and 50% of revenue from players Poki brings. The catch is that it is a web-exclusive deal, 5 years by default, so no other websites. Steam, mobile stores and consoles stay open. Poki picks games by hand and expects at least 30 FPS, a responsive 16:9 layout and a game that works for at least 85% of players on each platform. If you don't want exclusivity, they can offer a one-time license fee instead.</p>
<h3>CrazyGames</h3>
<p>Open to everyone. Your game starts in Basic Launch, where the SDK is optional and there is no monetization yet; games that perform well move to Full Launch, where the SDK is required and you earn an ad revenue share. The percentage is not in their public docs. Publishing elsewhere is fine as long as you hold the rights. Payouts are monthly once you pass &euro;100, by PayPal or wire.</p>
<h3>Playgama</h3>
<p>Non-exclusive, 50% for developers on playgama.com and its partner network. New games first run in a Sandbox with real players and have to hit targets before they go to review. From our own dashboard, the Arcade targets were 100 qualifying plays, at least 5 minutes average play time and at least 0.30 ad shows per play. Payout from $100 by PayPal, Wise, crypto or bank transfer.</p>
<h3>GamePix</h3>
<p>Non-exclusive, 50% of net revenue (it was 45% earlier in 2026). You integrate their lightweight SDK, with plugins for plain JavaScript, Construct, GDevelop, Godot, Cocos and Unity, and validate it before you submit.</p>
<h3>GameMonetize</h3>
<p>Non-exclusive, 45% for developers, and 90% if you also run the website the game is played on. Minimum payout is $30 by PayPal or USDT, paid Net 30. Every game is reviewed by their testers. As of late 2026 their review notes say they no longer accept AI-generated games, and that repeated low-quality submissions can get an account suspended, so only send polished work.</p>
<h3>GameDistribution</h3>
<p>A syndication network that distributes your game to third-party sites. Under its developer game licence agreement (last updated 19 June 2025) you get 33% of net revenue, meaning in-game ad revenue and in-game purchase revenue. The licence is worldwide, royalty-free and non-exclusive, with the right to sublicense, but the version on GameDistribution must always be identical to the latest version you publish on other platforms, and every update and feature has to be available there too. Games can't be distributed as part of a subscription or pay-to-own model, or through native apps. Payment is monthly, within 60 days after the report for the preceding month becomes available, once your share reaches EUR 100 (smaller amounts accumulate) and your payment details are filled in. Their agreement says it may be updated periodically, so reread it before you accept.</p>
<h3>BoomJoy Games</h3>
<p>A newer portal with published terms: 65% of net advertising revenue to the developer, under a non-exclusive licence (developer terms effective 14 December 2026). The catch is timing: their page says sharing begins when ad monetization launches, and earlier private tests earn no payout, so for now it is exposure, not income. Games need their SDK (lifecycle calls like loadingStart and gameplayStart) and pass automatic QA and scans before they publish or go to manual review. Balances under US$50 roll over, payment is Net-45, and payout methods are confirmed before the first payout. They also offer upload from AI coding agents through MCP or a CLI.</p>
<h3>Y8</h3>
<p>Developers in their managed partnership receive 50% of eligible advertising revenue from in-game ads. Y8 also has an open upload page for HTML5 and WebGL games: you don't need a studio to upload, and a game that meets their guidelines is approved and published. To earn from ads you then create a studio, ask Y8 support to enable revenue share for your published game, and apply for AdSense for platforms from the studio page. Their rules say no excessive ads, no ad pop-ups or overlays, no misleading links, and no gambling, nudity or harmful content; adding the Y8 logo in the game is suggested to improve your chances of being listed. Review time and payout terms are not published.</p>
<h3>Kongregate</h3>
<p>Still accepting HTML5 and WebGL games, but you have to apply and be approved as a developer before you can publish, and every game goes through an Alpha, Beta and Publish review. Your game can't carry third-party ads or sponsorships, can't use its own microtransaction or account system (Kongregate's API covers both), and needs an English option. For 2026 they run a time-limited program paying developers 70% of net revenue from banner, interstitial and pre-roll ads for games approved after April 6, 2026. They say it is meant to end later in 2026, so check the current terms.</p>
<h3>Armor Games</h3>
<p>One of the classic web game portals, and it still takes HTML5 games (multiplayer games and MMOs can be hosted in an iframe). There is no upload form: you email the game and a way to play it to mygame@armorgames.com. Their developer docs list three kinds of deal instead of a fixed revenue share: payment for adding Armor Games branding and links to your game, in-game purchases through the Armor Games API, and timed site exclusivity, which they call one of their highest-paying options, in exchange for branding all future versions and a limited exclusive period. Percentages, payouts and review times are not published, so ask before you agree.</p>
<h3>YouTube Playables</h3>
<p>Games that play right inside YouTube. Access is invitation-only for now: you fill in the Playables interest form and Google decides. The technical bar is strict. The game must be one self-contained single-page app with no calls to outside URLs (only Google and YouTube APIs), it must be playable in every aspect ratio, every file must be under 30 MiB and the whole bundle under 250 MiB, and it can't have its own login or outside links. Only YouTube-provided ads are allowed.</p>
<h3>Google GameSnacks</h3>
<p>Google's distribution platform for HTML5 games, which puts games on Google and partner surfaces. GameSnacks monetizes the game itself and pays you a share under its developer licensing agreement; the percentage is not published. The requirements are among the strictest anywhere: you integrate the GameSnacks Developer SDK and may not load any ad tags yourself, the game may not make any external calls or collect user data (saves go through the GameSnacks storage interface, not localStorage or cookies), it must run in 9:16 portrait, every file must be under 10 MiB, the game under 100 MiB and the first download under 15 MiB, and it must reach 30 FPS on a low-end phone. No payments, sponsorships or outside links, and no games aimed at children. A good fit for small, fast casual games built with that in mind.</p>
<h3>itch.io</h3>
<p>Upload a zip with an index.html and you are live the same day. There are no ads: you earn from sales or pay-what-you-want tips, and you choose itch.io's cut yourself (the default is 10%). Great for feedback, devlogs and jams, and a good home page for your game.</p>
<h3>Game Jolt</h3>
<p>Similar to itch.io: free upload, a strong indie community, and a marketplace cut of up to 10% that you can lower.</p>
<h3>Newgrounds</h3>
<p>One of the oldest web game communities and still a great place for honest feedback. There is no ad revenue share for creators right now; money comes from monthly awards, contests and jams.</p>
<h2>A sensible order</h2>
<ol class="dev-steps">
<li><strong>Get feedback first.</strong> Put the game on itch.io or Newgrounds and fix what players complain about. The first two minutes decide almost everything on every portal.</li>
<li><strong>If it is strong, talk to Poki before anything else.</strong> Their deal is exclusive, so it has to come first or not at all.</li>
<li><strong>Otherwise, spread it.</strong> CrazyGames, Playgama, GamePix and GameMonetize are all non-exclusive, so you can run them side by side.</li>
<li><strong>Add curated portals that link back.</strong> Every page that embeds your game and links to you is another way players and search engines find you.</li>
</ol>
<h2>Questions developers ask</h2>
<div class="faq-list">${faq.map(([q, a]) => `<details class="faq-item"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
<details class="faq-item pub-src"><summary>Sources (${17} links)</summary>
<ul class="muted">
<li>${ext('https://sdk.poki.com/deals', 'Poki for Developers: deals')}</li>
<li>${ext('https://docs.crazygames.com/faq/', 'CrazyGames developer FAQ')}</li>
<li>${ext('https://playgama.com/blog/business-faqs/what-revenue-share-do-html5-game-portals/', 'Playgama: revenue share for HTML5 game portals')}</li>
<li>${ext('https://partners.gamepix.com/developers', 'GamePix for developers')}</li>
<li>${ext('https://static.gamedistribution.com/terms/developer.html', 'GameDistribution: developer game licence agreement')}</li>
<li>${ext('https://gamemonetize.com/faq', 'GameMonetize FAQ')}</li>
<li>${ext('https://developers.boomjoygames.com/', 'BoomJoy Games for developers: revenue share and payouts')}</li>
<li>${ext('https://developers.boomjoygames.com/developer-terms/', 'BoomJoy Games developer terms')}</li>
<li>${ext('https://www.bountyboard.gg/blog/how-to-monetize-an-html5-game', 'Bountyboard: HTML5 game revenue shares (Y8, GamePix history)')}</li>
<li>${ext('https://blog.kongregate.com/hc/en-us/articles/44395849259661', 'Kongregate: 7-step game publishing process')}</li>
<li>${ext('https://kongregatedevelopers.zendesk.com/hc/en-us/articles/44770578988429', 'Kongregate: 2026 Welcome Back revenue share program')}</li>
<li>${ext('https://www.y8.com/upload', 'Y8: upload your game')}</li>
<li>${ext('https://developers.armorgames.com/docs/introduction/overview', 'Armor Games developer docs: overview')}</li>
<li>${ext('https://developers.google.com/youtube/gaming/playables', 'YouTube Playables for developers')}</li>
<li>${ext('https://developers.google.com/youtube/gaming/playables/certification/requirements', 'YouTube Playables certification requirements')}</li>
<li>${ext('https://developers.google.com/gamesnacks/developer/requirements', 'Google GameSnacks requirements')}</li>
<li>${ext('https://itch.io/updates/introducing-open-revenue-sharing', 'itch.io: open revenue sharing')}</li>
<li>${ext('https://www.mcvuk.com/development/indie-community-game-jolt-launches-dedicated-marketplace', 'MCV: Game Jolt marketplace revenue split')}</li>
<li>${ext('https://newgrounds.wiki.gg/wiki/Revenue_Sharing', 'Newgrounds wiki: revenue sharing')}</li>
</ul></details>
<p class="muted">Last updated: 1 January 2027</p>
<div class="dev-end"><p>Want your game on ${esc(cfg.name)}? Free, non-exclusive, reviewed within about two days.</p><a class="btn" href="${ur('/submit-game/')}">Submit your game</a></div>`;
  // Portal-by-portal: each h3 + paragraph becomes a card with an exclusivity chip taken from the table rows.
  const exOf = name => { const r = rows.find(x => x[0] === name); if (!r) return ''; return r[2] === 'No' || r[2].startsWith('No ') ? '<span class="pub-chip ok">Non-exclusive</span>' : r[2].startsWith('Yes') ? '<span class="pub-chip ex">Exclusive</span>' : r[2].startsWith('Optional') ? '<span class="pub-chip">Exclusivity optional</span>' : ''; };
  const [pubA, pubRest] = pubRaw.split('<h2>Portal by portal</h2>');
  const [pubMid, pubB] = pubRest.split('<h2>A sensible order</h2>');
  const pubCards = pubMid.replace(/<h3>([\s\S]*?)<\/h3>\n<p>([\s\S]*?)<\/p>/g, (m, t, body) => `<article class="pub-card${t === esc(cfg.name) ? ' us' : ''}"><h3>${t}${exOf(t)}</h3><p>${body}</p></article>`);
  textPage('publish-html5-game', 'Where to Publish Your HTML5 Game', `${pubA}<h2>Portal by portal</h2><div class="pub-grid">${pubCards}</div>
<h2>Small sites that list indie browser games</h2>
<p>These don't pay you. They help the first players find you, and most of them send people straight to your own page. Checked on 24 December 2026.</p>
<ul class="dev-nots dev-yes dev-long">
<li><strong>${ext('https://gamehub.ignlab.net/submit', 'GameHub by IgnLab')}.</strong> Free, no account. Play buttons go to your own page, a person reviews each game, usually within a day, and links are checked daily.</li>
<li><strong>${ext('https://indielisted.com/submit/', 'Indielisted')}.</strong> Free, no account, reviewed by hand. A good fit for daily games, trivia, word games and small web toys.</li>
<li><strong>${ext('https://foundplay.io/submit', 'Foundplay')}.</strong> A large list of indie and AI-made browser games that links out to where the game lives. You sign in to submit.</li>
<li><strong>${ext('https://discovergg.com/submit.php', 'Discovergg')}.</strong> New free browser games with upvotes and comments. Needs a free account.</li>
<li><strong>${ext('https://100aigames.com/', '100 AI Games')}.</strong> A small non-exclusive directory for free browser games built with AI tools.</li>
<li><strong>${ext('https://slowden.com/submit/', 'SlowDen')}.</strong> Run by one developer. You send a link, the page goes live right away and is checked afterwards.</li>
<li><strong>${ext('https://browsergames.top/submit/', 'browsergames.top')}.</strong> Only for multiplayer worlds that keep running while you are logged out.</li>
<li><strong>${ext('https://gogashare.com/en/', 'Gogashare')}.</strong> For games that are not finished yet: makers play each other's builds and leave feedback.</li>
</ul>
<h2>A sensible order</h2>${pubB}`,
    'Where to publish an HTML5 game in 2026: Poki, CrazyGames, Playgama, GamePix, GameMonetize, GameDistribution, BoomJoy, Kongregate, Armor Games, YouTube Playables, Google GameSnacks, itch.io, Game Jolt and Newgrounds compared. Revenue share, exclusivity, review and payouts.',
    [faqLd, artLd], 0.8,
    { eyebrow: 'Developer guide', lead: `You finished a browser game. Now where do you put it so people play it and it earns something? Here are the main HTML5 game portals side by side: what you earn, whether they want exclusivity, and how you get in. Checked in November 2026 and re-checked on 1 December 2026 (BoomJoy Games added 20 December), with sources linked at the bottom.`,
      cta: `<a class="btn" href="#cmp">See the comparison</a><a class="ghost-cta" href="${ur('/developers/')}">Everything for developers</a>` });
}
{
  // data/faq.json holds the text; every count in it is a {{TOKEN}} filled in here, so it always matches the rest of the site
  const FAQ_NUM = { TOTAL: roundedCount.toLocaleString('en-US'), OURS: ours.length, INDIE: INDIE_N };
  const qs = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/faq.json'), 'utf8')).map(([q, a]) => {
    if (/\b\d[\d,]*\+? (?:free |browser |indie )*games\b/.test(a)) throw new Error(`data/faq.json: game count typed by hand in "${q}", use {{TOTAL}}, {{OURS}} or {{INDIE}}`);
    return [q, a.replace(/\{\{(\w+)\}\}/g, (m, k) => { if (!(k in FAQ_NUM)) throw new Error(`data/faq.json: unknown token ${m}`); return FAQ_NUM[k]; })];
  });
  const faqHtml = qs.map(([q, a]) => `<h2>${esc(q)}</h2><p>${esc(a)}</p>`).join('');
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  textPage('faq', 'Frequently Asked Questions', `<p class="lead">Everything players ask us about ${esc(cfg.name)}: what it costs, what you need, and what to do when something does not work.</p>
${adSlot('lead')}
${faqHtml}
${adSlot('lead')}
<h2>Still stuck?</h2><p>Email <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a> and a real person will answer.</p>`,
    `Answers about ${cfg.name}: the games are free, there is no account and no download, they work on phones, and here is what to do if a game will not load.`, [ld], 0.6);
}
{
  const ok = c => LANG === 'en' || !!catTr(c);
  const list = topics.filter(t => ok('topic:' + t.slug));
  textPage('tags', 'All Tags & Collections', `<p class="lead">Every themed collection on ${esc(cfg.name)}, from car crash games to jigsaw puzzles. Each one is a hand-picked page of games on that theme.</p>
${adSlot('lead')}
<div class="tagbox-in tagbox-page">${list.map(t => `<a class="tag" href="${tHref(t.slug)}"><i>${tagIcon(t.slug)}</i>${esc(((catTr('topic:' + t.slug) || {}).h1 || t.h1).replace(/ Games$/i, ''))}</a>`).join('')}</div>
${adSlot('lead')}
<h2>${esc(tr('Browse by category'))}</h2>
<div class="cat-grid">${activeCats.map(c => catTile(c)).join('')}</div>`,
    `All ${list.length} game collections on ${cfg.name}: car crash, mahjong, hidden object, idle and tycoon, 2 player, horror and more.`, [], 0.6);
}
textPage('contact', 'Contact', `<p>We'd love to hear from you — feedback, bug reports, game suggestions or business inquiries.</p>
<p>Email: <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a></p>
<h2>Game developers</h2><p>Made a great HTML5 game? <a href="${ur('/submit-game/')}">Submit it here</a> and we'll take a look.</p>
<h2>Copyright concerns</h2><p>If you believe a game on this site infringes your rights, email us with the game URL and details, and we will review and remove it promptly.</p>`, `Contact ${cfg.name} by email at ${cfg.contactEmail}: game suggestions, bug reports, partnerships, or questions about submitting your HTML5 game to our free browser game portal.`, [], 0.2, { seoTitle: 'Contact Us: Submit a Game, Partnerships, Feedback' });

// legal pages: change the date by hand when the text changes (it used to say "today" on every build)
textPage('privacy', 'Privacy Policy', `<p class="muted">Last updated: 27 December 2026</p>
<p>This Privacy Policy explains how ${esc(cfg.name)} ("we", "us"), operated by ${esc(cfg.studio)}, handles information when you visit ${esc(cfg.url)}.</p>
<h2>1. Information we collect</h2><p>We do not ask you to create an account and we do not collect your name, email or other directly identifying information unless you contact us by email. Our website stores small amounts of data in your own browser (local storage), such as your recently played and favorite games and your cookie choice. This data never leaves your device.</p>
<h2>2. Games and advertising partners</h2><p>Games on this site are provided by third-party distribution platforms and shown inside embedded frames. These partners serve advertisements inside the games and may use cookies, device identifiers and similar technologies to deliver, measure and personalize ads and to prevent fraud. Our partners include:</p>
<ul>${cfg.adsenseClient ? '<li>Google AdSense — <a href="https://policies.google.com/privacy" rel="nofollow noopener" target="_blank">Privacy Policy</a></li>' : ''}<li>Playgama — <a href="https://playgama.com/privacy-policy" rel="nofollow noopener" target="_blank">Privacy Policy</a></li><li>GamePix — <a href="https://www.gamepix.com/privacy-policy" rel="nofollow noopener" target="_blank">Privacy Policy</a></li><li>GameMonetize — <a href="https://gamemonetize.com/privacypolicy" rel="nofollow noopener" target="_blank">Privacy Policy</a></li><li>Adsterra (banner ads on our pages) — <a href="https://adsterra.com/privacy-policy-managed/" rel="nofollow noopener" target="_blank">Privacy Policy</a></li></ul>
<p>These partners act as independent data controllers for the data they collect. Please read their policies to learn how they process data and how to opt out of personalized advertising.</p>
<h2>3. Cookies and your choices</h2><p>Visitors in Europe see our cookie notice on the first visit and can accept or reject non-essential cookies. In the EEA, the UK and Switzerland, analytics and advertising cookies stay off until you accept.${cfg.adsenseClient ? ' This site uses Google AdSense; Google uses cookies to serve ads based on your visits to this and other websites. You can opt out of personalized advertising in <a href="https://adssettings.google.com/" rel="nofollow noopener" target="_blank">Google Ads Settings</a>. Learn how <a href="https://policies.google.com/technologies/partner-sites" rel="nofollow noopener" target="_blank">Google uses data from partner sites</a>.' : ''} Banner ads on our pages come from Adsterra, which may use cookies and device data to show and measure ads; in the EEA, the UK and Switzerland they only load after you accept. You can change your choice at any time using "Cookie settings" in the footer. You can also block or delete cookies in your browser settings and opt out of personalized ads at <a href="https://www.youronlinechoices.eu/" rel="nofollow noopener" target="_blank">youronlinechoices.eu</a> or <a href="https://optout.aboutads.info/" rel="nofollow noopener" target="_blank">aboutads.info</a>.</p>
<h2>Analytics</h2><p>We use Google Analytics 4 to see how the site is used: which pages are visited, which games are started, the device and browser type and an approximate location (country and city). We do not send your name or email to Google Analytics. In the EEA, UK and Switzerland analytics cookies are only set after you accept them in the cookie notice. You can opt out of personalized ads in your <a href="https://adssettings.google.com/" rel="nofollow noopener" target="_blank">Google Ads Settings</a> or with the <a href="https://tools.google.com/dlpage/gaoptout" rel="nofollow noopener" target="_blank">Google Analytics opt-out add-on</a>. See <a href="https://policies.google.com/technologies/partner-sites" rel="nofollow noopener" target="_blank">how Google uses data from sites that use its services</a>.</p>
<h2>Purchases</h2><p>When you buy a game, PayPal takes the payment. We receive your name, email and what you bought, and use them to send the download and handle refunds. From developers who sell here we also keep the PayPal address for their payments.</p>
<h2>4. Hosting and logs</h2><p>Our hosting provider may process technical data such as IP address and browser type in server logs for security and performance purposes.</p>
<h2>5. Legal basis (GDPR)</h2><p>Where the GDPR applies, non-essential cookies and personalized advertising are based on your consent, which you can withdraw at any time. Essential storage is based on our legitimate interest in running the site.</p>
<h2>6. Children</h2><p>Our site is intended for a general audience. We do not knowingly collect personal information from children under 13 (or under 16 in the EEA). If you believe a child has provided us personal information, contact us and we will delete it.</p>
<h2>7. Your rights</h2><p>Depending on where you live, you may have the right to access, correct, delete or restrict processing of your personal data. Contact us at <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a>.</p>
<h2>8. Changes</h2><p>We may update this policy. The date at the top shows the latest version.</p>`, `Privacy Policy of ${cfg.name}.`);

textPage('terms', 'Terms of Use', `<p class="muted">Last updated: 1 January 2027</p>
<p>By using ${esc(cfg.name)} (the "Site") you agree to these Terms. If you do not agree, please do not use the Site.</p>
<h2>1. The service</h2><p>The Site offers free browser games. Most games are created by third-party developers and provided through official distribution partners under license. All games, names and trademarks belong to their respective owners.</p>
<h2>2. Acceptable use</h2><p>You agree not to misuse the Site, including attempting to disrupt it, scraping it in bulk, copying games from it, or using bots or automated traffic.</p>
<h2>3. Advertising</h2><p>Games may display advertisements served by our partners. We are not responsible for the content of third-party ads or websites they link to.</p>
<h2>4. Intellectual property</h2><p>The Site's design, text and our own games (made by ${esc(cfg.studio)}) are protected by copyright. If you believe content on the Site infringes your rights, contact us at <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a> and we will respond promptly.</p>
<h2>5. No warranty</h2><p>The Site and games are provided "as is" without warranties of any kind. Games may be changed or removed at any time.</p>
<h2>6. Limitation of liability</h2><p>To the extent permitted by law, we are not liable for any damages arising from your use of the Site.</p>
<h2>7. Paid featured slots</h2><p>Developers whose game is already published on the Site can buy a featured slot: the game is shown for ${FEATURED.days || 7} days (30 with Month) in a row marked "Sponsored" on the homepage as well as a slide in the large banner at the top of the homepage (first with Top spot), we publish one short gameplay video about it (two with Month) on our YouTube channel, and we post about it on our X account (3 posts with Featured, 4 with Boost, 1 to 2 a week with Month). The Boost and Month packages also include promotion of that video and a search ad pointing to the game page, with a report of the real numbers. The Top spot package also shows the game as one of the slides of the large rotating banner at the top of the homepage, marked "Sponsored", for 7 days; up to 3 paid games at a time, on computers only if the game does not run on phones. No package buys publication or a review, and we do not promise any number of views, visits or plays. Payment is processed by PayPal, which sends the receipt. The slot starts within 24 hours of payment. If we cannot run the slot (for example the game is not published here, stops loading, or breaks our content rules), you get a full refund. You can also ask for a full refund within 14 days of purchase by writing to <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a>. Details: <a href="${ur('/featured/')}">Featured slots</a>.</p>
${FEATURED.article ? `<p>Businesses can also order a sponsored article in our Game guides section for ${esc(FEATURED.article.price)}. The article is labelled Sponsored, its one link to the buyer's site is marked as sponsored, we approve the text before it is published, and it stays up for good. Payment is due after publication.</p>` : ''}
<h2>Games for sale</h2><p>Some games have a Buy button. We take the payment and deliver the download, and the developer gets the share set out on <a href="${ur('/sell/')}">Sell your game</a>.</p>
<h2>8. Changes</h2><p>We may update these Terms at any time. Continued use of the Site means you accept the updated Terms.</p>`, `Terms of Use of ${cfg.name}.`);

if (HAS_SHOP) textPage('shop', 'Games for sale', `<div class="il-grid">${OWN_SALE.map(saleCard).join('')}</div><div class="grid">${all.filter(g => SHOP.items[g.slug]).map(g => card(g)).join('')}</div><div class="dev-end"><p>Made a game? Sell it here and keep 80%.</p><a class="btn" href="${ur('/sell/')}">Sell your game</a></div>`, `Games you can buy on ${cfg.name}.`, [], 0.5, { eyebrow: 'Shop', lead: 'Pay with PayPal or a card.' });

textPage('refund-policy', 'Refund Policy', `<p class="muted">Last updated: 31 December 2026</p>
<p>Everything on ${esc(cfg.name)} is free to play. Developers can also sell games here (see <a href="${ur('/sell/')}">Sell your game</a>; refunds for those are described there). We sell two things to game developers: a <a href="${ur('/featured/')}">featured slot</a> for a game that is already published here, and a <a href="${ur('/game-review/')}">game review</a> by our team. Payments are processed by PayPal.</p>
<h2>Full refund, no questions asked</h2>
<p><strong>Featured slot:</strong> you can ask for a full refund within 14 days of your purchase. <strong>Game review:</strong> you can ask for a full refund any time before we send you the report. <strong>Launch Help:</strong> a full refund any time before we send you the report; after that, if we do not publish your game here, we refund $29 for the Month promotion we cannot run.</p>
<p>Write to <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a> with the email address you paid with, or simply reply to your PayPal receipt.</p>
<h2>Automatic refund</h2>
<p>If we cannot run your slot, for example because the game is not published here, stops loading, or breaks our content rules, we refund the full amount without you having to ask. The same goes for a review if your game does not load and you cannot send a working link.</p>
<h2>How long it takes</h2>
<p>Refunds go back to the original payment method through PayPal, usually within 5 to 10 business days depending on your bank.</p>`, `Refund policy for featured slots and game reviews on ${cfg.name}.`);

// /news/ — News & Updates (Marko 20.12.2026): every indie game we publish gets a news item automatically,
// plus site news from data/news.json. The homepage "News & Updates" banner links here.
{
  const SITE_NEWS = readJSON(path.join(ROOT, 'data/news.json'), []);
  const dl = d => { try { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return d; } };
  const href = l => /^https?:/.test(l) ? l : ur(l);
  const ext = l => /^https?:/.test(l) ? ' target="_blank" rel="noopener"' : '';
  const games = all.filter(g => g.community).map(g => ({ k: 'game', date: String(g.firstSeen || g.added || '').slice(0, 10), g }));
  const site = SITE_NEWS.map(n => ({ k: 'site', date: n.date, n }));
  const items = [...site, ...games].filter(x => x.date).sort((a, b) => b.date.localeCompare(a.date) || (a.k === 'site' ? -1 : 1));
  const SHOW = 40;
  const art = (x, i) => {
    const hide = i >= SHOW ? ' hidden data-more' : '';
    if (x.k === 'site') { const n = x.n; return `<article class="news-item nw-site" data-k="site"${hide}><a class="news-thumb nw-ico" href="${esc(href(n.link))}"${ext(n.link)} aria-hidden="true" tabindex="-1"><img src="${ur('/favicon.svg')}" alt="${esc(cfg.name)}" width="64" height="64" loading="lazy" decoding="async"></a>
<div class="news-text"><p class="news-h"><i class="news-tag nw-tag-site">SITE NEWS</i> <strong>${esc(n.title)}</strong></p><p class="news-date">${esc(dl(n.date))}</p><p class="news-desc nw-full">${esc(n.text)}</p></div>
<a class="btn ghost news-cta" href="${esc(href(n.link))}"${ext(n.link)}>${esc(n.cta || 'Read more')}</a></article>`; }
    const g = x.g, sl = g.studio && STUDIO_SLUGS.get(String(g.studio).trim());
    const by = g.studio ? ` · by ${sl ? `<a href="${ur(`/studio/${sl}/`)}">${esc(g.studio)}</a>` : esc(g.studio)}` : '';
    const d = String(g.short || g.description || '').replace(/\s+/g, ' ').trim();
    return `<article class="news-item" data-k="game"${hide}><a class="news-thumb" href="${gHref(g)}" style="--t:url('${esc(small(g.thumb))}')"><img src="${esc(small(g.thumb))}" alt="${esc(g.title)}" width="200" height="150" loading="lazy" decoding="async"></a>
<div class="news-text"><p class="news-h"><i class="news-tag">NEW INDIE GAME</i> <strong><a href="${gHref(g)}">${esc(g.title)}</a></strong></p><p class="news-date">${esc(dl(x.date))}${by}</p>${d ? `<p class="news-desc">${esc(d.length > 180 ? d.slice(0, 177) + '…' : d)}</p>` : ''}</div>
<a class="btn ghost news-cta" href="${gHref(g)}" aria-label="Play now: ${esc(g.title)}">Play now</a></article>`;
  };
  const nGames = games.length, nSite = site.length;
  const body = `<div class="nw-bar"><div class="nw-filter" role="group" aria-label="Show"><button type="button" class="chip on" data-f="all" aria-pressed="true">All</button><button type="button" class="chip" data-f="game" aria-pressed="false">New indie games <span>${nGames}</span></button><button type="button" class="chip" data-f="site" aria-pressed="false">Site news <span>${nSite}</span></button></div>
<p class="nw-follow">Follow along: <a href="https://x.com/ILoveWebGames" target="_blank" rel="noopener">X @ILoveWebGames</a> · <a href="https://www.youtube.com/@ILoveWebGames" target="_blank" rel="noopener">YouTube</a></p></div>
${adSlot('lead')}<section class="nw-list" id="nw-list">${afterNth(items.map(art).join('\n'), '</article>', 6, adSlot('lead'))}</section>
${items.length > SHOW ? `<p class="nw-more-p"><button type="button" class="btn" id="nw-more">Show older news</button></p>` : ''}
<div class="dev-end"><p>Made a game? Every game we publish gets its own news here and a post on X.</p><a class="btn" href="${ur('/submit-game/')}">Submit your game</a></div>
<script>
(function(){
  var list=document.getElementById('nw-list'), more=document.getElementById('nw-more'), f='all', open=false;
  var all=[].slice.call(list.querySelectorAll('.news-item'));
  function show(){ var n=0; all.forEach(function(a){ var ok=f==='all'||a.dataset.k===f; if(ok) n++; a.hidden=!ok||(!open&&n>${SHOW}); }); if(more) more.parentNode.hidden=open||n<=${SHOW}; }
  [].forEach.call(document.querySelectorAll('.nw-filter button'), function(b){ b.addEventListener('click', function(){ f=b.dataset.f; [].forEach.call(document.querySelectorAll('.nw-filter button'), function(x){ var on=x===b; x.classList.toggle('on',on); x.setAttribute('aria-pressed',on?'true':'false'); }); show(); }); });
  if(more) more.addEventListener('click', function(){ open=true; show(); });
})();
</script>`;
  const ld = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: `News & Updates | ${cfg.name}`, url: abs('/news/'),
    mainEntity: { '@type': 'ItemList', itemListElement: items.slice(0, 20).map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: x.k === 'game' ? abs(gHref(x.g).replace(B, '')) : (/^https?:/.test(x.n.link) ? x.n.link : abs(x.n.link)), name: x.k === 'game' ? `New indie game: ${x.g.title}` : x.n.title })) } };
  textPage('news', 'News & Updates', body, `News from ${cfg.name}: new indie browser games the day they go live, new tools for game developers and what changed on the site.`, [ld], 0.6,
    { eyebrow: 'News', seoTitle: 'News & Updates: new indie games and site news',
      lead: `New games from independent developers, the day they go live, and everything new on ${esc(cfg.name)}.`,
      cta: `<a class="btn" href="${ur('/indie-games/')}">All indie games</a><a class="ghost-cta" href="https://x.com/ILoveWebGames" target="_blank" rel="noopener">Follow us on X</a>` });
}

// /featured/ — sales page for paid Sponsored slots (Marko 14.12.2026). Checkout is a PayPal payment link;
// the buyer picks one of our published indie games, pays on PayPal and tells us the game by replying to the receipt.
{
  const fGames = all.filter(g => g.community).sort((a, b) => String(a.title).localeCompare(String(b.title)));
  const days = FEATURED.days || 7;
  const PR = FEATURED.promo && FEATURED.promo.until >= new Date().toISOString().slice(0, 10) ? FEATURED.promo : null;
  const priceHtml = PR ? `<s>${esc(FEATURED.price)}</s> <strong>${esc(PR.price)}</strong>` : esc(FEATURED.price || '$9');
  const promoNote = PR ? `<p class="ft-promo${/christmas/i.test(PR.label) ? ' ft-xmas' : ''}"><strong>${esc(PR.label)}<i>:</i></strong> Lower prices on Featured, Boost and Month bought until ${esc(new Date(PR.until + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))}. The price on the button already includes it.</p>` : '';
  const thanks = `<div class="sg-done" id="ft-done" hidden><h2>Thank you, payment received.</h2><p>Your game goes into the place you bought (the large banner at the top of the homepage, first in line with Top spot) within 24 hours. PayPal sends you the receipt; we send a short confirmation when the slot starts. Questions: <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a>.</p></div>`;
  const todayF = new Date().toISOString().slice(0, 10);
  const maxSlots = FEATURED.maxActive || 5;
  const busy = (FEATURED.active || []).filter(x => !x.own && !x.gift && x.until >= todayF).length;
  const freeSlots = Math.max(0, maxSlots - busy);
  const slotsNote = `<p class="ft-slots"><strong>${freeSlots} of ${maxSlots}</strong> slots free right now.${freeSlots ? ' No waiting: your slot starts within 24 hours, or on the date you pick.' : ' New buyers start as soon as a slot frees up, in the order they paid.'}</p>`;
  // Preview uses a real published indie game, clearly marked as an example.
  const gwF = readJSON(path.join(ROOT, 'data/game-of-week.json'), null);
  // Example slot = the most recent paying sponsor (Marko 18.12.2026), else the indie Game of the Week
  const lastSpon = [...(FEATURED.active || [])].sort((a, b) => String(b.from || '').localeCompare(String(a.from || ''))).map(x => all.find(g => g.slug === x.slug)).find(Boolean);
  // the preview's Live dot shows only while that sponsor's slot is running today
  const LIVE_EX = !!lastSpon && (FEATURED.active || []).some(x => x.slug === lastSpon.slug && (x.from || '') <= today && x.until >= today);
  const exG = lastSpon || (gwF && all.find(g => g.slug === gwF.slug && g.community)) || fGames[0];
  const exImg = exG ? small(exG.cover || exG.thumb) : '';
  const pvCard = (g, ids) => { const im = small(g.cover || g.thumb); return `<div class="ft-ex-row"><h3>Sponsored</h3><article${ids ? ' id="ft-pv"' : ''}>
<a class="ft-ex-media" data-pv-thumb${ids ? ' id="ft-pv-media"' : ''} href="${gHref(g)}" style="--t:url('${esc(im)}')"><img${ids ? ' id="ft-pv-img"' : ''} src="${esc(im)}" alt="${esc(g.title)}" width="512" height="384" loading="lazy" decoding="async"${g.video ? ' hidden' : ''}><video${ids ? ' id="ft-pv-vid"' : ''} ${g.video ? `src="${esc(g.video)}" ` : 'hidden '}poster="${esc(im)}" muted loop playsinline autoplay preload="metadata"></video></a>
<b${ids ? ' id="ft-pv-title"' : ''}>${esc(g.title)}</b><small${ids ? ' id="ft-pv-by"' : ''}>${g.studio ? `by ${esc(g.studio)}` : ''}</small>
</article></div>`; };
  // Preview (Marko 18.12.2026): shows the latest paying sponsor until the buyer picks a game, then only the chosen game.
  // Marko 30.12.2026: it also follows the picked package and shows every place that package really buys.
  const PV_CLIPS = readJSON(path.join(ROOT, 'data/recommended.json'), {}).clips || {};
  const pvBig = g => (PV_CLIPS[g.slug] || {}).image || g.cover || g.thumb;
  const place = (key, title, inner) => `<figure class="ft-place ft-place-${key}" data-place="${key}"><figcaption>${title}</figcaption>${inner}</figure>`;
  const tenArt = fGames.filter(g => g !== exG && g.thumb).slice(0, 2);
  const preview = exG ? `<h2 id="ft-look">How your slot looks</h2>
<p class="muted small" id="ft-pv-note">${lastSpon ? `Live on the homepage right now: ${esc(lastSpon.title)}, our latest sponsor.` : 'Example with a game already published here.'} Choose your game above to see it in this place.</p>
<div class="ft-preview">
${place('hero', '<span id="ft-pv-herocap">Large banner at the top of the homepage, 7 days</span>', `<div class="ft-ex-hero"><article class="pv-card"><span class="pv-media" data-pv-bg style="--t:url('${esc(pvBig(exG))}')"><img data-pv-big src="${esc(pvBig(exG))}" alt="" loading="lazy" decoding="async"></span><div class="pv-meta"><div class="pv-txt"><p class="pv-spon">Sponsored</p><h2 data-pv-title>${esc(exG.title)}</h2><small data-pv-by>${exG.studio ? `by ${esc(exG.studio)}` : ''}</small></div><span class="btn pv-play">\u25B6 Play</span></div></article></div><div class="ft-ex-slides" hidden><span>Top spot<small>1st</small></span><span class="you"><img data-pv-img src="${esc(exImg)}" alt="" loading="lazy" decoding="async"><small>Your slide</small></span><span>Other games</span><span>Our picks</span></div>`)}
${place('row', 'Sponsored row, under the banner', pvCard(exG, true))}
${place('tile', '2\u00d72 tile on page one of All games and your categories', `<div class="grid ft-ex-grid"><a class="card card-spon fit" data-pv-thumb href="${gHref(exG)}" style="--t:url('${esc(exImg)}')"><img data-pv-img src="${esc(exImg)}" alt="" loading="lazy" decoding="async"><span data-pv-title>${esc(exG.title)}</span><em class="spon-tag">Sponsored</em></a><i></i><i></i><i></i><i></i></div>`)}
${place('ten', "Today's 10 games on the homepage, a Sponsored place shared in turn", `<div class="tenbox"><div><h2>Today's 10 games</h2><p>Ten picks, one after another. A new set every day.</p><span class="btn">\u25B6 Start</span></div><div class="tenbox-art">${[tenArt[0], exG, tenArt[1]].map((g, i) => g ? `<img${i === 1 ? ' data-pv-img' : ''} src="${esc(small(g.thumb))}" alt="" loading="lazy" decoding="async">` : '').join('')}</div><small class="tenbox-spon">Sponsored: <span data-pv-title>${esc(exG.title)}</span></small></div>`)}
</div>
<p class="muted small">The cover, the title and the play button take players to your game page on ${esc(cfg.name)}. The studio name links to your own website.</p>
<script>
(function(){
  var G=${JSON.stringify(Object.fromEntries(fGames.map(g => [g.slug, [g.title, g.studio || '', small(g.cover || g.thumb), String(g.short || '').slice(0, 125), gHref(g), g.video || '', pvBig(g)]]))).replace(/</g, '\\u003c')};
  var radios=[].slice.call(document.querySelectorAll('input[name=ft-pkg]'));
  function places(){
    var r=radios.filter(function(x){ return x.checked; })[0], id=r?r.value:'featured';
    document.querySelector('.ft-place-ten').hidden=id==='featured';
    document.getElementById('ft-pv-herocap').textContent=(id==='top'?'First slide in the large banner at the top of the homepage':'Your slide in the large banner, after the Top spot games')+', '+(id==='month'?30:7)+' days';
    document.querySelector('.ft-ex-hero').hidden=id!=='top';
    document.querySelector('.ft-ex-slides').hidden=id==='top';
  }
  radios.forEach(function(r){ r.addEventListener('change', places); });
  places();
  var sel=document.getElementById('ft-game');
  sel.addEventListener('change', function(){
    var d=G[sel.value]; if(!d) return;
    var img=document.getElementById('ft-pv-img'), m=document.getElementById('ft-pv-media'), t=document.getElementById('ft-pv-title');
    img.src=d[2]; img.alt=d[0]; m.href=d[4]; m.style.setProperty('--t',"url('"+d[2]+"')");
    var v=document.getElementById('ft-pv-vid'); v.poster=d[2];
    if(d[5]){ v.src=d[5]; v.hidden=false; img.hidden=true; v.play().catch(function(){}); } else { v.pause(); v.removeAttribute('src'); v.load(); v.hidden=true; img.hidden=false; }
    t.textContent=d[0];
    document.getElementById('ft-pv-by').textContent=d[1]?'by '+d[1]:'';
    document.getElementById('ft-pv-note').textContent='This is how '+d[0]+' would look with the package you picked.';
    var lv=document.getElementById('ft-pv-live'); if(lv) lv.hidden=true;
    [].forEach.call(document.querySelectorAll('[data-pv-big]'), function(e){ e.src=d[6]; });
    [].forEach.call(document.querySelectorAll('[data-pv-bg]'), function(e){ e.style.setProperty('--t',"url('"+d[6]+"')"); });
    [].forEach.call(document.querySelectorAll('[data-pv-by]'), function(e){ e.textContent=d[1]?'by '+d[1]:''; });
    [].forEach.call(document.querySelectorAll('.ft-preview [data-pv-img]'), function(e){ e.src=d[2]; });
    [].forEach.call(document.querySelectorAll('[data-pv-title]'), function(e){ e.textContent=d[0]; });
    [].forEach.call(document.querySelectorAll('[data-pv-thumb]'), function(e){ e.style.setProperty('--t',"url('"+d[2]+"')"); e.href=d[4]; });
  });
})();
</script>` : '';
  const gameSelect = `<label for="ft-game"><strong>Which game?</strong></label>
<div class="ft-combo"><input id="ft-find" type="search" placeholder="Type your game or studio, or pick from the list" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="ft-list" aria-label="Find your game"><input type="hidden" id="ft-game" value="">
<ul class="ft-list" id="ft-list" role="listbox" hidden>${fGames.map(g => `<li role="option" data-v="${esc(g.slug)}" data-n="${esc(g.title)}" data-s="${esc((g.title + ' ' + (g.studio || '')).toLowerCase())}"><img src="${esc(small(g.thumb || g.cover))}" alt="" width="48" height="36" loading="lazy" decoding="async"><span><b>${esc(g.title)}</b>${g.studio ? `<small>${esc(g.studio)}</small>` : ''}</span></li>`).join('')}<li class="ft-none" hidden>No published game matches. Not listed? <a href="/submit-game/">Submit it for free first</a>.</li></ul></div>`;
  // Packages (Marko 18.12.2026): Featured / Boost / Month, each with its own PayPal link (promo link while the offer runs).
const TOP_PLACES = 3;
const topEnds = (FEATURED.active || []).filter(x => x.package === 'top' && !x.gift && x.until >= todayF).map(x => x.until).sort();
const topTaken = topEnds.length >= TOP_PLACES ? topEnds[topEnds.length - TOP_PLACES] : '';
  const longDay = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const topNext = topTaken && new Date(Date.parse(topTaken + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
  const topWhen = topTaken ? `All ${TOP_PLACES} places taken until ${longDay(topTaken)}. Book now and your week starts ${longDay(topNext)}` : `${TOP_PLACES - topEnds.length} of ${TOP_PLACES} places free: your week can start today`;
  const PKGS = (FEATURED.packages || []).map(k => ({ ...k, items: k.id === 'top' ? [topWhen, ...k.items] : k.items, now: PR ? (k.promoPrice || k.price) : k.price, link: (PR ? k.promoLink : k.regularLink) || '' }));
  const pkgCards = PKGS.map((k, i) => `<label class="ft-pkg"><input type="radio" name="ft-pkg" value="${esc(k.id)}"${i === 0 ? ' checked' : ''}><span class="ft-pkg-in">${k.tag ? `<em class="ft-pkg-tag">${esc(k.tag)}</em>` : ''}<b class="ft-pkg-n">${esc(k.name)}</b><span class="ft-pkg-p">${PR && k.promoPrice ? `<s>${esc(k.price)}</s> ` : ''}<strong>${esc(k.now)}</strong> <small>/ ${k.days} days</small></span><ul>${k.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul></span></label>`).join('');
  const buy = `<div class="ft-buy" id="ft-buy">
<p class="ft-step"><strong>1. Pick a package</strong></p>
<div class="ft-pkgs">${pkgCards}</div>
<p class="ft-step"><strong>2. Pick your game</strong></p>
${gameSelect.replace('<label for="ft-game"><strong>Which game?</strong></label>', '')}
<button class="btn big" id="ft-pay" type="button">Pay with PayPal or card</button>
<img class="pay-marks" src="https://www.paypalobjects.com/webstatic/mktg/Logo/AM_mc_vs_ms_ae_UK.png" alt="PayPal, Visa, Mastercard, Maestro and American Express accepted" loading="lazy" decoding="async">
<p class="muted small" id="ft-msg">One-time payment, no subscription. Secure checkout by PayPal, card accepted without an account.</p>
<p class="small"><a href="#ft-look">See where your game appears with this package</a></p>
</div>
<script>
(function(){
  var done=document.getElementById('ft-done'), box=document.getElementById('ft-buy'), msg=document.getElementById('ft-msg'), sel=document.getElementById('ft-game'), pay=document.getElementById('ft-pay');
  var P=${JSON.stringify(Object.fromEntries(PKGS.map(k => [k.id, { n: k.name, p: k.now, d: k.days, l: k.link }]))).replace(/</g, '\\u003c')}, mail=${JSON.stringify(cfg.contactEmail)};
  if (location.search.indexOf('thanks=1')>-1) { done.hidden=false; box.hidden=true; }
  function pk(){ var r=box.querySelector('input[name=ft-pkg]:checked'); return P[r?r.value:'featured']; }
  function label(){ var k=pk(); pay.innerHTML = k.l ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><b>Pay '+k.p+'</b><i></i><small>PayPal or card</small>' : '<b>Request '+k.n+' for '+k.p+'</b>'; }
  [].forEach.call(box.querySelectorAll('input[name=ft-pkg]'), function(r){ r.addEventListener('change', label); });
  label();
  var find=document.getElementById('ft-find'), list=document.getElementById('ft-list'), items=[].slice.call(list.querySelectorAll('li[data-v]')), none=list.querySelector('.ft-none'), act=-1, msg0=msg.textContent;
  function vis(){ return items.filter(function(li){ return !li.hidden; }); }
  function open(o){ list.hidden=!o; find.setAttribute('aria-expanded', o?'true':'false'); }
  function filt(){ var q=find.value.trim().toLowerCase(), n=0; items.forEach(function(li){ var h=!q || li.dataset.s.indexOf(q)>-1; li.hidden=!h; li.classList.remove('on'); if(h) n++; }); none.hidden=n>0; act=-1; open(true); }
  function pick(li){ sel.value=li.dataset.v; sel.dataset.name=li.dataset.n; find.value=li.dataset.n; open(false); msg.textContent=msg0; sel.dispatchEvent(new Event('change')); }
  find.addEventListener('focus', filt);
  find.addEventListener('input', function(){ if(sel.value && find.value!==sel.dataset.name){ sel.value=''; } filt(); });
  find.addEventListener('keydown', function(e){ var v=vis(); if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); if(list.hidden) filt(); v=vis(); if(!v.length) return; if(act>=0&&v[act]) v[act].classList.remove('on'); act=(act+(e.key==='ArrowDown'?1:-1)+v.length)%v.length; v[act].classList.add('on'); v[act].scrollIntoView({block:'nearest'}); } else if(e.key==='Enter'){ if(!list.hidden&&v.length){ e.preventDefault(); pick(v[act>=0?act:0]); } } else if(e.key==='Escape'){ open(false); } });
  list.addEventListener('mousedown', function(e){ var li=e.target.closest('li[data-v]'); if(li){ e.preventDefault(); pick(li); } });
  document.addEventListener('click', function(e){ if(!e.target.closest('.ft-combo')) open(false); });
  pay.addEventListener('click', function(){
    if (!sel.value) { msg.textContent='Choose your game first. Not listed? Submit it for free first.'; return; }
    var name=sel.dataset.name, k=pk();
    // record which game was picked, so a PayPal payment (which carries no game) can be matched by time; the amount tells the package
    try { var K='sb_publishable_bl8XkH55cD8R7M0cdpe6Xw_5osxFI1k'; fetch('https://pxjlcbjwdalctlyeljql.supabase.co/rest/v1/site_events',{method:'POST',keepalive:true,headers:{apikey:K,Authorization:'Bearer '+K,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({kind:'featured',slug:sel.value})}).catch(function(){}); } catch(e) {}
    var mailto='mailto:'+mail+'?subject='+encodeURIComponent(k.n+': '+name);
    if (k.l) {
      window.open(k.l,'_blank','noopener');
      msg.innerHTML='PayPal opened in a new tab. After paying, reply to the PayPal receipt or <a href="'+mailto+'">email us</a> with <strong></strong> so we know which game it is. Got a trailer? Add the link (optional) and we cut your Short from it in our style.';
      msg.querySelector('strong').textContent=name;
    } else {
      location.href=mailto+'&body='+encodeURIComponent("I'd like the "+k.n+" package for "+name+" ("+k.d+" days, "+k.p+").\\n\\nTrailer link (optional):\\n\\nPlease send me a payment link.\\n");
      msg.textContent='Your email app should open. If it does not, write to '+mail+' with your game name and the package.';
    }
  });
})();
</script>`;
  textPage('featured', 'Promote', `${promoNote}
${thanks}
${slotsNote}
${buy}
${preview}
${submittedLabel() ? `<div class="sg-proof"><div><b>${submittedLabel()}</b><span>games submitted</span></div><div><b>${INDIE_N.toLocaleString('en-US')}</b><span>indie games published</span></div><div><b>${INDIE_STUDIOS.toLocaleString('en-US')}</b><span>independent developers</span></div>${PLAYS_28 ? `<div><b>${PLAYS_28.toLocaleString('en-US')}</b><span>game plays in the last 28 days</span></div>` : ''}</div>` : ''}
<h2>What every package includes</h2>
<div class="dev-hub sg-get">
<div class="dev-tile" data-ico="\u{1F3E0}"><b>The top of our homepage</b><span>7 days, or 30 with Month, in a row clearly labelled Sponsored, above the Indie Spotlight. At most ${FEATURED.maxActive || 5} games share the row.</span></div>
<div class="dev-tile" data-ico="\u{1F5BC}"><b>Your game, front and center</b><span>Cover, title, short description and a play button that take players to your game page, plus a link to your own site.</span></div>
<div class="dev-tile" data-ico="\u{1F3AC}"><b>A YouTube Short of your game</b><span>Two with Month, on <a href="https://www.youtube.com/@ILoveWebGames" rel="noopener" target="_blank">@ILoveWebGames</a>. Real gameplay we record ourselves, or cut from your trailer if you send one.</span></div>
<div class="dev-tile" data-ico="\u{1F4E2}"><b>Posts on X</b><span>We post about your game on <a href="https://x.com/ILoveWebGames" rel="noopener" target="_blank">@ILoveWebGames</a> and tag you if you are on X: 3 posts with Featured, 4 with Boost (one shares your Short), 1 to 2 a week with Month. Spread over your slot, each showing something new from your game.</span></div>
<div class="dev-tile" data-ico="\u{23F1}"><b>Live within 24 hours</b><span>Your slot starts within a day of payment, or on the date you pick, and we email you when it is live.</span></div>
<div class="dev-tile" data-ico="\u{1F4CA}"><b>Real numbers</b><span>Boost and Month come with a report: views of your Short, clicks from the search ad and plays of your game on our site. No estimates.</span></div>
<div class="dev-tile" data-ico="\u{1F381}"><b>Everything free stays free</b><span>Your game page in six languages, a guide from actually playing it, your <a href="${ur('/studio/panda-games/')}">studio page</a> and a shot at Indie Game of the Day, Week and Month. Paid or not.</span></div>
</div>
<h2>Who can buy</h2>
<ul class="dev-nots dev-yes"><li>Developers of games already published on ${esc(cfg.name)}</li><li>Every game is played and accepted for free first</li><li>Not published yet? <a href="${ur('/submit-game/')}">Submit your game</a>, it costs nothing</li></ul>
<h2>What money does not buy</h2>
<ul class="dev-nots"><li>Publication or a review</li><li>A promised number of views, visits or plays</li><li>Any badge or award</li></ul>
${FEATURED.article ? `<section class="dev-hero ft-art-hero" id="sponsored-article"><span class="eyebrow">For businesses</span><h2>${esc(FEATURED.article.name)}</h2><p>Not a game developer? Place one article on a games-related topic in our <a href="${ur('/guides/')}">Game guides</a> section. <strong>${esc(FEATURED.article.price)}</strong>, paid after it is published.</p><ul class="ft-art-list">${FEATURED.article.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul><div class="hero-cta"><a class="btn" href="${esc(ART_ORDER)}">Email us to order</a><span class="ft-art-mail">${esc(cfg.contactEmail)}</span></div></section>` : ''}
${CATSPON.price ? (() => { const taken = [...CATSPON_NOW.values()].map(x => { const c = activeCats.find(k => k.slug === x.cat); return c ? `<li><a href="${cHref(c.slug)}">${esc(c.h1 || c.name || c.slug)}</a>: Booked until ${esc(dayLabel(x.until))}</li>` : ''; }).join(''); return `<section class="dev-hero ft-art-hero ft-cat-hero" id="category-top"><span class="eyebrow">For businesses</span><h2>${esc(CATSPON.name)}</h2><p>Put your brand at the top of one of our ${activeCats.length} category pages, for example <a href="${cHref('puzzle')}">Puzzle</a>. <strong>${esc(CATSPON.price)}</strong> for ${CATSPON.days} days, paid after we approve your banner.</p><ul class="ft-art-list">${CATSPON.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${taken ? `<p class="ft-cat-booked-h">Taken right now</p><ul class="ft-cat-booked">${taken}</ul><p class="ft-cat-wait">Want a taken category? We put you on its waiting list, and you can take another category in the meantime.</p>` : ''}<div class="hero-cta"><a class="btn" href="${esc(CATSPON_ORDER)}">Email us to order</a><span class="ft-art-mail">${esc(cfg.contactEmail)}</span></div></section>`; })() : ''}
${(() => { const RV = readJSON(path.join(ROOT, 'data/review.json'), {}); const p = RV.promoUntil && TODAY <= RV.promoUntil && RV.promoPrice ? RV.promoPrice : RV.price; return `<section class="dev-hero ft-art-hero" id="game-review"><span class="eyebrow">For developers</span><h2>Get a game review</h2><p>We play your browser game for at least 30 minutes on computer and phone and send you a written report within ${RV.days || 2} days. <strong>${esc(p)}</strong>, one-time.</p><div class="hero-cta"><a class="btn" href="${ur('/game-review/')}">Get a review</a> <a class="ghost-cta" href="${ur('/game-review/sample/')}">See a sample report</a></div></section>`; })()}
<h2>Questions</h2>
<div class="faq-list">${[
  ['Do I need a PayPal account?', 'No. The PayPal page also takes a debit or credit card without an account.'],
  ['How do you know which game I paid for?', 'The PayPal checkout asks for your game. You can also reply to the receipt or email ' + cfg.contactEmail + '.'],
  ['Can you use my trailer?', 'Yes, if you want. Add the link at checkout or by email (optional). We cut the Short from your trailer and our own gameplay, in our style. No trailer? We record the gameplay ourselves.'],
  ['Can I pick the start date?', 'Yes. Write the date in your email. Without a date, the slot starts within 24 hours of payment.'],
  ['Can I book longer?', 'Yes. Month gives you 30 days. Featured and Boost are 7 days each, and paid weeks run back to back.'],
  ['What about refunds?', 'Each package is a one-time payment through PayPal, by PayPal account or card. If we cannot run your slot, you get a full refund, and you can ask for a refund within 14 days of purchase.']
].map(([q, a]) => `<details class="faq-item"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
<p class="muted small">Details: <a href="${ur('/refund-policy/')}">Refund policy</a> and <a href="${ur('/terms/')}">Terms</a>, section 7.</p>
<div class="dev-end"><p>Pick a package and your game. It takes a minute.</p><a class="btn" href="#ft-buy">Choose a package</a></div>`, `Promote your HTML5 browser game: put your published indie game at the top of the ${cfg.name} homepage for ${days} days, with a YouTube Short. One-time ${FEATURED_PRICE_NOW}.`, [], 0.3, { art: fanArt(), eyebrow: 'For game developers', seoTitle: 'Feature your HTML5 game: promote a browser game on our homepage',
      lead: `Already published on ${esc(cfg.name)}? Put your game in the large banner and the <strong>Sponsored</strong> row at the top of our homepage. Four packages, from ${priceHtml}.`,
      cta: `<a class="btn" href="#ft-buy">Choose a package</a><a class="ghost-cta" href="${ur('/developers/')}">Everything for developers</a>` });
}

write('404.html', layout({ title: `Page not found | ${cfg.name}`, desc: 'Page not found.', canonical: abs('/404.html'), noindex: true,
  body: `<article class="text center"><img class="owl-404" src="${B}/assets/owl/question.webp" alt="" width="360" height="360"><h1>404 — Game over?</h1><p>This page doesn't exist (anymore). But there are ${all.length} games that do.</p><p><a class="btn big" href="${u('/')}">Back to games</a></p></article>${row('Try one of these', null, top('hot', 12))}` }));

// /sponsored-article/ was its own page for one hour (26.12.2026); Marko wanted it only on /featured/, so the old address forwards there
if (FEATURED.article) { const to = ur('/featured/#sponsored-article'); write('sponsored-article/index.html', `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><title>Sponsored article | ${esc(cfg.name)}</title><link rel="canonical" href="${esc(abs('/featured/'))}"><meta http-equiv="refresh" content="0; url=${esc(to)}"></head><body><p><a href="${esc(to)}">Sponsored article</a></p></body></html>`); }

emitArticles({ ART: ARTICLES, all, topics, layout, write, addUrl, textPage, abs, ur, esc, gHref, tHref, cfg, adSlot, KID_TOPICS, card });
let SITEMAP_OFFERED = 0;
// SITEMAP / ROBOTS / MANIFEST
// one child sitemap per language (Google reads at most 50,000 URLs per file), listed from a sitemap index at the same /sitemap.xml
{
  const urlXml = s => `<url><loc>${esc(s.loc)}</loc><lastmod>${s.lastmod || today}</lastmod>${s.image ? `<image:image><image:loc>${esc(s.image.img)}</image:loc></image:image>` : ''}</url>`;
  const langOf = loc => { const m = loc.slice(ABS.length).match(/^\/([a-z]{2})\//); return m && m[1] !== 'en' && LANGS.some(l => (l.code || l) === m[1]) ? m[1] : 'en'; };
  // Search Console 31.12.2026: 3,140 pages indexed, 13,347 "Discovered - currently not indexed", 10 clicks in 28 days,
  // none of them on a translated game page. Those pages (about 12,000) stay live with their hreflang links but are
  // left out of the sitemap, so the crawl budget goes to the English games, guides and the translated main pages.
  // SITEMAP_TR_GAMES=<n> offers n translated games per language again once the English pages are indexed.
  const TR_GAMES = Number(process.env.SITEMAP_TR_GAMES || 0);
  const trGame = s => s.loc.slice(ABS.length).match(/^\/([a-z]{2})\/games\//);
  const keep = new Set(sitemap.filter(s => !trGame(s)));
  const byLang = {};
  for (const s of sitemap) { const m = trGame(s); if (m) (byLang[m[1]] ||= []).push(s); }
  for (const list of Object.values(byLang))             // our own and community games first, then the rest
    list.sort((a, b) => b.prio - a.prio).slice(0, TR_GAMES).forEach(s => keep.add(s));
  const offered = sitemap.filter(s => keep.has(s));
  SITEMAP_OFFERED = offered.length;
  const groups = {};
  for (const s of offered) (groups[langOf(s.loc)] ||= []).push(s);
  const files = [];
  for (const [lang, list] of Object.entries(groups)) for (let i = 0; i < list.length; i += 45000) {
    const name = `sitemap-${lang}${i ? '-' + (i / 45000 + 1) : ''}.xml`;
    write(name, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${list.slice(i, i + 45000).map(urlXml).join('\n')}\n</urlset>\n`);
    files.push(name);
  }
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files.map(f => `<sitemap><loc>${esc(ABS + '/' + f)}</loc><lastmod>${today}</lastmod></sitemap>`).join('\n')}\n</sitemapindex>\n`);
}
// llms.txt: a plain summary for AI assistants and AI search (llmstxt.org)
{
  const ownG = all.filter(g => g.own), indieG = all.filter(g => g.community);
  const line = g => `- [${g.title}](${abs(gHref(g).replace(B, ''))}): ${(g.short || '').replace(/\s+/g, ' ')}`;
  write('llms.txt', `# ${cfg.name}

> ${cfg.name} (${cfg.url}) is a free HTML5 game portal with ${roundedCount.toLocaleString('en-US')}+ browser games that play instantly on desktop, tablet and phone, with no downloads and no sign-up. It is run by ${cfg.studio}, an escape room and game studio from Novi Sad, Serbia. Independent developers can submit their own HTML5 games for free.

## For players
- [All games](${abs('/all/')}): the full catalogue
- [New games](${abs('/new/')}): recently added games
- [News & Updates](${abs('/news/')}): every new indie game the day it goes live, new tools for developers and site news
- [Top 100 indie games](${abs('/top-100/')}): ranked every day by our score and by the players
${activeCats.map(c => `- [${c.h1}](${abs(cHref(c.slug).replace(B, ''))})`).join('\n')}

${Object.keys(ARTICLES).length ? `## Guides\n- [Game guides and tips](${abs('/guides/')}): original articles on how to get better at, start with and tell apart each kind of game on the site\n\n` : ''}## For game developers
- [Submit your HTML5 game](${abs('/submit-game/')}): free and non-exclusive. Our team plays every game we publish; accepted games get their own page with credit and a link back to the developer, and stay embedded from the developer's own URL with their own ads. Games on Playgama, GameMonetize or GamePix earn the developer their network share for every play on the site.
- What gets published: ${ACCEPT_1_IN ? `roughly one submission in ${ACCEPT_WORD}` : 'a minority of submissions'}. Accepted: complete, polished HTML5/WebGL games with real depth, an English interface, family-friendly content, and a direct link that can be embedded in an iframe. Usually turned down: daily guess-the-word style clones, demos with only a few levels, pure-luck toys, joke or parody pages, links to a whole portal or to a page wrapped in sign-up and premium menus, and games built on brands the developer has no rights to. A game that was not selected can be fixed and sent again.
- [State of Indie Web Games 2026](${abs('/state-of-indie-web-games-2026/')}): yearly report counted from the site's own data. ${Y26.totals.submissions.toLocaleString('en-US')} indie browser games submitted by ${Y26.totals.developers.toLocaleString('en-US')} developers from 29 Oct to 26 Dec 2026, ${Y26.totals.published} published (${(100 * Y26.totals.published / Y26.totals.submissions).toFixed(1)}%). Charts by week, genre, hosting, game network and phone support, the top reasons games were turned down, how developers found the site (an AI assistant was the most common answer), and the 20 best indie web games of 2026. Raw numbers: ${abs('/state-of-indie-web-games-2026/data.json')}
- [For game developers](${abs('/developers/')}): how publishing on the site works, with links to the submit form, badges and guides.
- [HTML5 game iframe checklist](${abs('/html5-game-iframe-checklist/')}): ten checks so a browser game loads and plays correctly when a portal embeds it (HTTPS, X-Frame-Options, frame-ancestors, focus, audio, storage).
- [Where to publish your HTML5 game](${abs('/publish-html5-game/')}): Poki, CrazyGames, Playgama, GamePix, GameMonetize, Kongregate, Armor Games, YouTube Playables, Google GameSnacks, itch.io, Game Jolt and Newgrounds compared side by side: revenue share, exclusivity, review and payouts.

## Custom games made to order
- [Custom games for brands and people](${abs('/custom-games/')}): ${cfg.studio} designs and builds browser games to order. For businesses: branded campaign games, prize games and giveaways, games for events and fairs, escape room style team building puzzles. As personal gifts: birthday, proposal, anniversary or wedding games and games about a friend, on a private link. Plays on any phone or computer with no download. Enquiries: ${cfg.contactEmail}

## Games made by ${cfg.studio}
${ownG.map(line).join('\n')}

## Games from independent developers
${indieG.map(line).join('\n')}

## The developers themselves
Each developer whose game is here has their own page: what they made, our notes from playing it, and a link to their own site.
${[...new Map(indieG.filter(g => g.studio).map(g => [g.studio, g])).values()]
  .sort((a, b) => String(a.studio).localeCompare(String(b.studio)))
  .map(g => `- [${g.studio}](${abs('/studio/' + slugify(g.studio) + '/')})`).join('\n')}

## Tools for developers
- [Free game cover checker](${abs('/cover-check/')}): sizes for Poki and CrazyGames, borders, contrast and clutter at thumbnail size, preview next to other games; runs in the browser
- [Free HTML5 game portal checker](${abs('/game-check/')}): can portals embed your game? Iframe rules, HTTPS, mobile, speed
- [HTML5 game review](${abs('/game-review/')}): our team plays your game 30+ minutes on desktop and phone; report with score, bugs, top fixes and a playthrough video
- [Sample retest, before and after](${abs('/game-review/sample/retest/')}): the same game retested after its update, score 74 to 88, fixes checked, side-by-side video
- [Sample game review report](${abs('/game-review/sample/')}): a full real example of the review, done on our own game Ball Ball Away

## Collections
Hand-picked pages for a kind of game, each with where to start and an FAQ.
${topics.filter(t => !t.into).map(t => `- [${t.h1}](${abs('/' + t.slug + '/')})`).join('\n')}

## About
- [About](${abs('/about/')})
- [FAQ](${abs('/faq/')}): free to play, no account, no download, works on phones
- [Contact](${abs('/contact/')}): ${cfg.contactEmail}
`);
}
write('robots.txt', `User-agent: *\nAllow: /\nDisallow: ${B}/search/\n\nSitemap: ${abs('/sitemap.xml')}\n`);
write('manifest.webmanifest', JSON.stringify({ name: cfg.name, short_name: cfg.shortName, start_url: u('/'), display: 'standalone', background_color: '#0f1720', theme_color: '#0f1720', description: `${cfg.slogan} ${cfg.tagline}`, icons: [{ src: u('/assets/icon-192.png'), sizes: '192x192', type: 'image/png' }, { src: u('/assets/icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any maskable' }, { src: u('/favicon.svg'), sizes: 'any', type: 'image/svg+xml' }] }));
if (process.env.CNAME) write('CNAME', process.env.CNAME + '\n');
// ads.txt: AdSense line is added automatically once adsenseClient is set; partner lines come from config.adsTxt
{
  const lines = [...(cfg.adsTxt || [])];
  if (cfg.adsenseClient) lines.unshift(`google.com, ${cfg.adsenseClient.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0`);
  // partner ads.txt blocks stored as files (e.g. GamePix property snippet)
for (const f of ['data/ads-gamepix.txt']) { const p = path.join(ROOT, f); if (fs.existsSync(p)) lines.push('', ...fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trimEnd())); }
// partner lists repeat some sellers: keep the first line of each
const seen = new Set();
const uniq = lines.filter(l => { const k = l.replace(/#.*/, '').replace(/\s+/g, '').toLowerCase(); if (!k) return true; if (seen.has(k)) return false; seen.add(k); return true; });
if (uniq.length) write('ads.txt', uniq.join('\n') + '\n');
}
write('.nojekyll', '');

// what the translator needs to know: every UI phrase the pages actually use
try {
  fs.mkdirSync(path.join(ROOT, '.cache'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, '.cache/phrases.json'), JSON.stringify([...PHRASES].sort(), null, 1));
  fs.writeFileSync(path.join(ROOT, '.cache/topic-games.json'), JSON.stringify(topics.map(t => ({
    slug: t.slug, h1: t.h1, kw: t.kw,
    games: t.list.filter(g => !g.own).slice(0, 18).map(g => ({ slug: g.slug, title: g.title, description: g.description })),
  }))));
  fs.writeFileSync(path.join(ROOT, '.cache/cats.json'), JSON.stringify({
    cats: activeCats.map(c => ({ key: c.slug, name: c.name, h1: c.h1, intro: CAT_INTRO[c.slug] || '' })),
    topics: topics.map(t => ({ key: 'topic:' + t.slug, h1: t.h1, kw: t.kw, intro: t.intro })),
  }, null, 1));
} catch (e) { console.warn('phrase dump failed: ' + e.message); }

// published games that left every feed: a noindex redirect page instead of a hard 404, then remember today's set
{
  LANG = 'en';
  const live = new Set(all.map(g => g.slug));
  let gone = 0;
  for (const s of published) {
    if (live.has(s) || !/^[a-z0-9-]+$/.test(s)) continue;
    const to = u('/');
    write(`games/${s}/index.html`, `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><title>Game moved | ${esc(cfg.name)}</title><link rel="canonical" href="${esc(abs('/'))}"><meta http-equiv="refresh" content="0; url=${esc(to)}"></head><body><p>This game is no longer available. <a href="${esc(to)}">Play other free games</a>.</p></body></html>\n`);
    gone++;
    // the translated copies of a retired game used to be real pages too: same redirect, to that language's home, instead of a 404
    for (const l of LANGS) if ((GAMETR[l.code] || {})[s] && Object.keys(UI[l.code] || {}).length >= 20) {
      const home = B + '/' + l.code + '/';
      write(`${l.code}/games/${s}/index.html`, `<!doctype html>\n<html lang="${l.code}"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><title>${esc(cfg.name)}</title><link rel="canonical" href="${esc(ABS + '/' + l.code + '/')}"><meta http-equiv="refresh" content="0;url=${esc(home)}"></head><body><a href="${esc(home)}">${esc(cfg.name)}</a></body></html>\n`);
    }
  }
  // developers' games that are off the site (their host refuses to be framed or is down): developers' badges, X posts and
  // Google still point at these pages, so send visitors to the indie games list instead of a 404. Comes back by itself with the game.
  const offline = readJSON(path.join(ROOT, 'data/community-games.json'), []).filter(o => !live.has(o.slug));
  const toIndie = file => { if (!fs.existsSync(path.join(DIST, file))) write(file, `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><title>Game moved | ${esc(cfg.name)}</title><link rel="canonical" href="${esc(abs('/indie-games/'))}"><meta http-equiv="refresh" content="0; url=${esc(u('/indie-games/'))}"></head><body><p>This game is not available right now. <a href="${esc(u('/indie-games/'))}">Play other indie games</a>.</p></body></html>\n`); };
  for (const o of offline) {
    toIndie(`games/${o.slug}/index.html`);
    for (const l of LANGS) if ((GAMETR[l.code] || {})[o.slug]) toIndie(`${l.code}/games/${o.slug}/index.html`);
    if (o.studio) toIndie(`studio/${slugify(o.studio)}/index.html`);
  }
  fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(DIST, 'assets/retired.json'), JSON.stringify([...published, ...offline.map(o => o.slug)].filter(s => !live.has(s))));
  const next = [...new Set([...published, ...all.filter(g => !g.own && !g.community).map(g => g.slug)])].sort();
  fs.writeFileSync(PUBLISHED_FILE, next.join('\n') + '\n');
  const seen = { ...firstSeen };
  for (const g of all) if (!g.own && !seen[g.slug]) seen[g.slug] = g.community ? (g.added || TODAY) : TODAY;
  fs.writeFileSync(FIRST_SEEN_FILE, JSON.stringify(Object.fromEntries(Object.entries(seen).sort()), null, 0).replace(/,"/g, ',\n"') + '\n');
  console.log(`published.txt: ${next.length} slugs, ${gone} retired games redirected`);
}

// /all/<n>/ pages that existed before the catalogue cut (up to ~105 pages): noindex redirect to /all/ instead of a 404
{
  LANG = 'en';
  let old = 0;
  for (let n = 2; n <= 120; n++) {
    if (fs.existsSync(path.join(DIST, `all/${n}/index.html`))) continue;
    const to = u('/all/');
    write(`all/${n}/index.html`, `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><title>All games | ${esc(cfg.name)}</title><link rel="canonical" href="${esc(abs('/all/'))}"><meta http-equiv="refresh" content="0; url=${esc(to)}"></head><body><p>This page has moved. <a href="${esc(to)}">See all games</a>.</p></body></html>\n`);
    old++;
  }
  console.log(`old /all/ pages redirected: ${old}`);
}

console.log(`Built ${all.length} games (${ours.length} ours), ${activeCats.length} categories, ${sitemap.length} URLs built, ${SITEMAP_OFFERED} in sitemap -> dist/`);

// Home page SEO guard (Marko 31.12.2026: keep the score up): the build fails if one of these slips
{
  const h = (await import('node:fs')).readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  const title = h.match(/<title>(.*?)<\/title>/s)[1], desc = h.match(/name="description" content="([^"]*)"/)[1];
  const bad = [
    (h.match(/<h1[ >]/g) || []).length !== 1 && 'exactly one h1',
    (title.length < 30 || title.length > 65) && `title length ${title.length}`,
    (desc.length < 70 || desc.length > 160) && `description length ${desc.length}`,
    (h.match(/<(b|strong)[ >]/g) || []).length > 49 && 'more than 49 bold tags',
    (h.match(/<img [^>]*>/g) || []).some(i => !i.includes(' alt=')) && 'image without alt'
  ].filter(Boolean);
  if (bad.length) throw new Error(`Home SEO check failed: ${bad.join(', ')}`);
}
