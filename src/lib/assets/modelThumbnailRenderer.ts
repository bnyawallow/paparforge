import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { loadSafeGLTF } from './safeGltfLoader';
import { resolveSafeThumbnailUrl } from './modelUrlSanitizer';
import {
  areOffscreenContextsPaused,
  checkWebGLAvailability,
  registerOffscreenContextReleaser,
} from '../webglSafety';

const CACHE_VERSION = 'v2';
const DB_NAME = 'papar_model_thumbnails_db';
const STORE_NAME = 'thumbnails';
const THUMB_SIZE = 256;

const memoryThumbCache = new Map<string, string>();
const inFlightThumbnails = new Map<string, Promise<string | null>>();

let renderQueue: Promise<void> = Promise.resolve();
let rendererInstance: THREE.WebGLRenderer | null = null;
let sceneInstance: THREE.Scene | null = null;
let cameraInstance: THREE.PerspectiveCamera | null = null;
let offscreenContextLost = false;
let dbPromise: Promise<IDBDatabase | null> | null = null;

function disposeOffscreenStudio(): void {
  if (rendererInstance) {
    try {
      const canvas = rendererInstance.domElement;
      rendererInstance.dispose();
      rendererInstance.forceContextLoss?.();
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    } catch {
      // Ignore disposal errors
    }
  }
  rendererInstance = null;
  sceneInstance = null;
  cameraInstance = null;
}

registerOffscreenContextReleaser(() => {
  disposeOffscreenStudio();
});

function openThumbDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function readIdbThumb(key: string): Promise<string | null> {
  try {
    const db = await openThumbDb();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeIdbThumb(key: string, dataUrl: string): Promise<void> {
  try {
    const db = await openThumbDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(dataUrl, key);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Non-fatal if IndexedDB quota is exceeded
  }
}

function getOffscreenStudio(): {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
} | null {
  if (typeof document === 'undefined' || offscreenContextLost || areOffscreenContextsPaused()) {
    return null;
  }

  if (rendererInstance && sceneInstance && cameraInstance) {
    try {
      const ctx = rendererInstance.getContext();
      if (ctx && !ctx.isContextLost()) {
        return {
          renderer: rendererInstance,
          scene: sceneInstance,
          camera: cameraInstance,
        };
      }
    } catch {
      // Fall through to reset
    }
    disposeOffscreenStudio();
  }

  const avail = checkWebGLAvailability();
  if (!avail.available) {
    return null;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = THUMB_SIZE;
    canvas.height = THUMB_SIZE;

    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        offscreenContextLost = true;
        disposeOffscreenStudio();
        console.warn('[ModelThumbnailRenderer] Offscreen WebGL context lost; pausing 3D thumbnails to protect main viewport.');
      },
      false
    );

    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        offscreenContextLost = false;
      },
      false
    );

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    });
    renderer.setSize(THUMB_SIZE, THUMB_SIZE, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x1e2230, 1.15);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e6, 2.1);
    key.position.set(3.2, 4.6, 3.8);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x93c5fd, 1.25);
    rim.position.set(-3.5, 2.4, -3.2);
    scene.add(rim);

    const fill = new THREE.DirectionalLight(0xffffff, 0.7);
    fill.position.set(0, -2.5, 3.0);
    scene.add(fill);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.02, 500);

    rendererInstance = renderer;
    sceneInstance = scene;
    cameraInstance = camera;

    return { renderer, scene, camera };
  } catch (err) {
    offscreenContextLost = true;
    console.warn('[ModelThumbnailRenderer] Offscreen WebGL context unavailable:', err);
    return null;
  }
}

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();
const _sphere = new THREE.Sphere();

async function renderSnapshotSync(
  modelUrl: string,
  isOriginallyZUp = false
): Promise<string | null> {
  const loaded = await loadSafeGLTF(modelUrl);
  if (!loaded?.scene) return null;

  const studio = getOffscreenStudio();
  if (!studio) return null;

  const { renderer, scene, camera } = studio;
  // Clone without disposing shared cached geometries/materials/textures
  const wrapper = new THREE.Group();
  const orient = new THREE.Group();
  // Studio camera is standard Y-up; if source asset is natively Z-up, rotate -90 deg X so it renders upright
  if (isOriginallyZUp) {
    orient.rotation.x = -Math.PI / 2;
  }
  const clone = loaded.scene.clone(true);
  clone.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry?.morphAttributes) {
      const ma = mesh.geometry.morphAttributes;
      const count = ma.position?.length ?? ma.normal?.length ?? ma.color?.length ?? 0;
      if (count > 0 && (!mesh.morphTargetInfluences || mesh.morphTargetInfluences.length !== count)) {
        mesh.updateMorphTargets();
        if (!mesh.morphTargetInfluences) {
          mesh.morphTargetInfluences = new Array(count).fill(0);
        }
      }
    }
  });
  orient.add(clone);
  wrapper.add(orient);
  scene.add(wrapper);

  try {
    wrapper.updateMatrixWorld(true);
    _box.setFromObject(clone);

    if (_box.isEmpty()) {
      return null;
    }

    _box.getCenter(_center);
    _box.getSize(_size);
    _box.getBoundingSphere(_sphere);

    // Center the model cleanly inside the studio frame
    clone.position.sub(_center);
    wrapper.updateMatrixWorld(true);

    const radius = Math.max(_sphere.radius, 0.12);
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const dist = (radius / Math.sin(fovRad / 2)) * 1.08;

    // Classic elevated 3/4 product showcase angle
    camera.position.set(dist * 0.62, dist * 0.36, dist * 0.72);
    camera.near = Math.max(0.01, dist * 0.02);
    camera.far = dist * 25;
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    if (renderer.getContext().isContextLost()) {
      return null;
    }
    renderer.render(scene, camera);

    const dataUrl = renderer.domElement.toDataURL('image/webp', 0.9);
    if (!dataUrl || dataUrl === 'data:,') {
      return renderer.domElement.toDataURL('image/png');
    }
    return dataUrl;
  } catch (err) {
    console.warn(`[ModelThumbnailRenderer] Snapshot error for ${modelUrl}:`, err);
    return null;
  } finally {
    // Detach only; never dispose cached geometries/materials owned by gltfCache
    scene.remove(wrapper);
  }
}

export function renderModelThumbnail(
  modelUrl: string,
  isOriginallyZUp = false
): Promise<string | null> {
  const cleanUrl = modelUrl.trim();
  if (!cleanUrl || cleanUrl.startsWith('primitive:')) return Promise.resolve(null);

  const cacheKey = `${CACHE_VERSION}:${isOriginallyZUp ? 'z:' : ''}${cleanUrl}`;
  const mem = memoryThumbCache.get(cacheKey);
  if (mem) return Promise.resolve(mem);

  const inFlight = inFlightThumbnails.get(cacheKey);
  if (inFlight) return inFlight;

  const task = (async (): Promise<string | null> => {
    // Skip IndexedDB for ephemeral blob: URLs (they change on every page reload)
    const canPersist = !cleanUrl.startsWith('blob:');
    if (canPersist) {
      const idbHit = await readIdbThumb(cacheKey);
      if (idbHit) {
        memoryThumbCache.set(cacheKey, idbHit);
        return idbHit;
      }
    }

    if (offscreenContextLost) return null;

    return new Promise<string | null>((resolve) => {
      renderQueue = renderQueue.then(async () => {
        const again = memoryThumbCache.get(cacheKey);
        if (again) {
          resolve(again);
          return;
        }
        const rendered = await renderSnapshotSync(cleanUrl, isOriginallyZUp);
        if (rendered) {
          memoryThumbCache.set(cacheKey, rendered);
          if (canPersist) {
            void writeIdbThumb(cacheKey, rendered);
          }
        }
        resolve(rendered);
        // Yield slightly longer so large grids stay responsive without triggering GPU watchdog
        await new Promise((r) => setTimeout(r, 28));
      });
    });
  })().finally(() => {
    inFlightThumbnails.delete(cacheKey);
  });

  inFlightThumbnails.set(cacheKey, task);
  return task;
}

export interface UseModelThumbnailResult {
  src: string | null;
  isLoading: boolean;
  isRendered3D: boolean;
  triggerFallbackRender: () => void;
}

export function useModelThumbnail(
  thumbnailUrl?: string,
  modelUrl?: string,
  options?: { isOriginallyZUp?: boolean; enabled?: boolean }
): UseModelThumbnailResult {
  const isOriginallyZUp = Boolean(options?.isOriginallyZUp);
  const enabled = options?.enabled !== false;

  const sanitizedThumb = thumbnailUrl ? resolveSafeThumbnailUrl(thumbnailUrl) : '';
  const cleanModelUrl = (modelUrl || '').trim();
  const hasUsableRemoteThumb =
    Boolean(sanitizedThumb) &&
    (sanitizedThumb.startsWith('http') ||
      sanitizedThumb.startsWith('data:') ||
      sanitizedThumb.startsWith('blob:') ||
      sanitizedThumb.startsWith('/'));

  const cacheKey = `${CACHE_VERSION}:${isOriginallyZUp ? 'z:' : ''}${cleanModelUrl}`;

  const [forceRender3D, setForceRender3D] = useState(false);
  const [renderedSrc, setRenderedSrc] = useState<string | null>(() => {
    if (!cleanModelUrl) return null;
    return memoryThumbCache.get(cacheKey) || null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(
    () => !hasUsableRemoteThumb && Boolean(cleanModelUrl) && !renderedSrc && enabled
  );

  useEffect(() => {
    setForceRender3D(false);
    setRenderedSrc(cleanModelUrl ? memoryThumbCache.get(cacheKey) || null : null);
  }, [sanitizedThumb, cleanModelUrl, cacheKey]);

  useEffect(() => {
    const shouldRender = enabled && Boolean(cleanModelUrl) && (!hasUsableRemoteThumb || forceRender3D);
    if (!shouldRender) {
      if (!enabled && !hasUsableRemoteThumb && cleanModelUrl) {
        setIsLoading(false);
      } else {
        setIsLoading(false);
      }
      return;
    }

    const cached = memoryThumbCache.get(cacheKey);
    if (cached) {
      setRenderedSrc(cached);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    renderModelThumbnail(cleanModelUrl, isOriginallyZUp).then((dataUrl) => {
      if (cancelled) return;
      setRenderedSrc(dataUrl);
      setIsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [cleanModelUrl, cacheKey, isOriginallyZUp, hasUsableRemoteThumb, forceRender3D, enabled]);

  const usingRemote = hasUsableRemoteThumb && !forceRender3D;
  const src = usingRemote ? sanitizedThumb : renderedSrc;

  return {
    src,
    isLoading,
    isRendered3D: !usingRemote && Boolean(renderedSrc),
    triggerFallbackRender: () => {
      if (cleanModelUrl && !forceRender3D) {
        setForceRender3D(true);
      }
    },
  };
}

