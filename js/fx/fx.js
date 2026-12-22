'use strict';
// ---- F：舊的特效呼叫（burst／popText／G.rings／G.shake）照舊能用，內部全部改走 FX ---------------------------
// 也放所有「預設特效」：FX.preset(name, x, y, opts)。角色作者直接用這些，不用自己畫。
// 名字中英都可以：FX.preset('拳', x, y) 跟 FX.preset('punch', x, y) 一樣。

// ---- the old calls --------------------------------------------------------------------------------------
function burst(x, y, color, n, speed) {
  FX.ensure();
  const T = FX.tex;
  if (FX.recentImpact(x, y, 100)) n = Math.ceil(n * 0.25);    // a full hit effect is already there
  const k = FX.n(n), c = FX.norm(color), hot = FX.light(c, 0.45);
  for (let i = 0; i < k; i++) {
    const a = Math.random() * Math.PI * 2, s = speed * (0.45 + Math.random() * 0.85);
    FX.emit({ img: FX.tint(T.spark, i % 3 ? c : hot), x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.28 + Math.random() * 0.3,
      size: 5 + Math.random() * 4, size1: 1.5, stretch: 0.045, drag: 5, grav: 260, asp: 1.4, leg: 1 });
  }
  FX.emit({ img: FX.tint(T.glow, c), x, y, life: 0.24, size: Math.min(220, 40 + n * 5), size1: 30, fin: 0, fp: 1.5, a: 0.7, leg: 1 });
}
function popText(text, x, y, color, size) {
  const s = String(text);
  let kind = 'label';
  if (/^[-+]\d+$/.test(s)) kind = s[0] === '-' && typeof G !== 'undefined' && G && G.act && G.act.anim && (G.act.anim.big || G.act.kind === 'ult') ? 'crit' : 'dmg';
  FX.text(s, x, y, { kind, color, size: kind === 'crit' ? Math.max(54, size * 1.5) : kind === 'dmg' ? Math.max(40, size * 1.15) : size });
}
// called first thing in update(dt); dt may already be slowed, FX gets the real one
function tickFx(dt) {
  FX.hookG();
  const rdt = FX._rdt != null ? FX._rdt : dt; FX._rdt = null;
  if (G.rings && G.rings.length) {
    for (const r of G.rings) if (!FX.recentImpact(r.x, r.y, 140)) FX.ring(r.x, r.y, r.r || 20, r.max || 120, { color: r.color, dur: r.life || 0.35 });
    G.rings.length = 0;
  }
  if (G.parts && G.parts.length) { for (const p of G.parts) burst(p.x, p.y, p.color || '#ffffff', 1, Math.hypot(p.vx || 0, p.vy || 0) || 200); G.parts.length = 0; }
  if (G.texts && G.texts.length) { for (const t of G.texts) popText(t.text, t.x, t.y, t.color, t.size || 30); G.texts.length = 0; }
  if (FX.watch) FX.watch();
  FX.update(rdt);
  G.fade = Math.max(0, G.fade - dt * 2.2);
}
// called inside the arena camera in a fight, and over the scene everywhere else
function drawFx() {
  const st = G.state, fight = !(st === 'hub' || st === 'intro' || st === 'jump' || st === 'story');
  try {
    FX.drawWorld(ctx);
    if (!fight) { FX.drawScreenUnder(ctx); FX.drawScreenOver(ctx); }
    FX.applyScreenShake(!G.act);
  } catch (e) { console.error('[drawFx]', e); }
}

// ---- watching the engine: things that have no bus event yet --------------------------------------------
// (enemy attacks: warning, dodge / block / hit; anyone going down). B0 的事件來了以後這裡會自動讓位。
(function () {
const seen = FX.busSeen = {};
let lastState = null;
FX.watch = function () {
  if (typeof G === 'undefined' || !G) return;
  if (G.state !== lastState) {
    const fight = s => s && !(s === 'hub' || s === 'intro' || s === 'jump' || s === 'story');
    if (fight(lastState) && !fight(G.state)) FX.calm();
    lastState = G.state;
  }
  if (!G.act) { FX.level.dim = FX.level.desat = FX.level.dimAll = FX.level.bars = FX.level.vig = 0; FX.actScale = 1; }
  if (FX.watchAct) FX.watchAct();
  const D = G.def;
  if (D && D.a && D.a.e) {
    const e = D.a.e;
    if (!D._fxTele) {
      D._fxTele = true;
      if (!seen['enemy:tele']) { FX.preset('tele', e.x, e.y, { r: e.r, dur: D.teleDur || 0.6 }); DD.bus.emit('fx:tele', { enemy: e, kind: 'hit' }); }
    }
    if (D.phase === 'result' && !D._fxRes) {
      const P = typeof attackPath === 'function' ? attackPath(e) : { sx: e.x, sy: e.y, ex: G.hero.x, ey: G.hero.y };
      const ang = Math.atan2(P.ey - P.sy, P.ex - P.sx);
      if (D.kind === 'dodge') { D._fxRes = true; resolveFx('dodge', P, ang); }
      else if (D.t >= 0.15) { D._fxRes = true; resolveFx(D.kind === 'block' ? 'block' : 'hit', P, ang); }
    }
  }
  if (G.enemies) for (const e of G.enemies) if (e.dead && !e._fxKO) { e._fxKO = true; koFx(e); }
  if (G.party) G.party.forEach((m, i) => {
    if (m.dead && !m._fxKO) { m._fxKO = true; if (!seen.ko) { const h = G.hero; FX.preset('down', h.x, h.y, { r: HERO_R, color: m.P && m.P.color }); DD.bus.emit('fx:ko', { target: m, side: 'party' }); } }
    else if (!m.dead && m._fxKO) m._fxKO = false;
  });
};
function resolveFx(kind, P, ang) {
  if (seen['enemy:resolve']) return;
  if (kind === 'dodge') FX.preset('dodge', G.hero.x, G.hero.y, { angle: Math.PI, r: HERO_R });
  else if (kind === 'block') FX.preset('block', P.ex, P.ey - 20, { angle: ang });
  else {
    FX.impact(P.ex, P.ey, { power: 0.62, angle: ang, color: '#ff8b6b', stop: false });
    FX.vignette(0.55, 0.4, { color: '#4a0c06', fin: 0.03, fout: 0.3 });
  }
  // (fx:resolve is the engine's now — js/engine/enemy.js sends it with `result` next to enemy:resolve; sending it here too
  //  buzzed the phone twice and played the fallback hit sound twice)
}
function koFx(e) {
  if (!seen.ko) DD.bus.emit('fx:ko', { target: e, side: 'enemy' });
  FX.preset('ko', e.x, e.y, { r: e.r, color: e.T && e.T.color, boss: e.T && e.T.boss });
}
// the bus events of the contract: when they come, the watchers above stand down for that kind
const on = (n, f) => DD.bus.on(n, d => { seen[n] = true; try { f(d || {}); } catch (err) { console.error('[FX ' + n + ']', err); } });
const posOf = t => {
  if (t && typeof t.x === 'number') return { x: t.x, y: t.y, r: t.r || 60 };
  const h = typeof G !== 'undefined' && G && G.hero;
  return h ? { x: h.x, y: h.y, r: typeof HERO_R !== 'undefined' ? HERO_R : 70 } : { x: W / 2, y: H / 2, r: 60 };
};
on('enemy:tele', d => {
  const e = d.enemy; if (!e) return;
  if (G.def && G.def.a && G.def.a.e === e) G.def._fxTele = true;
  FX.preset(d.kind === 'all' ? 'teleAll' : d.kind === 'charge' ? 'charge' : 'tele', e.x, e.y, { r: e.r, dur: 0.6, color: d.kind === 'charge' ? '#ffcf6b' : undefined });
});
on('enemy:resolve', d => {
  const e = d.enemy, D = G.def;
  if (D) D._fxRes = true;
  const P = e && typeof attackPath === 'function' ? attackPath(e) : { sx: W / 2, sy: 0, ex: G.hero.x, ey: G.hero.y };
  const ang = Math.atan2(P.ey - P.sy, P.ex - P.sx);
  if (d.result === 'dodge') FX.preset('dodge', G.hero.x, G.hero.y, { angle: Math.PI, r: HERO_R });
  else if (d.result === 'block') FX.preset('block', P.ex, P.ey - 20, { angle: ang });
  else if (d.result === 'hit' || d.result === 'late') {
    FX.impact(P.ex, P.ey, { power: d.result === 'late' ? 0.4 : 0.62, angle: ang, color: '#ff8b6b', stop: false });
    FX.vignette(0.5, 0.4, { color: '#4a0c06', fin: 0.03, fout: 0.3 });
  }
});
on('strike', d => {           // a strike the attack scenes did not draw themselves (e.g. a kit's own extra hit)
  if (G.act && G.act._fx) return;
  const t = d.enemy || d; if (typeof t.x !== 'number' && typeof d.x !== 'number') return;
  const x = typeof d.x === 'number' ? d.x : t.x, y = typeof d.y === 'number' ? d.y : t.y;
  if (FX.recentImpact(x, y, 60)) return;
  FX.impact(x, y, { power: d.big ? 0.8 : 0.45, color: d.color, target: d.enemy });
});
on('status', d => {
  if (d.op === 'end') return;
  const p = posOf(d.target), name = FX.statusFx[d.kind] || d.kind;
  if (FX.presets[name]) FX.preset(name, p.x, p.y, { r: p.r, tick: d.op === 'tick', v: d.v });
});
on('shield', d => { const p = posOf(d.target || null); FX.preset('shieldUp', p.x, p.y, { r: p.r }); });
on('heal', d => { const p = posOf(d.target); FX.preset('heal', p.x, p.y, { r: p.r }); });
on('ko', d => {
  const t = d.target || {};
  if (d.side === 'enemy' || d.side === 'foe' || (t.T && !t.P)) { t._fxKO = true; const p = posOf(t); FX.preset('ko', p.x, p.y, { r: p.r, color: t.T && t.T.color, boss: t.T && t.T.boss }); }
  else { t._fxKO = true; const p = posOf(null); FX.preset('down', p.x, p.y, { r: p.r, color: t.P && t.P.color }); }
});
on('push', d => { const e = d.enemy; if (e && typeof e.x === 'number') FX.preset('pushBack', e.x, e.y, { r: e.r, angle: Math.atan2(e.y - G.hero.y, e.x - G.hero.x) }); });
on('shield:spend', () => { const h = G.hero; FX.preset('shieldHit', h.x + 30, h.y - HERO_R * 0.6, { angle: Math.PI * 0.8 }); });
on('foe:spawn', d => { const e = d.enemy; if (e && typeof e.x === 'number') FX.dust(e.x, e.y + e.r * 0.9, 3, { r: e.r, size: e.r * 1.4 }); });
Object.assign(FX.statusFx, { bleed: 'bleed', burn: 'burn', weak: 'weak', slow: 'slow', opening: 'opening', break: 'opening', expose: 'opening',
  push: 'pushBack', late: 'pushBack', mark: 'stamp', tab: 'stamp', ledger: 'stamp', shield: 'shieldUp', heal: 'heal', regen: 'heal', lamp: 'lamp' });
})();

// ---- presets ---------------------------------------------------------------------------------------------
(function () {
const PR = FX.presets, E = FX.emit, tint = FX.tint, T = FX.tex, R = FX.rand, TAU = Math.PI * 2;
const eo = FX.ease.out, cl = FX.ease.clamp;
const ang = (o, d) => (o.angle != null ? o.angle : d);
const pw = (o, d) => (o.power != null ? o.power : d);
const sfx = (o, name) => { if (o.sfx) DD.sfx(o.sfx === true ? name : o.sfx); };

// a tapered streak of light: thin at both ends, wide in the middle; `share` grows it from the start
function blade(g, x0, y0, x1, y1, w, col, a, share, head) {
  share = share == null ? 1 : share;
  const s0 = head ? Math.max(0, share - head) : 0;
  const ax = x0 + (x1 - x0) * s0, ay = y0 + (y1 - y0) * s0, bx = x0 + (x1 - x0) * share, by = y0 + (y1 - y0) * share;
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  for (const [k, c, al] of [[1, col, 0.55], [0.3, '#ffffff', 0.95]]) {
    g.globalAlpha = a * al; g.fillStyle = c;
    g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(mx + nx * w * k, my + ny * w * k, bx, by); g.quadraticCurveTo(mx - nx * w * k, my - ny * w * k, ax, ay); g.fill();
  }
  g.globalAlpha = 1;
}
FX.blade = blade;
function sparks(x, y, n, col, o) {
  o = o || {};
  const k = FX.n(n), a0 = o.angle, sp = o.spread != null ? o.spread : TAU;
  for (let i = 0; i < k; i++) {
    const a = a0 != null ? a0 + (Math.random() - 0.5) * sp : Math.random() * TAU, v = (o.v || 500) * (0.4 + Math.random() * 0.9);
    E({ img: tint(T.spark, i % 4 ? col : '#ffffff'), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: (o.life || 0.3) * (0.6 + Math.random() * 0.7),
      size: (o.size || 6) * (0.7 + Math.random() * 0.6), size1: 1, stretch: o.stretch != null ? o.stretch : 0.05, drag: o.drag || 6, grav: o.grav != null ? o.grav : 400, asp: 1.5 });
  }
}
FX.sparks = sparks;
function glow(x, y, size, col, life, o) {
  o = o || {};
  E({ img: tint(T.glow, col), x, y, life: life || 0.3, size, size1: o.size1 != null ? o.size1 : size * 0.6, fin: o.fin != null ? o.fin : 0, fp: o.fp || 1.4, a: o.a != null ? o.a : 1, delay: o.delay, layer: o.layer });
}
FX.glow = glow;
function chips(x, y, n, col, o) {
  o = o || {};
  const k = FX.n(n), a0 = o.angle != null ? o.angle : -Math.PI / 2, sp = o.spread != null ? o.spread : 2.2;
  for (let i = 0; i < k; i++) {
    const a = a0 + (Math.random() - 0.5) * sp, v = (o.v || 520) * (0.4 + Math.random() * 0.8);
    E({ img: tint(T.chip[i % 3], i % 2 ? col : FX.dark(col, 0.35)), x: x + R(-8, 8), y: y + R(-8, 8), vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.5 + Math.random() * 0.4, size: (o.size || 12) * (0.6 + Math.random() * 0.8), grav: 1500, drag: 1, rot: Math.random() * 6, vr: R(-14, 14), layer: 'normal', fp: 3, fin: 0 });
  }
}
FX.chips = chips;
function dust(x, y, n, o) {
  o = o || {};
  const col = o.color || '#6b6258';
  if (FX.sheetReady && FX.sheetReady('smoke') && !o.noSheet) {
    for (let i = 0; i < Math.min(4, FX.n(n)); i++) {
      const a = (o.angle != null ? o.angle : Math.PI) + (i - (n - 1) / 2) * 0.9;
      FX.sheet('smoke', x + Math.cos(a) * (o.r || 30) * 0.6, y + R(-6, 6), { color: col, size: (o.size || 120) * R(0.65, 0.95), dur: o.life || 0.9, rot: R(-0.5, 0.5),
        vx: Math.cos(a) * (o.v || 80), vy: -20 + Math.sin(a) * 20, a: o.a != null ? o.a : 0.45, delay: (o.delay || 0) + i * 0.03 });
    }
    return;
  }
  for (let i = 0; i < FX.n(n); i++) {
    const a = o.angle != null ? o.angle + R(-1.2, 1.2) : Math.random() * TAU, v = (o.v || 80) * R(0.4, 1.3);
    E({ img: tint(T.puff[i % 4], col), x: x + R(-10, 10), y: y + R(-6, 6), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.4 - 30, life: (o.life || 0.8) * R(0.7, 1.2),
      size: (o.size || 70) * 0.5, size1: (o.size || 70) * R(1, 1.4), drag: 2.5, a: o.a != null ? o.a : 0.55, fin: 0.06, fp: 1.4, layer: 'normal', rot: Math.random() * 6, vr: R(-1, 1), delay: o.delay });
  }
}
FX.dust = dust;
// rising motes (heal, lamp, buffs)
function motes(x, y, n, col, o) {
  o = o || {};
  for (let i = 0; i < FX.n(n); i++) {
    E({ img: tint(o.img || T.dot, i % 3 ? col : '#ffffff'), x: x + R(-1, 1) * (o.r || 50), y: y + R(-0.4, 0.8) * (o.r || 50), vx: R(-20, 20), vy: -R(60, 150) * (o.up || 1),
      life: R(0.6, 1.1) * (o.life || 1), size: R(5, 10) * (o.size || 1), size1: 2, fin: 0.12, fp: 1, drag: 0.6, delay: (o.delay || 0) + Math.random() * (o.spreadT || 0.3) });
  }
}
FX.motes = motes;
function draw(fn, dur, o) { return FX.draw(fn, dur, o); }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
FX.rrect = rrect;

// 拳 punch: a short, blunt hit; the shock ring stands across the blow
PR.punch = (x, y, o) => {
  const col = o.color || '#ffd08a', a = ang(o, -0.5), p = pw(o, 0.55);
  const own = !!(FX._hitSig && FX.sig && FX.sig[FX._hitSig]);   // the member's own mark replaces the shared outer ring
  FX.impact(x, y, { power: p, angle: a, color: col, target: o.target, spread: 1.3 });
  if (!own) FX.ring(x - Math.cos(a) * 8, y - Math.sin(a) * 8, 10, Math.min(70 + 70 * p, FX._hitCap ? FX._hitCap * 1.5 : 1e9), { color: col, thin: true, dur: 0.2, sq: 0.38, rot: a + Math.PI / 2 });
  if (o.debris !== false) chips(x, y, 4 + 6 * p, o.debris || '#b9a58a', { angle: a - 0.4, spread: 1.6, v: 500 });
  sfx(o, 'punch');
};
// 爪 claw: three quick parallel rakes
PR.claw = (x, y, o) => {
  const col = o.color || '#ffc6a0', a = ang(o, 0.9), L = (o.r || 70) * 1.9, nx = -Math.sin(a), ny = Math.cos(a);
  draw((g, u) => {
    for (let i = -1; i <= 1; i++) {
      const d = i * 22, sh = eo(cl((u - (i + 1) * 0.06) / 0.25)), al = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45;
      if (sh <= 0) continue;
      blade(g, x - Math.cos(a) * L / 2 + nx * d, y - Math.sin(a) * L / 2 + ny * d, x + Math.cos(a) * L / 2 + nx * d, y + Math.sin(a) * L / 2 + ny * d, 14, col, al, sh, 0.9);
    }
  }, 0.36);
  FX.impact(x, y, { power: pw(o, 0.42), angle: a, color: col, target: o.target, spread: 1 });
  sfx(o, 'claw');
};
// 斬 slash: a sweeping arc through the target
PR.slash = (x, y, o) => {
  const col = o.color || '#d8f0fa', a = ang(o, -0.3), r = (o.r || 60) * 1.35;
  FX.arc(x - Math.cos(a) * r * 0.75, y - Math.sin(a) * r * 0.75, { angle: a, r, color: col, dur: 0.24, flip: o.flip });
  draw((g, u) => blade(g, x - Math.cos(a + 1.4) * r * 1.3, y - Math.sin(a + 1.4) * r * 1.3, x + Math.cos(a + 1.4) * r * 1.3, y + Math.sin(a + 1.4) * r * 1.3, 5, col, 1 - u, eo(u / 0.4)), 0.2);
  FX.impact(x, y, { power: pw(o, 0.45), angle: a, color: col, target: o.target, spread: 1.1 });
  sfx(o, 'slash');
};
// 刺／針 pierce: a needle of light straight through
PR.pierce = (x, y, o) => {
  const col = o.color || '#e8f4ff', a = ang(o, -0.4), L = (o.r || 60) * 3;
  const x0 = x - Math.cos(a) * L, y0 = y - Math.sin(a) * L, x1 = x + Math.cos(a) * L * 0.6, y1 = y + Math.sin(a) * L * 0.6;
  draw((g, u) => blade(g, x0, y0, x1, y1, 7, col, u < 0.4 ? 1 : 1 - (u - 0.4) / 0.6, eo(u / 0.2), 0.7), 0.26);
  FX.ring(x, y, 6, 50, { color: col, thin: true, dur: 0.18, sq: 0.35, rot: a + Math.PI / 2 });
  E({ img: tint(T.flare, FX.light(col, 0.5)), x, y, life: 0.2, size: 110, size1: 40, fin: 0, rot: a });
  FX.impact(x, y, { power: pw(o, 0.35), angle: a, color: col, target: o.target, spread: 0.45 });
  sfx(o, 'pierce');
};
// 彈 shot: a tracer from o.from (optional) and a round hit
PR.shot = (x, y, o) => {
  const col = o.color || '#ffe0a0', f = o.from;
  let a = ang(o, -0.4);
  if (f) {
    a = Math.atan2(y - f.y, x - f.x);
    draw((g, u) => blade(g, f.x, f.y, x, y, 5, col, 1 - u, 1, 0.5), 0.12);
    glow(f.x, f.y, 70, col, 0.12);
  }
  FX.ring(x, y, 8, 70, { color: col, thin: true, dur: 0.2 });
  sparks(x, y, 10, col, { angle: a + Math.PI, spread: 2.4, v: 420 });
  FX.impact(x, y, { power: pw(o, 0.38), angle: a, color: col, target: o.target, spread: 2 });
  sfx(o, 'hit_light');
};
// 補血 heal: soft light rising, little crosses
PR.heal = (x, y, o) => {
  const col = o.color || '#9be08a', r = o.r || 60;
  glow(x, y, r * 3.2, col, 0.7, { fin: 0.15, a: 0.5, size1: r * 2.6, fp: 1 });
  FX.ring(x, y + r * 0.9, 10, r * 1.6, { color: col, thin: true, dur: 0.5, sq: 0.32 });
  motes(x, y, o.tick ? 6 : 14, col, { r });
  for (let i = 0; i < FX.n(o.tick ? 2 : 5); i++)
    E({ img: tint(T.flare, FX.light(col, 0.4)), x: x + R(-r, r), y: y + R(-r, r * 0.5), vy: -R(30, 70), life: R(0.5, 0.8), size: R(26, 44), size1: 6, fin: 0.12, delay: i * 0.08 });
  sfx(o, 'heal');
};
// 護盾張開 shield up: a lamp-shade dome with ribs of light
PR.shieldUp = PR.shield = (x, y, o) => {
  const col = o.color || '#f2b45a', r = (o.r || 70) * 1.7;
  draw((g, u, t) => {
    const s = FX.ease.back(t / 0.28), al = (t < 0.5 ? 1 : 1 - (t - 0.5) / 0.6) * 0.9;
    if (al <= 0) return;
    const rx = r * s, ry = r * 1.05 * s, by = y + r * 0.5;
    const gr = g.createRadialGradient(x, by - ry * 0.5, 0, x, by - ry * 0.5, rx * 1.1);
    gr.addColorStop(0, FX.rgba(col, 0)); gr.addColorStop(0.75, FX.rgba(col, 0.1 * al)); gr.addColorStop(1, FX.rgba(col, 0.32 * al));
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, by, rx, ry, 0, Math.PI, TAU); g.closePath(); g.fill();
    g.lineWidth = 5; g.strokeStyle = FX.rgba(FX.light(col, 0.4), al); g.beginPath(); g.ellipse(x, by, rx, ry, 0, Math.PI, TAU); g.stroke();
    g.lineWidth = 2; g.strokeStyle = FX.rgba(col, al * 0.6);
    for (const f of [0.34, 0.7]) { g.beginPath(); g.ellipse(x, by, rx * f, ry, 0, Math.PI, TAU); g.stroke(); }
    g.beginPath(); g.moveTo(x, by); g.lineTo(x, by - ry); g.stroke();
    const sw = (t * 1.6) % 1;                         // a band of light climbing the dome
    g.lineWidth = 6; g.strokeStyle = FX.rgba('#ffffff', al * 0.5 * (1 - sw));
    g.beginPath(); g.ellipse(x, by - ry * sw, Math.max(0, rx * Math.sqrt(Math.max(0, 1 - sw * sw))), Math.max(0, ry * 0.12 * (1 - sw)), 0, 0, TAU); g.stroke();
  }, 1.1);
  FX.ring(x, y + r * 0.5, 20, r * 1.3, { color: col, thin: true, dur: 0.45, sq: 0.3 });
  motes(x, y, 10, col, { r: r * 0.8, up: 0.7 });
  sfx(o, 'shield_up');
};
// 護盾被打 shield hit: the dome flashes where it was hit, ripples run out from there
PR.shieldHit = (x, y, o) => {
  const col = o.color || '#f2b45a', a = ang(o, Math.PI * 0.75);
  draw((g, u) => {
    for (let i = 0; i < 3; i++) {
      const k = cl(u * 1.4 - i * 0.18); if (k <= 0 || k >= 1) continue;
      g.lineWidth = 6 * (1 - k); g.strokeStyle = FX.rgba(col, 1 - k);
      g.beginPath(); g.arc(x, y, 14 + 110 * eo(k), a + Math.PI - 1.1, a + Math.PI + 1.1); g.stroke();
    }
  }, 0.42);
  sparks(x, y, 12, col, { angle: a + Math.PI, spread: 2.6, v: 520 });
  glow(x, y, 160, col, 0.22);
  FX.shake(0.18, a); FX.hitstop(0.03);
  sfx(o, 'block');
};
// 流血跳 bleed: dark drops fly and fall
PR.bleed = (x, y, o) => {
  const col = o.color || '#b8303c', r = o.r || 50;
  for (let i = 0; i < FX.n(o.tick ? 7 : 11); i++) {
    const a = -Math.PI / 2 + R(-1.1, 1.1), v = R(160, 380);
    E({ img: tint(T.dot, i % 3 ? col : '#e0606a'), x: x + R(-r, r) * 0.4, y: y - r * 0.2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 1300, life: R(0.45, 0.7),
      size: R(7, 11), size1: 4, stretch: 0.025, layer: 'normal', fin: 0, fp: 2 });
  }
  E({ img: tint(T.glow, '#5a0810'), x, y, life: 0.35, size: r * 2.6, size1: r * 2, layer: 'normal', a: 0.5, fin: 0 });
  sfx(o, 'bleed_tick');
};
// 灼燒跳 burn: tongues of flame lick up, embers float
PR.burn = (x, y, o) => {
  const col = o.color || '#ff8a3c', r = o.r || 50;
  for (let i = 0; i < FX.n(o.tick ? 7 : 10); i++)
    E({ img: tint(T.flame, i % 2 ? col : '#ffc06a'), x: x + R(-r, r) * 0.7, y: y + R(-0.2, 0.6) * r, vx: R(-20, 20), vy: -R(140, 260), life: R(0.35, 0.6),
      size: R(26, 44), size1: 8, asp: 0.7, fin: 0.04, fp: 1.2, delay: Math.random() * 0.15 });
  sparks(x, y, 8, '#ffb35c', { angle: -Math.PI / 2, spread: 1.6, v: 260, grav: -160, life: 0.7, size: 5 });
  glow(x, y, r * 3, col, 0.4, { a: 0.6 });
  sfx(o, 'burn_tick');
};
// 弱化 weak: ink-violet haze sinks off them, a ring tightens
PR.weak = (x, y, o) => {
  const col = o.color || '#a88ad0', r = o.r || 60;
  for (let i = 0; i < FX.n(8); i++)
    E({ img: tint(T.puff[i % 4], '#3a2a4c'), x: x + R(-r, r) * 0.7, y: y - r * 0.4 + R(-10, 10), vx: R(-15, 15), vy: R(40, 90), life: R(0.7, 1), size: r * 0.6, size1: r * 1.2,
      a: 0.55, fin: 0.1, fp: 1.4, layer: 'normal', rot: Math.random() * 6 });
  for (let i = 0; i < FX.n(10); i++)
    E({ img: tint(T.spark, col), x: x + R(-r, r), y: y - r * R(0.2, 1), vy: R(120, 240), life: R(0.4, 0.7), size: 7, size1: 2, stretch: 0.06, delay: Math.random() * 0.25, fin: 0.05 });
  draw((g, u) => { const k = eo(u); g.lineWidth = 4 * (1 - u) + 1; g.strokeStyle = FX.rgba(col, 1 - u); g.beginPath(); g.ellipse(x, y + r * 0.85, Math.max(0, r * (1.8 - 0.8 * k)), Math.max(0, r * (0.6 - 0.27 * k)), 0, 0, TAU); g.stroke(); }, 0.6);
  sfx(o, 'debuff');
};
// 破綻 opening: a glint, then the guard cracks like glass
PR.opening = PR.break = (x, y, o) => {
  const col = o.color || '#fff1cf', r = o.r || 60;
  E({ img: tint(T.flare, col), x: x + r * 0.3, y: y - r * 0.3, life: 0.4, size: 60, size1: 220, fin: 0.08, fp: 2, rot: 0.3, vr: 2 });
  const lines = []; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + R(-0.2, 0.2), pts = [{ x, y }]; let px = x, py = y, aa = a; for (let k = 0; k < 4; k++) { aa += R(-0.4, 0.4); px += Math.cos(aa) * r * 0.32; py += Math.sin(aa) * r * 0.32; pts.push({ x: px, y: py }); } lines.push(pts); }
  draw((g, u) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const p of lines) { g.lineWidth = 5; g.strokeStyle = FX.rgba(col, 0.6 * (1 - u)); FX.strokePart(g, p, eo(u / 0.15)); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,' + (1 - u) + ')'; FX.strokePart(g, p, eo(u / 0.15)); }
  }, 0.55, { delay: 0.06 });
  for (let i = 0; i < FX.n(10); i++) { const a = Math.random() * TAU, v = R(200, 520); E({ img: tint(T.shard, col), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 900, life: R(0.4, 0.7), size: R(10, 18), rot: Math.random() * 6, vr: R(-12, 12), delay: 0.06, fin: 0 }); }
  FX.flash({ mode: 'add', color: col, a: 0.16, dur: 0.1, delay: 0.06 });
  FX.hitstop(0.05);
  sfx(o, 'guard_break');
};
// 慢 slow: a clock face opens under them, sand trickles
PR.slow = (x, y, o) => {
  const col = o.color || '#8fb4ff', r = o.r || 60;
  FX.decal('dial', x, y + r * 0.85, { r: r * 1.3, color: col, life: 1.3, spin: 0.6 });
  for (let i = 0; i < FX.n(14); i++) E({ img: tint(T.dot, i % 2 ? col : '#dfe8ff'), x: x + R(-r, r), y: y - r * R(0.6, 1.4), vy: R(40, 90), life: R(0.8, 1.3), size: R(4, 7), size1: 2, fin: 0.15, fp: 1, delay: Math.random() * 0.4 });
  glow(x, y, r * 2.6, col, 0.6, { a: 0.45, fin: 0.1 });
  sfx(o, 'debuff');
};
// 推條（倒帶殘影）pushed back: ghost copies slide back, a rewind arrow spins the other way
// pushed back (on the action bar): a step back — the body leans away (the engine's e.kb), three small back-arrows in a
// muted blue slide the way it goes, one faint after-image of its outline stays behind. Small: never a sheet of light.
PR.pushBack = PR.push = (x, y, o) => {
  const col = o.color || '#7fa9d6', r = o.r || 60, a = ang(o, 0), dir = Math.cos(a) < 0 ? -1 : 1;
  const ax0 = x + dir * r * 0.45, ay = y - r * 0.35;
  draw((g, u, t) => {
    const al = t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 0.3);
    if (al <= 0) return;
    g.globalAlpha = al * 0.22 * (1 - eo(cl(t / 0.4))); g.lineWidth = 3; g.strokeStyle = col;     // the after-image
    g.beginPath(); g.ellipse(x - dir * r * 0.25 * eo(cl(t / 0.3)), y, r * 0.8, r * 0.9, 0, 0, TAU); g.stroke();
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {                  // three chevrons, one after the other, sliding back
      const k = cl((t - i * 0.06) / 0.3); if (k <= 0) continue;
      const cx = ax0 + dir * (i * 20 + 30 * eo(k)), s = 12 - i * 2;
      g.globalAlpha = al * (1 - 0.5 * k) * (1 - i * 0.2); g.lineWidth = 5 - i; g.strokeStyle = col;
      g.beginPath(); g.moveTo(cx - dir * s, ay - s); g.lineTo(cx, ay); g.lineTo(cx - dir * s, ay + s); g.stroke();
    }
    g.globalAlpha = 1;
  }, 0.7);
  sfx(o, 'push_back');
};
// 蓋章（記帳）stamp: an ink seal slams down on them
PR.stamp = (x, y, o) => {
  const ink = o.color || '#6a4e7e', ch = o.text || '記', s = (o.r || 60) * 1.15, rot = o.rot != null ? o.rot : -0.14;
  draw((g, u, t) => {
    const k = t < 0.09 ? 1.9 - 0.9 * (t / 0.09) : 1 + 0.06 * Math.max(0, 1 - (t - 0.09) / 0.08), al = t < 0.09 ? t / 0.09 : u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
    g.translate(x, y); g.rotate(rot); g.scale(k, k); g.globalAlpha = al * 0.92;
    g.lineWidth = 7; g.strokeStyle = ink; g.fillStyle = FX.rgba('#eee5d0', 0.18);
    rrect(g, -s, -s, s * 2, s * 2, s * 0.28); g.fill(); g.stroke(); rrect(g, -s + 11, -s + 11, s * 2 - 22, s * 2 - 22, s * 0.2); g.lineWidth = 3; g.stroke();
    g.fillStyle = ink; g.font = '900 ' + Math.round(s * 1.25) + 'px ' + FX.serif; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ch, 0, s * 0.06);
  }, 1.0, { layer: 'normal' });
  FX.seq([[0.09, () => {
    FX.shake(0.22, Math.PI / 2); FX.hitstop(0.04);
    for (let i = 0; i < FX.n(12); i++) { const a = Math.random() * TAU, v = R(120, 340); E({ img: tint(T.dot, ink), x: x + Math.cos(a) * s, y: y + Math.sin(a) * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 9, life: R(0.5, 0.9), size: R(6, 12), size1: 5, layer: 'normal', fin: 0, fp: 3 }); }
    FX.ring(x, y, s, s * 1.8, { color: '#c9a8e6', thin: true, dur: 0.25 });
  }]]);
  sfx(o, 'zhong_click');
};
// 暖光／燈 lamp: warm light swells, dust hangs in it
PR.lamp = (x, y, o) => {
  const col = o.color || '#f2b45a', r = o.r || 80, dur = o.dur || 1.3;
  draw((g, u, t) => {
    const al = Math.min(1, t / 0.25) * (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1), fl = 1 + 0.05 * Math.sin(t * 23) + 0.03 * Math.sin(t * 41);
    g.globalAlpha = al * 0.8; const s = r * 4 * fl;
    g.drawImage(tint(T.glow, col), x - s / 2, y - s / 2, s, s);
    g.globalAlpha = al * 0.5; g.drawImage(tint(T.glow, '#ffd892'), x - s / 4, y - s / 4, s / 2, s / 2);
    g.globalAlpha = al * 0.22; g.strokeStyle = '#ffd892'; g.lineWidth = 3;
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + t * 0.4; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); g.lineTo(x + Math.cos(a) * r * 2.1, y + Math.sin(a) * r * 2.1); g.stroke(); }
    g.globalAlpha = 1;
  }, dur);
  motes(x, y, 12, '#ffd892', { r: r * 1.2, up: 0.35, life: 1.4, spreadT: 0.6 });
  sfx(o, 'lamp_hum');
};
// 倒下 down: dust where they fall, a small pale light leaves
PR.down = (x, y, o) => {
  const r = o.r || 60;
  dust(x, y + r * 0.9, 6, { r: r * 1.3, size: r * 1.6, v: 120, color: '#7d766a' });
  FX.ring(x, y + r * 0.9, r * 0.5, r * 2.4, { color: '#d8cfc0', thin: true, dur: 0.45, sq: 0.3 });
  E({ img: tint(T.glow, FX.light(o.color || '#e8e0d0', 0.5)), x, y: y - r * 0.2, vy: -70, life: 1.1, size: r * 1.2, size1: r * 0.4, fin: 0.2, a: 0.6 });
  FX.desat(0.35, 0.7, { fin: 0.05 });
  sfx(o, 'ko');
};
// enemies knocked out: a heavy pop in their colour, then dust
PR.ko = (x, y, o) => {
  const col = o.color || '#ffd36b', r = o.r || 60, big = !!o.boss;
  FX.impact(x, y, { power: big ? 1 : 0.7, color: FX.light(col, 0.3), stop: false, angle: -Math.PI / 2, spread: 3 });
  sparks(x, y, big ? 26 : 14, FX.light(col, 0.4), { v: 600, life: 0.5, grav: 600 });
  dust(x, y + r * 0.8, big ? 6 : 4, { r: r * 1.2, size: r * 1.6, v: 110, color: '#6f675c', delay: 0.05 });
  E({ img: tint(T.glow, '#fff4e0'), x, y, vy: -90, life: 0.9, size: r * 1.4, size1: r * 0.3, fin: 0.1, a: 0.5, delay: 0.1 });
};
// 閃開 dodge: streaks of wind along the step, the body leaves a blur
PR.dodge = (x, y, o) => {
  const col = o.color || '#8fd3ff', a = ang(o, Math.PI), r = o.r || 70;
  draw((g, u) => {
    for (let i = 0; i < 5; i++) {
      const d = (i - 2) * r * 0.42, nx = -Math.sin(a), ny = Math.cos(a), L = r * (1.6 + (i % 2) * 0.6);
      const sx = x + nx * d - Math.cos(a) * L * 0.3, sy = y + ny * d - Math.sin(a) * L * 0.3;
      blade(g, sx, sy, sx + Math.cos(a) * L, sy + Math.sin(a) * L, 5, col, (1 - u) * 0.9, eo(u / 0.35), 0.8);
    }
  }, 0.4);
  FX.arc(x - Math.cos(a) * r * 0.3, y - Math.sin(a) * r * 0.3, { angle: a + Math.PI, r: r * 1.5, color: col, dur: 0.25, w: 0.6, sheet: false });
  motes(x, y, 6, col, { r, up: 0.4, life: 0.5 });
  sfx(o, 'dodge');
};
// 擋下 block: a bright arc meets the blow, sparks glance off
PR.block = (x, y, o) => {
  const col = o.color || '#ffb35c', a = ang(o, Math.PI * 0.75);
  FX.arc(x - Math.cos(a) * 50, y - Math.sin(a) * 50, { angle: a + Math.PI, r: 95, color: col, dur: 0.22, w: 1.4, sheet: false });
  sparks(x, y, 16, col, { angle: a + Math.PI, spread: 2.8, v: 640, grav: 700 });
  E({ img: tint(T.flare, FX.light(col, 0.4)), x, y, life: 0.2, size: 230, size1: 60, fin: 0, rot: a });
  FX.impact(x, y, { power: 0.42, color: col, angle: a, stop: true, spread: 0.3 });
  sfx(o, 'block');
};
// 敵人出手預告 an enemy is about to strike: a ring closes on it, its eyes catch the light
PR.tele = (x, y, o) => {
  const col = o.color || '#ffcf6b', r = o.r || 60, dur = Math.max(0.35, o.dur || 0.6);
  draw((g, u, t) => {
    const k = eo(cl(t / (dur * 0.75)));
    g.lineWidth = 3 + 5 * k; g.strokeStyle = FX.rgba(col, 0.25 + 0.75 * k);
    g.beginPath(); g.arc(x, y, r * (2.4 - 1.25 * k), 0, TAU); g.stroke();
    if (k >= 1) { const p = (t - dur * 0.75) / (dur * 0.25); g.lineWidth = 3; g.strokeStyle = FX.rgba('#ffffff', 1 - p); g.beginPath(); g.arc(x, y, r * (1.15 + 0.5 * p), 0, TAU); g.stroke(); }
  }, dur);
  E({ img: tint(T.flare, col), x: x - r * 0.3, y: y - r * 0.15, life: 0.35, size: 40, size1: 150, fin: 0.1, fp: 2, delay: dur * 0.55, rot: 0.2 });
  sfx(o, 'enemy_tele');
};
// 全體攻擊預告 an attack on everyone: the edge of the screen pulses, a ripple rolls toward the party
PR.teleAll = (x, y, o) => {
  const col = o.color || '#ff9b5b', r = o.r || 60;
  PR.tele(x, y, { r, dur: o.dur, color: col });
  FX.vignette(0.55, Math.max(0.5, o.dur || 0.6), { color: '#3a0d05', fin: 0.12, fout: 0.25 });
  FX.ring(x, y + r * 0.9, r, Math.max(W, H) * 0.9, { color: col, thin: true, dur: 0.7, sq: 0.38, delay: 0.1 });
  FX.ring(x, y + r * 0.9, r, Math.max(W, H) * 0.9, { color: col, thin: true, dur: 0.7, sq: 0.38, delay: 0.28 });
  sfx(o, 'alarm');
};
// 蓄力 charge: light gathers into a point
PR.charge = (x, y, o) => {
  const col = o.color || '#ffd36b', dur = o.dur || 0.6, R0 = o.r ? o.r * 2.2 : 140;
  for (let i = 0; i < FX.n(o.n || 16); i++) {
    const a = Math.random() * TAU, r = R0 * R(0.6, 1.1), life = dur * R(0.6, 1);
    E({ img: tint(T.spark, i % 3 ? col : '#ffffff'), x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, life, size: R(5, 9), size1: 3, stretch: 0.012, fin: 0.06,
      orb: { cx: x, cy: y, a, r, dr: -r / life, w: R(3, 6) * (i % 2 ? 1 : -1), sq: 1 }, delay: Math.random() * dur * 0.3 });
  }
  draw((g, u, t) => {
    const s = (30 + 120 * eo(u)) * (1 + 0.08 * Math.sin(t * 40));
    g.globalAlpha = 0.35 + 0.65 * u; g.drawImage(tint(T.glow, col), x - s, y - s, s * 2, s * 2);
    g.globalAlpha = u; g.drawImage(T.core, x - s * 0.25, y - s * 0.25, s * 0.5, s * 0.5);
    g.globalAlpha = 0.6 * (1 - u); g.lineWidth = 3; g.strokeStyle = col; g.beginPath(); g.arc(x, y, R0 * (1 - eo(u)) + 10, 0, TAU); g.stroke();
    g.globalAlpha = 1;
  }, dur);
  if (o.release !== false) FX.seq([[dur, () => { glow(x, y, 200, col, 0.2); FX.ring(x, y, 10, 90, { color: col, thin: true, dur: 0.2 }); }]]);
  sfx(o, 'ult_charge');
};
// small helpers that are also handy as presets
PR.hit = (x, y, o) => FX.impact(x, y, Object.assign({ power: 0.4 }, o));
PR.heavy = (x, y, o) => { FX.impact(x, y, Object.assign({ power: 0.9, frame: true }, o)); dust(x, y + (o.r || 60) * 0.8, 4, { r: o.r || 60 }); };
PR.debris = (x, y, o) => chips(x, y, o.n || 10, o.color || '#b9a58a', o);
PR.dust = (x, y, o) => dust(x, y, o.n || 4, o);
PR.sparkle = (x, y, o) => { const col = o.color || '#fff1cf'; for (let i = 0; i < FX.n(o.n || 5); i++) E({ img: tint(T.flare, col), x: x + R(-1, 1) * (o.r || 40), y: y + R(-1, 1) * (o.r || 40), life: R(0.3, 0.5), size: 8, size1: R(40, 70), fin: 0.1, fp: 2, delay: i * 0.05 }); };
PR.motes = (x, y, o) => motes(x, y, o.n || 10, o.color || '#ffd892', o);
PR.ring = (x, y, o) => FX.ring(x, y, o.r0 || 10, o.r1 || 120, o);
PR.glow = (x, y, o) => glow(x, y, o.size || 160, o.color || '#ffd36b', o.life || 0.3, o);

// ---- each member's own mark of a landed blow (FX.sig[id]) ---------------------------------------------------------
// acts.js fireHits names whose blow it is (FX._hitSig) and FX.impact calls this once per blow instead of the shared white
// star, white core and outer ring. (x, y) the hit, p 0–1 power, a the blow's angle, col the move's colour, cap the radius the
// light should stay inside (0 = no limit). Every mark stays within its target and is gone in about half a second.
const SIG = FX.sig = FX.sig || {};
const capR = (cap, d) => (cap > 0 ? cap : d);
// 阿拾 亂揮: three wild swipes, none of them the same — a raincoat sleeve flailing, not a sword
SIG.ashi = (x, y, p, a, col, o, cap) => {
  const r = capR(cap, 70), hot = FX.light(col, 0.5), cuts = [];
  for (let i = 0; i < 3; i++) {
    const t = -0.85 + R(-0.38, 0.38) + (i - 1) * 0.16, L = r * R(1.4, 1.85), off = (i - 1) * r * 0.36 + R(-10, 10);
    cuts.push({ t, L, ox: -Math.sin(t) * off + R(-8, 8), oy: Math.cos(t) * off + R(-6, 6), w: R(11, 16) + 5 * p, d: i * 0.03 + R(0, 0.015), bend: R(-0.5, 0.5) });
  }
  draw((g, u, tt) => {
    for (const c of cuts) {
      const k = (tt - c.d) / 0.06; if (k <= 0) continue;
      const al = tt - c.d < 0.16 ? 1 : Math.max(0, 1 - (tt - c.d - 0.16) / 0.2);
      if (al <= 0) continue;
      const dx = Math.cos(c.t) * c.L / 2, dy = Math.sin(c.t) * c.L / 2, cx = x + c.ox, cy = y + c.oy;
      blade(g, cx - dx, cy - dy, cx + dx + Math.sin(c.t) * c.bend * 12, cy + dy - Math.cos(c.t) * c.bend * 12, c.w, c === cuts[1] ? hot : col, al * 0.95, Math.min(1, k), 0.7);
    }
  }, 0.4);
  for (let i = 0; i < FX.n(5); i++) {                 // rain flicked off the sleeve
    const b = a + R(-1, 1), v = R(260, 520);
    E({ img: tint(T.spark, '#cfe3ec'), x: x + R(-12, 12), y: y + R(-12, 12), vx: Math.cos(b) * v, vy: Math.sin(b) * v - 60, life: R(0.18, 0.3), size: R(4, 6), size1: 1, stretch: 0.05, drag: 5, grav: 700, asp: 1.3 });
  }
};
// 蜜姊 拍拍: a flat palm print pressed onto it (squashed oval and four finger pads), torn paper bits flying off
SIG.mi = (x, y, p, a, col, o, cap) => {
  const r = capR(cap, 70) * 0.78, rot = a + Math.PI / 2;
  draw((g, u, tt) => {
    const press = tt < 0.07 ? 1.25 - 0.25 * eo(tt / 0.07) : 1, al = tt < 0.14 ? 1 : Math.max(0, 1 - (tt - 0.14) / 0.2);
    if (al <= 0) return;
    g.translate(x, y); g.rotate(rot); g.scale(press, 1 / press);
    g.globalAlpha = 0.32 * al; g.fillStyle = FX.light(col, 0.35);   // the print: a pale squashed palm and four pads
    g.beginPath(); g.ellipse(0, r * 0.12, r * 0.62, r * 0.4, 0, 0, TAU); g.fill();
    for (let i = 0; i < 4; i++) { const fx = (i - 1.5) * r * 0.3; g.beginPath(); g.ellipse(fx, -r * 0.42 - (i === 1 || i === 2 ? 8 : 0), r * 0.12, r * 0.2, 0, 0, TAU); g.fill(); }
    g.globalAlpha = 0.9 * al; g.lineWidth = 4; g.strokeStyle = FX.light(col, 0.55); g.setLineDash([10, 6]);
    g.beginPath(); g.ellipse(0, r * 0.12, r * 0.62, r * 0.4, 0, 0, TAU); g.stroke(); g.setLineDash([]);
  }, 0.4, { layer: 'normal' });
  const paper = ['#efe6d2', '#e4d7bd', FX.light(col, 0.6)];
  for (let i = 0; i < FX.n(6 + 4 * p); i++) {        // paper bits
    const b = a + Math.PI + R(-1.3, 1.3), v = R(220, 460);
    E({ img: tint(T.scrap, paper[i % 3]), x: x + R(-14, 14), y: y + R(-14, 14), vx: Math.cos(b) * v, vy: Math.sin(b) * v - 220, life: R(0.55, 0.85),
      size: R(12, 18), grav: 900, drag: 2.2, rot: R(0, 6), vr: R(-9, 9), layer: 'normal', fp: 2.5, fin: 0, asp: 1.3 });
  }
};
// 晴哥 槍托: one short straight knock (the rifle butt, no sweep), glass from a medicine bottle glinting as it falls
SIG.qing = (x, y, p, a, col, o, cap) => {
  const r = capR(cap, 70), L = r * 1.05, nx = Math.cos(a), ny = Math.sin(a);
  draw((g, u, tt) => {
    const k = eo(Math.min(1, tt / 0.05)), al = tt < 0.08 ? 1 : Math.max(0, 1 - (tt - 0.08) / 0.14);
    if (al <= 0) return;
    const x0 = x - nx * L * 0.75, y0 = y - ny * L * 0.75, x1 = x0 + nx * L * k, y1 = y0 + ny * L * k;
    g.lineCap = 'butt';
    for (const [w, c, aa] of [[16, col, 0.55], [6, '#ffffff', 0.9]]) {
      g.globalAlpha = al * aa; g.strokeStyle = c; g.lineWidth = w;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    g.globalAlpha = al * 0.8; g.lineWidth = 5; g.strokeStyle = col;   // the stop: a short bar across the end of the knock
    g.beginPath(); g.moveTo(x1 - ny * 18, y1 + nx * 18); g.lineTo(x1 + ny * 18, y1 - nx * 18); g.stroke();
  }, 0.26);
  const glass = ['#cfeee6', '#a9d8cf', '#d9a55a'];
  for (let i = 0; i < FX.n(7); i++) {                // bottle glass: little shards, and a glint now and then
    const b = a + R(-1.1, 1.1) - 0.5, v = R(200, 420), life = R(0.5, 0.75);
    const q = E({ img: tint(T.chip[i % 3], glass[i % 3]), x: x + R(-8, 8), y: y + R(-8, 8), vx: Math.cos(b) * v, vy: Math.sin(b) * v - 160, life,
      size: R(7, 11), grav: 1300, drag: 1.2, rot: R(0, 6), vr: R(-16, 16), layer: 'normal', fp: 3, fin: 0, asp: 0.6 });
    if (q && i % 2 === 0) E({ img: tint(T.dot, '#ffffff'), x: q.x + q.vx * 0.12, y: q.y + q.vy * 0.12 + 0.5 * 1300 * 0.0144, life: 0.12, size: 14, size1: 2, delay: 0.1 + R(0, 0.12), fin: 0, fp: 2 });
  }
};
// 老鍾 刺拳: strips of receipt fly out of the blow, and a little tally counter over it clicks up one
SIG.zhong = (x, y, p, a, col, o, cap) => {
  const r = capR(cap, 70);
  for (let i = 0; i < FX.n(4 + 2 * p); i++) {        // receipt strips, cream paper with printed lines
    const b = a + R(-0.9, 0.9) - 0.35, v = R(300, 560);
    E({ img: T.receipt, x: x + R(-10, 10), y: y + R(-10, 10), vx: Math.cos(b) * v, vy: Math.sin(b) * v - 200, life: R(0.55, 0.8),
      size: R(26, 36), grav: 800, drag: 2.4, rot: b + Math.PI / 2 + R(-0.4, 0.4), vr: R(-7, 7), layer: 'normal', fp: 2.5, fin: 0, asp: 0.32 });
  }
  const n = FX._zhongClick = ((FX._zhongClick || 0) + 1) % 1000, prev = (n + 999) % 1000;
  const cx = x - r * 1.0, cy = y + r * 0.35;          // beside the body, toward us: clear of its bar, its name and the number
  draw((g, u, tt) => {
    const al = tt < 0.42 ? Math.min(1, tt / 0.05) : Math.max(0, 1 - (tt - 0.42) / 0.18), roll = eo(Math.min(1, Math.max(0, (tt - 0.04) / 0.12)));
    if (al <= 0) return;
    // a hand tally counter (the steel kind a doorman clicks): knob on top, white number wheels — a prop, not a game number
    const w = 58, h = 30, pop = tt < 0.08 ? 1.15 - 0.15 * (tt / 0.08) : 1, push = tt < 0.1 ? 4 * Math.sin(tt / 0.1 * Math.PI) : 0;
    g.globalAlpha = al; g.translate(cx, cy); g.scale(pop, pop); g.rotate(-0.12);
    g.fillStyle = '#9b988f'; g.fillRect(-4, -h / 2 - 12 + push, 8, 10);                          // the knob, pressed
    g.beginPath(); g.arc(0, -h / 2 - 13 + push, 6, 0, TAU); g.fill();
    g.fillStyle = '#c9c5ba'; rrect(g, -w / 2, -h / 2, w, h, 9); g.fill();
    g.lineWidth = 2; g.strokeStyle = '#4a4740'; rrect(g, -w / 2, -h / 2, w, h, 9); g.stroke();
    g.fillStyle = '#f4f1e8'; g.fillRect(-w / 2 + 7, -h / 2 + 6, w - 14, h - 12);
    g.save(); g.beginPath(); g.rect(-w / 2 + 7, -h / 2 + 6, w - 14, h - 12); g.clip();
    g.font = '900 15px ' + (typeof FONT !== 'undefined' ? FONT : 'sans-serif'); g.textAlign = 'center'; g.textBaseline = 'middle';
    const a3 = String(prev).padStart(3, '0'), b3 = String(n).padStart(3, '0'), dh = h - 12;
    for (let i = 0; i < 3; i++) {
      const dx = (i - 1) * 14, moving = a3[i] !== b3[i];
      g.fillStyle = '#2a2721';
      if (moving) { g.fillText(a3[i], dx, 1 - roll * dh); g.fillText(b3[i], dx, 1 + (1 - roll) * dh); }
      else g.fillText(b3[i], dx, 1);
    }
    g.restore();
  }, 0.62, { layer: 'normal' });
};
SIG.zhong.tiers = [0, 1];                             // 刺拳 and 我處理 (a hook: the same hand, the same receipts)

// 中文名字也能叫
const ZH = { 拳: 'punch', 爪: 'claw', 斬: 'slash', 刺: 'pierce', 針: 'pierce', 彈: 'shot', 補血: 'heal', 回血: 'heal', 護盾: 'shieldUp', 護盾張開: 'shieldUp',
  護盾被打: 'shieldHit', 流血: 'bleed', 流血跳: 'bleed', 灼燒: 'burn', 灼燒跳: 'burn', 弱化: 'weak', 破綻: 'opening', 慢: 'slow', 緩速: 'slow', 推條: 'pushBack',
  倒帶: 'pushBack', 蓋章: 'stamp', 記帳: 'stamp', 暖光: 'lamp', 燈: 'lamp', 倒下: 'down', 擊倒: 'ko', 閃開: 'dodge', 擋下: 'block', 預告: 'tele',
  敵人出手預告: 'tele', 全體攻擊預告: 'teleAll', 全體預告: 'teleAll', 蓄力: 'charge', 命中: 'hit', 重擊: 'heavy', 碎石: 'debris', 煙塵: 'dust', 閃光點: 'sparkle' };
for (const k in ZH) PR[k] = PR[ZH[k]];
FX.presetNames = ZH;
})();
