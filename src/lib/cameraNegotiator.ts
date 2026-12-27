import { detectDeviceProfile, DeviceProfile } from './deviceProfile';

export interface CameraAttemptLog {
  tier: string;
  ok: boolean;
  durationMs: number;
  errorName?: string;
  constraint?: string;
  message?: string;
}

export interface CameraNegotiatedProfile {
  tier: string;
  label: string;
  deviceId?: string;
  facingMode?: string;
  width: number;
  height: number;
  frameRate?: number;
  supportedWidthRange?: [number, number];
  supportedHeightRange?: [number, number];
  supportedFacingModes?: string[];
  preferredConstraints: MediaTrackConstraints | boolean;
  deviceCount: number;
  deviceProfile: DeviceProfile;
}

export interface CameraNegotiationResult {
  stream: MediaStream;
  profile: CameraNegotiatedProfile;
  attempts: CameraAttemptLog[];
}

export type CameraNegotiatorLogFn = (
  level: 'info' | 'warn' | 'error',
  category: string,
  message: string
) => void;

const buildConstraintTiers = (
  preferFacing: 'environment' | 'user',
  deviceProfile: DeviceProfile,
  deviceId?: string
): { tier: string; constraints: MediaStreamConstraints }[] => {
  const tiers: { tier: string; constraints: MediaStreamConstraints }[] = [];

  if (deviceProfile.category === 'mobile') {
    tiers.push({
      tier: `mobile-${preferFacing}-${deviceProfile.idealCameraWidth}x${deviceProfile.idealCameraHeight}`,
      constraints: {
        audio: false,
        video: {
          facingMode: { ideal: preferFacing },
          width: { ideal: deviceProfile.idealCameraWidth },
          height: { ideal: deviceProfile.idealCameraHeight },
          frameRate: { ideal: deviceProfile.idealFrameRate, max: 30 },
        },
      },
    });
    tiers.push({
      tier: `mobile-${preferFacing}-480x360`,
      constraints: {
        audio: false,
        video: {
          facingMode: { ideal: preferFacing },
          width: { ideal: 480 },
          height: { ideal: 360 },
        },
      },
    });
    tiers.push({
      tier: `mobile-${preferFacing}-any`,
      constraints: {
        audio: false,
        video: {
          facingMode: { ideal: preferFacing },
        },
      },
    });
  } else {
    tiers.push({
      tier: `${preferFacing}-hd-${deviceProfile.idealCameraWidth}x${deviceProfile.idealCameraHeight}`,
      constraints: {
        audio: false,
        video: {
          facingMode: { ideal: preferFacing },
          width: { ideal: deviceProfile.idealCameraWidth },
          height: { ideal: deviceProfile.idealCameraHeight },
          frameRate: { ideal: deviceProfile.idealFrameRate },
        },
      },
    });
    tiers.push({
      tier: `any-hd-${deviceProfile.idealCameraWidth}x${deviceProfile.idealCameraHeight}`,
      constraints: {
        audio: false,
        video: {
          width: { ideal: deviceProfile.idealCameraWidth },
          height: { ideal: deviceProfile.idealCameraHeight },
        },
      },
    });
    tiers.push({
      tier: 'sd-640x480',
      constraints: {
        audio: false,
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      },
    });
  }

  if (deviceId) {
    tiers.push({
      tier: 'device-pinned',
      constraints: {
        audio: false,
        video: {
          deviceId: { ideal: deviceId },
        },
      },
    });
  }

  tiers.push({
    tier: 'generic-video',
    constraints: {
      audio: false,
      video: true,
    },
  });

  return tiers;
};

/**
 * Auto-diagnosing camera stream negotiator:
 * Walks through device-aware resolution and facingMode fallback tiers,
 * inspects track.getCapabilities() / getSettings(), and records a verified
 * MediaTrackConstraints profile tailored to Mobile / Tablet / Desktop hardware.
 */
export async function negotiateCameraStream(options?: {
  preferFacing?: 'environment' | 'user';
  deviceProfile?: DeviceProfile;
  log?: CameraNegotiatorLogFn;
}): Promise<CameraNegotiationResult> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw Object.assign(new Error('navigator.mediaDevices.getUserMedia is unavailable in this browser context.'), {
      name: 'NotSupportedError',
    });
  }

  const preferFacing = options?.preferFacing || 'environment';
  const deviceProfile = options?.deviceProfile || detectDeviceProfile();
  const log = options?.log;
  const attempts: CameraAttemptLog[] = [];

  log?.(
    'info',
    'Camera Negotiator',
    `Device profile: ${deviceProfile.label} (${deviceProfile.viewportWidth}x${deviceProfile.viewportHeight}, ${deviceProfile.isPortrait ? 'portrait' : 'landscape'}, target ${deviceProfile.idealCameraWidth}x${deviceProfile.idealCameraHeight})`
  );

  // Pre-query known videoinput count quickly (without blocking gesture turn via race)
  let detectedDeviceId: string | undefined;
  let deviceCount = 0;
  try {
    if (navigator.mediaDevices.enumerateDevices) {
      const devices = await Promise.race([
        navigator.mediaDevices.enumerateDevices(),
        new Promise<MediaDeviceInfo[]>((res) => setTimeout(() => res([]), 350)),
      ]);
      const videoDevices = devices.filter((d) => d.kind === 'videoinput');
      deviceCount = videoDevices.length;
      const facingHint = preferFacing === 'user' ? /front|user|selfie|facetime/i : /back|rear|environment/i;
      const matched = videoDevices.find((d) => facingHint.test(d.label || ''));
      if (matched?.deviceId) {
        detectedDeviceId = matched.deviceId;
      } else if (videoDevices[0]?.deviceId) {
        detectedDeviceId = videoDevices[0].deviceId;
      }
      if (videoDevices.length > 0) {
        log?.(
          'info',
          'Camera Negotiator',
          `Detected ${videoDevices.length} video input(s) on ${deviceProfile.label}: ${videoDevices
            .map((d) => d.label || 'Camera Device')
            .join(', ')}`
        );
      }
    }
  } catch {
    // Proceed directly to getUserMedia
  }

  const tiers = buildConstraintTiers(preferFacing, deviceProfile, detectedDeviceId);
  let lastError: any = null;

  for (const candidate of tiers) {
    const t0 = performance.now();
    try {
      const stream = await navigator.mediaDevices.getUserMedia(candidate.constraints);
      const durationMs = Math.round(performance.now() - t0);
      attempts.push({ tier: candidate.tier, ok: true, durationMs });

      const track = stream.getVideoTracks()[0];
      const settings = track?.getSettings ? track.getSettings() : {};
      let caps: MediaTrackCapabilities | null = null;
      try {
        caps = track?.getCapabilities ? track.getCapabilities() : null;
      } catch {
        caps = null;
      }

      const width = settings.width || 640;
      const height = settings.height || 480;
      const facingMode = settings.facingMode;
      const deviceId = settings.deviceId || detectedDeviceId;

      const supportedWidthRange =
        caps?.width && typeof caps.width.min === 'number' && typeof caps.width.max === 'number'
          ? ([caps.width.min, caps.width.max] as [number, number])
          : undefined;
      const supportedHeightRange =
        caps?.height && typeof caps.height.min === 'number' && typeof caps.height.max === 'number'
          ? ([caps.height.min, caps.height.max] as [number, number])
          : undefined;
      const supportedFacingModes = Array.isArray((caps as any)?.facingMode)
        ? ((caps as any).facingMode as string[])
        : undefined;

      // Build clean downstream constraints matched to actual hardware capabilities
      const preferredConstraints: MediaTrackConstraints = {
        width: { ideal: width },
        height: { ideal: height },
      };
      if (deviceId) {
        preferredConstraints.deviceId = { ideal: deviceId };
      } else if (facingMode) {
        preferredConstraints.facingMode = { ideal: facingMode };
      }

      const profile: CameraNegotiatedProfile = {
        tier: candidate.tier,
        label: track?.label || 'Camera Device',
        deviceId,
        facingMode,
        width,
        height,
        frameRate: settings.frameRate,
        supportedWidthRange,
        supportedHeightRange,
        supportedFacingModes,
        preferredConstraints,
        deviceCount: Math.max(deviceCount, 1),
        deviceProfile,
      };

      try {
        (window as any).__negotiatedCameraProfile = profile;
      } catch {
        // Ignore window assignment issues
      }

      const rangeSummary =
        supportedWidthRange && supportedHeightRange
          ? ` | supported ${supportedWidthRange[0]}..${supportedWidthRange[1]}x${supportedHeightRange[0]}..${supportedHeightRange[1]}`
          : '';
      log?.(
        'info',
        'Camera Negotiator',
        `Negotiated tier "${candidate.tier}" in ${durationMs}ms -> ${profile.label} (${width}x${height}${
          facingMode ? `, facing=${facingMode}` : ''
        }${rangeSummary})`
      );

      return { stream, profile, attempts };
    } catch (err: any) {
      const durationMs = Math.round(performance.now() - t0);
      attempts.push({
        tier: candidate.tier,
        ok: false,
        durationMs,
        errorName: err?.name,
        constraint: err?.constraint,
        message: err?.message,
      });
      lastError = err;

      // Permission denied or hardware missing/locked won't be cured by lower resolution tiers
      if (
        err?.name === 'NotAllowedError' ||
        err?.name === 'PermissionDeniedError' ||
        err?.name === 'NotFoundError' ||
        err?.name === 'DevicesNotFoundError' ||
        err?.name === 'NotReadableError' ||
        err?.name === 'TrackStartError'
      ) {
        throw err;
      }

      log?.(
        'warn',
        'Camera Negotiator',
        `Tier "${candidate.tier}" declined (${err?.name || 'Error'}${
          err?.constraint ? `: ${err.constraint}` : ''
        }) — trying fallback tier...`
      );
    }
  }

  throw lastError || new Error('All camera constraint negotiation tiers failed.');
}
