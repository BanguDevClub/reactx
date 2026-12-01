import { BARRIER_HALF_SPAN_LANES } from '../config/constants.ts';

export interface BarrierWave {
  readonly id: number;
  readonly seed: number;
  z: number;
  readonly density: number; // 0..1
  readonly blockSize: 3;
  readonly corridorOffset: number;
  readonly tripleChance: number;
  readonly heightScale: number;
}

export interface CreateWaveOptions {
  readonly id: number;
  readonly seed: number;
  readonly z: number;
  readonly density: number;
  readonly maxBlockedRun: number;
}

function posMod(value: number, mod: number): number {
  return ((value % mod) + mod) % mod;
}

/** Deterministic 32-bit integer hash yielding a normalized float in [0, 1). */
export function hashPair01(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (b + 0xc2b2ae35), 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

export function createBarrierWave(options: CreateWaveOptions): BarrierWave {
  const blockSize = 3;
  const corridorOffset = Math.floor(hashPair01(options.seed, options.id * 17 + 3) * blockSize);
  const heightScale = 0.85 + hashPair01(options.seed + 99, options.id) * 0.42;
  const clampedDensity = Math.max(0.15, Math.min(0.85, options.density));

  // Keep 3-adjacent barriers very rare; disabled completely if maxBlockedRun < 3
  const tripleChance =
    options.maxBlockedRun >= 3 ? Math.min(0.14, Math.max(0.03, (clampedDensity - 0.2) * 0.22)) : 0;

  return {
    id: options.id,
    seed: options.seed,
    z: options.z,
    density: clampedDensity,
    blockSize,
    corridorOffset,
    tripleChance,
    heightScale,
  };
}

function getBlockSafeLocal(seed: number, blockIndex: number): number {
  // Always pick slot 0 or 1 inside each 3-lane block so 4+ adjacent barriers are impossible
  return Math.floor(hashPair01(seed + 7, blockIndex) * 2);
}

/**
 * Evaluates whether a given infinite lane index contains a barrier in `wave`.
 * Mathematically defined for all integer lanes from -Infinity to +Infinity:
 * - 4 or more adjacent barriers can never occur.
 * - 3 adjacent barriers can only occur at rare gated block boundaries.
 */
export function hasBarrierAt(wave: BarrierWave, lane: number): boolean {
  // Keep initial lane open on the very first wave so player can orient on launch.
  if (wave.id === 0 && lane === 0) {
    return false;
  }

  const shifted = lane - wave.corridorOffset;
  const blockIndex = Math.floor(shifted / wave.blockSize);
  const localIndex = posMod(shifted, wave.blockSize);

  const safeThis = getBlockSafeLocal(wave.seed, blockIndex);
  if (localIndex === safeThis) {
    return false;
  }

  // The only position where a 3-adjacent cluster (local 1, 2, and next block 0)
  // can form is when safeThis === 0 and safeNext === 1. Gate slot 2 to keep triples very rare.
  if (localIndex === 2 && safeThis === 0) {
    const safeNext = getBlockSafeLocal(wave.seed, blockIndex + 1);
    if (safeNext === 1 && hashPair01(wave.seed + 313, blockIndex) >= wave.tripleChance) {
      return false;
    }
  }

  return hashPair01(wave.seed, lane * 31 + wave.id * 7) < wave.density;
}

/**
 * Returns all barrier lane indices around `centerLane` within `halfSpan` lanes
 * on both left and right sides (`[centerLane - halfSpan, centerLane + halfSpan]`).
 */
export function getWaveBarrierLanes(
  wave: BarrierWave,
  centerLane: number,
  halfSpan: number = BARRIER_HALF_SPAN_LANES,
): number[] {
  const lanes: number[] = [];
  const minLane = centerLane - halfSpan;
  const maxLane = centerLane + halfSpan;
  for (let lane = minLane; lane <= maxLane; lane += 1) {
    if (hasBarrierAt(wave, lane)) {
      lanes.push(lane);
    }
  }
  return lanes;
}
