export type MeasureUnit = 'm' | 'mm';

export interface MeasurementPoint {
  position: [number, number, number];
  zoneLabel: string;
}

export interface DistanceMeasurement {
  id: string;
  index: number;
  p1: MeasurementPoint;
  p2: MeasurementPoint;
  distanceM: number;
  horizDistM: number;
  dxM: number;
  dyM: number;
  dzM: number;
  createdAt: string;
}

export const MEASUREMENTS_STORAGE_KEY = 'htxlnt_mmqn1025_measurements_v1';

export function computeMeasurementMetrics(
  p1: [number, number, number],
  p2: [number, number, number]
): {
  distanceM: number;
  horizDistM: number;
  dxM: number;
  dyM: number;
  dzM: number;
} {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const dz = p2[2] - p1[2];
  const distanceM = Math.hypot(dx, dy, dz);
  const horizDistM = Math.hypot(dx, dz);
  return {
    distanceM: Number(distanceM.toFixed(4)),
    horizDistM: Number(horizDistM.toFixed(4)),
    dxM: Number(Math.abs(dx).toFixed(4)),
    dyM: Number(dy.toFixed(4)),
    dzM: Number(Math.abs(dz).toFixed(4)),
  };
}

export function formatDistanceValue(meters: number, unit: MeasureUnit): string {
  if (unit === 'mm') {
    const mm = Math.round(meters * 1000);
    return `${mm.toLocaleString('vi-VN')} mm`;
  }
  return `${meters.toFixed(3).replace('.', ',')} m`;
}

export function formatSignedElevationDelta(dy: number, unit: MeasureUnit): string {
  const sign = dy > 0.0005 ? '+' : dy < -0.0005 ? '-' : '';
  const absVal = Math.abs(dy);
  if (unit === 'mm') {
    return `${sign}${Math.round(absVal * 1000).toLocaleString('vi-VN')} mm`;
  }
  return `${sign}${absVal.toFixed(3).replace('.', ',')} m`;
}

export function loadSavedMeasurements(): DistanceMeasurement[] {
  try {
    const raw = window.localStorage.getItem(MEASUREMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveMeasurements(list: DistanceMeasurement[]): void {
  try {
    window.localStorage.setItem(MEASUREMENTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildMeasurementsCsv(list: DistanceMeasurement[]): string {
  const headers = [
    'Mã phép đo',
    'Khu vực điểm A',
    'X_A (m)',
    'Cốt Y_A (m)',
    'Z_A (m)',
    'Khu vực điểm B',
    'X_B (m)',
    'Cốt Y_B (m)',
    'Z_B (m)',
    'Khoảng cách 3D (m)',
    'Khoảng cách 3D (mm)',
    'Khoảng cách mặt bằng ΔXZ (m)',
    'Khoảng cách mặt bằng ΔXZ (mm)',
    'Chênh cao ΔY (m)',
    'Chênh cao ΔY (mm)',
    'ΔX (m)',
    'ΔZ (m)',
    'Thời gian đo',
  ];

  const rows = list.map((m) => [
    `M${m.index}`,
    m.p1.zoneLabel,
    m.p1.position[0].toFixed(3),
    m.p1.position[1].toFixed(3),
    m.p1.position[2].toFixed(3),
    m.p2.zoneLabel,
    m.p2.position[0].toFixed(3),
    m.p2.position[1].toFixed(3),
    m.p2.position[2].toFixed(3),
    m.distanceM.toFixed(3),
    Math.round(m.distanceM * 1000),
    m.horizDistM.toFixed(3),
    Math.round(m.horizDistM * 1000),
    m.dyM.toFixed(3),
    Math.round(m.dyM * 1000),
    m.dxM.toFixed(3),
    m.dzM.toFixed(3),
    m.createdAt,
  ]);

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];

  // UTF-8 BOM so Excel displays Vietnamese zone names cleanly
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildMeasurementsJson(
  list: DistanceMeasurement[],
  meta: { project: string; item: string; drawingCode: string }
): string {
  const payload = {
    project: meta.project,
    item: meta.item,
    drawingCode: meta.drawingCode,
    exportedAt: new Date().toISOString(),
    total: list.length,
    measurements: list.map((m) => ({
      code: `M${m.index}`,
      id: m.id,
      distanceM: Number(m.distanceM.toFixed(3)),
      distanceMm: Math.round(m.distanceM * 1000),
      horizDistM: Number(m.horizDistM.toFixed(3)),
      horizDistMm: Math.round(m.horizDistM * 1000),
      dxM: Number(m.dxM.toFixed(3)),
      dyM: Number(m.dyM.toFixed(3)),
      dyMm: Math.round(m.dyM * 1000),
      dzM: Number(m.dzM.toFixed(3)),
      pointA: m.p1,
      pointB: m.p2,
      createdAt: m.createdAt,
    })),
  };
  return JSON.stringify(payload, null, 2);
}
