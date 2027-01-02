/* Painted art styles: a painted battlefield with rendered figures, light, weather and see-through cover.
   Two themes share this renderer and differ only in the THEMES data: futuristic samurai (id "painted") and medieval samurai ("medieval").
   Render-only: reads the game state and never changes it. Everything is drawn in screen space, so the light stays on the same side when the board is turned for player 2. */
(function (root) {
  const P = root.Paint, F = root.Figures, UNITS = ['infantry', 'vehicle', 'helicopter', 'rocketeer', 'artillery', 'air'];
  // where the turning rotor sits on a helicopter picture without blades: hub (share of width and height), radius (share of width), flatness
  const ROTOR = { helicopter_p: [.512, .125, .5, .25], helicopter_e: [.53, .1, .5, .25] };
  const NAMES = ['board', 'puddle', 'wire', 'teeth', 'crate', 'turret_p', 'turret_e', 'base_p', 'base_e'];
  for (const t of UNITS) NAMES.push(t + '_p', t + '_e', 'icon_' + t);
  NAMES.push('loader_p', 'loader_e');
  // foot teams are drawn from single figures: [dx, dy towards the enemy, picture, scale] in tiles
  const TEAMS = { infantry: [[0, .2, 'infantry', 1], [-.26, -.1, 'infantry', 1], [.26, -.12, 'infantry', 1]], rocketeer: [[-.13, .06, 'rocketeer', 1], [.22, -.12, 'loader', .92]] };

  // ---------- themes as data ----------
  const THEMES = {
    painted: {   // futuristic samurai: night, neon, drifting fog, sparks
      dir: 'assets/painted/', night: true,
      team: { p: '#45d6ff', e: '#ff3348' }, hpMine: '#5eead4', hpFoe: '#ff4d5e',
      names: { infantry: 'Infantry', vehicle: 'Tank', helicopter: 'Helicopter', rocketeer: 'Rocketeer', artillery: 'Artillery', air: 'Bomber' },
      size: { infantry: [.62, .82], vehicle: [1.25, 1.2], helicopter: [1.5, 1.25], rocketeer: [.68, .86], artillery: [1.3, 1.3], air: [1.7, 1.4] },
      pool: .44,                                   // team light under each unit
      shadow: { k: -.34, s: -.24, a: .34, col: '#02060d' },
      grade: [['rgba(20,40,70,.04)', 'rgba(2,4,12,.3)']],
      fog: { col: [150, 190, 230], a: .1, speed: 7 },
      motes: { n: .9, col: ['#7de6ff', '#bff4ff', '#ff6a7a'], add: true },
      rain: true,
      shots: { infantry: 'bolt', vehicle: 'bolt', helicopter: 'bolt', turret: 'bolt', rocketeer: 'rocket', artillery: 'orb', air: 'orb' },
      bolt: { p: '#55e1ff', e: '#ff4057' }, impact: '#9ff3ff', impactFoe: '#ff9aa6',
      dust: ['#5c6878', '#748294', '#4b5563'], smoke: ['#3d4450', '#555e6b', '#2c323b'], fire: ['#9ff3ff', '#55d6ff', '#ffffff', '#ff4d6d'],
      pad: '#45d6ff', popCol: '#7df2ff', font: '800 {s}px system-ui'
    },
    medieval: {  // medieval samurai (Sengoku): golden late-afternoon light, drifting cloud shadows, cherry petals, gun smoke
      dir: 'assets/medieval/', night: false,
      team: { p: '#4f7dff', e: '#ff4a36' }, hpMine: '#86efac', hpFoe: '#ff6a4d',
      names: { infantry: 'Ashigaru', vehicle: 'Cavalry', helicopter: 'Glider', rocketeer: 'Fire arrows', artillery: 'Cannon', air: 'War kite' },
      size: { infantry: [.62, .82], vehicle: [1.1, 1.25], helicopter: [1.55, 1.25], rocketeer: [.68, .86], artillery: [1.3, 1.25], air: [1.65, 1.45] },
      pool: 0,
      shadow: { k: -.62, s: -.3, a: .42, col: '#1d1205' },
      grade: [['rgba(255,200,120,.10)', 'rgba(40,18,0,.42)']],
      fog: { col: [40, 26, 10], a: .2, speed: 5, clouds: true },
      motes: { n: 1.1, col: ['#ffc0d6', '#ffd6e4', '#f7a8c4'], petals: true },
      rain: false,
      shots: { infantry: 'ball', vehicle: 'ball', helicopter: 'arrow', turret: 'arrow', rocketeer: 'firearrow', artillery: 'cannon', air: 'bomb' },
      bolt: { p: '#2a2016', e: '#2a2016' }, impact: '#ffcf7a', impactFoe: '#ffcf7a',
      dust: ['#a2906f', '#8b7a5c', '#bba57f'], smoke: ['#cfc8bc', '#b9b1a5', '#e3ddd2'], fire: ['#ffd35a', '#ff9a2a', '#ff5a14', '#fff1c0'],
      pad: '#ffd27a', popCol: '#ffd35a', font: '800 {s}px Georgia, serif'
    }
  };
  const has = id => !!THEMES[id];
  // Paint keeps one picture per name, so each theme loads into its own namespace
  const loading = {};
  const key = (id, n) => id + '/' + n;
  const loadNS = id => {
    if (loading[id]) return; loading[id] = true;
    const th = THEMES[id];
    for (const n of NAMES) { const im = new Image(); im.onload = () => { im.ok = true; }; im.src = th.dir + n + '.webp'; pics[key(id, n)] = im; }
    F.load('assets/', id);
  };
  const pics = {};
  const pic = (id, n) => { const im = pics[key(id, n)]; return im && im.ok ? im : null; };
  // every picture of a theme has arrived or failed (the demo pages wait for it)
  const loaded = id => { loadNS(id); return NAMES.every(n => pics[key(id, n)].complete) && F.loaded(id); };
  const ready = id => { id = has(id) ? id : 'painted'; loadNS(id); return !!(pic(id, 'board') && pic(id, 'infantry_p') && pic(id, 'base_p') && pic(id, 'base_e')); };
  const label = (id, t) => (has(id) ? THEMES[id].names[t] : null);
  const icon = (id, t) => (has(id) ? THEMES[id].dir + 'icon_' + t + '.webp' : null);

  // ---------- cached scaling, silhouettes ----------
  const cache = new Map(), sil = new Map();
  function scaled(im, maxW, maxH, dpr) {
    const s = Math.min(maxW / im.width, maxH / im.height), w = Math.max(1, Math.round(im.width * s * dpr)), h = Math.max(1, Math.round(im.height * s * dpr)), k = im.src + ':' + w + 'x' + h;
    let e = cache.get(k);
    if (!e) {
      let src = im, sw = im.width, sh = im.height;
      while (sw > w * 2) { const c = document.createElement('canvas'); c.width = sw >> 1; c.height = sh >> 1; c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); src = c; sw = c.width; sh = c.height; }
      e = document.createElement('canvas'); e.width = w; e.height = h; const g = e.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
      e.key = k; if (cache.size > 400) { cache.clear(); sil.clear(); }
      cache.set(k, e);
    }
    return e;
  }
  function tinted(c, col) {
    const k = c.key + col; let s = sil.get(k);
    if (!s) { s = document.createElement('canvas'); s.width = c.width; s.height = c.height; const g = s.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); sil.set(k, s); }
    return s;
  }

  // a silhouette laid on the ground away from the light, made once per picture size; fx = where the foot point lies
  const shears = new Map();
  function sheared(c, sh) {
    const k = c.key + sh.k; let e = shears.get(k);
    if (!e) {
      const s = tinted(c, sh.col), w = c.width, h = c.height, dx = Math.abs(sh.k) * h;
      e = document.createElement('canvas'); e.width = Math.ceil(w + dx); e.height = Math.max(1, Math.ceil(Math.abs(sh.s) * h));
      const g = e.getContext('2d'); g.setTransform(1, 0, sh.k, sh.s, w / 2, 0); g.drawImage(s, -w / 2, -h, w, h); e.fx = w / 2;
      if (shears.size > 300) shears.clear();
      shears.set(k, e);
    }
    return e;
  }

  // ---------- soft noise for fog and cloud shadows (made once) ----------
  let fogCan = null;
  function fogTex() {
    if (fogCan) return fogCan;
    const n = 96, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), d = g.createImageData(n, n);
    const r = (x, y) => { let h = Math.imul(x & 7, 374761393) ^ Math.imul(y & 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const v = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf); const a = r(xi, yi), b = r(xi + 1, yi), cc = r(xi, yi + 1), dd = r(xi + 1, yi + 1); return a + (b - a) * u + (cc - a) * w + (a - b - cc + dd) * u * w; };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const f = v(x / n * 8, y / n * 8) * .6 + v(x / n * 16 % 8 + 3, y / n * 16 % 8 + 5) * .4;   // periodic (8 cells), so it tiles
      const a = Math.max(0, Math.min(1, (f - .42) * 3));
      const i = (y * n + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = a * a * 255;
    }
    g.putImageData(d, 0, 0); return (fogCan = c);
  }
  const fogTint = {};
  function fogOf(col) { const k = col.join(); if (fogTint[k]) return fogTint[k]; const s = fogTex(), c = document.createElement('canvas'); c.width = s.width; c.height = s.height; const g = c.getContext('2d'); g.drawImage(s, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = `rgb(${col})`; g.fillRect(0, 0, c.width, c.height); return (fogTint[k] = c); }

  // board picture pre-scaled with its colour grade baked in (cheap per frame)
  let boardC = null;
  function boardPic(id, W, H, dpr) {
    const k = id + W + 'x' + H + '@' + dpr; if (boardC && boardC.k === k) return boardC;
    const th = THEMES[id], im = pic(id, 'board'), c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
    const [inner, outer] = th.grade[0], gr = g.createRadialGradient(c.width * .3, c.height * .25, c.width * .1, c.width * .5, c.height * .55, c.height * .75);
    gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    c.k = k; return (boardC = c);
  }

  // ---------- per game memory ----------
  const parts = P.Particles(520), air = P.Particles(160), seen = new Map(), born = new Map();
  let last = 0, lastGame = null, lastId = null, t0 = 0, fresh = false;

  // small arrow over an enemy: up and green = the chosen unit beats it, down and red = it loses. dir = where it points on the canvas
  function arrow(ctx, x, y, r, dir, good) {
    ctx.beginPath(); ctx.moveTo(x, y - r * dir); ctx.lineTo(x + r, y + r * .7 * dir); ctx.lineTo(x - r, y + r * .7 * dir); ctx.closePath();
    ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.strokeStyle = '#05090d'; ctx.stroke(); ctx.fillStyle = good > 0 ? '#5ee08a' : '#ff6a58'; ctx.fill();
  }

  // arrows beside a health bar: two = one unit of the chosen kind wins alone, one = it needs help. Sign: green up = the chosen unit beats it, red down = it loses
  function marks(ctx, x, y, r, m, turned) { const s = Math.sign(m) * (turned ? -1 : 1); for (let i = 0; i < Math.abs(m); i++) arrow(ctx, x - i * r * 2.1, y, r, s, m); }
  // health bars of all units at the end, so that bars of units standing together do not lie on each other. list: { x, y, f, col, mark }; up = -1 (screen up) or 1 (turned board)
  function bars(ctx, list, T, up) {
    const bw = T * .5, placed = [];
    for (const b of list.sort((a, c) => (c.y - a.y) * -up)) {
      let y = b.y;
      for (let i = 0; i < 6 && placed.some(p => Math.abs(p.x - b.x) < bw + 2 && Math.abs(p.y - y) < 7); i++) y += up * 7;
      placed.push({ x: b.x, y });
      ctx.fillStyle = 'rgba(3,6,10,.85)'; ctx.fillRect(b.x - bw / 2 - 1, y - 1, bw + 2, 5); ctx.fillStyle = b.col; ctx.fillRect(b.x - bw / 2, y, bw * Math.max(0, b.f), 3);
    }
    const shown = [];   // one set of arrows for a heap of the same kind of danger, not one per figure
    list.forEach((b, i) => { if (!b.mark || shown.some(s => s.mark === b.mark && Math.abs(s.x - b.x) < T * .5 && Math.abs(s.y - b.y) < T * 1.1)) return; shown.push(b); marks(ctx, b.x - bw / 2 - T * .14, placed[i].y + 1.5, T * .12, b.mark, up > 0); });
  }

  // units standing in one spot are drawn side by side (two) or as a block (three and more), so that each one can be named.
  // Only the picture moves: rules, shots and lanes stay as they are. Ground and air apart. Offsets are in tiles, screen down = +y.
  const SPOTS = { 2: { k: .8, at: [[-.26, 0], [.26, 0]] }, 3: { k: .68, at: [[-.28, .18], [.28, .18], [0, -.28]] }, 4: { k: .64, at: [[-.28, .2], [.28, .2], [-.28, -.28], [.28, -.28]] } };
  const shift = new Map(), NONE = { x: 0, y: 0, k: 1 };
  let shiftG = null, shiftAt = 0;
  function spread(g, TYPES, turned) {
    const now = performance.now() / 1000, step = Math.min(1, Math.max(0, now - shiftAt) * 9); shiftAt = now;
    if (shiftG !== g) { shiftG = g; shift.clear(); }
    const want = new Map(), lanes = {};
    for (const u of g.units) (lanes[u.col + (TYPES[u.type].cls === 'air' ? 'a' : 'g')] = lanes[u.col + (TYPES[u.type].cls === 'air' ? 'a' : 'g')] || []).push(u);
    for (const key in lanes) {
      const l = lanes[key].sort((a, b) => a.y - b.y), dir = turned ? 1 : -1;   // screen down per step of y
      for (let i = 0; i < l.length;) {
        let j = i + 1; while (j < l.length && l[j].y - l[i].y < .75) j++;
        const heap = l.slice(i, j).sort((a, b) => (a.y - b.y) * dir || a.id - b.id); i = j;   // top of the screen first, so that places follow who stands where
        if (heap.length < 2) continue;
        const sp = SPOTS[Math.min(4, heap.length)], places = sp.at.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]), mid = heap.reduce((s, u) => s + u.y, 0) / heap.length;
        // the places lie around the middle of the heap, not around each unit's own spot: otherwise they can fall together again
        heap.forEach((u, n) => { const p = places[n % places.length]; want.set(u.id, { x: p[0], y: p[1] + (mid - u.y) * dir, k: sp.k }); });
      }
    }
    // an aircraft hangs over what is under it: it moves to the right and the ground unit to the left, so that both can be named
    const air = g.units.filter(u => TYPES[u.type].cls === 'air'), moved = new Set();
    for (const a of air) for (const u of g.units) {
      if (TYPES[u.type].cls === 'air' || u.col !== a.col || Math.abs(u.y - a.y) > .9) continue;
      for (const [who, dx] of [[a, .24], [u, -.2]]) if (!moved.has(who.id)) { moved.add(who.id); const p = want.get(who.id) || NONE; want.set(who.id, { x: p.x + dx, y: p.y, k: Math.min(p.k, .86) }); }
    }
    const alive = new Set();
    for (const u of g.units) {
      alive.add(u.id);
      const w = want.get(u.id) || NONE, o = shift.get(u.id);
      if (!o) shift.set(u.id, { x: w.x, y: w.y, k: w.k }); else { o.x += (w.x - o.x) * step; o.y += (w.y - o.y) * step; o.k += (w.k - o.k) * step; }
    }
    for (const id of shift.keys()) if (!alive.has(id)) shift.delete(id);
  }
  const offset = id => shift.get(id) || NONE;

  function draw(ctx, g, v) {
    const id = has(v.theme) ? v.theme : 'painted', th = THEMES[id];
    const { T, W, H, dpr, Sim, flipped, isMine, flash } = v, { COLS, BASE_COLS, TYPES, VIS } = Sim;
    const now = performance.now() / 1000, dt = Math.max(0, Math.min(.05, now - last || .016)); last = now;
    if (g !== lastGame || id !== lastId) { lastGame = g; lastId = id; seen.clear(); born.clear(); parts.clear(); air.clear(); t0 = now; fresh = true; }
    // board (col, y) -> screen; y counts rows from the bottom player's base
    const SX = col => (flipped ? W - (col * T + T / 2) : col * T + T / 2), SY = y => (flipped ? y * T : H - y * T);
    const look = side => (isMine(side) ? '_p' : '_e'), tc = side => th.team[isMine(side) ? 'p' : 'e'];
    const sh = th.shadow;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(boardPic(id, W, H, dpr), 0, 0, W, H);

    // a picture standing with its bottom centre on (x, y); returns its screen box
    const put = (n, x, y, mw, mh, o) => {
      const im = pic(id, n); if (!im) return null;
      const c = scaled(im, mw, mh, dpr), k = (o && o.k) || 1, w = c.width / dpr * k, h = c.height / dpr * k;
      const a = o && o.alpha !== undefined ? o.alpha : 1;
      ctx.globalAlpha = a; ctx.drawImage(c, x - w / 2, y - h, w, h);
      if (o && o.flash > 0) { ctx.globalAlpha = a * Math.min(1, o.flash) * .7; ctx.drawImage(tinted(c, '#ffffff'), x - w / 2, y - h, w, h); }
      ctx.globalAlpha = 1;
      return { x0: x - w / 2, x1: x + w / 2, y0: y - h, y1: y };
    };
    // its shadow laid on the ground, away from the light (upper left)
    const cast = (n, x, y, mw, mh, a, lift, k) => {
      const im = pic(id, n); if (!im) return;
      const c = scaled(im, mw, mh, dpr), s = sheared(c, sh), kk = (k || 1) / dpr, l = lift || 0;
      ctx.globalAlpha = sh.a * (a || 1); ctx.drawImage(s, x + l * .55 - s.fx * kk, y + l, s.width * kk, s.height * kk); ctx.globalAlpha = 1;
    };
    // glows and soft shadows without save/restore (much cheaper per call on a software canvas)
    const glow = (c, x, y, rx, ry, a) => { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; P.blob(ctx, c, x, y, rx, ry); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; };
    const dark = (x, y, rx, ry, a) => { ctx.globalAlpha = a === undefined ? .7 : a; P.blob(ctx, '#000000', x, y, rx * 1.25, ry * 1.25); ctx.globalAlpha = 1; };
    const contact = (x, y, rx, a) => dark(x, y, rx, rx * .32, a);
    const pools = [], labels = [], calm = !!v.calm;
    // a rotor turning over the hub of box b
    const rotor = (b, R, a, id) => {
      const w = b.x1 - b.x0, h = b.y1 - b.y0, cx = b.x0 + w * R[0], cy = b.y0 + h * R[1], rx = w * R[2], ry = rx * R[3], t0 = now * 23 + id;
      ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(190,225,245,.10)'; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill(); ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const t = t0 + i * 1.5708 - j * .13; ctx.strokeStyle = `rgba(${j ? '150,175,195' : '40,50,62'},${[.85, .3, .14][j]})`; ctx.lineWidth = Math.max(1, w * .026); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry); ctx.stroke(); }
      ctx.fillStyle = '#1c242e'; ctx.beginPath(); ctx.ellipse(cx, cy, w * .035, w * .025, 0, 0, 7); ctx.fill(); ctx.restore();
    };

    // water at night: the sky lies in it and rings run over it, so that it reads as water and not as a hole
    const ripples = (x, y, n) => {
      glow('#7fd8ff', x - T * .08, y - T * .05, T * .3, T * .12, .26 + .06 * Math.sin(now * 2 + n));
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = '#a8e6ff'; ctx.lineWidth = 1;
      for (let i = 0; i < 2; i++) { const p = (now * .45 + n * .37 + i * .5) % 1; ctx.globalAlpha = .55 * (1 - p); ctx.beginPath(); ctx.ellipse(x + T * .03, y, T * (.08 + .28 * p), T * (.035 + .12 * p), 0, 0, 7); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    };

    // ---------- fog / cloud shadows under everything that stands ----------
    const fg = th.fog, ft = calm ? 0 : now - t0;   // fewer effects: the fog stands still
    if (fg.clouds) {   // big slow cloud shadows drift over the field
      const tex = fogOf(fg.col), s = H * 1.1, ox = (ft * fg.speed) % s, oy = (ft * fg.speed * .45) % s;
      ctx.save(); ctx.globalAlpha = fg.a; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) ctx.drawImage(tex, ox + a * s - s * .3, oy + b * s - s * .2, s, s); ctx.restore();
    }

    // ---------- own deploy row ----------
    const myY = H - T / 2;
    for (let c = 0; c < COLS; c++) {
      const bc = flipped ? COLS - 1 - c : c;          // board column under screen column c
      if (BASE_COLS[v.mySide].includes(bc)) continue;
      const x = c * T + T / 2, a = .45 + .25 * Math.sin(now * 3 + c);
      glow(th.pad, x, myY + T * .12, T * .46, T * .26, (th.night ? .28 : .16) * a + .06);
      ctx.strokeStyle = th.night ? `rgba(110,225,255,${a})` : `rgba(255,222,150,${a * .85})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(x, myY + T * .14, T * .34, T * .15, 0, 0, 7); ctx.stroke();
    }
    for (const f of flash) {
      const x = (flipped ? COLS - 1 - f.col : f.col) * T;
      if (f.why === 'show') { ctx.fillStyle = `rgba(147,220,255,${.42 * (1 - f.age / f.life)})`; ctx.fillRect(x, H / 2, T, H / 2); continue; }   // the part of the lane that takes a tap
      ctx.fillStyle = f.why === 'ok' ? `rgba(147,220,255,${.42 * (1 - f.age / .4)})` : `rgba(255,80,60,${.5 * (1 - f.age / .4)})`; ctx.fillRect(x, H - T, T, T);
    }

    // ---------- everything that stands: collected, then drawn back to front ----------
    const items = [];
    const alive = new Set();
    for (const u of g.units) {
      alive.add(u.id);
      const x = SX(u.col), y = SY(u.y), prev = seen.get(u.id);
      if (!prev && fresh) born.set(u.id, now - 1);   // already on the field when this style was opened: no arrival dust
      else if (!prev) { born.set(u.id, now); parts.emit(x, y, 12, { v0: 20, v1: 60, flat: .4, c: th.dust, add: false, r0: T * .05, r1: T * .12, grow: T * .2, drag: 3, l0: .3, l1: .7 }); }
      const s = prev || { m: F.fresh(), cd: u.cd, fired: false, hit: 0 };
      F.track(s.m, u.col, u.y, now, dt);      // smoothed: a frame without a game step in between must not look like a halt
      if (prev && u.hp < prev.hp - .5 && !calm) s.hit = now;
      if (u.cd > s.cd + .2) s.fired = true; s.cd = u.cd; s.hp = u.hp;
      s.since = s.fired ? TYPES[u.type].rate - u.cd : 99; s.moved = s.m.v > .12; s.firing = !s.moved && s.since < TYPES[u.type].rate + .25;
      s.x = x; s.y = y; s.side = u.side; s.type = u.type; seen.set(u.id, s);
    }
    fresh = false;
    for (const [k, s] of seen) if (!alive.has(k)) {   // destroyed: fire and smoke
      const big = s.type !== 'infantry' && s.type !== 'rocketeer';
      parts.emit(s.x, s.y - T * .3, big ? 34 : 18, { v0: 30, v1: big ? 150 : 90, g: 90, c: th.fire, r0: T * .05, r1: T * (big ? .16 : .1), l0: .3, l1: .9 });
      parts.emit(s.x, s.y - T * .2, big ? 14 : 8, { v0: 10, v1: 45, c: th.smoke, add: false, r0: T * .12, r1: T * .24, grow: T * .3, drag: 1.5, l0: .7, l1: 1.6, alpha: .5 });
      seen.delete(k); born.delete(k);
    }

    // obstacles and crates
    for (const o of g.obst) {
      const x = SX(o.col), y = SY(o.row + .5) + T * .3;
      if (o.type === 'puddle') { items.push({ y: -1e9, f: () => { put('puddle', x, y + T * .08, T * 1.02, T * .8, { alpha: .95 }); if (th.night) ripples(x, y - T * .28, o.col + o.row); } }); continue; }
      const mw = T * 1.0, mh = o.type === 'teeth' ? T * .85 : T * .7;
      items.push({ y, tall: o.type === 'teeth', box: [x - mw / 2, x + mw / 2, y - mh, y], shadow: () => { cast(o.type, x, y, mw, mh, .8); contact(x, y - T * .05, T * .42, .5); }, f: a => put(o.type, x, y, mw, mh, { alpha: a }) });
    }
    for (const c of g.crates) if (!c.taken && !(c.wait > 3)) {   // the box in the middle comes down during its last 3 seconds
      const drop = c.wait > 0 ? c.wait / 3 : 0, x = SX(c.col), y = SY(c.y) + T * .3, bob = Math.sin(now * 3) * T * .02 - drop * T * 1.6;
      items.push({ y, shadow: () => contact(x, y - T * .04, T * .3, .6), f: a => { glow('#ffc94a', x, y - T * .25, T * .55, T * .4, .3 + .15 * Math.sin(now * 4)); put('crate', x, y + bob, T * .78, T * .7, { alpha: a * (1 - drop) }); } });
    }
    // bases: the own one along the bottom edge, the other one along the top edge
    for (const side of ['e', 'p']) {
      const cols = BASE_COLS[side], cx = SX((cols[0] + cols[cols.length - 1]) / 2), mine = isMine(side), w = cols.length * T;
      const y = mine ? H + T * .06 : T * 1.16, mh = mine ? T * 1.75 : T * 1.32, n = 'base' + look(side);
      items.push({ y: y - (mine ? T * .3 : 0), base: true, box: [cx - w * .55, cx + w * .55, y - mh, y - T * .2], shadow: () => { cast(n, cx, y - T * .1, w * 1.12, mh, .7); contact(cx, y - T * .12, w * .5, .55); },
        f: a => {
          const b = put(n, cx, y, w * 1.12, mh, { alpha: a });
          const hp = g.base[side], f = hp.hp / hp.max;
          if (th.night) glow(th.team[mine ? 'p' : 'e'], cx, y - mh * .35, w * .5, mh * .5, .1 + .04 * Math.sin(now * 1.7));
          if (f < .5 && b) parts.emit(cx + (Math.random() - .5) * w * .6, b.y0 + (b.y1 - b.y0) * .4, Math.random() < dt * (f < .25 ? 14 : 5) ? 1 : 0, { a: -1.57, spread: .35, v0: 8, v1: 24, c: th.smoke, add: false, r0: T * .08, r1: T * .16, grow: T * .3, l0: 1.2, l1: 2.4, alpha: .45 });
          if (f < .5 && b && Math.random() < dt * 6) parts.emit(cx + (Math.random() - .5) * w * .5, b.y0 + (b.y1 - b.y0) * .6, 1, { a: -1.57, spread: .6, v0: 10, v1: 30, c: th.fire, r0: T * .04, r1: T * .08, l0: .3, l1: .7 });
        } });
      // gun posts along the front of the base
      for (const c of cols) {
        const x = SX(c), ny = mine ? H - T * .78 : T * 1.12, nn = 'turret' + look(side);
        items.push({ y: mine ? H + 1 : ny, box: [x - T * .3, x + T * .3, ny - T * .55, ny], shadow: () => { cast(nn, x, ny, T * .66, T * .56, .7); contact(x, ny - T * .04, T * .26, .6); }, f: a => put(nn, x, ny, T * .66, T * .56, { alpha: a }) });
      }
    }
    // ground units and aircraft
    const lit = [], flyers = [], feet = [], big = T < 34 ? 1.2 : 1;   // larger figures on a small field (phone held sideways)
    spread(g, TYPES, flipped);
    const night = Sim.trickOf && Sim.trickOf(g) === 'night';
    for (const u of g.units) {
      const o = offset(u.id), s = seen.get(u.id), x = SX(u.col) + o.x * T, y = SY(u.y) + T * .3 + o.y * T, sz = th.size[u.type], mine = isMine(u.side), cls = TYPES[u.type].cls;
      const age = now - (born.get(u.id) || now), pop = age < .25 ? .6 + age * 1.6 : 1, n = u.type + look(u.side);
      const mw = T * sz[0] * big * o.k, mh = T * sz[1] * big * o.k, flash = s.hit ? .6 * (1 - (now - s.hit) / .1) : 0;
      const hpf = u.hp / (u.max || TYPES[u.type].hp);
      // the weapon kicks back towards the own side
      const kick = !calm && s.since < .16 ? (mine ? 1 : -1) * T * (cls === 'tracked' ? .075 : cls === 'air' ? .03 : .03) * Math.sin(Math.min(1, s.since / .16 + .25) * Math.PI) : 0;
      const bar = (bx, by) => labels.push({ x: bx, y: by, f: hpf, col: hpf > .5 ? (mine ? th.hpMine : th.hpFoe) : hpf > .25 ? '#fbbf24' : '#f87171', mark: v.mark ? v.mark(u) : 0 });
      feet.push([x, y - T * .03, mine, o.k]);
      if (night && !mine) lit.push([x, cls === 'air' ? y - T * .85 : y - T * .33, o.k]);
      if (cls === 'air') {
        const lift = T * (.55 + .05 * Math.sin(now * 2.6 + u.id)), yy = y - lift;
        flyers.push({ y: yy, box: [x - mw / 2, x + mw / 2, yy - mh, yy], shadow: () => cast(n, x, y, mw * .9, mh * .9, .55, lift * .5, pop),
          f: a => { const b = put(n, x, yy + kick, mw, mh, { alpha: a, flash, k: pop }); if (b && ROTOR[n] && th.night) rotor(b, ROTOR[n], a, u.id); if (th.pool) glow(tc(u.side), x, yy - mh * .4, mw * .4, mh * .3, .16); if (b) bar(x, b.y0 - 2); } });
        continue;
      }
      const team = TEAMS[u.type];
      if (team) {   // a team of single figures, the leader nearest to the enemy, drawn back to front
        const dir = mine ? -1 : 1, men = team.map(([dx, dy, pn, k], i) => ({ x: x + dx * T * pop * o.k, y: y + dir * dy * T * pop * o.k, n: pn + look(u.side), w: mw * k, h: mh * k, i })).sort((a, b) => a.y - b.y);
        const top = Math.min(...men.map(m => m.y - m.h * .9));
        items.push({ y, unit: true, box: [x - T * .45, x + T * .45, top, y + T * .1],
          shadow: () => { for (const m of men) { cast(m.n, m.x, m.y, m.w, m.h, .9, 0, pop); contact(m.x, m.y - T * .02, T * .15, .65); } if (th.pool) pools.push([tc(u.side), x, y - T * .05, T * .5, T * .22, th.pool]); },
          f: a => { let b0 = 1e9; for (const m of men) {
              const strip = m.n, late = m.i * .04, step = (Math.floor(s.m.way / .2 + m.i * .5)) % 2, pose = s.firing ? 'aim' : s.moved ? (step ? 'walk2' : 'walk1') : 'idle';
              if (F.has(id, strip)) { F.draw(ctx, id, strip, pose, m.x, m.y + (s.since > late ? kick : 0) - (s.moved && step ? T * .012 : 0), m.h * pop, dpr, { alpha: a, flash }); b0 = Math.min(b0, m.y - m.h * pop); continue; }
              const b = put(m.n, m.x, m.y + kick, m.w, m.h, { alpha: a, flash, k: pop }); if (b) b0 = Math.min(b0, b.y0);
            } if (b0 < 1e9) bar(x, b0 - 3); } });
        continue;
      }
      items.push({ y, unit: true, box: [x - mw * .38, x + mw * .38, y - mh * .9, y], shadow: () => { cast(n, x, y, mw, mh, 1, 0, pop); contact(x, y - T * .03, T * .32, .7); if (th.pool) pools.push([tc(u.side), x, y - T * .05, T * .46, T * .2, th.pool]); },
        f: a => {
          if (F.has(id, n)) { const gait = Math.floor(s.m.way / .28) % 2; F.draw(ctx, id, n, s.moved ? (gait ? 'walk2' : 'walk1') : 'idle', x, y + kick - (s.moved && gait ? T * .03 : 0), mh * pop, dpr, { alpha: a, flash }); bar(x, y - mh * pop - 3); return; }
          const b = put(n, x, y + kick, mw, mh, { alpha: a, flash, k: pop }); if (b) bar(x, b.y0 - 3); } });
      if (cls !== 'foot' && s.moved && Math.random() < dt * 8) parts.emit(x, y - T * .05, 1, { v0: 2, v1: 12, c: th.dust, add: false, alpha: .35, r0: T * .06, r1: T * .1, grow: T * .22, l0: .5, l1: 1 });
    }
    items.sort((a, b) => a.y - b.y);
    flyers.sort((a, b) => a.y - b.y);
    for (const it of items) if (it.shadow) it.shadow();
    for (const it of flyers) it.shadow();
    if (pools.length) { ctx.globalCompositeOperation = 'lighter'; for (const q of pools) { ctx.globalAlpha = q[5]; P.blob(ctx, q[0], q[1], q[2], q[3], q[4]); } ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    // the bases first, so that nobody standing at them is painted over; then whose unit: a round ring under your own, a pointed one under the enemy's (readable without colour)
    for (const it of items) if (it.base) it.f(1);
    // the Night Raider's troops are dark: a pale patch of ground behind each of them, so that their shape stands out
    for (const [fx, fy, k] of lit) { const r = T * .58 * k, gr = ctx.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, 'rgba(214,224,255,.92)'); gr.addColorStop(.62, 'rgba(190,204,250,.7)'); gr.addColorStop(1, 'rgba(170,190,240,0)'); ctx.save(); ctx.translate(fx, fy); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.restore(); }
    for (const [fx, fy, mine, k] of feet) {
      const rx = T * .4 * k, ry = T * .17 * k;
      ctx.beginPath();
      if (mine) ctx.ellipse(fx, fy, rx, ry, 0, 0, 7); else { ctx.moveTo(fx - rx * 1.15, fy); ctx.lineTo(fx, fy - ry * 1.4); ctx.lineTo(fx + rx * 1.15, fy); ctx.lineTo(fx, fy + ry * 1.4); ctx.closePath(); }
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.stroke();
      ctx.lineWidth = mine ? 1.6 : 2.2; ctx.strokeStyle = mine ? '#eaf6ff' : th.team.e; ctx.stroke();
    }
    // see-through: a standing thing that covers a ground unit behind it
    const units = items.filter(i => i.unit);
    const covers = (it, list) => { const b = it.box; if (!b) return false; for (const u of list) { if (u === it || u.y >= it.y) continue; const q = u.box; if (q[0] < b[1] && q[1] > b[0] && q[2] < b[3] && q[3] > b[2] + (b[3] - b[2]) * .1) return true; } return false; };
    for (const it of items) if (!it.base) it.f(it.box && !it.unit && covers(it, units) ? .55 : 1);
    // aircraft above the ground units; a plane over a soldier turns a little see-through
    const ground = units.map(u => ({ box: u.box, y: -1e9 }));
    for (const it of flyers) it.f(covers(it, ground) ? .72 : 1);
    bars(ctx, labels, T, -1);

    // ---------- shots ----------
    for (const f of g.fx) {
      const V = VIS[f.type]; if (!V) continue;
      const kind = th.shots[f.type] || 'bolt';
      const x0c = SX(f.col), x1c = SX(f.col1), y0c = SY(f.y0), y1 = SY(f.y1) - T * .1;
      const travel = (Math.sqrt((f.col1 - f.col) ** 2 + (f.y1 - f.y0) ** 2) || .01) / V.speed, col = th.bolt[isMine(f.side) ? 'p' : 'e'];
      for (let k = 0; k < V.n; k++) {
        const p = (f.age - k * V.gap) / travel; if (p < 0) continue;
        const off = f.type === 'infantry' ? TEAMS.infantry[k][0] * T : V.n > 1 ? (k - (V.n - 1) / 2) * T * .16 : 0, x0 = x0c + off, x1 = x1c + off * .4, r = Math.max(1.5, V.r * T);
        const up = isMine(f.side), sz = th.size[f.type], reach = f.turret ? .25 : f.air ? .3 + sz[1] * (up ? .55 : .25) : -.3 + sz[1] * (f.type === 'infantry' ? (up ? 1.02 : .42) : up ? .92 : .2);   // up the board the muzzle is at the top of the picture, down the board near its foot
        const men = f.type === 'infantry' ? TEAMS.infantry[k] : null, y0 = y0c - T * (reach + (men ? men[1] * (up ? 1 : -1) : 0)), big = kind === 'orb' || kind === 'cannon' || kind === 'bomb';
        if (p < .02 && (kind === 'cannon' || (kind === 'ball' && k === 0 && Math.random() < .6))) { parts.emit(x0, y0, kind === 'cannon' ? 5 : 1, { v0: 4, v1: 18, c: th.smoke, add: false, alpha: kind === 'cannon' ? .45 : .2, r0: r * 1.1, r1: r * 2, grow: T * (kind === 'cannon' ? .45 : .1), drag: 2, l0: .5, l1: 1.1 }); glow('#ffd27a', x0, y0, r * 4, r * 4, .9); }
        { const lit = f.age - k * V.gap; if (lit < .09 && !f.turret && kind !== 'arrow' && kind !== 'firearrow' && kind !== 'bomb') glow(kind === 'ball' || kind === 'cannon' ? '#ffd27a' : col, x0, y0, T * (big ? .34 : .17) * (1 - lit / .12), T * (big ? .3 : .17) * (1 - lit / .12), .95); }
        if (p >= 1) {
          const q = (f.age - k * V.gap - travel) / .12; if (q > 1) continue;
          const ic = isMine(f.side) ? th.impact : th.impactFoe;
          glow(ic, x1, y1, r * (3 + q * (big ? 9 : 4)), r * (3 + q * (big ? 9 : 4)), 1 - q);
          if (q < .3 && Math.random() < .5) parts.emit(x1, y1, big ? 8 : 2, { v0: 30, v1: big ? 140 : 70, g: 160, c: th.fire, r0: 1.5, r1: big ? T * .1 : T * .045, l0: .2, l1: .5 });
          if (big && q < .1) parts.emit(x1, y1, 3, { v0: 6, v1: 26, c: th.dust, add: false, alpha: .45, r0: T * .1, r1: T * .18, grow: T * .3, drag: 2, l0: .6, l1: 1.2 });
          continue;
        }
        let px = x0 + (x1 - x0) * p, py = y0 + (y1 - y0) * p, lob = 0;
        if (V.arc) { lob = Math.sin(Math.PI * p) * T * 1.1; dark(px, py, r, r * .5, .45); py -= lob; }
        if (kind === 'bomb') { lob = Math.sin(Math.PI * p * .5 + Math.PI * .5) * T * .3; py -= lob; }
        const a = Math.atan2(y1 - y0 - (V.arc ? Math.cos(Math.PI * p) * Math.PI * T * 1.1 : 0), x1 - x0);
        const ca = Math.cos(a), sa = Math.sin(a); ctx.setTransform(dpr * ca, dpr * sa, -dpr * sa, dpr * ca, dpr * px, dpr * py);
        if (kind === 'bolt' || kind === 'orb') {
          ctx.globalCompositeOperation = 'lighter';
          if (kind === 'orb') { P.blob(ctx, col, 0, 0, r * 2.2); P.blob(ctx, '#ffffff', 0, 0, r * 1.1); if (Math.random() < .5) parts.emit(px, py, 1, { v0: 2, v1: 8, c: [col], r0: r * .6, r1: r, l0: .2, l1: .4 }); }
          else { const len = f.turret ? T * .22 : r * 5; P.blob(ctx, col, -len * .35, 0, len, r * 1.4); P.blob(ctx, '#ffffff', 0, 0, r * 1.1); }
        } else if (kind === 'rocket' || kind === 'firearrow') {
          if (kind === 'firearrow') { ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = Math.max(1.2, r * .5); ctx.beginPath(); ctx.moveTo(-r * 4, 0); ctx.lineTo(r * 1.5, 0); ctx.stroke(); }
          ctx.globalCompositeOperation = 'lighter'; P.blob(ctx, '#ff8a1e', -r * 2.4, 0, r * 3.6, r * 1.4); P.blob(ctx, '#fff1c0', 0, 0, r * 1.4);
          if (Math.random() < .45) parts.emit(px, py, 1, { v0: 2, v1: 10, c: th.smoke, add: false, alpha: .38, r0: r, r1: r * 1.6, grow: r * 3, l0: .3, l1: .7 });
        } else if (kind === 'arrow') {
          const len = T * .3; ctx.strokeStyle = '#2b2116'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(0, 0); ctx.stroke();
          ctx.fillStyle = '#e9e3d6'; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(-len - 2.5, -1.7); ctx.lineTo(-len + 4, 0); ctx.lineTo(-len - 2.5, 1.7); ctx.fill();
          ctx.fillStyle = '#9aa0a6'; ctx.beginPath(); ctx.moveTo(3, 0); ctx.lineTo(-1.5, -1.8); ctx.lineTo(-1.5, 1.8); ctx.fill();
        } else {   // ball, cannon, bomb: dark round shot, a bomb with a burning fuse
          ctx.fillStyle = kind === 'bomb' ? '#6b4a2e' : '#1d1d1f'; ctx.beginPath(); ctx.arc(0, 0, kind === 'ball' ? Math.max(1.4, r * .8) : r, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(-r * .3, -r * .3, Math.max(.6, r * .3), 0, 7); ctx.fill();
          if (kind !== 'ball' && Math.random() < .6) parts.emit(px, py, 1, { v0: 2, v1: 10, c: kind === 'bomb' ? th.fire : th.smoke, add: kind === 'bomb', alpha: .4, r0: r * .4, r1: r * .9, grow: r, l0: .25, l1: .5 });
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalCompositeOperation = 'source-over';
      }
    }
    parts.draw(ctx, dt);

    // ---------- atmosphere over the scene ----------
    if (!fg.clouds) {   // low drifting fog banks
      const tex = fogOf(fg.col), s = H * .9, ox = (ft * fg.speed) % s, oy = (ft * fg.speed * .3) % s;
      ctx.save(); ctx.globalAlpha = fg.a; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) ctx.drawImage(tex, ox + a * s - s * .2, oy + b * s - s * .5, s, s * .7 + s * .3); ctx.restore();
    }
    const m = th.motes;
    if (!calm && Math.random() < dt * 8 * m.n) {
      if (m.petals) air.emit(-T * .3 + Math.random() * W * .6, -T * .2 + Math.random() * H * .5, 1, { a: .5, spread: .4, v0: T * .5, v1: T * 1.1, c: m.col, add: false, alpha: .9, r0: 1.4, r1: 2.6, l0: 5, l1: 9, g: T * .05 });
      else air.emit(Math.random() * W, H * (.2 + Math.random() * .9), 1, { a: -1.57, spread: .5, v0: T * .2, v1: T * .6, c: m.col, add: true, alpha: .8, r0: .9, r1: 1.8, l0: 2, l1: 4 });
    }
    air.draw(ctx, dt);
    if (th.rain && !calm) {   // a light drizzle catches the neon
      ctx.save(); ctx.strokeStyle = 'rgba(170,215,255,.11)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i < 36; i++) { const sx = ((i * 97.3 + now * 40) % (W + 40)) - 20, sy = ((i * 211.7 + now * 520) % (H + 60)) - 30; ctx.moveTo(sx, sy); ctx.lineTo(sx - 3, sy + 11); }
      ctx.stroke(); ctx.restore();
    }

    // ---------- base health along the board edges ----------
    for (const side of ['p', 'e']) {
      const cols = BASE_COLS[side].map(c => (flipped ? COLS - 1 - c : c)), b = g.base[side], f = Math.max(0, b.hp / b.max), mine = isMine(side);
      const bx = Math.min(...cols) * T + 8, bw = cols.length * T - 16, by = mine ? H - 7 : 2;
      ctx.fillStyle = 'rgba(3,6,10,.85)'; ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, 8);
      ctx.fillStyle = f > .5 ? th.team[mine ? 'p' : 'e'] : f > .25 ? '#fbbf24' : '#f87171'; ctx.fillRect(bx, by, bw * f, 5);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(bx, by, bw * f, 1.5);
    }
    // ---------- on top: spawn arrows, money pops ----------
    ctx.fillStyle = th.night ? 'rgba(200,240,255,.7)' : 'rgba(255,236,190,.78)'; ctx.font = `${Math.floor(T / 4)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let c = 0; c < COLS; c++) ctx.fillText('▲', c * T + T / 2, H - T / 6);
    for (const p of g.pops) {
      const px = Math.min(W - T * .6, Math.max(T * .6, SX(p.col))), py = SY(p.y) - p.age * T * 1.2 + (isMine(p.side) ? -T * .6 : T * .6);
      ctx.globalAlpha = Math.max(0, 1 - p.age / 1.2); ctx.fillStyle = th.popCol; ctx.strokeStyle = '#0b1017'; ctx.lineWidth = 3.5; ctx.font = th.font.replace('{s}', Math.max(14, Math.floor(T / (p.small ? 3 : 2.1))));
      ctx.strokeText(p.text, px, py); ctx.fillText(p.text, px, py); ctx.globalAlpha = 1;
    }
  }
  root.Painted = { THEMES, has, NAMES, loaded, load: id => loadNS(has(id) ? id : 'painted'), ready, draw, label, icon, arrow, marks, bars, spread, offset };
})(window);
