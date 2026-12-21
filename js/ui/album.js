'use strict';
// ---- the time album (S02): a page per chapter, a photo per node; and a photo's card (S03) ------------------------
const album = { page: 0, busy: false, pics: null, node: null, hint: '', swiped: false };
// The album used to hold the old three chapters (same ids, different photos): start this one fresh, once.
if ((DD.Save.get('albumVer', 0) || 0) < 2) { cleared.clear(); saveAlbum(); DD.Save.set('albumVer', 2); }
for (const id of [...cleared]) if (!NODES.some(N => N.id === id)) cleared.delete(id);
const nodeOpen = N => !N.locked && (N.k === 0 || cleared.has(N.id) || cleared.has(NODES[N.k - 1].id));
const albumReal = () => NODES.filter(N => !N.locked);
function pics() { if (!album.pics) album.pics = NODES.map(makeThumb); return album.pics; }
// A node's photo: its place (js/render/story.js drawPlace) and what you fight there (the last wave, as
// silhouettes against the light), with grain and a warm leak in one corner.
function makeThumb(N) {
  const cw = 480, chh = 360, cv = document.createElement('canvas');
  cv.width = cw; cv.height = chh;
  const c = cv.getContext('2d');
  try { drawPlace(c, N.scene, cw, chh, 0, { still: true }); } catch (e) { c.fillStyle = '#1b252b'; c.fillRect(0, 0, cw, chh); }
  const waves = uiWaves(N);
  if (waves && waves.length && !N.locked) {
    const wave = waves[waves.length - 1].filter(k => TYPES[k]), n = wave.length;
    const order = wave.map((k, j) => ({ k, j })).sort((a, b) => (TYPES[a.k].boss ? 1 : 0) - (TYPES[b.k].boss ? 1 : 0));
    order.forEach(({ k, j }) => {
      const T = TYPES[k], x = cw * (0.5 + (j - (n - 1) / 2) * (n > 3 ? 0.2 : 0.27)), y = chh * (T.boss ? 0.9 : 0.84 + (j % 2 ? -0.04 : 0.02));
      try { drawFoeSil(c, k, x, y, T.boss ? 150 : 52 + T.r * 0.62); } catch (e) { /* the place is enough */ }
    });
  }
  const r = seeded(N.k * 131 + 7);
  c.fillStyle = 'rgba(255,240,210,0.06)';
  for (let i = 0; i < 700; i++) c.fillRect(r() * cw, r() * chh, 1.6, 1.6);
  const g = c.createRadialGradient(cw * 0.9, chh * 0.08, 0, cw * 0.9, chh * 0.08, cw * 0.6);
  g.addColorStop(0, 'rgba(255,190,120,0.2)'); g.addColorStop(1, 'rgba(255,190,120,0)');
  c.fillStyle = g; c.fillRect(0, 0, cw, chh);
  return cv.toDataURL('image/jpeg', 0.84);
}
// A photo's number: the Chinese part and the digits in their own fonts (序 has no glyph in the mono face).
function nodeLabel(N) {
  const m = /^(\D*?)(\d.*)$/.exec(N.label || '') || ['', '', N.label || ''];
  return (m[1] ? '<i class="zh">' + uiEsc(m[1].replace(/-$/, '')) + '</i>' : '') + '<i class="num">' + uiEsc((m[1] && m[1].endsWith('-') ? '-' : '') + m[2]) + '</i>';
}
// Open on the page of `dev` (it develops in front of you), or of `at`, or of the next photo to win.
function openAlbum(dev, at) { DD.UI.open('album', { dev: dev || null, at: at || null }); }
uiScreen('album', 'album', {
  open(o) {
    const cur = albumReal().find(N => !cleared.has(N.id)) || albumReal()[albumReal().length - 1], f = o.dev || o.at;
    const fN = f && DD.Game.node(f);
    album.page = fN ? fN.ci : cur.ci;
    renderAlbum(o.dev);
    DD.sfx('ui_open');
  },
});
function albumState(N, devN, nextN) {
  if (N.locked) return 'soon';
  let st = cleared.has(N.id) ? 'done' : nodeOpen(N) ? 'next' : 'locked';
  if (N === devN) st = 'next';                       // shown undeveloped first, then it develops
  if (N === nextN && st === 'next') st = 'locked';   // and after that the next one opens
  return st;
}
function photoHtml(N, j, st) {
  const P = pics(), rot = [-1.4, 1.2, -0.7, 1.5][j % 4];
  const hide = st === 'locked' || st === 'soon';     // a photo not developed yet: its back is blank
  const lbl = hide ? '' : '<span class="lblN">' + nodeLabel(N) + '</span>' + uiEsc(N.name);
  return '<button class="photo ' + st + (N.boss ? ' boss' : '') + '" data-k="' + N.k + '" style="--rot:' + rot + 'deg"' + (st === 'locked' || st === 'soon' ? ' aria-disabled="true"' : '') + '>' +
    '<span class="pp paper"><span class="pic" style="background-image:url(' + P[N.k] + ')"></span>' +
    '<span class="fog"><b>待顯影</b></span><span class="back">' + (st === 'soon' ? '還沒洗出來' : '') + '</span>' +
    (hide ? '' : '<span class="cap hand">' + uiEsc(N.cap || '') + '</span>') + '</span><i class="tape"></i>' +
    '<span class="lbl">' + lbl + '</span></button>';
}
function renderAlbum(dev) {
  const C = CHAPTERS[album.page], el = $('page');
  const real = albumReal(), got = real.filter(N => cleared.has(N.id)).length;
  const devN = dev ? DD.Game.node(dev) : null, nextN = devN ? NODES[devN.k + 1] : null;
  $('albumCount').textContent = '已顯影 ' + got + '／' + real.length;
  el.className = 'page n' + C.nodes.length + (C.soon ? ' soon' : '');
  el.innerHTML = '<div class="pgHead"><p class="eyebrow lamp">' + C.n + '</p><h2 class="t-h2">' + uiEsc(C.name) + '</h2>' +
    '<p class="pgSub cap">' + uiEsc(C.sub) + '</p><p class="pgIntro body-s">' + uiEsc(C.intro || '') + '</p></div>' +
    '<div class="photos">' + C.nodes.map((N, j) => photoHtml(N, j, albumState(N, devN, nextN))).join('') + '</div>';
  el.querySelectorAll('.photo').forEach(b => {
    b.onclick = () => {
      if (album.swiped) return;
      if (b.classList.contains('locked') || b.classList.contains('soon')) { DD.sfx('ui_error'); return; }
      DD.sfx('ui_tap'); openNode(NODES[+b.dataset.k]);
    };
  });
  if (devN && devN.ci === album.page) {
    const a = el.querySelector('[data-k="' + devN.k + '"]');
    setTimeout(() => { a.classList.remove('next'); a.classList.add('done', 'dev'); a.querySelector('.lbl').innerHTML = '<span class="lblN">' + nodeLabel(devN) + '</span>' + uiEsc(devN.name); }, 450);
    if (nextN && nextN.ci === album.page && !nextN.locked) {
      const b = el.querySelector('[data-k="' + nextN.k + '"]');
      setTimeout(() => { b.classList.remove('locked'); b.classList.add('next'); b.removeAttribute('aria-disabled'); b.querySelector('.lbl').innerHTML = '<span class="lblN">' + nodeLabel(nextN) + '</span>' + uiEsc(nextN.name);
        if (!b.querySelector('.cap')) b.querySelector('.pp').insertAdjacentHTML('beforeend', '<span class="cap hand">' + uiEsc(nextN.cap || '') + '</span>'); }, 2500);
    } else if (nextN && !nextN.locked) album.hint = '「' + CHAPTERS[nextN.ci].name + '」那一頁打開了，往右翻';
    else if (nextN) album.hint = '相簿的下一頁，還沒洗出來';
  }
  $('pgPrev').disabled = album.page === 0;
  $('pgNext').disabled = album.page === CHAPTERS.length - 1;
  $('pgDots').innerHTML = CHAPTERS.map((c, i) => '<button class="' + (i === album.page ? 'on' : '') + '" data-p="' + i + '" aria-label="' + c.n + '"></button>').join('');
  $('pgDots').querySelectorAll('button').forEach(b => { b.onclick = () => turnPage(+b.dataset.p); });
  $('albumHint').textContent = album.hint || '點照片看看；左右滑可以翻頁';
  album.hint = '';
}
function turnPage(to) {
  if (album.busy || to === album.page || to < 0 || to >= CHAPTERS.length) return;
  const el = $('page'), fwd = to > album.page;
  album.busy = true;
  DD.sfx('ui_page');
  el.classList.remove('inL', 'inR');
  el.classList.add(fwd ? 'outL' : 'outR');
  setTimeout(() => {
    album.page = to; renderAlbum();
    el.classList.remove('outL', 'outR'); void el.offsetWidth; el.classList.add(fwd ? 'inL' : 'inR');
    album.busy = false;
  }, 180);
}
let swipe = null;
$('book').addEventListener('pointerdown', e => { swipe = { x: e.clientX, y: e.clientY }; album.swiped = false; });
$('book').addEventListener('pointerup', e => {
  if (!swipe) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) { album.swiped = true; turnPage(album.page + (dx < 0 ? 1 : -1)); }
});
$('pgPrev').innerHTML = uiIcon('prev'); $('pgNext').innerHTML = uiIcon('next'); $('albumBack').innerHTML = uiIcon('back');
$('pgPrev').onclick = () => turnPage(album.page - 1);
$('pgNext').onclick = () => turnPage(album.page + 1);
uiOn('albumBack', () => DD.UI.close('album'), 'ui_back');
// ---- a photo's card: what's there, the rule, who you meet, what you get, who goes ----------------------------
function openNode(N) { DD.UI.open('node', { id: N.id }); }
// Who goes: the photo's own fixed team (the prologue), or the team you picked (and 阿拾 at the back).
function nodeTeam(N) {
  if (N.party) return { ids: N.party.slice(), anchor: null, fixed: true };
  return { ids: DD.Game.team().filter(Boolean), anchor: DD.Game.anchor(), fixed: false };
}
function renderNode(N) {
  album.node = N;
  const done = cleared.has(N.id), R = N.rule && RULES[N.rule], waves = uiWaves(N) || [], T = nodeTeam(N);
  $('nodePic').style.backgroundImage = 'url(' + pics()[N.k] + ')';
  $('nodeCapt').textContent = N.cap || '';
  $('nodeChap').innerHTML = uiEsc(N.ch.n) + '　' + nodeLabel(N) + '　' + uiEsc(N.scene.era + '・' + N.scene.name);
  $('nodeName').textContent = N.name;
  $('nodeBlurb').textContent = N.blurb;
  const rt = $('nodeRule');
  if (R) { rt.style.display = ''; rt.style.setProperty('--c', R.color || 'var(--lamp)'); rt.innerHTML = '<b>場地　' + uiEsc(R.name) + '</b><span>' + uiEsc(R.desc) + '</span>'; }
  else rt.style.display = 'none';
  $('node').classList.toggle('hasRule', !!R);
  const row = (k, v, cls) => '<div class="nRow' + (cls ? ' ' + cls : '') + '"><span class="nKey">' + k + '</span><div class="nVal">' + v + '</div></div>';
  let h = row('建議', '<b class="num">Lv ' + (N.recLv || 1) + '</b>' + (N.boss ? '<span class="bossTag">頭目　' + uiEsc(uiFoeName(N.boss)) + '</span>' : ''));
  const foes = w => {                            // one line a wave: each kind once, with how many
    const n = {}; w.forEach(k => { n[k] = (n[k] || 0) + 1; });
    return Object.keys(n).map(k => '<span class="foe' + (k === N.boss ? ' big' : '') + '" style="--c:' + uiFoeColor(k) + '"><i></i><em>' + uiEsc(uiFoeName(k)) + '</em>' +
      (n[k] > 1 ? '<b class="num">×' + n[k] + '</b>' : '') + '</span>').join('');
  };
  h += row('敵人', waves.map((w, i) => '<div class="wv"><span class="wvN num">' + (i + 1) + '</span>' + foes(w) + '</div>').join(''), 'foes');
  const rw = (done ? N.replay : N.first) || N.rewards || {}, items = Object.entries(rw.items || {});
  h += row(done ? '重打' : '獎勵', (done ? '' : '<span class="rwCard">檔案　' + uiEsc(N.frag ? N.frag[0] : '') + '</span>') +
    '<div class="rwList">' + items.map(([id, n]) => '<span class="rwItem">' + uiItemIcon(id) + '<b class="num">×' + n + '</b><em>' + uiEsc(uiItemName(id)) + '</em></span>').join('') +
    (rw.exp ? '<span class="rwItem rwExp"><b class="num">+' + rw.exp + '</b><em>經驗</em></span>' : '') + '</div>' +
    (done ? '<p class="cap dim rwNote">檔案已經拿過了。再打一次，拿的是這些。</p>' : ''), 'rw');
  const guest = N.guest ? '<p class="cap dim nGuest">' + (DD.Profile.owned(N.guest) ? uiWho(N.guest).name + '在場邊自己打，不能操作。' : '場邊有人自己在打。') + '</p>' : '';
  $('nodeMeta').innerHTML = h + guest;
  const crew = T.ids.map(id => uiAvatar(id)).join('') + (T.anchor ? '<span class="anc">' + uiAvatar(T.anchor, 'sm') + '<em class="cap">壓陣</em></span>' : '');
  $('nodeTeamRow').innerHTML = '<span class="nKey">隊伍</span><div class="crew">' + crew + '</div>' +
    (T.fixed ? '<span class="cap dim nFixed">這張的隊伍是固定的</span>' : '<button class="btn btn-text" id="nodeTeam">換人</button>');
  const tb = document.getElementById('nodeTeam');
  if (tb) uiOn(tb, () => {                       // the team screen goes over this card; back from it, the card is still here
    if (DD.UI.has('team')) DD.UI.open('team', { thenNode: N.id, retry: done });
    else { uiFlash(); DD.Game.startNode(N.id, done ? { retry: true } : {}); }
  }, 'ui_open');
  const meta = $('nodeMeta');                     // a fade at the bottom while there is more to scroll
  const fade = () => meta.classList.toggle('more', meta.scrollHeight - meta.scrollTop - meta.clientHeight > 6);
  meta.onscroll = fade; meta.scrollTop = 0; requestAnimationFrame(fade);
  $('nodeGo').textContent = done ? '再打一次' : '出門';
  $('nodeFromStory').style.display = done && N.pre ? '' : 'none';
}
DD.bus.on('ui:close', e => { if ((e.name === 'team' || e.name === 'char') && DD.UI.isOpen('node') && album.node) renderNode(album.node); });
uiScreen('node', 'node', { open(o) { const N = DD.Game.node(o.id); if (N) renderNode(N); } });
$('nodeBack').innerHTML = uiIcon('close');
uiOn('nodeBack', () => DD.UI.close('node'), 'ui_back');
uiOn('nodeGo', () => { const N = album.node; uiFlash(); DD.Game.startNode(N.id, cleared.has(N.id) ? { retry: true } : {}); }, 'ui_confirm');
uiOn('nodeFromStory', () => { const N = album.node; uiFlash(); DD.Game.startNode(N.id, {}); }, 'ui_confirm');
