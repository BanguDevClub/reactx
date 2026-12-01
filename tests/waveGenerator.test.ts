import { describe, expect, it } from 'vitest';
import { BARRIER_HALF_SPAN_LANES } from '../src/config/constants.ts';
import { createBarrierWave, getWaveBarrierLanes, hasBarrierAt } from '../src/game/waveGenerator.ts';

describe('Infinite-lane barrier wave generator', () => {
  it('evaluates barriers at least 100 lanes to both left and right of any player lane', () => {
    expect(BARRIER_HALF_SPAN_LANES).toBeGreaterThanOrEqual(100);

    const wave = createBarrierWave({
      id: 3,
      seed: 424242,
      z: -120,
      density: 0.45,
      maxBlockedRun: 3,
    });

    for (const playerLane of [0, -5000, 12345]) {
      const lanes = getWaveBarrierLanes(wave, playerLane);
      const farLeft = lanes.filter((l) => l <= playerLane - 100);
      const farRight = lanes.filter((l) => l >= playerLane + 100);

      expect(farLeft.length).toBeGreaterThan(0);
      expect(farRight.length).toBeGreaterThan(0);
      expect(Math.min(...lanes)).toBeGreaterThanOrEqual(playerLane - BARRIER_HALF_SPAN_LANES);
      expect(Math.max(...lanes)).toBeLessThanOrEqual(playerLane + BARRIER_HALF_SPAN_LANES);
    }
  });

  it('never spawns 4 or more adjacent barriers and keeps 3-adjacent barriers very rare', () => {
    let totalClusters = 0;
    let tripleClusters = 0;
    let maxObservedRun = 0;

    for (let waveId = 0; waveId < 40; waveId += 1) {
      const wave = createBarrierWave({
        id: waveId,
        seed: 98765,
        z: -200,
        density: 0.54,
        maxBlockedRun: 3,
      });

      let consecutive = 0;
      for (let lane = -300; lane <= 300; lane += 1) {
        if (hasBarrierAt(wave, lane)) {
          consecutive += 1;
          maxObservedRun = Math.max(maxObservedRun, consecutive);
        } else {
          if (consecutive > 0) {
            totalClusters += 1;
            if (consecutive === 3) {
              tripleClusters += 1;
            }
          }
          consecutive = 0;
        }
      }
      if (consecutive > 0) {
        totalClusters += 1;
        if (consecutive === 3) {
          tripleClusters += 1;
        }
      }
    }

    expect(maxObservedRun).toBeLessThanOrEqual(3);
    expect(totalClusters).toBeGreaterThan(100);
    // Triple clusters must remain very rare (< 2% of barrier clusters even at Level 6 density)
    expect(tripleClusters / totalClusters).toBeLessThan(0.02);
  });

  it('guarantees at most 3 adjacent barriers even at extreme density', () => {
    for (let waveId = 0; waveId < 15; waveId += 1) {
      const wave = createBarrierWave({
        id: waveId,
        seed: 123456,
        z: -200,
        density: 0.85,
        maxBlockedRun: 3,
      });

      let consecutive = 0;
      for (let lane = -400; lane <= 400; lane += 1) {
        if (hasBarrierAt(wave, lane)) {
          consecutive += 1;
          expect(consecutive).toBeLessThanOrEqual(3);
        } else {
          consecutive = 0;
        }
      }
    }
  });
});
