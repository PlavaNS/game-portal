# Runs on Marko's PC. Headless Chrome gives movementX=0 to synthetic mouse moves, so the bot plays in the game's Phone mode:
# look = CDP touch drag on the right half, walk = WASD keys, fire/build = touch taps on the on-screen buttons.
import random, time
# Warehouse (project-12x.netlify.app) bot: real keyboard + mouse. Walks the aisles with WASD,
# looks around with relative mouse moves, shoots with clicks, builds with key 2 + click.

def look(pg, dx, dy=0, steps=12):
    x, y = 540, 360
    for i in range(steps):
        x += dx / steps; y += dy / steps
        pg.mouse.move(x, y)
        time.sleep(0.02)
    pg.mouse.move(540, 360)

def walk(pg, keys, secs, turn=0):
    for k in keys: pg.keyboard.down(k)
    t = time.time()
    while time.time() - t < secs:
        if turn: look(pg, turn * random.uniform(0.6, 1.4), random.uniform(-4, 4), 6)
        time.sleep(0.15)
    for k in keys: pg.keyboard.up(k)

def shoot(pg, n=3):
    for _ in range(n):
        pg.mouse.down(); time.sleep(0.06); pg.mouse.up(); time.sleep(random.uniform(0.25, 0.5))

def play(pg, secs, mark=None):
    t0 = time.time(); i = 0
    while time.time() - t0 < secs:
        r = i % 6
        if r == 0: walk(pg, ['w'], random.uniform(2.0, 3.5), turn=random.choice([-25, 25])); mark and mark('walk')
        elif r == 1: look(pg, random.choice([-300, 300]), random.uniform(-30, 30), 20); time.sleep(0.6); mark and mark('look')
        elif r == 2: shoot(pg, random.randint(2, 4)); mark and mark('shoot')
        elif r == 3: walk(pg, ['w', random.choice(['a', 'd'])], random.uniform(1.5, 2.5)); mark and mark('strafe')
        elif r == 4:
            pg.keyboard.press('2'); time.sleep(0.8); pg.mouse.down(); time.sleep(0.08); pg.mouse.up(); time.sleep(1.2)
            pg.keyboard.press('1'); time.sleep(0.5); mark and mark('build')
        else: pg.keyboard.press('r'); time.sleep(1.5); mark and mark('reload')
        i += 1


# Phone mode: look by dragging a finger on the right half (CDP touch events = real touch input)
def tlook(cdp, dx, dy=0, steps=14, x0=700, y0=330, tid=1):
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0, 'id': tid}]})
    for i in range(1, steps + 1):
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x0 + dx * i / steps, 'y': y0 + dy * i / steps, 'id': tid}]})
        time.sleep(0.022)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})

def ttap(cdp, x, y):
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': 2}]})
    time.sleep(0.07)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})


def kwalk(pg, cdp, keys, secs, turn=0):
    for k in keys: pg.keyboard.down(k)
    t = time.time()
    while time.time() - t < secs:
        if turn: tlook(cdp, turn * random.uniform(0.7, 1.3), random.uniform(-3, 3), 5)
        else: time.sleep(0.15)
    for k in keys: pg.keyboard.up(k)

def play_phone(pg, cdp, secs, mark=None):
    FIRE, BUILD, PISTOL = (1011, 630), (538, 684), (462, 684)
    t0 = time.time(); i = 0
    while time.time() - t0 < secs:
        r = i % 7
        if r == 0: kwalk(pg, cdp, ['w'], random.uniform(2.5, 4.0), turn=random.choice([-8, 8])); mark and mark('walk')
        elif r == 1: tlook(cdp, random.choice([-320, 320]), random.uniform(-20, 20), 22); time.sleep(0.5); mark and mark('look')
        elif r == 2:
            for _ in range(random.randint(3, 5)): ttap(cdp, *FIRE); time.sleep(random.uniform(0.25, 0.45))
            mark and mark('shoot')
        elif r == 3: kwalk(pg, cdp, ['w', random.choice(['a', 'd'])], random.uniform(1.5, 2.5)); mark and mark('strafe')
        elif r == 4:
            ttap(cdp, *BUILD); time.sleep(1.0); tlook(cdp, 0, 40, 8); time.sleep(0.6)
            ttap(cdp, *FIRE); time.sleep(1.0); ttap(cdp, *FIRE); time.sleep(1.0)
            ttap(cdp, *PISTOL); tlook(cdp, 0, -40, 8); time.sleep(0.5); mark and mark('build')
        elif r == 5: pg.keyboard.press('Space'); time.sleep(0.8); kwalk(pg, cdp, ['w', 'Shift'], 2.0); mark and mark('run')
        else: tlook(cdp, random.choice([-500, 500]), 0, 26); time.sleep(0.4); mark and mark('turn')
        i += 1
