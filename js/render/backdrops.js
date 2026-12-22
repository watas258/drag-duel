'use strict';
// 背景：drawBackdrop(tl, c, cw, ch)。戰鬥、開戰前的連泡泡、劇情、相簿縮圖（c 是別的畫布）都叫這一個。
// 現代線（停電後的城市）照 tl.kind 畫（K3）：
//   typhoon 颱風夜的巷口　street 街（名字有「騎樓」＝騎樓、「大街／回程」＝大街，其他＝一般的路）
//   room 大樓的房間　market 超市門口（名字有「冷凍」＝冷凍櫃走道、「後門」＝後門）　freezer 冷凍櫃走道　backdoor 超市後門
//   lobby 大樓門口（戰鬥第二波起、或頭目在場、或名字有「大廳」＝大廳裡面）
// 沒有 kind 的 modern、還有 stone／harbor／thorn（其他時間線）照舊。
// 不會動的部分先畫在一張小畫布上存起來（每格只貼一次），會動的（雨、閃的燈、自動門）每格再疊上去。
// 只有在「正在打這一場」時（c 是主畫布、G.battle.tl 就是這張）才看戰鬥狀態：第幾波、警報、暴走、僵住。
function drawBackdrop(tl, c = ctx, cw = W, ch = H) {
  if (!tl) return;
  try {
    if (tl.kind || DD.data.battleScenes) { if (K3BG.draw(tl, c, cw, ch)) return; }
  } catch (err) { console.error('[K3 背景]', err); }
  K3BG.legacy(tl, c, cw, ch);
}
const K3BG = (() => {
  const TAU = Math.PI * 2;
  const FIGHT = new Set(['run', 'aim', 'act', 'enemy', 'ult', 'clear', 'over']);
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const hexN = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const rgba = (h, a) => { const n = hexN(h); return 'rgba(' + n[0] + ',' + n[1] + ',' + n[2] + ',' + cl(a, 0, 1) + ')'; };
  const hash = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const LAMP = '#F2B45A', LAMP_HI = '#FFD892', RAIN = '#8FA7B5', TEXT = '#F3EAD8', ANGRY = '#F07A2A';
  const fontOf = (size, w) => (w || 800) + ' ' + size + 'px ' + (typeof FONT !== 'undefined' ? FONT : 'sans-serif');
  // ---- 小工具（都用傳進來的 g） ----
  function txt(g, s, x, y, size, col, align, w) { g.font = fontOf(size, w); g.textAlign = align || 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(s, x, y); }
  function glow(g, x, y, r, col, a) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgba(col, a)); gr.addColorStop(0.45, rgba(col, a * 0.35)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function pool(g, x, y, rx, ry, col, a) { g.save(); g.translate(x, y); g.scale(1, ry / rx); glow(g, 0, 0, rx, col, a); g.restore(); }
  function vgrad(g, x, y, w, h, stops) {
    const gr = g.createLinearGradient(0, y, 0, y + h);
    for (const [t, col] of stops) gr.addColorStop(t, col);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  }
  function rect(g, x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); }
  function poly(g, pts, col, stroke, lw) {
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath();
    if (col) { g.fillStyle = col; g.fill(); }
    if (stroke) { g.lineWidth = lw || 2; g.strokeStyle = stroke; g.stroke(); }
  }
  function line(g, x0, y0, x1, y1, col, lw) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineWidth = lw || 2; g.strokeStyle = col; g.stroke(); }
  // 地板：往遠方收的磚縫，近處淡
  function floorLines(g, S, col, n, rows) {
    const { cw, ch, hy } = S, vx = cw * 0.5;
    g.lineWidth = 2; g.strokeStyle = col;
    for (let i = -n; i <= n; i++) { g.beginPath(); g.moveTo(vx + i * cw * 0.05, hy); g.lineTo(vx + i * cw * 0.32, ch); g.stroke(); }
    for (let i = 1; i <= rows; i++) { const y = hy + (ch - hy) * Math.pow(i / rows, 1.9); g.beginPath(); g.moveTo(0, y); g.lineTo(cw, y); g.stroke(); }
  }
  // 地上的倒影：亮東西往下拉長的一條
  function reflect(g, x, y0, w, len, col, a) {
    const gr = g.createLinearGradient(0, y0, 0, y0 + len);
    gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(x - w / 2, y0, w, len);
  }
  function vignette(g, cw, ch, a, col) {
    const gr = g.createRadialGradient(cw / 2, ch * 0.45, Math.min(cw, ch) * 0.3, cw / 2, ch * 0.45, Math.max(cw, ch) * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, col || 'rgba(4,6,8,' + a + ')');
    g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
  }
  // 雨：一條一條斜線，一次畫完
  function rain(c, cw, ch, now, n, o) {
    o = o || {};
    const sl = o.slant || 0.18, sp = o.speed || 1, len = o.len || 26, y0 = o.top || 0, y1 = o.bottom || ch;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const h1 = hash(i + 1), h2 = hash(i + 91), v = (0.7 + 0.6 * hash(i + 37)) * sp;
      const y = y0 + ((h2 * (y1 - y0) + now * 0.9 * v) % (y1 - y0)), x = ((h1 * (cw + 200) + now * 0.9 * v * sl) % (cw + 200)) - 100;
      c.moveTo(x, y); c.lineTo(x - len * sl, y - len);
    }
    c.lineWidth = o.lw || 1.6; c.strokeStyle = o.col || 'rgba(170,196,212,0.28)'; c.stroke();
  }
  function splashes(c, cw, ch, now, S, n, col) {     // 地上的水花
    c.strokeStyle = col || 'rgba(170,196,212,0.22)'; c.lineWidth = 1.5;
    for (let i = 0; i < n; i++) {
      const p = ((now / 700 + hash(i + 5)) % 1), x = hash(i + 13) * cw, y = S.hy + 20 + hash(i + 29) * (ch - S.hy - 30);
      const r = 3 + 10 * p * (0.5 + (y - S.hy) / (ch - S.hy));
      c.beginPath(); c.ellipse(x, y, r, r * 0.3, 0, 0, TAU); c.globalAlpha = 1 - p; c.stroke();
    }
    c.globalAlpha = 1;
  }
  // 上方 HUD（標題、跑條、「誰 出手：剩幾秒」）的下緣，換成背景的座標；拿不到版面就估一個
  function hudBand(S) {
    const lay = typeof L !== 'undefined' ? L : null, Hd = typeof H !== 'undefined' ? H : 0;
    if (lay && lay.tl && Hd > 0) return (lay.tl.y + 36) * S.ch / Hd;
    return S.ch * (S.land ? 0.18 : 0.2);
  }
  const flick = (now, seed, rate) => { const v = Math.sin(now / (rate || 90) + seed * 7.3) + Math.sin(now / 37 + seed * 3.1); return v > 1.35 ? 0.15 : v < -1.6 ? 0.45 : 1; };
  function cart(g, x, y, s, tilt) {                  // 購物車（線條）
    g.save(); g.translate(x, y); g.rotate(tilt || 0); g.scale(s, s);
    g.strokeStyle = 'rgba(150,162,166,0.8)'; g.lineWidth = 3 / s * 0.9;
    g.beginPath(); g.moveTo(-40, -40); g.lineTo(36, -40); g.lineTo(28, 0); g.lineTo(-32, 0); g.closePath(); g.stroke();
    for (let i = -30; i <= 26; i += 11) { g.beginPath(); g.moveTo(i, -40); g.lineTo(i + 2, 0); g.stroke(); }
    g.beginPath(); g.moveTo(-40, -40); g.lineTo(-52, -54); g.moveTo(-32, 0); g.lineTo(-30, 16); g.lineTo(26, 16); g.stroke();
    g.fillStyle = '#1b1e1f'; for (const wx of [-26, 20]) { g.beginPath(); g.arc(wx, 20, 5, 0, TAU); g.fill(); }
    g.restore();
  }
  function scooter(g, x, y, s, fall, col) {            // 機車（倒著或停著）
    g.save(); g.translate(x, y); g.rotate(fall || 0); g.scale(s, s);
    g.fillStyle = '#121517'; for (const wx of [-34, 34]) { g.beginPath(); g.arc(wx, 0, 13, 0, TAU); g.fill(); }
    g.fillStyle = col || '#4a5a62';
    g.beginPath(); g.moveTo(-40, -8); g.quadraticCurveTo(-30, -34, 0, -30); g.lineTo(18, -30); g.lineTo(30, -52); g.lineTo(38, -52); g.lineTo(42, -8); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-26, -40, 30, 8);
    g.restore();
  }
  function shutter(g, x, y, w, h, col, dent) {         // 鐵捲門：一條一條橫紋，可以凹一塊
    rect(g, x, y, w, h, col);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
    for (let yy = y + 8; yy < y + h; yy += 10) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,0.05)';
    for (let yy = y + 11; yy < y + h; yy += 10) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke(); }
    if (dent) {
      const gr = g.createRadialGradient(dent.x, dent.y, 2, dent.x, dent.y, dent.r);
      gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(dent.x, dent.y, dent.r, dent.r * 0.8, 0.2, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(210,214,206,0.22)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(dent.x - dent.r * 0.1, dent.y - dent.r * 0.1, dent.r * 0.8, dent.r * 0.6, 0.2, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    }
  }
  function sandbags(g, x, y, n, s) {
    for (let row = 0; row < 3; row++) for (let i = 0; i < n - row; i++) {
      const bx = x + (i + row * 0.5) * 58 * s, by = y - row * 26 * s;
      g.beginPath(); g.ellipse(bx, by, 30 * s, 15 * s, 0, 0, TAU); g.fillStyle = row % 2 ? '#6a604c' : '#5d5442'; g.fill();
      g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.stroke();
    }
  }
  function cans(g, x, y, n, r, s) {                    // 滾了一地的罐頭
    for (let i = 0; i < n; i++) {
      const cx = x + (r() - 0.5) * 240 * s, cy = y + (r() - 0.5) * 60 * s, rot = r() * 3;
      g.save(); g.translate(cx, cy); g.rotate(rot);
      g.fillStyle = ['#9aa0a3', '#b38b4a', '#8a6b4f'][i % 3]; g.fillRect(-9 * s, -6 * s, 18 * s, 12 * s);
      g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(-9 * s, -6 * s, 18 * s, 3 * s);
      g.restore();
    }
  }
  function lampPost(g, x, y0, y1, bent) {
    g.lineWidth = 6; g.strokeStyle = '#2a3034';
    g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y0 + 30); g.quadraticCurveTo(x, y0, x + (bent ? 40 : 34), y0 + (bent ? 14 : 4)); g.stroke();
    g.fillStyle = '#3a4246'; g.fillRect(x + (bent ? 30 : 26), y0 + (bent ? 12 : 2), 26, 8);
  }

  // ---- 每一種地方 --------------------------------------------------------------------------------------------
  const SC = {};
  // 超市門口：自動門開了一半，一直想關又關不上；招牌掉了幾個字；店裡只剩一兩根燈管
  SC.market = {
    paint(g, S) {
      const { cw, ch, hy, r, land } = S, mark = S.tl.mark || '#c9f2e8';
      vgrad(g, 0, 0, cw, ch, [[0, '#05080a'], [0.3, '#0b1314'], [0.31, '#141c1c'], [1, '#0a0f10']]);
      const sy = ch * (land ? 0.13 : 0.155), sh = ch * (land ? 0.07 : 0.05), fy = sy + sh + 8;
      rect(g, 0, ch * 0.05, cw, hy - ch * 0.05, '#151c1d');                                  // 外牆
      for (let x = 0; x < cw; x += cw / 9) line(g, x, ch * 0.05, x, hy, 'rgba(0,0,0,0.35)', 2);
      rect(g, cw * 0.06, sy, cw * 0.88, sh, '#0f2a2a');                                     // 招牌
      g.lineWidth = 3; g.strokeStyle = 'rgba(201,242,232,0.25)'; g.strokeRect(cw * 0.06, sy, cw * 0.88, sh);
      const word = '好日子超市', dead = 1 + Math.floor(r() * 3);
      for (let i = 0; i < word.length; i++) {
        const x = cw * (0.2 + i * 0.15), on = i !== dead;
        if (on) glow(g, x, sy + sh / 2, sh * 1.2, mark, 0.25);
        txt(g, word[i], x, sy + sh / 2 + 2, sh * 0.74, on ? mark : 'rgba(120,140,136,0.35)', 'center', 900);
      }
      rect(g, 0, fy, cw, hy - fy, '#0a1213');                                               // 玻璃牆
      const dx = cw * 0.5, dw = cw * (land ? 0.2 : 0.3);
      vgrad(g, dx - dw / 2, fy, dw, hy - fy, [[0, '#101b1b'], [1, '#1a2726']]);              // 門裡：暗暗的走道
      for (let i = 0; i < 3; i++) {                                                         // 遠處的貨架
        const sx = dx - dw * 0.4 + i * dw * 0.32;
        rect(g, sx, fy + (hy - fy) * 0.3, dw * 0.18, (hy - fy) * 0.7, 'rgba(6,10,10,0.8)');
        for (let k = 0; k < 4; k++) rect(g, sx + 3, fy + (hy - fy) * (0.38 + k * 0.15), dw * 0.18 - 6, 4, 'rgba(200,190,160,' + (0.08 + r() * 0.12) + ')');
      }
      for (let x = 0; x < cw; x += cw / (land ? 8 : 5)) line(g, x, fy, x, hy, 'rgba(110,130,128,0.25)', 4);   // 玻璃的框
      for (let i = 0; i < 6; i++) { const x = r() * cw; line(g, x, fy + 10, x + 30, hy - 10, 'rgba(201,242,232,0.04)', 14); }
      txt(g, '歡迎光臨', dx, fy + 22, land ? 20 : 22, 'rgba(201,242,232,0.35)', 'center', 700);
      rect(g, 0, hy - 6, cw, 10, '#0c1111');                                                // 門檻
      vgrad(g, 0, hy, cw, ch - hy, [[0, '#1b2524'], [0.4, '#121a1a'], [1, '#090d0e']]);      // 地：濕的磁磚
      floorLines(g, S, 'rgba(160,190,186,0.07)', 8, 10);
      for (let i = 0; i < word.length; i++) if (i !== dead) reflect(g, cw * (0.2 + i * 0.15), hy + 6, sh * 0.5, (ch - hy) * 0.35, mark, 0.1);
      reflect(g, dx, hy + 4, dw * 0.8, (ch - hy) * 0.5, '#9fd8cc', 0.06);
      pool(g, cw * 0.14, hy - 20, cw * 0.2, (ch - hy) * 0.3, LAMP, 0.3);                    // 門邊一盞緊急照明（暖色）
      rect(g, cw * 0.12, hy - (hy - fy) * 0.75, 18, 10, '#d9d2c2');
      glow(g, cw * 0.12 + 9, hy - (hy - fy) * 0.75 + 5, 40, LAMP_HI, 0.5);
      cart(g, cw * (land ? 0.1 : 0.12), hy + (ch - hy) * 0.18, land ? 1 : 1.1, -0.08);
      cart(g, cw * (land ? 0.9 : 0.86), hy + (ch - hy) * 0.1, land ? 0.8 : 0.9, 0.5);
      g.save(); g.translate(cw * 0.7, hy + (ch - hy) * 0.3); g.rotate(1.35);                // 倒在地上的「歡迎光臨」立牌
      rect(g, -28, -50, 56, 80, '#2c3a3a'); txt(g, '特價', 0, -20, 18, 'rgba(240,206,130,0.5)', 'center', 900);
      g.restore();
      vignette(g, cw, ch, 0.7);
    },
    live(c, S, now) {
      const { cw, ch, hy, land } = S, fy = ch * (land ? 0.13 : 0.155) + ch * (land ? 0.07 : 0.05) + 8;
      const dx = cw * 0.5, dw = cw * (land ? 0.2 : 0.3);
      const jerk = Math.sin(now / 1700) > 0.86 ? Math.sin(now / 30) * 0.04 : 0;            // 卡住的自動門：一直想關，關到一半又彈開
      const open = 0.34 + 0.12 * Math.max(0, Math.sin(now / 900)) + jerk;
      for (const s of [-1, 1]) {
        const pw = dw / 2, px = s < 0 ? dx - pw - pw * open * 0.9 : dx + pw * open * 0.9;
        c.fillStyle = 'rgba(130,170,166,0.14)'; c.fillRect(px, fy + 4, pw, hy - fy - 8);
        c.lineWidth = 4; c.strokeStyle = 'rgba(160,184,180,0.45)'; c.strokeRect(px, fy + 4, pw, hy - fy - 8);
        c.fillStyle = 'rgba(230,240,236,0.08)'; c.fillRect(px + pw * 0.15, fy + 10, pw * 0.12, hy - fy - 20);
      }
      const f = flick(now, 3, 70);                                                         // 店裡那根燈管
      c.fillStyle = 'rgba(220,245,238,' + 0.55 * f + ')'; c.fillRect(dx - dw * 0.3, fy + 10, dw * 0.6, 4);
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = 'rgba(160,220,210,' + 0.05 * f + ')'; c.fillRect(dx - dw / 2, fy, dw, hy - fy);
      c.globalCompositeOperation = 'source-over';
      rain(c, cw, ch, now, land ? 40 : 34, { slant: 0.12, top: 0, bottom: ch * 0.5, col: 'rgba(160,190,200,0.16)' });
    },
  };
  // 冷凍櫃走道：兩排冷凍櫃往裡面收，燈管一閃一閃；右邊是老鍾推成一排的購物車牆
  SC.freezer = {
    paint(g, S) {
      const { cw, ch, hy, r, land } = S;
      const vx = cw * 0.5, top = ch * 0.04, fx0 = cw * (land ? 0.4 : 0.36), fx1 = cw - fx0, fTop = ch * (land ? 0.16 : 0.15);
      vgrad(g, 0, 0, cw, ch, [[0, '#06090b'], [1, '#0b1012']]);
      poly(g, [[0, top], [cw, top], [fx1, fTop], [fx0, fTop]], '#0d1315');                   // 天花板
      for (let i = 0; i < 5; i++) {                                                          // 燈座（亮不亮另外畫）
        const t = i / 5, y = top + (fTop - top) * (1 - Math.pow(1 - t, 1.6)), w = (cw * 0.5) * (1 - t) + 30 * t;
        rect(g, vx - w / 2, y, w, 6 + 6 * (1 - t), '#1c2427');
      }
      rect(g, fx0, fTop, fx1 - fx0, hy - fTop, '#0c1214');                                  // 走道盡頭
      txt(g, '冷凍食品', vx, fTop + (hy - fTop) * 0.25, land ? 22 : 24, 'rgba(160,214,224,0.45)', 'center', 900);
      for (const side of [-1, 1]) {                                                          // 兩排冷凍櫃
        const xN = side < 0 ? 0 : cw, xF = side < 0 ? fx0 : fx1, yNt = ch * 0.1, yNb = hy + (ch - hy) * 0.32;
        poly(g, [[xN, yNt], [xF, fTop + 6], [xF, hy], [xN, yNb]], '#101a1d');
        const n = land ? 6 : 5;
        for (let i = 0; i < n; i++) {
          const t0 = Math.pow(i / n, 0.8), t1 = Math.pow((i + 1) / n, 0.8);
          const xa = xN + (xF - xN) * t0, xb = xN + (xF - xN) * t1;
          const ya = yNt + (fTop + 6 - yNt) * t0, yb = yNt + (fTop + 6 - yNt) * t1, ba = yNb + (hy - yNb) * t0, bb = yNb + (hy - yNb) * t1;
          const lit = r() > 0.3, inset = (xb - xa) * 0.08;
          const gl = g.createLinearGradient(0, ya, 0, ba);
          gl.addColorStop(0, lit ? 'rgba(150,210,220,0.32)' : 'rgba(40,60,66,0.4)'); gl.addColorStop(1, lit ? 'rgba(90,150,170,0.14)' : 'rgba(20,30,34,0.4)');
          poly(g, [[xa + inset * side * -1, ya + 8], [xb - inset * side * -1, yb + 8], [xb - inset * side * -1, bb - 10], [xa + inset * side * -1, ba - 10]], gl, 'rgba(120,150,156,0.35)', 3);
          for (let k = 1; k < 4; k++) {                                                     // 架子上的東西
            const yy = (ya + (ba - ya) * k / 4 + yb + (bb - yb) * k / 4) / 2;
            line(g, xa, yy, xb, yy + (yb - ya) * 0.1, 'rgba(0,0,0,0.3)', 3);
            if (lit && r() > 0.3) for (let q = 0; q < 3; q++) { const bx = xa + (xb - xa) * (0.15 + q * 0.28); rect(g, Math.min(bx, bx + (xb - xa) * 0.18), yy - 18 * (1 - t0 * 0.6), Math.abs(xb - xa) * 0.18, 16 * (1 - t0 * 0.6), ['#4f6f78', '#7a6a4a', '#5a4f6a'][(i + q + k) % 3]); }
          }
          rect(g, Math.min(xa, xb), (ba + bb) / 2 - 10, Math.abs(xb - xa), 6, 'rgba(240,206,110,0.35)');  // 價格條
        }
      }
      vgrad(g, 0, hy, cw, ch - hy, [[0, '#1a2529'], [0.5, '#10181b'], [1, '#090d0f']]);      // 地：亮亮的磁磚
      floorLines(g, S, 'rgba(160,200,210,0.06)', 7, 9);
      reflect(g, vx, hy, cw * 0.18, (ch - hy) * 0.8, '#bfe6ee', 0.08);
      // 購物車牆（老鍾在後面打）：幫手的位置旁邊
      const gx = land ? 1160 * cw / 1280 : 640 * cw / 720, gy = land ? 560 * ch / 720 : 640 * ch / 1280;
      for (let i = 0; i < 4; i++) cart(g, gx - 40 + (i % 2) * 46, gy + 24 - Math.floor(i / 2) * 40, land ? 0.8 : 0.95, (i % 2 ? 0.3 : -0.25));
      vignette(g, cw, ch, 0.72);
    },
    live(c, S, now) {
      const { cw, ch, hy, land } = S, vx = cw * 0.5, top = ch * 0.04, fTop = ch * (land ? 0.16 : 0.15);
      // 12/22：燈管穿過上方的跑條和「誰 出手：剩幾秒」，字看不清楚。HUD 那一條先壓暗，裡面的燈管只留一點點亮
      const band = hudBand(S), bg = c.createLinearGradient(0, 0, 0, band + 46);
      bg.addColorStop(0, 'rgba(3,5,6,0.8)'); bg.addColorStop(band / (band + 46), 'rgba(3,5,6,0.66)'); bg.addColorStop(1, 'rgba(3,5,6,0)');
      c.fillStyle = bg; c.fillRect(0, 0, cw, band + 46);
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {                                                          // 燈管一閃一閃
        const t = i / 5, y = top + (fTop - top) * (1 - Math.pow(1 - t, 1.6)), w = (cw * 0.5) * (1 - t) + 30 * t;
        const f = i === 1 ? flick(now, 9, 55) : i === 3 ? flick(now, 4, 140) : 1, under = y < band;
        c.fillStyle = 'rgba(214,240,244,' + (under ? 0.16 : 0.45) * f + ')'; c.fillRect(vx - w / 2 + 4, y + 2, w - 8, 3 + 3 * (1 - t));
        const g = c.createRadialGradient(vx, y + 10, 4, vx, y + 10, w * 0.7);
        g.addColorStop(0, 'rgba(170,220,230,' + (under ? 0.04 : 0.1) * f + ')'); g.addColorStop(1, 'rgba(170,220,230,0)');
        c.fillStyle = g; c.fillRect(vx - w * 0.7, y - w * 0.2, w * 1.4, w);
        if (i === 1) { c.fillStyle = 'rgba(170,220,230,' + 0.06 * f + ')'; c.fillRect(vx - cw * 0.1, hy, cw * 0.2, (ch - hy) * 0.6); }
      }
      c.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 5; i++) {                                                          // 冷氣從櫃子底下飄出來
        const p = (now / 9000 + i / 5) % 1, side = i % 2 ? 1 : -1;
        c.globalAlpha = 0.12 * Math.sin(p * Math.PI);
        c.beginPath(); c.ellipse(side < 0 ? cw * (0.08 + p * 0.2) : cw * (0.92 - p * 0.2), hy + (ch - hy) * 0.2 - p * 20, 70, 18, 0, 0, TAU); c.fillStyle = '#cfe6ee'; c.fill();
      }
      c.globalAlpha = 1;
      if (S.fight && S.alarm) {                                                             // 警報響著：牆上一下一下地紅
        const pl = 0.5 + 0.5 * Math.sin(now / 160);
        c.fillStyle = 'rgba(255,120,90,' + 0.05 * pl + ')'; c.fillRect(0, 0, cw, hy + 40);
      }
    },
  };
  // 超市後門：鐵門、推桿、籠子罩住的小燈、往上的樓梯間、疊起來的籃子
  SC.backdoor = {
    paint(g, S) {
      const { cw, ch, hy, r, land } = S;
      vgrad(g, 0, 0, cw, ch, [[0, '#07090b'], [1, '#0d1012']]);
      rect(g, 0, ch * 0.04, cw, hy - ch * 0.04, '#1d2022');                                   // 牆
      for (let y = ch * 0.06; y < hy; y += 22) for (let x = (Math.floor(y / 22) % 2) * 24; x < cw; x += 48) {
        g.fillStyle = 'rgba(70,58,52,' + (0.18 + r() * 0.16) + ')'; g.fillRect(x + 1, y + 1, 46, 20);
      }
      const dx = cw * (land ? 0.42 : 0.4), dw = cw * (land ? 0.13 : 0.22), dt = ch * (land ? 0.12 : 0.15);
      rect(g, dx - dw / 2 - 8, dt - 8, dw + 16, hy - dt + 8, '#121416');
      vgrad(g, dx - dw / 2, dt, dw, hy - dt, [[0, '#4a5254'], [1, '#30363a']]);              // 鐵門
      rect(g, dx - dw * 0.4, dt + (hy - dt) * 0.5, dw * 0.8, 10, '#8a9296');                 // 推桿
      rect(g, dx - dw * 0.3, dt + (hy - dt) * 0.18, dw * 0.6, 34, '#d8d2c2');
      txt(g, '員工專用', dx, dt + (hy - dt) * 0.18 + 17, land ? 16 : 20, '#3a3026', 'center', 900);
      g.save(); g.translate(dx + dw * 0.3, dt + (hy - dt) * 0.36); g.rotate(0.06);           // 手寫的紙
      rect(g, -26, -16, 52, 32, '#e8e1cf'); txt(g, '隨手關門', 0, 0, 11, '#4a4036', 'center', 700); g.restore();
      const sx = cw * (land ? 0.7 : 0.78), sw = cw * (land ? 0.2 : 0.3);                      // 樓梯間的入口
      rect(g, sx - sw / 2, dt - 10, sw, hy - dt + 10, '#0a0c0d');
      for (let i = 0; i < 7; i++) { const y = hy - i * (hy - dt) / 8; rect(g, sx - sw / 2 + i * sw * 0.06, y - 6, sw - i * sw * 0.06, 6, 'rgba(90,96,98,' + (0.5 - i * 0.05) + ')'); }
      line(g, sx - sw / 2 + 6, hy - 10, sx + sw / 2 - 10, dt + 10, 'rgba(160,166,168,0.4)', 4);  // 扶手
      for (let i = 0; i < 3; i++) for (let k = 0; k < 3 - i; k++) {                           // 疊起來的籃子
        const bx = cw * 0.1 + k * 52 + i * 26, by = hy - 12 - i * 36;
        rect(g, bx, by - 34, 48, 34, ['#2f5e5a', '#6a4a3a', '#3d4f6a'][(i + k) % 3]);
        g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 2; for (let q = 1; q < 4; q++) line(g, bx + q * 12, by - 32, bx + q * 12, by - 2, 'rgba(0,0,0,0.3)', 2);
      }
      vgrad(g, 0, hy, cw, ch - hy, [[0, '#24292b'], [1, '#0c0f10']]);                       // 地：水泥，一條排水溝
      floorLines(g, S, 'rgba(150,160,160,0.05)', 6, 7);
      rect(g, 0, hy + (ch - hy) * 0.14, cw, 10, 'rgba(0,0,0,0.4)');
      for (let x = 0; x < cw; x += 16) rect(g, x, hy + (ch - hy) * 0.14 + 2, 8, 6, 'rgba(120,128,130,0.18)');
      pool(g, dx, hy + 10, dw * 1.6, (ch - hy) * 0.25, LAMP, 0.28);
      vignette(g, cw, ch, 0.75);
    },
    live(c, S, now) {
      const { cw, ch, hy, land } = S, dx = cw * (land ? 0.42 : 0.4), dt = ch * (land ? 0.12 : 0.15);
      const f = flick(now, 6, 120), bx = dx, by = dt - 26;                                   // 籠子小燈
      c.fillStyle = '#2a2e30'; c.fillRect(bx - 14, by - 12, 28, 6);
      c.fillStyle = 'rgba(255,216,146,' + (0.5 + 0.5 * f) + ')'; c.beginPath(); c.arc(bx, by + 4, 9, 0, TAU); c.fill();
      c.strokeStyle = '#3a3f42'; c.lineWidth = 2; c.beginPath(); c.arc(bx, by + 4, 12, 0, Math.PI); c.stroke();
      const g = c.createRadialGradient(bx, by + 4, 2, bx, by + 4, 160);
      g.addColorStop(0, 'rgba(255,216,146,' + 0.3 * f + ')'); g.addColorStop(1, 'rgba(255,216,146,0)');
      c.fillStyle = g; c.fillRect(bx - 160, by - 156, 320, 320);
      const p = (now / 1100) % 1;                                                           // 屋簷滴下來的水
      c.fillStyle = 'rgba(170,196,212,0.5)'; c.fillRect(cw * 0.6, ch * 0.05 + p * (hy - ch * 0.05), 2, 8);
      rain(c, cw, ch, now, 26, { slant: 0.1, col: 'rgba(160,190,200,0.14)' });
    },
  };
  // 街：騎樓／回程的大街／一般的路。都在下雨
  SC.street = {
    variant(tl, name) { return /騎樓/.test(name) ? 'arcade' : /大街|回程/.test(name) ? 'avenue' : 'road'; },
    paint(g, S) {
      const { cw, ch, hy, r, land, v } = S;
      vgrad(g, 0, 0, cw, ch, [[0, '#05070b'], [0.3, '#10161e'], [0.31, '#171c22'], [1, '#0a0d11']]);
      if (v === 'arcade') {                                                                 // 騎樓：上面一片頂、一根一根柱子、拉下來的鐵捲門
        rect(g, 0, 0, cw, ch * 0.08, '#121518');
        const shops = land ? 5 : 3, sw = cw / shops, top = ch * (land ? 0.17 : 0.1);
        const names = ['早餐', '五金', '眼鏡', '水電', '藥局', '麵店'];
        for (let i = 0; i < shops; i++) {
          const x = i * sw;
          rect(g, x + 6, top, sw - 12, ch * 0.05, '#1c2226');
          txt(g, names[(i + Math.floor(r() * 3)) % names.length], x + sw / 2, top + ch * 0.025, land ? 22 : 26, 'rgba(232,200,130,' + (0.22 + r() * 0.2) + ')', 'center', 900);
          shutter(g, x + 10, top + ch * 0.06, sw - 20, hy - top - ch * 0.06, '#2c3236');
        }
        for (let i = 0; i <= shops; i++) {
          const x = i * sw;
          vgrad(g, x - 16, 0, 32, hy + (ch - hy) * 0.1, [[0, '#2a2f33'], [1, '#1a1e21']]);   // 柱子
          line(g, x + 14, ch * 0.08, x + 14, hy, 'rgba(242,180,90,0.12)', 3);
        }
        vgrad(g, 0, hy, cw, ch - hy, [[0, '#262b2f'], [1, '#0d1013']]);
        floorLines(g, S, 'rgba(170,180,186,0.06)', 7, 9);
        scooter(g, cw * (land ? 0.18 : 0.2), hy + 40, land ? 0.9 : 1, 0, '#5a4a3c');
        pool(g, cw * 0.62, hy - 30, cw * 0.2, (ch - hy) * 0.2, LAMP, 0.22);                // 誰家門口還點著一盞
      } else {
        const blds = land ? 9 : 6;                                                           // 遠處的大樓，幾扇窗還亮著燭光
        for (let i = 0; i < blds; i++) {
          const x = i * cw / blds + r() * 14, w = cw / blds - 8, h = ch * (0.12 + r() * 0.12);
          rect(g, x, hy - h, w, h, 'rgba(8,11,15,0.95)');
          for (let y = hy - h + 10; y < hy - 10; y += 16) for (let xx = x + 6; xx < x + w - 10; xx += 14) if (r() < 0.06) rect(g, xx, y, 6, 7, 'rgba(242,180,90,0.5)');
        }
        if (v === 'avenue') {                                                                // 遠處那間超市的招牌
          const mx = cw * (land ? 0.78 : 0.72), my = hy - ch * 0.13;
          rect(g, mx - 70, my - 18, 140, 36, '#0e2222');
          S.marketSign = { x: mx, y: my };
        }
        vgrad(g, 0, hy, cw, ch - hy, [[0, '#20262c'], [1, '#0b0e11']]);                      // 馬路
        g.strokeStyle = 'rgba(220,214,190,0.18)'; g.lineWidth = 6; g.setLineDash([40, 50]);
        g.beginPath(); g.moveTo(cw * 0.5, hy); g.lineTo(cw * 0.5, ch); g.stroke(); g.setLineDash([]);
        line(g, cw * 0.47, hy, cw * 0.05, ch, 'rgba(220,214,190,0.1)', 5);
        line(g, cw * 0.53, hy, cw * 0.95, ch, 'rgba(220,214,190,0.1)', 5);
        if (v === 'avenue') {
          for (const [x, s] of [[0.2, 1], [0.84, 0.8]]) {                                    // 不會亮的紅綠燈
            const lx = cw * x, ly = hy - ch * 0.18 * s;
            line(g, lx, hy + 10, lx, ly, '#262b2f', 6);
            rect(g, lx - 12, ly - 46 * s, 24, 46 * s, '#1a1d20');
            for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(lx, ly - 38 * s + k * 14 * s, 5 * s, 0, TAU); g.fillStyle = 'rgba(90,96,98,0.5)'; g.fill(); }
          }
          scooter(g, cw * 0.14, hy + (ch - hy) * 0.12, land ? 0.8 : 1, 1.4, '#4a5a62');
          scooter(g, cw * 0.82, hy + (ch - hy) * 0.06, land ? 0.7 : 0.85, 0, '#6a5240');
          cans(g, cw * 0.5, hy + (ch - hy) * 0.22, 9, r, land ? 1 : 1.1);
          g.save(); g.translate(cw * 0.42, hy + (ch - hy) * 0.2); g.rotate(-0.2);             // 破掉的袋子
          poly(g, [[-30, 0], [30, -6], [26, 20], [-24, 22]], 'rgba(220,210,190,0.35)'); g.restore();
        } else {
          lampPost(g, cw * 0.08, hy - ch * 0.2, hy + 20, false);
          pool(g, cw * 0.12, hy + 30, cw * 0.22, (ch - hy) * 0.2, LAMP, 0.32);
          g.fillStyle = '#15191c';                                                            // 停著的車
          g.beginPath(); g.moveTo(cw * 0.66, hy + 30); g.quadraticCurveTo(cw * 0.7, hy - 20, cw * 0.82, hy - 18); g.lineTo(cw * 0.95, hy + 4); g.lineTo(cw * 0.97, hy + 34); g.closePath(); g.fill();
          scooter(g, cw * 0.3, hy + 28, land ? 0.7 : 0.85, 0, '#4a5a62');
        }
      }
      vignette(g, cw, ch, 0.75);
    },
    live(c, S, now) {
      const { cw, ch, hy, land, v } = S;
      if (S.marketSign) {                                                                    // 回頭看：最後一波，超市整棟暗下來
        const dark = S.fight && S.wave >= 2, k = dark ? 0 : 1, f = dark ? (Math.sin(now / 40) > 0.95 ? 0.4 : 0) : flick(now, 2, 160);
        const a = Math.max(k, f);
        if (a > 0) {
          const g = c.createRadialGradient(S.marketSign.x, S.marketSign.y, 2, S.marketSign.x, S.marketSign.y, 120);
          g.addColorStop(0, 'rgba(201,242,232,' + 0.25 * a + ')'); g.addColorStop(1, 'rgba(201,242,232,0)');
          c.fillStyle = g; c.fillRect(S.marketSign.x - 120, S.marketSign.y - 120, 240, 240);
          c.font = fontOf(land ? 20 : 22, 900); c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillStyle = 'rgba(201,242,232,' + 0.85 * a + ')'; c.fillText('好日子超市', S.marketSign.x, S.marketSign.y + 1);
        }
      }
      if (v === 'road') { const f = flick(now, 5, 200); c.fillStyle = 'rgba(255,216,146,' + 0.7 * f + ')'; c.fillRect(cw * 0.08 + 26, hy - ch * 0.2 + 8, 26, 4); }
      const heavy = v === 'avenue' ? 1.6 : v === 'arcade' ? 0.8 : 1.1;
      if (v === 'arcade') rain(c, cw, ch, now, Math.round(30 * heavy), { slant: 0.15, top: 0, bottom: ch, col: 'rgba(160,190,200,0.12)' });
      else rain(c, cw, ch, now, Math.round((land ? 70 : 56) * heavy), { slant: 0.2, col: 'rgba(170,196,212,0.24)' });
      splashes(c, cw, ch, now, S, v === 'arcade' ? 6 : 14);
      if (S.fight && S.wild) {                                                               // 暴走：畫面變紅、一跳一跳；壓下來那一刻一下子乾淨
        const pl = 0.5 + 0.5 * Math.sin(now / 95);
        c.fillStyle = 'rgba(160,40,20,' + (0.1 + 0.08 * pl) + ')'; c.fillRect(0, 0, cw, ch);
        const g = c.createRadialGradient(cw / 2, ch * 0.45, Math.min(cw, ch) * 0.25, cw / 2, ch * 0.45, Math.max(cw, ch) * 0.7);
        g.addColorStop(0, 'rgba(240,122,42,0)'); g.addColorStop(1, 'rgba(120,24,10,' + (0.35 + 0.15 * pl) + ')');
        c.fillStyle = g; c.fillRect(0, 0, cw, ch);
      }
    },
  };
  // 大樓門口（外面：撞凹的鐵捲門、沙包）／大廳（裡面：信箱、樓梯口、塌掉的牆角、地上的蠟燭）
  SC.lobby = {
    variant(tl, name, S) { return S.hall || /大廳/.test(name) ? 'hall' : 'gate'; },
    paint(g, S) {
      const { cw, ch, hy, r, land, v } = S;
      if (v === 'gate') {
        vgrad(g, 0, 0, cw, ch, [[0, '#05070a'], [1, '#0d0f12']]);
        rect(g, 0, ch * 0.02, cw, hy - ch * 0.02, '#1b1c1e');                                // 大樓正面
        for (let y = ch * 0.03; y < ch * 0.12; y += 40) for (let x = 20; x < cw - 40; x += 70) {
          const lit = r() < 0.18; rect(g, x, y, 40, 26, lit ? 'rgba(242,180,90,0.45)' : 'rgba(10,12,14,0.9)');
          if (lit) glow(g, x + 20, y + 13, 30, LAMP, 0.2);
        }
        const sx = cw * 0.5, sw = cw * (land ? 0.34 : 0.62), st = ch * (land ? 0.14 : 0.16);
        rect(g, sx - sw / 2 - 14, st - 16, sw + 28, hy - st + 16, '#121315');
        shutter(g, sx - sw / 2, st, sw, hy - st, '#3c4246', { x: sx + sw * 0.08, y: st + (hy - st) * 0.55, r: sw * 0.2 });
        g.save(); g.translate(sx - sw * 0.3, st + (hy - st) * 0.3); g.rotate(-0.05);         // 貼在門上的公告
        rect(g, -38, -26, 76, 52, '#e6dfcc');
        txt(g, '天黑以前', 0, -9, 13, '#3a3026', 'center', 900); txt(g, '回來', 0, 10, 13, '#3a3026', 'center', 900);
        g.restore();
        vgrad(g, 0, hy, cw, ch - hy, [[0, '#24282b'], [1, '#0b0d0f']]);
        floorLines(g, S, 'rgba(160,160,150,0.05)', 6, 8);
        sandbags(g, cw * 0.04, hy + 16, land ? 5 : 3, land ? 0.9 : 1);
        sandbags(g, cw * (land ? 0.74 : 0.64), hy + 16, land ? 5 : 4, land ? 0.9 : 0.9);
        pool(g, sx, hy, sw * 0.6, (ch - hy) * 0.2, LAMP, 0.18);
      } else {
        vgrad(g, 0, 0, cw, ch, [[0, '#0a0908'], [1, '#110f0d']]);
        rect(g, 0, ch * 0.03, cw, hy - ch * 0.03, '#221e1a');                                 // 大廳的牆
        const mx = cw * (land ? 0.08 : 0.06), mw = cw * (land ? 0.2 : 0.3), mt = ch * (land ? 0.16 : 0.16);
        rect(g, mx, mt, mw, hy - mt - ch * 0.05, '#3a3a36');                                 // 信箱
        for (let y = mt + 8; y < hy - ch * 0.05 - 20; y += 26) for (let x = mx + 6; x < mx + mw - 30; x += 34) {
          rect(g, x, y, 28, 20, '#4a4a44'); rect(g, x + 4, y + 6, 20, 3, '#24241f');
          if (r() < 0.2) rect(g, x + 8, y - 4, 14, 8, '#d8d0bc');
        }
        const hx = cw * (land ? 0.46 : 0.5), hw = cw * (land ? 0.16 : 0.24), ht = ch * 0.09;  // 塌掉的牆角：外面是對街、下著雨
        const hole = [[hx - hw / 2, hy - 10], [hx - hw * 0.42, ht + 40], [hx - hw * 0.1, ht], [hx + hw * 0.3, ht + 30], [hx + hw / 2, hy - 20]];
        // 12/22：直豎的手機上原本是一大塊純黑。改成看得到外面：雨夜的天、對街的樓（一兩扇還亮著）、遠處路燈的霧光
        g.save(); poly(g, hole, '#0b1016'); g.clip();
        vgrad(g, hx - hw / 2, ht, hw, hy - ht, [[0, '#18212b'], [0.5, '#0f151c'], [1, '#080b0f']]);
        glow(g, hx + hw * 0.22, ht + (hy - ht) * 0.34, hw * 0.55, '#9fb4c8', 0.16);
        const b1 = ht + (hy - ht) * 0.3, b2 = ht + (hy - ht) * 0.42;
        rect(g, hx - hw * 0.5, b1, hw * 0.48, hy - b1, '#0a0e12'); rect(g, hx + hw * 0.06, b2, hw * 0.5, hy - b2, '#0c1116');
        for (let y = b1 + 14; y < hy - 30; y += 30) for (let x = hx - hw * 0.44; x < hx - hw * 0.08; x += 22) rect(g, x, y, 10, 14, r() < 0.12 ? 'rgba(242,180,90,0.42)' : 'rgba(120,140,160,0.1)');
        for (let y = b2 + 16; y < hy - 30; y += 32) for (let x = hx + hw * 0.12; x < hx + hw * 0.5; x += 24) rect(g, x, y, 10, 14, r() < 0.1 ? 'rgba(242,180,90,0.38)' : 'rgba(120,140,160,0.09)');
        g.restore();
        poly(g, hole, null, '#2c241e', 9); poly(g, hole, null, '#5a4c40', 2.5);              // 斷掉的磚邊
        for (let i = 0; i < hole.length - 1; i++) {                                          // 邊上缺一角一角的磚
          const [x0, y0] = hole[i], [x1, y1] = hole[i + 1];
          for (let k = 1; k < 4; k++) { const t = k / 4 + (r() - 0.5) * 0.1, bx = x0 + (x1 - x0) * t, by = y0 + (y1 - y0) * t;
            g.save(); g.translate(bx, by); g.rotate(r() * 1.2 - 0.6); rect(g, -9, -5, 18, 10, ['#4a3a30', '#5a5048'][k % 2]); g.restore(); }
        }
        line(g, hx - hw * 0.34, ht + 60, hx - hw * 0.48, ht + 18, '#6a5e52', 3);           // 露出來的鋼筋
        line(g, hx + hw * 0.22, ht + 34, hx + hw * 0.36, ht + 4, '#6a5e52', 3);
        S.hole = { x: hx, w: hw, t: ht, pts: hole };
        poly(g, [[hx - hw * 0.75, hy + 30], [hx - hw * 0.45, hy - 16], [hx - hw * 0.12, hy - 30], [hx + hw * 0.2, hy - 18], [hx + hw * 0.7, hy + 26]], '#2a231d');   // 塌下來的一堆
        pool(g, hx, hy + 34, hw * 0.7, 26, '#9fb4c8', 0.1);                                  // 雨打進來，地上濕一片
        for (let i = 0; i < 20; i++) {                                                       // 碎磚
          const bx = hx - hw * 0.7 + r() * hw * 1.4, by = hy - 20 + r() * 46;
          g.save(); g.translate(bx, by); g.rotate(r() * 3); rect(g, -12, -7, 24, 14, ['#4a3a30', '#5a5048', '#3a342e'][i % 3]); g.restore();
        }
        const sx = cw * (land ? 0.82 : 0.84), sw = cw * (land ? 0.22 : 0.3);                  // 樓梯口
        rect(g, sx - sw / 2, ch * 0.08, sw, hy - ch * 0.08, '#141210');
        for (let i = 0; i < 8; i++) { const y = hy - i * (hy - ch * 0.1) / 9; rect(g, sx - sw / 2 + i * sw * 0.05, y - 6, sw - i * sw * 0.05, 6, 'rgba(110,100,88,' + (0.55 - i * 0.05) + ')'); }
        g.save(); g.translate(cw * (land ? 0.3 : 0.4), ch * (land ? 0.2 : 0.2)); g.rotate(0.03);   // 公告欄
        rect(g, -50, -34, 100, 68, '#5a4a36'); rect(g, -42, -26, 40, 30, '#e6dfcc'); rect(g, 4, -24, 36, 44, '#d9d2c0');
        txt(g, '配給', -22, -11, 12, '#3a3026', 'center', 900); txt(g, '點名', 22, -2, 12, '#3a3026', 'center', 900);
        g.restore();
        vgrad(g, 0, hy, cw, ch - hy, [[0, '#2a241e'], [1, '#0f0c0a']]);                       // 地：磨石子
        floorLines(g, S, 'rgba(200,170,130,0.05)', 6, 8);
        const tx = cw * (land ? 0.62 : 0.66), ty = hy + 14;                                    // 簽名的桌子和本子
        rect(g, tx - 50, ty - 30, 100, 14, '#4a3a2a'); rect(g, tx - 44, ty - 16, 8, 30, '#3a2c20'); rect(g, tx + 36, ty - 16, 8, 30, '#3a2c20');
        rect(g, tx - 22, ty - 40, 44, 12, '#e6dfcc'); line(g, tx + 10, ty - 42, tx + 28, ty - 50, '#2a2a2a', 2);
        sandbags(g, cw * (land ? 0.2 : 0.04), hy + 20, land ? 3 : 2, land ? 0.8 : 0.9);
        S.candles = [[cw * 0.24, hy + (ch - hy) * 0.1], [cw * 0.58, hy + (ch - hy) * 0.06], [cw * 0.9, hy + (ch - hy) * 0.16]];
        for (const [x, y] of S.candles) { pool(g, x, y, 110, 34, LAMP, 0.32); rect(g, x - 5, y - 16, 10, 16, '#e8e0cc'); }
      }
      vignette(g, cw, ch, 0.72);
    },
    live(c, S, now) {
      const { cw, ch, hy, land, v } = S;
      if (v === 'gate') {
        const f = flick(now, 8, 150), x = cw * 0.5, y = ch * (land ? 0.14 : 0.16) - 30;      // 門上那盞燈
        c.fillStyle = 'rgba(255,216,146,' + (0.4 + 0.5 * f) + ')'; c.fillRect(x - 16, y, 32, 6);
        const g = c.createRadialGradient(x, y, 2, x, y, 180); g.addColorStop(0, 'rgba(255,216,146,' + 0.2 * f + ')'); g.addColorStop(1, 'rgba(255,216,146,0)');
        c.fillStyle = g; c.fillRect(x - 180, y - 180, 360, 360);
        rain(c, cw, ch, now, land ? 60 : 48, { slant: 0.18, col: 'rgba(170,196,212,0.22)' });
        splashes(c, cw, ch, now, S, 12);
      } else {
        if (S.hole) {                                                                        // 洞外的雨，和從斷口滴進來的水
          const Hh = S.hole;
          c.save(); c.beginPath();
          if (Hh.pts) { c.moveTo(Hh.pts[0][0], Hh.pts[0][1]); for (const [x, y] of Hh.pts.slice(1)) c.lineTo(x, y); c.closePath(); }
          else c.rect(Hh.x - Hh.w / 2, Hh.t, Hh.w, hy - Hh.t);
          c.clip(); rain(c, cw, ch, now, 44, { slant: 0.2, top: Hh.t, bottom: hy, col: 'rgba(170,196,212,0.34)' }); c.restore();
          for (let i = 0; i < 4; i++) {
            const p = (now / 900 + hash(i + 41)) % 1, x = Hh.x - Hh.w * 0.3 + hash(i + 17) * Hh.w * 0.6, y0 = Hh.t + 30 + hash(i + 23) * 30;
            c.fillStyle = 'rgba(190,214,228,' + 0.5 * (1 - p) + ')'; c.fillRect(x, y0 + p * (hy + 30 - y0), 2, 7);
          }
          c.strokeStyle = 'rgba(170,196,212,0.24)'; c.lineWidth = 1.5;                         // 濕的那一片上的小水圈
          for (let i = 0; i < 5; i++) {
            const p = (now / 800 + hash(i + 61)) % 1, x = Hh.x - Hh.w * 0.55 + hash(i + 67) * Hh.w * 1.1, y = hy + 24 + hash(i + 71) * 26, rr = 2 + 9 * p;
            c.globalAlpha = 1 - p; c.beginPath(); c.ellipse(x, y, rr, rr * 0.3, 0, 0, TAU); c.stroke();
          }
          c.globalAlpha = 1;
        }
        for (const [i, [x, y]] of (S.candles || []).entries()) {                              // 蠟燭的火
          const f = 0.8 + 0.2 * Math.sin(now / 80 + i * 2) * Math.sin(now / 47 + i);
          c.fillStyle = 'rgba(255,216,146,' + f + ')'; c.beginPath(); c.ellipse(x, y - 21, 4, 7 * f, 0, 0, TAU); c.fill();
        }
        for (let i = 0; i < 10; i++) {                                                       // 飄著的灰
          const p = (now / 12000 + hash(i + 3)) % 1, x = hash(i + 8) * cw, y = hy - p * hy * 0.8;
          c.fillStyle = 'rgba(242,220,180,' + 0.25 * Math.sin(p * Math.PI) + ')'; c.fillRect(x + Math.sin(now / 900 + i) * 10, y, 2, 2);
        }
      }
    },
  };
  // 颱風夜的巷口（3:17）：招牌掉下來的地方。斜的大雨、晃的電線、歪掉的路燈、偶爾一道閃電。
  // 僵住的時候：雨幾乎停在空中、畫面變冷。
  SC.typhoon = {
    paint(g, S) {
      const { cw, ch, hy, r, land } = S;
      vgrad(g, 0, 0, cw, ch, [[0, '#04060a'], [0.3, '#0c121a'], [0.31, '#11161c'], [1, '#07090c']]);
      for (const side of [-1, 1]) {                                                          // 巷子兩邊的樓
        const xN = side < 0 ? 0 : cw, xF = side < 0 ? cw * 0.3 : cw * 0.7;
        poly(g, [[xN, 0], [xF, ch * 0.06], [xF, hy], [xN, hy + (ch - hy) * 0.25]], '#0e1216');
        for (let i = 0; i < 6; i++) {
          const t = i / 6, x = xN + (xF - xN) * t, w = (xF - xN) / 6 * 0.6;
          for (let k = 0; k < 4; k++) { const y = ch * 0.05 + k * (hy - ch * 0.05) / 4.5 + t * 20; rect(g, Math.min(x, x + w), y, Math.abs(w), 22 * (1 - t * 0.5), r() < 0.08 ? 'rgba(242,180,90,0.3)' : 'rgba(4,6,8,0.85)'); }
        }
        rect(g, Math.min(xN, xF), hy - 40, Math.abs(xF - xN) * 0.5, 40, 'rgba(0,0,0,0)');
      }
      rect(g, cw * 0.3, ch * 0.06, cw * 0.4, hy - ch * 0.06, '#0a0e13');                    // 巷子盡頭
      vgrad(g, 0, hy, cw, ch - hy, [[0, '#1b2026'], [1, '#090b0e']]);
      floorLines(g, S, 'rgba(150,170,186,0.05)', 6, 8);
      g.save(); g.translate(cw * (land ? 0.6 : 0.56), hy + (ch - hy) * 0.06); g.rotate(-0.12);   // 砸下來的招牌（鐘錶行）
      rect(g, -cw * 0.2, -36, cw * 0.4, 72, '#2a1e1a'); g.lineWidth = 4; g.strokeStyle = '#5a4030'; g.strokeRect(-cw * 0.2, -36, cw * 0.4, 72);
      txt(g, '時光鐘錶', 0, 2, land ? 34 : 38, 'rgba(232,200,130,0.4)', 'center', 900);
      line(g, -cw * 0.05, -36, cw * 0.02, 36, 'rgba(0,0,0,0.6)', 3);
      g.restore();
      cans(g, cw * 0.5, hy + (ch - hy) * 0.16, 5, r, 1);
      scooter(g, cw * 0.18, hy + (ch - hy) * 0.1, land ? 0.8 : 1, 1.5, '#4a5a62');
      lampPost(g, cw * 0.86, hy - ch * 0.22, hy + 26, true);
      vignette(g, cw, ch, 0.8);
    },
    live(c, S, now) {
      const { cw, ch, hy, land } = S, frozen = S.fight && S.freeze;
      const t = frozen ? (S.frozeAt || now) + (now - (S.frozeAt || now)) * 0.06 : now;   // 僵住：時間幾乎停了
      c.strokeStyle = 'rgba(20,24,28,0.9)'; c.lineWidth = 2;                                 // 晃的電線
      for (let i = 0; i < 3; i++) {
        const sway = Math.sin(t / 420 + i) * 18;
        c.beginPath(); c.moveTo(0, ch * (0.08 + i * 0.03)); c.quadraticCurveTo(cw * 0.5, ch * (0.14 + i * 0.03) + sway, cw, ch * (0.07 + i * 0.035)); c.stroke();
      }
      const f = flick(t, 11, 60), lx = cw * 0.86 + 34, ly = hy - ch * 0.22 + 16;            // 歪掉的路燈
      c.fillStyle = 'rgba(255,216,146,' + 0.8 * f + ')'; c.fillRect(lx - 4, ly + 2, 24, 4);
      const g = c.createRadialGradient(lx + 8, ly + 4, 2, lx + 8, ly + 140, 220);
      g.addColorStop(0, 'rgba(255,216,146,' + 0.22 * f + ')'); g.addColorStop(1, 'rgba(255,216,146,0)');
      c.fillStyle = g; c.fillRect(lx - 220, ly - 60, 440, 420);
      const gust = 0.35 + 0.2 * Math.sin(t / 1300);
      rain(c, cw, ch, t, land ? 110 : 90, { slant: gust, speed: 1.5, len: 34, lw: 1.8, col: 'rgba(180,204,220,0.3)' });
      splashes(c, cw, ch, t, S, 18);
      const ph = (t / 7300) % 1;                                                             // 閃電
      if (!frozen && ph < 0.03) { c.fillStyle = 'rgba(220,230,255,' + (ph < 0.012 ? 0.22 : 0.08) + ')'; c.fillRect(0, 0, cw, ch); }
      if (frozen) {                                                                          // 解離：冷、悶、四邊暗下來
        c.fillStyle = 'rgba(40,70,110,0.18)'; c.fillRect(0, 0, cw, ch);
        const v = c.createRadialGradient(cw / 2, ch * 0.45, Math.min(cw, ch) * 0.2, cw / 2, ch * 0.45, Math.max(cw, ch) * 0.65);
        v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(4,8,16,0.55)');
        c.fillStyle = v; c.fillRect(0, 0, cw, ch);
      }
    },
  };
  // 大樓的房間：膠帶貼成 X 的窗、地上的床墊、小凳子上一盞燈、疊起來的罐頭
  SC.room = {
    paint(g, S) {
      const { cw, ch, hy, land } = S;
      vgrad(g, 0, 0, cw, ch, [[0, '#0c0b0a'], [1, '#141210']]);
      rect(g, 0, 0, cw, hy, '#1f1c18');
      for (let x = 0; x < cw; x += 36) line(g, x, 0, x, hy, 'rgba(0,0,0,0.12)', 2);           // 壁紙的直紋
      const wx = cw * (land ? 0.56 : 0.6), ww = cw * (land ? 0.22 : 0.34), wt = ch * (land ? 0.12 : 0.13), wh = hy - wt - ch * 0.06;
      rect(g, wx - 10, wt - 10, ww + 20, wh + 20, '#3a3128');
      vgrad(g, wx, wt, ww, wh, [[0, '#0e1520'], [1, '#18222e']]);
      S.win = { x: wx, y: wt, w: ww, h: wh };
      g.lineWidth = 8; g.strokeStyle = 'rgba(200,190,160,0.45)';
      g.beginPath(); g.moveTo(wx + 6, wt + 6); g.lineTo(wx + ww - 6, wt + wh - 6); g.moveTo(wx + ww - 6, wt + 6); g.lineTo(wx + 6, wt + wh - 6); g.stroke();
      line(g, wx + ww / 2, wt, wx + ww / 2, wt + wh, '#3a3128', 6);
      g.save(); g.translate(cw * (land ? 0.3 : 0.2), ch * (land ? 0.16 : 0.15)); g.rotate(-0.04);   // 月曆
      rect(g, -34, -40, 68, 80, '#e6dfcc'); rect(g, -34, -40, 68, 16, '#8a4a3a');
      for (let k = 0; k < 4; k++) for (let q = 0; q < 5; q++) rect(g, -28 + q * 12, -18 + k * 13, 8, 8, 'rgba(60,50,40,0.25)');
      g.restore();
      vgrad(g, 0, hy, cw, ch - hy, [[0, '#2c2620'], [1, '#100d0b']]);                         // 木地板
      for (let i = 1; i < 12; i++) { const y = hy + (ch - hy) * Math.pow(i / 12, 1.7); line(g, 0, y, cw, y, 'rgba(0,0,0,0.18)', 2); }
      const bx = cw * (land ? 0.1 : 0.06), by = hy + 10;                                       // 床墊和毯子
      g.fillStyle = '#4a4238'; g.beginPath(); g.moveTo(bx, by + 50); g.lineTo(bx + cw * 0.36, by + 46); g.lineTo(bx + cw * 0.4, by + 90); g.lineTo(bx - 10, by + 96); g.closePath(); g.fill();
      g.fillStyle = '#6a5a7a'; g.beginPath(); g.moveTo(bx + cw * 0.12, by + 52); g.quadraticCurveTo(bx + cw * 0.3, by + 40, bx + cw * 0.38, by + 60); g.lineTo(bx + cw * 0.36, by + 90); g.lineTo(bx + cw * 0.1, by + 92); g.closePath(); g.fill();
      for (let i = 0; i < 3; i++) for (let k = 0; k < 3 - i; k++) { const x = cw * (land ? 0.5 : 0.62) + k * 26 + i * 13, y = hy + 30 - i * 22; rect(g, x, y - 20, 22, 20, i % 2 ? '#9aa0a3' : '#b38b4a'); }
      S.lamp = { x: cw * (land ? 0.86 : 0.88), y: hy + 4 };
      rect(g, S.lamp.x - 22, S.lamp.y, 44, 10, '#4a3a2a'); rect(g, S.lamp.x - 18, S.lamp.y + 10, 6, 40, '#3a2c20'); rect(g, S.lamp.x + 12, S.lamp.y + 10, 6, 40, '#3a2c20');
      vignette(g, cw, ch, 0.7);
    },
    live(c, S, now) {
      const { cw, ch, hy } = S, L0 = S.lamp, f = 0.85 + 0.15 * Math.sin(now / 900) * Math.sin(now / 130);
      if (L0) {                                                                              // 凳子上的小夜燈
        const g = c.createRadialGradient(L0.x, L0.y - 16, 2, L0.x, L0.y - 16, Math.max(cw, ch) * 0.5);
        g.addColorStop(0, 'rgba(255,216,146,' + 0.3 * f + ')'); g.addColorStop(0.4, 'rgba(242,180,90,' + 0.08 * f + ')'); g.addColorStop(1, 'rgba(242,180,90,0)');
        c.fillStyle = g; c.fillRect(0, 0, cw, ch);
        c.fillStyle = 'rgba(255,231,181,' + f + ')'; c.beginPath(); c.arc(L0.x, L0.y - 14, 12, 0, TAU); c.arc(L0.x + 6, L0.y - 17, 10, 0, TAU, true); c.fill('evenodd');
      }
      if (S.win) {                                                                           // 窗上的雨痕
        const W0 = S.win;
        c.save(); c.beginPath(); c.rect(W0.x, W0.y, W0.w, W0.h); c.clip();
        c.strokeStyle = 'rgba(170,196,212,0.22)'; c.lineWidth = 2;
        for (let i = 0; i < 14; i++) { const p = (now / (2200 + hash(i) * 2000) + hash(i + 4)) % 1, x = W0.x + hash(i + 9) * W0.w, y = W0.y + p * W0.h; c.beginPath(); c.moveTo(x, y - 18); c.lineTo(x + 1, y); c.stroke(); }
        c.restore();
      }
    },
  };
  SC.market.variant = (tl, name) => (/冷凍/.test(name) ? 'freezer' : /後門/.test(name) ? 'backdoor' : 'front');

  // ---- 不會動的那一層：存起來 ----
  const CACHE = new Map(), CACHE_META = new Map();
  function cached(key, cw, ch, paint) {
    let cv = CACHE.get(key);
    if (cv) { CACHE.delete(key); CACHE.set(key, cv); return cv; }
    const k = Math.min(1.5, Math.max(0.75, (typeof dpr !== 'undefined' ? dpr : 1) * (typeof scale !== 'undefined' ? scale : 1)));
    cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(cw * k)); cv.height = Math.max(1, Math.round(ch * k));
    const g = cv.getContext('2d');
    g.scale(k, k);
    paint(g);
    CACHE.set(key, cv);
    while (CACHE.size > 5) CACHE.delete(CACHE.keys().next().value);
    return cv;
  }
  function stateOf(tl, c, cw, ch) {
    const g = typeof G !== 'undefined' ? G : null;
    const fight = !!(g && c === (typeof ctx !== 'undefined' ? ctx : null) && g.battle && g.battle.tl === tl && FIGHT.has(g.state));
    let kind = tl.kind || null, name = tl.name || '';
    if (fight && DD.data.battleScenes && g.battle.node) {
      const o = DD.data.battleScenes[g.battle.node.id];
      if (o) { kind = o.kind || kind; name = o.name || name; }
    }
    if (!kind) return null;
    const b = fight ? g.battle : null;
    const S = { tl, cw, ch, land: cw > ch, fight, kind, name, wave: fight ? g.wave || 0 : 0,
      alarm: !!(b && b.rule === 'alarm' && !b.alarmOff), freeze: !!(b && b.freezeOn), frozeAt: b && b.frozeAt,
      wild: !!(fight && g.enemies && g.enemies.some(e => e.k === 'wildshi' && !e.dead && !(e.ks && e.ks.calm))),
      hall: !!(fight && ((g.wave || 0) >= 1 || (g.enemies && g.enemies.some(e => e.k === 'back')))) };
    S.hy = ch * (S.land ? 0.4 : 0.32);
    if (kind === 'market') { const v = SC.market.variant(tl, name); if (v !== 'front') S.kind = v; }
    const D = SC[S.kind];
    if (!D) return null;
    S.v = D.variant ? D.variant(tl, name, S) : '';
    return S;
  }
  return {
    draw(tl, c, cw, ch) {
      const S = stateOf(tl, c, cw, ch);
      if (!S) return false;
      const D = SC[S.kind], seed = tl.seed != null ? tl.seed : 7;
      const paint = g => { S.r = seeded(seed * 31 + 7); D.paint(g, S); };
      if (c === (typeof ctx !== 'undefined' ? ctx : null)) {
        const key = [S.kind, S.v, seed, cw, ch].join('|');
        const meta = {};                                                                     // paint 存下來給 live 用的位置
        const cv = cached(key, cw, ch, g => { paint(g); for (const k of ['marketSign', 'hole', 'candles', 'win', 'lamp']) if (S[k]) meta[k] = S[k]; CACHE_META.set(key, meta); });
        Object.assign(S, CACHE_META.get(key) || {});
        c.drawImage(cv, 0, 0, cw, ch);
      } else paint(c);
      if (D.live) { c.save(); D.live(c, S, performance.now()); c.restore(); }
      return true;
    },
    // 其他時間線（和沒有 kind 的現代）的舊背景
    legacy(tl, c, cw, ch) {
      const now = performance.now(), r = seeded(tl.seed != null ? tl.seed : tl.home * 7919 + 11), hy = ch * 0.22;
      const g = c.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0, tl.sky[0]); g.addColorStop(0.2, tl.sky[1]); g.addColorStop(0.22, tl.ground); g.addColorStop(1, tl.sky[0]);
      c.fillStyle = g; c.fillRect(0, 0, cw, ch);
      if (tl.id === 'stone') {
        c.fillStyle = 'rgba(10,6,4,0.55)'; c.beginPath(); c.moveTo(0, hy);
        for (let x = 0; x <= cw; x += cw / 8) c.lineTo(x, hy - 20 - r() * 70);
        c.lineTo(cw, hy); c.closePath(); c.fill();
        for (let i = 0; i < 24; i++) {
          const y = hy + 20 + r() * (ch - hy - 20), x = r() * cw, k = 0.4 + (y - hy) / (ch - hy), s = (5 + r() * 9) * k;
          const pl = 0.5 + 0.5 * Math.sin(now / 700 + i * 1.7);
          c.beginPath(); c.ellipse(x, y, s * 2.6, s * 1.2, 0, 0, TAU); c.fillStyle = hexA(tl.mark, 0.06 + 0.08 * pl); c.fill();
          c.beginPath(); c.ellipse(x, y, s, s * 0.6, 0, 0, TAU); c.fillStyle = hexA(tl.mark, 0.35 + 0.35 * pl); c.fill();
        }
      } else if (tl.id === 'harbor') {
        c.fillStyle = 'rgba(40,70,92,0.6)'; c.fillRect(0, hy - 46, cw, 46);
        c.strokeStyle = 'rgba(207,234,255,0.25)'; c.lineWidth = 2;
        for (let i = 0; i < 6; i++) { const y = hy - 40 + i * 7, o = (now / 40 + i * 50) % 80; c.beginPath(); for (let x = -o; x < cw; x += 80) { c.moveTo(x, y); c.lineTo(x + 34, y); } c.stroke(); }
        c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 3;
        for (let i = 1; i < 16; i++) { const y = hy + (ch - hy) * Math.pow(i / 16, 1.5); c.beginPath(); c.moveTo(0, y); c.lineTo(cw, y); c.stroke(); }
        c.strokeStyle = hexA(tl.mark, 0.16); c.lineWidth = 2;
        for (let i = 0; i < 14; i++) {
          const y = hy + r() * (ch - hy), len = 60 + r() * 120, x = cw - ((now / 3 * (0.6 + r()) + r() * cw) % (cw + len));
          c.beginPath(); c.moveTo(x, y); c.lineTo(x + len, y); c.stroke();
        }
      } else if (tl.id === 'modern') {
        for (let i = 0; i < 10; i++) {
          const x = i * cw / 10 + r() * 16, w = cw / 10 - 10, h = 60 + r() * 130;
          c.fillStyle = 'rgba(6,8,14,0.8)'; c.fillRect(x, hy - h, w, h);
          c.fillStyle = 'rgba(240,206,130,0.4)';
          for (let y = hy - h + 10; y < hy - 8; y += 14) if (r() < 0.4) c.fillRect(x + 5 + r() * (w - 14), y, 5, 6);
        }
        const dw = cw * 0.12, dh = (ch - hy) * 0.3, dx = cw / 2 - dw / 2, dy = hy + (ch - hy) * 0.08, pl = 0.75 + 0.25 * Math.sin(now / 300);
        c.fillStyle = '#3a2420'; c.fillRect(dx - dw * 0.7, dy - dh * 0.25, dw * 2.4, dh * 1.25);
        const gl = c.createRadialGradient(cw / 2, dy + dh / 2, 0, cw / 2, dy + dh / 2, dw * 3);
        gl.addColorStop(0, 'rgba(255,220,130,' + 0.45 * pl + ')'); gl.addColorStop(0.4, 'rgba(110,235,215,' + 0.2 * pl + ')'); gl.addColorStop(1, 'rgba(110,235,215,0)');
        c.fillStyle = gl; c.fillRect(cw / 2 - dw * 3, dy + dh / 2 - dw * 3, dw * 6, dw * 6);
        const dg = c.createLinearGradient(0, dy, 0, dy + dh); dg.addColorStop(0, '#8ff5e6'); dg.addColorStop(1, '#ffd86b');
        c.fillStyle = dg; c.fillRect(dx, dy, dw, dh);
        c.strokeStyle = 'rgba(190,210,235,0.22)'; c.lineWidth = 2;
        for (let i = 0; i < 70; i++) {
          const x = (r() * cw + now / 3) % (cw + 60) - 30, y = (r() * ch + now / 1.3) % ch;
          c.beginPath(); c.moveTo(x, y); c.lineTo(x - 10, y + 28); c.stroke();
        }
      } else {
        for (let i = 0; i < 9; i++) {
          const x = i * cw / 9 + r() * 20, w = cw / 9 - 14, h = 50 + r() * 110;
          c.fillStyle = 'rgba(4,10,9,0.7)'; c.fillRect(x, hy - h, w, h);
          c.fillStyle = hexA(tl.mark, 0.35);
          for (let y = hy - h + 10; y < hy - 8; y += 16) if (r() < 0.5) c.fillRect(x + 6 + r() * (w - 16), y, 6, 6);
        }
        c.strokeStyle = hexA(tl.mark, 0.1); c.lineWidth = 2;
        for (let i = -10; i <= 10; i++) { c.beginPath(); c.moveTo(cw / 2 + i * 14, hy); c.lineTo(cw / 2 + i * cw * 0.22, ch); c.stroke(); }
        for (let i = 1; i < 12; i++) { const y = hy + (ch - hy) * Math.pow(i / 12, 1.8); c.beginPath(); c.moveTo(0, y); c.lineTo(cw, y); c.stroke(); }
        c.lineWidth = 5; c.lineCap = 'round';
        for (let i = 0; i < 4; i++) {
          const left = i % 2 === 0, x0 = left ? -10 : cw + 10, y0 = hy + 80 + r() * (ch - hy - 160), pl = 0.5 + 0.5 * Math.sin(now / 900 + i);
          c.strokeStyle = hexA(tl.mark, 0.18 + 0.14 * pl);
          c.beginPath(); c.moveTo(x0, y0);
          c.bezierCurveTo(x0 + (left ? 1 : -1) * 120, y0 - 80, x0 + (left ? 1 : -1) * 60, y0 + 90, x0 + (left ? 1 : -1) * 200, y0 + 30);
          c.stroke();
        }
        c.lineCap = 'butt';
      }
    },
    kinds: () => Object.keys(SC).concat(['market:冷凍', 'market:後門', 'street:騎樓', 'street:大街', 'lobby:大廳']),
    clear() { CACHE.clear(); CACHE_META.clear(); },
  };
})();
if (window.DD) { DD.k3 = DD.k3 || {}; DD.k3.bg = K3BG; }
