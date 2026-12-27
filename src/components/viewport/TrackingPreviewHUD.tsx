import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  Grid,
  Pause,
  Play,
  RefreshCw,
  Ruler,
  Scan,
  Smile,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { playCachedAudio } from '../../lib/audioManager';
import { DEFAULT_ART_POSTER_TEXTURE } from '../../lib/arTargetTexture';

interface TrackingPreviewHUDProps {
  trackingStable: boolean;
  trackingLost?: boolean;
  onResetTracking: () => void;
  orbitControlsRef?: React.RefObject<any>;
  canvasContainerRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * Tailored live Preview Mode HUD overlays matching exported WebAR apps 1:1
 * for all 4 locked tracking types: Face, Surface, Image, and World.
 */
export function TrackingPreviewHUD({
  trackingStable,
  trackingLost = false,
  onResetTracking,
  orbitControlsRef,
  canvasContainerRef,
}: TrackingPreviewHUDProps) {
  const settings = useEditorStore((s) => s.settings);
  const objects = useEditorStore((s) => s.objects);
  const updateObject = useEditorStore((s) => s.updateObject);
  const updateSettings = useEditorStore((s) => s.updateSettings);
  const faceMotionSimEnabled = useEditorStore((s) => s.faceMotionSimEnabled);
  const toggleFaceMotionSim = useEditorStore((s) => s.toggleFaceMotionSim);
  const surfaceDimensionOverlayEnabled = useEditorStore((s) => s.surfaceDimensionOverlayEnabled);
  const toggleSurfaceDimensionOverlay = useEditorStore((s) => s.toggleSurfaceDimensionOverlay);
  const addToast = useEditorStore((s) => s.addToast);

  const [showRuler, setShowRuler] = useState(true);
  const [headingDeg, setHeadingDeg] = useState(0);
  const [flashActive, setFlashActive] = useState(false);

  const targetObj = useMemo(
    () =>
      Object.values(objects).find(
        (o) =>
          o.type === 'imageTarget' ||
          o.properties?.targetType === 'face' ||
          o.properties?.targetType === 'surface' ||
          o.properties?.targetType === 'world'
      ),
    [objects]
  );

  const trackingMode = (
    targetObj?.properties?.targetType ||
    settings.trackingMode ||
    'image'
  ) as 'image' | 'face' | 'surface' | 'world';

  // Attached Face AR effects / wearables for live effect carousel
  const faceEffects = useMemo(() => {
    if (trackingMode !== 'face' || !targetObj) return [];
    return (targetObj.children || [])
      .map((id) => objects[id])
      .filter(Boolean);
  }, [trackingMode, targetObj, objects]);

  // Smoothly sample camera azimuth angle for the World AR Compass Minimap
  useEffect(() => {
    if (trackingMode !== 'world') return;
    let rafId = 0;
    const tick = () => {
      const ctrl = orbitControlsRef?.current;
      if (ctrl && typeof ctrl.getAzimuthalAngle === 'function') {
        const deg = Math.round((-ctrl.getAzimuthalAngle() * 180) / Math.PI);
        setHeadingDeg(((deg % 360) + 360) % 360);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [trackingMode, orbitControlsRef]);

  const handleCaptureSelfie = () => {
    const container = canvasContainerRef?.current;
    const canvas = container?.querySelector('canvas');
    if (!canvas) {
      addToast('Camera canvas unavailable for capture');
      return;
    }
    try {
      setFlashActive(true);
      setTimeout(() => setFlashActive(false), 180);
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const safeName = (settings.projectName || 'papar-face-ar').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
      link.download = `${safeName}-${Date.now()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      playCachedAudio('/sounds/ui/click_soft.wav', false, 0.5);
      addToast('Captured AR selfie PNG');
    } catch {
      addToast('Could not capture snapshot');
    }
  };

  const handleResetPlacement = () => {
    if (targetObj) {
      updateObject(targetObj.id, { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
    }
    onResetTracking();
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(trackingMode === 'world' ? 'World anchor recentered' : 'Placement reset to origin');
  };

  // ==========================================================
  // FACE AR — Selfie Frame, Effect Carousel & Capture Button
  // ==========================================================
  if (trackingMode === 'face') {
    return (
      <>
        {/* Subtle camera shutter flash */}
        {flashActive && (
          <div className="absolute inset-0 bg-white/80 z-50 pointer-events-none transition-opacity duration-150" />
        )}

        {/* Top compact Face AR status bar */}
        <div className="absolute top-12 inset-x-3 z-30 flex items-center justify-between pointer-events-auto select-none">
          <div
            className={`px-2.5 py-1 rounded-lg border backdrop-blur-md flex items-center gap-1.5 text-[10px] font-medium transition-colors ${
              trackingStable
                ? 'bg-emerald-950/75 border-emerald-500/45 text-emerald-200'
                : trackingLost
                  ? 'bg-amber-950/75 border-amber-500/50 text-amber-200'
                  : 'bg-zinc-950/80 border-sky-400/35 text-sky-200'
            }`}
          >
            {trackingStable ? (
              <CheckCircle2 size={12} className="text-emerald-400" />
            ) : trackingLost ? (
              <AlertTriangle size={12} className="text-amber-400" />
            ) : (
              <Smile size={12} className="text-sky-400" />
            )}
            <span>
              {trackingStable ? 'Face Detected' : trackingLost ? 'Face Lost' : 'Searching Face…'}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => updateSettings({ showFaceMesh: !(settings.showFaceMesh ?? false) })}
              className={`p-1.5 rounded-lg border backdrop-blur-md transition-colors cursor-pointer ${
                settings.showFaceMesh
                  ? 'bg-indigo-600/35 border-indigo-400/50 text-indigo-200'
                  : 'bg-zinc-950/75 border-white/12 text-zinc-300 hover:text-white'
              }`}
              title="Toggle UV Mesh Wireframe"
            >
              <Grid size={12} />
            </button>
            <button
              type="button"
              onClick={toggleFaceMotionSim}
              className={`p-1.5 rounded-lg border backdrop-blur-md transition-colors cursor-pointer ${
                faceMotionSimEnabled
                  ? 'bg-emerald-500/25 border-emerald-400/40 text-emerald-200'
                  : 'bg-zinc-950/75 border-white/12 text-zinc-300 hover:text-white'
              }`}
              title="Toggle head motion simulation"
            >
              {faceMotionSimEnabled ? <Pause size={12} /> : <Play size={12} />}
            </button>
            <button
              type="button"
              onClick={onResetTracking}
              className="p-1.5 rounded-lg bg-zinc-950/75 border border-white/12 text-zinc-300 hover:text-white backdrop-blur-md cursor-pointer"
              title="Recenter Face Tracking"
            >
              <RefreshCw size={12} />
            </button>
          </div>
        </div>

        {/* Portrait selfie framing guide brackets */}
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-20">
          <div
            className={`relative w-52 h-64 rounded-[84px] transition-opacity duration-300 ${
              trackingStable ? 'opacity-25' : 'opacity-100'
            }`}
          >
            <div
              className={`absolute top-2 left-5 w-5 h-5 border-t-2 border-l-2 rounded-tl-xl transition-colors ${
                trackingStable
                  ? 'border-emerald-400/80'
                  : trackingLost
                    ? 'border-amber-400'
                    : 'border-sky-300/85'
              }`}
            />
            <div
              className={`absolute top-2 right-5 w-5 h-5 border-t-2 border-r-2 rounded-tr-xl transition-colors ${
                trackingStable
                  ? 'border-emerald-400/80'
                  : trackingLost
                    ? 'border-amber-400'
                    : 'border-sky-300/85'
              }`}
            />
            <div
              className={`absolute bottom-2 left-5 w-5 h-5 border-b-2 border-l-2 rounded-bl-xl transition-colors ${
                trackingStable
                  ? 'border-emerald-400/80'
                  : trackingLost
                    ? 'border-amber-400'
                    : 'border-sky-300/85'
              }`}
            />
            <div
              className={`absolute bottom-2 right-5 w-5 h-5 border-b-2 border-r-2 rounded-br-xl transition-colors ${
                trackingStable
                  ? 'border-emerald-400/80'
                  : trackingLost
                    ? 'border-amber-400'
                    : 'border-sky-300/85'
              }`}
            />
            {!trackingStable && (
              <div
                className={`absolute -bottom-8 inset-x-0 text-center text-[10px] font-medium drop-shadow ${
                  trackingLost ? 'text-amber-300' : 'text-white/85'
                }`}
              >
                {trackingLost ? 'Face lost — center your face inside frame' : 'Align your face inside the frame'}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Effect Carousel + Capture Shutter */}
        <div className="absolute bottom-20 inset-x-3 z-30 flex flex-col items-center gap-2.5 pointer-events-auto select-none">
          {faceEffects.length > 0 && (
            <div className="flex items-center gap-1.5 max-w-full overflow-x-auto px-2 py-1 rounded-xl bg-zinc-950/80 border border-white/12 backdrop-blur-md scrollbar-none">
              {faceEffects.map((eff) => {
                const isOn = eff.visible !== false;
                return (
                  <button
                    key={eff.id}
                    type="button"
                    onClick={() => {
                      updateObject(eff.id, { visible: !isOn });
                      playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                      isOn
                        ? 'bg-indigo-600/35 border-indigo-400/60 text-white'
                        : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {isOn ? <Eye size={10} className="text-indigo-300" /> : <EyeOff size={10} />}
                    <span className="max-w-[90px] truncate">{eff.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Selfie Capture Shutter Button */}
          <button
            type="button"
            onClick={handleCaptureSelfie}
            className="w-14 h-14 rounded-full bg-white/15 border-2 border-white p-1 flex items-center justify-center shadow-2xl hover:bg-white/25 active:scale-95 transition-all cursor-pointer"
            title="Capture Selfie Photo (PNG)"
          >
            <div className="w-full h-full rounded-full bg-white flex items-center justify-center text-zinc-950">
              <Camera size={20} />
            </div>
          </button>
        </div>
      </>
    );
  }

  // ==========================================================
  // SURFACE AR — Reticle HUD, Metric Scale Ruler & Reset
  // ==========================================================
  if (trackingMode === 'surface') {
    return (
      <>
        <div className="absolute top-12 inset-x-3 z-30 flex items-center justify-between pointer-events-auto select-none">
          <div className="px-2.5 py-1 rounded-lg bg-zinc-950/82 border border-emerald-500/35 backdrop-blur-md flex items-center gap-1.5 text-[10px] font-medium text-emerald-200">
            <Scan size={12} className="text-emerald-400" />
            <span>{trackingStable ? 'Surface Ready' : 'Scanning Surface'}</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const next = settings.surfaceOrientation === 'vertical' ? 'horizontal' : 'vertical';
                updateSettings({ surfaceOrientation: next });
                playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);
              }}
              className="px-2 py-1 rounded-lg bg-zinc-950/80 border border-white/12 text-[10px] font-medium text-zinc-200 hover:text-white backdrop-blur-md cursor-pointer"
            >
              {settings.surfaceOrientation === 'vertical' ? 'Wall' : 'Floor'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowRuler((r) => !r);
                toggleSurfaceDimensionOverlay();
              }}
              className={`p-1.5 rounded-lg border backdrop-blur-md transition-colors cursor-pointer ${
                showRuler || surfaceDimensionOverlayEnabled
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-zinc-950/80 border-white/12 text-zinc-400 hover:text-white'
              }`}
              title="Toggle Metric Scale Ruler"
            >
              <Ruler size={12} />
            </button>
            <button
              type="button"
              onClick={handleResetPlacement}
              className="p-1.5 rounded-lg bg-zinc-950/80 border border-white/12 text-zinc-300 hover:text-white backdrop-blur-md cursor-pointer"
              title="Reset Surface Placement"
            >
              <RefreshCw size={12} />
            </button>
          </div>
        </div>

        {/* Center Live Reticle Guide */}
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-20">
          <div className="relative w-16 h-16 flex items-center justify-center opacity-70">
            <div className="w-14 h-14 rounded-full border border-emerald-400/70" />
            <div className="absolute w-2 h-2 rounded-full bg-emerald-400" />
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-2.5 bg-emerald-300" />
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-px h-2.5 bg-emerald-300" />
            <div className="absolute left-0 top-1/2 -translate-y-1/2 h-px w-2.5 bg-emerald-300" />
            <div className="absolute right-0 top-1/2 -translate-y-1/2 h-px w-2.5 bg-emerald-300" />
          </div>
        </div>

        {/* Bottom Metric Scale Ruler + Reset Prompt */}
        <div className="absolute bottom-20 inset-x-4 z-30 flex flex-col items-center gap-2 pointer-events-auto select-none">
          {showRuler && (
            <div className="w-full max-w-[260px] px-3 py-1.5 rounded-lg bg-zinc-950/80 border border-white/12 backdrop-blur-md">
              <div className="flex items-center justify-between text-[9px] font-mono tabular-nums text-emerald-300 mb-1">
                <span>0 m</span>
                <span>0.5 m</span>
                <span>1.0 m</span>
                <span>1.5 m</span>
              </div>
              <div className="h-1.5 w-full border-x border-b border-emerald-400/60 flex">
                <div className="flex-1 border-r border-emerald-400/40" />
                <div className="flex-1 border-r border-emerald-400/40" />
                <div className="flex-1" />
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-950/80 border border-white/12 backdrop-blur-md text-[10px] text-zinc-200">
            <span>Tap plane to place · Drag to move · Pinch to scale</span>
            <button
              type="button"
              onClick={handleResetPlacement}
              className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 font-medium cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>
      </>
    );
  }

  // ==========================================================
  // WORLD AR — Compass Minimap, Placement Instructions & Recenter
  // ==========================================================
  if (trackingMode === 'world') {
    const roomRadius = settings.worldRoomRadius || 4.5;
    const showBeacons = settings.worldShowBeacons ?? true;
    return (
      <>
        <div className="absolute top-12 inset-x-3 z-30 flex items-start justify-between pointer-events-auto select-none">
          <div className="flex flex-col gap-1.5">
            <div className="px-2.5 py-1 rounded-lg bg-[#0B0F17]/86 border border-cyan-500/40 backdrop-blur-md flex items-center gap-1.5 text-[10px] font-medium text-cyan-200">
              <Compass size={12} className="text-cyan-400" />
              <span>{trackingStable ? 'World 6DOF Locked' : 'Mapping 360° Space'}</span>
            </div>
            <div className="px-2 py-0.5 rounded-md bg-[#0B0F17]/80 border border-white/10 backdrop-blur-md flex items-center gap-2 text-[9px] font-mono tabular-nums text-slate-300">
              <span>R {roomRadius.toFixed(1)}m</span>
              <span className="text-slate-600">·</span>
              <span>Eye 1.6m</span>
              {showBeacons && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-cyan-300">Beacons</span>
                </>
              )}
            </div>
          </div>

          {/* Live Compass Heading Minimap */}
          <div className="w-16 h-16 rounded-full bg-[#0B0F17]/88 border border-cyan-400/45 backdrop-blur-md relative flex items-center justify-center shadow-xl">
            <div
              className="absolute inset-1 rounded-full transition-transform duration-75"
              style={{ transform: `rotate(${-headingDeg}deg)` }}
            >
              <span className="absolute top-0 left-1/2 -translate-x-1/2 text-[8px] font-mono font-bold text-cyan-300">N</span>
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[7px] font-mono text-slate-500">S</span>
              <span className="absolute right-0.5 top-1/2 -translate-y-1/2 text-[7px] font-mono text-slate-500">E</span>
              <span className="absolute left-0.5 top-1/2 -translate-y-1/2 text-[7px] font-mono text-slate-500">W</span>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
              <span className="text-[8px] font-mono tabular-nums text-white mt-0.5">{headingDeg}°</span>
            </div>
          </div>
        </div>

        {/* Bottom Placement Instructions & Recenter */}
        <div className="absolute bottom-20 inset-x-4 z-30 flex justify-center pointer-events-auto select-none">
          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#0B0F17]/86 border border-cyan-500/25 backdrop-blur-md text-[10px] text-slate-200 max-w-[330px]">
            <span className="leading-snug">
              Look around at eye level to calibrate 360° origin & beacons.
            </span>
            <button
              type="button"
              onClick={handleResetPlacement}
              className="px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/45 text-cyan-200 font-medium cursor-pointer shrink-0 flex items-center gap-1"
            >
              <RefreshCw size={10} />
              <span>Recenter</span>
            </button>
          </div>
        </div>
      </>
    );
  }

  // ==========================================================
  // IMAGE AR — Scan Guide Corner Brackets & Reference Thumbnail
  // ==========================================================
  const targetThumb = targetObj?.properties?.textureUrl || DEFAULT_ART_POSTER_TEXTURE;

  return (
    <>
      <div className="absolute top-12 inset-x-3 z-30 flex items-center justify-between pointer-events-auto select-none">
        <div className="px-2.5 py-1 rounded-lg bg-zinc-950/82 border border-white/12 backdrop-blur-md flex items-center gap-1.5 text-[10px] font-medium text-white">
          {trackingStable ? (
            <>
              <Check size={12} className="text-emerald-400" />
              <span>Target Locked</span>
            </>
          ) : (
            <>
              <Scan size={12} className="text-blue-400" />
              <span>Scan Target Image</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onResetTracking}
          className="p-1.5 rounded-lg bg-zinc-950/80 border border-white/12 text-zinc-300 hover:text-white backdrop-blur-md cursor-pointer"
          title="Rescan Marker"
        >
          <RefreshCw size={12} />
        </button>
      </div>

      {/* Crisp Corner-Bracket Scan Guide Overlay */}
      {!trackingStable && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-20">
          <div className="relative w-52 h-52">
            <div className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-blue-400 rounded-tl-xl" />
            <div className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-blue-400 rounded-tr-xl" />
            <div className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-blue-400 rounded-bl-xl" />
            <div className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-blue-400 rounded-br-xl" />
          </div>
        </div>
      )}

      {/* Reference Target Thumbnail Inset */}
      <div className="absolute bottom-20 inset-x-4 z-30 flex justify-center pointer-events-auto select-none">
        <div className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl bg-zinc-950/85 border border-white/12 backdrop-blur-md max-w-[300px]">
          <img
            src={targetThumb}
            alt="Tracking reference target"
            className="w-10 h-10 rounded-md object-contain bg-black border border-blue-400/40 shrink-0"
          />
          <div className="text-left min-w-0">
            <div className="text-[10px] font-semibold text-white truncate">
              {trackingStable ? 'Marker Active' : 'Align With Reference'}
            </div>
            <div className="text-[9.5px] text-zinc-400 leading-tight">
              {trackingStable ? 'Drag to orbit around target.' : 'Frame printed target inside corners.'}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
