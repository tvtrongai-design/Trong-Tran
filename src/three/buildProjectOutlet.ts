import * as THREE from 'three';
import { ThemeMode } from '../data/wwtpData';
import { MaterialLibrary } from './materials';

export interface ProjectOutletResult {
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

function createOutletSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, 768, 320);
  bgGrad.addColorStop(0, '#082f49');
  bgGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 768, 320);

  // Clean cyan QCVN Col-A top accent stripe
  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(0, 0, 768, 18);

  // Frame border
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 28, 740, 278);

  // Compliance badge
  ctx.fillStyle = 'rgba(6, 182, 212, 0.24)';
  ctx.fillRect(36, 48, 430, 38);
  ctx.fillStyle = '#67e8f9';
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ĐẦU RA NƯỚC SẠCH · QCVN 14:2025 CỘT A', 50, 74);

  // Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 33px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('HỐ GA ĐẤU NỐI CỐNG KHU VỰC', 36, 134);

  // Specs
  ctx.fillStyle = '#bae6fd';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.fillText('T07B → Ống đi âm D60 → HG-02 → Cống D600', 36, 182);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('COD < 30 · BOD5 < 8 · TSS < 4 mg/l · Van 1 chiều', 36, 222);

  // Flow direction footer strip
  ctx.fillStyle = '#0891b2';
  ctx.fillRect(36, 248, 696, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('XẢ NGẦM RA HỆ THỐNG THOÁT NƯỚC CHUNG   >>>', 384, 275);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createOutletStencilTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 128);

  // Dashed cyan underground corridor guides
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.78)';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.moveTo(8, 18);
  ctx.lineTo(504, 18);
  ctx.moveTo(8, 110);
  ctx.lineTo(504, 110);
  ctx.stroke();
  ctx.setLineDash([]);

  // Repeating directional chevrons pointing East (+X, following T02 -> T03 direction)
  for (let i = 0; i < 4; i++) {
    const cx = 64 + i * 124;
    ctx.fillStyle = 'rgba(6, 182, 212, 0.88)';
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
  tex.repeat.set(2.0, 1);
  return tex;
}

function createRegionalDrainStencilTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 128);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
  ctx.lineWidth = 4;
  ctx.setLineDash([20, 14]);
  ctx.beginPath();
  ctx.moveTo(8, 16);
  ctx.lineTo(504, 16);
  ctx.moveTo(8, 112);
  ctx.lineTo(504, 112);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < 4; i++) {
    const cx = 64 + i * 124;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.beginPath();
    ctx.moveTo(cx - 22, 40);
    ctx.lineTo(cx + 8, 40);
    ctx.lineTo(cx + 28, 64);
    ctx.lineTo(cx + 8, 88);
    ctx.lineTo(cx - 22, 88);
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
 * Builds the 3D engineering illustration of the underground clean effluent discharge line
 * (QCVN 14:2025/BTNMT Col-A), located on the East (+X, right) side of the tank cluster
 * following the T02 → T03 axis. Ties directly into the effluent pipe end at
 * [+6.85, -0.30, -2.46], runs buried below grade into Sampling & Connection Manhole HG-02,
 * and discharges through a check-valve lateral into the Regional Municipal Sewer Manhole & D600 trunk.
 */
export function buildProjectOutlet(mats: MaterialLibrary): ProjectOutletResult {
  const structureGroup = new THREE.Group();
  structureGroup.name = 'ProjectOutletStructure';

  const coverGroup = new THREE.Group();
  coverGroup.name = 'ProjectOutletCovers';

  const pipingGroup = new THREE.Group();
  pipingGroup.name = 'ProjectOutletPiping';

  const chamberSimGroup = new THREE.Group();
  chamberSimGroup.name = 'ProjectOutletChamberSim';

  const pipeSimGroup = new THREE.Group();
  pipeSimGroup.name = 'ProjectOutletPipeSim';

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

  const rubberCouplingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.82,
      metalness: 0.1,
    })
  );
  const protectiveSleeveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.55,
      metalness: 0.25,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  const cleanPoolMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      roughness: 0.16,
      metalness: 0.08,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  const cleanSurfaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.22,
      roughness: 0.12,
      metalness: 0.14,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    })
  );
  const regionalWaterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.16,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    })
  );
  const postMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.42,
      metalness: 0.62,
    })
  );

  // =========================================================================
  // 1. UNDERGROUND BEDDING & PROTECTIVE BURIAL ENVELOPE (+6.85 -> +7.95, Z = -2.46)
  //    Visually shows the clean effluent pipe running underground ("đi âm") on East side
  // =========================================================================
  // Compacted sand bedding strip underneath buried pipe run
  const beddingGeo = trackGeo(new THREE.BoxGeometry(1.18, 0.14, 0.44));
  const beddingMesh = new THREE.Mesh(beddingGeo, mats.trenchSand);
  beddingMesh.position.set(7.38, -0.92, -2.46);
  structureGroup.add(beddingMesh);

  // Concrete protection tiles & warning tape strip just under driveway surface (Y = -0.05)
  const coverTileGeo = trackGeo(new THREE.BoxGeometry(1.12, 0.06, 0.52));
  const coverTile = new THREE.Mesh(coverTileGeo, mats.concreteSlabTop);
  coverTile.position.set(7.38, -0.04, -2.46);
  coverGroup.add(coverTile);

  // =========================================================================
  // 2. OUTLET CONNECTION & SAMPLING MANHOLE HG-02 (HỐ GA ĐẤU NỐI ĐẦU RA)
  //    Centered at X = +8.45, Z = -2.46, outer 1.04 x 1.04 m, Y in [-1.72, 0.00]
  // =========================================================================
  const hgX = 8.45;
  const hgZ = -2.46;
  const hgW = 1.04;
  const hgWallT = 0.11;
  const hgBotY = -1.56;
  const hgTopY = -0.1;
  const hgH = hgTopY - hgBotY;
  const hgMidY = (hgBotY + hgTopY) * 0.5;

  // Base foundation slab
  addWallWithEdges(
    structureGroup,
    hgW + 0.14,
    0.18,
    hgW + 0.14,
    hgX,
    -1.65,
    hgZ,
    mats.concreteFloor,
    mats.concreteEdgeLine,
    disposableGeos
  );

  // 4 Manhole chamber walls (X-Ray / Cutaway / Solid responsive)
  addWallWithEdges(
    structureGroup,
    hgW,
    hgH,
    hgWallT,
    hgX,
    hgMidY,
    hgZ - (hgW - hgWallT) * 0.5,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    hgW,
    hgH,
    hgWallT,
    hgX,
    hgMidY,
    hgZ + (hgW - hgWallT) * 0.5,
    mats.concreteFrontWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    hgWallT,
    hgH,
    hgW - hgWallT * 2,
    hgX - (hgW - hgWallT) * 0.5,
    hgMidY,
    hgZ,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    hgWallT,
    hgH,
    hgW - hgWallT * 2,
    hgX + (hgW - hgWallT) * 0.5,
    hgMidY,
    hgZ,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );

  // Internal stainless steel sampling V-notch weir baffle inside HG-02 (downstream East side)
  const weirPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.024, 0.44, hgW - 0.24)),
    mats.inox304
  );
  weirPlate.position.set(hgX + 0.12, -1.34, hgZ);
  structureGroup.add(weirPlate);

  // Stainless inspection ladder rungs on interior South wall of HG-02
  const rungGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.3, 8));
  rungGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const rung = new THREE.Mesh(rungGeo, mats.inox304);
    rung.position.set(hgX, -0.32 - i * 0.3, hgZ + 0.37);
    structureGroup.add(rung);
  }

  // HG-02 Top cover slab & Cast-iron D600 sampling manhole lid (lifts on Explode)
  addWallWithEdges(
    coverGroup,
    hgW + 0.08,
    0.1,
    hgW + 0.08,
    hgX,
    -0.05,
    hgZ,
    mats.concreteSlabTop,
    mats.concreteEdgeLine,
    disposableGeos
  );
  const hgFrame = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.35, 0.38, 0.042, 24)),
    mats.castIronPump
  );
  hgFrame.position.set(hgX, 0.012, hgZ);
  coverGroup.add(hgFrame);

  const hgLid = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.3, 0.3, 0.028, 24)),
    mats.gratingMetal
  );
  hgLid.position.set(hgX, 0.024, hgZ);
  coverGroup.add(hgLid);

  const hgLidRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.22, 0.011, 8, 24)),
    mats.castIronPump
  );
  hgLidRing.rotation.x = Math.PI / 2;
  hgLidRing.position.set(hgX, 0.04, hgZ);
  coverGroup.add(hgLidRing);

  // =========================================================================
  // 3. REGIONAL MUNICIPAL DRAINAGE MANHOLE & BTCT D600 TRUNK SEWER
  //    Centered at X = +10.55, Z = -2.46; regional trunk flows N → S (T02 → T04, Z = -4.05 .. +0.15)
  // =========================================================================
  const munX = 10.55;
  const munZ = -2.46;
  const munW = 1.26;
  const munWallT = 0.14;
  const munBotY = -1.82;
  const munTopY = -0.1;
  const munH = munTopY - munBotY;
  const munMidY = (munBotY + munTopY) * 0.5;

  // Municipal manhole base slab
  addWallWithEdges(
    structureGroup,
    munW + 0.18,
    0.2,
    munW + 0.18,
    munX,
    -1.92,
    munZ,
    mats.concreteFloor,
    mats.concreteEdgeLine,
    disposableGeos
  );

  // Municipal manhole 4 translucent concrete shaft walls
  addWallWithEdges(
    structureGroup,
    munW,
    munH,
    munWallT,
    munX,
    munMidY,
    munZ - (munW - munWallT) * 0.5,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    munW,
    munH,
    munWallT,
    munX,
    munMidY,
    munZ + (munW - munWallT) * 0.5,
    mats.concreteFrontWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    munWallT,
    munH,
    munW - munWallT * 2,
    munX - (munW - munWallT) * 0.5,
    munMidY,
    munZ,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );
  addWallWithEdges(
    structureGroup,
    munWallT,
    munH,
    munW - munWallT * 2,
    munX + (munW - munWallT) * 0.5,
    munMidY,
    munZ,
    mats.concreteWall,
    mats.concreteEdgeLine,
    disposableGeos
  );

  // Heavy municipal cover slab & circular D700 cast-iron manhole lid (lifts on Explode)
  addWallWithEdges(
    coverGroup,
    munW + 0.1,
    0.1,
    munW + 0.1,
    munX,
    -0.05,
    munZ,
    mats.concreteSlabTop,
    mats.concreteEdgeLine,
    disposableGeos
  );
  const munFrame = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.41, 0.44, 0.048, 24)),
    mats.castIronPump
  );
  munFrame.position.set(munX, 0.014, munZ);
  coverGroup.add(munFrame);

  const munLid = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.032, 24)),
    mats.gratingMetal
  );
  munLid.position.set(munX, 0.026, munZ);
  coverGroup.add(munLid);

  // Regional Municipal Concrete Sewer Pipe BTCT D600 (flowing North → South, T02 → T04: Z = -4.05 .. +0.15)
  const trunkPipeLen = 4.2;
  const trunkCenterZ = -1.95;
  const trunkPipeGeo = trackGeo(new THREE.CylinderGeometry(0.3, 0.3, trunkPipeLen, 20, 1, true));
  trunkPipeGeo.rotateX(Math.PI / 2);
  const trunkPipeMesh = new THREE.Mesh(trunkPipeGeo, mats.concreteWall);
  trunkPipeMesh.position.set(munX, -1.32, trunkCenterZ);
  structureGroup.add(trunkPipeMesh);

  // Precast bell-and-spigot concrete pipe joint collars along the D600 municipal trunk
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.355, 0.355, 0.14, 20));
  collarGeo.rotateX(Math.PI / 2);
  [-3.95, -3.12, -1.8, -0.85, 0.05].forEach((cz) => {
    const c = new THREE.Mesh(collarGeo, mats.trenchConcrete);
    c.position.set(munX, -1.32, cz);
    structureGroup.add(c);
  });

  // Precast concrete cradles beneath the municipal D600 sewer pipe
  const munCradleGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.24, 0.24));
  [-3.55, -1.35, -0.35].forEach((cz) => {
    const cr = new THREE.Mesh(munCradleGeo, mats.concreteFloor);
    cr.position.set(munX, -1.68, cz);
    structureGroup.add(cr);
  });

  // Ground-level surface alignment stencils (both buried effluent tie-in and municipal trunk)
  const outletStencilTex = createOutletStencilTexture();
  disposableTex.push(outletStencilTex);
  const outletStencilMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: outletStencilTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const outletStencilStrip = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.55, 0.54)),
    outletStencilMat
  );
  outletStencilStrip.rotation.x = -Math.PI / 2;
  outletStencilStrip.position.set(8.65, 0.015, -2.46);
  coverGroup.add(outletStencilStrip);

  const regionalStencilTex = createRegionalDrainStencilTexture();
  disposableTex.push(regionalStencilTex);
  const regionalStencilMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: regionalStencilTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const regionalStencilStrip = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.2, 0.68)),
    regionalStencilMat
  );
  regionalStencilStrip.rotation.x = -Math.PI / 2;
  regionalStencilStrip.rotation.z = -Math.PI / 2;
  regionalStencilStrip.position.set(munX, 0.014, trunkCenterZ);
  coverGroup.add(regionalStencilStrip);

  // Technical Compliance Sign Post beside HG-02 / Municipal Connection
  const signPostX = 9.5;
  const signPostZ = -3.72;
  const postPoleGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 1.55, 10));
  [-0.55, 0.55].forEach((dx) => {
    const pole = new THREE.Mesh(postPoleGeo, postMat);
    pole.position.set(signPostX + dx, 0.77, signPostZ);
    pole.castShadow = true;
    structureGroup.add(pole);

    const basePlate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 0.04, 0.16)),
      mats.castIronPump
    );
    basePlate.position.set(signPostX + dx, 0.02, signPostZ);
    structureGroup.add(basePlate);
  });

  const signTex = createOutletSignTexture();
  disposableTex.push(signTex);
  const signFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.32,
      metalness: 0.14,
    })
  );
  const signBacking = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.76, 0.74, 0.055)),
    postMat
  );
  signBacking.position.set(signPostX, 1.38, signPostZ);
  structureGroup.add(signBacking);

  const signFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.7, 0.7)), signFaceMat);
  signFront.position.set(signPostX, 1.38, signPostZ + 0.03);
  structureGroup.add(signFront);

  const signBack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.7, 0.7)), signFaceMat);
  signBack.rotation.y = Math.PI;
  signBack.position.set(signPostX, 1.38, signPostZ - 0.03);
  structureGroup.add(signBack);

  // =========================================================================
  // 4. UNDERGROUND EFFLUENT PIPING, SLEEVE, COUPLINGS & FLAP CHECK VALVE
  //    Ties directly into existing effluentCurve stub at [-6.85, -0.32, -2.46]
  // =========================================================================
  const addPipeSegment = (
    points: [number, number, number][],
    radius: number,
    mat: THREE.Material
  ) => {
    const vecs = buildOrthogonalVecs(points, Math.max(0.055, radius * 1.8));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.06);
    const segs = Math.max(20, vecs.length * 8);
    const geo = trackGeo(new THREE.TubeGeometry(curve, segs, radius, 12, false));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    pipingGroup.add(mesh);
    return curve;
  };

  const addCoupling = (x: number, y: number, z: number, radius: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.z = Math.PI / 2;

    const sleeve = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius * 1.3, radius * 1.3, radius * 2.1, 14)),
      rubberCouplingMat
    );
    g.add(sleeve);

    const ringGeo = trackGeo(new THREE.CylinderGeometry(radius * 1.5, radius * 1.5, radius * 0.4, 14));
    [-radius * 0.8, radius * 0.8].forEach((offset) => {
      const r = new THREE.Mesh(ringGeo, mats.inox304);
      r.position.y = offset;
      g.add(r);
    });
    pipingGroup.add(g);
  };

  // 4a. Buried effluent discharge PVC D60 from East trench exit [+6.85, -0.30, -2.46] -> drop underground -> HG-02
  const buriedEffluentCurve = addPipeSegment(
    [
      [6.85, -0.3, -2.46],
      [7.18, -0.3, -2.46],
      [7.36, -0.78, -2.46],
      [8.06, -0.8, -2.46],
    ],
    0.038,
    mats.pipeClean
  );

  // Protective outer casing sleeve around the horizontal underground segment
  const sleeveMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.54, 14)),
    protectiveSleeveMat
  );
  sleeveMesh.rotation.z = Math.PI / 2;
  sleeveMesh.position.set(7.66, -0.79, -2.46);
  pipingGroup.add(sleeveMesh);

  addCoupling(6.85, -0.3, -2.46, 0.038);
  addCoupling(7.93, -0.8, -2.46, 0.038);

  // 4b. Gravity discharge lateral HDPE D168 from HG-02 East wall -> Regional Municipal Manhole
  const lateralToMunicipalCurve = addPipeSegment(
    [
      [8.92, -1.06, -2.46],
      [10.02, -1.14, -2.46],
    ],
    0.068,
    mats.pipeClean
  );
  addCoupling(8.97, -1.06, -2.46, 0.068);
  addCoupling(9.92, -1.13, -2.46, 0.068);

  // Inline flap check valve (van 1 chiều chống nước cống chung chảy ngược) on lateral
  const checkValveBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.18, 14)),
    mats.castIronPump
  );
  checkValveBody.rotation.z = Math.PI / 2;
  checkValveBody.position.set(9.48, -1.1, -2.46);
  pipingGroup.add(checkValveBody);

  const checkValveCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.08, 12)),
    mats.valveRed
  );
  checkValveCap.position.set(9.48, -1.0, -2.46);
  pipingGroup.add(checkValveCap);

  // Concrete cradle beneath discharge lateral
  const latCradle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.18, 0.22, 0.32)),
    mats.trenchConcrete
  );
  latCradle.position.set(9.48, -1.25, -2.46);
  pipingGroup.add(latCradle);

  void buriedEffluentCurve;
  void lateralToMunicipalCurve;

  // =========================================================================
  // 5. LIVE CLEAN WATER POOLS & RIPPLES INSIDE HG-02 & REGIONAL D600 TRUNK
  // =========================================================================
  const hgPool = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8, 0.42, 0.8)), cleanPoolMat);
  hgPool.position.set(hgX, -1.34, hgZ);
  chamberSimGroup.add(hgPool);

  const hgSurface = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.8, 0.8)), cleanSurfaceMat);
  hgSurface.rotation.x = -Math.PI / 2;
  hgSurface.position.set(hgX, -1.125, hgZ);
  chamberSimGroup.add(hgSurface);

  // Clean water stream inside the regional D600 concrete sewer pipe (bottom half filled)
  const munStreamGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, trunkPipeLen - 0.08, 16));
  munStreamGeo.rotateX(Math.PI / 2);
  const munStream = new THREE.Mesh(munStreamGeo, regionalWaterMat);
  munStream.scale.set(1.0, 0.56, 1.0);
  munStream.position.set(munX, -1.44, trunkCenterZ);
  chamberSimGroup.add(munStream);

  // Expanding clean-water ripples inside HG-02
  const rippleGeo = trackGeo(new THREE.RingGeometry(0.05, 0.085, 20));
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const rippleRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(rippleGeo, rippleMat);
    r.position.set(hgX - 0.14, -1.112, hgZ);
    r.renderOrder = 6;
    chamberSimGroup.add(r);
    rippleRings.push(r);
  }

  // =========================================================================
  // 6. ANIMATED CLEAN WATER FLOW CHEVRONS & STREAMLINES (ZERO GC)
  // =========================================================================
  const fullOutletPath = new THREE.CatmullRomCurve3(
    buildOrthogonalVecs(
      [
        [6.85, -0.3, -2.46],
        [7.18, -0.3, -2.46],
        [7.36, -0.78, -2.46],
        [8.45, -1.04, -2.46],
        [10.55, -1.24, -2.46],
        [10.55, -1.36, 0.05],
      ],
      0.14
    ),
    false,
    'catmullrom',
    0.18
  );

  const regionalFlowPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(munX, -1.34, -3.95),
    new THREE.Vector3(munX, -1.36, -2.46),
    new THREE.Vector3(munX, -1.38, 0.05),
  ]);

  const coreTubeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  );
  const outletCoreTube = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(fullOutletPath, 68, 0.019, 6, false)),
    coreTubeMat
  );
  outletCoreTube.renderOrder = 7;
  pipeSimGroup.add(outletCoreTube);

  const chevronGeo = trackGeo(new THREE.ConeGeometry(0.056, 0.175, 8));
  chevronGeo.rotateX(Math.PI / 2);
  const chevronMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    })
  );

  const outletArrowCount = 10;
  const regionalArrowCount = 7;
  const totalArrows = outletArrowCount + regionalArrowCount;

  const arrowInstanced = new THREE.InstancedMesh(chevronGeo, chevronMat, totalArrows);
  arrowInstanced.frustumCulled = false;
  arrowInstanced.renderOrder = 9;

  const tmpColor = new THREE.Color();
  for (let i = 0; i < totalArrows; i++) {
    tmpColor.setHex(i < outletArrowCount ? 0x22d3ee : 0x38bdf8);
    arrowInstanced.setColorAt(i, tmpColor);
  }
  if (arrowInstanced.instanceColor) arrowInstanced.instanceColor.needsUpdate = true;
  pipeSimGroup.add(arrowInstanced);

  const _dummy = new THREE.Object3D();
  const _pos = new THREE.Vector3();
  const _tan = new THREE.Vector3();

  const setTheme = (theme: ThemeMode) => {
    const isDark = theme === 'dark-studio';
    outletStencilMat.opacity = isDark ? 0.88 : 0.78;
    regionalStencilMat.opacity = isDark ? 0.8 : 0.68;
    postMat.color.setHex(isDark ? 0x64748b : 0x475569);
  };

  const setSimActive = (activeFactor: number) => {
    const visible = activeFactor > 0.015;
    arrowInstanced.visible = visible;
    outletCoreTube.visible = visible;
    rippleMat.opacity = 0.72 * activeFactor;
  };

  const updateSimulation = (_dt: number, elapsed: number, speedMult: number) => {
    const t = elapsed * speedMult;

    // 1. Subtle clean-water surface motion & ripples inside HG-02
    const surfWave = Math.sin(t * 2.4) * 0.015 + Math.cos(t * 3.7) * 0.006;
    hgSurface.position.y = -1.125 + surfWave;

    for (let i = 0; i < rippleRings.length; i++) {
      const p = (i / rippleRings.length + t * 0.68) % 1;
      const sc = 0.5 + p * 3.1;
      rippleRings[i].position.y = -1.112 + surfWave;
      rippleRings[i].scale.set(sc, 1, sc);
    }

    // 2. Scroll surface alignment stencils to reinforce buried effluent direction (+X East)
    outletStencilTex.offset.x = -(t * 0.24) % 1;
    regionalStencilTex.offset.x = -(t * 0.2) % 1;

    // 3. Animate directional cyan chevrons along buried outlet & regional sewer trunk
    let idx = 0;
    for (let i = 0; i < outletArrowCount; i++) {
      const u = (i / outletArrowCount + t * 0.18) % 1;
      fullOutletPath.getPointAt(u, _pos);
      fullOutletPath.getTangentAt(u, _tan).normalize();
      const fade = Math.min(u / 0.06, (1 - u) / 0.06, 1);
      _dummy.position.copy(_pos);
      _dummy.quaternion.setFromUnitVectors(FORWARD_Z, _tan);
      _dummy.scale.set(fade * 0.9, fade * 0.9, fade * 1.15);
      _dummy.updateMatrix();
      arrowInstanced.setMatrixAt(idx++, _dummy.matrix);
    }

    for (let i = 0; i < regionalArrowCount; i++) {
      const u = (i / regionalArrowCount + t * 0.15) % 1;
      regionalFlowPath.getPointAt(u, _pos);
      regionalFlowPath.getTangentAt(u, _tan).normalize();
      const fade = Math.min(u / 0.08, (1 - u) / 0.08, 1);
      _dummy.position.copy(_pos);
      _dummy.quaternion.setFromUnitVectors(FORWARD_Z, _tan);
      _dummy.scale.set(fade * 1.15, fade * 1.15, fade * 1.35);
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
