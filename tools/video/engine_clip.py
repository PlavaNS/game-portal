"""ILWG-style Short from REAL game footage: video clips in a gold-edged card, site fonts and colours,
word-by-word captions, the next of our 10 music tracks (music.py). Usage: python3 engine_clip.py episode.json out.mp4 [--preview]"""
import sys, os, json, re, subprocess
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from music import pick as pick_music

W, H, FPS, SR = 1080, 1920, 30, 48000
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
HEAD = os.path.join(REPO, "tools", "video", "fonts", "Montserrat-Black.ttf")
GOLD = (255, 211, 77); CYAN = (34, 195, 255); BLUE = (26, 108, 255); NAVY = (11, 13, 20); WHITE = (255, 255, 255)
LOGO = Image.open(os.path.join(REPO, "static", "assets", "icon-192.png")).convert("RGBA").resize((86, 86), Image.LANCZOS)
FW, FH, FX, FY = 980, 930, 50, 330          # game card on screen
def font(sz): return ImageFont.truetype(HEAD, sz)

def glow_bg():
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    a = np.zeros((H, W, 3), np.float32) + np.array(NAVY, np.float32)
    for (cx, cy, r, col, k) in [(W * 0.85, H * 0.12, 900, CYAN, .55), (W * 0.1, H * 0.95, 1000, BLUE, .5)]:
        g = np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (r * r)) * 2.2)[..., None] * k
        a = a * (1 - g) + np.array(col, np.float32) * 0.45 * g
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

def base_layer(ep):
    """Everything that does not move: background, header, card edge, game name, sponsored tag, CTA pill."""
    im = glow_bg(); d = ImageDraw.Draw(im)
    f = font(46); tw = d.textlength("I LOVE WEB GAMES", font=f); x = (W - (86 + 20 + tw)) / 2
    im.paste(LOGO, (int(x), 150), LOGO); d.text((x + 106, 193), "I LOVE WEB GAMES", font=f, fill=WHITE, anchor="lm")
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle([FX - 8, FY - 8, FX + FW + 8, FY + FH + 8], radius=52, fill=GOLD + (255,))
    bl = sh.filter(ImageFilter.GaussianBlur(20)); im.paste(bl, (0, 0), bl.split()[3].point(lambda v: int(v * .35)))
    d.rounded_rectangle([FX - 5, FY - 5, FX + FW + 4, FY + FH + 4], radius=50, fill=GOLD)
    # game name + studio under the card, sponsored tag like on the site
    nf = 64
    while d.textlength(ep["game"].upper(), font=font(nf)) > W - 80 and nf > 36: nf -= 2   # long names stay inside the frame
    d.text((W / 2, FY + FH + 250 + (64 - nf) // 2), ep["game"].upper(), font=font(nf), fill=WHITE, anchor="ma")
    d.text((W / 2, FY + FH + 330), "by " + ep["studio"], font=font(34), fill=(200, 205, 220), anchor="ma")
    if ep.get("sponsored"):
        t = "SPONSORED"; ff = font(26); tw = d.textlength(t, font=ff)
        d.rounded_rectangle([(W - tw) / 2 - 22, FY + FH + 388, (W + tw) / 2 + 22, FY + FH + 434], radius=23, fill=(71, 85, 105))
        d.text((W / 2, FY + FH + 411), t, font=ff, fill=WHITE, anchor="mm")
    t = ep.get("cta", "PLAY FREE  ILOVEWEBGAMES.COM"); fs = 44   # submit Shorts: "SUBMIT YOUR GAME  ..."
    while True:
        f = font(fs); tw = d.textlength(t, font=f) + 46
        if tw + 88 <= W - 40 or fs <= 26: break
        fs -= 2
    x0 = (W - tw) / 2 - 44; y0 = 1745; pw = int(tw + 88)
    pill = Image.new("RGBA", (pw, 96)); pd = ImageDraw.Draw(pill)
    for i in range(pw): pd.line([(i, 0), (i, 95)], fill=tuple(int(CYAN[j] + (BLUE[j] - CYAN[j]) * i / pw) for j in range(3)) + (255,))
    m = Image.new("L", pill.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, pw - 1, 95], radius=48, fill=255)
    im.paste(pill, (int(x0), y0), m); tx = x0 + 44
    d.polygon([(tx, y0 + 30), (tx, y0 + 66), (tx + 30, y0 + 48)], fill=WHITE)
    d.text((tx + 46, y0 + 48), t, font=f, fill=WHITE, anchor="lm")
    return im

MASK = Image.new("L", (FW, FH), 0); ImageDraw.Draw(MASK).rounded_rectangle([0, 0, FW - 1, FH - 1], radius=46, fill=255)

def clip_frames(src, start, dur, crop, bright=1.0):
    """Decode the clip once, cropped to the card's aspect and scaled to the card size."""
    x, y, w, h = crop; ar = FW / FH
    if w / h > ar: nw = int(h * ar); x += (w - nw) // 2; w = nw
    else: nh = int(w / ar); y += (h - nh) // 2; h = nh
    vf = f"crop={w}:{h}:{x}:{y},scale={FW}:{FH}:flags=lanczos,fps={FPS}"
    if bright != 1.0: vf += f",eq=brightness={0.06 * (bright - 1):.3f}:contrast={1 + 0.15 * (bright - 1):.3f}:gamma={bright:.2f}:saturation=1.15"
    n = int(dur * FPS) + 2
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(start), "-i", src, "-t", str(dur + 0.2), "-vf", vf, "-frames:v", str(n),
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    fr = np.frombuffer(raw, np.uint8).reshape(-1, FH, FW, 3)
    return fr

def word_times(text, start, dur):
    words = text.split(); wts = [len(re.sub(r"[^\w]", "", w)) + 2 + (4 if re.search(r"[.,?!:;]$", w) else 0) for w in words]
    tot = sum(wts); t = start; res = []
    for w, x in zip(words, wts): d = dur * x / tot; res.append((w, t, t + d)); t += d
    return res

def chunks(words):
    out, cur = [], []
    for w in words:
        cur.append(w)
        if len(cur) == 3 or re.search(r"[.,?!:;]$", w[0]) or sum(len(x[0]) for x in cur) > 14: out.append(cur); cur = []
    if cur: out.append(cur)
    return out

CF = font(84)
def draw_caption(im, group, t):
    d = ImageDraw.Draw(im); txt = [w[0].upper() for w in group]; CFx = CF; sz = 84
    while True:   # always one line: shrink long groups instead of wrapping into the game name
        sizes = [d.textlength(x + " ", font=CFx) for x in txt]; total = sum(sizes) - d.textlength(" ", font=CFx)
        if total < W - 90 or sz <= 56: break
        sz -= 4; CFx = font(sz)
    lines = [list(range(len(txt)))]
    y = FY + FH + 40 + (0 if len(lines) == 1 else -10)
    for ln in lines:
        lw = sum(sizes[i] for i in ln) - d.textlength(" ", font=CFx); x = (W - lw) / 2
        for i in ln:
            active = group[i][1] <= t < group[i][2] or (i == len(group) - 1 and t >= group[i][2])
            d.text((x, y + (84 - sz) // 2), txt[i], font=CFx, fill=GOLD if active else WHITE, stroke_width=7, stroke_fill=(10, 8, 20), anchor="la")
            x += sizes[i]
        y += 96

def build(ep_path, out, preview=False):
    ep = json.load(open(ep_path)); base = os.path.dirname(os.path.abspath(ep_path))
    voice = []
    for i in range(len(ep["lines"])):
        s, sr = sf.read(os.path.join(base, ep["vo"], f"line{i:02d}.wav"), dtype="float32")
        if s.ndim > 1: s = s.mean(1)
        env = np.convolve(np.abs(s), np.ones(480) / 480, "same"); idx = np.where(env > 0.01)[0]
        s = s[max(0, idx[0] - 600): idx[-1] + 2400] if len(idx) else s
        voice.append(s)
    t = 0.25; segs = []
    for ln, s in zip(ep["lines"], voice): segs.append((t, len(s) / SR)); t += len(s) / SR + ln.get("pause", 0.32)
    total = min(t + 0.6, 30.0)
    shots, words = [], []
    for li, (ln, (st, dur)) in enumerate(zip(ep["lines"], segs)):
        end = segs[li + 1][0] if li + 1 < len(segs) else total
        a = 0 if li == 0 else st - 0.1; n = len(ln["shots"])
        for k, sh in enumerate(ln["shots"]): shots.append(dict(sh, t0=a + (end - a) * k / n))
        words.append(word_times(ln["t"], st, dur))
    for k in range(len(shots)): shots[k]["t1"] = shots[k + 1]["t0"] if k + 1 < len(shots) else total
    groups = [g for ws in words for g in chunks(ws)]
    # audio: voice + new music ducked under it, -14 LUFS
    mix = np.zeros(int(total * SR) + SR, np.float32); vo = np.zeros_like(mix)
    for (st, dur), s in zip(segs, voice): i = int(st * SR); mix[i:i + len(s)] += s; vo[i:i + len(s)] += np.abs(s)
    env = np.convolve(vo, np.ones(SR // 5) / (SR // 5), "same"); duck = 1 - 0.55 * np.clip(env / 0.03, 0, 1)
    track, mu = pick_music(os.path.basename(ep_path)[:-5], total, remember=not preview); print('music:', track, '(commit tools/video/music-log.json)'); mix[:len(mu)] += mu * duck[:len(mu)] * ep.get("music_level", 0.22)
    mix = mix[:int(total * SR)]; wav = "/tmp/clip_mix.wav"; sf.write(wav, np.clip(mix, -1, 1), SR)
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", wav, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True)
    m = json.loads(r.stderr[r.stderr.rfind("{"):r.stderr.rfind("}") + 1]); an = "/tmp/clip_mix_norm.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-af", f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,aresample=48000", an], check=True)
    print(f"duration {total:.1f}s, shots {len(shots)}", flush=True)
    base_im = base_layer(ep); src = ep["sources"]
    cache = {}
    def frames_for(k):
        if k not in cache:
            cache.clear(); s = shots[k]; sc = src[s["src"]]
            cache[k] = clip_frames(os.path.join(base, sc["file"]), s["at"], s["t1"] - s["t0"] + 0.1, s.get("crop", sc["crop"]), s.get("bright", sc.get("bright", 1.0)))
        return cache[k]
    def render(tt):
        k = max(i for i, s in enumerate(shots) if s["t0"] <= tt); s = shots[k]
        fr = frames_for(k); i = min(len(fr) - 1, int((tt - s["t0"]) * FPS))
        pic = Image.fromarray(fr[i]); since = tt - s["t0"]
        z = 1 + 0.05 * max(0.0, 1 - since / 0.18) ** 2      # small punch on the cut
        if z > 1.001:
            cw, ch = FW / z, FH / z; pic = pic.resize((FW, FH), Image.BILINEAR, box=((FW - cw) / 2, (FH - ch) / 2, (FW + cw) / 2, (FH + ch) / 2))
        im = base_im.copy(); im.paste(pic, (FX, FY), MASK)
        grp = [g for g in groups if g[0][1] - 0.05 <= tt < g[-1][2] + 0.3]
        if grp: draw_caption(im, grp[-1], tt)
        return im
    if preview:
        for tt in ep.get("preview_at", [0.5, 5, 10, 15, 20, 25]):
            if tt < total: render(tt).save(f"/tmp/clip_prev_{tt:04.1f}.jpg", quality=85)
        return
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-i", an, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", out], stdin=subprocess.PIPE)
    for f in range(int(total * FPS)): p.stdin.write(render(f / FPS).tobytes())
    p.stdin.close(); p.wait(); print("DONE", out, round(total, 1))

if __name__ == "__main__":
    build(sys.argv[1], sys.argv[2], "--preview" in sys.argv)
