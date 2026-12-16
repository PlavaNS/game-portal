"""Bot for Balls of Glory (web build in the repo PlavaNS/balls-of-glory-showcase, cloned next to this one).
Plays with the mouse the way desktop players do: a quick click on a hole sends the nearest ball there.
BOG_SKIN picks the skin (change it every clip); the world, music and commentator lines are random every run."""
import json, math, os, time
from common import OFFLINE_AUDIO, virtual_time

ROOT = os.path.abspath('../balls-of-glory-showcase/public')
VIEW = (1080, 850)
ARGS = ['--enable-unsafe-swiftshader', '--use-gl=swiftshader']
SKIN = os.environ.get('BOG_SKIN', 'duck')
DAY = int(time.time() // 86400)
SAVE = {'best': 12, 'bank': 300, 'skin': SKIN, 'owned': ['classic', SKIN], 'name': 'Player', 'sayAs': 'Player', 'tutDone': True, 'games': 40,
        'hatPicked': True, 'remindAsked': True, 'ver': '2.2', 'stDay': DAY, 'streak': 3, 'lastDaily': DAY}

def _page(route):
    r = route.fetch(); body = r.text(); i = body.rindex('})();')
    route.fulfill(response=r, body=body[:i] + 'window.__X = c => eval(c);\n' + body[i:])

ROUTES = {lambda u: not u.startswith(('http://127.0.0.1', 'data:', 'blob:')): lambda r: r.abort(),      # no scores, ads or analytics from a recording
          '**/play/balls-of-glory/': _page}

STATE = r"""(() => { const w = G.wall; return {talk: performance.now() / 1000 < Math.max(voiceUntil, comUntil), st: G.state, score: G.score, combo: G.combo || 0, pz: !!G.pz, game: !!(w && w.game), intro: !!G.intro, over: !$('over').hidden, R,
  z: w ? w.z : null, ph: w && w.phase, n: w ? (w.__n = w.__n || (window.__wn = (window.__wn || 0) + 1)) : 0, theme: (typeof THEMES !== 'undefined' && G.themeOrder) ? THEMES[G.themeOrder[(G.level - 1) % G.themeOrder.length]].name : '',
  t: w && w.targets ? w.targets.map(p => [p.x, p.y]) : null, pin: balls.map(b => b.pin && [b.pin.x, b.pin.y]), b: balls.map(b => [b.pos.x, b.pos.y])}; })()"""
META = {'talk': []}        # seconds when somebody is speaking: compose.py never ends a clip inside a sentence
_s = {'score': 0, 'cool': 0, 'theme': ''}

def prepare(page):
    page.evaluate('s => localStorage.setItem("bog2-save", s)', json.dumps(SAVE)); page.reload(wait_until='load')
    page.wait_for_timeout(6000); virtual_time(page)

def start(page, vstep):
    for _ in range(12):                                  # worlds named after somebody else's brand never go into our videos
        if 'lego' not in page.evaluate('c => window.__X(c)', STATE)['theme'].lower(): break
        prepare(page)
    vstep(10); page.keyboard.press('Space')
    for _ in range(40):                                  # 3-2-1 off camera
        vstep(6); page.wait_for_timeout(60)
        if not page.evaluate('c => window.__X(c)', STATE)['intro']: break

def tick(page, t):
    s = page.evaluate('c => window.__X(c)', STATE)
    if s['talk']: META['talk'].append(round(t, 2))
    if s['theme'] != _s['theme']: _s['theme'] = s['theme']; print(f'{t:.1f}s world: {s["theme"]}', flush=True)
    assert 'lego' not in s['theme'].lower(), 'brand world: run again'
    if s['st'] in ('over', 'menu') or s['over']: page.keyboard.press('Space'); return False
    if t >= _s['cool']:
        if s['pz'] or s['game']:                         # mini game wall: tap like a player would
            _s['cool'] = t + .5; page.mouse.click(540 + 220 * math.sin(t * 3), 500 + 120 * math.cos(t * 2)); 
        elif s['st'] == 'play' and s['t'] and s['ph'] == 'approach' and s['z'] < 11:
            for i in (0, 1):
                x, y = s['t'][i]; pin = s['pin'][i]
                if not pin or math.dist(pin, (x, y)) > s['R'] * .4:        # (clicking an already parked ball frees it, the next click parks it)
                    if -50 < x < 1130: page.mouse.click(x, y); _s['cool'] = t + (.35 if i == 0 else .2)
                    break
    hl = s['score'] > _s['score']; _s['score'] = max(_s['score'], s['score'])
    if hl: print(f'{t:.1f}s wall {s["score"]}', flush=True)
    return hl
