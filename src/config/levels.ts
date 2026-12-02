import { EASTER_EGG_ACCENT_HEX, EASTER_EGG_BG_HEX, EASTER_EGG_SECONDARY_HEX } from './constants.ts';

export type LevelLetter = 'R' | 'e' | 'a' | 'c' | 't' | 'X';

export interface LevelConfig {
  readonly id: number; // 1..6
  readonly letter: LevelLetter;
  readonly name: string;
  readonly subtitle: string;
  readonly baseVelocity: number; // world units per second
  readonly baseSpawnInterval: number; // seconds between barrier waves
  readonly baseDensity: number; // 0..1 probability of non-corridor lane barrier
  readonly maxBlockedRun: number; // guaranteed max consecutive barriers
  readonly accentHex: string;
  readonly secondaryHex: string;
  readonly bgTintHex: string;
  readonly bpm: number;
  readonly songTitle: string;
}

export const LEVELS: readonly LevelConfig[] = [
  {
    id: 1,
    letter: 'R',
    name: 'Vector Ignition',
    subtitle: 'Initiate velocity calibration',
    baseVelocity: 48,
    baseSpawnInterval: 0.78,
    baseDensity: 0.3,
    maxBlockedRun: 3,
    accentHex: '#00f0ff',
    secondaryHex: '#38bdf8',
    bgTintHex: '#03121c',
    bpm: 138,
    songTitle: '01 // Vector Ignition',
  },
  {
    id: 2,
    letter: 'e',
    name: 'Neon Drift',
    subtitle: 'Accelerating lateral pulse',
    baseVelocity: 57,
    baseSpawnInterval: 0.68,
    baseDensity: 0.35,
    maxBlockedRun: 3,
    accentHex: '#00ff9d',
    secondaryHex: '#34d399',
    bgTintHex: '#021712',
    bpm: 146,
    songTitle: '02 // Neon Drift',
  },
  {
    id: 3,
    letter: 'a',
    name: 'Hyper Grid',
    subtitle: 'Dense barrier harmonics',
    baseVelocity: 67,
    baseSpawnInterval: 0.59,
    baseDensity: 0.4,
    maxBlockedRun: 3,
    accentHex: '#ffb800',
    secondaryHex: '#fb923c',
    bgTintHex: '#181003',
    bpm: 154,
    songTitle: '03 // Hyper Grid',
  },
  {
    id: 4,
    letter: 'c',
    name: 'Prism Overdrive',
    subtitle: 'High-frequency phase shifts',
    baseVelocity: 78,
    baseSpawnInterval: 0.51,
    baseDensity: 0.45,
    maxBlockedRun: 3,
    accentHex: '#ff2ae6',
    secondaryHex: '#e879f9',
    bgTintHex: '#190518',
    bpm: 162,
    songTitle: '04 // Prism Overdrive',
  },
  {
    id: 5,
    letter: 't',
    name: 'Crimson Velocity',
    subtitle: 'Supersonic lane compression',
    baseVelocity: 90,
    baseSpawnInterval: 0.44,
    baseDensity: 0.5,
    maxBlockedRun: 3,
    accentHex: '#ff3355',
    secondaryHex: '#fb7185',
    bgTintHex: '#1a0409',
    bpm: 170,
    songTitle: '05 // Crimson Velocity',
  },
  {
    id: 6,
    letter: 'X',
    name: 'Singularity X',
    subtitle: 'Maximum terminal velocity',
    baseVelocity: 104,
    baseSpawnInterval: 0.38,
    baseDensity: 0.54,
    maxBlockedRun: 3,
    accentHex: '#a855f7',
    secondaryHex: '#f0abfc',
    bgTintHex: '#10041e',
    bpm: 178,
    songTitle: '06 // Singularity X',
  },
] as const;

export function getLevelById(levelId: number): LevelConfig {
  const found = LEVELS.find((lvl) => lvl.id === levelId);
  if (!found) {
    return LEVELS[0] as LevelConfig;
  }
  return found;
}

/**
 * Returns a copy of the given level themed with the black easter-egg accent color
 * while keeping visible silver secondary contrast and dark background separation.
 */
export function createBlackAccentLevel(level: LevelConfig): LevelConfig {
  return {
    ...level,
    accentHex: EASTER_EGG_ACCENT_HEX,
    secondaryHex: EASTER_EGG_SECONDARY_HEX,
    bgTintHex: EASTER_EGG_BG_HEX,
  };
}
