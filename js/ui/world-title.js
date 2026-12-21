'use strict';
// ---- the title (S01): rain, one lit window, the name; tap to go on ---------------------------------------------
const titleEl = ui$('intro');
let titleBusy = false;
function titleLine() {
  const L = DD.World.loading.filter(([who]) => !who || who === 'ashi' || DD.Profile.owned(who) || ['mi', 'qing'].includes(who));
  const [who, s] = L[Math.floor(Math.random() * L.length)];
  ui$('tutNote').innerHTML = (who ? '<b>' + uiEsc(uiWho(who).name) + '</b>' : '') + '「' + uiEsc(s) + '」';
}
uiScreen('title', titleEl, {
  open() {
    titleBusy = false;
    titleEl.classList.remove('leaving');
    const fresh = !cleared.size;
    ui$('start').textContent = fresh ? '點一下，開始' : '點一下，繼續';
    ui$('startSkip').style.display = tut.on ? '' : 'none';
    if (fresh) ui$('tutNote').textContent = '颱風夜，三點十七分。天上掉下來一個發光的東西。';
    else titleLine();
  },
});
// Start: a new player goes straight into the first photo; anyone else goes back to the street.
function titleGo() {
  if (titleBusy) return;
  titleBusy = true;
  DD.sfx('ui_confirm');
  if (DD.audio && DD.audio.ambience) { try { DD.audio.ambience('amb_rain'); } catch (_) { /* fine */ } }
  titleEl.classList.add('leaving');
  uiFlash();
  setTimeout(() => {
    if (!cleared.size) DD.Game.startNode(NODES[0].id);
    else { DD.UI.close('title'); if (G.state !== 'hub') backToHub(true); }
    titleBusy = false;
  }, 200);
}
titleEl.addEventListener('click', e => {
  if (e.target.closest('#titleMenu') || e.target.closest('#startSkip')) return;
  titleGo();
});
ui$('startSkip').onclick = e => { e.stopPropagation(); endTut(true); DD.sfx('ui_tap'); titleGo(); };
ui$('titleMenu').innerHTML = uiIcon('gear');
uiOn('titleMenu', () => DD.UI.open('settings', { from: 'title' }), 'ui_open');
DD.UI.open('title');
