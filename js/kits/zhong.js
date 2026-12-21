'use strict';
// K2：老鍾（鐵臂）。被動「都有算」（每隻敵人一本帳，最多 30）、刺拳、我處理、結帳、總共、進場「翻舊帳」，天賦機制一～六。
// 只透過 DD.Battle 碰戰鬥。特效（FX）在 kit 之後才載入，所以第一場開打時才登記；沒有 FX 也照樣能打。
// 帳只記敵人出手打到前面那位的那一下（扣掉護盾以後）；扣血、流血灼燒、護盾擋掉的、蓄力都不記。
// 自動收帳（趁現在、滿了就收）不算出手、不給能量、不吃加成、不觸發，滿了就收每隻每波最多兩次、一次動作最多一次。
(() => {
  const ID = 'zhong', NEON = '#D9E04A', BRIGHT = '#fff27a', PALE = '#f2f5a8', GREY = '#e4e2da', CREAM = '#f3ead8';
  const LEDGER_MAX = 30, SETTLE_MIN = 12, TALLY_MIN = 30, ENTRY_V = 10, OPEN_V = 30, LATE_ADD = 8;
  const AUTO_HIT = 10, AUTO_BACK = 20, AUTO_MAX = 2, NEXT_EN = 40, NEXT_ADV = 0.4, REPAY_STEP = 5;
  // 天賦盤：p1 = 一↔二，p2 = 三↔四，p3 = 五↔六（數字小的是 a）
  const PAIRS = { p1: { a: 'm1', b: 'm2' }, p2: { a: 'm3', b: 'm4' }, p3: { a: 'm5', b: 'm6' } };
  const sfx = n => { try { if (DD.sfx) DD.sfx(n); } catch (err) { /* sound is optional */ } };
  const fx = () => (window.FX && FX.preset && FX.draw ? FX : null);
  const isBad = kind => { const D = DD.statusKinds && DD.statusKinds[kind]; return !!D && D.bad !== false; };
  const statusName = kind => ((DD.statusKinds && DD.statusKinds[kind]) || {}).name || '';
  const led = e => (e && e.ks && e.ks.ledger) || 0;
  const real = e => !!e && !e.dead && !(e.T && e.T.object);
  function setLed(e, n) { if (e && e.ks) e.ks.ledger = Math.max(0, Math.min(LEDGER_MAX, Math.round(n))); }

  // ---- talents --------------------------------------------------------------------------------------------
  function readTalents() {
    const on = {};
    try {
      const picks = DD.Profile && DD.Profile.talentPicks ? DD.Profile.talentPicks(ID) : null;
      const meta = DD.data && DD.data.meta && DD.data.meta[ID] && DD.data.meta[ID].talents;
      for (const pair of Object.keys(PAIRS)) {
        const side = picks && picks[pair];
        if (side !== 'a' && side !== 'b') continue;
        const node = meta && meta[pair] && meta[pair][side];
        const nid = node && node.id ? String(node.id).split('.').pop() : '';
        on[/^m[1-6]$/.test(nid) ? nid : PAIRS[pair][side]] = true;
      }
    } catch (err) { /* no profile: no talents */ }
    return on;
  }

  // ---- the ledger ----------------------------------------------------------------------------------------------
  // Book n on enemy e: the counter clicks, the number jumps (no floating text). 滿了就收 may answer right away.
  function book(me, e, n, B, quiet) {
    if (!real(e) || !(n > 0)) return 0;
    const before = led(e);
    setLed(e, before + n);
    const got = led(e) - before;
    if (got > 0) {
      e.ks.zBump = performance.now();
      if (!quiet) { sfx('zhong_click'); bookFx(e, led(e) >= LEDGER_MAX && before < LEDGER_MAX); }
    }
    if (me.ks.tal.m5) autoCollect(me, e, B);
    return got;
  }
  // 滿了就收: at 30 she hits it 10 on her own and the ledger goes back to 20. Not her action: no energy, no bonuses, no
  // triggers. Once per action, twice per enemy per wave; after that the ledger waits at 30 for her.
  function autoCollect(me, e, B) {
    const k = me.ks;
    if (me.dead || !real(e) || led(e) < LEDGER_MAX || k.autoAct === k.act || (e.ks.zAuto || 0) >= AUTO_MAX) return;
    k.autoAct = k.act; e.ks.zAuto = (e.ks.zAuto || 0) + 1;
    setLed(e, AUTO_BACK); e.ks.zBump = performance.now();
    autoFx(e, '滿了就收');
    B.hit(e, AUTO_HIT, { src: me, auto: true, noTrigger: true });
  }
  // after 結帳 / 總共: 照賠 heals the team 1 per 5 collected; 就這裡 leaves it open (+30%)
  function afterCollect(me, e, n, B) {
    const T = me.ks.tal;
    if (T.m2 && n >= REPAY_STEP) {
      const v = Math.floor(n / REPAY_STEP);
      for (const q of B.living()) if (!q.anchored) B.heal(q, v, { from: me, tag: '照賠' });
    }
    if (T.m3 && real(e)) B.addStatus(e, 'expose', { v: OPEN_V, src: me });
  }
  // Is she pulling long (結帳) right now? Then every enemy shows 「預計 N」.
  function aimingSettle() {
    if (typeof ptr === 'undefined' || !ptr || ptr.mode !== 'aim' || !G || G.state !== 'aim' || G.ultArmed) return false;
    const m = member();
    if (!m || m.id !== ID || typeof moveFor !== 'function') return false;
    return moveFor(Math.min(Math.hypot(ptr.x - ptr.sx, ptr.y - ptr.sy), PULL_MAX)) === m.P.s2;
  }

  // ---- drawing on an enemy's head (where the engine draws it; the cell itself is the engine's, foeCell) ----------
  function headOf(e) {
    let x = e.x, y = e.y;
    if (e.lunge) { const u = norm(G.hero.x - x, G.hero.y - y); x += u.x * 110 * e.lunge; y += u.y * 110 * e.lunge; }
    if (e.kb > 0) { const u = norm(x - G.hero.x, y - G.hero.y); x += u.x * 28 * e.kb; y += u.y * 28 * e.kb; }
    if (typeof btActLift === 'function') y -= btActLift(e) || 0;
    const bw = Math.max(88, e.r * 2), by = y - e.r * 1.08 - 22;
    return { x, y, cx: x - bw / 2 + bw + 4, cy: by - 8, cw: 40, ch: 28 };
  }
  // the little clicker (a tally counter) over the cell
  function clicker(x, y, s, col) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(14,16,20,0.92)'; rr(-11 * s, -7 * s, 22 * s, 15 * s, 4 * s); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
    ctx.fillStyle = col; ctx.fillRect(-7 * s, -3 * s, 14 * s, 6 * s);
    ctx.fillStyle = 'rgba(14,16,20,0.9)'; for (let i = 0; i < 3; i++) ctx.fillRect((-5 + i * 4) * s, -2 * s, 2 * s, 4 * s);
    ctx.fillStyle = col; rr(5 * s, -12 * s, 5 * s, 5 * s, 1.5 * s); ctx.fill();
    ctx.restore();
  }
  function drawCellExtras(e, n, now) {
    const p = headOf(e), mx = p.cx + p.cw / 2, my = p.cy + p.ch / 2;
    const age = (now - (e.ks.zBump || 0)) / 360;
    ctx.save();
    if (n >= LEDGER_MAX) {                          // full: a steady neon glow round the cell
      const pl = 0.5 + 0.5 * Math.sin(now / 260 + (e.slot || 0));
      rr(p.cx - 5, p.cy - 5, p.cw + 10, p.ch + 10, 11); ctx.fillStyle = hexA(NEON, 0.22 + 0.22 * pl); ctx.fill();
    }
    if (age < 1) {                                  // just booked: the number jumps
      const k = age;
      rr(p.cx - 7 * (1 - k), p.cy - 7 * (1 - k), p.cw + 14 * (1 - k), p.ch + 14 * (1 - k), 12); ctx.fillStyle = hexA(NEON, 0.55 * (1 - k)); ctx.fill();
      const a0 = ctx.globalAlpha;
      ctx.globalAlpha = a0 * (1 - k);
      outlined(String(n), mx, my - 30 - 18 * FX_out(k), 26 + 10 * (1 - k), BRIGHT);
      ctx.globalAlpha = a0;
    }
    if (n > 0) clicker(mx, p.cy - 12, 1, n >= LEDGER_MAX ? NEON : GREY);
    if (aimingSettle()) outlined('預計 ' + Math.max(SETTLE_MIN, n), p.x, p.y + e.r * 0.5, 26, BRIGHT);   // on its body: clear of the HUD
    ctx.restore();
  }
  const FX_out = k => 1 - (1 - k) * (1 - k);

  // ---- effects (registered once, at the first fight: FX loads after the kits) ---------------------------------
  const AN = DD.data && DD.data.anims;
  if (AN) {
    AN.zhongJab = Object.assign({}, AN.jab || { dur: 0.85, hit: [0.38], lunge: 0.6, peak: 0.34 }, { dur: 0.8, hit: [0.34], peak: 0.3, fx: 'dash' });
    AN.zhongHook = Object.assign({}, AN.hook || { dur: 1.0, hit: [0.46], lunge: 0.6, peak: 0.4 }, { fx: 'dash' });
    AN.zhongSettle = Object.assign({}, AN.settle || { dur: 1.25, hit: [0.62], lunge: 0.55, peak: 0.6, leap: true, big: true }, { fx: 'slam' });
    AN.zhongTally = Object.assign({}, AN.tally || { dur: 1.9, hit: [1.0, 1.15, 1.3, 1.5], cut: 0.8, big: true, strike: 'eachAll' }, { fx: 'shards' });
  }
  function bookFx(e, full) {
    const F = fx();
    if (!F) return;
    const p = headOf(e), x = p.cx + p.cw / 2, y = p.cy + p.ch / 2;
    F.ring(x, y, 8, full ? 60 : 34, { color: NEON, thin: true, dur: full ? 0.4 : 0.24 });
    if (full) F.sparks(x, y, 10, NEON, { v: 300, life: 0.35, grav: 200 });
  }
  function autoFx(e, label) {
    const F = fx();
    if (!F) return;
    const a = Math.atan2(e.y - G.hero.y, e.x - G.hero.x);
    F.preset('punch', e.x, e.y - e.r * 0.15, { color: NEON, angle: a, power: 0.5, target: e });
    F.blade && F.draw((g, u) => { g.globalCompositeOperation = 'lighter'; F.blade(g, G.hero.x, G.hero.y - HERO_R, e.x, e.y, 6, NEON, 1 - u, F.ease.out(Math.min(1, u * 4)), 0.4); g.globalCompositeOperation = 'source-over'; }, 0.28);
    F.text(label, e.x, e.y - e.r - 70, { kind: 'label', color: NEON, size: 26 });
  }
  const JAB = {
    start(A, S) { FX.preset('charge', S.from.x, S.from.y, { color: S.col, dur: 0.16, r: 34, n: 7, release: false }); },
    draw(A, g, t, S) {                              // a straight line of light, gone as soon as the fist lands
      const e = S.main, t1 = A.anim.hit[0], t0 = t1 - 0.1;
      if (!e || t < t0 || t > t1 + 0.07) return;
      const fade = t > t1 ? 1 - (t - t1) / 0.07 : 1;
      g.globalCompositeOperation = 'lighter';
      FX.blade(g, S.from.x, S.from.y, e.x, e.y, 9, S.col, fade, FX.ease.clamp((t - t0) / 0.1), 0.45);
      g.globalCompositeOperation = 'source-over';
    },
    hit(A, S, I) {
      FX.preset('punch', I.x, I.y, { color: S.col, angle: I.ang, power: 0.55, target: I.e, debris: '#8f8a72' });
      FX.sparks(I.x, I.y, 8, '#ffffff', { angle: I.ang, spread: 1.1, v: 560, life: 0.25 });
    },
  };
  const HOOK = {
    start(A, S) { FX.preset('charge', S.from.x, S.from.y, { color: S.col, dur: 0.22, r: 40, n: 9, release: false }); },
    draw(A, g, t, S) {                              // the hook comes round from the side
      const e = S.main, t1 = A.anim.hit[0], t0 = t1 - 0.16;
      if (!e || t < t0 || t > t1 + 0.1) return;
      const u = FX.ease.clamp((t - t0) / 0.16), fade = t > t1 ? 1 - (t - t1) / 0.1 : 1, r = e.r * 1.15;
      const a0 = Math.PI * 0.95, a = a0 - 1.9 * FX.ease.out(u);
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round'; g.lineWidth = 14 * fade; g.strokeStyle = FX.rgba(S.col, 0.55 * fade);
      g.beginPath(); g.arc(e.x, e.y, r, a, a0); g.stroke();
      g.lineWidth = 5 * fade; g.strokeStyle = FX.rgba('#ffffff', 0.9 * fade);
      g.beginPath(); g.arc(e.x, e.y, r, a, a0); g.stroke();
      g.globalCompositeOperation = 'source-over';
    },
    hit(A, S, I) {
      FX.preset('punch', I.x, I.y, { color: S.col, angle: I.ang - 0.6, power: 0.62, target: I.e });
      if (I.first) FX.preset('stamp', I.x + I.e.r * 0.62, I.y - I.e.r * 0.72, { text: '記', color: NEON, r: Math.max(22, I.e.r * 0.36), rot: -0.16 });
    },
  };
  const SETTLE = {
    start(A, S) { const e = S.main; if (e) FX.decal('glow', e.x, e.y + e.r * 0.92, { r: e.r * 1.5, color: NEON, life: 0.9, delay: 0.25 }); },
    draw(A, g, t, S) {                              // the fist goes up: a neon glint gathers over the target
      const e = S.main, t1 = A.anim.hit[0];
      if (!e || t < t1 - 0.32 || t > t1) return;
      const u = FX.ease.clamp((t - (t1 - 0.32)) / 0.32);
      g.globalCompositeOperation = 'lighter';
      g.lineWidth = 3 + 4 * u; g.strokeStyle = FX.rgba(BRIGHT, 0.3 + 0.6 * u);
      g.beginPath(); g.arc(e.x, e.y, e.r * (1.9 - 0.8 * u), 0, Math.PI * 2); g.stroke();
      g.globalCompositeOperation = 'source-over';
    },
    hit(A, S, I) {
      FX.impact(I.x, I.y, { power: 0.95, angle: Math.PI / 2, color: BRIGHT, target: I.e, frame: true, spread: 2.2 });
      FX.decal('crack', I.e.x, I.e.y + I.e.r * 0.9, { r: I.e.r * 1.4, color: NEON, life: 1.3 });
      FX.preset('stamp', I.x, I.y - I.e.r * 0.15, { text: '結', color: NEON, r: Math.max(30, I.e.r * 0.55), rot: -0.1 });
      FX.ring(I.x, I.y, 20, I.e.r * 2.6, { color: NEON, dur: 0.4 });
      if (I.first) FX.flash({ mode: 'add', color: BRIGHT, a: 0.2, dur: 0.12 });
    },
  };
  // the counter plate stands under the target's name (clear of the bar, the top line and the ones beside it)
  const tallyAt = e => ({ x: e.x, y: e.y + e.r * 1.08 + 74 });
  const TALLY = {
    start(A, S) { const e = S.main; if (e) FX.decal('glow', e.x, e.y + e.r * 0.92, { r: e.r * 1.6, color: NEON, life: 1.6, delay: A.anim.cut || 0.8 }); },
    draw(A, g, t, S) {                              // the counter over the target clicks back to 0 with each blow; last: 總共 N
      const e = S.main, cut = A.anim.cut || 0.8;
      if (!e || t < cut - 0.05) return;
      const L0 = A.zLed || 0, n = S.n || 1, done = Math.min(n, S.hits || 0);
      const left = done >= n ? 0 : Math.round(L0 * (1 - done / n));
      const P = tallyAt(e), x = P.x, y = P.y, w = 112, h = 54, a = FX.ease.clamp((t - cut + 0.05) / 0.15) * FX.ease.clamp((A.dur - t) / 0.2);
      g.save(); g.globalAlpha = a;
      g.fillStyle = 'rgba(14,16,20,0.94)'; FX.rrect(g, x - w / 2, y - h / 2, w, h, 10); g.fill();
      g.lineWidth = 3; g.strokeStyle = NEON; g.stroke();
      g.fillStyle = NEON; FX.rrect(g, x + w / 2 - 22, y - h / 2 - 12, 14, 12, 3); g.fill();      // the button her thumb presses
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 34px ' + FONT; g.fillStyle = done >= n ? BRIGHT : GREY;
      g.fillText(done >= n ? String(A.zTotal || 0) : String(left).padStart(2, '0'), x, y + 2);
      g.restore();
    },
    hit(A, S, I) {
      FX.preset('punch', I.x, I.y, { color: I.last ? BRIGHT : S.col, angle: I.ang + (I.k % 2 ? 0.5 : -0.5), power: I.last ? 0.92 : 0.6, target: I.e });
      sfx('zhong_click');
      if (I.last) {
        const P = tallyAt(I.e);
        FX.text('總共 ' + (A.zTotal || 0), I.e.x, I.e.y - I.e.r - 46, { kind: 'label', color: BRIGHT, size: 46, life: 1.4 });
        FX.ring(P.x, P.y, 20, 90, { color: NEON, thin: true, dur: 0.35 });
      }
    },
  };
  let fxDone = false;
  function fxOnce() {
    const F = fx();
    if (fxDone || !F || typeof F.defAct !== 'function') return;
    fxDone = true;
    try {
      if (F.sfxStyle) Object.assign(F.sfxStyle, { zhongJab: 'punch', zhongHook: 'punch', zhongSettle: 'punch', zhongTally: 'punch' });
      F.defAct('zhongJab', JAB);
      F.defAct('zhongHook', HOOK);
      F.defAct('zhongSettle', SETTLE);
      F.defAct('zhongTally', TALLY);
    } catch (err) { console.error('[老鍾] 特效登記出錯', err); }
  }
  // 「帳 +N」 under the circles when the hit she drew with 我處理 comes (it moves with them)
  function showBill(me, e) {
    const F = fx(), D0 = G.def;
    if (!F || !D0) return;
    const d = F.draw(g => {
      const D = G.def;
      if (D !== D0 || !D || D.phase !== 'window' || !D.preview || me.dead || e.dead) { if (d) d.t = d.dur + 1; return; }
      const room = LEDGER_MAX - led(e);
      for (const q of D.circles || []) {
        const n = q.kind === 'block' ? Math.min(room, 2 * (D.preview.block ? D.preview.block.n : 0)) : 0;
        outlined('帳 +' + n, q.x, q.y + q.r + 24, 24, n > 0 ? BRIGHT : GREY);
      }
      outlined('帳 +' + Math.min(room, 2 * (D.preview.hit ? D.preview.hit.n : 0)), G.hero.x, G.hero.y + HERO_R + 36, 22, PALE);
    }, 8, { layer: 'normal' });
  }

  // ---- the kit -------------------------------------------------------------------------------------------------
  DD.kits.zhong = {
    id: ID, name: '老鍾', glyph: '鍾', color: '#D9E04A', ears: 'hyena', spd: 6.1, hp: 50,
    passive: { name: '都有算', desc: '敵人打到我們的那一下，記在那隻頭上，最多 30。被打中記整下，擋下記一半，閃開不記。' },
    basic: { name: '刺拳', color: PALE, area: 'single', anim: 'zhongJab', dmg: 8, en: 25, desc: '打一隻 8。' },
    s1: { name: '我處理', color: NEON, area: 'single', anim: 'zhongHook', dmg: 8, en: 30, effects: [{ type: 'taunt', on: 'main' }],
      desc: '打一下 8；那隻下一次改打她，那一下記兩倍帳。' },
    s2: { name: '結帳', color: BRIGHT, area: 'single', anim: 'zhongSettle', dmg: SETTLE_MIN, en: 35,
      desc: '把那隻的帳打回去，最少 12，帳歸零。',
      dmgFn(A, e) {
        if (A.zBill == null) { A.zLed = led(e); A.zBill = Math.max(SETTLE_MIN, A.zLed); setLed(e, 0); }
        return A.zBill;
      },
      end(A, B) { if (A.zBill != null) afterCollect(A.member, A.target, A.zLed || 0, B); } },
    ult: { name: '總共', mode: 'swipe', anim: 'zhongTally', color: BRIGHT, pierce: true, dmg: TALLY_MIN,
      desc: '在一隻敵人身上橫劃一筆，討回那隻帳的兩倍，最少 30，護盾擋不住，帳歸零。',
      start(A) {
        const e = A.list[0], n = led(e);
        A.zLed = n; A.zFull = n >= LEDGER_MAX; A.zTotal = e ? Math.max(TALLY_MIN, 2 * n) : 0;
        if (e) setLed(e, 0);
      },
      dmgFn(A, e, j, n) { const T = A.zTotal || 0, each = Math.floor(T / n); return j < n - 1 ? each : T - each * (n - 1); },
      end(A, B) {
        const me = A.member;
        if (!A.list[0]) return;
        afterCollect(me, A.list[0], A.zLed || 0, B);
        if (me.ks.tal.m6 && A.zFull && !me.dead) {    // 下一筆: a full ledger collected
          B.energy(me, NEXT_EN, { why: 'kit' }); B.advance(me, NEXT_ADV);
          B.popOn(me, '下一筆　能量 +' + NEXT_EN, NEON, 26);
        }
        if (G.hero) B.pop('……呵。', G.hero.x + 70, G.hero.y - HERO_R - 50, CREAM, 26);   // the short laugh she did not mean
      } },
    entry: { name: '翻舊帳', kind: 'custom', desc: '開打時，每隻敵人的帳先記 10（全連 15）。',
      run(c, B) {
        const me = c.self, v = Math.round(ENTRY_V * c.mult);
        let any = false;
        for (const e of B.realFoes()) if (book(me, e, v, B, true) > 0) { any = true; bookFx(e, false); }
        if (any) sfx('zhong_click');
      } },
    init(m) {
      Object.assign(m.ks, { act: 0, autoAct: -1, drawn: null, guard: null, tal: readTalents() });
      fxOnce();
    },
    on: {
      battleStart() { fxOnce(); },
      waveStart(c) { c.self.ks.act++; },
      turn(c) { c.self.ks.act++; },
      turnEnd(c) { c.self.ks.act++; },
      moveStart(c) { c.self.ks.act++; },
      moveEnd(c) { c.self.ks.act++; },
      ultStart(c) { c.self.ks.act++; },
      tick(c) {                                     // her taunt still on it? (a later taunt by someone else replaces hers)
        for (const e of G.enemies) if (e.ks && e.ks.zTaunt && !(e.taunt && e.taunt.m === c.self)) e.ks.zTaunt = false;
      },
      strike(c) {                                   // 我處理 landed: this one owes her the next one
        const me = c.self, A = c.A;
        if (A && A.kind === 'move' && c.member === me && A.m === me.P.s1 && real(c.enemy) && c.enemy.taunt && c.enemy.taunt.m === me) c.enemy.ks.zTaunt = true;
      },
      enemyAct(c) {
        const me = c.self, k = me.ks, e = c.enemy, S = G.actSum;
        k.act++; k.drawn = null; k.guard = null;
        const mine = !!(e && e.ks && e.ks.zTaunt);
        if (e && e.ks) e.ks.zTaunt = false;
        if (!mine || !c.act || c.act.kind === 'charge') return;    // a charge uses her taunt up and books nothing
        if (c.act.kind === 'all') k.drawn = e;                       // on everyone: no swap, the front one's number ×2
        else if (S && S.taunted === me) { k.drawn = e; k.guard = e; }
      },
      window(c) { const me = c.self; if (me.ks.guard && me.ks.guard === c.enemy && c.member === me) showBill(me, c.enemy); },
      foeHitDone(c, B) {                            // one hit on the one in front settled: book it on that enemy
        const me = c.self, e = c.enemy;
        if (!real(e) || c.kind === 'dodge') return;
        let n = Math.max(0, (c.total || 0) - (c.shielded || 0));
        if (k2Drawn(me, e)) n *= 2;
        if (n > 0) book(me, e, n, B);
      },
      statusIn(c, B) {                              // the hit she drew: its bad status does not stick on her
        const me = c.self, k = me.ks;
        if (c.target !== me || !k.guard || c.block || !isBad(c.kind)) return;
        const src = c.o && c.o.src;
        if (src && src !== k.guard) return;
        c.block = true;
        B.popOn(me, '擋掉' + statusName(c.kind), NEON, 24);
      },
      enemyActEnd(c) { const k = c.self.ks; k.act++; k.drawn = null; k.guard = null; },
      push(c, B) {                                  // 遲繳: an enemy that owes is pushed back: +8
        const me = c.self;
        if (!me.ks.tal.m4 || !real(c.enemy) || led(c.enemy) <= 0 || !(c.amount > 0)) return;
        book(me, c.enemy, LATE_ADD, B);
      },
      ultEnd(c, B) {                                // 趁現在: a teammate's ultimate is over, she collects the biggest ledger
        const me = c.self, A = c.A;
        me.ks.act++;
        if (!me.ks.tal.m1 || c.member === me || me.dead) return;
        const list = B.realFoes().filter(e => led(e) > 0);
        if (!list.length) return;
        const main = A && A.target;
        list.sort((a, b) => led(b) - led(a) || (b === main) - (a === main) || b.av - a.av);
        const e = list[0], n = led(e);
        setLed(e, 0);
        autoFx(e, '趁現在');
        B.hit(e, n, { src: me, auto: true, noTrigger: true });
      },
    },
    ui: {
      foeCell(e) {
        if (!e || (e.T && e.T.object)) return null;
        const n = led(e);
        try { drawCellExtras(e, n, performance.now()); } catch (err) { /* a drawing never stops the fight */ }
        if (!n) return aimingSettle() ? { text: '0', color: GREY, icon: 'tally' } : null;
        return { text: String(n), color: n >= LEDGER_MAX ? NEON : CREAM, icon: 'tally' };
      },
    },
    // 1-2: she fights on her own by the freezers (node.guest = 'zhong'); K3 can give her a fuller script in DD.data.guests.zhong
    guest: { spd: 4.4, dmg: 14, name: '刺拳' },
  };
  function k2Drawn(me, e) { return me.ks.drawn === e; }
})();
