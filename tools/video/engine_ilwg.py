"""I Love Web Games Shorts look: same timeline/audio as the Unsolved Codes engine, site styling.
Usage: python3 engine_ilwg.py src/bog-01.json out.mp4 [--preview]"""
import sys, os, json, re, subprocess
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageFilter

D = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(D, "src")
W, H, FPS, SR = 1080, 1920, 30, 48000
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
HEAD = os.path.join(REPO, "tools", "video", "fonts", "Montserrat-Black.ttf")            # Montserrat 900 = the site's heading font
GOLD = (255, 211, 77); PINK = (255, 61, 113); PURP = (168, 85, 247); NAVY = (11, 13, 20); WHITE = (255, 255, 255)
LINE_GAP = 0.22
LOGO = Image.open(os.path.join(REPO, "static", "assets", "icon-192.png")).convert("RGBA").resize((86, 86), Image.LANCZOS)

def voice_lens(n):
    out = []
    for i in range(n):
        s, sr = sf.read(os.path.join(SRC, "work", f"line{i:02d}.wav"), dtype="float32")
        s = np.interp(np.arange(0, len(s) * SR / sr) * sr / SR, np.arange(len(s)), s).astype(np.float32)
        env = np.convolve(np.abs(s), np.ones(480) / 480, "same"); idx = np.where(env > 0.012)[0]
        a, b = (idx[0], idx[-1]) if len(idx) else (0, len(s))
        out.append(len(s[max(0, a - 960): min(len(s), b + 2400)]) / SR)
    return out

def word_times(text, start, dur):
    words = text.split()
    wts = [len(re.sub(r"[^\w]", "", w)) + 2 + (4 if re.search(r"[.,?!:;]$", w) else 0) for w in words]
    tot = sum(wts); t = start; res = []
    for w, x in zip(words, wts):
        d = dur * x / tot; res.append((w, t, t + d)); t += d
    return res

def glow_bg():
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    a = np.zeros((H, W, 3), np.float32) + np.array(NAVY, np.float32)
    for (cx, cy, r, col, k) in [(W * 0.85, H * 0.12, 900, PINK, .55), (W * 0.1, H * 0.95, 1000, PURP, .5)]:
        g = np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (r * r)) * 2.2)[..., None] * k
        a = a * (1 - g) + np.array(col, np.float32) * 0.45 * g
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
BG = glow_bg()

def font(sz): return ImageFont.truetype(HEAD, sz)

def card(spec):
    im = BG.copy(); d = ImageDraw.Draw(im); y = spec.get("y", 520)
    for row in spec["rows"]:
        size = int(row.get("size", 110) * 0.86)
        for line in row["text"].split("\n"):
            line = line.upper(); sz = size
            while d.textlength(line, font=font(sz)) > W - 110: sz -= 6
            f = font(sz)
            if row.get("yel"):   # site accent: gold, with a soft glow
                gl = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(gl).text((W / 2, y), line, font=f, fill=GOLD + (150,), anchor="ma")
                im.paste(gl.filter(ImageFilter.GaussianBlur(22)), (0, 0), gl.filter(ImageFilter.GaussianBlur(22)))
                d.text((W / 2, y), line, font=f, fill=GOLD, anchor="ma")
            else:
                d.text((W / 2, y), line, font=f, fill=WHITE, anchor="ma")
            y += int(size * 1.18)
        y += row.get("gap", 30)
    return im

_cache = {}
def source(key, ep):
    if key not in _cache:
        if len(_cache) > 3: _cache.pop(next(iter(_cache)))
        if key.startswith("card:"): _cache[key] = card(ep["cards"][key[5:]])
        else:
            im = Image.open(os.path.join(SRC, "img", key + ".jpg")).convert("RGB")
            _cache[key] = gameframe(im)
    return _cache[key]

def gameframe(im):
    """Game shot shown like a card on the site: rounded, gold edge, on the navy glow background."""
    bg = BG.copy(); bw = 940; bh = int(im.height * bw / im.width)
    if bh > 1320: bh = 1320; bw = int(im.width * bh / im.height)
    pic = im.resize((bw, bh), Image.LANCZOS)
    m = Image.new("L", (bw, bh), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, bw - 1, bh - 1], radius=44, fill=255)
    x, y = (W - bw) // 2, 300 + max(0, (1320 - bh) // 2)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle([x - 6, y - 6, x + bw + 6, y + bh + 6], radius=50, fill=(255, 211, 77, 255))
    bg.paste(sh.filter(ImageFilter.GaussianBlur(18)), (0, 0), sh.filter(ImageFilter.GaussianBlur(18)).split()[3].point(lambda v: int(v * .35)))
    ImageDraw.Draw(bg).rounded_rectangle([x - 4, y - 4, x + bw + 3, y + bh + 3], radius=48, fill=GOLD)
    bg.paste(pic, (x, y), m)
    return bg

def frame_from(src, shot, u, since):
    z = 1 + 0.035 * u                                  # gentle push-in for every shot
    z *= 1 + 0.06 * max(0.0, 1 - since / 0.18) ** 2    # small punch on the cut
    cw, ch = W / z, H / z; x0, y0 = (W - cw) / 2, (H - ch) / 2
    return src.resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + cw, y0 + ch))

CF = font(92)
def chunks(words):
    out, cur = [], []
    for w in words:
        cur.append(w)
        if len(cur) == 3 or re.search(r"[.,?!:;]$", w[0]) or sum(len(x[0]) for x in cur) > 14: out.append(cur); cur = []
    if cur: out.append(cur)
    return out

def draw_caption(im, group, t):
    d = ImageDraw.Draw(im)
    txt = [w[0].upper() for w in group]
    sizes = [d.textlength(x + " ", font=CF) for x in txt]; total = sum(sizes) - d.textlength(" ", font=CF)
    lines = [list(range(len(txt)))] if total < W - 120 else [list(range(len(txt) - 1)), [len(txt) - 1]]
    y = 1500 - (len(lines) - 1) * 56
    for ln in lines:
        lw = sum(sizes[i] for i in ln) - d.textlength(" ", font=CF); x = (W - lw) / 2
        for i in ln:
            active = group[i][1] <= t < group[i][2] or (i == len(group) - 1 and t >= group[i][2])
            d.text((x, y), txt[i], font=CF, fill=GOLD if active else WHITE, stroke_width=8, stroke_fill=(10, 8, 20), anchor="la")
            x += sizes[i]
        y += 112

def draw_label(im):
    """Top bar like the site header: heart logo + I LOVE WEB GAMES, and a pink pill."""
    d = ImageDraw.Draw(im); f = font(46)
    tw = d.textlength("I LOVE WEB GAMES", font=f); x = (W - (86 + 20 + tw)) / 2
    im.paste(LOGO, (int(x), 150), LOGO); d.text((x + 106, 193), "I LOVE WEB GAMES", font=f, fill=WHITE, anchor="lm")

def draw_cta(im, k):
    """Bottom pill in the site's Play-button style."""
    d = ImageDraw.Draw(im); f = font(44); t = "PLAY FREE  ILOVEWEBGAMES.COM"
    tw = d.textlength(t, font=f) + 46; x0, x1 = (W - tw) / 2 - 44, (W + tw) / 2 + 44; y0 = 1745
    pill = Image.new("RGBA", (int(x1 - x0), 96)); pd = ImageDraw.Draw(pill)
    for i in range(pill.width):
        c = tuple(int(PINK[j] + (PURP[j] - PINK[j]) * i / pill.width) for j in range(3)); pd.line([(i, 0), (i, 95)], fill=c + (255,))
    m = Image.new("L", pill.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, pill.width - 1, 95], radius=48, fill=255)
    im.paste(pill, (int(x0), y0), m); tx = x0 + 44
    d.polygon([(tx, y0 + 30), (tx, y0 + 66), (tx + 30, y0 + 48)], fill=WHITE)
    d.text((tx + 46, y0 + 48), t, font=f, fill=WHITE, anchor="lm")

def build(ep_path, out, preview=False):
    ep = json.load(open(ep_path, encoding="utf-8-sig")); lines = ep["lines"]
    lens = voice_lens(len(lines)); t = 0.05; segs = []
    for ln, dur in zip(lines, lens): segs.append((t, dur)); t += dur + ln.get("pause", LINE_GAP)
    total = t + 0.15; shots, words = [], []
    for li, (ln, (st, dur)) in enumerate(zip(lines, segs)):
        end = segs[li + 1][0] if li + 1 < len(segs) else total
        ss = ln["shots"]; n = len(ss); a = st - (0.08 if li else 0.05)
        for k, sh in enumerate(ss): shots.append(dict(sh, t0=a + (end - a) * k / n if k else (a if li else 0)))
        words.append(word_times(ln["t"], st, dur))
    for k in range(len(shots)): shots[k]["t1"] = shots[k + 1]["t0"] if k + 1 < len(shots) else total
    groups = [g for ws in words for g in chunks(ws)]
    def render(tt):
        k = max(i for i, s in enumerate(shots) if s["t0"] <= tt); s = shots[k]
        im = frame_from(source(s["img"], ep), s, (tt - s["t0"]) / max(.01, s["t1"] - s["t0"]), tt - s["t0"])
        grp = [g for g in groups if g[0][1] - 0.05 <= tt < g[-1][2] + 0.25]
        if grp: draw_caption(im, grp[-1], tt)
        draw_label(im); draw_cta(im, k)
        return im
    if preview:
        for tt in [0.3, 3.0, 6.0, 9.5, 14.0, 22.0]: render(tt).save(f"/tmp/ilwg_prev_{tt:04.1f}.jpg", quality=85)
        return
    an = os.path.join(SRC, "work", "mix_norm.wav")
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-i", an, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", out], stdin=subprocess.PIPE)
    for f in range(int(total * FPS)): p.stdin.write(render(f / FPS).tobytes())
    p.stdin.close(); p.wait(); print("DONE", out, round(total, 1))

if __name__ == "__main__":
    build(sys.argv[1], sys.argv[2], "--preview" in sys.argv)
