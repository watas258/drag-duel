'use strict';
DD.audio = (() => {
  let ctx, master, noise, muted = false, volume = .8, current = null;
  const voices = [], last = new Map(), beds = new Map();
  // Three buses under the master: music (the short pieces), sfx (everything else), ambience (the rain / lobby bed).
  const busLevel = {music:1,sfx:1,ambience:1}, busNode = {};
  const MUSIC = new Set(['victory','defeat','photo_develop','level_up','reward']);
  const random = (a,b) => a + Math.random() * (b-a);
  const clamp = (x,a,b,d) => Number.isFinite(x) ? Math.max(a,Math.min(b,x)) : d;
  const safe = fn => (...args) => { try { fn(...args); } catch {} };
  const unlock = safe(() => {
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      const c = new Audio(), out = c.createGain(), comp = c.createDynamicsCompressor();
      out.gain.value = muted ? 0 : volume;
      comp.threshold.value = -14;
      comp.ratio.value = 8;
      comp.attack.value = .003;
      out.connect(comp);
      comp.connect(c.destination);
      noise = c.createBuffer(1,c.sampleRate*4,c.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i=0;i<samples.length;i++) samples[i] = random(-1,1);
      master = out;
      ctx = c;
      for (const k of Object.keys(busLevel)) {
        const b = c.createGain();
        b.gain.value = busLevel[k];
        b.connect(out);
        busNode[k] = b;
      }
    }
    if (ctx.state !== 'running') Promise.resolve(ctx.resume()).catch(()=>{});
  });
  for (const event of ['pointerdown','keydown']) {
    safe(() => window.addEventListener(event,unlock,{once:true,capture:true}))();
  }

  // One voice owns all its layers, including notes scheduled for later.
  function voice(opts = {}) {
    const bus = ctx.createGain(), sources = new Set(), dest = busNode[opts.bus] || busNode.sfx || master;
    const pitch = clamp(opts.pitch,.01,100,1)*random(.97,1.03);
    bus.gain.value = clamp(opts.vol,0,1,1)*random(.92,1.08);
    if (opts.pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(opts.pan,-1,1,0);
      bus.connect(p);
      p.connect(dest);
    } else bus.connect(dest);
    const v = {bus,sources,time:ctx.currentTime};
    function dispose() {
      bus.disconnect();
      const i = voices.indexOf(v);
      if (i>=0) voices.splice(i,1);
    }
    v.stop = () => {
      dispose();
      for (const src of sources) safe(()=>src.stop())();
    };
    function layer(type,f,end,duration,amp,delay,attack,q,hold) {
      const start = v.time+delay, finish = start+duration;
      const hiss = type === 'noise';
      const src = hiss ? ctx.createBufferSource() : ctx.createOscillator();
      let tail = src, freq;
      if (hiss) {
        src.buffer = noise;
        src.loop = true;
        tail = ctx.createBiquadFilter();
        tail.type = 'bandpass';
        tail.Q.value = q;
        src.connect(tail);
        freq = tail.frequency;
      } else {
        src.type = type;
        freq = src.frequency;
        if (type === 'sawtooth') {
          tail = ctx.createBiquadFilter();
          tail.frequency.value = 480;
          src.connect(tail);
        }
      }
      const hz = x => Math.min(ctx.sampleRate*.47,x*pitch);
      freq.setValueAtTime(hz(f),start);
      if (f!==end) freq.exponentialRampToValueAtTime(hz(end),finish);
      const env = ctx.createGain(), g = env.gain;
      tail.connect(env);
      env.connect(bus);
      if (duration) {
        g.setValueAtTime(0,start);
        g.linearRampToValueAtTime(amp,start+attack);
        if (hold) g.setValueAtTime(amp,start+hold);
        g.exponentialRampToValueAtTime(amp*.005,finish-.002);
        g.linearRampToValueAtTime(0,finish);
      } else g.value = amp;
      sources.add(src);
      src.onended = () => {
        sources.delete(src);
        if (!sources.size) dispose();
      };
      if (hiss) src.start(start,random(0,noise.duration));
      else src.start(start);
      if (duration) src.stop(finish);
    }
    // Frequency endpoints, seconds, peak gain, delay, attack, waveform/Q, sustain end.
    const t = (f,e,d,a,s=0,r=.003,w='sine',h=0)=>layer(w,f,e,d,a,s,r,1,h);
    const n = (f,e,d,a,s=0,r=.002,q=1,h=0)=>layer('noise',f,e,d,a,s,r,q,h);
    function m(notes,step,d,a,r=.012,offset=0) {
      notes.forEach((f,i)=>{
        const s = offset+i*step;
        t(f,f,d,a,s,r);
        t(f*2.006,f*2,d*.7,a*.21,s,r*.7);
      });
    }
    function h(f,e,d,a,c,s=0) {
      t(f,e,d,a,s,.003,'triangle');
      n(c,c*.38,d*.64,a*1.55,s);
    }
    return Object.assign(v,{t,n,m,h});
  }

  const effects = {
    ui_tap({t,n}) { t(610,380,.055,.065); n(2500,1100,.035,.09); },
    ui_open({t,n}) { t(320,540,.19,.07,0,.045); n(700,1600,.15,.045,0,.06); },
    ui_close({t,n}) { t(465,270,.16,.07,0,.025); n(1400,650,.13,.05); },
    ui_confirm({m}) { m([392,494],.085,.32,.075); },
    ui_back({m}) { m([370,277],.065,.16,.065); },
    ui_page({n}) { n(900,3600,.18,.14,0,.075); n(3100,800,.13,.12,.1,.025); },
    ui_error({t}) { t(174,122,.16,.09,0,.012,'triangle'); t(130,108,.1,.06,.105); },
    photo_develop({n,m}) { n(4200,1800,1.85,.078,0,.35); m([262,330,392,494],.18,1.65,.055,.72); },
    level_up({m}) { m([330,415,494,659,988],.105,.59,.105); },
    reward({m}) { m([587,740,880],.066,.32,.09); },
    hit_light({h}) { h(260,108,.13,.19,1800); },
    hit_heavy({t,h}) { h(175,48,.43,.39,850); t(105,78,.32,.16,.018); },
    punch({n,h}) { h(210,74,.19,.34,550); n(1450,400,.09,.24); },
    slash({t,n}) { n(6800,1050,.23,.38,0,.042,2); t(2400,910,.13,.04,.034); },
    claw({n,h}) { [0,.054,.115].forEach((s,i)=>n(4900-i*480,850,.098,.43,s,.01,3)); },
    pierce({t,n}) { t(960,3100,.074,.08); n(2200,5600,.08,.21); t(1730,1610,.23,.048,.055); },
    whoosh({n}) { n(1600,230,.34,.37,0,.13,.65); },
    dodge({t,n}) { n(1900,370,.175,.31,0,.05); t(490,790,.13,.075,.06,.037); },
    block({m,h}) { h(155,80,.24,.28,740); m([905,1417],.008,.29,.034); },
    guard_break({n,m,h}) { h(260,58,.34,.31,2100); n(4800,800,.38,.26,.05); m([1340,960,673],.047,.23,.065); },
    shield_up({t,m}) { t(240,360,.49,.095,0,.21); m([392,587,784],.05,.65,.064,.19); },
    heal({m}) { m([294,370,440,587],.135,.77,.072,.13); },
    bleed_tick({t,n}) { t(510,155,.085,.15); t(190,420,.062,.085,.047); n(900,400,.07,.15); },
    burn_tick({n,h}) { n(3200,820,.27,.13); [0,.048,.154].forEach(s=>n(4700,1500,.034,.32,s)); },
    debuff({t}) { t(220,98,.45,.15,0,.045,'triangle'); t(262,117,.48,.068,0,.06); },
    push_back({t,n,h}) { [0,.09,.18].forEach(s=>{n(400,2800,.13,.21,s,.11); t(150,510,.13,.083,s,.11)}); },
    ult_charge({t,n}) { t(73,330,1.2,.185,0,1.14,'triangle'); t(110,498,1.2,.09,0,1.15); n(310,3200,1.2,.17,0,1.13); },
    ult_cut({t,n}) { n(3600,1200,.045,.46); n(2400,600,.052,.38,.059); t(124,43,.49,.39); },
    ult_impact({t,n,h}) { h(230,43,.68,.48,1600); t(94,55,1.45,.23,.055,.055); n(720,110,1.65,.46,.04,.1); },
    enemy_tele({t}) { t(127,103,.13,.15,0,.016); t(135,108,.16,.21,.155,.016); },
    enemy_roar({t,n}) { t(105,52,1.08,.18,0,.14,'sawtooth'); t(109,57,.98,.12,0,.18,'sawtooth'); n(690,230,1.14,.68,0,.16,2); },
    zombie_groan({t,n}) { t(151,87,.87,.14,0,.23,'triangle'); n(465,325,.89,.23,0,.21,4); },
    alarm({t,h}) { [440,554,440,554].forEach((f,i)=>t(f,f,.2,.125,i*.2,.03,'triangle',.14)); },
    ko({t,h}) { t(280,66,.38,.135,0,.03); h(130,52,.31,.24,480,.29); },
    victory({m}) { m([294,370,440,659,587],.205,.79,.106,.045); m([294,440,494,587],.035,1.48,.067,.15,1.07); },
    defeat({m}) { m([220,196,165,110],.165,.56,.116,.045); },
    link({t,m}) { t(610,1020,.095,.105); m([1220],0,.18,.045); },
    entry_full({m}) { m([523,659,784,1047],.042,.67,.093); },
    zhong_click({t,n}) { n(3900,1900,.018,.38); t(1390,940,.024,.085); n(1900,870,.019,.23,.023); },
    mi_flask({t,n,h}) { h(480,190,.105,.175,2550); t(740,680,.145,.06,.026); n(1700,620,.05,.22,.031); },
    lamp_hum({t,n}) { t(60,60,1,.112,0,.08,'sine',.84); t(120,121,1,.049,0,.08,'sine',.84); n(3400,2900,1,.032,0,.09,1,.83); },
  };
  const ambient = ['amb_rain','amb_lobby'];
  const play = safe((name,opts) => {
    if (ambient.includes(name)) return ambience(name);
    if (!ctx || !Object.prototype.hasOwnProperty.call(effects,name)) return;
    const now = performance.now();
    if (now-last.get(name)<40) return;
    last.set(name,now);
    if (voices.length>=24) voices[0].stop();
    const v = voice(Object.assign({bus:MUSIC.has(name) ? 'music' : 'sfx'},opts || {}));
    voices.push(v);
    try { effects[name](v); } catch { v.stop(); }
  });

  function bed(name) {
    const v = voice({bus:'ambience'}), rain = name==='amb_rain';
    const mix = v.bus.gain;
    v.level = mix.value;
    mix.value = 0;
    v.from = v.to = 0;
    v.at = ctx.currentTime;
    if (rain) {
      v.n(1700,1700,0,.075);
      v.n(4800,4800,0,.031);
    } else {
      v.t(56,56,0,.052);
      v.t(112.4,112.4,0,.023);
      v.n(360,360,0,.038);
    }
    let thunder = v.at+random(6,14);
    const detail = safe(() => {
      v.time = ctx.currentTime;
      if (rain) {
        const f = random(820,2300);
        v.t(f,f*.94,.068,random(.007,.023));
        v.n(3400,1600,.042,.057);
        if (v.time>=thunder) {
          v.n(140,55,3.6,.44,0,.44);
          v.n(95,65,2.4,.29,.72,.32);
          thunder = v.time+random(13,32);
        }
      } else {
        const f = random(480,770);
        v.t(f,f*1.68,.096,.051);
        v.t(f*1.68,f*1.66,.45,.024,.078);
        v.t(f*1.68,f*1.66,.52,.009,.24);
      }
      schedule();
    });
    function schedule() {
      v.timer = setTimeout(detail,rain ? random(70,310) : random(2800,8300));
    }
    schedule();
    return v;
  }
  const ambience = safe(name => {
    if (!ctx || current===name || (name!==null && !ambient.includes(name))) return;
    if (name && !beds.has(name)) beds.set(name,bed(name));
    current = name;
    const now = ctx.currentTime;
    for (const [key,v] of beds) {
      clearTimeout(v.cleanup);
      const g = v.bus.gain;
      v.from += (v.to-v.from)*Math.min(1,(now-v.at)/.8);
      v.at = now;
      v.to = key===name ? v.level : 0;
      g.cancelScheduledValues(now);
      g.setValueAtTime(v.from,now);
      g.linearRampToValueAtTime(v.to,now+.8);
      if (!v.to) {
        const retire = safe(() => {
          if (ctx.currentTime < now+.8) {
            v.cleanup = setTimeout(retire,120);
            return;
          }
          clearTimeout(v.timer);
          v.stop();
          beds.delete(key);
        });
        v.cleanup = setTimeout(retire,820);
      }
    }
  });
  function update() {
    if (master) master.gain.setTargetAtTime(muted ? 0 : volume,ctx.currentTime,.009);
  }
  return {
    unlock,play,ambience,
    setVolume:safe(x=>{ volume=clamp(x,0,1,volume); update(); }),
    // setBus('music'|'sfx'|'ambience', 0..1): each bus's own level under the master (kept until the sound starts)
    setBus:safe((name,x)=>{
      if (!Object.prototype.hasOwnProperty.call(busLevel,name)) return;
      busLevel[name] = clamp(x,0,1,busLevel[name]);
      if (ctx && busNode[name]) busNode[name].gain.setTargetAtTime(busLevel[name],ctx.currentTime,.02);
    }),
    mute:safe(x=>{ muted=!!x; update(); }),
    names:()=>Object.keys(effects).concat(ambient)
  };
})();
