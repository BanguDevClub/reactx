import {
  BARRIER_DESPAWN_Z,
  BARRIER_HALF_SPAN_LANES,
  BARRIER_SPAWN_Z,
  LANE_HOLD_INITIAL_DELAY,
  LANE_HOLD_REPEAT_INTERVAL,
  LANE_WIDTH,
  SPEED_BOOST_INTERVAL_SECONDS,
} from '../config/constants.ts';
import {
  type DifficultyConfig,
  getDifficultyById,
  type DifficultyId,
} from '../config/difficulties.ts';
import { getLevelById, type LevelConfig } from '../config/levels.ts';
import { checkShipWaveCollision } from './collision.ts';
import { type BarrierWave, createBarrierWave } from './waveGenerator.ts';

export interface SimulationStepEvents {
  laneChanged: boolean;
  laneDirection: -1 | 0 | 1;
  speedBoostTriggered: boolean;
  newBoostTier: number;
  crashed: boolean;
  victory: boolean;
}

export interface SimulationInputState {
  leftHeld: boolean;
  rightHeld: boolean;
}

export class GameSimulation {
  readonly level: LevelConfig;
  readonly difficulty: DifficultyConfig;
  readonly runSeed: number;

  elapsedSeconds = 0;
  distanceTraveled = 0;

  targetLane = 0;
  shipWorldX = 0;
  shipVelocityX = 0;
  shipBankAngle = 0;

  baseRunVelocity: number;
  musicVelocityMultiplier = 1.0;
  currentVelocity: number;
  currentSpawnInterval: number;
  currentDensity: number;

  boostTier = 0; // 0 = base speed, increments every 30s
  boostFlashTimer = 0;

  waves: BarrierWave[] = [];
  private nextWaveId = 0;
  private spawnTimer = 0;

  private holdDirection: -1 | 0 | 1 = 0;
  private holdTimer = 0;
  private holdRepeatActive = false;

  status: 'running' | 'crashed' | 'victory' = 'running';

  constructor(levelId: number, difficultyId: DifficultyId, runSeed = Date.now() & 0x7fffffff) {
    this.level = getLevelById(levelId);
    this.difficulty = getDifficultyById(difficultyId);
    this.runSeed = runSeed || 1337;

    this.baseRunVelocity = this.level.baseVelocity * this.difficulty.velocityMultiplier;
    this.currentVelocity = this.baseRunVelocity * this.musicVelocityMultiplier;
    this.currentSpawnInterval = this.level.baseSpawnInterval / this.difficulty.spawnRateMultiplier;
    this.currentDensity = Math.max(
      0.18,
      Math.min(0.85, this.level.baseDensity + this.difficulty.densityOffset),
    );

    // Spawn the initial approaching wave far down the horizon
    this.spawnWaveAt(BARRIER_SPAWN_Z);
  }

  get targetDurationSeconds(): number {
    return this.difficulty.durationSeconds;
  }

  get progressRatio(): number {
    return Math.min(1, this.elapsedSeconds / this.difficulty.durationSeconds);
  }

  get remainingSeconds(): number {
    return Math.max(0, this.difficulty.durationSeconds - this.elapsedSeconds);
  }

  get currentLaneRounded(): number {
    return Math.round(this.shipWorldX / LANE_WIDTH);
  }

  get barrierHalfSpanLanes(): number {
    return BARRIER_HALF_SPAN_LANES;
  }

  /** Immediate single-tap lane shift triggered on keydown / tap. */
  nudgeLane(direction: -1 | 1): boolean {
    if (this.status !== 'running') {
      return false;
    }
    this.targetLane += direction;
    this.holdDirection = direction;
    this.holdTimer = 0;
    this.holdRepeatActive = false;
    return true;
  }

  releaseHoldDirection(direction: -1 | 1): void {
    if (this.holdDirection === direction) {
      this.holdDirection = 0;
      this.holdTimer = 0;
      this.holdRepeatActive = false;
    }
  }

  step(dtRaw: number, input: SimulationInputState, musicIntensity = 0.5): SimulationStepEvents {
    const events: SimulationStepEvents = {
      laneChanged: false,
      laneDirection: 0,
      speedBoostTriggered: false,
      newBoostTier: this.boostTier,
      crashed: false,
      victory: false,
    };

    if (this.status !== 'running') {
      return events;
    }

    const dt = Math.min(Math.max(dtRaw, 0), 0.05);
    if (dt <= 0) {
      return events;
    }

    // 1. Handle held directional input for responsive multi-lane dashing
    const activeHeldDir: -1 | 0 | 1 =
      input.leftHeld && !input.rightHeld ? -1 : input.rightHeld && !input.leftHeld ? 1 : 0;

    if (activeHeldDir !== 0) {
      if (this.holdDirection !== activeHeldDir) {
        this.holdDirection = activeHeldDir;
        this.holdTimer = 0;
        this.holdRepeatActive = false;
      } else {
        this.holdTimer += dt;
        const threshold = this.holdRepeatActive
          ? LANE_HOLD_REPEAT_INTERVAL
          : LANE_HOLD_INITIAL_DELAY;
        if (this.holdTimer >= threshold) {
          this.holdTimer -= threshold;
          this.holdRepeatActive = true;
          this.targetLane += activeHeldDir;
          events.laneChanged = true;
          events.laneDirection = activeHeldDir;
        }
      }
    } else {
      this.holdDirection = 0;
      this.holdTimer = 0;
      this.holdRepeatActive = false;
    }

    // 2. Smoothly interpolate ship horizontal position and banking angle
    const targetX = this.targetLane * LANE_WIDTH;
    const prevX = this.shipWorldX;
    const lerpFactor = 1 - Math.exp(-26 * dt);
    this.shipWorldX += (targetX - this.shipWorldX) * lerpFactor;
    if (Math.abs(targetX - this.shipWorldX) < 0.002) {
      this.shipWorldX = targetX;
    }
    this.shipVelocityX = (this.shipWorldX - prevX) / dt;
    const desiredBank = Math.max(-0.58, Math.min(0.58, -this.shipVelocityX * 0.022));
    this.shipBankAngle += (desiredBank - this.shipBankAngle) * (1 - Math.exp(-18 * dt));

    // 3. Advance run clock, music-driven velocity (0.5x..1.5x), & 30s speed boosts
    const clampedIntensity = Math.max(0, Math.min(1, musicIntensity));
    const targetMusicMult = 0.5 + clampedIntensity * 1.0;
    this.musicVelocityMultiplier +=
      (targetMusicMult - this.musicVelocityMultiplier) * (1 - Math.exp(-5.0 * dt));

    const nextElapsed = this.elapsedSeconds + dt;
    const nextBoostTier = Math.floor(nextElapsed / SPEED_BOOST_INTERVAL_SECONDS);
    if (nextElapsed < this.difficulty.durationSeconds && nextBoostTier > this.boostTier) {
      const steps = nextBoostTier - this.boostTier;
      for (let i = 0; i < steps; i += 1) {
        this.baseRunVelocity *= this.difficulty.boostVelocityMultiplier;
        this.currentSpawnInterval /= this.difficulty.boostSpawnMultiplier;
      }
      this.boostTier = nextBoostTier;
      this.boostFlashTimer = 1.6;
      events.speedBoostTriggered = true;
      events.newBoostTier = this.boostTier;
    }

    this.currentVelocity = this.baseRunVelocity * this.musicVelocityMultiplier;

    if (this.boostFlashTimer > 0) {
      this.boostFlashTimer = Math.max(0, this.boostFlashTimer - dt);
    }

    this.elapsedSeconds = Math.min(nextElapsed, this.difficulty.durationSeconds);
    this.distanceTraveled += this.currentVelocity * dt;

    // 4. Advance existing waves and recycle passed waves
    for (const wave of this.waves) {
      wave.z += this.currentVelocity * dt;
    }
    this.waves = this.waves.filter((w) => w.z <= BARRIER_DESPAWN_Z);

    // 5. Spawn new waves on schedule while time remains before finish
    this.spawnTimer += dt;
    while (this.spawnTimer >= this.currentSpawnInterval) {
      this.spawnTimer -= this.currentSpawnInterval;
      // Offset Z accurately by sub-step remainder so waves stay evenly spaced
      const extraTravel = this.spawnTimer * this.currentVelocity;
      this.spawnWaveAt(BARRIER_SPAWN_Z + extraTravel);
    }

    // 6. Check collision
    const collision = checkShipWaveCollision(this.shipWorldX, this.waves);
    if (collision.hit) {
      this.status = 'crashed';
      events.crashed = true;
      return events;
    }

    // 7. Check victory
    if (this.elapsedSeconds >= this.difficulty.durationSeconds) {
      this.status = 'victory';
      events.victory = true;
    }

    return events;
  }

  private spawnWaveAt(z: number): void {
    const wave = createBarrierWave({
      id: this.nextWaveId,
      seed: this.runSeed,
      z,
      density: this.currentDensity,
      maxBlockedRun: this.level.maxBlockedRun,
    });
    this.nextWaveId += 1;
    this.waves.push(wave);
  }
}
