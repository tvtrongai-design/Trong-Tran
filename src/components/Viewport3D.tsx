import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Mic } from 'lucide-react';
import { ConcreteMode, ThemeMode, getEntityInfo, isTankSpec } from '../data/wwtpData';
import {
  ExplodeSegments,
  LayerVisibility,
  PerformanceStats,
  ProjectedLabel,
  ProjectedLiveMeasure,
  ProjectedMeasurement,
  ProjectedPin,
  ProjectedPinHover,
  ProjectedT02Telemetry,
  WWTPSceneController,
} from '../three/WWTPScene';
import {
  ANNOTATION_CATEGORIES,
  FieldAnnotation,
  PendingPinDraft,
  formatCadElevation,
} from '../types/annotations';
import {
  DistanceMeasurement,
  MeasureUnit,
  MeasurementPoint,
  formatDistanceValue,
  formatSignedElevationDelta,
} from '../types/measurements';
import {
  ApprovedSleeveItem,
  ClashIssue,
  ClashScanSummary,
  ProjectedClash,
} from '../types/clashes';

const COMPACT_CODE_BY_ID: Record<string, string> = {
  AB04: 'AB04',
  FT07: 'FT07',
  FP07A: 'FP07A',
  ChT: 'ChT',
  BH: 'BH',
  EP: 'EP',
  FLOWTECH: 'R250',
  TRENCH: 'Mương',
  PROJECT_INLET: 'HG-01',
  PROJECT_OUTLET: 'HG-02',
};

function getSelectedEntityDimensionText(id: string): string | null {
  const info = getEntityInfo(id);
  if (!info) return null;
  if (isTankSpec(info)) {
    const lM = (info.lengthMm / 1000).toFixed(2);
    const wM = (info.widthMm / 1000).toFixed(2);
    const wl = info.wlM.toFixed(2);
    return `${lM}×${wM}m · WL ${wl}m · ${info.volumeM3.toFixed(1)} m³`;
  }
  const firstSpec = info.specs.split(/[;·]/)[0]?.trim() ?? '';
  const compactSpec = firstSpec.length > 42 ? `${firstSpec.slice(0, 40)}…` : firstSpec;
  const hasPower = info.powerKw && info.powerKw !== '—' && !info.powerKw.startsWith('0');
  if (compactSpec && hasPower) return `${compactSpec} · ${info.powerKw}`;
  return compactSpec || (hasPower ? info.powerKw : info.quantity);
}

interface Viewport3DProps {
  theme: ThemeMode;
  concreteMode: ConcreteMode;
  layers: LayerVisibility;
  compactView?: boolean;
  explode: number;
  autoExplodeEnabled: boolean;
  explodeSegments: ExplodeSegments;
  autoExplodeCollapsed: boolean;
  simPlaying: boolean;
  simSpeed: number;
  aerationBoost: boolean;
  flowParticlesEnabled: boolean;
  autoRotate: boolean;
  autoRotateSpeed: number;
  selectedId: string | null;
  cameraPresetTrigger: { id: string; seq: number } | null;
  focusTrigger: { id: string; seq: number } | null;
  annotations: FieldAnnotation[];
  selectedPinId: string | null;
  pinPlacementMode: boolean;
  voicePinActive?: boolean;
  autoVoiceOnPin?: boolean;
  onToggleAutoVoiceOnPin?: () => void;
  pendingDraft: PendingPinDraft | null;
  focusPinTrigger: { ann: FieldAnnotation; seq: number } | null;
  measureMode: boolean;
  measureDraftStart: MeasurementPoint | null;
  measurements: DistanceMeasurement[];
  selectedMeasureId: string | null;
  measureUnit: MeasureUnit;
  focusMeasureTrigger: { m: DistanceMeasurement; seq: number } | null;
  rightPanelOpen?: boolean;
  perfMonitorEnabled?: boolean;
  clashes?: ClashIssue[];
  approvedSleeves?: ApprovedSleeveItem[];
  clashOverlayEnabled?: boolean;
  clashShowSleeves?: boolean;
  selectedClashId?: string | null;
  clashToleranceMm?: number;
  rescanClashSeq?: number;
  focusClashTrigger?: { item: ClashIssue | ApprovedSleeveItem; seq: number } | null;
  onClashReport?: (summary: ClashScanSummary) => void;
  onSelectClash?: (clashId: string) => void;
  onPerfStats?: (stats: PerformanceStats) => void;
  onSelectEntity: (id: string | null) => void;
  onPlacePinAt: (position: [number, number, number], zoneLabel: string) => void;
  onSelectPin: (id: string) => void;
  onMeasurePickPoint: (position: [number, number, number], zoneLabel: string) => void;
  onSelectMeasurement: (id: string) => void;
}

export interface Viewport3DHandle {
  captureSnapshot: () => string | null;
  getCameraPose: () => {
    position: [number, number, number];
    target: [number, number, number];
  } | null;
  setCameraPose: (
    position: [number, number, number],
    target: [number, number, number],
    immediate?: boolean
  ) => void;
  exportGlb: () => Promise<Uint8Array | null>;
}

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(
  (
    {
      theme,
      concreteMode,
      layers,
      compactView = true,
      explode,
      autoExplodeEnabled,
      explodeSegments,
      autoExplodeCollapsed,
      simPlaying,
      simSpeed,
      aerationBoost,
      flowParticlesEnabled,
      autoRotate,
      autoRotateSpeed,
      selectedId,
      cameraPresetTrigger,
      focusTrigger,
      annotations,
      selectedPinId,
      pinPlacementMode,
      voicePinActive = false,
      autoVoiceOnPin = false,
      onToggleAutoVoiceOnPin,
      pendingDraft,
      focusPinTrigger,
      measureMode,
      measureDraftStart,
      measurements,
      selectedMeasureId,
      measureUnit,
      focusMeasureTrigger,
      rightPanelOpen = false,
      perfMonitorEnabled = false,
      clashes = [],
      approvedSleeves = [],
      clashOverlayEnabled = true,
      clashShowSleeves = false,
      selectedClashId = null,
      clashToleranceMm = 0,
      rescanClashSeq = 0,
      focusClashTrigger = null,
      onClashReport,
      onSelectClash,
      onPerfStats,
      onSelectEntity,
      onPlacePinAt,
      onSelectPin,
      onMeasurePickPoint,
      onSelectMeasurement,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const labelElemsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
    const pinElemsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
    const measureElemsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
    const clashElemsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
    const liveMeasureBoxRef = useRef<HTMLDivElement | null>(null);
    const liveMeasureMainRef = useRef<HTMLSpanElement | null>(null);
    const pinHoverBoxRef = useRef<HTMLDivElement | null>(null);
    const pinHoverZoneRef = useRef<HTMLSpanElement | null>(null);
    const pinHoverElevRef = useRef<HTMLSpanElement | null>(null);
    const t02OverlayRef = useRef<HTMLDivElement | null>(null);
    const t02InflowValRef = useRef<HTMLSpanElement | null>(null);
    const t02MiniValRef = useRef<HTMLSpanElement | null>(null);
    const t02OutflowValRef = useRef<HTMLSpanElement | null>(null);
    const t02LevelValRef = useRef<HTMLSpanElement | null>(null);
    const t02StatusBadgeRef = useRef<HTMLSpanElement | null>(null);
    const t02SpeedBadgeRef = useRef<HTMLSpanElement | null>(null);
    const t02BarFillRef = useRef<HTMLDivElement | null>(null);
    const t02PulseDotRef = useRef<HTMLSpanElement | null>(null);
    const controllerRef = useRef<WWTPSceneController | null>(null);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => controllerRef.current?.captureSnapshotDataUrl() ?? null,
      getCameraPose: () => controllerRef.current?.getCameraPose() ?? null,
      setCameraPose: (position, target, immediate = false) =>
        controllerRef.current?.setCameraPose(position, target, immediate),
      exportGlb: async () => (controllerRef.current ? controllerRef.current.exportGlbBytes() : null),
    }));

  const onSelectRef = useRef(onSelectEntity);
  onSelectRef.current = onSelectEntity;
  const onPlacePinRef = useRef(onPlacePinAt);
  onPlacePinRef.current = onPlacePinAt;
  const onSelectPinRef = useRef(onSelectPin);
  onSelectPinRef.current = onSelectPin;
  const onMeasurePickRef = useRef(onMeasurePickPoint);
  onMeasurePickRef.current = onMeasurePickPoint;
  const onSelectMeasureRef = useRef(onSelectMeasurement);
  onSelectMeasureRef.current = onSelectMeasurement;
  const onPerfStatsRef = useRef(onPerfStats);
  onPerfStatsRef.current = onPerfStats;
  const onClashReportRef = useRef(onClashReport);
  onClashReportRef.current = onClashReport;
  const onSelectClashRef = useRef(onSelectClash);
  onSelectClashRef.current = onSelectClash;
  const rightPanelOpenRef = useRef(rightPanelOpen);
  rightPanelOpenRef.current = rightPanelOpen;
  const measureUnitRef = useRef(measureUnit);
  measureUnitRef.current = measureUnit;
  const pickModeActive = pinPlacementMode || measureMode;
  const pickModeActiveRef = useRef(pickModeActive);
  pickModeActiveRef.current = pickModeActive;

  const [webglError, setWebglError] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [t02Minimized, setT02Minimized] = useState(false);
  const [labelMeta, setLabelMeta] = useState<{ id: string; code: string; subLabel: string }[]>([]);
  const [pinRevealSeq, setPinRevealSeq] = useState(0);
  const prevAnnotationsVisibleRef = useRef(layers.annotations);
  const labelsInitializedRef = useRef(false);

  // Trigger a gentle staggered fade-in whenever the annotations layer is turned ON
  useEffect(() => {
    if (layers.annotations && !prevAnnotationsVisibleRef.current) {
      setPinRevealSeq((seq) => seq + 1);
    }
    prevAnnotationsVisibleRef.current = layers.annotations;
  }, [layers.annotations]);

  // Mount Three.js controller strictly once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new WWTPSceneController(container, {
      onSelectEntity: (id) => onSelectRef.current(id),
      onHoverEntity: (id) => setHoveredId(id),
      onPlacePinAt: (pos, zone) => onPlacePinRef.current(pos, zone),
      onSelectPin: (pinId) => onSelectPinRef.current(pinId),
      onMeasurePickPoint: (pos, zone) => onMeasurePickRef.current(pos, zone),
      onSelectMeasurement: (mId) => onSelectMeasureRef.current(mId),
      onClashReport: (summary) => onClashReportRef.current?.(summary),
      onSelectClash: (clashId) => onSelectClashRef.current?.(clashId),
      onClashesProject: (projectedClashes: ProjectedClash[]) => {
        const map = clashElemsRef.current;
        if (projectedClashes.length === 0) {
          map.forEach((el) => {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          });
          return;
        }
        const visibleIds = new Set<string>();
        for (let i = 0; i < projectedClashes.length; i++) {
          const c = projectedClashes[i];
          const el = map.get(c.id);
          if (!el) continue;
          if (!c.visible) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            visibleIds.add(c.id);
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        }
        map.forEach((el, id) => {
          if (!visibleIds.has(id)) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          }
        });
      },
      onPerfStats: (stats) => onPerfStatsRef.current?.(stats),
      onWebGLError: (msg) => setWebglError(msg),
      onLabelsProject: (projected: ProjectedLabel[]) => {
        if (!labelsInitializedRef.current && projected.length > 0) {
          labelsInitializedRef.current = true;
          setLabelMeta(projected.map((p) => ({ id: p.id, code: p.code, subLabel: p.subLabel })));
        }
        const map = labelElemsRef.current;
        if (projected.length === 0) {
          map.forEach((el) => {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          });
          return;
        }
        for (let i = 0; i < projected.length; i++) {
          const item = projected[i];
          const el = map.get(item.id);
          if (!el) continue;
          if (!item.visible) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
          }
        }
      },
      onPinsProject: (projectedPins: ProjectedPin[]) => {
        const map = pinElemsRef.current;
        if (projectedPins.length === 0) {
          map.forEach((el) => {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          });
          return;
        }
        for (let i = 0; i < projectedPins.length; i++) {
          const p = projectedPins[i];
          const el = map.get(p.id);
          if (!el) continue;
          if (!p.visible) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        }
      },
      onPinHoverProject: (hover: ProjectedPinHover | null) => {
        const box = pinHoverBoxRef.current;
        if (!box) return;
        if (!hover || !hover.visible) {
          box.style.opacity = '0';
          return;
        }
        if (pinHoverZoneRef.current) {
          pinHoverZoneRef.current.textContent = hover.zoneLabel;
        }
        if (pinHoverElevRef.current) {
          pinHoverElevRef.current.textContent = `Cốt Y ${formatCadElevation(hover.elevationY)}`;
        }
        box.style.opacity = '1';
        box.style.transform = `translate3d(${hover.x.toFixed(1)}px, ${hover.y.toFixed(1)}px, 0) translate(-50%, -125%)`;
      },
      onMeasurementsProject: (projectedMeasures: ProjectedMeasurement[]) => {
        const map = measureElemsRef.current;
        if (projectedMeasures.length === 0) {
          map.forEach((el) => {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          });
          return;
        }
        for (let i = 0; i < projectedMeasures.length; i++) {
          const m = projectedMeasures[i];
          const el = map.get(m.id);
          if (!el) continue;
          if (!m.visible) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
          }
        }
      },
      onLiveMeasureProject: (live: ProjectedLiveMeasure | null) => {
        const box = liveMeasureBoxRef.current;
        if (!box) return;
        if (!live || !live.visible) {
          box.style.opacity = '0';
          return;
        }
        const unit = measureUnitRef.current;
        if (liveMeasureMainRef.current) {
          liveMeasureMainRef.current.textContent = formatDistanceValue(live.distanceM, unit);
        }
        box.style.opacity = '1';
        box.style.transform = `translate3d(${live.x.toFixed(1)}px, ${live.y.toFixed(1)}px, 0) translate(-50%, -130%)`;
      },
      onT02TelemetryProject: (t: ProjectedT02Telemetry) => {
        const box = t02OverlayRef.current;
        if (!box) return;
        const shouldShow = t.visible && !rightPanelOpenRef.current;
        if (!shouldShow) {
          box.style.opacity = '0';
          box.style.pointerEvents = 'none';
          return;
        }
        box.style.opacity = '1';
        box.style.pointerEvents = pickModeActiveRef.current ? 'none' : 'auto';

        const inflowStr = t.inflowM3h.toFixed(2);
        if (t02InflowValRef.current) t02InflowValRef.current.textContent = inflowStr;
        if (t02MiniValRef.current) t02MiniValRef.current.textContent = `${inflowStr} m³/h`;
        if (t02OutflowValRef.current) {
          t02OutflowValRef.current.textContent = `${t.outflowM3h.toFixed(2)} m³/h`;
        }
        if (t02LevelValRef.current) {
          t02LevelValRef.current.textContent = `${t.waterLevelM.toFixed(2)}m · ${t.volumeM3.toFixed(1)}m³`;
        }
        if (t02SpeedBadgeRef.current) {
          t02SpeedBadgeRef.current.textContent = t.simPlaying ? `${t.simSpeed.toFixed(1)}×` : 'Dừng';
        }
        if (t02StatusBadgeRef.current) {
          if (!t.simPlaying) {
            t02StatusBadgeRef.current.textContent = 'Ngừng nạp';
            t02StatusBadgeRef.current.style.color = '#94a3b8';
          } else if (t.accumulating) {
            t02StatusBadgeRef.current.textContent = 'Đang tích lũy';
            t02StatusBadgeRef.current.style.color = '#f59e0b';
          } else {
            t02StatusBadgeRef.current.textContent = 'Điều tiết giảm';
            t02StatusBadgeRef.current.style.color = '#38bdf8';
          }
        }
        if (t02BarFillRef.current) {
          const pct = Math.max(0, Math.min(100, (t.inflowM3h / 5.0) * 100));
          t02BarFillRef.current.style.width = `${pct.toFixed(1)}%`;
          t02BarFillRef.current.style.backgroundColor = !t.simPlaying
            ? '#64748b'
            : t.accumulating
              ? '#f59e0b'
              : '#0ea5e9';
        }
        if (t02PulseDotRef.current) {
          t02PulseDotRef.current.style.backgroundColor = !t.simPlaying
            ? '#64748b'
            : t.accumulating
              ? '#f59e0b'
              : '#22d3ee';
        }
      },
    });

    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
      labelsInitializedRef.current = false;
    };
  }, []);

  // Sync props to live Three.js controller without recreating WebGL
  useEffect(() => {
    controllerRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    controllerRef.current?.setConcreteMode(concreteMode);
  }, [concreteMode]);

  useEffect(() => {
    controllerRef.current?.setLayers(layers);
  }, [layers]);

  useEffect(() => {
    controllerRef.current?.setExplode(explode);
  }, [explode]);

  useEffect(() => {
    controllerRef.current?.setAutoExplodeConfig(
      autoExplodeEnabled,
      explodeSegments,
      autoExplodeCollapsed
    );
  }, [autoExplodeEnabled, explodeSegments, autoExplodeCollapsed]);

  useEffect(() => {
    controllerRef.current?.setSimulation(simPlaying, simSpeed);
  }, [simPlaying, simSpeed]);

  useEffect(() => {
    controllerRef.current?.setAerationBoost(aerationBoost);
  }, [aerationBoost]);

  useEffect(() => {
    controllerRef.current?.setFlowParticlesEnabled(flowParticlesEnabled);
  }, [flowParticlesEnabled]);

  useEffect(() => {
    controllerRef.current?.setAutoRotate(autoRotate, autoRotateSpeed);
  }, [autoRotate, autoRotateSpeed]);

  useEffect(() => {
    controllerRef.current?.setSelectedId(selectedId);
  }, [selectedId]);

  useEffect(() => {
    controllerRef.current?.setPinPlacementMode(pinPlacementMode);
  }, [pinPlacementMode]);

  useEffect(() => {
    controllerRef.current?.setPendingPinPosition(pendingDraft ? pendingDraft.position : null);
  }, [pendingDraft]);

  useEffect(() => {
    controllerRef.current?.setAnnotations(annotations, selectedPinId);
  }, [annotations, selectedPinId]);

  useEffect(() => {
    if (cameraPresetTrigger) {
      controllerRef.current?.setCameraPreset(cameraPresetTrigger.id);
    }
  }, [cameraPresetTrigger]);

  useEffect(() => {
    if (focusTrigger) {
      controllerRef.current?.focusEntity(focusTrigger.id);
    }
  }, [focusTrigger]);

  useEffect(() => {
    if (focusPinTrigger) {
      controllerRef.current?.focusAnnotation(focusPinTrigger.ann);
    }
  }, [focusPinTrigger]);

  useEffect(() => {
    controllerRef.current?.setMeasureMode(measureMode);
  }, [measureMode]);

  useEffect(() => {
    controllerRef.current?.setMeasureDraftStart(measureDraftStart);
  }, [measureDraftStart]);

  useEffect(() => {
    controllerRef.current?.setMeasurements(measurements, selectedMeasureId);
  }, [measurements, selectedMeasureId]);

  useEffect(() => {
    if (focusMeasureTrigger) {
      controllerRef.current?.focusMeasurement(focusMeasureTrigger.m);
    }
  }, [focusMeasureTrigger]);

  useEffect(() => {
    controllerRef.current?.setPerfMonitorEnabled(perfMonitorEnabled);
  }, [perfMonitorEnabled]);

  useEffect(() => {
    controllerRef.current?.setClashDisplay(
      clashOverlayEnabled,
      clashShowSleeves,
      selectedClashId
    );
  }, [clashOverlayEnabled, clashShowSleeves, selectedClashId]);

  const prevToleranceRef = useRef(clashToleranceMm);
  const prevRescanSeqRef = useRef(rescanClashSeq);
  useEffect(() => {
    if (
      prevToleranceRef.current !== clashToleranceMm ||
      prevRescanSeqRef.current !== rescanClashSeq
    ) {
      prevToleranceRef.current = clashToleranceMm;
      prevRescanSeqRef.current = rescanClashSeq;
      controllerRef.current?.rescanClashes(clashToleranceMm);
    }
  }, [clashToleranceMm, rescanClashSeq]);

  useEffect(() => {
    if (focusClashTrigger) {
      controllerRef.current?.focusClash(focusClashTrigger.item);
    }
  }, [focusClashTrigger]);

  const isDark = theme === 'dark-studio';

  return (
    <div
      className="relative w-full h-full overflow-hidden select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Placement / Measure Mode Active Hint Banner */}
      {pinPlacementMode && (
        <div className="fixed top-[var(--hud-top,72px)] left-1/2 -translate-x-1/2 z-30">
          <div
            className={`flex items-center gap-2.5 px-3.5 py-1.5 rounded-md border text-white text-xs font-medium shadow-md whitespace-nowrap ${
              voicePinActive || autoVoiceOnPin
                ? 'border-rose-400 bg-rose-600'
                : 'border-sky-500 bg-sky-600'
            }`}
          >
            {voicePinActive || autoVoiceOnPin ? (
              <>
                <Mic className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                <span>
                  Cắm ghim giọng nói: Bấm vị trí trên mô hình 3D để tự bật micro ghi chú (Esc để hủy)
                </span>
              </>
            ) : (
              <span>
                Chế độ cắm ghim: Bấm vào bất kỳ vị trí nào trên bể, đường ống hoặc thiết bị 3D (Esc để hủy)
              </span>
            )}
            {onToggleAutoVoiceOnPin && !voicePinActive && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleAutoVoiceOnPin();
                }}
                title="Tự động bật micro ghi âm ngay khi cắm ghim"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                  autoVoiceOnPin
                    ? 'bg-white text-rose-700 border-white'
                    : 'bg-sky-700/80 text-white border-sky-300/60 hover:bg-sky-800'
                }`}
              >
                <Mic className="w-3 h-3" />
                <span>{autoVoiceOnPin ? 'Tự ghi âm: Bật' : 'Tự ghi âm: Tắt'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {measureMode && (
        <div className="pointer-events-none fixed top-[var(--hud-top,72px)] left-1/2 -translate-x-1/2 z-30">
          <div className="px-4 py-1.5 rounded-md border border-teal-500 bg-teal-700 text-white text-xs font-medium shadow-md whitespace-nowrap">
            {measureDraftStart
              ? 'Đo khoảng cách 3D (2/2): Bấm chọn điểm thứ hai trên mô hình (Esc để hủy điểm 1)'
              : 'Đo khoảng cách 3D (1/2): Bấm chọn điểm đầu tiên trên kết cấu, ống hoặc thiết bị (Esc để thoát)'}
          </div>
        </div>
      )}

      {/* Fallback when WebGL is unavailable */}
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 dark:bg-slate-950 p-8 text-center">
          <div className="max-w-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 rounded-lg">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Không thể khởi tạo khung hình 3D WebGL
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{webglError}</p>
          </div>
        </div>
      )}

      {/* Semantic 3D-projected clickable engineering callouts */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {labelMeta.map((lbl) => {
          const isSelected = selectedId === lbl.id;
          const isHovered = hoveredId === lbl.id;
          const isTank = lbl.id.startsWith('T0');
          const compactCode = COMPACT_CODE_BY_ID[lbl.id] ?? lbl.code;
          const selectedDims = isSelected ? getSelectedEntityDimensionText(lbl.id) : null;
          const softTextShadow = isDark
            ? '[text-shadow:0_1px_3px_rgba(2,6,23,0.96),0_0_6px_rgba(2,6,23,0.88)]'
            : '[text-shadow:0_1px_2px_rgba(255,255,255,0.98),0_0_6px_rgba(255,255,255,0.92),0_1px_3px_rgba(15,23,42,0.22)]';

          return (
            <button
              key={lbl.id}
              type="button"
              title={`${lbl.code} · ${lbl.subLabel}`}
              ref={(node) => {
                if (node) labelElemsRef.current.set(lbl.id, node);
                else labelElemsRef.current.delete(lbl.id);
              }}
              onClick={(e) => {
                if (pickModeActive) return;
                e.stopPropagation();
                onSelectEntity(lbl.id);
                controllerRef.current?.focusEntity(lbl.id);
              }}
              style={{ opacity: 0, willChange: 'transform, opacity' }}
              className={`absolute top-0 left-0 inline-flex items-baseline gap-1 text-center leading-none transition-colors duration-150 whitespace-nowrap ${
                pickModeActive ? 'pointer-events-none!' : 'cursor-pointer'
              } ${
                compactView
                  ? `p-0 bg-transparent border-0 shadow-none ${softTextShadow} ${
                      isSelected
                        ? isDark
                          ? 'text-sky-300 z-25'
                          : 'text-sky-700 z-25'
                        : isHovered
                          ? isDark
                            ? 'text-amber-300 z-20'
                            : 'text-amber-700 z-20'
                          : isDark
                            ? isTank
                              ? 'text-slate-100/95 hover:text-sky-300'
                              : 'text-sky-300/95 hover:text-sky-200'
                            : isTank
                              ? 'text-slate-900 hover:text-sky-700'
                              : 'text-sky-900 hover:text-sky-700'
                    }`
                  : `px-1.5 py-0.5 rounded border shadow-xs backdrop-blur-xs ${
                      isSelected
                        ? 'bg-sky-600 border-sky-400 text-white z-25'
                        : isHovered
                          ? 'bg-amber-500 border-amber-300 text-slate-950 z-20'
                          : isDark
                            ? isTank
                              ? 'bg-slate-900/82 border-slate-600/80 text-slate-100 hover:border-sky-400'
                              : 'bg-sky-950/82 border-sky-700/80 text-sky-200 hover:border-sky-400'
                            : isTank
                              ? 'bg-white/88 border-slate-300/90 text-slate-900 hover:border-sky-500'
                              : 'bg-sky-50/90 border-sky-300/90 text-sky-900 hover:border-sky-600'
                    }`
              }`}
            >
              <span
                className={`font-mono tracking-tight leading-none ${
                  isSelected
                    ? 'text-[10px] font-bold'
                    : compactView
                      ? 'text-[9.5px] font-semibold'
                      : 'text-[9.5px] font-bold'
                }`}
              >
                {compactCode}
              </span>
              {compactView ? (
                selectedDims && (
                  <span
                    className={`font-mono text-[9.5px] font-semibold tabular-nums leading-none ${
                      isDark ? 'text-amber-200' : 'text-slate-800'
                    }`}
                  >
                    · {selectedDims}
                  </span>
                )
              ) : (
                <span
                  className={`text-[9px] font-medium leading-none ${
                    isSelected
                      ? 'text-sky-100'
                      : isHovered
                        ? 'text-slate-900'
                        : isDark
                          ? 'text-slate-300'
                          : 'text-slate-600'
                  }`}
                >
                  {selectedDims ?? lbl.subLabel}
                </span>
              )}
            </button>
          );
        })}

        {/* Numbered 3D Field Review Annotation Pins */}
        {annotations.map((ann, idx) => {
          const cfg = ANNOTATION_CATEGORIES[ann.category];
          const isSelected = selectedPinId === ann.id;
          const pinColor = ann.resolved ? '#475569' : cfg.color;
          const staggerMs = Math.min(idx * 45, 240);
          return (
            <button
              key={ann.id}
              type="button"
              title={`#${ann.index}: ${ann.title} (${ann.zoneLabel})`}
              ref={(node) => {
                if (node) pinElemsRef.current.set(ann.id, node);
                else pinElemsRef.current.delete(ann.id);
              }}
              onClick={(e) => {
                if (pickModeActive) return;
                e.stopPropagation();
                onSelectPin(ann.id);
                controllerRef.current?.focusAnnotation(ann);
              }}
              style={{
                opacity: 0,
                willChange: 'transform, opacity',
              }}
              className={`absolute top-0 left-0 p-0 bg-transparent border-0 transition-opacity duration-300 ease-out cursor-pointer whitespace-nowrap ${
                isSelected ? 'z-30' : 'z-25'
              } ${pickModeActive ? 'pointer-events-none!' : ''}`}
            >
              <span
                key={`${ann.id}-${pinRevealSeq}`}
                style={{ animationDelay: `${staggerMs}ms` }}
                className="relative inline-flex items-center pin-fade-in"
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    style={{ borderColor: pinColor, backgroundColor: `${pinColor}40` }}
                    className="pointer-events-none absolute -inset-0.5 rounded-md border-2 pin-pulse-ring"
                  />
                )}
                <span
                  style={{ backgroundColor: pinColor }}
                  className={`relative flex items-center gap-1 px-2 py-0.5 rounded-md text-white border shadow-md transition-colors ${
                    isSelected
                      ? 'border-white ring-2 ring-sky-400 pin-selected-pulse'
                      : 'border-white/75'
                  }`}
                >
                  <span className="font-mono text-[11px] font-bold tabular-nums">#{ann.index}</span>
                  <span className="text-[11px] font-medium max-w-[130px] truncate">{ann.title}</span>
                </span>
              </span>
            </button>
          );
        })}

        {/* Completed 3D Distance Measurement Markers (Detailed dimensions shown exclusively when selected in Compact View) */}
        {measurements.map((m) => {
          const isSelected = selectedMeasureId === m.id;
          const distText = formatDistanceValue(m.distanceM, measureUnit);
          const detailText = `${distText} (ΔXZ ${formatDistanceValue(m.horizDistM, measureUnit)} · ΔY ${formatSignedElevationDelta(m.dyM, measureUnit)})`;
          const softTextShadow = isDark
            ? '[text-shadow:0_1px_3px_rgba(2,6,23,0.96),0_0_6px_rgba(2,6,23,0.88)]'
            : '[text-shadow:0_1px_2px_rgba(255,255,255,0.98),0_0_6px_rgba(255,255,255,0.92),0_1px_3px_rgba(15,23,42,0.22)]';

          return (
            <button
              key={m.id}
              type="button"
              title={`M${m.index}: ${distText} — Bấm để xem chi tiết kích thước`}
              ref={(node) => {
                if (node) measureElemsRef.current.set(m.id, node);
                else measureElemsRef.current.delete(m.id);
              }}
              onClick={(e) => {
                if (pickModeActive) return;
                e.stopPropagation();
                onSelectMeasurement(m.id);
                controllerRef.current?.focusMeasurement(m);
              }}
              style={{
                opacity: 0,
                willChange: 'transform, opacity',
              }}
              className={`absolute top-0 left-0 inline-flex items-baseline gap-1 leading-none transition-colors cursor-pointer whitespace-nowrap z-25 ${
                compactView
                  ? `p-0 bg-transparent border-0 shadow-none ${softTextShadow} ${
                      isSelected
                        ? isDark
                          ? 'text-amber-300 z-30'
                          : 'text-amber-700 z-30'
                        : isDark
                          ? 'text-teal-300 hover:text-teal-100'
                          : 'text-teal-800 hover:text-teal-600'
                    }`
                  : `px-1.5 py-0.5 rounded border shadow-xs ${
                      isSelected
                        ? 'bg-amber-500 border-amber-200 text-slate-950 ring-1 ring-white z-30'
                        : isDark
                          ? 'bg-teal-900/88 text-teal-100 border-teal-500/75 hover:bg-teal-700 hover:text-white'
                          : 'bg-teal-700/92 text-white border-teal-500/80 hover:bg-teal-600'
                    }`
              } ${pickModeActive ? 'pointer-events-none!' : ''}`}
            >
              <span
                className={`font-mono font-bold tabular-nums leading-none ${
                  isSelected ? 'text-[10px]' : 'text-[9.5px]'
                }`}
              >
                M{m.index}
              </span>
              {compactView ? (
                isSelected && (
                  <span
                    className={`font-mono text-[9.5px] font-semibold tabular-nums leading-none ${
                      isDark ? 'text-amber-100' : 'text-slate-900'
                    }`}
                  >
                    · {detailText}
                  </span>
                )
              ) : (
                <span className="font-mono text-[9px] font-semibold tabular-nums leading-none opacity-95">
                  · {isSelected ? detailText : distText}
                </span>
              )}
            </button>
          );
        })}

        {/* Red 3D-Projected Clash Detection Warning Callouts */}
        {clashOverlayEnabled &&
          clashes.map((c) => {
            const isSelected = selectedClashId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                title={`${c.id}: ${c.pipeLabel} ↔ ${c.targetLabel} (Lấn ${c.penetrationDepthMm} mm)`}
                ref={(node) => {
                  if (node) clashElemsRef.current.set(c.id, node);
                  else clashElemsRef.current.delete(c.id);
                }}
                onClick={(e) => {
                  if (pickModeActive) return;
                  e.stopPropagation();
                  onSelectClash?.(c.id);
                }}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
                className={`absolute top-0 left-0 flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold leading-none shadow-md transition-colors whitespace-nowrap ${
                  pickModeActive ? 'pointer-events-none!' : 'cursor-pointer'
                } ${
                  isSelected
                    ? 'bg-red-600 border-white text-white z-30 ring-2 ring-red-400/70'
                    : 'bg-red-600/95 border-red-300/80 text-white hover:bg-red-500 z-20'
                }`}
              >
                <span aria-hidden="true">!</span>
                <span>{c.id}</span>
              </button>
            );
          })}

        {/* Emerald 3D-Projected Approved Cast-in-Place Sleeve Markers */}
        {clashOverlayEnabled &&
          approvedSleeves.map((s) => {
            const isSelected = selectedClashId === s.id;
            if (!clashShowSleeves && !isSelected) return null;
            return (
              <button
                key={s.id}
                type="button"
                title={`${s.id} (Đã đặt Sleeve · Đạt): ${s.pipeLabel} xuyên ${s.targetLabel}`}
                ref={(node) => {
                  if (node) clashElemsRef.current.set(s.id, node);
                  else clashElemsRef.current.delete(s.id);
                }}
                onClick={(e) => {
                  if (pickModeActive) return;
                  e.stopPropagation();
                  onSelectClash?.(s.id);
                }}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
                className={`absolute top-0 left-0 flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold leading-none shadow-md transition-colors whitespace-nowrap ${
                  pickModeActive ? 'pointer-events-none!' : 'cursor-pointer'
                } ${
                  isSelected
                    ? 'bg-emerald-600 border-white text-white z-30 ring-2 ring-emerald-300/80'
                    : 'bg-emerald-600/90 border-emerald-300/80 text-white hover:bg-emerald-500 z-20'
                }`}
              >
                <span aria-hidden="true">✓</span>
                <span>{s.id}</span>
              </button>
            );
          })}

        {/* Live 3D Hover Auto-Detected Zone Preview (while placing a new annotation pin) */}
        <div
          ref={pinHoverBoxRef}
          style={{ opacity: 0, willChange: 'transform, opacity' }}
          className="pointer-events-none absolute top-0 left-0 flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-950/90 border border-sky-400/75 text-white shadow-md z-30 whitespace-nowrap"
        >
          <span className="w-2 h-2 rounded-xs bg-sky-400 shrink-0" />
          <span ref={pinHoverZoneRef} className="text-[11px] font-semibold leading-none" />
          <span
            ref={pinHoverElevRef}
            className="font-mono text-[10px] text-sky-300 tabular-nums leading-none"
          />
        </div>

        {/* Live 3D Hover Distance Readout (Frameless text in Compact View) */}
        <div
          ref={liveMeasureBoxRef}
          style={{ opacity: 0, willChange: 'transform, opacity' }}
          className={`pointer-events-none absolute top-0 left-0 z-30 whitespace-nowrap ${
            compactView
              ? isDark
                ? 'p-0 bg-transparent text-teal-300 [text-shadow:0_1px_3px_rgba(2,6,23,0.96),0_0_6px_rgba(2,6,23,0.88)]'
                : 'p-0 bg-transparent text-teal-800 [text-shadow:0_1px_2px_rgba(255,255,255,0.98),0_0_6px_rgba(255,255,255,0.92)]'
              : 'px-1.5 py-0.5 rounded-xs bg-slate-950/88 text-teal-300 shadow-sm'
          }`}
        >
          <span
            ref={liveMeasureMainRef}
            className="font-mono text-[10px] font-bold tabular-nums leading-none"
          />
        </div>

        {/* T02 Equalization Real-Time Wastewater Inflow Overlay (Docked cleanly at Top-Right Corner) */}
        <div
          ref={t02OverlayRef}
          style={{ opacity: 0, willChange: 'opacity' }}
          onClick={(e) => {
            if (pickModeActive) return;
            e.stopPropagation();
            onSelectEntity('T02');
            controllerRef.current?.focusEntity('T02');
          }}
          title="Lưu lượng nước thải nạp vào Bể điều hòa T02 (đồng bộ theo simSpeed) — Bấm để xem chi tiết bể"
          className={`fixed top-[var(--hud-right-top,72px)] right-4 z-20 flex flex-col items-end transition-opacity duration-200 ${
            pickModeActive ? 'pointer-events-none!' : 'cursor-pointer'
          }`}
        >
          {t02Minimized ? (
            <div
              className={`flex items-center gap-1.5 px-2 py-1 rounded border shadow-sm backdrop-blur-xs whitespace-nowrap ${
                isDark
                  ? 'bg-[#0f172a]/92 border-slate-700 text-slate-100 hover:border-sky-400'
                  : 'bg-white/94 border-slate-300 text-slate-900 hover:border-sky-600'
              }`}
            >
              <span ref={t02PulseDotRef} className="w-1.5 h-1.5 rounded-full shrink-0" />
              <span className="font-mono text-[10px] font-bold tracking-tight">T02</span>
              <span
                ref={t02MiniValRef}
                className="font-mono text-[10px] font-semibold tabular-nums text-sky-600 dark:text-sky-300"
              >
                3.41 m³/h
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setT02Minimized(false);
                }}
                title="Mở rộng bảng lưu lượng T02"
                className="ml-0.5 px-1 text-[10px] font-mono rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                +
              </button>
            </div>
          ) : (
            <div
              className={`w-[196px] rounded-md border px-2.5 py-1.5 shadow-md backdrop-blur-xs transition-colors ${
                isDark
                  ? 'bg-[#0f172a]/92 border-slate-700/95 text-slate-100 hover:border-sky-500'
                  : 'bg-white/94 border-slate-300/95 text-slate-900 hover:border-sky-600'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span ref={t02PulseDotRef} className="w-1.5 h-1.5 rounded-full shrink-0" />
                  <span className="text-[10px] font-bold tracking-wide uppercase truncate text-slate-700 dark:text-slate-200">
                    T02 · NẠP ĐIỀU HÒA
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span
                    ref={t02SpeedBadgeRef}
                    className={`px-1 py-px rounded font-mono text-[9px] font-semibold tabular-nums ${
                      isDark ? 'bg-slate-800 text-sky-300' : 'bg-slate-100 text-sky-700'
                    }`}
                  >
                    1.0×
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setT02Minimized(true);
                    }}
                    title="Thu gọn bảng lưu lượng T02"
                    className="px-1 text-[10px] leading-none font-mono rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 cursor-pointer"
                  >
                    −
                  </button>
                </div>
              </div>

              <div className="mt-1 flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-1">
                  <span
                    ref={t02InflowValRef}
                    className="font-mono text-base font-bold tabular-nums leading-none text-slate-900 dark:text-white"
                  >
                    3.41
                  </span>
                  <span className="font-mono text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    m³/h
                  </span>
                </div>
                <span
                  ref={t02StatusBadgeRef}
                  className="text-[10px] font-semibold whitespace-nowrap"
                >
                  Đang tích lũy
                </span>
              </div>

              {/* Inflow gauge bar (0 -> 5.0 m3/h) with 2.20 m3/h steady WP02 outflow tick */}
              <div
                className={`relative mt-1.5 h-1.5 w-full rounded-xs overflow-hidden ${
                  isDark ? 'bg-slate-800' : 'bg-slate-200'
                }`}
              >
                <div
                  ref={t02BarFillRef}
                  className="h-full transition-[width] duration-75"
                  style={{ width: '68%', backgroundColor: '#f59e0b' }}
                />
                <div
                  title="Ngưỡng xả điều tiết WP02: 2.20 m³/h"
                  className="absolute top-0 bottom-0 w-0.5 bg-slate-950/75 dark:bg-white/85"
                  style={{ left: '44%' }}
                />
              </div>

              <div className="mt-1 flex items-center justify-between gap-2 text-[9px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <span>
                  Xả:{' '}
                  <span ref={t02OutflowValRef} className="text-slate-700 dark:text-slate-300">
                    2.20 m³/h
                  </span>
                </span>
                <span ref={t02LevelValRef} className="text-slate-700 dark:text-slate-300">
                  3.00m · 27.3m³
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

Viewport3D.displayName = 'Viewport3D';
