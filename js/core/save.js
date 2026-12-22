'use strict';
// The album: which nodes are won (saved on this device).
const ALBUM_KEY = 'dragduel.album';
let cleared = new Set();
try { cleared = new Set(JSON.parse(localStorage.getItem(ALBUM_KEY) || '[]')); } catch (_) { /* storage blocked: start fresh */ }
function saveAlbum() { try { localStorage.setItem(ALBUM_KEY, JSON.stringify([...cleared])); } catch (_) { /* fine */ } }
// ---- generic save: 'dragduel.' + key, JSON, quiet when storage is blocked --------------------------
DD.Save = {
  get(key, fb) { try { const v = localStorage.getItem('dragduel.' + key); return v == null ? fb : JSON.parse(v); } catch (_) { return fb; } },
  set(key, v) { try { localStorage.setItem('dragduel.' + key, JSON.stringify(v)); } catch (_) { /* fine */ } },
  del(key) { try { localStorage.removeItem('dragduel.' + key); } catch (_) { /* fine */ } },
};
// ---- the player's profile: who joined, levels, talent picks, the team, the bag, story flags ------------
// Contract (see _notes/build_contract.md): keep these method names and shapes; add, don't rename.
DD.Profile = (() => {
  // A fresh save has met only 阿拾. The others join after the photo that brings them in
  // (DD.data.meta[id].joinAt, or a node's unlock: [...]), so nobody shows up before the story meets them.
  const START_OWNED = ['ashi'];
  const blank = () => ({ ver: 1, chars: {}, team: ['ashi'], anchor: null, items: {}, flags: {}, tasks: {}, read: {} });
  let S = Object.assign(blank(), DD.Save.get('profile', {}) || {});
  const save = () => { DD.Save.set('profile', S); DD.bus.emit('profile', S); };
  const rec = id => {
    const c = S.chars[id] || (S.chars[id] = { owned: START_OWNED.includes(id), lv: 1, exp: 0, asc: 0, pts: 0, stat: 0, talents: {}, bond: 0 });
    if (!c.talents) c.talents = {};
    if (id === 'ashi' && c.season == null) c.season = 1;           // 阿拾: how many season nodes are lit (the prototype: 1)
    return c;
  };
  // talent stat nodes that are lit → { atk: %, hp: % } (the six nodes: DD.data.meta[id].talents.stats)
  const STAT_FALLBACK = [['atk', 5], ['hp', 6], ['atk', 7], ['hp', 8], ['atk', 9], ['hp', 10]];
  const statPct = id => {
    const m = DD.data.meta[id], list = (m && m.talents && m.talents.stats) || STAT_FALLBACK.map(([k, v]) => ({ k, v }));
    const o = { atk: 0, hp: 0 }, n = Math.min(rec(id).stat || 0, list.length);
    for (let i = 0; i < n; i++) o[list[i].k] = (o[list[i].k] || 0) + list[i].v;
    return o;
  };
  // who went out on a photo: its fixed party (the prologue), else the team and 阿拾 on the anchor
  const outFor = N => {
    if (N && N.party && N.party.length) return N.party.slice();
    const ids = S.team.slice();
    if (S.anchor && !ids.includes(S.anchor)) ids.push(S.anchor);
    return ids;
  };
  const wentOut = (r, ids) => {
    if (Array.isArray(ids)) return ids.filter(Boolean);
    const N = typeof G !== 'undefined' && G && G.run && G.run.node;   // a photo's rewards arrive while its run is still set
    return outFor(N || null);
  };
  return {
    get: () => S,
    save,
    reset() { S = blank(); save(); },
    char: rec,
    owned: id => rec(id).owned,
    unlock(id) { if (!rec(id).owned) { rec(id).owned = true; save(); DD.bus.emit('char:join', { id }); } },
    team: () => S.team.slice(),
    anchor: () => S.anchor,
    setTeam(ids, anchor) { S.team = ids.slice(0, 3); S.anchor = anchor === undefined ? S.anchor : anchor; save(); },
    count: id => S.items[id] || 0,
    addItem(id, n) { S.items[id] = (S.items[id] || 0) + (n == null ? 1 : n); if (S.items[id] <= 0) delete S.items[id]; save(); },
    useItem(id, n) { n = n == null ? 1 : n; if ((S.items[id] || 0) < n) return false; S.items[id] -= n; if (!S.items[id]) delete S.items[id]; save(); return true; },
    // rewards: { items: { id: n }, exp: n (to everyone who went out), charExp: { id: n } }
    //   ids (optional): who went out. Without it: the photo being fought right now decides (its fixed party,
    //   or the team plus 阿拾 on the anchor); outside a fight, the team plus the anchor.
    grant(r, ids) {
      if (!r) return;
      for (const [id, n] of Object.entries(r.items || {})) S.items[id] = (S.items[id] || 0) + n;
      if (r.exp) for (const id of wentOut(r, ids)) rec(id).exp += r.exp;
      for (const [id, n] of Object.entries(r.charExp || {})) rec(id).exp += n;
      save(); DD.bus.emit('rewards', r);
    },
    // talent picks: { p1: 'a'|'b'|null, p2: ..., p3: ... }  (pair keys and node ids: DD.data.meta[id].talents)
    talentPicks: id => Object.assign({ p1: null, p2: null, p3: null }, rec(id).talents),
    setTalent(id, pair, side) { rec(id).talents[pair] = side; save(); },
    // what levels do in battle: mild multipliers (the battle reads these when it builds the party)
    //   levels: +3% life, +2.5% damage a level (as before); lit stat nodes add their own % (攻擊 +5% …)
    combatMul(id) { const c = rec(id), s = statPct(id); return { hp: 1 + 0.03 * (c.lv - 1) + s.hp / 100, dmg: 1 + 0.025 * (c.lv - 1) + s.atk / 100 }; },
    flag(k, v) { if (v === undefined) return S.flags[k]; S.flags[k] = v; save(); return v; },
    statPct,
    wentOut: N => outFor(N),
  };
})();

// ---- M1 additions (add-only): levels, breakthroughs, talent points, bond --------------------------
//   Levels 1–40. Food gives exp; at 10 / 20 / 30 a breakthrough (materials) raises the cap.
//   Talent points: Lv 1, 5, 15, 25 give one each (4); old photos buy two more (1 photo, then 2). At most 6.
//   Bond: +1 for everyone who went out (the fighters + 阿拾 on the anchor) the first time a photo develops
//   (replays add none); five stages.
(() => {
  const P = DD.Profile;
  const CAPS = [10, 20, 30, 40];
  P.LV_MAX = 40;
  P.FOOD = ['food_bento', 'food_can', 'food_noodle'];
  P.FOOD_EXP = { food_bento: 300, food_can: 100, food_noodle: 40 };
  P.ASC_COST = [{ mat_tape: 4 }, { mat_battery: 5, mat_tape: 2 }, { mat_wire: 6, mat_battery: 3 }];
  P.TALENT_LV = [1, 5, 15, 25];                 // a talent point at each of these levels
  P.PHOTO_COST = [1, 2];                        // old photos for the 1st / 2nd bought point
  P.TALENT_MAX = 6;
  P.BOND = [
    { name: '點頭之交', at: 0 }, { name: '說得上話', at: 2 }, { name: '一起吃過飯', at: 5 },
    { name: '會等你回來', at: 9 }, { name: '不用說', at: 14 },
  ];
  P.expNeed = lv => 60 + 30 * (lv - 1);          // exp from lv to lv + 1
  P.cap = id => CAPS[Math.min(3, P.char(id).asc || 0)];
  P.atCap = id => { const c = P.char(id); return c.lv >= P.cap(id) && c.lv < P.LV_MAX; };
  // stored exp → levels, up to the cap. Exp past the cap waits for the next breakthrough. Returns levels gained.
  P.settle = (id, quiet) => {
    const c = P.char(id), cap = P.cap(id); let n = 0;
    while (c.lv < cap && c.exp >= P.expNeed(c.lv)) { c.exp -= P.expNeed(c.lv); c.lv++; n++; }
    if (c.lv >= P.LV_MAX) c.exp = 0;
    if (n && !quiet) { P.save(); DD.bus.emit('char:level', { id, lv: c.lv, gained: n }); }
    return n;
  };
  // eat one food item: { ok, reason: 'cap'|'max'|'none'|'owned', gained, lv }
  P.feed = (id, item) => {
    const c = P.char(id);
    if (!c.owned) return { ok: false, reason: 'owned' };
    if (c.lv >= P.LV_MAX) return { ok: false, reason: 'max' };
    if (c.lv >= P.cap(id)) return { ok: false, reason: 'cap' };
    if (!P.FOOD_EXP[item] || !P.useItem(item, 1)) return { ok: false, reason: 'none' };
    c.exp += P.FOOD_EXP[item];
    const gained = P.settle(id, true);
    P.save();
    if (gained) DD.bus.emit('char:level', { id, lv: c.lv, gained });
    return { ok: true, gained, lv: c.lv };
  };
  P.ascCost = id => { const c = P.char(id); return c.asc < 3 ? P.ASC_COST[c.asc] : null; };
  P.canAscend = id => {
    const c = P.char(id), cost = P.ascCost(id);
    return !!(c.owned && cost && c.lv >= P.cap(id) && Object.entries(cost).every(([k, n]) => P.count(k) >= n));
  };
  P.ascend = id => {
    if (!P.canAscend(id)) return false;
    const c = P.char(id), cost = P.ascCost(id), S = P.get();
    for (const [k, n] of Object.entries(cost)) { S.items[k] -= n; if (!S.items[k]) delete S.items[k]; }
    c.asc++;
    P.settle(id, true);
    P.save();
    DD.bus.emit('char:ascend', { id, asc: c.asc, cap: P.cap(id) });
    return true;
  };
  // talent points
  P.talentPts = id => {
    const c = P.char(id), picks = P.talentPicks(id);
    const fromLv = P.TALENT_LV.filter(l => c.lv >= l).length, fromPhoto = Math.min(P.PHOTO_COST.length, c.pts || 0);
    const total = Math.min(P.TALENT_MAX, fromLv + fromPhoto);
    const used = (c.stat || 0) + ['p1', 'p2', 'p3'].filter(k => picks[k]).length;
    return { total, used, free: Math.max(0, total - used), fromLv, fromPhoto, max: P.TALENT_MAX };
  };
  P.photoCost = id => { const b = P.char(id).pts || 0; return b < P.PHOTO_COST.length ? P.PHOTO_COST[b] : null; };
  P.buyPoint = id => {
    const cost = P.photoCost(id), t = P.talentPts(id);
    if (cost == null || t.total >= P.TALENT_MAX || !P.useItem('photo_old', cost)) return false;
    P.char(id).pts = (P.char(id).pts || 0) + 1; P.save(); return true;
  };
  P.setStat = (id, n) => { const c = P.char(id); c.stat = Math.max(0, Math.min(6, n | 0)); P.save(); };
  P.clearTalents = id => { const c = P.char(id); c.stat = 0; c.talents = { p1: null, p2: null, p3: null }; P.save(); };
  // bond
  P.bondInfo = id => {
    const b = P.char(id).bond || 0; let lv = 0;
    for (let i = 0; i < P.BOND.length; i++) if (b >= P.BOND[i].at) lv = i;
    const next = P.BOND[lv + 1] || null;
    return { bond: b, lv, name: P.BOND[lv].name, next: next ? next.name : null, toNext: next ? next.at - b : 0 };
  };
  P.addBond = (id, n) => { P.char(id).bond = (P.char(id).bond || 0) + (n == null ? 1 : n); P.save(); };
  // numbers the screens show: base (meta) × combatMul
  P.stats = id => {
    const m = DD.data.meta[id] || {}, b = m.base || { hp: 50, atk: 10, bar: 5.6 }, k = P.combatMul(id), s = P.statPct(id), c = P.char(id);
    return { lv: c.lv, cap: P.cap(id), hp: Math.round(b.hp * k.hp), atk: Math.round(b.atk * k.dmg * 10) / 10, bar: b.bar, hpPct: s.hp, atkPct: s.atk };
  };
  // the same numbers one level up (for the preview)
  P.statsAt = (id, lv) => {
    const m = DD.data.meta[id] || {}, b = m.base || { hp: 50, atk: 10, bar: 5.6 }, s = P.statPct(id);
    return { hp: Math.round(b.hp * (1 + 0.03 * (lv - 1) + s.hp / 100)), atk: Math.round(b.atk * (1 + 0.025 * (lv - 1) + s.atk / 100) * 10) / 10 };
  };
  // something to do on this character (the amber dot on the roster)
  P.todo = id => {
    const c = P.char(id);
    if (!c.owned) return false;
    // only nag about the people you actually take out
    if (!(P.team().includes(id) || P.anchor() === id)) return false;
    if (P.canAscend(id)) return true;
    if (id !== 'ashi' && P.talentPts(id).free > 0) return true;
    return c.lv < P.cap(id) && P.FOOD.some(f => P.count(f) > 0);
  };
  // battle rewards may push exp past a level: settle the team when they arrive
  DD.bus.on('rewards', () => { for (const id of Object.keys(P.get().chars)) P.settle(id); });
  // ---- who has joined: a fresh save has only 阿拾; the rest come in with the photo that meets them ----
  P.joinAt = id => (DD.data.meta[id] && DD.data.meta[id].joinAt) || null;
  // a newcomer takes a free seat in the team (only people who can fight this chapter)
  DD.bus.on('char:join', e => {
    const id = e && e.id, S = P.get(), m = DD.data.meta[id];
    if (!m || m.fight !== true || S.team.includes(id) || S.anchor === id || S.team.length >= 3) return;
    S.team.push(id); P.save();
  });
  // won a photo: whoever joins there joins now (the node's own unlock list does the same; joining twice is fine)
  DD.bus.on('node:end', r => {
    if (!r || !r.won) return;
    const nid = r.nodeId || (r.node && r.node.id);
    for (const m of Object.values(DD.data.meta)) if (m.joinAt && m.joinAt === nid) P.unlock(m.id);
  });
  // old saves gave 阿拾, 蜜姊, 晴哥 from the start: take back anyone whose photo isn't won yet (once)
  (() => {
    const S = P.get();
    if (S.flags.m1Met) return;
    const won = id => typeof cleared !== 'undefined' && cleared.has(id);
    for (const [id, c] of Object.entries(S.chars)) {
      const at = P.joinAt(id);
      if (c && c.owned && at && !won(at)) c.owned = false;
    }
    S.team = S.team.filter(id => P.owned(id));
    if (!S.team.length && S.anchor !== 'ashi') S.team = ['ashi'];
    if (S.anchor && !P.owned(S.anchor)) S.anchor = null;
    S.flags.m1Met = 1;
    if (DD.Save.get('profile', null)) DD.Save.set('profile', S);   // nothing stored yet: nothing to fix on disk
  })();
  // a photo developed for the first time: everyone who went out gets +1 bond (阿拾 on the anchor too).
  //   A replay (report.fresh false) adds none, so replaying the easiest photo can't pile it up.
  //   Who went out: report.out (the members who really fought, then 阿拾 on the anchor; flow.js endGame). It is taken
  //   before the photo's newcomers join, so someone who joins on this win (老鍾 on c1-2) gets nothing for it.
  //   The ids go into the report as report.bondUp (for the result screen; empty on a replay).
  DD.bus.on('node:end', r => {
    if (!r || !r.won) return;
    r.bondUp = [];
    if (!r.fresh) return;
    const ids = Array.isArray(r.out) && r.out.length ? r.out : P.wentOut(r.node || {});
    const up = [...new Set(ids)].filter(id => DD.data.meta[id] && P.owned(id));
    up.forEach(id => { P.char(id).bond = (P.char(id).bond || 0) + 1; });
    if (up.length) P.save();
    r.bondUp = up;
  });
})();
