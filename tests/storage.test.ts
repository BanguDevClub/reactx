import { describe, expect, it } from 'vitest';
import {
  createDefaultProgress,
  loadProgress,
  recordLevelVictory,
  saveProgress,
  type StorageLike,
} from '../src/state/storage.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('Progress persistence & level unlocking', () => {
  it('starts with only Level 1 (R) unlocked and levels 2..6 locked', () => {
    const storage = createMemoryStorage();
    const progress = loadProgress(storage);
    expect(progress.unlockedLevel).toBe(1);
    expect(progress.selectedLevel).toBe(1);
  });

  it('unlocks subsequent levels sequentially on victory and persists volumes', () => {
    const storage = createMemoryStorage();
    let progress = createDefaultProgress();
    progress.trackVolume = 0.45;
    progress.sfxVolume = 0.9;

    const firstWin = recordLevelVictory(progress, 1, 'easy');
    expect(firstWin.newlyUnlockedLevel).toBe(2);
    expect(firstWin.updated.unlockedLevel).toBe(2);
    expect(firstWin.updated.clearedByLevel[1]).toEqual(['easy']);

    // Re-beating level 1 on normal does not unlock level 3 yet
    const repeatWin = recordLevelVictory(firstWin.updated, 1, 'normal');
    expect(repeatWin.newlyUnlockedLevel).toBeNull();
    expect(repeatWin.updated.unlockedLevel).toBe(2);
    expect(repeatWin.updated.clearedByLevel[1]).toEqual(['easy', 'normal']);

    // Beating level 6 caps unlock at 6
    progress = { ...repeatWin.updated, unlockedLevel: 6 };
    const finalWin = recordLevelVictory(progress, 6, 'hard');
    expect(finalWin.updated.unlockedLevel).toBe(6);
    expect(finalWin.newlyUnlockedLevel).toBeNull();

    saveProgress(finalWin.updated, storage);
    const loaded = loadProgress(storage);
    expect(loaded.unlockedLevel).toBe(6);
    expect(loaded.trackVolume).toBe(0.45);
    expect(loaded.sfxVolume).toBe(0.9);
    expect(loaded.clearedByLevel[6]).toEqual(['hard']);
    expect(loaded.easterEggClearedLevels).toEqual([]);
  });

  it('persists easter egg clears per level and keeps backward compatibility with older saves', () => {
    const storage = createMemoryStorage();
    const progress = createDefaultProgress();

    const easterWin = recordLevelVictory(progress, 2, 'hard', true);
    expect(easterWin.updated.clearedByLevel[2]).toEqual(['hard']);
    expect(easterWin.updated.easterEggClearedLevels).toEqual([2]);

    // Subsequent standard clear on easy must not erase easter egg clear status
    const normalReplay = recordLevelVictory(easterWin.updated, 2, 'easy', false);
    expect(normalReplay.updated.easterEggClearedLevels).toEqual([2]);

    saveProgress(normalReplay.updated, storage);
    const loaded = loadProgress(storage);
    expect(loaded.easterEggClearedLevels).toEqual([2]);

    // Legacy save payload without easterEggClearedLevels loads cleanly
    storage.setItem(
      'reactx.save.v1',
      JSON.stringify({
        unlockedLevel: 3,
        selectedLevel: 2,
        selectedDifficulty: 'hard',
        trackVolume: 0,
        sfxVolume: 0.5,
        clearedByLevel: { 1: ['easy'], 2: ['normal'] },
      }),
    );
    const legacyLoaded = loadProgress(storage);
    expect(legacyLoaded.unlockedLevel).toBe(3);
    expect(legacyLoaded.easterEggClearedLevels).toEqual([]);
  });
});
