'use strict';
// ---- the battle core -------------------------------------------------------------------------------------------
// Kits (who fights and how), the damage pipeline (基本設定 第五節「敵傷的順序」「加成怎麼疊」), the five shared
// statuses, the team's shield pool, bar pushes, the hooks kits / rules / enemies hang on, and the events the
// sound, effects and screens listen to. Kits and enemy files reach the engine only through DD.Battle
// (_notes/kit_api.md). B0's own top-level names start with `bt`.

// ==== kits ======================================================================================================
const BT_MOVE_EN = { basic: 25, s1: 30, s2: 35 };
const btKitBase = Object.assign({}, DD.kits);      // the stand-ins of js/data/party.js: their look fills gaps in a replacement
const btKitSeen = new WeakMap();
// The kit for an id with every field filled in (null when there is none). A kit file can replace DD.kits[id] at any time
// before a fight; each fight reads it again.
function btKit(id) {
  const raw = DD.kits[id];
  if (!raw) return null;
  let K = btKitSeen.get(raw);
  if (K) return K;
  const base = btKitBase[id] || {};
  K = Object.assign({}, raw);
  K.id = id;
  for (const k of ['name', 'glyph', 'color', 'ears', 'spd', 'hp']) if (K[k] == null && base[k] != null) K[k] = base[k];
  K.name = K.name || id; K.glyph = K.glyph || K.name.slice(0, 1); K.color = K.color || '#cfc6b4';
  K.ears = K.ears || 'round'; K.spd = K.spd || 5.5; K.hp = K.hp || MEMBER_HP;
  const basic = raw.basic || base.basic || {};
  K.basic = btMove(basic, 'basic', K);
  K.s1 = btMove(raw.s1 || basic, 's1', K);
  K.s2 = btMove(raw.s2 || raw.s1 || basic, 's2', K);
  K.ult = Object.assign({ name: '大招', mode: 'line', anim: 'crack', color: K.color, dmg: 20, desc: '' }, raw.ult || base.ult || {});
  btAnimFor(K.ult.anim, 'crack');
  K.ult.slot = 'ult';
  K.entry = Object.assign({ name: '進場', kind: 'none', desc: '' }, raw.entry || {});
  K.on = raw.on || {}; K.always = raw.always || {}; K.anchorOn = raw.anchorOn || {}; K.ui = raw.ui || {};
  btKitSeen.set(raw, K);
  return K;
}
function btMove(mv, slot, K) {
  const M = Object.assign({ name: slot === 'basic' ? '普攻' : '技能', color: K.color, area: 'single', anim: 'dash', dmg: 8,
    en: BT_MOVE_EN[slot], desc: '', target: 'enemy' }, mv);
  if (M.side == null) M.side = M.dmg;
  btAnimFor(M.anim, 'dash');
  const fx = (mv.effects || []).slice();                 // the old flags still work
  if (mv.weak) fx.push({ type: 'weak' });
  if (mv.slow) fx.push({ type: 'slow' });
  if (mv.push) fx.push({ type: 'push', v: mv.push });
  M.effects = fx; M.slot = slot;
  return M;
}
// An anim name nobody put in DD.data.anims gets the timing of `like`, keeping its own name as the style, so an effects
// file can still draw it (FX.act[style]); a kit that wants its own timing writes DD.data.anims[name] = {...} first.
function btAnimFor(name, like) {
  if (!name || ANIM[name]) return;
  ANIM[name] = Object.assign({}, ANIM[like], { fx: null, madeUp: true });
}
function btMul(id) {
  try {
    const c = DD.Profile && DD.Profile.combatMul ? DD.Profile.combatMul(id) : null;
    return { hp: (c && c.hp) || 1, dmg: (c && c.dmg) || 1 };
  } catch (err) { return { hp: 1, dmg: 1 }; }
}
// One fighter. Everything about it hangs here; kits keep their own state in m.ks.
function btMember(id, o) {
  const P = btKit(id) || btKit('rock');
  const mul = btMul(id), hp = Math.max(1, Math.round(P.hp * mul.hp));
  const m = { id, P, name: P.name, hp, maxHp: hp, dmgMul: mul.dmg, en: 0, dead: false, av: 0, early: 0,
    st: [], dodgeN: 0, bonus: [], ks: {}, anchored: !!(o && o.anchored), flash: 0, hpFlash: 0, enFlash: 0 };
  btCall(P.init, m, DD.Battle);
  return m;
}
// ---- who fights ----
const btHas = id => !!DD.kits[id];
function btOwns(id) { try { return !DD.Profile || !DD.Profile.owned || !!DD.Profile.owned(id); } catch (err) { return true; } }
function btTeamIds() {
  let ids = [];
  try { ids = (DD.Profile && DD.Profile.team ? DD.Profile.team() : []) || []; } catch (err) { ids = []; }
  ids = ids.filter((id, i) => btHas(id) && btOwns(id) && ids.indexOf(id) === i).slice(0, 3);
  if (!ids.length) ids = ['ashi', 'mi', 'qing'].filter(id => btHas(id) && btOwns(id)).slice(0, 3);
  if (!ids.length) ids = ['ashi'].filter(btHas);
  if (!ids.length) ids = PARTY.map(p => p.id);
  return ids;
}
// node.party fixes the team for that fight (the prologue: p-1 只有阿拾, p-2 只有蜜姊, p-3 三人); otherwise the team the
// player picked, as saved (a new save has only 阿拾: one person fights, that is fine).
function btBattleIds(N) {
  const fixed = N && Array.isArray(N.party) ? N.party.filter(btHas).slice(0, 3) : null;
  return fixed && fixed.length ? fixed : btTeamIds();
}
// Dev jumps only (proto.node): fill the team up to three with the chapter-one fighters, joined or not.
const BT_FILL = ['ashi', 'mi', 'qing', 'zhong'];
function btFillTeam(ids) {
  for (const id of BT_FILL) if (ids.length < 3 && !ids.includes(id) && btHas(id)) ids.push(id);
  return ids;
}
function btAnchorId(ids) {
  let a = null;
  try { a = DD.Profile && DD.Profile.anchor ? DD.Profile.anchor() : null; } catch (err) { a = null; }
  return a === 'ashi' && btHas(a) && btOwns(a) && !ids.includes(a) ? a : null;
}
// Between fights G.party holds the team, then others who joined, up to three; nobody the story has not met yet.
function btHubParty() {
  const ids = btTeamIds().filter(btOwns);
  const add = id => { if (ids.length < 3 && !ids.includes(id) && btHas(id) && btOwns(id)) ids.push(id); };
  BT_FILL.forEach(add);
  Object.keys(DD.kits).forEach(add);
  if (!ids.length) ids.push(btHas('ashi') ? 'ashi' : PARTY[0].id);
  return ids.map(id => btMember(id));
}
function btWaves(N) { return (N && DD.data.waves && DD.data.waves[N.id]) || (N && N.waves) || null; }

// ==== hooks and events ===========================================================================================
function btCall(f, ...args) {
  if (typeof f !== 'function') return undefined;
  try { return f(...args); } catch (err) { console.error('[戰鬥] 掛鉤出錯：', err); return undefined; }
}
const btEmit = (name, payload) => DD.bus.emit(name, payload);
// Every kit in the fight hears it: `on` while standing, `always` also when knocked down or anchored, `anchorOn` only anchored.
// c.self is the kit's own member. A hook may change fields of c (that is how dmgIn / energy / window work).
function btHook(name, c) {
  c = c || {};
  const B = DD.Battle;
  for (const m of G.party) {
    const P = m.P;
    if (!m.dead && P.on[name]) { c.self = m; btCall(P.on[name], c, B); }
    if (P.always[name]) { c.self = m; btCall(P.always[name], c, B); }
  }
  const a = G.anchor;
  if (a) {
    if (a.P.always[name]) { c.self = a; btCall(a.P.always[name], c, B); }
    if (a.P.anchorOn[name]) { c.self = a; btCall(a.P.anchorOn[name], c, B); }
  }
  c.self = null;
  return c;
}
const BT_RULE_ALIAS = { spawn: 'onSpawn', hit: 'onEnemyHit', enemyActEnd: 'onEnemyEnd' };
function btRule() { const BT = G.battle; return BT && BT.rule ? (DD.data.rules[BT.rule] || null) : null; }
function btRuleHook(name, ...args) {
  const R = btRule(), H = R && R.hooks;
  if (!H) return undefined;
  return btCall(H[name] || H[BT_RULE_ALIAS[name]], ...args, G.battle, DD.Battle);
}
function btFoeHook(e, name, ...args) {
  const H = e && e.T && e.T.hooks;
  return H ? btCall(H[name], e, ...args, DD.Battle) : undefined;
}
function btFoesHook(name, ...args) { for (const e of G.enemies.slice()) if (!e.dead) btFoeHook(e, name, ...args); }

// ==== teaching cards that the fight itself brings up (tutorial.js: TUT[k]) ==============================================
// A kit or the engine calls B.teach(k) the first time something happens (被補 heal, 蜜姊掉血集能量 mi, 晴哥大招 pushbar,
// 小夜燈 lamp, 第一次流血 bleed, 老鍾 zhong). It is always announced on the bus as 'tut' { k }; the card itself waits for
// a quiet moment (the bars running, nobody acting) and shows once per save, only on a real run (proto.node / proto.fight
// jumps are left alone) and only while the player has not turned the later cards off.
const btTutQ = [];
function btTeach(k) {
  if (!k) return;
  btEmit('tut', { k });
  if (typeof tut === 'undefined' || !tut || !tut.later || (tut.seen && tut.seen[k]) || btTutQ.includes(k)) return;
  if (typeof TUT !== 'undefined' && TUT && !TUT[k]) return;      // no card written for it (yet)
  btTutQ.push(k);
}
function btTeachTick() {
  if (!btTutQ.length || !G || !G.battle || G.state !== 'run' || G.act || G.def || G.ult || G.ultArmed || paused) return false;
  if (G.run && G.run.test) { btTutQ.length = 0; return false; }
  const k = btTutQ.shift();
  if (typeof tut === 'undefined' || !tut || !tut.later || (tut.seen && tut.seen[k])) return false;
  if (typeof tutMark === 'function') tutMark(k); else if (tut.seen) tut.seen[k] = true;
  if (DD.UI.has('tutorial')) DD.UI.open('tutorial', { k, later: true });
  else if (typeof tutShow === 'function') tutShow(k);
  else return false;
  return true;
}

// ==== little numbers and words (基本設定 第五節「跳字」) ==========================================================
// at: 'foe' over an enemy (the same enemy's numbers come 0.25 s apart), 'front' over the one in front (three at most),
//     'row' on a member's status bar (the same row and colour within a moment add up), anything else: where x, y say.
function btPop(o) {
  if (!G.pops) G.pops = [];
  if (!G.popAt) G.popAt = {};
  const p = Object.assign({ text: '', color: '#f3ead8', size: 34, life: 1.0, max: 1.0, delay: 0, icons: null, avatar: null, layer: 'world', rise: 60 }, o);
  if (o.at === 'foe' && o.e) {
    const e = o.e, key = 'e' + e.uid, t = G.clock || 0, last = (G.popAt[key] || -9);
    p.delay = Math.max(0, last + BT_STAGGER - t);
    G.popAt[key] = t + p.delay;
    const near = G.pops.filter(q => q.at === 'foe' && q.e === e && q.life > q.max - 0.45).length;   // close together: fan out sideways
    p.x = e.x + (o.dx || 0) + [0, 58, -58][near % 3]; p.y = e.y - e.r * 0.25 + [0, 20, 34][near % 3];   // on the body: the head keeps its bar and badges
    if (o.rise == null) p.rise = 46;
  } else if (o.at === 'front') {
    const live = G.pops.filter(q => q.at === 'front' && q.life > 0);
    if (live.length >= 3) live[0].life = 0;      // three at most near the one in front
    p.x = HOME.x + HERO_R + 40 + (o.dx || 0); p.y = HOME.y - HERO_R - 40 - live.length * 46;
  } else if (o.at === 'row' && o.m) {
    p.layer = 'panel';
    const same = G.pops.find(q => q.at === 'row' && q.m === o.m && q.color === p.color && q.sum != null && q.max - q.life < 0.35);
    if (same && o.sum != null) { same.sum += o.sum; same.text = (o.sum >= 0 ? '+' : '-') + Math.abs(same.sum); same.life = same.max; return same; }
  }
  G.pops.push(p);
  return p;
}
function btRowPop(m, n, color, icons) {
  if (!m || !n) return;
  btPop({ at: 'row', m, sum: n, text: (n >= 0 ? '+' : '-') + Math.abs(n), color, size: 30, icons, rise: 30, life: 0.9, max: 0.9 });
}
function btTickPops(dt) {
  G.clock = (G.clock || 0) + dt;
  if (!G.pops) return;
  // a pull has started: the words by the one in front (「X 出手」) make way for the move's name at the same place
  const pulling = typeof ptr !== 'undefined' && ptr && ptr.mode === 'aim' && G.state === 'aim';
  for (const p of G.pops) {
    if (pulling && p.at === 'front' && p.life > 0.12) p.life = 0.12;
    if (p.delay > 0) { p.delay -= dt; continue; }
    p.life -= dt; p.oy = (p.oy || 0) - p.rise * dt;
  }
  G.pops = G.pops.filter(p => p.life > 0);
}

// ==== the five statuses (基本設定 第五節) ==========================================================================
// bleed, burn: tick 3 when the owner's turn begins, one round each tick, at most 6 rounds.  weak: the next act deals half.
// expose: hit harder by N% (on an enemy: until it acts; on us: until we are next hit, a dodge counts; cleared at wave end;
// two sources do not add, the bigger one stays).  slow: the bar runs slower until its owner acts.
// More kinds can be added to DD.statusKinds (K3); `bad: false` means a good one (not counted against the limit of two).
const BT_STATUS_ORDER = ['bleed', 'burn', 'weak', 'expose', 'slow'];
DD.statusKinds = Object.assign({
  bleed:  { name: '流血', color: '#E0533F', tick: true },
  burn:   { name: '灼燒', color: '#F07A2A', tick: true },
  weak:   { name: '弱化', color: '#f3ead8' },
  expose: { name: '破綻', color: '#F6D365', v: 30 },
  slow:   { name: '慢', color: '#8DB6D6' },
}, DD.statusKinds || {});
const btSide = u => (u && u.T ? 'foe' : 'us');
function btStatus(u, kind) { return u && u.st ? u.st.find(s => s.kind === kind) || null : null; }
function btBadCount(u) { return u.st.filter(s => { const D = DD.statusKinds[s.kind]; return D && D.bad !== false; }).length; }
function btAddStatus(u, kind, o) {
  o = o || {};
  const D = DD.statusKinds[kind];
  if (!D || !u || u.dead || u.anchored || (u.T && u.T.noStatus)) return false;
  const side = btSide(u);
  const c = { target: u, side, kind, o, block: false, redirect: null };
  // A third bad status does not stick: check that first, so a kit's 「擋下」 (晴哥's check-up, 老鍾's 我處理) is not
  // used up on one that would not have stuck anyway. More turns on a bleed or burn already there do land, so the
  // kits hear those too (each is a bad status coming in).
  const capped = () => side === 'us' && D.bad !== false && !btStatus(u, kind) && btBadCount(u) >= BT_BAD_MAX;
  if (capped()) return false;
  if (side === 'us') btHook('statusIn', c);   // a kit can stop it, or take it on someone else
  if (c.block) return false;
  if (c.redirect && c.redirect !== u) { const r = c.redirect; return btAddStatus(r, kind, Object.assign({}, o, { redirected: true })); }
  let s = btStatus(u, kind);
  if (!s) {
    if (capped()) return false;
    s = { kind, turns: 0, v: 0, src: null };
    u.st.push(s);
    u.st.sort((a, b) => btOrder(a.kind) - btOrder(b.kind));
  }
  if (D.tick) s.turns = Math.min(BT_TICK_MAX, s.turns + Math.max(1, Math.round(o.turns || o.v || 1)));
  else if (o.turns) s.turns = Math.max(s.turns, o.turns);
  if (kind === 'expose') s.v = Math.max(s.v || 0, o.v || D.v);
  else if (!D.tick && o.v != null) s.v = Math.max(s.v || 0, o.v);
  s.src = o.src || s.src;
  const v = D.tick ? s.turns : s.v;
  if (side === 'us' && kind === 'bleed') btTeach('bleed');   // the first time one of us bleeds
  btEmit('status', { target: u, side, kind, op: 'add', v });
  btHook('status', { target: u, side, kind, op: 'add', v });
  return true;
}
function btOrder(kind) { const i = BT_STATUS_ORDER.indexOf(kind); return i < 0 ? 99 : i; }
function btRemoveStatus(u, kind) {
  const s = btStatus(u, kind);
  if (!s) return false;
  u.st.splice(u.st.indexOf(s), 1);
  btEmit('status', { target: u, side: btSide(u), kind, op: 'end', v: 0 });
  btHook('status', { target: u, side: btSide(u), kind, op: 'end', v: 0 });
  return true;
}
// The start of the owner's turn (a member's turn, an enemy's act): bleed and burn tick.
function btTick(u) {
  for (const kind of Object.keys(DD.statusKinds)) {
    const s = btStatus(u, kind), D = DD.statusKinds[kind];
    if (!s || !D.tick || u.dead) continue;
    const n = D.dmg || BT_TICK;
    if (u.T) btHitFoe(u, n, { noTrigger: true, tick: kind });
    else btHurt(u, n, { kind: 'tick', tick: kind });
    s.turns--;
    btEmit('status', { target: u, side: btSide(u), kind, op: 'tick', v: s.turns });
    btHook('status', { target: u, side: btSide(u), kind, op: 'tick', v: s.turns });
    if (s.turns <= 0) btRemoveStatus(u, kind);
  }
}

// ==== the shield pool, heals, energy, "next move +X%" ==============================================================
function btAddShield(n, from) {
  n = Math.round(n || 0);
  if (n <= 0 || !G.battle) return 0;
  const before = G.shield;
  G.shield = Math.min(BT_SHIELD_MAX, G.shield + n);
  const got = G.shield - before;
  if (from) G.shieldFrom = from;
  G.shieldFlash = 0.6;
  btEmit('shield', { amount: got, total: G.shield, from: from || null });
  btHook('shield', { amount: got, total: G.shield, from: from || null });   // a kit may take its share back out (removeShield)
  const net = Math.max(0, Math.min(got, G.shield - before));
  if (net > 0) {                                 // on the giver's status bar (or by the shield line when it came from elsewhere)
    if (from && G.party.includes(from)) btPop({ at: 'row', m: from, text: '護盾 +' + net, color: '#b9d4e8', size: 26, rise: 24 });
    else btPop({ text: '護盾 +' + net, x: PANEL.x + PANEL.w + 70, y: PANEL.y - 20, color: '#b9d4e8', size: 26, layer: 'panel', rise: 20 });
  }
  return got;
}
// Take shield out of the team's pool (null: all of it). o: { by (who took it), quiet }. Returns how much came out.
function btRemoveShield(n, o) {
  o = o || {};
  const take = Math.max(0, Math.min(G.shield, n == null ? G.shield : Math.round(n || 0)));
  if (!take) return 0;
  G.shield -= take; G.shieldFlash = 0.4;
  if (!G.shield) G.shieldFrom = null;
  btEmit('shield:remove', { amount: take, total: G.shield, by: o.by || null });   // not a hit: no shield-break effect
  return take;
}
// The team's shield skips this member (蜜姊 不准補我): kit.noShield(m) or m.noShield.
function btSkipsShield(m) {
  if (!m) return false;
  if (m.P && typeof m.P.noShield === 'function') return !!btCall(m.P.noShield, m, DD.Battle);
  return !!m.noShield;
}
// Healing. Every heal asks the kits first (healIn: even at full hp, before anything changes): a hook may set c.amount,
// or c.cancel = true to turn it down (蜜姊 不准補我 throws it at an enemy instead). c.between: the heal between waves.
function btHeal(m, n, o) {
  o = o || {};
  if (!m || m.dead || m.anchored || !(n > 0)) return 0;
  const c = btHook('healIn', { target: m, amount: Math.round(n), from: o.from || null, tag: o.tag || null, cancel: false,
    between: G.state === 'clear', full: m.hp >= m.maxHp });
  if (c.cancel || !(c.amount > 0)) return 0;
  const got = Math.min(Math.round(c.amount), m.maxHp - m.hp);
  if (got <= 0) return 0;
  m.hp += got; syncHp();
  m.hpFlash = 0.5;
  if (o.from && o.from.anchored) o.from.flash = 0.8;   // the anchor strip lights up
  btEmit('heal', { target: m, amount: got });
  btHook('heal', { target: m, amount: got, from: o.from || null, tag: o.tag || null });
  if (!o.quiet) btRowPop(m, got, '#8CC79B');
  return got;
}
// HP a move takes from our own side (蜜姊 還給你, 晴哥 扎一針…): no shield, no damage cut, never below 1.
// o: { silent, tag, transfer }. transfer: true (or tag '搬血') marks hp that only moves between us (齊叔 搬血): the hurt
// hook gets it, so a kit can leave it out (晴哥's record does).
function btCost(m, n, o) {
  o = o || {};
  if (!m || m.dead || m.anchored || !(n > 0)) return 0;
  const lost = Math.max(0, Math.min(Math.round(n), m.hp - 1));
  if (!lost) return 0;
  m.hp -= lost; syncHp();
  if (!o.silent) btRowPop(m, -lost, '#ff9b8b');
  const transfer = !!(o.transfer || o.tag === '搬血');
  btHook('hurt', { target: m, amount: lost, source: 'cost', tag: o.tag || (transfer ? '搬血' : null), transfer, from: o.from || null });
  return lost;
}
function btEnergy(m, n, o) {
  if (!m || m.dead || m.anchored || !(n > 0)) return 0;
  const c = btHook('energy', { member: m, amount: n, why: (o && o.why) || null });
  const k = Math.max(0, Math.round(c.amount || 0)), before = m.en;
  m.en = Math.min(ENERGY_MAX, m.en + k);
  if (m.en > before) m.enFlash = 0.4;
  if (before < ENERGY_MAX && m.en >= ENERGY_MAX) btHook('ultReady', { member: m });   // the ultimate just came up
  return m.en - before;
}
function btAddNext(m, pct, tag) {
  if (!m || m.dead || !(pct > 0)) return;
  m.bonus.push({ v: pct / 100, tag: tag || '' });
  btPop({ at: 'row', m, text: '下一招 +' + Math.round(pct) + '%', color: '#F6D365', size: 26, rise: 24 });
}
// The share a member's next basic attack or skill gets: the dodge bonus plus every "next move +X%".
function btNextShare(m, forUlt) {
  if (!m) return 0;
  const dodge = (m.dodgeN || 0) * COUNTER_STEP;
  return forUlt ? dodge : dodge + m.bonus.reduce((s, b) => s + b.v, 0);
}

// ==== bar pushes ====================================================================================================
// Back down the bar, at most to -20%; one enemy at most 60% (a boss 40%) between two of its acts, every push counted together.
function btPush(e, amt, o) {
  o = o || {};
  if (!e || e.dead || !e.T || e.T.object || !(amt > 0)) return 0;
  const cap = e.T.boss ? BT_PUSH_CAP_BOSS : BT_PUSH_CAP;
  const n = Math.max(0, Math.min(amt, cap - (e.pushed || 0), e.av - BT_PUSH_FLOOR));
  if (n < 0.005) { if (!o.quiet) btPop({ at: 'foe', e, text: '推不動', color: '#c9c1ad', size: 26, dx: e.r * 0.6 }); return 0; }
  e.av -= n; e.pushed = (e.pushed || 0) + n;
  if (!o.quiet) btPop({ at: 'foe', e, text: '後退', color: '#d8f0fa', size: 26, dx: e.r * 0.6 });
  const c = { enemy: e, amount: n, src: o.src || null };
  btHook('push', c);
  btFoeHook(e, 'pushed', n);
  btEmit('push', c);
  return n;
}
function btPushMember(m, amt) { if (m && !m.dead && m.av < 1) m.av = Math.max(0, m.av - amt); }
// Forward on the bar. A member already at the line (or acting) keeps it as a head start for after its turn.
function btAdvance(u, amt) {
  if (!u || u.dead || !(amt > 0)) return;
  if (u.T) { u.av = Math.min(1, u.av + amt); return; }
  const i = G.party.indexOf(u);
  if (u.av >= 1 || (G.turn && G.turn.i === i)) u.early = Math.min(BT_EARLY_MAX, (u.early || 0) + amt);
  else u.av = Math.min(1, u.av + amt);
}

// ==== damage: an enemy on one of us (基本設定 第五節「敵傷的順序」) =================================================
// o: { enemy, act, kind: 'hit' | 'tick', block, weak, off (打偏) }. Kits' dmgIn hooks only add to c.mods (they run for
// the circles' preview too, so they must not change anything else).
function btFoeDmg(m, base, o) {
  let d = base;
  if (o.weak || o.off) d /= 2;                                   // 1. 弱化 or 打偏, counted once
  const mods = { plus: [], minus: [] }, e = o.enemy || null, tick = o.kind === 'tick';
  if (e && !tick) {
    if (e.deal) mods.plus.push({ v: e.deal / 100, tag: '背水' });
    if (o.act && o.act.deal) mods.plus.push({ v: o.act.deal / 100, tag: '蓄力' });
  }
  const ex = btStatus(m, 'expose');
  if (ex && !tick) mods.plus.push({ v: ex.v / 100, tag: '破綻' });
  btHook('dmgIn', { target: m, enemy: e, act: o.act || null, kind: o.kind || 'hit', mods, base });
  const plus = clamp(btSum(mods.plus), 0, BT_PLUS_CAP), minus = clamp(btSum(mods.minus), BT_MINUS_CAP, 0);
  d *= 1 + plus + minus;                                         // 2. every % at once
  if (o.block) d *= BLOCK_TAKEN;                                 // 3. blocked: half
  return { n: Math.max(1, Math.round(d)), plus, minus };         // 4. rounded, at least 1
}
const btSum = list => list.reduce((s, q) => s + (q.v || 0), 0);
function btHurt(m, base, o) {
  o = o || {};
  if (!m || m.dead || m.anchored || !(base > 0)) return { n: 0, shield: 0, lost: 0, plus: 0, minus: 0 };
  const c = btFoeDmg(m, base, o);
  const sh = btSkipsShield(m) ? 0 : Math.min(G.shield, c.n);     // 5. the shield first, then hp (unless the shield skips this one)
  if (sh) {
    G.shield -= sh; G.shieldFlash = 0.4;
    btEmit('shield:spend', { amount: sh, total: G.shield, target: m, enemy: o.enemy || null, kind: o.kind || 'hit' });
  }
  const lost = Math.min(m.hp, c.n - sh);
  m.hp -= lost; G.stats.taken += lost; syncHp();
  if (lost > 0) m.hpFlash = 0.35;
  if (m.hp <= 0) btDown(m);
  else if (lost > 0) btHook('hurt', { target: m, amount: lost, source: o.kind === 'tick' ? 'tick' : 'hit', enemy: o.enemy || null, shielded: sh });
  if (o.kind === 'tick') {
    const col = (DD.statusKinds[o.tick] || {}).color || '#ff8b6b', icons = sh ? [{ kind: 'shield', n: sh }] : null;
    if (lost > 0) btRowPop(m, -lost, col, icons); else btPop({ at: 'row', m, text: '-0', color: col, size: 28, icons, rise: 30 });
  }
  return { n: c.n, shield: sh, lost, plus: c.plus, minus: c.minus, dead: m.dead };
}
// What a hit would take from the one in front, after the shield (for the numbers in the circles). Changes nothing.
function btPreview(m, base, o) {
  const c = btFoeDmg(m, base, o);
  const left = Math.max(0, c.n - (btSkipsShield(m) ? 0 : G.shield));
  return { n: left, lethal: left >= m.hp };
}
function btDown(m) {
  if (m.dead) return;
  m.dead = true; m.hp = 0; m.en = 0; m.st = []; m.dodgeN = 0; m.bonus = [];
  syncHp();
  const i = G.party.indexOf(m);
  G.readyQ = G.readyQ.filter(j => j !== i);
  if (G.turn && G.turn.i === i) G.turn = null;
  if (G.pendingUlt === i) G.pendingUlt = null;
  btPop({ at: 'front', text: m.name + ' 倒下', color: '#ff7b6b', size: 38 });
  btEmit('ko', { target: m, side: 'us' });
  btHook('ko', { target: m, side: 'us' });
  if (G.party.every(p => p.dead)) { G.state = 'over'; later(0.9, () => endGame(false)); return; }
  if (i === G.active) nextActive();
}

// ==== damage: one of us on an enemy =================================================================================
// o: { src (member or guest), A (the act it belongs to), auto (counters, follow-ups: no bonus used, no energy),
//      convert (turned from something else: no bonuses, never triggers, 40 at most), noTrigger (status ticks), pierce (past shields),
//      quiet (no number) }.  Returns the hp it took.
function btHitFoe(e, base, o) {
  o = o || {};
  if (!e || e.dead || !(base > 0)) return 0;
  const src = o.src || null, A = o.A || null, plain = o.convert || o.noTrigger;
  let d = base * ((src && src.dmgMul) || 1);
  if (o.convert) d = Math.min(d, BT_CONVERT_CAP);
  else if (!o.noTrigger) {
    const mods = { plus: [], minus: [] };
    if (A && A.plus) mods.plus.push({ v: A.plus, tag: '下一招' });
    const ex = btStatus(e, 'expose');
    if (ex) mods.plus.push({ v: ex.v / 100, tag: '破綻' });
    if (e.taken) mods.plus.push({ v: e.taken / 100, tag: '背水' });
    if (src && !src.guest) btHook('dmgOut', { member: src, target: e, A, mods, base, auto: !!o.auto });
    d *= 1 + clamp(btSum(mods.plus), 0, BT_PLUS_CAP) + clamp(btSum(mods.minus), BT_MINUS_CAP, 0);
    if (A && A.weak) d *= 0.5;                                   // the attacker is 弱化
  }
  const n = Math.max(1, Math.round(d));
  let sh = 0;
  if (e.shield > 0 && !o.pierce) {
    sh = Math.min(e.shield, n); e.shield -= sh;
    if (e.shield <= 0) {                         // the shell broke: it shatters (render: btDrawShellBreaks), a word and a crack
      e.shield = 0; e.shellBreak = performance.now();
      if (!o.quiet) btPop({ at: 'foe', e, text: '殼破了', color: '#e6f2fa', size: 30, dx: 0 });
      try { DD.sfx('guard_break'); } catch (err) { /* no sound library */ }
    }
  }
  const dealt = Math.min(n - sh, e.hp);
  e.hp -= dealt; e.flash = 0.12;
  G.stats.dmg += dealt;
  if (A) A.dealt = (A.dealt || 0) + dealt;
  G.hitstop = Math.max(G.hitstop, 0.035); G.shake = Math.max(G.shake, 4);
  if (!o.quiet) {
    const col = o.tick ? DD.statusKinds[o.tick].color : o.auto ? '#ffe3a6' : '#fff2d6';
    btPop({ at: 'foe', e, text: '-' + n, color: col, size: o.tick ? 28 : o.auto ? 30 : 36, avatar: o.auto && src ? src.P : null,
      icons: sh ? [{ kind: 'shield', n: sh }] : null });
  }
  burst(e.x, e.y - e.r * 0.4, '#fff2d6', 8, 260);
  if (e.hp <= 0) btFoeDown(e, src);
  else { btFoeHook(e, 'hurt', dealt, o); btPhase(e); }
  if (!plain && src && !src.guest) btHook('dealt', { member: src, target: e, amount: dealt, A, auto: !!o.auto, killed: e.dead });
  return dealt;
}
function btFoeDown(e, src) {
  if (e.dead) return;
  e.dead = true; e.deathT = 0; e.hp = 0; e.st = []; e.taunt = null; e.charged = null; e.shield = 0;
  G.hitstop = Math.max(G.hitstop, 0.09); G.shake = Math.max(G.shake, 10);
  burst(e.x, e.y, e.T.color, 30, 380);
  btPop({ at: 'foe', e, text: e.T.object ? '壞了' : '擊倒', color: '#ffd36b', size: 40 });
  btEmit('ko', { target: e, side: 'foe' });
  btHook('ko', { target: e, side: 'foe', by: src || null });
  btFoeHook(e, 'death', src || null);
}
function btHealFoe(e, n) {
  if (!e || e.dead || !(n > 0)) return 0;
  const got = Math.min(Math.round(n), e.maxHp - e.hp);
  if (got <= 0) return 0;
  e.hp += got;
  btPop({ at: 'foe', e, text: '+' + got, color: '#9ad07a', size: 30 });
  return got;
}
// Bosses change when their hp drops past a line: what they hit for, what they take, and the order of their acts.
function btPhase(e) {
  const P = e.T.phases;
  if (!P || e.dead) return;
  const share = e.hp / e.maxHp;
  for (let k = P.length - 1; k > e.phase; k--) if (share < P[k].below) { btEnterPhase(e, k); break; }
}
function btEnterPhase(e, k) {
  const ph = e.T.phases[k];
  e.phase = k; e.cycle = 0; e.deal = ph.deal || 0; e.taken = ph.taken || 0;
  if (ph.reset) e.av = 0;                                        // its bar starts over (not a push)
  if (ph.charge) e.queueActs = [{ name: '蓄力', kind: 'charge', next: ph.charge }];
  btCall(ph.enter, e, DD.Battle);
  btFoeHook(e, 'phase', k);
  btPop({ at: 'foe', e, text: ph.say || '變得更兇了', color: '#F07A2A', size: 32 });
}

// ==== the enemy row ==================================================================================================
let btFoeUid = 0;
function btMakeFoe(k, slot) {
  let T = TYPES[k];
  if (!T) { console.warn('[戰鬥] 沒有這種敵人：' + k + '，先用快爪代替'); k = 'claw'; T = TYPES.claw; }
  const e = { k, T, slot, uid: ++btFoeUid, r: T.r, hp: T.hp, maxHp: T.hp, x: 0, y: 0, tx: 0, ty: 0, dead: false, flash: 0, deathT: 0,
    lunge: 0, tele: 0, kb: 0, av: T.object ? 0 : rnd(0, 0.3), st: [], pushed: 0, phase: -1, cycle: 0, deal: 0, taken: 0,
    shield: T.shield || 0, taunt: null, charged: null, queueActs: null, shadow: false, ks: {} };
  // old code and tests read and set e.weak / e.slow: they are the statuses now
  Object.defineProperty(e, 'weak', { get() { return !!btStatus(this, 'weak'); }, set(v) { if (v) btAddStatus(this, 'weak'); else btRemoveStatus(this, 'weak'); } });
  Object.defineProperty(e, 'slow', { get() { return !!btStatus(this, 'slow'); }, set(v) { if (v) btAddStatus(this, 'slow'); else btRemoveStatus(this, 'slow'); } });
  return e;
}
const btCounts = e => (e.T.counts != null ? !!e.T.counts : !e.T.object);
function waveDone() { return !G.enemies.some(e => !e.dead && btCounts(e)); }
function btLiving() { return G.enemies.filter(e => !e.dead); }
// A new one joins the row mid-wave (the alarm, 回來的's lamp). Returns it, or null when the row is full.
function btSpawnFoe(k, o) {
  const used = new Set(btLiving().map(e => e.slot));
  if (used.size >= BT_SLOT_MAX) return null;
  const T = TYPES[k] || TYPES.claw;
  let slot = -1;
  if (T.slot === 'last' || (o && o.last)) { for (let j = BT_SLOT_MAX - 1; j >= 0; j--) if (!used.has(j)) { slot = j; break; } }
  else for (let j = 0; j < BT_SLOT_MAX; j++) if (!used.has(j)) { slot = j; break; }
  if (slot < 0) return null;
  G.enemies = G.enemies.filter(e => !(e.dead && e.slot === slot));
  const e = btMakeFoe(k, slot);
  if (o && o.av != null) e.av = o.av;
  G.enemies.push(e);
  placeEnemies(btLiving());
  e.x = e.tx; e.y = e.ty - 180;
  btFoeHook(e, 'spawn');
  btHook('foeSpawn', { enemy: e });
  btEmit('foe:spawn', { enemy: e });
  return e;
}
// Where each place in the row is: three places, or four once the fourth is taken.
// Places go by rank: the living ones, left to right by slot, take the 3-place table (or the 4-place one when there are four).
function btSlotTable() { return G.enemies.filter(e => !e.dead).length > 3 ? L.SLOTS4 : L.SLOTS; }

// ==== the engine kits talk to =======================================================================================
DD.Battle = {
  get G() { return G; },
  get battle() { return G.battle; },
  party: () => G.party,
  living: () => G.party.filter(m => !m.dead),
  front: () => member(),
  anchor: () => G.anchor || null,
  member: id => G.party.find(m => m.id === id) || null,
  foes: () => btLiving(),
  realFoes: () => btLiving().filter(e => !e.T.object),
  row: () => livingRow(),
  // damage
  hit: (e, n, o) => btHitFoe(e, n, o),
  hurt: (m, n, o) => btHurt(m, n, Object.assign({ kind: 'hit' }, o)),
  cost: (m, n, o) => btCost(m, n, o),
  heal: (m, n, o) => btHeal(m, n, o),
  healTeam: (n, from) => { for (const m of G.party) btHeal(m, n, { from }); },
  healFoe: (e, n) => btHealFoe(e, n),
  // statuses
  addStatus: (u, kind, o) => btAddStatus(u, kind, o),
  removeStatus: (u, kind) => btRemoveStatus(u, kind),
  status: (u, kind) => btStatus(u, kind),
  taunt: (e, m) => { if (e && !e.dead && m && !m.dead) e.taunt = { m }; },
  shadow: e => { if (e && !e.dead) e.shadow = true; },
  // team
  addShield: (n, from) => btAddShield(n, from),
  removeShield: (n, o) => btRemoveShield(n, o),
  skipsShield: m => btSkipsShield(m),
  energy: (m, n, o) => btEnergy(m, n, o),
  addNext: (m, pct, tag) => btAddNext(m, pct, tag),
  // the bar
  push: (e, amt, o) => btPush(e, amt, o),
  pushMember: (m, amt) => btPushMember(m, amt),
  advance: (u, amt) => btAdvance(u, amt),
  interrupt(e) { if (e && !e.dead && !e.T.boss && e.charged) { e.charged = null; btPop({ at: 'foe', e, text: '打斷', color: '#8fe3d0', size: 30 }); return true; } return false; },
  // the row
  spawnFoe: (k, o) => btSpawnFoe(k, o),
  // words on screen
  pop: (text, x, y, color, size) => btPop({ text, x, y, color, size: size || 30 }),
  popOn: (u, text, color, size) => (u && u.T ? btPop({ at: 'foe', e: u, text, color, size: size || 30 }) : btPop({ at: 'row', m: u, text, color, size: size || 26, rise: 24 })),
  banner: (text, sub) => banner(text, sub),
  teach: k => btTeach(k),
  waveDone: () => waveDone(),
};
