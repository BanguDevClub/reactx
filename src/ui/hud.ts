import type { AudioVisualMetrics } from '../audio/audioEngine.ts';
import type { SongPattern } from '../audio/songs.ts';
import { SPEED_BOOST_INTERVAL_SECONDS } from '../config/constants.ts';
import type { GameSimulation } from '../game/simulation.ts';
import { byId } from './domElements.ts';

export interface HudCallbacks {
  onPauseClick(): void;
  onTouchDirection(direction: -1 | 1, pressed: boolean): void;
}

export class HudUI {
  private readonly root = byId('hud', HTMLElement);
  private readonly letter = byId('hud-letter', HTMLElement);
  private readonly levelName = byId('hud-level-name', HTMLElement);
  private readonly diffLabel = byId('hud-diff-label', HTMLElement);
  private readonly spectrumWrap = byId('hud-spectrum', HTMLElement);
  private readonly elapsedEl = byId('hud-elapsed', HTMLElement);
  private readonly targetEl = byId('hud-target', HTMLElement);
  private readonly progressFill = byId('hud-progress-fill', HTMLElement);
  private readonly boostMarkers = byId('hud-boost-markers', HTMLElement);
  private readonly velocityEl = byId('hud-velocity', HTMLElement);
  private readonly boostEl = byId('hud-boost', HTMLElement);
  private readonly laneEl = byId('hud-lane', HTMLElement);
  private readonly pauseBtn = byId('hud-pause-btn', HTMLButtonElement);
  private readonly boostBanner = byId('boost-banner', HTMLElement);
  private readonly boostBannerSub = byId('boost-banner-sub', HTMLElement);
  private readonly touchLeft = byId('touch-left', HTMLButtonElement);
  private readonly touchRight = byId('touch-right', HTMLButtonElement);

  private readonly eqBars: HTMLDivElement[] = [];
  private readonly callbacks: HudCallbacks;

  constructor(callbacks: HudCallbacks) {
    this.callbacks = callbacks;
    for (let i = 0; i < 8; i += 1) {
      const bar = document.createElement('div');
      bar.className = 'hud-eq-bar';
      this.eqBars.push(bar);
      this.spectrumWrap.appendChild(bar);
    }

    this.pauseBtn.addEventListener('click', () => {
      this.callbacks.onPauseClick();
    });

    this.bindTouchZone(this.touchLeft, -1);
    this.bindTouchZone(this.touchRight, 1);
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hud--visible', visible);
    this.root.setAttribute('aria-hidden', visible ? 'false' : 'true');
  }

  configureRun(sim: GameSimulation): void {
    this.letter.textContent = sim.level.letter;
    this.levelName.textContent = sim.level.name;
    this.diffLabel.textContent = `${sim.difficulty.label.toUpperCase()} · ${sim.level.bpm} BPM`;
    this.targetEl.textContent = `/ ${sim.targetDurationSeconds.toFixed(1)}s`;

    // Render 30s speed boost milestone ticks along progress track
    this.boostMarkers.innerHTML = '';
    for (
      let sec = SPEED_BOOST_INTERVAL_SECONDS;
      sec < sim.targetDurationSeconds;
      sec += SPEED_BOOST_INTERVAL_SECONDS
    ) {
      const tick = document.createElement('span');
      tick.className = 'progress-tick';
      tick.style.left = `${(sec / sim.targetDurationSeconds) * 100}%`;
      this.boostMarkers.appendChild(tick);
    }
  }

  activateHiddenTrack(song: SongPattern, difficultyLabel: string): void {
    this.levelName.textContent = song.title.replace(/^XX \/\/\s*/, '');
    this.diffLabel.textContent = `${difficultyLabel.toUpperCase()} · ${song.bpm} BPM`;
  }

  update(sim: GameSimulation, metrics: AudioVisualMetrics): void {
    this.elapsedEl.textContent = `${sim.elapsedSeconds.toFixed(1)}s`;
    this.progressFill.style.width = `${(sim.progressRatio * 100).toFixed(2)}%`;
    this.velocityEl.textContent = `${Math.round(sim.currentVelocity)} u/s`;

    const initialVel = sim.level.baseVelocity * sim.difficulty.velocityMultiplier;
    const mult = sim.currentVelocity / initialVel;
    this.boostEl.textContent = `x${mult.toFixed(2)}`;
    this.laneEl.textContent = String(sim.targetLane);

    const bannerVisible = sim.boostFlashTimer > 0.05;
    this.boostBanner.classList.toggle('boost-banner--visible', bannerVisible);
    if (bannerVisible) {
      this.boostBannerSub.textContent = `TIER ${sim.boostTier} · ${Math.round(sim.currentVelocity)} u/s`;
    }

    for (let i = 0; i < this.eqBars.length; i += 1) {
      const bar = this.eqBars[i];
      if (!bar) continue;
      const idx = Math.min(metrics.spectrum.length - 1, i * 3);
      const val = metrics.spectrum[idx] ?? 0;
      bar.style.transform = `scaleY(${(0.18 + val * 0.82).toFixed(3)})`;
    }
  }

  private bindTouchZone(el: HTMLButtonElement, direction: -1 | 1): void {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onTouchDirection(direction, true);
    });
    const release = (): void => {
      this.callbacks.onTouchDirection(direction, false);
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
  }
}
