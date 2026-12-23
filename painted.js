/* "Painted" art style: rendered miniatures on a painted battlefield. Render-only, reads the game state and never changes it. */
(function (root) {
  const P = root.Paint, TYPES_ = ['infantry', 'vehicle', 'helicopter', 'rocketeer', 'artillery', 'air'];
  const names = ['ground', 'puddle', 'wire', 'teeth', 'crate', 'turret_p', 'turret_e', 'base_p', 'base_e'];
  for (const t of TYPES_) names.push(t + '_p', t + '_e');
  let loading = false;
  const parts = P.Particles(500), seen = new Map(), born = new Map();
  let last = 0, lastGame = null;
  const SIZE = { infantry: [1.08, .95], vehicle: [1.0, 1.05], helicopter: [1.3, 1.1], rocketeer: [1.02, .98], artillery: [1.12, 1.22], air: [1.42, 1.2] };

  const load = () => { if (!loading) { loading = true; P.load('assets/painted/', names); } };
  const ready = () => { load(); return !!(P.get('ground') && P.get('infantry_p') && P.get('base_p')); };

  function draw(ctx, g, v) {
    const { T, W, H, dpr, Sim, flipped, isMine, flash, aim } = v, { COLS, BASE_COLS, TYPES, VIS } = Sim;
    const now = performance.now() / 1000, dt = Math.min(.05, now - last || .016); last = now;
    if (g !== lastGame) { lastGame = g; seen.clear(); born.clear(); parts.clear(); }
    const Y = y => H - y * T, look = side => (isMine(side) ? '_p' : '_e'), teamCol = side => (isMine(side) ? '#35c8ff' : '#ff4438');
    // things with a face stay upright when the board is turned for player 2
    const upright = (x, y, f) => { ctx.save(); ctx.translate(x, y); if (flipped) ctx.rotate(Math.PI); f(); ctx.restore(); };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    if (flipped) { ctx.translate(W, H); ctx.rotate(Math.PI); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(P.get('ground'), 0, 0, W, H);
    ctx.fillStyle = 'rgba(4,8,14,.22)'; for (let c = 1; c < COLS; c += 2) ctx.fillRect(c * T, 0, T, H);
    ctx.fillStyle = 'rgba(150,200,255,.09)'; for (let c = 1; c < COLS; c++) ctx.fillRect(c * T - .5, 0, 1, H);
    for (const side of ['p', 'e']) { // team light over each home row
      const y = side === 'p' ? H : 0;
      P.light(ctx, teamCol(side), W / 2, y, W * .75, T * 1.7, .22);
    }
    // own spawn row: glowing pads
    const myRow = isMine('p') ? H - T : 0;
    for (let c = 0; c < COLS; c++) if (!BASE_COLS[v.mySide].includes(c)) {
      const x = c * T + T / 2, y = myRow + T / 2, a = .5 + .25 * Math.sin(now * 3 + c), dir = flipped ? -1 : 1;
      P.light(ctx, '#35c8ff', x, y + dir * T * .08, T * .5, T * .3, .28 * a + .1);
      ctx.strokeStyle = `rgba(110,220,255,${a})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, y + dir * T * .1, T * .34, T * .2, 0, 0, 7); ctx.stroke();
      upright(x, y - dir * T * .2, () => { ctx.fillStyle = `rgba(200,240,255,${a})`; ctx.beginPath(); ctx.moveTo(0, -T * .1); ctx.lineTo(T * .11, T * .04); ctx.lineTo(-T * .11, T * .04); ctx.fill(); });
    }
    for (const f of flash) { ctx.fillStyle = f.why === 'ok' ? `rgba(147,220,255,${.5 * (1 - f.age / .4)})` : `rgba(255,80,60,${.55 * (1 - f.age / .4)})`; ctx.fillRect(f.col * T, myRow, T, T); }

    // obstacles and crates
    for (const o of g.obst) {
      const x = o.col * T + T / 2, y = H - (o.row + .5) * T;
      if (o.type === 'puddle') upright(x, y, () => P.stand(ctx, 'puddle', 0, T * .36, T * .98, T * .75, { alpha: .9 }));
      else upright(x, y, () => { P.shadow(ctx, 0, T * .22, T * .38, T * .12, .5); P.stand(ctx, o.type, 0, T * .38, T * .96, T * .8); });
    }
    for (const c of g.crates) if (!c.taken) {
      const x = c.col * T + T / 2, y = Y(c.y);
      upright(x, y, () => {
        P.light(ctx, '#ffc94a', 0, 0, T * .55, T * .45, .4 + .2 * Math.sin(now * 4));
        ctx.strokeStyle = teamCol(c.side); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, T * .22, T * .34, T * .17, 0, 0, 7); ctx.stroke();
        P.stand(ctx, 'crate', 0, T * .34 + Math.sin(now * 3) * T * .03, T * .7, T * .66);
      });
    }

    // bases, machine gun nests
    for (const side of ['e', 'p']) {
      const cols = BASE_COLS[side], w = cols.length * T, cx = cols[0] * T + w / 2, cy = side === 'p' ? H - T / 2 : T / 2;
      const top = (side === 'p') === !flipped, lift = top ? T * .95 : T * .52;
      upright(cx, cy, () => { P.shadow(ctx, 4, lift - T * .16, w * .48, T * .26, .7); P.stand(ctx, 'base' + look(side), 0, lift, w * 1.1, T * 1.9); });
    }
    const shooting = {};
    for (const f of g.fx) if (f.turret) { const k = f.side + f.col; if (!shooting[k] || f.age < shooting[k].age) shooting[k] = f; }
    for (const side of ['p', 'e']) for (const c of BASE_COLS[side]) {
      const nx = c * T + T / 2, ny = side === 'p' ? H - T + T * .2 : T - T * .2, f = shooting[side + c];
      upright(nx, ny, () => { P.shadow(ctx, 2, T * .1, T * .2, T * .09); P.stand(ctx, 'turret' + look(side), 0, T * .2, T * .56, T * .46); });
      if (f && f.age < .09) P.light(ctx, '#ffd870', nx, ny + (side === 'p' ? -T * .16 : T * .16), T * .2, T * .2, 1);
    }
    for (const side of ['p', 'e']) { // base health
      const cols = BASE_COLS[side], b = g.base[side], f = Math.max(0, b.hp / b.max), bx = cols[0] * T + 8, bw = cols.length * T - 16, by = side === 'p' ? H - 7 : 2;
      ctx.fillStyle = 'rgba(3,6,10,.85)'; ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, 8);
      ctx.fillStyle = f > .5 ? teamCol(side) : f > .25 ? '#fbbf24' : '#f87171'; ctx.fillRect(bx, by, bw * f, 5);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(bx, by, bw * f, 1.5);
      if (f < .5) parts.emit(bx + bw * .5, side === 'p' ? H - T * .5 : T * .5, Math.random() < dt * (f < .25 ? 14 : 5) ? 1 : 0, { a: -1.57, spread: .4, v0: 8, v1: 24, c: P.SMOKE, add: false, r0: T * .08, r1: T * .16, grow: T * .2, jx: bw * .35, l0: 1, l1: 2 });
    }

    // units: appear, move, die
    const alive = new Set();
    for (const u of g.units) {
      alive.add(u.id);
      const x = u.col * T + T / 2, y = Y(u.y), prev = seen.get(u.id);
      if (!prev) { born.set(u.id, now); parts.emit(x, y + T * .25, 14, { v0: 20, v1: 70, flat: .45, c: P.DUST, add: false, r0: T * .06, r1: T * .14, grow: T * .2, drag: 3, l0: .3, l1: .7 }); }
      seen.set(u.id, { x, y, hp: u.hp, side: u.side, type: u.type, moved: prev ? Math.abs(y - prev.y) > .01 : false, hit: prev && u.hp < prev.hp - .5 ? now : prev ? prev.hit : 0 });
    }
    for (const [id, s] of seen) if (!alive.has(id)) {
      const big = s.type === 'vehicle' || s.type === 'artillery' || s.type === 'air' || s.type === 'helicopter';
      parts.emit(s.x, s.y, big ? 36 : 20, { v0: 30, v1: big ? 160 : 100, g: 90, c: P.FIRE, r0: T * .05, r1: T * (big ? .17 : .11), l0: .3, l1: .9 });
      parts.emit(s.x, s.y, big ? 14 : 8, { v0: 10, v1: 50, c: P.SMOKE, add: false, r0: T * .12, r1: T * .24, grow: T * .25, drag: 1.5, l0: .6, l1: 1.4 });
      seen.delete(id); born.delete(id);
    }
    const sorted = g.units.slice().sort((a, b) => (TYPES[a.type].cls === 'air') - (TYPES[b.type].cls === 'air') || (flipped ? b.y - a.y : a.y - b.y) * -1);
    for (const u of sorted) {
      const s = seen.get(u.id), air = TYPES[u.type].cls === 'air', x = u.col * T + T / 2, y = Y(u.y), sz = SIZE[u.type], mine = isMine(u.side);
      const age = now - (born.get(u.id) || 0), pop = age < .25 ? .6 + age * 1.6 : 1;
      const foot = TYPES[u.type].cls === 'foot';
      upright(x, y, () => {
        const bob = air ? Math.sin(now * 3 + u.id) * T * .05 - T * .2 : s.moved && foot ? -Math.abs(Math.sin(now * 9 + u.id)) * T * .05 : 0;
        P.shadow(ctx, air ? T * .1 : 0, air ? T * .42 : T * .27, T * (air ? .34 : .34), T * .14, air ? .55 : .75);
        if (!air) {
          P.light(ctx, teamCol(u.side), 0, T * .25, T * .5, T * .28, .42);
          ctx.strokeStyle = teamCol(u.side); ctx.globalAlpha = .85; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(0, T * .27, T * .37, T * .18, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
        } else P.light(ctx, teamCol(u.side), 0, bob + T * .1, T * .55, T * .4, .3);
        P.stand(ctx, u.type + look(u.side), 0, T * .38 + bob, T * sz[0] * pop, T * sz[1] * pop, { flash: s.hit ? 1 - (now - s.hit) / .12 : 0 });
      });
      if (!foot && !air && s.moved && Math.random() < dt * 9) parts.emit(x, y + (u.side === 'p' ? T * .3 : -T * .1), 1, { v0: 2, v1: 12, c: P.DUST, add: false, alpha: .35, r0: T * .06, r1: T * .1, grow: T * .2, l0: .5, l1: 1 });
      const f = u.hp / TYPES[u.type].hp;
      upright(x, y, () => {
        const bw = T * .56, by = -T * (air ? .9 : .68);
        ctx.fillStyle = 'rgba(3,6,10,.85)'; ctx.fillRect(-bw / 2 - 1, by - 1, bw + 2, 6);
        ctx.fillStyle = f > .5 ? (mine ? '#4ade80' : '#ff6a55') : f > .25 ? '#fbbf24' : '#f87171'; ctx.fillRect(-bw / 2, by, bw * f, 4);
      });
    }

    // shots: same paths as the classic style, drawn as light
    for (const f of g.fx) {
      const V = VIS[f.type]; if (!V) continue;
      const x1c = f.col1 * T + T / 2, x0c = f.col * T + T / 2, y0c = Y(f.y0), y1 = Y(f.y1) - T * .05;
      const travel = (Math.hypot(f.col1 - f.col, f.y1 - f.y0) || .01) / V.speed, col = V.tracer ? '#ffd870' : isMine(f.side) ? '#55d6ff' : '#ff5a3c';
      for (let k = 0; k < V.n; k++) {
        const p = (f.age - k * V.gap) / travel; if (p < 0) continue;
        const off = (V.n > 1 ? (k - (V.n - 1) / 2) * T * .16 : 0), x0 = x0c + off, x1 = x1c + off * .4, r = Math.max(1.6, V.r * T);
        const y0 = y0c - T * (f.air ? .25 : .1);
        const big = V.arc || f.type === 'air';
        if (p >= 1) {
          const q = (f.age - k * V.gap - travel) / .12; if (q > 1) continue;
          P.light(ctx, '#ffb13a', x1, y1, r * (3 + q * (big ? 9 : 4)), r * (3 + q * (big ? 9 : 4)), 1 - q);
          if (q < .3 && Math.random() < .5) parts.emit(x1, y1, big ? 8 : 2, { v0: 30, v1: big ? 140 : 80, g: 160, c: P.FIRE, r0: 1.5, r1: big ? T * .1 : T * .05, l0: .2, l1: .5 });
          continue;
        }
        let px = x0 + (x1 - x0) * p, py = y0 + (y1 - y0) * p;
        if (V.arc) { P.shadow(ctx, px, py, r, r * .5, .5); py -= Math.sin(Math.PI * p) * T * 1.1; }
        const a = Math.atan2(y1 - y0 - (V.arc ? Math.cos(Math.PI * p) * Math.PI * T * 1.1 : 0), x1 - x0);
        ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.globalCompositeOperation = 'lighter';
        if (V.rocket) { P.blob(ctx, '#ff8a1e', -r * 2.6, 0, r * 4, r * 1.5); P.blob(ctx, '#fff1c0', 0, 0, r * 1.6); if (Math.random() < .4) parts.emit(px, py, 1, { v0: 2, v1: 10, c: P.SMOKE, add: false, alpha: .4, r0: r, r1: r * 1.6, grow: r * 3, l0: .3, l1: .7 }); }
        else { const len = V.tracer ? T * .18 : r * 4.5; P.blob(ctx, col, -len * .35, 0, len, r * 1.5); P.blob(ctx, '#ffffff', 0, 0, r * 1.1); }
        ctx.restore();
      }
    }
    parts.draw(ctx, dt);
    for (const p of g.pops) {
      const px = Math.min(W - T * .6, Math.max(T * .6, p.col * T + T / 2)), py = Y(p.y) - p.age * T * 1.2 + (p.side === 'p' ? T * .6 : -T * .6);
      upright(px, py, () => { ctx.globalAlpha = Math.max(0, 1 - p.age / 1.2); ctx.fillStyle = '#ffd35a'; ctx.strokeStyle = '#0b1017'; ctx.lineWidth = 3.5; ctx.font = `800 ${Math.floor(T / 2.1)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeText(p.text, 0, 0); ctx.fillText(p.text, 0, 0); ctx.globalAlpha = 1; });
    }
  }
  root.Painted = { load, ready, draw };
})(window);
