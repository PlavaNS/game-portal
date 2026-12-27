"""Closing shot of a Short: the game page from dist/, without the bar under the player (Marko 27.12: no zero counters in videos).
Run after `node scripts/build.mjs`: python3 tools/video/site_shot.py <slug> <out_dir>  -> <out_dir>/site.mp4 (1120x1052)."""
import asyncio, functools, http.server, os, subprocess, sys, threading
from playwright.async_api import async_playwright

DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist')

async def main(slug, out):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=DIST)
    handler.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(('localhost', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://localhost:{srv.server_port}/'
    async with async_playwright() as p:
        b = await p.chromium.launch()
        g = await b.new_page(viewport={'width': 560, 'height': 526}, device_scale_factor=2)

        async def route(r):
            url = r.request.url
            if url.startswith(base):
                return await r.continue_()
            if url.startswith('https://ilovewebgames.com/'):
                f = os.path.join(DIST, url.split('.com/', 1)[1].split('?')[0])
                if os.path.isfile(f):
                    return await r.fulfill(path=f)
            await r.abort()

        await g.route('**/*', route)
        await g.goto(f'{base}games/{slug}/')
        await g.wait_for_timeout(1500)
        await g.evaluate("() => document.querySelector('[data-consent-reject]')?.click()")
        await g.add_style_tag(content='.bar, .player ~ *, .rate, .game-cols ~ * { visibility: hidden !important } .bar { display: none !important }')
        await g.wait_for_timeout(800)
        png = os.path.join(out, 'site.png')
        await g.screenshot(path=png)
        await b.close()
    srv.shutdown()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-i', png, '-t', '6', '-r', '30', '-vf', 'format=yuv420p',
                    '-c:v', 'libx264', '-preset', 'veryfast', os.path.join(out, 'site.mp4')], check=True)

asyncio.run(main(sys.argv[1], sys.argv[2]))
