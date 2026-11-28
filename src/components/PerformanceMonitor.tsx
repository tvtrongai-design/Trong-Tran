import React from 'react';
import { Activity, Cpu, Layers, X } from 'lucide-react';
import { ThemeMode } from '../data/wwtpData';
import { PerformanceStats } from '../three/WWTPScene';

interface PerformanceMonitorProps {
  theme: ThemeMode;
  open: boolean;
  stats: PerformanceStats | null;
  onToggle: () => void;
}

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString('vi-VN');
}

export const PerformanceMonitor: React.FC<PerformanceMonitorProps> = ({
  theme,
  open,
  stats,
  onToggle,
}) => {
  const isDark = theme === 'dark-studio';

  const fps = stats?.fps ?? 0;
  const fpsColorCls =
    fps >= 50
      ? 'text-emerald-500 dark:text-emerald-400'
      : fps >= 30
        ? 'text-amber-500 dark:text-amber-400'
        : 'text-rose-500 dark:text-rose-400';

  const fpsDotCls =
    fps >= 50 ? 'bg-emerald-500' : fps >= 30 ? 'bg-amber-500' : 'bg-rose-500';

  const strokeColor = fps >= 50 ? '#10b981' : fps >= 30 ? '#f59e0b' : '#f43f5e';

  const history = stats?.fpsHistory ?? [];
  const sparkPoints =
    history.length > 1
      ? history
          .map((val, idx) => {
            const x = (idx / (history.length - 1)) * 100;
            const clamped = Math.max(0, Math.min(70, val));
            const y = 26 - (clamped / 70) * 24;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : '';

  const heapPct =
    stats && stats.jsHeapUsedMb !== null && stats.jsHeapLimitMb && stats.jsHeapLimitMb > 0
      ? Math.min(100, Math.max(2, (stats.jsHeapUsedMb / stats.jsHeapLimitMb) * 100))
      : null;

  return (
    <div className="fixed bottom-4 left-4 z-35 flex flex-col items-start pointer-events-auto">
      {open && (
        <div
          className={`mb-2 w-[256px] rounded-lg border shadow-xl backdrop-blur-sm overflow-hidden transition-colors ${
            isDark
              ? 'bg-[#0f172a]/95 border-slate-700 text-slate-100'
              : 'bg-white/95 border-slate-300 text-slate-900'
          }`}
        >
          {/* Header */}
          <div
            className={`flex items-center justify-between gap-2 px-3 py-2 border-b ${
              isDark ? 'border-slate-800' : 'border-slate-200'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Activity className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <span className="text-[11px] font-bold tracking-wide uppercase truncate">
                Hiệu năng hệ thống
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-semibold ${
                  isDark ? 'bg-slate-800 text-sky-300' : 'bg-slate-100 text-sky-700'
                }`}
              >
                {stats?.rendererType ?? 'WebGL'}
              </span>
              <button
                type="button"
                onClick={onToggle}
                title="Ẩn bảng thông số hiệu năng"
                className={`p-0.5 rounded transition-colors cursor-pointer ${
                  isDark
                    ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                    : 'text-slate-400 hover:text-slate-800 hover:bg-slate-100'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-3 space-y-2.5 text-[11px]">
            {/* FPS + Frame Time + Sparkline */}
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-1.5">
                  <span className={`font-mono text-lg font-bold tabular-nums leading-none ${fpsColorCls}`}>
                    {stats ? stats.fps : '—'}
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    FPS
                  </span>
                </div>
                <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                  {stats ? `${stats.frameTimeMs.toFixed(1)} ms/khung` : 'Đang đo...'}
                </span>
              </div>

              <div
                className={`mt-1.5 h-7 w-full rounded border px-1 py-0.5 ${
                  isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                {sparkPoints ? (
                  <svg
                    viewBox="0 0 100 28"
                    preserveAspectRatio="none"
                    className="w-full h-full overflow-visible"
                  >
                    <line
                      x1="0"
                      y1="5.4"
                      x2="100"
                      y2="5.4"
                      stroke={isDark ? '#334155' : '#cbd5e1'}
                      strokeDasharray="2 2"
                      strokeWidth="0.6"
                    />
                    <polyline
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={sparkPoints}
                    />
                  </svg>
                ) : (
                  <div className="h-full flex items-center justify-center font-mono text-[9px] text-slate-400">
                    Đang lấy mẫu khung hình...
                  </div>
                )}
              </div>
            </div>

            {/* 3D Geometry & Render Pipeline */}
            <div
              className={`rounded-md border p-2 space-y-1.5 ${
                isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50/90 border-slate-200/90'
              }`}
            >
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <Layers className="w-3 h-3 text-sky-500" />
                <span>Đồ họa 3D WebGL</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] tabular-nums">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-slate-500 dark:text-slate-400">Đa giác:</span>
                  <span className="font-semibold">
                    {stats ? formatCompactCount(stats.triangles) : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-slate-500 dark:text-slate-400">Draw calls:</span>
                  <span className="font-semibold">{stats ? stats.drawCalls : '—'}</span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-slate-500 dark:text-slate-400">Hạt / Điểm:</span>
                  <span className="font-semibold">
                    {stats ? formatCompactCount(stats.points) : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-slate-500 dark:text-slate-400">Nét biên:</span>
                  <span className="font-semibold">
                    {stats ? formatCompactCount(stats.lines) : '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Browser & GPU Resource Consumption */}
            <div
              className={`rounded-md border p-2 space-y-1.5 ${
                isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50/90 border-slate-200/90'
              }`}
            >
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <Cpu className="w-3 h-3 text-teal-500" />
                <span>Tài nguyên trình duyệt</span>
              </div>

              <div className="space-y-1 font-mono text-[10px] tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">RAM JS Heap:</span>
                  <span className="font-semibold">
                    {stats && stats.jsHeapUsedMb !== null
                      ? `${stats.jsHeapUsedMb.toFixed(1)} MB`
                      : 'Giới hạn trình duyệt'}
                  </span>
                </div>
                {heapPct !== null && (
                  <div
                    className={`h-1.5 w-full rounded-xs overflow-hidden ${
                      isDark ? 'bg-slate-800' : 'bg-slate-200'
                    }`}
                  >
                    <div
                      className="h-full bg-teal-500 transition-[width] duration-300"
                      style={{ width: `${heapPct.toFixed(1)}%` }}
                    />
                  </div>
                )}

                <div className="pt-0.5 grid grid-cols-3 gap-1.5 text-[9.5px]">
                  <div className="flex flex-col">
                    <span className="text-slate-500 dark:text-slate-400">Geometries</span>
                    <span className="font-semibold">{stats ? stats.geometries : '—'}</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-slate-500 dark:text-slate-400">Textures</span>
                    <span className="font-semibold">{stats ? stats.textures : '—'}</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-slate-500 dark:text-slate-400">DPR</span>
                    <span className="font-semibold">
                      {stats ? `${stats.pixelRatio.toFixed(1)}×` : '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Small Toggle Button at Bottom-Left */}
      <button
        type="button"
        onClick={onToggle}
        title="Ẩn / Hiện bảng theo dõi thông số hiệu năng trình duyệt & 3D"
        className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md border shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
          open
            ? isDark
              ? 'bg-sky-950/95 border-sky-500 text-sky-200'
              : 'bg-sky-50/95 border-sky-600 text-sky-900'
            : isDark
              ? 'bg-[#0f172a]/92 border-slate-700 text-slate-300 hover:text-white hover:border-sky-400'
              : 'bg-white/92 border-slate-300 text-slate-700 hover:text-slate-950 hover:border-sky-600'
        }`}
      >
        <Activity className="w-3.5 h-3.5 text-sky-500 shrink-0" />
        <span>Hiệu năng</span>
        {open && stats && (
          <span className="inline-flex items-center gap-1 ml-0.5 font-mono text-[10px] font-bold tabular-nums">
            <span className={`w-1.5 h-1.5 rounded-full ${fpsDotCls}`} />
            {stats.fps}
          </span>
        )}
      </button>
    </div>
  );
};
