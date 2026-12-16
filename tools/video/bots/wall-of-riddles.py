"""Bot for Wall of Riddles: opens two green chests and lays the film on the flags, with a visible mouse pointer.
Only clicks and drags, like a player; every wait happens on the virtual clock."""
from common import OFFLINE_AUDIO, google_fonts, show_cursor, virtual_time

ROUTES = google_fonts({'Fredoka': ['400', '500', '600', '700'], 'Nunito': ['500', '600', '700', '800', '900']})
VIEW = (1080, 850)
_s = {'x': 560.0, 'y': 500.0, 'plan': None, 'hl': False}

def prepare(page):
    virtual_time(page); show_cursor(page)

def start(page, vstep):
    page.click('#startBtn', force=True); vstep(30)
    page.mouse.move(_s['x'], _s['y']); _s['plan'] = _play(page)

def _center(page, sel, n=0):
    b = page.locator(sel).nth(n).bounding_box()
    return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2

def _move(page, to, frames):                       # eased hand movement, one step per frame
    x0, y0 = _s['x'], _s['y']
    for i in range(1, frames + 1):
        k = i / frames; k = k * k * (3 - 2 * k)
        _s['x'], _s['y'] = x0 + (to[0] - x0) * k, y0 + (to[1] - y0) * k
        page.mouse.move(_s['x'], _s['y']); yield

def _wait(n):
    for _ in range(n): yield

def _click(page): page.mouse.down(); page.mouse.up()

def _dial(page, turns, gap=4):                     # turns: clicks per dial, + = up, - = down
    for i, n in enumerate(turns):
        if not n: continue
        yield from _move(page, _center(page, f'#sheet .dial:nth-child({i + 1}) button', 0 if n > 0 else 1), 7)
        for _ in range(abs(n)): _click(page); yield from _wait(gap)

def _open(page, pid, frames=14):
    yield from _move(page, _center(page, f'.tile[data-drop="{pid}"], [data-drop="{pid}"]'), frames); _click(page); yield from _wait(8)

def _close(page):
    yield from _move(page, _center(page, '#sheet .close'), 10); _click(page); yield from _wait(8)

def _play(page):
    yield from _wait(12)
    yield from _open(page, 'clock')
    clock = page.locator('#sheet svg[viewBox="0 0 200 200"]').first.bounding_box()
    at = lambda fx, fy: (clock['x'] + clock['width'] * fx, clock['y'] + clock['height'] * fy)
    for p in (at(.84, .5), at(.68, .81), at(.32, .81)): yield from _move(page, p, 12); yield from _wait(9)   # reads the hands
    yield from _dial(page, [1, 5, 2, 5, -3]); _s['hl'] = True; yield from _wait(70)
    yield from _close(page)
    yield from _open(page, 'xo')
    yield from _wait(24)
    yield from _dial(page, [-4, 2, -1]); _s['hl'] = True; yield from _wait(62)
    yield from _close(page)
    yield from _move(page, _center(page, '#inv [data-item="folija"], #inv .item'), 14); page.mouse.down(); yield from _wait(4)
    yield from _move(page, _center(page, '[data-drop="flags"]'), 24); page.mouse.up(); yield from _wait(50)
    yield from _move(page, _center(page, '#sheet #fw'), 14); yield from _wait(20)
    yield from _dial(page, [7, -12, 2, -7], 3); _s['hl'] = True; yield from _wait(200)

def tick(page, t):
    _s['hl'] = False
    try: next(_s['plan'])
    except StopIteration: pass
    if _s['hl']: print(f'chest opened at {t:.1f}s', flush=True)
    return _s['hl']
