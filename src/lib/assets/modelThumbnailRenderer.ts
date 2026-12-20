import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadSafeGLTF } from './safeGltfLoader';
import { resolveSafeThumbnailUrl } from './modelUrlSanitizer';

const CACHE_VERSION = 'v1';
const DB_NAME = 'papar_model_thumbnails_db';
const STORE_NAME = 'thumbnails';
const THUMB_SIZE = 256;

const memoryThumbCache = new Map<string, string>();
const inFlightThumbnails = new Map<string, Promise<string | null>>();

let renderQueue: Promise<void> = Promise.resolve();
let rendererInstance: THREE.WebGLRenderer | null = null;
let sceneInstance: THREE.Scene | null = null;
let cameraInstance: THREE.PerspectiveCamera | null = null;
let dbPromise: Promise<IDBDatabase | null> | null = null;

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
  if (typeof document === 'undefined') return null;
  if (rendererInstance && sceneInstance && cameraInstance) {
    return {
      renderer: rendererInstance,
      scene: sceneInstance,
      camera: cameraInstance,
    };
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = THUMB_SIZE;
    canvas.height = THUMB_SIZE;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(THUMB_SIZE, THUMB_SIZE, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x1e2230, 0.85);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e6, 2.0);
    key.position.set(3.2, 4.6, 3.8);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x93c5fd, 1.15);
    rim.position.set(-3.5, 2.4, -3.2);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.02, 500);

    rendererInstance = renderer;
    sceneInstance = scene;
    cameraInstance = camera;

    return { renderer, scene, camera };
  } catch (err) {
    console.warn('[ModelThumbnailRenderer] Offscreen WebGL context unavailable:', err);
    return null;
  }
}

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();
const _sphere = new THREE.Sphere();

async function renderSnapshotSync(modelUrl: string): Promise<string | null> {
  const loaded = await loadSafeGLTF(modelUrl);
  if (!loaded?.scene) return null;

  const studio = getOffscreenStudio();
  if (!studio) return null;

  const { renderer, scene, camera } = studio;
  // Clone without disposing shared cached geometries/materials/textures
  const wrapper = new THREE.Group();
  const clone = loaded.scene.clone(true);
  wrapper.add(clone);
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

export function renderModelThumbnail(modelUrl: string): Promise<string | null> {
  const cleanUrl = modelUrl.trim();
  if (!cleanUrl || cleanUrl.startsWith('primitive:')) return Promise.resolve(null);

  const cacheKey = `${CACHE_VERSION}:${cleanUrl}`;
  const mem = memoryThumbCache.get(cacheKey);
  if (mem) return Promise.resolve(mem);

  const inFlight = inFlightThumbnails.get(cacheKey);
  if (inFlight) return inFlight;

  const task = (async (): Promise<string | null> => {
    const idbHit = await readIdbThumb(cacheKey);
    if (idbHit) {
      memoryThumbCache.set(cacheKey, idbHit);
      return idbHit;
    }

    return new Promise<string | null>((resolve) => {
      renderQueue = renderQueue.then(async () => {
        const again = memoryThumbCache.get(cacheKey);
        if (again) {
          resolve(again);
          return;
        }
        const rendered = await renderSnapshotSync(cleanUrl);
        if (rendered) {
          memoryThumbCache.set(cacheKey, rendered);
          void writeIdbThumb(cacheKey, rendered);
        }
        resolve(rendered);
        // Yield a tick so large grids remain responsive
        await new Promise((r) => setTimeout(r, 4));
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
  modelUrl?: string
): UseModelThumbnailResult {
  const sanitizedThumb = thumbnailUrl ? resolveSafeThumbnailUrl(thumbnailUrl) : '';
  const cleanModelUrl = (modelUrl || '').trim();
  const hasUsableRemoteThumb =
    Boolean(sanitizedThumb) &&
    (sanitizedThumb.startsWith('http') ||
      sanitizedThumb.startsWith('data:') ||
      sanitizedThumb.startsWith('/'));

  const [forceRender3D, setForceRender3D] = useState(false);
  const [renderedSrc, setRenderedSrc] = useState<string | null>(() => {
    if (!cleanModelUrl) return null;
    return memoryThumbCache.get(`${CACHE_VERSION}:${cleanModelUrl}`) || null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(
    () => !hasUsableRemoteThumb && Boolean(cleanModelUrl) && !renderedSrc
  );

  useEffect(() => {
    setForceRender3D(false);
  }, [sanitizedThumb, cleanModelUrl]);

  useEffect(() => {
    const shouldRender = Boolean(cleanModelUrl) && (!hasUsableRemoteThumb || forceRender3D);
    if (!shouldRender) {
      setIsLoading(false);
      return;
    }

    const cached = memoryThumbCache.get(`${CACHE_VERSION}:${cleanModelUrl}`);
    if (cached) {
      setRenderedSrc(cached);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    renderModelThumbnail(cleanModelUrl).then((dataUrl) => {
      if (cancelled) return;
      setRenderedSrc(dataUrl);
      setIsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [cleanModelUrl, hasUsableRemoteThumb, forceRender3D]);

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
