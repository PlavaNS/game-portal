"""Shared helpers for the bots."""
import os, re, subprocess

# Timers and CSS animations normally follow the wall clock, which runs much faster than the virtual clock
# while frames are being saved. Call virtual_time(page) once the page is loaded: from then on every
# __V.step(ms) also drives setTimeout/setInterval and CSS animations/transitions by the same ms.
_VTIME = r"""() => { if (window.__vtime) return; window.__vtime = true;
  let id = 1e6, T = new Map(); const now = () => performance.now();
  const rst = window.clearTimeout.bind(window), rsi = window.clearInterval.bind(window);
  window.setTimeout = (f, ms, ...a) => { T.set(++id, {f, a, at: now() + (+ms || 0)}); return id; };
  window.setInterval = (f, ms, ...a) => { T.set(++id, {f, a, at: now() + (+ms || 0), every: Math.max(4, +ms || 0)}); return id; };
  window.clearTimeout = i => { T.delete(i) || rst(i); }; window.clearInterval = i => { T.delete(i) || rsi(i); };
  const step = window.__V.step.bind(window.__V);
  window.__V.step = ms => { step(ms);
    for (const [i, t] of [...T]) if (t.at <= now() && T.has(i)) { if (t.every) t.at += t.every; else T.delete(i); try { t.f(...t.a); } catch (e) { console.error(e); } }
    for (const a of document.getAnimations()) { const end = a.effect ? a.effect.getComputedTiming().endTime : 0, c = (a.currentTime || 0) + (a.__v ? ms : 0); a.__v = true;
      if (c >= end && end !== Infinity) a.finish(); else { a.pause(); a.currentTime = c; } } }; }"""
def virtual_time(page): page.evaluate(_VTIME)

# Headless frames have no mouse pointer. Draws one where the bot's real mouse is (puzzle games need it).
_CURSOR = r"""() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:44px;height:44px;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 3px 3px rgba(0,0,0,.45))';
  d.innerHTML = '<svg viewBox="0 0 24 24" width="44" height="44"><path d="M4 2 L4 19 L8.6 15 L11.6 21.5 L14.6 20.1 L11.7 13.8 L17.6 13.4 Z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  document.documentElement.appendChild(d); const m = e => { d.style.transform = `translate(${e.clientX - 7}px,${e.clientY - 4}px)`; };
  addEventListener('pointermove', m, true); addEventListener('pointerdown', m, true); }"""
def show_cursor(page): page.evaluate(_CURSOR)

# Google Fonts is not reachable from the render container: serve the same fonts from npm (@fontsource).
CACHE = '/tmp/ilwg-fonts'
def google_fonts(families):
    """families: {'Chakra Petch': ['500', '700', '700-italic'], ...} -> ROUTES entries"""
    css = ''
    for fam, faces in families.items():
        pkg = fam.lower().replace(' ', '-'); d = f'{CACHE}/{pkg}'
        if not os.path.isdir(f'{d}/package/files'):
            os.makedirs(d, exist_ok=True)
            subprocess.run(f'npm pack --silent @fontsource/{pkg} && tar xzf *.tgz', shell=True, cwd=d, check=True, stdout=subprocess.DEVNULL)
        import base64
        for face in faces:
            w, _, it = face.partition('-'); f = f'{d}/package/files/{pkg}-latin-{w}-{it or "normal"}.woff2'
            css += f"@font-face{{font-family:'{fam}';font-weight:{w};font-style:{it or 'normal'};src:url(data:font/woff2;base64,{base64.b64encode(open(f, 'rb').read()).decode()}) format('woff2')}}\n"
    return {re.compile(r'https://fonts\.googleapis\.com/'): lambda route: route.fulfill(content_type='text/css', body=css, headers={'access-control-allow-origin': '*'})}

# Bots set OFFLINE_AUDIO = common.OFFLINE_AUDIO when a game's sound cannot be replayed call by call: the page gets
# an OfflineAudioContext whose currentTime is the virtual clock, and capture.py renders it once at the end.
OFFLINE_AUDIO = r"""(() => { const SR = 48000, MAX = 240, now = () => performance.now() / 1000; let main = null;
  for (const C of [AudioBufferSourceNode, OscillatorNode, window.ConstantSourceNode]) {
    const own = C.prototype.hasOwnProperty('start') ? C.prototype : AudioScheduledSourceNode.prototype; if (own.__off) continue; own.__off = true;
    const st = own.start; own.start = function (t, ...a) { const at = Math.max(t || 0, now()); st.call(this, at, ...a);
      if (this.buffer && !this.loop) { const n = this, len = n.buffer.duration / (n.playbackRate.value || 1); const chk = () => { if (n.__ended) return; now() >= at + len ? (n.__ended = true, n.onended && n.onended()) : window.setTimeout(chk, 30); }; window.setTimeout(chk, 30); } }; }
  const sp = AudioScheduledSourceNode.prototype.stop; AudioScheduledSourceNode.prototype.stop = function (t) { sp.call(this, Math.max(t || 0, now())); };
  const Off = window.OfflineAudioContext;
  window.AudioContext = window.webkitAudioContext = function () { const c = new Off(2, SR * MAX, SR); main = main || c;
    Object.defineProperty(c, 'currentTime', { get: now }); Object.defineProperty(c, 'state', { get: () => 'running' });
    c.resume = c.suspend = c.close = async () => {}; return c; };
  window.__renderAudio = async (t0, secs) => { if (!main) return ''; const b = await Off.prototype.startRendering.call(main), L = b.getChannelData(0), R = b.getChannelData(1), s = Math.round(t0 * SR), n = Math.round(secs * SR);
    const o = new Int16Array(n * 2); for (let i = 0; i < n; i++) { o[2 * i] = Math.max(-1, Math.min(1, L[s + i] || 0)) * 32767; o[2 * i + 1] = Math.max(-1, Math.min(1, R[s + i] || 0)) * 32767; }
    const u = new Uint8Array(o.buffer); let x = ''; for (let i = 0; i < u.length; i += 32768) x += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(x); };
})();"""
