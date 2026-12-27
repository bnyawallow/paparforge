import * as THREE from 'three';

export interface WebGLAvailabilityResult {
  available: boolean;
  reason?: string;
  webgl2?: boolean;
  software?: boolean;
}

export type GPUQualityTier = 0 | 1 | 2;

let cachedAvailability: WebGLAvailabilityResult | null = null;
let cachedSoftwareGl: boolean | null = null;
let globalContextLostEver = false;
let offscreenPausedUntilMs = 0;

type OffscreenReleaser = () => void;
const offscreenReleasers = new Set<OffscreenReleaser>();

export function registerOffscreenContextReleaser(fn: OffscreenReleaser): () => void {
  offscreenReleasers.add(fn);
  return () => {
    offscreenReleasers.delete(fn);
  };
}

/**
 * Releases any idle offscreen WebGL contexts (such as 3D thumbnail renderers)
 * so Chromium frees context slots before the primary 3D viewport mounts or retries.
 */
export function releaseIdleOffscreenWebGLContexts(pauseMs = 1800): void {
  offscreenPausedUntilMs = Math.max(offscreenPausedUntilMs, Date.now() + pauseMs);
  offscreenReleasers.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore individual cleanup errors
    }
  });
}

export function areOffscreenContextsPaused(): boolean {
  return Date.now() < offscreenPausedUntilMs;
}

export function markWebGLContextLost(): void {
  globalContextLostEver = true;
  cachedAvailability = null;
}

export function clearWebGLContextLost(): void {
  globalContextLostEver = false;
}

export function hasWebGLBeenLost(): boolean {
  return globalContextLostEver;
}

function releaseProbeContext(gl: WebGLRenderingContext | WebGL2RenderingContext | null): void {
  if (!gl) return;
  try {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    // ignore probe release failure
  }
}

function inspectRendererIsSoftware(
  gl: WebGLRenderingContext | WebGL2RenderingContext
): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

/**
 * Detects software WebGL renderers (SwiftShader, llvmpipe, softpipe, Basic Render)
 * by reusing the single cached availability probe instead of opening extra contexts.
 */
export function isSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (cachedAvailability && typeof cachedAvailability.software === 'boolean') {
    cachedSoftwareGl = cachedAvailability.software;
    return cachedSoftwareGl;
  }
  const avail = checkWebGLAvailability(false);
  cachedSoftwareGl = avail.software ?? false;
  return cachedSoftwareGl;
}

/**
 * Updates cached WebGL metadata from a live THREE.WebGLRenderer so subsequent
 * checks never need to create throwaway probe canvases.
 */
export function recordLiveWebGLRenderer(gl: THREE.WebGLRenderer | null | undefined): void {
  if (!gl) return;
  try {
    const raw = gl.getContext();
    if (!raw || raw.isContextLost()) return;
    const isWebGL2 =
      typeof WebGL2RenderingContext !== 'undefined' && raw instanceof WebGL2RenderingContext;
    const software = inspectRendererIsSoftware(raw);
    cachedSoftwareGl = software;
    cachedAvailability = { available: true, webgl2: isWebGL2, software };
    globalContextLostEver = false;
  } catch {
    // ignore inspection errors
  }
}

/**
 * Safely probes WebGL2/WebGL1 availability ONCE per cache window without constructing
 * a heavy THREE.WebGLRenderer and immediately frees the 1x1 probe context.
 */
export function checkWebGLAvailability(forceReprobe = false): WebGLAvailabilityResult {
  if (!forceReprobe && cachedAvailability) {
    return cachedAvailability;
  }

  if (typeof document === 'undefined') {
    return { available: false, reason: 'Browser document unavailable' };
  }

  // Free idle offscreen contexts first if reprobing under pressure
  if (forceReprobe) {
    releaseIdleOffscreenWebGLContexts(1200);
  }

  let canvas: HTMLCanvasElement | null = null;
  let errorDetail = '';

  const onCreationError = (ev: Event) => {
    const msg = (ev as WebGLContextEvent)?.statusMessage;
    if (msg) errorDetail = msg;
  };

  try {
    canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    canvas.addEventListener('webglcontextcreationerror', onCreationError, { once: true });

    const attrs: WebGLContextAttributes = {
      alpha: true,
      antialias: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    };

    const gl2 = canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null;
    if (gl2 && !gl2.isContextLost()) {
      const software = inspectRendererIsSoftware(gl2);
      releaseProbeContext(gl2);
      cachedSoftwareGl = software;
      cachedAvailability = { available: true, webgl2: true, software };
      return cachedAvailability;
    }

    const gl1 = (canvas.getContext('webgl', attrs) ||
      canvas.getContext('experimental-webgl', attrs)) as WebGLRenderingContext | null;
    if (gl1 && !gl1.isContextLost()) {
      const software = inspectRendererIsSoftware(gl1);
      releaseProbeContext(gl1);
      cachedSoftwareGl = software;
      cachedAvailability = { available: true, webgl2: false, software };
      return cachedAvailability;
    }

    cachedSoftwareGl = true;
    cachedAvailability = {
      available: false,
      software: true,
      reason:
        errorDetail ||
        (globalContextLostEver
          ? 'WebGL context was lost and temporarily blocked by your browser.'
          : 'WebGL graphics context could not be initialized on this device.'),
    };
    return cachedAvailability;
  } catch (err: any) {
    cachedAvailability = {
      available: false,
      reason: errorDetail || err?.message || 'WebGL initialization error',
    };
    return cachedAvailability;
  } finally {
    if (canvas) {
      canvas.removeEventListener('webglcontextcreationerror', onCreationError);
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

export function clearWebGLAvailabilityCache(): void {
  cachedAvailability = null;
  cachedSoftwareGl = null;
}

export function isRendererContextHealthy(gl: THREE.WebGLRenderer | null | undefined): boolean {
  if (!gl) return false;
  try {
    const raw = gl.getContext();
    return Boolean(raw && !raw.isContextLost());
  } catch {
    return false;
  }
}
