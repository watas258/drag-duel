'use strict';
// ---- shared namespace: an event bus and the registries every part plugs into (loaded first) ----
window.DD = window.DD || {};
DD.ver = '20261222';
DD.bus = (() => {
  const m = new Map();
  return {
    on(n, f) { if (!m.has(n)) m.set(n, []); m.get(n).push(f); return f; },
    off(n, f) { const a = m.get(n); if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } },
    emit(n, p) {                                   // handlers may change fields of p; p is returned
      const a = m.get(n);
      if (a) for (const f of a.slice()) { try { f(p); } catch (e) { console.error('[DD.bus ' + n + ']', e); } }
      return p;
    },
  };
})();
// data registries (filled by js/data/*, js/kits/*)
DD.data = { chars: {}, meta: {}, items: {}, waves: {}, foes: {} };
DD.kits = {};          // battle behaviour per character id
DD.ears = {};          // head / ear drawers by kind
DD.sfx = function (name, opts) { if (DD.audio && DD.audio.play) DD.audio.play(name, opts); };   // safe to call before audio exists
