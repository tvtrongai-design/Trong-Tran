import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crosshair,
  Eye,
  Filter,
  LocateFixed,
  MapPin,
  Mic,
  MicOff,
  Pencil,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { ThemeMode } from '../data/wwtpData';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import {
  ANNOTATION_CATEGORIES,
  ANNOTATION_CATEGORY_ORDER,
  AnnotationCategory,
  FieldAnnotation,
  PendingPinDraft,
  formatCadElevation,
} from '../types/annotations';
import {
  appendSpokenText,
  deriveTitleFromSpeech,
  detectCategoryFromSpeech,
  formatDurationMMSS,
} from '../utils/voiceNoteHelpers';
import { detectZoneLabelFromCoords } from '../utils/zoneDetector';

export type AnnotationCategoryFilter = AnnotationCategory | 'all';
type VoiceTarget = 'quick' | 'title' | 'note';

interface AnnotationPanelProps {
  open: boolean;
  theme: ThemeMode;
  annotations: FieldAnnotation[];
  pendingDraft: PendingPinDraft | null;
  selectedAnnotation: FieldAnnotation | null;
  categoryFilter: AnnotationCategoryFilter;
  onChangeCategoryFilter: (cat: AnnotationCategoryFilter) => void;
  syncFilterTo3D: boolean;
  onToggleSyncFilterTo3D: () => void;
  autoVoiceOnPin: boolean;
  onToggleAutoVoiceOnPin: () => void;
  autoStartVoiceOnce?: boolean;
  onConsumeAutoStartVoice?: () => void;
  onVoiceListeningChange?: (listening: boolean) => void;
  onSelectAnnotation: (ann: FieldAnnotation) => void;
  onStartNewPin: () => void;
  onStartNewVoicePin: () => void;
  onSaveNew: (payload: {
    title: string;
    note: string;
    category: AnnotationCategory;
    author: string;
    position: [number, number, number];
    zoneLabel: string;
  }) => void;
  onUpdate: (
    id: string,
    patch: Partial<
      Pick<FieldAnnotation, 'title' | 'note' | 'category' | 'author' | 'zoneLabel' | 'resolved'>
    >
  ) => void;
  onDelete: (id: string) => void;
  onFocus: (ann: FieldAnnotation) => void;
  onClose: () => void;
}

export const AnnotationPanel: React.FC<AnnotationPanelProps> = ({
  open,
  theme,
  annotations,
  pendingDraft,
  selectedAnnotation,
  categoryFilter,
  onChangeCategoryFilter,
  syncFilterTo3D,
  onToggleSyncFilterTo3D,
  autoVoiceOnPin,
  onToggleAutoVoiceOnPin,
  autoStartVoiceOnce = false,
  onConsumeAutoStartVoice,
  onVoiceListeningChange,
  onSelectAnnotation,
  onStartNewPin,
  onStartNewVoicePin,
  onSaveNew,
  onUpdate,
  onDelete,
  onFocus,
  onClose,
}) => {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState<AnnotationCategory>('check');
  const [author, setAuthor] = useState('KS. Hiện trường');
  const [zoneLabelInput, setZoneLabelInput] = useState('');
  const [zoneAutoFilled, setZoneAutoFilled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voiceTarget, setVoiceTarget] = useState<VoiceTarget>('quick');
  const [titleAutoFromVoice, setTitleAutoFromVoice] = useState(false);
  const [categoryManuallySet, setCategoryManuallySet] = useState(false);
  const [voiceCategoryHint, setVoiceCategoryHint] = useState<string | null>(null);

  const isCreating = pendingDraft !== null;
  const activeAnn = !isCreating ? selectedAnnotation : null;
  const isVisible = open || isCreating || activeAnn !== null;

  // Live refs so SpeechRecognition callbacks always read fresh form state
  const titleRef = useRef(title);
  titleRef.current = title;
  const noteRef = useRef(note);
  noteRef.current = note;
  const voiceTargetRef = useRef<VoiceTarget>(voiceTarget);
  voiceTargetRef.current = voiceTarget;
  const titleAutoFromVoiceRef = useRef(titleAutoFromVoice);
  titleAutoFromVoiceRef.current = titleAutoFromVoice;
  const isCreatingRef = useRef(isCreating);
  isCreatingRef.current = isCreating;
  const categoryManuallySetRef = useRef(categoryManuallySet);
  categoryManuallySetRef.current = categoryManuallySet;

  const handleFinalVoiceSegment = useCallback((segment: string) => {
    const cleaned = segment.trim();
    if (!cleaned) return;
    const target = voiceTargetRef.current;

    if (target === 'title') {
      const nextTitle = appendSpokenText(titleRef.current, cleaned);
      titleRef.current = nextTitle;
      setTitle(nextTitle);
      setTitleAutoFromVoice(false);
      titleAutoFromVoiceRef.current = false;
      setError(null);
      return;
    }

    if (target === 'note') {
      const nextNote = appendSpokenText(noteRef.current, cleaned);
      noteRef.current = nextNote;
      setNote(nextNote);
      return;
    }

    // Quick voice dictation mode: populates Note, auto-derives concise Title, and hints Category
    const nextNote = appendSpokenText(noteRef.current, cleaned);
    noteRef.current = nextNote;
    setNote(nextNote);

    if (!titleRef.current.trim() || titleAutoFromVoiceRef.current) {
      const derived = deriveTitleFromSpeech(nextNote);
      titleRef.current = derived;
      setTitle(derived);
      setTitleAutoFromVoice(true);
      titleAutoFromVoiceRef.current = true;
      setError(null);
    }

    if (isCreatingRef.current && !categoryManuallySetRef.current) {
      const detectedCat = detectCategoryFromSpeech(nextNote);
      if (detectedCat) {
        setCategory(detectedCat);
        setVoiceCategoryHint(ANNOTATION_CATEGORIES[detectedCat].label);
      }
    }
  }, []);

  const speech = useSpeechRecognition({
    initialLang: 'vi-VN',
    onFinalTranscript: handleFinalVoiceSegment,
  });

  // Notify parent when microphone is actively listening (e.g., to duck ambient music)
  useEffect(() => {
    onVoiceListeningChange?.(speech.isListening);
  }, [speech.isListening, onVoiceListeningChange]);

  // Ensure mic stops whenever panel hides or leaves edit mode
  useEffect(() => {
    if ((!isVisible || !editing) && speech.isListening) {
      speech.stop();
    }
  }, [isVisible, editing, speech.isListening, speech.stop]);

  useEffect(() => {
    setError(null);
    setVoiceCategoryHint(null);
    speech.clearError();

    if (pendingDraft) {
      const detected =
        pendingDraft.zoneLabel.trim() || detectZoneLabelFromCoords(pendingDraft.position);
      setEditing(true);
      setTitle('');
      titleRef.current = '';
      setNote('');
      noteRef.current = '';
      setTitleAutoFromVoice(false);
      titleAutoFromVoiceRef.current = false;
      setCategoryManuallySet(false);
      categoryManuallySetRef.current = false;
      setCategory(categoryFilter === 'all' ? 'check' : categoryFilter);
      setAuthor('KS. Hiện trường');
      setZoneLabelInput(detected);
      setZoneAutoFilled(true);
      setVoiceTarget('quick');
      voiceTargetRef.current = 'quick';

      if ((autoVoiceOnPin || autoStartVoiceOnce) && speech.isSupported) {
        speech.start();
        if (autoStartVoiceOnce) {
          onConsumeAutoStartVoice?.();
        }
      } else if (speech.isListening) {
        speech.stop();
      }
    } else if (selectedAnnotation) {
      if (speech.isListening) speech.stop();
      setEditing(false);
      setTitle(selectedAnnotation.title);
      titleRef.current = selectedAnnotation.title;
      setNote(selectedAnnotation.note);
      noteRef.current = selectedAnnotation.note;
      setTitleAutoFromVoice(false);
      titleAutoFromVoiceRef.current = false;
      setCategoryManuallySet(true);
      categoryManuallySetRef.current = true;
      setCategory(selectedAnnotation.category);
      setAuthor(selectedAnnotation.author);
      setZoneLabelInput(selectedAnnotation.zoneLabel);
      setZoneAutoFilled(false);
    } else {
      if (speech.isListening) speech.stop();
      setEditing(false);
      setZoneAutoFilled(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDraft, selectedAnnotation]);

  const handleToggleVoiceForTarget = useCallback(
    (target: VoiceTarget) => {
      if (speech.isListening && voiceTargetRef.current === target) {
        speech.stop();
        return;
      }
      setVoiceTarget(target);
      voiceTargetRef.current = target;
      if (!speech.isListening) {
        speech.start();
      }
    },
    [speech]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<AnnotationCategory, number> = {
      check: 0,
      issue: 0,
      maintenance: 0,
      suggestion: 0,
      approved: 0,
    };
    for (const a of annotations) {
      if (a.category in counts) {
        counts[a.category] += 1;
      }
    }
    return counts;
  }, [annotations]);

  const filteredAnnotations = useMemo(() => {
    if (categoryFilter === 'all') return annotations;
    return annotations.filter((a) => a.category === categoryFilter);
  }, [annotations, categoryFilter]);

  if (!isVisible) return null;

  const isDark = theme === 'dark-studio';
  const coords = isCreating ? pendingDraft.position : activeAnn?.position ?? null;
  const zoneLabel = editing
    ? zoneLabelInput || (isCreating ? pendingDraft.zoneLabel : activeAnn?.zoneLabel ?? null)
    : isCreating
      ? pendingDraft.zoneLabel
      : activeAnn?.zoneLabel ?? null;

  const handleRedetectZone = () => {
    if (!coords) return;
    const detected = detectZoneLabelFromCoords(coords);
    setZoneLabelInput(detected);
    setZoneAutoFilled(true);
  };

  const handleClosePanel = () => {
    if (speech.isListening) speech.stop();
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Commit any live interim speech before saving so last spoken words are never lost
    let finalTitle = title;
    let finalNote = note;
    const liveInterim = speech.interimTranscript.trim();
    if (speech.isListening) {
      if (liveInterim) {
        if (voiceTarget === 'title') {
          finalTitle = appendSpokenText(finalTitle, liveInterim);
        } else if (voiceTarget === 'note') {
          finalNote = appendSpokenText(finalNote, liveInterim);
        } else {
          finalNote = appendSpokenText(finalNote, liveInterim);
          if (!finalTitle.trim() || titleAutoFromVoice) {
            finalTitle = deriveTitleFromSpeech(finalNote);
          }
        }
      }
      speech.stop();
    }

    const trimmedNote = finalNote.trim();
    const trimmedTitle = finalTitle.trim() || (trimmedNote ? deriveTitleFromSpeech(trimmedNote) : '');
    const resolvedZone =
      zoneLabelInput.trim() ||
      (coords ? detectZoneLabelFromCoords(coords) : pendingDraft?.zoneLabel ?? 'Khu vực trạm');
    if (!trimmedTitle) {
      setError('Vui lòng đọc ghi âm hoặc nhập tiêu đề ngắn cho ghi chú.');
      return;
    }
    if (isCreating && pendingDraft) {
      onSaveNew({
        title: trimmedTitle,
        note: trimmedNote || trimmedTitle,
        category,
        author: author.trim() || 'KS. Hiện trường',
        position: pendingDraft.position,
        zoneLabel: resolvedZone,
      });
    } else if (activeAnn) {
      onUpdate(activeAnn.id, {
        title: trimmedTitle,
        note: trimmedNote || trimmedTitle,
        category,
        author: author.trim() || 'KS. Hiện trường',
        zoneLabel: resolvedZone,
      });
      setEditing(false);
    }
  };

  const inputCls = isDark
    ? 'w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none'
    : 'w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-sky-600 focus:outline-none';

  const voiceTargetLabel =
    voiceTarget === 'quick'
      ? 'Tiêu đề + Nội dung'
      : voiceTarget === 'title'
        ? 'Tiêu đề'
        : 'Nội dung chi tiết';

  return (
    <aside
      className={`fixed top-[var(--hud-right-top,72px)] right-4 z-30 w-[378px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-var(--hud-right-top,72px)-96px)] flex flex-col border rounded-lg shadow-xl overflow-hidden ${
        isDark
          ? 'bg-[#0f172a]/96 border-slate-700 text-slate-100'
          : 'bg-white/96 border-slate-300 text-slate-900'
      }`}
    >
      {/* Header */}
      <div
        className={`flex items-start justify-between gap-2 px-4 py-3 border-b shrink-0 ${
          isDark ? 'border-slate-800' : 'border-slate-200'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-mono text-sky-600 dark:text-sky-400">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="font-semibold">
              {isCreating
                ? 'Tạo ghi chú 3D mới'
                : activeAnn
                  ? `Ghim #${activeAnn.index}`
                  : `Ghi chú hiện trường (${annotations.length})`}
            </span>
            {zoneLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{zoneLabel}</span>
              </>
            )}
          </div>
          {!isCreating && !editing && activeAnn && (
            <h3 className="mt-0.5 text-sm font-semibold leading-snug">{activeAnn.title}</h3>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isCreating && activeAnn && (
            <button
              type="button"
              onClick={() => onFocus(activeAnn)}
              title="Tập trung camera vào điểm ghim"
              className={`p-1.5 rounded transition-colors cursor-pointer ${
                isDark
                  ? 'text-slate-300 hover:bg-slate-800 hover:text-sky-400'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-sky-700'
              }`}
            >
              <Crosshair className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleClosePanel}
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

      {/* Exact 3D Coordinate Strip (Only when creating or inspecting a pin) */}
      {coords && (
        <div
          className={`px-4 py-1.5 text-[11px] font-mono tabular-nums flex items-center justify-between border-b shrink-0 ${
            isDark
              ? 'bg-slate-900/80 border-slate-800 text-slate-400'
              : 'bg-slate-50 border-slate-200 text-slate-500'
          }`}
        >
          <span>
            X {coords[0].toFixed(2)}m · Z {coords[2].toFixed(2)}m
          </span>
          <span className="font-semibold text-sky-600 dark:text-sky-400">
            Cốt Y: {formatCadElevation(coords[1])}
          </span>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="px-4 py-3 overflow-y-auto tech-scroll space-y-3.5">
        {editing ? (
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {/* Web Speech API Quick Field Dictation Bar */}
            <div
              className={`rounded-md border p-2.5 transition-colors ${
                speech.isListening
                  ? isDark
                    ? 'bg-rose-950/35 border-rose-500/70'
                    : 'bg-rose-50/90 border-rose-300'
                  : isDark
                    ? 'bg-slate-900/80 border-slate-700/90'
                    : 'bg-slate-50 border-slate-200'
              }`}
            >
              {speech.isSupported ? (
                <>
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleVoiceForTarget('quick')}
                      title={
                        speech.isListening && voiceTarget === 'quick'
                          ? 'Dừng ghi âm giọng nói'
                          : 'Đọc trực tiếp ghi chú để tự động điền tiêu đề & nội dung'
                      }
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded font-semibold text-[11px] transition-colors cursor-pointer ${
                        speech.isListening && voiceTarget === 'quick'
                          ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                          : 'bg-sky-600 hover:bg-sky-700 text-white shadow-xs'
                      }`}
                    >
                      {speech.isListening && voiceTarget === 'quick' ? (
                        <>
                          <Square className="w-3 h-3 fill-current shrink-0" />
                          <span>Dừng</span>
                          <span className="font-mono text-[10px] tabular-nums opacity-95">
                            {formatDurationMMSS(speech.elapsedSeconds)}
                          </span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5 shrink-0" />
                          <span>Đọc ghi chú</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-1">
                      {/* Language Switcher VI / EN */}
                      <div
                        className={`inline-flex rounded border overflow-hidden text-[10px] font-mono font-semibold ${
                          isDark ? 'border-slate-700 bg-slate-950' : 'border-slate-300 bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => speech.setLang('vi-VN')}
                          title="Nhận diện tiếng Việt (vi-VN)"
                          className={`px-1.5 py-1 cursor-pointer transition-colors ${
                            speech.lang === 'vi-VN'
                              ? 'bg-sky-600 text-white'
                              : isDark
                                ? 'text-slate-400 hover:text-slate-200'
                                : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          VI
                        </button>
                        <button
                          type="button"
                          onClick={() => speech.setLang('en-US')}
                          title="Nhận diện tiếng Anh (en-US)"
                          className={`px-1.5 py-1 border-l cursor-pointer transition-colors ${
                            isDark ? 'border-slate-700' : 'border-slate-300'
                          } ${
                            speech.lang === 'en-US'
                              ? 'bg-sky-600 text-white'
                              : isDark
                                ? 'text-slate-400 hover:text-slate-200'
                                : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          EN
                        </button>
                      </div>

                      {/* Auto-start mic preference when dropping pins */}
                      <button
                        type="button"
                        onClick={onToggleAutoVoiceOnPin}
                        title="Tự động bật micro ghi âm ngay sau khi cắm ghim trên mô hình 3D"
                        className={`px-1.5 py-1 rounded border text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          autoVoiceOnPin
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : isDark
                              ? 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                              : 'border-slate-300 bg-white text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Tự bật mic
                      </button>
                    </div>
                  </div>

                  {speech.isListening ? (
                    <div className="mt-2 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400">
                          <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
                            <span
                              className="w-0.5 h-2 rounded-xs bg-rose-500 voice-wave-bar"
                              style={{ animationDelay: '0ms' }}
                            />
                            <span
                              className="w-0.5 h-3 rounded-xs bg-rose-500 voice-wave-bar"
                              style={{ animationDelay: '150ms' }}
                            />
                            <span
                              className="w-0.5 h-2.5 rounded-xs bg-rose-500 voice-wave-bar"
                              style={{ animationDelay: '300ms' }}
                            />
                            <span
                              className="w-0.5 h-2 rounded-xs bg-rose-500 voice-wave-bar"
                              style={{ animationDelay: '450ms' }}
                            />
                          </span>
                          <span>Đang nghe ({voiceTargetLabel})</span>
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatDurationMMSS(speech.elapsedSeconds)}
                        </span>
                      </div>

                      <div
                        className={`px-2 py-1.5 rounded border text-[11px] italic leading-snug ${
                          isDark
                            ? 'bg-slate-950/80 border-rose-500/40 text-slate-200'
                            : 'bg-white border-rose-200 text-slate-700'
                        }`}
                      >
                        {speech.interimTranscript
                          ? `"${speech.interimTranscript}"`
                          : 'Hãy nói trực tiếp ghi chú hiện trường, hệ thống sẽ tự chuyển thành văn bản...'}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                      Bấm <span className="font-semibold text-slate-700 dark:text-slate-300">Đọc ghi chú</span> để ghi âm nhanh cả tiêu đề &amp; nội dung, hoặc dùng nút micro từng ô bên dưới.
                    </p>
                  )}

                  {speech.error && (
                    <div
                      className={`mt-2 flex items-start justify-between gap-2 px-2 py-1.5 rounded border text-[11px] ${
                        isDark
                          ? 'bg-amber-950/50 border-amber-600/60 text-amber-200'
                          : 'bg-amber-50 border-amber-300 text-amber-900'
                      }`}
                    >
                      <span className="leading-snug">{speech.error}</span>
                      <button
                        type="button"
                        onClick={speech.clearError}
                        className="p-0.5 shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
                        title="Ẩn thông báo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <MicOff className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                  <span className="leading-snug">
                    Trình duyệt này chưa hỗ trợ Web Speech API (khuyến nghị Chrome hoặc Edge để ghi âm ghi chú hiện trường).
                  </span>
                </div>
              )}
            </div>

            {/* Auto-detected 3D ZoneLabel field */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  Khu vực (ZoneLabel)
                </label>
                <div className="flex items-center gap-1.5">
                  {zoneAutoFilled && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                      <LocateFixed className="w-3 h-3" />
                      <span>Tự nhận diện 3D</span>
                    </span>
                  )}
                  {coords && (
                    <button
                      type="button"
                      onClick={handleRedetectZone}
                      title="Tự động nhận diện lại khu vực từ tọa độ 3D"
                      className="text-[10px] font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Nhận diện lại
                    </button>
                  )}
                </div>
              </div>
              <input
                type="text"
                value={zoneLabelInput}
                onChange={(e) => {
                  setZoneLabelInput(e.target.value);
                  setZoneAutoFilled(false);
                }}
                placeholder="VD: T03 · Thiếu khí Anoxic / Mương kỹ thuật"
                className={inputCls}
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  Tiêu đề đánh giá *
                </label>
                {speech.isSupported && (
                  <button
                    type="button"
                    onClick={() => handleToggleVoiceForTarget('title')}
                    title="Ghi âm trực tiếp vào ô tiêu đề"
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium transition-colors cursor-pointer ${
                      speech.isListening && voiceTarget === 'title'
                        ? 'bg-rose-600 border-rose-500 text-white'
                        : isDark
                          ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400 hover:text-sky-300'
                          : 'border-slate-300 bg-slate-50 text-slate-600 hover:border-sky-600 hover:text-sky-700'
                    }`}
                  >
                    {speech.isListening && voiceTarget === 'title' ? (
                      <>
                        <Square className="w-2.5 h-2.5 fill-current" />
                        <span>Dừng</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3 h-3" />
                        <span>Đọc tiêu đề</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              <input
                type="text"
                autoFocus={!autoVoiceOnPin && !autoStartVoiceOnce}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  titleRef.current = e.target.value;
                  setTitleAutoFromVoice(false);
                  titleAutoFromVoiceRef.current = false;
                  if (error) setError(null);
                }}
                placeholder="VD: Kiểm tra cao độ ống tràn PVC D114..."
                className={inputCls}
              />
              {error && <p className="mt-1 text-[11px] text-red-500">{error}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  Phân loại hiện trường
                </label>
                {voiceCategoryHint && (
                  <span className="text-[10px] font-medium text-sky-600 dark:text-sky-400">
                    Gợi ý giọng nói: {voiceCategoryHint}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ANNOTATION_CATEGORY_ORDER.map((cat) => {
                  const cfg = ANNOTATION_CATEGORIES[cat];
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategory(cat);
                        setCategoryManuallySet(true);
                        categoryManuallySetRef.current = true;
                        setVoiceCategoryHint(null);
                      }}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-left text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? isDark
                            ? 'bg-slate-800 border-sky-400 text-white'
                            : 'bg-slate-900 border-slate-900 text-white'
                          : isDark
                            ? 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: cfg.color }}
                      />
                      <span className="truncate">{cfg.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  Nội dung chi tiết &amp; yêu cầu xử lý
                </label>
                {speech.isSupported && (
                  <button
                    type="button"
                    onClick={() => handleToggleVoiceForTarget('note')}
                    title="Ghi âm trực tiếp vào nội dung chi tiết"
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium transition-colors cursor-pointer ${
                      speech.isListening && voiceTarget === 'note'
                        ? 'bg-rose-600 border-rose-500 text-white'
                        : isDark
                          ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400 hover:text-sky-300'
                          : 'border-slate-300 bg-slate-50 text-slate-600 hover:border-sky-600 hover:text-sky-700'
                    }`}
                  >
                    {speech.isListening && voiceTarget === 'note' ? (
                      <>
                        <Square className="w-2.5 h-2.5 fill-current" />
                        <span>Dừng</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3 h-3" />
                        <span>Đọc nội dung</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  noteRef.current = e.target.value;
                }}
                placeholder="Bấm micro để nói hoặc nhập sai khác bản vẽ, lỗi kỹ thuật, lịch bảo trì, hạng mục nghiệm thu..."
                className={`${inputCls} resize-none leading-relaxed`}
              />
            </div>

            <div>
              <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">
                Người ghi nhận
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="VD: TVGS / Chủ đầu tư / KS. TONA"
                className={inputCls}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (speech.isListening) speech.stop();
                  if (isCreating) onClose();
                  else setEditing(false);
                }}
                className={`px-3 py-1.5 rounded border text-xs font-medium cursor-pointer transition-colors ${
                  isDark
                    ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                {isCreating ? 'Lưu ghim 3D' : 'Cập nhật'}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Selected Annotation Detail Card */}
            {activeAnn && (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 font-medium">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{
                        backgroundColor: (
                          ANNOTATION_CATEGORIES[activeAnn.category] ?? ANNOTATION_CATEGORIES.check
                        ).color,
                      }}
                    />
                    <span>
                      {(ANNOTATION_CATEGORIES[activeAnn.category] ?? ANNOTATION_CATEGORIES.check)
                        .label}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span
                      className={
                        activeAnn.resolved
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      {activeAnn.resolved ? 'Đã xử lý' : 'Đang mở'}
                    </span>
                  </div>
                  <span className="text-slate-500 dark:text-slate-400 font-mono">
                    {activeAnn.author}
                  </span>
                </div>

                <p
                  className={`p-2.5 rounded border leading-relaxed whitespace-pre-wrap ${
                    isDark
                      ? 'bg-slate-900/70 border-slate-800 text-slate-200'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  {activeAnn.note}
                </p>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onUpdate(activeAnn.id, { resolved: !activeAnn.resolved })}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium cursor-pointer transition-colors ${
                      activeAnn.resolved
                        ? 'border-emerald-600 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                        : isDark
                          ? 'border-slate-700 bg-slate-800 text-slate-200 hover:border-emerald-500'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-600'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{activeAnn.resolved ? 'Mở lại' : 'Đánh dấu đã xử lý'}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      title="Sửa ghi chú"
                      className={`p-1.5 rounded border cursor-pointer transition-colors ${
                        isDark
                          ? 'border-slate-700 text-slate-300 hover:text-white hover:border-sky-400'
                          : 'border-slate-300 text-slate-600 hover:text-slate-900 hover:border-sky-600'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(activeAnn.id)}
                      title="Xóa ghi chú"
                      className={`p-1.5 rounded border cursor-pointer transition-colors ${
                        isDark
                          ? 'border-slate-700 text-red-400 hover:bg-red-950/50 hover:border-red-500'
                          : 'border-slate-300 text-red-600 hover:bg-red-50 hover:border-red-500'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Category Filter & Field Annotation Directory */}
            <div
              className={
                activeAnn
                  ? `pt-3 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`
                  : ''
              }
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <Filter className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Lọc theo phân loại</span>
                  <span className="font-mono text-[10px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                    ({filteredAnnotations.length}/{annotations.length})
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onToggleSyncFilterTo3D}
                    title="Chỉ hiển thị các ghim khớp bộ lọc phân loại trên mô hình 3D"
                    className={`flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
                      syncFilterTo3D
                        ? 'bg-sky-600 border-sky-500 text-white'
                        : isDark
                          ? 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200 hover:border-slate-500'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 hover:border-slate-400'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>Lọc 3D</span>
                  </button>

                  <button
                    type="button"
                    onClick={onStartNewVoicePin}
                    title="Cắm ghim bằng giọng nói: tự bật micro ngay khi bấm điểm 3D (Phím V)"
                    className="flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
                  >
                    <Mic className="w-3 h-3" />
                    <span>Ghi âm</span>
                  </button>

                  <button
                    type="button"
                    onClick={onStartNewPin}
                    title="Cắm ghim ghi chú mới trên mô hình 3D (Phím N)"
                    className="flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-semibold rounded bg-sky-600 hover:bg-sky-700 text-white transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Cắm ghim</span>
                  </button>
                </div>
              </div>

              {/* Category Filter Buttons */}
              <div className="flex flex-wrap gap-1 mb-2.5">
                <button
                  type="button"
                  onClick={() => onChangeCategoryFilter('all')}
                  className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
                    categoryFilter === 'all'
                      ? isDark
                        ? 'bg-sky-600 border-sky-500 text-white'
                        : 'bg-slate-900 border-slate-900 text-white'
                      : isDark
                        ? 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <span>Tất cả</span>
                  <span className="font-mono text-[10px] tabular-nums opacity-75">
                    {annotations.length}
                  </span>
                </button>

                {ANNOTATION_CATEGORY_ORDER.map((cat) => {
                  const cfg = ANNOTATION_CATEGORIES[cat];
                  const active = categoryFilter === cat;
                  const count = categoryCounts[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => onChangeCategoryFilter(cat)}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? isDark
                            ? 'bg-slate-800 border-sky-400 text-white'
                            : 'bg-slate-900 border-slate-900 text-white'
                          : isDark
                            ? 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: cfg.color }}
                      />
                      <span>{cfg.label}</span>
                      <span className="font-mono text-[10px] tabular-nums opacity-75">{count}</span>
                    </button>
                  );
                })}
              </div>

              {/* Filtered List */}
              {filteredAnnotations.length === 0 ? (
                <div
                  className={`p-3 rounded border text-center text-xs ${
                    isDark
                      ? 'bg-slate-900/50 border-slate-800 text-slate-400'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  <div>
                    Không có ghi chú nào thuộc phân loại{' '}
                    <span className="font-semibold">
                      {categoryFilter === 'all'
                        ? 'này'
                        : ANNOTATION_CATEGORIES[categoryFilter].label}
                    </span>
                    .
                  </div>
                  {categoryFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => onChangeCategoryFilter('all')}
                      className="mt-1.5 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Hiển thị tất cả ghi chú
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {filteredAnnotations.map((ann) => {
                    const cfg =
                      ANNOTATION_CATEGORIES[ann.category] ?? ANNOTATION_CATEGORIES.check;
                    const isSelected = activeAnn?.id === ann.id;
                    return (
                      <button
                        key={ann.id}
                        type="button"
                        onClick={() => onSelectAnnotation(ann)}
                        className={`w-full flex items-start gap-2 px-2.5 py-2 rounded border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? isDark
                              ? 'bg-sky-950/60 border-sky-500 text-sky-100'
                              : 'bg-sky-50 border-sky-500 text-slate-900'
                            : isDark
                              ? 'bg-slate-900/60 border-slate-800 text-slate-200 hover:border-sky-400/70'
                              : 'bg-white border-slate-200 text-slate-800 hover:border-sky-500'
                        } ${ann.resolved ? 'opacity-70' : ''}`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0 mt-1"
                          style={{ backgroundColor: ann.resolved ? '#10b981' : cfg.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span
                              className={`text-xs font-medium truncate ${
                                ann.resolved ? 'line-through' : ''
                              }`}
                            >
                              <span className="font-mono text-[11px] font-bold text-sky-600 dark:text-sky-400 mr-1">
                                #{ann.index}
                              </span>
                              {ann.title}
                            </span>
                            {ann.resolved && (
                              <span className="shrink-0 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                Đã xong
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                            <span className="truncate font-mono">{ann.zoneLabel}</span>
                            <span
                              className="shrink-0 font-medium"
                              style={{ color: ann.resolved ? undefined : cfg.color }}
                            >
                              {cfg.label}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
