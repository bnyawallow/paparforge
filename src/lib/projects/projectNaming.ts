export type TrackingModeKey = 'image' | 'face' | 'surface' | 'world';

export const TRACKING_MODE_LABELS: Record<TrackingModeKey, string> = {
  image: 'Image Target',
  face: 'Face AR',
  surface: 'Surface AR',
  world: 'World AR',
};

export const TRACKING_MODE_SHORT_LABELS: Record<TrackingModeKey, string> = {
  image: 'Image',
  face: 'Face',
  surface: 'Surface',
  world: 'World',
};

/**
 * Computes the next collision-free sequential project name for a tracking mode,
 * e.g. "Image Target 1", "Image Target 2", "Face AR 1".
 */
export function getNextDefaultProjectName(
  mode: TrackingModeKey,
  existingProjects: Array<{ name?: string }>
): string {
  const baseLabel = TRACKING_MODE_LABELS[mode] || 'AR Project';
  const escaped = baseLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}\\s+(\\d+)$`, 'i');

  let maxNum = 0;
  for (const proj of existingProjects) {
    const trimmed = (proj?.name || '').trim();
    const match = trimmed.match(pattern);
    if (match) {
      const n = parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `${baseLabel} ${maxNum + 1}`;
}

export function resolveProjectTrackingMode(proj: any): TrackingModeKey {
  const mode = proj?.settings?.trackingMode;
  if (mode === 'face' || mode === 'surface' || mode === 'world' || mode === 'image') {
    return mode;
  }
  const scenes = proj?.scenes ? Object.values(proj.scenes) : [];
  for (const sc of scenes as any[]) {
    if (sc?.targetType === 'face' || sc?.targetType === 'surface' || sc?.targetType === 'world') {
      return sc.targetType;
    }
  }
  return 'image';
}
