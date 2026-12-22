'use strict';
// K3：第一章敵人的樣子（全部用 canvas 畫，不用圖檔）。
//   現代線（停電後的城市）：快爪、連咬、重踏畫成殭屍；回家路上的其他時間線照舊是錯秒獸的圓身體。
//   頭目「回來的」、牠放的小夜燈、序章「暴走的阿拾」、場邊幫手齊叔的耳朵（DD.ears.beaver）、掛在上面的警報器。
//   給別的地方用：DD.foeArt.draw(c, key, x, y, r, { t, seed })（開戰前的敵人預覽、相簿縮圖都能叫）。
// 每個畫法都只用傳進來的 c，不碰全域的 ctx；畫的時候尊重 c.globalAlpha（倒下時引擎會把它調淡）。
(() => {
  const K3 = DD.k3 = DD.k3 || {};
  const foes = DD.data.foes, TAU = Math.PI * 2;
  const cl = (v, a, b) => (v < (a == null ? 0 : a) ? (a == null ? 0 : a) : v > (b == null ? 1 : b) ? (b == null ? 1 : b) : v);
  const ell = (c, x, y, rx, ry, rot) => { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); };
  const circ = (c, x, y, r) => { c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, TAU); };
  function rrp(c, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  const hexN = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  function mix(a, b, t) {
    const A = hexN(a), B = hexN(b), f = i => Math.round(A[i] + (B[i] - A[i]) * t);
    return '#' + ((1 << 24) + (f(0) << 16) + (f(1) << 8) + f(2)).toString(16).slice(1);
  }
  const rgba = (h, a) => { const n = hexN(h); return 'rgba(' + n[0] + ',' + n[1] + ',' + n[2] + ',' + cl(a) + ')'; };
  K3.mix = mix; K3.rgba = rgba;
  // 停電後的小夜燈（meta_spec 第三節）
  const PAL = { lamp: '#F2B45A', lampHi: '#FFD892', lampLo: '#A8692A', rain: '#8FA7B5', text: '#F3EAD8', night: '#0B0F12',
    angry: '#F07A2A', concrete: '#3B4449', asphalt: '#262E33' };
  K3.PAL = PAL;
  const sceneTl = () => (typeof G !== 'undefined' && G ? (G.battle && G.battle.tl) || (G.run && G.run.tl) || null : null);
  const modernNow = () => { const tl = sceneTl(); return !tl || (K3.isModern ? K3.isModern(tl) : tl.id === 'modern'); };
  // 一隻敵人這一格的動作：待機、預告、撲過來、被打、倒下（0～1）
  function poseOf(e, now) {
    const D = typeof G !== 'undefined' && G ? G.def : null, mine = !!(D && D.a && D.a.e === e);
    return {
      t: now / 1000 + (e.uid || 1) * 1.37,
      tell: mine && D.phase === 'tele' ? cl(e.tele || 0) : 0,
      charge: mine && !!D.charge,
      lunge: cl(e.lunge || 0),
      flash: e.flash > 0,
      kb: cl(e.kb || 0),
      die: e.dead ? cl((e.deathT || 0) / 0.45) : 0,
      face: (typeof G !== 'undefined' && G && G.hero && G.hero.x > e.x) ? 1 : -1,   // 朝著主角那一邊（通常是左下）
    };
  }
  // 錯秒獸的舊樣子（其他時間線）：跟引擎沒有自己的畫法時一模一樣
  function oldLook(c, e, x, y) {
    ell(c, x, y, e.r * 0.92, e.r * 1.08);
    c.fillStyle = e.flash > 0 ? '#ffffff' : e.T.color; c.fill();
    c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.stroke();
    c.fillStyle = '#1a1410';
    circ(c, x - e.r * 0.36, y + e.r * 0.2, e.r * 0.1); c.fill();
    circ(c, x + e.r * 0.2, y + e.r * 0.24, e.r * 0.1); c.fill();
  }
  // ---- 共用的小零件 ----------------------------------------------------------------------------------------
  function limb(c, pts, w, col) {                 // 一條手或腳：圓頭的粗線，經過中間的點
    c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = col;
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    if (pts.length === 3) c.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
    else for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.stroke();
  }
  // 混濁的眼睛：沒有瞳孔、淡淡地亮（嚇人但不噁心）
  function cloudyEye(c, x, y, rx, ry, k) {
    ell(c, x, y, rx * 1.9, ry * 1.9); c.fillStyle = 'rgba(214,228,224,' + (0.1 + 0.12 * k) + ')'; c.fill();
    ell(c, x, y, rx, ry); c.fillStyle = 'rgba(222,232,228,' + (0.78 + 0.2 * k) + ')'; c.fill();
    ell(c, x - rx * 0.25, y + ry * 0.15, rx * 0.45, ry * 0.4); c.fillStyle = 'rgba(150,166,166,0.55)'; c.fill();
  }
  // 小夜燈從左上打過來的暖色邊光，雨從右邊打的冷色反光（每隻都有，讓牠們站在同一個夜裡）
  function rim(c, x, y, R, path) {
    const g = c.createLinearGradient(x - R, y - R, x + R * 0.6, y + R * 0.4);
    g.addColorStop(0, rgba(PAL.lamp, 0.7)); g.addColorStop(0.45, rgba(PAL.lamp, 0.12)); g.addColorStop(1, rgba(PAL.lamp, 0));
    path(); c.lineWidth = Math.max(2, R * 0.06); c.strokeStyle = g; c.stroke();
    const h = c.createLinearGradient(x + R, y - R * 0.6, x, y);
    h.addColorStop(0, rgba(PAL.rain, 0.45)); h.addColorStop(1, rgba(PAL.rain, 0));
    path(); c.lineWidth = Math.max(1.5, R * 0.03); c.strokeStyle = h; c.stroke();
  }
  function groundShadow(c, x, y, R, k) { ell(c, x, y, R * 0.82 * k, R * 0.16 * k); c.fillStyle = 'rgba(0,0,0,0.38)'; c.fill(); }
  // 倒下：以腳為軸往後倒、往下沉（引擎同時把整隻調淡）
  function fallIn(c, gx, gy, face, die) {
    if (die <= 0) return;
    const k = easeOut(die);
    c.translate(gx, gy); c.rotate(-face * 1.05 * k); c.scale(1 + 0.08 * k, 1 - 0.25 * k); c.translate(-gx, -gy);
  }

  // ---- 快爪：瘦、跑得快，撲過來抓 ------------------------------------------------------------------------
  // 褪了色的狐狸樣子，破掉的連帽外套，兩隻手很長，爪子長出來。待機時一抽一抽，預告時縮起來把爪子舉高。
  function drawClaw(c, e, x, y, now, P) {
    const R = e.r, f = P.face, t = P.t, A0 = c.globalAlpha;
    const fur = P.flash ? '#f6efe2' : mix(e.T.color, '#6f767a', 0.55), furD = P.flash ? '#e8ddc8' : mix(e.T.color, '#2d3236', 0.62);
    const cloth = P.flash ? '#efe6d4' : '#39444b', clothD = P.flash ? '#e0d6c2' : '#252d32', pants = P.flash ? '#e6dccb' : '#22282c';
    const tw = Math.sin(t * 13) * Math.sin(t * 3.1) * 0.018 * R * (1 - P.tell);     // 抽一下
    const crouch = 0.07 * R * P.tell, lean = -f * 0.1 * R * P.tell, reach = f * 0.34 * R * P.lunge;
    const gy = y + R * 0.98;
    groundShadow(c, x, gy, R, 1 - 0.3 * P.die);
    c.save();
    fallIn(c, x, gy, f, P.die);
    c.translate(tw, crouch);
    if (P.kb) { c.translate(x, gy); c.scale(1 + 0.05 * P.kb, 1 - 0.05 * P.kb); c.translate(-x, -gy); }
    const X = dx => x + f * dx * R;                // 往主角那邊是正的
    const hip = [X(-0.1) + lean * 0.3, y + R * 0.26], sh = [X(0.12) + lean, y - R * 0.36], head = [X(0.36) + lean * 1.2 + reach * 0.4, y - R * 0.5];
    // 腳：細，膝蓋往外
    limb(c, [hip, [X(-0.34), y + R * 0.62], [X(-0.22), gy - 2]], R * 0.12, pants);
    limb(c, [hip, [X(0.06), y + R * 0.6], [X(0.24), gy - 2]], R * 0.12, pants);
    ell(c, X(-0.26), gy - R * 0.03, R * 0.12, R * 0.05); c.fillStyle = furD; c.fill();
    ell(c, X(0.3), gy - R * 0.03, R * 0.13, R * 0.05); c.fill();
    // 後面那隻手：垂著晃
    const sw = Math.sin(t * 2.3) * 0.05 * R;
    limb(c, [[X(-0.02) + lean, y - R * 0.34], [X(-0.1) + sw, y - R * 0.02], [X(0.08) + sw, y + R * 0.2]], R * 0.1, furD);
    // 身體：駝背的連帽外套，下擺破成鋸齒
    const body = () => {
      c.beginPath();
      c.moveTo(sh[0] + f * R * 0.08, sh[1] + R * 0.04);
      c.quadraticCurveTo(X(-0.12) + lean, y - R * 0.66, X(-0.32) + lean * 0.6, y - R * 0.12);
      c.quadraticCurveTo(X(-0.36), y + R * 0.16, X(-0.3), y + R * 0.34);
      for (let i = 0; i <= 5; i++) c.lineTo(X(-0.3 + i * 0.09), y + R * (0.34 + (i % 2 ? -0.07 : 0.02)));
      c.quadraticCurveTo(X(0.22) + lean * 0.5, y + R * 0.05, sh[0] + f * R * 0.08, sh[1] + R * 0.04);
      c.closePath();
    };
    body(); c.fillStyle = cloth; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.stroke();
    c.beginPath(); c.moveTo(X(-0.14) + lean, y - R * 0.5); c.quadraticCurveTo(X(-0.26), y - R * 0.3, X(-0.18), y - R * 0.08);   // 帽子垂在背上
    c.lineWidth = R * 0.05; c.strokeStyle = clothD; c.stroke();
    c.beginPath(); c.moveTo(X(0.02), y + R * 0.1); c.lineTo(X(0.12), y + R * 0.2); c.lineTo(X(0.02), y + R * 0.26);         // 破洞
    c.fillStyle = furD; c.fill();
    rim(c, x, y, R, body);
    // 頭：尖耳朵（一隻缺了一角），短吻，眼睛混濁
    const hx = head[0], hy = head[1] + Math.sin(t * 1.7) * 0.02 * R, tilt = f * (0.18 + 0.1 * Math.sin(t * 0.9)) - f * 0.2 * P.tell;
    c.save(); c.translate(hx, hy); c.rotate(tilt);
    c.fillStyle = fur; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-R * 0.2, -R * 0.12); c.lineTo(-R * 0.3, -R * 0.46); c.lineTo(-R * 0.04, -R * 0.22); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(R * 0.04, -R * 0.2); c.lineTo(R * 0.14, -R * 0.42); c.lineTo(R * 0.2, -R * 0.34); c.lineTo(R * 0.24, -R * 0.38); c.lineTo(R * 0.22, -R * 0.12); c.closePath(); c.fill(); c.stroke();
    ell(c, 0, 0, R * 0.25, R * 0.22); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(f * R * 0.12, -R * 0.04); c.quadraticCurveTo(f * R * 0.42, R * 0.02, f * R * 0.36, R * 0.12);   // 吻
    c.quadraticCurveTo(f * R * 0.2, R * 0.16, f * R * 0.06, R * 0.12); c.closePath(); c.fill(); c.stroke();
    circ(c, f * R * 0.38, R * 0.06, R * 0.035); c.fillStyle = '#1b1d1e'; c.fill();
    c.beginPath(); c.moveTo(f * R * 0.1, R * 0.12); c.lineTo(f * R * 0.3, R * (0.13 + 0.05 * P.tell)); c.lineWidth = 2; c.strokeStyle = '#141617'; c.stroke();
    cloudyEye(c, f * R * 0.1, -R * 0.05, R * 0.055, R * 0.045, P.tell);
    cloudyEye(c, -f * R * 0.06, -R * 0.07, R * 0.045, R * 0.04, P.tell);
    c.restore();
    // 前面那隻手：長，爪子舉起來（預告時更高，撲的時候往前抓）
    const up = 0.3 * P.tell - 0.12 * P.lunge;
    const s0 = [X(0.18) + lean, y - R * 0.3], el = [X(0.44) + lean + reach * 0.5, y - R * (0.08 + up)], hd = [X(0.72) + lean + reach, y - R * (0.22 + up * 1.4)];
    limb(c, [s0, el, hd], R * 0.11, fur);
    c.lineWidth = Math.max(2, R * 0.035); c.strokeStyle = P.flash ? '#ffffff' : '#e9e2cf'; c.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      c.beginPath(); c.moveTo(hd[0], hd[1] + i * R * 0.05);
      c.quadraticCurveTo(hd[0] + f * R * 0.14, hd[1] + i * R * 0.06 - R * 0.06, hd[0] + f * R * 0.2, hd[1] + i * R * 0.09 + R * 0.02);
      c.stroke();
    }
    if (P.lunge > 0.25) {                          // 抓過去的三道痕（暖白，不是血）
      c.globalAlpha = A0 * cl((P.lunge - 0.25) / 0.5) * 0.8;
      c.lineWidth = Math.max(2, R * 0.05); c.strokeStyle = '#fff2d6';
      for (let i = 0; i < 3; i++) {
        c.beginPath(); c.arc(hd[0] - f * R * 0.1, hd[1] + R * 0.1 + i * R * 0.1, R * (0.45 + i * 0.05), f > 0 ? -0.9 : Math.PI - 0.2, f > 0 ? 0.2 : Math.PI + 0.9);
        c.stroke();
      }
      c.globalAlpha = A0;
    }
    c.restore();
  }

  // ---- 連咬：咬住不放，一下咬兩口 -------------------------------------------------------------------------
  // 雜種狗的樣子，長嘴，一隻耳朵立著一隻垂著；外送外套（反光條掉了一半）。預告時嘴巴張大，撲過來咬兩下。
  function drawBite(c, e, x, y, now, P) {
    const R = e.r, f = P.face, t = P.t;
    const fur = P.flash ? '#f6efe2' : mix(e.T.color, '#707672', 0.6), furD = P.flash ? '#e8ddc8' : mix(e.T.color, '#272c2a', 0.62);
    const cloth = P.flash ? '#efe6d4' : '#4b3e31', clothD = P.flash ? '#e0d6c2' : '#30281f';
    const gy = y + R * 0.98, bob = Math.sin(t * 2.1) * 0.025 * R;
    const snap = P.lunge > 0 ? Math.abs(Math.sin(P.lunge * Math.PI * 2)) : 0;          // 咬兩口
    const jaw = cl(0.08 + 0.05 * Math.sin(t * 9) * (1 - P.tell) + 0.62 * P.tell * (1 - P.lunge) + 0.5 * snap, 0, 0.75);
    const fwd = f * 0.22 * R * P.lunge;
    groundShadow(c, x, gy, R, 1 - 0.3 * P.die);
    c.save();
    fallIn(c, x, gy, f, P.die);
    if (P.kb) { c.translate(x, gy); c.scale(1 + 0.05 * P.kb, 1 - 0.05 * P.kb); c.translate(-x, -gy); }
    c.translate(0, bob);
    const X = dx => x + f * dx * R;
    // 腳：短、彎
    limb(c, [[X(-0.16), y + R * 0.3], [X(-0.3), y + R * 0.66], [X(-0.2), gy - 2]], R * 0.14, '#24292b');
    limb(c, [[X(0.1), y + R * 0.3], [X(0.18), y + R * 0.66], [X(0.32), gy - 2]], R * 0.14, '#24292b');
    // 身體：寬一點、往前傾
    const body = () => {
      c.beginPath();
      c.moveTo(X(0.26) + fwd * 0.4, y - R * 0.34);
      c.quadraticCurveTo(X(-0.1), y - R * 0.6, X(-0.4), y - R * 0.18);
      c.quadraticCurveTo(X(-0.46), y + R * 0.2, X(-0.3), y + R * 0.38);
      c.lineTo(X(0.22), y + R * 0.38);
      c.quadraticCurveTo(X(0.36) + fwd * 0.3, y + R * 0.02, X(0.26) + fwd * 0.4, y - R * 0.34);
      c.closePath();
    };
    body(); c.fillStyle = cloth; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.stroke();
    c.save(); body(); c.clip();                    // 反光條：掉了一半
    c.fillStyle = P.flash ? '#ffffff' : 'rgba(176,178,160,0.55)';
    c.fillRect(Math.min(X(-0.5), X(0.05)), y + R * 0.08, Math.abs(X(0.05) - X(-0.5)), R * 0.06);
    c.fillStyle = clothD; c.fillRect(Math.min(X(-0.5), X(0.5)), y + R * 0.3, R, R * 0.1);
    c.restore();
    rim(c, x, y, R, body);
    // 手：短，往前抓
    const ar = 0.12 * P.tell + 0.2 * P.lunge;
    limb(c, [[X(0.12), y - R * 0.22], [X(0.36 + ar), y - R * 0.02], [X(0.5 + ar) + fwd * 0.5, y - R * 0.12]], R * 0.12, fur);
    limb(c, [[X(-0.12), y - R * 0.24], [X(0.08 + ar * 0.5), y + R * 0.08], [X(0.3 + ar) + fwd * 0.4, y + R * 0.04]], R * 0.11, furD);
    // 頭：長嘴，嘴巴開合
    const hx = X(0.3) + fwd, hy = y - R * 0.46 + R * 0.06 * P.tell;
    c.save(); c.translate(hx, hy); c.rotate(f * (0.12 + 0.04 * Math.sin(t * 1.3)));
    c.fillStyle = fur; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-f * R * 0.16, -R * 0.12); c.lineTo(-f * R * 0.22, -R * 0.44); c.lineTo(-f * R * 0.02, -R * 0.2); c.closePath(); c.fill(); c.stroke();  // 立著的耳朵
    c.beginPath(); c.moveTo(f * R * 0.04, -R * 0.18); c.quadraticCurveTo(f * R * 0.2, -R * 0.26, f * R * 0.18, R * 0.04);                      // 垂著的耳朵
    c.quadraticCurveTo(f * R * 0.1, -R * 0.02, f * R * 0.04, -R * 0.18); c.fillStyle = furD; c.fill(); c.stroke();
    c.fillStyle = fur;
    ell(c, 0, 0, R * 0.25, R * 0.22); c.fill(); c.stroke();
    // 上顎
    c.beginPath(); c.moveTo(f * R * 0.08, -R * 0.08); c.lineTo(f * R * 0.5, -R * 0.02); c.quadraticCurveTo(f * R * 0.56, R * 0.04, f * R * 0.48, R * 0.07);
    c.lineTo(f * R * 0.1, R * 0.08); c.closePath(); c.fill(); c.stroke();
    circ(c, f * R * 0.52, -R * 0.0, R * 0.04); c.fillStyle = '#1b1d1e'; c.fill();
    // 下顎：繞著嘴角轉開
    c.save(); c.translate(f * R * 0.1, R * 0.08); c.rotate(f * jaw);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(f * R * 0.36, 0); c.quadraticCurveTo(f * R * 0.38, R * 0.08, f * R * 0.3, R * 0.1); c.lineTo(0, R * 0.08); c.closePath();
    c.fillStyle = furD; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.45)'; c.stroke();
    c.restore();
    if (jaw > 0.15) {                              // 嘴裡：暗，牙齒是暖白的小三角（不是血）
      c.beginPath(); c.moveTo(f * R * 0.1, R * 0.08); c.lineTo(f * R * 0.46, R * 0.07);
      c.lineTo(f * R * (0.1 + 0.34 * Math.cos(jaw)), R * (0.08 + 0.34 * Math.sin(jaw))); c.closePath();
      c.fillStyle = '#141112'; c.fill();
      c.fillStyle = P.flash ? '#ffffff' : '#e6dcc4';
      for (let i = 0; i < 3; i++) {
        const tx = f * R * (0.18 + i * 0.1);
        c.beginPath(); c.moveTo(tx, R * 0.07); c.lineTo(tx + f * R * 0.03, R * 0.13); c.lineTo(tx + f * R * 0.06, R * 0.07); c.fill();
      }
    }
    cloudyEye(c, f * R * 0.12, -R * 0.06, R * 0.055, R * 0.045, P.tell);
    cloudyEye(c, -f * R * 0.04, -R * 0.08, R * 0.045, R * 0.04, P.tell);
    c.restore();
    c.restore();
  }

  // ---- 重踏：腫起來的大個子，走得慢，一踩很痛 ----------------------------------------------------------------
  // 撐到快破的雨衣、扣子掉了；小小的頭陷在肩膀裡。預告時一隻腳慢慢抬起來，撲的時候踩下去（地面一圈震波）。
  function drawStomp(c, e, x, y, now, P) {
    const R = e.r, f = P.face, t = P.t, A0 = c.globalAlpha;
    const fur = P.flash ? '#f6efe2' : mix(e.T.color, '#77706f', 0.6), furD = P.flash ? '#e8ddc8' : mix(e.T.color, '#2b2729', 0.6);
    const coat = P.flash ? '#efe6d4' : '#5b6046', coatD = P.flash ? '#e2d9c4' : '#3c402e';
    const gy = y + R * 0.98, heave = Math.sin(t * 2.6) * 0.03;
    const lift = P.tell * (1 - P.lunge) * 0.34 * R, slam = P.lunge;
    groundShadow(c, x, gy, R * 1.15, 1 - 0.3 * P.die);
    if (slam > 0.5) {                              // 踩下去：地上一圈
      const k = (slam - 0.5) / 0.5;
      ell(c, x + f * R * 0.3, gy, R * (0.6 + 0.6 * (1 - k)), R * (0.12 + 0.12 * (1 - k)));
      c.lineWidth = 4; c.strokeStyle = 'rgba(243,234,216,' + 0.5 * k + ')'; c.stroke();
    }
    c.save();
    fallIn(c, x, gy, f, P.die);
    if (P.kb) { c.translate(x, gy); c.scale(1 + 0.04 * P.kb, 1 - 0.04 * P.kb); c.translate(-x, -gy); }
    c.translate(x, gy); c.scale(1 + heave * 0.5, 1 - heave * 0.4 - 0.05 * P.tell); c.translate(-x, -gy);   // 喘
    const X = dx => x + f * dx * R;
    // 腳：粗短。前面那隻會抬起來
    limb(c, [[X(-0.2), y + R * 0.4], [X(-0.28), y + R * 0.7], [X(-0.26), gy - R * 0.06]], R * 0.22, '#262a27');
    limb(c, [[X(0.18), y + R * 0.4], [X(0.3), y + R * 0.66 - lift * 0.6], [X(0.32), gy - R * 0.06 - lift]], R * 0.22, '#262a27');
    rrp(c, X(-0.26) - R * 0.16, gy - R * 0.12, R * 0.32, R * 0.12, R * 0.05); c.fillStyle = furD; c.fill();
    rrp(c, X(0.32) - R * 0.17, gy - R * 0.13 - lift, R * 0.34, R * 0.13, R * 0.05); c.fill();
    // 手：粗，垂在兩邊
    limb(c, [[X(-0.4), y - R * 0.2], [X(-0.6), y + R * 0.14], [X(-0.5), y + R * 0.42]], R * 0.17, furD);
    // 身體：撐開的雨衣
    const body = () => { ell(c, x, y + R * 0.06, R * 0.62, R * 0.6); };
    body(); c.fillStyle = coat; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.stroke();
    c.save(); body(); c.clip();
    ell(c, X(0.12), y + R * 0.2, R * 0.3, R * 0.36); c.fillStyle = fur; c.fill();         // 雨衣撐不住，肚子露出來
    c.lineWidth = 3; c.strokeStyle = coatD;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(X(-0.15 + i * 0.03), y - R * 0.3 + i * R * 0.25); c.lineTo(X(-0.05 + i * 0.03), y - R * 0.26 + i * R * 0.25); c.stroke(); }  // 繃開的縫
    c.fillStyle = coatD; c.fillRect(Math.min(X(-0.7), X(0.7)), y + R * 0.38, R * 1.4, R * 0.08);  // 綁著的繩子
    c.restore();
    circ(c, X(-0.12), y - R * 0.12, R * 0.035); c.fillStyle = '#8f8a6a'; c.fill();                      // 只剩一顆扣子
    rim(c, x, y + R * 0.06, R * 0.62, body);
    limb(c, [[X(0.38), y - R * 0.22], [X(0.58), y + R * 0.08 - P.tell * R * 0.1], [X(0.54), y + R * 0.36 - P.tell * R * 0.2]], R * 0.18, fur);
    // 頭：小、陷在肩膀裡，圓耳朵
    const hx = X(0.12), hy = y - R * 0.52 + Math.sin(t * 2.6) * 0.02 * R;
    c.fillStyle = fur; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 3;
    circ(c, hx - R * 0.16, hy - R * 0.14, R * 0.08); c.fill(); c.stroke();
    circ(c, hx + R * 0.16, hy - R * 0.15, R * 0.08); c.fill(); c.stroke();
    ell(c, hx, hy, R * 0.22, R * 0.19); c.fill(); c.stroke();
    ell(c, hx + f * R * 0.1, hy + R * 0.06, R * 0.1, R * 0.07); c.fillStyle = furD; c.fill();             // 鼻頭
    circ(c, hx + f * R * 0.14, hy + R * 0.05, R * 0.025); c.fillStyle = '#18191a'; c.fill();
    cloudyEye(c, hx + f * R * 0.02, hy - R * 0.04, R * 0.04, R * 0.035, P.tell);
    cloudyEye(c, hx - f * R * 0.1, hy - R * 0.05, R * 0.035, R * 0.032, P.tell);
    c.beginPath(); c.moveTo(hx - f * R * 0.04, hy + R * 0.12); c.lineTo(hx + f * R * 0.12, hy + R * (0.12 + 0.04 * P.tell));
    c.lineWidth = 2; c.strokeStyle = '#141617'; c.stroke();
    c.restore();
    c.globalAlpha = A0;
  }

  // ---- 頭目「回來的」 ---------------------------------------------------------------------------------------
  // 水泥殼（嵌著購物車輪子、半塊路牌、泡爛的布偶、沒亮的插座小夜燈），手腕被黑色棘輪綁帶綁著、大扣環，
  // 兩隻手圍成一個空空的圈（抱著不在的人）。光只從手臂之間漏出來：圈裡是一盞月亮形的小夜燈，一明一暗地呼吸。
  // 頭低著，靠在一個不存在的肩膀上。第二段：懷裡的東西掉在腳邊。第三段：綁帶斷了、手打開，抬起頭是睡著的臉，頭上捲著髮捲。
  // 不用：尖刺、兜帽、十字架、發光的胸口、交叉的手、發光的裂縫、光做的臉、橘色綁帶。
  const BACK_FUR = '#8a8478';
  function backArms(c, x, y, R, P, st) {
    const fur = P.flash ? '#f6efe2' : BACK_FUR, furD = P.flash ? '#e8ddc8' : '#5f5a52';
    if (!st.open) {
      // 空空的圈：兩隻手從肩膀繞到前面，在下面手腕碰在一起，被綁帶綁住
      const cx = x - R * 0.04, cy = y + R * 0.2 - st.lean * R * 0.06, rx = Math.max(0.1, R * (0.56 - st.squeeze * 0.06)), ry = Math.max(0.1, R * (0.36 - st.squeeze * 0.04));   // 半徑不能是負的（FX.badEllipse）
      c.lineCap = 'round'; c.lineWidth = R * 0.2; c.strokeStyle = furD;
      c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95, false); c.stroke();      // 後面那一半（被身體擋住一點）
      c.strokeStyle = fur;
      c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.08, Math.PI * 0.46, false); c.stroke();
      c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.54, Math.PI * 0.92, false); c.stroke();
      c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.4)';
      c.beginPath(); c.ellipse(cx, cy, rx + R * 0.1, ry + R * 0.1, 0, Math.PI * 0.08, Math.PI * 0.92, false); c.stroke();
      // 綁帶：黑色、兩圈，大扣環（金屬灰，不是橘色）
      const bx = cx, by = cy + ry;
      for (const off of [-0.07, 0.07]) {
        rrp(c, bx + off * R - R * 0.05, by - R * 0.12, R * 0.1, R * 0.24, R * 0.03); c.fillStyle = '#111315'; c.fill();
      }
      rrp(c, bx - R * 0.11, by - R * 0.05, R * 0.22, R * 0.1, R * 0.025); c.fillStyle = '#6d7275'; c.fill();
      c.lineWidth = 2; c.strokeStyle = '#2a2d2f'; c.stroke();
      c.fillStyle = '#9aa0a3'; c.fillRect(bx - R * 0.07, by - R * 0.03, R * 0.14, R * 0.025);
      c.beginPath(); c.moveTo(bx + R * 0.04, by + R * 0.05); c.quadraticCurveTo(bx + R * 0.1, by + R * 0.24, bx + R * 0.02, by + R * 0.34);   // 多出來的帶子垂著
      c.lineWidth = R * 0.05; c.strokeStyle = '#111315'; c.stroke();
      return { cx, cy, rx, ry };
    }
    // 第三段：綁帶斷了，手往兩邊打開（像要抱住你）
    const reach = 0.14 * st.lean + (st.home ? 0.12 : 0);
    for (const s of [-1, 1]) {
      const sx = x + s * R * 0.34, sy = y - R * 0.18;
      const ex = x + s * R * (0.74 + reach), ey = y + R * 0.04, hx = x + s * R * (0.86 + reach), hy = y - R * (0.18 + 0.08 * Math.sin(P.t * 1.1 + s));
      limb(c, [[sx, sy], [ex, ey], [hx, hy]], R * 0.19, s < 0 ? fur : furD);
      rrp(c, hx - R * 0.06, hy - R * 0.04, R * 0.12, R * 0.1, R * 0.02); c.fillStyle = '#111315'; c.fill();     // 斷掉的綁帶還綁在手腕上
      c.beginPath(); c.moveTo(hx, hy + R * 0.05); c.quadraticCurveTo(hx + s * R * 0.08, hy + R * 0.22, hx + s * R * 0.02, hy + R * 0.32 + Math.sin(P.t * 2 + s) * R * 0.03);
      c.lineWidth = R * 0.045; c.strokeStyle = '#111315'; c.stroke();
    }
    return null;
  }
  function moonLamp(c, x, y, s, glow, lit) {       // 月亮形的插座小夜燈：彎月＋小插頭
    if (lit > 0) {
      const g = c.createRadialGradient(x, y, 2, x, y, s * 3.2);
      g.addColorStop(0, 'rgba(255,216,146,' + 0.55 * glow * lit + ')'); g.addColorStop(0.5, 'rgba(242,180,90,' + 0.18 * glow * lit + ')'); g.addColorStop(1, 'rgba(242,180,90,0)');
      c.fillStyle = g; c.fillRect(x - s * 3.2, y - s * 3.2, s * 6.4, s * 6.4);
    }
    c.save();
    c.beginPath(); c.arc(x, y, s, 0, TAU); c.arc(x + s * 0.45, y - s * 0.2, s * 0.85, 0, TAU, true); c.closePath();
    c.fillStyle = lit > 0 ? mix('#8c8270', '#FFE7B5', cl(0.35 + 0.65 * glow * lit)) : '#8c8270'; c.fill('evenodd');
    c.restore();
    rrp(c, x - s * 0.28, y + s * 0.82, s * 0.56, s * 0.34, s * 0.08); c.fillStyle = '#d9d2c2'; c.fill();
    c.fillStyle = '#9a9384'; c.fillRect(x - s * 0.16, y + s * 1.14, s * 0.08, s * 0.18); c.fillRect(x + s * 0.08, y + s * 1.14, s * 0.08, s * 0.18);
  }
  function drawBack(c, e, x, y, now, P) {
    const R = e.r, t = P.t, A0 = c.globalAlpha, ks = e.ks || {};
    const ph = e.phase == null ? -1 : e.phase, dropped = ph >= 0, open = ph >= 1 || ks.open;
    const breath = 0.5 + 0.5 * Math.sin(t * 1.75);
    const st = { open, lean: Math.max(P.tell, P.lunge), squeeze: Math.max(P.lunge, P.die * 1.6), home: !!ks.open };   // 倒下時手縮回來
    const gy = y + R * 1.0;
    // 地上：影子；第二段起，掉下來的輪子和半塊路牌
    groundShadow(c, x, gy, R * 1.25, 1);
    if (dropped) {
      c.save(); c.translate(x - R * 0.9, gy - R * 0.06); c.rotate(-0.25);
      rrp(c, -R * 0.26, -R * 0.1, R * 0.52, R * 0.2, R * 0.03); c.fillStyle = '#2f5e8f'; c.fill();
      c.fillStyle = '#e8eef0'; c.fillRect(-R * 0.18, -R * 0.02, R * 0.22, R * 0.03);
      c.beginPath(); c.moveTo(R * 0.04, -R * 0.06); c.lineTo(R * 0.12, R * 0.0); c.lineTo(R * 0.04, R * 0.06); c.fill();
      c.restore();
      circ(c, x + R * 0.92, gy - R * 0.1, R * 0.12); c.fillStyle = '#1d1f20'; c.fill();
      c.lineWidth = 3; c.strokeStyle = '#6c7174'; c.stroke();
      circ(c, x + R * 0.92, gy - R * 0.1, R * 0.04); c.fillStyle = '#6c7174'; c.fill();
    }
    c.save();
    const lean = st.lean * R * 0.05;
    c.translate(0, lean + (ks.dropT && now - ks.dropT < 700 ? Math.sin((now - ks.dropT) / 40) * R * 0.02 : 0));
    if (P.kb) { c.translate(x, gy); c.scale(1 + 0.03 * P.kb, 1 - 0.03 * P.kb); c.translate(-x, -gy); }
    // 水泥殼：不規則的一大塊背在身上
    const shell = () => {
      c.beginPath();
      c.moveTo(x - R * 0.98, y + R * 0.36);
      c.quadraticCurveTo(x - R * 1.06, y - R * 0.3, x - R * 0.7, y - R * 0.72);
      c.quadraticCurveTo(x - R * 0.3, y - R * 1.02, x + R * 0.18, y - R * 0.96);
      c.quadraticCurveTo(x + R * 0.78, y - R * 0.88, x + R * 0.96, y - R * 0.32);
      c.quadraticCurveTo(x + R * 1.04, y + R * 0.12, x + R * 0.86, y + R * 0.42);
      c.closePath();
    };
    shell();
    const sg = c.createLinearGradient(x - R, y - R, x + R * 0.6, y + R * 0.5);
    sg.addColorStop(0, P.flash ? '#f2ece0' : '#6b6e6a'); sg.addColorStop(1, P.flash ? '#e0d8c8' : '#3e4241');
    c.fillStyle = sg; c.fill(); c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,0.5)'; c.stroke();
    c.save(); shell(); c.clip();
    const sr = seeded(41);
    for (let i = 0; i < 14; i++) { ell(c, x - R + sr() * R * 2, y - R + sr() * R * 1.4, R * (0.05 + sr() * 0.09), R * (0.03 + sr() * 0.05), sr() * 3); c.fillStyle = 'rgba(30,32,32,' + (0.25 + sr() * 0.3) + ')'; c.fill(); }
    c.restore();
    // 嵌在殼上的東西
    if (!dropped) {                                // 購物車輪子、半塊路牌（第二段掉下來）
      c.save(); c.translate(x + R * 0.62, y - R * 0.56); c.rotate(0.3);
      circ(c, 0, 0, R * 0.15); c.fillStyle = '#1d1f20'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#6c7174'; c.stroke();
      c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(i * 1.57 + t * 0.2) * R * 0.13, Math.sin(i * 1.57 + t * 0.2) * R * 0.13); c.stroke(); }
      c.fillStyle = '#7d8285'; c.fillRect(-R * 0.03, -R * 0.3, R * 0.06, R * 0.16);
      c.restore();
      c.save(); c.translate(x - R * 0.74, y - R * 0.2); c.rotate(-0.5);
      c.beginPath(); c.moveTo(-R * 0.3, -R * 0.1); c.lineTo(R * 0.18, -R * 0.1); c.lineTo(R * 0.1, R * 0.02); c.lineTo(R * 0.2, R * 0.12); c.lineTo(-R * 0.3, R * 0.12); c.closePath();
      c.fillStyle = P.flash ? '#e8eef0' : '#2f5e8f'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(0,0,0,0.4)'; c.stroke();
      c.fillStyle = '#d9e2e6'; c.fillRect(-R * 0.24, -R * 0.01, R * 0.26, R * 0.03);
      c.restore();
    }
    // 泡爛的布偶（垂著一隻耳朵）
    c.save(); c.translate(x - R * 0.36, y - R * 0.86); c.rotate(-0.2 + Math.sin(t * 0.8) * 0.03);
    ell(c, 0, 0, R * 0.12, R * 0.1); c.fillStyle = P.flash ? '#f2ece0' : '#9c8a86'; c.fill();
    ell(c, -R * 0.07, -R * 0.12, R * 0.035, R * 0.09, -0.3); c.fill();
    ell(c, R * 0.09, -R * 0.03, R * 0.03, R * 0.09, 1.2); c.fill();
    circ(c, -R * 0.03, -R * 0.01, R * 0.014); c.fillStyle = '#2a2424'; c.fill(); circ(c, R * 0.04, -R * 0.0, R * 0.014); c.fill();
    c.fillStyle = 'rgba(80,96,104,0.45)'; ell(c, 0, R * 0.05, R * 0.1, R * 0.04); c.fill();     // 水漬
    c.restore();
    // 沒亮的插座小夜燈，一顆一顆嵌在殼上
    for (const [ox, oy, rot] of [[0.12, -0.84, 0.2], [0.42, -0.24, -0.4], [-0.56, -0.56, 0.6], [0.74, -0.08, 0.9]]) {
      c.save(); c.translate(x + ox * R, y + oy * R); c.rotate(rot);
      rrp(c, -R * 0.06, -R * 0.07, R * 0.12, R * 0.14, R * 0.03); c.fillStyle = '#b9b3a4'; c.fill();
      circ(c, 0, -R * 0.01, R * 0.035); c.fillStyle = '#7a7568'; c.fill();
      c.restore();
    }
    // 身體（殼底下），灰色的毛
    const body = () => { ell(c, x, y + R * 0.08, R * 0.6, R * 0.62); };
    body(); c.fillStyle = P.flash ? '#f6efe2' : '#77726a'; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.stroke();
    rim(c, x, y + R * 0.08, R * 0.6, body);
    // 頭
    const hx = x + (open ? 0 : R * 0.16), hy = y - R * (open ? 0.56 : 0.42) + Math.sin(t * 1.75) * R * 0.015;
    const tilt = open ? -0.08 + Math.sin(t * 0.7) * 0.05 : 0.5 + 0.04 * Math.sin(t * 0.9);   // 靠在一個不存在的肩膀上
    c.save(); c.translate(hx, hy); c.rotate(tilt);
    const furH = P.flash ? '#f6efe2' : '#8a8478';
    c.fillStyle = furH; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 3;
    circ(c, -R * 0.2, -R * 0.2, R * 0.08); c.fill(); c.stroke();
    circ(c, R * 0.2, -R * 0.2, R * 0.08); c.fill(); c.stroke();
    ell(c, 0, 0, R * 0.28, R * 0.25); c.fill(); c.stroke();
    // 髮捲：粉的、藍的、黃的（褪了色）
    for (const [ox, oy, col] of [[-0.14, -0.2, '#c99aa3'], [0.0, -0.25, '#93a9bd'], [0.14, -0.2, '#cdb77f']]) {
      rrp(c, ox * R - R * 0.06, oy * R - R * 0.04, R * 0.12, R * 0.08, R * 0.035); c.fillStyle = P.flash ? '#ffffff' : col; c.fill();
      c.lineWidth = 1.5; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.stroke();
      c.beginPath(); c.moveTo(ox * R - R * 0.03, oy * R - R * 0.04); c.lineTo(ox * R - R * 0.03, oy * R + R * 0.04); c.stroke();
    }
    if (open) {                                    // 抬起頭：睡著的臉
      c.lineWidth = 3; c.strokeStyle = '#2b2622'; c.lineCap = 'round';
      c.beginPath(); c.arc(-R * 0.1, R * 0.0, R * 0.055, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      c.beginPath(); c.arc(R * 0.1, R * 0.0, R * 0.055, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      ell(c, 0, R * 0.1, R * 0.07, R * 0.05); c.fillStyle = '#6e675e'; c.fill();
      const hum = 0.5 + 0.5 * Math.sin(t * 3.2);
      c.beginPath(); c.ellipse(0, R * 0.16, R * 0.025, R * (0.01 + 0.012 * hum), 0, 0, TAU); c.fillStyle = '#2b2622'; c.fill();   // 哼著歌
    } else {                                       // 低著頭：看得到的只有閉著的一條線
      c.lineWidth = 2.5; c.strokeStyle = '#3b352f'; c.lineCap = 'round';
      c.beginPath(); c.arc(R * 0.02, R * 0.1, R * 0.05, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      ell(c, R * 0.06, R * 0.18, R * 0.06, R * 0.04); c.fillStyle = '#6e675e'; c.fill();
    }
    c.restore();
    // 手和懷裡的燈
    const ring = backArms(c, x, y, R, P, st);
    const fade = P.die > 0 ? 1 - P.die : 1, lit = ks.deadAt ? 0 : fade;
    if (ring) {                                    // 光只從手臂圍起來的圈裡漏出來
      c.save(); ell(c, ring.cx, ring.cy, ring.rx - R * 0.08, ring.ry - R * 0.08); c.clip();
      const g = c.createRadialGradient(ring.cx, ring.cy, 2, ring.cx, ring.cy, ring.rx);
      g.addColorStop(0, 'rgba(255,216,146,' + (0.45 + 0.35 * breath) * lit + ')'); g.addColorStop(1, 'rgba(242,180,90,' + 0.08 * lit + ')');
      c.fillStyle = g; c.fillRect(ring.cx - ring.rx, ring.cy - ring.ry, ring.rx * 2, ring.ry * 2);
      c.restore();
      moonLamp(c, ring.cx, ring.cy - R * 0.02, R * 0.12, breath, lit);
      c.globalAlpha = A0 * 0.5 * lit * breath;     // 漏到下面地上的一點光
      ell(c, ring.cx, gy - R * 0.02, R * 0.46, R * 0.08); c.fillStyle = '#F2B45A'; c.fill();
      c.globalAlpha = A0;
    } else {                                       // 手打開了：燈用電線掛在右手上晃
      const s = 1, hxR = x + s * R * (0.86 + 0.14 * st.lean), hyR = y - R * 0.18;
      const sw = Math.sin(t * 1.6) * R * 0.08, lx = hxR + sw, ly = hyR + R * 0.42;
      c.beginPath(); c.moveTo(hxR, hyR + R * 0.04); c.quadraticCurveTo(hxR + sw * 0.5, hyR + R * 0.25, lx, ly - R * 0.12);
      c.lineWidth = 2; c.strokeStyle = '#d9d2c2'; c.stroke();
      moonLamp(c, lx, ly, R * 0.11, breath, lit);
    }
    c.restore();
    if (ks.open) {                                 // 回家之後：胸口開著（不發光，只是露出來、輪廓在抖）
      c.globalAlpha = A0 * (0.5 + 0.3 * Math.sin(now / 120));
      ell(c, x, y + R * 0.12, R * 0.3, R * 0.34); c.lineWidth = 3; c.setLineDash([8, 7]); c.strokeStyle = '#FFD892'; c.stroke(); c.setLineDash([]);
      c.globalAlpha = A0;
    }
  }
  // 倒下比引擎的 0.45 秒長：燈像拔掉插頭一樣暗下去，手縮回來，燈掉下去、電線斷了（有 FX 才演）
  K3.backDeath = function (e) {
    if (!(window.FX && typeof FX.draw === 'function')) return;
    const x = e.x, y = e.y, R = e.r, open = (e.phase || -1) >= 1;
    try {
      FX.draw((g, u) => {
        const A = u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25;
        g.globalAlpha = A;
        const flick = u < 0.35 ? (Math.sin(u * 90) > 0 ? 1 : 0.25) * (1 - u / 0.35) : 0;     // 閃兩下，熄了
        const fall = easeInOut(cl((u - 0.25) / 0.45)), lx = x + (open ? R * 0.9 : -R * 0.04), ly0 = y + (open ? R * 0.24 : R * 0.18);
        const ly = ly0 + (y + R * 0.92 - ly0) * fall;
        g.beginPath(); g.moveTo(lx, ly0 - R * 0.3); g.lineTo(lx + R * 0.04, ly0 - R * 0.3 + R * 0.12 * (1 - fall));   // 斷掉的電線
        g.moveTo(lx, ly - R * 0.12); g.lineTo(lx - R * 0.06, ly - R * 0.26 + fall * R * 0.06);
        g.lineWidth = 2; g.strokeStyle = '#d9d2c2'; g.stroke();
        moonLamp(g, lx, ly, R * 0.12, 1, flick);
        if (fall >= 1) { ell(g, lx, ly + R * 0.16, R * 0.2, R * 0.04); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fill(); }
      }, 1.8, { layer: 'normal' });
    } catch (err) { console.error('[K3 回來的倒下]', err); }
  };

  // ---- 小夜燈（回來的放的）：亮著時我方每位輪到時回 3、回來的每次出手回 5 ---------------------------------------
  function drawLamp(c, e, x, y, now, P) {
    const R = e.r, ks = e.ks || {}, lit = K3.lampLit ? (K3.lampLit(e) ? 1 : 0) : 1;
    const low = e.hp / e.maxHp, flick = low < 0.5 && Math.sin(now / 37) > 0.6 ? 0.45 : 1;
    const breath = (0.55 + 0.45 * Math.sin(now / 900 + (e.uid || 0))) * flick * lit * (P.flash ? 0.5 : 1);
    const gy = y + R * 0.9;
    // 地上的一圈暖光（我方也在這圈光裡）
    const g = c.createRadialGradient(x, gy - R * 0.4, 4, x, gy - R * 0.4, R * 3.4);
    g.addColorStop(0, 'rgba(255,216,146,' + 0.42 * breath + ')'); g.addColorStop(0.5, 'rgba(242,180,90,' + 0.12 * breath + ')'); g.addColorStop(1, 'rgba(242,180,90,0)');
    c.fillStyle = g; c.fillRect(x - R * 3.4, gy - R * 3.8, R * 6.8, R * 6.8);
    if (ks.pulse && now - ks.pulse < 700) {        // 剛幫人回血：一圈光擴出去
      const k = (now - ks.pulse) / 700;
      ell(c, x, gy, R * (0.8 + 1.6 * k), R * (0.2 + 0.4 * k)); c.lineWidth = 3; c.strokeStyle = 'rgba(255,216,146,' + 0.7 * (1 - k) + ')'; c.stroke();
    }
    ell(c, x, gy, R * 0.6, R * 0.12); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
    // 電線：從燈拖到旁邊（插頭沒插，是自己亮的）
    c.beginPath(); c.moveTo(x + R * 0.2, gy - R * 0.1); c.bezierCurveTo(x + R * 0.8, gy + R * 0.05, x + R * 0.9, gy - R * 0.2, x + R * 1.2, gy - R * 0.05);
    c.lineWidth = 2.5; c.strokeStyle = '#cfc8b7'; c.stroke();
    rrp(c, x + R * 1.18, gy - R * 0.12, R * 0.16, R * 0.12, R * 0.03); c.fillStyle = '#d9d2c2'; c.fill();
    // 燈座和月亮
    rrp(c, x - R * 0.34, gy - R * 0.32, R * 0.68, R * 0.3, R * 0.1); c.fillStyle = P.flash ? '#ffffff' : '#d9d2c2'; c.fill();
    c.lineWidth = 2; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.stroke();
    moonLamp(c, x, y - R * 0.12, R * 0.48, breath, lit ? 1 : 0.15);
    if (!lit) { c.lineWidth = 2; c.strokeStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.moveTo(x - R * 0.2, y - R * 0.4); c.lineTo(x + R * 0.1, y + R * 0.1); c.stroke(); }
  }

  // ---- 序章：暴走的阿拾 -------------------------------------------------------------------------------------
  // 他本人：灰藍色的毛、小圓耳、亂翹的短髮，濕透的 T 恤；兩隻手亂揮，眼睛瞪得很大（是嚇壞了，不是怪物）。
  // 身邊一層一跳一跳的橘色（生氣的顏色，不用危險紅）。最後一段揮得更快、抖得更兇；數到三，他停下來、垂下頭。
  function drawWild(c, e, x, y, now, P) {
    const R = e.r, ks = e.ks || {}, A0 = c.globalAlpha, t = P.t, f = P.face;
    const fin = !!ks.final, calm = !!ks.calm, cnt = ks.count || 0;
    const fur = P.flash ? '#f6efe2' : '#7FA7B8', furD = P.flash ? '#e8ddc8' : '#4f6c78', shirt = P.flash ? '#efe6d4' : '#3b4650';
    const speed = calm ? 0 : fin ? 2.2 : 1.3, shake = calm ? 0 : (fin ? 0.035 : 0.018) * R;
    const jx = shake * Math.sin(now / 23), jy = shake * Math.cos(now / 29);
    const gy = y + R * 0.98;
    if (!calm) {                                   // 生氣的那一圈：一跳一跳
      const pl = 0.5 + 0.5 * Math.sin(now / (fin ? 70 : 120));
      const g = c.createRadialGradient(x, y, R * 0.3, x, y, R * 1.6);
      g.addColorStop(0, 'rgba(240,122,42,0)'); g.addColorStop(0.6, 'rgba(240,122,42,' + (0.14 + 0.16 * pl) * (fin ? 1.4 : 1) + ')'); g.addColorStop(1, 'rgba(240,122,42,0)');
      c.fillStyle = g; c.fillRect(x - R * 1.6, y - R * 1.6, R * 3.2, R * 3.2);
    }
    groundShadow(c, x, gy, R, 1);
    c.save(); c.translate(jx, jy);
    const X = dx => x + f * dx * R;
    const slump = calm ? cl((now - (ks.calmAt || now)) / 600) : 0;
    // 腳
    limb(c, [[X(-0.14), y + R * 0.3], [X(-0.24), y + R * 0.64], [X(-0.2), gy - 2]], R * 0.14, '#2a3036');
    limb(c, [[X(0.12), y + R * 0.3], [X(0.24), y + R * 0.62], [X(0.28), gy - 2]], R * 0.14, '#2a3036');
    // 身體：濕透的 T 恤，袖子破了
    const body = () => { c.beginPath(); c.moveTo(X(-0.34), y - R * 0.3 + slump * R * 0.1); c.quadraticCurveTo(x, y - R * 0.46 + slump * R * 0.12, X(0.34), y - R * 0.3 + slump * R * 0.1);
      c.lineTo(X(0.3), y + R * 0.36); c.lineTo(X(-0.3), y + R * 0.36); c.closePath(); };
    body(); c.fillStyle = shirt; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.stroke();
    c.save(); body(); c.clip(); c.fillStyle = 'rgba(143,167,181,0.18)'; for (let i = 0; i < 5; i++) c.fillRect(X(-0.3 + i * 0.13), y - R * 0.3, R * 0.03, R * 0.7); c.restore();  // 濕掉的深色
    rim(c, x, y, R * 0.7, body);
    // 手：亂揮（兩隻手不同步）；最後一段更快；停下來時垂著
    for (const s of [-1, 1]) {
      const a = calm ? 0 : Math.sin(now / 1000 * 7.5 * speed + (s > 0 ? 0 : 2.1)) * (fin ? 1.25 : 1);
      const sx = X(s * 0.3), sy = y - R * 0.24 + slump * R * 0.1;
      const ang = calm ? Math.PI / 2 + s * f * 0.15 : -Math.PI / 2 + s * f * (0.9 + 0.8 * a) + (P.lunge ? -s * f * 0.6 * P.lunge : 0);
      const ex = sx + Math.cos(ang) * R * 0.36, ey = sy + Math.sin(ang) * R * 0.36;
      const ang2 = ang + s * f * (calm ? 0.1 : 0.6 + 0.3 * a);
      const hx = ex + Math.cos(ang2) * R * 0.34, hy = ey + Math.sin(ang2) * R * 0.34;
      limb(c, [[sx, sy], [ex, ey], [hx, hy]], R * 0.12, s > 0 ? fur : furD);
      if (!calm && Math.abs(a) > 0.7) {            // 揮過去的殘影
        c.globalAlpha = A0 * 0.35; c.lineWidth = 3; c.strokeStyle = '#F3EAD8';
        c.beginPath(); c.arc(sx, sy, R * 0.68, ang - 0.5 * s * f, ang, s * f < 0); c.stroke(); c.globalAlpha = A0;
      }
    }
    // 頭：小圓耳、亂翹的頭髮；眼睛瞪大（最後一段）、停下來時閉上
    const hx = x + f * R * 0.04, hy = y - R * 0.56 + slump * R * 0.18, tilt = calm ? f * 0.35 * slump : Math.sin(now / 160) * 0.08;
    c.save(); c.translate(hx, hy); c.rotate(tilt);
    c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.4)';
    for (const s of [-1, 1]) { circ(c, s * R * 0.25, -R * 0.15, R * 0.075); c.fillStyle = fur; c.fill(); c.stroke(); }   // 小圓耳
    circ(c, 0, 0, R * 0.3); c.fillStyle = fur; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-R * 0.28, -R * 0.08);                                   // 亂翹的短髮
    [[-0.24, -0.3], [-0.15, -0.22], [-0.08, -0.4], [0.0, -0.26], [0.08, -0.42], [0.15, -0.24], [0.24, -0.34], [0.28, -0.08]]
      .forEach(([ox, oy], i) => c.lineTo(ox * R + (calm ? 0 : Math.sin(now / 90 + i) * R * 0.01), oy * R + (calm ? R * 0.04 : 0)));
    c.quadraticCurveTo(0, -R * 0.16, -R * 0.28, -R * 0.08); c.closePath(); c.fillStyle = furD; c.fill(); c.stroke();
    if (calm) {
      c.lineWidth = 3; c.strokeStyle = '#1e2a30'; c.lineCap = 'round';
      for (const s of [-1, 1]) { c.beginPath(); c.arc(s * R * 0.11, R * 0.02, R * 0.05, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
    } else {
      const big = fin ? 1.2 : 1;
      for (const s of [-1, 1]) {
        ell(c, s * R * 0.11, R * 0.0, R * 0.07 * big, R * 0.08 * big); c.fillStyle = '#f3ead8'; c.fill();
        circ(c, s * R * 0.11 + f * R * 0.015, R * 0.01, R * 0.025); c.fillStyle = '#1a1410'; c.fill();
      }
      c.beginPath(); c.moveTo(-R * 0.08, R * 0.16); c.quadraticCurveTo(0, R * (fin ? 0.22 : 0.12), R * 0.08, R * 0.16);   // 咬著牙
      c.lineWidth = 3; c.strokeStyle = '#1e2a30'; c.stroke();
    }
    c.restore();
    c.restore();
    if (fin && !calm && cnt > 0) {                 // 蜜姊數到第幾聲：頭上一排小點
      for (let i = 0; i < 3; i++) { circ(c, x - R * 0.3 + i * R * 0.3, y + R * 1.32, R * 0.07); c.fillStyle = i < cnt ? '#E39A5B' : 'rgba(243,234,216,0.25)'; c.fill(); }
    }
  }

  // ---- 掛在上面的警報器（場地「警報」）：點一下就壞 -------------------------------------------------------------
  // 天花板垂下來的支架、一顆會轉的燈；一圈細細的倒數環。輪到你出手時外面多一圈提示。壞掉：歪掉、燈罩裂開、偶爾冒一下火花。
  K3.drawAlarm = function (c) {
    const b = typeof G !== 'undefined' && G ? G.battle : null;
    if (!b || b.rule !== 'alarm' || !K3.alarmPos) return;
    const p = K3.alarmPos(), x = p.x, y = p.y, now = performance.now(), A0 = c.globalAlpha;
    const broken = !!b.alarmOff, done = !broken && b.alarmN >= (typeof BT_ALARM_MAX !== 'undefined' ? BT_ALARM_MAX : 2);
    const top = (typeof ARENA !== 'undefined' && ARENA ? ARENA.t : 120) - 6;
    const brokeK = broken && b.alarmBrokeAt ? cl((now - b.alarmBrokeAt) / 500) : broken ? 1 : 0;
    const tilt = broken ? 0.5 * easeOut(brokeK) + Math.sin(now / 700) * 0.04 * brokeK : Math.sin(now / 1300) * 0.03;
    c.save();
    c.beginPath(); c.moveTo(x, top); c.lineTo(x, y - 40); c.lineWidth = 4; c.strokeStyle = '#4a4f52'; c.stroke();   // 支架
    rrp(c, x - 16, top - 2, 32, 10, 3); c.fillStyle = '#3a3f42'; c.fill();
    c.translate(x, y - 40); c.rotate(tilt); c.translate(-x, -(y - 40));
    if (!broken) {                                 // 轉動的光：一道扇形掃過去
      const a = now / 380, pulse = done ? 0.35 : 1;
      c.save(); c.globalCompositeOperation = 'lighter';
      for (const off of [0, Math.PI]) {
        const g = c.createRadialGradient(x, y, 6, x, y, 170);
        g.addColorStop(0, 'rgba(255,139,107,' + 0.32 * pulse + ')'); g.addColorStop(1, 'rgba(255,139,107,0)');
        c.beginPath(); c.moveTo(x, y); c.arc(x, y, 170, a + off - 0.32, a + off + 0.32); c.closePath(); c.fillStyle = g; c.fill();
      }
      const gl = c.createRadialGradient(x, y, 4, x, y, 64);
      gl.addColorStop(0, 'rgba(255,170,140,' + (0.55 + 0.3 * Math.sin(now / 110)) * pulse + ')'); gl.addColorStop(1, 'rgba(255,139,107,0)');
      c.fillStyle = gl; c.fillRect(x - 64, y - 64, 128, 128);
      c.restore();
    }
    rrp(c, x - 30, y - 42, 60, 22, 6); c.fillStyle = '#d8d4cb'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.stroke();   // 底座（防盜器）
    c.fillStyle = '#6f6b64'; for (let i = 0; i < 4; i++) c.fillRect(x - 20 + i * 11, y - 36, 6, 2);
    c.beginPath(); c.moveTo(x - 24, y - 20); c.quadraticCurveTo(x - 26, y + 22, x, y + 26); c.quadraticCurveTo(x + 26, y + 22, x + 24, y - 20); c.closePath();
    c.fillStyle = broken ? '#5a3a34' : mix('#c4553f', '#ffb199', 0.5 + 0.5 * Math.sin(now / 110)); c.fill();
    c.lineWidth = 2; c.strokeStyle = 'rgba(0,0,0,0.5)'; c.stroke();
    ell(c, x - 8, y - 6, 6, 10, -0.3); c.fillStyle = 'rgba(255,255,255,' + (broken ? 0.12 : 0.45) + ')'; c.fill();
    if (broken) {
      c.lineWidth = 2; c.strokeStyle = 'rgba(20,10,8,0.85)';
      c.beginPath(); c.moveTo(x - 14, y - 16); c.lineTo(x - 2, y - 2); c.lineTo(x - 8, y + 10); c.moveTo(x - 2, y - 2); c.lineTo(x + 12, y + 4); c.stroke();
      if (Math.sin(now / 260) > 0.93) {           // 偶爾冒一下火花
        c.fillStyle = '#ffd36b'; for (let i = 0; i < 4; i++) { circ(c, x + 10 + i * 4, y - 22 + Math.sin(i + now) * 4, 2); c.fill(); }
      }
    }
    c.restore();
    if (!broken && !done && b.alarmT != null) {    // 倒數環
      const T = typeof BT_ALARM_T !== 'undefined' ? BT_ALARM_T : 12, k = cl(1 - b.alarmT / T);
      c.beginPath(); c.arc(x, y - 4, 40, -Math.PI / 2, -Math.PI / 2 + TAU * k); c.lineWidth = 4; c.lineCap = 'round'; c.strokeStyle = 'rgba(255,211,107,0.85)'; c.stroke(); c.lineCap = 'butt';
    }
    if (K3.canSmash && K3.canSmash()) {            // 輪到你出手：可以點它
      const pl = 0.5 + 0.5 * Math.sin(now / 200);
      c.beginPath(); c.arc(x, y - 4, 50 + 4 * pl, 0, TAU); c.setLineDash([7, 6]); c.lineWidth = 3; c.strokeStyle = 'rgba(255,211,107,' + (0.5 + 0.4 * pl) + ')'; c.stroke(); c.setLineDash([]);
      if (typeof text === 'function' && c === ctx) text('點它敲掉', x - (LAND ? 0 : 6), y + 66, 22, '#ffd36b');
    } else if (typeof text === 'function' && c === ctx) {
      text(broken ? '警報器　壞了' : '警報器', x - (LAND ? 0 : 6), y + 62, 20, broken ? 'rgba(243,234,216,0.5)' : 'rgba(255,190,170,0.9)');
    }
    c.globalAlpha = A0;
  };
  // 警報器畫在敵人後面一層（敵人那一排之上、主角之下）；引擎沒有給場地畫東西的掛鉤，所以包住 drawEnemies。
  // 主程式若想自己決定順序：在 render() 的 drawEnemies() 後面叫 DD.k3.drawAlarm(ctx)，再把這段拿掉就好。
  if (typeof drawEnemies === 'function' && !drawEnemies.k3) {
    const base = drawEnemies;
    const wrapped = function () { base.apply(this, arguments); try { K3.drawAlarm(ctx); } catch (err) { console.error('[K3 警報器]', err); } };
    wrapped.k3 = true;
    drawEnemies = wrapped;
  }

  // ---- 掛上去 -----------------------------------------------------------------------------------------------
  const ZOMBIE = { claw: drawClaw, bite: drawBite, stomp: drawStomp };
  const lookOf = key => { const T = foes[key]; return T && ZOMBIE[T.look || key] ? T.look || key : null; };
  for (const k of Object.keys(foes)) {
    const look = lookOf(k);
    if (!look) continue;
    foes[k].draw = function (c, e, x, y, now) {
      if (!modernNow()) { oldLook(c, e, x, y); return; }
      ZOMBIE[look](c, e, x, y, now, poseOf(e, now));
    };
  }
  if (foes.back) foes.back.draw = (c, e, x, y, now) => drawBack(c, e, x, y, now, poseOf(e, now));
  if (foes.lamp) foes.lamp.draw = (c, e, x, y, now) => drawLamp(c, e, x, y, now, poseOf(e, now));
  if (foes.wildshi) foes.wildshi.draw = (c, e, x, y, now) => drawWild(c, e, x, y, now, poseOf(e, now));
  // 給開戰前的預覽、相簿縮圖用：照種類畫一隻站著的（不碰戰鬥狀態）
  DD.foeArt = {
    has: key => !!(lookOf(key) || key === 'back' || key === 'lamp' || key === 'wildshi'),
    draw(c, key, x, y, r, o) {
      o = o || {};
      const T = foes[key];
      if (!T) return false;
      const e = { k: key, T, r: r || T.r, hp: T.hp, maxHp: T.hp, uid: o.seed || 1, flash: 0, kb: 0, lunge: 0, tele: 0, dead: false, deathT: 0,
        phase: o.phase != null ? o.phase : -1, ks: {}, x, y };
      const P = { t: (o.t != null ? o.t : performance.now()) / 1000 + e.uid, tell: 0, charge: false, lunge: 0, flash: false, kb: 0, die: 0, face: o.face || -1 };
      const now = o.t != null ? o.t : performance.now();
      try {
        if (lookOf(key)) { if (o.old) oldLook(c, e, x, y); else ZOMBIE[lookOf(key)](c, e, x, y, now, P); }
        else if (key === 'back') drawBack(c, e, x, y, now, P);
        else if (key === 'lamp') drawLamp(c, e, x, y, now, P);
        else if (key === 'wildshi') drawWild(c, e, x, y, now, P);
        else return false;
      } catch (err) { console.error('[K3 foeArt]', err); return false; }
      return true;
    },
  };
  // 齊叔（1-4 樓梯口的幫手）：河狸的小圓耳；背上斜揹著一公尺的水平儀，氣泡那一格會亮
  DD.ears.beaver = DD.ears.beaver || function (c, x, y, k, skin) {
    const now = performance.now();
    c.save();
    c.translate(x, y); c.rotate(-0.42);
    rrp(c, -150 * k, -16 * k, 300 * k, 32 * k, 8 * k); c.fillStyle = '#c9a53a'; c.fill(); c.lineWidth = Math.max(1.5, 4 * k); c.strokeStyle = 'rgba(0,0,0,0.4)'; c.stroke();
    rrp(c, 86 * k, -10 * k, 44 * k, 20 * k, 6 * k); c.fillStyle = 'rgba(160,230,180,' + (0.55 + 0.3 * Math.sin(now / 500)) + ')'; c.fill();
    circ(c, 106 * k + Math.sin(now / 900) * 6 * k, 0, 6 * k); c.fillStyle = 'rgba(255,255,255,0.85)'; c.fill();
    c.restore();
    c.fillStyle = skin; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = Math.max(1.5, 4 * k);
    for (const s of [-1, 1]) { circ(c, x + s * 52 * k, y - 50 * k, 15 * k); c.fill(); c.stroke(); circ(c, x + s * 52 * k, y - 50 * k, 7 * k); c.fillStyle = shade('#7a5a3c', 0.9); c.fill(); c.fillStyle = skin; }
    c.fillStyle = '#d8d8d0';                         // 燙得很平的白襯衫領子
    c.beginPath(); c.moveTo(x - 40 * k, y + 62 * k); c.lineTo(x, y + 80 * k); c.lineTo(x + 40 * k, y + 62 * k); c.lineTo(x + 30 * k, y + 88 * k); c.lineTo(x - 30 * k, y + 88 * k); c.closePath(); c.fill();
  };
})();
