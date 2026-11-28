import {
  CAMERA_PRESETS,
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
import { ANNOTATION_CATEGORIES, FieldAnnotation } from '../types/annotations';
import {
  DistanceMeasurement,
  MeasureUnit,
  formatDistanceValue,
  formatSignedElevationDelta,
} from '../types/measurements';

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export function downloadHtmlFile(filename: string, htmlContent: string): void {
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const CONCRETE_MODE_LABELS: Record<ConcreteMode, string> = {
  xray: 'X-Ray xuyên thấu kết cấu',
  cutaway: 'Cắt dọc trục 7-7',
  solid: 'Bê tông đặc hoàn chỉnh',
};

export interface TechnicalReportExportParams {
  snapshotDataUrl: string | null;
  activePresetLabel: string;
  concreteMode: ConcreteMode;
  theme: ThemeMode;
  measurements: DistanceMeasurement[];
  measureUnit: MeasureUnit;
  annotations: FieldAnnotation[];
}

export function buildTechnicalReportHtml(params: TechnicalReportExportParams): string {
  const {
    snapshotDataUrl,
    activePresetLabel,
    concreteMode,
    measurements,
    measureUnit,
    annotations,
  } = params;

  const exportedAtLabel = new Date().toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  const tankRowsHtml = TANKS.map((t) => {
    const badge = t.isUpdated1211
      ? '<span class="badge badge-sky">Cập nhật 12.11</span>'
      : '';
    return `
      <tr>
        <td class="mono bold">${escapeHtml(t.code)}</td>
        <td>
          <div class="bold">${escapeHtml(t.name)} ${badge}</div>
          <div class="muted small">${escapeHtml(t.hydraulicsNote)}</div>
        </td>
        <td class="mono num">${t.lengthMm.toLocaleString('vi-VN')} × ${t.widthMm.toLocaleString('vi-VN')}</td>
        <td class="mono num">${t.wlM.toFixed(2)} m</td>
        <td class="mono num bold">${t.volumeM3.toFixed(2)} m³</td>
        <td class="mono">${escapeHtml(t.hrtLabel)}</td>
      </tr>`;
  }).join('');

  const wlBarsHtml = TANKS.map((t) => {
    const pct = Math.round((t.wlM / 3.2) * 100);
    return `
      <div class="wl-col">
        <div class="wl-top mono">${t.wlM.toFixed(2)}m</div>
        <div class="wl-track">
          <div class="wl-fill ${t.id === 'T03' ? 'wl-fill-hi' : ''}" style="height:${pct}%">
            <span>${t.volumeM3.toFixed(1)}</span>
          </div>
        </div>
        <div class="wl-code mono">${escapeHtml(t.code)}</div>
      </div>`;
  }).join('');

  const equipRowsHtml = EQUIPMENT_ITEMS.map(
    (eq) => `
      <tr>
        <td class="mono bold">${escapeHtml(eq.code)}</td>
        <td>
          <div class="bold">${escapeHtml(eq.name)}</div>
          <div class="muted small">${escapeHtml(eq.specs)}</div>
        </td>
        <td>${escapeHtml(eq.location)}</td>
        <td>${escapeHtml(eq.quantity)}</td>
        <td class="mono">${escapeHtml(eq.powerKw)}</td>
      </tr>`
  ).join('');

  const wqRowsHtml = WATER_QUALITY_TABLE.map(
    (row) => `
      <tr>
        <td>${escapeHtml(row.parameter)} <span class="muted">(${escapeHtml(row.unit)})</span></td>
        <td class="mono num">${escapeHtml(row.inlet)}</td>
        <td class="mono num">${escapeHtml(row.afterT01)}</td>
        <td class="mono num">${escapeHtml(row.afterT02)}</td>
        <td class="mono num">${escapeHtml(row.afterT03)}</td>
        <td class="mono num">${escapeHtml(row.afterT04)}</td>
        <td class="mono num">${escapeHtml(row.afterT05FT07)}</td>
        <td class="mono num bold text-sky">${escapeHtml(row.afterT07B)}</td>
        <td class="mono num bold text-emerald">${escapeHtml(row.qcvnLimit)}</td>
      </tr>`
  ).join('');

  const powerRowsHtml = POWER_TABLE.map(
    (p) => `
      <tr>
        <td class="mono num">${p.stt}</td>
        <td>${escapeHtml(p.name)} <span class="mono muted">(${escapeHtml(p.code)})</span></td>
        <td class="mono num">${p.runningQty}</td>
        <td class="mono num">${p.powerKw.toFixed(2)}</td>
        <td class="mono num">${p.hoursPerDay}</td>
        <td class="mono num bold">${p.kwhPerDay.toFixed(2)}</td>
      </tr>`
  ).join('');

  const chemRowsHtml = CHEMICAL_TABLE.map((c) => {
    const share = Math.round((c.costPerDayVnd / PROJECT_INFO.totalChemVnd) * 100);
    return `
      <tr>
        <td class="mono num">${c.stt}</td>
        <td>
          <span class="dot" style="background:${escapeHtml(c.color)}"></span>
          <span class="bold">${escapeHtml(c.name)}</span>
          <span class="mono muted">(${escapeHtml(c.tankCode)})</span>
        </td>
        <td class="mono num">${c.dosageKgM3.toFixed(3)}</td>
        <td class="mono num">${c.kgPerDay.toFixed(3)}</td>
        <td class="mono num">${c.unitPriceVnd.toLocaleString('vi-VN')} đ</td>
        <td class="mono num bold">${c.costPerDayVnd.toLocaleString('vi-VN')} đ (${share}%)</td>
      </tr>`;
  }).join('');

  const measurementsHtml =
    measurements.length === 0
      ? '<p class="empty">Chưa có phép đo khoảng cách 3D nào được ghi nhận khi xuất file.</p>'
      : `
      <table>
        <thead>
          <tr>
            <th>Mã</th>
            <th>Điểm A (X, Y, Z)</th>
            <th>Điểm B (X, Y, Z)</th>
            <th class="num">Khoảng cách 3D</th>
            <th class="num">Mặt bằng ΔXZ</th>
            <th class="num">Chênh cao ΔY</th>
          </tr>
        </thead>
        <tbody>
          ${measurements
            .map(
              (m) => `
            <tr>
              <td class="mono bold text-teal">M${m.index}</td>
              <td>
                <div class="bold">${escapeHtml(m.p1.zoneLabel)}</div>
                <div class="mono small muted">(${m.p1.position.map((v) => v.toFixed(2)).join(', ')}) m</div>
              </td>
              <td>
                <div class="bold">${escapeHtml(m.p2.zoneLabel)}</div>
                <div class="mono small muted">(${m.p2.position.map((v) => v.toFixed(2)).join(', ')}) m</div>
              </td>
              <td class="mono num bold">${escapeHtml(formatDistanceValue(m.distanceM, measureUnit))}</td>
              <td class="mono num">${escapeHtml(formatDistanceValue(m.horizDistM, measureUnit))}</td>
              <td class="mono num">${escapeHtml(formatSignedElevationDelta(m.dyM, measureUnit))}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`;

  const annotationsHtml =
    annotations.length === 0
      ? '<p class="empty">Chưa có ghim ghi chú hiện trường 3D nào khi xuất file.</p>'
      : `
      <table>
        <thead>
          <tr>
            <th>Mã</th>
            <th>Phân loại</th>
            <th>Khu vực</th>
            <th>Nội dung ghi chú</th>
            <th>Người lập</th>
            <th>Trạng thái</th>
          </tr>
        </thead>
        <tbody>
          ${annotations
            .map((a) => {
              const cat = ANNOTATION_CATEGORIES[a.category];
              return `
              <tr>
                <td class="mono bold">#${a.index}</td>
                <td><span class="dot" style="background:${escapeHtml(cat.color)}"></span>${escapeHtml(cat.label)}</td>
                <td>
                  <div class="bold">${escapeHtml(a.zoneLabel)}</div>
                  <div class="mono small muted">(${a.position.map((v) => v.toFixed(2)).join(', ')})</div>
                </td>
                <td>
                  <div class="bold">${escapeHtml(a.title)}</div>
                  ${a.note ? `<div class="muted small">${escapeHtml(a.note)}</div>` : ''}
                </td>
                <td>${escapeHtml(a.author || 'Kỹ sư')}</td>
                <td>${
                  a.resolved
                    ? '<span class="badge badge-green">Đã xử lý</span>'
                    : '<span class="badge badge-amber">Đang mở</span>'
                }</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>`;

  const pipeLegendHtml = PIPE_LEGEND.map(
    (p) => `
      <div class="legend-item">
        <span class="legend-swatch" style="background:${escapeHtml(p.color)}"></span>
        <span>${escapeHtml(p.label)}</span>
      </div>`
  ).join('');

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Hồ sơ kỹ thuật HTXLNT 52,8 m³/ngày · ${escapeHtml(PROJECT_INFO.drawingCode)}</title>
  <style>
    :root {
      --bg: #f8fafc;
      --card: #ffffff;
      --border: #cbd5e1;
      --border-soft: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --sky: #0284c7;
      --teal: #0f766e;
      --emerald: #059669;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container { max-width: 1120px; margin: 0 auto; }
    .topbar {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start;
      gap: 16px; background: var(--card); border: 1px solid var(--border);
      border-radius: 10px; padding: 18px 22px; margin-bottom: 16px;
    }
    .topbar h1 { margin: 0; font-size: 20px; font-weight: 700; }
    .topbar .sub { margin-top: 4px; font-size: 13px; color: var(--muted); }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .btn {
      border: 1px solid var(--border); background: #fff; color: var(--text);
      padding: 8px 14px; border-radius: 7px; font-size: 12px; font-weight: 600;
      cursor: pointer; text-decoration: none;
    }
    .btn-primary { background: var(--sky); border-color: var(--sky); color: #fff; }
    .btn-primary:hover { background: #0369a1; }
    .tabs {
      display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px;
    }
    .tab-btn {
      border: 1px solid var(--border); background: var(--card); color: var(--muted);
      padding: 7px 14px; border-radius: 7px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .tab-btn.active { background: #0f172a; border-color: #0f172a; color: #fff; }
    .kpi-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 12px; margin-bottom: 16px;
    }
    .kpi {
      background: var(--card); border: 1px solid var(--border); border-radius: 9px; padding: 14px 16px;
    }
    .kpi-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); font-weight: 600; }
    .kpi-val { margin-top: 4px; font-size: 17px; font-weight: 700; color: var(--text); }
    .kpi-sub { margin-top: 2px; font-size: 11px; color: var(--muted); }
    .card {
      background: var(--card); border: 1px solid var(--border); border-radius: 10px;
      padding: 18px 20px; margin-bottom: 16px;
    }
    .card h2 {
      margin: 0 0 12px 0; font-size: 15px; font-weight: 700;
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      border-bottom: 1px solid var(--border-soft); padding-bottom: 8px;
    }
    .snapshot-wrap { text-align: center; }
    .snapshot-wrap img {
      max-width: 100%; max-height: 520px; border-radius: 8px;
      border: 1px solid var(--border-soft); display: block; margin: 0 auto;
    }
    .snapshot-caption { margin-top: 8px; font-size: 12px; color: var(--muted); }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { padding: 8px 10px; border-bottom: 1px solid var(--border-soft); text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; font-size: 11.5px; color: #334155; }
    .num { text-align: right; white-space: nowrap; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 600; }
    .small { font-size: 11.5px; }
    .muted { color: var(--muted); }
    .text-sky { color: var(--sky); }
    .text-teal { color: var(--teal); }
    .text-emerald { color: var(--emerald); }
    .badge {
      display: inline-block; padding: 1px 7px; border-radius: 4px; font-size: 10.5px; font-weight: 600;
    }
    .badge-sky { background: #e0f2fe; color: #0369a1; }
    .badge-green { background: #dcfce7; color: #166534; }
    .badge-amber { background: #fef3c7; color: #92400e; }
    .dot {
      display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 6px; vertical-align: middle;
    }
    .wl-chart {
      display: grid; grid-template-columns: repeat(9, minmax(0, 1fr)); gap: 10px;
      align-items: end; height: 180px; padding: 12px 8px 4px; background: #f8fafc;
      border: 1px solid var(--border-soft); border-radius: 8px;
    }
    .wl-col { display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; }
    .wl-top { font-size: 10.5px; color: var(--sky); margin-bottom: 4px; }
    .wl-track { width: 100%; flex: 1; display: flex; align-items: flex-end; }
    .wl-fill {
      width: 100%; background: #0ea5e9; border-radius: 4px 4px 0 0;
      display: flex; align-items: flex-end; justify-content: center; padding-bottom: 4px;
      color: #fff; font-size: 10px; font-weight: 700;
    }
    .wl-fill-hi { background: #0284c7; }
    .wl-code { margin-top: 6px; font-size: 11px; font-weight: 700; }
    .legend-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; margin-top: 10px; }
    .legend-item { display: flex; align-items: center; gap: 8px; font-size: 12px; }
    .legend-swatch { width: 16px; height: 6px; border-radius: 2px; flex-shrink: 0; }
    .empty { margin: 4px 0; font-size: 12.5px; color: var(--muted); font-style: italic; }
    .section.hidden { display: none; }
    .footer { text-align: center; font-size: 11.5px; color: var(--muted); margin-top: 20px; }
    @media print {
      body { background: #fff; padding: 0; }
      .tabs, .actions { display: none !important; }
      .section.hidden { display: block !important; }
      .card, .topbar, .kpi { break-inside: avoid; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="topbar">
      <div>
        <h1>Hồ Sơ Kỹ Thuật &amp; Nghiệm Thu 3D — ${escapeHtml(PROJECT_INFO.itemName)}</h1>
        <div class="sub">
          ${escapeHtml(PROJECT_INFO.projectName)} · ${escapeHtml(PROJECT_INFO.address)}<br/>
          Chủ đầu tư: <strong>${escapeHtml(PROJECT_INFO.investor)}</strong> · Nhà thầu: <strong>${escapeHtml(PROJECT_INFO.contractor)}</strong> · Hồ sơ: <span class="mono bold">${escapeHtml(PROJECT_INFO.drawingCode)}</span>
        </div>
      </div>
      <div class="actions">
        <span class="muted small">Xuất lúc: ${escapeHtml(exportedAtLabel)}</span>
        <button class="btn btn-primary" onclick="window.print()">In / Lưu PDF</button>
      </div>
    </header>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">Công suất thiết kế</div>
        <div class="kpi-val">${escapeHtml(PROJECT_INFO.peakCapacity)}</div>
        <div class="kpi-sub">Danh định: ${escapeHtml(PROJECT_INFO.nominalCapacity)} · Qxl = ${escapeHtml(PROJECT_INFO.qxl)}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Tiêu chuẩn đầu ra</div>
        <div class="kpi-val text-emerald">${escapeHtml(PROJECT_INFO.waterStandard)}</div>
        <div class="kpi-sub">Khí mùi: ${escapeHtml(PROJECT_INFO.odorStandard)}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Cụm bể hợp khối BTCT</div>
        <div class="kpi-val mono">${escapeHtml(PROJECT_INFO.tankOuterDims)}</div>
        <div class="kpi-sub">${escapeHtml(PROJECT_INFO.slabElevations)}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Vận hành &amp; Tối ưu 12.11</div>
        <div class="kpi-val mono">${PROJECT_INFO.totalPowerKwh.toFixed(2)} kWh/ngày</div>
        <div class="kpi-sub">Tiết kiệm ${PROJECT_INFO.savedPowerWP03.toFixed(2)} kWh/ngày (bỏ bơm WP03) · Hóa chất ${PROJECT_INFO.totalChemVnd.toLocaleString('vi-VN')} đ/ngày</div>
      </div>
    </div>

    <nav class="tabs" id="report-tabs">
      <button class="tab-btn active" data-filter="all">Tất cả nội dung</button>
      <button class="tab-btn" data-filter="overview">Ảnh 3D &amp; Cụm bể</button>
      <button class="tab-btn" data-filter="qcvn">QCVN 14 &amp; OPEX</button>
      <button class="tab-btn" data-filter="field">Đo 3D (${measurements.length}) &amp; Ghi chú (${annotations.length})</button>
    </nav>

    ${
      snapshotDataUrl
        ? `
    <section class="card section" data-group="overview">
      <h2>
        <span>01. Ảnh Chụp Hiện Trạng Mô Hình 3D</span>
        <span class="small muted">${escapeHtml(activePresetLabel)} · ${escapeHtml(CONCRETE_MODE_LABELS[concreteMode])}</span>
      </h2>
      <div class="snapshot-wrap">
        <img src="${snapshotDataUrl}" alt="Ảnh chụp mô hình 3D HTXLNT ${escapeHtml(PROJECT_INFO.drawingCode)}" />
        <div class="snapshot-caption">Góc nhìn xuất trực tiếp từ mô hình 3D BIM/P&amp;ID tại thời điểm xuất báo cáo.</div>
      </div>
      <div class="legend-grid">${pipeLegendHtml}</div>
    </section>`
        : ''
    }

    <section class="card section" data-group="overview">
      <h2>
        <span>02. Bậc Thang Thủy Lực (WL) &amp; Thông Số 9 Ngăn Bể</span>
        <span class="small muted">Tự chảy tràn T03 (2,95m) → T04 (2,90m) → T05 (2,80m)</span>
      </h2>
      <div class="wl-chart">${wlBarsHtml}</div>
      <div style="margin-top:14px; overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>Mã bể</th>
              <th>Chức năng &amp; Thủy lực</th>
              <th class="num">Dài × Rộng (mm)</th>
              <th class="num">Mực nước WL</th>
              <th class="num">Thể tích hữu dụng</th>
              <th>HRT</th>
            </tr>
          </thead>
          <tbody>${tankRowsHtml}</tbody>
        </table>
      </div>
    </section>

    <section class="card section" data-group="overview">
      <h2><span>03. Danh Mục Thiết Bị Chính &amp; Hạ Tầng</span></h2>
      <div style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Thiết bị &amp; Thông số kỹ thuật</th>
              <th>Vị trí lắp đặt</th>
              <th>Số lượng</th>
              <th>Công suất / Áp lực</th>
            </tr>
          </thead>
          <tbody>${equipRowsHtml}</tbody>
        </table>
      </div>
    </section>

    <section class="card section" data-group="qcvn">
      <h2>
        <span>04. Cân Bằng Vật Chất &amp; Cam Kết Chất Lượng ${escapeHtml(PROJECT_INFO.waterStandard)}</span>
        <span class="badge badge-green">Đạt 100% Cột A</span>
      </h2>
      <div style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>Chỉ tiêu</th>
              <th class="num">Đầu vào</th>
              <th class="num">T01A/B</th>
              <th class="num">T02</th>
              <th class="num">T03</th>
              <th class="num">T04</th>
              <th class="num">T05+FT07</th>
              <th class="num text-sky">Sau T07B</th>
              <th class="num text-emerald">QCVN 14 Cột A</th>
            </tr>
          </thead>
          <tbody>${wqRowsHtml}</tbody>
        </table>
      </div>
    </section>

    <section class="card section" data-group="qcvn">
      <h2><span>05. Điện Năng Tiêu Thụ &amp; Chi Phí Hóa Chất Hằng Ngày</span></h2>
      <div style="overflow-x:auto; margin-bottom:16px;">
        <table>
          <thead>
            <tr>
              <th class="num">STT</th>
              <th>Thiết bị tiêu thụ điện</th>
              <th class="num">SL chạy</th>
              <th class="num">kW</th>
              <th class="num">Giờ/ngày</th>
              <th class="num">kWh/ngày</th>
            </tr>
          </thead>
          <tbody>${powerRowsHtml}</tbody>
        </table>
      </div>
      <div style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th class="num">STT</th>
              <th>Hóa chất vận hành</th>
              <th class="num">Định mức (kg/m³)</th>
              <th class="num">Khối lượng (kg/ngày)</th>
              <th class="num">Đơn giá</th>
              <th class="num">Chi phí/ngày</th>
            </tr>
          </thead>
          <tbody>${chemRowsHtml}</tbody>
        </table>
      </div>
    </section>

    <section class="card section" data-group="field">
      <h2>
        <span>06. Bảng Phép Đo Khoảng Cách Thực Tế Trên Mô Hình 3D</span>
        <span class="mono small muted">Tổng số: ${measurements.length} phép đo</span>
      </h2>
      <div style="overflow-x:auto;">${measurementsHtml}</div>
    </section>

    <section class="card section" data-group="field">
      <h2>
        <span>07. Danh Sách Ghim Ghi Chú Hiện Trường 3D</span>
        <span class="mono small muted">Tổng số: ${annotations.length} ghim</span>
      </h2>
      <div style="overflow-x:auto;">${annotationsHtml}</div>
    </section>

    <footer class="footer">
      Báo cáo xuất tự động từ Hệ thống mô phỏng BIM/P&amp;ID 3D HTXLNT ${escapeHtml(PROJECT_INFO.drawingCode)} · ${escapeHtml(PROJECT_INFO.contractor)}
    </footer>
  </div>

  <script>
    (function () {
      var tabs = document.querySelectorAll('#report-tabs .tab-btn');
      var sections = document.querySelectorAll('.section');
      tabs.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var filter = btn.getAttribute('data-filter');
          tabs.forEach(function (b) { b.classList.remove('active'); });
          btn.classList.add('active');
          sections.forEach(function (sec) {
            if (filter === 'all' || sec.getAttribute('data-group') === filter) {
              sec.classList.remove('hidden');
            } else {
              sec.classList.add('hidden');
            }
          });
        });
      });
    })();
  </script>
</body>
</html>`;
}

export interface Interactive3DExportParams {
  glbBase64: string;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  theme: ThemeMode;
}

export function buildInteractive3DViewerHtml(params: Interactive3DExportParams): string {
  const { glbBase64, cameraPosition, cameraTarget, theme } = params;
  const presetsJson = JSON.stringify(
    CAMERA_PRESETS.map((p) => ({
      id: p.id,
      label: p.label,
      position: p.position,
      target: p.target,
    }))
  );
  const tanksJson = JSON.stringify(
    TANKS.map((t) => ({
      code: t.code,
      name: t.shortName,
      wl: `${t.wlM.toFixed(2)}m`,
      vol: `${t.volumeM3.toFixed(2)} m³`,
    }))
  );
  const initialTheme = theme === 'dark-studio' ? 'dark' : 'light';
  const exportedAtLabel = new Date().toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Mô Hình 3D HTXLNT 52,8 m³/ngày · ${escapeHtml(PROJECT_INFO.drawingCode)}</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; font-family: 'Segoe UI', system-ui, sans-serif; }
    body.light { background: #eef2f6; color: #0f172a; }
    body.dark { background: #0b1220; color: #f8fafc; }
    #viewport { position: fixed; inset: 0; }
    .hud-top {
      position: fixed; top: 12px; left: 12px; right: 12px; z-index: 10;
      display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; pointer-events: none;
    }
    .panel {
      pointer-events: auto; border-radius: 10px; padding: 10px 14px;
      border: 1px solid rgba(148,163,184,0.4); box-shadow: 0 4px 16px rgba(15,23,42,0.12);
    }
    body.light .panel { background: rgba(255,255,255,0.93); }
    body.dark .panel { background: rgba(15,23,42,0.93); border-color: rgba(51,65,85,0.9); }
    .title { font-size: 14px; font-weight: 700; margin: 0; }
    .sub { font-size: 11px; opacity: 0.72; margin-top: 2px; }
    .btn-row { display: flex; flex-wrap: wrap; gap: 6px; pointer-events: auto; }
    .btn {
      border: 1px solid rgba(148,163,184,0.45); border-radius: 7px; padding: 7px 12px;
      font-size: 12px; font-weight: 600; cursor: pointer;
    }
    body.light .btn { background: #fff; color: #0f172a; }
    body.dark .btn { background: #0f172a; color: #f8fafc; border-color: #334155; }
    .btn.active { background: #0284c7; border-color: #0284c7; color: #fff; }
    .hud-bottom {
      position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); z-index: 10;
      max-width: 94vw; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px;
    }
    .tank-strip {
      position: fixed; right: 12px; top: 76px; z-index: 10; width: 220px; max-height: 60vh; overflow-y: auto;
    }
    .tank-item { display: flex; justify-content: space-between; font-size: 11.5px; padding: 4px 0; border-bottom: 1px solid rgba(148,163,184,0.2); }
    .mono { font-family: ui-monospace, Menlo, monospace; font-variant-numeric: tabular-nums; }
    #status {
      position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
      font-size: 14px; font-weight: 600; z-index: 20; pointer-events: none;
    }
  </style>
  <script type="importmap">
  {
    "imports": {
      "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/"
    }
  }
  </script>
</head>
<body class="${initialTheme}">
  <div id="viewport"></div>
  <div id="status">Đang giải mã và khởi tạo mô hình 3D...</div>

  <div class="hud-top">
    <div class="panel">
      <h1 class="title">Mô Hình 3D HTXLNT 52,8 m³/ngày · ${escapeHtml(PROJECT_INFO.drawingCode)}</h1>
      <div class="sub">${escapeHtml(PROJECT_INFO.projectName)} · Xuất lúc ${escapeHtml(exportedAtLabel)}</div>
    </div>
    <div class="btn-row">
      <button class="btn" id="toggle-theme">Đổi nền Sáng / Tối</button>
      <button class="btn" id="reset-cam">Đặt lại góc nhìn</button>
    </div>
  </div>

  <div class="panel tank-strip">
    <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Thông số 9 ngăn bể</div>
    <div id="tank-list"></div>
  </div>

  <div class="panel hud-bottom" id="preset-bar"></div>

  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

    const GLB_BASE64 = "${glbBase64}";
    const PRESETS = ${presetsJson};
    const TANKS = ${tanksJson};
    const INIT_POS = ${JSON.stringify(cameraPosition)};
    const INIT_TARGET = ${JSON.stringify(cameraTarget)};

    const statusEl = document.getElementById('status');
    const container = document.getElementById('viewport');
    const tankList = document.getElementById('tank-list');
    const presetBar = document.getElementById('preset-bar');

    TANKS.forEach((t) => {
      const row = document.createElement('div');
      row.className = 'tank-item';
      row.innerHTML = '<span class="mono"><strong>' + t.code + '</strong> · ' + t.name + '</span><span class="mono">' + t.wl + '</span>';
      tankList.appendChild(row);
    });

    try {
      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const applyBg = () => {
        const dark = document.body.classList.contains('dark');
        scene.background = new THREE.Color(dark ? 0x0b1220 : 0xeef2f6);
      };
      applyBg();

      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 140);
      camera.position.set(...INIT_POS);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...INIT_TARGET);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = true;
      controls.screenSpacePanning = true;
      controls.panSpeed = 1.15;
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
      renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
      controls.update();

      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x94a3b8, 0.9);
      scene.add(hemi);
      const dir1 = new THREE.DirectionalLight(0xfff7ed, 1.5);
      dir1.position.set(14, 22, 16);
      scene.add(dir1);
      const dir2 = new THREE.DirectionalLight(0x93c5fd, 0.65);
      dir2.position.set(-14, 10, -14);
      scene.add(dir2);

      // Decode embedded GLB
      const binStr = atob(GLB_BASE64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);

      const loader = new GLTFLoader();
      loader.parse(bytes.buffer, '', (gltf) => {
        scene.add(gltf.scene);
        statusEl.style.display = 'none';
      }, (err) => {
        statusEl.textContent = 'Không thể giải mã dữ liệu 3D GLB: ' + (err?.message || err);
      });

      PRESETS.forEach((p, idx) => {
        const b = document.createElement('button');
        b.className = 'btn' + (idx === 0 ? ' active' : '');
        b.textContent = p.label;
        b.addEventListener('click', () => {
          document.querySelectorAll('#preset-bar .btn').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
          camera.position.set(...p.position);
          controls.target.set(...p.target);
          controls.update();
        });
        presetBar.appendChild(b);
      });

      document.getElementById('toggle-theme').addEventListener('click', () => {
        document.body.classList.toggle('dark');
        document.body.classList.toggle('light');
        applyBg();
      });

      document.getElementById('reset-cam').addEventListener('click', () => {
        camera.position.set(...INIT_POS);
        controls.target.set(...INIT_TARGET);
        controls.update();
      });

      window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
      });

      const animate = () => {
        requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();
    } catch (err) {
      statusEl.textContent = 'Cần kết nối Internet để tải thư viện hiển thị Three.js cho file 3D tương tác (lưu ý: file Báo cáo Kỹ thuật HTML hoạt động 100% offline).';
    }
  </script>
</body>
</html>`;
}
