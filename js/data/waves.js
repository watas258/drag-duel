'use strict';
// K3：序章和第一章每張照片的波次。DD.data.waves[節點 id] 比 node.waves 優先（引擎：DD.data.waves[N.id] || N.waves）。
// 照 docs/drag-duel/第一章_超市.md「每張照片的敵人」、docs/story/序章新版_醒來到出發.md「第一場三人戰怎麼教」、
// 基本設定 第十節（醒來僵住 → 腎上腺素 → 暴走 → 壓制）。敵人的行為在 js/kits/foes.js，樣子在 js/render/foes.js。
DD.data.waves = Object.assign(DD.data.waves || {}, {
  // 序章一「停住的一秒」：第一波僵住（只能閃，閃開兩次身體才動）；第二波腎上腺素上來，一波小怪。
  // 第一次玩一定要打得過：用序章的快爪（30 血、一下 7），不用正式的 40 血、一下 12。
  'p-1': [['claw_p'], ['claw_p', 'claw_p']],
  // 序章二「數到三」：玩家操作蜜姊，接住暴走的阿拾（暴走條打不倒他，最後三次擋下數一、二、三）。
  'p-2': [['wildshi']],
  // 序章三「出門」：第一場三人戰，一波教一件事——兩隻快爪（點、拉）、連咬（晴哥短拉「打一針就好」）、
  // 重踏（蜜姊「有我在」先吃第一下、能量先給到 70 讓她放大招）。
  'p-3': [['claw', 'claw'], ['bite'], ['stomp']],
  // 第一章「超市」
  'c1-1': [['claw', 'claw'], ['bite', 'claw', 'bite']],
  'c1-2': [['claw', 'bite', 'claw'], ['bite', 'stomp', 'bite'], ['claw', 'stomp', 'claw']],            // 場地：警報；老鍾在場邊自己打
  'c1-3': [['bite', 'claw', 'bite'], ['stomp', 'claw', 'claw'], ['claw', 'stomp', 'bite']],   // 12/22：第二波多一隻快爪（原本兩隻，太快打完）
  'c1-4': [['bite', 'claw', 'bite'], ['claw', 'back', 'claw']],                                       // 鐵捲門外一波、大廳一波（頭目）；齊叔第二波才在樓梯口
});
// 第一章殭屍下手的倍率（js/kits/foes.js 在牠出手時把每一下放大，四捨五入）。一張比一張兇：
//   1-1 ×1.15（快爪 14、連咬 8+8、重踏 32）、1-2 ×1.3（16、9+9、36）、1-3 與 1-4 ×1.45（17、10+10、41）。
// 試玩調整（12/22）：照原本的數字，模擬裡不閃不擋、亂按都全勝，閃擋沒有意義。序章不放大；頭目的數字直接寫在 js/kits/foes.js。
DD.data.foeDmgMul = Object.assign(DD.data.foeDmgMul || {}, { 'c1-1': 1.15, 'c1-2': 1.3, 'c1-3': 1.45, 'c1-4': 1.45 });
// 節點沒寫 rule 時補上的場地（js/kits/foes.js 在開戰時套用）
DD.data.waveRules = Object.assign(DD.data.waveRules || {}, { 'p-1': 'freeze' });
// 戰鬥時改用的背景（相簿和劇情照舊用 node.scene）：序章三的劇情在房間，但這一場打在去超市的路上
DD.data.battleScenes = Object.assign(DD.data.battleScenes || {}, { 'p-3': { kind: 'street', name: '去超市的路上' } });

// 序章三的教學：每一波開打時說一句；第三波蜜姊能量先給到 70，「有我在」那一下先引到她身上。
(() => {
  const say = (t, s, d) => setTimeout(() => { try { DD.Battle.banner(t, s); } catch (err) { /* 戰鬥已經結束 */ } }, (d || 1.8) * 1000);
  const name = (id, slot, fb) => { try { const m = DD.Battle.member(id); return (m && m.P && m.P[slot] && m.P[slot].name) || fb; } catch (err) { return fb; } };
  DD.bus.on('wave', d => {
    if (typeof G === 'undefined' || !G || !G.battle || !G.battle.node || G.battle.node.id !== 'p-3') return;
    const B = DD.Battle, b = G.battle;
    if (d.i === 0) say('先點、再拉', '點敵人是普攻；按住往後拉，放開是招式');
    else if (d.i === 1) say('連咬會咬兩口', '被咬到的隊友，用晴哥的短拉「' + name('qing', 's1', '打一針就好') + '」補回來');
    else if (d.i === 2) {
      const mi = B.member('mi'), big = (d.enemies || []).find(e => e.k === 'stomp');
      if (mi && !mi.dead) {
        const cap = typeof ENERGY_MAX !== 'undefined' ? ENERGY_MAX : 100;
        if (mi.en < 70) B.energy(mi, 70 - mi.en, { why: 'teach', quiet: true });
        mi.en = Math.min(cap, Math.max(mi.en, 70));
        if (big) B.taunt(big, mi);
      }
      say('重踏一踩很痛', '蜜姊會先擋在前面；她的能量快滿了，滿了就點她的狀態欄放大招「' + name('mi', 'ult', '晚安') + '」');
      b.k3taught = true;
    }
  });
})();
