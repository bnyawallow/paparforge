import { STUDIO_HEAD_WIDTH_METERS } from '../face/faceLandmarks';
import type { SceneObject, ProjectSettings, SelectionMetrics } from '../../types';

export type ResolvedTrackingMode = 'image' | 'face' | 'surface' | 'world';

/**
 * Confirmed target-relative default proportions per tracking mode:
 * - Image Target: 40% of active image target width
 * - Face Tracking: 85% of studio head width
 * - Surface Tracking: 0.5 m max dimension
 * - World Tracking: 1.0 m max dimension
 */
export const DEFAULT_TARGET_SPAWN_CONFIG: Record<
  ResolvedTrackingMode,
  { ratio: number; fallbackMeters: number; label: string }
> = {
  image: { ratio: 0.4, fallbackMeters: 0.1, label: 'image target' },
  face: { ratio: 0.85, fallbackMeters: STUDIO_HEAD_WIDTH_METERS, label: 'head' },
  surface: { ratio: 0.5, fallbackMeters: 1.0, label: 'surface' },
  world: { ratio: 1.0, fallbackMeters: 1.0, label: 'world' },
};

/**
 * Resolves the locked tracking mode for the active scene without guessing.
 */
export function getActiveTrackingMode(
  settings?: Partial<ProjectSettings>,
  objects?: Record<string, SceneObject>
): ResolvedTrackingMode {
  const mode = settings?.trackingMode;
  if (mode === 'face' || mode === 'surface' || mode === 'world' || mode === 'image') {
    return mode;
  }
  if (objects) {
    const targetObj = Object.values(objects).find((o) => o.type === 'imageTarget');
    const tType = targetObj?.properties?.targetType;
    if (tType === 'face' || tType === 'surface' || tType === 'world' || tType === 'image') {
      return tType;
    }
  }
  return 'image';
}

export interface ReferenceTargetMetrics {
  mode: ResolvedTrackingMode;
  referenceLabel: string;
  /** Physical width/baseline of the tracking reference in meters */
  referenceMeters: number;
  /** Scene-unit equivalent of the tracking reference (matches Viewport.tsx units) */
  referenceSceneSize: number;
  /** Ideal spawn max dimension in scene units */
  targetSpawnSceneSize: number;
  /** Ideal spawn max dimension in real meters */
  targetSpawnMeters: number;
  /** Spawn ratio relative to reference (e.g. 0.4 for Image 40%, 0.85 for Face 85%) */
  spawnRatio: number;
}

/**
 * Maps the active scene's tracking reference into both meters and viewport scene units.
 * Single source of truth for spawning, Fit to Target, and live status-bar percentages.
 */
export function getReferenceTargetMetrics(
  settings?: Partial<ProjectSettings>,
  objects?: Record<string, SceneObject>
): ReferenceTargetMetrics {
  const mode = getActiveTrackingMode(settings, objects);
  const cfg = DEFAULT_TARGET_SPAWN_CONFIG[mode];
  const targetObj = objects
    ? Object.values(objects).find((o) => o.type === 'imageTarget')
    : undefined;

  if (mode === 'image') {
    const rawW = Number(targetObj?.properties?.physicalWidth);
    const hasValidWidth = Number.isFinite(rawW) && rawW > 0;
    const referenceMeters = hasValidWidth ? (rawW <= 10 ? rawW : rawW / 100) : cfg.fallbackMeters;
    // Viewport image target maps small physical meters (<= 1m) to 50x scene units
    // so a 0.1m flyer renders at a crisp 5.0 scene units for comfortable editing.
    const referenceSceneSize = hasValidWidth
      ? rawW <= 1
        ? rawW * 50
        : rawW
      : 5.0;
    const targetSpawnSceneSize = referenceSceneSize * cfg.ratio;
    const targetSpawnMeters = referenceMeters * cfg.ratio;
    return {
      mode,
      referenceLabel: cfg.label,
      referenceMeters,
      referenceSceneSize,
      targetSpawnSceneSize,
      targetSpawnMeters,
      spawnRatio: cfg.ratio,
    };
  }

  if (mode === 'face') {
    const referenceMeters = STUDIO_HEAD_WIDTH_METERS;
    const referenceSceneSize = STUDIO_HEAD_WIDTH_METERS;
    return {
      mode,
      referenceLabel: cfg.label,
      referenceMeters,
      referenceSceneSize,
      targetSpawnSceneSize: referenceSceneSize * cfg.ratio,
      targetSpawnMeters: referenceMeters * cfg.ratio,
      spawnRatio: cfg.ratio,
    };
  }

  if (mode === 'surface') {
    // 1 scene unit === 1 meter in Surface AR studio; default spawn is 0.5 m.
    return {
      mode,
      referenceLabel: cfg.label,
      referenceMeters: 1.0,
      referenceSceneSize: 1.0,
      targetSpawnSceneSize: 0.5,
      targetSpawnMeters: 0.5,
      spawnRatio: 0.5,
    };
  }

  // World tracking: 1 scene unit === 1 meter; default spawn is 1.0 m.
  return {
    mode,
    referenceLabel: cfg.label,
    referenceMeters: 1.0,
    referenceSceneSize: 1.0,
    targetSpawnSceneSize: 1.0,
    targetSpawnMeters: 1.0,
    spawnRatio: 1.0,
  };
}

/**
 * Computes the single normalization multiplier for a loaded GLB's local bounding box.
 * Ensures every model spawns cleanly at the confirmed target-relative default size.
 */
export function computeNormalizedModelScale(
  maxLocalDim: number,
  settings?: Partial<ProjectSettings>,
  objects?: Record<string, SceneObject>,
  faceRatioOverride?: number
): number {
  if (!Number.isFinite(maxLocalDim) || maxLocalDim <= 1e-6) return 1;
  const metrics = getReferenceTargetMetrics(settings, objects);
  const desiredSceneSize =
    metrics.mode === 'face' && typeof faceRatioOverride === 'number' && faceRatioOverride > 0
      ? metrics.referenceSceneSize * faceRatioOverride
      : metrics.targetSpawnSceneSize;
  const factor = desiredSceneSize / maxLocalDim;
  return Number.isFinite(factor) && factor > 0 ? factor : 1;
}

/**
 * Converts a bounding-box size in scene units into real meters and target coverage percent.
 */
export function computeSelectionMetrics(
  objectId: string,
  sizeSceneUnits: { x: number; y: number; z: number },
  settings?: Partial<ProjectSettings>,
  objects?: Record<string, SceneObject>
): SelectionMetrics {
  const metrics = getReferenceTargetMetrics(settings, objects);
  const sceneToMeters =
    metrics.referenceSceneSize > 1e-6
      ? metrics.referenceMeters / metrics.referenceSceneSize
      : 1;

  const width = Math.max(0, sizeSceneUnits.x * sceneToMeters);
  const height = Math.max(0, sizeSceneUnits.y * sceneToMeters);
  const depth = Math.max(0, sizeSceneUnits.z * sceneToMeters);
  const maxDimMeters = Math.max(width, height, depth);
  const maxDimScene = Math.max(sizeSceneUnits.x, sizeSceneUnits.y, sizeSceneUnits.z);

  const coveragePercent =
    metrics.referenceSceneSize > 1e-6
      ? (maxDimScene / metrics.referenceSceneSize) * 100
      : 0;

  return {
    objectId,
    width: Number(width.toFixed(3)),
    height: Number(height.toFixed(3)),
    depth: Number(depth.toFixed(3)),
    maxDim: Number(maxDimMeters.toFixed(3)),
    coveragePercent: Math.round(coveragePercent),
    referenceLabel: metrics.referenceLabel,
    mode: metrics.mode,
  };
}

/**
 * Computes the uniform scale factor multiplier needed to resize an existing object
 * from its current world max dimension (in scene units) to the active tracking target's ideal size.
 */
export function computeFitToTargetMultiplier(
  currentMaxDimScene: number,
  settings?: Partial<ProjectSettings>,
  objects?: Record<string, SceneObject>
): number | null {
  if (!Number.isFinite(currentMaxDimScene) || currentMaxDimScene <= 1e-6) return null;
  const metrics = getReferenceTargetMetrics(settings, objects);
  const ratio = metrics.targetSpawnSceneSize / currentMaxDimScene;
  if (!Number.isFinite(ratio) || ratio <= 0) return null;
  return ratio;
}
