export type ClashSeverity = 'error' | 'warning';

export type ClashType = 'pipe-concrete' | 'pipe-pipe';

export type ClashScope = 'exterior' | 'in-tank';

export type ClashTargetCategory =
  | 'column'
  | 'slab'
  | 'wall'
  | 'curb'
  | 'trench'
  | 'hopper'
  | 'pipe';

export interface ClashIssue {
  id: string;
  index: number;
  type: ClashType;
  scope: ClashScope;
  severity: ClashSeverity;
  pipeLabel: string;
  pipeSystemId: string;
  pipeColor: string;
  pipeDiameterMm: number;
  targetLabel: string;
  targetCategory: ClashTargetCategory;
  zoneLabel: string;
  position: [number, number, number];
  boxMin: [number, number, number];
  boxMax: [number, number, number];
  penetrationDepthMm: number;
  spanLengthMm: number;
  reason: string;
  recommendation: string;
}

export interface ApprovedSleeveItem {
  id: string;
  index: number;
  pipeLabel: string;
  pipeSystemId: string;
  pipeColor: string;
  pipeDiameterMm: number;
  targetLabel: string;
  wallThicknessMm: number;
  zoneLabel: string;
  position: [number, number, number];
  boxMin: [number, number, number];
  boxMax: [number, number, number];
  statusNote: string;
}

export interface ClashScanSummary {
  scannedAt: number;
  durationMs: number;
  toleranceMm: number;
  pipeCount: number;
  concreteCount: number;
  hardClashCount: number;
  exteriorClashCount: number;
  inTankClashCount: number;
  pipeConcreteClashCount: number;
  pipeToPipeCount: number;
  approvedSleeveCount: number;
  issues: ClashIssue[];
  approvedSleeves: ApprovedSleeveItem[];
}

export interface ProjectedClash {
  id: string;
  index: number;
  kind: 'clash' | 'sleeve';
  severity: ClashSeverity;
  x: number;
  y: number;
  visible: boolean;
}

export function buildClashesCsv(summary: ClashScanSummary): string {
  const headers = [
    'Ma_Diem',
    'Pham_Vi',
    'Trang_Thai',
    'Phan_Loai',
    'Tuyen_Ong',
    'Duong_Kinh_mm',
    'Doi_Tuong_Lien_Quan',
    'Khu_Vuc',
    'X_m',
    'Y_m',
    'Z_m',
    'Do_Giao_Cat_mm',
    'Chieu_Dai_Ngam_hoac_Day_Vach_mm',
    'Danh_Gia_Ky_Thuat',
    'Khuyen_Nghi_Xu_Ly',
  ];

  const escape = (val: string | number) => {
    const s = String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const clashRows = summary.issues.map((c) =>
    [
      c.id,
      c.scope === 'exterior' ? 'Ngoai be ngam (Chua thi cong)' : 'Trong be ngam (Da co ong cho)',
      'VA CHAM KHONG HOP LE (DO)',
      c.type === 'pipe-pipe' ? 'Ong - Ong' : 'Ong - Be tong',
      c.pipeLabel,
      c.pipeDiameterMm,
      c.targetLabel,
      c.zoneLabel,
      c.position[0].toFixed(3),
      c.position[1].toFixed(3),
      c.position[2].toFixed(3),
      c.penetrationDepthMm,
      c.spanLengthMm,
      c.reason,
      c.recommendation,
    ]
      .map(escape)
      .join(',')
  );

  const sleeveRows = summary.approvedSleeves.map((s) =>
    [
      s.id,
      'Ong cho xuyen vach / san BTCT',
      'DA DAT SLEEVE KHI DO BTCT (HOP LE - DAT)',
      'Ong cho xuyen vach BTCT',
      s.pipeLabel,
      s.pipeDiameterMm,
      s.targetLabel,
      s.zoneLabel,
      s.position[0].toFixed(3),
      s.position[1].toFixed(3),
      s.position[2].toFixed(3),
      0,
      s.wallThicknessMm,
      s.statusNote,
      'Khong tinh la va cham — da dat ong cho chong tham (Waterstop Sleeve) khi do be tong.',
    ]
      .map(escape)
      .join(',')
  );

  return '\uFEFF' + [headers.join(','), ...clashRows, ...sleeveRows].join('\n');
}
