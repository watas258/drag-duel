'use strict';
// ---- M2 screens: shared helpers (icons, portraits, the system card, the little line, the blackout flash) --------
const ui$ = id => document.getElementById(id);
const uiEsc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Line icons, 48×48, 2u round strokes (no emoji anywhere).
const UI_ICONS = {
  back: '<path d="M28 12L16 24l12 12"/>',
  close: '<path d="M14 14l20 20M34 14L14 34"/>',
  prev: '<path d="M28 12L16 24l12 12"/>',
  next: '<path d="M20 12l12 12-12 12"/>',
  menu: '<path d="M18 14v20M30 14v20"/>',
  gear: '<path d="M10 14h28M10 24h28M10 34h28"/><circle cx="18" cy="14" r="4" fill="#0B0F12"/><circle cx="31" cy="24" r="4" fill="#0B0F12"/><circle cx="21" cy="34" r="4" fill="#0B0F12"/>',
  phone: '<rect x="14" y="6" width="20" height="36" rx="3.5"/><path d="M21 37h6"/><path d="M27 6l3 5-3 2 2 4"/>',
  album: '<path d="M10 10h22a4 4 0 0 1 4 4v24H14a4 4 0 0 1-4-4z"/><path d="M10 34a4 4 0 0 1 4-4h22"/><path d="M16 15h13v10H16z"/><path d="M17 23l4-4 3 3 2-2 3 3"/>',
  roster: '<circle cx="24" cy="17" r="7"/><path d="M11 40c1.5-8 6.5-12 13-12s11.5 4 13 12"/>',
  team: '<circle cx="15" cy="19" r="5"/><circle cx="33" cy="19" r="5"/><circle cx="24" cy="15" r="5.5"/><path d="M6 37c1-5.5 4.5-8.5 9-8.5M42 37c-1-5.5-4.5-8.5-9-8.5M14 39c1.2-6.5 5-10 10-10s8.8 3.5 10 10"/>',
  tasks: '<path d="M12 8h20l4 4v28H12z"/><path d="M18 18h12M18 24h12M18 30h8"/><circle cx="24" cy="8" r="2.5"/>',
  bag: '<path d="M9 18h30v20a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3z"/><path d="M9 18l4-8h22l4 8"/><path d="M17 26h14"/><path d="M19 10v8M29 10v8"/>',
  files: '<path d="M8 14h32v24H8z"/><path d="M8 22h32"/><path d="M20 18h8"/><path d="M14 30h20"/>',
  lock: '<rect x="13" y="22" width="22" height="17" rx="2"/><path d="M17 22v-5a7 7 0 0 1 14 0v5"/><path d="M24 29v4"/>',
  check: '<path d="M12 25l8 8 16-17"/>',
  clock: '<circle cx="24" cy="24" r="15"/><path d="M24 15v9l6 3"/>',
};
function uiIcon(name, cls) { return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 48 48" aria-hidden="true">' + (UI_ICONS[name] || '') + '</svg>'; }
function uiItemIcon(id) { const I = DD.data.items[id]; return '<svg class="ico item" viewBox="0 0 48 48" aria-hidden="true">' + (I && I.icon || UI_ICONS.bag) + '</svg>'; }
const uiItemName = id => (DD.data.items[id] && DD.data.items[id].name) || id;
// Who is who: the story's cast first, then M1's roster data.
const UI_ABBR = { ashi: '拾', mi: '蜜', qing: '晴', zhong: '鍾', qi: '齊', ye: '夜', nian: '念', rock: '岩', wind: '風', thorn: '棘' };
function uiWho(id) {
  const C = CAST[id] || {}, M = (DD.data.meta && DD.data.meta[id]) || {}, P = (typeof PARTY !== 'undefined' && PARTY.find(p => p.id === id)) || {};
  return { id, name: M.name || C.name || P.name || id, color: C.color || M.color || P.color || '#A9A291', ears: C.ears || P.ears || 'round', helmet: !!C.helmet };
}
function uiAvatar(id, cls) {
  const w = uiWho(id);
  return '<span class="ava' + (cls ? ' ' + cls : '') + '" style="--c:' + w.color + '">' + uiEsc(UI_ABBR[id] || w.name.slice(-1)) + '</span>';
}
// A stand-in for a character: DD.portrait(id) if someone drew one, else a silhouette in their colour.
let uiSilN = 0;
function uiSilhouette(id) {
  const w = uiWho(id), g = 'uiSil' + (++uiSilN), c = w.color;
  let ears = '';
  if (w.ears === 'round') ears = '<circle cx="58" cy="54" r="21"/><circle cx="142" cy="54" r="21"/>';
  else if (w.ears === 'pointy') ears = '<path d="M60 70L66 14 94 52Z"/><path d="M140 70L134 14 106 52Z"/>';
  else if (w.ears === 'flop') ears = '<ellipse cx="50" cy="108" rx="17" ry="38" transform="rotate(14 50 108)"/><ellipse cx="150" cy="108" rx="17" ry="38" transform="rotate(-14 150 108)"/>';
  const helmet = w.helmet ? '<path d="M44 86a56 56 0 0 1 112 0z" fill="' + c + '" fill-opacity=".55"/><path d="M50 84h100" stroke="#0B0F12" stroke-opacity=".5" stroke-width="7"/>' : '';
  return '<svg class="sil" viewBox="0 0 200 300" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><defs>' +
    '<linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c + '" stop-opacity=".92"/>' +
    '<stop offset=".62" stop-color="' + c + '" stop-opacity=".38"/><stop offset="1" stop-color="#0B0F12" stop-opacity="0"/></linearGradient>' +
    '<radialGradient id="' + g + 'h" cx=".5" cy=".38" r=".6"><stop offset="0" stop-color="' + c + '" stop-opacity=".35"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient></defs>' +
    '<ellipse cx="100" cy="150" rx="100" ry="150" fill="url(#' + g + 'h)"/>' +
    '<g fill="url(#' + g + ')" stroke="' + c + '" stroke-opacity=".55" stroke-width="2">' + ears +
    '<path d="M16 300C18 222 54 178 100 176s82 46 84 124Z"/><circle cx="100" cy="100" r="54"/></g>' + helmet + '</svg>';
}
// one logical pixel in CSS px (the same as --u)
const uiLand = () => innerWidth > innerHeight * 1.05;
const uiU = () => uiLand() ? Math.min(innerWidth / 1280, innerHeight / 720) : Math.min(innerWidth / 720, innerHeight / 1280);
function uiPortrait(id, size, seen) {                // seen: in the story they're right there, so never a shadow
  if (CAST[id] && CAST[id].look) id = CAST[id].look;   // 「？？？」「主委」 still look like who they are
  if (typeof DD.portrait === 'function' && (!CAST[id] || !CAST[id].voice)) {
    try {
      const r = DD.portrait(id, Object.assign({ size: Math.max(96, Math.round((size || 420) * uiU())), bg: false }, seen ? { locked: false } : {}));
      if (r instanceof Element) return r;
      if (typeof r === 'string' && r) {
        const d = document.createElement('div'); d.className = 'por';
        if (r.trim()[0] === '<') d.innerHTML = r; else d.innerHTML = '<img alt="" src="' + uiEsc(r) + '">';
        return d;
      }
    } catch (e) { console.warn('[DD.portrait]', e); }
  }
  const d = document.createElement('div'); d.className = 'por'; d.innerHTML = uiSilhouette(id); return d;
}
// The system card in the middle (加入隊伍、功能開放): opens from the middle, stays 1.6 s, fades; a tap closes it.
const uiCardQ = [];
let uiCardOn = false;
function uiCard(msg) { uiCardQ.push(msg); if (!uiCardOn) uiCardNext(); }
function uiCardNext() {
  const msg = uiCardQ.shift(), box = ui$('uiCards');
  if (msg == null || !box) { uiCardOn = false; return; }
  uiCardOn = true;
  const el = document.createElement('div');
  el.className = 'syscard ui'; el.textContent = msg;
  box.appendChild(el);
  DD.sfx('ui_open');
  let done = false;
  const end = () => { if (done) return; done = true; el.classList.add('out'); setTimeout(() => { el.remove(); uiCardNext(); }, 300); };
  el.onclick = end;
  setTimeout(end, 1820);
}
// The little line at the bottom (之後開放 and the like): one sentence, no big window.
let uiToastT = 0;
function uiToast(msg) {
  const el = ui$('uiToast');
  if (!el) return;
  el.textContent = msg; el.classList.add('on');
  clearTimeout(uiToastT); uiToastT = setTimeout(() => el.classList.remove('on'), 2200);
}
// The blackout flash between big screens (標題→遊戲、據點↔相簿).
function uiFlash() { const f = ui$('uiFlash'); if (!f) return; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
// Click with a sound; a button can't fire twice in the same moment.
function uiOn(el, fn, snd) {
  if (typeof el === 'string') el = ui$(el);
  if (!el) return;
  el.onclick = e => { e.stopPropagation(); DD.sfx(snd || 'ui_tap'); fn(e); };
}
// A screen: DD.UI.register with a short fade out when it closes.
function uiScreen(name, el, def) {
  if (typeof el === 'string') el = ui$(el);
  DD.UI.register(name, Object.assign({}, def, {
    el,
    open(o) { if (el) el.classList.remove('closing'); if (def.open) def.open(o || {}); },
    close() {
      if (el && def.blocking !== false) { el.classList.add('closing'); setTimeout(() => el.classList.remove('closing'), 180); }
      if (def.close) def.close();
    },
  }));
}
// Is a screen that stops the game open? (the street HUD and the story don't count)
const UI_BLOCKING = ['title', 'album', 'node', 'settings', 'rules', 'tasks', 'phone', 'bag', 'files', 'result', 'tutorial', 'roster', 'char', 'team', 'storymid', 'credits'];
const uiBlocked = () => { const t = DD.UI.top(); return UI_BLOCKING.some(n => DD.UI.isOpen(n)) || !!(t && t !== 'hub' && t !== 'story'); };
// One small loop for every screen that follows the game (the HUD, the story, the pause button).
const uiTicks = [];
function uiTickLoop(now) { for (const f of uiTicks) { try { f(now); } catch (e) { console.error('[ui tick]', e); } } requestAnimationFrame(uiTickLoop); }
requestAnimationFrame(uiTickLoop);
// The pause button: shown while playing (the street, the story, a fight), hidden under the big screens.
uiTicks.push(() => { const g = ui$('gear'); if (g) g.classList.toggle('hide', !G || uiBlocked()); });
// The waves a photo really uses (K3 may set them in waves.js).
const uiWaves = N => (DD.data.waves && DD.data.waves[N.id]) || N.waves || null;
const uiFoeName = k => (DD.data.foes && DD.data.foes[k] && DD.data.foes[k].name) || (TYPES[k] && TYPES[k].name) || k;
const uiFoeColor = k => (DD.data.foes && DD.data.foes[k] && DD.data.foes[k].color) || (TYPES[k] && TYPES[k].color) || '#8a8478';
// ---- one "back" (S2.0): Esc on a computer, the phone's back key and the browser's back all do this --------
//   A screen may step back inside itself first: UI_BACK[name]() returns true when it did (the story's log,
//   a phone thread, the settings' confirm box). M1's screens answer through DD.cx (their own api.back()).
const UI_BACK = {};
function uiBack() {
  const t = DD.UI.top();
  if (t === 'title') return false;                                   // the title lets you leave the page
  if (t && DD.cx && DD.cx.isMine && DD.cx.isMine(t)) {
    const a = DD.cx.api(t);
    if (!(a && a.back && a.back())) DD.cx.close(t);
    return true;
  }
  if (t && UI_BACK[t] && UI_BACK[t]()) return true;
  if (t === 'result' || t === 'storymid') return true;              // these wait for their own buttons
  if (t && t !== 'hub' && t !== 'story') { DD.sfx('ui_back'); DD.UI.close(t); return true; }
  if (!G || G.state === 'over' || G.state === 'jump') return true;
  DD.UI.open('settings'); DD.sfx('ui_open');                        // the street, the story, a fight: the pause menu
  return true;
}
// Esc (char-kit.js already handled it when the top screen is M1's: then it called preventDefault).
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented || DD.UI.top() === 'title') return;
  e.preventDefault();
  uiBack();
});
// The phone's back key / the browser's back: past the title, keep one spare history entry. A back press uses it
// up, does what Esc does, and puts it back. On the title nothing is held, so back leaves the page.
let uiHist = false;
function uiHistArm() { if (uiHist) return; try { history.pushState({ dd: 1 }, ''); uiHist = true; } catch (_) { /* fine */ } }
window.addEventListener('popstate', () => {
  if (!uiHist) return;
  uiHist = false;
  if (DD.UI.top() === 'title') return;
  uiBack();
  uiHistArm();
});
DD.bus.on('ui:close', e => { if (e.name === 'title') uiHistArm(); });
// ---- what the street has open yet (meta_spec 2.0): it fills in as the story goes --------------------------
//   [the photo that opens it, the one line you get before that]
const UI_FEAT = {
  files: ['p-1', '抽屜裡還是空的。'],
  phone: ['p-3', '還沒有人傳訊息來。'],
  roster: ['c1-1', '還沒準備好。'], home: ['c1-1', '還沒準備好。'], bag: ['c1-1', '還沒有東西。'],
  team: ['c1-2', '人多了才能挑。'], tasks: ['c1-2', '上面還沒有便條。'], board: ['c1-2', '上面還沒有便條。'],
  store: [null, '老闆還沒開門。'],
};
const UI_FEAT_CARD = { roster: '租屋處開門了。', team: '可以編隊了。', board: '委託板上有便條了。' };
const uiFeat = k => { const f = UI_FEAT[k]; return !f || (f[0] != null && cleared.has(f[0])); };
function uiFeatTry(k, fn) { if (uiFeat(k)) { fn(); return true; } DD.sfx('ui_error'); uiToast(UI_FEAT[k][1]); return false; }
// A system card the first time something opens up (only for what opened while playing, not on load).
const uiFeatSeen = new Set(DD.Save.get('featSeen', null) || Object.keys(UI_FEAT_CARD).filter(uiFeat));
function uiFeatCards() {
  const fresh = Object.keys(UI_FEAT_CARD).filter(k => uiFeat(k) && !uiFeatSeen.has(k));
  if (!fresh.length) return;
  fresh.forEach(k => uiFeatSeen.add(k));
  DD.Save.set('featSeen', [...uiFeatSeen]);
  uiCard(fresh.map(k => UI_FEAT_CARD[k]).join('　'));
}
// Sound settings live with the M2 settings screen; read them once here so they apply from the start.
//   music / sfx / rain: the three bars in the settings (音樂、音效、雨聲), 0..5 each (0 = off).  buzz: vibrate.  eco: 省電.
//   An older save had one volume (vol 1..5), a mute switch and a rain on/off switch: they become the three bars.
const uiPrefs = (() => {
  const s = Object.assign({ eco: false, buzz: true }, DD.Save.get('settings', {}) || {});
  const lv = v => Math.max(0, Math.min(5, Math.round(+v || 0)));
  const base = s.mute ? 0 : lv(s.vol != null ? s.vol : 4);
  if (typeof s.music !== 'number') s.music = base;
  if (typeof s.sfx !== 'number') s.sfx = base;
  if (typeof s.rain !== 'number') s.rain = s.rain === false ? 0 : base;
  s.music = lv(s.music); s.sfx = lv(s.sfx); s.rain = lv(s.rain);
  delete s.vol; delete s.mute;
  return s;
})();
// ---- the three tracks, outside the sound library ----
//   js/fx/audio.js (GPT) has one master volume and no buses, so the split lives here, on its public calls only:
//   the loudest bar is the master; every sound plays at its own bar's share of that (play's opts.vol);
//   a bar at 0 skips its sounds. The rain / lobby bed goes through ambience(): on while 雨聲 > 0.
//   (The bed has no level of its own in the library, so a low 雨聲 bar is not quieter than the master yet:
//   if it ever grows DD.audio.setBus(track, 0..1), that is used and all of this steps aside.)
//   音樂 = the short pieces (winning, losing, a photo developing, a level, a reward); 音效 = everything else.
const UI_MUSIC = new Set(['victory', 'defeat', 'photo_develop', 'level_up', 'reward']);
const uiTrackOf = n => (/^amb_/.test(n) ? 'rain' : UI_MUSIC.has(n) ? 'music' : 'sfx');
const uiMix = { top: 1 };
if (DD.audio && DD.audio.ambience && !DD.audio.ambience.dd) {    // the rain bar sits in front of the ambience
  const rawAmb = DD.audio.ambience;
  let want = null;
  DD.audio.ambience = Object.assign(n => { want = n; rawAmb(uiPrefs.rain > 0 ? n : null); }, { dd: true, raw: rawAmb, wanted: () => want });
}
if (DD.audio && DD.audio.play && !DD.audio.play.dd) {            // and the other two in front of play
  const rawPlay = DD.audio.play;
  DD.audio.play = Object.assign((name, opts) => {
    const n = String(name || ''), tr = uiTrackOf(n);
    if (tr === 'rain') return DD.audio.ambience(n);
    if (typeof DD.audio.setBus === 'function') return rawPlay(name, opts);
    const lv = uiPrefs[tr] / 5;
    if (lv <= 0 || uiMix.top <= 0) return;
    const o = Object.assign({}, opts || {});
    o.vol = Math.max(0, Math.min(1, (o.vol == null || isNaN(+o.vol) ? 1 : +o.vol) * lv / uiMix.top));
    return rawPlay(name, o);
  }, { dd: true, raw: rawPlay, track: uiTrackOf });
}
function uiApplyPrefs() {
  const A = DD.audio;
  if (A) {
    const top = Math.max(uiPrefs.music, uiPrefs.sfx, uiPrefs.rain) / 5;
    try {
      if (typeof A.setBus === 'function') {
        A.setBus('music', uiPrefs.music / 5); A.setBus('sfx', uiPrefs.sfx / 5); A.setBus('ambience', uiPrefs.rain / 5);
        uiMix.top = 1;
        if (A.setVolume) A.setVolume(1);
        if (A.mute) A.mute(top === 0);
      } else {
        uiMix.top = top;
        if (A.setVolume) A.setVolume(top);
        if (A.mute) A.mute(top === 0);
      }
    } catch (_) { /* fine */ }
    const amb = A.ambience;
    if (amb && amb.raw) { try { amb.raw(uiPrefs.rain > 0 ? amb.wanted() : null); } catch (_) { /* fine */ } }
  }
  document.body.classList.toggle('eco', !!uiPrefs.eco);
}
// A short buzz when a hit lands on us (phones that can; the switch is in the settings).
const uiBuzz = ms => { if (uiPrefs.buzz && navigator.vibrate) { try { navigator.vibrate(ms); } catch (_) { /* fine */ } } };
DD.bus.on('fx:resolve', d => { if (d && d.result === 'hit') uiBuzz(28); });
function uiSavePrefs() { DD.Save.set('settings', uiPrefs); uiApplyPrefs(); }
uiApplyPrefs();
// Sound needs a touch before the browser lets it play. iPhone Safari only counts the end of a touch (pointerup /
// touchend / click), not pointerdown, and a phone that went to the background can come back with its sound stopped:
// so every tap asks again (unlock does nothing when the sound is already running). The first one, and the first after
// coming back, also put the three bars and the rain back where the settings say.
let uiAudioDirty = true, uiTapAt = 0;
function uiAudioTap() {
  if (DD.audio && DD.audio.unlock) { try { DD.audio.unlock(); } catch (_) { /* fine */ } }
  if (uiAudioDirty) { uiAudioDirty = false; uiApplyPrefs(); }
}
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
  document.addEventListener(ev, e => {
    if (ev !== 'pointerdown' && ev !== 'keydown') uiTapAt = performance.now();
    if (ev === 'keydown' && (e.key === 'Enter' || e.key === ' ')) uiTapAt = performance.now();
    uiAudioTap();
  }, { capture: true, passive: true });
}
// Is this screen being opened by the player's own tap, right now (not by code on the way somewhere)?
//   Inside a real tap's handler window.event is that tap; code run later (a timer, a test) has none.
//   A browser without window.event falls back to "a tap a moment ago".
const uiByTap = () => {
  if ('event' in window) { const e = window.event; return !!(e && e.isTrusted && /^(click|pointerup|touchend|keydown)$/.test(e.type)); }
  return performance.now() - uiTapAt < 600;
};
// ---- the phone goes in a pocket (another app, the screen locks): a fight pauses itself, the sound stops -----------
//   Back again, the pause sheet is waiting (「回到戰鬥」), so nothing hits you before your hand is back on the screen.
function uiHidden() {
  if (G && G.battle && G.run && G.state !== 'over' && G.state !== 'jump' && G.state !== 'hub' && !uiBlocked() && DD.UI.has('settings')) {
    try { DD.UI.open('settings'); } catch (e) { console.warn('[pause on hide]', e); }
  }
  const A = DD.audio;
  if (A) {
    try { if (A.mute) A.mute(true); } catch (_) { /* fine */ }
    try { const amb = A.ambience; if (amb && amb.raw) amb.raw(null); } catch (_) { /* fine */ }   // the rain bed stops making sounds
    try { if (A.suspend) A.suspend(); } catch (_) { /* fine */ }
  }
  uiAudioDirty = true;
}
function uiShown() {
  const A = DD.audio;
  try { if (A && A.resume) A.resume(); } catch (_) { /* fine */ }
  uiApplyPrefs();                                // volume and rain back as the settings say (the next tap unlocks again)
}
document.addEventListener('visibilitychange', () => { if (document.hidden) uiHidden(); else uiShown(); });
window.addEventListener('pagehide', uiHidden);
window.addEventListener('pageshow', e => { if (e.persisted) uiShown(); });
// ---- the HTML sits exactly on the canvas -------------------------------------------------------------------
//   The canvas is sized from innerWidth / innerHeight (layout.js). CSS 100vh on a phone browser is the height with
//   the address bar hidden, so with the bar showing the HTML would sit lower than the canvas (the pause button over
//   the action bar, sheets cut at the bottom). Write the same numbers the canvas uses as the CSS units instead.
function uiFit() {
  const iw = window.innerWidth, ih = window.innerHeight;
  if (!iw || !ih) return;
  const land = iw > ih * 1.05, FW = land ? 1280 : 720, FH = land ? 720 : 1280, u = Math.min(iw / FW, ih / FH);
  const s = document.documentElement.style, px = v => (Math.round(v * 1000) / 1000) + 'px';
  s.setProperty('--vw', iw + 'px'); s.setProperty('--vh', ih + 'px');
  s.setProperty('--u', px(u)); s.setProperty('--fw', px(FW * u)); s.setProperty('--fh', px(FH * u));
  s.setProperty('--fx', px((iw - FW * u) / 2)); s.setProperty('--fy', px((ih - FH * u) / 2));
}
uiFit();
window.addEventListener('resize', uiFit);
window.addEventListener('orientationchange', () => setTimeout(uiFit, 120));
