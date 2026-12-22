'use strict';
function member() { return G.party[G.active]; }
function moveFor(d) {
  if (d < PULL_MIN) return null;
  return d < SKILL_SPLIT ? member().P.s1 : member().P.s2;
}
// ---- game state -----------------------------------------------------------------------------
function freshStats() { return { dodge: 0, block: 0, hit: 0, shots: 0, ults: 0, dmg: 0, taken: 0, wins: 0, links: 0, missed: 0 }; }
function newGame() {
  G = {
    state: 'hub', wave: 0, round: 1, hp: 0, maxHp: 0, enemies: [], queue: [], act: null,
    party: btHubParty(), anchor: null, guest: null,
    active: 0, ultArmed: false, ult: null, fellThisTurn: false, insert: null, pendingUlt: null,
    turn: null, readyQ: [], runHold: 0, striker: null, strikeAct: null, actSum: null, firstTaunt: null,
    world: makeWorld(), intro: null, battle: null, run: null, jump: null, story: null, toast: null,
    shield: 0, shieldFrom: null, shieldFlash: 0, showParty: false, fade: 0, fadeCol: '255,255,255',
    hero: { x: HOME.x, y: HOME.y, flash: 0, hurt: 0, guard: 0, dodgeT: 0, enter: 0.5, atk: 0, atkTier: 0, af: { x: 0, y: -1 }, fl: null, fr: null },
    cursor: { x: CURSOR_HOME.x, y: CURSOR_HOME.y, homing: false },
    def: null, timers: [], parts: [], texts: [], rings: [], pops: [], popAt: {}, clock: 0, shake: 0, hitstop: 0, banner: null,
    stats: freshStats(),
  };
  // G.state: every change is announced on DD.bus as 'state' { from, to }
  let st = G.state;
  Object.defineProperty(G, 'state', { enumerable: true, get() { return st; },
    set(v) { if (v === st) return; const from = st; st = v; DD.bus.emit('state', { from, to: v }); } });
  // G.counter (the old shared dodge bonus) now lives on each member: this reads and sets the one in front
  Object.defineProperty(G, 'counter', { enumerable: true,
    get() { const m = G.party[G.active]; return m ? m.dodgeN || 0 : 0; },
    set(v) { const m = G.party[G.active]; if (m) m.dodgeN = v; } });
  syncHp();
  ptr = null;
}
function later(t, fn) { G.timers.push({ t, fn }); }
function banner(text, sub) { G.banner = { text, sub: sub || '', t: 0, dur: 1.5 }; }
function syncHp() {
  G.hp = G.party.reduce((s, m) => s + m.hp, 0);
  G.maxHp = G.party.reduce((s, m) => s + m.maxHp, 0);
}
function gainEnergy(n) { btEnergy(member(), n); }
// The next member still standing steps in (returns false when nobody is left).
function nextActive() {
  for (let k = 1; k <= G.party.length; k++) {
    const i = (G.active + k) % G.party.length;
    if (G.party[i].dead) continue;
    if (i !== G.active) { G.active = i; G.hero.enter = 0.5; G.hero.fl = null; G.hero.fr = null; }
    G.ultArmed = false;
    return true;
  }
  return false;
}
// Put member i on stage (it rises into place).
function swapTo(i) {
  if (i === G.active || !G.party[i]) return;
  G.active = i; G.hero.enter = 0.35; G.hero.fl = null; G.hero.fr = null;
}
function spawnWave(i) {
  const BT = G.battle;
  G.wave = i;
  G.enemies = (BT.waves[i] || []).slice(0, BT_SLOT_MAX).map((k, j) => btMakeFoe(k, j));
  placeEnemies(G.enemies);
  G.enemies.forEach((e, j) => { e.x = e.tx; e.y = -120 - j * 70; });
  G.state = 'run'; G.turn = null; G.runHold = 0.8; G.pendingUlt = null;   // a member left on the line joins the queue again
  const list = G.enemies.slice();
  for (const e of list) btFoeHook(e, 'spawn');
  btRuleHook('spawn', list);                     // e.g. 藤地: they come out tangled
  btHook('waveStart', { i, enemies: list });
  btEmit('wave', { i, enemies: list });
  btEmit('wave:start', { battle: BT, wave: i, node: (G.run && G.run.node) || null, enemies: list });   // world-story reads N.mid[wave] from here
  // every later wave opens with the linked entry skills again (wave 1 runs them in startBattle, after this)
  const ent = i > 0 && typeof btWaveEntries === 'function' ? btWaveEntries() : '';
  const boss = G.enemies.find(e => e.T.boss);
  if (boss) banner('頭目出現', boss.T.name + '　' + boss.T.move);
  else banner('第 ' + (i + 1) + ' 波', ent ? '進場技再來一次：' + ent : teach('看上面的跑條：誰先碰到出手線，誰就出手'));
}
// Enemies stand in a row; each round they shift a little so the angles change. Four in the row use the four-place table.
function placeEnemies(list) {
  const S4 = btSlotTable();
  SLOTS = S4;                                    // the table in use (the intro and old code read SLOTS)
  const rank = G.enemies.filter(e => !e.dead).sort((a, b) => a.slot - b.slot);
  for (const e of list) {
    const k = rank.indexOf(e), S = S4[k >= 0 ? k : e.slot] || S4[S4.length - 1];
    e.r = Math.round(e.T.r * S.s);
    const j = e.T.object ? 0 : SLOT_JITTER;
    e.tx = S.x + rnd(-j, j);
    e.ty = S.y + rnd(-j, j) * 0.7;
  }
}
