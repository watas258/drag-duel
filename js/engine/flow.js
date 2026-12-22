'use strict';
function waveClear() {
  const B = G.battle;
  if (G.wave + 1 < B.waves.length) {
    for (const m of G.party) if (!m.dead) { btHeal(m, WAVE_HEAL, { quiet: true }); btRemoveStatus(m, 'expose'); }   // 破綻 on us ends with the wave
    syncHp();
    banner('這波清掉了', '還站著的各回 ' + WAVE_HEAL + ' 點血');
    later(1.4, () => { G.round++; nextActive(); spawnWave(G.wave + 1); });
    return;
  }
  G.stats.wins++;
  G.state = 'over';
  const N = G.run.node;
  clearNode(N);                                  // G.run.won is set while G.battle is still here (the victory sound reads both)
  // Rewards, unlocks (老鍾 joins after 1-2) and node:end (the save) happen now, not after the story that follows:
  // closing the page during that story must not lose them. endGame then only shows the result.
  btSettleRun(true);
  banner('撐過去了', G.run.fresh ? '「' + N.name + '」顯影了' : '「' + N.name + '」又走了一遍');
  later(1.7, () => { if (N.post) startStory(N.post, N, () => endGame(true)); else endGame(true); });
}
// Back from a timeline (won or not), or from a story page: in front of the clock shop, everyone rested.
function backToHub(quiet) {
  G.party = btHubParty();                        // everyone rested; the hub shows the team (by id, not by place in a list)
  G.anchor = null; G.guest = null;
  syncHp();
  G.active = 0;
  Object.assign(G, { state: 'hub', enemies: [], act: null, def: null, ult: null, ultArmed: false, shield: 0, shieldFrom: null,
    battle: null, run: null, jump: null, intro: null, story: null, queue: [], insert: null, pendingUlt: null, turn: null, readyQ: [],
    striker: null, strikeAct: null, actSum: null, firstTaunt: null, timers: [], banner: null, toast: null, pops: [], fade: 0.9, fadeCol: '10,22,24' });
  G.world.talk = null;
  if (ptr) ptr.mode = 'held';
  if (!quiet) later(0.5, () => banner('回到大樓', '大家先喘口氣'));
}
// Who really went out on this run: the members who fought, then 阿拾 on the anchor (ids, in that order).
function btOutIds() {
  const ids = G.party.map(m => m.id).filter(Boolean);
  if (G.anchor && G.anchor.id && !ids.includes(G.anchor.id)) ids.push(G.anchor.id);
  return ids;
}
// What a won run hands out. N.rewards answers for this run (M2's getter: the first win gives `first`, a replay `replay`);
// a replay never gives a key item twice, and a key item already in the bag never comes again.
function btRunRewards(N, fresh) {
  const r = N && N.rewards;
  if (!r) return null;
  const out = Object.assign({}, r);
  if (r.items) {
    out.items = {};
    for (const [id, n] of Object.entries(r.items)) {
      const key = /^key_/.test(id);
      let have = 0;
      try { have = DD.Profile.count ? DD.Profile.count(id) : 0; } catch (err) { have = 0; }
      if (key && (!fresh || have > 0)) continue;
      out.items[id] = n;
    }
  }
  return out;
}
// A run is settled once: what it gives is handed out, what it opens is opened, and node:end (the save listens) is sent.
// A win settles the moment the last wave falls (waveClear); a loss when the result opens. The report is kept on G.run.
function btSettleRun(won) {
  const R = G.run;
  if (R.report) return R.report;
  const s = G.stats, N = R.node, n = (G.battle ? G.battle.waves : (R.waves || btWaves(N) || [])).length;
  const fresh = !!(won && R.fresh), out = btOutIds();
  const rewards = won ? btRunRewards(N, fresh) : null;
  if (rewards) DD.Profile.grant(rewards, out);
  if (won && N.unlock) for (const id of N.unlock) DD.Profile.unlock(id);
  const report = { won, node: N, nodeId: N.id, fresh, waves: n, wavesCleared: won ? n : G.wave, stats: s,
    standing: G.party.filter(m => !m.dead).map(m => m.name), rewards, out };
  R.report = report;
  DD.bus.emit('node:end', report);
  return report;
}
function endGame(won) {
  paused = true;
  ptr = null;
  const report = btSettleRun(won);
  won = report.won;
  const s = report.stats, N = report.node, n = report.waves;
  if (DD.UI.has('result')) { DD.UI.open('result', report); return; }
  document.getElementById('endEyebrow').textContent = '出擊結算　' + N.label + '　' + N.name;
  document.getElementById('endTitle').textContent = won ? '勝利' : '全隊倒下';
  const rows = [['照片', won ? (G.run.fresh ? '新的一張顯影了' : '已經在相簿裡') : '還沒顯影']];
  if (won && G.run.fresh && N.frag) rows.push(['檔案', '「' + N.frag[0] + '」']);
  rows.push(['清掉的波數', (won ? n : G.wave) + '／' + n + ' 波'], ['連到的進場技', s.links + ' 個'], ['大招', s.ults + ' 次'],
    ['錯過出手', s.missed + ' 次'], ['總傷害', s.dmg + ' 點'], ['閃開／擋下／被打中', s.dodge + '／' + s.block + '／' + s.hit],
    ['還站著', G.party.filter(m => !m.dead).map(m => m.name).join('、') || '沒有']);
  document.getElementById('endStats').innerHTML = rows.map(([a, b]) => '<li><span>' + a + '</span><b>' + b + '</b></li>').join('');
  document.getElementById('again').textContent = won ? '收進相簿' : '回到大樓';
  document.getElementById('retry').style.display = won ? 'none' : '';
  show('end');
}
// ---- a node: the jump, its story, its fight; then back to the present --------------------------------
function rule() { return G.battle ? G.battle.rule : null; }
// The fight a node really uses: DD.data.waves[node.id] (js/data/waves.js) first, else node.waves; G.run.waves keeps it.
function startNode(N, o) {
  o = o || {};
  const waves = btWaves(N);
  G.run = { node: N, tl: N.scene, won: false, fresh: false, waves, test: !!(o.quick || o.fill) };   // test: a proto jump (no teaching cards)
  btTutQ.length = 0;                             // cards a last fight never got to show
  G.stats = freshStats();
  G.showParty = false; G.toast = null;
  if (ptr) ptr.mode = 'held';
  if (!waves) {                                // a story-only page: read it, and it develops
    startStory(N.pre, N, () => { const fresh = !cleared.has(N.id); clearNode(N); backToHub(true); openAlbum(fresh ? N.id : null, N.id); });
    return;
  }
  const ids = btBattleIds(N), fixed = !!(N.party && N.party.length);   // who fights: node.party, else the team (1 to 3 people)
  if (o.fill && !fixed) btFillTeam(ids);         // dev jumps only (proto.node): a new save has just 阿拾, make it three
  const aId = fixed ? null : btAnchorId(ids);
  G.party = ids.map(id => btMember(id));
  G.anchor = aId ? btMember(aId, { anchored: true }) : null;
  G.guest = null; G.active = 0; G.shield = 0; G.shieldFrom = null;
  syncHp();
  if (o.quick) { startEncounter(); return; }
  G.state = 'jump'; G.jump = { t: 0, tl: N.scene, node: N, story: !o.retry };
}
function afterJump() {
  const J = G.jump, N = J.node;
  if (J.story && N.pre) startStory(N.pre, N, startEncounter); else startEncounter();
}
function clearNode(N) {
  G.run.won = true; G.run.fresh = !cleared.has(N.id);
  cleared.add(N.id); saveAlbum();
}
// ---- the timeline's monsters leap: slow motion, the three run out, link their entry skills, then fight
function startEncounter() {
  const w0 = (G.run && G.run.waves && G.run.waves[0]) || [];
  SLOTS = w0.length > 3 ? L.SLOTS4 : L.SLOTS;    // the intro draws the first wave where it will stand (by rank, like placeEnemies)
  G.state = 'intro'; G.jump = null;
  if (ptr) ptr.mode = 'held';                    // a finger still down must lift before it can link
  G.intro = { phase: 'slow', t: 0, linked: [], pts: [], full: false, goDur: 1 };
  G.shake = Math.max(G.shake, 10);
  G.showParty = false;
}
// The members who stand, the one up next first (it takes the middle).
function introMembers() {
  const out = [];
  for (let k = 0; k < G.party.length; k++) { const i = (G.active + k) % G.party.length; if (!G.party[i].dead) out.push(i); }
  return out;
}
function introPos(k) {
  const S = L.intro[k], I = G.intro;
  const p = I.phase === 'slow' ? 0 : I.phase === 'link' ? Math.min(1, I.t / 0.5) : 1, e = 1 - Math.pow(1 - p, 3);
  const from = k === 0 ? { x: S.x, y: H + 300 } : k === 1 ? { x: -220, y: S.y } : { x: W + 220, y: S.y };
  return { x: from.x + (S.x - from.x) * e, y: from.y + (S.y - from.y) * e, k: S.k, run: p < 1 };
}
function bubblePos(k) { const P = introPos(k); return { x: P.x, y: P.y - 175 * P.k }; }
function canLink() { const I = G.intro; return !!I && I.phase === 'link' && I.t >= 0.4; }
function linkCheck(a, b) {
  const I = G.intro;
  if (!canLink()) return;
  const mem = introMembers();
  mem.forEach((i, k) => {
    if (I.linked.includes(k)) return;
    const B = bubblePos(k);
    if (segDist(a.x, a.y, b.x, b.y, B.x, B.y) <= 72) { I.linked.push(k); burst(B.x, B.y, G.party[i].P.color, 14, 260); }
  });
  if (I.linked.length === mem.length) fireEntry(); // everyone linked: no need to wait for the finger to lift
}
function updateIntro(dt) {
  const I = G.intro;
  I.t += dt;
  if (I.phase === 'slow' && I.t >= 0.8) { I.phase = 'link'; I.t = 0; }
  else if (I.phase === 'link' && I.t >= 0.5 + LINK_TIME) fireEntry();
  else if (I.phase === 'go' && I.t >= I.goDur) startBattle();
}
function fireEntry() {
  const I = G.intro;
  if (!I || I.phase !== 'link') return;
  const mem = introMembers();
  I.phase = 'go'; I.t = 0; I.pts = [];
  I.full = I.linked.length >= 3;
  I.goDur = I.linked.length ? 0.5 + I.linked.length * 0.35 + 0.7 : 1;
  if (ptr && ptr.mode === 'link') ptr.mode = 'held';
  I.linked.forEach((k, n) => later(0.35 + n * 0.35, () => {
    if (G.intro !== I) return;
    const b = bubblePos(k);
    burst(b.x, b.y, G.party[mem[k]].P.color, 22, 360);
    G.shake = Math.max(G.shake, 6);
  }));
  G.stats.links += I.linked.length;
}
// ---- entry skills: DD.entryKinds[kind](member, mult, battle, B, entry). Statuses, ledgers and records settle first;
// pushes on the bar (haste, advance, push, or entry.late) come last (基本設定 第五節「進場技的順序」).
DD.entryKinds = Object.assign({
  none() {},
  shield(m, mult, BT, B, E) { B.addShield(Math.round((E.v || 0) * mult), m); },
  weak(m, mult, BT, B) { for (const e of B.foes()) B.addStatus(e, 'weak', { src: m }); },
  taunt(m) { G.firstTaunt = m; },              // the first enemy act goes for this member (蜜姊 有我在)
  haste(m, mult, BT, B, E) { for (const p of B.living()) B.advance(p, (E.v || 0) * mult); },
  advance(m, mult, BT, B, E) { B.advance(m, (E.v || 0) * mult); },
  push(m, mult, BT, B, E) { for (const e of B.realFoes()) B.push(e, (E.v || 0) * mult, { src: m }); },
  custom(m, mult, BT, B, E) { btCall(E.run, { self: m, member: m, mult }, B); },
}, DD.entryKinds || {});
const BT_ENTRY_LATE = { haste: 1, advance: 1, push: 1 };
const btLateEntry = E => !!(E.late || BT_ENTRY_LATE[E.kind]);
function startBattle() {
  const I = G.intro, mem = introMembers(), mult = I.full ? FULL_LINK : 1;
  const fx = I.linked.map(k => G.party[mem[k]]);
  const N = G.run.node, waves = G.run.waves || btWaves(N);
  const B = { tl: G.run.tl, node: N, waves, rule: N.rule || null, quakeT: QUAKE_T };
  Object.assign(G, { battle: B, intro: null, shield: 0, shieldFrom: null, round: 1, fellThisTurn: false, fade: 0.8, fadeCol: '255,255,255',
    turn: null, readyQ: [], striker: null, strikeAct: null, actSum: null, firstTaunt: null, runHold: 0, pops: [], popAt: {} });
  for (const m of G.party) { m.av = START_AV + rnd(0, 0.15); m.early = 0; m.dodgeN = 0; m.bonus = []; m.st = []; }
  const h = G.hero;
  h.enter = 0.5; h.fl = null; h.fr = null; h.atk = 0; h.guard = 0;
  G.cursor.x = CURSOR_HOME.x; G.cursor.y = CURSOR_HOME.y; G.cursor.homing = false;
  G.guest = N.guest ? btMakeGuest(N.guest) : null;
  btRuleHook('start');
  btHook('battleStart', { party: G.party });
  btEmit('battle:start', { node: N, party: G.party });
  B.entry = { fx, mult, full: I.full };          // the link holds for the whole fight: every later wave opens with it too
  spawnWave(0);
  btRunEntries(fx, mult, true);
  const names = fx.map(m => m.P.entry.name).join('＋');
  banner('戰鬥開始！', names ? names + (I.full ? '　全連 1.5 倍' : '') : teach('看上面的跑條：誰先碰到出手線，誰就出手'));
  const R = btRule();
  if (R) later(1.7, () => { if (G.battle === B) banner('場地　' + R.name, btRuleShort(R)); });
  if (G.guest) later(R ? 3.4 : 1.7, () => { if (G.battle === B && G.guest) banner((G.guest.label || G.guest.name) + ' 在旁邊幫忙', '會自己出手，不用操作'); });
}
// The entry skills of the members who were linked (基本設定 第五節: every wave opens with them; statuses, ledgers and
// records first, pushes on the bar last). The 20 energy comes with the link itself, once a fight.
function btRunEntries(fx, mult, first) {
  const list = fx.filter(m => !m.dead && G.party.includes(m));
  for (const m of list.filter(q => !btLateEntry(q.P.entry)).concat(list.filter(q => btLateEntry(q.P.entry)))) {
    if (first) btEnergy(m, ENTRY_EN, { why: 'entry' });
    const E = m.P.entry;
    btCall(DD.entryKinds[E.kind] || DD.entryKinds.none, m, mult, G.battle, DD.Battle, E);
    btHook('entry', { member: m, mult, entry: E, wave: G.wave });
  }
  return list;
}
// A later wave came out (spawnWave): the linked entry skills again. Returns their names for the wave's banner.
function btWaveEntries() {
  const BT = G.battle, E = BT && BT.entry;
  if (!E || !E.fx.length) return '';
  return btRunEntries(E.fx, E.mult, false).map(m => m.P.entry.name).join('＋');
}
// What the rule banner says: a short line (the pause page keeps the full desc).
function btRuleShort(R) {
  if (!R) return '';
  if (R.short) return R.short;
  const id = Object.keys(DD.data.rules).find(k => DD.data.rules[k] === R);
  return (id && BT_RULE_SHORT[id]) || R.desc || '';
}
