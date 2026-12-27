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
  progress?: number;
  errorMessage?: string;
}

const gltfCache = new Map<string, Promise<SafeGLTFData | null>>();
const gltfErrorMap = new Map<string, string>();

const PROXY_ALLOWED_HOSTS = new Set([
  'raw.githubusercontent.com',
  'cdn.jsdelivr.net',
  'threejs.org',
  'modelviewer.dev',
  'kenney.nl',
  'cdn.polyhaven.com',
]);

function canUseAssetProxy(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && PROXY_ALLOWED_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function buildAssetProxyUrl(url: string): string {
  return `/api/asset-proxy?url=${encodeURIComponent(url)}`;
}

// Bare loader for standard uncompressed GLBs (local face meshes, plain exports)
// Avoids external Draco CDN fetches and throwaway WebGL context checks.
const plainLoader = new GLTFLoader();
plainLoader.setCrossOrigin('anonymous');

let dracoLoader: DRACOLoader | null = null;
let ktx2Loader: KTX2Loader | null = null;
let ktx2SupportDetected = false;
let registeredRenderer: THREE.WebGLRenderer | null = null;
let decoderLoader: GLTFLoader | null = null;

function getDracoLoader(): DRACOLoader {
  if (!dracoLoader) {
    dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  }
  return dracoLoader;
}

function getKtx2Loader(): KTX2Loader {
  if (!ktx2Loader) {
    ktx2Loader = new KTX2Loader();
    ktx2Loader.setTranscoderPath('/basis/');
  }
  return ktx2Loader;
}

export function registerSafeGLTFRenderer(renderer: THREE.WebGLRenderer | null | undefined): void {
  if (!renderer) return;
  registeredRenderer = renderer;
  if (ktx2SupportDetected || !ktx2Loader) return;
  try {
    const raw = renderer.getContext();
    if (raw && !raw.isContextLost()) {
      ktx2Loader.detectSupport(renderer);
      ktx2SupportDetected = true;
    }
  } catch (err) {
    console.warn('[SafeGLTFLoader] KTX2 detectSupport warning:', err);
  }
}

function ensureKTX2Support(): void {
  if (ktx2SupportDetected || typeof document === 'undefined') return;
  const loader = getKtx2Loader();
  if (registeredRenderer) {
    try {
      const raw = registeredRenderer.getContext();
      if (raw && !raw.isContextLost()) {
        loader.detectSupport(registeredRenderer);
        ktx2SupportDetected = true;
      }
    } catch (err) {
      console.warn('[SafeGLTFLoader] KTX2 detectSupport warning:', err);
    }
  }
}

function inspectGlbCompression(buffer: ArrayBuffer): { draco: boolean; ktx2: boolean; meshopt: boolean } {
  try {
    if (buffer.byteLength < 20) return { draco: false, ktx2: false, meshopt: false };
    const dv = new DataView(buffer);
    const magic = dv.getUint32(0, true);
    if (magic !== 0x46546c67) {
      // Non-binary .gltf JSON — assume decoders might be needed
      return { draco: true, ktx2: true, meshopt: true };
    }
    const jsonLen = dv.getUint32(12, true);
    if (20 + jsonLen > buffer.byteLength) return { draco: false, ktx2: false, meshopt: false };
    const text = new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLen));
    const parsed = JSON.parse(text);
    const used: string[] = [
      ...(Array.isArray(parsed.extensionsUsed) ? parsed.extensionsUsed : []),
      ...(Array.isArray(parsed.extensionsRequired) ? parsed.extensionsRequired : []),
    ];
    return {
      draco: used.includes('KHR_draco_mesh_compression'),
      ktx2: used.includes('KHR_texture_basisu'),
      meshopt: used.includes('EXT_meshopt_compression'),
    };
  } catch {
    return { draco: false, ktx2: false, meshopt: false };
  }
}

function getDecoderLoader(): GLTFLoader {
  if (!decoderLoader) {
    decoderLoader = new GLTFLoader();
    decoderLoader.setCrossOrigin('anonymous');
    decoderLoader.setDRACOLoader(getDracoLoader());
    decoderLoader.setKTX2Loader(getKtx2Loader());
    decoderLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return decoderLoader;
}

async function ensureDecodersForNeeds(needs: { draco: boolean; ktx2: boolean; meshopt: boolean }): Promise<void> {
  try {
    if (needs.ktx2) {
      ensureKTX2Support();
    }
    if (needs.meshopt && MeshoptDecoder && 'ready' in MeshoptDecoder && MeshoptDecoder.ready) {
      await MeshoptDecoder.ready;
    }
  } catch (err) {
    console.warn('[SafeGLTFLoader] Decoder init warning:', err);
  }
}

const gltfProgressListeners = new Map<string, Set<(pct: number) => void>>();

function notifyProgress(url: string, pct: number): void {
  const listeners = gltfProgressListeners.get(url);
  if (!listeners) return;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  listeners.forEach((fn) => fn(clamped));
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

async function fetchWithTimeout(targetUrl: string, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(targetUrl, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readResponseWithProgress(response: Response, url: string): Promise<ArrayBuffer> {
  const totalHeader = Number(response.headers.get('content-length') || 0);
  if (!response.body || totalHeader <= 0) {
    const ab = await response.arrayBuffer();
    notifyProgress(url, 100);
    return ab;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      notifyProgress(url, (loaded / totalHeader) * 95);
    }
  }
  const out = new Uint8Array(loaded);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  notifyProgress(url, 98);
  return out.buffer;
}

async function fetchModelResponseWithFallback(url: string): Promise<Response> {
  let lastError: Error | null = null;

  // Attempt 1: direct fetch (fastest CDN / local path)
  try {
    const direct = await fetchWithTimeout(url, 15000);
    if (direct.ok) return direct;
    lastError = new Error(`HTTP ${direct.status}`);
    if (direct.status === 404) {
      throw lastError;
    }
  } catch (err: any) {
    lastError = err instanceof Error ? err : new Error(String(err));
  }

  // Attempt 2: allowlisted server proxy fallback (fixes CORS / hotlink restrictions)
  if (canUseAssetProxy(url)) {
    try {
      const proxied = await fetchWithTimeout(buildAssetProxyUrl(url), 18000);
      if (proxied.ok) return proxied;
      lastError = new Error(`Proxy HTTP ${proxied.status}`);
    } catch (err: any) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  // Attempt 3: single brief retry directly on transient network error
  if (lastError && !/404/.test(lastError.message)) {
    await new Promise((r) => setTimeout(r, 350));
    const retryDirect = await fetchWithTimeout(url, 15000);
    if (retryDirect.ok) return retryDirect;
    lastError = new Error(`HTTP ${retryDirect.status}`);
  }

  throw lastError || new Error('Network error');
}

async function fetchAndParseGLTF(url: string): Promise<SafeGLTFData | null> {
  if (isObviouslyInvalidModelUrl(url)) {
    gltfErrorMap.set(url, 'Invalid model URL');
    return null;
  }

  try {
    gltfErrorMap.delete(url);

    // Handle blob: and data: URLs via decoder loader (safe for user-uploaded compressed assets)
    if (url.startsWith('blob:') || url.startsWith('data:')) {
      await ensureDecodersForNeeds({ draco: true, ktx2: true, meshopt: true });
      const gltf = await getDecoderLoader().loadAsync(url);
      notifyProgress(url, 100);
      return {
        scene: gltf.scene,
        animations: gltf.animations || [],
      };
    }

    const response = await fetchModelResponseWithFallback(url);
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.startsWith('image/') || contentType.includes('text/html')) {
      const msg = `Unexpected content-type "${contentType}"`;
      gltfErrorMap.set(url, msg);
      console.warn(`[SafeGLTFLoader] ${msg} for 3D model: ${url}`);
      return null;
    }

    const basePath = url.substring(0, url.lastIndexOf('/') + 1);
    const buffer = await readResponseWithProgress(response, url);
    const needs = inspectGlbCompression(buffer);
    const usesExtraDecoders = needs.draco || needs.ktx2 || needs.meshopt;

    let gltf;
    if (usesExtraDecoders) {
      await ensureDecodersForNeeds(needs);
      gltf = await getDecoderLoader().parseAsync(buffer, basePath);
    } else {
      gltf = await plainLoader.parseAsync(buffer, basePath);
    }
    notifyProgress(url, 100);
    return {
      scene: gltf.scene,
      animations: gltf.animations || [],
    };
  } catch (err: any) {
    const msg = err?.name === 'AbortError'
      ? 'Request timed out'
      : err?.message || 'Failed to load model';
    gltfErrorMap.set(url, msg);
    console.warn(`[SafeGLTFLoader] Fallback activated for model "${url}":`, err);
    return null;
  }
}

export function evictSafeGLTFCache(url: string): void {
  const key = url.trim();
  gltfCache.delete(key);
  gltfErrorMap.delete(key);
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

export function useSafeGLTF(url: string | null | undefined, reloadNonce = 0): SafeGLTFState {
  const [state, setState] = useState<SafeGLTFState>(() => {
    if (!url || isObviouslyInvalidModelUrl(url)) {
      return { status: 'idle', scene: null, animations: [], progress: 0 };
    }
    return { status: 'loading', scene: null, animations: [], progress: 0 };
  });

  useEffect(() => {
    if (!url || isObviouslyInvalidModelUrl(url)) {
      setState({ status: 'idle', scene: null, animations: [], progress: 0 });
      return;
    }

    const key = url.trim();
    let cancelled = false;
    if (reloadNonce > 0) {
      evictSafeGLTFCache(key);
    }
    setState({ status: 'loading', scene: null, animations: [], progress: 0 });

    const onProg = (pct: number) => {
      if (!cancelled) {
        setState((prev) => (prev.status === 'loading' ? { ...prev, progress: pct } : prev));
      }
    };
    let set = gltfProgressListeners.get(key);
    if (!set) {
      set = new Set();
      gltfProgressListeners.set(key, set);
    }
    set.add(onProg);

    loadSafeGLTF(key).then((result) => {
      if (cancelled) return;
      if (result && result.scene) {
        setState({
          status: 'ready',
          scene: result.scene,
          animations: result.animations || [],
          progress: 100,
        });
      } else {
        setState({
          status: 'error',
          scene: null,
          animations: [],
          progress: 0,
          errorMessage: gltfErrorMap.get(key) || 'Model unavailable',
        });
      }
    });

    return () => {
      cancelled = true;
      const listeners = gltfProgressListeners.get(key);
      if (listeners) {
        listeners.delete(onProg);
        if (listeners.size === 0) gltfProgressListeners.delete(key);
      }
    };
  }, [url, reloadNonce]);

  return state;
}
