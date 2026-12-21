'use strict';
// Enemy types. The simple ones only give hits / tele / move (one attack, every time). Anything else is optional:
//   acts:   [act, act, ...]  a fixed order it goes through (loops). An act:
//           { name, kind: 'hit' | 'all' | 'charge', hits: [16, ...], tele, effects: [{ type: 'bleed', turns: 3, on: 'hurt' }],
//             self: 6 (it cracks itself, never below 1), summon: 'lamp', deal: 50 (this act hits +50%), next: act (a charge's payoff),
//             run(e, act, B) (anything else, called when the act settles) }
//   phases: [{ below: 0.6, acts, deal: 25, taken: 20, reset: true, charge: act, enter(e, B) }]  (by hp share, checked after each hit)
//   hooks:  { spawn, beforeAct, afterAct, hurt, death, tick, memberTurn, foeAct }  see _notes/kit_api.md
//   ui:     { subBar(e) -> { v, color }, cell(e) -> { text, color } }
//   object: true  — takes a place in the row and can be hit, but never acts and is not on the bar (a lamp, an alarm)
//   counts: false — the wave is clear without it.  noAdj: never "next to" anything.  noStatus: statuses don't stick.
//   slot: 'last' — always stands in the right-most place.  boss: how it is drawn (DD.bossDeco).
const TYPES = {
  claw:  { name: '快爪', hp: 40, r: 52, color: '#c9a27a', hits: [12],   tele: 0.6,  move: '撲抓', spd: 3.8 },
  bite:  { name: '連咬', hp: 52, r: 56, color: '#97b27a', hits: [7, 7], tele: 0.55, move: '連咬兩口', spd: 4.6 },
  stomp: { name: '重踏', hp: 96, r: 74, color: '#b48aa0', hits: [28],   tele: 1.0,  move: '重踏', spd: 6.2 },
  // chapter bosses (boss: how it is drawn)
  crag:  { name: '裂石獸', hp: 170, r: 92, color: '#9c7a5c', hits: [14, 18], tele: 1.0, move: '連踏', spd: 6.6, boss: 'crag' },
  tide:  { name: '浪爪', hp: 130, r: 86, color: '#5f8fa8', hits: [7, 7, 7], tele: 0.55, move: '三連爪', spd: 3.9, boss: 'tide' },
  zero:  { name: '零點', hp: 150, r: 84, color: '#3a4560', hits: [9, 9, 11], tele: 0.7, move: '校正', spd: 4.5, boss: 'zero' },
  // ---- stand-ins: chapter one's data can name them now; K3 replaces them with the real thing (js/kits/foes.js) ----
  // 回來的: a rough version that already uses every enemy feature (attack order, on-everyone, charge, phases, a summoned object)
  back:  { name: '回來的', hp: 300, r: 96, color: '#8a8478', move: '抱一下', spd: 5.0, boss: 'back', noEyes: true, hits: [16], tele: 0.8,
    acts: [
      { name: '抱一下', hits: [16], tele: 0.8, self: 6, effects: [{ type: 'bleed', turns: 3, on: 'hurt' }] },
      { name: '抱一下', hits: [16], tele: 0.8, self: 6, effects: [{ type: 'bleed', turns: 3, on: 'hurt' }] },
      { name: '留一盞燈', kind: 'all', hits: [10], tele: 0.9, summon: 'lamp' },
    ],
    phases: [
      { below: 0.6, deal: 25, taken: 20, reset: true, say: '懷裡的東西掉下來了' },
      { below: 0.3, deal: 50, taken: 20, say: '綁帶斷了',
        charge: { name: '回家', kind: 'all', hits: [14], tele: 1.0, self: 12 },
        acts: [
          { name: '抱一下', hits: [16], tele: 0.8, self: 6, effects: [{ type: 'bleed', turns: 3, on: 'hurt' }] },
          { name: '抱一下', hits: [16], tele: 0.8, self: 6, effects: [{ type: 'bleed', turns: 3, on: 'hurt' }] },
          { name: '要回家了', kind: 'charge', next: { name: '回家', kind: 'all', hits: [14], tele: 1.0, self: 12 } },
        ] },
    ] },
  // 小夜燈: put down by 回來的. It never acts; while it is lit, every member heals 3 on their turn and 回來的 heals 5 when it acts.
  lamp:  { name: '小夜燈', hp: 20, r: 40, color: '#f2c27a', object: true, counts: false, noAdj: true, noStatus: true, slot: 'last', move: '',
    hooks: {
      memberTurn(e, m, B) { B.heal(m, 3, { quiet: true, from: e }); },
      foeAct(e, actor, act, B) { if (actor !== e && actor.T.boss) B.healFoe(actor, 5); },
    } },
  wildshi: { name: '暴走的阿拾', hp: 120, r: 70, color: '#b9a68c', hits: [10, 10], tele: 0.7, move: '亂揮', spd: 4.2 },
};
// one registry: DD.data.foes is TYPES itself, so `DD.data.foes.back = {...}` and `TYPES.back = {...}` are the same thing
Object.assign(TYPES, DD.data.foes || {});
DD.data.foes = TYPES;
