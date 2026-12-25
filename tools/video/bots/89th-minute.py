"""89th Minute (YapCup football) bot, run on Marko's PC in the Playwright REPL (see README 'Indie games').
Kick-off -> 3 min -> Easy -> Day. Reads the radar canvas (canvas.radar): white = ball / controlled player,
blue = our team. Our keeper side gives the attacking direction (teams swap at half time!). Runs with the ball
toward the far goal, sprints, shoots (hold K) inside the last fifth near the middle. Wide camera: crop tight
(about 560x530 around the centre) for the Short. The 'Today's moment' corners end within seconds of Play."""
import random, time
RJS = """()=>{const c=document.querySelector('canvas.radar');const W=c.width,H=c.height;const d=c.getContext('2d').getImageData(0,0,W,H).data;
 let sx=0,sy=0,n=0,bmax=0,bmin=W;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4;if(d[i+3]<200)continue;
 if(d[i]>220&&d[i+1]>220&&d[i+2]>220&&x>3&&x<W-4&&y>3&&y<H-4){sx+=x;sy+=y;n++}
 else if(d[i]<40&&d[i+1]>80&&d[i+1]<140&&d[i+2]>170){bmax=Math.max(bmax,x);bmin=Math.min(bmin,x)}}
 return n?[sx/n,sy/n,W,H,(W-bmax)<(bmin)?-1:1]:null}"""

def setkeys(pg, want, cur):
    for k in cur - want: pg.keyboard.up(k)
    for k in want - cur: pg.keyboard.down(k)
    return want

def play(pg, secs):
    cur = set(); t0 = time.time(); last_shot = 0
    while time.time() - t0 < secs:
        r = pg.evaluate(RJS)
        if not r: time.sleep(0.1); continue
        x, y, W, H, dirn = r
        if dirn < 0: x = W - x
        fwd = 'ArrowRight' if dirn > 0 else 'ArrowLeft'; want = {fwd}; dy = H / 2 - y
        if x > W * 0.55 and abs(dy) > H * 0.12: want.add('ArrowDown' if dy > 0 else 'ArrowUp')
        if random.random() < 0.25 or x > W * 0.6: want.add('Shift')
        if x > W * 0.80 and abs(dy) < H * 0.28 and time.time() - last_shot > 2.5:
            cur = setkeys(pg, want - {'Shift'}, cur)
            pg.keyboard.down('k'); time.sleep(random.uniform(0.3, 0.6)); pg.keyboard.up('k'); last_shot = time.time()
        elif random.random() < 0.04:
            pg.keyboard.press(random.choice(['j', 'j', 'l', 'Space']))
        cur = setkeys(pg, want, cur)
        time.sleep(random.uniform(0.12, 0.25))
    setkeys(pg, set(), cur)
