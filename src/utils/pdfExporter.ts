import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CHEMICAL_TABLE,
  ConcreteMode,
  EQUIPMENT_ITEMS,
  PIPE_LEGEND,
  POWER_TABLE,
  PROJECT_INFO,
  TANKS,
  ThemeMode,
  WATER_QUALITY_TABLE,
} from '../data/wwtpData';
import { ANNOTATION_CATEGORIES } from '../types/annotations';
import {
  DistanceMeasurement,
  formatDistanceValue,
  formatSignedElevationDelta,
} from '../types/measurements';
import { TechnicalReportExportParams, uint8ArrayToBase64 } from './htmlExporter';

interface JsPDFWithAutoTable extends jsPDF {
  lastAutoTable?: {
    finalY: number;
  };
}

interface CachedUnicodeFonts {
  regular: string;
  bold: string;
}

const CONCRETE_MODE_LABELS: Record<ConcreteMode, string> = {
  xray: 'X-Ray xuyên thấu kết cấu',
  cutaway: 'Cắt dọc trục 7-7',
  solid: 'Bê tông đặc hoàn chỉnh',
};

const THEME_LABELS: Record<ThemeMode, string> = {
  'light-bim': 'Sáng BIM',
  'dark-studio': 'Tối Studio',
};

const COLOR_NAVY: [number, number, number] = [15, 23, 42];
const COLOR_SLATE: [number, number, number] = [51, 65, 85];
const COLOR_MUTED: [number, number, number] = [100, 116, 139];
const COLOR_BORDER: [number, number, number] = [203, 213, 225];
const COLOR_SURFACE: [number, number, number] = [248, 250, 252];
const COLOR_SKY: [number, number, number] = [2, 132, 199];
const COLOR_SKY_SOFT: [number, number, number] = [224, 242, 254];
const COLOR_TEAL: [number, number, number] = [15, 118, 110];
const COLOR_TEAL_SOFT: [number, number, number] = [240, 253, 250];
const COLOR_EMERALD: [number, number, number] = [5, 150, 105];
const COLOR_EMERALD_SOFT: [number, number, number] = [236, 253, 245];
const COLOR_AMBER: [number, number, number] = [180, 83, 9];
const COLOR_RED: [number, number, number] = [220, 38, 38];

let cachedFontsPromise: Promise<CachedUnicodeFonts | null> | null = null;

async function fetchFontBase64(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Không thể tải font ${url} (HTTP ${response.status})`);
  }
  const buffer = await response.arrayBuffer();
  return uint8ArrayToBase64(new Uint8Array(buffer));
}

function loadUnicodeFonts(): Promise<CachedUnicodeFonts | null> {
  if (!cachedFontsPromise) {
    cachedFontsPromise = Promise.all([
      fetchFontBase64('/fonts/DejaVuSans.ttf'),
      fetchFontBase64('/fonts/DejaVuSans-Bold.ttf'),
    ])
      .then(([regular, bold]) => ({ regular, bold }))
      .catch(() => null);
  }
  return cachedFontsPromise;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [100, 116, 139];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [Number.isNaN(r) ? 100 : r, Number.isNaN(g) ? 116 : g, Number.isNaN(b) ? 139 : b];
}

function computeMeasurementSummary(list: DistanceMeasurement[]) {
  if (list.length === 0) {
    return null;
  }
  let total3D = 0;
  let totalHoriz = 0;
  let min3D = Infinity;
  let max3D = -Infinity;
  let maxAbsDy = 0;
  for (const m of list) {
    total3D += m.distanceM;
    totalHoriz += m.horizDistM;
    if (m.distanceM < min3D) min3D = m.distanceM;
    if (m.distanceM > max3D) max3D = m.distanceM;
    const absDy = Math.abs(m.dyM);
    if (absDy > maxAbsDy) maxAbsDy = absDy;
  }
  return {
    count: list.length,
    total3D,
    avg3D: total3D / list.length,
    totalHoriz,
    min3D,
    max3D,
    maxAbsDy,
  };
}

function formatPointCoords(pos: [number, number, number]): string {
  return `(${pos.map((v) => v.toFixed(2)).join(', ')}) m`;
}

function buildFileTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export async function exportTechnicalReportPdf(
  params: TechnicalReportExportParams
): Promise<void> {
  const {
    snapshotDataUrl,
    activePresetLabel,
    concreteMode,
    theme,
    measurements,
    measureUnit,
    annotations,
  } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  }) as JsPDFWithAutoTable;

  const fonts = await loadUnicodeFonts();
  const fontFamily = fonts ? 'DejaVuSans' : 'helvetica';
  if (fonts) {
    doc.addFileToVFS('DejaVuSans.ttf', fonts.regular);
    doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
    doc.addFileToVFS('DejaVuSans-Bold.ttf', fonts.bold);
    doc.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
  }

  doc.setProperties({
    title: `Báo cáo kỹ thuật HTXLNT 52,8 m³/ngày · ${PROJECT_INFO.drawingCode}`,
    subject: `${PROJECT_INFO.itemName} - ${PROJECT_INFO.projectName}`,
    author: PROJECT_INFO.contractor,
    creator: 'Hệ thống mô phỏng BIM/P&ID 3D HTXLNT',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 13;
  const contentWidth = pageWidth - marginX * 2;
  const topSafeY = 16;
  const bottomLimitY = pageHeight - 15;

  const exportedAtLabel = new Date().toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  let y = 0;

  const setFont = (style: 'normal' | 'bold', size: number, color: [number, number, number]) => {
    doc.setFont(fontFamily, style);
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimitY) {
      doc.addPage();
      y = topSafeY;
    }
  };

  const drawSectionHeader = (
    numberLabel: string,
    title: string,
    rightMeta?: string,
    accent: [number, number, number] = COLOR_SKY
  ) => {
    ensureSpace(16);
    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.rect(marginX, y, 2.2, 6.2, 'F');

    setFont('bold', 10.5, COLOR_NAVY);
    doc.text(`${numberLabel}. ${title}`, marginX + 4.5, y + 4.5);

    if (rightMeta) {
      setFont('normal', 7.5, COLOR_MUTED);
      doc.text(rightMeta, marginX + contentWidth, y + 4.4, { align: 'right' });
    }

    doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
    doc.setLineWidth(0.25);
    doc.line(marginX, y + 7.4, marginX + contentWidth, y + 7.4);
    y += 10.2;
  };

  // =========================================================================
  // COVER HEADER BANNER (PAGE 1)
  // =========================================================================
  const bannerHeight = 29;
  doc.setFillColor(COLOR_NAVY[0], COLOR_NAVY[1], COLOR_NAVY[2]);
  doc.rect(0, 0, pageWidth, bannerHeight, 'F');

  // Accent bar below header
  doc.setFillColor(COLOR_SKY[0], COLOR_SKY[1], COLOR_SKY[2]);
  doc.rect(0, bannerHeight, pageWidth, 1.4, 'F');

  // Left title stack
  setFont('bold', 7.5, [125, 211, 252]);
  doc.text(`HỒ SƠ KỸ THUẬT & NGHIỆM THU MÔ HÌNH 3D · MÃ ${PROJECT_INFO.drawingCode}`, marginX, 8.5);

  setFont('bold', 13.5, [255, 255, 255]);
  doc.text('HỆ THỐNG XỬ LÝ NƯỚC THẢI SINH HOẠT 52,8 m³/NGÀY', marginX, 15.8);

  setFont('normal', 8.2, [203, 213, 225]);
  doc.text(
    `${PROJECT_INFO.projectName} · ${PROJECT_INFO.address}`,
    marginX,
    21.8
  );

  setFont('normal', 7.3, [148, 163, 184]);
  doc.text(
    `Xuất báo cáo lúc: ${exportedAtLabel} · Hồ sơ kỹ thuật ${PROJECT_INFO.drawingCode}`,
    marginX,
    26.4
  );

  // Right compliance badge
  const badgeW = 41;
  const badgeH = 12.5;
  const badgeX = pageWidth - marginX - badgeW;
  const badgeY = 7.5;
  doc.setFillColor(6, 78, 59);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.3);
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.8, 1.8, 'FD');
  setFont('bold', 7.3, [167, 243, 208]);
  doc.text('QCVN 14:2025/BTNMT', badgeX + badgeW / 2, badgeY + 5, { align: 'center' });
  setFont('bold', 8.5, [255, 255, 255]);
  doc.text('ĐẠT CHUẨN CỘT A', badgeX + badgeW / 2, badgeY + 9.8, { align: 'center' });

  y = bannerHeight + 6.5;

  // =========================================================================
  // SECTION 01: PROJECT INFORMATION & KPI CARDS
  // =========================================================================
  drawSectionHeader('01', 'Thông Tin Dự Án & Chỉ Tiêu Thiết Kế Chính', `Mã hồ sơ: ${PROJECT_INFO.drawingCode}`);

  // 2-column project metadata box
  const infoRows: [string, string, string, string][] = [
    ['Dự án:', PROJECT_INFO.projectName, 'Chủ đầu tư:', PROJECT_INFO.investor],
    ['Hạng mục:', PROJECT_INFO.itemName, 'Nhà thầu:', PROJECT_INFO.contractor],
    ['Địa điểm:', PROJECT_INFO.address, 'Mã bản vẽ:', `${PROJECT_INFO.drawingCode} · Qxl = ${PROJECT_INFO.qxl}`],
    [
      'Công suất:',
      `${PROJECT_INFO.peakCapacity} (Danh định ${PROJECT_INFO.nominalCapacity})`,
      'Kết cấu bể:',
      `${PROJECT_INFO.tankOuterDims} (${PROJECT_INFO.slabElevations})`,
    ],
  ];

  const colHalfW = contentWidth / 2;
  const infoRowH = 6.2;
  const infoBoxH = infoRows.length * infoRowH + 3.2;

  doc.setFillColor(COLOR_SURFACE[0], COLOR_SURFACE[1], COLOR_SURFACE[2]);
  doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, y, contentWidth, infoBoxH, 1.5, 1.5, 'FD');

  let rowY = y + 4.8;
  for (let i = 0; i < infoRows.length; i++) {
    const [l1, v1, l2, v2] = infoRows[i];
    if (i > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.18);
      doc.line(marginX + 2.5, rowY - 4.1, marginX + contentWidth - 2.5, rowY - 4.1);
    }
    setFont('bold', 7.2, COLOR_MUTED);
    doc.text(l1, marginX + 3, rowY);
    setFont('normal', 7.3, COLOR_NAVY);
    const v1Text = doc.splitTextToSize(v1, colHalfW - 22)[0] ?? v1;
    doc.text(v1Text, marginX + 19.5, rowY);

    setFont('bold', 7.2, COLOR_MUTED);
    doc.text(l2, marginX + colHalfW + 2, rowY);
    setFont('normal', 7.3, COLOR_NAVY);
    const v2Text = doc.splitTextToSize(v2, colHalfW - 22)[0] ?? v2;
    doc.text(v2Text, marginX + colHalfW + 19.5, rowY);

    rowY += infoRowH;
  }
  y += infoBoxH + 3.8;

  // 4 KPI Cards
  const kpiGap = 3;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiH = 16.5;
  const kpiCards: {
    label: string;
    value: string;
    sub: string;
    accent: [number, number, number];
  }[] = [
    {
      label: 'CÔNG SUẤT THIẾT KẾ',
      value: '52,8 m³/ngày',
      sub: 'Qxl = 2,20 m³/h (24/24h)',
      accent: COLOR_SKY,
    },
    {
      label: 'CHUẨN NƯỚC & KHÍ MÙI',
      value: 'QCVN 14 Cột A',
      sub: `Khí: ${PROJECT_INFO.odorStandard}`,
      accent: COLOR_EMERALD,
    },
    {
      label: 'ĐIỆN NĂNG (BỎ WP03)',
      value: `${PROJECT_INFO.totalPowerKwh.toFixed(2).replace('.', ',')} kWh/ng`,
      sub: `Tiết kiệm ${PROJECT_INFO.savedPowerWP03.toFixed(2).replace('.', ',')} kWh/ngày`,
      accent: COLOR_NAVY,
    },
    {
      label: 'ĐO 3D & HÓA CHẤT',
      value: `${measurements.length} đo · ${annotations.length} ghim`,
      sub: `HC: ${PROJECT_INFO.totalChemVnd.toLocaleString('vi-VN')} đ/ngày`,
      accent: COLOR_TEAL,
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
    doc.setLineWidth(0.25);
    doc.roundedRect(cx, y, kpiW, kpiH, 1.5, 1.5, 'FD');

    doc.setFillColor(card.accent[0], card.accent[1], card.accent[2]);
    doc.rect(cx, y, kpiW, 1.3, 'F');

    setFont('bold', 6.3, COLOR_MUTED);
    doc.text(card.label, cx + 2.6, y + 5.2);

    setFont('bold', 9.2, card.accent);
    doc.text(card.value, cx + 2.6, y + 10.4);

    setFont('normal', 6.4, COLOR_SLATE);
    doc.text(card.sub, cx + 2.6, y + 14.3);
  });

  y += kpiH + 6.5;

  // =========================================================================
  // SECTION 02: 3D MODEL SCREENSHOT & PIPE COLOR LEGEND
  // =========================================================================
  drawSectionHeader(
    '02',
    'Ảnh Chụp Hiện Trạng Mô Hình 3D',
    `${activePresetLabel} · ${CONCRETE_MODE_LABELS[concreteMode]} · ${THEME_LABELS[theme]}`
  );

  if (snapshotDataUrl) {
    const framePad = 2.2;
    const maxImgW = contentWidth - framePad * 2;
    const maxImgH = 98;
    let drawW = maxImgW;
    let drawH = (maxImgW * 9) / 16;

    try {
      const props = doc.getImageProperties(snapshotDataUrl);
      if (props.width > 0 && props.height > 0) {
        const aspect = props.width / props.height;
        drawW = maxImgW;
        drawH = drawW / aspect;
        if (drawH > maxImgH) {
          drawH = maxImgH;
          drawW = drawH * aspect;
        }
      }
    } catch {
      // Fallback to 16:9 aspect ratio
    }

    const frameH = drawH + framePad * 2 + 5.5;
    ensureSpace(frameH + 18);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, y, contentWidth, frameH, 1.8, 1.8, 'FD');

    const imgX = marginX + (contentWidth - drawW) / 2;
    const imgY = y + framePad;
    const imgFormat = snapshotDataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
    doc.addImage(snapshotDataUrl, imgFormat, imgX, imgY, drawW, drawH, undefined, 'FAST');

    setFont('normal', 7.1, COLOR_MUTED);
    doc.text(
      `Góc nhìn: ${activePresetLabel} · Chế độ kết cấu: ${CONCRETE_MODE_LABELS[concreteMode]} · Chụp trực tiếp từ mô hình 3D WebGL`,
      marginX + contentWidth / 2,
      imgY + drawH + 4.3,
      { align: 'center' }
    );

    y += frameH + 3.2;
  } else {
    doc.setFillColor(COLOR_SURFACE[0], COLOR_SURFACE[1], COLOR_SURFACE[2]);
    doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
    doc.roundedRect(marginX, y, contentWidth, 14, 1.5, 1.5, 'FD');
    setFont('normal', 8, COLOR_MUTED);
    doc.text(
      'Không thể thu nhận ảnh chụp từ khung nhìn 3D tại thời điểm xuất báo cáo.',
      marginX + contentWidth / 2,
      y + 8.5,
      { align: 'center' }
    );
    y += 17;
  }

  // Pipe Color Legend compact grid (3 columns)
  const legendCols = 3;
  const legendColW = contentWidth / legendCols;
  const legendRowsCount = Math.ceil(PIPE_LEGEND.length / legendCols);
  const legendBoxH = legendRowsCount * 5.2 + 4;
  ensureSpace(legendBoxH + 4);

  doc.setFillColor(COLOR_SURFACE[0], COLOR_SURFACE[1], COLOR_SURFACE[2]);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.roundedRect(marginX, y, contentWidth, legendBoxH, 1.2, 1.2, 'FD');

  PIPE_LEGEND.forEach((item, i) => {
    const col = i % legendCols;
    const row = Math.floor(i / legendCols);
    const lx = marginX + 3 + col * legendColW;
    const ly = y + 4.4 + row * 5.2;
    const [r, g, b] = hexToRgb(item.color);
    doc.setFillColor(r, g, b);
    doc.roundedRect(lx, ly - 2.3, 4.2, 2.2, 0.5, 0.5, 'F');
    setFont('normal', 6.8, COLOR_SLATE);
    doc.text(item.label, lx + 5.8, ly);
  });

  y += legendBoxH + 6.5;

  // =========================================================================
  // SECTION 03: 3D MEASUREMENT STATISTICS & DETAILED TABLE
  // =========================================================================
  const measureStats = computeMeasurementSummary(measurements);
  drawSectionHeader(
    '03',
    'Bảng Thống Kê Kết Quả Đo Khoảng Cách 3D',
    `Tổng số: ${measurements.length} phép đo · Đơn vị: ${measureUnit}`,
    COLOR_TEAL
  );

  if (measureStats && measurements.length > 0) {
    // Measurement summary statistics strip (5 boxes)
    const statItems = [
      { label: 'SỐ PHÉP ĐO', val: `${measureStats.count} tuyến` },
      { label: 'TỔNG CHIỀU DÀI 3D', val: formatDistanceValue(measureStats.total3D, measureUnit) },
      { label: 'TRUNG BÌNH 3D', val: formatDistanceValue(measureStats.avg3D, measureUnit) },
      {
        label: 'NGẮN / DÀI NHẤT',
        val: `${formatDistanceValue(measureStats.min3D, measureUnit)} / ${formatDistanceValue(measureStats.max3D, measureUnit)}`,
      },
      { label: 'CHÊNH CAO MAX |ΔY|', val: formatDistanceValue(measureStats.maxAbsDy, measureUnit) },
    ];

    const sGap = 2.2;
    const sW = (contentWidth - sGap * (statItems.length - 1)) / statItems.length;
    const sH = 12.5;
    ensureSpace(sH + 22);

    statItems.forEach((st, idx) => {
      const sx = marginX + idx * (sW + sGap);
      doc.setFillColor(COLOR_TEAL_SOFT[0], COLOR_TEAL_SOFT[1], COLOR_TEAL_SOFT[2]);
      doc.setDrawColor(153, 246, 228);
      doc.setLineWidth(0.25);
      doc.roundedRect(sx, y, sW, sH, 1.3, 1.3, 'FD');

      setFont('bold', 5.8, COLOR_TEAL);
      doc.text(st.label, sx + 2, y + 4.3);

      setFont('bold', 7.4, COLOR_NAVY);
      const valText = doc.splitTextToSize(st.val, sW - 3.5)[0] ?? st.val;
      doc.text(valText, sx + 2, y + 9.6);
    });

    y += sH + 3.5;

    const measureBody = measurements.map((m) => [
      `M${m.index}`,
      `${m.p1.zoneLabel}\n${formatPointCoords(m.p1.position)}`,
      `${m.p2.zoneLabel}\n${formatPointCoords(m.p2.position)}`,
      formatDistanceValue(m.distanceM, measureUnit),
      formatDistanceValue(m.horizDistM, measureUnit),
      formatSignedElevationDelta(m.dyM, measureUnit),
      `${formatDistanceValue(m.dxM, measureUnit)} / ${formatDistanceValue(m.dzM, measureUnit)}`,
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX, top: topSafeY, bottom: 16 },
      head: [[
        'Mã',
        'Điểm A (Khu vực & Tọa độ)',
        'Điểm B (Khu vực & Tọa độ)',
        'KC 3D',
        'Mặt bằng ΔXZ',
        'Chênh cao ΔY',
        'ΔX / ΔZ',
      ]],
      body: measureBody,
      foot: [[
        'Tổng',
        `${measureStats.count} phép đo kích thước thực tế`,
        `Trung bình: ${formatDistanceValue(measureStats.avg3D, measureUnit)}`,
        formatDistanceValue(measureStats.total3D, measureUnit),
        formatDistanceValue(measureStats.totalHoriz, measureUnit),
        `Max ${formatDistanceValue(measureStats.maxAbsDy, measureUnit)}`,
        '—',
      ]],
      theme: 'grid',
      styles: {
        font: fontFamily,
        fontSize: 7.2,
        cellPadding: 2.1,
        textColor: COLOR_NAVY,
        lineColor: COLOR_BORDER,
        lineWidth: 0.18,
        valign: 'middle',
      },
      headStyles: {
        font: fontFamily,
        fontStyle: 'bold',
        fillColor: COLOR_TEAL,
        textColor: [255, 255, 255],
        fontSize: 7.2,
      },
      footStyles: {
        font: fontFamily,
        fontStyle: 'bold',
        fillColor: COLOR_TEAL_SOFT,
        textColor: COLOR_NAVY,
        fontSize: 7.1,
      },
      alternateRowStyles: {
        fillColor: COLOR_SURFACE,
      },
      columnStyles: {
        0: { cellWidth: 11, fontStyle: 'bold', textColor: COLOR_TEAL, halign: 'center' },
        1: { cellWidth: 42 },
        2: { cellWidth: 42 },
        3: { cellWidth: 21, halign: 'right', fontStyle: 'bold' },
        4: { cellWidth: 21, halign: 'right' },
        5: { cellWidth: 21, halign: 'right' },
        6: { cellWidth: 26, halign: 'right', fontSize: 6.7 },
      },
    });

    y = (doc.lastAutoTable?.finalY ?? y) + 7;
  } else {
    ensureSpace(16);
    doc.setFillColor(COLOR_SURFACE[0], COLOR_SURFACE[1], COLOR_SURFACE[2]);
    doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, y, contentWidth, 12.5, 1.5, 1.5, 'FD');
    setFont('normal', 7.8, COLOR_MUTED);
    doc.text(
      'Chưa có phép đo khoảng cách 3D nào được ghi nhận tại thời điểm xuất file. Dùng công cụ "Đo 3D" (phím M) để thêm phép đo.',
      marginX + 4,
      y + 7.5
    );
    y += 17;
  }

  // =========================================================================
  // SECTION 04: 3D FIELD ANNOTATIONS
  // =========================================================================
  const openCount = annotations.filter((a) => !a.resolved).length;
  const resolvedCount = annotations.length - openCount;
  drawSectionHeader(
    '04',
    'Danh Sách Ghim Ghi Chú Hiện Trường 3D',
    `Tổng: ${annotations.length} ghim (${openCount} đang mở · ${resolvedCount} đã xử lý)`
  );

  if (annotations.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX, top: topSafeY, bottom: 16 },
      head: [['Mã', 'Phân loại', 'Khu vực & Tọa độ', 'Nội dung ghi chú', 'Người lập', 'Trạng thái']],
      body: annotations.map((a) => {
        const cat = ANNOTATION_CATEGORIES[a.category];
        const detail = a.note ? `${a.title}\n${a.note}` : a.title;
        return [
          `#${a.index}`,
          cat.label,
          `${a.zoneLabel}\n${formatPointCoords(a.position)}`,
          detail,
          a.author || 'Kỹ sư',
          a.resolved ? 'Đã xử lý' : 'Đang mở',
        ];
      }),
      theme: 'grid',
      styles: {
        font: fontFamily,
        fontSize: 7.2,
        cellPadding: 2.1,
        textColor: COLOR_NAVY,
        lineColor: COLOR_BORDER,
        lineWidth: 0.18,
        valign: 'top',
      },
      headStyles: {
        font: fontFamily,
        fontStyle: 'bold',
        fillColor: COLOR_NAVY,
        textColor: [255, 255, 255],
        fontSize: 7.2,
      },
      alternateRowStyles: {
        fillColor: COLOR_SURFACE,
      },
      columnStyles: {
        0: { cellWidth: 11, halign: 'center', fontStyle: 'bold', textColor: COLOR_SKY },
        1: { cellWidth: 26, fontStyle: 'bold' },
        2: { cellWidth: 36 },
        3: { cellWidth: 67 },
        4: { cellWidth: 24 },
        5: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 1) {
          const ann = annotations[data.row.index];
          if (ann) {
            data.cell.styles.textColor = hexToRgb(ANNOTATION_CATEGORIES[ann.category].color);
          }
        }
        if (data.section === 'body' && data.column.index === 5) {
          const ann = annotations[data.row.index];
          if (ann) {
            data.cell.styles.textColor = ann.resolved ? COLOR_EMERALD : COLOR_AMBER;
          }
        }
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 7;
  } else {
    ensureSpace(15);
    doc.setFillColor(COLOR_SURFACE[0], COLOR_SURFACE[1], COLOR_SURFACE[2]);
    doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
    doc.roundedRect(marginX, y, contentWidth, 11.5, 1.5, 1.5, 'FD');
    setFont('normal', 7.8, COLOR_MUTED);
    doc.text('Chưa có ghim ghi chú hiện trường 3D nào được lưu.', marginX + 4, y + 7);
    y += 16;
  }

  // =========================================================================
  // SECTION 05: 9-TANK HYDRAULIC STAIRCASE & SPECIFICATIONS
  // =========================================================================
  drawSectionHeader(
    '05',
    'Bậc Thang Thủy Lực (WL) & Thông Số 9 Ngăn Bể',
    'Tự chảy tràn T03 (2,95m) → T04 (2,90m) → T05 (2,80m)'
  );

  // Vector WL Staircase Bar Chart
  const chartH = 34;
  ensureSpace(chartH + 26);

  doc.setFillColor(COLOR_SURFACE[0], COLOR_SURFACE[1], COLOR_SURFACE[2]);
  doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, y, contentWidth, chartH, 1.5, 1.5, 'FD');

  const chartPadX = 6;
  const chartBaseY = y + chartH - 7;
  const maxBarH = chartH - 15;
  const barSlotW = (contentWidth - chartPadX * 2) / TANKS.length;
  const barW = Math.min(13.5, barSlotW - 4.5);

  // Baseline
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.line(marginX + chartPadX, chartBaseY, marginX + contentWidth - chartPadX, chartBaseY);

  TANKS.forEach((tank, idx) => {
    const cx = marginX + chartPadX + idx * barSlotW + barSlotW / 2;
    const barH = Math.max(4, (tank.wlM / 3.2) * maxBarH);
    const barX = cx - barW / 2;
    const barY = chartBaseY - barH;

    if (tank.id === 'T03') {
      doc.setFillColor(COLOR_SKY[0], COLOR_SKY[1], COLOR_SKY[2]);
    } else {
      doc.setFillColor(14, 165, 233);
    }
    doc.roundedRect(barX, barY, barW, barH, 0.8, 0.8, 'F');

    setFont('bold', 6.4, COLOR_SKY);
    doc.text(`${tank.wlM.toFixed(2)}m`, cx, barY - 1.3, { align: 'center' });

    setFont('bold', 6.2, [255, 255, 255]);
    if (barH >= 7) {
      doc.text(`${tank.volumeM3.toFixed(1)}`, cx, chartBaseY - 1.8, { align: 'center' });
    }

    setFont('bold', 6.6, COLOR_NAVY);
    doc.text(tank.code, cx, chartBaseY + 4.3, { align: 'center' });
  });

  y += chartH + 3.5;

  const totalTankVolume = TANKS.reduce((sum, t) => sum + t.volumeM3, 0);

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, top: topSafeY, bottom: 16 },
    head: [['Mã bể', 'Chức năng & Ghi chú thủy lực', 'Dài × Rộng (mm)', 'WL (m)', 'Thể tích', 'HRT']],
    body: TANKS.map((t) => [
      t.code,
      `${t.name}${t.isUpdated1211 ? ' [Cập nhật 12.11]' : ''}\n${t.hydraulicsNote}`,
      `${t.lengthMm.toLocaleString('vi-VN')} × ${t.widthMm.toLocaleString('vi-VN')}`,
      `${t.wlM.toFixed(2)} m`,
      `${t.volumeM3.toFixed(2)} m³`,
      t.hrtLabel,
    ]),
    foot: [[
      'Tổng',
      'Cụm bể hợp khối BTCT 9 ngăn (11.400 × 4.600 × 4.000 mm)',
      '9 ngăn',
      '—',
      `${totalTankVolume.toFixed(2)} m³`,
      '—',
    ]],
    theme: 'grid',
    styles: {
      font: fontFamily,
      fontSize: 7.0,
      cellPadding: 2.0,
      textColor: COLOR_NAVY,
      lineColor: COLOR_BORDER,
      lineWidth: 0.18,
      valign: 'middle',
    },
    headStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fillColor: COLOR_NAVY,
      textColor: [255, 255, 255],
      fontSize: 7.1,
    },
    footStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fillColor: COLOR_SKY_SOFT,
      textColor: COLOR_NAVY,
      fontSize: 7.0,
    },
    alternateRowStyles: {
      fillColor: COLOR_SURFACE,
    },
    columnStyles: {
      0: { cellWidth: 16, fontStyle: 'bold', textColor: COLOR_SKY },
      1: { cellWidth: 81 },
      2: { cellWidth: 27, halign: 'right' },
      3: { cellWidth: 16, halign: 'right' },
      4: { cellWidth: 19, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 25 },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y) + 7;

  // =========================================================================
  // SECTION 06: WATER QUALITY & QCVN 14:2025/BTNMT (COL A)
  // =========================================================================
  drawSectionHeader(
    '06',
    'Cân Bằng Vật Chất & Cam Kết QCVN 14:2025/BTNMT (Cột A)',
    'Đạt 100% chỉ tiêu Cột A',
    COLOR_EMERALD
  );

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, top: topSafeY, bottom: 16 },
    head: [[
      'Chỉ tiêu (Đơn vị)',
      'Đầu vào',
      'T01A/B',
      'T02',
      'T03',
      'T04',
      'T05+FT07',
      'Sau T07B',
      'QCVN 14 Cột A',
    ]],
    body: WATER_QUALITY_TABLE.map((row) => [
      `${row.parameter} (${row.unit})`,
      row.inlet,
      row.afterT01,
      row.afterT02,
      row.afterT03,
      row.afterT04,
      row.afterT05FT07,
      row.afterT07B,
      row.qcvnLimit,
    ]),
    theme: 'grid',
    styles: {
      font: fontFamily,
      fontSize: 7.0,
      cellPadding: 2.0,
      textColor: COLOR_NAVY,
      lineColor: COLOR_BORDER,
      lineWidth: 0.18,
      halign: 'right',
    },
    headStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fillColor: COLOR_EMERALD,
      textColor: [255, 255, 255],
      fontSize: 7.0,
      halign: 'right',
    },
    alternateRowStyles: {
      fillColor: COLOR_SURFACE,
    },
    columnStyles: {
      0: { cellWidth: 44, halign: 'left', fontStyle: 'bold' },
      7: { fontStyle: 'bold', textColor: COLOR_SKY, fillColor: COLOR_SKY_SOFT },
      8: { fontStyle: 'bold', textColor: COLOR_EMERALD, fillColor: COLOR_EMERALD_SOFT },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y) + 7;

  // =========================================================================
  // SECTION 07: MAIN EQUIPMENT & OPEX (POWER + CHEMICALS)
  // =========================================================================
  drawSectionHeader(
    '07',
    'Danh Mục Thiết Bị Chính & Dự Toán Vận Hành (OPEX)',
    `Điện: ${PROJECT_INFO.totalPowerKwh.toFixed(2).replace('.', ',')} kWh/ng · Hóa chất: ${PROJECT_INFO.totalChemVnd.toLocaleString('vi-VN')} đ/ng`
  );

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, top: topSafeY, bottom: 16 },
    head: [['Mã', 'Thiết bị & Thông số kỹ thuật', 'Vị trí lắp đặt', 'SL', 'Công suất / Áp lực']],
    body: EQUIPMENT_ITEMS.map((eq) => [
      eq.code,
      `${eq.name}\n${eq.specs}`,
      eq.location,
      eq.quantity,
      eq.powerKw,
    ]),
    theme: 'grid',
    styles: {
      font: fontFamily,
      fontSize: 6.9,
      cellPadding: 1.9,
      textColor: COLOR_NAVY,
      lineColor: COLOR_BORDER,
      lineWidth: 0.18,
      valign: 'top',
    },
    headStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fillColor: COLOR_NAVY,
      textColor: [255, 255, 255],
      fontSize: 7.0,
    },
    alternateRowStyles: {
      fillColor: COLOR_SURFACE,
    },
    columnStyles: {
      0: { cellWidth: 23, fontStyle: 'bold', textColor: COLOR_SKY },
      1: { cellWidth: 74 },
      2: { cellWidth: 33 },
      3: { cellWidth: 24 },
      4: { cellWidth: 30 },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y) + 5.5;

  // Electrical Power Table
  ensureSpace(24);
  setFont('bold', 8.5, COLOR_NAVY);
  doc.text('7.1. Điện năng tiêu thụ hằng ngày (Đã tối ưu bỏ bơm WP03-A/B)', marginX, y + 3);
  y += 5;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, top: topSafeY, bottom: 16 },
    head: [['STT', 'Thiết bị tiêu thụ điện', 'Mã', 'SL chạy', 'kW', 'Giờ/ng', 'kWh/ngày']],
    body: POWER_TABLE.map((p) => [
      String(p.stt),
      p.name,
      p.code,
      String(p.runningQty),
      p.powerKw.toFixed(2),
      String(p.hoursPerDay),
      p.kwhPerDay.toFixed(2),
    ]),
    foot: [[
      '',
      `Tổng điện năng tiêu thụ (Suất tiêu hao: ${PROJECT_INFO.specificPower.toFixed(2)} kWh/m³ · Tiết kiệm WP03: ${PROJECT_INFO.savedPowerWP03.toFixed(2)} kWh/ngày)`,
      '',
      '',
      '',
      '',
      `${PROJECT_INFO.totalPowerKwh.toFixed(2)}`,
    ]],
    theme: 'grid',
    styles: {
      font: fontFamily,
      fontSize: 7.0,
      cellPadding: 1.8,
      textColor: COLOR_NAVY,
      lineColor: COLOR_BORDER,
      lineWidth: 0.18,
    },
    headStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fillColor: COLOR_SLATE,
      textColor: [255, 255, 255],
      fontSize: 7.0,
    },
    footStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fillColor: COLOR_SKY_SOFT,
      textColor: COLOR_NAVY,
      fontSize: 7.0,
    },
    alternateRowStyles: {
      fillColor: COLOR_SURFACE,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 82 },
      2: { cellWidth: 26 },
      3: { cellWidth: 15, halign: 'right' },
      4: { cellWidth: 15, halign: 'right' },
      5: { cellWidth: 16, halign: 'right' },
      6: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y) + 5.5;

  // Chemical Cost Table
  ensureSpace(24);
  setFont('bold', 8.5, COLOR_NAVY);
  doc.text('7.2. Dự toán chi phí 04 hệ hóa chất vận hành hằng ngày', marginX, y + 3);
  y += 5;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, top: topSafeY, bottom: 16 },
    head: [['STT', 'Hóa chất công nghệ', 'Bồn', 'Định mức (kg/m³)', 'kg/ngày', 'Đơn giá', 'Chi phí/ngày']],
    body: CHEMICAL_TABLE.map((c) => {
      const share = Math.round((c.costPerDayVnd / PROJECT_INFO.totalChemVnd) * 100);
      return [
        String(c.stt),
        c.name,
        c.tankCode,
        c.dosageKgM3.toFixed(3),
        c.kgPerDay.toFixed(3),
        `${c.unitPriceVnd.toLocaleString('vi-VN')} đ`,
        `${c.costPerDayVnd.toLocaleString('vi-VN')} đ (${share}%)`,
      ];
    }),
    foot: [[
      '',
      `Tổng chi phí hóa chất (Định mức bình quân: ${PROJECT_INFO.specificChemVnd.toLocaleString('vi-VN')} VNĐ/m³ nước thải)`,
      '',
      '',
      '',
      '',
      `${PROJECT_INFO.totalChemVnd.toLocaleString('vi-VN')} VNĐ`,
    ]],
    theme: 'grid',
    styles: {
      font: fontFamily,
      fontSize: 7.0,
      cellPadding: 1.8,
      textColor: COLOR_NAVY,
      lineColor: COLOR_BORDER,
      lineWidth: 0.18,
    },
    headStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fillColor: COLOR_SLATE,
      textColor: [255, 255, 255],
      fontSize: 7.0,
    },
    footStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fillColor: COLOR_EMERALD_SOFT,
      textColor: COLOR_NAVY,
      fontSize: 7.0,
    },
    alternateRowStyles: {
      fillColor: COLOR_SURFACE,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 64 },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 23, halign: 'right' },
      4: { cellWidth: 18, halign: 'right' },
      5: { cellWidth: 22, halign: 'right' },
      6: { cellWidth: 31, halign: 'right', fontStyle: 'bold' },
    },
  });

  // =========================================================================
  // RUNNING HEADER (PAGES 2+) & FOOTER (ALL PAGES)
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    if (p > 1) {
      setFont('bold', 7.2, COLOR_SLATE);
      doc.text(
        `HTXLNT Sinh Hoạt 52,8 m³/ngày · ${PROJECT_INFO.drawingCode}`,
        marginX,
        9.5
      );
      setFont('normal', 7.0, COLOR_MUTED);
      doc.text('Báo Cáo Kỹ Thuật & Thống Kê Đo 3D', pageWidth - marginX, 9.5, { align: 'right' });

      doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
      doc.setLineWidth(0.2);
      doc.line(marginX, 11.4, pageWidth - marginX, 11.4);
    }

    // Bottom footer rule & pagination
    const footerY = pageHeight - 8.5;
    doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
    doc.setLineWidth(0.2);
    doc.line(marginX, footerY - 3.6, pageWidth - marginX, footerY - 3.6);

    setFont('normal', 6.8, COLOR_MUTED);
    doc.text(
      `${PROJECT_INFO.contractor} · ${PROJECT_INFO.projectName} · Xuất lúc ${exportedAtLabel}`,
      marginX,
      footerY
    );
    setFont('bold', 7.0, COLOR_SLATE);
    doc.text(`Trang ${p} / ${totalPages}`, pageWidth - marginX, footerY, { align: 'right' });
  }

  // Ensure any color helper reference stays clean
  void COLOR_RED;

  const filename = `bao-cao-htxlnt-${PROJECT_INFO.drawingCode}-${buildFileTimestamp()}.pdf`;
  doc.save(filename);
}
