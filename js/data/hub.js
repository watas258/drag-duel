'use strict';
// What the residents say when they walk by, and how they look.
const FOLK_LINES = [
  '今天水一人兩瓶喔，主委說的。',
  '你們又要出去喔？小心欸。',
  '7 樓那台收音機，昨天半夜自己響了一下。',
  '鐘錶行裡面那些錶，好像都走得不太一樣。',
  '鐵門邊的本子，記得簽名。',
  '雨停了一下，又下了。',
  '302 的陳太太又在等人回來了。',
  '發電機今天比較安靜。',
];
//   [fur, ears, what they wear against the rain (umbrella / coat / nothing), its colour]
const FOLK_LOOK = [['#a8a29a', 'round', 'umbrella', '#3d5a6c'], ['#9aa6b0', 'pointy', 'coat', '#c9b458'], ['#b5a08a', 'round', 'umbrella', '#6c4a3d'],
  ['#8f9c8a', 'pointy', '', ''], ['#b09aa8', 'round', 'coat', '#4f7f9a'], ['#a39484', 'pointy', 'umbrella', '#3d6c58']];
// What the team says when you tap them by the door (keyed by character id; a random line, never the same one twice in a row).
//   ashi_anchor: 阿拾 sitting on the steps (壓陣).
const HUB_TALK = {
  ashi: ['對、對不起，我剛剛在發呆。', '今天有記得吃東西。', '錶還是停在三點十七。'],
  ashi_anchor: ['我坐這邊就好。', '……你們先走，我跟在後面。'],
  mi: ['今天雨小一點了。小一點而已喔，不要給我亂跑。', '保溫瓶裡還有，要不要？', '累了就坐著。我在這。', '凹掉那一角？……不小心的啦。'],
  qing: ['嗨～今天的糖吃了沒？', '眼睛看這邊。……嗯，很好，超健康。', '幹嘛那個臉，我又不會咬人。', '手伸出來，我看一下指甲。……嗯，有在吃東西。'],
  zhong: ['昨天比前天少兩隻。', '手布重纏過了。', '要出去說一聲。我跟。', '不用謝。記帳而已。'],
  qi: ['第一，天黑以前回來。第二，鞋子放整齊。', '今天簽名了沒？', '……保溫瓶的蓋子，又沒鎖緊。'],
  ye: ['……歡迎光臨。'],
  nian: ['先別動，我幫你縫一下。'],
};
// Ripples: what changes in the present once a node is done (the residents notice too).
const RIPPLES = [
  { node: 'c1-4', id: 'quiet', line: '昨天晚上，門口好安靜。好久沒有這麼安靜了。' },
];
// Where the team stands by the shop door; HUB_STEP is the step 阿拾 sits on when he guards the back (壓陣).
const HUB_SPOTS = [{ x: 1384, y: 1092 }, { x: 1440, y: 1100 }, { x: 1496, y: 1092 }];
const HUB_STEP = { x: 1338, y: 1080 };
