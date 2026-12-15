"""Bot for Forever Dunk: draws lines with the mouse, exactly like a player, to bounce the ball into the hoops.
The line is chosen by simulating the ball (same gravity/drag/bounce as world.js) against candidate ramps.
Contract: see ball-ball-away.py / capture.py."""
import json
ROUTES = {}
AUDIO = ['sfx', 'music']
AUDIO_UNLOCK = '(sfx.unlock(), music.start())'

PLAN = r"""() => { const S = window.__fd.S; const b = S.balls[0];
 if (S.mode !== 'play' || !b) return {m: S.mode, b: S.baskets};
 const h = S.hoops.find(h => h.screen === b.screen); const out = {m: S.mode, b: S.baskets, t: S.time, wait: S.waitingRelease, lost: !h};
 if (!h || b.scoredScreen === b.screen) return out;
 const top = S.camY + 5; if (S.camT < 1 && !S.waitingRelease) return out;
 const G = GRAVITY, DR = DRAG, R = b.r, th = LINE_TH, dt = 1/240, hw = HALF_W, delay = 5/30;
 const step = s => { s.vy -= G*dt; const d = 1/(1+DR*dt); s.vx *= d; s.vy *= d; s.x += s.vx*dt; s.y += s.vy*dt;
   if (s.x < -hw+R) { s.x = -hw+R; if (s.vx<0) s.vx *= -.7; } if (s.x > hw-R) { s.x = hw-R; if (s.vx>0) s.vx *= -.7; } };
 const obs = S.obstacles.filter(o => o.screen === b.screen && !o.pickup);
 const rim = RIM_X*h.k, rr = RIM_R*h.k;
 // free flight from now
 const path = []; let s = {x:b.x,y:b.y,vx:b.vx,vy:b.vy};
 for (let t = 0; t < 1.3; t += dt) { const py = s.y; step(s); path.push({t, ...s});
   if (py > h.y && s.y <= h.y && Math.abs(s.x-h.x) < rim-R*.9) return {...out, ok: true}; if (s.y < S.camY-4.3) break; }
 let best = null;
 for (let i = Math.round(delay/dt); i < path.length; i += 10) { const p = path[i];
  for (let a = -64; a <= 64; a += 4) { const A = a*Math.PI/180, nx = -Math.sin(A), ny = Math.cos(A);
   const vn = p.vx*nx + p.vy*ny; if (vn > -.7) continue;
   const L = .8, cx = p.x - nx*(R+th), cy = p.y - ny*(R+th), tx = Math.cos(A), ty = Math.sin(A);
   if (cy < S.camY-4.6) continue;
   if (Math.hypot(cx-h.x, cy-h.y) < 1.5) continue;
   const vt = p.vx*tx + p.vy*ty, va = -vn*.55, vl = vt - Math.sign(vt)*Math.min(Math.abs(vt), .8*(-vn)*.35);
   const q = {x:p.x, y:p.y, vx: nx*va + tx*vl, vy: ny*va + ty*vl}; let hit = 0, dx = 9, touch = false;
   for (let k = 0; k < 400; k++) { const py = q.y; step(q);
     const ux=q.x-cx, uy=q.y-cy, al=Math.max(-L,Math.min(L,ux*tx+uy*ty)); if (k>8 && Math.hypot(ux-al*tx,uy-al*ty)<R+th) { touch = true; break; }
     if (q.y > top-R) { touch = true; break; }
     for (const r of [-1,1]) if (Math.hypot(q.x-h.x-r*rim, q.y-h.y) < R+rr) touch = true;
     if (obs.some(o => Math.hypot(q.x-o.x,q.y-o.y) < R+(o.ext||.6))) touch = true;
     if (touch) break;
     if (py > h.y && q.y <= h.y) { dx = Math.abs(q.x-h.x); hit = 1; break; }
     if (q.y < S.camY-5) break; }
   const cost = hit && dx < rim-R ? dx : 50 + Math.hypot(q.x-h.x, q.y-h.y) + (b.y < h.y+1 ? -p.y*.0 - (ny*va+ty*vl)*2 : 0);
   if (!best || cost < best.cost) best = {cost, t:p.t, ax:cx-tx*L, ay:cy-ty*L, bx:cx+tx*L, by:cy+ty*L};
  } }
 if (!best) return out;
 const r = document.getElementById('game').getBoundingClientRect(), X = x => r.left+(x+hw)/VIEW_W*r.width, Y = y => r.top+(S.camY+5-y)/10*r.height;
 return {...out, plan: [X(best.ax),Y(best.ay),X(best.bx),Y(best.by)], cost: best.cost, tc: best.t}; }"""

_s = {'b': 0, 'draw': None, 'cool': 0}

def prepare(page):
    page.evaluate("""() => localStorage.setItem('foreverDunk.v1', JSON.stringify({tutorialDone:true, ballSet:2, sound:true, music:true,
      giftDate:new Date().toISOString().slice(0,10)}))""")
    page.reload(wait_until='load')
    page.wait_for_timeout(800)

def start(page, vstep):
    for _ in range(20):
        vstep(3); page.wait_for_timeout(60)
        if page.evaluate("window.__fd && window.__fd.S.mode==='menu'"): break
    page.click('#btnPlay', force=True)
    vstep(12)

def tick(page, t):
    if _s['draw']:                                   # finish the stroke over a few frames, like a hand would
        (ax, ay, bx, by), k = _s['draw']
        k += 1
        page.mouse.move(ax + (bx - ax) * k / 3, ay + (by - ay) * k / 3)
        if k >= 3: page.mouse.up(); _s['draw'] = None; _s['cool'] = t + .12
        else: _s['draw'] = ((ax, ay, bx, by), k)
        return False
    st = page.evaluate(PLAN)
    hl = st.get('b', 0) > _s['b']; _s['b'] = max(_s['b'], st.get('b', 0))
    if st['m'] in ('over', 'continue'):
        page.evaluate("1")
        for q in ('#btnNoThanks', '#btnAgain'):
            e = page.query_selector(q)
            if e and e.is_visible(): e.click(force=True); _s['b'] = 0; break
        return hl
    if st.get('plan') and t >= _s['cool'] and (st['cost'] < .42 or st['tc'] < .24 or st.get('wait')):
        ax, ay, bx, by = st['plan']
        page.mouse.move(ax, ay); page.mouse.down(); _s['draw'] = ((ax, ay, bx, by), 0)
    return hl
