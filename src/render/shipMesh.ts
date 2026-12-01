import * as THREE from 'three';

export interface ShipVisual {
  readonly root: THREE.Group;
  setTheme(accentHex: string, secondaryHex: string): void;
  update(
    shipX: number,
    bankAngle: number,
    speedRatio: number,
    beatPulse: number,
    timeSec: number,
  ): void;
}

export function createShipVisual(): ShipVisual {
  const root = new THREE.Group();

  // Sleek minimalist delta-wing interceptor built with crisp geometric faces
  const hullPositions = new Float32Array([
    // Top left wing
    0, 0.22, -1.38, -1.08, -0.05, 0.85, 0, 0.34, 0.65,
    // Top right wing
    0, 0.22, -1.38, 0, 0.34, 0.65, 1.08, -0.05, 0.85,
    // Bottom left wing
    0, 0.22, -1.38, 0, -0.14, 0.65, -1.08, -0.05, 0.85,
    // Bottom right wing
    0, 0.22, -1.38, 1.08, -0.05, 0.85, 0, -0.14, 0.65,
    // Rear left face
    0, 0.34, 0.65, -1.08, -0.05, 0.85, 0, -0.14, 0.65,
    // Rear right face
    0, 0.34, 0.65, 0, -0.14, 0.65, 1.08, -0.05, 0.85,
  ]);

  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.BufferAttribute(hullPositions, 3));
  hullGeo.computeVertexNormals();

  const hullMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#09131d'),
    roughness: 0.25,
    metalness: 0.78,
    emissive: new THREE.Color('#00f0ff'),
    emissiveIntensity: 0.14,
  });

  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  root.add(hullMesh);

  // Crisp glowing wireframe edges
  const edgesGeo = new THREE.EdgesGeometry(hullGeo, 8);
  const edgeMat = new THREE.LineBasicMaterial({
    color: new THREE.Color('#00f0ff'),
    transparent: true,
    opacity: 0.95,
  });
  const wireframe = new THREE.LineSegments(edgesGeo, edgeMat);
  wireframe.scale.setScalar(1.008);
  root.add(wireframe);

  // Glowing central dorsal spine fin
  const spineGeo = new THREE.BoxGeometry(0.1, 0.28, 1.3);
  const spineMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#38bdf8'),
    transparent: true,
    opacity: 0.82,
  });
  const spineMesh = new THREE.Mesh(spineGeo, spineMat);
  spineMesh.position.set(0, 0.28, 0.08);
  root.add(spineMesh);

  // Glowing thruster cone at rear
  const thrusterGeo = new THREE.ConeGeometry(0.24, 0.9, 6);
  thrusterGeo.rotateX(Math.PI / 2);
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#38bdf8'),
    transparent: true,
    opacity: 0.9,
  });
  const thruster = new THREE.Mesh(thrusterGeo, thrusterMat);
  thruster.position.set(0, 0.08, 1.05);
  root.add(thruster);

  // Wingtip beacon points
  const tipGeo = new THREE.BoxGeometry(0.08, 0.08, 0.35);
  const tipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#00f0ff') });
  const leftTip = new THREE.Mesh(tipGeo, tipMat);
  leftTip.position.set(-1.05, -0.02, 0.76);
  const rightTip = new THREE.Mesh(tipGeo, tipMat);
  rightTip.position.set(1.05, -0.02, 0.76);
  root.add(leftTip, rightTip);

  root.position.set(0, 0.58, 0);

  return {
    root,
    setTheme(accentHex: string, secondaryHex: string): void {
      hullMat.emissive.set(accentHex);
      edgeMat.color.set(accentHex);
      spineMat.color.set(secondaryHex);
      tipMat.color.set(accentHex);
      thrusterMat.color.set(secondaryHex);
    },
    update(
      shipX: number,
      bankAngle: number,
      speedRatio: number,
      beatPulse: number,
      timeSec: number,
    ): void {
      root.position.x = shipX;
      root.position.y = 0.56 + Math.sin(timeSec * 5.2) * 0.045 + beatPulse * 0.04;
      root.rotation.z = bankAngle;
      root.rotation.x = -0.03 * speedRatio;
      const thrustScale =
        0.85 + speedRatio * 0.45 + beatPulse * 0.45 + Math.sin(timeSec * 42) * 0.1;
      thruster.scale.set(1, 1, thrustScale);
      spineMat.opacity = 0.65 + beatPulse * 0.3;
      edgeMat.opacity = 0.78 + beatPulse * 0.22;
      hullMat.emissiveIntensity = 0.12 + beatPulse * 0.22;
    },
  };
}

interface Shard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
}

export class CrashShardSystem {
  readonly group = new THREE.Group();
  private readonly shards: Shard[] = [];
  private active = false;
  private material: THREE.MeshBasicMaterial;

  constructor(count = 28) {
    const geo = new THREE.TetrahedronGeometry(0.24, 0);
    this.material = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#00f0ff'),
      wireframe: false,
      transparent: true,
      opacity: 1,
    });

    for (let i = 0; i < count; i += 1) {
      const mesh = new THREE.Mesh(geo, this.material);
      mesh.visible = false;
      this.group.add(mesh);
      this.shards.push({
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
      });
    }
  }

  trigger(originX: number, accentHex: string): void {
    this.active = true;
    this.material.color.set(accentHex);
    this.material.opacity = 1;

    this.shards.forEach((s, i) => {
      const angle = (i / this.shards.length) * Math.PI * 2 + Math.random() * 0.4;
      const spread = 8 + Math.random() * 20;
      s.mesh.visible = true;
      s.mesh.position.set(originX + (Math.random() - 0.5) * 0.6, 0.55, (Math.random() - 0.5) * 0.6);
      s.mesh.scale.setScalar(0.6 + Math.random() * 1.1);
      s.vel.set(Math.cos(angle) * spread, 4 + Math.random() * 14, -4 + (Math.random() - 0.5) * 16);
      s.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
      );
    });
  }

  reset(): void {
    this.active = false;
    for (const s of this.shards) {
      s.mesh.visible = false;
    }
  }

  update(dt: number): void {
    if (!this.active) {
      return;
    }
    this.material.opacity = Math.max(0, this.material.opacity - dt * 0.65);
    for (const s of this.shards) {
      s.vel.y -= 24 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.mesh.position.y < 0.1) {
        s.mesh.position.y = 0.1;
        s.vel.y = Math.abs(s.vel.y) * 0.42;
      }
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
    }
    if (this.material.opacity <= 0.01) {
      this.reset();
    }
  }
}
