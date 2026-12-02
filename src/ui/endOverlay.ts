import { getLevelById } from '../config/levels.ts';
import type { GameSimulation } from '../game/simulation.ts';
import { byId, setOverlayVisible } from './domElements.ts';

export interface EndOverlayCallbacks {
  onPrimaryAction(): void; // Retry on crash, or Next Level / Play Again on victory
  onSecondaryAction(): void; // Play Again on victory
  onReturnToStart(): void;
}

export class EndOverlayUI {
  private readonly root = byId('end-overlay', HTMLElement);
  private readonly eyebrow = byId('end-eyebrow', HTMLElement);
  private readonly title = byId('end-title', HTMLElement);
  private readonly subtitle = byId('end-subtitle', HTMLElement);
  private readonly unlockBanner = byId('end-unlock-banner', HTMLElement);
  private readonly timeStat = byId('end-time', HTMLElement);
  private readonly speedStat = byId('end-speed', HTMLElement);
  private readonly distanceStat = byId('end-distance', HTMLElement);
  private readonly primaryBtn = byId('end-primary-btn', HTMLButtonElement);
  private readonly primaryLabel = byId('end-primary-label', HTMLElement);
  private readonly secondaryBtn = byId('end-secondary-btn', HTMLButtonElement);
  private readonly homeBtn = byId('end-home-btn', HTMLButtonElement);
  private readonly callbacks: EndOverlayCallbacks;

  constructor(callbacks: EndOverlayCallbacks) {
    this.callbacks = callbacks;
    this.primaryBtn.addEventListener('click', () => {
      this.callbacks.onPrimaryAction();
    });
    this.secondaryBtn.addEventListener('click', () => {
      this.callbacks.onSecondaryAction();
    });
    this.homeBtn.addEventListener('click', () => {
      this.callbacks.onReturnToStart();
    });
  }

  setVisible(visible: boolean): void {
    setOverlayVisible(this.root, visible);
  }

  showCrash(sim: GameSimulation): void {
    this.eyebrow.textContent = 'COLLISION DETECTED';
    this.title.textContent = 'CRASHED';
    this.subtitle.textContent = `Survived ${sim.elapsedSeconds.toFixed(1)}s of ${sim.targetDurationSeconds.toFixed(1)}s on ${sim.level.name}`;
    this.unlockBanner.hidden = true;
    this.primaryLabel.textContent = 'RETRY RUN';
    this.secondaryBtn.hidden = true;
    this.populateStats(sim);
    this.setVisible(true);
  }

  showVictory(
    sim: GameSimulation,
    newlyUnlockedLevel: number | null,
    hasNextLevel: boolean,
    isEasterEggClear = false,
  ): void {
    this.eyebrow.textContent = isEasterEggClear
      ? 'OBSIDIAN EASTER EGG CLEAR'
      : `${sim.difficulty.label.toUpperCase()} CLEAR`;
    this.title.textContent = 'CLEARED';
    this.subtitle.textContent = `Conquered "${sim.level.letter}" — ${sim.level.name}`;

    if (newlyUnlockedLevel !== null) {
      const unlocked = getLevelById(newlyUnlockedLevel);
      this.unlockBanner.hidden = false;
      this.unlockBanner.textContent = `NEW LEVEL UNLOCKED: "${unlocked.letter}" — ${unlocked.name.toUpperCase()}`;
    } else {
      this.unlockBanner.hidden = true;
    }

    if (hasNextLevel) {
      this.primaryLabel.textContent = 'NEXT LEVEL';
      this.secondaryBtn.hidden = false;
    } else {
      this.primaryLabel.textContent = 'PLAY AGAIN';
      this.secondaryBtn.hidden = true;
    }

    this.populateStats(sim);
    this.setVisible(true);
  }

  private populateStats(sim: GameSimulation): void {
    this.timeStat.textContent = `${sim.elapsedSeconds.toFixed(1)}s`;
    this.speedStat.textContent = `${Math.round(sim.currentVelocity)} u/s`;
    this.distanceStat.textContent = `${Math.round(sim.distanceTraveled)}m`;
  }
}
