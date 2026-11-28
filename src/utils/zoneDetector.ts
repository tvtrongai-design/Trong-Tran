import { EQUIPMENT_ITEMS, TANKS } from '../data/wwtpData';

export interface ZoneDetectionOptions {
  /** Whether the raycast hit the tank cover slab / grating (even when exploded upward). */
  isCoverSlab?: boolean;
  /** Whether the raycast hit the trench grating (even when exploded upward). */
  isTrenchGrating?: boolean;
  /** Current exploded view factor (0..1) to un-shift vertical offsets if needed. */
  explodeFactor?: number;
}

export interface DetectedZoneInfo {
  label: string;
  zoneType: 'tank' | 'trench' | 'equipment' | 'control-house' | 'site';
  entityId?: string;
}

const SHORT_EQUIP_LABELS: Record<string, string> = {
  AB04: 'AB04-A/B · Máy thổi khí (Nhà ĐH)',
  FT07: 'FT07-A/B · Cột lọc áp lực (Nhà ĐH)',
  FP07A: 'FP07A-A/B · Bơm cấp lọc (Nhà ĐH)',
  ChT: 'ChT01–04 · Khu hóa chất (Nhà ĐH)',
  BH: 'BH / QH / DP · Tháp khử mùi (Nhà ĐH)',
  EP: 'EP / EM · Tủ điện PLC (Nhà ĐH)',
  FLOWTECH: 'FLOWTECH R250 · Đồng hồ lưu lượng (Mương KT)',
  PROJECT_INLET: 'Đầu vào dự án · Hố ga HG-01 (HDPE D300)',
  PROJECT_OUTLET: 'Đầu ra đi âm · Hố ga đấu nối HG-02 (Cột A)',
};

const CONTROL_HOUSE_BOUNDS = {
  xMin: -5.75,
  xMax: 2.35,
  zMin: -8.15,
  zMax: -4.1,
  yMin: -0.35,
  yMax: 3.75,
};

/**
 * Automatically identifies the engineering zone / compartment label from 3D world coordinates (x, y, z).
 * Uses exact CAD tank compartment bounds (nearest-interior tie-breaking on shared partition walls),
 * technical trench corridors, recessed FLOWTECH meter, project inlet/outlet collectors, and Control House equipment zones.
 */
export function detectZoneFromCoords(
  position: [number, number, number],
  options: ZoneDetectionOptions = {}
): DetectedZoneInfo {
  const [x, rawY, z] = position;
  const { isCoverSlab = false, isTrenchGrating = false } = options;

  // 0a. Upstream Project Wastewater Inlet (TTTM building slice, grease trap, manhole HG-01, HDPE D300)
  if (x >= -11.5 && x <= -5.78 && z >= 0.4 && z <= 3.45 && rawY >= -2.25 && rawY <= 3.1) {
    if (x <= -10.2) {
      return {
        label: 'Khối Dự án TTTM · Trục thoát nước thải đầu vào',
        zoneType: 'trench',
        entityId: 'PROJECT_INLET',
      };
    }
    if (x >= -10.1 && x <= -8.85 && z >= 2.25) {
      return {
        label: 'Bể tách mỡ cục bộ · Nhánh bếp dự án (D114)',
        zoneType: 'trench',
        entityId: 'PROJECT_INLET',
      };
    }
    if (x >= -8.9 && x <= -7.6 && z >= 1.0 && z <= 2.3) {
      return {
        label: 'Hố ga thu gom đầu vào HG-01 (Dự án TTTM)',
        zoneType: 'trench',
        entityId: 'PROJECT_INLET',
      };
    }
    return {
      label: SHORT_EQUIP_LABELS.PROJECT_INLET,
      zoneType: 'trench',
      entityId: 'PROJECT_INLET',
    };
  }

  // 0b. Underground Clean Effluent Outlet, Sampling/Connection Manhole HG-02 & Regional D600 Sewer (East side along T02 -> T03)
  if (x >= 6.6 && x <= 11.5 && z >= -4.25 && z <= 0.35 && rawY >= -2.15 && rawY <= 2.2) {
    if (x >= 9.8) {
      return {
        label: 'Hố ga & Cống thoát nước chung khu vực (BTCT D600)',
        zoneType: 'trench',
        entityId: 'PROJECT_OUTLET',
      };
    }
    if (x >= 7.85 && x <= 9.1 && z >= -3.15 && z <= -1.8) {
      return {
        label: 'Hố ga đấu nối & quan trắc đầu ra HG-02 (Cột A)',
        zoneType: 'trench',
        entityId: 'PROJECT_OUTLET',
      };
    }
    return {
      label: SHORT_EQUIP_LABELS.PROJECT_OUTLET,
      zoneType: 'trench',
      entityId: 'PROJECT_OUTLET',
    };
  }

  // 1. Recessed FLOWTECH R250 electromagnetic flow meter inside trench
  const flowtech = EQUIPMENT_ITEMS.find((e) => e.id === 'FLOWTECH');
  if (flowtech) {
    const dFlow = Math.hypot(
      x - flowtech.anchorPos[0],
      rawY - flowtech.anchorPos[1],
      z - flowtech.anchorPos[2]
    );
    if (dFlow <= 0.68 && !isCoverSlab && !isTrenchGrating) {
      return {
        label: SHORT_EQUIP_LABELS.FLOWTECH,
        zoneType: 'equipment',
        entityId: 'FLOWTECH',
      };
    }
  }

  // 2. Tank cluster footprint: X in [-5.75, +5.75], Z in [-2.35, +2.35]
  // Check exact compartment interior first, then closest compartment within wall thickness (0.26m)
  const withinTankFootprint =
    x >= -5.8 && x <= 5.8 && z >= -2.38 && z <= 2.38 && (rawY <= 0.45 || isCoverSlab);

  if (withinTankFootprint) {
    let matchedTank = TANKS.find(
      (t) => x >= t.xMin && x <= t.xMax && z >= t.zMin && z <= t.zMax
    );

    if (!matchedTank) {
      // Tie-break on partition walls by smallest distance to each tank's interior box
      let bestTank = null;
      let bestDist = Infinity;
      for (const t of TANKS) {
        const dx = x < t.xMin ? t.xMin - x : x > t.xMax ? x - t.xMax : 0;
        const dz = z < t.zMin ? t.zMin - z : z > t.zMax ? z - t.zMax : 0;
        const d = Math.hypot(dx, dz);
        if (d < bestDist) {
          bestDist = d;
          bestTank = t;
        }
      }
      if (bestTank && bestDist <= 0.3) {
        matchedTank = bestTank;
      }
    }

    if (matchedTank) {
      const suffix = isCoverSlab || rawY >= -0.22
        ? ' (Nắp bể)'
        : rawY <= -3.35
          ? ' (Đáy bể)'
          : '';
      return {
        label: `${matchedTank.code} · ${matchedTank.shortName}${suffix}`,
        zoneType: 'tank',
        entityId: matchedTank.id,
      };
    }
  }

  // 3. Technical trench corridors (Main North trench & SE feeder branch near Odor Scrubber BH)
  const inMainTrench =
    x >= -5.75 && x <= 5.8 && z >= -3.35 && z <= -2.28 && (rawY <= 0.4 || isTrenchGrating);
  if (inMainTrench) {
    return {
      label: isTrenchGrating ? 'Mương kỹ thuật (Nắp đan)' : 'Mương kỹ thuật dọc cụm bể',
      zoneType: 'trench',
      entityId: 'TRENCH',
    };
  }

  const inFeederTrench =
    x >= 0.85 && x <= 2.1 && z >= -4.35 && z <= -3.15 && (rawY <= 0.5 || isTrenchGrating);
  if (inFeederTrench) {
    return {
      label: 'Mương kỹ thuật · Cửa gom ống gần tháp BH',
      zoneType: 'trench',
      entityId: 'TRENCH',
    };
  }

  // 4. External breather vent stack along East exterior wall of Control House
  if (x >= 2.15 && x <= 2.85 && z >= -6.6 && z <= -4.0 && rawY >= -0.2 && rawY <= 4.8) {
    return {
      label: 'Ống thông hơi vách ngoài Nhà ĐH',
      zoneType: 'trench',
      entityId: 'TRENCH',
    };
  }

  // 5. Control House interior & roof
  const inControlHouse =
    x >= CONTROL_HOUSE_BOUNDS.xMin &&
    x <= CONTROL_HOUSE_BOUNDS.xMax &&
    z >= CONTROL_HOUSE_BOUNDS.zMin &&
    z <= CONTROL_HOUSE_BOUNDS.zMax &&
    rawY >= CONTROL_HOUSE_BOUNDS.yMin &&
    rawY <= CONTROL_HOUSE_BOUNDS.yMax + 0.6;

  if (inControlHouse) {
    if (rawY >= 3.35) {
      return {
        label: 'Mái Nhà điều hành',
        zoneType: 'control-house',
      };
    }

    // Nearest equipment inside Control House
    let closestId: string | undefined;
    let closestLabel = 'Nhà điều hành';
    let bestDist = Infinity;

    for (const eq of EQUIPMENT_ITEMS) {
      if (eq.id === 'TRENCH' || eq.id === 'FLOWTECH') continue;
      const d = Math.hypot(
        x - eq.anchorPos[0],
        (rawY - eq.anchorPos[1]) * 0.85,
        z - eq.anchorPos[2]
      );
      if (d < bestDist) {
        bestDist = d;
        closestId = eq.id;
        closestLabel = SHORT_EQUIP_LABELS[eq.id] ?? `${eq.code} · ${eq.name}`;
      }
    }

    if (bestDist <= 1.75 && closestId) {
      return {
        label: closestLabel,
        zoneType: 'equipment',
        entityId: closestId,
      };
    }

    return {
      label: 'Nhà điều hành (Cốt +0.000)',
      zoneType: 'control-house',
    };
  }

  // 6. Nearest equipment fallback (e.g., pipes/vents just outside house)
  let fallbackLabel = 'Khuôn viên trạm / Mặt đường';
  let fallbackId: string | undefined;
  let fallbackDist = Infinity;
  for (const eq of EQUIPMENT_ITEMS) {
    const d = Math.hypot(x - eq.anchorPos[0], rawY - eq.anchorPos[1], z - eq.anchorPos[2]);
    if (d < fallbackDist) {
      fallbackDist = d;
      fallbackId = eq.id;
      fallbackLabel = SHORT_EQUIP_LABELS[eq.id] ?? `${eq.code} · ${eq.name}`;
    }
  }

  if (fallbackDist <= 2.1) {
    return {
      label: fallbackLabel,
      zoneType: 'equipment',
      entityId: fallbackId,
    };
  }

  return {
    label: 'Khuôn viên trạm / Mặt đường',
    zoneType: 'site',
  };
}

export function detectZoneLabelFromCoords(
  position: [number, number, number],
  options: ZoneDetectionOptions = {}
): string {
  return detectZoneFromCoords(position, options).label;
}
