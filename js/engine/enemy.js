'use strict';
// ---- enemy turn: dodge (left) or block (right) ----------------------------------------------
// An enemy reached the line: it acts now, even in the middle of your member's time (that countdown waits).
// One act each time (js/data/enemies.js): 'hit' — a string of hits on the one in front; 'all' — the same on everyone,
// only the one in front can dodge or block; 'charge' — a wind-up with no circles, its next act is the payoff.
function btAct(a, e) {
  const T = e.T;
  const A = Object.assign({ name: T.move || '攻擊', kind: 'hit', hits: T.hits || [8], tele: T.tele || 0.7 }, a || {});
  if (!Array.isArray(A.hits) || !A.hits.length) A.hits = T.hits || [8];
  return A;
}
// Which act comes next: a charged one first, then a phase's opening, then the fixed order (it loops), else the type's one attack.
function btNextAct(e) {
  if (e.charged) { const a = e.charged; e.charged = null; return Object.assign({}, a, { charged: true }); }
  if (e.queueActs && e.queueActs.length) return e.queueActs.shift();
  const ph = e.phase >= 0 && e.T.phases ? e.T.phases[e.phase] : null, list = (ph && ph.acts) || e.T.acts;
  if (list && list.length) { const a = list[e.cycle % list.length]; e.cycle++; return a; }
  return null;
}
function enemyStrike(e) {
  G.state = 'enemy';
  G.striker = e;
  G.queue = [];
  if (ptr && ptr.mode !== 'ui') ptr.mode = 'held';   // a pull in progress is called off; the finger can drag the ball next
  G.cursor.homing = true;
  e.pushed = 0;
  btTick(e);                                     // bleed and burn tick as its act begins
  if (e.dead) { G.strikeAct = null; G.actSum = null; later(0.35, endEnemyTurn); return; }
  let act = btAct(btNextAct(e), e);
  const swap = btFoeHook(e, 'beforeAct', act);
  if (swap && typeof swap === 'object') act = btAct(swap, e);
  const S = { enemy: e, act, hits: 0, hurt: 0, nonDodge: 0, answered: false, dodged: false, blocked: false, miss: false,
    charge: act.kind === 'charge', hurtSet: [], taunted: null };
  G.strikeAct = act; G.actSum = S;
  // taunt: for a string on the one in front, the taunter steps up; an attack on everyone uses it up all the same
  const tn = (e.taunt && e.taunt.m && !e.taunt.m.dead && e.taunt.m) || (G.firstTaunt && !G.firstTaunt.dead && G.firstTaunt) || null;
  e.taunt = null; G.firstTaunt = null;
  if (tn && act.kind === 'hit') {
    const i = G.party.indexOf(tn);
    if (i >= 0) { swapTo(i); S.taunted = tn; btPop({ at: 'front', text: tn.name + ' 引開了', color: tn.P.color, size: 30 }); }
  }
  // a shadow (夜班's kits): the one in front is missed; a boss is not fooled, it only hits half (打偏)
  G.actMiss = false; G.actOff = false;
  if (e.shadow && act.kind !== 'charge') { if (e.T.boss) G.actOff = true; else G.actMiss = true; }
  e.shadow = false;
  if (act.kind === 'charge') { btRemoveStatus(e, 'weak'); btRemoveStatus(e, 'expose'); btRemoveStatus(e, 'slow'); }  // a charge uses them up
  btHook('enemyAct', { enemy: e, act });
  btEmit('enemy:tele', { enemy: e, move: act.name, kind: act.kind === 'charge' ? 'charge' : act.kind === 'all' ? 'all' : 'hit' });
  G.queue = act.kind === 'charge' ? [{ e, i: 0, act }] : act.hits.map((_, i) => ({ e, i, act }));
  later(0.2, nextAttack);
}
function nextAttack() {
  if (G.state !== 'enemy') return;
  if (G.pendingUlt != null) {                    // an ultimate was queued: it cuts in before this attack
    const i = G.pendingUlt, m = G.party[i];
    G.pendingUlt = null;
    if (m && !m.dead && m.en >= ENERGY_MAX && G.enemies.some(e => !e.dead)) {
      armUlt(i, 'enemy');
      G.state = 'aim'; G.cursor.homing = true;
      if (ptr && ptr.mode !== 'ui') ptr.mode = 'held';
      banner('插入大招', m.name + '「' + m.P.ult.name + '」');
      return;
    }
  }
  const a = G.queue.shift();
  if (!a) { endEnemyTurn(); return; }
  if (a.e.dead) { G.queue = []; endEnemyTurn(); return; }
  const act = a.act;
  if (act.kind === 'charge') {
    G.def = { a, phase: 'tele', t: 0, teleDur: act.tele || BT_CHARGE_TELE, dur: 0, circles: [], kind: null, hit: null, charge: true };
    return;
  }
  const tele = a.i > 0 ? 0.35 : act.kind === 'all' ? Math.max(act.tele, BT_ALL_TELE) : act.tele;
  G.def = { a, phase: 'tele', t: 0, teleDur: tele, dur: settings.window, extra: 0, circles: [], kind: null, hit: null,
    all: act.kind === 'all', miss: G.actMiss, off: G.actOff };
}
function openWindow() {
  const D = G.def, k = settings.size, me = member(), e = D.a.e;
  // a kit can add a late part (晚一拍: c.extra) or keep only some circles (c.only = ['dodge']); so can the field (hooks.window)
  const c = btHook('window', { member: me, enemy: e, act: D.a.act, i: D.a.i, extra: 0, only: null });
  btRuleHook('window', c);
  D.extra = Math.max(0, c.extra || 0);
  // 序章 p-1 (the kit's lite mode, 阿拾.md「序章怎麼用他」): only the dodge circle; blocking is 蜜姊's, later
  let only = Array.isArray(c.only) && c.only.length ? c.only : null;
  if (!only && me && me.ks && me.ks.lite) only = ['dodge'];
  const made = [];
  for (const kd of ['dodge', 'block']) if (!only || only.includes(kd)) made.push(makeCircle(kd, CIRCLE_R * k, made));
  D.circles = made;
  const base = D.a.act.hits[D.a.i] || 0, o = { enemy: e, act: D.a.act, weak: !!btStatus(e, 'weak'), off: D.off };
  D.preview = { block: btPreview(me, base, Object.assign({ block: true }, o)), hit: btPreview(me, base, o) };
  D.phase = 'window'; D.t = 0; D.dur = settings.window + D.extra;
}
// Where a circle goes: never on the ball's start, the hero or the status bars; and, if it can, off the enemies' bodies
// and names (the moment you dodge you should still see who swings) and off a circle already placed.
function makeCircle(kind, r, others) {
  const Z = ZONES[kind], A = btAnchorRect();
  const live = G.enemies.filter(e => !e.dead);
  const names = typeof btFoeName === 'function' ? live.map(e => btFoeName(e).rect) : [];
  let best = null, bestBad = 1e9, firm = null;
  for (let k = 0; k < 240; k++) {
    const x = rnd(Z.l + r, Z.r - r), y = rnd(Z.t + r, Z.b - r);
    const away = R => x < R.x - r - 8 || x > R.x + R.w + r + 8 || y < R.y - r - 8 || y > R.y + R.h + r + 8;
    const clear = dist(x, y, CURSOR_HOME.x, CURSOR_HOME.y) > r + CURSOR_R + 70 && dist(x, y, G.cursor.x, G.cursor.y) > r + CURSOR_R + 70 &&
      dist(x, y, HOME.x, HOME.y) > r + HERO_R + 20 && G.party.every((m, i) => away(panelRow(i))) && (!A || away(A));
    if (!clear) { if (!firm) firm = { x, y }; continue; }
    let bad = names.filter(R => !away(R)).length * 2;
    for (const e of live) { const gap = dist(x, y, e.x, e.y) - (e.r + r + 20); if (gap < 0) bad += 1 + Math.min(2, -gap / 40); }
    for (const c of others || []) if (dist(x, y, c.x, c.y) < c.r + r + 24) bad += 3;
    if (bad < bestBad) { best = { x, y }; bestBad = bad; }
    if (!bad) break;
  }
  const P = best || firm || { x: (Z.l + Z.r) / 2, y: (Z.t + Z.b) / 2 };
  return { kind, r, x: P.x, y: P.y };
}
// Check the whole path the ball moved along this step; take the circle it reaches first.
function checkCircles(ox = G.cursor.x, oy = G.cursor.y) {
  const D = G.def;
  if (!D || D.phase !== 'window') return;
  const dx = G.cursor.x - ox, dy = G.cursor.y - oy, L2 = dx * dx + dy * dy;
  let best = null, bestT = 2;
  for (const c of D.circles) {
    const t = L2 ? clamp(((c.x - ox) * dx + (c.y - oy) * dy) / L2, 0, 1) : 1;
    if (dist(ox + dx * t, oy + dy * t, c.x, c.y) <= c.r && t < bestT) { best = c; bestT = t; }
  }
  if (best) resolveDef(best.kind, best);
}
// One hit settles: kind is 'dodge', 'block', 'none' (not answered in time) or 'miss' (撲空, no circles at all).
function resolveDef(kind, c) {
  const D = G.def, e = D.a.e, act = D.a.act, h = G.hero, me = member(), S = G.actSum || { hurtSet: [] };
  const base = act.hits[D.a.i] || 0, weak = !!btStatus(e, 'weak') && !D.miss;
  const late = (kind === 'dodge' || kind === 'block') && D.phase === 'window' && D.extra > 0 && D.t > D.dur - D.extra;
  D.react = D.t;
  D.atkP = D.phase === 'window' ? Math.min(1, D.t / D.dur) : 1;
  D.phase = 'result'; D.t = 0; D.kind = kind; D.hit = c || null; D.fxDone = false; D.late = late;
  const o = { enemy: e, act, weak, off: D.off };
  let r = { n: 0, shield: 0, lost: 0, plus: 0, minus: 0 }, word = '', color = '#f3ead8';
  if (kind === 'miss') { word = '撲空'; color = '#c9c1ad'; S.miss = true; }
  else if (kind === 'dodge') {
    G.stats.dodge++; h.dodgeT = 0.4;
    btEnergy(me, ENERGY_DODGE, { why: 'dodge' });
    me.dodgeN = Math.min(COUNTER_MAX, (me.dodgeN || 0) + 1);
    btAdvance(me, DODGE_PUSH);                   // a dodge also moves you ahead on the bar
    word = '閃開'; color = '#8fd3ff'; S.dodged = true;
  } else if (kind === 'block') {
    r = btHurt(me, base, Object.assign({ block: true }, o));
    G.stats.block++; h.guard = 0.55;
    if (!me.dead) btEnergy(me, ENERGY_BLOCK, { why: 'block' });
    word = '擋' + (r.lost ? ' -' + r.lost : ''); color = '#ffb35c'; S.blocked = true;
  } else {
    r = btHurt(me, base, o);
    G.stats.hit++; h.hurt = 0.35; G.shake = Math.max(G.shake, 14);
    word = '被打中' + (r.lost ? ' -' + r.lost : ''); color = '#ff7b6b';
  }
  if (late) { word = '晚一拍　' + word; color = '#5C8FE0'; }
  const icons = [];
  if (r.shield) icons.push({ kind: 'shield', n: r.shield });
  if (r.minus < 0) icons.push({ kind: 'minus', n: Math.round(-r.minus * 100) });
  if (r.plus > 0) icons.push({ kind: 'plus', n: Math.round(r.plus * 100) });
  btPop({ at: 'front', text: word, color, size: 40, icons: icons.length ? icons : null });
  if (kind !== 'miss') {
    S.answered = true; S.hits++; S.hurt += r.lost;
    if (kind !== 'dodge') S.nonDodge++;
    if (r.lost > 0 && !S.hurtSet.includes(me)) S.hurtSet.push(me);
    btRemoveStatus(me, 'expose');                // hit (or dodged): 破綻 on us is used up
  }
  if (D.all) for (const m of G.party) {          // an attack on everyone: the others take it as it comes
    if (m === me || m.dead) continue;
    const q = btHurt(m, base, { enemy: e, act, weak, kind: 'hit' });
    btRowPop(m, -q.lost, '#ff8b6b', q.shield ? [{ kind: 'shield', n: q.shield }] : null);
    S.hurt += q.lost;
    if (q.lost > 0 && !S.hurtSet.includes(m)) S.hurtSet.push(m);
    btRemoveStatus(m, 'expose');
    S.nonDodge++;
  }
  const result = kind === 'miss' ? 'miss' : late ? 'late' : kind === 'none' ? 'hit' : kind;
  btEmit('enemy:resolve', { enemy: e, target: me, dmg: r.lost, result });
  // the settings' "buzz when hit" (world-core.js) listens for this one; FX stopped sending it once enemy:resolve came
  btEmit('fx:resolve', { result: kind === 'none' ? 'hit' : kind, enemy: e, target: me, dmg: r.lost, late });
  const cc = { member: me, enemy: e, act, i: D.a.i, result, kind: kind === 'none' ? 'hit' : kind, late, taken: r.lost, total: r.n,
    shielded: r.shield, taunted: S.taunted, x: h.x + 40, y: h.y - HERO_R - 40 };
  if (kind !== 'miss') btHook('foeHitDone', cc);
  btHook(cc.kind, cc);                           // dodge / block / hit / miss
  btRuleHook(cc.kind, cc);
  btFoeHook(e, 'hitDone', cc);
}
// A charge settles: no circles; it is ready to hit harder next time.
function btSettleCharge() {
  const D = G.def, e = D.a.e, act = D.a.act;
  let next = act.next;
  if (!next) { const a = btAct(btNextAct(e), e); next = Object.assign({}, a, { deal: (a.deal || 0) + 50 }); }
  e.charged = next;
  D.phase = 'result'; D.t = 0; D.kind = 'charge'; D.fxDone = true; D.atkP = 0;
  btPop({ at: 'foe', e, text: '蓄力', color: '#F07A2A', size: 40 });
  banner(e.T.name + ' 蓄力', '下一下「' + (next.name || e.T.move) + '」會更重');
}
function updateDef(dt) {
  const D = G.def;
  if (!D) return;
  D.t += dt;
  const e = D.a.e;
  if (D.phase === 'tele') {
    e.tele = Math.min(1, D.t / D.teleDur);
    if (D.t >= D.teleDur) {
      e.tele = 0;
      if (D.charge) btSettleCharge();
      else if (D.miss) resolveDef('miss', null);
      else openWindow();
    }
  } else if (D.phase === 'window') {
    checkCircles();
    if (G.def === D && D.phase === 'window' && D.t >= D.dur) resolveDef('none', null);
  } else if (D.phase === 'result') {
    e.lunge = D.kind === 'charge' ? 0 : Math.max(0, Math.sin(Math.min(1, D.t / 0.4) * Math.PI));
    if (D.t >= (D.kind === 'charge' ? 0.7 : 0.5)) {
      e.lunge = 0;
      G.def = null;
      if (ptr && ptr.mode === 'def') ptr.mode = 'held'; // the held finger re-engages on its next move (see pointermove)
      G.cursor.homing = true;
      later(0.1, nextAttack);
    }
  }
}
function endEnemyTurn() {
  G.def = null;
  G.cursor.homing = true;
  if (ptr && ptr.mode !== 'ui') ptr.mode = 'held';   // a finger still down from the attack never fires by accident
  const e = G.striker, act = G.strikeAct, S = G.actSum || { hurtSet: [] };
  G.striker = null; G.strikeAct = null; G.actSum = null;
  if (e) {
    e.av = 0; e.pushed = 0;
    if (act && act.kind !== 'charge') { btRemoveStatus(e, 'weak'); btRemoveStatus(e, 'expose'); btRemoveStatus(e, 'slow'); }
    const B = DD.Battle;
    if (act && !e.dead) {
      for (const f of act.effects || []) {         // e.g. 抱一下: bleed on whoever lost hp to it
        const who = f.on === 'all' ? G.party.filter(m => !m.dead) : S.hurtSet.filter(m => !m.dead);
        for (const m of who) btAddStatus(m, f.type, { turns: f.turns, v: f.v, src: e });
      }
      if (act.self) { const n = Math.min(act.self, e.hp - 1); if (n > 0) { e.hp -= n; btPop({ at: 'foe', e, text: '-' + n, color: '#c9c1ad', size: 28 }); btPhase(e); } }
      if (act.summon) btSpawnFoe(act.summon);
      btCall(act.run, e, act, B);
    }
    if (act) {
      btFoeHook(e, 'afterAct', act, S);
      for (const q of btLiving()) if (q !== e) btFoeHook(q, 'foeAct', e, act);
      btHook('enemyActEnd', { enemy: e, act, sum: S });
      btRuleHook('enemyActEnd', e, act);
    }
  }
  if (G.state === 'over') return;
  if (waveDone()) { btEndWave(); return; }
  resumeBars();
}
// Back to what the enemy cut into: the member's turn (its countdown carries on) or the running bar.
function resumeBars() {
  const T = G.turn;
  if (T && G.party[T.i] && !G.party[T.i].dead) { swapTo(T.i); G.state = 'aim'; }
  else { G.turn = null; G.state = 'run'; G.runHold = 0.25; }
}

// ---- the helper on the side (node.guest: 老鍾 in 1-2, 齊叔 in 1-4) ------------------------------------------------
// Not in the party and not yours to control: it runs its own bar and hits on its own. A kit's `guest` field, or
// DD.data.guests[id] (K3), says how: { name, color, glyph, spd, dmg, act(g, B) }.
// Before the story gives a helper's name, the fight must not give it either: 老鍾 tells hers only after 1-2, 齊叔 is
// 「主委」 until the end of 1-4. Until they have joined, what the screen shows (g.label: the banners, the name plate, the
// glyph on the bar) is what the story calls them; g.name stays the real one (events, saves and tests know them by it).
// DD.data.guests[id].alias = { name, glyph } can say it instead.
const BT_GUEST_ALIAS = { zhong: { name: '斑鬣狗', glyph: '？' }, qi: { name: '主委', glyph: '委' } };
function btGuestAlias(id, D) {
  let met = false;
  try { met = !!(DD.Profile && DD.Profile.owned && DD.Profile.owned(id)); } catch (err) { met = false; }
  return met ? null : (D && D.alias) || BT_GUEST_ALIAS[id] || null;
}
function btMakeGuest(id) {
  const D = (DD.data.guests && DD.data.guests[id]) || {}, K = btKit(id), meta = (DD.data.meta && DD.data.meta[id]) || {};
  const kg = (K && K.guest) || {}, al = btGuestAlias(id, D);
  const P = { id, name: D.name || (K && K.name) || meta.name || '幫手', color: D.color || (K && K.color) || meta.color || '#DADDE0',
    ears: D.ears || (K && K.ears) || meta.ears || 'round' };
  P.glyph = D.glyph || (K && K.glyph) || meta.glyph || P.name.slice(0, 1);
  if (al) P.glyph = al.glyph || P.glyph;
  return { id, guest: true, P, name: P.name, label: (al && al.name) || P.name, dmgMul: 1, spd: D.spd || kg.spd || 4.5, dmg: D.dmg || kg.dmg || 12,
    move: D.move || kg.name || '出手', act: D.act || kg.act || null, av: rnd(0.1, 0.4), anim: 0, target: null, ks: {} };
}
function btUpdateGuest(dt, k) {
  const g = G.guest;
  if (!g) return;
  g.av = Math.min(1, g.av + dt * k / g.spd);
  if (g.av >= 1 && G.state === 'run' && !G.act && !G.def) btGuestAct();
}
function btGuestAct() {
  const g = G.guest, B = DD.Battle;
  g.av = 0; g.anim = 0.55;
  if (g.act) { btCall(g.act, g, B); return; }
  const t = B.realFoes().sort((a, b) => a.slot - b.slot)[0] || B.foes()[0];
  if (!t) return;
  g.target = t;
  later(0.22, () => {
    if (G.guest !== g || t.dead) return;
    const r = btHitFoe(t, g.dmg, { src: g, auto: true });
    t.kb = 0.8;
    btEmit('strike', { member: g, enemy: t, dmg: r || 0, x: t.x, y: t.y, style: 'guest', big: false, auto: true });
    burst(t.x, t.y, g.P.color, 12, 280);
    if (waveDone() && (G.state === 'run' || G.state === 'aim')) btEndWave();
  });
}
