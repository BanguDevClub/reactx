import { COLLISION_HALF_X, COLLISION_HALF_Z, LANE_WIDTH, PLAYER_Z } from '../config/constants.ts';
import { type BarrierWave, hasBarrierAt } from './waveGenerator.ts';

export interface CollisionCheckResult {
  readonly hit: boolean;
  readonly hitLane: number | null;
}

/**
 * Checks whether the player ship at `(shipWorldX, PLAYER_Z)` collides with any
 * barrier in the provided active waves. Evaluates nearby integer lanes directly
 * against the infinite wave pattern for exact world-space AABB collision.
 */
export function checkShipWaveCollision(
  shipWorldX: number,
  waves: readonly BarrierWave[],
): CollisionCheckResult {
  const approxLane = Math.round(shipWorldX / LANE_WIDTH);

  for (const wave of waves) {
    if (Math.abs(wave.z - PLAYER_Z) >= COLLISION_HALF_Z) {
      continue;
    }

    for (let lane = approxLane - 1; lane <= approxLane + 1; lane += 1) {
      if (!hasBarrierAt(wave, lane)) {
        continue;
      }
      const barrierWorldX = lane * LANE_WIDTH;
      if (Math.abs(shipWorldX - barrierWorldX) < COLLISION_HALF_X) {
        return { hit: true, hitLane: lane };
      }
    }
  }

  return { hit: false, hitLane: null };
}
