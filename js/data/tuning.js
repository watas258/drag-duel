'use strict';
// ---- numbers (all tuning lives here) -------------------------------------------------------
const PULL_MIN = 40, PULL_MAX = 260;
const SKILL_SPLIT = 150;                         // a short pull is skill 1, a long pull is skill 2
const TAP_MAX_T = 0.35;                          // a quick press that barely moves is a tap: the basic attack
const BLOCK_TAKEN = 0.5;                         // a block takes half the hit (fixed rule for every enemy)
const CIRCLE_R = 56;                             // the 閃 and 擋 circles are always the same size
const COUNTER_STEP = 0.3, COUNTER_MAX = 2;       // each dodge adds +30% to the next attack, up to +60%
const MEMBER_HP = 50;                            // each of the three
const WAVE_HEAL = 15;                            // each member still standing heals this much after a wave
const ENERGY_MAX = 100, ENERGY_DODGE = 15, ENERGY_BLOCK = 10;  // each move also gives energy (PARTY: en)
const CURSOR_R = 30;                             // the defence ball
const RAY_START = 56;                            // the glow rays start this far out and close in as time runs out
const SLOT_JITTER = 12;
const ULT_LINE_MAX = 1100, ULT_LINE_REACH = 26;  // 地裂: how long the line can be, how close it must pass an enemy
const ULT_LINK_MAX = 1600;                       // 萬棘: how long the stroke can be
const ULT_STEER_R = 46;                          // 旋風: how close the whirlwind must pass to catch an enemy
// The modern-day street (walking around; nothing attacks here) and the jump to another timeline.
const WORLD = { w: 2400, h: 2400 }, START = { x: 1200, y: 1560 };
const WALK_SPEED = 380, JOY_R = 96;              // the joystick: full speed at this far from where the finger went down
const ROADS = [400, 1200, 2000], ROAD_W = 200, WALK_W = 46;   // roads both ways at these centres; the sidewalk's width
const DOOR = { x: 1444, y: 1080 }, DOOR_R = 90;  // the clock shop's glowing door: stand this close to jump
const TALK_R = 100;                              // townsfolk say something when you walk this close
const JUMP_T = 2.1;                              // the jump: the crack opens, then the timeline's name shows
const LINK_TIME = 4.5;                           // seconds to link the entry skills
const ENTRY_EN = 20;                             // energy for each member whose entry skill was linked
const FULL_LINK = 1.5;                           // linking all three makes the effects this much stronger
const BATTLE_HEAL = 15;
// The action bar: every fighter runs toward the line at its own speed (spd = seconds to fill at normal speed).
const RUN_FAST = 2.5;                            // nobody is acting: the bar runs this much faster
const DODGE_PUSH = 0.2;                          // a dodge moves the one on stage this far ahead on the bar
const SLOW_K = 1.7;                              // 纏藤: a tangled enemy takes this much longer to fill
const START_AV = 0.25;                           // the party starts a fight this far along (plus a little luck)
const MENU = ['出擊', '隊伍', '檔案', '背包'];      // the bar along the bottom of the present-day screen
const RULE_K = 1.25, ECHO_EN = 15, QUAKE_T = 9, QUAKE_PUSH = 0.15, REGEN_HP = 6, REWIND_PUSH = 0.2;
const STORY_CPS = 34;                            // story text: characters a second
// ---- the shared battle rules (基本設定 第五節). B0's own names: BT_ in front ----
const BT_SHIELD_MAX = 40;                        // the team's one shield pool
const BT_PLUS_CAP = 1, BT_MINUS_CAP = -0.5;      // all +% add up to at most +100%; all -% to at most -50%
const BT_CONVERT_CAP = 40;                       // converted ("不觸發") damage: at most this much at once
const BT_TICK = 3, BT_TICK_MAX = 6;              // bleed / burn: each tick, and the most rounds it can stack to
const BT_BAD_MAX = 2;                            // a member carries at most two bad statuses
const BT_PUSH_FLOOR = -0.2;                      // a push can send a bar back past the start, down to -20%
const BT_PUSH_CAP = 0.6, BT_PUSH_CAP_BOSS = 0.4; // between two of its acts one enemy can be pushed at most this far
const BT_EARLY_MAX = 0.4;                        // a dodge on your own turn saves at most this head start
const BT_SLOT_MAX = 4;                           // at most four in the enemy row (objects included)
const BT_CHARGE_TELE = 1.1;                      // a charge's wind-up
const BT_ALL_TELE = 0.9;                         // an attack on everyone: its wind-up at the least
const BT_ALARM_T = 12, BT_ALARM_MAX = 2;         // 警報 (stand-in until K3): a 快爪 every 12 s, two a wave at most
const BT_STAGGER = 0.25;                         // numbers on the same enemy come 0.25 s apart
const settings = { window: 2.5, size: 1, turn: 4 };   // fixed: the player never tunes these
const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei","Heiti TC",sans-serif';
