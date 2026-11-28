import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Camera,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  FileText,
  Filter,
  Grid2x2,
  MapPin,
  Mic,
  Moon,
  Music,
  RotateCcw,
  Ruler,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Type,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnnotationCategoryFilter, AnnotationPanel } from './components/AnnotationPanel';
import { BottomControlDock } from './components/BottomControlDock';
import { ClashPanel } from './components/ClashPanel';
import { InspectorCard } from './components/InspectorCard';
import { MeasurePanel } from './components/MeasurePanel';
import { PerformanceMonitor } from './components/PerformanceMonitor';
import { PidAndReportDrawer } from './components/PidAndReportDrawer';
import { PipeLegendCard } from './components/PipeLegendCard';
import { Viewport3D, Viewport3DHandle } from './components/Viewport3D';
import {
  AMBIENT_MUSIC_MODES,
  AmbientMusicEngine,
  AmbientMusicMode,
} from './utils/ambientMusic';
import {
  CAMERA_PRESETS,
  ConcreteMode,
  PROJECT_INFO,
  TANKS,
  ThemeMode,
} from './data/wwtpData';
import { ExplodeSegments, LayerVisibility, PerformanceStats } from './three/WWTPScene';
import {
  AnnotationCategory,
  FieldAnnotation,
  PendingPinDraft,
  loadSavedAnnotations,
  saveAnnotations,
} from './types/annotations';
import {
  DistanceMeasurement,
  MeasureUnit,
  MeasurementPoint,
  buildMeasurementsCsv,
  buildMeasurementsJson,
  computeMeasurementMetrics,
  loadSavedMeasurements,
  saveMeasurements,
} from './types/measurements';
import {
  ApprovedSleeveItem,
  ClashIssue,
  ClashScanSummary,
  buildClashesCsv,
} from './types/clashes';
import {
  buildInteractive3DViewerHtml,
  buildTechnicalReportHtml,
  downloadHtmlFile,
  uint8ArrayToBase64,
} from './utils/htmlExporter';
import { exportTechnicalReportPdf } from './utils/pdfExporter';
import {
  AUTO_BACKUP_INTERVAL_MS,
  SceneBackupReason,
  SceneBackupSnapshot,
  formatBackupTimestamp,
  loadLatestSceneBackup,
  loadSceneBackupHistory,
  saveSceneBackup,
} from './utils/sceneBackup';
import { loadAutoVoicePreference, saveAutoVoicePreference } from './utils/voiceNoteHelpers';

const DEFAULT_LAYERS: LayerVisibility = {
  coverSlab: true,
  trenchGrating: true,
  concrete: true,
  controlHouse: true,
  piping: true,
  equipment: true,
  waterAndSim: true,
  labels: true,
  annotations: true,
  measurements: true,
};

export default function App() {
  // Hydrate once on startup from the latest 5-minute auto-backup (if available)
  const initialBackupRef = useRef<SceneBackupSnapshot | null | undefined>(undefined);
  if (initialBackupRef.current === undefined) {
    initialBackupRef.current =
      typeof window !== 'undefined' ? loadLatestSceneBackup(DEFAULT_LAYERS) : null;
  }
  const initialBackup = initialBackupRef.current;

  const [theme, setTheme] = useState<ThemeMode>(
    () => initialBackup?.display.theme ?? 'light-bim'
  );
  const [concreteMode, setConcreteMode] = useState<ConcreteMode>(
    () => initialBackup?.display.concreteMode ?? 'xray'
  );
  const [layers, setLayers] = useState<LayerVisibility>(
    () => initialBackup?.display.layers ?? DEFAULT_LAYERS
  );
  const [compactView, setCompactView] = useState<boolean>(
    () => initialBackup?.display.compactView ?? true
  );
  const [explode, setExplode] = useState<number>(
    () => initialBackup?.display.explode ?? 0
  );
  const [autoExplodeEnabled, setAutoExplodeEnabled] = useState<boolean>(
    () => initialBackup?.display.autoExplodeEnabled ?? true
  );
  const [explodeSegments, setExplodeSegments] = useState<ExplodeSegments>(
    () =>
      initialBackup?.display.explodeSegments ?? {
        tank: true,
        equipment: true,
        piping: true,
      }
  );
  const [autoExplodeCollapsed, setAutoExplodeCollapsed] = useState(false);
  const [simPlaying, setSimPlaying] = useState<boolean>(
    () => initialBackup?.display.simPlaying ?? true
  );
  const [simSpeed, setSimSpeed] = useState<number>(
    () => initialBackup?.display.simSpeed ?? 1.0
  );
  const [aerationBoost, setAerationBoost] = useState<boolean>(
    () => initialBackup?.display.aerationBoost ?? false
  );
  const [flowParticlesEnabled, setFlowParticlesEnabled] = useState<boolean>(
    () => initialBackup?.display.flowParticlesEnabled ?? true
  );
  const [autoRotate, setAutoRotate] = useState<boolean>(
    () => initialBackup?.display.autoRotate ?? false
  );
  const [autoRotateSpeed, setAutoRotateSpeed] = useState<number>(
    () => initialBackup?.display.autoRotateSpeed ?? 1.0
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string>(
    () => initialBackup?.display.activePresetId ?? 'overview'
  );
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [backupMenuOpen, setBackupMenuOpen] = useState(false);
  const [backupHistory, setBackupHistory] = useState<SceneBackupSnapshot[]>(() =>
    typeof window !== 'undefined' ? loadSceneBackupHistory(DEFAULT_LAYERS) : []
  );
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(
    () => initialBackup?.savedAt ?? null
  );
  const [backupJustSaved, setBackupJustSaved] = useState(false);
  const [exporting3D, setExporting3D] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [snapshotSaved, setSnapshotSaved] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.45);
  const [musicMode, setMusicMode] = useState<AmbientMusicMode>('ecotech');
  const [pipeLegendOpen, setPipeLegendOpen] = useState<boolean>(() =>
    initialBackup
      ? initialBackup.display.pipeLegendOpen
      : typeof window !== 'undefined'
        ? window.innerWidth >= 1024
        : true
  );
  const [perfMonitorOpen, setPerfMonitorOpen] = useState(false);
  const [perfStats, setPerfStats] = useState<PerformanceStats | null>(null);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [hudOffsets, setHudOffsets] = useState({ leftTop: 72, rightTop: 72, centerTop: 72 });
  const viewportRef = useRef<Viewport3DHandle | null>(null);
  const leftHeaderRef = useRef<HTMLDivElement | null>(null);
  const rightHeaderRef = useRef<HTMLDivElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const backupMenuRef = useRef<HTMLDivElement | null>(null);
  const viewMenuRef = useRef<HTMLDivElement | null>(null);
  const musicEngineRef = useRef<AmbientMusicEngine | null>(null);
  const snapshotTimerRef = useRef<number | null>(null);
  const backupToastTimerRef = useRef<number | null>(null);

  // Pin-based 3D field review annotations & Web Speech API voice dictation
  const [annotations, setAnnotations] = useState<FieldAnnotation[]>(() => {
    const saved = loadSavedAnnotations();
    if (saved.length > 0) return saved;
    if (initialBackup && initialBackup.annotations.length > 0) {
      return initialBackup.annotations;
    }
    return saved;
  });
  const [pinPlacementMode, setPinPlacementMode] = useState(false);
  const [voicePinOnce, setVoicePinOnce] = useState(false);
  const [autoVoiceOnPin, setAutoVoiceOnPin] = useState<boolean>(() => loadAutoVoicePreference());
  const [voiceListening, setVoiceListening] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<PendingPinDraft | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [annotationPanelOpen, setAnnotationPanelOpen] = useState(false);
  const [annotationCategoryFilter, setAnnotationCategoryFilter] =
    useState<AnnotationCategoryFilter>('all');
  const [syncAnnotationFilterTo3D, setSyncAnnotationFilterTo3D] = useState(false);

  // 3D point-to-point distance measurements
  const [measurements, setMeasurements] = useState<DistanceMeasurement[]>(() => {
    const saved = loadSavedMeasurements();
    if (saved.length > 0) return saved;
    if (initialBackup && initialBackup.measurements.length > 0) {
      return initialBackup.measurements;
    }
    return saved;
  });
  const [measureMode, setMeasureMode] = useState(false);
  const [measureDraftStart, setMeasureDraftStart] = useState<MeasurementPoint | null>(null);
  const [selectedMeasureId, setSelectedMeasureId] = useState<string | null>(null);
  const [measureUnit, setMeasureUnit] = useState<MeasureUnit>(
    () => initialBackup?.display.measureUnit ?? 'm'
  );

  // Automatic 3D Pipe-Concrete & Pipe-Pipe Clash Detection state
  const [clashSummary, setClashSummary] = useState<ClashScanSummary | null>(null);
  const [clashPanelOpen, setClashPanelOpen] = useState(false);
  const [clashOverlayEnabled, setClashOverlayEnabled] = useState<boolean>(
    () => initialBackup?.display.clashOverlayEnabled ?? true
  );
  const [clashShowSleeves, setClashShowSleeves] = useState<boolean>(
    () => initialBackup?.display.clashShowSleeves ?? false
  );
  const [selectedClashId, setSelectedClashId] = useState<string | null>(null);
  const [clashToleranceMm, setClashToleranceMm] = useState<number>(
    () => initialBackup?.display.clashToleranceMm ?? 0
  );
  const [rescanClashSeq, setRescanClashSeq] = useState(0);
  const [focusClashTrigger, setFocusClashTrigger] = useState<{
    item: ClashIssue | ApprovedSleeveItem;
    seq: number;
  } | null>(null);

  const [cameraPresetTrigger, setCameraPresetTrigger] = useState<{
    id: string;
    seq: number;
  } | null>(null);
  const [focusTrigger, setFocusTrigger] = useState<{
    id: string;
    seq: number;
  } | null>(null);
  const [focusPinTrigger, setFocusPinTrigger] = useState<{
    ann: FieldAnnotation;
    seq: number;
  } | null>(null);
  const [focusMeasureTrigger, setFocusMeasureTrigger] = useState<{
    m: DistanceMeasurement;
    seq: number;
  } | null>(null);

  const selectedAnnotation = useMemo(
    () => annotations.find((a) => a.id === selectedPinId) ?? null,
    [annotations, selectedPinId]
  );

  const visibleAnnotations3D = useMemo(() => {
    if (!syncAnnotationFilterTo3D || annotationCategoryFilter === 'all') {
      return annotations;
    }
    return annotations.filter((a) => a.category === annotationCategoryFilter);
  }, [annotations, syncAnnotationFilterTo3D, annotationCategoryFilter]);

  const selectedMeasurement = useMemo(
    () => measurements.find((m) => m.id === selectedMeasureId) ?? null,
    [measurements, selectedMeasureId]
  );

  const autoExplodeActiveTankCode = useMemo(() => {
    if (!autoExplodeEnabled || autoExplodeCollapsed || !selectedId) return null;
    const tank = TANKS.find((t) => t.id === selectedId);
    return tank ? tank.code : null;
  }, [autoExplodeEnabled, autoExplodeCollapsed, selectedId]);

  // Persist field annotations & measurements in localStorage
  useEffect(() => {
    saveAnnotations(annotations);
  }, [annotations]);

  useEffect(() => {
    saveMeasurements(measurements);
  }, [measurements]);

  useEffect(() => {
    saveAutoVoicePreference(autoVoiceOnPin);
  }, [autoVoiceOnPin]);

  // Gently duck ambient studio music while field voice dictation is active
  useEffect(() => {
    if (!musicEngineRef.current) return;
    musicEngineRef.current.setVolume(voiceListening ? Math.min(musicVolume, 0.05) : musicVolume);
  }, [voiceListening, musicVolume]);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark-studio') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Measure left & right header heights dynamically so floating HUDs below never overlap the top bar
  useEffect(() => {
    const updateOffsets = () => {
      const leftRect = leftHeaderRef.current?.getBoundingClientRect();
      const rightRect = rightHeaderRef.current?.getBoundingClientRect();
      const leftTop = Math.ceil((leftRect?.bottom ?? 62) + 10);
      const rightTop = Math.ceil((rightRect?.bottom ?? 62) + 10);
      const centerTop = Math.max(leftTop, rightTop);
      setHudOffsets((prev) =>
        prev.leftTop === leftTop && prev.rightTop === rightTop && prev.centerTop === centerTop
          ? prev
          : { leftTop, rightTop, centerTop }
      );
    };

    updateOffsets();
    const ro = new ResizeObserver(updateOffsets);
    if (leftHeaderRef.current) ro.observe(leftHeaderRef.current);
    if (rightHeaderRef.current) ro.observe(rightHeaderRef.current);
    window.addEventListener('resize', updateOffsets);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateOffsets);
    };
  }, []);

  // Close export / backup / view dropdowns on outside click
  useEffect(() => {
    if (!exportMenuOpen && !viewMenuOpen && !backupMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
      if (backupMenuRef.current && !backupMenuRef.current.contains(e.target as Node)) {
        setBackupMenuOpen(false);
      }
      if (viewMenuRef.current && !viewMenuRef.current.contains(e.target as Node)) {
        setViewMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [exportMenuOpen, viewMenuOpen, backupMenuOpen]);

  // Keep latest 3D configuration, pins, and measurements in a ref so the 5-minute timer never resets or reads stale state
  const backupStateRef = useRef({
    theme,
    concreteMode,
    layers,
    compactView,
    explode,
    autoExplodeEnabled,
    explodeSegments,
    activePresetId,
    simPlaying,
    simSpeed,
    aerationBoost,
    flowParticlesEnabled,
    autoRotate,
    autoRotateSpeed,
    measureUnit,
    pipeLegendOpen,
    clashOverlayEnabled,
    clashShowSleeves,
    clashToleranceMm,
    annotations,
    measurements,
  });
  backupStateRef.current = {
    theme,
    concreteMode,
    layers,
    compactView,
    explode,
    autoExplodeEnabled,
    explodeSegments,
    activePresetId,
    simPlaying,
    simSpeed,
    aerationBoost,
    flowParticlesEnabled,
    autoRotate,
    autoRotateSpeed,
    measureUnit,
    pipeLegendOpen,
    clashOverlayEnabled,
    clashShowSleeves,
    clashToleranceMm,
    annotations,
    measurements,
  };

  const performSceneBackup = useCallback(
    (reason: SceneBackupReason, addToHistory = true) => {
      const s = backupStateRef.current;
      const nowIso = new Date().toISOString();
      const snapshot: SceneBackupSnapshot = {
        id: `bkp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        version: 1,
        savedAt: nowIso,
        reason,
        display: {
          theme: s.theme,
          concreteMode: s.concreteMode,
          layers: s.layers,
          compactView: s.compactView,
          explode: s.explode,
          autoExplodeEnabled: s.autoExplodeEnabled,
          explodeSegments: s.explodeSegments,
          activePresetId: s.activePresetId,
          simPlaying: s.simPlaying,
          simSpeed: s.simSpeed,
          aerationBoost: s.aerationBoost,
          flowParticlesEnabled: s.flowParticlesEnabled,
          autoRotate: s.autoRotate,
          autoRotateSpeed: s.autoRotateSpeed,
          measureUnit: s.measureUnit,
          pipeLegendOpen: s.pipeLegendOpen,
          clashOverlayEnabled: s.clashOverlayEnabled,
          clashShowSleeves: s.clashShowSleeves,
          clashToleranceMm: s.clashToleranceMm,
        },
        cameraPose: viewportRef.current?.getCameraPose() ?? null,
        annotations: s.annotations,
        measurements: s.measurements,
      };
      // Sync individual pin/measurement stores alongside full snapshot for crash safety
      saveAnnotations(s.annotations);
      saveMeasurements(s.measurements);
      const nextHistory = saveSceneBackup(snapshot, DEFAULT_LAYERS, addToHistory);
      if (reason !== 'beforeunload') {
        setLastBackupAt(nowIso);
        setBackupHistory(nextHistory);
      }
      return snapshot;
    },
    []
  );

  const handleManualBackup = useCallback(() => {
    performSceneBackup('manual', true);
    setBackupJustSaved(true);
    if (backupToastTimerRef.current !== null) {
      window.clearTimeout(backupToastTimerRef.current);
    }
    backupToastTimerRef.current = window.setTimeout(() => {
      setBackupJustSaved(false);
    }, 2200);
  }, [performSceneBackup]);

  const handleRestoreBackup = useCallback((snapshot: SceneBackupSnapshot) => {
    const d = snapshot.display;
    setTheme(d.theme);
    setConcreteMode(d.concreteMode);
    setLayers({ ...DEFAULT_LAYERS, ...d.layers });
    setCompactView(d.compactView);
    setExplode(d.explode);
    setAutoExplodeEnabled(d.autoExplodeEnabled);
    setExplodeSegments(d.explodeSegments);
    setActivePresetId(d.activePresetId);
    setSimPlaying(d.simPlaying);
    setSimSpeed(d.simSpeed);
    setAerationBoost(d.aerationBoost);
    setFlowParticlesEnabled(d.flowParticlesEnabled);
    setAutoRotate(d.autoRotate);
    setAutoRotateSpeed(d.autoRotateSpeed);
    setMeasureUnit(d.measureUnit);
    setPipeLegendOpen(d.pipeLegendOpen);
    setClashOverlayEnabled(d.clashOverlayEnabled);
    setClashShowSleeves(d.clashShowSleeves);
    setClashToleranceMm(d.clashToleranceMm);
    setAnnotations(snapshot.annotations);
    setMeasurements(snapshot.measurements);
    setSelectedId(null);
    setSelectedPinId(null);
    setSelectedMeasureId(null);
    setSelectedClashId(null);
    if (snapshot.cameraPose) {
      viewportRef.current?.setCameraPose(
        snapshot.cameraPose.position,
        snapshot.cameraPose.target,
        false
      );
    }
    setBackupMenuOpen(false);
  }, []);

  // Restore saved 3D camera viewpoint once after WebGL scene initializes
  useEffect(() => {
    const savedPose = initialBackupRef.current?.cameraPose;
    if (!savedPose) return;
    const rafId = window.requestAnimationFrame(() => {
      viewportRef.current?.setCameraPose(savedPose.position, savedPose.target, true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Automatic 5-minute periodic backup to localStorage + emergency snapshot on tab hide/close
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      performSceneBackup('auto-5m', true);
    }, AUTO_BACKUP_INTERVAL_MS);

    const handleBeforeUnload = () => {
      performSceneBackup('beforeunload', false);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        performSceneBackup('beforeunload', false);
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [performSceneBackup]);

  // Clean up background audio & timers on unmount
  useEffect(() => {
    return () => {
      musicEngineRef.current?.dispose();
      musicEngineRef.current = null;
      if (snapshotTimerRef.current !== null) {
        window.clearTimeout(snapshotTimerRef.current);
      }
      if (backupToastTimerRef.current !== null) {
        window.clearTimeout(backupToastTimerRef.current);
      }
    };
  }, []);

  const handleTogglePinPlacement = useCallback(() => {
    setPinPlacementMode((prev) => {
      const next = !prev;
      if (next) {
        setVoicePinOnce(false);
        setMeasureMode(false);
        setMeasureDraftStart(null);
        setSelectedMeasureId(null);
        setPendingDraft(null);
        setSelectedId(null);
        setSelectedPinId(null);
        setAnnotationPanelOpen(false);
        setLayers((l) => (l.annotations ? l : { ...l, annotations: true }));
      } else {
        setVoicePinOnce(false);
      }
      return next;
    });
  }, []);

  const handleStartVoicePinPlacement = useCallback(() => {
    setPinPlacementMode((prev) => {
      if (prev && voicePinOnce) {
        setVoicePinOnce(false);
        return false;
      }
      setVoicePinOnce(true);
      setMeasureMode(false);
      setMeasureDraftStart(null);
      setSelectedMeasureId(null);
      setPendingDraft(null);
      setSelectedId(null);
      setSelectedPinId(null);
      setAnnotationPanelOpen(false);
      setLayers((l) => (l.annotations ? l : { ...l, annotations: true }));
      return true;
    });
  }, [voicePinOnce]);

  const handleToggleAnnotationPanel = useCallback(() => {
    setAnnotationPanelOpen((prev) => {
      const next = !prev;
      if (next) {
        setPinPlacementMode(false);
        setVoicePinOnce(false);
        setMeasureMode(false);
        setMeasureDraftStart(null);
        setSelectedId(null);
        setSelectedMeasureId(null);
        setClashPanelOpen(false);
        setSelectedClashId(null);
        setLayers((l) => (l.annotations ? l : { ...l, annotations: true }));
      } else {
        setPendingDraft(null);
        setSelectedPinId(null);
        setVoicePinOnce(false);
      }
      return next;
    });
  }, []);

  const handleToggleMeasureMode = useCallback(() => {
    setMeasureMode((prev) => {
      const next = !prev;
      if (next) {
        setPinPlacementMode(false);
        setVoicePinOnce(false);
        setPendingDraft(null);
        setSelectedId(null);
        setSelectedPinId(null);
        setAnnotationPanelOpen(false);
        setClashPanelOpen(false);
        setSelectedClashId(null);
        setSelectedMeasureId(null);
        setMeasureDraftStart(null);
        setLayers((l) => (l.measurements ? l : { ...l, measurements: true }));
      } else {
        setMeasureDraftStart(null);
      }
      return next;
    });
  }, []);

  const handleToggleAerationBoost = useCallback(() => {
    setAerationBoost((prev) => {
      const next = !prev;
      if (next) {
        setSimPlaying(true);
      }
      return next;
    });
  }, []);

  const handleToggleAutoExplode = useCallback(() => {
    setAutoExplodeEnabled((prev) => {
      const next = !prev;
      if (next) {
        setAutoExplodeCollapsed(false);
      }
      return next;
    });
  }, []);

  const handleToggleExplodeSegment = useCallback((seg: keyof ExplodeSegments) => {
    setExplodeSegments((prev) => ({ ...prev, [seg]: !prev[seg] }));
  }, []);

  // Global keyboard shortcuts (H = dock, L = labels, N = pin, M = measure, Esc = cancel/close)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        if (e.key === 'Escape') {
          (e.target as HTMLElement).blur();
        }
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'l' || e.key === 'L') {
        setLayers((prev) => ({ ...prev, labels: !prev.labels }));
      } else if (e.key === 'c' || e.key === 'C') {
        setCompactView((prev) => !prev);
      } else if (e.key === 'g' || e.key === 'G') {
        setLayers((prev) => {
          const nextGrating = !prev.trenchGrating;
          return nextGrating
            ? { ...prev, trenchGrating: true }
            : { ...prev, trenchGrating: false, piping: true, waterAndSim: true };
        });
      } else if (e.key === 'n' || e.key === 'N') {
        handleTogglePinPlacement();
      } else if (e.key === 'v' || e.key === 'V') {
        handleStartVoicePinPlacement();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMeasureMode();
      } else if (e.key === 'r' || e.key === 'R') {
        setAutoRotate((prev) => !prev);
      } else if (e.key === 'e' || e.key === 'E') {
        handleToggleAutoExplode();
      } else if (e.key === 'b' || e.key === 'B') {
        handleToggleAerationBoost();
      } else if (e.key === 'Escape') {
        if (exportMenuOpen) setExportMenuOpen(false);
        else if (backupMenuOpen) setBackupMenuOpen(false);
        else if (viewMenuOpen) setViewMenuOpen(false);
        else if (drawerOpen) setDrawerOpen(false);
        else if (measureDraftStart) setMeasureDraftStart(null);
        else if (measureMode) setMeasureMode(false);
        else if (pinPlacementMode) {
          setPinPlacementMode(false);
          setVoicePinOnce(false);
        } else if (pendingDraft) setPendingDraft(null);
        else if (selectedMeasureId) setSelectedMeasureId(null);
        else if (selectedPinId) setSelectedPinId(null);
        else if (annotationPanelOpen) setAnnotationPanelOpen(false);
        else if (clashPanelOpen) {
          setClashPanelOpen(false);
          setSelectedClashId(null);
        } else setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    exportMenuOpen,
    backupMenuOpen,
    viewMenuOpen,
    drawerOpen,
    measureDraftStart,
    measureMode,
    pinPlacementMode,
    pendingDraft,
    selectedMeasureId,
    selectedPinId,
    annotationPanelOpen,
    clashPanelOpen,
    handleTogglePinPlacement,
    handleStartVoicePinPlacement,
    handleToggleMeasureMode,
    handleToggleAerationBoost,
    handleToggleAutoExplode,
  ]);

  const handleSelectPreset = useCallback((presetId: string) => {
    setActivePresetId(presetId);
    setCameraPresetTrigger((prev) => ({ id: presetId, seq: (prev?.seq ?? 0) + 1 }));
    const preset = CAMERA_PRESETS.find((p) => p.id === presetId);
    if (preset?.recommendedConcrete) {
      setConcreteMode(preset.recommendedConcrete);
    }
  }, []);

  const handleToggleLayer = useCallback((key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleSelectEntity = useCallback((id: string | null) => {
    setSelectedId(id);
    setAutoExplodeCollapsed(false);
    if (id !== null) {
      setSelectedPinId(null);
      setPendingDraft(null);
      setAnnotationPanelOpen(false);
      setClashPanelOpen(false);
      setSelectedClashId(null);
      setSelectedMeasureId(null);
    }
  }, []);

  const handleFocusEntity = useCallback((id: string) => {
    setSelectedPinId(null);
    setPendingDraft(null);
    setAnnotationPanelOpen(false);
    setClashPanelOpen(false);
    setSelectedClashId(null);
    setSelectedMeasureId(null);
    setSelectedId(id);
    setAutoExplodeCollapsed(false);
    setFocusTrigger((prev) => ({ id, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handlePlacePinAt = useCallback(
    (position: [number, number, number], zoneLabel: string) => {
      setPinPlacementMode(false);
      setSelectedId(null);
      setSelectedPinId(null);
      setSelectedMeasureId(null);
      setPendingDraft({ position, zoneLabel });
      setLayers((l) => (l.annotations ? l : { ...l, annotations: true }));
    },
    []
  );

  const handleMeasurePickPoint = useCallback(
    (position: [number, number, number], zoneLabel: string) => {
      if (!measureDraftStart) {
        setMeasureDraftStart({ position, zoneLabel });
        return;
      }
      const p1 = measureDraftStart;
      const p2: MeasurementPoint = { position, zoneLabel };
      const metrics = computeMeasurementMetrics(p1.position, p2.position);
      const id = `meas-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setMeasurements((prev) => {
        const nextIndex = prev.reduce((max, item) => Math.max(max, item.index), 0) + 1;
        const created: DistanceMeasurement = {
          id,
          index: nextIndex,
          p1,
          p2,
          ...metrics,
          createdAt: new Date().toISOString(),
        };
        return [...prev, created];
      });
      setMeasureDraftStart(null);
      setMeasureMode(false);
      setSelectedMeasureId(id);
      setLayers((l) => (l.measurements ? l : { ...l, measurements: true }));
    },
    [measureDraftStart]
  );

  const handleFocusMeasurement = useCallback((m: DistanceMeasurement) => {
    setPinPlacementMode(false);
    setMeasureMode(false);
    setMeasureDraftStart(null);
    setPendingDraft(null);
    setSelectedId(null);
    setSelectedPinId(null);
    setSelectedMeasureId(m.id);
    setLayers((l) => (l.measurements ? l : { ...l, measurements: true }));
    setFocusMeasureTrigger((prev) => ({ m, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleSelectMeasurementById = useCallback(
    (id: string) => {
      const found = measurements.find((m) => m.id === id);
      if (found) {
        handleFocusMeasurement(found);
      }
    },
    [measurements, handleFocusMeasurement]
  );

  const handleDeleteMeasurement = useCallback((id: string) => {
    setMeasurements((prev) => prev.filter((m) => m.id !== id));
    setSelectedMeasureId((curr) => (curr === id ? null : curr));
  }, []);

  const handleClearMeasurements = useCallback(() => {
    setMeasurements([]);
    setSelectedMeasureId(null);
    setMeasureDraftStart(null);
  }, []);

  const handleSaveNewAnnotation = useCallback(
    (payload: {
      title: string;
      note: string;
      category: AnnotationCategory;
      author: string;
      position: [number, number, number];
      zoneLabel: string;
    }) => {
      const id = `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setAnnotations((prev) => {
        const nextIndex = prev.reduce((max, a) => Math.max(max, a.index), 0) + 1;
        const created: FieldAnnotation = {
          id,
          index: nextIndex,
          position: payload.position,
          zoneLabel: payload.zoneLabel,
          title: payload.title,
          note: payload.note,
          category: payload.category,
          author: payload.author,
          createdAt: new Date().toISOString(),
          resolved: false,
        };
        return [...prev, created];
      });
      setPendingDraft(null);
      setSelectedPinId(id);
    },
    []
  );

  const handleUpdateAnnotation = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<FieldAnnotation, 'title' | 'note' | 'category' | 'author' | 'zoneLabel' | 'resolved'>
      >
    ) => {
      setAnnotations((prev) =>
        prev.map((a) => (a.id === id ? { ...a, ...patch } : a))
      );
    },
    []
  );

  const handleDeleteAnnotation = useCallback((id: string) => {
    setAnnotations((prev) => prev.filter((a) => a.id !== id));
    setSelectedPinId((curr) => (curr === id ? null : curr));
  }, []);

  const handleFocusPin = useCallback((ann: FieldAnnotation) => {
    setPinPlacementMode(false);
    setMeasureMode(false);
    setMeasureDraftStart(null);
    setSelectedMeasureId(null);
    setPendingDraft(null);
    setSelectedId(null);
    setSelectedPinId(ann.id);
    setAnnotationPanelOpen(true);
    setLayers((l) => (l.annotations ? l : { ...l, annotations: true }));
    setFocusPinTrigger((prev) => ({ ann, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleSelectPinById = useCallback(
    (id: string) => {
      const found = annotations.find((a) => a.id === id);
      if (found) {
        handleFocusPin(found);
      }
    },
    [annotations, handleFocusPin]
  );

  const handleExportAnnotations = useCallback(() => {
    const payload = {
      project: PROJECT_INFO.projectName,
      item: PROJECT_INFO.itemName,
      drawingCode: PROJECT_INFO.drawingCode,
      exportedAt: new Date().toISOString(),
      total: annotations.length,
      annotations,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ghichu-hientruong-${PROJECT_INFO.drawingCode}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [annotations]);

  const handleExportMeasurementsCsv = useCallback(() => {
    const csv = buildMeasurementsCsv(measurements);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `phep-do-kich-thuoc-${PROJECT_INFO.drawingCode}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [measurements]);

  const handleExportMeasurementsJson = useCallback(() => {
    const json = buildMeasurementsJson(measurements, {
      project: PROJECT_INFO.projectName,
      item: PROJECT_INFO.itemName,
      drawingCode: PROJECT_INFO.drawingCode,
    });
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `phep-do-kich-thuoc-${PROJECT_INFO.drawingCode}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [measurements]);

  const handleToggleClashPanel = useCallback(() => {
    setClashPanelOpen((prev) => {
      const next = !prev;
      if (next) {
        setPinPlacementMode(false);
        setMeasureMode(false);
        setSelectedId(null);
        setSelectedPinId(null);
        setSelectedMeasureId(null);
        setAnnotationPanelOpen(false);
        setClashOverlayEnabled(true);
      }
      return next;
    });
  }, []);

  const handleToggleTrenchGrating = useCallback(() => {
    setLayers((prev) => {
      const nextGrating = !prev.trenchGrating;
      return nextGrating
        ? { ...prev, trenchGrating: true }
        : { ...prev, trenchGrating: false, piping: true, waterAndSim: true };
    });
  }, []);

  const handleSelectClash = useCallback(
    (clash: ClashIssue) => {
      setPinPlacementMode(false);
      setMeasureMode(false);
      setSelectedId(null);
      setSelectedPinId(null);
      setSelectedMeasureId(null);
      setAnnotationPanelOpen(false);
      setClashPanelOpen(true);
      setClashOverlayEnabled(true);
      setSelectedClashId(clash.id);
      setExplode(0);
      if (concreteMode === 'solid') {
        setConcreteMode('xray');
      }
      setFocusClashTrigger((prev) => ({ item: clash, seq: (prev?.seq ?? 0) + 1 }));
    },
    [concreteMode]
  );

  const handleSelectSleeve = useCallback(
    (sleeve: ApprovedSleeveItem) => {
      setPinPlacementMode(false);
      setMeasureMode(false);
      setSelectedId(null);
      setSelectedPinId(null);
      setSelectedMeasureId(null);
      setAnnotationPanelOpen(false);
      setClashPanelOpen(true);
      setClashOverlayEnabled(true);
      setSelectedClashId(sleeve.id);
      setExplode(0);
      if (concreteMode === 'solid') {
        setConcreteMode('xray');
      }
      setFocusClashTrigger((prev) => ({ item: sleeve, seq: (prev?.seq ?? 0) + 1 }));
    },
    [concreteMode]
  );

  const handleSelectClashById = useCallback(
    (clashId: string) => {
      const foundClash = clashSummary?.issues.find((c) => c.id === clashId);
      if (foundClash) {
        handleSelectClash(foundClash);
        return;
      }
      const foundSleeve = clashSummary?.approvedSleeves.find((s) => s.id === clashId);
      if (foundSleeve) {
        handleSelectSleeve(foundSleeve);
      }
    },
    [clashSummary, handleSelectClash, handleSelectSleeve]
  );

  const handleExportClashesCsv = useCallback(() => {
    if (!clashSummary) return;
    const csv = buildClashesCsv(clashSummary);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kiem-tra-va-cham-3d-${PROJECT_INFO.drawingCode}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [clashSummary]);

  const handleExportReportHtml = useCallback(() => {
    setExportMenuOpen(false);
    const snapshotDataUrl = viewportRef.current?.captureSnapshot() ?? null;
    const presetLabel =
      CAMERA_PRESETS.find((p) => p.id === activePresetId)?.label ?? 'Góc nhìn hiện tại';
    const html = buildTechnicalReportHtml({
      snapshotDataUrl,
      activePresetLabel: presetLabel,
      concreteMode,
      theme,
      measurements,
      measureUnit,
      annotations,
    });
    downloadHtmlFile(`bao-cao-htxlnt-${PROJECT_INFO.drawingCode}.html`, html);
  }, [activePresetId, concreteMode, theme, measurements, measureUnit, annotations]);

  const handleExportReportPdf = useCallback(async () => {
    if (exportingPdf) return;
    setExportMenuOpen(false);
    setExportingPdf(true);
    try {
      const snapshotDataUrl = viewportRef.current?.captureSnapshot() ?? null;
      const presetLabel =
        CAMERA_PRESETS.find((p) => p.id === activePresetId)?.label ?? 'Góc nhìn hiện tại';
      await exportTechnicalReportPdf({
        snapshotDataUrl,
        activePresetLabel: presetLabel,
        concreteMode,
        theme,
        measurements,
        measureUnit,
        annotations,
      });
    } finally {
      setExportingPdf(false);
    }
  }, [exportingPdf, activePresetId, concreteMode, theme, measurements, measureUnit, annotations]);

  const handleCaptureScreenshot = useCallback(() => {
    const dataUrl = viewportRef.current?.captureSnapshot();
    if (!dataUrl) return;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `chup-man-hinh-${PROJECT_INFO.drawingCode}-${stamp}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setSnapshotSaved(true);
    if (snapshotTimerRef.current !== null) {
      window.clearTimeout(snapshotTimerRef.current);
    }
    snapshotTimerRef.current = window.setTimeout(() => {
      setSnapshotSaved(false);
    }, 1800);
  }, []);

  const ensureMusicEngine = useCallback(() => {
    if (!musicEngineRef.current) {
      musicEngineRef.current = new AmbientMusicEngine();
      musicEngineRef.current.setVolume(musicVolume);
      musicEngineRef.current.setMode(musicMode);
    }
    return musicEngineRef.current;
  }, [musicVolume, musicMode]);

  const handleToggleMusic = useCallback(async () => {
    const engine = ensureMusicEngine();
    if (musicPlaying) {
      engine.stop();
      setMusicPlaying(false);
    } else {
      await engine.start();
      setMusicPlaying(true);
    }
  }, [ensureMusicEngine, musicPlaying]);

  const handleChangeMusicVolume = useCallback((vol: number) => {
    setMusicVolume(vol);
    musicEngineRef.current?.setVolume(vol);
  }, []);

  const handleChangeMusicMode = useCallback(
    async (nextMode: AmbientMusicMode) => {
      setMusicMode(nextMode);
      const engine = ensureMusicEngine();
      engine.setMode(nextMode);
      if (!musicPlaying) {
        await engine.start();
        setMusicPlaying(true);
      }
    },
    [ensureMusicEngine, musicPlaying]
  );

  const handleExport3DHtml = useCallback(async () => {
    if (exporting3D) return;
    setExportMenuOpen(false);
    setExporting3D(true);
    try {
      const glbBytes = await viewportRef.current?.exportGlb();
      if (!glbBytes) return;
      const pose = viewportRef.current?.getCameraPose();
      const fallbackPreset = CAMERA_PRESETS[0];
      const html = buildInteractive3DViewerHtml({
        glbBase64: uint8ArrayToBase64(glbBytes),
        cameraPosition: pose?.position ?? fallbackPreset.position,
        cameraTarget: pose?.target ?? fallbackPreset.target,
        theme,
      });
      downloadHtmlFile(`mo-hinh-3d-htxlnt-${PROJECT_INFO.drawingCode}.html`, html);
    } finally {
      setExporting3D(false);
    }
  }, [exporting3D, theme]);

  const handleResetAll = useCallback(() => {
    setConcreteMode('xray');
    setLayers(DEFAULT_LAYERS);
    setExplode(0);
    setAutoExplodeEnabled(true);
    setExplodeSegments({ tank: true, equipment: true, piping: true });
    setAutoExplodeCollapsed(false);
    setSimPlaying(true);
    setSimSpeed(1.0);
    setAerationBoost(false);
    setFlowParticlesEnabled(true);
    setAutoRotate(false);
    setAutoRotateSpeed(1.0);
    setSelectedId(null);
    setSelectedPinId(null);
    setPendingDraft(null);
    setPinPlacementMode(false);
    setVoicePinOnce(false);
    setAnnotationPanelOpen(false);
    setAnnotationCategoryFilter('all');
    setSyncAnnotationFilterTo3D(false);
    setMeasureMode(false);
    setMeasureDraftStart(null);
    setSelectedMeasureId(null);
    setActivePresetId('overview');
    setCameraPresetTrigger((prev) => ({ id: 'overview', seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const isDark = theme === 'dark-studio';
  const rightPanelOpen =
    selectedId !== null ||
    annotationPanelOpen ||
    pendingDraft !== null ||
    selectedPinId !== null ||
    measureMode ||
    measureDraftStart !== null ||
    selectedMeasureId !== null ||
    clashPanelOpen;

  return (
    <div
      style={
        {
          '--hud-left-top': `${hudOffsets.leftTop}px`,
          '--hud-right-top': `${hudOffsets.rightTop}px`,
          '--hud-top': `${hudOffsets.centerTop}px`,
        } as React.CSSProperties
      }
      className={`relative w-screen h-screen overflow-hidden ${
        isDark ? 'bg-[#0b1220] text-slate-100' : 'bg-[#eef2f6] text-slate-900'
      }`}
    >
      {/* Full-Viewport 3D BIM/P&ID Canvas */}
      <Viewport3D
        ref={viewportRef}
        theme={theme}
        concreteMode={concreteMode}
        layers={layers}
        compactView={compactView}
        explode={explode}
        autoExplodeEnabled={autoExplodeEnabled}
        explodeSegments={explodeSegments}
        autoExplodeCollapsed={autoExplodeCollapsed}
        simPlaying={simPlaying}
        simSpeed={simSpeed}
        aerationBoost={aerationBoost}
        flowParticlesEnabled={flowParticlesEnabled}
        autoRotate={autoRotate}
        autoRotateSpeed={autoRotateSpeed}
        selectedId={selectedId}
        cameraPresetTrigger={cameraPresetTrigger}
        focusTrigger={focusTrigger}
        annotations={visibleAnnotations3D}
        selectedPinId={selectedPinId}
        pinPlacementMode={pinPlacementMode}
        voicePinActive={voicePinOnce}
        autoVoiceOnPin={autoVoiceOnPin}
        onToggleAutoVoiceOnPin={() => setAutoVoiceOnPin((v) => !v)}
        pendingDraft={pendingDraft}
        focusPinTrigger={focusPinTrigger}
        measureMode={measureMode}
        measureDraftStart={measureDraftStart}
        measurements={measurements}
        selectedMeasureId={selectedMeasureId}
        measureUnit={measureUnit}
        focusMeasureTrigger={focusMeasureTrigger}
        rightPanelOpen={rightPanelOpen}
        perfMonitorEnabled={perfMonitorOpen}
        clashes={clashSummary?.issues ?? []}
        approvedSleeves={clashSummary?.approvedSleeves ?? []}
        clashOverlayEnabled={clashOverlayEnabled}
        clashShowSleeves={clashShowSleeves}
        selectedClashId={selectedClashId}
        clashToleranceMm={clashToleranceMm}
        rescanClashSeq={rescanClashSeq}
        focusClashTrigger={focusClashTrigger}
        onClashReport={setClashSummary}
        onSelectClash={handleSelectClashById}
        onPerfStats={setPerfStats}
        onSelectEntity={handleSelectEntity}
        onPlacePinAt={handlePlacePinAt}
        onSelectPin={handleSelectPinById}
        onMeasurePickPoint={handleMeasurePickPoint}
        onSelectMeasurement={handleSelectMeasurementById}
      />

      {/* Single-Row Balanced Engineering Top Header (Zero HUD Overlap) */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-30 flex items-start justify-between gap-3 px-4 py-2.5">
        <div
          ref={leftHeaderRef}
          className={`pointer-events-auto shrink-0 px-3 py-1.5 rounded-lg border shadow-sm ${
            isDark
              ? 'bg-[#0f172a]/94 border-slate-700/90 text-slate-100'
              : 'bg-white/94 border-slate-300/90 text-slate-900'
          }`}
        >
          <h1 className="text-[13px] font-bold tracking-tight leading-tight whitespace-nowrap">
            HTXLNT 52,8 m³/ngày · {PROJECT_INFO.drawingCode}
          </h1>
          <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] leading-tight text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span>06 Nguyễn Thụy, Quảng Ngãi</span>
            <span aria-hidden="true">·</span>
            <span>QCVN 14:2025 Cột A</span>
          </div>
        </div>

        {/* Consolidated Top-Right Utility Bar */}
        <div
          ref={rightHeaderRef}
          className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 min-w-0"
        >
          {/* Display & Audio Consolidated Dropdown */}
          <div ref={viewMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setViewMenuOpen((v) => !v);
                setBackupMenuOpen(false);
                setExportMenuOpen(false);
              }}
              title="Tùy chọn hiển thị 3D (Nhãn bể L, Compact View C, Nắp mương G, Giao diện Sáng/Tối & Nhạc nền)"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMenuOpen || !layers.trenchGrating || !layers.labels
                  ? isDark
                    ? 'bg-sky-950/95 border-sky-500 text-sky-200 hover:border-sky-400'
                    : 'bg-sky-50/95 border-sky-600 text-sky-900 hover:border-sky-700'
                  : isDark
                    ? 'bg-[#0f172a]/94 border-slate-700 text-slate-100 hover:border-sky-400'
                    : 'bg-white/94 border-slate-300 text-slate-800 hover:border-sky-600'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Hiển thị</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {viewMenuOpen && (
              <div
                className={`absolute right-0 mt-1.5 w-72 rounded-lg border shadow-xl overflow-hidden z-40 ${
                  isDark
                    ? 'bg-[#0f172a] border-slate-700 text-slate-100'
                    : 'bg-white border-slate-300 text-slate-900'
                }`}
              >
                <div className="p-2 space-y-1 border-b border-slate-200/80 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleToggleLayer('labels')}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-xs transition-colors cursor-pointer ${
                      isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      {layers.labels ? (
                        <Eye className="w-3.5 h-3.5 text-sky-500" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>Nhãn bể &amp; thiết bị 3D (L)</span>
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        layers.labels
                          ? 'bg-sky-600 text-white'
                          : isDark
                            ? 'bg-slate-800 text-slate-400'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {layers.labels ? 'Bật' : 'Ẩn'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCompactView((v) => !v)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-xs transition-colors cursor-pointer ${
                      isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Type
                        className={`w-3.5 h-3.5 ${
                          compactView ? 'text-emerald-500' : 'text-slate-400'
                        }`}
                      />
                      <span>Compact View (C)</span>
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        compactView
                          ? 'bg-emerald-600 text-white'
                          : isDark
                            ? 'bg-slate-800 text-slate-400'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {compactView ? 'Bật' : 'Tắt'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleTrenchGrating}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-xs transition-colors cursor-pointer ${
                      isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Grid2x2
                        className={`w-3.5 h-3.5 ${
                          !layers.trenchGrating ? 'text-cyan-500' : 'text-slate-400'
                        }`}
                      />
                      <span>Nắp đan mương ống (G)</span>
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        !layers.trenchGrating
                          ? 'bg-cyan-600 text-white'
                          : isDark
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {layers.trenchGrating ? 'Đang đóng' : 'Đã mở'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTheme(isDark ? 'light-bim' : 'dark-studio')}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-xs transition-colors cursor-pointer ${
                      isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      {isDark ? (
                        <Sun className="w-3.5 h-3.5 text-amber-400" />
                      ) : (
                        <Moon className="w-3.5 h-3.5 text-slate-600" />
                      )}
                      <span>Giao diện hiển thị</span>
                    </span>
                    <span
                      className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        isDark ? 'bg-slate-800 text-amber-300' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {isDark ? 'Tối Studio' : 'Sáng BIM'}
                    </span>
                  </button>
                </div>

                {/* Integrated Ambient Audio Section */}
                <div className="p-2.5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold">
                      {musicPlaying ? (
                        <Volume2 className="w-3.5 h-3.5 text-sky-500" />
                      ) : (
                        <Music className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>Âm thanh nền</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleToggleMusic}
                      className={`flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border cursor-pointer shrink-0 ${
                        musicPlaying
                          ? 'bg-sky-600 border-sky-500 text-white'
                          : isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-300'
                            : 'bg-slate-100 border-slate-300 text-slate-700'
                      }`}
                    >
                      {musicPlaying ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                      <span>{musicPlaying ? 'Bật' : 'Tắt'}</span>
                    </button>
                  </div>

                  <div className="mb-2">
                    <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400 mb-1">
                      <span>Âm lượng</span>
                      <span className="font-mono tabular-nums">{Math.round(musicVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(musicVolume * 100)}
                      onChange={(e) => handleChangeMusicVolume(Number(e.target.value) / 100)}
                      className={`tech-slider w-full ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    {AMBIENT_MUSIC_MODES.map((m) => {
                      const active = musicMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleChangeMusicMode(m.id)}
                          className={`px-2 py-1.5 rounded border text-left cursor-pointer transition-colors ${
                            active
                              ? 'bg-sky-600 border-sky-500 text-white'
                              : isDark
                                ? 'bg-slate-800/75 border-slate-700 text-slate-200 hover:border-sky-400'
                                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-sky-500'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold">{m.label}</span>
                            {active && <Check className="w-3 h-3 shrink-0" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Quick Pin + Voice + Annotation Filter */}
          <div
            className={`flex items-center rounded-lg border shadow-sm overflow-hidden transition-colors ${
              pinPlacementMode
                ? voicePinOnce
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-amber-600 border-amber-500 text-white'
                : annotationPanelOpen || selectedPinId !== null
                  ? isDark
                    ? 'bg-sky-950/95 border-sky-500 text-sky-100'
                    : 'bg-sky-50/95 border-sky-600 text-sky-900'
                  : isDark
                    ? 'bg-[#0f172a]/94 border-slate-700 text-slate-100 hover:border-sky-400'
                    : 'bg-white/94 border-slate-300 text-slate-800 hover:border-sky-600'
            }`}
          >
            <button
              type="button"
              onClick={handleTogglePinPlacement}
              title="Cắm ghim ghi chú tại bất kỳ điểm nào trên mô hình 3D (Phím N)"
              className="flex items-center gap-1 pl-2.5 pr-2 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {pinPlacementMode ? (
                <>
                  <X className="w-3.5 h-3.5" />
                  <span>{voicePinOnce ? 'Hủy ghi âm' : 'Hủy ghim'}</span>
                </>
              ) : (
                <>
                  <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>+ Ghim</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleStartVoicePinPlacement}
              title="Cắm ghim bằng giọng nói: bấm điểm 3D và đọc trực tiếp ghi chú (Phím V)"
              className={`flex items-center gap-1 px-1.5 py-1.5 border-l text-xs font-semibold cursor-pointer transition-colors ${
                pinPlacementMode
                  ? voicePinOnce
                    ? 'border-rose-400/70 bg-rose-700 text-white'
                    : 'border-amber-500/70 hover:bg-amber-700'
                  : isDark
                    ? 'border-slate-700 text-rose-400 hover:bg-slate-800 hover:text-rose-300'
                    : 'border-slate-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700'
              }`}
            >
              <Mic className={`w-3.5 h-3.5 ${pinPlacementMode && voicePinOnce ? 'animate-pulse' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleToggleAnnotationPanel}
              title="Mở bảng quản lý & lọc danh sách ghi chú theo phân loại"
              className={`flex items-center gap-1 px-2 py-1.5 border-l text-[11px] font-mono font-semibold tabular-nums cursor-pointer transition-colors ${
                pinPlacementMode
                  ? voicePinOnce
                    ? 'border-rose-400/70 hover:bg-rose-700'
                    : 'border-amber-500/70 hover:bg-amber-700'
                  : isDark
                    ? 'border-slate-700 hover:bg-slate-800'
                    : 'border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Filter className="w-3 h-3 text-sky-600 dark:text-sky-400" />
              <span>{annotations.length}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleMeasureMode}
            title="Đo khoảng cách giữa 2 điểm bất kỳ trên mô hình 3D (Phím M)"
            className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              measureMode
                ? 'bg-teal-600 border-teal-500 text-white hover:bg-teal-700'
                : isDark
                  ? 'bg-[#0f172a]/94 border-slate-700 text-slate-100 hover:border-teal-400'
                  : 'bg-white/94 border-slate-300 text-slate-800 hover:border-teal-600'
            }`}
          >
            {measureMode ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>Hủy đo</span>
              </>
            ) : (
              <>
                <Ruler className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Đo 3D</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleClashPanel}
            title={
              clashSummary
                ? `Kiểm tra va chạm 3D: ${clashSummary.exteriorClashCount} ngoài bể ngầm · ${clashSummary.inTankClashCount} trong bể ngầm · ${clashSummary.approvedSleeveCount} sleeve đã đặt`
                : 'Kiểm tra va chạm tự động giữa đường ống công nghệ & kết cấu bê tông BTCT'
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              clashPanelOpen
                ? (clashSummary?.exteriorClashCount ?? 0) === 0
                  ? 'bg-emerald-600 border-emerald-500 text-white hover:bg-emerald-700'
                  : 'bg-red-600 border-red-500 text-white hover:bg-red-700'
                : (clashSummary?.exteriorClashCount ?? 0) > 0
                  ? isDark
                    ? 'bg-red-950/90 border-red-600/80 text-red-200 hover:border-red-400'
                    : 'bg-red-50/95 border-red-400 text-red-800 hover:border-red-600'
                  : isDark
                    ? 'bg-[#0f172a]/94 border-emerald-700/70 text-emerald-200 hover:border-emerald-400'
                    : 'bg-emerald-50/90 border-emerald-400 text-emerald-900 hover:border-emerald-600'
            }`}
          >
            <ShieldAlert
              className={`w-3.5 h-3.5 ${
                clashPanelOpen
                  ? 'text-white'
                  : (clashSummary?.exteriorClashCount ?? 0) > 0
                    ? 'text-red-500'
                    : 'text-emerald-600 dark:text-emerald-400'
              }`}
            />
            <span>Va chạm</span>
            {clashSummary && (
              <span
                className={`font-mono text-[10px] font-bold px-1.5 py-px rounded tabular-nums ${
                  clashPanelOpen
                    ? 'bg-black/25 text-white'
                    : clashSummary.exteriorClashCount > 0
                      ? 'bg-red-600 text-white'
                      : 'bg-emerald-600 text-white'
                }`}
              >
                {clashSummary.exteriorClashCount}
              </span>
            )}
          </button>

          <div ref={backupMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setBackupMenuOpen((v) => !v);
                setViewMenuOpen(false);
                setExportMenuOpen(false);
              }}
              title="Tự động sao lưu cấu hình 3D, vị trí ghim và phép đo mỗi 5 phút vào localStorage"
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                backupJustSaved
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : isDark
                    ? 'bg-[#0f172a]/94 border-slate-700 text-slate-100 hover:border-emerald-400'
                    : 'bg-white/94 border-slate-300 text-slate-800 hover:border-emerald-600'
              }`}
            >
              {backupJustSaved ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Đã lưu</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Sao lưu</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </>
              )}
            </button>

            {backupMenuOpen && (
              <div
                className={`absolute right-0 mt-1.5 w-80 rounded-lg border shadow-xl overflow-hidden z-40 ${
                  isDark
                    ? 'bg-[#0f172a] border-slate-700 text-slate-100'
                    : 'bg-white border-slate-300 text-slate-900'
                }`}
              >
                <div
                  className={`px-3.5 py-2.5 border-b ${
                    isDark ? 'border-slate-800 bg-slate-900/70' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">Sao lưu tự động 3D (5 phút/lần)</span>
                    <button
                      type="button"
                      onClick={handleManualBackup}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <Save className="w-3 h-3" />
                      <span>Lưu ngay</span>
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {lastBackupAt
                      ? `Bản lưu gần nhất: ${formatBackupTimestamp(lastBackupAt)}`
                      : 'Tự động lưu trạng thái hiển thị, camera, ghim & đo đạc vào trình duyệt.'}
                  </p>
                </div>

                <div className="max-h-60 overflow-y-auto tech-scroll divide-y divide-slate-200/70 dark:divide-slate-800">
                  {backupHistory.length === 0 ? (
                    <div className="px-3.5 py-4 text-center text-[11px] text-slate-500 dark:text-slate-400">
                      Chưa có mốc sao lưu nào. Nhấn <strong>Lưu ngay</strong> hoặc chờ chu kỳ tự động 5 phút.
                    </div>
                  ) : (
                    backupHistory.map((item) => (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2 transition-colors ${
                          isDark ? 'hover:bg-slate-800/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold tabular-nums">
                              {formatBackupTimestamp(item.savedAt)}
                            </span>
                            <span
                              className={`text-[10px] font-medium px-1.5 py-px rounded ${
                                item.reason === 'manual'
                                  ? isDark
                                    ? 'bg-sky-950 text-sky-300'
                                    : 'bg-sky-100 text-sky-800'
                                  : isDark
                                    ? 'bg-emerald-950 text-emerald-300'
                                    : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {item.reason === 'manual' ? 'Thủ công' : 'Tự động 5p'}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {item.annotations.length} ghim · {item.measurements.length} phép đo ·{' '}
                            {item.display.concreteMode.toUpperCase()}
                            {item.display.compactView ? ' · Compact' : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRestoreBackup(item)}
                          title="Khôi phục toàn bộ cấu hình 3D, camera, ghim và phép đo từ mốc này"
                          className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold shrink-0 transition-colors cursor-pointer ${
                            isDark
                              ? 'border-slate-700 text-sky-300 hover:bg-sky-950 hover:border-sky-500'
                              : 'border-slate-300 text-sky-700 hover:bg-sky-50 hover:border-sky-500'
                          }`}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Khôi phục</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setExportMenuOpen((v) => !v);
                setViewMenuOpen(false);
                setBackupMenuOpen(false);
              }}
              disabled={exporting3D || exportingPdf}
              title="Chụp ảnh 3D (.png) hoặc xuất hồ sơ báo cáo kỹ thuật PDF, HTML, mô hình 3D"
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                snapshotSaved
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : isDark
                    ? 'bg-[#0f172a]/94 border-slate-700 text-slate-100 hover:border-sky-400'
                    : 'bg-white/94 border-slate-300 text-slate-800 hover:border-sky-600'
              }`}
            >
              {snapshotSaved ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Đã lưu PNG</span>
                </>
              ) : (
                <>
                  <FileDown className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  <span>
                    {exportingPdf
                      ? 'Đang tạo PDF...'
                      : exporting3D
                        ? 'Đang xuất HTML...'
                        : 'Xuất file'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </>
              )}
            </button>

            {exportMenuOpen && (
              <div
                className={`absolute right-0 mt-1.5 w-80 rounded-lg border shadow-xl overflow-hidden z-40 ${
                  isDark
                    ? 'bg-[#0f172a] border-slate-700 text-slate-100'
                    : 'bg-white border-slate-300 text-slate-900'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    handleCaptureScreenshot();
                  }}
                  className={`w-full flex items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors cursor-pointer border-b ${
                    isDark
                      ? 'border-slate-800 hover:bg-slate-800/80'
                      : 'border-slate-100 hover:bg-slate-50'
                  }`}
                >
                  <Camera className="w-4 h-4 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">Chụp ảnh mô hình 3D (.png)</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Lưu nhanh ảnh chụp khung hình 3D độ phân giải cao hiện tại
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleExportReportPdf}
                  className={`w-full flex items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors cursor-pointer border-b ${
                    isDark
                      ? 'border-slate-800 bg-rose-950/20 hover:bg-rose-950/40'
                      : 'border-slate-100 bg-rose-50/40 hover:bg-rose-50'
                  }`}
                >
                  <FileDown className="w-4 h-4 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Báo cáo kỹ thuật (.pdf)</span>
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-600 text-white">
                        PDF
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Tạo trực tiếp bằng jsPDF gồm thông tin dự án, ảnh chụp 3D &amp; bảng thống kê kết quả đo
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleExportReportHtml}
                  className={`w-full flex items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors cursor-pointer border-b ${
                    isDark
                      ? 'border-slate-800 hover:bg-slate-800/80'
                      : 'border-slate-100 hover:bg-slate-50'
                  }`}
                >
                  <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">Báo cáo kỹ thuật (.html)</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Chạy offline 100%, kèm ảnh 3D, P&amp;ID, QCVN 14, phép đo &amp; ghi chú
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleExport3DHtml}
                  className={`w-full flex items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isDark ? 'hover:bg-slate-800/80' : 'hover:bg-slate-50'
                  }`}
                >
                  <Box className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">Mô hình 3D tương tác (.html)</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      File HTML xoay/zoom 3D độc lập với dữ liệu GLB nhúng sẵn
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            title="Mở sơ đồ P&ID & Bảng chuẩn đầu ra QCVN 14:2025 Cột A"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-600 text-white hover:bg-sky-700 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>P&amp;ID</span>
          </button>
        </div>
      </header>

      {/* Collapsible Floating Pipe Color Legend on Left Viewport Edge */}
      <PipeLegendCard
        theme={theme}
        open={pipeLegendOpen}
        pipingVisible={layers.piping}
        onToggle={() => setPipeLegendOpen((v) => !v)}
        onTogglePiping={() => handleToggleLayer('piping')}
      />

      {/* Contextual Selection Inspector Card (Only visible when a tank/equipment item is selected) */}
      <InspectorCard
        selectedId={selectedId}
        theme={theme}
        autoExplodeEnabled={autoExplodeEnabled}
        explodeSegments={explodeSegments}
        autoExplodeCollapsed={autoExplodeCollapsed}
        onToggleAutoExplode={handleToggleAutoExplode}
        onToggleExplodeSegment={handleToggleExplodeSegment}
        onToggleAutoExplodeCollapsed={() => setAutoExplodeCollapsed((v) => !v)}
        onClose={() => setSelectedId(null)}
        onFocus={handleFocusEntity}
      />

      {/* Contextual Field Annotation Panel (Create, Inspect/Edit, and Filter by Category) */}
      <AnnotationPanel
        open={annotationPanelOpen}
        theme={theme}
        annotations={annotations}
        pendingDraft={pendingDraft}
        selectedAnnotation={selectedAnnotation}
        categoryFilter={annotationCategoryFilter}
        onChangeCategoryFilter={setAnnotationCategoryFilter}
        syncFilterTo3D={syncAnnotationFilterTo3D}
        onToggleSyncFilterTo3D={() => setSyncAnnotationFilterTo3D((v) => !v)}
        autoVoiceOnPin={autoVoiceOnPin}
        onToggleAutoVoiceOnPin={() => setAutoVoiceOnPin((v) => !v)}
        autoStartVoiceOnce={voicePinOnce}
        onConsumeAutoStartVoice={() => setVoicePinOnce(false)}
        onVoiceListeningChange={setVoiceListening}
        onSelectAnnotation={handleFocusPin}
        onStartNewPin={handleTogglePinPlacement}
        onStartNewVoicePin={handleStartVoicePinPlacement}
        onSaveNew={handleSaveNewAnnotation}
        onUpdate={handleUpdateAnnotation}
        onDelete={handleDeleteAnnotation}
        onFocus={handleFocusPin}
        onClose={() => {
          setPendingDraft(null);
          setSelectedPinId(null);
          setAnnotationPanelOpen(false);
          setVoicePinOnce(false);
        }}
      />

      {/* Contextual 3D Distance Measurement Panel */}
      <MeasurePanel
        theme={theme}
        measureMode={measureMode}
        measureDraftStart={measureDraftStart}
        selectedMeasurement={selectedMeasurement}
        measureUnit={measureUnit}
        onChangeUnit={setMeasureUnit}
        onCancelDraftPoint={() => setMeasureDraftStart(null)}
        onStartNewMeasure={() => {
          setSelectedMeasureId(null);
          setMeasureDraftStart(null);
          setMeasureMode(true);
          setLayers((l) => (l.measurements ? l : { ...l, measurements: true }));
        }}
        onFocusMeasurement={handleFocusMeasurement}
        onDeleteMeasurement={handleDeleteMeasurement}
        onClose={() => {
          setMeasureMode(false);
          setMeasureDraftStart(null);
          setSelectedMeasureId(null);
        }}
      />

      {/* Contextual Automatic 3D Clash Detection Inspector Panel */}
      <ClashPanel
        open={clashPanelOpen}
        theme={theme}
        summary={clashSummary}
        selectedClashId={selectedClashId}
        overlayEnabled={clashOverlayEnabled}
        showSleeves3D={clashShowSleeves}
        toleranceMm={clashToleranceMm}
        onToggleOverlay={() => setClashOverlayEnabled((v) => !v)}
        onToggleSleeves3D={() => setClashShowSleeves((v) => !v)}
        onChangeToleranceMm={(mm) => setClashToleranceMm(mm)}
        onRescan={() => setRescanClashSeq((s) => s + 1)}
        onSelectClash={handleSelectClash}
        onSelectSleeve={handleSelectSleeve}
        onExportCsv={handleExportClashesCsv}
        onClose={() => {
          setClashPanelOpen(false);
          setSelectedClashId(null);
        }}
      />

      {/* Unified Collapsible Bottom Control Dock (Zero Center Occlusion) */}
      <BottomControlDock
        theme={theme}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((v) => !v)}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        concreteMode={concreteMode}
        onChangeConcreteMode={setConcreteMode}
        layers={layers}
        onToggleLayer={handleToggleLayer}
        compactView={compactView}
        onToggleCompactView={() => setCompactView((v) => !v)}
        explode={explode}
        onChangeExplode={setExplode}
        autoExplodeEnabled={autoExplodeEnabled}
        explodeSegments={explodeSegments}
        autoExplodeActiveTankCode={autoExplodeActiveTankCode}
        onToggleAutoExplode={handleToggleAutoExplode}
        onToggleExplodeSegment={handleToggleExplodeSegment}
        simPlaying={simPlaying}
        onToggleSimPlaying={() => setSimPlaying((v) => !v)}
        simSpeed={simSpeed}
        onChangeSimSpeed={setSimSpeed}
        aerationBoost={aerationBoost}
        onToggleAerationBoost={handleToggleAerationBoost}
        flowParticlesEnabled={flowParticlesEnabled}
        onToggleFlowParticles={() => setFlowParticlesEnabled((v) => !v)}
        autoRotate={autoRotate}
        onToggleAutoRotate={() => setAutoRotate((v) => !v)}
        autoRotateSpeed={autoRotateSpeed}
        onChangeAutoRotateSpeed={setAutoRotateSpeed}
        onResetAll={handleResetAll}
        annotations={annotations}
        selectedPinId={selectedPinId}
        pinPlacementMode={pinPlacementMode}
        onTogglePinPlacement={handleTogglePinPlacement}
        onOpenAnnotationPanel={() => {
          setPinPlacementMode(false);
          setMeasureMode(false);
          setSelectedId(null);
          setSelectedMeasureId(null);
          setAnnotationPanelOpen(true);
          setLayers((l) => (l.annotations ? l : { ...l, annotations: true }));
        }}
        onSelectPin={handleFocusPin}
        onExportAnnotations={handleExportAnnotations}
        measurements={measurements}
        selectedMeasureId={selectedMeasureId}
        measureMode={measureMode}
        measureUnit={measureUnit}
        onChangeMeasureUnit={setMeasureUnit}
        onToggleMeasureMode={handleToggleMeasureMode}
        onSelectMeasurement={handleFocusMeasurement}
        onClearMeasurements={handleClearMeasurements}
        onExportMeasurementsCsv={handleExportMeasurementsCsv}
        onExportMeasurementsJson={handleExportMeasurementsJson}
        onExportReportHtml={handleExportReportHtml}
        onExportReportPdf={handleExportReportPdf}
        exportingPdf={exportingPdf}
      />

      {/* Interactive P&ID Schematic + QCVN 14 Table + OPEX Modal */}
      <PidAndReportDrawer
        open={drawerOpen}
        theme={theme}
        selectedId={selectedId}
        onClose={() => setDrawerOpen(false)}
        onJumpToEntity={handleFocusEntity}
        onExportReportHtml={handleExportReportHtml}
        onExportReportPdf={handleExportReportPdf}
        exportingPdf={exportingPdf}
      />

      {/* Toggleable Engineering Performance Monitor (Bottom-Left Corner) */}
      <PerformanceMonitor
        theme={theme}
        open={perfMonitorOpen}
        stats={perfStats}
        onToggle={() => setPerfMonitorOpen((v) => !v)}
      />
    </div>
  );
}

