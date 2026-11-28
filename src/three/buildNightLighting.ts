import * as THREE from 'three';
import { ThemeMode } from '../data/wwtpData';
import { MaterialLibrary } from './materials';

export interface NightLightingResult {
  group: THREE.Group;
  setTheme: (theme: ThemeMode) => void;
  dispose: () => void;
}

interface SpotFixtureSpec {
  id: string;
  headPos: [number, number, number];
  targetPos: [number, number, number];
  colorHex: number;
  intensity: number;
  distance: number;
  angle: number;
  penumbra: number;
  decay: number;
  coneLength: number;
  coneOpacity: number;
  castShadow: boolean;
}

function createBeamGradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  // Canvas top (y=0) maps to v=1 (cone apex at lens); bottom (y=256) maps to v=0 (far open base)
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  grad.addColorStop(0.06, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.38, 'rgba(255, 255, 255, 0.35)');
  grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.09)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// All tank floodlights are mounted cleanly under the Control House roof eave (keeping the vehicle driveway 100% clear)
const FIXTURE_SPECS: SpotFixtureSpec[] = [
  // 1. Control House South-West Eave Floodlight (aims across T01-A, T01-B, T06, T07A, T07B)
  {
    id: 'spot-west-tanks',
    headPos: [-5.1, 3.32, -4.12],
    targetPos: [-3.2, -1.5, 0.25],
    colorHex: 0xfff1d6,
    intensity: 54,
    distance: 20,
    angle: Math.PI / 3.8,
    penumbra: 0.6,
    decay: 1.4,
    coneLength: 5.8,
    coneOpacity: 0.2,
    castShadow: true,
  },
  // 2. Control House South-East Eave Floodlight (aims across T02, T03, T04, T05)
  {
    id: 'spot-east-tanks',
    headPos: [1.7, 3.32, -4.12],
    targetPos: [2.4, -1.5, 0.25],
    colorHex: 0xe0f2fe,
    intensity: 54,
    distance: 20,
    angle: Math.PI / 3.8,
    penumbra: 0.6,
    decay: 1.4,
    coneLength: 5.8,
    coneOpacity: 0.2,
    castShadow: true,
  },
  // 3. Control House West High-Bay Spotlight (EP Panel, AB04 Blowers, ChT Chemical Skid)
  {
    id: 'spot-house-west',
    headPos: [-3.2, 3.28, -5.85],
    targetPos: [-3.15, 0.2, -5.95],
    colorHex: 0xffedd5,
    intensity: 34,
    distance: 11,
    angle: Math.PI / 3.8,
    penumbra: 0.65,
    decay: 1.5,
    coneLength: 3.4,
    coneOpacity: 0.19,
    castShadow: false,
  },
  // 4. Control House East High-Bay Spotlight (FP07A Pumps, FT07 Filters, BH Scrubber)
  {
    id: 'spot-house-east',
    headPos: [0.35, 3.28, -5.95],
    targetPos: [0.3, 0.25, -6.1],
    colorHex: 0xe0f2fe,
    intensity: 34,
    distance: 11,
    angle: Math.PI / 3.8,
    penumbra: 0.65,
    decay: 1.5,
    coneLength: 3.4,
    coneOpacity: 0.19,
    castShadow: false,
  },
  // 5. South Corridor / Technical Trench Inspection Floodlight (South center eave)
  {
    id: 'spot-trench',
    headPos: [-1.7, 3.32, -4.12],
    targetPos: [-1.5, -0.25, -2.35],
    colorHex: 0xfef3c7,
    intensity: 32,
    distance: 14,
    angle: Math.PI / 4.1,
    penumbra: 0.62,
    decay: 1.45,
    coneLength: 4.3,
    coneOpacity: 0.18,
    castShadow: false,
  },
];

export function buildNightLighting(
  mats: MaterialLibrary,
  isSoftwareGl: boolean
): NightLightingResult {
  const group = new THREE.Group();
  group.name = 'NightStudioSpotlights';

  const beamTex = createBeamGradientTexture();
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  // Shared industrial fixture materials
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.72,
  });
  const finAccentMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.55,
    metalness: 0.6,
  });
  disposableMats.push(housingMat, finAccentMat);

  const spots: {
    light: THREE.SpotLight;
    maxIntensity: number;
    lensMat: THREE.MeshStandardMaterial;
    beamMesh: THREE.Mesh;
    beamMat: THREE.MeshBasicMaterial;
    beamOpacity: number;
  }[] = [];

  // Shared geometries for ceiling/eave-mounted floodlight fixtures
  const flangeGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.07, 12);
  const headHousingGeo = new THREE.BoxGeometry(0.38, 0.15, 0.22);
  const headHeatsinkGeo = new THREE.BoxGeometry(0.34, 0.11, 0.08);
  const hoodVisorGeo = new THREE.BoxGeometry(0.4, 0.025, 0.12);
  const yokeGeo = new THREE.BoxGeometry(0.44, 0.035, 0.045);
  const lensGeo = new THREE.PlaneGeometry(0.32, 0.11);
  const dropRodGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.18, 8);

  disposableGeos.push(
    flangeGeo,
    headHousingGeo,
    headHeatsinkGeo,
    hoodVisorGeo,
    yokeGeo,
    lensGeo,
    dropRodGeo
  );

  FIXTURE_SPECS.forEach((spec) => {
    // 1. Ceiling / Roof Eave Suspension Mount anchored at Control House roof soffit (Y = 3.50)
    const [hx, hy, hz] = spec.headPos;
    const ceilingPlate = new THREE.Mesh(flangeGeo, mats.castIronPump);
    ceilingPlate.position.set(hx, 3.47, hz);
    group.add(ceilingPlate);

    const rod = new THREE.Mesh(dropRodGeo, mats.inox304);
    rod.position.set(hx, (3.47 + hy) * 0.5, hz);
    group.add(rod);

    // 2. Aimed Floodlight Head Pivot (points +Z toward targetPos)
    const headPivot = new THREE.Group();
    headPivot.position.set(...spec.headPos);
    headPivot.lookAt(spec.targetPos[0], spec.targetPos[1], spec.targetPos[2]);

    const yoke = new THREE.Mesh(yokeGeo, mats.inox304);
    yoke.position.set(0, 0.06, -0.02);
    headPivot.add(yoke);

    const body = new THREE.Mesh(headHousingGeo, housingMat);
    body.castShadow = true;
    headPivot.add(body);

    const heatsink = new THREE.Mesh(headHeatsinkGeo, finAccentMat);
    heatsink.position.set(0, 0, -0.14);
    headPivot.add(heatsink);

    const visor = new THREE.Mesh(hoodVisorGeo, housingMat);
    visor.position.set(0, 0.085, 0.11);
    headPivot.add(visor);

    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: new THREE.Color(spec.colorHex),
      emissiveIntensity: 0,
      roughness: 0.15,
      metalness: 0.1,
    });
    disposableMats.push(lensMat);

    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(0, 0, 0.112);
    headPivot.add(lens);

    // 3. Soft Volumetric Light Cone along +Z from the LED lens
    const coneRadius = Math.tan(spec.angle * 0.72) * spec.coneLength;
    const coneGeo = new THREE.ConeGeometry(coneRadius, spec.coneLength, 24, 1, true);
    coneGeo.translate(0, -spec.coneLength / 2, 0);
    coneGeo.rotateX(-Math.PI / 2);
    disposableGeos.push(coneGeo);

    const beamMat = new THREE.MeshBasicMaterial({
      color: spec.colorHex,
      map: beamTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    disposableMats.push(beamMat);

    const beamMesh = new THREE.Mesh(coneGeo, beamMat);
    beamMesh.position.set(0, 0, 0.12);
    beamMesh.renderOrder = 6;
    beamMesh.visible = false;
    headPivot.add(beamMesh);

    group.add(headPivot);

    // 4. Real Three.js SpotLight
    const spot = new THREE.SpotLight(
      spec.colorHex,
      0,
      spec.distance,
      spec.angle,
      spec.penumbra,
      spec.decay
    );
    spot.position.set(...spec.headPos);
    spot.target.position.set(...spec.targetPos);
    if (spec.castShadow && !isSoftwareGl) {
      spot.castShadow = true;
      spot.shadow.mapSize.set(1024, 1024);
      spot.shadow.camera.near = 0.6;
      spot.shadow.camera.far = spec.distance;
      spot.shadow.bias = -0.0005;
      spot.shadow.normalBias = 0.02;
    }
    spot.visible = false;
    group.add(spot);
    group.add(spot.target);

    spots.push({
      light: spot,
      maxIntensity: spec.intensity,
      lensMat,
      beamMesh,
      beamMat,
      beamOpacity: spec.coneOpacity,
    });
  });

  const setTheme = (theme: ThemeMode) => {
    const isNight = theme === 'dark-studio';
    spots.forEach((s) => {
      s.light.visible = isNight;
      s.light.intensity = isNight ? s.maxIntensity : 0;
      s.lensMat.emissiveIntensity = isNight ? 2.8 : 0.0;
      s.beamMesh.visible = isNight;
      s.beamMat.opacity = isNight ? s.beamOpacity : 0;
    });
  };

  return {
    group,
    setTheme,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      beamTex.dispose();
    },
  };
}
