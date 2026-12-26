/* demo.js: pictures without playing. Loaded only for ?demo (asset sheet) and ?demo=scene (one frozen moment).
   Both use the renderer of the game on staged game states. Nothing is read from or written to saves, scores or settings. &theme=<id> picks the theme. */
(function (root) {
  const { COLS, ROWS, TYPES, ORDER } = Sim;
  const SEED = 7;

  const unit = (g, side, type, col, y, hp) => { const u = { id: g.nextId++, side, type, col, y, hp: TYPES[type].hp * (hp || 1), cd: 0.3, lock: null }; g.units.push(u); return u; };
  const empty = () => Sim.newGame({ seed: SEED, noAI: true, obstacles: [], crates: false });

  // wait until every picture the theme draws with has arrived (or failed)
  function whenLoaded(api, theme, then) {
    const t0 = Date.now(), look = () => { if (api.loaded(theme) || Date.now() - t0 > 15000) then(); else setTimeout(look, 50); };
    look();
  }

  // ---------- ?demo=scene: a battle in full swing, the same on every load and in every theme ----------
  function compose() {
    const g = Sim.newGame({ seed: SEED, noAI: true });
    g.income = Sim.INCOME; g.credits.p = 180;
    unit(g, 'p', 'vehicle', 0, 4.2); unit(g, 'p', 'infantry', 1, 5.3); unit(g, 'p', 'artillery', 2, 2.9); unit(g, 'p', 'infantry', 3, 4.4, .7);
    unit(g, 'p', 'rocketeer', 4, 5.6); unit(g, 'p', 'helicopter', 5, 6.4); unit(g, 'p', 'vehicle', 6, 7.0, .6);
    unit(g, 'e', 'infantry', 0, 6.0, .5); unit(g, 'e', 'vehicle', 1, 7.3, .8); unit(g, 'e', 'rocketeer', 3, 6.6); unit(g, 'e', 'helicopter', 2, 7.6);
    unit(g, 'e', 'artillery', 4, 9.6); unit(g, 'e', 'air', 5, 8.6); unit(g, 'e', 'infantry', 6, 9.0);
    g.base.p.hp = g.base.p.max * .8; g.base.e.hp = g.base.e.max * .4;
    return g;
  }
  function scene(api) {
    const random = Math.random, now = performance.now.bind(performance);
    let clock = 100000;
    Math.random = Sim.mulberry32(SEED); performance.now = () => clock;
    try {
      const g = compose();
      api.show(g);
      for (let i = 0; i < 84; i++) { clock += 1000 / 60; Sim.tick(g); api.frame(); }
    } finally { Math.random = random; performance.now = now; }
  }

  // ---------- ?demo: the asset sheet ----------
  const GROUPS = [
    { id: 'units', name: 'Units standing' }, { id: 'march', name: 'Units marching' }, { id: 'fight', name: 'Units firing' }, { id: 'field', name: 'Buildings, field, effects' },
  ];
  // one staged board per group: { g, flash, step(dt), tags: [[col, y, text]] }
  function stage(api, id) {
    const g = empty(), flash = [], tags = [];
    let step = () => {};
    if (id === 'units' || id === 'march') {
      ORDER.forEach((t, c) => { unit(g, 'p', t, c, 3.2); unit(g, 'e', t, c + 1, 8.8); tags.push([c, c % 2 ? 2 : 2.4, api.nameOf(t)], [c + 1, c % 2 ? 7.6 : 8, api.nameOf(t)]); });
      if (id === 'march') step = dt => { for (const u of g.units) { const d = u.side === 'p' ? 1 : -1, from = u.side === 'p' ? 2 : 10; u.y += d * TYPES[u.type].speed * dt; if ((u.y - from) * d > 3) u.y = from; } };
    } else if (id === 'fight') {
      const gap = { infantry: 1.3, vehicle: 1.8, helicopter: 1.6, rocketeer: 1.8, artillery: 2.6, air: 2 };
      // every column on its own board row, so each unit fires at its own opposite
      const keep = ORDER.map((t, c) => { const y = c % 2 ? 7.2 : 4.4; tags.push([c, c % 4 > 1 ? y - 1.2 : y - .8, api.nameOf(t)]); return [unit(g, 'p', t, c, y), unit(g, 'e', t, c, y + gap[t])]; });
      const all = [].concat(...keep), home = all.map(u => u.y);
      step = () => { Sim.tick(g); g.units = all; all.forEach((u, i) => { u.hp = TYPES[u.type].hp; u.y = home[i]; }); g.base.p.hp = g.base.p.max; g.base.e.hp = g.base.e.max; };
    } else {
      const w = api.words();
      g.obst = [['puddle', 1], ['wire', 3], ['teeth', 5]].map(([type, col], i) => ({ obst: true, id: 900 + i, type, col, row: 6, hp: Infinity, max: Infinity }));
      g.crates = [{ side: 'p', col: 0, y: ROWS - .5, taken: false }, { side: 'e', col: COLS - 1, y: .5, taken: false }];
      tags.push([1, 5.8, w.puddle], [3, 5.8, w.wire], [5, 5.8, w.teeth], [0, 11.6, w.crate], [1, 1.9, 'Own base and guns'], [5, 11.1, 'Enemy base and guns'], [1, 8.8, 'Unit lost'], [3, 8.8, 'Money'], [4, 1.7, 'Tap: ok'], [6, 1.7, 'refused']);
      g.base.p.hp = g.base.p.max * .4; g.base.e.hp = g.base.e.max * .2;
      let t = 0;
      step = dt => {
        t -= dt;
        for (const f of flash) f.age += dt;
        for (const p of g.pops) p.age += dt;
        g.pops = g.pops.filter(p => p.age < 1.2); flash.splice(0, flash.length, ...flash.filter(f => f.age < .4));
        if (t > 0) { if (t < .9) g.units = []; return; }
        t = 2.2;
        unit(g, 'e', 'vehicle', 1, 9.6);
        g.pops.push({ col: 3, y: 9.4, text: '+100', side: 'p', age: 0 });
        flash.push({ col: 4, age: 0, why: 'ok' }, { col: 6, age: 0, why: 'credits' });
      };
    }
    return { g, flash, step, tags };
  }

  // every picture file of a theme, from the lists the game itself loads
  function files(api, theme) {
    if (api.isPainted(theme)) {
      const dir = 'assets/' + theme + '/';
      return [['Pictures', api.names.map(n => [n, dir + n + '.webp'])], ['Animation strips', Object.keys((root.FRAMES || {})[theme] || {}).map(k => [k, 'assets/' + theme + '/anim/' + k + '.webp'])]];
    }
    const list = [];
    for (const t of ORDER) for (const k of ['p', 'e']) list.push([t + '_' + k, api.isSprites(theme) ? 'assets/units/' + t + '_' + k + '.png' : api.svg(t, k)]);
    return [[api.isSprites(theme) ? 'Unit sprites (field and obstacles are drawn in code, see above)' : 'Units (everything else is drawn in code, see above)', list]];
  }

  function sheet(api) {
    const el = document.createElement('div'); el.id = 'sheet';
    const css = document.createElement('style');
    css.textContent = '#sheet{position:fixed;inset:0;z-index:30;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:var(--gu-bg2,#020c10);color:var(--gu-text,#e6fffd);padding:calc(env(safe-area-inset-top) + 10px) 10px calc(env(safe-area-inset-bottom) + 20px);text-align:center}' +
      '#sheet h1{font-size:20px;margin:4px 0}#sheet h2{font-size:15px;margin:16px 0 6px;color:var(--gu-muted,#7fb8bd)}' +
      '#sheet .row{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:6px 0}' +
      '#sheet button{min-height:44px;min-width:44px;padding:0 10px;background:var(--gu-panel,#0d3c47);color:inherit;border:2px solid transparent;border-radius:10px;font:inherit;font-weight:700;font-size:13px}#sheet button.on{border-color:var(--gu-accent,#5ff3ff)}' +
      '#sheet .st{position:relative;display:inline-block}#sheet .st canvas{position:static;transform:none;touch-action:pan-y}' +
      '#sheet .tag{position:absolute;transform:translate(-50%,-50%);font-size:11px;font-weight:700;white-space:nowrap;background:rgba(2,12,16,.8);padding:0 3px;pointer-events:none}' +
      '#sheet .pics{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}#sheet figure{margin:0;width:96px;font-size:11px;word-break:break-all}' +
      '#sheet figure div{height:96px;display:flex;align-items:center;justify-content:center;background-size:cover}#sheet figure img{max-width:96px;max-height:96px}' +
      '#sheet figure.miss div{border:2px dashed var(--gu-danger,#ff6a6a);color:var(--gu-danger,#ff6a6a)}';
    document.head.appendChild(css); document.body.appendChild(el);
    let theme = api.theme(), group = 'units', playing = true, st = null, last = performance.now();
    const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    const buttons = (list, on, pick) => { const r = h('div', 'row'); for (const [id, name] of list) { const b = h('button', id === on ? 'on' : '', name); b.onclick = () => pick(id); r.appendChild(b); } return r; };
    function build() {
      const top = el.scrollTop, T = api.size();
      el.textContent = '';
      el.appendChild(h('h1', '', 'Asset sheet'));
      el.appendChild(buttons(api.themes(), theme, id => { theme = id; api.setTheme(id); whenLoaded(api, id, build); }));
      el.appendChild(buttons(GROUPS.map(x => [x.id, x.name]), group, id => { group = id; build(); }));
      el.appendChild(buttons([['play', playing ? 'Pause animation' : 'Play animation']], '', () => { playing = !playing; build(); }));
      st = stage(api, group);
      const box = h('div', 'st'), cv = h('canvas'); st.cv = cv; st.T = T; box.appendChild(cv);
      for (const [col, y, text] of st.tags) { const s = h('span', 'tag', text); s.style.left = Math.min(COLS - .7, Math.max(.7, col + .5)) * T + 'px'; s.style.top = (ROWS - y) * T + 'px'; box.appendChild(s); }
      el.appendChild(box);
      el.appendChild(h('h2', '', 'Icons on the unit buttons'));
      const ic = h('div', 'row'); for (const t of ORDER) { const b = h('button'); b.innerHTML = api.picOf(t).replace('<img ', '<img width="36" height="36" style="object-fit:contain;vertical-align:middle" ').replace('<svg ', '<svg width="36" height="36" style="vertical-align:middle" '); b.appendChild(document.createTextNode(' ' + api.nameOf(t))); ic.appendChild(b); } el.appendChild(ic);
      const ground = api.isPainted(theme) ? 'url(assets/' + theme + '/board.webp)' : 'none';
      for (const [title, list] of files(api, theme)) {
        if (!list.length) continue;
        el.appendChild(h('h2', '', title));
        const grid = h('div', 'pics');
        for (const [name, src] of list) {
          const f = h('figure'), d = h('div'), im = h('img'); d.style.backgroundImage = ground; im.alt = ''; im.onerror = () => { f.className = 'miss'; d.textContent = 'missing'; }; im.src = src;
          d.appendChild(im); f.appendChild(d); f.appendChild(h('span', '', name)); grid.appendChild(f);
        }
        el.appendChild(grid);
      }
      el.scrollTop = top;
      draw(0);
    }
    function draw(dt) { if (!st) return; st.step(dt); api.renderOn(st.cv, st.g, st.T, st.flash); }
    function loop(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; if (playing) draw(dt); GameUI.raf(loop); }
    build(); GameUI.raf(loop);
    root.__sheet = { draw };   // for tests
  }

  root.Demo = { run(api, mode) { whenLoaded(api, api.theme(), () => { if (mode === 'scene') { scene(api); api.onResize(() => scene(api)); } else sheet(api); document.body.dataset.demo = 'ready'; }); } };
})(window);
