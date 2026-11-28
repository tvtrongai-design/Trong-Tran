import React from 'react';
import { Crosshair, Plus, Ruler, RotateCcw, Trash2, X } from 'lucide-react';
import { ThemeMode } from '../data/wwtpData';
import { formatCadElevation } from '../types/annotations';
import {
  DistanceMeasurement,
  MeasureUnit,
  MeasurementPoint,
  formatDistanceValue,
  formatSignedElevationDelta,
} from '../types/measurements';

interface MeasurePanelProps {
  theme: ThemeMode;
  measureMode: boolean;
  measureDraftStart: MeasurementPoint | null;
  selectedMeasurement: DistanceMeasurement | null;
  measureUnit: MeasureUnit;
  onChangeUnit: (unit: MeasureUnit) => void;
  onCancelDraftPoint: () => void;
  onStartNewMeasure: () => void;
  onFocusMeasurement: (m: DistanceMeasurement) => void;
  onDeleteMeasurement: (id: string) => void;
  onClose: () => void;
}

export const MeasurePanel: React.FC<MeasurePanelProps> = ({
  theme,
  measureMode,
  measureDraftStart,
  selectedMeasurement,
  measureUnit,
  onChangeUnit,
  onCancelDraftPoint,
  onStartNewMeasure,
  onFocusMeasurement,
  onDeleteMeasurement,
  onClose,
}) => {
  if (!measureMode && !selectedMeasurement) return null;

  const isDark = theme === 'dark-studio';
  const subSurfaceCls = isDark
    ? 'bg-slate-800/90 border-slate-700'
    : 'bg-slate-100 border-slate-200';

  return (
    <aside
      className={`fixed top-[var(--hud-right-top,72px)] right-4 z-30 w-[356px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-var(--hud-right-top,72px)-96px)] flex flex-col border rounded-lg shadow-xl overflow-hidden ${
        isDark
          ? 'bg-[#0f172a]/96 border-slate-700 text-slate-100'
          : 'bg-white/96 border-slate-300 text-slate-900'
      }`}
    >
      {/* Header */}
      <div
        className={`flex items-start justify-between gap-2 px-4 py-3 border-b ${
          isDark ? 'border-slate-800' : 'border-slate-200'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-mono text-teal-600 dark:text-teal-400">
            <Ruler className="w-3.5 h-3.5 shrink-0" />
            <span className="font-semibold">
              {measureMode
                ? measureDraftStart
                  ? 'Đo kích thước 3D · Bước 2/2'
                  : 'Đo kích thước 3D · Bước 1/2'
                : `Phép đo #M${selectedMeasurement!.index}`}
            </span>
          </div>
          <h3 className="mt-0.5 text-sm font-semibold leading-snug">
            {measureMode
              ? measureDraftStart
                ? 'Chọn điểm thứ 2 trên mô hình'
                : 'Chọn điểm đầu trên mô hình'
              : `${formatDistanceValue(selectedMeasurement!.distanceM, 'm')} · ${formatDistanceValue(selectedMeasurement!.distanceM, 'mm')}`}
          </h3>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Unit Switcher */}
          <div className={`flex items-center gap-0.5 p-0.5 rounded border mr-1 ${subSurfaceCls}`}>
            {(['m', 'mm'] as MeasureUnit[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => onChangeUnit(u)}
                className={`px-1.5 py-0.5 font-mono text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                  measureUnit === u
                    ? 'bg-teal-600 text-white'
                    : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {u}
              </button>
            ))}
          </div>

          {!measureMode && selectedMeasurement && (
            <button
              type="button"
              onClick={() => onFocusMeasurement(selectedMeasurement)}
              title="Tập trung camera vào đoạn đo"
              className={`p-1.5 rounded transition-colors cursor-pointer ${
                isDark
                  ? 'text-slate-300 hover:bg-slate-800 hover:text-teal-400'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-teal-700'
              }`}
            >
              <Crosshair className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Đóng (Esc)"
            className={`p-1.5 rounded transition-colors cursor-pointer ${
              isDark
                ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="px-4 py-3 overflow-y-auto tech-scroll space-y-3 text-xs">
        {measureMode ? (
          <>
            <p className="leading-relaxed text-slate-600 dark:text-slate-300">
              {measureDraftStart
                ? 'Di chuyển chuột tới vị trí lắp đặt thứ 2 (thành bể, tim ống, mặt bích, thiết bị) để xem khoảng cách tức thời và bấm chọn để lưu phép đo.'
                : 'Bấm vào bất kỳ bề mặt nào trên kết cấu bể, đường ống công nghệ, mương kỹ thuật hoặc thiết bị để xác định Điểm 1. Bạn vẫn có thể xoay/zoom camera bình thường.'}
            </p>

            {measureDraftStart && (
              <div
                className={`p-3 rounded border space-y-1.5 ${
                  isDark
                    ? 'bg-slate-900/80 border-slate-700'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-teal-600 dark:text-teal-400">
                    Điểm 1 · {measureDraftStart.zoneLabel}
                  </span>
                  <button
                    type="button"
                    onClick={onCancelDraftPoint}
                    className="flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Chọn lại điểm 1</span>
                  </button>
                </div>
                <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>
                    X {measureDraftStart.position[0].toFixed(3)}m · Z{' '}
                    {measureDraftStart.position[2].toFixed(3)}m
                  </span>
                  <span>Cốt Y: {formatCadElevation(measureDraftStart.position[1])}</span>
                </div>
              </div>
            )}

            <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-200 dark:border-slate-800">
              Mẹo: Dùng chế độ <span className="font-semibold">X-Ray</span> hoặc{' '}
              <span className="font-semibold">Tắt nắp bể</span> trong tab Lớp để đo trực tiếp các
              cụm bơm, đĩa khí và ống âm bên trong bể.
            </div>
          </>
        ) : (
          selectedMeasurement && (
            <>
              {/* Dimensional Breakdown Grid */}
              <div
                className={`grid grid-cols-2 gap-px rounded overflow-hidden border ${
                  isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-200 border-slate-200'
                }`}
              >
                <div className={`p-2.5 col-span-2 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Khoảng cách 3D trực tiếp (L)
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <span className="font-mono text-base font-bold tabular-nums text-teal-600 dark:text-teal-400">
                      {formatDistanceValue(selectedMeasurement.distanceM, measureUnit)}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {measureUnit === 'm'
                        ? formatDistanceValue(selectedMeasurement.distanceM, 'mm')
                        : formatDistanceValue(selectedMeasurement.distanceM, 'm')}
                    </span>
                  </div>
                </div>

                <div className={`p-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Khoảng cách mặt bằng (ΔXZ)
                  </div>
                  <div className="mt-0.5 font-mono font-semibold tabular-nums">
                    {formatDistanceValue(selectedMeasurement.horizDistM, measureUnit)}
                  </div>
                </div>

                <div className={`p-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Chênh cao độ (ΔY)
                  </div>
                  <div className="mt-0.5 font-mono font-semibold tabular-nums">
                    {formatSignedElevationDelta(selectedMeasurement.dyM, measureUnit)}
                  </div>
                </div>

                <div className={`p-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Theo trục Đông–Tây (ΔX)
                  </div>
                  <div className="mt-0.5 font-mono font-semibold tabular-nums">
                    {formatDistanceValue(selectedMeasurement.dxM, measureUnit)}
                  </div>
                </div>

                <div className={`p-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Theo trục Bắc–Nam (ΔZ)
                  </div>
                  <div className="mt-0.5 font-mono font-semibold tabular-nums">
                    {formatDistanceValue(selectedMeasurement.dzM, measureUnit)}
                  </div>
                </div>
              </div>

              {/* Point 1 & Point 2 Details */}
              <div className="space-y-2">
                <div
                  className={`p-2.5 rounded border ${
                    isDark
                      ? 'bg-slate-900/70 border-slate-800'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-semibold text-teal-600 dark:text-teal-400">
                      Điểm A · {selectedMeasurement.p1.zoneLabel}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 flex items-center justify-between">
                    <span>
                      X {selectedMeasurement.p1.position[0].toFixed(3)}m · Z{' '}
                      {selectedMeasurement.p1.position[2].toFixed(3)}m
                    </span>
                    <span>Cốt Y: {formatCadElevation(selectedMeasurement.p1.position[1])}</span>
                  </div>
                </div>

                <div
                  className={`p-2.5 rounded border ${
                    isDark
                      ? 'bg-slate-900/70 border-slate-800'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-semibold text-teal-600 dark:text-teal-400">
                      Điểm B · {selectedMeasurement.p2.zoneLabel}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 flex items-center justify-between">
                    <span>
                      X {selectedMeasurement.p2.position[0].toFixed(3)}m · Z{' '}
                      {selectedMeasurement.p2.position[2].toFixed(3)}m
                    </span>
                    <span>Cốt Y: {formatCadElevation(selectedMeasurement.p2.position[1])}</span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onStartNewMeasure}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Đo khoảng cách mới (M)</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteMeasurement(selectedMeasurement.id)}
                  title="Xóa phép đo này"
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded border text-xs font-medium cursor-pointer transition-colors ${
                    isDark
                      ? 'border-slate-700 text-red-400 hover:bg-red-950/50 hover:border-red-500'
                      : 'border-slate-300 text-red-600 hover:bg-red-50 hover:border-red-500'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa</span>
                </button>
              </div>
            </>
          )
        )}
      </div>
    </aside>
  );
};
