"""Bot for Bonkers Arena: steers with the mouse and clicks to dash, exactly like a player. It only reads the
game state: grows on cubes, lines rivals up with the edge, dashes them off, and stays away from the rim."""
from common import google_fonts, virtual_time

def _hook(route):
    r = route.fetch(); body = r.text(); k = "  // ---------- names ----------"
    assert k in body, 'game.js changed: update the bot'
    route.fulfill(response=r, body=body.replace(k, "  window.__X = c => eval(c);\n" + k, 1))

ROUTES = {'**/play/bonkers-arena/game.js': _hook,
          **google_fonts({'Chakra Petch': ['500', '700', '700-italic'], 'Rajdhani': ['600', '700']})}
AUDIO = ['Audio2']
AUDIO_UNLOCK = "(window.requestAnimationFrame = () => 0, Audio2.init(), Audio2.startMusic(), Audio2.setSong('battle'), Audio2.setHostMute(false))"
VIEW = (1080, 850)

PLAN = r"""(() => { if (mode !== 'level' || !L) return {m: mode, perk: !$('perks').hidden, over: !$('result').hidden};
 const w = L.w, b = L.me, out = {m: 'level', kos: run.kos, wave: run.wave, cd: L.cd, perk: !$('perks').hidden, over: !$('result').hidden};
 if (!b.alive || b.falling) return out;
 const h = w.lv.hole || 0, look = .42, fx = b.x + b.vx*look, fy = b.y + b.vy*look, dc = Math.hypot(fx, fy), dn = Math.hypot(b.x, b.y);
 let a = null, dash = false; const edge = w.R - dn - b.r;
 if (dc > w.R - b.r - 70) a = Math.atan2(-fy, -fx); else if (h && dc < h + b.r + 45) a = Math.atan2(fy, fx);
 if (a !== null) { if (edge < 18 && b.dashCd === 0) dash = Math.cos(a - b.face) > .7; }
 else { let best = null, bs = 1e9;
  for (const o of w.balls) { if (o === b || !o.alive || o.falling) continue;
   const px = o.x + o.vx*.15, py = o.y + o.vy*.15, d = Math.hypot(px - b.x, py - b.y), od = Math.hypot(o.x, o.y) || 1, out1 = ((px - b.x)*o.x + (py - b.y)*o.y)/(d*od);
   const s = d - 210*(od/w.R)*Math.max(0, out1) + (o.r > b.r*1.25 ? 170 : 0); if (s < bs) { bs = s; best = {px, py, d, out1, od, o}; } }
  let pu = null, pd = 260; for (const p of w.powerups) { const d = Math.hypot(p.x - b.x, p.y - b.y); if (d < pd) { pd = d; pu = p; } }
  if (pu && (!best || best.d > 130)) a = Math.atan2(pu.y - b.y, pu.x - b.x);
  else if (best) { const o = best.o, k = best.out1 > .35 ? 0 : Math.min(90, best.d*.5);  // come in from the middle so the hit sends them out
   a = Math.atan2(best.py - o.y/best.od*k - b.y, best.px - o.x/best.od*k - b.x);
   if (best.d < b.r + o.r + 120 && best.out1 > .25 && b.dashCd === 0 && Math.cos(Math.atan2(best.py - b.y, best.px - b.x) - b.face) > .9) { a = Math.atan2(best.py - b.y, best.px - b.x); dash = true; } } }
 const [sx, sy] = toScreen(b.x, b.y); return {...out, x: sx + Math.cos(a || 0)*150, y: sy + Math.sin(a || 0)*150, dash}; })()"""
_s = {'kos': 0, 'x': 540, 'y': 425}

def prepare(page):
    page.wait_for_selector('#playBtn', timeout=20000)
    virtual_time(page)

def start(page, vstep):
    vstep(5); page.fill('#nameInput', 'YOU'); page.click('#playBtn', force=True)
    for i in range(75): tick(page, 0); vstep()          # the 3-2-1 countdown happens off camera

def tick(page, t):
    s = page.evaluate('c => window.__X(c)', PLAN)
    if s.get('perk'): p = page.query_selector('#perk-1'); p and p.click(force=True); return False
    if s.get('over'): b = page.query_selector('#resRetry'); b and b.click(force=True); return False
    if 'x' in s:
        _s['x'] += (s['x'] - _s['x']) * .55; _s['y'] += (s['y'] - _s['y']) * .55
        page.mouse.move(_s['x'], _s['y'])
        if s['dash']: page.mouse.click(_s['x'], _s['y'])
    hl = s.get('kos', 0) > _s['kos']; _s['kos'] = max(_s['kos'], s.get('kos', 0))
    if hl: print(f'KO at {t:.1f}s wave {s.get("wave")}', flush=True)
    return hl
