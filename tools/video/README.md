# @ILoveWebGames Shorts rig


Before making a Short read tools/video/LEARNINGS.md and apply it; after uploading, run the Viral Hook Analyzer loop described there and add the results.
Goal: real gameplay Shorts of our own games that send viewers to ilovewebgames.com.
Channel: https://www.youtube.com/@ILoveWebGames (UCld5TX0kD6CG9TsW_7KT4Fw), not made for kids.

## Make a Short
```
apt-get install -y -qq pulseaudio            # once per container (game audio capture)
xvfb-run -n 99 -s "-screen 0 1280x960x24" python3 tools/video/capture.py <slug> 55 /tmp/cap.mp4
python3 tools/video/compose.py /tmp/cap.mp4 <slug> "<Title>" "<hook, use <br> for line breaks>" /tmp/short.mp4 22
```
- `capture.py` serves `static/`, opens `/play/<slug>/` in headed Chromium, lets `bots/<slug>.py` play
  with real mouse/keyboard input and records screen + game audio. Writes `<out>.json` with highlight times.
- `compose.py` picks the 22 s window with the most highlights, builds 1080x1920: hook on top, zoomed
  gameplay, "PLAY FREE: ilovewebgames.com" pill, end card with the site logo.
- Ball Ball Away: in some runs the ball wedges inside a ceiling spike and nothing moves for the rest of the clip (check.py still says
  SMOOTH because the particles move). Highlights that stop early in `<out>.json` = record again.
- ALWAYS look at 4 frames of the result before uploading (blurry, empty or broken = do not upload).

Balls of Glory needs no separate rig any more: clone PlavaNS/balls-of-glory-showcase next to this repo and run
`BOG_SKIN=<skin id> python3 tools/video/capture.py balls-of-glory 48 /tmp/cap.mp4` (other skin every clip; world and music are random).
Bots with `OFFLINE_AUDIO` (balls-of-glory, wall-of-riddles) need no xvfb/PulseAudio: the sound is rendered from the game's own audio graph.

## A new bot
Helpers in `common.py`: `virtual_time` (timers and CSS animations follow the virtual clock), `show_cursor`, `google_fonts`
(fonts.googleapis.com is blocked in the container), `OFFLINE_AUDIO`. Use `VIEW = (1080, 850)`: it fills the game band 1:1, nothing is upscaled.
`bots/<slug>.py` defines `ROUTES` (inject `window.__X=c=>eval(c)` into the game script so the bot can
read state, see ball-ball-away.py), optional `prepare(page)` and `play(page, secs)` returning
`{'highlights': [seconds,...]}`. Input must be what a player does (mouse/keys), never state edits.
A bot counts as done only when a 40 s capture shows real progress (score up, levels/portals passed).

## Upload (Studio in Marko's Chrome)
The file input only accepts files shared with the session, so the mp4 goes through the `media`
branch (force-replaced every run, never merged): push it, then in the Studio upload dialog
`fetch('https://raw.githubusercontent.com/PlavaNS/game-portal/media/<file>.mp4')` -> `File` ->
`DataTransfer` -> `input[type=file].files` + `change` event. raw.githubusercontent sends CORS `*`.
If Studio says "Oops, you don't have permission", switch channel at youtube.com/channel_switcher.
Links in Shorts descriptions are not clickable; the on-screen URL and the channel links do the work,
so the description link carries utm_source=youtube&utm_medium=shorts&utm_campaign=<slug> for GA4.

Comments: YouTube does not allow comments on a scheduled (still private) video. Those entries carry `"comment": "pending"` in
`data/shorts-log.json`: the next run starts by posting and pinning their first comment, then removes the field.
youtube.com can be on another channel than Studio: switch at youtube.com/channel_switcher before commenting, switch back after.

## Developer trailers (Marko 18.12.2026)
Developers may send a trailer link (optional): column `trailer_url` in public.game_submissions, or in an email/receipt reply for a Featured/Boost/Month buy. If there is one, cut the Short from the trailer plus our own gameplay, in our style (LEARNINGS.md rules). Only use a trailer the developer sent us themselves. No trailer = record gameplay as usual.

## VHA lessons, Vela Mundi Short 3qJuU09xGRU (18.12.2026, clip style)
Viral IQ 58 (first Vela Short: 56), retention 68 (62). Weakest: thumbnail CTR (first frame had 2 focal points).
Simulation with all 6 presets: +14 Viral IQ, +23% retention; biggest single gain = a pattern interrupt at ~6 s.
Apply on the next clip Short: frame 0 = one object + max 4 words; hook leaves a question open; a hard visual change / zoom punch at ~6 s.
