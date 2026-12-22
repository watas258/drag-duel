'use strict';
// ---- the hero's fighting poses ----------------------------------------------------------------
// Which way the hero faces and which pose it should be in right now.
function heroFrame() {
  const h = G.hero, A = G.act;
  let f = norm(L.look.x - h.x, L.look.y - h.y), pose = 'idle';
  if (G.state === 'aim' && ptr && ptr.mode === 'aim') {
    const px = ptr.x - ptr.sx, py = ptr.y - ptr.sy, raw = Math.hypot(px, py);
    if (raw >= PULL_MIN) { f = { x: -px / raw, y: -py / raw }; pose = raw < SKILL_SPLIT ? 's1' : 's2'; }
  }
  if (G.ultArmed || G.state === 'ult' || (A && A.kind === 'ult')) pose = 'ult';
  if (h.guard > 0) pose = 'guard';
  if (A && A.kind === 'move') {                  // wind up, then strike toward the target
    if (A.target) f = norm(A.target.x - h.x, A.target.y - h.y);
    pose = A.t < 0.18 ? ['idle', 's1', 's2'][A.tier] : 'hit' + A.tier;
  }
  return { f, pose };
}
// Where the two fists go for a pose: offsets from the head, plus `fw` along the facing and `sd` to the side.
// Some of the four stand and swing their own way (the same numbers as below: [ax, ay, fw, sd] for each fist).
// 阿拾 keeps his fists low and close, still not sure he should be here; 蜜姊 has the mitt up and the other paw low;
// 晴哥 holds a vial low and keeps one hand free; 老鍾 stands like a boxer, the knuckle duster in front.
const BT_POSE = {
  ashi: { idle: [[-118, 36, 20, 0], [112, 44, 24, 0]], s1: [[-14, 4, 128, -34], [14, 4, 128, 34]], s2: [[-40, 20, 190, -24], [128, 40, -24, 0]] },
  mi: { idle: [[-118, 74, 6, 0], [104, -46, 66, 0]], s1: [[-170, -20, 70, 0], [170, -20, 70, 0]], hit0: [[-70, 60, 10, 0], [0, 0, 205, 14]] },
  qing: { idle: [[-118, 60, 20, 0], [106, -14, 42, 0]], s1: [[-70, 50, 40, 0], [24, 4, 172, 8]], s2: [[-60, 40, 30, 0], [40, 0, 150, -10]] },
  zhong: { idle: [[-92, -22, 46, -10], [70, -46, 112, 12]], s1: [[0, 10, 125, -40], [0, 10, 125, 40]], s2: [[-70, 24, 20, 0], [0, 0, 212, 0]],
    hit0: [[-80, -10, 40, 0], [0, 0, 210, 10]] },
};
function poseFists(pose, f) {
  const h = G.hero, k = HERO_R / 74, s = { x: -f.y, y: f.x };
  const P = (ax, ay, fw, sd) => ({ x: h.x + (ax + f.x * fw + s.x * sd) * k, y: h.y + (ay + f.y * fw + s.y * sd) * k });
  const mb = G.party && G.party[G.active], own = mb && mb.P && BT_POSE[mb.P.id] && BT_POSE[mb.P.id][pose];
  if (own) return own.map(q => P(q[0], q[1], q[2], q[3]));
  switch (pose) {
    case 's1': return [P(-40, 20, 175, -30), P(125, 30, -10, 0)];    // lead fist thrust toward the target, back fist cocked
    case 's2': return [P(-120, -110, 0, 0), P(120, -110, 0, 0)];      // both fists raised high, either side of the head
    case 'ult': return [P(-190, -10, 0, 0), P(190, -10, 0, 0)];       // arms flung out wide
    case 'guard': return [P(0, 10, 125, -40), P(0, 10, 125, 40)];     // forearms up in front
    case 'hit0': return [P(-62, 30, 20, 0), P(0, 0, 200, 14)];        // a quick jab
    case 'hit1': return [P(-62, 30, 20, 0), P(0, 0, 215, 0)];         // a full throw
    case 'hit2': return [P(0, 0, 180, -22), P(0, 0, 180, 22)];        // both fists slam forward
    default: return [P(-105, -10, 40, 0), P(105, -10, 40, 0)];        // fists up either side of the head, ready
  }
}
function updateHero(dt) {
  const h = G.hero;
  h.flash = Math.max(0, h.flash - dt); h.hurt = Math.max(0, h.hurt - dt);
  h.guard = Math.max(0, h.guard - dt); h.dodgeT = Math.max(0, h.dodgeT - dt);
  h.atk = Math.max(0, h.atk - dt); h.enter = Math.max(0, h.enter - dt);
  const fr = heroFrame(), tg = poseFists(fr.pose, fr.f);
  if (!h.fl) { h.fl = { x: tg[0].x, y: tg[0].y }; h.fr = { x: tg[1].x, y: tg[1].y }; }
  const k = Math.min(1, dt * (G.act ? 26 : 16));
  h.fl.x += (tg[0].x - h.fl.x) * k; h.fl.y += (tg[0].y - h.fl.y) * k;
  h.fr.x += (tg[1].x - h.fr.x) * k; h.fr.y += (tg[1].y - h.fr.y) * k;
}
