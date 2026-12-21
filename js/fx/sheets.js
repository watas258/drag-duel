'use strict';
// ---- F：序列圖特效（Blender 算好的連續畫面）------------------------------------------------------------
// FX.sheet(name, x, y, { color, size, dur, rot, a, vx, vy, delay })：在 (x, y) 播一次。
// 圖在 assets/fx/fx_<name>.png，由 tools/fx/render_fx.py（Blender）＋ build_sheets.py 產生。
// 加亮的圖（impact、slash）存成「白色＋透明度」，顏色在這裡上；煙（smoke）保留自己的明暗，再淡淡染色。
// 圖還沒載好或載不到：自動換成程式畫的版本，不會出錯也不會空白。
// 注意：用 file:// 直接開的時候，畫過這些圖的主畫布不能再 getImageData／toDataURL（瀏覽器的安全規定）。
(function () {
const META = {
  impact: { src: 'assets/fx/fx_impact.png', cols: 4, rows: 4, frames: 16, size: 256, blend: 'add' },
  slash:  { src: 'assets/fx/fx_slash.png',  cols: 4, rows: 4, frames: 16, size: 256, blend: 'add' },
  smoke:  { src: 'assets/fx/fx_smoke.png',  cols: 4, rows: 4, frames: 16, size: 128, blend: 'normal' },
};
const S = FX.sheets = {};
for (const k in META) {
  const m = S[k] = Object.assign({ ok: false, img: null }, META[k]);
  try {
    const im = new Image();
    im.onload = () => { m.ok = true; };
    im.onerror = () => { m.ok = false; m.failed = true; };
    im.src = m.src;
    m.img = im;
  } catch (e) { m.failed = true; }
}
FX.sheetReady = name => !!(S[name] && S[name].ok);

// one frame, coloured, cut out of the sheet once and kept
const cells = new Map();
let cellCount = 0;
FX.sheetCell = function (name, u, color) {
  const m = S[name];
  if (!m || !m.ok) return null;
  const f = Math.max(0, Math.min(m.frames - 1, Math.floor(u * m.frames)));
  const key = name + ':' + f + ':' + (color || '');
  let c = cells.get(key);
  if (c) return c;
  if (cellCount > 260) { cells.clear(); cellCount = 0; }
  c = document.createElement('canvas'); c.width = c.height = m.size;
  const g = c.getContext('2d'), sx = (f % m.cols) * m.size, sy = Math.floor(f / m.cols) * m.size;
  g.drawImage(m.img, sx, sy, m.size, m.size, 0, 0, m.size, m.size);
  if (color) {
    if (m.blend === 'add') { g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, m.size, m.size); }
    else { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.5; g.fillStyle = color; g.fillRect(0, 0, m.size, m.size); }
  }
  cells.set(key, c); cellCount++;
  return c;
};

FX.sheet = function (name, x, y, o) {
  o = o || {};
  const m = S[name];
  if (!m || !m.ok) return fallback(name, x, y, o);
  FX._sheetPush({ name, x, y, t: -(o.delay || 0), dur: o.dur || 0.45, u0: o.u0 || 0, size: o.size || m.size * 1.5, col: o.color || null, rot: o.rot || 0,
    a: o.a != null ? o.a : 1, vx: o.vx || 0, vy: o.vy || 0, layer: m.blend === 'add' ? 'add' : 'normal', white: o.white !== false });
  return true;
};
function fallback(name, x, y, o) {
  const col = o.color || '#ffd98a', s = o.size || 300;
  if (name === 'impact') {
    FX.ring(x, y, s * 0.08, s * 0.45, { color: col, dur: o.dur || 0.4 });
    FX.emit({ img: FX.tint(FX.tex.glow, col), x, y, life: 0.3, size: s, size1: s * 0.4, fin: 0, fp: 1.6 });
  } else if (name === 'slash') FX.arc(x, y, { angle: o.rot || 0, r: s * 0.35, color: col, dur: o.dur || 0.24, sheet: false });
  else if (name === 'smoke') FX.dust(x, y, 2, { color: col, size: s * 0.6, noSheet: true });
  return false;
}
// drawn by fxcore inside the light layer ('add') or the smoke layer ('normal')
FX.drawSheets = function (g, layer, boost) {
  const L = FX._SH;
  if (!L || !L.length) return 0;
  let n = 0;
  for (const s of L) {
    if (s.t < 0 || s.layer !== layer) continue;
    const u = s.u0 + (1 - s.u0) * Math.min(1, s.t / s.dur);
    const cell = FX.sheetCell(s.name, u, s.col);
    if (!cell) continue;
    const size = s.size * (boost ? 1.1 : 1), x = s.x + s.vx * s.t, y = s.y + s.vy * s.t;
    g.save();
    if (layer === 'add') g.globalCompositeOperation = 'lighter';
    g.globalAlpha = s.a * (layer === 'normal' ? Math.min(1, u * 8) : 1);
    g.translate(x, y); if (s.rot) g.rotate(s.rot);
    g.drawImage(cell, -size / 2, -size / 2, size, size);
    if (layer === 'add' && s.white && s.col && !boost) {        // a white-hot core on top of the coloured one
      const core = FX.sheetCell(s.name, u, null);
      if (core) { g.globalAlpha = s.a * 0.45 * (1 - u); g.drawImage(core, -size / 2, -size / 2, size, size); }
    }
    g.restore();
    n++;
  }
  return n;
};
})();
