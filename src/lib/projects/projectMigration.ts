export const PROJECT_SCHEMA_VERSION = 2;

export const MINDAR_DEFAULT_FILTER_MIN_CF = 0.0001;
export const MINDAR_DEFAULT_FILTER_BETA = 0.001;
export const MINDAR_DEFAULT_MISS_TOLERANCE = 5;

const MIN_FILTER_CF = 0.00001;
const MAX_FILTER_CF = 1;
const MIN_FILTER_BETA = 0.0001;
const MAX_FILTER_BETA = 10;
const MIN_MISS_TOLERANCE = 0;
const MAX_MISS_TOLERANCE = 60;

export type TrackingMode = 'image' | 'face' | 'surface' | 'world';

export interface MigrationResult {
  data: Record<string, any>;
  changed: boolean;
  changes: string[];
  schemaVersion: number;
}

function sanitizeFinitePositive(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' ? val : parseFloat(String(val));
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeFiniteInt(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' ? val : parseInt(String(val), 10);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function isValidTrackingMode(mode: unknown): mode is TrackingMode {
  return mode === 'image' || mode === 'face' || mode === 'surface' || mode === 'world';
}

function migrateObjectsMap(
  rawObjects: Record<string, any>,
  sceneTrackingMode: TrackingMode,
  changesSet: Set<string>
): { objects: Record<string, any>; changed: boolean } {
  let changed = false;
  const nextObjects: Record<string, any> = {};

  for (const [id, obj] of Object.entries(rawObjects || {})) {
    if (!obj || typeof obj !== 'object') {
      continue;
    }

    const nextObj: Record<string, any> = { ...obj };
    const nextProps: Record<string, any> =
      obj.properties && typeof obj.properties === 'object' ? { ...obj.properties } : {};
    let objChanged = !obj.properties || typeof obj.properties !== 'object';

    if (obj.type === 'imageTarget') {
      const targetType: TrackingMode = isValidTrackingMode(nextProps.targetType)
        ? nextProps.targetType
        : sceneTrackingMode;

      if (nextProps.targetType !== targetType) {
        nextProps.targetType = targetType;
        objChanged = true;
        changesSet.add('target-type');
      }

      const nextMinCF = sanitizeFinitePositive(
        nextProps.filterMinCF,
        MINDAR_DEFAULT_FILTER_MIN_CF,
        MIN_FILTER_CF,
        MAX_FILTER_CF
      );
      if (nextProps.filterMinCF !== nextMinCF) {
        nextProps.filterMinCF = nextMinCF;
        objChanged = true;
        changesSet.add('mindar-filters');
      }

      const nextBeta = sanitizeFinitePositive(
        nextProps.filterBeta,
        MINDAR_DEFAULT_FILTER_BETA,
        MIN_FILTER_BETA,
        MAX_FILTER_BETA
      );
      if (nextProps.filterBeta !== nextBeta) {
        nextProps.filterBeta = nextBeta;
        objChanged = true;
        changesSet.add('mindar-filters');
      }

      const nextMiss = sanitizeFiniteInt(
        nextProps.missTolerance,
        MINDAR_DEFAULT_MISS_TOLERANCE,
        MIN_MISS_TOLERANCE,
        MAX_MISS_TOLERANCE
      );
      if (nextProps.missTolerance !== nextMiss) {
        nextProps.missTolerance = nextMiss;
        objChanged = true;
        changesSet.add('mindar-filters');
      }

      const nextWidth = sanitizeFinitePositive(nextProps.physicalWidth, 0.1, 0.01, 20);
      if (
        nextProps.physicalWidth === undefined ||
        nextProps.physicalWidth === null ||
        !Number.isFinite(Number(nextProps.physicalWidth)) ||
        Number(nextProps.physicalWidth) <= 0
      ) {
        nextProps.physicalWidth = nextWidth;
        objChanged = true;
        changesSet.add('target-scale');
      }

      if (nextObj.locked !== true) {
        nextObj.locked = true;
        objChanged = true;
      }
    }

    // Remove obsolete WebAR.rocks keys if present on legacy face targets
    if ('webarRocksConfig' in nextProps) {
      delete nextProps.webarRocksConfig;
      objChanged = true;
      changesSet.add('face-tracker-cleanup');
    }
    if ('useWebARRocksFace' in nextProps) {
      delete nextProps.useWebARRocksFace;
      objChanged = true;
      changesSet.add('face-tracker-cleanup');
    }

    if (objChanged) {
      nextObj.properties = nextProps;
      changed = true;
    }

    nextObjects[id] = nextObj;
  }

  return { objects: nextObjects, changed };
}

/**
 * Pure, idempotent migration engine that upgrades legacy project payloads
 * (server SQLite rows, browser localStorage entries, or imported .json files)
 * to PROJECT_SCHEMA_VERSION without overwriting user-authored values.
 */
export function migrateProjectData(rawInput: any, fallbackName?: string): MigrationResult {
  const changesSet = new Set<string>();
  const source: Record<string, any> =
    rawInput && typeof rawInput === 'object' ? { ...rawInput } : {};

  let changed = source.schemaVersion !== PROJECT_SCHEMA_VERSION;

  const rawSettings: Record<string, any> =
    source.settings && typeof source.settings === 'object' ? { ...source.settings } : {};

  // Infer tracking mode across legacy locations
  const rawBaseObjects: Record<string, any> =
    source.objects && typeof source.objects === 'object' ? source.objects : {};
  const firstTarget = Object.values(rawBaseObjects).find((o: any) => o?.type === 'imageTarget') as
    | Record<string, any>
    | undefined;

  const rawScenes: Record<string, any> | null =
    source.scenes && typeof source.scenes === 'object' && Object.keys(source.scenes).length > 0
      ? source.scenes
      : null;

  const activeSceneCandidate =
    rawScenes && source.activeSceneId && rawScenes[source.activeSceneId]
      ? rawScenes[source.activeSceneId]
      : rawScenes
        ? rawScenes[Object.keys(rawScenes)[0]]
        : null;

  const inferredTrackingMode: TrackingMode = isValidTrackingMode(rawSettings.trackingMode)
    ? rawSettings.trackingMode
    : isValidTrackingMode(activeSceneCandidate?.targetType)
      ? activeSceneCandidate.targetType
      : isValidTrackingMode(source.targetType)
        ? source.targetType
        : isValidTrackingMode(firstTarget?.properties?.targetType)
          ? firstTarget.properties.targetType
          : 'image';

  // Ensure settings defaults (only backfill missing/invalid values)
  const ensureSetting = (key: string, value: any, tag: string) => {
    if (rawSettings[key] === undefined || rawSettings[key] === null) {
      rawSettings[key] = value;
      changed = true;
      changesSet.add(tag);
    }
  };

  if (!rawSettings.projectName || typeof rawSettings.projectName !== 'string') {
    rawSettings.projectName = fallbackName || source.name || 'Untitled Project';
    changed = true;
    changesSet.add('metadata');
  }
  ensureSetting('trackingMode', inferredTrackingMode, 'tracking-mode');

  const imageTargetCount = Object.values(rawBaseObjects).filter(
    (o: any) => o?.type === 'imageTarget'
  ).length;
  ensureSetting('targetMode', imageTargetCount > 1 ? 'multi' : 'single', 'target-mode');

  // Depth sensing & AR scanner defaults
  ensureSetting('depthSensingEnabled', true, 'depth-sensing');
  ensureSetting('showTrackerTextureInApp', true, 'image-display');
  ensureSetting('showTargetTextureOverlay3D', false, 'image-display');

  // Face AR defaults (MediaPipe alignment, recalibrated fit scale & full-head depth occluder)
  ensureSetting('faceAnchor', 'head', 'face-defaults');
  ensureSetting('faceFitScale', 1.0, 'face-defaults');
  ensureSetting('faceOccluderType', 'sparkarRealistic', 'face-defaults');
  ensureSetting('showFaceOccluder', true, 'face-defaults');

  // Remove any unintended default Sugar Skull mask assignment from legacy/saved projects
  const maskIdStr = typeof rawSettings.faceMaskId === 'string' ? rawSettings.faceMaskId : '';
  const maskNameStr = typeof rawSettings.faceMaskName === 'string' ? rawSettings.faceMaskName : '';
  const maskUrlStr = typeof rawSettings.faceMaskTextureUrl === 'string' ? rawSettings.faceMaskTextureUrl : '';
  if (
    maskIdStr === 'm-sugar-skull' ||
    /sugar[\s_-]*skull|calavera|day[\s_-]*of[\s_-]*dead/i.test(`${maskIdStr} ${maskNameStr} ${maskUrlStr}`)
  ) {
    rawSettings.faceMaskId = '';
    rawSettings.faceMaskName = '';
    rawSettings.faceMaskTextureUrl = '';
    changed = true;
    changesSet.add('face-mask-cleanup');
  }

  if (rawSettings.faceTrackerEngine === 'webar-rocks') {
    delete rawSettings.faceTrackerEngine;
    changed = true;
    changesSet.add('face-tracker-cleanup');
  }
  if ('webarRocksConfig' in rawSettings) {
    delete rawSettings.webarRocksConfig;
    changed = true;
    changesSet.add('face-tracker-cleanup');
  }
  if ('useWebARRocksFace' in rawSettings) {
    delete rawSettings.useWebARRocksFace;
    changed = true;
    changesSet.add('face-tracker-cleanup');
  }

  // Surface AR defaults
  ensureSetting('surfaceOrientation', 'horizontal', 'surface-defaults');
  ensureSetting('surfacePlacementMethod', 'tap', 'surface-defaults');
  ensureSetting('surfaceReticleStyle', 'modern_ring', 'surface-defaults');
  ensureSetting('surfaceShowGrid', true, 'surface-defaults');
  ensureSetting('surfaceGridSize', 2, 'surface-defaults');

  // Studio environment, backdrop, fog, ground & lighting defaults
  ensureSetting(
    'sceneBackgroundMode',
    rawSettings.hdrBackgroundEnabled ? 'hdri' : 'gradient',
    'studio-environment'
  );
  ensureSetting('sceneFogEnabled', true, 'studio-environment');
  ensureSetting('sceneFogDensity', 0.012, 'studio-environment');
  ensureSetting('sceneGroundStyle', 'studio', 'studio-environment');
  ensureSetting('sceneGridVisible', true, 'studio-environment');
  ensureSetting('sceneGridOpacity', 0.85, 'studio-environment');
  ensureSetting('sceneContactShadowsEnabled', true, 'studio-environment');
  ensureSetting('sceneContactShadowsOpacity', 0.42, 'studio-environment');
  ensureSetting('lightingPreset', 'studio', 'studio-lighting');
  ensureSetting('hdrEnvironmentEnabled', true, 'studio-lighting');
  ensureSetting('hdrPreset', 'studio', 'studio-lighting');
  ensureSetting('hdrEnvironmentIntensity', 0.85, 'studio-lighting');
  ensureSetting('sceneCameraFov', 50, 'studio-camera');
  ensureSetting('sceneExposure', 1.05, 'studio-camera');
  ensureSetting('shadowsEnabled', true, 'studio-lighting');
  ensureSetting('shadowResolution', 1024, 'studio-lighting');
  ensureSetting('shadowSoftness', 3, 'studio-lighting');

  // Migrate scenes map
  let nextScenes: Record<string, any> = {};
  let nextActiveSceneId: string =
    typeof source.activeSceneId === 'string' && source.activeSceneId
      ? source.activeSceneId
      : 'default';

  if (rawScenes) {
    for (const [sceneId, sceneVal] of Object.entries(rawScenes)) {
      if (!sceneVal || typeof sceneVal !== 'object') continue;
      const sceneMode: TrackingMode = isValidTrackingMode(sceneVal.targetType)
        ? sceneVal.targetType
        : inferredTrackingMode;
      const migratedSceneObjs = migrateObjectsMap(sceneVal.objects || {}, sceneMode, changesSet);
      const nextRootObjects = Array.isArray(sceneVal.rootObjects)
        ? sceneVal.rootObjects.filter((id: string) => Boolean(migratedSceneObjs.objects[id]))
        : Object.keys(migratedSceneObjs.objects).filter(
            (id) => !migratedSceneObjs.objects[id]?.parentId
          );

      const sceneNeedsMeta =
        sceneVal.targetType !== sceneMode ||
        !sceneVal.id ||
        !sceneVal.name ||
        !Array.isArray(sceneVal.rootObjects) ||
        nextRootObjects.length !== (sceneVal.rootObjects?.length ?? 0);

      if (migratedSceneObjs.changed || sceneNeedsMeta) {
        changed = true;
      }

      nextScenes[sceneId] = {
        ...sceneVal,
        id: sceneVal.id || sceneId,
        name: sceneVal.name || 'Main Scene',
        targetType: sceneMode,
        objects: migratedSceneObjs.objects,
        rootObjects: nextRootObjects,
      };
    }
  } else {
    const migratedRootObjs = migrateObjectsMap(rawBaseObjects, inferredTrackingMode, changesSet);
    const nextRootObjects = Array.isArray(source.rootObjects)
      ? source.rootObjects.filter((id: string) => Boolean(migratedRootObjs.objects[id]))
      : Object.keys(migratedRootObjs.objects).filter(
          (id) => !migratedRootObjs.objects[id]?.parentId
        );

    nextActiveSceneId = 'default';
    nextScenes = {
      default: {
        id: 'default',
        name: 'Main Scene',
        targetType: inferredTrackingMode,
        objects: migratedRootObjs.objects,
        rootObjects: nextRootObjects,
      },
    };
    changed = true;
    changesSet.add('multi-scene');
  }

  if (!nextScenes[nextActiveSceneId]) {
    const firstSceneKey = Object.keys(nextScenes)[0];
    if (firstSceneKey) {
      nextActiveSceneId = firstSceneKey;
      changed = true;
      changesSet.add('multi-scene');
    } else {
      nextActiveSceneId = 'default';
      nextScenes.default = {
        id: 'default',
        name: 'Main Scene',
        targetType: inferredTrackingMode,
        objects: {},
        rootObjects: [],
      };
      changed = true;
      changesSet.add('multi-scene');
    }
  }

  const activeScene = nextScenes[nextActiveSceneId];
  const nextAssets = Array.isArray(source.assets) ? source.assets : [];
  if (!Array.isArray(source.assets)) {
    changed = true;
    changesSet.add('assets');
  }

  const migratedData: Record<string, any> = {
    ...source,
    name: source.name || rawSettings.projectName,
    objects: activeScene.objects,
    rootObjects: activeScene.rootObjects,
    scenes: nextScenes,
    activeSceneId: nextActiveSceneId,
    settings: rawSettings,
    assets: nextAssets,
    schemaVersion: PROJECT_SCHEMA_VERSION,
  };

  if (changed) {
    migratedData.migratedAt = new Date().toISOString();
  }

  return {
    data: migratedData,
    changed,
    changes: Array.from(changesSet),
    schemaVersion: PROJECT_SCHEMA_VERSION,
  };
}
