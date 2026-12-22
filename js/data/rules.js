'use strict';
// Field rules: every node's fight can have one (node.rule). Each rule: { name, color, desc, hooks }.
// hooks (all optional; B is DD.Battle, BT is G.battle):
//   start(BT, B)              the fight begins (after the entry skills)
//   spawn(enemies, BT, B)     a wave comes out
//   tick(dt, BT, B)           every frame the bars run (not during moves, attacks or ultimates)
//   barRate(u, k, BT) -> k    change how fast a bar fills (u.T: an enemy; u.P: a member)
//   dodge(ctx, BT, B)  block(ctx, BT, B)  hit(ctx, BT, B)   after the front member answered one hit (ctx: member, enemy, act, taken)
//   enemyActEnd(e, act, BT, B) an enemy finished its act
//   hud(BT) -> string         a few words after the rule's name in the top-left corner (a countdown, …)
const RULES = {
  echo:   { name: '亮石共鳴', color: '#ffd58a', desc: '閃開時，多拿一些能量',
    hooks: { dodge(c, BT, B) { B.energy(c.member, ECHO_EN, { quiet: true }); B.pop('共鳴　能量 +' + ECHO_EN, c.x, c.y - 52, '#ffd58a', 30); } } },
  quake:  { name: '地鳴', color: '#ffb35c', desc: '每隔一陣子地面一震，所有人在跑條上往回退一段',
    hooks: {
      start(BT) { BT.quakeT = QUAKE_T; },
      tick(dt, BT, B) {
        if ((BT.quakeT -= dt) > 0) return;
        BT.quakeT = QUAKE_T;
        for (const e of B.foes()) if (e.av < 1) B.push(e, QUAKE_PUSH, { src: 'rule' });
        for (const m of B.party()) if (!m.dead && m.av < 1) B.pushMember(m, QUAKE_PUSH);
        G.shake = Math.max(G.shake, 16);
        B.pop('地鳴！所有人往回退', W / 2, L.tl.y + 80, '#ffb35c', 34);
      },
      hud(BT) { return Math.max(1, Math.ceil(BT.quakeT)) + ' 秒後震'; },
    } },
  gale:   { name: '逆風', color: '#8fd3ff', desc: '風往我方吹：敵人的跑條跑得比較快',
    hooks: { barRate(u, k) { return u.T ? k * RULE_K : k; } } },
  tail:   { name: '順風', color: '#cfeaff', desc: '風往前吹：我方的跑條跑得比較快',
    hooks: { barRate(u, k) { return u.T ? k : k * RULE_K; } } },
  tangle: { name: '藤地', color: '#c8f08a', desc: '每一波的敵人一出來就被藤蔓纏住，跑條變慢',
    hooks: { spawn(list, BT, B) { for (const e of list) B.addStatus(e, 'slow', { src: 'rule' }); } } },
  regen:  { name: '瘋長', color: '#9ad07a', desc: '錯秒獸每出手一次，就回復一些生命',
    hooks: { enemyActEnd(e, act, BT, B) { if (!e.dead && e.hp < e.maxHp) B.healFoe(e, REGEN_HP); } } },
  rewind: { name: '撥回', color: '#b9c4ff', desc: '被打中時，場上的隊員在跑條上被往回撥；出手時被打中，倒數少一秒',
    hooks: {
      hit(c, BT, B) {
        const me = c.member;
        if (G.turn && G.party[G.turn.i] === me) G.turn.left = Math.max(0.8, G.turn.left - 1);
        else if (me.av < 1) B.pushMember(me, REWIND_PUSH);
        B.pop('時間被撥回', c.x, c.y - 52, '#b9c4ff', 30);
      },
    } },
  // 警報 (chapter one, 1-2; 第一章_超市.md「場地規則 警報」). Every 12 s a 快爪 comes in, only when the enemy row has a free
  // place (four at most), two a wave at most. js/kits/foes.js replaces this with the full one (the siren you can tap and break).
  alarm:  { name: '警報', color: '#ff8b6b', desc: '防盜警報一直在響。每 12 秒，那一排有空位就從門口補一隻快爪，一波最多兩隻。打警報器一下就壞。',
    hooks: {
      start(BT) { BT.alarmT = BT_ALARM_T; BT.alarmN = 0; },
      spawn(list, BT) { BT.alarmT = BT_ALARM_T; BT.alarmN = 0; },
      tick(dt, BT, B) {
        if (BT.alarmOff || BT.alarmN >= BT_ALARM_MAX || (BT.alarmT -= dt) > 0) return;
        BT.alarmT = BT_ALARM_T;
        if (B.spawnFoe('claw')) { BT.alarmN++; B.banner('警報', '又進來一隻快爪'); }
      },
      hud(BT) { return BT.alarmOff ? '已經壞了' : BT.alarmN >= BT_ALARM_MAX ? '這一波不會再補' : Math.max(1, Math.ceil(BT.alarmT)) + ' 秒後補一隻'; },
    } },
};
// The rule banner at the start of a fight says one short line (two at most on a phone); the full desc stays for the
// pause page. A rule can carry its own `short`; these are for the rules here and the ones js/kits/foes.js replaces.
const BT_RULE_SHORT = {
  echo: '閃開時多拿一點能量',
  quake: '地面隔一陣子震一下，大家在跑條上往回退',
  gale: '逆風：敵人的跑條跑得比較快',
  tail: '順風：我們的跑條跑得比較快',
  tangle: '敵人一出來就被藤蔓纏住，跑條變慢',
  regen: '錯秒獸每出手一次，就補一點血',
  rewind: '被打中會被往回撥；出手時被打中，倒數少一秒',
  alarm: '每 12 秒門口補一隻快爪，敲壞警報器就停',
  freeze: '先把球拖進「閃」，閃開兩次就能動',
};
Object.assign(RULES, DD.data.rules || {});
DD.data.rules = RULES;                           // the same object: DD.data.rules.alarm = {...} replaces the stand-in
