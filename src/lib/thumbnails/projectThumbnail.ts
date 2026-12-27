import * as THREE from 'three';

const THUMB_WIDTH = 480;
const THUMB_HEIGHT = 270;

/**
 * Branded 16:9 generic thumbnail using the redesigned papAR Forge
 * folded-paper-to-3D-spatial-cube mark for new projects, new scenes,
 * and fallback display when no camera snapshot exists yet.
 */
const DEFAULT_THUMBNAIL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270" width="480" height="270">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="480" y2="270" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="55%" stop-color="#0B1220"/>
      <stop offset="100%" stop-color="#090D16"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="46%" r="48%">
      <stop offset="0%" stop-color="#2563EB" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#090D16" stop-opacity="0"/>
    </radialGradient>
    <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="12" cy="12" r="1" fill="#94A3B8" fill-opacity="0.16"/>
    </pattern>
    <linearGradient id="tile" x1="204" y1="74" x2="276" y2="146" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1E3A8A"/>
      <stop offset="100%" stop-color="#090D16"/>
    </linearGradient>
    <linearGradient id="paper" x1="214" y1="115" x2="266" y2="136" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#F8FAFC"/>
      <stop offset="100%" stop-color="#CBD5E1"/>
    </linearGradient>
    <linearGradient id="ctop" x1="224" y1="84" x2="256" y2="103" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#67E8F9"/>
      <stop offset="100%" stop-color="#38BDF8"/>
    </linearGradient>
    <linearGradient id="cleft" x1="224" y1="98" x2="240" y2="122" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#3B82F6"/>
      <stop offset="100%" stop-color="#1D4ED8"/>
    </linearGradient>
    <linearGradient id="cright" x1="240" y1="98" x2="256" y2="122" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#2563EB"/>
      <stop offset="100%" stop-color="#312E81"/>
    </linearGradient>
  </defs>

  <rect width="480" height="270" fill="url(#bg)"/>
  <rect width="480" height="270" fill="url(#dots)"/>
  <rect width="480" height="270" fill="url(#glow)"/>

  <!-- Optical print-target registration brackets -->
  <path d="M28 48V28H48" stroke="#60A5FA" stroke-opacity="0.32" stroke-width="1.5" stroke-linecap="round"/>
  <path d="M432 28H452V48" stroke="#60A5FA" stroke-opacity="0.32" stroke-width="1.5" stroke-linecap="round"/>
  <path d="M28 222V242H48" stroke="#60A5FA" stroke-opacity="0.32" stroke-width="1.5" stroke-linecap="round"/>
  <path d="M432 242H452V222" stroke="#60A5FA" stroke-opacity="0.32" stroke-width="1.5" stroke-linecap="round"/>

  <!-- Redesigned papAR Forge squircle mark -->
  <g transform="translate(204, 68) scale(1.5)">
    <rect x="2" y="2" width="44" height="44" rx="11" fill="url(#tile)" stroke="#3B82F6" stroke-opacity="0.48" stroke-width="1.25"/>
    <path d="M9 13.5V10.5C9 9.67 9.67 9 10.5 9H13.5" stroke="#60A5FA" stroke-width="1.5" stroke-linecap="round" stroke-opacity="0.65"/>
    <path d="M34.5 9H37.5C38.33 9 39 9.67 39 10.5V13.5" stroke="#60A5FA" stroke-width="1.5" stroke-linecap="round" stroke-opacity="0.65"/>
    <path d="M12.5 29L24 23.2L35.5 29L30 37.5H12.5L9.5 32.5L12.5 29Z" fill="url(#paper)" fill-opacity="0.96"/>
    <path d="M35.5 29L30 37.5L38 33.2L35.5 29Z" fill="#60A5FA"/>
    <path d="M24 9.5L33.5 15L24 20.5L14.5 15L24 9.5Z" fill="url(#ctop)"/>
    <path d="M14.5 15L24 20.5V31.5L14.5 26V15Z" fill="url(#cleft)"/>
    <path d="M24 20.5L33.5 15V26L24 31.5V20.5Z" fill="url(#cright)"/>
    <path d="M24 20.5V31.5M24 20.5L14.5 15M24 20.5L33.5 15" stroke="#E0F2FE" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.8"/>
  </g>

  <!-- Wordmark -->
  <text x="240" y="176" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="22" letter-spacing="-0.4">
    <tspan fill="#F1F5F9" font-weight="600">pap</tspan><tspan fill="#38BDF8" font-weight="800">AR</tspan><tspan fill="#93C5FD" font-weight="700" dx="5">Forge</tspan>
  </text>
  <text x="240" y="198" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="11.5" font-weight="500" fill="#94A3B8" letter-spacing="0.2">
    Spatial Print AR Studio
  </text>
</svg>`;

export const DEFAULT_PAPAR_LOGO_THUMBNAIL =
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(DEFAULT_THUMBNAIL_SVG);

export function getDefaultPapARThumbnail(): string {
  return DEFAULT_PAPAR_LOGO_THUMBNAIL;
}

export function isGenericLogoThumbnail(url?: string | null): boolean {
  if (!url) return true;
  return url === DEFAULT_PAPAR_LOGO_THUMBNAIL || url.startsWith('data:image/svg+xml');
}

export function isValidThumbnailDataUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  return url.startsWith('data:image/') && url.length > 64;
}

function isCanvasFrameMeaningful(canvas: HTMLCanvasElement): boolean {
  try {
    const sample = document.createElement('canvas');
    sample.width = 16;
    sample.height = 9;
    const sCtx = sample.getContext('2d', { willReadFrequently: true });
    if (!sCtx) return true;
    sCtx.drawImage(canvas, 0, 0, 16, 9);
    const data = sCtx.getImageData(0, 0, 16, 9).data;

    let nonTransparent = 0;
    let minLum = 255;
    let maxLum = 0;
    let firstR = data[0];
    let firstG = data[1];
    let firstB = data[2];
    let colorVariance = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a > 16) nonTransparent++;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
      colorVariance += Math.abs(r - firstR) + Math.abs(g - firstG) + Math.abs(b - firstB);
    }

    if (nonTransparent < 10) return false;
    // Reject completely uniform blank / black / uninitialized canvas frames
    if (maxLum - minLum < 3 && colorVariance < 300) return false;
    return true;
  } catch {
    return true;
  }
}

/**
 * Captures the EXACT current camera view of the active 3D scene without
 * modifying camera position/rotation, downscaled with centered cover-crop
 * to a compact 480x270 WebP/JPEG data URL.
 */
export function captureCameraViewportThumbnail(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  targetWidth = THUMB_WIDTH,
  targetHeight = THUMB_HEIGHT
): string | null {
  try {
    const context = gl.getContext?.();
    if (!context || (typeof context.isContextLost === 'function' && context.isContextLost())) {
      return null;
    }

    const srcCanvas = gl.domElement;
    if (!srcCanvas || srcCanvas.width < 16 || srcCanvas.height < 16) {
      return null;
    }

    // Re-render current exact camera view cleanly before reading pixels
    gl.render(scene, camera);

    const offscreen = document.createElement('canvas');
    offscreen.width = targetWidth;
    offscreen.height = targetHeight;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return null;

    // Centered cover crop so ultra-wide/portrait viewports never stretch
    const srcAspect = srcCanvas.width / srcCanvas.height;
    const dstAspect = targetWidth / targetHeight;
    let sx = 0;
    let sy = 0;
    let sWidth = srcCanvas.width;
    let sHeight = srcCanvas.height;

    if (srcAspect > dstAspect) {
      sWidth = srcCanvas.height * dstAspect;
      sx = (srcCanvas.width - sWidth) / 2;
    } else if (srcAspect < dstAspect) {
      sHeight = srcCanvas.width / dstAspect;
      sy = (srcCanvas.height - sHeight) / 2;
    }

    ctx.drawImage(srcCanvas, sx, sy, sWidth, sHeight, 0, 0, targetWidth, targetHeight);

    if (!isCanvasFrameMeaningful(offscreen)) {
      return null;
    }

    let dataUrl = '';
    try {
      dataUrl = offscreen.toDataURL('image/webp', 0.82);
    } catch {
      dataUrl = '';
    }
    if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
      dataUrl = offscreen.toDataURL('image/jpeg', 0.82);
    }

    return isValidThumbnailDataUrl(dataUrl) ? dataUrl : null;
  } catch {
    return null;
  }
}

// Lightweight global bridge so store actions (closeProject, loadScene, saveCurrentProject)
// can synchronously capture the exact active camera view before tearing down or switching scenes.
let activeCaptureFn: (() => string | null) | null = null;

export function registerThumbnailCaptureFn(fn: (() => string | null) | null): void {
  activeCaptureFn = fn;
}

export function captureActiveSceneThumbnailNow(): string | null {
  if (!activeCaptureFn) return null;
  try {
    return activeCaptureFn();
  } catch {
    return null;
  }
}
