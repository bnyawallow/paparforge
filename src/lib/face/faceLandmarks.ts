import { FaceAnchorId, Vector3Data } from '../../types';

/**
 * Canonical Studio Head Width in meters (~17cm adult cranial breadth).
 * Viewport uses Z-up right-handed coordinates with the face oriented toward -Y (camera side).
 */
export const STUDIO_HEAD_WIDTH_METERS = 0.17;
export const STUDIO_HEAD_HEIGHT_METERS = 0.23;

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

export const FACE_LANDMARKS: Record<FaceAnchorId, FaceLandmarkDefinition> = {
  head: {
    id: 'head',
    label: 'Full Head Center',
    shortLabel: 'Head',
    position: [0, -0.015, 0.01],
    defaultRotation: [90, 0, 0],
    mindArIndex: 1,
    aframeOffset: [0, 0.02, 0.02],
    defaultWidthRatio: 1.05,
  },
  forehead: {
    id: 'forehead',
    label: 'Forehead / Crown',
    shortLabel: 'Forehead',
    position: [0, -0.072, 0.078],
    defaultRotation: [90, 0, 0],
    mindArIndex: 10,
    aframeOffset: [0, 0.03, 0.02],
    defaultWidthRatio: 0.92,
  },
  nose: {
    id: 'nose',
    label: 'Nose Bridge / Eyes',
    shortLabel: 'Bridge',
    position: [0, -0.095, 0.018],
    defaultRotation: [90, 0, 0],
    mindArIndex: 6,
    aframeOffset: [0, 0.0, 0.025],
    defaultWidthRatio: 0.88,
  },
  noseTip: {
    id: 'noseTip',
    label: 'Nose Tip',
    shortLabel: 'Nose Tip',
    position: [0, -0.112, -0.008],
    defaultRotation: [90, 0, 0],
    mindArIndex: 4,
    aframeOffset: [0, 0.0, 0.02],
    defaultWidthRatio: 0.28,
  },
  leftEye: {
    id: 'leftEye',
    label: 'Left Eye / Cheek',
    shortLabel: 'L Eye',
    position: [-0.034, -0.084, 0.022],
    defaultRotation: [90, 0, 0],
    mindArIndex: 33,
    aframeOffset: [0, 0.0, 0.015],
    defaultWidthRatio: 0.34,
  },
  rightEye: {
    id: 'rightEye',
    label: 'Right Eye / Cheek',
    shortLabel: 'R Eye',
    position: [0.034, -0.084, 0.022],
    defaultRotation: [90, 0, 0],
    mindArIndex: 263,
    aframeOffset: [0, 0.0, 0.015],
    defaultWidthRatio: 0.34,
  },
  mouth: {
    id: 'mouth',
    label: 'Mouth / Lips',
    shortLabel: 'Mouth',
    position: [0, -0.088, -0.038],
    defaultRotation: [90, 0, 0],
    mindArIndex: 13,
    aframeOffset: [0, 0.0, 0.02],
    defaultWidthRatio: 0.56,
  },
  chin: {
    id: 'chin',
    label: 'Chin / Jawline',
    shortLabel: 'Chin',
    position: [0, -0.072, -0.082],
    defaultRotation: [90, 0, 0],
    mindArIndex: 152,
    aframeOffset: [0, 0.0, 0.02],
    defaultWidthRatio: 0.62,
  },
  leftEar: {
    id: 'leftEar',
    label: 'Left Ear',
    shortLabel: 'L Ear',
    position: [-0.092, -0.004, 0.006],
    defaultRotation: [90, 0, 0],
    mindArIndex: 234,
    aframeOffset: [-0.015, -0.01, 0.0],
    defaultWidthRatio: 0.32,
  },
  rightEar: {
    id: 'rightEar',
    label: 'Right Ear',
    shortLabel: 'R Ear',
    position: [0.092, -0.004, 0.006],
    defaultRotation: [90, 0, 0],
    mindArIndex: 454,
    aframeOffset: [0.015, -0.01, 0.0],
    defaultWidthRatio: 0.32,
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
 * Compute proportional 3D scale for a sticker or accessory relative to the 0.17m studio head.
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
    // Plane geometry is rotated 90deg on X so X = width, Y = height in local plane space (Z is thickness)
    return [targetWidth, targetHeight, targetWidth];
  }
  return [targetWidth, targetWidth, targetWidth];
}
