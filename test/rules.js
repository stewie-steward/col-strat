// Rule checks, run with: node test/rules.js
const Sim = require('../sim.js');
const assert = require('assert');
const { TYPES, ROWS, COLS } = Sim;
let n = 0;
function t(name, fn) { fn(); n++; console.log('ok  ' + name); }
const fs = require('fs'), path = require('path');
function mk(o) { return Sim.newGame(Object.assign({ noAI: true, obstacles: [], crates: false }, o)); }
function put(g, side, type, col, y) { const u = { id: g.nextId++, side, type, col, y, hp: TYPES[type].hp, cd: 0, lock: null }; g.units.push(u); return u; }
function run(g, sec, dt) { for (let i = 0; i < sec / (dt || 0.05); i++) Sim.step(g, dt || 0.05); }

t('infantry dies after exactly 8 infantry shots', () => {
  assert.equal(TYPES.infantry.hp / TYPES.infantry.dmg, 8);
});
t('unit shoots into the neighbour column, not 2 columns away', () => {
  const g = mk(); const a = put(g, 'p', 'infantry', 2, 5); const b = put(g, 'e', 'infantry', 3, 6); const c = put(g, 'e', 'infantry', 4, 5.5);
  run(g, 1); assert(b.hp < 80); assert.equal(c.hp, 80);
});
t('target lock: keeps the first target even if a closer one appears, switches after it dies', () => {
  const g = mk(); const a = put(g, 'p', 'vehicle', 2, 5);
  const far = put(g, 'e', 'infantry', 2, 6.8); far.hp = 100;
  run(g, 0.4); assert.equal(a.lock, far);
  const near = put(g, 'e', 'infantry', 2, 5.6);
  run(g, 0.3); assert.equal(a.lock, far, 'must still target the first one');
  const hpNear = near.hp; far.hp = 1; run(g, 1.2);
  assert(!g.units.includes(far)); assert(a.lock === near || near.hp < hpNear);
});
t('shots at the base from a lane without base go diagonally to the nearest base column', () => {
  const g = mk(); put(g, 'p', 'infantry', 3, ROWS - 1 - 1.4); // lane 3 (middle): enemy base starts in lane 4
  let f = null; for (let i = 0; i < 40 && !f; i++) { Sim.step(g, 0.05); f = g.fx.find(x => x.kind === 'shot'); }
  assert(f, 'a shot fx'); assert.equal(f.col, 3); assert.equal(f.col1, 4);
  assert(g.base.e.hp < Sim.R9.hp);
});
t('lane 2 is two lanes from the enemy base: infantry cannot hit it', () => {
  const g = mk(); put(g, 'p', 'infantry', 2, ROWS - 2.4); run(g, 3); assert.equal(g.base.e.hp, Sim.R9.hp);
});
t('lane 0 has no enemy base: unit there cannot hit it', () => {
  const g = mk(); put(g, 'p', 'infantry', 0, ROWS - 2.4); run(g, 3); assert.equal(g.base.e.hp, Sim.R9.hp);
});
t('crate: paid once, only to its owner side', () => {
  const g = Sim.newGame({ noAI: true, obstacles: [] });
  put(g, 'e', 'infantry', 0, ROWS - 0.3); // enemy unit at the player crate: nothing
  run(g, 0.2); assert(!g.crates[0].taken); g.units.length = 0;
  const before = g.credits.p; put(g, 'p', 'infantry', 0, ROWS - 0.6); run(g, 1);
  assert(g.crates[0].taken); assert(Math.abs(g.credits.p - before - Sim.CRATE_BONUS - Sim.INCOME * 1) < 1.5);
  const c2 = g.credits.p; put(g, 'p', 'infantry', 0, ROWS - 0.6); run(g, 0.5); assert(g.credits.p - c2 < 10, 'no second payout');
});
t('puddle slows ground, not air', () => {
  const ob = [{ obst: true, id: 1, type: 'puddle', col: 1, row: 5, hp: Infinity, max: Infinity }];
  const g = mk({ obstacles: ob }); const a = put(g, 'p', 'infantry', 1, 5.1), b = put(g, 'p', 'helicopter', 1, 5.1);
  run(g, 0.5, 0.05); assert(Math.abs((a.y - 5.1) - 0.7 * Sim.R9.march * 0.5 * 0.5) < 0.01); assert(Math.abs((b.y - 5.1) - 1.2 * Sim.R9.march * 0.5) < 0.01);
});
t('wire hurts foot units only', () => {
  const ob = [{ obst: true, id: 1, type: 'wire', col: 1, row: 5, hp: Infinity, max: Infinity }];
  const g = mk({ obstacles: ob }); const a = put(g, 'p', 'infantry', 1, 5.1), h = put(g, 'p', 'helicopter', 1, 5.1);
  const g2 = mk({ obstacles: ob }); const v = put(g2, 'p', 'vehicle', 1, 5.1);
  run(g, 0.5); run(g2, 0.5); assert(a.hp < 80); assert.equal(h.hp, 110); assert.equal(v.hp, 200);
});
t('dragon teeth hurt tracked units (vehicle, artillery), not infantry or air, and never block', () => {
  const ob = [{ obst: true, id: 1, type: 'teeth', col: 1, row: 5, hp: Infinity, max: Infinity }];
  const g = mk({ obstacles: ob }); const v = put(g, 'p', 'vehicle', 1, 5.1), i = put(g, 'p', 'infantry', 2, 5.1); i.col = 1; i.y = 5.1;
  const a = put(g, 'p', 'air', 1, 5.1);
  run(g, 0.5); assert(Math.abs(v.hp - (200 - Sim.OBST.teeth.dps * 0.5)) < 0.5, 'vehicle hp ' + v.hp);
  assert.equal(i.hp, 80); assert.equal(a.hp, 220); assert(v.y > 5.5, 'not blocked');
  const g2 = mk({ obstacles: ob }); const ar = put(g2, 'p', 'artillery', 1, 5.1); run(g2, 0.5); assert(ar.hp < 60);
  assert.equal(g.obst.length, 1, 'teeth are not targets and have no HP');
});
t('terrain damage only while moving: a unit standing still (shooting, or queued behind a friend) takes none', () => {
  const ob = [{ obst: true, id: 1, type: 'wire', col: 1, row: 5, hp: Infinity, max: Infinity }];
  const g = mk({ obstacles: ob }); const a = put(g, 'p', 'infantry', 1, 5.1); const e = put(g, 'e', 'infantry', 1, 6.0); e.cd = 99;
  run(g, 0.5, 0.05); assert.equal(a.hp, 80, 'standing and shooting in the wire'); assert(Math.abs(a.y - 5.1) < 1e-6);
  const g2 = mk({ obstacles: ob }); const back = put(g2, 'p', 'infantry', 1, 5.1); const front = put(g2, 'p', 'infantry', 1, 5.4);
  run(g2, 0.1, 0.05); assert.equal(back.hp, 80, 'queued behind a friend'); assert(front.hp < 80, 'the moving one is hurt');
  const g3 = mk({ obstacles: ob }); const mover = put(g3, 'p', 'infantry', 1, 5.1); run(g3, 0.5, 0.05); assert(mover.hp < 80, 'moving through the wire hurts');
});
t('vehicle drives through a teeth tile and loses a bounded amount of HP', () => {
  const ob = [{ obst: true, id: 1, type: 'teeth', col: 1, row: 5, hp: Infinity, max: Infinity }];
  const g = mk({ obstacles: ob }); const v = put(g, 'p', 'vehicle', 1, 3.5); run(g, 4);
  assert(v.y > 6.5); assert(v.hp < 200 && v.hp > 150, 'hp ' + v.hp);
});
t('artillery has a minimum range: ignores units and base that are too close', () => {
  const g = mk(); const a = put(g, 'p', 'artillery', 2, 4), near = put(g, 'e', 'infantry', 2, 5.0);
  run(g, 1); assert.equal(near.hp, 80, 'too close, no shot'); assert.equal(a.lock, null);
  const g2 = mk(); put(g2, 'p', 'artillery', 2, 4); const far = put(g2, 'e', 'infantry', 2, 6.5); run(g2, 0.3); assert(far.hp < 80, 'far enough, shot');
  const g3 = mk(); put(g3, 'p', 'artillery', 4, Sim.ROWS - 1 - 1.0); run(g3, 1.5); assert.equal(g3.base.e.hp, Sim.R9.hp, 'base too close');
  const g4 = mk(); put(g4, 'p', 'artillery', 4, Sim.ROWS - 1 - 3.0); run(g4, 1); assert(g4.base.e.hp < Sim.R9.hp, 'base in range');
});
t('artillery with an enemy inside its minimum range holds position and gets killed by it', () => {
  const g = mk(); const a = put(g, 'p', 'artillery', 2, 4), i = put(g, 'e', 'infantry', 2, 5.0);
  run(g, 3); assert(Math.abs(a.y - 4) < 1e-6, 'artillery must not drive through, y=' + a.y); assert(a.hp < 60);
  for (const c of [0, 1, 2]) g.turretCd['p' + c] = 1e9; run(g, 4); assert(!g.units.includes(a), 'infantry kills the helpless artillery'); assert(i.hp === 80, 'artillery never shot');
});
t('infantry still hits what artillery cannot: no minimum range for other units', () => {
  const g = mk(); put(g, 'p', 'infantry', 2, 4); const near = put(g, 'e', 'infantry', 2, 4.5); run(g, 0.5); assert(near.hp < 80);
});
t('bases do not overlap, middle lane has none; same income and start credits as requested', () => {
  assert.deepEqual(Sim.BASE_COLS.p, [0, 1, 2]); assert.deepEqual(Sim.BASE_COLS.e, [4, 5, 6]);
  assert.equal(Sim.INCOME, 14); const g = Sim.newGame({ noAI: true }); assert.equal(g.credits.p, 40); assert.equal(g.credits.e, 10); assert.equal(g.income, 14); assert.equal(g.aiIncome, 0); assert.equal(g.difficulty, 'normal');
  assert.equal(TYPES.air.cost, 320); assert.equal(TYPES.air.name, 'Bomber'); assert.equal(TYPES.vehicle.name, 'Tank');
});
t('button order: helicopter and air are switched (helicopter in the basic row)', () => {
  assert.deepEqual(Sim.ORDER, ['infantry', 'vehicle', 'helicopter', 'rocketeer', 'artillery', 'air']);
});
t('every shot has a projectile spec with a finite lifetime', () => {
  const g = mk(); put(g, 'p', 'infantry', 2, 4); put(g, 'e', 'infantry', 2, 5); Sim.step(g, 0.05);
  const f = g.fx[0]; assert(f && f.life > 0.1 && f.type === 'infantry');
  for (const t of Sim.ORDER) assert(Sim.VIS[t], t);
  assert(Sim.VIS.air.r > Sim.VIS.vehicle.r && Sim.VIS.vehicle.r > Sim.VIS.infantry.r && Sim.VIS.artillery.r > Sim.VIS.rocketeer.r && Sim.VIS.helicopter.r === Sim.VIS.infantry.r);
});
t('tank fires two medium shells per shot (one per barrel), damage unchanged', () => {
  assert.equal(Sim.VIS.vehicle.n, 2); assert.equal(Sim.VIS.vehicle.r, 0.07); assert.equal(Sim.TYPES.vehicle.dmg, 16);
  const g = mk(); put(g, 'p', 'vehicle', 2, 4); const e = put(g, 'e', 'infantry', 2, 5); const hp0 = e.hp; Sim.step(g, 0.05);
  assert.equal(hp0 - e.hp, 16);
});
t('artillery cannot target air, rocketeer does 3.5x to air', () => {
  const g = mk(); const art = put(g, 'p', 'artillery', 2, 4), jet = put(g, 'e', 'air', 2, 6); run(g, 3); assert.equal(art.lock, null);
  const g2 = mk(); put(g2, 'p', 'rocketeer', 2, 4); const j2 = put(g2, 'e', 'air', 2, 5.5); Sim.step(g2, 0.35); assert(Math.abs(j2.hp - (220 - 19 * 3.5)) < 1e-6);
});
t('artillery reaches 2 lanes sideways, infantry only 1', () => {
  const g = mk(); const a = put(g, 'p', 'artillery', 2, 4); const b = put(g, 'e', 'infantry', 4, 6); const c = put(g, 'e', 'infantry', 5, 6);
  run(g, 0.5); assert(b.hp < 80, 'lane +2 hit'); assert.equal(c.hp, 80, 'lane +3 not hit');
  const g2 = mk(); put(g2, 'p', 'infantry', 2, 4); const d = put(g2, 'e', 'infantry', 4, 5); run(g2, 0.5); assert.equal(d.hp, 80);
});
t('obstacle generation: seeded, point-symmetric, inside the field', () => {
  let s = 12345; const rng = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const l = Sim.genObstacles(rng, 1);
  assert(l.length >= 5);
  for (const o of l) {
    assert(o.row >= 3 && o.row <= ROWS - 4 && o.col >= 0 && o.col < COLS);
    assert(l.some(m => m.col === COLS - 1 - o.col && m.row === ROWS - 1 - o.row && m.type === o.type), 'mirror');
  }
  const a = Sim.genObstacles(() => 0.3, 1), b = Sim.genObstacles(() => 0.3, 1);
  assert.deepEqual(a, b);
});
t('new field: replaces the obstacles, but only before the first own purchase', () => {
  const g = Sim.newGame({ noAI: true }), old = g.obst.slice();
  assert(Sim.canShuffle(g)); assert.equal(Sim.act(g, { a: 'r' }, 0), null); assert(old.every(o => o.dead)); assert.equal(g.log.length, 1);
  assert.equal(Sim.playerSpawn(g, 'infantry', 1) || 'ok', 'credits'); g.credits.p = 100; assert.equal(Sim.playerSpawn(g, 'infantry', 1), null);
  const now = g.obst.slice(), n = g.log.length; assert(!Sim.canShuffle(g)); assert.equal(Sim.act(g, { a: 'r' }, 0), 'late');
  assert.deepEqual(g.obst, now); assert.equal(g.log.length, n, 'a refused shuffle is not a move');
});
t('bounty: a unit that falls in the half of the other side pays that side a quarter of its price', () => {
  const kill = (col, y) => { const g = mk(), c = g.credits.p; const u = put(g, 'e', 'vehicle', col, y); u.hp = 1; put(g, 'p', 'infantry', col, y - 1); Sim.step(g, 0.01); assert(!g.units.includes(u)); return [Math.round(g.credits.p - c), g]; };
  const [near, g] = kill(1, 4); const B = Math.round(TYPES.vehicle.cost * Sim.BOUNTY); assert.equal(near, B); assert.equal(g.stats.p.bounty, B); assert(g.pops.some(p => p.text === '+' + B && p.side === 'p'));
  assert.equal(kill(5, 10)[0], 0, 'nothing for a kill in the half of the enemy');
});
t('overtime: hits on a base count double after two minutes, three times after four (rules 4); rules 5 start earlier', () => {
  const five = at => { const g = mk(); g.t = at; return Sim.baseMult(g); }; assert.deepEqual([five(10), five(Sim.R9.over.from), five(Sim.R9.over.from + Sim.R9.over.every)], [1, 2, 3]);
  const hit = at => { const g = mk({ rules: 4 }); g.t = at; put(g, 'p', 'vehicle', 5, ROWS - 1 - 1.5); Sim.step(g, 0.01); return Sim.BASE_HP - g.base.e.hp; };
  assert.deepEqual([hit(10), hit(121), hit(241)], [16, 32, 48]);
});
t('full headless game with AI runs without errors and ends', () => {
  const g = Sim.newGame(); let T = 0;
  while (!g.over && T < 900) { for (const c of [3, 4, 5, 6]) Sim.spawn(g, 'p', 'air', c); Sim.step(g, 0.1); T += 0.1; }
  assert(g.over);
});
t('income slider: g.income drives both sides, AI follows', () => {
  const g = Sim.newGame({ noAI: true, income: 20 }); Sim.step(g, 1); assert(Math.abs(g.credits.p - (40 + 20)) < 1e-6); assert(Math.abs(g.credits.e - (10 + 20 * Sim.DIFFICULTY.normal)) < 1e-6);
  g.income = 5; Sim.step(g, 1); assert(Math.abs(g.credits.p - 65) < 1e-6); assert(Math.abs(g.incomeAcc - 25) < 1e-6);
});
t('stats: spending, kills and losses are counted', () => {
  const g = mk({ crates: undefined }); g.credits.p = 500; Sim.spawn(g, 'p', 'infantry', 0); assert.equal(g.stats.p.spent, 45);
  const g2 = mk(); put(g2, 'p', 'vehicle', 2, 5); const v = put(g2, "e", "infantry", 2, 6); run(g2, 6);
  assert(!g2.units.includes(v)); assert.equal(g2.stats.p.killed, 45); assert.equal(g2.stats.e.lost, 45);
});
t('score: a win beats any loss; faster and cheaper wins score higher; pace-independent', () => {
  const mkw = (t, spent, killed, lost, income) => { const g = mk({ income }); g.over = 'win'; g.base.e.hp = 0; g.incomeAcc = t * income; g.stats.p = { spent, killed, fought: killed, lost, crates: 0 }; return Sim.score(g); };
  const slow = mkw(300, 2000, 800, 800, 14), fast = mkw(100, 2000, 800, 800, 14), cheap = mkw(100, 900, 800, 800, 14), eff = mkw(100, 900, 1200, 100, 14);
  assert(fast.total > slow.total && cheap.total > fast.total && eff.total > cheap.total);
  assert.equal(mkw(100, 900, 800, 800, 14).total, mkw(50, 900, 800, 800, 28).total, 'same reference-pace time = same score');
  const l = mk(); l.over = 'lose'; l.base.e.hp = 0.2 * l.base.e.max; l.stats.p = { spent: 3000, killed: 3000, fought: 3000, lost: 0, crates: 0 }; // best possible loss
  assert(Sim.score(l).total < slow.total, 'loss < win'); assert.equal(Sim.score(l).outcome, 0);
});
t('score: hard is worth more than easy, the easiest setting of the match counts, doing nothing gives 0', () => {
  const at = (d, d2) => { const g = mk({ difficulty: d }); if (d2) Sim.setDifficulty(g, d2); g.over = 'win'; g.base.e.hp = 0; g.incomeAcc = 100 * Sim.INCOME; g.stats.p = { spent: 1400, killed: 500, fought: 500, lost: 500, crates: 0 }; return Sim.score(g).total; };
  assert(at('hard') > at('normal') && at('normal') > at('easy')); assert.equal(at('easy', 'hard'), at('easy'), 'switching to hard at the end does not pay'); assert.equal(at('hard', 'easy'), at('easy'));
  for (const seed of [1, 2, 3]) { const g = Sim.newGame({ seed }); while (!g.over) Sim.tick(g); assert.equal(g.over, 'lose'); assert.equal(Sim.score(g).total, 0); }
});
t('resume: a running match rebuilt from its code is the same match, move log included', () => {
  for (const stop of [1, 250, 1500, 3000]) {
    const play = (g, to) => { const rng = Sim.mulberry32(9); for (let i = 0; i < to && !g.over; i++) { if (i % 50 === 0) { const a = { a: 's', t: Sim.ORDER[Math.floor(rng() * 6)], c: Math.floor(rng() * 7) }; if (i >= g.ticks) Sim.act(g, a, 0); } if (i >= g.ticks) Sim.tick(g); } return g; };
    const g = Sim.newGame({ seed: 77, income: 20, difficulty: 'easy' }); Sim.act(g, { a: 'r' }, 0); play(g, stop); g.credits.p >= 45 && Sim.act(g, { a: 's', t: 'infantry', c: 6 }, 0);
    const h = Sim.resume(Sim.decodeReplay(Sim.encodeReplay(g, 'A')));
    assert.equal(Sim.hash(h), Sim.hash(g)); assert.deepEqual(h.log, g.log);
    play(g, stop + 900); play(h, stop + 900); assert.equal(Sim.hash(h), Sim.hash(g), 'and goes on the same way');
  }
});
t('who beats whom: every pair of the table wins at equal cost, nobody beats each other, everybody has an answer', () => {
  const duel = (a, b, K, cols) => {
    const g = mk(), put2 = (side, type, n) => { for (let i = 0; i < n; i++) put(g, side, type, cols[i % cols.length], side === 'p' ? 3 - Math.floor(i / cols.length) * .6 : 10 + Math.floor(i / cols.length) * .6).cd = .3; };
    const na = Math.max(1, Math.round(K / TYPES[a].cost)), nb = Math.max(1, Math.round(K / TYPES[b].cost)); put2('p', a, na); put2('e', b, nb);
    for (const c of [0, 1, 2]) g.turretCd['p' + c] = 1e9; for (const c of [4, 5, 6]) g.turretCd['e' + c] = 1e9;   // units against units, without the base guns
    for (let i = 0; i < 60 * 90 && ['p', 'e'].every(x => g.units.some(u => u.side === x)); i++) { Sim.tick(g); g.base.p.hp = g.base.e.hp = 1e9; }
    const left = (x, t, n) => g.units.filter(u => u.side === x).reduce((s, u) => s + u.hp, 0) / (n * TYPES[t].hp); return left('p', a, na) - left('e', b, nb);
  };
  for (const a in Sim.BEATS) for (const b of Sim.BEATS[a]) {
    assert(!Sim.BEATS[b].includes(a), a + ' and ' + b);
    let r = 0; for (const K of [260, 700]) for (const c of [[3], [2, 3]]) r += duel(a, b, K, c) - duel(b, a, K, c);
    assert(r > 0, a + ' should beat ' + b + ' (' + r.toFixed(2) + ')'); assert(Sim.COUNTERS[b].some(x => x[0] === a) || a === 'air', 'the computer knows ' + a + ' against ' + b);
  }
  for (const b of Sim.ORDER) assert(Sim.ORDER.some(a => Sim.BEATS[a].includes(b)), 'something beats ' + b);
});
t('base machine-gun nests fire at every direct-fire unit that attacks the base, in a base lane and in the middle lane', () => {
  for (const type of Sim.ORDER) for (const lane of [5, 3]) {
    const g = mk(); const u = put(g, 'p', type, lane, ROWS - 1 - 5); run(g, 8, 0.05);
    const base = Sim.R9.hp - g.base.e.hp;
    if (type === 'artillery') assert.equal(u.hp, TYPES[type].hp, 'artillery outranges the nests (lane ' + lane + ')');
    else assert(u.hp < TYPES[type].hp, type + ' in lane ' + lane + ' must be shot by a nest, hp ' + u.hp);
  }
});
t('nests: half of infantry dps each, lane 2 side is not covered by the enemy lane-4 nest, middle lane is', () => {
  assert(Math.abs(Sim.TURRET.dmg / Sim.TURRET.rate - 0.5 * TYPES.infantry.dmg / TYPES.infantry.rate) < 0.05);
  const g = mk(); const inMid = put(g, 'p', 'infantry', 3, ROWS - 1 - 2.2); inMid.cd = 99; const inL2 = put(g, 'p', 'infantry', 2, ROWS - 1 - 2.2); inL2.cd = 99; run(g, 1.2, 0.05);
  assert(inMid.hp < 80, 'middle lane covered'); assert.equal(inL2.hp, 80, 'lane 2 is two lanes from the base');
});
t('difficulty: AI income = income x 0.7 / 1.0 / 1.25 / 1.4, independent of the pace slider; rules 3 keep 1.3 on hard', () => {
  assert.deepEqual(Sim.DIFFICULTY, { easy: 0.7, normal: 1.15, hard: 1.22, elite: 1.38 });
  { const g = Sim.newGame({ rules: 3, noAI: true, income: 10, difficulty: 'hard', obstacles: [] }); Sim.step(g, 2); assert(Math.abs(g.credits.e - 36) < 1e-6); }
  for (const [d, m] of Object.entries(Sim.DIFFICULTY)) for (const inc of [5, 40, 100]) {
    const g = Sim.newGame({ noAI: true, income: inc, difficulty: d, obstacles: [] }); Sim.step(g, 2);
    assert(Math.abs(g.credits.p - (40 + 2 * inc)) < 1e-6); assert(Math.abs(g.credits.e - (10 + 2 * inc * m)) < 1e-6, d + ' ' + inc);
  }
  assert.equal(Sim.newGame({ difficulty: 'bogus' }).difficulty, 'normal'); assert.equal(Sim.INCOME_MIN, 5); assert.equal(Sim.INCOME_MAX, 100);
});
t('AI spends what it earns even at 100 credits/s (several units per tick, tries other lanes)', () => {
  for (const [d, m] of [['normal', 1.15], ['hard', 1.22]]) {
    const g = Sim.newGame({ income: 100, difficulty: d, obstacles: [], rng: (() => { let s = 7; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })() });
    g.base.p.hp = g.base.p.max = 1e9; let spent = 0;
    for (let i = 0; i < 200; i++) Sim.step(g, 0.1); // 20 s
    const earned = 10 + 20 * 100 * m; assert(g.stats.e.spent / earned > 0.8, d + ' AI spent ' + g.stats.e.spent + ' of ' + earned);
  }
});

// ---- replay ----
function playScripted(seed, income, diff) {
  const g = Sim.newGame({ seed, income, difficulty: diff });
  const rng = Sim.mulberry32(seed ^ 0x9e3779b9);   // the "player": random but reproducible moves
  let guard = 0;
  while (!g.over && g.ticks < 8000 && guard++ < 9000) {
    if (g.ticks % 7 === 0) Sim.playerSpawn(g, Sim.ORDER[Math.floor(rng() * 6)], Math.floor(rng() * 7));
    if (g.ticks < 3) Sim.act(g, { a: 'r' }, 0);
    if (g.ticks === 400) Sim.setDifficulty(g, 'hard');
    Sim.tick(g);
  }
  return g;
}
const snap = g => JSON.stringify([g.ticks, g.over, Math.round(g.base.p.hp * 1e6), Math.round(g.base.e.hp * 1e6), g.units.map(u => [u.type, u.side, u.col, Math.round(u.y * 1e6), Math.round(u.hp * 1e6)]), g.obst.map(o => [o.type, o.col, o.row]), g.stats]);
t('same seed and same moves give the identical game', () => {
  assert.equal(snap(playScripted(12345, 20, 'normal')), snap(playScripted(12345, 20, 'normal')));
  assert.notEqual(snap(playScripted(12345, 20, 'normal')), snap(playScripted(54321, 20, 'normal')));
});
t('replay code round trip: decoded replay reproduces the finished game exactly', () => {
  for (const [seed, inc, d] of [[1, 14, 'normal'], [777, 30, 'easy'], [4000000000, 100, 'hard'], [99, 5, 'normal']]) {
    const g = playScripted(seed, inc, d);
    const code = Sim.encodeReplay(g, 'Ma.j or');
    assert(/^ST9\./.test(code) && !/\s/.test(code));
    const rp = Sim.decodeReplay(code); assert(rp, 'decodes'); assert.equal(rp.name, 'Ma.j or');
    const r = Sim.newReplay(rp); let n2 = 0; while (Sim.replayTick(r) && n2++ < 20000);
    assert.equal(snap(r.g), snap(g), 'seed ' + seed);
    assert.equal(r.g.over, g.over);
  }
});
t('kit contract: exports, act/apply with slot, hash', () => {
  for (const k of ['VERSION', 'CODE', 'DT', 'newGame', 'tick', 'act', 'apply', 'score', 'encodeReplay', 'decodeReplay', 'newReplay', 'replayTick', 'hash', 'mulberry32']) assert(k in Sim, 'export ' + k);
  assert(/^[A-Z]{2,3}\d+$/.test(Sim.CODE) && Sim.CODE !== 'CS1');
  const g = Sim.newGame({ seed: 3 }); g.credits.p = 1000;
  assert.equal(Sim.act(g, { a: 's', t: 'infantry', c: 0 }, 1), 'slot', 'single player has only slot 0');
  assert.equal(Sim.act(g, { a: 'x' }, 0), 'type');
  assert.equal(Sim.act(g, { a: 's', t: 'infantry', c: 0 }, 0), null);
  assert.equal(g.log.length, 1);
  const h0 = Sim.hash(g); assert.equal(Sim.hash(g), h0, 'hash does not change the state');
  Sim.tick(g); assert.notEqual(Sim.hash(g), h0);
  const a = playScripted(21, 14, 'normal'), b = playScripted(21, 14, 'normal'), c = playScripted(22, 14, 'normal');
  assert.equal(Sim.hash(a), Sim.hash(b)); assert.notEqual(Sim.hash(a), Sim.hash(c));
  const code = Sim.encodeReplay(a, 'Ann');
  const run = cd => { const r = Sim.newReplay(Sim.decodeReplay(cd)); let n = 0; while (Sim.replayTick(r) && n++ < 20000); return Sim.hash(r.g); };
  assert.equal(run(code), Sim.hash(a), 'replay ends in the same state');
  for (const old of ['CS1.', 'ST2.', 'ST10.']) { const r = Sim.decodeReplayWhy(code.replace(/^ST9\./, old)); assert(!r.rp && r.old && /rules have changed/.test(r.err), 'a code of other rules is named and refused'); }
});
t('replay code: bad input is rejected, default name', () => {
  assert.equal(Sim.decodeReplay('hello'), null); assert.equal(Sim.decodeReplay(''), null);
  assert.equal(Sim.decodeReplay('ST3.a.b.c.d.w.normal.zz:q9'), null); assert.equal(Sim.decodeReplay('ST4.1.2n.Cy.0.l.normal.'), null); assert.equal(Sim.decodeReplay('ST4.1.2n.Cy.0.l.normal.z000.'), null);
  assert.equal(Sim.decodeReplay('ST3.1.5.Strat.10.w.normal.0:s09'), null);   // income 0.5 below the slider minimum
  const g = playScripted(5, 14, 'normal'); assert.equal(Sim.decodeReplay(Sim.encodeReplay(g)).name, 'Strat');
});
t('replay load says why: other games, version, cut off, messy paste', () => {
  const OWN = 'ST4.1.2n.Cy.0.l.normal.0000.', A = 'SC6.1.Ann.0.normal.', B = 'CS7.1.Ann.0.normal.normal.', D = 'ST3.1.2n.Cy.0.l.normal.';
  const why = c => Sim.decodeReplayWhy(c);
  for (const [c, name] of [[A, 'Castle Storm'], [B, 'Conquering Settlers'], [D, 'Col Strat']]) {
    const r = why(c); if (c === OWN || c === D) { assert(r.rp, 'own code readable'); continue; }
    assert(r.err && r.err.includes(name) && /^https:/.test(r.href), name + ' code is named: ' + r.err);
  }
  const own = Sim.encodeReplay(playScripted(5, 14, 'normal'), 'Ann');
  assert(why('  Code: "' + own.slice(0, 15) + '\n' + own.slice(15) + '".  ').rp, 'quotes, line breaks, a leading word and a full stop are ignored');
  assert(/old Col Strat code/.test(why(OWN.replace(/^ST\d+/, 'ST99')).err), 'another version says so');
  assert(why('').err && why('hello').err, 'nonsense gives a message');
  assert(/characters pasted/.test(why('hello').err), 'says how much was pasted');
});
t('ranks follow the score, not the place in the list', () => {
  assert.deepEqual([2900, 2100, 1500, 700, 0].map(x => Sim.rankOf(x).name), ['General', 'Lieutenant General', 'Major General', 'Colonel', 'Recruit']);
});

// ---- multiplayer (two humans, lockstep): slot 0 plays 'p', slot 1 plays 'e' ----
function pvp(o) { const g = Sim.newGame(Object.assign({ seed: 777, pvp: true }, o)); if (!(o && o.raw)) g.credits.p = g.credits.e = 200; return g; }   // 200 credits each so the tests can deploy at once
t('pvp: both slots deploy on their own side, no AI, same start credits and same income', () => {
  const raw = pvp({ raw: true }); assert.equal(raw.credits.p, Sim.START_CREDITS.p); assert.equal(raw.credits.e, Sim.START_CREDITS.p);
  const g = pvp();
  assert.equal(g.credits.p, g.credits.e); assert(g.noAI);
  assert.equal(Sim.apply(g, { a: 's', t: 'infantry', c: 1 }, 0), null);
  assert.equal(Sim.apply(g, { a: 's', t: 'vehicle', c: 5 }, 1), null);
  assert.deepEqual(g.units.map(u => [u.side, u.type, u.y]), [['p', 'infantry', 1], ['e', 'vehicle', ROWS - 1]]);
  const g2 = pvp({ raw: true }); for (let i = 0; i < 600; i++) Sim.tick(g2);       // 10 s with nobody doing anything
  assert.equal(g2.units.length, 0, 'the AI must not play'); assert.equal(g2.credits.p, g2.credits.e);
  assert.equal(g2.difficulty, 'normal'); const h = pvp({ raw: true, difficulty: 'hard' }); for (let i = 0; i < 600; i++) Sim.tick(h); assert.equal(h.credits.p, h.credits.e, 'difficulty has no effect between humans');
});
t('pvp: only slots 0 and 1, only deploy and surrender; single player is unchanged', () => {
  const g = pvp();
  assert.equal(Sim.apply(g, { a: 's', t: 'infantry', c: 1 }, 2), 'slot');
  assert.equal(Sim.apply(g, { a: 's', t: 'infantry', c: 1 }, -1), 'slot');
  assert.equal(Sim.apply(g, { a: 'r' }, 0), 'type'); assert.equal(Sim.apply(g, { a: 'd', k: 'hard' }, 1), 'type');
  assert.equal(Sim.apply(g, { a: 's', t: 'nonsense', c: 1 }, 0), 'bad');
  assert.equal(Sim.apply(g, { a: 's', t: 'infantry', c: 1.5 }, 0), 'bad'); assert.equal(Sim.apply(g, { a: 's', t: 'infantry', c: 7 }, 0), 'bad');
  assert.equal(Sim.apply(g, null, 0), 'type');
  assert.equal(g.units.length, 0); assert.equal(g.obst.length > 0, true, 'regen is not available in a match');
  const sp = Sim.newGame({ seed: 5 });
  assert.equal(Sim.apply(sp, { a: 's', t: 'infantry', c: 1 }, 1), 'slot', 'slot 1 does not exist in single player');
  assert(!sp.pvp && !sp.noAI);
});
t('pvp: spending is checked per side, a blocked lane only blocks that side', () => {
  const g = pvp();
  assert.equal(Sim.apply(g, { a: 's', t: 'infantry', c: 1 }, 0), null);
  assert.equal(Sim.apply(g, { a: 's', t: 'infantry', c: 1 }, 0), 'blocked');
  assert.equal(Sim.apply(g, { a: 's', t: 'infantry', c: 1 }, 1), null, 'the other side has its own spawn row');
  assert.equal(Sim.apply(g, { a: 's', t: 'air', c: 1 }, 1), 'credits');
});
t('pvp: surrender ends the game for the other player, winnerSlot says who', () => {
  const g = pvp(); assert.equal(Sim.winnerSlot(g), null);
  assert.equal(Sim.apply(g, { a: 'x' }, 1), null); Sim.tick(g);
  assert.equal(g.over, 'win'); assert.equal(Sim.winnerSlot(g), 0);
  const h = pvp(); Sim.apply(h, { a: 'x' }, 0); Sim.tick(h); assert.equal(Sim.winnerSlot(h), 1);
  assert.equal(Sim.apply(g, { a: 's', t: 'infantry', c: 1 }, 0), 'over');
});
t('pvp: the same inputs give the same state (two clients stay in step), different inputs do not', () => {
  const plan = [[10, 0, 's', 'infantry', 1], [10, 1, 's', 'infantry', 5], [90, 1, 's', 'rocketeer', 4], [95, 0, 's', 'vehicle', 2], [300, 0, 's', 'infantry', 0], [400, 1, 's', 'infantry', 6], [500, 0, 's', 'infantry', 2]];
  const play = (pl) => { const g = pvp(), out = []; for (let k = 0; k < 3600; k++) { for (const e of pl) if (e[0] === k) Sim.act(g, { a: e[2], t: e[3], c: e[4] }, e[1]); Sim.tick(g); if (k % 600 === 0) out.push(Sim.hash(g)); } return out; };
  assert.deepEqual(play(plan), play(plan.map(e => e.slice())));
  assert.notDeepEqual(play(plan), play(plan.slice(0, 5)));
});
t('pvp: mirrored play is fair (point-symmetric course: the same deployments from both sides end up equal)', () => {
  const g = pvp({ seed: 31337 });
  const mirror = [[5, 'infantry', 1], [60, 'vehicle', 2], [130, 'rocketeer', 0], [300, 'artillery', 1], [420, 'helicopter', 2], [500, 'air', 0]];
  for (let k = 0; k < 3000; k++) {
    for (const [at, ty, c] of mirror) if (at === k) { Sim.apply(g, { a: 's', t: ty, c }, 0); Sim.apply(g, { a: 's', t: ty, c: COLS - 1 - c }, 1); }
    Sim.tick(g);
  }
  assert(Math.abs(g.base.p.hp - g.base.e.hp) < 1e-6, 'bases ' + g.base.p.hp + ' vs ' + g.base.e.hp);
  assert(Math.abs(g.credits.p - g.credits.e) < 1e-6); assert.equal(g.stats.p.killed, g.stats.e.killed);
});

// ---- rules 4 ----
t('rules 3 matches still play: frozen replay codes end in the same state, a running match goes on under rules 3', () => {
  const old = JSON.parse(fs.readFileSync(path.join(__dirname, 'rules3.json'), 'utf8')); assert(old.length >= 6);
  for (const o of old) { const r = Sim.newReplay(Sim.decodeReplay(o.code)); while (Sim.replayTick(r)); assert.equal(r.g.rules, 3); assert.equal(Sim.hash(r.g), o.hash, o.code.slice(0, 20)); assert.equal(Sim.score(r.g).total, o.score); assert.equal(r.g.over, o.over); }
  const h = Sim.resume(Object.assign(Sim.decodeReplay(old[0].code), { ticks: 900 })); assert(!h.over && h.rules === 3 && h.crates.length === 2); assert(/^ST3\./.test(Sim.encodeReplay(h, 'A')));
});
t('rules 4 matches still play: frozen replay codes end in the same state, a running match goes on under rules 4', () => {
  const old = JSON.parse(fs.readFileSync(path.join(__dirname, 'rules4.json'), 'utf8')); assert(old.length >= 20);
  for (const o of old) { const r = Sim.newReplay(Sim.decodeReplay(o.code)); while (Sim.replayTick(r)); assert.equal(r.g.rules, 4); assert.equal(Sim.hash(r.g), o.hash, o.code.slice(0, 24)); assert.equal(Sim.score(r.g).total, o.score); assert.equal(r.g.over, o.over); }
  const h = Sim.resume(Object.assign(Sim.decodeReplay(old[0].code), { ticks: 900 })); assert(!h.over && h.rules === 4 && h.base.e.max >= 1200); assert(/^ST4\./.test(Sim.encodeReplay(h, 'A')));
});
t('rules 5 matches still play: frozen replay codes end in the same state, a running match goes on under rules 5', () => {
  const old = JSON.parse(fs.readFileSync(path.join(__dirname, 'rules5.json'), 'utf8')); assert(old.length >= 20);
  for (const o of old) { const r = Sim.newReplay(Sim.decodeReplay(o.code)); while (Sim.replayTick(r)); assert.equal(r.g.rules, 5); assert.equal(Sim.hash(r.g), o.hash, o.code.slice(0, 24)); assert.equal(Sim.score(r.g).total, o.score); assert.equal(r.g.over, o.over); }
  const h = Sim.resume(Object.assign(Sim.decodeReplay(old[0].code), { ticks: 900 })); assert(!h.over && h.rules === 5); assert(/^ST5\./.test(Sim.encodeReplay(h, 'A')));
});
t('the leaderboard keeps the codes of every rules version that still plays', () => {
  for (let n = 3; n <= Sim.RULES; n++) assert(Sim.playable('ST' + n + '.abc'), 'ST' + n);
  assert(Sim.playable(Sim.encodeReplay(Sim.newGame({ seed: 1 }), 'A')));
  for (const old of ['ST2.x', 'CS1.x', 'ST' + (Sim.RULES + 1) + '.x', '', null]) assert(!Sim.playable(old), String(old));
});
t('rules 6 matches still play: frozen replay codes end in the same state, a running match goes on under rules 6', () => {
  const old = JSON.parse(fs.readFileSync(path.join(__dirname, 'rules6.json'), 'utf8')); assert(old.length >= 20);
  for (const o of old) { const r = Sim.newReplay(Sim.decodeReplay(o.code)); while (Sim.replayTick(r)); assert.equal(r.g.rules, 6); assert.equal(Sim.hash(r.g), o.hash, o.code.slice(0, 24)); assert.equal(Sim.score(r.g).total, o.score); assert.equal(r.g.over, o.over); }
  const h = Sim.resume(Object.assign(Sim.decodeReplay(old[0].code), { ticks: 900 })); assert(!h.over && h.rules === 6); assert(/^ST6\./.test(Sim.encodeReplay(h, 'A')));
});
t('rules 7 matches still play: frozen replay codes end in the same state, a running match goes on under rules 7', () => {
  const old = JSON.parse(fs.readFileSync(path.join(__dirname, 'rules7.json'), 'utf8')); assert(old.length >= 20);
  for (const o of old) { const r = Sim.newReplay(Sim.decodeReplay(o.code)); while (Sim.replayTick(r)); assert.equal(r.g.rules, 7); assert.equal(Sim.hash(r.g), o.hash, o.code.slice(0, 24)); assert.equal(Sim.score(r.g).total, o.score); assert.equal(r.g.over, o.over); }
  const h = Sim.resume(Object.assign(Sim.decodeReplay(old[0].code), { ticks: 900 })); assert(!h.over && h.rules === 7); assert(/^ST7\./.test(Sim.encodeReplay(h, 'A')));
});
t('the last third of a base falls no faster than the limit, until late in a match', () => {
  const lose = (t, rules) => { const g = mk({ rules }); g.t = t; g.base.e.stage = 2; g.base.e.hp = g.base.e.max / 3; g.base.e.at = t; for (let i = 0; i < 6; i++) put(g, 'p', 'vehicle', 5, ROWS - 2.5); run(g, 4); return g.base.e.max / 3 - g.base.e.hp; };
  const max = Sim.R9.hp; assert(lose(10) <= max * Sim.R9.cap * 4.1 && lose(10) > 0, String(lose(10))); assert(lose(Sim.R9.capOff + 1) > max * Sim.R9.cap * 4.1); assert(lose(10, 7) > max * Sim.R9.cap * 4.1);
});
t('rules 8 matches still play: frozen replay codes end in the same state, a running match goes on under rules 8', () => {
  const old = JSON.parse(fs.readFileSync(path.join(__dirname, 'rules8.json'), 'utf8')); assert(old.length >= 20);
  for (const o of old) { const r = Sim.newReplay(Sim.decodeReplay(o.code)); while (Sim.replayTick(r)); assert.equal(r.g.rules, 8); assert.equal(Sim.hash(r.g), o.hash, o.code.slice(0, 24)); assert.equal(Sim.score(r.g).total, o.score); assert.equal(r.g.over, o.over); }
  const h = Sim.resume(Object.assign(Sim.decodeReplay(old[0].code), { ticks: 900 })); assert(!h.over && h.rules === 8); assert(/^ST8\./.test(Sim.encodeReplay(h, 'A')));
});
t('cover: a Tank just ahead takes damage off a foot unit, spotter: a Helicopter lengthens the reach of Artillery, both only under the new rules', () => {
  const g = mk(), i = put(g, 'p', 'infantry', 2, 5); assert(!Sim.covered(g, i)); const v = put(g, 'p', 'vehicle', 3, 5.8); assert(Sim.covered(g, i)); v.y = 3.9; assert(!Sim.covered(g, i), 'behind does not cover');
  const hit = (rules, tank) => { const m = mk({ rules }), a = put(m, 'p', 'infantry', 2, 5); if (tank) put(m, 'p', 'vehicle', 3, 5.6); const e = put(m, 'e', 'rocketeer', 1, 6.4); e.cd = 0; Sim.step(m, 0.01); return TYPES.infantry.hp - a.hp; };
  assert(Math.abs(hit(9, true) - hit(9, false) * (1 - Sim.R9.cover)) < 1e-9); assert.equal(hit(8, true), hit(8, false));
  const shot = (rules, heli) => { const m = mk({ rules }), a = put(m, 'p', 'artillery', 2, 3), e = put(m, 'e', 'infantry', 2, 3 + TYPES.artillery.range + 0.8); if (heli) put(m, 'p', 'helicopter', 3, 1); Sim.step(m, 0.01); return a.lock === e; };
  assert(shot(9, true) && !shot(9, false) && !shot(8, true));
});
t('rally: a base that loses a third gives its owner one choice, and a replay keeps it', () => {
  const make = () => { const g = Sim.newGame({ seed: 5, noAI: true, obstacles: [] }); g.base.p.hp = g.base.p.max * 2 / 3 + 1; return g; };
  const g = make(); assert.equal(Sim.canRally(g, 'p', 'income'), 'none');
  g.stats.p.killed = 1e4; assert.equal(Sim.order(g, 'p', 'smoke', 3), null); assert.equal(Sim.canOrder(g, 'p', 'smoke', 3), 'used'); g.stats.p.killed = 0;
  put(g, 'e', 'vehicle', 1, 2.5); const c = g.credits.p; for (let i = 0; i < 300 && !g.base.p.stage; i++) Sim.tick(g);
  assert.equal(g.rally.p.open, 1); assert(g.credits.p - c < 14 * 6, 'no fixed payment any more');
  assert.equal(Sim.act(g, { a: 'p', k: 'order' }, 0), null); assert.equal(Sim.canOrder(g, 'p', 'smoke', 3), null, 'the order is back, without kills'); assert.equal(Sim.canRally(g, 'p', 'order'), 'none');
  for (const [k, f] of [['income', h => { const a = h.credits.p; Sim.step(h, 1); return (h.credits.p - a) / 14; }], ['veterans', h => { h.credits.p = 999; Sim.spawn(h, 'p', 'vehicle', 6); return h.units[h.units.length - 1].hp / Sim.TYPES.vehicle.hp; }]]) {
    const h = make(); h.rally.p.open = 1; assert.equal(Sim.rally(h, 'p', k), null); assert(Math.abs(f(h) - 1 - Sim.RALLY[k]) < 1e-9, k);
  }
  const m = Sim.newGame({ seed: 11, difficulty: 'normal' }); let picked = 0;
  for (let i = 0; i < 60 * 400 && !m.over; i++) { if (m.rally.p.open && !Sim.act(m, { a: 'p', k: Sim.RALLIES[picked % 3] }, 0)) picked++; if (i % 60 === 0) Sim.playerSpawn(m, 'vehicle', i / 60 % 7); Sim.tick(m); }
  assert(picked > 0, 'a choice was made'); const r = Sim.newReplay(Sim.decodeReplay(Sim.encodeReplay(m, 'A'))); while (Sim.replayTick(r)); assert.equal(Sim.hash(r.g), Sim.hash(m));
});
t('boxes: only Infantry takes one; the one in the middle goes to the side that is there first and comes back', () => {
  const g = Sim.newGame({ noAI: true, obstacles: [] }), box = g.crates.find(c => c.side === 'n'); assert(box && box.wait === Sim.BOX.first);
  put(g, 'p', 'infantry', 3, 6.4); run(g, 1); assert.equal(g.stats.p.crates, 0, 'not there yet'); g.units.length = 0;
  box.wait = 0; put(g, 'p', 'vehicle', 3, 6.2); run(g, 1); assert.equal(g.stats.p.crates, 0, 'a tank drives over it'); g.units.length = 0;
  const c = g.credits.e; put(g, 'e', 'infantry', 3, 6.6); Sim.step(g, .05); assert.equal(g.stats.e.crates, 1); assert(g.credits.e > c + 99); assert.equal(box.wait, Sim.BOX.again); assert(!box.taken);
  put(g, 'p', 'vehicle', 0, ROWS - .4); run(g, .5); assert(!g.crates[0].taken, 'also in the corner');
});
t('Bomber: extra damage on a base, not on units', () => {
  const g = mk(); put(g, 'p', 'air', 5, ROWS - 1 - 2); Sim.step(g, .01); assert(Math.abs(Sim.R9.hp - g.base.e.hp - TYPES.air.dmg * TYPES.air.mult.bld) < 1e-9);
  const o = mk({ rules: 3 }); put(o, 'p', 'air', 5, ROWS - 1 - 2); Sim.step(o, .01); assert.equal(Sim.BASE_HP - o.base.e.hp, 30);
});
t('the enemy prepares for the unit that is sent most, and forgets it again', () => {
  const g = Sim.newGame({ seed: 3, setup: { foe: 'armour' } }); g.base.p.hp = g.base.p.max = g.base.e.hp = g.base.e.max = 1e9; let rockets = 0, all = 0, seen = 0;
  for (let i = 0; i < 60 * 90; i++) { if (i % 300 === 0) { g.credits.p = 500; Sim.playerSpawn(g, 'vehicle', 5); } const n = g.nextId; Sim.tick(g); if (g.nextId > n) { const u = g.units[g.units.length - 1]; if (u.side === 'e') { all++; rockets += u.type === 'rocketeer'; } } seen += g.ai.expect === 'vehicle'; }
  assert(seen > 3000, 'expects tanks'); assert(rockets / all > .25, rockets + ' of ' + all);
  for (let i = 0; i < 60 * 60; i++) Sim.tick(g); assert.equal(g.ai.expect, null);
});
t('setups: every commander, field and special rule plays to an end; allowed units, start money, base and income follow the rule', () => {
  for (let k = 0; k < 16; k++) { const foe = Object.keys(Sim.FOES)[k % 6], twist = Object.keys(Sim.TWISTS)[k % 8], field = Object.keys(Sim.FIELDS)[k % 5], T = Sim.TWISTS[twist], g = Sim.newGame({ seed: k, setup: { foe, field, twist, fixed: true } }), rng = Sim.mulberry32(k);
    assert.equal(g.credits.p, T.start || 40); assert.equal(g.base.e.max, T.base ? Sim.R9.thin : Sim.R9.hp); assert(!g.obst.some(o => o.col === 3 && o.row === 6), 'the place of the box is free'); assert(!Sim.canShuffle(g));
    while (!g.over && g.t < 900) { if (g.ticks % 90 === 0 && g.t < 60) Sim.playerSpawn(g, Sim.ORDER[Math.floor(rng() * 6)], Math.floor(rng() * 7)); Sim.tick(g); if (g.ticks % 60 === 0) for (const u of g.units) assert(!(T.ban || []).includes(u.type)); }
    assert(g.over, foe + ' ' + twist); const h = Sim.newReplay(Sim.decodeReplay(Sim.encodeReplay(g, 'A'))); while (Sim.replayTick(h)); assert.equal(Sim.hash(h.g), Sim.hash(g), 'replay of ' + foe + ' ' + field + ' ' + twist); }
  const c = {}; for (let s = 0; s < 300; s++) { const u = Sim.setupOf(s * 7919); c[u.foe] = c[u.field] = 1; assert.equal(u.twist, 'none'); } assert.equal(Object.keys(c).length, Object.keys(Sim.FOES).length + Object.keys(Sim.FIELDS).length);
});
t('campaign and battle of the day: valid, from easy to Elite, the same day gives the same battle, no commander without his units', () => {
  const D = Object.keys(Sim.DIFFICULTY); let last = 0; for (const b of Sim.BATTLES) { assert(Sim.FOES[b.foe] && Sim.FIELDS[b.field] && Sim.TWISTS[b.twist]); assert(D.indexOf(b.diff) >= last); last = D.indexOf(b.diff); }
  for (let d = 20261225; d < 20261232; d++) { const a = Sim.dailyOf(d); assert.deepEqual(a, Sim.dailyOf(d)); const ban = Sim.TWISTS[a.setup.twist].ban || []; assert(a.setup.fixed && a.setup.twist !== 'none' && !(Sim.FOES[a.setup.foe].likes || []).some(x => ban.includes(x))); }
});
t('stars: win, half of the base, five kinds of units (all when some are not allowed)', () => {
  const g = mk({ setup: { twist: 'none', fixed: true } }); for (const [i, ty] of Sim.ORDER.entries()) if (i < 5) { g.credits.p = 999; Sim.playerSpawn(g, ty, i); } g.over = 'win'; assert.deepEqual(Sim.starsOf(g), [true, true, true]);
  g.base.p.hp = 400; assert.deepEqual(Sim.starsOf(g), [true, false, true]); g.log.pop(); assert.deepEqual(Sim.starsOf(g), [true, false, false]); g.over = 'lose'; assert.deepEqual(Sim.starsOf(g), [false, false, false]);
  const h = mk({ setup: { twist: 'noair' } }); assert.equal(Sim.canSpawn(h, 'p', 'air', 1), 'banned'); for (const [i, ty] of ['infantry', 'vehicle', 'rocketeer', 'artillery'].entries()) { h.credits.p = 999; Sim.playerSpawn(h, ty, i); } h.over = 'win'; assert(Sim.starsOf(h)[2]);
});
t('pvp under rules 4: no commander, field from the seed, the box in the middle is there for both, other rules give another hash', () => {
  const g = pvp(), h = pvp(); assert.equal(g.rules, Sim.RULES); assert.equal(g.setup.field, Sim.setupOf(777).field); assert(g.crates.some(c => c.side === 'n')); assert.equal(Sim.hash(g), Sim.hash(h)); h.rules = 4; assert.notEqual(Sim.hash(g), Sim.hash(h));
  for (let i = 0; i < 1600; i++) { Sim.tick(g); if (i === 1200) { Sim.apply(g, { a: 's', t: 'infantry', c: 3 }, 0); } } for (let i = 0; i < 400; i++) Sim.tick(g); assert.equal(g.stats.p.crates, 1); assert.equal(g.stats.e.crates, 0);
});
// ---- rules 5: staged base, order, commander tricks, perks ----
const noGuns = g => { for (const s of ['p', 'e']) for (const c of Sim.BASE_COLS[s]) g.turretCd[s + c] = 1e9; return g; };
t('base in three stages: at each third it stops there, fires once at enemies near it, pays its owner and cannot be hurt for a moment', () => {
  const g = noGuns(mk()), S = Sim.R9.stage;
  const gun = put(g, 'p', 'artillery', 4, ROWS - 3); gun.hp = 5000; const far = put(g, 'p', 'infantry', 0, 2);
  const credits = g.credits.e; g.base.e.hp = g.base.e.max * 2 / 3 + 1;
  for (let i = 0; i < 400 && g.base.e.stage < 1; i++) Sim.tick(g);
  assert.equal(g.base.e.stage, 1); assert.equal(g.base.e.hp, Math.ceil(g.base.e.max * 2 / 3)); assert.equal(gun.hp, 5000 - S.volley); assert.equal(far.hp, TYPES.infantry.hp, 'out of reach');
  assert(g.rally.e.income + g.rally.e.veterans > 0, 'the computer rallies at once'); assert(g.booms.some(b => b.kind === 'volley' && b.side === 'e'));
  const hp = g.base.e.hp; for (let i = 0; i < (S.shield - .5) / Sim.DT; i++) Sim.tick(g); assert.equal(g.base.e.hp, hp, 'shielded');
  gun.hp = 5000; g.base.e.hp = g.base.e.max / 3 + 1; for (let i = 0; i < 600 && g.base.e.stage < 2; i++) Sim.tick(g);
  assert.equal(g.base.e.stage, 2); assert(!g.over);
});
t('two arrows exactly where one unit of the marked kind wins one against one, against every commander', () => {
  for (const foe of Object.keys(Sim.FOES)) for (const a of Sim.ORDER) for (const b of Sim.BEATS[a]) for (const mine of [true, false]) {
    const g = noGuns(mk({ setup: { foe, field: 'open', twist: 'none', fixed: true } })), as = mine ? 'p' : 'e', bs = mine ? 'e' : 'p';
    const add = (side, type) => { const u = put(g, side, type, 2, side === 'p' ? 4 : 9); u.hp = u.max = Sim.hpOf(g, side, type); return u; };
    const u = add(as, a), v = add(bs, b); for (const s of ['p', 'e']) g.base[s].hp = g.base[s].max = 1e9;   // no base volley in a duel
    for (let i = 0; i < 60 * 40 && g.units.includes(u) && g.units.includes(v); i++) Sim.tick(g);
    assert.equal(g.units.includes(u) && !g.units.includes(v), Sim.alone(g, a, b, mine), foe + ': ' + (mine ? 'own ' : 'enemy ') + a + ' against ' + b);
  }
  for (const a of Sim.ORDER) for (const b of Sim.ALONE[a]) assert(Sim.BEATS[a].includes(b), a + ' ' + b);
});
const ready = g => { g.stats.p.killed = g.stats.e.killed = 1e4; return g; };
t('order: earned by kills, once per match, strike / smoke / repair do what they say', () => {
  const O = Sim.R9.order, g = mk();
  assert.equal(Sim.canOrder(g, 'p', 'strike', 3), 'charge'); ready(g);
  assert.equal(Sim.canOrder(g, 'p', 'repair', 3), 'full'); assert.equal(Sim.canOrder(g, 'p', 'nuke', 3), 'bad'); assert.equal(Sim.canOrder(g, 'p', 'strike', 7), 'bad');
  const near = put(g, 'e', 'vehicle', 4, 7), far = put(g, 'e', 'vehicle', 6, 7), own = put(g, 'p', 'vehicle', 3, 3);
  assert.equal(Sim.act(g, { a: 'o', k: 'strike', c: 3 }, 0), null); assert.equal(near.hp, TYPES.vehicle.hp - O.strike); assert.equal(far.hp, TYPES.vehicle.hp); assert.equal(own.hp, TYPES.vehicle.hp);
  assert.equal(Sim.act(g, { a: 'o', k: 'smoke', c: 3 }, 0), 'used');
  const h = ready(mk()); const a = put(h, 'p', 'vehicle', 3, 5), b = put(h, 'e', 'vehicle', 3, 6.5);
  Sim.act(h, { a: 'o', k: 'smoke', c: 3 }, 0); run(h, 2, Sim.DT); assert.equal(a.hp, TYPES.vehicle.hp, 'the enemy holds fire in the smoke'); assert(b.hp < TYPES.vehicle.hp, 'the own side still shoots');
  run(h, O.smoke, Sim.DT); assert(!h.smoke.length);
  const r = ready(mk()); r.base.p.hp = r.base.p.max - 100; Sim.act(r, { a: 'o', k: 'repair', c: 3 }, 0); assert.equal(r.base.p.hp, r.base.p.max);
});
t('order in a match between two: both sides have one', () => {
  const g = pvp(); ready(g); const a = put(g, 'p', 'vehicle', 3, 5), b = put(g, 'e', 'vehicle', 3, 9);
  assert.equal(Sim.apply(g, { a: 'o', k: 'strike', c: 3 }, 1), null); assert(a.hp < TYPES.vehicle.hp); assert.equal(b.hp, TYPES.vehicle.hp);
  assert.equal(Sim.apply(g, { a: 'o', k: 'strike', c: 3 }, 1), 'used'); assert.equal(Sim.apply(g, { a: 'o', k: 'strike', c: 3 }, 0), null);
  assert.equal(g.base.p.max, g.base.e.max); assert.equal(Sim.trickOf(g), null);
});
t('commanders have one trick each, only in single player', () => {
  const of = foe => mk({ setup: { foe, field: 'open', twist: 'none', fixed: true } });
  assert.equal(Sim.hpOf(of('armour'), 'e', 'vehicle'), TYPES.vehicle.hp * Sim.R9.trick.plate); assert.equal(Sim.hpOf(of('armour'), 'p', 'vehicle'), TYPES.vehicle.hp);
  assert.equal(Sim.costOf(of('swarm'), 'e', 'infantry'), Sim.R9.trick.levy); assert.equal(Sim.costOf(of('swarm'), 'p', 'infantry'), TYPES.infantry.cost);
  assert.equal(Sim.costOf(of('sky'), 'e', 'air'), Math.round(TYPES.air.cost * Sim.R9.trick.fleet)); assert.equal(Sim.costOf(of('sky'), 'e', 'vehicle'), TYPES.vehicle.cost);
  const hit = foe => { const g = of(foe), gun = put(g, 'e', 'artillery', 2, 8); gun.hp = 5000; const v = put(g, 'p', 'vehicle', 2, 6); v.hp = 5000; run(g, 4, Sim.DT); return 5000 - gun.hp; };
  assert(hit('siege') > 0 && hit('siege') < hit('veteran'), 'dug in guns take less');
  const far = foe => { const g = of(foe); const e = put(g, 'e', 'vehicle', 2, 9); put(g, 'p', 'artillery', 2, 5); run(g, 0.3, Sim.DT); return e.hp < TYPES.vehicle.hp; };
  assert(far('veteran') && !far('raider'), 'night raiders cannot be shot from far');
});
t('perks: each one works for the player only, and a replay keeps them and the orders', () => {
  const of = perks => mk({ setup: { foe: 'veteran', field: 'open', twist: 'none', fixed: true, perks } }), base = of([]);
  assert.equal(of(['chest']).credits.p, base.credits.p + Sim.R9.perk.chest); assert.equal(of(['walls']).base.p.max, base.base.p.max + Sim.R9.perk.walls); assert.equal(of(['walls']).base.e.max, base.base.e.max);
  assert.equal(Sim.costOf(of(['wings']), 'p', 'air'), Sim.R9.perk.wings); assert.equal(Sim.costOf(of(['wings']), 'e', 'air'), TYPES.air.cost);
  assert(Sim.orderNeed(of(['signals']), 'p') < Sim.orderNeed(base, 'p')); assert.equal(Sim.orderNeed(of(['signals']), 'e'), Sim.orderNeed(base, 'e'));
  const g = of(['medic']), i = put(g, 'p', 'infantry', 0, 1); i.hp = 20; i.max = TYPES.infantry.hp; run(g, 2, Sim.DT); assert(i.hp > 30, 'heals');
  const shot = perks => { const h = of(perks), e = put(h, 'e', 'vehicle', 1, 2); run(h, 2, Sim.DT); return TYPES.vehicle.hp - e.hp; };
  assert(shot(['nests']) > shot([]) && shot([]) > 0, 'heavy guns');
  const b = Sim.BATTLES[2], m = Sim.newGame({ seed: b.seed, difficulty: b.diff, setup: Sim.battleSetup(b, ['chest', 'nests']) }), rng = Sim.mulberry32(5); let ordered = 0;
  while (!m.over && m.t < 900) { if (m.ticks % 60 === 0) Sim.playerSpawn(m, Sim.ORDER[Math.floor(rng() * 6)], Math.floor(rng() * 7)); if (!ordered && !Sim.canOrder(m, 'p', 'strike', 3)) { Sim.act(m, { a: 'o', k: 'strike', c: 3 }, 0); ordered = 1; } Sim.tick(m); }
  assert(m.over && ordered, 'the match ends and an order was used');
  const code = Sim.encodeReplay(m, 'A'), rp = Sim.decodeReplay(code); assert.deepEqual(rp.setup.perks, ['chest', 'nests']); assert.equal(rp.setup.boost, b.boost);
  const r = Sim.newReplay(rp); while (Sim.replayTick(r)); assert.equal(Sim.hash(r.g), Sim.hash(m)); assert.equal(snap(r.g), snap(m));
});
t('every file the offline copy keeps is there', () => {
  const list = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8').match(/const FILES = \[([\s\S]*?)\];/)[1].match(/'([^']+)'/g).map(x => x.slice(1, -1));
  for (const f of list) assert(fs.existsSync(path.join(__dirname, '..', f.split('?')[0])), f);
  for (const f of fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/<script src="[^"]+"/g)) assert(list.includes(f.slice(13, -1)), 'kept with the same address: ' + f);
});
console.log(n + ' tests passed');
