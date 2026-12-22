'use strict';
// ---- main loop ------------------------------------------------------------------------------
function update(dt) {
  if (tut.on && tutCheck()) return;
  if (btTeachTick()) return;                     // a card the fight brought up (B.teach), at a quiet moment
  tickFx(dt);
  btTickPops(dt);
  if (G.hitstop > 0) { G.hitstop -= dt; return; }
  for (let i = G.timers.length - 1; i >= 0; i--) {
    const tm = G.timers[i];
    tm.t -= dt;
    if (tm.t <= 0) { G.timers.splice(i, 1); tm.fn(); }
  }
  if (G.banner) { G.banner.t += dt; if (G.banner.t > G.banner.dur) G.banner = null; }
  if (G.state === 'hub' || G.state === 'intro' || G.state === 'jump' || G.state === 'story') {
    if (G.state === 'hub') updateHub(dt);
    else if (G.state === 'jump') { G.jump.t += dt; if (G.jump.t >= JUMP_T) afterJump(); }
    else if (G.state === 'story') updateStory(dt);
    else updateIntro(dt);
    G.shake = Math.max(0, G.shake - dt * 40);
    return;
  }
  const k = Math.min(1, dt * 5);
  for (const e of G.enemies) {
    e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k;
    e.flash = Math.max(0, e.flash - dt); e.kb = Math.max(0, e.kb - dt * 4);
    if (e.dead) e.deathT += dt;
  }
  if ((G.state === 'run' || G.state === 'aim') && !G.act && !G.def)   // the fallen ones fade, then leave the row
    G.enemies = G.enemies.filter(e => !e.dead || e.deathT < 1.2);
  for (const m of G.party) { m.flash = Math.max(0, (m.flash || 0) - dt); m.hpFlash = Math.max(0, (m.hpFlash || 0) - dt); m.enFlash = Math.max(0, (m.enFlash || 0) - dt); }
  if (G.anchor) G.anchor.flash = Math.max(0, (G.anchor.flash || 0) - dt);
  G.shieldFlash = Math.max(0, (G.shieldFlash || 0) - dt);
  if (G.guest) G.guest.anim = Math.max(0, (G.guest.anim || 0) - dt);
  updateHero(dt);
  const c = G.cursor;
  if (c.homing && !(ptr && ptr.mode === 'def')) {
    const kk = Math.min(1, dt * 9);
    c.x += (CURSOR_HOME.x - c.x) * kk; c.y += (CURSOR_HOME.y - c.y) * kk;
    if (dist(c.x, c.y, CURSOR_HOME.x, CURSOR_HOME.y) < 0.5) { c.x = CURSOR_HOME.x; c.y = CURSOR_HOME.y; c.homing = false; }
  }
  updateBars(dt);
  updateAct(dt);
  updateUlt(dt);
  if (G.def) updateDef(dt);
  G.shake = Math.max(0, G.shake - dt * 40);
}
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#101612';
  ctx.fillRect(0, 0, cvs.width, cvs.height);
  if (!G) return;
  const sh = paused ? 0 : G.shake;
  const sx = sh ? (Math.random() * 2 - 1) * sh : 0, sy = sh ? (Math.random() * 2 - 1) * sh : 0;
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (offX + sx * scale), dpr * (offY + sy * scale));
  const V = btView();                            // the whole window in logical units (a tall phone shows more than the frame)
  if (G.state === 'hub' || G.state === 'intro' || G.state === 'jump' || G.state === 'story') {
    ctx.save(); ctx.beginPath(); ctx.rect(V.x, V.y, V.w, V.h); ctx.clip();
    if (G.state === 'hub') { drawWorld(); drawHubHud(); }
    else if (G.state === 'jump') drawJump();
    else if (G.state === 'story') drawStory();
    else { btBackdropView(G.run.tl); drawIntroFoes(); drawIntro(); }
    ctx.restore();
    drawFx();
  } else {
    const cam = actCam();                         // during an attack scene the camera leans in on the target
    if (cam) {
      ctx.save(); ctx.beginPath(); ctx.rect(V.x, V.y, V.w, V.h); ctx.clip();   // the whole window (a tall phone too)
      ctx.translate(cam.x, cam.y); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
    }
    drawBoard();
    drawEnemies();
    if (!cam) drawParty();                        // under the defence layer, so a circle is never hidden by it
    drawAim();
    btDrawGuest(performance.now());
    drawHero();
    drawActLayer();
    drawUltLayer();
    drawDefense();
    drawCursor();
    drawFx();
    btDrawPops('world');
    if (cam) { ctx.restore(); partyDim = heroLunge() ? 0.3 : 1; drawParty(); partyDim = 1; }
    btDrawPops('panel');
    drawHud();
    drawTimeline();
    drawCutIn();
  }
  drawBanner();
  if (G.fade > 0) { ctx.fillStyle = 'rgba(' + G.fadeCol + ',' + Math.min(1, G.fade) + ')'; ctx.fillRect(V.x - 4, V.y - 4, V.w + 8, V.h + 8); }
}
// The whole window in the game's logical units: the 720×1280 (1280×720) frame plus whatever margins a phone of another shape adds.
function btView() { return { x: -offX / scale, y: -offY / scale, w: vw / scale, h: vh / scale }; }
let last = performance.now(), btSpeed = 1;      // btSpeed: tests only (proto.speed), several steps a frame
const btFrameErr = new Set();
// One bad drawing or hook must never stop the game: the error is reported (once per message) and the next frame comes anyway.
function btGuard(fn, what) {
  try { fn(); } catch (err) {
    const key = what + ':' + (err && err.message);
    if (!btFrameErr.has(key)) { btFrameErr.add(key); console.error('[主迴圈] ' + what + ' 出錯，遊戲繼續：' + ((err && err.stack) || err)); }
    if (what === 'render') { try { ctx.restore(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; } catch (_) { /* fine */ } }
  }
}
// A full-screen menu (album, bag, files, settings…: the ones with the near-opaque .scr-bg) covers the canvas, and the
// game is paused under it, so nothing there moves: it is drawn twice a second, not every frame (a phone's battery).
// Screens the game shows through (the title, the result card, the tutorial cards, the story) keep every frame, and so
// does a pause with no screen open (tests pause by hand).
const BT_COVER = new Set(['album', 'node', 'files', 'tasks', 'phone', 'bag', 'settings', 'rules', 'credits']);
let btIdleKey = '', btIdleAt = 0;
function btCoveredBy() {
  if (!paused || !DD.UI || !DD.UI.top) return null;
  const t = DD.UI.top();
  return t && BT_COVER.has(t) ? t : null;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused && G) btGuard(() => { for (let i = 0; i < btSpeed && !paused; i++) update(dt); }, 'update');
  const cover = btCoveredBy();
  if (cover) {
    const key = cover + '|' + vw + '|' + vh + '|' + (G ? G.state : '');
    if (key === btIdleKey && now - btIdleAt < 500) return;
    btIdleKey = key; btIdleAt = now;
  } else btIdleKey = '';
  btGuard(render, 'render');
}
newGame();
requestAnimationFrame(frame);
// for automated play tests
window.proto = {
  get G() { return G; }, get paused() { return paused; }, get LAND() { return LAND; }, get L() { return L; },
  get ZONES() { return ZONES; }, get DEF() { return DEF; }, get HOME() { return HOME; }, get CURSOR_HOME() { return CURSOR_HOME; },
  get ARENA() { return ARENA; }, get W() { return W; }, get H() { return H; },
  settings, toScreen, panelRow, PARTY, TYPES, CURSOR_R, PULL_MIN, PULL_MAX, SKILL_SPLIT, TAP_MAX_T, ENERGY_MAX,
  tut, CIRCLE_R, BLOCK_TAKEN, RUN_FAST, startTurn, updateBars, barRate, spawnWave, TIMELINES, NODES, CHAPTERS, RULES, DOOR, WORLD, LINK_TIME, ANIM,
  bubblePos, introMembers, camPos, hubTags, menuRect, toHubScreen, areaOf, enemyToward, livingRow, heroFrame, startMove, playAct, album,
  get cleared() { return cleared; },
  // straight into a node's fight (tests only). A node without a fixed party takes the saved team, filled up to three
  // with the chapter-one fighters (a new save has only 阿拾); the real flow (DD.Game.startNode) never fills.
  node(k, quick) { const N = typeof k === 'string' ? NODES.find(q => q.id === k) : NODES[k]; startNode(N, { quick: quick !== false, fill: true }); },
  // the battle framework (see _notes/kit_api.md)
  get B() { return DD.Battle; }, btKit, btMember, btMakeFoe, btSpawnFoe: (k, o) => btSpawnFoe(k, o), waveDone, enemyStrike, nextAttack, resolveDef,
  btAddStatus, btRemoveStatus, btStatus, btTick, btPush, btAddShield, btHurt, btHitFoe, btHeal, btEnergy, btBattleIds, btWaves, btHubParty,
  // start a made-up fight (tests and tools): { waves: [['claw', 'bite']], party: ['rock', 'wind'], rule, guest }
  fight(o) {
    o = o || {};
    const base = NODES[1] || {};
    const N = Object.assign({}, base, { id: o.id || 'test-fight', label: o.label || '測試', name: o.name || '試打', waves: o.waves || [['claw']],
      rule: o.rule || null, guest: o.guest || null, party: o.party || null, pre: null, post: null, rewards: null, unlock: null });
    startNode(N, { quick: true });
    return N;
  },
  // skip the link screen: link = true links everyone (entry skills fire), false links nobody
  startNow(link) {
    const I = G.intro;
    if (G.state !== 'intro' || !I) return false;
    I.linked = link ? introMembers().map((i, k) => k) : [];
    I.full = I.linked.length >= 3;
    startBattle();
    return true;
  },
  get speed() { return btSpeed; }, set speed(v) { btSpeed = Math.max(1, Math.min(12, v | 0)); },
};
