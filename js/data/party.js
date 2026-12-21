'use strict';
// ---- battle kits: one per character id (format: _notes/kit_api.md) ------------------------------------------
// A member: a basic attack (tap), skill 1 (short pull), skill 2 (long pull), an ultimate with its own drag mode, an entry skill,
// and hooks the engine calls when things happen. js/kits/<id>.js may replace any of these with `DD.kits.<id> = {...}`:
// nothing here is kept by reference, the battle reads DD.kits when it builds the party.
//   area: single | blast (target and its neighbours) | pierce (target and the one behind) | all
//   anim: which attack scene plays (ANIM).  dmg: per strike on the target; side: on the others.  en: energy the move gives.
//   effects: [{ type: 'weak'|'slow'|'expose'|'bleed'|'burn'|'push'|'taunt'|..., v, turns, on: 'main' }] on every enemy it hits.
const btHpPct = m => m.hp / m.maxHp;          // (B0's helper names start with bt)

// --- the old three (third chapter on; not in the team yet). Their play is unchanged. ---
DD.kits.rock = { id: 'rock', name: '阿岩', glyph: '岩', color: '#d9a066', ears: 'round', spd: 6.4, hp: 50,
  basic: { name: '石拳', color: '#f0c890', area: 'single', anim: 'dash', dmg: 9, en: 25 },
  s1: { name: '碎石', color: '#8fd3ff', area: 'single', anim: 'shards', dmg: 6, en: 30, desc: '連丟三顆石頭，全打在對準的那隻' },
  s2: { name: '崩山', color: '#ff7b6b', area: 'blast', anim: 'slam', dmg: 14, side: 8, en: 35, desc: '跳起來砸下去，旁邊的也會被震到' },
  ult: { name: '地裂', mode: 'line', anim: 'crack', color: '#ffb35c', dmg: 30, desc: '用手指畫一條線，放開後整條線裂開' },
  entry: { name: '岩甲', kind: 'shield', v: 12, desc: '全隊護盾 12 點' } };
DD.kits.wind = { id: 'wind', name: '小風', glyph: '風', color: '#9fc7d8', ears: 'pointy', spd: 5.0, hp: 50,
  basic: { name: '風刃', color: '#d8f0fa', area: 'single', anim: 'slash', dmg: 8, en: 25 },
  s1: { name: '穿風', color: '#ffd36b', area: 'pierce', anim: 'gust', dmg: 12, side: 12, en: 30, effects: [{ type: 'push', v: 0.25 }],
    desc: '一道直風穿過對準的那隻和牠後面那隻，被吹到的在跑條上往後退' },
  s2: { name: '三連風', color: '#8fe3d0', area: 'all', anim: 'blades', dmg: 9, side: 9, en: 35, desc: '三道風刃分頭打，每隻敵人都挨一下' },
  ult: { name: '旋風', mode: 'steer', anim: 'tornado', color: '#8fe3d0', dmg: 9, dur: 3, desc: '按住拖動旋風去捲敵人，放開後捲到的被連絞三下' },
  entry: { name: '先手風', kind: 'haste', v: 0.4, desc: '開戰時全隊跑條往前推 40%' } };
DD.kits.thorn = { id: 'thorn', name: '青棘', glyph: '棘', color: '#a9c48e', ears: 'leaf', spd: 5.8, hp: 50,
  basic: { name: '棘刺', color: '#d6ebbd', area: 'single', anim: 'spike', dmg: 9, en: 25 },
  s1: { name: '纏藤', color: '#9ad07a', area: 'blast', anim: 'vines', dmg: 7, side: 7, en: 30, effects: [{ type: 'weak' }, { type: 'slow' }],
    desc: '藤蔓纏住牠和旁邊的：跑條變慢，下次出手只剩一半' },
  s2: { name: '棘爆', color: '#d6e86b', area: 'blast', anim: 'burst', dmg: 13, side: 9, heal: 4, en: 35, desc: '種子炸開打一片，每打中一隻全隊回 4 點' },
  ult: { name: '萬棘', mode: 'link', anim: 'chain', color: '#c8f08a', dmg: 13, desc: '一筆劃過想打的敵人，串越多隻每隻越痛' },
  entry: { name: '藤網', kind: 'weak', desc: '敵人第一次出手只剩一半' } };

// --- the four of chapter one: STAND-IN kits (names, colours and speeds from the character sheets; effects simplified).
//     K1 (ashi, mi) and K2 (qing, zhong) replace them in js/kits/<id>.js. ---
DD.kits.ashi = { id: 'ashi', name: '阿拾', glyph: '拾', color: '#7FA7B8', ears: 'ashi', spd: 5.4, hp: 50,
  passive: { name: '撐住', desc: '他出戰時全隊少痛 20%；敵人出手有人掉血，他回 3（每波最多 15）' },
  basic: { name: '亂揮', color: '#cfe3ec', area: 'single', anim: 'swing', dmg: 9, en: 25, desc: '單體 9' },
  s1: { name: '硬接', color: '#ffb35c', area: 'single', anim: 'brace', dmg: 6, en: 30,
    desc: '打 6；之後我方沒閃開，他回打 6，最多 2 次',
    end(A, B) { A.member.ks.brace = 2; } },
  s2: { name: '追打', color: '#ff8b6b', area: 'single', anim: 'flurry', dmg: 9, en: 35,
    desc: '先打一下 9，敵人的血每低過一條線（75%、50%、25%），再追一下 6',
    strikes(A) {                                 // decided once, when it starts
      const e = A.target, p = e.hp / e.maxHp, n = 1 + [0.75, 0.5, 0.25].filter(q => p < q).length;
      return A.anim.hit.slice(0, n).map((t, j) => ({ t, e, dmg: j ? 6 : 9 }));
    } },
  ult: { name: '不管了', mode: 'hold', hold: 1, anim: 'letgo', color: '#ff7b6b', dmg: 16,
    desc: '按住一秒再放開：血倒到剩 1，每隻敵人受到「16 + 倒掉的血 × 0.4」，隊友也挨一點',
    start(A, B) {
      const me = A.member, poured = Math.max(0, me.hp - 1);
      A.poured = poured; A.perFoe = 16 + Math.round(poured * 0.4);
      B.cost(me, poured, { silent: true });
      for (const m of B.living()) if (m !== me) B.cost(m, Math.round(poured * 0.2));
    },
    dmgFn(A) { return A.perFoe; } },
  entry: { name: '嚇醒', kind: 'advance', v: 0.35, desc: '開戰時，他的跑條往前推 35%' },
  // 心跳: the less hp, the harder and faster he goes (+0.6% damage, +0.3% speed per 1% lost, topping out at a fifth of his hp)
  barRate(m, k) { return k * (1 + Math.min(0.24, (1 - btHpPct(m)) * 0.3)); },
  on: {
    dmgOut(c) { if (c.member === c.self) c.mods.plus.push({ v: Math.min(0.48, (1 - btHpPct(c.self)) * 0.6), tag: '心跳' }); },
    dmgIn(c) { c.mods.minus.push({ v: -0.2, tag: '撐住' }); },                              // 撐住: the whole team takes 20% less
    waveStart(c) { c.self.ks.held = 0; },
    turn(c) { if (c.member === c.self) c.self.ks.brace = 0; },
    enemyActEnd(c, B) {
      const me = c.self, S = c.sum;
      if (S.hurt > 0 && (me.ks.held || 0) < 15) { const n = Math.min(3, 15 - (me.ks.held || 0)); me.ks.held = (me.ks.held || 0) + n; B.heal(me, n, { quiet: true }); }
      if (me.ks.brace > 0 && S.nonDodge > 0 && !c.enemy.dead) { me.ks.brace--; B.hit(c.enemy, 6, { src: me, auto: true }); }   // 硬接: not dodged
    },
  },
  // 咬牙 (season one): works fighting, anchored, or knocked down. Under half hp, damage dealt heals a little (10% to 25%, 6 at most).
  always: {
    moveEnd(c, B) {
      const A = c.A, who = c.member;
      if (!A || A.kind !== 'move' || !A.dealt || who.dead || A.hpAtStart / who.maxHp > 0.5) return;
      const share = 0.1 + 0.15 * (1 - (A.hpAtStart - 1) / Math.max(1, who.maxHp * 0.5 - 1));
      const n = Math.min(6, Math.max(1, Math.round(A.dealt * share)));
      B.heal(who, n, { from: c.self, tag: '咬牙' });
    },
  },
  anchor: { name: '咬牙', desc: '阿拾在後面守著：血在一半以下的人，打出的傷害會回一點血' },
  ui: { ring(m) { return m.ks.brace ? { n: m.ks.brace, max: 2, color: '#ffb35c' } : null; },
        barTicks() { return [0.75, 0.5, 0.25]; },
        buffIcon(m) { return btHpPct(m) < 0.999 ? { kind: 'heart', color: '#ff8fb0' } : null; } } };

DD.kits.mi = { id: 'mi', name: '蜜姊', glyph: '蜜', color: '#E39A5B', ears: 'bear', spd: 6.0, hp: 50,
  passive: { name: '別碰我的人', desc: '平靜時，敵人每出手一次，她回敬 4。掉血就生氣：只有生氣時她才集能量' },
  basic: { name: '拍拍', color: '#ffd2a6', area: 'single', anim: 'paw', dmg: 9, en: 25, desc: '單體 9' },
  s1: { name: '收拾乾淨', color: '#ffb36b', area: 'all', anim: 'sweep', dmg: 6, side: 6, en: 30, desc: '每隻敵人各 6；生氣時打兩輪',
    strikes(A) { const hits = A.member.ks.angry ? A.anim.hit : A.anim.hit.slice(0, 1); return hits.flatMap(t => A.tg.map(q => ({ t, e: q.e, dmg: 6 }))); } },
  s2: { name: '還給你', color: '#ff8b6b', area: 'single', anim: 'maul', dmg: 10, en: 35, desc: '扣自己 10 血，撲上去連拍三掌，共 30',
    can(m) { return m.hp > 10 || '血不夠'; },
    start(A, B) { B.cost(A.member, 10); } },
  ult: { name: '晚安', mode: 'press', anim: 'goodnight', color: '#ffb36b', dmg: 60, desc: '按住一隻敵人，放開，一掌拍下 60',
    end(A, B) { A.member.ks.angry = false; } },
  entry: { name: '有我在', kind: 'taunt', v: 12, desc: '敵人第一次出手整串改打她，她回敬 12' },
  init(m) { m.ks.angry = false; },
  on: {
    energy(c) { if (c.member === c.self && !c.self.ks.angry) c.amount = 0; },              // calm: no energy at all
    hurt(c, B) {
      if (c.target !== c.self || c.amount <= 0) return;
      c.self.ks.angry = true;
      if (c.source === 'hit') B.energy(c.self, c.amount * 2, { quiet: true });            // 被打掉的血 每點 +2
    },
    heal(c) { if (c.target === c.self && c.self.hp >= c.self.maxHp) c.self.ks.angry = false; },
    enemyAct(c) { c.self.ks.calmAtAct = !c.self.ks.angry; },
    enemyActEnd(c, B) {
      const me = c.self, e = c.enemy;
      if (e.dead) return;
      if (me.ks.guard) { const v = me.ks.guard; me.ks.guard = 0; B.hit(e, v, { src: me, auto: true }); return; }   // 有我在 (once)
      if (me.ks.calmAtAct) B.hit(e, 4, { src: me, auto: true });                                                  // 回敬
    },
    entry(c) { if (c.member === c.self) c.self.ks.guard = Math.round(12 * c.mult); },
  },
  ui: { tag(m) { return m.ks.angry ? { text: '生氣', color: '#F07A2A' } : { text: '平靜', color: '#8DB6D6' }; },
        energyLock(m) { return !m.ks.angry; } } };

DD.kits.qing = { id: 'qing', name: '晴哥', glyph: '晴', color: '#66C7B4', ears: 'floppy', spd: 5.2, hp: 50,
  passive: { name: '看在眼裡', desc: '我方掉的血他都記著，記滿 45，全隊回 8、血最少的回 16' },
  basic: { name: '槍托', color: '#d8f3ec', area: 'single', anim: 'butt', dmg: 8, en: 25, desc: '打一隻 8' },
  s1: { name: '打一針就好', color: '#8fe3d0', target: 'ally', anim: 'aid', en: 30,
    desc: '補一位隊友 20；那位下次挨打會更痛（放開時停在誰的狀態欄就補誰）',
    can(m, B) { return B.living().some(q => q.hp < q.maxHp) || '沒人要補'; },
    pickAlly(A, B) { return B.living().filter(q => q.hp < q.maxHp).sort((a, b) => btHpPct(a) - btHpPct(b) || b.av - a.av)[0] || null; },
    ally(A, m, B) { B.heal(m, 20, { from: A.member }); B.addStatus(m, 'expose', { v: 40, src: A.member }); } },
  s2: { name: '借你一點勁', color: '#ffd36b', target: 'ally', anim: 'aid', en: 35,
    desc: '扎一位隊友 8 血，他下一招 +60%（放開時停在誰的狀態欄就扎誰）',
    can(m, B) { return B.living().some(q => q !== m && q.hp > 1) || '沒有隊友可以扎'; },
    pickAlly(A, B) { return B.living().filter(q => q !== A.member && q.hp > 1).sort((a, b) => b.av - a.av)[0] || null; },
    ally(A, m, B) { if (B.cost(m, 8) > 0) B.addNext(m, 60, '借勁'); } },
  ult: { name: '排後面', mode: 'bar', anim: 'queue', color: '#8fe3d0', dmg: 0, noDmg: true,
    desc: '在上方跑條往左拖：敵人全體的跑條往後退 40%，不造成傷害',
    start(A, B) { for (const e of A.list) { B.push(e, 0.4, { src: A.member }); B.interrupt(e); } } },
  entry: { name: '先體檢', kind: 'custom', desc: '每波開打，記錄至少有 15',
    run(c) { c.self.ks.rec = Math.max(c.self.ks.rec || 0, Math.round(15 * c.mult)); } },
  init(m) { m.ks.rec = 0; },
  on: {
    hurt(c, B) {
      const me = c.self;
      if (c.amount <= 0) return;
      me.ks.rec = (me.ks.rec || 0) + c.amount;
      if (me.ks.rec < 45) return;
      me.ks.rec = 0;
      const low = B.living().slice().sort((a, b) => btHpPct(a) - btHpPct(b))[0];
      for (const m of B.living()) B.heal(m, m === low ? 16 : 8, { from: me });
      B.pop('記錄滿了　全隊回血', W / 2, L.tl.y + 90, '#8fe3d0', 30);
    },
  },
  ui: { topBar(m) { return { text: '記錄 ' + (m.ks.rec || 0) + '/45', color: '#8fe3d0', v: (m.ks.rec || 0) / 45 }; } } };

DD.kits.zhong = { id: 'zhong', name: '老鍾', glyph: '鍾', color: '#D9E04A', ears: 'hyena', spd: 6.1, hp: 50,
  passive: { name: '都有算', desc: '敵人打到我們的那一下，記在那隻頭上，最多 30' },
  basic: { name: '刺拳', color: '#f2f5a8', area: 'single', anim: 'jab', dmg: 8, en: 25, desc: '單體 8' },
  s1: { name: '我處理', color: '#D9E04A', area: 'single', anim: 'hook', dmg: 8, en: 30, effects: [{ type: 'taunt' }],
    desc: '打一下 8；那隻下一次改打她，那一下記兩倍帳' },
  s2: { name: '結帳', color: '#fff27a', area: 'single', anim: 'settle', en: 35, desc: '把那隻的帳打回去，最少 12，帳歸零',
    dmgFn(A, e) { if (A.billed == null) { A.billed = Math.max(12, e.ks.ledger || 0); e.ks.ledger = 0; } return A.billed; } },
  ult: { name: '總共', mode: 'swipe', anim: 'tally', color: '#fff27a', pierce: true,
    desc: '在一隻敵人身上橫劃一筆：討回那隻帳的兩倍，最少 30，護盾擋不住',
    start(A) { const e = A.list[0]; A.total = e ? Math.max(30, 2 * (e.ks.ledger || 0)) : 0; if (e) e.ks.ledger = 0; },
    dmgFn(A, e, j, n) { return A.total / n; } },
  entry: { name: '翻舊帳', kind: 'custom', desc: '開打時，每隻敵人的帳先記 10',
    run(c, B) { for (const e of B.foes()) if (!e.T.object) e.ks.ledger = Math.min(30, (e.ks.ledger || 0) + Math.round(10 * c.mult)); } },
  on: {
    foeHitDone(c) {                              // one hit on the one in front was answered: book it on that enemy
      const e = c.enemy, n = c.taken * (c.taunted === c.self ? 2 : 1);    // 我處理: the hit she drew counts twice
      if (n > 0 && !e.dead) e.ks.ledger = Math.min(30, (e.ks.ledger || 0) + n);
    },
  },
  // 1-2: she fights on her own by the freezers (node.guest = 'zhong'); K3 can give her a fuller script in DD.data.guests.zhong
  guest: { spd: 4.4, dmg: 14, name: '刺拳' },
  ui: { foeCell(e) { const n = e.ks.ledger || 0; return n ? { text: String(n), color: n >= 30 ? '#D9E04A' : '#f3ead8', icon: 'tally' } : null; } } };

// Kept for old code and tests: the three old members, in the old order (CAST and HUB_TALK still point here).
const PARTY = [DD.kits.rock, DD.kits.wind, DD.kits.thorn];
