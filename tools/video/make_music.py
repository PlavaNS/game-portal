#!/usr/bin/env python3
"""Composes the 10 music beds for the Shorts (tools/video/assets/music/NN-name.ogg, 40 s each).
Every note is written here, so there is nothing to license; the instruments are the FluidR3 GM soundfont (MIT licence).
Needs: apt-get install fluidsynth fluid-soundfont-gm ; pip install mido soundfile numpy
Usage: python3 tools/video/make_music.py [number ...]      (only needed to change or add a track)"""
import os, re, subprocess, sys, tempfile
import mido, numpy as np, soundfile as sf

SF2 = "/usr/share/sounds/sf2/FluidR3_GM.sf2"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "music")
SECS, SR, TPB, LUFS = 40, 48000, 480, -18.8
STEP = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
DRUM = {"K": 36, "S": 38, "R": 37, "C": 39, "H": 42, "O": 46, "T": 54, "Y": 49, "r": 51, "h": 70, "L": 41, "M": 45, "B": 40, "P": 44, "w": 77}
QUAL = {"": [0, 4, 7], "m": [0, 3, 7], "7": [0, 4, 7, 10], "maj7": [0, 4, 7, 11], "m7": [0, 3, 7, 10], "maj9": [0, 4, 11, 14],
        "m9": [0, 3, 10, 14], "9": [0, 4, 10, 14], "13": [0, 4, 10, 21], "6": [0, 4, 7, 9], "sus4": [0, 5, 7], "5": [0, 7, 12], "dim": [0, 3, 6, 9]}

WIDE = {4, 16, 38, 80, 81, 82, 84, 87, 88, 89, 90, 114}          # soundfont patches with out-of-phase stereo

def pitch(s):
    m = re.fullmatch(r"([A-G])([#b]?)(-?\d)", s)
    return STEP[m[1]] + {"#": 1, "b": -1, "": 0}[m[2]] + 12 * (int(m[3]) + 1)

def chord(s):
    m = re.fullmatch(r"([A-G])([#b]?)(.*)", s)
    return (STEP[m[1]] + {"#": 1, "b": -1, "": 0}[m[2]]) % 12, QUAL[m[3]]

def voicing(name, centre):
    """Chord notes folded into the octave around `centre`, so the chords move smoothly."""
    r, q = chord(name); return sorted({(r + i - (centre - 6)) % 12 + centre - 6 for i in q})

class Song:
    def __init__(s, bpm, bar=4, swing=0.0, seed=1):
        s.bpm, s.bar, s.swing, s.ev, s.prog, s.rng = bpm, bar, swing, [], {}, np.random.default_rng(seed)
        s.bars = int(np.ceil((SECS + 1) * bpm / 60 / bar))
    def inst(s, ch, program, vol=100, pan=64, rev=40):
        s.prog[ch] = (program, vol, pan, rev)
    def note(s, ch, p, at, dur, vel, tight=False):
        if s.swing and abs(at % 0.5) < 1e-6 and round(at * 2) % 2: at += s.swing / 2          # late off-beats
        if not tight: at = max(0, at + s.rng.normal(0, 0.006)); vel += s.rng.normal(0, 4)
        s.ev.append((ch, int(p), at, dur, int(np.clip(vel, 1, 127))))
    def drums(s, bars, vel=95, **pat):
        """One character per 16th (12 per bar in 6/8): x = hit, o = soft, . = rest."""
        for b in bars:
            for k, p in pat.items():
                p = p.replace(" ", ""); d = s.bar / len(p)
                for i, c in enumerate(p):
                    if c in "xo": s.note(9, DRUM[k], b * s.bar + i * d, 0.1, vel * (1 if c == "x" else 0.55))
    def melody(s, ch, text, at_bar, vel=95, legato=0.95, up=0):
        t = at_bar * s.bar
        for tok in text.replace("|", " ").split():
            n, d = tok.split(":"); d = float(d)
            if n != "r":
                for x in n.split("+"): s.note(ch, pitch(x) + up, t, d * legato, vel + (6 if t % s.bar == 0 else 0))
            t += d
        return t
    def comp(s, ch, prog, bars, centre, rhythm, vel=75, strum=0.0):
        """rhythm: list of (beat, length, accent); chords from prog, one per bar (or 'A/B' = half a bar each)."""
        for b in bars:
            c = prog[b % len(prog)].split("/")
            for at, d, a in rhythm:
                for i, n in enumerate(voicing(c[int(at >= s.bar / 2) if len(c) > 1 else 0], centre)):
                    s.note(ch, n, b * s.bar + at + i * strum, d, vel * a)
    def arp(s, ch, prog, bars, centre, order, step, vel=75, dur=None):
        for b in bars:
            c = prog[b % len(prog)].split("/")
            for i in range(int(round(s.bar / step))):
                at = i * step; v = voicing(c[int(at >= s.bar / 2) if len(c) > 1 else 0], centre); o = order[i % len(order)]
                if o is not None: s.note(ch, v[o % len(v)] + 12 * (o // len(v)), b * s.bar + at, dur or step * 0.9, vel * (1.12 if i % 4 == 0 else 1))
    def bass(s, ch, prog, bars, rhythm, vel=95, low=33):
        """rhythm: (beat, length, semitones above the root)."""
        for b in bars:
            c = prog[b % len(prog)].split("/")
            for at, d, iv in rhythm:
                r = chord(c[int(at >= s.bar / 2) if len(c) > 1 else 0])[0]
                s.note(ch, (r - low) % 12 + low + iv, b * s.bar + at, d, vel)
    def midi(s, path, channels):
        tr = mido.MidiTrack(); mf = mido.MidiFile(ticks_per_beat=TPB); mf.tracks.append(tr)
        ms = [(0, 0, mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(s.bpm)))]
        for ch in channels:
            p, v, pan, rev = s.prog[ch]; ms.append((0, 1, mido.Message("program_change", channel=ch, program=p)))
            for cc, val in ((7, v), (10, 64 if p in WIDE else pan), (91, rev)): ms.append((0, 1, mido.Message("control_change", channel=ch, control=cc, value=val)))
        for ch, p, at, d, v in s.ev:
            if ch not in channels: continue
            ms.append((int(at * TPB), 3, mido.Message("note_on", channel=ch, note=p, velocity=v)))
            ms.append((int((at + d) * TPB), 2, mido.Message("note_off", channel=ch, note=p)))
        ms.sort(key=lambda x: (x[0], x[1])); last = 0
        for t, _, m in ms: tr.append(m.copy(time=t - last)); last = t
        mf.save(path)
    def render(s, path, master):
        wide = [c for c in s.prog if c != 9 and s.prog[c][0] in WIDE]; n = SECS * SR; mix = np.zeros((n, 2), np.float32)
        with tempfile.TemporaryDirectory() as td:
            mid, wav, w2 = f"{td}/a.mid", f"{td}/a.wav", f"{td}/b.wav"
            for group in ([c for c in s.prog if c not in wide], wide):
                if not group: continue
                s.midi(mid, group)
                subprocess.run(["fluidsynth", "-ni", "-q", "-g", "0.4", "-r", str(SR), "-o", "synth.polyphony=512", "-O", "float", "-T", "wav", "-F", wav, SF2, mid], check=True)
                x = sf.read(wav, dtype="float32")[0][:n]
                if group is wide: x = x[:, :1]              # one side only: these patches cancel out when a phone plays mono
                mix[:len(x)] += x
            sf.write(wav, mix, SR, subtype="FLOAT")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", wav, "-af",
                f"highpass=f=35,{master},acompressor=threshold=-18dB:ratio=2.5:attack=15:release=180:makeup=2", "-c:a", "pcm_f32le", w2], check=True)
            m = subprocess.run(["ffmpeg", "-hide_banner", "-i", w2, "-af", "pan=mono|c0=0.5*c0+0.5*c1,ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
            gain = LUFS - float(re.findall(r"I:\s+(-?[\d.]+) LUFS", m)[-1])      # loudness of the mono sum = what the Short uses
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", w2, "-af", f"volume={gain}dB,alimiter=limit=0.89:level=false,afade=t=out:st={SECS-1.5}:d=1.5",
                "-ar", str(SR), "-c:a", "libvorbis", "-q:a", "4", path], check=True)

R = range
def rep(n, *bars): return [b for b in R(n) if b in bars]

def sunny_ukulele():
    s = Song(116, seed=1); N = R(s.bars); P = ["C", "G", "Am", "F", "C", "G", "F", "G"]
    s.inst(0, 24, 105, 45); s.inst(1, 78, 82, 70, 60); s.inst(2, 32, 105); s.inst(3, 9, 70, 90, 60); s.inst(9, 0, 88)
    s.comp(0, P, N, 67, [(0, .45, 1), (1, .4, .85), (1.5, .3, .6), (2.5, .3, .75), (3, .4, .9), (3.5, .3, .6)], 88, .018)
    s.bass(2, P, N, [(0, .9, 0), (1.5, .4, 7), (2, .9, 0), (3, .8, 7)], 92)
    a = "G5:.5 E5:.5 G5:1 A5:.5 G5:.5 E5:1 | D5:.5 B4:.5 D5:1 G5:1.5 r:.5 | E5:.5 C5:.5 E5:1 A5:.5 G5:.5 E5:1 | F5:.5 E5:.5 D5:.5 C5:.5 A4:1.5 r:.5 | " \
        "G5:.5 E5:.5 G5:1 C6:.5 B5:.5 G5:1 | D5:.5 G5:.5 B5:1 A5:.5 G5:1 r:.5 | A5:.5 G5:.5 F5:.5 E5:.5 F5:1 A5:1 | G5:2.5 r:1.5"
    s.melody(1, a, 0, 88); s.melody(3, a, 8, 84); s.melody(1, a, 8, 80); s.melody(1, a, 16, 88)
    s.arp(3, P, R(16, s.bars), 79, [0, 1, 2, 1], .5, 58)
    s.drums(R(0, s.bars), 80, K="x.......x.......", h="o.o.x.o.o.o.x.o."); s.drums(R(2, s.bars), 82, C="....x.......x...", T="..o...o...o...o.")
    return s, "treble=g=2:f=6000"

def lofi_keys():
    s = Song(84, swing=.18, seed=2); N = R(s.bars); P = ["Dm9", "G13", "Cmaj9", "Am9", "Fmaj9", "Em7", "Dm9", "G13"]
    s.inst(0, 4, 100, 58, 60); s.inst(1, 11, 86, 78, 80); s.inst(2, 33, 112); s.inst(3, 89, 48, 64, 90); s.inst(9, 0, 92)
    s.comp(0, P, N, 62, [(0, 1.4, 1), (1.5, .4, .6), (2.5, 1.3, .8)], 74, .012); s.comp(3, P, N, 67, [(0, 3.9, 1)], 55)
    s.bass(2, P, N, [(0, 1.3, 0), (1.5, .4, 0), (2.5, .5, 7), (3, .5, 0), (3.5, .4, -2)], 92)
    a = "r:1 A5:.5 G5:.5 F5:.5 E5:1 C5:.5 | D5:1.5 E5:.5 B4:1.5 r:.5 | r:1 G5:.5 E5:.5 D5:.5 B4:1 G4:.5 | C5:2 E5:1 r:1 | " \
        "r:.5 A5:1 G5:.5 E5:1 C5:1 | B4:1 D5:.5 G5:1.5 r:1 | r:1 F5:.5 E5:.5 D5:.5 C5:1 A4:.5 | B4:3 r:1"
    s.melody(1, a, 0, 82); s.melody(1, a, 8, 86)
    s.drums(N, 90, K="x.....x...x.....", S="....x.......x...", H="o.o.o.o.o.o.o.oo")
    return s, "lowpass=f=7000,bass=g=2:f=110"

def night_drive():
    s = Song(110, seed=3); N = R(s.bars); P = ["Am", "F", "C", "G", "Am", "F", "Dm", "G"]
    s.inst(0, 38, 100, 64, 10); s.inst(1, 81, 74, 72, 70); s.inst(2, 90, 62, 50, 80); s.inst(3, 80, 46, 88, 70); s.inst(9, 24, 104, 64, 60)
    s.bass(0, P, N, [(i * .5, .42, 12 if i % 4 == 3 else 0) for i in R(8)], 96)
    s.comp(2, P, N, 64, [(0, 3.9, 1)], 70); s.arp(3, P, N, 76, [0, 1, 2, 3, 2, 1, 2, 1], .25, 62, .2)
    a = "E5:1.5 A5:1.5 G5:.5 E5:.5 | F5:1.5 C5:2 r:.5 | G5:1.5 E5:1.5 D5:.5 C5:.5 | D5:3 r:1 | E5:1.5 A5:1.5 B5:.5 C6:.5 | A5:2 F5:1 A5:1 | D6:1.5 C6:1 A5:1 F5:.5 | G5:1.5 B5:2 r:.5"
    s.melody(1, a, 0, 92); s.melody(1, a, 8, 98); s.melody(1, a, 16, 98)
    s.drums(N, 104, K="x...x...x...x..."); s.drums(R(1, s.bars), 100, S="....x.......x...", H="..x...x...x...x."); s.drums(rep(s.bars, 0, 8, 16), 90, Y="x..............."); 
    s.drums(rep(s.bars, 7, 15), 95, M="..........x.x...", L="..............xx")
    return s, "bass=g=1:f=90"

def street_funk():
    s = Song(104, seed=4); N = R(s.bars); P = ["Em7", "Em7", "A7", "A7", "Em7", "Em7", "C9", "B7"]
    s.inst(0, 36, 112, 64, 15); s.inst(1, 7, 74, 40, 20); s.inst(2, 28, 82, 92, 20); s.inst(3, 61, 88, 64, 50); s.inst(4, 16, 60, 74, 50); s.inst(9, 0, 104)
    s.bass(0, P, N, [(0, .4, 0), (.75, .2, 0), (1.25, .2, 12), (1.75, .25, 10), (2.5, .3, 0), (2.75, .2, 3), (3.25, .3, 5), (3.75, .2, 7)], 104, 28)
    s.comp(1, P, N, 64, [(.5, .15, .9), (.75, .12, .6), (1.5, .2, 1), (2.25, .12, .7), (2.75, .15, .8), (3.5, .2, .9)], 84)
    s.comp(2, P, N, 71, [(i * .25, .1, 1 if i % 4 == 2 else .5) for i in R(16) if i % 4 != 0], 66)
    a = "r:.5 E5:.25 G5:.25 r:.5 A5:.5 B5:.75 A5:.25 G5:1 | E5:.5 D5:.25 E5:1.25 r:2 | r:.5 E5:.25 G5:.25 r:.5 A5:.5 C#6:.75 B5:.25 A5:1 | G5:.5 E5:1.5 r:2"
    o = "B4:.5 D5:.5 E5:1.5 r:1.5 | G5:.5 E5:.5 D5:.5 B4:1.5 r:1 | C5:.5 E5:.5 G5:1 Bb5:.5 G5:1 r:.5 | F#5:1 D#5:1 B4:1.5 r:.5"
    for b in (0, 8, 16): s.melody(3, a, b, 100, .8)
    s.melody(4, o, 4, 96, .9); s.melody(4, o, 12, 96, .9)
    s.comp(3, P, rep(s.bars, 6, 7, 14, 15), 69, [(0, .25, 1), (1.5, .3, 1)], 100)
    s.drums(N, 100, K="x..x......x..x..", S="....x..o.o..x..o", H="x.xxx.xxx.xxx.x.", O="..............x.")
    return s, "treble=g=1.5:f=5000"

def big_adventure():
    s = Song(126, seed=5); N = R(s.bars); P = ["D", "Bm", "G", "A", "D", "F#m", "G", "A"]
    s.inst(0, 48, 100, 64, 80); s.inst(1, 60, 98, 48, 80); s.inst(2, 45, 86, 82, 50); s.inst(3, 43, 105, 70, 50); s.inst(4, 56, 80, 80, 70); s.inst(5, 47, 108, 64, 60); s.inst(9, 48, 95, 64, 70)
    s.comp(0, P, N, 69, [(i * .5, .3, [1, .6, .75, .9, .6, .75, .95, .6][i]) for i in R(8)], 88); s.comp(0, P, N, 57, [(0, 3.9, .8)], 70)
    s.arp(2, P, N, 74, [0, 1, 2, 1], .5, 80); s.bass(3, P, N, [(0, 1.5, 0), (1.5, .4, 0), (2, 1, 7), (3, .9, 0)], 95, 31)
    a = "D5:1.5 A4:.5 D5:1 F#5:1 | E5:1.5 D5:.5 B4:2 | G4:1 B4:1 D5:1 G5:1 | F#5:1.5 E5:2.5 | A5:1.5 F#5:.5 D5:1 A5:1 | C#6:1.5 A5:.5 F#5:2 | B5:1 A5:1 G5:1 D5:1 | E5:4"
    s.melody(1, a, 0, 100); s.melody(1, a, 8, 104); s.melody(4, a, 8, 88); s.melody(1, a, 16, 104); s.melody(4, a, 16, 88)
    s.bass(5, P, N, [(0, .5, 0), (3, .4, 0), (3.5, .4, 0)], 95, 38); s.drums(R(1, s.bars), 78, S="o..oo.o.o..oo.oo"); s.drums(rep(s.bars, 0, 4, 8, 12, 16, 20), 92, Y="x...............")
    return s, "highshelf=g=1:f=8000"

def bossa_beach():
    s = Song(132, seed=6); N = R(s.bars); P = ["Fmaj7", "Fmaj7", "G9", "G9", "Gm9", "C13", "Fmaj7", "C13"]
    s.inst(0, 24, 108, 52, 50); s.inst(1, 73, 92, 74, 70); s.inst(2, 32, 108, 64, 30); s.inst(3, 11, 62, 90, 70); s.inst(9, 0, 84)
    s.comp(0, P, N, 62, [(0, .8, .9), (1, .4, .8), (1.5, .9, 1), (2.5, .4, .8), (3, .8, .9)], 84, .008)
    s.bass(2, P, N, [(0, 1.4, 0), (1.5, .45, 7), (2, 1.4, 7), (3.5, .45, 0)], 94)
    a = "A5:1.5 G5:.5 E5:1.5 C5:.5 | D5:.5 E5:1 C5:2 r:.5 | B4:1.5 D5:.5 F5:1.5 A5:.5 | G5:3 r:1 | Bb5:1.5 A5:.5 G5:1.5 F5:.5 | E5:.5 G5:1 Bb5:1 A5:1 G5:.5 | A5:1.5 G5:.5 E5:1 C5:1 | D5:2.5 r:1.5"
    s.melody(1, a, 0, 90); s.melody(1, a, 8, 92); s.melody(3, a, 16, 88); s.comp(3, P, R(8, 16), 72, [(1.5, 2, 1)], 60)
    s.drums(N, 74, K="x..ox..ox..ox..o", R="x..x..x...x..x..", h="oooxoooxoooxooox")
    return s, "treble=g=1:f=7000"

def pixel_quest():
    s = Song(144, seed=7); N = R(s.bars); P = ["F", "Dm", "Bb", "C", "F", "Am", "Bb", "C"]
    s.inst(0, 80, 78, 58, 20); s.inst(1, 80, 48, 90, 25); s.inst(2, 38, 98, 64, 5); s.inst(3, 80, 40, 36, 25); s.inst(9, 25, 92, 64, 10)
    s.arp(1, P, N, 72, [0, 1, 2, 3], .25, 70, .15); s.bass(2, P, N, [(i * .5, .3, 12 if i % 2 else 0) for i in R(8)], 98)
    a = "C6:.5 A5:.5 F5:.5 A5:.5 C6:1 D6:.5 C6:.5 | A5:.5 F5:.5 D5:.5 F5:.5 A5:1.5 r:.5 | Bb5:.5 A5:.5 G5:.5 F5:.5 D5:1 F5:1 | G5:.5 A5:.5 G5:.5 E5:.5 C5:1.5 r:.5 | " \
        "C6:.5 A5:.5 F5:.5 A5:.5 C6:1 F6:1 | E6:.5 C6:.5 A5:.5 C6:.5 E6:1.5 r:.5 | D6:.5 C6:.5 Bb5:.5 D6:.5 F6:1 D6:1 | E6:1 D6:.5 C6:2 r:.5"
    for b in (0, 8, 16): s.melody(0, a, b, 96, .8)
    s.melody(3, a, 8, 84, .8, up=-12); s.melody(3, a, 16, 84, .8, up=-12)
    s.drums(N, 94, K="x.....x.x.......", S="....x.......x...", H="x.x.x.x.x.x.x.x."); s.drums(rep(s.bars, 7, 15, 23), 92, S="........x.x.xxxx")
    return s, "lowpass=f=11000"

def island_house():
    s = Song(118, seed=8); N = R(s.bars); P = ["F#m", "D", "A", "E", "F#m", "D", "A", "E"]
    s.inst(0, 12, 112, 56, 55); s.inst(1, 75, 80, 74, 80); s.inst(2, 39, 104, 64, 5); s.inst(3, 89, 66, 64, 90); s.inst(4, 114, 84, 82, 60); s.inst(9, 25, 104, 64, 20)
    s.comp(0, P, N, 73, [(0, .4, 1), (.75, .3, .8), (1.5, .4, .95), (2.25, .3, .8), (3, .4, .95), (3.5, .3, .75)], 92)
    s.comp(3, P, N, 66, [(0.5, .45, 1), (1.5, .45, 1), (2.5, .45, 1), (3.5, .45, 1)], 78)
    s.bass(2, P, N, [(0, .6, 0), (.75, .5, 0), (1.5, .4, 12), (2.5, .5, 0), (3.25, .5, 7)], 98)
    a = "C#6:.75 A5:.75 F#5:.5 A5:1 C#6:1 | D6:.75 A5:.75 F#5:1.5 r:1 | C#6:.75 B5:.75 A5:.5 E5:1 A5:1 | B5:.75 G#5:.75 E5:1.5 r:1"
    s.melody(4, a, 4, 90); s.melody(4, a, 12, 92); s.melody(1, a, 8, 88); s.melody(1, a, 16, 90)
    s.drums(N, 104, K="x...x...x...x..."); s.drums(R(2, s.bars), 86, C="....x.......x...", O="..o...o...o...o.", h="oooooooooooooooo")
    return s, "bass=g=1.5:f=80"

def swing_cafe():
    s = Song(152, swing=.33, seed=9); N = R(s.bars); P = ["Bb6", "G7", "Cm7", "F7", "Dm7", "G7", "Cm7", "F13"]
    s.inst(0, 0, 96, 52, 45); s.inst(1, 71, 92, 74, 60); s.inst(2, 32, 114, 64, 30); s.inst(3, 26, 66, 90, 40); s.inst(4, 59, 84, 58, 60); s.inst(9, 40, 100, 64, 40)
    s.comp(0, P, N, 63, [(0, .3, .8), (1.5, .5, 1), (3.5, .4, .85)], 82); s.comp(3, P, N, 60, [(i, .3, .8 if i % 2 == 0 else 1) for i in R(4)], 66)
    for b in N:
        r, q = chord(P[b % 8]); nx = chord(P[(b + 1) % 8])[0]; root = (r - 34) % 12 + 34; tgt = (nx - 34) % 12 + 34
        for i, p in enumerate([root, root + q[1], root + 7, tgt + (1 if tgt < root + 7 else -1)]): s.note(2, p, b * 4 + i, .9, 98)
    a = "F5:1 D5:.5 F5:1 G5:.5 F5:1 | r:.5 B4:.5 D5:.5 F5:1.5 E5:.5 Eb5:.5 | Eb5:1 C5:.5 Eb5:1 G5:.5 Bb5:1 | A5:1.5 G5:.5 F5:1 r:1 | " \
        "A5:1 F5:.5 D5:1 F5:.5 A5:1 | G5:.5 F5:.5 D5:.5 B4:1.5 r:1 | C5:.5 Eb5:.5 G5:.5 Bb5:1 A5:.5 G5:.5 Eb5:.5 | D5:2.5 r:1.5"
    s.melody(1, a, 0, 92, .85); s.melody(4, a, 8, 96, .85); s.melody(1, a, 16, 94, .85); s.melody(1, a, 24, 94, .85)
    s.drums(N, 88, K="x.......o.......", r="x...x.o.x...x.o.", P="....x.......x..."); s.drums(R(4, s.bars), 78, S="....o.......o.o.")
    return s, "treble=g=1:f=6000"

def village_jig():
    s = Song(174, bar=3, seed=10); N = R(s.bars); P = ["D", "D", "G", "A", "D", "Bm", "G/A", "D"]          # 6/8 counted in eighth = 0.5 beat
    s.inst(0, 25, 98, 50, 40); s.inst(1, 110, 92, 72, 60); s.inst(2, 78, 72, 86, 60); s.inst(3, 32, 100, 64, 30); s.inst(4, 46, 74, 40, 70); s.inst(5, 116, 84, 64, 40); s.inst(9, 0, 84)
    s.comp(0, P, N, 64, [(0, .5, 1), (.5, .3, .5), (1, .4, .75), (1.5, .5, .95), (2, .3, .5), (2.5, .4, .75)], 88, .012)
    s.bass(3, P, N, [(0, 1.2, 0), (1.5, 1.2, 7)], 96)
    a = "A5:.5 F#5:.5 A5:.5 D6:1 A5:.5 | F#5:.5 E5:.5 F#5:.5 A5:1 r:.5 | B5:.5 G5:.5 B5:.5 D6:.5 B5:.5 G5:.5 | A5:.5 G5:.5 E5:.5 C#5:.5 E5:.5 G5:.5 | " \
        "F#5:.5 A5:.5 D6:.5 F#6:1 D6:.5 | B5:.5 C#6:.5 D6:.5 B5:.5 A5:.5 F#5:.5 | G5:.5 B5:.5 G5:.5 E5:.5 G5:.5 C#5:.5 | D5:1.5 D5:1 r:.5"
    b2 = "D6:1 F#6:.5 D6:.5 A5:.5 F#5:.5 | D6:1 F#6:.5 A5:1 r:.5 | B5:1 D6:.5 G5:.5 B5:.5 D6:.5 | C#6:1 E6:.5 A5:1 r:.5 | " \
         "D6:.5 C#6:.5 D6:.5 F#6:.5 D6:.5 A5:.5 | B5:.5 D6:.5 B5:.5 F#5:1 r:.5 | G5:.5 A5:.5 B5:.5 A5:.5 G5:.5 E5:.5 | D5:1.5 D5:1 r:.5"
    s.melody(1, a, 0, 92, .9); s.melody(1, a, 8, 94, .9); s.melody(2, a, 8, 84, .9); s.melody(1, b2, 16, 98, .9); s.melody(2, b2, 24, 90, .9); s.melody(1, b2, 24, 90, .9); s.melody(1, a, 32, 96, .9)
    s.arp(4, P, R(16, s.bars), 74, [0, 1, 2, 3, 2, 1], .5, 66)
    s.bass(5, ["D"], N, [(0, .4, 0), (1, .2, 7), (1.5, .4, 0), (2.5, .2, 7)], 84, 38); s.drums(R(8, s.bars), 74, T="x.o.o.x.o.o.", h="o.o.o.o.o.o.")
    return s, "treble=g=1:f=6000"

TRACKS = [sunny_ukulele, lofi_keys, night_drive, street_funk, big_adventure, bossa_beach, pixel_quest, island_house, swing_cafe, village_jig]
if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); pick = [int(x) for x in sys.argv[1:]] or R(1, len(TRACKS) + 1)
    for n in pick:
        f = TRACKS[n - 1]; song, master = f(); p = os.path.join(OUT, f"{n:02d}-{f.__name__.replace('_', '-')}.ogg"); song.render(p, master); print(p, os.path.getsize(p))
