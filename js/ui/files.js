'use strict';
// ---- files (S12): 阿拾's notes on the people, the board downstairs on what's outside, and the bureau's cards ------
const filesTab = { cur: 'mates' };
const FILE_TABS = [['mates', '同伴'], ['outside', '外面那些'], ['cards', '校時局檔案']];
const FILE_MATES = ['ashi', 'mi', 'qing', 'zhong', 'qi'];
function openFiles(tab) { DD.UI.open('files', { tab }); }
const filesGot = () => albumReal().filter(N => cleared.has(N.id)).length;
// How many lines of a note are written: one to start, more as you get closer (bond) and further (photos).
function mateLines(id) {
  const prog = Math.floor(filesGot() / 2);
  if (id === 'ashi') return Math.min(4, 1 + prog);
  const b = DD.Profile.bondInfo ? DD.Profile.bondInfo(id).lv : 0;
  return Math.max(1, Math.min(4, 1 + b + Math.floor(prog / 2)));
}
function filesSeen() {
  const seen = new Set();
  for (const N of NODES) if (cleared.has(N.id)) for (const w of uiWaves(N) || []) for (const k of w) seen.add(k);
  return seen;
}
function filesBody(tab) {
  if (tab === 'mates') {
    return '<div class="mates">' + FILE_MATES.filter(id => DD.Profile.owned(id)).map(id => {
      const L = DD.World.mates[id], n = mateLines(id), W = uiWho(id);
      return '<div class="mate">' + uiAvatar(id) + '<div><h3 class="t-h3" style="color:' + W.color + '">' + uiEsc(W.name) + '</h3><ol>' +
        L.map((s, i) => '<li class="' + (i < n ? '' : 'lk') + '">' + (i < n ? uiEsc(s) : '（還沒寫）') + '</li>').join('') + '</ol></div></div>';
    }).join('') + '</div><p class="filesFoot cap">阿拾寫在外送單背面的。字有點歪。</p>';
  }
  if (tab === 'outside') {
    const seen = filesSeen();
    return '<div class="outs">' + DD.World.outside.map(o => {
      if (!seen.has(o.id)) return '<div class="out unk"><h3><i></i>？？？</h3><p class="typed">還沒碰過。</p></div>';
      const done = o.boss ? cleared.has('c1-4') : true;
      return '<div class="out' + (o.boss ? ' boss' : '') + '" style="--c:' + uiFoeColor(o.id) + '"><h3><i></i>' + uiEsc(o.name) + '</h3>' +
        '<p class="typed">' + uiEsc(o.typed) + '</p><p class="pen' + (o.boss ? ' red' : '') + '">' + uiEsc(o.pen) + '</p>' +
        (o.after && done ? '<p class="pen">' + uiEsc(o.after) + '</p>' : '') + '</div>';
    }).join('') + '</div><p class="filesFoot cap">一樓信箱旁邊的白板。大家輪流寫上去的。</p>';
  }
  return '<div class="cards">' + albumReal().map(N => {
    if (!cleared.has(N.id) || !N.card) return '<div class="lockd">' + (typeof nodeLabel === 'function' ? nodeLabel(N) : uiEsc(N.label)) + '　（還沒洗出來）</div>';
    const C = N.card;
    return '<div class="punch"><p class="k">校時局檔案　<span class="stamp">' + uiEsc(C.no) + '</span></p><h3>「' + uiEsc(N.frag[0]) + '」</h3>' +
      '<p class="b">' + uiEsc(N.frag[1]) + '</p><dl class="pcTab">' +   // the same four boxes on every card, two by two
      [['進入', C.in], ['離開', C.out], ['處置', C.act], ['簽核', '零點（未簽）']].map(([k, v]) => '<div><dt>' + k + '</dt><dd class="stamp">' + uiEsc(v) + '</dd></div>').join('') + '</dl></div>';
  }).join('') + '</div><p class="filesFoot cap">還有沒洗出來的。</p>';
}
function filesRender() {
  ui$('filesLede').textContent = filesGot() + '／？片';
  ui$('filesTabs').innerHTML = FILE_TABS.map(([k, n]) => '<button class="tab' + (k === filesTab.cur ? ' on' : '') + '" data-t="' + k + '">' + n + '</button>').join('');
  ui$('filesTabs').querySelectorAll('.tab').forEach(b => uiOn(b, () => { filesTab.cur = b.dataset.t; filesRender(); }, 'ui_page'));
  const body = ui$('fragList');
  body.innerHTML = filesBody(filesTab.cur);
  body.scrollTop = 0;
}
uiScreen('files', 'files', { open(o) { if (o.tab) filesTab.cur = o.tab; filesRender(); DD.sfx('ui_open'); tutOver('files', 'files'); } });
ui$('filesBack').innerHTML = uiIcon('back');
uiOn('filesBack', () => DD.UI.close('files'), 'ui_back');
