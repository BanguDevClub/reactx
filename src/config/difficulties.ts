export type DifficultyId = 'easy' | 'normal' | 'hard';

export interface DifficultyConfig {
  readonly id: DifficultyId;
  readonly label: string;
  readonly durationSeconds: number;
  readonly velocityMultiplier: number;
  readonly spawnRateMultiplier: number;
  readonly densityOffset: number;
  readonly boostVelocityMultiplier: number;
  readonly boostSpawnMultiplier: number;
  readonly description: string;
}

export const DIFFICULTIES: readonly DifficultyConfig[] = [
  {
    id: 'easy',
    label: 'Easy',
    durationSeconds: 40,
    velocityMultiplier: 0.78,
    spawnRateMultiplier: 0.85,
    densityOffset: -0.06,
    boostVelocityMultiplier: 1.18,
    boostSpawnMultiplier: 1.07,
    description: 'Slow initial velocity · 40s to beat',
  },
  {
    id: 'normal',
    label: 'Normal',
    durationSeconds: 60,
    velocityMultiplier: 1.0,
    spawnRateMultiplier: 1.0,
    densityOffset: 0,
    boostVelocityMultiplier: 1.22,
    boostSpawnMultiplier: 1.09,
    description: 'Standard velocity · 1 minute to beat',
  },
  {
    id: 'hard',
    label: 'Hard',
    durationSeconds: 120,
    velocityMultiplier: 1.25,
    spawnRateMultiplier: 1.16,
    densityOffset: 0.05,
    boostVelocityMultiplier: 1.2,
    boostSpawnMultiplier: 1.08,
    description: 'Faster initial velocity · 2 minutes to beat',
  },
] as const;

export function getDifficultyById(id: DifficultyId): DifficultyConfig {
  const found = DIFFICULTIES.find((d) => d.id === id);
  if (!found) {
    return DIFFICULTIES[1] as DifficultyConfig;
  }
  return found;
}
