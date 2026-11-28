import * as THREE from 'three';
import { ThemeMode } from '../data/wwtpData';
import { MaterialLibrary } from './materials';

export interface ProjectInletResult {
  structureGroup: THREE.Group;
  coverGroup: THREE.Group;
  pipingGroup: THREE.Group;
  chamberSimGroup: THREE.Group;
  pipeSimGroup: THREE.Group;
  setTheme: (theme: ThemeMode) => void;
  setSimActive: (activeFactor: number) => void;
  updateSimulation: (dt: number, elapsed: number, speedMult: number) => void;
  dispose: () => void;
}

const FORWARD_Z = new THREE.Vector3(0, 0, 1);

function createProjectSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  // Clean architectural slate sign panel
  const bgGrad = ctx.createLinearGradient(0, 0, 768, 320);
  bgGrad.addColorStop(0, '#0f172a');
  bgGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 768, 320);

  // Amber industrial top accent stripe
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 0, 768, 18);

  // Crisp frame border
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 28, 740, 278);

  // Header badge
  ctx.fillStyle = 'rgba(217, 119, 6, 0.22)';
  ctx.fillRect(36, 48, 340, 38);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NGUỒN NƯỚC THẢI ĐẦU VÀO', 50, 74);

  // Project Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('DỰ ÁN TTTM · 06 NGUYỄN THỤY', 36, 134);

  // Sub-specs
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.fillText('Q_peak = 52,8 m³/ng.đ · Q_tb = 3,41 m³/h', 36, 182);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Thu gom sinh hoạt & bếp → Hố ga HG-01 → HDPE D300', 36, 222);

  // Flow direction arrow strip at bottom
  ctx.fillStyle = '#d97706';
  ctx.fillRect(36, 248, 696, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('DÒNG TỰ CHẢY VÀO NGĂN T01-A (SC01)   >>>', 384, 275);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGroundFlowStencilTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 128);

  // Subtle dashed corridor guide lines
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
  ctx.lineWidth = 4;
  ctx.setLineDash([18, 12]);
  ctx.beginPath();
  ctx.moveTo(8, 18);
  ctx.lineTo(504, 18);
  ctx.moveTo(8, 110);
  ctx.lineTo(504, 110);
  ctx.stroke();
  ctx.setLineDash([]);

  // Repeating directional chevrons pointing East (+X)
  for (let i = 0; i < 4; i++) {
    const cx = 64 + i * 124;
    ctx.fillStyle = 'rgba(217, 119, 6, 0.85)';
    ctx.beginPath();
    ctx.moveTo(cx - 24, 38);
    ctx.lineTo(cx + 8, 38);
    ctx.lineTo(cx + 30, 64);
    ctx.lineTo(cx + 8, 90);
    ctx.lineTo(cx - 24, 90);
    ctx.lineTo(cx - 2, 64);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2.2, 1);
  return tex;
}

function buildOrthogonalVecs(raw: [number, number, number][], bendRadius = 0.08): THREE.Vector3[] {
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
    out.push(
      curr.clone().addScaledVector(vIn.normalize(), -r),
      curr,
      curr.clone().addScaledVector(vOut.normalize(), r)
    );
  }
  out.push(src[src.length - 1]);
  return out;
}

function addWallWithEdges(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  edgeMat: THREE.LineBasicMaterial,
  disposableGeos: THREE.BufferGeometry[]
) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);

  const edgeGeo = new THREE.EdgesGeometry(geo);
  const edges = new THREE.LineSegments(edgeGeo, edgeMat);
  edges.position.set(x, y, z);
  parent.add(edges);

  disposableGeos.push(geo, edgeGeo);
}

/**
 * Builds the 3D engineering illustration of the upstream raw wastewater route
 * coming from the TTTM 06 Nguyễn Thụy project building, through the local grease
 * interceptor and collection manhole HG-01, and tying seamlessly into the existing
 * HDPE D300 inlet pipe stub at [-6.80, -1.25, 1.65] entering tank T01-A.
 */
export function buildProjectInlet(mats: MaterialLibrary): ProjectInletResult {
  const structureGroup = new THREE.Group();
  structureGroup.name = 'ProjectInletStructure';

  const coverGroup = new THREE.Group();
  coverGroup.name = 'ProjectInletCovers';

  const pipingGroup = new THREE.Group();
  pipingGroup.name = 'ProjectInletPiping';

  const chamberSimGroup = new THREE.Group();
  chamberSimGroup.name = 'ProjectInletChamberSim';

  const pipeSimGroup = new THREE.Group();
  pipeSimGroup.name = 'ProjectInletPipeSim';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Dedicated architectural & detail materials
  const buildingFacadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.45,
      metalness: 0.08,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const buildingGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.16,
      metalness: 0.35,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const buildingFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.48,
      metalness: 0.55,
    })
  );
  const rubberSleeveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.84,
      metalness: 0.08,
    })
  );
  const rawPoolMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6b4c2e,
      roughness: 0.28,
      metalness: 0.05,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  const rawSurfaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x926232,
      emissive: 0x78350f,
      emissiveIntensity: 0.18,
      roughness: 0.18,
      metalness: 0.12,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    })
  );
  const greaseWaterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x855a2c,
      roughness: 0.25,
      metalness: 0.06,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    })
  );

  // =========================================================================
  // 1. STYLIZED CUTAWAY PROJECT BUILDING SLICE (DỰ ÁN TTTM 06 NGUYỄN THỤY)
  //    X in [-11.30, -10.50], Z in [0.55, 3.25], Y in [-1.45, +2.55]
  //    Clear of sec11 camera at [-11.5, -0.5, 0.2] looking along Z = 0.0
  // =========================================================================
  const bldgCX = -10.9;
  const bldgCZ = 1.9;
  const bldgW = 0.8;
  const bldgD = 2.7;

  // Sub-grade foundation plinth & cutaway basement zone
  addWallWithEdges(
    structureGroup,
    bldgW,
    0.22,
    bldgD,
    bldgCX,
    -1.42,
    bldgCZ,
    mats.concreteFloor,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    bldgW,
    1.32,
    bldgD,
    bldgCX,
    -0.66,
    bldgCZ,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );

  // Above-grade commercial podium slabs (Ground +0.00, Floor 2 +1.25, Roof parapet +2.45)
  [0.06, 1.25, 2.45].forEach((sy) => {
    addWallWithEdges(
      structureGroup,
      bldgW + 0.08,
      0.12,
      bldgD + 0.1,
      bldgCX,
      sy,
      bldgCZ,
      mats.concreteSlabTop,
      mats.concreteEdgeLine,
      disposableGeos
    );
  });

  // Structural corner & intermediate columns along East & West faces
  const colGeo = trackGeo(new THREE.BoxGeometry(0.14, 2.45, 0.14));
  [-11.22, -10.58].forEach((cx) => {
    [0.64, 1.9, 3.16].forEach((cz) => {
      const col = new THREE.Mesh(colGeo, buildingFrameMat);
      col.position.set(cx, 1.25, cz);
      col.castShadow = true;
      structureGroup.add(col);
    });
  });

  // Translucent curtain-wall glazing bays on East facade (facing WWTP) & North/South returns
  const glassBayGeo = trackGeo(new THREE.BoxGeometry(0.05, 1.04, 1.12));
  [0.66, 1.85].forEach((gy) => {
    [1.27, 2.53].forEach((gz) => {
      const glass = new THREE.Mesh(glassBayGeo, buildingGlassMat);
      glass.position.set(-10.56, gy, gz);
      structureGroup.add(glass);
    });
  });

  // Back cutaway massing shell
  const backShellGeo = trackGeo(new THREE.BoxGeometry(0.08, 2.38, bldgD));
  const backShell = new THREE.Mesh(backShellGeo, buildingFacadeMat);
  backShell.position.set(-11.26, 1.25, bldgCZ);
  structureGroup.add(backShell);

  // Roof parapet trim
  const parapetGeo = trackGeo(new THREE.BoxGeometry(bldgW + 0.12, 0.14, bldgD + 0.14));
  const parapet = new THREE.Mesh(parapetGeo, buildingFrameMat);
  parapet.position.set(bldgCX, 2.56, bldgCZ);
  structureGroup.add(parapet);

  // Architectural Sign Plaque facing East (+X) toward the WWTP
  const signTex = createProjectSignTexture();
  disposableTex.push(signTex);
  const signFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.35,
      metalness: 0.15,
    })
  );
  const signBacking = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.06, 0.82, 1.96)),
    buildingFrameMat
  );
  signBacking.position.set(-10.52, 1.86, 1.9);
  structureGroup.add(signBacking);

  const signFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.9, 0.78)), signFaceMat);
  signFace.rotation.y = Math.PI / 2;
  signFace.position.set(-10.485, 1.86, 1.9);
  structureGroup.add(signFace);

  // =========================================================================
  // 2. COLLECTION MANHOLE HG-01 (HỐ GA THU GOM ĐẦU VÀO DỰ ÁN)
  //    Centered at X = -8.25, Z = +1.65, outer 1.10 x 1.10 m, Y in [-2.05, 0.00]
  // =========================================================================
  const mhX = -8.25;
  const mhZ = 1.65;
  const mhW = 1.1;
  const mhWallT = 0.12;
  const mhBotY = -1.85;
  const mhTopY = -0.1;
  const mhH = mhTopY - mhBotY;
  const mhMidY = (mhBotY + mhTopY) * 0.5;

  // Base foundation slab
  addWallWithEdges(
    structureGroup,
    mhW + 0.16,
    0.2,
    mhW + 0.16,
    mhX,
    -1.95,
    mhZ,
    mats.concreteFloor,
    mats.concreteEdgeLine,
    disposableGeos
  );

  // Sloped benching shoulders inside manhole floor (leaving central flow channel at Z = 1.65)
  const benchGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.24, 0.24));
  [-0.29, 0.29].forEach((dz) => {
    const bench = new THREE.Mesh(benchGeo, mats.concreteFloor);
    bench.position.set(mhX, -1.73, mhZ + dz);
    structureGroup.add(bench);
  });

  // 4 Manhole vertical walls (X-Ray / Cutaway / Solid compatible!)
  addWallWithEdges(
    structureGroup,
    mhW,
    mhH,
    mhWallT,
    mhX,
    mhMidY,
    mhZ - (mhW - mhWallT) * 0.5,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    mhW,
    mhH,
    mhWallT,
    mhX,
    mhMidY,
    mhZ + (mhW - mhWallT) * 0.5,
    mats.concreteFrontWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    mhWallT,
    mhH,
    mhW - mhWallT * 2,
    mhX - (mhW - mhWallT) * 0.5,
    mhMidY,
    mhZ,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    mhWallT,
    mhH,
    mhW - mhWallT * 2,
    mhX + (mhW - mhWallT) * 0.5,
    mhMidY,
    mhZ,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );

  // Stainless steel inspection ladder rungs on interior North wall of HG-01
  const rungGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 8));
  rungGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const rung = new THREE.Mesh(rungGeo, mats.inox304);
    rung.position.set(mhX, -0.35 - i * 0.34, mhZ - 0.39);
    structureGroup.add(rung);
  }

  // Manhole Cover Slab & Cast-Iron Circular Lid D600 (in coverGroup so it lifts on Explode)
  addWallWithEdges(
    coverGroup,
    mhW + 0.08,
    0.1,
    mhW + 0.08,
    mhX,
    -0.05,
    mhZ,
    mats.concreteSlabTop,
    mats.concreteEdgeLine,
    disposableGeos
  );
  const mhFrame = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.37, 0.4, 0.045, 24)),
    mats.castIronPump
  );
  mhFrame.position.set(mhX, 0.012, mhZ);
  coverGroup.add(mhFrame);

  const mhLid = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 24)),
    mats.gratingMetal
  );
  mhLid.position.set(mhX, 0.024, mhZ);
  coverGroup.add(mhLid);

  const mhLidRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.24, 0.012, 8, 24)),
    mats.castIronPump
  );
  mhLidRing.rotation.x = Math.PI / 2;
  mhLidRing.position.set(mhX, 0.041, mhZ);
  coverGroup.add(mhLidRing);

  // =========================================================================
  // 3. LOCAL PRE-GREASE INTERCEPTOR (BỂ TÁCH MỠ CỤC BỘ KHU BẾP / DỊCH VỤ)
  //    Centered at X = -9.45, Z = +2.75, outer 0.96 x 0.66 m, Y in [-1.48, 0.00]
  // =========================================================================
  const gtX = -9.45;
  const gtZ = 2.75;
  const gtW = 0.96;
  const gtD = 0.66;
  const gtWallT = 0.08;
  const gtBotY = -1.42;
  const gtTopY = -0.08;
  const gtH = gtTopY - gtBotY;
  const gtMidY = (gtBotY + gtTopY) * 0.5;

  addWallWithEdges(
    structureGroup,
    gtW + 0.08,
    0.12,
    gtD + 0.08,
    gtX,
    -1.48,
    gtZ,
    mats.concreteFloor,
    mats.concreteEdgeLine,
    disposableGeos
  );
  // Outer translucent walls
  addWallWithEdges(
    structureGroup,
    gtW,
    gtH,
    gtWallT,
    gtX,
    gtMidY,
    gtZ - (gtD - gtWallT) * 0.5,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    gtW,
    gtH,
    gtWallT,
    gtX,
    gtMidY,
    gtZ + (gtD - gtWallT) * 0.5,
    mats.concreteFrontWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    gtWallT,
    gtH,
    gtD - gtWallT * 2,
    gtX - (gtW - gtWallT) * 0.5,
    gtMidY,
    gtZ,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    gtWallT,
    gtH,
    gtD - gtWallT * 2,
    gtX + (gtW - gtWallT) * 0.5,
    gtMidY,
    gtZ,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  // Internal stainless grease baffle plate
  const baffle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.025, 0.72, gtD - 0.18)),
    mats.inox304
  );
  baffle.position.set(gtX + 0.05, -0.82, gtZ);
  structureGroup.add(baffle);

  // Stainless steel removable lid for grease trap (lifts on Explode)
  const gtLid = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(gtW + 0.04, 0.07, gtD + 0.04)),
    mats.inox304
  );
  gtLid.position.set(gtX, -0.035, gtZ);
  coverGroup.add(gtLid);

  // Ground-level stencil corridor indicating buried project wastewater trunk alignment
  const stencilTex = createGroundFlowStencilTexture();
  disposableTex.push(stencilTex);
  const stencilMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: stencilTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const stencilStrip = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.5, 0.62)), stencilMat);
  stencilStrip.rotation.x = -Math.PI / 2;
  stencilStrip.position.set(-8.12, 0.015, 1.65);
  coverGroup.add(stencilStrip);

  // =========================================================================
  // 4. UPSTREAM COLLECTOR PIPING, COUPLINGS & CONCRETE CRADLES
  //    Ties directly into existing inletCurve stub at [-6.80, -1.25, 1.65]
  // =========================================================================
  const addPipeSegment = (
    points: [number, number, number][],
    radius: number,
    mat: THREE.Material
  ) => {
    const vecs = buildOrthogonalVecs(points, Math.max(0.055, radius * 1.6));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.06);
    const segs = Math.max(18, vecs.length * 8);
    const geo = trackGeo(new THREE.TubeGeometry(curve, segs, radius, 12, false));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    pipingGroup.add(mesh);
    return curve;
  };

  const addFlangedCoupling = (
    x: number,
    y: number,
    z: number,
    radius: number,
    axis: 'x' | 'y' | 'z'
  ) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (axis === 'x') g.rotation.z = Math.PI / 2;
    else if (axis === 'z') g.rotation.x = Math.PI / 2;

    const sleeve = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius * 1.24, radius * 1.24, radius * 1.9, 16)),
      rubberSleeveMat
    );
    g.add(sleeve);

    const ringGeo = trackGeo(new THREE.CylinderGeometry(radius * 1.44, radius * 1.44, radius * 0.36, 16));
    [-radius * 0.72, radius * 0.72].forEach((offset) => {
      const ring = new THREE.Mesh(ringGeo, mats.inox304);
      ring.position.y = offset;
      g.add(ring);
    });

    pipingGroup.add(g);
  };

  const addPipeCradle = (x: number, y: number, z: number, widthZ = 0.36) => {
    const cradle = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.24, widthZ)),
      mats.trenchConcrete
    );
    cradle.position.set(x, y - 0.16, z);
    pipingGroup.add(cradle);
  };

  // 4a. Primary HDPE D300 trunk from HG-01 East wall into existing stub at [-6.80, -1.25, 1.65]
  const trunkToT01Curve = addPipeSegment(
    [
      [-7.76, -1.23, 1.65],
      [-6.8, -1.25, 1.65],
    ],
    0.095,
    mats.pipeRaw
  );
  // Flexible coupling at the exact tie-in stub (-6.80) + puddle flange at T01-A West wall (-5.70) + HG-01 East wall (-7.70)
  addFlangedCoupling(-6.8, -1.25, 1.65, 0.095, 'x');
  addFlangedCoupling(-5.7, -1.25, 1.65, 0.095, 'x');
  addFlangedCoupling(-7.7, -1.23, 1.65, 0.095, 'x');
  addPipeCradle(-7.26, -1.24, 1.65, 0.38);
  addPipeCradle(-6.28, -1.25, 1.65, 0.38);

  // 4b. Main Project Domestic Wastewater Stack + Underground Branch (HDPE D200) → HG-01 West wall
  const mainProjectCurve = addPipeSegment(
    [
      [-10.42, 2.25, 1.65],
      [-10.42, -1.14, 1.65],
      [-8.74, -1.19, 1.65],
    ],
    0.076,
    mats.pipeRaw
  );
  addFlangedCoupling(-8.8, -1.19, 1.65, 0.076, 'x');
  addPipeCradle(-9.55, -1.17, 1.65, 0.32);

  // Cleanout tee & inspection cap on main vertical stack at Y = +0.52
  addFlangedCoupling(-10.42, 0.52, 1.65, 0.076, 'y');
  const cleanoutStub = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 12)),
    mats.castIronPump
  );
  cleanoutStub.rotation.z = Math.PI / 2;
  cleanoutStub.position.set(-10.32, 0.52, 1.65);
  pipingGroup.add(cleanoutStub);

  // Secondary vertical WC riser from North bay tying into main underground branch
  addPipeSegment(
    [
      [-10.42, 2.25, 1.05],
      [-10.42, -1.14, 1.05],
      [-10.05, -1.15, 1.65],
    ],
    0.056,
    mats.pipeRaw
  );
  addFlangedCoupling(-10.42, 0.52, 1.05, 0.056, 'y');

  // 4c. Commercial / F&B Kitchen Wastewater Stack → Local Grease Trap → HG-01 South wall (HDPE D114)
  const kitchenInCurve = addPipeSegment(
    [
      [-10.42, 1.55, 2.75],
      [-10.42, -0.82, 2.75],
      [-9.9, -0.82, 2.75],
    ],
    0.056,
    mats.pipeRaw
  );
  const kitchenOutCurve = addPipeSegment(
    [
      [-8.98, -1.12, 2.75],
      [-8.25, -1.15, 2.75],
      [-8.25, -1.18, 2.18],
    ],
    0.056,
    mats.pipeRaw
  );
  addFlangedCoupling(-9.94, -0.82, 2.75, 0.056, 'x');
  addFlangedCoupling(-8.96, -1.12, 2.75, 0.056, 'x');
  addFlangedCoupling(-8.25, -1.18, 2.2, 0.056, 'z');

  // Pipe wall clamp brackets tying vertical stacks cleanly to Project Building columns
  const bracketGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.04, 0.18));
  [0.95, 1.85].forEach((by) => {
    [1.05, 1.65].forEach((bz) => {
      const b = new THREE.Mesh(bracketGeo, mats.inox304);
      b.position.set(-10.49, by, bz);
      pipingGroup.add(b);
    });
  });
  const kb = new THREE.Mesh(bracketGeo, mats.inox304);
  kb.position.set(-10.49, 0.95, 2.75);
  pipingGroup.add(kb);

  // =========================================================================
  // 5. LIVE WASTEWATER POOL & RIPPLES INSIDE HG-01 & GREASE TRAP
  // =========================================================================
  const mhPool = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 0.44, 0.84)), rawPoolMat);
  mhPool.position.set(mhX, -1.61, mhZ);
  chamberSimGroup.add(mhPool);

  const mhWaterSurface = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.84, 0.84)), rawSurfaceMat);
  mhWaterSurface.rotation.x = -Math.PI / 2;
  mhWaterSurface.position.set(mhX, -1.385, mhZ);
  chamberSimGroup.add(mhWaterSurface);

  const gtPool = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(gtW - 0.18, 0.56, gtD - 0.18)),
    greaseWaterMat
  );
  gtPool.position.set(gtX, -1.12, gtZ);
  chamberSimGroup.add(gtPool);

  // Expanding splash ripple rings inside HG-01
  const rippleGeo = trackGeo(new THREE.RingGeometry(0.06, 0.095, 20));
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const rippleRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(rippleGeo, rippleMat);
    r.position.set(mhX - 0.08, -1.372, mhZ);
    r.renderOrder = 6;
    chamberSimGroup.add(r);
    rippleRings.push(r);
  }

  // =========================================================================
  // 6. ANIMATED DIRECTIONAL FLOW CHEVRONS & STREAMLINE (ZERO GC)
  //    Flows smoothly from Project stacks -> HG-01 -> [-6.8,-1.25,1.65] -> T01-A
  // =========================================================================
  const fullInletPath = new THREE.CatmullRomCurve3(
    buildOrthogonalVecs(
      [
        [-10.42, 2.2, 1.65],
        [-10.42, -1.14, 1.65],
        [-8.25, -1.21, 1.65],
        [-6.8, -1.25, 1.65],
        [-5.65, -1.25, 1.65],
        [-5.15, -1.25, 1.65],
        [-5.15, -1.55, 1.65],
      ],
      0.14
    ),
    false,
    'catmullrom',
    0.18
  );

  const kitchenFullPath = new THREE.CatmullRomCurve3(
    buildOrthogonalVecs(
      [
        [-10.42, 1.5, 2.75],
        [-10.42, -0.82, 2.75],
        [-9.45, -1.04, 2.75],
        [-8.25, -1.15, 2.75],
        [-8.25, -1.21, 1.65],
      ],
      0.12
    ),
    false,
    'catmullrom',
    0.2
  );

  // Subtle glowing amber core guide tube along the incoming project line
  const coreTubeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  const mainCoreTube = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(fullInletPath, 72, 0.022, 6, false)),
    coreTubeMat
  );
  mainCoreTube.renderOrder = 7;
  pipeSimGroup.add(mainCoreTube);

  const kitchenCoreTube = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(kitchenFullPath, 48, 0.016, 6, false)),
    coreTubeMat
  );
  kitchenCoreTube.renderOrder = 7;
  pipeSimGroup.add(kitchenCoreTube);

  // Overhead visual flow indicator arrows just above the D300 pipe (-10.1 -> -5.85, Y = -0.96, Z = 1.65)
  // so direction of incoming wastewater is crystal-clear from any camera angle
  const indicatorCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-10.1, -0.92, 1.65),
    new THREE.Vector3(-8.25, -0.94, 1.65),
    new THREE.Vector3(-5.9, -0.96, 1.65),
  ]);

  const chevronGeo = trackGeo(new THREE.ConeGeometry(0.062, 0.19, 8));
  chevronGeo.rotateX(Math.PI / 2); // Tip points +Z for tangent alignment
  const chevronMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
  );

  const mainArrowCount = 12;
  const kitchenArrowCount = 6;
  const guideArrowCount = 5;
  const totalArrows = mainArrowCount + kitchenArrowCount + guideArrowCount;

  const arrowInstanced = new THREE.InstancedMesh(chevronGeo, chevronMat, totalArrows);
  arrowInstanced.frustumCulled = false;
  arrowInstanced.renderOrder = 9;

  const tmpColor = new THREE.Color();
  for (let i = 0; i < totalArrows; i++) {
    if (i < mainArrowCount) {
      tmpColor.setHex(0xfbbf24);
    } else if (i < mainArrowCount + kitchenArrowCount) {
      tmpColor.setHex(0xf59e0b);
    } else {
      tmpColor.setHex(0xfde68a);
    }
    arrowInstanced.setColorAt(i, tmpColor);
  }
  if (arrowInstanced.instanceColor) arrowInstanced.instanceColor.needsUpdate = true;
  pipeSimGroup.add(arrowInstanced);

  // Keep references to unused local curves cleanly voided
  void trunkToT01Curve;
  void mainProjectCurve;
  void kitchenInCurve;
  void kitchenOutCurve;

  // Scratch objects (zero per-frame allocations)
  const _dummy = new THREE.Object3D();
  const _pos = new THREE.Vector3();
  const _tan = new THREE.Vector3();

  const setTheme = (theme: ThemeMode) => {
    const isDark = theme === 'dark-studio';
    buildingFacadeMat.color.setHex(isDark ? 0x334155 : 0xdbeafe);
    buildingFacadeMat.opacity = isDark ? 0.42 : 0.52;
    buildingGlassMat.color.setHex(isDark ? 0x0ea5e9 : 0x38bdf8);
    buildingGlassMat.opacity = isDark ? 0.3 : 0.36;
    buildingFrameMat.color.setHex(isDark ? 0x64748b : 0x475569);
    stencilMat.opacity = isDark ? 0.85 : 0.72;
  };

  const setSimActive = (activeFactor: number) => {
    const visible = activeFactor > 0.015;
    arrowInstanced.visible = visible;
    mainCoreTube.visible = visible;
    kitchenCoreTube.visible = visible;
    rippleMat.opacity = 0.65 * activeFactor;
  };

  const updateSimulation = (_dt: number, elapsed: number, speedMult: number) => {
    const t = elapsed * speedMult;

    // 1. Subtle wastewater level oscillation & expanding ripples in HG-01
    const surfOffset = Math.sin(t * 2.2) * 0.018 + Math.cos(t * 3.5) * 0.008;
    mhWaterSurface.position.y = -1.385 + surfOffset;

    for (let i = 0; i < rippleRings.length; i++) {
      const p = (i / rippleRings.length + t * 0.62) % 1;
      const sc = 0.55 + p * 3.2;
      rippleRings[i].position.y = -1.372 + surfOffset;
      rippleRings[i].scale.set(sc, 1, sc);
    }

    // 2. Scroll ground stencil subtly to reinforce inflow direction
    stencilTex.offset.x = -(t * 0.24) % 1;

    // 3. Update animated 3D flow chevrons along main, kitchen, and overhead guide curves
    let idx = 0;
    for (let i = 0; i < mainArrowCount; i++) {
      const u = (i / mainArrowCount + t * 0.16) % 1;
      fullInletPath.getPointAt(u, _pos);
      fullInletPath.getTangentAt(u, _tan).normalize();
      const fade = Math.min(u / 0.06, (1 - u) / 0.06, 1);
      _dummy.position.copy(_pos);
      _dummy.quaternion.setFromUnitVectors(FORWARD_Z, _tan);
      _dummy.scale.set(fade * 0.92, fade * 0.92, fade * 1.15);
      _dummy.updateMatrix();
      arrowInstanced.setMatrixAt(idx++, _dummy.matrix);
    }

    for (let i = 0; i < kitchenArrowCount; i++) {
      const u = (i / kitchenArrowCount + t * 0.19) % 1;
      kitchenFullPath.getPointAt(u, _pos);
      kitchenFullPath.getTangentAt(u, _tan).normalize();
      const fade = Math.min(u / 0.08, (1 - u) / 0.08, 1);
      _dummy.position.copy(_pos);
      _dummy.quaternion.setFromUnitVectors(FORWARD_Z, _tan);
      _dummy.scale.set(fade * 0.72, fade * 0.72, fade * 0.92);
      _dummy.updateMatrix();
      arrowInstanced.setMatrixAt(idx++, _dummy.matrix);
    }

    for (let i = 0; i < guideArrowCount; i++) {
      const u = (i / guideArrowCount + t * 0.22) % 1;
      indicatorCurve.getPointAt(u, _pos);
      indicatorCurve.getTangentAt(u, _tan).normalize();
      const fade = Math.min(u / 0.1, (1 - u) / 0.1, 1);
      const pulse = 1.0 + 0.16 * Math.sin(t * 4.2 + i * 1.1);
      _dummy.position.copy(_pos);
      _dummy.quaternion.setFromUnitVectors(FORWARD_Z, _tan);
      _dummy.scale.set(fade * 1.1 * pulse, fade * 1.1 * pulse, fade * 1.35 * pulse);
      _dummy.updateMatrix();
      arrowInstanced.setMatrixAt(idx++, _dummy.matrix);
    }

    arrowInstanced.instanceMatrix.needsUpdate = true;
  };

  updateSimulation(0, 0, 1);

  return {
    structureGroup,
    coverGroup,
    pipingGroup,
    chamberSimGroup,
    pipeSimGroup,
    setTheme,
    setSimActive,
    updateSimulation,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTex.forEach((tx) => tx.dispose());
    },
  };
}
