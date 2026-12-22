'use strict';
// ---- F：招式演出 ---------------------------------------------------------------------------------------
// 兩層登記：
//   FX.act[style]  = { draw(A, ctx, t), lift(A, e) }          ← 引擎（battle.js 的 drawActLayer）直接叫的那層，照 engine_map 的約定。
//   FX.acts[style] = { start(A, S), draw(A, g, t, S), hit(A, S, I), lift(A, e), cam(A, S, z, f) }  ← 這裡的完整版。
//   用 FX.defAct(style, 完整版) 一次登記兩層。start：招式剛開始（蓄力、預告）；draw：每一格畫自己的東西；
//   hit：每一下打中（I = { e, x, y, ang, i, n, first, last, big, k }）；lift：把敵人抬起來。S 是特效自己的記錄（A._fx）。
// 命中、壓暗、大招開場不靠 draw：每一格由 tickFx 看 G.act 自己觸發，所以招式自己畫（M.fx.draw）的時候也有命中特效。
// 沒登記的 style：先看 anim.fx 借哪一招，再不行走通用版（蓄力→光球飛過去→命中）；出錯時退回舊的畫法。
// 節奏：預備（蓄力、壓暗）→ 出手（拖尾、速度線）→ 命中（頓幀、震動、閃白、火花、衝擊波）→ 收尾（煙塵、餘光）。

// ---- while dragging an ultimate (texts unchanged) --------------------------------------------------------
function drawUlt() {
  const u = G.ult;
  if (!u || G.state !== 'ult') return;
  const U = u.U, now = performance.now();
  FX.ensure();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (u.kind === 'line') {
    FX.ribbon(ctx, u.pts, 1, 16, U.color, 0.75);
    ctx.setLineDash([16, 12]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(42,26,16,0.55)'; strokePath(u.pts, 1); ctx.setLineDash([]);
    const end = u.pts[u.pts.length - 1], spent = u.len >= ULT_LINE_MAX;
    ultHead(end.x, end.y, spent ? '#ff7b6b' : U.color, now);
    text(spent ? '線畫滿了' : '還能畫 ' + Math.round(100 - u.len / ULT_LINE_MAX * 100) + '%', end.x, end.y - 38, 22, '#f3ead8');
  } else if (u.kind === 'link') {
    FX.ribbon(ctx, u.pts, 1, 10, U.color, 0.55);
    if (u.linked.length > 1) chainLine(u.linked, U.color, 1);
    for (const e of u.linked) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.2 * Math.sin(now / 90 + (e.slot || 0)); const s = e.r * 2.6; ctx.drawImage(FX.tint(FX.tex.glow, U.color), e.x - s / 2, e.y - s / 2, s, s); ctx.restore(); }
    const end = u.pts[u.pts.length - 1];
    ultHead(end.x, end.y, U.color, now);
    outlined(u.linked.length ? '串了 ' + u.linked.length + ' 隻' : '劃過敵人', end.x, end.y - 44, 26, U.color);
  } else {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55; const s = ULT_STEER_R * 5;
    ctx.drawImage(FX.tint(FX.tex.glow, U.color), u.x - s / 2, u.y - s / 2, s, s); ctx.restore();
    whirl(u.x, u.y, 1, U.color, now);
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(243,234,216,0.6)';
    ctx.beginPath(); ctx.arc(u.x, u.y, ULT_STEER_R + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, 1 - u.t / U.dur)); ctx.stroke();
    outlined(u.caught.length ? '捲到 ' + u.caught.length + ' 隻' : '去捲敵人', u.x, u.y - ULT_STEER_R - 44, 26, U.color);
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}
function ultHead(x, y, col, now) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const s = 70 + 10 * Math.sin(now / 80);
  ctx.globalAlpha = 0.8; ctx.drawImage(FX.tint(FX.tex.glow, col), x - s / 2, y - s / 2, s, s);
  ctx.globalAlpha = 1; ctx.drawImage(FX.tex.core, x - 12, y - 12, 24, 24);
  ctx.restore();
}
function chainLine(list, color, share) {
  const pts = list.map(e => ({ x: e.x, y: e.y }));
  FX.ribbon(ctx, pts, share, 12, color, 0.6);
  ctx.lineWidth = 4; ctx.strokeStyle = color; ctx.setLineDash([10, 8]);
  strokePath(pts, share); ctx.setLineDash([]);
}
function whirl(x, y, s, color, now) {
  for (let i = 0; i < 3; i++) {
    const r = (22 + i * 14) * s, an = now / (180 - i * 40) + i;
    ctx.lineWidth = (6 - i) * Math.max(1, s * 0.7); ctx.strokeStyle = hexA(color, 0.85 - i * 0.2);
    ctx.beginPath(); ctx.arc(x, y, r, an, an + Math.PI * 1.3); ctx.stroke();
  }
}

// ---- the attack scene's effects, drawn in the arena (the camera lean is already applied) -----------------
function drawActFx() {
  const A = G.act;
  if (!A) return;
  let ok = false;
  try { ok = FX.drawAct(A); } catch (e) { console.error('[FX.act ' + A.style + ']', e); ok = false; }
  if (!ok) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; drawActFxLegacy(); }
}
// the old version: used only if the new one throws
function drawActFxLegacy() {
  const A = G.act;
  if (!A) return;
  const t = A.t, an = A.anim, h = G.hero, now = performance.now();
  const col = A.kind === 'move' ? A.m.color : A.U.color, main = A.target;
  const tgs = A.kind === 'move' ? A.tg.map(q => q.e) : A.list;
  let from = { x: h.x, y: h.y - HERO_R };
  if (main) { const u = norm(main.x - h.x, main.y - h.y); from = { x: h.x + u.x * HERO_R * 1.3, y: h.y + u.y * HERO_R * 1.3 }; }
  const fly = (t0, t1, b, arc) => {
    if (t < t0 || t > t1) return null;
    const p = (t - t0) / (t1 - t0);
    return { x: from.x + (b.x - from.x) * p, y: from.y + (b.y - from.y) * p - Math.sin(p * Math.PI) * (arc || 0), p, a: Math.atan2(b.y - from.y, b.x - from.x) };
  };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  switch (A.style) {
    case 'dash': {
      if (t > 0.12 && t < an.hit[0] + 0.05) {
        const u = norm(main.x - h.x, main.y - h.y), sd = { x: -u.y, y: u.x };
        ctx.lineWidth = 5; ctx.strokeStyle = hexA(col, 0.55);
        for (let i = -2; i <= 2; i++) {
          const ox = sd.x * i * 26, oy = sd.y * i * 26, k = 0.5 + 0.25 * ((i + 2) % 3);
          ctx.beginPath(); ctx.moveTo(main.x - u.x * 300 * k + ox, main.y - u.y * 300 * k + oy); ctx.lineTo(main.x - u.x * 70 + ox, main.y - u.y * 70 + oy); ctx.stroke();
        }
      }
      break;
    }
    case 'slash': case 'blades': {
      an.hit.forEach((ht, j) => {
        const b = A.style === 'slash' ? main : (A.tg[j] ? A.tg[j].e : main);
        const q = fly(ht - 0.26, ht, b, A.style === 'slash' ? 0 : 40 * (j - 1));
        if (q) crescent(q.x, q.y, q.a, 36, col);
      });
      break;
    }
    case 'shards': {
      an.hit.forEach((ht, j) => {
        const q = fly(ht - 0.24, ht, { x: main.x + (j - 1) * 14, y: main.y }, 80);
        if (q) rock(q.x, q.y, 22, '#b9a58a', q.p * 9 + j);
      });
      break;
    }
    case 'spike': {
      const g = easeOut((t - (an.hit[0] - 0.12)) / 0.14) * clamp((A.dur - t) / 0.3, 0, 1);
      if (g > 0) spikes(main, g, col, 5);
      break;
    }
    case 'gust': {
      const g = easeOut((t - 0.22) / 0.2), fade = clamp((A.dur - 0.15 - t) / 0.3, 0, 1);
      if (g > 0 && fade > 0) {
        const pts = [from].concat(tgs.map(e => ({ x: e.x, y: e.y })));
        if (pts.length === 2) { const u = norm(main.x - from.x, main.y - from.y); pts.push({ x: main.x + u.x * 260, y: main.y + u.y * 260 }); }
        ctx.globalAlpha = fade;
        ctx.lineWidth = 46 * g; ctx.strokeStyle = hexA(col, 0.3); strokePath(pts, g);
        ctx.lineWidth = 12 * g; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; strokePath(pts, g);
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'vines': {
      const g = easeOut((t - 0.25) / 0.3);
      if (g > 0) tgs.forEach((e, k) => vines(e, g, col, k));
      break;
    }
    case 'burst': {
      const q = fly(0.22, an.hit[0], main, 90);
      if (q) { circlePath(q.x, q.y, 13); ctx.fillStyle = col; ctx.fill(); }
      const p = (t - an.hit[0]) / 0.4;
      if (p > 0 && p < 1) { ctx.globalAlpha = 1 - p; star(main.x, main.y, 40 + 130 * easeOut(p), 14, col); ctx.globalAlpha = 1; }
      break;
    }
    case 'slam': {
      if (t < an.peak) {
        const g = easeOut(t / an.peak);
        ctx.beginPath(); ctx.ellipse(main.x, main.y + main.r * 0.9, 80 * g, 24 * g, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,' + 0.4 * g + ')'; ctx.fill();
      }
      break;
    }
    case 'crack': {
      const p = easeOut((t - an.cut) / 0.4), fade = clamp((A.dur - t) / 0.4, 0, 1);
      if (p > 0 && A.u.pts.length > 1) {
        ctx.globalAlpha = fade;
        ctx.lineWidth = 26; ctx.strokeStyle = 'rgba(255,179,92,0.35)'; strokePath(A.u.pts, p);
        ctx.lineWidth = 12; ctx.strokeStyle = '#2a1a10'; strokePath(A.u.pts, p);
        ctx.lineWidth = 4; ctx.strokeStyle = '#ffb35c'; strokePath(A.u.pts, p);
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'tornado': {
      const g = easeOut((t - an.cut) / 0.3) * clamp((A.dur - t) / 0.35, 0, 1);
      if (g > 0) { const c = actFocus(A); whirl(c.x, c.y - 30, 1 + 2.2 * g, col, now); }
      break;
    }
    case 'chain': {
      const p = easeOut((t - an.cut) / 0.25);
      if (p > 0 && tgs.length > 1) chainLine(tgs, col, p);
      tgs.forEach((e, i) => {
        const g = easeOut((t - (an.hit[0] + i * an.step) + 0.1) / 0.14) * clamp((A.dur - t) / 0.3, 0, 1);
        if (g > 0) spikes(e, g, col, 7);
      });
      break;
    }
  }
  if (A.kind === 'ult' && !A.list.length && t > an.cut) outlined('沒打到', W / 2, (ARENA.t + ARENA.b) / 2, 40, '#f3ead8');
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}
function crescent(x, y, a, r, col) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.beginPath(); ctx.arc(0, 0, r, -1.2, 1.2); ctx.arc(-r * 0.45, 0, r * 0.95, 1.05, -1.05, true); ctx.closePath();
  ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.stroke();
  ctx.restore();
}
function rock(x, y, r, col, rot) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = rot + i * Math.PI / 3, k = i % 2 ? 0.8 : 1; ctx.lineTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k); }
  ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
}
function spikes(e, g, col, n) {
  const base = e.y + e.r * 0.95;
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) / ((n - 1) / 2 || 1), x = e.x + off * e.r * 0.9, hgt = e.r * 1.5 * g * (1 - Math.abs(off) * 0.35);
    ctx.beginPath(); ctx.moveTo(x - 11, base); ctx.lineTo(x, base - hgt); ctx.lineTo(x + 11, base); ctx.closePath();
    ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
  }
}
function vines(e, g, col, k) {
  ctx.lineWidth = 7; ctx.strokeStyle = col;
  for (let v = 0; v < 3; v++) {
    ctx.beginPath();
    for (let s = 0; s <= g + 1e-9; s += 0.04) {
      const y = e.y + e.r - s * e.r * 2.1, x = e.x + Math.sin(s * 9 + v * 2.1 + k) * e.r * 0.95;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
function star(x, y, R, n, col) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, r = i % 2 ? R * 0.45 : R; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath(); ctx.fillStyle = hexA(col, 0.55); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = col; ctx.stroke();
}
function actFocus(A) {
  const es = A.kind === 'move' ? (A.tg || []).map(q => q.e) : (A.list || (A.target ? [A.target] : []));
  if (!es.length) return { x: W / 2, y: (ARENA.t + ARENA.b) / 2 };
  return { x: es.reduce((s, e) => s + e.x, 0) / es.length, y: es.reduce((s, e) => s + e.y, 0) / es.length };
}
// The camera leans in on the target; the shake, the punch on each hit and any zoom ride on top of it
// (the HUD stays still because it is drawn outside this camera).
function actCam() {
  const A = G.act;
  if (!A) return null;
  let f = actFocus(A);
  let z = 1 + (A.kind === 'ult' ? 0.2 : 0.14) * easeInOut(Math.min(A.t / 0.25, (A.dur - A.t) / 0.25));
  try {
    const H = FX.act[A.style];
    if (H && H.cam) { const c = H.cam(A, A._fx, z, f); if (c) { if (c.z) z = c.z; if (c.x != null) f = { x: c.x, y: c.y }; } }
    const o = FX.cam();
    z *= o.z;
    if (Math.abs(1 - z) < 0.004) z = 1.004;
    const k = 1 / (1 - z);                            // moving the zoom centre by o/(1-z) moves the picture by o
    return { x: f.x + o.x * k, y: f.y + o.y * k, z };
  } catch (e) { return { x: f.x, y: f.y, z }; }
}
function enemyLift(e) {
  const A = G.act;
  if (!A) return 0;
  const H = FX.act && FX.act[A.style];
  if (H && H.lift) { try { return H.lift(A, e) || 0; } catch (err) { return 0; } }
  if (A.style !== 'tornado' || !A.list || !A.list.includes(e)) return 0;
  const t = A.t - A.anim.cut;
  if (t <= 0) return 0;
  return 70 * easeOut(t / 0.3) * clamp((A.dur - A.t) / 0.3, 0, 1) + Math.sin(A.t * 14 + e.slot) * 8;
}
// Screen layers (dim, bars, speed lines), the move's name plate or the ultimate's title card, then flashes.
function drawCutIn() {
  try { FX.drawScreenUnder(ctx); } catch (e) { console.error('[FX.screen]', e); }
  const A = G.act;
  if (A) {
    try { if (A.kind === 'ult') FX.ultCard(A); else FX.namePlate(A); }
    catch (e) { console.error('[FX.cutIn]', e); }
  }
  try { FX.drawScreenOver(ctx); } catch (e) { console.error('[FX.flash]', e); }
}

// ===========================================================================================================
(function () {
const T = FX.tex, E = FX.emit, tint = FX.tint, R = FX.rand, TAU = Math.PI * 2;
const eo = FX.ease.out, ein = FX.ease.in, eio = FX.ease.inOut, cl = FX.ease.clamp, back = FX.ease.back, lerp = FX.ease.lerp;
const INK = '#2a2620', PAPER = '#eee5d0';
let lastA = null;

// ---- small drawing helpers -------------------------------------------------------------------------------
function sprite(g, img, x, y, s, a, rot) {
  g.globalAlpha = a; if (rot) { g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(img, -s / 2, -s / 2, s, s); g.restore(); } else g.drawImage(img, x - s / 2, y - s / 2, s, s);
}
function add(g, fn) { g.save(); g.globalCompositeOperation = 'lighter'; fn(); g.restore(); }
// a tapered light trail through points (tail first); width grows toward the head
function taper(g, pts, w, col, a) {
  if (pts.length < 2) return;
  for (const [k, c, al] of [[1, col, 0.45], [0.35, '#ffffff', 0.85]]) {
    const L = [], Rr = [];
    for (let i = 0; i < pts.length; i++) {
      const n = pts[Math.min(i + 1, pts.length - 1)], b = pts[Math.max(i - 1, 0)];
      const dx = n.x - b.x, dy = n.y - b.y, d = Math.hypot(dx, dy) || 1, hw = (i / (pts.length - 1)) * w * k / 2;
      L.push(pts[i].x - dy / d * hw, pts[i].y + dx / d * hw); Rr.push(pts[i].x + dy / d * hw, pts[i].y - dx / d * hw);
    }
    g.beginPath(); g.moveTo(L[0], L[1]);
    for (let i = 2; i < L.length; i += 2) g.lineTo(L[i], L[i + 1]);
    for (let i = Rr.length - 2; i >= 0; i -= 2) g.lineTo(Rr[i], Rr[i + 1]);
    g.closePath(); g.globalAlpha = a * al; g.fillStyle = c; g.fill();
  }
  g.globalAlpha = 1;
}
// where something thrown from the hero is at time t (null outside [t0, t1]); `bend` curves it sideways
function flyAt(S, t0, t1, b, arc, t, bend) {
  if (t < t0 || t > t1) return null;
  const p = (t - t0) / (t1 - t0), f = S.from, dx = b.x - f.x, dy = b.y - f.y, d = Math.hypot(dx, dy) || 1;
  const s = Math.sin(p * Math.PI);
  return { x: f.x + dx * p - dy / d * s * (bend || 0), y: f.y + dy * p + dx / d * s * (bend || 0) - s * (arc || 0), p, a: Math.atan2(dy, dx) };
}
function trailOf(S, t0, t1, b, arc, t, bend, n, step) {
  const pts = [];
  for (let k = n; k >= 0; k--) { const q = flyAt(S, t0, t1, b, arc, Math.max(t0, t - k * step), bend); if (q) pts.push(q); }
  return pts;
}
function glowCrescent(g, x, y, a, r, col, al) {
  add(g, () => {
    sprite(g, tint(T.glow, col), x, y, r * 4, 0.7 * al);
    g.translate(x, y); g.rotate(a); g.globalAlpha = al;
    g.beginPath(); g.arc(0, 0, r, -1.25, 1.25); g.arc(-r * 0.5, 0, r * 1.02, 1.05, -1.05, true); g.closePath();
    g.fillStyle = col; g.fill();
    g.beginPath(); g.arc(0, 0, r * 0.96, -1.0, 1.0); g.arc(-r * 0.2, 0, r * 0.92, 0.95, -0.95, true); g.closePath();
    g.fillStyle = '#ffffff'; g.fill();
  });
}
function stone(g, x, y, r, rot, glowCol, heat) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.beginPath();
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, k = [1, 0.78, 0.95, 0.72, 1, 0.84, 0.9][i]; g.lineTo(Math.cos(a) * r * k, Math.sin(a) * r * k); }
  g.closePath();
  const gr = g.createLinearGradient(0, -r, 0, r); gr.addColorStop(0, '#cdbb9c'); gr.addColorStop(1, '#6e604c');
  g.fillStyle = gr; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(20,14,8,0.6)'; g.stroke();
  if (heat > 0) {
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = heat; g.lineWidth = 3; g.strokeStyle = glowCol; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-r * 0.5, -r * 0.2); g.lineTo(-r * 0.05, r * 0.1); g.lineTo(r * 0.45, -r * 0.3); g.moveTo(-r * 0.05, r * 0.1); g.lineTo(r * 0.1, r * 0.55); g.stroke();
  }
  g.restore();
}
// thorns bursting out of the ground: dark base, coloured tips, a light edge
function thorns(g, cx, base, width, height, col, n, seed) {
  if (height <= 1) return;
  for (let i = 0; i < n; i++) {
    const off = n === 1 ? 0 : (i - (n - 1) / 2) / ((n - 1) / 2), x = cx + off * width * 0.5 + Math.sin(seed + i * 7.3) * 6;
    const hgt = height * (1 - Math.abs(off) * 0.4) * (0.85 + 0.15 * Math.sin(seed * 3 + i)), lean = off * 0.25 + Math.sin(seed + i) * 0.08, w = 13 + 5 * (1 - Math.abs(off));
    const tx = x + Math.sin(lean) * hgt, ty = base - Math.cos(lean) * hgt;
    const gr = g.createLinearGradient(x, base, tx, ty); gr.addColorStop(0, '#26331c'); gr.addColorStop(0.55, FX.dark(col, 0.25)); gr.addColorStop(1, FX.light(col, 0.35));
    g.beginPath(); g.moveTo(x - w, base); g.quadraticCurveTo(x - w * 0.3 + (tx - x) * 0.5, base + (ty - base) * 0.55, tx, ty); g.quadraticCurveTo(x + w * 0.3 + (tx - x) * 0.5, base + (ty - base) * 0.55, x + w, base); g.closePath();
    g.fillStyle = gr; g.fill(); g.lineWidth = 2.5; g.strokeStyle = 'rgba(10,16,8,0.55)'; g.stroke();
    g.beginPath(); g.moveTo(x - w * 0.2, base - 4); g.quadraticCurveTo(x + (tx - x) * 0.5 - w * 0.05, base + (ty - base) * 0.5, tx, ty);
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,240,0.55)'; g.stroke();
  }
}
// a tornado funnel: stacked rings of wind turning, wider at the top
function funnel(g, x, y, hgt, col, t, s) {
  add(g, () => {
    sprite(g, tint(T.glow, col), x, y - hgt * 0.45, hgt * 1.6 * s, 0.5 * s);
    g.lineCap = 'round';
    const N = 9;
    for (let k = 0; k < N; k++) {
      const v = k / (N - 1), yy = y - v * hgt * s, rx = (26 + v * v * 140 + v * 30) * s, ry = rx * 0.28, sp = t * (11 - v * 4) + k * 1.7;
      for (let j = 0; j < 2; j++) {
        g.globalAlpha = (0.85 - v * 0.3) * s; g.lineWidth = (13 - v * 5) * s; g.strokeStyle = j ? '#ffffff' : col;
        if (j) { g.globalAlpha *= 0.6; g.lineWidth *= 0.35; }
        g.beginPath(); g.ellipse(x + Math.sin(t * 3 + v * 3) * 10 * v, yy, rx, ry, 0, sp, sp + 2.4); g.stroke();
      }
    }
  });
}
function fistPt(A, S) {
  const h = G.hero;
  if (h && h.fl && h.fr) return { x: (h.fl.x + h.fr.x) / 2, y: (h.fl.y + h.fr.y) / 2 };
  return S.from;
}
function lungePos() {
  const h = G.hero, lg = typeof heroLunge === 'function' ? heroLunge() : null;
  return lg ? { x: h.x + lg.dx, y: h.y + lg.dy, s: lg.s } : { x: h.x, y: h.y, s: 1 };
}
const groundY = e => e.y + e.r * 0.92;

// ---- the act's own record --------------------------------------------------------------------------------
function handler(A) {
  const own = FX.act[A.style];
  if (own && !own._bridge && (own.hit || own.start)) return own;          // a kit registered its own (simple) entry with hits
  return FX.acts[A.style] || (A.anim && A.anim.fx && FX.acts[A.anim.fx]) || (A.kind === 'ult' ? GENERIC_ULT : GENERIC);
}
function actState(A) {
  if (A._fx) return A._fx;
  const h = G.hero, tgs = A.kind === 'move' ? (A.tg || []).map(q => q.e) : (A.list || (A.target ? [A.target] : []));
  const main = A.target || tgs[0] || null;
  const col = FX.norm(A.kind === 'move' ? A.m.color : A.U.color);
  const S = A._fx = { col, hot: FX.light(col, 0.5), main, tgs, hits: 0, flags: {}, deadPrev: new Set(G.enemies.filter(e => e.dead)),
    strikes: (A.strikes || []).filter(s => s && s.e).map((s, i) => ({ t: s.t, e: s.e, dmg: s.dmg, i, done: false })) };
  S.n = S.strikes.length;
  S.from = { x: h.x, y: h.y - HERO_R };
  if (main) { const u = norm(main.x - h.x, main.y - h.y); S.from = { x: h.x + u.x * HERO_R * 1.3, y: h.y + u.y * HERO_R * 1.3 }; }
  S.ang = main ? Math.atan2(main.y - S.from.y, main.x - S.from.x) : -Math.PI / 4;
  S.focus = actFocus(A);
  lastA = A;
  DD.bus.emit('fx:act', { kind: A.kind, style: A.style, tier: A.tier, member: G.party && G.party[G.active] });
  if (A.kind === 'ult') ultOpen(A, S);
  const H = handler(A);
  if (H.start) H.start(A, S);
  return S;
}
// whose own mark a move's blow carries (FX.sig in fx.js): the member's kit id, when there is one; an ultimate keeps its own show
// (the basic always; another move only when the mark lists its tier: sig.tiers, e.g. 老鍾's 我處理 is a jab too)
function hitSigOf(A) {
  if (!A || A.kind === 'ult') return null;
  const P = A.P || (A.member && A.member.P), id = P && (P.id || P.kit), f = id && FX.sig && FX.sig[id];
  if (typeof f !== 'function') return null;
  return (f.tiers || [0]).includes(A.tier || 0) ? id : null;
}
// strikes the engine has landed since last time (it removes them from A.strikes; we kept a copy)
function fireHits(A, S) {
  for (const s of S.strikes) {
    if (s.done || s.t > A.t) continue;
    s.done = true;
    if (S.deadPrev.has(s.e)) continue;              // it was already down: the engine skipped this one
    S.hits++;
    const e = s.e, last = S.strikes.every(q => q.done), lift = enemyLift(e);
    const I = { e, x: e.x, y: e.y - lift - e.r * 0.15, ang: Math.atan2(e.y - S.from.y, e.x - S.from.x), i: s.i, n: S.n, first: S.hits === 1, last, big: !!A.anim.big, k: S.hits - 1 };
    const H = handler(A);
    // every FX.impact this blow makes: a move keeps its light inside its target (e.r×1.2), and carries the member's
    // own mark of the hit (FX.sig[id]) instead of the shared white star; an ultimate keeps its full size
    FX._hitCap = A.kind === 'ult' ? 0 : Math.max(40, (e.r || 60) * 1.2);
    FX._hitSig = hitSigOf(A); FX._sigDone = false;
    try { (H.hit || GENERIC.hit)(A, S, I); } catch (err) { console.error('[FX.hit ' + A.style + ']', err); FX.impact(I.x, I.y, { power: 0.5, color: S.col, target: e }); }
    const own = (A.kind === 'ult' ? A.U : A.m) || null;                       // 招式資料自己加的一點東西：onHit(A, S, I)
    if (own && typeof own.onHit === 'function') { try { own.onHit(A, S, I); } catch (err) { console.error('[onHit ' + A.style + ']', err); } }
    if (FX._hitSig && !FX._sigDone) {                                         // a hit that made no impact: the mark anyway
      try { FX.sig[FX._hitSig](I.x, I.y, I.big ? 0.8 : 0.5, I.ang, S.col, { target: e }, FX._hitCap); } catch (err) { console.error('[FX.sig]', err); }
    }
    FX._hitCap = 0; FX._hitSig = null; FX._sigDone = false;
    DD.bus.emit('fx:strike', { member: G.party && G.party[G.active], enemy: e, style: A.style, big: I.big, ult: A.kind === 'ult', first: I.first, last });
    if (A.kind === 'ult') { if (I.first) DD.sfx('ult_impact'); if (last) finisher(A, S, I); }
    else if (last && G.enemies.every(q => q.dead)) koFinisher(A, S, I);
  }
}
// every frame from tickFx (before the engine moves the act on): hits landed last frame, darkness, the ultimate's opening
FX.watchAct = function () {
  const A = G.act;
  if (lastA && lastA !== A && lastA._fx) { const S = lastA._fx; fireHits(lastA, S); }   // an act that ended before it was drawn
  if (!A) { lastA = null; return; }
  const S = actState(A);
  fireHits(A, S);
  levels(A, S);
  S.deadPrev = new Set(G.enemies.filter(e => e.dead));
};
FX.drawAct = function (A) {
  FX.ensure();
  const S = actState(A);
  fireHits(A, S);
  levels(A, S);
  const H = handler(A);
  ctx.save();
  if (H.draw) H.draw(A, ctx, A.t, S);
  ctx.restore();
  if (A.kind === 'ult' && A.list && !A.list.length && A.anim.cut && A.t > A.anim.cut && !A.U.noDmg) outlined('沒打到', W / 2, (ARENA.t + ARENA.b) / 2, 40, '#f3ead8');
  return true;
};
// how dark, how framed: set every frame from the act's own clock
function levels(A, S) {
  const t = A.t, d = A.dur, L = FX.level;
  if (A.kind === 'ult') {
    const cut = A.anim.cut, out = cl((d - t) / 0.35);
    FX.actScale = t < cut ? 0.72 : 1;
    L.bars = 0.085 * Math.min(cl(t / 0.15), out);
    L.dim = t < cut ? 0 : 0.5 * out; L.desat = t < cut ? 0 : 0.4 * out; L.vig = t < cut ? 0 : 0.45 * out; L.dimAll = 0;
  } else {
    const k = eio(Math.min(cl(t / 0.18), cl((d - t) / 0.25))), big = A.anim.big;
    FX.actScale = 1;
    L.dim = (big ? 0.42 : 0.28) * k; L.desat = (big ? 0.25 : 0.12) * k; L.vig = (big ? 0.35 : 0.18) * k; L.bars = big ? 0.04 * k : 0; L.dimAll = 0;
  }
}
// the last blow of an ultimate: time almost stops, the screen goes negative for two frames, everything rings
function finisher(A, S, I) {
  if (softUlt(A)) return pushFinisher(A, S, I);
  FX.slowmo(0.28, 0.34);
  FX.impactFrame(2);
  FX.flash({ mode: 'add', color: S.hot, a: 0.4, dur: 0.16 });
  FX.shake(0.75, I.ang); FX.punch(0.09);
  FX.sheet('impact', I.x, I.y, { color: S.col, size: 440, dur: 0.55, u0: 0.15 });
  FX.ring(I.x, I.y, 30, 420, { color: S.col, dur: 0.55 });
  FX.ring(I.x, groundY(I.e), 40, 520, { color: S.hot, thin: true, dur: 0.7, sq: 0.34, delay: 0.05 });
  for (const e of (A.list || S.tgs)) FX.dust(e.x, groundY(e), 3, { r: e.r, size: e.r * 1.8, v: 90, delay: 0.15, color: '#6f675c' });
  FX.preset('motes', I.x, I.y, { color: S.hot, n: 16, r: 120, up: 0.6, life: 1.4, spreadT: 0.6 });
}
// An ultimate that does no damage (晴哥 排後面 pushes the whole row back on the action bar): no blast of light over the
// row. Each of them is shoved back a step (the engine's e.kb leans the sprite away; its 'push' event draws the small
// back-arrows, fx.js pushBack), a puff of dust at the feet; the beat stays (a short slow-motion), the screen stays readable.
function softUlt(A) {
  const U = A.U || {};
  return (U.noDmg || U.dmg === 0) && !(A.dealt > 0) && !A.qBoom;
}
function pushFinisher(A, S, I) {
  FX.slowmo(0.4, 0.22);
  FX.shake(0.25, 0); FX.punch(0.03);
  const h = G.hero;
  for (const e of (A.list || S.tgs || [])) {
    if (!e || e.dead) continue;
    e.kb = Math.max(e.kb || 0, 1);
    const dir = Math.sign(e.x - h.x) || 1;
    FX.dust(e.x, groundY(e), 2, { r: e.r, size: e.r * 1.2, v: 120, angle: dir > 0 ? 0 : Math.PI });
  }
}
function koFinisher(A, S, I) {             // a move that clears the field: a short slow-motion beat
  FX.slowmo(0.35, 0.26);
  FX.flash({ mode: 'add', color: S.hot, a: 0.22, dur: 0.12 });
  FX.ring(I.x, I.y, 20, 300, { color: S.col, dur: 0.45 });
}
// the ultimate's opening: power gathers in the fists while the title card plays, a white flash hands over to the scene
function ultOpen(A, S) {
  const cut = A.anim.cut, f = fistPt(A, S);
  FX.seq([
    [0, () => FX.preset('charge', f.x, f.y, { color: S.col, dur: 0.5, r: 80, n: 18, release: false })],
    [0.1, () => { DD.sfx('ult_cut'); FX.shake(0.22, 0); }],
    [cut - 0.07, () => { FX.flash({ mode: 'add', color: '#ffffff', a: 0.7, dur: 0.18 }); FX.punch(0.06); }],
    [cut, () => { FX.speedLines({ x: S.focus.x, y: S.focus.y, a: 0.4, dur: 0.45, color: S.hot }); }],
  ], { clock: () => (G.act === A ? A.t : null) });
}

// ---- the moves ---------------------------------------------------------------------------------------------
const ACT = {};
// 石拳 dash: knuckles light up, the body rushes in with speed lines, a blunt hit and stone chips
ACT.dash = {
  start(A, S) {
    if (!S.main) return;
    const f = fistPt(A, S);
    FX.preset('charge', f.x, f.y, { color: S.col, dur: 0.16, r: 36, n: 8, release: false });
    FX.speedLines({ mode: 'linear', angle: S.ang, x: S.main.x, y: S.main.y, a: 0.32, dur: 0.34, delay: 0.12, color: S.hot });
    FX.trail(() => { if (G.act !== A || A.t > A.anim.hit[0] + 0.06) return null; const p = lungePos(); return { x: p.x, y: p.y }; }, { width: 90, color: S.col, life: 0.14, a: 0.7 });
  },
  draw(A, g, t, S) {
    const ht = A.anim.hit[0];
    if (t > ht - 0.12 && t < ht + 0.02) {          // a glint on the knuckles just before contact
      const p = lungePos(), k = cl((t - (ht - 0.12)) / 0.12);
      add(g, () => sprite(g, tint(T.flare, S.hot), p.x + Math.cos(S.ang) * HERO_R * p.s, p.y + Math.sin(S.ang) * HERO_R * p.s - 10, 60 + 120 * k, 0.9, S.ang + t * 6));
    }
  },
  hit(A, S, I) {
    FX.preset('punch', I.x, I.y, { color: S.col, angle: I.ang, power: 0.62, target: I.e, debris: '#b9a58a' });
    FX.dust(I.x, groundY(I.e), 3, { r: I.e.r, size: I.e.r * 1.4, v: 110, angle: I.ang });
  },
};
// 風刃 slash: wind gathers, a glowing crescent flies with a trail, the arc tears through
ACT.slash = {
  start(A, S) { FX.preset('charge', S.from.x, S.from.y, { color: S.col, dur: 0.22, r: 46, n: 10, release: false }); },
  draw(A, g, t, S) {
    if (!S.main) return;
    const ht = A.anim.hit[0], t0 = ht - 0.24;
    const q = flyAt(S, t0, ht, S.main, 0, t, 34);
    if (q) {
      add(g, () => taper(g, trailOf(S, t0, ht, S.main, 0, t, 34, 6, 0.02), 46, S.col, 0.9));
      glowCrescent(g, q.x, q.y, q.a, 38, S.col, 1);
    }
  },
  hit(A, S, I) {
    FX.preset('slash', I.x, I.y, { color: S.col, angle: I.ang, r: I.e.r, target: I.e, power: 0.5 });
    FX.sparks(I.x, I.y, 8, S.hot, { angle: I.ang, spread: 0.5, v: 900, life: 0.25, grav: 0, stretch: 0.07 });
  },
};
// 三連風 blades: three crescents curve in one after another, each cut alternates direction
ACT.blades = {
  start(A, S) { FX.preset('charge', S.from.x, S.from.y, { color: S.col, dur: 0.26, r: 50, n: 12, release: false }); },
  draw(A, g, t, S) {
    if (!S.main) return;
    A.anim.hit.forEach((ht, j) => {
      const b = A.tg && A.tg[j] ? A.tg[j].e : S.main, t0 = ht - 0.26, bend = 70 * (j - 1) + 20;
      const q = flyAt(S, t0, ht, b, 0, t, bend);
      if (!q) return;
      add(g, () => taper(g, trailOf(S, t0, ht, b, 0, t, bend, 5, 0.022), 34, S.col, 0.85));
      glowCrescent(g, q.x, q.y, q.a + (j - 1) * 0.3, 30, S.col, 1);
    });
  },
  hit(A, S, I) {
    FX.preset('slash', I.x, I.y, { color: S.col, angle: I.ang + (I.k % 2 ? 0.5 : -0.5), r: I.e.r * 0.9, target: I.e, power: I.last ? 0.55 : 0.36, flip: I.k % 2 === 1 });
  },
};
// 碎石 shards: three stones rise and hover by the hero, then are hurled one by one
ACT.shards = {
  draw(A, g, t, S) {
    if (!S.main) return;
    A.anim.hit.forEach((ht, j) => {
      const t0 = ht - 0.24, b = { x: S.main.x + (j - 1) * 16, y: S.main.y };
      const rise = eo(cl((t - j * 0.05) / 0.2));
      if (t < t0) {                                   // hovering, glowing cracks warming up
        if (rise <= 0) return;
        const x = S.from.x + (j - 1) * 64, y = S.from.y - 30 - 50 * rise + Math.sin(t * 9 + j) * 6;
        add(g, () => sprite(g, tint(T.glow, S.col), x, y, 90, 0.35 * rise));
        stone(g, x, y, 22, t * 2 + j, S.col, rise * 0.7);
        if (Math.random() < 0.3 * FX.q) E({ img: tint(T.dot, S.col), x: x + R(-14, 14), y: y + 16, vy: 80, life: 0.3, size: 4, size1: 1 });
        return;
      }
      const s0 = { x: S.from.x + (j - 1) * 64, y: S.from.y - 80 };
      const q = flyAtFrom(s0, t0, ht, b, 70, t);
      if (!q) return;
      const tr = []; for (let k = 5; k >= 0; k--) { const z = flyAtFrom(s0, t0, ht, b, 70, Math.max(t0, t - k * 0.02)); if (z) tr.push(z); }
      add(g, () => taper(g, tr, 30, S.col, 0.6));
      stone(g, q.x, q.y, 22, q.p * 9 + j, S.col, 1);
    });
  },
  hit(A, S, I) {
    FX.impact(I.x, I.y, { power: I.last ? 0.58 : 0.4, angle: I.ang, color: S.col, target: I.e });
    FX.chips(I.x, I.y, I.last ? 10 : 6, '#b9a58a', { angle: I.ang - 0.6, spread: 2, v: 480 });
    if (I.last) FX.dust(I.x, groundY(I.e), 3, { r: I.e.r, size: I.e.r * 1.4 });
  },
};
function flyAtFrom(f, t0, t1, b, arc, t) {
  if (t < t0 || t > t1) return null;
  const p = (t - t0) / (t1 - t0);
  return { x: f.x + (b.x - f.x) * p, y: f.y + (b.y - f.y) * p - Math.sin(p * Math.PI) * arc, p, a: Math.atan2(b.y - f.y, b.x - f.x) };
}
// 棘刺 spike: the ground under the target glows and trembles, thorns burst straight up
ACT.spike = {
  start(A, S) { const e = S.main; if (e) FX.decal('glow', e.x, groundY(e), { r: e.r * 1.5, color: S.col, life: 0.75, delay: 0.16 }); },
  draw(A, g, t, S) {
    const e = S.main, ht = A.anim.hit[0];
    if (!e) return;
    if (t > 0.2 && t < ht && Math.random() < 0.5 * FX.q) E({ img: tint(T.chip[0], '#7a6a52'), x: e.x + R(-e.r, e.r), y: groundY(e), vy: -R(80, 200), grav: 900, life: 0.3, size: 7, layer: 'normal', fin: 0 });
    const up = eo(cl((t - (ht - 0.05)) / 0.08)), down = cl((A.dur - 0.1 - t) / 0.28);
    if (up > 0 && down > 0) thorns(g, e.x, groundY(e), e.r * 1.9, e.r * 1.75 * up * (0.4 + 0.6 * down), S.col, 5, e.slot || 1);
  },
  hit(A, S, I) {
    FX.impact(I.x, I.y, { power: 0.52, angle: -Math.PI / 2, color: S.col, target: I.e, spread: 1.4 });
    FX.chips(I.x, groundY(I.e), 7, '#7a6a52', { angle: -Math.PI / 2, spread: 1.8, v: 560 });
    FX.ring(I.x, groundY(I.e), 20, I.e.r * 2.2, { color: S.col, thin: true, dur: 0.3, sq: 0.32 });
  },
};
// 穿風 gust: a gale tears in a straight line through the target and on to the one behind
ACT.gust = {
  start(A, S) {
    FX.preset('charge', S.from.x, S.from.y, { color: S.col, dur: 0.22, r: 50, n: 10, release: false });
    if (S.main) FX.speedLines({ mode: 'linear', angle: S.ang, x: S.main.x, y: S.main.y, a: 0.3, dur: 0.4, delay: 0.22, color: S.hot });
  },
  pts(A, S) {
    const pts = [S.from].concat(S.tgs.map(e => ({ x: e.x, y: e.y })));
    if (pts.length === 2) { const u = norm(S.main.x - S.from.x, S.main.y - S.from.y); pts.push({ x: S.main.x + u.x * 300, y: S.main.y + u.y * 300 }); }
    return pts;
  },
  draw(A, g, t, S) {
    const gr = eo((t - 0.22) / 0.18), fade = cl((A.dur - 0.12 - t) / 0.3);
    if (gr <= 0 || fade <= 0 || !S.main) return;
    const pts = this.pts(A, S);
    FX.ribbon(g, pts, gr, 54 * (0.6 + 0.4 * fade), S.col, 0.85 * fade);
    if (t < (A.anim.hit[1] || A.anim.hit[0]) + 0.15 && Math.random() < 0.9 * FX.q) {   // streaks riding the gale
      const i = Math.floor(Math.random() * (pts.length - 1)), a = pts[i], b = pts[i + 1], u = Math.random() * gr;
      const an = Math.atan2(b.y - a.y, b.x - a.x);
      E({ img: tint(T.spark, Math.random() < 0.5 ? S.col : '#ffffff'), x: a.x + (b.x - a.x) * u + R(-20, 20), y: a.y + (b.y - a.y) * u + R(-20, 20), vx: Math.cos(an) * 1300, vy: Math.sin(an) * 1300, life: 0.16, size: 6, size1: 2, stretch: 0.05, asp: 1.5 });
    }
  },
  hit(A, S, I) { FX.impact(I.x, I.y, { power: I.e === S.main ? 0.5 : 0.36, angle: I.ang, color: S.col, target: I.e, spread: 0.7 }); },
};
// 纏藤 vines: seeds glow at their feet, vines climb and wrap, squeeze on the hit, then wither
ACT.vines = {
  start(A, S) { for (const e of S.tgs) FX.decal('glow', e.x, groundY(e), { r: e.r * 1.4, color: S.col, life: 0.9, delay: 0.12 }); },
  draw(A, g, t, S) {
    const ht = A.anim.hit[0], gr = eo((t - 0.22) / 0.3), sq = t > ht ? Math.max(0, 1 - (t - ht) / 0.12) : 0, wither = cl((A.dur - 0.05 - t) / 0.3);
    if (gr <= 0 || wither <= 0) return;
    g.lineCap = 'round'; g.lineJoin = 'round';
    S.tgs.forEach((e, k) => {
      for (let v = 0; v < 3; v++) {
        const pts = [];
        for (let s = 0; s <= gr + 1e-9; s += 0.04) {
          const amp = e.r * (0.95 - 0.25 * (t > ht ? 1 : 0) - 0.15 * sq);
          pts.push({ x: e.x + Math.sin(s * 9 + v * 2.1 + k) * amp, y: e.y + e.r - s * e.r * 2.1 });
        }
        if (pts.length < 2) continue;
        g.globalAlpha = wither;
        g.lineWidth = 11; g.strokeStyle = '#24331a'; poly(g, pts);
        g.lineWidth = 6; g.strokeStyle = S.col; poly(g, pts);
        g.lineWidth = 2; g.strokeStyle = 'rgba(240,255,220,0.6)'; poly(g, pts);
        for (let i = 3; i < pts.length; i += 5) {    // leaves along the vine
          const p = pts[i], a = (i * 1.7 + v) % TAU;
          g.save(); g.translate(p.x, p.y); g.rotate(a); g.fillStyle = FX.light(S.col, 0.15); g.beginPath(); g.ellipse(9, 0, 10, 4.5, 0, 0, TAU); g.fill(); g.restore();
        }
      }
    });
    g.globalAlpha = 1;
  },
  hit(A, S, I) {
    FX.impact(I.x, I.y, { power: 0.45, angle: -Math.PI / 2, color: S.col, target: I.e, spread: 3 });
    for (let i = 0; i < FX.n(8); i++) { const a = Math.random() * TAU, v = R(150, 380); E({ img: tint(T.leaf, i % 2 ? S.col : FX.light(S.col, 0.3)), x: I.x, y: I.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, grav: 500, drag: 2, life: R(0.6, 0.9), size: R(14, 22), rot: Math.random() * 6, vr: R(-8, 8), layer: 'normal', fin: 0 }); }
  },
};
function poly(g, pts) { g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y); g.stroke(); }
// 棘爆 burst: a seed is lobbed, its landing spot glows, then it explodes into thorns
ACT.burst = {
  start(A, S) {
    FX.preset('charge', S.from.x, S.from.y, { color: S.col, dur: 0.22, r: 50, n: 12, release: false });
    if (S.main) FX.decal('glow', S.main.x, groundY(S.main), { r: S.main.r * 1.8, color: S.col, life: 0.5, delay: 0.38 });
  },
  draw(A, g, t, S) {
    if (!S.main) return;
    const ht = A.anim.hit[0], t0 = A.kind === 'ult' ? (A.anim.cut || 0) + 0.02 : 0.22;
    const q = flyAt(S, t0, ht, S.main, 110, t, 0);
    if (q) {
      add(g, () => { taper(g, trailOf(S, t0, ht, S.main, 110, t, 0, 7, 0.022), 26, S.col, 0.8); sprite(g, tint(T.glow, S.col), q.x, q.y, 80, 0.9); });
      g.beginPath(); g.arc(q.x, q.y, 12, 0, TAU); g.fillStyle = '#3a4a26'; g.fill();
      add(g, () => { g.globalAlpha = 0.6 + 0.4 * Math.sin(t * 50); g.beginPath(); g.arc(q.x, q.y, 7, 0, TAU); g.fillStyle = S.hot; g.fill(); });
    }
    const p = (t - ht) / 0.42;
    if (p > 0 && p < 1) {                            // the thorn star, slamming open
      const e = S.main;
      thorns(g, e.x, groundY(e), e.r * 2.8, e.r * 2.1 * eo(p / 0.25) * (1 - ein(cl((p - 0.6) / 0.4))), S.col, 7, 3.1);
    }
  },
  hit(A, S, I) {
    FX.impact(I.x, I.y, { power: 0.86, angle: -Math.PI / 2, color: S.col, target: I.e, spread: 3 });
    for (let i = 0; i < FX.n(14); i++) { const a = i / 14 * TAU + R(-0.1, 0.1), v = R(500, 900); E({ img: tint(T.shard, i % 2 ? S.col : S.hot), x: I.x, y: I.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 5, life: R(0.3, 0.45), size: R(18, 28), rot: a + Math.PI / 2, fin: 0 }); }
    FX.dust(I.x, groundY(I.e), 4, { r: I.e.r * 1.4, size: I.e.r * 1.8, v: 140 });
  },
};
// 崩山 slam: a warning ring under the landing, the hero drops from the sky, the ground breaks
ACT.slam = {
  start(A, S) { if (S.main) FX.speedLines({ mode: 'linear', angle: Math.PI / 2, x: S.main.x, y: S.main.y, a: 0.3, dur: 0.25, delay: A.anim.peak - 0.22, color: S.hot }); },
  draw(A, g, t, S) {
    const e = S.main, pk = A.anim.peak || 0.5;
    if (!e) return;
    if (t < pk + 0.02) {
      const k = eo(t / pk);
      g.beginPath(); g.ellipse(e.x, groundY(e), 95 * k, 28 * k, 0, 0, TAU); g.fillStyle = 'rgba(0,0,0,' + 0.45 * k + ')'; g.fill();
      add(g, () => { g.globalAlpha = 0.3 + 0.5 * k; g.lineWidth = 4; g.strokeStyle = S.col; g.beginPath(); g.ellipse(e.x, groundY(e), 150 - 50 * k, (150 - 50 * k) * 0.3, 0, 0, TAU); g.stroke(); });
    }
  },
  hit(A, S, I) {
    const e = I.e, gy = groundY(e);
    FX.impact(I.x, I.y, { power: 1, angle: Math.PI / 2, color: S.col, target: e, spread: 3, frame: true });
    FX.decal('crack', e.x, gy, { r: 180, color: S.col, life: 1.4, n: 7, w: 10 });
    FX.decal('scorch', e.x, gy, { r: 120, life: 1.4 });
    FX.ring(e.x, gy, 30, 330, { color: S.col, dur: 0.45, sq: 0.32 });
    FX.ring(e.x, gy, 30, 480, { color: S.hot, thin: true, dur: 0.6, sq: 0.32, delay: 0.06 });
    FX.chips(e.x, gy, 18, '#a89478', { angle: -Math.PI / 2, spread: 2.6, v: 700, size: 15 });
    FX.dust(e.x, gy, 6, { r: e.r * 1.8, size: e.r * 2, v: 220 });
    FX.punch(0.06);
  },
};

// ---- the ultimates -----------------------------------------------------------------------------------------
// 地裂 crack: the drawn line lights up, splits open, light pours up out of it, a pillar under each enemy
ACT.crack = {
  draw(A, g, t, S) {
    const cut = A.anim.cut, pts = A.u && A.u.pts;
    if (t < cut || !pts || pts.length < 2) return;
    const p = eo((t - cut) / 0.3), fade = cl((A.dur - t) / 0.4), open = eo((t - cut - 0.12) / 0.3);
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.globalAlpha = fade;
    g.lineWidth = 8 + 18 * open; g.strokeStyle = '#140b06'; strokePathOn(g, pts, p);
    g.globalAlpha = 1;
    FX.ribbon(g, pts, p, 10 + 16 * open, S.col, fade);
    if (t < A.dur - 0.3) {
      FX.shake(0.012);
      if (Math.random() < 0.8 * FX.q) {
        const q = pointOn(pts, Math.random() * p);
        E({ img: tint(T.spark, Math.random() < 0.6 ? S.col : '#ffffff'), x: q.x, y: q.y, vx: R(-30, 30), vy: -R(500, 900), life: R(0.2, 0.35), size: R(6, 10), size1: 2, stretch: 0.05, asp: 1.5 });
      }
      if (Math.random() < 0.3 * FX.q) { const q = pointOn(pts, Math.random() * p); FX.chips(q.x, q.y, 1, '#8a7860', { v: 380, spread: 1 }); }
    }
    for (const e of S.tgs) {                          // light pillars from the hit until the end
      const k = S.pill && S.pill.get(e); if (k == null) continue;
      const u = (t - k) / 0.5; if (u < 0 || u > 1) continue;
      add(g, () => {
        const w = e.r * (1.3 - 0.6 * u), h = 520;
        const gr = g.createLinearGradient(0, groundY(e) - h, 0, groundY(e));
        gr.addColorStop(0, FX.rgba(S.col, 0)); gr.addColorStop(0.7, FX.rgba(S.col, 0.55 * (1 - u))); gr.addColorStop(1, FX.rgba('#ffffff', 0.8 * (1 - u)));
        g.fillStyle = gr; g.fillRect(e.x - w / 2, groundY(e) - h, w, h);
      });
    }
  },
  hit(A, S, I) {
    (S.pill || (S.pill = new Map())).set(I.e, A.t);
    FX.impact(I.x, I.y, { power: I.last ? 0.95 : 0.78, angle: -Math.PI / 2, color: S.col, target: I.e, spread: 2.2 });
    FX.decal('crack', I.e.x, groundY(I.e), { r: 140, color: S.col, life: 1.2, n: 6 });
    FX.chips(I.e.x, groundY(I.e), 10, '#a89478', { angle: -Math.PI / 2, spread: 1.6, v: 700 });
  },
};
function strokePathOn(g, pts, share) {
  let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let left = total * share; g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length && left > 0; i++) { const a = pts[i - 1], b = pts[i], s = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = Math.min(1, left / s); g.lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k); left -= s; }
  g.stroke();
}
function pointOn(pts, share) {
  let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let left = total * share;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], s = Math.hypot(b.x - a.x, b.y - a.y) || 1; if (left <= s) return { x: a.x + (b.x - a.x) * left / s, y: a.y + (b.y - a.y) * left / s }; left -= s; }
  return pts[pts.length - 1];
}
// 旋風 tornado: a funnel of wind grows over them, lifts them, cuts them three times
ACT.tornado = {
  draw(A, g, t, S) {
    const cut = A.anim.cut; if (t < cut) return;
    const c = S.focus, s = eo((t - cut) / 0.3) * cl((A.dur - t) / 0.35);
    if (s <= 0) return;
    funnel(g, c.x, c.y + 60, 380, S.col, t, s);
    if (Math.random() < 1.2 * FX.q * s) {
      const a = Math.random() * TAU, r = R(60, 200);
      E({ img: tint(Math.random() < 0.5 ? T.spark : T.leaf, Math.random() < 0.6 ? S.col : '#ffffff'), x: c.x + Math.cos(a) * r, y: c.y + 40, life: R(0.5, 0.8), size: R(8, 14), size1: 4, stretch: 0.01, fin: 0.05,
        orb: { cx: c.x, cy: c.y + 40, a, r, w: R(7, 10), dr: 40, rise: -R(220, 380), sq: 0.3 } });
    }
    if (!S.flags.ground && t > cut) { S.flags.ground = 1; FX.dust(c.x, c.y + 70, 6, { r: 160, size: 160, v: 200 }); FX.ring(c.x, c.y + 70, 40, 360, { color: S.col, thin: true, dur: 0.6, sq: 0.3 }); }
  },
  lift(A, e) {
    if (!A.list || !A.list.includes(e)) return 0;
    const t = A.t - A.anim.cut;
    if (t <= 0) return 0;
    return 90 * eo(t / 0.3) * cl((A.dur - A.t) / 0.3) + Math.sin(A.t * 14 + (e.slot || 0)) * 10;
  },
  hit(A, S, I) {
    FX.impact(I.x, I.y, { power: I.last ? 0.9 : 0.5, angle: R(0, TAU), color: S.col, target: I.e, spread: 3 });
    FX.arc(I.x, I.y, { angle: R(0, TAU), r: I.e.r * 1.2, color: S.hot, dur: 0.2, flip: Math.random() < 0.5 });
  },
};
// 萬棘 chain: a thorny chain threads them together, then thorns erupt from each in turn
ACT.chain = {
  draw(A, g, t, S) {
    const cut = A.anim.cut; if (t < cut) return;
    const tg = A.list || S.tgs, p = eo((t - cut) / 0.25), fade = cl((A.dur - t) / 0.3);
    if (tg.length > 1 && fade > 0 && !S.flags.broken) {
      const pts = tg.map(e => ({ x: e.x, y: e.y - enemyLift(e) }));
      g.globalAlpha = fade; g.lineCap = 'round'; g.lineWidth = 12; g.strokeStyle = '#26331c'; strokePathOn(g, pts, p); g.globalAlpha = 1;
      FX.ribbon(g, pts, p, 12, S.col, fade);
      for (let s = 0.03; s < p; s += 0.045) {        // barbs along the chain
        const a = pointOn(pts, s), b = pointOn(pts, Math.min(1, s + 0.01)), an = Math.atan2(b.y - a.y, b.x - a.x) + (Math.floor(s * 100) % 2 ? 1 : -1) * 1.1;
        g.globalAlpha = fade; g.fillStyle = FX.light(S.col, 0.2);
        g.beginPath(); g.moveTo(a.x + Math.cos(an + 1.57) * 4, a.y + Math.sin(an + 1.57) * 4); g.lineTo(a.x + Math.cos(an) * 16, a.y + Math.sin(an) * 16); g.lineTo(a.x - Math.cos(an + 1.57) * 4, a.y - Math.sin(an + 1.57) * 4); g.fill();
      }
      g.globalAlpha = 1;
    }
    tg.forEach((e, i) => {
      const k = eo((t - (A.anim.hit[0] + i * (A.anim.step || 0)) + 0.08) / 0.12) * fade;
      if (k > 0) thorns(g, e.x, groundY(e), e.r * 2.2, e.r * 2 * k, S.col, 7, i + 1);
    });
  },
  hit(A, S, I) {
    FX.impact(I.x, I.y, { power: I.last ? 0.95 : 0.7, angle: -Math.PI / 2, color: S.col, target: I.e, spread: 2.4 });
    FX.chips(I.x, groundY(I.e), 8, '#5b6b40', { angle: -Math.PI / 2, v: 520 });
    const tg = A.list || S.tgs;
    if (I.last && tg.length > 1) {                   // the chain shatters into light
      S.flags.broken = 1;
      const pts = tg.map(e => ({ x: e.x, y: e.y }));
      for (let i = 0; i < FX.n(22); i++) { const q = pointOn(pts, Math.random()), a = Math.random() * TAU, v = R(150, 450); E({ img: tint(T.shard, i % 2 ? S.col : S.hot), x: q.x, y: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 600, drag: 2, life: R(0.4, 0.7), size: R(10, 18), rot: Math.random() * 6, vr: R(-10, 10), fin: 0 }); }
    }
  },
};

// ---- anything without its own entry (new characters' anims) ------------------------------------------------
const GENERIC = {
  start(A, S) { FX.preset('charge', S.from.x, S.from.y, { color: S.col, dur: 0.2, r: 46, n: 10, release: false }); },
  draw(A, g, t, S) {
    if (A.anim.lunge > 0.3 || !S.main) return;
    for (const s of S.strikes) {
      const t0 = Math.max(0.12, s.t - 0.22), q = flyAt(S, t0, s.t, s.e, 30, t, 0);
      if (!q) continue;
      add(g, () => { taper(g, trailOf(S, t0, s.t, s.e, 30, t, 0, 6, 0.02), 30, S.col, 0.8); sprite(g, tint(T.glow, S.col), q.x, q.y, 90, 0.9); sprite(g, T.core, q.x, q.y, 26, 1); });
    }
  },
  hit(A, S, I) { FX.impact(I.x, I.y, { power: I.big ? 0.85 : 0.48, angle: I.ang, color: S.col, target: I.e }); },
};
const GENERIC_ULT = {
  start(A, S) { for (const e of S.tgs) FX.decal('glow', e.x, groundY(e), { r: e.r * 1.6, color: S.col, life: 1.6, delay: A.anim.cut || 0.8 }); },
  draw(A, g, t, S) {
    const cut = A.anim.cut || 0; if (t < cut) return;
    if (Math.random() < 0.6 * FX.q) for (const e of S.tgs) if (!e.dead || Math.random() < 0.3) E({ img: tint(T.spark, S.col), x: e.x + R(-e.r, e.r), y: groundY(e), vy: -R(300, 600), life: 0.3, size: 7, size1: 2, stretch: 0.04 });
  },
  hit(A, S, I) { FX.impact(I.x, I.y, { power: I.last ? 0.95 : 0.78, angle: I.ang, color: S.col, target: I.e }); },
};
FX.actGeneric = GENERIC; FX.actGenericUlt = GENERIC_ULT;
FX.acts = FX.acts || {};
// the engine-facing entry: draws through FX.drawAct (which picks the full handler, also for anims that borrow this style)
FX.defAct = function (style, h) {
  FX.acts[style] = h;
  FX.act[style] = { _bridge: true, draw(A) { return FX.drawAct(A); }, lift: h.lift ? (A, e) => h.lift(A, e) : undefined };
};
for (const k in ACT) if (!FX.acts[k]) FX.defAct(k, ACT[k]);

// ---- the move's name plate: a strip of tape in the member's colour ------------------------------------------
function tapePath(g, x, y, w, h, tooth) {
  const n = Math.max(3, Math.round(h / tooth)), th = h / n;
  g.beginPath(); g.moveTo(x, y);
  g.lineTo(x + w, y);
  for (let i = 0; i < n; i++) { g.lineTo(x + w - tooth * 0.6, y + th * (i + 0.5)); g.lineTo(x + w, y + th * (i + 1)); }
  g.lineTo(x, y + h);
  for (let i = n - 1; i >= 0; i--) { g.lineTo(x + tooth * 0.6, y + th * (i + 0.5)); g.lineTo(x, y + th * i); }
  g.closePath();
}
FX.tapePath = tapePath;
FX.namePlate = function (A) {
  const t = A.t, D = Math.min(1.0, A.dur - 0.05);
  if (t > D) return;
  const P = A.P, m = A.m, C = L.cut, g = ctx;
  const tier = ['普攻', '技能一', '技能二'][A.tier] || '';
  g.save();
  g.font = '900 40px ' + FX.serif;
  const nw = g.measureText(m.name).width, w = Math.max(260, nw + 156), h = 80;
  const inK = back(cl(t / 0.24)), outK = t > D - 0.18 ? eo((t - (D - 0.18)) / 0.18) : 0;
  const cx = C.x - w / 2 + 6 + (1 - inK) * (w + 80) + outK * 30, cy = C.y - outK * 10;
  g.globalAlpha = 1 - outK;
  g.translate(cx, cy); g.rotate(-0.035);
  g.fillStyle = 'rgba(0,0,0,0.35)'; tapePath(g, -w / 2 + 5, -h / 2 + 6, w, h, 10); g.fill();
  g.fillStyle = FX.rgba(P.color, 0.9); tapePath(g, -w / 2, -h / 2, w, h, 10); g.fill();
  const sh = g.createLinearGradient(0, -h / 2, 0, h / 2);       // the sheen of tape
  sh.addColorStop(0, 'rgba(255,255,255,0.22)'); sh.addColorStop(0.45, 'rgba(255,255,255,0.04)'); sh.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = sh; tapePath(g, -w / 2, -h / 2, w, h, 10); g.fill();
  const bx = -w / 2 + 50;
  g.beginPath(); g.arc(bx, 0, 27, 0, TAU); g.fillStyle = INK; g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 30px ' + FX.serif; g.fillStyle = PAPER; g.fillText(P.glyph || '', bx, 2);
  g.textAlign = 'left';
  g.font = '700 22px ' + FX.serif; g.fillStyle = FX.rgba(INK, 0.72); g.fillText(tier, bx + 40, -19);
  g.font = '900 40px ' + FX.serif; g.fillStyle = INK; g.fillText(m.name, bx + 40, 15);
  if (t < 0.3) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = (1 - t / 0.3) * 0.5; g.fillStyle = '#ffffff'; tapePath(g, -w / 2, -h / 2, w, h, 10); g.fill(); }
  g.restore();
};

// ---- the ultimate's title card: a strip of film negative slides in, the member's photo develops on it ---------
FX.ultCard = function (A) {
  const t = A.t, cut = A.anim.cut || 0.8, P = A.P, U = A.U, g = ctx;
  if (t > cut + 0.02) return;
  const col = FX.norm(P.color), ucol = FX.norm(U.color);
  const bgA = Math.min(1, t / 0.08) * cl((cut - t) / 0.1);
  g.save();
  g.globalAlpha = bgA; FX.fillScreen(g, 'rgba(5,6,8,0.7)'); g.globalAlpha = 1;   // the whole window (tall phones too)
  const cy = H * (LAND ? 0.48 : 0.43), bh = LAND ? H * 0.42 : H * 0.26, sw = Math.hypot(W, H) * 1.3;
  const slideIn = (1 - eo(t / 0.2)) * W * 1.25, slideOut = t > cut - 0.1 ? -ein((t - (cut - 0.1)) / 0.1) * W * 1.4 : 0;
  g.translate(W / 2 + slideIn + slideOut, cy); g.rotate(-0.07);
  // the film: dark base, the member's colour in the emulsion, sprocket holes running
  g.fillStyle = '#120d09'; g.fillRect(-sw / 2, -bh / 2, sw, bh);
  const em = g.createLinearGradient(-sw / 2, 0, sw / 2, 0);
  em.addColorStop(0, FX.rgba(FX.dark(col, 0.75), 1)); em.addColorStop(0.45, FX.rgba(FX.dark(col, 0.4), 1)); em.addColorStop(1, FX.rgba(FX.dark(col, 0.8), 1));
  const hole = 26, ih = bh - hole * 2 - 8;
  g.fillStyle = em; g.fillRect(-sw / 2, -ih / 2, sw, ih);
  const run = t * 260;
  g.fillStyle = 'rgba(233,221,184,0.8)';
  for (let x = -sw / 2 - (run % 40); x < sw / 2; x += 40) {
    FX.rrect(g, x, -bh / 2 + 8, 20, 14, 3); g.fill();
    FX.rrect(g, x, bh / 2 - 22, 20, 14, 3); g.fill();
  }
  const fw = ih * 1.18, fx = -W * (LAND ? 0.2 : 0.24);
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 6;              // frame borders between pictures
  for (let x = fx - fw / 2 - fw * 3 - (run * 0.5 % fw); x < sw / 2; x += fw) { g.beginPath(); g.moveTo(x, -ih / 2); g.lineTo(x, ih / 2); g.stroke(); }
  // the photo in the frame: a negative that develops into the member's mark
  const dv = eo(cl((t - 0.14) / 0.36));
  g.save();
  g.beginPath(); g.rect(fx - fw / 2 + 6, -ih / 2 + 4, fw - 12, ih - 8); g.clip();
  g.fillStyle = FX.mix('#e6d6b4', FX.dark(col, 0.55), dv); g.fillRect(fx - fw / 2, -ih / 2, fw, ih);
  const gs = ih * 0.78;
  if (dv > 0.02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = dv; g.drawImage(tint(T.glow, col), fx - gs, -gs, gs * 2, gs * 2); g.globalCompositeOperation = 'source-over'; }
  g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 ' + Math.round(gs * 0.82) + 'px ' + FX.serif;
  g.fillStyle = FX.mix(INK, FX.light(col, 0.55), dv); g.fillText(P.glyph || '', fx, gs * 0.04);
  if (t > 0.2 && t < 0.62) {                          // a light leak sweeping across while it develops
    const k = (t - 0.2) / 0.42, lx = fx - fw / 2 + fw * 1.4 * k - fw * 0.2;
    const lg = g.createLinearGradient(lx - 60, 0, lx + 60, 0);
    lg.addColorStop(0, 'rgba(255,200,140,0)'); lg.addColorStop(0.5, 'rgba(255,220,170,0.5)'); lg.addColorStop(1, 'rgba(255,200,140,0)');
    g.globalCompositeOperation = 'lighter'; g.fillStyle = lg; g.fillRect(lx - 60, -ih / 2, 120, ih); g.globalCompositeOperation = 'source-over';
  }
  g.restore();
  // scratches on the film
  g.globalAlpha = 0.18; g.fillStyle = '#f3ead8';
  for (let i = 0; i < 4; i++) { const x = ((Math.sin(Math.floor(t * 24) * 12.9898 + i * 78.233) * 43758.5453) % 1) * sw * 0.5; g.fillRect(x, -ih / 2, 1.5, ih); }
  g.globalAlpha = 1;
  // the name: big serif, letters close in
  const tx = W * (LAND ? 0.14 : 0.16), avail = W * (LAND ? 0.44 : 0.5), name = U.name || '', n = Math.max(1, name.length);
  const fs = Math.round(Math.min(LAND ? 132 : 104, avail / (n * 1.12)));
  const sp = lerp(0.9, 0.1, eo(cl((t - 0.16) / 0.34))) * fs, na = cl((t - 0.12) / 0.12);
  g.font = '900 ' + fs + 'px ' + FX.serif; g.textAlign = 'center'; g.textBaseline = 'middle';
  const total = n * fs + (n - 1) * sp;
  g.globalAlpha = na;
  g.shadowColor = ucol; g.shadowBlur = 26;
  for (let i = 0; i < n; i++) { const x = tx - total / 2 + fs / 2 + i * (fs + sp); g.fillStyle = '#fff8ea'; g.fillText(name[i], x, fs * 0.06); }
  g.shadowBlur = 0;
  g.fillStyle = ucol; g.fillRect(tx - total / 2, fs * 0.62, total * eo(cl((t - 0.2) / 0.3)), 4);
  g.font = '700 26px ' + FX.serif; g.fillStyle = 'rgba(238,229,208,0.85)';
  g.fillText('大　招', tx, -fs * 0.72);
  g.globalAlpha = 1;
  // a strip of tape with the member's name, stuck on the corner of the frame
  const tk = back(cl((t - 0.24) / 0.2));
  if (tk > 0) {
    g.save();
    g.translate(fx + fw * 0.28, ih / 2 - 6); g.rotate(-0.08); g.scale(tk, tk);
    g.font = '900 30px ' + FX.serif;
    const tw = g.measureText(P.name).width + 48;
    g.fillStyle = FX.rgba(col, 0.9); tapePath(g, -tw / 2, -22, tw, 44, 9); g.fill();
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(P.name, 0, 2);
    g.restore();
  }
  // burning out into white at the end
  if (t > cut - 0.16) {
    const k = cl((t - (cut - 0.16)) / 0.12);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = k * 0.9;
    const s = fw * (1 + 3 * k); g.drawImage(T.glow, fx - s / 2, -s / 2, s, s);
  }
  g.restore();
};
})();
