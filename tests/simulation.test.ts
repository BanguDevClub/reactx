import { describe, expect, it } from 'vitest';
import { LANE_WIDTH, PLAYER_Z } from '../src/config/constants.ts';
import { GameSimulation } from '../src/game/simulation.ts';
import { hasBarrierAt } from '../src/game/waveGenerator.ts';

function runSurvivalBot(
  levelId: number,
  difficultyId: 'easy' | 'normal' | 'hard',
): {
  sim: GameSimulation;
  boostTimestamps: number[];
} {
  const sim = new GameSimulation(levelId, difficultyId, 777);
  const boostTimestamps: number[] = [];
  const dt = 0.02;
  const maxSteps = Math.ceil((sim.targetDurationSeconds + 2) / dt);

  for (let i = 0; i < maxSteps && sim.status === 'running'; i += 1) {
    // Steer toward the nearest open lane on the closest approaching wave
    const nearestWave = sim.waves.filter((w) => w.z <= PLAYER_Z + 1.2).sort((a, b) => b.z - a.z)[0];

    if (nearestWave && hasBarrierAt(nearestWave, sim.targetLane)) {
      let bestOffset = 0;
      for (let offset = 1; offset <= 6; offset += 1) {
        if (!hasBarrierAt(nearestWave, sim.targetLane + offset)) {
          bestOffset = 1;
          break;
        }
        if (!hasBarrierAt(nearestWave, sim.targetLane - offset)) {
          bestOffset = -1;
          break;
        }
      }
      if (bestOffset === -1 || bestOffset === 1) {
        sim.nudgeLane(bestOffset);
      }
    }

    const events = sim.step(dt, { leftHeld: false, rightHeld: false });
    if (events.speedBoostTriggered) {
      boostTimestamps.push(Number(sim.elapsedSeconds.toFixed(2)));
    }
  }

  return { sim, boostTimestamps };
}

describe('GameSimulation', () => {
  it('supports lane shifts left/right and updates ship world X smoothly', () => {
    const sim = new GameSimulation(1, 'normal', 100);
    expect(sim.nudgeLane(1)).toBe(true);
    expect(sim.targetLane).toBe(1);

    for (let i = 0; i < 15; i += 1) {
      sim.step(0.02, { leftHeld: false, rightHeld: false });
    }
    expect(sim.shipWorldX).toBeGreaterThan(LANE_WIDTH * 0.8);

    expect(sim.nudgeLane(-1)).toBe(true);
    expect(sim.targetLane).toBe(0);
  });

  it('triggers speed boosts every 30s and beats Easy in 40s, Normal in 60s, Hard in 120s', () => {
    const easyRun = runSurvivalBot(1, 'easy');
    expect(easyRun.sim.status).toBe('victory');
    expect(easyRun.sim.elapsedSeconds).toBeCloseTo(40, 2);
    expect(easyRun.boostTimestamps).toHaveLength(1);
    expect(easyRun.boostTimestamps[0]).toBeGreaterThanOrEqual(30);
    expect(easyRun.boostTimestamps[0]).toBeLessThan(30.1);

    const normalRun = runSurvivalBot(1, 'normal');
    expect(normalRun.sim.status).toBe('victory');
    expect(normalRun.sim.elapsedSeconds).toBeCloseTo(60, 2);
    expect(normalRun.boostTimestamps).toHaveLength(1);
    expect(normalRun.boostTimestamps[0]).toBeGreaterThanOrEqual(30);

    const hardRun = runSurvivalBot(1, 'hard');
    expect(hardRun.sim.status).toBe('victory');
    expect(hardRun.sim.elapsedSeconds).toBeCloseTo(120, 2);
    expect(hardRun.boostTimestamps).toHaveLength(3);
    expect(hardRun.sim.boostTier).toBe(3);
    expect(hardRun.sim.currentVelocity).toBeGreaterThan(
      hardRun.sim.level.baseVelocity * hardRun.sim.difficulty.velocityMultiplier,
    );
  });

  it('crashes when the ship collides with a barrier lane', () => {
    const sim = new GameSimulation(3, 'normal', 555);
    const secondWave = sim.waves[0];
    expect(secondWave).toBeDefined();

    // Step with no movement until a barrier hits lane 0
    for (let i = 0; i < 600 && sim.status === 'running'; i += 1) {
      sim.step(0.02, { leftHeld: false, rightHeld: false });
    }

    expect(sim.status).toBe('crashed');
    expect(sim.elapsedSeconds).toBeLessThan(12);
  });

  it('scales velocity smoothly from 0.5x during silence/few notes up to 1.5x during intense passages', () => {
    const simSilence = new GameSimulation(1, 'normal', 777);
    for (let i = 0; i < 60; i += 1) {
      simSilence.step(0.02, { leftHeld: false, rightHeld: false }, 0);
      if (simSilence.waves[0]) {
        simSilence.waves[0].z = -200; // keep barriers away to isolate velocity measurement
      }
    }
    expect(simSilence.musicVelocityMultiplier).toBeGreaterThanOrEqual(0.5);
    expect(simSilence.musicVelocityMultiplier).toBeLessThan(0.53);
    expect(simSilence.currentVelocity).toBeCloseTo(
      simSilence.baseRunVelocity * simSilence.musicVelocityMultiplier,
      4,
    );

    const simDrop = new GameSimulation(1, 'normal', 777);
    for (let i = 0; i < 60; i += 1) {
      simDrop.step(0.02, { leftHeld: false, rightHeld: false }, 1);
      if (simDrop.waves[0]) {
        simDrop.waves[0].z = -200;
      }
    }
    expect(simDrop.musicVelocityMultiplier).toBeLessThanOrEqual(1.5);
    expect(simDrop.musicVelocityMultiplier).toBeGreaterThan(1.47);
    expect(simDrop.currentVelocity).toBeCloseTo(
      simDrop.baseRunVelocity * simDrop.musicVelocityMultiplier,
      4,
    );
  });
});
