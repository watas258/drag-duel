'use strict';
// ---- K1：阿拾（主角）的完整戰鬥 kit ------------------------------------------------------------------------------
// 設計稿 docs/drag-duel/角色/阿拾.md v4；格式 _notes/kit_api.md。整份包在一個函式裡，外面只多出：
//   DD.kits.ashi、DD.ultModes.ashiPour（不管了：按住一秒）、DD.data.anims 的 ashiSwing／ashiBrace／ashiChase／ashiPour。
// 特效走 F 的 FX（有才用）。kit 檔比 FX 早載入，所以等 DOMContentLoaded 才登記招式演出和面板上的小圖。
// 沒有 FX 時照 anim.fx 借舊的畫法，戰鬥本身不受影響。
(function () {
  const ID = 'ashi';
  const COL = '#7FA7B8', HEART = '#ff8fb0', HEART_HI = '#ffd6e2', HELMET = '#F2C14E', INK = '#1d1a17';
  const LINES = [0.75, 0.5, 0.25];                 // 追打：敵人的血每低過一條線，再追一下
  const CHASE_FIRST = 9, CHASE_MORE = 6;
  const BRACE_N = 2, BRACE_DMG = 6;                // 硬接：之後我方沒閃開，他回打 6，最多 2 次
  const HOLD_CUT = -0.2, HOLD_REGEN = 3, HOLD_CAP = 15;   // 撐住：全隊少痛 20%；敵人出手有人掉血，他回 3（每波最多 15）
  const BEAT_DMG = 0.6, BEAT_DMG_MAX = 0.48, BEAT_SPD = 0.3, BEAT_SPD_MAX = 0.24;   // 心跳：每少 1% 血 +0.6% 傷害、+0.3% 跑條
  const BITE_MAX = 6;                              // 咬牙：每招最多回 6
  const BITE_AUTO = true;                          // 咬牙也算自動打出去的傷害（硬接回打、蜜姊回敬…），一下算一次
  const BITE_OFF = { 'p-1': true, 'p-2': true };   // 序章：出門前晴哥打了那一針，咬牙才亮
  const POUR_BASE = 16, POUR_K = 0.4, POUR_TEAM = 0.2, POUR_SLIDE = 110;   // 不管了
  const TAU = Math.PI * 2;

  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const pctOf = m => m.hp / Math.max(1, m.maxHp);
  const lostOf = m => clamp01(1 - pctOf(m));
  const beatDmg = m => Math.min(BEAT_DMG_MAX, lostOf(m) * BEAT_DMG);
  const beatSpd = m => Math.min(BEAT_SPD_MAX, lostOf(m) * BEAT_SPD);
  const fxOn = () => typeof FX !== 'undefined' && !!FX && typeof FX.preset === 'function';
  const sfx = n => { try { DD.sfx(n); } catch (e) { /* no sound library */ } };
  const gY = e => e.y + e.r * 0.92;
  function season() {
    try { const c = DD.Profile && DD.Profile.char ? DD.Profile.char(ID) : null; return c && c.season != null ? +c.season : 1; }
    catch (e) { return 1; }
  }
  function nodeOf(B) { const g = B && B.G; return (g && g.run && g.run.node) || null; }
  const biteLit = B => { const N = nodeOf(B); return season() >= 1 && !(N && BITE_OFF[N.id]); };
  function once(key) {                             // a hint shown the first time only (kept across visits)
    try { const k = 'dragduel.hint.' + key; if (localStorage.getItem(k)) return false; localStorage.setItem(k, '1'); return true; }
    catch (e) { return false; }
  }
  // the heartbeat: a lub-dub, faster as he gets hurt (0..1)
  function beat(m, now) {
    const f = 1.0 + 1.7 * Math.min(1, lostOf(m) / 0.8), ph = ((now / 1000) * f) % 1;
    if (ph < 0.12) return Math.sin(ph / 0.12 * Math.PI);
    if (ph > 0.2 && ph < 0.3) return 0.55 * Math.sin((ph - 0.2) / 0.1 * Math.PI);
    return 0;
  }
  function mixHex(a, b, k) {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), C = p(b);
    return '#' + A.map((v, i) => Math.round(v + (C[i] - v) * clamp01(k)).toString(16).padStart(2, '0')).join('');
  }

  // ---- 咬牙 (season one): anyone at half hp or less heals a little from the damage they deal ----------------------
  function biteShare(hp, maxHp) {
    const half = maxHp * 0.5;
    if (!(hp > 0) || hp > half) return 0;
    return 0.1 + 0.15 * clamp01(1 - (hp - 1) / Math.max(1, half - 1));   // 10% at half, 25% at 1 hp
  }
  function bite(self, who, dealt, hpAt, B) {
    if (!self.ks.bite || !who || who.dead || who.anchored || who.guest || !(dealt > 0)) return 0;
    if (!B.G.party.includes(who)) return 0;
    const s = biteShare(hpAt, who.maxHp);
    if (!s) return 0;
    const n = Math.min(BITE_MAX, Math.max(1, Math.round(dealt * s)));
    const got = B.heal(who, n, { from: self, tag: '咬牙' });
    if (got > 0) biteFx(self, who);
    return got;
  }
  // the anchor strip (or his own bar) sends a thin pink light to whoever it helped
  function biteFx(self, who) {
    if (!fxOn() || typeof panelRow !== 'function') return;
    const P = DD.Battle.G.party, i = P.indexOf(who);
    if (i < 0) return;
    const R = panelRow(i), to = { x: R.x + 38, y: R.y + R.h / 2 };
    let from = null;
    if (self.anchored) { const A = typeof btAnchorRect === 'function' ? btAnchorRect() : null; if (A) from = { x: A.x + 24, y: A.y + A.h / 2 }; }
    else { const j = P.indexOf(self); if (j >= 0 && j !== i) { const Q = panelRow(j); from = { x: Q.x + 38, y: Q.y + Q.h / 2 }; } }
    FX.draw((g, u) => {
      if (from) {
        const cx = Math.max(from.x, to.x) + R.w * 0.55, cy = (from.y + to.y) / 2, pts = [];
        for (let k = 0; k <= 16; k++) {
          const s = k / 16, a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, c = s * s;
          pts.push({ x: a * from.x + b * cx + c * to.x, y: a * from.y + b * cy + c * to.y });
        }
        g.globalCompositeOperation = 'lighter';
        if (FX.ribbon) FX.ribbon(g, pts, Math.min(1, u * 2.2), 6, HEART, 0.9 * (1 - clamp01((u - 0.55) / 0.45)));
        g.globalCompositeOperation = 'source-over';
      }
      const k = clamp01((u - (from ? 0.35 : 0)) / 0.3), a = 1 - clamp01((u - 0.6) / 0.4);
      if (k > 0) heartPath(g, to.x + 22, to.y - 26 - 10 * u, 7 + 5 * k, HEART, a);
    }, 0.7, { layer: 'screen' });
  }
  function heartPath(g, x, y, r, color, a) {
    g.save(); g.globalAlpha *= a;
    g.beginPath(); g.moveTo(x, y + r * 0.9);
    g.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.35);
    g.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9);
    g.closePath(); g.fillStyle = color; g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(20,10,14,0.55)'; g.stroke();
    g.restore();
  }

  // ---- 不管了: press and hold a second, let go; sliding away calls it off -------------------------------------------
  function pourHit(me, e, base) {                  // what one enemy would take (the preview; the real blow goes through the engine)
    const st = (u, k) => (typeof btStatus === 'function' ? btStatus(u, k) : null);
    const ex = st(e, 'expose'), step = typeof COUNTER_STEP !== 'undefined' ? COUNTER_STEP : 0.3;
    const plus = clamp01((me.dodgeN || 0) * step + (ex ? ex.v / 100 : 0) + (e.taken || 0) / 100);
    let n = Math.max(1, Math.round(base * (me.dmgMul || 1) * (1 + plus) * (st(me, 'weak') ? 0.5 : 1)));
    if (e.shield > 0) n = Math.max(0, n - e.shield);
    return n;
  }
  DD.ultModes = DD.ultModes || {};
  DD.ultModes.ashiPour = {
    start(u, p) { u.need = (u.U && u.U.hold) || 1; u.sx = p.x; u.sy = p.y; u.off = false; },
    move(u, p) { u.x = p.x; u.y = p.y; if (Math.hypot(p.x - u.sx, p.y - u.sy) > POUR_SLIDE) u.off = true; },
    end: (u, up) => !!up && !u.off && u.t >= (u.need || 1),
    lost: () => false,                             // the finger is gone: nothing poured
    targets: () => DD.Battle.row(),
    draw(u, g) { pourDraw(u, g || ctx); },
  };
  function pourDraw(u, g) {
    const B = DD.Battle, me = B.front();
    if (!me) return;
    const now = performance.now(), p = clamp01(u.t / (u.need || 1)), ready = p >= 1 && !u.off, bt = beat(me, now);
    const Wd = typeof W !== 'undefined' ? W : 720, Hd = typeof H !== 'undefined' ? H : 1280;
    g.save();
    g.fillStyle = 'rgba(14,6,10,' + (0.14 + 0.24 * p) + ')'; g.fillRect(-40, -40, Wd + 80, Hd + 80);
    const r = 66 + 7 * bt;
    g.lineWidth = 12; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(u.x, u.y, r, 0, TAU); g.stroke();
    g.lineCap = 'round'; g.strokeStyle = u.off ? 'rgba(243,234,216,0.35)' : ready ? HELMET : HEART;
    g.beginPath(); g.arc(u.x, u.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * p); g.stroke(); g.lineCap = 'butt';
    heartPath(g, u.x, u.y + 4, 16 + 7 * bt, u.off ? '#8a7f86' : ready ? HELMET : HEART, 0.95);
    const say = u.off ? '滑開了　放開重來' : ready ? '放開！' : '按住…';
    if (typeof outlined === 'function') outlined(say, u.x, u.y - r - 34, 34, u.off ? '#c9c1ad' : ready ? HELMET : '#f3ead8');
    if (!u.off) {                                  // what it will do: every enemy, every teammate
      const poured = Math.max(0, me.hp - 1), base = POUR_BASE + Math.round(poured * POUR_K);
      for (const e of B.row()) {
        const n = pourHit(me, e, base), down = n >= e.hp;
        if (typeof outlined === 'function') {
          outlined('-' + n, e.x, e.y + 6, 40, down ? HELMET : '#ffe3ea');
          if (down) outlined('會倒', e.x, e.y + 44, 24, HELMET);
        }
      }
      if (typeof panelRow === 'function' && typeof outlined === 'function') B.party().forEach((m, i) => {
        if (m.dead) return;
        const R = panelRow(i), y = R.y + R.h / 2;
        const t = m === me ? '剩 1' : '-' + Math.min(Math.round(poured * POUR_TEAM), Math.max(0, m.hp - 1));
        outlined(t, R.x + R.w + 14, y, 26, m === me ? HEART : '#ffb3c4', 'left');
      });
    }
    g.restore();
  }

  // ---- the attack scenes: timing (the engine) and drawing (FX, registered once the page has loaded) ----------------
  Object.assign(DD.data.anims, {
    ashiSwing: { dur: 0.95, hit: [0.46], lunge: 0.6, peak: 0.42, fx: 'dash' },
    ashiBrace: { dur: 1.05, hit: [0.52], lunge: 0.48, peak: 0.44, big: true, fx: 'slam' },
    ashiChase: { dur: 1.2, hit: [0.4, 0.55, 0.7, 0.86], lunge: 0.58, peak: 0.36, fx: 'dash' },
    ashiPour: { dur: 2.0, hit: [1.12], step: 0.13, cut: 0.8, big: true, fx: 'chain' },
  });
  function lp() {
    const h = G.hero, lg = typeof heroLunge === 'function' ? heroLunge() : null;
    return lg ? { x: h.x + lg.dx, y: h.y + lg.dy, s: lg.s } : { x: h.x, y: h.y, s: 1 };
  }
  function lighter(g, fn) { g.save(); g.globalCompositeOperation = 'lighter'; fn(); g.restore(); }
  function ecg(d) {                                // a heartbeat trace: small dip, the spike up, the dip after
    return -Math.exp(-(d / 0.17) * (d / 0.17)) + 0.38 * Math.exp(-((d - 0.42) / 0.18) * ((d - 0.42) / 0.18)) + 0.12 * Math.exp(-((d + 0.5) / 0.2) * ((d + 0.5) / 0.2));
  }
  const ACTS = {
    // 亂揮: two wild swings cross in front of it, then a clumsy, honest punch; rain flies off the raincoat
    ashiSwing: {
      start(A, S) { if (S.main) FX.preset('charge', S.from.x, S.from.y, { color: S.col, dur: 0.18, r: 34, n: 8, release: false }); },
      draw(A, g, t, S) {
        const e = S.main;
        if (!e) return;
        const ht = A.anim.hit[0];
        for (let k = 0; k < 2; k++) {
          const t0 = ht - 0.22 + k * 0.09, u = (t - t0) / 0.12;
          if (u <= 0 || u > 1.7) continue;
          const a = S.ang + Math.PI / 2 + (k ? 0.75 : -0.75), r = e.r * 1.25;
          const cx = e.x - Math.cos(S.ang) * e.r * 0.35, cy = e.y - e.r * 0.2 - Math.sin(S.ang) * e.r * 0.35;
          const fade = u > 1 ? 1 - (u - 1) / 0.7 : 1;
          lighter(g, () => FX.blade(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx - Math.cos(a) * r, cy - Math.sin(a) * r, 15, k ? S.hot : S.col, 0.85 * fade, Math.min(1, u), 0.6));
        }
      },
      hit(A, S, I) {
        FX.preset('punch', I.x, I.y, { color: S.col, angle: I.ang, power: 0.55, target: I.e, r: I.e.r });
        if (FX.arc) FX.arc(I.x, I.y, { angle: I.ang + 0.9, r: I.e.r * 1.1, color: S.hot, dur: 0.22 });
        FX.sparks(I.x, I.y, 10, '#e8f4ff', { angle: I.ang, spread: 1.7, v: 560, life: 0.35 });
      },
    },
    // 硬接: he squares up behind a guard of light, goes in shoulder first, the ground takes it
    ashiBrace: {
      start(A, S) { const h = G.hero; FX.preset('block', h.x, h.y - HERO_R * 0.4, { color: HELMET, angle: S.ang, r: HERO_R, power: 0.5 }); },
      draw(A, g, t, S) {
        const e = S.main;
        if (!e || t > A.anim.hit[0] + 0.05) return;
        const p = lp(), k = clamp01(t / 0.18), a = S.ang, r = HERO_R * 1.05 * p.s;
        const cx = p.x + Math.cos(a) * r * 0.55, cy = p.y + Math.sin(a) * r * 0.55;
        lighter(g, () => {
          for (let j = 0; j < 2; j++) {
            g.globalAlpha = (j ? 0.95 : 0.5) * k; g.lineWidth = j ? 5 : 18; g.strokeStyle = j ? '#fff3d6' : HELMET; g.lineCap = 'round';
            g.beginPath(); g.arc(cx, cy, r, a - 0.95, a + 0.95); g.stroke();
          }
        });
      },
      hit(A, S, I) {
        FX.impact(I.x, I.y, { power: 0.8, angle: I.ang, color: HELMET, target: I.e, debris: '#b9a58a' });
        FX.ring(I.x, gY(I.e), 24, 230, { color: HELMET, dur: 0.4, sq: 0.34 });
        FX.dust(I.x, gY(I.e), 3, { r: I.e.r, size: I.e.r * 1.6, v: 140, angle: I.ang });
      },
    },
    // 追打: he does not stop; every blow snaps in from the other side, the last one lands hardest
    ashiChase: {
      start(A, S) {
        if (!S.main) return;
        FX.speedLines({ mode: 'linear', angle: S.ang, x: S.main.x, y: S.main.y, a: 0.3, dur: 0.5, delay: 0.1, color: S.hot });
        FX.trail(() => { if (G.act !== A || A.t > A.dur - 0.25) return null; const p = lp(); return { x: p.x, y: p.y }; }, { width: 70, color: S.col, life: 0.16, a: 0.6 });
      },
      draw(A, g, t, S) {
        for (const s of S.strikes) {
          const u = (t - (s.t - 0.1)) / 0.1;
          if (u <= 0 || u > 1.5) continue;
          const e = s.e, a = S.ang + (s.i % 2 ? 0.6 : -0.6), L = e.r * 1.5, x1 = e.x, y1 = e.y - e.r * 0.15;
          lighter(g, () => FX.blade(g, x1 - Math.cos(a) * L, y1 - Math.sin(a) * L, x1, y1, 12 + s.i * 3, s.i % 2 ? S.hot : S.col, (u > 1 ? 1 - (u - 1) / 0.5 : 1) * 0.9, Math.min(1, u), 0.6));
        }
      },
      hit(A, S, I) {
        if (I.last && S.n > 1) {
          FX.impact(I.x, I.y, { power: 0.62 + 0.08 * S.n, angle: I.ang, color: S.col, target: I.e, frame: S.n >= 4, debris: '#b9a58a' });
          FX.ring(I.x, I.y, 20, 160 + 30 * S.n, { color: S.hot, dur: 0.35 });
        } else FX.preset('punch', I.x, I.y, { color: S.col, angle: I.ang + (I.k % 2 ? 0.4 : -0.4), power: 0.42 + 0.07 * I.k, target: I.e, r: I.e.r });
      },
    },
    // 不管了: the second hand jumps once under him, his blood goes out of him as a wave, a heartbeat kicks under each of them
    ashiPour: {
      start(A, S) { const h = G.hero; if (FX.decal) FX.decal('dial', h.x, h.y + HERO_R * 0.85, { r: HERO_R * 2.2, color: HEART, life: 2.0, delay: 0.6 }); },
      draw(A, g, t, S) {
        const cut = A.anim.cut || 0.8;
        if (t < cut) return;
        const h = G.hero, tg = (A.list && A.list.length ? A.list : S.tgs) || [], fade = clamp01((A.dur - t) / 0.35), u = t - cut;
        const wp = clamp01(u / 0.3);
        if (wp < 1) lighter(g, () => {
          g.globalAlpha = (1 - wp) * 0.8; g.lineWidth = 18 * (1 - wp) + 4; g.strokeStyle = HEART;
          g.beginPath(); g.ellipse(h.x, h.y - HERO_R * 0.3, 40 + wp * 720, (40 + wp * 720) * 0.42, 0, 0, TAU); g.stroke();
        });
        if (!tg.length || !FX.ribbon) return;
        const y0 = tg.reduce((s, e) => s + e.y, 0) / tg.length + 34, x0 = ARENA.l - 30, x1 = ARENA.r + 30, pts = [];
        const hit0 = A.anim.hit[0], step = A.anim.step || 0;
        for (let i = 0; i <= 72; i++) {
          const x = x0 + (x1 - x0) * i / 72;
          let y = y0;
          tg.forEach((e, j) => {
            const d = (x - e.x) / (e.r * 0.9);
            if (Math.abs(d) > 1.8) return;
            const ts = hit0 + j * step, k = clamp01((t - ts + 0.06) / 0.08) * (1 - 0.7 * clamp01((t - ts - 0.15) / 0.5));
            y += ecg(d) * e.r * 1.15 * k;
          });
          pts.push({ x, y });
        }
        lighter(g, () => FX.ribbon(g, pts, clamp01(u / 0.28), 9, HEART, 0.85 * fade));
      },
      hit(A, S, I) {
        FX.impact(I.x, I.y, { power: I.last ? 0.98 : 0.82, angle: -Math.PI / 2, color: HEART, target: I.e, spread: 2.6 });
        FX.sparks(I.x, I.y, 14, HEART, { angle: -Math.PI / 2, spread: 2.4, v: 620, life: 0.5, grav: 900 });
        FX.dust(I.x, gY(I.e), 3, { r: I.e.r, size: I.e.r * 1.6, v: 120 });
      },
    },
  };

  // ---- the panel: his own small pictures (drawn by FX's screen layer, over the engine's status bar) -----------------
  function rrPath(g, x, y, w, h, r) {
    r = Math.min(r, h / 2, w / 2);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function fist(g, x, y, s) {                     // a small fist: 硬接 still has this many answers left
    g.save(); g.translate(x, y); g.scale(s, s);
    rrPath(g, -7, -6, 14, 12, 4); g.fillStyle = HELMET; g.fill(); g.lineWidth = 2; g.strokeStyle = INK; g.stroke();
    g.beginPath(); for (const k of [-2.5, 1.5]) { g.moveTo(k, -6); g.lineTo(k, -1); } g.moveTo(-7, 1); g.lineTo(-2, 2); g.stroke();
    g.restore();
  }
  function rowOverlay(g, m, R, now, dim) {
    const cy = R.y + R.h / 2, ax = R.x + 38, ay = cy, bt = beat(m, now);
    g.globalAlpha = dim;
    if (pctOf(m) <= 0.3 && !(m.hpFlash > 0)) {    // low hp is him getting stronger, not a warning: his bar beats pink
      const w = R.w - 132, v = Math.max(12, w * pctOf(m));
      rrPath(g, R.x + 76, cy - 4, v, 12, 6); g.fillStyle = mixHex(HEART, HEART_HI, bt); g.fill();
    }
    for (let k = 0; k < (m.ks.brace || 0); k++) { const a = -Math.PI * 0.75 + k * 0.42; fist(g, ax + Math.cos(a) * 33, ay + Math.sin(a) * 33, 0.95); }
    if (pctOf(m) < 0.999 && bt > 0.05) {          // the heart on the gold pill gives a small beat
      g.globalAlpha = dim * bt * 0.7; g.lineWidth = 2; g.strokeStyle = HEART;
      g.beginPath(); g.arc(R.x + 18, ay + 26, 9 + 9 * bt, 0, TAU); g.stroke();
    }
    if (m.ks.braceFx > 0) {                         // 硬接 just set: the two fists light up
      const k = m.ks.braceFx / 0.6;
      g.globalAlpha = dim * k; g.lineWidth = 3; g.strokeStyle = '#fff3d6';
      for (let j = 0; j < BRACE_N; j++) { const a = -Math.PI * 0.75 + j * 0.42; g.beginPath(); g.arc(ax + Math.cos(a) * 33, ay + Math.sin(a) * 33, 9 + 10 * (1 - k), 0, TAU); g.stroke(); }
    }
    g.globalAlpha = 1;
  }
  // 追打 aimed: how many blows (×1–×4), what it should come to, and the gold +N% (only while aiming)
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
    const G0 = G;
    if (G0.state !== 'aim' || G0.ultArmed || typeof ptr === 'undefined' || !ptr || ptr.mode !== 'aim') return;
    const me = G0.party[G0.active];
    if (!me || me.id !== ID || me.dead) return;
    const px = ptr.x - ptr.sx, py = ptr.y - ptr.sy, raw = Math.hypot(px, py);
    if (raw < PULL_MIN || typeof moveFor !== 'function' || moveFor(Math.min(raw, PULL_MAX)) !== me.P.s2) return;
    const e = typeof enemyToward === 'function' ? enemyToward(-px / raw, -py / raw) : null;
    if (!e || e.dead) return;
    const n = chaseCount(e), ex = typeof btStatus === 'function' ? btStatus(e, 'expose') : null;
    const share = (typeof btNextShare === 'function' ? btNextShare(me, false) : 0) + beatDmg(me) + (ex ? ex.v / 100 : 0) + (e.taken || 0) / 100;
    const plus = clamp01(share), weak = typeof btStatus === 'function' && btStatus(me, 'weak') ? 0.5 : 1;
    let sum = 0;
    for (let j = 0; j < n; j++) sum += Math.max(1, Math.round((j ? CHASE_MORE : CHASE_FIRST) * (me.dmgMul || 1) * (1 + plus) * weak));
    const label = '×' + n + '　預計 ' + sum + (plus > 0.005 ? '　+' + Math.round(plus * 100) + '%' : '');
    g.font = '900 26px ' + (typeof FONT !== 'undefined' ? FONT : 'sans-serif');
    const w = g.measureText(label).width + 26, P = pillPos(e, w);
    rrPath(g, P.x - w / 2, P.y - 19, w, 38, 14); g.fillStyle = 'rgba(16,14,12,0.88)'; g.fill();
    g.lineWidth = 2; g.strokeStyle = '#F6D365'; g.stroke();
    if (typeof text === 'function') text(label, P.x, P.y + 1, 26, '#F6D365', 'center', 900);
  }
  function chaseCount(e) { const p = e.hp / e.maxHp; return 1 + LINES.filter(q => p < q).length; }
  const QUIET = { hub: 1, intro: 1, jump: 1, story: 1 };
  function drawOverlay(g) {
    if (typeof G === 'undefined' || !G || !G.battle || QUIET[G.state] || typeof panelRow !== 'function') return;
    const now = performance.now(), dim = typeof partyDim !== 'undefined' ? partyDim : 1;
    G.party.forEach((m, i) => { if (m.id === ID && !m.dead) rowOverlay(g, m, panelRow(i), now, dim); });
    if (!G.act) aimPreview(g);
  }
  let lastT = 0;
  function overlayTick() {
    if (typeof G === 'undefined' || !G || !G.battle || QUIET[G.state]) return;
    const me = G.party && G.party.find(m => m.id === ID);
    if (!me) return;
    const now = performance.now(), dt = Math.min(0.1, (now - (lastT || now)) / 1000); lastT = now;
    if (me.ks.braceFx > 0) me.ks.braceFx = Math.max(0, me.ks.braceFx - dt);
    FX.draw(drawOverlay, 1e-4, { layer: 'screen' });   // one frame; added again on the next update
  }
  function registerFx() {
    if (!fxOn()) return;
    if (typeof FX.defAct === 'function') for (const k in ACTS) FX.defAct(k, ACTS[k]);
    if (FX.sfxStyle) Object.assign(FX.sfxStyle, { ashiSwing: 'punch', ashiBrace: 'hit_heavy', ashiChase: 'punch', ashiPour: 'hit_heavy' });
    if (Array.isArray(FX.onUpdate) && typeof FX.draw === 'function') FX.onUpdate.push(overlayTick);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registerFx); else setTimeout(registerFx, 0);

  // ---- the kit ---------------------------------------------------------------------------------------------------
  DD.kits.ashi = {
    id: ID, name: '阿拾', glyph: '拾', color: COL, ears: 'ashi', spd: 5.4, hp: 50,
    passive: { name: '撐住', desc: '他出戰時全隊少痛 20%；敵人出手有人真的掉血，他回 3（每波最多 15）' },
    passive2: { name: '心跳', desc: '血越少，打越痛、跑越快；剩五分之一血到頂（傷害 +48%、跑條 +24%）' },
    basic: { name: '亂揮', color: '#cfe3ec', area: 'single', anim: 'ashiSwing', dmg: 9, en: 25, desc: '打一隻 9' },
    s1: { name: '硬接', color: HELMET, area: 'single', anim: 'ashiBrace', dmg: 6, en: 30,
      desc: '打 6；之後我方沒閃開，他回打 6，最多 2 次（到他下次出手為止）',
      end(A) { A.member.ks.brace = BRACE_N; A.member.ks.braceFx = 0.6; } },
    s2: { name: '追打', color: '#ff9f7f', area: 'single', anim: 'ashiChase', dmg: CHASE_FIRST, en: 35,
      desc: '先打一下 9；敵人的血每低過一條線（75%、50%、25%），再追一下 6',
      strikes(A) {                                 // decided once, as it starts; a target that drops loses the rest
        const e = A.target;
        if (!e) return [];
        return A.anim.hit.slice(0, chaseCount(e)).map((t, j) => ({ t, e, dmg: j ? CHASE_MORE : CHASE_FIRST }));
      } },
    ult: { name: '不管了', mode: 'ashiPour', hold: 1, anim: 'ashiPour', color: '#ff8fa3', dmg: POUR_BASE,
      desc: '按住一秒放開：血倒到剩 1，敵人全體各挨 16＋倒掉血量的四成；隊友各扣兩成（不會倒）',
      start(A, B) {
        const me = A.member, poured = Math.max(0, me.hp - 1);
        A.poured = poured; A.perFoe = POUR_BASE + Math.round(poured * POUR_K);
        if (poured > 0) { B.cost(me, poured, { silent: true }); B.popOn(me, '剩 1', HEART); }
        for (const m of B.living()) if (m !== me) B.cost(m, Math.round(poured * POUR_TEAM));
      },
      dmgFn(A) { return A.perFoe || POUR_BASE; } },
    entry: { name: '嚇醒', kind: 'advance', v: 0.35, desc: '開戰時，他的跑條往前推 35%' },
    anchor: { name: '咬牙', desc: '阿拾在後面守著：血在一半以下的人，打出的傷害會回一點血' },
    init(m, B) {
      const N = nodeOf(B);
      m.ks.bite = biteLit(B);
      m.ks.lite = !!(N && N.id === 'p-1') && !m.anchored;   // 序章第一場：只有點和追打（短拉也算追打），硬接和大招鎖住
      if (m.ks.lite) m.P = Object.assign({}, m.P, { s1: m.P.s2 });
    },
    barRate(m, k) { return k * (1 + beatSpd(m)); },
    on: {
      dmgIn(c) { c.mods.minus.push({ v: HOLD_CUT, tag: '撐住' }); },
      dmgOut(c) {                                  // 心跳 (his own damage, counters too; never the ultimate)
        if (c.member !== c.self || (c.A && c.A.kind === 'ult')) return;
        const v = beatDmg(c.self);
        if (v > 0.004) c.mods.plus.push({ v, tag: '心跳' });
      },
      energy(c) { if (c.member === c.self && c.self.ks.lite) c.amount = 0; },
      waveStart(c) { c.self.ks.held = 0; },
      turn(c) { if (c.member === c.self) c.self.ks.brace = 0; },
      enemyActEnd(c, B) {
        const me = c.self, S = c.sum || {}, e = c.enemy;
        if (S.hurt > 0 && (me.ks.held || 0) < HOLD_CAP) {
          const got = B.heal(me, Math.min(HOLD_REGEN, HOLD_CAP - (me.ks.held || 0)), { quiet: true, tag: '撐住' });
          me.ks.held = (me.ks.held || 0) + got;
        }
        if (me.ks.brace > 0 && S.nonDodge > 0 && e && !e.dead && !e.T.object) {   // 硬接: not dodged (a miss or a charge never counts)
          me.ks.brace--;
          B.hit(e, BRACE_DMG, { src: me, auto: true });
          if (fxOn()) FX.preset('punch', e.x, e.y - e.r * 0.2, { color: HELMET, power: 0.55, target: e, r: e.r });
          sfx('punch');
        }
      },
    },
    always: {
      battleStart(c, B) { c.self.ks.bite = biteLit(B); c.self.ks.held = 0; c.self.ks.brace = 0; },
      moveEnd(c, B) {                              // 咬牙: a basic attack or a skill (not the ultimate), settled once it is over
        const A = c.A;
        if (!A || A.kind !== 'move') return;
        bite(c.self, c.member, A.dealt, A.hpAtStart, B);
      },
      dealt(c, B) {                                // 咬牙 on counters and other hits that land by themselves
        if (!BITE_AUTO || !c.auto || c.A || !c.member) return;
        bite(c.self, c.member, c.amount, c.member.hp, B);
      },
    },
    anchorOn: {
      turn(c, B) { if (!c.self.ks.said && once('anchor')) { c.self.ks.said = true; B.banner('阿拾在後面守著', '點亮的節點照樣有效'); } },
    },
    ui: {
      ring(m) { return m.ks.brace > 0 ? { n: m.ks.brace, max: BRACE_N, color: HELMET } : null; },
      barTicks() { return LINES; },
      buffIcon(m) { return pctOf(m) < 0.999 ? { kind: 'heart', color: mixHex(HEART, HEART_HI, beat(m, performance.now())) } : null; },
      energyLock(m) { return !!m.ks.lite; },
    },
  };
})();
