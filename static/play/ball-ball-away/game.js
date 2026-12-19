'use strict';
(() => {
// ================= constants (world units, y grows downward) =================
const GROUND = 540, WORLD_H = 600;
let R = 14; // ball radius; bigger on phones (set in resize)
const GRAV = 600, MAX_SPEED = 820;
const LINE_E = .9, LINE_MIN_BOUNCE = 400, LINE_LEN = 300, LINE_LEN_LONG = 480, MAX_LINES = 3, LINE_W = 8, LINE_FORWARD = 240;
const TERRAIN_E = .55;
const SLOWMO = .35, LAUNCH = { x: 300, y: -560 };
const PHONE_HUD_H = 46;
const PULL_R = 190, PULL = 420; // a portal gently draws in a ball that comes close
const RING_RY = 78, RING_RX = 32, RIM_R = 8, CEIL = -150, RING_Y_MIN = 105;
const LINE_HITS_MAX = 6; // more line impacts than this in one second = the ball is trapped
const HINT_HIGHER = 'Lines can go anywhere.<br>Draw higher.';
const HAZ = '#ff3d5a'; // colour of everything that breaks lines (cannons, lasers)
const CANNON_FROM = 6, GATE_FROM = 9, LASER_FROM = 12, METEOR_FROM = 15, HOLE_FROM = 18, TRAMP_FROM = 3, GATE_CYCLE = 4, GATE_WARN = 1.4, GATE_ON = 2.2, METEOR_FALL = 1.3, METEOR_R = 72, CANNON_EVERY = 2.8, CANNON_RANGE = 620, SHELL_SPEED = 380, LASER_CYCLE = 3.6, LASER_WARN = 1.8, LASER_ON = 2.6;
const LIVES = 3, GIFT_COINS = 50, DAILY_GOAL = 8, DAILY_REWARD = 100, GOLDEN_EVERY = 5;
const POWERUPS = {
  magnet: { label: 'MAGNET', color: '#ff5f8a', dur: 8, glyph: 'U' },
  time:   { label: '+10 s',  color: '#3ee6ff', dur: 0, glyph: '+' },
  x2:     { label: 'X2',     color: '#ffd21f', dur: 10, glyph: '2' },
  long:   { label: 'LONG LINE', color: '#7dff5a', dur: 12, glyph: '—' },
  rocket: { label: 'ROCKET', color: '#ff8a1f', dur: 0, glyph: '^' },
};
const comboMult = c => c >= 10 ? 4 : c >= 6 ? 3 : c >= 3 ? 2 : 1;

const $ = id => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const sfx = audio.sfx;
const cfg = window.BBA_CONFIG || {};

// ================= save data (per browser) =================
const today = () => new Date().toISOString().slice(0, 10);
const DEF = { coins: 0, best: 0, longest: 0, games: 0, portals: 0, stars: 0, perfects: 0, goldens: 0, powerups: 0, bestCombo: 0,
  ball: 'blue', line: 'neon', ownBalls: ['blue'], ownLines: ['neon'], sound: true, music: true, vibrate: true, gift: '', tut: false, ringTip: false, tipCannon: false, tipLaser: false, tipGate: false, tipMeteor: false,
  missions: null, runs: [], playerName: '', pid: '', secret: '', daily: { date: '', best: 0, rewarded: false } };
let S;
try { S = Object.assign({}, DEF, JSON.parse(localStorage.getItem('bba_save') || '{}')); } catch (e) { S = Object.assign({}, DEF); }
function save() { try { localStorage.setItem('bba_save', JSON.stringify(S)); } catch (e) { /* storage blocked */ } }
audio.state.save = S;
function vibrate(ms) { if (S.vibrate && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* not allowed in this frame */ } } }

// ================= skins =================
const BALLS = [
  { id: 'blue', name: 'Blue Bolt', price: 0, trail: '#1cc5ff' },
  { id: 'basket', name: 'Hoopster', price: 150, trail: '#ff9a4a' },
  { id: 'tennis', name: 'Ace', price: 200, trail: '#e6ff5a' },
  { id: 'fire', name: 'Fireball', price: 350, trail: '#ff6a1f' },
  { id: 'ice', name: 'Frosty', price: 400, trail: '#9ff0ff' },
  { id: 'melon', name: 'Melon', price: 500, trail: '#ff5a7a' },
  { id: 'gold', name: 'Goldie', price: 750, trail: '#ffd21f' },
  { id: 'disco', name: 'Disco', price: 900, trail: '#ff7ad9' },
  { id: 'eye', name: 'Eyeball', price: 1200, trail: '#ffffff' },
  { id: 'soccer', name: 'Striker', price: 250, trail: '#e8e8ff' },
  { id: 'beach', name: 'Beach Ball', price: 300, trail: '#ffd21f' },
  { id: 'moon', name: 'Moonrock', price: 600, trail: '#c9c9ff' },
  { id: 'eight', name: 'Lucky 8', price: 650, trail: '#9a9ab8' },
  { id: 'lava', name: 'Magma', price: 1000, trail: '#ff7a1f' },
  { id: 'plasma', name: 'Plasma', price: 1500, trail: '#d36bff' },
  { id: 'pumpkin', name: 'Pumpkin', price: 450, trail: '#ff9a3d', img: 'pumpkin' },
  { id: 'planet', name: 'Planet', price: 550, trail: '#8fd0ff', img: 'planet' },
  { id: 'smiley', name: 'Smiley', price: 350, trail: '#ffe14a', img: 'smiley' },
  { id: 'cactus', name: 'Cactus', price: 700, trail: '#7dff5a', img: 'cactus' },
  { id: 'steel', name: 'Steel', price: 850, trail: '#cfe0ff', img: 'steel' },
].sort((a, b) => a.price - b.price);
const LINES = [
  { id: 'neon', name: 'Neon Shift', price: 0, c: '#d36bff' },
  { id: 'laser', name: 'Laser Cyan', price: 120, c: '#3ee6ff' },
  { id: 'lime', name: 'Lime Light', price: 200, c: '#7dff5a' },
  { id: 'flame', name: 'Flame', price: 300, c: '#ff6a2b' },
  { id: 'gold', name: 'Gold Rail', price: 450, c: '#ffd21f' },
  { id: 'rainbow', name: 'Rainbow', price: 800, c: 'rainbow' },
  { id: 'pink', name: 'Hot Pink', price: 150, c: '#ff4fa0' },
  { id: 'mint', name: 'Mint', price: 250, c: '#3df5a7' },
  { id: 'ice', name: 'Ice White', price: 350, c: '#e8fbff' },
  { id: 'solar', name: 'Solar Flare', price: 600, c: 'solar' },
  { id: 'plasma', name: 'Plasma', price: 1000, c: 'plasma' },
  { id: 'candy', name: 'Candy Cane', price: 400, c: '#ff5fb4', stripe: '#ffffff' },
  { id: 'galaxy', name: 'Galaxy', price: 500, c: '#9b5cff', core: '#efe4ff' },
  { id: 'toxic', name: 'Toxic', price: 300, c: '#00ffa3', core: '#f0ffd8' },
  { id: 'fire', name: 'Inferno', price: 550, c: '#ff6a00', core: '#ffe08a' },
].sort((a, b) => a.price - b.price);
// ---- line colours: always readable against the mountain edges of the current world ----
function hsl(c) { // '#rrggbb' or 'hsl(h,s%,l%)' -> [hue 0-360, sat 0-1, light 0-1]
  const m = /^hsl\((\d+),(\d+)%,(\d+)%\)$/.exec(c); if (m) return [+m[1], m[2] / 100, m[3] / 100];
  const r = parseInt(c.slice(1, 3), 16) / 255, g = parseInt(c.slice(3, 5), 16) / 255, b = parseInt(c.slice(5, 7), 16) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  const h = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
const contrastHue = c => Math.round(hsl(c)[0] + 180) % 360; // the hue opposite a mountain colour
function blendsIn(col, edge) { // would a line of this colour get lost on a mountain edge of that colour?
  const a = hsl(col), b = hsl(edge), dh = Math.abs(a[0] - b[0]), hd = Math.min(dh, 360 - dh);
  return b[1] < .25 || b[2] > .88 ? a[2] > .8 : a[1] > .25 && hd < 38;
}
const lineColor = (id, t) => {
  const L = LINES.find(l => l.id === id) || LINES[0];
  if (L.c === 'rainbow') return `hsl(${Math.round(t * 120) % 360},100%,65%)`;
  if (L.c === 'solar') return `hsl(${Math.round(36 + 16 * Math.sin(t * 4))},100%,60%)`;
  if (L.c === 'plasma') return `hsl(${Math.round(290 + 48 * Math.sin(t * 3))},100%,66%)`;
  if (L.id === 'neon') return THEMES[themeIdx].line || `hsl(${contrastHue(THEMES[themeIdx].hillL)},100%,62%)`; // the free line adapts to the world
  return L.c;
};
const PAL = { blue: ['#f2fcff', '#1cc5ff', '#0a3c9e'], basket: ['#ffc28a', '#f26b1d', '#8a3208'], tennis: ['#f8ffb0', '#cde62a', '#6f800a'], fire: ['#fff6a8', '#ff8a1f', '#b81a0a'],
  ice: ['#ffffff', '#9fe9ff', '#2a86c0'], melon: ['#bfffa8', '#2fb84a', '#0e5a20'], gold: ['#fffad0', '#f7c531', '#94600a'], disco: ['#ffffff', '#c9c9e0', '#55557a'], eye: ['#ffffff', '#f4f1f8', '#b9b2cc'],
  soccer: ['#ffffff', '#ecebf5', '#9c9ab4'], beach: ['#ffffff', '#f6f6ff', '#b9b9d0'], moon: ['#f4f4ff', '#b4b4cc', '#55557a'], eight: ['#77778c', '#1c1c28', '#000000'],
  lava: ['#7a2a10', '#3a0f08', '#140403'], plasma: ['#f4d0ff', '#a03cff', '#350a7a'] };
const ballImg = {}; // sprite skins shared with Forever Dunk, loaded once
for (const b of BALLS) if (b.img) { const im = new Image(); im.src = b.img + '.png'; ballImg[b.id] = im; }
function drawBall(c, x, y, r, rot, id, vx = 1, vy = 0) {
  const im = ballImg[id];
  if (im) { if (im.complete && im.naturalWidth) { c.save(); c.translate(x, y); c.rotate(rot); c.drawImage(im, -r * 1.06, -r * 1.06, r * 2.12, r * 2.12); c.restore(); } return; }
  const pal = PAL[id] || PAL.blue;
  const g = c.createRadialGradient(x - r * .4, y - r * .45, r * .1, x, y, r * 1.05);
  g.addColorStop(0, pal[0]); g.addColorStop(.5, pal[1]); g.addColorStop(1, pal[2]);
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.translate(x, y); c.rotate(rot);
  c.lineWidth = r * .11; c.lineCap = 'round';
  if (id === 'blue') { // electric plasma: bright core, lightning crackling over the shell
    const core = c.createRadialGradient(0, 0, 0, 0, 0, r * .6); core.addColorStop(0, 'rgba(174,235,255,.95)'); core.addColorStop(1, 'rgba(174,235,255,0)'); c.fillStyle = core; c.fillRect(-r, -r, r * 2, r * 2);
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = r * .06; c.lineJoin = 'round';
    for (let i = 0; i < 5; i++) { c.rotate(1.2566); const w = Math.sin(time * 11 + i * 2.3) * r * .16; c.beginPath(); c.moveTo(r * .2, 0); c.lineTo(r * .45, w); c.lineTo(r * .7, -w * .8); c.lineTo(r, w * .4); c.stroke(); } }
  if (id === 'basket') { c.strokeStyle = '#3a1606'; c.beginPath(); c.moveTo(-r, 0); c.lineTo(r, 0); c.moveTo(0, -r); c.lineTo(0, r); c.stroke();
    c.beginPath(); c.arc(-r * 1.15, 0, r * .85, -1.1, 1.1); c.stroke(); c.beginPath(); c.arc(r * 1.15, 0, r * .85, Math.PI - 1.1, Math.PI + 1.1); c.stroke(); }
  if (id === 'tennis') { c.strokeStyle = '#fff'; c.lineWidth = r * .14; c.beginPath(); c.arc(-r * 1.05, 0, r * .8, -1.2, 1.2); c.stroke(); c.beginPath(); c.arc(r * 1.05, 0, r * .8, Math.PI - 1.2, Math.PI + 1.2); c.stroke(); }
  if (id === 'fire') { c.fillStyle = 'rgba(255,240,150,.55)'; for (let i = 0; i < 5; i++) { c.rotate(1.256); c.beginPath(); c.ellipse(r * .45, 0, r * .28, r * .12, 0, 0, 7); c.fill(); } }
  if (id === 'ice') { c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = r * .07; for (let i = 0; i < 6; i++) { c.rotate(1.047); c.beginPath(); c.moveTo(0, 0); c.lineTo(r * .8, 0); c.moveTo(r * .45, 0); c.lineTo(r * .6, r * .15); c.moveTo(r * .45, 0); c.lineTo(r * .6, -r * .15); c.stroke(); } }
  if (id === 'melon') { c.strokeStyle = '#0b4718'; c.lineWidth = r * .16; for (let i = -2; i <= 2; i++) { c.beginPath(); c.ellipse(0, 0, Math.abs(i) * r * .38 + r * .08, r * 1.1, 0, 0, 7); c.stroke(); } }
  if (id === 'gold') { c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = r * .08; c.beginPath(); c.arc(0, 0, r * .7, 0, 7); c.stroke(); c.fillStyle = '#a8700b'; c.font = `${r * 1.1}px "Lilita One", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', 0, r * .05); }
  if (id === 'disco') { const s = r * .38; for (let gx = -r; gx < r; gx += s) for (let gy = -r; gy < r; gy += s) { const h = ((gx * 7 + gy * 13) | 0) % 360; c.fillStyle = `hsla(${h},90%,${60 + ((gx + gy) | 0) % 25}%,.55)`; c.fillRect(gx + 1, gy + 1, s - 2, s - 2); } }
  if (id === 'soccer') { c.fillStyle = '#1d1c2e'; const pent = (px, py, pr) => { c.beginPath(); for (let i = 0; i < 5; i++) c.lineTo(px + Math.cos(i * 1.2566 - 1.57) * pr, py + Math.sin(i * 1.2566 - 1.57) * pr); c.fill(); };
    pent(0, 0, r * .34); for (let i = 0; i < 5; i++) pent(Math.cos(i * 1.2566 - 1.57) * r * .92, Math.sin(i * 1.2566 - 1.57) * r * .92, r * .3); }
  if (id === 'beach') { ['#ff4f6a', '#ffd21f', '#3ee6ff'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r * 1.1, i * 2.094, i * 2.094 + 1.047); c.fill(); }); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, r * .2, 0, 7); c.fill(); }
  if (id === 'moon') { c.fillStyle = 'rgba(60,60,100,.35)'; for (const [mx, my, mr] of [[-.35, -.2, .24], [.3, .25, .3], [.35, -.45, .14], [-.3, .5, .17], [0, 0, .1]]) { c.beginPath(); c.arc(mx * r, my * r, mr * r, 0, 7); c.fill(); } }
  if (id === 'eight') { c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, r * .5, 0, 7); c.fill(); c.fillStyle = '#111'; c.font = `${r * .8}px "Lilita One", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('8', 0, r * .05); }
  if (id === 'lava') { c.strokeStyle = '#ffb347'; c.lineWidth = r * .13; c.lineJoin = 'round'; for (let i = 0; i < 5; i++) { c.rotate(1.2566); c.beginPath(); c.moveTo(r * .12, 0); c.lineTo(r * .42, r * .16); c.lineTo(r * .62, -r * .1); c.lineTo(r * 1.05, r * .1); c.stroke(); } c.fillStyle = '#ffd21f'; c.beginPath(); c.arc(0, 0, r * .16, 0, 7); c.fill(); }
  if (id === 'plasma') { c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = r * .07; c.lineJoin = 'round'; for (let i = 0; i < 6; i++) { c.rotate(1.047); const w = Math.sin(time * 9 + i * 2) * r * .14; c.beginPath(); c.moveTo(r * .15, 0); c.lineTo(r * .4, w); c.lineTo(r * .66, -w); c.lineTo(r, w * .5); c.stroke(); } c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, r * .2, 0, 7); c.fill(); }
  c.restore();
  if (id === 'eye') { const a = Math.atan2(vy, vx), ix = x + Math.cos(a) * r * .35, iy = y + Math.sin(a) * r * .35;
    c.strokeStyle = 'rgba(220,40,60,.45)'; c.lineWidth = r * .05; for (let i = 0; i < 5; i++) { const b = i * 1.25 + .4; c.beginPath(); c.moveTo(x + Math.cos(b) * r * .95, y + Math.sin(b) * r * .95); c.lineTo(x + Math.cos(b + .2) * r * .6, y + Math.sin(b + .2) * r * .6); c.stroke(); }
    c.fillStyle = '#2f8cff'; c.beginPath(); c.arc(ix, iy, r * .45, 0, 7); c.fill(); c.fillStyle = '#0b0b18'; c.beginPath(); c.arc(ix, iy, r * .22, 0, 7); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.ellipse(x - r * .38, y - r * .42, r * .28, r * .16, -.6, 0, 7); c.fill();
}

// ================= VISUAL MODULE: colour helpers =================
const rgb = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const rgba = (c, a) => { const v = rgb(c); return `rgba(${v[0]},${v[1]},${v[2]},${a})`; };
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }; // returns '#rrggbb', so results can be mixed again
const isDark = th => { const v = rgb(th.top); return v[0] * .3 + v[1] * .59 + v[2] * .11 < 115; }; // night worlds get stars and additive light

// ================= themes =================
// order: a dark world, then a bright one, for as long as the bright ones last
const THEMES = [
  { name: 'NEON NIGHT', top: '#0b0d26', bot: '#1d1446', glow: '#ff4bd8', hillL: '#7b3bb8', hillR: '#4a2386', hillD: '#2a1745', hi: '#b24be0', rim: '#38f3ff', far: ['#2a1c66', '#1e144e'], bokeh: '#cfe6ff', portal: ['#ff4bd8', '#38f3ff'], fx: 'stars', grid: '#8f6bff', line: '#2cf5d0', shape: 'peak', mh: 1, mg: 1.6 },
  { name: 'ICE PEAK', top: '#f4faff', bot: '#b7d4f2', glow: '#ff7ad0', hillL: '#ffffff', hillR: '#cfe6fb', hillD: '#8fb4de', hi: '#ffffff', rim: '#38c8ff', far: ['#d5e8fa', '#c0daf5'], bokeh: '#8fc8ff', portal: ['#ff7ad0', '#38c8ff'], fx: 'snow', grid: '#8fc4ff', line: '#7a3cff', shape: 'spire', mh: 1.15, mg: 1.2 },
  { name: 'DEEP SPACE', top: '#0c1a52', bot: '#03040f', glow: '#3ee6ff', hillL: '#2f6bff', hillR: '#14308f', hillD: '#081446', rim: '#8fe3ff', far: ['#14286e', '#0b1a4a'], bokeh: '#6fb7ff', portal: ['#3ee6ff', '#a96bff'], fx: 'stars', grid: '#4f8cff', shape: 'crystal', mh: 1.05, mg: 1.3 },
  { name: 'SUNSET BAY', top: '#ff7a59', bot: '#4a1661', glow: '#ffb35a', hillL: '#ff5f8a', hillR: '#a12a6c', hillD: '#4a1046', rim: '#ffd3a8', far: ['#c4466e', '#82295f'], bokeh: '#ffd08a', portal: ['#ffe14a', '#ff4fa0'], fx: 'embers', grid: '#ff8a7a', shape: 'dune', mh: 0.8, mg: 1 },
  { name: 'LAVA CORE', top: '#4a0a08', bot: '#140308', glow: '#ff6a1f', hillL: '#ff5a2b', hillR: '#8a1d0e', hillD: '#3a0a06', rim: '#ffb347', far: ['#6b1a0e', '#40100a'], bokeh: '#ff9a4a', portal: ['#ffd21f', '#ff3d00'], fx: 'embers', grid: '#ff7a3a', shape: 'volcano', mh: 1.1, mg: 1.8 },
  { name: 'CANDY LAND', top: '#ff9ad5', bot: '#5a1e6e', glow: '#ff5fb4', hillL: '#ff7ac8', hillR: '#c23d9a', hillD: '#6a1d63', rim: '#fff0fa', far: ['#d65ab0', '#9a3a8a'], bokeh: '#ffd1ec', portal: ['#ffe14a', '#ff5fb4'], fx: 'bokeh', grid: '#ff8ad0', shape: 'dune', mh: 0.9, mg: 1.2 },
  { name: 'AURORA', top: '#06474a', bot: '#0a0f2e', glow: '#3df5a7', hillL: '#1fd18e', hillR: '#0b7a6a', hillD: '#06334a', rim: '#b2ffe0', far: ['#0b5d5c', '#073c4a'], bokeh: '#7dffd0', portal: ['#3df5a7', '#3ee6ff'], fx: 'aurora', grid: '#3df5a7', shape: 'twin', mh: 1, mg: 1.5 },
  { name: 'DESERT DUSK', top: '#ffb16b', bot: '#5a2140', glow: '#ffd27a', hillL: '#ff8a5a', hillR: '#b8503a', hillD: '#5c2630', rim: '#ffe3b0', far: ['#c86a4a', '#8a4040'], bokeh: '#ffd9a0', portal: ['#ffd27a', '#ff7a4a'], fx: 'sand', grid: '#ffb070', shape: 'mesa', mh: 0.75, mg: 0.8 },
  { name: 'TOXIC LAB', top: '#0b3b2a', bot: '#040d16', glow: '#7dff5a', hillL: '#2fd36a', hillR: '#0f7a3e', hillD: '#063a22', rim: '#c8ffb0', far: ['#0d5a3a', '#083d2c'], bokeh: '#7dff5a', portal: ['#7dff5a', '#3ee6ff'], fx: 'bubbles', grid: '#7dff5a', shape: 'crystal', mh: 0.95, mg: 1.6 },
  { name: 'SAKURA', top: '#ffd6e8', bot: '#4a1f5e', glow: '#ff7ab8', hillL: '#f08ac0', hillR: '#a95494', hillD: '#5c2a66', rim: '#ffffff', far: ['#c87aa8', '#8d4f84'], bokeh: '#ffb3d6', portal: ['#ff7ab8', '#ffffff'], fx: 'petals', grid: '#ff9ad0', shape: 'twin', mh: 0.9, mg: 1 },
  { name: 'CYBER CITY', top: '#120a3a', bot: '#05030f', glow: '#ff2bd6', hillL: '#3b2aa8', hillR: '#1d1466', hillD: '#0c0836', rim: '#ff2bd6', far: ['#2a1a7a', '#1a1050'], bokeh: '#3ee6ff', portal: ['#ff2bd6', '#3ee6ff'], fx: 'rain', grid: '#ff2bd6', shape: 'mesa', mh: 1.05, mg: 2 },
  { name: 'CORAL REEF', top: '#4fd0cf', bot: '#0b4f6e', glow: '#ff8a6a', hillL: '#ff7a6a', hillR: '#b8405a', hillD: '#4a1a3a', rim: '#ffd0c0', far: ['#229ea6', '#167c8e'], bokeh: '#bff4ff', portal: ['#ff8a6a', '#3ee6ff'], fx: 'bubbles', grid: '#ff9a8a', shape: 'dune', mh: 0.85, mg: 1.3 },
  { name: 'OCEAN DEEP', top: '#0a4f7a', bot: '#021124', glow: '#3ee6ff', hillL: '#1f8fc9', hillR: '#0f5a8a', hillD: '#072e4c', rim: '#aef0ff', far: ['#0e5f8e', '#0a4468'], bokeh: '#9fe9ff', portal: ['#3ee6ff', '#3df5a7'], fx: 'bubbles', grid: '#3ee6ff', shape: 'dune', mh: 0.85, mg: 1.3 },
  { name: 'GOLD RUSH', top: '#ffd76a', bot: '#8a4f12', glow: '#ffd21f', hillL: '#d98a1a', hillR: '#9a5a10', hillD: '#4a2a08', rim: '#fff0a8', far: ['#dfa032', '#b0741c'], bokeh: '#ffe27a', portal: ['#7fe7ff', '#ffffff'], fx: 'sand', grid: '#ffd21f', shape: 'mesa', mh: 0.9, mg: 1.5 },
  { name: 'VAPOR DRIVE', top: '#3a1a7a', bot: '#12062e', glow: '#01cdfe', hillL: '#ff71ce', hillR: '#b9379a', hillD: '#3d1260', rim: '#01cdfe', far: ['#5a2aa0', '#3a1a78'], bokeh: '#fffb96', portal: ['#01cdfe', '#ff71ce'], fx: 'stars', grid: '#ff71ce', shape: 'peak', mh: 1, mg: 2 },
  { name: 'STORM FRONT', top: '#a9bcd6', bot: '#3c4d6c', glow: '#9fc8ff', hillL: '#4a6a9a', hillR: '#2a4068', hillD: '#101c34', rim: '#cfe4ff', far: ['#8397b6', '#627896'], bokeh: '#bcd8ff', portal: ['#9fc8ff', '#a96bff'], fx: 'rain', grid: '#7fa8e8', shape: 'twin', mh: 1.05, mg: 1.2 },
  { name: 'BLOOD MOON', top: '#3a0612', bot: '#0a0208', glow: '#ff3355', hillL: '#c2183a', hillR: '#6a0c22', hillD: '#2a0510', rim: '#ff8a9a', far: ['#4a0a1c', '#2e0612'], bokeh: '#ff6a7a', portal: ['#ffb347', '#ff3355'], fx: 'embers', grid: '#ff3355', shape: 'spire', mh: 1.1, mg: 1.6 },
  { name: 'EMERALD CAVE', top: '#04382c', bot: '#020d10', glow: '#2bffb0', hillL: '#19c98a', hillR: '#0a6a52', hillD: '#042a26', rim: '#9affdc', far: ['#07483c', '#052e2a'], bokeh: '#5affc8', portal: ['#2bffb0', '#3ee6ff'], fx: 'bokeh', grid: '#2bffb0', shape: 'crystal', mh: 1, mg: 2 },
  { name: 'GALAXY CORE', top: '#2a0a5a', bot: '#05020f', glow: '#ff8af0', hillL: '#a24bff', hillR: '#5a1ec8', hillD: '#1e0a5a', rim: '#ffc2f8', far: ['#3a1488', '#220a5a'], bokeh: '#ffffff', portal: ['#ff8af0', '#8a6bff'], fx: 'stars', grid: '#c06bff', shape: 'volcano', mh: 1, mg: 2 },
  { name: 'FROZEN NEON', top: '#0a2a5a', bot: '#050a1e', glow: '#7fe7ff', hillL: '#5ad0ff', hillR: '#2a78c8', hillD: '#0e2a66', rim: '#e0f8ff', far: ['#12408a', '#0c2c66'], bokeh: '#ffffff', portal: ['#7fe7ff', '#ff6ad5'], fx: 'snow', grid: '#7fe7ff', shape: 'spire', mh: 1.1, mg: 1.8 },
];

// ================= world state =================
let W = 0, H = 0, dpr = 1, scale = 1, viewW = 0, viewH = 0, camX = 0, camY = 0, shake = 0, time = 0, flash = 0;
let mode = 'menu', paused = false;
let stages = [], cur = 0, ball = null, lines = [], drag = null, particles = [], floaters = [], trail = [], fx = [];
let lives = LIVES, portals = 0, starsRun = 0, coinsRun = 0, perfectsRun = 0, maxX = 0, score = 0, timeLeft = 0, deadT = 0, themeIdx = 0, tickT = 0;
let lineHitT = [], drawHigher = false, rewardReady = false, lastRun = null;
let sky = null, oldSky = null, skyFade = 0, planets = [], darkNow = true;
const themeOf = st => THEMES[Math.floor(st.k / 3) % THEMES.length]; // every stage is drawn in its own world's colours, so the next world is visible before you reach it // pre-rendered background of the current world
let meteors = [], meteorT = 0;
let rings = [], shells = [], hitstop = 0, bounceN = 0, starChain = 0, starT = 0;
let adActive = false, combo = 0, bestComboRun = 0, power = { magnet: 0, x2: 0, long: 0 }, continued = false, daily = false, runDaily = 0;
let rng = Math.random;
const rand = (a, b) => a + (b - a) * rng();
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ================= stages =================
function genStage(k, start, wall) {
  const L = 1000 + Math.min(k, 10) * 100;
  const ringX = start + L, ringY = rand(RING_Y_MIN, 205);
  const hMax = Math.min(300, 150 + Math.min(k, 10) * 15);
  const th = THEMES[Math.floor(k / 3) % THEMES.length], wide = th.shape === 'spire' ? .7 : th.shape === 'dune' || th.shape === 'mesa' ? 1.25 : 1;
  const mountains = []; let x = start + 230;
  while (x < ringX - 170) {
    const w = rand(170, 300) * wide, h = Math.min(330, rand(80, hMax) * th.mh), x1 = Math.min(x + w, ringX - 60);
    mountains.push(mountain(th.shape, x, x1, h));
    x += w * rand(.6, .95);
  }
  const st = { k, start, wall, ringX, ringY, mountains, bumpers: [], bars: [], stars: [], pickups: [], crystals: [], ceilBars: [], cannons: [], lasers: [], gates: [], tramps: [], holes: [], meteors: false, passed: false,
    golden: k > 0 && (k + 1) % GOLDEN_EVERY === 0, time: Math.max(24, 36 - Math.min(k, 12)) };
  for (let i = 0; i < Math.min(k, 3); i++) {
    const bx = rand(start + 320, ringX - 200);
    st.bumpers.push({ x: bx, y: Math.min(rand(250, 390), surfaceY(st, bx) - 70), r: 22, hit: 0 });
  }
  for (let i = 0; i < Math.min(Math.max(0, k - 2), 2); i++) {
    st.bars.push({ x: rand(start + 380, ringX - 220), y: rand(170, 300), len: 120, a: rand(-.5, .5), spin: rng() < .5 ? rand(.5, 1.1) * (rng() < .5 ? -1 : 1) : 0 });
  }
  if (k >= 2) for (let i = 0; i < Math.min(1 + Math.floor(k / 4), 3); i++) {
    const cx = rand(start + 300, ringX - 260), w = rand(40, 68), h = rand(60, 115);
    st.crystals.push({ x: cx, w, y0: -10, y1: -10 + h });
  }
  if (k >= 5 && rng() < .6) st.ceilBars.push({ x: rand(start + 420, ringX - 320), y: rand(50, 120), len: 150, amp: rand(80, 160), spd: rand(.5, 1), ph: rand(0, 6.28) });
  // line breakers, introduced world by world: cannons from world 3, lasers from world 5 (the ball itself is never harmed)
  if (k >= CANNON_FROM) for (let i = 0; i < (k >= 15 ? 2 : 1); i++) { const cx = rand(start + 360, ringX - 260); st.cannons.push({ x: cx, y: Math.min(300, surfaceY(st, cx) - 150), a: 2.2, cd: CANNON_EVERY, flash: 0, tgt: null }); }
  if (k >= TRAMP_FROM && rng() < .55) { const tx = rand(start + 260, ringX - 380); st.tramps.push({ x: tx, y: Math.min(surfaceY(st, tx) - 40, rand(330, 420)), half: 46, a: -rand(.2, .45), boing: 0 }); }
  if (k >= GATE_FROM) { const gx = rand(start + 400, ringX - 340); st.gates.push({ x: gx, y: rand(170, 300), half: rand(60, 85), ph: rand(0, GATE_CYCLE) }); }
  if (k >= HOLE_FROM && rng() < .45) st.holes.push({ x: rand(start + 420, ringX - 360), y: rand(170, 290), R: 150 });
  st.meteors = k >= METEOR_FROM && rng() < .6;
  if (k >= LASER_FROM) for (let i = 0; i < (k >= 24 ? 2 : 1); i++) st.lasers.push({ x: rand(start + 420, ringX - 300), ph: rand(0, LASER_CYCLE), on: false });
  for (let i = 0; i < 6; i++) {
    const sx = start + 200 + (L - 320) * (i + rng() * .6) / 6;
    st.stars.push({ x: sx, y: Math.min(rand(120, 330), surfaceY(st, sx) - 60), got: false });
  }
  if (k >= 1 && rng() < .75) {
    const keys = Object.keys(POWERUPS), px = rand(start + 300, ringX - 250);
    st.pickups.push({ kind: keys[(rng() * keys.length) | 0], x: px, y: Math.min(rand(140, 320), surfaceY(st, px) - 70), got: false });
  }
  if (k >= 4 && rng() < .3) { const hx = rand(start + 300, ringX - 250); st.pickups.push({ kind: 'heart', x: hx, y: Math.min(rand(140, 320), surfaceY(st, hx) - 70), got: false }); }
  return st;
}
const nextStage = p => genStage(p.k + 1, p.ringX + 90, p.ringX - R - 8);
// A mountain is a polyline from (x0, ground) over its top back to (x1, ground); x always grows along it.
function mountain(shape, x0, x1, h) {
  const w = x1 - x0, y = GROUND - h, c = x0 + w * rand(.38, .62), at = (fx, fy) => [x0 + w * fx, y + h * fy];
  const pts = shape === 'mesa' ? [at(.26, 0), at(.74, 0)]
    : shape === 'dune' ? [at(.16, .5), at(.33, .14), at(.5, 0), at(.67, .14), at(.84, .5)]
    : shape === 'twin' ? [at(.3, 0), at(.5, .42), at(.72, .2)]
    : shape === 'crystal' ? [at(.18, .5), [c, y], [c + w * .16, y + h * .32]]
    : shape === 'volcano' ? [[c - w * .1, y], [c, y + h * .16], [c + w * .1, y]]
    : [[c, y]];
  const all = [[x0, GROUND], ...pts, [x1, GROUND]], pi = all.findIndex(q => q[1] === y);
  return { x0, x1, pts: all, pi, px: all[pi][0], py: y, sharp: pts.length === 1 };
}
function mountainY(m, x) { const p = m.pts; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const a = p[i - 1], b = p[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return GROUND; }
function surfaceY(st, x) {
  let y = GROUND;
  for (const m of st.mountains) if (x > m.x0 && x < m.x1) y = Math.min(y, mountainY(m, x));
  return y;
}
function ceilSeg(b) { const x = b.x + Math.sin(time * b.spd + b.ph) * b.amp; return [x - b.len / 2, b.y, x + b.len / 2, b.y]; }
function barSeg(b) { const a = b.a + time * b.spin, dx = Math.cos(a) * b.len / 2, dy = Math.sin(a) * b.len / 2; return [b.x - dx, b.y - dy, b.x + dx, b.y + dy]; }

// ================= flow =================
let lastTrack = 0;
function randomTrack() { let i; do i = Math.random() * audio.music.tracks | 0; while (i === lastTrack); return lastTrack = i; }
function startGame(isDaily) {
  daily = !!isDaily;
  rng = daily ? mulberry(+today().replace(/-/g, '')) : mulberry((Math.random() * 1e9) | 0);
  stages = [genStage(0, 0, 0)]; stages.push(nextStage(stages[0])); cur = 0;
  themeIdx = 0; audio.music.track(randomTrack()); lives = LIVES; portals = 0; starsRun = 0; coinsRun = 0; perfectsRun = 0; maxX = 0; score = 0; combo = 0; bestComboRun = 0; continued = false;
  power = { magnet: 0, x2: 0, long: 0 };
  particles = []; floaters = []; rings = []; fx = []; fxInit();
  S.games++; mission('games', 1); save();
  spawn(); camX = ball.x - viewW * camLead(.25);
  setMode('ready');
  banner(daily ? 'DAILY CHALLENGE' : THEMES[0].name, daily ? `PASS ${DAILY_GOAL} PORTALS` : 'WORLD 1', THEMES[0].glow);
  hud(); hudPowers();
}
function setMode(m) {
  mode = m;
  show('menu', m === 'menu'); show('over', m === 'over'); show('hud', m === 'ready' || m === 'play' || m === 'dead');
  if (m === 'play' || m === 'ready') Platform.gameplayStart(); else Platform.gameplayStop();
  if (m === 'menu') Platform.showBanner('adMenu', 320, 50); else Platform.hideBanner('adMenu');
  if (m === 'over') Platform.showBanner('adOver', 300, 250); else Platform.hideBanner('adOver');
}
function spawn() {
  const st = stages[cur];
  ball = { x: st.start + 80, y: 400, vx: 0, vy: 0, rot: 0 };
  trail = []; lines = []; shells = []; meteors = []; meteorT = 1.5; lineHitT = []; bounceN = 0; drag = null; timeLeft = st.time; mode = 'ready';
  setHint(drawHigher ? HINT_HIGHER : S.tut ? '' : 'TAP TO LAUNCH');
}
function launch() {
  ball.vx = LAUNCH.x; ball.vy = LAUNCH.y; mode = 'play'; sfx.launch();
  burst(ball.x, ball.y, '#ffffff', 14, 220); ring(ball.x, ball.y, '#ffffff', R, 260, 5);
  setHint(drawHigher ? HINT_HIGHER : S.tut ? '' : 'DRAG TO DRAW A RAMP<small>Draw a straight line under the ball — it bounces off it</small>');
}
function loseLife(reason) {
  if (mode !== 'play') return;
  mode = 'dead'; deadT = 1.2; shake = 10; sfx.fail(); vibrate(80);
  lives--; combo = 0; hud(); banner(reason, '', THEMES[themeIdx].glow);
  if (S.portals === 0) drawHigher = true; // never passed a portal: the lesson is that lines can go high
  burst(ball.x, ball.y, '#ffffff', 30, 300);
}
function afterLife() {
  if (lives > 0) spawn(); else gameOver();
}
// ---- continue (rewarded ad, offered on the game-over card) ----
$('btnContinue').onclick = () => {
  if (!rewardReady) { sfx.no(); toast('<small>NO AD AVAILABLE</small>Try again in a moment'); prepareReward(false); return; }
  rewardReady = false;
  Platform.rewarded().then(ok => {
    if (!ok) { sfx.no(); toast('<small>NO AD AVAILABLE</small>Try again in a moment'); prepareReward(false); return; }
    continued = true; lives = 1; S.runs = S.runs.filter(r => r !== lastRun); // the run goes on, so this result is not final
    hud(); spawn(); setMode('ready'); banner('BACK IN!', '+1 LIFE', '#3df5a7'); sfx.heart();
  });
};
function prepareReward(offerDouble) {
  rewardReady = false;
  Platform.prepareRewarded().then(ok => {
    rewardReady = ok;
    if (ok && offerDouble && mode === 'over' && coinsRun > 0) $('btnDouble').hidden = false;
  });
}

function gameOver() {
  setMode('over');
  const isBest = !daily && score > S.best; if (isBest) S.best = score;
  if (!daily) S.longest = Math.max(S.longest, Math.floor(maxX / 10));
  S.bestCombo = Math.max(S.bestCombo, bestComboRun);
  if (daily) { const d = S.daily.date === today() ? S.daily : { date: today(), best: 0, rewarded: false }; d.best = Math.max(d.best, runDaily); if (d.best >= DAILY_GOAL && !d.rewarded) { d.rewarded = true; S.coins += DAILY_REWARD; toast(`<small>DAILY CHALLENGE DONE</small>Come back tomorrow for a new one<b><i class="coin"></i>+${DAILY_REWARD}</b>`); sfx.mission(); } S.daily = d; }
  lastRun = addRun(score); save();
  $('oTitle').textContent = isBest ? 'AMAZING!' : daily ? 'CHALLENGE OVER' : "TIME'S UP!";
  $('oNew').hidden = !isBest; $('oScore').textContent = score;
  $('oPortals').textContent = portals; $('oDist').textContent = Math.floor(maxX / 10) + ' m'; $('oCoins').textContent = '+' + coinsRun;
  $('btnDouble').hidden = true;
  $('btnContinue').hidden = !(lives <= 0 && !continued && Platform.supportsRewarded);
  if (!$('btnContinue').hidden || coinsRun > 0) prepareReward(true);
  showOverMissions(); showOverRank(); refreshMenu();
}
$('btnDouble').onclick = () => {
  $('btnDouble').hidden = true;
  Platform.rewarded().then(ok => { if (ok) { S.coins += coinsRun; coinsRun *= 2; $('oCoins').textContent = '+' + coinsRun; save(); refreshMenu(); sfx.buy(); toast(`<small>DOUBLED</small><b><i class="coin"></i>+${coinsRun}</b>`); prepareReward(false); } });
};
function passPortal(st) {
  st.passed = true; portals++; S.portals++; combo++; bestComboRun = Math.max(bestComboRun, combo);
  if (daily) runDaily = portals;
  const perfect = Math.abs(ball.y - st.ringY) < 16, mult = comboMult(combo), x2 = power.x2 > 0 ? 2 : 1;
  const coinsGain = (st.golden ? 20 : perfect ? 10 : 5) * x2;
  const pts = (st.golden ? 300 : 100) * mult * x2 + (perfect ? 50 * x2 : 0);
  addCoins(coinsGain); score += pts;
  if (perfect) { perfectsRun++; S.perfects++; mission('perfects', 1); }
  if (st.golden) { S.goldens++; mission('golden', 1); }
  mission('portals', portals, true); mission('combo', combo, true);
  if (st.golden) sfx.golden(); else sfx.portal(perfect, combo);
  if (combo === 3 || combo === 6 || combo === 10) sfx.combo(3);
  vibrate(perfect ? [30, 40, 30] : 30);
  const th = THEMES[themeIdx];
  burst(st.ringX, st.ringY, st.golden ? '#ffd21f' : th.portal[0], 40, 360); burst(st.ringX, st.ringY, th.portal[1], 30, 260); burst(st.ringX, st.ringY, '#ffffff', 16, 180);
  const c0 = st.golden ? '#ffd21f' : th.portal[0];
  ring(st.ringX, st.ringY, c0, RING_RY * .6, 520, 10); ring(st.ringX, st.ringY, th.portal[1], RING_RY * .3, 380, 6); ring(st.ringX, st.ringY, '#ffffff', 8, 260, 4);
  for (let i = 0; i < 18; i++) { const a = (Math.random() - .5) * 1.2, v = 300 + Math.random() * 420; particles.push({ x: st.ringX, y: st.ringY + (Math.random() - .5) * RING_RY, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .8 + Math.random() * .4, col: i % 2 ? c0 : '#ffffff', r: 2 + Math.random() * 3, g: 120 }); } // forward spray out of the ring
  ball.vx = Math.max(ball.vx, 340); ball.vy = Math.min(ball.vy * .3, -430); ball.sq = 1; // the portal kicks the ball on into a fresh bounce, so the flight never stalls
  shake = Math.min(14, 6 + combo); flash = st.golden ? .8 : .45; hitstop = perfect || st.golden ? .09 : .05; bumpScore();
  cur++;
  if (!stages[cur + 1]) stages.push(nextStage(stages[cur]));
  stages = stages.filter((s, i) => i >= cur - 1);
  cur = stages.findIndex(s => !s.passed);
  lineHitT = []; bounceN = 0; timeLeft = stages[cur].time; // drawn lines stay: only a newer line (over the limit) replaces the oldest
  const k = stages[cur].k;
  if (stages[cur].lasers.length && !S.tipLaser) { S.tipLaser = true; toast('<small>NEW: LASERS</small>A red beam burns any line it crosses. The ball is always safe'); }
  else if (stages[cur].gates.length && !S.tipGate) { S.tipGate = true; toast('<small>NEW: ELECTRIC GATES</small>When live they zap lines and bounce the ball away'); }
  else if (stages[cur].cannons.length && !S.tipCannon) { S.tipCannon = true; toast('<small>NEW: DRONES</small>They shoot your lines down. The ball is always safe'); }
  if (k % 3 === 0) { audio.music.track(randomTrack()); sfx.zone(); } // no text on a portal pass: the burst, sound and score say it
  save();
}
function addCoins(n) { coinsRun += n; S.coins += n; hud(); }
function pickup(p) {
  p.got = true; S.powerups++; mission('powerups', 1);
  if (p.kind === 'heart') { if (lives < LIVES) lives++; sfx.heart(); floater(p.x, p.y - 30, '+1 LIFE', '#ff6ad5'); burst(p.x, p.y, '#ff6ad5', 16, 200); hud(); return; }
  const pw = POWERUPS[p.kind]; sfx.powerup(); burst(p.x, p.y, pw.color, 18, 220); floater(p.x, p.y - 30, pw.label, pw.color);
  if (p.kind === 'time') timeLeft += 10;
  else if (p.kind === 'rocket') { ball.vx = Math.max(ball.vx, 650); ball.vy = Math.min(ball.vy, -420); sfx.rocket(); shake = 5; }
  else power[p.kind] = pw.dur;
  hudPowers();
}

// ================= missions =================
const MTPL = [
  { t: 'portals', run: true, txt: n => `Pass ${n} portals in one run`, steps: [3, 5, 8, 12, 16, 20] },
  { t: 'stars', txt: n => `Collect ${n} stars`, steps: [15, 40, 80, 150, 250] },
  { t: 'dist', run: true, txt: n => `Fly ${n} m in one run`, steps: [150, 300, 500, 800, 1200] },
  { t: 'perfects', txt: n => `Hit ${n} perfect portals`, steps: [2, 5, 10, 20, 35] },
  { t: 'lines', txt: n => `Draw ${n} lines`, steps: [25, 60, 120, 250] },
  { t: 'games', txt: n => `Play ${n} games`, steps: [3, 8, 15, 30] },
  { t: 'combo', run: true, txt: n => `Reach a ${n} portal combo`, steps: [3, 6, 10] },
  { t: 'powerups', txt: n => `Pick up ${n} power-ups`, steps: [3, 8, 15, 30] },
  { t: 'golden', txt: n => `Pass ${n} golden portals`, steps: [1, 3, 6] },
];
function makeMission(tpl, lvl) { const n = tpl.steps[Math.min(lvl, tpl.steps.length - 1)]; return { t: tpl.t, n, p: 0, lvl, reward: 40 + lvl * 30 + (tpl.run ? 20 : 0) }; }
if (!S.missions) { S.missions = [makeMission(MTPL[0], 0), makeMission(MTPL[1], 0), makeMission(MTPL[2], 0)]; save(); }
function mission(t, v, isRun) {
  for (const m of S.missions) { if (m.t !== t || m.p >= m.n) continue; m.p = isRun ? Math.max(m.p, v) : m.p + v; if (m.p >= m.n) { m.p = m.n; banner('MISSION DONE!', 'CLAIM IN MENU', '#ffd21f'); sfx.mission(); } }
}
function claim(i) {
  const m = S.missions[i]; if (m.p < m.n) return;
  S.coins += m.reward; sfx.buy();
  const used = S.missions.map(x => x.t);
  const free = MTPL.filter(x => !used.includes(x.t) || x.t === m.t);
  const tpl = free[(Math.random() * free.length) | 0];
  S.missions[i] = makeMission(tpl, m.t === tpl.t ? m.lvl + 1 : Math.max(0, m.lvl));
  save(); refreshMenu(); openMissions();
}

// ================= physics =================
function closest(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); return [ax + dx * t, ay + dy * t]; }
function bounce(qx, qy, rad, e, minB, fr = 1) {
  let nx = ball.x - qx, ny = ball.y - qy, d = Math.hypot(nx, ny); if (d < 1e-6) { nx = 0; ny = -1; d = 1; } nx /= d; ny /= d;
  ball.x = qx + nx * rad; ball.y = qy + ny * rad;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) { const tx = ball.vx - vn * nx, ty = ball.vy - vn * ny; ball.vx = tx * fr - vn * e * nx; ball.vy = ty * fr - vn * e * ny; }
  const vn2 = ball.vx * nx + ball.vy * ny;
  if (minB && vn2 < minB) { ball.vx += (minB - vn2) * nx; ball.vy += (minB - vn2) * ny; }
  return -vn;
}
function step(dt) {
  const st = stages[cur];
  ball.vy += GRAV * dt;
  if (power.magnet > 0) { const dx = st.ringX - ball.x, dy = st.ringY - ball.y, d = Math.hypot(dx, dy) || 1; ball.vx += dx / d * 520 * dt; ball.vy += dy / d * 520 * dt; }
  { const dx = st.ringX - ball.x, dy = st.ringY - ball.y, d = Math.hypot(dx, dy); if (dx > 0 && d < PULL_R) { const f = PULL * (1 - d / PULL_R) * dt / d; ball.vx += dx * f; ball.vy += dy * f; } }
  const sp = Math.hypot(ball.vx, ball.vy); if (sp > MAX_SPEED) { ball.vx *= MAX_SPEED / sp; ball.vy *= MAX_SPEED / sp; }
  const px = ball.x;
  ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.rot += ball.vx * dt / R;

  // player lines (nearest only, so a joint never double-bounces)
  let hit = null, hd = R + LINE_W / 2;
  for (const l of lines) {
    const [qx, qy] = closest(ball.x, ball.y, l.ax, l.ay, l.bx, l.by), d = Math.hypot(ball.x - qx, ball.y - qy);
    if (d < hd) { hd = d; hit = [qx, qy, l]; }
  }
  if (hit) { const v = bounce(hit[0], hit[1], R + LINE_W / 2, LINE_E, LINE_MIN_BOUNCE); if (ball.vx < LINE_FORWARD) ball.vx = LINE_FORWARD; // lines always carry the ball onward
    if (v > 40) { const col = lineColor(S.line, time); sfx.bounce(v, bounceN++); hit[2].pulse = 1; ball.sq = 1; vibrate(10);
      sparks(hit[0], hit[1], col, Math.min(22, 8 + (v / 60 | 0))); sparks(hit[0], hit[1], '#ffffff', 4); ring(hit[0], hit[1], col, 6, 150 + v * .25, 4); shake = Math.max(shake, Math.min(5, v / 160));
      lineHitT.push(time); lineHitT = lineHitT.filter(t => t > time - 1);
      if (lineHitT.length > LINE_HITS_MAX) { const old = lines.shift(); lineHitT = []; sparks((old.ax + old.bx) / 2, (old.ay + old.by) / 2, '#ffffff', 14); } } }

  // terrain: soft, nothing here hurts the ball
  if (ball.y + R > GROUND) { const v = bounce(ball.x, GROUND, R, TERRAIN_E, 0, .985); if (v > 90) sfx.thud(v); }
  for (const m of st.mountains.concat(stages[cur - 1] ? stages[cur - 1].mountains : [])) {
    if (ball.x + R < m.x0 || ball.x - R > m.x1) continue;
    const p = m.pts;
    if (ball.x > m.x0 && ball.x < m.x1 && ball.y > mountainY(m, ball.x) && ball.y < GROUND) { // tunnelled inside: lift onto the nearest face
      let best = null, bd = 1e9, bi = 1;
      for (let i = 1; i < p.length; i++) { const q = closest(ball.x, ball.y, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]), d = Math.hypot(ball.x - q[0], ball.y - q[1]); if (d < bd) { bd = d; best = q; bi = i; } }
      const nx = p[bi][1] - p[bi - 1][1], ny = p[bi - 1][0] - p[bi][0], nl = Math.hypot(nx, ny);
      ball.x = best[0] + nx / nl * (R + 1); ball.y = best[1] + ny / nl * (R + 1);
      const vn = ball.vx * nx / nl + ball.vy * ny / nl; if (vn < 0) { ball.vx -= (1 + TERRAIN_E) * vn * nx / nl; ball.vy -= (1 + TERRAIN_E) * vn * ny / nl; }
      continue;
    }
    for (let i = 1; i < p.length; i++) {
      const [qx, qy] = closest(ball.x, ball.y, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]);
      if (Math.hypot(ball.x - qx, ball.y - qy) < R) { const v = bounce(qx, qy, R, TERRAIN_E, 0, .985); if (v > 90) sfx.thud(v); }
    }
  }
  for (const b of st.bumpers) {
    if (Math.hypot(ball.x - b.x, ball.y - b.y) < R + b.r) { bounce(b.x, b.y, R + b.r, .9, 560); b.hit = 1; ball.sq = 1; sfx.bumper(); burst(b.x, b.y, '#ff6ad5', 16, 240); ring(b.x, b.y, '#ff6ad5', b.r, 240, 5); shake = Math.max(shake, 4); vibrate(15); }
  }
  for (const b of st.bars) {
    const [ax, ay, bx, by] = barSeg(b), [qx, qy] = closest(ball.x, ball.y, ax, ay, bx, by);
    if (Math.hypot(ball.x - qx, ball.y - qy) < R + 6) { const v = bounce(qx, qy, R + 6, .85, 220); if (v > 40) sfx.rim(); }
  }
  for (const t of st.tramps) { // trampoline: fires the ball up and forward
    const dx = Math.cos(t.a) * t.half, dy = Math.sin(t.a) * t.half, [qx, qy] = closest(ball.x, ball.y, t.x - dx, t.y - dy, t.x + dx, t.y + dy);
    if (Math.hypot(ball.x - qx, ball.y - qy) < R + 5 && ball.y < qy) { const nx = Math.sin(t.a), ny = -Math.cos(t.a); ball.x = qx + nx * (R + 6); ball.y = qy + ny * (R + 6); ball.vx = Math.max(ball.vx, 0) * .4 + nx * 720 + 220; ball.vy = ny * 720; t.boing = 1; ball.sq = 1; sfx.boing(); ring(qx, qy, '#ffd94a', 8, 220, 5); sparks(qx, qy, '#ffd94a', 12); shake = Math.max(shake, 4); vibrate(15); }
  }
  for (const g of st.gates) if (gateState(g) === 2) { // live electric gate: the ball bounces off, it is never hurt
    const [qx, qy] = closest(ball.x, ball.y, g.x - g.half, g.y, g.x + g.half, g.y);
    if (Math.hypot(ball.x - qx, ball.y - qy) < R + 6) { const v = bounce(qx, qy, R + 6, .85, 260); if (v > 40) { sfx.zap(); sparks(qx, qy, '#5cf2ff', 10); } }
  }
  for (const h of st.holes) { const dx = h.x - ball.x, dy = h.y - ball.y, d = Math.hypot(dx, dy); if (d < h.R && d > 1) { const f = 520 * (1 - d / h.R) * dt / d; ball.vx += dx * f + dy * f * .55; ball.vy += dy * f - dx * f * .55; } } // pull plus a swirl, so the ball slingshots around
  for (const s of st.stars) {
    if (!s.got && Math.hypot(ball.x - s.x, ball.y - s.y) < R + 18) {
      s.got = true; starsRun++; S.stars++; mission('stars', 1); const g = power.x2 > 0 ? 2 : 1; starChain = time - starT < 1.6 ? starChain + 1 : 0; starT = time;
      addCoins(g); score += 10 * g; sfx.coin(starChain);
      burst(s.x, s.y, '#ffd21f', 14, 180); ring(s.x, s.y, '#ffd21f', 10, 160, 3); floater(s.x, s.y - 26, '+' + g, '#ffd21f');
    }
  }
  for (const p of st.pickups) { if (!p.got && Math.hypot(ball.x - p.x, ball.y - p.y) < R + 22) pickup(p); }
  // portal rims
  for (const ry of [st.ringY - RING_RY, st.ringY + RING_RY]) {
    if (Math.hypot(ball.x - st.ringX, ball.y - ry) < R + RIM_R) { const v = bounce(st.ringX, ry, R + RIM_R, .75, 0); if (v > 50) sfx.rim(); }
  }
  // portal pass, otherwise the energy gate sends the ball back
  if (px < st.ringX && ball.x >= st.ringX) {
    if (ball.y > st.ringY - RING_RY + RIM_R && ball.y < st.ringY + RING_RY - RIM_R) { passPortal(st); return; }
  }
  if (ball.x + R > st.ringX && px + R <= st.ringX + 1 && !(ball.y > st.ringY - RING_RY && ball.y < st.ringY + RING_RY)) {
    ball.x = st.ringX - R; ball.vx = -Math.abs(ball.vx) * .6; st.gateHit = 1; sfx.gate();
    if (!S.ringTip) { S.ringTip = true; save(); banner('THROUGH THE RING!', 'THE WALL IS NOT THE GOAL', THEMES[themeIdx].glow); }
  }
  if (ball.x < st.wall + R) { ball.x = st.wall + R; ball.vx = Math.abs(ball.vx) * .7; }
  if (ball.y < CEIL + R) { ball.y = CEIL + R; ball.vy = Math.abs(ball.vy) * .5; }
  for (const c of st.crystals) {
    if (ball.x + R < c.x - c.w / 2 || ball.x - R > c.x + c.w / 2) continue;
    for (const [ax, ay, bx, by] of [[c.x - c.w / 2, c.y0, c.x, c.y1], [c.x, c.y1, c.x + c.w / 2, c.y0]]) {
      const [qx, qy] = closest(ball.x, ball.y, ax, ay, bx, by);
      if (Math.hypot(ball.x - qx, ball.y - qy) < R) { const v = bounce(qx, qy, R, .7, 0); if (v > 60) { sfx.rim(); sparks(qx, qy, '#ffffff', 5); } }
    }
  }
  for (const b of st.ceilBars) {
    const [ax, ay, bx, by] = ceilSeg(b), [qx, qy] = closest(ball.x, ball.y, ax, ay, bx, by);
    if (Math.hypot(ball.x - qx, ball.y - qy) < R + 7) { const v = bounce(qx, qy, R + 7, .8, 160); if (v > 40) sfx.rim(); }
  }
}

// ================= effects =================
function burst(x, y, col, n, spd) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = spd * (.3 + Math.random() * .7); particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .7 + Math.random() * .5, col, r: 2 + Math.random() * 3.5, g: 380 }); } }
function sparks(x, y, col, n) { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * 2.4, v = 120 + Math.random() * 180; particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .45 + Math.random() * .3, col, r: 1.5 + Math.random() * 2, g: 500 }); } }
function ring(x, y, col, r, vr, w) { rings.push({ x, y, col, r, vr, w, life: 1 }); } // expanding shockwave
function breakLine(l, x, y) { // a cannon shell or a laser destroys one drawn line
  lines = lines.filter(o => o !== l);
  const col = lineColor(S.line, time);
  for (let i = 0; i <= 6; i++) { const t = i / 6; burst(l.ax + (l.bx - l.ax) * t, l.ay + (l.by - l.ay) * t, i % 2 ? col : '#ffffff', 5, 200); }
  ring(x, y, HAZ, 8, 300, 5); shake = Math.max(shake, 4); sfx.lineBreak(); vibrate(25);
}
const laserState = z => { const t = (time + z.ph) % LASER_CYCLE; return t >= LASER_ON ? 2 : t >= LASER_WARN ? 1 : 0; }; // 0 off, 1 warning, 2 firing
const gateState = g => { const t = (time + g.ph) % GATE_CYCLE; return t >= GATE_ON ? 2 : t >= GATE_WARN ? 1 : 0; }; // 0 off, 1 warning, 2 live
const segHit = (a, b, c, d) => { const r = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (!r) return false; const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / r, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / r; return t >= 0 && t <= 1 && u >= 0 && u <= 1; };
function hazards(dt) {
  const st = stages[cur];
  for (const t of st.tramps) t.boing = Math.max(0, t.boing - dt * 3);
  for (const g of st.gates) if (gateState(g) === 2) { const l = lines.find(l => segHit([l.ax, l.ay], [l.bx, l.by], [g.x - g.half, g.y], [g.x + g.half, g.y])); if (l) breakLine(l, Math.max(g.x - g.half, Math.min(g.x + g.half, (l.ax + l.bx) / 2)), g.y); }
  // meteor shower (from Bonkers Arena): rocks aimed at your lines and the ball's path, with a warning ring first
  if (st.meteors) {
    meteorT -= dt;
    if (meteorT <= 0) {
      meteorT = rand(2.4, 3.6);
      for (let i = 0; i < 2 + (rng() < .4 ? 1 : 0); i++) {
        const l = lines.length && rng() < .65 ? lines[(rng() * lines.length) | 0] : null, x = l ? (l.ax + l.bx) / 2 + rand(-30, 30) : ball.x + rand(120, 420), y = l ? (l.ay + l.by) / 2 + rand(-20, 20) : Math.min(surfaceY(st, x) - 20, rand(220, 460));
        if (x < st.ringX - 60) meteors.push({ x, y, t: -i * .25 });
      }
      if (!S.tipMeteor) { S.tipMeteor = true; toast('<small>NEW: METEOR SHOWER</small>Rocks smash lines where the red rings show. The ball only gets a push'); }
    }
  }
  for (const m of meteors) {
    m.t += dt;
    if (m.t >= METEOR_FALL) {
      m.done = true;
      for (const l of lines.slice()) { const [qx, qy] = closest(m.x, m.y, l.ax, l.ay, l.bx, l.by); if (Math.hypot(qx - m.x, qy - m.y) < METEOR_R) breakLine(l, qx, qy); }
      const dx = ball.x - m.x, dy = ball.y - m.y, d = Math.hypot(dx, dy);
      if (d < METEOR_R + 20) { ball.vx += dx / (d || 1) * 420; ball.vy += dy / (d || 1) * 420 - 120; ball.sq = 1; }
      ring(m.x, m.y, '#ff6a2a', 12, 360, 8); burst(m.x, m.y, '#ffcc3d', 16, 380); burst(m.x, m.y, '#ff6a2a', 10, 260); flash = Math.max(flash, .15);
      if (m.x > camX && m.x < camX + viewW) { sfx.meteor(); shake = Math.max(shake, 8); }
    }
  }
  meteors = meteors.filter(m => !m.done);
  for (const c of st.cannons) {
    c.flash = Math.max(0, c.flash - dt * 3); c.tgt = null; let td = CANNON_RANGE;
    for (const l of lines) { const mx = (l.ax + l.bx) / 2, my = (l.ay + l.by) / 2, d = Math.hypot(mx - c.x, my - c.y); if (d < td) { td = d; c.tgt = [mx, my]; } }
    if (!c.tgt) { c.cd = Math.max(c.cd, 1.2); continue; } // a fresh line always gets a moment before it is shot at
    let da = Math.atan2(c.tgt[1] - c.y, c.tgt[0] - c.x) - c.a; da = Math.atan2(Math.sin(da), Math.cos(da)); c.a += da * Math.min(1, dt * 6);
    c.cd -= dt;
    if (c.cd <= 0) { c.cd = CANNON_EVERY; c.flash = 1; const cx = Math.cos(c.a), cy = Math.sin(c.a);
      shells.push({ x: c.x + cx * 30, y: c.y + cy * 30, vx: cx * SHELL_SPEED, vy: cy * SHELL_SPEED, life: 2.2 }); sfx.cannon(); burst(c.x + cx * 30, c.y + cy * 30, HAZ, 8, 160); }
  }
  for (const sh of shells) {
    sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.life -= dt;
    if (Math.random() < .7) particles.push({ x: sh.x, y: sh.y, vx: 0, vy: 0, life: .35, col: HAZ, r: 2 + Math.random() * 2, g: 0 });
    for (const l of lines) { const [qx, qy] = closest(sh.x, sh.y, l.ax, l.ay, l.bx, l.by); if (Math.hypot(sh.x - qx, sh.y - qy) < 12) { breakLine(l, qx, qy); sh.life = 0; break; } }
  }
  shells = shells.filter(sh => sh.life > 0);
  for (const s of stages) for (const z of s.lasers) {
    const on = laserState(z) === 2;
    if (on && !z.on && z.x > camX && z.x < camX + viewW) sfx.laser();
    z.on = on; if (!on) continue;
    const l = lines.find(l => Math.min(l.ax, l.bx) <= z.x && Math.max(l.ax, l.bx) >= z.x);
    if (l) breakLine(l, z.x, l.ay + (l.by - l.ay) * (z.x - l.ax) / ((l.bx - l.ax) || 1));
  }
}
function floater(x, y, txt, col) { floaters.push({ x, y, txt, col, life: 1.1 }); }
function banner(big, small, col) { const b = $('banner'); b.innerHTML = (small ? `<small>${small}</small>` : '') + big; b.style.setProperty('--bc', col); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
let toastT = null;
function toast(html) { const el = $('toast'); el.innerHTML = html; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2600); }
function setHint(h) { const el = $('hint'); el.innerHTML = h; el.hidden = !h; }
function bumpScore() { const el = $('hScore'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
// theme ambient particles (screen space)
function fxInit() {
  buildSky();
  const th = THEMES[themeIdx], n = Math.round(24 + W * H / 45000); fx = [];
  for (let i = 0; i < n; i++) fx.push({ x: Math.random() * W, y: Math.random() * H, r: th.fx === 'bokeh' ? 4 + Math.random() * 26 : th.fx === 'stars' ? .6 + Math.random() * 1.6 : th.fx === 'petals' ? 3 + Math.random() * 3 : 1.5 + Math.random() * 3, a: .05 + Math.random() * .16, p: .1 + Math.random() * .5, v: 4 + Math.random() * 12, ph: Math.random() * 6.3 });
}

// ================= HUD & screens =================
function show(id, on) { $(id).hidden = !on; }
function hud() {
  $('hScore').textContent = score; $('hCoins').textContent = S.coins; $('hPortal').textContent = portals + 1; $('hDist').textContent = Math.floor(maxX / 10);
  [...$('hLives').children].forEach((el, i) => el.classList.toggle('lost', i >= lives));
  const m = comboMult(combo); $('combo').hidden = m < 2; $('combo').textContent = 'x' + m;
  audio.state.intensity = m >= 3 ? 2 : m >= 2 ? 1 : 0;
}
function hudTime() { const st = stages[cur], p = Math.max(0, timeLeft / st.time); const el = $('hTime'); el.style.width = (p * 100) + '%'; el.classList.toggle('low', timeLeft < 6); }
function hudPowers() {
  $('powers').innerHTML = Object.keys(power).filter(k => power[k] > 0).map(k => { const pw = POWERUPS[k]; return `<div class="pw" style="--pc:${pw.color}" data-k="${k}">${pw.label}<i style="width:${power[k] / pw.dur * 100}%"></i></div>`; }).join('');
}
function refreshMenu() {
  $('mCoins').textContent = S.coins; $('mBest').textContent = S.best; $('mDist').textContent = S.longest + ' m';
  $('btnGift').hidden = S.gift === today();
  $('mBadge').hidden = !S.missions.some(m => m.p >= m.n);
  const d = S.daily.date === today() ? S.daily : { best: 0, rewarded: false };
  $('dailyInfo').textContent = d.rewarded ? `Done today · best ${d.best} portals` : `Pass ${DAILY_GOAL} portals · +${DAILY_REWARD} coins`;
  $('btnDaily').classList.toggle('done', d.rewarded);
  const dc = $('dockBall').getContext('2d'); dc.clearRect(0, 0, 96, 96); drawBall(dc, 48, 48, 40, 0, S.ball);
}
function openDialog(title, html) { $('dTitle').textContent = title; $('dBody').innerHTML = html; show('dialog', true); }
$('dClose').onclick = () => { show('dialog', false); refreshMenu(); };

let shopTab = 'balls';
function openShop() {
  const list = shopTab === 'balls' ? BALLS : LINES, own = shopTab === 'balls' ? S.ownBalls : S.ownLines, sel = shopTab === 'balls' ? S.ball : S.line;
  let h = `<div class="tabs"><button class="tab ${shopTab === 'balls' ? 'on' : ''}" data-tab="balls">BALLS</button><button class="tab ${shopTab === 'lines' ? 'on' : ''}" data-tab="lines">LINES</button></div><div class="grid">`;
  for (const it of list) {
    const has = own.includes(it.id), on = sel === it.id;
    const btn = on ? '<span class="pr on">EQUIPPED</span>' : has ? '<span class="pr use">USE</span>' : `<span class="pr ${S.coins < it.price ? 'no' : ''}"><i class="coin"></i>${it.price}</span>`;
    h += `<button class="item ${on ? 'sel' : ''}" data-id="${it.id}"><canvas width="128" height="128" data-prev="${it.id}"></canvas><span class="nm">${it.name}</span>${btn}</button>`;
  }
  openDialog('SHOP  ·  ' + S.coins + ' coins', h + '</div>');
  $('dBody').querySelectorAll('canvas[data-prev]').forEach(c => { const x = c.getContext('2d'), id = c.dataset.prev; if (shopTab === 'balls') drawBall(x, 64, 64, 46, .3, id); else drawNeonLine(x, [[18, 96], [110, 40]], id, 10, 0); });
  $('dBody').querySelectorAll('.tab').forEach(b => b.onclick = () => { shopTab = b.dataset.tab; openShop(); });
  $('dBody').querySelectorAll('.item').forEach(b => b.onclick = () => {
    const id = b.dataset.id, it = list.find(i => i.id === id);
    if (own.includes(id)) { if (shopTab === 'balls') S.ball = id; else S.line = id; sfx.click(); }
    else if (S.coins >= it.price) { S.coins -= it.price; own.push(id); if (shopTab === 'balls') S.ball = id; else S.line = id; sfx.buy(); }
    else { sfx.no(); toast(`<small>NOT ENOUGH COINS</small>Collect stars and pass portals to earn more`); return; }
    save(); refreshMenu(); openShop();
  });
}
function openMissions() {
  let h = '';
  S.missions.forEach((m, i) => {
    const tpl = MTPL.find(t => t.t === m.t), done = m.p >= m.n;
    h += `<div class="mission"><div class="mt"><b>${tpl.txt(m.n)}</b><small>${Math.floor(m.p)} / ${m.n}</small><div class="bar"><i style="width:${Math.min(100, m.p / m.n * 100)}%"></i></div></div>
      <button class="claim" data-i="${i}" ${done ? '' : 'disabled'}><i class="coin"></i>${m.reward}</button></div>`;
  });
  openDialog('MISSIONS', h);
  $('dBody').querySelectorAll('.claim').forEach(b => b.onclick = () => claim(+b.dataset.i));
}
function openStats() {
  const rows = [['BEST SCORE', S.best], ['LONGEST FLIGHT', S.longest + ' m'], ['GAMES PLAYED', S.games], ['PORTALS', S.portals], ['PERFECT PORTALS', S.perfects], ['GOLDEN PORTALS', S.goldens], ['BEST COMBO', S.bestCombo], ['STARS', S.stars]];
  openDialog('STATS', '<div class="statgrid">' + rows.map(r => `<div class="stat"><small>${r[0]}</small><b>${r[1]}</b></div>`).join('') + '</div>');
}
function openSettings() {
  openDialog('SETTINGS', `<button class="toggle-row" id="tSound">Sound effects<span class="switch ${S.sound ? 'on' : ''}"></span></button>
    <button class="toggle-row" id="tMusic">Music<span class="switch ${S.music ? 'on' : ''}"></span></button>
    <button class="toggle-row" id="tVib">Vibration<span class="switch ${S.vibrate ? 'on' : ''}"></span></button>
    <div class="about">Ball Ball Away by Door 404 · Draw straight lines, bounce the ball through the portals.</div>`);
  $('tSound').onclick = () => { S.sound = !S.sound; save(); audio.apply(); sfx.click(); openSettings(); };
  $('tMusic').onclick = () => { S.music = !S.music; save(); audio.unlock(); audio.apply(); openSettings(); };
  $('tVib').onclick = () => { S.vibrate = !S.vibrate; save(); vibrate(30); openSettings(); };
}

// ================= leaderboard =================
const LB = (() => {
  const url = cfg.lbUrl, key = cfg.lbKey, enabled = !!(url && key);
  async function rpc(fn, body) {
    const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`${fn} failed: ${r.status} ${await r.text()}`);
    return r.json();
  }
  function randomId() { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); }
  function ensureIds() { if (!S.pid) { S.pid = randomId(); S.secret = randomId(); save(); } }
  function country() { const region = (navigator.language || '').split('-')[1]; return region && /^[A-Za-z]{2}$/.test(region) ? region.toUpperCase() : null; }
  return {
    enabled,
    submit(sc) { ensureIds(); return rpc('bba_submit', { p_pid: S.pid, p_secret: S.secret, p_name: S.playerName, p_cc: country(), p_score: sc }); },
    top(period) { ensureIds(); return rpc('bba_top', { p_period: period, p_limit: 50, p_pid: S.pid }); },
  };
})();
const cleanName = raw => (raw || '').replace(/[^A-Za-z0-9 _.\-ÀÁÂÃÄÅÆÇČĆĐŠŽàáâãäåæçčćđšžèéêëìíîïñòóôõöùúûüýÿ]/g, '').trim().slice(0, 16);
const escHtml = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function addRun(sc) { if (sc <= 0) return null; const run = { score: sc, date: today(), world: themeIdx, daily }; S.runs.push(run); S.runs.sort((a, b) => b.score - a.score); S.runs = S.runs.slice(0, 10); return run; }
function showOverMissions() {
  const done = S.missions.filter(m => m.p >= m.n), box = $('overMissions');
  box.hidden = !done.length;
  if (!done.length) return;
  const total = done.reduce((a, m) => a + m.reward, 0);
  box.innerHTML = '<small>MISSIONS DONE</small>' + done.map(m => `<div><span>${MTPL.find(t => t.t === m.t).txt(m.n)}</span><b><i class="coin"></i>+${m.reward}</b></div>`).join('')
    + `<small class="claim-note">Claim <b>+${total}</b> coins in MISSIONS</small>`;
}
function showOverRank() {
  const rank = $('overRank'), entry = $('nameEntry'); rank.hidden = true; entry.hidden = true;
  if (!LB.enabled || score <= 0 || daily) return;
  if (!S.playerName) { $('nameInput').value = ''; entry.hidden = false; return; }
  rank.textContent = 'Sending your score…'; rank.hidden = false;
  LB.submit(score).then(r => { rank.innerHTML = `Today <b>#${r.day_rank}</b> · All time <b>#${r.rank}</b> <small>of ${r.players} players</small>`; })
    .catch(e => { console.warn(e); rank.textContent = 'Leaderboard is offline right now — your score is saved on this device.'; });
}
function saveName(inputId) {
  const name = cleanName($(inputId).value);
  if (name.length < 2) { toast('<small>NAME</small>Use 2 to 16 letters or numbers'); return false; }
  S.playerName = name; save(); return true;
}
$('btnName').onclick = () => { if (saveName('nameInput')) showOverRank(); };
$('nameInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnName').click(); });
let lbPeriod = 'day';
function openRanks() {
  lbPeriod = LB.enabled ? 'day' : 'mine';
  const tabs = LB.enabled ? `<button class="tab" data-p="day">TODAY</button><button class="tab" data-p="all">ALL TIME</button>` : '';
  openDialog('RANKS', `${LB.enabled ? `<div class="name-row"><input id="lbNameInput" maxlength="16" autocomplete="off" spellcheck="false" placeholder="Your name" value="${escHtml(S.playerName)}"><button id="btnLbName" class="small-btn">SAVE</button></div>` : ''}
    <div class="tabs" id="lbTabs">${tabs}<button class="tab" data-p="mine">MY RUNS</button></div><div id="lbList"></div><div id="lbNote" class="lb-note"></div>`);
  $('dBody').querySelectorAll('.tab').forEach(t => t.onclick = () => { lbPeriod = t.dataset.p; sfx.click(); renderRanks(); });
  if (LB.enabled) $('btnLbName').onclick = () => { if (saveName('lbNameInput')) { toast('<small>SAVED</small>Your name goes on the board after your next run'); } };
  renderRanks();
}
function renderRanks() {
  $('dBody').querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.p === lbPeriod));
  const list = $('lbList'), note = $('lbNote');
  const row = (pos, name, cc, sc, me, extra = '') => `<div class="lb-row${me ? ' me' : ''}"><span class="pos">${pos}</span><span class="nm">${name}${cc ? ` <i class="cc">${cc}</i>` : ''}${extra}</span><b>${sc}</b></div>`;
  if (lbPeriod === 'mine') {
    list.innerHTML = S.runs.length ? S.runs.map((r, i) => row(i + 1, r.date, null, r.score, false, `<small>${THEMES[r.world || 0].name}${r.daily ? ' · DAILY' : ''}</small>`)).join('') : '<div class="lb-empty">Play a game to see your best runs here.</div>';
    note.textContent = Platform.name === 'crazygames' ? 'The weekly world leaderboard is on the CrazyGames game page.' : 'Your 10 best runs on this device.';
    return;
  }
  list.innerHTML = '<div class="lb-empty">Loading…</div>';
  note.textContent = lbPeriod === 'day' ? 'Resets every day at midnight UTC.' : 'Best score of every player.';
  const period = lbPeriod;
  LB.top(period).then(rows => {
    if (lbPeriod !== period) return;
    list.innerHTML = rows.length ? rows.map(r => row(r.pos, escHtml(r.name), r.cc, r.score, r.me)).join('') : '<div class="lb-empty">No scores yet — be the first!</div>';
  }).catch(e => { console.warn(e); list.innerHTML = '<div class="lb-empty">Leaderboard is offline right now.</div>'; });
}

// ================= buttons =================
$('btnShop').onclick = () => { audio.unlock(); sfx.click(); openShop(); };
$('btnMissions').onclick = () => { audio.unlock(); sfx.click(); openMissions(); };
$('btnRanks').onclick = () => { audio.unlock(); sfx.click(); openRanks(); };
$('btnStats').onclick = () => { audio.unlock(); sfx.click(); openStats(); };
$('btnSettings').onclick = () => { audio.unlock(); sfx.click(); openSettings(); };
$('btnGift').onclick = () => {
  audio.unlock();
  const grant = n => { S.gift = today(); S.coins += n; save(); sfx.buy(); banner('+' + n + ' COINS', 'DAILY GIFT', '#ffd21f'); refreshMenu(); };
  Platform.prepareRewarded().then(ok => { if (!ok) { grant(GIFT_COINS); return; } Platform.rewarded().then(done => { if (done) grant(GIFT_COINS * 3); else grant(GIFT_COINS); }); });
};
$('btnPlay').onclick = () => { audio.unlock(); audio.apply(); sfx.click(); startGame(false); };
$('btnDaily').onclick = () => { audio.unlock(); audio.apply(); sfx.click(); startGame(true); };
$('btnAgain').onclick = () => { sfx.click(); Platform.interstitial().then(() => startGame(daily)); };
$('btnHome').onclick = goHome; $('btnQuit').onclick = () => { show('pause', false); paused = false; gameOver(); };
function goHome() { sfx.click(); audio.music.track(randomTrack()); setMode('menu'); setupAttract(); refreshMenu(); }
function togglePause() { if (mode !== 'play' && mode !== 'ready') return; paused = !paused; show('pause', paused); drag = null; }
$('btnPause').onclick = togglePause; $('btnResume').onclick = togglePause;
document.addEventListener('visibilitychange', () => { if (document.hidden && !paused && (mode === 'play' || mode === 'ready')) togglePause(); });
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space' && mode === 'ready' && !paused) { audio.unlock(); launch(); e.preventDefault(); }
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
});

// ================= input: straight lines, any angle =================
function toWorld(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale + camX, y: (e.clientY - r.top) / scale + camY }; }
cv.addEventListener('pointerdown', e => {
  audio.unlock();
  if (paused || e.button > 0) return;
  if (mode === 'ready') { launch(); return; }
  if (mode !== 'play') return;
  cv.setPointerCapture(e.pointerId);
  const p = toWorld(e); drag = { ax: p.x, ay: p.y, bx: p.x, by: p.y, id: e.pointerId };
  sfx.pen();
});
cv.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const max = power.long > 0 ? LINE_LEN_LONG : LINE_LEN;
  const p = toWorld(e); let dx = p.x - drag.ax, dy = p.y - drag.ay; const l = Math.hypot(dx, dy);
  if (l > max) { dx *= max / l; dy *= max / l; }
  drag.bx = drag.ax + dx; drag.by = drag.ay + dy;
});
function endDrag(e) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  if (Math.hypot(drag.bx - drag.ax, drag.by - drag.ay) >= 22) {
    if (lines.length >= MAX_LINES) lines.shift();
    lines.push({ ax: drag.ax, ay: drag.ay, bx: drag.bx, by: drag.by, pulse: 1 });
    mission('lines', 1); sfx.place(); { const col = lineColor(S.line, time); sparks(drag.ax, drag.ay, col, 5); sparks(drag.bx, drag.by, col, 5); ring(drag.bx, drag.by, col, 4, 120, 3); }
    if (!S.tut) { S.tut = true; save(); }
    setHint('');
  }
  drag = null;
}
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

// ================= render =================
const camLead = ahead => W < H ? .2 : ahead; // portrait is narrow: keep the ball near the left edge so the portal comes into view sooner
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1); const r = cv.getBoundingClientRect(); W = r.width || innerWidth; H = r.height || innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  R = Math.min(W, H) <= 560 ? 22 : 18;
  const portrait = W < H, topPad = !portrait && H <= 560 ? PHONE_HUD_H : 0; // phone landscape: keep portals below the HUD row
  scale = Math.min(W / (portrait ? 560 : 760), topPad ? (H - topPad) / (WORLD_H - 70) : H / WORLD_H);
  viewW = W / scale; viewH = H / scale;
  camY = portrait ? GROUND - viewH * .78 : WORLD_H - viewH;
  if (topPad) camY = Math.min(camY, RING_Y_MIN - RING_RY - RIM_R - topPad / scale);
  fxInit();
}
addEventListener('resize', resize);
const glowCache = {};
function glow(col) {
  if (glowCache[col]) return glowCache[col];
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, col); g.addColorStop(.35, col + '88'); g.addColorStop(1, col + '00');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return glowCache[col] = c;
}
function drawGlow(x, y, r, col, a = 1) { ctx.globalAlpha = a; ctx.drawImage(glow(col), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; }
const hex = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff';

function render() {
  const th = THEMES[themeIdx];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSky();
  drawFx(th);
  const sx = (Math.random() - .5) * shake, sy = (Math.random() - .5) * shake;
  farRange(.25, th.far[0], 170, .004, sx, sy);
  farRange(.5, th.far[1], 110, .007, sx, sy);

  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (sx - camX * scale), dpr * (sy - camY * scale));
  // ground band with a receding neon grid
  const gg = ctx.createLinearGradient(0, GROUND, 0, GROUND + 80); gg.addColorStop(0, th.hillR); gg.addColorStop(1, th.bot);
  ctx.fillStyle = gg; ctx.fillRect(camX - 40, GROUND, viewW + 80, viewH);
  ctx.strokeStyle = th.grid; ctx.lineWidth = 1.5; ctx.globalAlpha = .18;
  for (let x = Math.floor((camX - 40) / 60) * 60; x < camX + viewW + 60; x += 60) { ctx.beginPath(); ctx.moveTo(x, GROUND); ctx.lineTo(x + (x - camX - viewW / 2) * .5, GROUND + 120); ctx.stroke(); }
  for (let i = 0; i < 5; i++) { const y = GROUND + 6 + i * i * 6; ctx.beginPath(); ctx.moveTo(camX - 40, y); ctx.lineTo(camX + viewW + 40, y); ctx.stroke(); }
  ctx.globalAlpha = .6; ctx.strokeStyle = th.rim; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(camX - 40, GROUND); ctx.lineTo(camX + viewW + 40, GROUND); ctx.stroke(); ctx.globalAlpha = 1;
  for (const s of stages) { const t2 = themeOf(s); if (t2 === th) continue; // a stage of another world paints its own ground strip
    const x0 = Math.max(camX - 40, s.start - 90), x1 = Math.min(camX + viewW + 40, s.ringX + 90); if (x1 <= x0) continue;
    const g2 = ctx.createLinearGradient(0, GROUND, 0, GROUND + 80); g2.addColorStop(0, t2.hillR); g2.addColorStop(1, t2.bot); ctx.fillStyle = g2; ctx.fillRect(x0, GROUND, x1 - x0, viewH);
    ctx.globalAlpha = .6; ctx.strokeStyle = t2.rim; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, GROUND); ctx.lineTo(x1, GROUND); ctx.stroke(); ctx.globalAlpha = 1; }
  if (camY < CEIL + 10) { const cg = ctx.createLinearGradient(0, CEIL - 200, 0, CEIL); cg.addColorStop(0, th.bot); cg.addColorStop(1, th.hillD); ctx.fillStyle = cg; ctx.fillRect(camX - 40, CEIL - 400, viewW + 80, 400 - 20); }
  for (const s of stages) drawGate(s, themeOf(s));
  for (const s of stages) drawMountains(s, themeOf(s));
  for (const s of stages) drawProps(s, themeOf(s));
  for (const s of stages) drawHazards(s);
  for (const s of stages) drawPortal(s, themeOf(s), 'back');
  drawLines();
  drawShells();
  drawMeteors();
  drawTrail();
  if (ball && mode !== 'dead' && mode !== 'over') drawPlayer();
  if (mode === 'ready' && ball) drawArrow(th);
  for (const s of stages) drawPortal(s, themeOf(s), 'front');
  drawParticles();
  if (ball && ball.y < camY + 8 && mode === 'play') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(ball.x, camY + 10); ctx.lineTo(ball.x - 11, camY + 30); ctx.lineTo(ball.x + 11, camY + 30); ctx.fill(); }
  if (flash > 0) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = flash * .5; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}
// ================= VISUAL MODULE: sky =================
// Nebula, static stars, constellations and planets are painted ONCE per resize / world change onto an offscreen canvas;
// each frame only blits it and adds a few twinkling stars and the planets' slow parallax.
function buildSky() {
  if (sky && mode !== 'menu') { oldSky = sky; skyFade = 1; } // keep the old sky to fade out
  const th = THEMES[themeIdx], r = mulberry(themeIdx * 97 + 5), big = Math.max(W, H); darkNow = isDark(th);
  sky = document.createElement('canvas'); sky.width = cv.width; sky.height = cv.height; // same pixel size as the screen canvas: the per-frame blit is a plain copy, no scaling
  const c = sky.getContext('2d'); c.scale(cv.width / W, cv.height / H);
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.top); g.addColorStop(1, th.bot); c.fillStyle = g; c.fillRect(0, 0, W, H);
  // nebula clouds: flattened soft blobs in the world's accent colours
  const cols = darkNow ? [th.glow, th.portal[1], th.hillL, th.portal[0], th.hillR] : ['#ffffff', th.rim, '#ffffff'];
  c.globalCompositeOperation = darkNow ? 'lighter' : 'source-over';
  for (let i = 0; i < 11; i++) {
    const x = r() * W, y = r() * H * .75, rad = (.16 + r() * .3) * big, col = cols[i % cols.length];
    c.save(); c.translate(x, y); c.rotate((r() - .5) * 1.2); c.scale(1, .45 + r() * .25);
    const ng = c.createRadialGradient(0, 0, 0, 0, 0, rad); ng.addColorStop(0, rgba(col, darkNow ? .17 : .16)); ng.addColorStop(.5, rgba(col, darkNow ? .07 : .07)); ng.addColorStop(1, rgba(col, 0));
    c.fillStyle = ng; c.fillRect(-rad, -rad, rad * 2, rad * 2); c.restore();
  }
  c.globalCompositeOperation = 'source-over';
  if (darkNow) {
    c.fillStyle = '#fff'; for (let i = 0; i < 170; i++) { c.globalAlpha = .2 + r() * .6; c.beginPath(); c.arc(r() * W, r() * H * .8, .4 + r() * 1.1, 0, 7); c.fill(); }
    // constellations: thin lines between a few star points, upper sky only
    c.strokeStyle = '#9fc8ff'; c.lineWidth = 1;
    for (let n = 0; n < 4; n++) {
      let x = (.08 + r() * .84) * W, y = (.08 + r() * .34) * H; const pts = [[x, y]];
      for (let i = 0; i < 3 + (r() * 3 | 0); i++) { x += (r() - .4) * big * .1; y += (r() - .5) * big * .08; pts.push([x, y]); }
      c.globalAlpha = .28; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke();
      c.globalAlpha = .85; for (const q of pts) { c.beginPath(); c.arc(q[0], q[1], 1.8, 0, 7); c.fill(); }
    }
    c.globalAlpha = 1;
  }
  // distant ringed planets: small sprites, moved a little against the camera every frame
  planets = [[.17, .27, .038], [.9, .2, .024]].slice(0, W > 700 ? 2 : 1).map(([fx, fy, fs], i) => {
    const pr = Math.max(16, big * fs), sz = Math.ceil(pr * 5), sp = document.createElement('canvas'); sp.width = sp.height = sz;
    const x = sp.getContext('2d'), o = sz / 2, ringArc = (a0, a1) => { x.strokeStyle = rgba(th.rim, .55); x.lineWidth = pr * .09; x.beginPath(); x.ellipse(o, o, pr * 2, pr * .5, -.35, a0, a1); x.stroke(); x.strokeStyle = rgba(th.glow, .35); x.lineWidth = pr * .05; x.beginPath(); x.ellipse(o, o, pr * 1.65, pr * .4, -.35, a0, a1); x.stroke(); };
    ringArc(Math.PI, Math.PI * 2);
    const pg = x.createRadialGradient(o - pr * .35, o - pr * .4, pr * .1, o, o, pr); pg.addColorStop(0, mix(th.far[0], '#ffffff', .45)); pg.addColorStop(.6, th.far[0]); pg.addColorStop(1, mix(th.far[1], '#000000', .35));
    x.fillStyle = pg; x.beginPath(); x.arc(o, o, pr, 0, 7); x.fill();
    x.save(); x.beginPath(); x.arc(o, o, pr, 0, 7); x.clip(); x.strokeStyle = rgba(th.rim, .08); x.lineWidth = pr * .12; for (let b = -2; b <= 2; b++) { x.beginPath(); x.ellipse(o, o + b * pr * .36, pr * 1.2, pr * .22, -.35, 0, 7); x.stroke(); } x.restore();
    ringArc(0, Math.PI);
    return { sp, sz, x: fx, y: fy, p: .012 + i * .008 };
  });
}
const nightStars = Array.from({ length: 46 }, (_, i) => ({ x: Math.random(), y: Math.random() * .62, r: .7 + Math.random() * 1.5, far: i % 2, ph: Math.random() * 6.3 }));
function drawSky() {
  ctx.drawImage(sky, 0, 0, W, H);
  if (skyFade > 0 && oldSky) { ctx.globalAlpha = skyFade; ctx.drawImage(oldSky, 0, 0, W, H); ctx.globalAlpha = 1; }
  ctx.globalAlpha = darkNow ? .6 : .35;
  for (const pl of planets) { const span = W + pl.sz, x = (((pl.x * span - camX * scale * pl.p) % span) + span) % span - pl.sz / 2; ctx.drawImage(pl.sp, x - pl.sz / 2, pl.y * H - pl.sz / 2); }
  ctx.globalAlpha = 1;
  if (!darkNow) return;
  ctx.fillStyle = '#ffffff'; // twinkling stars with a slow two-layer parallax
  for (const s of nightStars) {
    const p = s.far ? .02 : .05, x = (((s.x * W - camX * scale * p) % W) + W) % W, tw = Math.abs(Math.sin(time * 1.6 + s.ph)), rr = s.r * (s.far ? .8 : 1.2);
    ctx.globalAlpha = (s.far ? .25 : .45) + .45 * tw; ctx.beginPath(); ctx.arc(x, s.y * H, rr, 0, 7); ctx.fill();
    if (!s.far && tw > .8) { ctx.globalAlpha = (tw - .8) * 3; ctx.fillRect(x - rr * 4, s.y * H - .5, rr * 8, 1); ctx.fillRect(x - .5, s.y * H - rr * 4, 1, rr * 8); } // cross sparkle at the peak of a twinkle
  }
  ctx.globalAlpha = 1;
}
function drawFx(th) {
  for (const b of fx) {
    let x, y;
    if (th.fx === 'petals') { x = ((b.x + Math.sin(time * 1.5 + b.ph) * 40 - camX * scale * b.p * .3) % (W + 60) + W + 60) % (W + 60) - 30; y = (b.y + time * b.v * 2.5) % (H + 20) - 10; }
    else if (th.fx === 'bubbles') { x = ((b.x + Math.sin(time * 2 + b.ph) * 10 - camX * scale * b.p * .3) % (W + 60) + W + 60) % (W + 60) - 30; y = (b.y - time * b.v * 3 + H * 10) % (H + 20) - 10; }
    else if (th.fx === 'rain') { x = ((b.x - time * b.v * 1.5 - camX * scale * b.p * .3) % (W + 60) + W + 60) % (W + 60) - 30; y = (b.y + time * b.v * 12) % (H + 40) - 20; }
    else if (th.fx === 'sand') { x = ((b.x + time * b.v * 6 - camX * scale * b.p * .3) % (W + 60) + W + 60) % (W + 60) - 30; y = b.y + Math.sin(time * 3 + b.ph) * 6; }
    else if (th.fx === 'snow') { x = ((b.x + Math.sin(time + b.ph) * 20 - camX * scale * b.p * .3) % (W + 60) + W + 60) % (W + 60) - 30; y = (b.y + time * b.v * 3) % (H + 20) - 10; }
    else if (th.fx === 'embers') { x = ((b.x + Math.sin(time * 2 + b.ph) * 12 - camX * scale * b.p * .3) % (W + 60) + W + 60) % (W + 60) - 30; y = (b.y - time * b.v * 2 + H * 10) % (H + 20) - 10; }
    else { x = ((b.x - camX * scale * b.p * .3) % (W + 60) + W + 60) % (W + 60) - 30; y = (b.y - time * b.v + H * 10) % (H + 60) - 30; }
    ctx.globalAlpha = th.fx === 'stars' ? .3 + .4 * Math.abs(Math.sin(time * 2 + b.ph)) : th.fx === 'rain' ? b.a * 1.6 : b.a;
    ctx.fillStyle = th.fx === 'embers' ? (b.ph < 3 ? '#ffb347' : '#ff5a2b') : th.bokeh;
    if (th.fx === 'petals') { ctx.beginPath(); ctx.ellipse(x, y, b.r * 2.2, b.r * 1.2, b.ph + time, 0, 7); ctx.fill(); }
    else if (th.fx === 'rain') { ctx.fillRect(x, y, 1.5, 14); }
    else if (th.fx === 'bubbles') { ctx.strokeStyle = th.bokeh; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, b.r * 1.5, 0, 7); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(x, y, b.r, 0, 7); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
  if (th.fx === 'aurora') {
    for (let i = 0; i < 3; i++) {
      const gr = ctx.createLinearGradient(0, 0, 0, H * .5); gr.addColorStop(0, i ? 'rgba(61,245,167,0)' : 'rgba(62,230,255,0)'); gr.addColorStop(.5, i === 1 ? 'rgba(170,120,255,.14)' : 'rgba(61,245,167,.14)'); gr.addColorStop(1, 'rgba(61,245,167,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(0, 0);
      for (let x = 0; x <= W; x += 40) ctx.lineTo(x, H * .12 + i * 40 + Math.sin(x * .004 + time * .6 + i) * 50 + Math.sin(x * .011 - time * .3) * 25);
      ctx.lineTo(W, 0); ctx.closePath(); ctx.fill();
    }
  }
}
function farRange(p, col, h, f, sx, sy) {
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (sx - camX * p * scale), dpr * (sy - camY * scale));
  const x0 = camX * p - 60, x1 = camX * p + viewW + 60;
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x0, GROUND + 2);
  for (let x = Math.floor(x0 / 30) * 30; x <= x1 + 30; x += 30) { const y = GROUND - h * .55 - Math.sin(x * f) * h * .35 - Math.sin(x * f * 2.7 + 1) * h * .15 - Math.abs(Math.sin(x * f * 6.1)) * h * .12; ctx.lineTo(x, y); }
  ctx.lineTo(x1 + 30, GROUND + 2); ctx.fill();
}
// ================= VISUAL MODULE: faceted crystal mountains =================
// The collision outline (m.pts) is untouched. Inside it, a fan of triangles around one inner point gives the low-poly look.
function facets(m) {
  if (m.f) return m.f;
  const r = mulberry((m.x0 * 13 + m.px * 7) | 0), w = m.x1 - m.x0, h = GROUND - m.py;
  const loop = [];
  m.pts.forEach((q, i) => { loop.push(q); const n = m.pts[i + 1]; if (n && Math.hypot(n[0] - q[0], n[1] - q[1]) > 90) { const t = .4 + r() * .2; loop.push([q[0] + (n[0] - q[0]) * t, q[1] + (n[1] - q[1]) * t]); } }); // extra points ON the outline: more facets, same silhouette
  loop.push([m.x0 + w * (.6 + r() * .12), GROUND], [m.x0 + w * (.28 + r() * .12), GROUND]);
  const c = [m.px + (r() - .5) * w * .1, m.py + h * (.66 + r() * .08)];
  m.shards = [m.x0 + w * .04, m.x1 - w * .05].filter(() => r() < .6).map(x => [x, 16 + r() * 26, r()]); // little crystal clusters at the foot
  return m.f = loop.map((a, i) => { const b = loop[(i + 1) % loop.length], mx = (a[0] + b[0]) / 2 - c[0], my = (a[1] + b[1]) / 2 - c[1], l = Math.hypot(mx, my) || 1;
    return { a, b, c, lit: Math.max(0, Math.min(1, .5 + (-mx * .62 - my * .78) / l * .5 + (r() - .5) * .22)) }; }); // lit from the upper left
}
function drawShards(x, h, seed, th) {
  for (const [dx, k, tilt] of [[-9, .6, -.28], [0, 1, .04], [9, .72, .3]]) {
    const hh = h * k * (.8 + seed * .4), w = hh * .3, tx = x + dx + tilt * hh, g = ctx.createLinearGradient(0, GROUND - hh, 0, GROUND); g.addColorStop(0, rgba(th.rim, .9)); g.addColorStop(1, rgba(th.glow, .45));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x + dx - w, GROUND); ctx.lineTo(tx - w * .3, GROUND - hh * .75); ctx.lineTo(tx, GROUND - hh); ctx.lineTo(tx + w * .5, GROUND - hh * .7); ctx.lineTo(x + dx + w, GROUND); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.moveTo(x + dx - w, GROUND); ctx.lineTo(tx - w * .3, GROUND - hh * .75); ctx.lineTo(tx, GROUND - hh); ctx.lineTo(x + dx - w * .2, GROUND); ctx.closePath(); ctx.fill();
  }
  drawGlow(x, GROUND - h * .5, h * 1.1, hex(th.rim), .25);
}
function drawMountains(s, th) {
  const hi = th.hi || mix(th.hillL, '#ffffff', .35);
  for (const m of s.mountains) {
    if (m.x1 < camX - 30 || m.x0 > camX + viewW + 30) continue;
    const p = m.pts, f = facets(m);
    if (m.fth !== th) { m.fth = th; m.fc = f.map(q => q.lit > .78 ? mix(th.hillL, hi, (q.lit - .78) / .22) : q.lit > .4 ? mix(th.hillR, th.hillL, (q.lit - .4) / .38) : mix(th.hillD, th.hillR, q.lit / .4)); } // facet colours, cached per world
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    f.forEach((q, i) => { ctx.fillStyle = ctx.strokeStyle = m.fc[i]; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(q.a[0], q.a[1]); ctx.lineTo(q.b[0], q.b[1]); ctx.lineTo(q.c[0], q.c[1]); ctx.closePath(); ctx.fill(); ctx.stroke(); });
    ctx.strokeStyle = rgba(th.rim, .22); ctx.lineWidth = 1; ctx.beginPath(); for (const q of f) { ctx.moveTo(q.c[0], q.c[1]); ctx.lineTo(q.a[0], q.a[1]); } ctx.stroke(); // inner crystal edges
    const sh = ctx.createLinearGradient(0, m.py, 0, GROUND); sh.addColorStop(.35, rgba(th.hillD, 0)); sh.addColorStop(1, rgba(th.hillD, .7));
    ctx.fillStyle = sh; ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath(); ctx.fill(); // sinks the foot into the ground
    // neon ridge: one colour up to the peak, the world's accent colour down the other side; glow strength is part of each world's look
    for (const [i0, i1, col] of [[0, m.pi, th.rim], [m.pi, p.length - 1, th.glow]]) {
      ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(p[i0][0], p[i0][1]); for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(p[i][0], p[i][1]);
      ctx.globalAlpha = Math.min(.5, .25 * th.mg); ctx.lineWidth = 9 * th.mg; ctx.stroke(); ctx.globalAlpha = .95; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (th.mg >= 1.5) drawGlow(m.px, m.py, 30 * th.mg, hex(th.rim), .3 + .12 * Math.sin(time * 2 + m.px));
    for (const [x, h, seed] of m.shards) drawShards(x, h, seed, th);
  }
}
function drawHazards(s) {
  ctx.lineCap = 'round';
  for (const h of s.holes) { // black hole (from Forever Dunk)
    if (h.x < camX - h.R || h.x > camX + viewW + h.R) continue;
    const th = THEMES[themeIdx], rg = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.R);
    rg.addColorStop(0, 'rgba(0,0,0,.95)'); rg.addColorStop(.18, 'rgba(10,0,30,.9)'); rg.addColorStop(.45, rgba(th.glow, .22)); rg.addColorStop(1, rgba(th.glow, 0));
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(h.x, h.y, h.R, 0, 7); ctx.fill();
    for (let i = 0; i < 5; i++) { const rr = h.R * (.3 + i * .13), a = -time * (2.5 - i * .35) + i * 1.3; ctx.strokeStyle = i % 2 ? th.rim : '#ffffff'; ctx.globalAlpha = .55 - i * .08; ctx.lineWidth = 3.5 - i * .4; ctx.beginPath(); ctx.ellipse(h.x, h.y, rr, rr * .55, .4, a, a + 2.4); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(h.x, h.y, 13, 0, 7); ctx.fill(); ctx.strokeStyle = th.rim; ctx.lineWidth = 2; ctx.stroke();
  }
  for (const t of s.tramps) { // trampoline (from Forever Dunk)
    if (t.x < camX - 80 || t.x > camX + viewW + 80) continue;
    const w = t.half * 2, sag = t.boing * 10;
    ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.a);
    ctx.strokeStyle = '#3a3a4c'; ctx.lineWidth = 5; for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sgn * w * .42, 0); ctx.lineTo(sgn * w * .32, 22); ctx.stroke(); }
    ctx.strokeStyle = '#c9ced8'; ctx.lineWidth = 2; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * w / 8, 2); ctx.lineTo(i * w / 8 + 2, 8); ctx.stroke(); }
    drawGlow(0, 0, w * .7, '#ffd94a', .25 + t.boing * .5);
    ctx.strokeStyle = '#ffd94a'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.quadraticCurveTo(0, sag * 2, w / 2, 0); ctx.stroke();
    ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-w / 2, -2); ctx.quadraticCurveTo(0, sag * 2 - 2, w / 2, -2); ctx.stroke();
    ctx.fillStyle = '#fff'; for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.arc(sgn * w / 2, 0, 5, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  for (const g of s.gates) { // electric gate (from Forever Dunk)
    if (g.x + g.half < camX - 20 || g.x - g.half > camX + viewW + 20) continue;
    const st = gateState(g), x0 = g.x - g.half, x1 = g.x + g.half;
    if (st === 2) {
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(92,242,255,.3)'; ctx.lineWidth = 17; ctx.beginPath(); ctx.moveTo(x0, g.y); ctx.lineTo(x1, g.y); ctx.stroke();
      for (const [w, col] of [[3, '#d8fbff'], [1.5, '#ffffff']]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i <= 12; i++) ctx.lineTo(x0 + (x1 - x0) * i / 12, g.y + (i % 12 ? (Math.random() - .5) * 11 : 0)); ctx.stroke(); }
      ctx.globalCompositeOperation = 'source-over';
    } else if (st === 1 && Math.floor(time * 14) % 2) { ctx.strokeStyle = 'rgba(92,242,255,.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(x0, g.y); ctx.lineTo(x1, g.y); ctx.stroke(); ctx.setLineDash([]); }
    for (const px of [x0, x1]) {
      const pg = ctx.createLinearGradient(px - 6, 0, px + 6, 0); pg.addColorStop(0, '#5a5f8a'); pg.addColorStop(1, '#22243c');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.roundRect(px - 6, g.y - 16, 12, 32, 4); ctx.fill();
      const lc = st === 2 ? '#5cf2ff' : st === 1 ? '#ffd166' : '#40405a'; if (st) drawGlow(px, g.y - 7, 14, hex(lc), .8);
      ctx.fillStyle = lc; ctx.beginPath(); ctx.arc(px, g.y - 7, 3.2, 0, 7); ctx.fill();
    }
  }
  for (const z of s.lasers) { // laser: a ceiling turret with a lens, a ground receiver, and a clean beam between them
    if (z.x < camX - 50 || z.x > camX + viewW + 50) continue;
    const state = laserState(z), t = (time + z.ph) % LASER_CYCLE, y0 = 26, y1 = surfaceY(s, z.x) - 7;
    const warmup = state === 1 ? (t - LASER_WARN) / (LASER_ON - LASER_WARN) : 0;
    if (state === 2) {
      ctx.globalCompositeOperation = 'lighter';
      const bg = ctx.createLinearGradient(z.x - 14, 0, z.x + 14, 0); bg.addColorStop(0, rgba(HAZ, 0)); bg.addColorStop(.5, rgba(HAZ, .35)); bg.addColorStop(1, rgba(HAZ, 0));
      ctx.fillStyle = bg; ctx.fillRect(z.x - 14, y0, 28, y1 - y0); // soft halo
      ctx.fillStyle = HAZ; ctx.fillRect(z.x - 3, y0, 6, y1 - y0);
      ctx.fillStyle = '#ffe6ea'; ctx.fillRect(z.x - 1.2, y0, 2.4, y1 - y0); // white-hot core
      for (let k = 0; k < 7; k++) { const yy = y0 + ((time * 520 + k * (y1 - y0) / 7) % (y1 - y0)); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = .7; ctx.fillRect(z.x - 1.5, yy, 3, 10); } // energy running down
      ctx.globalAlpha = 1; drawGlow(z.x, y1, 30, HAZ, .9); drawGlow(z.x, y0, 22, HAZ, .9);
      ctx.globalCompositeOperation = 'source-over';
      if (Math.random() < .5) sparks(z.x, y1, '#ffb0bc', 1);
    } else if (state === 1) { // warm-up: a thin flickering sight line that gets brighter
      ctx.fillStyle = HAZ; ctx.globalAlpha = (.15 + warmup * .55) * (Math.floor(time * 20) % 2 ? 1 : .55); ctx.fillRect(z.x - .75, y0, 1.5, y1 - y0); ctx.globalAlpha = 1;
    }
    // ceiling mount and turret
    ctx.fillStyle = '#2a2d4a'; ctx.fillRect(z.x - 3, CEIL - 20, 6, y0 - 18 - (CEIL - 20));
    const hg = ctx.createLinearGradient(z.x - 15, 0, z.x + 15, 0); hg.addColorStop(0, '#3a3f66'); hg.addColorStop(.35, '#b8c0f0'); hg.addColorStop(1, '#2a2d4a');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.roundRect(z.x - 15, y0 - 22, 30, 18, 6); ctx.fill(); // housing
    ctx.fillStyle = '#1a1c30'; ctx.beginPath(); ctx.roundRect(z.x - 9, y0 - 6, 18, 6, 2); ctx.fill(); // lens collar
    ctx.fillStyle = HAZ; ctx.fillRect(z.x - 11, y0 - 15, 22, 2.5); // red status stripe
    const lens = state === 2 ? 1 : warmup;
    drawGlow(z.x, y0, 8 + lens * 16, HAZ, .3 + lens * .7);
    ctx.fillStyle = state ? '#ff6a80' : '#5a1a28'; ctx.beginPath(); ctx.arc(z.x, y0, 5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(z.x - 1.5, y0 - 1.5, 1.6, 0, 7); ctx.fill();
    // ground receiver
    const rg = ctx.createLinearGradient(z.x - 13, 0, z.x + 13, 0); rg.addColorStop(0, '#3a3f66'); rg.addColorStop(.35, '#b8c0f0'); rg.addColorStop(1, '#2a2d4a');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(z.x - 13, y1 + 8); ctx.lineTo(z.x - 8, y1); ctx.lineTo(z.x + 8, y1); ctx.lineTo(z.x + 13, y1 + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = state === 2 ? '#ffe6ea' : '#5a1a28'; ctx.fillRect(z.x - 5, y1 - 1.5, 10, 3);
  }
  for (const c of s.cannons) { // drone (from Forever Dunk): hovers, turns its red eye to your nearest line and fires
    if (c.x < camX - 60 || c.x > camX + viewW + 60) continue;
    const charge = c.tgt ? Math.max(0, 1 - c.cd / .9) : 0, y = c.y + Math.sin(time * 2.2 + c.x) * 6;
    if (charge > 0) { ctx.strokeStyle = HAZ; ctx.globalAlpha = charge * .45; ctx.lineWidth = 1.5; ctx.setLineDash([3, 9]); ctx.beginPath(); ctx.moveTo(c.x, y); ctx.lineTo(c.tgt[0], c.tgt[1]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    ctx.save(); ctx.translate(c.x, y);
    ctx.fillStyle = 'rgba(255,255,255,.3)'; for (const sg of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sg * 23, -19, 14 + Math.abs(Math.sin(time * 40)) * 4, 3, 0, 0, 7); ctx.fill(); } // spinning rotors
    ctx.strokeStyle = '#2a2a3a'; ctx.lineWidth = 3.5; for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sg * 11, -6); ctx.lineTo(sg * 23, -17); ctx.stroke(); }
    const lg = ctx.createLinearGradient(0, -18, 0, 18); lg.addColorStop(0, '#6a6f90'); lg.addColorStop(1, '#16161f');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.ellipse(0, 0, 23, 16, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = THEMES[themeIdx].rim; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(0, 1.5, 23, 16, 0, .2, Math.PI - .2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(-8, -9, 7, 3, -.3, 0, 7); ctx.fill();
    const ex = Math.cos(c.a) * 7, ey = Math.sin(c.a) * 5;
    drawGlow(ex, ey, 22 + charge * 22 + c.flash * 14, HAZ, .7 + charge * .3);
    ctx.fillStyle = '#ff3355'; ctx.beginPath(); ctx.arc(ex, ey, 6, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex - 1.8, ey - 1.8, 1.8, 0, 7); ctx.fill();
    ctx.restore();
  }

}
function drawMeteors() { // from Bonkers Arena: warning ring + crosshair, then the rock streaks in from the top left
  for (const m of meteors) {
    if (m.t < 0) continue;
    const k = Math.min(1, m.t / METEOR_FALL);
    ctx.strokeStyle = `rgba(255,120,60,${.4 + .5 * Math.abs(Math.sin(time * 12))})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(m.x, m.y, METEOR_R * (1 - k * .3), 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(m.x - 12, m.y); ctx.lineTo(m.x + 12, m.y); ctx.moveTo(m.x, m.y - 12); ctx.lineTo(m.x, m.y + 12); ctx.stroke();
    ctx.fillStyle = 'rgba(255,90,40,.12)'; ctx.beginPath(); ctx.arc(m.x, m.y, METEOR_R * k, 0, 7); ctx.fill();
    const hx = m.x - 300 * (1 - k), hy = m.y - 440 * (1 - k);
    ctx.globalCompositeOperation = 'lighter';
    const tg = ctx.createLinearGradient(hx, hy, hx - 90, hy - 135); tg.addColorStop(0, 'rgba(255,200,90,.9)'); tg.addColorStop(1, 'rgba(255,60,20,0)');
    ctx.strokeStyle = tg; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - 90, hy - 135); ctx.stroke();
    drawGlow(hx, hy, 26, '#ff8a3b', 1); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffe2b0'; ctx.beginPath(); ctx.arc(hx, hy, 10, 0, 7); ctx.fill();
  }
}
function drawShells() {
  for (const sh of shells) { drawGlow(sh.x, sh.y, 26, HAZ, .9); ctx.fillStyle = HAZ; ctx.beginPath(); ctx.arc(sh.x, sh.y, 7, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sh.x, sh.y, 3.5, 0, 7); ctx.fill(); }
}
function drawProps(s, th) {
  // bumpers: concentric pink-and-white neon rings with an idle pulse (the shockwave on a hit comes from ring())
  for (const b of s.bumpers) {
    b.hit = Math.max(0, b.hit - .05); const r = b.r * (1 + b.hit * .25), pulse = .5 + .5 * Math.sin(time * 4 + b.x);
    drawGlow(b.x, b.y, r * (2.5 + pulse * .5), '#ff3b9a', .45 + pulse * .15 + b.hit * .4);
    ctx.fillStyle = '#1a0b2e'; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, 7); ctx.fill();
    for (const [k, col, w] of [[.92, '#ff3b9a', 4.5], [.66, '#ffffff', 3], [.42, '#ff3b9a', 3.5]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(b.x, b.y, r * k, 0, 7); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, r * .17, 0, 7); ctx.fill();
  }
  // spinning bars: metallic neon tubes, cyan to purple, with a dark pivot
  for (const b of s.bars) {
    const [ax, ay, bx, by] = barSeg(b), g = ctx.createLinearGradient(ax, ay, bx, by); g.addColorStop(0, '#38f3ff'); g.addColorStop(.5, '#7fb0ff'); g.addColorStop(1, '#b06bff');
    const nx = -(by - ay) / b.len, ny = (bx - ax) / b.len, tube = () => { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); };
    ctx.lineCap = 'round'; ctx.strokeStyle = g; ctx.globalAlpha = .25; ctx.lineWidth = 24; tube(); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.strokeStyle = '#10143a'; ctx.lineWidth = 13; tube(); ctx.stroke(); ctx.strokeStyle = g; ctx.lineWidth = 10; tube(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ax + nx * 2.5 + (bx - ax) * .06, ay + ny * 2.5 + (by - ay) * .06); ctx.lineTo(bx + nx * 2.5 - (bx - ax) * .06, by + ny * 2.5 - (by - ay) * .06); ctx.stroke();
    ctx.fillStyle = '#0b0b24'; ctx.beginPath(); ctx.arc(b.x, b.y, 7.5, 0, 7); ctx.fill(); ctx.strokeStyle = '#cfe6ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(b.x - 2, b.y - 2, 2, 0, 7); ctx.fill();
  }
  // ceiling spikes: translucent faceted crystals, rim colour at the root, accent colour at the glowing tip
  for (const c of s.crystals) {
    const l = c.x - c.w / 2, r = c.x + c.w / 2, top = CEIL - 20, g = ctx.createLinearGradient(0, c.y0 - 40, 0, c.y1); g.addColorStop(0, rgba(th.rim, .85)); g.addColorStop(1, rgba(th.glow, .9));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(l, top); ctx.lineTo(r, top); ctx.lineTo(r, c.y0); ctx.lineTo(c.x, c.y1); ctx.lineTo(l, c.y0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.moveTo(l, top); ctx.lineTo(c.x - c.w * .12, top); ctx.lineTo(c.x - c.w * .12, c.y0); ctx.lineTo(c.x, c.y1); ctx.lineTo(l, c.y0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(10,6,40,.28)'; ctx.beginPath(); ctx.moveTo(c.x + c.w * .2, top); ctx.lineTo(r, top); ctx.lineTo(r, c.y0); ctx.lineTo(c.x, c.y1); ctx.lineTo(c.x + c.w * .2, c.y0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(l, top); ctx.lineTo(l, c.y0); ctx.lineTo(c.x, c.y1); ctx.lineTo(r, c.y0); ctx.lineTo(r, top); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(c.x - c.w * .12, c.y0); ctx.lineTo(c.x, c.y1); ctx.lineTo(c.x + c.w * .2, c.y0); ctx.stroke();
    drawGlow(c.x, c.y1, 34, hex(th.glow), .6 + .2 * Math.sin(time * 3 + c.x)); drawGlow(c.x, c.y1, 12, '#ffffff', .8);
  }
  for (const b of s.ceilBars) {
    const [ax, ay, bx, by] = ceilSeg(b), mx = (ax + bx) / 2;
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]); ctx.beginPath(); ctx.moveTo(mx, CEIL - 20); ctx.lineTo(mx, ay); ctx.stroke(); ctx.setLineDash([]);
    ctx.lineCap = 'round'; ctx.strokeStyle = th.portal[0] + '44'; ctx.lineWidth = 24; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = th.portal[0]; ctx.lineWidth = 12; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ax + 8, ay - 3); ctx.lineTo(bx - 8, by - 3); ctx.stroke();
  }
  for (const t of s.stars) { if (!t.got) drawStar(t.x, t.y + Math.sin(time * 3 + t.x) * 4, 14); }
  for (const p of s.pickups) { if (!p.got) drawPickup(p); }
}
function drawPickup(p) {
  const y = p.y + Math.sin(time * 2.5 + p.x) * 5, col = p.kind === 'heart' ? '#ff6ad5' : POWERUPS[p.kind].color;
  drawGlow(p.x, y, 50, col, .6 + .2 * Math.sin(time * 4));
  if (p.kind === 'heart') {
    const hg = ctx.createRadialGradient(p.x - 5, y - 8, 2, p.x, y, 22); hg.addColorStop(0, '#ffc2dc'); hg.addColorStop(.5, '#ff4d94'); hg.addColorStop(1, '#c2185b'); drawGlow(p.x, y, 34, '#ff4d94', .5);
    ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(p.x, y + 14); ctx.bezierCurveTo(p.x - 22, y - 4, p.x - 10, y - 18, p.x, y - 8); ctx.bezierCurveTo(p.x + 10, y - 18, p.x + 22, y - 4, p.x, y + 14); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(p.x - 7, y - 7, 4, 2.5, -.6, 0, 7); ctx.fill(); return;
  }
  ctx.fillStyle = 'rgba(10,6,30,.85)'; ctx.beginPath(); ctx.arc(p.x, y, 18, 0, 7); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(p.x, y, 18, 0, 7); ctx.stroke();
  ctx.fillStyle = col; ctx.font = '22px "Lilita One", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const gl = POWERUPS[p.kind].glyph;
  if (p.kind === 'magnet') { ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(p.x, y - 2, 8, Math.PI, 0); ctx.moveTo(p.x - 8, y - 2); ctx.lineTo(p.x - 8, y + 7); ctx.moveTo(p.x + 8, y - 2); ctx.lineTo(p.x + 8, y + 7); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(p.x - 10.5, y + 4, 5, 4); ctx.fillRect(p.x + 5.5, y + 4, 5, 4); }
  else if (p.kind === 'long') { ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x - 11, y + 5); ctx.lineTo(p.x + 11, y - 5); ctx.stroke(); }
  else if (p.kind === 'rocket') { ctx.beginPath(); ctx.moveTo(p.x, y - 12); ctx.lineTo(p.x + 9, y + 8); ctx.lineTo(p.x, y + 3); ctx.lineTo(p.x - 9, y + 8); ctx.closePath(); ctx.fill(); }
  else ctx.fillText(gl, p.x, y + 1);
  ctx.textBaseline = 'alphabetic';
}
function drawStar(x, y, r) { // glossy golden star: warm rim, lighter bevel, soft bloom
  ctx.globalCompositeOperation = darkNow ? 'lighter' : 'source-over'; drawGlow(x, y, r * 2.6, '#ffb52e', .5); ctx.globalCompositeOperation = 'source-over'; // added light: stays golden on dark skies instead of turning olive
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(time * 2 + x) * .25);
  const pts = k => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = (i % 2 ? r * .5 : r) * k; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); };
  const g = ctx.createLinearGradient(0, -r, 0, r); g.addColorStop(0, '#fff3a0'); g.addColorStop(.5, '#ffd94a'); g.addColorStop(1, '#ff9a1f');
  ctx.lineJoin = 'round'; ctx.strokeStyle = '#ff8800'; ctx.lineWidth = 3.5; pts(1); ctx.stroke(); ctx.fillStyle = g; ctx.fill();
  ctx.fillStyle = 'rgba(255,250,200,.55)'; pts(.55); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.ellipse(-r * .22, -r * .32, r * .2, r * .1, -.5, 0, 7); ctx.fill();
  ctx.restore();
}
function drawGate(s, th) {
  if (s.passed) return;
  const x = s.ringX; s.gateHit = Math.max(0, (s.gateHit || 0) - .03);
  const a = Math.min(1, .6 + s.gateHit * .4), col = s.golden ? '#ffd21f' : th.portal[1];
  ctx.lineCap = 'round';
  for (const [y0, y1] of [[-200, s.ringY - RING_RY], [s.ringY + RING_RY, GROUND]]) {
    ctx.strokeStyle = col; ctx.globalAlpha = a * .3; ctx.lineWidth = 30 + s.gateHit * 14; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
    ctx.globalAlpha = a; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = a * .9; ctx.lineWidth = 3; ctx.setLineDash([10, 16]); ctx.lineDashOffset = -time * 60; ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
}
function drawVortex(s, th, front) { // three arcs of light orbiting the ring on a tilted path; the half behind the ring is drawn first
  if (s.passed) return;
  const cols = s.golden ? ['#fff3a0', '#ffd94a', '#ff9a1f'] : [th.portal[1], '#ffd94a', th.portal[0]];
  ctx.save(); ctx.translate(s.ringX, s.ringY); ctx.rotate(-.32); ctx.lineCap = 'round'; if (darkNow) ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const a0 = time * (1.3 + i * .35) + i * 2.1, rx = RING_RY * (1.22 + i * .16), ry = RING_RY * (.3 + i * .05);
    ctx.strokeStyle = cols[i];
    for (let k = 0; k < 10; k++) {
      const a = a0 + k * .2, m = ((a + .1) % 6.2832 + 6.2832) % 6.2832;
      if ((m < Math.PI) !== front) continue;
      ctx.globalAlpha = (k + 1) / 10 * .6; ctx.lineWidth = 1 + k * .22; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, a, a + .22); ctx.stroke();
    }
    const ae = a0 + 2.1; if ((((ae % 6.2832) + 6.2832) % 6.2832 < Math.PI) === front) { ctx.globalAlpha = .9; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(Math.cos(ae) * rx, Math.sin(ae) * ry, 2.2, 0, 7); ctx.fill(); }
  }
  ctx.restore(); ctx.globalAlpha = 1;
}
// ================= VISUAL MODULE: portal =================
// Four looks (blue, purple, prism, gold): metal-framed ring with crystal gems top and bottom, a spinning vortex inside,
// and chevrons pointing the way. The gems sit exactly on the collision rims; the ring is the collision ellipse.
const PORTAL_STYLE = {
  blue:   { a: '#38f3ff', b: '#1c6bff', c: '#e6fbff', bolts: true },
  purple: { a: '#e05bff', b: '#7a2cff', c: '#fbe6ff', bolts: false },
  prism:  { a: '#9fe8ff', b: '#ff8af0', c: '#ffffff', bolts: false, prism: true },
  gold:   { a: '#ffd23a', b: '#ff8a1f', c: '#fff6cf', bolts: true },
};
const portalStyle = s => PORTAL_STYLE[s.golden ? 'gold' : ['blue', 'purple', 'prism'][Math.floor(s.k / 3) % 3]];
const prismCol = (i, l = 70) => `hsl(${Math.round(time * 90 + i * 55) % 360},100%,${l}%)`;
function drawGem(x, y, r, st, i) {
  ctx.save(); ctx.translate(x, y);
  const col = st.prism ? prismCol(i) : st.a;
  ctx.fillStyle = '#2a2f55'; ctx.beginPath(); ctx.moveTo(0, -r * 1.5); ctx.lineTo(r * 1.05, 0); ctx.lineTo(0, r * 1.5); ctx.lineTo(-r * 1.05, 0); ctx.closePath(); ctx.fill(); // setting
  const g = ctx.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#ffffff'); g.addColorStop(.45, col); g.addColorStop(1, st.prism ? prismCol(i + 3, 45) : st.b);
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -r * 1.2); ctx.lineTo(r * .8, 0); ctx.lineTo(0, r * 1.2); ctx.lineTo(-r * .8, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.moveTo(0, -r * 1.2); ctx.lineTo(-r * .8, 0); ctx.lineTo(0, -r * .1); ctx.closePath(); ctx.fill(); // facet highlight
  ctx.restore();
}
function drawPortal(s, th, half) {
  const st = portalStyle(s), front = half === 'front', x = s.ringX, y = s.ringY, live = !s.passed, A = st.prism ? prismCol(0) : st.a, B = st.prism ? prismCol(2, 60) : st.b;
  const a0 = front ? -Math.PI / 2 : Math.PI / 2, a1 = a0 + Math.PI;
  if (!front) {
    if (live) {
      drawGlow(x, y, RING_RY * 2.4, st.prism ? '#c08cff' : st.a, .5 + .12 * Math.sin(time * 3));
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) { // speed streaks rushing through the ring
        const yy = y + (i / 11 - .5) * RING_RY * 1.7, sp = 300 + (i * 53) % 160, off = ((time * sp + i * 97) % 420) - 210, len = 50 + (i * 37) % 70;
        ctx.strokeStyle = st.prism ? prismCol(i) : i % 3 ? st.a : st.c; ctx.globalAlpha = .55 * (1 - Math.abs(off) / 210); ctx.lineWidth = 1.2 + (i % 3) * .7; ctx.beginPath(); ctx.moveTo(x + off - len, yy); ctx.lineTo(x + off, yy); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      // vortex: dark centre, three spiral arms turning
      ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, RING_RX * .86, RING_RY * .88, 0, 0, 7); ctx.clip();
      const vg = ctx.createRadialGradient(x, y, 2, x, y, RING_RY); vg.addColorStop(0, '#ffffff'); vg.addColorStop(.15, st.c); vg.addColorStop(.4, rgba(st.b, .95)); vg.addColorStop(.75, rgba('#0b0d26', .7)); vg.addColorStop(1, rgba(st.a, .8));
      ctx.fillStyle = vg; ctx.fillRect(x - RING_RX, y - RING_RY, RING_RX * 2, RING_RY * 2);
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'butt';
      for (let arm = 0; arm < 5; arm++) {
        ctx.strokeStyle = st.prism ? prismCol(arm * 2) : arm % 2 ? st.a : st.c;
        for (let k = 0; k < 30; k++) {
          const r0 = k / 30, r1 = (k + 1) / 30, ang = q => -time * 2.6 + arm * 1.2566 + q * 4.2;
          ctx.globalAlpha = .85 * r0; ctx.lineWidth = 1 + r0 * 5; ctx.beginPath();
          ctx.moveTo(x + Math.cos(ang(r0)) * RING_RX * .86 * r0, y + Math.sin(ang(r0)) * RING_RY * .88 * r0); ctx.lineTo(x + Math.cos(ang(r1)) * RING_RX * .86 * r1, y + Math.sin(ang(r1)) * RING_RY * .88 * r1); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.restore();
      drawGlow(x, y, 16, '#ffffff', .9);
    }
    if (st.prism && live) drawVortex(s, th, false);
  }
  // frame: dark metal band, neon inner and outer edges
  const fg = ctx.createLinearGradient(x - RING_RX, y - RING_RY, x + RING_RX, y + RING_RY); fg.addColorStop(0, '#6a7099'); fg.addColorStop(.5, '#262a48'); fg.addColorStop(1, '#4a5080');
  ctx.globalAlpha = live ? 1 : .45; ctx.lineCap = 'butt';
  if (live) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = A; ctx.globalAlpha = .3; ctx.lineWidth = 30; ctx.beginPath(); ctx.ellipse(x, y, RING_RX + 2, RING_RY + 2, 0, a0, a1); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; } // halo
  ctx.strokeStyle = fg; ctx.lineWidth = 16; ctx.beginPath(); ctx.ellipse(x, y, RING_RX + 2, RING_RY + 2, 0, a0, a1); ctx.stroke();
  ctx.strokeStyle = A; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.ellipse(x, y, RING_RX - 5, RING_RY - 5, 0, a0, a1); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(x, y, RING_RX - 5, RING_RY - 5, 0, a0, a1); ctx.stroke();
  ctx.strokeStyle = A; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(x, y, RING_RX + 10, RING_RY + 10, 0, a0, a1); ctx.stroke();
  ctx.globalAlpha = live ? 1 : .45;
  for (const t of [.55, 1.05, 2.1, 2.6, 3.7, 4.2, 5.25, 5.75]) { // metal plates riveted on the band
    const m = ((t - a0) % 6.2832 + 6.2832) % 6.2832; if (m > Math.PI) continue;
    const px = x + Math.cos(t) * (RING_RX + 2), py = y + Math.sin(t) * (RING_RY + 2);
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(Math.cos(t) * RING_RY, -Math.sin(t) * RING_RX));
    const pg = ctx.createLinearGradient(0, -12, 0, 12); pg.addColorStop(0, '#c8cff5'); pg.addColorStop(1, '#5a6090');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.roundRect(-8, -12, 16, 24, 3); ctx.fill(); ctx.strokeStyle = A; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = A; ctx.fillRect(-5, -1.5, 10, 3); ctx.restore();
  }
  ctx.globalAlpha = 1;
  if (!front) return;
  for (const [i, ry] of [[0, y - RING_RY], [1, y + RING_RY]]) { if (live) drawGlow(x, ry, RIM_R * 3.4, st.prism ? '#ffffff' : st.a, .8); drawGem(x, ry, RIM_R * 1.25, st, i); }
  if (!live) return;
  if (st.bolts) { // electric crackle around the frame
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = st.c; ctx.lineWidth = 1.4;
    for (let n = 0; n < 5; n++) {
      if (Math.random() < .3) continue;
      const t = Math.random() * 6.2832, sx = x + Math.cos(t) * (RING_RX + 6), sy = y + Math.sin(t) * (RING_RY + 6);
      ctx.beginPath(); ctx.moveTo(sx, sy); let cx = sx, cy = sy; for (let k = 0; k < 6; k++) { cx += Math.cos(t) * 11 + (Math.random() - .5) * 14; cy += Math.sin(t) * 9 + (Math.random() - .5) * 14; ctx.lineTo(cx, cy); } ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  // chevrons: three solid neon arrows, growing, with a pulse of light running through them
  ctx.lineJoin = 'miter'; ctx.miterLimit = 10;
  let cx = x + RING_RX + 26;
  for (let i = 0; i < 3; i++) {
    const h = RING_RY * (.42 + i * .07), w = h * .62, th2 = h * .42, pulse = Math.max(0, Math.sin(time * 5 - i * 1.1)), col = st.prism ? prismCol(i * 2) : st.a;
    const shape = () => { ctx.beginPath(); ctx.moveTo(cx, y - h); ctx.lineTo(cx + th2, y - h); ctx.lineTo(cx + th2 + w, y); ctx.lineTo(cx + th2, y + h); ctx.lineTo(cx, y + h); ctx.lineTo(cx + w, y); ctx.closePath(); };
    if (!darkNow) { ctx.strokeStyle = 'rgba(20,16,60,.55)'; ctx.lineWidth = 6; shape(); ctx.stroke(); }
    ctx.globalCompositeOperation = darkNow ? 'lighter' : 'source-over';
    ctx.strokeStyle = col; ctx.globalAlpha = .25 + pulse * .25; ctx.lineWidth = 12; shape(); ctx.stroke(); // glow
    const fg2 = ctx.createLinearGradient(cx, 0, cx + th2 + w, 0); fg2.addColorStop(0, rgba(st.prism ? '#ffffff' : st.b, .15)); fg2.addColorStop(1, rgba(st.prism ? '#ffffff' : st.a, .5 + pulse * .3));
    ctx.globalAlpha = 1; ctx.fillStyle = fg2; shape(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = col; ctx.lineWidth = 3; shape(); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = .6 + pulse * .4; ctx.lineWidth = 1.2; shape(); ctx.stroke();
    cx += th2 + w * .78;
  }
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 1;
  if (s.golden) { ctx.fillStyle = '#ffe14a'; ctx.font = '18px "Lilita One", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('3×', x, y - RING_RY - 26); }
  if (st.prism) drawVortex(s, th, true);
}
// ================= VISUAL MODULE: drawn lines (energy beam) =================
// Only a handful of lines exist at once, so a real shadowBlur bloom is affordable here (and nowhere else).
function lighten(col, t) { const m = /^hsl\((\d+),(\d+)%,(\d+)%\)$/.exec(col); return m ? `hsl(${m[1]},${m[2]}%,${Math.min(94, +m[3] + 30 * t)}%)` : mix(col, '#ffffff', t); }
function drawNeonLine(c, pts, id, w, pulse) {
  const L = LINES.find(l => l.id === id) || LINES[0], col = lineColor(id, time), core = L.core || lighten(col, .6);
  const [ax, ay] = pts[0], [bx, by] = pts[1], path = () => { c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); };
  c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col;
  c.globalAlpha = .16; c.lineWidth = w * 4.4 + pulse * 12; path(); c.stroke(); // wide soft glow
  c.globalAlpha = .32; c.lineWidth = w * 2.3 + pulse * 5; path(); c.stroke();
  c.globalAlpha = 1; c.lineWidth = w * 1.05; path(); c.stroke(); // body
  if (L.stripe) { // candy stripes
    const len = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(len / 18));
    c.strokeStyle = L.stripe; c.lineWidth = w * .8; c.lineCap = 'butt';
    for (let i = 0; i < n; i += 2) { const t0 = i / n, t1 = Math.min(1, (i + 1) / n); c.beginPath(); c.moveTo(ax + (bx - ax) * t0, ay + (by - ay) * t0); c.lineTo(ax + (bx - ax) * t1, ay + (by - ay) * t1); c.stroke(); }
    c.lineCap = 'round';
  } else { c.strokeStyle = core; c.lineWidth = w * .5; path(); c.stroke(); } // light core
  c.globalAlpha = 1;
}
function drawLines() {
  for (const l of lines) { l.pulse = Math.max(0, l.pulse - .04); drawNeonLine(ctx, [[l.ax, l.ay], [l.bx, l.by]], S.line, LINE_W, l.pulse); }
  if (drag) {
    const max = power.long > 0 ? LINE_LEN_LONG : LINE_LEN, len = Math.hypot(drag.bx - drag.ax, drag.by - drag.ay);
    ctx.globalAlpha = .8; ctx.setLineDash([12, 10]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(drag.ax, drag.ay); ctx.lineTo(drag.bx, drag.by); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    drawNeonLine(ctx, [[drag.ax, drag.ay], [drag.bx, drag.by]], S.line, LINE_W * .6, 0);
    const left = 1 - len / max;
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(drag.bx, drag.by, 20, 0, 7); ctx.stroke();
    ctx.strokeStyle = lineColor(S.line, time); ctx.beginPath(); ctx.arc(drag.bx, drag.by, 20, -Math.PI / 2, -Math.PI / 2 + left * 6.283); ctx.stroke();
  }
}
function drawTrail() { // tapering plasma ribbon behind the ball; additive on night worlds
  const sk = BALLS.find(b => b.id === S.ball) || BALLS[0], n = trail.length; if (n < 3) return;
  if (darkNow) ctx.globalCompositeOperation = 'lighter';
  for (const [col, wide, al] of [[sk.trail, .95, .5], ['#ffffff', .4, .4]]) {
    ctx.fillStyle = col;
    for (let i = 1; i < n; i++) {
      const a = trail[i - 1], b = trail[i], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, k = i / n, wa = R * wide * (i - 1) / n, wb = R * wide * k;
      ctx.globalAlpha = k * k * al; ctx.beginPath(); ctx.moveTo(a.x + nx * wa, a.y + ny * wa); ctx.lineTo(b.x + nx * wb, b.y + ny * wb); ctx.lineTo(b.x - nx * wb, b.y - ny * wb); ctx.lineTo(a.x - nx * wa, a.y - ny * wa); ctx.fill();
    }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
function drawPlayer() {
  const sk = BALLS.find(b => b.id === S.ball) || BALLS[0];
  if (darkNow) ctx.globalCompositeOperation = 'lighter'; drawGlow(ball.x, ball.y, R * 2.3, hex(mix(sk.trail, '#ffffff', .45)), .28); ctx.globalCompositeOperation = 'source-over'; // small light halo, never a dark smudge
  if (power.magnet > 0) { ctx.strokeStyle = POWERUPS.magnet.color; ctx.lineWidth = 2; ctx.globalAlpha = .5 + .3 * Math.sin(time * 8); ctx.beginPath(); ctx.arc(ball.x, ball.y, R + 7, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
  if (power.x2 > 0) drawGlow(ball.x, ball.y, R * 4.5, '#ffd21f', .35);
  if (combo >= 2 && mode === 'play') { ctx.strokeStyle = '#ffd21f'; ctx.lineWidth = 2.5; ctx.globalAlpha = .35 + .25 * Math.sin(time * 10); ctx.beginPath(); ctx.arc(ball.x, ball.y, R + 5 + Math.min(combo, 10), time * 4, time * 4 + 4.4); ctx.stroke(); ctx.globalAlpha = 1; }
  drawBall(ctx, ball.x, ball.y, R * (1 + (ball.sq || 0) * .2), ball.rot, S.ball, ball.vx, ball.vy);
  if (mode === 'play' && Math.random() < .6) particles.push({ x: ball.x + (Math.random() - .5) * R, y: ball.y + (Math.random() - .5) * R, vx: -ball.vx * .1, vy: -ball.vy * .1 - 20, life: .5, col: sk.trail, r: 1.5 + Math.random() * 2.5, g: 0 });
}
function drawArrow(th) {
  const pulse = Math.sin(time * 6) * 6, ang = Math.atan2(LAUNCH.y, LAUNCH.x);
  ctx.save(); ctx.translate(ball.x, ball.y); ctx.rotate(ang); ctx.translate(34 + pulse, 0);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const [w, col, a] of [[16, th.glow, .3], [7, '#ffffff', 1]]) { ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(62, 0); ctx.moveTo(44, -18); ctx.lineTo(66, 0); ctx.lineTo(44, 18); ctx.stroke(); }
  ctx.restore(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff';
  for (let i = 1; i < 14; i++) { const t = i * .07, x = ball.x + LAUNCH.x * t, y = ball.y + LAUNCH.y * t + GRAV * t * t / 2; ctx.globalAlpha = .6 * (1 - i / 14); ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}
function drawParticles() {
  if (darkNow) ctx.globalCompositeOperation = 'lighter'; // sparks, bursts and shockwaves add light on night worlds
  for (const r of rings) { ctx.globalAlpha = Math.max(0, r.life) * .8; ctx.strokeStyle = r.col; ctx.lineWidth = r.w * Math.max(.2, r.life); ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.stroke(); }
  for (const p of particles) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4)); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.font = '30px "Lilita One", sans-serif'; ctx.lineJoin = 'round';
  for (const f of floaters) { ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.5)); ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(20,8,50,.7)'; ctx.strokeText(f.txt, f.x, f.y); ctx.fillStyle = f.col; ctx.fillText(f.txt, f.x, f.y); }
  ctx.globalAlpha = 1;
}

// ================= menu attract mode =================
function setupAttract() {
  rng = mulberry(11); themeIdx = 0; fxInit();
  stages = [genStage(0, 0, 0)]; stages.push(nextStage(stages[0])); cur = 0;
  stages[0].bumpers = []; stages[0].crystals = []; stages[1].crystals = []; lines = []; particles = []; floaters = []; rings = []; shells = []; meteors = [];
  ball = { x: 120, y: 330, vx: 150, vy: -300, rot: 0 }; trail = []; camX = -60;
}
function updateAttract(dt) {
  const st = stages[cur];
  ball.vy += GRAV * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.rot += ball.vx * dt / R;
  const floor = Math.min(surfaceY(st, ball.x), surfaceY(stages[1], ball.x)) - 60;
  if (ball.y > floor && ball.vy > 0) { ball.vy = -420 - Math.random() * 120; sparks(ball.x, ball.y + R, lineColor(S.line, time), 6); lines = [{ ax: ball.x - 50, ay: ball.y + R + 4, bx: ball.x + 50, by: ball.y + R - 12, pulse: 1 }]; }
  trail.push({ x: ball.x, y: ball.y }); if (trail.length > 22) trail.shift();
  camX += ((ball.x - viewW * .4) - camX) * Math.min(1, dt * 2);
  if (ball.x > stages[1].ringX - 200) setupAttract();
}

// ================= loop =================
let lastT = performance.now();
function frame(t) {
  const rdt = Math.min(.05, (t - lastT) / 1000); lastT = t;
  if (!paused && !adActive) update(rdt);
  render();
  requestAnimationFrame(frame);
}
function update(rdt) {
  time += rdt; flash = Math.max(0, flash - rdt * 2);
  if (mode === 'menu') updateAttract(rdt);
  const dt = (drag && mode === 'play') ? rdt * SLOWMO : rdt;
  if (hitstop > 0) hitstop -= rdt; // a blink of freeze on a portal pass, so the hit lands
  else if (mode === 'play') {
    const n = Math.max(1, Math.ceil(Math.hypot(ball.vx, ball.vy) * dt / 4));
    for (let i = 0; i < n && mode === 'play'; i++) { const c = cur; step(dt / n); if (c !== cur) break; }
    if (mode === 'play') hazards(dt);
    ball.sq = Math.max(0, (ball.sq || 0) - rdt * 6);
    trail.push({ x: ball.x, y: ball.y }); while (trail.length > 18 + Math.min(combo, 8) * 2) trail.shift();
    if (ball.x > maxX) { maxX = ball.x; mission('dist', Math.floor(maxX / 10), true); }
    timeLeft -= rdt;
    let pwChanged = false;
    for (const k in power) { if (power[k] > 0) { power[k] -= rdt; pwChanged = true; } }
    if (pwChanged) hudPowers();
    if (timeLeft < 5 && Math.floor(timeLeft) !== tickT && timeLeft > 0) { tickT = Math.floor(timeLeft); sfx.tick(); }
    if (timeLeft <= 0) loseLife("TIME'S UP!");
    hud(); hudTime();
  }
  if (mode === 'dead') { deadT -= rdt; if (deadT <= 0) afterLife(); }
  for (const p of particles) { p.x += p.vx * rdt; p.y += p.vy * rdt; p.vy += p.g * rdt; p.life -= rdt * 1.3; }
  particles = particles.filter(p => p.life > 0); if (particles.length > 500) particles.splice(0, particles.length - 500);
  for (const f of floaters) { f.y -= 50 * rdt; f.life -= rdt; } floaters = floaters.filter(f => f.life > 0);
  for (const r of rings) { r.r += r.vr * rdt; r.vr *= 1 - Math.min(1, rdt * 3); r.life -= rdt * 2.2; } rings = rings.filter(r => r.life > 0);
  shake = Math.max(0, shake - rdt * 30);
  skyFade = Math.max(0, skyFade - rdt * 1.2);
  if (stages.length && mode !== 'menu') { // the world under the middle of the screen sets the sky
    const cx = camX + viewW * .5, st = stages.find(s => cx < s.ringX + 90) || stages[stages.length - 1], wi = Math.floor(st.k / 3) % THEMES.length;
    if (wi !== themeIdx) { themeIdx = wi; fxInit(); }
  }
  if (ball && (mode === 'play' || mode === 'ready')) { const st = stages[cur]; const target = Math.max(ball.x - viewW * camLead(.33), st.wall - 40); camX += (target - camX) * Math.min(1, rdt * 3.5); }
}

// ================= boot =================
let platformMuted = false;
const applyAudio = () => { audio.state.blocked = adActive || platformMuted; audio.apply(); };
Platform.hooks.adStart = () => { adActive = true; drag = null; applyAudio(); };
Platform.hooks.adEnd = () => { adActive = false; lastT = performance.now(); applyAudio(); };
Platform.hooks.audio = v => { platformMuted = !v; applyAudio(); };
if (cfg.debug) window.__setTheme = i => { themeIdx = i; fxInit(); };
if (cfg.debug) window.__start = k => { rng = mulberry(7); stages = [genStage(k, 0, 0)]; stages.push(nextStage(stages[0])); cur = 0; themeIdx = Math.floor(k / 3) % THEMES.length; fxInit(); spawn(); camX = ball.x - viewW * camLead(.25); };
if (cfg.debug) window.__g = () => ({ nLines: lines.length, shells: shells.length, ball, st: stages[cur], portals, mode, camX, camY, scale, lives, timeLeft, score, combo, power, themeIdx, coins: S.coins });
resize(); setupAttract(); refreshMenu();
requestAnimationFrame(frame);
Platform.init().then(() => {
  setMode('menu');
  if (!S.playerName) Platform.userName().then(n => { if (n && !S.playerName) { S.playerName = cleanName(n); save(); } });
  Platform.loadingDone();
});
})();
