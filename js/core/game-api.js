'use strict';
// ---- DD.Game: what the HTML screens and tests call. Screens read G, but change the game only through here ----
DD.Game = {
  state: () => (G ? G.state : null),
  chapters: () => CHAPTERS,
  nodes: () => NODES,
  node: id => NODES.find(n => n.id === id) || null,
  cleared: id => cleared.has(id),
  // a photo can be opened when it's the first one, or the one before it is won
  isOpen(id) { const N = DD.Game.node(id); if (!N) return false; return N.k === 0 || cleared.has(id) || cleared.has(NODES[N.k - 1].id); },
  startNode(id, opts) {
    const N = DD.Game.node(id); if (!N) return;
    DD.UI.closeAll();
    startNode(N, opts || {});
    paused = false; last = performance.now();
  },
  retry(id) { backToHub(true); DD.Game.startNode(id, { retry: true }); },
  toHub(quiet) { backToHub(quiet); },
  team: () => DD.Profile.team(),
  anchor: () => DD.Profile.anchor(),
  setTeam(ids, anchor) { DD.Profile.setTeam(ids, anchor); DD.bus.emit('team', { ids: DD.Profile.team(), anchor: DD.Profile.anchor() }); },
  roster: () => (Object.keys(DD.data.meta).length ? Object.keys(DD.data.meta) : PARTY.map(p => p.id)),
};
