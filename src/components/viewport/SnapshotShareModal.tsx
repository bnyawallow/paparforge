import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Download,
  Share2,
  Copy,
  Mail,
  Sparkles,
  Camera,
  Check,
  Sliders,
  Clock,
  ZoomIn,
  RefreshCw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useTheme } from '../../lib/theme';

export interface SnapshotShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  rawImageDataUrl: string;
  onRetake?: () => void;
  initialWatermark?: string;
  initialIncludeTimestamp?: boolean;
}

export type SnapshotFrameStyle = 'clean' | 'ar-hud' | 'polaroid' | 'cinematic';

export const SnapshotShareModal: React.FC<SnapshotShareModalProps> = ({
  isOpen,
  onClose,
  rawImageDataUrl,
  onRetake,
  initialWatermark = 'Captured with papAR Forge',
  initialIncludeTimestamp = true,
}) => {
  const t = useTheme();
  const [watermark, setWatermark] = useState<string>(initialWatermark);
  const [showWatermark, setShowWatermark] = useState<boolean>(false);
  const [showTimestamp, setShowTimestamp] = useState<boolean>(false);
  const [watermarkPosition, setWatermarkPosition] = useState<
    'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'
  >('bottom-right');
  const [frameStyle, setFrameStyle] = useState<SnapshotFrameStyle>('clean');
  const [showCustomize, setShowCustomize] = useState<boolean>(false);

  const [composedDataUrl, setComposedDataUrl] = useState<string>(rawImageDataUrl);
  const [composedBlob, setComposedBlob] = useState<Blob | null>(null);

  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [shareStatus, setShareStatus] = useState<'idle' | 'shared' | 'downloaded'>('idle');
  const [isComposing, setIsComposing] = useState<boolean>(false);
  const [viewZoom, setViewZoom] = useState<boolean>(false);
  const [captureTime] = useState<string>(() => {
    const now = new Date();
    return now.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Reset to clean quick view whenever a fresh capture opens
  useEffect(() => {
    if (isOpen) {
      setShowCustomize(false);
      setFrameStyle('clean');
      setShowWatermark(false);
      setShowTimestamp(false);
      setWatermark(initialWatermark || 'Captured with papAR Forge');
      setShareStatus('idle');
      setCopyStatus('idle');
    }
  }, [isOpen, initialWatermark, initialIncludeTimestamp]);

  const isWebShareSupported = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const isFileShareSupported =
    typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';

  useEffect(() => {
    if (!rawImageDataUrl) return;

    let isMounted = true;
    setIsComposing(true);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!isMounted) return;

      const canvas = canvasRef.current || document.createElement('canvas');
      canvasRef.current = canvas;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;

      if (frameStyle === 'polaroid') {
        const borderSide = Math.round(width * 0.05);
        const borderTop = Math.round(height * 0.05);
        const borderBottom = Math.round(height * 0.18);
        canvas.width = width + borderSide * 2;
        canvas.height = height + borderTop + borderBottom;

        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, borderSide, borderTop, width, height);

        ctx.fillStyle = '#0f172a';
        ctx.font = `600 ${Math.max(16, Math.round(height * 0.036))}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const labelText = showWatermark && watermark ? watermark : 'papAR Forge Snapshot';
        ctx.fillText(labelText, canvas.width / 2, height + borderTop + borderBottom * 0.45);

        if (showTimestamp) {
          ctx.fillStyle = '#475569';
          ctx.font = `500 ${Math.max(11, Math.round(height * 0.02))}px ui-monospace, monospace`;
          ctx.fillText(captureTime, canvas.width / 2, height + borderTop + borderBottom * 0.78);
        }
      } else {
        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);

        if (frameStyle === 'cinematic') {
          const barHeight = Math.round(height * 0.08);
          ctx.fillStyle = '#090d16';
          ctx.fillRect(0, 0, width, barHeight);
          ctx.fillRect(0, height - barHeight, width, barHeight);

          ctx.fillStyle = '#60a5fa';
          ctx.font = `600 ${Math.max(11, Math.round(height * 0.022))}px ui-monospace, monospace`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText('PAPAR FORGE CAPTURE', Math.round(width * 0.04), barHeight / 2);

          if (showTimestamp) {
            ctx.fillStyle = '#cbd5e1';
            ctx.textAlign = 'right';
            ctx.fillText(captureTime, width - Math.round(width * 0.04), barHeight / 2);
          }
        }

        if (frameStyle === 'ar-hud') {
          const m = Math.round(Math.min(width, height) * 0.05);
          const cornerLen = Math.round(m * 1.4);
          const strokeW = Math.max(3, Math.round(width * 0.0045));

          ctx.strokeStyle = '#60a5fa';
          ctx.lineWidth = strokeW;
          ctx.lineCap = 'round';

          ctx.beginPath();
          ctx.moveTo(m, m + cornerLen);
          ctx.lineTo(m, m);
          ctx.lineTo(m + cornerLen, m);
          ctx.moveTo(width - m - cornerLen, m);
          ctx.lineTo(width - m, m);
          ctx.lineTo(width - m, m + cornerLen);
          ctx.moveTo(m, height - m - cornerLen);
          ctx.lineTo(m, height - m);
          ctx.lineTo(m + cornerLen, height - m);
          ctx.moveTo(width - m - cornerLen, height - m);
          ctx.lineTo(width - m, height - m);
          ctx.lineTo(width - m, height - m - cornerLen);
          ctx.stroke();
        }

        if (frameStyle !== 'cinematic') {
          if (showWatermark && watermark.trim()) {
            const fontSize = Math.max(12, Math.round(height * 0.028));
            ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;

            const paddingX = Math.round(fontSize * 0.85);
            const paddingY = Math.round(fontSize * 0.45);
            const boxWidth = ctx.measureText(watermark).width + paddingX * 2;
            const boxHeight = fontSize + paddingY * 2;
            const margin = Math.round(Math.min(width, height) * 0.04);

            let bx = width - boxWidth - margin;
            let by = height - boxHeight - margin;
            if (watermarkPosition === 'bottom-left') bx = margin;
            else if (watermarkPosition === 'top-right') by = margin;
            else if (watermarkPosition === 'top-left') {
              bx = margin;
              by = margin;
            }

            ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
            ctx.beginPath();
            ctx.roundRect(bx, by, boxWidth, boxHeight, Math.round(boxHeight * 0.3));
            ctx.fill();

            ctx.strokeStyle = 'rgba(96, 165, 250, 0.55)';
            ctx.lineWidth = Math.max(1, Math.round(width * 0.002));
            ctx.stroke();

            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(watermark, bx + paddingX, by + boxHeight / 2);
          }

          if (showTimestamp) {
            const fontSize = Math.max(11, Math.round(height * 0.021));
            ctx.font = `500 ${fontSize}px ui-monospace, monospace`;

            const paddingX = Math.round(fontSize * 0.75);
            const paddingY = Math.round(fontSize * 0.4);
            const boxWidth = ctx.measureText(captureTime).width + paddingX * 2;
            const boxHeight = fontSize + paddingY * 2;
            const margin = Math.round(Math.min(width, height) * 0.04);

            const tx = watermarkPosition === 'bottom-left' ? width - boxWidth - margin : margin;
            const ty = height - boxHeight - margin;

            ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
            ctx.beginPath();
            ctx.roundRect(tx, ty, boxWidth, boxHeight, Math.round(boxHeight * 0.3));
            ctx.fill();

            ctx.fillStyle = '#e2e8f0';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(captureTime, tx + paddingX, ty + boxHeight / 2);
          }
        }
      }

      const finalDataUrl = canvas.toDataURL('image/png', 0.96);
      setComposedDataUrl(finalDataUrl);

      canvas.toBlob(
        (blob) => {
          if (isMounted && blob) {
            setComposedBlob(blob);
          }
          if (isMounted) setIsComposing(false);
        },
        'image/png',
        0.96
      );
    };

    img.src = rawImageDataUrl;
    return () => {
      isMounted = false;
    };
  }, [rawImageDataUrl, watermark, showWatermark, showTimestamp, watermarkPosition, frameStyle, captureTime]);

  if (!isOpen) return null;

  const getFormattedFilename = () => {
    const d = new Date();
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const timeStr = `${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
    return `papAR_Screenshot_${dateStr}_${timeStr}.png`;
  };

  const handleSavePng = () => {
    const link = document.createElement('a');
    link.download = getFormattedFilename();
    link.href = composedDataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setShareStatus('downloaded');
    setTimeout(() => setShareStatus('idle'), 2600);
  };

  // Native device share sheet for PNG file, falling back cleanly to PNG download
  const handleNativeShare = async () => {
    const filename = getFormattedFilename();
    const shareTitle = 'papAR Forge Screenshot';
    const shareText = 'Captured with papAR Forge';

    try {
      let blob = composedBlob;
      if (!blob && composedDataUrl) {
        const res = await fetch(composedDataUrl);
        blob = await res.blob();
      }
      if (blob && isFileShareSupported) {
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ title: shareTitle, text: shareText, files: [file] });
          setShareStatus('shared');
          setTimeout(() => setShareStatus('idle'), 2800);
          return;
        }
      }
      if (isWebShareSupported) {
        await navigator.share({ title: shareTitle, text: shareText, url: window.location.href });
        setShareStatus('shared');
        setTimeout(() => setShareStatus('idle'), 2800);
        return;
      }
      handleSavePng();
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        handleSavePng();
      }
    }
  };

  const handleCopyImage = async () => {
    try {
      if (composedBlob && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': composedBlob })]);
        setCopyStatus('copied');
        setTimeout(() => setCopyStatus('idle'), 2400);
        return;
      }
      setCopyStatus('error');
      setTimeout(() => setCopyStatus('idle'), 2400);
    } catch {
      setCopyStatus('error');
      setTimeout(() => setCopyStatus('idle'), 2400);
    }
  };

  const handleShareEmail = () => {
    const subject = encodeURIComponent('papAR Forge Screenshot');
    const body = encodeURIComponent(
      `Captured an AR screenshot on ${captureTime}.\n\nView experience: ${window.location.href}`
    );
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const secondaryBtn = t.isLight
    ? 'bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900'
    : 'bg-[#1B2436] hover:bg-[#253149] border border-[#334155] text-slate-100';

  const cardSurface = t.isLight
    ? 'bg-slate-50 border border-slate-300'
    : 'bg-[#0B1220] border border-[#334155]';

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 backdrop-blur-md ${
        t.isLight ? 'bg-slate-900/55' : 'bg-black/80'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative w-full max-w-xl max-h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
          t.isLight
            ? 'bg-white border-slate-300 text-slate-900 shadow-slate-900/20'
            : 'bg-[#111827] border-[#334155] text-slate-50 shadow-black/70'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-4 py-3 border-b ${
            t.isLight ? 'bg-[#E2E8F0] border-slate-300' : 'bg-[#1B2436] border-[#334155]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg border flex items-center justify-center ${
                t.isLight
                  ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                  : 'bg-[#2563EB]/25 border-[#60A5FA]/45 text-[#93C5FD]'
              }`}
            >
              <Camera size={16} />
            </div>
            <div>
              <h2 className="text-sm font-semibold leading-tight">Screenshot Ready</h2>
              <p className={`text-[11px] ${t.isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                Save as PNG or share directly to other apps
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {onRetake && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRetake();
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${secondaryBtn}`}
                title="Retake screenshot"
              >
                <RefreshCw size={12} />
                <span className="hidden sm:inline">Retake</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${secondaryBtn}`}
              title="Close"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Crisp PNG Preview */}
          <div
            className={`relative rounded-xl border overflow-hidden flex items-center justify-center select-none ${
              t.isLight ? 'bg-slate-200/75 border-slate-300' : 'bg-[#070B12] border-[#334155]'
            }`}
          >
            <img
              src={composedDataUrl}
              alt="AR Screenshot Preview"
              onClick={() => setViewZoom((z) => !z)}
              className={`max-w-full max-h-[46vh] object-contain transition-transform duration-200 ${
                viewZoom ? 'scale-125 cursor-zoom-out' : 'cursor-zoom-in'
              }`}
            />
            {isComposing && (
              <div className="theme-lock-dark absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center gap-2 text-xs font-medium text-white">
                <div className="w-4 h-4 rounded-full border-2 border-blue-400 border-t-transparent animate-spin" />
                Rendering PNG…
              </div>
            )}
            <button
              type="button"
              onClick={() => setViewZoom((z) => !z)}
              className="theme-lock-dark absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-[10px] font-medium border border-white/20 flex items-center gap-1 cursor-pointer"
            >
              <ZoomIn size={12} />
              <span>{viewZoom ? 'Reset' : 'Zoom'}</span>
            </button>
          </div>

          {/* Primary Quick Actions: Save PNG & Share to Apps */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleSavePng}
              className={`py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm ${
                t.isLight
                  ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                  : 'bg-[#2563EB] hover:bg-[#3B82F6] text-white'
              }`}
            >
              {shareStatus === 'downloaded' ? <Check size={15} /> : <Download size={15} />}
              <span>{shareStatus === 'downloaded' ? 'Saved PNG' : 'Save PNG'}</span>
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              className={`py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm ${
                t.isLight
                  ? 'bg-[#047857] hover:bg-[#065F46] text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
              title="Open device share sheet (or download PNG if unsupported)"
            >
              {shareStatus === 'shared' ? <Check size={15} /> : <Share2 size={15} />}
              <span>{shareStatus === 'shared' ? 'Shared!' : 'Share to Apps'}</span>
            </button>
          </div>

          {/* Secondary Compact Actions + Optional Frame Studio Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyImage}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${secondaryBtn}`}
              >
                {copyStatus === 'copied' ? <Check size={13} /> : <Copy size={13} />}
                <span>
                  {copyStatus === 'copied'
                    ? 'Copied PNG'
                    : copyStatus === 'error'
                      ? 'Unavailable'
                      : 'Copy Image'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleShareEmail}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${secondaryBtn}`}
              >
                <Mail size={13} />
                <span>Email</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowCustomize((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                showCustomize
                  ? t.isLight
                    ? 'bg-[#DBEAFE] border border-[#60A5FA] text-[#1E3A8A]'
                    : 'bg-[#1E3A8A]/50 border border-[#60A5FA]/60 text-[#BFDBFE]'
                  : secondaryBtn
              }`}
            >
              <Sliders size={12} />
              <span>Frame Studio</span>
              {showCustomize ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>

          {/* Optional Frame Studio Drawer (collapsed by default for fast one-tap workflow) */}
          {showCustomize && (
            <div className={`p-3 rounded-xl space-y-3 ${cardSurface}`}>
              <div className="space-y-1.5">
                <div className={`text-[10.5px] font-semibold uppercase tracking-wide ${t.textMuted}`}>
                  Frame Style
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['clean', 'ar-hud', 'cinematic', 'polaroid'] as SnapshotFrameStyle[]).map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setFrameStyle(style)}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-medium capitalize border cursor-pointer transition-colors ${
                        frameStyle === style
                          ? t.isLight
                            ? 'bg-[#DBEAFE] border-[#3B82F6] text-[#1E3A8A]'
                            : 'bg-[#2563EB]/30 border-[#60A5FA] text-[#BFDBFE]'
                          : t.isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-[#111827] border-[#334155] text-slate-300 hover:bg-[#1B2436]'
                      }`}
                    >
                      {style.replace('-', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Sparkles size={13} className={t.brandIcon} />
                    Add watermark badge
                  </span>
                  <input
                    type="checkbox"
                    checked={showWatermark}
                    onChange={(e) => setShowWatermark(e.target.checked)}
                    className="accent-blue-600 cursor-pointer"
                  />
                </label>

                {showWatermark && (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={watermark}
                      onChange={(e) => setWatermark(e.target.value)}
                      placeholder="Watermark text..."
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none ${t.bgInput}`}
                    />
                    {frameStyle !== 'polaroid' && frameStyle !== 'cinematic' && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className={t.textMuted}>Position</span>
                        <div className="flex items-center gap-1">
                          {(['bottom-right', 'bottom-left', 'top-right', 'top-left'] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => setWatermarkPosition(pos)}
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                                watermarkPosition === pos
                                  ? t.isLight
                                    ? 'bg-[#DBEAFE] border-[#3B82F6] text-[#1E3A8A]'
                                    : 'bg-[#2563EB]/30 border-[#60A5FA] text-[#BFDBFE]'
                                  : t.isLight
                                    ? 'bg-white border-slate-300 text-slate-600'
                                    : 'bg-[#111827] border-[#334155] text-slate-300'
                              }`}
                            >
                              {pos.replace('bottom-', 'B-').replace('top-', 'T-').replace('right', 'R').replace('left', 'L')}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Clock size={13} className={t.brandIcon} />
                    Include timestamp
                  </span>
                  <input
                    type="checkbox"
                    checked={showTimestamp}
                    onChange={(e) => setShowTimestamp(e.target.checked)}
                    className="accent-blue-600 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
