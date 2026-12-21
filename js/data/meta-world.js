'use strict';
// ---- the world's fake data for the screens around the fights (M2): items, tasks, messages, files ----------------
// Everything lives under DD.data.items (the contract's ids; M1 spends them) and DD.World (M2's screens read it).
// tab: exp (吃了長經驗) / grow (突破、天賦) / key (重要的東西：只能看)
DD.data.items = Object.assign(DD.data.items || {}, {
  food_bento: { name: '便利商店便當', tab: 'exp', exp: 300, desc: '雞腿已經冷了，飯還是溫的。不知道是誰排了多久才領到。', use: '角色經驗 +300', from: '照片、委託',
    icon: '<rect x="8" y="17" width="32" height="21" rx="3"/><path d="M8 25h32M21 25v13"/><path d="M11 9l27 5M11 12.5l27 5"/>' },
  food_can: { name: '罐頭', tab: 'exp', exp: 100, desc: '標籤泡過水，看不出是什麼口味。搖起來是滿的。', use: '角色經驗 +100', from: '照片、委託',
    icon: '<ellipse cx="24" cy="13" rx="11" ry="4"/><path d="M13 13v22c0 2.2 4.9 4 11 4s11-1.8 11-4V13"/><path d="M13 22c0 2.2 4.9 4 11 4s11-1.8 11-4"/>' },
  food_noodle: { name: '泡麵', tab: 'exp', exp: 40, desc: '用保溫瓶的熱水泡的，麵有點軟。蜜姊說軟才好消化。', use: '角色經驗 +40', from: '照片、委託',
    icon: '<path d="M11 18h26l-3 21H14z"/><path d="M8 18h32"/><path d="M17 12c2-3 4 2 6-1s4 2 6-1"/>' },
  mat_tape: { name: '膠帶', tab: 'grow', desc: '颱風前大家搶著買來貼窗戶，貼成米字。現在什麼都拿它綁。', use: '突破材料（10 級）', from: '照片、委託',
    icon: '<circle cx="22" cy="24" r="13"/><circle cx="22" cy="24" r="5"/><path d="M35 24v13H22"/>' },
  mat_battery: { name: '乾電池', tab: 'grow', desc: '從手電筒裡拆出來的。舔一下會麻，晴哥說不要舔。', use: '突破材料（20 級）', from: '照片、委託',
    icon: '<rect x="9" y="16" width="27" height="16" rx="2"/><path d="M36 21h3v6h-3"/><path d="M15 24h7M18.5 20.5v7"/>' },
  mat_wire: { name: '延長線', tab: 'grow', desc: '一樓發電機拉上來的那條。主委每天數一次插座，少一個他會知道。', use: '突破材料（30 級）', from: '照片',
    icon: '<rect x="7" y="13" width="14" height="12" rx="2"/><path d="M11 13V7M17 13V7"/><path d="M14 25c0 9 9 4 13 9s7 5 12 0"/>' },
  photo_old: { name: '舊照片', tab: 'grow', desc: '邊角泡過水。看得出是誰，看不出是哪一年。', use: '換天賦點', from: '照片、委託',
    icon: '<path d="M10 10h28v28H10z"/><path d="M14 31l7-8 5 5 4-4 6 7"/><circle cx="31" cy="17" r="2.6"/><path d="M31 38l7-7"/>' },
  key_watch: { name: '懷錶', tab: 'key', desc: '指針停在三點十七分。秒針偶爾抖一下，像要往前走，又沒走。', use: '—', from: '序章',
    icon: '<circle cx="24" cy="27" r="13"/><path d="M24 14v-4M20.5 9.5h7"/><path d="M24 27l9 1M24 27l9.5 3.2"/>' },
  key_slip: { name: '外送單', tab: 'key', desc: '揉得很皺。上面只寫著一行字，被雨泡到看不清楚。', use: '—', from: '序章',
    icon: '<path d="M14 8h20v32l-4-3-3 3-3-3-3 3-3-3-4 3z"/><path d="M18 16h12M18 22h12M18 28h7"/>' },
  key_lid: { name: '保溫瓶的蓋子', tab: 'key', desc: '蜜姊倒水給你的那個蓋子。她說先放你那邊。', use: '—', from: '序章',
    icon: '<path d="M12 19h24l-3 18H15z"/><path d="M12 19c0-3.2 5.4-5.5 12-5.5s12 2.3 12 5.5"/><path d="M29 27l3.5 2.5"/>' },
  key_14: { name: '14 號的鑰匙', tab: 'key', desc: '紙膠帶是空白的。', use: '—', from: '？？？',
    icon: '<circle cx="15" cy="24" r="7"/><path d="M22 24h18M33 24v6M38 24v5"/><path d="M12 21h6v6h-6z"/>' },
});
DD.World = {
  // ---- the title / loading lines (S20) ----
  loading: [['mi', '累了就說。說了我才知道。'], ['qing', '掉一點血沒關係啦，我都有在看。'], ['zhong', '被誰打，就記在誰頭上。'],
    ['qi', '一個一個來。'], ['ashi', '……錶還是停在三點十七。'], ['', '秒針抖了一下，又停了。']],
  // ---- the main quest: what the strip on the street says, by how far you are ----
  quest() {
    const c = id => cleared.has(id);
    if (c('c1-4')) return '（第二章，之後開放）';
    if (c('c1-3')) return '天黑以前回到大樓';
    if (c('c1-2')) return '把東西提回去';
    if (c('p-3')) return '去南邊那間超市找吃的';
    return '活下來';
  },
  main: [
    { ch: 0, goal: '活下來。', steps: ['p-1', 'p-2', 'p-3'] },
    { ch: 1, goal: '樓裡的罐頭吃完了。去南邊那間超市找吃的。', steps: ['c1-1', 'c1-2', 'c1-3', 'c1-4'],
      labels: { 'c1-1': '進超市', 'c1-2': '找到冷凍櫃那一排', 'c1-3': '把東西提回去', 'c1-4': '天黑以前回到大樓' } },
  ],
  // ---- losing: one line from someone on the team ----
  lose: { mi: '沒事。再一次，我在。', qing: '哎呀，差一點點耶。我幫大家補一下，再來？', zhong: '剛剛那隻，打了我們四十一。記住了。',
    qi: '第一，先擋。第二，再打。', ashi: '對不起……再一次就好。' },
  // ---- the notice board: three a day (changes at six in the morning) ----
  //   need: a node that must be won first.  cond: win / node / dodge / block / ult / boost / lv / read
  tasks: [
    { id: 't-chen', who: '302 陳太太', say: '出去打一場就好，回來跟我說一聲，我才睡得著。', cond: { k: 'win', n: 1 }, line: '打贏任何一張照片 1 次',
      gift: { food_noodle: 2 }, back: '有回來就好。' },
    { id: 't-uncle', who: '7 樓阿伯', say: '年輕人閃要閃快一點啦，我以前當兵的時候……算了。', cond: { k: 'dodge', n: 10 }, line: '閃開 10 次',
      gift: { mat_tape: 3 }, back: '不錯喔，有我當年一半。' },
    { id: 't-chair', who: '主委', say: '擋下 5 次。不要每次都用閃的。', cond: { k: 'block', n: 5 }, line: '擋下 5 次',
      gift: { mat_battery: 1 }, back: '收到。' },
    { id: 't-zhong', who: '老鍾', say: '十二秒一隻。敲掉它。', cond: { k: 'node', node: 'c1-2', n: 1 }, line: '打贏「冷凍櫃那一排」1 次', need: 'c1-2',
      gift: { food_can: 2 }, back: '好。' },
    { id: 't-qing', who: '晴哥', say: '幫我一個小忙～讓隊上的人被扎一下就好，健康檢查啦！', cond: { k: 'boost', n: 2 }, line: '用「借你一點勁」2 次', need: 'c1-1',
      gift: { food_can: 1 }, back: '謝啦！數字很漂亮喔。' },
    { id: 't-uncle2', who: '7 樓阿伯', say: '大招要放就放，留著又不會生利息。', cond: { k: 'ult', n: 2 }, line: '放大招 2 次',
      gift: { food_noodle: 1 }, back: '對嘛。' },
    { id: 't-mi', who: '蜜姊', say: '今天有沒有吃飯？我不信，去吃。', cond: { k: 'lv', n: 1 }, line: '讓任何一個人升 1 級',
      gift: { food_bento: 1 }, back: '乖。' },
    { id: 't-vice', who: '副主委', say: '誰借了 3 樓的手電筒，記得還。順便看一下群組。', cond: { k: 'read', n: 1 }, line: '看一封簡訊',
      gift: { mat_tape: 1 }, back: '主委叫我寫的。' },
    { id: 't-chen2', who: '302 陳太太', say: '我孫子想看照片洗出來的樣子。', cond: { k: 'win', n: 1 }, line: '顯影或重打 1 張照片',
      gift: { photo_old: 1 }, back: '他說好像魔術。' },
  ],
  taskBonus: { photo_old: 1 },
  // ---- phone threads: parts open as the story goes; [who, text], { pick: [[my text, [replies]]] } ----
  //   who: a CAST id, 'me', 'sys', or a resident's name (the group chat)
  threads: [
    { id: 'river', name: '河邊大樓住戶（36）', color: '#A9A291', group: true, parts: [
      { at: 'p-3', msgs: [['主委', '【公告】一、天黑以前回來。二、出門在鐵門邊的本子上簽名。三、水一人一天兩瓶，第三瓶不要問。'],
        ['302 陳太太', '主委，手電筒的電池可以跟誰換'], ['主委', '找副主委。登記。'], ['7 樓阿伯', '（傳了一張照片）'], ['7 樓阿伯', '今天的雲'],
        ['主委', '群組不要傳跟公告無關的東西。'], ['7 樓阿伯', '好啦']] },
      { at: 'c1-4', msgs: [['主委', '【公告】今晚起，鐵門由副主委管。我跟他們出去找東西。規矩照舊。'], ['302 陳太太', '主委要跟誰出去'], ['sys', '沒有人回']] },
    ] },
    { id: 'mi', who: 'mi', parts: [
      { at: 'p-3', msgs: [['mi', '你那間的窗戶我貼好了'], ['mi', '米字的。貼得有點歪，不要嫌'], ['mi', '晚上雨打在鐵皮上會很吵。睡不著就敲牆，我在隔壁'],
        { pick: [['好', [['mi', '嗯，去睡']]], ['妳也會睡不著嗎', [['mi', '我啊？我睡很熟啦']]]] }] },
      { at: 'c1-4', msgs: [['mi', '那台推車我還是推回來了'], ['mi', '輪子用膠帶纏過，現在變往右偏'], ['mi', '算了，推得動就好']] },
      { at: 'c1-4', msgs: [['mi', '主委講的話，你不要放心上'], ['mi', '你是我帶進來的。要趕，先趕我'],
        { pick: [['對不起', [['mi', '又在對不起。來，數到三']]], ['謝謝', [['mi', '嗯。去睡']]]] }] },
    ] },
    { id: 'qing', who: 'qing', parts: [
      { at: 'p-3', msgs: [['qing', '睡美人～'], ['qing', '今天的糖吃了沒？一天一顆喔，不准偷吃蜜姊的'],
        { pick: [['吃了', [['qing', '乖！']]], ['還留著', [['qing', '留著幹嘛啦，會融掉欸']]]] },
        ['sys', '晴哥收回了一則訊息'], ['qing', '傳錯人了哈哈，不用理我']] },
      { at: 'c1-3', msgs: [['qing', '今天那一針還會痛嗎'], ['qing', '會痛代表有效喔，醫生說的'], ['qing', '對了，你晚上眼睛會不會乾乾的？會的話跟我講一下就好，小事'],
        { pick: [['會', [['qing', '了解～']]], ['不會', [['qing', '了解～']]]] }] },
    ] },
    { id: 'zhong', who: 'zhong', parts: [
      { at: 'c1-2', msgs: [['zhong', '我跟在最後面。'], ['zhong', '你們走太快了。']] },
      { at: 'c1-3', msgs: [{ pick: [['妳還好嗎', [['zhong', '還可以。'], ['zhong', '手布重纏過了。']]], ['今天幾隻', [['zhong', '十九。'], ['zhong', '你擋了七下。']]]] }] },
      { at: 'c1-4', msgs: [['zhong', '明天六點。'], ['zhong', '超市後面那排，還有四箱水。'], ['zhong', '帶推車。不要那台往左偏的。']] },
    ] },
    { id: 'qi', who: 'qi', parts: [
      { at: 'c1-4', msgs: [['qi', '第一，你的房間沒有登記。'], ['qi', '第二，我登記好了。'], ['qi', '38 號。鑰匙明天拿。'],
        { pick: [['謝謝主委', [['qi', '叫齊叔。不用謝。']]], ['對不起', [['qi', '不要道歉。九點點名。']]]] }] },
    ] },
  ],
  // ---- files: 阿拾's notes on the people (one more line each time you get closer), the board downstairs ----
  mates: {
    ashi: ['外送員。機車停在哪，想不起來。', '錶停在三點十七分。', '會餓。會怕。', '（沒什麼好寫的）'],
    mi: ['巷口那間早餐店的老闆。蛋餅要加辣，她會問你確定嗎。', '喝溫的，不喝冰的。', '手臂上的繃帶，不要問。', '數到三就好。真的有用。'],
    qing: ['軍醫。叫他晴哥就好，他自己說的。', '糖一天一顆。', '敲門是三長兩短。', '笑起來眼睛會瞇成一條線。'],
    zhong: ['姓鍾。叫老鍾就好。', '以前做車險理賠，到現場拍照、量凹痕。', '左手的布每天早上重纏，號碼是她太太的。', '她不笑。'],
    qi: ['主委。37 把鑰匙，照號碼排。', '講事情會編號。', '14 號那把，膠帶是空白的。', '他好像也一直在道歉，只是沒說出口。'],
  },
  outside: [
    { id: 'claw', name: '快爪', typed: '一、瘦，跑很快。二、會撲過來抓。三、不要背對牠跑。', pen: '擋得住，只是很痛。' },
    { id: 'bite', name: '連咬', typed: '一、咬住不放。二、一次咬兩口，第二口很快。三、被咬到的，照規矩處理。', pen: '第三條誰寫的' },
    { id: 'stomp', name: '重踏', typed: '一、腫起來的大個子。二、走很慢。三、踩下來會痛很久。', pen: '看到牠就關門' },
    { id: 'back', name: '回來的', typed: '每天晚上會回來。不要開門。', pen: '牠在哼歌。', after: '懷裡是一盞小夜燈。插頭的線斷了。', boss: true },
  ],
};
