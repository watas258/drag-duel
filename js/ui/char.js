'use strict';
// M1：名冊（DD.UI 'roster'）與角色詳情（DD.UI 'char'，opts { id, tab }）
//   tab：'info' 資料／'moves' 招式／'talent' 天賦盤（阿拾叫季節點）／'grow' 升級／'story' 故事
//   規則（升級、突破、天賦點、交情）在 js/core/save.js 的 M1 區塊；這裡只管畫面。
(() => {
  const cx = DD.cx, h = cx.h, P = DD.Profile;
  const M = id => DD.data.meta[id];
  const land = () => innerWidth / Math.max(1, innerHeight) >= 21 / 20;
  const U = () => (land() ? Math.min(innerWidth / 1280, innerHeight / 720) : Math.min(innerWidth / 720, innerHeight / 1280));
  cx.U = U; cx.land = land;
  // a portrait sized in layout units (CSS decides the box; the canvas only needs enough pixels)
  cx.pic = (id, units, o) => {
    const c = DD.portrait(id, Object.assign({ size: Math.max(32, Math.round(units * U())) }, o));
    c.style.width = c.style.height = '';
    return c;
  };
  const ownedList = () => cx.metaList().filter(m => P.owned(m.id)).map(m => m.id);
  cx.where = id => (P.anchor() === id ? 'anchor' : P.team().includes(id) ? 'team' : null);
  // a story behind a flag (晴哥's 收不太到: after the betrayal chapter) doesn't exist until the flag is up: no title, no lock
  const shown = s => !s.flag || !!P.flag(s.flag);
  const unreadStory = id => {
    const m = M(id), b = P.bondInfo(id), rd = P.get().read || {};
    return (m.stories || []).some((s, i) => shown(s) && b.lv >= s.bond && !rd['m1:' + id + ':' + i]);
  };

  // ---- the bag that's waiting the first time you open the roster (boss can change or drop it) ----
  DD.data.m1StarterBag = DD.data.m1StarterBag || {
    items: { food_bento: 2, food_can: 4, food_noodle: 6, mat_tape: 4, photo_old: 1 },
    text: '門口放著一袋東西。袋子上用麥克筆寫著：「先吃，不夠再說。」',
  };

  // ======================= 名冊 =======================
  let rSort = DD.Save.get('m1.sort', 'join');
  cx.screen('roster', (root, frame) => {
    frame.classList.add('cx-rosterframe');
    const sortBox = h('div.cx-sort');
    const count = h('p.cx-count');
    const head = h('header.cx-head', null,
      cx.backBtn(() => cx.close('roster')),
      h('div.cx-titles', null, h('p.cx-eb', null, '租屋處'), h('h1.cx-h1', null, '名冊')),
      h('div.cx-head-r', null, sortBox, count));
    const grid = h('div.cx-rgrid');
    const scroller = h('div.cx-scroll.cx-rscroll', null, grid);
    frame.append(head, scroller);

    function card(m, i) {
      const id = m.id, has = P.owned(id), w = cx.where(id);
      const tag = w ? (w === 'anchor' ? '壓陣' : '出戰') : (has && cx.notYet(id) ? cx.NOT_YET : null);
      const el = h('button.cx-rcard' + (has ? '' : '.is-locked'), { '--c': m.color, '--i': i, 'data-id': id, 'aria-label': has ? m.name : '還沒遇到的人' },
        h('i.cx-rcard-strip'),
        h('div.cx-rcard-pic', null, cx.pic(id, 320, { locked: !has })),
        tag ? h('span.cx-tape.cx-rcard-tag' + (w ? '' : '.is-quiet'), null, tag) : null,
        has && P.todo(id) ? h('i.cx-dot.cx-rcard-dot') : null,
        h('div.cx-rcard-info', null,
          h('p.cx-rcard-eb', null, has ? m.animal : '還沒遇到'),
          h('p.cx-rcard-name', null, has ? m.name : '？？？'),
          has ? h('p.cx-rcard-lv', null, h('small', null, 'Lv'), h('b.cx-num', null, String(P.char(id).lv)), h('span.cx-num', null, '／' + P.cap(id)))
            : h('p.cx-rcard-hint', null, m.joinHint || '')));
      cx.tap(el, () => {
        if (has) DD.UI.open('char', { id });
        else cx.toast(root, '還沒遇到' + (m.joinHint ? '（' + m.joinHint + '）' : '') + '。');
      }, has ? 'ui_tap' : 'ui_error');
      return el;
    }
    // people you haven't met don't show up at all (no names, no hints): one quiet card says there are more
    const moreCard = i => h('div.cx-rcard.is-more', { '--i': i, 'aria-hidden': 'true' },
      h('i.cx-rcard-strip'),
      h('div.cx-more-in', null, h('span.cx-more-ring'), h('p.cx-more-t', null, '還有人沒遇到'), h('p.cx-more-s', null, '路上會再碰到的。')));
    function render() {
      sortBox.textContent = '';
      [['join', '入隊順序'], ['lv', '等級']].forEach(([k, label]) => sortBox.append(cx.tap(
        h('button.cx-chip' + (rSort === k ? '.is-on' : ''), { 'aria-pressed': rSort === k ? 'true' : 'false' }, label),
        () => { if (rSort === k) return; rSort = k; DD.Save.set('m1.sort', k); render(); })));
      const all = cx.metaList(), own = all.filter(m => P.owned(m.id)), more = own.length < all.length;
      if (rSort === 'lv') own.sort((a, b) => P.char(b.id).lv - P.char(a.id).lv || a.order - b.order);
      count.textContent = own.length + ' 人';
      grid.textContent = '';
      own.forEach((m, i) => grid.append(card(m, i)));
      if (more) grid.append(moreCard(own.length));
    }
    DD.bus.on('ui:close', e => { if (e.name !== 'roster' && DD.UI.isOpen('roster')) render(); });
    return {
      open() {
        render();
        scroller.scrollTop = 0;
        const bag = DD.data.m1StarterBag;
        if (bag && !P.flag('m1Bag')) {
          P.flag('m1Bag', 1);
          P.grant({ items: bag.items });
          setTimeout(() => {
            cx.sfx('reward');
            cx.card(root, bag.text, Object.entries(bag.items).map(([k, n]) => cx.itemName(k) + ' ×' + n).join('　'));
            render();
          }, 320);
        }
      },
      render,
    };
  });

  // ======================= 角色詳情 =======================
  const TABS = [['info', '資料'], ['moves', '招式'], ['talent', '天賦盤'], ['grow', '升級'], ['story', '故事']];
  const KIND = { passive: '被動', passive2: '被動', basic: '普攻', s1: '技能一', s2: '技能二', ult: '大招', entry: '進場技' };
  const GEST = {
    tap: '點一下', short: '短拉', long: '長拉', hold: '按住再放', left: '往左拖', slash: '橫劃', line: '拖一條線', down: '往下拉',
    circle: '畫一圈', draw: '畫線', steer: '按住帶著走', link: '開場連線', passive: '',
  };
  const STAT_ANG = [15, 45, 75, 105, 135, 165];               // the six stat nodes: 12 o'clock → 6 o'clock, clockwise
  const SLOT_ANG = { p1: [345, 315], p2: [285, 255], p3: [225, 195] };
  const NUM = ['一', '二', '三', '四', '五', '六'];
  const pt = (a, r) => [300 + r * Math.sin(a * Math.PI / 180), 300 - r * Math.cos(a * Math.PI / 180)];
  const f1 = v => Math.round(v * 10) / 10;
  const arc = (a0, a1, r) => {
    const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r);
    return 'M' + f1(x0) + ' ' + f1(y0) + ' A' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + f1(x1) + ' ' + f1(y1);
  };
  const DEFS = '<defs><radialGradient id="cxFace" cx="50%" cy="42%" r="62%"><stop offset="0" style="stop-color:var(--night-2,#1B252B)"/><stop offset="1" style="stop-color:var(--night-0,#0B0F12)"/></radialGradient>' +
    '<radialGradient id="cxBall" cx="35%" cy="30%" r="75%"><stop offset="0" style="stop-color:var(--lamp-hi,#FFD892)"/><stop offset=".55" style="stop-color:var(--lamp,#F2B45A)"/><stop offset="1" style="stop-color:var(--lamp-lo,#A8692A)"/></radialGradient>' +
    '<filter id="cxGlow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
  const bezel = () => {
    let s = '<circle cx="300" cy="300" r="246" class="cx-d-bezel"/><circle cx="300" cy="300" r="232" fill="url(#cxFace)" class="cx-d-face"/>';
    for (let i = 0; i < 60; i++) {
      const a = i * 6, big = i % 5 === 0, [x0, y0] = pt(a, big ? 214 : 222), [x1, y1] = pt(a, 230);
      s += '<line x1="' + f1(x0) + '" y1="' + f1(y0) + '" x2="' + f1(x1) + '" y2="' + f1(y1) + '" class="cx-d-tick' + (big ? ' is-big' : '') + '"/>';
    }
    return s;
  };
  // the dial is drawn in a 512-unit box and shown about 380–400u wide: every word in it is >= 30 units (= 22u on screen)
  const RING = 190, NODE_R = 46;
  // a wedge of the ring (a0 → a1 clockwise, r0 → r1): the big, forgiving tap area of one stat node
  const wedge = (a0, a1, r0, r1) => {
    const [x0, y0] = pt(a0, r0), [x1, y1] = pt(a0, r1), [x2, y2] = pt(a1, r1), [x3, y3] = pt(a1, r0);
    return 'M' + f1(x0) + ' ' + f1(y0) + ' L' + f1(x1) + ' ' + f1(y1) + ' A' + r1 + ' ' + r1 + ' 0 0 1 ' + f1(x2) + ' ' + f1(y2) +
      ' L' + f1(x3) + ' ' + f1(y3) + ' A' + r0 + ' ' + r0 + ' 0 0 0 ' + f1(x0) + ' ' + f1(y0) + ' Z';
  };

  cx.screen('char', (root, frame) => {
    frame.classList.add('cx-charframe');
    let id = 'ashi', tab = 'info', justLit = null, moodT = 0;
    const hero = h('section.cx-hero');
    const tabsBar = h('nav.cx-tabs', { role: 'tablist' });
    const tabLine = h('i.cx-tabline');
    const tabBtns = {};
    TABS.forEach(([k, label]) => {
      tabBtns[k] = cx.tap(h('button.cx-tab', { role: 'tab', 'data-tab': k }, h('span', null, label)), () => {
        if (tab === k) return;
        tab = k; cx.sfx('ui_page'); renderTabs(); renderPane(true);
      }, false);
      tabsBar.append(tabBtns[k]);
    });
    tabsBar.append(tabLine);
    const pane = h('div.cx-scroll.cx-pane');
    // portrait: the portrait folds up while you read further down, and opens again at the top
    pane.addEventListener('scroll', () => {
      if (land()) { frame.classList.remove('is-compact'); return; }
      const on = frame.classList.contains('is-compact'), room = pane.scrollHeight - pane.clientHeight;
      if (!on && pane.scrollTop > 56 && room > innerHeight * 0.24) frame.classList.add('is-compact');
      else if (on && pane.scrollTop < 4) frame.classList.remove('is-compact');
    }, { passive: true });
    const body = h('section.cx-body', null, tabsBar, pane);
    frame.append(hero, body);
    root._toastHost = body;
    let heroLv = null, heroCap = null, heroPic = null;

    // ---------- hero: portrait, name, level, bond ----------
    function renderHero(dir) {
      const m = M(id), has = P.owned(id), w = cx.where(id);
      hero.textContent = '';
      frame.style.setProperty('--c', m.color);
      heroPic = h('div.cx-hero-pic' + (dir ? (dir > 0 ? '.is-from-r' : '.is-from-l') : ''), null, cx.pic(id, land() ? 620 : 660, { locked: !has }));
      const list = ownedList(), canFlip = has && list.length > 1;
      cx.put(hero,
        h('div.cx-hero-bg'), heroPic, h('div.cx-hero-glass'), h('div.cx-hero-scrim'), h('div.cx-hero-flash'),
        cx.backBtn(() => cx.close('char')),
        canFlip ? cx.tap(h('button.cx-round.cx-flip.cx-flip-l', { 'aria-label': '上一位', html: '<i class="cx-flip-tab"></i>' + cx.icon('prev') }), () => go(-1), false) : null,
        canFlip ? cx.tap(h('button.cx-round.cx-flip.cx-flip-r', { 'aria-label': '下一位', html: '<i class="cx-flip-tab"></i>' + cx.icon('next') }), () => go(1), false) : null);
      const tag = w ? (w === 'anchor' ? '壓陣中' : '出戰中') : (has && cx.notYet(id) ? cx.NOT_YET : null);
      if (tag) hero.append(h('span.cx-tape.cx-hero-tag', null, tag));
      // the foot: name and level share one row; the "how they fight" line runs under both, so they never touch
      const name = h('div.cx-hero-name', null,
        h('p.cx-eb', null, has ? m.animal : '還沒遇到'),
        h('h1.cx-h1', null, has ? m.name : '？？？'));
      let lv = null;
      if (has) {
        const b = P.bondInfo(id);
        heroLv = h('b.cx-num.cx-hero-lvnum', null, String(P.char(id).lv));
        heroCap = h('span.cx-num.cx-hero-cap', null, '／' + P.cap(id));
        lv = h('div.cx-hero-lv', null,
          h('div.cx-hero-lvrow', null, h('small', null, 'Lv'), heroLv, heroCap),
          h('div.cx-hero-bond', null, h('span.cx-lamps.is-small', null, P.BOND.map((_, i) => h('i' + (i <= b.lv ? '.is-on' : '')))), h('span', null, b.name)));
      } else { heroLv = heroCap = null; }
      hero.append(h('div.cx-hero-foot', null,
        cx.put(h('div.cx-hero-row'), name, lv),
        h('p.cx-hero-how', null, has ? m.how : '')));
    }
    function syncHero() {
      if (!heroLv || !P.owned(id)) return;
      const lv = String(P.char(id).lv), cap = '／' + P.cap(id), b = P.bondInfo(id);
      if (heroLv.textContent !== lv) heroLv.textContent = lv;
      if (heroCap.textContent !== cap) heroCap.textContent = cap;
      hero.querySelectorAll('.cx-hero-bond .cx-lamps i').forEach((el, i) => el.classList.toggle('is-on', i <= b.lv));
      const bn = hero.querySelector('.cx-hero-bond > span:last-child');
      if (bn) bn.textContent = b.name;
    }
    function bumpHeroLv() {
      if (!heroLv) return;
      heroLv.textContent = String(P.char(id).lv); heroCap.textContent = '／' + P.cap(id);
      heroLv.classList.remove('cx-roll'); void heroLv.offsetWidth; heroLv.classList.add('cx-roll');
      const fl = hero.querySelector('.cx-hero-flash');
      if (fl) { fl.classList.remove('is-on'); void fl.offsetWidth; fl.classList.add('is-on'); }
      // a happy face for a moment
      if (heroPic) {
        heroPic.textContent = ''; heroPic.append(cx.pic(id, land() ? 620 : 660, { mood: 'happy' }));
        clearTimeout(moodT);
        moodT = setTimeout(() => { if (heroPic && heroPic.isConnected) { heroPic.textContent = ''; heroPic.append(cx.pic(id, land() ? 620 : 660)); } }, 1800);
      }
    }
    // swipe the portrait to flip through the people you have
    let sw = null;
    hero.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; sw = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    hero.addEventListener('pointerup', e => {
      if (!sw) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) go(dx < 0 ? 1 : -1);
    });
    hero.addEventListener('pointercancel', () => { sw = null; });
    function go(d) {
      const list = ownedList();
      if (list.length < 2 || !P.owned(id)) return;
      id = list[(list.indexOf(id) + d + list.length) % list.length];
      cx.sfx('ui_page');
      renderAll(d);
    }

    // ---------- tabs ----------
    function renderTabs() {
      const has = P.owned(id);
      syncHero();
      tabsBar.hidden = !has;
      if (!has) return;
      for (const [k, label] of TABS) {
        const b = tabBtns[k];
        b.firstChild.textContent = k === 'talent' && id === 'ashi' ? '季節點' : label;
        b.classList.toggle('is-on', k === tab);
        b.setAttribute('aria-selected', k === tab ? 'true' : 'false');
        const dot = k === 'talent' ? id !== 'ashi' && P.talentPts(id).free > 0
          : k === 'grow' ? P.canAscend(id) || (P.char(id).lv < P.cap(id) && P.FOOD.some(f => P.count(f) > 0))
            : k === 'story' ? unreadStory(id) : false;
        let d = b.querySelector('.cx-dot');
        if (dot && !d) b.append(h('i.cx-dot'));
        if (!dot && d) d.remove();
      }
      requestAnimationFrame(placeLine);
    }
    function placeLine() {
      const b = tabBtns[tab];
      if (!b || !b.offsetWidth) return;
      tabLine.style.transform = 'translateX(' + (b.offsetLeft + b.offsetWidth / 2) + 'px)';
    }

    // ---------- panes ----------
    function renderPane(fade) {
      const box = h('div.cx-panebox' + (fade ? '.cx-fadein' : ''));
      if (!P.owned(id)) lockedPane(box);
      else ({ info, moves, talent: id === 'ashi' ? seasons : talent, grow, story })[tab](box);
      pane.textContent = '';
      pane.append(box);
      if (fade) { pane.scrollTop = 0; frame.classList.remove('is-compact'); }
    }
    function lockedPane(box) {       // (only reachable by id; the roster never lists people you haven't met)
      box.append(h('div.cx-panel.cx-locked', null, h('p.cx-h3', null, '還沒遇到。'), h('p.cx-sub', null, '路上會再碰到的。')));
    }
    // 資料
    function info(box) {
      const m = M(id), st = P.stats(id);
      const row = (k, v, unit, plus) => h('div.cx-stat', null,
        h('span.cx-stat-k', null, k),
        h('b.cx-num.cx-stat-v', null, String(v)), unit ? h('span.cx-stat-u', null, unit) : null,
        plus ? h('span.cx-stat-p', null, '天賦 ＋' + plus + '%') : null);
      cx.put(box,
        h('div.cx-panel.cx-stats', null, row('生命', st.hp, null, st.hpPct), row('攻擊', cx.fmt(st.atk), null, st.atkPct), row('跑條', st.bar.toFixed(1), '秒跑滿')),
        cx.notYet(id) ? h('p.cx-note', null, '還不能上場：這一章他守在大樓裡，下一章才會跟著出門打。') : null,
        m.lines && m.lines.team ? h('div.cx-quote', null, h('p.cx-eb', null, '出門前會說'), h('p', null, '「' + m.lines.team + '」')) : null,
        h('div.cx-paper.cx-intro', null, h('i.cx-paper-tape'), h('p', null, m.intro)),
        h('div.cx-marks', null, h('p.cx-eb', null, '一眼認得出來'), h('ul', null, (m.marks || []).map(t => h('li', null, t)))));
    }
    // 招式
    function moves(box) {
      const m = M(id), sk = m.skills, picks = P.talentPicks(id), ren = {};
      if (m.talents && !m.talents.seasons) for (const k of ['p1', 'p2', 'p3']) {
        const n = picks[k] && m.talents[k] && m.talents[k][picks[k]];
        if (n && n.renames) Object.assign(ren, n.renames);
      }
      const resting = id === 'ashi' && P.anchor() === 'ashi';
      if (resting) box.append(h('p.cx-note', null, '他現在站在後面壓陣：招式先收著，點亮的季節點照樣有效。'));
      ['passive', 'passive2', 'basic', 's1', 's2', 'ult', 'entry'].forEach(k => {
        const s0 = sk[k];
        if (!s0) return;
        const s = ren[k] ? Object.assign({}, s0, ren[k], { detail: '天賦盤點亮的格子，把原本的「' + cx.skillName(id, s0) + '」換掉了。' }) : s0;
        const g = GEST[s.gesture] || '';
        const row = h('button.cx-move' + (resting && k !== 'passive2' ? '.is-rest' : '') + (ren[k] ? '.is-swapped' : ''), { 'aria-expanded': 'false', 'data-k': k },
          h('span.cx-move-ico', { html: cx.icon(s.gesture || 'tap') }),
          h('span.cx-move-main', null,
            h('span.cx-move-kind', null, KIND[k] + (g ? '　·　' + g : '')),
            h('span.cx-move-name', null, cx.skillName(id, s)),
            h('span.cx-move-desc', null, s.desc),
            s.detail ? h('span.cx-move-detail', null, s.detail) : null),
          s.detail ? h('span.cx-move-chev', { html: cx.icon('next') }) : null);
        if (s.detail) cx.tap(row, () => row.setAttribute('aria-expanded', row.getAttribute('aria-expanded') === 'true' ? 'false' : 'true'));
        box.append(row);
      });
    }
    // 天賦盤
    function talentDial() {
      const m = M(id), c = P.char(id), t = P.talentPts(id), picks = P.talentPicks(id), stats = m.talents.stats;
      let s = '<svg class="cx-dial" viewBox="44 44 512 512" role="img" aria-label="天賦盤">' + DEFS + bezel();
      s += '<path d="' + arc(2, 178, RING) + '" class="cx-d-track"/>';
      if (c.stat > 0) s += '<path d="' + arc(0, STAT_ANG[c.stat - 1], RING) + '" class="cx-d-reserve"/>';
      // mechanism hands, left half
      for (const k of ['p1', 'p2', 'p3']) SLOT_ANG[k].forEach((a, j) => {
        const side = j ? 'b' : 'a', on = picks[k] === side, [x0, y0] = pt(a, 70), [x1, y1] = pt(a, RING - 16), [sx, sy] = pt(a, RING);
        s += '<line x1="' + f1(x0) + '" y1="' + f1(y0) + '" x2="' + f1(x1) + '" y2="' + f1(y1) + '" class="cx-d-guide"/>';
        if (on) s += '<line x1="' + f1(x0) + '" y1="' + f1(y0) + '" x2="' + f1(x1) + '" y2="' + f1(y1) + '" class="cx-d-hand' + (justLit === k ? ' is-new' : '') + '" pathLength="1" filter="url(#cxGlow)"/>';
        s += '<circle cx="' + f1(sx) + '" cy="' + f1(sy) + '" r="16" class="cx-d-slot' + (on ? ' is-on' : '') + '"' + (on ? ' filter="url(#cxGlow)"' : '') + '/>';
      });
      // pair numbers between the two hands of each pair
      for (const [i, k] of ['p1', 'p2', 'p3'].entries()) {
        const a = (SLOT_ANG[k][0] + SLOT_ANG[k][1]) / 2, [x, y] = pt(a, 150);
        s += '<text x="' + f1(x) + '" y="' + f1(y + 11) + '" class="cx-d-pair">' + NUM[i] + '</text>';
      }
      // stat nodes, right half: the name and the number are written inside the node itself (攻擊／+5%)
      stats.forEach((n, i) => {
        const a = STAT_ANG[i], [x, y] = pt(a, RING), lit = i < c.stat, next = i === c.stat;
        const cls = lit ? ' is-on' : next ? (t.free > 0 ? ' is-next' : ' is-wait') : '';
        s += '<g class="cx-d-node' + cls + '" data-stat="' + i + '">' +
          '<circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + NODE_R + '" class="cx-d-nodebg"' + (lit ? ' fill="url(#cxBall)" filter="url(#cxGlow)"' : '') + '/>' +
          '<text x="' + f1(x) + '" y="' + f1(y - 5) + '" class="cx-d-nodek">' + (n.k === 'hp' ? '生命' : '攻擊') + '</text>' +
          '<text x="' + f1(x) + '" y="' + f1(y + 29) + '" class="cx-d-nodev">+' + n.v + '%</text>' +
          '<path d="' + wedge(a - 15, a + 15, 100, 258) + '" class="cx-d-hit"/></g>';
      });
      s += '<circle cx="300" cy="300" r="96" class="cx-d-hub"/><circle cx="300" cy="300" r="86" class="cx-d-hub2"/>' +
        '<text x="300" y="304" class="cx-d-big"><tspan class="is-used">' + t.used + '</tspan><tspan class="cx-d-sl">／</tspan>' + t.total + '</text>' +
        '<text x="300" y="350" class="cx-d-cap">點數</text>';
      return s + '</svg>';
    }
    function talent(box) {
      const m = M(id);
      const freeN = h('b.cx-num.cx-tal-freen'), usedT = h('p.cx-tal-used'), photoN = h('b.cx-num'), photoTip = h('p.cx-photo-tip');
      const more = h('button.cx-btn-glass', null, '多拿一點');
      const dialBox = h('div.cx-dial-wrap');
      const pairs = h('div.cx-pairs');
      // the dial on the left, the points and the old photos beside it; the three pairs right under, so a lever shows without scrolling
      box.append(
        h('div.cx-tal-top', null,
          dialBox,
          h('div.cx-tal-side', null,
            h('p.cx-eb', null, '點數'),
            h('p.cx-tal-free', null, h('span', null, '還剩'), freeN, h('span', null, '點')),
            usedT,
            cx.tap(h('button.cx-textbtn.cx-tal-reset', null, '全部收回', h('span', null, '›')), () => {
              const t = P.talentPts(id);
              if (!t.used) { cx.toast(root, '現在沒有點亮的格子。'); return; }
              P.clearTalents(id); justLit = null; cx.toast(root, '點數都收回來了。'); upd();
            }, 'ui_back'),
            h('div.cx-photo-row', null,
              h('p.cx-photo-line', null, h('span.cx-photo-ico', { html: cx.icon('photo_old') }), h('span.cx-photo-txt', null, cx.itemName('photo_old') + ' ×'), photoN),
              photoTip, more))),
        pairs,
        h('p.cx-note.is-small', null, '點數：Lv 1、5、15、25 各給一點，舊照片可以再換兩點，最多 6 點。點亮的格子隨時可以收回重點。'));
      cx.tap(more, () => {
        const cost = P.photoCost(id);
        if (cost == null) { cx.toast(root, '照片能換的點數已經拿滿了。'); return; }
        if (P.count('photo_old') < cost) { cx.toast(root, '舊照片不夠，要 ' + cost + ' 張。', 'err'); return; }
        P.buyPoint(id); cx.sfx('reward'); cx.toast(root, '多了一點。'); upd();
      }, false);
      // stat nodes: light in order, only the last one turns off
      dialBox.addEventListener('click', e => {
        const g = e.target.closest('[data-stat]');
        if (!g) return;
        e.stopPropagation();
        const i = +g.dataset.stat, c = P.char(id), t = P.talentPts(id);
        if (i === c.stat) {
          if (t.free <= 0) { nodeShake(g); cx.toast(root, '點數不夠。', 'err'); return; }
          P.setStat(id, c.stat + 1); cx.sfx('ui_confirm');
        } else if (i === c.stat - 1) { P.setStat(id, c.stat - 1); cx.sfx('ui_back'); }
        else if (i < c.stat) { cx.toast(root, '要從最後亮的那一格關。'); cx.sfx('ui_error'); return; }
        else { cx.toast(root, '要照順序一格一格點亮。'); cx.sfx('ui_error'); return; }
        justLit = null; upd();
      });
      const pairEls = {};
      ['p1', 'p2', 'p3'].forEach((k, i) => {
        const pr = m.talents[k];
        const card = side => cx.tap(h('button.cx-mech', { 'data-side': side },
          h('span.cx-mech-no', null, NUM[i] + (side === 'a' ? '．左' : '．右')),
          h('span.cx-mech-name', null, cx.skillName(id, pr[side])),
          h('span.cx-mech-desc', null, pr[side].desc)), () => pick(k, P.talentPicks(id)[k] === side ? null : side), false);
        const lever = h('div.cx-lever', { role: 'button', 'aria-label': '第' + NUM[i] + '對的撥桿' },
          h('i.cx-lever-track'), h('i.cx-lever-rod', null, h('i.cx-lever-ball')), h('i.cx-lever-pin'),
          h('span.cx-lever-lbl', null, h('i', null, '左'), h('i', null, '關'), h('i', null, '右')));
        let down = null;
        lever.addEventListener('pointerdown', e => { e.preventDefault(); down = e.clientX; try { lever.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } });
        lever.addEventListener('pointerup', e => {
          if (down == null) return;
          const r = lever.getBoundingClientRect(), fx = (e.clientX - r.left) / Math.max(1, r.width), moved = e.clientX - down;
          down = null;
          let side;
          if (Math.abs(moved) > r.width * 0.18) side = moved < 0 ? 'a' : 'b';
          else side = fx < 0.36 ? 'a' : fx > 0.64 ? 'b' : null;
          pick(k, side, lever);
        });
        lever.addEventListener('pointercancel', () => { down = null; });
        const row = h('div.cx-pair', { 'data-pair': k }, card('a'), lever, card('b'));
        pairEls[k] = { row, lever };
        pairs.append(row);
      });
      function pick(k, side, lever) {
        const cur = P.talentPicks(id)[k];
        if (cur === side) return;
        if (side && !cur && P.talentPts(id).free <= 0) {
          const lv = lever || pairEls[k].lever;
          lv.classList.remove('is-shake'); void lv.offsetWidth; lv.classList.add('is-shake');
          cx.toast(root, '點數不夠。', 'err');
          return;
        }
        P.setTalent(id, k, side);
        cx.sfx(side ? 'ui_confirm' : 'ui_back');
        justLit = side ? k : null;
        upd();
      }
      function upd() {
        const t = P.talentPts(id), picks = P.talentPicks(id), cost = P.photoCost(id);
        freeN.textContent = String(t.free);
        freeN.classList.toggle('is-zero', t.free <= 0);
        usedT.textContent = '用了 ' + t.used + ' 點，最多 ' + t.max + ' 點';
        dialBox.innerHTML = talentDial();
        photoN.textContent = String(P.count('photo_old'));
        photoTip.textContent = cost == null ? '換點數的份已經用完' : '換一點要 ' + cost + ' 張';
        more.classList.toggle('is-disabled', cost == null || P.count('photo_old') < cost);
        for (const k of ['p1', 'p2', 'p3']) {
          const { row, lever } = pairEls[k], cur = picks[k];
          lever.dataset.pos = cur === 'a' ? '-1' : cur === 'b' ? '1' : '0';
          row.querySelectorAll('.cx-mech').forEach(el => {
            const on = el.dataset.side === cur;
            if (on && !el.classList.contains('is-on') && justLit === k) { el.classList.add('is-lit'); setTimeout(() => el.classList.remove('is-lit'), 420); }
            el.classList.toggle('is-on', on);
            el.classList.toggle('is-off', !!cur && !on);
          });
        }
        renderTabs();
      }
      upd();
    }
    function nodeShake(g) { g.classList.remove('is-shake'); void g.getBoundingClientRect(); g.classList.add('is-shake'); }
    // 阿拾：季節點
    function seasons(box) {
      const m = M(id), S = m.talents.seasons, lit = P.char(id).season || 1;
      let s = '<svg class="cx-dial is-season" viewBox="44 44 512 512" role="img" aria-label="季節點">' + DEFS + bezel();
      s += '<circle cx="300" cy="300" r="' + RING + '" class="cx-d-track"/>';
      if (lit > 0) s += '<path d="' + arc(0, Math.min(359.9, (lit - 1) * 60 + 0.01), RING) + '" class="cx-d-reserve"/>';
      S.forEach((n, i) => {
        const a = i * 60, [x, y] = pt(a, RING), on = n.season <= lit, [lx, ly] = pt(a, 128);
        s += '<g class="cx-d-node' + (on ? ' is-on' : '') + '"><circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="40" class="cx-d-nodebg"' + (on ? ' fill="url(#cxBall)" filter="url(#cxGlow)"' : '') + '/>' +
          '<text x="' + f1(x) + '" y="' + f1(y + 11) + '" class="cx-d-nodev is-big">' + n.season + '</text>' +
          (on ? '<text x="' + f1(lx) + '" y="' + f1(ly + 11) + '" class="cx-d-nodek is-name">' + n.name + '</text>' : '') + '</g>';
      });
      s += '<circle cx="300" cy="300" r="96" class="cx-d-hub"/><circle cx="300" cy="300" r="86" class="cx-d-hub2"/>' +
        '<text x="300" y="300" class="cx-d-season">第 ' + lit + ' 季</text><text x="300" y="344" class="cx-d-cap">季節點</text></svg>';
      const list = h('div.cx-seasons');
      S.forEach(n => {
        const on = n.season <= lit;
        list.append(on
          ? h('div.cx-season.is-on', null, h('span.cx-season-no.cx-num', null, String(n.season)), h('div', null,
            h('p.cx-season-name', null, n.name), h('p.cx-season-desc', null, n.desc), n.detail ? h('p.cx-season-detail', null, n.detail) : null))
          : h('div.cx-season', null, h('span.cx-season-no.cx-num', null, String(n.season)), h('p.cx-season-wait', null, '第 ' + n.season + ' 季開始時')));
      });
      const now = S.find(n => n.season === lit);
      box.append(
        h('div.cx-tal-top', null,
          h('div.cx-dial-wrap', { html: s }),
          h('div.cx-tal-side', null,
            h('p.cx-eb', null, '現在'),
            h('p.cx-tal-season', null, '第 ', h('b.cx-num', null, String(lit)), ' 季'),
            now && now.name ? h('p.cx-tal-used', null, '亮著的是「' + now.name + '」') : null,
            h('p.cx-tal-tip', null, '季節點跟著季數一個一個亮，不用點數。出戰、壓陣都有效。'))),
        list);
    }
    // 升級
    function grow(box) {
      const c = P.char(id);
      const lvNum = h('b.cx-num.cx-grow-lv'), capNum = h('span.cx-num.cx-grow-cap'), bar = h('i.cx-expfill'), expTxt = h('span.cx-num');
      const prev = h('div.cx-preview');
      box.append(h('div.cx-panel.cx-growbox', null,
        h('div.cx-grow-top', null, h('p.cx-eb', null, '等級'), h('p.cx-grow-lvrow', null, h('small', null, 'Lv'), lvNum, capNum)),
        h('div.cx-expbar', null, bar),
        h('p.cx-grow-exp', null, h('span', null, '經驗'), expTxt)));
      const area = h('div.cx-grow-area');
      box.append(area);
      const fill = () => {
        const cc = P.char(id), need = P.expNeed(cc.lv), max = cc.lv >= P.LV_MAX, atCap = cc.lv >= P.cap(id);
        lvNum.textContent = String(cc.lv); capNum.textContent = '／' + P.cap(id);
        bar.style.width = (max ? 100 : Math.min(100, cc.exp / need * 100)) + '%';
        expTxt.textContent = max ? '—' : Math.min(cc.exp, need) + '／' + need;
        bar.parentNode.classList.toggle('is-full', !max && atCap && cc.exp >= need);
        if (prev.isConnected) {
          const a = P.stats(id), b = P.statsAt(id, cc.lv + 1);
          prev.textContent = '';
          prev.append(h('span.cx-eb', null, '下一級'),
            h('span', null, '生命 ', h('b.cx-num', null, String(a.hp)), ' → ', h('b.cx-num.is-lamp', null, String(b.hp))),
            h('span', null, '攻擊 ', h('b.cx-num', null, cx.fmt(a.atk)), ' → ', h('b.cx-num.is-lamp', null, cx.fmt(b.atk))));
        }
        for (const el of area.querySelectorAll('.cx-food')) {
          const n = P.count(el.dataset.item);
          el.querySelector('.cx-food-n').textContent = String(n);
          el.classList.toggle('is-empty', n <= 0);
        }
      };
      if (c.lv >= P.LV_MAX) area.append(h('div.cx-panel.cx-maxed', null, h('p.cx-h3', null, '已經是最高等級了。'), h('p.cx-sub', null, '再上去，要等下一季。')));
      else if (c.lv >= P.cap(id)) ascPanel(area);
      else {
        const foods = h('div.cx-foods');
        P.FOOD.forEach(f => {
          const el = h('button.cx-food', { 'data-item': f, 'aria-label': cx.itemName(f) },
            h('span.cx-food-ico', { html: cx.icon(f) }),
            h('span.cx-food-name', null, cx.shortName(f)),
            h('span.cx-food-exp.cx-num', null, '經驗 +' + P.FOOD_EXP[f]),
            h('span.cx-food-cnt', null, '×', h('b.cx-num.cx-food-n')));
          cx.hold(el, n => {
            const r = P.feed(id, f);
            if (!r.ok) {
              if (n === 0) {
                if (r.reason === 'none') cx.toast(root, '沒有' + cx.shortName(f) + '了。出門打贏會帶回來。', 'err');
                else if (r.reason === 'cap') cx.toast(root, '卡在上限了，先突破。');
              }
              return false;
            }
            cx.sfx('ui_tap');
            pop(el, '+' + P.FOOD_EXP[f]);
            if (r.gained) levelUp(lvNum);
            fill();
            if (P.char(id).lv >= P.cap(id)) return false;
            return true;
          }, () => {
            renderTabs();
            if (P.char(id).lv >= P.cap(id)) setTimeout(() => { if (tab === 'grow') renderPane(false); }, 520);
          });
          foods.append(el);
        });
        area.append(h('p.cx-eb.cx-grow-eb', null, '吃點東西　點一下吃一個，按住一直吃'), foods, prev,
          h('p.cx-note.is-small', null, '多的經驗不會浪費：卡在上限時先存著，突破之後接著算。'));
      }
      fill();
    }
    function pop(el, text) {
      const p = h('span.cx-pop.cx-num', null, text);
      el.append(p);
      setTimeout(() => p.remove(), 700);
    }
    function levelUp(lvNum) {
      cx.sfx('level_up');
      lvNum.classList.remove('cx-roll'); void lvNum.offsetWidth; lvNum.classList.add('cx-roll');
      const box = lvNum.closest('.cx-growbox');
      if (box) {
        box.classList.remove('is-up'); void box.offsetWidth; box.classList.add('is-up');
        const f = h('span.cx-lvup', null, '升級了');
        box.append(f); setTimeout(() => f.remove(), 1100);
      }
      bumpHeroLv();
    }
    function ascPanel(area) {
      const cost = P.ascCost(id), cap = P.cap(id), ok = P.canAscend(id);
      const gear = h('span.cx-gear', { html: cx.icon('gear') });
      const btn = h('button.cx-btn-primary' + (ok ? '' : '.is-disabled'), null, '突破');
      area.append(h('div.cx-panel.cx-asc', null,
        h('div.cx-asc-head', null, gear, h('div', null, h('p.cx-h3', null, '突破'), h('p.cx-sub', null, '等級卡在 ' + cap + '。突破之後，上限變成 ' + (cap + 10) + '。'))),
        h('ul.cx-mats', null, Object.entries(cost).map(([k, n]) => {
          const have = P.count(k);
          return h('li.cx-mat' + (have >= n ? '' : '.is-short'), null,
            h('span.cx-mat-ico', { html: cx.icon(k) }), h('span.cx-mat-name', null, cx.itemName(k)),
            h('span.cx-mat-n', null, h('b.cx-num', null, String(have)), h('span.cx-num', null, '／' + n)));
        })),
        h('div.cx-asc-go', null, btn, ok ? null : h('p.cx-why', null, '材料不夠。出門打贏會帶回來。'))));
      cx.tap(btn, () => {
        if (!P.canAscend(id)) { cx.toast(root, '材料不夠。', 'err'); return; }
        P.ascend(id);
        cx.sfx('level_up');
        btn.classList.add('is-disabled'); btn.disabled = true;
        gear.classList.add('is-turn');
        setTimeout(() => {
          cx.card(root, '上限變成 ' + P.cap(id) + ' 了。');
          bumpHeroLv(); renderTabs(); renderPane(false);
        }, 620);
      }, false);
    }
    // 故事
    function story(box) {
      const m = M(id), b = P.bondInfo(id), rd = P.get().read || {};
      box.append(h('div.cx-panel.cx-bondbox', null,
        h('p.cx-eb', null, '交情'),
        h('div.cx-bondrow', null, h('span.cx-lamps', null, P.BOND.map((_, i) => h('i' + (i <= b.lv ? '.is-on' : '')))), h('span.cx-bond-name', null, b.name)),
        h('p.cx-sub', null, b.next ? '下一段「' + b.next + '」：再一起洗出 ' + b.toNext + ' 張新照片。' : '已經不用多說什麼了。')));
      const list = h('div.cx-stories');
      let no = 0;
      (m.stories || []).forEach((s, i) => {
        if (!shown(s)) return;
        no++;
        const open = b.lv >= s.bond, read = !!rd['m1:' + id + ':' + i];
        const row = h('button.cx-story' + (open ? '' : '.is-locked'), null,
          h('span.cx-story-no.cx-num', null, '0' + no),
          h('span.cx-story-main', null, h('span.cx-story-title', null, s.title),
            h('span.cx-story-sub', null, open ? (read ? '看過了' : '還沒看') : '交情到「' + P.BOND[s.bond].name + '」')),
          open && !read ? h('i.cx-dot') : null,
          open ? h('span.cx-story-chev', { html: cx.icon('next') }) : null);
        const nth = no;
        cx.tap(row, () => (open ? reader(s, i, nth) : cx.toast(root, '交情還不夠。')), open ? 'ui_page' : 'ui_error');
        list.append(row);
      });
      box.append(list);
    }
    function reader(s, i, nth) {
      const S = P.get();
      S.read = S.read || {};
      S.read['m1:' + id + ':' + i] = 1; P.save();
      const sheet = h('article.cx-sheet', { '--c': M(id).color },
        h('i.cx-paper-tape'),
        h('p.cx-sheet-eb', null, M(id).name + '的事　之' + NUM[(nth || i + 1) - 1]),
        h('h2.cx-sheet-title', null, s.title),
        s.text.map(t => h('p', null, t)),
        h('i.cx-sheet-end'));
      const wrap = h('div.cx-reader', null, h('div.cx-scroll.cx-sheet-scroll', null, sheet));
      const close = cx.tap(h('button.cx-round.cx-sheet-close', { 'aria-label': '收起來', html: cx.icon('close') }), () => kill(), 'ui_close');
      wrap.append(close);
      wrap.addEventListener('click', e => { if (e.target === wrap || e.target.classList.contains('cx-sheet-scroll')) { cx.sfx('ui_close'); kill(); } });
      root.append(wrap);
      function kill() {
        if (!wrap.isConnected || wrap.classList.contains('is-out')) return;
        wrap.classList.add('is-out');
        setTimeout(() => wrap.remove(), 190);
        if (tab === 'story') renderPane(false);
        renderTabs();
      }
      wrap._kill = kill;
    }

    function renderAll(dir) { renderHero(dir); renderTabs(); renderPane(true); }
    DD.bus.on('ui:close', e => { if (e.name !== 'char' && DD.UI.isOpen('char')) { renderHero(0); renderTabs(); renderPane(false); } });
    return {
      open(o) {
        let want = o.id === 'shi' ? 'ashi' : o.id;
        if (!want || !M(want)) want = ownedList()[0] || 'ashi';
        id = want;
        tab = TABS.some(([k]) => k === o.tab) ? o.tab : 'info';
        justLit = null;
        renderAll(0);
      },
      close() { const r = root.querySelector('.cx-reader'); if (r) r.remove(); clearTimeout(moodT); },
      back() { const r = root.querySelector('.cx-reader'); if (r && r._kill) { cx.sfx('ui_close'); r._kill(); return true; } return false; },
      render() { renderAll(0); },
      placeLine,
    };
  });

  // redraw open screens when the window turns or resizes
  let rz = 0;
  addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => { DD.portrait.clear(); for (const n of ['roster', 'char', 'team']) if (DD.UI.isOpen(n) && cx.api(n) && cx.api(n).render) cx.api(n).render(); }, 160);
  });
})();
