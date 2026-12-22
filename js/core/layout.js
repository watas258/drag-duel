'use strict';
// Two layouts: portrait (phone held upright) and landscape (phone turned sideways, or a computer).
const LAYOUTS = {
  portrait: {
    W: 720, H: 1280,
    ARENA: { l: 24, r: 696, t: 130, b: 1096 },                 // walls the moves bounce off
    HOME: { x: 196, y: 930 }, HERO_R: 74,                       // the hero's head: big, lower left, seen from behind
    // the enemy row, the right one farther away. The right-most place keeps r + 40 from the arena's edge even for a
    // 重踏, so its bar, a kit's cell on it and its name stay inside the frame.
    SLOTS: [{ x: 318, y: 336, s: 1 }, { x: 466, y: 372, s: 1 }, { x: 592, y: 452, s: 0.82 }, { x: 592, y: 452, s: 0.82 }],
    SLOTS4: [{ x: 140, y: 318, s: 0.88 }, { x: 288, y: 344, s: 0.92 }, { x: 436, y: 376, s: 0.9 }, { x: 584, y: 446, s: 0.8 }], // four in the row
    guest: { x: 650, y: 610 },                                // the helper on the side (node.guest)
    MID_X: 360, DEF: { l: 38, r: 682, t: 194, b: 1082 }, CURSOR_HOME: { x: 360, y: 740 },
    PANEL: { x: 30, y: 452, w: 214, row: 92 },                 // the party's status bars
    hintX: 360, hintY: 100, kitX: 690, kitY: [1140, 1186, 1232], bannerY: 605,
    aimFrom: { x: 470, y: 800 },                              // pull directions are measured from here when picking a target
    label: { dx: 196, dy: -150 }, look: { x: 460, y: 380 },     // skill name beside the hero; where the hero faces when idle
    cut: { x: 696, y: 1186 },                                 // a move's name plate slides in here
    tl: { x0: 50, x1: 630, y: 152 },                          // the action bar along the top
    hub: { z: 1.25, fx: 1450, fy: 1010, title: { x: 36, y: 60 }, menu: { x: 30, y: 1150, w: 660, h: 92 } },   // the present-day screen
    partyEx: { x: 476, y: 812, w: 214, row: 92 },
    story: { box: { x: 26, y: 924, w: 668, h: 262 }, bust: [{ x: 196, y: 742, k: 1.3 }, { x: 524, y: 742, k: 1.3 }], skip: { x: 548, y: 124, w: 144, h: 54 } },
    intro: [{ x: 360, y: 790, k: 0.95 }, { x: 170, y: 1000, k: 0.75 }, { x: 560, y: 950, k: 0.75 }], introHintY: 200, // the leader in the middle
  },
  landscape: {
    W: 1280, H: 720,
    ARENA: { l: 20, r: 1260, t: 84, b: 632 },
    HOME: { x: 214, y: 500 }, HERO_R: 64,
    SLOTS: [{ x: 760, y: 330, s: 1 }, { x: 930, y: 290, s: 1 }, { x: 1100, y: 370, s: 0.85 }, { x: 1100, y: 370, s: 0.85 }],
    SLOTS4: [{ x: 680, y: 340, s: 0.92 }, { x: 835, y: 300, s: 0.95 }, { x: 990, y: 320, s: 0.92 }, { x: 1140, y: 392, s: 0.8 }],
    guest: { x: 1194, y: 552 },
    MID_X: 640, DEF: { l: 34, r: 1246, t: 140, b: 620 }, CURSOR_HOME: { x: 640, y: 400 },
    PANEL: { x: 22, y: 122, w: 214, row: 88 },
    hintX: 680, hintY: 44, kitX: 1250, kitY: [660, 700], bannerY: 540,
    aimFrom: { x: 930, y: 600 },
    label: { dx: 180, dy: -120 }, look: { x: 930, y: 320 },
    cut: { x: 1256, y: 672 },
    tl: { x0: 420, x1: 1110, y: 94 },
    hub: { z: 1.15, fx: 1480, fy: 1030, title: { x: 36, y: 44 }, menu: { x: 300, y: 628, w: 680, h: 76 } },
    partyEx: { x: 1046, y: 300, w: 214, row: 88 },
    story: { box: { x: 150, y: 494, w: 980, h: 200 }, bust: [{ x: 330, y: 362, k: 1.0 }, { x: 950, y: 362, k: 1.0 }], skip: { x: 1112, y: 120, w: 144, h: 54 } },
    intro: [{ x: 640, y: 450, k: 0.8 }, { x: 330, y: 540, k: 0.65 }, { x: 950, y: 525, k: 0.65 }], introHintY: 56,
  },
};
// ---- canvas, scaling and layout -------------------------------------------------------------
const cvs = document.getElementById('c');
const ctx = cvs.getContext('2d');
let dpr = 1, scale = 1, offX = 0, offY = 0, vw = 0, vh = 0;
let ptr = null;                                  // the one finger we follow
let G = null;
let paused = true;
let LAND = false, L = null, W = 720, H = 1280, ARENA, HOME, HERO_R, SLOTS, MID_X, DEF, CURSOR_HOME, ZONES, PANEL;
function applyLayout(land) {
  const old = L;
  LAND = land;
  L = LAYOUTS[land ? 'landscape' : 'portrait'];
  ({ W, H, ARENA, HOME, HERO_R, SLOTS, MID_X, DEF, CURSOR_HOME, PANEL } = L);
  ZONES = { dodge: { l: DEF.l, r: MID_X - 14, t: DEF.t, b: DEF.b }, block: { l: MID_X + 14, r: DEF.r, t: DEF.t, b: DEF.b } };
  if (old && old !== L && G) relayout(old);
}
// The phone turned mid-game: move everything to its place in the new layout.
function relayout(old) {
  const fx = x => x / old.W * W, fy = y => y / old.H * H;
  const h = G.hero;
  h.x = HOME.x; h.y = HOME.y; h.fl = null; h.fr = null;
  G.cursor.x = CURSOR_HOME.x; G.cursor.y = CURSOR_HOME.y; G.cursor.homing = false;
  placeEnemies(G.enemies);
  for (const e of G.enemies) { e.x = e.tx; e.y = e.ty; }
  if (G.def) for (const c of G.def.circles) {
    const Z = ZONES[c.kind];
    c.x = clamp(fx(c.x), Z.l + c.r, Z.r - c.r); c.y = clamp(fy(c.y), Z.t + c.r, Z.b - c.r);
  }
  if (G.state === 'ult') { G.ult = null; G.state = 'aim'; }      // a half-drawn ultimate starts over (still armed)
  if (G.act && G.act.u) G.act.u.pts = G.act.u.pts.map(q => ({ x: fx(q.x), y: fy(q.y) }));
  if (G.intro) G.intro.pts = [];                 // the members and bubbles are placed from the layout every frame
  G.parts = []; G.texts = []; G.rings = [];
}
function resize() {
  const oldScale = scale;
  vw = window.innerWidth; vh = window.innerHeight;
  const land = vw > vh * 1.05;
  const changed = !L || land !== LAND;
  if (changed) applyLayout(land);
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  cvs.style.width = vw + 'px'; cvs.style.height = vh + 'px';
  cvs.width = Math.round(vw * dpr); cvs.height = Math.round(vh * dpr);
  scale = Math.min(vw / W, vh / H);
  offX = (vw - W * scale) / 2; offY = (vh - H * scale) / 2;
  if (ptr && (scale !== oldScale || changed)) ptr = null; // the finger's start point no longer matches: start over
}
resize();
window.addEventListener('resize', resize);
function toLogical(e) {
  const b = cvs.getBoundingClientRect();
  return { x: (e.clientX - b.left - offX) / scale, y: (e.clientY - b.top - offY) / scale };
}
function toScreen(x, y) {
  const b = cvs.getBoundingClientRect();
  return { x: b.left + offX + x * scale, y: b.top + offY + y * scale };
}
