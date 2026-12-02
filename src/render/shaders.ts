import * as THREE from 'three';

export interface GridShaderUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uTravelDistance: THREE.IUniform<number>;
  uLaneWidth: THREE.IUniform<number>;
  uShipX: THREE.IUniform<number>;
  uBass: THREE.IUniform<number>;
  uMid: THREE.IUniform<number>;
  uTreble: THREE.IUniform<number>;
  uBeatPulse: THREE.IUniform<number>;
  uEnergy: THREE.IUniform<number>;
  uSpectrum: THREE.IUniform<number[]>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uSecondaryColor: THREE.IUniform<THREE.Color>;
  uBgColor: THREE.IUniform<THREE.Color>;
}

export function createGridMaterial(laneWidth: number): {
  material: THREE.ShaderMaterial;
  uniforms: GridShaderUniforms;
} {
  const uniforms: GridShaderUniforms = {
    uTime: { value: 0 },
    uTravelDistance: { value: 0 },
    uLaneWidth: { value: laneWidth },
    uShipX: { value: 0 },
    uBass: { value: 0 },
    uMid: { value: 0 },
    uTreble: { value: 0 },
    uBeatPulse: { value: 0 },
    uEnergy: { value: 0 },
    uSpectrum: { value: [0, 0, 0, 0, 0, 0, 0, 0] },
    uAccentColor: { value: new THREE.Color('#00f0ff') },
    uSecondaryColor: { value: new THREE.Color('#38bdf8') },
    uBgColor: { value: new THREE.Color('#03121c') },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;

      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uTravelDistance;
      uniform float uLaneWidth;
      uniform float uShipX;
      uniform float uBass;
      uniform float uMid;
      uniform float uTreble;
      uniform float uBeatPulse;
      uniform float uEnergy;
      uniform float uSpectrum[8];
      uniform vec3 uAccentColor;
      uniform vec3 uSecondaryColor;
      uniform vec3 uBgColor;

      varying vec3 vWorldPos;

      float sampleBand(float dividerId) {
        int band = int(mod(abs(dividerId), 8.0));
        float val = 0.0;
        for (int i = 0; i < 8; i++) {
          if (i == band) {
            val = uSpectrum[i];
          }
        }
        return val;
      }

      void main() {
        // Lane dividers sit halfway between integer lane centers: (n + 0.5) * uLaneWidth
        float laneSpaceX = vWorldPos.x / uLaneWidth;
        float dividerId = floor(laneSpaceX);
        float laneBand = sampleBand(dividerId);

        float distToLaneEdge = abs(fract(laneSpaceX) - 0.5);
        float fwX = max(fwidth(laneSpaceX), 0.002);
        float aaFadeX = 1.0 - smoothstep(0.18, 0.52, fwX);

        // Lane line thickness and halo react directly to per-lane frequency & beat pulse
        float lineWidthScale = 1.65 + uBass * 0.95 + laneBand * 0.9;
        float lineX = (1.0 - smoothstep(0.0, fwX * lineWidthScale, distToLaneEdge)) * aaFadeX;
        float haloDecay = 28.0 - (uBeatPulse * 9.0 + laneBand * 7.0);
        float glowX = exp(-distToLaneEdge * max(8.0, haloDecay)) * (0.14 + laneBand * 0.28) * aaFadeX;

        // Scrolling transverse speed lines along Z reacting to mid & treble
        float zCoord = (vWorldPos.z - uTravelDistance) / (uLaneWidth * 2.5);
        float distToZEdge = abs(fract(zCoord) - 0.5);
        float fwZ = max(fwidth(zCoord), 0.002);
        float aaFadeZ = 1.0 - smoothstep(0.18, 0.52, fwZ);
        float lineZ = (1.0 - smoothstep(0.0, fwZ * (1.5 + uTreble * 0.8), distToZEdge)) * aaFadeZ;

        // Traveling beat shockwave & harmonic pulse along the lanes
        float distZ = max(0.0, -vWorldPos.z);
        float shockwave = pow(0.5 + 0.5 * sin(distZ * 0.14 - uTime * 10.5), 4.0) * (uBeatPulse * 0.75 + uBass * 0.45);
        float pulseWave = 0.5 + 0.5 * sin(vWorldPos.z * 0.085 + uTime * 7.0);

        // Subtle spotlight corridor beneath the ship
        float lateralFromShip = abs(vWorldPos.x - uShipX);
        float shipCorridor = exp(-lateralFromShip * lateralFromShip * 0.14) * (0.12 + uEnergy * 0.18);

        float laneResponse = 0.42 + uBass * 0.45 + laneBand * 0.65 + shockwave;
        float crossResponse = 0.18 + uMid * 0.35 + uTreble * 0.25 + shockwave * 0.45;
        float gridIntensity = (lineX + glowX) * laneResponse + lineZ * crossResponse;

        float accentLum = dot(uAccentColor, vec3(0.299, 0.587, 0.114));
        float darkAccent = 1.0 - smoothstep(0.0, 0.12, accentLum);

        vec3 lineColor = mix(uAccentColor, uSecondaryColor, clamp(0.25 * pulseWave + laneBand * 0.45, 0.0, 0.75));
        vec3 darkLineColor = mix(uAccentColor, uSecondaryColor * 0.72, clamp(0.35 + 0.35 * pulseWave + 0.45 * laneBand, 0.0, 1.0));
        lineColor = mix(lineColor, darkLineColor, darkAccent);

        vec3 baseFloor = uBgColor * (0.62 + shipCorridor);
        baseFloor = mix(baseFloor, uAccentColor * (0.5 + shipCorridor), darkAccent * 0.82);

        vec3 color = baseFloor + lineColor * gridIntensity * 0.76;
        vec3 corridorTint = mix(uAccentColor, uSecondaryColor * 0.32, darkAccent);
        color += corridorTint * shipCorridor * 0.28;

        // Smooth distance fog into horizon background
        float fogFactor = smoothstep(85.0, 275.0, distZ);
        float lateralFog = smoothstep(180.0, 350.0, lateralFromShip);
        float totalFog = clamp(max(fogFactor, lateralFog), 0.0, 1.0);

        color = mix(color, uBgColor, totalFog);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });

  return { material, uniforms };
}

export interface BarrierShaderUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uBass: THREE.IUniform<number>;
  uMid: THREE.IUniform<number>;
  uTreble: THREE.IUniform<number>;
  uBeatPulse: THREE.IUniform<number>;
  uEnergy: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uSecondaryColor: THREE.IUniform<THREE.Color>;
  uBgColor: THREE.IUniform<THREE.Color>;
}

export function createBarrierMaterial(): {
  material: THREE.ShaderMaterial;
  uniforms: BarrierShaderUniforms;
} {
  const uniforms: BarrierShaderUniforms = {
    uTime: { value: 0 },
    uBass: { value: 0 },
    uMid: { value: 0 },
    uTreble: { value: 0 },
    uBeatPulse: { value: 0 },
    uEnergy: { value: 0 },
    uAccentColor: { value: new THREE.Color('#00f0ff') },
    uSecondaryColor: { value: new THREE.Color('#38bdf8') },
    uBgColor: { value: new THREE.Color('#03121c') },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying float vDepth;
      varying float vWorldX;

      void main() {
        vUv = uv;
        vNormalDir = normalize(mat3(instanceMatrix) * normal);
        vec4 worldPosition = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vDepth = max(0.0, -worldPosition.z);
        vWorldX = worldPosition.x;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBass;
      uniform float uMid;
      uniform float uTreble;
      uniform float uBeatPulse;
      uniform float uEnergy;
      uniform vec3 uAccentColor;
      uniform vec3 uSecondaryColor;
      uniform vec3 uBgColor;

      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying float vDepth;
      varying float vWorldX;

      void main() {
        vec2 edgeDist = min(vUv, 1.0 - vUv);
        float minEdge = min(edgeDist.x, edgeDist.y);

        // Audio-reactive edge thickness and pure level-accent glow (no white washout)
        float edgeWidth = 0.08 + uBeatPulse * 0.035;
        float edgeGlow = 1.0 - smoothstep(0.015, edgeWidth, minEdge);

        // Vertical sound-reactive energy wave sweeping through each barrier monolith
        float wavePhase = vUv.y * 5.0 - uTime * 5.5 + vWorldX * 0.12;
        float innerScan = pow(0.5 + 0.5 * sin(wavePhase), 3.0) * (0.14 + uMid * 0.36 + uTreble * 0.22);

        float accentLum = dot(uAccentColor, vec3(0.299, 0.587, 0.114));
        float darkAccent = 1.0 - smoothstep(0.0, 0.12, accentLum);

        vec3 accentShade = mix(uAccentColor, uSecondaryColor, 0.25 * uMid);
        vec3 darkRimShade = mix(uAccentColor, uSecondaryColor * 0.85, 0.65 + 0.25 * uMid);
        vec3 effectiveShade = mix(accentShade, darkRimShade, darkAccent);

        vec3 coreColor = mix(uBgColor * 0.72, uAccentColor * 0.16, 0.32 + abs(vNormalDir.y) * 0.35 + uBass * 0.28);
        coreColor = mix(coreColor, uAccentColor, darkAccent * 0.94);
        coreColor += effectiveShade * innerScan * mix(1.0, 0.55, darkAccent);

        // Strictly level accent color glow scaled cleanly by beat pulse & bass
        float edgeIntensity = 0.62 + uBeatPulse * 0.52 + uBass * 0.28 + uEnergy * 0.18;
        vec3 rimColor = effectiveShade * edgeIntensity;

        vec3 color = mix(coreColor, rimColor, edgeGlow);

        // Fade cleanly from far spawn Z
        float fog = smoothstep(185.0, 265.0, vDepth);
        color = mix(color, uBgColor, fog);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });

  return { material, uniforms };
}
