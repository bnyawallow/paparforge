import type { CatalogAssetItem } from './index';

export interface KenneyPackManifestEntry {
  kind: '3d' | '2d';
  slug?: string;
  type?: '2D Sprite' | 'UI';
  category: string;
  total: number;
  items: Array<[relPath: string, label: string, subCategory: string]>;
}

export interface KenneyManifest {
  baseUrl: string;
  sha: string;
  packs: Record<string, KenneyPackManifestEntry>;
}

export const KENNEY_PACK_COUNTS: Record<string, number> = {
  'kenney-furniture-kit': 140,
  'kenney-nature-kit': 329,
  'kenney-city-suburban': 40,
  'kenney-city-industrial': 25,
  'kenney-building-kit': 79,
  'kenney-platformer-kit': 153,
  'kenney-space-kit': 153,
  'kenney-castle-kit': 76,
  'kenney-food-kit': 200,
  'kenney-car-kit': 50,
  'kenney-input-prompts': 1504,
  'kenney-ui-pack': 434,
  'kenney-game-icons': 210,
};

let manifestPromise: Promise<KenneyManifest | null> | null = null;
const packItemsCache = new Map<string, CatalogAssetItem[]>();

export function encodeRepoPath(relPath: string): string {
  return relPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function loadKenneyManifest(): Promise<KenneyManifest | null> {
  if (!manifestPromise) {
    manifestPromise = fetch('/data/kenney-packs.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<KenneyManifest>;
      })
      .catch((err) => {
        console.warn('[KenneyPackLoader] Failed to load manifest:', err);
        manifestPromise = null;
        return null;
      });
  }
  return manifestPromise;
}

export async function loadKenneyPackItems(
  packId: string,
  packDownloadUrl: string
): Promise<CatalogAssetItem[]> {
  const cached = packItemsCache.get(packId);
  if (cached) return cached;

  const manifest = await loadKenneyManifest();
  const entry = manifest?.packs?.[packId];
  if (!manifest || !entry) return [];

  const items: CatalogAssetItem[] = entry.items.map(([relPath, label, subCategory], idx) => {
    const encodedUrl = `${manifest.baseUrl}/${encodeRepoPath(relPath)}`;
    const is3D = entry.kind === '3d';
    const subTag = subCategory.toLowerCase();

    if (is3D) {
      return {
        id: `${packId}--${idx}`,
        name: label,
        source: 'Kenney',
        type: '3D Model',
        category: entry.category,
        format: 'GLB',
        license: 'CC0',
        polyCount: 'low',
        animated: false,
        // Intentionally empty so ModelThumbnailPreview renders an exact upright 3D studio snapshot
        thumbnail: '',
        downloadUrl: packDownloadUrl,
        modelUrl: encodedUrl,
        tags: ['kenney', 'cc0', '3d', 'lowpoly', entry.category.toLowerCase(), subTag],
        notes: `${subCategory} · ${relPath.split('/').pop() || ''}`,
        packId,
      };
    }

    return {
      id: `${packId}--${idx}`,
      name: label,
      source: 'Kenney',
      type: entry.type || '2D Sprite',
      category: 'UI',
      format: 'PNG',
      license: 'CC0',
      polyCount: 'low',
      animated: false,
      // Use the exact high-DPI sprite asset directly as its thumbnail
      thumbnail: encodedUrl,
      textureUrl: encodedUrl,
      downloadUrl: packDownloadUrl,
      tags: ['kenney', 'cc0', '2d', 'ui', subTag],
      notes: `${subCategory} · ${relPath.split('/').pop() || ''}`,
      packId,
    };
  });

  packItemsCache.set(packId, items);
  return items;
}

export function getKenneySubCategories(items: CatalogAssetItem[]): string[] {
  const seen = new Set<string>();
  for (const item of items) {
    const sub = item.notes?.split(' · ')[0]?.trim();
    if (sub) seen.add(sub);
  }
  return ['All', ...Array.from(seen).sort((a, b) => a.localeCompare(b))];
}
