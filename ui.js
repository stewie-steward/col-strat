/* ui.js v8 - shared game shell: main menu, settings (5 tabs), leaderboard screen and list, end screen, dialogs, FPS counter,
   battery saver, copy to clipboard, saving a running game. The same file is used by every game; a game only passes a config object to GameUI.init().
   Behind a play hub that has accounts (cfg.online), /account.v1.js of the server adds sign-in, the shared leaderboard and
   savegames that follow the player; without such a server nothing of it shows.
   No dependencies, no build step. Does not touch the game rules (sim.js), only the screen around them. */
(function (root) {
  'use strict';
  const GU = {};
  // what the server sent for this device is written before the game reads its storage (this script comes first)
  try {
    const p = JSON.parse(sessionStorage.getItem('play.pending') || 'null'); sessionStorage.removeItem('play.pending');
    for (const a of p || []) {
      if (a.data === null) localStorage.removeItem(a.key); else localStorage.setItem(a.key, a.data);
      const s = JSON.parse(localStorage.getItem(a.state) || 'null') || { account: a.account, slots: {}, sent: {} };
      if (s.account === a.account) { s.slots[a.key] = { rev: a.rev, hash: a.hash }; localStorage.setItem(a.state, JSON.stringify(s)); }
    }
  } catch (e) {}
  let online = null, used = false;      // used: something has been played on this page, it must not be reloaded under the player
  let C = null, host = null, screens = {}, cur = null, prev = 'main';
  let draft = {}, tab = 'game', replayState = { code: '', label: '', err: '', href: '', hrefText: '', open: false };
  let videoQ = 'auto', hubOk = false, fpsOn = false, battery = false, frames = 0, fpsT = 0, fpsEl = null, lastFrame = 0;

  // ---------- small helpers ----------
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  // shared settings (SPEC section 7): one set for every game on this origin. play.video = {fps, battery, quality}, play.audio = {master, music, sfx, mute}
  const VIDEO_DEF = { fps: false, battery: false, quality: 'auto', calm: false }, AUDIO_DEF = { master: 0.8, music: 0.6, sfx: 0.8, mute: false };
  function readJSON(k, def) { let o = {}; try { o = JSON.parse(store(k) || '{}') || {}; } catch (e) {} const r = {}; for (const f in def) r[f] = typeof o[f] === typeof def[f] ? o[f] : def[f]; return r; }
  function loadVideo() {
    const v = readJSON('play.video', VIDEO_DEF);
    if (store('play.video') === null) {   // first run of the shared setting: adopt this game's old per-game keys (fps / battery), once
      v.fps = store(C.keyPrefix + 'fps') === '1'; v.battery = store(C.keyPrefix + 'battery') === '1';
      store('play.video', JSON.stringify(v));
    }
    fpsOn = v.fps; battery = v.battery; videoQ = v.quality;
  }
  function saveVideo() { const v = readJSON('play.video', VIDEO_DEF); v.fps = fpsOn; v.battery = battery; store('play.video', JSON.stringify(v)); }
  function h(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  const IC = {
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>',
    ff: '<svg viewBox="0 0 24 24"><path d="M3 5v14l9-7zM12 5v14l9-7z" fill="currentColor"/></svg>',
    people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><circle cx="17.5" cy="9" r="2.4"/><path d="M17 14.2c2.5.2 4.5 2.2 4.5 5.3"/></svg>',
    crown: '<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill="currentColor"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 20h8"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
    power: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 3v9"/><path d="M6.3 6.8a8 8 0 1 0 11.4 0"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    pad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12a3 3 0 0 1 3 3v3a3 3 0 0 1-5.2 2L14.5 14h-5L8.200 16A3 3 0 0 1 3 14v-3a3 3 0 0 1 3-3z"/><path d="M8 11v2M7 12h2M16 11.500h.01M18 12.500h.01"/></svg>',
    replay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.500-5.800"/><path d="M4 4v4.500h4.500"/><path d="M10.500 9v6l4.500-3z" fill="currentColor"/></svg>',
    wrench: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.500 6.500a4 4 0 0 0 4.800 5l-1.800-1.800 1-3 -2.200-.4a4 4 0 0 0-1.800.2z"/><path d="M15 11.500L5 20a1.500 1.500 0 0 1-2-2l8.500-10"/></svg>',
    audio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.500 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>'
  };
  const TABS = [['game', 'Game', IC.pad], ['replay', 'Replay', IC.replay], ['general', 'General', IC.wrench], ['audio', 'Audio', IC.audio], ['video', 'Video', IC.video]];

  // ---------- theme: "Plasma Katana" (FS-04) ----------
  // 12 colour tokens become CSS custom properties on :root (--gu-<token> and --gu-<token>-rgb for alpha use); everything below
  // reads them, nothing else in this file hard-codes a colour. Shape = chamfered corners (top-left and bottom-right cut),
  // buttons = glass (role-coloured ring over a translucent white gradient), effect = grid, font = monospace.
  const THEME_DEF = { bg0: '#0c3a44', bg1: '#06222a', bg2: '#020c10', text: '#e6fffd', muted: '#7fb8bd', accent: '#5ff3ff', panel: '#0d3c47', line: '#2fd0e0', play: '#5ff3ff', info: '#5ff3ff', danger: '#ff6a6a', ok: '#7dffcf' };
  let theme = Object.assign({}, THEME_DEF), themeEl = null;
  function rgbOf(hx) { hx = hx.replace('#', ''); return [0, 2, 4].map(i => parseInt(hx.substr(i, 2), 16)); }
  function lumOf(hx) { return rgbOf(hx).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0); }
  function mixHex(a, b, t) { const A = rgbOf(a), B = rgbOf(b); return '#' + A.map((v, i) => ('0' + Math.round(v * (1 - t) + B[i] * t).toString(16)).slice(-2)).join(''); }
  function themeVars() {
    let s = ':root{';
    for (const k in THEME_DEF) { s += '--gu-' + k + ':' + theme[k] + ';--gu-' + k + '-rgb:' + rgbOf(theme[k]).join(',') + ';'; }
    s += '--gu-ink:' + (lumOf(theme.accent) > .32 ? '#14110d' : '#ffffff') + ';--gu-accent-dk:' + mixHex(theme.accent, '#000000', .55) + ';--gu-mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;}';
    return s;
  }
  // Rarely needed: GameUI.setTheme({accent:'#ff0'}) overrides single tokens at runtime (preview, experiments). Games do not call it.
  GU.setTheme = function (o) { theme = Object.assign({}, THEME_DEF, o || {}); if (themeEl) themeEl.textContent = themeVars(); };
  GU.theme = () => Object.assign({}, theme);
  // chamfer: cut top-left and bottom-right corner by k px
  const CH = k => 'polygon(' + k + 'px 0,100% 0,100% calc(100% - ' + k + 'px),calc(100% - ' + k + 'px) 100%,0 100%,0 ' + k + 'px)';
  // thin diagonal line along the two cut corners of a translucent element (clip-path would hide its border there)
  const DIAG = (k, a) => 'linear-gradient(135deg,transparent calc(50% - 1px),rgba(var(--gu-line-rgb),' + a + ') calc(50% - 1px),rgba(var(--gu-line-rgb),' + a + ') calc(50% + 1px),transparent calc(50% + 1px)) top left/' + k + 'px ' + k + 'px no-repeat,' +
    'linear-gradient(135deg,transparent calc(50% - 1px),rgba(var(--gu-line-rgb),' + a + ') calc(50% - 1px),rgba(var(--gu-line-rgb),' + a + ') calc(50% + 1px),transparent calc(50% + 1px)) bottom right/' + k + 'px ' + k + 'px no-repeat';
  // glass button = element is the role-coloured ring, ::before is the glass face (inset ring width), inset glow inside the face
  const GLASS = (sel, k, ring) => sel + '{position:relative;isolation:isolate;border:0;background:var(--r,var(--gu-line));clip-path:' + CH(k) + '}' +
    sel.split(',').map(s => s + '::before').join(',') + '{content:"";position:absolute;inset:' + ring + 'px;z-index:-1;clip-path:' + CH(k - 2) + ';background:linear-gradient(180deg,rgba(255,255,255,.17),rgba(255,255,255,.04)),var(--gu-bg1);box-shadow:inset 0 0 16px rgba(var(--rr,var(--gu-line-rgb)),.32)}';

  const CSS = `
  .gu{position:fixed;inset:0;z-index:30;display:none;color:var(--gu-text);font:700 15px/1.3 var(--gu-mono);background:repeating-linear-gradient(0deg,rgba(var(--gu-line-rgb),.16) 0 1px,transparent 1px 26px),repeating-linear-gradient(90deg,rgba(var(--gu-line-rgb),.16) 0 1px,transparent 1px 26px),radial-gradient(120% 70% at 50% 0%,var(--gu-bg0) 0%,var(--gu-bg1) 45%,var(--gu-bg2) 100%);overflow:hidden;-webkit-user-select:none;user-select:none;touch-action:manipulation}
  .gu *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  .gu.on{display:block}
  .gu-scr{position:absolute;inset:0;display:none;flex-direction:column;max-width:520px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 14px) 16px calc(env(safe-area-inset-bottom) + 14px)}
  .gu-scr.on{display:flex}
  :where(.gu) button{font:inherit;color:inherit;cursor:pointer}
  .gu button:disabled{cursor:default}
  .gu-head .gu-act{display:block;margin-left:auto;margin-right:auto}
  .gu-title{margin:0;text-align:center;font-size:40px;line-height:1.05;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--gu-accent);text-shadow:0 0 18px rgba(var(--gu-accent-rgb),.5),0 3px 0 var(--gu-accent-dk);overflow-wrap:anywhere}
  .gu-sub{margin:10px 0 0;text-align:center;font-size:11px;letter-spacing:.38em;text-transform:uppercase;color:var(--gu-muted)}
  .gu-main{flex:1;display:flex;flex-direction:column;justify-content:center;gap:12px;min-height:0;overflow-y:auto;padding:8px 0}
  .gu-head{margin-bottom:34px}
  .gu-grid{display:grid;grid-template-columns:2fr 1fr;gap:10px}
  ${GLASS('.gu-b,.gu-back,.gu-ft button,.gu-act,.gu-dlg .btns button,.gu-end .go', 10, 1.5)}
  .gu-b{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:10px 8px;text-transform:uppercase;font-weight:800;letter-spacing:.06em;transition:transform .06s}
  .gu-b:active:not(:disabled),.gu-ft button:active,.gu-back:active,.gu-act:active:not(:disabled){transform:scale(.97)}
  .gu-b svg{width:22px;height:22px;flex:none}
  .gu-b small{font-size:11px;font-weight:700;letter-spacing:.1em;color:var(--gu-muted)}
  .gu-b.big{min-height:98px;font-size:22px}
  .gu-b.big svg{width:28px;height:28px}
  .gu-b.play{--r:var(--gu-play);--rr:var(--gu-play-rgb)}
  .gu-b.cont{--r:var(--gu-info);--rr:var(--gu-info-rgb);font-size:12px}
  .gu-b.mp{min-height:70px;font-size:19px}
  .gu-b.mp.host{font-size:12px}
  .gu-row2{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px}
  .gu-row2 .gu-b{flex-direction:row;gap:8px;min-height:62px;font-size:14px}
  .gu-b.lb{--r:var(--gu-ok);--rr:var(--gu-ok-rgb)}
  .gu-b.st{--r:var(--gu-line);--rr:var(--gu-line-rgb)}
  .gu-b.quit{--r:var(--gu-danger);--rr:var(--gu-danger-rgb);flex-direction:row;gap:10px;min-height:54px;font-size:16px;margin-top:10px}
  .gu-b:disabled{filter:grayscale(1) brightness(.7);opacity:.85}
  .gu-b:disabled::after{content:"soon";position:absolute;top:4px;right:10px;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--gu-muted)}
  .gu-b.cont:disabled::after,.gu-b.nosoon:disabled::after{content:none}
  .gu-ver{text-align:center;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--gu-muted);padding-top:8px}
  .gu-hd{display:flex;align-items:center;gap:12px;margin-bottom:12px}
  .gu-hd h2{margin:0;font-size:26px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--gu-accent);text-shadow:0 0 14px rgba(var(--gu-accent-rgb),.45),0 2px 0 var(--gu-accent-dk)}
  .gu-back{width:44px;height:44px;display:flex;align-items:center;justify-content:center;padding:0;flex:none;clip-path:${CH(8)}}
  .gu-back::before{clip-path:${CH(6)}}
  .gu-back svg{width:20px;height:20px}
  .gu-tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:10px}
  .gu-tab{position:relative;isolation:isolate;display:flex;flex-direction:column;align-items:center;gap:2px;padding:9px 2px 7px;border:0;background:rgba(var(--gu-panel-rgb),.55);clip-path:${CH(8)};font-size:11px;font-weight:800;letter-spacing:0;text-transform:uppercase;color:var(--gu-muted);min-width:0;min-height:52px;overflow:hidden}
  .gu-tab svg{width:20px;height:20px}
  .gu-tab.on{background:var(--gu-accent);color:var(--gu-text)}
  .gu-tab.on::before{content:"";position:absolute;inset:2px;z-index:-1;clip-path:${CH(6)};background:linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.35)),var(--gu-bg1)}
  .gu-tab.dim{opacity:.55}
  .gu-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y}
  .gu-card{background:${DIAG(10, .6)},linear-gradient(rgba(var(--gu-panel-rgb),.55),rgba(var(--gu-panel-rgb),.55));box-shadow:inset 0 0 0 1px rgba(var(--gu-line-rgb),.35);clip-path:${CH(10)};padding:6px 14px;margin-bottom:10px}
  .gu-item{padding:10px 0;border-top:1px solid rgba(var(--gu-line-rgb),.3)}
  .gu-item:first-child{border-top:0}
  .gu-lbl{font-weight:800;font-size:13px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
  .gu-lbl b{color:var(--gu-accent);font-variant-numeric:tabular-nums}
  .gu-hint{font-size:11px;color:var(--gu-muted);line-height:1.3;margin-top:4px;font-weight:500}
  .gu-line{display:flex;align-items:center;justify-content:space-between;gap:12px}
  .gu-line .gu-lbl{margin:0;flex-direction:column;align-items:flex-start;gap:2px}
  .gu-seg{display:flex;gap:4px;background:rgba(0,0,0,.35);clip-path:${CH(8)};padding:3px}
  .gu-seg button{flex:1;border:0;background:transparent;clip-path:${CH(6)};padding:6px 2px;min-height:44px;font-size:12px;line-height:1.15;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--gu-muted);min-width:0}
  .gu-seg.many{display:grid;grid-template-columns:1fr 1fr}
  .gu-seg.many button:last-child:nth-child(odd){grid-column:1/3}
  .gu-seg button.on{background:var(--gu-accent);color:var(--gu-ink)}
  .gu-seg button:disabled{opacity:.4}
  .gu-in{width:100%;background:rgba(0,0,0,.35);color:var(--gu-text);border:0;clip-path:${CH(8)};padding:10px 12px;min-height:44px;font:inherit;font-size:16px;font-weight:700;-webkit-user-select:text;user-select:text;outline:0;border-radius:0}
  .gu-in:focus{box-shadow:inset 0 0 0 1.5px var(--gu-accent)}
  .gu-ta{height:82px;resize:none;font-size:12px;line-height:1.3;font-weight:500;word-break:break-all}
  .gu-range{width:100%;height:44px;margin:0;accent-color:var(--gu-accent)}
  .gu-range:disabled{opacity:.4}
  .gu-sw{position:relative;width:52px;height:44px;border:0;background:none;padding:0;flex:none}
  .gu-sw::before{content:"";position:absolute;left:0;right:0;top:7px;height:30px;border-radius:15px;background:rgba(0,0,0,.45);box-shadow:inset 0 0 0 1px rgba(var(--gu-line-rgb),.3);transition:background .15s}
  .gu-sw::after{content:"";position:absolute;left:3px;top:10px;width:24px;height:24px;border-radius:50%;background:var(--gu-text);opacity:.85;transition:transform .15s}
  .gu-sw.on::before{background:var(--gu-accent)}.gu-sw.on::after{transform:translateX(22px);background:var(--gu-ink);opacity:1}
  .gu-sw:disabled{opacity:.45}
  .gu-act{--r:var(--gu-info);--rr:var(--gu-info-rgb);padding:8px 14px;min-height:44px;font-size:13px;font-weight:800;color:var(--gu-info);flex:none;clip-path:${CH(8)}}
  .gu-act::before{clip-path:${CH(6)}}
  .gu-act.danger{--r:var(--gu-danger);--rr:var(--gu-danger-rgb);color:var(--gu-danger)}
  .gu-act.wide{width:100%;padding:12px;font-size:14px;color:var(--gu-text)}
  .gu-act:disabled{opacity:.45}
  .gu-pre{margin:8px 0 2px;font:11px/1.4 var(--gu-mono);color:var(--gu-accent);white-space:pre-wrap;-webkit-user-select:text;user-select:text}
  .gu-err{color:var(--gu-danger);font-size:12px;min-height:16px;margin-top:6px;font-weight:600}
  .gu-ok{color:var(--gu-ok);font-size:12px;font-weight:700;margin-top:6px}
  .gu-note{font-size:12px;color:var(--gu-muted);text-align:center;padding:4px 6px 10px;line-height:1.4}
  .gu-ft{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding-top:10px}
  .gu-ft button{padding:13px 6px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;font-size:15px}
  .gu-ft .reset{--r:var(--gu-info);--rr:var(--gu-info-rgb)}
  .gu-ft .save{--r:var(--gu-ok);--rr:var(--gu-ok-rgb)}
  .gu-board{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:${DIAG(10, .6)},linear-gradient(rgba(var(--gu-panel-rgb),.55),rgba(var(--gu-panel-rgb),.55));box-shadow:inset 0 0 0 1px rgba(var(--gu-line-rgb),.35);clip-path:${CH(10)};padding:10px;font-size:13px;text-align:left;font-variant-numeric:tabular-nums}
  .gu .gu-board{width:auto;max-height:none}
  .gu-board h2{margin:0 0 6px;font-size:12px;color:var(--gu-muted);font-weight:700;text-align:center}
  .gu-toast{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 84px);transform:translateX(-50%);background:var(--gu-bg2);box-shadow:inset 0 0 0 1px var(--gu-ok);clip-path:${CH(8)};padding:8px 18px;font-size:13px;font-weight:800;letter-spacing:.06em;opacity:0;transition:opacity .2s;pointer-events:none;z-index:5;white-space:nowrap}
  .gu-toast.on{opacity:1}
  .gu-dlg{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(var(--gu-bg2-rgb),.82);z-index:6;padding:20px}
  .gu-dlg.on{display:flex}
  .gu-dlg .box{position:relative;isolation:isolate;width:min(340px,100%);background:var(--gu-line);clip-path:${CH(14)};padding:20px;text-align:center}
  .gu-dlg .box::before{content:"";position:absolute;inset:1.5px;z-index:-1;clip-path:${CH(12)};background:linear-gradient(180deg,var(--gu-panel),var(--gu-bg1))}
  .gu-dlg h3{margin:0 0 8px;font-size:17px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--gu-accent)}
  .gu-dlg p{margin:0 0 16px;font-size:13px;color:var(--gu-text);line-height:1.4;font-weight:500}
  .gu-dlg .btns{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .gu-dlg .btns button{padding:12px 6px;min-height:44px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;font-size:13px}
  .gu-dlg .btns .no{--r:var(--gu-line);--rr:var(--gu-line-rgb)}
  .gu-dlg .btns .ok{--r:var(--gu-play);--rr:var(--gu-play-rgb)}
  .gu-dlg .btns .ok.danger{--r:var(--gu-danger);--rr:var(--gu-danger-rgb)}
  .gu-quit{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center}
  .gu-quit p{margin:0;max-width:300px;font-size:14px;color:var(--gu-text);line-height:1.45;font-weight:500}
  #gu-fps{position:fixed;top:calc(env(safe-area-inset-top) + 2px);right:6px;z-index:40;font:11px/1 var(--gu-mono);color:var(--gu-accent);background:rgba(var(--gu-bg2-rgb),.7);padding:3px 5px;pointer-events:none;display:none}
  .gu-menubtn{width:44px;height:44px;border-radius:50%;border:1px solid var(--gu-line);background:var(--gu-bg1);color:var(--gu-text);padding:0;cursor:pointer;flex:none;display:inline-flex;align-items:center;justify-content:center}
  .gu-menubtn svg{width:16px;height:16px}
  /* leaderboard list (GameUI.list) */
  .gu-list h2{margin:0 0 6px;font-size:12px;color:var(--gu-muted);font-weight:700;text-align:center}
  .gu-list .e{display:grid;grid-template-columns:24px minmax(0,1fr) auto auto;gap:0 6px;align-items:center;padding:2px 0 2px 4px;min-height:44px;text-align:left;border-top:1px solid rgba(var(--gu-line-rgb),.16)}
  .gu-list .e.me{background:rgba(var(--gu-accent-rgb),.16)}
  .gu-list .nm{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .gu-list .rk{font-size:11px;color:#fbbf24;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .gu-list .dt{font-size:11px;color:var(--gu-muted);font-weight:500;line-height:1.25}
  .gu-list .sc{font-weight:800;font-variant-numeric:tabular-nums}
  .gu-list .bt{display:flex;justify-content:flex-end}
  .gu-list .bt button{width:44px;height:44px;padding:0;border:0;background:none;color:var(--gu-accent);display:flex;align-items:center;justify-content:center;cursor:pointer}
  .gu-list .bt button svg{width:18px;height:18px}
  .gu-list .bt .cp{color:var(--gu-muted)}.gu-list .bt .cp.ok{color:var(--gu-ok)}
  .gu-list .none{padding:10px;text-align:center;color:var(--gu-muted);font-size:13px}
  /* end screen (GameUI.end): heading and buttons stay, only the middle scrolls */
  .gu-end{position:fixed;inset:0;z-index:25;display:none;align-items:center;justify-content:center;color:var(--gu-text);font:600 14px/1.3 var(--gu-mono);background:rgba(var(--gu-bg2-rgb),.95);padding:calc(env(safe-area-inset-top) + 14px) 14px calc(env(safe-area-inset-bottom) + 14px);-webkit-user-select:none;user-select:none;touch-action:manipulation}
  .gu-end *{box-sizing:border-box}
  .gu-end.on{display:flex}
  .gu-end .in{display:flex;flex-direction:column;gap:10px;width:min(380px,100%);max-height:100%;text-align:center}
  .gu-end h1{margin:0;font-size:32px;line-height:1.1;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--gu-accent);text-shadow:0 0 16px rgba(var(--gu-accent-rgb),.45)}
  .gu-end.lost h1{color:var(--gu-danger);text-shadow:none}
  .gu-end p{margin:0;font-size:13px;color:var(--gu-text);font-weight:500}
  .gu-end p.tip{color:var(--gu-accent)}
  .gu-end .mid{flex:0 1 auto;min-height:60px;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;display:flex;flex-direction:column;gap:8px}
  .gu-end .mid>*{flex:none}
  .gu-end .rows{padding-right:10px}
  .gu-end .row{display:flex;justify-content:space-between;gap:12px;padding:1px 0;color:var(--gu-muted);font-size:13px;font-variant-numeric:tabular-nums;text-align:left}
  .gu-end .row.tot{color:#fbbf24;font-weight:800;font-size:18px;border-top:1px solid rgba(var(--gu-line-rgb),.3);margin-top:4px;padding-top:5px}
  .gu-end .two{display:grid;grid-template-columns:1fr 1fr;gap:10px;flex:none}
  .gu-end .go{min-height:52px;padding:10px 6px;font:inherit;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:inherit;cursor:pointer;--r:var(--gu-line);--rr:var(--gu-line-rgb)}
  .gu-end .go.first{--r:var(--gu-play);--rr:var(--gu-play-rgb)}
  .gu-end .two .gu-act{font:inherit;font-size:13px;font-weight:800;cursor:pointer}
  .gu-end.wait button{pointer-events:none;opacity:.45}
  .gu-end button{transition:opacity .15s}
  @media (max-height:640px){.gu-title{font-size:32px}.gu-head{margin-bottom:18px}.gu-b.big{min-height:84px}.gu-b.mp{min-height:58px}}
  @media (max-height:500px){.gu-title{font-size:24px}.gu-sub{margin-top:2px}.gu-head{margin-bottom:4px}.gu-main{gap:4px;justify-content:safe center;padding:0}.gu-main>*{flex:none}.gu-b.big{min-height:56px;font-size:18px}.gu-b.big svg{width:22px;height:22px}.gu-b.mp{min-height:44px;font-size:14px}.gu-row2{margin-top:0}.gu-row2 .gu-b{min-height:44px}.gu-b.quit{min-height:44px;margin-top:0}}
  .gu-sheet{position:fixed;inset:0;z-index:5;background:var(--gu-bg2)}
  .gu-sheet iframe{width:100%;height:100%;border:0;display:block}
  .gu-sheet button{position:absolute;right:calc(env(safe-area-inset-right) + 10px);bottom:calc(env(safe-area-inset-bottom) + 10px);min-width:88px;min-height:44px;font:800 14px var(--gu-mono);text-transform:uppercase;cursor:pointer;color:var(--gu-text);background:var(--gu-bg1);border:1.5px solid var(--gu-danger)}
  `;

  // ---------- settings model ----------
  function gameRows() { return C.rows || []; }
  function videoRows() {
    const rows = [];
    // games with a single look show Classic; Pixel and Neon are greyed out until the games have them
    const v = C.video || { styles: [{ v: 'classic', l: 'Classic' }, { v: 'pixel', l: 'Pixel', disabled: true }, { v: 'neon', l: 'Neon', disabled: true }], def: 'classic', get: () => 'classic', set: () => {} };
    rows.push({ id: '_style', type: 'seg', label: v.label || 'Art style', hint: v.hint, options: v.styles, def: v.def, get: v.get, set: v.set });
    rows.push({ id: '_fps', type: 'toggle', label: 'Show FPS', def: false, get: () => fpsOn, set: v => { fpsOn = !!v; saveVideo(); applyFps(); } });
    if (C.calm) rows.push({ id: '_calm', type: 'toggle', label: 'Fewer effects', hint: 'No flashes and no shaking', def: false, get: () => readJSON('play.video', VIDEO_DEF).calm, set: v => { const o = readJSON('play.video', VIDEO_DEF); o.calm = !!v; store('play.video', JSON.stringify(o)); calmOn = null; } });
    rows.push({ id: '_bat', type: 'toggle', label: 'Battery saver', hint: 'Caps at 30 FPS, lower pixel density', def: false, get: () => battery, set: v => { battery = !!v; saveVideo(); setTimeout(() => window.dispatchEvent(new Event('resize')), 0); } });
    return rows;
  }
  // sound settings (shared play.audio) for a game that passes cfg.sound = { test(levels), music: bool }
  function audioRows() {
    if (!C.sound) return [];
    const get = k => readJSON('play.audio', AUDIO_DEF)[k], set = (k, v) => { const a = readJSON('play.audio', AUDIO_DEF); a[k] = v; store('play.audio', JSON.stringify(a)); };
    const vol = (id, k, label) => ({ id, type: 'range', label, min: 0, max: 100, step: 5, def: Math.round(AUDIO_DEF[k] * 100), fmt: v => v + '%', get: () => Math.round(get(k) * 100), set: v => set(k, v / 100) });
    const rows = [{ id: '_mute', type: 'toggle', label: 'Mute', hint: 'No sound at all', def: AUDIO_DEF.mute, get: () => get('mute'), set: v => set('mute', !!v) }, vol('_master', 'master', 'Volume'), vol('_sfx', 'sfx', 'Effects')];
    if (C.sound.music) rows.push(vol('_music', 'music', 'Music'));
    return rows;
  }
  function allRows() { return gameRows().concat(videoRows(), audioRows()); }
  function openSettings() { draft = {}; for (const r of allRows()) draft[r.id] = r.get(); tab = tab || 'game'; renderSettings(); }
  function save() {
    const changed = [];
    for (const r of allRows()) { const v = draft[r.id]; if (v !== r.get()) { r.set(v); changed.push(r.id); } }
    if (C.onSaved) C.onSaved(changed);
    toast(changed.length ? 'Saved' : 'Nothing changed');
    show('main');
  }
  function resetDrafts() { for (const r of allRows()) if (r.def !== undefined) draft[r.id] = r.def; renderSettings(); toast('Defaults restored (press Save to keep them)'); }

  // ---------- settings rendering ----------
  function renderRow(r, card) {
    const it = h('div', 'gu-item');
    const val = draft[r.id];
    if (r.type === 'text') {
      it.innerHTML = '<div class="gu-lbl"><span>' + esc(r.label) + '</span></div>';
      const i = h('input', 'gu-in'); i.type = 'text'; i.maxLength = r.max || 12; i.value = val; i.autocomplete = 'off'; i.spellcheck = false; i.autocapitalize = 'words';
      i.oninput = () => { draft[r.id] = r.clean ? r.clean(i.value) : i.value; };
      i.onblur = () => { i.value = draft[r.id]; };
      it.appendChild(i);
    } else if (r.type === 'seg') {
      it.innerHTML = '<div class="gu-lbl"><span>' + esc(r.label) + '</span>' + (r.show ? '<b>' + esc(r.show(val)) + '</b>' : '') + '</div>';
      const s = h('div', 'gu-seg' + (r.options.length > 3 ? ' many' : ''));      // more than three names do not fit side by side on a phone
      for (const o of r.options) {
        const b = h('button', val === o.v ? 'on' : '', esc(o.l)); b.type = 'button';
        if (o.disabled) { b.disabled = true; b.title = 'Not available yet'; }
        b.onclick = () => { draft[r.id] = o.v; renderSettings(); };
        s.appendChild(b);
      }
      it.appendChild(s);
    } else if (r.type === 'range') {
      it.innerHTML = '<div class="gu-lbl"><span>' + esc(r.label) + '</span><b>' + esc(r.fmt ? r.fmt(val) : val) + '</b></div>';
      const i = h('input', 'gu-range'); i.type = 'range'; i.min = r.min; i.max = r.max; i.step = r.step; i.value = val; if (r.disabled) i.disabled = true;
      const b = it.querySelector('b');
      i.oninput = () => { draft[r.id] = +i.value; b.textContent = r.fmt ? r.fmt(+i.value) : i.value; };
      it.appendChild(i);
    } else if (r.type === 'toggle') {
      it.classList.add('gu-line');
      it.innerHTML = '<div class="gu-lbl"><span>' + esc(r.label) + '</span>' + (r.hint ? '<span class="gu-hint" style="margin:0">' + esc(r.hint) + '</span>' : '') + '</div>';
      const b = h('button', 'gu-sw' + (val ? ' on' : '')); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', val ? 'true' : 'false'); b.setAttribute('aria-label', r.label);
      b.onclick = () => { draft[r.id] = !draft[r.id]; b.classList.toggle('on', draft[r.id]); b.setAttribute('aria-checked', draft[r.id] ? 'true' : 'false'); };
      it.appendChild(b);
    }
    if (r.hint && r.type !== 'toggle') it.appendChild(h('div', 'gu-hint', esc(r.hint)));
    card.appendChild(it);
  }
  function actionItem(card, label, hint, btnLabel, fn, cls) {
    const it = h('div', 'gu-item gu-line');
    it.innerHTML = '<div class="gu-lbl"><span>' + esc(label) + '</span>' + (hint ? '<span class="gu-hint" style="margin:0">' + esc(hint) + '</span>' : '') + '</div>';
    const b = h('button', 'gu-act' + (cls ? ' ' + cls : ''), esc(btnLabel)); b.type = 'button'; b.onclick = () => fn(b, it);
    it.appendChild(b); card.appendChild(it); return it;
  }
  function renderSettings() {
    const s = screens.settings, body = s.querySelector('.gu-body'), scroll = body.scrollTop;
    for (const t of s.querySelectorAll('.gu-tab')) t.classList.toggle('on', t.dataset.t === tab);
    body.innerHTML = '';
    const card = h('div', 'gu-card');
    if (tab === 'game') {
      const rows = gameRows();
      if (!rows.length) card.appendChild(h('div', 'gu-note', 'No game settings.'));
      for (const r of rows) renderRow(r, card);
      body.appendChild(card);
    } else if (tab === 'replay') {
      const it = h('div', 'gu-item');
      const b = h('button', 'gu-act wide', 'Load replay'); b.type = 'button';
      b.onclick = () => { replayState.open = !replayState.open; replayState.err = ''; renderSettings(); };
      it.appendChild(b);
      if (replayState.open) {
        const ta = h('textarea', 'gu-in gu-ta'); ta.placeholder = C.replayHint || 'Paste a replay code'; ta.value = replayState.code; ta.autocomplete = 'off'; ta.spellcheck = false; ta.setAttribute('autocapitalize', 'off'); ta.setAttribute('autocorrect', 'off');
        const cnt = h('div', 'gu-hint', replayState.code ? replayState.code.length + ' characters pasted' : ''); cnt.style.margin = '4px 0 0';
        ta.style.marginTop = '10px'; ta.oninput = () => { replayState.code = ta.value; cnt.textContent = ta.value ? ta.value.length + ' characters pasted' : ''; };
        it.appendChild(ta); it.appendChild(cnt);
        const go = h('button', 'gu-act', 'Check code'); go.type = 'button'; go.style.marginTop = '8px';
        go.onclick = () => {
          replayState.code = ta.value;
          const r = C.loadReplay ? C.loadReplay(ta.value) : { err: 'Replay is not available.' };
          if (r && !r.err) { replayState.label = r.label || 'ready'; replayState.err = ''; replayState.href = ''; replayState.open = false; } else { replayState.err = (r && r.err) || 'This is not a valid replay code.'; replayState.href = (r && r.href) || ''; replayState.hrefText = (r && r.hrefText) || 'Open'; replayState.label = ''; }
          renderSettings();
        };
        it.appendChild(go);
        const er = h('div', 'gu-err', esc(replayState.err)); if (replayState.href) { const a = document.createElement('a'); a.href = replayState.href; a.textContent = ' ' + replayState.hrefText + '.'; a.style.color = 'inherit'; er.appendChild(a); } it.appendChild(er);
      }
      card.appendChild(it);
      const st = h('div', 'gu-item');
      if (replayState.label) {
        st.innerHTML = '<div class="gu-ok">Replay loaded: ' + esc(replayState.label) + '</div>';
        const w = h('button', 'gu-act wide', 'Watch replay'); w.type = 'button'; w.style.marginTop = '10px';
        w.onclick = () => { const c = replayState.code; replayState.label = ''; replayState.code = ''; if (C.watchReplay) C.watchReplay(c); };
        st.appendChild(w);
      } else st.innerHTML = '<div class="gu-hint" style="text-align:center;margin:0">No replay loaded</div>';
      card.appendChild(st);
      body.appendChild(card);
    } else if (tab === 'general') {
      actionItem(card, 'Restart game', C.restartHint || 'Reloads the app', 'Restart', () => {
        if (C.canContinue && C.canContinue() && !C.quitKeepsGame) confirmDlg({ title: 'Restart the game?', text: 'The app reloads and the running game is lost.', ok: 'Restart', danger: true }).then(y => { if (y) location.reload(); });
        else location.reload();
      });
      if (C.assetSheet) actionItem(card, 'Asset sheet', 'Every picture of the game', 'Open', openSheet);
      const di = actionItem(card, 'Device info', '', 'Show', (b, it) => {
        let pre = it.parentNode.querySelector('.gu-pre');
        if (pre) { pre.remove(); b.textContent = 'Show'; return; }
        pre = h('pre', 'gu-pre'); pre.textContent = C.deviceInfo ? C.deviceInfo() : ''; di.after(pre); b.textContent = 'Hide';
      });
      actionItem(card, 'Delete save data', 'Cannot be undone', 'Delete', () => {
        const also = online && online.signedIn() ? ' Your saved games on the server and your scores on the shared leaderboard are deleted too.' : '';
        confirmDlg({ title: 'Delete save data?', text: 'This removes your leaderboard, replay codes, name, settings and any saved game of ' + C.title + ' on this device.' + also + ' It cannot be undone.', ok: 'Delete', danger: true }).then(yes => {
          if (!yes) return;
          if (C.beforeWipe) C.beforeWipe();
          const here = () => { wipe(); location.reload(); };
          if (online) online.wipe().then(here, here); else here();
        });
      }, 'danger');
      body.appendChild(card);
    } else if (tab === 'audio') {
      if (C.sound) {
        for (const r of audioRows()) renderRow(r, card);
        actionItem(card, 'Test', 'These settings count for all games', 'Play a sound', () => C.sound.test({ master: draft._master / 100, sfx: draft._sfx / 100, music: (draft._music || 0) / 100, mute: draft._mute }));
        body.appendChild(card); body.scrollTop = scroll; return;
      }
      body.appendChild(h('div', 'gu-note', 'Sound is not in ' + esc(C.title) + ' yet. These controls are greyed out until it is.'));
      const mk = { id: '_vol', type: 'range', label: 'Volume', min: 0, max: 100, step: 1, fmt: v => v + '%', disabled: true };
      draft._vol = 80; renderRow(mk, card);
      const it = h('div', 'gu-item'); it.innerHTML = '<div class="gu-lbl"><span>Mute</span></div>';
      const sg = h('div', 'gu-seg');
      for (const n of ['Units', 'Effects', 'Music']) { const b = h('button', '', n); b.disabled = true; sg.appendChild(b); }
      it.appendChild(sg); card.appendChild(it); body.appendChild(card);
    } else if (tab === 'video') {
      for (const r of videoRows()) renderRow(r, card);
      body.appendChild(card);
    }
    body.scrollTop = scroll;
  }
  // G1: the game's own ?demo page in a frame on top of the menu, so a running game stays as it is
  function openSheet() {
    const box = h('div', 'gu-sheet'), f = h('iframe'), x = h('button', '', 'Close');
    f.title = 'Asset sheet'; f.src = location.pathname + '?demo'; x.type = 'button'; x.onclick = () => box.remove();
    // the sheet's own way back loads the game inside the frame: close the frame instead
    f.onload = () => { try { const l = f.contentWindow.location; if (l.href !== 'about:blank' && !/[?&]demo/.test(l.search)) box.remove(); } catch (e) {} };
    box.appendChild(f); box.appendChild(x); host.appendChild(box);
  }
  function wipe() {
    const p = C.keyPrefix, keep = C.keepPrefixes || []; if (!p) return;
    for (const st of ['localStorage', 'sessionStorage']) {
      try { const S = window[st], del = []; for (let i = 0; i < S.length; i++) { const k = S.key(i); if (k && k.indexOf(p) === 0 && !keep.some(x => k.indexOf(x) === 0)) del.push(k); } del.forEach(k => S.removeItem(k)); } catch (e) {}
    }
  }

  // ---------- screens ----------
  function show(name) {
    if (cur && cur !== name) prev = cur;
    cur = name; host.classList.add('on');
    for (const k in screens) screens[k].classList.toggle('on', k === name);
    if (name === 'main') refreshMain();
    if (name === 'settings') openSettings();
    if (name === 'board') {
      const el = screens.board.querySelector('.gu-board'), local = box => { if (C.renderBoard) C.renderBoard(box, -1); };
      el.innerHTML = ''; if (online) online.board(el, local); else local(el);
    }
  }
  function refreshMain() {
    const can = !!(C.canContinue && C.canContinue());
    const b = screens.main.querySelector('.cont'); b.disabled = !can;
  }
  GU.open = function (name) { const was = host.classList.contains('on'); show(name || 'main'); if (!was && C.onOpen) C.onOpen(); };
  GU.close = function () { if (!host.classList.contains('on')) return; used = true; host.classList.remove('on'); cur = null; if (C.onClose) C.onClose(); };
  GU.isOpen = () => host.classList.contains('on');
  GU.refresh = () => { if (cur === 'main') refreshMain(); };
  let toastT = 0;
  function toast(t) { const e = screens.main.parentNode.querySelector('.gu-toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1800); }
  GU.toast = toast;
  function confirmDlg(o) {
    return new Promise(res => {
      const d = host.querySelector('.gu-dlg');
      d.innerHTML = '<div class="box"><h3>' + esc(o.title) + '</h3><p>' + esc(o.text || '') + '</p><div class="btns"><button type="button" class="no">' + esc(o.cancel || 'Cancel') + '</button><button type="button" class="ok' + (o.danger ? ' danger' : '') + '">' + esc(o.ok || 'OK') + '</button></div></div>';
      d.classList.add('on');
      const done = v => { d.classList.remove('on'); res(v); };
      d.querySelector('.no').onclick = () => done(false); d.querySelector('.ok').onclick = () => done(true);
    });
  }
  GU.confirm = confirmDlg;

  function onPlay() {
    const go = () => { GU.close(); if (C.play) C.play(); };
    if (C.canContinue && C.canContinue()) confirmDlg({ title: 'Start a new game?', text: 'The current game is abandoned and not scored.', ok: 'New game' }).then(y => { if (y) go(); });
    else go();
  }
  function onQuit() {
    const doIt = () => {
      if (C.onQuit) C.onQuit();
      if (hubOk) { location.href = '../'; return; }
      try { window.close(); } catch (e) {}
      show('quit');
    };
    if (C.canContinue && C.canContinue() && !C.quitKeepsGame) confirmDlg({ title: 'Quit?', text: 'The running game is abandoned and not scored.', ok: 'Quit', danger: true }).then(y => { if (y) doIt(); });
    else doIt();
  }

  function build() {
    host = h('div', 'gu'); host.id = 'gu';
    // main menu
    const m = h('div', 'gu-scr');
    m.innerHTML = '<div class="gu-main"><div class="gu-head"><h1 class="gu-title">' + esc(C.title) + '</h1><p class="gu-sub">Main menu</p></div>' +
      '<div class="gu-grid"><button type="button" class="gu-b big play" data-a="play">' + IC.play + 'Play<small>Singleplayer</small></button><button type="button" class="gu-b big cont" data-a="cont">' + IC.ff + 'Continue</button>' +
      '<button type="button" class="gu-b mp" data-a="join" disabled>' + IC.people + 'Join<small>Multiplayer</small></button><button type="button" class="gu-b mp host" data-a="host" disabled>' + IC.crown + 'Host</button></div>' +
      '<div class="gu-row2"><button type="button" class="gu-b lb" data-a="board">' + IC.trophy + 'Leaderboard</button><button type="button" class="gu-b st" data-a="settings">' + IC.gear + 'Settings</button></div>' +
      '<button type="button" class="gu-b quit" data-a="quit">' + IC.power + 'Quit</button></div>' +
      '<div class="gu-ver">' + esc(C.version || '') + '</div>';
    m.querySelector('[data-a=play]').onclick = onPlay;
    m.querySelector('[data-a=cont]').onclick = () => { GU.close(); if (C.cont) C.cont(); };
    m.querySelector('[data-a=board]').onclick = () => show('board');
    m.querySelector('[data-a=settings]').onclick = () => show('settings');
    m.querySelector('[data-a=quit]').onclick = onQuit;
    m.querySelector('[data-a=join]').title = m.querySelector('[data-a=host]').title = C.multiplayer ? 'Joining works when this game is opened from a play hub' : 'Multiplayer is coming soon';
    // settings
    const s = h('div', 'gu-scr');
    s.innerHTML = '<div class="gu-hd"><button type="button" class="gu-back" aria-label="Back">' + IC.back + '</button><h2>Settings</h2></div><div class="gu-tabs"></div><div class="gu-body"></div><div class="gu-ft"><button type="button" class="reset">Reset</button><button type="button" class="save">Save</button></div>';
    const tabs = s.querySelector('.gu-tabs');
    for (const [id, name, ic] of TABS) {
      const t = h('button', 'gu-tab' + (id === 'audio' && !C.sound ? ' dim' : ''), ic + '<span>' + name + '</span>'); t.type = 'button'; t.dataset.t = id;
      t.onclick = () => { tab = id; renderSettings(); }; tabs.appendChild(t);
    }
    s.querySelector('.gu-back').onclick = () => show('main');
    s.querySelector('.reset').onclick = resetDrafts;
    s.querySelector('.save').onclick = save;
    // leaderboard
    const b = h('div', 'gu-scr');
    b.innerHTML = '<div class="gu-hd"><button type="button" class="gu-back" aria-label="Back">' + IC.back + '</button><h2>Leaderboard</h2></div><div class="gu-board"></div>';
    b.querySelector('.gu-back').onclick = () => show('main');
    // quit
    const q = h('div', 'gu-scr');
    q.innerHTML = '<div class="gu-quit"><h1 class="gu-title" style="font-size:32px">Thanks for playing</h1><p>A web page cannot close itself. You can close this tab or the app now.</p><button type="button" class="gu-b nosoon" style="min-width:200px;min-height:54px">Back to menu</button></div>';
    q.querySelector('button').onclick = () => show('main');
    screens = { main: m, settings: s, board: b, quit: q };
    for (const k in screens) host.appendChild(screens[k]);
    host.appendChild(h('div', 'gu-dlg')); host.appendChild(h('div', 'gu-toast'));
    document.body.appendChild(host);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && GU.isOpen() && cur && cur !== 'main') show('main'); });
  }

  // ---------- copy to the clipboard ----------
  // async API, else a hidden textarea with execCommand (older iOS, no secure context); if both fail the text is shown selected, to be copied by hand
  GU.copy = function (txt, done) {
    const fb = () => {
      let ok = false; const ta = h('textarea'); ta.value = txt; ta.readOnly = true; ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;font-size:16px';
      document.body.appendChild(ta); try { ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length); ok = document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta);
      if (ok) done(); else copyBox(txt);
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(done, fb); return; } } catch (e) {}
    fb();
  };
  function copyBox(txt) {
    const b = h('div', 'gu on'); b.style.zIndex = 99;
    b.innerHTML = '<div class="gu-dlg on"><div class="box"><h3>Copy by hand</h3><p>The browser did not allow copying. Press and hold the text, then choose Copy.</p><textarea class="gu-in gu-ta" readonly></textarea><div class="btns" style="margin-top:10px;grid-template-columns:1fr"><button type="button" class="ok">Close</button></div></div></div>';
    const ta = b.querySelector('textarea'); ta.value = txt; b.querySelector('button').onclick = () => b.remove(); document.body.appendChild(b); ta.focus(); ta.select();
  }

  // ---------- leaderboard list ----------
  // GameUI.list(el, entries, { me, heading, warn, title(e, i), detail(e), canWatch(e), watch(code) }): entries sorted best first; title = small golden line (rank), detail = grey line
  const COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2"/></svg>';
  const DONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  GU.list = function (el, entries, o) {
    o = o || {}; el.innerHTML = ''; const box = h('div', 'gu-list'); el.appendChild(box);
    if (o.heading) box.appendChild(h('h2', '', esc(o.heading)));
    if (o.warn) box.appendChild(h('div', 'gu-err', esc(o.warn)));
    if (!entries.length) { box.appendChild(h('div', 'none', 'No games yet')); return; }
    entries.forEach((e, i) => {
      const d = h('div', 'e' + (e.id === o.me ? ' me' : '')), t = o.title ? o.title(e, i) : '', can = e.code && (!o.canWatch || o.canWatch(e));
      d.innerHTML = '<span>' + (i + 1) + '.</span><div style="min-width:0"><div class="nm">' + esc(e.name || '') + '</div>' + (t ? '<div class="rk">' + esc(t) + '</div>' : '') + '<div class="dt">' + esc(o.detail ? o.detail(e) : '') + '</div></div><span class="sc">' + e.score + '</span><div class="bt"></div>';
      if (can) {
        const bt = d.querySelector('.bt'), w = h('button', 'pl', IC.play), c = h('button', 'cp', COPY); w.type = c.type = 'button';
        w.title = 'Watch replay'; c.title = 'Copy replay code'; w.setAttribute('aria-label', w.title); c.setAttribute('aria-label', c.title);
        w.onclick = () => o.watch(e.code); c.onclick = () => GU.copy(e.code, () => { c.classList.add('ok'); c.innerHTML = DONE; setTimeout(() => { c.classList.remove('ok'); c.innerHTML = COPY; }, 1500); });
        bt.appendChild(w); bt.appendChild(c);
      }
      box.appendChild(d);
    });
    if (box.querySelector('.bt button')) for (const b of box.querySelectorAll('.bt')) b.style.minWidth = '88px';      // the scores stay in one column
    const me = box.querySelector('.me'); if (me) setTimeout(() => { el.scrollTop = Math.max(0, me.offsetTop - el.offsetTop - 60); }, 0);
  };

  // ---------- end screen ----------
  // GameUI.end({ title, won, text, tip, rows: [[label, value, 'tot'?]], code, watch(code), board(el), again(), againLabel, altLabel?, alt?(), menu(), wait })
  // Heading and buttons never scroll away. For the first `wait` ms (default 800) taps do nothing: the last tap of the game must not start the next one.
  let endEl = null, endT = 0;
  GU.end = function (o) {
    if (!endEl) { endEl = h('div', 'gu-end'); document.body.appendChild(endEl); }
    endEl.className = 'gu-end on wait' + (o.won ? '' : ' lost');
    endEl.innerHTML = '<div class="in"><h1>' + esc(o.title) + '</h1>' + (o.text ? '<p>' + esc(o.text) + '</p>' : '') + (o.tip ? '<p class="tip">' + esc(o.tip) + '</p>' : '') + '<div class="mid"><div class="rows">' +
      (o.rows || []).map(r => '<div class="row' + (r[2] ? ' ' + r[2] : '') + '"><span>' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>').join('') + '</div>' +
      (o.code ? '<div class="two"><button type="button" class="gu-act w">Watch replay</button><button type="button" class="gu-act c">Copy code</button></div>' : '') + '<div class="bd"></div></div>' +
      (o.altLabel ? '<button type="button" class="go alt">' + esc(o.altLabel) + '</button>' : '') + '<div class="two"><button type="button" class="go m">Menu</button><button type="button" class="go first a">' + esc(o.againLabel || 'Play again') + '</button></div></div>';
    const born = performance.now(), wait = o.wait === undefined ? 800 : o.wait, on = (q, f) => { const b = endEl.querySelector(q); if (b) b.onclick = () => { if (performance.now() - born >= wait) f(b); }; };
    clearTimeout(endT); endT = setTimeout(() => endEl.classList.remove('wait'), wait);
    on('.a', () => { GU.endClose(); o.again(); }); on('.alt', () => { GU.endClose(); o.alt(); }); on('.m', () => { GU.endClose(); (o.menu || (() => GU.open('main')))(); });
    if (online && o.online && o.code) {
      const box = h('div'), mid = endEl.querySelector('.mid'), code = o.code, extra = o.online;
      mid.insertBefore(box, endEl.querySelector('.bd'));
      online.ready.then(() => online.end(box, Object.assign({ code }, extra)));
    }
    on('.w', () => { GU.endClose(); o.watch(o.code); }); on('.c', b => GU.copy(o.code, () => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy code'; }, 1500); }));
    if (o.board) o.board(endEl.querySelector('.bd'));
  };
  GU.endClose = () => { if (endEl) endEl.classList.remove('on'); };
  GU.endOpen = () => !!endEl && endEl.classList.contains('on');

  // ---------- saving a running game ----------
  // GameUI.autosave(key, get): writes get() (a string, or null = nothing to save) every 3 s, when the page is hidden and when it is closed. Returns { now, clear, stop, read }.
  GU.autosave = function (key, get) {
    let off = false, was = null;
    // behind the menu with nothing played yet, the game can only hold what it has just read: writing it back would make an untouched
    // device look as if it had changed its save
    const now = () => { if (off || (!used && GU.isOpen())) return; let v = null; try { v = get(); } catch (e) { return; } if (v === was) return; was = v; try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch (e) {} };
    const t = setInterval(now, 3000);
    window.addEventListener('pagehide', now); document.addEventListener('visibilitychange', () => { if (document.hidden) now(); });
    return { now, read: () => store(key), clear() { was = null; try { localStorage.removeItem(key); } catch (e) {} }, stop() { off = true; clearInterval(t); this.clear(); } };
  };

  // ---------- FPS counter and 30 FPS cap ----------
  function applyFps() { if (!fpsEl) { fpsEl = h('div'); fpsEl.id = 'gu-fps'; document.body.appendChild(fpsEl); } fpsEl.style.display = fpsOn ? 'block' : 'none'; frames = 0; fpsT = 0; }
  // Use instead of requestAnimationFrame for the render loop. Only drawing is throttled; the games keep their fixed-step
  // accumulators, so the simulation (and replay codes) are not affected.
  GU.raf = function (fn) {
    requestAnimationFrame(function w(ts) {
      if (battery && ts - lastFrame < 30) { requestAnimationFrame(w); return; }
      lastFrame = ts;
      if (fpsOn) { frames++; if (!fpsT) fpsT = ts; if (ts - fpsT >= 500) { fpsEl.textContent = Math.round(frames * 1000 / (ts - fpsT)) + ' FPS' + (battery ? ' (saver)' : ''); frames = 0; fpsT = ts; } }
      fn(ts);
    });
  };
  GU.dpr = () => battery ? 1 : (window.devicePixelRatio || 1);
  GU.battery = () => battery;
  // fewer effects: the setting (shown when the game passes calm: true) or the wish for less motion of the device
  let calmOn = null; const less = root.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  GU.calm = () => { if (calmOn === null) calmOn = readJSON('play.video', VIDEO_DEF).calm; return calmOn || less.matches; };
  GU.quality = () => videoQ;
  // audio helper for games that get sound: GU.audio() -> {master, music, sfx, mute, vol(bus)}; vol('music'|'sfx') = effective volume 0..1 (A2)
  GU.audio = () => { const a = readJSON('play.audio', AUDIO_DEF); a.vol = bus => a.mute ? 0 : a.master * (bus === 'music' ? a.music : a.sfx); return a; };

  // Join / Host: a game that has multiplayer (cfg.multiplayer) enables them once it knows it is served by the play-server hub (../api/games answers).
  // Join opens the hub with the code field focused, Host opens it with a room and a game session for this game already created (cfg.hubId or the folder name).
  // Without a hub behind it (GitHub Pages) Host opens the page of the play hub's repo, where people find how to run one; Join has nothing to join there.
  const HUB_PAGE = 'https://github.com/stewie-steward/play-server';
  function enableMp() {
    if (!C.multiplayer || !host) return;
    const j = host.querySelector('[data-a=join]'), o = host.querySelector('[data-a=host]');
    if (!hubOk) { o.disabled = false; o.title = 'How to run a play hub for you and your friends'; o.onclick = () => { if (!window.open(HUB_PAGE, '_blank')) location.href = HUB_PAGE; }; return; }
    const id = C.hubId || location.pathname.replace(/\/+$/, '').replace(/\/[^/]*\.html?$/, '').split('/').pop();
    const go = url => {
      const doIt = () => { if (C.onQuit) C.onQuit(); location.href = url; };
      if (C.canContinue && C.canContinue() && !C.quitKeepsGame) confirmDlg({ title: 'Leave this game?', text: 'The running game is abandoned and not scored.', ok: 'Leave', danger: true }).then(y => { if (y) doIt(); });
      else doIt();
    };
    j.disabled = o.disabled = false;
    j.title = 'Join a room with a code on the play hub'; o.title = 'Host a room on the play hub';
    j.onclick = () => go('../#join'); o.onclick = () => go('../?host=' + encodeURIComponent(id));
  }

  // behind a play hub: the server's script for accounts, leaderboard and savegames
  function goOnline() {
    if (!C.online) return;
    const s = document.createElement('script');
    s.src = '../account.v1.js';
    s.onload = () => {
      if (!window.PlayAccount) return;
      online = window.PlayAccount.game(Object.assign({
        watch: C.watchReplay,
        confirm: o => { if (!GU.isOpen()) GU.open('main'); return confirmDlg(o); },
        toast,
        idle: () => !GU.endOpen() && (!used || (GU.isOpen() && cur === 'main' && !(C.canContinue && C.canContinue()))),
        leave: () => { if (C.onQuit) C.onQuit(); },
      }, C.online));
      online.ready.then(() => {
        if (!online.enabled()) return;
        const who = online.signedIn(), b = h('button', 'gu-act', who ? esc('Signed in as ' + who) : 'Sign in');
        b.type = 'button'; b.style.cssText = 'align-self:center;margin-top:8px';
        b.onclick = () => { if (C.onQuit) C.onQuit(); location.href = window.PlayAccount.page(); };
        screens.main.querySelector('.gu-head').appendChild(b);
      });
    };
    document.head.appendChild(s);
  }

  GU.init = function (cfg) {
    C = cfg;
    if (!C.keyPrefix) throw new Error('GameUI: keyPrefix is required');
    themeEl = document.createElement('style'); themeEl.textContent = themeVars(); document.head.appendChild(themeEl);
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    loadVideo();
    build(); if (fpsOn) applyFps();
    // behind the play-server hub, Quit goes back to the hub ("../"); on any other host there is no hub and Quit shows a goodbye screen
    try { fetch('../api/games', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => { hubOk = !!j; enableMp(); if (hubOk) goOnline(); }).catch(() => enableMp()); } catch (e) { enableMp(); }
  };
  root.GameUI = GU;
})(window);
