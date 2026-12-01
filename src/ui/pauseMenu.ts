import { byId, setOverlayVisible } from './domElements.ts';

export interface PauseMenuCallbacks {
  onResume(): void;
  onRestart(): void;
  onReturnToStart(): void;
  onVolumeChange(trackVolume: number, sfxVolume: number): void;
}

export class PauseMenuUI {
  private readonly root = byId('pause-menu', HTMLElement);
  private readonly subtitle = byId('pause-subtitle', HTMLElement);
  private readonly trackVolInput = byId('pause-track-vol', HTMLInputElement);
  private readonly trackVolVal = byId('pause-track-vol-val', HTMLElement);
  private readonly sfxVolInput = byId('pause-sfx-vol', HTMLInputElement);
  private readonly sfxVolVal = byId('pause-sfx-vol-val', HTMLElement);
  private readonly resumeBtn = byId('resume-btn', HTMLButtonElement);
  private readonly restartBtn = byId('pause-restart-btn', HTMLButtonElement);
  private readonly homeBtn = byId('pause-home-btn', HTMLButtonElement);
  private readonly callbacks: PauseMenuCallbacks;

  constructor(callbacks: PauseMenuCallbacks) {
    this.callbacks = callbacks;
    const handleSlider = (): void => {
      const track = Number(this.trackVolInput.value) / 100;
      const sfx = Number(this.sfxVolInput.value) / 100;
      this.trackVolVal.textContent = `${this.trackVolInput.value}%`;
      this.sfxVolVal.textContent = `${this.sfxVolInput.value}%`;
      this.callbacks.onVolumeChange(track, sfx);
    };

    this.trackVolInput.addEventListener('input', handleSlider);
    this.sfxVolInput.addEventListener('input', handleSlider);
    this.resumeBtn.addEventListener('click', () => {
      this.callbacks.onResume();
    });
    this.restartBtn.addEventListener('click', () => {
      this.callbacks.onRestart();
    });
    this.homeBtn.addEventListener('click', () => {
      this.callbacks.onReturnToStart();
    });
  }

  setVisible(visible: boolean): void {
    setOverlayVisible(this.root, visible);
  }

  sync(
    levelLetter: string,
    difficultyLabel: string,
    elapsedSeconds: number,
    trackVolume: number,
    sfxVolume: number,
  ): void {
    this.subtitle.textContent = `Level ${levelLetter} · ${difficultyLabel} · ${elapsedSeconds.toFixed(1)}s`;
    const trackPct = Math.round(trackVolume * 100);
    const sfxPct = Math.round(sfxVolume * 100);
    this.trackVolInput.value = String(trackPct);
    this.trackVolVal.textContent = `${trackPct}%`;
    this.sfxVolInput.value = String(sfxPct);
    this.sfxVolVal.textContent = `${sfxPct}%`;
  }
}
