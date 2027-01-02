# Shorts learnings (Viral Hook Analyzer loop)

Marko, 18.12.2026: after every Short goes up, paste its YouTube URL into Viral Hook Analyzer
(viralhookanalyzer.com/dashboard/analyzer, Marko's account in his Chrome), let the analysis finish, select all six
"Quick presets · AI improvements" (pattern interrupt @6s, emotional contrast, open curiosity loop, stronger CTA/loop
ending, tighten pacing, concrete numbers/stakes), click Run Simulation, then write the numbers and the lessons below.
Every next Short applies these lessons, in our own style. Newest first.

Marko's standing feedback on style (18.12.2026, Vela Mundi): max 10 s; fast cuts; voiceover at normal speed (do not speed it up);
burned-in captions; the voice may say "dot com" but the screen text writes "ilovewebgames.com"; end on a still of OUR site
(the game in the Sponsored row or its game page); no generic lines; no clip with visible flaws (night/dark scenes, static
same-angle shots, broken UI).

Hashtags (Marko 18.12.2026: "hashtags su ti užasni, pojačaj maksimalno"): this replaces the 3-hashtag line in the
nightly task. Every Short description ends with 13-15 hashtags (never more than 15, YouTube ignores all of them past 15):
#shorts #browsergames #webgames #freegames #onlinegames #html5games #indiegames #gaming #playonline #nodownload #ilovewebgames
+ 2 for the game's genre (e.g. #physicsgame #puzzlegame, #multiplayergame #iogames, #sailing, #basketballgame #sportsgames,
#satisfying #idlegame, #riddles, #arcadegame #funnygames) + #gamedev #indiedev on submit Shorts. All 14 existing Shorts
were re-tagged this way on 18.12.2026.

Length: different every time; clip-style Shorts (approved 18.12.2026) up to 30 s, compose.py quick clips 8-12 s. Never the same template twice.

## 2027-01-02 · 10 indie Shorts in one night (clip style, 17-21 s)
Public: https://youtube.com/shorts/pgtXDfeHBQs (Drop the Bakery). Scheduled 02.01: Zombie Convoy 10:00, DOOM HILL 12:00, Pusula 14:00, Coral School 16:00, Sunlap (submit) 18:00, Ion Bastion 20:00, RoundNook 22:00; 03.01: Comet Ace 10:00, Polar Marble 12:00. VHA skipped (save credits).
Capture notes: one generic helper for all games (n0102/g.py on Marko's PC): a fresh Playwright context per game with record_video 1120x800, close() moves the webm; a WebGL game can take 2-4 min to finish writing the video on close, so wait for it before opening the next game (an early second REPL lost the first DOOM HILL take). GamePix embeds: click "OK, PLAY NOW" at (560,563). RoundNook: hints on, a numpy scan of the screenshot for the green hint cube and a click on it builds Sunny Duck 60/60 in ~90 s. DOOM HILL plays with random arrows + Space (438 m best). Polar Marble: the retry button text is "Try the course again" (bot missed it, only 10 s of play). Critter Park: random taps on stands give an almost static park - needs a bot that serves the waiting guest and pulls the ride lever.
Pipeline: force-push to the media branch was refused by the session's safety check, so each batch went to a new branch (media-0102, -0102b...). raw footage to raw-0102.. branches. Site shot must exist for every slug (site_shot.py) or engine_clip stops silently mid-render: check the output duration.

## 2027-01-01 · K-Town Demon Hunters / Blast Radius / Pile Cleanup Tycoon (indie, clip style, 11-12 s)
https://youtube.com/shorts/Lmg7jA5Nf2A (play), https://youtube.com/shorts/yx-9qmNeDfo (play), https://youtube.com/shorts/a-kQEqPUwLA (submit). VHA skipped (Marko 27.12: save credits).
Capture notes: K-Town Demon Hunters: plain page recording 1120x800 gives ~23 real fps with the HUD; the hero fires by himself, a random WASD + Space bot survives the 1:53 tutorial run to the boss (282 kills); level-up cards take keys 1/2/3. Blast Radius: single canvas, captureStream ~27 real fps; Skirmish 1v1 Easy USA $10,000 Meadowlands; Command Center panel -> click a building button, then click the map to place it (10-15 s build); Barracks queue S/R; Q selects all combat units, A + minimap click = attack-move, left-click on the minimap moves the camera. The Easy AI attacked our base at ~8 min and won at 9:02, so the battle footage is only ~8 s: build faster or shoot the fight first next time. Lighting goes day -> dusk -> dark within minutes (shoot early). Pile Cleanup Tycoon (Playgama page): the move stick is a drag anywhere on the field; standing at the pile digs automatically; level 1-1 cleared with 3 stars in 0:42 after the wood/iron shovel. Submit closing shot: site_shot.py for /submit-game/ hides the broken remote card images (they are aborted offline).
GA4 youtube 25-31.12: 30 sessions, 0 engaged (0 s) - likely not real viewers.
YouTube: youtube.com fell back to DOOR 404 twice; the channel_switcher page showed ILWG ticked but the watch page still commented as DOOR 404 until ILWG was clicked again.

## 2026-12-31 · Paws Up! / Velocity ’96 / Castaway: Breakwater Island (indie, clip style, 20-21 s)
https://youtube.com/shorts/_HgGVk8-AGw (play), https://youtube.com/shorts/qtgHZN9-efw (play), https://youtube.com/shorts/_zWaXjRS6bc (submit). VHA skipped (Marko 27.12: save credits).
Capture notes: Paws Up! draws the town over several canvases (gl, ov, show); a composite gl+ov canvas recording with preserveDrawingBuffer came out as smeared garbage. A plain Playwright page recording (record_video, 1120x800) gives ~25 real fps and keeps the HUD. window.__game is readable (me.body x/z/side, actors[]): pick "Police" and steer WASD to the nearest cat (d=+x, w=-z), Space when closer than ~2.8. Velocity ’96: single canvas #road, ~57 fps; a pixel bot (find grey asphalt in two rows above the car on a 140x100 copy, steer to its centre, hold ArrowUp) finishes a Rookie race in Buenos Aires; the canvas shrinks to 1176x840 while recording. The race clock runs before you press anything, start driving right after RACE. Castaway: pointer lock works headless (click canvas, then mouse.move); weather turns to rain/thunderstorm within ~2 minutes, so shoot the sunny beach first; the canvas recording is ~13 unique fps while walking, interpolated to 30 with minterpolate. Never run two ffmpeg writers to one file (a background job left a corrupt c_ai.mp4).
YouTube: youtube.com fell back to another channel (DOOR 404) between comments; before posting, check that the comment box avatar alt is "I Love Web Games".

## 2026-12-30 · Bike Fight / Swoop Simulator / Conquestra (indie, clip style, 18-20 s)
https://youtube.com/shorts/-b3D_XIb60Q (play), https://youtube.com/shorts/Eh2o37PVLsk (play), https://youtube.com/shorts/E_ZIBLFwPzM (submit). VHA skipped (Marko 27.12: save credits).
Capture notes: Bike Fight (WebGPU, 80 riders) runs ~9 fps at 1400x1000 on Marko's PC; at 1000x760 the canvas recording gives ~20 unique fps, enough. Hold ArrowUp the whole race, random steer + F; the bot finished top 5 on Green Slope. A 100 s canvas recording is ~90 MB mp4: trim before pushing. Swoop Simulator: pick "12+ Without violence" in the content warning first; First flight is a 25 s clip, the HUD hint text ("Dive: hold W", "Level out: hold S") is readable from innerText, so a bot that follows it lands a soft swoop over the pond; Replay (P) records the same flight again. Conquestra: map + city labels are on the canvas, panels are DOM (canvas capture = clean map); click your own tent (after Escape) to open the train panel, drag-box + right-click an enemy TENT (country labels like "Alps" are not cities); 11 infantry + 2 tanks took Prague at 4:02.
Studio: the description hashtag popup stays open over the Visibility step, it does not block anything; default schedule date is tomorrow 12:00 AM, set date, time and the GMT+0100 time zone each time.

## 2026-12-29 · Feral Pit / Sky Paws / Gem Getaway! (indie, clip style, 18-20 s)
https://youtube.com/shorts/6T859bmkx4o (play), https://youtube.com/shorts/GsMJudao5sI (play), https://youtube.com/shorts/3pxMcdT19nM (submit). VHA skipped (Marko 27.12: save credits).
Capture notes: ADAQ games (avadaq.com) draw on a transparent WebGL canvas. Sky Paws: the sky is CSS behind the canvas, so canvas capture gives a black sky; fixed with ffmpeg colorkey=0x000000:0.06:0.04 over a blue gradient (tools: sky.png in the episode dir). Gem Getaway: the gems/guard markers are on a second "overlay" canvas; record a composite canvas (drawImage scene + overlay each rAF) and inject getContext preserveDrawingBuffer:true with add_init_script, else the scene copies black. ADAQ Meridian (open world) is too heavy for Marko's PC: the GPU process crashed and Playwright hung on screenshot/close, skipped after 3 tries; an orphan headless Chrome keeps the GPU busy, kill its tree (only the --disable-field-trial-config parent we started). Feral Pit: Quick Fight canvas 1050x750 at ~25 real fps; fighters are small, crop ~420x400 around them.

## 2026-12-28 · Shanhai: Dragon of the Wilds / Pengpeng Pool / Belfry of Echoes (indie, clip style, 17-19 s)
https://youtube.com/shorts/3-sAf2UKY3c (play), https://youtube.com/shorts/8PkndW4-vfs (play), https://youtube.com/shorts/63Zajv3EANU (submit). VHA skipped (Marko 27.12: save credits).
Capture notes: Shanhai follows the real clock, so at night (Belgrade) the world turns dark after a few minutes: shoot the daylight first, in the first 2 minutes. Its Track button opens a paused bestiary menu (canvas freezes). Pengpeng Pool: the DOM shows the angle ("Fine aim") and Hint returns angle/power/spin; a hidden second context reads the hint, the recorded one plays it by clicking +/- and the power bar, so every table goes in one shot without the hint star penalty. Belfry of Echoes is all DOM: plain page recording (record_video) at 1000x1000 is smooth.

## 2026-12-25 · Full Tide (indie, play, clip style, 20 s) · https://youtube.com/shorts/BFxXJ13ISo4
- Viral IQ 67 (niche avg 64), curiosity 83, retention 74, emotion 64, CTR potential 21 (weakest again).
- Simulation with all 6 presets: retention +23%, Viral IQ +14, reach +26%; pattern interrupt at 6 s ~24% of the gain. Strategist: open on a crash/collision at 0:02, cut calm riding mid-clip.
Apply next time: frame 0 = one object tight (worked: our bike filling the card), then a real stakes moment (crash, wicket, goal) within 2 s, not calm riding.
Capture notes (YapCup games: Full Tide, Six Needed, 89th Minute): Full Tide picks its own render size by frame rate, so the canvas drops to ~700x500 while MediaRecorder runs (Picture "Best" does not hold); third-person camera (C) looks far better than first person. Six Needed shows the batting timing ring only to a new player, so every take uses a fresh browser context; a six gives a free replay + ball-in-crowd shots. 89th Minute: teams swap ends at half time (read the keeper side from the radar), "Today's moment" corners end seconds after Play, the camera is wide so crop ~560x530. bots in tools/video/bots/{full-tide,six-needed,89th-minute}.py. edge-tts on the PC fails now and then (close code 1006): retry each line.

## 2026-12-24 · Smuk (indie, play, clip style, 23 s) · https://youtube.com/shorts/iSLiD6jxpIs
- Viral IQ 60 (niche avg 64), retention 62, emotion 52, curiosity 76 (speed number in the hook works). Weakest again: first frame with 3 focal points (card + snowmobile + headline).
- Simulation with all 6 presets: retention +23%, Viral IQ +17, reach +30%; rewriting the opening hook ~23% of the gain.
Apply next time: open on the payoff itself (the crash, the restored garden) instead of a calm establishing shot; frame 0 = one object filling the card.
Capture notes: games that show live time of day (Smuk) are dark at night: look for an in-game weather/time preset (Smuk: Weather -> "Sunny morning"). Start the canvas recorder BEFORE the first action, the best moment (94 km/h jump) came in the first seconds and was missed. Canvas capture of a 7-minute run is ~400 MB: cut segments with ffmpeg on the PC before pushing (GitHub 100 MB limit). Open itch.io games at their html-classic.itch.zone URL so the canvas is not inside a cross-origin iframe.

## 2026-12-23 · Little Bloom (indie, play, clip style, 20 s) · https://youtube.com/shorts/vj_6ZkuzJ18
- Viral IQ 66 (niche avg 64), hook & curiosity 82 (question with a number: "3 tiny seeds"), retention 68, emotion 58, CTR potential 25.
- Weakest again: cover frame with 2 focal points (garden wide shot). Simulation with all 6 presets: retention +23%, Viral IQ +15, reach +27%; pattern interrupt at 6 s ~23% of the gain.
Apply next time: frame 0 = one close object (crop tight on one flower/tower/button), keep the number-in-a-question hook, put the hardest cut (zoom on a single event) at ~6 s.
Capture note: Desktop Commander kills a call that runs longer than its timeout and takes the Python REPL (and its Playwright recording) with it; the webm stays readable. Keep each REPL call under ~2 min.

## 2026-12-19 · Bubble Wrap (play, compose.py quick clip, 11 s) · https://youtube.com/shorts/6BpfEsG__eI
- Viral IQ 56 (niche avg 60), retention 61, hook & curiosity 70 (best pillar, stronger than 74% of similar), grade C, confidence 75%.
- Weakest: thumbnail CTR potential 18/100, no dominant focal subject on the cover frame (the planet sits small under the hook text).
- Simulation with all 6 presets: retention +23%, Viral IQ +14, reach +25%; the 6 s pattern interrupt again ~24% of the gain.
Apply next time: the compose.py layout puts the gameplay band small in the middle, so frame 0 never has one big subject. For play
Shorts use the clip style (engine_clip.py) with a zoom-in on one object at 0 s and a hard cut/zoom punch at ~6 s; keep the hook <= 8 words.
Note 19.12: voice-over could not be made in the container (edge-tts host speech.platform.bing.com is blocked by the proxy), so
tonight's three Shorts are compose.py clips without voice.

## 2026-12-18 · Vela Mundi (FEATURED) · https://youtube.com/shorts/fx6jSF5ftaI
Version published: the first 22 s cut (one gameplay shot, hook text, no voice), on Marko's call.
- Viral IQ 56 (niche avg 64, top 10% 84). CTR potential 23/100 (modeled). Retention 62 (best pillar). Confidence 81%.
- Watch out: modeled only 12% still watching at the 10% mark; the intro loses people. Hook had no open loop.
- Thumbnail/first frame: 3 focal points, no clear subject, clarity 58 vs 88 top 1%.
- AI hook rewrite: "Every single player shares this one live ocean in Vela Mundi." (+14% retention modeled)
- Simulation with all presets: retention +23%, Viral IQ +14, reach +25%; the 6 s pattern interrupt alone ~24% of the gain.
- Strategist: show the shared world (other boats, fleet, nameplates) in the first 3 s instead of calm b-roll; cut calm
  sailing at the midpoint; one clear subject on the cover frame.
Apply next time: open on the single strongest visual with one subject, put a question/open loop in the first line,
a hard visual change by second 3-6, no calm b-roll, end card on our site.

## 2026-12-18 · Vela Mundi (FEATURED, approved clip style) · https://youtube.com/shorts/3qJuU09xGRU

Viral IQ 58 (first Vela Short: 56), retention 68 (62). Weakest: thumbnail CTR (first frame had 2 focal points).
Simulation with all 6 presets: +14 Viral IQ, +23% retention; biggest single gain = a pattern interrupt at ~6 s.
Apply on the next clip Short: frame 0 = one object + max 4 words; hook leaves a question open; a hard visual change / zoom punch at ~6 s.

## 2026-12-19 · ENVARA (FEATURED, Month package, Short 1 of 2) · https://youtube.com/shorts/kOb9Xj9fhfY (scheduled 21:00)
Capture lesson (Marko: "deluje da secka"): Playwright recordVideo on Marko's PC (Intel HD 530) gives ~5 real fps for WebGL games,
and check.py does NOT catch it because captions and cut punches make every output frame unique. Check the SOURCE instead:
`ffmpeg -ss 30 -t 10 -i src -vf mpdecimate -f null -` (unique frames / 10 s). Working method: headless Chrome with
--enable-gpu --use-angle=d3d11, record the game canvas in-page (canvas.captureStream(30) + MediaRecorder webm/h264, saved as a
download), ~16 fps real, then `fps=15,minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`. Canvas capture has
no HTML UI (clean world shots); take menu shots (class picker) from a normal recording. Never record the desktop with gdigrab:
it captures whatever Marko has open. End card = the game's own page on our site, never a row with other sponsors.
YouTube: sponsored Shorts get "Yes, my video includes paid promotion" ticked.
