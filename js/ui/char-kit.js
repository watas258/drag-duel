'use strict';
// M1：角色畫面共用的小工具（DD.cx）：建元素、線條圖示、按住連發、小提示、畫面註冊
(() => {
  const cx = DD.cx = {};
  // h('div.cls.cls2', { attrs }, children...)  children: string | Node | array
  cx.h = (sel, attrs, ...kids) => {
    const [tag, ...cls] = sel.split('.');
    const el = document.createElement(tag || 'div');
    if (cls.length) el.className = cls.join(' ');
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('--')) el.style.setProperty(k, v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    const add = k => { if (k == null || k === false) return; if (Array.isArray(k)) k.forEach(add); else el.append(k instanceof Node ? k : document.createTextNode(String(k))); };
    kids.forEach(add);
    return el;
  };
  // append, skipping null / false (Element.append would write "null")
  cx.put = (el, ...kids) => { kids.flat(Infinity).forEach(c => { if (c != null && c !== false) el.append(c); }); return el; };
  cx.sfx = (n, o) => { try { DD.sfx(n, o); } catch (_) { /* no sound yet */ } };
  // ---- line icons (2u lines, round caps, one colour) ----
  const I = {
    back: '<path d="M29 11 L16 24 L29 37"/>',
    close: '<path d="M14 14 L34 34 M34 14 L14 34"/>',
    prev: '<path d="M29 12 L17 24 L29 36"/>',
    next: '<path d="M19 12 L31 24 L19 36"/>',
    tap: '<circle cx="24" cy="26" r="3.6" fill="currentColor" stroke="none"/><circle cx="24" cy="26" r="9.5"/><path d="M10 18 A16 16 0 0 1 38 18" opacity=".55"/>',
    short: '<circle cx="31" cy="15" r="3.6" fill="currentColor" stroke="none"/><path d="M28 18 L18 28"/><path d="M17 20 V29 H26"/>',
    long: '<circle cx="37" cy="10" r="3.6" fill="currentColor" stroke="none"/><path d="M34 13 L11 36"/><path d="M10 26 V37 H21"/><path d="M27 20 l-3 3" opacity=".5"/>',
    hold: '<circle cx="24" cy="24" r="3.6" fill="currentColor" stroke="none"/><path d="M24 9 A15 15 0 1 1 11 31.5"/><path d="M24 9 A15 15 0 0 0 11 31.5" opacity=".3"/>',
    left: '<path d="M8 14 H40" opacity=".45"/><path d="M40 30 H10"/><path d="M17 23 L10 30 L17 37"/>',
    slash: '<path d="M7 31 L41 19"/><path d="M9 22 L21 18 M27 34 L39 30" opacity=".45"/>',
    line: '<circle cx="11" cy="36" r="4"/><circle cx="37" cy="12" r="5" fill="currentColor" stroke="none" opacity=".85"/><path d="M14 33 L32 16" stroke-dasharray="3.5 4"/>',
    down: '<path d="M9 9 H39"/><path d="M24 14 V37"/><path d="M17 30 L24 37 L31 30"/><path d="M9 41 H39" opacity=".45"/>',
    circle: '<path d="M37 17 A15 15 0 1 0 39 27"/><path d="M38 10 V18 H30"/>',
    draw: '<path d="M7 31 L15 23 L21 29 L29 15 L41 20"/>',
    steer: '<path d="M24 24 m-2.5 0 a2.5 2.5 0 1 1 5 0 a6.5 6.5 0 1 1 -13 0 a10.5 10.5 0 1 1 21 0 a14.5 14.5 0 1 1 -29 0"/>',
    link: '<circle cx="10" cy="31" r="5"/><circle cx="24" cy="17" r="5"/><circle cx="38" cy="31" r="5"/><path d="M5 38 Q24 -4 43 38" opacity=".55"/>',
    passive: '<circle cx="24" cy="24" r="7"/><path d="M24 7 V11 M24 37 V41 M7 24 H11 M37 24 H41 M12 12 l3 3 M33 33 l3 3 M12 36 l3 -3 M33 15 l3 -3"/>',
    food_bento: '<rect x="7" y="14" width="34" height="23" rx="3"/><path d="M7 22 H41 M27 22 V37"/><path d="M12 31 q4 -5 9 0"/><path d="M33 28 h3 M33 32 h3"/><path d="M10 9 L38 13" opacity=".6"/>',
    food_can: '<ellipse cx="24" cy="12" rx="12" ry="4"/><path d="M12 12 V35 A12 4 0 0 0 36 35 V12"/><path d="M12 21 A12 4 0 0 0 36 21 M12 28 A12 4 0 0 0 36 28" opacity=".5"/><path d="M21 11 h6"/>',
    food_noodle: '<path d="M10 19 H38 L34 40 H14 Z"/><path d="M7 19 H41"/><path d="M18 13 q2.5 -3 0 -6 M24 13 q2.5 -3 0 -6 M30 13 q2.5 -3 0 -6" opacity=".7"/><path d="M14 27 H34" opacity=".45"/>',
    mat_tape: '<circle cx="21" cy="24" r="13"/><circle cx="21" cy="24" r="5"/><path d="M34 24 H42 L40 30 H33"/>',
    mat_battery: '<rect x="8" y="15" width="28" height="18" rx="2"/><path d="M36 20.5 h3.5 v7 h-3.5"/><path d="M14 24 h7 M17.5 20.5 v7"/><path d="M26 24 h5" opacity=".6"/>',
    mat_wire: '<rect x="6" y="15" width="15" height="17" rx="3"/><path d="M6 19.5 H2 M6 27.5 H2"/><path d="M21 23.5 C33 23.5 29 39 42 36"/>',
    photo_old: '<rect x="7" y="9" width="34" height="30" rx="1"/><rect x="11" y="13" width="26" height="18"/><path d="M41 18 L32 9" opacity=".6"/>',
    key_14: '<circle cx="15" cy="24" r="7"/><path d="M22 24 H41 M35 24 v6 M40 24 v4"/>',
    gear: '',
  };
  // a watch gear (for the breakthrough): n teeth
  I.gear = (() => {
    let d = '', n = 12, R = 19, r = 15;
    for (let i = 0; i < n * 2; i++) {
      const a0 = (i / (n * 2)) * Math.PI * 2, a1 = ((i + 1) / (n * 2)) * Math.PI * 2, rr = i % 2 ? r : R;
      const p = (a, q) => (24 + Math.cos(a) * q).toFixed(2) + ' ' + (24 + Math.sin(a) * q).toFixed(2);
      d += (i ? ' L' : 'M') + p(a0, rr) + ' L' + p(a1, rr);
    }
    return '<path d="' + d + ' Z"/><circle cx="24" cy="24" r="5"/><path d="M24 12 V19 M24 29 V36 M12 24 H19 M29 24 H36" opacity=".55"/>';
  })();
  // items draw with the one icon the whole game uses for them (M2's DD.data.items[id].icon, the bag and the result
  // screen show the same); the shapes in I above are only for when that data isn't there.
  const itemIcon = name => { const it = DD.data.items && DD.data.items[name]; return it && it.icon ? it.icon : null; };
  cx.icon = (name, cls) => {
    const it = itemIcon(name);
    return '<svg class="cx-ico' + (it ? ' is-item' : '') + (cls ? ' ' + cls : '') + '" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="' + (it ? '2.2' : '2.6') +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (it || I[name] || I.tap) + '</svg>';
  };
  cx.iconEl = (name, cls) => { const s = document.createElement('span'); s.className = 'cx-icowrap'; s.innerHTML = cx.icon(name, cls); return s; };
  // item names: M2 defines DD.data.items; these are fallbacks so the screens work on their own
  const ITEM_FB = {
    food_bento: '便利商店便當', food_can: '罐頭', food_noodle: '泡麵', mat_tape: '膠帶', mat_battery: '乾電池', mat_wire: '延長線',
    photo_old: '舊照片', key_14: '14 號的鑰匙',
  };
  cx.itemName = id => (DD.data.items && DD.data.items[id] && DD.data.items[id].name) || ITEM_FB[id] || id;
  cx.shortName = id => cx.itemName(id);     // one name per item everywhere (bag, result, here)
  // ---- input: a tap with sound; a press that repeats while held; a long press ----
  cx.tap = (el, fn, snd) => {
    el.addEventListener('click', e => { e.stopPropagation(); if (snd !== false) cx.sfx(snd || 'ui_tap'); fn(e); });
    return el;
  };
  // hold(el, step) : step() once on press, then again and again (faster) while held. step returns false to stop.
  cx.hold = (el, step, onEnd) => {
    let t = null, n = 0, on = false;
    const stop = () => { if (!on) return; on = false; clearTimeout(t); t = null; el.classList.remove('is-held'); if (onEnd) onEnd(n); };
    const go = () => { if (!on) return; if (step(n++) === false) { stop(); return; } t = setTimeout(go, Math.max(70, 240 - n * 18)); };
    el.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); on = true; n = 0; el.classList.add('is-held'); try { el.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } if (step(n++) === false) { stop(); return; } t = setTimeout(go, 380); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(k => el.addEventListener(k, stop));
    el.addEventListener('click', e => e.stopPropagation());
    el.addEventListener('contextmenu', e => e.preventDefault());
    return el;
  };
  // ---- small notes inside a screen (never a big window) ----
  cx.toast = (root, text, kind) => {
    if (root._toastHost) root = root._toastHost;          // a screen can point its notes at one part of it
    let box = root.querySelector(':scope > .cx-toasts');
    if (!box) { box = cx.h('div.cx-toasts'); root.appendChild(box); }
    const t = cx.h('div.cx-toast' + (kind ? '.is-' + kind : ''), null, text);
    box.appendChild(t);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => t.classList.add('is-out'), 1500);
    setTimeout(() => t.remove(), 1900);
    if (kind === 'err') cx.sfx('ui_error');
  };
  // the system card (S15 style): opens from the middle, waits, fades. Tap to close sooner.
  cx.card = (root, text, sub) => {
    const c = cx.h('div.cx-syscard', null, cx.h('p', null, text), sub ? cx.h('small', null, sub) : null);
    root.appendChild(c);
    const kill = () => { c.classList.add('is-out'); setTimeout(() => c.remove(), 320); };
    c.addEventListener('click', e => { e.stopPropagation(); kill(); });
    setTimeout(kill, sub ? 2600 : 1900);
  };
  cx.fmt = n => (Math.round(n * 10) / 10).toString();
  cx.metaList = () => Object.values(DD.data.meta).sort((a, b) => (a.order || 99) - (b.order || 99));
  cx.skillName = (id, s) => (s.trueName && DD.Profile.flag('qingTrueName') ? s.trueName : s.name);
  // Who can't go out and fight yet: marked 「下一章開放」 (fight: 'next'), or nobody wrote their battle kit yet
  // (齊叔 joins after 1-4 but has no DD.kits.qi). They show in the roster with 「還不能上場」 and never go in a slot.
  cx.NOT_YET = '還不能上場';
  cx.notYet = id => {
    const m = DD.data.meta[id];
    if (!m) return true;
    return m.fight !== true || !(DD.kits && DD.kits[id]);
  };
  cx.notYetWhy = id => (DD.data.meta[id] ? DD.data.meta[id].name : '') + '還不能上場，下一章才會跟著出門。';
  // ---- screens: one root each, stacked above whatever is open ----
  let zTop = 0;
  const apis = new Map();
  cx.screen = (name, build) => {
    const root = cx.h('div.cx-screen.ui', { 'data-screen': name, role: 'dialog', 'aria-modal': 'true' });
    root.innerHTML = '<div class="cx-bg"><i class="cx-rain"></i><i class="cx-rain cx-rain2"></i><i class="cx-vig"></i><i class="cx-grain"></i></div>';
    const frame = cx.h('div.cx-frame');
    root.appendChild(frame);
    document.body.appendChild(root);
    const api = build(root, frame) || {};
    apis.set(name, api);
    let leaveT = 0;
    DD.UI.register(name, {
      el: root, blocking: true,
      open(o) {
        zTop++; root.style.zIndex = String(40 + zTop);
        clearTimeout(leaveT); root.classList.remove('is-leaving');
        cx.sfx('ui_open');
        if (api.open) api.open(o || {});
      },
      close() {
        if (api.close) api.close();
        root.classList.add('is-leaving');
        clearTimeout(leaveT); leaveT = setTimeout(() => root.classList.remove('is-leaving'), 200);
      },
    });
    return api;
  };
  cx.api = name => apis.get(name);
  cx.close = name => { cx.sfx('ui_back'); DD.UI.close(name); };
  cx.isMine = name => apis.has(name);
  // Escape on a computer: step back inside our top screen first (a story sheet), then close it
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const t = DD.UI.top(), a = t && apis.get(t);
    if (!a) return;
    e.preventDefault();
    if (a.back && a.back()) return;
    cx.close(t);
  });
  cx.backBtn = (fn, label) => cx.tap(cx.h('button.cx-round.cx-back', { 'aria-label': label || '返回', html: cx.icon('back') }), fn, false);   // cx.close plays ui_back
})();
