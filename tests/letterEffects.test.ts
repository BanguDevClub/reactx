import { describe, expect, it } from 'vitest';
import { getLevelById } from '../src/config/levels.ts';
import { createDefaultProgress, recordLevelVictory } from '../src/state/storage.ts';
import { getLetterClearVisualState } from '../src/ui/letterEffects.ts';

describe('Wordmark letter clear effects', () => {
  it('keeps beaten Easy letters as-is with original accent color', () => {
    const level = getLevelById(1);
    const progress = recordLevelVictory(createDefaultProgress(), 1, 'easy').updated;

    const state = getLetterClearVisualState(progress, level);
    expect(state).toEqual({
      hasNormalGlow: false,
      hasHardMotion: false,
      hasBlackEasterEggAccent: false,
      accentColor: level.accentHex,
    });
  });

  it('applies a light glow effect when beaten on Normal', () => {
    const level = getLevelById(2);
    const progress = recordLevelVictory(
      { ...createDefaultProgress(), unlockedLevel: 2 },
      2,
      'normal',
    ).updated;

    const state = getLetterClearVisualState(progress, level);
    expect(state).toEqual({
      hasNormalGlow: true,
      hasHardMotion: false,
      hasBlackEasterEggAccent: false,
      accentColor: level.accentHex,
    });
  });

  it('applies a motion effect when beaten on Hard', () => {
    const level = getLevelById(3);
    const progress = recordLevelVictory(
      { ...createDefaultProgress(), unlockedLevel: 3 },
      3,
      'hard',
    ).updated;

    const state = getLetterClearVisualState(progress, level);
    expect(state).toEqual({
      hasNormalGlow: false,
      hasHardMotion: true,
      hasBlackEasterEggAccent: false,
      accentColor: level.accentHex,
    });
  });

  it('combines Normal glow and Hard motion when both difficulties are cleared', () => {
    const level = getLevelById(4);
    let progress = { ...createDefaultProgress(), unlockedLevel: 4 };
    progress = recordLevelVictory(progress, 4, 'normal').updated;
    progress = recordLevelVictory(progress, 4, 'hard').updated;

    const state = getLetterClearVisualState(progress, level);
    expect(state).toEqual({
      hasNormalGlow: true,
      hasHardMotion: true,
      hasBlackEasterEggAccent: false,
      accentColor: level.accentHex,
    });
  });

  it('changes the letter accent color to black (#000000) when cleared in Easter Egg mode', () => {
    const level = getLevelById(6);
    const progress = recordLevelVictory(
      { ...createDefaultProgress(), unlockedLevel: 6 },
      6,
      'hard',
      true,
    ).updated;

    const state = getLetterClearVisualState(progress, level);
    expect(state).toEqual({
      hasNormalGlow: false,
      hasHardMotion: true,
      hasBlackEasterEggAccent: true,
      accentColor: '#000000',
    });
  });

  it('suppresses clear effects for locked levels', () => {
    const level = getLevelById(5);
    const progress = {
      ...createDefaultProgress(),
      unlockedLevel: 1,
      clearedByLevel: { 5: ['normal', 'hard'] as ('easy' | 'normal' | 'hard')[] },
      easterEggClearedLevels: [5],
    };

    const state = getLetterClearVisualState(progress, level);
    expect(state).toEqual({
      hasNormalGlow: false,
      hasHardMotion: false,
      hasBlackEasterEggAccent: false,
      accentColor: level.accentHex,
    });
  });
});
