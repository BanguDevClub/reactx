import { AudioEngine } from './audio/audioEngine.ts';
import { HIDDEN_DARK_SONG, HIDDEN_DARK_SONG_ID } from './audio/songs.ts';
import { EASTER_EGG_SECONDARY_HEX } from './config/constants.ts';
import { type DifficultyId } from './config/difficulties.ts';
import { createBlackAccentLevel, getLevelById, type LevelConfig, LEVELS } from './config/levels.ts';
import { DarkEasterEggTracker } from './game/easterEgg.ts';
import { GameSimulation, type SimulationInputState } from './game/simulation.ts';
import { SceneRenderer } from './render/sceneRenderer.ts';
import type { GameScreenState } from './state/gameState.ts';
import {
  loadProgress,
  type PersistentProgress,
  recordLevelVictory,
  saveProgress,
} from './state/storage.ts';
import { byId } from './ui/domElements.ts';
import { EndOverlayUI } from './ui/endOverlay.ts';
import { HudUI } from './ui/hud.ts';
import { PauseMenuUI } from './ui/pauseMenu.ts';
import { StartScreenUI } from './ui/startScreen.ts';

export class ReactXApp {
  private readonly audio = new AudioEngine();
  private readonly renderer: SceneRenderer;

  private readonly startScreen: StartScreenUI;
  private readonly pauseMenu: PauseMenuUI;
  private readonly hud: HudUI;
  private readonly endOverlay: EndOverlayUI;

  private progress: PersistentProgress;
  private screen: GameScreenState = 'start';
  private sim: GameSimulation | null = null;
  private readonly easterEggTracker = new DarkEasterEggTracker();

  private readonly inputState: SimulationInputState = {
    leftHeld: false,
    rightHeld: false,
  };

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private lastSfxPreviewMs = 0;

  constructor() {
    this.progress = loadProgress();
    this.audio.setVolumes(this.progress.trackVolume, this.progress.sfxVolume);

    const canvasRoot = byId('canvas-root', HTMLElement);
    this.renderer = new SceneRenderer(canvasRoot);

    this.startScreen = new StartScreenUI({
      onSelectLevel: (levelId) => {
        this.selectLevel(levelId);
      },
      onLockedLevelAttempt: () => {
        void this.ensureAudioStarted();
        this.audio.playUiLocked();
      },
      onSelectDifficulty: (difficultyId) => {
        this.selectDifficulty(difficultyId);
      },
      onVolumeChange: (track, sfx) => {
        this.updateVolumes(track, sfx);
      },
      onStartGame: () => {
        this.startRun();
      },
    });

    this.pauseMenu = new PauseMenuUI({
      onResume: () => {
        this.resumeRun();
      },
      onRestart: () => {
        this.startRun();
      },
      onReturnToStart: () => {
        this.returnToStartScreen();
      },
      onVolumeChange: (track, sfx) => {
        this.updateVolumes(track, sfx);
      },
    });

    this.hud = new HudUI({
      onPauseClick: () => {
        if (this.screen === 'playing') {
          this.pauseRun();
        }
      },
      onTouchDirection: (dir, pressed) => {
        if (this.screen !== 'playing' || !this.sim) {
          return;
        }
        if (dir < 0) {
          this.inputState.leftHeld = pressed;
        } else {
          this.inputState.rightHeld = pressed;
        }
        if (pressed) {
          if (this.sim.nudgeLane(dir)) {
            this.audio.playLaneChange(dir);
          }
        } else {
          this.sim.releaseHoldDirection(dir);
        }
      },
    });

    this.endOverlay = new EndOverlayUI({
      onPrimaryAction: () => {
        if (this.screen === 'victory' && this.progress.selectedLevel < LEVELS.length) {
          this.progress = {
            ...this.progress,
            selectedLevel: Math.min(this.progress.unlockedLevel, this.progress.selectedLevel + 1),
          };
          saveProgress(this.progress);
          this.applyActiveLevelTheme();
        }
        this.startRun();
      },
      onSecondaryAction: () => {
        this.startRun();
      },
      onReturnToStart: () => {
        this.returnToStartScreen();
      },
    });

    this.applyActiveLevelTheme();
    this.startScreen.sync(this.progress);
    this.bindGlobalListeners();
    this.renderer.render(0.016, null, this.audio.getVisualMetrics(performance.now()), false);
    this.startLoop();
  }

  private getActiveSongId(): number {
    return this.easterEggTracker.triggered ? HIDDEN_DARK_SONG_ID : this.progress.selectedLevel;
  }

  private async ensureAudioStarted(): Promise<void> {
    await this.audio.unlock();
    this.audio.startSong(this.getActiveSongId());
  }

  private applyActiveLevelTheme(): void {
    const level = getLevelById(this.progress.selectedLevel);
    this.applyLevelTheme(level, false);
  }

  private applyLevelTheme(level: LevelConfig, isBlackTheme: boolean): void {
    const rootEl = document.documentElement;
    if (isBlackTheme) {
      rootEl.dataset.theme = 'black';
    } else {
      delete rootEl.dataset.theme;
    }
    rootEl.style.setProperty('--level-accent', level.accentHex);
    rootEl.style.setProperty('--level-secondary', level.secondaryHex);
    rootEl.style.setProperty('--level-bg', level.bgTintHex);
    this.renderer.applyLevelTheme(level);
  }

  private activateDarkEasterEgg(): void {
    if (!this.sim) {
      return;
    }
    this.progress = {
      ...this.progress,
      trackVolume: 1,
      sfxVolume: 1,
    };
    saveProgress(this.progress);
    this.audio.setVolumes(1, 1);
    this.startScreen.sync(this.progress);
    void this.audio.unlock();
    this.audio.startHiddenDarkSong();

    this.applyLevelTheme(createBlackAccentLevel(this.sim.level), true);
    this.hud.activateHiddenTrack(HIDDEN_DARK_SONG, this.sim.difficulty.label);
    this.renderer.triggerImpactShake(0.85);
  }

  private selectLevel(levelId: number): void {
    if (levelId > this.progress.unlockedLevel) {
      return;
    }
    this.progress = {
      ...this.progress,
      selectedLevel: levelId,
    };
    saveProgress(this.progress);
    this.applyActiveLevelTheme();
    this.startScreen.sync(this.progress);
    void this.ensureAudioStarted();
    this.audio.startSong(levelId);
    this.audio.playUiSelect(levelId - 1);
  }

  private selectDifficulty(difficultyId: DifficultyId): void {
    this.progress = {
      ...this.progress,
      selectedDifficulty: difficultyId,
    };
    saveProgress(this.progress);
    this.startScreen.sync(this.progress);
    void this.ensureAudioStarted();
    this.audio.playUiSelect(1);
  }

  private updateVolumes(trackVolume: number, sfxVolume: number): void {
    const sfxChanged = Math.abs(sfxVolume - this.progress.sfxVolume) > 0.005;
    this.progress = {
      ...this.progress,
      trackVolume,
      sfxVolume,
    };
    saveProgress(this.progress);
    this.audio.setVolumes(trackVolume, sfxVolume);
    this.startScreen.sync(this.progress);

    void this.ensureAudioStarted();
    const now = performance.now();
    if (sfxChanged && now - this.lastSfxPreviewMs > 130) {
      this.lastSfxPreviewMs = now;
      this.audio.playUiSelect(2);
    }
  }

  private startRun(): void {
    this.easterEggTracker.reset();
    void this.ensureAudioStarted();
    this.clearInputState();

    this.sim = new GameSimulation(this.progress.selectedLevel, this.progress.selectedDifficulty);
    this.screen = 'playing';

    this.applyActiveLevelTheme();
    this.renderer.resetForRun();
    this.audio.setPaused(false);
    this.audio.setTempoScale(1);
    this.audio.startSong(this.progress.selectedLevel);

    this.startScreen.setVisible(false);
    this.pauseMenu.setVisible(false);
    this.endOverlay.setVisible(false);
    this.hud.configureRun(this.sim);
    this.hud.setVisible(true);
  }

  private pauseRun(): void {
    if (this.screen !== 'playing' || !this.sim) {
      return;
    }
    this.clearInputState();
    this.screen = 'paused';
    this.audio.setPaused(true);
    this.pauseMenu.sync(
      this.sim.level.letter,
      this.sim.difficulty.label,
      this.sim.elapsedSeconds,
      this.progress.trackVolume,
      this.progress.sfxVolume,
    );
    this.pauseMenu.setVisible(true);
  }

  private resumeRun(): void {
    if (this.screen !== 'paused') {
      return;
    }
    this.clearInputState();
    this.screen = 'playing';
    this.audio.setPaused(false);
    this.pauseMenu.setVisible(false);
  }

  private returnToStartScreen(): void {
    this.clearInputState();
    this.easterEggTracker.reset();
    this.sim = null;
    this.screen = 'start';

    this.applyActiveLevelTheme();
    this.audio.setPaused(false);
    this.audio.setTempoScale(1);
    this.audio.startSong(this.progress.selectedLevel);

    this.renderer.resetForRun();
    this.hud.setVisible(false);
    this.pauseMenu.setVisible(false);
    this.endOverlay.setVisible(false);
    this.startScreen.sync(this.progress);
    this.startScreen.setVisible(true);
  }

  private clearInputState(): void {
    this.inputState.leftHeld = false;
    this.inputState.rightHeld = false;
  }

  private bindGlobalListeners(): void {
    const unlockOnce = (): void => {
      void this.ensureAudioStarted();
    };
    window.addEventListener('pointerdown', unlockOnce, { capture: true, once: true });

    window.addEventListener('keydown', (e) => {
      void this.ensureAudioStarted();
      this.handleKeyDown(e);
    });
    window.addEventListener('keyup', (e) => {
      this.handleKeyUp(e);
    });

    window.addEventListener('resize', () => {
      this.renderer.resize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('blur', () => {
      this.clearInputState();
      if (this.screen === 'playing') {
        this.pauseRun();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.screen === 'playing') {
        this.clearInputState();
        this.pauseRun();
      }
    });
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.code === 'Escape') {
      e.preventDefault();
      if (this.screen === 'playing') {
        this.pauseRun();
      } else if (this.screen === 'paused') {
        this.resumeRun();
      } else if (this.screen === 'gameover' || this.screen === 'victory') {
        this.returnToStartScreen();
      }
      return;
    }

    if (this.screen === 'playing' && this.sim) {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        if (!e.repeat) {
          this.inputState.leftHeld = true;
          if (this.sim.nudgeLane(-1)) {
            this.audio.playLaneChange(-1);
          }
        }
        return;
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        if (!e.repeat) {
          this.inputState.rightHeld = true;
          if (this.sim.nudgeLane(1)) {
            this.audio.playLaneChange(1);
          }
        }
        return;
      }
    }

    if (e.code === 'KeyR' && (this.screen === 'paused' || this.screen === 'gameover')) {
      e.preventDefault();
      this.startRun();
      return;
    }

    const targetEl = e.target;
    const isInteractiveElement =
      targetEl instanceof HTMLButtonElement ||
      targetEl instanceof HTMLAnchorElement ||
      targetEl instanceof HTMLInputElement;

    if ((e.code === 'Enter' || e.code === 'Space') && !isInteractiveElement) {
      if (this.screen === 'start') {
        e.preventDefault();
        this.startRun();
      } else if (this.screen === 'gameover') {
        e.preventDefault();
        this.startRun();
      } else if (this.screen === 'victory') {
        e.preventDefault();
        if (this.progress.selectedLevel < LEVELS.length) {
          this.progress = {
            ...this.progress,
            selectedLevel: Math.min(this.progress.unlockedLevel, this.progress.selectedLevel + 1),
          };
          saveProgress(this.progress);
          this.applyActiveLevelTheme();
        }
        this.startRun();
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.inputState.leftHeld = false;
      this.sim?.releaseHoldDirection(-1);
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.inputState.rightHeld = false;
      this.sim?.releaseHoldDirection(1);
    }
  }

  private startLoop(): void {
    this.lastFrameMs = performance.now();
    const tick = (nowMs: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;

      const metrics = this.audio.getVisualMetrics(nowMs);
      document.documentElement.style.setProperty('--beat-pulse', metrics.beatPulse.toFixed(3));
      document.documentElement.style.setProperty('--audio-energy', metrics.energy.toFixed(3));

      if (this.screen === 'playing' && this.sim) {
        const events = this.sim.step(dt, this.inputState, metrics.musicIntensity);

        if (
          this.sim.status === 'running' &&
          this.easterEggTracker.update(
            dt,
            this.sim.difficulty.id,
            this.progress.trackVolume,
            this.sim.status,
          )
        ) {
          this.activateDarkEasterEgg();
        }

        if (events.laneChanged && events.laneDirection !== 0) {
          this.audio.playLaneChange(events.laneDirection);
        }

        if (events.speedBoostTriggered) {
          this.audio.playSpeedBoost(events.newBoostTier);
          this.audio.setTempoScale(1 + Math.min(0.16, events.newBoostTier * 0.045));
          this.renderer.triggerImpactShake(0.45);
        }

        if (events.crashed) {
          this.screen = 'gameover';
          this.clearInputState();
          this.audio.playCrash();
          this.audio.setPaused(true);
          const crashAccent = this.easterEggTracker.triggered
            ? EASTER_EGG_SECONDARY_HEX
            : this.sim.level.accentHex;
          this.renderer.triggerShipCrash(this.sim.shipWorldX, crashAccent);
          this.hud.setVisible(false);
          this.endOverlay.showCrash(this.sim);
        } else if (events.victory) {
          this.screen = 'victory';
          this.clearInputState();
          this.audio.playVictory();
          const { updated, newlyUnlockedLevel } = recordLevelVictory(
            this.progress,
            this.sim.level.id,
            this.sim.difficulty.id,
            this.easterEggTracker.triggered,
          );
          this.progress = updated;
          saveProgress(this.progress);
          this.startScreen.sync(this.progress);
          this.hud.setVisible(false);
          this.endOverlay.showVictory(
            this.sim,
            newlyUnlockedLevel,
            this.sim.level.id < LEVELS.length,
            this.easterEggTracker.triggered,
          );
        } else {
          this.hud.update(this.sim, metrics);
        }
      } else if (this.screen === 'start') {
        this.startScreen.updateAudioVisuals(metrics);
      }

      const isPaused = this.screen === 'paused';
      this.renderer.render(dt, this.sim, metrics, isPaused);

      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  dispose(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.stopSong();
    this.renderer.dispose();
  }
}
