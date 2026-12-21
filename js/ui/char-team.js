'use strict';
// M1：編隊（DD.UI 'team'，opts { thenNode }）
//   三格上場＋一個壓陣圓格（只有阿拾放得進去；他站那裡就不上場打）。
//   點名冊的人：放進第一個空格；點格子裡的人：拿下來。拖曳：卡和格子、格子和格子互換。長按任何人：看他的詳情。
//   有 thenNode：按鈕是「出發」→ 存隊伍、DD.Game.startNode(thenNode, retry ? { retry: true } : {})；沒有：按鈕是「確定」→ 存隊伍、關掉。
//   retry：照片卡傳進來的（已經顯影的照片 = 再打一次，不重播開頭劇情）。
//   1-2 打完以前（c1-2 存在而且還沒贏）：只能看，三格固定阿拾、蜜姊、晴哥（還沒遇到的人不放）。
(() => {
  const cx = DD.cx, h = cx.h, P = DD.Profile;
  const M = id => DD.data.meta[id];
  const canFight = id => !!M(id) && P.owned(id) && M(id).fight === true;

  cx.screen('team', (root, frame) => {
    frame.classList.add('cx-teamframe');
    let slots = [null, null, null], anchor = null, thenNode = null, retry = false, locked = false, saved = '';
    const nodeLbl = h('div.cx-team-node');
    const head = h('header.cx-head', null,
      cx.backBtn(() => leave()),
      h('div.cx-titles', null, h('p.cx-eb', null, '出門前'), h('h1.cx-h1', null, '隊伍')),
      h('div.cx-head-r', null, nodeLbl));
    const slotRow = h('div.cx-slots');
    const anchorBox = h('div.cx-anchor-wrap');
    const msg = h('p.cx-team-msg');
    const stage = h('section.cx-stage', null, slotRow, h('div.cx-stage-foot', null, msg, anchorBox));
    const strip = h('div.cx-strip');
    const stripScroll = h('div.cx-scroll.cx-strip-scroll', null, strip);
    const shelf = h('section.cx-shelf', null, h('p.cx-eb.cx-shelf-eb', null, '名冊　長按看詳情'), stripScroll);
    const goBtn = h('button.cx-btn-primary.cx-team-go');
    const why = h('p.cx-why');
    const foot = h('footer.cx-team-foot', null, why, goBtn);
    frame.append(head, stage, shelf, foot);

    const placeOf = id => (anchor === id ? 'anchor' : slots.indexOf(id) >= 0 ? slots.indexOf(id) : null);
    const problem = () => {
      if (P.owned('ashi') && !slots.includes('ashi') && anchor !== 'ashi') return '阿拾要跟著：上場，或站後面壓陣。';
      if (!slots.some(Boolean)) return '至少要有一個人上場。';
      return null;
    };
    const entryName = id => { const e = M(id).skills && M(id).skills.entry; return e ? cx.skillName(id, e) : ''; };

    // ---------- drawing ----------
    function slotEl(i) {
      const id = slots[i];
      if (!id) return h('div.cx-slot', { 'data-slot': i },
        h('span.cx-slot-no.cx-num', null, String(i + 1)),
        h('p.cx-slot-empty', null, '空著'),
        locked ? null : h('p.cx-slot-tip', null, '點下面的人'));
      const m = M(id), c = P.char(id);
      return h('div.cx-slot.is-full', { 'data-slot': i, 'data-who': id, '--c': m.color },
        h('span.cx-slot-no.cx-num', null, String(i + 1)),
        h('div.cx-slot-pic', null, cx.pic(id, 300)),
        h('div.cx-slot-info', null,
          h('p.cx-slot-name', null, m.name),
          h('p.cx-slot-lv', null, h('small', null, 'Lv'), h('b.cx-num', null, String(c.lv))),
          h('p.cx-slot-entry', null, h('span', null, '進場'), entryName(id))));
    }
    function anchorEl() {
      const el = h('div.cx-anchor' + (anchor ? '.is-full' : ''), anchor ? { 'data-anchor': '1', 'data-who': anchor, '--c': M(anchor).color } : { 'data-anchor': '1' },
        anchor ? cx.pic(anchor, 120) : h('span.cx-anchor-ring'));
      return h('div.cx-anchor-col', null, el, h('p.cx-anchor-lbl', null, '壓陣'));
    }
    function stripCard(id) {
      const m = M(id), w = placeOf(id), next = m.fight === 'next';
      const tag = w === 'anchor' ? '壓陣' : w != null ? '出戰' : next ? '下一章開放' : null;
      return h('div.cx-scard' + (w != null ? '.is-used' : '') + (next ? '.is-next' : ''), { 'data-id': id, 'data-who': id, '--c': m.color, role: 'button', tabindex: '0', 'aria-label': m.name },
        h('div.cx-scard-pic', null, cx.pic(id, 160)),
        h('p.cx-scard-name', null, m.name),
        h('p.cx-scard-lv', null, h('small', null, 'Lv'), h('b.cx-num', null, String(P.char(id).lv))),
        tag ? h('span.cx-tape.cx-scard-tag' + (w != null ? '' : '.is-quiet'), null, tag) : null);
    }
    function render() {
      slotRow.textContent = '';
      for (let i = 0; i < 3; i++) slotRow.append(slotEl(i));
      anchorBox.textContent = '';
      anchorBox.append(anchorEl());
      msg.textContent = locked ? (slots.filter(Boolean).length >= 3 ? '這一趟先讓這三個人出門，之後就能自己排。' : '現在就這樣出門，人多了就能自己排。') : anchor === 'ashi' ? '阿拾站在後面壓陣：他不上場打，點亮的季節點照樣有效。' : '阿拾可以上場，也可以站後面壓陣。';
      strip.textContent = '';
      shelf.classList.toggle('is-locked', locked);
      if (locked) strip.append(h('p.cx-strip-lock', null, '人多了才能挑。'));
      else cx.metaList().filter(m => P.owned(m.id)).forEach(m => strip.append(stripCard(m.id)));
      const bad = problem();
      goBtn.textContent = thenNode ? '出發' : '確定';
      goBtn.classList.toggle('is-disabled', !!bad);
      why.textContent = bad || '';
      nodeLbl.textContent = '';
      const N = thenNode && DD.Game.node && DD.Game.node(thenNode);
      if (N) nodeLbl.append(h('span.cx-eb', null, '接下來'), h('span.cx-team-nodename', null, N.name || thenNode));
    }
    function say(id, where) {
      const lines = M(id).lines || {}, text = where === 'anchor' ? (lines.anchor || lines.team) : lines.team;
      if (!text) return;
      const el = where === 'anchor' ? anchorBox : slotRow.querySelector('[data-slot="' + where + '"]');
      if (!el) return;
      const b = h('span.cx-bubble', { '--c': M(id).color }, text);
      el.append(b);
      setTimeout(() => b.classList.add('is-out'), 1700);
      setTimeout(() => b.remove(), 2050);
    }
    const anchorTip = () => {
      if (P.flag('m1AnchorTip')) return;
      P.flag('m1AnchorTip', 1);
      setTimeout(() => cx.card(root, '阿拾在後面守著，點亮的節點照樣有效。'), 380);
    };

    // ---------- moves ----------
    function putIn(id, j) {                                 // id goes to slot j (from wherever it was)
      const from = placeOf(id), prev = slots[j];
      if (from === j) return;
      if (typeof from === 'number') { slots[from] = prev; slots[j] = id; render(); cx.sfx('ui_tap'); return; }
      if (from === 'anchor') anchor = null;
      slots[j] = id;
      render(); cx.sfx('ui_confirm'); say(id, j);
    }
    function toAnchor(id) {
      if (id !== 'ashi') { cx.toast(root, '只有阿拾能站這裡。', 'err'); return false; }
      const from = placeOf(id);
      if (from === 'anchor') return true;
      if (typeof from === 'number') slots[from] = null;
      anchor = id;
      render(); cx.sfx('ui_confirm'); say(id, 'anchor'); anchorTip();
      return true;
    }
    function takeOut(id) {
      const from = placeOf(id);
      if (from === 'anchor') anchor = null; else if (typeof from === 'number') slots[from] = null; else return;
      render(); cx.sfx('ui_back');
    }
    function tapWho(src) {
      if (locked) { cx.toast(root, '人多了才能挑。'); cx.sfx('ui_error'); return; }
      const id = src.dataset.who;
      if (src.dataset.slot != null && !id) { cx.toast(root, '點下面名冊的人，就會放進來。'); return; }
      if (src.dataset.anchor && !id) {
        if (P.owned('ashi')) toAnchor('ashi');
        return;
      }
      if (!id) return;
      if (src.dataset.id == null) { takeOut(id); return; }   // a slot / the anchor: take them off
      if (M(id).fight === 'next') { cx.toast(root, M(id).name + '下一章才能上場。'); cx.sfx('ui_error'); return; }
      if (placeOf(id) != null) { takeOut(id); return; }
      const j = slots.indexOf(null);
      if (j >= 0) { putIn(id, j); return; }
      if (id === 'ashi' && !anchor) { toAnchor('ashi'); return; }
      cx.toast(root, '三格都滿了，先點一格讓出來。'); cx.sfx('ui_error');
    }
    function drop(src, x, y) {
      const id = src.dataset.who, t = document.elementFromPoint(x, y), tgt = t && t.closest('[data-slot],[data-anchor],.cx-shelf');
      if (!tgt) return false;
      if (tgt.dataset.slot != null) {
        if (M(id).fight === 'next') { cx.toast(root, M(id).name + '下一章才能上場。', 'err'); return false; }
        putIn(id, +tgt.dataset.slot); return true;
      }
      if (tgt.dataset.anchor) return toAnchor(id);
      if (tgt.classList.contains('cx-shelf') && src.dataset.id == null) { takeOut(id); return true; }
      return false;
    }

    // ---------- pointer: tap / long press / drag ----------
    let pd = null;
    const clearHover = () => frame.querySelectorAll('.is-hover').forEach(e => e.classList.remove('is-hover'));
    frame.addEventListener('pointerdown', e => {
      if (e.button > 0 || pd) return;
      const src = e.target.closest('[data-who],[data-slot],[data-anchor]');
      if (!src || !frame.contains(src)) return;
      pd = { src, x0: e.clientX, y0: e.clientY, id: e.pointerId, moved: false, long: false, ghost: null };
      if (src.dataset.who) pd.timer = setTimeout(() => { if (pd && !pd.moved) { pd.long = true; DD.UI.open('char', { id: src.dataset.who }); } }, 540);
    });
    addEventListener('pointermove', e => {
      if (!pd || e.pointerId !== pd.id) return;
      const dx = e.clientX - pd.x0, dy = e.clientY - pd.y0;
      if (!pd.moved && Math.hypot(dx, dy) > 12) {
        pd.moved = true; clearTimeout(pd.timer);
        if (!locked && pd.src.dataset.who && !pd.long) {
          const g = h('div.cx-ghost', { '--c': M(pd.src.dataset.who).color }, cx.pic(pd.src.dataset.who, 150));
          root.append(g); pd.ghost = g; pd.src.classList.add('is-lifted');
        }
      }
      if (pd.ghost) {
        pd.ghost.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px) translate(-50%,-60%) rotate(-3deg)';
        clearHover();
        const t = document.elementFromPoint(e.clientX, e.clientY), tgt = t && t.closest('[data-slot],[data-anchor]');
        if (tgt) tgt.classList.add('is-hover');
      }
    });
    const end = (e, cancel) => {
      if (!pd || e.pointerId !== pd.id) return;
      const p = pd; pd = null;
      clearTimeout(p.timer); clearHover();
      p.src.classList.remove('is-lifted');
      if (p.long) return;
      if (p.ghost) {
        const ok = !cancel && drop(p.src, e.clientX, e.clientY);
        if (ok) p.ghost.remove();
        else {                                           // fly back where it came from
          const r = p.src.isConnected ? p.src.getBoundingClientRect() : null;
          if (r) p.ghost.style.transform = 'translate(' + (r.left + r.width / 2) + 'px,' + (r.top + r.height / 2) + 'px) translate(-50%,-60%) scale(.6)';
          p.ghost.classList.add('is-back');
          setTimeout(() => p.ghost.remove(), 220);
        }
        return;
      }
      if (!cancel && !p.moved) tapWho(p.src);
    };
    addEventListener('pointerup', e => end(e, false));
    addEventListener('pointercancel', e => end(e, true));
    frame.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.who) { e.preventDefault(); tapWho(e.target); } });

    // ---------- leave ----------
    function commit() { DD.Game.setTeam(slots.filter(Boolean), anchor); saved = JSON.stringify([slots, anchor]); }
    function leave() {
      if (!locked && !problem() && JSON.stringify([slots, anchor]) !== saved) commit();
      cx.close('team');
    }
    cx.tap(goBtn, () => {
      const bad = problem();
      if (bad) { cx.toast(root, bad, 'err'); return; }
      commit();
      cx.sfx('ui_confirm');
      if (thenNode && DD.Game.node && DD.Game.node(thenNode)) DD.Game.startNode(thenNode, retry ? { retry: true } : {});
      else DD.UI.close('team');
    }, false);
    DD.bus.on('ui:close', e => { if (e.name === 'char' && DD.UI.isOpen('team')) render(); });

    return {
      open(o) {
        thenNode = o.thenNode || null;
        retry = !!o.retry;
        locked = !!(DD.Game.node && DD.Game.node('c1-2') && !DD.Game.cleared('c1-2'));
        const t = P.team().filter(canFight);
        slots = [t[0] || null, t[1] || null, t[2] || null];
        anchor = P.anchor() === 'ashi' && P.owned('ashi') ? 'ashi' : null;
        if (anchor) slots = slots.map(x => (x === 'ashi' ? null : x));
        if (locked) { const fix = ['ashi', 'mi', 'qing'].filter(id => P.owned(id)); slots = [fix[0] || null, fix[1] || null, fix[2] || null]; anchor = null; }
        saved = JSON.stringify([slots, anchor]);
        stripScroll.scrollLeft = 0; stripScroll.scrollTop = 0;
        render();
      },
      close() { if (pd && pd.ghost) pd.ghost.remove(); pd = null; },
      render,
    };
  });
})();
