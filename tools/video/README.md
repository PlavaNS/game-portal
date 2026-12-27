# @ILoveWebGames Shorts rig

## APPROVED STYLE (Marko, 18.12.2026: "Meni je OK") - use this for every game Short from now on
Real gameplay clips that show what the game is about, in the look of ilovewebgames.com, max 30 s (vary the length),
voice-over + word-by-word captions, music from our own circle of 10 tracks (see Music). First one: Vela Mundi
https://youtube.com/shorts/3qJuU09xGRU. Marko wants to see a Featured (paid) game's video before it goes public.
1. Footage: record the real game (capture.py, or a screen recording of the game page in Chrome). Video only is fine.
2. Script: 6-9 short lines, every claim must be true for that game (from its description / from playing it).
   Line 1 = hook with an open question; a hard visual change around 6 s; last line "<Game>. Play free on I Love Web Games."
3. Voice: one wav per line, normal speed (edge-tts en-US-AndrewNeural on Marko's PC, or Kokoro). "dot com" is spoken, the
   text on screen says ilovewebgames.com.
4. Episode JSON (example: tools/video/episodes/vela-mundi-01.json - game, studio, sponsored, vo, sources{file,crop,bright},
   lines[{t, shots[{src, at}]}]) -> `python3 tools/video/engine_clip.py ep.json out.mp4 --preview` (look at the frames),
   then without --preview. Music = the next of our 10 tracks, chosen by itself (see Music). Sponsored games get the SPONSORED tag.
5. Hover clip for the site (Marko: the video also goes on the site as the hover preview): 8 s, no audio, 640x480, from the
   best footage: `ffmpeg -ss <t> -i <raw> -t 8 -vf "crop=<w>:<h>:<x>:<y>,scale=640:480,fps=24" -an -c:v libx264 -crf 30
   -pix_fmt yuv420p -movflags +faststart static/assets/community/<slug>-preview.mp4`, then add
   `"video": "/assets/community/<slug>-preview.mp4"` to that game in data/community-games.json (insert one line, do not
   re-serialise the file). Cards and the Sponsored row play it on hover.
6. Upload (section Upload below), first comment pinned, VHA loop (LEARNINGS.md), log in data/shorts-log.json.

The older compose.py flow below (one shot + hook text, 8-12 s) is kept only for quick submit-CTA clips.



## Music (Marko 22.12.2026: "smorila me muzika, ista je non stop. Kreiraj 10 lepih muzika pa ih u krug vrti")
10 own tracks in tools/video/assets/music (ukulele, lo-fi, synthwave, funk, orchestral adventure, bossa nova, chiptune, tropical
house, swing, folk jig). engine_clip.py takes the next one for every new episode and remembers it in tools/video/music-log.json:
ALWAYS commit that file with the Short, otherwise the same track repeats the next night. Never loop one track over all Shorts.
New or changed track: make_music.py (instruments: FluidR3 soundfont, MIT licence; the notes are ours).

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


## Indie games (Marko 19.12.2026: all 3 nightly Shorts are indie games from data/community-games.json)
The container cannot reach external game sites (proxy 403), so footage is recorded on Marko's PC (Desktop Commander,
Python + Playwright with channel='chrome', headless, --enable-gpu --use-angle=d3d11, context record_video at the game's
viewport; ~17-24 real fps, check the SOURCE with mpdecimate). Bots: tools/video/bots/<slug>.py (real mouse/keyboard/touch).
For puzzle games without a readable state, play by hand from screenshots while recording, then cut out the thinking pauses
(mpdecimate timestamps -> select ranges, see mountain-trail-tiles-01.json, source mt_dense.mp4). Voice: edge-tts on the PC.
Raw footage, VO and site clips go PC -> GitHub branch raw-<MMDD> (force push) -> container -> engine_clip.py.
engine_clip.py episodes accept "cta" (pill text), e.g. "SUBMIT YOUR GAME  ILOVEWEBGAMES.COM" for submit Shorts.
YouTube comment box: type with document.execCommand('insertText') - a "/" typed as keys jumps to the search box.

## Closing site shot (Marko 27.12, every Short)
Make it with `python3 tools/video/site_shot.py <slug> <work_dir>`: the bar under the player (likes 0, game name) is hidden. No zero counters anywhere in a video.
