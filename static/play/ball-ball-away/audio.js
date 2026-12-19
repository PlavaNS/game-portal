'use strict';
// ---------- Sound effects and music (all synthesised: no audio files, no licensing) ----------
// The game sets audio.save (sound/music flags) and audio.blocked (true during an ad / platform mute).
const audio = (() => {
  let ac = null, noiseBuf = null, comp = null;
  const state = { save: { sound: true, music: true }, blocked: false, intensity: 0 };
  const on = () => state.save.sound && !state.blocked;
  function ctx() {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(freq, dur, type, vol, slide, delay = 0) {
    if (!on()) return;
    const a = ctx(), t = a.currentTime + delay;
    const o = a.createOscillator(), gn = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
    gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(gn).connect(comp); o.start(t); o.stop(t + dur);
  }
  function noise(dur, vol, f0, f1, delay = 0) {
    if (!on()) return;
    const a = ctx(), t = a.currentTime + delay;
    const s = a.createBufferSource(); s.buffer = noiseBuf;
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const gn = a.createGain(); gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(gn).connect(comp); s.start(t); s.stop(t + dur);
  }
  const sfx = {
    // every bounce in a row climbs one step of a pentatonic scale, so a good run plays a little melody
    bounce: (v, n = 0) => { tone(300 + Math.min(v, 800) * 0.6, 0.16, 'triangle', Math.min(0.3, 0.1 + v / 3000), 460); tone(900 + Math.min(v, 800), 0.06, 'sine', 0.05);
      tone([523, 587, 659, 784, 880, 1047, 1175, 1319][Math.min(n, 7)], 0.22, 'sine', 0.11); tone(95, 0.14, 'sine', Math.min(0.22, v / 2500), 50); },
    thud: v => tone(110 + v * 0.1, 0.12, 'sine', Math.min(0.25, v / 1200), 70),
    rim: () => tone(1150, 0.1, 'square', 0.05),
    gate: () => { tone(240, 0.25, 'sawtooth', 0.06, 140); noise(0.15, 0.15, 2000, 500); },
    bumper: () => { tone(520, 0.2, 'square', 0.08, 1020); noise(0.1, 0.1, 3000, 1000); },
    // the chord climbs with the combo; a low thump and a sparkle make the pass land
    portal: (perfect, combo = 1) => { const up = Math.pow(2, [0, 2, 4, 5, 7, 9, 11, 12][Math.min(combo - 1, 7)] / 12);
      (perfect ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047]).forEach((f, i) => tone(f * up, 0.26, 'triangle', 0.2, null, i * 0.065));
      tone(110, 0.35, 'sine', 0.3, 45); noise(0.4, 0.12, 3000, 800); noise(0.5, 0.06, 6000, 11000, 0.1); },
    golden: () => { [659, 784, 988, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.3, 'triangle', 0.18, null, i * 0.06)); noise(0.6, 0.15, 4000, 900); },
    coin: (n = 0) => { const up = Math.pow(2, Math.min(n, 9) / 12); tone(1320 * up, 0.07, 'square', 0.05); tone(1980 * up, 0.16, 'square', 0.05, null, 0.06); }, // stars picked up in a row rise in pitch
    heart: () => [523, 659, 784].forEach((f, i) => tone(f, 0.2, 'triangle', 0.13, null, i * 0.08)),
    powerup: () => { [660, 990, 1320].forEach((f, i) => tone(f, 0.16, 'square', 0.05, null, i * 0.05)); noise(0.3, 0.12, 2000, 6000); },
    rocket: () => { tone(120, 0.5, 'sawtooth', 0.12, 900); noise(0.5, 0.25, 600, 4000); },
    fail: () => { tone(392, 0.25, 'triangle', 0.2, 272); tone(262, 0.4, 'triangle', 0.18, 182, 0.18); },
    launch: () => { tone(240, 0.35, 'sine', 0.22, 840); noise(0.3, 0.12, 1500, 3000); },
    pen: () => tone(1600, 0.04, 'sine', 0.05),
    place: () => { tone(700, 0.08, 'triangle', 0.12, 1000); tone(1400, 0.12, 'sine', 0.06, 2100, 0.03); noise(0.08, 0.05, 5000, 9000); },
    tick: () => tone(1000, 0.05, 'square', 0.05),
    click: () => tone(800, 0.05, 'triangle', 0.12),
    buy: () => [784, 988, 1319].forEach((f, i) => tone(f, 0.15, 'square', 0.07, null, i * 0.06)),
    no: () => tone(180, 0.18, 'square', 0.08),
    mission: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.22, 'triangle', 0.13, null, i * 0.08)),
    combo: n => [0, 1, 2].slice(0, Math.min(3, n)).forEach(i => tone(880 + i * 220, 0.12, 'triangle', 0.1, null, i * 0.07)),
    zone: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, null, i * 0.1)),
    whoosh: () => noise(0.25, 0.2, 400, 5000),
    boing: () => { tone(180, 0.3, 'sine', 0.25, 620); tone(360, 0.18, 'triangle', 0.08, 900, 0.02); },
    zap: () => { noise(0.12, 0.25, 4000, 1500); tone(90, 0.12, 'sawtooth', 0.06, 60); },
    meteor: () => { tone(70, 0.5, 'sine', 0.35, 35); noise(0.45, 0.3, 1200, 120); },
    cannon: () => { tone(160, 0.22, 'square', 0.1, 60); noise(0.18, 0.2, 900, 200); },
    laser: () => { tone(1800, 0.5, 'sawtooth', 0.05, 300); noise(0.4, 0.08, 5000, 1500); },
    lineBreak: () => { [1568, 1175, 880].forEach((f, i) => tone(f, 0.12, 'square', 0.06, f * 0.6, i * 0.04)); noise(0.25, 0.2, 6000, 1200); },
  };

  // ---------- Music: twelve synth loops (each world names its own), layers come in as the combo climbs ----------
  const SONGS = [
    // 0 Neon pop: Dm9 – Bbmaj7 – F – C
    { bpm: 104, chords: [[62, 65, 69, 72, 76], [58, 62, 65, 69], [53, 57, 60, 65], [60, 64, 67, 71]], roots: [38, 34, 41, 36], arp: [0, 2, 1, 3, 2, 4, 1, 3], lead: [[74, 76, 77, 81], [77, 74, 72, 69], [72, 74, 77, 72], [76, 74, 71, 67]], pad: 'sawtooth', bass: 'square', arpW: 'triangle', drums: 'pop' },
    // 1 Sunset chill: Fmaj7 – G6 – Em7 – Am7 (slower, warm keys)
    { bpm: 88, chords: [[53, 57, 60, 64], [55, 59, 62, 64], [52, 55, 59, 62], [57, 60, 64, 67]], roots: [41, 43, 40, 45], arp: [0, 2, 1, 3, 2, 1, 3, 2], lead: [[72, 76, 77, 79], [79, 76, 74, 71], [71, 74, 76, 79], [76, 72, 69, 67]], pad: 'triangle', bass: 'sine', arpW: 'sine', drums: 'chill' },
    // 2 Space drive: Am – F – C – G (driving, darker)
    { bpm: 118, chords: [[57, 60, 64, 69], [53, 57, 60, 65], [48, 52, 55, 60], [55, 59, 62, 67]], roots: [33, 29, 36, 31], arp: [0, 1, 2, 3, 0, 2, 1, 3], lead: [[69, 72, 76, 74], [72, 69, 65, 64], [67, 72, 76, 72], [71, 67, 62, 64]], pad: 'sawtooth', bass: 'sawtooth', arpW: 'square', drums: 'drive' },
    // 3 Candy bounce: C – Am – F – G (bright, bouncy)
    { bpm: 112, chords: [[60, 64, 67, 72], [57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67]], roots: [36, 33, 29, 31], arp: [0, 3, 1, 3, 2, 3, 1, 3], lead: [[76, 79, 81, 84], [81, 79, 76, 72], [77, 81, 84, 81], [79, 76, 74, 72]], pad: 'triangle', bass: 'square', arpW: 'square', drums: 'bounce' },
    // 4 Lava rush: Em – C – D – Bm (fast, heavy)
    { bpm: 124, chords: [[52, 55, 59, 64], [48, 52, 55, 60], [50, 54, 57, 62], [47, 50, 54, 59]], roots: [28, 36, 38, 35], arp: [0, 1, 2, 3, 2, 1, 3, 1], lead: [[76, 79, 83, 81], [79, 76, 72, 71], [74, 78, 81, 78], [78, 74, 71, 69]], pad: 'sawtooth', bass: 'sawtooth', arpW: 'square', drums: 'drive' },
    // 5 Ice glass: Dmaj7 – A – Bm7 – Gmaj7 (airy, bell-like)
    { bpm: 92, chords: [[62, 66, 69, 73], [57, 61, 64, 69], [59, 62, 66, 69], [55, 59, 62, 66]], roots: [38, 33, 35, 31], arp: [3, 2, 1, 0, 3, 1, 2, 0], lead: [[78, 81, 85, 81], [76, 81, 73, 76], [78, 74, 71, 74], [74, 71, 67, 69]], pad: 'triangle', bass: 'sine', arpW: 'sine', drums: 'chill' },
    // 6 Cyber pulse: Cm – Ab – Eb – Bb (four on the floor)
    { bpm: 126, chords: [[60, 63, 67, 72], [56, 60, 63, 68], [51, 55, 58, 63], [58, 62, 65, 70]], roots: [36, 32, 39, 34], arp: [0, 2, 3, 2, 1, 2, 3, 2], lead: [[75, 79, 84, 82], [80, 75, 72, 75], [79, 82, 87, 82], [77, 74, 70, 74]], pad: 'sawtooth', bass: 'square', arpW: 'square', drums: 'four' },
    // 7 Desert haze: Dm – Eb – Cm – Dm (half-time, phrygian colour)
    { bpm: 96, chords: [[62, 65, 69, 74], [63, 67, 70, 75], [60, 63, 67, 72], [62, 65, 69, 72]], roots: [38, 39, 36, 38], arp: [0, 1, 3, 1, 2, 1, 3, 2], lead: [[74, 75, 77, 81], [79, 75, 74, 70], [72, 75, 79, 75], [74, 77, 81, 74]], pad: 'triangle', bass: 'sine', arpW: 'triangle', drums: 'half' },
    // 8 Ocean glide: Amaj7 – F#m7 – Dmaj7 – E (smooth pop)
    { bpm: 100, chords: [[57, 61, 64, 68], [54, 57, 61, 64], [50, 54, 57, 61], [52, 56, 59, 64]], roots: [33, 30, 38, 40], arp: [0, 2, 1, 3, 2, 3, 1, 2], lead: [[73, 76, 80, 76], [73, 69, 66, 69], [74, 78, 81, 78], [76, 80, 83, 80]], pad: 'triangle', bass: 'sine', arpW: 'triangle', drums: 'pop' },
    // 9 Blossom: G – Em – C – D (slow, pentatonic lead)
    { bpm: 84, chords: [[55, 59, 62, 67], [52, 55, 59, 64], [48, 52, 55, 60], [50, 54, 57, 62]], roots: [31, 28, 36, 38], arp: [0, 2, 3, 2, 1, 3, 2, 1], lead: [[79, 81, 83, 86], [83, 79, 76, 74], [76, 79, 84, 79], [78, 81, 74, 76]], pad: 'triangle', bass: 'sine', arpW: 'sine', drums: 'chill' },
    // 10 Synthwave: F#m – D – A – E (four on the floor, wide pads)
    { bpm: 110, chords: [[54, 57, 61, 66], [50, 54, 57, 62], [57, 61, 64, 69], [52, 56, 59, 64]], roots: [30, 38, 33, 28], arp: [0, 1, 2, 3, 2, 1, 2, 3], lead: [[73, 76, 78, 81], [78, 74, 69, 66], [73, 76, 81, 76], [80, 76, 71, 68]], pad: 'sawtooth', bass: 'sawtooth', arpW: 'triangle', drums: 'four' },
    // 11 Night chase: Bm – G – Em – F# (fastest, tense)
    { bpm: 132, chords: [[59, 62, 66, 71], [55, 59, 62, 67], [52, 55, 59, 64], [54, 58, 61, 66]], roots: [35, 31, 28, 30], arp: [0, 3, 2, 3, 1, 3, 2, 3], lead: [[78, 74, 71, 74], [79, 74, 71, 67], [76, 79, 83, 79], [78, 82, 85, 78]], pad: 'sawtooth', bass: 'square', arpW: 'square', drums: 'half' },
  ];
  const music = (() => {
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    let song = SONGS[0], SIX = 60 / song.bpm / 4, cur = 0;
    let out, delayIn, timer = null, next = 0, step = 0, running = false, ready = false;
    function setup() {
      const a = ctx();
      out = a.createGain(); out.gain.value = 0;
      const master = a.createGain(); master.gain.value = 0.5;
      out.connect(master).connect(comp);
      const len = a.sampleRate * 2.2, ir = a.createBuffer(2, len, a.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
      const verb = a.createConvolver(); verb.buffer = ir;
      const wet = a.createGain(); wet.gain.value = 0.28;
      out.connect(verb).connect(wet).connect(master);
      delayIn = a.createDelay(1); delayIn.delayTime.value = SIX * 3;
      const fb = a.createGain(); fb.gain.value = 0.3; const dl = a.createGain(); dl.gain.value = 0.28;
      delayIn.connect(fb).connect(delayIn); delayIn.connect(dl).connect(out);
      ready = true;
    }
    function note(f, t, dur, type, vol, cutoff, echo) {
      const o = ac.createOscillator(), flt = ac.createBiquadFilter(), gn = ac.createGain();
      o.type = type; o.frequency.value = f;
      flt.type = 'lowpass'; flt.frequency.value = cutoff;
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + 0.015); gn.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(flt).connect(gn).connect(out);
      if (echo) gn.connect(delayIn);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function hit(t, vol, type, freq, dur) {
      const s = ac.createBufferSource(); s.buffer = noiseBuf;
      const flt = ac.createBiquadFilter(); flt.type = type; flt.frequency.value = freq;
      const gn = ac.createGain(); gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      s.connect(flt).connect(gn).connect(out); s.start(t); s.stop(t + dur);
    }
    function kick(t, soft) {
      const o = ac.createOscillator(), gn = ac.createGain();
      o.frequency.setValueAtTime(soft ? 110 : 130, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.2);
      gn.gain.setValueAtTime(soft ? 0.26 : 0.34, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      o.connect(gn).connect(out); o.start(t); o.stop(t + 0.3);
    }
    function play(s16, t) {
      const bar = Math.floor(s16 / 16) % 4, pos = s16 % 16, chord = song.chords[bar], hot = state.intensity, d = song.drums;
      const padVol = song.pad === 'sawtooth' ? 0.022 : 0.045;
      if (pos === 0 || pos === 10) chord.forEach(m => note(hz(m), t, SIX * 9, song.pad, padVol, 900 + hot * 500));
      if (pos % 4 === 0) note(hz(song.roots[bar]), t, SIX * 3.5, song.bass, song.bass === 'sine' ? 0.2 : 0.09, 420);
      if (pos % 4 === 2 && d !== 'chill') note(hz(song.roots[bar] + 12), t, SIX * 1.6, song.bass, 0.06, 420);
      if (pos % 2 === 0 && (d !== 'chill' || pos % 4 === 2 || s16 % 32 >= 16)) note(hz(chord[song.arp[pos / 2] % chord.length] + 12), t, SIX * 2, song.arpW, song.arpW === 'square' ? 0.03 : 0.05, 2800, true);
      if (hot >= 1 && pos % 4 === 1 && s16 % 64 >= 32) note(hz(song.lead[bar][(pos >> 2) % 4]), t, SIX * 3.5, 'sine', 0.07, 4000, true);
      if (d === 'chill') { if (pos === 0 || pos === 9) kick(t, true); if (pos === 4 || pos === 12) hit(t, 0.07, 'bandpass', 1900, 0.16); if (pos % 4 === 2 || (hot >= 1 && pos % 2 === 1)) hit(t, 0.03, 'highpass', 7000, 0.05); }
      else if (d === 'drive') { if (pos % 4 === 0 || (hot >= 2 && pos === 14)) kick(t); if (pos === 4 || pos === 12) hit(t, 0.1, 'bandpass', 1700, 0.2); if (pos % 2 === 0 || hot >= 1) hit(t, pos % 4 === 2 ? 0.04 : 0.022, 'highpass', 8000, 0.04); }
      else if (d === 'four') { if (pos % 4 === 0) kick(t); if (pos === 4 || pos === 12) hit(t, 0.1, 'bandpass', 2000, 0.16); if (pos % 4 === 2 || (hot >= 1 && pos % 2 === 1)) hit(t, pos % 4 === 2 ? 0.045 : 0.02, 'highpass', 8500, 0.05); }
      else if (d === 'half') { if (pos === 0 || pos === 10 || (hot >= 2 && pos === 7)) kick(t); if (pos === 8) hit(t, 0.12, 'bandpass', 1600, 0.24); if (pos % 4 === 2 || (hot >= 1 && pos % 2 === 0)) hit(t, 0.028, 'highpass', 7800, 0.045); }
      else if (d === 'bounce') { if (pos === 0 || pos === 6 || pos === 8 || (hot >= 2 && pos === 14)) kick(t); if (pos === 4 || pos === 12) hit(t, 0.09, 'bandpass', 2200, 0.15); if (pos % 2 === 1 || hot >= 1) hit(t, 0.028, 'highpass', 7500, 0.045); }
      else { if (pos === 0 || pos === 8 || (hot >= 2 && pos === 11)) kick(t); if (pos === 4 || pos === 12) hit(t, 0.09, 'bandpass', 1800, 0.18); if (pos % 2 === 0 || hot >= 1) hit(t, pos % 4 === 2 ? 0.035 : 0.02, 'highpass', 7500, 0.045); }
    }
    function tick() { while (next < ac.currentTime + 0.3) { play(step, next); next += SIX; step = (step + 1) % 64; } }
    const m = {
      tracks: SONGS.length,
      start() {
        if (!state.save.music || !state.save.sound || state.blocked || running) return;
        if (!ready) setup();
        running = true; next = ac.currentTime + 0.1; step = 0;
        delayIn.delayTime.value = SIX * 3;
        out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(1, ac.currentTime, 0.8);
        timer = setInterval(tick, 60);
      },
      stop() {
        if (!running) return;
        running = false; clearInterval(timer);
        out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(0, ac.currentTime, 0.15);
      },
      // Switch to another loop (per world); fades the old one out and starts the new one on the next bar
      track(i) {
        if (i === cur) return;
        cur = i; song = SONGS[i]; SIX = 60 / song.bpm / 4;
        if (!running) return;
        m.stop(); setTimeout(() => { if (!running) m.start(); }, 350);
      },
      get running() { return running; },
    };
    return m;
  })();

  return {
    state, sfx, music,
    unlock() { if (on()) ctx(); },
    // Re-apply the sound/music flags (settings change, ad start/end, platform mute)
    apply() {
      if (state.save.music && state.save.sound && !state.blocked) music.start(); else music.stop();
      if (ac && state.blocked) ac.suspend(); else if (ac) ac.resume();
    },
  };
})();
