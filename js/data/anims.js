'use strict';
// Each attack scene: how long it lasts and when its strikes land (seconds from the start).
//   lunge: how far toward the target the hero moves (0..1), reaching it at `peak`; leap: jumps in an arc;
//   big: heavy hits (more shake and a shock ring); cut: the ultimate's full-screen title plays first; step: gap between targets.
//   strike: who each strike lands on (see DD.strikeModes in js/engine/moves.js):
//     once    every target at hit[0] (the main one takes dmg, the others side)       — the default for moves
//     each    every hit time on the main target                                      (碎石)
//     spread  hit j on target j                                                      (三連風)
//     pierce2 hit[0] on the main target, hit[1] on the others                        (穿風)
//     eachAll every hit time on every target                                         (旋風, 收拾乾淨)
//     step    one target after another, `step` apart                                 — the default for ultimates
//     chainMul like step, each takes dmg × how many were linked                      (萬棘)
//   fx: draw this scene with another style's effect until it has its own (FX.act[style] wins when registered)
const ANIM = {
  dash:    { dur: 0.95, hit: [0.42], lunge: 0.62, peak: 0.4 },
  slash:   { dur: 0.9, hit: [0.46], lunge: 0.1, peak: 0.3 },
  spike:   { dur: 0.9, hit: [0.44], lunge: 0.08, peak: 0.3 },
  shards:  { dur: 1.15, hit: [0.44, 0.58, 0.72], lunge: 0.1, peak: 0.3, strike: 'each' },
  slam:    { dur: 1.25, hit: [0.62], lunge: 0.55, peak: 0.6, leap: true, big: true },
  gust:    { dur: 1.0, hit: [0.42, 0.52], lunge: 0.1, peak: 0.3, strike: 'pierce2' },
  blades:  { dur: 1.1, hit: [0.46, 0.56, 0.66], lunge: 0.1, peak: 0.3, strike: 'spread' },
  vines:   { dur: 1.1, hit: [0.55], lunge: 0.05, peak: 0.3 },
  burst:   { dur: 1.15, hit: [0.6], lunge: 0.1, peak: 0.3, big: true },
  crack:   { dur: 1.7, hit: [1.0], step: 0.12, cut: 0.8, big: true },
  tornado: { dur: 2.0, hit: [0.95, 1.2, 1.45], cut: 0.8, big: true, strike: 'eachAll' },
  chain:   { dur: 1.7, hit: [1.0], step: 0.14, cut: 0.8, big: true, strike: 'chainMul' },
  // ---- the four new members' stand-in scenes (their kits and F can give them their own effects) ----
  flurry:  { dur: 1.15, hit: [0.4, 0.54, 0.68, 0.82], lunge: 0.55, peak: 0.36, strike: 'each', fx: 'dash' },   // 阿拾 追打
  swing:   { dur: 0.95, hit: [0.44], lunge: 0.6, peak: 0.4, fx: 'dash' },                                       // 亂揮
  brace:   { dur: 1.0, hit: [0.5], lunge: 0.4, peak: 0.42, big: true, fx: 'slam' },                             // 硬接
  paw:     { dur: 0.95, hit: [0.42], lunge: 0.58, peak: 0.38, fx: 'dash' },                                     // 蜜姊 拍拍
  sweep:   { dur: 1.25, hit: [0.5, 0.8], lunge: 0.12, peak: 0.3, strike: 'eachAll', fx: 'blades' },             // 收拾乾淨
  maul:    { dur: 1.25, hit: [0.46, 0.64, 0.82], lunge: 0.6, peak: 0.38, strike: 'each', big: true, fx: 'dash' },// 還給你
  butt:    { dur: 0.9, hit: [0.42], lunge: 0.55, peak: 0.38, fx: 'dash' },                                      // 晴哥 槍托
  aid:     { dur: 0.85, hit: [0.42], lunge: 0, peak: 0.3 },                                                     // 打一針／扎一針 (on a teammate)
  jab:     { dur: 0.85, hit: [0.38], lunge: 0.6, peak: 0.34, fx: 'dash' },                                      // 老鍾 刺拳
  hook:    { dur: 1.0, hit: [0.46], lunge: 0.6, peak: 0.4, fx: 'dash' },                                        // 我處理
  settle:  { dur: 1.25, hit: [0.62], lunge: 0.55, peak: 0.6, leap: true, big: true, fx: 'slam' },              // 結帳
  letgo:   { dur: 1.8, hit: [1.0], step: 0.12, cut: 0.8, big: true, fx: 'chain' },                              // 不管了
  goodnight: { dur: 1.7, hit: [1.05], cut: 0.8, big: true, fx: 'burst' },                                       // 晚安
  queue:   { dur: 1.5, hit: [1.0], step: 0.08, cut: 0.8, fx: 'gust' },                                          // 排後面 (no damage)
  tally:   { dur: 1.9, hit: [1.0, 1.15, 1.3, 1.5], cut: 0.8, big: true, strike: 'eachAll', fx: 'shards' },      // 總共
};
DD.data.anims = ANIM;                            // the same object: add a style here or in a kit file, both work
