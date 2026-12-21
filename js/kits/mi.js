'use strict';
// ---- K1：蜜姊（第一位同伴）的完整戰鬥 kit ------------------------------------------------------------------------
// 設計稿 docs/drag-duel/角色/蜜姊.md v4；格式 _notes/kit_api.md。整份包在一個函式裡，外面只多出：
//   DD.kits.mi、DD.ultModes.miNight（晚安：按住一隻敵人）、DD.data.anims 的 miPat／miSweep／miMaul／miNight。
// 核心規則：掉血就生氣；補滿或放完大招就平靜。只有生氣時她才集能量（被敵人打掉的血每點再 +2）。
// 天賦三對二擇一，讀 DD.Profile.talentPicks('mi')：p1 a 護短／b 一根毛都不行，p2 a 一秒變臉／b 連你們的份，
// p3 a 我看到了／b 不准補我。戰鬥中讀的是 m.ks.T（測試可以直接改）。
(function () {
  const ID = 'mi';
  const COL = '#E39A5B', CALM = '#8DB6D6', ANGRY = '#F07A2A', ANGRY_HI = '#FFB46B', GOLD = '#F6D365', INK = '#2a2620';
  const MITT = '#F3C58F', CUFF = '#C9823F';         // the thick oven mitt she slaps with
  const PAT = 9, SWEEP = 6, MAUL_COST = 10, MAUL_HITS = 3, NIGHT = 60;
  const REVENGE = 4, GUARD = 12;                    // 別碰我的人／有我在
  const HIT_EN = 2;                                 // 被敵人打掉的血，每點 +2 能量
  const GUARD_MIN = 5;                              // 護短：補打 5
  const FACE_DMG = 36, FACE_PCT = 50, FACE_MOVES = 2;   // 一秒變臉：拍那隻 36，之後兩招 +50%
  const DRAIN = 3, DRAIN_K = 3;                     // 連你們的份：每位隊友抽 3，照抽到的量三倍打出去
  const TAU = Math.PI * 2;

  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const fxOn = () => typeof FX !== 'undefined' && !!FX && typeof FX.preset === 'function';
  const sfx = n => { try { DD.sfx(n); } catch (e) { /* no sound library */ } };
  const gY = e => e.y + e.r * 0.92;
  const isMe = m => !!m && m.id === ID;
  const T = m => (m && m.ks && m.ks.T) || {};
  function picks() { try { return (DD.Profile && DD.Profile.talentPicks && DD.Profile.talentPicks(ID)) || {}; } catch (e) { return {}; } }
  function talents() {
    const p = picks();
    return { m1: p.p1 === 'a', m4: p.p1 === 'b', m2: p.p2 === 'a', m6: p.p2 === 'b', m3: p.p3 === 'a', m5: p.p3 === 'b' };
  }
  function once(key) {
    try { const k = 'dragduel.hint.' + key; if (localStorage.getItem(k)) return false; localStorage.setItem(k, '1'); return true; }
    catch (e) { return false; }
  }
  function mixHex(a, b, k) {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), C = p(b);
    return '#' + A.map((v, i) => Math.round(v + (C[i] - v) * clamp01(k)).toString(16).padStart(2, '0')).join('');
  }
  const slowPulse = now => 0.5 + 0.5 * Math.sin(now / 420);

  // ---- calm and angry ----------------------------------------------------------------------------------------------
  function setAngry(me, on, B) {
    const k = me.ks;
    if (on === !!k.angry) return;
    if (!on && k.lock) return;                      // 一根毛都不行: angry until her ultimate
    k.angry = on;
    me.flash = 0.6;                                 // her bar flips (the engine flashes it in her colour)
    k.flipT = performance.now();
    sfx(on ? 'guard_break' : 'mi_flask');
    k.said = k.said || {};
    if (!k.said[on ? 'a' : 'c']) {                  // the banner only the first time each fight
      k.said[on ? 'a' : 'c'] = true;
      B.banner(on ? '蜜姊生氣了' : '蜜姊平靜下來', on ? '生氣時才集能量' : '補滿或放完大招就平靜');
    }
  }
  // she lost hp: angry; hit by an enemy: +2 a point, and (一秒變臉) the slap if she was calm
  function loss(me, n, source, enemy, B) {
    if (!(n > 0) || me.dead) return;
    const wasCalm = !me.ks.angry;
    setAngry(me, true, B);
    if (source !== 'hit') return;
    B.energy(me, n * HIT_EN, { why: 'hurt' });
    if (wasCalm && T(me).m2 && me.ks.face && enemy && !enemy.dead) faceSlap(me, enemy, B);
  }
  function faceSlap(me, e, B) {
    me.ks.face = false;
    B.hit(e, FACE_DMG, { src: me, auto: true });
    B.addNext(me, FACE_PCT, '一秒變臉');
    me.ks.faceMore = FACE_MOVES - 1;
    sfx('hit_heavy');
    if (fxOn()) {
      FX.impact(e.x, e.y, { power: 0.85, angle: Math.PI / 2, color: ANGRY, target: e, spread: 2.4 });
      mittFx(e, ANGRY, 0.5, 1.5);
    }
  }
  // the enemy that acts next on the bar (不准補我 throws at it)
  function fastest(B) {
    const real = B.realFoes(), list = real.length ? real : B.foes();
    let best = null, bt = Infinity;
    for (const e of list) {
      const r = typeof barRate === 'function' ? barRate(e) : 1 / ((e.T && e.T.spd) || 5);
      const t = (1 - Math.min(1, e.av || 0)) / Math.max(1e-6, r);
      if (t < bt) { bt = t; best = e; }
    }
    return best;
  }
  function convert(me, n, B) {                      // 不准補我: turned into damage (no bonus, sets nothing off, 40 at most)
    const e = fastest(B);
    if (!e || !(n > 0)) return 0;
    const d = B.hit(e, n, { src: me, convert: true, auto: true });
    if (fxOn()) { FX.preset('punch', e.x, e.y - e.r * 0.2, { color: ANGRY, power: 0.5, target: e, r: e.r }); mittFx(e, ANGRY, 0.35, 1.1); }
    return d;
  }
  // the heal she will not take: back off her bar, the "+N" on her bar taken away (it is made right after this hook)
  function refuse(me, c, B) {
    const n = c.amount;
    me.hp = Math.max(1, me.hp - n); me.hpFlash = 0;
    if (typeof syncHp === 'function') syncHp();
    const unpop = () => {
      const pops = (B.G && B.G.pops) || [];
      for (const p of pops) if (p.at === 'row' && p.m === me && p.color === '#8CC79B' && p.sum != null && p.life > 0) {
        p.sum -= n; if (p.sum <= 0) p.life = 0; else p.text = '+' + p.sum;
        break;
      }
      me.hpFlash = 0;
    };
    if (typeof queueMicrotask === 'function') queueMicrotask(unpop); else Promise.resolve().then(unpop);
    if (!c.from && B.G.state === 'clear') { B.popOn(me, '不收', '#c9c1ad'); return; }   // between waves: thrown away
    convert(me, n * 2, B);
  }

  // ---- shields that reach her: 不准補我 lets them through, 我看到了 counts them --------------------------------------
  const lastIn = { target: null, kind: null, enemy: null };   // who the engine is hurting right now (set in dmgIn)
  DD.bus.on('shield:spend', p => {
    if (typeof G === 'undefined' || !G || !G.battle) return;
    const me = lastIn.target, n = (p && p.amount) || 0;
    if (!isMe(me) || me.dead || me.anchored || !G.party.includes(me) || !(n > 0)) return;
    const B = DD.Battle;
    if (T(me).m5) {                                 // the team's shield skips her: back in the pool, she takes it all
      G.shield = Math.min(typeof BT_SHIELD_MAX !== 'undefined' ? BT_SHIELD_MAX : 40, G.shield + n);
      me.hp = Math.max(0, me.hp - n); me.hpFlash = 0.35;
      if (typeof syncHp === 'function') syncHp();
      B.popOn(me, '-' + n, '#ff9b8b');
      if (me.hp > 0) loss(me, n, lastIn.kind === 'tick' ? 'tick' : 'hit', lastIn.enemy, B);
      return;                                       // (at 0 the engine knocks her down right after this)
    }
    if (T(me).m3 && me.ks.angry && lastIn.kind === 'hit') B.energy(me, n * HIT_EN, { why: 'shield' });
  });

  // ---- 晚安: press on one enemy, let go -----------------------------------------------------------------------------
  function nearFoe(p, reach) {
    if (typeof btNearFoe === 'function') return btNearFoe(p, reach);
    let t = null, bd = Infinity;
    for (const e of DD.Battle.foes()) { const d = Math.hypot(p.x - e.x, p.y - e.y) - e.r; if (d < reach && d < bd) { bd = d; t = e; } }
    return t;
  }
  DD.ultModes = DD.ultModes || {};
  DD.ultModes.miNight = {
    start(u, p) { u.target = nearFoe(p, 60); },
    move(u, p) { u.x = p.x; u.y = p.y; if (!u.target || u.target.dead) u.target = nearFoe(p, 40); },
    end: (u, up) => !!up && !!u.target && !u.target.dead && u.t >= 0.2,
    targets: u => (u.target && !u.target.dead ? [u.target] : []),
    mark: (e, u) => e === u.target,
    draw(u, g) { nightDraw(u, g || ctx); },
  };
  function nightDraw(u, g) {
    const now = performance.now(), e = u.target, Wd = typeof W !== 'undefined' ? W : 720, Hd = typeof H !== 'undefined' ? H : 1280;
    g.save();
    g.fillStyle = 'rgba(10,14,30,0.22)'; g.fillRect(-40, -40, Wd + 80, Hd + 80);
    if (!e) {
      if (typeof outlined === 'function') outlined('按住一隻敵人', u.x, u.y - 60, 30, COL);
      g.restore(); return;
    }
    const p = clamp01(u.t / 0.2), ready = p >= 1, pl = 0.5 + 0.5 * Math.sin(now / 90), s = e.r * (1.9 - 0.25 * p);
    g.beginPath(); g.ellipse(e.x, gY(e), e.r * 1.4 * (0.6 + 0.4 * p), e.r * 0.4 * (0.6 + 0.4 * p), 0, 0, TAU);
    g.fillStyle = 'rgba(0,0,0,' + (0.3 + 0.2 * p) + ')'; g.fill();
    g.lineWidth = 8; g.strokeStyle = 'rgba(243,234,216,' + (0.35 + 0.4 * pl) + ')';
    g.beginPath(); g.arc(e.x, e.y, e.r + 30, -Math.PI / 2, -Math.PI / 2 + TAU * p); g.stroke();
    mitt(g, e.x, e.y - e.r * 1.9 - 10 * Math.sin(now / 260), s, Math.PI, 0.9, false);
    if (typeof outlined === 'function') {
      outlined(ready ? '放開　晚安' : '按住', e.x, e.y - e.r * 3.1 - 20, 32, ready ? GOLD : '#f3ead8');
      const me = DD.Battle.front(), step = typeof COUNTER_STEP !== 'undefined' ? COUNTER_STEP : 0.3;
      const n = me ? Math.round(NIGHT * (me.dmgMul || 1) * (1 + clamp01((me.dodgeN || 0) * step))) : NIGHT;
      outlined('-' + n, e.x, e.y + 6, 40, n >= e.hp ? GOLD : '#ffe8d2');
    }
    g.restore();
  }

  // ---- the attack scenes ----------------------------------------------------------------------------------------
  Object.assign(DD.data.anims || (DD.data.anims = {}), {
    miPat: { dur: 0.95, hit: [0.44], lunge: 0.58, peak: 0.4, fx: 'dash' },
    miSweep: { dur: 1.3, hit: [0.5, 0.86], lunge: 0.14, peak: 0.32, fx: 'blades' },
    miMaul: { dur: 1.3, hit: [0.48, 0.66, 0.86], lunge: 0.6, peak: 0.4, big: true, strike: 'each', fx: 'dash' },
    miNight: { dur: 1.85, hit: [1.12], cut: 0.8, big: true, fx: 'burst' },
  });
  function lighter(g, fn) { g.save(); g.globalCompositeOperation = 'lighter'; fn(); g.restore(); }
  function rrPath(g, x, y, w, h, r) {
    r = Math.min(r, h / 2, w / 2);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // the oven mitt, palm side: a big quilted pad, the thumb out to one side, a striped cuff (local -y = fingers)
  function mitt(g, x, y, s, rot, a, flip, col) {
    g.save(); g.translate(x, y); g.rotate(rot || 0); if (flip) g.scale(-1, 1); g.scale(s, s);
    g.globalAlpha *= a; g.lineJoin = 'round'; g.lineWidth = 0.07; g.strokeStyle = INK;
    rrPath(g, -0.4, 0.5, 0.8, 0.36, 0.08); g.fillStyle = CUFF; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-0.38, 0.62); g.lineTo(0.38, 0.62); g.moveTo(-0.38, 0.74); g.lineTo(0.38, 0.74);
    g.lineWidth = 0.035; g.strokeStyle = 'rgba(42,38,32,0.6)'; g.stroke();
    g.lineWidth = 0.07; g.strokeStyle = INK;
    g.beginPath(); g.ellipse(-0.47, 0.06, 0.17, 0.28, -0.55, 0, TAU); g.fillStyle = col || MITT; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-0.4, 0.52); g.bezierCurveTo(-0.5, 0.05, -0.5, -0.64, 0, -0.66); g.bezierCurveTo(0.5, -0.64, 0.5, 0.05, 0.4, 0.52); g.closePath();
    g.fillStyle = col || MITT; g.fill(); g.stroke();
    g.setLineDash([0.07, 0.06]); g.lineWidth = 0.03; g.strokeStyle = 'rgba(42,38,32,0.5)';
    g.beginPath(); g.moveTo(-0.22, 0.4); g.quadraticCurveTo(-0.3, -0.2, 0, -0.45); g.moveTo(0.22, 0.4); g.quadraticCurveTo(0.3, -0.2, 0, -0.45); g.stroke();
    g.setLineDash([]);
    g.restore();
  }
  // a mitt that slams onto an enemy and leaves a fading print (outside an attack scene too)
  function mittFx(e, col, dur, k) {
    if (!fxOn() || typeof FX.draw !== 'function') return;
    FX.draw((g, u) => {
      const drop = (1 - clamp01(u / 0.35)) * 90, sq = u > 0.35 ? 1 + 0.12 * Math.sin(clamp01((u - 0.35) / 0.2) * Math.PI) : 1;
      mitt(g, e.x, e.y - e.r * 0.3 - drop, e.r * 1.05 * k * sq, Math.PI, (1 - clamp01((u - 0.6) / 0.4)) * 0.95, false);
      g.globalAlpha = 0.35 * (1 - u); g.fillStyle = col;
      g.beginPath(); g.ellipse(e.x, gY(e), e.r * 0.9 * k, e.r * 0.26 * k, 0, 0, TAU); g.fill();
    }, dur || 0.5, { layer: 'normal' });
  }
  const ACTS = {
    // 拍拍: the mitt flies in palm first and pats it down; a soft print stays on the ground
    miPat: {
      draw(A, g, t, S) {
        const e = S.main;
        if (!e) return;
        const ht = A.anim.hit[0], t0 = ht - 0.22;
        if (t < t0 || t > ht + 0.2) return;
        const u = clamp01((t - t0) / 0.22), f = S.from, k = 1 - (1 - u) * (1 - u);
        const x = f.x + (e.x - f.x) * (0.45 + 0.55 * k), y = f.y + (e.y - e.r * 0.2 - f.y) * (0.45 + 0.55 * k);
        const sq = t > ht ? 1 + 0.18 * Math.sin(clamp01((t - ht) / 0.12) * Math.PI) : 1, a = t > ht ? 1 - clamp01((t - ht - 0.08) / 0.12) : 1;
        mitt(g, x, y, e.r * (0.7 + 0.35 * k) * sq, S.ang + Math.PI / 2, a, false);
      },
      hit(A, S, I) {
        FX.impact(I.x, I.y, { power: 0.58, angle: I.ang, color: S.col, target: I.e });
        FX.dust(I.x, gY(I.e), 3, { r: I.e.r, size: I.e.r * 1.4, v: 120 });
        if (FX.decal) FX.decal('glow', I.e.x, gY(I.e), { r: I.e.r * 1.2, color: S.col, life: 0.6 });
      },
    },
    // 收拾乾淨: a wide backhand along the whole row (angry: and straight back again)
    miSweep: {
      draw(A, g, t, S) {
        const tg = (S.tgs || []).slice().sort((a, b) => a.x - b.x);
        if (!tg.length || !FX.ribbon) return;
        const times = [...new Set(S.strikes.map(s => s.t))];
        times.forEach((ht, k) => {
          const u = (t - (ht - 0.16)) / 0.16;
          if (u <= 0 || u > 2.4) return;
          const row = k % 2 ? tg.slice().reverse() : tg, x0 = row[0].x - (k % 2 ? -1 : 1) * 140, x1 = row[row.length - 1].x + (k % 2 ? -1 : 1) * 140;
          const pts = [];
          for (let i = 0; i <= 24; i++) {
            const s = i / 24, x = x0 + (x1 - x0) * s, y = tg.reduce((a, e) => a + e.y, 0) / tg.length - 10 + Math.sin(s * Math.PI) * -40 + (k % 2 ? 20 : 0);
            pts.push({ x, y });
          }
          const fade = u > 1 ? 1 - (u - 1) / 1.4 : 1;
          lighter(g, () => FX.ribbon(g, pts, Math.min(1, u), 30, k % 2 ? ANGRY : S.col, 0.75 * fade));
          if (u < 1.15) { const q = pts[Math.min(24, Math.round(Math.min(1, u) * 24))]; mitt(g, q.x, q.y, 58, (k % 2 ? -1 : 1) * Math.PI / 2, 0.95, k % 2 === 1); }
        });
      },
      hit(A, S, I) {
        const back = I.k >= (S.tgs || []).length;
        FX.preset('punch', I.x, I.y, { color: back ? ANGRY : S.col, angle: back ? Math.PI : 0, power: 0.45, target: I.e, r: I.e.r });
        FX.dust(I.x, gY(I.e), 2, { r: I.e.r, size: I.e.r * 1.3, v: 160, angle: back ? Math.PI : 0 });
      },
    },
    // 還給你: she pays for it first (her own bar flares), then three palms from alternating sides, the last one hardest
    miMaul: {
      start(A, S) {
        const h = G.hero;
        FX.ring(h.x, h.y - HERO_R * 0.2, 20, 150, { color: ANGRY, dur: 0.35 });
        FX.glow(h.x, h.y - HERO_R * 0.2, 180, ANGRY, 0.3);
      },
      draw(A, g, t, S) {
        for (const s of S.strikes) {
          const u = (t - (s.t - 0.12)) / 0.12;
          if (u <= 0 || u > 1.6) continue;
          const e = s.e, side = s.i % 2 ? 1 : -1, last = s.i === S.n - 1, k = Math.min(1, u);
          const x = e.x + side * e.r * 1.6 * (1 - k), y = e.y - e.r * 0.25 - (last ? 60 * (1 - k) : 0);
          const a = u > 1 ? 1 - (u - 1) / 0.6 : 1;
          mitt(g, x, y, e.r * (last ? 1.25 : 0.95), last ? Math.PI : side * Math.PI / 2, a, side > 0);
        }
      },
      hit(A, S, I) {
        if (I.last) {
          FX.impact(I.x, I.y, { power: 0.95, angle: Math.PI / 2, color: ANGRY, target: I.e, frame: true, debris: '#b9a58a' });
          FX.ring(I.x, gY(I.e), 30, 300, { color: ANGRY, dur: 0.45, sq: 0.32 });
          FX.dust(I.x, gY(I.e), 4, { r: I.e.r * 1.4, size: I.e.r * 1.8, v: 180 });
        } else FX.preset('punch', I.x, I.y, { color: S.col, angle: I.k % 2 ? Math.PI : 0, power: 0.5 + 0.08 * I.k, target: I.e, r: I.e.r });
      },
    },
    // 晚安: night comes down, a few stars, a giant mitt's shadow covers it, one pat that shakes the ground
    miNight: {
      draw(A, g, t, S) {
        const cut = A.anim.cut || 0.8, e = S.main;
        if (t < cut || !e) return;
        const ht = A.anim.hit[0], fade = clamp01((A.dur - t) / 0.35), u = clamp01((t - cut) / (ht - cut));
        lighter(g, () => {
          for (let i = 0; i < 9; i++) {
            const x = ARENA.l + ((i * 137) % 100) / 100 * (ARENA.r - ARENA.l), y = ARENA.t + ((i * 61) % 40) / 100 * (ARENA.b - ARENA.t);
            g.globalAlpha = fade * (0.35 + 0.35 * Math.sin(t * 9 + i * 2.1)); g.fillStyle = '#fff1cf';
            g.beginPath(); g.arc(x, y, 2 + (i % 3), 0, TAU); g.fill();
          }
        });
        if (t < ht + 0.05) {
          const s = e.r * (3.2 - 1.6 * u * u);
          g.globalAlpha = 1;
          g.beginPath(); g.ellipse(e.x, gY(e), e.r * (0.6 + 1.2 * u), e.r * (0.18 + 0.32 * u), 0, 0, TAU); g.fillStyle = 'rgba(0,0,0,' + (0.2 + 0.35 * u) + ')'; g.fill();
          mitt(g, e.x, e.y - e.r * (2.6 - 2.3 * u * u), s, Math.PI, 0.35 + 0.65 * u, false);
        } else if (t < ht + 0.4) mitt(g, e.x, e.y - e.r * 0.3, e.r * 1.6, Math.PI, 1 - clamp01((t - ht - 0.15) / 0.25), false);
      },
      hit(A, S, I) {
        FX.impact(I.x, I.y, { power: 1, angle: Math.PI / 2, color: S.col, target: I.e, frame: true, debris: '#b9a58a' });
        FX.ring(I.x, gY(I.e), 40, 420, { color: S.col, dur: 0.55, sq: 0.3 });
        FX.chips(I.x, gY(I.e), 14, '#a89478', { angle: -Math.PI / 2, spread: 2.6, v: 640, size: 14 });
        if (FX.decal) FX.decal('crack', I.e.x, gY(I.e), { r: 170, color: S.col, life: 1.4, n: 6, w: 9 });
      },
    },
  };

  // ---- the panel: her own small pictures (FX's screen layer, over the engine's status bar) -----------------------
  function lock(g, x, y) {                          // calm: a small padlock on the grey energy bar (no words)
    g.lineWidth = 2.5; g.strokeStyle = '#d9d2c4';
    g.beginPath(); g.arc(x, y - 4, 4.5, Math.PI, 0); g.stroke();
    rrPath(g, x - 7, y - 4, 14, 11, 3); g.fillStyle = '#d9d2c4'; g.fill();
    g.fillStyle = '#3a3f46'; g.fillRect(x - 1, y - 1, 2, 4);
  }
  function ultMark(g, x, y, col) {                  // "only her ultimate calms her now"
    g.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 9, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(14,16,20,0.9)'; g.stroke();
  }
  function rowOverlay(g, m, R, now, dim) {
    const cy = R.y + R.h / 2, k = m.ks, full = m.en >= (typeof ENERGY_MAX !== 'undefined' ? ENERGY_MAX : 100);
    const ex = R.x + 76, ey = cy + 16, ew = R.w - 88;
    g.globalAlpha = dim;
    if (k.angry) {
      const pl = slowPulse(now);
      rrPath(g, R.x - 1, R.y - 1, R.w + 2, R.h + 2, 15); g.lineWidth = 3 + pl; g.strokeStyle = ANGRY; g.globalAlpha = dim * (0.45 + 0.45 * pl); g.stroke();
      g.globalAlpha = dim;
      if (!full && m.en > 0) { rrPath(g, ex, ey, Math.max(10, ew * m.en / 100), 10, 5); g.fillStyle = m.enFlash > 0 ? '#ffc896' : ANGRY; g.fill(); }
      if (k.lock && !k.lock.dead && m.hp >= m.maxHp && typeof btAvatar === 'function') {   // full hp yet angry: who did it, and the way out
        const F = typeof FONT !== 'undefined' ? FONT : 'sans-serif';
        g.font = '700 24px ' + F; const nw = g.measureText(m.name).width;
        g.font = '700 22px ' + F; const tw = g.measureText('生氣').width;
        btAvatar(k.lock.P, R.x + 76 + nw + 6 + tw + 10 + 16, cy - 22, 12, false);
        ultMark(g, ex + ew - 8, ey + 5, GOLD);
      }
    } else if (!full) lock(g, ex + ew - 12, ey + 5);
    if (T(m).m2 && k.face && !m.dead) {             // 一秒變臉 ready: the dot glows
      const a = -Math.PI * 0.75, x = R.x + 38 + Math.cos(a) * 33, y = cy + Math.sin(a) * 33;
      g.globalAlpha = dim * (0.4 + 0.4 * slowPulse(now * 2)); g.lineWidth = 2; g.strokeStyle = GOLD;
      g.beginPath(); g.arc(x, y, 10, 0, TAU); g.stroke();
    }
    g.globalAlpha = 1;
  }
  function reticle(g, e, now) {                     // 不准補我: the one her refused heals will hit
    const r = e.r + 12, sp = now / 900;
    g.lineWidth = 3; g.strokeStyle = 'rgba(240,122,42,0.85)';
    for (let i = 0; i < 4; i++) { const a = sp + i * Math.PI / 2; g.beginPath(); g.arc(e.x, e.y, r, a - 0.22, a + 0.22); g.stroke(); }
    if (typeof btAvatar === 'function') { const me = DD.Battle.member(ID); if (me) btAvatar(me.P, e.x + r * 0.8, e.y + r * 0.8, 11, false); }
  }
  // 還給你 aimed: "預計 N" by the target (30, or more with 連你們的份)
  // where the aim pill goes: under the engine's 「目標」, pushed right if it would sit on the status bars
  function pillPos(e, w) {
    let x = e.x;
    const y = e.y + e.r * 1.08 + 96;
    if (typeof panelRow === 'function' && G.party.length) {
      const a = panelRow(0), b = panelRow(G.party.length - 1);
      const top = Math.min(a.y, b.y) - 8, bot = Math.max(a.y + a.h, b.y + b.h) + 8;
      const left = Math.min(a.x, b.x), right = Math.max(a.x + a.w, b.x + b.w) + 14;
      if (y + 19 > top && y - 19 < bot && x - w / 2 < right && x + w / 2 > left) x = right + w / 2;
    }
    return { x, y };
  }
  function aimPreview(g) {
    if (G.state !== 'aim' || G.ultArmed || typeof ptr === 'undefined' || !ptr || ptr.mode !== 'aim') return;
    const me = G.party[G.active];
    if (!isMe(me) || me.dead) return;
    const px = ptr.x - ptr.sx, py = ptr.y - ptr.sy, raw = Math.hypot(px, py);
    if (raw < PULL_MIN || typeof moveFor !== 'function' || moveFor(Math.min(raw, PULL_MAX)) !== me.P.s2 || me.hp <= MAUL_COST) return;
    const e = typeof enemyToward === 'function' ? enemyToward(-px / raw, -py / raw) : null;
    if (!e || e.dead) return;
    let palm = MAUL_COST;
    if (T(me).m6) for (const m of G.party) if (m !== me && !m.dead) palm += Math.min(DRAIN, Math.max(0, m.hp - 1));
    if (T(me).m6) palm = Math.round(palm * DRAIN_K / MAUL_HITS);
    const ex = typeof btStatus === 'function' ? btStatus(e, 'expose') : null;
    const plus = clamp01((typeof btNextShare === 'function' ? btNextShare(me, false) : 0) + (ex ? ex.v / 100 : 0) + (e.taken || 0) / 100);
    const weak = typeof btStatus === 'function' && btStatus(me, 'weak') ? 0.5 : 1;
    const sum = MAUL_HITS * Math.max(1, Math.round(palm * (me.dmgMul || 1) * (1 + plus) * weak));
    const label = '預計 ' + sum + (plus > 0.005 ? '　+' + Math.round(plus * 100) + '%' : '');
    g.font = '900 26px ' + (typeof FONT !== 'undefined' ? FONT : 'sans-serif');
    const w = g.measureText(label).width + 26, P = pillPos(e, w);
    rrPath(g, P.x - w / 2, P.y - 19, w, 38, 14); g.fillStyle = 'rgba(16,14,12,0.88)'; g.fill();
    g.lineWidth = 2; g.strokeStyle = GOLD; g.stroke();
    if (typeof text === 'function') text(label, P.x, P.y + 1, 26, GOLD, 'center', 900);
  }
  const QUIET = { hub: 1, intro: 1, jump: 1, story: 1 };
  function drawOverlay(g) {
    if (typeof G === 'undefined' || !G || !G.battle || QUIET[G.state] || typeof panelRow !== 'function') return;
    const now = performance.now(), dim = typeof partyDim !== 'undefined' ? partyDim : 1;
    G.party.forEach((m, i) => { if (isMe(m) && !m.dead) rowOverlay(g, m, panelRow(i), now, dim); });
    if (G.act) return;
    const me = DD.Battle.member(ID);
    if (me && !me.dead && T(me).m5 && G.state !== 'clear' && G.state !== 'over') { const e = fastest(DD.Battle); if (e) reticle(g, e, now); }
    aimPreview(g);
  }
  function overlayTick() {
    if (typeof G === 'undefined' || !G || !G.battle || QUIET[G.state]) return;
    if (!G.party || !G.party.some(isMe)) return;
    FX.draw(drawOverlay, 1e-4, { layer: 'screen' });   // one frame; added again on the next update
  }
  function registerFx() {
    if (!fxOn()) return;
    if (typeof FX.defAct === 'function') for (const k in ACTS) FX.defAct(k, ACTS[k]);
    if (FX.sfxStyle) Object.assign(FX.sfxStyle, { miPat: 'punch', miSweep: 'whoosh', miMaul: 'punch', miNight: 'hit_heavy' });
    if (Array.isArray(FX.onUpdate) && typeof FX.draw === 'function') FX.onUpdate.push(overlayTick);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registerFx); else setTimeout(registerFx, 0);

  // ---- the kit ---------------------------------------------------------------------------------------------------
  DD.kits.mi = {
    id: ID, name: '蜜姊', glyph: '蜜', color: COL, ears: 'bear', spd: 6.0, hp: 50,
    passive: { name: '別碰我的人', desc: '平靜時，敵人每出手一次，她回敬 4。掉血就生氣，補滿或放完大招就平靜；只有生氣時她才集能量' },
    basic: { name: '拍拍', color: '#ffd2a6', area: 'single', anim: 'miPat', dmg: PAT, en: 25, desc: '打一隻 9' },
    s1: { name: '收拾乾淨', color: '#ffb36b', area: 'all', anim: 'miSweep', dmg: SWEEP, side: SWEEP, en: 30, desc: '每隻敵人各 6；生氣時打兩輪',
      start(A) { A.angry = !!A.member.ks.angry; },  // decided as it starts
      strikes(A) {
        const hits = A.angry ? A.anim.hit : A.anim.hit.slice(0, 1);
        return hits.flatMap(t => A.tg.map(q => ({ t, e: q.e, dmg: SWEEP })));
      } },
    s2: { name: '還給你', color: '#ff9a7a', area: 'single', anim: 'miMaul', dmg: MAUL_COST, en: 35, desc: '扣自己 10 血，撲上去連拍三掌，共 30（血 10 以下不能用）',
      can(m) { return m.hp > MAUL_COST || '血不夠'; },
      start(A, B) {
        const me = A.member, calm = !me.ks.angry;
        let paid = B.cost(me, MAUL_COST);
        if (T(me).m6) {                             // 連你們的份: each teammate gives 3 (never knocked down by it)
          let drawn = 0;
          for (const m of B.living()) if (m !== me) drawn += B.cost(m, DRAIN);
          A.drained = drawn;
          A.palm = Math.round((paid + drawn) * DRAIN_K / MAUL_HITS);
        } else A.palm = paid;
        if (calm && me.ks.angry) B.energy(me, A.m.en || 0, { why: 'move' });   // the cost made her angry: this move's energy counts
      },
      dmgFn(A) { return A.palm || MAUL_COST; } },
    ult: { name: '晚安', mode: 'miNight', anim: 'miNight', color: '#ffb36b', dmg: NIGHT, desc: '按住一隻敵人，放開，一掌拍下 60',
      end(A, B) {
        const me = A.member;
        me.ks.lock = null;                          // 放完大招就平靜，血沒滿也一樣
        setAngry(me, false, B);
        if (T(me).m2) me.ks.face = true;            // 一秒變臉 is ready again
        if (fxOn()) FX.motes(G.hero.x, G.hero.y - HERO_R, 10, '#f3ead8', { r: 40, up: 0.6, life: 1.2 });
      } },
    entry: { name: '有我在', kind: 'taunt', v: GUARD, desc: '開戰後敵人第一次出手整串改打她，她回敬 12' },
    init(m) {
      m.ks.T = talents();
      m.ks.angry = false; m.ks.lock = null; m.ks.face = !!m.ks.T.m2; m.ks.faceMore = 0;
      m.ks.refuseHeal = !!m.ks.T.m5;               // for other kits: heals that pick a teammate should skip her
      m.ks.said = {};
    },
    on: {
      battleStart(c) { const k = c.self.ks; k.angry = false; k.lock = null; k.guard = 0; k.guardOn = null; k.said = {}; },
      energy(c) { if (c.member === c.self && !c.self.ks.angry) c.amount = 0; },   // calm: no energy at all
      dmgIn(c) { lastIn.target = c.target; lastIn.kind = c.kind; lastIn.enemy = c.enemy || null; },
      hurt(c, B) {
        const me = c.self;
        if (c.target === me) { loss(me, c.amount, c.source, c.enemy, B); return; }
        if (T(me).m4 && c.amount > 0 && c.target && !c.target.anchored && B.G.party.includes(c.target)) {   // 一根毛都不行
          me.ks.lock = c.target;
          setAngry(me, true, B);
        }
      },
      ko(c, B) {                                    // 一根毛都不行: a teammate knocked down counts too
        const me = c.self;
        if (c.side !== 'us' || !T(me).m4 || c.target === me || !B.G.party.includes(c.target)) return;
        me.ks.lock = c.target;
        setAngry(me, true, B);
      },
      heal(c, B) {
        const me = c.self;
        if (c.target !== me) return;
        if (T(me).m5) { refuse(me, c, B); return; }   // 不准補我
        if (me.hp >= me.maxHp) setAngry(me, false, B);
      },
      shield(c, B) {                                // 不准補我: her share of a new shield goes out as damage instead
        const me = c.self;
        if (!T(me).m5 || !(c.amount > 0)) return;
        const share = Math.round(c.amount / 3);
        if (share <= 0) return;
        B.G.shield = Math.max(0, B.G.shield - share);
        convert(me, share * 2, B);
      },
      entry(c) { if (c.member === c.self) c.self.ks.guard = Math.round(GUARD * (c.mult || 1)); },
      enemyAct(c) {
        const k = c.self.ks;
        k.calmAtAct = !k.angry;                     // what counts is how she was before it struck
        if (k.guard > 0 && !k.guardOn) k.guardOn = c.enemy;
      },
      enemyActEnd(c, B) {
        const me = c.self, k = me.ks, e = c.enemy;
        const v = k.guardOn === e && k.guard > 0 ? k.guard : k.calmAtAct ? REVENGE : 0;
        if (k.guardOn === e) { k.guard = 0; k.guardOn = null; }
        k.calmAtAct = false;
        if (!v || !e || e.dead) return;
        B.hit(e, v, { src: me, auto: true });       // 回敬 (or 有我在's one, which takes its place)
        sfx('punch');
        if (fxOn()) { FX.preset('punch', e.x, e.y - e.r * 0.2, { color: COL, power: v > REVENGE ? 0.6 : 0.4, target: e, r: e.r }); mittFx(e, COL, 0.4, v > REVENGE ? 1.2 : 0.9); }
      },
      moveEnd(c, B) {
        const me = c.self, A = c.A;
        if (!A) return;
        if (c.member === me) {                      // 一秒變臉: the second of her two moves gets it too
          if (A.kind === 'move' && me.ks.faceMore > 0) { me.ks.faceMore--; B.addNext(me, FACE_PCT, '一秒變臉'); }
          return;
        }
        const e = A.target;                         // 護短: calm, a teammate's move (ultimates too): she follows up on its main target
        if (!T(me).m1 || me.ks.angry || !e || e.dead || !B.G.party.includes(c.member)) return;
        B.hit(e, GUARD_MIN, { src: me, auto: true });
        if (fxOn()) { FX.preset('punch', e.x, e.y - e.r * 0.2, { color: COL, power: 0.35, target: e, r: e.r }); mittFx(e, COL, 0.35, 0.8); }
      },
      turn(c, B) { if (c.member === c.self && !c.self.ks.hint && once('mi')) { c.self.ks.hint = true; B.banner('蜜姊平靜時不集能量', '掉血才開始集'); } },
    },
    ui: {
      tag(m) { return m.ks.angry ? { text: '生氣', color: mixHex(ANGRY, ANGRY_HI, slowPulse(performance.now())) } : { text: '平靜', color: CALM }; },
      energyLock(m) { return !m.ks.angry && m.en < (typeof ENERGY_MAX !== 'undefined' ? ENERGY_MAX : 100); },   // full stays gold
      ring(m) { return T(m).m2 ? { n: m.ks.face ? 1 : 0, max: 1, color: GOLD } : null; },
    },
  };
})();
