import { EASTER_EGG_ACCENT_HEX } from '../config/constants.ts';
import type { LevelConfig } from '../config/levels.ts';
import type { PersistentProgress } from '../state/storage.ts';

export interface LetterClearVisualState {
  readonly hasNormalGlow: boolean;
  readonly hasHardMotion: boolean;
  readonly hasBlackEasterEggAccent: boolean;
  readonly accentColor: string;
}

/**
 * Computes per-letter wordmark visual modifiers based on cleared difficulties:
 * - Easy: as-is (no extra effect)
 * - Normal: light glow effect
 * - Hard: kinetic motion effect
 * - Easter Egg: black letter accent color (#000000)
 */
export function getLetterClearVisualState(
  progress: PersistentProgress,
  level: LevelConfig,
  unlocked = level.id <= progress.unlockedLevel,
): LetterClearVisualState {
  if (!unlocked) {
    return {
      hasNormalGlow: false,
      hasHardMotion: false,
      hasBlackEasterEggAccent: false,
      accentColor: level.accentHex,
    };
  }

  const cleared = progress.clearedByLevel[level.id] ?? [];
  const hasNormalGlow = cleared.includes('normal');
  const hasHardMotion = cleared.includes('hard');
  const hasBlackEasterEggAccent = progress.easterEggClearedLevels.includes(level.id);

  return {
    hasNormalGlow,
    hasHardMotion,
    hasBlackEasterEggAccent,
    accentColor: hasBlackEasterEggAccent ? EASTER_EGG_ACCENT_HEX : level.accentHex,
  };
}
