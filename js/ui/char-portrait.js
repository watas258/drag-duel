'use strict';
// M1：角色頭像（程式畫的，沒有美術圖）
//   DD.portrait(id, { size = 128, mood, locked, bg = true, dpr }) → <canvas>（CSS 寬高 = size px）
//   DD.portrait.url(id, opts) → dataURL      DD.portrait.draw(ctx, id, x, y, size, opts)：畫到別人的 canvas 上
//   mood：normal（每個人自己的平常臉）／happy／sad／angry／worried／surprised／serious／calm
//   locked：不給就看 DD.Profile.owned(id)；沒入隊的畫成剪影。id 'shi' 等於 'ashi'；不認得的 id 畫一個戴帽子的剪影。
//   畫風：夜裡背光的半身像。小夜燈從左上打一道琥珀色的邊光，角色色從右邊回一道光，身後一圈淡淡的錶盤刻度。
(() => {
  const TAU = Math.PI * 2;
  const cache = new Map();
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };
  const rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgba = (h, a) => { const [r, g, b] = rgb(h); return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; };
  const P = d => new Path2D(d);
  const F = (g, d, c) => { g.fillStyle = c; g.fill(typeof d === 'string' ? P(d) : d); };
  const S = (g, d, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(typeof d === 'string' ? P(d) : d); };
  const E = (g, x, y, rx, ry, c, rot) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); g.fillStyle = c; g.fill(); };
  const C = (g, x, y, r, c) => E(g, x, y, r, r, c);
  // a ball-ish fill: lighter top-left, darker bottom-right (the night lamp is up and to the left)
  const ball = (g, x, y, rx, ry, c, lit) => {
    const gr = g.createRadialGradient(x - rx * 0.4, y - ry * 0.5, rx * 0.1, x, y, Math.max(rx, ry) * 1.15);
    gr.addColorStop(0, lit || c); gr.addColorStop(0.55, c); gr.addColorStop(1, rgba(c, 1));
    E(g, x, y, rx, ry, gr);
  };
  const clipTo = (g, d, fn) => { g.save(); g.clip(typeof d === 'string' ? P(d) : d); fn(); g.restore(); };
  // shoulders: the shape every bust stands on
  const torsoD = (w, shY, neckY, nw) => {
    nw = nw || 26;
    return 'M' + (100 - w - 8) + ' 206 C' + (100 - w - 6) + ' 180 ' + (100 - w + 4) + ' ' + shY + ' ' + (100 - w * 0.55) + ' ' + (shY - 5) +
      ' Q' + (100 - nw) + ' ' + neckY + ' 100 ' + neckY + ' Q' + (100 + nw) + ' ' + neckY + ' ' + (100 + w * 0.55) + ' ' + (shY - 5) +
      ' C' + (100 + w - 4) + ' ' + shY + ' ' + (100 + w + 6) + ' 180 ' + (100 + w + 8) + ' 206 Z';
  };
  // ---- faces: eyes, brows, mouths that follow the mood ----
  function eyes(g, pts, r, mood, o) {
    o = o || {};
    const dark = o.dark || '#17120f';
    pts.forEach(([x, y, s], i) => {
      const k = r * (s || 1), side = i === 0 ? -1 : 1;
      if (mood === 'happy') {
        S(g, 'M' + (x - k) + ' ' + (y + k * 0.35) + ' Q' + x + ' ' + (y - k * 1.15) + ' ' + (x + k) + ' ' + (y + k * 0.35), dark, k * 0.55);
        return;
      }
      if (o.ring) E(g, x, y, k * 2.1, k * 1.9, o.ring, side * 0.1);
      if (o.white) E(g, x, y, k * 1.25, k * 1.15, o.white);
      const big = mood === 'surprised' ? 1.18 : 1;
      E(g, x, y, k * 0.84 * big, k * big, o.iris || dark);
      if (o.iris) E(g, x, y + k * 0.05, k * 0.42, k * 0.56, dark);
      C(g, x - k * 0.32, y - k * 0.36, k * 0.3, 'rgba(255,232,190,0.95)');      // the lamp, caught in the eye
      C(g, x + k * 0.3, y + k * 0.34, k * 0.12, 'rgba(255,255,255,0.45)');
      let lo = null, li = null;                                              // lid line: outer / inner corner heights
      if (mood === 'sad') { lo = y - k * 0.1; li = y - k * 0.85; }
      else if (mood === 'angry') { lo = y - k * 0.8; li = y - k * 0.05; }
      else if (mood === 'serious') { lo = li = y - k * 0.32; }
      else if (mood === 'calm') { lo = li = y - k * 0.12; }
      if (lo != null) {
        const xo = x + side * k * 1.6, xi = x - side * k * 1.6;
        g.beginPath(); g.moveTo(xo, y - k * 1.7); g.lineTo(xi, y - k * 1.7); g.lineTo(xi, li); g.lineTo(xo, lo); g.closePath();
        g.fillStyle = o.lid || '#8a6a4a'; g.fill();
        g.beginPath(); g.moveTo(xi, li); g.lineTo(xo, lo); g.strokeStyle = rgba('#000000', 0.35); g.lineWidth = k * 0.3; g.stroke();
      }
    });
  }
  function brows(g, pts, mood, o) {
    o = o || {};
    const col = o.col || 'rgba(30,20,14,0.6)', w = o.w || 7, lw = o.lw || 2.2, dy = o.dy || 8;
    pts.forEach(([x, y], i) => {
      const side = i === 0 ? -1 : 1;
      let inner = 0, lift = 0;
      if (mood === 'angry') inner = 3.2;
      else if (mood === 'worried' || mood === 'sad') inner = -3;
      else if (mood === 'surprised') lift = -3;
      else if (mood === 'serious') inner = 1;
      inner += o.tilt || 0;
      const yy = y - dy + lift, xo = x + side * w, xi = x - side * w * 0.9;
      S(g, 'M' + xo + ' ' + (yy + (o.arch || 0)) + ' Q' + x + ' ' + (yy - 1.5) + ' ' + xi + ' ' + (yy + inner), col, lw);
    });
  }
  function mouth(g, x, y, w, mood, o) {
    o = o || {};
    const col = o.col || '#2a1d16', lw = o.lw || 2;
    if (mood === 'surprised') { E(g, x, y + 1, w * 0.28, w * 0.34, col); return; }
    if (mood === 'sad') { S(g, 'M' + (x - w * 0.5) + ' ' + (y + 2) + ' Q' + x + ' ' + (y - 3) + ' ' + (x + w * 0.5) + ' ' + (y + 2), col, lw); return; }
    if (mood === 'worried') { S(g, 'M' + (x - w * 0.45) + ' ' + y + ' Q' + (x - w * 0.15) + ' ' + (y - 2) + ' ' + x + ' ' + y + ' Q' + (x + w * 0.2) + ' ' + (y + 2) + ' ' + (x + w * 0.45) + ' ' + y, col, lw); return; }
    if (mood === 'serious' || mood === 'calm' || (mood === 'angry' && !o.smileAngry)) { S(g, 'M' + (x - w * 0.42) + ' ' + y + ' L' + (x + w * 0.42) + ' ' + y, col, lw); return; }
    const big = mood === 'happy' || (mood === 'angry' && o.smileAngry) ? 1.35 : 1;
    if (o.open && big > 1) {
      F(g, 'M' + (x - w * 0.5) + ' ' + (y - 1) + ' Q' + x + ' ' + (y + w * 0.75) + ' ' + (x + w * 0.5) + ' ' + (y - 1) + ' Z', col);
      if (o.tongue) E(g, x, y + w * 0.32, w * 0.2, w * 0.14, o.tongue);
      return;
    }
    S(g, 'M' + (x - w * 0.5) + ' ' + (y - 1) + ' Q' + x + ' ' + (y + 4 * big) + ' ' + (x + w * 0.5) + ' ' + (y - 1), col, lw);
  }
  const drops = (g, list) => list.forEach(([x, y, s]) => { E(g, x, y, 1.1 * (s || 1), 1.8 * (s || 1), 'rgba(220,235,245,0.55)'); C(g, x - 0.3, y - 0.6, 0.45 * (s || 1), 'rgba(255,255,255,0.8)'); });

  // ---- the figures (drawn in a 200 × 200 box) ----
  const FIG = {
    ashi(g, m) {
      const coat = '#57798a', coatD = '#3f5b69', fur = '#b29d80', furL = '#d2c0a2';
      const T = torsoD(80, 152, 134);
      F(g, T, coat);
      clipTo(g, T, () => {
        F(g, 'M0 168 L200 166 L200 178 L0 180 Z', '#cfa543');                  // the reflective delivery band
        F(g, 'M0 171 L200 169 L200 171.5 L0 173.5 Z', 'rgba(255,240,190,0.55)');
        S(g, 'M100 146 L100 206', 'rgba(10,16,20,0.55)', 1.6);                 // zip
        S(g, 'M60 160 Q66 190 64 206', 'rgba(10,16,20,0.25)', 1.2);
        S(g, 'M142 160 Q134 190 138 206', 'rgba(10,16,20,0.25)', 1.2);
      });
      F(g, 'M101 150 l3 0 l0 7 l-3 0 Z', '#9aa7ad');
      E(g, 100, 140, 40, 13, coatD);                                           // the hood, bunched round the neck
      S(g, 'M62 136 Q100 126 138 136', 'rgba(170,200,214,0.45)', 2);
      // the pocket watch on its chain, stopped at 3:17
      S(g, 'M118 186 Q126 196 134 190', '#c9a45a', 1.2);
      C(g, 138, 190, 8.2, '#c9a45a'); C(g, 138, 190, 6.8, '#efe6d2');
      const hand = (deg, len, w) => { const a = (deg - 90) * Math.PI / 180; S(g, 'M138 190 L' + (138 + Math.cos(a) * len) + ' ' + (190 + Math.sin(a) * len), '#2a2420', w); };
      hand(98.5, 3.6, 1.2); hand(102, 5.6, 0.8); C(g, 138, 190, 0.9, '#2a2420');
      // head
      E(g, 100, 128, 16, 8, 'rgba(0,0,0,0.25)');
      ball(g, 100, 94, 39, 37, fur, furL);
      E(g, 100, 107, 18, 13, '#dccdb2');
      E(g, 100, 100.5, 5.2, 3.6, '#2a211b');
      mouth(g, 100, 111, 9, m, { col: '#3a2b20' });
      eyes(g, [[84, 91], [116, 91]], 4.6, m, { lid: fur });
      brows(g, [[84, 91], [116, 91]], m, { col: 'rgba(70,52,36,0.55)', dy: 9, w: 6 });
      // the yellow delivery helmet, visor up, a scratch on the brim
      const H = 'M56 84 C52 38 148 38 144 84 C128 75 72 75 56 84 Z';
      const hg = g.createLinearGradient(60, 40, 140, 84); hg.addColorStop(0, '#ecc35a'); hg.addColorStop(1, '#b38a2c');
      F(g, H, hg);
      S(g, 'M57 83 C72 75 128 75 143 83', '#6e531b', 4);
      F(g, 'M66 63 C72 49 128 49 134 63 C120 58 80 58 66 63 Z', '#22272d');
      S(g, 'M74 58 Q96 52 118 55', 'rgba(255,255,255,0.28)', 1.4);
      S(g, 'M123 69 L133 74', 'rgba(255,248,220,0.6)', 1);
      S(g, 'M59 84 Q66 118 100 125 Q134 118 141 84', 'rgba(40,34,24,0.7)', 1.6);
      drops(g, [[78, 48], [112, 45, 0.8], [132, 70, 0.7], [46, 176], [150, 160, 0.8], [70, 150, 0.7]]);
    },
    mi(g, m) {
      const fur = '#8b5a39', furL = '#c88a55', inner = '#6a3f27', card = '#6b6170', cardD = '#514855';
      // the thermos strap and the thermos with its dent
      const T = torsoD(84, 150, 134);
      F(g, T, card);
      clipTo(g, T, () => {
        F(g, 'M84 134 L100 180 L116 134 Z', '#d9cfbd');
        S(g, 'M84 136 L98 206', cardD, 2); S(g, 'M116 136 L102 206', cardD, 2);
        S(g, 'M146 146 L52 206', '#3e322b', 6);
        for (let y = 160; y < 206; y += 9) S(g, 'M' + (30) + ' ' + y + ' L' + 66 + ' ' + (y + 2), 'rgba(255,255,255,0.05)', 1.5);
      });
      F(g, 'M30 170 l24 -4 l4 32 l-24 4 Z', '#7a9894');
      F(g, 'M30 170 l24 -4 l1 6 l-24 4 Z', '#384645');
      F(g, 'M51 180 q-6 4 0 9 l5 -1 l-1 -9 Z', '#5d7774');                     // the dent
      S(g, 'M35 177 l2 20', 'rgba(255,255,255,0.35)', 1.4);
      // ears and head
      for (const s of [-1, 1]) { C(g, 100 + s * 38, 56, 15.5, fur); C(g, 100 + s * 38, 57, 8, inner); }
      E(g, 100, 130, 20, 8, 'rgba(0,0,0,0.28)');
      ball(g, 100, 92, 46, 41, fur, furL);
      E(g, 100, 109, 22.5, 16, '#e0c39b');
      F(g, 'M92 101 Q100 96 108 101 Q105 108 100 108 Q95 108 92 101 Z', '#2b1d15');
      mouth(g, 100, 115, 13, m, { col: '#3b261a', smileAngry: true });
      eyes(g, [[81, 90], [119, 90]], 4.2, m, { lid: fur });
      brows(g, [[81, 90], [119, 90]], m, { col: 'rgba(60,34,18,0.55)', dy: 9, w: 7, arch: 1.5 });
      // the arm with the bandage, and the oven mitt raised to pat
      S(g, 'M172 210 L165 172', card, 24);
      S(g, 'M165 174 L160 148', fur, 19);
      for (let i = 0; i < 4; i++) S(g, 'M' + (154 + i * 0.4) + ' ' + (170 - i * 5.5) + ' L' + (171 + i * 0.2) + ' ' + (166 - i * 5.5), i % 2 ? '#d9d0bf' : '#efe8da', 4.4);
      const MT = 'M138 142 C130 112 146 92 163 95 C180 98 186 120 179 142 C174 154 144 156 138 142 Z';
      F(g, 'M140 130 C128 128 126 112 136 107 C143 108 146 117 147 124 Z', '#cdbfa6');
      const mg = g.createLinearGradient(140, 96, 180, 150); mg.addColorStop(0, '#efe6d4'); mg.addColorStop(1, '#c9b99c');
      F(g, MT, mg);
      clipTo(g, MT, () => {
        [0, 1, 2].forEach(i => S(g, 'M' + (141 + i * 12) + ' 98 Q' + (151 + i * 12) + ' 122 ' + (145 + i * 12) + ' 148', 'rgba(130,110,85,0.32)', 0.9));
        E(g, 167, 107, 8, 5.5, 'rgba(90,60,30,0.28)');                          // a scorch from the griddle
        E(g, 171, 110, 4, 3, 'rgba(70,45,25,0.25)');
      });
      F(g, 'M139 140 C150 150 170 150 179 140 L180 151 C168 161 150 161 138 151 Z', '#b9653d');   // the cuff
      S(g, 'M140 145 C151 154 168 154 179 145', 'rgba(255,220,190,0.35)', 0.8);
    },
    qing(g, m) {
      const fur = '#d1a057', furD = '#a5753a', furL = '#ecc47e', vest = '#2b3435';
      const T = torsoD(80, 152, 134);
      F(g, T, '#3b4541');
      const V = 'M38 206 C40 172 54 157 74 152 L87 145 L100 160 L113 145 L126 152 C146 157 160 172 162 206 Z';
      F(g, V, vest);
      clipTo(g, V, () => {
        S(g, 'M30 190 L170 190', '#3d4849', 3); S(g, 'M30 199 L170 199', '#3d4849', 3);
        F(g, 'M62 163 L138 163 L138 181 L62 181 Z', '#202829');
      });
      ['#f28fa6', '#f6d365', '#7fd6c2', '#8fb6f0', '#f3a25a', '#b79be8'].forEach((c, i) => {
        const x = 66 + i * 12;
        F(g, 'M' + x + ' 167 h8 v13 q0 2 -2 2 h-4 q-2 0 -2 -2 Z', c);
        F(g, 'M' + x + ' 165 h8 v3 h-8 Z', '#1a1f20');
        S(g, 'M' + (x + 2) + ' 170 v8', 'rgba(255,255,255,0.55)', 1.2);
      });
      F(g, 'M136 152 h14 v14 h-14 Z', '#66C7B4');                               // medic patch
      F(g, 'M141.5 154 h3 v10 h-3 Z M138 157.5 h10 v3 h-10 Z', '#e9f7f3');
      F(g, 'M54 146 h14 v22 h-14 Z', '#1f2526');                                // radio on the strap
      S(g, 'M58 146 L54 116', '#1f2526', 2); C(g, 54, 115, 2, '#c7d0d0');
      // ears (floppy) behind the head
      F(g, 'M67 64 C50 68 43 100 47 128 C51 140 65 136 69 120 C73 100 75 80 67 64 Z', furD);
      F(g, 'M133 64 C150 68 157 100 153 128 C149 140 135 136 131 120 C127 100 125 80 133 64 Z', furD);
      // the black mask pulled down to the chin
      F(g, 'M68 128 Q100 146 132 128 L130 141 Q100 158 70 141 Z', '#1b1f21');
      ball(g, 100, 88, 37, 35, fur, furL);
      E(g, 100, 108, 22, 16, '#ecd3a3');
      E(g, 100, 100, 7.2, 5, '#21170f');
      mouth(g, 100, 113, 14, m, { col: '#3a2416', open: true, tongue: '#e0868a' });
      eyes(g, [[84, 88], [116, 88]], 4.4, m, { lid: fur });
      brows(g, [[84, 88], [116, 88]], m, { col: 'rgba(120,80,30,0.6)', dy: 8.5, w: 6 });
      // helmet and its crooked smiley sticker
      const H = 'M59 80 C57 40 143 40 141 80 C124 71 76 71 59 80 Z';
      const hg = g.createLinearGradient(60, 42, 140, 80); hg.addColorStop(0, '#5d6a55'); hg.addColorStop(1, '#3a4436');
      F(g, H, hg);
      S(g, 'M59 79 C76 70 124 70 141 79', '#2b3328', 4);
      g.save(); g.translate(80, 58); g.rotate(-0.38);
      C(g, 0, 0, 8, '#f0d24a'); C(g, -2.6, -1.6, 1.1, '#3a2a10'); C(g, 2.6, -1.6, 1.1, '#3a2a10');
      S(g, 'M-3.6 1.8 Q0 5.4 3.6 1.8', '#3a2a10', 1.1);
      g.restore();
    },
    zhong(g, m) {
      const fur = '#b29a6b', furL = '#d3bd8c', spot = '#3d3024', vest = '#cdd544';
      g.save(); g.translate(100, 160); g.rotate(-0.05); g.translate(-100, -160);
      const T = torsoD(82, 150, 134);
      F(g, T, '#2c3034');
      const V = 'M28 206 C30 172 47 156 70 150 L88 145 L100 172 L112 145 L130 150 C153 156 170 172 172 206 Z';
      F(g, V, vest);
      clipTo(g, V, () => {
        F(g, 'M20 178 L180 178 L180 185 L20 185 Z', '#d9dfe2'); F(g, 'M20 192 L180 192 L180 199 L20 199 Z', '#d9dfe2');
        F(g, 'M20 178 L180 178 L180 179.5 L20 179.5 Z', '#ffffff');
        S(g, 'M70 150 Q60 180 64 206', 'rgba(70,80,10,0.35)', 2);
      });
      // big round ears with a dark rim, the flat-top crest, the head with its spots
      for (const s of [-1, 1]) { E(g, 100 + s * 35, 50, 17.5, 18, '#33281e', s * 0.2); E(g, 100 + s * 35, 51.5, 14, 14.5, fur, s * 0.2); E(g, 100 + s * 35, 54, 8.5, 9, '#7a6448', s * 0.2); }
      E(g, 100, 128, 18, 8, 'rgba(0,0,0,0.3)');
      ball(g, 100, 92, 37, 37, fur, furL);
      [[69, 100, 4.8, 5.6], [131, 100, 4.8, 5.6], [72, 111, 3.6, 4], [128, 111, 3.6, 4], [75, 83, 3.6, 4], [125, 83, 3.6, 4],
        [84, 72, 2.8, 3.1], [116, 72, 2.8, 3.1]]
        .forEach(([x, y, a, b]) => E(g, x, y, a, b, spot));
      F(g, 'M80 57 Q100 46 120 57 L118 63 Q100 53 82 63 Z', '#5a4a36');
      for (let x = 84; x <= 116; x += 3) S(g, 'M' + x + ' ' + (55 - Math.abs(100 - x) * 0.02) + ' l0 -4', '#3e3226', 1);
      // the snout comes forward: narrow at the brow, wide and round at the jaw, darker toward the front
      const SN = 'M92.5 89 C96 87.5 104 87.5 107.5 89 C113 95 120.5 105 121.5 113.5 C122.5 122 113 127.5 100 127.5 C87 127.5 77.5 122 78.5 113.5 C79.5 105 87 95 92.5 89 Z';
      E(g, 100, 130, 17, 4.5, 'rgba(0,0,0,0.28)');                            // its shadow on the chin
      const sg = g.createLinearGradient(100, 88, 100, 128); sg.addColorStop(0, '#8c7653'); sg.addColorStop(0.42, '#55452f'); sg.addColorStop(1, '#2b231b');
      F(g, SN, sg);
      clipTo(g, SN, () => {
        E(g, 94, 98, 5.5, 12, 'rgba(255,232,196,0.16)', -0.25);               // the bridge catches the lamp
        E(g, 116, 118, 9, 12, 'rgba(0,0,0,0.22)', 0.3);
      });
      S(g, SN, 'rgba(36,27,19,0.45)', 1.1);
      // the nose sits right at the front of the snout
      F(g, 'M91 104.5 C91 99.5 109 99.5 109 104.5 C109 109.5 103.5 112.5 100 112.5 C96.5 112.5 91 109.5 91 104.5 Z', '#100c09');
      E(g, 96, 103, 2.8, 1.4, 'rgba(255,255,255,0.32)', -0.2);
      S(g, 'M100 112.5 L100 117', '#100c09', 1.3);
      mouth(g, 100, 118.5, 17, m === 'normal' ? 'serious' : m, { col: '#100c09' });
      eyes(g, [[86, 88], [114, 88]], 4.2, m, { lid: fur });
      brows(g, [[86, 88], [114, 88]], m, { col: 'rgba(50,38,24,0.7)', dy: 8, w: 6.5, lw: 2.6 });
      g.restore();
      // the right fist: knuckles and the counter, tied on with a cable tie
      E(g, 48, 184, 15, 13, fur);
      F(g, 'M33 176 h30 v8 h-30 Z', '#9ea2a6');
      F(g, 'M38 162 h20 v14 h-20 Z', '#7d8388'); F(g, 'M41 165 h14 v6 h-14 Z', '#1a1d20');
      for (let i = 0; i < 4; i++) F(g, 'M' + (42.5 + i * 3.3) + ' 166.2 h2.2 v3.6 h-2.2 Z', '#d6e08a');
      S(g, 'M37 173 l22 0', '#202326', 1.4);
      // the left arm up to block: white wrap, her wife's number in marker
      S(g, 'M150 212 L150 182', '#2c3034', 27);
      S(g, 'M150 184 L149 138', '#ece8df', 24);
      for (let y = 182; y > 138; y -= 6) S(g, 'M138 ' + y + ' L161 ' + (y - 5), 'rgba(150,140,120,0.45)', 1);
      F(g, 'M137 126 q12 -8 25 0 l0 16 q-12 5 -25 0 Z', '#f2efe8');
      S(g, 'M140 130 h19 M140 135 h19', 'rgba(150,140,120,0.5)', 1);
      g.save(); g.translate(151, 178); g.rotate(-Math.PI / 2 - 0.02);
      g.font = '900 9.5px "JetBrains Mono", Consolas, monospace'; g.fillStyle = '#1e2226'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText('B-1126', 0, 0);
      g.restore();
    },
    qi(g, m) {
      const fur = '#7b583e', furL = '#a98463', shirt = '#e4e7ea', shirtD = '#b5bbc2';
      // the spirit level on his back, its green bubble glowing
      g.save(); g.translate(150, 130); g.rotate(-1.03);
      F(g, 'M-90 -7 h180 v14 h-180 Z', '#aab1b8'); F(g, 'M-90 -7 h180 v4 h-180 Z', '#d5dadf');
      F(g, 'M78 -8 h14 v16 h-14 Z', '#3d4246');
      F(g, 'M44 -5 h20 v10 h-20 Z', '#2c3f30');
      const bg = g.createRadialGradient(56, 0, 0, 56, 0, 14); bg.addColorStop(0, 'rgba(160,255,170,0.9)'); bg.addColorStop(1, 'rgba(160,255,170,0)');
      g.fillStyle = bg; g.fillRect(40, -14, 32, 28);
      E(g, 56, 0, 4, 2.6, '#b9ffbe');
      g.restore();
      const T = torsoD(80, 152, 134);
      F(g, T, shirt);
      clipTo(g, T, () => {
        S(g, 'M100 150 L100 206', shirtD, 1.4);
        [166, 182, 198].forEach(y => C(g, 102.5, y, 1.8, '#9aa0a6'));
        F(g, 'M114 164 h24 v20 h-24 Z', '#d4d8dc'); S(g, 'M114 164 h24', shirtD, 1.2);
        S(g, 'M60 150 L156 206', '#5d636a', 5);
        S(g, 'M40 160 Q50 190 46 206', 'rgba(90,100,110,0.25)', 1.5); S(g, 'M160 160 Q150 190 154 206', 'rgba(90,100,110,0.25)', 1.5);
      });
      [['#c8423a', 118], ['#3a62b8', 124], ['#24272b', 130]].forEach(([c, x]) => { F(g, 'M' + x + ' 156 h3.6 v12 h-3.6 Z', c); S(g, 'M' + (x + 1.8) + ' 157 v7', 'rgba(255,255,255,0.5)', 0.8); });
      F(g, 'M84 134 L99 150 L92 156 L80 141 Z', shirt); F(g, 'M116 134 L101 150 L108 156 L120 141 Z', shirt);
      S(g, 'M84 134 L99 150 M116 134 L101 150', shirtD, 1);
      C(g, 100, 149, 1.9, '#9aa0a6');
      // keys, each with its paper tape, in order
      S(g, 'M44 182 a8 8 0 1 0 0.1 0', '#c9b27a', 1.6);
      for (let i = 0; i < 6; i++) {
        const a = 1.2 + i * 0.32, x = 44 + Math.cos(a) * 9, y = 190 + Math.sin(a) * 9;
        g.save(); g.translate(x, y); g.rotate(a - Math.PI / 2);
        F(g, 'M-1.6 0 h3.2 v11 h-3.2 Z', '#c9b27a'); F(g, 'M-2.2 2 h4.4 v3 h-4.4 Z', i === 3 ? '#f6f1e2' : '#e9ddb8');
        g.restore();
      }
      // head
      for (const s of [-1, 1]) { C(g, 100 + s * 38, 66, 7.5, fur); C(g, 100 + s * 38, 67, 3.8, '#4e3726'); }
      E(g, 100, 128, 18, 8, 'rgba(0,0,0,0.25)');
      ball(g, 100, 92, 45, 36, fur, furL);
      E(g, 82, 108, 15, 11, '#b8946f'); E(g, 118, 108, 15, 11, '#b8946f');
      E(g, 100, 107, 21, 13, '#c4a27e');
      for (let x = 70; x <= 130; x += 4) S(g, 'M' + x + ' ' + (60 + Math.abs(100 - x) * 0.18) + ' l' + ((x - 100) * 0.04) + ' 4', 'rgba(60,40,26,0.35)', 1);
      F(g, 'M94 109 h5.4 v10 q0 1.4 -1.4 1.4 h-2.6 q-1.4 0 -1.4 -1.4 Z', '#e9a64b');
      F(g, 'M100.6 109 h5.4 v10 q0 1.4 -1.4 1.4 h-2.6 q-1.4 0 -1.4 -1.4 Z', '#e9a64b');
      E(g, 100, 101, 8.6, 5, '#24180f');
      for (const s of [-1, 1]) [0, 4].forEach(dy => C(g, 100 + s * 13, 106 + dy, 0.9, 'rgba(40,26,16,0.6)'));
      eyes(g, [[85, 88], [115, 88]], 3.7, m === 'normal' ? 'serious' : m, { lid: fur });
      brows(g, [[85, 88], [115, 88]], m === 'normal' ? 'serious' : m, { col: 'rgba(40,26,16,0.8)', dy: 7.5, w: 6.5, lw: 2.6 });
      if (m === 'surprised' || m === 'happy') mouth(g, 100, 123, 8, m, { col: '#3a2416' });
    },
    ye(g, m) {
      const black = '#1a1f25', grey = '#717b86', white = '#e3e5e2';
      S(g, 'M80 72 C58 82 46 110 41 142', '#eef0f0', 2.2);                       // the two thin plumes
      S(g, 'M82 76 C64 90 56 118 53 150', '#dfe3e4', 1.6);
      const T = torsoD(74, 150, 134, 22);
      F(g, T, grey);
      clipTo(g, T, () => {
        F(g, 'M74 140 C80 170 82 206 82 206 L118 206 C118 206 120 170 126 140 Q100 130 74 140 Z', white);
        for (let i = 0; i < 5; i++) S(g, 'M' + (36 + i * 6) + ' 158 Q' + (44 + i * 6) + ' 182 ' + (40 + i * 6) + ' 206', 'rgba(30,36,44,0.35)', 1.2);
        for (let i = 0; i < 5; i++) S(g, 'M' + (164 - i * 6) + ' 158 Q' + (156 - i * 6) + ' 182 ' + (160 - i * 6) + ' 206', 'rgba(30,36,44,0.35)', 1.2);
        F(g, 'M76 162 L124 162 L128 206 L72 206 Z', '#2e4a3a');                  // the store apron
        S(g, 'M79 162 L87 134 M121 162 L113 134', '#2e4a3a', 3);
        F(g, 'M106 166 h10 v5 h-10 Z', '#e78a3c');                                // the earplug's card, clipped behind the tag
        F(g, 'M102 169 h20 v9 h-20 Z', '#e8e4d8');
        S(g, 'M105 173.5 h14', '#5a5a5a', 1.2);
      });
      // head: white face, black cap, red eye, long dark beak
      E(g, 100, 130, 16, 7, 'rgba(0,0,0,0.3)');
      ball(g, 98, 100, 30, 28, white, '#f6f7f5');
      F(g, 'M68 100 C66 64 130 62 130 98 C118 86 82 86 68 100 Z', black);
      S(g, 'M72 96 C84 86 116 85 127 94', 'rgba(255,255,255,0.12)', 1.2);
      F(g, 'M110 95 L170 104 L110 109 Z', '#2b2f35'); F(g, 'M110 103 L170 104 L110 109 Z', '#40464d');
      S(g, 'M112 103.5 L160 104', 'rgba(255,255,255,0.18)', 0.8);
      eyes(g, [[84, 98, 0.75], [104, 96]], 5.6, m === 'normal' ? 'calm' : m, { iris: '#cf4a3b', lid: black });
      E(g, 73, 106, 3.6, 2.6, '#f08a3c', 0.4);                                   // one orange foam earplug
      // the lighter, $89 tag still on, a blue flame that doesn't flicker
      S(g, 'M128 206 L161 160', '#3b4046', 5); S(g, 'M126 206 L132 197', '#23272b', 9);
      F(g, 'M137 186 l11 -6 l3 5 l-11 6 Z', '#f4f1e8');
      g.save(); g.translate(143, 186); g.rotate(-0.5); g.font = '700 4.4px sans-serif'; g.fillStyle = '#c0392b'; g.fillText('$89', -3.8, 1.6); g.restore();
      const fg = g.createRadialGradient(164, 152, 0, 164, 152, 26); fg.addColorStop(0, 'rgba(120,160,255,0.6)'); fg.addColorStop(1, 'rgba(90,134,224,0)');
      g.fillStyle = fg; g.fillRect(130, 120, 70, 70);
      F(g, 'M164 160 C156 152 160 144 165 136 C169 146 172 152 164 160 Z', '#5A86E0');
      F(g, 'M164 158 C161 153 163 148 165 144 C167 150 168 154 164 158 Z', '#cfe0ff');
    },
    nian(g, m) {
      const yel = '#e3be38', yelL = '#f4d866', jacket = '#b0646e', jacketD = '#874a54';
      // the nest house on her back: a pointed roof, woven from tape, wire and raincoat strips
      const R = 'M28 124 L100 30 L172 124 L160 124 L160 206 L40 206 L40 124 Z';
      F(g, R, '#4a3a2c');
      clipTo(g, R, () => {
        for (let i = -200; i < 220; i += 5) {
          S(g, 'M' + i + ' 0 L' + (i + 200) + ' 200', i % 15 === 0 ? '#6c5a46' : '#33281e', 1.6);
          S(g, 'M' + (i + 200) + ' 0 L' + i + ' 200', i % 20 === 0 ? '#d4b24a' : i % 25 === 0 ? '#5c7fa0' : '#2b2219', 1.1);
        }
        S(g, 'M28 124 L100 30 L172 124', '#5f4c38', 4);
      });
      // its window: four panes, one always missing
      F(g, 'M140 96 h28 v28 h-28 Z', '#5f4c38');
      F(g, 'M142 98 h11 v11 h-11 Z', '#1b2026'); F(g, 'M142 111 h11 v11 h-11 Z', '#1b2026'); F(g, 'M155 111 h11 v11 h-11 Z', '#1b2026');
      F(g, 'M155 98 h11 v11 h-11 Z', 'rgba(255,216,146,0.10)');
      S(g, 'M155 98 l3 4 M166 98 l-2 5 M160 109 l1 -4', '#8a745a', 0.8);
      const T = torsoD(78, 152, 136);
      F(g, T, jacket);
      clipTo(g, T, () => { S(g, 'M100 150 L100 206', jacketD, 1.6); S(g, 'M44 166 Q52 190 48 206', 'rgba(60,20,30,0.3)', 1.6); S(g, 'M156 166 Q148 190 152 206', 'rgba(60,20,30,0.3)', 1.6); });
      F(g, 'M76 140 Q90 150 100 153 L100 163 Q84 161 72 148 Z', '#c47d86');       // the flat collar, pressed down every day
      F(g, 'M124 140 Q110 150 100 153 L100 163 Q116 161 128 148 Z', '#c47d86');
      // walkman, one earphone in, the other hanging
      F(g, 'M85 170 h30 v22 q0 2 -2 2 h-26 q-2 0 -2 -2 Z', '#3a3f45');
      F(g, 'M89 174 h22 v11 h-22 Z', '#1d2126');
      C(g, 95, 179.5, 3, '#6a6f76'); C(g, 105, 179.5, 3, '#6a6f76');
      F(g, 'M90 187 h20 v4 h-20 Z', '#e8e0c8');
      S(g, 'M92 170 C84 150 74 130 70 104', '#d8d8d8', 1); S(g, 'M108 170 C116 178 122 188 120 198', '#d8d8d8', 1); C(g, 120, 199, 2.2, '#e8e8e8');
      // head: yellow feathers, the black crayon ring round each eye, a short dark beak
      E(g, 100, 130, 16, 7, 'rgba(0,0,0,0.28)');
      F(g, 'M90 64 L95 52 L99 63 L104 53 L108 64 Z', yel);
      ball(g, 100, 94, 35, 33, yel, yelL);
      C(g, 70, 104, 2.4, '#f2f2f2');
      F(g, 'M70 92 C74 80 92 80 98 92 C100 104 106 104 102 92 C108 80 126 80 130 92 C128 104 114 108 100 106 C86 108 72 104 70 92 Z', '#1f1c19');
      eyes(g, [[86, 92], [114, 92]], 4.8, m, { iris: '#cf5a3c', lid: '#1f1c19' });
      for (let i = 0; i < 9; i++) { const a = Math.PI * (1.15 + i * 0.09); S(g, 'M' + (100 + Math.cos(a) * 30) + ' ' + (94 + Math.sin(a) * 28) + ' l' + (Math.cos(a) * 3) + ' ' + (Math.sin(a) * 3), 'rgba(150,110,20,0.45)', 1.2); }
      F(g, 'M93 101 Q100 97 107 101 L100 116 Z', '#2b2724'); S(g, 'M95 102 Q100 100 104 102', 'rgba(255,255,255,0.25)', 0.9);
    },
    rock(g, m) {
      const fur = '#b8875a', furL = '#dcae7c';
      const T = torsoD(90, 150, 136, 30);
      F(g, T, '#6e5236');
      clipTo(g, T, () => { for (let x = 10; x < 200; x += 7) S(g, 'M' + x + ' 140 l-3 10', '#e2cfa6', 2.2); });
      for (let i = 0; i < 9; i++) { const a = Math.PI * (0.18 + i * 0.08); C(g, 100 + Math.cos(a) * 32, 140 + Math.sin(a) * 26, 4.2, i % 2 ? '#8e9297' : '#a8acb0'); }
      for (const s of [-1, 1]) { C(g, 100 + s * 40, 54, 16, fur); C(g, 100 + s * 40, 55, 8, '#7a5634'); }
      ball(g, 100, 90, 44, 41, fur, furL);
      E(g, 100, 108, 20, 14, '#e8cfa6'); E(g, 100, 101, 6, 4, '#2a1d14');
      eyes(g, [[84, 89], [116, 89]], 4, m, { lid: fur }); mouth(g, 100, 113, 10, m);
    },
    wind(g, m) {
      const fur = '#8fb0c0', furL = '#b9d4e0';
      const T = torsoD(76, 152, 134);
      F(g, T, '#3f5a66');
      clipTo(g, T, () => { S(g, 'M46 150 L150 206', '#7a5a3a', 6); F(g, 'M120 186 l24 -6 l6 20 l-24 6 Z', '#e9e1cf'); });
      F(g, 'M70 136 Q100 150 130 136 L134 146 Q150 150 176 140 L178 152 Q150 166 128 152 Q100 160 70 148 Z', '#d9cfa8');
      for (const s of [-1, 1]) F(g, 'M' + (100 + s * 22) + ' 66 L' + (100 + s * 42) + ' 22 L' + (100 + s * 46) + ' 80 Z', fur);
      ball(g, 100, 92, 37, 35, fur, furL);
      E(g, 100, 108, 17, 12, '#e7f0f4'); E(g, 100, 102, 5, 3.6, '#22262a');
      eyes(g, [[86, 90], [114, 90]], 4.2, m, { lid: fur }); mouth(g, 100, 112, 9, m === 'normal' ? 'happy' : m);
    },
    thorn(g, m) {
      const skin = '#9ab37e', skinL = '#c2d6a4';
      const T = torsoD(78, 152, 136);
      F(g, T, '#5f5442');
      S(g, 'M30 170 C70 150 120 190 176 160', '#4b7436', 4);
      [[52, 160], [86, 168], [120, 176], [156, 166]].forEach(([x, y]) => E(g, x, y, 6, 3, '#6f9a52', -0.6));
      [[-22, -0.5], [4, -0.1], [28, 0.35]].forEach(([ox, r]) => E(g, 100 + ox, 52, 11, 26, '#6f9a52', r));
      ball(g, 100, 92, 36, 34, skin, skinL);
      eyes(g, [[86, 92], [114, 92]], 4.2, m === 'normal' ? 'calm' : m, { lid: skin }); mouth(g, 100, 110, 10, m);
    },
    unknown(g) {
      F(g, torsoD(78, 152, 136), '#2a2f33');
      F(g, 'M58 120 C50 60 150 60 142 120 C130 140 70 140 58 120 Z', '#2a2f33');
    },
  };
  const BASE_MOOD = { ashi: 'worried', qing: 'happy', zhong: 'serious', qi: 'serious', ye: 'calm' };

  function tint(src, color, a) {
    const c = mk(src.width, src.height), g = c.getContext('2d');
    g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.globalAlpha = a == null ? 1 : a;
    g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    return c;
  }
  function backdrop(g, px, col, locked) {
    const cx = px * 0.5, cy = px * 0.44;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, px * 0.62);
    gr.addColorStop(0, rgba(col, locked ? 0.10 : 0.42)); gr.addColorStop(0.55, rgba(col, locked ? 0.04 : 0.12)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(0, 0, px, px);
    const lg = g.createRadialGradient(px * 0.16, px * 0.18, 0, px * 0.16, px * 0.18, px * 0.42);  // the night lamp, up and to the left
    lg.addColorStop(0, locked ? 'rgba(242,180,90,0.04)' : 'rgba(242,180,90,0.16)'); lg.addColorStop(1, 'rgba(242,180,90,0)');
    g.fillStyle = lg; g.fillRect(0, 0, px, px);
    // a faint watch face behind every one of them
    const r = px * 0.38;
    g.strokeStyle = rgba(col, locked ? 0.10 : 0.22); g.lineWidth = Math.max(1, px / 220);
    g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke();
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * TAU, l = i % 5 === 0 ? px * 0.035 : px * 0.012;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - l), cy + Math.sin(a) * (r - l)); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      g.lineWidth = i % 5 === 0 ? Math.max(1, px / 160) : Math.max(0.6, px / 400); g.stroke();
    }
  }
  function render(id, px, o) {
    if (id === 'shi') id = 'ashi';
    const meta = DD.data.meta[id];
    const known = !!FIG[id] && id !== 'unknown';
    let locked = o.locked;
    if (locked == null) locked = known && meta && DD.Profile ? !DD.Profile.owned(id) : !known;
    let mood = o.mood || 'normal';
    if (mood === 'normal' && BASE_MOOD[id]) mood = BASE_MOOD[id];
    const bg = o.bg !== false;
    const key = [id, px, mood, locked ? 1 : 0, bg ? 1 : 0].join('|');
    if (cache.has(key)) return cache.get(key);
    const col = (meta && meta.color) || '#8FA7B5';
    const fig = mk(px), fg = fig.getContext('2d');
    fg.save(); fg.scale(px / 200, px / 200);
    try { (FIG[known ? id : 'unknown'])(fg, mood); } catch (e) { console.error('[portrait ' + id + ']', e); }
    fg.restore();
    fg.globalCompositeOperation = 'source-atop';                             // light from the upper left, night to the lower right
    let gr = fg.createLinearGradient(0, 0, px, px);
    gr.addColorStop(0, 'rgba(255,214,150,0.10)'); gr.addColorStop(0.45, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(4,8,12,0.6)');
    fg.fillStyle = gr; fg.fillRect(0, 0, px, px);
    gr = fg.createRadialGradient(px * 0.2, px * 0.2, 0, px * 0.2, px * 0.2, px * 0.6);
    gr.addColorStop(0, 'rgba(255,200,120,0.14)'); gr.addColorStop(1, 'rgba(255,200,120,0)');
    fg.fillStyle = gr; fg.fillRect(0, 0, px, px);
    fg.globalCompositeOperation = 'destination-out';                          // the bust melts into the dark at the bottom
    gr = fg.createLinearGradient(0, px * 0.78, 0, px);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.94)');
    fg.fillStyle = gr; fg.fillRect(0, 0, px, px);
    fg.globalCompositeOperation = 'source-over';
    const out = mk(px), g = out.getContext('2d');
    if (bg) backdrop(g, px, col, locked);
    const k = px / 200;
    if (locked) {
      g.globalAlpha = 0.9; g.drawImage(tint(fig, '#3B4449'), -1.4 * k, -1.2 * k);
      g.globalAlpha = 1; g.drawImage(tint(fig, '#0c1115'), 0, 0);
    } else {
      g.globalAlpha = 0.85; g.drawImage(tint(fig, col), 2.6 * k, 0.6 * k);
      g.globalAlpha = 0.7; g.drawImage(tint(fig, '#FFD892'), -1.7 * k, -1.5 * k);
      g.globalAlpha = 1; g.drawImage(fig, 0, 0);
    }
    cache.set(key, out);
    return out;
  }
  const pxOf = o => Math.max(16, Math.round((o.size || 128) * (o.dpr || Math.min(2, window.devicePixelRatio || 1))));
  DD.portrait = function (id, o) {
    o = o || {};
    const px = pxOf(o), src = render(id, px, o), c = mk(px);
    c.getContext('2d').drawImage(src, 0, 0);
    c.style.width = c.style.height = (o.size || 128) + 'px';
    c.className = 'cx-portrait'; c.dataset.id = id;
    return c;
  };
  DD.portrait.url = (id, o) => { o = o || {}; return render(id, pxOf(o), o).toDataURL('image/png'); };
  DD.portrait.draw = (ctx, id, x, y, size, o) => { o = o || {}; const px = Math.round(size * (o.dpr || 2)); ctx.drawImage(render(id, px, o), x, y, size, size); };
  DD.portrait.clear = () => cache.clear();
  DD.bus.on('char:join', () => cache.clear());
})();
