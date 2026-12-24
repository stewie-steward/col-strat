/* audio.js v2 - shared sound for the games: short synthesised sounds with Web Audio, no files. Render-only: never touches the rules.
   The game brings its own list, this file plays it:

     GameAudio.init({ sounds: LIST, levels: () => GameUI.audio() });        once, before the first tap
     GameAudio.play('hit', { vol: .8, pitch: 1.1, pan: -.3 });              any time; does nothing while muted or before the first tap

   A sound is a list of layers, or { layers, gap, prio }:
     { w: 'sine' | 'triangle' | 'square' | 'sawtooth' | 'noise', f: 440, to: 110, t: .2, v: .3, d: 0, a: .004, q: 1, type: 'lowpass' }
     w wave, f start frequency (noise: of its filter), to end frequency, t length in s, v volume 0..1, d delay in s, a attack in s, q and type of the noise filter
     gap   shortest time between two of the same sound in s (default .06)       prio   0 small, 1 normal, 2 important (still played when all voices are busy)
   A bed is a sound that goes on (wind, rain): { bed: true, f: 400, q: .6, type: 'lowpass', v: .06, sway: .3 }, driven by GameAudio.bed('rain', 0..1), called as often
   as you like; 0 or no call for a second lets it fade out.
   Levels come from the shared settings play.audio (SPEC section 7): master x sfx, mute. */
(function (root) {
  'use strict';
  const MAX = 8;                       // sounds at the same time
  let ctx = null, out = null, list = {}, levels = () => ({ vol: () => .64 }), noise = null, live = [];
  const last = {}, beds = {};
  const Ctx = root.AudioContext || root.webkitAudioContext;

  function chain(c) {                  // everything through one gain and a compressor, so many sounds together do not distort
    const g = c.createGain(), k = c.createDynamicsCompressor(); k.threshold.value = -14; k.ratio.value = 6; k.release.value = .12; g.connect(k); k.connect(c.destination); return g;
  }
  function noiseOf(c) {
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); let s = 1;
    for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1103515245) + 12345) | 0; d[i] = ((s >>> 16) & 0x7fff) / 16384 - 1; }
    return b;
  }
  const spec = n => { const s = list[n]; return !s || s.bed ? null : Array.isArray(s) ? { layers: s } : s; };
  const length = s => Math.max(...s.layers.map(l => (l.d || 0) + (l.a || .004) + l.t));
  function build(c, dest, buf, s, o, at) {
    const p = o.pitch || 1; let to = dest;
    if (o.pan && c.createStereoPanner) { to = c.createStereoPanner(); to.pan.value = Math.max(-1, Math.min(1, o.pan)); to.connect(dest); }
    for (const l of s.layers) {
      const t0 = at + (l.d || 0), a = l.a || .004, t1 = t0 + a + l.t, g = c.createGain(), v = Math.max(.0002, l.v * (o.vol === undefined ? 1 : o.vol));
      g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(.0001, t1); g.connect(to);
      let src, par;
      if (l.w === 'noise') {
        src = c.createBufferSource(); src.buffer = buf; src.loop = true; const f = c.createBiquadFilter(); f.type = l.type || 'lowpass'; f.Q.value = l.q || .8; src.connect(f); f.connect(g); par = f.frequency;
      } else { src = c.createOscillator(); src.type = l.w; src.connect(g); par = src.frequency; }
      par.setValueAtTime(l.f * p, t0); if (l.to) par.exponentialRampToValueAtTime(Math.max(20, l.to * p), t1);
      if (l.w === 'noise') src.start(t0, Math.random() * .5); else src.start(t0);
      src.stop(t1 + .02);
    }
  }
  // a browser lets sound start only inside a tap; iOS stops it again in the background and after a call, so every tap tries again
  function wake() {
    if (!Ctx) return;
    if (!ctx) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}      // iPhone: own music goes on, the silent switch counts
      try { ctx = new Ctx(); } catch (e) { return; }
      out = chain(ctx); noise = noiseOf(ctx);
    }
    if (ctx.state !== 'running') { const r = ctx.resume(); if (r && r.catch) r.catch(() => {}); }
  }
  function sound(n, o, vol) {
    const s = spec(n); if (!s || !ctx || ctx.state !== 'running' || !(vol > 0)) return false;
    const now = ctx.currentTime, prio = s.prio === undefined ? 1 : s.prio;
    if (now - (last[n] === undefined ? -9 : last[n]) < (s.gap === undefined ? .06 : s.gap)) return false;
    live = live.filter(t => t > now); if (live.length >= MAX - (prio === 0 ? 3 : 0) && prio < 2) return false;    // the last three voices are kept for more important sounds
    last[n] = now; live.push(now + length(s));
    build(ctx, out, noise, s, { vol: vol * (o.vol === undefined ? 1 : o.vol), pan: o.pan, pitch: (o.pitch || 1) * (.96 + Math.random() * .08) }, now + .005);
    A.played[n] = (A.played[n] || 0) + 1; return true;
  }
  function bed(n, level) {
    const s = list[n]; if (!s || !ctx || ctx.state !== 'running') return;
    let b = beds[n]; const now = ctx.currentTime, v = Math.max(0, Math.min(1, level)) * s.v * levels().vol('sfx');
    if (!b) {
      if (!(v > 0)) return;
      b = beds[n] = { g: ctx.createGain(), src: ctx.createBufferSource(), f: ctx.createBiquadFilter(), v: -1, t: 0 };
      b.src.buffer = noise; b.src.loop = true; b.f.type = s.type || 'lowpass'; b.f.frequency.value = s.f; b.f.Q.value = s.q || .7; b.g.gain.value = 0;
      if (s.sway) { const o = ctx.createOscillator(), m = ctx.createGain(); o.frequency.value = .13; m.gain.value = s.f * s.sway; o.connect(m); m.connect(b.f.frequency); o.start(); }
      b.src.connect(b.f); b.f.connect(b.g); b.g.connect(out); b.src.start();
    }
    b.seen = now;
    if (Math.abs(v - b.v) > .0005 && now - b.t > .1) { b.v = v; b.t = now; b.g.gain.setTargetAtTime(v, now, .4); }
  }
  setInterval(() => { if (ctx && ctx.state === 'running') for (const n in beds) { const b = beds[n]; if (b.v > 0 && ctx.currentTime - b.seen > 1) { b.v = 0; b.g.gain.setTargetAtTime(0, ctx.currentTime, .3); } } }, 500);
  const A = {
    bed,
    played: {},                        // how often each sound was really played (tests)
    init(o) {
      list = o.sounds || {}; if (o.levels) levels = o.levels;
      for (const e of ['pointerdown', 'touchend', 'keydown', 'click']) root.addEventListener(e, wake, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (!ctx) return; const r = document.hidden ? ctx.suspend() : ctx.resume(); if (r && r.catch) r.catch(() => {}); });
    },
    play: (n, o) => (ctx ? sound(n, o || {}, levels().vol('sfx')) : false),
    // for the settings screen: one sound with levels that are not saved yet
    test(n, lv) { wake(); const go = () => sound(n, {}, lv.mute ? 0 : lv.master * lv.sfx); if (ctx && ctx.state !== 'running') ctx.resume().then(go, () => {}); else go(); },
    names: () => Object.keys(list).filter(n => !list[n].bed),
    state: () => (ctx ? ctx.state : 'none'),
    // measure a sound without a loudspeaker: { peak, rms, seconds }
    async measure(n) {
      const s = spec(n), O = root.OfflineAudioContext || root.webkitOfflineAudioContext, sec = length(s) + .1, c = new O(1, Math.ceil(44100 * sec), 44100);
      build(c, chain(c), noiseOf(c), s, { vol: 1 }, .005); const d = (await c.startRendering()).getChannelData(0); let peak = 0, sum = 0;
      for (const v of d) { peak = Math.max(peak, Math.abs(v)); sum += v * v; } return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(3), seconds: +length(s).toFixed(2) };
    }
  };
  root.GameAudio = A;
})(window);
