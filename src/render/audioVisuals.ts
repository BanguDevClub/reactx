import * as THREE from 'three';
import type { AudioVisualMetrics } from '../audio/audioEngine.ts';

const EQUALIZER_BAR_COUNT = 56;
const STREAK_COUNT = 160;
const SIDE_PYLON_COUNT = 24;

export class AudioVisualHorizon {
  readonly group = new THREE.Group();

  private readonly eqMesh: THREE.InstancedMesh;
  private readonly eqMaterial: THREE.MeshBasicMaterial;
  private readonly rings: THREE.LineSegments[] = [];
  private readonly ringMaterials: THREE.LineBasicMaterial[] = [];

  private readonly pylonMesh: THREE.InstancedMesh;
  private readonly pylonMaterial: THREE.MeshBasicMaterial;
  private readonly pylonSeeds: { side: -1 | 1; xDist: number; zOffset: number; phase: number }[] =
    [];

  private readonly streakMesh: THREE.InstancedMesh;
  private readonly streakMaterial: THREE.MeshBasicMaterial;
  private readonly streakOffsets: { x: number; y: number; z: number; speed: number }[] = [];

  private readonly dummy = new THREE.Object3D();
  private elapsed = 0;

  constructor() {
    // 1. Panoramic Horizon Audio Equalizer Monoliths
    const barGeo = new THREE.BoxGeometry(2.2, 1, 1.4);
    barGeo.translate(0, 0.5, 0);
    this.eqMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#00f0ff'),
      transparent: true,
      opacity: 0.45,
    });
    this.eqMesh = new THREE.InstancedMesh(barGeo, this.eqMaterial, EQUALIZER_BAR_COUNT);
    this.eqMesh.frustumCulled = false;
    this.group.add(this.eqMesh);

    // 2. Concentric Pulsing Geometric Portal Rings (bass / mid / treble driven)
    const radii = [32, 54, 82];
    radii.forEach((radius, idx) => {
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color('#38bdf8'),
        transparent: true,
        opacity: 0.55,
      });
      const circleGeo = new THREE.CircleGeometry(radius, idx === 1 ? 6 : 8);
      const edges = new THREE.EdgesGeometry(circleGeo);
      const ring = new THREE.LineSegments(edges, mat);
      ring.position.set(0, 24, -238 - idx * 10);
      this.rings.push(ring);
      this.ringMaterials.push(mat);
      this.group.add(ring);
    });

    // 3. Floating Sound-Reactive Geometric Octahedra flanking the skyline
    const pylonGeo = new THREE.OctahedronGeometry(1.1, 0);
    this.pylonMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#00f0ff'),
      wireframe: true,
      transparent: true,
      opacity: 0.48,
    });
    this.pylonMesh = new THREE.InstancedMesh(pylonGeo, this.pylonMaterial, SIDE_PYLON_COUNT);
    this.pylonMesh.frustumCulled = false;
    this.group.add(this.pylonMesh);

    for (let i = 0; i < SIDE_PYLON_COUNT; i += 1) {
      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const idx = Math.floor(i / 2);
      this.pylonSeeds.push({
        side,
        xDist: 24 + (idx % 4) * 14,
        zOffset: -36 - idx * 18,
        phase: idx * 0.7,
      });
    }

    // 4. High-Speed Minimalist Particle Streaks
    const streakGeo = new THREE.BoxGeometry(0.07, 0.07, 1);
    this.streakMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0.35,
    });
    this.streakMesh = new THREE.InstancedMesh(streakGeo, this.streakMaterial, STREAK_COUNT);
    this.streakMesh.frustumCulled = false;
    this.group.add(this.streakMesh);

    for (let i = 0; i < STREAK_COUNT; i += 1) {
      this.streakOffsets.push({
        x: (Math.random() - 0.5) * 180,
        y: 1.5 + Math.random() * 44,
        z: -Math.random() * 250,
        speed: 0.7 + Math.random() * 0.8,
      });
    }
  }

  setTheme(accentHex: string, secondaryHex: string): void {
    this.eqMaterial.color.set(accentHex);
    this.pylonMaterial.color.set(secondaryHex);
    this.streakMaterial.color.set(secondaryHex);
    this.ringMaterials.forEach((mat, idx) => {
      mat.color.set(idx % 2 === 0 ? accentHex : secondaryHex);
    });
  }

  update(
    dt: number,
    shipX: number,
    velocity: number,
    metrics: AudioVisualMetrics,
    boostFlash: number,
  ): void {
    this.elapsed += dt;

    // Anchor equalizer & rings horizontally to the player so infinite lanes stay visually centered
    const half = EQUALIZER_BAR_COUNT / 2;
    const spacing = 8.4;

    for (let i = 0; i < EQUALIZER_BAR_COUNT; i += 1) {
      const symmetricIdx = Math.abs(i - half + 0.5);
      const spectrumIdx = Math.min(
        metrics.spectrum.length - 1,
        Math.floor((symmetricIdx / half) * metrics.spectrum.length),
      );
      const binVal = metrics.spectrum[spectrumIdx] ?? 0;
      const height = 6 + binVal * 64 + metrics.beatPulse * 12;

      const xOffset = (i - half + 0.5) * spacing;
      const arcZ = -232 - Math.abs(xOffset) * 0.12;

      this.dummy.position.set(shipX + xOffset, 0, arcZ);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, height, 1);
      this.dummy.updateMatrix();
      this.eqMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.eqMesh.instanceMatrix.needsUpdate = true;
    this.eqMaterial.opacity = 0.28 + metrics.energy * 0.36 + boostFlash * 0.18;

    // Update concentric geometric portal rings (bass, mid, treble bands)
    const bandValues = [metrics.bass, metrics.mid, metrics.treble];
    this.rings.forEach((ring, idx) => {
      const band = bandValues[idx] ?? metrics.energy;
      const dir = idx % 2 === 0 ? 1 : -1;
      ring.position.x = shipX;
      ring.rotation.z += dir * dt * (0.26 + band * 1.9 + idx * 0.12);
      const scale = 1 + band * (0.18 + idx * 0.05) + boostFlash * 0.12;
      ring.scale.setScalar(scale);

      const mat = this.ringMaterials[idx];
      if (mat) {
        mat.opacity = 0.26 + band * 0.52;
      }
    });

    // Update sound-reactive floating wireframe octahedra
    for (let i = 0; i < this.pylonSeeds.length; i += 1) {
      const p = this.pylonSeeds[i];
      if (!p) continue;
      const specVal = metrics.spectrum[(i * 2) % metrics.spectrum.length] ?? metrics.mid;
      const bobY = 7.5 + Math.sin(this.elapsed * 2.2 + p.phase) * 2.1 + specVal * 6.5;
      const scale = 0.85 + specVal * 1.35 + metrics.beatPulse * 0.35;

      this.dummy.position.set(shipX + p.side * p.xDist, bobY, p.zOffset);
      this.dummy.rotation.set(this.elapsed * 0.9 + p.phase, this.elapsed * 1.3 + p.phase, 0);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.pylonMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.pylonMesh.instanceMatrix.needsUpdate = true;
    this.pylonMaterial.opacity = 0.22 + metrics.mid * 0.42 + metrics.treble * 0.2;

    // Update speed particle streaks rushing past camera
    const streakLength = Math.max(1.6, velocity * 0.075 + boostFlash * 4.0);
    this.streakMaterial.opacity = Math.min(0.68, 0.18 + metrics.treble * 0.35 + boostFlash * 0.25);

    for (let i = 0; i < STREAK_COUNT; i += 1) {
      const s = this.streakOffsets[i];
      if (!s) continue;
      s.z += velocity * s.speed * dt;
      if (s.z > 16) {
        s.z = -245 - Math.random() * 25;
        s.x = (Math.random() - 0.5) * 180;
        s.y = 1.5 + Math.random() * 44;
      }

      this.dummy.position.set(shipX + s.x, s.y, s.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, streakLength);
      this.dummy.updateMatrix();
      this.streakMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.streakMesh.instanceMatrix.needsUpdate = true;
  }
}
