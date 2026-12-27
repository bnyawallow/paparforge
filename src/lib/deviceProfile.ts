export type DeviceCategory = 'mobile' | 'tablet' | 'desktop';

export interface DeviceProfile {
  category: DeviceCategory;
  os: 'android' | 'ios' | 'windows' | 'macos' | 'linux' | 'unknown';
  browser: 'chrome' | 'safari' | 'firefox' | 'edge' | 'other';
  /** Human-readable device label for logs & HUD, e.g. "Mobile (Android Chrome)" */
  label: string;
  /** Short camera noun for logs, e.g. "mobile camera", "tablet camera", "desktop webcam" */
  cameraLabel: string;
  isTouch: boolean;
  isPortrait: boolean;
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  /** Preferred capture resolution tuned for tracking latency vs sharpness */
  idealCameraWidth: number;
  idealCameraHeight: number;
  idealFrameRate: number;
  /** Adaptive WebGL rendering budget */
  maxPixelRatio: number;
  antialias: boolean;
  shadowMapSize: number;
  /** Adaptive MediaPipe FaceLandmarker configuration */
  preferredDelegate: 'GPU' | 'CPU';
  minDetectionConfidence: number;
  minPresenceConfidence: number;
  minTrackingConfidence: number;
  inferenceIntervalMs: number;
}

export function detectDeviceProfile(): DeviceProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      category: 'desktop',
      os: 'unknown',
      browser: 'other',
      label: 'Desktop',
      cameraLabel: 'desktop webcam',
      isTouch: false,
      isPortrait: false,
      viewportWidth: 1280,
      viewportHeight: 720,
      devicePixelRatio: 1,
      idealCameraWidth: 1280,
      idealCameraHeight: 720,
      idealFrameRate: 30,
      maxPixelRatio: 1.5,
      antialias: true,
      shadowMapSize: 1024,
      preferredDelegate: 'GPU',
      minDetectionConfidence: 0.45,
      minPresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
      inferenceIntervalMs: 0,
    };
  }

  const ua = (navigator.userAgent || '').toLowerCase();
  const navAny = navigator as Navigator & {
    userAgentData?: { mobile?: boolean; platform?: string };
    maxTouchPoints?: number;
  };
  const viewportWidth = Math.max(1, window.innerWidth || document.documentElement?.clientWidth || 1280);
  const viewportHeight = Math.max(1, window.innerHeight || document.documentElement?.clientHeight || 720);
  const minDim = Math.min(viewportWidth, viewportHeight);
  const maxDim = Math.max(viewportWidth, viewportHeight);
  const isPortrait = viewportHeight >= viewportWidth;
  const maxTouchPoints = navAny.maxTouchPoints ?? 0;
  const hasCoarsePointer =
    typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)').matches : false;
  const isTouch = maxTouchPoints > 0 || hasCoarsePointer || 'ontouchstart' in window;
  const dpr = window.devicePixelRatio || 1;

  // OS detection
  let os: DeviceProfile['os'] = 'unknown';
  if (/android/.test(ua)) {
    os = 'android';
  } else if (/iphone|ipad|ipod/.test(ua) || (ua.includes('macintosh') && maxTouchPoints > 1)) {
    os = 'ios';
  } else if (/win/.test(ua)) {
    os = 'windows';
  } else if (/mac/.test(ua)) {
    os = 'macos';
  } else if (/linux/.test(ua)) {
    os = 'linux';
  }

  // Browser detection
  let browser: DeviceProfile['browser'] = 'other';
  if (/edg\//.test(ua)) {
    browser = 'edge';
  } else if (/chrome|crios/.test(ua) && !/opr\//.test(ua)) {
    browser = 'chrome';
  } else if (/firefox|fxios/.test(ua)) {
    browser = 'firefox';
  } else if (/safari/.test(ua) && !/chrome|crios|android/.test(ua)) {
    browser = 'safari';
  }

  // Category detection (mobile vs tablet vs desktop)
  let category: DeviceCategory = 'desktop';
  const uaMobileHint = Boolean(navAny.userAgentData?.mobile);
  const isDesktopOS = os === 'windows' || os === 'macos' || os === 'linux';
  const isIPad = /ipad/.test(ua) || (ua.includes('macintosh') && maxTouchPoints > 1);
  const isAndroidTablet = os === 'android' && !/mobile/.test(ua);
  const isGenericTablet = /tablet|silk|playbook/.test(ua) || (!isDesktopOS && isTouch && minDim >= 600 && maxDim <= 1366);
  const isPhoneUA = /iphone|ipod|android.*mobile|windows phone|blackberry|opera mini/.test(ua);

  if (isIPad || isAndroidTablet || isGenericTablet) {
    category = 'tablet';
  } else if (!isDesktopOS && (uaMobileHint || isPhoneUA || (isTouch && minDim < 600))) {
    category = 'mobile';
  } else {
    category = 'desktop';
  }

  const osNice =
    os === 'android'
      ? 'Android'
      : os === 'ios'
        ? 'iOS'
        : os === 'windows'
          ? 'Windows'
          : os === 'macos'
            ? 'macOS'
            : os === 'linux'
              ? 'Linux'
              : '';
  const browserNice =
    browser === 'chrome'
      ? 'Chrome'
      : browser === 'safari'
        ? 'Safari'
        : browser === 'firefox'
          ? 'Firefox'
          : browser === 'edge'
            ? 'Edge'
            : '';

  const categoryNice = category === 'mobile' ? 'Mobile' : category === 'tablet' ? 'Tablet' : 'Desktop';
  const detailParts = [osNice, browserNice].filter(Boolean).join(' ');
  const label = detailParts ? `${categoryNice} (${detailParts})` : categoryNice;
  const cameraLabel =
    category === 'mobile'
      ? 'mobile camera'
      : category === 'tablet'
        ? 'tablet camera'
        : 'desktop webcam';

  if (category === 'mobile') {
    return {
      category,
      os,
      browser,
      label,
      cameraLabel,
      isTouch,
      isPortrait,
      viewportWidth,
      viewportHeight,
      devicePixelRatio: dpr,
      idealCameraWidth: 640,
      idealCameraHeight: 480,
      idealFrameRate: 30,
      maxPixelRatio: Math.min(dpr, 1.5),
      antialias: false,
      shadowMapSize: 512,
      // Android Chrome frequently stalls on MediaPipe GPU delegate alongside A-Frame WebGL2
      preferredDelegate: os === 'android' ? 'GPU' : 'GPU',
      minDetectionConfidence: 0.4,
      minPresenceConfidence: 0.4,
      minTrackingConfidence: 0.4,
      inferenceIntervalMs: 30,
    };
  }

  if (category === 'tablet') {
    return {
      category,
      os,
      browser,
      label,
      cameraLabel,
      isTouch,
      isPortrait,
      viewportWidth,
      viewportHeight,
      devicePixelRatio: dpr,
      idealCameraWidth: 960,
      idealCameraHeight: 720,
      idealFrameRate: 30,
      maxPixelRatio: Math.min(dpr, 1.75),
      antialias: true,
      shadowMapSize: 512,
      preferredDelegate: 'GPU',
      minDetectionConfidence: 0.42,
      minPresenceConfidence: 0.42,
      minTrackingConfidence: 0.42,
      inferenceIntervalMs: 24,
    };
  }

  return {
    category,
    os,
    browser,
    label,
    cameraLabel,
    isTouch,
    isPortrait,
    viewportWidth,
    viewportHeight,
    devicePixelRatio: dpr,
    idealCameraWidth: 1280,
    idealCameraHeight: 720,
    idealFrameRate: 30,
    maxPixelRatio: Math.min(dpr, 2),
    antialias: true,
    shadowMapSize: 1024,
    preferredDelegate: 'GPU',
    minDetectionConfidence: 0.45,
    minPresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
    inferenceIntervalMs: 0,
  };
}
