'use strict';
// ---- overlays: the old helpers other files still use, and the pause button -----------------------------------
function show(id) { const el = document.getElementById(id); if (el) el.classList.add('show'); }
function hide(id) { const el = document.getElementById(id); if (el) el.classList.remove('show'); }
const go = () => { paused = false; last = performance.now(); };
const $ = id => document.getElementById(id);
// The pause button opens the settings (with 「重新開始這一場」 in a fight). Only while playing.
$('gear').onclick = e => {
  e.stopPropagation();
  if (uiBlocked()) return;
  DD.sfx('ui_open');
  DD.UI.open('settings');
};
$('gear').innerHTML = '';
