import { Real3DAsset, AssetCategory } from './types';
import { VERIFIED_GLB_ASSETS, VerifiedGlbAsset, MOBILE_AR_MAX_BYTES, getVerifiedAssetsByCategory } from './verifiedCatalog';
import { FACE_TRACKING_ASSETS } from './faceTrackingAssets';

export * from './types';
export {
  VERIFIED_GLB_ASSETS,
  MOBILE_AR_MAX_BYTES,
  getVerifiedAssetsByCategory,
};
export type { VerifiedGlbAsset };

const byCategory = (cat: AssetCategory): Real3DAsset[] =>
  VERIFIED_GLB_ASSETS.filter((a) => a.category === cat);

export const ADVERTISING_RETAIL_ASSETS: Real3DAsset[] = byCategory('Advertising & Retail');
export const ELECTRONICS_ASSETS: Real3DAsset[] = byCategory('Electronics');
export const FURNITURE_ASSETS: Real3DAsset[] = byCategory('Furniture');
export const HOUSEHOLD_ASSETS: Real3DAsset[] = byCategory('Household');
export const MACHINES_ASSETS: Real3DAsset[] = byCategory('Machines & Industrial');
export const VEHICLES_ASSETS: Real3DAsset[] = byCategory('Vehicles');
export const NATURE_ASSETS: Real3DAsset[] = byCategory('Nature & Outdoor');

export const EMERGENCY_VEHICLES: Real3DAsset[] = [];
export const CARTOON_VEHICLES: Real3DAsset[] = [];
export const REALISTIC_CARS: Real3DAsset[] = [];
export const COMMERCIAL_VEHICLES: Real3DAsset[] = VEHICLES_ASSETS;
export const AVIATION_VEHICLES: Real3DAsset[] = [];
export const MARITIME_VEHICLES: Real3DAsset[] = [];
export const SPACE_VEHICLES: Real3DAsset[] = VEHICLES_ASSETS.filter((v) => v.id === 'icon-rocket');
export const MICROMOBILITY_VEHICLES: Real3DAsset[] = [];

export const BUILDING_ASSETS: Real3DAsset[] = [];
export const REALISTIC_BUILDINGS_ASSETS: Real3DAsset[] = [];
export const CARTOON_BUILDINGS_ASSETS: Real3DAsset[] = [];

export const FOOD_UTENSIL_ASSETS: Real3DAsset[] = byCategory('Realistic Food & Utensils');
export const REALISTIC_FOOD_UTENSILS_ASSETS: Real3DAsset[] = FOOD_UTENSIL_ASSETS;
export const CARTOON_FOOD_UTENSILS_ASSETS: Real3DAsset[] = [];

export { FACE_TRACKING_ASSETS };

/**
 * Single source of truth for all 3D GLB assets in the app.
 * Guaranteed unique, verified on disk, valid glTF binary, and <= 2 MB.
 */
export const REAL_3D_ASSETS: Real3DAsset[] = VERIFIED_GLB_ASSETS;
export const ALL_REAL_3D_ASSETS: Real3DAsset[] = VERIFIED_GLB_ASSETS;

export const REAL_ASSET_CATEGORIES: AssetCategory[] = (
  [
    'Face Tracking & Masks',
    'Advertising & Retail',
    'Electronics',
    'Household',
    'Machines & Industrial',
    'Vehicles',
    'Nature & Outdoor',
    'Realistic Food & Utensils',
  ] as AssetCategory[]
).filter((cat) => byCategory(cat).length > 0);
