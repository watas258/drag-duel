'use strict';
// A status bar was tapped. A member with full energy can use the ultimate at any time, out of turn:
// on your turn it goes at once; during the enemy turn it cuts in before the enemy's next attack. It never uses up a turn.
function tapRow(i) {
  const m = G.party[i], R = panelRow(i);
  if (!m) return;
  // what the tap did, said by the one in front: on the bar it sat under the finger and over the names
  const say = (s, c) => { btPop({ at: 'front', text: m.name + '　' + s, color: c || '#f3ead8', size: 30, dx: 80 }); };
  if (m.dead) return say('已倒下', '#ff7b6b');
  if (G.state === 'aim' || G.state === 'run') {
    if (G.ultArmed && i === G.active) { cancelInsert(); return say('取消大招'); }
    if (m.en < ENERGY_MAX) return say('能量還不夠');
    armUlt(i, G.state);
    G.state = 'aim';
    return say('大招準備', '#ffd36b');
  }
  if (G.state === 'enemy' || G.state === 'wait') {
    if (G.pendingUlt === i) { G.pendingUlt = null; return say('取消插入'); }
    if (m.en < ENERGY_MAX) return say('能量還不夠');
    G.pendingUlt = i;
    return say('下一下攻擊前插入', '#8fe3d0');
  }
}
function canQueueUlt() { return (G.state === 'enemy' || G.state === 'wait') && !(G.def && G.def.phase === 'window'); }
// Arm member i's ultimate; `resume` says what comes after it: your turn ('aim') or the rest of the enemy turn ('enemy').
function armUlt(i, resume) {
  if (!G.insert) G.insert = { owner: G.active, resume };
  swapTo(i);
  G.ultArmed = true;
}
// Back out of an armed ultimate: the member whose turn it was steps back in.
function cancelInsert() {
  const I = G.insert;
  G.ultArmed = false; G.ult = null; G.insert = null;
  if (!I) return;
  if (G.party[I.owner] && !G.party[I.owner].dead) swapTo(I.owner);
  if (I.resume === 'enemy') { G.state = 'enemy'; later(0.25, nextAttack); } else G.state = I.resume === 'run' ? 'run' : 'aim';
}
// The ultimate's scene is over: back to whatever it cut into.
function finishInsert() {
  const I = G.insert;
  G.insert = null;
  if (I && G.party[I.owner] && !G.party[I.owner].dead) swapTo(I.owner);
  if (G.state === 'over') return;
  if (waveDone()) { btEndWave(); return; }
  if (I && I.resume === 'enemy') { G.state = 'enemy'; later(0.3, nextAttack); }
  else if (G.turn && G.party[G.turn.i] && !G.party[G.turn.i].dead) G.state = 'aim';
  else { G.state = 'run'; G.runHold = 0.3; }
}
// ---- ultimates: each member drags in its own way, then its big scene plays -------------------
// DD.ultModes[mode] = { start(u, p), move(u, p), update(u, dt) -> true to launch, end(u, up) -> true to launch,
//   targets(u) -> enemies, mark(e, u) -> drawn as caught, lost(u) -> launch when the finger is lost, draw(u) (js/render/battle.js) }
// line / steer / link are the old three; hold, press, bar, swipe are new.
function btNearFoe(p, reach) {
  let t = null, bd = Infinity;
  for (const e of G.enemies) { if (e.dead) continue; const d = dist(p.x, p.y, e.x, e.y) - e.r; if (d < reach && d < bd) { bd = d; t = e; } }
  return t;
}
DD.ultModes = Object.assign({
  line: {                                        // draw a line; everything along it is hit (地裂)
    move(u, p) {
      const last = u.pts[u.pts.length - 1], d = dist(p.x, p.y, last.x, last.y);
      if (d < 10 || u.len >= ULT_LINE_MAX) return;
      u.pts.push({ x: p.x, y: p.y }); u.len += d;
    },
    end: (u, up) => up && u.len >= 80,
    targets: u => livingRow().filter(e => polyDist(u.pts, e.x, e.y) <= e.r + ULT_LINE_REACH),
  },
  link: {                                        // one stroke through the ones to hit (萬棘)
    move(u, p) {
      const last = u.pts[u.pts.length - 1], d = dist(p.x, p.y, last.x, last.y);
      if (d < 10 || u.len >= ULT_LINK_MAX) return;
      u.pts.push({ x: p.x, y: p.y }); u.len += d;
      for (const e of G.enemies) {
        if (e.dead || u.linked.includes(e)) continue;
        if (segDist(last.x, last.y, p.x, p.y, e.x, e.y) <= e.r + 8) { u.linked.push(e); burst(e.x, e.y, u.U.color, 10, 220); }
      }
    },
    end: (u, up) => up && u.linked.length > 0,
    targets: u => u.linked,
  },
  steer: {                                       // hold and steer a whirlwind into them (旋風)
    move(u, p) { u.tx = clamp(p.x, ARENA.l + 30, ARENA.r - 30); u.ty = clamp(p.y, ARENA.t + 30, ARENA.b - 30); },
    update(u, dt) {
      const k = Math.min(1, dt * 12);
      u.x += (u.tx - u.x) * k; u.y += (u.ty - u.y) * k;
      for (const e of G.enemies) {
        if (e.dead || u.caught.includes(e) || dist(u.x, u.y, e.x, e.y) > e.r + ULT_STEER_R) continue;
        u.caught.push(e); e.kb = 0.6;
        burst(e.x, e.y, u.U.color, 14, 260);
      }
      return u.t >= (u.U.dur || 3);
    },
    end: u => u.t >= 0.25,                       // a mere touch cancels
    lost: u => u.t >= 0.25,
    targets: u => u.caught,
  },
  hold: {                                        // press and hold, let go once it is full (阿拾 不管了: everyone in the row)
    start(u, p) { u.need = u.U.hold || 1; },
    move(u, p) { u.x = p.x; u.y = p.y; },
    end: (u, up) => up && u.t >= u.need,
    targets: () => livingRow(),
  },
  press: {                                       // press on one enemy, let go (蜜姊 晚安)
    start(u, p) { u.target = btNearFoe(p, 60); },
    move(u, p) { u.x = p.x; u.y = p.y; if (!u.target) u.target = btNearFoe(p, 40); },
    end: (u, up) => up && !!u.target && !u.target.dead && u.t >= 0.2,
    targets: u => (u.target ? [u.target] : []),
    mark: (e, u) => e === u.target,
  },
  bar: {                                         // drag left along the action bar: everyone is pushed back (晴哥 排後面)
    move(u, p) { u.dx = Math.min(0, p.x - u.pts[0].x); u.x = p.x; u.y = p.y; },
    end: (u, up) => up && u.dx <= -110,
    targets: () => livingRow().filter(e => !e.T.object),
  },
  swipe: {                                       // one sideways stroke across an enemy: the first one it crosses (老鍾 總共)
    move(u, p) {
      const last = u.pts[u.pts.length - 1], d = dist(p.x, p.y, last.x, last.y);
      if (d < 8) return;
      u.pts.push({ x: p.x, y: p.y }); u.len += d; u.dx = p.x - u.pts[0].x;
      if (!u.target) for (const e of G.enemies) if (!e.dead && segDist(last.x, last.y, p.x, p.y, e.x, e.y) <= e.r * 0.85) { u.target = e; burst(e.x, e.y, u.U.color, 12, 240); break; }
    },
    end: (u, up) => up && !!u.target && !u.target.dead && Math.abs(u.dx) >= 90,
    targets: u => (u.target ? [u.target] : []),
    mark: (e, u) => e === u.target,
  },
}, DD.ultModes || {});
function btUltMode(kind) { return DD.ultModes[kind] || DD.ultModes.line; }
function startUlt(p) {
  const U = member().P.ult;
  G.state = 'ult';
  G.ult = { U, kind: DD.ultModes[U.mode] ? U.mode : 'line', pts: [{ x: p.x, y: p.y }], len: 0, linked: [], caught: [], target: null, dx: 0,
    t: 0, x: p.x, y: p.y, tx: p.x, ty: p.y };
  btCall(btUltMode(G.ult.kind).start, G.ult, p);
}
function moveUlt(p) {
  const u = G.ult;
  if (!u) return;
  btCall(btUltMode(u.kind).move, u, p);
}
function endUlt(up) {
  const u = G.ult;
  if (!u) return;
  if (btCall(btUltMode(u.kind).end, u, up)) launchUlt(); else cancelUlt();
}
function cancelUlt() { G.ult = null; G.state = 'aim'; }        // still armed: drag again
function launchUlt() {
  const u = G.ult, U = u.U, mb = member(), Mo = btUltMode(u.kind);
  const list = (btCall(Mo.targets, u) || []).filter(e => e && !e.dead);
  const plus = btNextShare(mb, true);            // ultimates use only the dodge bonus
  mb.dodgeN = 0; mb.en = 0; G.ultArmed = false; G.stats.ults++;
  G.ult = null;
  if (ptr && ptr.mode === 'ult') ptr.mode = 'held';
  const A = { kind: 'ult', U, P: mb.P, member: mb, u, list, plus, weak: !!btStatus(mb, 'weak'), tier: 3, target: list[0] || null,
    hpAtStart: mb.hp, dealt: 0 };
  btEmit('ult:start', { member: mb });
  btEmit('move', { member: mb, move: U, tier: 3 });
  btHook('ultStart', { member: mb, A });
  btCall(U.start, A, DD.Battle);
  playAct(A);
}
function updateUlt(dt) {
  const u = G.ult;
  if (!u || G.state !== 'ult') return;
  u.t += dt;
  const Mo = btUltMode(u.kind);
  if (!(ptr && ptr.mode === 'ult')) {            // the finger is gone (settings opened, phone turned)
    if (Mo.lost && btCall(Mo.lost, u)) launchUlt(); else cancelUlt();
    return;
  }
  if (Mo.update && btCall(Mo.update, u, dt)) launchUlt();
}
