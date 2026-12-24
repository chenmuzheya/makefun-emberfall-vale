// audio.js — every sound synthesized with WebAudio: chimes, jingles, footsteps,
// wind, birds by day and crickets by night. No audio files, no network.

let ctx = null, master = null, windGain = null, nextBird = 0, nextCricket = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    // Looping filtered noise = valley wind; gain breathes in updateAmbient().
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420;
    windGain = ctx.createGain(); windGain.gain.value = 0.05;
    src.connect(lp).connect(windGain).connect(master);
    src.start();
  } catch { ctx = null; }
}

export function setMuted(m) { if (master) master.gain.value = m ? 0 : 0.5; }

function tone(freq, dur, { type = 'sine', vol = 0.16, slide = 0, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, freq) {
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(master);
  src.start();
}

export const sfx = {
  click: () => tone(660, 0.07, { type: 'triangle', vol: 0.1 }),
  pickup: () => { tone(880, 0.16, { vol: 0.14 }); tone(1318, 0.24, { vol: 0.12, delay: 0.08 }); },
  shard: () => { tone(1568, 0.2, { vol: 0.13 }); tone(2093, 0.34, { vol: 0.11, delay: 0.07 }); tone(2637, 0.4, { vol: 0.07, delay: 0.15 }); },
  deliver: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, { type: 'triangle', vol: 0.15, delay: i * 0.1 })),
  discover: () => { tone(392, 0.7, { type: 'triangle', vol: 0.13 }); tone(587, 0.8, { type: 'triangle', vol: 0.11, delay: 0.12 }); },
  mount: () => tone(330, 0.12, { type: 'triangle', vol: 0.1, slide: 160 }),
  splash: () => noiseBurst(0.22, 0.1, 900),
  step: (surface) => noiseBurst(0.06, surface === 'road' ? 0.05 : 0.035, surface === 'shallow' ? 1100 : 300),
  bell: () => { tone(1175, 1.4, { vol: 0.12 }); tone(1760, 1.1, { vol: 0.05, delay: 0.02 }); },
};

// Ambient life, scheduled from the main loop: wind breathes, birds sing by day,
// crickets take over after dark.
export function updateAmbient(G, dt) {
  if (!ctx) return;
  if (windGain) windGain.gain.value = 0.04 + 0.025 * Math.sin(G.t * 0.23) + (G.player.mode === 'boat' ? 0.02 : 0);
  const tod = G.timeOfDay;
  if (tod > 0.3 && tod < 0.74 && G.t > nextBird) {
    nextBird = G.t + 2.5 + Math.random() * 5;
    const base = 2100 + Math.random() * 900;
    tone(base, 0.12, { vol: 0.035, slide: 500 });
    tone(base * 1.12, 0.1, { vol: 0.03, slide: -350, delay: 0.16 });
  }
  if ((tod > 0.84 || tod < 0.2) && G.t > nextCricket) {
    nextCricket = G.t + 0.7 + Math.random() * 1.4;
    for (let i = 0; i < 3; i++) tone(4400, 0.05, { vol: 0.018, delay: i * 0.09 });
  }
}
