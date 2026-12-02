import type { DifficultyId } from '../config/difficulties.ts';
import { LEVELS } from '../config/levels.ts';

export interface PersistentProgress {
  unlockedLevel: number;
  selectedLevel: number;
  selectedDifficulty: DifficultyId;
  trackVolume: number; // 0..1
  sfxVolume: number; // 0..1
  clearedByLevel: Record<number, DifficultyId[]>;
  easterEggClearedLevels: number[];
}

const STORAGE_KEY = 'reactx.save.v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function createDefaultProgress(): PersistentProgress {
  return {
    unlockedLevel: 1,
    selectedLevel: 1,
    selectedDifficulty: 'normal',
    trackVolume: 0.72,
    sfxVolume: 0.8,
    clearedByLevel: {},
    easterEggClearedLevels: [],
  };
}

function clamp01(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return fallback;
  }
  return Math.max(0, Math.min(1, value));
}

function sanitizeLevel(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return fallback;
  }
  return Math.max(1, Math.min(LEVELS.length, value));
}

function sanitizeDifficulty(value: unknown): DifficultyId {
  if (value === 'easy' || value === 'normal' || value === 'hard') {
    return value;
  }
  return 'normal';
}

function sanitizeClearedMap(raw: unknown): Record<number, DifficultyId[]> {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const result: Record<number, DifficultyId[]> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const levelNum = Number(k);
    if (!Number.isInteger(levelNum) || levelNum < 1 || levelNum > LEVELS.length) {
      continue;
    }
    if (Array.isArray(v)) {
      const valid = v.filter(
        (d): d is DifficultyId => d === 'easy' || d === 'normal' || d === 'hard',
      );
      if (valid.length > 0) {
        result[levelNum] = Array.from(new Set(valid));
      }
    }
  }
  return result;
}

function sanitizeLevelList(raw: unknown): number[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const valid = raw.filter(
    (item): item is number =>
      typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= LEVELS.length,
  );
  return Array.from(new Set(valid)).sort((a, b) => a - b);
}

export function loadProgress(storage?: StorageLike): PersistentProgress {
  const target = storage ?? getBrowserStorage();
  const defaults = createDefaultProgress();
  if (!target) {
    return defaults;
  }
  try {
    const raw = target.getItem(STORAGE_KEY);
    if (!raw) {
      return defaults;
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const unlockedLevel = sanitizeLevel(parsed.unlockedLevel, 1);
    const selectedLevel = Math.min(unlockedLevel, sanitizeLevel(parsed.selectedLevel, 1));
    return {
      unlockedLevel,
      selectedLevel,
      selectedDifficulty: sanitizeDifficulty(parsed.selectedDifficulty),
      trackVolume: clamp01(parsed.trackVolume, defaults.trackVolume),
      sfxVolume: clamp01(parsed.sfxVolume, defaults.sfxVolume),
      clearedByLevel: sanitizeClearedMap(parsed.clearedByLevel),
      easterEggClearedLevels: sanitizeLevelList(parsed.easterEggClearedLevels),
    };
  } catch {
    return defaults;
  }
}

export function saveProgress(progress: PersistentProgress, storage?: StorageLike): void {
  const target = storage ?? getBrowserStorage();
  if (!target) {
    return;
  }
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function recordLevelVictory(
  progress: PersistentProgress,
  levelId: number,
  difficulty: DifficultyId,
  easterEggCleared = false,
): { updated: PersistentProgress; newlyUnlockedLevel: number | null } {
  const existing = progress.clearedByLevel[levelId] ?? [];
  const nextClearedForLevel = existing.includes(difficulty) ? existing : [...existing, difficulty];

  const nextEasterEggClearedLevels =
    easterEggCleared && !progress.easterEggClearedLevels.includes(levelId)
      ? [...progress.easterEggClearedLevels, levelId].sort((a, b) => a - b)
      : progress.easterEggClearedLevels;

  const candidateUnlock = Math.min(LEVELS.length, levelId + 1);
  const newlyUnlockedLevel = candidateUnlock > progress.unlockedLevel ? candidateUnlock : null;

  const updated: PersistentProgress = {
    ...progress,
    unlockedLevel: Math.max(progress.unlockedLevel, candidateUnlock),
    clearedByLevel: {
      ...progress.clearedByLevel,
      [levelId]: nextClearedForLevel,
    },
    easterEggClearedLevels: nextEasterEggClearedLevels,
  };

  return { updated, newlyUnlockedLevel };
}

function getBrowserStorage(): StorageLike | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
