import { ConcreteMode, ThemeMode } from '../data/wwtpData';
import { ExplodeSegments, LayerVisibility } from '../three/WWTPScene';
import { FieldAnnotation } from '../types/annotations';
import { DistanceMeasurement, MeasureUnit } from '../types/measurements';

export const AUTO_BACKUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
export const MAX_BACKUP_HISTORY = 5;

export const BACKUP_LATEST_KEY = 'htxlnt_mmqn1025_autosave_latest_v1';
export const BACKUP_HISTORY_KEY = 'htxlnt_mmqn1025_autosave_history_v1';

export type SceneBackupReason = 'auto-5m' | 'manual' | 'beforeunload';

export interface SceneCameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface SceneDisplayBackup {
  theme: ThemeMode;
  concreteMode: ConcreteMode;
  layers: LayerVisibility;
  compactView: boolean;
  explode: number;
  autoExplodeEnabled: boolean;
  explodeSegments: ExplodeSegments;
  activePresetId: string;
  simPlaying: boolean;
  simSpeed: number;
  aerationBoost: boolean;
  flowParticlesEnabled: boolean;
  autoRotate: boolean;
  autoRotateSpeed: number;
  measureUnit: MeasureUnit;
  pipeLegendOpen: boolean;
  clashOverlayEnabled: boolean;
  clashShowSleeves: boolean;
  clashToleranceMm: number;
}

export interface SceneBackupSnapshot {
  id: string;
  version: 1;
  savedAt: string;
  reason: SceneBackupReason;
  display: SceneDisplayBackup;
  cameraPose: SceneCameraPose | null;
  annotations: FieldAnnotation[];
  measurements: DistanceMeasurement[];
}

function isFiniteTuple3(val: unknown): val is [number, number, number] {
  return (
    Array.isArray(val) &&
    val.length === 3 &&
    val.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

function normalizeSnapshot(
  raw: unknown,
  defaultLayers: LayerVisibility
): SceneBackupSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!obj.display || typeof obj.display !== 'object') return null;

  const d = obj.display as Record<string, unknown>;
  const rawLayers =
    d.layers && typeof d.layers === 'object' ? (d.layers as Partial<LayerVisibility>) : {};
  const layers: LayerVisibility = {
    ...defaultLayers,
    ...rawLayers,
  };

  const rawSegs =
    d.explodeSegments && typeof d.explodeSegments === 'object'
      ? (d.explodeSegments as Partial<ExplodeSegments>)
      : {};
  const explodeSegments: ExplodeSegments = {
    tank: typeof rawSegs.tank === 'boolean' ? rawSegs.tank : true,
    equipment: typeof rawSegs.equipment === 'boolean' ? rawSegs.equipment : true,
    piping: typeof rawSegs.piping === 'boolean' ? rawSegs.piping : true,
  };

  const theme: ThemeMode = d.theme === 'dark-studio' ? 'dark-studio' : 'light-bim';
  const concreteMode: ConcreteMode =
    d.concreteMode === 'solid' || d.concreteMode === 'cutaway' || d.concreteMode === 'xray'
      ? d.concreteMode
      : 'xray';
  const measureUnit: MeasureUnit = d.measureUnit === 'mm' ? 'mm' : 'm';

  let cameraPose: SceneCameraPose | null = null;
  if (obj.cameraPose && typeof obj.cameraPose === 'object') {
    const cp = obj.cameraPose as Record<string, unknown>;
    if (isFiniteTuple3(cp.position) && isFiniteTuple3(cp.target)) {
      cameraPose = {
        position: cp.position,
        target: cp.target,
      };
    }
  }

  const reason: SceneBackupReason =
    obj.reason === 'manual' || obj.reason === 'beforeunload' ? obj.reason : 'auto-5m';

  return {
    id: typeof obj.id === 'string' ? obj.id : `bkp-${Date.now()}`,
    version: 1,
    savedAt: typeof obj.savedAt === 'string' ? obj.savedAt : new Date().toISOString(),
    reason,
    display: {
      theme,
      concreteMode,
      layers,
      compactView: typeof d.compactView === 'boolean' ? d.compactView : true,
      explode:
        typeof d.explode === 'number' && Number.isFinite(d.explode)
          ? Math.max(0, Math.min(1, d.explode))
          : 0,
      autoExplodeEnabled:
        typeof d.autoExplodeEnabled === 'boolean' ? d.autoExplodeEnabled : true,
      explodeSegments,
      activePresetId: typeof d.activePresetId === 'string' ? d.activePresetId : 'overview',
      simPlaying: typeof d.simPlaying === 'boolean' ? d.simPlaying : true,
      simSpeed:
        typeof d.simSpeed === 'number' && Number.isFinite(d.simSpeed) ? d.simSpeed : 1.0,
      aerationBoost: typeof d.aerationBoost === 'boolean' ? d.aerationBoost : false,
      flowParticlesEnabled:
        typeof d.flowParticlesEnabled === 'boolean' ? d.flowParticlesEnabled : true,
      autoRotate: typeof d.autoRotate === 'boolean' ? d.autoRotate : false,
      autoRotateSpeed:
        typeof d.autoRotateSpeed === 'number' && Number.isFinite(d.autoRotateSpeed)
          ? d.autoRotateSpeed
          : 1.0,
      measureUnit,
      pipeLegendOpen: typeof d.pipeLegendOpen === 'boolean' ? d.pipeLegendOpen : true,
      clashOverlayEnabled:
        typeof d.clashOverlayEnabled === 'boolean' ? d.clashOverlayEnabled : true,
      clashShowSleeves:
        typeof d.clashShowSleeves === 'boolean' ? d.clashShowSleeves : false,
      clashToleranceMm:
        typeof d.clashToleranceMm === 'number' && Number.isFinite(d.clashToleranceMm)
          ? d.clashToleranceMm
          : 0,
    },
    cameraPose,
    annotations: Array.isArray(obj.annotations) ? (obj.annotations as FieldAnnotation[]) : [],
    measurements: Array.isArray(obj.measurements)
      ? (obj.measurements as DistanceMeasurement[])
      : [],
  };
}

export function loadLatestSceneBackup(
  defaultLayers: LayerVisibility
): SceneBackupSnapshot | null {
  try {
    const raw = window.localStorage.getItem(BACKUP_LATEST_KEY);
    if (!raw) return null;
    return normalizeSnapshot(JSON.parse(raw), defaultLayers);
  } catch {
    return null;
  }
}

export function loadSceneBackupHistory(
  defaultLayers: LayerVisibility
): SceneBackupSnapshot[] {
  try {
    const raw = window.localStorage.getItem(BACKUP_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeSnapshot(item, defaultLayers))
      .filter((item): item is SceneBackupSnapshot => item !== null)
      .slice(0, MAX_BACKUP_HISTORY);
  } catch {
    return [];
  }
}

export function saveSceneBackup(
  snapshot: SceneBackupSnapshot,
  defaultLayers: LayerVisibility,
  addToHistory = true
): SceneBackupSnapshot[] {
  const existingHistory = loadSceneBackupHistory(defaultLayers);
  const nextHistory = addToHistory
    ? [snapshot, ...existingHistory.filter((item) => item.id !== snapshot.id)].slice(
        0,
        MAX_BACKUP_HISTORY
      )
    : existingHistory;

  try {
    window.localStorage.setItem(BACKUP_LATEST_KEY, JSON.stringify(snapshot));
    if (addToHistory) {
      window.localStorage.setItem(BACKUP_HISTORY_KEY, JSON.stringify(nextHistory));
    }
  } catch {
    // Handle tight localStorage quota by trimming history to latest snapshot only
    try {
      window.localStorage.removeItem(BACKUP_HISTORY_KEY);
      window.localStorage.setItem(BACKUP_LATEST_KEY, JSON.stringify(snapshot));
      return addToHistory ? [snapshot] : [];
    } catch {
      return existingHistory;
    }
  }

  return nextHistory;
}

export function clearSceneBackups(): void {
  try {
    window.localStorage.removeItem(BACKUP_LATEST_KEY);
    window.localStorage.removeItem(BACKUP_HISTORY_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function formatBackupTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    return `${hh}:${mm}:${ss} · ${dd}/${mo}`;
  } catch {
    return iso;
  }
}
