"""Bright, open 'sailing' track: 104 BPM, D major, I-V-vi-IV, plucked arpeggio, warm pad, soft kick, shaker, bass.
make(seconds) -> float32 mono at 48 kHz, peak ~0.9. Different from the dark Unsolved Codes underscore."""
import numpy as np
SR = 48000

def note(m): return 440.0 * 2 ** ((m - 69) / 12)

def pluck(f, dur, amp=0.25):
    t = np.arange(int(dur * SR)) / SR
    s = sum(np.sin(2 * np.pi * f * k * t) / k ** 1.6 for k in range(1, 6))
    return (s * np.exp(-t * 6.5) * amp).astype(np.float32)

def pad(freqs, dur, amp=0.06):
    t = np.arange(int(dur * SR)) / SR
    s = sum(np.sin(2 * np.pi * f * t + 0.3 * np.sin(2 * np.pi * 0.25 * t)) + 0.5 * np.sin(2 * np.pi * f * 1.003 * t) for f in freqs)
    a = np.minimum(1, t / 0.5) * np.minimum(1, (dur - t) / 0.5)
    return (s * a * amp / len(freqs)).astype(np.float32)

def kick(amp=0.55):
    t = np.arange(int(0.35 * SR)) / SR
    f = 50 + 90 * np.exp(-t * 30)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11) * amp).astype(np.float32)

rng = np.random.default_rng(3)
def shaker(amp=0.05):
    n = int(0.07 * SR); x = rng.normal(0, 1, n)
    x = np.diff(np.concatenate([[0], x]))  # bright
    return (x * np.exp(-np.arange(n) / SR * 60) * amp).astype(np.float32)

def bass(f, dur, amp=0.2):
    t = np.arange(int(dur * SR)) / SR
    s = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)
    return (s * np.minimum(1, t / 0.01) * np.exp(-t * 1.8) * amp).astype(np.float32)

def make(seconds):
    beat = 60 / 104; bar = beat * 4
    n = int((seconds + 2) * SR); out = np.zeros(n, np.float32)
    def add(sig, at):
        i = int(at * SR); j = min(n, i + len(sig))
        if i < n: out[i:j] += sig[:j - i]
    prog = [(62, [62, 66, 69]), (69, [57, 61, 64]), (71, [59, 62, 66]), (67, [55, 59, 62])]  # D A Bm G
    b = 0; t = 0.0
    while t < seconds + 1:
        root, ch = prog[b % 4]
        add(pad([note(m) for m in ch] + [note(ch[0] + 12)], bar + 0.4), t)
        add(bass(note(root - 24), beat * 1.5), t); add(bass(note(root - 24), beat * 1.5), t + beat * 2)
        arp = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24, ch[2] + 12, ch[1] + 12]
        for k, m in enumerate(arp): add(pluck(note(m), beat * 0.9, 0.11 if k % 2 else 0.15), t + k * beat / 2)
        if b >= 1:  # drums come in after the first bar
            for k in range(4): add(kick(), t + k * beat)
            for k in range(8): add(shaker(0.06 if k % 2 else 0.035), t + k * beat / 2)
        b += 1; t += bar
    out = out[:int(seconds * SR)]
    fade = int(1.2 * SR); out[-fade:] *= np.linspace(1, 0, fade)
    out[:int(0.3 * SR)] *= np.linspace(0, 1, int(0.3 * SR))
    return (out / (np.abs(out).max() + 1e-6) * 0.9).astype(np.float32)

if __name__ == "__main__":
    import soundfile as sf; sf.write("/tmp/music_test.wav", make(12), SR); print("ok")
