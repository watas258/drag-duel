'use strict';
// K2：晴哥（軍醫）。被動「看在眼裡」（記錄）、槍托、打一針就好、借你一點勁、排後面、進場「先體檢」，天賦機制一～六。
// 只透過 DD.Battle 碰戰鬥。特效（FX）在 kit 之後才載入，所以第一場開打時才登記；沒有 FX 也照樣能打。
// 數字照角色稿；危險的地方收斂過（一次動作最多觸發一次、抽一管最多 3 層、下猛藥最多 32、這一針扎不倒人）。
(() => {
  const ID = 'qing', MINT = '#8fe3d0', PALE = '#d8f3ec', GOLD = '#F6D365', CREAM = '#f3ead8';
  const REC_MAX = 45, REC_TICKS = [15, 30], REC_HOT = 30, CHECKUP = 15;
  const HEAL_ALL = 8, HEAL_LOW = 16, FULL_SHIELD = 8, SHOT_HEAL = 20, SHOT_EXPOSE = 40, LEND_COST = 8, LEND_PCT = 60;
  const QUEUE_PUSH = 0.4, QUEUE_DRAG = 80, CALM_EXPOSE = 30, BOOM_BASE = 10, BOOM_MAX = 32, DRAW_STEP = 10, DRAW_MAX = 3, SHARP_MIN = 15;
  // 天賦盤：p1 = 一↔四，p2 = 二↔六，p3 = 三↔五（數字小的是 a）
  const PAIRS = { p1: { a: 'm1', b: 'm4' }, p2: { a: 'm2', b: 'm6' }, p3: { a: 'm3', b: 'm5' } };
  const CLEANSE = ['bleed', 'burn', 'weak', 'slow'];
  const sfx = n => { try { if (DD.sfx) DD.sfx(n); } catch (err) { /* sound is optional */ } };
  const fx = () => (window.FX && FX.preset && FX.draw ? FX : null);
  const pct = m => m.hp / Math.max(1, m.maxHp);
  const isBad = kind => { const D = DD.statusKinds && DD.statusKinds[kind]; return !!D && D.bad !== false; };
  const statusName = kind => ((DD.statusKinds && DD.statusKinds[kind]) || {}).name || '';
  // 蜜姊裝了「不用補」那一格時，回血會被她拒絕（K1 在她身上放 ks.refuseHeal 或 P.refuseHeal(m)）
  const refuses = q => !!(q && ((q.ks && q.ks.refuseHeal) || (q.P && typeof q.P.refuseHeal === 'function' && q.P.refuseHeal(q))));
  const wantsHeal = q => !!q && !q.dead && !q.anchored && q.hp < q.maxHp && !refuses(q);
  const lerp01 = v => Math.max(0, Math.min(1, v));
  function mix(a, b, t) {
    const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), x = p(a), y = p(b);
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }

  // ---- talents --------------------------------------------------------------------------------------------
  function readTalents() {
    const on = {};
    try {
      const picks = DD.Profile && DD.Profile.talentPicks ? DD.Profile.talentPicks(ID) : null;
      const meta = DD.data && DD.data.meta && DD.data.meta[ID] && DD.data.meta[ID].talents;
      for (const pair of Object.keys(PAIRS)) {
        const side = picks && picks[pair];
        if (side !== 'a' && side !== 'b') continue;
        const node = meta && meta[pair] && meta[pair][side];
        const nid = node && node.id ? String(node.id).split('.').pop() : '';
        on[/^m[1-6]$/.test(nid) ? nid : PAIRS[pair][side]] = true;
      }
    } catch (err) { /* no profile: no talents */ }
    return on;
  }

  // ---- the record ------------------------------------------------------------------------------------------
  // The shortest hp bar; a tie goes to whoever is about to act (furthest along the bar).
  function lowest(list) {
    return list.slice().sort((a, b) => pct(a) - pct(b) || b.av - a.av)[0] || null;
  }
  function snap(me) { const k = me.ks; for (const q of G.party) k.hp[q.id] = q.hp; }
  // 看準了 makes the basic pierce and ignore shields while the record is 15 or more (and while that blow is in the air).
  function sync(me) {
    const k = me.ks, M = me.P.basic, A = G && G.act;
    const live = !!(A && A.kind === 'move' && A.member === me && A.qPierce);
    const sharp = !!k.tal.m5 && (k.rec >= SHARP_MIN || live);
    M.area = sharp ? 'pierce' : 'single';
    M.pierce = sharp;
    const add = k.tal.m4 && k.stack ? DRAW_STEP * k.stack : 0;
    M.desc = sharp ? '打一隻和牠後面那隻：8 + 記錄 ' + k.rec + (add ? ' + ' + add : '') + '，護盾擋不住；記錄用掉。'
      : '打一隻 ' + (8 + add) + '。' + (add ? '（抽一管 +' + add + '）' : '');
    const U = me.P.ult;
    if (k.tal.m6) U.desc = '在上方跑條往左拖，引爆記錄：敵人全體各 ' + Math.min(BOOM_MAX, BOOM_BASE + Math.floor(k.rec / 2)) + '，護盾擋不住，記錄歸零。';
    else if (k.tal.m2) U.desc = '在上方跑條往左拖，敵人全體往後退 40%，還會弱化、露出破綻。一般敵人蓄力時放，可以打斷。';
  }
  function addRec(me, n, B) {
    const k = me.ks;
    n = Math.round(n);
    if (me.dead || !(n > 0) || k.fired === k.act) return;   // already went off in this action: the rest flows away
    k.rec += n; k.bump = performance.now();
    if (k.rec >= REC_MAX) { k.rec = 0; k.fired = k.act; full(me, B); }
    sync(me);
  }
  function cleanse(me, q, B) {
    let n = 0;
    for (const kind of CLEANSE) if (B.status(q, kind)) { B.removeStatus(q, kind); n++; }
    if (n) B.popOn(q, '清掉壞狀態', MINT, 24);
    return n;
  }
  // The record is full: everyone heals 8, the shortest bar 16 (多的墊著: +8 shield and what did not fit; 順便檢查: cleansed and
  // guarded; 抽一管: no heal, his moves +10 instead, three times a wave at most — after that it heals as usual).
  function full(me, B) {
    const k = me.ks, T = k.tal, team = B.living().filter(q => !q.anchored);
    if (T.m4 && k.stack < DRAW_MAX) {
      k.stack++;
      B.popOn(me, '抽一管　招式 +' + DRAW_STEP * k.stack, GOLD, 26);
      fullFx(me, GOLD);
      sfx('debuff');
      return;
    }
    const low = lowest(team);
    let over = 0;
    for (const q of team) {
      const want = q === low ? HEAL_LOW : HEAL_ALL, room = q.maxHp - q.hp;
      if (T.m3) cleanse(me, q, B);
      B.heal(q, want, { from: me, tag: '看在眼裡' });
      if (T.m1 && !refuses(q)) over += Math.max(0, want - room);
      if (T.m3) k.ward[q.id] = true;
    }
    if (T.m1) B.addShield(FULL_SHIELD + over, me);
    B.popOn(me, '記錄滿了　全隊回血', MINT, 26);
    fullFx(me, MINT);
  }
  function floorRec(me) {
    const k = me.ks;
    if (k.checkup && k.rec < k.checkup) { k.rec = Math.min(REC_MAX - 1, k.checkup); k.bump = performance.now(); }
    sync(me);
  }
  // What the hit about to land would add to the record (the pale part of the bar). Read from the engine's own preview of
  // that hit (made once when the circles open), so drawing never runs anyone's hooks. Changes nothing.
  function incoming(me) {
    const k = me.ks, D = G.def;
    if (me.dead || k.fired === k.act || !D || !D.preview || D.phase !== 'window' || D.charge || D.miss) return 0;
    const front = member(), hit = D.preview.hit || { n: 0 };
    let n = front && !front.dead && !front.anchored ? Math.min(front.hp, hit.n || 0) : 0;
    if (D.all && hit.n > 0) {                       // on everyone: the front one used the shield up; the others take it whole
      const raw = hit.n + (G.shield || 0);
      for (const q of G.party) if (q !== front && !q.dead && !q.anchored) n += Math.min(q.hp, raw);
    }
    return n;
  }
  // for tests and tools: what the bar would show now
  const preview = me => ({ rec: me.ks.rec, incoming: incoming(me) });

  // ---- the bar above the status panel (same line as 「護盾 N」) ----------------------------------------------
  // The engine draws the words; the bar under them (ticks at 15 and 30, blinking from 30, the pale preview) is drawn here,
  // at the place the engine puts this item.
  function topX(me) {
    let x = PANEL.x + 4;
    if (G.shield > 0) {
      ctx.font = '900 24px ' + FONT;
      x += 26 + ctx.measureText('護盾 ' + G.shield).width + 10;
      if (G.shieldFrom && G.shieldFrom.P) x += 34;
    }
    for (const q of G.party) {
      if (q === me) break;
      if (q.dead || !q.P.ui || !q.P.ui.topBar) continue;
      const t = q.P.ui.topBar(q);
      if (!t) continue;
      ctx.font = '700 22px ' + FONT;
      x += ctx.measureText(t.text).width + 22;
    }
    return x;
  }
  function drawRecBar(me, label, now) {
    const k = me.ks, x = topX(me) + 4, y = PANEL.y - 20 + 11, h = 6;
    ctx.font = '700 22px ' + FONT;
    const w = Math.max(132, ctx.measureText(label).width), v = k.rec / REC_MAX;
    const pl = 0.5 + 0.5 * Math.sin(now / 380), hot = k.rec >= REC_HOT, inc = incoming(me);
    ctx.save();
    rr(x, y, w, h, h / 2); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
    if (inc > 0) {                                  // the hit being wound up: how far it would fill
      const v1 = lerp01((k.rec + inc) / REC_MAX), fills = k.rec + inc >= REC_MAX;
      rr(x, y, Math.max(h, w * v1), h, h / 2); ctx.fillStyle = hexA(PALE, fills ? 0.4 + 0.35 * pl : 0.45); ctx.fill();
      if (fills) { ctx.lineWidth = 2; ctx.strokeStyle = hexA('#ffffff', 0.35 + 0.4 * pl); rr(x - 2, y - 2, w + 4, h + 4, h); ctx.stroke(); }
    }
    if (k.rec > 0) {
      rr(x, y, Math.max(h, w * v), h, h / 2);
      ctx.fillStyle = hot ? mix(MINT, '#ffffff', 0.15 + 0.45 * pl) : MINT; ctx.fill();
    }
    const age = (now - (k.bump || 0)) / 380;          // it just changed: a short flash
    if (age < 1) { rr(x - 3, y - 3, w + 6, h + 6, h); ctx.fillStyle = hexA(MINT, 0.35 * (1 - age)); ctx.fill(); }
    ctx.fillStyle = 'rgba(243,234,216,0.85)';
    for (const t of REC_TICKS) ctx.fillRect(Math.round(x + w * t / REC_MAX) - 1, y - 3, 2, h + 6);
    if (inc > 0) outlined(k.rec + inc >= REC_MAX ? '+' + inc + ' 滿' : '+' + inc, x + w + 8, y + 3, 20, k.rec + inc >= REC_MAX ? '#ffffff' : PALE, 'left');
    ctx.restore();
  }

  function recLabel(m, now) {
    const k = m.ks;
    let text = '記錄 ' + (k.rec | 0) + '/' + REC_MAX;
    if (k.tal && k.tal.m4 && k.stack) text += '　抽一管 ×' + k.stack;
    const pl = 0.5 + 0.5 * Math.sin(now / 380);
    return { text, color: k.rec >= REC_HOT ? mix(MINT, '#ffffff', 0.5 * pl) : MINT };
  }
  // While a hit is coming the whole scene is dimmed (the circles must read). If that hit would add to the record,
  // the line is drawn once more above the dimming (FX screen layer), so the player sees "this one fills it".
  // While he pulls for 打一針就好 / 借你一點勁: on the status bar it will go to, the hp it would gain or lose (a pale piece
  // of the bar) and the words beside the engine's 「給 X」 — drawn in the screen layer, over the rows.
  function aimShown(me) {
    if (G.state !== 'aim' || typeof ptr === 'undefined' || !ptr || ptr.mode !== 'aim' || member() !== me || G.ultArmed) return null;
    const d = Math.min(Math.hypot(ptr.x - ptr.sx, ptr.y - ptr.sy), PULL_MAX), mv = moveFor(d);
    if (!mv || (mv !== me.P.s1 && mv !== me.P.s2) || btCan(mv, me) !== true) return null;
    const row = btRowAt(ptr), q = btAllyFor(mv, me, row >= 0 ? row : null);
    return q && !q.dead ? { mv, q, row } : null;
  }
  function drawAimPreview(me, g) {
    const s = aimShown(me);
    if (!s) return;
    const { mv, q, row } = s, i = G.party.indexOf(q), R = panelRow(i), cy = R.y + R.h / 2;
    const bx = R.x + 76, bw = R.w - 132, by = cy - 4, pl = 0.5 + 0.5 * Math.sin(performance.now() / 160), shot = mv === me.P.s1;
    const gain = shot ? (refuses(q) ? 0 : Math.min(SHOT_HEAL, q.maxHp - q.hp)) : -Math.max(0, Math.min(LEND_COST, q.hp - 1));
    const a = q.hp / q.maxHp, b = (q.hp + gain) / q.maxHp;
    g.globalAlpha = 0.45 + 0.4 * pl;
    rr(bx + bw * Math.min(a, b), by, Math.max(4, bw * Math.abs(b - a)), 12, 4); g.fillStyle = shot ? '#c8f5b8' : '#ff9b8b'; g.fill();
    g.globalAlpha = 1;
    g.font = '900 26px ' + FONT;
    let x = R.x + R.w + 14 + g.measureText(row >= 0 ? '給' + q.name : '放到隊友的狀態欄上').width + 12;
    const put = (str, col) => { outlined(str, x, cy, 24, col, 'left'); g.font = '900 24px ' + FONT; x += g.measureText(str).width + 10; };
    if (shot) { put('+' + gain, '#c8f5b8'); put('挨打 +' + SHOT_EXPOSE + '%', '#ff9b8b'); }
    else {
      const lost = -gain;
      put('-' + lost, '#ff9b8b');
      put(lost > 0 ? '+' + Math.round(LEND_PCT * lost / LEND_COST) + '%' : '扎不下去', GOLD);
    }
  }
  function aimOverlay(me) {
    const k = me.ks, F = fx(), now = performance.now();
    if (!F || now - (k.aimBeat || 0) < 250 || !aimShown(me)) return;
    k.aimBeat = now;
    const d = F.draw(g => {
      if (!G.battle || me.dead || G.state !== 'aim' || member() !== me) { if (d) d.t = d.dur + 1; return; }
      k.aimBeat = performance.now();
      try { drawAimPreview(me, g); } catch (err) { /* a drawing never stops the fight */ }
    }, 60, { layer: 'screen' });
  }

  function liftRecLine(me) {
    const F = fx(), D0 = G.def;
    if (!F || !D0) return;
    const d = F.draw(g => {
      if (G.def !== D0 || D0.phase === 'result' || me.dead || !G.battle) { if (d) d.t = d.dur + 1; return; }
      if (incoming(me) <= 0) return;
      const now = performance.now(), t = recLabel(me, now), x = topX(me);
      g.globalAlpha = 1;
      text(t.text, x + 4, PANEL.y - 20 - 2, 22, t.color, 'left');
      drawRecBar(me, t.text, now);
    }, 12, { layer: 'screen' });
  }

  // ---- 排後面: drag left along the action bar (80 px). Each enemy's block shows where it would end up --------------
  function boomOn() { const m = member(); return !!(m && m.id === ID && m.ks && m.ks.tal && m.ks.tal.m6); }
  function pushPreview(e, k) {
    const cap = (e.T.boss ? BT_PUSH_CAP_BOSS : BT_PUSH_CAP) - (e.pushed || 0);
    return Math.max(0, Math.min(QUEUE_PUSH * k, cap, e.av - BT_PUSH_FLOOR));
  }
  function drawQueueDrag(u, g) {
    const T = L.tl, y = T.y, k = lerp01(-u.dx / QUEUE_DRAG), now = performance.now(), me = member(), boom = boomOn();
    const col = boom ? GOLD : MINT;
    g.save();
    g.lineCap = 'round';
    const x0 = clamp(u.pts[0].x, T.x0, T.x1), x1 = Math.max(T.x0 - 20, x0 + Math.min(0, u.dx));   // the stroke, laid on the bar
    g.lineWidth = 14; g.strokeStyle = hexA(col, 0.22); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
    g.lineWidth = 4; g.strokeStyle = hexA(col, 0.9); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
    g.beginPath(); g.moveTo(x1 + 14, y - 11); g.lineTo(x1, y); g.lineTo(x1 + 14, y + 11); g.stroke();
    const tags = [];
    for (const e of livingRow()) {
      if (boom) {                                   // 下猛藥: every one of them is marked
        const pl = 0.5 + 0.5 * Math.sin(now / 110 + e.slot);
        g.lineWidth = 5; g.strokeStyle = hexA(GOLD, (0.35 + 0.5 * pl) * (0.4 + 0.6 * k));
        g.beginPath(); g.arc(e.x, e.y, e.r + 16 + 6 * pl, 0, Math.PI * 2); g.stroke();
        continue;
      }
      if (e.T.object) continue;
      const n = pushPreview(e, k), bx0 = btBarX(e.av), bx1 = btBarX(e.av - n);
      g.globalAlpha = 0.4 + 0.6 * k;               // where its block would end up
      g.lineWidth = 3; g.strokeStyle = MINT; g.beginPath(); g.moveTo(bx0, y + 32); g.lineTo(bx1, y + 32); g.stroke();
      rr(bx1 - 11, y + 21, 22, 22, 6); g.fillStyle = hexA(e.T.color || '#8a8478', 0.75); g.fill();
      g.lineWidth = 2; g.strokeStyle = MINT; g.stroke();
      g.globalAlpha = 1;
      const cap = n < 0.005;
      tags.push({ x: bx1, tag: cap ? '推不動' : '-' + Math.round(n * 100) + '%', col: cap ? '#c9c1ad' : n < QUEUE_PUSH * k - 0.005 ? GOLD : MINT });
      if (e.charged && !e.T.boss) outlined('打斷', e.x, e.y - e.r - 64, 26, MINT);
    }
    tags.sort((a, b) => a.x - b.x);                 // the same words side by side once; close ones on two rows
    let lx = -1e9, lt = '', row = 0;
    g.globalAlpha = 0.4 + 0.6 * k;
    for (const t of tags) {
      if (t.tag === lt && t.x - lx < 70) continue;
      row = t.x - lx < 70 ? 1 - row : 0;
      outlined(t.tag, t.x, y + 60 + row * 22, 20, t.col);
      lx = t.x; lt = t.tag;
    }
    g.globalAlpha = 1;
    let say = k >= 1 ? '放開：全體往後排' : '往左拖：敵人的跑條往後退';
    if (boom) say = k >= 1 ? '放開：引爆記錄　全體 ' + Math.min(BOOM_MAX, BOOM_BASE + Math.floor((me.ks.rec || 0) / 2)) : '往左拖：引爆記錄';
    const at = L.aimFrom || { x: MID_X, y: y + 160 };   // where the move name shows while aiming: clear of the bar and the row
    outlined(say, clamp(at.x, 220, W - 220), at.y - 10, 30, col);
    g.restore();
  }
  if (DD.ultModes) DD.ultModes.qingQueue = {
    move(u, p) { u.dx = Math.min(0, p.x - u.pts[0].x); u.x = p.x; u.y = p.y; },
    end: (u, up) => up && u.dx <= -QUEUE_DRAG,
    lost: u => u.dx <= -QUEUE_DRAG,
    targets: () => livingRow().filter(e => boomOn() || !e.T.object),
    draw(u, g) { try { drawQueueDrag(u, g || ctx); } catch (err) { /* a drawing never stops the fight */ } },
  };

  // ---- effects (registered once, at the first fight: FX loads after the kits) ---------------------------------
  const AN = DD.data && DD.data.anims;
  if (AN) {
    AN.qingButt = Object.assign({}, AN.butt || { dur: 0.9, hit: [0.42], lunge: 0.55, peak: 0.38 }, { fx: 'dash' });
    AN.qingShot = Object.assign({}, AN.aid || { dur: 0.85, hit: [0.42], lunge: 0, peak: 0.3 }, { fx: null });
    AN.qingNeedle = Object.assign({}, AN.aid || { dur: 0.85, hit: [0.42], lunge: 0, peak: 0.3 }, { fx: null });
    AN.qingQueue = Object.assign({}, AN.queue || { dur: 1.5, hit: [1.0], step: 0.08, cut: 0.8 }, { fx: 'gust' });
  }
  // the hand he works with (world space, where the hero stands)
  const handPt = () => ({ x: G.hero.x + 34, y: G.hero.y - HERO_R * 0.55 });
  function syringe(g, x, y, ang, col, a) {
    g.save(); g.translate(x, y); g.rotate(ang); g.globalAlpha = a;
    g.fillStyle = 'rgba(10,16,14,0.55)'; FX.rrect(g, -22, -6, 36, 12, 4); g.fill();
    g.fillStyle = FX.rgba(col, 0.85); FX.rrect(g, -20, -4, 26, 8, 3); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(-26, -7, 4, 14); g.fillRect(-30, -2, 6, 4);
    g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, 0); g.lineTo(30, 0); g.stroke();
    g.restore();
  }
  const BUTT = {
    start(A, S) { FX.preset('charge', S.from.x, S.from.y, { color: A.qBoost ? MINT : S.col, dur: 0.24, r: 40, n: 8, release: false }); },
    draw(A, g, t, S) {                              // the pistol grip comes down on them: a short heavy arc just before the blow
      const e = S.main, t1 = A.anim.hit[0], t0 = t1 - 0.15;
      if (!e || t < t0 || t > t1 + 0.1) return;
      const u = FX.ease.clamp((t - t0) / (t1 - t0)), fade = t > t1 ? 1 - (t - t1) / 0.1 : 1, r = e.r * 1.3;
      const a0 = -2.5, a1 = -0.35, a = a0 + (a1 - a0) * FX.ease.out(u);
      g.globalCompositeOperation = 'lighter';
      FX.blade(g, e.x + Math.cos(a0) * r, e.y + Math.sin(a0) * r, e.x + Math.cos(a) * r * 0.25, e.y + Math.sin(a) * r * 0.25, 16, A.qBoost ? MINT : S.col, fade, 1, 0.8);
      if (A.qBoost && S.tgs.length > 1) {           // 看準了: a thin line of light already runs through both
        const b = S.tgs[S.tgs.length - 1];
        FX.blade(g, S.from.x, S.from.y, b.x, b.y, 5, MINT, 0.7 * fade, u, 0.5);
      }
      g.globalCompositeOperation = 'source-over';
    },
    hit(A, S, I) {
      const boost = !!A.qBoost;
      FX.preset('punch', I.x, I.y, { color: boost ? MINT : S.col, angle: I.ang, power: boost ? 0.82 : 0.6, target: I.e, debris: '#9d927f' });
      FX.ring(I.x, I.y, 10, I.e.r * 1.5, { color: PALE, thin: true, dur: 0.2, sq: 0.5, rot: I.ang + Math.PI / 2 });
      if (boost) {
        FX.preset('pierce', I.x, I.y, { color: MINT, angle: I.ang, r: I.e.r, power: 0.4 });
        if (I.first) { FX.flash({ mode: 'add', color: MINT, a: 0.16, dur: 0.1 }); FX.text('看準了', I.x, I.y - I.e.r - 46, { kind: 'label', color: MINT, size: 32 }); }
      }
      if (A.qAdd && I.first) FX.sparks(I.x, I.y, 12, GOLD, { v: 460, life: 0.35 });
    },
  };
  const aidAct = col => ({
    start(A) { const p = handPt(); FX.preset('charge', p.x, p.y, { color: col, dur: 0.34, r: 34, n: 10, release: false }); },
    draw(A, g, t) {                                 // a syringe glints in his hand, lifts, flicks
      const t1 = A.anim.hit[0];
      if (t > t1 + 0.06) return;
      const u = FX.ease.clamp(t / t1), p = handPt();
      syringe(g, p.x, p.y - 30 * FX.ease.out(u), -0.5 - 0.9 * FX.ease.inOut(u), col, Math.min(1, t / 0.12));
      if (u > 0.6) FX.glow(p.x, p.y - 30, 40, col, 0.08);
    },
  });
  const QUEUE = {
    start(A, S) {
      for (const e of S.tgs) FX.decal(A.qBoom ? 'glow' : 'dial', e.x, e.y + e.r * 0.92, { r: e.r * 1.35, color: A.qBoom ? GOLD : MINT, life: 1.7, spin: -0.8, delay: (A.anim.cut || 0.8) - 0.1 });
    },
    draw(A, g, t, S) {                              // after the cut a wave of light rolls out from him across the row
      const cut = A.anim.cut || 0.8;
      if (t < cut) return;
      const k = FX.ease.clamp((t - cut) / 0.4), h = G.hero, col = A.qBoom ? GOLD : MINT;
      if (k >= 1) return;
      g.globalCompositeOperation = 'lighter';
      g.lineWidth = 10 * (1 - k) + 2; g.strokeStyle = FX.rgba(col, 0.7 * (1 - k));
      g.beginPath(); g.ellipse(h.x, h.y, 80 + 900 * FX.ease.out(k), (80 + 900 * FX.ease.out(k)) * 0.42, 0, Math.PI, Math.PI * 2); g.stroke();
      g.globalCompositeOperation = 'source-over';
    },
    hit(A, S, I) {
      if (A.qBoom) {                                // 下猛藥: what he wrote down goes off in them
        FX.impact(I.x, I.y, { power: I.last ? 0.95 : 0.72, angle: -Math.PI / 2, color: GOLD, target: I.e, spread: 3 });
        FX.ring(I.x, I.y, 12, I.e.r * 2.4, { color: GOLD, dur: 0.4 });
        FX.sparks(I.x, I.y, 14, MINT, { v: 560, life: 0.4 });
        if (I.first) FX.text('下猛藥', I.x, I.y - I.e.r - 60, { kind: 'label', color: GOLD, size: 36 });
        return;
      }
      FX.ring(I.x, I.y, I.e.r * 0.4, I.e.r * 2.1, { color: MINT, thin: true, dur: 0.36 });
      FX.sparks(I.x, I.y, 8, PALE, { angle: Math.atan2(I.e.y - G.hero.y, I.e.x - G.hero.x), spread: 1.2, v: 380, grav: 0 });
      if (I.first) FX.text('先等一下喔～', G.hero.x, G.hero.y - HERO_R - 80, { kind: 'label', color: MINT, size: 30 });
    },
  };
  let fxDone = false;
  function fxOnce() {
    const F = fx();
    if (fxDone || !F || typeof F.defAct !== 'function') return;
    fxDone = true;
    try {
      if (F.sfxStyle) Object.assign(F.sfxStyle, { qingButt: 'punch', qingQueue: 'whoosh', qingShot: 'pierce', qingNeedle: 'pierce' });
      F.defAct('qingButt', BUTT);
      F.defAct('qingShot', aidAct(MINT));
      F.defAct('qingNeedle', aidAct(GOLD));
      F.defAct('qingQueue', QUEUE);
    } catch (err) { console.error('[晴哥] 特效登記出錯', err); }
  }
  // On a teammate's status bar (screen space): the dart flies there, the bar lights up; the needle stabs for 借你一點勁.
  function shotFx(q, kind) {
    const F = fx(), i = G.party.indexOf(q);
    if (!F || i < 0) return;
    const R = panelRow(i), cx = R.x + 38, cy = R.y + R.h / 2, col = kind === 'heal' ? MINT : GOLD;
    const p = handPt(), fx0 = W / 2, fy0 = (ARENA.t + ARENA.b) / 2, z = 1.14;   // where the hand shows under the attack camera
    const sx = fx0 + (p.x - fx0) * z, sy = fy0 + (p.y - fy0) * z;
    F.draw((g, u, t) => {
      const fly = F.ease.clamp(t / 0.14);
      if (fly < 1) { g.globalCompositeOperation = 'lighter'; F.blade(g, sx, sy, sx + (cx - sx) * fly, sy + (cy - sy) * fly, 8, col, 1, 1, 0.55); g.globalCompositeOperation = 'source-over'; return; }
      const k = (t - 0.14) / 0.56;
      if (k >= 1) return;
      g.globalAlpha = 0.5 * (1 - k); g.fillStyle = col; F.rrect(g, R.x, R.y, R.w, R.h, 14); g.fill();
      g.globalAlpha = 1 - k; g.lineWidth = 5 * (1 - k) + 1; g.strokeStyle = col;
      F.rrect(g, R.x - 4 - 10 * k, R.y - 4 - 10 * k, R.w + 8 + 20 * k, R.h + 8 + 20 * k, 16); g.stroke();
      if (kind === 'lend') {                        // the needle goes in at the avatar
        const s = Math.min(1, k * 3), ax = cx + 34 - 20 * s, ay = cy - 34 + 20 * s;
        g.globalAlpha = 1 - k; syringe(g, ax, ay, Math.PI * 0.75, GOLD, 1 - k);
      } else {                                      // little crosses rise off the bar
        g.fillStyle = '#ffffff';
        for (let j = 0; j < 4; j++) { const xx = R.x + 60 + j * 38, yy = cy + 8 - 46 * k - (j % 2) * 10; g.globalAlpha = (1 - k) * 0.9; g.fillRect(xx - 6, yy - 2, 12, 4); g.fillRect(xx - 2, yy - 6, 4, 12); }
      }
      g.globalAlpha = 1;
    }, 0.72, { layer: 'screen' });
  }
  // The record went off: a band of light runs down the three status bars.
  function fullFx(me, col) {
    const F = fx();
    if (!F) return;
    const rows = G.party.map((q, i) => (q.dead ? null : panelRow(i))).filter(Boolean);
    F.draw((g, u, t) => {
      rows.forEach((R, j) => {
        const k = F.ease.clamp((t - j * 0.08) / 0.5);
        if (k <= 0 || k >= 1) return;
        g.globalAlpha = 0.45 * (1 - k); g.fillStyle = col; F.rrect(g, R.x, R.y, R.w, R.h, 14); g.fill();
        const bx = R.x + R.w * F.ease.out(k);
        g.globalAlpha = 0.8 * (1 - k); g.fillStyle = '#ffffff'; g.fillRect(bx - 4, R.y + 4, 8, R.h - 8);
      });
      g.globalAlpha = 1;
    }, 0.9, { layer: 'screen' });
  }

  // ---- the kit -------------------------------------------------------------------------------------------------
  DD.kits.qing = {
    id: ID, name: '晴哥', glyph: '晴', color: '#66C7B4', ears: 'floppy', spd: 5.2, hp: 50,
    passive: { name: '看在眼裡', desc: '我方掉的血他都記著，記滿 45，全隊各回 8、血條最短的回 16。' },
    basic: { name: '槍托', color: PALE, area: 'single', anim: 'qingButt', dmg: 8, en: 25, desc: '打一隻 8。',
      can(m) { sync(m); return true; },            // just before the move is set up: 看準了 decides the area here
      start(A, B) {
        const me = A.member, k = me.ks;
        A.qAdd = k.tal.m4 ? k.stack * DRAW_STEP : 0;
        if (k.tal.m5 && k.rec >= SHARP_MIN) {        // 看準了: the whole record goes into this blow
          A.qBoost = k.rec; A.qPierce = true; k.rec = 0; k.bump = performance.now();
          B.popOn(me, '看準了　+' + A.qBoost, MINT, 26);
        }
      },
      dmgFn(A) { return 8 + (A.qBoost || 0) + (A.qAdd || 0); },
      end(A) { A.qPierce = false; sync(A.member); } },
    s1: { name: '打一針就好', color: MINT, target: 'ally', anim: 'qingShot', en: 30,
      desc: '補一位隊友 20；那位下次挨打 +40%。放開時停在誰的狀態欄就補誰，停在別處就補血條最短的。',
      can(m, B) { return B.living().some(wantsHeal) || '沒人要補'; },
      allyOk(q) { return wantsHeal(q); },
      pickAlly(o, B) { return lowest(B.living().filter(wantsHeal)); },
      ally(A, q, B) {
        const me = A.member, T = me.ks.tal;
        B.heal(q, SHOT_HEAL, { from: me, tag: '打一針就好' });
        if (T.m3) cleanse(me, q, B);               // 順便檢查: cleared first, so his own 破綻 below stays
        B.addStatus(q, 'expose', { v: SHOT_EXPOSE, src: me, qingOwn: true });
        if (T.m3) me.ks.ward[q.id] = true;
        shotFx(q, 'heal');
      } },
    s2: { name: '借你一點勁', color: GOLD, target: 'ally', anim: 'qingNeedle', en: 35,
      desc: '扎一位隊友 8 血，他下一招 +60%。放開時停在誰的狀態欄就扎誰；這一針不會把人扎倒。',
      can(m, B) { return B.living().some(q => q !== m && !q.anchored) || '沒有隊友可以扎'; },
      allyOk(q, me) { return q !== me && !q.anchored; },
      pickAlly(o, B) {                              // the one waiting in line first, else whoever is furthest along the bar
        const me = o.member, list = B.living().filter(q => q !== me && !q.anchored);
        const queued = (G.readyQ || []).map(i => G.party[i]).find(q => list.includes(q));
        return queued || list.slice().sort((a, b) => b.av - a.av)[0] || null;
      },
      ally(A, q, B) {
        const lost = B.cost(q, LEND_COST);
        if (lost > 0) B.addNext(q, Math.round(LEND_PCT * lost / LEND_COST), '借勁');   // under 9 hp: down to 1, the bonus in proportion
        else B.popOn(q, '扎不下去', CREAM, 24);
        shotFx(q, 'lend');
      } },
    ult: { name: '排後面', mode: DD.ultModes ? 'qingQueue' : 'bar', anim: 'qingQueue', color: MINT, dmg: 0, pierce: true,
      desc: '在上方跑條往左拖，敵人全體的跑條往後退 40%，不造成傷害。一般敵人蓄力時放，可以打斷（頭目打不斷）。',
      start(A, B) {
        const me = A.member, k = me.ks;
        if (k.tal.m6) {                              // 下猛藥: the record goes off instead
          A.qBoom = Math.min(BOOM_MAX, BOOM_BASE + Math.floor(k.rec / 2)); k.rec = 0; k.bump = performance.now();
          sync(me);
        }
      },
      dmgFn(A) { return A.qBoom || 0; } },
    entry: { name: '先體檢', kind: 'custom', desc: '每波開打，記錄至少有 15（全連 22）。',
      run(c) { c.self.ks.checkup = Math.floor(CHECKUP * c.mult); floorRec(c.self); } },
    init(m) {
      Object.assign(m.ks, { rec: 0, act: 0, fired: -1, stack: 0, checkup: 0, hp: {}, ward: {}, bump: 0, tal: readTalents() });
      if (m.P && m.P.basic) sync(m);
      fxOnce();
    },
    on: {
      battleStart(c) { snap(c.self); fxOnce(); },
      waveStart(c) { const k = c.self.ks; k.act++; k.stack = 0; floorRec(c.self); snap(c.self); },   // 抽一管 lasts to the end of the wave
      turn(c) { c.self.ks.act++; snap(c.self); sync(c.self); },
      turnEnd(c) { c.self.ks.act++; },
      moveStart(c) { c.self.ks.act++; snap(c.self); },
      moveEnd(c) { c.self.ks.act++; sync(c.self); },
      ultStart(c) { c.self.ks.act++; snap(c.self); },
      ultEnd(c) { c.self.ks.act++; },
      enemyAct(c) { c.self.ks.act++; snap(c.self); },
      enemyActEnd(c) { c.self.ks.act++; },
      window(c) { liftRecLine(c.self); },
      hurt(c, B) {                                  // 齊叔's 搬血 is not counted (when the engine tags it)
        if (c.target) c.self.ks.hp[c.target.id] = c.target.hp;
        if (c.transfer || c.tag === '搬血') return;
        addRec(c.self, c.amount, B);
      },
      heal(c) { if (c.target) c.self.ks.hp[c.target.id] = c.target.hp; },
      ko(c, B) {                                    // a teammate went down: what they still had counts (the overkill does not)
        if (c.side !== 'us' || !c.target || c.target === c.self) return;
        addRec(c.self, c.self.ks.hp[c.target.id] || 0, B);
        c.self.ks.hp[c.target.id] = 0;
      },
      strike(c, B) {                                // 排後面 lands on each of them in turn
        const me = c.self, A = c.A, e = c.enemy;
        if (!A || A.kind !== 'ult' || c.member !== me || A.U !== me.P.ult || me.ks.tal.m6) return;
        if (!e || e.dead || e.T.object) return;
        B.push(e, QUEUE_PUSH, { src: me });
        B.interrupt(e);
        if (me.ks.tal.m2) { B.addStatus(e, 'weak', { src: me }); B.addStatus(e, 'expose', { v: CALM_EXPOSE, src: me }); }   // 鎮定劑
      },
      statusIn(c, B) {                              // 順便檢查: the next bad status on someone he looked after does not stick
        const k = c.self.ks, q = c.target;
        if (!q || c.block || !k.ward[q.id] || !isBad(c.kind) || (c.o && c.o.qingOwn)) return;
        c.block = true; delete k.ward[q.id];
        B.popOn(q, '擋下' + statusName(c.kind), MINT, 24);
      },
    },
    ui: {
      topBar(m) {
        const now = performance.now(), t = recLabel(m, now);
        aimOverlay(m);
        try { drawRecBar(m, t.text, now); } catch (err) { /* a drawing never stops the fight */ }
        return t;
      },
      preview(m) { return preview(m); },
      ring(m) { return m.ks.tal && m.ks.tal.m4 && m.ks.stack ? { n: m.ks.stack, max: DRAW_MAX, color: GOLD } : null; },
      tag(m) { return m.ks.tal && m.ks.tal.m5 && m.ks.rec >= SHARP_MIN ? { text: '看準了', color: MINT } : null; },
    },
    guest: { spd: 5.2, dmg: 10, name: '槍托' },
  };
})();
