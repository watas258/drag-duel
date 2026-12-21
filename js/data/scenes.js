'use strict';
// Timelines you can jump to from the clock shop. Each run is a few waves in a row, then you come back.
//   home: whose home it is (an index into PARTY).  sky, ground, arena, edge, mark: how the battle backdrop looks.
//   (The old three chapters are out of the album for now; these stay for later chapters and for the tests.)
const TIMELINES = [
  { id: 'stone', name: '亮石谷', era: '遠古', home: 0, color: '#ffb35c',
    blurb: '地上的石頭會發光的山谷。這裡多半是重踏：出手慢，踩下來很痛。',
    waves: [['claw', 'stomp', 'bite'], ['bite', 'stomp', 'claw'], ['stomp', 'claw', 'stomp']],
    sky: ['#1c120c', '#4a2f1f'], ground: '#33251a', arena: 'rgba(78,58,40,0.38)', edge: '#7a5a3c', mark: '#ffd58a' },
  { id: 'harbor', name: '逆風碼頭', era: '港口', home: 1, color: '#8fd3ff',
    blurb: '風永遠往岸上吹的老碼頭。快爪成群出沒，跑條跑得快，一下接一下打過來。',
    waves: [['claw', 'bite', 'claw'], ['claw', 'claw', 'bite'], ['claw', 'stomp', 'claw']],
    sky: ['#0d161e', '#263a48'], ground: '#2b2620', arena: 'rgba(44,54,60,0.38)', edge: '#5a6a72', mark: '#cfeaff' },
  { id: 'thorn', name: '棘之城', era: '未來', home: 2, color: '#c8f08a',
    blurb: '藤蔓爬滿高樓的城市。連咬最多，一口接一口，閃擋要跟得上。',
    waves: [['bite', 'claw', 'bite'], ['bite', 'bite', 'claw'], ['bite', 'stomp', 'bite']],
    sky: ['#081210', '#16302a'], ground: '#121c19', arena: 'rgba(26,48,40,0.38)', edge: '#3f6a52', mark: '#c8f08a' },
];
// The present day as a scene: the prologue and chapter one happen here.
const MODERN = { id: 'modern', name: '黃昏的街', era: '現代', home: 0, color: '#e8c882',
  sky: ['#0b0f18', '#252b3e'], ground: '#22252d', arena: 'rgba(40,44,56,0.38)', edge: '#5a6070', mark: '#ffd86b' };
// Where in the present a photo is: `kind` tells the backdrop what to draw (K3 draws the market and the lobby);
// the colours here are the fallback look so every place feels a little different even before that.
const SCENE_KINDS = {
  typhoon: { sky: ['#06090e', '#18222e'], ground: '#161b22', arena: 'rgba(30,40,52,0.4)', edge: '#4a5868', mark: '#cfe2ff' },
  street:  { sky: ['#0a0e14', '#222a36'], ground: '#1d2128', arena: 'rgba(40,44,56,0.38)', edge: '#5a6070', mark: '#ffd86b' },
  room:    { sky: ['#0d0f12', '#2a2620'], ground: '#1e1b18', arena: 'rgba(52,46,38,0.4)', edge: '#6a5a46', mark: '#f2b45a' },
  market:  { sky: ['#080d0d', '#1c2b2a'], ground: '#1a2221', arena: 'rgba(36,52,50,0.4)', edge: '#4f6c68', mark: '#c9f2e8' },
  lobby:   { sky: ['#0c0b0a', '#2b2219'], ground: '#1f1a15', arena: 'rgba(58,44,32,0.42)', edge: '#7a5a3a', mark: '#f2b45a' },
};
// A photo's place: the present day, with its kind, its own name and a seed (so each photo looks a little different).
function sceneOf(kind, name, seed) { return Object.assign({}, MODERN, SCENE_KINDS[kind] || {}, { kind, name, seed }); }
