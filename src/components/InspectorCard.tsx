import React from 'react';
import { Crosshair, Layers, Maximize2, Minimize2, X } from 'lucide-react';
import {
  ThemeMode,
  getEntityInfo,
  isTankSpec,
} from '../data/wwtpData';
import { ExplodeSegments } from '../three/WWTPScene';

interface InspectorCardProps {
  selectedId: string | null;
  theme: ThemeMode;
  autoExplodeEnabled: boolean;
  explodeSegments: ExplodeSegments;
  autoExplodeCollapsed: boolean;
  onToggleAutoExplode: () => void;
  onToggleExplodeSegment: (seg: keyof ExplodeSegments) => void;
  onToggleAutoExplodeCollapsed: () => void;
  onClose: () => void;
  onFocus: (id: string) => void;
}

const SEGMENT_OPTIONS: { key: keyof ExplodeSegments; label: string }[] = [
  { key: 'tank', label: 'Bể (Nắp)' },
  { key: 'equipment', label: 'Thiết bị' },
  { key: 'piping', label: 'Hệ thống ống' },
];

export const InspectorCard: React.FC<InspectorCardProps> = ({
  selectedId,
  theme,
  autoExplodeEnabled,
  explodeSegments,
  autoExplodeCollapsed,
  onToggleAutoExplode,
  onToggleExplodeSegment,
  onToggleAutoExplodeCollapsed,
  onClose,
  onFocus,
}) => {
  if (!selectedId) return null;
  const info = getEntityInfo(selectedId);
  if (!info) return null;

  const isDark = theme === 'dark-studio';
  const isTank = isTankSpec(info);

  return (
    <aside
      className={`fixed top-[var(--hud-right-top,72px)] right-4 z-25 w-[340px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-var(--hud-right-top,72px)-96px)] flex flex-col border rounded-lg shadow-xl overflow-hidden ${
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
          <div className="flex items-center gap-2 text-xs font-mono text-sky-600 dark:text-sky-400">
            <span className="font-semibold">{info.code}</span>
            <span aria-hidden="true">·</span>
            <span>{isTank ? `Công đoạn ${info.stageOrder}/9` : info.location}</span>
          </div>
          <h3 className="mt-0.5 text-sm font-semibold leading-snug">{info.name}</h3>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onFocus(info.id)}
            title="Di chuyển camera tới hạng mục này"
            className={`p-1.5 rounded transition-colors cursor-pointer ${
              isDark
                ? 'text-slate-300 hover:bg-slate-800 hover:text-sky-400'
                : 'text-slate-600 hover:bg-slate-100 hover:text-sky-700'
            }`}
          >
            <Crosshair className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Đóng thông tin (Esc)"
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
        {isTank ? (
          <>
            {/* Segmented Auto-Explode Quick Control Strip */}
            <div
              className={`p-2.5 rounded border space-y-2 ${
                isDark
                  ? 'bg-slate-900/90 border-slate-700/90'
                  : 'bg-slate-50/90 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Layers className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span className="text-[11px] font-semibold truncate">
                    Bung phân đoạn {info.code}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {autoExplodeEnabled && (
                    <button
                      type="button"
                      onClick={onToggleAutoExplodeCollapsed}
                      title={
                        autoExplodeCollapsed
                          ? 'Bung lại các lớp của bể đang chọn'
                          : 'Thu gọn tạm thời mà không đóng thông tin bể'
                      }
                      className={`flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                        autoExplodeCollapsed
                          ? 'bg-sky-600 border-sky-500 text-white hover:bg-sky-700'
                          : isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-200 hover:border-sky-400'
                            : 'bg-white border-slate-300 text-slate-700 hover:border-sky-600'
                      }`}
                    >
                      {autoExplodeCollapsed ? (
                        <>
                          <Maximize2 className="w-3 h-3" />
                          <span>Bung lại</span>
                        </>
                      ) : (
                        <>
                          <Minimize2 className="w-3 h-3" />
                          <span>Thu gọn</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onToggleAutoExplode}
                    title="Bật / Tắt chế độ tự động bung mô hình khi chọn bể (Phím E)"
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded border transition-colors cursor-pointer ${
                      autoExplodeEnabled
                        ? 'bg-sky-600 border-sky-500 text-white hover:bg-sky-700'
                        : isDark
                          ? 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                          : 'bg-white border-slate-300 text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {autoExplodeEnabled ? 'Tự bung: Bật' : 'Tự bung: Tắt'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {SEGMENT_OPTIONS.map((seg) => {
                  const active = explodeSegments[seg.key];
                  return (
                    <button
                      key={seg.key}
                      type="button"
                      onClick={() => onToggleExplodeSegment(seg.key)}
                      className={`px-1.5 py-1 text-[11px] font-medium rounded border text-center transition-colors truncate cursor-pointer ${
                        active
                          ? isDark
                            ? 'bg-sky-950 border-sky-500 text-sky-200'
                            : 'bg-sky-50 border-sky-600 text-sky-900'
                          : isDark
                            ? 'bg-slate-900 border-slate-700 text-slate-500 hover:text-slate-300'
                            : 'bg-white border-slate-200 text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {seg.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {info.isUpdated1211 && (
              <div
                className={`px-2.5 py-2 rounded border text-xs leading-relaxed ${
                  isDark
                    ? 'bg-sky-950/60 border-sky-700/70 text-sky-200'
                    : 'bg-sky-50 border-sky-200 text-sky-900'
                }`}
              >
                Cập nhật thuyết minh 12.11: Đã lược bỏ bơm WP03-A/B, chuyển sang tự chảy tràn ống
                PVC D114/D140 sang T04 (tiết kiệm 9,60 kWh/ngày).
              </div>
            )}

            {/* Key Hydraulic Metrics Grid */}
            <div
              className={`grid grid-cols-2 gap-px rounded overflow-hidden border ${
                isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-200 border-slate-200'
              }`}
            >
              <div className={`p-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Kích thước lọt lòng</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums">
                  {info.lengthMm.toLocaleString('vi-VN')} × {info.widthMm.toLocaleString('vi-VN')} mm
                </div>
              </div>
              <div className={`p-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Mực nước làm việc</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                  WL = {info.wlM.toFixed(2)} m
                </div>
              </div>
              <div className={`p-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Thể tích hữu dụng</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums">
                  {info.volumeM3.toFixed(2)} m³
                </div>
              </div>
              <div className={`p-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Thời gian lưu HRT</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums">{info.hrtLabel}</div>
              </div>
            </div>

            <p className="leading-relaxed text-slate-600 dark:text-slate-300">{info.summary}</p>

            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                Thiết bị & phụ kiện công nghệ
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                {info.equipmentList.map((eq, idx) => (
                  <li key={idx} className="leading-relaxed">
                    — {eq}
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 leading-relaxed">
              {info.hydraulicsNote}
            </div>
          </>
        ) : (
          <>
            <div
              className={`grid grid-cols-1 gap-px rounded overflow-hidden border ${
                isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-200 border-slate-200'
              }`}
            >
              <div className={`p-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Số lượng / Cấu hình</div>
                <div className="mt-0.5 font-medium">{info.quantity}</div>
              </div>
              <div className={`p-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Công suất / Tiêu chuẩn</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                  {info.powerKw}
                </div>
              </div>
              <div className={`p-2.5 ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Thông số P&ID</div>
                <div className="mt-0.5 font-mono leading-relaxed">{info.specs}</div>
              </div>
            </div>

            <p className="leading-relaxed text-slate-600 dark:text-slate-300">{info.summary}</p>
          </>
        )}
      </div>
    </aside>
  );
};
