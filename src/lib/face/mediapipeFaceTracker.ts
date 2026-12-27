import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import * as THREE from 'three';

export const MEDIAPIPE_VISION_VERSION = '1.5.0';
export const MEDIAPIPE_LOCAL_BUNDLE_URL = '/mediapipe/vision_bundle.mjs';
export const MEDIAPIPE_CDN_BUNDLE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VISION_VERSION}/vision_bundle.mjs`;
export const MEDIAPIPE_LOCAL_WASM_URL = '/mediapipe/wasm';
export const MEDIAPIPE_CDN_WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VISION_VERSION}/wasm`;
export const MEDIAPIPE_LOCAL_MODEL_URL = '/mediapipe/face_landmarker.task';
export const MEDIAPIPE_CDN_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export interface LiveMediaPipeFaceState {
  /** True while Simulator webcam MediaPipe FaceLandmarker is actively running */
  active: boolean;
  /** True when a face is currently detected in the webcam frame */
  detected: boolean;
  /** True once at least one valid pose matrix has been solved */
  hasPose: boolean;
  /** Solved head position in Studio Z-up meters */
  position: THREE.Vector3;
  /** Solved head orientation in Studio Z-up coordinates */
  quaternion: THREE.Quaternion;
  /** Proportional head scale multiplier relative to canonical 0.17m Studio bust */
  scale: number;
  /** Optional ARKit blendshape scores keyed by categoryName */
  blendshapes: Record<string, number>;
  /** Last timestamp (ms) a valid face frame was processed */
  lastSeenMs: number;
  /** Active MediaPipe delegate for diagnostics */
  delegate: 'GPU' | 'CPU' | '';
}

export const liveMediaPipeFaceState: LiveMediaPipeFaceState = {
  active: false,
  detected: false,
  hasPose: false,
  position: new THREE.Vector3(0, 0, 0),
  quaternion: new THREE.Quaternion(),
  scale: 1,
  blendshapes: {},
  lastSeenMs: 0,
  delegate: '',
};

export function resetLiveMediaPipeFaceState(): void {
  liveMediaPipeFaceState.active = false;
  liveMediaPipeFaceState.detected = false;
  liveMediaPipeFaceState.hasPose = false;
  liveMediaPipeFaceState.position.set(0, 0, 0);
  liveMediaPipeFaceState.quaternion.identity();
  liveMediaPipeFaceState.scale = 1;
  liveMediaPipeFaceState.blendshapes = {};
  liveMediaPipeFaceState.lastSeenMs = 0;
  liveMediaPipeFaceState.delegate = '';
}

async function resolveWasmFileset(log?: (msg: string) => void) {
  try {
    return await FilesetResolver.forVisionTasks(MEDIAPIPE_LOCAL_WASM_URL);
  } catch (localErr) {
    log?.(`Local MediaPipe WASM fallback to CDN (${(localErr as Error)?.message || 'unavailable'})`);
    return await FilesetResolver.forVisionTasks(MEDIAPIPE_CDN_WASM_URL);
  }
}

async function resolveModelAssetPath(): Promise<string> {
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const res = await fetch(MEDIAPIPE_LOCAL_MODEL_URL, { method: 'HEAD' });
      if (res.ok) return MEDIAPIPE_LOCAL_MODEL_URL;
    } catch {
      // Fallback to official Google Storage model URL
    }
  }
  return MEDIAPIPE_CDN_MODEL_URL;
}

export async function createMediaPipeFaceLandmarker(options?: {
  onStatus?: (msg: string) => void;
  forceDelegate?: 'GPU' | 'CPU';
  minConfidence?: number;
}): Promise<{ landmarker: FaceLandmarker; delegate: 'GPU' | 'CPU' }> {
  const vision = await resolveWasmFileset(options?.onStatus);
  const modelAssetPath = await resolveModelAssetPath();
  const minConf = options?.minConfidence ?? 0.42;

  const createWithDelegate = async (delegate: 'GPU' | 'CPU') => {
    return FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate,
      },
      runningMode: 'VIDEO',
      numFaces: 1,
      minFaceDetectionConfidence: minConf,
      minFacePresenceConfidence: minConf,
      minTrackingConfidence: minConf,
      outputFacialTransformationMatrixes: true,
      outputFaceBlendshapes: true,
    });
  };

  if (options?.forceDelegate === 'CPU') {
    options?.onStatus?.('Initializing MediaPipe FaceLandmarker (CPU mode)…');
    const landmarker = await createWithDelegate('CPU');
    return { landmarker, delegate: 'CPU' };
  }

  try {
    options?.onStatus?.('Initializing MediaPipe FaceLandmarker (GPU)…');
    const landmarker = await createWithDelegate('GPU');
    return { landmarker, delegate: 'GPU' };
  } catch (gpuErr) {
    options?.onStatus?.(
      `GPU delegate unavailable (${(gpuErr as Error)?.message || 'fallback'}), switching to CPU…`
    );
    const landmarker = await createWithDelegate('CPU');
    return { landmarker, delegate: 'CPU' };
  }
}

const _tmpMatrix = new THREE.Matrix4();
const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();

/**
 * Converts a MediaPipe `facialTransformationMatrixes[0].data` array (Y-up cm)
 * into Studio Z-up meters relative to the Simulator preview camera at [0, -0.48, 0.01].
 */
export function updateLiveFacePoseFromMatrix(
  matrixData: ArrayLike<number>,
  mirrored = true
): { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number } {
  _tmpMatrix.fromArray(matrixData as number[]);
  _tmpMatrix.decompose(_tmpPos, _tmpQuat, _tmpScale);

  // Convert centimeters to meters
  _tmpPos.multiplyScalar(0.01);

  if (mirrored) {
    _tmpPos.x = -_tmpPos.x;
    _tmpQuat.y = -_tmpQuat.y;
    _tmpQuat.z = -_tmpQuat.z;
  }

  // Convert MediaPipe Y-up camera space (looking -Z) into Studio Z-up space (camera at [0, -0.48, 0.01] looking +Y)
  const studioPos = new THREE.Vector3(
    THREE.MathUtils.clamp(_tmpPos.x, -0.45, 0.45),
    THREE.MathUtils.clamp(-0.48 - _tmpPos.z, -0.35, 0.55),
    THREE.MathUtils.clamp(0.01 + _tmpPos.y, -0.35, 0.45)
  );

  // Map Y-up orientation (face +Z) -> Studio Z-up orientation (face -Y)
  const studioQuat = new THREE.Quaternion(_tmpQuat.x, -_tmpQuat.z, _tmpQuat.y, _tmpQuat.w).normalize();
  const normalizedScale = THREE.MathUtils.clamp(_tmpScale.x || 1, 0.55, 1.85);

  return {
    position: studioPos,
    quaternion: studioQuat,
    scale: normalizedScale,
  };
}
