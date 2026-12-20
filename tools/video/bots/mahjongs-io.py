# Runs on Marko's PC (Playwright + his Chrome, headless with GPU): the container cannot reach external game sites.
# Recorded with context record_video; see tools/video/README.md "Indie games" note.
import random, re, time
# mahjongs.io bot: real player input. The hand tiles are accessible <button>s (off-screen labels);
# the bot moves the mouse over the tile and discards it with the keyboard (focus + Enter twice = "tap again to discard").
TILE = r'(Crak|Dot|Bam|Wind|Dragon|East|South|West|North|Red|Green|White|Flower|Season)'

def hand(pg):
    return pg.evaluate("""re => [...document.querySelectorAll('button')].map((e,i)=>({i, t:(e.innerText||'').trim()})).filter(o=>new RegExp(re).test(o.t) && o.t.length<30)""", TILE)

def claim(pg):
    return pg.evaluate("""() => { const b=[...document.querySelectorAll('button')].filter(e=>e.offsetParent && e.getBoundingClientRect().y>0); const pref=['Win','Mahjong','Hu','Kong','Pung','Pong']; for (const p of pref){ const x=b.find(e=>(e.innerText||'').trim().startsWith(p)); if(x){x.click(); return p} } const s=b.find(e=>/^(Pass|Skip|Next hand|Continue|Play again)/.test((e.innerText||'').trim())); if(s){const t=s.innerText.trim(); s.click(); return t.slice(0,12)} return null }""")

def pick(tiles):
    names = [t['t'].split('\u00b7')[0].strip() for t in tiles]
    cnt = {n: names.count(n) for n in names}
    def score(i):
        n = names[i]; s = 0
        if cnt[n] >= 2: s += 10
        m = re.match(r'(\d) (\w+)', n)
        if m:
            v, suit = int(m.group(1)), m.group(2)
            for d in (-2, -1, 1, 2):
                if f'{v+d} {suit}' in cnt: s += 3 if abs(d) == 1 else 1
            if v in (1, 9): s -= 1
        else:
            s -= 2
        return s + random.random() * 0.8
    return min(range(len(tiles)), key=score)

def play(pg, secs, mark=None, W=1080, H=720):
    t0 = time.time(); turns = 0
    while time.time() - t0 < secs:
        c = claim(pg)
        if c and mark: mark('claim_' + c)
        tiles = hand(pg)
        if any('just drawn' in t['t'] for t in tiles) and len(tiles) >= 2:
            k = pick(tiles); t = tiles[k]; n = len(tiles)
            x = 55 + (W - 130) / (n - 1) * k; y = H - 60
            time.sleep(random.uniform(0.6, 1.5))
            pg.mouse.move(x + random.uniform(-8, 8), y + random.uniform(-6, 6), steps=random.randint(10, 18))
            time.sleep(random.uniform(0.2, 0.5))
            pg.evaluate("i => document.querySelectorAll('button')[i].focus()", t['i'])
            pg.keyboard.press('Enter'); time.sleep(random.uniform(0.35, 0.7)); pg.keyboard.press('Enter')
            turns += 1
            if mark: mark('discard')
            time.sleep(0.4); pg.mouse.move(W / 2 + random.uniform(-80, 80), H * 0.62, steps=12)
            time.sleep(0.8)
        else:
            time.sleep(0.4)
    return turns
