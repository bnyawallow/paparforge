/**
 * Lightweight 2D Canvas overlay renderer for live MediaPipe FaceLandmarker debugging.
 * Maps normalized video landmarks [0..1] through the exact CSS `object-fit: cover`
 * crop rectangle and optional horizontal selfie mirroring, plus coordinate-mapping
 * verification markers (center crosshair, face bbox, nose pixel readout, and optional
 * projected 3D anchor delta).
 */

export interface NormalizedLandmark2D {
  x: number;
  y: number;
  z?: number;
}

export interface FaceDebugDrawOptions {
  landmarks: NormalizedLandmark2D[] | null;
  matrixData?: ArrayLike<number> | null;
  projected3DAnchor?: { x: number; y: number } | null;
  videoWidth: number;
  videoHeight: number;
  mirrored?: boolean;
  delegate?: string;
  fps?: number;
  deviceLabel?: string;
  showMeshPoints?: boolean;
  showLabels?: boolean;
}

// Standard MediaPipe 478-point contour loops
const FACE_OVAL: number[] = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378,
  400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21,
  54, 103, 67, 109, 10,
];
const LEFT_EYE: number[] = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 33];
const RIGHT_EYE: number[] = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466, 263];
const LEFT_EYEBROW: number[] = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const RIGHT_EYEBROW: number[] = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
const NOSE_BRIDGE: number[] = [168, 6, 197, 195, 5, 4, 1];
const LIPS_OUTER: number[] = [
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37,
  39, 40, 185, 61,
];
const LIPS_INNER: number[] = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191, 78];

const ANCHOR_POINTS: { idx: number; label: string; color: string }[] = [
  { idx: 10, label: 'forehead', color: '#38bdf8' },
  { idx: 168, label: 'eyes', color: '#34d399' },
  { idx: 1, label: 'nose', color: '#fbbf24' },
  { idx: 13, label: 'mouth', color: '#fb7185' },
  { idx: 152, label: 'chin', color: '#22d3ee' },
  { idx: 234, label: 'L-ear', color: '#c084fc' },
  { idx: 454, label: 'R-ear', color: '#c084fc' },
  { idx: 50, label: 'L-cheek', color: '#f472b6' },
  { idx: 280, label: 'R-cheek', color: '#f472b6' },
];

export function computeCoverTransform(
  canvasWidth: number,
  canvasHeight: number,
  videoWidth: number,
  videoHeight: number
) {
  const vw = Math.max(1, videoWidth);
  const vh = Math.max(1, videoHeight);
  const cw = Math.max(1, canvasWidth);
  const ch = Math.max(1, canvasHeight);
  const vAspect = vw / vh;
  const cAspect = cw / ch;

  let renderW = cw;
  let renderH = ch;
  let offsetX = 0;
  let offsetY = 0;
  let cropAxis: 'X' | 'Y' | 'NONE' = 'NONE';

  if (Math.abs(cAspect - vAspect) > 0.02) {
    if (cAspect > vAspect) {
      renderW = cw;
      renderH = cw / vAspect;
      offsetY = (ch - renderH) * 0.5;
      cropAxis = 'Y';
    } else {
      renderH = ch;
      renderW = ch * vAspect;
      offsetX = (cw - renderW) * 0.5;
      cropAxis = 'X';
    }
  }

  return { renderW, renderH, offsetX, offsetY, vAspect, cAspect, cropAxis };
}

export function mapVideoPointToCoverCanvas(
  nx: number,
  ny: number,
  canvasWidth: number,
  canvasHeight: number,
  videoWidth: number,
  videoHeight: number,
  mirrored: boolean
): { x: number; y: number } {
  const { renderW, renderH, offsetX, offsetY } = computeCoverTransform(
    canvasWidth,
    canvasHeight,
    videoWidth,
    videoHeight
  );
  const px = mirrored ? 1 - nx : nx;
  return {
    x: offsetX + px * renderW,
    y: offsetY + ny * renderH,
  };
}

export function drawFaceDebugOverlay(
  canvas: HTMLCanvasElement,
  options: FaceDebugDrawOptions
): void {
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(1, Math.round(rect.width || canvas.clientWidth || 1));
  const cssH = Math.max(1, Math.round(rect.height || canvas.clientHeight || 1));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const landmarks = options.landmarks;
  const mirrored = options.mirrored !== false;
  const vw = Math.max(1, options.videoWidth || 640);
  const vh = Math.max(1, options.videoHeight || 480);
  const cover = computeCoverTransform(cssW, cssH, vw, vh);

  // Subtle viewport center crosshair (confirms optical/mirror center alignment)
  const cx = cssW * 0.5;
  const cy = cssH * 0.5;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy);
  ctx.lineTo(cx + 16, cy);
  ctx.moveTo(cx, cy - 16);
  ctx.lineTo(cx, cy + 16);
  ctx.stroke();
  ctx.setLineDash([]);

  // Small coordinate verification tag in bottom-left of canvas
  ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';
  const infoText = `Vid ${vw}x${vh} (${cover.vAspect.toFixed(2)}) | View ${cssW}x${cssH} (${cover.cAspect.toFixed(2)}) | Crop:${cover.cropAxis} | Mirror:${mirrored ? 'ON' : 'OFF'}`;
  const infoW = ctx.measureText(infoText).width;
  ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
  ctx.fillRect(10, cssH - 22, infoW + 10, 16);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(infoText, 15, cssH - 14);

  if (!landmarks || landmarks.length === 0) {
    ctx.restore();
    return;
  }

  const pt = (idx: number) => {
    const lm = landmarks[idx];
    if (!lm) return null;
    const px = mirrored ? 1 - lm.x : lm.x;
    return { x: cover.offsetX + px * cover.renderW, y: cover.offsetY + lm.y * cover.renderH };
  };

  // Compute tight face bounding box in mapped canvas coordinates
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  // All 478 mesh points (subtle coverage dots)
  if (options.showMeshPoints !== false) {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
  }
  for (let i = 0; i < landmarks.length; i++) {
    const p = pt(i);
    if (!p) continue;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (options.showMeshPoints !== false) {
      ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
  }

  if (Number.isFinite(minX) && Number.isFinite(minY)) {
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(minX, minY, bw, bh);
    ctx.setLineDash([]);
    const bboxLabel = `${Math.round(bw)}x${Math.round(bh)}px`;
    ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
    ctx.fillRect(minX, Math.max(2, minY - 14), ctx.measureText(bboxLabel).width + 6, 12);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(bboxLabel, minX + 3, Math.max(8, minY - 8));
  }

  const drawPath = (indices: number[], stroke: string, lineWidth: number) => {
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < indices.length; i++) {
      const p = pt(indices[i]);
      if (!p) continue;
      if (!started) {
        ctx.moveTo(p.x, p.y);
        started = true;
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    if (started) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  };

  // Color-coded facial feature contours
  drawPath(FACE_OVAL, 'rgba(34, 211, 238, 0.85)', 1.5);
  drawPath(LEFT_EYEBROW, 'rgba(56, 189, 248, 0.85)', 1.4);
  drawPath(RIGHT_EYEBROW, 'rgba(56, 189, 248, 0.85)', 1.4);
  drawPath(LEFT_EYE, 'rgba(52, 211, 153, 0.95)', 1.5);
  drawPath(RIGHT_EYE, 'rgba(52, 211, 153, 0.95)', 1.5);
  drawPath(NOSE_BRIDGE, 'rgba(251, 191, 36, 0.9)', 1.4);
  drawPath(LIPS_OUTER, 'rgba(251, 113, 133, 0.9)', 1.5);
  drawPath(LIPS_INNER, 'rgba(244, 63, 94, 0.65)', 1.1);

  // Iris center dots (MediaPipe indices 468 & 473)
  [468, 473].forEach((irisIdx) => {
    const p = pt(irisIdx);
    if (!p) return;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#34d399';
    ctx.fill();
  });

  // Key AR anchor markers with readable tags
  ANCHOR_POINTS.forEach(({ idx, label, color }) => {
    const p = pt(idx);
    if (!p) return;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (options.showLabels !== false) {
      const tx = p.x + 6;
      const ty = p.y - 1;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
      ctx.fillRect(tx - 2, ty - 6, tw + 4, 12);
      ctx.fillStyle = color;
      ctx.fillText(label, tx, ty);
    }
  });

  // Nose coordinate readout (proves normalized -> canvas pixel mapping)
  const noseLm = landmarks[1];
  const nosePt = pt(1);
  if (noseLm && nosePt) {
    const noseReadout = `2D(${noseLm.x.toFixed(2)},${noseLm.y.toFixed(2)})->(${Math.round(nosePt.x)},${Math.round(nosePt.y)})`;
    const tw = ctx.measureText(noseReadout).width;
    ctx.fillStyle = 'rgba(10, 12, 18, 0.78)';
    ctx.fillRect(nosePt.x - tw * 0.5 - 3, nosePt.y + 14, tw + 6, 12);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(noseReadout, nosePt.x - tw * 0.5, nosePt.y + 20);
  }

  // Projected 3D face-root verification crosshair + 2D↔3D pixel delta
  if (options.projected3DAnchor && Number.isFinite(options.projected3DAnchor.x) && Number.isFinite(options.projected3DAnchor.y)) {
    const p3 = options.projected3DAnchor;
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(p3.x, p3.y, 8, 0, Math.PI * 2);
    ctx.moveTo(p3.x - 12, p3.y);
    ctx.lineTo(p3.x + 12, p3.y);
    ctx.moveTo(p3.x, p3.y - 12);
    ctx.lineTo(p3.x, p3.y + 12);
    ctx.stroke();
    const delta = nosePt ? Math.round(Math.hypot(p3.x - nosePt.x, p3.y - nosePt.y)) : null;
    const tag = delta !== null ? `3D Δ${delta}px` : '3D';
    ctx.fillStyle = 'rgba(10, 12, 18, 0.8)';
    ctx.fillRect(p3.x + 11, p3.y - 14, ctx.measureText(tag).width + 6, 12);
    ctx.fillStyle = '#e879f9';
    ctx.fillText(tag, p3.x + 14, p3.y - 8);
  }

  // Live RGB Head-Pose Axis Triad from facialTransformationMatrixes[0]
  if (options.matrixData && options.matrixData.length === 16 && nosePt) {
    const m = options.matrixData;
    const axisLen = Math.min(cssW, cssH) * 0.12;
    const signX = mirrored ? -1 : 1;
    const axes = [
      { vx: m[0] * signX, vy: -m[1], color: '#ef4444', label: 'X' },
      { vx: m[4] * signX, vy: -m[5], color: '#22c55e', label: 'Y' },
      { vx: m[8] * signX, vy: -m[9], color: '#3b82f6', label: 'Z' },
    ];
    axes.forEach((a) => {
      const ex = nosePt.x + a.vx * axisLen;
      const ey = nosePt.y + a.vy * axisLen;
      ctx.beginPath();
      ctx.moveTo(nosePt.x, nosePt.y);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = a.color;
      ctx.fillText(a.label, ex + 3, ey);
    });
  }

  ctx.restore();
}
