import React, { useState } from 'react';
import {
  Smile,
  Grid,
  Check,
  ChevronDown,
  Play,
  Pause,
  Shield,
  ArrowDownToLine,
  Maximize2,
  Sparkles,
  ScanFace,
  Layers,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { playCachedAudio } from '../../lib/audioManager';
import { FaceAnchorId } from '../../types';
import { FACE_LANDMARK_LIST } from '../../lib/face/faceLandmarks';
import { FACE_EXPRESSION_PRESETS } from '../../lib/face/faceExpressions';

export function FaceExperienceHUD() {
  const {
    settings,
    updateSettings,
    objects,
    selectedObjectId,
    selectedObjectIds,
    snapSelectedToFaceAnchor,
    autoScaleSelectedToHead,
    faceMotionSimEnabled,
    toggleFaceMotionSim,
    addToast,
  } = useEditorStore();

  const [isOpenMenu, setIsOpenMenu] = useState<'anchors' | 'expressions' | 'head' | null>(null);

  const targetObj = Object.values(objects).find((o) => o.type === 'imageTarget');
  const isFaceMode = settings.trackingMode === 'face' || targetObj?.properties?.targetType === 'face';

  if (!isFaceMode) return null;

  const currentAnchor = (settings.faceAnchor || 'head') as FaceAnchorId;
  const headModel = settings.faceHeadModel || 'facecap';
  const expressionPreset = settings.faceExpressionPreset || 'neutral';
  const showMesh = settings.showFaceMesh ?? false;
  const showOccluder = settings.showFaceOccluder ?? false;
  const occluderXray = settings.faceOccluderXray ?? false;

  const selectedCount =
    selectedObjectIds.length > 0 ? selectedObjectIds.length : selectedObjectId ? 1 : 0;
  const activeLandmarkMeta = FACE_LANDMARK_LIST.find((l) => l.id === currentAnchor);
  const activeExpressionMeta = FACE_EXPRESSION_PRESETS.find((e) => e.id === expressionPreset);

  const handleSelectAnchor = (anchorKey: FaceAnchorId) => {
    updateSettings({ faceAnchor: anchorKey });
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);
    setIsOpenMenu(null);
  };

  const handleSelectExpression = (presetId: string) => {
    const preset = FACE_EXPRESSION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    updateSettings({
      faceExpressionPreset: preset.id,
      faceExpressions: { ...preset.values },
    });
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);
    setIsOpenMenu(null);
  };

  const handleCycleOccluder = () => {
    if (!showOccluder) {
      updateSettings({ showFaceOccluder: true, faceOccluderXray: false, faceOccluderType: 'sparkarRealistic' });
      addToast('Occluder: Depth Mask');
    } else if (!occluderXray) {
      updateSettings({ showFaceOccluder: true, faceOccluderXray: true, faceOccluderType: 'sparkarRealistic' });
      addToast('Occluder: X-Ray Ghost');
    } else {
      updateSettings({ showFaceOccluder: false, faceOccluderXray: false, faceOccluderType: 'none' });
      addToast('Occluder: Off');
    }
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);
  };

  return (
    <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-auto select-none max-w-[96%]">
      <div className="bg-zinc-950/92 border border-white/12 rounded-xl px-1.5 py-1 shadow-xl flex items-center gap-1 text-zinc-100">
        {/* Real 3D Head Model Picker */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'head' ? null : 'head')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] font-medium transition-colors cursor-pointer"
            title="Switch real 3D head mesh"
          >
            <ScanFace size={13} className="text-indigo-400" />
            <span className="hidden sm:inline">{headModel === 'facecap' ? 'ARKit Head' : 'Classic Scan'}</span>
            <ChevronDown size={11} className="text-zinc-500" />
          </button>

          {isOpenMenu === 'head' && (
            <div className="absolute top-full left-0 mt-1.5 w-48 bg-zinc-950 border border-white/12 rounded-xl p-1.5 shadow-2xl z-50 space-y-1">
              {[
                { id: 'facecap' as const, label: 'ARKit Head', sub: '52 live blendshapes' },
                { id: 'classicScan' as const, label: 'Classic Scan', sub: 'LeePerrySmith 3D scan' },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    updateSettings({ faceHeadModel: m.id });
                    setIsOpenMenu(null);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                    headModel === m.id
                      ? 'bg-indigo-600/25 border border-indigo-400/50 text-white'
                      : 'hover:bg-white/[0.06] text-zinc-300'
                  }`}
                >
                  <div>
                    <div className="text-[11px] font-semibold">{m.label}</div>
                    <div className="text-[9.5px] text-zinc-400">{m.sub}</div>
                  </div>
                  {headModel === m.id && <Check size={12} className="text-indigo-400" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Expression Preset Picker */}
        {headModel === 'facecap' && (
          <div className="relative">
            <button
              onClick={() => setIsOpenMenu(isOpenMenu === 'expressions' ? null : 'expressions')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] font-medium transition-colors cursor-pointer"
              title="Preview ARKit facial expressions"
            >
              <Sparkles size={12} className="text-amber-400" />
              <span>{activeExpressionMeta?.label || 'Custom'}</span>
              <ChevronDown size={11} className="text-zinc-500" />
            </button>
            {isOpenMenu === 'expressions' && (
              <div className="absolute top-full left-0 mt-1.5 w-48 bg-zinc-950 border border-white/12 rounded-xl p-1.5 shadow-2xl z-50 grid grid-cols-2 gap-1">
                {FACE_EXPRESSION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => handleSelectExpression(preset.id)}
                    className={`px-2 py-1.5 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer text-left ${
                      expressionPreset === preset.id
                        ? 'bg-indigo-600 text-white'
                        : 'hover:bg-white/[0.08] text-zinc-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="w-px h-4 bg-white/10 mx-0.5" />

        {/* Landmark Anchor Switcher */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'anchors' ? null : 'anchors')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/35 text-[11px] font-medium text-indigo-200 transition-colors cursor-pointer"
            title="Select active facial landmark"
          >
            <Smile size={12} className="text-indigo-400" />
            <span>{activeLandmarkMeta?.shortLabel || currentAnchor}</span>
            <ChevronDown size={11} className="text-indigo-300/70" />
          </button>

          {isOpenMenu === 'anchors' && (
            <div className="absolute top-full left-0 mt-1.5 w-56 bg-zinc-950 border border-white/12 rounded-xl p-1.5 shadow-2xl z-50 grid grid-cols-2 gap-1">
              {FACE_LANDMARK_LIST.map((lm) => (
                <button
                  key={lm.id}
                  onClick={() => handleSelectAnchor(lm.id)}
                  className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer ${
                    currentAnchor === lm.id
                      ? 'bg-indigo-600 text-white'
                      : 'hover:bg-white/[0.08] text-zinc-300'
                  }`}
                >
                  <span className="truncate">{lm.shortLabel}</span>
                  {currentAnchor === lm.id && <Check size={11} />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Snap & Fit helpers when an accessory is selected */}
        {selectedCount > 0 && (
          <>
            <button
              onClick={() => {
                snapSelectedToFaceAnchor(currentAnchor);
                playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/[0.08] text-[10.5px] text-zinc-200 cursor-pointer"
              title={`Snap selected to ${activeLandmarkMeta?.label || currentAnchor}`}
            >
              <ArrowDownToLine size={12} className="text-indigo-400" />
              <span className="hidden md:inline">Snap</span>
            </button>
            <button
              onClick={() => {
                autoScaleSelectedToHead();
                playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/[0.08] text-[10.5px] text-zinc-200 cursor-pointer"
              title="Auto-scale selected accessory to 17 cm head width"
            >
              <Maximize2 size={12} className="text-indigo-400" />
              <span className="hidden md:inline">Fit</span>
            </button>
          </>
        )}

        <div className="w-px h-4 bg-white/10 mx-0.5" />

        {/* Wireframe, Occluder Depth Tester & Motion Simulation */}
        <button
          onClick={() => updateSettings({ showFaceMesh: !showMesh })}
          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
            showMesh
              ? 'bg-indigo-600/25 border-indigo-400/50 text-indigo-300'
              : 'border-transparent hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-200'
          }`}
          title="Toggle UV Wireframe Guide"
        >
          <Grid size={13} />
        </button>

        <button
          onClick={handleCycleOccluder}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-medium transition-colors cursor-pointer ${
            showOccluder
              ? occluderXray
                ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-300'
                : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : 'border-transparent hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-200'
          }`}
          title="Cycle Occluder Depth Tester: Off / Depth Mask / X-Ray Ghost"
        >
          {showOccluder ? <Shield size={12} /> : <Layers size={12} />}
          <span className="hidden md:inline">
            {showOccluder ? (occluderXray ? 'X-Ray' : 'Mask') : 'Occ'}
          </span>
        </button>

        <button
          onClick={toggleFaceMotionSim}
          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
            faceMotionSimEnabled
              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
              : 'border-transparent hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-200'
          }`}
          title={faceMotionSimEnabled ? 'Pause head motion simulation' : 'Play head motion simulation'}
        >
          {faceMotionSimEnabled ? <Pause size={12} /> : <Play size={12} />}
        </button>
      </div>
    </div>
  );
}
