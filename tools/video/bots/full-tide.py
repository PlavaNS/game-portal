"""Full Tide (YapCup) bot, run on Marko's PC in the Playwright REPL (see README 'Indie games').
Real keyboard input only. Steers by reading the 2D minimap canvas (canvas.map, 300x300): the yellow arrow is
our rider, the yellow dash at (243,161) is the finish line, white pixels are the course corridor.
Works well for ~25-30 s from the start (start line, riders, buoys, ramps); after that it can lose the course.
Picture 'Best' + third-person camera (localStorage full-tide.cam=1); canvas capture gives ~700x500 at ~28 fps."""
import math, random, time
MAPJS = """()=>{const c=document.querySelector('canvas.map');const d=c.getContext('2d').getImageData(0,0,300,300).data;const Y=[],W=[];
 for(let y=0;y<300;y++)for(let x=0;x<300;x++){const i=(y*300+x)*4; if(d[i+3]<150)continue; const r=d[i],g=d[i+1],b=d[i+2];
  if(r>200&&g>170&&b<80) Y.push([x,y]); else if(r>200&&g>200&&b>200&&(x%2==0)&&(y%2==0)) W.push([x,y]);}
 return {y:Y,w:W}}"""
FIN = (243, 161)

def clusters(pts):
    S = set(map(tuple, pts)); out = []
    while S:
        st = [S.pop()]; comp = []
        while st:
            p = st.pop(); comp.append(p)
            for dx in (-2, -1, 0, 1, 2):
                for dy in (-2, -1, 0, 1, 2):
                    q = (p[0] + dx, p[1] + dy)
                    if q in S: S.remove(q); st.append(q)
        out.append(comp)
    return out

def state(pg):
    s = pg.evaluate(MAPJS); cs = [c for c in clusters(s['y']) if len(c) > 6]
    cents = [(sum(p[0] for p in c) / len(c), sum(p[1] for p in c) / len(c), len(c)) for c in cs]
    cand = [c for c in cents if math.hypot(c[0] - FIN[0], c[1] - FIN[1]) >= 16]
    p = list(max(cand, key=lambda c: c[2])[:2]) if cand else None
    return {'p': p, 'w': s['w']}

def drive(pg, secs):
    hist = []; steer = None; t0 = time.time(); last_trick = 0
    while time.time() - t0 < secs:
        s = state(pg); p = s['p']
        if p is None: time.sleep(0.15); continue
        hist.append((time.time(), p)); hist = [h for h in hist if time.time() - h[0] < 0.8]
        if len(hist) < 3 or math.hypot(p[0] - hist[0][1][0], p[1] - hist[0][1][1]) < 1.0: time.sleep(0.12); continue
        ha = math.atan2(p[1] - hist[0][1][1], p[0] - hist[0][1][0]); best = None
        for x, y in s['w']:
            dx, dy = x - p[0], y - p[1]; r = math.hypot(dx, dy)
            if 14 < r < 30:
                da = (math.atan2(dy, dx) - ha + math.pi) % (2 * math.pi) - math.pi
                if abs(da) < 1.3 and (best is None or abs(da) < abs(best)): best = da
        want = None
        if best is not None:
            best += random.uniform(-0.08, 0.08)   # a human never holds a perfect line
            want = 'd' if best > 0.12 else ('a' if best < -0.12 else None)
        if want != steer:
            if steer: pg.keyboard.up(steer)
            if want: pg.keyboard.down(want)
            steer = want
        if time.time() - last_trick > random.uniform(6, 11):
            last_trick = time.time()
            if random.random() < 0.5: pg.keyboard.press('Space'); time.sleep(0.35); pg.keyboard.press('Space')
            else: pg.keyboard.down('Shift'); time.sleep(random.uniform(0.8, 1.5)); pg.keyboard.up('Shift')
        if random.random() < 0.05: pg.keyboard.press('f')
        time.sleep(random.uniform(0.08, 0.16))
    if steer: pg.keyboard.up(steer)
