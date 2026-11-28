import { ChevronDown, ChevronUp, Eye, EyeOff } from 'lucide-react';
import { PIPE_LEGEND, ThemeMode } from '../data/wwtpData';

interface PipeLegendCardProps {
  theme: ThemeMode;
  open: boolean;
  pipingVisible: boolean;
  onToggle: () => void;
  onTogglePiping: () => void;
}

export function PipeLegendCard({
  theme,
  open,
  pipingVisible,
  onToggle,
  onTogglePiping,
}: PipeLegendCardProps) {
  const isDark = theme === 'dark-studio';

  if (!open) {
    return (
      <div className="fixed top-[var(--hud-left-top,72px)] left-4 z-20">
        <button
          type="button"
          onClick={onToggle}
          title="Mở bảng chú giải màu đường ống công nghệ trên mô hình 3D"
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border shadow-sm text-xs font-semibold transition-colors cursor-pointer ${
            isDark
              ? 'bg-[#0f172a]/94 border-slate-700/90 text-slate-100 hover:border-sky-400'
              : 'bg-white/94 border-slate-300/90 text-slate-800 hover:border-sky-600'
          }`}
        >
          <span className="flex items-center gap-0.5" aria-hidden="true">
            <span className="w-1.5 h-3 rounded-[1px]" style={{ backgroundColor: '#2563eb' }} />
            <span className="w-1.5 h-3 rounded-[1px]" style={{ backgroundColor: '#06b6d4' }} />
            <span className="w-1.5 h-3 rounded-[1px]" style={{ backgroundColor: '#ec4899' }} />
            <span className="w-1.5 h-3 rounded-[1px]" style={{ backgroundColor: '#10b981' }} />
            <span className="w-1.5 h-3 rounded-[1px]" style={{ backgroundColor: '#dc2626' }} />
          </span>
          <span>Chú giải đường ống ({PIPE_LEGEND.length})</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Chú giải màu đường ống 3D"
      className={`fixed top-[var(--hud-left-top,72px)] left-4 z-20 w-[274px] max-h-[calc(100vh-var(--hud-left-top,72px)-76px)] flex flex-col rounded-lg border shadow-md overflow-hidden ${
        isDark
          ? 'bg-[#0f172a]/94 border-slate-700/90 text-slate-100'
          : 'bg-white/94 border-slate-300/90 text-slate-900'
      }`}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between gap-2 px-3 py-2 border-b shrink-0 ${
          isDark ? 'border-slate-800 bg-slate-900/75' : 'border-slate-200 bg-slate-50/90'
        }`}
      >
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Chú giải màu đường ống
          </div>
          <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
            P&amp;ID · {PIPE_LEGEND.length} hệ tuyến công nghệ
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTogglePiping}
            title={pipingVisible ? 'Ẩn lớp đường ống trên mô hình 3D' : 'Hiện lớp đường ống trên mô hình 3D'}
            className={`p-1 rounded border transition-colors cursor-pointer ${
              pipingVisible
                ? isDark
                  ? 'border-slate-700 text-sky-400 hover:bg-slate-800'
                  : 'border-slate-200 text-sky-700 hover:bg-slate-100'
                : isDark
                  ? 'border-amber-700/70 bg-amber-950/50 text-amber-300 hover:bg-amber-950'
                  : 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
            }`}
          >
            {pipingVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onToggle}
            title="Thu gọn bảng chú giải đường ống"
            className={`p-1 rounded border transition-colors cursor-pointer ${
              isDark
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!pipingVisible && (
        <div
          className={`px-3 py-1.5 text-[10px] border-b flex items-center justify-between gap-2 shrink-0 ${
            isDark
              ? 'bg-amber-950/40 border-slate-800 text-amber-300'
              : 'bg-amber-50 border-amber-200/80 text-amber-800'
          }`}
        >
          <span>Lớp đường ống đang tắt</span>
          <button
            type="button"
            onClick={onTogglePiping}
            className="font-semibold underline underline-offset-2 cursor-pointer"
          >
            Bật lại
          </button>
        </div>
      )}

      {/* Pipe Color List */}
      <div className="overflow-y-auto px-3 py-2 space-y-2">
        {PIPE_LEGEND.map((item) => (
          <div
            key={item.id}
            className={`flex items-start gap-2.5 pb-1.5 border-b last:border-b-0 last:pb-0 ${
              isDark ? 'border-slate-800/80' : 'border-slate-100'
            }`}
          >
            {/* Cylindrical pipe swatch */}
            <span
              className="mt-1 w-6 h-2.5 rounded-[2px] shrink-0 border"
              style={
                item.metallic
                  ? {
                      background:
                        'linear-gradient(180deg, #fef08a 0%, #eab308 48%, #a16207 82%, #fde047 100%)',
                      borderColor: isDark ? 'rgba(250,204,21,0.6)' : 'rgba(161,98,7,0.55)',
                    }
                  : {
                      background: `linear-gradient(180deg, rgba(255,255,255,0.28) 0%, ${item.color} 38%, ${item.color} 78%, rgba(0,0,0,0.24) 100%)`,
                      backgroundColor: item.color,
                      borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)',
                    }
              }
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <div
                className={`text-[11px] font-semibold leading-snug ${
                  isDark ? 'text-slate-100' : 'text-slate-800'
                }`}
              >
                {item.label}
              </div>
              <div className="text-[10px] font-mono leading-tight text-slate-500 dark:text-slate-400 mt-0.5">
                {item.spec}
              </div>
              {item.subItems && item.subItems.length > 0 && (
                <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1">
                  {item.subItems.map((sub) => (
                    <div key={sub.label} className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-[2px] shrink-0 border border-black/15 dark:border-white/20"
                        style={{ backgroundColor: sub.color }}
                        aria-hidden="true"
                      />
                      <span className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
                        {sub.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
