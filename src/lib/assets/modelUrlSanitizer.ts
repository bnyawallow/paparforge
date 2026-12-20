export interface ModelSanitizeHints {
  name?: string;
  category?: string;
  tags?: string[];
}

function isKnownDeadPlaceholderUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (lower.includes('pascalorg/editor')) return true;
  if (lower.includes('khronosgroup/gltf-sample-assets') && /\/model\.glb(\?|$)/.test(lower)) {
    return true;
  }
  if (lower.includes('images.unsplash.com')) return true;
  if (/\.(webp|jpe?g|png|gif|svg)(\?|$)/i.test(lower) && !lower.startsWith('data:model')) {
    return true;
  }
  return false;
}

/**
 * Strict model URL resolver.
 * Never substitutes broken or missing GLB URLs with unrelated models or fake
 * procedural primitives (`primitive:box`, `primitive:table`, etc.).
 * Returns the exact GLB URL when valid, or `''` so callers render an explicit
 * missing-model indicator instead of silently showing the wrong geometry.
 */
export function resolveSafeModelUrl(rawUrl?: string, _hints?: ModelSanitizeHints): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const u = rawUrl.trim();
  if (!u) return '';
  if (u.startsWith('primitive:')) return '';
  if (isKnownDeadPlaceholderUrl(u)) return '';
  return u;
}

/**
 * Filters out known dead thumbnail endpoints so Asset Cards only display
 * verified original thumbnails or live GLB studio snapshots.
 */
export function resolveSafeThumbnailUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const u = rawUrl.trim();
  const lower = u.toLowerCase();
  if (
    lower.includes('khronosgroup/gltf-sample-assets') &&
    /\/thumbnail\.webp(\?|$)/.test(lower)
  ) {
    return '';
  }
  if (lower.includes('pascalorg/editor')) return '';
  if (lower.includes('images.unsplash.com')) return '';
  if (lower.includes('editor.pascal.app/items/shower/thumbnail.webp')) return '';
  return u;
}
