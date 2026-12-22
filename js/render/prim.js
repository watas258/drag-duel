'use strict';
// ---- drawing --------------------------------------------------------------------------------
// A radius below 0 (a ring shrinking past its end, a squashed shadow, NaN from a zero-length step) makes ellipse / arc
// throw, and the whole frame is lost. Every canvas and path in the game draws it as 0 instead.
(function () {
  const safe = P => {
    if (!P || P.__ddSafeR) return;
    const el = P.ellipse, ar = P.arc;
    if (el) P.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) { return el.call(this, x, y, rx > 0 ? rx : 0, ry > 0 ? ry : 0, rot, a0, a1, !!ccw); };
    if (ar) P.arc = function (x, y, r, a0, a1, ccw) { return ar.call(this, x, y, r > 0 ? r : 0, a0, a1, !!ccw); };
    Object.defineProperty(P, '__ddSafeR', { value: true });
  };
  for (const C of ['CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D', 'Path2D']) if (typeof window[C] === 'function') safe(window[C].prototype);
})();
function circlePath(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(s, x, y, size, color, align, weight) {
  ctx.font = (weight || 700) + ' ' + size + 'px ' + FONT;
  ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
// Break a line (Chinese, with numbers) into lines no wider than maxW in the font already set on ctx. A line ends after
// punctuation when there is some in its last third; a line never starts with closing punctuation, and a number
// (「12 秒」) is not cut in the middle.
const BT_NO_START = '，。、；：！？」）』…';
function btWrap(s, maxW) {
  const out = [];
  let rest = String(s || '');
  while (rest.length) {
    if (ctx.measureText(rest).width <= maxW) { out.push(rest); break; }
    let n = 1;
    while (n < rest.length && ctx.measureText(rest.slice(0, n + 1)).width <= maxW) n++;
    let cut = n;
    for (let i = n; i > Math.floor(n * 0.62); i--) if ('，。、；：！？　 」）'.includes(rest[i - 1])) { cut = i; break; }
    if (cut === n) {
      while (cut > 1 && /[0-9０-９.／]/.test(rest[cut - 1]) && /[0-9０-９.／]/.test(rest[cut])) cut--;
      if (cut > 1 && BT_NO_START.includes(rest[cut])) cut--;   // pull one character down with the punctuation
    }
    out.push(rest.slice(0, cut).replace(/[\s　]+$/, ''));
    rest = rest.slice(cut).replace(/^[\s　]+/, '');
  }
  return out;
}
function btWrapEllipsis(s, maxW) {                 // one line, cut with … if it does not fit
  if (ctx.measureText(s).width <= maxW) return s;
  let n = s.length;
  while (n > 1 && ctx.measureText(s.slice(0, n) + '…').width > maxW) n--;
  return s.slice(0, n) + '…';
}
function outlined(s, x, y, size, color, align) {
  ctx.font = '900 ' + size + 'px ' + FONT;
  ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(4, size / 6); ctx.strokeStyle = 'rgba(10,14,12,0.85)'; ctx.strokeText(s, x, y);
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
function bar(x, y, w, h, v, color) {
  rr(x, y, w, h, h / 2); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fill();
  if (v > 0) { rr(x, y, Math.max(h, w * v), h, h / 2); ctx.fillStyle = color; ctx.fill(); }
}
// Stroke a polyline up to a share of its length (for lines that grow).
function strokePath(pts, share) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
  let left = total * share;
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length && left > 0; i++) {
    const a = pts[i - 1], b = pts[i], seg = dist(a.x, a.y, b.x, b.y), t = Math.min(1, left / (seg || 1));
    ctx.lineTo(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    left -= seg;
  }
  ctx.stroke();
}
