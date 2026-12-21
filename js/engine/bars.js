'use strict';
// ---- the action bar -------------------------------------------------------------------------
// Everyone runs toward the line at their own speed. A member who touches it gets a few seconds to act (miss it and
// it is gone); a teammate who touches it while someone is acting waits in line; an enemy who touches it attacks at once.
// Things in the enemy row (a lamp) are not on the bar. The helper on the side (node.guest) runs its own bar.
function barRate(u) {
  const slow = btStatus(u, 'slow') ? SLOW_K : 1;
  let k;
  if (u.T) k = 1 / (u.T.spd * slow);
  else {
    k = 1 / (u.P.spd * slow);
    if (u.P.barRate) { const v = btCall(u.P.barRate, u, k, DD.Battle); if (typeof v === 'number') k = v; }
  }
  const R = btRule();
  if (R && R.hooks && R.hooks.barRate) { const v = btCall(R.hooks.barRate, u, k, G.battle); if (typeof v === 'number') k = v; }
  return k;
}
function updateBars(dt) {
  const st = G.state;
  if (!G.battle || (st !== 'run' && st !== 'aim') || G.ultArmed || G.ult || G.act) return;  // frozen during moves, attacks and ultimates
  if (G.runHold > 0) { G.runHold -= dt; return; }
  if (st === 'aim') {
    if (!G.turn) return;
    G.turn.left -= dt;
    if (G.turn.left <= 0) { missTurn(); return; }
  }
  btRuleHook('tick', dt);                          // 地鳴, 警報 …
  btFoesHook('tick', dt);
  btHook('tick', { dt });
  if (G.state !== st) return;                      // something above started something
  const k = st === 'run' ? RUN_FAST : 1;           // nobody acting: the bar runs faster
  for (const e of G.enemies) if (!e.dead && !e.T.object) e.av = Math.min(1, e.av + dt * k * barRate(e));
  G.party.forEach((m, i) => {
    if (m.dead) return;
    m.av = Math.min(1, m.av + dt * k * barRate(m));
    if (m.av >= 1 && !G.readyQ.includes(i) && !(G.turn && G.turn.i === i)) G.readyQ.push(i);
  });
  btUpdateGuest(dt, k);
  if (G.state !== st) return;
  const e = G.enemies.find(x => !x.dead && !x.T.object && x.av >= 1);
  if (e) { enemyStrike(e); return; }
  if (st === 'run' && G.readyQ.length) startTurn(G.readyQ.shift());
}
function startTurn(i) {
  const m = G.party[i];
  if (!m || m.dead) return;
  G.readyQ = G.readyQ.filter(j => j !== i);
  swapTo(i);
  G.turn = { i, left: settings.turn, dur: settings.turn };
  G.state = 'aim';
  G.cursor.homing = true;
  placeEnemies(G.enemies.filter(e => !e.dead));   // the enemies shift a little so the angles change
  btPop({ at: 'front', text: m.name + ' 出手', color: m.P.color, size: 36, dx: 80 });
  btTick(m);                                       // bleed and burn tick as the turn begins
  if (G.state === 'over') return;
  if (m.dead) { G.turn = null; G.state = 'run'; G.runHold = 0.3; return; }
  for (const e of btLiving()) btFoeHook(e, 'memberTurn', m);   // e.g. the lamp: everyone heals a little
  btHook('turn', { member: m });
  btEmit('turn', { member: m });
}
// Time ran out: this member's chance is gone, back to the start of the bar.
function missTurn() {
  const m = G.party[G.turn.i];
  endTurnOf();
  btPop({ at: 'front', text: m.name + ' 錯過出手', color: '#ff9b8b', size: 36, dx: 80 });
  if (ptr && ptr.mode === 'aim') ptr.mode = 'held';
  G.stats.missed = (G.stats.missed || 0) + 1;
  G.state = 'run'; G.runHold = 0.3;
}
