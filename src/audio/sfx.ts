import { midiToFreq } from './songs.ts';

export function createNoiseBuffer(ctx: AudioContext, durationSeconds = 1): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSeconds));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const channel = buffer.getChannelData(0);
  // Quantized 8-bit style white noise steps for crisp retro texture
  let held = 0;
  for (let i = 0; i < length; i += 1) {
    if (i % 3 === 0) {
      held = Math.random() * 2 - 1;
    }
    channel[i] = held;
  }
  return buffer;
}

export function playLaneChangeSfx(ctx: AudioContext, dest: AudioNode, direction: -1 | 1): void {
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();
  const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;

  const startFreq = direction > 0 ? 480 : 390;
  const endFreq = direction > 0 ? 780 : 620;

  osc.type = 'square';
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.048);

  overtone.type = 'triangle';
  overtone.frequency.setValueAtTime(startFreq * 1.5, now);
  overtone.frequency.exponentialRampToValueAtTime(endFreq * 1.5, now + 0.048);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.16, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

  if (panner) {
    panner.pan.setValueAtTime(direction * 0.28, now);
    osc.connect(gain);
    overtone.connect(gain);
    gain.connect(panner);
    panner.connect(dest);
  } else {
    osc.connect(gain);
    overtone.connect(gain);
    gain.connect(dest);
  }

  osc.start(now);
  overtone.start(now);
  osc.stop(now + 0.06);
  overtone.stop(now + 0.06);
}

export function playSpeedBoostSfx(ctx: AudioContext, dest: AudioNode, boostTier = 1): void {
  const now = ctx.currentTime;

  // 1. Sub-impact punch
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'triangle';
  sub.frequency.setValueAtTime(160, now);
  sub.frequency.exponentialRampToValueAtTime(42, now + 0.22);
  subGain.gain.setValueAtTime(0.32, now);
  subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
  sub.connect(subGain);
  subGain.connect(dest);
  sub.start(now);
  sub.stop(now + 0.25);

  // 2. Hyper-sweep riser
  const sweep = ctx.createOscillator();
  const sweepGain = ctx.createGain();
  sweep.type = 'sawtooth';
  const baseHz = 220 * Math.pow(1.06, Math.min(4, boostTier - 1));
  sweep.frequency.setValueAtTime(baseHz, now);
  sweep.frequency.exponentialRampToValueAtTime(baseHz * 5.2, now + 0.42);
  sweepGain.gain.setValueAtTime(0.001, now);
  sweepGain.gain.linearRampToValueAtTime(0.18, now + 0.04);
  sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
  sweep.connect(sweepGain);
  sweepGain.connect(dest);
  sweep.start(now);
  sweep.stop(now + 0.48);

  // 3. Ascending 8-bit power arpeggio
  const notes = [72, 76, 79, 84, 88].map((n) => n + Math.min(5, (boostTier - 1) * 2));
  notes.forEach((midi, idx) => {
    const start = now + idx * 0.055;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(midiToFreq(midi), start);
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(0.15, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
    osc.connect(g);
    g.connect(dest);
    osc.start(start);
    osc.stop(start + 0.15);
  });
}

export function playCrashSfx(ctx: AudioContext, dest: AudioNode, noiseBuffer: AudioBuffer): void {
  const now = ctx.currentTime;

  // 1. Filtered retro noise explosion
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(3.5, now);
  filter.frequency.setValueAtTime(3600, now);
  filter.frequency.exponentialRampToValueAtTime(95, now + 0.52);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.45, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(dest);
  noise.start(now);
  noise.stop(now + 0.58);

  // 2. Descending crunch bass dive
  const dive = ctx.createOscillator();
  const diveGain = ctx.createGain();
  dive.type = 'sawtooth';
  dive.frequency.setValueAtTime(210, now);
  dive.frequency.exponentialRampToValueAtTime(28, now + 0.44);
  diveGain.gain.setValueAtTime(0.32, now);
  diveGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
  dive.connect(diveGain);
  diveGain.connect(dest);
  dive.start(now);
  dive.stop(now + 0.48);

  // 3. Metallic impact ring
  const ring = ctx.createOscillator();
  const ringGain = ctx.createGain();
  ring.type = 'square';
  ring.frequency.setValueAtTime(135, now);
  ring.frequency.setValueAtTime(92, now + 0.06);
  ring.frequency.setValueAtTime(58, now + 0.12);
  ringGain.gain.setValueAtTime(0.18, now);
  ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
  ring.connect(ringGain);
  ringGain.connect(dest);
  ring.start(now);
  ring.stop(now + 0.27);
}

export function playVictorySfx(ctx: AudioContext, dest: AudioNode): void {
  const now = ctx.currentTime;
  const fanfare = [
    { midi: 72, offset: 0, dur: 0.11 },
    { midi: 76, offset: 0.09, dur: 0.11 },
    { midi: 79, offset: 0.18, dur: 0.11 },
    { midi: 84, offset: 0.27, dur: 0.16 },
    { midi: 79, offset: 0.42, dur: 0.1 },
    { midi: 84, offset: 0.52, dur: 0.36 },
  ];

  for (const note of fanfare) {
    const start = now + note.offset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(midiToFreq(note.midi), start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.16, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + note.dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + note.dur + 0.02);
  }
}

export function playUiSelectSfx(ctx: AudioContext, dest: AudioNode, pitchOffset = 0): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  const freq = 580 + pitchOffset * 55;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.setValueAtTime(freq * 1.25, now + 0.03);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.11, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(now);
  osc.stop(now + 0.085);
}

export function playUiLockedSfx(ctx: AudioContext, dest: AudioNode): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(160, now);
  osc.frequency.setValueAtTime(115, now + 0.05);
  gain.gain.setValueAtTime(0.11, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(now);
  osc.stop(now + 0.13);
}
