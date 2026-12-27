import { FaceAnchorId, ProjectSettings, SceneObject, Vector3Data } from '../../types';

/**
 * Canonical Studio Head Width in meters (~17cm adult cranial breadth).
 * Viewport uses Z-up right-handed coordinates with the face oriented toward -Y (camera side).
 */
export const STUDIO_HEAD_WIDTH_METERS = 0.17;
export const STUDIO_HEAD_HEIGHT_METERS = 0.23;

/**
 * Canonical full-head depth occluder shell (`headOccluder.glb` raw bounds:
 * X [-8.4415, 8.4415], Y [-7.8620, 14.1794], Z [-21.1818, -2.3592]).
 * Normalized so outer width matches the 1.0-unit canonical head (0.17m in studio),
 * crown-to-jaw covers [-0.645, +0.645], and front shell sits slightly behind face-surface
 * anchors/overlays while fully enclosing the ears, temples, and rear skull.
 */
export const STUDIO_HEAD_OCCLUDER_URL = '/models/face/headOccluder.glb';
export const STUDIO_HEAD_OCCLUDER_NORM_SCALE = 0.0585;
export const STUDIO_HEAD_OCCLUDER_NORM_POS: [number, number, number] = [0, -0.185, 0.625];
export const STUDIO_HEAD_OCCLUDER_FALLBACK_SCALE: [number, number, number] = [0.495, 0.64, 0.56];
export const STUDIO_HEAD_OCCLUDER_FALLBACK_POS: [number, number, number] = [0, 0.0, -0.05];

export const FACE_FIT_SCALE_DEFAULT = 1.0;
export const FACE_FIT_SCALE_MIN = 0.75;
export const FACE_FIT_SCALE_MAX = 1.45;

/**
 * Single source of truth for Face AR mode detection across the studio viewport,
 * environment ground-plane suppression, lighting rig, contact shadows, and assets dock.
 */
export function isFaceTrackingMode(
  settings?: Partial<ProjectSettings> | null,
  objects?: Record<string, SceneObject> | null,
  activeSceneTargetType?: string | null
): boolean {
  if (settings?.trackingMode === 'face') return true;
  if (activeSceneTargetType === 'face') return true;
  if (objects) {
    const targetObj = Object.values(objects).find((o) => o && o.type === 'imageTarget');
    if (targetObj?.properties?.targetType === 'face') return true;
  }
  return false;
}

export interface FaceLandmarkDefinition {
  id: FaceAnchorId;
  label: string;
  shortLabel: string;
  /** Z-up local coordinates relative to Face Target origin [0,0,0] with face facing -Y */
  position: Vector3Data;
  /** Default Euler rotation in degrees so planes face forward (-Y) */
  defaultRotation: Vector3Data;
  /** MediaPipe / MindAR 468-point canonical landmark index */
  mindArIndex: number;
  /** Offset from the MindAR node in A-Frame Y-up space */
  aframeOffset: Vector3Data;
  /** Proportional default head-width ratio for auto-scaling */
  defaultWidthRatio: number;
}

/**
 * Canonical facial landmark anchors calibrated against:
 * 1. Exact vertex/raycast measurements on normalized 0.17m `facecap.glb` & `LeePerrySmith.glb`
 * 2. Official MindAR / MediaPipe 468-point anchor indices (#168 eyewear bridge, #10 forehead/hat,
 *    #1 nose tip, #13 lips, #152 chin, #33/#263 eyes, #234/#454 ears).
 */
export const FACE_LANDMARKS: Record<FaceAnchorId, FaceLandmarkDefinition> = {
  head: {
    id: 'head',
    label: 'Full Head Center',
    shortLabel: 'Head',
    position: [0, 0, 0],
    defaultRotation: [0, 0, 0],
    mindArIndex: 168,
    aframeOffset: [0, 0, -0.05],
    defaultWidthRatio: 1.0,
  },
  forehead: {
    id: 'forehead',
    label: 'Forehead / Crown',
    shortLabel: 'Forehead',
    position: [0, -0.0717, 0.068],
    defaultRotation: [0, 0, 0],
    mindArIndex: 10,
    aframeOffset: [0, 0.015, -0.03],
    defaultWidthRatio: 1.32,
  },
  nose: {
    id: 'nose',
    label: 'Nose Bridge / Eyewear',
    shortLabel: 'Bridge',
    position: [0, -0.0857, 0.004],
    defaultRotation: [0, 0, 0],
    mindArIndex: 168,
    aframeOffset: [0, 0.0, 0.0],
    defaultWidthRatio: 0.94,
  },
  noseTip: {
    id: 'noseTip',
    label: 'Nose Tip',
    shortLabel: 'Nose Tip',
    position: [0, -0.1053, -0.0233],
    defaultRotation: [0, 0, 0],
    mindArIndex: 1,
    aframeOffset: [0, 0.0, 0.01],
    defaultWidthRatio: 0.28,
  },
  leftEye: {
    id: 'leftEye',
    label: 'Left Eye',
    shortLabel: 'L Eye',
    position: [-0.0294, -0.0682, 0.004],
    defaultRotation: [0, 0, 0],
    mindArIndex: 33,
    aframeOffset: [0, 0.0, 0.01],
    defaultWidthRatio: 0.34,
  },
  rightEye: {
    id: 'rightEye',
    label: 'Right Eye',
    shortLabel: 'R Eye',
    position: [0.0294, -0.0682, 0.004],
    defaultRotation: [0, 0, 0],
    mindArIndex: 263,
    aframeOffset: [0, 0.0, 0.01],
    defaultWidthRatio: 0.34,
  },
  mouth: {
    id: 'mouth',
    label: 'Mouth / Lips',
    shortLabel: 'Mouth',
    position: [0, -0.0905, -0.0531],
    defaultRotation: [0, 0, 0],
    mindArIndex: 13,
    aframeOffset: [0, 0.0, 0.015],
    defaultWidthRatio: 0.56,
  },
  chin: {
    id: 'chin',
    label: 'Chin / Jawline',
    shortLabel: 'Chin',
    position: [0, -0.0818, -0.0944],
    defaultRotation: [0, 0, 0],
    mindArIndex: 152,
    aframeOffset: [0, 0.0, 0.015],
    defaultWidthRatio: 0.62,
  },
  leftEar: {
    id: 'leftEar',
    label: 'Left Ear',
    shortLabel: 'L Ear',
    position: [-0.085, 0.0322, -0.0013],
    defaultRotation: [0, 0, 0],
    mindArIndex: 234,
    aframeOffset: [-0.012, -0.025, 0.0],
    defaultWidthRatio: 0.24,
  },
  rightEar: {
    id: 'rightEar',
    label: 'Right Ear',
    shortLabel: 'R Ear',
    position: [0.085, 0.0322, -0.0013],
    defaultRotation: [0, 0, 0],
    mindArIndex: 454,
    aframeOffset: [0.012, -0.025, 0.0],
    defaultWidthRatio: 0.24,
  },
};

export const FACE_LANDMARK_LIST: FaceLandmarkDefinition[] = [
  FACE_LANDMARKS.forehead,
  FACE_LANDMARKS.nose,
  FACE_LANDMARKS.noseTip,
  FACE_LANDMARKS.leftEye,
  FACE_LANDMARKS.rightEye,
  FACE_LANDMARKS.mouth,
  FACE_LANDMARKS.chin,
  FACE_LANDMARKS.leftEar,
  FACE_LANDMARKS.rightEar,
  FACE_LANDMARKS.head,
];

export function getFaceLandmark(anchor?: string): FaceLandmarkDefinition {
  if (anchor && anchor in FACE_LANDMARKS) {
    return FACE_LANDMARKS[anchor as FaceAnchorId];
  }
  return FACE_LANDMARKS.head;
}

/**
 * Compute proportional 3D scale for an accessory relative to the 0.17m studio head.
 */
export function computeProportionalFaceScale(
  anchor: FaceAnchorId = 'head',
  headWidthRatio?: number,
  aspectRatio = 1.0,
  isStickerPlane = true
): Vector3Data {
  const lm = getFaceLandmark(anchor);
  const ratio = headWidthRatio ?? lm.defaultWidthRatio;
  const targetWidth = Number((STUDIO_HEAD_WIDTH_METERS * ratio).toFixed(4));
  if (isStickerPlane) {
    const targetHeight = Number((targetWidth / Math.max(0.25, aspectRatio)).toFixed(4));
    return [targetWidth, targetHeight, targetWidth];
  }
  return [targetWidth, targetWidth, targetWidth];
}
