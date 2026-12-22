'use strict';
// ---- the story, in HTML (S16): name plate, two stand-ins, typewriter text, auto / log / skip ------------------
//   The state lives in js/engine/story.js (G.story); this only shows it and passes taps back.
const stEl = ui$('story');
const stV = { key: -1, L: null, R: null, ch: -1, over: false, hold: 0, fasting: false };
uiScreen('story', stEl, {
  blocking: false,
  open() {
    stV.key = -1; stV.L = stV.R = null; stV.ch = -1;
    ui$('stL').innerHTML = ''; ui$('stR').innerHTML = '';
    ui$('stL').className = 'stStand L'; ui$('stR').className = 'stStand R';
    stOverlay(null);
    ui$('stAuto').classList.toggle('on', !!(G.story && G.story.auto));
  },
  close() { stOverlay(null); storyFast(false); },
});
const stWho = id => (id && CAST[id]) || null;
function stStand(side, id, who) {
  const el = ui$(side === 'L' ? 'stL' : 'stR');
  if (stV[side] !== id) {
    stV[side] = id;
    el.innerHTML = '';
    el.classList.remove('in');
    if (id) { el.appendChild(uiPortrait(id, 440, true)); void el.offsetWidth; el.classList.add('in'); }
  }
  const lit = id && id === storyLook(who);
  el.classList.toggle('dim', !!id && !lit);
  el.classList.toggle('talk', !!lit);
}
function stLine() {
  const S = G.story, [who, txt] = S.lines[S.i], C = stWho(who), sys = who === 'sys';
  stEl.classList.toggle('sys', sys);
  const sysEl = ui$('stSys');
  if (sys) { sysEl.textContent = txt; sysEl.classList.remove('on'); void sysEl.offsetWidth; sysEl.classList.add('on'); }
  else sysEl.classList.remove('on');
  const nm = ui$('stName'), box = ui$('stBox');
  const right = !!who && storyLook(who) !== 'ashi' && S.right === storyLook(who);
  nm.className = 'stName' + (right ? ' R' : '') + (C && C.voice ? ' voice' : '');
  nm.textContent = sys || !C ? '' : C.name;
  nm.style.setProperty('--c', C ? C.color : '');
  box.className = 'stBox' + (!who ? ' narr' : '') + (C && C.voice ? ' voiceL' : '');
  stStand('L', S.left, who); stStand('R', S.right, who);
  ui$('stProg').textContent = (S.i + 1) + '／' + S.lines.length;
  ui$('stTitle').innerHTML = '<b>' + (typeof nodeLabel === 'function' ? nodeLabel(S.N) : uiEsc(S.N.label)) + '</b>' + uiEsc(S.N.name);
}
uiTicks.push(() => {
  const S = G && G.story;
  if (!S || !DD.UI.isOpen('story')) return;
  if (stV.key !== S.i) { stV.key = S.i; stV.ch = -1; stLine(); }
  const txt = S.lines[S.i][1], n = Math.floor(S.ch);
  if (n !== stV.ch) {
    stV.ch = n;
    if (S.lines[S.i][0] === 'sys') ui$('stText').textContent = '';
    else ui$('stText').textContent = txt.slice(0, n);
  }
  ui$('stNext').classList.toggle('on', n >= txt.length);
});
// Overlays inside the story (the log, "skip this?"): the story waits while one is up.
function stOverlay(which) {
  ui$('stLogWrap').classList.toggle('on', which === 'log');
  ui$('stAsk').classList.toggle('on', which === 'ask');
  const was = stV.over;
  stV.over = !!which;
  if (stV.over && !was) paused = true;
  else if (!stV.over && was && !uiBlocked()) { paused = false; last = performance.now(); }
}
// Tap: finish the line or go on. Hold: fast-forward until you let go.
stEl.addEventListener('pointerdown', e => {
  if (stV.over || e.target.closest('button')) return;
  clearTimeout(stV.hold);
  stV.fasting = false;
  stV.hold = setTimeout(() => { stV.fasting = true; storyFast(true); }, 420);
});
const stUp = e => {
  clearTimeout(stV.hold);
  if (stV.fasting) { stV.fasting = false; storyFast(false); return; }
  if (e && e.type === 'pointerup' && !stV.over && !e.target.closest('button') && G.story) storyNext();
};
stEl.addEventListener('pointerup', stUp);
stEl.addEventListener('pointercancel', () => { clearTimeout(stV.hold); stV.fasting = false; storyFast(false); });
stEl.addEventListener('pointerleave', () => { clearTimeout(stV.hold); if (stV.fasting) { stV.fasting = false; storyFast(false); } });
document.addEventListener('keydown', e => {
  if (!DD.UI.isOpen('story') || stV.over || uiBlocked()) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); storyNext(); }
});
uiOn('stAuto', () => { storyAuto(); ui$('stAuto').classList.toggle('on', !!(G.story && G.story.auto)); });
uiOn('stLog', () => {
  const S = G.story;
  if (!S) return;
  ui$('stLogList').innerHTML = S.log.map(([who, t]) => {
    const C = stWho(who);
    if (who === 'sys') return '<div class="lg s"><p>' + uiEsc(t) + '</p></div>';
    return '<div class="lg' + (!who ? ' n' : '') + '"' + (C ? ' style="--c:' + C.color + '"' : '') + '>' + (C ? '<b>' + uiEsc(C.name) + '</b>' : '') + '<p>' + uiEsc(t) + '</p></div>';
  }).join('');
  stOverlay('log');
  const L = ui$('stLogList'); L.scrollTop = L.scrollHeight;
}, 'ui_open');
ui$('stLogBack').innerHTML = uiIcon('back');
uiOn('stLogBack', () => stOverlay(null), 'ui_back');
uiOn('stSkip', () => {
  const S = G.story;
  if (!S) return;
  const sum = S.N.sum && S.N.sum[S.part];
  ui$('stAskSum').textContent = sum ? '這段在講：' + sum : '這一段的劇情會直接跳過。';
  stOverlay('ask');
}, 'ui_open');
uiOn('stAskNo', () => stOverlay(null), 'ui_back');
uiOn('stAskYes', () => { stOverlay(null); if (G.story) endStory(); }, 'ui_confirm');
// The menu in the story (sound, the rules, back to the street): the same pause sheet as everywhere.
ui$('stMenu').innerHTML = uiIcon('gear');
uiOn('stMenu', () => DD.UI.open('settings'), 'ui_open');
// Back / Esc in the story: close the log or the skip card first; otherwise the pause sheet (world-core.js).
UI_BACK.story = () => { if (!stV.over) return false; DD.sfx('ui_back'); stOverlay(null); return true; };
// ---- a few lines between waves (N.mid = { waveIndex: lines }), e.g. the wall coming down in 1-4 ----------------
//   The fight is paused while they show; a tap goes on. If the fight engine shows N.mid itself one day, it sets
//   DD.flowMid = true and this steps aside.
const stMidEl = document.createElement('div');
stMidEl.id = 'stMid'; stMidEl.className = 'scr ui';
stMidEl.innerHTML = '<div class="stMidDim"></div><div class="frame"><div class="stMidBox" id="stMidBox"><div class="stName" id="stMidName"></div>' +
  '<p class="stText" id="stMidText"></p><span class="stNext on"></span></div></div>';
document.body.appendChild(stMidEl);
const stMid = { lines: [], i: 0, battle: null, wave: -1, want: null };
function stMidShow() {
  const [who, txt] = stMid.lines[stMid.i], C = stWho(who);
  const nm = ui$('stMidName');
  nm.textContent = C ? C.name : ''; nm.style.setProperty('--c', C ? C.color : '');
  ui$('stMidBox').className = 'stMidBox' + (!who ? ' narr' : '');
  ui$('stMidText').textContent = txt;
}
uiScreen('storymid', stMidEl, {
  open(o) { stMid.lines = o.lines; stMid.i = 0; stMidShow(); },
});
stMidEl.addEventListener('click', e => {
  e.stopPropagation();
  DD.sfx('ui_tap');
  if (++stMid.i < stMid.lines.length) stMidShow(); else DD.UI.close('storymid');
});
// The fight says when a wave starts ('wave:start'); the lines wait until the wave has made its entrance: everyone
// has dropped into place and the banner (頭目出現) has had its moment. Then they show, before anyone acts.
DD.bus.on('wave:start', d => {
  if (DD.flowMid || !d) return;
  const N = d.node || (G && G.run && G.run.node), lines = N && N.mid && N.mid[d.wave];
  if (!lines || !lines.length) return;
  if (stMid.battle === d.battle && stMid.wave === d.wave) return;   // once per wave of this fight
  stMid.want = { battle: d.battle, wave: d.wave, lines };
});
const stMidLanded = () => G.enemies.every(e => e.dead || Math.abs(e.y - e.ty) < 3);
uiTicks.push(() => {
  const w = stMid.want;
  if (!w) return;
  if (DD.flowMid || !G || !G.battle || G.battle !== w.battle || G.wave !== w.wave) { stMid.want = null; return; }   // the fight moved on
  if (paused || uiBlocked() || ptr || G.act || G.def || G.ult || G.ultArmed || (G.state !== 'run' && G.state !== 'aim')) return;
  if (!G.enemies.some(e => !e.dead)) { stMid.want = null; return; }
  if (!stMidLanded() || (G.banner && G.banner.t < G.banner.dur - 0.2)) return;
  stMid.want = null; stMid.battle = w.battle; stMid.wave = w.wave;
  DD.UI.open('storymid', { lines: w.lines });
});
