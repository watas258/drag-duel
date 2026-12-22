'use strict';
// ---- the settings / pause sheet (S13) and the rules (S14b). No game numbers here: sound, screen, tutorial, save --
const setEl = ui$('settings');
let setFrom = '';
const inFight = () => !!(G && G.run && G.state !== 'hub');
let setView = 'main';                            // 'main' or 'tut' (the list of tutorial cards)
// Line icons for the tutorial cards (2u strokes, the same family as the dock's).
const TUT_ICO = {
  hub: 'album', link: '<path d="M8 32c6-14 12-14 16-4s10 10 16-4"/><circle cx="8" cy="32" r="3"/><circle cx="24" cy="28" r="3"/><circle cx="40" cy="24" r="3"/>',
  bar: '<path d="M6 24h36"/><path d="M30 16v16"/><circle cx="14" cy="24" r="4"/>', aim: '<circle cx="24" cy="24" r="12"/><path d="M24 6v8M24 34v8M6 24h8M34 24h8"/>',
  def: '<path d="M24 6l14 6v10c0 9-6 16-14 20-8-4-14-11-14-20V12z"/>', ult: '<path d="M26 6L12 28h12l-2 14 14-22H24z"/>',
  rule: '<path d="M12 8h24v32H12z"/><path d="M18 16h12M18 24h12M18 32h7"/>', files: 'files', board: 'tasks', team: 'team',
  anchor: '<path d="M24 8v32M14 18h20M10 30c2 6 8 10 14 10s12-4 14-10"/>', dial: '<circle cx="24" cy="24" r="14"/><path d="M24 24l8-8"/>',
  mi: '<path d="M24 40c-9-6-14-12-14-19a8 8 0 0 1 14-5 8 8 0 0 1 14 5c0 7-5 13-14 19z"/>', heal: '<path d="M24 12v24M12 24h24"/>',
  pushbar: '<path d="M6 24h36"/><path d="M22 16l-8 8 8 8"/>', lamp: '<path d="M18 36h12M20 40h8"/><path d="M24 8a10 10 0 0 1 6 18v6H18v-6a10 10 0 0 1 6-18z"/>',
  zhong: '<path d="M12 30V18a4 4 0 0 1 8 0v-2a4 4 0 0 1 8 0v2a4 4 0 0 1 8 0v12c0 6-4 10-12 10s-12-4-12-10z"/>',
  pull: '<circle cx="14" cy="14" r="5"/><path d="M18 18l8 8"/><path d="M26 26l6 6" stroke-dasharray="2 4"/><path d="M30 38h10M40 28v10"/>',
  bleed: '<path d="M24 8c6 9 10 15 10 21a10 10 0 0 1-20 0c0-6 4-12 10-21z"/><path d="M20 30a4 4 0 0 0 4 4"/>',
};
const tutIco = k => { const v = TUT_ICO[k] || 'check'; return v[0] === '<' ? '<svg class="ico" viewBox="0 0 48 48" aria-hidden="true">' + v + '</svg>' : uiIcon(v); };
// A row you can tap anywhere on to flip its switch.
const setTog = (id, label, sub, on) => '<button class="setRow tog" id="' + id + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '"><span>' + label +
  (sub ? '<small>' + sub + '</small>' : '') + '</span><i class="switch' + (on ? ' on' : '') + '"></i></button>';
// A 5-cell bar like a phone's signal (no numbers): the lit cells are the level; all dark = that track is off.
const setVolRow = (id, k, label, sub) => { const v = uiPrefs[k] || 0;
  return '<div class="setRow"><span>' + label + '<small>' + (v ? sub : '關著。點一格就打開') + '</small></span><div class="vol' + (v ? '' : ' muted') + '" id="' + id + '" data-k="' + k + '" role="group" aria-label="' + label + '">' +
    [1, 2, 3, 4, 5].map(n => '<button class="' + (n <= v ? 'on' : '') + '" data-v="' + n + '" aria-label="' + label + ' ' + n + '／5"></button>').join('') + '</div></div>'; };
const setGo = (id, label, sub, cls) => '<button class="setRow go' + (cls ? ' ' + cls : '') + '" id="' + id + '"><span>' + label + (sub ? '<small>' + sub + '</small>' : '') + '</span><b class="setArr">›</b></button>';
function setRender() {
  const fight = inFight(), body = ui$('setBody');
  let h;
  if (setView === 'tut') {
    h = '<button class="setRow go setUp" id="setUp"><b class="setArr">‹</b><span>重看教學</span></button>' +
      '<div class="setRow"><span>從頭再教一次<small>之後遇到的時候，教學卡會再跳出來一次</small></span><button class="btn btn-glass" id="setTut">重來</button></div>' +
      '<div class="tutList">' + Object.keys(TUT).map(k => '<button class="tutRow" data-k="' + k + '"><i class="tutIco">' + tutIco(k) + '</i><span><b>' + uiEsc(TUT[k][0]) + '</b><small>' + uiEsc(TUT[k][1]) + '</small></span></button>').join('') + '</div>';
  } else {
    const L = '<section class="setSec"><p class="secT">聲音</p>' +
      setVolRow('setVolMusic', 'music', '音樂', '打完、洗照片、升級時的那幾小段') +
      setVolRow('setVolSfx', 'sfx', '音效', '出招、打中、按按鈕') +
      setVolRow('setVolRain', 'rain', '雨聲', '街上和劇情裡一直下著的雨') + '</section>' +
      '<section class="setSec"><p class="secT">畫面與手感</p>' +
      setTog('setBuzz', '震動', '被打中的時候，手機震一下', uiPrefs.buzz !== false) +
      setTog('setEco', '省電模式', '少一層雨、不做霧面，舊手機比較順', uiPrefs.eco) + '</section>';
    let R = '<section class="setSec"><p class="secT">教學與說明</p>' + setGo('setTutList', '重看教學', '每一張教學卡，都可以再看一次') + setGo('setRules', '玩法說明') + '</section>';
    if (fight) R += '<section class="setSec"><p class="secT">這一場</p>' +
      '<div class="setRow"><span>重新開始這一場<small>從第一波重打，不看開頭的劇情</small></span><button class="btn btn-glass" id="setRetry">重來</button></div>' +
      '<div class="setRow"><span>回據點<small>這一場不算數</small></span><button class="btn btn-glass" id="setHub">回去</button></div></section>';
    R += '<section class="setSec"><p class="secT">其他</p>' + setGo('setCredits', '製作名單') +
      (setFrom !== 'title' ? setGo('setTitle', '回到標題', fight ? '這一場不算數' : '') : '') +
      (!fight ? '<div class="setRow danger"><span>清除存檔<small>相簿、角色、道具、委託，全部回到一開始</small></span><button class="btn btn-text danger" id="setReset">清除</button></div>' : '') +
      '</section><p class="setVer cap">雛形 v0.4　' + uiEsc(DD.ver || '') + '</p>';
    h = '<div class="setCols"><div class="setCol">' + L + '</div><div class="setCol">' + R + '</div></div>';
  }
  body.innerHTML = h;
  body.scrollTop = 0;
  const fade = () => body.classList.toggle('more', body.scrollHeight - body.scrollTop - body.clientHeight > 6);
  body.onscroll = fade; requestAnimationFrame(fade);
  if (setView === 'tut') {
    uiOn('setUp', () => { setView = 'main'; setRender(); }, 'ui_back');
    uiOn('setTut', () => { tutReplay(); uiToast('好，之後遇到會再說一次。'); }, 'ui_confirm');
    body.querySelectorAll('.tutRow').forEach(b => uiOn(b, () => tutShow(b.dataset.k), 'ui_open'));
    return;
  }
  // a bar: tap a cell and the bar goes to it; tap the first cell again when it's the only one lit and the track is off
  for (const id of ['setVolMusic', 'setVolSfx', 'setVolRain']) {
    const bar = ui$(id);
    if (!bar) continue;
    const k = bar.dataset.k;
    bar.querySelectorAll('button').forEach(b => { b.onclick = e => {   // the sound comes after, at the new level
      e.stopPropagation();
      const v = +b.dataset.v;
      uiPrefs[k] = v === 1 && uiPrefs[k] === 1 ? 0 : v;
      uiSavePrefs(); setRender();
      DD.sfx(k === 'music' ? (uiPrefs.music ? 'reward' : 'ui_tap') : 'ui_tap');
    }; });
  }
  const flip = (id, k) => uiOn(id, () => { uiPrefs[k] = !(k === 'buzz' ? uiPrefs[k] !== false : uiPrefs[k]); uiSavePrefs(); setRender(); if (k === 'buzz' && uiPrefs.buzz) uiBuzz(30); });
  flip('setBuzz', 'buzz'); flip('setEco', 'eco');
  uiOn('setTutList', () => { setView = 'tut'; setRender(); }, 'ui_open');
  uiOn('setRules', () => DD.UI.open('rules'), 'ui_open');
  uiOn('setCredits', () => DD.UI.open('credits'), 'ui_open');
  if (ui$('setTitle')) uiOn('setTitle', () => { DD.UI.closeAll(); uiFlash(); backToHub(true); DD.UI.open('title'); }, 'ui_back');
  if (fight) {
    uiOn('setRetry', () => { const id = G.run.node.id; DD.UI.close('settings'); uiFlash(); DD.Game.retry(id); }, 'ui_confirm');
    uiOn('setHub', () => { DD.UI.close('settings'); uiFlash(); backToHub(true); }, 'ui_back');
  } else uiOn('setReset', () => setAsk(1), 'ui_open');
}
UI_BACK.settings = () => {                       // back steps out of the confirm box, then the tutorial list
  if (ui$('setConfirm').classList.contains('on')) { setAsk(0); DD.sfx('ui_back'); return true; }
  if (setView !== 'main') { setView = 'main'; setRender(); DD.sfx('ui_back'); return true; }
  return false;
};
// Clearing the save: ask, then hold for two seconds.
let setHoldT = 0;
function setAsk(step) {
  const box = ui$('setConfirm');
  if (!step) { box.classList.remove('on'); box.innerHTML = ''; return; }
  box.classList.add('on');
  if (step === 1) {
    box.innerHTML = '<div class="cf panel cut"><p class="t-h3">全部的進度都會不見。確定嗎？</p><p class="body-s dim">相簿、角色、背包、委託和簡訊，都會回到第一次打開的樣子。</p>' +
      '<div class="row2"><button class="btn btn-glass" id="cfNo">算了</button><button class="btn btn-glass" id="cfYes">確定</button></div></div>';
    uiOn('cfNo', () => setAsk(0), 'ui_back');
    uiOn('cfYes', () => setAsk(2), 'ui_tap');
  } else {
    box.innerHTML = '<div class="cf panel cut"><p class="t-h3">按住 2 秒，清除。</p><p class="body-s dim">放開就不會清。</p>' +
      '<div class="row2"><button class="holdBtn" id="cfHold"><i></i><span>按住清除</span></button></div>' +
      '<div class="row2"><button class="btn btn-text noarrow" id="cfNo">算了</button></div></div>';
    uiOn('cfNo', () => setAsk(0), 'ui_back');
    const hb = ui$('cfHold');
    const stop = () => { clearTimeout(setHoldT); hb.classList.remove('hold'); };
    hb.addEventListener('pointerdown', e => {
      e.preventDefault(); hb.classList.add('hold'); DD.sfx('ui_tap');
      setHoldT = setTimeout(setWipe, 2000);
    });
    hb.addEventListener('pointerup', stop); hb.addEventListener('pointerleave', stop); hb.addEventListener('pointercancel', stop);
  }
}
function setWipe() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('dragduel.') === 0) keys.push(k); }
    keys.forEach(k => localStorage.removeItem(k));
  } catch (_) { /* storage blocked: nothing to clear */ }
  DD.sfx('ui_confirm');
  location.reload();
}
uiScreen('settings', setEl, {
  open(o) {
    setFrom = o.from || '';
    setView = 'main';
    setAsk(0);
    setRender();
    ui$('resume').textContent = setFrom === 'title' ? '關閉' : inFight() ? '回到戰鬥' : '回到遊戲';
    setEl.querySelector('.sheetHead .eyebrow').textContent = inFight() ? '暫停' : '選單';
  },
  close() { setAsk(0); },
});
uiOn('resume', () => DD.UI.close('settings'), 'ui_back');
uiScreen('rules', 'rules', {});
// ---- who made it (S13) ----
const crEl = document.createElement('div');
crEl.id = 'credits'; crEl.className = 'scr ui';
crEl.innerHTML = '<div class="scr-bg"></div><div class="frame"><div class="sheet panel cut rise crSheet">' +
  '<div class="sheetHead"><button class="btn-round" id="crBack" aria-label="返回"></button><div><p class="eyebrow">拖曳招式　雛形 v0.4</p><h1 class="t-h1">製作名單</h1></div></div>' +
  '<div class="sheetBody crBody">' +
  [['企劃・劇情', '拖曳招式製作組'], ['程式・畫面', '拖曳招式製作組'], ['角色與場景', '全部用程式一筆一筆畫出來'], ['聲音', '全部在手機裡即時合成，沒有錄音檔'],
    ['字型', 'Noto Sans TC・Noto Serif TC・JetBrains Mono（裝置上有就用）']]
    .map(([a, b]) => '<div class="crRow"><span class="crK">' + a + '</span><span class="crV">' + b + '</span></div>').join('') +
  '<p class="crEnd hand">颱風夜還開著燈的那幾戶，謝謝你們。</p></div></div></div>';
document.body.insertBefore(crEl, ui$('uiCards'));
uiScreen('credits', crEl, {});
ui$('crBack').innerHTML = uiIcon('back');
uiOn('crBack', () => DD.UI.close('credits'), 'ui_back');
ui$('rulesClose').innerHTML = uiIcon('back');
uiOn('rulesClose', () => DD.UI.close('rules'), 'ui_back');
