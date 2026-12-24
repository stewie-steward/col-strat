/* Sounds of Col Strat as data for audio.js (format at the top of that file). FUTURE also serves Sprites and Retro, MEDIEVAL replaces the shots and the end of a match. */
window.SOUNDS = (function () {
  const n = (f, to, t, v, type, d, q) => ({ w: 'noise', f, to, t, v, type, d, q }), o = (w, f, to, t, v, d) => ({ w, f, to, t, v, d });
  const list = {
    place: [o('sine', 190, 70, .16, .34), n(900, 200, .1, .16), o('triangle', 520, 780, .09, .07, .05)],
    deny: { layers: [o('square', 180, 150, .07, .05), o('square', 150, 120, .09, .05, .09)], gap: .15 },
    pick: { layers: [o('triangle', 700, 820, .04, .16)], prio: 0 },
    // shots: quiet, they come all the time
    turret: { layers: [n(5200, 1800, .04, .15, 'bandpass')], prio: 0, gap: .12 },
    infantry: { layers: [o('square', 1500, 420, .07, .11), n(4800, 1500, .05, .15, 'bandpass')], prio: 0, gap: .1 },
    helicopter: { layers: [o('square', 1150, 600, .05, .09), n(3200, 1400, .05, .15, 'bandpass')], prio: 0, gap: .1 },
    vehicle: { layers: [o('sawtooth', 700, 120, .13, .18), n(1500, 300, .12, .36)], gap: .1 },
    rocketeer: { layers: [n(700, 3400, .28, .36, 'bandpass'), o('sawtooth', 160, 90, .2, .12)], gap: .12 },
    artillery: { layers: [o('sine', 120, 42, .28, .34), n(1100, 120, .24, .16), o('sawtooth', 1800, 200, .12, .03)], gap: .14 },
    air: { layers: [o('sine', 260, 60, .24, .22), n(1800, 200, .22, .14), o('triangle', 900, 180, .2, .05)], gap: .12 },
    fall: { layers: [n(900, 180, .16, .28), o('triangle', 300, 110, .16, .14)], gap: .1 },
    boom: { layers: [o('sine', 95, 34, .42, .4), n(1500, 90, .45, .24)], gap: .12 },
    hurt: { layers: [o('sine', 78, 40, .3, .42), n(500, 120, .2, .16)], gap: .45, prio: 2 },                                    // the own base is hit
    strike: { layers: [n(1400, 250, .16, .24), o('triangle', 210, 90, .14, .24)], gap: .45 },                                    // the enemy base is hit
    alarm: { layers: [o('triangle', 660, 640, .14, .16), o('triangle', 495, 480, .2, .16, .17)], gap: 5, prio: 2 },               // own base below a quarter
    coin: { layers: [o('triangle', 1180, 0, .07, .08), o('triangle', 1570, 0, .12, .07, .06)], gap: .12 },
    box: { layers: [o('triangle', 784, 0, .1, .12), o('triangle', 988, 0, .1, .12, .08), o('triangle', 1319, 0, .24, .12, .16)], prio: 2 },
    over: { layers: [o('sawtooth', 196, 0, .3, .07), o('sawtooth', 294, 0, .45, .07, .22)], prio: 2 },                           // hits on bases count more from now on
    win: { layers: [o('triangle', 392, 0, .3, .2), o('triangle', 523, 0, .3, .2, .14), o('triangle', 659, 0, .3, .2, .28), o('triangle', 784, 0, .7, .22, .42), o('sine', 98, 40, .5, .3)], prio: 2 },
    lose: { layers: [o('triangle', 294, 0, .35, .2), o('triangle', 262, 0, .35, .2, .22), o('triangle', 196, 0, .8, .22, .44), n(700, 60, .9, .22), o('sine', 80, 30, .8, .35)], prio: 2 },
  };
  Object.assign(list, {
    m_turret: { layers: [n(1600, 3800, .07, .15, 'bandpass')], prio: 0, gap: .14 },
    m_infantry: { layers: [n(3600, 500, .1, .21), o('sine', 170, 70, .08, .19)], prio: 0, gap: .1 },
    m_helicopter: { layers: [n(1400, 4200, .1, .24, 'bandpass'), o('triangle', 340, 250, .06, .15)], prio: 0, gap: .1 },
    m_vehicle: { layers: [n(3000, 380, .13, .24), o('sine', 150, 60, .1, .26)], gap: .1 },
    m_rocketeer: { layers: [n(900, 3000, .26, .36, 'bandpass'), n(500, 200, .12, .36)], gap: .12 },
    m_artillery: { layers: [o('sine', 95, 34, .4, .42), n(1300, 90, .38, .22)], gap: .14 },
    m_air: { layers: [n(700, 260, .16, .1, 'bandpass'), o('sine', 110, 40, .3, .2, .06), n(1300, 120, .26, .16, 'lowpass', .06)], gap: .12 },
    m_over: { layers: [0, .22, .4].map(d => o('sine', 92, 44, .4, .26, d)).concat([0, .22, .4].map(d => n(1000, 200, .07, .16, 'lowpass', d))), prio: 2 },
    m_win: { layers: [0, .2, .34].map(d => o('sine', 96, 46, .45, .24, d)).concat([[587, .5], [784, .66], [880, .82], [1175, .98]].map(([f, d]) => o('triangle', f, 0, .5, .16, d))), prio: 2 },
    m_lose: { layers: [0, .5, 1].map(d => o('sine', 74, 38, .6, .24, d)).concat([[294, 0], [262, .5], [220, 1]].map(([f, d]) => o('triangle', f, f * .97, .6, .13, d))), prio: 2 },
  });
  return list;
})();
