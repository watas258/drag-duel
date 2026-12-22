'use strict';
// ---- tasks (S06): the main quest, and three notes on the board at the street corner (new ones every morning at six)
//   Saved in DD.Profile.get().tasks = { day, picks: [ids], prog: { id: n }, claimed: [ids], bonus }
const tkEl = ui$('tasks');
let tkTab = 'board';
const tkDay = () => { const d = new Date(Date.now() - 6 * 3600e3); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
function tkState() {
  const P = DD.Profile.get();
  let T = P.tasks;
  const day = tkDay();
  if (!T || T.day !== day || !Array.isArray(T.picks)) {
    let h = 7; for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const r = seeded(h), pool = DD.World.tasks.filter(t => !t.need || cleared.has(t.need)).map(t => t.id), picks = [];
    while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    T = P.tasks = { day, picks, prog: {}, claimed: [], bonus: false };
    DD.Profile.save();
  }
  T.prog = T.prog || {}; T.claimed = T.claimed || [];
  // The board opens after 1-2. Whatever an older save counted before that is wiped once, the moment it opens:
  // the notes start at zero, so there is something to go out and do.
  if (typeof uiFeat === 'function' && uiFeat('board') && !DD.Profile.flag('m2BoardOpen')) {
    T.prog = {}; T.claimed = []; T.bonus = false;
    DD.Profile.flag('m2BoardOpen', 1);
  }
  return T;
}
// Notes only count while the board is up. A fight counts if the board was already up when it began
// (so 1-2 itself, the fight that opens the board, doesn't fill the first notes in).
let tkFightLive = null;
DD.bus.on('battle:start', () => { tkFightLive = typeof uiFeat === 'function' ? uiFeat('board') : true; });
DD.bus.on('state', e => { if (e && e.to === 'hub') tkFightLive = null; });
const tkCounting = () => (typeof uiFeat !== 'function' ? true
  : tkFightLive !== null && G && G.run && G.state !== 'hub' ? tkFightLive : uiFeat('board'));
const tkDef = id => DD.World.tasks.find(t => t.id === id);
const tkProg = (T, t) => Math.min(t.cond.n, T.prog[t.id] || 0);
// Something happened: every active note that counts it moves on.
function tasksBump(kind, n, extra) {
  if (!n || !tkCounting()) return;
  const T = tkState();
  let moved = false;
  for (const id of T.picks) {
    const t = tkDef(id);
    if (!t || T.claimed.includes(id) || t.cond.k !== kind) continue;
    if (kind === 'node' && extra !== t.cond.node) continue;
    T.prog[id] = Math.min(t.cond.n, (T.prog[id] || 0) + n);
    moved = true;
  }
  if (moved) DD.Profile.save();
}
function tasksClaimable() {
  const T = tkState();
  return T.picks.filter(id => { const t = tkDef(id); return t && !T.claimed.includes(id) && tkProg(T, t) >= t.cond.n; }).length;
}
DD.bus.on('node:end', r => {
  if (!r) return;
  const s = r.stats || {};
  if (r.won) { tasksBump('win', 1); tasksBump('node', 1, r.nodeId); }
  tasksBump('dodge', s.dodge || 0); tasksBump('block', s.block || 0); tasksBump('ult', s.ults || 0);
});
DD.bus.on('move', e => { const m = e && e.member, id = m && (m.id || (m.P && m.P.id)); if (id === 'qing' && e.tier === 2) tasksBump('boost', 1); });
DD.bus.on('char:level', e => tasksBump('lv', (e && e.gained) || 1));
// ---- drawing ----
// The main quest: the chapter you're in, each step with 「前往 ›」 (straight to that photo's card); finished
// chapters fold into one line at the bottom.
function tkMain() {
  const W = DD.World.main;
  let h = '', fold = '';
  const steps = q => {
    const cur = q.steps.find(id => !cleared.has(id));
    return '<ul class="tkSteps">' + q.steps.map(id => {
      const N = DD.Game.node(id), lb = (q.labels && q.labels[id]) || N.name, ok = cleared.has(id), open = ok || id === cur && nodeOpen(N);
      return '<li class="' + (ok ? 'ok' : id === cur ? 'cur' : '') + '"><i></i><span class="lb">' + (typeof nodeLabel === 'function' ? nodeLabel(N) : uiEsc(N.label)) + '</span>' +
        '<span class="tx">' + uiEsc(lb) + '</span>' + (open ? '<button class="tkGo" data-go="' + id + '">' + (ok ? '再看' : '前往') + '　›</button>' : '') + '</li>';
    }).join('') + '</ul>';
  };
  for (const q of W) {
    const done = q.steps.every(id => cleared.has(id)), C = CHAPTERS[q.ch];
    if (done && W.some(o => o.ch > q.ch && !o.steps.every(id => cleared.has(id)))) {   // a finished chapter, once the next one is going
      fold += '<details class="tkFold"><summary><span class="k">做完的</span>' + uiEsc(C.n + '　' + C.name) + '<b class="num">' + q.steps.length + '／' + q.steps.length + '</b></summary>' + steps(q) + '</details>';
      continue;
    }
    h += '<div class="note tkGoal paper"><i class="pin"></i><p class="k">主線　' + uiEsc(C.n) + '　' + uiEsc(C.name) + '</p><p class="g">' + uiEsc(q.goal) + '</p>' + steps(q) + '</div>';
  }
  if (cleared.has('c1-4')) h += '<p class="tkDone body-s">第二章還沒洗出來。</p>';
  return '<div class="tkMain">' + h + fold + '</div>';
}
function tkGo(id) {                              // close the list, open the album on that page, then the card
  const N = DD.Game.node(id);
  if (!N) return;
  DD.UI.close('tasks');
  openAlbum(null, id);
  setTimeout(() => { if (DD.UI.isOpen('album')) openNode(N); }, 160);
}
function tkBoard() {
  if (typeof uiFeat === 'function' && !uiFeat('board')) return '<p class="tkTop cap"><span>街角的委託板　舊鐘錶行旁邊</span></p><p class="tkEmpty body-s">上面還沒有便條。等住戶認得你們了，才會有人來貼。</p>';
  const T = tkState();
  const all = T.picks.length && T.picks.every(id => T.claimed.includes(id));
  return '<p class="tkTop cap"><span>街角的委託板　舊鐘錶行旁邊</span><span>每天早上六點換新的</span></p><div class="tkNotes">' + T.picks.map(id => {
    const t = tkDef(id); if (!t) return '';
    const p = tkProg(T, t), ok = p >= t.cond.n, got = T.claimed.includes(id);
    const gift = Object.entries(t.gift).map(([k, n]) => '<span class="rwItem" title="' + uiEsc(uiItemName(k)) + '">' + uiItemIcon(k) + '<b class="num">×' + n + '</b></span>').join('');
    return '<div class="tkNote' + (got ? ' flip' : '') + '" data-id="' + id + '"><div class="in">' +
      '<div class="note fr"><i class="pin"></i><p class="tkWho">' + uiEsc(t.who) + '</p><p class="tkSay">「' + uiEsc(t.say) + '」</p>' +
      '<div class="tkCond"><span>' + uiEsc(t.line) + '</span><span class="tkBar"><i style="width:' + Math.round(p / t.cond.n * 100) + '%"></i></span><span class="num">' + p + '／' + t.cond.n + '</span></div>' +
      '<div class="tkFoot"><div class="tkGift">' + gift + '</div><button class="tkClaim" data-c="' + id + '"' + (ok && !got ? '' : ' disabled') + '>' + (ok ? '收下' : '還沒好') + '</button></div></div>' +
      '<div class="note bk"><i class="pin"></i><p>「' + uiEsc(t.back) + '」</p><small>— ' + uiEsc(t.who) + '　便條的背面</small></div>' +
      '</div></div>';
  }).join('') + '</div>' +
    '<p class="tkBonus' + (all ? ' ok' : '') + '">' + (all ? '今天的份做完了。' + (T.bonus ? '（舊照片收到了）' : '') : '三張都做完：' + uiEsc(uiItemName('photo_old')) + ' ×1') + '</p>';
}
function tkRender() {
  const split = !!LAND;                          // landscape: the main quest and the board side by side, no tabs
  tkEl.classList.toggle('split', split);
  ui$('tasksTabs').innerHTML = split ? '' : [['main', '主線'], ['board', '委託板']].map(([k, n]) => '<button class="tab' + (k === tkTab ? ' on' : '') + '" data-t="' + k + '">' + n + '</button>').join('');
  ui$('tasksTabs').querySelectorAll('.tab').forEach(b => uiOn(b, () => { tkTab = b.dataset.t; tkRender(); }, 'ui_page'));
  ui$('tasksBody').innerHTML = split ? '<div class="tkSplit"><section class="tkCol"><p class="secT">主線</p>' + tkMain() + '</section><section class="tkCol"><p class="secT">委託板</p>' + tkBoard() + '</section></div>'
    : tkTab === 'main' ? tkMain() : tkBoard();
  ui$('tasksBody').querySelectorAll('.tkClaim').forEach(b => uiOn(b, () => tkClaim(b.dataset.c), 'reward'));
  ui$('tasksBody').querySelectorAll('.tkGo').forEach(b => uiOn(b, () => tkGo(b.dataset.go), 'ui_open'));
}
window.addEventListener('resize', () => { if (DD.UI.isOpen('tasks') && tkEl.classList.contains('split') !== !!LAND) tkRender(); });
function tkClaim(id) {
  const T = tkState(), t = tkDef(id);
  if (!t || T.claimed.includes(id) || tkProg(T, t) < t.cond.n) return;
  T.claimed.push(id);
  DD.Profile.grant({ items: Object.assign({}, t.gift) });
  const el = ui$('tasksBody').querySelector('.tkNote[data-id="' + id + '"]');
  if (el) el.classList.add('flip');
  uiToast('收到了：' + Object.entries(t.gift).map(([k, n]) => uiItemName(k) + ' ×' + n).join('、'));
  if (!T.bonus && T.picks.every(q => T.claimed.includes(q))) {
    T.bonus = true;
    DD.Profile.grant({ items: Object.assign({}, DD.World.taskBonus) });
    setTimeout(() => uiCard('今天的份做完了。'), 600);
  }
  DD.Profile.save();
  setTimeout(() => { if (DD.UI.isOpen('tasks')) { const st = ui$('tasksBody').scrollTop; tkRender(); ui$('tasksBody').scrollTop = st; } }, 650);
}
uiScreen('tasks', tkEl, { open(o) {
  tkTab = o.tab || (typeof uiFeat === 'function' ? (uiFeat('board') ? 'board' : 'main') : 'board'); tkRender(); DD.sfx('ui_open');
  if (uiFeat('board') && (tkTab === 'board' || LAND)) tutOver('tasks', 'board');   // the first time the board has notes on it
} });
ui$('tasksBack').innerHTML = uiIcon('back');
uiOn('tasksBack', () => DD.UI.close('tasks'), 'ui_back');
