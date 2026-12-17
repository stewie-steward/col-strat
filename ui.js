/* ui.js - shared game shell: main menu, settings (5 tabs), leaderboard screen, dialogs, FPS counter,
   battery saver. The same file is used by every game; a game only passes a config object to GameUI.init().
   No dependencies, no build step. Does not touch the game rules (sim.js), only the screen around them. */
(function (root) {
  'use strict';
  const GU = {};
  let C = null, host = null, screens = {}, cur = null, prev = 'main';
  let draft = {}, tab = 'game', replayState = { code: '', label: '', err: '', href: '', hrefText: '', open: false };
  let videoQ = 'auto', hubOk = false, fpsOn = false, battery = false, frames = 0, fpsT = 0, fpsEl = null, lastFrame = 0;

  // ---------- small helpers ----------
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  // shared settings (SPEC section 7): one set for every game on this origin. play.video = {fps, battery, quality}, play.audio = {master, music, sfx, mute}
  const VIDEO_DEF = { fps: false, battery: false, quality: 'auto' }, AUDIO_DEF = { master: 0.8, music: 0.6, sfx: 0.8, mute: false };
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

  const CSS = `
  .gu{position:fixed;inset:0;z-index:30;display:none;color:#f3efff;font:15px/1.3 ui-rounded,"Trebuchet MS",system-ui,sans-serif;background:radial-gradient(120% 70% at 50% 0%,#3a27a8 0%,#1d1470 38%,#0e0a35 100%);overflow:hidden;-webkit-user-select:none;user-select:none;touch-action:manipulation}
  .gu *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  .gu.on{display:block}
  .gu-scr{position:absolute;inset:0;display:none;flex-direction:column;max-width:520px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 14px) 16px calc(env(safe-area-inset-bottom) + 14px)}
  .gu-scr.on{display:flex}
  :where(.gu) button{font:inherit;color:inherit;cursor:pointer}
  .gu button:disabled{cursor:default}
  .gu-title{margin:0;text-align:center;font-size:44px;line-height:1;font-weight:900;letter-spacing:.07em;text-transform:uppercase;color:#ffd23f;text-shadow:0 0 14px rgba(255,190,40,.55),0 3px 0 #a15f00}
  .gu-sub{margin:10px 0 0;text-align:center;font-size:11px;letter-spacing:.35em;text-transform:uppercase;color:#cfc6ff}
  .gu-main{flex:1;display:flex;flex-direction:column;justify-content:center;gap:12px;min-height:0;overflow-y:auto;padding:8px 0}
  .gu-head{margin-bottom:34px}
  .gu-grid{display:grid;grid-template-columns:2fr 1fr;gap:10px}
  .gu-b{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:2px solid #7a63ff;border-radius:14px;padding:10px 8px;text-transform:uppercase;font-weight:900;letter-spacing:.06em;background:linear-gradient(180deg,#5a42d8,#2b1d85);box-shadow:0 0 12px rgba(120,95,255,.35),inset 0 1px 0 rgba(255,255,255,.25);transition:transform .06s}
  .gu-b:active:not(:disabled){transform:scale(.97)}
  .gu-b svg{width:22px;height:22px;flex:none}
  .gu-b small{font-size:9px;font-weight:700;letter-spacing:.22em;color:#e3dcff;opacity:.9}
  .gu-b.big{min-height:98px;font-size:22px}
  .gu-b.big svg{width:28px;height:28px}
  .gu-b.play{border-color:#ffc83a;background:linear-gradient(180deg,#d99a2b,#6e49c9 70%,#3a2a9a);box-shadow:0 0 16px rgba(255,190,50,.45),inset 0 1px 0 rgba(255,255,255,.35)}
  .gu-b.cont{border-color:#59a8ff;background:linear-gradient(180deg,#3b82f6,#27308f);box-shadow:0 0 12px rgba(80,150,255,.4),inset 0 1px 0 rgba(255,255,255,.25);font-size:12px}
  .gu-b.mp{min-height:70px;font-size:19px;border-color:#9a6bff}
  .gu-b.mp.host{font-size:12px}
  .gu-row2{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px}
  .gu-row2 .gu-b{flex-direction:row;gap:8px;min-height:48px;font-size:13px}
  .gu-b.lb{border-color:#2fd9c4;background:linear-gradient(180deg,#2c4cc4,#1c2a82);box-shadow:0 0 12px rgba(47,217,196,.35),inset 0 1px 0 rgba(255,255,255,.2)}
  .gu-b.lb svg{color:#ffd23f}
  .gu-b.st{border-color:#8f9cff;background:linear-gradient(180deg,#3f3ea8,#25257a)}
  .gu-b.quit{flex-direction:row;gap:10px;min-height:54px;font-size:16px;margin-top:10px;border-color:#ff5c7c;background:linear-gradient(180deg,#a23fd8,#4b1f93);box-shadow:0 0 12px rgba(255,90,130,.4),inset 0 1px 0 rgba(255,255,255,.25)}
  .gu-b:disabled{filter:grayscale(.85) brightness(.62);box-shadow:none;border-color:#5a5190}
  .gu-b:disabled::after{content:"soon";position:absolute;top:5px;right:8px;font-size:8px;font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:#d9d2ff;opacity:.9}
  .gu-b.cont:disabled::after,.gu-b.nosoon:disabled::after{content:none}
  .gu-ver{text-align:center;font-size:9px;letter-spacing:.3em;text-transform:uppercase;color:#9d93dd;padding-top:8px}
  .gu-hd{display:flex;align-items:center;gap:12px;margin-bottom:12px}
  .gu-hd h2{margin:0;font-size:26px;font-weight:900;letter-spacing:.07em;text-transform:uppercase;color:#ffd23f;text-shadow:0 0 10px rgba(255,190,40,.45),0 2px 0 #a15f00}
  .gu-back{width:44px;height:44px;border-radius:12px;border:2px solid #8f9cff;background:linear-gradient(180deg,#5146c8,#2b2693);display:flex;align-items:center;justify-content:center;padding:0;flex:none}
  .gu-back svg{width:20px;height:20px}
  .gu-tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:10px}
  .gu-tab{display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 2px 5px;border-radius:10px;border:2px solid transparent;background:rgba(80,60,200,.35);font-size:9px;font-weight:800;letter-spacing:.03em;text-transform:uppercase;color:#cfc6ff;min-width:0;overflow:hidden}
  .gu-tab svg{width:20px;height:20px}
  .gu-tab.on{border-color:#ffc83a;background:rgba(255,200,60,.14);color:#fff}
  .gu-tab.dim{opacity:.55}
  .gu-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y}
  .gu-card{background:rgba(70,52,200,.45);border:1px solid rgba(150,130,255,.3);border-radius:14px;padding:6px 14px;margin-bottom:10px}
  .gu-item{padding:10px 0;border-top:1px solid rgba(160,140,255,.18)}
  .gu-item:first-child{border-top:0}
  .gu-lbl{font-weight:800;font-size:14px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
  .gu-lbl b{color:#ffd23f;font-variant-numeric:tabular-nums}
  .gu-hint{font-size:11px;color:#b3a9ee;line-height:1.3;margin-top:4px;font-weight:500}
  .gu-line{display:flex;align-items:center;justify-content:space-between;gap:12px}
  .gu-line .gu-lbl{margin:0;flex-direction:column;align-items:flex-start;gap:2px}
  .gu-seg{display:flex;gap:4px;background:rgba(20,10,80,.45);border-radius:11px;padding:3px}
  .gu-seg button{flex:1;border:0;background:transparent;border-radius:8px;padding:9px 2px;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#d3caff;min-width:0}
  .gu-seg button.on{background:#ffd523;color:#3b2a00;box-shadow:0 0 10px rgba(255,213,35,.45)}
  .gu-seg button:disabled{opacity:.4}
  .gu-in{width:100%;background:rgba(20,10,80,.55);color:#fff;border:1px solid rgba(160,140,255,.45);border-radius:10px;padding:10px 12px;font:inherit;font-size:16px;font-weight:700;-webkit-user-select:text;user-select:text}
  .gu-ta{height:82px;resize:none;font:12px/1.3 ui-monospace,monospace;font-weight:500;word-break:break-all}
  .gu-range{width:100%;accent-color:#ffd523}
  .gu-range:disabled{opacity:.4}
  .gu-sw{position:relative;width:52px;height:30px;border-radius:15px;border:0;background:rgba(20,10,80,.6);padding:0;flex:none;transition:background .15s}
  .gu-sw::after{content:"";position:absolute;left:3px;top:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .15s}
  .gu-sw.on{background:#ffb820}.gu-sw.on::after{transform:translateX(22px)}
  .gu-sw:disabled{opacity:.45}
  .gu-act{border:2px solid rgba(143,156,255,.7);background:rgba(20,10,80,.45);border-radius:10px;padding:8px 14px;font-size:13px;font-weight:800;color:#8fe9ff;flex:none}
  .gu-act.danger{color:#ff7a9a;border-color:rgba(255,122,154,.6)}
  .gu-act.wide{width:100%;padding:12px;font-size:14px;background:linear-gradient(180deg,#4d5bff,#2b35b5);color:#fff;border-color:#9aa6ff}
  .gu-act:disabled{opacity:.45}
  .gu-pre{margin:8px 0 2px;font:11px/1.4 ui-monospace,monospace;color:#9ef;white-space:pre-wrap;-webkit-user-select:text;user-select:text}
  .gu-err{color:#ff8aa5;font-size:12px;min-height:16px;margin-top:6px;font-weight:600}
  .gu-ok{color:#6df0b2;font-size:12px;font-weight:700;margin-top:6px}
  .gu-note{font-size:12px;color:#c2b9f5;text-align:center;padding:4px 6px 10px;line-height:1.4}
  .gu-ft{display:grid;grid-template-columns:1fr 2fr;gap:10px;padding-top:10px}
  .gu-ft button{border-radius:12px;padding:13px 6px;font-weight:900;letter-spacing:.12em;text-transform:uppercase;font-size:15px;border:2px solid #8f9cff;background:linear-gradient(180deg,#4a45c0,#262384)}
  .gu-ft .save{border-color:#2fd9c4;background:linear-gradient(180deg,#2f8fd6,#1d4f9c);box-shadow:0 0 12px rgba(47,217,196,.35)}
  .gu-board{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:rgba(70,52,200,.4);border:1px solid rgba(150,130,255,.3);border-radius:14px;padding:10px;font-size:13px;text-align:left;font-variant-numeric:tabular-nums}
  .gu .gu-board{width:auto;max-height:none}
  .gu-board h2{margin:0 0 6px;font-size:12px;color:#cbc2ff;font-weight:700;text-align:center}
  .gu-toast{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 84px);transform:translateX(-50%);background:#0b0733;border:1px solid #2fd9c4;border-radius:20px;padding:8px 18px;font-size:13px;font-weight:800;letter-spacing:.06em;opacity:0;transition:opacity .2s;pointer-events:none;z-index:5}
  .gu-toast.on{opacity:1}
  .gu-dlg{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(6,3,30,.78);z-index:6;padding:20px}
  .gu-dlg.on{display:flex}
  .gu-dlg .box{width:min(340px,100%);background:linear-gradient(180deg,#3a2aa8,#1d1470);border:2px solid #8f9cff;border-radius:16px;padding:18px;text-align:center}
  .gu-dlg h3{margin:0 0 8px;font-size:18px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;color:#ffd23f}
  .gu-dlg p{margin:0 0 16px;font-size:13px;color:#ded8ff;line-height:1.4}
  .gu-dlg .btns{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .gu-dlg .btns button{border-radius:11px;padding:12px 6px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;font-size:13px;border:2px solid #8f9cff;background:linear-gradient(180deg,#4a45c0,#262384)}
  .gu-dlg .btns .ok{border-color:#ffc83a;background:linear-gradient(180deg,#d99a2b,#8a4fd0)}
  .gu-dlg .btns .ok.danger{border-color:#ff5c7c;background:linear-gradient(180deg,#d83f6a,#7a1f93)}
  .gu-quit{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center}
  .gu-quit p{margin:0;max-width:300px;font-size:14px;color:#ded8ff;line-height:1.45}
  #gu-fps{position:fixed;top:calc(env(safe-area-inset-top) + 2px);right:6px;z-index:40;font:11px/1 ui-monospace,monospace;color:#9ef;background:rgba(0,0,0,.55);padding:3px 5px;border-radius:5px;pointer-events:none;display:none}
  .gu-menubtn{width:32px;height:32px;border-radius:50%;border:1px solid #8a98a8;background:#1a222d;color:#e8eef5;padding:0;cursor:pointer;flex:none;display:inline-flex;align-items:center;justify-content:center}
  .gu-menubtn svg{width:16px;height:16px}
  @media (max-height:640px){.gu-title{font-size:36px}.gu-head{margin-bottom:18px}.gu-b.big{min-height:84px}.gu-b.mp{min-height:58px}}
  `;

  // ---------- settings model ----------
  function gameRows() { return C.rows || []; }
  function videoRows() {
    const rows = [];
    // games with a single look show Classic; Pixel and Neon are greyed out until the games have them
    const v = C.video || { styles: [{ v: 'classic', l: 'Classic' }, { v: 'pixel', l: 'Pixel', disabled: true }, { v: 'neon', l: 'Neon', disabled: true }], def: 'classic', get: () => 'classic', set: () => {} };
    rows.push({ id: '_style', type: 'seg', label: v.label || 'Art style', hint: v.hint, options: v.styles, def: v.def, get: v.get, set: v.set });
    rows.push({ id: '_fps', type: 'toggle', label: 'Show FPS', def: false, get: () => fpsOn, set: v => { fpsOn = !!v; saveVideo(); applyFps(); } });
    rows.push({ id: '_bat', type: 'toggle', label: 'Battery saver', hint: 'Caps at 30 FPS, lower pixel density', def: false, get: () => battery, set: v => { battery = !!v; saveVideo(); setTimeout(() => window.dispatchEvent(new Event('resize')), 0); } });
    return rows;
  }
  function allRows() { return gameRows().concat(videoRows()); }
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
      const s = h('div', 'gu-seg');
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
      const di = actionItem(card, 'Device info', '', 'Show', (b, it) => {
        let pre = it.parentNode.querySelector('.gu-pre');
        if (pre) { pre.remove(); b.textContent = 'Show'; return; }
        pre = h('pre', 'gu-pre'); pre.textContent = C.deviceInfo ? C.deviceInfo() : ''; di.after(pre); b.textContent = 'Hide';
      });
      actionItem(card, 'Delete save data', 'Cannot be undone', 'Delete', () => {
        confirmDlg({ title: 'Delete save data?', text: 'This removes your leaderboard, replay codes, name, settings and any saved game of ' + C.title + ' on this device. It cannot be undone.', ok: 'Delete', danger: true }).then(yes => {
          if (!yes) return;
          if (C.beforeWipe) C.beforeWipe();
          wipe(); location.reload();
        });
      }, 'danger');
      body.appendChild(card);
    } else if (tab === 'audio') {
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
    if (name === 'board') { const el = screens.board.querySelector('.gu-board'); el.innerHTML = ''; if (C.renderBoard) C.renderBoard(el, -1); }
  }
  function refreshMain() {
    const can = !!(C.canContinue && C.canContinue());
    const b = screens.main.querySelector('.cont'); b.disabled = !can;
  }
  GU.open = function (name) { const was = host.classList.contains('on'); show(name || 'main'); if (!was && C.onOpen) C.onOpen(); };
  GU.close = function () { if (!host.classList.contains('on')) return; host.classList.remove('on'); cur = null; if (C.onClose) C.onClose(); };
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
    m.querySelector('[data-a=join]').title = m.querySelector('[data-a=host]').title = 'Multiplayer is coming soon';
    // settings
    const s = h('div', 'gu-scr');
    s.innerHTML = '<div class="gu-hd"><button type="button" class="gu-back" aria-label="Back">' + IC.back + '</button><h2>Settings</h2></div><div class="gu-tabs"></div><div class="gu-body"></div><div class="gu-ft"><button type="button" class="reset">Reset</button><button type="button" class="save">Save</button></div>';
    const tabs = s.querySelector('.gu-tabs');
    for (const [id, name, ic] of TABS) {
      const t = h('button', 'gu-tab' + (id === 'audio' ? ' dim' : ''), ic + '<span>' + name + '</span>'); t.type = 'button'; t.dataset.t = id;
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
  GU.quality = () => videoQ;
  // audio helper for games that get sound: GU.audio() -> {master, music, sfx, mute, vol(bus)}; vol('music'|'sfx') = effective volume 0..1 (A2)
  GU.audio = () => { const a = readJSON('play.audio', AUDIO_DEF); a.vol = bus => a.mute ? 0 : a.master * (bus === 'music' ? a.music : a.sfx); return a; };

  GU.init = function (cfg) {
    C = cfg;
    if (!C.keyPrefix) throw new Error('GameUI: keyPrefix is required');
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    loadVideo();
    build(); if (fpsOn) applyFps();
    // behind the play-server hub, Quit goes back to the hub ("../"); on any other host there is no hub and Quit shows a goodbye screen
    try { fetch('../api/games', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => { hubOk = !!j; }).catch(() => {}); } catch (e) {}
  };
  root.GameUI = GU;
})(window);
