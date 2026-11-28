import * as THREE from 'three';
import {
  TANKS,
  TANK_CEIL_Y,
  TANK_FLOOR_Y,
  TANK_SLAB_BOT_Y,
  TANK_TOP_Y,
  TankSpec,
} from '../data/wwtpData';
import { MaterialLibrary } from './materials';

export interface WaterSurfaceHandle {
  tankId: string;
  mesh: THREE.Mesh;
  volumeMesh: THREE.Mesh;
  rimMesh: THREE.LineSegments;
  uniforms: {
    uTime: { value: number };
    uWaveAmp: { value: number };
    uWaveMode: { value: number };
    uCrestTint: { value: number };
    uSimActive: { value: number };
    uAerationGlow: { value: number };
    uAerationBoost: { value: number };
    uHotspotA: { value: THREE.Vector2 };
    uHotspotB: { value: THREE.Vector2 };
  };
  baseH: number;
  baseY: number;
  currentY: number;
  levelAmp: number;
  levelFreq: number;
  secondaryAmp: number;
  phase: number;
}

export interface TankBuildResult {
  structureGroup: THREE.Group;
  coverSlabGroup: THREE.Group;
  waterGroup: THREE.Group;
  internalsGroup: THREE.Group;
  waterSurfaces: WaterSurfaceHandle[];
  waterLevelMap: Map<string, number>;
  hitProxies: THREE.Mesh[];
  highlightBoxes: Map<string, THREE.LineSegments>;
  labelAnchors: { id: string; code: string; subLabel: string; pos: THREE.Vector3 }[];
  dispose: () => void;
}

function addBoxWithEdges(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  edgeMat: THREE.LineBasicMaterial,
  castShadow = true,
  receiveShadow = true
) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);

  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
  edges.position.set(x, y, z);
  parent.add(edges);
  return mesh;
}

function buildSlopedHopper(
  parent: THREE.Group,
  tank: TankSpec,
  mat: THREE.Material,
  edgeMat: THREE.LineBasicMaterial
) {
  // Inverted concrete fillet wedges around bottom perimeter to form a pyramid sump
  // Matches Drawing 10 (T05: 700-600-700 mm; T01-A: sloped sludge pit)
  const w = tank.xMax - tank.xMin;
  const d = tank.zMax - tank.zMin;
  const cx = (tank.xMin + tank.xMax) / 2;
  const cz = (tank.zMin + tank.zMax) / 2;
  const hopperH = tank.hasHopper === 'T05' ? 0.65 : 0.45;
  const sumpW = tank.hasHopper === 'T05' ? 0.62 : 0.72;
  const sumpD = tank.hasHopper === 'T05' ? 0.62 : 0.85;

  const sideX = (w - sumpW) / 2;
  const sideZ = (d - sumpD) / 2;

  const buildWedge = (len: number, run: number, height: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(run, 0);
    shape.lineTo(0, height);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
    geo.translate(0, 0, -len / 2);
    return geo;
  };

  // West slope
  const wGeo = buildWedge(d, sideX, hopperH);
  const wMesh = new THREE.Mesh(wGeo, mat);
  wMesh.position.set(tank.xMin, TANK_FLOOR_Y, cz);
  wMesh.receiveShadow = true;
  parent.add(wMesh);

  // East slope
  const eGeo = buildWedge(d, sideX, hopperH);
  const eMesh = new THREE.Mesh(eGeo, mat);
  eMesh.rotation.y = Math.PI;
  eMesh.position.set(tank.xMax, TANK_FLOOR_Y, cz);
  eMesh.receiveShadow = true;
  parent.add(eMesh);

  // North slope
  const nGeo = buildWedge(w, sideZ, hopperH);
  const nMesh = new THREE.Mesh(nGeo, mat);
  nMesh.rotation.y = -Math.PI / 2;
  nMesh.position.set(cx, TANK_FLOOR_Y, tank.zMin);
  nMesh.receiveShadow = true;
  parent.add(nMesh);

  // South slope
  const sGeo = buildWedge(w, sideZ, hopperH);
  const sMesh = new THREE.Mesh(sGeo, mat);
  sMesh.rotation.y = Math.PI / 2;
  sMesh.position.set(cx, TANK_FLOOR_Y, tank.zMax);
  sMesh.receiveShadow = true;
  parent.add(sMesh);

  // Subtle sump outline
  const sumpLine = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(sumpW, 0.03, sumpD)),
    edgeMat
  );
  sumpLine.position.set(cx, TANK_FLOOR_Y + 0.02, cz);
  parent.add(sumpLine);
}

interface TankHydraulicProfile {
  levelAmp: number;
  levelFreq: number;
  secondaryAmp: number;
  phase: number;
  waveMode: number;
  waveAmp: number;
  crestTint: number;
  hotspotAX: number;
  hotspotAZ: number;
  hotspotBX: number;
  hotspotBZ: number;
}

const TANK_HYDRAULIC_PROFILES: Record<string, TankHydraulicProfile> = {
  'T01-A': {
    levelAmp: 0.14,
    levelFreq: 0.55,
    secondaryAmp: 0.05,
    phase: 0.0,
    waveMode: 0,
    waveAmp: 0.036,
    crestTint: 0.25,
    hotspotAX: -5.15,
    hotspotAZ: 1.65,
    hotspotBX: -4.6,
    hotspotBZ: 1.1,
  },
  'T01-B': {
    levelAmp: 0.16,
    levelFreq: 0.55,
    secondaryAmp: 0.06,
    phase: 1.35,
    waveMode: 1,
    waveAmp: 0.032,
    crestTint: 0.24,
    hotspotAX: -4.1,
    hotspotAZ: -1.25,
    hotspotBX: -4.6,
    hotspotBZ: -1.25,
  },
  T02: {
    levelAmp: 0.22,
    levelFreq: 0.48,
    secondaryAmp: 0.06,
    phase: 2.5,
    waveMode: 2,
    waveAmp: 0.048,
    crestTint: 0.85,
    hotspotAX: 0.2,
    hotspotAZ: -1.1,
    hotspotBX: 2.72,
    hotspotBZ: -1.55,
  },
  T03: {
    levelAmp: 0.07,
    levelFreq: 0.48,
    secondaryAmp: 0.025,
    phase: 3.15,
    waveMode: 3,
    waveAmp: 0.034,
    crestTint: 0.35,
    hotspotAX: 5.15,
    hotspotAZ: -1.65,
    hotspotBX: 3.85,
    hotspotBZ: 1.65,
  },
  T04: {
    levelAmp: 0.075,
    levelFreq: 0.48,
    secondaryAmp: 0.025,
    phase: 3.7,
    waveMode: 2,
    waveAmp: 0.052,
    crestTint: 0.9,
    hotspotAX: 2.1,
    hotspotAZ: 1.35,
    hotspotBX: 1.12,
    hotspotBZ: 1.1,
  },
  T05: {
    levelAmp: 0.03,
    levelFreq: 0.48,
    secondaryAmp: 0.01,
    phase: 4.3,
    waveMode: 4,
    waveAmp: 0.015,
    crestTint: 0.28,
    hotspotAX: -0.3,
    hotspotAZ: 1.1,
    hotspotBX: -1.18,
    hotspotBZ: 0.28,
  },
  T06: {
    levelAmp: 0.065,
    levelFreq: 0.38,
    secondaryAmp: 0.02,
    phase: 0.8,
    waveMode: 5,
    waveAmp: 0.028,
    crestTint: 0.42,
    hotspotAX: -2.5,
    hotspotAZ: 1.1,
    hotspotBX: -2.8,
    hotspotBZ: 0.45,
  },
  T07A: {
    levelAmp: 0.16,
    levelFreq: 0.62,
    secondaryAmp: 0.05,
    phase: 1.9,
    waveMode: 1,
    waveAmp: 0.026,
    crestTint: 0.38,
    hotspotAX: -2.85,
    hotspotAZ: -0.55,
    hotspotBX: -3.05,
    hotspotBZ: -1.2,
  },
  T07B: {
    levelAmp: 0.15,
    levelFreq: 0.62,
    secondaryAmp: 0.05,
    phase: 4.95,
    waveMode: 1,
    waveAmp: 0.03,
    crestTint: 0.45,
    hotspotAX: -1.92,
    hotspotAZ: -1.2,
    hotspotBX: -1.92,
    hotspotBZ: -1.35,
  },
};

const WAVE_GLSL_HELPERS = /* glsl */ `
uniform float uTime;
uniform float uWaveAmp;
uniform float uWaveMode;
uniform float uCrestTint;
uniform float uSimActive;
uniform float uAerationBoost;
uniform vec2 uHotspotA;
uniform vec2 uHotspotB;
varying float vWaveCrest;
varying vec2 vWaterXZ;

float wwtpWaveHeight(vec2 p, float t) {
  float h = 0.0;
  if (uWaveMode < 0.5) {
    // 0: Raw inlet splash + rolling surge
    float dA = length(p - uHotspotA);
    h += sin(dA * 8.5 - t * 6.2) * exp(-dA * 0.85) * 0.65;
    h += sin(p.x * 2.6 + t * 2.1) * cos(p.y * 2.2 - t * 1.6) * 0.35;
  } else if (uWaveMode < 1.5) {
    // 1: Pump drawdown slosh + localized inlet/bypass jet ripple
    float dA = length(p - uHotspotA);
    h += sin(dA * 9.5 - t * 5.8) * exp(-dA * 1.1) * 0.5;
    h += sin(p.x * 2.4 + p.y * 1.7 + t * 2.3) * 0.35;
    h += cos(p.y * 3.8 - t * 3.1) * 0.2;
  } else if (uWaveMode < 2.5) {
    // 2: Vigorous fine-bubble aeration boil & choppy MBBR turbulence (amplified during Turbo Aeration Boost)
    float bt = t * (1.0 + uAerationBoost * 0.75);
    h += sin(p.x * 5.2 + bt * 5.4) * cos(p.y * 4.9 - bt * 4.7) * 0.45;
    h += sin(p.x * 8.7 - p.y * 6.3 + bt * 7.6) * 0.3;
    h += cos(p.x * 11.5 + p.y * 9.2 - bt * 8.9) * 0.2;
    float dB = length(p - uHotspotB);
    h += sin(dB * 8.0 - bt * 5.5) * exp(-dB * 1.1) * 0.2;
    h *= (1.0 + uAerationBoost * 0.85);
  } else if (uWaveMode < 3.5) {
    // 3: Anoxic twin-mixer vortex swirl & drift toward T04 overflow
    float dA = length(p - uHotspotA);
    float dB = length(p - uHotspotB);
    float angleA = atan(p.y - uHotspotA.y, p.x - uHotspotA.x);
    float angleB = atan(p.y - uHotspotB.y, p.x - uHotspotB.x);
    h += sin(angleA * 2.0 + dA * 4.5 - t * 4.8) * exp(-dA * 0.45) * 0.45;
    h += sin(angleB * 2.0 + dB * 4.5 - t * 4.8) * exp(-dB * 0.45) * 0.45;
    h += sin(p.y * 2.8 - p.x * 1.8 - t * 2.9) * 0.3;
  } else if (uWaveMode < 4.5) {
    // 4: Calm clarifier radial ripples from central D500 stilling well
    float dA = length(p - uHotspotA);
    h += sin(dA * 10.5 - t * 3.6) * exp(-dA * 0.75) * 0.7;
    h += sin(p.x * 2.2 + t * 1.4) * cos(p.y * 2.2 + t * 1.2) * 0.25;
  } else {
    // 5: Viscous sludge center aeration plume
    float dA = length(p - uHotspotA);
    h += sin(dA * 7.5 - t * 4.4) * exp(-dA * 0.95) * 0.72;
    h += cos(p.x * 3.6 + p.y * 3.1 - t * 3.0) * 0.28;
  }
  return h * uWaveAmp * mix(0.16, 1.0, uSimActive);
}
`;

export function buildTanks(mats: MaterialLibrary): TankBuildResult {
  const structureGroup = new THREE.Group();
  structureGroup.name = 'TankConcreteStructure';

  const coverSlabGroup = new THREE.Group();
  coverSlabGroup.name = 'TankCoverSlab';

  const waterGroup = new THREE.Group();
  waterGroup.name = 'TankWaterVolumes';

  const internalsGroup = new THREE.Group();
  internalsGroup.name = 'TankInternals';

  const waterSurfaces: WaterSurfaceHandle[] = [];
  const waterLevelMap = new Map<string, number>();
  const hitProxies: THREE.Mesh[] = [];
  const highlightBoxes = new Map<string, THREE.LineSegments>();
  const labelAnchors: { id: string; code: string; subLabel: string; pos: THREE.Vector3 }[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const wallH = TANK_CEIL_Y - TANK_FLOOR_Y; // 3.50m
  const wallMidY = (TANK_CEIL_Y + TANK_FLOOR_Y) / 2; // -2.00m

  // 1. Bottom foundation slab (11.40 x 0.25 x 4.60, Y = -4.00 to -3.75)
  addBoxWithEdges(
    structureGroup,
    11.4,
    0.25,
    4.6,
    0,
    (TANK_SLAB_BOT_Y + TANK_FLOOR_Y) / 2,
    0,
    mats.concreteFloor,
    mats.concreteEdgeLine,
    true,
    true
  );

  // 2. Outer Perimeter Walls
  // North outer wall (Z = -2.30 to -2.10)
  addBoxWithEdges(structureGroup, 11.4, wallH, 0.2, 0, wallMidY, -2.2, mats.concreteWall, mats.concreteEdgeLine);
  // South outer wall (Z = +2.10 to +2.30) — uses concreteFrontWall so Cutaway 7-7 hides it cleanly!
  addBoxWithEdges(
    structureGroup,
    11.4,
    wallH,
    0.2,
    0,
    wallMidY,
    2.2,
    mats.concreteFrontWall,
    mats.concreteEdgeLine,
    false,
    true
  );
  // West outer wall (X = -5.70 to -5.50)
  addBoxWithEdges(structureGroup, 0.2, wallH, 4.2, -5.6, wallMidY, 0, mats.concreteWall, mats.concreteEdgeLine);
  // East outer wall (X = +5.50 to +5.70)
  addBoxWithEdges(structureGroup, 0.2, wallH, 4.2, 5.6, wallMidY, 0, mats.concreteWall, mats.concreteEdgeLine);

  // 3. Longitudinal Center Partition Wall (Z = -0.10 to +0.10, X = -5.50 to +3.50)
  addBoxWithEdges(structureGroup, 9.0, wallH, 0.2, -1.0, wallMidY, 0, mats.concreteWall, mats.concreteEdgeLine);

  // 4. Transverse Partition Walls — South Row (Z = +0.10 to +2.10)
  // Between T01-A & T06 (X = -3.70 to -3.50)
  addBoxWithEdges(structureGroup, 0.2, wallH, 2.0, -3.6, wallMidY, 1.1, mats.concreteWall, mats.concreteEdgeLine);
  // Between T06 & T05 (X = -1.50 to -1.30)
  addBoxWithEdges(structureGroup, 0.2, wallH, 2.0, -1.4, wallMidY, 1.1, mats.concreteWall, mats.concreteEdgeLine);
  // Between T05 & T04 (X = +0.70 to +0.90)
  addBoxWithEdges(structureGroup, 0.2, wallH, 2.0, 0.8, wallMidY, 1.1, mats.concreteWall, mats.concreteEdgeLine);

  // 5. Transverse Partition Walls — North Row (Z = -2.10 to -0.10)
  // Between T01-B & T07A (X = -3.70 to -3.50)
  addBoxWithEdges(structureGroup, 0.2, wallH, 2.0, -3.6, wallMidY, -1.1, mats.concreteWall, mats.concreteEdgeLine);
  // Between T07A & T07B (X = -2.558 to -2.408, thickness 150 mm)
  addBoxWithEdges(structureGroup, 0.15, wallH, 2.0, -2.483, wallMidY, -1.1, mats.concreteWall, mats.concreteEdgeLine);
  // Between T07B & T02 (X = -1.434 to -1.244, thickness 190 mm)
  addBoxWithEdges(structureGroup, 0.19, wallH, 2.0, -1.339, wallMidY, -1.1, mats.concreteWall, mats.concreteEdgeLine);

  // 6. Full-Width Partition Wall separating T02/T04 from T03 (X = +3.30 to +3.50, Z = -2.10 to +2.10)
  addBoxWithEdges(structureGroup, 0.2, wallH, 4.2, 3.4, wallMidY, 0, mats.concreteWall, mats.concreteEdgeLine);

  // 7. Top Cover Slab (+0.000 to -0.250) with Stainless Steel Maintenance Manhole Covers
  addBoxWithEdges(
    coverSlabGroup,
    11.4,
    0.25,
    4.6,
    0,
    (TANK_CEIL_Y + TANK_TOP_Y) / 2,
    0,
    mats.concreteSlabTop,
    mats.concreteEdgeLine,
    false,
    true
  );

  // Manhole covers matching Drawing 4 & Drawing 13
  const manholePositions: [number, number, number][] = [
    [-4.95, 1.45, 0.34], // T01-A
    [-4.1, -1.45, 0.34], // T01-B
    [-3.03, -1.45, 0.3], // T07A
    [-1.92, -1.45, 0.3], // T07B
    [-2.5, 1.45, 0.34], // T06
    [-0.3, 1.1, 0.42], // T05 center access
    [1.6, 1.45, 0.36], // T04
    [2.75, -1.45, 0.36], // T02 pumps
    [-0.75, -1.45, 0.34], // T02 west
    [4.95, 1.45, 0.34], // T03 south mixer
    [4.95, -1.45, 0.34], // T03 north mixer
  ];

  // Flush traffic-rated recessed manhole covers (Nắp thăm âm sàn chịu tải xe — bằng cốt +0.000)
  manholePositions.forEach(([mx, mz, mr]) => {
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(mr + 0.04, mr + 0.05, 0.024, 20),
      mats.inox304
    );
    rim.position.set(mx, TANK_TOP_Y + 0.004, mz);
    coverSlabGroup.add(rim);

    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(mr, mr, 0.018, 20),
      mats.gratingMetal
    );
    lid.position.set(mx, TANK_TOP_Y + 0.009, mz);
    coverSlabGroup.add(lid);
  });

  // 8. Per-Tank Hoppers, Water Volumes, Special Internals, Hit Proxies & Highlights
  TANKS.forEach((tank, idx) => {
    const w = tank.xMax - tank.xMin;
    const d = tank.zMax - tank.zMin;
    const cx = (tank.xMin + tank.xMax) / 2;
    const cz = (tank.zMin + tank.zMax) / 2;

    if (tank.hasHopper) {
      buildSlopedHopper(structureGroup, tank, mats.concreteFloor, mats.concreteEdgeLine);
    }

    const profile = TANK_HYDRAULIC_PROFILES[tank.id] ?? {
      levelAmp: 0.08,
      levelFreq: 0.5,
      secondaryAmp: 0.02,
      phase: idx * 0.9,
      waveMode: 1,
      waveAmp: 0.025,
      crestTint: 0.35,
      hotspotAX: cx,
      hotspotAZ: cz,
      hotspotBX: cx,
      hotspotBZ: cz,
    };

    const aerationGlow =
      tank.id === 'T02' || tank.id === 'T04' ? 1.0 : tank.id === 'T03' ? 0.65 : tank.id === 'T06' ? 0.4 : 0.12;

    const uniforms = {
      uTime: { value: 0 },
      uWaveAmp: { value: profile.waveAmp },
      uWaveMode: { value: profile.waveMode },
      uCrestTint: { value: profile.crestTint },
      uSimActive: { value: 1.0 },
      uAerationGlow: { value: aerationGlow },
      uAerationBoost: { value: 0.0 },
      uHotspotA: { value: new THREE.Vector2(profile.hotspotAX - cx, profile.hotspotAZ - cz) },
      uHotspotB: { value: new THREE.Vector2(profile.hotspotBX - cx, profile.hotspotBZ - cz) },
    };

    // Bottom-pivoted water volume inside tank so scaling Y keeps bottom pinned to floor
    const waterH = tank.wlM;
    const waterTopY = TANK_FLOOR_Y + waterH;
    const waterGeo = new THREE.BoxGeometry(w - 0.04, waterH, d - 0.04);
    waterGeo.translate(0, waterH / 2, 0);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: tank.waterColor,
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: tank.waterOpacity,
      depthWrite: false,
    });
    waterMat.customProgramCacheKey = () => 'wwtp-water-volume-v1';
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uSimActive = uniforms.uSimActive;
      shader.uniforms.uAerationGlow = uniforms.uAerationGlow;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          varying vec3 vWaterLocalPos;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          vWaterLocalPos = position;
          `
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uTime;
          uniform float uSimActive;
          uniform float uAerationGlow;
          varying vec3 vWaterLocalPos;
          `
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          #include <color_fragment>
          float hNorm = clamp(vWaterLocalPos.y / ${waterH.toFixed(2)}, 0.0, 1.0);
          // Rising underwater caustic shafts & depth gradient
          float shaftA = sin(vWaterLocalPos.x * 5.8 + vWaterLocalPos.z * 4.4 - uTime * 2.1);
          float shaftB = cos(vWaterLocalPos.y * 4.2 - uTime * 3.6 + vWaterLocalPos.x * 3.1);
          float underwaterShimmer = pow(clamp(0.5 + 0.5 * shaftA * shaftB, 0.0, 1.0), 2.5);
          float aerationTint = underwaterShimmer * uAerationGlow * uSimActive;
          diffuseColor.rgb = mix(diffuseColor.rgb * (0.85 + hNorm * 0.22), vec3(0.75, 0.95, 1.0), aerationTint * 0.34);
          `
        );
    };

    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(cx, TANK_FLOOR_Y + 0.02, cz);
    waterMesh.renderOrder = 2;
    waterGroup.add(waterMesh);
    disposableGeos.push(waterGeo);
    disposableMats.push(waterMat);

    // Subdivided PBR water surface with GPU vertex waves + dynamic normal perturbation + caustics
    const segX = Math.max(14, Math.round(w * 7));
    const segZ = Math.max(14, Math.round(d * 7));
    const surfGeo = new THREE.PlaneGeometry(w - 0.05, d - 0.05, segX, segZ);
    surfGeo.rotateX(-Math.PI / 2);

    const surfMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(tank.waterColor).lerp(new THREE.Color(0xffffff), 0.28),
      roughness: 0.08,
      metalness: 0.22,
      transparent: true,
      opacity: Math.min(0.9, tank.waterOpacity + 0.22),
      depthWrite: false,
    });
    surfMat.customProgramCacheKey = () => 'wwtp-water-wave-v2';
    surfMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uWaveAmp = uniforms.uWaveAmp;
      shader.uniforms.uWaveMode = uniforms.uWaveMode;
      shader.uniforms.uCrestTint = uniforms.uCrestTint;
      shader.uniforms.uSimActive = uniforms.uSimActive;
      shader.uniforms.uAerationGlow = uniforms.uAerationGlow;
      shader.uniforms.uAerationBoost = uniforms.uAerationBoost;
      shader.uniforms.uHotspotA = uniforms.uHotspotA;
      shader.uniforms.uHotspotB = uniforms.uHotspotB;

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${WAVE_GLSL_HELPERS}`)
        .replace(
          '#include <beginnormal_vertex>',
          /* glsl */ `
          #include <beginnormal_vertex>
          float _wH = wwtpWaveHeight(position.xz, uTime);
          float _wHx = wwtpWaveHeight(position.xz + vec2(0.06, 0.0), uTime);
          float _wHz = wwtpWaveHeight(position.xz + vec2(0.0, 0.06), uTime);
          objectNormal = normalize(vec3((_wH - _wHx) / 0.06, 1.0, (_wH - _wHz) / 0.06));
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          transformed.y += _wH;
          vWaveCrest = _wH / max(uWaveAmp, 0.001);
          vWaterXZ = position.xz;
          `
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uTime;
          uniform float uCrestTint;
          uniform float uSimActive;
          uniform float uAerationGlow;
          uniform float uAerationBoost;
          varying float vWaveCrest;
          varying vec2 vWaterXZ;

          float wwtpCaustic(vec2 p, float t) {
            vec2 uv1 = p * 3.8 + vec2(t * 0.45, -t * 0.38);
            vec2 uv2 = p * 5.2 - vec2(t * 0.34, t * 0.52);
            float c1 = sin(uv1.x + sin(uv1.y * 1.4)) * cos(uv1.y + cos(uv1.x * 1.3));
            float c2 = sin(uv2.x * 1.2 - cos(uv2.y)) * cos(uv2.y * 1.1 + sin(uv2.x));
            return pow(clamp(0.5 + 0.5 * (c1 * 0.55 + c2 * 0.45), 0.0, 1.0), 3.0);
          }
          `
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          #include <color_fragment>
          float crestMix = clamp(vWaveCrest * 0.42 + 0.1, 0.0, 0.52) * uCrestTint;
          float caustic = wwtpCaustic(vWaterXZ, uTime * (1.0 + uAerationBoost * 0.9)) * uSimActive;
          float fizzWave = sin(vWaterXZ.x * 27.0 + uTime * (7.2 + uAerationBoost * 9.0)) * cos(vWaterXZ.y * 29.0 - uTime * (6.4 + uAerationBoost * 8.5));
          float fizz = pow(clamp(fizzWave, 0.0, 1.0), 3.2 - uAerationBoost * 0.9) * uAerationGlow * (1.0 + uAerationBoost * 1.45) * uSimActive;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.98, 1.0), clamp(crestMix + caustic * 0.24 + fizz * 0.46, 0.0, 0.9));
          diffuseColor.a = clamp(diffuseColor.a + caustic * 0.06 + fizz * 0.16, 0.0, 0.97);
          `
        );
    };

    const surfMesh = new THREE.Mesh(surfGeo, surfMat);
    surfMesh.position.set(cx, waterTopY, cz);
    surfMesh.renderOrder = 3;
    waterGroup.add(surfMesh);
    disposableGeos.push(surfGeo);
    disposableMats.push(surfMat);

    // Crisp waterline meniscus rim tracking water height against concrete walls
    const rimPlaneGeo = new THREE.PlaneGeometry(w - 0.04, d - 0.04);
    rimPlaneGeo.rotateX(-Math.PI / 2);
    const rimGeo = new THREE.EdgesGeometry(rimPlaneGeo);
    rimPlaneGeo.dispose();
    const isSludgeOrRaw = tank.id === 'T01-A' || tank.id === 'T01-B' || tank.id === 'T06';
    const rimMat = new THREE.LineBasicMaterial({
      color: isSludgeOrRaw ? 0xfef3c7 : 0xe0f2fe,
      transparent: true,
      opacity: 0.78,
    });
    const rimMesh = new THREE.LineSegments(rimGeo, rimMat);
    rimMesh.position.set(cx, waterTopY + 0.008, cz);
    rimMesh.renderOrder = 4;
    waterGroup.add(rimMesh);
    disposableGeos.push(rimGeo);
    disposableMats.push(rimMat);

    waterLevelMap.set(tank.id, waterTopY);
    waterSurfaces.push({
      tankId: tank.id,
      mesh: surfMesh,
      volumeMesh: waterMesh,
      rimMesh,
      uniforms,
      baseH: waterH,
      baseY: waterTopY,
      currentY: waterTopY,
      levelAmp: profile.levelAmp,
      levelFreq: profile.levelFreq,
      secondaryAmp: profile.secondaryAmp,
      phase: profile.phase,
    });

    // Special Internals per tank
    if (tank.id === 'T01-A') {
      // Trash basket SC01 suspended beneath inlet pipe
      const basketGroup = new THREE.Group();
      const basketMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.55, 0.45),
        mats.inoxMeshCage
      );
      basketMesh.position.set(tank.xMin + 0.35, TANK_FLOOR_Y + 2.15, tank.zMax - 0.35);
      basketGroup.add(basketMesh);
      const frame = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.46, 0.56, 0.46)),
        new THREE.LineBasicMaterial({ color: 0xe2e8f0 })
      );
      frame.position.copy(basketMesh.position);
      basketGroup.add(frame);
      internalsGroup.add(basketGroup);
    }

    if (tank.id === 'T05') {
      // Central Stilling Well Inox 304 (D500 x H1200 mm) + Support Brackets + Sawtooth Weir
      const wellGroup = new THREE.Group();
      const wellTopY = waterTopY + 0.12;
      const wellTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.25, 1.2, 24, 1, true),
        mats.inox304
      );
      wellTube.material = mats.inox304.clone();
      (wellTube.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      wellTube.position.set(cx, wellTopY - 0.6, cz);
      wellGroup.add(wellTube);

      // 4 stainless support arms anchoring central well to walls
      const arm1 = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.04, 0.05), mats.inox304);
      arm1.position.set(cx, wellTopY - 0.04, cz);
      wellGroup.add(arm1);
      const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, d - 0.08), mats.inox304);
      arm2.position.set(cx, wellTopY - 0.04, cz);
      wellGroup.add(arm2);

      // Perimeter sawtooth collection launder (Máng răng cưa) along North/West edges of T05
      const launderH = 0.18;
      const launderW = 0.16;
      const northLaunder = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.12, launderH, launderW),
        mats.inox304
      );
      northLaunder.position.set(cx, waterTopY - 0.04, tank.zMin + launderW / 2 + 0.04);
      wellGroup.add(northLaunder);

      const westLaunder = new THREE.Mesh(
        new THREE.BoxGeometry(launderW, launderH, d - 0.24),
        mats.inox304
      );
      westLaunder.position.set(tank.xMin + launderW / 2 + 0.04, waterTopY - 0.04, cz);
      wellGroup.add(westLaunder);

      // Baffle plate / weir teeth visual trim
      const weirTrim = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.14, 0.035, 0.02),
        mats.pipeClean
      );
      weirTrim.position.set(cx, waterTopY + 0.06, tank.zMin + launderW + 0.04);
      wellGroup.add(weirTrim);

      internalsGroup.add(wellGroup);
    }

    if (tank.id === 'T02') {
      // Inox 304 8x8mm protective screen cage around WP02-A/B pumps (East corner of T02)
      const cage = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), mats.inoxMeshCage);
      cage.position.set(tank.xMax - 0.6, TANK_FLOOR_Y + 0.48, tank.zMin + 0.6);
      internalsGroup.add(cage);
      const cageFrame = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.96, 0.96, 0.96)),
        new THREE.LineBasicMaterial({ color: 0x94a3b8 })
      );
      cageFrame.position.copy(cage.position);
      internalsGroup.add(cageFrame);
    }

    if (tank.id === 'T04') {
      // Inox 304 8x8mm protective screen cage around WP04-A/B pumps (West side of T04)
      const cage = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 0.9), mats.inoxMeshCage);
      cage.position.set(tank.xMin + 0.55, TANK_FLOOR_Y + 0.48, tank.zMin + 0.6);
      internalsGroup.add(cage);
      const cageFrame = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.91, 0.96, 0.91)),
        new THREE.LineBasicMaterial({ color: 0x94a3b8 })
      );
      cageFrame.position.copy(cage.position);
      internalsGroup.add(cageFrame);
    }

    // Invisible raycast hit proxy for clean click selection
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.06, wallH - 0.1, d - 0.06),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    proxy.position.set(cx, wallMidY, cz);
    proxy.userData.entityId = tank.id;
    hitProxies.push(proxy);
    structureGroup.add(proxy);

    // Selection highlight wireframe box
    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.04, wallH + 0.08, d + 0.04));
    const hlMat = new THREE.LineBasicMaterial({ color: 0x0284c7 });
    const hlLines = new THREE.LineSegments(hlGeo, hlMat);
    hlLines.position.set(cx, wallMidY, cz);
    hlLines.visible = false;
    highlightBoxes.set(tank.id, hlLines);
    structureGroup.add(hlLines);

    // 3D DOM callout anchor above tank center
    labelAnchors.push({
      id: tank.id,
      code: tank.code,
      subLabel: `WL ${tank.wlM.toFixed(2)}m`,
      pos: new THREE.Vector3(cx, TANK_TOP_Y + 0.32, cz),
    });
  });

  return {
    structureGroup,
    coverSlabGroup,
    waterGroup,
    internalsGroup,
    waterSurfaces,
    waterLevelMap,
    hitProxies,
    highlightBoxes,
    labelAnchors,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
