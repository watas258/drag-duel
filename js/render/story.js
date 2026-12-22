'use strict';
function drawJump() {
  const J = G.jump, t = J.t;
  if (t < 0.8) {                                     // over the street: a crack in time opens and floods the screen
    drawWorld();                                     // (it paints past the frame, and leaves the clip off)
    const V = bleedView();
    const p = t / 0.8, r = seeded(91), len = H * 0.95 * Math.min(1, p * 1.5), pts = [];
    ctx.fillStyle = 'rgba(4,10,12,' + 0.55 * p + ')'; ctx.fillRect(V.x, V.y, V.w, V.h);
    for (let i = 0; i <= 14; i++) pts.push({ x: W / 2 + (i % 2 ? 1 : -1) * (8 + r() * 26) * Math.min(1, p * 2), y: H / 2 - len / 2 + len * i / 14 });
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const [lw, col] of [[34 + 80 * p, 'rgba(127,240,224,0.18)'], [12 + 30 * p, 'rgba(255,211,107,0.45)'], [4 + 8 * p, '#fffbe8']]) {
      ctx.lineWidth = lw; ctx.strokeStyle = col;
      ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
    }
    ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
    if (p > 0.55) { ctx.fillStyle = 'rgba(255,250,232,' + (p - 0.55) / 0.45 + ')'; ctx.fillRect(V.x, V.y, V.w, V.h); }
    return;
  }
  const tl = J.tl, N = J.node, q = (t - 0.8) / (JUMP_T - 0.8), y = H * 0.44;   // the other side: where, and which photo
  const on = bleedBegin(), V = bleedView();
  if (V.w > W + 1 || V.h > H + 1) {                // past the frame: the same night, a plain wash of it
    const g = ctx.createLinearGradient(0, V.y, 0, V.y + V.h);
    g.addColorStop(0, (tl.sky && tl.sky[0]) || '#0b0f18'); g.addColorStop(1, tl.ground || '#22252d');
    ctx.fillStyle = g; ctx.fillRect(V.x, V.y, V.w, V.h);
  }
  bleedEnd(on);
  drawBackdrop(tl);
  ctx.globalAlpha = Math.max(0, Math.min(1, q * 4, (1 - q) * 3));
  text(N.ch.n + '　' + tl.era + '・' + tl.name, W / 2, y - 66, 26, tl.color, 'center', 700);
  outlined(N.name, W / 2, y, 72, '#fff6e2');
  ctx.fillStyle = '#e8c882'; ctx.fillRect(W / 2 - 40, y + 54, 80, 3);
  ctx.globalAlpha = 1;
  if (q < 0.4) { const V2 = bleedView(); ctx.fillStyle = 'rgba(255,250,232,' + (1 - q / 0.4) + ')'; ctx.fillRect(V2.x, V2.y, V2.w, V2.h); }
}
// The first wave's monsters leaping in, in slow motion (behind the entry-skill link).
function wrapText(str, maxW, size, weight) {
  ctx.font = weight + ' ' + size + 'px ' + FONT;
  const rows = [];
  let cur = '';
  for (const chr of str) {
    if (cur && ctx.measureText(cur + chr).width > maxW && !'，。、！？」』…）—'.includes(chr)) { rows.push(cur); cur = chr; }
    else cur += chr;
  }
  if (cur) rows.push(cur);
  return rows;
}
// The story's background: the photo's place (painted once and kept), rain on top, and the dark pooling where
// the dialogue box sits. Painted over the whole screen, not only the 720×1280 frame. (The words, names and
// stand-ins are HTML: js/ui/world-story.js.)
const storyBg = { key: '', cv: null };
function storyPlate(sc, w, h) {
  const k = [sc.kind, sc.node, sc.name, sc.seed, Math.round(w), Math.round(h)].join('|');
  if (storyBg.key !== k) {
    const cv = storyBg.cv || document.createElement('canvas'), d = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(2, Math.round(w * d)); cv.height = Math.max(2, Math.round(h * d));
    const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
    try { drawPlace(c, sc, w, h, 0, { still: true, noRain: true, soft: document.body.classList.contains('eco') }); }
    catch (e) { c.fillStyle = '#12171d'; c.fillRect(0, 0, w, h); }
    storyBg.cv = cv; storyBg.key = k;
  }
  return storyBg.cv;
}
// The place itself comes from K3's backdrops (DD.k3.bg: the market door, the freezer aisle, the arcade, the avenue,
// the lobby, the room …, the same ones the fights stand in), painted over the whole screen; their own rain, lamps
// and the stuck door move. Without them: the older painted plate (drawPlace) and its rain.
function storyK3(sc, V) {
  const bg = DD.k3 && DD.k3.bg;
  if (!bg || !sc || !sc.kind || typeof bg.draw !== 'function') return false;
  ctx.save(); ctx.translate(V.x, V.y);
  let ok = false;
  try { ok = !!bg.draw(sc, ctx, V.w, V.h); } catch (e) { ok = false; }
  ctx.restore();
  return ok;
}
function drawStory() {
  const S = G.story;
  if (!S) return;
  const on = bleedBegin(), V = bleedView(), now = performance.now();
  const k3 = storyK3(S.scene, V);
  if (!k3) ctx.drawImage(storyPlate(S.scene, V.w, V.h), V.x, V.y, V.w, V.h);
  ctx.save(); ctx.translate(V.x, V.y);
  const P = { c: ctx, cw: V.w, ch: V.h, u: Math.min(V.w, V.h) / 720, hy: V.h * (V.h > V.w * 1.2 ? 0.44 : 0.5), vx: V.w / 2, t: now, sc: S.scene };
  P.at = (xn, d) => ({ x: P.vx + xn * P.cw * 0.55 * d, y: P.hy + (P.ch - P.hy) * d });
  const k = S.scene.kind, pl = (S.scene.node === 'c1-2' && k === 'market' && /冷凍/.test(S.scene.name || '')) ? ((now / 400) % 2 < 1 ? 1 : 0) : 0;
  if (pl) { ctx.fillStyle = 'rgba(255,60,40,' + (k3 ? 0.08 : 0.06) + ')'; ctx.fillRect(0, 0, V.w, V.h); }   // the alarm's light, on and off
  if (k === 'typhoon' && (now / 1000) % 9 < 0.12) { ctx.fillStyle = 'rgba(190,210,235,0.10)'; ctx.fillRect(0, 0, V.w, V.h); }
  if (!k3) placeRain(P, k === 'room' ? 0.25 : k === 'typhoon' ? 1.4 : 1);
  ctx.restore();
  const g = ctx.createLinearGradient(0, V.y, 0, V.y + V.h);
  g.addColorStop(0, 'rgba(6,8,10,0.5)'); g.addColorStop(0.42, 'rgba(6,8,10,0.08)'); g.addColorStop(1, 'rgba(6,8,10,0.88)');
  ctx.fillStyle = g; ctx.fillRect(V.x, V.y, V.w, V.h);
  if (S.lines[S.i] && S.lines[S.i][0] === 'sys') { ctx.fillStyle = 'rgba(6,8,10,0.4)'; ctx.fillRect(V.x, V.y, V.w, V.h); }
  bleedEnd(on);
}
// A speaker seen from the front, chest up. The one talking is lit; the other waits in the dark.
function drawBust(sp, P, lit, talking, side, now) {
  const k = P.k * (lit ? 1 : 0.94), R = 92 * k, x = P.x, y = P.y + (lit ? Math.sin(now / 520) * 3 : 16);
  ctx.globalAlpha = lit ? 1 : 0.42;
  ctx.beginPath(); ctx.ellipse(x, y + R * 1.75, R * 1.18, R * 1.05, 0, 0, Math.PI * 2);   // shoulders
  ctx.fillStyle = shade(sp.color, 0.55); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  if (sp.helmet) { ctx.fillStyle = '#e0b84a'; ctx.fillRect(x - R, y + R * 1.12, R * 2, R * 0.16); }   // the delivery jacket's stripe
  if (sp.clock) {                                // the bureau's pocket watch
    circlePath(x + R * 0.45, y + R * 1.45, R * 0.2); ctx.fillStyle = '#f4ecd8'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#c9a45a'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + R * 0.45, y + R * 1.45); ctx.lineTo(x + R * 0.45, y + R * 1.3); ctx.strokeStyle = '#2a2420'; ctx.stroke();
  }
  if (!sp.helmet) drawEars(sp.ears, x, y, R / 75, sp.color);
  circlePath(x, y, R); ctx.fillStyle = sp.color; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x, y + R * 0.34, R * 0.48, R * 0.32, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,248,232,0.32)'; ctx.fill();  // muzzle
  const blink = (now / 1000 + side * 1.7) % 3.6 < 0.12;
  for (const sg of [-1, 1]) {
    const ex = x + sg * R * 0.34, ey = y - R * 0.02;
    if (blink) { ctx.lineWidth = 4; ctx.strokeStyle = '#1a1410'; ctx.beginPath(); ctx.moveTo(ex - R * 0.1, ey); ctx.lineTo(ex + R * 0.1, ey); ctx.stroke(); continue; }
    ctx.beginPath(); ctx.ellipse(ex, ey, R * 0.1, sp.clock ? R * 0.07 : R * 0.14, 0, 0, Math.PI * 2); ctx.fillStyle = '#1a1410'; ctx.fill();
    circlePath(ex - R * 0.03, ey - R * 0.05, R * 0.035); ctx.fillStyle = '#ffffff'; ctx.fill();
  }
  ctx.beginPath(); ctx.ellipse(x, y + R * 0.22, R * 0.08, R * 0.055, 0, 0, Math.PI * 2); ctx.fillStyle = '#2a1e16'; ctx.fill();   // nose
  ctx.beginPath();
  if (talking && Math.sin(now / 70) > 0) { ctx.ellipse(x, y + R * 0.42, R * 0.09, R * 0.07, 0, 0, Math.PI * 2); ctx.fillStyle = '#5a2a22'; ctx.fill(); }
  else { ctx.moveTo(x - R * 0.1, y + R * 0.4); ctx.quadraticCurveTo(x, y + R * 0.47, x + R * 0.1, y + R * 0.4); ctx.lineWidth = 3; ctx.strokeStyle = '#2a1e16'; ctx.stroke(); }
  if (sp.helmet) {                               // 阿拾's delivery helmet
    ctx.beginPath(); ctx.arc(x, y - R * 0.08, R * 1.06, Math.PI * 1.04, Math.PI * 1.96); ctx.closePath();
    ctx.fillStyle = '#e0b84a'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
    rr(x - R * 0.86, y - R * 0.42, R * 1.72, R * 0.16, R * 0.08); ctx.fillStyle = '#2a2a30'; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x - R * 0.5, y - R * 0.86, R * 0.36, R * 0.12);
  }
  ctx.globalAlpha = 1;
}

// ---- the places, painted (the story's background and the album's photos) -----------------------------------
//   drawPlace(c, scene, cw, ch, now, o): a wet night street, an arcade, a room, the supermarket, the lobby door.
//   Each photo also gets its own things (scene.node): the stuck automatic door, the freezer aisle, the cans in
//   the road, the dented shutter. o.still: a photo (no flicker); o.soft: no canvas blur (power saving).
const PLACE_PROPS = {};                          // node id -> fn(c, P) for that photo's own things
function placeLight(c, x, y, r, col, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hexA(col, a)); g.addColorStop(0.35, hexA(col, a * 0.35)); g.addColorStop(1, hexA(col, 0));
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}
function placeReflect(c, P, x, w, col, a) {        // a light's long blurred streak on the wet ground
  const g = c.createLinearGradient(0, P.hy, 0, P.ch);
  g.addColorStop(0, hexA(col, a)); g.addColorStop(0.55, hexA(col, a * 0.35)); g.addColorStop(1, hexA(col, 0));
  c.save(); if (!P.soft) c.filter = 'blur(' + Math.round(6 * P.u) + 'px)';
  c.fillStyle = g; c.beginPath(); c.moveTo(x - w * 0.3, P.hy); c.lineTo(x + w * 0.3, P.hy); c.lineTo(x + w, P.ch); c.lineTo(x - w, P.ch); c.closePath(); c.fill();
  c.restore();
}
function drawPlace(c, sc, cw, ch, now, o) {
  o = o || {};
  const kind = sc.kind || 'street', u = Math.min(cw, ch) / 720, hy = ch * (ch > cw * 1.2 ? 0.44 : 0.5), vx = cw / 2;
  const r = seeded((sc.seed || 7) * 3 + 1), t = o.still ? 3000 : now;
  const P = { c, cw, ch, u, hy, vx, r, t, soft: !!o.soft, still: !!o.still, sc };
  P.at = (xn, d) => ({ x: vx + xn * cw * 0.55 * d, y: hy + (ch - hy) * d });   // on the ground: xn across, d in depth (0 far, 1 near)
  const sky = sc.sky || ['#0a0e14', '#222a36'], ground = sc.ground || '#1d2128';
  if (kind === 'room') { drawRoom(P); if (!o.noRain) placeRain(P, 0.25); return; }
  // sky and the far city
  let g = c.createLinearGradient(0, 0, 0, hy);
  g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]);
  c.fillStyle = g; c.fillRect(0, 0, cw, hy + 2);
  if (kind === 'typhoon' && !o.still && (t / 1000) % 9 < 0.12) { c.fillStyle = 'rgba(190,210,235,0.12)'; c.fillRect(0, 0, cw, hy); }   // far lightning
  for (const [k, col, hm] of [[0.55, '#0b0f16', 0.55], [1, '#06080c', 0.8]]) {   // two rows of buildings, the near one darker
    let x = -r() * 60 * u;
    while (x < cw) {
      const w = (60 + r() * 110) * u * k, h = (80 + r() * 260) * u * hm;
      c.fillStyle = col; c.fillRect(x, hy - h, w + 1, h + 2);
      if (k === 1) for (let yy = hy - h + 14 * u; yy < hy - 12 * u; yy += 22 * u) for (let xx = x + 8 * u; xx < x + w - 10 * u; xx += 18 * u) {
        const q = r();
        if (q < 0.05) { c.fillStyle = 'rgba(240,206,130,0.55)'; c.fillRect(xx, yy, 7 * u, 9 * u); }
        else if (q < 0.08) { c.fillStyle = 'rgba(140,170,200,0.25)'; c.fillRect(xx, yy, 7 * u, 9 * u); }
      }
      x += w + r() * 14 * u;
    }
  }
  // the wet ground
  g = c.createLinearGradient(0, hy, 0, ch);
  g.addColorStop(0, shade(ground, 1.05)); g.addColorStop(0.3, shade(ground, 0.8)); g.addColorStop(1, shade(ground, 0.42));
  c.fillStyle = g; c.fillRect(0, hy, cw, ch - hy);
  if (kind !== 'market' || sc.node !== 'c1-2') {     // kerbs and lane marks running away
    c.strokeStyle = 'rgba(200,210,220,0.10)'; c.lineWidth = 3 * u;
    for (const xn of [-1, 1]) { const a = P.at(xn, 0), b = P.at(xn, 1.2); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    c.strokeStyle = 'rgba(214,190,110,0.16)'; c.lineWidth = 4 * u;
    for (let d = 0.08; d < 1.1; d += 0.16) { const a = P.at(0, d), b = P.at(0, d + 0.07); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
  }
  // the arcades (騎樓) down both sides: the shop fronts inside (a few still lit), the floors above with their
  // windows, and the pillars getting bigger as they come closer
  if (kind === 'typhoon' || kind === 'street') {
    const quad = (a, b, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(b[2], b[3]); c.lineTo(a[2], a[3]); c.closePath(); c.fill(); };
    for (const sd of [-1, 1]) {
      const xn = sd * 1.15, top = d => P.at(xn, d).y - (ch * 0.62 * d + 30 * u * d * 4), roof = d => P.at(xn, d).y - ch * 2.4 * d - 30 * u;
      const col = d => { const q = P.at(xn, d); return [q.x, top(d), q.x, q.y]; };
      quad(col(0.03), col(1.6), '#0c1015');                       // the arcade: dark, with the shop fronts at the back
      for (let k = 0; k < 7; k++) {                             // shop fronts: most shut, a few with a light left on
        const d0 = 0.08 + k * 0.19, d1 = d0 + 0.15, lit = (k * 7 + (sc.seed || 1) + (sd > 0 ? 3 : 0)) % 4 === 0;
        const a = P.at(xn, d0), b = P.at(xn, d1), h0 = (ch * 0.62 * d0) * 0.8, h1 = (ch * 0.62 * d1) * 0.8;
        if (lit) {                                              // a lit shop: warm at the floor, fading up into the dark
          const lg = c.createLinearGradient(0, a.y - h0, 0, a.y);
          lg.addColorStop(0, 'rgba(255,196,120,0.04)'); lg.addColorStop(1, 'rgba(255,196,120,0.24)');
          quad([a.x, a.y - h0, a.x, a.y], [b.x, b.y - h1, b.x, b.y], lg);
        } else quad([a.x, a.y - h0, a.x, a.y], [b.x, b.y - h1, b.x, b.y], 'rgba(150,160,170,0.06)');
        if (!lit) { c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = Math.max(1, 2 * u * d1); for (let t2 = 0.2; t2 < 1; t2 += 0.2) { c.beginPath(); c.moveTo(a.x, a.y - h0 * t2); c.lineTo(b.x, b.y - h1 * t2); c.stroke(); } }
      }
      const fa = P.at(xn, 0.03), fb = P.at(xn, 1.6);
      quad([fa.x, roof(0.03), fa.x, top(0.03)], [fb.x, roof(1.6), fb.x, top(1.6)], '#080b0f');   // the floors above
      for (let k = 0; k < 9; k++) for (let f = 1; f < 6; f++) {  // their windows, a few lit
        const d = 0.06 + k * 0.13, q = P.at(xn, d), ww = 14 * u * d * 4, wh = 20 * u * d * 4, y = top(d) - f * 70 * u * d * 4;
        const r2 = (k * 13 + f * 7 + (sd > 0 ? 5 : 0) + (sc.seed || 0)) % 17;
        if (y < -wh) continue;
        c.fillStyle = r2 === 0 ? 'rgba(240,200,130,0.55)' : r2 < 3 ? 'rgba(120,150,180,0.16)' : 'rgba(0,0,0,0.25)';
        c.fillRect(q.x - (sd > 0 ? ww * 1.6 : -ww * 0.6), y, ww, wh);
      }
      c.fillStyle = 'rgba(0,0,0,0.5)';                         // the arcade's ceiling edge
      c.beginPath(); c.moveTo(fa.x, top(0.03)); c.lineTo(fb.x, top(1.6)); c.lineTo(fb.x, top(1.6) + 26 * u * 6); c.lineTo(fa.x, top(0.03) + 2 * u); c.closePath(); c.fill();
      const sg = P.at(sd * 1.0, 0.42), sw = 40 * u * 0.42 * 4, sh = 150 * u * 0.42 * 4, sx = sg.x - (sd > 0 ? 0 : sw), sy = top(0.42) - sh * 0.2;
      c.fillStyle = sd > 0 ? '#3a1f1c' : '#1c2a3a'; c.fillRect(sx, sy, sw, sh);                   // a shop sign sticking out
      c.fillStyle = sd > 0 ? 'rgba(255,120,90,0.55)' : 'rgba(120,190,255,0.5)'; c.fillRect(sx, sy + sh * 0.08, sw, sh * 0.22);
      for (let k = 0; k < 7; k++) {                             // the pillars
        const d = 0.1 + k * 0.19, q = P.at(sd * 1.1, d), w = 46 * u * d + 3 * u, h = q.y - top(d);
        const pg = c.createLinearGradient(q.x - w / 2, 0, q.x + w / 2, 0);
        pg.addColorStop(0, '#05070a'); pg.addColorStop(sd > 0 ? 0.2 : 0.8, '#1c222a'); pg.addColorStop(1, '#040507');
        c.fillStyle = pg; c.fillRect(q.x - w / 2, q.y - h, w, h);
      }
    }
  }
  // puddles: the wet road keeps bits of the sky and the lights
  if (kind !== 'room') {
    const r3 = seeded((sc.seed || 7) + 5);
    for (let k = 0; k < 9; k++) {
      const q = P.at(r3() * 1.6 - 0.8, 0.15 + r3() * 0.8), rw = (60 + r3() * 90) * u * (0.3 + q.y / ch), rh = rw * 0.18;
      const g2 = c.createRadialGradient(q.x, q.y, 0, q.x, q.y, rw);
      g2.addColorStop(0, 'rgba(150,175,200,0.13)'); g2.addColorStop(1, 'rgba(150,175,200,0)');
      c.fillStyle = g2; c.beginPath(); c.ellipse(q.x, q.y, rw, rh, 0, 0, Math.PI * 2); c.fill();
    }
  }
  // this photo's own things (only while the story is still where the photo was taken), and the light here
  const nd = sc.node && typeof NODES !== 'undefined' ? NODES.find(n => n.id === sc.node) : null;
  const prop = (nd && nd.kind === kind && PLACE_PROPS[sc.node]) || PLACE_PROPS['kind:' + kind];
  if (prop && prop.under) prop(c, P);
  const L = placeLights(P);
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const l of L) { placeLight(c, l.x, l.y, l.r, l.col, l.a); if (l.y < P.ch * 0.98) placeReflect(c, P, l.x, l.w || 30 * u, l.col, l.a * 0.55); }
  c.restore();
  if (prop && !prop.under) prop(c, P);
  if (!o.noRain) placeRain(P, kind === 'typhoon' ? 1.4 : 1);
  const v = c.createRadialGradient(cw / 2, ch * 0.48, Math.min(cw, ch) * 0.3, cw / 2, ch * 0.48, Math.hypot(cw, ch) * 0.62);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.5)');
  c.fillStyle = v; c.fillRect(0, 0, cw, ch);
}
// Where the light comes from in each kind of place.
function placeLights(P) {
  const { cw, u, hy, sc, t } = P, kind = sc.kind, pl = P.still ? 1 : 0.85 + 0.15 * Math.sin(t / 300);
  if (kind === 'typhoon') return [{ x: cw * 0.5, y: hy - 30 * u, r: 300 * u, col: '#6eebd7', a: 0.28 * pl, w: 40 * u }, { x: cw * 0.5, y: hy - 10 * u, r: 120 * u, col: '#ffd86b', a: 0.35 * pl, w: 24 * u }];
  if (kind === 'street') return [{ x: cw * 0.2, y: hy - 160 * u, r: 220 * u, col: '#ffce82', a: 0.3, w: 34 * u }, { x: cw * 0.78, y: hy - 110 * u, r: 160 * u, col: '#ffce82', a: 0.22, w: 26 * u },
    { x: cw * 0.52, y: hy - 8 * u, r: 90 * u, col: '#8fd0ff', a: 0.16, w: 18 * u }];
  if (kind === 'market') return sc.node === 'c1-2' ? [{ x: cw * 0.5, y: hy - 40 * u, r: 260 * u, col: '#9ff3ea', a: 0.22, w: 50 * u }]
    : [{ x: cw * 0.5, y: hy - 60 * u, r: 360 * u, col: '#c9f2e8', a: 0.26 * pl, w: 120 * u }];
  if (kind === 'lobby') return [{ x: cw * 0.5, y: hy - 230 * u, r: 220 * u, col: '#ffc97a', a: 0.32 * pl, w: 60 * u }];
  return [];
}
function placeRain(P, k) {
  const { c, cw, ch, u, hy, t } = P, r = seeded(31);
  c.strokeStyle = 'rgba(190,210,235,0.2)'; c.lineWidth = 1.6 * u;
  c.beginPath();
  for (let i = 0; i < 90 * k; i++) {
    const x = (r() * cw + t / 3 * (0.8 + r() * 0.4)) % (cw + 60) - 30, y = (r() * ch + t / 1.2) % ch, len = (18 + r() * 18) * u;
    c.moveTo(x, y); c.lineTo(x - len * 0.3, y + len);
  }
  c.stroke();
  c.strokeStyle = 'rgba(200,220,240,0.22)'; c.lineWidth = 1.2 * u;   // drops landing: little rings on the ground
  for (let i = 0; i < 26 * k; i++) {
    const d = 0.08 + r() * 0.95, p = P.at(r() * 2.4 - 1.2, d), ph = ((t / 700 + r()) % 1), rad = (4 + 14 * ph) * u * (0.4 + d);
    c.globalAlpha = 1 - ph; c.beginPath(); c.ellipse(p.x, p.y, rad, rad * 0.32, 0, 0, Math.PI * 2); c.stroke();
  }
  c.globalAlpha = 1;
}
// A room in the building (p-2's end, p-3's start): the window taped in a 米, rain outside, a small lamp.
function drawRoom(P) {
  const { c, cw, ch, u, t } = P;
  let g = c.createLinearGradient(0, 0, 0, ch);
  g.addColorStop(0, '#15130f'); g.addColorStop(0.7, '#221d17'); g.addColorStop(1, '#0d0b09');
  c.fillStyle = g; c.fillRect(0, 0, cw, ch);
  const wy = ch * 0.62; c.fillStyle = '#17130f'; c.fillRect(0, wy, cw, ch - wy);            // the floor
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 2 * u; for (let y = wy + 30 * u; y < ch; y += 36 * u) { c.beginPath(); c.moveTo(0, y); c.lineTo(cw, y); c.stroke(); }
  const W2 = Math.min(cw * 0.5, 360 * u), H2 = W2 * 1.05, x = cw * 0.56 - W2 / 2, y = ch * 0.2;     // the window
  g = c.createLinearGradient(0, y, 0, y + H2); g.addColorStop(0, '#1d2c3a'); g.addColorStop(1, '#0d1620');
  c.fillStyle = g; c.fillRect(x, y, W2, H2);
  c.save(); c.beginPath(); c.rect(x, y, W2, H2); c.clip();
  c.strokeStyle = 'rgba(170,200,230,0.22)'; c.lineWidth = 1.4 * u; const r = seeded(5);
  c.beginPath(); for (let i = 0; i < 40; i++) { const xx = x + ((r() * W2 + t / 4) % W2), yy = y + ((r() * H2 + t / 1.5) % H2); c.moveTo(xx, yy); c.lineTo(xx - 5 * u, yy + 18 * u); } c.stroke();
  c.restore();
  c.strokeStyle = '#3a2e22'; c.lineWidth = 12 * u; c.strokeRect(x, y, W2, H2);
  c.strokeStyle = 'rgba(222,206,170,0.75)'; c.lineWidth = 8 * u; c.lineCap = 'round';                  // the tape: a 米, a bit crooked
  c.beginPath(); c.moveTo(x + 10 * u, y + 12 * u); c.lineTo(x + W2 - 14 * u, y + H2 - 8 * u); c.moveTo(x + W2 - 10 * u, y + 14 * u); c.lineTo(x + 12 * u, y + H2 - 12 * u);
  c.moveTo(x + W2 / 2 + 6 * u, y + 8 * u); c.lineTo(x + W2 / 2 - 4 * u, y + H2 - 8 * u); c.moveTo(x + 8 * u, y + H2 / 2 - 6 * u); c.lineTo(x + W2 - 8 * u, y + H2 / 2 + 4 * u); c.stroke();
  c.lineCap = 'butt';
  c.save(); c.globalCompositeOperation = 'lighter';
  placeLight(c, x + W2 / 2, y + H2 / 2, W2 * 0.9, '#7fa8d0', 0.12);
  placeLight(c, cw * 0.16, wy - 40 * u, 260 * u, '#ffbf6a', 0.32 * (P.still ? 1 : 0.92 + 0.08 * Math.sin(t / 500)));   // a small lamp on the floor
  c.restore();
  c.fillStyle = '#2b241c'; c.fillRect(cw * 0.12, wy - 52 * u, 34 * u, 52 * u);                          // the lamp's base
  c.fillStyle = '#ffd690'; c.fillRect(cw * 0.12 + 6 * u, wy - 70 * u, 22 * u, 22 * u);
  c.fillStyle = '#0f0c09'; c.beginPath(); c.moveTo(cw * 0.62, ch); c.lineTo(cw * 0.7, wy + 40 * u); c.lineTo(cw + 10, wy + 20 * u); c.lineTo(cw + 10, ch); c.fill();   // the bed's edge
  c.fillStyle = '#a7aeb5'; c.beginPath(); c.ellipse(cw * 0.36, wy + 70 * u, 16 * u, 7 * u, 0, 0, Math.PI * 2); c.fill();   // the thermos lid on the floor
}
// ---- each photo's own things ----
PLACE_PROPS['p-1'] = (c, P) => {                 // the delivery scooter under the arcade, its box, the address slip
  const p = P.at(0.62, 0.34), u = P.u * 0.34 * 2.4;
  c.fillStyle = '#0a0c10';
  c.beginPath(); c.ellipse(p.x - 60 * u, p.y, 36 * u, 36 * u, 0, 0, Math.PI * 2); c.ellipse(p.x + 90 * u, p.y, 36 * u, 36 * u, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(p.x - 90 * u, p.y - 20 * u); c.lineTo(p.x + 120 * u, p.y - 20 * u); c.lineTo(p.x + 100 * u, p.y - 90 * u); c.lineTo(p.x - 40 * u, p.y - 70 * u); c.closePath(); c.fill();
  c.fillStyle = '#5a4a20'; c.fillRect(p.x - 110 * u, p.y - 160 * u, 90 * u, 80 * u);            // the delivery box, yellow gone dark in the rain
  c.fillStyle = 'rgba(224,184,74,0.35)'; c.fillRect(p.x - 110 * u, p.y - 160 * u, 90 * u, 10 * u);
};
PLACE_PROPS['p-2'] = (c, P) => {                 // a shutter with a hole punched in it
  const u = P.u * 0.4 * 2.2, p = P.at(-0.98, 0.4), w = 150 * u, h = 190 * u;
  c.fillStyle = '#2a2e33'; c.fillRect(p.x - w, p.y - h, w, h);
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2 * u; for (let y = p.y - h + 10 * u; y < p.y; y += 12 * u) { c.beginPath(); c.moveTo(p.x - w, y); c.lineTo(p.x, y); c.stroke(); }
  c.fillStyle = '#050608'; c.beginPath(); c.ellipse(p.x - w * 0.45, p.y - h * 0.4, 30 * u, 24 * u, 0.4, 0, Math.PI * 2); c.fill();
};
PLACE_PROPS['c1-1'] = (c, P) => {                // the supermarket's glass front, the automatic door stuck half open, blue fire
  const { u, cw, hy, t } = P, fw = Math.min(cw * 0.9, 900 * u), x0 = cw / 2 - fw / 2, top = hy - 260 * u;
  c.fillStyle = '#0f1716'; c.fillRect(x0, top, fw, 260 * u);
  for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#c04a3a' : '#e9e2d0'; c.fillRect(x0 + i * fw / 8, top - 26 * u, fw / 8 + 1, 26 * u); }   // the sign band, red and white
  const g = c.createLinearGradient(0, top, 0, hy); g.addColorStop(0, 'rgba(160,230,215,0.28)'); g.addColorStop(1, 'rgba(160,230,215,0.08)');
  c.fillStyle = g; c.fillRect(x0 + 10 * u, top + 10 * u, fw - 20 * u, 250 * u);
  c.strokeStyle = 'rgba(10,16,15,0.9)'; c.lineWidth = 6 * u; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(x0 + i * fw / 6, top); c.lineTo(x0 + i * fw / 6, hy); c.stroke(); }
  const dw = 120 * u, jit = P.still ? 0 : Math.sin(t / 60) * 3 * u;                       // the door: one panel shut, one stuck half way, shaking
  c.fillStyle = 'rgba(200,240,232,0.18)'; c.fillRect(cw / 2 - dw, top + 20 * u, dw * 0.55, 240 * u); c.fillRect(cw / 2 + dw * 0.3 + jit, top + 20 * u, dw * 0.7, 240 * u);
  c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(cw / 2 - dw * 0.45, top + 20 * u, dw * 0.75, 240 * u);
  for (let i = 0; i < 5; i++) {                  // blue fire on the ones lying by the door, no smoke
    const p = P.at(-0.7 + i * 0.36 + (i % 2) * 0.1, 0.32 + (i % 3) * 0.12), f = P.still ? 1 : 0.8 + 0.2 * Math.sin(t / 120 + i);
    c.fillStyle = 'rgba(20,24,30,0.85)'; c.beginPath(); c.ellipse(p.x, p.y, 40 * u, 12 * u, 0, 0, Math.PI * 2); c.fill();
    c.save(); c.globalCompositeOperation = 'lighter'; placeLight(c, p.x, p.y - 10 * u, 50 * u, '#5a86e0', 0.5 * f); c.restore();
    c.fillStyle = 'rgba(140,180,255,0.8)'; c.beginPath(); c.moveTo(p.x - 8 * u, p.y - 4 * u); c.quadraticCurveTo(p.x, p.y - 34 * u * f, p.x + 8 * u, p.y - 4 * u); c.fill();
  }
};
PLACE_PROPS['c1-2'] = (c, P) => {                // inside: the freezer aisle, a tube light that flickers, the alarm's red light
  const { u, cw, ch, hy, t } = P;
  c.fillStyle = '#0b1010'; c.fillRect(0, 0, cw, hy);
  c.strokeStyle = 'rgba(160,200,195,0.07)'; c.lineWidth = 2 * u;          // floor tiles
  for (let xn = -2; xn <= 2; xn += 0.25) { const a = P.at(xn, 0), b = P.at(xn, 1.3); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
  for (let d = 0.05; d < 1.3; d *= 1.35) { const a = P.at(-3, d), b = P.at(3, d); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
  const fl = P.still ? 1 : ((t / 90) % 23 < 2 ? 0.25 : 1);
  for (let i = 0; i < 5; i++) {                  // tube lights on the ceiling, running away
    const d = 0.15 + i * 0.22, a = P.at(-0.25, d), b = P.at(0.25, d), y = hy - (hy * 0.9) * d;
    c.fillStyle = 'rgba(220,250,245,' + (i === 2 ? 0.55 * fl : 0.55) + ')'; c.fillRect(a.x, y, b.x - a.x, 6 * u * (0.5 + d));
  }
  for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) {   // freezer cases down both sides, glowing
    const d0 = 0.1 + i * 0.26, d1 = d0 + 0.22, a = P.at(sd * 0.75, d0), b = P.at(sd * 0.75, d1), h0 = 260 * u * d0 + 20 * u, h1 = 260 * u * d1 + 20 * u;
    const out0 = P.at(sd * 1.4, d0), out1 = P.at(sd * 1.4, d1);
    c.fillStyle = '#1d2a2b'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(out1.x, out1.y); c.lineTo(out0.x, out0.y); c.closePath(); c.fill();
    const g = c.createLinearGradient(0, a.y - h0, 0, a.y); g.addColorStop(0, 'rgba(150,240,230,0.45)'); g.addColorStop(1, 'rgba(150,240,230,0.12)');
    c.fillStyle = g; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(b.x, b.y - h1); c.lineTo(a.x, a.y - h0); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(10,20,20,0.9)'; c.lineWidth = 4 * u * d1; c.stroke();
  }
  const al = P.still ? 1 : ((t / 400) % 2 < 1 ? 1 : 0.2), ap = P.at(0, 0.02);   // the alarm at the far end
  c.save(); c.globalCompositeOperation = 'lighter'; placeLight(c, ap.x, ap.y - 120 * u, 120 * u, '#ff4a3a', 0.5 * al); c.restore();
  c.fillStyle = '#ff5a4a'; c.fillRect(ap.x - 6 * u, ap.y - 126 * u, 12 * u, 10 * u);
  const cp = P.at(-0.25, 0.4);                   // carts stacked into a wall
  c.strokeStyle = 'rgba(150,160,165,0.55)'; c.lineWidth = 3 * u;
  for (let i = 0; i < 4; i++) c.strokeRect(cp.x - 70 * u + i * 34 * u, cp.y - 60 * u - (i % 2) * 8 * u, 60 * u, 44 * u);
};
PLACE_PROPS['c1-2'].under = true;
PLACE_PROPS['c1-3'] = (c, P) => {                // cans rolled all over the road, a torn bag, the market dark behind
  const { u } = P, r = seeded(13);
  for (let i = 0; i < 16; i++) {
    const d = 0.1 + r() * 0.4, p = P.at(r() * 1.8 - 0.9, d), s = (6 + 26 * d) * u, rot = r() * 3;
    c.save(); c.translate(p.x, p.y); c.rotate(rot);
    c.fillStyle = '#7d8a90'; c.fillRect(-s, -s * 0.6, s * 2, s * 1.2);
    c.fillStyle = i % 3 ? '#b8443a' : '#d9b44a'; c.fillRect(-s * 0.7, -s * 0.6, s * 1.4, s * 1.2);
    c.restore();
  }
  const b = P.at(-0.45, 0.42);
  c.fillStyle = 'rgba(230,230,225,0.55)'; c.beginPath(); c.moveTo(b.x - 50 * u, b.y); c.lineTo(b.x - 20 * u, b.y - 60 * u); c.lineTo(b.x + 30 * u, b.y - 50 * u); c.lineTo(b.x + 50 * u, b.y); c.closePath(); c.fill();
};
PLACE_PROPS['c1-4'] = (c, P) => {                // the building's steel shutter, dented in the middle; sandbags; a lamp over it
  const { u, cw, hy } = P, w = Math.min(cw * 0.86, 820 * u), x0 = cw / 2 - w / 2, top = hy - 330 * u;
  c.fillStyle = '#1b1712'; c.fillRect(x0 - 40 * u, top - 50 * u, w + 80 * u, 380 * u);     // the wall
  c.fillStyle = '#3a3a3c'; c.fillRect(x0, top, w, 330 * u);
  for (let y = top + 8 * u; y < hy; y += 16 * u) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x0, y, w, 3 * u); c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(x0, y + 3 * u, w, 2 * u); }
  const dx = cw / 2 + 20 * u, dy = top + 190 * u;                                         // the dent: pushed in from outside
  const g = c.createRadialGradient(dx - 20 * u, dy - 20 * u, 10 * u, dx, dy, 150 * u);
  g.addColorStop(0, 'rgba(0,0,0,0.65)'); g.addColorStop(0.6, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.beginPath(); c.ellipse(dx, dy, 150 * u, 110 * u, -0.2, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 2 * u; c.beginPath(); c.ellipse(dx + 12 * u, dy + 10 * u, 140 * u, 100 * u, -0.2, Math.PI * 0.1, Math.PI * 0.8); c.stroke();
  c.fillStyle = '#4a4232'; for (let i = 0; i < 7; i++) { c.beginPath(); c.ellipse(x0 + 40 * u + i * 60 * u, hy - 14 * u - (i % 2) * 8 * u, 34 * u, 18 * u, 0, 0, Math.PI * 2); c.fill(); }   // sandbags
  c.fillStyle = '#ffdba0'; c.fillRect(cw / 2 - 18 * u, top - 34 * u, 36 * u, 10 * u);     // the lamp over the door
};
PLACE_PROPS['kind:lobby'] = PLACE_PROPS['c1-4'];
// ---- what you fight, as silhouettes in a photo (rim-lit; the boss hugs its little night lamp) -----------------
function drawFoeSil(c, k, x, y, h, rim) {
  const T = TYPES[k] || { color: '#8a8478' }, col = shade(T.color, 0.3), edge = hexA(T.color, 0.65), s = h / 100;
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(0, 0, 36, 9, 0, 0, Math.PI * 2); c.fill();
  c.lineJoin = 'round'; c.lineCap = 'round'; c.fillStyle = col; c.strokeStyle = edge; c.lineWidth = 3;
  const body = path => { c.beginPath(); path(); c.fill(); c.stroke(); };
  const eyes = (ex, ey, d) => { c.fillStyle = 'rgba(222,226,224,0.9)'; for (const sg of [-1, 1]) { c.beginPath(); c.arc(ex + sg * d, ey, 2.6, 0, Math.PI * 2); c.fill(); } c.fillStyle = col; };
  if (k === 'stomp') {                           // swollen, wide, short legs
    body(() => { c.moveTo(-22, 0); c.lineTo(-26, -30); c.quadraticCurveTo(-44, -70, -10, -86); c.quadraticCurveTo(30, -92, 38, -60); c.quadraticCurveTo(44, -30, 24, 0); c.closePath(); });
    body(() => { c.ellipse(-40, -44, 12, 22, 0.3, 0, Math.PI * 2); }); body(() => { c.ellipse(42, -40, 13, 24, -0.3, 0, Math.PI * 2); });
    body(() => { c.arc(6, -96, 15, 0, Math.PI * 2); }); eyes(6, -98, 6);
  } else if (k === 'back' || (T.boss && k !== 'wildshi')) {   // 回來的: tall, bent over, arms round a small night lamp, straps across it
    body(() => { c.moveTo(-16, 0); c.lineTo(-20, -60); c.quadraticCurveTo(-30, -112, 4, -122); c.quadraticCurveTo(32, -118, 26, -64); c.lineTo(18, 0); c.closePath(); });
    body(() => { c.arc(-2, -132, 17, 0, Math.PI * 2); }); eyes(-2, -134, 6);
    c.strokeStyle = 'rgba(214,205,180,0.75)'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-22, -100); c.lineTo(24, -70); c.moveTo(-22, -60); c.lineTo(22, -40); c.stroke();   // the straps
    c.save(); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(4, -76, 0, 4, -76, 70); g.addColorStop(0, 'rgba(255,214,140,0.9)'); g.addColorStop(0.3, 'rgba(255,190,110,0.35)'); g.addColorStop(1, 'rgba(255,190,110,0)');
    c.fillStyle = g; c.fillRect(-70, -146, 148, 140); c.restore();
    c.fillStyle = '#ffe2a8'; c.beginPath(); c.arc(4, -76, 9, 0, Math.PI * 2); c.fill();
    c.strokeStyle = edge; c.lineWidth = 9; c.beginPath(); c.moveTo(-20, -96); c.quadraticCurveTo(-12, -66, 6, -64); c.moveTo(24, -92); c.quadraticCurveTo(26, -66, 8, -62); c.stroke();
  } else if (k === 'bite') {                     // a big head, jaw hanging open
    body(() => { c.moveTo(-14, 0); c.lineTo(-18, -44); c.quadraticCurveTo(-20, -70, 4, -74); c.quadraticCurveTo(24, -70, 18, -40); c.lineTo(14, 0); c.closePath(); });
    body(() => { c.ellipse(14, -84, 22, 17, 0.25, 0, Math.PI * 2); });
    c.fillStyle = '#120c0c'; c.beginPath(); c.moveTo(18, -80); c.lineTo(40, -70); c.lineTo(20, -70); c.closePath(); c.fill();
    eyes(10, -90, 7);
    c.strokeStyle = edge; c.lineWidth = 6; c.beginPath(); c.moveTo(-12, -56); c.lineTo(-30, -30); c.moveTo(16, -54); c.lineTo(34, -34); c.stroke();
  } else {                                       // 快爪 (and the rest): thin, crouched low, long claws out front
    body(() => { c.moveTo(-18, 0); c.quadraticCurveTo(-28, -40, -6, -62); c.quadraticCurveTo(18, -74, 26, -52); c.quadraticCurveTo(22, -26, 12, 0); c.closePath(); });
    body(() => { c.arc(24, -70, 13, 0, Math.PI * 2); }); eyes(26, -72, 5);
    if (k === 'wildshi') { c.fillStyle = '#c9a03a'; c.beginPath(); c.arc(24, -73, 14, Math.PI * 1.05, Math.PI * 1.95); c.fill(); }
    c.strokeStyle = edge; c.lineWidth = 6; c.beginPath(); c.moveTo(10, -44); c.lineTo(44, -34); c.moveTo(-8, -40); c.lineTo(30, -22); c.stroke();
    c.lineWidth = 2.5; c.strokeStyle = 'rgba(230,226,214,0.85)'; c.beginPath();
    for (const [hx, hy] of [[44, -34], [30, -22]]) for (let j = -1; j <= 1; j++) { c.moveTo(hx, hy); c.lineTo(hx + 12, hy + j * 5 + 4); }
    c.stroke();
  }
  for (const sg of [-1, 1]) for (const ty of [-24, -6]) { c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(sg * 6 - 2, ty, 4, 3); }   // torn clothes, a hint
  c.restore();
}
