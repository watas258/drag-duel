'use strict';
// ---- F：特效系統核心 ------------------------------------------------------------------------------
// 全部掛在 window.FX（＝DD.FX）。招式只說「什麼時間放什麼特效」，怎麼畫都在這裡（之後換 WebGL 只換這一檔）。
// 圖層：ground（地面痕跡、背景壓暗）→ 角色 → normal（煙、碎石）→ add（光、火花、弧光、拖尾）→ bloom → 文字
//      → screen（暗角、速度線、黑邊）→ 招式名牌／大招切入 → flash（閃白、衝擊幀）
// 時間：特效時間在頓幀時用 0.22 倍速繼續動；震動、閃光、浮字用真實時間；慢動作 FX.slowmo 會放慢整個世界。
// 品質：量平均幀時間自動降級（FX.q 0.5～1），玩家看不到、也調不到。
// 這一檔載入時不碰 canvas，可以放在任何 js 之後（只要在 00-ns.js 後面）。
(function () {
const FX = window.FX = DD.FX = window.FX || {};
FX.act = FX.act || {};          // 招式特效註冊表：FX.act[style] = { draw(A, ctx, t, S), hit(A, s, S), start(A, S), lift(A, e), cam(A, S) }
FX.cue = FX.cue || {};          // 時間軸指令：FX.cue[name] = (p, S) => {}
FX.presets = FX.presets || {};  // FX.preset(name, x, y, opts) 用的配方
FX.statusFx = FX.statusFx || {};// 狀態事件的預設特效，可以被 kit 覆蓋
// ---- 安全網：ellipse 的半徑是負的就當 0（原生會丟 IndexSizeError，整格畫面停掉）。integration_todo 第 15 條。
// 不出聲（測試會把 warning 當錯）；第一次發生的呼叫位置記在 FX.badEllipse，次數在 FX.badEllipseN，方便找源頭。
// render/prim.js（載入在前）已經全域修補 ellipse／arc 的負半徑（__ddSafeR）；有它就不再包一層。
(() => {
  const C2 = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (!C2 || !C2.ellipse || C2.ellipse.ddSafe || C2.__ddSafeR) return;
  const raw = C2.ellipse;
  const safe = function (x, y, rx, ry, rot, a0, a1, ccw) {
    if (rx < 0 || ry < 0) {
      FX.badEllipseN = (FX.badEllipseN || 0) + 1;
      if (!FX.badEllipse) FX.badEllipse = { rx, ry, stack: String(new Error().stack || '') };
      rx = rx < 0 ? 0 : rx; ry = ry < 0 ? 0 : ry;
    }
    return raw.call(this, x, y, rx, ry, rot, a0, a1, ccw);
  };
  safe.ddSafe = true;
  C2.ellipse = safe;
})();
FX.q = 1;
const TAU = Math.PI * 2;
const cl01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const eo = t => 1 - Math.pow(1 - cl01(t), 3);
const ein = t => { t = cl01(t); return t * t * t; };
const eio = t => { t = cl01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const eback = t => { t = cl01(t); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
FX.ease = { out: eo, in: ein, inOut: eio, back: eback, clamp: cl01, lerp };
const rand = (a, b) => a + Math.random() * (b - a);
FX.rand = rand;

// ---- colours ----------------------------------------------------------------------------------------
function rgbOf(c) {
  if (!c) return [255, 255, 255];
  if (c[0] === '#') {
    let h = c.slice(1); if (h.length === 3) h = h.split('').map(x => x + x).join('');
    const n = parseInt(h, 16); return [n >> 16, (n >> 8) & 255, n & 255];
  }
  const m = c.match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2]] : [255, 255, 255];
}
const hex2 = v => ('0' + Math.round(Math.max(0, Math.min(255, v))).toString(16)).slice(-2);
function toHex(r, g, b) { return '#' + hex2(r) + hex2(g) + hex2(b); }
FX.mix = (a, b, t) => { const x = rgbOf(a), y = rgbOf(b); return toHex(lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)); };
FX.light = (c, t) => FX.mix(c, '#ffffff', t == null ? 0.5 : t);
FX.dark = (c, t) => FX.mix(c, '#000000', t == null ? 0.5 : t);
FX.rgba = (c, a) => { const x = rgbOf(c); return 'rgba(' + x[0] + ',' + x[1] + ',' + x[2] + ',' + a + ')'; };
FX.norm = c => { const x = rgbOf(c); return toHex(x[0], x[1], x[2]); };

// ---- textures: white shapes drawn once; colour comes from tint() -------------------------------------
function mk(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; paint(c.getContext('2d'), w, h || w); return c; }
FX.mk = mk;
const T = FX.tex = {};
function radial(g, s, stops, r0) {
  const r = g.createRadialGradient(s / 2, s / 2, r0 || 0, s / 2, s / 2, s / 2);
  for (const [o, a] of stops) r.addColorStop(o, 'rgba(255,255,255,' + a + ')');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
}
function noiseCanvas(n) {
  return mk(n, n, g => {
    const d = g.createImageData(n, n);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  });
}
function buildTextures() {
  T.glow = mk(128, 0, (g, s) => radial(g, s, [[0, 1], [0.16, 0.62], [0.42, 0.18], [0.7, 0.05], [1, 0]]));
  T.core = mk(64, 0, (g, s) => radial(g, s, [[0, 1], [0.32, 0.9], [0.6, 0.25], [1, 0]]));
  T.dot = mk(16, 0, (g, s) => radial(g, s, [[0, 1], [0.5, 0.8], [1, 0]]));
  T.spark = mk(64, 16, (g, w, h) => {
    const lg = g.createLinearGradient(0, 0, w, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.7, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = lg; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2, h * 0.3, 0, 0, TAU); g.fill();
  });
  T.ring = mk(256, 0, (g, s) => radial(g, s, [[0, 0], [0.6, 0.08], [0.8, 0.45], [0.88, 1], [1, 0]], s * 0.3));
  T.ringThin = mk(256, 0, (g, s) => radial(g, s, [[0, 0], [0.82, 0.05], [0.9, 1], [0.96, 0.3], [1, 0]], s * 0.3));
  T.flare = mk(128, 0, (g, s) => {
    radial(g, s, [[0, 1], [0.1, 0.5], [0.3, 0.06], [1, 0]]);
    g.translate(s / 2, s / 2);
    for (const a of [0, Math.PI / 2]) {
      g.save(); g.rotate(a);
      const lg = g.createLinearGradient(-s / 2, 0, s / 2, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg; g.beginPath(); g.moveTo(-s / 2, 0); g.lineTo(0, -s * 0.03); g.lineTo(s / 2, 0); g.lineTo(0, s * 0.03); g.fill();
      g.restore();
    }
  });
  T.puff = [0, 1, 2, 3].map(() => mk(128, 0, (g, s) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'lighter'; g.imageSmoothingEnabled = true;
    for (const [n, a] of [[4, 0.5], [8, 0.32], [16, 0.18], [32, 0.1]]) { g.globalAlpha = a; g.drawImage(noiseCanvas(n), 0, 0, s, s); }
    g.globalAlpha = 1;
    // brightness becomes alpha (white puff), edges fade out
    const d = g.getImageData(0, 0, s, s), D = d.data;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4, r = Math.hypot(x - s / 2, y - s / 2) / (s / 2);
      const fall = Math.max(0, 1 - r); const v = D[i] / 255;
      D[i] = D[i + 1] = D[i + 2] = 255; D[i + 3] = Math.round(255 * Math.min(1, Math.pow(fall, 1.2) * (0.35 + v * 1.1)));
    }
    g.putImageData(d, 0, 0);
  }));
  const arcFrames = thick => {
    const out = [];
    for (let f = 0; f < 8; f++) out.push(mk(256, 0, (g, s) => {
      const cx = s / 2, cy = s / 2, Rr = s * 0.42, span = 2.4;
      const head = -span / 2 + span * Math.min(1, (f + 1) / 5), tail = -span / 2 + span * Math.max(0, (f - 3) / 4);
      const N = 40;
      g.lineCap = 'round';
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1), a0 = tail + (head - tail) * u, a1 = a0 + (head - tail) / N * 1.5;
        g.beginPath(); g.arc(cx, cy, Rr, a0, a1);
        g.lineWidth = s * thick * Math.pow(Math.sin(Math.PI * u), 0.7) + 1;
        g.strokeStyle = 'rgba(255,255,255,' + (0.12 + 0.88 * u * u) + ')'; g.stroke();
      }
    }));
    return out;
  };
  T.arc = arcFrames(0.11); T.arcCore = arcFrames(0.03);
  T.chip = [0, 1, 2].map(k => mk(32, 0, (g, s) => {
    g.fillStyle = '#fff'; g.beginPath();
    const n = 5 + k;
    for (let i = 0; i < n; i++) { const a = i / n * TAU, r = s * (0.3 + Math.random() * 0.2); g.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); }
    g.closePath(); g.fill();
  }));
  T.shard = mk(64, 0, (g, s) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(s * 0.5, s * 0.04); g.lineTo(s * 0.7, s * 0.6); g.lineTo(s * 0.5, s * 0.96); g.lineTo(s * 0.32, s * 0.55); g.closePath(); g.fill(); });
  T.leaf = mk(64, 0, (g, s) => {
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(s * 0.08, s * 0.5);
    g.quadraticCurveTo(s * 0.5, s * 0.08, s * 0.94, s * 0.5); g.quadraticCurveTo(s * 0.5, s * 0.92, s * 0.08, s * 0.5); g.fill();
  });
  T.drop = mk(32, 0, (g, s) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(s / 2, s * 0.05); g.quadraticCurveTo(s * 0.86, s * 0.6, s / 2, s * 0.92); g.quadraticCurveTo(s * 0.14, s * 0.6, s / 2, s * 0.05); g.fill(); });
  T.flame = mk(64, 0, (g, s) => {
    const r = g.createRadialGradient(s / 2, s * 0.68, 0, s / 2, s * 0.6, s * 0.48);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.beginPath(); g.moveTo(s / 2, 0); g.quadraticCurveTo(s * 0.95, s * 0.7, s / 2, s * 0.98); g.quadraticCurveTo(s * 0.05, s * 0.7, s / 2, 0); g.fill();
  });
  T.focus = mk(512, 0, (g, s) => {           // speed lines that rush toward the middle
    g.translate(s / 2, s / 2);
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * TAU, w = 0.004 + Math.random() * 0.012, r0 = s * (0.2 + Math.random() * 0.18);
      const lg = g.createLinearGradient(Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5);
      lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(255,255,255,' + (0.4 + Math.random() * 0.6) + ')');
      g.fillStyle = lg; g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(Math.cos(a - w) * s * 0.72, Math.sin(a - w) * s * 0.72); g.lineTo(Math.cos(a + w) * s * 0.72, Math.sin(a + w) * s * 0.72); g.fill();
    }
  });
  T.vignette = mk(256, 0, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, s * 0.22, s / 2, s / 2, s * 0.72);
    r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.6, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
  T.halftone = mk(14, 0, (g, s) => { g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.22, 0, TAU); g.fill(); });
  // a scrap of paper with one torn edge (white: tint() colours it)
  T.scrap = mk(32, 24, (g, w, h) => {
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(2, 3); g.lineTo(w - 3, 1);
    for (let i = 0; i <= 5; i++) g.lineTo(w - 2 - (i % 2) * 3, 1 + (h - 3) * i / 5);
    g.lineTo(3, h - 2); g.lineTo(1, h * 0.5); g.closePath(); g.fill();
  });
  // a curl of receipt paper: cream, three printed lines, a torn end (drawn as it is, never tinted)
  T.receipt = mk(20, 64, (g, w, h) => {
    g.fillStyle = '#efe8d6'; g.beginPath(); g.moveTo(1, 0); g.lineTo(w - 1, 0);
    for (let i = 0; i <= 4; i++) g.lineTo(w - 1 - (i % 2) * 3, h * 0.88 + (i % 2) * 6);
    g.lineTo(1, h - 2); g.closePath(); g.fill();
    g.fillStyle = 'rgba(60,52,44,0.55)';
    for (const [y, l] of [[10, 0.7], [18, 0.5], [26, 0.8], [38, 0.4]]) g.fillRect(4, y, (w - 8) * l, 2);
  });
  T.grain = mk(96, 0, (g, s) => {
    const d = g.createImageData(s, s);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = Math.random() < 0.5 ? Math.random() * 40 : 0; }
    g.putImageData(d, 0, 0);
  });
}
let built = false;
function ensure() { if (!built) { built = true; buildTextures(); } }
FX.ensure = ensure;

const TC = new Map(); let tcCount = 0;
function tint(tex, color) {                          // each (texture, colour) is coloured once and kept
  if (!color) return tex;
  let m = TC.get(tex); if (!m) TC.set(tex, m = new Map());
  let c = m.get(color); if (c) return c;
  if (tcCount > 480) { TC.clear(); tcCount = 0; m = new Map(); TC.set(tex, m); }
  c = mk(tex.width, tex.height, g => { g.drawImage(tex, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, tex.width, tex.height); });
  m.set(color, c); tcCount++;
  return c;
}
FX.tint = tint;

// ---- particles: a fixed budget, additive light or normal smoke/debris ----------------------------------
const P = [], POOL = [];
const MAXP = 560;
let frameNo = 0;
function emit(o) {
  if (P.length >= MAXP * FX.q) return null;
  const p = POOL.pop() || {};
  p.x = o.x; p.y = o.y; p.vx = o.vx || 0; p.vy = o.vy || 0; p.grav = o.grav || 0; p.drag = o.drag || 0;
  p.life = o.life || 0.5; p.t = -(o.delay || 0); p.size = o.size || 8; p.size1 = o.size1 != null ? o.size1 : p.size;
  p.asp = o.asp || 1; p.a0 = o.a != null ? o.a : 1; p.img = o.img || T.glow; p.layer = o.layer || 'add';
  p.stretch = o.stretch || 0; p.rot = o.rot || 0; p.vr = o.vr || 0; p.fin = o.fin != null ? o.fin : 0.03; p.fp = o.fp || 1;
  p.orb = o.orb || null; p.leg = o.leg || 0; p.born = frameNo;
  P.push(p);
  return p;
}
FX.emit = emit;
function stepP(dt) {
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i];
    p.t += dt;
    if (p.t >= p.life) { P[i] = P[P.length - 1]; P.pop(); p.img = null; p.orb = null; POOL.push(p); continue; }
    if (p.t < 0) continue;
    if (p.orb) {
      const o = p.orb, d = Math.max(dt, 1e-4);
      o.a += o.w * dt; o.r = Math.max(0, o.r + (o.dr || 0) * dt); o.cy += (o.rise || 0) * dt;
      const nx = o.cx + Math.cos(o.a) * o.r, ny = o.cy + Math.sin(o.a) * o.r * (o.sq || 1);
      p.vx = (nx - p.x) / d; p.vy = (ny - p.y) / d; p.x = nx; p.y = ny;
    } else {
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    p.rot += p.vr * dt;
  }
}
function drawP(g, layer, boost) {
  const m = g.getTransform(), ma = m.a, mb = m.b, mc = m.c, md = m.d, me = m.e, mf = m.f;
  let n = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    if (p.layer !== layer || p.t < 0) continue;
    const u = p.t / p.life;
    let a = p.a0 * Math.pow(1 - u, p.fp);
    if (p.fin > 0 && p.t < p.fin) a *= p.t / p.fin;
    if (a <= 0.004) continue;
    let s = p.size + (p.size1 - p.size) * u;
    if (boost) s *= boost;
    let ang = p.rot, sx = s * p.asp, sy = s;
    if (p.stretch) { const v = Math.hypot(p.vx, p.vy); if (v > 1) { ang = Math.atan2(p.vy, p.vx); sx += v * p.stretch; } }
    const cs = Math.cos(ang), sn = Math.sin(ang);
    g.setTransform(ma * cs * sx + mc * sn * sx, mb * cs * sx + md * sn * sx, -ma * sn * sy + mc * cs * sy, -mb * sn * sy + md * cs * sy,
      ma * p.x + mc * p.y + me, mb * p.x + md * p.y + mf);
    g.globalAlpha = a > 1 ? 1 : a;
    g.drawImage(p.img, -0.5, -0.5, 1, 1);
    n++;
  }
  g.setTransform(m); g.globalAlpha = 1;
  return n;
}
FX.count = () => P.length;

// ---- shock rings, slash arcs, sprite-sheet plays, ground marks ----------------------------------------
const SW = [], AR = [], SH = [], DC = [], TR = [], TX = [], CU = [];
// a custom drawing for a while: FX.draw((g, u, t) => {...}, dur, { layer: 'add'|'normal'|'screen', delay })
FX.draw = function (fn, dur, o) { o = o || {}; if (CU.length > 40) CU.shift(); const d = { fn, dur: dur || 0.5, t: -(o.delay || 0), layer: o.layer || 'add' }; CU.push(d); return d; };
function drawCustom(g, layer) {
  let n = 0;
  for (const d of CU) {
    if (d.t < 0 || d.layer !== layer) continue;
    g.save(); if (layer === 'add') g.globalCompositeOperation = 'lighter';
    try { d.fn(g, cl01(d.t / d.dur), d.t); } catch (e) { d.t = d.dur + 1; console.error('[FX.draw]', e); }
    g.restore(); n++;
  }
  return n;
}
// levels an attack scene sets every frame (acts.js): they add to the timed ones
FX.level = { dim: 0, desat: 0, dimAll: 0, bars: 0, vig: 0 };
FX.ring = function (x, y, r0, r1, o) {             // a shock wave: bright rim, (optionally) a dark band inside it
  o = o || {};
  if (SW.length > 24) SW.shift();
  if (FX._hitCap > 0 && !o.free) { r1 = Math.min(r1, FX._hitCap * 2); r0 = Math.min(r0, r1 * 0.5); }   // a move's blow: rings stay near the target
  SW.push({ x, y, r0, r1, t: -(o.delay || 0), dur: o.dur || 0.35, col: o.color || '#ffffff', thin: !!o.thin, dark: o.dark !== false && !o.thin, a: o.a != null ? o.a : 1, sq: o.sq || 1, rot: o.rot || 0, layer: o.layer || 'add' });
};
FX.arc = function (x, y, o) {                       // a sweeping arc of light; o: { angle, r, color, dur, flip, w, delay, sheet }
  o = o || {};
  if (AR.length > 16) AR.shift();
  AR.push({ x, y, ang: o.angle || 0, r: o.r || 90, t: -(o.delay || 0), dur: o.dur || 0.22, col: o.color || '#ffffff', flip: !!o.flip, w: o.w || 1, a: o.a != null ? o.a : 1, sheet: o.sheet, sq: o.sq || 1 });
};
FX._sheetPush = function (s) { if (SH.length > 12) SH.shift(); SH.push(s); };
FX._SH = SH;
FX.decal = function (kind, x, y, o) {               // marks on the ground: 'crack' | 'scorch' | 'dial' | 'glow'
  o = o || {};
  if (DC.length > 14) DC.shift();
  const d = Object.assign({ kind, x, y, t: -(o.delay || 0), life: o.life || 1.2, col: o.color || '#ffb35c', r: o.r || 80 }, o);
  if (kind === 'crack' && !d.paths) d.paths = crackPaths(x, y, d.r, o.angle, o.n || 5);
  DC.push(d);
  return d;
};
function crackPaths(x, y, r, ang, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const base = ang != null ? ang + (i - (n - 1) / 2) * 0.55 : i / n * TAU + rand(-0.3, 0.3);
    const pts = [{ x, y }]; let a = base, px = x, py = y;
    const len = r * rand(0.6, 1.1), steps = 6;
    for (let k = 1; k <= steps; k++) { a += rand(-0.5, 0.5); px += Math.cos(a) * len / steps; py += Math.sin(a) * len / steps * 0.55; pts.push({ x: px, y: py }); }
    out.push(pts);
  }
  return out;
}
// a ribbon along a path (lines drawn by the finger, chains, gales): wide coloured glow + white core, grown to `share`
function ribbon(g, pts, share, w, col, a, core) {
  if (!pts || pts.length < 2 || share <= 0 || a <= 0) return;
  g.save();
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
  const path = () => {
    let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    let left = total * Math.min(1, share);
    g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length && left > 0; i++) {
      const p0 = pts[i - 1], p1 = pts[i], seg = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1, t = Math.min(1, left / seg);
      g.lineTo(p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t); left -= seg;
    }
  };
  path();
  g.globalAlpha = a * 0.22; g.lineWidth = w * 2.4; g.strokeStyle = col; g.stroke();
  g.globalAlpha = a * 0.55; g.lineWidth = w; g.stroke();
  if (core !== false) { g.globalAlpha = a * 0.95; g.lineWidth = Math.max(2, w * 0.28); g.strokeStyle = '#ffffff'; g.stroke(); }
  g.restore();
}
FX.ribbon = ribbon;

// trails: follow a moving point; FX.trail(getPos, o) → { stop() }
FX.trail = function (get, o) {
  o = o || {};
  const tr = { get, pts: [], w: o.width || 22, col: o.color || '#ffffff', life: o.life || 0.22, max: o.max || 22, on: true, a: o.a != null ? o.a : 1 };
  tr.stop = () => { tr.on = false; };
  if (TR.length > 12) TR.shift();
  TR.push(tr);
  return tr;
};
function stepTrails(dt) {
  for (let i = TR.length - 1; i >= 0; i--) {
    const tr = TR[i];
    for (const q of tr.pts) q.age += dt;
    if (tr.on) {
      let p = null;
      try { p = tr.get(); } catch (e) { p = null; }
      if (p) { const l = tr.pts[tr.pts.length - 1]; if (!l || Math.hypot(p.x - l.x, p.y - l.y) > 3) tr.pts.push({ x: p.x, y: p.y, age: 0 }); }
      else tr.on = false;
    }
    while (tr.pts.length && (tr.pts[0].age > tr.life || tr.pts.length > tr.max)) tr.pts.shift();
    if (!tr.on && !tr.pts.length) TR.splice(i, 1);
  }
}
function drawTrail(g, tr) {
  const p = tr.pts; if (p.length < 2) return;
  g.globalCompositeOperation = 'lighter';
  for (const [w, col, a] of [[tr.w, tr.col, 0.5], [tr.w * 0.32, '#ffffff', 0.85]]) {
    const L = [], Rr = [];
    for (let i = 0; i < p.length; i++) {
      const n = p[Math.min(i + 1, p.length - 1)], b = p[Math.max(i - 1, 0)];
      const dx = n.x - b.x, dy = n.y - b.y, d = Math.hypot(dx, dy) || 1;
      const k = (i / (p.length - 1)) * w / 2 * (1 - p[i].age / tr.life * 0.6);
      L.push(p[i].x - dy / d * k, p[i].y + dx / d * k); Rr.push(p[i].x + dy / d * k, p[i].y - dx / d * k);
    }
    g.beginPath(); g.moveTo(L[0], L[1]);
    for (let i = 2; i < L.length; i += 2) g.lineTo(L[i], L[i + 1]);
    for (let i = Rr.length - 2; i >= 0; i -= 2) g.lineTo(Rr[i], Rr[i + 1]);
    g.closePath(); g.globalAlpha = a * tr.a; g.fillStyle = col; g.fill();
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}

// ---- floating text: damage pops, callouts ------------------------------------------------------------
const NUMFONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei","Heiti TC",sans-serif';
FX.serif = '"Noto Serif TC","Noto Serif CJK TC","Source Han Serif TC","Songti TC","PMingLiU","MingLiU",serif';
FX.text = function (s, x, y, o) {
  o = o || {};
  const kind = o.kind || 'label', size = o.size || (kind === 'dmg' ? 40 : kind === 'crit' ? 58 : 34);
  // stack on top of a fresh one in the same place instead of covering it
  let dy = 0;
  for (const q of TX) if (q.t < 0.45 && Math.abs(q.x - x) < 70 && Math.abs(q.y0 + q.dy - y - dy) < size * 0.8) dy -= size * 0.85;
  if (TX.length > 28) TX.shift();
  TX.push({ s: String(s), x: x + (kind === 'dmg' || kind === 'crit' ? rand(-10, 10) : 0), y0: y, dy, t: -(o.delay || 0), life: o.life || (kind === 'label' ? 0.95 : 1.05),
    col: o.color || '#fff2d6', size, kind, rise: o.rise != null ? o.rise : kind === 'label' ? 62 : 40, edge: o.edge || 'rgba(10,12,14,0.9)' });
};
function drawTexts(g) {
  if (!TX.length) return;
  const font = typeof FONT !== 'undefined' ? FONT : NUMFONT;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const q of TX) {
    if (q.t < 0) continue;
    const u = q.t / q.life;
    const pop = q.kind === 'label' ? (q.t < 0.16 ? lerp(1.35, 1, eback(q.t / 0.16)) : 1)
      : q.t < 0.14 ? lerp(1.7, 1, eback(q.t / 0.14)) : 1;
    const a = Math.min(1, q.t / 0.04) * (u > 0.72 ? 1 - (u - 0.72) / 0.28 : 1);
    const y = q.y0 + q.dy - q.rise * q.t;
    g.save(); g.translate(q.x, y);
    if (q.kind === 'dmg' || q.kind === 'crit') g.transform(1, 0, -0.16, 1, 0, 0);     // a little lean: it hits, it isn't typed
    g.scale(pop, pop); g.globalAlpha = Math.max(0, a);
    g.font = '900 ' + q.size + 'px ' + (q.kind === 'label' ? font : NUMFONT);
    g.lineJoin = 'round';
    if (q.kind !== 'label') {                        // a soft dark patch behind the number: it reads over a bright hit
      const tw = g.measureText(q.s).width, bw = tw + q.size * 1.1, bh = q.size * 1.5;
      g.save(); g.globalAlpha = Math.max(0, a) * 0.62; g.drawImage(tint(T.glow, '#05070a'), -bw / 2, -bh / 2, bw, bh); g.restore();
    }
    g.lineWidth = Math.max(5, q.size / (q.kind === 'label' ? 5 : 3.6)); g.strokeStyle = q.edge; g.strokeText(q.s, 0, 0);
    if (q.kind === 'crit') { g.lineWidth = Math.max(2, q.size / 14); g.strokeStyle = FX.rgba(q.col, 0.9); g.strokeText(q.s, 0, 0); }
    g.fillStyle = q.col; g.fillText(q.s, 0, 0);
    if (q.kind !== 'label' && q.t < 0.1) { g.globalAlpha = (1 - q.t / 0.1) * 0.85; g.fillStyle = '#ffffff'; g.fillText(q.s, 0, 0); }
    g.restore();
  }
}

// ---- screen layers: dim, desaturate, letterbox, vignette, speed lines, flashes, impact frames ----------
const SCR = { dim: [], dimAll: [], desat: [], bars: [], vig: [], tint: [], speed: [], flash: [], impact: [] };
function env(e) {                                    // 0..1 with ease-in and ease-out
  if (e.t < 0) return 0;
  const fin = e.fin != null ? e.fin : 0.15, fout = e.fout != null ? e.fout : 0.3;
  const a = fin > 0 ? cl01(e.t / fin) : 1, b = fout > 0 ? cl01((e.dur - e.t) / fout) : (e.t < e.dur ? 1 : 0);
  return eio(Math.min(a, b));
}
function addEnv(list, a, dur, o) { o = o || {}; list.push(Object.assign({ a, dur, t: -(o.delay || 0) }, o)); if (list.length > 10) list.shift(); }
function envMax(list) { let v = 0, top = null; for (const e of list) { const k = env(e) * e.a; if (k > v) { v = k; top = e; } } return [v, top]; }
FX.dim = (a, dur, o) => addEnv(SCR.dim, a, dur, o);          // darkens the background under the fighters
FX.dimAll = (a, dur, o) => addEnv(SCR.dimAll, a, dur, o);    // darkens everything but the cut-in (HUD steps back)
FX.desat = (a, dur, o) => addEnv(SCR.desat, a, dur, o);      // background loses colour
FX.bars = (h, dur, o) => addEnv(SCR.bars, h, dur, Object.assign({ fin: 0.22, fout: 0.3 }, o));
FX.vignette = (a, dur, o) => addEnv(SCR.vig, a, dur, o);     // o.color for a coloured edge (danger)
FX.tintScreen = (color, a, dur, o) => addEnv(SCR.tint, a, dur, Object.assign({ color }, o));
FX.speedLines = o => { o = o || {}; addEnv(SCR.speed, o.a != null ? o.a : 0.55, o.dur || 0.4, Object.assign({ fin: 0.05, fout: 0.2, mode: 'radial' }, o)); };
FX.flash = o => {
  o = o || {};
  const last = SCR.flash[SCR.flash.length - 1], a = o.a != null ? o.a : 0.7;
  if (last && last.f === frameNo && last.mode === (o.mode || 'add') && !o.delay) { last.a = Math.max(last.a, a); return; }   // several hits at once: one flash
  SCR.flash.push({ f: frameNo, mode: o.mode || 'add', color: o.color || '#ffffff', a: o.a != null ? o.a : 0.7, dur: o.dur || 0.08, t: -(o.delay || 0) }); };
FX.impactFrame = (frames, o) => { o = o || {}; SCR.impact.push({ dur: (frames || 2) / 60, t: -(o.delay || 0), color: o.color || null }); };
function stepScreen(dt) {
  for (const k in SCR) {
    const L = SCR[k];
    for (let i = L.length - 1; i >= 0; i--) { L[i].t += dt; if (L[i].t > L[i].dur) L.splice(i, 1); }
  }
}

// ---- camera: trauma shake (smooth, squared), a kick along the hit, punch-in, zoom tweens ---------------
const CAM = { trauma: 0, t: 0, kx: 0, ky: 0, punch: 0, z: 1, zf: 1, zt: 1, zd: 0, zk: 1, rot: 0 };
FX.shake = function (amt, ang) {
  CAM.trauma = Math.min(1, CAM.trauma + amt);
  if (ang != null) { CAM.kx += Math.cos(ang) * amt * 34; CAM.ky += Math.sin(ang) * amt * 34; }
};
FX.punch = amt => { CAM.punch = Math.min(0.14, CAM.punch + amt); };
FX.zoom = function (o) {                               // extra zoom on top of the attack camera: { to, dur }
  o = o || {}; CAM.zf = CAM.z; CAM.zt = o.to != null ? o.to : 1; CAM.zd = o.dur || 0.3; CAM.zk = 0; CAM.zease = o.ease || 'inOut';
};
FX.cam = function () {
  const m = CAM.trauma * CAM.trauma, f = CAM.t * 34;
  const n = o => Math.sin(f + o) * 0.6 + Math.sin(f * 2.3 + o * 1.7) * 0.4;
  return { x: 24 * m * n(0) + CAM.kx, y: 24 * m * n(5.1) + CAM.ky, r: 0.02 * m * n(9.7), z: CAM.z * (1 + CAM.punch) };
};
function stepCam(dt) {
  CAM.t += dt; CAM.trauma = Math.max(0, CAM.trauma - dt * 1.9);
  const k = Math.exp(-dt * 20); CAM.kx *= k; CAM.ky *= k; CAM.punch *= Math.exp(-dt * 12);
  if (CAM.zk < 1) {
    CAM.zk = Math.min(1, CAM.zk + dt / Math.max(0.01, CAM.zd));
    const e = CAM.zease === 'out' ? eo(CAM.zk) : CAM.zease === 'in' ? ein(CAM.zk) : eio(CAM.zk);
    CAM.z = lerp(CAM.zf, CAM.zt, e);
  }
}
FX.camState = CAM;

// ---- time: hitstop (the world stops), slow motion (the world slows) -------------------------------------
const TM = { scale: 1, left: 0, dur: 0 };
FX.hitstop = sec => { if (typeof G !== 'undefined' && G) G.hitstop = Math.max(G.hitstop || 0, Math.min(0.2, sec)); };
FX.slowmo = (scale, dur) => { TM.scale = scale; TM.left = dur; TM.dur = dur; };
FX.actScale = 1;                                      // acts.js sets this every frame (an ultimate's cut-in plays slower)
FX.timeScale = () => {
  const a = FX.actScale > 0 && FX.actScale < 1 ? FX.actScale : 1;
  if (TM.left <= 0) return a;
  if (typeof G !== 'undefined' && G && G.def && G.def.phase === 'window') return 1;   // never while you defend
  const back = Math.min(1, TM.left / 0.12);                     // ease back to normal over the last 0.12 s
  return Math.min(a, lerp(1, TM.scale, back));
};

// ---- quality: watch the frame time; fewer particles and no bloom when the phone struggles ---------------
let ft = 16.7, lastNow = 0;
function measure() {
  const now = performance.now(), d = now - lastNow; lastNow = now;
  if (d <= 0 || d > 100) return;
  ft += (d - ft) * 0.05;
  if (ft > 24 && FX.q > 0.5) FX.q = Math.max(0.5, FX.q - 0.004);
  else if (ft < 18.5 && FX.q < 1) FX.q = Math.min(1, FX.q + 0.0015);
}
FX.frameTime = () => ft;
FX.n = n => Math.max(1, Math.round(n * FX.q));     // a particle count, scaled by quality

// ---- timelines: FX.seq([[t, name, params], ...], { clock }) ---------------------------------------------
const SEQS = [];
FX.seq = function (cues, o) {
  o = o || {};
  const S = Object.assign({ cues: cues.slice().sort((a, b) => a[0] - b[0]), i: 0, t: 0, done: false }, o);
  SEQS.push(S);
  stepSeq(S, 0);
  return S;
};
function stepSeq(S, dt) {
  if (S.done) return;
  let t;
  if (S.clock) { t = S.clock(); if (t == null) { S.done = true; return; } }
  else { S.t += dt; t = S.t; }
  while (S.i < S.cues.length && S.cues[S.i][0] <= t) {
    const c = S.cues[S.i++];
    try {
      if (typeof c[1] === 'function') c[1](S, c[2]);
      else if (FX.cue[c[1]]) FX.cue[c[1]](c[2] || {}, S);
      else if (FX.presets[c[1]]) { const p = c[2] || {}, at = S.at ? S.at(p.at || 'target') : { x: p.x, y: p.y }; if (at) FX.preset(c[1], at.x, at.y, p); }
    } catch (e) { console.error('[FX.seq ' + c[1] + ']', e); }
  }
  if (S.i >= S.cues.length) S.done = true;
}
FX.stepSeqs = () => { for (const S of SEQS) stepSeq(S, 0); };
const at = (p, S) => (S && S.at ? S.at(p.at || 'target') : null) || { x: p.x || 0, y: p.y || 0 };
Object.assign(FX.cue, {
  slowmo: p => FX.slowmo(p.scale != null ? p.scale : 0.3, p.dur || 0.3),
  hitstop: p => FX.hitstop(p.sec || 0.08),
  dim: p => FX.dim(p.a != null ? p.a : 0.55, p.dur || 1, p),
  dimAll: p => FX.dimAll(p.a != null ? p.a : 0.4, p.dur || 1, p),
  desat: p => FX.desat(p.a != null ? p.a : 0.6, p.dur || 1, p),
  bars: p => FX.bars(p.h != null ? p.h : 0.08, p.dur || 1, p),
  vignette: p => FX.vignette(p.a != null ? p.a : 0.6, p.dur || 1, p),
  zoom: p => FX.zoom(p),
  punch: p => FX.punch(p.amt || 0.05),
  shake: p => FX.shake(p.amt || 0.4, p.angle),
  flash: p => FX.flash(p),
  impactFrame: p => FX.impactFrame(p.frames || 2, p),
  speed: (p, S) => { const q = at(p, S); FX.speedLines(Object.assign({ x: q.x, y: q.y }, p)); },
  sfx: p => DD.sfx(p.name, p),
  preset: (p, S) => { const q = at(p, S); FX.preset(p.name, q.x, q.y, p); },
  impact: (p, S) => { const q = at(p, S); FX.impact(q.x, q.y, p); },
  ring: (p, S) => { const q = at(p, S); FX.ring(q.x, q.y, p.r0 || 20, p.r1 || 160, p); },
  sheet: (p, S) => { const q = at(p, S); if (FX.sheet) FX.sheet(p.name, q.x, q.y, p); },
});

// ---- the hit package: everything a landed blow needs, scaled by one number -----------------------------
// While an attack scene lands a blow (acts.js fireHits) two things ride along with every FX.impact in it:
//   FX._hitCap: a move (not an ultimate) keeps its light within its target (radius e.r×1.2), the brightest part ≤ 0.1 s,
//               so the neighbours' names, bars and the damage number stay readable;
//   FX._hitSig: whose blow it is (member id). FX.sig[id](x, y, p, ang, col, o) draws that member's own mark of the hit and
//               replaces the shared white star, white core and outer ring (all four used to look the same).
// o.cap / o.sig override both (o.sig: false = the plain package).
const recent = [];                                  // impacts this frame and the last: the old burst() calls nearby stay quiet
FX.sig = FX.sig || {};
FX._hitCap = 0; FX._hitSig = null; FX._sigDone = false;
FX.impact = function (x, y, o) {
  o = o || {};
  ensure();
  const p = cl01(o.power != null ? o.power : 0.5), col = o.color || '#ffd98a';
  const ang = o.angle != null ? o.angle : -Math.PI / 4;
  const cap = o.cap != null ? o.cap : FX._hitCap || 0;              // 0 = no limit
  const sid = o.sig === false ? null : o.sig || FX._hitSig, sig = sid && FX.sig[sid];
  const lim = (v, k) => (cap > 0 ? Math.min(v, cap * k) : v);
  recent.push({ x, y, f: frameNo });
  for (const q of P) if (q.leg && q.born >= frameNo - 1 && Math.abs(q.x - x) < 110 && Math.abs(q.y - y) < 110) q.t = q.life; // the legacy burst is replaced by this
  if (o.stop !== false) FX.hitstop(0.035 + 0.09 * p);
  FX.shake(0.16 + 0.5 * p, ang);
  FX.punch(0.012 + 0.045 * p);
  const n = FX.n((sig ? 4 : 6) + (sig ? 12 : 20) * p), white = '#ffffff', hot = FX.light(col, 0.55);
  const sv = cap > 0 ? 0.55 : 1;                    // kept in: the sparks fly shorter
  for (let i = 0; i < n; i++) {                     // sparks mostly along the blow
    const a = ang + (Math.random() - 0.5) * (o.spread || 1.5), v = (420 + Math.random() * (700 + 600 * p)) * sv;
    emit({ img: tint(T.spark, i % 3 || sig ? col : white), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.16 + Math.random() * 0.22,
      size: 5 + Math.random() * 4 + 3 * p, size1: 1, stretch: 0.05, drag: 7, grav: 500, asp: 1.5 });
  }
  for (let i = 0; i < FX.n(3 + 5 * p); i++) {      // a few slow embers hanging after
    const a = Math.random() * TAU, v = (60 + Math.random() * 160) * sv;
    emit({ img: tint(T.dot, hot), x: x + rand(-14, 14), y: y + rand(-14, 14), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.4 + Math.random() * 0.4,
      size: 5 + 4 * Math.random(), size1: 1, drag: 3, grav: -60 });
  }
  if (cap > 0) {                                    // a move: the light stays on the target and is gone fast
    emit({ img: tint(T.glow, col), x, y, life: 0.1 + 0.05 * p, size: lim(90 + 130 * p, 2), size1: lim(50, 1.4), fp: 2.2, fin: 0, a: 0.7 });
    if (!sig) {
      emit({ img: T.core, x, y, life: 0.06 + 0.03 * p, size: lim(36 + 44 * p, 0.8), size1: 14, fp: 1.8, fin: 0, a: 0.85 });
      emit({ img: tint(T.flare, hot), x, y, life: 0.1 + 0.04 * p, size: lim(130 + 150 * p, 2), size1: 40, fin: 0, rot: ang + Math.PI / 4, fp: 1.8, a: 0.8 });
    }
  } else {
    emit({ img: tint(T.glow, col), x, y, life: 0.22 + 0.1 * p, size: 90 + 130 * p, size1: 50, fp: 1.6, fin: 0, a: 0.85 });   // the flash of light
    if (!sig) {
      emit({ img: T.core, x, y, life: 0.08 + 0.05 * p, size: 36 + 44 * p, size1: 20, fp: 1.4, fin: 0 });                       // white core
      emit({ img: tint(T.flare, hot), x, y, life: 0.16 + 0.08 * p, size: 130 + 150 * p, size1: 60, fin: 0, rot: ang + Math.PI / 4, fp: 1.4 });
    }
  }
  if (p > 0.35 && !sig) FX.ring(x, y, 16, lim(60 + 150 * p, 1.6), { color: col, dur: (0.26 + 0.14 * p) * (cap > 0 ? 0.7 : 1), thin: p < 0.6 || cap > 0 });
  if (p >= 0.75 && FX.sheet) FX.sheet('impact', x, y, cap > 0
    ? { color: col, size: lim(200 + 180 * p, 2.3), dur: 0.26, u0: 0.3, a: 0.6 }
    : { color: col, size: 200 + 180 * p, dur: 0.4, u0: 0.2, a: 0.85 });
  if (o.target) o.target.flash = Math.max(o.target.flash || 0, 0.07 + 0.07 * p);
  if (p > 0.8) FX.flash({ mode: 'add', color: FX.light(col, 0.6), a: (0.1 + 0.4 * (p - 0.8)) * (cap > 0 ? 0.5 : 1), dur: 0.1 });
  if (o.frame || p >= 0.97) FX.impactFrame(2);
  if (o.debris) FX.presets.debris && FX.presets.debris(x, y, { color: o.debris === true ? '#b9a58a' : o.debris, angle: ang, n: 6 + 8 * p });
  if (sig && (o.sig || !FX._sigDone)) {             // one mark per blow, however many impacts the move stacks on it
    FX._sigDone = true;
    try { sig(x, y, p, ang, col, o, cap); } catch (e) { console.error('[FX.sig ' + sid + ']', e); }
  }
  if (o.text) FX.text(o.text, x, y - 40, { kind: 'dmg', color: o.textColor });
};
FX.recentImpact = (x, y, r) => { for (const q of recent) if (q.f >= frameNo - 1 && Math.abs(q.x - x) < r && Math.abs(q.y - y) < r) return true; return false; };

// ---- presets: FX.preset(name, x, y, opts); the recipes live in fx.js -----------------------------------
FX.preset = function (name, x, y, o) {
  ensure();
  const f = FX.presets[name];
  if (!f) { console.warn('[FX] no preset', name); return null; }
  try { return f(x, y, o || {}); } catch (e) { console.error('[FX.preset ' + name + ']', e); return null; }
};
FX.def = (name, fn) => { FX.presets[name] = fn; };   // vfx_research 的 FX.def／FX.spawn 寫法也能用
FX.spawn = (name, o) => FX.preset(name, o && o.x, o && o.y, o);

// ---- update: called once per frame with real seconds ---------------------------------------------------
let lastLayout = null;
FX.update = function (rdt) {
  ensure();
  frameNo++;
  measure();
  while (recent.length && recent[0].f < frameNo - 2) recent.shift();
  const lay = (typeof LAND !== 'undefined' ? LAND : '') + ':' + (typeof W !== 'undefined' ? W : '');
  if (lastLayout && lay !== lastLayout) FX.clear();   // the phone turned: positions no longer mean anything
  lastLayout = lay;
  const stop = typeof G !== 'undefined' && G && G.hitstop > 0;
  const ts = FX.timeScale();
  const fdt = stop ? rdt * 0.22 : rdt * ts;
  stepP(fdt);
  for (let i = SW.length - 1; i >= 0; i--) { SW[i].t += fdt; if (SW[i].t > SW[i].dur) SW.splice(i, 1); }
  for (let i = AR.length - 1; i >= 0; i--) { AR[i].t += fdt; if (AR[i].t > AR[i].dur) AR.splice(i, 1); }
  for (let i = SH.length - 1; i >= 0; i--) { SH[i].t += fdt; if (SH[i].t > SH[i].dur) SH.splice(i, 1); }
  for (let i = DC.length - 1; i >= 0; i--) { DC[i].t += rdt * ts; if (DC[i].t > DC[i].life) DC.splice(i, 1); }
  for (let i = TX.length - 1; i >= 0; i--) { TX[i].t += rdt; if (TX[i].t > TX[i].life) TX.splice(i, 1); }
  for (let i = CU.length - 1; i >= 0; i--) { CU[i].t += CU[i].layer === 'screen' ? rdt : fdt; if (CU[i].t > CU[i].dur) CU.splice(i, 1); }
  stepTrails(fdt);
  stepCam(rdt);
  stepScreen(rdt);
  if (TM.left > 0) { TM.left -= rdt; if (TM.left <= 0) TM.scale = 1; }
  for (let i = SEQS.length - 1; i >= 0; i--) { stepSeq(SEQS[i], stop ? 0 : rdt * ts); if (SEQS[i].done) SEQS.splice(i, 1); }
  if (FX.onUpdate) for (const f of FX.onUpdate) { try { f(rdt, fdt); } catch (e) { console.error('[FX.onUpdate]', e); } }
};
FX.onUpdate = [];
FX.clear = function () {
  for (const p of P) { p.img = null; p.orb = null; POOL.push(p); }
  P.length = 0; SW.length = 0; AR.length = 0; SH.length = 0; DC.length = 0; TR.length = 0; TX.length = 0; SEQS.length = 0; CU.length = 0;
  for (const k in SCR) SCR[k].length = 0;
  CAM.trauma = 0; CAM.kx = CAM.ky = 0; CAM.punch = 0; CAM.z = 1; CAM.zk = 1; TM.left = 0; TM.scale = 1;
};
FX.calm = function () {                              // leaving a fight: let the screen go back to normal
  for (const k in SCR) SCR[k].length = 0;
  TM.left = 0; TM.scale = 1; CAM.z = 1; CAM.zk = 1;
};

// ---- drawing ---------------------------------------------------------------------------------------------
// The whole window in logical units (main.js btView): a tall phone shows more than the 720×1280 frame, so anything that
// should cover the screen starts at the real top and bottom, not at the frame's edge.
function viewRect(pad) {
  pad = pad || 0;
  try {
    if (typeof btView === 'function') { const v = btView(); if (v && v.w > 0 && v.h > 0) return { x: v.x - pad, y: v.y - pad, w: v.w + pad * 2, h: v.h + pad * 2 }; }
  } catch (e) { /* the frame then */ }
  const Wl = typeof W !== 'undefined' ? W : 720, Hl = typeof H !== 'undefined' ? H : 1280;
  return { x: -60 - pad, y: -60 - pad, w: Wl + 120 + pad * 2, h: Hl + 120 + pad * 2 };
}
FX.view = viewRect;
// a full-screen wash at the current alpha: filled in device pixels, so it covers the whole window whatever the
// transform (camera lean, zoom) — only a clip the caller set can limit it
function logicalRect(g, fill) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = fill; g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.restore();
}
FX.fillScreen = logicalRect;
FX.drawGround = function (g) {
  g = g || ctx;
  ensure();
  const ds = Math.max(envMax(SCR.desat)[0], FX.level.desat);   // a grey wash (blend modes like 'saturation' are slow on phones)
  if (ds > 0.01) { g.save(); g.globalAlpha = ds * 0.3; logicalRect(g, '#6e6a64'); g.restore(); }
  const dm = Math.max(envMax(SCR.dim)[0], FX.level.dim);
  if (dm > 0.01) { g.save(); g.globalAlpha = dm; logicalRect(g, '#06080b'); g.restore(); }
  for (const d of DC) {
    if (d.t < 0) continue;
    const u = d.t / d.life, a = (d.a != null ? d.a : 1) * Math.min(1, d.t / 0.05) * (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1);
    if (a <= 0) continue;
    g.save();
    if (d.kind === 'crack') {
      const grow = eo(d.t / 0.14);
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const pts of d.paths) {
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = a * 0.85; g.strokeStyle = '#120c08'; g.lineWidth = (d.w || 9);
        strokePart(g, pts, grow);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * (0.4 + 0.6 * (1 - u)); g.strokeStyle = d.col; g.lineWidth = (d.w || 9) * 0.35;
        strokePart(g, pts, grow);
      }
    } else if (d.kind === 'scorch') {
      g.globalAlpha = a * 0.55; g.translate(d.x, d.y); g.scale(1, 0.4);
      g.drawImage(tint(T.glow, '#000000'), -d.r, -d.r, d.r * 2, d.r * 2);
    } else if (d.kind === 'glow') {
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * 0.6; g.translate(d.x, d.y); g.scale(1, 0.38);
      g.drawImage(tint(T.glow, d.col), -d.r, -d.r, d.r * 2, d.r * 2);
    } else if (d.kind === 'dial') {                // a clock face opens on the ground (the bureau keeps time)
      const sp = eo(d.t / 0.3), rot = d.t * (d.spin || 0.8);
      g.translate(d.x, d.y); g.scale(1, 0.42); g.globalCompositeOperation = 'lighter';
      g.globalAlpha = a * 0.5; g.drawImage(tint(T.glow, d.col), -d.r * 1.2, -d.r * 1.2, d.r * 2.4, d.r * 2.4);
      g.globalAlpha = a; g.strokeStyle = d.col; g.lineWidth = 4;
      g.beginPath(); g.arc(0, 0, d.r * sp, 0, TAU); g.stroke();
      g.lineWidth = 2; g.beginPath(); g.arc(0, 0, d.r * 0.82 * sp, rot, rot + TAU * 0.86); g.stroke();
      for (let i = 0; i < 12; i++) {
        const an = rot * 0.5 + i / 12 * TAU, r0 = d.r * (i % 3 ? 0.88 : 0.8) * sp;
        g.lineWidth = i % 3 ? 2 : 4; g.beginPath(); g.moveTo(Math.cos(an) * r0, Math.sin(an) * r0); g.lineTo(Math.cos(an) * d.r * 0.97 * sp, Math.sin(an) * d.r * 0.97 * sp); g.stroke();
      }
      g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(-rot * 2) * d.r * 0.6 * sp, Math.sin(-rot * 2) * d.r * 0.6 * sp); g.stroke();
      g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(rot * 0.3 - 1) * d.r * 0.4 * sp, Math.sin(rot * 0.3 - 1) * d.r * 0.4 * sp); g.stroke();
    }
    g.restore();
  }
  if (P.length) { g.save(); g.globalCompositeOperation = 'source-over'; drawP(g, 'ground'); g.restore(); }
  FX._groundFrame = frameNo;
};
function strokePart(g, pts, share) {
  let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let left = total * share;
  g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length && left > 0; i++) {
    const a = pts[i - 1], b = pts[i], seg = Math.hypot(b.x - a.x, b.y - a.y) || 1, t = Math.min(1, left / seg);
    g.lineTo(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); left -= seg;
  }
  g.stroke();
}
FX.strokePart = strokePart;

// bloom: the light layer again, drawn small and stretched back (bilinear stretch = blur); no ctx.filter (iPhone)
let BL = null, bg = null;
function bloomCanvas(c) {
  const w = Math.max(8, Math.ceil(c.width / 4)), h = Math.max(8, Math.ceil(c.height / 4));
  if (!BL) { BL = document.createElement('canvas'); bg = BL.getContext('2d'); }
  if (BL.width !== w || BL.height !== h) { BL.width = w; BL.height = h; }
  return bg;
}
function drawAddLayer(g, boost) {
  let n = drawP(g, 'add', boost);
  g.globalCompositeOperation = 'lighter';
  for (const s of SW) {
    if (s.t < 0 || s.layer !== 'add') continue;
    const u = s.t / s.dur, r = lerp(s.r0, s.r1, eo(u)), Rr = r / (s.thin ? 0.97 : 0.94) * (boost ? 1.08 : 1);
    g.globalAlpha = s.a * Math.pow(1 - u, 1.3);
    g.save(); g.translate(s.x, s.y); if (s.rot) g.rotate(s.rot); g.scale(1, s.sq);
    g.drawImage(tint(s.thin ? T.ringThin : T.ring, s.col), -Rr, -Rr, Rr * 2, Rr * 2);
    g.restore(); n++;
  }
  for (const a of AR) {
    if (a.t < 0) continue;
    const u = a.t / a.dur;
    g.save(); g.translate(a.x, a.y); g.rotate(a.ang); g.globalAlpha = a.a * (u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1);
    const cell = a.sheet !== false && FX.sheetCell && FX.sheetCell('slash', u, a.col), core = cell && FX.sheetCell('slash', u, null);
    if (cell) {                                       // the Blender-rendered sweep, its curve centre put on (x, y)
      const k = a.r / 90.8 * (boost ? 1.05 : 1);
      g.rotate(Math.PI / 2); g.scale(k * (a.flip ? -1 : 1), k * a.w * a.sq);
      g.drawImage(cell, -128, -179, 256, 256);
      if (core) { g.globalAlpha *= 0.6; g.drawImage(core, -128, -179, 256, 256); }
    } else {
      const f = Math.min(7, Math.floor(u * 8)), k = a.r / 107.5 * (boost ? 1.05 : 1);
      g.scale(k, (a.flip ? -1 : 1) * k * a.w * a.sq);
      g.drawImage(tint(T.arc[f], a.col), -128, -128);
      g.drawImage(T.arcCore[f], -128, -128);
    }
    g.restore(); n++;
  }
  if (FX.drawSheets) n += FX.drawSheets(g, 'add', boost);
  if (!boost) n += drawCustom(g, 'add');
  g.globalAlpha = 1;
  return n;
}
FX.drawWorld = function (g) {
  g = g || ctx;
  ensure();
  if (FX._groundFrame !== frameNo && FX._groundAuto) FX.drawGround(g);
  g.save();
  g.globalCompositeOperation = 'source-over';
  for (const s of SW) {                               // the dark band inside a shock wave: fake refraction
    if (s.t < 0 || !s.dark) continue;
    const u = s.t / s.dur, r = lerp(s.r0, s.r1, eo(u)) * 0.9;
    g.globalAlpha = 0.28 * s.a * (1 - u); g.save(); g.translate(s.x, s.y); if (s.rot) g.rotate(s.rot); g.scale(1, s.sq);
    g.drawImage(tint(T.ring, '#000000'), -r / 0.94, -r / 0.94, r / 0.94 * 2, r / 0.94 * 2); g.restore();
  }
  drawP(g, 'normal');
  if (FX.drawSheets) FX.drawSheets(g, 'normal');
  drawCustom(g, 'normal');
  for (const tr of TR) drawTrail(g, tr);
  const n = drawAddLayer(g);
  g.restore();
  if (n > 0 && FX.q >= 0.72) {                          // cheap bloom
    const c = g.canvas, m = g.getTransform(), b = bloomCanvas(c);
    b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, BL.width, BL.height);
    b.setTransform(m.a / 4, m.b / 4, m.c / 4, m.d / 4, m.e / 4, m.f / 4);
    b.globalCompositeOperation = 'lighter';
    drawAddLayer(b, 1.5);
    b.setTransform(1, 0, 0, 1, 0, 0);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55; g.imageSmoothingEnabled = true;
    g.drawImage(BL, 0, 0, c.width, c.height);
    g.restore();
  }
  drawPopBacks(g);
  drawTexts(g);
};
// The engine's numbers over an enemy (btPop at:'foe', drawn by btDrawPops('world') right after this) get a soft dark
// patch under them here, on top of the light: a "-15" inside a bright hit still reads.
function drawPopBacks(g) {
  if (typeof G === 'undefined' || !G || !G.pops || !G.pops.length) return;
  let img = null;
  for (const p of G.pops) {
    if ((p.layer || 'world') !== 'world' || p.at !== 'foe' || p.delay > 0 || !(p.life > 0) || !p.text) continue;
    const a = Math.max(0, Math.min(1, p.life * 2.5)) * 0.55; if (a <= 0.02) continue;
    const size = p.size || 34, w = String(p.text).length * size * 0.66 + size * 1.2, h = size * 1.7;
    const x = p.x, y = p.y + (p.oy || 0);
    if (!img) img = tint(T.glow, '#05070a');
    g.globalAlpha = a; g.drawImage(img, x - w / 2, y - h / 2, w, h);
  }
  g.globalAlpha = 1;
}
// Letterbox bars (big moves, ultimates). Measured from the real top and bottom of the window (FX.view), and drawn
// under the panel: in a fight FX.install has drawParty() put them down first, so the status bars, the stage title and
// the move's description stay on top; drawScreenUnder only draws them when that did not happen this frame.
FX.drawBars = function (g) {
  g = g || ctx;
  const bh = Math.max(envMax(SCR.bars)[0], FX.level.bars);
  if (bh <= 0.001) return false;
  const V = viewRect(), pad = 40, h = V.h * bh;
  g.save();
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#030405';
  g.fillRect(V.x - pad, V.y - pad, V.w + pad * 2, h + pad); g.fillRect(V.x - pad, V.y + V.h - h, V.w + pad * 2, h + pad);
  g.fillStyle = 'rgba(242,180,90,0.35)'; g.fillRect(V.x - pad, V.y + h - 2, V.w + pad * 2, 2); g.fillRect(V.x - pad, V.y + V.h - h, V.w + pad * 2, 2);
  g.restore();
  return true;
};
FX._barsDrawn = false;
// screen space (logical coords, no camera): under the cut-in
FX.drawScreenUnder = function (g) {
  g = g || ctx;
  ensure();
  const Wl = typeof W !== 'undefined' ? W : 720, Hl = typeof H !== 'undefined' ? H : 1280;
  const barsDone = FX._barsDrawn; FX._barsDrawn = false;
  g.save();
  const da = Math.max(envMax(SCR.dimAll)[0], FX.level.dimAll);
  if (da > 0.01) { g.globalAlpha = da; logicalRect(g, '#05070a'); }
  for (const e of SCR.tint) { const k = env(e) * e.a; if (k > 0.01) { g.globalAlpha = k; logicalRect(g, e.color); } }
  let [va, vt] = envMax(SCR.vig); if (FX.level.vig > va) { va = FX.level.vig; vt = null; }
  if (va > 0.01) { const V = viewRect(40); g.globalAlpha = va; g.drawImage(tint(T.vignette, (vt && vt.color) || '#000000'), V.x, V.y, V.w, V.h); }
  for (const e of SCR.speed) {
    const k = env(e) * e.a; if (k <= 0.01) continue;
    g.globalCompositeOperation = e.add === false ? 'source-over' : 'lighter'; g.globalAlpha = k;
    const img = tint(T.focus, e.color || '#ffffff');
    if (e.mode === 'linear') {                       // parallel streaks along an angle
      g.save(); g.translate(e.x != null ? e.x : Wl / 2, e.y != null ? e.y : Hl / 2); g.rotate(e.angle || 0);
      g.strokeStyle = e.color || '#ffffff'; g.lineCap = 'round';
      const VV = viewRect(), L2 = Math.hypot(VV.w, VV.h), span = Math.max(Hl, VV.h);   // the whole window, tall phones too
      for (let i = 0; i < 18; i++) {
        const sd = ((i * 97 + Math.floor(e.t * 40) * 31) % 200) / 200 - 0.5, off = ((i * 53 + e.t * 2600) % (L2 * 1.4)) - L2 * 0.7;
        g.lineWidth = 2 + (i % 3) * 2; g.globalAlpha = k * (0.35 + (i % 4) * 0.15);
        g.beginPath(); g.moveTo(off - 160, sd * span * 0.9); g.lineTo(off + 160, sd * span * 0.9); g.stroke();
      }
      g.restore();
    } else {
      const VV = viewRect(), s = Math.hypot(Math.max(Wl, VV.w), Math.max(Hl, VV.h)) * (e.size || 1.5);
      g.save(); g.translate(e.x != null ? e.x : Wl / 2, e.y != null ? e.y : Hl / 2); g.rotate(Math.floor(e.t * 30) * 2.39996);
      g.drawImage(img, -s / 2, -s / 2, s, s); g.restore();
    }
    g.globalCompositeOperation = 'source-over';
  }
  drawCustom(g, 'screen');
  g.restore();
  if (!barsDone) FX.drawBars(g);
};
// over everything (device pixels): flashes and impact frames
FX.drawScreenOver = function (g) {
  g = g || ctx;
  if (!SCR.flash.length && !SCR.impact.length) return;
  const c = g.canvas;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  for (const f of SCR.impact) {
    if (f.t < 0) continue;
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'difference'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
    if (f.color) { g.globalCompositeOperation = 'multiply'; g.fillStyle = f.color; g.fillRect(0, 0, c.width, c.height); }
  }
  for (const f of SCR.flash) {
    if (f.t < 0) continue;
    const u = f.t / f.dur; if (u >= 1) continue;
    g.globalAlpha = f.a * (1 - u) * (1 - u);
    g.globalCompositeOperation = f.mode === 'invert' ? 'difference' : f.mode === 'add' ? 'lighter' : 'source-over';
    g.fillStyle = f.mode === 'invert' ? '#ffffff' : f.color;
    g.fillRect(0, 0, c.width, c.height);
  }
  g.restore();
};

// ---- the shake outside attack scenes moves the whole canvas (smooth, cheap, the HUD shakes as before) ---
let cssOn = false;
FX.applyScreenShake = function (useCss) {
  const c = document.getElementById('c'); if (!c) return;
  const o = FX.cam(), live = useCss && !(typeof paused !== 'undefined' && paused) && (Math.abs(o.x) + Math.abs(o.y) > 0.3 || Math.abs(o.r) > 0.0005);
  if (live) {
    const k = typeof scale !== 'undefined' ? scale : 1;
    c.style.transform = 'translate(' + (o.x * k).toFixed(2) + 'px,' + (o.y * k).toFixed(2) + 'px) rotate(' + o.r.toFixed(4) + 'rad)';
    cssOn = true;
  } else if (cssOn) { c.style.transform = ''; cssOn = false; }
};

// ---- wiring into the existing loop without touching main.js ---------------------------------------------
// update(dt) gets the slow-motion scale (the world slows); drawEnemies() gets the ground layer underneath it.
FX.install = function () {
  if (FX._installed) return;
  FX._installed = true;
  if (typeof window.update === 'function' && !window.update._fx) {
    const orig = window.update;
    const wrapped = function (dt) { FX._rdt = dt; const s = FX.timeScale(); return orig.call(this, s < 1 ? dt * s : dt); };
    wrapped._fx = true; window.update = wrapped;
  }
  if (typeof window.drawEnemies === 'function' && !window.drawEnemies._fx) {
    const orig = window.drawEnemies;
    const wrapped = function () { try { FX.drawGround(ctx); } catch (e) { console.error('[FX.drawGround]', e); } return orig.apply(this, arguments); };
    wrapped._fx = true; window.drawEnemies = wrapped;
  } else FX._groundAuto = true;
  // the letterbox goes under the panel: in an attack scene main.js draws the status bars (drawParty) right after the
  // camera comes off, then the HUD — the bars are put down just before, in plain screen space
  if (typeof window.drawParty === 'function' && !window.drawParty._fx) {
    const orig = window.drawParty;
    const wrapped = function () {
      if (typeof G !== 'undefined' && G && G.act) { try { FX._barsDrawn = FX.drawBars(ctx); } catch (e) { console.error('[FX.drawBars]', e); } }
      return orig.apply(this, arguments);
    };
    wrapped._fx = true; window.drawParty = wrapped;
  }
};
if (document.readyState === 'complete') setTimeout(FX.install, 0);
else document.addEventListener('DOMContentLoaded', FX.install);

// the old `G.shake = Math.max(G.shake, n)` calls feed the new shake; `G.shake` itself always reads 0
let hookedG = null;
FX.hookG = function () {
  if (typeof G === 'undefined' || !G || hookedG === G) return;
  hookedG = G;
  try {
    Object.defineProperty(G, 'shake', {
      configurable: true, enumerable: true,
      get() { return 0; },
      set(n) {
        if (!(n > 0.5)) return;
        if (FX.recentImpact && recent.length && recent[recent.length - 1].f >= frameNo - 1) return;   // an impact already shook it
        CAM.trauma = Math.max(CAM.trauma, Math.min(0.75, n / 22));
      },
    });
  } catch (e) { /* a frozen G: leave it */ }
};
FX.frame = () => frameNo;
})();
