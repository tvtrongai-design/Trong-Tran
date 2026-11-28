import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, FileCode2, FileDown, X } from 'lucide-react';
import {
  CHEMICAL_TABLE,
  POWER_TABLE,
  PROJECT_INFO,
  TANKS,
  ThemeMode,
  WATER_QUALITY_TABLE,
} from '../data/wwtpData';

type DrawerTab = 'pid' | 'qcvn' | 'opex';

interface PidAndReportDrawerProps {
  open: boolean;
  theme: ThemeMode;
  selectedId: string | null;
  onClose: () => void;
  onJumpToEntity: (id: string) => void;
  onExportReportHtml?: () => void;
  onExportReportPdf?: () => void;
  exportingPdf?: boolean;
}

const PID_MAIN_CHAIN: {
  id: string;
  code: string;
  label: string;
  sub: string;
  flowType: 'pump' | 'gravity';
  flowNote: string;
}[] = [
  {
    id: 'T01-A',
    code: 'T01-A',
    label: 'Lắng thô kỵ khí 1',
    sub: 'WL 1,70m · 6,12 m³ · SC01',
    flowType: 'gravity',
    flowNote: '3×PVC D114',
  },
  {
    id: 'T01-B',
    code: 'T01-B',
    label: 'Kỵ khí tăng cường 2',
    sub: 'WL 1,70m · WP01B + DN34',
    flowType: 'pump',
    flowNote: 'WP01B → FLOWTECH R250',
  },
  {
    id: 'T02',
    code: 'T02',
    label: 'Điều hòa MBBR',
    sub: 'WL 3,00m · 27,26 m³ · 10 đĩa',
    flowType: 'pump',
    flowNote: 'WP02 (lưới 8×8mm)',
  },
  {
    id: 'T03',
    code: 'T03',
    label: 'Thiếu khí Anoxic',
    sub: 'WL 2,95m · MX03 · Bỏ WP03',
    flowType: 'gravity',
    flowNote: 'Tự chảy tràn D114/D140',
  },
  {
    id: 'T04',
    code: 'T04',
    label: 'Hiếu khí MBBR',
    sub: 'WL 2,90m · 41,67% MBBR · 10 đĩa',
    flowType: 'gravity',
    flowNote: 'Tự chảy D114 + Châm PAC',
  },
  {
    id: 'T05',
    code: 'T05',
    label: 'Lắng đứng sinh học',
    sub: 'WL 2,80m · Ống D500 + Răng cưa',
    flowType: 'gravity',
    flowNote: 'Máng tràn D114',
  },
  {
    id: 'T07A',
    code: 'T07A',
    label: 'Bể đệm trung gian',
    sub: 'WL 2,80m · 5,28 m³',
    flowType: 'pump',
    flowNote: 'Bơm lọc FP07A-A/B',
  },
  {
    id: 'FT07',
    code: 'FT07-A/B',
    label: 'Cột lọc áp lực Composite',
    sub: '10 bar · Cát + Than · FM07B',
    flowType: 'pump',
    flowNote: 'Châm Chlorine ĐL-02',
  },
  {
    id: 'T07B',
    code: 'T07B',
    label: 'Bể khử trùng Cột A',
    sub: 'WL 3,00m · WP07B → Cống',
    flowType: 'pump',
    flowNote: 'Đạt QCVN 14:2025 Cột A',
  },
];

const PID_AUX_UNITS = [
  { id: 'T06', code: 'T06', label: 'Bể chứa & phân hủy bùn', note: 'WL 2,90m · 11,60 m³ · Nhận bùn T01A & T05' },
  { id: 'AB04', code: 'AB04-A/B', label: 'Máy thổi khí Root Blower', note: '2,2 kW · 112,72 m³/h → T02, T04, T06' },
  { id: 'ChT', code: 'ChT01–04', label: '04 Hệ hóa chất định lượng', note: 'Mật rỉ · Chlorine · Na2CO3 · PAC' },
  { id: 'BH', code: 'BH / QH / DP', label: 'Tháp hấp thụ khử mùi', note: 'D500×2100 · HDPE D90 · QCVN 05:2023' },
  { id: 'EP', code: 'EP / EM', label: 'Tủ điện PLC/HMI', note: '380V/3P · Tự động luân phiên theo phao LS' },
  { id: 'TRENCH', code: 'MƯƠNG KT', label: 'Mương kỹ thuật kết nối', note: '600×700 mm · Cụm bể ↔ Nhà điều hành' },
];

export const PidAndReportDrawer: React.FC<PidAndReportDrawerProps> = ({
  open,
  theme,
  selectedId,
  onClose,
  onJumpToEntity,
  onExportReportHtml,
  onExportReportPdf,
  exportingPdf = false,
}) => {
  const [tab, setTab] = useState<DrawerTab>('pid');
  if (!open) return null;

  const isDark = theme === 'dark-studio';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-slate-950/60"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-5xl max-h-[88vh] flex flex-col border rounded-lg shadow-2xl overflow-hidden ${
          isDark
            ? 'bg-[#0f172a] border-slate-700 text-slate-100'
            : 'bg-white border-slate-300 text-slate-900'
        }`}
      >
        {/* Top Modal Header */}
        <div
          className={`flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Hồ Sơ Kỹ Thuật & Đối Chiếu Sơ Đồ P&ID — {PROJECT_INFO.drawingCode}
            </h2>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
              <span>{PROJECT_INFO.projectName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{PROJECT_INFO.peakCapacity}</span>
              <span aria-hidden="true">·</span>
              <span>{PROJECT_INFO.contractor}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onExportReportPdf && (
              <button
                type="button"
                onClick={onExportReportPdf}
                disabled={exportingPdf}
                title="Xuất trực tiếp hồ sơ kỹ thuật, ảnh 3D, QCVN 14 và thống kê kết quả đo sang file PDF"
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-rose-600 text-white hover:bg-rose-700 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{exportingPdf ? 'Đang tạo PDF...' : 'Xuất báo cáo PDF'}</span>
              </button>
            )}
            {onExportReportHtml && (
              <button
                type="button"
                onClick={onExportReportHtml}
                title="Xuất toàn bộ hồ sơ kỹ thuật, P&ID, QCVN 14 và phép đo thành file HTML độc lập"
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                  isDark
                    ? 'border-sky-500/60 bg-sky-950/60 text-sky-200 hover:bg-sky-900'
                    : 'border-sky-600/40 bg-sky-50 text-sky-800 hover:bg-sky-100'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>Xuất HTML</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded transition-colors cursor-pointer ${
                isDark
                  ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          className={`flex items-center gap-1 px-5 py-2 border-b ${
            isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-slate-50'
          }`}
        >
          {(
            [
              { id: 'pid', label: 'Sơ đồ P&ID & Bậc thang WL' },
              { id: 'qcvn', label: 'Hiệu suất QCVN 14:2025 (Cột A)' },
              { id: 'opex', label: 'Điện năng & Chi phí hóa chất' },
            ] as { id: DrawerTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? isDark
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-900 text-white'
                  : isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto tech-scroll p-5 space-y-6">
          {tab === 'pid' && (
            <>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold">
                    01. Dây chuyền công nghệ chính (Bấm vào từng khối để xem trực tiếp trên 3D)
                  </h3>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    Qxl = 2,20 m³/h · Tự chảy tràn T03 → T04 → T05
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {PID_MAIN_CHAIN.map((step, i) => {
                    const isActive = selectedId === step.id;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => {
                          onJumpToEntity(step.id);
                          onClose();
                        }}
                        className={`group text-left p-3 rounded-md border transition-colors cursor-pointer ${
                          isActive
                            ? 'border-sky-500 bg-sky-600/10'
                            : isDark
                              ? 'border-slate-700 bg-slate-900/70 hover:border-sky-400'
                              : 'border-slate-200 bg-slate-50/70 hover:border-sky-600 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400">
                            {String(i + 1).padStart(2, '0')}. {step.code}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-500 transition-colors" />
                        </div>
                        <div className="mt-1 text-xs font-semibold">{step.label}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {step.sub}
                        </div>
                        <div className="mt-2 pt-1.5 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                          Đầu ra: <span className="font-medium">{step.flowNote}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hydraulic Water Level Staircase Chart */}
              <div>
                <h3 className="text-sm font-semibold mb-3">
                  02. Biểu đồ bậc thang cao độ mực nước làm việc (WL) và thể tích hữu dụng 9 ngăn bể
                </h3>
                <div
                  className={`p-4 rounded-md border ${
                    isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="grid grid-cols-9 gap-2 items-end h-40">
                    {TANKS.map((t) => {
                      const pct = Math.round((t.wlM / 3.2) * 100);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            onJumpToEntity(t.id);
                            onClose();
                          }}
                          className="flex flex-col items-center h-full justify-end group cursor-pointer"
                        >
                          <span className="font-mono text-[10px] tabular-nums text-sky-600 dark:text-sky-400 mb-1">
                            {t.wlM.toFixed(2)}m
                          </span>
                          <div
                            className="w-full rounded-t transition-opacity group-hover:opacity-80 flex items-end justify-center pb-1"
                            style={{
                              height: `${pct}%`,
                              backgroundColor: t.id === 'T03' ? '#0284c7' : '#0ea5e9',
                            }}
                          >
                            <span className="font-mono text-[9px] text-white font-semibold tabular-nums">
                              {t.volumeM3.toFixed(1)}
                            </span>
                          </div>
                          <span className="mt-1.5 font-mono text-[10px] font-semibold">
                            {t.code}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Đơn vị trên cột: Mực nước WL (m) · Trong cột: Thể tích hữu dụng (m³)</span>
                    <span>Chênh áp tự chảy: T03 (2,95m) → T04 (2,90m) → T05 (2,80m)</span>
                  </div>
                </div>
              </div>

              {/* Auxiliary Systems */}
              <div>
                <h3 className="text-sm font-semibold mb-3">
                  03. Hệ thống phụ trợ, bùn, hóa chất & xử lý mùi (Bấm để tập trung 3D)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {PID_AUX_UNITS.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        onJumpToEntity(u.id);
                        onClose();
                      }}
                      className={`text-left p-3 rounded-md border transition-colors cursor-pointer ${
                        isDark
                          ? 'border-slate-700 bg-slate-900/70 hover:border-sky-400'
                          : 'border-slate-200 bg-white hover:border-sky-600'
                      }`}
                    >
                      <div className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400">
                        {u.code}
                      </div>
                      <div className="text-xs font-semibold mt-0.5">{u.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {u.note}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'qcvn' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">
                    Bảng cân bằng vật chất và hiệu suất xử lý qua từng công đoạn
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Cam kết chất lượng nước thải sau khử trùng T07B đạt {PROJECT_INFO.waterStandard}.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Đạt 100% chỉ tiêu Cột A</span>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-md">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr
                      className={
                        isDark
                          ? 'bg-slate-800 text-slate-200 border-b border-slate-700'
                          : 'bg-slate-100 text-slate-800 border-b border-slate-200'
                      }
                    >
                      <th className="px-3 py-2.5 font-semibold">Chỉ tiêu</th>
                      <th className="px-2.5 py-2.5 font-semibold text-right">Đầu vào</th>
                      <th className="px-2.5 py-2.5 font-semibold text-right">Qua T01A/B</th>
                      <th className="px-2.5 py-2.5 font-semibold text-right">Qua T02</th>
                      <th className="px-2.5 py-2.5 font-semibold text-right">Qua T03</th>
                      <th className="px-2.5 py-2.5 font-semibold text-right">Qua T04</th>
                      <th className="px-2.5 py-2.5 font-semibold text-right">T05+FT07</th>
                      <th className="px-3 py-2.5 font-semibold text-right text-sky-600 dark:text-sky-400">
                        Sau T07B
                      </th>
                      <th className="px-3 py-2.5 font-semibold text-right text-emerald-600 dark:text-emerald-400">
                        QCVN 14 (Cột A)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                    {WATER_QUALITY_TABLE.map((row) => (
                      <tr
                        key={row.parameter}
                        className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}
                      >
                        <td className="px-3 py-2 font-sans font-medium">
                          {row.parameter}{' '}
                          <span className="text-slate-400 font-normal">({row.unit})</span>
                        </td>
                        <td className="px-2.5 py-2 text-right">{row.inlet}</td>
                        <td className="px-2.5 py-2 text-right">{row.afterT01}</td>
                        <td className="px-2.5 py-2 text-right">{row.afterT02}</td>
                        <td className="px-2.5 py-2 text-right">{row.afterT03}</td>
                        <td className="px-2.5 py-2 text-right">{row.afterT04}</td>
                        <td className="px-2.5 py-2 text-right">{row.afterT05FT07}</td>
                        <td className="px-3 py-2 text-right font-bold text-sky-600 dark:text-sky-400">
                          {row.afterT07B}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                          {row.qcvnLimit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'opex' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Electrical Consumption */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-sm font-semibold">
                    Điện năng tiêu thụ (Đã bỏ bơm WP03-A/B)
                  </h3>
                  <span className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                    190,13 kWh/ngày · 3,60 kWh/m³
                  </span>
                </div>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-md">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr
                        className={
                          isDark
                            ? 'bg-slate-800 border-b border-slate-700'
                            : 'bg-slate-100 border-b border-slate-200'
                        }
                      >
                        <th className="px-2.5 py-2 text-left font-semibold">Thiết bị</th>
                        <th className="px-2 py-2 text-right font-semibold">kW</th>
                        <th className="px-2 py-2 text-right font-semibold">Giờ</th>
                        <th className="px-2.5 py-2 text-right font-semibold">kWh/ngày</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {POWER_TABLE.map((p) => (
                        <tr key={p.stt}>
                          <td className="px-2.5 py-1.5">
                            <span className="font-medium">{p.name}</span>{' '}
                            <span className="font-mono text-[11px] text-slate-400">({p.code})</span>
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                            {p.powerKw.toFixed(2)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                            {p.hoursPerDay}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono font-semibold tabular-nums">
                            {p.kwhPerDay.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Phương án tự chảy tràn T03 → T04 giảm trực tiếp 9,60 kWh/ngày so với phương án dùng
                  bơm WP03.
                </p>
              </div>

              {/* Chemical Operating Cost */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-sm font-semibold">
                    Dự toán 04 hệ hóa chất hằng ngày (Q = 52,8 m³/ngày)
                  </h3>
                  <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    65.472 VNĐ/ngày · 1.240 VNĐ/m³
                  </span>
                </div>
                <div className="space-y-2.5">
                  {CHEMICAL_TABLE.map((c) => {
                    const share = Math.round((c.costPerDayVnd / PROJECT_INFO.totalChemVnd) * 100);
                    return (
                      <div
                        key={c.stt}
                        className={`p-3 rounded-md border ${
                          isDark
                            ? 'border-slate-700 bg-slate-900/60'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">
                            {c.name}{' '}
                            <span className="font-mono text-slate-400">({c.tankCode})</span>
                          </span>
                          <span className="font-mono text-xs font-bold tabular-nums">
                            {c.costPerDayVnd.toLocaleString('vi-VN')} đ/ngày
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          <span>
                            Định mức: {c.dosageKgM3.toFixed(3)} kg/m³ · {c.kgPerDay.toFixed(3)} kg/ngày
                          </span>
                          <span>{share}% chi phí</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded"
                            style={{ width: `${share}%`, backgroundColor: c.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
