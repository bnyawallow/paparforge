import { FaceAnchorId } from '../../types';
import { Real3DAsset } from '../../lib/assets/types';

export interface SearchableAssetLike {
  name: string;
  description?: string;
  category?: string;
  subCategory?: string;
  tags?: string[];
}

export function matchesAssetSearch(asset: SearchableAssetLike, query: string): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  if (asset.name.toLowerCase().includes(trimmed)) return true;
  if (asset.description && asset.description.toLowerCase().includes(trimmed)) return true;
  if (asset.category && asset.category.toLowerCase().includes(trimmed)) return true;
  if (asset.subCategory && asset.subCategory.toLowerCase().includes(trimmed)) return true;
  if (asset.tags && asset.tags.some((t) => t.toLowerCase().includes(trimmed))) return true;
  return false;
}

export function matchesFaceFilter(
  asset: Real3DAsset,
  subCollectionChip: string,
  anchorFilter: 'all' | FaceAnchorId,
  modeFilter: 'all' | '2d-decal' | '3d-hybrid',
  searchQuery: string
): boolean {
  if (!matchesAssetSearch(asset, searchQuery)) return false;

  if (subCollectionChip && subCollectionChip !== 'All') {
    if ((asset.subCategory || '').toLowerCase() !== subCollectionChip.toLowerCase()) {
      return false;
    }
  }

  if (anchorFilter !== 'all' && asset.faceAnchor !== anchorFilter) {
    return false;
  }

  if (modeFilter !== 'all' && asset.stickerMode !== modeFilter) {
    return false;
  }

  return true;
}
