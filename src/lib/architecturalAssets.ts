import { SceneObject } from '../types';

export interface ArchitecturalAsset {
  id: string;
  name: string;
  category: 'Furniture' | 'Architecture' | 'Lighting' | 'Decor & Plants' | 'Retail & Display';
  description: string;
  badge: string;
  badgeColor?: string;
  icon: string;
  thumbnailUrl: string;
  previewGradient?: string;
  previewColor: string;
  tags?: string[];
  categoryProportionFactor: number;
  maxPlacementPercent: number;
  createObject: (id: string, arTargetWidth?: number) => SceneObject;
}

/**
 * Legacy architectural catalog removed during mobile-AR audit:
 * unhosted external slugs and oversized (> 2 MB) models were pruned.
 * All verified real GLB models live in `src/lib/assets/verifiedCatalog.ts`.
 */
export const ARCHITECTURAL_ASSETS: ArchitecturalAsset[] = [];
