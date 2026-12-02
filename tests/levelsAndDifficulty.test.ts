import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, getDifficultyById } from '../src/config/difficulties.ts';
import { createBlackAccentLevel, LEVELS } from '../src/config/levels.ts';

describe('Levels & Difficulties configuration', () => {
  it('defines 6 levels spelling ReactX with monotonically rising velocity, spawn rate, and density', () => {
    expect(LEVELS).toHaveLength(6);
    expect(LEVELS.map((l) => l.letter).join('')).toBe('ReactX');

    for (let i = 1; i < LEVELS.length; i += 1) {
      const prev = LEVELS[i - 1];
      const curr = LEVELS[i];
      expect(prev).toBeDefined();
      expect(curr).toBeDefined();
      if (!prev || !curr) continue;

      expect(curr.id).toBe(i + 1);
      expect(curr.baseVelocity).toBeGreaterThan(prev.baseVelocity);
      // Higher spawn rate means shorter interval between waves
      expect(curr.baseSpawnInterval).toBeLessThan(prev.baseSpawnInterval);
      expect(curr.baseDensity).toBeGreaterThan(prev.baseDensity);
    }
  });

  it('defines 3 difficulties with expected velocities and target durations (40s / 60s / 120s)', () => {
    expect(DIFFICULTIES).toHaveLength(3);

    const easy = getDifficultyById('easy');
    const normal = getDifficultyById('normal');
    const hard = getDifficultyById('hard');

    expect(easy.durationSeconds).toBe(40);
    expect(normal.durationSeconds).toBe(60);
    expect(hard.durationSeconds).toBe(120);

    expect(easy.velocityMultiplier).toBeLessThan(normal.velocityMultiplier);
    expect(normal.velocityMultiplier).toBeLessThan(hard.velocityMultiplier);
  });

  it('creates a black accent level theme while preserving level gameplay attributes', () => {
    for (const level of LEVELS) {
      const themed = createBlackAccentLevel(level);
      expect(themed.accentHex).toBe('#000000');
      expect(themed.id).toBe(level.id);
      expect(themed.letter).toBe(level.letter);
      expect(themed.baseVelocity).toBe(level.baseVelocity);
      expect(themed.baseSpawnInterval).toBe(level.baseSpawnInterval);
      expect(themed.baseDensity).toBe(level.baseDensity);
      expect(themed.maxBlockedRun).toBe(level.maxBlockedRun);
    }
  });
});
