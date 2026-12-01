import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { AudioVisualMetrics } from '../audio/audioEngine.ts';
import { BARRIER_HALF_SPAN_LANES, LANE_WIDTH } from '../config/constants.ts';
import type { LevelConfig } from '../config/levels.ts';
import type { GameSimulation } from '../game/simulation.ts';
import { getWaveBarrierLanes } from '../game/waveGenerator.ts';
import { AudioVisualHorizon } from './audioVisuals.ts';
import {
  type BarrierShaderUniforms,
  createBarrierMaterial,
  createGridMaterial,
  type GridShaderUniforms,
} from './shaders.ts';
import { CrashShardSystem, createShipVisual, type ShipVisual } from './shipMesh.ts';

const MAX_BARRIER_INSTANCES = 4096;

export class SceneRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer | null = null;
  private readonly bloomPass: UnrealBloomPass | null = null;

  private readonly gridMesh: THREE.Mesh;
  private readonly gridUniforms: GridShaderUniforms;

  private readonly barrierMesh: THREE.InstancedMesh;
  private readonly barrierUniforms: BarrierShaderUniforms;

  private readonly shipVisual: ShipVisual;
  private readonly crashShards: CrashShardSystem;
  private readonly audioHorizon: AudioVisualHorizon;

  private readonly dummy = new THREE.Object3D();
  private readonly bgColor = new THREE.Color('#03121c');

  private previewTime = 0;
  private previewDistance = 0;
  private cameraShake = 0;
  private currentFov = 64;
  private disposed = false;

  constructor(container: HTMLElement) {
    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.86;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;

    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.2, 420);
    this.camera.position.set(0, 4.6, 8.6);
    this.camera.lookAt(0, 1.2, -26);

    // Subtle crisp lighting for geometric ship faces
    const ambient = new THREE.AmbientLight('#ffffff', 0.9);
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.8);
    keyLight.position.set(8, 22, 14);
    this.scene.add(ambient, keyLight);

    // Infinite floor plane (follows shipWorldX horizontally)
    const { material: gridMat, uniforms: gridUniforms } = createGridMaterial(LANE_WIDTH);
    this.gridUniforms = gridUniforms;
    const gridGeo = new THREE.PlaneGeometry(760, 320, 1, 1);
    gridGeo.rotateX(-Math.PI / 2);
    this.gridMesh = new THREE.Mesh(gridGeo, gridMat);
    this.gridMesh.position.set(0, 0, -135);
    this.scene.add(this.gridMesh);

    // Barrier instanced mesh
    const { material: barrierMat, uniforms: barrierUniforms } = createBarrierMaterial();
    this.barrierUniforms = barrierUniforms;
    const barrierGeo = new THREE.BoxGeometry(1.9, 2.85, 2.1);
    barrierGeo.translate(0, 1.425, 0);
    this.barrierMesh = new THREE.InstancedMesh(barrierGeo, barrierMat, MAX_BARRIER_INSTANCES);
    this.barrierMesh.frustumCulled = false;
    this.barrierMesh.count = 0;
    this.scene.add(this.barrierMesh);

    // Player ship & crash shards
    this.shipVisual = createShipVisual();
    this.crashShards = new CrashShardSystem();
    this.scene.add(this.shipVisual.root, this.crashShards.group);

    // Audio-reactive horizon & speed streaks
    this.audioHorizon = new AudioVisualHorizon();
    this.scene.add(this.audioHorizon.group);

    // Post-processing bloom for clean neon edges when HalfFloat FBO is supported
    const supportsColorBufferFloat =
      this.renderer.extensions.has('EXT_color_buffer_float') ||
      this.renderer.extensions.has('EXT_color_buffer_half_float');

    if (supportsColorBufferFloat) {
      const pixelRatio = this.renderer.getPixelRatio();
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width * pixelRatio, height * pixelRatio),
        0.24,
        0.28,
        0.62,
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloomPass;
    }
  }

  applyLevelTheme(level: LevelConfig): void {
    this.bgColor.set(level.bgTintHex);
    this.scene.background = this.bgColor;

    this.gridUniforms.uAccentColor.value.set(level.accentHex);
    this.gridUniforms.uSecondaryColor.value.set(level.secondaryHex);
    this.gridUniforms.uBgColor.value.set(level.bgTintHex);

    this.barrierUniforms.uAccentColor.value.set(level.accentHex);
    this.barrierUniforms.uSecondaryColor.value.set(level.secondaryHex);
    this.barrierUniforms.uBgColor.value.set(level.bgTintHex);

    this.shipVisual.setTheme(level.accentHex, level.secondaryHex);
    this.audioHorizon.setTheme(level.accentHex, level.secondaryHex);
  }

  triggerImpactShake(intensity = 0.65): void {
    this.cameraShake = Math.max(this.cameraShake, intensity);
  }

  triggerShipCrash(shipX: number, accentHex: string): void {
    this.shipVisual.root.visible = false;
    this.crashShards.trigger(shipX, accentHex);
    this.triggerImpactShake(1.1);
  }

  resetForRun(): void {
    this.shipVisual.root.visible = true;
    this.crashShards.reset();
    this.cameraShake = 0;
    this.currentFov = 64;
  }

  resize(width: number, height: number): void {
    if (this.disposed || width <= 0 || height <= 0) {
      return;
    }
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
  }

  render(
    dt: number,
    sim: GameSimulation | null,
    audioMetrics: AudioVisualMetrics,
    isPaused: boolean,
  ): void {
    if (this.disposed) {
      return;
    }

    if (!isPaused) {
      this.previewTime += dt;
    }

    const boostFlash = sim ? Math.min(1, sim.boostFlashTimer) : 0;
    const shipX = sim ? sim.shipWorldX : Math.sin(this.previewTime * 0.55) * 4.2;
    const bankAngle = sim ? sim.shipBankAngle : -Math.cos(this.previewTime * 0.55) * 0.14;
    const velocity = sim ? sim.currentVelocity : 38;
    const speedRatio = Math.min(1.5, velocity / 95);

    if (sim) {
      this.previewDistance = sim.distanceTraveled;
    } else if (!isPaused) {
      this.previewDistance += velocity * dt;
    }

    // Update grid shader with multi-band FFT audio reactivity
    this.gridMesh.position.x = shipX;
    this.gridUniforms.uTime.value = this.previewTime;
    this.gridUniforms.uTravelDistance.value = this.previewDistance;
    this.gridUniforms.uShipX.value = shipX;
    this.gridUniforms.uBass.value = audioMetrics.bass;
    this.gridUniforms.uMid.value = audioMetrics.mid;
    this.gridUniforms.uTreble.value = audioMetrics.treble;
    this.gridUniforms.uBeatPulse.value = audioMetrics.beatPulse;
    this.gridUniforms.uEnergy.value = audioMetrics.energy;

    const specUniform = this.gridUniforms.uSpectrum.value;
    const binStride = Math.max(1, Math.floor(audioMetrics.spectrum.length / 8));
    for (let b = 0; b < 8; b += 1) {
      specUniform[b] = audioMetrics.spectrum[b * binStride] ?? 0;
    }

    // Update barriers across >= 100 lanes to both sides of the player
    this.barrierUniforms.uTime.value = this.previewTime;
    this.barrierUniforms.uBass.value = audioMetrics.bass;
    this.barrierUniforms.uMid.value = audioMetrics.mid;
    this.barrierUniforms.uTreble.value = audioMetrics.treble;
    this.barrierUniforms.uBeatPulse.value = audioMetrics.beatPulse;
    this.barrierUniforms.uEnergy.value = audioMetrics.energy;

    if (sim) {
      const centerLane = sim.currentLaneRounded;
      let instanceCount = 0;

      for (const wave of sim.waves) {
        const lanes = getWaveBarrierLanes(wave, centerLane, BARRIER_HALF_SPAN_LANES);

        for (const lane of lanes) {
          if (instanceCount >= MAX_BARRIER_INSTANCES) {
            break;
          }
          const laneSpec =
            audioMetrics.spectrum[Math.abs(lane) % audioMetrics.spectrum.length] ?? 0;
          const beatScaleY =
            wave.heightScale * (0.94 + audioMetrics.beatPulse * 0.24 + laneSpec * 0.18);
          this.dummy.position.set(lane * LANE_WIDTH, 0, wave.z);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(1, beatScaleY, 1);
          this.dummy.updateMatrix();
          this.barrierMesh.setMatrixAt(instanceCount, this.dummy.matrix);
          instanceCount += 1;
        }
        if (instanceCount >= MAX_BARRIER_INSTANCES) {
          break;
        }
      }

      this.barrierMesh.count = instanceCount;
      this.barrierMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.barrierMesh.count = 0;
    }

    // Update ship, shards, and audio-reactive horizon
    this.shipVisual.update(shipX, bankAngle, speedRatio, audioMetrics.beatPulse, this.previewTime);
    if (!isPaused) {
      this.crashShards.update(dt);
      this.audioHorizon.update(dt, shipX, velocity, audioMetrics, boostFlash);
    }

    // Dynamic FOV & camera banking/shake
    const targetFov = sim
      ? Math.max(
          56,
          64 +
            Math.min(
              20,
              sim.boostTier * 4.5 +
                boostFlash * 6 +
                (sim.musicVelocityMultiplier - 1) * 12 +
                audioMetrics.beatPulse * 1.8,
            ),
        )
      : 60 + audioMetrics.beatPulse * 1.5;
    this.currentFov += (targetFov - this.currentFov) * (1 - Math.exp(-8 * dt));
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();

    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);
    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.85;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.65;

    const desiredCamX = sim ? shipX : shipX * 0.85;
    this.camera.position.x += (desiredCamX - this.camera.position.x) * (1 - Math.exp(-16 * dt));
    this.camera.position.x += shakeX;
    this.camera.position.y = (sim ? 4.45 : 4.9) + shakeY + audioMetrics.beatPulse * 0.08;
    this.camera.position.z = sim ? 8.3 : 9.4;

    const camBank = bankAngle * 0.22;
    this.camera.up.set(Math.sin(camBank), Math.cos(camBank), 0);
    this.camera.lookAt(shipX, 1.15, -28);

    // Subtle bloom pulse on beats & boosts
    if (this.composer && this.bloomPass) {
      this.bloomPass.strength = 0.22 + audioMetrics.beatPulse * 0.14 + boostFlash * 0.2;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
