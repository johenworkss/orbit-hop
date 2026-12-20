// All sounds are synthesized with Web Audio: no files to download, works offline.
let ac = null, master = null, pad = null, muted = false;

function ctx() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ac.currentTime, 0.02);
}

function tone(f0, f1, dur, type = 'sine', vol = 0.12, delay = 0) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, vol, cutoff) {
  const a = ctx(); if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = vol;
  src.connect(f).connect(g).connect(master);
  src.start();
}

export const sfx = {
  hop: () => tone(520, 780, 0.09),
  drop: () => tone(520, 330, 0.09),
  pickup: (combo) => tone(880 * 2 ** ((combo - 1) * 2 / 12), 1320 * 2 ** ((combo - 1) * 2 / 12), 0.08, 'triangle', 0.1),
  near: () => tone(1400, 700, 0.12, 'sine', 0.06),
  power: () => [660, 880, 1100].forEach((f, i) => tone(f, f * 1.01, 0.1, 'triangle', 0.09, i * 0.06)),
  shield: () => tone(300, 900, 0.18, 'square', 0.05),
  crash: () => { noise(0.4, 0.35, 900); tone(160, 50, 0.35, 'sawtooth', 0.08); },
};

// Quiet ambient pad while a run is on: two detuned tones through a slowly breathing filter.
export function music(on) {
  const a = ctx(); if (!a) return;
  if (on && !pad) {
    const g = a.createGain(), f = a.createBiquadFilter(), lfo = a.createOscillator(), depth = a.createGain();
    f.type = 'lowpass'; f.frequency.value = 500;
    lfo.frequency.value = 0.08; depth.gain.value = 250; lfo.connect(depth).connect(f.frequency);
    const oscs = [110, 164.81, 220.5].map((fr) => { const o = a.createOscillator(); o.frequency.value = fr; o.connect(f); return o; });
    f.connect(g).connect(master);
    g.gain.setValueAtTime(0, a.currentTime);
    g.gain.linearRampToValueAtTime(0.05, a.currentTime + 2);
    [...oscs, lfo].forEach((o) => o.start());
    pad = { g, nodes: [...oscs, lfo] };
  } else if (!on && pad) {
    const p = pad; pad = null;
    p.g.gain.setTargetAtTime(0, a.currentTime, 0.3);
    p.nodes.forEach((o) => o.stop(a.currentTime + 1.5));
  }
}
