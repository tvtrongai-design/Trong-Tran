import * as THREE from 'three';
import {
  ApprovedSleeveItem,
  ClashIssue,
  ClashScanSummary,
  ClashScope,
  ClashTargetCategory,
} from '../types/clashes';
import { detectZoneLabelFromCoords } from '../utils/zoneDetector';
import { MaterialLibrary } from './materials';

interface ConcreteSolid {
  label: string;
  category: ClashTargetCategory;
  box: THREE.Box3;
  size: THREE.Vector3;
  center: THREE.Vector3;
  thinAxis: 'x' | 'y' | 'z' | null;
  wallThicknessM: number;
  triangles: THREE.Triangle[] | null;
}

interface SampledPipe {
  idx: number;
  systemId: string;
  label: string;
  color: string;
  radius: number;
  diameterMm: number;
  points: THREE.Vector3[];
  box: THREE.Box3;
}

export interface ClashScanSources {
  mats: MaterialLibrary;
  pipeGroups: THREE.Group[];
  concreteGroups: THREE.Group[];
  explodeGroupsToZero: THREE.Group[];
}

interface RawInterval {
  startIdx: number;
  endIdx: number;
  maxPenM: number;
  centerlineInsideSpanM: number;
  boxMin: THREE.Vector3;
  boxMax: THREE.Vector3;
}

const _closestPt = new THREE.Vector3();
const _triClosest = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _segVec = new THREE.Vector3();

function classifyPipeMaterial(
  mat: THREE.Material | THREE.Material[],
  mats: MaterialLibrary
): { systemId: string; label: string; color: string } | null {
  const m = Array.isArray(mat) ? mat[0] : mat;
  if (m === mats.pipeRaw) {
    return { systemId: 'raw', label: 'Ống nước thải thô / bùn / rửa lọc', color: '#b45309' };
  }
  if (m === mats.pipeProcess) {
    return { systemId: 'process', label: 'Ống nước công nghệ / cấp lọc', color: '#2563eb' };
  }
  if (m === mats.pipeClean) {
    return { systemId: 'clean', label: 'Ống nước sạch sau lọc Cột A', color: '#06b6d4' };
  }
  if (m === mats.pipeAir) {
    return { systemId: 'air', label: 'Ống khí nén phân phối sục khí', color: '#ec4899' };
  }
  if (m === mats.pipeInoxHotAir || m === mats.inox304) {
    return { systemId: 'inox', label: 'Ống góp khí nóng Inox 304 (AB04)', color: '#eab308' };
  }
  if (m === mats.pipeOdor) {
    return { systemId: 'odor', label: 'Ống thu gom khí mùi về tháp BH', color: '#9333ea' };
  }
  if (m === mats.pipeChem) {
    return { systemId: 'chemical', label: 'Ống châm hóa chất HDPE D25', color: '#10b981' };
  }
  if (m === mats.pipeElectrical) {
    return { systemId: 'electrical', label: 'Ống luồn cáp điện 380V', color: '#dc2626' };
  }
  return null;
}

function classifyConcreteMesh(
  mesh: THREE.Mesh,
  box: THREE.Box3,
  size: THREE.Vector3,
  center: THREE.Vector3,
  rootGroupName: string
): {
  label: string;
  category: ClashTargetCategory;
  thinAxis: 'x' | 'y' | 'z' | null;
  wallThicknessM: number;
} {
  const isExtrude = mesh.geometry.type === 'ExtrudeGeometry';
  if (isExtrude) {
    const tankCode = center.x < -3.5 ? 'T01-A' : 'T05';
    return {
      label: `Vát nghiêng phễu thu bùn BTCT (${tankCode})`,
      category: 'hopper',
      thinAxis: null,
      wallThicknessM: 0.45,
    };
  }

  let thinAxis: 'x' | 'y' | 'z' | null = null;
  let wallThicknessM = Math.min(size.x, size.y, size.z);
  if (size.y <= 0.3 && size.x > 0.6 && size.z > 0.6) {
    thinAxis = 'y';
    wallThicknessM = size.y;
  } else if (size.x <= 0.28 && size.y > 0.4 && size.z > 0.4) {
    thinAxis = 'x';
    wallThicknessM = size.x;
  } else if (size.z <= 0.28 && size.x > 0.4 && size.y > 0.4) {
    thinAxis = 'z';
    wallThicknessM = size.z;
  }

  // Control House concrete elements
  if (rootGroupName === 'ControlHouseStructure' || center.z < -4.05) {
    if (size.x <= 0.3 && size.z <= 0.3 && size.y >= 1.8) {
      return {
        label: `Cột BTCT kết cấu Nhà điều hành (${center.x.toFixed(1)}m; ${center.z.toFixed(1)}m)`,
        category: 'column',
        thinAxis: null,
        wallThicknessM: Math.min(size.x, size.z),
      };
    }
    if (center.y > 3.1 && thinAxis === 'y') {
      return {
        label: 'Sàn mái BTCT Nhà điều hành (+3,500)',
        category: 'slab',
        thinAxis: 'y',
        wallThicknessM: size.y,
      };
    }
    if (center.y < 0.05 && thinAxis === 'y' && size.x > 3.0) {
      return {
        label: 'Sàn bê tông Nhà điều hành (+0,000)',
        category: 'slab',
        thinAxis: 'y',
        wallThicknessM: size.y,
      };
    }
    if (thinAxis === 'z' && center.z < -7.5) {
      return {
        label: 'Tường Bắc BTCT Nhà điều hành',
        category: 'wall',
        thinAxis: 'z',
        wallThicknessM: size.z,
      };
    }
    if (thinAxis === 'x' && center.x < -5.2) {
      return {
        label: 'Tường Tây BTCT Nhà điều hành',
        category: 'wall',
        thinAxis: 'x',
        wallThicknessM: size.x,
      };
    }
    if (thinAxis === 'x' && center.x > 1.8) {
      return {
        label: 'Tường Đông BTCT Nhà điều hành',
        category: 'wall',
        thinAxis: 'x',
        wallThicknessM: size.x,
      };
    }
  }

  // Technical Trench concrete walls, floor & waterproof splash curbs
  if (rootGroupName === 'TechnicalTrench') {
    if (box.max.y > 0.01) {
      const curbZone = center.x < -2.0 ? 'cửa cáp điện 380V Tây-Nam' : 'cửa gom ống ướt Đông-Nam';
      return {
        label: `Gờ bê tông chắn nước (${curbZone})`,
        category: 'curb',
        thinAxis: 'y',
        wallThicknessM: size.y,
      };
    }
    if (size.y <= 0.14) {
      return {
        label: 'Bản đáy bê tông mương kỹ thuật',
        category: 'trench',
        thinAxis: 'y',
        wallThicknessM: size.y,
      };
    }
    return {
      label:
        thinAxis === 'x'
          ? 'Thành bê tông mương nhánh gom ống'
          : 'Thành bê tông mương kỹ thuật dọc',
      category: 'trench',
      thinAxis,
      wallThicknessM,
    };
  }

  // Tank Cover Slab
  if (rootGroupName === 'TankCoverSlab') {
    return {
      label: 'Sàn nắp BTCT cụm bể ngầm (+0,000)',
      category: 'slab',
      thinAxis: 'y',
      wallThicknessM: size.y,
    };
  }

  // Tank Concrete Structure
  if (rootGroupName === 'TankConcreteStructure') {
    if (thinAxis === 'y' && center.y < -3.5) {
      return {
        label: 'Bản đáy BTCT cụm bể xử lý (-3,750)',
        category: 'slab',
        thinAxis: 'y',
        wallThicknessM: size.y,
      };
    }
    if (thinAxis === 'z') {
      if (center.z < -2.0) {
        return {
          label: 'Vách BTCT phía Bắc cụm bể (Z = -2,20m)',
          category: 'wall',
          thinAxis: 'z',
          wallThicknessM: size.z,
        };
      }
      if (center.z > 2.0) {
        return {
          label: 'Vách BTCT phía Nam cụm bể (Z = +2,20m)',
          category: 'wall',
          thinAxis: 'z',
          wallThicknessM: size.z,
        };
      }
      return {
        label: 'Tường ngăn dọc giữa cụm bể (Z = 0,00m)',
        category: 'wall',
        thinAxis: 'z',
        wallThicknessM: size.z,
      };
    }
    if (thinAxis === 'x') {
      if (center.x < -5.4) {
        return { label: 'Vách BTCT phía Tây cụm bể', category: 'wall', thinAxis: 'x', wallThicknessM: size.x };
      }
      if (center.x > 5.4) {
        return { label: 'Vách BTCT phía Đông cụm bể', category: 'wall', thinAxis: 'x', wallThicknessM: size.x };
      }
      if (Math.abs(center.x - 3.4) < 0.25) {
        return { label: 'Vách ngăn BTCT T02/T04 – T03', category: 'wall', thinAxis: 'x', wallThicknessM: size.x };
      }
      if (Math.abs(center.x - 0.8) < 0.25) {
        return { label: 'Vách ngăn BTCT T04 – T05', category: 'wall', thinAxis: 'x', wallThicknessM: size.x };
      }
      if (Math.abs(center.x + 1.4) < 0.25 && center.z > 0) {
        return { label: 'Vách ngăn BTCT T05 – T06', category: 'wall', thinAxis: 'x', wallThicknessM: size.x };
      }
      if (Math.abs(center.x + 1.34) < 0.25 && center.z < 0) {
        return { label: 'Vách ngăn BTCT T07B – T02', category: 'wall', thinAxis: 'x', wallThicknessM: size.x };
      }
      if (Math.abs(center.x + 2.48) < 0.25) {
        return { label: 'Vách ngăn BTCT T07A – T07B', category: 'wall', thinAxis: 'x', wallThicknessM: size.x };
      }
      if (Math.abs(center.x + 3.6) < 0.25) {
        return {
          label: center.z > 0 ? 'Vách ngăn BTCT T01-A – T06' : 'Vách ngăn BTCT T01-B – T07A',
          category: 'wall',
          thinAxis: 'x',
          wallThicknessM: size.x,
        };
      }
    }
  }

  // Inlet / Outlet concrete chambers (HG-01, Bể tách mỡ, HG-02, Hố đấu nối D600)
  const zone = detectZoneLabelFromCoords([center.x, center.y, center.z]);
  return {
    label: `Vách BTCT (${zone})`,
    category: thinAxis === 'y' ? 'slab' : 'wall',
    thinAxis,
    wallThicknessM,
  };
}

function extractWorldTriangles(mesh: THREE.Mesh): THREE.Triangle[] {
  const geo = mesh.geometry;
  const posAttr = geo.getAttribute('position');
  if (!posAttr) return [];
  const index = geo.getIndex();
  const tris: THREE.Triangle[] = [];
  const matWorld = mesh.matrixWorld;

  const pushTri = (i0: number, i1: number, i2: number) => {
    const a = new THREE.Vector3().fromBufferAttribute(posAttr, i0).applyMatrix4(matWorld);
    const b = new THREE.Vector3().fromBufferAttribute(posAttr, i1).applyMatrix4(matWorld);
    const c = new THREE.Vector3().fromBufferAttribute(posAttr, i2).applyMatrix4(matWorld);
    tris.push(new THREE.Triangle(a, b, c));
  };

  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      pushTri(index.getX(i), index.getX(i + 1), index.getX(i + 2));
    }
  } else {
    for (let i = 0; i < posAttr.count; i += 3) {
      pushTri(i, i + 1, i + 2);
    }
  }
  return tris;
}

function distancePointToSolid(pt: THREE.Vector3, solid: ConcreteSolid): number {
  if (solid.triangles) {
    let minSq = Infinity;
    for (let i = 0; i < solid.triangles.length; i++) {
      solid.triangles[i].closestPointToPoint(pt, _triClosest);
      const dSq = pt.distanceToSquared(_triClosest);
      if (dSq < minSq) minSq = dSq;
    }
    return Math.sqrt(minSq);
  }
  solid.box.clampPoint(pt, _closestPt);
  return pt.distanceTo(_closestPt);
}

/**
 * Checks if a coordinate falls inside the designated recessed grated indoor pipe trench
 * in the Control House floor (Z = -4.96..-4.60, X = -0.92..+1.82, Y = -0.26..+0.02).
 */
function isInsideIndoorFloorChannel(x: number, y: number, z: number): boolean {
  return x >= -0.92 && x <= 1.82 && z >= -4.98 && z <= -4.56 && y >= -0.26 && y <= 0.03;
}

/**
 * Classifies whether a clash coordinate lies inside the buried concrete tank footprint
 * (already cast with wall sleeves) or outside in the exterior trench / control house / yard.
 */
function classifyClashScope(pos: [number, number, number]): ClashScope {
  const [x, y, z] = pos;
  const inBuriedTank = x >= -5.65 && x <= 5.65 && z >= -2.35 && z <= 2.35 && y <= 0.05;
  return inBuriedTank ? 'in-tank' : 'exterior';
}

/**
 * Exact 3D BIM Clash Detection between Process Piping (TubeGeometry runs)
 * and Reinforced Concrete Structures (walls, slabs, columns, trench, hoppers),
 * plus Pipe-to-Pipe hard interference checks.
 *
 * Engineered wall/slab/trench/manhole penetrations where cast-in-place waterproof
 * sleeves (Ống chờ xuyên vách Sleeve) were installed during tank concreting are
 * classified as Approved Sleeves (Hợp lệ - Đạt) rather than collision errors.
 */
export function runPipeConcreteClashDetection(
  sources: ClashScanSources,
  toleranceMm = 0
): ClashScanSummary {
  const tStart = performance.now();
  const toleranceM = Math.max(0, toleranceMm) / 1000;

  // Temporarily neutralize any explode Y-offsets so collision scan always evaluates true as-built geometry
  const savedY = sources.explodeGroupsToZero.map((g) => g.position.y);
  sources.explodeGroupsToZero.forEach((g) => {
    g.position.y = 0;
    g.updateMatrixWorld(true);
  });

  const concreteMatSet = new Set<THREE.Material>([
    sources.mats.concreteWall,
    sources.mats.concreteFrontWall,
    sources.mats.concreteFloor,
    sources.mats.concreteSlabTop,
    sources.mats.concreteHouseWall,
    sources.mats.trenchConcrete,
  ]);

  const concreteSolids: ConcreteSolid[] = [];
  const pipes: SampledPipe[] = [];

  try {
    // 1. Collect all Reinforced Concrete structural solids
    sources.concreteGroups.forEach((rootGroup) => {
      rootGroup.updateMatrixWorld(true);
      rootGroup.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (!mat || !concreteMatSet.has(mat)) return;

        const box = new THREE.Box3().setFromObject(mesh);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        if (size.x < 0.05 || size.y < 0.05 || size.z < 0.05) return;
        // Skip small pipe cradle blocks inside inlet/outlet runs (pipe supports)
        if (
          (rootGroup.name.includes('Inlet') || rootGroup.name.includes('Outlet')) &&
          size.x <= 0.35 &&
          size.y <= 0.32 &&
          size.z <= 0.65
        ) {
          return;
        }

        const meta = classifyConcreteMesh(mesh, box, size, center, rootGroup.name);
        const triangles = mesh.geometry.type === 'ExtrudeGeometry' ? extractWorldTriangles(mesh) : null;

        concreteSolids.push({
          label: meta.label,
          category: meta.category,
          box,
          size,
          center,
          thinAxis: meta.thinAxis,
          wallThicknessM: meta.wallThicknessM,
          triangles,
        });
      });
    });

    // 2. Collect and sample all Process Pipes (TubeGeometry)
    sources.pipeGroups.forEach((rootGroup) => {
      rootGroup.updateMatrixWorld(true);
      rootGroup.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry.type !== 'TubeGeometry') return;
        const info = classifyPipeMaterial(mesh.material, sources.mats);
        if (!info) return;

        const tubeGeo = mesh.geometry as THREE.TubeGeometry;
        const params = tubeGeo.parameters;
        if (!params || !params.path || !params.radius) return;

        const curve = params.path;
        const radius = params.radius;
        const arcLen = curve.getLength();
        const sampleCount = THREE.MathUtils.clamp(Math.ceil(arcLen / 0.025), 8, 260);
        const rawPts = curve.getSpacedPoints(sampleCount);
        const worldPts = rawPts.map((p) => p.clone().applyMatrix4(mesh.matrixWorld));

        const box = new THREE.Box3();
        worldPts.forEach((p) => box.expandByPoint(p));
        box.expandByScalar(radius + 0.01);

        pipes.push({
          idx: pipes.length,
          systemId: info.systemId,
          label: info.label,
          color: info.color,
          radius,
          diameterMm: Math.round(radius * 2 * 1000),
          points: worldPts,
          box,
        });
      });
    });
  } finally {
    sources.explodeGroupsToZero.forEach((g, idx) => {
      g.position.y = savedY[idx];
      g.updateMatrixWorld(true);
    });
  }

  const rawClashes: Omit<ClashIssue, 'id' | 'index'>[] = [];
  const rawSleeves: Omit<ApprovedSleeveItem, 'id' | 'index'>[] = [];
  const expandedPipeBox = new THREE.Box3();

  // 3. Pipe vs. Concrete Clash & Sleeve Analysis
  for (let pi = 0; pi < pipes.length; pi++) {
    const pipe = pipes[pi];
    expandedPipeBox.copy(pipe.box).expandByScalar(toleranceM);

    for (let ci = 0; ci < concreteSolids.length; ci++) {
      const solid = concreteSolids[ci];
      if (!expandedPipeBox.intersectsBox(solid.box)) continue;

      const hitThreshold = pipe.radius + toleranceM - 0.002;
      const intervals: RawInterval[] = [];
      let current: RawInterval | null = null;
      let prevPtInside = false;

      for (let k = 0; k < pipe.points.length; k++) {
        const pt = pipe.points[k];
        if (
          pt.x < solid.box.min.x - hitThreshold ||
          pt.x > solid.box.max.x + hitThreshold ||
          pt.y < solid.box.min.y - hitThreshold ||
          pt.y > solid.box.max.y + hitThreshold ||
          pt.z < solid.box.min.z - hitThreshold ||
          pt.z > solid.box.max.z + hitThreshold
        ) {
          if (current) {
            intervals.push(current);
            current = null;
          }
          prevPtInside = false;
          continue;
        }

        const dist = distancePointToSolid(pt, solid);
        const centerlineInside = dist <= 0.004;

        if (dist < hitThreshold) {
          const pen = pipe.radius + toleranceM - dist;
          if (!current) {
            current = {
              startIdx: k,
              endIdx: k,
              maxPenM: pen,
              centerlineInsideSpanM: 0,
              boxMin: new THREE.Vector3(pt.x - pipe.radius, pt.y - pipe.radius, pt.z - pipe.radius),
              boxMax: new THREE.Vector3(pt.x + pipe.radius, pt.y + pipe.radius, pt.z + pipe.radius),
            };
          } else {
            current.endIdx = k;
            if (pen > current.maxPenM) current.maxPenM = pen;
            if (centerlineInside && prevPtInside && k > 0) {
              current.centerlineInsideSpanM += pt.distanceTo(pipe.points[k - 1]);
            }
            current.boxMin.x = Math.min(current.boxMin.x, pt.x - pipe.radius);
            current.boxMin.y = Math.min(current.boxMin.y, pt.y - pipe.radius);
            current.boxMin.z = Math.min(current.boxMin.z, pt.z - pipe.radius);
            current.boxMax.x = Math.max(current.boxMax.x, pt.x + pipe.radius);
            current.boxMax.y = Math.max(current.boxMax.y, pt.y + pipe.radius);
            current.boxMax.z = Math.max(current.boxMax.z, pt.z + pipe.radius);
          }
        } else if (current) {
          intervals.push(current);
          current = null;
        }
        prevPtInside = centerlineInside;
      }
      if (current) intervals.push(current);

      for (let iv = 0; iv < intervals.length; iv++) {
        const interval = intervals[iv];
        const maxPenMm = Math.round(interval.maxPenM * 1000);
        if (toleranceMm === 0 && maxPenMm < 5) continue;

        const centerlineSpanMm = Math.round(interval.centerlineInsideSpanM * 1000);
        const midX = (interval.boxMin.x + interval.boxMax.x) * 0.5;
        const midY = (interval.boxMin.y + interval.boxMax.y) * 0.5;
        const midZ = (interval.boxMin.z + interval.boxMax.z) * 0.5;
        const pos: [number, number, number] = [
          Number(midX.toFixed(3)),
          Number(midY.toFixed(3)),
          Number(midZ.toFixed(3)),
        ];
        const bMin: [number, number, number] = [
          Number(interval.boxMin.x.toFixed(3)),
          Number(interval.boxMin.y.toFixed(3)),
          Number(interval.boxMin.z.toFixed(3)),
        ];
        const bMax: [number, number, number] = [
          Number(interval.boxMax.x.toFixed(3)),
          Number(interval.boxMax.y.toFixed(3)),
          Number(interval.boxMax.z.toFixed(3)),
        ];

        // Average pipe travel direction across the penetration interval
        const pFirst = pipe.points[Math.max(0, interval.startIdx - 1)];
        const pLast = pipe.points[Math.min(pipe.points.length - 1, interval.endIdx + 1)];
        _tmpDir.subVectors(pLast, pFirst);
        const dirLen = _tmpDir.length();
        if (dirLen > 0.001) _tmpDir.divideScalar(dirLen);
        else _tmpDir.set(0, 1, 0);

        const wallThickMm = Math.round(solid.wallThicknessM * 1000);
        const normalAlignment =
          solid.thinAxis === 'x'
            ? Math.abs(_tmpDir.x)
            : solid.thinAxis === 'y'
              ? Math.abs(_tmpDir.y)
              : solid.thinAxis === 'z'
                ? Math.abs(_tmpDir.z)
                : 0;

        const isFoundationSlab = solid.category === 'slab' && solid.center.y < -3.5;
        const isHouseFloor =
          solid.category === 'slab' &&
          solid.label.includes('Sàn bê tông Nhà điều hành');

        // Pipes routed inside the designated recessed grated indoor floor channel are valid
        if (isHouseFloor && isInsideIndoorFloorChannel(midX, midY, midZ)) {
          rawSleeves.push({
            pipeLabel: `${pipe.label} (D${pipe.diameterMm})`,
            pipeSystemId: pipe.systemId,
            pipeColor: pipe.color,
            pipeDiameterMm: pipe.diameterMm,
            targetLabel: 'Rãnh ống âm sàn có nắp grating (Nhà điều hành)',
            wallThicknessMm: wallThickMm,
            zoneLabel: detectZoneLabelFromCoords(pos),
            position: pos,
            boxMin: bMin,
            boxMax: bMax,
            statusNote: 'Đi gọn trong rãnh kỹ thuật âm sàn có nắp grating — Hợp lệ (Đạt).',
          });
          continue;
        }

        // Case 1: Load-bearing RC Column, Foundation Slab, or Sloped Sludge Hopper -> ALWAYS HARD CLASH
        if (solid.category === 'column') {
          rawClashes.push({
            type: 'pipe-concrete',
            scope: classifyClashScope(pos),
            severity: 'error',
            pipeLabel: `${pipe.label} (D${pipe.diameterMm})`,
            pipeSystemId: pipe.systemId,
            pipeColor: pipe.color,
            pipeDiameterMm: pipe.diameterMm,
            targetLabel: solid.label,
            targetCategory: 'column',
            zoneLabel: detectZoneLabelFromCoords(pos),
            position: pos,
            boxMin: bMin,
            boxMax: bMax,
            penetrationDepthMm: maxPenMm,
            spanLengthMm: Math.max(centerlineSpanMm, maxPenMm),
            reason: `Tuyến ống đâm xuyên trực tiếp vào cột BTCT chịu lực (lấn sâu ${maxPenMm} mm).`,
            recommendation:
              'Cấm đặt sleeve hoặc khoan cắt cột kết cấu — phải đi vòng né cột bằng cút 90°.',
          });
          continue;
        }

        if (solid.category === 'hopper' || isFoundationSlab) {
          rawClashes.push({
            type: 'pipe-concrete',
            scope: classifyClashScope(pos),
            severity: 'error',
            pipeLabel: `${pipe.label} (D${pipe.diameterMm})`,
            pipeSystemId: pipe.systemId,
            pipeColor: pipe.color,
            pipeDiameterMm: pipe.diameterMm,
            targetLabel: solid.label,
            targetCategory: solid.category,
            zoneLabel: detectZoneLabelFromCoords(pos),
            position: pos,
            boxMin: bMin,
            boxMax: bMax,
            penetrationDepthMm: maxPenMm,
            spanLengthMm: Math.max(centerlineSpanMm, maxPenMm),
            reason: `Đường ống ngậm sâu vào bê tông bản đáy / vát phễu thu bùn (${maxPenMm} mm).`,
            recommendation:
              'Nâng cao độ tuyến ống lên tối thiểu +80 mm so với mặt đáy BTCT để tránh cấn kết cấu.',
          });
          continue;
        }

        // Case 2: Concrete Walls, Cover Slab, Trench Walls, Splash Curbs & Entry Portals
        // Check whether this is a valid cast-in-place sleeve penetration (crossing through the wall thickness)
        // vs. an INVALID longitudinal embedment (pipe running lengthwise inside concrete > wallThick + 180mm)
        const maxAllowedSleeveSpanMm = Math.max(wallThickMm + 180, 360);
        const isLongitudinalEmbed =
          centerlineSpanMm > maxAllowedSleeveSpanMm ||
          (normalAlignment < 0.32 && centerlineSpanMm > wallThickMm + 120);

        if (isLongitudinalEmbed) {
          rawClashes.push({
            type: 'pipe-concrete',
            scope: classifyClashScope(pos),
            severity: 'error',
            pipeLabel: `${pipe.label} (D${pipe.diameterMm})`,
            pipeSystemId: pipe.systemId,
            pipeColor: pipe.color,
            pipeDiameterMm: pipe.diameterMm,
            targetLabel: solid.label,
            targetCategory: solid.category,
            zoneLabel: detectZoneLabelFromCoords(pos),
            position: pos,
            boxMin: bMin,
            boxMax: bMax,
            penetrationDepthMm: maxPenMm,
            spanLengthMm: centerlineSpanMm,
            reason: `Ống chạy dọc ngậm bên trong thân ${solid.label.toLowerCase()} (dài ${centerlineSpanMm} mm >> bề dày vách ${wallThickMm} mm) — không thể đặt ống chờ sleeve.`,
            recommendation:
              'Dịch tim ống tách khỏi thân tường/sàn BTCT (tối thiểu ≥ 80 mm thông thủy) hoặc đưa về lòng mương kỹ thuật.',
          });
        } else {
          // Valid cast-in-place waterproof wall/slab sleeve placed during concreting!
          rawSleeves.push({
            pipeLabel: `${pipe.label} (D${pipe.diameterMm})`,
            pipeSystemId: pipe.systemId,
            pipeColor: pipe.color,
            pipeDiameterMm: pipe.diameterMm,
            targetLabel: solid.label,
            wallThicknessMm: wallThickMm,
            zoneLabel: detectZoneLabelFromCoords(pos),
            position: pos,
            boxMin: bMin,
            boxMax: bMax,
            statusNote: `Đã đặt ống chờ Sleeve chống thấm xuyên ${solid.label.toLowerCase()} (dày ${wallThickMm} mm) khi đổ BTCT — Hợp lệ.`,
          });
        }
      }
    }
  }

  // 4. Pipe-to-Pipe Hard Interference Analysis
  for (let i = 0; i < pipes.length; i++) {
    const pA = pipes[i];
    expandedPipeBox.copy(pA.box).expandByScalar(toleranceM);

    for (let j = i + 1; j < pipes.length; j++) {
      const pB = pipes[j];
      if (!expandedPipeBox.intersectsBox(pB.box)) continue;

      const minAllowed = pA.radius + pB.radius + toleranceM;
      const hitLimit = minAllowed - 0.005;
      if (hitLimit <= 0) continue;

      let bestPenM = 0;
      let hitCount = 0;
      const hitMin = new THREE.Vector3(Infinity, Infinity, Infinity);
      const hitMax = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
      const aStart = pA.points[0];
      const aEnd = pA.points[pA.points.length - 1];
      const bStart = pB.points[0];
      const bEnd = pB.points[pB.points.length - 1];

      for (let ia = 0; ia < pA.points.length; ia++) {
        const ptA = pA.points[ia];
        if (
          ptA.x < pB.box.min.x - minAllowed ||
          ptA.x > pB.box.max.x + minAllowed ||
          ptA.y < pB.box.min.y - minAllowed ||
          ptA.y > pB.box.max.y + minAllowed ||
          ptA.z < pB.box.min.z - minAllowed ||
          ptA.z > pB.box.max.z + minAllowed
        ) {
          continue;
        }
        for (let ib = 0; ib < pB.points.length; ib++) {
          const ptB = pB.points[ib];
          const dist = ptA.distanceTo(ptB);
          if (dist < hitLimit) {
            const sameSystem = pA.systemId === pB.systemId;
            if (sameSystem) {
              const nearEndpoint =
                ptA.distanceTo(aStart) < 0.16 ||
                ptA.distanceTo(aEnd) < 0.16 ||
                ptB.distanceTo(bStart) < 0.16 ||
                ptB.distanceTo(bEnd) < 0.16;
              if (nearEndpoint) continue;
            }
            if (
              (pA.systemId === 'inox' && pB.systemId === 'air') ||
              (pA.systemId === 'air' && pB.systemId === 'inox')
            ) {
              const nearJoint =
                ptA.distanceTo(aStart) < 0.14 ||
                ptA.distanceTo(aEnd) < 0.14 ||
                ptB.distanceTo(bStart) < 0.14 ||
                ptB.distanceTo(bEnd) < 0.14;
              if (nearJoint) continue;
            }

            const pen = minAllowed - dist;
            if (pen > bestPenM) bestPenM = pen;
            hitCount++;
            _segVec.addVectors(ptA, ptB).multiplyScalar(0.5);
            const rMax = Math.max(pA.radius, pB.radius);
            hitMin.x = Math.min(hitMin.x, _segVec.x - rMax);
            hitMin.y = Math.min(hitMin.y, _segVec.y - rMax);
            hitMin.z = Math.min(hitMin.z, _segVec.z - rMax);
            hitMax.x = Math.max(hitMax.x, _segVec.x + rMax);
            hitMax.y = Math.max(hitMax.y, _segVec.y + rMax);
            hitMax.z = Math.max(hitMax.z, _segVec.z + rMax);
          }
        }
      }

      if (hitCount > 0 && bestPenM >= 0.005) {
        const penMm = Math.round(bestPenM * 1000);
        const midX = (hitMin.x + hitMax.x) * 0.5;
        const midY = (hitMin.y + hitMax.y) * 0.5;
        const midZ = (hitMin.z + hitMax.z) * 0.5;
        const pos: [number, number, number] = [
          Number(midX.toFixed(3)),
          Number(midY.toFixed(3)),
          Number(midZ.toFixed(3)),
        ];
        const spanMm = Math.round(hitMin.distanceTo(hitMax) * 1000);

        rawClashes.push({
          type: 'pipe-pipe',
          scope: classifyClashScope(pos),
          severity: 'error',
          pipeLabel: `${pA.label} (D${pA.diameterMm})`,
          pipeSystemId: pA.systemId,
          pipeColor: pA.color,
          pipeDiameterMm: pA.diameterMm,
          targetLabel: `${pB.label} (D${pB.diameterMm})`,
          targetCategory: 'pipe',
          zoneLabel: detectZoneLabelFromCoords(pos),
          position: pos,
          boxMin: [
            Number(hitMin.x.toFixed(3)),
            Number(hitMin.y.toFixed(3)),
            Number(hitMin.z.toFixed(3)),
          ],
          boxMax: [
            Number(hitMax.x.toFixed(3)),
            Number(hitMax.y.toFixed(3)),
            Number(hitMax.z.toFixed(3)),
          ],
          penetrationDepthMm: penMm,
          spanLengthMm: spanMm,
          reason: `Hai tuyến ống công nghệ giao cắt cứng / không đủ khoảng hở (lấn ${penMm} mm).`,
          recommendation:
            'Tách cao độ bằng cút vượt tránh ống (offset tối thiểu ≥ 80 mm) để đảm bảo lắp đặt và bảo trì.',
        });
      }
    }
  }

  // 5. Deduplicate nearby clashes (< 0.16m apart)
  const dedupedClashes: Omit<ClashIssue, 'id' | 'index'>[] = [];
  for (const item of rawClashes) {
    const dup = dedupedClashes.find((existing) => {
      if (existing.type !== item.type) return false;
      if (existing.pipeSystemId !== item.pipeSystemId) return false;
      if (existing.targetLabel !== item.targetLabel) return false;
      return (
        Math.hypot(
          existing.position[0] - item.position[0],
          existing.position[1] - item.position[1],
          existing.position[2] - item.position[2]
        ) < 0.16
      );
    });
    if (dup) {
      dup.penetrationDepthMm = Math.max(dup.penetrationDepthMm, item.penetrationDepthMm);
      dup.spanLengthMm = Math.max(dup.spanLengthMm, item.spanLengthMm);
    } else {
      dedupedClashes.push(item);
    }
  }

  // Deduplicate nearby sleeves (< 0.14m apart)
  const dedupedSleeves: Omit<ApprovedSleeveItem, 'id' | 'index'>[] = [];
  for (const item of rawSleeves) {
    const dup = dedupedSleeves.find((existing) => {
      if (existing.pipeSystemId !== item.pipeSystemId) return false;
      if (existing.targetLabel !== item.targetLabel) return false;
      return (
        Math.hypot(
          existing.position[0] - item.position[0],
          existing.position[1] - item.position[1],
          existing.position[2] - item.position[2]
        ) < 0.14
      );
    });
    if (!dup) dedupedSleeves.push(item);
  }

  // Sort clashes: exterior first, then pipe-concrete, then deepest penetration
  dedupedClashes.sort((a, b) => {
    if (a.scope !== b.scope) return a.scope === 'exterior' ? -1 : 1;
    if (a.type !== b.type) return a.type === 'pipe-concrete' ? -1 : 1;
    return b.penetrationDepthMm - a.penetrationDepthMm;
  });

  const issues: ClashIssue[] = dedupedClashes.map((item, idx) => ({
    ...item,
    index: idx + 1,
    id: `CL-${String(idx + 1).padStart(2, '0')}`,
  }));

  const approvedSleeves: ApprovedSleeveItem[] = dedupedSleeves.map((item, idx) => ({
    ...item,
    index: idx + 1,
    id: `SL-${String(idx + 1).padStart(2, '0')}`,
  }));

  const exteriorClashCount = issues.filter((i) => i.scope === 'exterior').length;
  const inTankClashCount = issues.filter((i) => i.scope === 'in-tank').length;
  const pipeConcreteClashCount = issues.filter((i) => i.type === 'pipe-concrete').length;
  const pipeToPipeCount = issues.filter((i) => i.type === 'pipe-pipe').length;

  return {
    scannedAt: Date.now(),
    durationMs: Math.max(1, Math.round(performance.now() - tStart)),
    toleranceMm,
    pipeCount: pipes.length,
    concreteCount: concreteSolids.length,
    hardClashCount: issues.length,
    exteriorClashCount,
    inTankClashCount,
    pipeConcreteClashCount,
    pipeToPipeCount,
    approvedSleeveCount: approvedSleeves.length,
    issues,
    approvedSleeves,
  };
}
