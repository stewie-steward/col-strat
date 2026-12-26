// Col Strat: game simulation (no DOM, runs in browser and in node for balance tests)
(function (root) {
  const VERSION = 'rules 3', CODE = 'ST3';   // replay codes start with CODE; codes of older rules (ST2, CS1) are named as old and do not play
  const COLS = 7, ROWS = 13, BASE_H = 1;
  const BASE_COLS = { p: [0, 1, 2], e: [4, 5, 6] }; // player bottom-left, enemy top-right, lane 3 (middle) has no base so the bases do not overlap
  const BASE_HP = 2000, INCOME = 14;       // credits per second, the same for both sides (the UI slider changes g.income)
  const START_CREDITS = { p: 40, e: 10 };                     // the player starts with a small head start
  const BOUNTY = 0.25;      // a unit that falls in the half of the other side pays that side this share of its price (defending pays)
  const OVERTIME = 120;     // after 2 minutes every hit on a base counts double, after 4 minutes three times, ... so a match comes to an end
  const REACH = 1;          // units and turrets also hit targets in neighbouring columns
  const CRATE_BONUS = 100;  // credits for the first own unit that reaches the crate
  // base machine-gun nests: one per base column, half of infantry damage each. Range 2.5 so they engage every direct-fire unit
  // (tank 2.0, bomber 2.2 ...) before it parks to shoot the base; artillery (3.5) deliberately outranges them.
  // A nest hits its own lane; the nest next to the middle lane (no base) also covers that lane (diagonal, distance in tiles).
  const TURRET = { dmg: 5, rate: 1.0, range: 2.5, mult: { foot: 1, tracked: 1, air: 0.6, bld: 1 } };
  // difficulty = AI income relative to the player's (same pace slider for both)
  const DIFFICULTY = { easy: 0.7, normal: 1, hard: 1.3 };
  // how the computer plays: guard = share of its purchases that go to the lane of the most dangerous attacker, counter = weight of the matching counter unit
  const AI = { easy: { guard: 0.35, counter: 0.5 }, normal: { guard: 0.5, counter: 1 }, hard: { guard: 0.65, counter: 1.5 } };
  // factor on the final score; the easiest setting used in a match counts
  const DIFF_SCORE = { easy: 0.8, normal: 1, hard: 1.25 };
  const INCOME_MIN = 5, INCOME_MAX = 100;
  // Obstacles: puddle slows ground units, wire hurts foot units, dragon teeth hurt tracked units (vehicle, artillery).
  const OBST = { puddle: { slow: 0.5 }, wire: { dps: 15 }, teeth: { dps: 20 } };
  // cls: foot | tracked | air. dmg per shot, rate = seconds between shots, range/speed in tiles.
  // reach = sideways lanes it can hit (default REACH = 1, artillery 2). minRange = cannot hit anything closer than this many tiles (artillery). mult = damage multiplier against a target class (bld = base); 0 = cannot hit it.
  const TYPES = {
    infantry:   { name: 'Infantry',   cls: 'foot',    cost: 45,  hp: 80,  dmg: 10, rate: 1.0, range: 1.5, speed: 0.7,  mult: { foot: 1,   tracked: 1,   air: 0.6, bld: 1 } },
    vehicle:    { name: 'Tank',       cls: 'tracked', cost: 120, hp: 200, dmg: 16, rate: 1.0, range: 2.0, speed: 1.0,  mult: { foot: 1,   tracked: 1,   air: 0.6, bld: 1 } },
    air:        { name: 'Bomber',     cls: 'air',     cost: 350, hp: 220, dmg: 30, rate: 1.0, range: 2.2, speed: 1.5,  mult: { foot: 1,   tracked: 1,   air: 1,   bld: 1 } },
    rocketeer:  { name: 'Rocketeer',  cls: 'foot',    cost: 90,  hp: 70,  dmg: 19, rate: 1.5, range: 2.0, speed: 0.65, mult: { foot: 0.6, tracked: 3, air: 3.5, bld: 1 } },
    artillery:  { name: 'Artillery',  cls: 'tracked', cost: 130, hp: 60,  dmg: 44, rate: 2.0, range: 3.5, minRange: 1.5, reach: 2, speed: 0.6,  mult: { foot: 0.8, tracked: 1.7, air: 0,   bld: 1 } },
    helicopter: { name: 'Helicopter', cls: 'air',     cost: 130, hp: 110, dmg: 7,  rate: 0.5, range: 1.8, speed: 1.2,  mult: { foot: 1.5, tracked: 0.7, air: 0.8, bld: 0.8 } },
  };
  // first row of the buttons = basic units, second row = specialists (same column = same movement class)
  const ORDER = ['infantry', 'vehicle', 'helicopter', 'rocketeer', 'artillery', 'air'];
  // Visual projectile per unit type (the hit itself is instant, the bullets only travel for show).
  // n bullets per shot, gap = seconds between them, speed in tiles/s, r = bullet radius in tiles (small / medium / big).
  const VIS = {
    infantry:   { n: 3, gap: 0.04, speed: 16, r: 0.04, team: true }, // n = one bullet per man of the team (visual only)
    vehicle:    { n: 2, gap: 0,    speed: 14, r: 0.07, barrels: true }, // n = one shell per barrel (visual only, damage unchanged)
    air:        { n: 1, gap: 0,    speed: 20, r: 0.15 },
    rocketeer:  { n: 1, gap: 0,    speed: 11, r: 0.085, rocket: true },
    artillery:  { n: 1, gap: 0,    speed: 7,  r: 0.16, arc: true },
    helicopter: { n: 3, gap: 0.05, speed: 18, r: 0.04 },
    turret:     { n: 1, gap: 0,    speed: 18, r: 0.03, tracer: true },
  };
  // Math.hypot is not bit-exact across JS engines; replays must be, so use sqrt (exactly rounded) instead
  function hyp(a, b) { return Math.sqrt(a * a + b * b); }
  // seeded RNG (mulberry32): the whole game (obstacles, AI) is a function of the seed, the fixed tick DT and the player's moves
  function mulberry32(a) { const f = function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.state = () => a; return f; }
  const DT = 1 / 60;   // fixed simulation step (seconds), one tick per frame at 60 Hz so bullets animate smoothly; the UI runs whole ticks so replays are exact

  function shotFx(type, side, col, col1, y0, y1, air, turret) {
    const V = VIS[turret ? 'turret' : type], dist = hyp(col1 - col, y1 - y0);
    return { kind: 'shot', type: turret ? 'turret' : type, col, col1, y0, y1, side, air, turret: !!turret, age: 0, life: (V.n - 1) * V.gap + dist / V.speed + 0.12 };
  }

  function genObstacles(rng, startId) {
    // point-symmetric (rotated 180 degrees) so both sides face the same course
    const list = [], used = new Set();
    let id = startId || 1, pairs = 5 + Math.floor(rng() * 3), teethPairs = 0;
    for (let tries = 0; tries < 80 && pairs > 0; tries++) {
      const c = Math.floor(rng() * COLS), r = 3 + Math.floor(rng() * (ROWS - 6));
      const mc = COLS - 1 - c, mr = ROWS - 1 - r;
      if (used.has(c + ',' + r) || used.has(mc + ',' + mr)) continue;
      let type = rng() < 0.4 ? 'puddle' : rng() < 0.5 ? 'wire' : 'teeth';
      if (type === 'teeth' && teethPairs >= 2) type = 'wire';
      if (type === 'teeth') teethPairs++;
      const spots = (c === mc && r === mr) ? [[c, r]] : [[c, r], [mc, mr]];
      for (const [cc, rr] of spots) {
        used.add(cc + ',' + rr);
        const hp = Infinity;
        list.push({ obst: true, id: id++, type, col: cc, row: rr, hp, max: hp });
      }
      pairs--;
    }
    return list;
  }

  function newGame(opts) {
    opts = opts || {};
    const seed = opts.seed !== undefined ? (opts.seed >>> 0) : (Math.floor(Math.random() * 4294967296) >>> 0);
    const rng = opts.rng || mulberry32(seed);
    const g = {
      seed, ticks: 0, log: [], t: 0, over: null, nextId: 1, units: [], fx: [], pops: [],
      credits: { p: START_CREDITS.p, e: opts.pvp ? START_CREDITS.p : START_CREDITS.e },   // two humans start with the same credits
      base: { p: { hp: BASE_HP, max: BASE_HP }, e: { hp: BASE_HP, max: BASE_HP } },
      ai: { timer: 2, want: null },
      turretCd: {}, turretLock: {},
      income: opts.income || INCOME,   // credits/s for both sides; can be changed during the game
      startDiff: DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal',
      difficulty: DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal',   // AI income = income * DIFFICULTY[difficulty]
      lowDiff: DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal',      // easiest difficulty used so far (score)
      aiIncome: opts.aiIncome || 0,    // optional absolute AI income (tests); 0 = income * difficulty
      incomeAcc: 0,                    // integral of income over time, for pace-independent scoring
      stats: { p: { spent: 0, killed: 0, lost: 0, crates: 0, fought: 0, bounty: 0 }, e: { spent: 0, killed: 0, lost: 0, crates: 0, fought: 0, bounty: 0 } },
      pvp: !!opts.pvp,                 // two human players (multiplayer): slot 0 = 'p', slot 1 = 'e', no AI, the same income for both
      noAI: !!opts.noAI || !!opts.pvp,
      rng,
      obst: [],
      // crate at the end of the outer lane that has no enemy base (player: top-left, enemy: bottom-right)
      crates: opts.crates === false ? [] : [
        { side: 'p', col: 0, y: ROWS - 0.5, taken: false },
        { side: 'e', col: COLS - 1, y: 0.5, taken: false },
      ],
    };
    g.obst = opts.obstacles ? opts.obstacles : genObstacles(rng, 1);
    return g;
  }

  // roll a new random course: only before the first own purchase
  const canShuffle = g => !g.over && !g.pvp && g.stats.p.spent === 0;
  function regenObstacles(g) {
    if (!canShuffle(g)) return 'late';
    g.log.push([g.ticks, 'r']);
    for (const o of g.obst) o.dead = true;
    g.obst = genObstacles(g.rng, 1000 + Math.floor(g.t * 10));
    return null;
  }

  // lanes a base nest covers: its own, plus an adjacent lane that has no base of its own (the middle lane)
  function turretLanes(side, c) {
    const l = [c];
    for (const n of [c - 1, c + 1]) if (n >= 0 && n < COLS && !BASE_COLS.p.includes(n) && !BASE_COLS.e.includes(n)) l.push(n);
    return l;
  }
  function dirOf(side) { return side === 'p' ? 1 : -1; }
  function baseEdge(side) { return side === 'p' ? BASE_H : ROWS - BASE_H; }
  function clsOf(o) { return TYPES[o.type].cls; }
  // artillery cannot hit anything closer than its minimum range (distance in tiles, lanes included)
  function tooClose(T, dc, dy) { return !!T.minRange && hyp(dc, dy) < T.minRange; }

  function canSpawn(g, side, type, col) {
    if (g.over) return 'over';
    const T = TYPES[type];
    if (!T || !Number.isInteger(col) || col < 0 || col >= COLS) return 'bad';
    if (g.credits[side] < T.cost) return 'credits';
    const y = side === 'p' ? BASE_H : ROWS - BASE_H;
    for (const u of g.units) {
      if (u.side === side && u.col === col && (TYPES[u.type].cls === 'air') === (T.cls === 'air') && Math.abs(u.y - y) < 0.6) return 'blocked';
    }
    return null;
  }

  function spawn(g, side, type, col) {
    const err = canSpawn(g, side, type, col);
    if (err) return err;
    const T = TYPES[type];
    g.credits[side] -= T.cost;
    g.stats[side].spent += T.cost;
    g.units.push({ id: g.nextId++, side, type, col, y: side === 'p' ? BASE_H : ROWS - BASE_H, hp: T.hp, cd: 0.3, lock: null });
    return null;
  }

  // Is the locked target still a legal target (alive, ahead, in range, in reach)?
  function stillValid(u, T, o, dir) {
    if (o.hp <= 0 || o.dead || o.side === u.side || Math.abs(o.col - u.col) > (T.reach || REACH)) return false;
    if (!(T.mult[clsOf(o)] > 0) || tooClose(T, o.col - u.col, o.y - u.y)) return false;
    const d = (o.y - u.y) * dir;
    return d > -0.2 && d <= T.range;
  }

  function nearestUnit(g, u, T, dir) {
    let tgt = null, best = Infinity;
    for (const o of g.units) {
      if (o.side === u.side || Math.abs(o.col - u.col) > (T.reach || REACH) || !(T.mult[TYPES[o.type].cls] > 0)) continue;
      const d = (o.y - u.y) * dir;
      if (d > -0.2 && d <= T.range && d < best && !tooClose(T, o.col - u.col, o.y - u.y)) { best = d; tgt = o; }
    }
    return tgt;
  }

  const baseMult = g => 1 + Math.floor(g.t / OVERTIME);
  function step(g, dt) {
    if (g.over) return;
    g.t += dt;
    g.credits.p += g.income * dt;
    g.credits.e += (g.pvp ? g.income : (g.aiIncome || g.income * DIFFICULTY[g.difficulty])) * dt;
    g.incomeAcc += g.income * dt;
    if (!g.noAI) aiStep(g, dt);

    const dmgIn = new Map();
    const baseDmg = { p: 0, e: 0 };
    const moves = [];
    for (const u of g.units) {
      const T = TYPES[u.type], dir = dirOf(u.side), foe = u.side === 'p' ? 'e' : 'p';
      u.cd -= dt;
      // terrain under the unit
      // (wire and teeth only hurt a unit that is actually moving through them: standing still to shoot or queueing costs nothing)
      let speed = T.speed, terrainDps = 0;
      for (const o of g.obst) {
        if (o.col !== u.col || u.y < o.row || u.y >= o.row + 1) continue;
        if (o.type === 'puddle' && T.cls !== 'air') speed *= OBST.puddle.slow;
        else if (o.type === 'wire' && T.cls === 'foot') terrainDps += OBST.wire.dps;
        else if (o.type === 'teeth' && T.cls === 'tracked') terrainDps += OBST.teeth.dps;
      }
      // target: keep the locked one until it dies (or leaves range), then take the closest
      let tgt = (u.lock && !u.lock.obst && stillValid(u, T, u.lock, dir)) ? u.lock : null;
      if (!tgt) tgt = nearestUnit(g, u, T, dir);
      u.lock = tgt;
      // base only when no unit or obstacle is in range; shot goes to the nearest base column in reach
      let baseCol = -1;
      if (!tgt && T.mult.bld > 0) {
        let bd = Infinity;
        for (const c of BASE_COLS[foe]) { const dc = Math.abs(c - u.col); if (dc <= (T.reach || REACH) && dc < bd) { bd = dc; baseCol = c; } }
        if (baseCol >= 0 && ((baseEdge(foe) - u.y) * dir > T.range || tooClose(T, baseCol - u.col, baseEdge(foe) - u.y))) baseCol = -1;
      }
      if (tgt || baseCol >= 0) {
        if (u.cd <= 0) {
          u.cd = T.rate;
          if (tgt) {
            dmgIn.set(tgt, (dmgIn.get(tgt) || 0) + T.dmg * T.mult[clsOf(tgt)]); tgt.fought = true;   // hit by a unit, not only by a nest or wire
            g.fx.push(shotFx(u.type, u.side, u.col, tgt.col, u.y, tgt.y, T.cls === 'air'));
          } else {
            baseDmg[foe] += T.dmg * T.mult.bld * baseMult(g);
            g.fx.push(shotFx(u.type, u.side, u.col, baseCol, u.y, baseEdge(foe), T.cls === 'air'));
          }
        }
      } else {
        let blocked = false;
        for (const o of g.units) {
          if (o === u || o.side !== u.side || o.col !== u.col || (TYPES[o.type].cls === 'air') !== (T.cls === 'air')) continue;
          const d = (o.y - u.y) * dir;
          if ((d > 0 && d < 0.55) || (d === 0 && o.id < u.id)) { blocked = true; break; }
        }
        // artillery with an enemy inside its minimum range holds position (helpless) instead of driving through it
        if (!blocked && T.minRange) {
          for (const o of g.units) {
            if (o.side === u.side || Math.abs(o.col - u.col) > (T.reach || REACH) || !(T.mult[TYPES[o.type].cls] > 0)) continue;
            const d = (o.y - u.y) * dir;
            if (d > -0.2 && d <= T.range && tooClose(T, o.col - u.col, o.y - u.y)) { blocked = true; break; }
          }
        }
        if (!blocked) {
          moves.push([u, dir * speed * dt]);
          if (terrainDps) dmgIn.set(u, (dmgIn.get(u) || 0) + terrainDps * dt);
        }
      }
    }
    for (const [u, dy] of moves) u.y += dy;
    // crates: the first unit of the owning side that reaches the end of the lane takes it
    for (const c of g.crates) {
      if (c.taken) continue;
      for (const u of g.units) {
        if (u.side === c.side && u.col === c.col && (u.y - c.y) * dirOf(u.side) >= 0) {
          c.taken = true; g.credits[c.side] += CRATE_BONUS; g.stats[c.side].crates++;
          g.pops.push({ col: c.col, y: c.y, text: '+' + CRATE_BONUS, side: c.side, age: 0 });
          break;
        }
      }
    }
    // base machine-gun nests
    for (const side of ['p', 'e']) {
      const dir = dirOf(side);
      for (const c of BASE_COLS[side]) {
        const key = side + c;
        g.turretCd[key] = (g.turretCd[key] || 0) - dt;
        if (g.turretCd[key] > 0) continue;
        const ty = baseEdge(side);
        const cover = turretLanes(side, c);
        const inRange = o => cover.includes(o.col) && (o.y - ty) * dir > -0.2 && hyp(o.col - c, o.y - ty) <= TURRET.range;
        let tgt = g.turretLock[key];
        if (!(tgt && tgt.hp > 0 && g.units.includes(tgt) && inRange(tgt))) {
          tgt = null; let best = Infinity;
          for (const o of g.units) {
            if (o.side === side || !inRange(o)) continue;
            const d = hyp(o.col - c, o.y - ty);
            if (d < best) { best = d; tgt = o; }
          }
        }
        g.turretLock[key] = tgt;
        if (!tgt) { g.turretCd[key] = 0; continue; }
        g.turretCd[key] = TURRET.rate;
        dmgIn.set(tgt, (dmgIn.get(tgt) || 0) + TURRET.dmg * TURRET.mult[TYPES[tgt.type].cls]);
        g.fx.push(shotFx(null, side, c, tgt.col, ty, tgt.y, false, true));
      }
    }
    for (const [o, d] of dmgIn) o.hp -= d;
    for (const u of g.units) if (u.hp <= 0) {
      const foe = u.side === 'p' ? 'e' : 'p', cost = TYPES[u.type].cost;
      g.stats[u.side].lost += cost; g.stats[foe].killed += cost; if (u.fought) g.stats[foe].fought += cost;
      if (foe === 'p' ? u.y < ROWS / 2 : u.y > ROWS / 2) {
        const pay = Math.round(cost * BOUNTY);
        g.credits[foe] += pay; g.stats[foe].bounty += pay; g.pops.push({ col: u.col, y: u.y, text: '+' + pay, side: foe, age: 0, small: true });
      }
    }
    g.units = g.units.filter(u => u.hp > 0 && u.y > -0.5 && u.y < ROWS + 0.5);
    g.obst = g.obst.filter(o => o.hp > 0);
    for (const s of ['p', 'e']) g.base[s].hp = Math.max(0, g.base[s].hp - baseDmg[s]);
    for (const f of g.fx) f.age += dt;
    g.fx = g.fx.filter(f => f.age < f.life);
    for (const p of g.pops) p.age += dt;
    g.pops = g.pops.filter(p => p.age < 1.2);
    if (g.base.e.hp <= 0) g.over = 'win';
    else if (g.base.p.hp <= 0) g.over = 'lose';
  }

  // Score of a finished (or running) game from the player's point of view. Higher = better.
  // outcome 1000 for a win; base damage up to 400; effectiveness up to 400 (value of destroyed enemy units vs own losses);
  // effectiveness counts only enemies that were hit by own units, not those the nests shot alone; the sum is multiplied by the difficulty factor.
  // win only: speed up to 600 (time in "reference pace" seconds, so the income slider does not change it) and thrift up to 600 (fewer credits spent).
  const SCORE = { win: 1000, base: 400, eff: 400, speed: 600, speedSpan: 400, thrift: 600, thriftSpan: 4400 };
  function score(g) {
    const st = g.stats.p, win = g.over === 'win', clamp = x => Math.max(0, Math.min(1, x));
    const refTime = g.incomeAcc / INCOME;
    const parts = {
      outcome: win ? SCORE.win : 0,
      base: Math.round(SCORE.base * (1 - g.base.e.hp / g.base.e.max)),
      eff: Math.round(SCORE.eff * (st.fought > 0 ? st.fought / (st.fought + st.lost) : 0)),
      speed: win ? Math.round(SCORE.speed * clamp(1 - refTime / SCORE.speedSpan)) : 0,
      thrift: win ? Math.round(SCORE.thrift * clamp(1 - st.spent / SCORE.thriftSpan)) : 0,
    };
    parts.factor = DIFF_SCORE[g.lowDiff];
    parts.total = Math.round((parts.outcome + parts.base + parts.eff + parts.speed + parts.thrift) * parts.factor);
    parts.refTime = refTime;
    return parts;
  }

  // Simple opponent: picks a unit type (with a bias towards counters of what the player has fielded),
  // waits until it can afford it, then drops it where it attacks the player base or meets an advancing unit.
  // Now and then it sends a cheap infantry down the far lane to grab its crate.
  function aiStep(g, dt) {
    const ai = g.ai;
    ai.timer -= dt;
    if (ai.timer > 0) return;
    ai.timer = 0.25;
    // spend everything it can afford this tick (at high income one unit per tick would leave credits unused)
    for (let n = 0; n < 12; n++) {
      if (!ai.want) ai.want = aiPick(g);
      if (g.credits.e < TYPES[ai.want].cost) return;
      let col;
      const crate = g.crates.find(c => c.side === 'e' && !c.taken);
      const threats = g.units.filter(u => u.side === 'p' && u.y > ROWS / 2);
      if (crate && ai.want === 'infantry' && g.rng() < 0.08 && !g.units.some(u => u.side === 'e' && u.col === crate.col)) {
        col = crate.col;
      } else if (threats.length && g.rng() < AI[g.difficulty].guard) {
        col = threats.reduce((a, b) => (b.y > a.y ? b : a)).col;
      } else {
        col = BASE_COLS.p[Math.floor(g.rng() * BASE_COLS.p.length)];
      }
      let err = spawn(g, 'e', ai.want, col);
      // lane busy: try the other lanes that lead to the player base before giving up this tick
      if (err === 'blocked') for (const c of BASE_COLS.p) { if (c !== col && (err = spawn(g, 'e', ai.want, c)) !== 'blocked') break; }
      if (err) return;
      ai.want = null;
    }
  }

  // who beats whom at equal cost (shown to the player on the unit cards); the computer buys by the same table
  const BEATS = { infantry: ['rocketeer'], vehicle: ['infantry', 'helicopter'], helicopter: ['infantry', 'artillery'], rocketeer: ['vehicle', 'helicopter', 'air'], artillery: ['vehicle', 'rocketeer'], air: ['infantry', 'helicopter', 'artillery'] };
  // unit -> the units that beat it, with the weight for the computer
  const COUNTERS = {
    infantry: [['helicopter', 6], ['vehicle', 4]], vehicle: [['rocketeer', 10], ['artillery', 6]], helicopter: [['rocketeer', 14], ['vehicle', 4]],
    rocketeer: [['infantry', 6], ['artillery', 4]], artillery: [['helicopter', 14], ['air', 6]], air: [['rocketeer', 18]],
  };
  function aiPick(g) {
    const w = { infantry: 30, vehicle: 20, air: 12, rocketeer: 12, artillery: 10, helicopter: 12 }, k0 = AI[g.difficulty].counter;
    // every own unit on the field makes its counters more likely, the best counter most
    for (const u of g.units) if (u.side === 'p') for (const [t, v] of COUNTERS[u.type]) w[t] += v * k0;
    let sum = 0; for (const k in w) sum += w[k];
    let r = g.rng() * sum;
    for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return 'infantry';
  }

  // ---- player actions (recorded for the replay) ----
  function tick(g) { step(g, DT); g.ticks++; }
  // action: { a:'s', t:type, c:col } deploy | { a:'d', k:difficulty } | { a:'r' } new obstacles (before the first purchase). slot = player slot, single player has only 0.
  // apply changes the state (replays use it); act is the only way a player acts: apply + record for the replay
  function apply(g, a, slot) {
    if (g.pvp) {                                  // multiplayer: slot 0 plays 'p', slot 1 plays 'e'; deploy or surrender, nothing else
      if (slot !== 0 && slot !== 1) return 'slot';
      const side = slot === 0 ? 'p' : 'e';
      switch (a && a.a) {
        case 's': return spawn(g, side, a.t, a.c);
        case 'x': g.base[side].hp = 0; return null;  // surrender
      }
      return 'type';
    }
    if (slot) return 'slot';
    switch (a && a.a) {
      case 's': return spawn(g, 'p', a.t, a.c);
      case 'd': if (!DIFFICULTY[a.k]) return 'bad'; g.difficulty = a.k; if (DIFFICULTY[a.k] < DIFFICULTY[g.lowDiff]) g.lowDiff = a.k; return null;
      case 'r': return regenObstacles(g);       // logs itself
    }
    return 'type';
  }
  function act(g, a, slot) {
    if (g.pvp) { const err = apply(g, a, slot); if (!err) g.log.push([g.ticks, a.a, slot, a.t, a.c]); return err; }   // a multiplayer match has no replay code (yet)
    if (a && a.a === 'd' && g.difficulty === a.k) return null;
    const err = apply(g, a, slot);
    if (err) return err;
    if (a.a === 's') g.log.push([g.ticks, 's', ORDER.indexOf(a.t), a.c]);
    else if (a.a === 'd') { g.incomeChanged = true; g.log.push([g.ticks, 'd', Object.keys(DIFFICULTY).indexOf(a.k)]); }
    return null;
  }
  function playerSpawn(g, type, col) { return act(g, { a: 's', t: type, c: col }, 0); }
  function setDifficulty(g, k) { act(g, { a: 'd', k }, 0); }
  // multiplayer result: slot of the winner (0 = 'p' = left/bottom start, 1 = 'e'), null while running
  function winnerSlot(g) { return g.over === 'win' ? 0 : g.over === 'lose' ? 1 : null; }
  // order-sensitive fingerprint of everything that affects the future (SPEC S6), for determinism tests and multiplayer desync checks
  function hash(g) {
    let h = 0; const add = v => { h = (Math.imul(h, 31) + Math.round(v * 1000)) | 0; };
    add(g.ticks); add(g.nextId); add(g.income); add(g.incomeAcc);
    for (const s of ['p', 'e']) { add(g.credits[s]); add(g.base[s].hp); const st = g.stats[s]; add(st.spent); add(st.killed); add(st.lost); add(st.crates); add(st.fought); }
    const diffs = Object.keys(DIFFICULTY), rnd = g.rng.state ? g.rng.state() : 0;
    add(diffs.indexOf(g.lowDiff)); add(diffs.indexOf(g.difficulty)); add(rnd >>> 16); add(rnd & 0xffff);
    add(g.stats.p.bounty); add(g.stats.e.bounty);
    add(g.ai.timer); add(ORDER.indexOf(g.ai.want));
    for (const u of g.units) { add(u.id); add(u.side === 'p' ? 1 : 2); add(ORDER.indexOf(u.type)); add(u.col); add(u.y); add(u.hp); add(u.cd); add(u.lock ? u.lock.id : 0); add(u.fought ? 1 : 0); }
    for (const s of ['p', 'e']) for (const c of BASE_COLS[s]) { const t = g.turretLock[s + c]; add(g.turretCd[s + c] || 0); add(t ? t.id : 0); }
    for (const c of g.crates) add(c.taken ? 1 : 0);
    for (const o of g.obst) if (!o.dead) { add(o.col * 31 + o.row); add(Object.keys(OBST).indexOf(o.type)); }
    return h;
  }

  // ---- replay code: ST3.<seed>.<income*10>.<name>.<end tick>.<w|l>.<moves> ----
  // moves are "<tick base36>:<s|r|d><arg>" joined by "," (s = deploy, arg = type index + lane, r = new obstacles, d = difficulty)
  function encodeReplay(g, name) {
    const mv = g.log.map(e => e[0].toString(36) + ':' + (e[1] === 's' ? 's' + e[2] + e[3] : e[1] === 'r' ? 'r' : 'd' + e[2])).join(',');
    const cleanName = encodeURIComponent(String(name || 'Strat').slice(0, 12)).replace(/\./g, '%2E');
    return [CODE, g.seed.toString(36), Math.round(g.income * 10).toString(36), cleanName, g.ticks.toString(36), g.over === 'win' ? 'w' : 'l', g.startDiff || g.difficulty, mv].join('.');
  }
  // ---- shared by the three games (the same text sits in each sim.js): clean up pasted replay text and recognise the code of another game ----
  const GAME_ID = 'strat', SITE = 'https://stewie-steward.github.io/', OTHERS = { settlers: ['Conquering Settlers', 'conquering-settlers/'], storm: ['Castle Storm', 'castle-storm/'], strat: ['Col Strat', 'col-strat/'] };
  // spaces, line breaks, quotes, back ticks and zero-width characters (from a chat, a mail or an issue) are dropped; so are a leading word ("Code: ...") and a trailing full stop or bracket
  function cleanReplayText(code) {
    let txt = String(code == null ? '' : code).replace(/[\s"'`\u200b-\u200d\ufeff\u2018\u2019\u201c\u201d]/g, '');
    const at = txt.search(/(CS|SC|ST)\d+\./); if (at > 0) txt = txt.slice(at);
    return txt.replace(/[,;:)\]]+$/, '');
  }
  // which game wrote this code? Settlers: CSn + 6 more parts, the 6th is the map size. Col Strat: CS1 + 7 parts, the 6th is w or l. Castle Storm: SCn + 5 parts.
  function gameOfCode(p) {
    if (/^SC\d+$/.test(p[0])) return 'storm';
    if (/^ST\d+$/.test(p[0])) return 'strat';
    if (/^CS\d+$/.test(p[0])) { if (p[5] === 'w' || p[5] === 'l') return 'strat'; if (/^(small|normal|large)$/.test(p[5])) return 'settlers'; }
    return null;
  }
  // an error with a link when the code belongs to another game, else null
  function foreignCode(p) {
    const w = gameOfCode(p); if (!w || w === GAME_ID) return null;
    const o = OTHERS[w]; return { err: 'This is a ' + o[0] + ' replay code (' + p[0] + '), not a code of this game. It only plays in ' + o[0] + '.', href: SITE + o[1], hrefText: 'Open ' + o[0] };
  }
  // decodeReplayWhy(code) -> { rp } or { err, href?, hrefText? }; decodeReplay(code) -> rp or null
  function decodeReplayWhy(code) {
    const txt = cleanReplayText(code);
    if (!txt) return { err: 'Paste a replay code first.' };
    const p = txt.split('.'); if (p.length === 9 && p[8] === '') p.pop();          // a full stop after the code
    const fr = foreignCode(p); if (fr) return fr;
    if (/^(CS1|ST\d+)$/.test(p[0]) && p[0] !== CODE) return { err: 'This is an old Col Strat code (' + p[0] + '). The rules have changed since then, so it can no longer be played. New codes start with ' + CODE + '.', old: true };
    if (p[0] !== CODE) return { err: 'This does not look like a replay code (it starts with ' + CODE + '., ' + txt.length + ' characters pasted, it begins "' + txt.slice(0, 12) + '").' };
    if (p.length !== 8) return { err: 'The code is incomplete or has a stray dot: it has ' + p.length + ' parts, it needs 8 (' + CODE + '.seed.income.name.end.result.difficulty.moves), ' + txt.length + ' characters pasted. Copy it again with the Copy code button.' };
    const seed = parseInt(p[1], 36), income = parseInt(p[2], 36) / 10, ticks = parseInt(p[4], 36);
    if (!isFinite(seed) || !isFinite(ticks)) return { err: 'The seed or the end time in the code is not readable.' };
    if (!isFinite(income) || income < INCOME_MIN || income > INCOME_MAX) return { err: 'The income in the code (' + p[2] + ') is outside what this game allows.' };
    if (p[5] !== 'w' && p[5] !== 'l') return { err: 'The result part of the code ("' + p[5].slice(0, 8) + '") should be w or l.' };
    if (!DIFFICULTY[p[6]]) return { err: 'Unknown difficulty "' + p[6] + '" in the code.' };
    const ev = [], toks = p[7] ? p[7].split(',') : [];
    for (let i = 0; i < toks.length; i++) {
      const tok = toks[i], m = /^([0-9a-z]+):([srd])(\d*)$/.exec(tok), cut = (i === toks.length - 1 ? ' - the code may have been cut off at the end, copy it again.' : '.');
      if (!m) return { err: 'Move ' + (i + 1) + ' of ' + toks.length + ' ("' + tok.slice(0, 24) + '") is not readable' + cut };
      const t = parseInt(m[1], 36), kind = m[2];
      if (kind === 's') { const ty = +m[3][0], col = +m[3][1]; if (!ORDER[ty] || !(col >= 0 && col < COLS)) return { err: 'Move ' + (i + 1) + ' of ' + toks.length + ' ("' + tok.slice(0, 24) + '") names a unit or lane that does not exist' + cut }; ev.push([t, 's', ORDER[ty], col]); }
      else if (kind === 'd') { const k = Object.keys(DIFFICULTY)[+m[3]]; if (!k) return { err: 'Move ' + (i + 1) + ' of ' + toks.length + ' ("' + tok.slice(0, 24) + '") names a difficulty that does not exist' + cut }; ev.push([t, 'd', k]); }
      else ev.push([t, 'r']);
    }
    let name = 'Strat'; try { name = decodeURIComponent(p[3]); } catch (e) {}
    return { rp: { seed, income, ticks, win: p[5] === 'w', difficulty: p[6], name, events: ev, next: 0 } };
  }
  function decodeReplay(code) { const r = decodeReplayWhy(code); return r.rp || null; }
  // a replay in progress: a fresh game plus the move list; call replayTick until it returns false
  function newReplay(rp) {
    const g = newGame({ seed: rp.seed, income: rp.income, difficulty: rp.difficulty });
    return { rp, g, next: 0 };
  }
  // a move of the decoded list as an action
  const actionOf = e => (e[1] === 's' ? { a: 's', t: e[2], c: e[3] } : e[1] === 'r' ? { a: 'r' } : { a: 'd', k: e[2] });
  function replayTick(r) {
    const g = r.g, ev = r.rp.events;
    if (g.over || g.ticks >= r.rp.ticks) return false;
    while (r.next < ev.length && ev[r.next][0] <= g.ticks) apply(g, actionOf(ev[r.next++]), 0);
    tick(g);
    return !g.over && g.ticks < r.rp.ticks;
  }
  // a running match rebuilt from its replay code (seed + moves): the same state with its move log, ready to be played on
  function resume(rp) {
    const g = newGame({ seed: rp.seed, income: rp.income, difficulty: rp.difficulty }), ev = rp.events;
    let i = 0;
    const moves = () => { while (i < ev.length && ev[i][0] <= g.ticks) act(g, actionOf(ev[i++]), 0); };
    while (g.ticks < rp.ticks && !g.over) { moves(); tick(g); }
    moves();
    return g;
  }

  // rank by score, best first
  const RANKS = [{ min: 2400, name: 'General', stars: 4 }, { min: 2000, name: 'Lieutenant General', stars: 3 }, { min: 1400, name: 'Major General', stars: 2 }, { min: 500, name: 'Colonel', stars: 1 }, { min: 0, name: 'Recruit', stars: 0 }];
  const rankOf = score => RANKS.find(r => score >= r.min) || RANKS[RANKS.length - 1];

  const api = { VERSION, CODE, DT, act, apply, hash, winnerSlot, mulberry32, tick, playerSpawn, setDifficulty, encodeReplay, decodeReplay, decodeReplayWhy, newReplay, replayTick, resume, canShuffle, rankOf, RANKS, DIFFICULTY, INCOME_MIN, INCOME_MAX, COLS, ROWS, BASE_H, BASE_COLS, BASE_HP, INCOME, SCORE, score, START_CREDITS, BOUNTY, OVERTIME, baseMult, DIFF_SCORE, AI, BEATS, COUNTERS, REACH, TURRET, CRATE_BONUS, OBST, TYPES, ORDER, VIS,
    newGame, canSpawn, spawn, step, baseEdge, regenObstacles, genObstacles };
  if (typeof module !== 'undefined') module.exports = api; else root.Sim = api;
})(this);
