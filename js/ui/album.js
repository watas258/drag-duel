'use strict';
// ---- the time album (S02): a page per chapter, a photo per node; and a photo's card (S03) ------------------------
const album = { page: 0, busy: false, pics: null, node: null, hint: '', swiped: false };
// The album used to hold the old three chapters (same ids, different photos): start this one fresh, once.
if ((DD.Save.get('albumVer', 0) || 0) < 2) { cleared.clear(); saveAlbum(); DD.Save.set('albumVer', 2); }
for (const id of [...cleared]) if (!NODES.some(N => N.id === id)) cleared.delete(id);
const nodeOpen = N => !N.locked && (N.k === 0 || cleared.has(N.id) || cleared.has(NODES[N.k - 1].id));
const albumReal = () => NODES.filter(N => !N.locked);
function pics() { if (!album.pics) album.pics = NODES.map(makeThumb); return album.pics; }
// A node's photo: its place (K3's backdrop, DD.k3.bg — the same one the fight stands in) and what you fight there
// (the last wave, drawn by K3's DD.foeArt: the zombies, 暴走的阿拾, the boss hugging its night lamp), with grain and a
// warm leak in one corner. Painted at a backdrop's own size, then shrunk, so lines and lamps keep their weight.
// Without K3: the older painted place (drawPlace) and silhouettes (drawFoeSil).
const THUMB_W = 960, THUMB_H = 720;
// The photo's place: the node's own scene (kind + place name pick K3's variant: 騎樓, 大街, 冷凍櫃, 後門 …).
function thumbScene(N) {
  const sc = N.scene || {};
  return Object.assign({}, sc, { seed: sc.seed != null ? sc.seed : 7 + N.k });
}
// Where the last wave stands in the photo: the boss (or the biggest) in the middle and a step back, the rest at the
// sides; feet on the floor below K3's horizon (0.4 of the height in a landscape backdrop).
function thumbFoes(g, N, cw, ch) {
  const waves = uiWaves(N);
  if (!waves || !waves.length || N.locked) return;
  const list = waves[waves.length - 1].filter(k => TYPES[k] && !TYPES[k].object).slice(0, 4);
  if (!list.length) return;
  const big = k => (TYPES[k].boss ? 1000 : 0) + TYPES[k].r;
  const mid = list.reduce((a, k, j) => (big(k) > big(list[a]) ? j : a), 0);
  const order = [list[mid]].concat(list.filter((k, j) => j !== mid));
  const n = order.length, u = ch / 720;
  const at = n === 1 ? [[0.5, 0.9]] : n === 2 ? [[0.4, 0.86], [0.64, 0.9]] : n === 3 ? [[0.5, 0.84], [0.22, 0.92], [0.78, 0.9]]
    : [[0.5, 0.82], [0.2, 0.92], [0.8, 0.9], [0.36, 0.95]];
  const art = DD.foeArt, put = order.map((k, j) => {
    const T = TYPES[k], boss = !!T.boss, R = T.r * u * (boss ? 1.68 : n > 3 ? 1.6 : 1.85) * (j === 0 && n > 1 && !boss ? 1.06 : 1);
    return { k, j, T, R, x: cw * at[j][0], feet: ch * at[j][1], face: at[j][0] < 0.5 ? 1 : -1 };
  }).sort((a, b) => a.feet - b.feet);             // the farther ones first
  for (const q of put) {
    if (q.T.boss) {                              // a warm pool of light behind the boss, so it reads first
      const gl = g.createRadialGradient(q.x, q.feet - q.R * 1.4, 0, q.x, q.feet - q.R * 1.4, q.R * 3.2);
      gl.addColorStop(0, 'rgba(255,206,130,0.22)'); gl.addColorStop(1, 'rgba(255,206,130,0)');
      g.fillStyle = gl; g.fillRect(q.x - q.R * 3.2, q.feet - q.R * 4.6, q.R * 6.4, q.R * 6.4);
    }
    let ok = false;
    try { ok = !!(art && (!art.has || art.has(q.k)) && art.draw(g, q.k, q.x, q.feet - q.R * 0.98, q.R, { t: 2400 + q.j * 700, seed: N.k * 5 + q.j + 1, face: q.face })); }
    catch (e) { ok = false; }
    if (!ok) try { drawFoeSil(g, q.k, q.x, q.feet, q.T.boss ? 300 * u : (104 + q.T.r * 1.24) * u); } catch (e) { /* the place is enough */ }
  }
}
function makeThumb(N) {
  const cw = 480, chh = 360, cv = document.createElement('canvas');
  cv.width = cw; cv.height = chh;
  const c = cv.getContext('2d');
  const bigCv = document.createElement('canvas');
  bigCv.width = THUMB_W; bigCv.height = THUMB_H;
  const bg = bigCv.getContext('2d');
  let k3 = false;
  try { k3 = !!(DD.k3 && DD.k3.bg && DD.k3.bg.draw(thumbScene(N), bg, THUMB_W, THUMB_H)); } catch (e) { k3 = false; }
  if (!k3) try { drawPlace(bg, N.scene, THUMB_W, THUMB_H, 0, { still: true }); } catch (e) { bg.fillStyle = '#1b252b'; bg.fillRect(0, 0, THUMB_W, THUMB_H); }
  try { thumbFoes(bg, N, THUMB_W, THUMB_H); } catch (e) { /* the place is enough */ }
  c.drawImage(bigCv, 0, 0, cw, chh);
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
//   A photo won for the first time whose result was left another way (回據點, 再打一次) hasn't developed in front of
//   the player yet: album.devPend keeps it, and the next time the album opens on that page it develops then.
function openAlbum(dev, at) {
  if (!dev && album.devPend) {
    const P = DD.Game.node(album.devPend), A = at && DD.Game.node(at);
    if (P && (!A || A.ci === P.ci)) dev = album.devPend;
  }
  if (dev) album.devPend = null;
  DD.UI.open('album', { dev: dev || null, at: at || null });
}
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
//   Somebody who can't fight yet (齊叔: no battle kit, 「還不能上場」) never shows here, even from an old save.
const nodeCanGo = id => !!id && !!(DD.kits && DD.kits[id]) && !(DD.data.meta[id] && DD.data.meta[id].fight !== undefined && DD.data.meta[id].fight !== true);
function nodeTeam(N) {
  if (N.party) return { ids: N.party.slice(), anchor: null, fixed: true };
  return { ids: DD.Game.team().filter(nodeCanGo), anchor: DD.Game.anchor(), fixed: false };
}
// The field rule a photo's fight really has: the node's own, or the one K3 adds for it (p-1 僵住: DD.data.waveRules).
const nodeRule = N => { const id = N.rule || (DD.data.waveRules && DD.data.waveRules[N.id]); return (id && (DD.data.rules || RULES)[id]) || null; };
function renderNode(N) {
  album.node = N;
  const done = cleared.has(N.id), R = nodeRule(N), waves = uiWaves(N) || [], T = nodeTeam(N);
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
uiOn('nodeGo', () => {
  const N = album.node, again = cleared.has(N.id);
  // 老鍾 is in and the team screen hasn't been shown yet (straight from 1-2's album to the next photo): pick the
  // three first, with its one card; its 「出門」 goes on into this photo.
  if (!N.party && cleared.has('c1-2') && !tut.seen.team && DD.UI.has('team')) {
    if (typeof hubTeamNext !== 'undefined') hubTeamNext = false;
    DD.UI.open('team', { thenNode: N.id, retry: again });
    setTimeout(() => { if (!(DD.UI.top() === 'team' && tutOnce('team'))) tutMark('team'); }, 320);
    return;
  }
  uiFlash(); DD.Game.startNode(N.id, again ? { retry: true } : {});
}, 'ui_confirm');
uiOn('nodeFromStory', () => { const N = album.node; uiFlash(); DD.Game.startNode(N.id, {}); }, 'ui_confirm');
