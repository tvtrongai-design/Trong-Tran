import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ThemeMode } from '../data/wwtpData';
import { formatCadElevation } from '../types/annotations';
import { ApprovedSleeveItem, ClashIssue, ClashScanSummary } from '../types/clashes';

type ClashFilterTab = 'exterior' | 'in-tank' | 'all-clashes' | 'sleeves';

interface ClashPanelProps {
  open: boolean;
  theme: ThemeMode;
  summary: ClashScanSummary | null;
  selectedClashId: string | null;
  overlayEnabled: boolean;
  showSleeves3D: boolean;
  toleranceMm: number;
  onToggleOverlay: () => void;
  onToggleSleeves3D: () => void;
  onChangeToleranceMm: (mm: number) => void;
  onRescan: () => void;
  onSelectClash: (clash: ClashIssue) => void;
  onSelectSleeve: (sleeve: ApprovedSleeveItem) => void;
  onExportCsv: () => void;
  onClose: () => void;
}

const TOLERANCE_OPTIONS = [0, 10, 20, 30];

export function ClashPanel({
  open,
  theme,
  summary,
  selectedClashId,
  overlayEnabled,
  showSleeves3D,
  toleranceMm,
  onToggleOverlay,
  onToggleSleeves3D,
  onChangeToleranceMm,
  onRescan,
  onSelectClash,
  onSelectSleeve,
  onExportCsv,
  onClose,
}: ClashPanelProps) {
  const [filterTab, setFilterTab] = useState<ClashFilterTab>('exterior');
  const isDark = theme === 'dark-studio';

  const filteredClashes = useMemo(() => {
    if (!summary) return [];
    if (filterTab === 'exterior') {
      return summary.issues.filter((i) => i.scope === 'exterior');
    }
    if (filterTab === 'in-tank') {
      return summary.issues.filter((i) => i.scope === 'in-tank');
    }
    return summary.issues;
  }, [summary, filterTab]);

  if (!open) return null;

  const hardCount = summary?.hardClashCount ?? 0;
  const exteriorCount = summary?.exteriorClashCount ?? 0;
  const inTankCount = summary?.inTankClashCount ?? 0;
  const sleeveCount = summary?.approvedSleeveCount ?? 0;

  return (
    <aside
      aria-label="Kiểm tra va chạm BIM 3D"
      className={`fixed top-[var(--hud-right-top,72px)] right-4 z-30 w-[378px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-var(--hud-right-top,72px)-76px)] flex flex-col rounded-lg border shadow-xl overflow-hidden ${
        isDark
          ? 'bg-[#0f172a]/96 border-slate-700 text-slate-100'
          : 'bg-white/96 border-slate-300 text-slate-900'
      }`}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 border-b shrink-0 ${
          isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-200 bg-slate-50'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {hardCount > 0 ? (
            <ShieldAlert className="w-4 h-4 shrink-0 text-red-500" />
          ) : (
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          )}
          <div className="min-w-0">
            <h2 className="text-xs font-bold tracking-tight truncate">
              Báo cáo kiểm tra va chạm 3D (BIM)
            </h2>
            <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
              {summary
                ? `${summary.pipeCount} tuyến ống · ${summary.concreteCount} cấu kiện BTCT · ${summary.durationMs} ms`
                : 'Đang phân tích hình học 3D...'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onRescan}
            title="Quét lại va chạm hình học 3D"
            className={`p-1.5 rounded border transition-colors cursor-pointer ${
              isDark
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-sky-300'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-sky-700'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Đóng báo cáo va chạm"
            className={`p-1.5 rounded border transition-colors cursor-pointer ${
              isDark
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Summary KPI Row */}
      <div
        className={`grid grid-cols-3 divide-x border-b shrink-0 ${
          isDark ? 'divide-slate-800 border-slate-800' : 'divide-slate-200 border-slate-200'
        }`}
      >
        <div className="px-2.5 py-2 text-center">
          <div
            className={`font-mono text-base font-bold tabular-nums ${
              exteriorCount > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {exteriorCount}
          </div>
          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Ngoài bể ngầm
          </div>
        </div>
        <div className="px-2.5 py-2 text-center">
          <div
            className={`font-mono text-base font-bold tabular-nums ${
              inTankCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {inTankCount}
          </div>
          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Trong bể ngầm
          </div>
        </div>
        <div className="px-2.5 py-2 text-center">
          <div className="font-mono text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {sleeveCount}
          </div>
          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Sleeve đã đặt
          </div>
        </div>
      </div>

      {/* Confirmed Exterior Zero-Clash & Cast-in-Place Sleeve Banner */}
      <div
        className={`px-3.5 py-1.5 border-b flex items-start gap-2 text-[10px] leading-snug shrink-0 ${
          isDark
            ? 'bg-emerald-950/35 border-slate-800 text-emerald-300'
            : 'bg-emerald-50/90 border-emerald-200/80 text-emerald-800'
        }`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-500" />
        <span>
          {exteriorCount === 0 ? (
            <>
              <strong>Ngoài bể ngầm đạt 0 va chạm</strong> (đã phân tầng 5 cao độ mương ống &amp; nhà ĐH). Miễn trừ{' '}
              <strong>{sleeveCount}</strong> ống chờ <strong>Sleeve</strong> xuyên vách BTCT.
            </>
          ) : (
            <>
              Còn <strong>{exteriorCount}</strong> va chạm ngoài bể ở dung sai {toleranceMm} mm · Miễn trừ{' '}
              <strong>{sleeveCount}</strong> ống chờ <strong>Sleeve</strong>.
            </>
          )}
        </span>
      </div>

      {/* Controls: 3D Overlay Toggles + Tolerance Selector */}
      <div
        className={`px-3.5 py-2.5 border-b space-y-2 shrink-0 ${
          isDark ? 'border-slate-800 bg-slate-900/40' : 'border-slate-200 bg-slate-50/60'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleOverlay}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-semibold transition-colors cursor-pointer ${
              overlayEnabled
                ? 'bg-red-600 border-red-500 text-white hover:bg-red-700'
                : isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-red-400'
                  : 'bg-white border-slate-300 text-slate-700 hover:border-red-500'
            }`}
          >
            {overlayEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{overlayEnabled ? 'Cảnh báo đỏ 3D: Bật' : 'Cảnh báo đỏ 3D: Tắt'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSleeves3D}
            title="Hiển thị các vị trí ống chờ Sleeve đã đặt khi đổ bê tông bằng dấu màu xanh lục trên mô hình 3D"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
              showSleeves3D
                ? isDark
                  ? 'bg-emerald-950/80 border-emerald-600 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-500 text-emerald-800'
                : isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-emerald-500'
                  : 'bg-white border-slate-300 text-slate-700 hover:border-emerald-600'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Hiện Sleeve</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-600 dark:text-slate-400">
            Dung sai khoảng hở:
          </span>
          <div className="flex items-center gap-1">
            {TOLERANCE_OPTIONS.map((mm) => (
              <button
                key={mm}
                type="button"
                onClick={() => onChangeToleranceMm(mm)}
                className={`px-2 py-0.5 rounded border font-mono text-[10px] font-semibold transition-colors cursor-pointer ${
                  toleranceMm === mm
                    ? 'bg-sky-600 border-sky-500 text-white'
                    : isDark
                      ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-sky-400'
                      : 'bg-white border-slate-300 text-slate-700 hover:border-sky-500'
                }`}
              >
                {mm}mm
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filter Tabs + Export CSV */}
      <div
        className={`flex items-center justify-between gap-1 px-3 py-1.5 border-b shrink-0 ${
          isDark ? 'border-slate-800' : 'border-slate-200'
        }`}
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'exterior', label: `Ngoài bể (${exteriorCount})` },
              { id: 'in-tank', label: `Trong bể (${inTankCount})` },
              { id: 'all-clashes', label: `Tất cả (${hardCount})` },
              { id: 'sleeves', label: `Sleeve (${sleeveCount})` },
            ] as { id: ClashFilterTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`px-2 py-1 rounded text-[10px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                filterTab === tab.id
                  ? tab.id === 'sleeves' || (tab.id === 'exterior' && exteriorCount === 0)
                    ? 'bg-emerald-600 text-white'
                    : isDark
                      ? 'bg-slate-700 text-white'
                      : 'bg-slate-800 text-white'
                  : isDark
                    ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {summary && (summary.issues.length > 0 || summary.approvedSleeves.length > 0) && (
          <button
            type="button"
            onClick={onExportCsv}
            title="Xuất báo cáo va chạm & danh mục Sleeve (.csv)"
            className={`flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-semibold shrink-0 cursor-pointer transition-colors ${
              isDark
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Download className="w-3 h-3" />
            <span>CSV</span>
          </button>
        )}
      </div>

      {/* Clash / Approved Sleeve List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {filterTab === 'sleeves' ? (
          summary && summary.approvedSleeves.length > 0 ? (
            summary.approvedSleeves.map((sleeve) => {
              const isSelected = selectedClashId === sleeve.id;
              return (
                <button
                  key={sleeve.id}
                  type="button"
                  onClick={() => onSelectSleeve(sleeve)}
                  className={`w-full text-left rounded-md border p-2.5 transition-colors cursor-pointer ${
                    isSelected
                      ? isDark
                        ? 'bg-emerald-950/55 border-emerald-500'
                        : 'bg-emerald-50 border-emerald-500'
                      : isDark
                        ? 'bg-slate-900/75 border-slate-800 hover:border-emerald-600/70'
                        : 'bg-white border-slate-200 hover:border-emerald-500'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        {sleeve.id}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          isDark
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/80'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        Đã đặt Sleeve · Đạt
                      </span>
                    </div>
                    <Crosshair className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  </div>

                  <div className="mt-1.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold leading-snug">
                      <span
                        className="w-2.5 h-2.5 rounded-[2px] shrink-0 border border-black/15 dark:border-white/20"
                        style={{ backgroundColor: sleeve.pipeColor }}
                      />
                      <span className="truncate">{sleeve.pipeLabel}</span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug pl-4">
                      → {sleeve.targetLabel}
                    </div>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 pl-4">
                    <span>Dày vách: {sleeve.wallThicknessMm} mm</span>
                    <span>Cốt Y: {formatCadElevation(sleeve.position[1])}</span>
                  </div>

                  {isSelected && (
                    <div
                      className={`mt-2 pt-2 border-t text-[11px] space-y-1 ${
                        isDark ? 'border-slate-800 text-slate-300' : 'border-slate-200 text-slate-700'
                      }`}
                    >
                      <div>
                        <span className="font-semibold">Vị trí:</span> {sleeve.zoneLabel} (X=
                        {sleeve.position[0].toFixed(2)}m, Z={sleeve.position[2].toFixed(2)}m)
                      </div>
                      <div className="text-emerald-700 dark:text-emerald-300">
                        {sleeve.statusNote}
                      </div>
                    </div>
                  )}
                </button>
              );
            })
          ) : (
            <div className="py-8 px-4 text-center text-xs text-slate-500">
              Chưa ghi nhận vị trí ống chờ xuyên vách nào.
            </div>
          )
        ) : filteredClashes.length === 0 ? (
          <div className="py-8 px-4 text-center">
            <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2" />
            <div className="text-xs font-semibold">
              {filterTab === 'exterior'
                ? 'Đã xử lý triệt để: 0 va chạm bên ngoài cụm bể ngầm!'
                : 'Không có va chạm không hợp lệ trong mục này'}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {filterTab === 'exterior'
                ? `Toàn bộ tuyến ống trong mương kỹ thuật, mương nhánh và nhà điều hành đạt chuẩn phân tầng 5 lớp (dung sai ${toleranceMm} mm).`
                : `Tất cả ${sleeveCount} vị trí ống xuyên vách BTCT đã đặt ống chờ Sleeve đều hợp lệ theo dung sai ${toleranceMm} mm.`}
            </p>
          </div>
        ) : (
          filteredClashes.map((clash) => {
            const isSelected = selectedClashId === clash.id;
            return (
              <button
                key={clash.id}
                type="button"
                onClick={() => onSelectClash(clash)}
                className={`w-full text-left rounded-md border p-2.5 transition-colors cursor-pointer ${
                  isSelected
                    ? isDark
                      ? 'bg-red-950/55 border-red-500'
                      : 'bg-red-50 border-red-500'
                    : isDark
                      ? 'bg-slate-900/75 border-slate-800 hover:border-red-500/60'
                      : 'bg-white border-slate-200 hover:border-red-400'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AlertOctagon className="w-3.5 h-3.5 text-red-500 shrink-0" />
                    <span className="font-mono text-[11px] font-bold text-red-600 dark:text-red-400">
                      {clash.id}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        isDark
                          ? 'bg-red-950 text-red-300 border border-red-800/80'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {clash.type === 'pipe-pipe' ? 'Va chạm Ống – Ống' : 'Ngậm thân BTCT'}
                    </span>
                  </div>
                  <Crosshair className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                </div>

                <div className="mt-1.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold leading-snug">
                    <span
                      className="w-2.5 h-2.5 rounded-[2px] shrink-0 border border-black/15 dark:border-white/20"
                      style={{ backgroundColor: clash.pipeColor }}
                    />
                    <span className="truncate">{clash.pipeLabel}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug pl-4">
                    ↔ {clash.targetLabel}
                  </div>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 pl-4">
                  <span>Lấn: {clash.penetrationDepthMm} mm</span>
                  <span>Dài: {clash.spanLengthMm} mm</span>
                  <span>Cốt Y: {formatCadElevation(clash.position[1])}</span>
                </div>

                {isSelected && (
                  <div
                    className={`mt-2 pt-2 border-t text-[11px] space-y-1 ${
                      isDark ? 'border-slate-800 text-slate-300' : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    <div>
                      <span className="font-semibold">Khu vực:</span> {clash.zoneLabel} (X=
                      {clash.position[0].toFixed(2)}m, Z={clash.position[2].toFixed(2)}m)
                    </div>
                    <div>
                      <span className="font-semibold">Đánh giá:</span> {clash.reason}
                    </div>
                    <div className="text-red-600 dark:text-red-300">
                      <span className="font-semibold">Xử lý đề xuất:</span> {clash.recommendation}
                    </div>
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
