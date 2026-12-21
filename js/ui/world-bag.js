'use strict';
// ---- the bag (S08): what's in the delivery bag. Three tabs; tap a slot to read about it -----------------------
const bagEl = ui$('bag');
const bagV = { tab: 'exp', sel: null };
const BAG_TABS = [['exp', '吃的'], ['grow', '養成'], ['key', '重要的東西']];
const bagOf = tab => {
  const have = DD.Profile.get().items || {};
  return Object.keys(DD.data.items).filter(id => DD.data.items[id].tab === tab && (have[id] || 0) > 0);
};
function bagInfo(id) {
  const box = ui$('bagInfo'), I = id && DD.data.items[id];
  if (!I) { box.innerHTML = '<p class="none body-s">' + (bagOf(bagV.tab).length ? '點一格看看。' : '還沒有東西。') + '</p>'; return; }
  const n = DD.Profile.count ? DD.Profile.count(id) : ((DD.Profile.get().items || {})[id] || 0);
  box.innerHTML = '<h3 class="t-h3">' + uiEsc(I.name) + (I.tab !== 'key' ? '<span class="num">×' + n + '</span>' : '') + '</h3>' +
    '<p class="desc">' + uiEsc(I.desc) + '</p><dl><dt>拿來做什麼</dt><dd>' + uiEsc(I.use) + '</dd><dt>哪裡拿得到</dt><dd>' + uiEsc(I.from) + '</dd></dl>';
}
function bagRender() {
  ui$('bagTabs').innerHTML = BAG_TABS.map(([k, n]) => '<button class="tab' + (k === bagV.tab ? ' on' : '') + '" data-t="' + k + '">' + n + '</button>').join('');
  ui$('bagTabs').querySelectorAll('.tab').forEach(b => uiOn(b, () => { bagV.tab = b.dataset.t; bagV.sel = null; bagRender(); }, 'ui_page'));
  const ids = bagOf(bagV.tab), have = DD.Profile.get().items || {};
  if (bagV.sel && !ids.includes(bagV.sel)) bagV.sel = null;
  if (!bagV.sel && ids.length) bagV.sel = ids[0];
  ui$('bagGrid').innerHTML = ids.length ? ids.map(id => '<button class="slot' + (DD.data.items[id].tab === 'key' ? ' key' : '') + (id === bagV.sel ? ' on' : '') + '" data-i="' + id + '" aria-label="' + uiEsc(DD.data.items[id].name) + '">' +
    uiItemIcon(id) + (DD.data.items[id].tab !== 'key' ? '<b class="num">' + have[id] + '</b>' : '') + '<em>' + uiEsc(DD.data.items[id].name) + '</em></button>').join('') : '<p class="bagEmpty body-s">還沒有東西。</p>';
  // top right: how much is in the bag in all (there is no money in this world; you count what you carry)
  let cnt = ui$('bagCount');
  if (!cnt) { cnt = document.createElement('span'); cnt.id = 'bagCount'; cnt.className = 'sheetCount bagCount'; bagEl.querySelector('.sheetHead').appendChild(cnt); }
  const all = Object.keys(DD.data.items).reduce((s2, id) => s2 + (DD.data.items[id].tab !== 'key' ? (have[id] || 0) : 0), 0);
  cnt.innerHTML = '<small>袋子裡</small><b class="num">' + all + '</b><small>件</small>';
  ui$('bagGrid').querySelectorAll('.slot').forEach(b => uiOn(b, () => {
    bagV.sel = b.dataset.i;
    ui$('bagGrid').querySelectorAll('.slot').forEach(q => q.classList.toggle('on', q === b));
    bagInfo(bagV.sel);
  }));
  bagInfo(bagV.sel);
}
uiScreen('bag', bagEl, { open(o) { if (o.tab) bagV.tab = o.tab; bagRender(); DD.sfx('ui_open'); } });
ui$('bagBack').innerHTML = uiIcon('back');
uiOn('bagBack', () => DD.UI.close('bag'), 'ui_back');
DD.bus.on('profile', () => { if (DD.UI.isOpen('bag')) bagRender(); });
