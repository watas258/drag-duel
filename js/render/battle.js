'use strict';
function drawBoard() {
  const tl = G.battle && G.battle.tl;
  if (tl) btBackdropView(tl); else { const V = btView(); ctx.fillStyle = '#18221c'; ctx.fillRect(V.x, V.y, V.w, V.h); }
  rr(ARENA.l, ARENA.t, ARENA.r - ARENA.l, ARENA.b - ARENA.t, 18);
  ctx.fillStyle = tl ? tl.arena : '#21302a'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = tl ? hexA(tl.edge, 0.7) : '#3d5447'; ctx.stroke();
}
// The fight's backdrop over the whole window, not just the 720×1280 frame: a tall phone shows more above and below,
// and those bands should be the same place, not flat colour (the story pages do the same, story.js storyK3).
function btBackdropView(tl) {
  const V = btView();
  if (Math.abs(V.x) < 1 && Math.abs(V.y) < 1 && Math.abs(V.w - W) < 1 && Math.abs(V.h - H) < 1) { drawBackdrop(tl); return; }
  ctx.save(); ctx.translate(V.x, V.y); drawBackdrop(tl, ctx, V.w, V.h); ctx.restore();
}
function drawEnemies() {
  const list = G.enemies.slice().sort((a, b) => a.y - b.y);   // the farther ones first
  for (const e of list) drawEnemy(e);
  btDrawShellBreaks(performance.now());
}
// Is this enemy caught by the ultimate being dragged (linked, swept, pressed …)?
function btUltMark(e, u) {
  const Mo = DD.ultModes[u.kind];
  if (Mo && Mo.mark) return !!btCall(Mo.mark, e, u);
  return u.linked.includes(e) || u.caught.includes(e) || u.target === e;
}
function drawEnemy(e) {
  const D = G.def, now = performance.now();
  let a = 1;
  if (e.dead) { a = Math.max(0, 1 - e.deathT / 0.45); if (a <= 0) return; }
  let x = e.x, y = e.y;
  if (e.lunge) {
    const u = norm(G.hero.x - x, G.hero.y - y);
    x += u.x * 110 * e.lunge; y += u.y * 110 * e.lunge;
    // a big one lunging at the hero must not land on the status bars: it stops above them
    if (x - e.r - 12 < PANEL.x + PANEL.w + 6) { const lim = btHudTop() - e.r * 1.08 - 16; if (y > lim) y = Math.max(Math.min(e.y, y), lim); }
  }
  if (e.kb > 0) { const u = norm(x - G.hero.x, y - G.hero.y); x += u.x * 28 * e.kb; y += u.y * 28 * e.kb; }
  y -= btActLift(e);
  ctx.globalAlpha = a;
  const mine = D && D.a.e === e;
  if (mine) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 70);
    circlePath(x, y, e.r + 12 + (D.phase === 'tele' ? 10 * e.tele : 0));
    ctx.lineWidth = 6; ctx.strokeStyle = (D.charge ? 'rgba(240,122,42,' : 'rgba(255,90,70,') + (0.35 + 0.5 * pulse) + ')'; ctx.stroke();
    if (D.charge && D.phase === 'tele') {        // a charge: rings closing in on it
      for (let i = 0; i < 3; i++) {
        const p = ((now / 700 + i / 3) % 1), r = e.r + 90 * (1 - p);
        circlePath(x, y, r); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(240,122,42,' + (0.7 * p) + ')'; ctx.stroke();
      }
    }
  }
  if (G.ult && btUltMark(e, G.ult)) {             // caught by the ultimate being dragged
    ctx.lineWidth = 5; ctx.strokeStyle = G.ult.U.color;
    for (let i = 0; i < 10; i++) {
      const an = i * Math.PI / 5 + now / 600;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(an) * (e.r + 6), y + Math.sin(an) * (e.r + 6));
      ctx.lineTo(x + Math.cos(an) * (e.r + 24), y + Math.sin(an) * (e.r + 24)); ctx.stroke();
    }
  }
  if (e.T.draw) btCall(e.T.draw, ctx, e, x, y, now);
  else if (e.T.object) btDrawObject(e, x, y, now);
  else {
    ctx.beginPath(); ctx.ellipse(x, y, e.r * 0.92, e.r * 1.08, 0, 0, Math.PI * 2);
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.T.color; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke();
    if (e.T.boss) drawBossDeco(e, x, y);
    if (e.T.boss !== 'zero' && !e.T.noEyes) {
      ctx.fillStyle = '#1a1410';
      circlePath(x - e.r * 0.36, y + e.r * 0.2, e.r * 0.1); ctx.fill();
      circlePath(x + e.r * 0.2, y + e.r * 0.24, e.r * 0.1); ctx.fill();
    }
  }
  if (e.shield > 0 && !e.dead) btDrawFoeShell(e, x, y, now);
  if (!e.dead) { btDrawFoeMarks(e, x, y, now); btDrawFoeHead(e, x, y, now); }
  const N = btFoeName(e, x, y);
  if (mine && D.phase === 'tele') {               // what it is about to do, under it (or up on it, off the status bars)
    const act = D.a.act, tag = D.charge ? '　蓄力' : D.all ? '　全體' : '', s = act.name + tag + '！';
    ctx.font = '900 30px ' + FONT;
    const w = ctx.measureText(s).width;
    let ty = N.y + 4;
    if (btOnHud({ x: x - w / 2 - 6, y: ty - 19, w: w + 12, h: 38 })) ty = Math.min(ty, btHudTop() - 24);
    outlined(s, x, ty, 30, D.charge ? '#F07A2A' : '#ff8b6b');
  } else if (e.lunge > 0.05) { /* mid-lunge: no name (it would ride over the bars) */ }
  else if (N.up) outlined(N.s, x, N.y, 24, 'rgba(243,234,216,0.95)');
  else text(N.s, x, N.y, 24, 'rgba(243,234,216,0.9)');
  ctx.globalAlpha = 1;
}
// ---- what must not be covered: the status bars, the line above them, the enemies' names -----------------------------
const btOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
let btTopRight = 0;                              // where the line above the bars ended last frame
function btHudRects() {
  if (!G || !PANEL) return [];
  const n = Math.max(1, G.party.length), A = btAnchorRect();
  const bot = A ? A.y + A.h : PANEL.y + n * btRowPitch() - 10;
  return [{ x: PANEL.x - 6, y: PANEL.y - 6, w: PANEL.w + 12, h: bot - PANEL.y + 12 },
    { x: PANEL.x - 6, y: PANEL.y - 42, w: Math.max(PANEL.w, btTopRight - PANEL.x) + 12, h: 40 }];
}
const btHudTop = () => PANEL.y - 42;
function btOnHud(R) { return btHudRects().some(H => btOverlap(R, H)); }
// An enemy's name and hp: under it, unless that would sit on the status bars or the line above them (portrait, four in
// the row, a big one on the left); then up on its own body, outlined. The 閃擋圈 and the aim notes keep off it too.
function btFoeName(e, x, y) {
  if (x == null) { x = e.x; y = e.y; }
  const s = e.T.name + ' ' + Math.max(0, Math.ceil(e.hp));
  ctx.font = '700 24px ' + FONT;
  const w = ctx.measureText(s).width;
  let ny = y + e.r * 1.08 + 26, up = false;
  if (btOnHud({ x: x - w / 2 - 6, y: ny - 16, w: w + 12, h: 32 })) { ny = Math.max(y - e.r * 0.2, btHudTop() - 20); up = true; }
  return { s, x, y: ny, w, up, rect: { x: x - w / 2 - 6, y: ny - 16, w: w + 12, h: 32 } };
}
// Marks a kit puts on an enemy (ui.foeMark(e, m) → { color, avatar }): 蜜姊's reticle on the one her refused heal will hit.
function btDrawFoeMarks(e, x, y, now) {
  if (G.act || G.state === 'clear' || G.state === 'over') return;
  for (const m of G.party) {
    if (m.dead || !m.P.ui.foeMark) continue;
    const k = btCall(m.P.ui.foeMark, e, m);
    if (!k) continue;
    const r = e.r + 12, sp = now / 900;
    ctx.lineWidth = 3; ctx.strokeStyle = k.color || hexA(m.P.color, 0.85);
    for (let i = 0; i < 4; i++) { const a = sp + i * Math.PI / 2; ctx.beginPath(); ctx.arc(x, y, r, a - 0.22, a + 0.22); ctx.stroke(); }
    if (k.avatar !== false) btAvatar(m.P, x + r * 0.8, y + r * 0.8, 11, false);
  }
}
// '#rrggbb' a → b by k (0–1).
function btMix(a, b, k) {
  const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), f = (s) => Math.round(((p >> s) & 255) + ((((q >> s) & 255) - ((p >> s) & 255)) * k));
  return 'rgb(' + f(16) + ',' + f(8) + ',' + f(0) + ')';
}
// Something in the enemy row that is not a monster (回來的's lamp, an alarm…), when its file gives no drawing.
function btDrawObject(e, x, y, now) {
  const r = e.r, glow = 0.5 + 0.5 * Math.sin(now / 420 + e.uid);
  const g = ctx.createRadialGradient(x, y - r * 0.2, 4, x, y - r * 0.2, r * 2.2);
  g.addColorStop(0, hexA(e.T.color, 0.45 + 0.2 * glow)); g.addColorStop(1, hexA(e.T.color, 0));
  ctx.fillStyle = g; ctx.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
  rr(x - r * 0.5, y + r * 0.35, r, r * 0.5, 6); ctx.fillStyle = '#4a4036'; ctx.fill();    // a base
  ctx.beginPath(); ctx.ellipse(x, y - r * 0.1, r * 0.62, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.T.color; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke();
  circlePath(x, y - r * 0.18, r * 0.24); ctx.fillStyle = 'rgba(255,246,220,' + (0.6 + 0.4 * glow) + ')'; ctx.fill();
}
// Over an enemy's head, bottom to top: the hp bar (a kit's number at its right end), the status badges, what it does next.
function btDrawFoeHead(e, x, y, now) {
  const top = y - e.r * 1.08, bw = Math.max(88, e.r * 2), bx = x - bw / 2, by = top - 22;
  bar(bx, by, bw, 12, e.hp / e.maxHp, e.T.boss ? '#ff5a4a' : '#ff7b6b');
  if (e.shield > 0) {                            // its own shell: a bar of its own over the hp, with the number
    const col = btShellColor(e), f = Math.min(1, e.shield / Math.max(20, e.maxHp * 0.3));
    rr(bx - 2, by - 14, bw + 4, 13, 6); ctx.fillStyle = 'rgba(8,12,16,0.8)'; ctx.fill();
    rr(bx, by - 12, Math.max(9, bw * f), 9, 4.5); ctx.fillStyle = col; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.55)'; rr(bx, by - 12, Math.max(9, bw * f), 9, 4.5); ctx.stroke();
    btPopIcon('shield', bx - 14, by - 6, null);
    outlined(String(Math.ceil(e.shield)), bx - 28, by - 6, 22, col, 'right');
  }
  const ticks = [];
  for (const m of G.party) if (!m.dead && m.P.ui.barTicks) { const t = btCall(m.P.ui.barTicks, e); if (t) ticks.push(...t); }
  if (ticks.length && !e.T.object) {
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(243,234,216,0.75)';
    for (const t of ticks) { const tx = bx + bw * t; ctx.beginPath(); ctx.moveTo(tx, by - 2); ctx.lineTo(tx, by + 14); ctx.stroke(); }
  }
  const sub = e.T.ui && e.T.ui.subBar ? btCall(e.T.ui.subBar, e) : null;
  if (sub) bar(bx, by + 15, bw, 5, sub.v, sub.color || '#F2B45A');
  let cell = null, cellDead = false;              // a kit's number at the bar's end (老鍾's ledger); hers stays, grey, if she is down
  for (const m of G.party) if (!m.dead && m.P.ui.foeCell && !cell) cell = btCall(m.P.ui.foeCell, e, m);
  if (!cell) for (const m of G.party) if (m.dead && m.P.ui.foeCell && !cell) { cell = btCall(m.P.ui.foeCell, e, m); cellDead = !!cell; }
  if (!cell && e.T.ui && e.T.ui.cell) cell = btCall(e.T.ui.cell, e);
  if (cell && cell.text != null) btDrawFoeCell(e, cell, btFoeCellRect(e, x, y), now, cellDead);
  let rowY = by - 24;
  if (e.st.length) {                             // three badges at most, in the fixed order, then "+N"
    const show = e.st.slice(0, 3), more = e.st.length - show.length, size = 32, gap = 36;
    const n = show.length + (more > 0 ? 1 : 0), x0 = x - (n - 1) * gap / 2;
    show.forEach((s, k) => btDrawStatus(s, x0 + k * gap, rowY, size, 'foe'));
    if (more > 0) outlined('+' + more, x0 + show.length * gap, rowY, 22, '#f3ead8');
    rowY -= 38;
  }
  // what it does next: a charge first, then the taunt that is on it
  const iy = rowY + 6;
  if (e.charged) btIntent('charge', x, iy, now);
  else if (e.shadow) btIntent('shadow', x, iy, now);
  else if (e.taunt && e.taunt.m && !e.taunt.m.dead) btAvatar(e.taunt.m.P, x, iy, 17, true);
}
// An enemy's shell (回來的's 光殼, any foe's shield): a pale plate in front of it, and it shatters when it breaks
// (btHitFoe sets e.shellBreak).
function btShellColor(e) { return e.T.shellColor || (e.T.boss ? '#FFD892' : '#9fd0ff'); }
function btDrawFoeShell(e, x, y, now) {
  const col = btShellColor(e), pl = 0.5 + 0.5 * Math.sin(now / 260 + e.uid);
  ctx.save();
  ctx.beginPath(); ctx.ellipse(x, y, e.r * 1.02 + 10, e.r * 1.18 + 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = hexA(col, 0.10 + 0.06 * pl); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = hexA(col, 0.45 + 0.2 * pl); ctx.stroke();
  ctx.lineCap = 'round'; ctx.lineWidth = 9; ctx.strokeStyle = hexA(col, 0.75);   // the plate facing us
  ctx.beginPath(); ctx.ellipse(x, y, e.r * 1.02 + 10, e.r * 1.18 + 10, 0, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.ellipse(x, y, e.r * 1.02 + 6, e.r * 1.18 + 6, 0, Math.PI * 0.3, Math.PI * 0.55); ctx.stroke();
  ctx.restore();
}
function btDrawShellBreaks(now) {                 // the pieces flying off, for half a second after the shell broke
  for (const e of G.enemies) {
    if (!e.shellBreak) continue;
    const t = (now - e.shellBreak) / 520;
    if (t >= 1 || t < 0) { if (t >= 1) e.shellBreak = 0; continue; }
    const col = btShellColor(e);
    ctx.globalAlpha = 1 - t;
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.1 + 0.8 * i / 8), d = (e.r + 10) + 90 * t;
      const px = e.x + Math.cos(a) * d, py = e.y + Math.sin(a) * d * 1.1 + 60 * t * t;
      ctx.save(); ctx.translate(px, py); ctx.rotate(a + t * 6);
      ctx.beginPath(); ctx.moveTo(-9, -5); ctx.lineTo(10, -2); ctx.lineTo(-2, 8); ctx.closePath();
      ctx.fillStyle = hexA(col, 0.85); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
// Where a kit's cell sits on an enemy's head: right of the hp bar, or left of it when that would leave the screen.
function btFoeCellRect(e, x, y) {
  if (x == null) { x = e.x; y = e.y; }
  const bw = Math.max(88, e.r * 2), bx = x - bw / 2, by = y - e.r * 1.08 - 22, cw = 40;
  const right = { x: bx + bw + 4, y: by - 8, w: cw, h: 28 }, left = { x: bx - 4 - cw, y: by - 8, w: cw, h: 28 };
  if (right.x + cw > Math.min(W - 6, ARENA.r - 2)) return left;
  const bars = G.enemies.filter(q => q !== e && !q.dead).map(q => { const w = Math.max(88, q.r * 2); return { x: q.x - w / 2, y: q.y - q.r * 1.08 - 30, w, h: 28 }; });
  return bars.some(B => btOverlap(right, B)) && !bars.some(B => btOverlap(left, B)) && left.x > 6 ? left : right;   // a big one: not on its neighbour's bar
}
// foeCell(e, m) → { text, color, icon ('tally'), iconColor, glow, glowColor, bump (performance.now() of the last change), bumpColor }
function btDrawFoeCell(e, c, P, now, dead) {
  const col = dead ? '#7d817e' : c.color || '#D9E04A', fl = c.glowColor || col, mx = P.x + P.w / 2, my = P.y + P.h / 2;
  if (!dead && c.glow) {
    const pl = 0.5 + 0.5 * Math.sin(now / 260 + (e.slot || 0));
    rr(P.x - 5, P.y - 5, P.w + 10, P.h + 10, 11); ctx.fillStyle = btA(fl, 0.22 + 0.22 * pl); ctx.fill();
  }
  const age = !dead && c.bump ? (now - c.bump) / 360 : 1, k = 1 - age;
  if (age >= 0 && age < 1) { rr(P.x - 7 * k, P.y - 7 * k, P.w + 14 * k, P.h + 14 * k, 12); ctx.fillStyle = btA(fl, 0.55 * k); ctx.fill(); }
  rr(P.x, P.y, P.w, P.h, 8); ctx.fillStyle = 'rgba(14,16,20,0.92)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
  text(String(c.text), mx, my, 22, dead ? '#9a9d9a' : col);
  if (age >= 0 && age < 1) {                     // just changed: the number jumps up off it
    const a0 = ctx.globalAlpha, o = 1 - k * k;
    ctx.globalAlpha = a0 * k; outlined(String(c.text), mx, my - 30 - 18 * o, 26 + 10 * k, c.bumpColor || '#ffffff'); ctx.globalAlpha = a0;
  }
  if (c.icon) btCellIcon(c.icon, mx, P.y - 12, dead ? '#7d817e' : c.iconColor || col);
}
const btA = (col, a) => (col[0] === '#' && col.length === 7 ? hexA(col, a) : col);
// A cell's small picture: 'tally' (老鍾's clicker).
function btCellIcon(kind, x, y, col) {
  if (kind !== 'tally') return;
  ctx.save(); ctx.translate(x, y);
  rr(-11, -7, 22, 15, 4); ctx.fillStyle = 'rgba(14,16,20,0.92)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
  ctx.fillStyle = col; ctx.fillRect(-7, -3, 14, 6);
  ctx.fillStyle = 'rgba(14,16,20,0.9)'; for (let i = 0; i < 3; i++) ctx.fillRect(-5 + i * 4, -2, 2, 4);
  ctx.fillStyle = col; rr(5, -12, 5, 5, 1.5); ctx.fill();
  ctx.restore();
}
function btIntent(kind, x, y, now) {
  circlePath(x, y, 18); ctx.fillStyle = 'rgba(14,16,20,0.92)'; ctx.fill();
  if (kind === 'charge') {
    const pl = 0.5 + 0.5 * Math.sin(now / 120);
    ctx.lineWidth = 3; ctx.strokeStyle = '#F07A2A'; ctx.stroke();
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + now / 500;
      ctx.beginPath(); ctx.arc(x, y, 11, a, a + 1.4); ctx.stroke();
    }
    ctx.lineCap = 'butt';
    circlePath(x, y, 4 + 2 * pl); ctx.fillStyle = '#F6D365'; ctx.fill();
  } else {
    ctx.lineWidth = 3; ctx.strokeStyle = '#5A86E0'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 10, 0.6, Math.PI * 2 - 0.6); ctx.fillStyle = '#2a3550'; ctx.fill();
  }
}
// A member's small round face: their colour and their character.
function btAvatar(P, x, y, r, ring) {
  circlePath(x, y, r); ctx.fillStyle = P.color; ctx.fill();
  ctx.lineWidth = ring ? 3 : 2; ctx.strokeStyle = ring ? '#ffffff' : 'rgba(0,0,0,0.5)'; ctx.stroke();
  text(P.glyph, x, y + 1, Math.max(22, Math.round(r * 1.15)), '#1a1410');
}
// ---- status badges: small drawn icons, the rounds left in the corner ----
function btGlyph(kind, x, y, s) {
  const k = s / 34;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  switch (kind) {
    case 'bleed':                                // a drop
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.bezierCurveTo(5, -5, 10, 0, 10, 5); ctx.arc(0, 5, 10, 0, Math.PI, false);
      ctx.bezierCurveTo(-10, 0, -5, -5, 0, -12); ctx.closePath(); ctx.fillStyle = '#E0533F'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(-4, 4, 2.4, 4, -0.4, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
      break;
    case 'burn':                                 // a flame
      ctx.beginPath(); ctx.moveTo(0, -13); ctx.bezierCurveTo(4, -6, 11, -2, 10, 5); ctx.bezierCurveTo(9, 11, 4, 13, 0, 13);
      ctx.bezierCurveTo(-4, 13, -9, 11, -10, 5); ctx.bezierCurveTo(-11, -1, -6, -3, -4, -8); ctx.bezierCurveTo(-2, -4, -1, -7, 0, -13);
      ctx.closePath(); ctx.fillStyle = '#F07A2A'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -2); ctx.bezierCurveTo(3, 2, 6, 5, 5, 8); ctx.bezierCurveTo(4, 11, -4, 11, -5, 8); ctx.bezierCurveTo(-6, 5, -2, 3, 0, -2);
      ctx.closePath(); ctx.fillStyle = '#F6D365'; ctx.fill();
      break;
    case 'weak':                                 // a plain white ½
      text('½', 0, 1, 28, '#f3ead8');
      break;
    case 'expose':                               // a cracked guard
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(11, 0); ctx.lineTo(0, 12); ctx.lineTo(-11, 0); ctx.closePath();
      ctx.lineWidth = 3.5; ctx.strokeStyle = '#F6D365'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2, -10); ctx.lineTo(2, -3); ctx.lineTo(-2, 2); ctx.lineTo(2, 10);
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff2c8'; ctx.stroke();
      break;
    case 'slow':                                 // an hourglass
      ctx.beginPath(); ctx.moveTo(-8, -11); ctx.lineTo(8, -11); ctx.lineTo(0, 0); ctx.closePath();
      ctx.moveTo(-8, 11); ctx.lineTo(8, 11); ctx.lineTo(0, 0); ctx.closePath();
      ctx.lineWidth = 3; ctx.strokeStyle = '#8DB6D6'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5, 10); ctx.lineTo(5, 10); ctx.lineTo(0, 4); ctx.closePath(); ctx.fillStyle = '#8DB6D6'; ctx.fill();
      break;
    default: {
      const D = DD.statusKinds[kind] || {};
      text((D.name || kind).slice(0, 1), 0, 1, 24, D.color || '#f3ead8');
    }
  }
  ctx.restore();
}
function btDrawStatus(s, x, y, size, side) {
  const D = DD.statusKinds[s.kind] || {}, bad = D.bad !== false;
  rr(x - size / 2, y - size / 2, size, size, size * 0.28); ctx.fillStyle = 'rgba(14,16,22,0.92)'; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = side === 'us' && bad ? '#E0533F' : hexA(D.color || '#cccccc', 0.85); ctx.stroke();
  btGlyph(s.kind, x, y, size * 0.92);
  if (D.tick && s.turns) outlined(String(s.turns), x + size * 0.42, y + size * 0.38, 22, '#ffffff');
}
// small marks next to a number: shield taken off, damage cut, damage added
function btPopIcon(kind, x, y, n) {
  ctx.save(); ctx.translate(x, y);
  if (kind === 'shield') {
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(10, -8); ctx.lineTo(9, 2); ctx.quadraticCurveTo(6, 10, 0, 13); ctx.quadraticCurveTo(-6, 10, -9, 2); ctx.lineTo(-10, -8); ctx.closePath();
    ctx.fillStyle = '#b9d4e8'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(10,14,12,0.85)'; ctx.stroke();
  } else {
    const up = kind === 'plus';
    ctx.beginPath(); ctx.moveTo(0, up ? -11 : 11); ctx.lineTo(9, up ? 1 : -1); ctx.lineTo(-9, up ? 1 : -1); ctx.closePath();
    ctx.fillStyle = up ? '#F6D365' : '#8DB6D6'; ctx.fill();
    ctx.fillRect(-3.5, up ? 0 : -11, 7, 11);
  }
  ctx.restore();
  if (n == null) return;
  outlined(kind === 'shield' ? String(n) : (kind === 'plus' ? '+' : '-') + n + '%', x + 14, y + 1, 22, kind === 'shield' ? '#cfe3f0' : kind === 'plus' ? '#F6D365' : '#b6d2e6', 'left');
}
// ---- the little numbers and words (G.pops, made by btPop) ----
function btDrawPops(layer) {
  if (!G.pops) return;
  const rowSeen = new Map();
  for (const p of G.pops) {
    if ((p.layer || 'world') !== layer || p.delay > 0) continue;
    let x = p.x, y = p.y;
    const age = p.max - p.life, s = 1 + 0.35 * Math.max(0, 1 - age / 0.12);
    const size = Math.round(p.size * s);
    ctx.font = '900 ' + size + 'px ' + FONT;
    const w = ctx.measureText(p.text).width;
    if (p.at === 'row') {                        // just right of that member's status bar; several stack upward
      const i = G.party.indexOf(p.m);
      if (i < 0) continue;
      const R = panelRow(i), k = rowSeen.get(p.m) || 0;
      rowSeen.set(p.m, k + 1);
      // the 「點這裡開大招」 label has that place: then the words go under it, stacking down
      const lab = p.m.en >= ENERGY_MAX && !p.m.dead && (G.state === 'aim' || G.state === 'run' || canQueueUlt());
      x = R.x + R.w + 12 + w / 2 + (p.avatar ? 34 : 0); y = lab ? R.y + R.h / 2 + 34 + k * 30 : R.y + R.h / 2 - k * 32;
    }
    y += p.oy || 0;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2.5));
    let left = x - w / 2;
    if (p.avatar) { btAvatar(p.avatar, left - 20, y, 15, false); }
    outlined(p.text, x, y, size, p.color);
    if (p.icons) { let ix = left + w + 16; for (const ic of p.icons) { btPopIcon(ic.kind, ix, y, ic.n); ix += 64; } }
  }
  ctx.globalAlpha = 1;
}
// ---- the party's status bars ----
let partyDim = 1;
function drawParty() {
  const now = performance.now();
  btDrawTopLine(now);
  G.party.forEach((m, i) => btDrawRow(m, i, now));
  btDrawAnchor(now);
}
// The line above the bars: the team's shield (and who gave it), then each kit's counter (晴哥's record).
// ui.topBar(m) → { text, color, v (0–1: a bar under the words), barColor, w (the bar's least width), ticks [0–1, …],
//   preview (0–1 more, pale, ahead of v), previewColor, previewText, full (the preview fills it: the bar blinks white),
//   blink (the fill pulses), bump (performance.now() of the last change: a short flash) }. Someone knocked down keeps a grey one.
// lift: only the items with a preview, drawn again over the dimming while a hit is coming (the player sees "this fills it").
function btTopItems() {
  const out = [];
  let x = PANEL.x + 4;
  if (G.shield > 0) {
    ctx.font = '900 24px ' + FONT;
    const w = ctx.measureText('護盾 ' + G.shield).width, av = G.shieldFrom && G.shieldFrom.P ? 34 : 0;
    out.push({ shield: true, x, w });
    x += 26 + w + 10 + av;
  }
  for (const m of G.party) {
    if (!m.P.ui.topBar) continue;
    const t = btCall(m.P.ui.topBar, m);
    if (!t || !t.text) continue;
    ctx.font = '700 22px ' + FONT;
    const tw = ctx.measureText(t.text).width, bw = t.v != null ? Math.max(tw, t.w || 0) : tw;
    let pw = 0;
    if (!m.dead && t.preview > 0 && t.previewText) { ctx.font = '900 20px ' + FONT; pw = ctx.measureText(t.previewText).width + 12; }
    out.push({ m, t, x, tw, bw, dead: m.dead });
    x += bw + 22 + pw;
  }
  return { items: out, right: x };
}
function btDrawTopLine(now, lift) {
  if (!G.battle) return;
  const y = PANEL.y - 20, L0 = btTopItems();
  if (!lift) btTopRight = L0.right;
  ctx.globalAlpha = lift ? 1 : partyDim;
  for (const it of L0.items) {
    if (lift && (it.shield || it.dead || !(it.t.preview > 0))) continue;
    if (it.shield) {
      const fl = G.shieldFlash > 0 && Math.sin(now / 50) > 0;   // just changed: it blinks bright
      btPopIcon('shield', it.x + 10, y, null);
      outlined('護盾 ' + G.shield, it.x + 26, y, 24, fl ? '#ffffff' : '#cfe3f0', 'left');
      if (G.shieldFrom && G.shieldFrom.P) btAvatar(G.shieldFrom.P, it.x + 26 + it.w + 22, y, 13, false);
      continue;
    }
    btDrawTopItem(it, y, now);
  }
  ctx.globalAlpha = 1;
}
function btDrawTopItem(it, y, now) {
  const t = it.t, dead = it.dead, x = it.x + 4, col = dead ? '#8a8f8c' : t.color || '#f3ead8';
  text(t.text, x, y - 2, 22, col, 'left');
  if (t.v == null) return;
  const h = 6, by = y + 11, w = it.bw, v = clamp(t.v, 0, 1), pl = 0.5 + 0.5 * Math.sin(now / 380);
  const fill = dead ? '#6c716e' : t.barColor || (col[0] === '#' ? col : '#8fe3d0');
  rr(x, by, w, h, h / 2); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
  const pv = dead ? 0 : t.preview || 0;
  if (pv > 0) {                                  // what is coming: how far it would fill
    const v1 = clamp(v + pv, 0, 1), pc = t.previewColor || '#ffffff';
    rr(x, by, Math.max(h, w * v1), h, h / 2); ctx.fillStyle = btA(pc, t.full ? 0.4 + 0.35 * pl : 0.45); ctx.fill();
    if (t.full) { ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.4 * pl) + ')'; rr(x - 2, by - 2, w + 4, h + 4, h); ctx.stroke(); }
  }
  if (v > 0) {
    rr(x, by, Math.max(h, w * v), h, h / 2);
    ctx.fillStyle = !dead && t.blink && fill[0] === '#' ? btMix(fill, '#ffffff', 0.15 + 0.45 * pl) : fill; ctx.fill();
  }
  const age = !dead && t.bump ? (now - t.bump) / 380 : 1;
  if (age >= 0 && age < 1) { rr(x - 3, by - 3, w + 6, h + 6, h); ctx.fillStyle = btA(fill, 0.35 * (1 - age)); ctx.fill(); }
  if (t.ticks) { ctx.fillStyle = 'rgba(243,234,216,0.85)'; for (const q of t.ticks) ctx.fillRect(Math.round(x + w * q) - 1, by - 3, 2, h + 6); }
  if (pv > 0 && t.previewText) outlined(t.previewText, x + w + 8, by + 3, 20, t.full ? '#ffffff' : t.previewColor || '#f3ead8', 'left');
}
function btDrawRow(m, i, now) {
  const R = panelRow(i), cy = R.y + R.h / 2, on = i === G.active, full = m.en >= ENERGY_MAX && !m.dead, U = m.P.ui;
  ctx.globalAlpha = (m.dead ? 0.45 : 1) * partyDim;
  if (full) {                                    // ultimate ready: the status bar glows
    const pl = 0.5 + 0.5 * Math.sin(now / 160);
    rr(R.x - 5 - 3 * pl, R.y - 5 - 3 * pl, R.w + 10 + 6 * pl, R.h + 10 + 6 * pl, 18);
    ctx.fillStyle = G.pendingUlt === i ? 'rgba(143,227,208,' + (0.35 + 0.3 * pl) + ')' : 'rgba(255,211,107,' + (on ? 0.3 + 0.3 * pl : 0.22 + 0.2 * pl) + ')'; ctx.fill();
  }
  const D = G.def;
  rr(R.x, R.y, R.w, R.h, 14);
  ctx.fillStyle = on ? hexA(m.P.color, 0.3) : 'rgba(12,18,15,0.75)'; ctx.fill();
  ctx.lineWidth = on ? 4 : 2; ctx.strokeStyle = on ? m.P.color : 'rgba(243,234,216,0.25)'; ctx.stroke();
  const fr = !m.dead && U.frame ? btCall(U.frame, m, now) : null;   // a kit's own outline (蜜姊 angry: orange)
  if (fr && fr.color) {
    const a0 = ctx.globalAlpha;
    ctx.globalAlpha = a0 * (fr.a == null ? 1 : clamp(fr.a, 0, 1));
    rr(R.x - 1, R.y - 1, R.w + 2, R.h + 2, 15); ctx.lineWidth = fr.w || 3; ctx.strokeStyle = fr.color; ctx.stroke();
    ctx.globalAlpha = a0;
  }
  if (D && D.all && D.phase !== 'result' && !m.dead) {   // an attack on everyone: every bar is in it
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,110,90,' + (0.5 + 0.4 * Math.sin(now / 90)) + ')'; ctx.stroke();
  }
  if (m.flash > 0) { rr(R.x, R.y, R.w, R.h, 14); ctx.fillStyle = hexA(m.P.color, 0.35 * Math.min(1, m.flash * 2)); ctx.fill(); }
  const ax = R.x + 38, ay = cy;
  circlePath(ax, ay, 28); ctx.fillStyle = m.dead ? '#5a5a5a' : m.P.color; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
  text(m.P.glyph, ax, ay + 1, 28, '#1a1410');
  const ring = !m.dead && U.ring ? btCall(U.ring, m) : null;
  if (ring && ring.max) {                        // this member's own "ready" marks round the face
    for (let k = 0; k < ring.max; k++) {
      const a = -Math.PI * 0.75 + k * 0.42;
      circlePath(ax + Math.cos(a) * 33, ay + Math.sin(a) * 33, 6);
      ctx.fillStyle = k < ring.n ? (ring.color || '#ffd36b') : 'rgba(0,0,0,0.5)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(10,14,12,0.8)'; ctx.stroke();
    }
  }
  ctx.font = '700 24px ' + FONT;
  const nw = ctx.measureText(m.name).width;
  text(m.name, R.x + 76, cy - 22, 24, on ? '#ffffff' : 'rgba(243,234,216,0.85)', 'left');
  const tag = !m.dead && U.tag ? btCall(U.tag, m) : null;
  if (tag) {
    ctx.font = '700 22px ' + FONT;
    const tw = ctx.measureText(tag.text).width, tx = R.x + 76 + nw + 6;
    rr(tx, cy - 35, tw + 10, 26, 8); ctx.fillStyle = hexA(tag.color, 0.25); ctx.fill();
    text(tag.text, tx + 5, cy - 22, 22, tag.color, 'left');
  }
  text(m.dead ? '倒下' : String(m.hp), R.x + R.w - 8, cy + 2, 22, m.dead ? '#ff7b6b' : m.hpFlash > 0 ? '#c8f5b8' : '#f3ead8', 'right');
  const hc = !m.dead && U.hpColor ? btCall(U.hpColor, m, now) : null;   // a kit's hp colour (阿拾 low: pink, not red)
  bar(R.x + 76, cy - 4, R.w - 132, 12, m.hp / m.maxHp, m.hpFlash > 0 ? '#c8f5b8' : hc || (m.hp > m.maxHp * 0.3 ? '#8fcf7a' : '#ff7b6b'));
  const lock = !m.dead && U.energyLock ? btCall(U.energyLock, m) : false;
  const ec = !m.dead && !lock && !full && U.energyColor ? btCall(U.energyColor, m, now) : null;
  bar(R.x + 76, cy + 16, R.w - 88, 10, m.en / ENERGY_MAX, lock ? '#5f6b78' : full ? '#ffd36b' : ec || (m.enFlash > 0 ? '#a9dcff' : '#6fb7e8'));
  if (lock) { ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(243,234,216,0.35)'; rr(R.x + 76, cy + 16, R.w - 88, 10, 5); ctx.stroke(); }
  ctx.globalAlpha = (m.dead ? 0.45 : 1) * partyDim;
  if (!m.dead) {
    // bottom left under the face: the gold one (and 阿拾's heart on it); the bad ones are clipped on the row's
    // bottom-right corner, where the gold pill and the face's marks never reach
    const nx = Math.round(btNextShare(m, false) * 100), icon = U.buffIcon ? btCall(U.buffIcon, m) : null;
    if (nx > 0 || icon) btBuffPill(R.x + 3, ay + 26, nx, icon);
    const bad = m.st.filter(s => (DD.statusKinds[s.kind] || {}).bad !== false).slice(0, 2);
    bad.forEach((s, k) => btDrawStatus(s, R.x + R.w - 18 - k * 30, R.y + R.h - 1, 26, 'us'));
    if (U.row) { ctx.save(); btCall(U.row, m, ctx, R, now); ctx.restore(); }   // a kit's own small pictures (in this row's dimming)
  }
  ctx.globalAlpha = 1;
  if (full && (G.state === 'aim' || G.state === 'run' || canQueueUlt())) {
    const pend = G.pendingUlt === i;
    outlined(on && G.ultArmed ? '再點一次取消' : pend ? '下一下前插入' : '點這裡開大招', R.x + R.w + 14, cy, 26, pend ? '#8fe3d0' : '#ffd36b', 'left');
  }
}
// The gold "next move +X%" pill (with a kit's small icon on it, like 阿拾's heart); x is its left edge.
function btBuffPill(x0, y, pct, icon) {
  const label = pct > 0 ? '+' + pct + '%' : '';
  ctx.font = '900 22px ' + FONT;
  const w = (label ? ctx.measureText(label).width : 0) + (icon ? 22 : 0) + 12;
  rr(x0, y - 13, w, 26, 12); ctx.fillStyle = 'rgba(40,30,10,0.92)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#F6D365'; ctx.stroke();
  let lx = x0 + 6;
  if (icon) { btHeart(lx + 9, y, 8, icon.color || '#ff8fb0'); lx += 22; }
  if (label) text(label, lx, y + 1, 22, '#F6D365', 'left');
}
function btHeart(x, y, r, color) {
  ctx.beginPath(); ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.35);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
// The anchored 阿拾: a thin strip under the bars, lit up when his node works.
function btDrawAnchor(now) {
  const R = btAnchorRect(), a = G.anchor;
  if (!R || !a || !G.battle) return;
  ctx.globalAlpha = partyDim;
  rr(R.x, R.y, R.w, R.h, 12); ctx.fillStyle = 'rgba(12,18,15,0.6)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = a.flash > 0 ? a.P.color : 'rgba(243,234,216,0.18)'; ctx.stroke();
  if (a.flash > 0) { rr(R.x, R.y, R.w, R.h, 12); ctx.fillStyle = hexA(a.P.color, 0.3 * Math.min(1, a.flash * 2)); ctx.fill(); }
  btAvatar(a.P, R.x + 24, R.y + R.h / 2, 15, false);
  text('壓陣　' + ((a.P.anchor && a.P.anchor.name) || a.name), R.x + 48, R.y + R.h / 2 + 1, 22, 'rgba(243,234,216,0.85)', 'left');
  ctx.globalAlpha = 1;
}
function drawAim() {
  if (G.state !== 'aim' || !ptr || ptr.mode !== 'aim') return;
  const px = ptr.x - ptr.sx, py = ptr.y - ptr.sy, raw = Math.hypot(px, py), d = Math.min(raw, PULL_MAX);
  const m = moveFor(d);
  if (raw > 6) {                                // a faint band where the finger pulls
    const ex = ptr.sx + px / raw * d, ey = ptr.sy + py / raw * d;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(243,234,216,0.35)';
    ctx.beginPath(); ctx.moveTo(ptr.sx, ptr.sy); ctx.lineTo(ex, ey); ctx.stroke();
    circlePath(ex, ey, 9); ctx.fillStyle = m ? m.color : 'rgba(243,234,216,0.5)'; ctx.fill();
  }
  const lx = G.hero.x + L.label.dx, ly = G.hero.y + L.label.dy;
  if (m) {
    const ok = btCan(m, member());
    if (m.target === 'ally') btDrawAllyAim(m);
    else if (m.target !== 'none') { const t = enemyToward(-px / raw, -py / raw); if (t) drawTargets(m, t); }
    outlined(m.name, lx, ly, 44, ok === true ? m.color : 'rgba(243,234,216,0.5)');
    if (ok !== true) outlined(ok, lx, ly + 44, 26, '#ff9b8b');
    else for (let i = 0; i < 2; i++) {
      circlePath(lx - 16 + i * 32, ly + 40, 9);
      ctx.fillStyle = i < (d < SKILL_SPLIT ? 1 : 2) ? m.color : 'rgba(243,234,216,0.25)'; ctx.fill();
    }
  } else if (raw > 12) outlined('再拉遠一點', lx, ly, 30, 'rgba(243,234,216,0.85)');
}
// A move on a teammate: the status bar it will go to lights up (the one under the finger, else the move's own pick).
function btDrawAllyAim(mv) {
  const me = member(), row = btRowAt(ptr), q = btAllyFor(mv, me, row >= 0 ? row : null);
  const i = q ? G.party.indexOf(q) : -1;
  if (i < 0) return;
  const R = panelRow(i), pl = 0.5 + 0.5 * Math.sin(performance.now() / 120);
  rr(R.x - 6, R.y - 6, R.w + 12, R.h + 12, 18); ctx.lineWidth = 5; ctx.strokeStyle = hexA(mv.color, 0.6 + 0.4 * pl); ctx.stroke();
  const say = row >= 0 ? '給' + q.name : '放到隊友的狀態欄上', cy = R.y + R.h / 2;
  outlined(say, R.x + R.w + 14, cy, 26, mv.color, 'left');
  // ui.allyAim(me, mv, q) → { hp (+ gained / − lost: a pale piece of q's hp bar), notes: [{ text, color }] } after the words
  const P = me.P.ui.allyAim && !G.ultArmed && btCan(mv, me) === true ? btCall(me.P.ui.allyAim, me, mv, q) : null;
  if (!P) return;
  if (P.hp) {
    const bx = R.x + 76, bw = R.w - 132, a = q.hp / q.maxHp, b = clamp((q.hp + P.hp) / q.maxHp, 0, 1);
    ctx.globalAlpha = 0.45 + 0.4 * pl;
    rr(bx + bw * Math.min(a, b), cy - 4, Math.max(4, bw * Math.abs(b - a)), 12, 4); ctx.fillStyle = P.hp > 0 ? '#c8f5b8' : '#ff9b8b'; ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.font = '900 26px ' + FONT;
  let x = R.x + R.w + 14 + ctx.measureText(say).width + 12;
  for (const n of P.notes || []) {
    if (!n || !n.text) continue;
    outlined(n.text, x, cy, 24, n.color || '#f3ead8', 'left');
    ctx.font = '900 24px ' + FONT; x += ctx.measureText(n.text).width + 10;
  }
}
// The crosshair on the enemy you aim at, and smaller marks on the others the move will hit too.
function drawTargets(m, t) {
  const now = performance.now(), tg = areaOf(m, t), h = G.hero;
  if (m.area === 'pierce' && tg.length) {
    ctx.setLineDash([10, 12]); ctx.lineWidth = 4; ctx.strokeStyle = hexA(m.color, 0.6);
    ctx.beginPath(); ctx.moveTo(h.x, h.y); tg.forEach(q => ctx.lineTo(q.e.x, q.e.y)); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const q of tg) {
    const e = q.e, r = e.r + (q.main ? 22 : 14), spin = now / (q.main ? 400 : 700);
    ctx.lineWidth = q.main ? 7 : 4; ctx.strokeStyle = q.main ? m.color : hexA(m.color, 0.65);
    for (let i = 0; i < 4; i++) {
      const a = spin + i * Math.PI / 2;
      ctx.beginPath(); ctx.arc(e.x, e.y, r, a - 0.38, a + 0.38); ctx.stroke();
    }
    if (q.main) { const Y = btTargetY(e); outlined('目標', e.x, Y, 24, m.color); }
  }
  const me = member();
  if (me && me.P.ui.aim && !G.ultArmed && btCan(m, me) === true) btDrawAimNotes(me, m, t, tg);
}
// Where 「目標」 goes: under the name; when the name had to go up onto the body (the status bars are below), just over it.
function btTargetY(e) {
  const N = btFoeName(e);
  return N.up ? N.y - 30 : N.y + 30;
}
// ui.aim(me, mv, e, { main, hit }) → { text, color }, asked for every standing enemy while a move is aimed: the main one's
// note goes in a pill by 「目標」, kept off the status bars, the other names and the screen edge; the others' on their bodies.
function btDrawAimNotes(me, mv, t, tg) {
  const hit = new Set(tg.map(q => q.e));
  for (const e of G.enemies) {
    if (e.dead) continue;
    const r = btCall(me.P.ui.aim, me, mv, e, { main: e === t, hit: hit.has(e) });
    if (!r || !r.text) continue;
    if (e === t) btAimPill(e, r);
    else outlined(r.text, e.x, e.y + e.r * 0.5, 24, r.color || '#f3ead8');
  }
}
function btAimPill(e, r) {
  const col = r.color || '#F6D365';
  ctx.font = '900 26px ' + FONT;
  const w = ctx.measureText(r.text).width + 26, h = 38, ty = btTargetY(e), up = btFoeName(e).up;
  const top = L.tl.y + 34;                       // never up in the action bar or the move's words over it
  const keepOff = btHudRects().concat(G.enemies.filter(q => !q.dead && q !== e).map(q => btFoeName(q).rect),
    [{ x: 0, y: 0, w: W, h: top }]);
  const tries = up ? [{ x: e.x, y: ty - 42 }, { x: e.x + e.r + w / 2 + 14, y: e.y }, { x: e.x - e.r - w / 2 - 14, y: e.y }]
    : [{ x: e.x, y: ty + 40 }, { x: e.x + e.r + w / 2 + 14, y: e.y }, { x: e.x - e.r - w / 2 - 14, y: e.y }, { x: e.x, y: e.y }];
  let best = null, bestBad = 1e9;
  for (const P of tries) {
    P.x = clamp(P.x, w / 2 + 6, W - w / 2 - 6); P.y = clamp(P.y, top + h / 2, H - h / 2 - 6);
    const R = { x: P.x - w / 2, y: P.y - h / 2, w, h };
    let bad = 0;
    for (const K of keepOff) if (btOverlap(R, K)) bad += Math.min(R.x + R.w, K.x + K.w) - Math.max(R.x, K.x) + Math.min(R.y + R.h, K.y + K.h) - Math.max(R.y, K.y);
    if (bad < bestBad) { best = P; bestBad = bad; }
    if (!bad) break;
  }
  rr(best.x - w / 2, best.y - h / 2, w, h, 14); ctx.fillStyle = 'rgba(16,14,12,0.88)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
  text(r.text, best.x, best.y + 1, 26, col, 'center', 900);
}
function drawArm(S, F, bend, cloth, skin, k, deco) {
  const L1 = 92 * k, L2 = 88 * k, reach = L1 + L2 - 2;
  let fx = F.x, fy = F.y, dx = fx - S.x, dy = fy - S.y, d = Math.hypot(dx, dy) || 1;
  if (d > reach) { fx = S.x + dx / d * reach; fy = S.y + dy / d * reach; dx = fx - S.x; dy = fy - S.y; d = reach; }
  d = Math.max(d, 8);
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const ex = S.x + dx / d * a - dy / d * hh * bend, ey = S.y + dy / d * a + dx / d * hh * bend;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(S.x, S.y); ctx.lineTo(ex, ey); ctx.lineTo(fx, fy);
  ctx.lineWidth = 38 * k; ctx.strokeStyle = 'rgba(240,228,204,0.32)'; ctx.stroke();   // a paper cut-out's light edge
  ctx.lineWidth = 32 * k; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
  ctx.lineWidth = 26 * k; ctx.strokeStyle = cloth; ctx.stroke();
  ctx.lineWidth = 8 * k; ctx.strokeStyle = 'rgba(255,255,255,0.10)';                  // light on the upper side of the sleeve
  ctx.beginPath(); ctx.moveTo(S.x - 4 * k, S.y - 6 * k); ctx.lineTo(ex - 4 * k, ey - 6 * k); ctx.stroke();
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  const P = { x: fx, y: fy, ex, ey, a: Math.atan2(fy - ey, fx - ex) };
  if (deco && deco.fist) { try { deco.fist(P, k, skin); } catch (err) { console.error('[戰鬥] 手畫不出來', err); } }
  else { circlePath(fx, fy, 19 * k); ctx.fillStyle = skin; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke(); }
  if (deco && deco.sleeve) { try { deco.sleeve(P, k); } catch (err) { console.error('[戰鬥] 袖子畫不出來', err); } }
  return P;
}
// Heads and ears, by kind. DD.ears[kind](ctx, x, y, k, skin): a kit or effects file can add or replace one.
// (y is the head's centre; ears are drawn before the head, so what is under it is hidden.)
function btEarsRound(c, x, y, k, skin) { for (const sg of [-1, 1]) { circlePath(x + sg * 54 * k, y - 56 * k, 25 * k); c.fillStyle = skin; c.fill(); c.stroke(); } }
DD.ears.round = DD.ears.round || btEarsRound;
DD.ears.pointy = DD.ears.pointy || function (c, x, y, k, skin) {
  for (const sg of [-1, 1]) {
    c.beginPath(); c.moveTo(x + sg * 28 * k, y - 59 * k); c.lineTo(x + sg * 62 * k, y - 112 * k); c.lineTo(x + sg * 72 * k, y - 31 * k);
    c.closePath(); c.fillStyle = skin; c.fill(); c.stroke();
  }
};
DD.ears.leaf = DD.ears.leaf || function (c, x, y, k) {     // a leafy crest
  for (const [ox, rot] of [[-22, -0.5], [6, -0.1], [30, 0.35]]) {
    c.beginPath(); c.ellipse(x + ox * k, y - 78 * k, 13 * k, 34 * k, rot, 0, Math.PI * 2);
    c.fillStyle = '#6f9a52'; c.fill(); c.stroke();
  }
};
DD.ears.bear = DD.ears.bear || function (c, x, y, k, skin) {   // 蜜姊: wide round bear ears with a darker inside
  for (const sg of [-1, 1]) {
    circlePath(x + sg * 58 * k, y - 50 * k, 29 * k); c.fillStyle = skin; c.fill(); c.stroke();
    circlePath(x + sg * 58 * k, y - 50 * k, 15 * k); c.fillStyle = shade(skin, 0.72); c.fill();
  }
};
DD.ears.floppy = DD.ears.floppy || function (c, x, y, k, skin) {   // 晴哥: a golden retriever's soft ears hanging down
  for (const sg of [-1, 1]) {
    c.beginPath();
    c.moveTo(x + sg * 40 * k, y - 46 * k);
    c.bezierCurveTo(x + sg * 92 * k, y - 40 * k, x + sg * 96 * k, y + 30 * k, x + sg * 74 * k, y + 52 * k);
    c.bezierCurveTo(x + sg * 60 * k, y + 64 * k, x + sg * 48 * k, y + 30 * k, x + sg * 50 * k, y - 6 * k);
    c.closePath(); c.fillStyle = shade(skin, 0.86); c.fill(); c.stroke();
  }
};
DD.ears.hyena = DD.ears.hyena || function (c, x, y, k, skin) {   // 老鍾: a spotted hyena's big round ears, dark rims, a few spots
  for (const sg of [-1, 1]) {
    c.beginPath(); c.ellipse(x + sg * 46 * k, y - 66 * k, 26 * k, 31 * k, sg * 0.35, 0, Math.PI * 2);
    c.fillStyle = shade(skin, 0.55); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(x + sg * 46 * k, y - 63 * k, 18 * k, 23 * k, sg * 0.35, 0, Math.PI * 2);
    c.fillStyle = skin; c.fill();
  }
  c.fillStyle = shade(skin, 0.55);
  for (const [ox, oy, r] of [[-30, -34, 7], [24, -40, 6], [6, -58, 5]]) { circlePath(x + ox * k, y + oy * k, r * k); c.fill(); }
};
DD.ears.ashi = DD.ears.ashi || function (c, x, y, k, skin) {     // 阿拾: small round ears and short, messy hair sticking up
  for (const sg of [-1, 1]) { circlePath(x + sg * 60 * k, y - 34 * k, 17 * k); c.fillStyle = skin; c.fill(); c.stroke(); }
  c.fillStyle = shade(skin, 0.55);
  c.beginPath();
  const tufts = [[-50, -40], [-34, -74], [-14, -62], [2, -86], [20, -64], [38, -78], [52, -44]];
  c.moveTo(x - 58 * k, y - 20 * k);
  tufts.forEach(([ox, oy], i) => c.lineTo(x + ox * k, y + oy * k + (i % 2 ? 0 : 12 * k)));
  c.lineTo(x + 58 * k, y - 20 * k); c.closePath(); c.fill(); c.stroke();
};
function drawEars(kind, x, y, k, skin) {
  ctx.lineWidth = Math.max(2, 5 * Math.min(1, k * 1.2)); ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  const f = DD.ears[kind] || DD.ears.round;
  try { f(ctx, x, y, k, skin); } catch (err) { console.error('[戰鬥] 耳朵畫不出來：' + kind, err); }
}
function heroLunge() {
  const A = G.act;
  if (!A || A.kind !== 'move' || !A.anim.lunge || !A.target) return null;
  const an = A.anim, h = G.hero, e = A.target, t = A.t, back = A.dur - 0.12;
  let p;
  if (t < an.peak) p = easeOut(t / an.peak);
  else if (t < an.peak + 0.12) p = 1;
  else p = 1 - easeInOut((t - an.peak - 0.12) / Math.max(0.1, back - an.peak - 0.12));
  const q = an.lunge * p;
  let dy = (e.y + e.r * 0.5 - h.y) * q;
  if (an.leap && t < an.peak) dy -= Math.sin((t / an.peak) * Math.PI) * 170;
  return { dx: (e.x - h.x) * q, dy, s: 1 - 0.5 * q, short: clamp(q * 5, 0, 1) };
}
let heroShort = 0;                               // 0: the body runs off the screen; 1: a whole small body (rushing in)
// During an attack the hero is drawn moved toward the target and smaller (further into the scene).
function drawHero() {
  const lg = heroLunge(), h = G.hero;
  if (!lg) { heroShort = 0; drawHeroBody(); return; }
  heroShort = lg.short;
  ctx.save(); ctx.translate(h.x + lg.dx, h.y + lg.dy); ctx.scale(lg.s, lg.s); ctx.translate(-h.x, -h.y);
  drawHeroBody();
  ctx.restore();
  heroShort = 0;
}
// ---- the one in front, seen from behind ----------------------------------------------------------------------------
// The four of chapter one each have their own back view, from what meta-chars.js says they wear: 阿拾's wet delivery
// raincoat and scratched yellow helmet, 蜜姊's home cardigan, hair bun, oven mitt, thermos and bandage, 晴哥's dark
// vest, cross-body medic bag and helmet with the crooked smiley, 老鍾's yellow field vest, white hand wrap and knuckle
// duster with its counter. Anyone else keeps the plain body in their colour. Each shape gets a light paper edge.
function btFistBall(P, k, col, r) {
  circlePath(P.x, P.y, (r || 19) * k); ctx.fillStyle = col; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
}
function btDome(x, y, k, R, col, low) {          // a helmet seen from behind: the top of the head, a rim at `low`
  ctx.beginPath();
  ctx.ellipse(x, y + low * k, R * 1.13, R * 1.02 + low * k, 0, Math.PI, Math.PI * 2);
  ctx.quadraticCurveTo(x, y + (low + 16) * k, x - R * 1.13, y + low * k);
  ctx.closePath();
  ctx.lineWidth = 10 * k; ctx.strokeStyle = 'rgba(240,228,204,0.3)'; ctx.stroke();
  ctx.fillStyle = col; ctx.fill();
  const g = ctx.createLinearGradient(x - R, 0, x + R, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x - 18 * k, y - 34 * k, 34 * k, 18 * k, -0.5, Math.PI * 1.05, Math.PI * 1.6);   // a shine
  ctx.lineWidth = 6 * k; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
}
const BT_LOOK = {
  ashi: {                                        // 外送員: a grey-blue raincoat that never dries, a yellow helmet with a scratch
    fur: '#E1C09C', cloth: '#7FA7B8', sleeve: '#7399A9', sw: 150, hem: 1.06,
    fists: [{ fist(P, k) { btFistBall(P, k, '#3B464D'); btCuff(P, k, '#C9D6D8'); } }, { fist(P, k) { btFistBall(P, k, '#3B464D'); btCuff(P, k, '#C9D6D8'); } }],
    back(x, y, k) {
      ctx.fillStyle = 'rgba(214,226,228,0.85)'; ctx.fillRect(x - 220 * k, y + 196 * k, 440 * k, 15 * k);   // the reflective band
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x - 220 * k, y + 211 * k, 440 * k, 4 * k);
      ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(235,245,250,0.35)';            // wet streaks
      for (const [ox, oy, l] of [[-70, 120, 46], [36, 140, 38], [96, 104, 30], [-24, 240, 52], [60, 262, 40]]) {
        ctx.beginPath(); ctx.moveTo(x + ox * k, y + oy * k); ctx.lineTo(x + (ox + 3) * k, y + (oy + l) * k); ctx.stroke();
      }
    },
    neck(x, y, k) {                              // the hood, bunched up behind the neck
      ctx.beginPath(); ctx.ellipse(x, y + 74 * k, 96 * k, 40 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#6E93A2'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
      ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      for (const ox of [-46, -10, 28, 60]) { ctx.beginPath(); ctx.arc(x + ox * k, y + 66 * k, 22 * k, 0.3, 2.4); ctx.stroke(); }
    },
    ears(x, y, k, fur) { for (const sg of [-1, 1]) { circlePath(x + sg * 78 * k, y + 14 * k, 15 * k); ctx.fillStyle = fur; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke(); } },
    headFill: '#2E2926',                        // the back of his head is all hair
    head(x, y, k, R) {
      ctx.fillStyle = '#2E2926';                // messy ends sticking out under the helmet
      ctx.beginPath(); ctx.moveTo(x - R * 1.02, y + 6 * k);
      [[-70, 30], [-56, 22], [-44, 44], [-26, 30], [-10, 52], [8, 34], [24, 50], [42, 30], [58, 42], [72, 22]].forEach(([ox, oy]) => ctx.lineTo(x + ox * k, y + oy * k));
      ctx.lineTo(x + R * 1.02, y + 6 * k); ctx.closePath(); ctx.fill();
      btDome(x, y, k, R, '#F2C14E', 6);
      ctx.lineCap = 'round';                    // the scratch on the rim
      ctx.lineWidth = 5 * k; ctx.strokeStyle = 'rgba(90,60,10,0.55)';
      ctx.beginPath(); ctx.moveTo(x + 18 * k, y - 46 * k); ctx.lineTo(x + 34 * k, y - 34 * k); ctx.lineTo(x + 30 * k, y - 26 * k); ctx.lineTo(x + 52 * k, y - 10 * k); ctx.stroke();
      ctx.lineWidth = 2 * k; ctx.strokeStyle = 'rgba(255,246,214,0.9)';
      ctx.beginPath(); ctx.moveTo(x + 18 * k, y - 48 * k); ctx.lineTo(x + 34 * k, y - 36 * k); ctx.lineTo(x + 30 * k, y - 28 * k); ctx.lineTo(x + 52 * k, y - 12 * k); ctx.stroke();
      ctx.lineCap = 'butt';
      rr(x - 16 * k, y - 4 * k, 32 * k, 9 * k, 3 * k); ctx.fillStyle = '#D8483B'; ctx.fill();   // the reflector at the back
    },
  },
  mi: {                                          // 母熊: a home cardigan, a bun, a thick oven mitt on the hand she hits with
    fur: '#B27A49', cloth: '#E39A5B', sleeve: '#D98C4E', sw: 166, hem: 1.04,
    fists: [
      { fist(P, k, fur) { btFistBall(P, k, fur, 20); },
        sleeve(P, k) {                           // the bandage on her forearm, the one she never mentions
          ctx.lineCap = 'round'; ctx.lineWidth = 9 * k;
          for (const t of [0.42, 0.56, 0.7]) {
            const bx = P.ex + (P.x - P.ex) * t, by = P.ey + (P.y - P.ey) * t, nx = -Math.sin(P.a) * 15 * k, ny = Math.cos(P.a) * 15 * k;
            ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.moveTo(bx - nx, by - ny + 2); ctx.lineTo(bx + nx, by + ny + 2); ctx.stroke();
            ctx.strokeStyle = '#F1EAD9'; ctx.beginPath(); ctx.moveTo(bx - nx, by - ny); ctx.lineTo(bx + nx, by + ny); ctx.stroke();
          }
          ctx.lineCap = 'butt';
        } },
      { fist(P, k) {                             // the oven mitt: big, quilted, a cream cuff
          ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(P.a);
          rr(-26 * k, -24 * k, 52 * k, 48 * k, 20 * k);
          ctx.lineWidth = 9 * k; ctx.strokeStyle = 'rgba(240,228,204,0.3)'; ctx.stroke();
          ctx.fillStyle = '#C4453A'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
          ctx.save(); ctx.clip(); ctx.lineWidth = 2 * k; ctx.strokeStyle = 'rgba(255,220,200,0.35)';
          for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * 12 * k - 30 * k, -30 * k); ctx.lineTo(i * 12 * k + 30 * k, 30 * k); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(i * 12 * k + 30 * k, -30 * k); ctx.lineTo(i * 12 * k - 30 * k, 30 * k); ctx.stroke(); }
          ctx.restore();
          rr(-34 * k, -20 * k, 12 * k, 40 * k, 5 * k); ctx.fillStyle = '#EFE3CC'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
          ctx.restore();
        } },
    ],
    back(x, y, k) {
      ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(90,40,10,0.16)';              // the knit's ribs
      for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(x + i * 26 * k, y + 110 * k); ctx.lineTo(x + i * 30 * k, y + 420 * k); ctx.stroke(); }
      ctx.lineWidth = 12 * k; ctx.strokeStyle = 'rgba(120,50,20,0.25)';             // a ribbed collar
      ctx.beginPath(); ctx.arc(x, y + 30 * k, 74 * k, 0.35 * Math.PI, 0.65 * Math.PI); ctx.stroke();
    },
    side(x, y, k) {                              // the dented thermos at her waist
      ctx.save(); ctx.translate(x - 150 * k, y + 250 * k); ctx.rotate(-0.12);
      rr(-17 * k, -36 * k, 34 * k, 72 * k, 10 * k); ctx.fillStyle = '#8FAAA2'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
      rr(-19 * k, -46 * k, 38 * k, 14 * k, 5 * k); ctx.fillStyle = '#56645F'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(8 * k, 6 * k, 8 * k, 0.6, 2.6); ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(40,50,48,0.6)'; ctx.stroke();   // the dent
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-11 * k, -30 * k, 5 * k, 56 * k);
      ctx.restore();
    },
    earsKind: 'bear',
    head(x, y, k, R, fur) {
      ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(60,30,10,0.25)';              // fur at the nape
      for (const ox of [-30, -12, 8, 26]) { ctx.beginPath(); ctx.moveTo(x + ox * k, y + 44 * k); ctx.lineTo(x + (ox + 4) * k, y + 64 * k); ctx.stroke(); }
      ctx.beginPath(); ctx.ellipse(x + 4 * k, y - 64 * k, 34 * k, 11 * k, 0, 0, Math.PI * 2);   // the scrunchie
      ctx.fillStyle = '#E9DCC6'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
      circlePath(x + 4 * k, y - 84 * k, 26 * k);                                      // the bun (kept under the anchor strip)
      ctx.lineWidth = 9 * k; ctx.strokeStyle = 'rgba(240,228,204,0.3)'; ctx.stroke();
      ctx.fillStyle = shade(fur, 0.86); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 4 * k, y - 84 * k, 15 * k, 0.4, 4.6); ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(60,30,10,0.35)'; ctx.stroke();
    },
  },
  qing: {                                        // 黃金獵犬, 軍醫: dark vest, a medic bag across his back, the smiley on the helmet
    fur: '#D6A55A', cloth: '#343F38', sleeve: '#3E4B42', sw: 154, hem: 1,
    fists: [{ fist(P, k) { btFistBall(P, k, '#272C29'); btCuff(P, k, '#66C7B4'); } }, { fist(P, k) { btFistBall(P, k, '#272C29'); btCuff(P, k, '#66C7B4'); } }],
    back(x, y, k) {
      ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(102,199,180,0.55)';           // mint piping on the vest
      for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + sg * 70 * k, y + 70 * k); ctx.quadraticCurveTo(x + sg * 112 * k, y + 200 * k, x + sg * 104 * k, y + 430 * k); ctx.stroke(); }
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; rr(x - 54 * k, y + 150 * k, 108 * k, 70 * k, 8 * k); ctx.fill();   // the back panel
      ctx.lineCap = 'round';                    // the strap, right shoulder to left hip
      ctx.lineWidth = 22 * k; ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.moveTo(x + 104 * k, y + 84 * k); ctx.lineTo(x - 128 * k, y + 286 * k); ctx.stroke();
      ctx.lineWidth = 16 * k; ctx.strokeStyle = '#20262A'; ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.save(); ctx.translate(x + 26 * k, y + 152 * k); ctx.rotate(-0.72);
      rr(-12 * k, -8 * k, 24 * k, 16 * k, 3 * k); ctx.fillStyle = '#66C7B4'; ctx.fill(); ctx.restore();   // the buckle
    },
    side(x, y, k) {                              // the medic bag on his left hip, vials sticking out
      ctx.save(); ctx.translate(x - 142 * k, y + 292 * k); ctx.rotate(-0.18);
      [['#F07A6A', -20], ['#66C7B4', -6], ['#F6D365', 8], ['#B9A3E3', 20]].forEach(([c, ox]) => { rr((ox - 4) * k, -48 * k, 9 * k, 22 * k, 3 * k); ctx.fillStyle = c; ctx.fill(); });
      rr(-40 * k, -32 * k, 80 * k, 60 * k, 10 * k);
      ctx.lineWidth = 9 * k; ctx.strokeStyle = 'rgba(240,228,204,0.3)'; ctx.stroke();
      ctx.fillStyle = '#2C3430'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
      rr(-14 * k, -10 * k, 28 * k, 22 * k, 4 * k); ctx.fillStyle = '#EDE6D6'; ctx.fill();
      ctx.fillStyle = '#E0533F'; ctx.fillRect(-3 * k, -7 * k, 6 * k, 16 * k); ctx.fillRect(-9 * k, -2 * k, 18 * k, 6 * k);
      ctx.restore();
    },
    earsKind: 'floppy',
    head(x, y, k, R) {
      ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, R * 1.08, R, 0, 0, Math.PI * 2); ctx.clip();   // the mask's strap round the back
      ctx.lineWidth = 7 * k; ctx.strokeStyle = '#1C2120';
      ctx.beginPath(); ctx.moveTo(x - R * 1.2, y + 40 * k); ctx.quadraticCurveTo(x, y + 58 * k, x + R * 1.2, y + 40 * k); ctx.stroke();
      ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(120,70,20,0.3)';                // fur
      for (const ox of [-44, -20, 6, 30, 52]) { ctx.beginPath(); ctx.moveTo(x + ox * k, y + 28 * k); ctx.lineTo(x + (ox - 4) * k, y + 40 * k); ctx.stroke(); }
      ctx.restore();
      btDome(x, y, k, R, '#4A5446', 8);
      ctx.save(); ctx.translate(x + 30 * k, y - 44 * k); ctx.rotate(0.42);        // the crooked smiley sticker
      circlePath(0, 0, 15 * k); ctx.fillStyle = '#F6D365'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
      ctx.fillStyle = '#3A2E14'; circlePath(-5 * k, -4 * k, 2.4 * k); ctx.fill(); circlePath(5 * k, -4 * k, 2.4 * k); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 1 * k, 8 * k, 0.25, Math.PI - 0.25); ctx.lineWidth = 2.4 * k; ctx.strokeStyle = '#3A2E14'; ctx.stroke();
      ctx.restore();
    },
  },
  zhong: {                                       // 斑鬣狗, 前車險理賠: the yellow field vest, a white wrap, a knuckle duster
    fur: '#CBC4B3', cloth: '#4C4842', sleeve: '#4C4842', sw: 140, hem: 0.98,
    fists: [
      { fist(P, k, fur) {                        // the white wrap 「B-1126」
          btFistBall(P, k, '#ECE6D8');
          ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(P.a);
          ctx.beginPath(); ctx.arc(0, 0, 19 * k, 0, Math.PI * 2); ctx.clip();
          ctx.lineWidth = 2 * k; ctx.strokeStyle = 'rgba(120,110,90,0.55)';
          for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 9 * k - 12 * k, -22 * k); ctx.lineTo(i * 9 * k + 12 * k, 22 * k); ctx.stroke(); }
          ctx.restore();
        } },
      { fist(P, k, fur) {                        // the knuckle duster, a tally counter zip-tied on
          btFistBall(P, k, fur);
          const c = Math.cos(P.a), s = Math.sin(P.a);
          ctx.lineCap = 'round'; ctx.lineWidth = 7 * k; ctx.strokeStyle = '#9DA6AB';
          ctx.beginPath(); ctx.arc(P.x, P.y, 17 * k, P.a - 1.1, P.a + 1.1); ctx.stroke();
          ctx.lineWidth = 2 * k; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.stroke(); ctx.lineCap = 'butt';
          ctx.save(); ctx.translate(P.x - c * 4 * k - s * 16 * k, P.y - s * 4 * k + c * 16 * k); ctx.rotate(P.a);
          rr(-9 * k, -7 * k, 18 * k, 14 * k, 3 * k); ctx.fillStyle = '#26282A'; ctx.fill();
          ctx.fillStyle = '#9FE0A0'; ctx.fillRect(-5 * k, -3 * k, 10 * k, 6 * k);
          ctx.restore();
        } },
    ],
    vest: '#C8CA48',
    back(x, y, k, bot) {                         // the sleeveless vest over a dark shirt
      ctx.beginPath();
      ctx.moveTo(x - 50 * k, y + 64 * k);
      ctx.quadraticCurveTo(x - 104 * k, y + 120 * k, x - 122 * k, bot);
      ctx.lineTo(x + 122 * k, bot);
      ctx.quadraticCurveTo(x + 104 * k, y + 120 * k, x + 50 * k, y + 64 * k);
      ctx.closePath();
      ctx.fillStyle = '#C8CA48'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
      ctx.fillStyle = 'rgba(232,236,238,0.92)';                                      // reflective strips
      ctx.fillRect(x - 130 * k, y + 168 * k, 260 * k, 13 * k); ctx.fillRect(x - 130 * k, y + 238 * k, 260 * k, 13 * k);
      ctx.font = '900 ' + Math.round(17 * k) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(40,40,30,0.85)'; ctx.fillText('24 小時報案專線', x, y + 210 * k);
    },
    earsKind: 'hyena',
    head(x, y, k, R) {
      ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, R * 1.08, R, 0, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = 'rgba(96,86,70,0.5)';                                          // spots
      for (const [ox, oy, r] of [[-50, 12, 8], [-26, 42, 6], [42, 24, 7], [58, -12, 5], [-60, -22, 5], [20, 58, 5], [-38, -44, 4], [36, -40, 4], [-10, 64, 4], [62, 40, 5]]) { circlePath(x + ox * k, y + oy * k, r * k); ctx.fill(); }
      ctx.lineCap = 'round'; ctx.lineWidth = 2.5 * k; ctx.strokeStyle = 'rgba(70,62,52,0.75)';   // the buzzed mane: short bristles down the middle
      for (let i = -5; i <= 6; i++) { const yy = y + i * 12 * k; ctx.beginPath(); ctx.moveTo(x - 6 * k, yy + 3 * k); ctx.lineTo(x + 1 * k, yy - 5 * k); ctx.lineTo(x + 7 * k, yy + 3 * k); ctx.stroke(); }
      ctx.lineCap = 'butt';
      ctx.restore();
    },
  },
};
function btCuff(P, k, col) {                     // a band at the wrist
  ctx.lineWidth = 5 * k; ctx.strokeStyle = col;
  ctx.beginPath(); ctx.arc(P.x, P.y, 21 * k, P.a + Math.PI - 0.8, P.a + Math.PI + 0.8); ctx.stroke();
}
function btLook(P) { return P && BT_LOOK[P.id] ? BT_LOOK[P.id] : null; }
function btBodyPath(x, y, k, bot, bw, sw) {
  ctx.beginPath();
  ctx.moveTo(x - 58 * k, y + 52 * k);
  ctx.quadraticCurveTo(x - sw * k, y + 150 * k, x - bw, bot - 50 * k * heroShort);
  ctx.quadraticCurveTo(x, bot + 30 * k * heroShort, x + bw, bot - 50 * k * heroShort);
  ctx.quadraticCurveTo(x + sw * k, y + 150 * k, x + 58 * k, y + 52 * k);
  ctx.closePath();
}
function drawHeroBody() {
  const h = G.hero, mb = member(), P = mb.P, k = HERO_R / 74, LK = btLook(P);
  if (!h.fl) return;
  const ox = h.dodgeT > 0 ? -80 * k * Math.sin(Math.min(1, 1 - h.dodgeT / 0.4) * Math.PI) : 0;
  const oy = h.enter > 0 ? 380 * k * Math.pow(h.enter / 0.5, 2) : 0;   // the next member rises into place
  const x = h.x + ox, y = h.y + oy;
  const tint = h.hurt > 0 ? '#ff8b7b' : h.flash > 0 ? '#fff6e6' : null;
  const fur = LK ? LK.fur : (tint || P.color);
  const cloth = LK ? LK.cloth : (h.hurt > 0 ? '#c56f60' : shade(P.color, 0.62));
  const sleeve = LK ? LK.sleeve : cloth;
  ctx.globalAlpha = h.dodgeT > 0 ? 0.75 : 1;
  const SL = { x: x - 88 * k, y: y + 96 * k }, SR = { x: x + 88 * k, y: y + 96 * k };
  const FL = drawArm(SL, { x: h.fl.x + ox, y: h.fl.y + oy }, -1, sleeve, fur, k, LK && LK.fists[0]);   // arms first: seen from behind they sit behind the body
  const FR = drawArm(SR, { x: h.fr.x + ox, y: h.fr.y + oy }, 1, sleeve, fur, k, LK && LK.fists[1]);
  // body seen from behind, running off the bottom of the screen; while rushing in it shrinks to a whole small body
  const V = btView(), full = Math.max(H * 1.1, V.y + V.h + 40, y + 200 * k), bot = full + (y + 330 * k - full) * heroShort;
  const bw = (160 - 40 * heroShort) * k * (LK ? LK.hem : 1), sw = LK ? LK.sw : 150;
  btBodyPath(x, y, k, bot, bw, sw);
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(240,228,204,0.3)'; ctx.stroke();   // the paper edge
  ctx.fillStyle = cloth; ctx.fill();
  if (LK) {
    ctx.save(); ctx.clip();
    const g = ctx.createLinearGradient(x - 170 * k, 0, x + 170 * k, 0);           // light from the left, folds in the cloth
    g.addColorStop(0, 'rgba(255,255,255,0.14)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.26)');
    ctx.fillStyle = g; ctx.fillRect(x - 260 * k, y, 520 * k, bot - y + 60);
    ctx.lineWidth = 5 * k; ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + sg * 40 * k, y + 110 * k); ctx.quadraticCurveTo(x + sg * 64 * k, y + 220 * k, x + sg * 52 * k, y + 360 * k); ctx.stroke(); }
    if (LK.back) LK.back(x, y, k, bot);
    ctx.restore();
    btBodyPath(x, y, k, bot, bw, sw);
  }
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  if (LK && LK.side) LK.side(x, y, k);
  if (LK && LK.neck) LK.neck(x, y, k);
  if (LK && LK.ears) { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; LK.ears(x, y, k, fur); }
  else drawEars(LK ? LK.earsKind || P.ears : P.ears, x, y, k, fur);
  ctx.beginPath(); ctx.ellipse(x, y, HERO_R * 1.08, HERO_R, 0, 0, Math.PI * 2); // back of the head: no face
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(240,228,204,0.3)'; ctx.stroke();
  ctx.fillStyle = LK && LK.headFill ? LK.headFill : fur; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.42)'; ctx.stroke();
  if (LK && LK.head) LK.head(x, y, k, HERO_R, fur);
  if (LK && tint) {                              // hurt or flashing: a wash over the whole figure
    ctx.globalAlpha *= 0.5; ctx.fillStyle = tint;
    btBodyPath(x, y, k, bot, bw, sw); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, y, HERO_R * 1.12, HERO_R * 1.05, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (G.shield > 0) {                           // the team's shield: a ring round the head in the giver's colour
    const col = G.shieldFrom && G.shieldFrom.P ? G.shieldFrom.P.color : '#d9c8a0';
    ctx.setLineDash([18, 10]); ctx.lineWidth = 7; ctx.strokeStyle = hexA(col, 0.75);
    circlePath(x, y, HERO_R + 16); ctx.stroke(); ctx.setLineDash([]);
  }
  if (G.ultArmed || G.state === 'ult' || (G.act && G.act.kind === 'ult')) {  // power gathering in the fists
    const pl = 0.5 + 0.5 * Math.sin(performance.now() / 110);
    for (const F of [FL, FR]) { circlePath(F.x, F.y, (30 + 10 * pl) * k); ctx.fillStyle = hexA(P.ult.color, 0.25 + 0.2 * pl); ctx.fill(); }
  }
  if (h.guard > 0) {                            // shield raised toward the enemies
    ctx.globalAlpha = Math.min(1, h.guard * 2.5);
    ctx.beginPath(); ctx.arc(x, y, HERO_R + 24, -Math.PI * 0.62, -Math.PI * 0.05);
    ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.strokeStyle = '#ffb35c'; ctx.stroke(); ctx.lineCap = 'butt';
    ctx.globalAlpha = 1;
  }
}
// The helper on the side (node.guest): a small figure by the edge, its own bar as a ring; it lunges when it hits.
function btDrawGuest(now) {
  const g = G.guest;
  if (!g || !G.battle || !L.guest) return;
  const P = g.P, k = 0.34;
  let x = L.guest.x, y = L.guest.y;
  if (g.anim > 0 && g.target) {
    const p = Math.sin(Math.min(1, (0.55 - g.anim) / 0.55) * Math.PI), u = norm(g.target.x - x, g.target.y - y);
    x += u.x * 60 * p; y += u.y * 60 * p;
    if (p > 0.3) { ctx.lineWidth = 4; ctx.strokeStyle = hexA(P.color, 0.6 * p); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(g.target.x, g.target.y); ctx.stroke(); }
  }
  ctx.beginPath(); ctx.ellipse(x, y + 48, 34, 8, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 20, y + 14); ctx.quadraticCurveTo(x - 34, y + 32, x - 30, y + 46); ctx.lineTo(x + 30, y + 46);
  const LK = btLook(P), fur = LK ? LK.fur : P.color;   // 老鍾 as a helper: grey fur and the yellow vest, not a yellow head
  ctx.quadraticCurveTo(x + 34, y + 32, x + 20, y + 14); ctx.closePath(); ctx.fillStyle = LK ? (LK.vest || LK.cloth) : shade(P.color, 0.62); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  drawEars(LK && LK.earsKind ? LK.earsKind : P.ears, x, y, k, fur);
  circlePath(x, y, 24); ctx.fillStyle = fur; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.arc(x, y, 33, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = P.color; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, 33, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(g.av, 0, 1)); ctx.stroke(); ctx.lineCap = 'butt';
  ctx.font = '700 22px ' + FONT;
  const gn = g.label || g.name, lw = ctx.measureText(gn + '　幫手').width + 16;
  rr(x - lw / 2, y + 52, lw, 28, 10); ctx.fillStyle = 'rgba(12,18,15,0.8)'; ctx.fill();
  text(gn + '　幫手', x, y + 66, 22, P.color);
}
// Where the incoming attack is: it travels from the attacker to the hero while the window runs.
// From under the attacker to the hero's head. Portrait: the hero is under the status bars, so the attack comes in from
// their right (it starts right of them and ends on the right of the head) and never crosses a bar.
function attackPath(e) {
  if (LAND) return { sx: e.x, sy: e.y + e.r * 1.08 + 70, ex: HOME.x + 24, ey: HOME.y - HERO_R * 0.5 };
  return { sx: Math.max(e.x, PANEL.x + PANEL.w + 76), sy: Math.min(e.y + e.r * 1.08 + 70, btHudTop() + 20), ex: HOME.x + 62, ey: HOME.y - HERO_R * 0.55 };
}
function drawAttack(D) {
  if (D.charge) return;                          // a charge throws nothing
  const e = D.a.e, P = attackPath(e);
  let p, alpha = 1, size = 1;
  if (D.phase === 'tele') { p = 0; alpha = e.tele; size = 0.6 + 0.4 * e.tele; }
  else if (D.phase === 'window') p = Math.min(1, D.t / D.dur);
  else {
    const k = Math.min(1, D.t / 0.15);                         // after the answer it finishes its flight quickly
    p = D.atkP + (1 - D.atkP) * k;
    if (k >= 1) {
      if (!D.fxDone) {
        D.fxDone = true;
        if (D.kind === 'block') burst(P.ex, P.ey - 20, '#ffb35c', 18, 340);
        else if (D.kind === 'none') burst(P.ex, P.ey, '#ff7b6b', 22, 380);
      }
      if (D.kind !== 'dodge' && D.kind !== 'miss') return;     // blocked or landed: it is gone
      p = 1 + (D.t - 0.15) * 1.2;                                // dodged or missed: it flies on past and fades
      alpha = Math.max(0, 1 - (D.t - 0.15) * 3);
    }
  }
  if (alpha <= 0) return;
  const x = P.sx + (P.ex - P.sx) * p, y = P.sy + (P.ey - P.sy) * p;
  const ang = Math.atan2(P.ey - P.sy, P.ex - P.sx);
  ctx.globalAlpha = alpha;
  if (D.phase === 'window') {                                    // where it is heading
    ctx.setLineDash([8, 14]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,110,90,0.35)';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(P.ex, P.ey); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang - Math.PI / 2);
  const w = (D.all ? 48 : 30) * size, h = 44 * size;             // an attack on everyone comes as a wide wave
  ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(120,30,24,0.92)'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#ff7b6b'; ctx.stroke();
  ctx.save(); ctx.clip();                                        // hatching
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,150,130,0.55)';
  for (let i = -5; i <= 5; i++) { ctx.beginPath(); ctx.moveTo(-w + i * 14, -h); ctx.lineTo(w + i * 14, h); ctx.stroke(); }
  ctx.restore();
  ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.strokeStyle = '#ffd2c6';  // the X
  ctx.beginPath(); ctx.moveTo(-w * 0.55, -h * 0.4); ctx.lineTo(w * 0.55, h * 0.4); ctx.moveTo(w * 0.55, -h * 0.4); ctx.lineTo(-w * 0.55, h * 0.4); ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#ff7b6b';               // arrow in front
  ctx.beginPath(); ctx.moveTo(0, h + 8); ctx.lineTo(0, h + 70); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-16, h + 52); ctx.lineTo(0, h + 74); ctx.lineTo(16, h + 52); ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.restore();
  ctx.globalAlpha = 1;
}
function drawDefense() {
  const D = G.def;
  if (G.state !== 'enemy' && !(G.state === 'over' && D)) return;
  const live = D && D.phase !== 'result' && !D.charge && !D.miss;
  const a = D && D.phase === 'window' ? 1 : 0.6;
  // dim the scene so the line, the ball and the circles read clearly; the attacker is redrawn bright
  ctx.fillStyle = 'rgba(8,12,10,' + (D && D.phase === 'window' ? 0.5 : 0.3) + ')';
  const V = btView(); ctx.fillRect(V.x, V.y, V.w, V.h);   // the whole window: on a tall phone the hero runs past the frame
  if (D && D.phase === 'window' && typeof actCam === 'function' && !actCam()) btDrawTopLine(performance.now(), true);
  if (live || !D) {
    ctx.fillStyle = 'rgba(80,160,255,' + 0.06 * a + ')'; ctx.fillRect(DEF.l, DEF.t, MID_X - DEF.l, DEF.b - DEF.t);
    const noBlock = D && D.circles && D.circles.length && !D.circles.some(c => c.kind === 'block');   // 序章: only 閃
    if (!noBlock) { ctx.fillStyle = 'rgba(255,160,70,' + 0.06 * a + ')'; ctx.fillRect(MID_X, DEF.t, DEF.r - MID_X, DEF.b - DEF.t); }
    const lx = LAND ? PANEL.x + PANEL.w + 24 : DEF.l + 14;      // landscape: start right of the status bars
    if (tut.on) {                                // teaching labels: only until the tutorial is done
      text('← 閃避', lx, DEF.t + 16, 30, 'rgba(120,190,255,' + 0.95 * a + ')', 'left');
      if (!noBlock) text('格擋 →', DEF.r - 14, DEF.t + 16, 30, 'rgba(255,180,100,' + 0.95 * a + ')', 'right');
      text('不受傷，下一招 +30%', lx, DEF.t + 50, 24, 'rgba(243,234,216,' + 0.7 * a + ')', 'left', 400);
      if (!noBlock) text('受一半傷害', DEF.r - 14, DEF.t + 50, 24, 'rgba(243,234,216,' + 0.7 * a + ')', 'right', 400);
    }
  }
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(243,234,216,' + (live ? 0.55 : 0.2) + ')';  // the centre line
  ctx.beginPath(); ctx.moveTo(MID_X, DEF.t - 6); ctx.lineTo(MID_X, DEF.b); ctx.stroke();
  if (!D) return;
  drawEnemy(D.a.e);
  drawAttack(D);                                 // under the circles, so a circle is never covered by the incoming hit
  if (D.phase !== 'tele' && D.circles.length) {
    ctx.save(); rr(ARENA.l, ARENA.t, ARENA.r - ARENA.l, ARENA.b - ARENA.t, 18); ctx.clip();
    const main = settings.window, lateNow = D.phase === 'window' && D.extra > 0 && D.t > main;
    const left = D.phase !== 'window' ? 0 : lateNow ? Math.max(0, 1 - (D.t - main) / D.extra) : Math.max(0, 1 - D.t / main);
    for (const c of D.circles) {
      const isDodge = c.kind === 'dodge', pv = !isDodge && D.preview ? D.preview.block : null;
      const rgb = lateNow ? '92,143,224' : isDodge ? '80,170,255' : pv && pv.lethal ? '224,83,63' : '255,165,70';
      let alpha = 1;
      if (D.phase === 'result') alpha = c === D.hit ? Math.max(0, 1 - D.t / 0.5) : Math.max(0, 0.4 - D.t);
      if (alpha <= 0) continue;
      ctx.globalAlpha = alpha;
      const glow = 0.5 + 0.5 * Math.sin(performance.now() / 120);
      circlePath(c.x, c.y, c.r + 10 + 6 * glow); ctx.fillStyle = 'rgba(' + rgb + ',' + (0.1 + 0.1 * glow) + ')'; ctx.fill();
      if (D.phase === 'window') {                                // glow rays close in as time runs out (and once more, blue, for 晚一拍)
        const r0 = c.r + 10 + RAY_START * left, spin = performance.now() / 900;
        ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(' + rgb + ',0.85)';
        for (let i = 0; i < 8; i++) {
          const an = spin + i * Math.PI / 4;
          ctx.beginPath(); ctx.moveTo(c.x + Math.cos(an) * r0, c.y + Math.sin(an) * r0);
          ctx.lineTo(c.x + Math.cos(an) * (r0 + 22), c.y + Math.sin(an) * (r0 + 22)); ctx.stroke();
        }
        ctx.lineCap = 'butt';
      }
      const grow = D.phase === 'result' && c === D.hit ? 1 + D.t * 1.2 : 1;
      circlePath(c.x, c.y, c.r * grow);
      ctx.fillStyle = 'rgba(' + rgb + ',0.3)'; ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgb(' + rgb + ')'; ctx.stroke();
      if (pv) {                                  // the block circle says what it will cost (after the shield)
        text('擋', c.x, c.y - c.r * 0.2, Math.round(c.r * 0.6), '#f3ead8');
        text(pv.lethal ? '會倒' : pv.n > 0 ? '-' + pv.n : '不扣血', c.x, c.y + c.r * 0.42, 22, pv.lethal ? '#ffd2c6' : '#f3ead8');
      } else text(isDodge ? '閃' : '擋', c.x, c.y + 1, Math.round(c.r * 0.8), '#f3ead8');
      ctx.globalAlpha = 1;
    }
    if (lateNow) outlined('晚一拍', MID_X, DEF.t + 90, 34, '#8fb6ff');
    ctx.restore();
  }
  if (D.all && D.phase !== 'result') {           // an attack on everyone: every status bar is in it (drawn over the dimming)
    const pl = 0.5 + 0.5 * Math.sin(performance.now() / 90);
    G.party.forEach((m, i) => {
      if (m.dead) return;
      const R = panelRow(i);
      rr(R.x - 3, R.y - 3, R.w + 6, R.h + 6, 16); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,110,90,' + (0.55 + 0.4 * pl) + ')'; ctx.stroke();
      if (i !== G.active) outlined('一起挨', R.x + R.w - 44, R.y + 20, 22, '#ffb4a4');
    });
  }
}
function drawCursor() {
  if (G.state !== 'enemy' && !(G.state === 'over' && G.def)) return;
  const c = G.cursor, held = ptr && ptr.mode === 'def';
  const fade = G.def && G.def.phase === 'result' ? Math.max(0.3, 1 - G.def.t * 2) : 1;
  ctx.globalAlpha = fade;
  circlePath(c.x, c.y + 6, CURSOR_R); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
  circlePath(c.x, c.y, CURSOR_R + (held ? 12 : 8)); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(243,234,216,' + (held ? 0.8 : 0.45) + ')'; ctx.stroke();
  const g = ctx.createRadialGradient(c.x - 9, c.y - 10, 4, c.x, c.y, CURSOR_R);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d9ccb0');
  circlePath(c.x, c.y, CURSOR_R); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
  ctx.globalAlpha = 1;
}
// ---- the header: which fight, the field's rule, one line of help ----------------------------------------------------
// A dark band behind it keeps it readable over any backdrop (fluorescent tubes, signs). The pause button (#gear) sits at
// the frame's top right (x W-104…W-16, y 16…104): nothing here goes under it. Portrait: three rows on the left, the
// help line stopping before the button. Landscape: the title and the rule on the left, the help line in the space
// between them and the button.
const BT_HEAD = { l: 32, gear: 120 };
function btFitFont(s, maxW, size, min, weight) {
  for (let z = size; z >= min; z--) { ctx.font = (weight || 700) + ' ' + z + 'px ' + FONT; if (ctx.measureText(s).width <= maxW) return z; }
  return min;
}
function btHeader() {
  const BT = G.battle, V = btView(), l = BT_HEAD.l, r = W - BT_HEAD.gear, out = { titleEnd: l, rows: 0 };
  const bottom = LAND ? 84 : 134, top = Math.min(0, V.y);
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, 'rgba(7,9,11,0.74)'); g.addColorStop(0.6, 'rgba(7,9,11,0.5)'); g.addColorStop(1, 'rgba(7,9,11,0)');
  ctx.fillStyle = g; ctx.fillRect(V.x, top, V.w, bottom - top);
  if (!BT) return out;
  const title = BT.node.label + '　' + BT.node.name + '　第 ' + (G.wave + 1) + '／' + BT.waves.length + ' 波';
  const ty = LAND ? 30 : 28, tz = btFitFont(title, (LAND ? 560 : r - l), 25, 19);
  text(title, l, ty, tz, 'rgba(243,234,216,0.86)', 'left');
  out.titleEnd = l + ctx.measureText(title).width;
  const R = btRule();
  if (R) {                                       // the rule: a small badge in its colour, the rule's own few words after it
    const extra = R.hooks && R.hooks.hud ? btCall(R.hooks.hud, BT) : '';
    const s = '場地　' + R.name + (extra ? '　' + extra : ''), col = R.color || '#f3ead8', y = LAND ? 62 : 58;
    const z = btFitFont(s, (LAND ? 520 : r - l - 16), 22, 18);
    const w = ctx.measureText(s).width;
    rr(l - 8, y - 15, w + 16, 30, 15); ctx.fillStyle = 'rgba(8,10,12,0.55)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = hexA(col.length === 7 ? col : '#f3ead8', 0.55); ctx.stroke();
    text(s, l, y + 1, z, col, 'left');
    out.titleEnd = Math.max(out.titleEnd, l + w + 8);
    out.rows = 1;
  }
  return out;
}
function drawHud() {
  const head = btHeader();
  const mb = member(), P = mb.P, D = G.def;
  let hint = '', color = 'rgba(243,234,216,0.85)';
  if (G.state === 'aim') {
    if (G.ultArmed) { hint = P.ult.name + '：' + P.ult.desc; color = P.ult.color; }
    else if (ptr && ptr.mode === 'held') hint = '放開手指，再按一次出招';
    else if (ptr && ptr.mode === 'aim') {
      const d = Math.min(Math.hypot(ptr.x - ptr.sx, ptr.y - ptr.sy), PULL_MAX), m = moveFor(d);
      if (m) { hint = m.name + '：' + m.desc; color = m.color; } else hint = teach('點敵人是普攻；往後拉，反方向對準誰就打誰');
    } else if (G.turn) {
      hint = mb.name + ' 出手：剩 ' + Math.max(0, G.turn.left).toFixed(1) + ' 秒' + teach('，點敵人普攻、往後拉放技能');
      if (G.turn.left < 1.5) color = '#ff9b8b';
    }
  } else if (G.state === 'act' && G.act) {
    const M = G.act.kind === 'move' ? G.act.m : G.act.U;
    hint = M.desc ? M.name + '：' + M.desc : M.name + '（普攻）'; color = M.color;
  } else if (G.state === 'ult') { hint = P.ult.name + '：' + P.ult.desc; color = P.ult.color; }
  else if (G.state === 'run') hint = teach('跑條上誰先碰到出手線，誰就出手');
  else if (G.pendingUlt != null && canQueueUlt()) { const q = G.party[G.pendingUlt]; hint = q.name + '的「' + q.P.ult.name + '」會在下一下攻擊前插入'; color = '#8fe3d0'; }
  else if (G.state === 'enemy' && D) {
    if (D.phase === 'tele') {
      hint = D.charge ? D.a.e.T.name + '在蓄力，下一下會更重' : D.all ? '全體攻擊！只有站前面的能閃擋' : '小心！' + D.a.act.name + '要來了';
      if (D.all || D.charge) color = '#ff9b8b';
    } else if (D.phase === 'window') hint = D.extra > 0 && D.t > settings.window ? '還來得及：晚一拍也能接'
      : teach(D.circles.some(c => c.kind === 'block') ? '攻擊打到前，把球拖進「閃」或「擋」！' : '攻擊打到前，把球拖進「閃」！');
    else hint = D.kind === 'miss' ? '撲空了' : D.kind === 'charge' ? '牠準備好了' : teach(D.kind === 'dodge' ? '閃開了，下一招更痛' : D.kind === 'block' ? '擋下了，只受一半傷害' : D.moved ? '沒進圈，吃下全部傷害' : '沒動，吃下全部傷害');
  } else if (G.state === 'enemy') hint = '敵人準備出手';
  btHint(hint, color, LAND ? { l: Math.max(head.titleEnd + 28, 420), r: W - BT_HEAD.gear - 4, y: 34, y2: 23, gap: 24, align: 'center' }
    : { l: BT_HEAD.l, r: W - BT_HEAD.gear, y: 96, y2: 84, gap: 22, align: 'left' });
  // this member's moves, bottom right
  const ready = mb.en >= ENERGY_MAX && !mb.dead;
  const same = P.s1 === P.s2 || P.s1.name === P.s2.name;   // 序章 阿拾: both pulls are 追打
  const tap = '點一下 ' + P.basic.name, pulls = same ? '往後拉 ' + P.s2.name : '短拉 ' + P.s1.name + '　長拉 ' + P.s2.name;
  // the ultimate not open yet (序章 p-1: 阿拾's lite mode; a kit can say so with ui.ultLock): no energy count for it
  const ultShut = !!(mb.ks && mb.ks.lite) || !!(P.ui && P.ui.ultLock && btCall(P.ui.ultLock, mb));
  const ult = ultShut ? '大招　之後才會用' : '大招 ' + P.ult.name + '　' + (ready ? '可以用了' : '能量 ' + mb.en + '%');
  const nx = Math.round(btNextShare(mb, false) * 100), ctr = nx ? '　下一招 +' + nx + '%' : '';
  const soft = 'rgba(243,234,216,0.8)', gold = '#ffd36b', orange = '#ffb35c';
  const lines = LAND
    ? [[tap + '　' + pulls, soft], [ult + ctr, ready && !ultShut ? gold : nx ? orange : ultShut ? 'rgba(243,234,216,0.5)' : soft]]
    : [[pulls, soft], [tap + ctr, nx ? orange : soft], [ult, ready && !ultShut ? gold : ultShut ? 'rgba(243,234,216,0.5)' : soft]];
  if (!G.act) lines.forEach(([s, c], i) => text(s, L.kitX, L.kitY[i], 24, c, 'right'));  // the move's name plate uses this corner
}
// The line of help at the top, inside A = { l, r, y, align }: it shrinks to fit (27 down to 21); still too long, it
// breaks in two (at the punctuation nearest the middle, else by width) at y2 and y2 + gap.
function btHint(s, color, A) {
  if (!s) return;
  const maxW = A.r - A.l, al = A.align || 'center', x = al === 'left' ? A.l : (A.l + A.r) / 2;
  for (let z = 27; z >= 21; z -= 2) {
    ctx.font = '700 ' + z + 'px ' + FONT;
    if (ctx.measureText(s).width <= maxW) { text(s, x, A.y, z, color, al); return; }
  }
  ctx.font = '700 21px ' + FONT;
  const mid = s.length / 2;
  let cut = -1, best = 1e9;
  for (let i = 2; i < s.length - 2; i++) if ('：，；、。　'.includes(s[i]) && Math.abs(i - mid) < best) { best = Math.abs(i - mid); cut = i + 1; }
  let lines = cut > 0 ? [s.slice(0, cut), s.slice(cut)] : null;
  if (!lines || lines.some(q => ctx.measureText(q).width > maxW)) lines = btWrap(s, maxW);
  if (lines.length > 2) lines = [lines[0], btWrapEllipsis(lines.slice(1).join(''), maxW)];
  lines.forEach((q, k) => text(q, x, A.y2 + k * A.gap, 21, color, al));
}
// The action bar along the top: everyone runs toward the line on the right; whoever touches it acts.
// A push can send an enemy back past the start (to -20%): that part is the short dark stretch on the left.
function btBarX(av) { const T = L.tl; return av >= 0 ? T.x0 + (T.x1 - T.x0) * av : T.x0 + av / -BT_PUSH_FLOOR * 34; }
function drawTimeline() {
  if (!G.battle || !L.tl) return;
  const T = L.tl, y = T.y, now = performance.now();
  ctx.lineCap = 'round';
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.moveTo(T.x0 - 34, y); ctx.lineTo(T.x1, y); ctx.stroke();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(243,234,216,0.35)';
  ctx.beginPath(); ctx.moveTo(T.x0, y); ctx.lineTo(T.x1, y); ctx.stroke();
  ctx.strokeStyle = 'rgba(224,83,63,0.45)';
  ctx.beginPath(); ctx.moveTo(T.x0 - 34, y); ctx.lineTo(T.x0, y); ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#ffd36b';
  ctx.beginPath(); ctx.moveTo(T.x1, y - 32); ctx.lineTo(T.x1, y + 32); ctx.stroke();
  ctx.lineCap = 'butt';
  text('出手', T.x1 + 10, y, 22, '#ffd36b', 'left');
  const units = [];
  for (const e of G.enemies) if (!e.dead && !e.T.object) units.push({ e, av: e.av });
  G.party.forEach((m, i) => { if (!m.dead) units.push({ m, i, av: m.av }); });
  if (G.guest) units.push({ g: G.guest, av: G.guest.av });
  const key = u => u.av + (u.m && G.turn && G.turn.i === u.i ? 1 : 0);   // the one acting on top of anyone waiting at the line
  units.sort((a, b) => key(a) - key(b));         // the ones closest to the line are drawn on top
  for (const u of units) {
    const x = btBarX(u.av);
    if (u.m) {                                   // our members: round, above the line
      const on = G.turn && G.turn.i === u.i, r = on ? 20 : 16, cy = y - 17;
      if (on) { const pl = 0.5 + 0.5 * Math.sin(now / 120); circlePath(x, cy, r + 6 + 3 * pl); ctx.fillStyle = hexA(u.m.P.color, 0.4); ctx.fill(); }
      circlePath(x, cy, r); ctx.fillStyle = u.m.P.color; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = on ? '#ffffff' : 'rgba(0,0,0,0.5)'; ctx.stroke();
      text(u.m.P.glyph, x, cy + 1, 22, '#1a1410');
      if (btStatus(u.m, 'slow')) btGlyph('slow', x + r + 6, cy - r + 2, 20);
    } else if (u.g) {                            // the helper: a diamond above the line
      const cy = y - 17, s = 15;
      ctx.beginPath(); ctx.moveTo(x, cy - s - 3); ctx.lineTo(x + s, cy); ctx.lineTo(x, cy + s + 3); ctx.lineTo(x - s, cy); ctx.closePath();
      ctx.fillStyle = u.g.P.color; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
      text(u.g.P.glyph, x, cy + 1, 22, '#1a1410');
    } else {                                     // enemies: square, below the line
      const e = u.e, hit = G.striker === e, s = hit ? 19 : 15, cy = y + 17;
      rr(x - s, cy - s, s * 2, s * 2, 7); ctx.fillStyle = e.T.color; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = hit ? '#ff7b6b' : e.charged ? '#F07A2A' : 'rgba(110,20,20,0.8)'; ctx.stroke();
      text(e.T.name[0], x, cy + 1, 22, '#1a1410');
      if (e.slow) btGlyph('slow', x + s + 8, cy + s - 2, 20);
    }
  }
  if (G.state === 'aim' && G.turn && !G.ultArmed) {   // the member's time: a ring around the hero runs down
    const f = clamp(G.turn.left / G.turn.dur, 0, 1), h = G.hero, R = HERO_R + 18;
    ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    circlePath(h.x, h.y, R); ctx.stroke();
    ctx.strokeStyle = G.turn.left < 1.5 ? '#ff7b6b' : '#f3ead8'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(h.x, h.y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); ctx.stroke();
    ctx.lineCap = 'butt';
  }
}
function drawBanner() {
  const B = G.banner, D = G.def;
  if (B && !(ptr && ptr.mode === 'aim') && !(D && D.phase === 'window') && G.state !== 'ult' && G.state !== 'intro' && G.state !== 'story' && !G.act) {
    const side = !LAND && G.battle, x0 = side ? PANEL.x + PANEL.w + 16 : 60, x1 = side ? W - 16 : W - 60;  // portrait fight: beside the status bars
    const al = Math.min(1, B.t * 5, (B.dur - B.t) * 4), bw = Math.min(600, x1 - x0), cx = (x0 + x1) / 2, inner = bw - 40;
    // the title shrinks to fit; the line under it wraps (two lines, 27 down to 22; a third only if nothing else fits)
    // and the box grows with it
    const tz = btFitFont(B.text, inner, 50, 30, 900);
    let sz = 27, lines = [];
    if (B.sub) for (sz = 27; sz >= 22; sz--) { ctx.font = '400 ' + sz + 'px ' + FONT; lines = btWrap(B.sub, inner); if (lines.length <= 2) break; }
    if (lines.length > 3) lines = [lines[0], lines[1], btWrapEllipsis(lines.slice(2).join(''), inner)];
    const lh = sz + 8, subH = lines.length ? (lines.length - 1) * lh + sz : 0;
    const h = Math.max(130, 23 + tz + (lines.length ? 13 + subH : 0) + 17), top = L.bannerY - 65 - Math.max(0, h - 130) / 2;
    ctx.globalAlpha = Math.max(0, al);
    rr(cx - bw / 2, top, bw, h, 20); ctx.fillStyle = 'rgba(12,18,15,0.84)'; ctx.fill();
    outlined(B.text, cx, top + 23 + tz / 2, tz, '#ffd36b');
    lines.forEach((q, k) => text(q, cx, top + 23 + tz + 13 + sz / 2 + k * lh, sz, '#f3ead8', 'center', 400));
    ctx.globalAlpha = 1;
  }
}
// ---- attack scenes and ultimates: whoever registered a drawing for it, else the old drawings ----
// Order: the move's own fx.draw, then FX.act[style] (effects), then the stand-in here, then drawActFx (anim.fx can borrow a style).
const BT_ACT_FX = {
  aid: { draw(A) {                               // a move on a teammate: a green line to their status bar, a cross that blooms
    const m = A.ally, i = m ? G.party.indexOf(m) : -1;
    if (i < 0) return;
    const R = panelRow(i), x = R.x + 38, y = R.y + R.h / 2, h = G.hero, t = A.t, hit = A.anim.hit[0];
    const p = clamp(t / hit, 0, 1), fade = clamp((A.dur - t) / 0.3, 0, 1);
    ctx.globalAlpha = fade;
    ctx.lineWidth = 6; ctx.strokeStyle = hexA(A.m.color, 0.7); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(h.x, h.y - HERO_R); ctx.lineTo(h.x + (x - h.x) * p, h.y - HERO_R + (y - h.y + HERO_R) * p); ctx.stroke();
    if (t > hit) {
      const g = easeOut(clamp((t - hit) / 0.25, 0, 1)), s = 14 + 22 * g;
      ctx.fillStyle = A.m.color;
      ctx.fillRect(x - s * 0.3, y - s, s * 0.6, s * 2); ctx.fillRect(x - s, y - s * 0.3, s * 2, s * 0.6);
    }
    ctx.lineCap = 'butt'; ctx.globalAlpha = 1;
  } },
};
const BT_NEEDS_MAIN = { dash: 1, slash: 1, shards: 1, spike: 1, burst: 1, slam: 1, gust: 1, blades: 1 };
function btFx() { return (typeof FX !== 'undefined' && FX) || DD.FX || null; }
function btFxHas(F, style) { return !!(F && style && ((F.act && F.act[style]) || (F.acts && F.acts[style]))); }
function drawActLayer() {
  const A = G.act;
  if (!A) return;
  const F = btFx(), M = A.kind === 'move' ? A.m : A.U;
  const mine = BT_ACT_FX[A.style] && !(M.fx && M.fx.draw) && !btFxHas(F, A.style) && !btFxHas(F, A.anim.fx);
  if (mine) { btCall(BT_ACT_FX[A.style].draw, A, ctx, A.t); return; }
  if (F && typeof F.defAct === 'function') {     // the effects lane's drawActFx knows FX.act, M.fx, anim.fx and a generic version
    try { drawActFx(); } catch (err) { console.error('[戰鬥] 招式特效出錯：' + A.style, err); }
    return;
  }
  // older effects file: registered drawings first, then the style it borrows (anim.fx), then the old switch
  const reg = F && F.act, own = (M.fx && M.fx.draw) || (reg && reg[A.style] && reg[A.style].draw);
  if (own) { btCall(own, A, ctx, A.t); return; }
  const alias = A.anim.fx || A.style;
  if (alias !== A.style && reg && reg[alias] && reg[alias].draw) { btCall(reg[alias].draw, A, ctx, A.t); return; }
  if (BT_NEEDS_MAIN[alias] && !A.target) return;
  const keep = A.style;
  A.style = alias;
  try { drawActFx(); } catch (err) { console.error('[戰鬥] 招式特效出錯：' + keep, err); } finally { A.style = keep; }
}
function btActLift(e) {
  const A = G.act;
  if (!A) return 0;
  const F = btFx();
  if (F && typeof F.defAct === 'function') return enemyLift(e) || 0;
  const f = F && F.act && F.act[A.style] && F.act[A.style].lift;
  if (f) return btCall(f, A, e) || 0;
  return enemyLift(e) || 0;
}
function drawUltLayer() {
  const u = G.ult;
  if (!u || G.state !== 'ult') return;
  const Mo = DD.ultModes[u.kind];
  if (Mo && Mo.draw) { btCall(Mo.draw, u, ctx); return; }
  if (u.kind === 'line' || u.kind === 'link' || u.kind === 'steer') { drawUlt(); return; }
  const f = BT_ULT_DRAW[u.kind];
  if (f) f(u, performance.now());
}
// stand-in drawings for the new drag modes (effects can replace them with DD.ultModes[mode].draw)
const BT_ULT_DRAW = {
  hold(u, now) {
    const p = clamp(u.t / (u.need || 1), 0, 1), done = p >= 1;
    const V = btView(); ctx.fillStyle = 'rgba(224,83,63,' + (0.08 + 0.12 * p) + ')'; ctx.fillRect(V.x, V.y, V.w, V.h);
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; circlePath(u.x, u.y, 70); ctx.stroke();
    ctx.strokeStyle = done ? '#ffd36b' : u.U.color; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(u.x, u.y, 70, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); ctx.stroke(); ctx.lineCap = 'butt';
    outlined(done ? '放開！' : '按住…', u.x, u.y - 100, 34, done ? '#ffd36b' : '#f3ead8');
  },
  press(u, now) {
    const e = u.target;
    if (!e) { outlined('按住一隻敵人', u.x, u.y - 60, 30, u.U.color); return; }
    const p = clamp(u.t / 0.2, 0, 1), pl = 0.5 + 0.5 * Math.sin(now / 90);
    ctx.lineWidth = 8; ctx.strokeStyle = hexA(u.U.color, 0.5 + 0.5 * pl);
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); ctx.stroke();
    outlined(p >= 1 ? '放開拍下去' : '按住', e.x, e.y - e.r - 70, 32, u.U.color);
  },
  bar(u, now) {
    const T = L.tl, y = T.y, k = clamp(-u.dx / 110, 0, 1);
    ctx.globalAlpha = 0.35 + 0.5 * k;
    for (const e of G.enemies) {
      if (e.dead || e.T.object) continue;
      const x0 = btBarX(e.av), x1 = btBarX(Math.max(BT_PUSH_FLOOR, e.av - 0.4 * k));
      ctx.lineWidth = 4; ctx.strokeStyle = u.U.color;
      ctx.beginPath(); ctx.moveTo(x0, y + 40); ctx.lineTo(x1, y + 40); ctx.stroke();
      rr(x1 - 12, y + 28, 24, 24, 6); ctx.fillStyle = hexA(e.T.color, 0.7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    outlined(k >= 1 ? '放開　全體往後排' : '往左拖：敵人的跑條往後退', MID_X, y + 96, 30, u.U.color);
  },
  swipe(u, now) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = 12; ctx.strokeStyle = hexA(u.U.color, 0.35); strokePath(u.pts, 1);
    ctx.lineWidth = 4; ctx.strokeStyle = u.U.color; strokePath(u.pts, 1);
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    const end = u.pts[u.pts.length - 1];
    outlined(u.target ? '劃掉「' + u.target.T.name + '」' : '橫劃過一隻敵人', end.x, end.y - 40, 28, u.U.color);
  },
};
