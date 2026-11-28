import * as THREE from 'three';
import { TANKS, TANK_FLOOR_Y } from '../data/wwtpData';
import {
  DEFAULT_PUMP_STATES,
  PumpOperationState,
  getMx03TargetVelocity,
} from '../types/pumps';
import { MaterialLibrary } from './materials';

export type FlowCircuitKey =
  | 'inlet'
  | 't01_ab'
  | 'wp01b'
  | 'wp01b_bypass'
  | 'wp02'
  | 't03_t04'
  | 'wp04_nitrate'
  | 't04_t05'
  | 'wp05_ras'
  | 'wp05_was'
  | 't05_t07a'
  | 'fp07_suction'
  | 'fp07_filter'
  | 'fp07_backwash'
  | 'air'
  | 'odor_chem';

const CIRCUIT_INDEX: Record<FlowCircuitKey, number> = {
  inlet: 0,
  t01_ab: 1,
  wp01b: 2,
  wp01b_bypass: 3,
  wp02: 4,
  t03_t04: 5,
  wp04_nitrate: 6,
  t04_t05: 7,
  wp05_ras: 8,
  wp05_was: 9,
  t05_t07a: 10,
  fp07_suction: 11,
  fp07_filter: 12,
  fp07_backwash: 13,
  air: 14,
  odor_chem: 15,
};
const CIRCUIT_COUNT = 16;

export interface FlowRoute {
  curve: THREE.CatmullRomCurve3;
  colorHex: number;
  speed: number;
  count: number;
  circuit: FlowCircuitKey;
}

export interface PipingAndSimResult {
  pipingGroup: THREE.Group;
  simulationGroup: THREE.Group;
  pipeSimGroup: THREE.Group;
  setSimActive: (activeFactor: number, aerationBoostFactor?: number) => void;
  setFlowParticlesVisible: (visible: boolean) => void;
  setTheme: (theme: 'light-bim' | 'dark-studio') => void;
  setPumpStates: (states: PumpOperationState) => void;
  updateSimulation: (
    dt: number,
    elapsed: number,
    speedMult: number,
    waterLevelMap?: Map<string, number>,
    aeroPhaseElapsed?: number,
    aerationBoostFactor?: number,
    simSpeedValue?: number
  ) => void;
  dispose: () => void;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);

function createParticleGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.32, 'rgba(224, 247, 255, 0.88)');
  grad.addColorStop(0.7, 'rgba(125, 211, 252, 0.28)');
  grad.addColorStop(1, 'rgba(125, 211, 252, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Inserts tight chamfer lead-in/lead-out points around every 90° bend so
 * parallel industrial pipes stay strictly straight and never overshoot/wobble.
 */
function buildOrthogonalPoints(raw: [number, number, number][], bendRadius = 0.065): THREE.Vector3[] {
  if (raw.length <= 2) {
    return raw.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  }
  const src = raw.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const out: THREE.Vector3[] = [src[0]];

  for (let i = 1; i < src.length - 1; i++) {
    const prev = src[i - 1];
    const curr = src[i];
    const next = src[i + 1];

    const vIn = curr.clone().sub(prev);
    const vOut = next.clone().sub(curr);
    const lenIn = vIn.length();
    const lenOut = vOut.length();
    if (lenIn < 0.01 || lenOut < 0.01) {
      out.push(curr);
      continue;
    }

    const r = Math.min(bendRadius, lenIn * 0.35, lenOut * 0.35);
    const pBefore = curr.clone().addScaledVector(vIn.normalize(), -r);
    const pAfter = curr.clone().addScaledVector(vOut.normalize(), r);
    out.push(pBefore, curr, pAfter);
  }

  out.push(src[src.length - 1]);
  return out;
}

function addPipeRun(
  parent: THREE.Group,
  points: [number, number, number][],
  radius: number,
  material: THREE.Material,
  mats: MaterialLibrary,
  addValvesAt?: number[]
): THREE.CatmullRomCurve3 {
  const vecs = buildOrthogonalPoints(points, Math.max(0.045, radius * 1.6));
  const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.06);
  const segs = Math.max(16, vecs.length * 6);
  const tubeGeo = new THREE.TubeGeometry(curve, segs, radius, 10, false);
  const mesh = new THREE.Mesh(tubeGeo, material);
  mesh.castShadow = true;
  parent.add(mesh);

  // Oriented industrial valve collars + red handwheels aligned with pipe tangent
  if (addValvesAt && addValvesAt.length > 0) {
    addValvesAt.forEach((t) => {
      const u = THREE.MathUtils.clamp(t, 0.04, 0.96);
      const p = curve.getPointAt(u);
      const tangent = curve.getTangentAt(u).normalize();

      const valveGroup = new THREE.Group();
      valveGroup.position.copy(p);
      valveGroup.quaternion.setFromUnitVectors(UP_AXIS, tangent);

      // Valve body + twin flange rings
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.65, radius * 1.65, radius * 2.4, 12),
        mats.castIronPump
      );
      valveGroup.add(body);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 2.05, radius * 2.05, radius * 0.7, 12),
        mats.valveRed
      );
      valveGroup.add(collar);

      // Side stem + red handwheel for maintenance visibility
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.32, radius * 0.32, radius * 2.4, 8),
        mats.inox304
      );
      stem.rotation.z = Math.PI / 2;
      stem.position.x = radius * 1.9;
      valveGroup.add(stem);

      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 1.35, radius * 0.28, 8, 12),
        mats.valveRed
      );
      wheel.rotation.y = Math.PI / 2;
      wheel.position.x = radius * 3.1;
      valveGroup.add(wheel);

      parent.add(valveGroup);
    });
  }

  return curve;
}

function addAxisOrientedGroup(
  parent: THREE.Group,
  pos: [number, number, number],
  axis: 'x' | 'y' | 'z'
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(pos[0], pos[1], pos[2]);
  if (axis === 'x') g.rotation.z = -Math.PI / 2;
  else if (axis === 'z') g.rotation.x = Math.PI / 2;
  parent.add(g);
  return g;
}

/**
 * Operator-facing flanged isolation gate/butterfly valve with explicit handwheel direction.
 */
function addManualValve(
  parent: THREE.Group,
  pos: [number, number, number],
  axis: 'x' | 'y' | 'z',
  wheelDir: 'x' | '-x' | 'z' | '-z' | 'y',
  radius: number,
  mats: MaterialLibrary
) {
  const g = addAxisOrientedGroup(parent, pos, axis);
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.65, radius * 1.65, radius * 2.5, 12),
    mats.castIronPump
  );
  g.add(body);
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 2.05, radius * 2.05, radius * 0.72, 12),
    mats.valveRed
  );
  g.add(collar);

  // World-aligned stem + handwheel so it always faces the operator walkway cleanly
  const dirVec = new THREE.Vector3(
    wheelDir === 'x' ? 1 : wheelDir === '-x' ? -1 : 0,
    wheelDir === 'y' ? 1 : 0,
    wheelDir === 'z' ? 1 : wheelDir === '-z' ? -1 : 0
  );
  const stemGroup = new THREE.Group();
  stemGroup.position.set(pos[0], pos[1], pos[2]);
  stemGroup.quaternion.setFromUnitVectors(UP_AXIS, dirVec);

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.3, radius * 0.3, radius * 2.3, 8),
    mats.inox304
  );
  stem.position.y = radius * 1.85;
  stemGroup.add(stem);

  const wheel = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.32, radius * 0.26, 8, 12),
    mats.valveRed
  );
  wheel.rotation.x = Math.PI / 2;
  wheel.position.y = radius * 3.0;
  stemGroup.add(wheel);

  parent.add(stemGroup);
}

/**
 * Swing/wafer non-return Check Valve (Van 1 chiều) preventing backflow & water hammer.
 */
function addCheckValve(
  parent: THREE.Group,
  pos: [number, number, number],
  axis: 'x' | 'y' | 'z',
  radius: number,
  mats: MaterialLibrary
) {
  const g = addAxisOrientedGroup(parent, pos, axis);
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.75, radius * 1.75, radius * 2.7, 12),
    mats.castIronPump
  );
  g.add(body);
  // Brass/amber indicator band signifying non-return swing-check assembly
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.92, radius * 1.92, radius * 0.9, 12),
    mats.pipeAir
  );
  g.add(band);
  [-radius * 1.35, radius * 1.35].forEach((oy) => {
    const fl = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 2.05, radius * 2.05, radius * 0.35, 12),
      mats.inox304
    );
    fl.position.y = oy;
    g.add(fl);
  });
}

/**
 * Rubber EPDM twin-sphere anti-vibration flexible coupling (Khớp nối mềm chống rung).
 */
function addFlexJoint(
  parent: THREE.Group,
  pos: [number, number, number],
  axis: 'x' | 'y' | 'z',
  radius: number,
  mats: MaterialLibrary
) {
  const g = addAxisOrientedGroup(parent, pos, axis);
  [-radius * 1.3, radius * 1.3].forEach((oy) => {
    const fl = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.85, radius * 1.85, radius * 0.38, 12),
      mats.castIronPump
    );
    fl.position.y = oy;
    g.add(fl);
  });
  [-radius * 0.55, radius * 0.55].forEach((oy) => {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.35, radius * 0.42, 8, 14),
      mats.diffuserRubber
    );
    rib.rotation.x = Math.PI / 2;
    rib.position.y = oy;
    g.add(rib);
  });
}

/**
 * Bolted steel transition flange coupling (e.g. SUS304 hot-air riser → HDPE buried distribution).
 */
function addFlangeCoupling(
  parent: THREE.Group,
  pos: [number, number, number],
  axis: 'x' | 'y' | 'z',
  radius: number,
  mats: MaterialLibrary
) {
  const g = addAxisOrientedGroup(parent, pos, axis);
  [-radius * 0.32, radius * 0.32].forEach((oy) => {
    const fl = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.95, radius * 1.95, radius * 0.42, 14),
      mats.castIronPump
    );
    fl.position.y = oy;
    g.add(fl);
  });
  const gasket = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.85, radius * 1.85, radius * 0.18, 14),
    mats.diffuserRubber
  );
  g.add(gasket);
}

/**
 * Clean-water inline flowmeter FM07B mounted at eye level on the FT07 → T07B riser.
 */
function addInlineFlowMeter(
  parent: THREE.Group,
  pos: [number, number, number],
  mats: MaterialLibrary
) {
  const g = new THREE.Group();
  g.position.set(pos[0], pos[1], pos[2]);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.22, 14), mats.pumpAccentBlue);
  g.add(body);
  [-0.12, 0.12].forEach((oy) => {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.024, 12), mats.castIronPump);
    fl.position.y = oy;
    g.add(fl);
  });
  const dialHousing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.07), mats.castIronPump);
  dialHousing.position.set(0, 0, 0.075);
  g.add(dialHousing);
  const dialFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.082, 0.065),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  dialFace.position.set(0, 0, 0.112);
  g.add(dialFace);

  parent.add(g);
}

/**
 * Color-coded identification collar for each of the 4 independent chemical dosing lines.
 */
function addChemColorBand(
  parent: THREE.Group,
  pos: [number, number, number],
  axis: 'x' | 'y' | 'z',
  colorHex: number,
  radius = 0.014
) {
  const g = addAxisOrientedGroup(parent, pos, axis);
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.1 });
  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.55, radius * 1.55, 0.09, 10),
    mat
  );
  g.add(sleeve);
}

function addSlottedScreenCap(
  parent: THREE.Group,
  pos: [number, number, number],
  mats: MaterialLibrary
) {
  // Slotted vertical PVC D114 screen with 8mm slots preventing MBBR media escape
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.42, 14), mats.inoxMeshCage);
  body.position.set(pos[0], pos[1] - 0.18, pos[2]);
  g.add(body);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.04, 14), mats.pipeProcess);
  cap.position.set(pos[0], pos[1] - 0.4, pos[2]);
  g.add(cap);
  parent.add(g);
}

/**
 * Sub-slab headspace breather intake hood (rọ thu thông hơi dưới bản nắp bể, cốt -0.440)
 * Keeps 100% of concrete tank roof clear for vehicular traffic (đường xe chạy).
 */
function addSubSlabVentIntake(
  parent: THREE.Group,
  x: number,
  z: number,
  mats: MaterialLibrary
) {
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, 0.06, 12), mats.inox304);
  hood.position.set(x, -0.44, z);
  parent.add(hood);

  const screen = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 12), mats.inoxMeshCage);
  screen.position.set(x, -0.475, z);
  parent.add(screen);
}


/**
 * Visible stainless / galvanized steel pipe support racks, 4-tier chemical rack,
 * segregated West electrical tray, & overhead trapeze hangers inside the Control House.
 */
function buildIndoorPipeRacks(parent: THREE.Group, mats: MaterialLibrary) {
  const strutMat = mats.inox304;
  const anchorMat = mats.castIronPump;

  const addBar = (sx: number, sy: number, sz: number, x: number, y: number, z: number, mat = strutMat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
  };

  // 1. Widened South-East Wet Pipe Entry Portal Frame (X = +1.04..+1.94, Z = -4.28)
  // Houses 4 independent chemical lines, Air SUS304→HDPE riser, Clean Water drop, and Low Odor riser
  [1.04, 1.94].forEach((ux) => {
    addBar(0.045, 2.74, 0.045, ux, 1.37, -4.28);
    addBar(0.12, 0.02, 0.12, ux, 0.13, -4.28, anchorMat);
  });
  [0.52, 1.38, 2.15, 2.66].forEach((ry) => {
    addBar(0.95, 0.04, 0.045, 1.49, ry, -4.28);
  });

  // 2. Dedicated South-West Segregated Dry Electrical Riser Frame under EP (X = -5.25, Z = -4.28)
  [-5.36, -5.14].forEach((ux) => {
    addBar(0.035, 2.94, 0.035, ux, 1.47, -4.28);
    addBar(0.09, 0.02, 0.09, ux, 0.13, -4.28, anchorMat);
  });
  [0.65, 1.65, 2.78].forEach((ry) => {
    addBar(0.26, 0.035, 0.04, -5.25, ry, -4.28);
  });

  // 3. North & West Overhead Dry Electrical Cable Tray Brackets (Y = +2.82, Z = -7.70) — 540mm above air piping
  [-5.25, -3.5, -1.75, 0.0, 1.4].forEach((bx) => {
    addBar(0.04, 0.03, 0.28, bx, 2.81, -7.72);
    addBar(0.04, 0.18, 0.03, bx, 2.81, -7.84, anchorMat);
  });
  [-5.85, -6.8].forEach((bz) => {
    addBar(0.26, 0.03, 0.04, -5.3, 2.81, bz);
    addBar(0.03, 0.18, 0.04, -5.42, 2.81, bz, anchorMat);
  });

  // 4. East-Wall Mounted Pipe Brackets carrying SUS304 Air Header (X=+1.90, Y=+2.28) cleanly past BH
  [-4.95, -5.95, -6.95].forEach((bz) => {
    addBar(0.24, 0.035, 0.04, 1.9, 2.21, bz);
    addBar(0.035, 0.24, 0.04, 2.0, 2.21, bz, anchorMat);
  });

  // 5. Overhead Trapeze Hangers for Filtered Clean Water Corridor (X=+0.72, Z=-4.65..-6.15, Y=+2.52)
  [-4.68, -5.45, -6.15].forEach((hz) => {
    [0.58, 0.86].forEach((hx) => {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.02, 6), strutMat);
      rod.position.set(hx, 2.97, hz);
      parent.add(rod);
    });
    addBar(0.34, 0.035, 0.04, 0.72, 2.46, hz);
  });

  // 6. Overhead Chlorine Branch Ceiling Hangers clearing walkway to BH (X=+1.06, Y=+2.12, Z=-4.95..-5.85)
  [-4.95, -5.75].forEach((hz) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.38, 6), strutMat);
    rod.position.set(1.06, 2.79, hz);
    parent.add(rod);
    addBar(0.14, 0.025, 0.03, 1.06, 2.09, hz);
  });

  // 7. 4-Tier Stainless Steel Chemical Dosing Rack along South Curb (Z=-4.46, 40mm clear of column at -4.42!)
  // Supports 4 COMPLETELY INDEPENDENT dosing lines at Y = 0.38, 0.47, 0.56, 0.65 (zero merging!)
  [0.355, 0.445, 0.535, 0.625].forEach((ty) => {
    addBar(4.84, 0.018, 0.032, -0.99, ty, -4.46);
  });
  [-3.42, -2.25, -1.05, 0.15, 1.04].forEach((sx) => {
    addBar(0.028, 0.72, 0.028, sx, 0.36, -4.46);
    addBar(0.08, 0.018, 0.08, sx, 0.01, -4.46, anchorMat);
  });

  // 8. North Back-Wall Air Collector Header Brackets (Z=-7.42, supporting SUS304 D80/D90 collector)
  [-3.22, -2.2, -1.45, -0.2, 0.9, 1.8].forEach((bx) => {
    const by = bx > -1.55 ? 2.21 : 1.61;
    addBar(0.04, 0.04, 0.5, bx, by, -7.64);
    addBar(0.04, 0.28, 0.04, bx, by, -7.84, anchorMat);
  });
}

export function buildPipingAndSim(
  mats: MaterialLibrary,
  diffuserPositions: THREE.Vector3[]
): PipingAndSimResult {
  const pipingGroup = new THREE.Group();
  pipingGroup.name = 'ProcessPipingNetwork';

  const simulationGroup = new THREE.Group();
  simulationGroup.name = 'HydraulicAndProcessSim';

  const pipeSimGroup = new THREE.Group();
  pipeSimGroup.name = 'PipeFlowTracers';

  const flowRoutes: FlowRoute[] = [];

  // Build visible exposed indoor pipe support racks, 4-tier chemical rack & segregated West electrical tray
  buildIndoorPipeRacks(pipingGroup, mats);

  // =========================================================================
  // 1. TANK-INTERNAL & GRAVITY PROCESS PIPING (P&ID & UPDATED 12.11 — NO WP03)
  // =========================================================================

  // 1a. Raw sewage inlet HDPE D300 & D168 entering T01-A
  const inletCurve = addPipeRun(
    pipingGroup,
    [
      [-6.8, -1.25, 1.65],
      [-5.65, -1.25, 1.65],
      [-5.15, -1.25, 1.65],
      [-5.15, -1.55, 1.65],
    ],
    0.095,
    mats.pipeRaw,
    mats
  );
  flowRoutes.push({ curve: inletCurve, colorHex: 0xd97706, speed: 0.42, count: 6, circuit: 'inlet' });

  // 1b. Gravity transfer T01-A → T01-B (3x PVC D114 through center wall at WL 1.70)
  [-5.05, -4.6, -4.15].forEach((tx) => {
    addPipeRun(
      pipingGroup,
      [
        [tx, -2.55, 0.35],
        [tx, -2.05, 0.35],
        [tx, -2.05, -0.35],
        [tx, -2.55, -0.35],
      ],
      0.045,
      mats.pipeRaw,
      mats
    );
  });

  // 1c. WP-01A sludge discharge T01-A → T06 (PVC D60) with accessible isolation valve
  const sludge01ACurve = addPipeRun(
    pipingGroup,
    [
      [-4.6, TANK_FLOOR_Y + 0.25, 1.1],
      [-4.6, -0.48, 1.1],
      [-4.6, -0.48, 0.45],
      [-2.8, -0.48, 0.45],
      [-2.8, -0.85, 0.45],
    ],
    0.032,
    mats.pipeRaw,
    mats,
    [0.46]
  );
  flowRoutes.push({ curve: sludge01ACurve, colorHex: 0x92400e, speed: 0.25, count: 5, circuit: 'wp05_was' });

  // 1d. WP01B-A/B raw transfer T01-B → FLOWTECH R250 (recessed in trench at Y=-0.36, Z=-2.48) → T02 (PVC D60)
  const wp01bCurve = addPipeRun(
    pipingGroup,
    [
      [-4.6, TANK_FLOOR_Y + 0.25, -1.25],
      [-4.6, -0.36, -1.25],
      [-4.6, -0.36, -2.48],
      [-0.85, -0.36, -2.48], // Straight recessed laminar run through FLOWTECH R250 safely below +0.000 driveway
      [-0.85, -0.55, -1.65],
    ],
    0.034,
    mats.pipeRaw,
    mats,
    [0.34, 0.62]
  );
  flowRoutes.push({ curve: wp01bCurve, colorHex: 0xd97706, speed: 0.38, count: 8, circuit: 'wp01b' });

  // DN34 hydraulic bypass mixing branch back down into T01-B floor
  const wp01bBypassCurve = addPipeRun(
    pipingGroup,
    [
      [-4.6, -0.65, -1.25],
      [-4.1, -0.65, -1.25],
      [-4.1, TANK_FLOOR_Y + 0.22, -1.25],
    ],
    0.02,
    mats.pipeRaw,
    mats,
    [0.25]
  );
  flowRoutes.push({
    curve: wp01bBypassCurve,
    colorHex: 0xf59e0b,
    speed: 0.48,
    count: 5,
    circuit: 'wp01b_bypass',
  });

  // 1e. WP02-A/B equalization transfer T02 → T03 (PVC D60) + emergency slotted overflow D114
  const wp02Curve = addPipeRun(
    pipingGroup,
    [
      [2.72, TANK_FLOOR_Y + 0.25, -1.55],
      [2.72, -0.45, -1.55],
      [3.95, -0.45, -1.55],
      [3.95, -0.82, -1.55],
    ],
    0.034,
    mats.pipeProcess,
    mats,
    [0.52]
  );
  flowRoutes.push({ curve: wp02Curve, colorHex: 0x3b82f6, speed: 0.42, count: 7, circuit: 'wp02' });

  // T02 → T03 emergency overflow PVC D114 with 8mm slotted screen on T02 side
  addPipeRun(
    pipingGroup,
    [
      [3.12, -0.72, -0.7],
      [3.68, -0.72, -0.7],
    ],
    0.056,
    mats.pipeProcess,
    mats
  );
  addSlottedScreenCap(pipingGroup, [3.12, -0.72, -0.7], mats);

  // 1f. T03 → T04 GRAVITY OVERFLOW (Updated 12.11 — NO WP03! PVC D114/D140 with 8mm screen on T04 side)
  const t03to04Curve = addPipeRun(
    pipingGroup,
    [
      [3.85, -0.82, 0.85],
      [3.4, -0.82, 0.85],
      [3.08, -0.82, 0.85],
    ],
    0.065,
    mats.pipeProcess,
    mats
  );
  addSlottedScreenCap(pipingGroup, [3.08, -0.82, 0.85], mats);
  flowRoutes.push({ curve: t03to04Curve, colorHex: 0x38bdf8, speed: 0.5, count: 5, circuit: 't03_t04' });

  // 1g. WP04-A/B Internal Nitrate Recycle T04 → T03 (PVC D60, 3.0 m3/h)
  const nitrateRecycleCurve = addPipeRun(
    pipingGroup,
    [
      [1.45, TANK_FLOOR_Y + 0.28, 0.65],
      [1.45, -0.42, 0.65],
      [4.15, -0.42, 0.65],
      [4.15, -0.85, 0.65],
    ],
    0.034,
    mats.pipeProcess,
    mats,
    [0.48]
  );
  flowRoutes.push({ curve: nitrateRecycleCurve, colorHex: 0x60a5fa, speed: 0.45, count: 8, circuit: 'wp04_nitrate' });

  // 1h. T04 → T05 GRAVITY OVERFLOW (PVC D114 into T05 central stilling well, with 8mm screen on T04 side)
  const t04to05Curve = addPipeRun(
    pipingGroup,
    [
      [1.12, -0.87, 1.1],
      [0.8, -0.87, 1.1],
      [-0.3, -0.87, 1.1],
      [-0.3, -1.12, 1.1],
    ],
    0.056,
    mats.pipeProcess,
    mats
  );
  addSlottedScreenCap(pipingGroup, [1.12, -0.87, 1.1], mats);
  flowRoutes.push({ curve: t04to05Curve, colorHex: 0x38bdf8, speed: 0.46, count: 6, circuit: 't04_t05' });

  // 1i. WP05-A/B Sludge Return (T05 → T03) & Excess Sludge Waste (T05 → T06)
  const rasCurve = addPipeRun(
    pipingGroup,
    [
      [-0.3, TANK_FLOOR_Y + 0.25, 1.1],
      [-0.3, -0.36, 1.1],
      [-0.3, -0.36, 0.25],
      [4.25, -0.36, 0.25],
      [4.25, -0.85, 0.25],
    ],
    0.032,
    mats.pipeRaw,
    mats,
    [0.4]
  );
  flowRoutes.push({ curve: rasCurve, colorHex: 0xb45309, speed: 0.34, count: 9, circuit: 'wp05_ras' });

  const wasCurve = addPipeRun(
    pipingGroup,
    [
      [-0.3, -0.36, 0.25],
      [-2.15, -0.36, 0.25],
      [-2.15, -0.85, 0.25],
    ],
    0.03,
    mats.pipeRaw,
    mats,
    [0.5]
  );
  flowRoutes.push({ curve: wasCurve, colorHex: 0x92400e, speed: 0.28, count: 5, circuit: 'wp05_was' });

  // T06 Supernatant overflow return → T01-B (PVC D114)
  addPipeRun(
    pipingGroup,
    [
      [-3.32, -0.85, 0.5],
      [-3.95, -0.85, 0.5],
      [-3.95, -0.85, -0.5],
      [-3.95, -1.95, -0.5],
    ],
    0.048,
    mats.pipeRaw,
    mats
  );

  // 1j. T05 Sawtooth Weir → T07A Buffer Tank (PVC D114 crossing north wall)
  const t05to07ACurve = addPipeRun(
    pipingGroup,
    [
      [-1.18, -0.96, 0.28],
      [-1.18, -0.96, -0.22],
      [-2.85, -0.96, -0.22],
      [-2.85, -1.1, -0.55],
    ],
    0.052,
    mats.pipeProcess,
    mats
  );
  flowRoutes.push({ curve: t05to07ACurve, colorHex: 0x38bdf8, speed: 0.4, count: 6, circuit: 't05_t07a' });

  // =========================================================================
  // 2. FILTER PUMP SUCTION (LOW ANTI-AIRLOCK), DISCHARGE, CLEAN WATER & BACKWASH
  //    Zero inverted U-loops · Zero suction/discharge clashes · Full valve & check-valve train
  // =========================================================================

  // 2a. ANTI-AIRLOCK LOW SUCTION: T07A → clears under WP01B (-0.50) → Main Trench North Wet Lane (Z=-2.89, Y=-0.26)
  //     → Bridge Trench (X=+1.60) → Flush-Grated Indoor Floor Channel (Z=-4.72, Y=-0.14)
  //     → Straight axial suction into FP07A-A (-0.65) & FP07A-B (+0.25) at Y=+0.20, Z=-5.175
  const toFilterSuctionCurve = addPipeRun(
    pipingGroup,
    [
      [-3.05, TANK_FLOOR_Y + 0.35, -1.2],
      [-3.05, -0.5, -1.2],
      [-3.05, -0.5, -2.62],   // Passes 74mm cleanly UNDER WP01B/FLOWTECH line (-0.36)!
      [-3.05, -0.26, -2.89],  // Main trench Tier-2 North suction lane (never crosses Clean Water!)
      [1.6, -0.26, -2.89],    // East to South-East Wet Bridge Trench
      [1.6, -0.26, -4.08],    // Crosses 45mm ABOVE Breather (-0.365) & 150mm ABOVE Odor (-0.49)
      [1.6, -0.34, -4.14],    // Steps cleanly 58mm BELOW Control House floor slab soffit (-0.250)
      [1.6, -0.34, -4.72],    // Passes beneath floor slab directly to recessed floor channel centerline
      [1.6, -0.14, -4.72],    // Rises inside flush-grated recessed indoor floor suction channel
      [-0.65, -0.14, -4.72],  // Runs West cleanly under walkway floor grate
      [-0.65, 0.2, -4.72],    // Short riser up to FP07A-A pump centerline
      [-0.65, 0.2, -5.175],   // Mates straight into FP07A-A axial suction flange
    ],
    0.032,
    mats.pipeProcess,
    mats
  );
  flowRoutes.push({ curve: toFilterSuctionCurve, colorHex: 0x3b82f6, speed: 0.34, count: 12, circuit: 'fp07_suction' });
  // Suction isolation valve & rubber flex joint on FP07A-A axial suction
  addManualValve(pipingGroup, [-0.65, 0.2, -4.9], 'z', 'y', 0.032, mats);
  addFlexJoint(pipingGroup, [-0.65, 0.2, -5.08], 'z', 0.032, mats);

  // Branch from recessed floor suction channel straight into standby pump FP07A-B axial suction
  addPipeRun(
    pipingGroup,
    [
      [0.25, -0.14, -4.72],
      [0.25, 0.2, -4.72],
      [0.25, 0.2, -5.175],
    ],
    0.032,
    mats.pipeProcess,
    mats
  );
  addManualValve(pipingGroup, [0.25, 0.2, -4.9], 'z', 'y', 0.032, mats);
  addFlexJoint(pipingGroup, [0.25, 0.2, -5.08], 'z', 0.032, mats);

  // 2b. PUMP DISCHARGE MANIFOLD: Top radial exits of FP07A-A/B (Y=+0.34, Z=-5.24)
  //     → Check valve + Isolation valve → Common Header (Y=+1.06, Z=-5.90) → Top Inlets of FT07-A/B (Y=+1.88, Z=-6.48)
  const pumpToFilterCurve = addPipeRun(
    pipingGroup,
    [
      [-0.65, 0.34, -5.24],
      [-0.65, 1.06, -5.24],  // Vertical discharge riser directly out of FP07A-A top volute
      [-0.65, 1.06, -5.9],   // Rearward to distribution manifold behind pumps
      [-0.65, 1.88, -5.9],   // Riser up to FT07-A top inlet height
      [-0.65, 1.88, -6.48],  // Mates flush into FT07-A top inlet flange
    ],
    0.032,
    mats.pipeProcess,
    mats
  );
  flowRoutes.push({ curve: pumpToFilterCurve, colorHex: 0x3b82f6, speed: 0.45, count: 6, circuit: 'fp07_suction' });
  addCheckValve(pipingGroup, [-0.65, 0.56, -5.24], 'y', 0.032, mats);
  addManualValve(pipingGroup, [-0.65, 0.82, -5.24], 'y', 'z', 0.032, mats);
  addManualValve(pipingGroup, [-0.65, 1.44, -5.9], 'y', 'z', 0.032, mats);

  // Standby pump FP07A-B discharge riser + common cross-tie manifold + FT07-B top inlet riser
  addPipeRun(
    pipingGroup,
    [
      [0.25, 0.34, -5.24],
      [0.25, 1.06, -5.24],
      [0.25, 1.06, -5.9],
      [-0.65, 1.06, -5.9],
    ],
    0.032,
    mats.pipeProcess,
    mats
  );
  addCheckValve(pipingGroup, [0.25, 0.56, -5.24], 'y', 0.032, mats);
  addManualValve(pipingGroup, [0.25, 0.82, -5.24], 'y', 'z', 0.032, mats);

  addPipeRun(
    pipingGroup,
    [
      [0.25, 1.06, -5.9],
      [0.25, 1.88, -5.9],
      [0.25, 1.88, -6.48],   // Mates flush into FT07-B top inlet flange
    ],
    0.032,
    mats.pipeProcess,
    mats
  );
  addManualValve(pipingGroup, [0.25, 1.44, -5.9], 'y', 'z', 0.032, mats);

  // 2c. FILTERED CLEAN WATER: FT07-A/B Bottom Outlets (Y=+0.36, Z=-6.48) → Front Collector (Z=-6.22)
  //     → Inline Flowmeter FM07B (X=+0.72, Y=+1.12) → Overhead Trapeze (Y=+2.52)
  //     → South-East Wet Portal (X=+1.71) → Main Trench (Z=-2.91, Y=-0.32) → T07B
  const postFilterCurve = addPipeRun(
    pipingGroup,
    [
      [-0.65, 0.36, -6.48],
      [-0.65, 0.36, -6.22],
      [0.72, 0.36, -6.22],   // Collects both FT07-A & FT07-B front bottom outlets cleanly below discharge manifold
      [0.72, 2.52, -6.22],   // Rises in clean aisle between FT07-B & BH (carries eye-level FM07B!)
      [0.72, 2.52, -4.58],   // Overhead trapeze run South (400mm above Chlorine branch, 240mm above Air!)
      [1.71, 2.52, -4.58],   // Runs East to Wet Portal
      [1.71, 2.52, -4.28],
      [1.71, -0.26, -4.28],  // Drops cleanly inside South-East Wet Portal lane 7 (Tier 2)
      [1.71, -0.26, -2.79],  // Clears Breather (-0.365) & Odor (-0.49); stays East of Suction (X=1.60)
      [-1.92, -0.26, -2.79], // Runs West parallel South of Suction (Z=-2.89) with zero crossing
      [-1.92, -0.11, -2.74], // Steps cleanly OVER WP01B (-0.36) & Chemical (-0.175) inside trench!
      [-1.92, -0.11, -2.38],
      [-1.92, -0.4, -2.32],  // Drops cleanly into existing cast-in-place tank wall sleeve
      [-1.92, -0.4, -1.5],
      [-1.92, -0.9, -1.2],   // Enters T07B Disinfection Tank
    ],
    0.032,
    mats.pipeClean,
    mats
  );
  flowRoutes.push({ curve: postFilterCurve, colorHex: 0x22d3ee, speed: 0.34, count: 12, circuit: 'fp07_filter' });
  // Operator valves & eye-level inline flowmeter FM07B on clean water header
  addManualValve(pipingGroup, [-0.65, 0.36, -6.34], 'z', 'y', 0.03, mats);
  addInlineFlowMeter(pipingGroup, [0.72, 1.12, -6.22], mats);
  addManualValve(pipingGroup, [0.72, 1.5, -6.22], 'y', 'z', 0.032, mats);

  // Short stub tying FT07-B bottom outlet cleanly into exposed front collector
  addPipeRun(
    pipingGroup,
    [
      [0.25, 0.36, -6.48],
      [0.25, 0.36, -6.22],
    ],
    0.03,
    mats.pipeClean,
    mats
  );
  addManualValve(pipingGroup, [0.25, 0.36, -6.34], 'z', 'y', 0.03, mats);

  // 2d. FILTER BACKWASH DRAIN LINE (FT07-A/B Rear Ports Y=+1.72, Z=-7.12 → Exposed North & East Walls
  //     → Vertical Drop tight against South-East Wall/Column at Bridge Trench Boundary Z=-4.22 → Tier-5 → T01-B)
  //     Exposed indoor installation (đi nổi sát tường) for full visual inspection, zero buried-floor maintenance risk,
  //     dropping underground ONLY right at the technical trench entry curb (vị trí giáp tường mương kỹ thuật).
  const backwashCurve = addPipeRun(
    pipingGroup,
    [
      [-0.65, 1.72, -7.12],  // FT07-A rear backwash port
      [-0.65, 1.72, -7.68],  // Straight back to North wall pipe rack (114mm clear of North wall inner face Z=-7.82)
      [1.89, 1.72, -7.68],   // Exposed East run hugging North wall (560mm below Air collector Y=+2.28)
      [1.89, 1.72, -4.22],   // Exposed South run hugging East wall (104mm off East wall, 114mm clear of BH flanges)
      [1.89, -0.38, -4.22],  // Vertical drop tight beside SE corner column through curb into Bridge Trench (above Odor -0.49)
      [1.71, -0.38, -4.22],  // 180mm West offset inside trench clearing Odor (-0.49, X=1.84) & Clean Water (-0.26, X=1.71)
      [1.71, -0.59, -4.22],  // Drops cleanly to Tier-5 deep backwash lane (56mm West of Odor, 52mm East of Suction)
      [1.71, -0.59, -2.88],  // Parallel Bridge Trench deep Tier-5 backwash lane (34mm clear above trench slab)
      [-4.25, -0.59, -2.88], // Runs West cleanly beneath all upper Main Trench tiers to T01-B
      [-4.25, -0.59, -2.35],
      [-4.25, -0.95, -1.65], // Discharges backwash water into T01-B
    ],
    0.026,
    mats.pipeRaw,
    mats
  );
  flowRoutes.push({ curve: backwashCurve, colorHex: 0xb45309, speed: 0.28, count: 12, circuit: 'fp07_backwash' });

  // FT07-B rear backwash tie-in stub straight back into exposed North-wall collector
  addPipeRun(
    pipingGroup,
    [
      [0.25, 1.72, -7.12],
      [0.25, 1.72, -7.68],
    ],
    0.026,
    mats.pipeRaw,
    mats
  );

  // Per-column backwash isolation valves + operator-height main shutoff valve on SE vertical drop
  addManualValve(pipingGroup, [-0.65, 1.72, -7.4], 'z', 'y', 0.026, mats);
  addManualValve(pipingGroup, [0.25, 1.72, -7.4], 'z', 'y', 0.026, mats);
  addManualValve(pipingGroup, [1.89, 1.25, -4.22], 'y', 'z', 0.028, mats);

  // Wall-mounted Inox 304 pipe clamp brackets anchoring the exposed backwash pipe to North & East walls
  const addWallClamp = (
    pipePos: [number, number, number],
    pipeAxis: 'x' | 'y' | 'z',
    wallSide: 'north' | 'east',
    wallFaceCoord: number
  ) => {
    const clamp = addAxisOrientedGroup(pipingGroup, pipePos, pipeAxis);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 12), mats.inox304);
    clamp.add(ring);

    if (wallSide === 'north') {
      const standOff = Math.abs(pipePos[2] - wallFaceCoord);
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, standOff, 8), mats.inox304);
      strut.rotation.x = Math.PI / 2;
      strut.position.set(pipePos[0], pipePos[1], (pipePos[2] + wallFaceCoord) * 0.5);
      pipingGroup.add(strut);

      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.012), mats.castIronPump);
      plate.position.set(pipePos[0], pipePos[1], wallFaceCoord + 0.006);
      pipingGroup.add(plate);
    } else {
      const standOff = Math.abs(wallFaceCoord - pipePos[0]);
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, standOff, 8), mats.inox304);
      strut.rotation.z = Math.PI / 2;
      strut.position.set((pipePos[0] + wallFaceCoord) * 0.5, pipePos[1], pipePos[2]);
      pipingGroup.add(strut);

      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.085, 0.085), mats.castIronPump);
      plate.position.set(wallFaceCoord - 0.006, pipePos[1], pipePos[2]);
      pipingGroup.add(plate);
    }
  };

  // North wall brackets (inner face Z = -7.82)
  [-0.2, 0.78, 1.52].forEach((bx) => addWallClamp([bx, 1.72, -7.68], 'x', 'north', -7.82));
  // East wall brackets (inner face X = +2.02)
  [-7.15, -5.95, -4.85].forEach((bz) => addWallClamp([1.89, 1.72, bz], 'z', 'east', 2.02));
  // Vertical drop anchor clamp to SE corner column (West face X = +1.98) + waterproof curb sleeve collar
  addWallClamp([1.89, 0.72, -4.22], 'y', 'east', 1.98);
  const backwashCurbSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.032, 14), mats.inox304);
  backwashCurbSleeve.position.set(1.89, 0.136, -4.22);
  pipingGroup.add(backwashCurbSleeve);

  // 2e. WP07B-A/B Clean Effluent Discharge (QCVN 14 Col A) out East along Main Trench (T02 → T03 direction) to HG-02
  const effluentCurve = addPipeRun(
    pipingGroup,
    [
      [-1.92, TANK_FLOOR_Y + 0.25, -1.35],
      [-1.92, -0.32, -1.35],
      [-1.92, -0.32, -2.02],
      [-1.92, -0.5, -2.02],  // Drops cleanly beneath WP01B/FLOWTECH line (-0.36) entering trench
      [-1.92, -0.5, -2.46],
      [-0.65, -0.5, -2.46],  // Clears WP01B drop into T02 (X=-0.85)
      [-0.5, -0.3, -2.46],   // Rises to dedicated effluent lane above odor/backwash branches
      [5.95, -0.3, -2.46],   // Runs East along North edge of T02 & T03
      [6.85, -0.3, -2.46],   // Exits East side into underground outlet HG-02
    ],
    0.036,
    mats.pipeClean,
    mats,
    [0.36, 0.86]
  );
  flowRoutes.push({ curve: effluentCurve, colorHex: 0x06b6d4, speed: 0.4, count: 14, circuit: 'fp07_filter' });

  // =========================================================================
  // 3. COMPRESSED AIR SUPPLY (AB04-A/B Rear SUS304 Hot-Side Risers → Check + Isolation Valves
  //    → Larger SUS304 D80/D90 Collector → East Wall (X=+1.90, Y=+2.28, >106mm clear of BH)
  //    → Bolted SUS304→HDPE Transition Flange at Wet Portal → Main Trench Z=-2.74 → T02, T04, T06)
  // =========================================================================

  // AB04-A SUS304 hot-side vertical discharge riser (world X=-3.22, Z=-6.98) → D80/D90 Collector
  addPipeRun(
    pipingGroup,
    [
      [-3.22, 0.98, -6.98],
      [-3.22, 1.68, -6.98],
      [-3.22, 1.68, -7.42],
    ],
    0.038,
    mats.pipeInoxHotAir,
    mats
  );
  addCheckValve(pipingGroup, [-3.22, 1.12, -6.98], 'y', 0.038, mats);
  addManualValve(pipingGroup, [-3.22, 1.38, -6.98], 'y', 'z', 0.038, mats);

  // AB04-B SUS304 hot-side vertical discharge riser (world X=-1.92, Z=-6.98) → D80/D90 Collector
  addPipeRun(
    pipingGroup,
    [
      [-1.92, 0.98, -6.98],
      [-1.92, 1.68, -6.98],
      [-1.92, 1.68, -7.42],
    ],
    0.038,
    mats.pipeInoxHotAir,
    mats
  );
  addCheckValve(pipingGroup, [-1.92, 1.12, -6.98], 'y', 0.038, mats);
  addManualValve(pipingGroup, [-1.92, 1.38, -6.98], 'y', 'z', 0.038, mats);

  // Larger SUS304 D80/D90 Collector Header (R=0.044) handling high discharge temp (~75–90°C) cleanly to Portal
  const airHotCollectorCurve = addPipeRun(
    pipingGroup,
    [
      [-3.22, 1.68, -7.42],
      [-1.52, 1.68, -7.42],  // Joins AB04-A & AB04-B into oversized low-velocity collector
      [-1.52, 2.28, -7.42],  // Rises safely above FT07 top (Y=2.01) & backwash line (Y=1.72)
      [1.9, 2.28, -7.42],    // Runs East along North wall brackets (580mm below electrical tray!)
      [1.9, 2.28, -4.46],    // Runs South along East wall brackets (106mm clear of BH flanges!)
      [1.48, 2.28, -4.46],   // Turns West to Wet Portal lane 5 (164mm below Clean Water Y=2.52)
      [1.48, 2.28, -4.28],
      [1.48, 1.15, -4.28],   // Drops in SUS304 to bolted thermal transition flange at Y=+1.15
    ],
    0.044,
    mats.pipeInoxHotAir,
    mats
  );
  flowRoutes.push({ curve: airHotCollectorCurve, colorHex: 0xfacc15, speed: 0.56, count: 10, circuit: 'air' });
  addManualValve(pipingGroup, [1.48, 1.44, -4.28], 'y', 'z', 0.042, mats);
  addFlangeCoupling(pipingGroup, [1.48, 1.15, -4.28], 'y', 0.044, mats);

  // HDPE D60/D75 Buried Air Distribution Header from transition flange → Bridge Trench → Main Trench (Z=-2.69, Y=-0.375)
  const airHeaderCurve = addPipeRun(
    pipingGroup,
    [
      [1.48, 1.15, -4.28],
      [1.48, -0.25, -4.28],  // Drops inside Wet Portal lane 5; passes 51mm ABOVE Breather (-0.365)
      [1.48, -0.25, -2.98],  // Clears Breather (Z=-3.08) before stepping down to Tier 3
      [1.48, -0.375, -2.98], // Steps down above Odor (-0.49) to pass 47mm UNDER Suction & Clean Water (-0.26)
      [1.48, -0.375, -2.69], // Main Trench Tier-3 compressed air distribution lane
      [0.55, -0.375, -2.69],
    ],
    0.036,
    mats.pipeAir,
    mats
  );
  flowRoutes.push({ curve: airHeaderCurve, colorHex: 0xf472b6, speed: 0.52, count: 6, circuit: 'air' });

  // Branch down to T02 diffusers (drops to Y=-0.48 at Z=-2.69 to pass cleanly UNDER Effluent!)
  const airT02 = addPipeRun(
    pipingGroup,
    [
      [0.55, -0.375, -2.69],
      [0.55, -0.48, -2.69],
      [0.55, -0.48, -1.55],
      [0.55, TANK_FLOOR_Y + 0.1, -1.55],
      [0.55, TANK_FLOOR_Y + 0.1, -0.65],
    ],
    0.032,
    mats.pipeAir,
    mats,
    [0.18]
  );
  flowRoutes.push({ curve: airT02, colorHex: 0xf472b6, speed: 0.58, count: 6, circuit: 'air' });

  // Branch across to T04 MBBR diffusers (drops to Y=-0.48 at Z=-2.69 to pass cleanly UNDER Effluent!)
  const airT04 = addPipeRun(
    pipingGroup,
    [
      [1.48, -0.375, -2.69],
      [2.1, -0.375, -2.69],
      [2.1, -0.48, -2.69],
      [2.1, -0.48, -2.35],
      [2.1, -0.44, -2.28],
      [2.1, -0.44, 1.05],
      [2.1, TANK_FLOOR_Y + 0.1, 1.05],
      [2.1, TANK_FLOOR_Y + 0.1, 1.65],
    ],
    0.032,
    mats.pipeAir,
    mats,
    [0.22]
  );
  flowRoutes.push({ curve: airT04, colorHex: 0xf472b6, speed: 0.58, count: 8, circuit: 'air' });

  // Branch D25 West along trench to T06 sludge digestion diffuser (offset X=-2.62 in trench to clear Odor T06 at X=-2.50!)
  addPipeRun(
    pipingGroup,
    [
      [0.55, -0.375, -2.69],
      [-2.62, -0.375, -2.69],
      [-2.62, -0.48, -2.69],
      [-2.62, -0.48, -2.35],
      [-2.5, -0.48, -2.28],
      [-2.5, -0.48, 1.1],
      [-2.5, TANK_FLOOR_Y + 0.1, 1.1],
    ],
    0.02,
    mats.pipeAir,
    mats,
    [0.45]
  );

  // =========================================================================
  // 4. ODOR EXTRACTION & SUB-SLAB TANK VENTILATION
  //    Low-loss direct duct into QH axial suction eye (Y=+0.36, NO redundant +2.58m ceiling loop!)
  // =========================================================================

  // Main suction route (West segment: T01-A/B → Trench Tier 4 Z=-2.99, Y=-0.49 → Bridge X=+1.84 → QH Fan)
  const odorMainCurve = addPipeRun(
    pipingGroup,
    [
      [-4.9, -0.45, 0.6],
      [-4.9, -0.45, -2.34], // Existing cast-in-place tank wall sleeve at X=-4.90
      [-4.9, -0.49, -2.42], // Drops 40mm into Tier-4 deep odor lane inside trench
      [-4.9, -0.49, -2.99], // Main trench odor collector lane (Z=-2.99, Y=-0.49)
      [1.84, -0.49, -2.99], // Runs East cleanly to South-East Bridge Trench (no duplicate pipe!)
      [1.84, -0.49, -4.34], // Bridge Trench East lane
      [1.84, 0.36, -4.34],  // Low riser up ONLY to QH fan axis Y=+0.36
      [1.84, 0.36, -5.1],   // Hugs East wall directly to QH centerline
      [1.56, 0.36, -5.1],   // Straight axial entry into QH rubber flex collar (1.57, 0.36, -5.10)
    ],
    0.048,
    mats.pipeOdor,
    mats
  );
  flowRoutes.push({ curve: odorMainCurve, colorHex: 0xc084fc, speed: 0.44, count: 14, circuit: 'odor_chem' });

  // East odor collector extension (T03 → joins main collector cleanly at T-junction X=+1.84, zero overlap!)
  addPipeRun(
    pipingGroup,
    [
      [4.2, -0.45, -1.6],
      [4.2, -0.45, -2.34],
      [4.2, -0.49, -2.42],
      [4.2, -0.49, -2.99],
      [1.84, -0.49, -2.99],
    ],
    0.048,
    mats.pipeOdor,
    mats,
    [0.35]
  );

  // Manual balancing damper on QH suction duct + low-point condensate drain stub
  addManualValve(pipingGroup, [1.84, 0.36, -4.72], 'z', 'y', 0.046, mats);
  const condensateStub = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 8), mats.inox304);
  condensateStub.position.set(1.84, 0.14, -4.44);
  pipingGroup.add(condensateStub);
  const condensateCap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 8), mats.valveRed);
  condensateCap.position.set(1.84, 0.08, -4.44);
  pipingGroup.add(condensateCap);

  // T01-B headspace vertical suction riser tying cleanly into the shared X=-4.90 odor line inside T01-B
  addPipeRun(
    pipingGroup,
    [
      [-4.9, -0.78, -1.75],
      [-4.9, -0.45, -1.75],
    ],
    0.035,
    mats.pipeOdor,
    mats
  );

  // Odor extraction suction taps with manual balancing dampers from T06 & T02 into Tier-4 collector (Z=-2.99, Y=-0.49)
  [
    [-2.5, -0.45, 0.5],
    [1.0, -0.45, -1.75],
  ].forEach(([ox, oy, oz]) => {
    addPipeRun(
      pipingGroup,
      [
        [ox, oy, oz],
        [ox, -0.45, -2.34],
        [ox, -0.49, -2.42],
        [ox, -0.49, -2.99],
      ],
      0.035,
      mats.pipeOdor,
      mats,
      [0.72]
    );
  });

  // 4b. CLOSED-LOOP SUB-SLAB ODOR SUCTION TAPS FOR T04, T05, T07A & T07B (100% SCRUBBED VIA QH → BH!)
  //     All tank headspace gases are captured under negative pressure into the Tier-4 odor header (Z=-2.99, Y=-0.49)
  //     and treated through the BH chemical absorption scrubber before exhausting — ZERO direct outdoor venting!
  const closedLoopOdorTaps: [number, number, number][] = [
    [2.35, -0.53, 1.72],   // T04 Aerobic MBBR off-gas suction (clears WP02 +2.72, Nitrate -0.42 & RAS -0.36!)
    [0.35, -0.49, 1.72],   // T05 Clarifier headspace suction (clears RAS -0.36 by 70mm!)
    [-3.28, -0.45, -1.78], // T07A Buffer tank headspace suction
    [-2.28, -0.45, -1.78], // T07B Disinfection tank headspace suction (clears Effluent X>=-1.92 & Electrical -2.14!)
  ];
  closedLoopOdorTaps.forEach(([ox, oy, oz]) => {
    addSubSlabVentIntake(pipingGroup, ox, oz, mats);
    addPipeRun(
      pipingGroup,
      [
        [ox, oy, oz],
        [ox, oy, -2.34],       // Strictly below -0.250 cover slab & clear of interior process piping
        [ox, -0.49, -2.42],    // Transitions cleanly into Tier-4 odor extraction plane (68mm below WP01B, 126mm below Effluent)
        [ox, -0.49, -2.99],    // Ties directly into Main Trench odor header → QH Fan → BH Scrubber Tower
      ],
      0.028,
      mats.pipeOdor,
      mats,
      [0.72]
    );
  });

  // =========================================================================
  // 5. FOUR COMPLETELY INDEPENDENT CHEMICAL DOSING LINES (ĐL-01..04 — ZERO MERGING!)
  //    4-Tier Stainless Rack at Z=-4.46 (Y = 0.38, 0.47, 0.56, 0.65)
  //    Tier-1 Dedicated High Chemical Tray in Trench (Y=-0.175) with NON-CROSSING Lane Order!
  // =========================================================================

  // 5a. ĐL-01 Molasses (Mật rỉ đường — Brown ID 0x6b3a19) → Tier 1 (Y=0.38) → Portal X=+1.38 → East to T03 Anoxic
  const chem1 = addPipeRun(
    pipingGroup,
    [
      [-3.36, 0.38, -4.67],
      [-3.36, 0.38, -4.46],  // Tier 1 (bottom rail)
      [1.38, 0.38, -4.46],
      [1.38, 0.38, -4.28],   // Wet Portal lane 4 (Easternmost → turns East immediately, zero crossing!)
      [1.38, -0.175, -4.28], // Tier-1 chemical tray (37mm below Electrical, 49mm+ above Air/Clean!)
      [1.38, -0.175, -2.65],
      [4.35, -0.175, -2.65],
      [4.35, -0.175, -2.36], // Crosses 90mm+ ABOVE Effluent (-0.30) before turning down at tank wall!
      [4.35, -0.34, -2.36],  // Enters existing cast-in-place tank wall sleeve
      [4.35, -0.75, -1.4],   // Injection point in T03 Anoxic
    ],
    0.014,
    mats.pipeChem,
    mats
  );
  flowRoutes.push({ curve: chem1, colorHex: 0x34d399, speed: 0.3, count: 7, circuit: 'odor_chem' });
  addChemColorBand(pipingGroup, [-2.85, 0.38, -4.46], 'x', 0x6b3a19);
  addChemColorBand(pipingGroup, [1.38, 0.22, -4.28], 'y', 0x6b3a19);

  // 5b. ĐL-04 PAC 30% (Keo tụ — Amber ID 0xd97706) → Tier 2 (Y=0.47) → Portal X=+1.22 → West to T04→T05 Overflow Tee
  const chem4 = addPipeRun(
    pipingGroup,
    [
      [-2.72, 0.38, -4.67],
      [-2.72, 0.47, -4.67],
      [-2.72, 0.47, -4.46],  // Tier 2 (completely separate from Na2CO3 & Chlorine!)
      [1.22, 0.47, -4.46],
      [1.22, 0.47, -4.28],   // Wet Portal lane 2 (goes West to X=+1.16 — zero crossing with ĐL-03!)
      [1.22, -0.175, -4.28],
      [1.22, -0.175, -2.59], // Main Trench inner chemical lane (60mm South of Z=-2.65)
      [1.16, -0.175, -2.59],
      [1.16, -0.175, -2.36], // Crosses 90mm+ ABOVE Effluent (-0.30) before turning down at tank wall!
      [1.16, -0.34, -2.36],  // Enters existing cast-in-place tank wall sleeve
      [1.16, -0.34, 1.1],
      [1.16, -0.82, 1.1],    // Dedicated PAC injection point right at T04 → T05 overflow pipe!
    ],
    0.014,
    mats.pipeChem,
    mats
  );
  flowRoutes.push({ curve: chem4, colorHex: 0xf59e0b, speed: 0.28, count: 7, circuit: 'odor_chem' });
  addChemColorBand(pipingGroup, [-2.25, 0.47, -4.46], 'x', 0xd97706);
  addChemColorBand(pipingGroup, [1.22, 0.22, -4.28], 'y', 0xd97706);

  // 5c. ĐL-03 Na2CO3 99% (Bù kiềm — Slate ID 0x94a3b8) → Tier 3 (Y=0.56) → Portal X=+1.30 → East to T04 Aerotank
  const chem3 = addPipeRun(
    pipingGroup,
    [
      [-2.08, 0.38, -4.67],
      [-2.08, 0.56, -4.67],
      [-2.08, 0.56, -4.46],  // Tier 3 (strictly isolated from acidic PAC!)
      [1.3, 0.56, -4.46],
      [1.3, 0.56, -4.28],    // Wet Portal lane 3 (goes East to X=+1.80 — zero crossing with ĐL-04!)
      [1.3, -0.175, -4.28],
      [1.3, -0.175, -2.59],  // Main Trench inner chemical lane
      [1.8, -0.175, -2.59],
      [1.8, -0.175, -2.36],  // Crosses 90mm+ ABOVE Effluent (-0.30) before turning down at tank wall!
      [1.8, -0.34, -2.36],   // Enters existing cast-in-place tank wall sleeve
      [1.8, -0.34, 0.45],
      [1.8, -0.68, 0.45],    // Dedicated Na2CO3 alkalinity dosing point in T04
    ],
    0.014,
    mats.pipeChem,
    mats
  );
  flowRoutes.push({ curve: chem3, colorHex: 0x94a3b8, speed: 0.28, count: 6, circuit: 'odor_chem' });
  addChemColorBand(pipingGroup, [-1.65, 0.56, -4.46], 'x', 0x94a3b8);
  addChemColorBand(pipingGroup, [1.3, 0.22, -4.28], 'y', 0x94a3b8);

  // 5d. ĐL-02 Chlorine 70% (Khử trùng — Teal ID 0x14b8a6) → Tier 4 (Y=0.65) → Portal X=+1.14 → West to T07B
  const chem2 = addPipeRun(
    pipingGroup,
    [
      [-1.44, 0.38, -4.67],
      [-1.44, 0.65, -4.67],
      [-1.44, 0.65, -4.46],  // Tier 4 (top rail — strictly isolated from Molasses & PAC!)
      [1.14, 0.65, -4.46],
      [1.14, 0.65, -4.28],   // Wet Portal lane 1 (Westernmost → turns West immediately, zero crossing!)
      [1.14, -0.175, -4.28],
      [1.14, -0.175, -2.65], // Main Trench outer chemical lane
      [-1.8, -0.175, -2.65], // Offset 120mm East of Clean Water drop (-1.92) for zero clash!
      [-1.8, -0.175, -2.36], // Crosses 130mm+ ABOVE WP01B (-0.36) before turning down at tank wall!
      [-1.8, -0.34, -2.36],  // Enters existing cast-in-place tank wall sleeve
      [-1.8, -0.52, -1.5],   // Dedicated Chlorine dosing point at T07B inlet
    ],
    0.014,
    mats.pipeChem,
    mats
  );
  flowRoutes.push({ curve: chem2, colorHex: 0x2dd4bf, speed: 0.32, count: 7, circuit: 'odor_chem' });
  addChemColorBand(pipingGroup, [-1.05, 0.65, -4.46], 'x', 0x14b8a6);
  addChemColorBand(pipingGroup, [1.14, 0.22, -4.28], 'y', 0x14b8a6);

  // Overhead Chlorine Branch to Odor Scrubber BH Sump (lifted to Y=+2.12 — 100% CLEAR WALKWAY!)
  // Drops at X=+1.06, Z=-6.12 (230mm North of DP pump riser at Z=-5.89 & 111mm clear of BH flanges!)
  addPipeRun(
    pipingGroup,
    [
      [1.06, 0.65, -4.46],
      [1.06, 2.12, -4.46],   // Rises vertically beside portal (accessible branch valve at Y=+1.25)
      [1.06, 2.12, -6.12],   // Overhead run clearing operator walkway & 400mm below Clean Water!
      [1.06, 0.48, -6.12],   // Drops cleanly behind DP pump on North-West side of BH
      [1.18, 0.48, -6.12],   // Enters BH scrubber sump
    ],
    0.014,
    mats.pipeChem,
    mats
  );
  addManualValve(pipingGroup, [1.06, 1.25, -4.46], 'y', 'z', 0.018, mats);
  addChemColorBand(pipingGroup, [1.06, 1.6, -4.46], 'y', 0x14b8a6);

  // =========================================================================
  // 6. SEGREGATED DRY 380V/220V ELECTRICAL CONDUIT NETWORK uPVC D90 + D32 BRANCHES
  //    Exits EP top (-5.05, 1.85, -5.85) → Dedicated South-West Dry Shaft (X=-5.25, Z=-4.28)
  //    → Main Trench Tier-0 Topmost Dry Trunk (Z=-3.15, Y=-0.09, X=-5.25..+5.15)
  //    → Waterproof IP67 Junction Boxes & Individual Branch Conduits to EVERY Tank Compartment
  // =========================================================================
  addPipeRun(
    pipingGroup,
    [
      [-5.05, 1.85, -5.85],  // Exits top of EP control cabinet cleanly
      [-5.05, 2.86, -5.85],
      [-5.25, 2.86, -5.85],  // Aligns along West wall dry tray
      [-5.25, 2.86, -4.28],  // South along West wall directly to South-West Dry Electrical Shaft
      [-5.25, -0.09, -4.28], // Drops cleanly inside West Dry Electrical Shaft (6.4m away from chemicals!)
      [-5.25, -0.09, -3.15], // Dedicated West feeder duct into Main Trench Tier-0 dry topmost lane
      [5.15, -0.09, -3.15],  // Full-length dry trunk reaching all the way to East T03 mixer MX03-A (X=+5.15)!
    ],
    0.034,
    mats.pipeElectrical,
    mats
  );

  // Helper: Waterproof IP67 Junction Box (Hộp nối chia ngả chống nước IP67) mounted on Tier-0 trunk
  const addIp67JunctionBox = (x: number, y = -0.09, z = -3.15) => {
    const jb = new THREE.Group();
    jb.position.set(x, y, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.075), mats.panelCabinet);
    jb.add(body);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.022, 0.079), mats.pipeElectrical);
    lid.position.y = 0.04;
    jb.add(lid);
    const gland = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.035, 10), mats.castIronPump);
    gland.rotation.x = Math.PI / 2;
    gland.position.z = 0.048;
    jb.add(gland);
    pipingGroup.add(jb);
  };

  // Helper: Standard clash-free Tier-0 branch from Trench Trunk (Y=-0.09, Z=-3.15)
  // crossing 56mm+ ABOVE Chemical (-0.175) & 79mm+ ABOVE Effluent (-0.30) via 45° sleeve entry
  // into Tank North Wall (Z=-2.20, Y=-0.32 — strictly 55mm below cover slab soffit -0.250!)
  const addTankElectricalBranch = (
    bx: number,
    inTankPoints: [number, number, number][]
  ) => {
    addIp67JunctionBox(bx);
    addPipeRun(
      pipingGroup,
      [
        [bx, -0.09, -3.15],  // Leaves IP67 junction box on Tier-0 trunk
        [bx, -0.09, -2.54],  // Crosses topmost dry zone above Chemical/Suction/Clean/Air/Odor/Backwash
        [bx, -0.32, -2.31],  // 45° descent clearing Effluent (-0.30) & WP01B (-0.36) into cast-in-place sleeve
        ...inTankPoints,
      ],
      0.015,
      mats.pipeElectrical,
      mats
    );
  };

  // 6a. T01-A (WP-01A-A/B 2x0.40kW Sludge Pumps + Float LS-01A) — via X=-5.18 sleeve into T01-A flat sump
  addTankElectricalBranch(-5.18, [
    [-5.18, -0.32, 0.9],    // Runs South under ceiling across T01-B → center wall sleeve → T01-A
    [-4.8, -0.32, 0.9],     // Aligns inside T01-A flat hopper sump (clears sloped concrete wedges!)
    [-4.8, -3.4, 0.9],      // Drops down to WP-01A-A motor (X=-4.80, Z=+1.10)
    [-4.8, -3.4, 1.1],
  ]);
  // Twin branch to standby pump WP-01A-B (X=-4.40, Z=+1.10)
  addPipeRun(
    pipingGroup,
    [
      [-4.8, -3.22, 0.9],
      [-4.4, -3.22, 0.9],
      [-4.4, -3.4, 0.9],
      [-4.4, -3.4, 1.1],
    ],
    0.012,
    mats.pipeElectrical,
    mats
  );

  // 6b. T01-B (WP01B-A/B 2x0.40kW Raw Transfer Pumps + Float LS-01B) — via X=-4.40 sleeve (clears WP01B -4.60 & Backwash -4.25)
  addTankElectricalBranch(-4.4, [
    [-4.4, -0.32, -1.45],   // Clears WP01B discharge riser (-4.60, -1.25) by 200mm
    [-4.4, -3.38, -1.45],   // Drops down behind WP01B-B pump motor
    [-4.35, -3.38, -1.25],  // Terminates at WP01B-B motor head
  ]);
  // Twin branch to duty pump WP01B-A (X=-4.85, Z=-1.25)
  addPipeRun(
    pipingGroup,
    [
      [-4.4, -3.2, -1.45],
      [-4.85, -3.2, -1.45],
      [-4.85, -3.38, -1.45],
      [-4.85, -3.38, -1.25],
    ],
    0.012,
    mats.pipeElectrical,
    mats
  );

  // 6c. FLOWTECH R250 Electromagnetic Flowmeter (220V power + 4–20mA signal inside Main Trench at X=-3.15)
  addIp67JunctionBox(-3.15);
  addPipeRun(
    pipingGroup,
    [
      [-3.15, -0.09, -3.15],
      [-3.15, -0.09, -2.48], // Crosses 59mm above Chemical directly over recessed FLOWTECH R250
      [-3.15, -0.17, -2.48], // Enters FLOWTECH R250 transmitter head top
    ],
    0.012,
    mats.pipeElectrical,
    mats
  );

  // 6d. T07A (Level Float Switch LS-07A dry-run interlock for FP07A) — via X=-2.85 sleeve
  addTankElectricalBranch(-2.85, [
    [-2.85, -0.32, -1.65],
    [-2.85, -1.18, -1.65],  // Drops to LS-07A float level sensor inside T07A
  ]);
  const ls07aFloat = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), mats.valveRed);
  ls07aFloat.position.set(-2.85, -1.2, -1.65);
  pipingGroup.add(ls07aFloat);

  // 6e. T07B (WP07B-A/B 2x0.40kW Clean Effluent Pumps) — via X=-2.14 sleeve (220mm West of Clean Water -1.92)
  addTankElectricalBranch(-2.14, [
    [-2.14, -0.32, -1.52],  // 170mm North of WP07B effluent riser (-1.92, -1.35)
    [-2.14, -3.38, -1.52],
    [-2.12, -3.38, -1.35],  // Terminates at WP07B-A motor head
  ]);
  addPipeRun(
    pipingGroup,
    [
      [-2.14, -3.2, -1.52],
      [-1.72, -3.2, -1.52],
      [-1.72, -3.38, -1.52],
      [-1.72, -3.38, -1.35], // Terminates at WP07B-B motor head
    ],
    0.012,
    mats.pipeElectrical,
    mats
  );

  // 6f. T05 (WP05-A/B 2x0.40kW RAS/WAS Sludge Pumps) — via X=-0.10 sleeve across T02 into T05 flat sump
  addTankElectricalBranch(-0.1, [
    [-0.1, -0.32, 0.85],    // Clears T05 D500 stilling well & RAS riser (-0.30, +1.10); strictly inside flat sump!
    [-0.1, -3.38, 0.85],
    [-0.12, -3.38, 1.1],    // Terminates at WP05-B motor head
  ]);
  addPipeRun(
    pipingGroup,
    [
      [-0.1, -3.2, 0.85],
      [-0.48, -3.2, 0.85],
      [-0.48, -3.38, 0.85],
      [-0.48, -3.38, 1.1],   // Terminates at WP05-A motor head
    ],
    0.012,
    mats.pipeElectrical,
    mats
  );

  // 6g. T04 (WP04-A/B 2x0.75kW Internal Nitrate Recycle Pumps) — via X=+1.45 sleeve across T02 into T04 cage
  addTankElectricalBranch(1.45, [
    [1.45, -0.32, 0.48],    // 170mm North of Nitrate Recycle riser (+1.45, +0.65)
    [1.45, -3.22, 0.48],    // Drops down into WP04 Inox 304 cage
    [1.25, -3.22, 0.48],
    [1.25, -3.38, 0.48],
    [1.25, -3.38, 0.65],    // Terminates at WP04-A motor head
  ]);
  addPipeRun(
    pipingGroup,
    [
      [1.45, -3.22, 0.48],
      [1.65, -3.22, 0.48],
      [1.65, -3.38, 0.48],
      [1.65, -3.38, 0.65],   // Terminates at WP04-B motor head
    ],
    0.012,
    mats.pipeElectrical,
    mats
  );

  // 6h. T02 (WP02-A/B 2x0.40kW Equalization Pumps in East Cage) — via X=+2.52 sleeve (200mm West of WP02 riser +2.72)
  addTankElectricalBranch(2.52, [
    [2.52, -0.32, -1.72],   // 170mm North of WP02 discharge riser (+2.72, -1.55)
    [2.52, -3.38, -1.72],
    [2.52, -3.38, -1.55],   // Terminates at WP02-A motor head
  ]);
  addPipeRun(
    pipingGroup,
    [
      [2.52, -3.2, -1.72],
      [2.92, -3.2, -1.72],
      [2.92, -3.38, -1.72],
      [2.92, -3.38, -1.55],  // Terminates at WP02-B motor head
    ],
    0.012,
    mats.pipeElectrical,
    mats
  );

  // 6i. T03 Anoxic Mixers MX03-B (South-West X=+3.85, Z=+1.65) & MX03-A (North-East X=+5.15, Z=-1.65)
  addTankElectricalBranch(3.85, [
    [3.85, -0.32, 1.78],    // Runs South under ceiling across T03 cleanly above WP02/T03->T04 overflows
    [3.85, -3.15, 1.78],    // Drops down along MX03-B stainless guide rail
    [3.85, -3.15, 1.65],    // Terminates at MX03-B submersible mixer motor
  ]);
  addTankElectricalBranch(5.15, [
    [5.15, -0.32, -1.78],   // East end of Tier-0 trunk capped by IP67 box; feeds MX03-A cleanly
    [5.15, -3.15, -1.78],   // Drops down along MX03-A stainless guide rail
    [5.15, -3.15, -1.65],   // Terminates at MX03-A submersible mixer motor
  ]);

  // Indoor Overhead Dry Electrical Tray along North Back Wall (Y=+2.86, Z=-7.70) feeding AB04, FP07A, QH, DP
  addPipeRun(
    pipingGroup,
    [
      [-5.25, 2.86, -5.85],
      [-5.25, 2.86, -7.7],
      [1.45, 2.86, -7.7],    // 580mm ABOVE hot-air header & 100% clear of all water/chemical lines!
    ],
    0.032,
    mats.pipeElectrical,
    mats
  );
  // End-cap indoor wall distribution box at North-East end of tray + neat drops to AB04-A/B blowers
  addIp67JunctionBox(1.45, 2.86, -7.7);
  [-3.55, -2.25].forEach((bx) => {
    addIp67JunctionBox(bx, 2.86, -7.7);
    addPipeRun(
      pipingGroup,
      [
        [bx, 2.86, -7.7],
        [bx, 0.52, -7.7],
        [bx, 0.52, -6.95],   // Feeds Root Blower AB04-A / AB04-B 2.20kW motor terminal box
      ],
      0.014,
      mats.pipeElectrical,
      mats
    );
  });

  // =========================================================================
  // 7. INSTANCED DYNAMIC SIMULATIONS (ZERO GC IN RENDER LOOP)
  // =========================================================================

  // 7a. Rising Fine Air Bubbles above all 21 diffusers (synced to dynamic water levels)
  const bubblesPerDiffuser = 14;
  const totalBubbles = diffuserPositions.length * bubblesPerDiffuser;
  const bubbleGeo = new THREE.SphereGeometry(0.028, 6, 6);
  const bubbleMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.82,
  });
  const bubbleInstanced = new THREE.InstancedMesh(bubbleGeo, bubbleMat, totalBubbles);
  bubbleInstanced.frustumCulled = false;

  const bubbleSeeds = new Float32Array(totalBubbles * 4);
  const bubbleTankIds: string[] = [];
  const bubbleFallbackCeilingY = new Float32Array(totalBubbles);
  for (let i = 0; i < totalBubbles; i++) {
    const dIdx = Math.floor(i / bubblesPerDiffuser);
    const origin = diffuserPositions[dIdx];
    const tankId = origin.z < 0 ? 'T02' : origin.x > 0 ? 'T04' : 'T06';
    bubbleTankIds.push(tankId);
    bubbleSeeds[i * 4 + 0] = Math.random();
    bubbleSeeds[i * 4 + 1] = (Math.random() - 0.5) * 0.26;
    bubbleSeeds[i * 4 + 2] = (Math.random() - 0.5) * 0.26;
    bubbleSeeds[i * 4 + 3] = 0.28 + Math.random() * 0.22;
    bubbleFallbackCeilingY[i] = TANK_FLOOR_Y + (tankId === 'T02' ? 3.0 : 2.9);
  }
  simulationGroup.add(bubbleInstanced);

  // 7b. Tumbling HDPE MBBR Carriers (D10×10 wheel cylinders) in T02 (14.67%) & T04 (41.67%)
  const t02Spec = TANKS.find((t) => t.id === 'T02')!;
  const t04Spec = TANKS.find((t) => t.id === 'T04')!;
  const mbbrT02Count = 140;
  const mbbrT04Count = 220;
  const totalMBBR = mbbrT02Count + mbbrT04Count;

  const mbbrGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.032, 8);
  const mbbrInstanced = new THREE.InstancedMesh(mbbrGeo, mats.mbbrCarrier, totalMBBR);
  mbbrInstanced.frustumCulled = false;

  const mbbrBase = new Float32Array(totalMBBR * 4);
  const tmpColor = new THREE.Color();
  for (let i = 0; i < totalMBBR; i++) {
    const isT02 = i < mbbrT02Count;
    const spec = isT02 ? t02Spec : t04Spec;
    const x = THREE.MathUtils.lerp(spec.xMin + 0.2, spec.xMax - (isT02 ? 1.05 : 0.2), Math.random());
    const z = THREE.MathUtils.lerp(spec.zMin + 0.2, spec.zMax - 0.2, Math.random());
    const y = TANK_FLOOR_Y + 0.45 + Math.random() * (spec.wlM - 0.72);
    mbbrBase[i * 4 + 0] = x;
    mbbrBase[i * 4 + 1] = y;
    mbbrBase[i * 4 + 2] = z;
    mbbrBase[i * 4 + 3] = Math.random() * Math.PI * 2;
    tmpColor.setHex(isT02 ? 0xf8fafc : 0xe0f2fe).offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
    mbbrInstanced.setColorAt(i, tmpColor);
  }
  if (mbbrInstanced.instanceColor) mbbrInstanced.instanceColor.needsUpdate = true;
  simulationGroup.add(mbbrInstanced);

  // 7c. Animated Flow Tracer Particles along all primary pipe curves
  const totalParticles = flowRoutes.reduce((acc, r) => acc + r.count, 0);
  const particleGeo = new THREE.SphereGeometry(0.048, 8, 8);
  const particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const particleInstanced = new THREE.InstancedMesh(particleGeo, particleMat, totalParticles);
  particleInstanced.frustumCulled = false;

  let pIdx = 0;
  flowRoutes.forEach((route) => {
    tmpColor.setHex(route.colorHex);
    for (let j = 0; j < route.count; j++) {
      particleInstanced.setColorAt(pIdx, tmpColor);
      pIdx++;
    }
  });
  if (particleInstanced.instanceColor) particleInstanced.instanceColor.needsUpdate = true;
  pipeSimGroup.add(particleInstanced);

  // 7d. Expanding Surface Boil, Mixer & Clarifier Ripple Rings riding on live water surfaces
  interface SurfaceRingSpec {
    tankId: string;
    x: number;
    z: number;
    phase: number;
    speed: number;
    minScale: number;
    maxScale: number;
    colorHex: number;
    circuit: FlowCircuitKey;
  }
  const ringSpecs: SurfaceRingSpec[] = [];
  diffuserPositions.forEach((origin, dIdx) => {
    const tankId = origin.z < 0 ? 'T02' : origin.x > 0 ? 'T04' : 'T06';
    for (let k = 0; k < 2; k++) {
      ringSpecs.push({
        tankId,
        x: origin.x,
        z: origin.z,
        phase: (dIdx * 0.23 + k * 0.5) % 1,
        speed: tankId === 'T06' ? 0.55 : 0.95,
        minScale: 0.35,
        maxScale: tankId === 'T06' ? 1.55 : 1.35,
        colorHex: tankId === 'T06' ? 0xfef3c7 : 0xe0f2fe,
        circuit: 'air',
      });
    }
  });
  // T01-A raw inlet splash rings
  for (let k = 0; k < 3; k++) {
    ringSpecs.push({
      tankId: 'T01-A',
      x: -5.15,
      z: 1.65,
      phase: k / 3,
      speed: 0.85,
      minScale: 0.4,
      maxScale: 2.0,
      colorHex: 0xfde68a,
      circuit: 'inlet',
    });
  }
  // T01-B bypass jet rings
  for (let k = 0; k < 2; k++) {
    ringSpecs.push({
      tankId: 'T01-B',
      x: -4.1,
      z: -1.25,
      phase: k * 0.5,
      speed: 0.78,
      minScale: 0.35,
      maxScale: 1.7,
      colorHex: 0xfef3c7,
      circuit: 'wp01b_bypass',
    });
  }
  // T03 MX03 mixer swirl rings
  [
    [5.05, -1.5],
    [3.95, 1.5],
  ].forEach(([mx, mz], mIdx) => {
    for (let k = 0; k < 2; k++) {
      ringSpecs.push({
        tankId: 'T03',
        x: mx,
        z: mz,
        phase: (mIdx * 0.35 + k * 0.5) % 1,
        speed: 0.65,
        minScale: 0.75,
        maxScale: 2.35,
        colorHex: 0xbae6fd,
        circuit: 't03_t04',
      });
    }
  });
  // T05 calm stilling well concentric ripple rings
  for (let k = 0; k < 4; k++) {
    ringSpecs.push({
      tankId: 'T05',
      x: -0.3,
      z: 1.1,
      phase: k / 4,
      speed: 0.38,
      minScale: 1.15,
      maxScale: 3.3,
      colorHex: 0x67e8f9,
      circuit: 't04_t05',
    });
  }
  // T07A & T07B inlet ripples
  for (let k = 0; k < 2; k++) {
    ringSpecs.push({
      tankId: 'T07A',
      x: -2.85,
      z: -0.55,
      phase: k * 0.5,
      speed: 0.7,
      minScale: 0.35,
      maxScale: 1.45,
      colorHex: 0x7dd3fc,
      circuit: 't05_t07a',
    });
  }
  for (let k = 0; k < 3; k++) {
    ringSpecs.push({
      tankId: 'T07B',
      x: -1.92,
      z: -1.2,
      phase: k / 3,
      speed: 0.8,
      minScale: 0.35,
      maxScale: 1.65,
      colorHex: 0x22d3ee,
      circuit: 'fp07_filter',
    });
  }

  const ringGeo = new THREE.RingGeometry(0.14, 0.2, 20);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ringInstanced = new THREE.InstancedMesh(ringGeo, ringMat, ringSpecs.length);
  ringInstanced.frustumCulled = false;
  ringSpecs.forEach((rs, idx) => {
    tmpColor.setHex(rs.colorHex);
    ringInstanced.setColorAt(idx, tmpColor);
  });
  if (ringInstanced.instanceColor) ringInstanced.instanceColor.needsUpdate = true;
  simulationGroup.add(ringInstanced);

  // 7e. Gravity Overflow & Inlet Waterfall Droplets
  interface CascadeDropSpec {
    tankId: string;
    startX: number;
    startY: number;
    startZ: number;
    dx: number;
    dz: number;
    phase: number;
    speed: number;
    colorHex: number;
    circuit: FlowCircuitKey;
  }
  const dropSpecs: CascadeDropSpec[] = [];
  // T01-A raw inlet waterfall
  for (let k = 0; k < 8; k++) {
    dropSpecs.push({
      tankId: 'T01-A',
      startX: -5.15 + (Math.random() - 0.5) * 0.08,
      startY: -1.55,
      startZ: 1.65 + (Math.random() - 0.5) * 0.08,
      dx: 0,
      dz: 0,
      phase: k / 8,
      speed: 1.45,
      colorHex: 0xd97706,
      circuit: 'inlet',
    });
  }
  // T02 WP01B discharge waterfall
  for (let k = 0; k < 6; k++) {
    dropSpecs.push({
      tankId: 'T02',
      startX: -0.85 + (Math.random() - 0.5) * 0.04,
      startY: -0.55,
      startZ: -1.65 + (Math.random() - 0.5) * 0.04,
      dx: 0,
      dz: 0,
      phase: k / 6,
      speed: 1.5,
      colorHex: 0xf59e0b,
      circuit: 'wp01b',
    });
  }
  // T03 -> T04 gravity overflow cascade (Updated 12.11!)
  for (let k = 0; k < 7; k++) {
    dropSpecs.push({
      tankId: 'T04',
      startX: 3.06,
      startY: -0.78,
      startZ: 0.85 + (Math.random() - 0.5) * 0.05,
      dx: -0.18,
      dz: 0,
      phase: k / 7,
      speed: 1.35,
      colorHex: 0x38bdf8,
      circuit: 't03_t04',
    });
  }
  // T05 sawtooth weir North & West trickle droplets
  for (let k = 0; k < 6; k++) {
    dropSpecs.push({
      tankId: 'T05',
      startX: -1.0 + k * 0.3,
      startY: -0.92,
      startZ: 0.24,
      dx: 0,
      dz: -0.08,
      phase: (k * 0.19) % 1,
      speed: 1.15,
      colorHex: 0x67e8f9,
      circuit: 't05_t07a',
    });
  }
  for (let k = 0; k < 6; k++) {
    dropSpecs.push({
      tankId: 'T05',
      startX: -1.1,
      startY: -0.92,
      startZ: 0.4 + k * 0.28,
      dx: -0.08,
      dz: 0,
      phase: (k * 0.23 + 0.4) % 1,
      speed: 1.15,
      colorHex: 0x67e8f9,
      circuit: 't05_t07a',
    });
  }

  const dropGeo = new THREE.SphereGeometry(0.028, 6, 6);
  const dropMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
  });
  const dropInstanced = new THREE.InstancedMesh(dropGeo, dropMat, dropSpecs.length);
  dropInstanced.frustumCulled = false;
  dropSpecs.forEach((ds, idx) => {
    tmpColor.setHex(ds.colorHex);
    dropInstanced.setColorAt(idx, tmpColor);
  });
  if (dropInstanced.instanceColor) dropInstanced.instanceColor.needsUpdate = true;
  simulationGroup.add(dropInstanced);

  // 7f. High-Density MBBR Aeration Micro-Bubble Plume Particle System (T02 & T04)
  const particleSpriteTex = createParticleGlowTexture();
  const aerationDiffusers = diffuserPositions.filter((d) => d.z < 0 || d.x > 0); // 10 in T02 + 10 in T04
  const aeroPerDiffuser = 138; // 46 baseline (1x) + 92 peak boost (3x total = 2,760 plume glow particles)
  const aeroCount = aerationDiffusers.length * aeroPerDiffuser;
  const aeroPositions = new Float32Array(aeroCount * 3);
  const aeroColors = new Float32Array(aeroCount * 3);
  const aeroSeeds = new Float32Array(aeroCount * 4);
  const aeroTankIndices = new Float32Array(aeroCount);
  const aeroDensityTiers = new Float32Array(aeroCount);

  for (let i = 0; i < aeroCount; i++) {
    const dIdx = Math.floor(i / aeroPerDiffuser);
    const origin = aerationDiffusers[dIdx];
    const isT04 = origin.z > 0;

    aeroPositions[i * 3 + 0] = origin.x;
    aeroPositions[i * 3 + 1] = origin.y;
    aeroPositions[i * 3 + 2] = origin.z;

    aeroSeeds[i * 4 + 0] = Math.random(); // phase
    aeroSeeds[i * 4 + 1] = Math.random() * Math.PI * 2; // spiral angle
    aeroSeeds[i * 4 + 2] = 0.08 + Math.random() * 0.22; // radial spread (m)
    aeroSeeds[i * 4 + 3] = 0.34 + Math.random() * 0.28; // rise speed
    aeroTankIndices[i] = isT04 ? 1.0 : 0.0;
    aeroDensityTiers[i] = i % 3 === 0 ? 0.0 : 1.0;

    tmpColor
      .setHex(isT04 ? 0xbae6fd : 0xe0f2fe)
      .offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
    aeroColors[i * 3 + 0] = tmpColor.r;
    aeroColors[i * 3 + 1] = tmpColor.g;
    aeroColors[i * 3 + 2] = tmpColor.b;
  }

  const aeroGeo = new THREE.BufferGeometry();
  aeroGeo.setAttribute('position', new THREE.BufferAttribute(aeroPositions, 3));
  aeroGeo.setAttribute('color', new THREE.BufferAttribute(aeroColors, 3));
  aeroGeo.setAttribute('aSeed', new THREE.BufferAttribute(aeroSeeds, 4));
  aeroGeo.setAttribute('aTankIndex', new THREE.BufferAttribute(aeroTankIndices, 1));
  aeroGeo.setAttribute('aDensityTier', new THREE.BufferAttribute(aeroDensityTiers, 1));

  const aeroUniforms = {
    uTime: { value: 0 },
    uAeroPhase: { value: 0 },
    uSimActive: { value: 1.0 },
    uAerationBoost: { value: 0.0 },
    uMixerPhase: { value: 0 },
    uMixerActivity: { value: 1.0 },
    uT03FlowPhase: { value: 0 },
    uT03FlowActivity: { value: 1.0 },
    uTopY: {
      value: new THREE.Vector3(
        TANK_FLOOR_Y + t02Spec.wlM,
        TANK_FLOOR_Y + t04Spec.wlM,
        TANK_FLOOR_Y + 2.95
      ),
    },
  };

  const aeroMat = new THREE.PointsMaterial({
    size: 0.095,
    map: particleSpriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  aeroMat.customProgramCacheKey = () => 'wwtp-aero-particles-v2';
  aeroMat.onBeforeCompile = (shader) => {
    shader.uniforms.uAeroPhase = aeroUniforms.uAeroPhase;
    shader.uniforms.uAerationBoost = aeroUniforms.uAerationBoost;
    shader.uniforms.uTopY = aeroUniforms.uTopY;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uAeroPhase;
        uniform float uAerationBoost;
        uniform vec3 uTopY;
        attribute vec4 aSeed;
        attribute float aTankIndex;
        attribute float aDensityTier;
        varying float vParticleAlpha;
        varying float vPointScale;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float tierAlpha = aDensityTier < 0.5 ? 1.0 : smoothstep(0.0, 0.25, uAerationBoost);
        float p = fract(aSeed.x + uAeroPhase * aSeed.w);
        float topY = (aTankIndex < 0.5 ? uTopY.x : uTopY.y) - 0.03;
        float spiral = aSeed.y + p * 7.5 + uAeroPhase * 2.2;
        float flare = 0.22 + pow(p, 1.35) * (1.35 + uAerationBoost * 0.28);
        float swirlR = aSeed.z * flare;
        transformed.x += cos(spiral) * swirlR + sin(uAeroPhase * 2.5 + aSeed.y) * 0.025;
        transformed.z += sin(spiral) * swirlR + cos(uAeroPhase * 2.1 + aSeed.y) * 0.025;
        transformed.y = mix(position.y, topY, p);
        // Subtle air-lift convection roll near surface
        float roll = smoothstep(0.75, 1.0, p);
        transformed.x += cos(aSeed.y) * roll * (0.14 + uAerationBoost * 0.08);
        transformed.z += sin(aSeed.y) * roll * (0.14 + uAerationBoost * 0.08);
        vParticleAlpha = tierAlpha * smoothstep(0.0, 0.1, p) * (1.0 - smoothstep(0.84, 1.0, p));
        vPointScale = tierAlpha > 0.005 ? (0.65 + p * 0.7) * (1.0 + uAerationBoost * 0.15) : 0.0;
        `
      )
      .replace(
        'gl_PointSize = size;',
        'gl_PointSize = size * vPointScale;'
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying float vParticleAlpha;
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        diffuseColor.a *= vParticleAlpha;
        `
      );
  };

  const aeroPoints = new THREE.Points(aeroGeo, aeroMat);
  aeroPoints.frustumCulled = false;
  aeroPoints.renderOrder = 5;
  simulationGroup.add(aeroPoints);

  // 7g. Anoxic Tank (T03) MX03 Swirl & Hydraulic Flow Particle System
  const t03Spec = TANKS.find((t) => t.id === 'T03')!;
  const anoxicCount = 560;
  const anoxicPositions = new Float32Array(anoxicCount * 3);
  const anoxicColors = new Float32Array(anoxicCount * 3);
  const anoxicSeeds = new Float32Array(anoxicCount * 4);
  const anoxicModes = new Float32Array(anoxicCount);
  const t03CX = (t03Spec.xMin + t03Spec.xMax) * 0.5; // 4.50
  const t03CZ = (t03Spec.zMin + t03Spec.zMax) * 0.5; // 0.00

  for (let i = 0; i < anoxicCount; i++) {
    const isOverflowStream = i >= 420;
    anoxicModes[i] = isOverflowStream ? 1.0 : 0.0;

    anoxicPositions[i * 3 + 0] = t03CX;
    anoxicPositions[i * 3 + 1] = TANK_FLOOR_Y + 0.35;
    anoxicPositions[i * 3 + 2] = t03CZ;

    anoxicSeeds[i * 4 + 0] = Math.random(); // phase
    anoxicSeeds[i * 4 + 1] = isOverflowStream ? Math.random() : 0.25 + Math.random() * 0.7; // radial track or jitter
    anoxicSeeds[i * 4 + 2] = 0.08 + Math.random() * 0.84; // vertical depth ratio
    anoxicSeeds[i * 4 + 3] = isOverflowStream ? 0.16 + Math.random() * 0.1 : 0.14 + Math.random() * 0.14; // speed

    tmpColor
      .setHex(isOverflowStream ? 0x38bdf8 : i % 3 === 0 ? 0x99f6e4 : 0x5eead4)
      .offsetHSL(0, 0, (Math.random() - 0.5) * 0.07);
    anoxicColors[i * 3 + 0] = tmpColor.r;
    anoxicColors[i * 3 + 1] = tmpColor.g;
    anoxicColors[i * 3 + 2] = tmpColor.b;
  }

  const anoxicGeo = new THREE.BufferGeometry();
  anoxicGeo.setAttribute('position', new THREE.BufferAttribute(anoxicPositions, 3));
  anoxicGeo.setAttribute('color', new THREE.BufferAttribute(anoxicColors, 3));
  anoxicGeo.setAttribute('aSeed', new THREE.BufferAttribute(anoxicSeeds, 4));
  anoxicGeo.setAttribute('aMode', new THREE.BufferAttribute(anoxicModes, 1));

  const anoxicMat = new THREE.PointsMaterial({
    size: 0.115,
    map: particleSpriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  anoxicMat.customProgramCacheKey = () => 'wwtp-anoxic-particles-v2';
  anoxicMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = aeroUniforms.uTime;
    shader.uniforms.uMixerPhase = aeroUniforms.uMixerPhase;
    shader.uniforms.uMixerActivity = aeroUniforms.uMixerActivity;
    shader.uniforms.uT03FlowPhase = aeroUniforms.uT03FlowPhase;
    shader.uniforms.uT03FlowActivity = aeroUniforms.uT03FlowActivity;
    shader.uniforms.uTopY = aeroUniforms.uTopY;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uMixerPhase;
        uniform float uMixerActivity;
        uniform float uT03FlowPhase;
        uniform float uT03FlowActivity;
        uniform vec3 uTopY;
        attribute vec4 aSeed;
        attribute float aMode;
        varying float vParticleAlpha;
        varying float vPointScale;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float floorY = ${TANK_FLOOR_Y.toFixed(2)} + 0.18;
        float topY = uTopY.z - 0.1;
        if (aMode < 0.5) {
          // MX03 twin-mixer elliptical racetrack & helical suspension inside T03 (responds to MX03 speed & reversal)
          float ang = (aSeed.x + uMixerPhase * aSeed.w) * 6.2831853;
          float rx = 0.78 * aSeed.y;
          float rz = 1.82 * aSeed.y;
          float act = clamp(uMixerActivity, 0.0, 2.0);
          float swirlAmp = 0.25 + 0.75 * smoothstep(0.0, 0.4, act);
          transformed.x = position.x + cos(ang) * rx + sin(ang * 2.0 + uMixerPhase * 1.3) * 0.08 * swirlAmp;
          transformed.z = position.z + sin(ang) * rz;
          float hWave = 0.5 + 0.5 * sin(ang * 2.0 + aSeed.z * 6.2831 + uMixerPhase * 1.4);
          transformed.y = mix(floorY, topY, mix(aSeed.z, hWave, 0.35 * swirlAmp));
          vParticleAlpha = mix(0.28, 0.82 + 0.18 * sin(uTime * 2.5 + aSeed.x * 6.2831), smoothstep(0.0, 0.35, act));
          vPointScale = (0.72 + 0.34 * sin(ang + aSeed.z * 3.1415)) * (0.85 + 0.2 * clamp(act, 0.0, 1.8));
        } else {
          // Directed hydraulic stream from North/RAS inlets toward T03 -> T04 overflow (3.55, -0.82, 0.85)
          float p = fract(aSeed.x + uT03FlowPhase * aSeed.w);
          float flowAct = smoothstep(0.02, 0.25, uT03FlowActivity);
          float startX = 4.15 + (aSeed.y - 0.5) * 0.7;
          float startZ = -1.55 + (aSeed.z - 0.5) * 0.4;
          float midX = 4.95;
          float midZ = -0.15;
          float endX = 3.58;
          float endZ = 0.85 + (aSeed.y - 0.5) * 0.18;
          float inv = 1.0 - p;
          transformed.x = inv * inv * startX + 2.0 * inv * p * midX + p * p * endX;
          transformed.z = inv * inv * startZ + 2.0 * inv * p * midZ + p * p * endZ;
          float arcY = mix(topY - 0.35, topY - 0.04, p) + sin(p * 12.56 + uT03FlowPhase * 2.0) * 0.14;
          transformed.y = clamp(arcY, floorY, topY);
          vParticleAlpha = flowAct * smoothstep(0.0, 0.15, p) * (1.0 - smoothstep(0.82, 1.0, p));
          vPointScale = (0.85 + 0.4 * sin(p * 3.14159)) * (0.65 + 0.45 * flowAct);
        }
        `
      )
      .replace(
        'gl_PointSize = size;',
        'gl_PointSize = size * vPointScale;'
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying float vParticleAlpha;
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        diffuseColor.a *= vParticleAlpha;
        `
      );
  };

  const anoxicPoints = new THREE.Points(anoxicGeo, anoxicMat);
  anoxicPoints.frustumCulled = false;
  anoxicPoints.renderOrder = 5;
  simulationGroup.add(anoxicPoints);

  // 7h. GLSL Water-Shader Fine Micro-Bubble Plume (T02 & T04 Aerobic 1x/3x Turbo + T03 Anoxic, bottom-to-surface)
  const aeroMicroPerDiffuser = 300; // 100 baseline (1x) + 200 peak boost (3x total = 6,000 aerobic micro-bubbles!)
  const anoxicMicroCount = 750;     // 750 fine rising bubbles distributed across T03 Anoxic floor
  const microCount = aerationDiffusers.length * aeroMicroPerDiffuser + anoxicMicroCount;
  const microPositions = new Float32Array(microCount * 3);
  const microColors = new Float32Array(microCount * 3);
  const microSeeds = new Float32Array(microCount * 4);
  const microTankIndices = new Float32Array(microCount);
  const microSizeFactors = new Float32Array(microCount);
  const microDensityTiers = new Float32Array(microCount);

  const aeroTotalMicro = aerationDiffusers.length * aeroMicroPerDiffuser;
  for (let i = 0; i < microCount; i++) {
    if (i < aeroTotalMicro) {
      const dIdx = Math.floor(i / aeroMicroPerDiffuser);
      const origin = aerationDiffusers[dIdx];
      const isT04 = origin.z > 0;
      const rInit = Math.random() * 0.16;
      const aInit = Math.random() * Math.PI * 2;
      microPositions[i * 3 + 0] = origin.x + Math.cos(aInit) * rInit;
      microPositions[i * 3 + 1] = origin.y + 0.02;
      microPositions[i * 3 + 2] = origin.z + Math.sin(aInit) * rInit;

      microSeeds[i * 4 + 0] = Math.random(); // phase
      microSeeds[i * 4 + 1] = Math.random() * Math.PI * 2; // helical angle
      microSeeds[i * 4 + 2] = 0.06 + Math.random() * 0.24; // plume flare spread
      microSeeds[i * 4 + 3] = 0.28 + Math.random() * 0.28; // rise speed
      microTankIndices[i] = isT04 ? 1.0 : 0.0;
      microSizeFactors[i] = 0.68 + Math.random() * 0.65;
      microDensityTiers[i] = i % 3 === 0 ? 0.0 : 1.0; // 1/3 at 1x, 3/3 = 3x during Turbo Aeration!

      tmpColor.setHex(isT04 ? 0xdbeafe : 0xe0f2fe).offsetHSL(0, 0, (Math.random() - 0.5) * 0.05);
    } else {
      // T03 Anoxic tank bottom micro-bubble release (concentrated near MX03 circulation zones + floor grid)
      const localIdx = i - aeroTotalMicro;
      const cluster = localIdx % 3;
      let bx: number;
      let bz: number;
      if (cluster === 0) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.12 + Math.random() * 0.72;
        bx = 5.0 + Math.cos(ang) * rad * 0.65;
        bz = -1.35 + Math.sin(ang) * rad;
      } else if (cluster === 1) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.12 + Math.random() * 0.72;
        bx = 4.0 + Math.cos(ang) * rad * 0.65;
        bz = 1.35 + Math.sin(ang) * rad;
      } else {
        bx = THREE.MathUtils.lerp(t03Spec.xMin + 0.18, t03Spec.xMax - 0.18, Math.random());
        bz = THREE.MathUtils.lerp(t03Spec.zMin + 0.2, t03Spec.zMax - 0.2, Math.random());
      }
      microPositions[i * 3 + 0] = bx;
      microPositions[i * 3 + 1] = TANK_FLOOR_Y + 0.12;
      microPositions[i * 3 + 2] = bz;

      microSeeds[i * 4 + 0] = Math.random(); // phase
      microSeeds[i * 4 + 1] = Math.random() * Math.PI * 2; // helical angle
      microSeeds[i * 4 + 2] = 0.05 + Math.random() * 0.18; // gentle spiral wobble
      microSeeds[i * 4 + 3] = 0.18 + Math.random() * 0.2; // calmer rise in anoxic tank
      microTankIndices[i] = 2.0;
      microSizeFactors[i] = 0.58 + Math.random() * 0.58;
      microDensityTiers[i] = 0.0;

      tmpColor.setHex(0xccfbf1).offsetHSL(0, 0, (Math.random() - 0.5) * 0.05);
    }

    microColors[i * 3 + 0] = tmpColor.r;
    microColors[i * 3 + 1] = tmpColor.g;
    microColors[i * 3 + 2] = tmpColor.b;
  }

  const microGeo = new THREE.BufferGeometry();
  microGeo.setAttribute('position', new THREE.BufferAttribute(microPositions, 3));
  microGeo.setAttribute('color', new THREE.BufferAttribute(microColors, 3));
  microGeo.setAttribute('aSeed', new THREE.BufferAttribute(microSeeds, 4));
  microGeo.setAttribute('aTankIndex', new THREE.BufferAttribute(microTankIndices, 1));
  microGeo.setAttribute('aSizeFactor', new THREE.BufferAttribute(microSizeFactors, 1));
  microGeo.setAttribute('aDensityTier', new THREE.BufferAttribute(microDensityTiers, 1));

  const microMat = new THREE.PointsMaterial({
    size: 0.068,
    vertexColors: true,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    blending: THREE.NormalBlending,
    sizeAttenuation: true,
  });
  microMat.customProgramCacheKey = () => 'wwtp-water-microbubbles-v2';
  microMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = aeroUniforms.uTime;
    shader.uniforms.uAeroPhase = aeroUniforms.uAeroPhase;
    shader.uniforms.uSimActive = aeroUniforms.uSimActive;
    shader.uniforms.uAerationBoost = aeroUniforms.uAerationBoost;
    shader.uniforms.uTopY = aeroUniforms.uTopY;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uAeroPhase;
        uniform float uSimActive;
        uniform float uAerationBoost;
        uniform vec3 uTopY;
        attribute vec4 aSeed;
        attribute float aTankIndex;
        attribute float aSizeFactor;
        attribute float aDensityTier;
        varying float vBubbleAlpha;
        varying float vHeightRatio;
        varying float vBubblePhase;
        varying float vPointScale;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float isAerobic = aTankIndex < 1.5 ? 1.0 : 0.0;
        float tierAlpha = aDensityTier < 0.5 ? 1.0 : smoothstep(0.0, 0.25, uAerationBoost);
        float tClock = isAerobic > 0.5 ? uAeroPhase : uTime;
        float p = fract(aSeed.x + tClock * aSeed.w);
        float topY = (aTankIndex < 0.5 ? uTopY.x : (aTankIndex < 1.5 ? uTopY.y : uTopY.z)) - 0.02;
        float spiralFreq = aTankIndex > 1.5 ? 10.5 : 8.5;
        float spiral = aSeed.y + p * spiralFreq + tClock * (aTankIndex > 1.5 ? 2.1 : 3.2);
        float flare = 0.25 + pow(p, 1.25) * (1.45 + isAerobic * uAerationBoost * 0.3);
        float swirlR = aSeed.z * flare;
        transformed.x += cos(spiral) * swirlR + sin(tClock * 3.1 + aSeed.y) * 0.022;
        transformed.z += sin(spiral) * swirlR + cos(tClock * 2.7 + aSeed.y) * 0.022;
        // Buoyant acceleration upward from tank bottom to dynamic water surface
        transformed.y = mix(position.y, topY, pow(p, 0.92));
        // Subtle convective drift near water surface
        float surfRoll = smoothstep(0.76, 1.0, p);
        transformed.x += cos(aSeed.y) * surfRoll * (0.1 + isAerobic * uAerationBoost * 0.08);
        transformed.z += sin(aSeed.y) * surfRoll * (0.1 + isAerobic * uAerationBoost * 0.08);
        vHeightRatio = p;
        vBubblePhase = aSeed.x;
        vBubbleAlpha = uSimActive * tierAlpha * smoothstep(0.0, 0.08, p) * (1.0 - smoothstep(0.88, 1.0, p));
        vPointScale = tierAlpha > 0.005 ? aSizeFactor * (0.68 + p * 0.55) * (1.0 + isAerobic * uAerationBoost * 0.14) : 0.0;
        `
      )
      .replace(
        'gl_PointSize = size;',
        'gl_PointSize = size * vPointScale;'
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        varying float vBubbleAlpha;
        varying float vHeightRatio;
        varying float vBubblePhase;
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec2 bUv = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(bUv, bUv);
        if (r2 > 1.0) discard;
        float r = sqrt(r2);
        float nz = sqrt(max(0.0, 1.0 - r2));
        float fresnel = pow(1.0 - nz, 2.0);
        vec2 glintDelta = bUv - vec2(-0.34, -0.34);
        float glint = exp(-dot(glintDelta, glintDelta) * 18.0);
        float shimmer = 0.88 + 0.12 * sin(uTime * 5.8 + vBubblePhase * 28.0);
        vec3 rimCol = mix(vec3(0.58, 0.9, 1.0), vec3(1.0, 1.0, 1.0), clamp(fresnel * 0.85 + glint, 0.0, 1.0));
        vec3 bodyCol = mix(diffuseColor.rgb, vec3(0.92, 0.99, 1.0), 0.25 + vHeightRatio * 0.5);
        diffuseColor.rgb = mix(bodyCol, rimCol, clamp(fresnel * 0.88 + glint, 0.0, 1.0)) * shimmer;
        float bubbleShapeAlpha = (0.3 + fresnel * 0.7 + glint * 0.65) * smoothstep(1.0, 0.72, r);
        diffuseColor.a *= clamp(bubbleShapeAlpha, 0.0, 1.0) * vBubbleAlpha;
        `
      );
  };

  const microBubblePoints = new THREE.Points(microGeo, microMat);
  microBubblePoints.frustumCulled = false;
  microBubblePoints.renderOrder = 6;
  simulationGroup.add(microBubblePoints);

  // 7i. Inter-Tank Hydraulic Flow Particle Paths (T01 -> T02 -> T03 -> T04 -> T05 -> T07A, NO3, RAS/WAS, Bypass & Backwash)
  interface HydraulicPathSpec {
    curve: THREE.CatmullRomCurve3;
    colorHex: number;
    speed: number;
    trains: number;
    tubeRadius: number;
    circuit: FlowCircuitKey;
    dormantHide?: boolean;
  }

  const hydraulicPathsGroup = new THREE.Group();
  hydraulicPathsGroup.name = 'HydraulicFlowParticlePaths';
  simulationGroup.add(hydraulicPathsGroup);

  const makeSmoothHydraulicCurve = (pts: [number, number, number][]) =>
    new THREE.CatmullRomCurve3(
      pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      false,
      'catmullrom',
      0.35
    );

  const wasHydraulicCurve = makeSmoothHydraulicCurve([
    [-0.3, -3.42, 1.1],
    [-0.3, -0.36, 1.1],
    [-0.3, -0.36, 0.25],
    [-1.45, -0.36, 0.25],
    [-2.15, -0.36, 0.25],
    [-2.15, -1.05, 0.25],
    [-2.42, -1.85, 0.65],
  ]);

  const wp01bBypassHydraulicCurve = makeSmoothHydraulicCurve([
    [-4.6, -3.15, -1.25],
    [-4.6, -0.65, -1.25],
    [-4.1, -0.65, -1.25],
    [-4.1, -3.28, -1.25],
    [-4.35, -2.65, -1.62],
    [-4.75, -2.35, -1.42],
  ]);

  const hydraulicPaths: HydraulicPathSpec[] = [
    // 0. T01-A -> T01-B (Anaerobic compartments via 3x D114 partition ports)
    {
      curve: makeSmoothHydraulicCurve([
        [-5.15, -1.62, 1.65],
        [-4.85, -2.55, 1.05],
        [-4.6, -2.05, 0.35],
        [-4.6, -2.05, -0.35],
        [-4.55, -2.45, -1.15],
      ]),
      colorHex: 0xfbbf24,
      speed: 0.24,
      trains: 6,
      tubeRadius: 0.012,
      circuit: 't01_ab',
    },
    // 1. T01-B -> FLOWTECH R250 -> T02 Equalization Tank (longitudinal sweep toward WP02)
    {
      curve: makeSmoothHydraulicCurve([
        [-4.6, -3.15, -1.25],
        [-4.6, -0.36, -1.65],
        [-4.45, -0.36, -2.48],
        [-1.05, -0.36, -2.48],
        [-0.85, -0.58, -1.65],
        [-0.45, -1.52, -1.28],
        [0.65, -1.72, -1.05],
        [1.75, -1.62, -1.25],
        [2.68, -2.25, -1.55],
      ]),
      colorHex: 0xf59e0b,
      speed: 0.2,
      trains: 9,
      tubeRadius: 0.014,
      circuit: 'wp01b',
    },
    // 2. T02 Equalization -> T03 Anoxic Tank (WP02 transfer & S-curve sweep past MX03 mixers)
    {
      curve: makeSmoothHydraulicCurve([
        [2.72, -3.05, -1.55],
        [2.72, -0.45, -1.55],
        [3.95, -0.45, -1.55],
        [3.95, -0.92, -1.55],
        [4.78, -1.32, -0.92],
        [4.82, -1.48, -0.05],
        [4.22, -1.22, 0.72],
        [3.85, -0.84, 0.85],
      ]),
      colorHex: 0x2dd4bf,
      speed: 0.24,
      trains: 10,
      tubeRadius: 0.015,
      circuit: 'wp02',
    },
    // 3. T02 -> T03 Mid-compartment hydraulic bridge (slotted weir connection)
    {
      curve: makeSmoothHydraulicCurve([
        [1.95, -1.38, -0.82],
        [2.85, -0.88, -0.72],
        [3.12, -0.72, -0.7],
        [3.68, -0.72, -0.7],
        [4.35, -1.18, -0.42],
      ]),
      colorHex: 0x5eead4,
      speed: 0.28,
      trains: 5,
      tubeRadius: 0.011,
      circuit: 'wp02',
    },
    // 4. T03 Anoxic -> T04 Aerobic MBBR (Updated 12.11 gravity overflow & sweep to T05 weir)
    {
      curve: makeSmoothHydraulicCurve([
        [4.12, -1.12, 0.85],
        [3.85, -0.82, 0.85],
        [3.4, -0.82, 0.85],
        [3.08, -0.82, 0.85],
        [2.82, -1.35, 0.96],
        [2.18, -1.65, 1.16],
        [1.58, -1.42, 1.12],
        [1.12, -0.88, 1.1],
      ]),
      colorHex: 0x7dd3fc,
      speed: 0.27,
      trains: 10,
      tubeRadius: 0.015,
      circuit: 't03_t04',
    },
    // 5. T04 MBBR -> T03 Anoxic (Internal Nitrate Recycle 3.0 m3/h — supports boost, stop & reverse)
    {
      curve: makeSmoothHydraulicCurve([
        [1.45, -3.05, 0.65],
        [1.45, -0.42, 0.65],
        [4.15, -0.42, 0.65],
        [4.15, -0.95, 0.65],
        [4.42, -1.35, 0.22],
      ]),
      colorHex: 0xa78bfa,
      speed: 0.25,
      trains: 7,
      tubeRadius: 0.012,
      circuit: 'wp04_nitrate',
    },
    // 6. T04 MBBR -> T05 Clarifier -> T07A Buffer
    {
      curve: makeSmoothHydraulicCurve([
        [1.12, -0.87, 1.1],
        [0.8, -0.87, 1.1],
        [-0.3, -0.87, 1.1],
        [-0.3, -1.45, 1.1],
        [-0.78, -1.24, 0.64],
        [-1.18, -0.96, 0.28],
        [-2.85, -0.96, -0.22],
        [-2.85, -1.38, -0.55],
      ]),
      colorHex: 0x22d3ee,
      speed: 0.23,
      trains: 10,
      tubeRadius: 0.014,
      circuit: 't04_t05',
    },
    // 7. T05 Clarifier -> T03 Anoxic (Return Activated Sludge RAS)
    {
      curve: makeSmoothHydraulicCurve([
        [-0.3, -3.42, 1.1],
        [-0.3, -0.44, 0.32],
        [1.65, -0.44, 0.32],
        [3.92, -0.44, 0.32],
        [4.15, -1.12, 0.15],
        [4.55, -1.65, -0.35],
      ]),
      colorHex: 0xd97706,
      speed: 0.22,
      trains: 7,
      tubeRadius: 0.012,
      circuit: 'wp05_ras',
      dormantHide: true,
    },
    // 8. T05 Clarifier -> T06 Sludge Digestion Tank (Excess Sludge Waste WAS — activates when WP05 = WAS / Both)
    {
      curve: wasHydraulicCurve,
      colorHex: 0xea580c,
      speed: 0.25,
      trains: 7,
      tubeRadius: 0.013,
      circuit: 'wp05_was',
      dormantHide: true,
    },
    // 9. T01-B DN34 Hydraulic Bypass Mixing Loop (surges when WP01B = Bypass)
    {
      curve: wp01bBypassHydraulicCurve,
      colorHex: 0xfbbf24,
      speed: 0.32,
      trains: 5,
      tubeRadius: 0.011,
      circuit: 'wp01b_bypass',
      dormantHide: true,
    },
    // 10. FT07 Pressure Filter Backwash Return -> Exposed Wall Line -> Trench -> T01-B (activates when FP07A = Backwash)
    {
      curve: backwashCurve,
      colorHex: 0xf97316,
      speed: 0.24,
      trains: 9,
      tubeRadius: 0.014,
      circuit: 'fp07_backwash',
      dormantHide: true,
    },
  ];

  const hydraulicTubeGeos: THREE.TubeGeometry[] = [];
  const hydraulicTubeMats: THREE.MeshBasicMaterial[] = [];
  hydraulicPaths.forEach((hp) => {
    const tubeGeo = new THREE.TubeGeometry(hp.curve, 64, hp.tubeRadius, 6, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: hp.colorHex,
      transparent: true,
      opacity: hp.dormantHide ? 0.0 : 0.36,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    tubeMesh.renderOrder = 7;
    hydraulicPathsGroup.add(tubeMesh);
    hydraulicTubeGeos.push(tubeGeo);
    hydraulicTubeMats.push(tubeMat);
  });

  const beadsPerTrain = 4;
  const totalCometInstances = hydraulicPaths.reduce((acc, p) => acc + p.trains * beadsPerTrain, 0);
  const cometGeo = new THREE.ConeGeometry(0.038, 0.15, 8);
  cometGeo.rotateX(Math.PI / 2); // Point cone tip along +Z for tangent alignment
  const cometMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const cometInstanced = new THREE.InstancedMesh(cometGeo, cometMat, totalCometInstances);
  cometInstanced.frustumCulled = false;
  cometInstanced.renderOrder = 8;

  let cIdx = 0;
  hydraulicPaths.forEach((hp) => {
    for (let tr = 0; tr < hp.trains; tr++) {
      for (let b = 0; b < beadsPerTrain; b++) {
        tmpColor.setHex(hp.colorHex);
        if (b === 0) {
          tmpColor.lerp(new THREE.Color(0xffffff), 0.35);
        } else {
          tmpColor.multiplyScalar(1 - b * 0.18);
        }
        cometInstanced.setColorAt(cIdx, tmpColor);
        cIdx++;
      }
    }
  });
  if (cometInstanced.instanceColor) cometInstanced.instanceColor.needsUpdate = true;
  hydraulicPathsGroup.add(cometInstanced);

  // 7j. High-Density Inter-Basin Wastewater Flow Particle System (T01 -> T02 -> T03 -> T04 -> T05 -> T07A + NO3, RAS/WAS, Bypass & Backwash)
  // Pre-baked curve frame LUT (64 samples/stream) enables 1,700+ swirling droplets at 60fps with zero GC allocations.
  interface FlowStreamSpec {
    curve: THREE.CatmullRomCurve3;
    startHex: number;
    endHex: number;
    speed: number;
    count: number;
    radiusMin: number;
    radiusMax: number;
    swirlTurns: number;
    circuit: FlowCircuitKey;
    dormantHide?: boolean;
  }

  const flowStreams: FlowStreamSpec[] = [
    // 0. T01-B -> T02 Equalization inlet sweep
    {
      curve: hydraulicPaths[1].curve,
      startHex: 0xd97706,
      endHex: 0xf59e0b,
      speed: 0.21,
      count: 150,
      radiusMin: 0.018,
      radiusMax: 0.095,
      swirlTurns: 2.2,
      circuit: 'wp01b',
    },
    // 1. T02 Equalization -> T03 Anoxic (WP02 transfer + MX03 mixing corridor)
    {
      curve: hydraulicPaths[2].curve,
      startHex: 0xf59e0b,
      endHex: 0x14b8a6,
      speed: 0.24,
      count: 240,
      radiusMin: 0.02,
      radiusMax: 0.115,
      swirlTurns: 3.0,
      circuit: 'wp02',
    },
    // 2. T02 -> T03 Submerged slotted overflow bridge
    {
      curve: hydraulicPaths[3].curve,
      startHex: 0xfbbf24,
      endHex: 0x2dd4bf,
      speed: 0.28,
      count: 120,
      radiusMin: 0.016,
      radiusMax: 0.085,
      swirlTurns: 2.0,
      circuit: 'wp02',
    },
    // 3. T03 Anoxic -> T04 Aerobic MBBR (Updated 12.11 gravity overflow, no WP03)
    {
      curve: hydraulicPaths[4].curve,
      startHex: 0x14b8a6,
      endHex: 0x38bdf8,
      speed: 0.27,
      count: 240,
      radiusMin: 0.02,
      radiusMax: 0.12,
      swirlTurns: 3.2,
      circuit: 't03_t04',
    },
    // 4. T04 MBBR -> T03 Anoxic (Internal Nitrate Recycle 3.0 m3/h)
    {
      curve: hydraulicPaths[5].curve,
      startHex: 0x8b5cf6,
      endHex: 0xa78bfa,
      speed: 0.26,
      count: 180,
      radiusMin: 0.015,
      radiusMax: 0.075,
      swirlTurns: 2.4,
      circuit: 'wp04_nitrate',
    },
    // 5. T04 MBBR -> T05 Clarifier center stilling well & radial rise to V-notch weir
    {
      curve: makeSmoothHydraulicCurve([
        [1.12, -0.87, 1.1],
        [0.8, -0.87, 1.1],
        [-0.3, -0.87, 1.1],
        [-0.3, -1.82, 1.1],
        [-0.3, -2.15, 1.1],
        [-0.65, -1.62, 0.85],
        [-0.95, -1.06, 0.55],
      ]),
      startHex: 0x38bdf8,
      endHex: 0x22d3ee,
      speed: 0.23,
      count: 210,
      radiusMin: 0.02,
      radiusMax: 0.11,
      swirlTurns: 2.8,
      circuit: 't04_t05',
    },
    // 6. T05 Clarifier hopper -> T03 Anoxic (Return Activated Sludge RAS 3.0 m3/h)
    {
      curve: hydraulicPaths[7].curve,
      startHex: 0xb45309,
      endHex: 0xf59e0b,
      speed: 0.22,
      count: 130,
      radiusMin: 0.014,
      radiusMax: 0.068,
      swirlTurns: 2.1,
      circuit: 'wp05_ras',
      dormantHide: true,
    },
    // 7. T05 Clarifier launder -> T07A Intermediate Buffer Tank
    {
      curve: makeSmoothHydraulicCurve([
        [-0.95, -1.04, 0.52],
        [-1.35, -0.98, 0.12],
        [-2.2, -0.98, -0.15],
        [-2.85, -0.98, -0.32],
        [-2.98, -1.48, -0.85],
        [-3.02, -1.82, -1.45],
      ]),
      startHex: 0x06b6d4,
      endHex: 0x7dd3fc,
      speed: 0.25,
      count: 130,
      radiusMin: 0.016,
      radiusMax: 0.088,
      swirlTurns: 2.2,
      circuit: 't05_t07a',
    },
    // 8. T05 Clarifier hopper -> T06 Sludge Digestion Tank (Excess Sludge Waste WAS)
    {
      curve: wasHydraulicCurve,
      startHex: 0xc2410c,
      endHex: 0xfb923c,
      speed: 0.25,
      count: 120,
      radiusMin: 0.015,
      radiusMax: 0.078,
      swirlTurns: 2.2,
      circuit: 'wp05_was',
      dormantHide: true,
    },
    // 9. T01-B DN34 Bypass Hydraulic Mixing Jet Loop
    {
      curve: wp01bBypassHydraulicCurve,
      startHex: 0xd97706,
      endHex: 0xfde047,
      speed: 0.34,
      count: 90,
      radiusMin: 0.016,
      radiusMax: 0.095,
      swirlTurns: 2.8,
      circuit: 'wp01b_bypass',
      dormantHide: true,
    },
    // 10. FT07 Pressure Filter Backwash Return -> T01-B
    {
      curve: backwashCurve,
      startHex: 0xb45309,
      endHex: 0xf97316,
      speed: 0.24,
      count: 120,
      radiusMin: 0.014,
      radiusMax: 0.06,
      swirlTurns: 2.0,
      circuit: 'fp07_backwash',
      dormantHide: true,
    },
  ];

  const LUT_SAMPLES = 64;
  interface BakedStreamLUT {
    data: Float32Array; // LUT_SAMPLES * 9: px, py, pz, nx, ny, nz, bx, by, bz
    startColor: THREE.Color;
    endColor: THREE.Color;
    speed: number;
    swirlTurns: number;
    circuitIdx: number;
    dormantHide: boolean;
  }

  const _lutPos = new THREE.Vector3();
  const _lutTan = new THREE.Vector3();
  const _lutNorm = new THREE.Vector3();
  const _lutBinorm = new THREE.Vector3();
  const _refUp = new THREE.Vector3(0, 1, 0);
  const _refAlt = new THREE.Vector3(1, 0, 0);

  const bakedStreams: BakedStreamLUT[] = flowStreams.map((stream) => {
    const data = new Float32Array(LUT_SAMPLES * 9);
    for (let s = 0; s < LUT_SAMPLES; s++) {
      const u = s / (LUT_SAMPLES - 1);
      stream.curve.getPointAt(u, _lutPos);
      stream.curve.getTangentAt(u, _lutTan).normalize();
      const ref = Math.abs(_lutTan.y) > 0.92 ? _refAlt : _refUp;
      _lutNorm.crossVectors(_lutTan, ref).normalize();
      _lutBinorm.crossVectors(_lutTan, _lutNorm).normalize();
      const base = s * 9;
      data[base + 0] = _lutPos.x;
      data[base + 1] = _lutPos.y;
      data[base + 2] = _lutPos.z;
      data[base + 3] = _lutNorm.x;
      data[base + 4] = _lutNorm.y;
      data[base + 5] = _lutNorm.z;
      data[base + 6] = _lutBinorm.x;
      data[base + 7] = _lutBinorm.y;
      data[base + 8] = _lutBinorm.z;
    }
    return {
      data,
      startColor: new THREE.Color(stream.startHex),
      endColor: new THREE.Color(stream.endHex),
      speed: stream.speed,
      swirlTurns: stream.swirlTurns,
      circuitIdx: CIRCUIT_INDEX[stream.circuit],
      dormantHide: Boolean(stream.dormantHide),
    };
  });

  const totalFlowParticles = flowStreams.reduce((acc, s) => acc + s.count, 0);
  const flowPositions = new Float32Array(totalFlowParticles * 3);
  const flowColors = new Float32Array(totalFlowParticles * 3);
  const flowAlphas = new Float32Array(totalFlowParticles);
  const flowSizes = new Float32Array(totalFlowParticles);

  // Per-particle immutable metadata packed into typed arrays for cache-friendly CPU advection
  const fpStreamIdx = new Uint8Array(totalFlowParticles);
  const fpPhase = new Float32Array(totalFlowParticles);
  const fpRadius = new Float32Array(totalFlowParticles);
  const fpAngle = new Float32Array(totalFlowParticles);
  const fpSpeedJitter = new Float32Array(totalFlowParticles);

  let fpCursor = 0;
  flowStreams.forEach((stream, sIdx) => {
    for (let j = 0; j < stream.count; j++) {
      fpStreamIdx[fpCursor] = sIdx;
      // Stratified phase + slight jitter prevents clumping along curves
      fpPhase[fpCursor] = (j + Math.random() * 0.85) / stream.count;
      fpRadius[fpCursor] = THREE.MathUtils.lerp(stream.radiusMin, stream.radiusMax, Math.random());
      fpAngle[fpCursor] = Math.random() * Math.PI * 2;
      fpSpeedJitter[fpCursor] = 0.86 + Math.random() * 0.28;
      flowSizes[fpCursor] = 0.72 + Math.random() * 0.78;
      fpCursor++;
    }
  });

  const flowParticleGeo = new THREE.BufferGeometry();
  const flowPosAttr = new THREE.BufferAttribute(flowPositions, 3);
  flowPosAttr.setUsage(THREE.DynamicDrawUsage);
  const flowColAttr = new THREE.BufferAttribute(flowColors, 3);
  flowColAttr.setUsage(THREE.DynamicDrawUsage);
  const flowAlphaAttr = new THREE.BufferAttribute(flowAlphas, 1);
  flowAlphaAttr.setUsage(THREE.DynamicDrawUsage);

  flowParticleGeo.setAttribute('position', flowPosAttr);
  flowParticleGeo.setAttribute('color', flowColAttr);
  flowParticleGeo.setAttribute('aAlpha', flowAlphaAttr);
  flowParticleGeo.setAttribute('aSize', new THREE.BufferAttribute(flowSizes, 1));

  const flowParticleUniforms = {
    uTime: { value: 0 },
    uSimActive: { value: 1.0 },
    uFlowSpeed: { value: 1.0 },
    uIsDark: { value: 0.0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
  };

  const flowParticleMat = new THREE.ShaderMaterial({
    uniforms: flowParticleUniforms,
    vertexShader: /* glsl */ `
      attribute float aAlpha;
      attribute float aSize;
      uniform float uFlowSpeed;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = color;
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float speedScale = 0.92 + clamp(uFlowSpeed, 0.2, 3.0) * 0.14;
        float dist = max(1.2, -mvPosition.z);
        gl_PointSize = clamp((105.0 * aSize * speedScale * uPixelRatio) / dist, 2.5, 22.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uSimActive;
      uniform float uFlowSpeed;
      uniform float uIsDark;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 uv = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(uv, uv);
        if (r2 > 1.0) discard;
        float r = sqrt(r2);
        // Crisp glowing fluid droplet with specular core highlight
        float core = exp(-r2 * 4.2);
        float halo = smoothstep(1.0, 0.18, r);
        vec2 glintOff = uv - vec2(-0.28, -0.28);
        float glint = exp(-dot(glintOff, glintOff) * 14.0) * 0.55;
        float speedGlow = 0.88 + clamp(uFlowSpeed, 0.2, 3.0) * 0.12;
        vec3 baseCol = mix(vColor * 0.82, vColor * 1.18, uIsDark);
        vec3 finalCol = mix(baseCol, vec3(1.0), clamp(core * 0.58 + glint, 0.0, 0.88)) * speedGlow;
        float alpha = (halo * 0.72 + core * 0.35) * vAlpha * uSimActive;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.96));
      }
    `,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    blending: THREE.NormalBlending,
  });

  const interBasinFlowPoints = new THREE.Points(flowParticleGeo, flowParticleMat);
  interBasinFlowPoints.name = 'InterBasinWastewaterParticles';
  interBasinFlowPoints.frustumCulled = false;
  interBasinFlowPoints.renderOrder = 9;
  hydraulicPathsGroup.add(interBasinFlowPoints);

  let flowParticlesUserVisible = true;
  let simCurrentlyActive = true;

  // Pump-state-driven hydraulic circuit kinematics (smooth damped velocities + continuous accumulated phases, zero GC)
  let activePumpStates: PumpOperationState = { ...DEFAULT_PUMP_STATES };
  const circuitTargetVel = new Float32Array(CIRCUIT_COUNT);
  const circuitVel = new Float32Array(CIRCUIT_COUNT);
  const circuitPhase = new Float32Array(CIRCUIT_COUNT);
  let mx03TargetVel = getMx03TargetVelocity(DEFAULT_PUMP_STATES.mx03);
  let mx03Vel = mx03TargetVel;
  let mx03Phase = 0;

  const computeCircuitTargets = (states: PumpOperationState) => {
    const wp01bFwd =
      states.wp01b === 'boost'
        ? 1.85
        : states.wp01b === 'normal'
          ? 1.0
          : states.wp01b === 'bypass'
            ? 0.12
            : 0.0;
    const wp01bBypass =
      states.wp01b === 'bypass'
        ? 1.95
        : states.wp01b === 'boost'
          ? 0.45
          : states.wp01b === 'normal'
            ? 0.3
            : 0.0;
    const wp02Fwd =
      states.wp02 === 'boost' ? 1.85 : states.wp02 === 'normal' ? 1.0 : 0.0;
    const wp04Vel =
      states.wp04 === 'boost'
        ? 1.9
        : states.wp04 === 'normal'
          ? 1.0
          : states.wp04 === 'reverse'
            ? -1.25
            : 0.0;
    const rasVel =
      states.wp05 === 'both' ? 1.25 : states.wp05 === 'ras' ? 1.0 : 0.0;
    const wasVel =
      states.wp05 === 'was' ? 1.65 : states.wp05 === 'both' ? 1.15 : 0.0;
    const fpSuction =
      states.fp07a === 'backwash' ? 1.65 : states.fp07a === 'filter' ? 1.0 : 0.0;
    const fpFilter = states.fp07a === 'filter' ? 1.0 : 0.0;
    const fpBackwash = states.fp07a === 'backwash' ? 1.75 : 0.0;

    // Gravity-coupled T03->T04 overflow scales with actual inflows (WP02 + NO3 recycle + RAS)
    const t03InflowSum =
      wp02Fwd * 0.52 + Math.max(-0.25, wp04Vel * 0.3) + rasVel * 0.22;
    const t03ToT04Vel = Math.max(0.0, t03InflowSum);

    // Clarifier & intermediate tank cascade follows forward throughput WP02 (minimal trickle when WP02 stops)
    const t04ToT05Vel = wp02Fwd > 0.01 ? wp02Fwd : 0.0;
    const t05ToT07aVel = wp02Fwd > 0.01 ? wp02Fwd * 0.96 : 0.0;

    circuitTargetVel[CIRCUIT_INDEX.inlet] =
      states.wp01b === 'off' ? 0.32 : states.wp01b === 'boost' ? 1.45 : 1.0;
    circuitTargetVel[CIRCUIT_INDEX.t01_ab] =
      states.wp01b === 'off'
        ? 0.22
        : states.wp01b === 'boost'
          ? 1.55
          : states.wp01b === 'bypass'
            ? 0.58
            : 1.0;
    circuitTargetVel[CIRCUIT_INDEX.wp01b] = wp01bFwd;
    circuitTargetVel[CIRCUIT_INDEX.wp01b_bypass] = wp01bBypass;
    circuitTargetVel[CIRCUIT_INDEX.wp02] = wp02Fwd;
    circuitTargetVel[CIRCUIT_INDEX.t03_t04] = t03ToT04Vel;
    circuitTargetVel[CIRCUIT_INDEX.wp04_nitrate] = wp04Vel;
    circuitTargetVel[CIRCUIT_INDEX.t04_t05] = t04ToT05Vel;
    circuitTargetVel[CIRCUIT_INDEX.wp05_ras] = rasVel;
    circuitTargetVel[CIRCUIT_INDEX.wp05_was] = wasVel;
    circuitTargetVel[CIRCUIT_INDEX.t05_t07a] = t05ToT07aVel;
    circuitTargetVel[CIRCUIT_INDEX.fp07_suction] = fpSuction;
    circuitTargetVel[CIRCUIT_INDEX.fp07_filter] = fpFilter;
    circuitTargetVel[CIRCUIT_INDEX.fp07_backwash] = fpBackwash;
    circuitTargetVel[CIRCUIT_INDEX.air] = 1.0;
    circuitTargetVel[CIRCUIT_INDEX.odor_chem] = wp02Fwd > 0.01 ? 1.0 : 0.65;

    mx03TargetVel = getMx03TargetVelocity(states.mx03);
  };

  // Seed initial velocities immediately (no ramp-up lag on initial load)
  computeCircuitTargets(activePumpStates);
  circuitVel.set(circuitTargetVel);
  mx03Vel = mx03TargetVel;

  const setPumpStates = (states: PumpOperationState) => {
    activePumpStates = { ...states };
    computeCircuitTargets(activePumpStates);
  };

  // Reusable scratch objects (zero GC per frame)
  const _dummy = new THREE.Object3D();
  const _pos = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  const _forwardZ = new THREE.Vector3(0, 0, 1);

  const setSimActive = (activeFactor: number, aerationBoostFactor = 0) => {
    aeroUniforms.uSimActive.value = activeFactor;
    aeroUniforms.uAerationBoost.value = aerationBoostFactor;
    flowParticleUniforms.uSimActive.value = activeFactor;
    const active = activeFactor > 0.015;
    simCurrentlyActive = active;
    microBubblePoints.visible = active;
    aeroPoints.visible = active;
    hydraulicPathsGroup.visible = active && flowParticlesUserVisible;
  };

  const setFlowParticlesVisible = (visible: boolean) => {
    flowParticlesUserVisible = visible;
    hydraulicPathsGroup.visible = simCurrentlyActive && flowParticlesUserVisible;
  };

  const setTheme = (theme: 'light-bim' | 'dark-studio') => {
    flowParticleUniforms.uIsDark.value = theme === 'dark-studio' ? 1.0 : 0.0;
  };

  const updateSimulation = (
    dt: number,
    elapsed: number,
    speedMult: number,
    waterLevelMap?: Map<string, number>,
    aeroPhaseElapsed = elapsed,
    aerationBoostFactor = 0,
    simSpeedValue = 1.0
  ) => {
    const t = elapsed * speedMult;
    const aeroT = aeroPhaseElapsed * speedMult;
    const clampedSpeed = THREE.MathUtils.clamp(simSpeedValue, 0.2, 3.5);
    const stepDt = Math.max(0, Math.min(dt, 0.1));
    const flowStep = stepDt * clampedSpeed * speedMult;

    // Smoothly damp each pump circuit velocity & integrate continuous phase (zero particle jumping!)
    circuitTargetVel[CIRCUIT_INDEX.air] = 1.0 + aerationBoostFactor * 1.4;
    for (let c = 0; c < CIRCUIT_COUNT; c++) {
      circuitVel[c] = THREE.MathUtils.damp(circuitVel[c], circuitTargetVel[c], 4.8, stepDt);
      if (Math.abs(circuitVel[c]) < 0.002 && Math.abs(circuitTargetVel[c]) < 0.002) {
        circuitVel[c] = 0;
      }
      circuitPhase[c] += flowStep * circuitVel[c];
    }
    mx03Vel = THREE.MathUtils.damp(mx03Vel, mx03TargetVel, 4.8, stepDt);
    if (Math.abs(mx03Vel) < 0.002 && Math.abs(mx03TargetVel) < 0.002) {
      mx03Vel = 0;
    }
    mx03Phase += flowStep * mx03Vel;

    flowParticleUniforms.uTime.value = t;
    flowParticleUniforms.uFlowSpeed.value = clampedSpeed;

    for (let i = 0; i < totalBubbles; i++) {
      const dIdx = Math.floor(i / bubblesPerDiffuser);
      const origin = diffuserPositions[dIdx];
      const tankId = bubbleTankIds[i];
      const bTime = tankId === 'T02' || tankId === 'T04' ? aeroT : t;
      const phase = bubbleSeeds[i * 4 + 0];
      const ox = bubbleSeeds[i * 4 + 1];
      const oz = bubbleSeeds[i * 4 + 2];
      const spd = bubbleSeeds[i * 4 + 3];
      const progress = (phase + bTime * spd) % 1;
      const ceilY = (waterLevelMap?.get(tankId) ?? bubbleFallbackCeilingY[i]) - 0.02;
      const y = THREE.MathUtils.lerp(origin.y, ceilY, progress);
      const spread = 1 + progress * 0.95;
      _dummy.position.set(
        origin.x + ox * spread + Math.sin(bTime * 3.4 + i) * 0.035,
        y,
        origin.z + oz * spread + Math.cos(bTime * 2.9 + i) * 0.035
      );
      const sc = 0.65 + progress * 0.72;
      _dummy.scale.setScalar(sc);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      bubbleInstanced.setMatrixAt(i, _dummy.matrix);
    }
    bubbleInstanced.instanceMatrix.needsUpdate = true;

    const t02Top = waterLevelMap?.get('T02') ?? TANK_FLOOR_Y + t02Spec.wlM;
    const t04Top = waterLevelMap?.get('T04') ?? TANK_FLOOR_Y + t04Spec.wlM;
    const mbbrT = THREE.MathUtils.lerp(t, aeroT, 0.35);
    for (let i = 0; i < totalMBBR; i++) {
      const isT02 = i < mbbrT02Count;
      const maxY = (isT02 ? t02Top : t04Top) - 0.14;
      const bx = mbbrBase[i * 4 + 0];
      const by = Math.min(mbbrBase[i * 4 + 1], maxY - 0.16);
      const bz = mbbrBase[i * 4 + 2];
      const ph = mbbrBase[i * 4 + 3];
      const turb = 1.0 + aerationBoostFactor * 0.35;
      _dummy.position.set(
        bx + Math.sin(mbbrT * 1.25 + ph) * 0.11 * turb,
        by + Math.cos(mbbrT * 1.45 + ph * 1.3) * 0.16 * turb,
        bz + Math.cos(mbbrT * 1.0 + ph) * 0.1 * turb
      );
      _dummy.rotation.set(mbbrT * 1.3 + ph, mbbrT * 1.0 + ph, ph);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      mbbrInstanced.setMatrixAt(i, _dummy.matrix);
    }
    mbbrInstanced.instanceMatrix.needsUpdate = true;

    // Pipe flow tracer beads driven by individual pump circuit velocities & phases
    let idx = 0;
    for (let r = 0; r < flowRoutes.length; r++) {
      const route = flowRoutes[r];
      const cId = CIRCUIT_INDEX[route.circuit];
      const vel = circuitVel[cId];
      const absVel = Math.abs(vel);
      const cPhase = circuitPhase[cId];
      const beadScale = THREE.MathUtils.smoothstep(absVel, 0.02, 0.22) * (0.85 + Math.min(absVel, 2.0) * 0.18);
      for (let j = 0; j < route.count; j++) {
        const rawU = j / route.count + cPhase * route.speed * 0.25;
        const u = rawU - Math.floor(rawU);
        route.curve.getPointAt(u, _pos);
        _dummy.position.copy(_pos);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(beadScale);
        _dummy.updateMatrix();
        particleInstanced.setMatrixAt(idx, _dummy.matrix);
        idx++;
      }
    }
    particleInstanced.instanceMatrix.needsUpdate = true;

    // Update inter-tank hydraulic particle comet trails (speed, streak elongation & 180° reversal per pump!)
    let cometIdx = 0;
    for (let p = 0; p < hydraulicPaths.length; p++) {
      const hp = hydraulicPaths[p];
      const cId = CIRCUIT_INDEX[hp.circuit];
      const vel = circuitVel[cId];
      const absVel = Math.abs(vel);
      const cPhase = circuitPhase[cId];
      const dirSign = vel < -0.001 ? -1 : 1;
      const activity = THREE.MathUtils.smoothstep(absVel, 0.02, 0.25);

      // Modulate guide tube opacity to clearly distinguish LIVE, BOOSTED, and STOPPED flow corridors
      const tubeMat = hydraulicTubeMats[p];
      if (hp.dormantHide) {
        tubeMat.opacity = activity * (0.28 + Math.min(absVel, 2.0) * 0.14);
      } else {
        tubeMat.opacity = 0.06 + activity * (0.26 + Math.min(absVel, 2.0) * 0.11);
      }

      const speedStretch = 0.78 + Math.min(absVel * clampedSpeed, 3.6) * 0.24;
      for (let tr = 0; tr < hp.trains; tr++) {
        const rawHead = tr / hp.trains + cPhase * hp.speed;
        const headU = rawHead - Math.floor(rawHead);
        for (let b = 0; b < beadsPerTrain; b++) {
          const rawU = headU - dirSign * b * 0.017;
          const u = rawU - Math.floor(rawU);
          hp.curve.getPointAt(u, _pos);
          hp.curve.getTangentAt(u, _tan).normalize();
          if (dirSign < 0) {
            _tan.negate();
          }
          const edgeFade = Math.min(u / 0.06, (1 - u) / 0.06, 1) * activity;
          const radialScale = (1.08 - b * 0.21) * edgeFade;
          const lengthScale = (1.32 - b * 0.2) * speedStretch * edgeFade;
          _dummy.position.copy(_pos);
          _dummy.quaternion.setFromUnitVectors(_forwardZ, _tan);
          _dummy.scale.set(radialScale, radialScale, lengthScale);
          _dummy.updateMatrix();
          cometInstanced.setMatrixAt(cometIdx, _dummy.matrix);
          cometIdx++;
        }
      }
    }
    cometInstanced.instanceMatrix.needsUpdate = true;

    // Update 1,700+ swirling inter-basin wastewater flow particles via pre-baked curve LUT (zero GC)
    if (hydraulicPathsGroup.visible) {
      const maxIdx = LUT_SAMPLES - 1;
      for (let i = 0; i < totalFlowParticles; i++) {
        const sIdx = fpStreamIdx[i];
        const lut = bakedStreams[sIdx];
        const vel = circuitVel[lut.circuitIdx];
        const absVel = Math.abs(vel);
        const cPhase = circuitPhase[lut.circuitIdx];
        const dirSign = vel < -0.001 ? -1 : 1;
        const activity = THREE.MathUtils.smoothstep(absVel, 0.02, 0.24);

        if (activity < 0.005 && lut.dormantHide) {
          flowAlphas[i] = 0;
          continue;
        }

        const rawU = fpPhase[i] + cPhase * lut.speed * fpSpeedJitter[i];
        const u = rawU - Math.floor(rawU);

        const fIdx = u * maxIdx;
        const i0 = Math.floor(fIdx);
        const i1 = i0 < maxIdx ? i0 + 1 : maxIdx;
        const frac = fIdx - i0;
        const b0 = i0 * 9;
        const b1 = i1 * 9;
        const d = lut.data;

        // Interpolated center position + orthonormal tangent frame
        const cx = d[b0 + 0] + (d[b1 + 0] - d[b0 + 0]) * frac;
        const cy = d[b0 + 1] + (d[b1 + 1] - d[b0 + 1]) * frac;
        const cz = d[b0 + 2] + (d[b1 + 2] - d[b0 + 2]) * frac;

        const nx = d[b0 + 3] + (d[b1 + 3] - d[b0 + 3]) * frac;
        const ny = d[b0 + 4] + (d[b1 + 4] - d[b0 + 4]) * frac;
        const nz = d[b0 + 5] + (d[b1 + 5] - d[b0 + 5]) * frac;

        const bx = d[b0 + 6] + (d[b1 + 6] - d[b0 + 6]) * frac;
        const by = d[b0 + 7] + (d[b1 + 7] - d[b0 + 7]) * frac;
        const bz = d[b0 + 8] + (d[b1 + 8] - d[b0 + 8]) * frac;

        // Helical radial swirl around flow streamline (reverses spin & scales turbulence with pump speed)
        const swirlGain = 0.72 + Math.min(absVel * clampedSpeed, 3.2) * 0.18;
        const angle = fpAngle[i] + u * lut.swirlTurns * Math.PI * 2 * dirSign + cPhase * 1.4;
        const rad = fpRadius[i] * swirlGain * (0.7 + 0.45 * Math.sin(u * Math.PI));
        const ca = Math.cos(angle) * rad;
        const sa = Math.sin(angle) * rad;

        const p3 = i * 3;
        flowPositions[p3 + 0] = cx + nx * ca + bx * sa;
        flowPositions[p3 + 1] = cy + ny * ca + by * sa;
        flowPositions[p3 + 2] = cz + nz * ca + bz * sa;

        // Progressive biological treatment color gradient along each inter-basin stage
        const sc = lut.startColor;
        const ec = lut.endColor;
        flowColors[p3 + 0] = sc.r + (ec.r - sc.r) * u;
        flowColors[p3 + 1] = sc.g + (ec.g - sc.g) * u;
        flowColors[p3 + 2] = sc.b + (ec.b - sc.b) * u;

        // Smooth entrance/exit fade + directional travelling hydraulic wave pulse + standby dimming
        const edgeFade = Math.min(u / 0.08, (1.0 - u) / 0.08, 1.0);
        const wavePulse = 0.78 + 0.22 * Math.sin((u * 6.0 - cPhase * 1.6) * Math.PI);
        const visibilityFactor = lut.dormantHide ? activity : 0.08 + 0.92 * activity;
        flowAlphas[i] = edgeFade * wavePulse * visibilityFactor;
      }
      flowPosAttr.needsUpdate = true;
      flowColAttr.needsUpdate = true;
      flowAlphaAttr.needsUpdate = true;
    }

    // Update expanding surface boil & ripple rings riding at live tank WL
    const aeroRingT = THREE.MathUtils.lerp(t, aeroT, 0.72);
    for (let i = 0; i < ringSpecs.length; i++) {
      const rs = ringSpecs[i];
      let ringPhase: number;
      let ringActivity = 1.0;
      if (rs.tankId === 'T02' || rs.tankId === 'T04') {
        ringPhase = aeroRingT;
      } else if (rs.tankId === 'T03') {
        ringPhase = Math.abs(mx03Phase);
        ringActivity = THREE.MathUtils.smoothstep(Math.abs(mx03Vel), 0.02, 0.25);
      } else {
        const cId = CIRCUIT_INDEX[rs.circuit];
        ringPhase = Math.abs(circuitPhase[cId]);
        ringActivity = THREE.MathUtils.smoothstep(Math.abs(circuitVel[cId]), 0.02, 0.22);
      }
      const rawP = rs.phase + ringPhase * rs.speed;
      const p = rawP - Math.floor(rawP);
      const surfY = (waterLevelMap?.get(rs.tankId) ?? TANK_FLOOR_Y + 2.8) + 0.025;
      const sc = THREE.MathUtils.lerp(rs.minScale, rs.maxScale, p);
      const fade = Math.sin(p * Math.PI);
      const radialScale = sc * (0.72 + fade * 0.28) * ringActivity;
      _dummy.position.set(rs.x, surfY, rs.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(radialScale, 1, radialScale);
      _dummy.updateMatrix();
      ringInstanced.setMatrixAt(i, _dummy.matrix);
    }
    ringInstanced.instanceMatrix.needsUpdate = true;

    // Update gravity waterfall & weir droplets coupled to driving pump circuits
    for (let i = 0; i < dropSpecs.length; i++) {
      const ds = dropSpecs[i];
      const cId = CIRCUIT_INDEX[ds.circuit];
      const absVel = Math.abs(circuitVel[cId]);
      const dropActivity = THREE.MathUtils.smoothstep(absVel, 0.03, 0.22);
      const rawP = ds.phase + Math.abs(circuitPhase[cId]) * ds.speed;
      const p = rawP - Math.floor(rawP);
      const targetY = Math.min(
        (waterLevelMap?.get(ds.tankId) ?? TANK_FLOOR_Y + 2.5) - 0.02,
        ds.startY - 0.14
      );
      const grav = p * p;
      _dummy.position.set(
        ds.startX + ds.dx * p,
        THREE.MathUtils.lerp(ds.startY, targetY, grav),
        ds.startZ + ds.dz * p
      );
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(
        0.75 * dropActivity,
        (1.4 + grav * 1.2) * dropActivity,
        0.75 * dropActivity
      );
      _dummy.updateMatrix();
      dropInstanced.setMatrixAt(i, _dummy.matrix);
    }
    dropInstanced.instanceMatrix.needsUpdate = true;

    // Update GPU shader uniforms for MBBR aeration & Anoxic mixing particle systems (zero CPU loop)
    aeroUniforms.uTime.value = t;
    aeroUniforms.uAeroPhase.value = aeroT;
    aeroUniforms.uMixerPhase.value = mx03Phase;
    aeroUniforms.uMixerActivity.value = Math.abs(mx03Vel);
    aeroUniforms.uT03FlowPhase.value = circuitPhase[CIRCUIT_INDEX.t03_t04];
    aeroUniforms.uT03FlowActivity.value = Math.abs(circuitVel[CIRCUIT_INDEX.t03_t04]);
    aeroUniforms.uTopY.value.set(
      waterLevelMap?.get('T02') ?? TANK_FLOOR_Y + t02Spec.wlM,
      waterLevelMap?.get('T04') ?? TANK_FLOOR_Y + t04Spec.wlM,
      waterLevelMap?.get('T03') ?? TANK_FLOOR_Y + t03Spec.wlM
    );
  };

  updateSimulation(0, 0, 1);

  return {
    pipingGroup,
    simulationGroup,
    pipeSimGroup,
    setSimActive,
    setFlowParticlesVisible,
    setTheme,
    setPumpStates,
    updateSimulation,
    dispose: () => {
      bubbleGeo.dispose();
      bubbleMat.dispose();
      mbbrGeo.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      dropGeo.dispose();
      dropMat.dispose();
      aeroGeo.dispose();
      aeroMat.dispose();
      anoxicGeo.dispose();
      anoxicMat.dispose();
      microGeo.dispose();
      microMat.dispose();
      particleSpriteTex.dispose();
      hydraulicTubeGeos.forEach((g) => g.dispose());
      hydraulicTubeMats.forEach((m) => m.dispose());
      cometGeo.dispose();
      cometMat.dispose();
      flowParticleGeo.dispose();
      flowParticleMat.dispose();
    },
  };
}
