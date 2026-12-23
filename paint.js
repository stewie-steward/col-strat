/* paint.js: image loading, soft glows, sprites and particles for the "Painted" art style. Render-only: never touches the game state. */
(function (root) {
  const imgs = {}, listeners = [], glows = {}, whites = new Map();
  const rand = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;

  function load(dir, names, ext) {
    for (const n of names) {
      if (imgs[n]) continue;
      const im = new Image();
      imgs[n] = im;
      im.onload = () => { im.ok = true; for (const f of listeners) f(n); };
      im.src = dir + n + '.' + (ext || 'webp');
    }
  }
  const get = n => (imgs[n] && imgs[n].ok ? imgs[n] : null);
  const onLoad = f => listeners.push(f);

  function glow(c) {
    if (glows[c]) return glows[c];
    const s = document.createElement('canvas'); s.width = s.height = 64;
    const g = s.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, c); r.addColorStop(.35, c + 'aa'); r.addColorStop(1, c + '00');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return (glows[c] = s);
  }
  // c must be a #rrggbb colour
  const blob = (ctx, c, x, y, rx, ry) => ctx.drawImage(glow(c), x - rx, y - (ry || rx), rx * 2, (ry || rx) * 2);
  function light(ctx, c, x, y, rx, ry, a) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a === undefined ? .6 : a; blob(ctx, c, x, y, rx, ry); ctx.restore();
  }
  function shadow(ctx, x, y, rx, ry, a) {
    ctx.save(); ctx.globalAlpha *= a === undefined ? .7 : a; blob(ctx, '#000000', x, y, rx * 1.25, ry * 1.25); ctx.restore();
  }
  function white(im) {
    let c = whites.get(im);
    if (!c) {
      c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      whites.set(im, c);
    }
    return c;
  }
  // Draws a cut-out picture standing on (x, y): fitted into maxW x maxH, bottom at y + lift. Returns the drawn height.
  function stand(ctx, name, x, y, maxW, maxH, o) {
    const im = get(name); if (!im) return 0;
    o = o || {};
    const s = Math.min(maxW / im.width, maxH / im.height), sq = o.squash || 1, w = im.width * s * (2 - sq), h = im.height * s * sq;
    ctx.save();
    ctx.translate(x, y);
    if (o.angle) ctx.rotate(o.angle);
    if (o.flip) ctx.scale(-1, 1);
    if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
    ctx.drawImage(im, -w / 2, -h, w, h);
    if (o.flash > 0) { ctx.globalAlpha *= Math.min(1, o.flash) * .8; ctx.drawImage(white(im), -w / 2, -h, w, h); }
    ctx.restore();
    return h;
  }

  function Particles(max) {
    let list = [];
    return {
      clear() { list = []; },
      get count() { return list.length; },
      emit(x, y, n, o) {
        for (let i = 0; i < n && list.length < (max || 600); i++) {
          const a = o.a !== undefined ? o.a + rand(-(o.spread || 0), o.spread || 0) : rand(0, TAU), v = rand(o.v0 || 0, o.v1 || 60);
          list.push({ x: x + rand(-(o.jx || 0), o.jx || 0), y: y + rand(-(o.jy || 0), o.jy || 0), vx: Math.cos(a) * v, vy: Math.sin(a) * v * (o.flat || 1),
            g: o.g || 0, t: 0, max: rand(o.l0 || .3, o.l1 || .9), r: rand(o.r0 || 2, o.r1 || 5), c: Array.isArray(o.c) ? o.c[Math.random() * o.c.length | 0] : o.c,
            add: o.add !== false, grow: o.grow || 0, drag: o.drag || 0, a1: o.alpha || (o.add === false ? .5 : 1) });
        }
      },
      draw(ctx, dt) {
        ctx.save();
        let n = 0;
        for (let i = 0; i < list.length; i++) {
          const p = list[i]; p.t += dt;
          if (p.t >= p.max) continue;
          list[n++] = p;
          const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy = p.vy * d + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          const k = p.t / p.max, r = p.r + p.grow * k;
          ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over'; ctx.globalAlpha = (1 - k) * p.a1;
          blob(ctx, p.c, p.x, p.y, r * 1.6);
        }
        list.length = n;
        ctx.restore();
      }
    };
  }

  root.Paint = { load, get, onLoad, glow, blob, light, shadow, stand, Particles, rand,
    FIRE: ['#ffd35a', '#ff9a2a', '#ff5a14', '#fff1c0'], SMOKE: ['#6b6660', '#837c74', '#4d4a46'], DUST: ['#a2947d', '#8d7f6c', '#6f6455'] };
})(typeof window !== 'undefined' ? window : globalThis);
