import { FaceAnchorId, SceneObject } from '../../types';
import { FaceSubCollection, Real3DAsset } from '../assets/types';
import { getFaceLandmark } from './faceLandmarks';
import { buildFaceAssetCardThumb, buildFaceMaskDataUrl, FaceMaskKind } from './faceMaskGenerator';
import type { FaceWearableKind } from '../../components/viewport/face/FaceWearable3D';
import type { FaceEffectKind } from '../../components/viewport/face/FaceEffect3D';
import type { FaceExpressionTrigger } from './faceExpressionTrigger';

export type FaceAssetSourceType = 'glb' | 'wearable3d' | 'faceMask' | 'beauty' | 'faceEffect';

export interface FaceStickerSpec {
  id: string;
  name: string;
  subCategory: FaceSubCollection;
  description: string;
  badge: string;
  icon: string;
  sourceType: FaceAssetSourceType;
  modelUrl?: string;
  thumbnailUrl?: string;
  fileSizeBytes?: number;
  sourceLabel: string;
  anchor: FaceAnchorId;
  headWidthRatio: number;
  position: [number, number, number];
  rotation: [number, number, number];
  orientationMode?: 'auto' | 'y-up' | 'z-up' | 'x-neg-90' | 'flip-y';
  primary: string;
  secondary?: string;
  accent?: string;
  finishPreset?: 'matte' | 'glossy' | 'metallic' | 'neon';
  wearableKind?: FaceWearableKind;
  effectKind?: FaceEffectKind;
  maskKind?: FaceMaskKind;
  expressionTrigger?: FaceExpressionTrigger;
  opacity?: number;
  tags: string[];
}

export const FACE_SUB_COLLECTIONS: FaceSubCollection[] = [
  'Eyewear & Visors',
  'Crowns & Headwear',
  'Ears & Horns',
  'Earrings & Ear FX',
  'Masks & Half-Masks',
  'Beauty & Makeup',
  'FX & Auras',
];

function formatBytes(bytes: number): string {
  const kb = bytes / 1024;
  return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${Math.round(kb)} KB`;
}

function makeFaceAsset(spec: FaceStickerSpec): Real3DAsset {
  const lm = getFaceLandmark(spec.anchor);
  const secondary = spec.secondary || '#334155';
  const accent = spec.accent || '#60a5fa';

  let thumbnailUrl = spec.thumbnailUrl || '';
  let maskDataUrl = '';

  if ((spec.sourceType === 'faceMask' || spec.sourceType === 'beauty') && spec.maskKind) {
    maskDataUrl = buildFaceMaskDataUrl(spec.maskKind, spec.primary, secondary, accent);
    thumbnailUrl = maskDataUrl;
  } else if (!thumbnailUrl) {
    thumbnailUrl = buildFaceAssetCardThumb(spec.wearableKind || spec.effectKind || spec.id, spec.primary, secondary, accent, spec.icon);
  }

  const badge =
    spec.sourceType === 'glb' && spec.fileSizeBytes
      ? formatBytes(spec.fileSizeBytes)
      : spec.badge;

  return {
    id: spec.id,
    name: spec.name,
    category: 'Face Tracking & Masks',
    subCategory: spec.subCategory,
    description: spec.description,
    badge,
    badgeColor:
      spec.sourceType === 'glb'
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : spec.sourceType === 'faceEffect'
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : spec.sourceType === 'beauty'
        ? 'bg-pink-500/15 text-pink-300 border-pink-500/30'
        : 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    icon: spec.icon,
    thumbnailUrl,
    modelUrl: spec.modelUrl || '',
    previewColor: spec.primary,
    tags: [
      ...spec.tags,
      spec.sourceType,
      spec.subCategory.toLowerCase(),
      spec.anchor.toLowerCase(),
      spec.sourceLabel.toLowerCase(),
      ...(spec.expressionTrigger && spec.expressionTrigger !== 'always' ? [spec.expressionTrigger.toLowerCase()] : []),
    ],
    categoryProportionFactor: spec.headWidthRatio,
    maxPlacementPercent: 140,
    faceAnchor: spec.anchor,
    stickerMode: '3d-hybrid',
    finishPreset: spec.finishPreset || 'metallic',
    headWidthRatio: spec.headWidthRatio,
    aspectRatio: 1,
    createObject: (objId: string): SceneObject => ({
      id: objId,
      name: spec.name,
      type: 'model',
      position: [...spec.position] as [number, number, number],
      rotation: [...spec.rotation] as [number, number, number],
      scale: [1, 1, 1],
      visible: true,
      children: [],
      parentId: null,
      tags: [...spec.tags, 'face-asset', spec.sourceType],
      properties: {
        url: spec.modelUrl || '',
        modelUrl: spec.modelUrl || '',
        thumbnailUrl,
        fileSizeBytes: spec.fileSizeBytes,
        sourceLabel: spec.sourceLabel,
        sourceType: spec.sourceType,
        isFaceWearable: true,
        faceAnchor: spec.anchor,
        mindArAnchorIndex: lm.mindArIndex,
        faceWidthRatio: spec.headWidthRatio,
        headWidthRatio: spec.headWidthRatio,
        orientationMode: spec.orientationMode || 'auto',
        subCategory: spec.subCategory,
        scaledProportionally: true,
        color: spec.primary,
        secondaryColor: secondary,
        accentColor: accent,
        finishPreset: spec.finishPreset || 'metallic',
        ...(spec.wearableKind ? { faceWearableKind: spec.wearableKind } : {}),
        ...(spec.effectKind ? { faceEffectKind: spec.effectKind } : {}),
        ...(spec.maskKind ? { faceMaskKind: spec.maskKind, maskTextureUrl: maskDataUrl, opacity: spec.opacity ?? 0.9 } : {}),
        ...(spec.expressionTrigger ? { faceExpressionTrigger: spec.expressionTrigger } : {}),
      },
    }),
  };
}

// Calibrated anchor spawn helpers (Z-up, face toward -Y, 0.17m studio head)
const P_BRIDGE: [number, number, number] = [0, -0.095, 0.004];
const P_CROWN: [number, number, number] = [0, -0.015, 0.088];
const P_FOREHEAD: [number, number, number] = [0, -0.072, 0.068];
const P_NOSE_TIP: [number, number, number] = [0, -0.109, -0.023];
const P_MOUTH: [number, number, number] = [0, -0.096, -0.048];
const P_HEAD: [number, number, number] = [0, 0, 0];
const P_L_EAR: [number, number, number] = [-0.088, 0.026, -0.008];
const P_R_EAR: [number, number, number] = [0.088, 0.026, -0.008];
const P_R_EYE: [number, number, number] = [0.032, -0.092, 0.004];

function eyewear(
  id: string,
  name: string,
  kind: FaceWearableKind,
  primary: string,
  secondary: string,
  accent: string,
  finish: 'matte' | 'glossy' | 'metallic' | 'neon',
  icon: string,
  tags: string[],
  pos: [number, number, number] = P_BRIDGE,
  anchor: FaceAnchorId = 'nose'
): FaceStickerSpec {
  return {
    id,
    name,
    subCategory: 'Eyewear & Visors',
    description: `${name} sculpted 3D eyewear auto-fitted to Nose Bridge #168.`,
    badge: '3D',
    icon,
    sourceType: 'wearable3d',
    sourceLabel: 'Sculpted 3D',
    anchor,
    headWidthRatio: 0.94,
    position: pos,
    rotation: [0, 0, 0],
    primary,
    secondary,
    accent,
    finishPreset: finish,
    wearableKind: kind,
    tags: ['eyewear', 'glasses', ...tags],
  };
}

function headwear(
  id: string,
  name: string,
  kind: FaceWearableKind,
  primary: string,
  secondary: string,
  accent: string,
  finish: 'matte' | 'glossy' | 'metallic' | 'neon',
  icon: string,
  tags: string[],
  pos: [number, number, number] = P_CROWN,
  ratio = 1.15
): FaceStickerSpec {
  return {
    id,
    name,
    subCategory: 'Crowns & Headwear',
    description: `${name} sculpted 3D headwear auto-fitted to Forehead/Crown #10.`,
    badge: '3D',
    icon,
    sourceType: 'wearable3d',
    sourceLabel: 'Sculpted 3D',
    anchor: 'forehead',
    headWidthRatio: ratio,
    position: pos,
    rotation: [0, 0, 0],
    primary,
    secondary,
    accent,
    finishPreset: finish,
    wearableKind: kind,
    tags: ['headwear', ...tags],
  };
}

function earItem(
  id: string,
  name: string,
  kind: FaceWearableKind,
  anchor: FaceAnchorId,
  pos: [number, number, number],
  primary: string,
  secondary: string,
  accent: string,
  finish: 'matte' | 'glossy' | 'metallic' | 'neon',
  icon: string,
  tags: string[]
): FaceStickerSpec {
  return {
    id,
    name,
    subCategory: 'Earrings & Ear FX',
    description: `${name} sculpted 3D ear accessory snapped to ${anchor === 'leftEar' ? 'Left Ear #234' : 'Right Ear #454'}.`,
    badge: '3D',
    icon,
    sourceType: 'wearable3d',
    sourceLabel: 'Sculpted 3D',
    anchor,
    headWidthRatio: 0.28,
    position: pos,
    rotation: [0, 0, 0],
    primary,
    secondary,
    accent,
    finishPreset: finish,
    wearableKind: kind,
    tags: ['earring', 'jewelry', ...tags],
  };
}

function faceMask(
  id: string,
  name: string,
  maskKind: FaceMaskKind,
  primary: string,
  secondary: string,
  accent: string,
  icon: string,
  opacity: number,
  tags: string[],
  isBeauty = false
): FaceStickerSpec {
  return {
    id,
    name,
    subCategory: isBeauty ? 'Beauty & Makeup' : 'Masks & Half-Masks',
    description: isBeauty
      ? `${name} UV beauty overlay mapped directly onto the animated face mesh.`
      : `${name} Snapchat-style full-face UV mask that bends with all 52 expressions.`,
    badge: isBeauty ? 'Beauty' : 'Mask',
    icon,
    sourceType: isBeauty ? 'beauty' : 'faceMask',
    sourceLabel: isBeauty ? 'Beauty Filter' : 'Face Mask',
    anchor: 'head',
    headWidthRatio: 1.0,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    primary,
    secondary,
    accent,
    maskKind,
    opacity,
    tags: [isBeauty ? 'beauty' : 'mask', 'snapchat', ...tags],
  };
}

function faceFx(
  id: string,
  name: string,
  effectKind: FaceEffectKind,
  primary: string,
  secondary: string,
  accent: string,
  icon: string,
  trigger: FaceExpressionTrigger,
  tags: string[]
): FaceStickerSpec {
  return {
    id,
    name,
    subCategory: 'FX & Auras',
    description: `${name} live animated effect${trigger !== 'always' ? ` (triggers on ${trigger})` : ''}.`,
    badge: trigger === 'always' ? 'FX' : trigger,
    icon,
    sourceType: 'faceEffect',
    sourceLabel: 'Live FX',
    anchor: 'head',
    headWidthRatio: 1.2,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    primary,
    secondary,
    accent,
    effectKind,
    expressionTrigger: trigger,
    tags: ['fx', 'effect', 'animated', ...tags],
  };
}

/**
 * 96+ Face AR Assets combining verified local GitHub GLBs, sculpted multi-part 3D wearables,
 * frontal-UV Snapchat-style full-face masks, beauty filters, and animated expression-reactive FX.
 */
const SPECS: FaceStickerSpec[] = [
  // ======================== 1. VERIFIED LOCAL GITHUB GLBs (8) ========================
  {
    id: 'fw-mindar-glasses',
    name: 'Classic Optical Frames',
    subCategory: 'Eyewear & Visors',
    description: 'Lightweight MindAR optical glasses GLB (31 KB) fitted to Bridge #168.',
    badge: '31 KB',
    icon: '👓',
    sourceType: 'glb',
    modelUrl: '/models/facewear/glasses.glb',
    thumbnailUrl: '/models/thumbnails/facewear/glasses.png',
    fileSizeBytes: 31980,
    sourceLabel: 'MindAR GLB',
    anchor: 'nose',
    headWidthRatio: 0.94,
    position: [0, -0.011, -0.011],
    rotation: [0, 0, 0],
    primary: '#1e293b',
    tags: ['glasses', 'optical', 'glb', 'mindar'],
  },
  {
    id: 'fw-khronos-sunglasses',
    name: 'Khronos Aviator Shades',
    subCategory: 'Eyewear & Visors',
    description: 'PBR transmissive sunglasses GLB from Khronos glTF Sample Assets.',
    badge: '362 KB',
    icon: '🕶️',
    sourceType: 'glb',
    modelUrl: '/models/verified/sunglasses.glb',
    thumbnailUrl: '/models/thumbnails/sunglasses.jpg',
    fileSizeBytes: 371188,
    sourceLabel: 'Khronos GLB',
    anchor: 'nose',
    headWidthRatio: 0.94,
    position: [0, -0.016, -0.032],
    rotation: [0, 0, 0],
    primary: '#1d4ed8',
    tags: ['sunglasses', 'aviator', 'glb', 'khronos'],
  },
  {
    id: 'fw-mindar-glasses2',
    name: 'Designer Accent Shades',
    subCategory: 'Eyewear & Visors',
    description: 'Sculpted multi-part fashion sunglasses GLB from MindAR.',
    badge: '2.82 MB',
    icon: '🕶️',
    sourceType: 'glb',
    modelUrl: '/models/facewear/glasses2.glb',
    thumbnailUrl: '/models/thumbnails/facewear/glasses2.png',
    fileSizeBytes: 2962008,
    sourceLabel: 'MindAR GLB',
    anchor: 'nose',
    headWidthRatio: 0.98,
    position: [0, -0.012, -0.014],
    rotation: [0, 0, -90],
    primary: '#334155',
    tags: ['glasses', 'designer', 'glb', 'mindar'],
  },
  {
    id: 'fw-mindar-hat',
    name: 'Wide-Brim Studio Hat',
    subCategory: 'Crowns & Headwear',
    description: 'Stylized wide-brim hat GLB from MindAR (403 KB).',
    badge: '403 KB',
    icon: '🎩',
    sourceType: 'glb',
    modelUrl: '/models/facewear/hat.glb',
    thumbnailUrl: '/models/thumbnails/facewear/hat.png',
    fileSizeBytes: 413028,
    sourceLabel: 'MindAR GLB',
    anchor: 'forehead',
    headWidthRatio: 1.38,
    position: [0, 0.008, 0.078],
    rotation: [0, 0, 0],
    primary: '#475569',
    tags: ['hat', 'brim', 'glb', 'mindar'],
  },
  {
    id: 'fw-mindar-hat2',
    name: 'Structured Street Cap',
    subCategory: 'Crowns & Headwear',
    description: 'Textured peaked cap GLB from MindAR (302 KB).',
    badge: '302 KB',
    icon: '🧢',
    sourceType: 'glb',
    modelUrl: '/models/facewear/hat2.glb',
    thumbnailUrl: '/models/thumbnails/facewear/hat2.png',
    fileSizeBytes: 309568,
    sourceLabel: 'MindAR GLB',
    anchor: 'forehead',
    headWidthRatio: 1.32,
    position: [0, 0.01, 0.068],
    rotation: [0, 0, 0],
    primary: '#dc2626',
    tags: ['cap', 'hat', 'glb', 'mindar'],
  },
  {
    id: 'fw-mindar-earring-left',
    name: 'Pearl Drop Earring (L)',
    subCategory: 'Earrings & Ear FX',
    description: 'MindAR pearl drop earring GLB snapped to Left Ear #234.',
    badge: '1.60 MB',
    icon: '💎',
    sourceType: 'glb',
    modelUrl: '/models/facewear/earring.glb',
    thumbnailUrl: '/models/thumbnails/facewear/earring.png',
    fileSizeBytes: 1673072,
    sourceLabel: 'MindAR GLB',
    anchor: 'leftEar',
    headWidthRatio: 0.24,
    position: [-0.088, 0.02, -0.052],
    rotation: [0, 0, 0],
    primary: '#e2e8f0',
    tags: ['earring', 'pearl', 'glb', 'mindar'],
  },
  {
    id: 'fw-mindar-earring-right',
    name: 'Pearl Drop Earring (R)',
    subCategory: 'Earrings & Ear FX',
    description: 'MindAR pearl drop earring GLB snapped to Right Ear #454.',
    badge: '1.60 MB',
    icon: '💎',
    sourceType: 'glb',
    modelUrl: '/models/facewear/earring.glb',
    thumbnailUrl: '/models/thumbnails/facewear/earring.png',
    fileSizeBytes: 1673072,
    sourceLabel: 'MindAR GLB',
    anchor: 'rightEar',
    headWidthRatio: 0.24,
    position: [0.088, 0.02, -0.052],
    rotation: [0, 0, 0],
    primary: '#e2e8f0',
    tags: ['earring', 'pearl', 'glb', 'mindar'],
  },
  {
    id: 'fw-three-nefertiti',
    name: 'Nefertiti Royal Mask',
    subCategory: 'Masks & Half-Masks',
    description: 'Sculpted museum bust & headdress mesh GLB from Three.js.',
    badge: '1.18 MB',
    icon: '🗿',
    sourceType: 'glb',
    modelUrl: '/models/verified/nefertiti.glb',
    fileSizeBytes: 1233240,
    sourceLabel: 'Three.js GLB',
    anchor: 'head',
    headWidthRatio: 1.24,
    position: [0, 0.012, -0.105],
    rotation: [0, 0, 180],
    primary: '#a16207',
    tags: ['mask', 'sculpture', 'glb', 'threejs'],
  },

  // ======================== 2. SCULPTED 3D EYEWEAR (20) ========================
  eyewear('w-aviator-gold', '24K Gold Aviators', 'aviator_glasses', '#d97706', '#f59e0b', '#fef08a', 'metallic', '🕶️', ['aviator', 'gold']),
  eyewear('w-aviator-ice', 'Polarized Ice Aviators', 'aviator_glasses', '#0284c7', '#cbd5e1', '#e0f2fe', 'metallic', '🕶️', ['aviator', 'blue', 'silver']),
  eyewear('w-aviator-rose', 'Sunset Rose Aviators', 'aviator_glasses', '#e11d48', '#fda4af', '#ffe4e6', 'metallic', '🕶️', ['aviator', 'rose', 'pink']),
  eyewear('w-wayfarer-noir', 'Noir Studio Wayfarers', 'wayfarer_glasses', '#18181b', '#09090b', '#e2e8f0', 'glossy', '🕶️', ['wayfarer', 'black']),
  eyewear('w-wayfarer-tortoise', 'Tortoise Wayfarers', 'wayfarer_glasses', '#78350f', '#451a03', '#f59e0b', 'glossy', '🕶️', ['wayfarer', 'brown', 'retro']),
  eyewear('w-wayfarer-cobalt', 'Cobalt Acetate Shades', 'wayfarer_glasses', '#1d4ed8', '#0f172a', '#93c5fd', 'glossy', '🕶️', ['wayfarer', 'blue']),
  eyewear('w-round-rose', '70s Rose Round Specs', 'round_glasses', '#fb7185', '#f59e0b', '#fde047', 'metallic', '👓', ['round', 'retro', 'rose']),
  eyewear('w-round-gold', 'Wire Gold Reading Specs', 'round_glasses', '#e2e8f0', '#eab308', '#fef08a', 'metallic', '👓', ['round', 'gold', 'clear']),
  eyewear('w-round-emerald', 'Emerald Tint Specs', 'round_glasses', '#10b981', '#1e293b', '#6ee7b7', 'metallic', '👓', ['round', 'green']),
  eyewear('w-cateye-crimson', 'Crimson Cat-Eye', 'cateye_glasses', '#be123c', '#0f172a', '#fda4af', 'glossy', '👓', ['cateye', 'red', 'glam']),
  eyewear('w-cateye-emerald', 'Emerald Chic Cat-Eye', 'cateye_glasses', '#059669', '#064e3b', '#fde047', 'glossy', '👓', ['cateye', 'green']),
  eyewear('w-cateye-pearl', 'Pearl Ivory Cat-Eye', 'cateye_glasses', '#f8fafc', '#334155', '#e2e8f0', 'glossy', '👓', ['cateye', 'white']),
  eyewear('w-heart-pink', 'Neon Pink Heart Shades', 'heart_glasses', '#ec4899', '#f472b6', '#fdf2f8', 'glossy', '💖', ['heart', 'pink', 'party']),
  eyewear('w-heart-ruby', 'Ruby Love Heart Shades', 'heart_glasses', '#dc2626', '#7f1d1d', '#fecaca', 'glossy', '❤️', ['heart', 'red']),
  eyewear('w-star-gold', 'Starburst Gold Shades', 'star_glasses', '#facc15', '#b45309', '#fef08a', 'metallic', '⭐', ['star', 'gold', 'party']),
  eyewear('w-star-cyan', 'Cyber Star Shades', 'star_glasses', '#06b6d4', '#1d4ed8', '#a5f3fc', 'neon', '⭐', ['star', 'cyan', 'neon']),
  eyewear('w-pixel-classic', '8-Bit Pixel Shades', 'pixel_glasses', '#09090b', '#27272a', '#ffffff', 'glossy', '🕶️', ['pixel', 'meme', 'retro']),
  eyewear('w-visor-cyan', 'Cyber Cyan HUD Visor', 'cyber_visor', '#06b6d4', '#1d4ed8', '#67e8f9', 'neon', '🥽', ['visor', 'cyber', 'neon']),
  eyewear('w-visor-magenta', 'Synthwave HUD Visor', 'cyber_visor', '#ec4899', '#7c3aed', '#f9a8d4', 'neon', '🥽', ['visor', 'synthwave', 'neon']),
  eyewear('w-ski-aurora', 'Aurora Ski Goggles', 'ski_goggles', '#22d3ee', '#1e293b', '#c084fc', 'glossy', '🥽', ['goggles', 'ski', 'winter']),
  eyewear('w-monocle-brass', 'Steampunk Brass Monocle', 'monocle', '#fef08a', '#d97706', '#fbbf24', 'metallic', '🧐', ['monocle', 'brass'], P_R_EYE, 'rightEye'),

  // ======================== 3. HEADWEAR, CROWNS & HALOS (15) ========================
  headwear('w-crown-gold', 'Imperial Gold Crown', 'royal_crown', '#facc15', '#dc2626', '#fef08a', 'metallic', '👑', ['crown', 'gold', 'royal'], P_CROWN),
  headwear('w-crown-obsidian', 'Dark Sovereign Crown', 'royal_crown', '#334155', '#8b5cf6', '#c084fc', 'metallic', '👑', ['crown', 'dark', 'gothic'], P_CROWN),
  headwear('w-crown-cobalt', 'Royal Cobalt Crown', 'royal_crown', '#1d4ed8', '#38bdf8', '#facc15', 'metallic', '👑', ['crown', 'blue', 'royal'], P_CROWN),
  headwear('w-tiara-crystal', 'Crystal Diamond Tiara', 'tiara', '#e2e8f0', '#38bdf8', '#ffffff', 'metallic', '👸', ['tiara', 'crystal', 'bridal'], [0, -0.04, 0.082]),
  headwear('w-tiara-rosegold', 'Rose Gold Tiara', 'tiara', '#fda4af', '#e11d48', '#ffe4e6', 'metallic', '👸', ['tiara', 'rosegold'], [0, -0.04, 0.082]),
  headwear('w-halo-gold', 'Gold Angel Halo', 'angel_halo', '#facc15', '#f59e0b', '#fef08a', 'neon', '😇', ['halo', 'angel', 'gold'], [0, 0, 0.135]),
  headwear('w-halo-cyan', 'Cyber Orbit Halo', 'angel_halo', '#22d3ee', '#2563eb', '#a5f3fc', 'neon', '💫', ['halo', 'cyber', 'cyan'], [0, 0, 0.135]),
  headwear('w-halo-pink', 'Rose Glow Halo', 'angel_halo', '#f472b6', '#db2777', '#fce7f3', 'neon', '😇', ['halo', 'pink'], [0, 0, 0.135]),
  headwear('w-laurel-gold', 'Golden Laurel Wreath', 'laurel_wreath', '#eab308', '#a16207', '#fef08a', 'metallic', '🌿', ['laurel', 'roman', 'gold'], [0, -0.01, 0.056]),
  headwear('w-flower-spring', 'Spring Rose Crown', 'flower_crown', '#fb7185', '#f472b6', '#fde047', 'matte', '🌸', ['flower', 'floral', 'boho'], [0, -0.01, 0.058]),
  headwear('w-flower-lavender', 'Lavender Blossom Crown', 'flower_crown', '#a78bfa', '#c084fc', '#fde68a', 'matte', '💐', ['flower', 'lavender'], [0, -0.01, 0.058]),
  headwear('w-wizard-indigo', 'Starlight Wizard Hat', 'wizard_hat', '#312e81', '#1e1b4b', '#facc15', 'matte', '🧙', ['wizard', 'magic', 'hat'], [0, 0.01, 0.085], 1.45),
  headwear('w-tophat-silk', 'Formal Silk Top Hat', 'top_hat', '#18181b', '#be123c', '#e4e4e7', 'glossy', '🎩', ['tophat', 'formal', 'hat'], [0, 0.01, 0.088], 1.3),
  headwear('w-cowboy-tan', 'Rancher Cowboy Hat', 'cowboy_hat', '#92400e', '#451a03', '#facc15', 'matte', '🤠', ['cowboy', 'western', 'hat'], [0, 0.01, 0.082], 1.48),
  headwear('w-party-confetti', 'Birthday Party Cone', 'party_cone', '#ec4899', '#facc15', '#38bdf8', 'glossy', '🎉', ['party', 'birthday', 'hat'], [0, -0.01, 0.088]),

  // ======================== 4. EARS, HORNS & AUDIO (12) ========================
  headwear('w-cat-neko', 'Neko Black Cat Ears', 'cat_ears', '#18181b', '#f472b6', '#52525b', 'glossy', '🐱', ['cat', 'neko', 'ears'], [0, 0.01, 0.045]),
  headwear('w-cat-white', 'Snow Angel Cat Ears', 'cat_ears', '#f8fafc', '#fda4af', '#e2e8f0', 'matte', '🐱', ['cat', 'white', 'ears'], [0, 0.01, 0.045]),
  headwear('w-cat-cyber', 'Cyber Neon Cat Ears', 'cat_ears', '#0284c7', '#22d3ee', '#67e8f9', 'neon', '🐱', ['cat', 'cyber', 'neon'], [0, 0.01, 0.045]),
  headwear('w-fox-kitsune', 'Kitsune Fox Ears', 'fox_ears', '#f97316', '#f8fafc', '#18181b', 'matte', '🦊', ['fox', 'kitsune', 'ears'], [0, 0.01, 0.045]),
  headwear('w-bunny-pastel', 'Pastel Bunny Ears', 'bunny_ears', '#f8fafc', '#f9a8d4', '#f472b6', 'matte', '🐰', ['bunny', 'cute', 'ears'], [0, 0.01, 0.045]),
  headwear('w-bunny-midnight', 'Midnight Velvet Bunny', 'bunny_ears', '#18181b', '#a855f7', '#c084fc', 'glossy', '🐰', ['bunny', 'dark', 'ears'], [0, 0.01, 0.045]),
  headwear('w-bear-cocoa', 'Teddy Bear Ears', 'bear_ears', '#78350f', '#fde68a', '#92400e', 'matte', '🐻', ['bear', 'cute', 'ears'], [0, 0.01, 0.045]),
  headwear('w-bear-panda', 'Panda Bear Ears', 'bear_ears', '#18181b', '#f8fafc', '#334155', 'matte', '🐼', ['panda', 'bear', 'ears'], [0, 0.01, 0.045]),
  headwear('w-horns-crimson', 'Crimson Devil Horns', 'devil_horns', '#dc2626', '#7f1d1d', '#fca5a5', 'glossy', '😈', ['devil', 'horns', 'red'], P_FOREHEAD),
  headwear('w-horns-neon', 'Ultraviolet Devil Horns', 'devil_horns', '#a855f7', '#4c1d95', '#e9d5ff', 'neon', '😈', ['devil', 'horns', 'neon'], P_FOREHEAD),
  headwear('w-unicorn-pearl', 'Iridescent Unicorn Horn', 'unicorn_horn', '#f9a8d4', '#facc15', '#38bdf8', 'glossy', '🦄', ['unicorn', 'horn', 'magic'], [0, -0.056, 0.072]),
  headwear('w-headphones-studio', 'Studio LED Headphones', 'headphones', '#1e293b', '#334155', '#38bdf8', 'metallic', '🎧', ['headphones', 'music', 'audio'], [0, 0.01, 0.01]),

  // ======================== 5. EARRINGS & JAW PROPS (15) ========================
  earItem('w-hoop-gold-l', '18K Gold Hoop (L)', 'hoop_earring', 'leftEar', P_L_EAR, '#facc15', '#b45309', '#fef08a', 'metallic', '✨', ['hoop', 'gold', 'left']),
  earItem('w-hoop-gold-r', '18K Gold Hoop (R)', 'hoop_earring', 'rightEar', P_R_EAR, '#facc15', '#b45309', '#fef08a', 'metallic', '✨', ['hoop', 'gold', 'right']),
  earItem('w-hoop-silver-l', 'Sterling Hoop (L)', 'hoop_earring', 'leftEar', P_L_EAR, '#e2e8f0', '#64748b', '#ffffff', 'metallic', '⭕', ['hoop', 'silver', 'left']),
  earItem('w-hoop-silver-r', 'Sterling Hoop (R)', 'hoop_earring', 'rightEar', P_R_EAR, '#e2e8f0', '#64748b', '#ffffff', 'metallic', '⭕', ['hoop', 'silver', 'right']),
  earItem('w-gem-diamond-l', 'Diamond Drop (L)', 'gem_earring', 'leftEar', P_L_EAR, '#e0f2fe', '#94a3b8', '#ffffff', 'glossy', '💎', ['diamond', 'drop', 'left']),
  earItem('w-gem-diamond-r', 'Diamond Drop (R)', 'gem_earring', 'rightEar', P_R_EAR, '#e0f2fe', '#94a3b8', '#ffffff', 'glossy', '💎', ['diamond', 'drop', 'right']),
  earItem('w-gem-ruby-l', 'Ruby Drop (L)', 'gem_earring', 'leftEar', P_L_EAR, '#e11d48', '#facc15', '#fecdd3', 'glossy', '❤️', ['ruby', 'drop', 'left']),
  earItem('w-gem-ruby-r', 'Ruby Drop (R)', 'gem_earring', 'rightEar', P_R_EAR, '#e11d48', '#facc15', '#fecdd3', 'glossy', '❤️', ['ruby', 'drop', 'right']),
  earItem('w-star-ear-l', 'Star Charm (L)', 'star_earring', 'leftEar', P_L_EAR, '#facc15', '#eab308', '#fef08a', 'metallic', '⭐', ['star', 'left']),
  earItem('w-moon-ear-r', 'Crescent Moon (R)', 'moon_earring', 'rightEar', P_R_EAR, '#fde047', '#ca8a04', '#fef9c3', 'metallic', '🌙', ['moon', 'right']),
  earItem('w-cyber-comm-l', 'Tactical Comms (L)', 'cyber_earpiece', 'leftEar', P_L_EAR, '#0f172a', '#475569', '#22d3ee', 'metallic', '🎧', ['cyber', 'comms', 'left']),
  {
    id: 'w-oni-crimson',
    name: 'Oni Samurai Half-Mask',
    subCategory: 'Masks & Half-Masks',
    description: 'Sculpted lacquered crimson samurai menpo jaw mask with ivory fangs.',
    badge: '3D',
    icon: '👹',
    sourceType: 'wearable3d',
    sourceLabel: 'Sculpted 3D',
    anchor: 'mouth',
    headWidthRatio: 0.9,
    position: P_MOUTH,
    rotation: [0, 0, 0],
    primary: '#be123c',
    secondary: '#18181b',
    accent: '#fef3c7',
    finishPreset: 'glossy',
    wearableKind: 'oni_halfmask',
    tags: ['oni', 'samurai', 'jaw', 'mask'],
  },
  {
    id: 'w-respirator-emerald',
    name: 'Cyber Bio Respirator',
    subCategory: 'Masks & Half-Masks',
    description: 'Dual-turbine tactical jaw respirator with glowing emerald LED rings.',
    badge: '3D',
    icon: '😷',
    sourceType: 'wearable3d',
    sourceLabel: 'Sculpted 3D',
    anchor: 'mouth',
    headWidthRatio: 0.85,
    position: P_MOUTH,
    rotation: [0, 0, 0],
    primary: '#1e293b',
    secondary: '#0f172a',
    accent: '#34d399',
    finishPreset: 'metallic',
    wearableKind: 'cyber_respirator',
    tags: ['respirator', 'cyber', 'mask'],
  },
  {
    id: 'w-mustache-espresso',
    name: 'Handlebar Mustache',
    subCategory: 'Masks & Half-Masks',
    description: 'Sculpted symmetrical curled gentleman mustache under Nose Tip #1.',
    badge: '3D',
    icon: '🥸',
    sourceType: 'wearable3d',
    sourceLabel: 'Sculpted 3D',
    anchor: 'mouth',
    headWidthRatio: 0.56,
    position: [0, -0.098, -0.036],
    rotation: [0, 0, 0],
    primary: '#3f1d0b',
    secondary: '#271206',
    accent: '#78350f',
    finishPreset: 'matte',
    wearableKind: 'mustache',
    tags: ['mustache', 'beard', 'fun'],
  },
  {
    id: 'w-clown-nose',
    name: 'Glossy Clown Nose',
    subCategory: 'Masks & Half-Masks',
    description: 'Playful red clearcoat sphere snapped straight to Nose Tip #1.',
    badge: '3D',
    icon: '🔴',
    sourceType: 'wearable3d',
    sourceLabel: 'Sculpted 3D',
    anchor: 'noseTip',
    headWidthRatio: 0.22,
    position: P_NOSE_TIP,
    rotation: [0, 0, 0],
    primary: '#ef4444',
    secondary: '#991b1b',
    accent: '#fca5a5',
    finishPreset: 'glossy',
    wearableKind: 'clown_nose',
    tags: ['clown', 'nose', 'party'],
  },

  // ======================== 6. SNAPCHAT-STYLE FULL-FACE MASKS (16) ========================
  faceMask('m-kitsune-crimson', 'Crimson Kitsune Mask', 'kitsune', '#dc2626', '#7f1d1d', '#facc15', '🦊', 0.94, ['kitsune', 'fox', 'japanese']),
  faceMask('m-kitsune-indigo', 'Midnight Kitsune Mask', 'kitsune', '#1d4ed8', '#312e81', '#facc15', '🦊', 0.94, ['kitsune', 'blue']),
  faceMask('m-cyber-cyan', 'Cyber Circuit Face', 'cyber_circuit', '#06b6d4', '#1d4ed8', '#67e8f9', '🤖', 0.92, ['cyber', 'neon', 'circuit']),
  faceMask('m-cyber-magenta', 'Synthwave Circuit Face', 'cyber_circuit', '#ec4899', '#7c3aed', '#f9a8d4', '🤖', 0.92, ['cyber', 'magenta']),
  faceMask('m-neon-skull', 'Neon Glow Skull', 'neon_skull', '#22d3ee', '#a855f7', '#f8fafc', '💀', 0.92, ['skull', 'halloween', 'neon']),
  faceMask('m-sugar-skull', 'Sugar Skull (Calavera)', 'day_of_dead', '#ec4899', '#14b8a6', '#facc15', '💀', 0.92, ['calavera', 'skull', 'festival']),
  faceMask('m-pharaoh-gold', 'Golden Pharaoh Plate', 'gold_pharaoh', '#eab308', '#1d4ed8', '#fef08a', '🏺', 0.9, ['pharaoh', 'gold', 'egypt']),
  faceMask('m-tiger', 'Bengal Tiger Mask', 'tiger_stripes', '#f97316', '#9a3412', '#fde68a', '🐯', 0.88, ['tiger', 'animal']),
  faceMask('m-leopard', 'Glam Leopard Spots', 'leopard_glam', '#78350f', '#f59e0b', '#fef3c7', '🐆', 0.85, ['leopard', 'animal', 'glam']),
  faceMask('m-panda', 'Kawaii Panda Face', 'panda_cute', '#18181b', '#f472b6', '#ffffff', '🐼', 0.92, ['panda', 'cute', 'animal']),
  faceMask('m-puppy', 'Cute Puppy Filter', 'puppy_snout', '#fb7185', '#78350f', '#ffe4e6', '🐶', 0.95, ['puppy', 'dog', 'cute']),
  faceMask('m-galaxy', 'Cosmic Galaxy Skin', 'galaxy_stars', '#4f46e5', '#db2777', '#fef08a', '🌌', 0.84, ['galaxy', 'space', 'stars']),
  faceMask('m-tribal', 'Festival Tribal Paint', 'tribal_war', '#1d4ed8', '#f59e0b', '#ffffff', '🎨', 0.88, ['tribal', 'festival', 'paint']),
  faceMask('m-comic', 'Pop-Art Comic Face', 'comic_pop', '#ef4444', '#1d4ed8', '#facc15', '💥', 0.9, ['comic', 'popart', 'cartoon']),
  faceMask('m-porcelain', 'Cracked Porcelain Doll', 'cracked_porcelain', '#1e293b', '#64748b', '#f8fafc', '🎭', 0.88, ['porcelain', 'doll', 'art']),
  faceMask('m-chrome', 'Iridescent Chrome Mask', 'iridescent_chrome', '#38bdf8', '#c084fc', '#fde68a', '🪩', 0.78, ['chrome', 'hologram', 'metallic']),
  faceMask('m-clown', 'Harlequin Clown Face', 'joker_clown', '#dc2626', '#1e293b', '#ffffff', '🤡', 0.9, ['clown', 'costume']),
  faceMask('m-venetian-lace', 'Venetian Gold Lace', 'venetian_lace', '#1e293b', '#0f172a', '#facc15', '🎭', 0.94, ['venetian', 'masquerade', 'lace']),

  // ======================== 7. BEAUTY & MAKEUP OVERLAYS (8) ========================
  faceMask('b-blush-freckles', 'Rosy Blush & Freckles', 'beauty_blush_freckles', '#fb7185', '#92400e', '#ffe4e6', '🌸', 0.82, ['blush', 'freckles'], true),
  faceMask('b-winged-liner', 'Winged Cat Eyeliner', 'beauty_winged_liner', '#09090b', '#475569', '#facc15', '👁️', 0.95, ['eyeliner', 'makeup'], true),
  faceMask('b-glitter-tears', 'Euphoria Glitter Tears', 'beauty_glitter_tears', '#c084fc', '#38bdf8', '#fef08a', '💧', 0.9, ['glitter', 'tears'], true),
  faceMask('b-rose-lip', 'Velvet Rose Lip Tint', 'beauty_rose_lip', '#e11d48', '#881337', '#fda4af', '💋', 0.88, ['lips', 'lipstick'], true),
  faceMask('b-contour-glow', 'Sculpt Contour Glow', 'beauty_contour_glow', '#a16207', '#78350f', '#fef9c3', '✨', 0.78, ['contour', 'highlight'], true),
  faceMask('b-sun-kissed', 'Sun-Kissed Nose Blush', 'beauty_sun_kissed', '#f97316', '#92400e', '#fed7aa', '☀️', 0.8, ['sunkissed', 'blush'], true),
  faceMask('b-star-freckles', 'Gold Star Freckles', 'beauty_star_freckles', '#facc15', '#eab308', '#fef08a', '⭐', 0.92, ['stars', 'freckles'], true),
  faceMask('b-holo-glow', 'Hologram Cheek Glow', 'beauty_hologram_highlight', '#38bdf8', '#f472b6', '#ffffff', '🪩', 0.82, ['hologram', 'glow'], true),

  // ======================== 8. ANIMATED SNAPCHAT-STYLE FX & TRIGGERS (16) ========================
  faceFx('fx-sparkles-gold', 'Golden Sparkles', 'sparkles', '#facc15', '#fef08a', '#ffffff', '✨', 'always', ['sparkles', 'glow']),
  faceFx('fx-sparkles-smile', 'Smile Sparkle Burst', 'sparkles', '#38bdf8', '#c084fc', '#ffffff', '✨', 'smile', ['sparkles', 'smile', 'trigger']),
  faceFx('fx-hearts-orbit', 'Orbiting Hearts Crown', 'orbit_hearts', '#f43f5e', '#fb7185', '#fecdd3', '💕', 'always', ['hearts', 'love', 'orbit']),
  faceFx('fx-hearts-smile', 'Love Burst on Smile', 'orbit_hearts', '#ec4899', '#f472b6', '#fdf2f8', '💖', 'smile', ['hearts', 'smile', 'trigger']),
  faceFx('fx-stars-orbit', 'Orbiting Gold Stars', 'orbit_stars', '#facc15', '#fb923c', '#fef9c3', '🌟', 'always', ['stars', 'orbit']),
  faceFx('fx-butterflies-gold', 'Monarch Butterflies', 'butterflies', '#f97316', '#facc15', '#fed7aa', '🦋', 'always', ['butterfly', 'nature']),
  faceFx('fx-butterflies-blue', 'Morpho Blue Butterflies', 'butterflies', '#06b6d4', '#3b82f6', '#bae6fd', '🦋', 'smile', ['butterfly', 'smile']),
  faceFx('fx-fire-mouth', 'Fire Breath Aura', 'fire_aura', '#ef4444', '#facc15', '#fb923c', '🔥', 'mouthOpen', ['fire', 'dragon', 'mouth']),
  faceFx('fx-ice-crystals', 'Ice Crystal Orbit', 'ice_crystals', '#38bdf8', '#bae6fd', '#ffffff', '❄️', 'always', ['ice', 'frost', 'winter']),
  faceFx('fx-sakura', 'Drifting Sakura Petals', 'sakura_petals', '#f9a8d4', '#fda4af', '#fff1f2', '🌸', 'always', ['sakura', 'petals', 'spring']),
  faceFx('fx-confetti-smile', 'Confetti Party (Smile)', 'confetti_burst', '#facc15', '#ec4899', '#38bdf8', '🎊', 'smile', ['confetti', 'party', 'smile']),
  faceFx('fx-laser-crimson', 'Laser Eyes (Brows)', 'laser_eyes', '#ef4444', '#f97316', '#ffffff', '⚡', 'browRaise', ['laser', 'eyes', 'meme']),
  faceFx('fx-laser-cyan', 'Cyber Lasers (Mouth)', 'laser_eyes', '#22d3ee', '#2563eb', '#e0f2fe', '⚡', 'mouthOpen', ['laser', 'cyber', 'eyes']),
  faceFx('fx-rain-cloud', 'Moody Rain Cloud', 'rain_cloud', '#94a3b8', '#38bdf8', '#e2e8f0', '🌧️', 'always', ['cloud', 'rain', 'weather']),
  faceFx('fx-music-notes', 'Floating Music Notes', 'music_notes', '#3b82f6', '#a855f7', '#67e8f9', '🎵', 'always', ['music', 'notes', 'audio']),
  faceFx('fx-neon-rings', 'Hologram Gyro Rings', 'neon_rings', '#22d3ee', '#ec4899', '#facc15', '🌀', 'always', ['rings', 'hologram', 'neon']),
  faceFx('fx-love-aura', 'Warm Love Halo Aura', 'love_aura', '#f472b6', '#fb7185', '#ffe4e6', '💗', 'smile', ['love', 'aura', 'smile']),
];

export const FACE_WEARABLE_GLB_SPECS = SPECS;
export const FACE_STICKER_CATALOG: Real3DAsset[] = SPECS.map(makeFaceAsset);
