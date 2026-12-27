/**
 * Camera torch (flashlight) capability helpers and ambient luminance sampling
 * for Preview Mode low-light detection.
 */

const SAMPLE_W = 32;
const SAMPLE_H = 24;
let _sampleCanvas: HTMLCanvasElement | null = null;
let _sampleCtx: CanvasRenderingContext2D | null = null;

export function getVideoTrackFromStream(stream: MediaStream | null | undefined): MediaStreamTrack | null {
  if (!stream) return null;
  const tracks = stream.getVideoTracks();
  return tracks && tracks.length > 0 ? tracks[0] : null;
}

export function isTorchSupportedOnTrack(track: MediaStreamTrack | null | undefined): boolean {
  if (!track || typeof track.getCapabilities !== 'function') return false;
  try {
    const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
    return Boolean(caps && caps.torch === true);
  } catch {
    return false;
  }
}

export async function setTrackTorchEnabled(
  track: MediaStreamTrack | null | undefined,
  enabled: boolean
): Promise<boolean> {
  if (!isTorchSupportedOnTrack(track) || !track) return false;
  try {
    await track.applyConstraints({
      advanced: [{ torch: enabled } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Estimates average perceived luminance (0..255) from a live HTMLVideoElement.
 * Returns null when the video element has no decoded frame yet.
 */
export function sampleVideoLuminance(video: HTMLVideoElement | null | undefined): number | null {
  if (!video || video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    return null;
  }
  if (typeof document === 'undefined') return null;

  if (!_sampleCanvas) {
    _sampleCanvas = document.createElement('canvas');
    _sampleCanvas.width = SAMPLE_W;
    _sampleCanvas.height = SAMPLE_H;
    _sampleCtx = _sampleCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!_sampleCtx) return null;

  try {
    _sampleCtx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
    const data = _sampleCtx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
    let sum = 0;
    const pixels = SAMPLE_W * SAMPLE_H;
    for (let i = 0; i < data.length; i += 4) {
      // Rec. 709 perceived luminance
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    }
    return sum / pixels;
  } catch {
    return null;
  }
}
