'use strict';
// ---- drawing the modern-day street -----------------------------------------------------------------
function camPos() {
  const B = L.hub, z = B.z;
  return { x: clamp(B.fx - W / z / 2, 0, WORLD.w - W / z), y: clamp(B.fy - H / z / 2, 0, WORLD.h - H / z), z };
}
// ---- the street and the story bleed past the 720×1280 frame (a tall phone shows more street, not black bars) --
//   main.js clips those states to the frame (save → clip → draw → restore). A clip can't be undone, so we keep a
//   small record beside the canvas's own save/restore stack: when the state we are drawing in carries a clip, we
//   step out of that save and put an unclipped one back (balanced: main.js's restore pops ours).
const clipTrack = (() => {
  const st = [], raw = { save: ctx.save, restore: ctx.restore, clip: ctx.clip };
  let on = false;
  ctx.save = function () { st.push(on); return raw.save.call(this); };
  ctx.restore = function () { if (st.length) on = st.pop(); return raw.restore.call(this); };
  ctx.clip = function () { on = true; return raw.clip.apply(this, arguments); };
  return { get on() { return on; } };
})();
function bleedView() { return { x: -offX / scale, y: -offY / scale, w: vw / scale, h: vh / scale }; }
function bleedBegin() {
  if (!clipTrack.on || (offX < 0.5 && offY < 0.5)) return false;
  ctx.restore();
  return true;
}
function bleedEnd(on) { if (on) ctx.save(); }
function drawWorld() {
  const on = bleedBegin();
  const w = G.world, c = camPos(), now = performance.now(), V = bleedView();
  const X0 = c.x + V.x / c.z, Y0 = c.y + V.y / c.z, VW = V.w / c.z, VH = V.h / c.z;   // what can be seen, in world units
  const inView = (x, y, m) => x > X0 - m && x < X0 + VW + m && y > Y0 - m && y < Y0 + VH + m;
  const boxIn = b => b.x + b.w > X0 - 40 && b.x < X0 + VW + 40 && b.y + b.h > Y0 - 40 && b.y < Y0 + VH + 60;
  ctx.save(); ctx.scale(c.z, c.z); ctx.translate(-c.x, -c.y);
  ctx.fillStyle = '#262931'; ctx.fillRect(-400, -400, WORLD.w + 800, WORLD.h + 800);   // asphalt
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(214,190,110,0.45)'; ctx.setLineDash([34, 30]);   // dashed centre lines
  ctx.beginPath();
  for (const k of ROADS) { ctx.moveTo(k, 0); ctx.lineTo(k, WORLD.h); ctx.moveTo(0, k); ctx.lineTo(WORLD.w, k); }
  ctx.stroke(); ctx.setLineDash([]);
  for (const a of ROADS) for (const b of ROADS) {                             // crossings at every corner
    ctx.fillStyle = '#262931'; ctx.fillRect(a - ROAD_W / 2, b - ROAD_W / 2, ROAD_W, ROAD_W);
    ctx.fillStyle = 'rgba(222,224,232,0.4)';
    for (let q = -ROAD_W / 2 + 14; q < ROAD_W / 2 - 10; q += 24) {
      ctx.fillRect(a + q, b - ROAD_W / 2 - 40, 12, 32); ctx.fillRect(a + q, b + ROAD_W / 2 + 8, 12, 32);
      ctx.fillRect(a - ROAD_W / 2 - 40, b + q, 32, 12); ctx.fillRect(a + ROAD_W / 2 + 8, b + q, 32, 12);
    }
  }
  for (const B of w.blocks) {                                                 // sidewalks round each block
    if (!boxIn(B)) continue;
    ctx.fillStyle = '#3f424b'; ctx.fillRect(B.x, B.y, B.w, B.h);
    ctx.lineWidth = 3; ctx.strokeStyle = '#5a5e6a'; ctx.strokeRect(B.x + 1.5, B.y + 1.5, B.w - 3, B.h - 3);
  }
  if (ripple('harbor')) drawSea(now);            // after chapter two the road past the shop is sea
  for (const b of w.blds) if (boxIn(b)) drawBuilding(b, now);
  if (ripple('thorn')) for (const b of w.blds) if (boxIn(b)) drawVines(b);
  if (boxIn(w.scooter)) drawScooter(w.scooter);
  drawNoticeBoard(w.board);
  const people = [];
  hubCrew().forEach(m => people.push({ y: m.y, draw: () => drawTop(m.x, m.y, Object.assign({ id: m.id, sit: m.sit }, m.look), m.sit ? 0.9 : 1, m.sit ? 0 : Math.sin(now / 700 + m.n * 2) * 0.35) }));
  for (const f of w.folk) if (inView(f.x, f.y, 60)) people.push({ y: f.y, draw: () => drawTop(f.x, f.y, f, 0.74, f.walk) });
  people.sort((a, b) => a.y - b.y).forEach(q => q.draw());
  for (const l of w.lamps) {                                                  // lamp posts, seen from above
    if (!inView(l.x, l.y, 20)) continue;
    circlePath(l.x, l.y, 8); ctx.fillStyle = '#1a1c22'; ctx.fill();
    circlePath(l.x, l.y, 4); ctx.fillStyle = '#ffe6b0'; ctx.fill();
    if (ripple('stone')) {                       // after chapter one: glowing stones by every lamp (亮石節)
      ctx.beginPath(); ctx.ellipse(l.x + 16, l.y + 12, 9, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,213,138,' + (0.6 + 0.3 * Math.sin(now / 600 + l.x)) + ')'; ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'lighter';                                   // the warm lamp light, and the door's glow
  for (const l of w.lamps) {
    if (!inView(l.x, l.y, 140)) continue;
    const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, 130);
    g.addColorStop(0, 'rgba(255,206,130,0.24)'); g.addColorStop(1, 'rgba(255,206,130,0)');
    ctx.fillStyle = g; ctx.fillRect(l.x - 130, l.y - 130, 260, 260);
  }
  if (inView(DOOR.x, DOOR.y, 200)) {
    const pl = 0.8 + 0.2 * Math.sin(now / 300);
    const g = ctx.createRadialGradient(DOOR.x, DOOR.y - 10, 0, DOOR.x, DOOR.y - 10, 180);
    g.addColorStop(0, 'rgba(255,220,130,' + 0.5 * pl + ')'); g.addColorStop(0.35, 'rgba(110,235,215,' + 0.26 * pl + ')');
    g.addColorStop(1, 'rgba(110,235,215,0)');
    ctx.fillStyle = g; ctx.fillRect(DOOR.x - 180, DOOR.y - 190, 360, 370);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(V.w, V.h) * 0.6);   // dusk at the edges
  v.addColorStop(0, 'rgba(8,10,26,0)'); v.addColorStop(1, 'rgba(8,10,26,0.55)');
  ctx.fillStyle = v; ctx.fillRect(V.x, V.y, V.w, V.h);
  bleedEnd(on);
}
// A building seen from above: its roof, and the wall that faces the street below it.
function drawBuilding(b, now) {
  const roofH = b.h - b.hgt, wy = b.y + roofH;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(b.x + 8, b.y + b.h, b.w, 12);   // its shadow on the sidewalk
  if (b.kind === 'shop') { drawShop(b, now); return; }
  const r = seeded(b.seed);
  ctx.fillStyle = b.color; ctx.fillRect(b.x, b.y, b.w, roofH);
  ctx.lineWidth = 4; ctx.strokeStyle = shade(b.color, 1.25); ctx.strokeRect(b.x + 5, b.y + 5, b.w - 10, roofH - 10);
  const n = 1 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {                                               // rooftop boxes: tanks, vents
    const w = 30 + r() * 40, h = 24 + r() * 30;
    const x = b.x + 16 + r() * Math.max(0, b.w - w - 32), y = b.y + 16 + r() * Math.max(0, roofH - h - 32);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 5, y + 5, w, h);
    ctx.fillStyle = shade(b.color, 1.15); ctx.fillRect(x, y, w, h);
  }
  ctx.fillStyle = shade(b.color, 0.6); ctx.fillRect(b.x, wy, b.w, b.hgt);
  for (let x = b.x + 12; x + 16 < b.x + b.w - 8; x += 30) {                    // windows, some lit
    ctx.fillStyle = r() < 0.45 ? 'rgba(240,206,130,0.85)' : 'rgba(26,30,40,0.9)';
    ctx.fillRect(x, wy + 7, 16, Math.max(8, b.hgt - 16));
  }
  if (b.kind === 'store') {                      // the grocer's striped awning
    for (let x = b.x, i = 0; x < b.x + b.w; x += 26, i++) { ctx.fillStyle = i % 2 ? '#efe6d2' : '#c0503e'; ctx.fillRect(x, wy - 6, Math.min(26, b.x + b.w - x), 16); }
  }
}
// The notice board on the corner (委託板).
function drawNoticeBoard(B) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(B.x + 4, B.y + B.h, B.w, 8);
  ctx.fillStyle = '#6a4a2e'; ctx.fillRect(B.x, B.y, B.w, B.h);
  ctx.lineWidth = 3; ctx.strokeStyle = '#3e2a18'; ctx.strokeRect(B.x, B.y, B.w, B.h);
  ['#f3ead8', '#ffe3a0', '#cfeaff', '#f3ead8'].forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(B.x + 4 + (i % 2) * 15, B.y + 5 + Math.floor(i / 2) * 17, 12, 13); });
}
// Ripple: the road along the shop became sea, with a boat on it.
function drawSea(now) {
  const y0 = ROADS[1] - ROAD_W / 2, g = ctx.createLinearGradient(0, y0, 0, y0 + ROAD_W);
  g.addColorStop(0, '#1d4258'); g.addColorStop(1, '#122c3c');
  ctx.fillStyle = g; ctx.fillRect(0, y0, WORLD.w, ROAD_W);
  ctx.strokeStyle = 'rgba(207,234,255,0.28)'; ctx.lineWidth = 3;
  for (let i = 0; i < 7; i++) {
    const y = y0 + 22 + i * 26, o = (now / 30 + i * 40) % 90;
    ctx.beginPath(); for (let x = -o; x < WORLD.w; x += 90) { ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 15, y - 6, x + 30, y); } ctx.stroke();
  }
  const bx = 1640 + Math.sin(now / 1500) * 30, by = y0 + 120;
  ctx.beginPath(); ctx.ellipse(bx, by, 60, 20, 0, 0, Math.PI * 2); ctx.fillStyle = '#7a4a32'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bx - 6, by - 4); ctx.lineTo(bx - 6, by - 62); ctx.lineTo(bx + 34, by - 10); ctx.closePath();
  ctx.fillStyle = '#efe6d2'; ctx.fill();
}
// Ripple: vines up the walls.
function drawVines(b) {
  const r = seeded(b.seed + 5), wy = b.y + b.h - b.hgt;
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const x0 = b.x + 10 + r() * (b.w - 20);
    ctx.strokeStyle = 'rgba(140,200,110,0.75)';
    ctx.beginPath(); ctx.moveTo(x0, b.y + b.h);
    ctx.bezierCurveTo(x0 + 30, wy + 10, x0 - 30, wy - 40, x0 + (r() - 0.5) * 80, b.y + 20);
    ctx.stroke();
    ctx.fillStyle = '#7fbf62';
    for (let q = 0; q < 4; q++) { circlePath(x0 + (r() - 0.5) * 40, wy - r() * Math.max(10, b.h - b.hgt - 20), 7); ctx.fill(); }
  }
  ctx.lineCap = 'butt';
}
// The old clock shop: a tiled roof with its name, clocks in the windows, and the glowing door.
function drawShop(b, now) {
  const roofH = b.h - b.hgt, wy = b.y + roofH, mid = b.y + roofH / 2;
  ctx.fillStyle = '#8a4636'; ctx.fillRect(b.x, b.y, b.w, roofH / 2);
  ctx.fillStyle = '#6a3226'; ctx.fillRect(b.x, mid, b.w, roofH / 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
  for (let y = b.y + 14; y < wy - 4; y += 14) { ctx.beginPath(); ctx.moveTo(b.x + 4, y); ctx.lineTo(b.x + b.w - 4, y); ctx.stroke(); }
  ctx.fillStyle = '#a65a44'; ctx.fillRect(b.x, mid - 3, b.w, 6);                // the ridge
  ctx.fillStyle = '#3e3434'; ctx.fillRect(b.x + b.w - 40, b.y + 10, 20, 24);     // the chimney
  const kx = b.x + b.w / 2 - 14, ky = b.y + roofH * 0.27;                    // a round clock set in the roof tiles
  circlePath(kx, ky, 17); ctx.fillStyle = '#3e2a22'; ctx.fill();
  circlePath(kx, ky, 13); ctx.fillStyle = '#efe2c2'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#c9a45a'; ctx.stroke();
  ctx.lineWidth = 2.4; ctx.strokeStyle = '#2a2420'; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + 4, ky + 6); ctx.moveTo(kx, ky); ctx.lineTo(kx, ky - 9); ctx.stroke();
  ctx.fillStyle = '#4a2a22'; ctx.fillRect(b.x, wy, b.w, b.hgt);                 // brick front
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1.5;
  for (let y = wy + 9; y < b.y + b.h; y += 9) { ctx.beginPath(); ctx.moveTo(b.x, y); ctx.lineTo(b.x + b.w, y); ctx.stroke(); }
  for (const sx of [b.x + 18, b.x + b.w - 58]) {                               // windows with clocks in them
    const wh = b.hgt - 14;
    ctx.fillStyle = 'rgba(240,206,130,0.85)'; ctx.fillRect(sx, wy + 8, 40, wh);
    circlePath(sx + 20, wy + 8 + wh / 2, 9); ctx.fillStyle = '#fff4dc'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#6a4a2a'; ctx.stroke();
  }
  const pl = 0.7 + 0.3 * Math.sin(now / 300), dh = b.hgt - 6;                  // the door: teal at the top, gold at the bottom
  ctx.save(); ctx.shadowColor = 'rgba(127,240,224,' + pl + ')'; ctx.shadowBlur = 32;
  const g = ctx.createLinearGradient(0, b.y + b.h - dh, 0, b.y + b.h);
  g.addColorStop(0, '#8ff5e6'); g.addColorStop(1, '#ffd86b');
  ctx.fillStyle = g; ctx.fillRect(DOOR.x - 20, b.y + b.h - dh, 40, dh);
  ctx.restore();
  const cx = b.x - 14, cy = wy + 4;                                            // a clock on a bracket at the corner; it runs backwards
  ctx.lineWidth = 4; ctx.strokeStyle = '#2a2420'; ctx.beginPath(); ctx.moveTo(b.x, cy); ctx.lineTo(cx, cy); ctx.stroke();
  circlePath(cx, cy, 15); ctx.fillStyle = '#fff4dc'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#c9a45a'; ctx.stroke();
  const a = -now / 900;
  ctx.lineWidth = 2; ctx.strokeStyle = '#2a2420'; ctx.beginPath();
  ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11);
  ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a / 12) * 7, cy + Math.sin(a / 12) * 7); ctx.stroke();
}
// 阿拾's delivery scooter, seen from above.
function drawScooter(sc) {
  const x = sc.x, y = sc.y;
  ctx.beginPath(); ctx.ellipse(x + sc.w / 2 + 4, y + sc.h / 2 + 8, sc.w / 2, sc.h / 2.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
  ctx.fillStyle = '#1c1c20'; rr(x + 2, y + 6, 12, sc.h - 12, 5); ctx.fill(); rr(x + sc.w - 14, y + 6, 12, sc.h - 12, 5); ctx.fill();
  rr(x + 8, y + 4, sc.w - 16, sc.h - 8, 10); ctx.fillStyle = '#b8443a'; ctx.fill();
  rr(x, y - 2, 26, sc.h + 4, 5); ctx.fillStyle = '#e0b84a'; ctx.fill();         // the delivery box
  ctx.lineWidth = 4; ctx.strokeStyle = '#2a2a30';
  ctx.beginPath(); ctx.moveTo(x + sc.w - 10, y - 3); ctx.lineTo(x + sc.w - 10, y + sc.h + 3); ctx.stroke();   // handlebar
}
// A speech bubble over someone on the street (world space); returns where it went, in screen space.
function bubbleBox(x, y, str, c) {
  ctx.font = '500 22px ' + FONT;
  const bw = ctx.measureText(str).width + 32, bh = 44;
  return { bx: clamp(x - bw / 2, c.x + 10, c.x + W / (c.z || 1) - bw - 10), by: y - bh, bw, bh };
}
function sayBubble(x, y, str, c, under) {
  const B = bubbleBox(x, y, str, c), { bx, bw, bh } = B, by = under ? y + 92 : B.by;
  rr(bx, by, bw, bh, 14); ctx.fillStyle = 'rgba(246,240,226,0.95)'; ctx.fill();
  ctx.beginPath();
  if (under) { ctx.moveTo(x - 9, by + 1); ctx.lineTo(x, by - 12); ctx.lineTo(x + 9, by + 1); }
  else { ctx.moveTo(x - 9, by + bh - 1); ctx.lineTo(x, by + bh + 12); ctx.lineTo(x + 9, by + bh - 1); }
  ctx.fill();
  text(str, bx + bw / 2, by + bh / 2 + 1, 22, '#2a241c', 'center', 500);
}
// ---- people on the street, seen from above (a little from the front, so you get a face) -----------------------
//   The team each have what you'd know them by: 阿拾's yellow helmet and the reflective strip on his raincoat,
//   蜜姊's heat glove and thermos, 晴哥's helmet with the sticker and his row of vials, 老鍾's hi-vis vest and
//   hand wraps, 齊叔's white shirt and the spirit level on his back. Residents walk under umbrellas or raincoats.
const TOP_LOOK = {
  ashi:  { fur: '#b29d80', furL: '#d2c0a2', coat: '#57798a', coatD: '#3f5b69', ears: 'round' },
  mi:    { fur: '#8b5a39', furL: '#c88a55', coat: '#6b6170', coatD: '#514855', ears: 'round', earIn: '#6a3f27' },
  qing:  { fur: '#d1a057', furL: '#ecc47e', coat: '#2b3435', coatD: '#1d2424', ears: 'flop', earC: '#a5753a' },
  zhong: { fur: '#b29a6b', furL: '#d3bd8c', coat: '#cdd544', coatD: '#98a030', ears: 'round', earIn: '#4a3c2c' },
  qi:    { fur: '#7b583e', furL: '#a98463', coat: '#e4e7ea', coatD: '#aab1b9', ears: 'small' },
};
function drawTop(x, y, P, s, walk) {
  const T = P.id && TOP_LOOK[P.id];
  if (T) drawCrewTop(x, y, P.id, T, s, walk);
  else drawFolkTop(x, y, P, s, walk);
}
function topBody(x, y, s, T) {
  ctx.beginPath(); ctx.ellipse(x, y + 6 * s, 25 * s, 21 * s, 0, 0, Math.PI * 2);
}
function drawCrewTop(x, y, id, T, s, walk) {
  const b = Math.abs(Math.sin(walk)) * 4 * s, by = y - b, hx = x, hy = by - 18 * s;
  ctx.beginPath(); ctx.ellipse(x, y + 25 * s, 27 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.fill();
  if (id === 'qi') {                             // the spirit level, slung across his back
    ctx.save(); ctx.translate(x, by + 2 * s); ctx.rotate(-0.55);
    rr(-38 * s, -5 * s, 76 * s, 10 * s, 3 * s); ctx.fillStyle = '#c9a45a'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
    rr(-7 * s, -3 * s, 14 * s, 6 * s, 3 * s); ctx.fillStyle = '#a6f2b8'; ctx.shadowColor = '#a6f2b8'; ctx.shadowBlur = 8; ctx.fill();
    ctx.restore();
  }
  for (const sg of [-1, 1]) {                    // arms
    ctx.beginPath(); ctx.ellipse(x + sg * 24 * s, by + 10 * s, 8 * s, 12 * s, sg * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = T.coatD; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  }
  topBody(x, by, s, T);                          // shoulders and back, lit from the top left
  const g = ctx.createLinearGradient(x - 20 * s, by - 14 * s, x + 18 * s, by + 26 * s);
  g.addColorStop(0, shade(T.coat, 1.18)); g.addColorStop(1, T.coatD);
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.42)'; ctx.stroke();
  ctx.save(); topBody(x, by, s, T); ctx.clip();
  if (id === 'ashi') { ctx.fillStyle = 'rgba(232,242,236,0.92)'; ctx.fillRect(x - 30 * s, by + 12 * s, 60 * s, 4.5 * s); }   // reflective strip
  if (id === 'zhong') {                          // the vest's silver stripe, a dark shirt at the neck
    ctx.fillStyle = 'rgba(225,230,235,0.9)'; ctx.fillRect(x - 30 * s, by + 13 * s, 60 * s, 4 * s);
    ctx.beginPath(); ctx.moveTo(x - 7 * s, by - 14 * s); ctx.lineTo(x, by + 2 * s); ctx.lineTo(x + 7 * s, by - 14 * s); ctx.fillStyle = '#2f3336'; ctx.fill();
  }
  if (id === 'qi') {                             // a shirt buttoned to the top
    ctx.strokeStyle = 'rgba(90,100,112,0.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, by - 14 * s); ctx.lineTo(x, by + 26 * s); ctx.stroke();
    ctx.fillStyle = '#7d8790'; for (let i = 0; i < 3; i++) { circlePath(x + 2.5 * s, by - 6 * s + i * 8 * s, 1.4 * s); ctx.fill(); }
  }
  if (id === 'mi') { ctx.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = -2; i <= 2; i++) ctx.fillRect(x + i * 9 * s - 1, by - 14 * s, 2, 40 * s); }   // a loose knit
  ctx.restore();
  if (id === 'qing') {                           // the row of little vials across his chest
    ['#e0605a', '#f2c14e', '#6fb7e0', '#7fcf8a', '#c98ad8'].forEach((col, i) => {
      rr(x - 15 * s + i * 6.6 * s, by + 4 * s, 4.4 * s, 8 * s, 1.5 * s); ctx.fillStyle = col; ctx.fill();
    });
  }
  for (const sg of [-1, 1]) {                    // hands
    const px = x + sg * 27 * s, py = by + 20 * s;
    if (id === 'mi' && sg > 0) {                 // the heat glove
      ctx.beginPath(); ctx.ellipse(px + 1 * s, py, 8.5 * s, 7.5 * s, 0.2, 0, Math.PI * 2); ctx.fillStyle = '#d9c9a6'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#7a6a4e'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px - 5 * s, py - 1 * s); ctx.lineTo(px + 6 * s, py + 2 * s); ctx.strokeStyle = 'rgba(122,106,78,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
      continue;
    }
    circlePath(px, py, 5.5 * s);
    ctx.fillStyle = id === 'zhong' ? '#efe8d8' : T.fur; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
    if (id === 'zhong' && sg > 0) { rr(px - 4 * s, py - 8 * s, 8 * s, 6 * s, 1.5 * s); ctx.fillStyle = '#5c6066'; ctx.fill(); }   // the counter on her fist
  }
  if (id === 'mi') {                             // the thermos at her hip, a dent in one corner
    rr(x - 33 * s, by + 6 * s, 9 * s, 17 * s, 3 * s); ctx.fillStyle = '#b9c0c6'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
    ctx.fillStyle = '#6d747a'; ctx.fillRect(x - 33 * s, by + 6 * s, 9 * s, 3.5 * s);
    ctx.beginPath(); ctx.moveTo(x - 24 * s, by + 15 * s); ctx.lineTo(x - 27 * s, by + 18 * s); ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
  }
  if (id === 'qi') { ctx.strokeStyle = '#d8c27a'; ctx.lineWidth = 1.6; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + 14 * s, by + 22 * s); ctx.lineTo(x + 12 * s + i * 2.6 * s, by + 29 * s); ctx.stroke(); } }   // the keys
  // the head
  if (T.ears === 'flop') {
    for (const sg of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(hx + sg * 16 * s, hy + 4 * s, 7 * s, 13 * s, sg * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = T.earC; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.38)'; ctx.stroke();
    }
  } else {
    const er = T.ears === 'small' ? 4.6 : 7;
    for (const sg of [-1, 1]) {
      circlePath(hx + sg * 13 * s, hy - 12 * s, er * s); ctx.fillStyle = T.fur; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.38)'; ctx.stroke();
      if (T.earIn) { circlePath(hx + sg * 13 * s, hy - 11.5 * s, er * 0.5 * s); ctx.fillStyle = T.earIn; ctx.fill(); }
    }
  }
  circlePath(hx, hy, 17 * s);
  const hg = ctx.createRadialGradient(hx - 6 * s, hy - 7 * s, 2, hx, hy, 18 * s);
  hg.addColorStop(0, T.furL); hg.addColorStop(1, T.fur);
  ctx.fillStyle = hg; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,0.42)'; ctx.stroke();
  if (id === 'zhong') { ctx.fillStyle = 'rgba(92,74,53,0.7)'; for (const [dx, dy] of [[-9, -6], [8, -9], [10, 2], [-11, 3]]) { circlePath(hx + dx * s, hy + dy * s, 2.2 * s); ctx.fill(); } }
  ctx.beginPath(); ctx.ellipse(hx, hy + 6 * s, 8.5 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fillStyle = T.furL; ctx.fill();   // muzzle
  ctx.beginPath(); ctx.ellipse(hx, hy + 3.4 * s, 2.6 * s, 1.9 * s, 0, 0, Math.PI * 2); ctx.fillStyle = '#2a1e16'; ctx.fill();
  for (const sg of [-1, 1]) { circlePath(hx + sg * 6 * s, hy - 2 * s, 2.1 * s); ctx.fillStyle = '#1a1410'; ctx.fill(); }
  if (id === 'ashi') {                           // the yellow delivery helmet, a scratch along the rim
    ctx.beginPath(); ctx.arc(hx, hy - 1 * s, 18.5 * s, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath();
    ctx.fillStyle = '#e0b84a'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.42)'; ctx.stroke();
    rr(hx - 15 * s, hy - 6 * s, 30 * s, 3.6 * s, 1.5 * s); ctx.fillStyle = '#2a2a30'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(hx + 4 * s, hy - 15 * s); ctx.lineTo(hx + 10 * s, hy - 12 * s); ctx.stroke();
  }
  if (id === 'qing') {                           // an army helmet; the smiley sticker is a yellow dot from up here
    ctx.beginPath(); ctx.arc(hx, hy - 1 * s, 18 * s, Math.PI * 1.04, Math.PI * 1.96); ctx.closePath();
    ctx.fillStyle = '#56603e'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
    circlePath(hx + 7 * s, hy - 11 * s, 3.4 * s); ctx.fillStyle = '#f2d04a'; ctx.fill();
    ctx.fillStyle = '#2b3435'; ctx.fillRect(hx - 9 * s, hy + 10 * s, 18 * s, 3 * s);   // the mask, pulled down to the chin
  }
}
const FOLK_GEAR = ['#3d5a6c', '#6c4a3d', '#3d6c58', '#5a4f6c', '#6c6a3d'];
function drawFolkTop(x, y, f, s, walk) {
  const b = Math.abs(Math.sin(walk)) * 4 * s, by = y - b, hx = x, hy = by - 17 * s;
  ctx.beginPath(); ctx.ellipse(x, y + 24 * s, 25 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
  const coat = f.gear === 'coat' ? (f.gc || '#c9b458') : shade(f.color, 0.55);
  ctx.beginPath(); ctx.ellipse(x, by + 6 * s, 23 * s, 19 * s, 0, 0, Math.PI * 2); ctx.fillStyle = coat; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  if (f.gear === 'coat') {                       // a raincoat with the hood up
    ctx.beginPath(); ctx.ellipse(hx, hy - 1 * s, 18 * s, 19 * s, 0, 0, Math.PI * 2); ctx.fillStyle = shade(coat, 0.9); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(hx, hy + 4 * s, 11 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fillStyle = f.color; ctx.fill();
    for (const sg of [-1, 1]) { circlePath(hx + sg * 4.5 * s, hy + 2 * s, 1.8 * s); ctx.fillStyle = '#1a1410'; ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(hx - 12 * s, hy - 12 * s, 6 * s, 14 * s);
    return;
  }
  if (f.ears && f.ears !== 'none') drawEars(f.ears, hx, hy, 0.24 * s, f.color);
  circlePath(hx, hy, 16 * s); ctx.fillStyle = f.color; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  for (const sg of [-1, 1]) { circlePath(hx + sg * 5.5 * s, hy - 1 * s, 1.9 * s); ctx.fillStyle = '#1a1410'; ctx.fill(); }
  if (f.gear === 'umbrella') {                   // an umbrella over most of them, ribs and all
    const ux = hx + 6 * s, uy = hy - 8 * s, R = 31 * s, col = f.gc || FOLK_GEAR[0];
    ctx.save(); ctx.globalAlpha = 0.94;
    circlePath(ux, uy, R); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
    ctx.strokeStyle = shade(col, 0.7); ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; ctx.moveTo(ux, uy); ctx.lineTo(ux + Math.cos(a) * R, uy + Math.sin(a) * R); }
    ctx.stroke();
    ctx.beginPath(); ctx.arc(ux, uy, R * 0.72, Math.PI * 1.1, Math.PI * 1.6); ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 3; ctx.stroke();
    circlePath(ux, uy, 2.6 * s); ctx.fillStyle = '#d8d2c4'; ctx.fill();
    ctx.restore();
  }
}
// ---- the screen over the street ------------------------------------------------------------------------------
// Where the HTML HUD sits (frame units): bubbles and tags keep out of it.
function hubKeepOut() {
  return LAND ? [{ x: 0, y: 0, w: 330, h: 240 }, { x: 1020, y: 0, w: 260, h: 720 }]
    : [{ x: 0, y: 0, w: 500, h: 236 }, { x: 470, y: 0, w: 250, h: 330 }, { x: 0, y: 1130, w: 720, h: 150 }];
}
const hubHit = (a, b, m) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
// The bubbles on screen now (screen rects), so the tags under them can fade.
function hubBubbles() {
  const w = G.world, c = camPos(), out = [], keep = hubKeepOut();
  const add = (x, y, str, a, who) => {
    const B = bubbleBox(x, y - 52, str, c), sx = (B.bx - c.x) * c.z, sy = (B.by - c.y) * c.z, r = { x: sx, y: sy, w: B.bw * c.z, h: (B.bh + 12) * c.z };
    let under = false;
    if (keep.some(k => hubHit(r, k, 0))) { under = true; r.y = (y + 40 - c.y) * c.z; }       // under the HUD: say it below them
    if (under && keep.some(k => hubHit(r, k, 0))) return;                                     // no room either way: keep quiet
    if (r.y < -r.h || r.y > H) return;
    out.push({ x, y: y - 52, str, a, under, r, who });
  };
  for (const f of w.folk) if (f.say > 0) add(f.x, f.y, f.cur || f.line, Math.min(1, f.say * 3, (3.2 - f.say) * 6), 'folk');
  const TK = w.talk;
  if (TK) {
    const q = TK.x != null ? TK : HUB_SPOTS[TK.n] || HUB_SPOTS[1], rise = Math.min(1, (3 - TK.t) * 5) * 8;
    add(q.x, q.y - rise, TK.s, Math.max(0, Math.min(1, TK.t * 3, (3 - TK.t) * 6)), 'crew');
  }
  return out;
}
// What people say, over everything else on the street (bubbles in world space, on top of the place tags).
function drawSayings(list) {
  const c = camPos();
  ctx.save(); ctx.scale(c.z, c.z); ctx.translate(-c.x, -c.y);
  for (const q of list || hubBubbles()) { ctx.globalAlpha = q.a; sayBubble(q.x, q.y, q.str, c, q.under); }
  ctx.globalAlpha = 1;
  ctx.restore();
}
// Over the street: only the place tags (and a fallback line). The title, the quest strip and the menu are HTML (js/ui/world-hub.js).
function drawHubHud() {
  const now = performance.now(), V = bleedView();
  const g = ctx.createLinearGradient(0, V.y, 0, 260);              // a little dark at the top, under the HTML title
  g.addColorStop(0, 'rgba(8,10,14,0.6)'); g.addColorStop(1, 'rgba(8,10,14,0)');
  ctx.fillStyle = g; ctx.fillRect(V.x, V.y, V.w, 260 - V.y);
  const f = ctx.createLinearGradient(0, H - 300, 0, V.y + V.h);    // and at the bottom, under the dock
  f.addColorStop(0, 'rgba(8,10,14,0)'); f.addColorStop(1, 'rgba(8,10,14,0.7)');
  ctx.fillStyle = f; ctx.fillRect(V.x, H - 300, V.w, V.y + V.h - H + 300);
  const spot = typeof tutHubSpot !== 'undefined' && tutHubSpot;     // the album card lights up the shop's tag
  const blocked = typeof uiBlocked === 'function' && uiBlocked();   // a screen on top: no tags or chatter showing through it
  const bubbles = blocked ? [] : hubBubbles();
  if (!blocked || spot) for (const t of hubTags()) drawTag(t, now, bubbles.some(q => q.who === 'crew' && hubHit(q.r, t.r, 4)) ? 0.22 : 1);
  if (bubbles.length) drawSayings(bubbles);
  if (G.toast) {                                 // only when the HTML line isn't there
    ctx.globalAlpha = Math.max(0, Math.min(1, G.toast.t * 6, (2.4 - G.toast.t) * 3));
    ctx.font = '700 24px ' + FONT;
    const tw = ctx.measureText(G.toast.s).width + 44, y = H - 300;
    rr(W / 2 - tw / 2, y - 26, tw, 52, 8); ctx.fillStyle = 'rgba(12,18,15,0.92)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(232,200,130,0.4)'; ctx.stroke();
    text(G.toast.s, W / 2, y + 1, 24, '#f3ead8');
    ctx.globalAlpha = 1;
  }
}
// A place's tag: its name, and what it is for (a closed one is dimmer).
function drawTag(t, now, alpha) {
  const R = t.r, pl = 0.5 + 0.5 * Math.sin(now / 280);
  ctx.save();
  ctx.globalAlpha = (alpha == null ? 1 : alpha) * (t.off ? 0.72 : 1);
  ctx.save();
  if (t.gold) { ctx.shadowColor = 'rgba(232,200,130,' + (0.3 + 0.45 * pl) + ')'; ctx.shadowBlur = 22; }
  ctx.beginPath(); ctx.moveTo(R.x + 12, R.y); ctx.lineTo(R.x + R.w, R.y); ctx.lineTo(R.x + R.w - 12, R.y + R.h); ctx.lineTo(R.x, R.y + R.h); ctx.closePath();
  ctx.fillStyle = t.gold ? 'rgba(42,32,14,0.92)' : 'rgba(12,18,15,0.84)'; ctx.fill();
  ctx.restore();
  ctx.lineWidth = 2; ctx.strokeStyle = t.gold ? '#e8c882' : 'rgba(243,234,216,0.32)'; ctx.stroke();
  if (t.top) {                                   // a little point down at the place
    ctx.beginPath(); ctx.moveTo(t.ax - 9, R.y + R.h); ctx.lineTo(t.ax, R.y + R.h + 11); ctx.lineTo(t.ax + 9, R.y + R.h); ctx.closePath();
    ctx.fillStyle = t.gold ? '#e8c882' : 'rgba(243,234,216,0.5)'; ctx.fill();
  }
  text(t.label, R.x + R.w / 2, R.y + 24, 25, t.gold ? '#ffe2a0' : t.off ? 'rgba(243,234,216,0.7)' : '#f3ead8', 'center', 900);
  text(t.sub, R.x + R.w / 2, R.y + 51, 22, t.gold ? '#e8c882' : 'rgba(243,234,216,0.62)', 'center', 500);
  ctx.restore();
}
