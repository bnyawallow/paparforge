import { FACE_STICKER_CATALOG } from '../face/faceStickerCatalog';
import { Real3DAsset } from './types';

/**
 * Self-contained 112+ 2D & 3D hybrid sticker packs for Face AR experiences.
 * Every asset renders crisp procedural SVG artwork, snaps to its facial landmark
 * on the -Y facial plane, and scales proportionally to the 0.17m studio head.
 */
export const FACE_TRACKING_ASSETS: Real3DAsset[] = FACE_STICKER_CATALOG;
