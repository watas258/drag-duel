'use strict';
function drawBoard() {
  const tl = G.battle && G.battle.tl;
  if (tl) drawBackdrop(tl); else { ctx.fillStyle = '#18221c'; ctx.fillRect(0, 0, W, H); }
  rr(ARENA.l, ARENA.t, ARENA.r - ARENA.l, ARENA.b - ARENA.t, 18);
  ctx.fillStyle = tl ? tl.arena : '#21302a'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = tl ? hexA(tl.edge, 0.7) : '#3d5447'; ctx.stroke();
}
function drawEnemies() {
  const list = G.enemies.slice().sort((a, b) => a.y - b.y);   // the farther ones first
  for (const e of list) drawEnemy(e);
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
  if (!e.dead) btDrawFoeHead(e, x, y, now);
  const by = y + e.r * 1.08 + 26;
  if (mine && D.phase === 'tele') {               // what it is about to do, under it
    const act = D.a.act, tag = D.charge ? '　蓄力' : D.all ? '　全體' : '';
    outlined(act.name + tag + '！', x, by + 4, 30, D.charge ? '#F07A2A' : '#ff8b6b');
  } else text(e.T.name + ' ' + Math.max(0, Math.ceil(e.hp)), x, by, 24, 'rgba(243,234,216,0.9)');
  ctx.globalAlpha = 1;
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
  if (e.shield > 0) {                            // its own shield: a pale strip over the bar
    rr(bx, by - 6, bw * Math.min(1, e.shield / Math.max(20, e.maxHp * 0.3)), 6, 3); ctx.fillStyle = '#cfe3f0'; ctx.fill();
  }
  const ticks = [];
  for (const m of G.party) if (!m.dead && m.P.ui.barTicks) { const t = btCall(m.P.ui.barTicks, e); if (t) ticks.push(...t); }
  if (ticks.length && !e.T.object) {
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(243,234,216,0.75)';
    for (const t of ticks) { const tx = bx + bw * t; ctx.beginPath(); ctx.moveTo(tx, by - 2); ctx.lineTo(tx, by + 14); ctx.stroke(); }
  }
  const sub = e.T.ui && e.T.ui.subBar ? btCall(e.T.ui.subBar, e) : null;
  if (sub) bar(bx, by + 15, bw, 5, sub.v, sub.color || '#F2B45A');
  let cell = null;                               // a kit's number at the bar's right end (老鍾's ledger)
  for (const m of G.party) if (!m.dead && m.P.ui.foeCell && !cell) cell = btCall(m.P.ui.foeCell, e);
  if (!cell && e.T.ui && e.T.ui.cell) cell = btCall(e.T.ui.cell, e);
  if (cell) {
    const cw = 40, cx = bx + bw + 4;
    rr(cx, by - 8, cw, 28, 8); ctx.fillStyle = 'rgba(14,16,20,0.92)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = cell.color || '#D9E04A'; ctx.stroke();
    text(cell.text, cx + cw / 2, by + 6, 22, cell.color || '#f3ead8');
  }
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
      x = R.x + R.w + 12 + w / 2 + (p.avatar ? 34 : 0); y = R.y + R.h / 2 - k * 32;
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
// The line above the bars: the team's shield (and who gave it), and any kit's counter (晴哥's record).
function btDrawTopLine(now) {
  if (!G.battle) return;
  let x = PANEL.x + 4;
  const y = PANEL.y - 20;
  ctx.globalAlpha = partyDim;
  if (G.shield > 0) {
    const fl = G.shieldFlash > 0 && Math.sin(now / 50) > 0;   // just changed: it blinks bright
    btPopIcon('shield', x + 10, y, null);
    ctx.font = '900 24px ' + FONT;
    const s = '護盾 ' + G.shield, w = ctx.measureText(s).width;
    outlined(s, x + 26, y, 24, fl ? '#ffffff' : '#cfe3f0', 'left');
    x += 26 + w + 10;
    if (G.shieldFrom && G.shieldFrom.P) { btAvatar(G.shieldFrom.P, x + 12, y, 13, false); x += 34; }
  }
  for (const m of G.party) {
    if (m.dead || !m.P.ui.topBar) continue;
    const t = btCall(m.P.ui.topBar, m);
    if (!t) continue;
    ctx.font = '700 22px ' + FONT;
    const w = ctx.measureText(t.text).width;
    text(t.text, x + 4, y - 2, 22, t.color || '#f3ead8', 'left');
    if (t.v != null) bar(x + 4, y + 11, w, 5, clamp(t.v, 0, 1), t.color || '#8fe3d0');
    x += w + 22;
  }
  ctx.globalAlpha = 1;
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
  bar(R.x + 76, cy - 4, R.w - 132, 12, m.hp / m.maxHp, m.hpFlash > 0 ? '#c8f5b8' : m.hp > m.maxHp * 0.3 ? '#8fcf7a' : '#ff7b6b');
  const lock = !m.dead && U.energyLock ? btCall(U.energyLock, m) : false;
  bar(R.x + 76, cy + 16, R.w - 88, 10, m.en / ENERGY_MAX, lock ? '#5f6b78' : full ? '#ffd36b' : m.enFlash > 0 ? '#a9dcff' : '#6fb7e8');
  if (lock) { ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(243,234,216,0.35)'; rr(R.x + 76, cy + 16, R.w - 88, 10, 5); ctx.stroke(); }
  ctx.globalAlpha = (m.dead ? 0.45 : 1) * partyDim;
  if (!m.dead) {
    const bad = m.st.filter(s => (DD.statusKinds[s.kind] || {}).bad !== false).slice(0, 2);   // bottom right of the face: bad ones
    bad.forEach((s, k) => btDrawStatus(s, ax + 22 - k * 26, ay + 24 + k * 4, 26, 'us'));
    const nx = Math.round(btNextShare(m, false) * 100), icon = U.buffIcon ? btCall(U.buffIcon, m) : null;   // bottom left: the gold one
    if (nx > 0 || icon) btBuffPill(R.x + 3, ay + 26, nx, icon);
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
  outlined(row >= 0 ? '給' + q.name : '放到隊友的狀態欄上', R.x + R.w + 14, R.y + R.h / 2, 26, mv.color, 'left');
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
    if (q.main) outlined('目標', e.x, e.y + e.r * 1.08 + 56, 24, m.color);
  }
}
function drawArm(S, F, bend, cloth, skin, k) {
  const L1 = 92 * k, L2 = 88 * k, reach = L1 + L2 - 2;
  let fx = F.x, fy = F.y, dx = fx - S.x, dy = fy - S.y, d = Math.hypot(dx, dy) || 1;
  if (d > reach) { fx = S.x + dx / d * reach; fy = S.y + dy / d * reach; dx = fx - S.x; dy = fy - S.y; d = reach; }
  d = Math.max(d, 8);
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const ex = S.x + dx / d * a - dy / d * hh * bend, ey = S.y + dy / d * a + dx / d * hh * bend;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(S.x, S.y); ctx.lineTo(ex, ey); ctx.lineTo(fx, fy);
  ctx.lineWidth = 34 * k; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  ctx.lineWidth = 26 * k; ctx.strokeStyle = cloth; ctx.stroke();
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  circlePath(fx, fy, 19 * k); ctx.fillStyle = skin; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
  return { x: fx, y: fy };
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
function drawHeroBody() {
  const h = G.hero, mb = member(), P = mb.P, k = HERO_R / 74;
  if (!h.fl) return;
  const ox = h.dodgeT > 0 ? -80 * k * Math.sin(Math.min(1, 1 - h.dodgeT / 0.4) * Math.PI) : 0;
  const oy = h.enter > 0 ? 380 * k * Math.pow(h.enter / 0.5, 2) : 0;   // the next member rises into place
  const x = h.x + ox, y = h.y + oy;
  const skin = h.hurt > 0 ? '#ff8b7b' : h.flash > 0 ? '#fff6e6' : P.color;
  const cloth = h.hurt > 0 ? '#c56f60' : shade(P.color, 0.62);
  ctx.globalAlpha = h.dodgeT > 0 ? 0.75 : 1;
  const SL = { x: x - 88 * k, y: y + 96 * k }, SR = { x: x + 88 * k, y: y + 96 * k };
  const FL = drawArm(SL, { x: h.fl.x + ox, y: h.fl.y + oy }, -1, cloth, skin, k);   // arms first: seen from behind they sit behind the body
  const FR = drawArm(SR, { x: h.fr.x + ox, y: h.fr.y + oy }, 1, cloth, skin, k);
  // body seen from behind, running off the bottom of the screen; while rushing in it shrinks to a whole small body
  const full = Math.max(H * 1.1, y + 200 * k), bot = full + (y + 330 * k - full) * heroShort, bw = (160 - 40 * heroShort) * k;
  ctx.beginPath();
  ctx.moveTo(x - 58 * k, y + 52 * k);
  ctx.quadraticCurveTo(x - 150 * k, y + 150 * k, x - bw, bot - 50 * k * heroShort);
  ctx.quadraticCurveTo(x, bot + 30 * k * heroShort, x + bw, bot - 50 * k * heroShort);
  ctx.quadraticCurveTo(x + 150 * k, y + 150 * k, x + 58 * k, y + 52 * k);
  ctx.closePath();
  ctx.fillStyle = cloth; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke();
  drawEars(P.ears, x, y, k, skin);
  ctx.beginPath(); ctx.ellipse(x, y, HERO_R * 1.08, HERO_R, 0, 0, Math.PI * 2); // back of the head: no face
  ctx.fillStyle = skin; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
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
  ctx.quadraticCurveTo(x + 34, y + 32, x + 20, y + 14); ctx.closePath(); ctx.fillStyle = shade(P.color, 0.62); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  drawEars(P.ears, x, y, k, P.color);
  circlePath(x, y, 24); ctx.fillStyle = P.color; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.arc(x, y, 33, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = P.color; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, 33, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(g.av, 0, 1)); ctx.stroke(); ctx.lineCap = 'butt';
  ctx.font = '700 22px ' + FONT;
  const lw = ctx.measureText(g.name + '　幫手').width + 16;
  rr(x - lw / 2, y + 52, lw, 28, 10); ctx.fillStyle = 'rgba(12,18,15,0.8)'; ctx.fill();
  text(g.name + '　幫手', x, y + 66, 22, P.color);
}
// Where the incoming attack is: it travels from the attacker to the hero while the window runs.
function attackPath(e) { return { sx: e.x, sy: e.y + e.r * 1.08 + 70, ex: HOME.x + 24, ey: HOME.y - HERO_R * 0.5 }; }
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
  const w = (D.all ? 52 : 34) * size, h = 50 * size;             // an attack on everyone comes as a wide wave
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
  ctx.fillRect(0, 0, W, H);
  if (live || !D) {
    ctx.fillStyle = 'rgba(80,160,255,' + 0.06 * a + ')'; ctx.fillRect(DEF.l, DEF.t, MID_X - DEF.l, DEF.b - DEF.t);
    ctx.fillStyle = 'rgba(255,160,70,' + 0.06 * a + ')'; ctx.fillRect(MID_X, DEF.t, DEF.r - MID_X, DEF.b - DEF.t);
    const lx = LAND ? PANEL.x + PANEL.w + 24 : DEF.l + 14;      // landscape: start right of the status bars
    if (tut.on) {                                // teaching labels: only until the tutorial is done
      text('← 閃避', lx, DEF.t + 16, 30, 'rgba(120,190,255,' + 0.95 * a + ')', 'left');
      text('格擋 →', DEF.r - 14, DEF.t + 16, 30, 'rgba(255,180,100,' + 0.95 * a + ')', 'right');
      text('不受傷，下一招 +30%', lx, DEF.t + 50, 24, 'rgba(243,234,216,' + 0.7 * a + ')', 'left', 400);
      text('受一半傷害', DEF.r - 14, DEF.t + 50, 24, 'rgba(243,234,216,' + 0.7 * a + ')', 'right', 400);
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
function drawHud() {
  const BT = G.battle;
  if (BT) {
    text(BT.node.label + '　' + BT.node.name + '　第 ' + (G.wave + 1) + '／' + BT.waves.length + ' 波', 36, 44, 26, 'rgba(243,234,216,0.8)', 'left');
    const R = btRule();
    if (R) {
      const extra = R.hooks && R.hooks.hud ? btCall(R.hooks.hud, BT) : '';
      text('場地　' + R.name + (extra ? '　' + extra : ''), 36, 76, 22, R.color || '#f3ead8', 'left');
    }
  }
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
    } else if (D.phase === 'window') hint = D.extra > 0 && D.t > settings.window ? '還來得及：晚一拍也能接' : teach('攻擊打到前，把球拖進「閃」或「擋」！');
    else hint = D.kind === 'miss' ? '撲空了' : D.kind === 'charge' ? '牠準備好了' : teach(D.kind === 'dodge' ? '閃開了，下一招更痛' : D.kind === 'block' ? '擋下了，只受一半傷害' : D.moved ? '沒進圈，吃下全部傷害' : '沒動，吃下全部傷害');
  } else if (G.state === 'enemy') hint = '敵人準備出手';
  btHint(hint, color);
  // this member's moves, bottom right
  const ready = mb.en >= ENERGY_MAX && !mb.dead;
  const tap = '點一下 ' + P.basic.name, pulls = '短拉 ' + P.s1.name + '　長拉 ' + P.s2.name;
  const ult = '大招 ' + P.ult.name + '　' + (ready ? '可以用了' : '能量 ' + mb.en + '%');
  const nx = Math.round(btNextShare(mb, false) * 100), ctr = nx ? '　下一招 +' + nx + '%' : '';
  const soft = 'rgba(243,234,216,0.8)', gold = '#ffd36b', orange = '#ffb35c';
  const lines = LAND
    ? [[tap + '　' + pulls, soft], [ult + ctr, ready ? gold : nx ? orange : soft]]
    : [[pulls, soft], [tap + ctr, nx ? orange : soft], [ult, ready ? gold : soft]];
  if (!G.act) lines.forEach(([s, c], i) => text(s, L.kitX, L.kitY[i], 24, c, 'right'));  // the move's name plate uses this corner
}
// The line of help at the top: shrinks to fit, and past 22 it breaks in two at the punctuation nearest the middle.
function btHint(s, color) {
  if (!s) return;
  const maxW = LAND ? 680 : W - 60;
  let size = 27;
  ctx.font = '700 ' + size + 'px ' + FONT;
  let w = ctx.measureText(s).width;
  if (w > maxW) { size = Math.max(22, Math.floor(27 * maxW / w)); ctx.font = '700 ' + size + 'px ' + FONT; w = ctx.measureText(s).width; }
  if (w <= maxW) { text(s, L.hintX, L.hintY, size, color); return; }
  const mid = s.length / 2;
  let cut = -1, best = 1e9;
  for (let i = 2; i < s.length - 2; i++) if ('：，；、。　'.includes(s[i]) && Math.abs(i - mid) < best) { best = Math.abs(i - mid); cut = i + 1; }
  if (cut < 0) cut = Math.ceil(mid);
  const y0 = L.hintY - (LAND ? 20 : 16);
  text(s.slice(0, cut), L.hintX, y0, 22, color);
  text(s.slice(cut), L.hintX, y0 + 26, 22, color);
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
    const al = Math.min(1, B.t * 5, (B.dur - B.t) * 4), bw = Math.min(600, x1 - x0), cx = (x0 + x1) / 2;
    ctx.globalAlpha = Math.max(0, al);
    rr(cx - bw / 2, L.bannerY - 65, bw, 130, 20); ctx.fillStyle = 'rgba(12,18,15,0.82)'; ctx.fill();
    outlined(B.text, cx, L.bannerY - 17, 50, '#ffd36b');
    if (B.sub) text(B.sub, cx, L.bannerY + 35, 27, '#f3ead8', 'center', 400);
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
    ctx.fillStyle = 'rgba(224,83,63,' + (0.08 + 0.12 * p) + ')'; ctx.fillRect(0, 0, W, H);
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
