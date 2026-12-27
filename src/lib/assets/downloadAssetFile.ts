export interface DownloadAssetOptions {
  url?: string;
  name: string;
  format?: string;
  fallbackPageUrl?: string;
}

function sanitizeFilename(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'asset'
  );
}

function inferExtension(url: string, format?: string): string {
  try {
    const pathname = url.startsWith('blob:') || url.startsWith('data:')
      ? ''
      : new URL(url, window.location.origin).pathname;
    const match = pathname.match(/\.([a-zA-Z0-9]{2,6})$/);
    if (match) return match[1].toLowerCase();
  } catch {
    // Ignore URL parse error
  }
  const fmt = (format || '').toLowerCase();
  if (fmt === 'gltf') return 'gltf';
  if (fmt === 'glb') return 'glb';
  if (fmt === 'png') return 'png';
  if (fmt === 'jpg' || fmt === 'jpeg') return 'jpg';
  if (fmt === 'svg') return 'svg';
  if (fmt === 'hdr') return 'hdr';
  return 'glb';
}

function triggerBrowserSave(href: string, filename: string) {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Downloads a 3D model, texture, sprite, or HDRI asset directly to the user's device.
 * Handles blob:/data: URLs, same-origin assets, direct CORS URLs, and falls back to /api/asset-proxy.
 */
export async function downloadAssetFile(options: DownloadAssetOptions): Promise<{ ok: boolean; filename: string; method: 'direct' | 'proxy' | 'fallback' | 'failed' }> {
  const { url, name, format, fallbackPageUrl } = options;
  const targetUrl = (url || '').trim();

  if (!targetUrl) {
    if (fallbackPageUrl) {
      triggerBrowserSave(fallbackPageUrl, sanitizeFilename(name));
      return { ok: true, filename: sanitizeFilename(name), method: 'fallback' };
    }
    return { ok: false, filename: sanitizeFilename(name), method: 'failed' };
  }

  const ext = inferExtension(targetUrl, format);
  const baseName = sanitizeFilename(name).replace(new RegExp(`\\.${ext}$`, 'i'), '');
  const filename = `${baseName}.${ext}`;

  // 1. Native blob: or data: URLs (local ZIP imports or inline data)
  if (targetUrl.startsWith('blob:') || targetUrl.startsWith('data:')) {
    triggerBrowserSave(targetUrl, filename);
    return { ok: true, filename, method: 'direct' };
  }

  // 2. Try direct fetch (works for same-origin and CORS-enabled CDNs like jsDelivr/GitHub/PolyHaven)
  const candidates: Array<{ fetchUrl: string; method: 'direct' | 'proxy' }> = [
    { fetchUrl: targetUrl, method: 'direct' },
  ];

  if (targetUrl.startsWith('https://')) {
    candidates.push({
      fetchUrl: `/api/asset-proxy?url=${encodeURIComponent(targetUrl)}`,
      method: 'proxy',
    });
  }

  for (const candidate of candidates) {
    try {
      const res = await fetch(candidate.fetchUrl);
      if (!res.ok) continue;
      const blob = await res.blob();
      if (!blob || blob.size === 0) continue;

      const objectUrl = URL.createObjectURL(blob);
      triggerBrowserSave(objectUrl, filename);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
      return { ok: true, filename, method: candidate.method };
    } catch {
      // Try next candidate
    }
  }

  // 3. Final fallback: trigger direct anchor link
  if (fallbackPageUrl || targetUrl) {
    triggerBrowserSave(fallbackPageUrl || targetUrl, filename);
    return { ok: true, filename, method: 'fallback' };
  }

  return { ok: false, filename, method: 'failed' };
}
