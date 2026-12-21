'use strict';
// Boss decorations by T.boss: DD.bossDeco[key](ctx, e, x, y, now). A boss file can add its own; the old three are below.
function drawBossDeco(e, x, y) {
  const f = DD.bossDeco[e.T.boss];
  if (!f) return;
  try { f(ctx, e, x, y, performance.now()); } catch (err) { console.error('[戰鬥] 頭目裝飾出錯：' + e.T.boss, err); }
}
function btOldBossDeco(e, x, y) {
  const r = e.r, T = e.T, now = performance.now();
  if (T.boss === 'crag') {                       // 裂石獸: a crest of rock, and cracks that glow
    ctx.fillStyle = shade(T.color, 0.72); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      const a = -Math.PI / 2 + i * 0.4, bx = x + Math.cos(a) * r * 0.8, by = y + Math.sin(a) * r * 0.98;
      ctx.beginPath(); ctx.moveTo(bx - r * 0.17, by + r * 0.1); ctx.lineTo(bx + Math.cos(a) * r * 0.36, by + Math.sin(a) * r * 0.36);
      ctx.lineTo(bx + r * 0.17, by + r * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,170,90,' + (0.55 + 0.35 * Math.sin(now / 240)) + ')'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, y - r * 0.25); ctx.lineTo(x - r * 0.22, y); ctx.lineTo(x - r * 0.38, y + r * 0.5);
    ctx.moveTo(x + r * 0.5, y - r * 0.4); ctx.lineTo(x + r * 0.28, y + r * 0.02); ctx.lineTo(x + r * 0.52, y + r * 0.48);
    ctx.stroke(); ctx.lineCap = 'butt';
  } else if (T.boss === 'tide') {                // 浪爪: claws on both sides, foam on top
    ctx.fillStyle = '#e3f4ff'; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3;
    for (const sg of [-1, 1]) for (let i = -1; i <= 1; i++) {
      const bx = x + sg * r * 0.86, by = y + i * r * 0.26 + r * 0.1;
      ctx.beginPath(); ctx.moveTo(bx, by - r * 0.09); ctx.lineTo(bx + sg * r * 0.4, by - r * 0.16 + i * r * 0.06); ctx.lineTo(bx, by + r * 0.09);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(227,244,255,0.75)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.arc(x + (i - 1) * r * 0.42, y - r * 0.92 + Math.sin(now / 300 + i * 2) * 4, r * 0.2, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  } else if (T.boss === 'zero') {                // 零點: a clock for a face, its hands at twelve
    const cy = y - r * 0.08, R = r * 0.5;
    circlePath(x, cy, R); ctx.fillStyle = '#f4ecd8'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#c9a45a'; ctx.stroke();
    ctx.strokeStyle = '#2a2420'; ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * R * 0.78, cy + Math.sin(a) * R * 0.78); ctx.lineTo(x + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92); ctx.stroke();
    }
    const a = -Math.PI / 2 + Math.sin(now / 380) * 0.06;   // the hands tremble but never leave twelve
    ctx.lineCap = 'round';
    ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x, cy - R * 0.55); ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + Math.cos(a) * R * 0.78, cy + Math.sin(a) * R * 0.78); ctx.stroke();
    ctx.lineCap = 'butt';
    circlePath(x, cy, 5); ctx.fillStyle = '#b8443a'; ctx.fill();
    for (const sg of [-1, 1]) {                  // narrow eyes above the clock
      ctx.beginPath(); ctx.ellipse(x + sg * r * 0.3, y - r * 0.68, r * 0.1, r * 0.04, 0, 0, Math.PI * 2); ctx.fillStyle = '#e8ecff'; ctx.fill();
    }
  }
}
DD.bossDeco = DD.bossDeco || {};
for (const k of ['crag', 'tide', 'zero']) DD.bossDeco[k] = DD.bossDeco[k] || ((c, e, x, y) => btOldBossDeco(e, x, y));
// 回來的 (stand-in until its own file): a soft hood of dusk round it, and a thread of warm light it keeps hold of
DD.bossDeco.back = DD.bossDeco.back || function (c, e, x, y, now) {
  const r = e.r;
  c.save();
  c.beginPath(); c.ellipse(x, y - r * 0.18, r * 1.02, r * 1.0, 0, Math.PI * 1.02, Math.PI * 1.98);
  c.lineWidth = r * 0.16; c.strokeStyle = 'rgba(40,36,58,0.55)'; c.stroke();
  const sway = Math.sin(now / 700) * r * 0.08;
  c.beginPath(); c.moveTo(x + r * 0.62, y + r * 0.3);
  c.quadraticCurveTo(x + r * 1.1 + sway, y + r * 0.7, x + r * 0.9, y + r * 1.18);
  c.lineWidth = 3; c.strokeStyle = 'rgba(255,214,150,0.75)'; c.stroke();
  const g = 0.6 + 0.4 * Math.sin(now / 380);
  circlePath(x + r * 0.9, y + r * 1.18, 7); c.fillStyle = 'rgba(255,226,170,' + g + ')'; c.fill();
  for (const sg of [-1, 1]) {                    // tired, half-shut eyes
    c.beginPath(); c.ellipse(x + sg * r * 0.3, y - r * 0.12, r * 0.13, r * 0.045, 0, 0, Math.PI * 2);
    c.fillStyle = '#fbe9c8'; c.fill();
  }
  c.restore();
};
