'use strict';
// K3：第一章的敵人行為。
//   頭目「回來的」（被動不痛不痛：背水三段＋暖光／光殼；抱一下、留一盞燈、回家；固定出手順序）和牠放的「小夜燈」、
//   序章壓制戰的「暴走的阿拾」、場地規則「警報」（畫面上方的警報器，點一下就壞）和序章的「僵住」、
//   場邊自己打的幫手（1-2 老鍾、1-4 齊叔）。
// 只透過 DD.Battle 碰戰鬥（_notes/kit_api.md）；外型在 js/render/foes.js，背景在 js/render/backdrops.js。
// 頂層名字只有 DD.k3（這組共用的小工具），其他都包在這個函式裡。
(() => {
  const K3 = DD.k3 = DD.k3 || {};
  const sfx = (n, o) => { try { DD.sfx(n, o); } catch (err) { /* 音效庫還沒載入 */ } };
  const fx = () => (window.FX && typeof FX.preset === 'function' ? FX : null);
  const fxDo = f => { const F = fx(); if (!F) return; try { f(F); } catch (err) { console.error('[K3 特效]', err); } };
  const now = () => performance.now();
  const BT = () => (typeof G !== 'undefined' && G && G.battle) || null;
  const nodeId = () => { const b = BT(); return (b && b.node && b.node.id) || ''; };
  const wait = (t, f) => { if (typeof later === 'function') later(t, f); else setTimeout(f, t * 1000); };
  K3.sfx = sfx; K3.fx = fx;
  K3.isModern = tl => !!tl && (tl.id === 'modern' || !!tl.kind);
  const foes = DD.data.foes;
  // 第一章的三種殭屍（js/render/foes.js 照 look 畫）；序章第一場用弱一點的快爪（第一次玩一定打得過）
  for (const k of ['claw', 'bite', 'stomp']) if (foes[k]) foes[k].look = k;
  foes.claw_p = Object.assign({}, foes.claw, { name: '快爪', hp: 30, hits: [7], tele: 0.75, spd: 4.6, look: 'claw' });
  // 第一章的殭屍比序章兇一點：DD.data.foeDmgMul[節點 id]（js/data/waves.js）把牠每一下的數字放大（四捨五入，最少 1）。
  // 放在出手那一刻換掉招式，閃擋圈上的數字、記錄、帳都照放大後的算；序章、測試場（沒寫倍率的節點）照原本的數字。
  const dmgMul = () => { const t = DD.data.foeDmgMul, v = t && t[nodeId()]; return v > 0 ? v : 1; };
  K3.dmgMul = dmgMul;
  for (const k of ['claw', 'bite', 'stomp']) {
    const T = foes[k];
    if (!T) continue;
    const prev = T.hooks && T.hooks.beforeAct;
    T.hooks = Object.assign({}, T.hooks, {
      beforeAct(e, act, B) {
        const base = (prev && prev(e, act, B)) || act, mul = dmgMul();
        if (mul === 1 || !base || !Array.isArray(base.hits)) return base === act ? null : base;
        return Object.assign({}, base, { hits: base.hits.map(h => Math.max(1, Math.round(h * mul))) });
      },
    });
  }

  // ===== 頭目「回來的」 =================================================================================
  // 數值照 docs/drag-duel/頭目/回來的.md（跑條 5.0；抱一下 16 自裂 6、流血 3 輪；留一盞燈全體 10；
  // 回家全體 14＋暖光一半、自裂 12；第二段 打人 +25% 受傷 +20%；第三段 +50%／+20%；回家後胸口開著再 +30%）。
  // 試玩調整（12/22）：稿子的 300 血、30% 進第三段，實測我方輸出比稿子估的高，牠多半在「要回家了」那一條就倒、燈也放不出來。
  //   生命 300 → 420，第三段門檻 30% → 35%（蓄力那一條要打掉 147，留大招才搶得到）；抱一下 16 → 24、留一盞燈 10 → 15
  //   （模擬：照稿子的數字，完全不閃不擋也打得贏；改完後亂閃亂擋約七成過、會閃的全過；回家照稿子 14＋暖光一半，不加）。
  //   第一、二段共用「抱、抱、燈」的順序（進第二段不再從頭數），第一段沒放過燈的話，愣完第一下一定是「留一盞燈」。
  const BACK_HP = 420, WARM_MAX = 30, SHELL = 20, OPEN_TAKEN = 30;
  const HUG = { name: '抱一下', kind: 'hit', hits: [24], tele: 0.8, self: 6, hug: true, effects: [{ type: 'bleed', turns: 3, on: 'hurt' }] };
  const LAMP = { name: '留一盞燈', kind: 'all', hits: [15], tele: 0.9, lampAct: true, run(e, act, B) { K3.placeLamp(e, B); } };
  const GO_HOME = { name: '回家', kind: 'all', hits: [14], tele: 1.0, self: 12, home: true };
  const CHARGE = { name: '要回家了', kind: 'charge', tele: 1.1, charge: true, next: GO_HOME };
  const backPhaseTaken = e => (e.phase >= 0 && e.T.phases[e.phase] ? e.T.phases[e.phase].taken || 0 : 0);
  const backPhaseDeal = e => (e.phase >= 0 && e.T.phases[e.phase] ? e.T.phases[e.phase].deal || 0 : 0);
  // 暖光：我方普攻、技能、大招真的打掉的血（不算光殼擋掉的、無視護盾的、自動的、轉換的、狀態跳的），每次出手算完存四分之一。
  function warmCounts(o) {
    return !!(o && o.A && o.src && !o.src.guest && !o.auto && !o.convert && !o.noTrigger && !o.tick && !o.pierce);
  }
  function commitWarm(e, B) {
    const pend = e.ks.warmPend || 0;
    if (!pend || e.dead) return;
    e.ks.warmPend = 0;
    const add = Math.floor(pend / 4);
    if (add <= 0) return;
    e.ks.warm = Math.min(WARM_MAX, (e.ks.warm || 0) + add);
    e.ks.warmFlash = 0.5;
    if (e.ks.warm >= WARM_MAX) {                 // 存滿：變成光殼 20（不疊），暖光歸零
      e.ks.warm = 0;
      e.shield = SHELL;
      e.ks.shellT = now();
      B.popOn(e, '光殼 ' + SHELL, '#FFD892', 32);
      sfx('shield_up');
      fxDo(F => F.preset('shieldUp', e.x, e.y, { r: e.r * 1.1, color: '#F2B45A' }));
    }
  }
  foes.back = {
    name: '回來的', hp: BACK_HP, r: 96, color: '#8a8478', move: '抱一下', spd: 5.0, boss: 'back', noEyes: true, hits: [24], tele: 0.8,
    passive: { name: '不痛不痛', desc: '血越少越兇也越脆弱；挨打會存暖光，存滿變光殼' },
    acts: [HUG, HUG, LAMP],
    phases: [
      { below: 0.601, deal: 25, taken: 20, reset: true, say: '懷裡的東西掉下來了',
        enter(e, B) {                            // 購物車輪子、半塊路牌掉下來；牠愣了一下（跑條歸零）
          e.ks.dropT = now();
          // 第一、二段是同一套順序：引擎換段會從頭數，這裡接回原本數到哪；還沒放過燈的話，愣完先放燈
          if (!e.ks.lampN) { e.queueActs = [LAMP]; e.cycle = 0; } else e.cycle = e.ks.cyc || 0;
          sfx('hit_heavy');
          B.banner('抱不住了', '回來的 打人 +25%，受到的傷害 +20%');
          fxDo(F => { F.chips && F.chips(e.x - e.r * 0.6, e.y + e.r * 0.3, 10, '#9a948a'); F.shake && F.shake(0.5); });
        } },
      { below: 0.351, deal: 50, taken: 20, say: '綁帶斷了', acts: [HUG, HUG, CHARGE],
        enter(e, B) {                            // 綁帶斷開（整場只斷這一次），手打開；不愣，直接開始蓄力
          e.ks.openT = now();
          e.queueActs = [CHARGE];
          e.av = 1;
          sfx('guard_break');
          B.banner('綁帶斷了', '回來的 要回家了：打人 +50%');
          fxDo(F => { F.flash && F.flash({ color: '#FFD892', a: 0.35, dur: 0.5, mode: 'add' }); F.shake && F.shake(0.7); });
        } },
    ],
    hooks: {
      spawn(e) { e.ks.warm = 0; e.ks.warmPend = 0; e.ks.born = now(); },
      hurt(e, n, o) { if (n > 0 && warmCounts(o)) e.ks.warmPend = (e.ks.warmPend || 0) + n; },
      tick(e, dt, B) {
        if (!(typeof G !== 'undefined' && G.act)) commitWarm(e, B);
        if (e.ks.warmFlash > 0) e.ks.warmFlash = Math.max(0, e.ks.warmFlash - dt);
      },
      beforeAct(e, act, B) {
        e.ks.cyc = e.cycle;                      // 順序數到哪（進第二段時接回來）
        commitWarm(e, B);
        if (e.ks.open) { e.ks.open = false; e.taken = backPhaseTaken(e); }   // 胸口闔上了
        if (act.home) {                          // 回家：14＋暖光一半（無條件捨去），暖光清空
          const w = e.ks.warm || 0;
          e.ks.warm = 0;
          e.deal = 0;                            // 收斂：回家不吃背水 +50%（不然最多 42 打全體，等於直接團滅）；放完在 afterAct 還原
          return Object.assign({}, act, { hits: [14 + Math.floor(w / 2)], warmUsed: w });
        }
        return null;
      },
      afterAct(e, act, sum, B) {
        if (act.home) e.deal = backPhaseDeal(e);
        if (act.home && !e.dead) {               // 放完胸口還開著：到下一次出手前，受到的傷害再 +30%
          e.ks.open = true; e.ks.openedAt = now();
          e.taken = backPhaseTaken(e) + OPEN_TAKEN;
          B.popOn(e, '胸口開著', '#FFD892', 30);
        }
        if (act.charge) e.ks.chargeAt = now();
      },
      death(e, by, B) {
        e.ks.deadAt = now();
        for (const q of B.foes()) if (q.k === 'lamp') q.ks.off = true;   // 牠倒下，燈跟著熄
        if (K3.backDeath) K3.backDeath(e);       // 長一點的倒下演出（js/render/foes.js）
      },
    },
    ui: { subBar(e) { return { v: (e.ks.warm || 0) / WARM_MAX, color: e.ks.warmFlash > 0 ? '#FFD892' : '#F2B45A' }; } },
  };
  // 小夜燈：生命 20，不在跑條上、不出手、不算相鄰、不上狀態，站最右邊。亮著時我方每位輪到時回 3，回來的每次出手回 5。
  foes.lamp = {
    name: '小夜燈', hp: 20, r: 40, color: '#f2c27a', object: true, counts: false, noAdj: true, noStatus: true, slot: 'last', move: '',
    hooks: {
      spawn(e) { e.ks.lit = now(); },
      memberTurn(e, m, B) { if (K3.lampLit(e)) { const got = B.heal(m, 3, { tag: 'lamp' }); if (got) e.ks.pulse = now(); } },
      foeAct(e, actor, act, B) {
        if (!K3.lampLit(e) || !actor || actor.dead || !actor.T.boss) return;
        if (B.healFoe(actor, 5)) e.ks.pulse = now();
      },
      death(e) { e.ks.brokeAt = now(); sfx('guard_break'); },
    },
  };
  K3.lampLit = e => !!e && !e.dead && !e.ks.off;
  // 留一盞燈：場上最多一盞；已經有了就換一盞新的（補滿）。
  K3.placeLamp = function (e, B) {
    if (e && e.ks) e.ks.lampN = (e.ks.lampN || 0) + 1;
    const old = B.foes().find(q => q.k === 'lamp');
    if (old) { old.hp = old.maxHp; old.ks.off = false; old.ks.lit = now(); B.popOn(old, '換了一盞新的', '#FFD892', 28); sfx('lamp_hum'); return old; }
    const n = B.spawnFoe('lamp', { last: true });
    if (n) { n.ks.owner = e; B.popOn(n, '亮起來了', '#FFD892', 28); sfx('lamp_hum'); fxDo(F => F.preset('lamp', n.tx, n.ty, { r: n.r })); if (B.teach) B.teach('lamp'); }
    return n;
  };
  // 抱一下時含糊地說「不痛……不痛……」；動的時候扣環「鏘」一聲（只在綁著的時候）。
  DD.bus.on('enemy:tele', d => {
    const e = d && d.enemy;
    if (!e || e.k !== 'back' || e.dead) return;
    const B = DD.Battle;
    if (e.phase < 1) B.pop('鏘', e.x + e.r * 0.55, e.y + e.r * 0.15, '#c9c1ad', 26);
    if (d.kind === 'charge') sfx('ult_charge');
  });
  DD.bus.on('enemy:resolve', d => {
    const e = d && d.enemy, A = typeof G !== 'undefined' && G.strikeAct;
    if (!e || e.k !== 'back' || !A || !A.hug || d.result === 'dodge' || d.result === 'miss') return;
    if (e.ks.saidAt && now() - e.ks.saidAt < 900) return;
    e.ks.saidAt = now();
    DD.Battle.pop('不痛……不痛……', e.x - e.r * 0.2, e.y + e.r * 1.25, '#e8dcc4', 24);
  });

  // ===== 序章：暴走的阿拾 ===============================================================================
  // 蜜姊的壓制戰（基本設定 第十節）：打掉的是「暴走條」，不是他的血；條空了就壓制成功，玩家不會打倒主角。
  //   蜜姊的招式和「擋」都會把暴走條壓下去（擋下一次 -8）。壓到最後一段（30），只有「擋」算數：
  //   最後三次擋下，蜜姊數「一」「二」「三」，第三聲他就停下來了。最後一段他一下接一下地揮，蜜姊沒空出手。
  //   保險：招式打不倒他（會倒的那一下被接住，條停在 30）；最後一段閃開六次以後閃開也算、九次以後怎樣都算；
  //   蜜姊血少時他的手軟下來（16 以下每下 1，4 以下揮空），而且每揮一次自己也累一點（條 -5），新手一定過得去。
  const WILD_HP = 100, WILD_FINAL = 30, WILD_BLOCK = 8, WILD_TIRED = 5;
  const FLAIL = { name: '亂揮', kind: 'hit', hits: [5, 5, 5], tele: 0.75, flail: true };
  foes.wildshi = {
    name: '暴走的阿拾', hp: WILD_HP, r: 66, color: '#7FA7B8', move: '亂揮', spd: 4.2, hits: [5, 5, 5], tele: 0.75,
    noStatus: true, noEyes: true, acts: [FLAIL],
    hooks: {
      spawn(e) { Object.assign(e.ks, { final: false, count: 0, finalTries: 0, born: now(), told: false, barHp: WILD_FINAL }); },
      hurt(e, n, o, B) {
        if (e.ks.calm || !(n > 0)) return;
        if (e.ks.final) {                        // 最後一段：打他沒有用，只有接住他才算
          e.hp = e.ks.barHp;
          K3.wildSay(e, B);
        } else if (e.hp <= WILD_FINAL) { e.hp = WILD_FINAL; K3.wildFinal(e, B); }
      },
      death(e, by, B) {                          // 一下就會倒的那種：接住，不讓他倒
        if (e.ks.calm) return;
        e.dead = false; e.deathT = 0;
        e.hp = e.ks.final ? e.ks.barHp : WILD_FINAL;
        K3.relabel(e, '擊倒', '停不下來', '#c9c1ad');
        if (!e.ks.final) K3.wildFinal(e, B); else K3.wildSay(e, B);
      },
      hitDone(e, c, B) {
        if (e.dead || e.ks.calm) return;
        const blocked = c.kind === 'block', dodged = c.kind === 'dodge';
        if (!e.ks.final) {
          if (blocked) {
            e.hp = Math.max(WILD_FINAL, e.hp - WILD_BLOCK);
            B.popOn(e, '接住了', '#E39A5B', 28);
            if (e.hp <= WILD_FINAL) K3.wildFinal(e, B);
          }
          return;
        }
        e.ks.finalTries++;
        if (blocked || (dodged && e.ks.finalTries > 6) || e.ks.finalTries > 9) K3.wildCount(e, B, c);
        else if (!e.ks.hintAt || now() - e.ks.hintAt > 2500) { e.ks.hintAt = now(); B.popOn(e, '用「擋」接住他', '#ffd36b', 28); }
      },
      tick(e, dt, B) {
        if (!e.ks.told && now() - e.ks.born > 1900) { e.ks.told = true; B.banner('阿拾停不下來', '用「擋」接住他，把暴走條壓下去'); }
        if (e.ks.final && !e.ks.calm && !e.dead) e.av = 1;    // 最後一段：一下接一下地揮
      },
      beforeAct(e, act, B) {
        const f = B.front();
        if (!f) return null;
        if (f.hp <= 4) { e.shadow = true; return null; }      // 手停在半空：這一次揮空
        if (f.hp <= 16) return Object.assign({}, act, { hits: act.hits.map(() => 1), soft: true });
        return null;
      },
      afterAct(e, act, sum, B) {
        if (e.dead || e.ks.calm || e.ks.final) return;
        const f = B.front();
        if (act.soft || (f && f.hp <= 16)) {     // 他也累了
          e.hp = Math.max(WILD_FINAL, e.hp - WILD_TIRED);
          B.popOn(e, '喘', '#c9c1ad', 26);
          if (e.hp <= WILD_FINAL) K3.wildFinal(e, B);
        }
      },
    },
  };
  // 換掉剛跳出來的那個字（例：引擎的「擊倒」）。
  K3.relabel = function (e, from, to, color) {
    if (typeof G === 'undefined' || !G.pops) return;
    for (let i = G.pops.length - 1; i >= 0; i--) {
      const p = G.pops[i];
      if (p.text === from && (p.e === e || p.e == null)) { p.text = to; if (color) p.color = color; break; }
    }
  };
  // 暴走的阿拾不會真的被打倒：一下打到 0 時引擎會先喊「ko」（特效會放一整套擊倒慢動作），
  // 接著他的 death 又把他拉起來。這裡只把「還沒壓制成功的阿拾」的 ko 擋掉，其他照常。
  if (DD.bus && !DD.bus.__k3ko) {
    const emit0 = DD.bus.emit;
    DD.bus.emit = function (n, p) {
      if (n === 'ko' && p && p.target && p.target.k === 'wildshi' && p.target.ks && !p.target.ks.calm) return p;
      return emit0.apply(this, arguments);
    };
    DD.bus.__k3ko = true;
  }
  K3.wildSay = function (e, B) {
    if (e.ks.saidAt && now() - e.ks.saidAt < 1400) return;
    e.ks.saidAt = now();
    B.popOn(e, '停不下來', '#c9c1ad', 26);
  };
  K3.wildFinal = function (e, B) {
    if (e.ks.final) return;
    e.ks.final = true; e.ks.finalAt = now(); e.ks.count = 0; e.ks.barHp = WILD_FINAL;
    e.hp = WILD_FINAL;
    B.banner('他停不下來', '最後一段：用「擋」接住他三次');
    sfx('enemy_roar');
  };
  K3.wildCount = function (e, B, c) {
    e.ks.count = Math.min(3, e.ks.count + 1);
    e.ks.countAt = now();
    e.ks.barHp = Math.max(0, Math.round(WILD_FINAL * (1 - e.ks.count / 3)));
    e.hp = Math.max(1, e.ks.barHp);
    const word = ['一', '二', '三'][e.ks.count - 1];
    // 數字固定在他頭頂（不跟著擋下的位置跑，才不會跟「擋 -N」疊在一起）
    const top = typeof L !== 'undefined' && L && L.tl ? L.tl.y + 84 : typeof ARENA !== 'undefined' && ARENA ? ARENA.t + 70 : 200;   // 不壓到跑條
    const x = Math.max(110, Math.min((typeof W !== 'undefined' ? W : 720) - 110, e.x)), y = Math.max(top, e.y - e.r * 1.08 - 100);
    B.pop(word + '。', x, y, '#E39A5B', 76);
    sfx('block', { pitch: 1 + e.ks.count * 0.08 });
    fxDo(F => F.ring && F.ring(e.x, e.y, e.r * 0.6, e.r * 2.2, { color: '#E39A5B', dur: 0.5 }));
    if (e.ks.count >= 3) K3.wildCalm(e, B);
  };
  // 第三聲：他停下來了。畫面一下子乾淨，聲音回來（不是「擊倒」：不跳擊倒、不放擊倒特效）。
  K3.wildCalm = function (e, B) {
    e.ks.calm = true; e.ks.calmAt = now();
    e.hp = 0; e.dead = true; e.deathT = 0; e.charged = null; e._fxKO = true;
    if (typeof G !== 'undefined') G.queue = [];
    B.banner('壓制成功', '他跟著蜜姊數到三，停下來了');
    sfx('victory');
    fxDo(F => { F.flash && F.flash({ color: '#ffffff', a: 0.8, dur: 0.8 }); F.calm && F.calm(); });
  };

  // ===== 場地規則：警報（第一章 1-2） =====================================================================
  // 每隔 12 秒，敵人那一排有空位就補進一隻快爪，每波最多 2 隻。警報器掛在畫面上方：輪到你出手時點它，
  // 用一次普攻就敲壞，之後不再補。它不在敵人那一排裡（不佔位子、打全體的招打不到它），所以要不要花這一招是真的選擇。
  const ALARM_T = typeof BT_ALARM_T !== 'undefined' ? BT_ALARM_T : 12, ALARM_MAX = typeof BT_ALARM_MAX !== 'undefined' ? BT_ALARM_MAX : 2;
  foes.siren = { name: '警報器', hp: 1, r: 30, color: '#ff8b6b', object: true, counts: false, noAdj: true, noStatus: true, move: '',
    hooks: {
      death(e, by, B) {
        const b = BT();
        if (b) { b.alarmOff = true; b.alarmBrokeAt = now(); }
        sfx('guard_break');
        B.banner('警報器壞了', '不會再補快爪進來了');
        fxDo(F => { F.sparks && F.sparks(e.x, e.y, 18, '#ffd36b', { spread: Math.PI * 2, v: 320 }); F.shake && F.shake(0.4); });
      },
    } };
  K3.alarmPos = () => (typeof LAND !== 'undefined' && LAND ? { x: 1192, y: 196 } : { x: 634, y: 238 });
  K3.alarmSync = function (a) {
    if (!a) return a;
    const p = K3.alarmPos();
    a.x = a.tx = p.x; a.y = a.ty = p.y; a.r = foes.siren.r;
    return a;
  };
  function makeSiren() {
    if (typeof btMakeFoe !== 'function') return null;
    const a = btMakeFoe('siren', 9);
    return K3.alarmSync(a);
  }
  DD.data.rules.alarm = { name: '警報', color: '#ff8b6b',
    desc: '防盜警報一直在響。每 12 秒，那一排有空位就從門口補一隻快爪，一波最多兩隻。輪到你出手時點上方的警報器，花一招就能敲壞它。',
    hooks: {
      start(b) { b.alarmT = ALARM_T; b.alarmN = 0; b.alarmOff = false; b.alarm = makeSiren(); b.alarmRing = now(); sfx('alarm'); },
      spawn(list, b) { b.alarmT = ALARM_T; b.alarmN = 0; },
      tick(dt, b, B) {
        if (b.alarm) K3.alarmSync(b.alarm);
        if (b.alarmOff || b.alarmN >= ALARM_MAX) return;
        if ((b.alarmT -= dt) > 0) return;
        b.alarmT = ALARM_T;
        const e = B.spawnFoe('claw');
        if (!e) return;                          // 那一排滿了：這次不補
        b.alarmN++; b.alarmRing = now();
        sfx('alarm');
        B.banner('警報', '又進來一隻快爪' + (b.alarmN >= ALARM_MAX ? '（這一波不會再補）' : ''));
        fxDo(F => F.shake && F.shake(0.3));
      },
      hud(b) {
        if (b.alarmOff) return '警報器壞了';
        if (b.alarmN >= ALARM_MAX) return '這一波不會再補';
        if (typeof btLiving === 'function' && btLiving().length >= (typeof BT_SLOT_MAX !== 'undefined' ? BT_SLOT_MAX : 4)) return '那一排滿了，先不補';
        return Math.max(1, Math.ceil(b.alarmT)) + ' 秒後補一隻';
      },
    } };
  K3.alarmLive = () => { const b = BT(); return !!(b && b.rule === 'alarm' && b.alarm && !b.alarmOff && !b.alarm.dead); };
  K3.canSmash = () => K3.alarmLive() && G.state === 'aim' && !!G.turn && !G.ultArmed && !G.act && !G.ult && !paused;
  // 用目前站前面那位的普攻敲它（演出、能量、事件都照一般的普攻）。
  K3.smashAlarm = function () {
    if (!K3.canSmash()) return false;
    const a = K3.alarmSync(G.battle.alarm), m = member(), mv = m && m.P.basic;
    if (!m || m.dead) return false;
    if (mv && (mv.target || 'enemy') === 'enemy' && typeof startMove === 'function' && startMove(mv, a, 0)) {
      const A = G.act;
      if (A && A.strikes && !A.strikes.some(s => s.e === a)) {   // 這一招自己決定打誰時，保證第一下打到警報器
        A.strikes.push({ t: (A.anim && A.anim.hit && A.anim.hit[0]) || 0.2, e: a, dmg: 1, j: 0, n: 1 });
        A.strikes.sort((p, q) => p.t - q.t);
      }
      return true;
    }
    DD.Battle.hit(a, 1, { src: m });
    return true;
  };
  // 點警報器：只有輪到你出手時才接手（其他時候照原本的輸入走，例如敵人出手時拖球）。
  let press = null, toldAt = 0;
  const onCanvas = ev => typeof cvs !== 'undefined' && ev.target === cvs;
  window.addEventListener('pointerdown', ev => {
    if (!onCanvas(ev) || !K3.alarmLive() || typeof toLogical !== 'function') return;
    const a = K3.alarmSync(G.battle.alarm), p = toLogical(ev);
    if (Math.hypot(p.x - a.x, p.y - a.y) > a.r + 26) return;
    if (!K3.canSmash() || (typeof ptr !== 'undefined' && ptr)) {
      if (G.state === 'run' && now() - toldAt > 1500) { toldAt = now(); DD.Battle.pop('輪到出手時點它', a.x - 40, a.y + 56, '#ffd36b', 24); }
      return;
    }
    ev.stopPropagation(); ev.preventDefault();
    press = { id: ev.pointerId, t: now() };
  }, true);
  const lift = ev => {
    if (!press || ev.pointerId !== press.id) return;
    const P = press;
    press = null;
    ev.stopPropagation();
    if (ev.type === 'pointerup' && now() - P.t < 700) K3.smashAlarm();
  };
  window.addEventListener('pointerup', lift, true);
  window.addEventListener('pointercancel', lift, true);
  window.addEventListener('pointermove', ev => { if (press && ev.pointerId === press.id) ev.stopPropagation(); }, true);

  // ===== 場地規則：僵住（序章 p-1 第一波） ================================================================
  // 基本設定 第十節：醒來，僵住。世界變慢，他的跑條幾乎不動，只能把球拖進「閃」。閃開兩次（或痛到一半以下），
  // 腎上腺素上來，跑條恢復，第一次出手。只在第一波。
  DD.data.rules.freeze = { name: '僵住', color: '#8DB6D6', desc: '世界慢下來了：先把球拖進「閃」。閃開兩次，身體就會動起來',
    hooks: {
      start(b) { b.freezeOn = true; b.freezeN = 0; b.frozeAt = 0; },
      spawn(list, b) { if (G.wave > 0) b.freezeOn = false; },
      tick(dt, b, B) {                           // 一開始：身體動不了（進場技推的那一段也先收回來）
        if (!b.freezeOn || b.frozeAt) return;
        b.frozeAt = now();
        for (const m of B.party()) if (!m.dead) m.av = Math.min(m.av, 0.12);
      },
      barRate(u, k, b) { return b.freezeOn && !u.T ? k * 0.04 : k; },
      dodge(c, b, B) {
        if (!b.freezeOn) return;
        b.freezeN++;
        if (b.freezeN >= 2) K3.unfreeze(b, B, '腎上腺素', '跑條恢復了：輪到你時，點敵人出手');
        else B.pop('再一次', c.x, c.y - 52, '#8DB6D6', 30);
      },
      hit(c, b, B) {
        if (b.freezeOn && c.member.hp <= c.member.maxHp * 0.6) K3.unfreeze(b, B, '腎上腺素', '痛到身體自己動起來了');
      },
      hud(b) { return b.freezeOn ? '閃開 ' + b.freezeN + '／2' : '動起來了'; },
      // 僵住時只能閃：不管誰站在前面，擋圈都不出來（引擎的場地 window 掛鉤：c.only）
      window(c, b) { if (b.freezeOn) c.only = ['dodge']; },
    } };
  K3.unfreeze = function (b, B, t, s) {
    b.freezeOn = false;
    B.banner(t, s);
    sfx('ult_charge');
    const m = B.front();
    if (m) B.advance(m, 0.6);
    fxDo(F => { F.flash && F.flash({ color: '#ffffff', a: 0.4, dur: 0.4, mode: 'add' }); F.shake && F.shake(0.5); });
  };
  // 節點沒寫 rule 時，照 DD.data.waveRules（js/data/waves.js）補上（例：p-1 → 僵住）。
  DD.bus.on('battle:start', d => {
    const b = BT(), N = d && d.node;
    if (!b || !N || b.rule) return;
    const r = DD.data.waveRules && DD.data.waveRules[N.id];
    if (!r || !DD.data.rules[r]) return;
    b.rule = r;
    const H = DD.data.rules[r].hooks;
    if (H && H.start) { try { H.start(b, DD.Battle); } catch (err) { console.error('[K3 場地]', err); } }
  });

  // ===== 場邊自己打的幫手（node.guest） ==================================================================
  // 不在三列面板裡、玩家不能操作：自己跑條、自己出手（B0 的 guest 機制）。fromWave：第幾波起才在場邊（齊叔守在大廳的樓梯口）。
  function guestHit(g, t, n, o) {
    const B = DD.Battle;
    g.target = t;
    wait(0.22, () => {
      if (typeof G === 'undefined' || G.guest !== g || !t || t.dead) return;
      const got = B.hit(t, n, { src: g, auto: true });
      t.kb = 0.8;
      DD.bus.emit('strike', { member: g, enemy: t, dmg: got || 0, x: t.x, y: t.y, style: 'guest', big: !!(o && o.big), auto: true });
      if (o && o.after) o.after(t, got);
      fxDo(F => F.impact(t.x, t.y - t.r * 0.3, { power: 0.45, angle: Math.atan2(t.y - L.guest.y, t.x - L.guest.x), color: g.P.color, target: t }));
      if (B.waveDone() && (G.state === 'run' || G.state === 'aim') && typeof btEndWave === 'function') btEndWave();
    });
  }
  DD.data.guests = Object.assign(DD.data.guests || {}, {
    // 1-2 老鍾：在冷凍櫃那邊、購物車牆後面自己打。一拳一隻：先收最殘的那隻；放倒一隻，計數器「喀」。
    zhong: { name: '老鍾', color: '#D9E04A', glyph: '鍾', ears: 'hyena', spd: 4.6, dmg: 12, move: '刺拳',
      act(g, B) {
        const list = B.realFoes();
        if (!list.length) return;
        const t = list.slice().sort((a, b) => a.hp - b.hp || a.slot - b.slot)[0];
        guestHit(g, t, g.dmg, { after(e) {
          if (!e.dead) return;
          g.ks.n = (g.ks.n || 0) + 1;
          B.pop('喀', L.guest.x, L.guest.y - 70, '#D9E04A', 34);
          sfx('zhong_click');
        } });
      } },
    // 1-4 齊叔：擋在樓梯口，水平儀橫在身前。先敲靠近住戶的快爪（敲到的會弱化）；只剩頭目時才敲頭目（不給頭目弱化）。
    qi: { name: '齊叔', color: '#DADDE0', glyph: '齊', ears: 'beaver', spd: 5.8, dmg: 9, move: '敲正', fromWave: 1,
      act(g, B) {
        const list = B.realFoes();
        if (!list.length) return;
        const small = list.filter(e => !e.T.boss).sort((a, b) => a.hp - b.hp);
        const t = small[0] || list[0];
        if (!g.ks.spoke) { g.ks.spoke = true; B.pop('站好！', Math.min(L.guest.x - 100, W - 90), L.guest.y - 16, '#DADDE0', 34); }   // 他左邊：避開右上的小夜燈名牌和畫面右緣
        guestHit(g, t, g.dmg, { after(e) { if (!e.dead && !e.T.boss) B.addStatus(e, 'weak', { src: g }); } });
      } },
  });
  // fromWave：那一波之前先讓幫手離場（不跑條、不畫），到那一波才出來。
  DD.bus.on('wave', d => {
    if (typeof G === 'undefined' || !G.battle) return;
    const b = G.battle, N = b.node, id = N && N.guest, D = id && DD.data.guests[id];
    if (!D || !D.fromWave) return;
    if (d.i < D.fromWave) { if (G.guest) { b.k3guest = G.guest; G.guest = null; } return; }
    if (!G.guest && b.k3guest) {
      G.guest = b.k3guest; b.k3guest = null; G.guest.av = 0.2;
      wait(1.6, () => { if (G.battle === b && G.guest) DD.Battle.banner(G.guest.name + ' 擋在樓梯口', '他會自己出手，不用操作'); });
    }
  });
})();
