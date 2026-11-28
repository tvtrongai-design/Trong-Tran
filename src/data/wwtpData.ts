export type ThemeMode = 'light-bim' | 'dark-studio';
export type ConcreteMode = 'xray' | 'cutaway' | 'solid';
export type EntityCategory = 'tank' | 'equipment' | 'infrastructure';

export interface TankSpec {
  id: string;
  code: string;
  name: string;
  shortName: string;
  stageOrder: number;
  // Interior coordinates in meters (1 unit = 1m)
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  lengthMm: number;
  widthMm: number;
  wlM: number; // Working water level from tank floor (-3.750)
  volumeM3: number;
  hrtLabel: string;
  waterColor: number;
  waterOpacity: number;
  hasHopper?: 'T01A' | 'T05';
  hasMBBR?: boolean;
  mbbrRatio?: number;
  diffuserCount?: number;
  summary: string;
  equipmentList: string[];
  hydraulicsNote: string;
  isUpdated1211?: boolean;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export interface EquipmentSpec {
  id: string;
  code: string;
  name: string;
  category: EntityCategory;
  location: string;
  quantity: string;
  powerKw: string;
  specs: string;
  summary: string;
  anchorPos: [number, number, number];
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export interface CameraPreset {
  id: string;
  label: string;
  cadRef: string;
  description: string;
  position: [number, number, number];
  target: [number, number, number];
  recommendedConcrete?: ConcreteMode;
}

export interface WaterQualityRow {
  parameter: string;
  unit: string;
  inlet: string;
  afterT01: string;
  afterT02: string;
  afterT03: string;
  afterT04: string;
  afterT05FT07: string;
  afterT07B: string;
  qcvnLimit: string;
  inletVal: number;
  outletVal: number;
  limitVal: number;
}

export interface PowerItem {
  stt: number;
  name: string;
  code: string;
  runningQty: number;
  powerKw: number;
  hoursPerDay: number;
  kwhPerDay: number;
}

export interface ChemicalItem {
  stt: number;
  name: string;
  tankCode: string;
  dosageKgM3: number;
  kgPerDay: number;
  unitPriceVnd: number;
  costPerDayVnd: number;
  color: string;
}

export type PipeCategoryId =
  | 'raw'
  | 'process'
  | 'clean'
  | 'air'
  | 'inox'
  | 'odor'
  | 'chemical'
  | 'electrical';

export interface PipeSpec {
  id: string;
  code: string;
  name: string;
  categoryId: PipeCategoryId;
  categoryLabel: string;
  color: string;
  material: string;
  diameter: string;
  routeFromTo: string;
  elevationZone: string;
  flowSpec: string;
  summary: string;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export interface PipeLegendSubItem {
  label: string;
  color: string;
}

export interface PipeLegendItem {
  id: PipeCategoryId;
  label: string;
  spec: string;
  color: string;
  hex: number;
  metallic?: boolean;
  subItems?: PipeLegendSubItem[];
}

export const PROJECT_INFO = {
  projectName: 'Trung tâm Thương mại, Dịch vụ và Cho thuê',
  itemName: 'Hệ thống xử lý nước thải sinh hoạt (HTXLNT)',
  address: 'Số 06 Nguyễn Thụy, P. Nghĩa Lộ, Tỉnh Quảng Ngãi',
  investor: 'Công ty Cổ phần Bia Sài Gòn - Quảng Ngãi',
  contractor: 'Công ty Cổ phần Đầu tư TONA',
  drawingCode: 'MMQN-1025',
  nominalCapacity: '48,0 m³/ngày.đêm',
  peakCapacity: '52,8 m³/ngày.đêm (vượt tải 10%)',
  qxl: '2,20 m³/giờ (liên tục 24/24h)',
  qInAvg: '3,406 m³/giờ (15,5 giờ mở cửa)',
  qMaxH: '3,38 m³/giờ (K = 1,4)',
  waterStandard: 'QCVN 14:2025/BTNMT — Cột A',
  odorStandard: 'QCVN 05:2023/BTNMT',
  tankOuterDims: '11.400 × 4.600 × 4.000 mm',
  slabElevations: 'Đỉnh +0.000 · Đáy trong -3.750 · Đáy móng -4.000',
  totalPowerKwh: 190.13,
  specificPower: 3.60,
  savedPowerWP03: 9.60,
  totalChemVnd: 65472,
  specificChemVnd: 1240,
};

// Tank structural constants (meters)
export const TANK_FLOOR_Y = -3.75;
export const TANK_SLAB_BOT_Y = -4.0;
export const TANK_CEIL_Y = -0.25;
export const TANK_TOP_Y = 0.0;

// Exact interior bounds derived from CAD Drawing 4, 9, 10 & Report Section 4.1
export const TANKS: TankSpec[] = [
  {
    id: 'T01-A',
    code: 'T01-A',
    name: 'Bể thu gom lắng thô (Kỵ khí 1)',
    shortName: 'Kỵ khí 1',
    stageOrder: 1,
    xMin: -5.5,
    xMax: -3.7,
    zMin: 0.1,
    zMax: 2.1,
    lengthMm: 1800,
    widthMm: 2000,
    wlM: 1.7,
    volumeM3: 6.12,
    hrtLabel: '1,80 giờ',
    waterColor: 0x5c4632,
    waterOpacity: 0.72,
    hasHopper: 'T01A',
    summary:
      'Tiếp nhận nước thải sinh hoạt đầu vào (HDPE D300/D168) qua giỏ tách rác SC01. Thực hiện lắng thô >68% TSS và thủy phân axit hóa kỵ khí.',
    equipmentList: [
      'Giỏ gom rác thô Inox 304 (SC01)',
      '02 Bơm chìm xả bùn đáy WP-01A-A/B (0,40 kW — chạy tay định kỳ 7–10 ngày sang T06)',
      'Phao báo mức LS-01A & tuyến ống thông sang T01-B (3×PVC D114)',
    ],
    hydraulicsNote: 'Đáy phễu thu bùn cốt -3.750; mực nước làm việc WL = 1,70 m (cốt -2.050).',
    cameraPos: [-8.2, 1.8, 5.2],
    cameraTarget: [-4.6, -2.0, 1.1],
  },
  {
    id: 'T01-B',
    code: 'T01-B',
    name: 'Bể lắng kỵ khí tăng cường (Kỵ khí 2)',
    shortName: 'Kỵ khí 2',
    stageOrder: 2,
    xMin: -5.5,
    xMax: -3.7,
    zMin: -2.1,
    zMax: -0.1,
    lengthMm: 1800,
    widthMm: 2000,
    wlM: 1.7,
    volumeM3: 6.12,
    hrtLabel: '1,80 giờ (Tổng cụm 3,60 giờ)',
    waterColor: 0x67523a,
    waterOpacity: 0.72,
    summary:
      'Tiếp tục phân hủy kỵ khí metan hóa sâu (khử trước ~32% COD/BOD5 toàn cụm) và thu hồi nước tách bùn từ T06, nước rửa lọc FT07.',
    equipmentList: [
      '02 Bơm chìm nước thải thô WP01B-A/B (0,40 kW — chạy luân phiên theo phao LS-01B)',
      'Nhánh bypass DN34 cắm ngược đáy bể sục đảo thủy lực phá cặn lắng',
      'Đẩy nước qua Đồng hồ điện từ FLOWTECH R250 sang Bể điều hòa T02',
    ],
    hydraulicsNote: 'Mực nước làm việc WL = 1,70 m (cốt -2.050). Tổng V cụm kỵ khí = 12,24 m³.',
    cameraPos: [-8.5, 2.2, -4.5],
    cameraTarget: [-4.6, -2.0, -1.1],
  },
  {
    id: 'T02',
    code: 'T02',
    name: 'Bể điều hòa lưu lượng tích hợp giá thể MBBR',
    shortName: 'Điều hòa MBBR',
    stageOrder: 3,
    xMin: -1.244,
    xMax: 3.3,
    zMin: -2.1,
    zMax: -0.1,
    lengthMm: 4544,
    widthMm: 2000,
    wlM: 3.0,
    volumeM3: 27.26,
    hrtLabel: '7,99 giờ',
    waterColor: 0x3b7a9e,
    waterOpacity: 0.56,
    hasMBBR: true,
    mbbrRatio: 14.67,
    diffuserCount: 10,
    summary:
      'Điều hòa lưu lượng 15,5 giờ mở cửa TTTM về lưu lượng xử lý ổn định 2,20 m³/h (biên an toàn chống tràn 31,41%), tích hợp giá thể động MBBR xử lý trước 20–25% BOD/COD hòa tan.',
    equipmentList: [
      '02 Bơm chìm điều tiết WP02-A/B (0,40 kW) đặt trong lồng lưới Inox 304 (8×8 mm)',
      '10 Đĩa phân phối khí tinh AD-02 (2 hàng × 5 đĩa, lưu lượng khí 45,44 m³/h)',
      'Giá thể động MBBR cầu nhựa HDPE D10×10 mm (chiếm 14,67% dung tích)',
      'Ống tràn kỹ thuật PVC D114 cắt khe dọc 8 mm chắn giá thể sang T03',
    ],
    hydraulicsNote:
      'Đỉnh tích lũy lúc 22h30 đạt 18,70 m³ so với V_max = 27,26 m³ (WL = 3,00 m, cốt -0.750).',
    cameraPos: [1.2, 3.2, -6.2],
    cameraTarget: [1.0, -1.8, -1.1],
  },
  {
    id: 'T03',
    code: 'T03',
    name: 'Bể sinh học thiếu khí Anoxic (Tự chảy tràn sang T04)',
    shortName: 'Thiếu khí Anoxic',
    stageOrder: 4,
    xMin: 3.5,
    xMax: 5.5,
    zMin: -2.1,
    zMax: 2.1,
    lengthMm: 4544,
    widthMm: 2000,
    wlM: 2.95,
    volumeM3: 26.81,
    hrtLabel: '3,27 giờ (hỗn hợp)',
    waterColor: 0x2e6f7e,
    waterOpacity: 0.6,
    isUpdated1211: true,
    summary:
      'Khử Nitrat (>70% T-N) từ dòng tuần hoàn Nitrate (3,0 m³/h) và bùn tuần hoàn (3,0 m³/h) kết hợp nguồn Carbon mật rỉ đường. Đã cập nhật 12.11: lược bỏ bơm WP03-A/B để tự chảy tràn sang T04.',
    equipmentList: [
      '02 Máy khuấy trộn chìm MX03 (MR21NF250, 0,25 kW) chạy luân phiên giữ bùn lơ lửng',
      'Điểm châm dung dịch Mật rỉ đường từ ChT01/ĐL-01 (1,584 kg/ngày)',
      'Tuyến ống tự chảy tràn xuyên vách PVC D114/D140 sang T04 (cắt khe 8 mm chắn MBBR phía T04)',
      'Đã lược bỏ cụm bơm WP03-A/B (tiết kiệm 9,60 kWh/ngày)',
    ],
    hydraulicsNote:
      'Mực nước WL = 2,95 m (cốt -0.800), cao hơn T04 (+2,90 m) một cột áp thủy lực 50 mm tạo dòng tự chảy tràn ổn định.',
    cameraPos: [8.8, 2.5, 3.2],
    cameraTarget: [4.5, -1.8, 0.0],
  },
  {
    id: 'T04',
    code: 'T04',
    name: 'Bể sinh học hiếu khí Aerotank MBBR',
    shortName: 'Hiếu khí MBBR',
    stageOrder: 5,
    xMin: 0.9,
    xMax: 3.3,
    zMin: 0.1,
    zMax: 2.1,
    lengthMm: 2400,
    widthMm: 2000,
    wlM: 2.9,
    volumeM3: 13.92,
    hrtLabel: '6,33 giờ',
    waterColor: 0x1d8bb5,
    waterOpacity: 0.5,
    hasMBBR: true,
    mbbrRatio: 41.67,
    diffuserCount: 10,
    summary:
      'Xử lý triệt để chất hữu cơ BOD/COD và Nitrat hóa Amoni (NH4+ từ 50 xuống 3,8 mg/l) nhờ hệ vi sinh bám dính mật độ cao trên giá thể MBBR 41,67% kết hợp sục khí dồi dào DO = 2,0–4,0 mg/l.',
    equipmentList: [
      '10 Đĩa phân phối khí tinh AD-04 (55,68 m³/h khí cấp)',
      'Giá thể động MBBR cầu nhựa D10×10 mm tỷ lệ 41,67% thể tích',
      '02 Bơm nội tuần hoàn Nitrate WP04-A/B (0,75 kW, 3,0 m³/h về T03) trong lồng lưới Inox 304',
      'Châm Na2CO3 5% bù kiềm (ChT03/ĐL-03) & châm PAC 5% vào ống tràn D114 sang T05 (ChT04/ĐL-04)',
    ],
    hydraulicsNote:
      'WL = 2,90 m (cốt -0.850), tự chảy tràn chênh cao 100 mm qua ống PVC D114 có rọ khe 8 mm vào ống trung tâm T05.',
    cameraPos: [2.4, 2.4, 6.2],
    cameraTarget: [2.1, -1.8, 1.1],
  },
  {
    id: 'T05',
    code: 'T05',
    name: 'Bể lắng đứng sinh học',
    shortName: 'Lắng sinh học',
    stageOrder: 6,
    xMin: -1.3,
    xMax: 0.7,
    zMin: 0.1,
    zMax: 2.1,
    lengthMm: 2000,
    widthMm: 2000,
    wlM: 2.8,
    volumeM3: 11.2,
    hrtLabel: '1,87 giờ',
    waterColor: 0x2699b8,
    waterOpacity: 0.54,
    hasHopper: 'T05',
    summary:
      'Tách bông bùn sinh học và kết tủa Phốt pho (sau châm PAC) bằng nguyên lý lắng đứng. Tải lượng bề mặt HLR = 0,55 m³/m².giờ (rất an toàn so với giới hạn 1,0 m³/m².giờ).',
    equipmentList: [
      'Ống lắng trung tâm Inox 304 (D500 × 1.200 mm) triệt tiêu dòng xoáy',
      'Máng thu nước răng cưa Inox 304 xung quanh thành bể dẫn sang T07A',
      '02 Bơm bùn hoạt tính đáy phễu WP05-A/B (0,40 kW) tuần hoàn bùn về T03 (3,0 m³/h) & xả bùn dư sang T06',
    ],
    hydraulicsNote:
      'Đáy phễu chóp 700-600-700 mm (tổng V cả phễu 12,0 m³); WL = 2,80 m (cốt -0.950).',
    cameraPos: [-0.3, 2.4, 6.2],
    cameraTarget: [-0.3, -1.9, 1.1],
  },
  {
    id: 'T06',
    code: 'T06',
    name: 'Bể chứa và phân hủy bùn hiếu khí',
    shortName: 'Chứa bùn',
    stageOrder: 7,
    xMin: -3.5,
    xMax: -1.5,
    zMin: 0.1,
    zMax: 2.1,
    lengthMm: 2000,
    widthMm: 2000,
    wlM: 2.9,
    volumeM3: 11.6,
    hrtLabel: 'Lưu trữ định kỳ 2 tháng',
    waterColor: 0x4a3d31,
    waterOpacity: 0.78,
    diffuserCount: 1,
    summary:
      'Tiếp nhận bùn dư từ T05 (WP05) và bùn kỵ khí đáy phễu T01-A (WP-01A). Cô đặc, phân hủy hiếu khí chống phát sinh mùi thối trước khi xe bồn hút định kỳ.',
    equipmentList: [
      '01 Đĩa phân phối khí mịn AD-06 đáy bể (11,60 m³/h khí từ ống HDPE D25 / Inox D25)',
      'Ống tự tràn nước tách bùn PVC D114 hồi lưu về ngăn T01-B',
      'Đấu nối ống thu gom khí mùi HDPE D90 về tháp hấp thụ BH',
    ],
    hydraulicsNote: 'WL = 2,90 m (cốt -0.850); chu kỳ chuyển giao hút bùn định kỳ 2 tháng/lần.',
    cameraPos: [-2.8, 2.4, 6.2],
    cameraTarget: [-2.5, -1.9, 1.1],
  },
  {
    id: 'T07A',
    code: 'T07A',
    name: 'Bể đệm trung gian trước lọc áp lực',
    shortName: 'Trung gian',
    stageOrder: 8,
    xMin: -3.5,
    xMax: -2.558,
    zMin: -2.1,
    zMax: -0.1,
    lengthMm: 942,
    widthMm: 2000,
    wlM: 2.8,
    volumeM3: 5.28,
    hrtLabel: '2,40 giờ',
    waterColor: 0x1ea3c4,
    waterOpacity: 0.5,
    summary:
      'Tiếp nhận nước trong sau máng răng cưa bể lắng T05, tạo dung tích đệm ổn định cho cụm bơm ly tâm trục ngang cấp vào hệ thống lọc áp lực đa vật liệu.',
    equipmentList: [
      'Tuyến ống hút 2×PVC D60 qua mương kỹ thuật tới bơm lọc FP07A-A/B trong nhà điều hành',
      'Cảm biến phao mức LS-07A chống chạy khô cho bơm cấp lọc',
    ],
    hydraulicsNote: 'WL = 2,80 m (cốt -0.950), bằng cao độ mực nước bể lắng T05.',
    cameraPos: [-3.4, 2.5, -5.2],
    cameraTarget: [-3.0, -1.8, -1.1],
  },
  {
    id: 'T07B',
    code: 'T07B',
    name: 'Bể khử trùng nước sạch (Đầu ra Cột A)',
    shortName: 'Khử trùng',
    stageOrder: 9,
    xMin: -2.408,
    xMax: -1.434,
    zMin: -2.1,
    zMax: -0.1,
    lengthMm: 974,
    widthMm: 2000,
    wlM: 3.0,
    volumeM3: 5.84,
    hrtLabel: '2,65 giờ tiếp xúc',
    waterColor: 0x06b6d4,
    waterOpacity: 0.44,
    summary:
      'Khử trùng hoàn toàn vi sinh vật gây bệnh (Coliform < 1.200 MPN/100ml) bằng Chlorine 70% châm trực tiếp trên tuyến ống sau lọc FT07, đảm bảo nước ra đạt QCVN 14:2025/BTNMT Cột A.',
    equipmentList: [
      'Điểm châm Chlorine 70% từ ChT02/ĐL-02 trước khi vào bể (sau đồng hồ cơ FM07B)',
      '02 Bơm xả nước sạch chuẩn A WP07B-A/B (0,75 kW) bơm ra cống thoát nước đô thị',
      'Phao báo mức LS-07B điều khiển luân phiên bơm xả',
    ],
    hydraulicsNote:
      'WL = 3,00 m (cốt -0.750); thời gian tiếp xúc thực tế 2,65 giờ (vượt xa yêu cầu 0,5–0,75 giờ).',
    cameraPos: [-1.8, 2.6, -5.4],
    cameraTarget: [-1.9, -1.8, -1.1],
  },
];

export const EQUIPMENT_ITEMS: EquipmentSpec[] = [
  {
    id: 'AB04',
    code: 'AB04-A/B',
    name: 'Cụm máy thổi khí Root Blower',
    category: 'equipment',
    location: 'Nhà điều hành (Cốt +0.000)',
    quantity: '02 máy (1 chạy, 1 dự phòng)',
    powerKw: '2,20 kW (380V/3P/50Hz)',
    specs: 'Q = 112,72 m³/giờ · Ống góp Inox 304 D80/D90 chịu nhiệt → mặt bích chuyển HDPE D60',
    summary:
      'Cung cấp toàn bộ khí nén cho 10 đĩa khí T02 (45,44 m³/h), 10 đĩa khí T04 (55,68 m³/h) và 01 đĩa khí T06 (11,60 m³/h). Tách riêng bầu lọc hút/đẩy, trang bị khớp mềm chống rung, van an toàn xả áp (PRV), áp kế, van 1 chiều và van khóa ngang tầm thao tác trên ống góp Inox 304.',
    anchorPos: [-2.75, 1.35, -6.7],
    cameraPos: [-2.7, 2.2, -2.5],
    cameraTarget: [-2.75, 0.9, -6.7],
  },
  {
    id: 'FT07',
    code: 'FT07-A/B',
    name: 'Cụm bồn lọc áp lực Composite',
    category: 'equipment',
    location: 'Nhà điều hành (Cốt +0.000)',
    quantity: '02 cột Composite FRP',
    powerKw: 'Áp lực thiết kế 10 bar',
    specs: 'Q = 3–4 m³/h · Vật liệu cát thạch anh + than hoạt tính · Áp kế P1/P2 · FM07B · Xả rửa ngược về T01-B',
    summary:
      'Lọc tinh cặn lơ lửng, độ màu và mùi hữu cơ sau lắng T05, đưa TSS đầu ra xuống < 4 mg/l. Cụm ống công nghệ tách biệt hoàn toàn cửa cấp trên, ống gom nước sạch dưới (lắp đồng hồ FM07B ngang tầm mắt) và tuyến xả rửa ngược đi nổi sát tường Bắc–Đông nhà điều hành, hạ đứng sát tường tại vị trí giáp mương kỹ thuật để đi âm hồi về bể T01-B.',
    anchorPos: [-0.2, 2.1, -6.8],
    cameraPos: [-0.1, 2.4, -2.5],
    cameraTarget: [-0.2, 1.2, -6.8],
  },
  {
    id: 'FP07A',
    code: 'FP07A-A/B',
    name: 'Cụm bơm ly tâm cấp bồn lọc áp lực',
    category: 'equipment',
    location: 'Nhà điều hành (Trước cột lọc FT07)',
    quantity: '02 bơm ly tâm trục ngang',
    powerKw: '0,90 kW (380V/3P/50Hz)',
    specs: 'Q = 4,0 m³/giờ · Ống hút đi âm rãnh sàn chống air khí → Đẩy thẳng đứng qua van 1 chiều vào FT07',
    summary:
      'Vận hành luân phiên theo phao mức LS-07A. Tuyến ống hút từ T07A đi thấp trong rãnh sàn có nắp đan bằng cốt (triệt tiêu túi khí chữ U ngược), vào thẳng tâm hút trục ngang qua van chặn + khớp nối mềm, đẩy đứng qua van 1 chiều và van khóa lên đỉnh hai cột lọc FT07-A/B.',
    anchorPos: [-0.2, 0.65, -5.35],
    cameraPos: [0.3, 1.8, -2.6],
    cameraTarget: [-0.2, 0.5, -5.35],
  },
  {
    id: 'ChT',
    code: 'ChT01–04 / ĐL01–04',
    name: 'Hệ thống 04 bồn & bơm định lượng hóa chất',
    category: 'equipment',
    location: 'Phòng hóa chất — Nhà điều hành',
    quantity: '04 bồn PE có vách chống tràn riêng + 04 tuyến ống độc lập',
    powerKw: '4 × 0,042 kW (220V/1P)',
    specs: '04 tuyến độc lập trên giá 4 tầng (không hòa chung): Mật rỉ (T03), PAC (T04→T05), Na2CO3 (T04), Chlorine (T07B & BH)',
    summary:
      'Châm tự động 04 hóa chất theo 04 tuyến ống hoàn toàn độc lập kèm van giữ áp chống siphon và vách ngăn chống tràn tách riêng axit/kiềm/oxy hóa: ChT01 Mật rỉ đường (1,584 kg/ngày), ChT02 Chlorine 70% (0,528 kg/ngày — nhánh lên tháp BH đi cao +2,12m thoáng lối đi), ChT03 Na2CO3 99% (0,792 kg/ngày), ChT04 PAC 30% (1,320 kg/ngày). Tổng chi phí 65.472 VNĐ/ngày.',
    anchorPos: [-2.4, 1.35, -4.95],
    cameraPos: [-2.4, 2.2, -1.6],
    cameraTarget: [-2.4, 0.85, -4.95],
  },
  {
    id: 'BH',
    code: 'BH / QH / DP',
    name: 'Tháp hấp thụ khử mùi & Quạt hút ly tâm',
    category: 'equipment',
    location: 'Góc phải Nhà điều hành',
    quantity: '01 Tháp BH + 01 Quạt QH + 01 Bơm DP',
    powerKw: 'QH: 1,50 kW · DP: 0,20 kW',
    specs: 'Tháp D500 × H2100 mm · Ống hút mùi đi thấp trực tiếp vào tâm quạt QH (có xả nước ngưng) · Đạt QCVN 05:2023/BTNMT',
    summary:
      'Quạt hút ly tâm QH thu gom toàn bộ khí mùi từ T01-A, T01-B, T02, T03, T06 theo tuyến ống đi thấp dọc vách Đông trực tiếp vào tâm hút qua khớp nối mềm (tối ưu tổn thất áp suất, có van xả nước ngưng). Bơm tuần hoàn DP hút kín từ đáy tháp đẩy lên giàn phun sương NaOCl/Chlorine khử triệt để H2S, NH3 trước khi xả lên mái.',
    anchorPos: [1.45, 2.55, -5.85],
    cameraPos: [4.2, 2.5, -2.8],
    cameraTarget: [1.45, 1.4, -5.85],
  },
  {
    id: 'EP',
    code: 'EP / EM',
    name: 'Tủ điện điều khiển trung tâm PLC & Công tơ',
    category: 'equipment',
    location: 'Vách trái Nhà điều hành (Trục cáp khô riêng phía Tây)',
    quantity: '01 Tủ MCC tích hợp PLC/HMI',
    powerKw: '380V/3P/50Hz · Tổng tải 190,13 kWh/ngày',
    specs: 'Cáp nguồn 380V đi trục khô Tây → chạy dọc vách mương sát mặt cụm bể XLNT (hạn chế giao cắt đường ống nước/khí)',
    summary:
      'Tích hợp biến tần, rơ-le bảo vệ mất pha/quá tải, đồng hồ đếm điện năng EM và chế độ chạy Auto/Man cho toàn bộ 15 nhóm thiết bị trạm xử lý. Ống luồn cáp 380V xuống trục khô góc Tây-Nam rồi đi sát mặt bể xử lý nước thải trong mương kỹ thuật, chia nhánh trực tiếp vào lỗ chờ thành bể để triệt tiêu giao cắt với các tuyến ống nước/khí/hóa chất.',
    anchorPos: [-5.15, 1.5, -5.8],
    cameraPos: [-2.2, 2.0, -3.5],
    cameraTarget: [-5.15, 1.1, -5.8],
  },
  {
    id: 'FLOWTECH',
    code: 'FLOWTECH R250',
    name: 'Đồng hồ đo lưu lượng nước thải đầu vào',
    category: 'equipment',
    location: 'Đặt âm trong Mương kỹ thuật (dưới nắp đan chịu tải xe)',
    quantity: '01 bộ điện từ hiển thị số',
    powerKw: '220V / Tín hiệu 4–20mA truyền về EP',
    specs: 'Đo lưu lượng tức thời & tổng lưu lượng nước thải vào trạm (52,8 m³/ngày) — không nhô khỏi cốt đường +0.000',
    summary:
      'Lắp âm hoàn toàn trong mương kỹ thuật trên tuyến ống đẩy PVC D60 từ WP01B sang T02 (dưới nắp đan chịu tải xe chạy), truyền tín hiệu 4–20mA hiển thị trực tiếp tại tủ điện EP.',
    anchorPos: [-3.15, -0.04, -2.48],
    cameraPos: [-3.15, 2.0, -0.2],
    cameraTarget: [-3.15, -0.32, -2.48],
  },
  {
    id: 'TRENCH',
    code: 'MƯƠNG KT',
    name: 'Mương kỹ thuật âm sàn chịu tải ↔ Nhà điều hành',
    category: 'infrastructure',
    location: 'Cạnh Bắc cụm bể → Cửa ống ướt Đông-Nam & Trục điện khô Tây-Nam',
    quantity: 'Mương dọc phân tầng chuẩn MEP + Rãnh hút bơm âm sàn + Trục điện khô sát mặt bể',
    powerKw: 'BTCT âm sàn đường xe chạy + Nắp đan chịu tải bằng cốt +0.000',
    specs: 'Trục cáp điện 380V bố trí sát vách Nam giáp mặt cụm bể XLNT (Z=-2,48m) → nhánh điện vào thẳng lỗ chờ thành bể, không băng cắt ống nước/khí',
    summary:
      'Toàn bộ hệ thống ống nước thải, nước sạch, rửa lọc, khí nén, 04 tuyến hóa chất độc lập, đồng hồ FLOWTECH và hệ thống thu gom khí mùi khép kín 100% từ tất cả các ngăn bể (T01–T07B) đều dẫn về quạt QH và tháp hấp thụ BH xử lý trước khi thải. Trục cáp điện 380V từ tủ EP đi trục khô Tây-Nam rồi áp sát mặt bể xử lý nước thải trong mương, rẽ nhánh ngắn qua hộp nối IP67 trực tiếp vào từng ngăn bể mà không giao cắt các tuyến ống nước/khí.',
    anchorPos: [1.46, 0.28, -3.55],
    cameraPos: [6.4, 3.2, -1.0],
    cameraTarget: [1.2, 0.85, -4.6],
  },
  {
    id: 'PROJECT_INLET',
    code: 'ĐẦU VÀO · HG-01',
    name: 'Tuyến thu gom nước thải từ Dự án TTTM',
    category: 'infrastructure',
    location: 'Phía Tây cụm bể (Dự án TTTM → Hố ga HG-01 → Ngăn T01-A)',
    quantity: '01 Hố ga HG-01 + Bể tách mỡ cục bộ + Tuyến HDPE D300/D168',
    powerKw: 'Tự chảy (i = 1,5–2%)',
    specs: 'Q_peak = 52,8 m³/ngày.đêm · Q_tb = 3,41 m³/h (15,5h mở cửa TTTM) · Nối khớp mềm vào T01-A',
    summary:
      'Thu gom toàn bộ nước thải sinh hoạt khu WC/tầng thương mại (trục đứng HDPE D200) và nước thải khu ẩm thực qua bể tách mỡ cục bộ (HDPE D114) tập trung về hố ga đấu nối HG-01, sau đó tự chảy qua tuyến ống chính HDPE D300/D168 xuyên vách Tây vào giỏ tách rác thô SC01 của ngăn T01-A.',
    anchorPos: [-8.25, 0.45, 1.65],
    cameraPos: [-9.2, 2.8, 6.2],
    cameraTarget: [-7.8, -0.9, 1.65],
  },
  {
    id: 'PROJECT_OUTLET',
    code: 'ĐẦU RA · HG-02',
    name: 'Đường ống nước sạch đầu ra đi âm & Hố ga đấu nối khu vực',
    category: 'infrastructure',
    location: 'Phía Đông cụm bể — bên phải theo hướng T02 → T03 (T07B → Mương KT → HG-02 → Cống D600)',
    quantity: '01 Tuyến ống đi âm PVC D60 + Hố ga HG-02 + Van 1 chiều + Hố ga cống D600',
    powerKw: 'Đạt QCVN 14:2025 Cột A',
    specs: 'Ống đi âm dọc mương kỹ thuật qua T02–T03 → Hố ga lấy mẫu HG-02 (bên phải) → Van 1 chiều vào cống chung BTCT D600',
    summary:
      'Nước sạch sau khử trùng tại bể T07B (đạt QCVN 14:2025/BTNMT Cột A) dẫn qua mương kỹ thuật dọc theo hướng T02 → T03 sang bên phải cụm bể, đi âm dưới nền đường qua lớp cát đệm và ống lồng bảo vệ về hố ga đấu nối kiêm quan trắc HG-02 (có vách tràn lấy mẫu). Từ HG-02, nước tự chảy qua tuyến ống HDPE D168 lắp van 1 chiều chống chảy ngược đấu nối trực tiếp vào hố ga tuyến cống thoát nước chung khu vực BTCT D600.',
    anchorPos: [8.45, 0.45, -2.46],
    cameraPos: [10.8, 3.2, 2.2],
    cameraTarget: [8.9, -0.85, -2.55],
  },
];

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: 'Tổng thể 3D',
    cadRef: 'Phối cảnh toàn trạm',
    description: 'Toàn cảnh cụm bể 9 ngăn, mương kỹ thuật, đầu vào HG-01 và đầu ra HG-02',
    position: [13.2, 9.6, 12.6],
    target: [0.0, -1.2, -1.8],
    recommendedConcrete: 'xray',
  },
  {
    id: 'plan',
    label: 'Mặt bằng',
    cadRef: 'MB Công nghệ (BV 04-06)',
    description: 'Góc nhìn trực giao từ trên xuống đối chiếu mặt bằng đặt ống & nhà ĐH',
    position: [0.0, 23.0, 0.01],
    target: [0.0, -1.5, -2.2],
    recommendedConcrete: 'xray',
  },
  {
    id: 'sec77',
    label: 'Mặt cắt 7-7',
    cadRef: 'MC 7-7 (T01A → T03)',
    description: 'Cắt dọc cụm bể thấy bậc thang mực nước WL, phễu T01A/T05 và ống tràn',
    position: [0.0, -1.4, 13.8],
    target: [0.0, -1.9, 1.0],
    recommendedConcrete: 'cutaway',
  },
  {
    id: 'sec11',
    label: 'Mặt cắt 1-1',
    cadRef: 'MC 1-1 (T01A - T01B)',
    description: 'Cụm bể kỵ khí T01-A & T01-B (WL=1,70m), bơm WP01A/B và bypass DN34',
    position: [-11.5, -0.5, 0.2],
    target: [-4.6, -2.1, 0.0],
    recommendedConcrete: 'xray',
  },
  {
    id: 'sec34',
    label: 'Mặt cắt 3-3 / 4-4',
    cadRef: 'MC 3-3 & 4-4 (T05-T06-T07)',
    description: 'Bể lắng T05 (ống trung tâm + răng cưa), chứa bùn T06, T07A & khử trùng T07B',
    position: [-5.8, 3.8, 7.6],
    target: [-1.8, -1.8, 0.0],
    recommendedConcrete: 'xray',
  },
  {
    id: 'sec56',
    label: 'Mặt cắt 5-5 / 6-6',
    cadRef: 'MC 5-5 & 6-6 (T02-T03-T04)',
    description: 'Cụm sinh học MBBR T02, T04, bể Anoxic T03 (tự chảy tràn bỏ WP03) và khuấy MX03',
    position: [11.6, 2.2, 2.2],
    target: [2.8, -1.8, 0.0],
    recommendedConcrete: 'xray',
  },
  {
    id: 'secBB',
    label: 'Mặt cắt B-B (Nhà ĐH)',
    cadRef: 'MC B-B (BV 14)',
    description: 'Mặt cắt nhà điều hành: Tủ điện EP, máy thổi khí AB04, lọc FT07, hóa chất & tháp BH',
    position: [-1.7, 2.1, 1.8],
    target: [-1.7, 1.2, -6.0],
    recommendedConcrete: 'xray',
  },
  {
    id: 'trench',
    label: 'Mương & Cửa gom ống',
    cadRef: 'Góc gom ống gần tháp BH',
    description: 'Bó ống song song qua mương vào góc tường gần tháp khử mùi BH và đi nổi trong nhà ĐH',
    position: [6.4, 3.2, -1.0],
    target: [1.2, 0.85, -4.6],
    recommendedConcrete: 'xray',
  },
];

export const PIPE_LEGEND: PipeLegendItem[] = [
  {
    id: 'raw',
    label: 'Nước thải thô, bùn & rửa lọc',
    spec: 'HDPE D300/D168 · PVC D60 · Xả rửa FT07',
    color: '#b45309',
    hex: 0xb45309,
  },
  {
    id: 'process',
    label: 'Nước công nghệ, tràn & cấp lọc',
    spec: 'PVC D114/D140 · PVC D60 · T07A → FT07',
    color: '#2563eb',
    hex: 0x2563eb,
  },
  {
    id: 'clean',
    label: 'Nước sạch sau lọc & đầu ra Cột A',
    spec: 'PVC D60 · FT07 → T07B → HG-02 → D600',
    color: '#06b6d4',
    hex: 0x06b6d4,
  },
  {
    id: 'air',
    label: 'Khí nén phân phối sục khí',
    spec: 'HDPE D60/D25 · Cấp đĩa khí T02, T04, T06',
    color: '#ec4899',
    hex: 0xec4899,
  },
  {
    id: 'inox',
    label: 'Ống góp khí nóng Inox 304',
    spec: 'Inox 304 D80/D90 từ AB04 chịu nhiệt ~85°C',
    color: '#eab308',
    hex: 0xeab308,
    metallic: true,
  },
  {
    id: 'odor',
    label: 'Thu gom khí mùi 100% về tháp BH',
    spec: 'HDPE D90/D114 · Toàn bộ T01–T07B → QH → BH',
    color: '#9333ea',
    hex: 0x9333ea,
  },
  {
    id: 'chemical',
    label: '04 tuyến châm hóa chất độc lập',
    spec: 'HDPE D25 riêng biệt · Vòng màu nhận diện',
    color: '#10b981',
    hex: 0x10b981,
    subItems: [
      { label: 'Mật rỉ (T03)', color: '#6b3a19' },
      { label: 'PAC (T05)', color: '#d97706' },
      { label: 'Na₂CO₃ (T04)', color: '#94a3b8' },
      { label: 'Chlorine (T07B)', color: '#14b8a6' },
    ],
  },
  {
    id: 'electrical',
    label: 'Ống luồn cáp điện 380V (sát mặt bể)',
    spec: 'uPVC D90/D32 · Tủ EP → Trục khô → Sát vách bể XLNT',
    color: '#dc2626',
    hex: 0xdc2626,
  },
];

export const PIPE_ITEMS: PipeSpec[] = [
  {
    id: 'PIPE_INLET',
    code: 'P-IN01',
    name: 'Tuyến ống nước thải thô đầu vào & thông ngăn T01-A/B',
    categoryId: 'raw',
    categoryLabel: 'Nước thải thô, bùn & rửa lọc',
    color: '#b45309',
    material: 'HDPE D300/D168 & PVC D114',
    diameter: 'D300 / D168 / 3×D114',
    routeFromTo: 'Hố ga HG-01 → Ngăn T01-A → 3× ống thông ngăn T01-B',
    elevationZone: 'Âm đất (-1,25m) & vách ngăn T01 (-2,05m)',
    flowSpec: 'Tự chảy Q_peak = 52,8 m³/ngày (3,41 m³/h giờ mở cửa)',
    summary:
      'Thu gom nước thải sinh hoạt từ hố ga đấu nối HG-01 vào giỏ tách rác SC01 tại T01-A, sau đó phân phối đều qua 3 ống chữ U PVC D114 sang ngăn kỵ khí lắng thứ cấp T01-B.',
    cameraPos: [-8.6, 2.2, 4.4],
    cameraTarget: [-5.1, -1.6, 0.9],
  },
  {
    id: 'PIPE_SLUDGE_01A',
    code: 'P-SL01A',
    name: 'Tuyến bơm xả bùn đáy kỵ khí WP-01A → T06',
    categoryId: 'raw',
    categoryLabel: 'Nước thải thô, bùn & rửa lọc',
    color: '#b45309',
    material: 'uPVC PN10',
    diameter: 'DN50 (PVC D60)',
    routeFromTo: 'Bơm chìm WP-01A-A/B (T01-A) → Bể chứa bùn T06',
    elevationZone: 'Nội bộ cụm bể (cốt -0,48m dưới nắp bể)',
    flowSpec: 'Bơm định kỳ 15 phút/ngày · Van khóa cách ly',
    summary:
      'Dẫn bùn lắng từ phễu đáy ngăn kỵ khí T01-A sang bể chứa và phân hủy hiếu khí bùn T06, có lắp van khóa tay quay dễ thao tác qua nắp thăm.',
    cameraPos: [-5.4, 2.4, 4.8],
    cameraTarget: [-3.7, -1.0, 0.75],
  },
  {
    id: 'PIPE_WP01B',
    code: 'P-WP01B',
    name: 'Tuyến bơm nước thải thô WP01B → FLOWTECH → T02',
    categoryId: 'raw',
    categoryLabel: 'Nước thải thô, bùn & rửa lọc',
    color: '#b45309',
    material: 'uPVC PN10',
    diameter: 'DN50 (PVC D60)',
    routeFromTo: 'Bơm WP01B-A/B (T01-B) → Đồng hồ FLOWTECH R250 → Bể điều hòa T02',
    elevationZone: 'Mương kỹ thuật cốt -0,36m (Z = -2,48m)',
    flowSpec: 'Q = 3,41 m³/h (1 chạy + 1 dự phòng) · Đo lưu lượng điện từ',
    summary:
      'Tuyến áp lực chính bơm nước thải sau lắng sơ bộ T01-B đi qua đoạn ống thẳng ổn định dòng tại đồng hồ điện từ FLOWTECH R250 trong mương kỹ thuật rồi cấp vào bể điều hòa T02.',
    cameraPos: [-2.8, 2.4, 1.5],
    cameraTarget: [-2.8, -0.5, -2.2],
  },
  {
    id: 'PIPE_WP01B_BYPASS',
    code: 'P-BYP01B',
    name: 'Nhánh tuần hoàn thủy lực bypass DN34 trong T01-B',
    categoryId: 'raw',
    categoryLabel: 'Nước thải thô, bùn & rửa lọc',
    color: '#b45309',
    material: 'uPVC PN10',
    diameter: 'DN32 (PVC D34)',
    routeFromTo: 'Ống đẩy WP01B → Nhánh hồi đáy ngăn T01-B',
    elevationZone: 'Nội bộ ngăn T01-B (cốt -0,65m → đáy -3,53m)',
    flowSpec: 'Điều tiết áp lực bơm & chống lắng cặn đáy ngăn T01-B',
    summary:
      'Tuyến nhánh hồi thủy lực trang bị van điều tiết giúp xả bớt lưu lượng khi lưu lượng vào thấp hoặc khuấy xáo nhẹ bùn lắng trong ngăn T01-B.',
    cameraPos: [-6.8, 1.6, -2.2],
    cameraTarget: [-4.3, -1.8, -1.25],
  },
  {
    id: 'PIPE_WP02',
    code: 'P-WP02',
    name: 'Tuyến bơm điều hòa WP02 & ống tràn sự cố T02 → T03',
    categoryId: 'process',
    categoryLabel: 'Nước công nghệ, tràn & cấp lọc',
    color: '#2563eb',
    material: 'uPVC PN10',
    diameter: 'PVC D60 (đẩy) + PVC D114 (tràn sự cố có lược rác 8mm)',
    routeFromTo: 'Bơm WP02-A/B (Bể điều hòa T02) → Bể thiếu khí Anoxic T03',
    elevationZone: 'Nội bộ vách T02/T03 (cốt -0,45m & tràn -0,72m)',
    flowSpec: 'Q_tb = 2,20 m³/h (24/24h, biến tần ổn định tải sinh học)',
    summary:
      'Cấp lưu lượng đều đặn từ bể điều hòa T02 sang bể Anoxic T03 nhằm ổn định tải hữu cơ cho cụm sinh học MBBR, kèm ống tràn sự cố D114 gắn lược chắn giá thể 8mm.',
    cameraPos: [4.8, 2.2, -4.6],
    cameraTarget: [3.3, -0.9, -1.2],
  },
  {
    id: 'PIPE_T03_T04',
    code: 'P-OF34',
    name: 'Ống tự chảy tràn sinh học T03 → T04 (Bỏ bơm WP03)',
    categoryId: 'process',
    categoryLabel: 'Nước công nghệ, tràn & cấp lọc',
    color: '#2563eb',
    material: 'uPVC PN10 + Lược chắn giá thể Inox 8mm',
    diameter: 'PVC D114 / D140',
    routeFromTo: 'Bể thiếu khí Anoxic T03 (WL 2,95m) → Bể hiếu khí MBBR T04 (WL 2,90m)',
    elevationZone: 'Xuyên vách ngăn T03/T04 (cốt -0,82m)',
    flowSpec: 'Tự chảy thủy lực ΔH = 50mm · Tiết kiệm 9,60 kWh/ngày',
    summary:
      'Cập nhật theo thuyết minh 12.11: thay thế hoàn toàn bơm trung chuyển WP03 bằng tuyến ống tự chảy tràn đường kính lớn có lưới chắn giá thể MBBR 8mm phía T04.',
    cameraPos: [5.4, 1.8, 3.8],
    cameraTarget: [3.45, -1.0, 0.85],
  },
  {
    id: 'PIPE_NITRATE',
    code: 'P-NR04',
    name: 'Tuyến bơm nội tuần hoàn Nitrate WP04 (T04 → T03)',
    categoryId: 'process',
    categoryLabel: 'Nước công nghệ, tràn & cấp lọc',
    color: '#2563eb',
    material: 'uPVC PN10',
    diameter: 'DN50 (PVC D60)',
    routeFromTo: 'Bơm WP04-A/B (Bể hiếu khí T04) → Bể thiếu khí Anoxic T03',
    elevationZone: 'Nội bộ cụm sinh học (cốt -0,42m)',
    flowSpec: 'Q = 3,0 m³/h (150–200% Q_in) · Khử Nitơ tổng T-N < 15 mg/l',
    summary:
      'Bơm tuần hoàn dịch hỗn hợp giàu Nitrate (NO₃⁻) từ cuối ngăn hiếu khí T04 ngược về đầu bể Anoxic T03 để thực hiện quá trình khử Nitrat hóa thành khí N₂.',
    cameraPos: [4.2, 2.2, 4.4],
    cameraTarget: [2.8, -0.9, 0.65],
  },
  {
    id: 'PIPE_T04_T05',
    code: 'P-OF45',
    name: 'Ống tự chảy tràn T04 → Ống trung tâm bể lắng T05',
    categoryId: 'process',
    categoryLabel: 'Nước công nghệ, tràn & cấp lọc',
    color: '#2563eb',
    material: 'uPVC PN10 + Lược chắn giá thể Inox 8mm',
    diameter: 'PVC D114',
    routeFromTo: 'Bể hiếu khí MBBR T04 → Ống lắng trung tâm D500 bể T05',
    elevationZone: 'Xuyên vách ngăn T04/T05 (cốt -0,87m)',
    flowSpec: 'Tự chảy thủy lực ΔH = 50mm · Châm PAC tại điểm hòa trộn',
    summary:
      'Dẫn dịch bùn hoạt tính từ bể MBBR T04 (giữ lại giá thể bằng lược khe 8mm) đi vào ống phân phối trung tâm của bể lắng sinh học T05.',
    cameraPos: [1.5, 2.1, 4.6],
    cameraTarget: [0.4, -1.0, 1.1],
  },
  {
    id: 'PIPE_RAS',
    code: 'P-RAS05',
    name: 'Tuyến tuần hoàn bùn hoạt tính RAS (WP05: T05 → T03)',
    categoryId: 'raw',
    categoryLabel: 'Nước thải thô, bùn & rửa lọc',
    color: '#b45309',
    material: 'uPVC PN10',
    diameter: 'DN50 (PVC D60)',
    routeFromTo: 'Bơm bùn WP05-A/B (Đáy phễu T05) → Bể thiếu khí Anoxic T03',
    elevationZone: 'Nội bộ cụm bể (cốt -0,36m dưới nắp bể)',
    flowSpec: 'Tuần hoàn sinh khối 50–100% Q duy trì MLSS ổn định',
    summary:
      'Hút bùn hoạt tính lắng tại phễu đáy T05 tuần hoàn về bể Anoxic T03 để duy trì mật độ vi sinh vật xử lý BOD và Nitơ ổn định trong cụm A-O/MBBR.',
    cameraPos: [2.2, 2.6, 4.4],
    cameraTarget: [1.9, -0.7, 0.45],
  },
  {
    id: 'PIPE_WAS',
    code: 'P-WAS05',
    name: 'Nhánh xả bùn dư WAS (WP05: T05 → T06)',
    categoryId: 'raw',
    categoryLabel: 'Nước thải thô, bùn & rửa lọc',
    color: '#b45309',
    material: 'uPVC PN10',
    diameter: 'DN50 (PVC D60)',
    routeFromTo: 'Ngã ba van phân dòng WP05 (T05) → Bể chứa bùn T06',
    elevationZone: 'Nội bộ cụm bể (cốt -0,36m)',
    flowSpec: 'Xả bùn dư định kỳ kiểm soát tuổi bùn SRT',
    summary:
      'Nhánh trích xả bùn dư từ đầu đẩy bơm WP05 qua van khóa tay quay về bể chứa và phân hủy bùn T06 khi nồng độ bùn sinh học tăng cao.',
    cameraPos: [-1.2, 2.2, 4.2],
    cameraTarget: [-1.2, -0.8, 0.35],
  },
  {
    id: 'PIPE_T06_OVERFLOW',
    code: 'P-SUP06',
    name: 'Ống hồi lưu nước tách bùn T06 → T01-B',
    categoryId: 'raw',
    categoryLabel: 'Nước thải thô, bùn & rửa lọc',
    color: '#b45309',
    material: 'uPVC PN10',
    diameter: 'PVC D114',
    routeFromTo: 'Bể chứa bùn T06 → Hồi lưu về ngăn T01-B',
    elevationZone: 'Xuyên vách T06/T01-B (cốt -0,85m → -1,95m)',
    flowSpec: 'Tự chảy hồi lưu nước trong tách bùn xử lý lại',
    summary:
      'Thu nước trong bề mặt sau quá trình lắng nén bùn tại T06 quay ngược lại ngăn T01-B để xử lý triệt để, đảm bảo không thất thoát cặn lơ lửng.',
    cameraPos: [-5.6, 1.9, 3.6],
    cameraTarget: [-3.7, -1.2, 0.0],
  },
  {
    id: 'PIPE_T05_T07A',
    code: 'P-OF57',
    name: 'Ống thu nước trong máng răng cưa T05 → T07A',
    categoryId: 'process',
    categoryLabel: 'Nước công nghệ, tràn & cấp lọc',
    color: '#2563eb',
    material: 'uPVC PN10',
    diameter: 'PVC D114',
    routeFromTo: 'Máng tràn răng cưa bể lắng T05 → Bể trung gian T07A',
    elevationZone: 'Xuyên vách nội bộ T05 → T07A (cốt -0,96m)',
    flowSpec: 'Tự chảy thủy lực · TSS sau lắng < 15 mg/l',
    summary:
      'Dẫn nước trong thu đều qua máng tràn răng cưa hình chữ V của bể lắng sinh học T05 sang bể đệm trung gian T07A cấp nguồn cho bơm lọc áp lực.',
    cameraPos: [-2.1, 2.2, 3.0],
    cameraTarget: [-2.0, -1.0, -0.15],
  },
  {
    id: 'PIPE_FILTER_SUCTION',
    code: 'P-FS07',
    name: 'Tuyến hút chống e khí cấp bơm lọc áp lực FP07A',
    categoryId: 'process',
    categoryLabel: 'Nước công nghệ, tràn & cấp lọc',
    color: '#2563eb',
    material: 'uPVC PN10 + Van chặn + Khớp nối mềm chống rung',
    diameter: 'DN50 (PVC D60)',
    routeFromTo: 'Bể đệm T07A → Mương KT (Z=-2,89m) → Rãnh âm sàn Nhà ĐH → Bơm FP07A-A/B',
    elevationZone: 'Đi thấp liên tục (-0,50m → -0,26m → -0,14m → +0,20m)',
    flowSpec: 'Không có cổ ngỗng ngược (anti-airlock) · 02 nhánh bơm A/B',
    summary:
      'Thiết kế đi thấp hoàn toàn từ bể T07A qua mương kỹ thuật vào rãnh sàn âm có nắp lưới nhà điều hành rồi nối đồng trục thẳng vào cửa hút bơm ly tâm FP07A-A/B, loại bỏ hoàn toàn nguy cơ e khí.',
    cameraPos: [3.2, 2.5, -1.2],
    cameraTarget: [-0.4, -0.1, -3.9],
  },
  {
    id: 'PIPE_FILTER_DISCHARGE',
    code: 'P-FD07',
    name: 'Cụm ống đẩy & van phân phối cấp 02 bồn lọc áp lực FT07',
    categoryId: 'process',
    categoryLabel: 'Nước công nghệ, tràn & cấp lọc',
    color: '#2563eb',
    material: 'uPVC PN10 + Van 1 chiều + Van khóa',
    diameter: 'DN50 (PVC D60)',
    routeFromTo: 'Cửa đẩy bơm FP07A-A/B → Ống góp chung → Cửa đỉnh bồn lọc FT07-A/B',
    elevationZone: 'Đi nổi trong Nhà điều hành (cốt +0,34m → +1,88m)',
    flowSpec: 'Áp lực làm việc 1,5–2,5 bar · Vận hành luân phiên/song song',
    summary:
      'Tổ hợp ống đẩy nổi lắp đầy đủ van một chiều, van khóa cách ly từng bơm và từng cột lọc, phân phối nước đồng đều vào cửa đỉnh hai bồn lọc đa vật liệu FT07-A và FT07-B.',
    cameraPos: [1.6, 2.3, -2.5],
    cameraTarget: [-0.2, 1.15, -5.9],
  },
  {
    id: 'PIPE_POST_FILTER',
    code: 'P-CL07',
    name: 'Tuyến nước sạch sau lọc FT07 → Đồng hồ FM07B → T07B',
    categoryId: 'clean',
    categoryLabel: 'Nước sạch sau lọc & đầu ra Cột A',
    color: '#06b6d4',
    material: 'uPVC PN10 + Đồng hồ lưu lượng FM07B',
    diameter: 'DN50 (PVC D60)',
    routeFromTo: 'Đáy 02 bồn lọc FT07-A/B → Treo trần +2,52m → Mương KT → Bể khử trùng T07B',
    elevationZone: 'Treo trần +2,52m → Mương Z=-2,79m (bậc chuyển Y=-0,22m dưới trục điện)',
    flowSpec: 'Nước sau lọc TSS < 4 mg/l · Đưa sang bể khử trùng Chlorine T07B',
    summary:
      'Thu nước sạch từ đáy hai bồn lọc áp lực qua đồng hồ đo lưu lượng ngang tầm mắt FM07B, đi trên giá treo trần thoáng lối đi, hạ xuống mương kỹ thuật và luồn gọn dưới trục cáp điện 380V (Y=-0,22m) vào bể T07B.',
    cameraPos: [3.2, 3.0, -1.6],
    cameraTarget: [0.1, 0.8, -4.1],
  },
  {
    id: 'PIPE_BACKWASH',
    code: 'P-BW07',
    name: 'Tuyến xả rửa lọc ngược FT07 (đi nổi sát tường → T01-B)',
    categoryId: 'raw',
    categoryLabel: 'Nước thải thô, bùn & rửa lọc',
    color: '#b45309',
    material: 'uPVC PN10 + Kẹp treo Inox 304 sát tường',
    diameter: 'DN40 (PVC D48)',
    routeFromTo: 'Cửa rửa ngược sau bồn FT07-A/B → Đi nổi sát vách Bắc & Đông → Hạ tại giáp mương → T01-B',
    elevationZone: 'Đi nổi cốt +1,72m sát tường Nhà ĐH → Tầng sâu mương Y=-0,59m',
    flowSpec: 'Rửa lọc định kỳ · Dễ kiểm tra rò rỉ, không chôn âm dưới sàn phòng máy',
    summary:
      'Bố trí đi nổi sát tường Bắc và tường Đông trong phòng máy xử lý nước thải bằng đai kẹp Inox 304 chắc chắn, chỉ chuyển hướng đi xuống và âm vào tầng đáy mương kỹ thuật ngay sát vách giáp mương để hồi về ngăn T01-B.',
    cameraPos: [4.6, 2.7, -2.5],
    cameraTarget: [0.9, 1.0, -5.8],
  },
  {
    id: 'PIPE_EFFLUENT',
    code: 'P-OUT07B',
    name: 'Tuyến xả nước sạch đạt QCVN 14 Cột A (T07B → HG-02)',
    categoryId: 'clean',
    categoryLabel: 'Nước sạch sau lọc & đầu ra Cột A',
    color: '#06b6d4',
    material: 'uPVC PN10 / HDPE bảo vệ',
    diameter: 'DN50 / DN65 (PVC D60)',
    routeFromTo: 'Bơm WP07B-A/B (T07B) → Mương KT dọc mặt T02–T03 → Hố ga quan trắc HG-02',
    elevationZone: 'Mương kỹ thuật cốt -0,30m (Z = -2,46m, dưới trục cáp điện 145mm)',
    flowSpec: 'Đạt QCVN 14:2025/BTNMT Cột A · Xả vào cống chung D600',
    summary:
      'Dẫn nước sạch đã khử trùng đạt chuẩn QCVN 14 Cột A từ bể T07B chạy dọc mương kỹ thuật về phía Đông (hướng T02 → T03) để ra hố ga lấy mẫu HG-02 và đấu nối vào cống khu vực D600.',
    cameraPos: [4.8, 2.5, 1.5],
    cameraTarget: [2.4, -0.4, -2.4],
  },
  {
    id: 'PIPE_AIR_HOT',
    code: 'P-AIRH',
    name: 'Ống góp khí nóng Inox 304 (AB04-A/B → Cửa mương)',
    categoryId: 'inox',
    categoryLabel: 'Ống góp khí nóng Inox 304',
    color: '#eab308',
    material: 'Inox 304 chịu nhiệt ~75–90°C (màu vàng đồng dễ nhận diện)',
    diameter: 'SUS304 D80 / D90',
    routeFromTo: '02 Máy thổi khí Root Blower AB04-A/B → Ống góp vách Bắc/Đông → Mặt bích chuyển HDPE',
    elevationZone: 'Đi nổi cốt +1,68m → +2,28m trên giá đỡ vách Bắc/Đông Nhà ĐH',
    flowSpec: 'Q_khí = 2,2–2,8 m³/phút · Van 1 chiều + Van khóa từng máy',
    summary:
      'Đoạn ống chịu nhiệt cao bằng Inox 304 ngay sau máy thổi khí AB04 giúp tản nhiệt khí nén trước khi chuyển sang đường ống HDPE tại mặt bích bắt bu-lông cốt +1,15m ngay cửa mương kỹ thuật.',
    cameraPos: [3.2, 3.2, -2.5],
    cameraTarget: [-0.5, 1.9, -6.6],
  },
  {
    id: 'PIPE_AIR_DIST',
    code: 'P-AIRD',
    name: 'Hệ thống ống phân phối khí nén sục khí (T02, T04, T06)',
    categoryId: 'air',
    categoryLabel: 'Khí nén phân phối sục khí',
    color: '#ec4899',
    material: 'HDPE PN10',
    diameter: 'HDPE D60 (trục chính) & D25 (nhánh T06)',
    routeFromTo: 'Mặt bích chuyển đổi cửa mương → Mương KT (Z=-2,69m) → 21 đĩa khí T02, T04, T06',
    elevationZone: 'Tầng 3 mương KT (Y=-0,375m) → Giàn phân phối đáy bể',
    flowSpec: 'Cấp khí hòa tan DO 2–4 mg/l cho T04 MBBR, khuấy T02 & tiêu hủy bùn T06',
    summary:
      'Phân phối khí nén đều đến 21 đĩa thổi khí tinh/thô tại 3 bể T02, T04 và T06; mỗi nhánh đều bố trí van chỉnh lưu lượng riêng giúp cân bằng oxy hòa tan.',
    cameraPos: [3.8, 2.5, 1.8],
    cameraTarget: [0.6, -1.0, -1.6],
  },
  {
    id: 'PIPE_ODOR',
    code: 'P-ODOR',
    name: 'Hệ thống thu gom khí mùi khép kín 100% (T01–T07B → QH → BH)',
    categoryId: 'odor',
    categoryLabel: 'Thu gom khí mùi 100% về tháp BH',
    color: '#9333ea',
    material: 'HDPE / uPVC kháng ăn mòn H₂S',
    diameter: 'D114 / D90 (trục chính) & D60 (nhánh từng ngăn)',
    routeFromTo: 'Toàn bộ ngăn T01-A, T01-B, T02, T03, T04, T05, T06, T07A, T07B → Quạt QH → Tháp BH',
    elevationZone: 'Tầng 4 mương KT (Z=-2,99m, Y=-0,49m) → Vào thẳng tâm quạt QH (+0,36m)',
    flowSpec: 'Hút âm áp khép kín 100% · Không xả khí mùi trực tiếp ra môi trường',
    summary:
      'Thu gom triệt để 100% khí thải và khí mùi từ toàn bộ các ngăn bể dưới nắp đan về trục góp tầng 4, đi thấp tổn thất nhỏ vào tâm quạt ly tâm QH (có nhánh xả nước ngưng) để xử lý hóa chất trong tháp hấp thụ BH.',
    cameraPos: [4.6, 2.4, -1.4],
    cameraTarget: [0.4, -0.35, -3.3],
  },
  {
    id: 'PIPE_CHEM_MOLASSES',
    code: 'P-CH01',
    name: 'Tuyến hóa chất ĐL-01: Mật rỉ đường → T03 Anoxic',
    categoryId: 'chemical',
    categoryLabel: '04 tuyến châm hóa chất độc lập',
    color: '#10b981',
    material: 'HDPE D25 độc lập · Vòng nhận diện màu Nâu',
    diameter: 'HDPE D25',
    routeFromTo: 'Bồn ChT01 / Bơm ĐL-01 → Giá 4 tầng (Tầng 1) → Cửa mương → Bể T03',
    elevationZone: 'Giá đỡ Z=-4,46m (Y=+0,38m) → Khay hóa chất mương (Y=-0,175m)',
    flowSpec: '1,584 kg/ngày (0,03 kg/m³) · Bổ sung nguồn Carbon cho khử Nitơ',
    summary:
      'Tuyến ống riêng biệt cấp mật rỉ đường từ bơm định lượng ĐL-01 vào ngăn thiếu khí T03, bố trí độc lập trên tầng 1 giá Inox và khay cao tầng 1 trong mương kỹ thuật.',
    cameraPos: [2.6, 2.2, -1.4],
    cameraTarget: [0.5, 0.1, -3.5],
  },
  {
    id: 'PIPE_CHEM_PAC',
    code: 'P-CH04',
    name: 'Tuyến hóa chất ĐL-04: Keo tụ PAC 30% → T04/T05',
    categoryId: 'chemical',
    categoryLabel: '04 tuyến châm hóa chất độc lập',
    color: '#10b981',
    material: 'HDPE D25 độc lập · Vòng nhận diện màu Cam',
    diameter: 'HDPE D25',
    routeFromTo: 'Bồn ChT04 / Bơm ĐL-04 → Giá 4 tầng (Tầng 2) → Mương KT → Ống tràn T04→T05',
    elevationZone: 'Giá đỡ Z=-4,46m (Y=+0,47m) → Khay hóa chất mương (Y=-0,175m)',
    flowSpec: '1,320 kg/ngày (0,025 kg/m³) · Kết tủa Phốt pho T-P < 3,5 mg/l',
    summary:
      'Châm trực tiếp dung dịch keo tụ PAC 30% ngay điểm hòa trộn trên ống tràn T04 → T05 giúp tăng hiệu quả lắng bông bùn và khử Phốt pho tổng đạt Cột A.',
    cameraPos: [1.8, 2.2, -1.2],
    cameraTarget: [-0.3, 0.1, -3.5],
  },
  {
    id: 'PIPE_CHEM_NA2CO3',
    code: 'P-CH03',
    name: 'Tuyến hóa chất ĐL-03: Bù kiềm Na₂CO₃ → T04 MBBR',
    categoryId: 'chemical',
    categoryLabel: '04 tuyến châm hóa chất độc lập',
    color: '#10b981',
    material: 'HDPE D25 độc lập · Vòng nhận diện màu Xám bạc',
    diameter: 'HDPE D25',
    routeFromTo: 'Bồn ChT03 / Bơm ĐL-03 → Giá 4 tầng (Tầng 3) → Mương KT → Bể T04',
    elevationZone: 'Giá đỡ Z=-4,46m (Y=+0,56m) → Khay hóa chất mương (Y=-0,175m)',
    flowSpec: '0,792 kg/ngày (0,015 kg/m³) · Ổn định pH 7,0–7,5 cho Nitrat hóa',
    summary:
      'Đi tách biệt hoàn toàn với tuyến PAC axit để chống kết tủa chéo, cung cấp độ kiềm ổn định cho quá trình Nitrat hóa mạnh trong bể hiếu khí T04.',
    cameraPos: [2.2, 2.2, -1.2],
    cameraTarget: [0.1, 0.15, -3.5],
  },
  {
    id: 'PIPE_CHEM_CHLORINE',
    code: 'P-CH02',
    name: 'Tuyến hóa chất ĐL-02: Chlorine 70% → T07B & Tháp BH',
    categoryId: 'chemical',
    categoryLabel: '04 tuyến châm hóa chất độc lập',
    color: '#10b981',
    material: 'HDPE D25 độc lập · Vòng nhận diện màu Xanh ngọc',
    diameter: 'HDPE D25',
    routeFromTo: 'Bồn ChT02 / Bơm ĐL-02 → Tầng 4 → Bể khử trùng T07B & nhánh treo +2,12m vào tháp BH',
    elevationZone: 'Giá tầng 4 (Y=+0,65m) · Nhánh BH đi cao +2,12m thoáng lối đi',
    flowSpec: '0,528 kg/ngày (0,01 kg/m³) · Coliform < 1.200 MPN/100ml',
    summary:
      'Cấp dung dịch Chlorine khử trùng vào đầu vào bể tiếp xúc T07B đồng thời trích nhánh đi cao +2,12m cấp dung dịch hấp thụ H₂S/NH₃ cho bể đáy tháp khử mùi BH.',
    cameraPos: [1.6, 2.4, -1.8],
    cameraTarget: [-0.2, 0.7, -4.0],
  },
  {
    id: 'PIPE_ELECTRICAL',
    code: 'P-EL380',
    name: 'Hệ thống ống luồn cáp điện 380V/220V (Trục chính sát mặt bể)',
    categoryId: 'electrical',
    categoryLabel: 'Ống luồn cáp điện 380V (sát mặt bể)',
    color: '#dc2626',
    material: 'uPVC chịu lực chống cháy + Hộp nối kín nước IP67',
    diameter: 'D90 (trục chính) & D32/D25 (nhánh thiết bị)',
    routeFromTo: 'Tủ điện EP → Trục khô Tây → Sát vách Nam mương giáp cụm bể XLNT → 09 ngăn bể & Nhà ĐH',
    elevationZone: 'Tầng trên cùng sát mặt bể (Z=-2,48m, Y=-0,085m) & máng tường Bắc (+2,86m)',
    flowSpec: '380V/3P/50Hz · 0 giao cắt ống nước/khí trong mương · 09 hộp nối IP67',
    summary:
      'Trục cáp điện chính trong mương kỹ thuật được bố trí áp sát mặt cụm bể xử lý nước thải (vách Nam Z=-2,48m, cốt -0,085m) để mọi nhánh rẽ qua hộp nối IP67 đi thẳng vào lỗ chờ thành bể và đồng hồ FLOWTECH mà không băng ngang các tuyến ống nước, khí nén, hóa chất hay khí mùi.',
    cameraPos: [-0.4, 2.8, 1.4],
    cameraTarget: [-0.4, -0.2, -2.48],
  },
];

// Table 4.3 from Technical Report 12.11
export const WATER_QUALITY_TABLE: WaterQualityRow[] = [
  {
    parameter: 'COD',
    unit: 'mg/l',
    inlet: '600',
    afterT01: '408',
    afterT02: '326',
    afterT03: '228',
    afterT04: '48',
    afterT05FT07: '36',
    afterT07B: '< 30',
    qcvnLimit: '≤ 80',
    inletVal: 600,
    outletVal: 28,
    limitVal: 80,
  },
  {
    parameter: 'BOD5 (20°C)',
    unit: 'mg/l',
    inlet: '200',
    afterT01: '136',
    afterT02: '102',
    afterT03: '61',
    afterT04: '12',
    afterT05FT07: '8',
    afterT07B: '< 8',
    qcvnLimit: '≤ 30',
    inletVal: 200,
    outletVal: 7,
    limitVal: 30,
  },
  {
    parameter: 'TSS',
    unit: 'mg/l',
    inlet: '150',
    afterT01: '48',
    afterT02: '41',
    afterT03: '37',
    afterT04: '25',
    afterT05FT07: '4',
    afterT07B: '< 4',
    qcvnLimit: '≤ 50',
    inletVal: 150,
    outletVal: 3.5,
    limitVal: 50,
  },
  {
    parameter: 'Amoni (N-NH4+)',
    unit: 'mg/l',
    inlet: '50 (đỉnh 100)',
    afterT01: '50',
    afterT02: '45',
    afterT03: '30',
    afterT04: '3,8',
    afterT05FT07: '2,4',
    afterT07B: '< 2,5',
    qcvnLimit: '≤ 6,0',
    inletVal: 50,
    outletVal: 2.4,
    limitVal: 6.0,
  },
  {
    parameter: 'Tổng Nitơ (T-N)',
    unit: 'mg/l',
    inlet: '70',
    afterT01: '70',
    afterT02: '70',
    afterT03: '21',
    afterT04: '21',
    afterT05FT07: '18',
    afterT07B: '< 15',
    qcvnLimit: '≤ 25',
    inletVal: 70,
    outletVal: 14,
    limitVal: 25,
  },
  {
    parameter: 'Tổng Phốt pho (T-P)',
    unit: 'mg/l',
    inlet: '15',
    afterT01: '13,5',
    afterT02: '13,5',
    afterT03: '12,1',
    afterT04: '10,3',
    afterT05FT07: '3,8',
    afterT07B: '< 3,5',
    qcvnLimit: '≤ 4,0',
    inletVal: 15,
    outletVal: 3.4,
    limitVal: 4.0,
  },
  {
    parameter: 'Coliform',
    unit: 'MPN/100ml',
    inlet: '10^6',
    afterT01: '10^6',
    afterT02: '10^5',
    afterT03: '10^5',
    afterT04: '10^4',
    afterT05FT07: '10^3',
    afterT07B: '< 1.200',
    qcvnLimit: '≤ 3.000',
    inletVal: 1000000,
    outletVal: 1100,
    limitVal: 3000,
  },
];

// Table 5.2 from Technical Report 12.11 (WP03 omitted)
export const POWER_TABLE: PowerItem[] = [
  { stt: 1, name: 'Bơm chìm bùn đáy T01-A', code: 'WP-01A-A/B', runningQty: 1, powerKw: 0.4, hoursPerDay: 0.25, kwhPerDay: 0.1 },
  { stt: 2, name: 'Bơm chìm nước thải T01-B', code: 'WP01B-A/B', runningQty: 1, powerKw: 0.4, hoursPerDay: 24, kwhPerDay: 9.6 },
  { stt: 3, name: 'Bơm chìm điều hòa T02', code: 'WP02-A/B', runningQty: 1, powerKw: 0.4, hoursPerDay: 24, kwhPerDay: 9.6 },
  { stt: 4, name: 'Máy khuấy chìm Anoxic', code: 'MX03', runningQty: 1, powerKw: 0.25, hoursPerDay: 24, kwhPerDay: 6.0 },
  { stt: 5, name: 'Bơm nội tuần hoàn Nitrate', code: 'WP04-A/B', runningQty: 1, powerKw: 0.75, hoursPerDay: 24, kwhPerDay: 18.0 },
  { stt: 6, name: 'Bơm tuần hoàn & xả bùn lắng', code: 'WP05-A/B', runningQty: 1, powerKw: 0.4, hoursPerDay: 24, kwhPerDay: 9.6 },
  { stt: 7, name: 'Bơm ly tâm cấp lọc áp lực', code: 'FP07A-A/B', runningQty: 1, powerKw: 0.9, hoursPerDay: 24, kwhPerDay: 21.6 },
  { stt: 8, name: 'Bơm xả nước sạch T07B', code: 'WP07B-A/B', runningQty: 1, powerKw: 0.75, hoursPerDay: 24, kwhPerDay: 18.0 },
  { stt: 9, name: 'Máy thổi khí Root Blower', code: 'AB04-A/B', runningQty: 1, powerKw: 2.2, hoursPerDay: 24, kwhPerDay: 52.8 },
  { stt: 10, name: '04 Bơm định lượng hóa chất', code: 'ĐL-01..04', runningQty: 4, powerKw: 0.042, hoursPerDay: 24, kwhPerDay: 4.03 },
  { stt: 11, name: 'Quạt hút mùi tháp hấp thụ', code: 'QH', runningQty: 1, powerKw: 1.5, hoursPerDay: 24, kwhPerDay: 36.0 },
  { stt: 12, name: 'Bơm tuần hoàn dung dịch mùi', code: 'DP', runningQty: 1, powerKw: 0.2, hoursPerDay: 24, kwhPerDay: 4.8 },
];

// Table 5.3 from Technical Report 12.11
export const CHEMICAL_TABLE: ChemicalItem[] = [
  {
    stt: 1,
    name: 'Chlorine 70% (Khử trùng & Tháp mùi)',
    tankCode: 'ChT02',
    dosageKgM3: 0.01,
    kgPerDay: 0.528,
    unitPriceVnd: 41000,
    costPerDayVnd: 21648,
    color: '#0d9488',
  },
  {
    stt: 2,
    name: 'PAC 30% (Keo tụ khử Phốt pho)',
    tankCode: 'ChT04',
    dosageKgM3: 0.025,
    kgPerDay: 1.32,
    unitPriceVnd: 14000,
    costPerDayVnd: 18480,
    color: '#ea580c',
  },
  {
    stt: 3,
    name: 'Mật rỉ đường (Nguồn Carbon T03)',
    tankCode: 'ChT01',
    dosageKgM3: 0.03,
    kgPerDay: 1.584,
    unitPriceVnd: 10000,
    costPerDayVnd: 15840,
    color: '#7c3aed',
  },
  {
    stt: 4,
    name: 'Na2CO3 99% (Bù kiềm pH bể T04)',
    tankCode: 'ChT03',
    dosageKgM3: 0.015,
    kgPerDay: 0.792,
    unitPriceVnd: 12000,
    costPerDayVnd: 9504,
    color: '#d97706',
  },
];

export function getEntityInfo(id: string): TankSpec | EquipmentSpec | PipeSpec | null {
  const tank = TANKS.find((t) => t.id === id);
  if (tank) return tank;
  const eq = EQUIPMENT_ITEMS.find((e) => e.id === id);
  if (eq) return eq;
  const pipe = PIPE_ITEMS.find((p) => p.id === id);
  if (pipe) return pipe;
  return null;
}

export function isTankSpec(item: TankSpec | EquipmentSpec | PipeSpec): item is TankSpec {
  return 'wlM' in item;
}

export function isPipeSpec(item: TankSpec | EquipmentSpec | PipeSpec): item is PipeSpec {
  return 'routeFromTo' in item;
}
