/* fx.js: what lies over the field in every theme: damage on the bases, the fall of a base, orders, the marks of the enemy commanders
   and the count on crowded spots. Render-only: reads the game state and never changes it. No state of its own, everything follows from the game and the clock. */
(function (root) {
  const TAU = 6.2832;
  // v = { T, W, H, flipped, isMine, now (seconds), calm, endAge (seconds since the match ended, or null) }
  // a soft round puff, one picture per colour, drawn at any size
  const puffs = {};
  function puffOf(col) {
    if (puffs[col]) return puffs[col];
    const c = document.createElement('canvas'), k = c.getContext('2d'); c.width = c.height = 64;
    const gr = k.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, col); gr.addColorStop(.55, col + 'b0'); gr.addColorStop(1, col + '00'); k.fillStyle = gr; k.fillRect(0, 0, 64, 64);
    return (puffs[col] = c);
  }
  function draw(ctx, g, v) {
    if (g.rules < 5) return;
    const { T, W, H, flipped, calm } = v, now = calm ? 0 : v.now;
    const SX = col => (flipped ? W - (col * T + T / 2) : col * T + T / 2), SY = y => (flipped ? y * T : H - y * T);
    const blob = (x, y, r, col, a) => { ctx.globalAlpha = a; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
    const puff = (x, y, r, col, a) => { ctx.globalAlpha = Math.max(0, Math.min(1, a)); ctx.drawImage(puffOf(col), x - r, y - r, 2 * r, 2 * r); };
    const flame = (x, y, r, k) => {
      const f = 1 + .25 * Math.sin(now * 13 + k * 2.1);
      for (const [col, s] of [['#ff5a1f', 1], ['#ffab2e', .66], ['#fff2b0', .34]]) {
        ctx.globalAlpha = .92; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - r * s, y);
        ctx.quadraticCurveTo(x - r * s, y - r * s * 1.2, x + r * .2 * Math.sin(now * 9 + k), y - r * s * 2.5 * f); ctx.quadraticCurveTo(x + r * s, y - r * s * 1.2, x + r * s, y); ctx.arc(x, y, r * s, 0, Math.PI); ctx.fill();
      }
    };
    ctx.save();
    // ---------- damaged bases: stage 1 smoke and cracks, stage 2 fire ----------
    for (const side of ['p', 'e']) {
      const cols = Sim.BASE_COLS[side], mine = v.isMine(side), xs = cols.map(SX), x0 = Math.min(...xs) - T / 2, w = cols.length * T, y = mine ? H - T * .35 : T * .75;
      const stage = g.base[side].stage;
      if (stage >= 1) {
        ctx.globalAlpha = .75; ctx.strokeStyle = '#05070a'; ctx.lineWidth = 2;
        for (let k = 0; k < (stage >= 2 ? 6 : 3); k++) { let px = x0 + w * ((k * .37 + .11) % 1), py = y - T * .35; ctx.beginPath(); ctx.moveTo(px, py); for (let j = 1; j < 4; j++) { px += T * .12 * (j % 2 ? 1 : -1); py += T * .18; ctx.lineTo(px, py); } ctx.stroke(); }
        for (let k = 0; k < (stage >= 2 ? 3 : 2); k++) {   // smoke columns
          const cx = x0 + w * (.18 + .33 * k + (stage >= 2 ? 0 : .12));
          for (let j = 0; j < 5; j++) { const p = (now * .35 + j / 5 + k * .13) % 1; puff(cx + T * .25 * Math.sin(p * 4 + k), y - T * .15 - p * T * 1.5, T * (.22 + .34 * p), stage >= 2 ? '#101216' : '#c3cad4', (stage >= 2 ? 1 : .9) * (1 - p)); }
          if (stage >= 2) flame(cx, y, T * .15, k);
        }
      }
    }
    // marks on the health bar of each base at one and two thirds: where it fires back
    for (const side of ['p', 'e']) {
      const xs = Sim.BASE_COLS[side].map(SX), x0 = Math.min(...xs) - T / 2 + 8, bw = xs.length * T - 16, by = v.isMine(side) ? H - 8 : 1;
      ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; for (const f of [1 / 3, 2 / 3]) ctx.fillRect(x0 + bw * f - 1, by, 2, 7);
    }
    // ---------- dug in guns, units in the night ----------
    const trick = Sim.trickOf(g);
    if (trick === 'dug') for (const u of g.units) if (u.side === 'e' && u.type === 'artillery' && u.still) {
      const x = SX(u.col), y = SY(u.y) + T * .34, dir = v.isMine('e') ? -1 : 1;
      ctx.globalAlpha = 1; ctx.fillStyle = '#b59b6a'; ctx.strokeStyle = '#3d2f18'; ctx.lineWidth = 1;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(x + i * T * .17, y + dir * (i * i) * T * .022, T * .1, T * .065, i * dir * .25, 0, TAU); ctx.fill(); ctx.stroke(); }
    }
    if (trick === 'night') for (const u of g.units) if (u.side === 'e' && !g.units.some(o => o.side === 'p' && Math.abs(o.col - u.col) <= 1 && Math.abs(o.y - u.y) <= Sim.rr(g).trick.night)) {
      const x = SX(u.col), y = SY(u.y);
      ctx.globalAlpha = .9; ctx.fillStyle = '#dfe6ff'; ctx.beginPath(); ctx.arc(x - T * .3, y - T * .36, T * .11, .6, 4.9); ctx.arc(x - T * .25, y - T * .39, T * .085, 4.6, .9, true); ctx.fill();
    }
    // ---------- more than four units in one spot: how many of them are whose ----------
    for (let c = 0; c < Sim.COLS; c++) {
      const lane = g.units.filter(u => u.col === c).sort((a, b) => a.y - b.y);
      for (let i = 0; i < lane.length;) {
        let j = i + 1; while (j < lane.length && lane[j].y - lane[j - 1].y < .65) j++;
        const n = { p: 0, e: 0 }; for (let k = i; k < j; k++) n[lane[k].side]++;
        const y = (lane[i].y + lane[j - 1].y) / 2;
        i = j;
        if (n.p + n.e < 5) continue;   // up to four are drawn side by side (painted.js spread)
        for (const side of ['p', 'e']) if (n[side] >= 2) {
          const x = SX(c) - T * .36, yy = SY(y) + (v.isMine(side) ? T * .2 : -T * .2);
          blob(x, yy, Math.max(10, T * .21), v.isMine(side) ? '#1d4ed8' : '#b91c1c', 1);
          ctx.fillStyle = '#fff'; ctx.font = 'bold ' + Math.max(14, Math.floor(T * .3)) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n[side]), x, yy + .5);
        }
      }
    }
    // ---------- smoke of an order: the three lanes where the other side holds its fire ----------
    for (const m of g.smoke) {
      const a = Math.min(1, m.left / 1.2);
      for (let c = Math.max(0, m.col - 1); c <= Math.min(Sim.COLS - 1, m.col + 1); c++) for (let k = 0; k < 11; k++) {
        const yy = (k + .5) * H / 11 + T * .2 * Math.sin(now * 1.3 + k + c), xx = SX(c) + T * .22 * Math.sin(now * .9 + k * 1.7 + c);
        puff(xx, yy, T * .85, '#c9d2dc', .42 * a);
      }
    }
    // ---------- one-off effects ----------
    for (const b of g.booms) {
      const t = b.age, p = Math.min(1, t / 1.4);
      if (b.kind === 'volley') {
        const x = SX(Sim.BASE_COLS[b.side][1]), y = v.isMine(b.side) ? H - T * .6 : T * .9;
        ctx.globalAlpha = (1 - p) * .95; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4 + 8 * (1 - p); ctx.beginPath(); ctx.arc(x, y, T * (.4 + Sim.rr(g).stage.reach * Math.min(1, t / .5)), 0, TAU); ctx.stroke();
        if (!calm && t < .25) blob(x, y, T * 2.2, '#fff2c0', .5 * (1 - t / .25));
      } else if (b.kind === 'strike') {
        for (let c = Math.max(0, b.col - 1); c <= Math.min(Sim.COLS - 1, b.col + 1); c++) for (let k = 0; k < 6; k++) {
          const s = t - .08 * k - .05 * (c - b.col + 1); if (s < 0 || s > .7) continue;
          const x = SX(c), y = H * (k + .5) / 6;
          puff(x, y - T * s, T * (.3 + s * .8), '#2b2f36', .8 * (1 - s / .7));
          if (!calm) { puff(x, y, T * (.35 + s * 1.1), '#ff8a1f', 1 - s / .7); puff(x, y, T * (.18 + s * .5), '#fff1b0', 1 - s / .45); }
        }
      } else if (b.kind === 'repair') {
        const y = v.isMine(b.side) ? H - T * .6 : T * .9;
        ctx.globalAlpha = 1 - p; ctx.fillStyle = '#7dffcf';
        for (let k = 0; k < 5; k++) { const x = SX(Sim.BASE_COLS[b.side][k % 3]) + T * .2 * (k % 2 ? 1 : -1), yy = y - p * T * 1.2 - (k % 3) * T * .18, r = T * .15; ctx.fillRect(x - r, yy - r / 3, 2 * r, 2 * r / 3); ctx.fillRect(x - r / 3, yy - r, 2 * r / 3, 2 * r); }
      }
    }
    // ---------- the fall of the base ----------
    if (g.over && v.endAge !== null) {
      const side = g.over === 'win' ? 'e' : 'p', cols = Sim.BASE_COLS[side], xs = cols.map(SX), x0 = Math.min(...xs) - T / 2, w = cols.length * T, y = v.isMine(side) ? H - T * .6 : T * .8, t = v.endAge;
      ctx.globalAlpha = Math.min(.8, t * .7); ctx.fillStyle = '#0a0806'; ctx.beginPath(); ctx.ellipse(x0 + w / 2, y + T * .2, w * .55, T * .75 * Math.min(1, t), 0, 0, TAU); ctx.fill();
      for (let k = 0; k < 14; k++) {
        const s = t - k * .085; if (s < 0) continue;
        const x = x0 + w * ((k * .618) % 1), yy = y - T * .5 * ((k * .377) % 1) + T * .25;
        if (s < .45 && !calm) { puff(x, yy, T * (.35 + s * 2), '#ff7a1a', 1 - s / .45); puff(x, yy, T * (.2 + s), '#fff1b0', 1 - s / .45); }
        puff(x + T * .3 * Math.sin(k), yy - s * T * .9, T * (.3 + s * .6), '#16181d', .85 - s * .3);
        if (s > .3 && k % 2) flame(x, yy + T * .2, T * .16, k);
      }
      if (!calm && t < .18) { ctx.globalAlpha = .45 * (1 - t / .18); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
    }
    ctx.restore();
  }
  root.Fx = { draw };
})(window);
