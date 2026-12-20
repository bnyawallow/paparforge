import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface SafeGLTFData {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export interface SafeGLTFState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  scene: THREE.Group | null;
  animations: THREE.AnimationClip[];
}

const gltfCache = new Map<string, Promise<SafeGLTFData | null>>();

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
dracoLoader.preload();

const ktx2Loader = new KTX2Loader();
ktx2Loader.setTranscoderPath('/basis/');

let ktx2SupportDetected = false;
function ensureKTX2Support(): void {
  if (ktx2SupportDetected || typeof document === 'undefined') return;
  try {
    const tempCanvas = document.createElement('canvas');
    const tempRenderer = new THREE.WebGLRenderer({ canvas: tempCanvas, antialias: false });
    ktx2Loader.detectSupport(tempRenderer);
    tempRenderer.dispose();
    ktx2SupportDetected = true;
  } catch (err) {
    console.warn('[SafeGLTFLoader] KTX2 detectSupport warning:', err);
  }
}

const sharedLoader = new GLTFLoader();
sharedLoader.setDRACOLoader(dracoLoader);
sharedLoader.setKTX2Loader(ktx2Loader);
sharedLoader.setMeshoptDecoder(MeshoptDecoder);

let decodersReadyPromise: Promise<void> | null = null;
async function ensureDecodersReady(): Promise<void> {
  if (!decodersReadyPromise) {
    decodersReadyPromise = (async () => {
      try {
        ensureKTX2Support();
        if (MeshoptDecoder && 'ready' in MeshoptDecoder && MeshoptDecoder.ready) {
          await MeshoptDecoder.ready;
        }
      } catch (err) {
        console.warn('[SafeGLTFLoader] Decoder init warning:', err);
      }
    })();
  }
  return decodersReadyPromise;
}

function isObviouslyInvalidModelUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('primitive:')) return true;
  if (
    /\.(webp|jpe?g|png|gif|svg)(\?|$)/i.test(trimmed) &&
    !trimmed.startsWith('data:model')
  ) {
    return true;
  }
  return false;
}

async function fetchAndParseGLTF(url: string): Promise<SafeGLTFData | null> {
  if (isObviouslyInvalidModelUrl(url)) {
    return null;
  }

  try {
    await ensureDecodersReady();

    // Handle blob: and data: URLs directly via GLTFLoader.loadAsync
    if (url.startsWith('blob:') || url.startsWith('data:')) {
      const gltf = await sharedLoader.loadAsync(url);
      return {
        scene: gltf.scene,
        animations: gltf.animations || [],
      };
    }

    // Preflight HTTP/relative fetch so 404/403/500 responses never trigger GLTFLoader's unhandled _onError
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`[SafeGLTFLoader] Model returned HTTP ${response.status}: ${url}`);
      return null;
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.startsWith('image/') || contentType.includes('text/html')) {
      console.warn(`[SafeGLTFLoader] Unexpected content-type "${contentType}" for 3D model: ${url}`);
      return null;
    }

    const isTextGltf = /\.gltf(\?|$)/i.test(url) && !contentType.includes('gltf-binary');
    if (isTextGltf) {
      const gltf = await sharedLoader.loadAsync(url);
      return {
        scene: gltf.scene,
        animations: gltf.animations || [],
      };
    }

    const buffer = await response.arrayBuffer();
    const basePath = url.substring(0, url.lastIndexOf('/') + 1);
    const gltf = await sharedLoader.parseAsync(buffer, basePath);
    return {
      scene: gltf.scene,
      animations: gltf.animations || [],
    };
  } catch (err) {
    console.warn(`[SafeGLTFLoader] Fallback activated for model "${url}":`, err);
    return null;
  }
}

export function loadSafeGLTF(url: string): Promise<SafeGLTFData | null> {
  const key = url.trim();
  const existing = gltfCache.get(key);
  if (existing) return existing;

  const promise = fetchAndParseGLTF(key);
  gltfCache.set(key, promise);
  return promise;
}

export function preloadSafeGLTF(url: string | null | undefined): void {
  if (!url || isObviouslyInvalidModelUrl(url)) return;
  void loadSafeGLTF(url);
}

export function useSafeGLTF(url: string | null | undefined): SafeGLTFState {
  const [state, setState] = useState<SafeGLTFState>(() => {
    if (!url || isObviouslyInvalidModelUrl(url)) {
      return { status: 'idle', scene: null, animations: [] };
    }
    return { status: 'loading', scene: null, animations: [] };
  });

  useEffect(() => {
    if (!url || isObviouslyInvalidModelUrl(url)) {
      setState({ status: 'idle', scene: null, animations: [] });
      return;
    }

    let cancelled = false;
    setState({ status: 'loading', scene: null, animations: [] });

    loadSafeGLTF(url).then((result) => {
      if (cancelled) return;
      if (result && result.scene) {
        setState({
          status: 'ready',
          scene: result.scene,
          animations: result.animations || [],
        });
      } else {
        setState({
          status: 'error',
          scene: null,
          animations: [],
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [url]);

  return state;
}
