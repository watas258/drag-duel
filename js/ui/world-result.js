'use strict';
// ---- the result (S11): the photo develops (or doesn't), what you got, and where to go next --------------------
//   report (contract §4): { won, node, nodeId, fresh, waves, wavesCleared, stats, standing, rewards, bondUp? }
const resEl = ui$('end');
let resRep = null;
// Who joins with this photo: the node's unlock list, and whoever's meta says they join here (joinAt; save.js adds them).
function resJoiners(N) {
  const ids = (N.unlock || []).slice();
  for (const m of Object.values(DD.data.meta || {})) if (m.joinAt === N.id && !ids.includes(m.id)) ids.push(m.id);
  return ids;
}
// In the roster but can't go out yet (齊叔: no battle kit / 「下一章開放」).
const resNotYet = id => { const m = DD.data.meta && DD.data.meta[id]; return !!m && (m.fight !== true || !(DD.kits && DD.kits[id])); };
uiScreen('result', resEl, {
  open(r) {
    resRep = r;
    const N = r.node, won = !!r.won;
    resEl.classList.toggle('win', won); resEl.classList.toggle('lose', !won);
    // restart the photo's animation
    const pic = ui$('resPic');
    pic.style.backgroundImage = 'url(' + pics()[N.k] + ')';
    pic.style.animation = 'none'; void pic.offsetWidth; pic.style.animation = '';
    ui$('resCap').textContent = N.cap || '';
    ui$('endEyebrow').innerHTML = '出擊結算　' + (typeof nodeLabel === 'function' ? nodeLabel(N) : uiEsc(N.label)) + '　' + uiEsc(N.name);
    ui$('endTitle').textContent = won ? '顯影了' : '沒洗出來';
    const line = ui$('resLine');
    if (won) line.innerHTML = r.fresh ? '照片收進相簿以後，就會一直在那裡。' : '這一張本來就在相簿裡。再洗一次，顏色比較深。';
    else {
      const ids = (N.party || DD.Game.team()).filter(id => DD.World.lose[id]);
      const id = ids[Math.floor(Math.random() * ids.length)] || 'ashi', C = uiWho(id);
      line.innerHTML = '<b style="--c:' + C.color + '">' + uiEsc(C.name) + '</b>「' + uiEsc(DD.World.lose[id]) + '」';
    }
    // what you got
    let got = '';
    if (won && r.fresh && N.frag) got += '<div class="punch"><p class="k">校時局檔案</p><p class="t">「' + uiEsc(N.frag[0]) + '」</p><span class="stamp">' + uiEsc(N.card ? N.card.no : '') + '</span></div>';
    const rw = r.rewards || {}, items = Object.entries(rw.items || {});
    if (items.length || rw.exp) got += '<div class="resItems">' + items.map(([id, n]) => '<span class="rwItem">' + uiItemIcon(id) + '<span>' + uiEsc(uiItemName(id)) + '</span><b class="num">×' + n + '</b></span>').join('') +
      (rw.exp ? '<span class="rwExp">經驗 <b class="num">+' + rw.exp + '</b></span>' : '') + '</div>';
    // the bond and who joined share one line, so the result fits without scrolling
    const bond = won && r.bondUp && r.bondUp.length ? '<span>交情　' + r.bondUp.map(id => '<b>' + uiEsc(uiWho(id).name) + '</b><em>＋1</em>').join('') + '</span>' : '';
    const join = won && r.fresh ? resJoiners(N).map(id => '<span class="resJoin">' + uiEsc(uiWho(id).name) + '加入了隊伍' +
      (resNotYet(id) ? '<em>還不能上場</em>' : '') + '</span>').join('') : '';
    if (bond) got += '<p class="resBond">' + bond + '</p>';
    // who went up a level with this fight's exp (the levels as the fight began, against now)
    const ups = won ? resLevelUps(r) : [];
    if (ups.length) got += '<p class="resBond resLv"><span class="k">升級</span>' + ups.map(([id, a, b]) => '<span class="lvUp"><b>' + uiEsc(uiWho(id).name) + '</b>' +
      '<i class="num">Lv ' + a + '</i><em>→</em><i class="num hi">' + b + '</i></span>').join('') + '</p>';
    if (join) got += '<p class="resBond">' + join + '</p>';
    if (!won) got += '<p class="resBond">清掉 <b class="num">' + r.wavesCleared + '／' + r.waves + '</b> 波。再試一次會跳過開頭的劇情。</p>';
    ui$('resGot').innerHTML = got;
    // three lines under the items (交情 · 升級 · 加入): a tighter layout, so 戰鬥紀錄 and the buttons still fit
    resEl.classList.toggle('dense', [bond, ups.length, join].filter(Boolean).length >= 3);
    // the fight, folded
    const s = r.stats || {};
    ui$('endStats').innerHTML = [['閃開／擋下／被打中', s.dodge + '／' + s.block + '／' + s.hit], ['錯過出手', (s.missed || 0) + ' 次'], ['大招', (s.ults || 0) + ' 次'],
      ['連到的進場技', (s.links || 0) + ' 個'], ['打出去的傷害', (s.dmg || 0) + ' 點'], ['還站著', (r.standing || []).join('、') || '沒有']]
      .map(([a, b]) => '<li><span>' + a + '</span><b>' + uiEsc(b) + '</b></li>').join('') +
      '<li class="rsHead"><span>戰鬥紀錄</span><b>收起　›</b></li>';
    ui$('endStats').classList.remove('on');
    ui$('resLogBtn').textContent = '戰鬥紀錄　›';
    // buttons: one primary on each side.  won: 回據點 · 再打一次 · 收進相簿   lost: 回相簿 · 換人 · 馬上再來
    const again = ui$('again'), retry = ui$('retry'), team = ui$('resTeam'), hub = ui$('resHub');
    again.style.display = won ? '' : 'none';
    retry.textContent = won ? '再打一次' : '馬上再來';
    retry.className = won ? 'btn btn-glass' : 'btn btn-primary';
    team.style.display = !won && !N.party && DD.UI.has('team') ? '' : 'none';
    hub.textContent = won ? '回據點' : '回相簿';
    resEl.querySelector('.resSide').scrollTop = 0;
    if (won) {
      DD.sfx('photo_develop');
      if (items.length) setTimeout(() => DD.sfx('reward'), 1500);
      if (ups.length) setTimeout(() => { if (DD.UI.isOpen('result')) DD.sfx('level_up'); }, items.length ? 2300 : 1600);
    } else DD.sfx('ui_close');
    // a first win left by 回據點 or 再打一次 still develops in front of the player, the next time the album opens
    if (won && r.fresh && typeof album !== 'undefined') album.devPend = r.nodeId;
  },
});
// Levels as each fight begins, so the result can say who went up (save.js levels them up when the exp comes in).
const resLvAt = {};
DD.bus.on('battle:start', () => {
  const C = (DD.Profile.get() || {}).chars || {};
  for (const k of Object.keys(resLvAt)) delete resLvAt[k];
  for (const id of Object.keys(C)) if (C[id] && C[id].owned) resLvAt[id] = C[id].lv || 1;
});
function resLevelUps(r) {
  const ids = (r.out && r.out.length ? r.out : Object.keys(resLvAt)).filter(id => resLvAt[id] != null);
  return ids.map(id => [id, resLvAt[id], DD.Profile.char(id).lv || 1]).filter(([, a, b]) => b > a);
}
function resLog(on) {                            // the log opens in place, over the result (a drawer), not below it
  ui$('endStats').classList.toggle('on', on);
  ui$('resLogBtn').textContent = on ? '戰鬥紀錄　‹' : '戰鬥紀錄　›';
}
uiOn('resLogBtn', () => resLog(!ui$('endStats').classList.contains('on')));
uiOn('endStats', () => resLog(false), 'ui_back');   // a tap on the drawer folds it away
uiOn('again', () => {
  const r = resRep;
  DD.UI.close('result');
  backToHub(true);
  uiFlash();
  openAlbum(r && r.won && r.fresh ? r.nodeId : null, r ? r.nodeId : null);
}, 'ui_confirm');
uiOn('retry', () => { const r = resRep; DD.UI.close('result'); uiFlash(); DD.Game.retry(r.nodeId); }, 'ui_confirm');
uiOn('resTeam', () => {                          // pick others, then straight back into this photo (no story)
  const r = resRep;
  DD.UI.close('result'); backToHub(true);
  DD.UI.open('team', { thenNode: r.nodeId, retry: true });
}, 'ui_open');
uiOn('resHub', () => {
  const r = resRep;
  DD.UI.close('result'); uiFlash(); backToHub(true);
  if (r && !r.won) openAlbum(null, r.nodeId);      // lost: back to the album, on this photo's page
}, 'ui_back');
