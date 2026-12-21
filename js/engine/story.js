'use strict';
// ---- the story scenes: a line at a time. The text is shown by the HTML screen 'story' (js/ui/world-story.js);
//      this keeps the state: which line, how many characters are out, auto, fast-forward, what was said. ----------
//   G.story = { lines, N, scene, i, ch, seen, left, right, done, auto, fast, wait, log, part }
function startStory(lines, N, done) {
  G.state = 'story'; G.jump = null;
  const part = N && N.post === lines ? 'post' : 'pre';
  G.story = { lines: lines || [], N, scene: N.scene, i: 0, ch: 0, seen: [], left: null, right: null, done,
    auto: !!(DD.World && DD.World.autoStory), fast: false, wait: 0, log: [], part };
  if (!G.story.lines.length) { endStory(); return; }
  noteSpeaker();
  if (DD.UI.has('story')) DD.UI.open('story');
}
const storyIsSide = who => !!(who && who !== 'sys' && CAST[who] && !CAST[who].voice);
// Whose stand-in a speaker uses: 「？？？」 and 「主委」 are 老鍾 and 齊叔 before they give their names.
const storyLook = who => (who === 'shi' ? 'ashi' : (who && CAST[who] && CAST[who].look) || who);
function noteSpeaker() {
  const S = G.story, line = S.lines[S.i], who = storyLook(line[0]);
  S.log.push(line);
  const sw = line[2] && line[2].scene;              // a change of place from this line on
  if (sw) S.scene = Object.assign(sceneOf(sw, line[2].place || (S.scene && S.scene.name) || '', (S.scene && S.scene.seed) || 7), { node: S.N && S.N.id });
  if (who && !S.seen.includes(who)) S.seen.push(who);
  if (!storyIsSide(line[0])) return;
  if (who === 'ashi') { S.left = 'ashi'; return; }   // 阿拾 always stands on the left
  if (S.left === who || S.right === who) return;
  if (S.left === null && S.right && !S.seen.includes('ashi') && !S.seen.includes('shi')) S.left = S.right;   // two others talking
  S.right = who;
}
function storyLen() { const S = G.story; return S ? S.lines[S.i][1].length : 0; }
function updateStory(dt) {
  const S = G.story;
  if (!S) return;
  const len = storyLen();
  if (S.ch < len) { S.ch = Math.min(len, S.ch + dt * STORY_CPS * (S.fast ? 6 : 1)); S.wait = 0; return; }
  if (S.fast) { S.wait += dt; if (S.wait > 0.12) storyNext(); return; }
  if (S.auto && S.lines[S.i][0] !== 'sys') { S.wait += dt; if (S.wait > 1.2 + len * 0.02) storyNext(); }
  else if (S.lines[S.i][0] === 'sys' && (S.auto || S.fast)) { S.wait += dt; if (S.wait > 1.6) storyNext(); }
}
// A tap: finish the line, or go on to the next one.
function storyNext() {
  const S = G.story;
  if (!S) return;
  if (S.ch < storyLen()) { S.ch = storyLen(); return; }
  if (++S.i >= S.lines.length) { endStory(); return; }
  S.ch = 0; S.wait = 0; noteSpeaker();
  if (S.lines[S.i][0] === 'sys') DD.sfx('ui_open');
}
function storyAuto(on) { const S = G.story; if (!S) return; S.auto = on == null ? !S.auto : !!on; S.wait = 0; if (DD.World) DD.World.autoStory = S.auto; }
function storyFast(on) { const S = G.story; if (S) { S.fast = !!on; S.wait = 0; } }
// Canvas taps still work (only when the HTML screen isn't there to catch them).
function tapStory(p) {
  if (!G.story) return;
  if (!DD.UI.has('story') && L.story && L.story.skip && inRect(p, L.story.skip)) { endStory(); return; }
  storyNext();
}
function endStory() {
  const S = G.story;
  if (!S) return;
  G.story = null;
  G.state = 'over';                              // what comes next sets its own state (the fight, the street, the result card)
  if (DD.UI.isOpen('story')) DD.UI.close('story');
  S.done();
}
