"""Six Needed (YapCup cricket) bot, run on Marko's PC in the Playwright REPL (see README 'Indie games').
Batting: the timing ring only shows while the hud is 'tipped' (first balls for a new player), so every take
uses a FRESH browser context: Play a match -> Easy -> Day -> Play -> Skip. The ring is read from a small
screenshot of the pitch (white pixel count): it appears (>380) and shrinks; the shot key goes in when it drops
under ~230. K (air) at that timing gave a six twice. Bowling: .meter <i> is the green target, <u> the needle;
press the ball key again when the needle reaches the target."""
import io, random, time
from PIL import Image

def ringpx(pg):
    b = pg.screenshot(clip={'x': 540, 'y': 590, 'width': 360, 'height': 340}, type='jpeg', quality=50)
    im = Image.open(io.BytesIO(b)).convert('L').resize((90, 85))
    return sum(1 for v in im.get_flattened_data() if v > 235)

def bat(pg, balls, thr=230, air=0.4):
    n = 0; t0 = time.time()
    while n < balls and time.time() - t0 < balls * 12:
        if ringpx(pg) > 380:
            aim = random.choice([None, None, 'ArrowLeft', 'ArrowRight', 'ArrowUp'])
            if aim: pg.keyboard.down(aim)
            t1 = time.time()
            while time.time() - t1 < 1.5 and ringpx(pg) >= thr: pass
            time.sleep(random.uniform(0.0, 0.04))
            pg.keyboard.press('k' if random.random() < air else 'j')
            if aim: pg.keyboard.up(aim)
            time.sleep(2.5); n += 1

MJS = "()=>{const el=document.querySelector('.meter');return [el.classList.contains('on'), parseFloat(el.querySelector('i').style.left), parseFloat(el.querySelector('u').style.left)]}"
def bowl(pg, balls):
    for _ in range(balls):
        t = time.time()
        while pg.evaluate(MJS)[0] and time.time() - t < 10: time.sleep(0.2)
        time.sleep(random.uniform(1.2, 2.2))
        key = random.choice(['j', 'j', 'k', 'l', 'i']); pg.keyboard.press(key); t = time.time()
        while time.time() - t < 5:
            on, g, u = pg.evaluate(MJS)
            if on and u > 3 and g - u < random.uniform(2, 5): pg.keyboard.press(key); break
            time.sleep(0.01)
        time.sleep(random.uniform(4.5, 6))
