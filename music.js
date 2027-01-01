/* music.js: the music of a match in two layers, made with Web Audio (no files). The first layer plays during every match, the second one joins
   when a base is down to its last third. Volume: the shared music slider. Render-only.
     Music.init({ levels: () => GameUI.audio() });  Music.set({ on, theme: 'painted'|'medieval'|..., hot });   // call as often as you like */
(function (root) {
  'use strict';
  const Ctx = root.AudioContext || root.webkitAudioContext;
  let ctx = null, out = null, bus = [], noise = null, levels = () => ({ vol: () => 0 }), want = { on: false, theme: 'painted', hot: false }, next = 0, step = 0, timer = 0;
  const hz = n => 110 * Math.pow(2, n / 12);   // n = semitones above A2
  // bars of 16 steps. bass/lead: [step, semitone, length in steps]
  const SONGS = {
    // future: slow minor pulse with a synth line
    synth: {
      bpm: 92,
      bars: [[0, 0], [-4, -4], [-7, -7], [-2, -2]],                     // roots
      calm: (root0, bar, s) => [
        s % 4 === 0 && { w: 'sine', n: root0, len: 3, v: .22 },
        s === 0 && { w: 'sawtooth', n: root0 + 12, len: 16, v: .035, f: 500, a: .4 },
        s === 0 && { w: 'sawtooth', n: root0 + 19, len: 16, v: .025, f: 500, a: .6 },
        [2, 6, 11, 14].includes(s) && { w: 'triangle', n: root0 + 24 + [0, 3, 7, 10][[2, 6, 11, 14].indexOf(s)], len: 2, v: .05 }],
      hot: (root0, bar, s) => [
        s % 4 === 0 && { drum: 'kick', v: .45 }, s % 8 === 4 && { drum: 'snare', v: .16 }, s % 2 === 1 && { drum: 'hat', v: .06 },
        s % 2 === 0 && { w: 'square', n: root0 + 24 + [0, 7, 12, 7, 15, 12, 7, 3][s / 2], len: 1, v: .045, f: 2400 }],
    },
    // medieval: plucked strings on a five note scale, a flute, later taiko drums
    koto: {
      bpm: 76,
      bars: [[0, 0], [0, 0], [-4, -4], [-2, -2]],
      calm: (root0, bar, s) => [
        [0, 6, 8, 12].includes(s) && { w: 'triangle', n: 24 + [0, 5, 7, 12, 8, 7, 5, 1][(bar * 4 + [0, 6, 8, 12].indexOf(s)) % 8], len: 3, v: .09, pluck: true },
        s === 0 && { w: 'sine', n: root0, len: 12, v: .16 },
        bar % 2 === 1 && s === 4 && { w: 'sine', n: 31 + (bar > 1 ? 1 : 0), len: 10, v: .045, a: .25 }],
      hot: (root0, bar, s) => [
        [0, 3, 6, 8, 11].includes(s) && { drum: 'kick', v: .5 }, [12, 14, 15].includes(s) && { drum: 'kick', v: .22 }, s % 4 === 2 && { drum: 'hat', v: .05 },
        s % 2 === 0 && { w: 'triangle', n: 24 + [0, 7, 8, 7, 12, 8, 7, 5][s / 2], len: 1, v: .06, pluck: true }],
    },
  };
  function note(to, t, e, dur) {
    const g = ctx.createGain(), a = e.a || .01, end = t + dur * e.len * (e.pluck ? .8 : 1);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(e.v, t + a); g.gain.exponentialRampToValueAtTime(.0001, Math.max(end, t + a + .03));
    const o = ctx.createOscillator(); o.type = e.w; o.frequency.value = hz(e.n);
    if (e.f) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = e.f; o.connect(f); f.connect(g); } else o.connect(g);
    g.connect(to); o.start(t); o.stop(end + .1);
  }
  function drum(to, t, e) {
    const g = ctx.createGain(), len = e.drum === 'kick' ? .28 : e.drum === 'snare' ? .14 : .04;
    g.gain.setValueAtTime(e.v, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); g.connect(to);
    if (e.drum === 'kick') { const o = ctx.createOscillator(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(40, t + len); o.connect(g); o.start(t); o.stop(t + len); return; }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noise; f.type = 'highpass'; f.frequency.value = e.drum === 'hat' ? 7000 : 1500; s.connect(f); f.connect(g); s.start(t); s.stop(t + len);
  }
  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    const vol = want.on ? levels().vol('music') : 0;
    out.gain.setTargetAtTime(vol * .9, ctx.currentTime, .25);
    bus[1].gain.setTargetAtTime(want.hot ? 1 : 0, ctx.currentTime, .6);
    if (!(vol > 0)) { next = 0; return; }
    const song = SONGS[want.theme === 'medieval' ? 'koto' : 'synth'], dur = 15 / song.bpm;   // one sixteenth
    if (next < ctx.currentTime) next = ctx.currentTime + .05;
    while (next < ctx.currentTime + .35) {
      const bar = Math.floor(step / 16) % song.bars.length, s = step % 16, r = song.bars[bar][0];
      for (const [layer, list] of [[0, song.calm(r, bar, s)], [1, want.hot ? song.hot(r, bar, s) : []]]) for (const e of list) if (e) (e.drum ? drum : note)(bus[layer], next, e, dur);
      next += dur; step++;
    }
  }
  function wake() {
    if (!Ctx || !(levels().vol('music') > 0)) return;
    if (!ctx) {
      try { ctx = new Ctx(); } catch (e) { return; }
      out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
      bus = [ctx.createGain(), ctx.createGain()]; bus[1].gain.value = 0; for (const b of bus) b.connect(out);
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate / 2), ctx.sampleRate); const d = noise.getChannelData(0); let s = 7; for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1103515245) + 12345) | 0; d[i] = ((s >>> 16) & 0x7fff) / 16384 - 1; }
      timer = setInterval(schedule, 110);
    }
    if (ctx.state !== 'running') { const r = ctx.resume(); if (r && r.catch) r.catch(() => {}); }
  }
  root.Music = {
    init(o) {
      if (o.levels) levels = o.levels;
      for (const e of ['pointerdown', 'touchend', 'keydown']) root.addEventListener(e, wake, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (!ctx) return; const r = document.hidden ? ctx.suspend() : ctx.resume(); if (r && r.catch) r.catch(() => {}); });
    },
    set(o) { Object.assign(want, o); },
    state: () => ({ ctx: ctx ? ctx.state : 'none', step, on: want.on, hot: want.hot, theme: want.theme }),
  };
})(window);
