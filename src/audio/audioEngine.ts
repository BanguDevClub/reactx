import {
  createNoiseBuffer,
  playCrashSfx,
  playLaneChangeSfx,
  playSpeedBoostSfx,
  playUiLockedSfx,
  playUiSelectSfx,
  playVictorySfx,
} from './sfx.ts';
import {
  type BassFxMode,
  computeSongStepActivity,
  getSongById,
  HIDDEN_DARK_SONG_ID,
  midiToFreq,
  type OscType,
  type SongMood,
  type SongPattern,
} from './songs.ts';

export interface AudioVisualMetrics {
  readonly bass: number; // 0..1
  readonly mid: number; // 0..1
  readonly treble: number; // 0..1
  readonly energy: number; // 0..1
  readonly beatPulse: number; // 0..1 sharp transient on kicks/snares
  readonly musicIntensity: number; // 0..1 (drives 0.5x..1.5x gameplay velocity)
  readonly spectrum: readonly number[]; // 32 normalized bins 0..1
  readonly isAudioRunning: boolean;
}

const SPECTRUM_BINS = 32;
const SCHEDULE_AHEAD_SECONDS = 0.12;
const LOOKAHEAD_INTERVAL_MS = 25;

interface MoodSynthProfile {
  readonly kickWave: OscType;
  readonly kickStartHz: number;
  readonly kickEndHz: number;
  readonly kickSweepDur: number;
  readonly kickGain: number;
  readonly snareFilterHz: number;
  readonly snareQ: number;
  readonly snareNoiseGain: number;
  readonly snareBodyWave: OscType;
  readonly snareBodyStartHz: number;
  readonly snareBodyEndHz: number;
  readonly snareBodyGain: number;
  readonly leadLayerWave: OscType;
  readonly leadDetuneCents: number;
  readonly leadBaseCutoffHz: number;
  readonly leadCutoffRangeHz: number;
}

const MOOD_SYNTH_PROFILES: Record<SongMood, MoodSynthProfile> = {
  happy: {
    kickWave: 'triangle',
    kickStartHz: 148,
    kickEndHz: 46,
    kickSweepDur: 0.095,
    kickGain: 0.54,
    snareFilterHz: 2400,
    snareQ: 0.9,
    snareNoiseGain: 0.23,
    snareBodyWave: 'triangle',
    snareBodyStartHz: 195,
    snareBodyEndHz: 95,
    snareBodyGain: 0.18,
    leadLayerWave: 'square',
    leadDetuneCents: 7,
    leadBaseCutoffHz: 950,
    leadCutoffRangeHz: 11000,
  },
  industrial: {
    kickWave: 'sine',
    kickStartHz: 165,
    kickEndHz: 42,
    kickSweepDur: 0.095,
    kickGain: 0.54,
    snareFilterHz: 2800,
    snareQ: 1.8,
    snareNoiseGain: 0.23,
    snareBodyWave: 'square',
    snareBodyStartHz: 310,
    snareBodyEndHz: 135,
    snareBodyGain: 0.11,
    leadLayerWave: 'square',
    leadDetuneCents: 11,
    leadBaseCutoffHz: 950,
    leadCutoffRangeHz: 11000,
  },
  boss: {
    kickWave: 'triangle',
    kickStartHz: 185,
    kickEndHz: 32,
    kickSweepDur: 0.095,
    kickGain: 0.62,
    snareFilterHz: 1900,
    snareQ: 0.9,
    snareNoiseGain: 0.27,
    snareBodyWave: 'triangle',
    snareBodyStartHz: 195,
    snareBodyEndHz: 95,
    snareBodyGain: 0.18,
    leadLayerWave: 'sawtooth',
    leadDetuneCents: 14,
    leadBaseCutoffHz: 950,
    leadCutoffRangeHz: 11000,
  },
  dark: {
    kickWave: 'sine',
    kickStartHz: 215,
    kickEndHz: 28,
    kickSweepDur: 0.085,
    kickGain: 0.68,
    snareFilterHz: 1650,
    snareQ: 1.35,
    snareNoiseGain: 0.3,
    snareBodyWave: 'sawtooth',
    snareBodyStartHz: 235,
    snareBodyEndHz: 78,
    snareBodyGain: 0.21,
    leadLayerWave: 'sawtooth',
    leadDetuneCents: 18,
    leadBaseCutoffHz: 720,
    leadCutoffRangeHz: 8500,
  },
};

function createDriveCurve(drive: number): Float32Array<ArrayBuffer> {
  const samples = 256;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = ((1 + drive) * x) / (1 + drive * Math.abs(x));
  }
  return curve;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private trackGain: GainNode | null = null;
  private songOutput: GainNode | null = null;
  private echoSend: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFilter: BiquadFilterNode | null = null;
  private echoFeedback: GainNode | null = null;
  private trackFilter: BiquadFilterNode | null = null;
  private sfxGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private driveCurve: Float32Array<ArrayBuffer> | null = null;
  private lastBassFreq: number | null = null;

  private frequencyData = new Uint8Array(128);
  private spectrumBins = new Array<number>(SPECTRUM_BINS).fill(0);

  private trackVolume = 0.72;
  private sfxVolume = 0.8;
  private paused = false;
  private tempoScale = 1.0;

  private activeSong: SongPattern = getSongById(1);
  private isPlayingTrack = false;
  private currentStep = 0;
  private nextNoteTime = 0;
  private schedulerTimer: number | null = null;

  private syntheticBeatPulse = 0;
  private smoothBass = 0;
  private smoothMid = 0;
  private smoothTreble = 0;
  private smoothIntensity = 0.5;
  private lastMetricTimeMs = 0;

  setVolumes(trackVolume: number, sfxVolume: number): void {
    this.trackVolume = Math.max(0, Math.min(1, trackVolume));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    this.applyGainLevels();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyPauseFilter();
  }

  setTempoScale(scale: number): void {
    this.tempoScale = Math.max(0.85, Math.min(1.25, scale));
  }

  isUnlocked(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  async unlock(): Promise<void> {
    this.ensureContext();
    if (!this.ctx) {
      return;
    }
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore if called outside user gesture
      }
    }
  }

  startSong(songId: number): void {
    const nextSong = getSongById(songId);
    const sameSong = this.activeSong.id === nextSong.id && this.isPlayingTrack;
    this.activeSong = nextSong;
    if (sameSong) {
      return;
    }
    this.ensureContext();
    this.resetSongBus();
    this.isPlayingTrack = true;
    this.currentStep = 0;
    this.lastBassFreq = null;
    if (this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.03;
      this.startSchedulerLoop();
      this.scheduleAhead();
    }
  }

  startHiddenDarkSong(): void {
    this.startSong(HIDDEN_DARK_SONG_ID);
  }

  stopSong(): void {
    this.isPlayingTrack = false;
    if (this.schedulerTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  playLaneChange(direction: -1 | 1): void {
    void this.withAudio((ctx, sfxDest) => {
      playLaneChangeSfx(ctx, sfxDest, direction);
    });
  }

  playSpeedBoost(boostTier: number): void {
    this.syntheticBeatPulse = 1;
    void this.withAudio((ctx, sfxDest) => {
      playSpeedBoostSfx(ctx, sfxDest, boostTier);
    });
  }

  playCrash(): void {
    this.syntheticBeatPulse = 1;
    void this.withAudio((ctx, sfxDest) => {
      if (this.noiseBuffer) {
        playCrashSfx(ctx, sfxDest, this.noiseBuffer);
      }
    });
  }

  playVictory(): void {
    this.syntheticBeatPulse = 0.85;
    void this.withAudio((ctx, sfxDest) => {
      playVictorySfx(ctx, sfxDest);
    });
  }

  playUiSelect(pitchOffset = 0): void {
    void this.withAudio((ctx, sfxDest) => {
      playUiSelectSfx(ctx, sfxDest, pitchOffset);
    });
  }

  playUiLocked(): void {
    void this.withAudio((ctx, sfxDest) => {
      playUiLockedSfx(ctx, sfxDest);
    });
  }

  /**
   * Returns real-time FFT spectrum & energy metrics from the Web Audio AnalyserNode
   * with smooth envelope decay for responsive 3D graphics & UI bars.
   */
  getVisualMetrics(nowMs: number): AudioVisualMetrics {
    const dt =
      this.lastMetricTimeMs > 0
        ? Math.min(0.1, Math.max(0.001, (nowMs - this.lastMetricTimeMs) / 1000))
        : 0.016;
    this.lastMetricTimeMs = nowMs;

    this.syntheticBeatPulse = Math.max(0, this.syntheticBeatPulse - dt * 4.5);

    let rawBass: number;
    let rawMid: number;
    let rawTreble: number;

    const running = this.ctx !== null && this.ctx.state === 'running' && this.isPlayingTrack;

    if (running && this.analyser) {
      this.analyser.getByteFrequencyData(this.frequencyData);
      const binCount = this.frequencyData.length;

      // Bass: bins 0..7, Mid: bins 8..31, Treble: bins 32..80
      let bassSum = 0;
      for (let i = 0; i < 8 && i < binCount; i += 1) {
        bassSum += this.frequencyData[i] ?? 0;
      }
      let midSum = 0;
      for (let i = 8; i < 32 && i < binCount; i += 1) {
        midSum += this.frequencyData[i] ?? 0;
      }
      let trebleSum = 0;
      for (let i = 32; i < 84 && i < binCount; i += 1) {
        trebleSum += this.frequencyData[i] ?? 0;
      }

      rawBass = Math.min(1, bassSum / (8 * 210));
      rawMid = Math.min(1, midSum / (24 * 175));
      rawTreble = Math.min(1, trebleSum / (52 * 135));

      for (let s = 0; s < SPECTRUM_BINS; s += 1) {
        // Group lower & mid bins logarithmically for visually balanced bars
        const startIdx = Math.floor((s / SPECTRUM_BINS) * 72);
        const endIdx = Math.max(startIdx + 1, Math.floor(((s + 1) / SPECTRUM_BINS) * 72));
        let sum = 0;
        for (let b = startIdx; b < endIdx && b < binCount; b += 1) {
          sum += this.frequencyData[b] ?? 0;
        }
        const val = Math.min(1, sum / ((endIdx - startIdx) * 205));
        const prev = this.spectrumBins[s] ?? 0;
        this.spectrumBins[s] =
          val > prev ? prev + (val - prev) * 0.65 : Math.max(0, prev - dt * 3.8);
      }
    } else {
      // Gentle rhythmic fallback pulse before AudioContext unlocks or when muted
      const beatHz = (this.activeSong.bpm * this.tempoScale) / 60;
      const phase = ((nowMs / 1000) * beatHz) % 1;
      const idlePulse = Math.pow(Math.max(0, 1 - phase * 2.2), 2) * 0.28;
      rawBass = idlePulse;
      rawMid = idlePulse * 0.6;
      rawTreble = idlePulse * 0.35;
      for (let s = 0; s < SPECTRUM_BINS; s += 1) {
        const wave = 0.1 + 0.14 * Math.sin(nowMs * 0.004 + s * 0.35) * (1 - s / SPECTRUM_BINS);
        this.spectrumBins[s] = Math.max(0.03, wave);
      }
    }

    const attack = 1 - Math.exp(-28 * dt);
    const release = 1 - Math.exp(-9 * dt);
    this.smoothBass += (rawBass - this.smoothBass) * (rawBass > this.smoothBass ? attack : release);
    this.smoothMid += (rawMid - this.smoothMid) * (rawMid > this.smoothMid ? attack : release);
    this.smoothTreble +=
      (rawTreble - this.smoothTreble) * (rawTreble > this.smoothTreble ? attack : release);

    const energy = Math.min(
      1,
      this.smoothBass * 0.5 + this.smoothMid * 0.32 + this.smoothTreble * 0.18,
    );
    const beatPulse = Math.max(this.syntheticBeatPulse, Math.min(1, this.smoothBass * 1.15));

    const noteActivity = this.isPlayingTrack
      ? computeSongStepActivity(this.activeSong, this.currentStep, 8)
      : 0.5;
    const volumeFactor = Math.min(1, this.trackVolume / 0.85);
    const liveLoudness = running ? Math.min(1, energy * 1.25) : noteActivity * volumeFactor;
    const densityDrive = noteActivity * (0.45 + 0.55 * volumeFactor);
    const rawIntensity =
      noteActivity <= 0.02 ? 0 : Math.min(1, densityDrive * 0.62 + liveLoudness * 0.38);

    const intensityLerp = 1 - Math.exp(-5.5 * dt);
    this.smoothIntensity += (rawIntensity - this.smoothIntensity) * intensityLerp;

    return {
      bass: this.smoothBass,
      mid: this.smoothMid,
      treble: this.smoothTreble,
      energy,
      beatPulse,
      musicIntensity: this.smoothIntensity,
      spectrum: this.spectrumBins,
      isAudioRunning: running,
    };
  }

  private async withAudio(fn: (ctx: AudioContext, sfxDest: AudioNode) => void): Promise<void> {
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) {
      return;
    }
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return;
      }
    }
    fn(this.ctx, this.sfxGain);
  }

  private ensureContext(): void {
    if (this.ctx || typeof window === 'undefined') {
      return;
    }
    const win = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioCtx = win.AudioContext ?? win.webkitAudioContext;
    if (!AudioCtx) {
      return;
    }

    const ctx = new AudioCtx();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, ctx.currentTime);
    compressor.knee.setValueAtTime(16, ctx.currentTime);
    compressor.ratio.setValueAtTime(6, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.18, ctx.currentTime);

    const trackGain = ctx.createGain();
    const trackFilter = ctx.createBiquadFilter();
    trackFilter.type = 'lowpass';
    trackFilter.frequency.setValueAtTime(18500, ctx.currentTime);
    trackFilter.Q.setValueAtTime(0.8, ctx.currentTime);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;
    this.frequencyData = new Uint8Array(analyser.frequencyBinCount);

    const sfxGain = ctx.createGain();

    trackGain.connect(trackFilter);
    trackFilter.connect(analyser);
    analyser.connect(compressor);
    sfxGain.connect(compressor);
    compressor.connect(ctx.destination);

    this.ctx = ctx;
    this.trackGain = trackGain;
    this.trackFilter = trackFilter;
    this.sfxGain = sfxGain;
    this.analyser = analyser;
    this.noiseBuffer = createNoiseBuffer(ctx, 1);
    this.driveCurve = createDriveCurve(5.5);

    this.resetSongBus();
    this.applyGainLevels();
    this.applyPauseFilter();
  }

  /**
   * Replaces the per-song output and slapback delay bus so switching tracks mid-run
   * cleanly cuts off lookahead-scheduled notes and delay tails from the previous song.
   */
  private resetSongBus(): void {
    if (!this.ctx || !this.trackGain) {
      return;
    }
    const now = this.ctx.currentTime;

    if (this.songOutput) {
      this.songOutput.gain.setValueAtTime(0, now);
      this.songOutput.disconnect();
    }
    if (this.echoSend) {
      this.echoSend.disconnect();
    }
    if (this.echoDelay) {
      this.echoDelay.disconnect();
    }
    if (this.echoFilter) {
      this.echoFilter.disconnect();
    }
    if (this.echoFeedback) {
      this.echoFeedback.disconnect();
    }

    const songOutput = this.ctx.createGain();
    songOutput.gain.setValueAtTime(1, now);
    songOutput.connect(this.trackGain);

    const echoSend = this.ctx.createGain();
    echoSend.gain.setValueAtTime(0.24, now);
    const echoDelay = this.ctx.createDelay(1.0);
    echoDelay.delayTime.setValueAtTime(0.24, now);
    const echoFilter = this.ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.setValueAtTime(2400, now);
    const echoFeedback = this.ctx.createGain();
    echoFeedback.gain.setValueAtTime(0.28, now);

    echoSend.connect(echoDelay);
    echoDelay.connect(echoFilter);
    echoFilter.connect(songOutput);
    echoFilter.connect(echoFeedback);
    echoFeedback.connect(echoDelay);

    this.songOutput = songOutput;
    this.echoSend = echoSend;
    this.echoDelay = echoDelay;
    this.echoFilter = echoFilter;
    this.echoFeedback = echoFeedback;
  }

  private applyGainLevels(): void {
    if (!this.ctx || !this.trackGain || !this.sfxGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const effectiveTrack = this.paused ? this.trackVolume * 0.55 : this.trackVolume;
    this.trackGain.gain.setTargetAtTime(effectiveTrack * 0.72, now, 0.025);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.9, now, 0.02);
  }

  private applyPauseFilter(): void {
    if (!this.ctx || !this.trackFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const cutoff = this.paused ? 850 : 18500;
    this.trackFilter.frequency.setTargetAtTime(cutoff, now, 0.06);
    this.applyGainLevels();
  }

  private startSchedulerLoop(): void {
    if (this.schedulerTimer !== null || typeof window === 'undefined') {
      return;
    }
    this.schedulerTimer = window.setInterval(() => {
      this.scheduleAhead();
    }, LOOKAHEAD_INTERVAL_MS);
  }

  private scheduleAhead(): void {
    if (!this.ctx || !this.isPlayingTrack || this.ctx.state !== 'running') {
      return;
    }
    const now = this.ctx.currentTime;
    // Prevent burst catch-up if tab was backgrounded
    if (this.nextNoteTime < now - 0.15) {
      this.nextNoteTime = now + 0.02;
    }

    while (this.nextNoteTime < now + SCHEDULE_AHEAD_SECONDS) {
      this.scheduleStep(this.currentStep, this.nextNoteTime);
      const effectiveBpm = this.activeSong.bpm * this.tempoScale;
      const secondsPerSixteenth = 60 / effectiveBpm / 4;
      this.nextNoteTime += secondsPerSixteenth;
      this.currentStep = (this.currentStep + 1) % this.activeSong.length;
    }
  }

  private scheduleStep(step: number, time: number): void {
    if (!this.ctx || !this.songOutput) {
      return;
    }
    const song = this.activeSong;
    const effectiveBpm = song.bpm * this.tempoScale;
    const stepDuration = 60 / effectiveBpm / 4;
    const filterOpen = song.filterOpen[step] ?? 1.0;

    if ((song.kick[step] ?? 0) > 0) {
      this.triggerKick(time, song.mood);
      if (this.trackVolume > 0.02) {
        this.syntheticBeatPulse = Math.max(this.syntheticBeatPulse, 0.75);
      }
    }
    if ((song.snare[step] ?? 0) > 0) {
      this.triggerSnare(time, song.mood);
    }
    const hatType = song.hat[step] ?? 0;
    if (hatType > 0) {
      this.triggerHat(time, hatType === 2);
    }

    const bassMidi = song.bass[step] ?? null;
    if (bassMidi !== null) {
      const fxMode = song.bassFx[step] ?? 'punch';
      this.triggerBass(
        time,
        midiToFreq(bassMidi),
        stepDuration * 0.92,
        song.bassWave,
        fxMode,
        filterOpen,
        effectiveBpm,
      );
    }

    const arpMidi = song.arp[step] ?? null;
    if (arpMidi !== null) {
      this.triggerArp(time, midiToFreq(arpMidi), stepDuration * 0.85, song.arpWave, filterOpen);
    }

    const leadMidi = song.lead[step] ?? null;
    if (leadMidi !== null) {
      this.triggerLead(
        time,
        midiToFreq(leadMidi),
        stepDuration * 1.45,
        song.leadWave,
        filterOpen,
        song.mood,
      );
    }

    const harmonyMidi = song.harmony[step] ?? null;
    if (harmonyMidi !== null) {
      this.triggerHarmony(time, midiToFreq(harmonyMidi), stepDuration * 1.35, filterOpen);
    }
  }

  private triggerKick(time: number, mood: SongMood): void {
    if (!this.ctx || !this.songOutput) return;
    const profile = MOOD_SYNTH_PROFILES[mood];
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = profile.kickWave;
    osc.frequency.setValueAtTime(profile.kickStartHz, time);
    osc.frequency.exponentialRampToValueAtTime(profile.kickEndHz, time + profile.kickSweepDur);

    gain.gain.setValueAtTime(profile.kickGain, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);

    osc.connect(gain);
    gain.connect(this.songOutput);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  private triggerSnare(time: number, mood: SongMood): void {
    if (!this.ctx || !this.songOutput || !this.noiseBuffer) return;
    const profile = MOOD_SYNTH_PROFILES[mood];
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(profile.snareFilterHz, time);
    filter.Q.setValueAtTime(profile.snareQ, time);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(profile.snareNoiseGain, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.songOutput);
    noise.start(time);
    noise.stop(time + 0.12);

    const body = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    body.type = profile.snareBodyWave;
    body.frequency.setValueAtTime(profile.snareBodyStartHz, time);
    body.frequency.exponentialRampToValueAtTime(profile.snareBodyEndHz, time + 0.06);
    bodyGain.gain.setValueAtTime(profile.snareBodyGain, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.075);
    body.connect(bodyGain);
    bodyGain.connect(this.songOutput);
    body.start(time);
    body.stop(time + 0.08);
  }

  private triggerHat(time: number, open: boolean): void {
    if (!this.ctx || !this.songOutput || !this.noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7600, time);

    const gain = this.ctx.createGain();
    const dur = open ? 0.095 : 0.032;
    gain.gain.setValueAtTime(open ? 0.11 : 0.085, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(this.songOutput);
    noise.start(time);
    noise.stop(time + dur + 0.01);
  }

  private triggerBass(
    time: number,
    freq: number,
    dur: number,
    wave: OscType,
    fxMode: BassFxMode,
    filterOpen: number,
    bpm: number,
  ): void {
    if (!this.ctx || !this.songOutput) return;

    const prevFreq = this.lastBassFreq ?? freq * 0.78;
    this.lastBassFreq = freq;

    if (fxMode === 'subDrop') {
      // Deep 808/chip sub-bass pitch drop decaying dramatically into breaks/silence
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      const dropDur = Math.max(0.42, dur * 3.4);
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(freq * 1.9, time);
      subOsc.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.48), time + dropDur);

      subGain.gain.setValueAtTime(0.001, time);
      subGain.gain.linearRampToValueAtTime(0.38, time + 0.012);
      subGain.gain.exponentialRampToValueAtTime(0.001, time + dropDur);

      subOsc.connect(subGain);
      subGain.connect(this.songOutput);
      subOsc.start(time);
      subOsc.stop(time + dropDur + 0.02);
      return;
    }

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = wave;
    if (fxMode === 'glide') {
      osc.frequency.setValueAtTime(Math.max(25, prevFreq), time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + Math.min(0.085, dur * 0.65));
    } else {
      osc.frequency.setValueAtTime(freq, time);
    }

    // Sub-octave sine reinforcement for full bottom end on drops & punches
    if (fxMode === 'punch' || fxMode === 'reese' || fxMode === 'wobble') {
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(Math.max(28, freq * 0.5), time);
      subGain.gain.setValueAtTime(0.16, time);
      subGain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      subOsc.connect(subGain);
      subGain.connect(this.songOutput);
      subOsc.start(time);
      subOsc.stop(time + dur + 0.015);
    }

    // Reese dual-detuned oscillator layer for wide drops & choruses
    if (fxMode === 'reese') {
      const detuneOsc = this.ctx.createOscillator();
      detuneOsc.type = 'sawtooth';
      detuneOsc.frequency.setValueAtTime(freq, time);
      detuneOsc.detune.setValueAtTime(16, time);
      osc.detune.setValueAtTime(-16, time);
      detuneOsc.connect(filter);
      detuneOsc.start(time);
      detuneOsc.stop(time + dur + 0.015);
    }

    filter.type = 'lowpass';
    const openScale = 0.35 + filterOpen * 0.65;

    if (fxMode === 'acid') {
      filter.Q.setValueAtTime(8.5, time);
      filter.frequency.setValueAtTime(freq * (3.2 + 5.6 * filterOpen), time);
      filter.frequency.exponentialRampToValueAtTime(Math.max(95, freq * 1.18), time + dur);
    } else if (fxMode === 'wobble') {
      // BPM-synced 8th-note wobble LFO modulating the resonant filter
      filter.Q.setValueAtTime(5.8, time);
      const baseCut = Math.max(140, freq * (2.8 * openScale));
      filter.frequency.setValueAtTime(baseCut, time);
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime((bpm / 60) * 2, time);
      lfoGain.gain.setValueAtTime(baseCut * 0.72, time);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(time);
      lfo.stop(time + dur + 0.015);
    } else {
      filter.Q.setValueAtTime(fxMode === 'reese' ? 4.2 : 3.2, time);
      filter.frequency.setValueAtTime(freq * (2.2 + 3.4 * openScale), time);
      filter.frequency.exponentialRampToValueAtTime(Math.max(110, freq * 1.35), time + dur);
    }

    const peakGain = fxMode === 'reese' ? 0.2 : fxMode === 'acid' ? 0.22 : 0.24;
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    if ((fxMode === 'acid' || fxMode === 'reese') && this.driveCurve) {
      const shaper = this.ctx.createWaveShaper();
      shaper.curve = this.driveCurve;
      filter.connect(shaper);
      shaper.connect(gain);
    } else {
      filter.connect(gain);
    }
    gain.connect(this.songOutput);
    osc.start(time);
    osc.stop(time + dur + 0.015);
  }

  private triggerArp(
    time: number,
    freq: number,
    dur: number,
    wave: OscType,
    filterOpen: number,
  ): void {
    if (!this.ctx || !this.songOutput) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650 + filterOpen * 8500, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.1, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.songOutput);
    if (this.echoSend) {
      gain.connect(this.echoSend);
    }
    osc.start(time);
    osc.stop(time + dur + 0.01);
  }

  private triggerLead(
    time: number,
    freq: number,
    dur: number,
    wave: OscType,
    filterOpen: number,
    mood: SongMood,
  ): void {
    if (!this.ctx || !this.songOutput) return;
    const profile = MOOD_SYNTH_PROFILES[mood];
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    oscA.type = wave;
    oscA.frequency.setValueAtTime(freq, time);
    oscB.type = profile.leadLayerWave;
    oscB.frequency.setValueAtTime(freq, time);
    oscB.detune.setValueAtTime(profile.leadDetuneCents, time);

    filter.type = 'lowpass';
    const cutoff = profile.leadBaseCutoffHz + filterOpen * profile.leadCutoffRangeHz;
    filter.frequency.setValueAtTime(cutoff, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.12, time + 0.01);
    gain.gain.setValueAtTime(0.098, time + dur * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.songOutput);
    if (this.echoSend) {
      gain.connect(this.echoSend);
    }

    oscA.start(time);
    oscB.start(time);
    oscA.stop(time + dur + 0.015);
    oscB.stop(time + dur + 0.015);
  }

  private triggerHarmony(time: number, freq: number, dur: number, filterOpen: number): void {
    if (!this.ctx || !this.songOutput) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800 + filterOpen * 7500, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.065, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.songOutput);
    if (this.echoSend) {
      gain.connect(this.echoSend);
    }

    osc.start(time);
    osc.stop(time + dur + 0.015);
  }
}
