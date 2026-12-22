'use strict';
// New-player tutorial: one short sentence the first time each thing comes up (S14). It can be skipped,
// never comes back once done, and every card can be seen again from the settings.
const TUT_KEY = 'dragduel.tutorialDone';
//   on: the first cards (TUT_CORE) may still show.  later: the cards that come with later photos may show
//   (off only when the player chose to skip the tutorial).  seen: which cards came up, kept in the save.
const tut = { on: true, later: !DD.Save.get('tutSkip', false), seen: Object.assign({}, DD.Save.get('tutSeen', null) || {}) };
try { tut.on = localStorage.getItem(TUT_KEY) !== '1'; } catch (_) { /* storage blocked: show it */ }
const tutMark = k => { tut.seen[k] = true; DD.Save.set('tutSeen', tut.seen); };
const teach = str => (tut.on ? str : '');
// [title, one sentence]. TUT_CORE are the ones the first fights teach; the rest come up later (or from the settings).
const TUT = {
  hub: ['據點', '這裡不會打起來。想出門，點「出門」或街上的舊鐘錶行。'],
  link: ['進場技', '一筆劃過三個泡泡，進場技全連。'],
  bar: ['跑條', '誰先跑到線，誰就出手。敵人只打站在前面的那位。'],
  aim: ['點和拉', '點敵人是普攻；往後拉再放開，是技能。'],
  pull: ['拉短拉長', '往後拉得短、拉得長，放出來的招不一樣。拉著的時候，看旁邊寫的是哪一招。'],
  def: ['閃和擋', '敵人打過來，把球拖進「閃」或「擋」。'],
  ult: ['大招', '能量滿了，點那一列，隨時可以插進大招。'],
  rule: ['場地規則', '每張照片有自己的規則。左上角看得到。'],
  files: ['檔案', '每顯影一張照片，就多一片檔案。'],
  board: ['委託板', '住戶有事會貼在這裡。每天早上換新的。'],
  team: ['編隊', '現在有四個人了。挑三個出門；阿拾沒被挑到，就站後面壓陣。'],
  anchor: ['壓陣', '阿拾在後面守著，點亮的節點照樣有效。'],
  dial: ['天賦盤', '每一對只能撥向一邊。點數最多 6 點。'],
  heal: ['補一下', '晴哥補過的人，下一下會比較痛。'],
  mi: ['蜜姊', '蜜姊平靜時不集能量，掉血才開始集。'],
  pushbar: ['排後面', '晴哥的大招在跑條上往左拖，趁敵人起手的時候放。'],
  lamp: ['小夜燈', '小夜燈亮著，大家都會回血，牠也會。要不要先打破，你決定。'],
  zhong: ['老鍾', '被誰打，就記在誰頭上。長拉，把帳打回去。'],
  bleed: ['流血', '流血的人，每輪到他出手就先掉一點血，過幾輪自己會停。'],
};
// The later cards (heal, mi, pushbar, lamp, zhong, bleed) come from the fight itself now: a kit calls B.teach(k) the
// first time the thing happens, and combat.js opens the card at a quiet moment. Nothing is tied to a photo here any
// more (a photo-tied card jumped up as the fight opened, before anything had happened).
const TUT_LATER = [];
// The prologue teaches one thing at a time: 序-1 (阿拾 alone) only 點和拉 and 閃擋; the three-member cards (進場技
// 全連, 跑條 and who stands in front) wait for 序-3, the first fight with three (序章劇本「第一場三人戰怎麼教」).
const TUT_CORE = ['hub', 'link', 'bar', 'aim', 'pull', 'def', 'ult'];
const tutTrio = () => !!(G && G.party && G.party.length >= 3);
// Does the member up now have two different pulls? (序-1's 阿拾 has one move on both: no 「拉短拉長」 card yet)
const tutTwoPulls = m => !!(m && m.P && m.P.s1 && m.P.s2 && m.P.s1.name !== m.P.s2.name && !(m.ks && m.ks.lite));
const tutEl = document.getElementById('tut');
let tutPreview = false;
DD.UI.register('tutorial', {
  el: tutEl,
  open(o) {
    const k = o.k, n = TUT_CORE.indexOf(k);
    tutPreview = !!o.preview;
    document.getElementById('tutCount').textContent = tutPreview ? '教學' : n >= 0 ? '新手教學　' + TUT_CORE.filter(q => tut.seen[q]).length + '／' + TUT_CORE.length : '新手教學';
    document.getElementById('tutTitle').textContent = TUT[k][0];
    document.getElementById('tutText').textContent = TUT[k][1];
    document.getElementById('tutSkip').style.display = tutPreview || o.later ? 'none' : '';
    tutHubSpot = k === 'hub' && !tutPreview;
    tutSpot(tutHubSpot);
    if (tutHubSpot) [80, 400].forEach(ms => setTimeout(() => { if (tutHubSpot && DD.UI.isOpen('tutorial')) tutSpot(true); }, ms));   // once the HUD has settled
    DD.sfx('ui_open');
  },
  close() { tutHubSpot = false; tutSpot(false); },
});
// The album card lights up where to tap: the dim gets holes over 「出門」 and the clock shop's tag, with a
// slow amber ring breathing round each (S14).
let tutHubSpot = false;                          // the street (HUD and tags) stays visible under this one card
function tutSpot(on) {
  const dim = tutEl.querySelector('.tutDim');
  tutEl.querySelectorAll('.tutRing').forEach(e => e.remove());
  if (!on) { dim.innerHTML = ''; dim.classList.remove('spot'); return; }
  const holes = [], go = document.getElementById('hudGo');
  const add = (x, y, w, h) => { if (w > 4 && h > 4) holes.push({ x: x - 10, y: y - 10, w: w + 20, h: h + 20 }); };
  if (go && go.offsetParent) { const b = go.getBoundingClientRect(); add(b.left, b.top, b.width, b.height); }
  try {
    const t = typeof hubTags === 'function' && hubTags().find(q => q.id === 'shop');
    if (t) { const a = toScreen(t.r.x, t.r.y), b = toScreen(t.r.x + t.r.w, t.r.y + t.r.h); add(a.x, a.y, b.x - a.x, b.y - a.y); }
  } catch (_) { /* the button is enough */ }
  if (!holes.length) return;
  const W0 = window.innerWidth, H0 = window.innerHeight;
  dim.classList.add('spot');
  dim.innerHTML = '<svg width="100%" height="100%" viewBox="0 0 ' + W0 + ' ' + H0 + '" preserveAspectRatio="none" aria-hidden="true"><defs><mask id="tutMask">' +
    '<rect width="' + W0 + '" height="' + H0 + '" fill="#fff"/>' + holes.map(q => '<rect x="' + q.x + '" y="' + q.y + '" width="' + q.w + '" height="' + q.h + '" rx="12" fill="#000"/>').join('') +
    '</mask></defs><rect width="' + W0 + '" height="' + H0 + '" fill="rgba(8,11,13,.66)" mask="url(#tutMask)"/></svg>';
  for (const q of holes) {
    const r = document.createElement('i');
    r.className = 'tutRing';
    Object.assign(r.style, { left: q.x + 'px', top: q.y + 'px', width: q.w + 'px', height: q.h + 'px' });
    tutEl.insertBefore(r, dim.nextSibling);
  }
}
// Show card k the first time (returns true if it opened).
function tutStep(k) {
  if (!tut.on || tut.seen[k] || paused || !TUT[k]) return false;
  tutMark(k);
  DD.UI.open('tutorial', { k });
  return true;
}
// A later card outside the fight (編隊、委託板、檔案): once per save, over the screen it explains, unless the player
// chose to skip the tutorial. (It doesn't wait for the first cards: those are long done by the time these come up.)
function tutOnce(k) {
  if (!tut.later || tut.seen[k] || !TUT[k]) return false;
  tutMark(k);
  DD.UI.open('tutorial', { k, later: true });
  return true;
}
// The screen `name` was just opened: its card goes on top a moment later (so the screen is there under it).
// Only when the player's own tap opened it, called from inside that tap (a screen opened from code gets no card).
function tutOver(name, k) {
  if (!tut.later || tut.seen[k] || !(typeof uiByTap === 'function' && uiByTap())) return;
  setTimeout(() => { if (DD.UI.top() === name) tutOnce(k); }, 280);
}
function tutLater() {
  if (!tut.later || paused || !G.run) return false;
  const id = G.run.node && G.run.node.id, who = m => m.id || (m.P && m.P.id);
  for (const [k, node, mate] of TUT_LATER) {
    if (tut.seen[k]) continue;
    if ((node && node === id) || (mate && G.party.some(m => who(m) === mate))) { tutMark(k); DD.UI.open('tutorial', { k, later: true }); return true; }
  }
  return false;
}
function tutCheck() {
  const st = G.state;
  // the album card: the first time on the street for real (after the prologue), not right after leaving the album
  if (st === 'hub') return !uiBlocked() && cleared.has('p-3') && !DD.UI.isOpen('album') && tutStep('hub');
  if (st === 'intro') return G.intro.phase === 'link' && tutTrio() && tutStep('link');
  if (st === 'run' && G.battle) {
    if (!tut.seen.bar && tutTrio()) return tutStep('bar');
    if (G.battle.rule && !tut.seen.rule) return tutStep('rule');
    if (tutLater()) return true;
  }
  if (st === 'aim' && G.battle && !G.ultArmed) {
    if (!tut.seen.aim) return tutStep('aim');
    if (!tut.seen.pull && tutTwoPulls(typeof member === 'function' ? member() : null)) return tutStep('pull');
    if (G.party.some(m => !m.dead && m.en >= ENERGY_MAX && !(m.ks && m.ks.lite))) return tutStep('ult');
  }
  if (st === 'enemy' && G.def && G.def.phase === 'tele') return tutStep('def');
  return false;
}
// The first cards are done (or skipped: skip turns the later ones off too).
function endTut(skip) {
  tut.on = false;
  if (skip) { tut.later = false; DD.Save.set('tutSkip', true); }
  try { localStorage.setItem(TUT_KEY, '1'); } catch (_) { /* fine */ }
}
// From the settings: start the cards over, or look at one now.
function tutReplay() {
  tut.on = true; tut.later = true; tut.seen = {};
  DD.Save.set('tutSeen', {}); DD.Save.set('tutSkip', false);
  try { localStorage.removeItem(TUT_KEY); } catch (_) { /* fine */ }
}
function tutShow(k) { DD.UI.open('tutorial', { k, preview: true }); }
document.getElementById('tutOk').onclick = () => {
  DD.sfx('ui_confirm');
  DD.UI.close('tutorial');
  if (!tutPreview && TUT_CORE.every(q => tut.seen[q])) endTut();
};
document.getElementById('tutSkip').onclick = () => { DD.sfx('ui_back'); DD.UI.close('tutorial'); endTut(true); };
