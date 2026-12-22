"""Music beds for the Shorts: 10 tracks (assets/music, composed by make_music.py) used one after another.
pick(episode) -> (name, float32 mono 48 kHz). The same episode always keeps its track; a new one takes the next in the circle.
The order is remembered in music-log.json: commit it together with the Short."""
import glob, json, os
import numpy as np, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__)); LOG = os.path.join(HERE, "music-log.json")

def pick(episode, seconds, remember=True):
    files = sorted(glob.glob(os.path.join(HERE, "assets", "music", "*.ogg"))); names = [os.path.basename(f)[:-4] for f in files]
    log = json.load(open(LOG)); used = {x["episode"]: x["track"] for x in log}
    name = used.get(episode) or names[(names.index(log[-1]["track"]) + 1) % len(names) if log else 0]
    if remember and episode not in used:
        log.append({"episode": episode, "track": name}); json.dump(log, open(LOG, "w"), indent=1)
    x, sr = sf.read(files[names.index(name)], dtype="float32"); x = x.mean(1)[: int(seconds * sr)]
    if sr != 48000 or len(x) < int(seconds * sr): raise ValueError(f"{name}: needs 48 kHz and at least {seconds} s")
    f = int(1.2 * sr); x[-f:] *= np.linspace(1, 0, f, dtype=np.float32); return name, x
