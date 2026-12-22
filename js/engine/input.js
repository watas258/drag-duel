'use strict';
// ---- input ----------------------------------------------------------------------------------
// Landscape with three bars and an anchor: the bars sit a little closer and the anchor strip is thinner, so the strip
// clears the hero's head. 84 still makes a row's touch area at least 44 px on an 844×390 phone (see panelHit).
function btRowPitch() { return LAND && G && G.anchor && G.party.length >= 3 ? 84 : PANEL.row; }
function panelRow(i) { const p = btRowPitch(); return { x: PANEL.x, y: PANEL.y + i * p, w: PANEL.w, h: p - 10 }; }
// Where a finger counts as on row i: the whole pitch (the gap between two bars is split between them) and a little
// to either side, so the most-tapped target in a fight is never under 44 px on a small phone.
function panelHit(i) { const R = panelRow(i), p = btRowPitch(); return { x: R.x - 8, y: R.y - (p - R.h) / 2, w: R.w + 16, h: p }; }
// The thin strip under the status bars for the anchored 阿拾 (null when nobody is anchored).
function btAnchorRect() { return G && G.anchor ? { x: PANEL.x, y: PANEL.y + G.party.length * btRowPitch(), w: PANEL.w, h: LAND ? 30 : 44 } : null; }
// The status bar under a point (for moves on a teammate), or -1.
function btRowAt(p) { for (let i = 0; i < G.party.length; i++) if (inRect(p, panelHit(i))) return i; return -1; }
function inRect(p, R) { return p.x >= R.x && p.x <= R.x + R.w && p.y >= R.y && p.y <= R.y + R.h; }
cvs.addEventListener('pointerdown', e => {
  if (paused || !G) return;
  // A finger that is doing something (a pull, an ultimate, the ball, linking) cannot be taken over by a second one (a thumb,
  // a palm on the edge of a phone held in two hands). Only a finger that waits (no mode yet), one that has to lift first
  // ('held') or one that already tapped a status bar ('ui') hands over to the new finger.
  if (ptr && !(ptr.mode == null || ptr.mode === 'held' || ptr.mode === 'ui')) return;
  e.preventDefault();
  try { cvs.setPointerCapture(e.pointerId); } catch (_) { /* old browsers */ }
  const p = toLogical(e);
  ptr = { id: e.pointerId, sx: p.x, sy: p.y, x: p.x, y: p.y, cx: G.cursor.x, cy: G.cursor.y, mode: null, t0: performance.now(), tap: false };
  if (G.state === 'hub') { ptr.mode = 'ui'; tapHub(p); }
  else if (G.state === 'story') { ptr.mode = 'ui'; tapStory(p); }
  else if (G.state === 'intro') {
    if (canLink()) { ptr.mode = 'link'; G.intro.pts = [p]; linkCheck(p, p); }
  } else if (G.state === 'aim') {
    for (let i = 0; i < G.party.length; i++) if (inRect(p, panelHit(i))) { ptr.mode = 'ui'; tapRow(i); return; }
    if (G.ultArmed) { ptr.mode = 'ult'; startUlt(p); return; }
    ptr.mode = 'aim'; ptr.tap = true;
  } else if (G.state === 'run') {                // the bar is running: a full status bar opens its ultimate
    for (let i = 0; i < G.party.length; i++) if (inRect(p, panelHit(i))) { ptr.mode = 'ui'; tapRow(i); return; }
    // otherwise the finger just waits: it can start a pull once a turn comes up, or drag the ball if an enemy attacks
  } else if (canQueueUlt() && G.party.some((m, i) => !m.dead && (m.en >= ENERGY_MAX || G.pendingUlt === i) && inRect(p, panelHit(i)))) {
    ptr.mode = 'ui'; tapRow(G.party.findIndex((m, i) => inRect(p, panelHit(i))));
  } else if (G.state === 'enemy' && (!G.def || G.def.phase !== 'result')) { ptr.mode = 'def'; G.cursor.homing = false; }
  else ptr.mode = 'held';                       // pressed while nothing takes input: it must lift before it can act
});
cvs.addEventListener('pointermove', e => {
  if (!ptr || e.pointerId !== ptr.id) return;
  e.preventDefault();
  const p = toLogical(e);
  const ox = ptr.x, oy = ptr.y;
  ptr.x = p.x; ptr.y = p.y;
  if (ptr.mode === 'joy' || ptr.mode === 'ui') return;
  if (ptr.mode === 'link') {
    const I = G.intro;
    if (G.state === 'intro' && I.phase === 'link') {
      const a = I.pts[I.pts.length - 1] || { x: ox, y: oy };
      if (dist(a.x, a.y, p.x, p.y) >= 6) { I.pts.push(p); linkCheck(a, p); }
    }
    return;
  }
  if (!ptr.mode && G.state === 'intro') {        // pressed before the bubbles showed up: link from here
    if (canLink()) { ptr.mode = 'link'; G.intro.pts = [p]; linkCheck(p, p); }
    return;
  }
  if (ptr.mode === 'ult') { if (G.state === 'ult') moveUlt(p); return; }
  if (!ptr.mode && G.state === 'aim' && !G.ultArmed) { ptr.mode = 'aim'; ptr.sx = p.x; ptr.sy = p.y; } // pressed earlier: aim from here
  const canDef = G.state === 'enemy' && G.def && G.def.phase !== 'result';
  if ((!ptr.mode || ptr.mode === 'held') && canDef) {  // a finger held from before (or across attacks) takes over from here
    ptr.mode = 'def'; ptr.sx = p.x; ptr.sy = p.y; ptr.cx = G.cursor.x; ptr.cy = G.cursor.y; G.cursor.homing = false;
  }
  if (ptr.mode === 'def' && canDef) {
    const ox = G.cursor.x, oy = G.cursor.y;
    moveCursor();
    if (ox !== G.cursor.x || oy !== G.cursor.y) G.def.moved = true;
    checkCircles(ox, oy);
  }
});
function endPtr(e) {
  if (!ptr || e.pointerId !== ptr.id) return;
  const up = e.type === 'pointerup';
  if (ptr.mode === 'aim' && G.state === 'aim' && up) {
    const px = ptr.x - ptr.sx, py = ptr.y - ptr.sy, d = Math.hypot(px, py);
    if (d >= PULL_MIN) {
      const dd = Math.min(d, PULL_MAX), mv = moveFor(dd), row = btRowAt(ptr);
      startMove(mv, enemyToward(-px / d, -py / d), dd < SKILL_SPLIT ? 1 : 2, { ally: row >= 0 ? row : null });
    }
    else if (ptr.tap && (performance.now() - ptr.t0) / 1000 <= TAP_MAX_T) basicAt(ptr.sx, ptr.sy);
  } else if (ptr.mode === 'ult' && G.state === 'ult') { ptr = null; endUlt(up); return; }
  else if (ptr.mode === 'link' && G.state === 'intro') {
    ptr = null;
    const I = G.intro;
    if (I.phase === 'link') { if (I.linked.length && up) fireEntry(); else { I.pts = []; } }
    return;
  }
  ptr = null;
}
cvs.addEventListener('pointerup', endPtr);
cvs.addEventListener('pointercancel', endPtr);
// The browser took the finger away without a pointerup (a system gesture, the tab hidden): let it go like a cancel, so a
// stuck finger never blocks every later input. After a normal pointerup ptr is already null and this does nothing.
cvs.addEventListener('lostpointercapture', endPtr);
cvs.addEventListener('contextmenu', e => e.preventDefault());
function moveCursor() {
  G.cursor.x = clamp(ptr.cx + ptr.x - ptr.sx, DEF.l + CURSOR_R, DEF.r - CURSOR_R);
  G.cursor.y = clamp(ptr.cy + ptr.y - ptr.sy, DEF.t + CURSOR_R, DEF.b - CURSOR_R);
}
