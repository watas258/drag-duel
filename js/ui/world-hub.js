'use strict';
// ---- the street HUD (S10): where you are, the main quest, the phone, and the way out --------------------------
//   Not blocking: the street (tags, teammates) is still the canvas underneath.
const hudEl = ui$('hud');
const HUD_DOCK = [
  { id: 'roster', label: '角色', icon: 'roster', open: () => (DD.UI.has('roster') ? DD.UI.open('roster') : uiSoon('角色')) },
  { id: 'team', label: '編隊', icon: 'team', open: () => (DD.UI.has('team') ? DD.UI.open('team') : uiSoon('編隊')) },
  { id: 'tasks', label: '委託', icon: 'tasks', open: () => DD.UI.open('tasks') },
  { id: 'bag', label: '背包', icon: 'bag', open: () => DD.UI.open('bag') },
  { id: 'files', label: '檔案', icon: 'files', open: () => openFiles() },
];
// Something another part of the crew hasn't finished: a small card, not an error.
function uiSoon(what) { DD.sfx('ui_error'); uiCard(what + '還在施工中。'); }
ui$('hudDock').innerHTML = HUD_DOCK.map(d => '<button class="dockB" data-d="' + d.id + '">' + uiIcon(d.icon) + '<span>' + d.label + '</span></button>').join('') +
  '<button class="btn btn-primary dockGo" id="hudGo">出門<span class="sub">時光相簿</span></button>';
// What isn't open yet (meta_spec 2.0) stays on the dock, greyed with a small lock; a tap only says why.
ui$('hudDock').querySelectorAll('.dockB').forEach(b => {
  const d = HUD_DOCK.find(q => q.id === b.dataset.d);
  b.onclick = e => { e.stopPropagation(); if (uiFeat(d.id)) { DD.sfx('ui_open'); d.open(); } else uiFeatTry(d.id, d.open); };
});
uiOn('hudGo', () => { uiFlash(); setTimeout(() => openAlbum(), 120); }, 'ui_confirm');
ui$('hudPhone').innerHTML = uiIcon('phone') + '<span class="pill" id="hudUnread" style="display:none"></span>';
ui$('hudPhone').onclick = e => { e.stopPropagation(); if (uiFeat('phone')) { DD.sfx('ui_open'); DD.UI.open('phone'); } else uiFeatTry('phone'); };
const hudSet = document.createElement('button');
hudSet.className = 'btn-round hudSet'; hudSet.id = 'hudSet'; hudSet.setAttribute('aria-label', '設定'); hudSet.innerHTML = uiIcon('gear');
hudEl.querySelector('.frame').appendChild(hudSet);
uiOn(hudSet, () => DD.UI.open('settings'), 'ui_open');
uiOn('hudQuest', () => DD.UI.open('tasks', { tab: 'main' }), 'ui_open');
const hudTip = document.createElement('p');
hudTip.className = 'hudTip body-s'; hudTip.id = 'hudTip';
hudEl.querySelector('.frame').appendChild(hudTip);
uiScreen('hub', hudEl, { blocking: false });
// A sense of time: dusk on the street; the clock creeps forward with what you've done that day.
function hudClock() {
  const done = albumReal().filter(N => cleared.has(N.id)).length, m = 17 * 60 + 40 + done * 11;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}
const hudCount = ids => ids.reduce((s, id) => s + ((DD.Profile.get().items || {})[id] || 0), 0);
let hudSig = '';
function hudRefresh() {
  const real = albumReal(), got = real.filter(N => cleared.has(N.id)).length;
  ui$('hudGot').textContent = got; ui$('hudAll').textContent = real.length;
  ui$('hudQuestText').textContent = DD.World.quest();
  const food = hudCount(['food_bento', 'food_can', 'food_noodle']), pics = hudCount(['photo_old']);
  ui$('hudStatus').innerHTML = '<p class="hudClock">' + hudClock() + '</p><p>雨　小了一點</p>' +
    '<p><span class="res">' + uiItemIcon('food_can') + '吃的<b class="num">' + food + '</b></span>' +
    '<span class="res">' + uiItemIcon('photo_old') + '舊照片<b class="num">' + pics + '</b></span></p>';
  const un = typeof phoneUnread === 'function' ? phoneUnread() : 0, pill = ui$('hudUnread');
  pill.style.display = un ? '' : 'none'; pill.textContent = un;
  const tasksReady = uiFeat('tasks') && typeof tasksClaimable === 'function' && tasksClaimable() > 0;   // no dot on a locked button
  const tb = hudEl.querySelector('[data-d="tasks"]');
  if (tb) { let d = tb.querySelector('.dot'); if (tasksReady && !d) { d = document.createElement('i'); d.className = 'dot'; tb.appendChild(d); } else if (!tasksReady && d) d.remove(); }
  for (const d of HUD_DOCK) {
    const b = hudEl.querySelector('[data-d="' + d.id + '"]');
    if (!b) continue;
    const shut = !uiFeat(d.id);
    b.classList.toggle('lock', shut); b.title = shut ? UI_FEAT[d.id][1] : '';
    b.classList.toggle('soon', !shut && (d.id === 'roster' || d.id === 'team') && !DD.UI.has(d.id));
  }
  ui$('hudPhone').classList.toggle('lock', !uiFeat('phone'));
  uiFeatCards();                                 // what just opened up, said once
  hudTip.textContent = tut.on && !cleared.has('c1-1') && cleared.has('p-3') ? '點「出門」，或點街上的舊鐘錶行' : '';
}
// 1-2 brings 老鍾 in, and that is when picking a team starts (第一章「這一章的人數」): the first time back on the
// street after that win, once the 「可以編隊了」 card has gone, the team screen opens by itself with its one card.
// (If the player goes straight from the album to the next photo instead, album.js opens it before 「出門」.)
let hubTeamNext = false;
DD.bus.on('node:end', r => { if (r && r.won && r.fresh && r.nodeId === 'c1-2') hubTeamNext = true; });
function hubTeamFirst() {
  if (!hubTeamNext || uiCardOn || uiBlocked() || !uiFeat('team')) return;
  hubTeamNext = false;
  if (!DD.UI.has('team') || tut.seen.team) return;
  DD.sfx('ui_open');
  DD.UI.open('team');
  setTimeout(() => { if (!(DD.UI.top() === 'team' && tutOnce('team'))) tutMark('team'); }, 320);   // shown once, card or not
}
// Show it only on the street, with nothing else on top.
uiTicks.push(() => {
  const want = !!G && G.state === 'hub' && (!uiBlocked() || (DD.UI.top() === 'tutorial' && tutHubSpot));
  if (want && !DD.UI.isOpen('hub')) { DD.UI.open('hub'); hudRefresh(); }
  else if (!want && DD.UI.isOpen('hub')) DD.UI.close('hub');
  if (want) {
    const sig = [cleared.size, JSON.stringify(DD.Profile.get().items || {}), typeof phoneUnread === 'function' ? phoneUnread() : 0, typeof tasksClaimable === 'function' ? tasksClaimable() : 0, tut.on].join('|');
    if (sig !== hudSig) { hudSig = sig; hudRefresh(); }
    hubTeamFirst();
  }
  const g = ui$('gear');                      // the street has its own settings button
  if (g && G && (G.state === 'hub' || G.state === 'story')) g.classList.add('hide');
});
DD.bus.on('profile', () => { hudSig = ''; });
