'use strict';
// ---- the encounter: slow motion, link the entry skills in one stroke, then they fire --------------------------
// F 升級：遭遇的一下、手指劃過的光帶、連上時的光圈、三個全連的那一刻、進場技發動的光柱。文字和規則都沒變。
function drawIntro() {
  const I = G.intro, now = performance.now();
  FX.ensure();
  introFxEvents(I);
  ctx.fillStyle = 'rgba(8,10,14,' + (I.phase === 'slow' ? 0.2 + 0.35 * Math.min(1, I.t / 0.8) : 0.62) + ')';
  ctx.fillRect(0, 0, W, H);
  // slow-motion: faint lines rushing toward the middle, warm at the edges
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const s = Math.hypot(W, H) * 1.6;
  ctx.globalAlpha = I.phase === 'slow' ? 0.22 : 0.1;
  ctx.translate(W / 2, H / 2); ctx.rotate(now / 9000);
  ctx.drawImage(FX.tint(FX.tex.focus, '#f3ead8'), -s / 2, -s / 2, s, s);
  ctx.restore();
  ctx.save(); ctx.globalAlpha = 0.55; ctx.drawImage(FX.tint(FX.tex.vignette, '#000000'), -40, -40, W + 80, H + 80); ctx.restore();
  if (I.phase === 'slow') {
    const p = Math.min(1, I.t / 0.25), y = H * 0.28;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 * (1 - p * 0.5);
    const gs = 420 * (1.3 - 0.3 * p); ctx.drawImage(FX.tint(FX.tex.glow, '#ff8b6b'), W / 2 - gs / 2, y - gs / 4, gs, gs / 2); ctx.restore();
    outlined('遭遇！', W / 2, y, 64 + 30 * (1 - FX.ease.back(p)), '#ff8b6b');
    text('怪物撲上來了……', W / 2, y + 66, 28, '#f3ead8');
    return;
  }
  const mem = introMembers();
  mem.forEach((i, k) => { const P = introPos(k); drawMini(P.x, P.y, P.k, G.party[i].P, P.run, now); });
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (I.linked.length > 1) {                      // the chain between linked skills: a band of light with pulses running along it
    const pts = I.linked.map(k => bubblePos(k));
    FX.ribbon(ctx, pts, 1, 16, '#ffd36b', 0.85);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 3; j++) {
      const q = introPointOn(pts, ((now / 700) + j / 3) % 1);
      ctx.globalAlpha = 0.9; ctx.drawImage(FX.tint(FX.tex.glow, '#ffe2a0'), q.x - 30, q.y - 30, 60, 60);
    }
    ctx.restore();
  }
  if (I.phase === 'link' && I.pts.length > 1) {   // the stroke the finger draws, a spark at its tip
    FX.ribbon(ctx, I.pts, 1, 18, '#ffd36b', 0.9);
    const e = I.pts[I.pts.length - 1];
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9;
    ctx.drawImage(FX.tint(FX.tex.glow, '#ffd36b'), e.x - 40, e.y - 40, 80, 80); ctx.restore();
    if (Math.random() < 0.6 * FX.q) FX.emit({ img: FX.tint(FX.tex.spark, '#ffe2a0'), x: e.x, y: e.y, vx: FX.rand(-160, 160), vy: FX.rand(-160, 160), life: 0.3, size: 6, size1: 1, stretch: 0.03, drag: 4 });
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  if (I.phase !== 'link' || I.t >= 0.4) mem.forEach((i, k) => drawBubble(k, G.party[i].P, now));
  const y0 = L.introHintY;
  if (I.phase === 'link') {
    const held = ptr && ptr.mode === 'held';
    outlined(held ? '先放開手指' : '一筆劃過頭上的「進場技」', W / 2, y0, 40, '#ffd36b');
    text('連到的會發動，三個全連效果 1.5 倍', W / 2, y0 + 48, 26, '#f3ead8', 'center', 400);
    const left = clamp(1 - (I.t - 0.5) / LINK_TIME, 0, 1);
    bar(W / 2 - 200, y0 + 80, 400, 14, left, left > 0.3 ? '#ffd36b' : '#ff7b6b');
  } else {
    const n = I.linked.length, full = n === 3, k = Math.min(1, I.t / 0.22);
    if (full) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6 * (1 - 0.4 * k);
      const gs = 560; ctx.drawImage(FX.tint(FX.tex.glow, '#ffd36b'), W / 2 - gs / 2, y0 - gs / 5, gs, gs / 2.5); ctx.restore();
    }
    outlined(full ? '全連！效果 1.5 倍' : n ? '進場技發動' : '沒有連到進場技', W / 2, y0, (full ? 44 + 22 * (1 - FX.ease.back(k)) : 44), n ? '#ffd36b' : '#f3ead8');
    if (I.t > I.goDur - 0.55) outlined('戰鬥開始！', W / 2, y0 + 62, 50 + 14 * (1 - FX.ease.back(Math.min(1, (I.t - (I.goDur - 0.55)) / 0.2))), '#ffffff');
  }
}
// moments in the intro that get a burst of light and a sound (the stroke linking a bubble, all three linked, each skill firing)
function introFxEvents(I) {
  if (!I._fx) I._fx = { n: 0, full: false, fired: new Set(), hit: false };
  const F = I._fx, mem = introMembers();
  if (I.phase === 'slow' && !F.hit) {
    F.hit = true;
    FX.flash({ mode: 'add', color: '#ff8b6b', a: 0.25, dur: 0.12 });
    FX.ring(W / 2, H * 0.28, 30, Math.max(W, H) * 0.5, { color: '#ff8b6b', thin: true, dur: 0.45 });
  }
  while (F.n < I.linked.length) {
    const k = I.linked[F.n++], b = bubblePos(k), P = G.party[mem[k]] && G.party[mem[k]].P, col = (P && P.color) || '#ffd36b';
    FX.ring(b.x, b.y, 40, 150, { color: '#ffd36b', thin: true, dur: 0.3, sq: 0.66 });
    FX.emit({ img: FX.tint(FX.tex.glow, col), x: b.x, y: b.y, life: 0.3, size: 260, size1: 140, fin: 0, fp: 1.5 });
    FX.sparks(b.x, b.y, 12, '#ffe2a0', { v: 420, grav: 200 });
    FX.shake(0.12);
    DD.bus.emit('fx:link', { k, n: F.n });
  }
  if (I.phase === 'go' && I.full && !F.full) {     // all three: everything flares at once
    F.full = true;
    FX.flash({ mode: 'add', color: '#ffd36b', a: 0.42, dur: 0.22 });
    FX.shake(0.35);
    for (const k of I.linked) { const b = bubblePos(k); FX.ring(b.x, b.y, 30, 260, { color: '#ffd36b', dur: 0.5, sq: 0.66 }); }
    FX.speedLines({ x: W / 2, y: L.introHintY, a: 0.4, dur: 0.5, color: '#ffd36b' });
    DD.bus.emit('fx:linkFull', {});
  }
  if (I.phase === 'go') I.linked.forEach((k, n) => {
    if (F.fired.has(k) || I.t < 0.35 + n * 0.35) return;
    F.fired.add(k);
    const b = bubblePos(k), P = introPos(k), m = G.party[mem[k]], col = (m && m.P.color) || '#ffd36b';
    FX.draw((g, u) => {                              // a column of light from the skill down onto its member
      const w = 90 * P.k * (1 - 0.6 * u), top = b.y - 60, bot = P.y + 60 * P.k;
      const gr = g.createLinearGradient(0, top, 0, bot);
      gr.addColorStop(0, FX.rgba(col, 0)); gr.addColorStop(0.4, FX.rgba(col, 0.6 * (1 - u))); gr.addColorStop(1, FX.rgba('#ffffff', 0.35 * (1 - u)));
      g.fillStyle = gr; g.fillRect(b.x - w / 2, top, w, bot - top);
    }, 0.45);
    FX.ring(P.x, P.y + 40 * P.k, 30, 220 * P.k, { color: col, thin: true, dur: 0.4, sq: 0.3 });
    FX.preset('motes', P.x, P.y, { color: FX.light(col, 0.4), n: 10, r: 80 * P.k, up: 0.8 });
  });
}
function introPointOn(pts, share) {
  let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let left = total * share;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], s = Math.hypot(b.x - a.x, b.y - a.y) || 1; if (left <= s) return { x: a.x + (b.x - a.x) * left / s, y: a.y + (b.y - a.y) * left / s }; left -= s; }
  return pts[pts.length - 1];
}
// A member running in for the fight, seen from behind like in battle.
function drawMini(x, y, k, P, run, now) {
  y += run ? -Math.abs(Math.sin(now / 70)) * 12 * k : Math.sin(now / 400) * 3 * k;
  const skin = P.color, cloth = shade(P.color, 0.62), sw = run ? Math.sin(now / 70) * 30 * k : 0;
  ctx.beginPath(); ctx.ellipse(x, y + 232 * k, 120 * k, 26 * k, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
  ctx.lineCap = 'round'; ctx.lineWidth = 24 * k; ctx.strokeStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(x - 58 * k, y + 80 * k); ctx.lineTo(x - 112 * k, y + 170 * k + sw);
  ctx.moveTo(x + 58 * k, y + 80 * k); ctx.lineTo(x + 112 * k, y + 170 * k - sw);
  ctx.stroke(); ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(x - 44 * k, y + 40 * k); ctx.quadraticCurveTo(x - 100 * k, y + 120 * k, x - 96 * k, y + 226 * k);
  ctx.lineTo(x + 96 * k, y + 226 * k); ctx.quadraticCurveTo(x + 100 * k, y + 120 * k, x + 44 * k, y + 40 * k);
  ctx.closePath(); ctx.fillStyle = cloth; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke();
  drawEars(P.ears, x, y, k * 0.78, skin);
  ctx.beginPath(); ctx.ellipse(x, y, 60 * k, 56 * k, 0, 0, Math.PI * 2);
  ctx.fillStyle = skin; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
}
// An entry skill over a member's head: breathes while it waits, lights up in the member's colour once linked.
function drawBubble(k, P, now) {
  const I = G.intro, b = bubblePos(k), on = I.linked.includes(k), E = P.entry;
  let s = 1, fire = 0;
  if (I.phase === 'go' && on) {
    const tt = I.t - (0.35 + I.linked.indexOf(k) * 0.35);
    if (tt > 0) { s = 1 + 0.25 * Math.max(0, 1 - tt / 0.3); fire = Math.max(0, 1 - tt / 0.4); }
  }
  const pl = 0.5 + 0.5 * Math.sin(now / 150 + k);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (!on && I.phase === 'link') {               // a soft glow saying "touch me"
    ctx.globalAlpha = 0.35 + 0.3 * pl; const gs = 250 + 30 * pl;
    ctx.drawImage(FX.tint(FX.tex.glow, P.color), b.x - gs / 2, b.y - gs * 0.36, gs, gs * 0.72);
  } else if (on) {
    ctx.globalAlpha = 0.55 + 0.25 * pl + 0.4 * fire; const gs = 300 * s + 200 * fire;
    ctx.drawImage(FX.tint(FX.tex.glow, '#ffd36b'), b.x - gs / 2, b.y - gs * 0.36, gs, gs * 0.72);
  }
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(b.x, b.y, 88 * s, 56 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = on ? P.color : 'rgba(18,26,22,0.92)'; ctx.fill();
  ctx.lineWidth = on ? 6 : 4; ctx.strokeStyle = on ? '#ffd36b' : P.color; ctx.stroke();
  if (on) {                                       // a light rim turning round the linked bubble
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,240,200,0.8)';
    const a0 = now / 260 + k; ctx.beginPath(); ctx.ellipse(b.x, b.y, 88 * s + 7, 56 * s + 7, 0, a0, a0 + 1.4); ctx.stroke(); ctx.restore();
  }
  text('進場技', b.x, b.y - 22 * s, 24, on ? 'rgba(26,20,16,0.8)' : 'rgba(243,234,216,0.7)');
  text(E.name, b.x, b.y + 12 * s, 30, on ? '#1a1410' : '#f3ead8');
  if (I.phase === 'go' && on) outlined(E.desc, b.x, b.y + 56 * s + 22, 25, '#f3ead8');
}

// ---- in another timeline: its backdrop, the jump there, and the monsters leaping in ---------------
// The wave the fight really opens with: G.run.waves (DD.data.waves[node] first, see flow.js startNode), not node.waves.
// Each one is K3's own drawing (DD.foeArt: the zombies, 暴走的阿拾 …); an unknown kind falls back to a plain round body.
function introWave() {
  const R = G.run || {}, w = (R.waves && R.waves[0]) || (R.node && R.node.waves && R.node.waves[0]) || [];
  return w.slice(0, (SLOTS && SLOTS.length) || 3).map(k => (TYPES[k] ? k : 'claw'));
}
function drawIntroFoes() {
  const I = G.intro, p = I.phase === 'slow' ? Math.min(1, I.t / 0.8) : 1, e = 1 - Math.pow(1 - p, 2), now = performance.now();
  const art = DD.foeArt, tl = G.run && G.run.tl, k3 = DD.k3 || {};
  const modern = !tl || (k3.isModern ? !!k3.isModern(tl) : tl.id === 'modern');
  const wave = introWave();
  wave.map((k, j) => ({ k, j, S: SLOTS[j] || SLOTS[SLOTS.length - 1] })).sort((a, b) => a.S.y - b.S.y).forEach(({ k, j, S }) => {   // the farther ones first
    const T = TYPES[k], R = T.r * S.s, still = !!T.object;
    const r = Math.max(1, R * (still ? 1 : 0.45 + 0.55 * e));
    const x = still ? S.x : W / 2 + (S.x - W / 2) * e, y = still ? S.y : S.y - 220 * (1 - e) - Math.sin(p * Math.PI) * 60;
    if (!still && p < 1) {                         // where it will land: a shadow waiting on the ground
      ctx.beginPath(); ctx.ellipse(S.x, S.y + R * 0.98, Math.max(0, R * 0.9 * e), Math.max(0, R * 0.26 * e), 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,' + 0.3 * e + ')'; ctx.fill();
    }
    let ok = false;
    if (art && (!art.has || art.has(k))) {
      try { ok = !!art.draw(ctx, k, x, y, r, { t: now, seed: j + 1, old: !modern }); } catch (err) { ok = false; }
      ctx.globalAlpha = 1;
    }
    if (ok) return;
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.95, r, 0, 0, Math.PI * 2); ctx.fillStyle = T.color; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
    for (const sg of [-1, 1]) { circlePath(x + sg * r * 0.32, y - r * 0.12, r * 0.12); ctx.fillStyle = '#1a1410'; ctx.fill(); }
  });
  if (I.phase !== 'slow' && !I._foesLanded) {     // they hit the ground: dust under each
    I._foesLanded = true;
    wave.forEach((k, j) => { const T = TYPES[k], S = SLOTS[j] || SLOTS[SLOTS.length - 1]; if (!T.object) FX.dust(S.x, S.y + T.r * S.s, 3, { r: T.r * S.s, size: T.r * S.s * 1.4, v: 90 }); });
  }
}

// ---- drawing the story scenes ------------------------------------------------------------------------
