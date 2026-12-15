"""Bot for Bubble Wrap: holds the mouse on the wrap and sweeps over it, spins the planet with the right
button and buys upgrades when they are affordable: only mouse input, never state edits.
The game is one minified module, so its sound functions are exposed as window.SND and logged for capture.py."""
import math, re
SOUNDS = ['Zx', 'Ud', 'Pa', '_n', 'Ua']      # pop, hit, boom, upgrade, fanfare

def _hook(route):
    r = route.fetch(); body = r.text()
    for f in SOUNDS:
        m = re.search(r'function ' + f + r'\(([^)]*)\)\{if\(!ne', body)
        assert m, 'sound function ' + f + ' moved: update the bot'
        args = ','.join(x.split('=')[0] for x in m.group(1).split(',') if x)
        cut = m.end() - len('if(!ne')
        body = body[:cut] + f"window.__alog&&window.__alog.push([performance.now(),'SND','{f}',[{args}]]);" + body[cut:]
    i = body.index('let ne=null')
    body = body[:i] + 'window.SND={unlock:()=>lp(),' + ','.join(f"{f}:(...a)=>{f}(...a)" for f in SOUNDS) + '};' + body[i:]
    route.fulfill(response=r, body=body)

ROUTES = {'**/play/bubble-wrap/': _hook}
AUDIO = ['SND']
AUDIO_UNLOCK = 'SND.unlock()'
_s = {'next_buy': 1.5, 'rot': None, 'down': False, 'next_rot': 5.0}

def prepare(page): page.wait_for_timeout(1200)

def start(page, vstep):
    vstep(20); page.click('#newBtn', force=True); vstep(45)
    page.wait_for_timeout(300)
    for i in range(15):                             # short warm-up off camera, so the clip starts on a full planet
        tick(page, i / 30); vstep()
    if _s['down']: page.mouse.up()
    if _s['rot'] is not None: page.mouse.up(button='right')
    _s.update({'next_buy': .6, 'rot': None, 'down': False, 'next_rot': 4.0, 'n': 0})

def tick(page, t):
    _s['n'] = _s.get('n', 0) + 1
    if _s['n'] % 3 == 0:                            # daily reward / how-to dialogs: close them like a player
        m = page.query_selector('#modal:not([hidden]) #mOk')
        if m and m.is_visible():
            if _s['down']: page.mouse.up(); _s['down'] = False
            m.click(force=True); return False
    cx, cy = 640, 300
    if _s['rot'] is not None:                       # right-drag: spin the planet to a fresh side
        k = _s['rot'] + 1
        page.mouse.move(cx + 150 - 22 * k, cy + 12 * math.sin(k / 3))
        _s['rot'] = k
        if k >= 14: page.mouse.up(button='right'); _s['rot'] = None
        return False
    if t >= _s['next_buy']:
        _s['next_buy'] = t + .9
        b = page.evaluate("""() => { const c = document.getElementById('cards').getBoundingClientRect();
          const e = [...document.querySelectorAll('#cards .buy:not([disabled])')].find(x => { const r = x.getBoundingClientRect();
            return r.width && r.left >= c.left && r.right <= c.right && !/ad|watch/i.test(x.innerText) && !x.classList.contains('off'); });
          if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]; }""")
        if b:
            if _s['down']: page.mouse.up(); _s['down'] = False
            page.mouse.click(*b); return True
    if t >= _s['next_rot']:
        _s['next_rot'] = t + 5
        if _s['down']: page.mouse.up(); _s['down'] = False
        page.mouse.move(cx + 150, cy); page.mouse.down(button='right'); _s['rot'] = 0
        return False
    r = 45 + 62 * (1 + math.sin(t * .9)) ; a = t * 2.4
    page.mouse.move(cx + r * math.cos(a), cy + r * .85 * math.sin(a))
    if not _s['down']: page.mouse.down(); _s['down'] = True
    return False
