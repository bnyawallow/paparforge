import JSZip from 'jszip';
import type { CatalogAssetItem } from './index';

const DB_NAME = 'papar_kenney_imports_db';
const STORE_NAME = 'packs';
const DB_VERSION = 1;

interface StoredImportedAsset {
  id: string;
  name: string;
  fileName: string;
  kind: '3d' | '2d';
  format: 'GLB' | 'GLTF' | 'PNG' | 'SVG';
  subCategory: string;
  mimeType: string;
  data: ArrayBuffer;
  previewDataUrl?: string;
}

interface StoredImportedPack {
  packId: string;
  importedAt: number;
  archiveName: string;
  assets: StoredImportedAsset[];
}

export interface ZipImportProgress {
  phase: 'extracting' | 'saving' | 'done' | 'error';
  completed: number;
  total: number;
  message: string;
}

const activeBlobUrls = new Map<string, string[]>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openImportDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'packId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function normalizeBaseKey(filePath: string): string {
  const base = filePath.split('/').pop() || filePath;
  return base
    .replace(/\.(glb|gltf|png|svg|jpe?g|webp)$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function humanizeFileName(filePath: string): string {
  const base = filePath.split('/').pop() || filePath;
  return base
    .replace(/\.(glb|gltf|png|svg|jpe?g|webp)$/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function guessSubCategory(filePath: string): string {
  const parts = filePath.split('/').filter(Boolean);
  if (parts.length >= 2) {
    const parent = parts[parts.length - 2];
    if (!/^(glb|gltf|models|double|1x|2x|png|svg|sprites)$/i.test(parent)) {
      return parent;
    }
    if (parts.length >= 3) return parts[parts.length - 3];
  }
  return 'Imported';
}

function arrayBufferToDataUrl(buf: ArrayBuffer, mimeType: string): string {
  const bytes = new Uint8Array(buf);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

function hydratePackAssets(
  packId: string,
  category: string,
  downloadUrl: string,
  stored: StoredImportedPack
): CatalogAssetItem[] {
  // Revoke any old blob URLs for this pack before hydrating fresh ones
  const prevUrls = activeBlobUrls.get(packId) || [];
  prevUrls.forEach((u) => {
    try {
      URL.revokeObjectURL(u);
    } catch {
      // ignore
    }
  });
  const createdUrls: string[] = [];

  const items: CatalogAssetItem[] = stored.assets.map((asset) => {
    const blob = new Blob([asset.data], { type: asset.mimeType });
    const blobUrl = URL.createObjectURL(blob);
    createdUrls.push(blobUrl);

    if (asset.kind === '3d') {
      return {
        id: asset.id,
        name: asset.name,
        source: 'Kenney',
        type: '3D Model',
        category,
        format: asset.format === 'GLTF' ? 'glTF' : 'GLB',
        license: 'CC0',
        polyCount: 'low',
        animated: false,
        thumbnail: asset.previewDataUrl || '',
        downloadUrl,
        modelUrl: blobUrl,
        tags: ['kenney', 'cc0', 'imported', asset.subCategory.toLowerCase(), category.toLowerCase()],
        notes: `${asset.subCategory} · Local ZIP (${asset.fileName})`,
        packId,
      };
    }

    const preview = asset.previewDataUrl || blobUrl;
    return {
      id: asset.id,
      name: asset.name,
      source: 'Kenney',
      type: '2D Sprite',
      category: 'UI',
      format: asset.format === 'SVG' ? 'SVG' : 'PNG',
      license: 'CC0',
      polyCount: 'low',
      animated: false,
      thumbnail: preview,
      textureUrl: blobUrl,
      downloadUrl,
      tags: ['kenney', 'cc0', 'imported', '2d', asset.subCategory.toLowerCase()],
      notes: `${asset.subCategory} · Local ZIP (${asset.fileName})`,
      packId,
    };
  });

  activeBlobUrls.set(packId, createdUrls);
  return items;
}

export async function loadImportedKenneyPack(
  packId: string,
  category: string,
  downloadUrl: string
): Promise<CatalogAssetItem[]> {
  const db = await openImportDb();
  if (!db) return [];
  const stored = await new Promise<StoredImportedPack | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(packId);
      req.onsuccess = () => resolve((req.result as StoredImportedPack) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  if (!stored || !stored.assets?.length) return [];
  return hydratePackAssets(packId, category, downloadUrl, stored);
}

export async function clearImportedKenneyPack(packId: string): Promise<void> {
  const prevUrls = activeBlobUrls.get(packId) || [];
  prevUrls.forEach((u) => {
    try {
      URL.revokeObjectURL(u);
    } catch {
      // ignore
    }
  });
  activeBlobUrls.delete(packId);

  const db = await openImportDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(packId);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Unpacks an official Kenney .zip archive in the browser, extracts individual .glb/.gltf models
 * and .png/.svg sprites, automatically matches bundled Previews/*.png thumbnails by filename,
 * persists binaries in IndexedDB, and returns ready-to-use CatalogAssetItem entries.
 */
export async function importKenneyZipPack(
  file: File,
  packId: string,
  packKind: '3d' | '2d',
  category: string,
  downloadUrl: string,
  onProgress?: (progress: ZipImportProgress) => void
): Promise<CatalogAssetItem[]> {
  onProgress?.({ phase: 'extracting', completed: 0, total: 1, message: 'Reading archive…' });

  const zip = await JSZip.loadAsync(file);
  const allPaths = Object.keys(zip.files).filter((p) => {
    const entry = zip.files[p];
    if (entry.dir) return false;
    const lower = p.toLowerCase();
    if (lower.includes('__macosx/') || lower.includes('/.')) return false;
    return true;
  });

  // Index bundled preview PNGs (e.g., Previews/chair.png) for exact thumbnail matching on 3D kits
  const previewIndex = new Map<string, string>();
  for (const p of allPaths) {
    const lower = p.toLowerCase();
    if ((lower.includes('/previews/') || lower.startsWith('previews/')) && lower.endsWith('.png')) {
      previewIndex.set(normalizeBaseKey(p), p);
    }
  }

  // Pick actual asset files depending on pack kind
  const glbPaths = allPaths.filter((p) => /\.(glb|gltf)$/i.test(p));
  const spritePaths = allPaths.filter((p) => {
    const lower = p.toLowerCase();
    if (!/\.(png|svg)$/i.test(lower)) return false;
    if (lower.includes('/previews/') || lower.startsWith('previews/')) return false;
    if (/^(sample|preview|overview|readme|license)\./i.test(lower.split('/').pop() || '')) return false;
    if (lower.includes('/spritesheet') || lower.includes('/tilemap') || lower.includes('/tilesheet')) return false;
    return true;
  });

  // Prefer high-DPI Double / 2x folders if present in 2D packs
  const hasDouble = spritePaths.some((p) => /\/(double|2x)\//i.test(p));
  const chosen2D = hasDouble
    ? spritePaths.filter((p) => /\/(double|2x)\//i.test(p))
    : spritePaths;

  const targetPaths = packKind === '3d' && glbPaths.length > 0 ? glbPaths : chosen2D;
  if (targetPaths.length === 0) {
    throw new Error('No supported .glb, .gltf, .png, or .svg assets found in this ZIP archive.');
  }

  // Cap single-archive import modestly so IndexedDB storage stays healthy
  const capped = targetPaths.slice(0, 600);
  const assets: StoredImportedAsset[] = [];

  for (let i = 0; i < capped.length; i++) {
    const p = capped[i];
    const entry = zip.files[p];
    const lower = p.toLowerCase();
    const is3D = /\.(glb|gltf)$/i.test(lower);
    const format: StoredImportedAsset['format'] = lower.endsWith('.glb')
      ? 'GLB'
      : lower.endsWith('.gltf')
        ? 'GLTF'
        : lower.endsWith('.svg')
          ? 'SVG'
          : 'PNG';
    const mimeType =
      format === 'GLB'
        ? 'model/gltf-binary'
        : format === 'GLTF'
          ? 'model/gltf+json'
          : format === 'SVG'
            ? 'image/svg+xml'
            : 'image/png';

    const data = await entry.async('arraybuffer');
    let previewDataUrl: string | undefined;

    if (is3D) {
      const matchedPreviewPath = previewIndex.get(normalizeBaseKey(p));
      if (matchedPreviewPath && zip.files[matchedPreviewPath]) {
        const previewBuf = await zip.files[matchedPreviewPath].async('arraybuffer');
        previewDataUrl = arrayBufferToDataUrl(previewBuf, 'image/png');
      }
    }

    assets.push({
      id: `${packId}-zip-${i}-${normalizeBaseKey(p)}`,
      name: humanizeFileName(p),
      fileName: p.split('/').pop() || p,
      kind: is3D ? '3d' : '2d',
      format,
      subCategory: guessSubCategory(p),
      mimeType,
      data,
      previewDataUrl,
    });

    if (i % 10 === 0 || i === capped.length - 1) {
      onProgress?.({
        phase: 'extracting',
        completed: i + 1,
        total: capped.length,
        message: `Extracted ${i + 1} / ${capped.length} assets`,
      });
    }
  }

  onProgress?.({
    phase: 'saving',
    completed: capped.length,
    total: capped.length,
    message: 'Saving to browser library…',
  });

  const stored: StoredImportedPack = {
    packId,
    importedAt: Date.now(),
    archiveName: file.name,
    assets,
  };

  const db = await openImportDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const req = tx.objectStore(STORE_NAME).put(stored);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  const hydrated = hydratePackAssets(packId, category, downloadUrl, stored);
  onProgress?.({
    phase: 'done',
    completed: hydrated.length,
    total: hydrated.length,
    message: `Imported ${hydrated.length} assets from ${file.name}`,
  });
  return hydrated;
}
