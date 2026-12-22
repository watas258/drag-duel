'use strict';
// ---- the phone (S07): text messages that arrive as the story goes on ------------------------------------------
//   What's been read and picked: DD.Profile.get().read['m2:sms:<thread>:<part>'] = 1, ['m2:pick:<thread>:<part>:<msg>'] = choice
const phEl = ui$('phone'), phBody = ui$('phoneBody');
const phV = { thread: null, timers: [] };
const phRead = () => { const P = DD.Profile.get(); return P.read || (P.read = {}); };
const phKey = (t, i) => 'm2:sms:' + t.id + ':' + i;
const phParts = t => t.parts.map((p, i) => ({ p, i })).filter(({ p }) => cleared.has(p.at));
const phVisible = t => (t.group || DD.Profile.owned(t.who)) && phParts(t).length > 0;
const phThreads = () => DD.World.threads.filter(phVisible);
const phUnreadIn = t => phParts(t).filter(({ i }) => !phRead()[phKey(t, i)]).length;
function phoneUnread() { return phThreads().filter(t => phUnreadIn(t) > 0).length; }
const phName = t => (t.group ? t.name : uiWho(t.who).name);
const phAva = t => (t.group ? '<span class="ava grp" style="--c:#3B4449">群</span>' : uiAvatar(t.who));
function phLast(t) {
  const ps = phParts(t), last = ps[ps.length - 1];
  if (!last) return '';
  const m = last.p.msgs.filter(x => Array.isArray(x)).pop();
  if (!m) return '';
  const who = m[0] === 'me' ? '我' : CAST[m[0]] ? CAST[m[0]].name : m[0];
  return (m[0] === 'me' || (t.group && m[0] !== 'sys') ? who + '：' : '') + m[1];
}
// When the last message came in: the clock as it read when that photo developed (the street's clock runs the same way).
function phTime(t) {
  const ps = phParts(t), last = ps[ps.length - 1], k = last ? NODES.findIndex(N => N.id === last.p.at) : -1;
  if (k < 0) return '';
  // a minute or two before that (so two threads from the same photo don't read the same), never past the clock now
  const now = 17 * 60 + 40 + albumReal().filter(N => cleared.has(N.id)).length * 11;
  const m = Math.min(now, 17 * 60 + 40 + (k + 1) * 11) - (t.id.length % 4);
  return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}
// A sender's little face in the group: one of us, or a neighbour (the first character of their name).
function phFace(who) {
  if (CAST[who] || (DD.World && uiWho(who) && uiWho(who).name !== who)) return uiAvatar(who, 'xs');
  const name = String(who).replace(/^\d+\s*樓?\s*/, '');        // 「7 樓阿伯」 → 阿, 「302 陳太太」 → 陳
  return '<span class="ava xs grp" style="--c:#3B4449">' + uiEsc(name.slice(0, 1) || '？') + '</span>';
}
function phClear() { phV.timers.forEach(clearTimeout); phV.timers = []; }
const phLater = (ms, fn) => { phV.timers.push(setTimeout(fn, ms)); };
const PH_CRACK = '<svg class="phCrack" viewBox="0 0 220 220" aria-hidden="true"><g fill="none" stroke="#C9D3D8" stroke-width="1.4" stroke-linecap="round">' +
  '<path d="M220 18 L176 46 L150 40 L118 70"/><path d="M176 46 L170 92 L196 118"/><path d="M150 40 L132 12"/><path d="M170 92 L138 104 L120 140"/><path d="M196 118 L220 126"/></g></svg>';
function phChrome(inner) {
  return PH_CRACK + '<div class="phBar"><span>樓內網路</span><span>' + hudClock() + '</span><span class="phBat">12%<i></i></span></div>' + inner +
    '<button class="phHome" id="phHome" aria-label="收起手機"><i></i></button>';
}
function phList() {
  phClear(); phV.thread = null;
  const T = phThreads();
  phBody.innerHTML = phChrome('<div class="phHead"><button class="btn-round" id="phBack" aria-label="收起手機">' + uiIcon('close') + '</button><p class="t-h3">訊息</p></div>' +
    '<div class="phTabs"><button class="tab on">聊天</button><button class="tab" disabled>信箱</button></div>' +
    '<div class="phList">' + (T.length ? T.map(t => {
      const un = phUnreadIn(t);
      return '<button class="phRow' + (un ? ' unread' : '') + '" data-t="' + t.id + '">' + phAva(t) + '<div><p class="phTop"><b>' + uiEsc(phName(t)) + '</b><span class="phTime num">' + phTime(t) + '</span></p>' +
        '<p class="phBot"><span class="last">' + uiEsc(phLast(t)) + '</span>' + (un ? '<span class="phDot num">' + un + '</span>' : '') + '</p></div></button>';
    }).join('') : '<p class="phEmpty body-s">還沒有人傳訊息來。</p>') + '</div>');
  phBody.querySelectorAll('.phRow').forEach(b => uiOn(b, () => phOpen(b.dataset.t), 'ui_open'));
  uiOn('phBack', () => DD.UI.close('phone'), 'ui_back');
  uiOn('phHome', () => DD.UI.close('phone'), 'ui_back');
}
// One message in the thread.
function phMsg(t, m) {
  const box = ui$('phMsgs');
  if (!box) return;
  const [who, s] = m, same = box.dataset.last === who;   // the same person again: closer, no name or face again
  box.dataset.last = who === 'sys' ? '' : who;
  let h = '';
  if (who === 'sys') h = '<p class="sys">' + uiEsc(s) + '</p>';
  else if (who === 'me') h = '<div class="msg me' + (same ? ' cont' : '') + '"><p class="bubble me">' + uiEsc(s) + '</p></div>';
  else if (t.group) {
    const C = CAST[who];
    h = '<div class="msg them grp' + (same ? ' cont' : '') + '">' + (same ? '<span class="ava xs ghost"></span>' : phFace(who)) +
      '<div class="msgCol">' + (same ? '' : '<p class="who">' + uiEsc(C ? C.name : who) + '</p>') + '<p class="bubble them">' + uiEsc(s) + '</p></div></div>';
  } else h = '<div class="msg them' + (same ? ' cont' : '') + '"><p class="bubble them">' + uiEsc(s) + '</p></div>';
  box.insertAdjacentHTML('beforeend', h);
  const rd = box.querySelector('.read'); if (rd) rd.remove();
  if (who === 'me') box.insertAdjacentHTML('beforeend', '<p class="read">已讀</p>');
  box.scrollTop = box.scrollHeight;
}
function phTyping(on) {
  const box = ui$('phMsgs');
  if (!box) return;
  const ty = box.querySelector('.typing');
  if (on && !ty) { box.insertAdjacentHTML('beforeend', '<span class="typing"><i></i><i></i><i></i></span>'); box.scrollTop = box.scrollHeight; }
  else if (!on && ty) ty.remove();
}
// The messages of a part, read before: straight in. Each pick shows what you chose.
function phReplay(t, i) {
  const R = phRead();
  t.parts[i].msgs.forEach((m, j) => {
    if (Array.isArray(m)) return phMsg(t, m);
    const c = R['m2:pick:' + t.id + ':' + i + ':' + j];
    if (c == null) return;
    phMsg(t, ['me', m.pick[c][0]]);
    m.pick[c][1].forEach(r => phMsg(t, r));
  });
}
// A new part: they type, one message at a time; a pick waits for you.
function phPlay(t, i, j, done) {
  const msgs = t.parts[i].msgs;
  if (j >= msgs.length) { done(); return; }
  const m = msgs[j];
  if (Array.isArray(m)) {
    if (m[0] === 'sys') { phLater(500, () => { phMsg(t, m); phPlay(t, i, j + 1, done); }); return; }
    phTyping(true);
    phLater(800 + Math.min(700, m[1].length * 22), () => { phTyping(false); phMsg(t, m); DD.sfx('ui_tap'); phPlay(t, i, j + 1, done); });
    return;
  }
  const picks = ui$('phPicks');
  picks.innerHTML = m.pick.map(([s], c) => '<button data-c="' + c + '">' + uiEsc(s) + '</button>').join('');
  picks.style.display = '';
  picks.querySelectorAll('button').forEach(b => uiOn(b, () => {
    const c = +b.dataset.c;
    picks.innerHTML = ''; picks.style.display = 'none';
    phRead()['m2:pick:' + t.id + ':' + i + ':' + j] = c;
    phMsg(t, ['me', m.pick[c][0]]);
    const reps = m.pick[c][1].slice();
    const next = () => {
      if (!reps.length) { phPlay(t, i, j + 1, done); return; }
      const r = reps.shift();
      phTyping(true);
      phLater(800 + Math.min(700, r[1].length * 22), () => { phTyping(false); phMsg(t, r); DD.sfx('ui_tap'); next(); });
    };
    phLater(400, next);
  }, 'ui_confirm'));
}
function phOpen(id) {
  phClear();
  const t = DD.World.threads.find(q => q.id === id);
  if (!t) return;
  phV.thread = t;
  phBody.innerHTML = phChrome('<div class="phHead"><button class="btn-round" id="phBack" aria-label="返回">' + uiIcon('back') + '</button>' +
    '<p class="t-h3">' + uiEsc(phName(t)) + '</p>' + (t.group ? '<span class="cap">36 人</span>' : '') + '</div>' +
    '<div class="phMsgs" id="phMsgs"></div><div class="phPicks" id="phPicks" style="display:none"></div>');
  uiOn('phBack', phList, 'ui_back');
  uiOn('phHome', () => DD.UI.close('phone'), 'ui_back');
  const R = phRead(), parts = phParts(t);
  const go = k => {
    if (k >= parts.length) return;
    const { i } = parts[k];
    if (R[phKey(t, i)]) { phReplay(t, i); go(k + 1); return; }
    phPlay(t, i, 0, () => {
      R[phKey(t, i)] = 1; DD.Profile.save();
      if (typeof tasksBump === 'function') tasksBump('read', 1);
      go(k + 1);
    });
  };
  go(0);
}
uiScreen('phone', phEl, { open(o) { if (o.thread) phOpen(o.thread); else phList(); DD.sfx('ui_open'); }, close() { phClear(); DD.Profile.save(); } });
// A tap in the dark round the phone puts it away (the frame covers the screen, so listen there).
phEl.addEventListener('click', e => {
  const t = e.target;
  if (t === phEl || t.classList.contains('scr-bg') || t.classList.contains('frame')) { DD.sfx('ui_back'); DD.UI.close('phone'); }
});
UI_BACK.phone = () => { if (!phV.thread) return false; DD.sfx('ui_back'); phList(); return true; };   // in a thread: back to the list
