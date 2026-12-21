'use strict';
// ---- F：事件 → 音效 ---------------------------------------------------------------------------------------
// 聽 DD.bus 的戰鬥事件（build_contract §4），叫 DD.sfx(名字)（名字見 §5）。介面的 ui:open／ui:close 只在畫面完全沒出聲時補一聲。
// 引擎還沒發的事件，由特效那邊偵測到的 fx:* 事件代替；B0 的正式事件一出現，就自動改聽正式的，不會響兩次。
// 環境音：據點下雨（amb_rain），在建築物裡的關卡是大廳（amb_lobby）；關卡資料寫了 amb 就照它的。
(function () {
const seen = {};
const play = (n, o) => { try { DD.sfx(n, o); } catch (e) { /* audio is optional */ } };
const on = (n, f) => DD.bus.on(n, d => { seen[n] = true; try { f(d || {}); } catch (e) { console.error('[sfx ' + n + ']', e); } });
const fb = (n, f) => DD.bus.on(n, d => { try { f(d || {}); } catch (e) { console.error('[sfx ' + n + ']', e); } });

// what each attack scene sounds like when it lands
const STYLE = { dash: 'punch', punch: 'punch', slam: 'punch', fist: 'punch', kick: 'punch',
  slash: 'slash', blades: 'slash', gust: 'slash', tornado: 'slash', cut: 'slash', blade: 'slash',
  claw: 'claw', scratch: 'claw', bite: 'claw',
  spike: 'pierce', pierce: 'pierce', needle: 'pierce', chain: 'pierce', stab: 'pierce', shot: 'pierce',
  shards: 'hit_light', vines: 'hit_light', burst: 'hit_light', crack: 'hit_light' };
FX.sfxStyle = STYLE;                                 // 新招式可以補：FX.sfxStyle.myStyle = 'claw'
let lastHit = 0;
function strikeSound(style, big) {
  const now = performance.now();
  if (now - lastHit < 45) return;                     // several targets hit in the same instant: one sound
  lastHit = now;
  play(STYLE[style] || 'hit_light');
  if (big) play('hit_heavy');
}
const RESOLVE = { dodge: 'dodge', block: 'block', hit: 'hit_heavy', miss: 'whoosh', late: 'hit_light' };

// ---- the contract's events ----
on('strike', d => strikeSound(d.style, d.big));
on('move', d => { if ((d.tier | 0) < 3) play('whoosh'); });
on('ult:start', () => play('ult_charge'));
on('enemy:tele', d => play(d.kind === 'all' ? 'alarm' : 'enemy_tele'));
on('enemy:resolve', d => play(RESOLVE[d.result] || 'hit_light'));
on('status', d => {
  if (d.op === 'add') play(d.kind === 'shield' ? 'shield_up' : d.kind === 'heal' || d.kind === 'regen' ? 'heal' : d.side === 'us' && /buff|up|lamp/.test(d.kind || '') ? 'heal' : 'debuff');
  else if (d.op === 'tick') { if (d.kind === 'bleed') play('bleed_tick'); else if (d.kind === 'burn') play('burn_tick'); }
});
on('shield', () => play('shield_up'));
on('push', () => play('push_back'));
on('shield:spend', () => play('block'));
on('heal', () => play('heal'));
on('ko', () => play('ko'));
on('wave', d => { const boss = (d.enemies || []).some(e => e && e.T && e.T.boss); play(boss ? 'enemy_roar' : 'zombie_groan'); });

// ---- winning and losing: one sound at a time ----
// 打贏的號角跟著「打完最後一下」那一刻（下面每格偵測），不跟結算卡一起響：結算卡自己放 photo_develop。
// 打輸：結算卡自己先放一聲短的，defeat 等它放完才接上。
let wonRun = null;
const sungFor = () => !!wonRun && typeof G !== 'undefined' && !!G && G.run === wonRun;
DD.bus.on('node:end', d => {
  const card = DD.UI && DD.UI.has && DD.UI.has('result');
  if (d && d.won) { if (!sungFor() && !card) play('victory'); return; }
  if (card) setTimeout(() => play('defeat'), 180); else play('defeat');
});

// ---- screens ----
// 開關畫面的聲音由開它的人放（按鈕、或畫面自己的 open()）。這裡只替「完全沒出聲就開／關」的畫面補一聲，
// 而且據點 HUD、劇情、標題、結算卡永遠不補（它們是跟著流程自己開關的）。
const UI_QUIET = { hub: 1, story: 1, title: 1, result: 1 };
let sndAt = -1e9, sndN = 0;
const rawSfx = DD.sfx;
const notedSfx = function (n, o) { sndAt = performance.now(); sndN++; return rawSfx.apply(this, arguments); };
DD.sfx = notedSfx;                                   // 只記一下「剛剛有沒有聲音」，照樣交給音效庫
function uiStandIn(name) {
  return e => {
    if (!e || !e.name || UI_QUIET[e.name] || DD.sfx !== notedSfx) return;
    if (performance.now() - sndAt < 300) return;      // 按鈕或畫面已經出過聲
    const n0 = sndN;
    Promise.resolve().then(() => { if (sndN === n0) play(name); });   // 開完馬上出聲的也算
  };
}
DD.bus.on('ui:open', uiStandIn('ui_open'));
DD.bus.on('ui:close', uiStandIn('ui_close'));

// ---- stand-ins until the engine sends the events above ----
fb('fx:strike', d => { if (!seen.strike) strikeSound(d.style, d.big || (d.ult && d.last)); });
fb('fx:act', d => {
  if (d.kind === 'ult') { if (!seen['ult:start']) play('ult_charge'); }
  else if (!seen.move) play('whoosh');
});
fb('fx:tele', d => { if (!seen['enemy:tele']) play(d.kind === 'all' ? 'alarm' : 'enemy_tele'); });
fb('fx:resolve', d => { if (!seen['enemy:resolve']) play(RESOLVE[d.result] || 'hit_light'); });
fb('fx:ko', () => { if (!seen.ko) play('ko'); });
fb('fx:link', () => play('link'));
fb('fx:linkFull', () => play('entry_full'));

// ---- watching for new waves and the ambience, once per frame ----
let wB = null, wI = null, amb;
function wantAmb() {
  if (typeof G === 'undefined' || !G) return null;
  if (G.state === 'hub') return 'amb_rain';
  const N = G.run && G.run.node;
  if (!N) return amb === undefined ? null : amb;
  if (N.amb !== undefined) return N.amb;
  if (N.scene && N.scene.amb !== undefined) return N.scene.amb;
  if (N.indoor || /^p-/.test(N.id || '') || N.id === 'c1-4') return 'amb_lobby';   // 序章在避難的大樓裡；1-4 是大樓門口
  return 'amb_rain';
}
FX.ambFor = wantAmb;
FX.onUpdate.push(() => {
  if (typeof G === 'undefined' || !G) return;
  const b = G.battle && G.enemies && G.enemies.some(e => !e.dead) ? G.battle : null, i = b ? G.wave : null;   // a new wave came in
  if (b !== wB || i !== wI) {
    if (b && !seen.wave) play(G.enemies.some(e => e.T && e.T.boss) ? 'enemy_roar' : 'zombie_groan');
    wB = b; wI = i;
  }
  if (G.battle && G.run && G.run.won && G.run !== wonRun) { wonRun = G.run; play('victory'); }   // the fight was just won
  const w = wantAmb();
  if (w !== amb && DD.audio && typeof DD.audio.ambience === 'function') { amb = w; try { DD.audio.ambience(w); } catch (e) { /* ignore */ } }
});
})();
