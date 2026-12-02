import type { AudioVisualMetrics } from '../audio/audioEngine.ts';
import { DIFFICULTIES, getDifficultyById, type DifficultyId } from '../config/difficulties.ts';
import { getLevelById, LEVELS } from '../config/levels.ts';
import type { PersistentProgress } from '../state/storage.ts';
import { byId, setOverlayVisible } from './domElements.ts';
import { getLetterClearVisualState } from './letterEffects.ts';

export interface StartScreenCallbacks {
  onSelectLevel(levelId: number): void;
  onLockedLevelAttempt(levelId: number): void;
  onSelectDifficulty(difficultyId: DifficultyId): void;
  onVolumeChange(trackVolume: number, sfxVolume: number): void;
  onStartGame(): void;
}

export class StartScreenUI {
  private readonly root = byId('start-screen', HTMLElement);
  private readonly wordmarkContainer = byId('wordmark-selector', HTMLElement);
  private readonly levelBadge = byId('level-badge', HTMLElement);
  private readonly levelName = byId('level-name', HTMLElement);
  private readonly levelStats = byId('level-stats', HTMLElement);
  private readonly spectrumStrip = byId('start-spectrum', HTMLElement);
  private readonly difficultyGroup = byId('difficulty-group', HTMLElement);
  private readonly difficultyDesc = byId('difficulty-desc', HTMLElement);
  private readonly trackVolInput = byId('start-track-vol', HTMLInputElement);
  private readonly trackVolVal = byId('start-track-vol-val', HTMLElement);
  private readonly sfxVolInput = byId('start-sfx-vol', HTMLInputElement);
  private readonly sfxVolVal = byId('start-sfx-vol-val', HTMLElement);
  private readonly playBtn = byId('play-btn', HTMLButtonElement);

  private readonly letterButtons = new Map<number, HTMLButtonElement>();
  private readonly diffButtons = new Map<DifficultyId, HTMLButtonElement>();
  private readonly spectrumBars: HTMLDivElement[] = [];
  private readonly callbacks: StartScreenCallbacks;

  constructor(callbacks: StartScreenCallbacks) {
    this.callbacks = callbacks;
    this.buildWordmark();
    this.buildDifficultyButtons();
    this.buildSpectrumBars();
    this.bindEvents();
  }

  setVisible(visible: boolean): void {
    setOverlayVisible(this.root, visible);
  }

  sync(progress: PersistentProgress): void {
    const selectedLevel = getLevelById(progress.selectedLevel);
    const difficulty = getDifficultyById(progress.selectedDifficulty);

    // Update interactive "ReactX" wordmark letters
    for (const level of LEVELS) {
      const btn = this.letterButtons.get(level.id);
      if (!btn) continue;

      const unlocked = level.id <= progress.unlockedLevel;
      const selected = level.id === progress.selectedLevel;
      const visualState = getLetterClearVisualState(progress, level, unlocked);

      btn.style.setProperty('--letter-color', visualState.accentColor);
      btn.classList.toggle('letter-btn--unlocked', unlocked);
      btn.classList.toggle('letter-btn--locked', !unlocked);
      btn.classList.toggle('letter-btn--selected', selected);
      btn.classList.toggle('letter-btn--cleared-normal', visualState.hasNormalGlow);
      btn.classList.toggle('letter-btn--cleared-hard', visualState.hasHardMotion);
      btn.classList.toggle('letter-btn--easter-egg', visualState.hasBlackEasterEggAccent);
      btn.setAttribute('aria-checked', selected ? 'true' : 'false');
      btn.setAttribute('aria-disabled', unlocked ? 'false' : 'true');

      const lockTag = btn.querySelector<HTMLElement>('.letter-btn__lock');
      if (lockTag) {
        lockTag.hidden = unlocked;
      }

      const clearedDots = btn.querySelector<HTMLElement>('.letter-btn__cleared');
      if (clearedDots) {
        const cleared = progress.clearedByLevel[level.id] ?? [];
        clearedDots.innerHTML = '';
        for (const diffId of cleared) {
          const dot = document.createElement('span');
          dot.className = 'clear-dot';
          const isEasterEggDot = diffId === 'hard' && visualState.hasBlackEasterEggAccent;
          dot.title = isEasterEggDot ? 'Cleared on hard (Easter Egg)' : `Cleared on ${diffId}`;
          clearedDots.appendChild(dot);
        }
      }
    }

    const initialVel = Math.round(selectedLevel.baseVelocity * difficulty.velocityMultiplier);
    this.levelBadge.textContent = `LVL 0${selectedLevel.id}`;
    this.levelName.textContent = selectedLevel.name;
    this.levelStats.textContent = `${initialVel} u/s · ${selectedLevel.bpm} BPM`;

    for (const diff of DIFFICULTIES) {
      const btn = this.diffButtons.get(diff.id);
      if (!btn) continue;
      const active = diff.id === progress.selectedDifficulty;
      btn.classList.toggle('diff-btn--active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    }
    this.difficultyDesc.textContent = difficulty.description;

    const trackPct = Math.round(progress.trackVolume * 100);
    const sfxPct = Math.round(progress.sfxVolume * 100);
    this.trackVolInput.value = String(trackPct);
    this.trackVolVal.textContent = `${trackPct}%`;
    this.sfxVolInput.value = String(sfxPct);
    this.sfxVolVal.textContent = `${sfxPct}%`;
  }

  updateAudioVisuals(metrics: AudioVisualMetrics): void {
    const count = this.spectrumBars.length;
    for (let i = 0; i < count; i += 1) {
      const bar = this.spectrumBars[i];
      if (!bar) continue;
      const specIdx = Math.min(
        metrics.spectrum.length - 1,
        Math.floor((i / count) * metrics.spectrum.length),
      );
      const val = metrics.spectrum[specIdx] ?? 0;
      const scale = 0.12 + val * 0.88;
      bar.style.transform = `scaleY(${scale.toFixed(3)})`;
    }
  }

  private buildWordmark(): void {
    for (const level of LEVELS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'letter-btn';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-label', `Level ${level.id}: ${level.letter} - ${level.name}`);
      btn.style.setProperty('--letter-color', level.accentHex);
      btn.style.setProperty('--letter-index', String(level.id - 1));

      const indexSpan = document.createElement('span');
      indexSpan.className = 'letter-btn__index';
      indexSpan.textContent = `0${level.id}`;

      const glyphSpan = document.createElement('span');
      glyphSpan.className = 'letter-btn__glyph';
      glyphSpan.textContent = level.letter;

      const lockSpan = document.createElement('span');
      lockSpan.className = 'letter-btn__lock';
      lockSpan.textContent = 'LOCKED';

      const clearedDiv = document.createElement('div');
      clearedDiv.className = 'letter-btn__cleared';

      btn.append(indexSpan, glyphSpan, lockSpan, clearedDiv);
      btn.addEventListener('click', () => {
        if (btn.classList.contains('letter-btn--locked')) {
          btn.classList.remove('letter-btn--shake');
          btn.getBoundingClientRect();
          btn.classList.add('letter-btn--shake');
          this.callbacks.onLockedLevelAttempt(level.id);
          return;
        }
        this.callbacks.onSelectLevel(level.id);
      });

      this.letterButtons.set(level.id, btn);
      this.wordmarkContainer.appendChild(btn);
    }
  }

  private buildDifficultyButtons(): void {
    for (const diff of DIFFICULTIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'diff-btn';
      btn.setAttribute('role', 'radio');

      const labelSpan = document.createElement('span');
      labelSpan.textContent = diff.label;

      const timeSpan = document.createElement('span');
      timeSpan.className = 'diff-btn__time';
      timeSpan.textContent = `${diff.durationSeconds}s`;

      btn.append(labelSpan, timeSpan);
      btn.addEventListener('click', () => {
        this.callbacks.onSelectDifficulty(diff.id);
      });

      this.diffButtons.set(diff.id, btn);
      this.difficultyGroup.appendChild(btn);
    }
  }

  private buildSpectrumBars(): void {
    const barCount = 28;
    for (let i = 0; i < barCount; i += 1) {
      const bar = document.createElement('div');
      bar.className = 'spectrum-bar';
      this.spectrumBars.push(bar);
      this.spectrumStrip.appendChild(bar);
    }
  }

  private bindEvents(): void {
    const handleSlider = (): void => {
      const track = Number(this.trackVolInput.value) / 100;
      const sfx = Number(this.sfxVolInput.value) / 100;
      this.trackVolVal.textContent = `${this.trackVolInput.value}%`;
      this.sfxVolVal.textContent = `${this.sfxVolInput.value}%`;
      this.callbacks.onVolumeChange(track, sfx);
    };

    this.trackVolInput.addEventListener('input', handleSlider);
    this.sfxVolInput.addEventListener('input', handleSlider);
    this.playBtn.addEventListener('click', () => {
      this.callbacks.onStartGame();
    });
  }
}
