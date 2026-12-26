/* figures.js: animated figures for the painted looks. Every figure is a strip of poses (idle, guard, raise, cut, end, half, draw, loose,
   walk1, walk2 ...) with one common foot point and scale; frames.js holds the measures. The rules only say when a blow lands and when the
   next one is due: from that the pose follows. Render-only: never touches the game state. */
(function (root) {
  const P = root.Paint, strips = new Map(), cache = new Map();
  // what to show when a figure has no picture for a pose
  const ELSE = { guard: 'idle', raise: 'idle', cut: 'raise', end: 'cut', half: 'draw', draw: 'idle', loose: 'draw', walk1: 'idle', walk2: 'idle', aim: 'idle' };
  const meta = (look, key) => { const l = root.FRAMES && root.FRAMES[look]; return l && l[key]; };

  function load(dir, look) {
    const l = root.FRAMES && root.FRAMES[look]; if (!l) return;
    for (const key in l) { const id = look + '/' + key; if (strips.has(id)) continue; const im = new Image(); strips.set(id, im); im.onload = () => { im.ok = true; }; im.src = dir + look + '/anim/' + key + '.webp'; }
  }
  const loaded = look => [...strips].every(([id, im]) => id.indexOf(look + '/') || im.complete);
  const has = (look, key) => { const s = strips.get(look + '/' + key); return !!(s && s.ok); };
  function pick(m, pose) { for (let i = 0; i < 4 && m.f[pose] === undefined; i++) pose = ELSE[pose] || 'idle'; return m.f[pose] || 0; }

  // one pose scaled once to about the size it is drawn at (steps of 5%), so a crowd costs one small copy per figure
  function cell(look, key, i, px, white, rim) {
    const step = Math.round(Math.log(Math.max(8, px)) / Math.log(1.05)), id = look + '/' + key + ':' + i + ':' + step + (white ? 'w' : '') + (rim || '');
    let e = cache.get(id); if (e) return e;
    if (rim) {                              // a thin light edge around the figure, for dark figures on dark ground: made once, costs nothing per frame
      const b = cell(look, key, i, px), p = Math.max(1, Math.round(px / 34)); e = document.createElement('canvas'); e.width = b.width + 2 * p; e.height = b.height + 2 * p; e.pad = p;
      const g = e.getContext('2d'); for (let a = 0; a < 8; a++) g.drawImage(b, p + Math.round(Math.cos(a * .7854) * p), p + Math.round(Math.sin(a * .7854) * p));
      g.globalCompositeOperation = 'source-in'; g.fillStyle = rim; g.fillRect(0, 0, e.width, e.height); g.globalCompositeOperation = 'source-over'; g.drawImage(b, p, p);
      cache.set(id, e); return e;
    }
    const m = meta(look, key), k = Math.min(1, Math.pow(1.05, step) / m.k), w = Math.max(1, Math.round(m.w * k)), h = Math.max(1, Math.round(m.h * k));
    e = document.createElement('canvas'); e.width = w; e.height = h; const g = e.getContext('2d'); g.imageSmoothingQuality = 'high';
    if (white) { g.drawImage(cell(look, key, i, px), 0, 0, w, h); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
    else {
      let src = strips.get(look + '/' + key), sx = i * m.w, sw = m.w, sh = m.h;       // halve first: a big reduction in one step flickers
      while (sw > w * 2) { const c = document.createElement('canvas'); c.width = Math.ceil(sw / 2); c.height = Math.ceil(sh / 2); const q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(src, sx, 0, sw, sh, 0, 0, c.width, c.height); src = c; sx = 0; sw = c.width; sh = c.height; }
      g.drawImage(src, sx, 0, sw, sh, 0, 0, w, h);
    }
    if (cache.size > 900) cache.clear();
    cache.set(id, e); return e;
  }
  // o: flip, angle, alpha, squash, flash, rim (colour of a light edge).
  // draws a figure standing with its foot point on (x, y); H = height of the standing figure in css px
  function draw(c, look, key, pose, x, y, H, dpr, o) {
    if (!has(look, key)) return false;
    o = o || {};
    const m = meta(look, key), i = pick(m, pose), s = H / m.k, sq = o.squash || 1, w = m.w * s * (2 - sq), h = m.h * s * sq, ax = m.ax * s * (2 - sq), ay = m.ay * s * sq;
    c.save(); c.translate(x, y); if (o.angle) c.rotate(o.angle); if (o.flip) c.scale(-1, 1);
    const a = c.globalAlpha * (o.alpha === undefined ? 1 : o.alpha); c.globalAlpha = a;
    if (o.rim) { const e = cell(look, key, i, H * dpr, false, o.rim), kx = w / (e.width - 2 * e.pad), ky = h / (e.height - 2 * e.pad); c.drawImage(e, -ax - e.pad * kx, -ay - e.pad * ky, e.width * kx, e.height * ky); }
    else c.drawImage(cell(look, key, i, H * dpr), -ax, -ay, w, h);
    if (o.flash > 0) { c.globalAlpha = a * Math.min(1, o.flash) * .7; c.drawImage(cell(look, key, i, H * dpr, true), -ax, -ay, w, h); }
    c.restore(); return true;
  }

  // ---------- from game time to a pose ----------
  // m: memory of one figure. Speed and heading are smoothed, so a jostling crowd neither flickers between walking and standing nor turns every frame.
  const fresh = () => ({ x: 0, y: 0, v: 0, vx: 0, flip: false, turned: -9, way: 0, hit: -9, n: 0 });
  function track(m, x, y, now, dt, still) {
    if (!m.n++) { m.x = x; m.y = y; }
    const dx = x - m.x, dy = y - m.y, d = Math.sqrt(dx * dx + dy * dy); m.x = x; m.y = y;
    if (dt > 0 && d < 1.5) { const k = Math.min(1, dt * 9); m.v += (d / dt - m.v) * k; m.vx += (dx / dt - m.vx) * k; m.way += d; }
    m.moving = m.moving ? m.v > .22 : m.v > .4;
    if (!still && m.moving && Math.abs(m.vx) > .22) face(m, m.vx < 0, now);
  }
  function face(m, left, now) { if (left !== m.flip && now - m.turned > .25) { m.flip = left; m.turned = now; } }
  const walk = (m, stride) => (Math.floor(m.way / (stride || .3)) % 2 ? 'walk2' : 'walk1');
  // since = seconds since the last blow, until = seconds to the next one, cd = seconds between two blows
  function melee(m, since, until, engaged, cd) {
    const q = Math.min(1, cd / .8);
    if (since < .11 * q) return 'cut';
    if (since < .32 * q) return 'end';
    if (engaged) return until < .27 * q ? 'raise' : 'guard';
    return m.moving ? walk(m) : 'idle';
  }
  function bow(m, since, until, engaged, cd) {
    if (since < Math.min(.22, cd * .3)) return 'loose';
    if (engaged) return until < Math.min(.45, cd * .45) ? 'draw' : 'half';
    return m.moving ? walk(m) : 'idle';
  }
  // the body goes with the blow: back a little while raising, forward into the cut, back to its place (share of the height)
  function lunge(pose, since) { return pose === 'raise' ? -.05 : pose === 'cut' ? .1 : pose === 'end' ? .1 * Math.max(0, 1 - Math.max(0, since - .11) / .21) : pose === 'loose' ? -.03 : 0; }

  // the trail of a blade: a crescent from above the head down to the front, thin and faint where it began. since = seconds after the blow
  function crescent(c, H, w, a0, a1, from, col) {
    const n = 16, rx = H * .74, ry = H * .66, cy = -H * .5, b0 = a0 + (a1 - a0) * from, at = (t, q) => { const b = b0 + (a1 - b0) * t; c.lineTo(Math.cos(b) * rx * q, cy + Math.sin(b) * ry * q); };
    const gr = c.createLinearGradient(Math.cos(b0) * rx, cy + Math.sin(b0) * ry, Math.cos(a1) * rx, cy + Math.sin(a1) * ry); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.3, 'rgba(255,255,255,0)'); gr.addColorStop(1, col);
    c.fillStyle = gr; c.beginPath(); for (let i = 0; i <= n; i++) at(i / n, 1); for (let i = n; i >= 0; i--) { const t = i / n; at(t, 1 - w * Math.sin(Math.pow(t, 1.5) * 2.7)); } c.closePath(); c.fill();
  }
  function trail(c, x, y, H, flip, since, col, thrust) {
    const life = .24; if (since < 0 || since > life) return;
    const p = Math.min(1, since / .07 + .45), f = Math.min(1, (1 - since / life) * 1.4);
    c.save(); c.translate(x, y); if (flip) c.scale(-1, 1); c.globalAlpha *= f;
    if (thrust) {
      const x1 = H * (.35 + .75 * p), yy = -H * .56;
      for (const [q, k] of [[col[0], .075], [col[1], .03]]) { c.fillStyle = q; c.beginPath(); c.moveTo(H * .1, yy); c.quadraticCurveTo(H * .6, yy - H * k * 1.6, x1, yy); c.quadraticCurveTo(H * .6, yy + H * k * 1.6, H * .1, yy); c.fill(); }
    } else {
      const a0 = -2, a1 = a0 + 2.3 * p; if (col[2]) c.globalCompositeOperation = 'lighter';
      crescent(c, H, .42, a0, a1, 0, col[0]); crescent(c, H, .17, a0, a1, .25, col[1]);
    }
    c.restore();
  }
  root.Figures = { load, loaded, has, draw, fresh, track, face, walk, melee, bow, lunge, trail, meta };
})(window);
