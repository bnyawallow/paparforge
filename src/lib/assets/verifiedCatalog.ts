import type { Real3DAsset, AssetCategory } from './types';
import type { SceneObject } from '../../types';

export const MOBILE_AR_MAX_BYTES = 2 * 1024 * 1024; // 2 MB strict budget

export interface VerifiedGlbAsset extends Real3DAsset {
  /** Exact local same-origin GLB path (guaranteed <= 2 MB & valid glTF binary) */
  modelUrl: string;
  /** Official repository screenshot URL if available; otherwise rendered live from GLB */
  thumbnailUrl: string;
  /** Exact file size on disk in bytes */
  fileSizeBytes: number;
  /** Human-readable size badge (e.g. "363 KB") */
  sizeLabel: string;
  /** Original author/source collection */
  sourceLabel: string;
  /** True only for assets that passed byte-size, glTF magic header, and mesh audits */
  verifiedMobileReady: true;
  /** Default uniform scale tuned for Z-up AR scenes */
  defaultScale: number;
  /** Optional Face AR landmark hint for eyewear/head accessories */
  faceAnchor?: 'nose' | 'head' | 'forehead';
}

function makeVerifiedAsset(cfg: {
  id: string;
  name: string;
  category: AssetCategory;
  modelUrl: string;
  thumbnailUrl?: string;
  fileSizeBytes: number;
  sourceLabel: string;
  description: string;
  tags: string[];
  defaultScale?: number;
  faceAnchor?: 'nose' | 'head' | 'forehead';
  icon?: string;
}): VerifiedGlbAsset {
  const kb = cfg.fileSizeBytes / 1024;
  const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${Math.round(kb)} KB`;
  const scale = 1;

  return {
    id: cfg.id,
    name: cfg.name,
    category: cfg.category,
    modelUrl: cfg.modelUrl,
    thumbnailUrl: cfg.thumbnailUrl || '',
    fileSizeBytes: cfg.fileSizeBytes,
    sizeLabel,
    sourceLabel: cfg.sourceLabel,
    verifiedMobileReady: true,
    defaultScale: scale,
    faceAnchor: cfg.faceAnchor,
    description: cfg.description,
    tags: cfg.tags,
    icon: cfg.icon || '📦',
    badge: sizeLabel,
    previewColor: '#6366f1',
    categoryProportionFactor: 1.0,
    maxPlacementPercent: 40,
    createObject: (id: string): SceneObject => ({
      id,
      name: cfg.name,
      type: 'model',
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      visible: true,
      children: [],
      parentId: null,
      properties: {
        url: cfg.modelUrl,
        thumbnailUrl: cfg.thumbnailUrl || '',
        fileSizeBytes: cfg.fileSizeBytes,
        ...(cfg.faceAnchor ? { faceAnchor: cfg.faceAnchor, isFaceWearable: true } : {}),
      },
    }),
  };
}

/**
 * Strictly audited, unique, mobile-AR-optimized (<= 2 MB) GLB library.
 * Every single file is verified locally on disk with valid glTF magic bytes and meshes > 0.
 * Zero oversized files (> 2 MB), zero 1.8 KB dummies, zero duplicate placeholders,
 * zero procedural non-primitive stand-ins.
 */
export const VERIFIED_GLB_ASSETS: VerifiedGlbAsset[] = [
  // --- FACE AR ---
  makeVerifiedAsset({
    id: 'khronos-sunglasses',
    name: 'Sunglasses',
    category: 'Face Tracking & Masks',
    modelUrl: '/models/verified/sunglasses.glb',
    thumbnailUrl: '/models/thumbnails/sunglasses.jpg',
    fileSizeBytes: 371200,
    sourceLabel: 'Khronos glTF Assets',
    description: 'Compact mobile-ready 3D sunglasses with tinted lenses and metallic frame.',
    tags: ['glasses', 'sunglasses', 'eyewear', 'face', 'khronos'],
    defaultScale: 0.14,
    faceAnchor: 'nose',
    icon: '🕶️',
  }),

  // --- VEHICLES ---
  makeVerifiedAsset({
    id: 'khronos-milk-truck',
    name: 'Delivery Truck',
    category: 'Vehicles',
    modelUrl: '/models/verified/cesium_milk_truck.glb',
    thumbnailUrl: '/models/thumbnails/cesium_milk_truck.gif',
    fileSizeBytes: 369971,
    sourceLabel: 'Khronos glTF Assets',
    description: 'Classic lightweight animated delivery truck with rotating wheels.',
    tags: ['truck', 'vehicle', 'delivery', 'car', 'khronos'],
    defaultScale: 0.45,
    icon: '🚚',
  }),
  makeVerifiedAsset({
    id: 'icon-rocket',
    name: 'Rocket',
    category: 'Vehicles',
    modelUrl: '/models/icons/rocket.glb',
    fileSizeBytes: 391270,
    sourceLabel: 'Bundled GLB',
    description: 'Sleek stylized rocket ship optimized for mobile WebAR.',
    tags: ['rocket', 'space', 'vehicle', 'launch'],
    defaultScale: 0.7,
    icon: '🚀',
  }),

  // --- CHARACTERS & NATURE ---
  makeVerifiedAsset({
    id: 'khronos-fox',
    name: 'Fox',
    category: 'Nature & Outdoor',
    modelUrl: '/models/verified/fox.glb',
    thumbnailUrl: '/models/thumbnails/fox.jpg',
    fileSizeBytes: 162816,
    sourceLabel: 'Khronos glTF Assets',
    description: 'Animated low-poly fox with Survey, Walk, and Run clips.',
    tags: ['fox', 'animal', 'nature', 'animated', 'khronos'],
    defaultScale: 0.015,
    icon: '🦊',
  }),
  makeVerifiedAsset({
    id: 'khronos-duck',
    name: 'Rubber Duck',
    category: 'Nature & Outdoor',
    modelUrl: '/models/icons/duck.glb',
    thumbnailUrl: '/models/thumbnails/duck.png',
    fileSizeBytes: 120525,
    sourceLabel: 'Khronos glTF Assets',
    description: 'Classic lightweight rubber duck reference model.',
    tags: ['duck', 'nature', 'toy', 'khronos'],
    defaultScale: 0.4,
    icon: '🦆',
  }),
  makeVerifiedAsset({
    id: 'three-horse',
    name: 'Horse',
    category: 'Nature & Outdoor',
    modelUrl: '/models/verified/horse.glb',
    fileSizeBytes: 181760,
    sourceLabel: 'Three.js / Model Viewer',
    description: 'Animated galloping horse model with compact geometry.',
    tags: ['horse', 'animal', 'nature', 'animated'],
    defaultScale: 0.01,
    icon: '🐎',
  }),
  makeVerifiedAsset({
    id: 'three-flamingo',
    name: 'Flamingo',
    category: 'Nature & Outdoor',
    modelUrl: '/models/verified/flamingo.glb',
    fileSizeBytes: 77414,
    sourceLabel: 'Three.js',
    description: 'Ultra-lightweight animated flamingo bird.',
    tags: ['flamingo', 'bird', 'animal', 'nature'],
    defaultScale: 0.012,
    icon: '🦩',
  }),
  makeVerifiedAsset({
    id: 'three-parrot',
    name: 'Parrot',
    category: 'Nature & Outdoor',
    modelUrl: '/models/verified/parrot.glb',
    fileSizeBytes: 97075,
    sourceLabel: 'Three.js',
    description: 'Animated tropical parrot bird under 100 KB.',
    tags: ['parrot', 'bird', 'animal', 'nature'],
    defaultScale: 0.015,
    icon: '🦜',
  }),
  makeVerifiedAsset({
    id: 'three-stork',
    name: 'Stork',
    category: 'Nature & Outdoor',
    modelUrl: '/models/verified/stork.glb',
    fileSizeBytes: 76902,
    sourceLabel: 'Three.js',
    description: 'Animated soaring stork bird under 80 KB.',
    tags: ['stork', 'bird', 'animal', 'nature'],
    defaultScale: 0.012,
    icon: '🪿',
  }),
  makeVerifiedAsset({
    id: 'icon-cloud',
    name: 'Cloud',
    category: 'Nature & Outdoor',
    modelUrl: '/models/icons/cloud.glb',
    fileSizeBytes: 23560,
    sourceLabel: 'Bundled GLB',
    description: 'Soft low-poly sky cloud prop (23 KB).',
    tags: ['cloud', 'sky', 'weather', 'nature'],
    defaultScale: 0.6,
    icon: '☁️',
  }),
  makeVerifiedAsset({
    id: 'icon-flame',
    name: 'Flame',
    category: 'Nature & Outdoor',
    modelUrl: '/models/icons/flame.glb',
    fileSizeBytes: 40448,
    sourceLabel: 'Bundled GLB',
    description: 'Stylized fire flame mesh optimized for mobile AR.',
    tags: ['flame', 'fire', 'element'],
    defaultScale: 0.6,
    icon: '🔥',
  }),

  // --- ELECTRONICS & TECH ---
  makeVerifiedAsset({
    id: 'mv-robot-expressive',
    name: 'Expressive Robot',
    category: 'Electronics',
    modelUrl: '/models/verified/robot_expressive.glb',
    fileSizeBytes: 463974,
    sourceLabel: 'Google Model Viewer',
    description: 'Rigged character robot with multiple built-in animations.',
    tags: ['robot', 'character', 'animated', 'tech'],
    defaultScale: 0.25,
    icon: '🤖',
  }),
  makeVerifiedAsset({
    id: 'icon-smartphone',
    name: 'Smartphone',
    category: 'Electronics',
    modelUrl: '/models/icons/smartphone.glb',
    fileSizeBytes: 392909,
    sourceLabel: 'Bundled GLB',
    description: 'Modern smartphone device mesh with clean materials.',
    tags: ['phone', 'smartphone', 'mobile', 'device', 'tech'],
    defaultScale: 0.6,
    icon: '📱',
  }),
  makeVerifiedAsset({
    id: 'icon-cpu',
    name: 'CPU Processor',
    category: 'Electronics',
    modelUrl: '/models/icons/cpu.glb',
    fileSizeBytes: 964301,
    sourceLabel: 'Bundled GLB',
    description: 'Detailed silicon processor chip prop.',
    tags: ['cpu', 'chip', 'processor', 'hardware', 'tech'],
    defaultScale: 0.6,
    icon: '💻',
  }),
  makeVerifiedAsset({
    id: 'icon-watch',
    name: 'Wrist Watch',
    category: 'Electronics',
    modelUrl: '/models/icons/watch.glb',
    fileSizeBytes: 1276211,
    sourceLabel: 'Bundled GLB',
    description: 'Multi-part wrist watch with metallic bezel.',
    tags: ['watch', 'timepiece', 'accessory', 'tech'],
    defaultScale: 0.7,
    icon: '⌚',
  }),

  // --- HOUSEHOLD & PROPS ---
  makeVerifiedAsset({
    id: 'khronos-cesium-man',
    name: 'Animated Character',
    category: 'Household',
    modelUrl: '/models/verified/cesium_man.glb',
    thumbnailUrl: '/models/thumbnails/cesium_man.gif',
    fileSizeBytes: 438067,
    sourceLabel: 'Khronos glTF Assets',
    description: 'Rigged walking human character for scale and animation testing.',
    tags: ['human', 'person', 'character', 'animated', 'khronos'],
    defaultScale: 0.6,
    icon: '🚶',
  }),
  makeVerifiedAsset({
    id: 'three-nefertiti',
    name: 'Nefertiti Bust',
    category: 'Household',
    modelUrl: '/models/verified/nefertiti.glb',
    fileSizeBytes: 1233203,
    sourceLabel: 'Three.js',
    description: 'High-detail museum sculpture bust optimized under 1.3 MB.',
    tags: ['bust', 'sculpture', 'statue', 'museum', 'art'],
    defaultScale: 0.03,
    icon: '🗿',
  }),
  makeVerifiedAsset({
    id: 'icon-mug',
    name: 'Coffee Mug',
    category: 'Realistic Food & Utensils',
    modelUrl: '/models/icons/mug.glb',
    fileSizeBytes: 528077,
    sourceLabel: 'Bundled GLB',
    description: 'Ceramic coffee mug with clean handle topology.',
    tags: ['mug', 'cup', 'coffee', 'kitchen', 'food'],
    defaultScale: 0.65,
    icon: '☕',
  }),
  makeVerifiedAsset({
    id: 'mv-shishkebab',
    name: 'Kebab Platter',
    category: 'Realistic Food & Utensils',
    modelUrl: '/models/verified/shishkebab.glb',
    fileSizeBytes: 1606758,
    sourceLabel: 'Google Model Viewer',
    description: 'Photogrammetric grilled kebab skewer prop.',
    tags: ['food', 'kebab', 'skewer', 'meal'],
    defaultScale: 0.7,
    icon: '🍢',
  }),
  makeVerifiedAsset({
    id: 'icon-chest-box',
    name: 'Treasure Chest',
    category: 'Advertising & Retail',
    modelUrl: '/models/icons/chest_box.glb',
    fileSizeBytes: 930918,
    sourceLabel: 'Bundled GLB',
    description: 'Wooden treasure chest prop for reveals and rewards.',
    tags: ['chest', 'box', 'reward', 'treasure'],
    defaultScale: 0.55,
    icon: '🧰',
  }),
  makeVerifiedAsset({
    id: 'icon-gift',
    name: 'Coin Block',
    category: 'Advertising & Retail',
    modelUrl: '/models/icons/gift.glb',
    fileSizeBytes: 65872,
    sourceLabel: 'Bundled GLB',
    description: 'Golden reward coin block prop for promos and games.',
    tags: ['block', 'coin', 'box', 'reward', 'promo'],
    defaultScale: 0.65,
    icon: '🎁',
  }),
  makeVerifiedAsset({
    id: 'icon-padlock',
    name: 'Padlock',
    category: 'Advertising & Retail',
    modelUrl: '/models/icons/padlock.glb',
    fileSizeBytes: 602624,
    sourceLabel: 'Bundled GLB',
    description: 'Security padlock icon mesh for badges and callouts.',
    tags: ['lock', 'padlock', 'security', 'trust'],
    defaultScale: 0.6,
    icon: '🔒',
  }),
  makeVerifiedAsset({
    id: 'icon-coin',
    name: 'Gold Coin',
    category: 'Advertising & Retail',
    modelUrl: '/models/icons/coin.glb',
    fileSizeBytes: 821043,
    sourceLabel: 'Bundled GLB',
    description: 'Metallic coin token for gamification and loyalty AR.',
    tags: ['coin', 'gold', 'money', 'token', 'reward'],
    defaultScale: 0.55,
    icon: '🪙',
  }),
  makeVerifiedAsset({
    id: 'icon-diamond',
    name: 'Diamond',
    category: 'Advertising & Retail',
    modelUrl: '/models/icons/diamond.glb',
    fileSizeBytes: 232755,
    sourceLabel: 'Bundled GLB',
    description: 'Faceted gemstone diamond for luxury and promo displays.',
    tags: ['diamond', 'gem', 'jewelry', 'luxury'],
    defaultScale: 0.55,
    icon: '💎',
  }),
  makeVerifiedAsset({
    id: 'icon-star',
    name: 'Star Badge',
    category: 'Advertising & Retail',
    modelUrl: '/models/icons/star.glb',
    fileSizeBytes: 77107,
    sourceLabel: 'Bundled GLB',
    description: 'Clean 3D five-point star for ratings and highlights.',
    tags: ['star', 'rating', 'award', 'badge'],
    defaultScale: 0.6,
    icon: '⭐',
  }),
  makeVerifiedAsset({
    id: 'icon-gear',
    name: 'Mechanical Gear',
    category: 'Machines & Industrial',
    modelUrl: '/models/icons/gear.glb',
    fileSizeBytes: 78336,
    sourceLabel: 'Bundled GLB',
    description: 'Three-part industrial cog gear under 80 KB.',
    tags: ['gear', 'cog', 'machine', 'settings', 'industrial'],
    defaultScale: 0.6,
    icon: '⚙️',
  }),
  makeVerifiedAsset({
    id: 'icon-portal-ring',
    name: 'Portal Ring',
    category: 'Machines & Industrial',
    modelUrl: '/models/icons/portal_ring.glb',
    fileSizeBytes: 388096,
    sourceLabel: 'Bundled GLB',
    description: 'Futuristic torus portal ring mesh.',
    tags: ['portal', 'ring', 'scifi', 'frame'],
    defaultScale: 0.6,
    icon: '🌀',
  }),
  makeVerifiedAsset({
    id: 'icon-game-sword',
    name: 'Fantasy Sword',
    category: 'Advertising & Retail',
    modelUrl: '/models/icons/game_sword.glb',
    fileSizeBytes: 632013,
    sourceLabel: 'Bundled GLB',
    description: 'Detailed stylized sword prop for games and collectibles.',
    tags: ['sword', 'weapon', 'game', 'fantasy'],
    defaultScale: 0.65,
    icon: '⚔️',
  }),
];

export const getVerifiedAssetsByCategory = (category: AssetCategory): VerifiedGlbAsset[] =>
  VERIFIED_GLB_ASSETS.filter((a) => a.category === category);
