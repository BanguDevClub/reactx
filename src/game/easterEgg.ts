import { EASTER_EGG_TRIGGER_SECONDS } from '../config/constants.ts';
import type { DifficultyId } from '../config/difficulties.ts';

const FLOAT_EPSILON = 1e-6;

export function isTrackVolumeZero(trackVolume: number): boolean {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(trackVolume) ? trackVolume : 0));
  return Math.round(clamped * 100) === 0;
}

/**
 * Tracks eligibility for the muted-Hardcore 1-minute dark track easter egg.
 * Triggers once per run after playing continuously in Hard difficulty at 0% track volume.
 */
export class DarkEasterEggTracker {
  private mutedSeconds = 0;
  private hasTriggered = false;

  get triggered(): boolean {
    return this.hasTriggered;
  }

  get mutedElapsedSeconds(): number {
    return this.mutedSeconds;
  }

  reset(): void {
    this.mutedSeconds = 0;
    this.hasTriggered = false;
  }

  update(
    dtRaw: number,
    difficultyId: DifficultyId,
    trackVolume: number,
    status: 'running' | 'crashed' | 'victory',
  ): boolean {
    if (this.hasTriggered || status !== 'running') {
      return false;
    }

    if (difficultyId !== 'hard') {
      this.mutedSeconds = 0;
      return false;
    }

    if (!isTrackVolumeZero(trackVolume)) {
      this.mutedSeconds = 0;
      return false;
    }

    const dt = Math.min(Math.max(dtRaw, 0), 0.05);
    if (dt <= 0) {
      return false;
    }

    this.mutedSeconds += dt;
    if (this.mutedSeconds + FLOAT_EPSILON >= EASTER_EGG_TRIGGER_SECONDS) {
      this.hasTriggered = true;
      return true;
    }

    return false;
  }
}
