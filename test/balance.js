// Balance checks, run with: node test/balance.js
// 1) static numbers (dps, hp, cost efficiency)
// 2) cost-matched squad duels on an empty course (matrix of remaining value)
// 3) full games of simple strategy bots against the built-in AI, over all enemy commanders
const Sim = require('../sim.js');
const { TYPES, ORDER, ROWS } = Sim;

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- 1) static
console.log('== static numbers (dps vs a target class, value = dps*hp/cost, higher = more efficient)');
console.log('type        cost  hp   dps   range  vs foot  vs trk  vs air  vs bld');
for (const t of ORDER) {
  const T = TYPES[t], dps = T.dmg / T.rate;
  const f = k => (dps * T.mult[k]).toFixed(1).padStart(6);
  console.log(t.padEnd(11), String(T.cost).padStart(4), String(T.hp).padStart(4), dps.toFixed(1).padStart(5), T.range.toFixed(1).padStart(6), f('foot') + ' ', f('tracked') + ' ', f('air') + ' ', f('bld'));
}

// ---------- 2) duels
function duel(a, b, K, cols) {
  const g = Sim.newGame({ noAI: true, obstacles: [], crates: false, rng: mulberry32(1) });
  const place = (side, type, n) => {
    const stackAir = {}, stackGnd = {};
    for (let i = 0; i < n; i++) {
      const col = cols[i % cols.length], layer = TYPES[type].cls === 'air' ? stackAir : stackGnd;
      const k = layer[col] = (layer[col] || 0) + 1;
      const off = (k - 1) * 0.6;
      g.units.push({ id: g.nextId++, side, type, col, y: side === 'p' ? 2 - off : 10 + off, hp: TYPES[type].hp, cd: 0.3, lock: null });
    }
  };
  const na = Math.max(1, Math.round(K / TYPES[a].cost)), nb = Math.max(1, Math.round(K / TYPES[b].cost));
  place('p', a, na); place('e', b, nb);
  const val = side => g.units.filter(u => u.side === side).reduce((s, u) => s + TYPES[u.type].cost * u.hp / TYPES[u.type].hp, 0);
  const v0a = na * TYPES[a].cost, v0b = nb * TYPES[b].cost;
  for (let i = 0; i < 20 * 120; i++) {
    Sim.step(g, 0.05);
    if (!g.units.some(u => u.side === 'p') || !g.units.some(u => u.side === 'e')) break;
    // freeze base damage out of the picture: units that reach a base would shoot it, keep bases huge
    g.base.p.hp = g.base.e.hp = 1e9;
  }
  return (val('p') / v0a - val('e') / v0b); // +1 = row wins with everything alive, -1 = row loses completely
}
const K = Number(process.env.K) || 2100; // 2100 so that unit counts are close to proportional (round(K/cost)) for every cost incl. 350
console.log('\n== cost-matched duels, ' + K + ' credits per side (row vs column; +1 row wins cleanly, -1 loses)');
const names = ORDER.map(t => t.slice(0, 7).padEnd(7));
console.log('            ' + names.join(' '));
const score = {};
for (const a of ORDER) {
  let line = a.padEnd(11) + ' ';
  score[a] = 0;
  for (const b of ORDER) {
    if (a === b) { line += '   .    '; continue; }
    const r = (duel(a, b, K, [2, 3, 4]) + duel(a, b, K, [1, 3, 5]) + duel(a, b, K, [3])) / 3;
    score[a] += r;
    line += ((r >= 0 ? '+' : '') + r.toFixed(2)).padStart(7) + ' ';
  }
  console.log(line);
}
console.log('overall    ', ORDER.map(t => t + ' ' + (score[t] / (ORDER.length - 1)).toFixed(2)).join('  '));

// ---------- 3) bots vs AI
function runGame(botFn, seed, maxT, income, difficulty) {
  const rng = mulberry32(seed);
  const foes = Object.keys(Sim.FOES), foe = foes[seed % foes.length];   // the seeds go through all commanders
  const g = Sim.newGame({ rng, income, difficulty, setup: { foe, field: 'mixed', twist: 'none' } });
  const bot = botFn(g, rng);
  const dt = 0.1;
  while (!g.over && g.t < (maxT || 600)) { bot(); Sim.step(g, dt); }
  return { res: g.over || 'timeout', t: g.t, hp: g.base.p.hp, score: Sim.score(g).total };
}
const answer = t => Sim.COUNTERS[t][0][0];   // the best counter unit
const bots = {
  idle: () => () => {},
  'rush infantry': g => () => { for (const c of [3, 4, 5, 6]) Sim.spawn(g, 'p', 'infantry', c); },
  'rush vehicle': g => () => { for (const c of [3, 4, 5, 6]) Sim.spawn(g, 'p', 'vehicle', c); },
  'rush air': g => () => { for (const c of [3, 4, 5, 6]) Sim.spawn(g, 'p', 'air', c); },
  'rush heli': g => () => { for (const c of [3, 4, 5, 6]) Sim.spawn(g, 'p', 'helicopter', c); },
  'rush rocketeer': g => () => { for (const c of [3, 4, 5, 6]) Sim.spawn(g, 'p', 'rocketeer', c); },
  'rush artillery': g => () => { for (const c of [3, 4, 5, 6]) Sim.spawn(g, 'p', 'artillery', c); },
  // combined arms: artillery and rocketeers behind a vehicle/infantry screen, all in the right lanes
  'combined arms': g => { const q = ['vehicle', 'artillery', 'infantry', 'rocketeer', 'infantry', 'helicopter', 'vehicle', 'artillery']; let i = 0, cd = 0; return () => { for (const c of [3, 4, 5, 6]) { if (Sim.spawn(g, 'p', q[i % q.length], c) === null) i++; } }; },
  // defend: answers every attacker in the own half once with the unit that beats it, attacks with single units when nobody comes
  defend: g => { const done = new Set(); let i = 0; return () => {
    const u = g.units.filter(e => e.side === 'e' && e.y < ROWS * 0.5 && e.y > 1 && !done.has(e.id)).sort((a, b) => a.y - b.y)[0];
    if (u) { const t = answer(u.type); if (!Sim.spawn(g, 'p', t, u.col) || !Sim.spawn(g, 'p', t, Math.max(0, u.col - 1))) done.add(u.id); return; }
    const f = g.units.find(e => e.side === 'e' && e.y >= ROWS * 0.5), t = f ? answer(f.type) : ['vehicle', 'artillery', 'infantry', 'helicopter'][i % 4];
    if (g.credits.p >= TYPES[t].cost + 45 && !Sim.spawn(g, 'p', t, 4 + i % 2)) i++; }; },
  // push: defends in the same way, but saves for small mixed attacks
  push: g => { const done = new Set(), W = [['vehicle', 'artillery'], ['vehicle', 'rocketeer', 'infantry'], ['helicopter', 'artillery']]; let i = 0, wave = null; return () => {
    const u = g.units.filter(e => e.side === 'e' && e.y < ROWS * 0.5 && e.y > 1 && !done.has(e.id)).sort((a, b) => a.y - b.y)[0];
    if (u) { const t = answer(u.type); if (!Sim.spawn(g, 'p', t, u.col) || !Sim.spawn(g, 'p', t, Math.max(0, u.col - 1))) done.add(u.id); return; }
    if (!wave && g.credits.p >= W[i % 3].reduce((a, t) => a + TYPES[t].cost, 0)) wave = W[i++ % 3].slice();
    if (wave) { if (!Sim.spawn(g, 'p', wave[0], i % 2 ? 4 : 5)) wave.shift(); if (!wave.length) wave = null; } }; },
  'crate runner': g => { let done = false; return () => { if (!done && Sim.spawn(g, 'p', 'infantry', 0) === null) done = true; }; },
};
console.log('\n== simulated games vs the built-in AI (20 seeds each, income ' + Sim.INCOME + ' for both, start credits ' + Sim.START_CREDITS.p + ' vs ' + Sim.START_CREDITS.e + ')');
for (const [name, fn] of Object.entries(bots)) {
  let w = 0, l = 0, to = 0, T = 0;
  for (let s = 1; s <= 20; s++) { const r = runGame(fn, s * 7919); if (r.res === 'win') w++; else if (r.res === 'lose') l++; else to++; T += r.t; }
  console.log(name.padEnd(16), 'win', String(w).padStart(2), 'lose', String(l).padStart(2), 'timeout', String(to).padStart(2), ' avg length', (T / 20).toFixed(0) + ' s');
}

// ---------- 4) pace sweep: what the income slider does to game length and score (combined-arms bot vs AI, 20 seeds)
console.log('\n== income sweep (credits/s for both sides), combined-arms bot vs AI, 20 seeds');
console.log('income  wins  avg length  avg score (all games)  avg score (wins)');
for (const inc of [5, 9.5, 14, 25, 50, 100]) {
  let w = 0, T = 0, S = 0, SW = 0;
  for (let s = 1; s <= 20; s++) { const r = runGame(bots['combined arms'], s * 7919, 900, inc); if (r.res === 'win') { w++; SW += r.score; } T += r.t; S += r.score; }
  console.log(String(inc).padEnd(7), String(w).padStart(4), (T / 20).toFixed(0).padStart(8) + ' s', String(Math.round(S / 20)).padStart(14), String(w ? Math.round(SW / w) : '-').padStart(21));
}
// ---------- 5) difficulty (AI income x0.7 / 1.0 / 1.3) at the standard pace and at 25/s
console.log('\n== difficulty, combined-arms bot vs AI, 20 seeds');
console.log('pace  difficulty  wins  avg length  avg score of wins');
for (const inc of [Sim.INCOME, 25]) for (const d of ['easy', 'normal', 'hard']) {
  let w = 0, T = 0, SW = 0;
  for (let s = 1; s <= 20; s++) { const r = runGame(bots['combined arms'], s * 7919, 900, inc, d); if (r.res === 'win') { w++; SW += r.score; } T += r.t; }
  console.log(String(inc).padEnd(5), d.padEnd(10), String(w).padStart(5), (T / 20).toFixed(0).padStart(8) + ' s', String(w ? Math.round(SW / w) : '-').padStart(14));
}

// ---------- 6) what does the AI field at different paces? (combined-arms bot as the opponent, 12 seeds)
console.log('\n== AI throughput: spend ratio (credits spent / earned), units fielded per minute, units alive on average, average lifetime');
console.log('pace  difficulty  spend/earn  units/min  alive  lifetime');
for (const d of ['normal', 'hard']) for (const inc of [Sim.INCOME, 25, 50, 100]) {
  let sp = 0, earn = 0, cnt = 0, alive = 0, ticks = 0, T = 0, life = 0, lifeN = 0;
  for (let s = 1; s <= 12; s++) {
    const g = Sim.newGame({ rng: mulberry32(s * 77), income: inc, difficulty: d }), bot = bots['combined arms'](g), born = new Map();
    while (!g.over && g.t < 300) {
      bot();
      const before = g.units.filter(u => u.side === 'e');
      Sim.step(g, 0.1);
      const now = new Set(g.units.filter(u => u.side === 'e').map(u => u.id));
      for (const u of g.units) if (u.side === 'e' && !born.has(u.id)) { born.set(u.id, g.t); cnt++; }
      for (const u of before) if (!now.has(u.id)) { life += g.t - born.get(u.id); lifeN++; }
      alive += now.size; ticks++;
    }
    sp += g.stats.e.spent; earn += Sim.START_CREDITS.e + inc * Sim.DIFFICULTY[d] * g.t; T += g.t;
  }
  console.log(String(inc).padEnd(5), d.padEnd(10), (sp / earn).toFixed(2).padStart(10), (cnt / (T / 60)).toFixed(0).padStart(10), (alive / ticks).toFixed(1).padStart(6), (life / Math.max(1, lifeN)).toFixed(1).padStart(8) + ' s');
}

console.log('\n== score of the simple bots (standard income, 20 seeds, avg over all games)');
for (const [name, fn] of Object.entries(bots)) { let S = 0; for (let s = 1; s <= 20; s++) S += runGame(fn, s * 7919).score; console.log(name.padEnd(16), Math.round(S / 20)); }
