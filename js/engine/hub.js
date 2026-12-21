'use strict';
// ---- the modern-day street: a fixed view by the clock shop; nothing attacks here ----------------
// Roads run both ways; between them are blocks of buildings ringed by sidewalks. The clock shop on a corner is the way out.
function makeWorld() {
  const r = seeded(7), blds = [], lamps = [], folk = [], blocks = [];
  const cuts = [0];
  for (const c of ROADS) cuts.push(c - ROAD_W / 2, c + ROAD_W / 2);
  cuts.push(WORLD.w);
  const spans = [];
  for (let i = 0; i < cuts.length; i += 2) spans.push([cuts[i], cuts[i + 1]]);
  for (const [x0, x1] of spans) for (const [y0, y1] of spans) {
    const l = x0 ? WALK_W : 0, t = y0 ? WALK_W : 0, ri = x1 < WORLD.w ? WALK_W : 0, bo = y1 < WORLD.h ? WALK_W : 0;
    blocks.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, inner: !!(l && t && ri && bo),
      f: { x: x0 + l, y: y0 + t, w: x1 - x0 - l - ri, h: y1 - y0 - t - bo } });   // f: the buildings' footprint
  }
  const roofs = ['#3c4150', '#454a5c', '#4d4656', '#3f4a4c', '#514a44', '#40463f'];
  const house = (x, y, w, h, kind) => blds.push({ x, y, w, h, kind: kind || '', hgt: kind === 'shop' ? 48 : 28 + r() * 26,
    color: roofs[Math.floor(r() * roofs.length)], seed: Math.floor(r() * 1e6) });
  for (const B of blocks) {
    const F = B.f;
    if (F.x < DOOR.x && DOOR.x < F.x + F.w && F.y < DOOR.y && DOOR.y < F.y + F.h + WALK_W) {   // the clock shop's block
      house(F.x, F.y + F.h - 170, 196, 170, 'shop');
      house(F.x, F.y, 196, F.h - 178, 'home');
      house(F.x + 204, F.y, F.w - 204, 240);
      house(F.x + 204, F.y + 248, F.w - 204, F.h - 248, 'store');
      continue;
    }
    const cut = 0.4 + r() * 0.2, gap = 8;
    const parts = F.w >= F.h
      ? [[F.x, F.y, F.w * cut - gap / 2, F.h], [F.x + F.w * cut + gap / 2, F.y, F.w * (1 - cut) - gap / 2, F.h]]
      : [[F.x, F.y, F.w, F.h * cut - gap / 2], [F.x, F.y + F.h * cut + gap / 2, F.w, F.h * (1 - cut) - gap / 2]];
    for (const [x, y, w, h] of parts) {
      if (Math.max(w, h) > 360 && r() < 0.7) {                 // a long one becomes two
        if (w >= h) { house(x, y, w / 2 - 4, h); house(x + w / 2 + 4, y, w / 2 - 4, h); }
        else { house(x, y, w, h / 2 - 4); house(x, y + h / 2 + 4, w, h / 2 - 4); }
      } else house(x, y, w, h);
    }
  }
  const nearCorner = v => ROADS.some(c => Math.abs(v - c) < ROAD_W / 2 + WALK_W + 30);
  for (const c of ROADS) for (const sd of [-1, 1]) {           // street lamps along every sidewalk, not at the corners
    const off = c + sd * (ROAD_W / 2 + WALK_W / 2);
    for (let v = 160; v < WORLD.w - 100; v += 300) if (!nearCorner(v)) { lamps.push({ x: off, y: v }); lamps.push({ x: v, y: off }); }
  }
  const inner = blocks.filter(B => B.inner);
  for (let i = 0; i < 10; i++) {                                // townsfolk walking round the blocks
    const B = inner[i % inner.length], look = FOLK_LOOK[i % FOLK_LOOK.length];
    const loop = { x: B.x + WALK_W / 2, y: B.y + WALK_W / 2, w: B.w - WALK_W, h: B.h - WALK_W };
    const f = { loop, t: r() * 2 * (loop.w + loop.h), sp: (24 + r() * 22) * (r() < 0.5 ? -1 : 1), color: look[0], ears: look[1], gear: look[2], gc: look[3],
      line: FOLK_LINES[i % FOLK_LINES.length], say: 0, cd: 0, walk: r() * 6, x: 0, y: 0 };
    Object.assign(f, folkPos(f));
    folk.push(f);
  }
  const scooter = { x: 1560, y: 1062, w: 66, h: 28 };          // the delivery scooter, parked by the shop
  const trail = [];                              // the two followers walk where the leader walked
  for (let i = 0; i < 40; i++) trail.push({ x: START.x, y: START.y + (40 - i) * 6 });
  return { px: START.x, py: START.y, face: { x: 0, y: -1 }, trail, blocks, blds, lamps, folk, scooter,
    solid: blds.concat([scooter]), walk: 0, near: false, board: { x: 1306, y: 1052, w: 34, h: 40 }, talk: null, talkI: [0, 0, 0] };
}
// Where a townsperson is on its walk round the block.
function folkPos(f) {
  const R = f.loop, per = 2 * (R.w + R.h);
  let t = ((f.t % per) + per) % per;
  if (t < R.w) return { x: R.x + t, y: R.y };
  t -= R.w; if (t < R.h) return { x: R.x + R.w, y: R.y + t };
  t -= R.h; if (t < R.w) return { x: R.x + R.w - t, y: R.y + R.h };
  t -= R.w; return { x: R.x, y: R.y + R.h - t };
}
// ---- the present day: tap a place or a teammate (the menu is HTML now: js/ui/world-hub.js) ----------------------
function toHubScreen(x, y) { const c = camPos(); return { x: (x - c.x) * c.z, y: (y - c.y) * c.z }; }
function menuRect() { return { x: -1000, y: -1000, w: 0, h: 0 }; }   // the old canvas menu is gone; kept so old tests still run
const ripple = id => RIPPLES.some(q => q.id === id && cleared.has(q.node));
// How someone looks from above: their colour and ears (the story's cast, then the battle kit).
function hubLook(id) {
  const c = CAST[id] || {}, p = (typeof PARTY !== 'undefined' && PARTY.find(q => q.id === id)) || {};
  return { color: c.color || p.color || '#a9a291', ears: c.ears || p.ears || 'round', helmet: !!c.helmet };
}
// The team by the shop door: who stands where. 阿拾 sits on the steps when he guards the back (壓陣).
function hubCrew() {
  const team = (DD.Game && DD.Game.team ? DD.Game.team() : ['ashi', 'mi', 'qing']).filter(Boolean).slice(0, 3);
  const anchor = DD.Game && DD.Game.anchor ? DD.Game.anchor() : null;
  const at = [[1], [0, 2], [0, 1, 2]][Math.max(0, team.length - 1)] || [];
  const out = team.map((id, n) => ({ id, x: HUB_SPOTS[at[n]].x, y: HUB_SPOTS[at[n]].y, look: hubLook(id), n }));
  if (anchor && !team.includes(anchor)) out.push({ id: anchor, x: HUB_STEP.x, y: HUB_STEP.y, look: hubLook(anchor), sit: true, n: out.length });
  return out;
}
// The places you can tap on the street, each with a tag over it (screen space).
function hubTags() {
  const w = G.world, c = camPos(), out = [];
  const open = k => typeof uiFeat !== 'function' || uiFeat(k);
  const spots = [
    { id: 'shop', label: '舊鐘錶行', sub: '時光相簿', gold: true, top: true, b: w.blds.find(b => b.kind === 'shop') },
    { id: 'home', label: '租屋處', sub: open('home') ? '養成' : '還沒開門', off: !open('home'), b: w.blds.find(b => b.kind === 'home') },
    { id: 'store', label: '雜貨店', sub: '之後開放', off: true, b: w.blds.find(b => b.kind === 'store') },
    { id: 'board', label: '委託板', sub: open('board') ? '委託' : '還沒有便條', off: !open('board'), top: true, b: w.board },
  ];
  const keep = typeof hubKeepOut === 'function' ? hubKeepOut() : [];
  const GAP = 24;                                // tags keep at least this far apart, and out from under the HUD
  const hit = (a, b, m) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
  ctx.font = '900 25px ' + FONT;
  for (const sp of spots) {
    if (!sp.b) continue;
    const x0 = Math.max(0, (sp.b.x - c.x) * c.z), x1 = Math.min(W, (sp.b.x + sp.b.w - c.x) * c.z);
    const y0 = Math.max(0, (sp.b.y - c.y) * c.z), y1 = Math.min(H, (sp.b.y + sp.b.h - c.y) * c.z);
    if (x1 - x0 < 30 || y1 - y0 < 20) continue;
    ctx.font = '500 22px ' + FONT;
    const sw = ctx.measureText(sp.sub).width;
    ctx.font = '900 25px ' + FONT;
    const tw = Math.max(ctx.measureText(sp.label).width, sw) + 44, th = 70;
    const ax = (x0 + x1) / 2, bottom = sp.top ? y0 - 14 : (y0 + y1) / 2 + th / 2;
    const base = { x: clamp(ax - tw / 2, 10, W - tw - 10), y: bottom - th, w: tw, h: th };
    const free = r => r.y >= 10 && r.y + r.h <= H - 10 && r.x >= 4 && r.x + r.w <= W - 4 &&
      !out.some(o => hit(r, o.r, GAP)) && !keep.some(k => hit(r, k, 0));
    // where it could go instead: beside or above / below each tag already placed, or a step away; the nearest free one
    const cands = [[0, 0], [0, -(th + GAP)], [-(tw + GAP), 0], [tw + GAP, 0], [0, th + GAP]].map(([dx, dy]) => ({ x: base.x + dx, y: base.y + dy }));
    for (const o2 of out) cands.push({ x: o2.r.x - GAP - tw, y: base.y }, { x: o2.r.x + o2.r.w + GAP, y: base.y }, { x: base.x, y: o2.r.y - GAP - th }, { x: base.x, y: o2.r.y + o2.r.h + GAP },
      { x: o2.r.x - GAP - tw, y: o2.r.y }, { x: o2.r.x + o2.r.w + GAP, y: o2.r.y });
    let r = cands.map(q => ({ x: q.x, y: q.y, w: tw, h: th })).filter(free).sort((a, b) => Math.hypot(a.x - base.x, a.y - base.y) - Math.hypot(b.x - base.x, b.y - base.y))[0] || null;
    if (!r) { r = base; r.y = Math.max(10, r.y); }
    const moved = r.x !== base.x || r.y !== base.y;
    out.push(Object.assign({}, sp, { r, ax: moved ? clamp(ax, r.x + 20, r.x + r.w - 20) : ax, top: sp.top && !moved, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } }));
  }
  return out;
}
// A little line at the bottom (之後開放 and the like): HTML when the screens are there.
function toast(str) { if (typeof uiToast === 'function') uiToast(str); else G.toast = { s: str, t: 0 }; }
function tapHub(p) {
  const tags = hubTags();
  for (const t of tags) if (inRect(p, t.r)) return tapSpot(t.id);
  const c = camPos(), crew = hubCrew();
  for (const m of crew) {
    const q = toHubScreen(m.x, m.y - 16);
    if (dist(p.x, p.y, q.x, q.y) < 44 * c.z) return talk(m.n);
  }
  for (const t of tags) if (inRect(p, t.box)) return tapSpot(t.id);   // the building itself
}
function tapMenu(i) {                            // (old menu indexes, for old tests)
  if (i === 0) return openAlbum();
  if (i === 2) return openFiles();
  if (i === 1) return DD.UI.has('team') ? DD.UI.open('team') : toast('現在就是這三個人。');
  return DD.UI.has('bag') ? DD.UI.open('bag') : toast('還沒有東西。');
}
function tapSpot(id) {
  if (id === 'shop') { DD.sfx('ui_tap'); return openAlbum(); }
  const gate = (k, fn, no) => (typeof uiFeatTry === 'function' ? uiFeatTry(k, fn) : (DD.sfx('ui_tap'), fn ? fn() : toast(no)));
  if (id === 'home') return gate('home', () => { DD.sfx('ui_open'); DD.UI.has('roster') ? DD.UI.open('roster') : toast('還沒準備好。'); });
  if (id === 'board') return gate('board', () => { DD.sfx('ui_open'); DD.UI.open('tasks', { tab: 'board' }); });
  return gate('store', null, '老闆還沒開門。');
}
// Tap a teammate: a line of theirs over their head (random, never the same one twice in a row).
function talk(n) {
  const w = G.world, m = hubCrew()[n];
  if (!m) return;
  const lines = HUB_TALK[m.sit ? m.id + '_anchor' : m.id] || HUB_TALK[m.id] || ['……'];
  w.lastLine = w.lastLine || {};
  let i = Math.floor(Math.random() * lines.length);
  if (lines.length > 1 && i === w.lastLine[m.id]) i = (i + 1) % lines.length;
  w.lastLine[m.id] = i;
  w.talk = { n, id: m.id, x: m.x, y: m.y, s: lines[i], t: 3 };
  DD.sfx('ui_tap');
}
function folkLine(f) {
  const rip = RIPPLES.filter(q => cleared.has(q.node));
  return rip.length && Math.random() < 0.5 ? rip[Math.floor(Math.random() * rip.length)].line : f.line;
}
function updateHub(dt) {
  const w = G.world, c = camPos(), VW = W / c.z, VH = H / c.z, P = HUB_SPOTS[1];
  for (const f of w.folk) {
    if (f.say > 0) f.say -= dt; else { f.t += f.sp * dt; f.walk += dt * 7; }   // they stop while they talk
    f.cd = Math.max(0, f.cd - dt);
    Object.assign(f, folkPos(f));
    const sp = toHubScreen(f.x, f.y - 80), keep = typeof hubKeepOut === 'function' ? hubKeepOut() : [];
    const seen = f.x > c.x + 60 && f.x < c.x + VW - 60 && f.y > c.y + 120 && f.y < c.y + VH - 120 &&
      !keep.some(k => sp.x > k.x - 120 && sp.x < k.x + k.w + 120 && sp.y > k.y - 20 && sp.y < k.y + k.h + 20);   // not under the HUD
    if (seen && f.say <= 0 && f.cd <= 0 && (dist(f.x, f.y, P.x, P.y) < TALK_R * 1.5 || Math.random() < dt * 0.12)) {
      f.say = 3.2; f.cd = 10 + Math.random() * 8; f.cur = folkLine(f);
    }
  }
  if (w.talk) { w.talk.t -= dt; if (w.talk.t <= 0) w.talk = null; }
  if (G.toast) { G.toast.t += dt; if (G.toast.t > 2.4) G.toast = null; }
}
