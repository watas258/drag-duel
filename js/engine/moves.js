'use strict';
// ---- your turn: aim at an enemy, let go, and the move plays out as its own attack scene -------
function livingRow() { return G.enemies.filter(e => !e.dead).sort((a, b) => a.slot - b.slot); }
// The living enemy an aim direction points at: the closest in angle, seen from a point below the enemy row.
function enemyToward(ux, uy) {
  const h = L.aimFrom;
  let best = null, bd = Infinity;
  for (const e of G.enemies) {
    if (e.dead) continue;
    const v = norm(e.x - h.x, e.y - h.y), d = 1 - (v.x * ux + v.y * uy);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
// Who a move hits when aimed at `t`: [{ e, main }]. The row runs away from the hero, so "behind" is the next one along.
// Things that are never "next to" anything (a lamp: noAdj) are left out of the neighbours.
function areaOf(m, t) {
  if (!t || t.dead) return [];
  const all = livingRow();
  if (m.area === 'all') return all.map(e => ({ e, main: e === t }));
  if (t.T.noAdj) return [{ e: t, main: true }];
  const row = all.filter(e => !e.T.noAdj), i = row.indexOf(t);
  if (i < 0) return [{ e: t, main: true }];
  if (m.area === 'blast') return row.filter((e, j) => Math.abs(j - i) <= 1).map(e => ({ e, main: e === t }));
  if (m.area === 'pierce') { const b = row[i + 1]; return [{ e: t, main: true }].concat(b ? [{ e: b, main: false }] : []); }
  return [{ e: t, main: true }];
}
// Can the one in front use this move now? true, or the reason it can't (shown on screen).
function btCan(mv, me) {
  if (!mv) return false;
  if (!mv.can) return true;
  const ok = btCall(mv.can, me, DD.Battle);
  return ok === undefined || ok === true ? true : (ok || '現在不能用');
}
// Which teammate an ally move goes to: the status bar the finger let go on, else the move's own pick, else the lowest hp.
function btAllyFor(mv, me, idx) {
  const B = DD.Battle, q = idx != null ? G.party[idx] : null;
  if (q && !q.dead && (!mv.allyOk || mv.allyOk(q, me, B))) return q;
  const pick = mv.pickAlly ? btCall(mv.pickAlly, { member: me, m: mv }, B) : null;
  if (pick && !pick.dead) return pick;
  return B.living().slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] || null;
}
// o: { ally: index of the status bar the finger let go on }
function startMove(mv, t, tier, o) {
  const me = member();
  if (!mv || !me || me.dead) return false;
  const tgt = mv.target || 'enemy';
  if (tgt === 'enemy' && (!t || t.dead)) return false;
  const ok = btCan(mv, me);
  if (ok !== true) { btPop({ at: 'front', text: ok, color: '#ff9b8b', size: 32 }); return false; }
  const ally = tgt === 'ally' ? btAllyFor(mv, me, o && o.ally) : null;
  if (tgt === 'ally' && !ally) { btPop({ at: 'front', text: '沒有可以給的人', color: '#ff9b8b', size: 32 }); return false; }
  const A = { kind: 'move', m: mv, P: me.P, member: me, tier, target: tgt === 'enemy' ? t : null, tg: tgt === 'enemy' ? areaOf(mv, t) : [],
    ally, plus: btNextShare(me, false), weak: !!btStatus(me, 'weak'), hpAtStart: me.hp, dealt: 0 };
  me.dodgeN = 0; me.bonus = [];                  // "next move +%" is used up by a basic attack or a skill
  G.stats.shots++;
  btEnergy(me, mv.en || 0, { why: 'move' });
  btEmit('move', { member: me, move: mv, tier });
  btCall(mv.start, A, DD.Battle);
  btHook('moveStart', { member: me, move: mv, tier, A });
  playAct(A);
  return true;
}
// A tap: the basic attack on the enemy tapped (or the one in that direction).
function basicAt(x, y) {
  let t = null;
  for (const e of G.enemies) if (!e.dead && dist(x, y, e.x, e.y) <= e.r + 30 && (!t || dist(x, y, e.x, e.y) < dist(x, y, t.x, t.y))) t = e;
  if (!t) for (const e of G.enemies) if (!e.dead && (!t || dist(x, y, e.x, e.y) < dist(x, y, t.x, t.y))) t = e;  // else the nearest one
  startMove(member().P.basic, t, 0);
}
function playAct(o) {
  const A = Object.assign({ t: 0, hitSet: new Set(), fxSet: new Set(), dealt: 0, style: o.kind === 'move' ? o.m.anim : o.U.anim }, o);
  A.anim = ANIM[A.style] || ANIM.dash;
  const n = A.list ? A.list.length : 0;
  A.dur = A.anim.dur + (A.anim.step ? Math.max(0, n - 1) * A.anim.step : 0);
  A.strikes = strikesFor(A);
  G.act = A;
  G.state = 'act';
}
// ---- when each strike lands and on whom (anim `strike`, or a move's own strikes(A)) ----
// Each mode returns [{ t, e, dmg }]; a move's dmgFn(A, e, j, n) can still set the damage as each one lands.
DD.strikeModes = Object.assign({
  once(A) {                                      // every target at the first hit time: the main one takes dmg, the others side
    const M = A.m || A.U, t0 = A.anim.hit[0];
    if (A.kind !== 'move') return A.list.map(e => ({ t: t0, e, dmg: M.dmg }));
    return A.tg.map(q => ({ t: t0, e: q.e, dmg: q.main ? M.dmg : M.side }));
  },
  each(A) {                                      // every hit time on the main target
    const M = A.m || A.U, e = A.target || (A.list && A.list[0]);
    return e ? A.anim.hit.map(t => ({ t, e, dmg: M.dmg })) : [];
  },
  spread(A) {                                    // hit j on target j (三連風)
    const M = A.m, main = A.target;
    return A.anim.hit.map((t, j) => { const q = A.tg[j]; return { t, e: q ? q.e : main, dmg: q && !q.main ? M.side : M.dmg }; });
  },
  pierce2(A) {                                   // the main target first, the one behind a moment later (穿風)
    const M = A.m, h = A.anim.hit;
    return A.tg.map(q => ({ t: q.main ? h[0] : (h[1] != null ? h[1] : h[0]), e: q.e, dmg: q.main ? M.dmg : M.side }));
  },
  eachAll(A) {                                   // every hit time on every target (旋風, 收拾乾淨)
    const M = A.m || A.U, es = A.kind === 'move' ? A.tg.map(q => q.e) : A.list;
    return A.anim.hit.flatMap(t => es.map(e => ({ t, e, dmg: M.dmg })));
  },
  step(A) {                                      // one target after another
    const M = A.m || A.U, es = A.kind === 'move' ? A.tg.map(q => q.e) : A.list, st = A.anim.step || 0.12;
    return es.map((e, i) => ({ t: A.anim.hit[0] + i * st, e, dmg: M.dmg }));
  },
  chainMul(A) {                                  // like step, each takes dmg × how many were linked (萬棘)
    const out = DD.strikeModes.step(A), n = out.length;
    out.forEach(s => { s.dmg *= n; });
    return out;
  },
}, DD.strikeModes || {});
function strikesFor(A) {
  const M = A.kind === 'move' ? A.m : A.U, B = DD.Battle;
  let out;
  if (A.kind === 'move' && M.target === 'ally') out = A.ally ? [{ t: A.anim.hit[0], ally: A.ally }] : [];
  else if (A.kind === 'move' && M.target === 'none') out = [{ t: A.anim.hit[0], none: true }];
  else if (M.strikes) out = btCall(M.strikes, A, B);
  else if (A.anim.strikes) out = btCall(A.anim.strikes, A, B);
  else {
    const mode = DD.strikeModes[A.anim.strike || (A.kind === 'move' ? 'once' : 'step')] || DD.strikeModes.once;
    out = btCall(mode, A, B);
  }
  out = (out || []).filter(s => s && (s.e || s.ally || s.none)).sort((a, b) => a.t - b.t);
  const per = new Map();                         // j: which strike on that target, n: how many it takes in all
  for (const s of out) if (s.e) { s.j = per.get(s.e) || 0; per.set(s.e, s.j + 1); }
  for (const s of out) if (s.e) s.n = per.get(s.e);
  return out;
}
function updateAct(dt) {
  const A = G.act;
  if (!A) return;
  A.t += dt;
  while (G.act === A && A.strikes.length && A.strikes[0].t <= A.t) strike(A, A.strikes.shift());
  if (G.act === A && A.t >= A.dur) endAct();
}
// ---- what a move's effects do to each enemy it hits (once per enemy per move). effects: [{ type, v, turns, on: 'main' }] ----
DD.effects = Object.assign({
  weak(A, e, f, B) { B.addStatus(e, 'weak', { src: A.member }); },
  slow(A, e, f, B) { B.addStatus(e, 'slow', { src: A.member }); },
  expose(A, e, f, B) { B.addStatus(e, 'expose', { v: f.v || 30, src: A.member }); },
  bleed(A, e, f, B) { B.addStatus(e, 'bleed', { turns: f.turns || f.v || 2, src: A.member }); },
  burn(A, e, f, B) { B.addStatus(e, 'burn', { turns: f.turns || f.v || 2, src: A.member }); },
  push(A, e, f, B) { B.push(e, f.v || 0.2, { src: A.member }); },
  taunt(A, e, f, B) { B.taunt(e, A.member); },
  shield(A, e, f, B) { B.addShield(f.v || 0, A.member); },
}, DD.effects || {});
function strike(A, s) {
  const M = A.kind === 'move' ? A.m : A.U, B = DD.Battle;
  if (s.ally) { btCall(M.ally, A, s.ally, B); btAidFx(A, s.ally); return; }
  if (s.none) { btCall(M.run, A, B); return; }
  const e = s.e;
  if (e.dead) return;                            // already down from an earlier strike
  const big = A.anim.big, col = M.color;
  let base = s.dmg;
  if (M.dmgFn) { const v = btCall(M.dmgFn, A, e, s.j, s.n, B); if (typeof v === 'number') base = v; }
  const dealt = M.noDmg || !(base > 0) ? 0 : btHitFoe(e, base, { src: A.member, A, pierce: !!M.pierce });
  e.kb = 1;
  A.hitSet.add(e);
  if (!A.fxSet.has(e)) {                         // the move's effects, once on each enemy it hits
    A.fxSet.add(e);
    const main = A.target === e || (A.tg && A.tg.some(q => q.e === e && q.main));
    for (const f of M.effects || []) {
      if (e.dead || (f.on === 'main' && !main)) continue;
      const fn = DD.effects[f.type];
      if (fn) btCall(fn, A, e, f, B); else B.addStatus(e, f.type, f);
    }
  }
  btCall(M.onHit, A, e, dealt, B);
  burst(e.x, e.y, col, big ? 22 : 12, big ? 380 : 280);
  if (big) G.rings.push({ x: e.x, y: e.y, r: 20, max: e.r + 90, life: 0.35, color: col });
  G.shake = Math.max(G.shake, big ? 14 : 7);
  G.hitstop = Math.max(G.hitstop, big ? 0.08 : 0.05);
  btEmit('strike', { member: A.member, enemy: e, dmg: dealt, x: e.x, y: e.y, style: A.style, big: !!big });
  btHook('strike', { member: A.member, enemy: e, dmg: dealt, A });
}
// A move on a teammate: a soft flash on their status bar.
function btAidFx(A, m) {
  const i = G.party.indexOf(m);
  if (i < 0) return;
  const R = panelRow(i);
  burst(R.x + 38, R.y + R.h / 2, A.m.color, 16, 240);
  m.flash = 0.6;
}
function endAct() {
  const A = G.act, B = DD.Battle;
  G.act = null;
  const M = A.kind === 'move' ? A.m : A.U;
  if (A.kind === 'move') {
    if (M.heal && A.hitSet.size) for (const m of G.party) btHeal(m, M.heal * A.hitSet.size, { from: A.member });
    btCall(M.end, A, B);
    if (A.weak) btRemoveStatus(A.member, 'weak');
    btHook('moveEnd', { member: A.member, move: M, tier: A.tier, A });
    afterAttack();
  } else {
    btCall(M.end, A, B);
    if (A.weak) btRemoveStatus(A.member, 'weak');
    btHook('ultEnd', { member: A.member, A });
    btHook('moveEnd', { member: A.member, move: M, tier: 3, A });
    finishInsert();
  }
}
// Kept for old callers: plain damage to an enemy from nobody in particular.
function damage(e, amount) { return btHitFoe(e, amount, {}); }
function healTeam(n) { for (const m of G.party) btHeal(m, n); }
function afterAttack() {
  endTurnOf();
  if (G.state === 'over') return;
  if (waveDone()) btEndWave();
  else { G.state = 'run'; G.runHold = 0.3; }
}
// The wave is won (from a move, a counter, a status tick or the helper on the side).
function btEndWave() {
  if (G.state === 'clear' || G.state === 'over') return;
  if (G.turn) endTurnOf();
  G.ultArmed = false; G.ult = null; G.insert = null; G.pendingUlt = null;
  G.state = 'clear';
  later(0.6, waveClear);
}
// The member whose turn it was goes back to the start of the bar (a dodge on its turn gives a head start).
function endTurnOf() {
  const T = G.turn;
  if (!T) return;
  const m = G.party[T.i];
  G.turn = null;
  if (!m) return;
  m.av = Math.min(0.9, m.early || 0); m.early = 0;
  btRemoveStatus(m, 'slow');
  btHook('turnEnd', { member: m });
}
