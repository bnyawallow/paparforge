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
  Crosshair,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { playCachedAudio } from '../../lib/audioManager';
import { useTheme } from '../../lib/theme';
import { FaceAnchorId } from '../../types';
import { FACE_LANDMARK_LIST, isFaceTrackingMode } from '../../lib/face/faceLandmarks';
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
  const t = useTheme();

  const [isOpenMenu, setIsOpenMenu] = useState<'anchors' | 'expressions' | 'head' | null>(null);

  const activeSceneTargetType = useEditorStore((state) => {
    const id = state.activeSceneId;
    return id && state.scenes?.[id] ? state.scenes[id].targetType : null;
  });
  const isFaceMode = isFaceTrackingMode(settings, objects, activeSceneTargetType);

  if (!isFaceMode) return null;

  const currentAnchor = (settings.faceAnchor || 'head') as FaceAnchorId;
  const headModel = settings.faceHeadModel || 'facecap';
  const expressionPreset = settings.faceExpressionPreset || 'neutral';
  const showMesh = settings.showFaceMesh ?? false;
  const showLandmarks = settings.faceLandmarkWireframe ?? true;
  const showOccluder = settings.showFaceOccluder ?? true;
  const occluderXray = settings.faceOccluderXray ?? false;

  const selectedCount =
    selectedObjectIds.length > 0 ? selectedObjectIds.length : selectedObjectId ? 1 : 0;
  const activeLandmarkMeta = FACE_LANDMARK_LIST.find((l) => l.id === currentAnchor);
  const activeExpressionMeta = FACE_EXPRESSION_PRESETS.find((e) => e.id === expressionPreset);

  const barCls = t.isLight
    ? 'bg-white/95 border-[#D8E0EB] text-slate-800 shadow-lg'
    : 'bg-[#111622]/95 border-[#232C40] text-slate-100 shadow-xl';

  const btnCls = t.isLight
    ? 'bg-slate-50 hover:bg-slate-100 border-[#D8E0EB] text-slate-700'
    : 'bg-[#161D2E] hover:bg-[#1E273D] border-[#232C40] text-slate-200';

  const menuCls = t.isLight
    ? 'bg-white border-[#D8E0EB] text-slate-800 shadow-xl'
    : 'bg-[#111622] border-[#232C40] text-slate-100 shadow-2xl';

  const activeItemCls = t.isLight
    ? 'bg-[#1D4ED8] text-white'
    : 'bg-[#2563EB] text-white';

  const idleItemCls = t.isLight
    ? 'hover:bg-slate-100 text-slate-700'
    : 'hover:bg-white/[0.06] text-slate-300';

  const iconBtnIdle = t.isLight
    ? 'border-transparent hover:bg-slate-100 text-slate-500 hover:text-slate-800'
    : 'border-transparent hover:bg-white/[0.07] text-slate-400 hover:text-slate-100';

  const iconBtnActive = t.isLight
    ? 'bg-blue-50 border-blue-300 text-[#1D4ED8]'
    : 'bg-blue-500/20 border-blue-400/50 text-[#60A5FA]';

  const dividerCls = t.isLight ? 'bg-[#D8E0EB]' : 'bg-white/10';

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
      <div className={`border rounded-xl px-1.5 py-1 flex items-center gap-1 ${barCls}`}>
        {/* Real 3D Head Model Picker */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'head' ? null : 'head')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${btnCls}`}
            title="Switch local 3D head mesh"
          >
            <ScanFace size={13} className={t.isLight ? 'text-[#1D4ED8]' : 'text-[#60A5FA]'} />
            <span className="hidden sm:inline">{headModel === 'facecap' ? 'ARKit Head' : 'Classic Scan'}</span>
            <ChevronDown size={11} className={t.isLight ? 'text-slate-400' : 'text-slate-500'} />
          </button>

          {isOpenMenu === 'head' && (
            <div className={`absolute top-full left-0 mt-1.5 w-48 border rounded-xl p-1.5 z-50 space-y-1 ${menuCls}`}>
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
                      ? t.isLight
                        ? 'bg-blue-50 border border-blue-300 text-[#1D4ED8]'
                        : 'bg-blue-600/20 border border-blue-400/50 text-white'
                      : `border border-transparent ${idleItemCls}`
                  }`}
                >
                  <div>
                    <div className="text-[11px] font-semibold">{m.label}</div>
                    <div className={`text-[9.5px] ${t.isLight ? 'text-slate-500' : 'text-slate-400'}`}>{m.sub}</div>
                  </div>
                  {headModel === m.id && <Check size={12} className={t.isLight ? 'text-[#1D4ED8]' : 'text-[#60A5FA]'} />}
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
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${btnCls}`}
              title="Preview ARKit facial expressions"
            >
              <Sparkles size={12} className={t.isLight ? 'text-amber-600' : 'text-amber-400'} />
              <span>{activeExpressionMeta?.label || 'Custom'}</span>
              <ChevronDown size={11} className={t.isLight ? 'text-slate-400' : 'text-slate-500'} />
            </button>
            {isOpenMenu === 'expressions' && (
              <div className={`absolute top-full left-0 mt-1.5 w-48 border rounded-xl p-1.5 z-50 grid grid-cols-2 gap-1 ${menuCls}`}>
                {FACE_EXPRESSION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => handleSelectExpression(preset.id)}
                    className={`px-2 py-1.5 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer text-left ${
                      expressionPreset === preset.id ? activeItemCls : idleItemCls
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className={`w-px h-4 mx-0.5 ${dividerCls}`} />

        {/* Landmark Anchor Switcher */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'anchors' ? null : 'anchors')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
              t.isLight
                ? 'bg-blue-50 hover:bg-blue-100 border-blue-200 text-[#1D4ED8]'
                : 'bg-blue-500/15 hover:bg-blue-500/25 border-blue-400/35 text-blue-200'
            }`}
            title="Select active facial anchor"
          >
            <Smile size={12} className={t.isLight ? 'text-[#1D4ED8]' : 'text-[#60A5FA]'} />
            <span>{activeLandmarkMeta?.shortLabel || currentAnchor}</span>
            <ChevronDown size={11} className={t.isLight ? 'text-[#1D4ED8]/70' : 'text-blue-300/70'} />
          </button>

          {isOpenMenu === 'anchors' && (
            <div className={`absolute top-full left-0 mt-1.5 w-56 border rounded-xl p-1.5 z-50 grid grid-cols-2 gap-1 ${menuCls}`}>
              {FACE_LANDMARK_LIST.map((lm) => (
                <button
                  key={lm.id}
                  onClick={() => handleSelectAnchor(lm.id)}
                  className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer ${
                    currentAnchor === lm.id ? activeItemCls : idleItemCls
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
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer ${idleItemCls}`}
              title={`Snap selected to ${activeLandmarkMeta?.label || currentAnchor}`}
            >
              <ArrowDownToLine size={12} className={t.isLight ? 'text-[#1D4ED8]' : 'text-[#60A5FA]'} />
              <span className="hidden md:inline">Snap</span>
            </button>
            <button
              onClick={() => {
                autoScaleSelectedToHead();
                playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);
              }}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer ${idleItemCls}`}
              title="Auto-scale selected accessory to 17 cm head width"
            >
              <Maximize2 size={12} className={t.isLight ? 'text-[#1D4ED8]' : 'text-[#60A5FA]'} />
              <span className="hidden md:inline">Fit</span>
            </button>
          </>
        )}

        <div className={`w-px h-4 mx-0.5 ${dividerCls}`} />

        {/* Anchor Reticles Toggle */}
        <button
          onClick={() => updateSettings({ faceLandmarkWireframe: !showLandmarks })}
          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${showLandmarks ? iconBtnActive : iconBtnIdle}`}
          title="Toggle facial anchor reticles"
        >
          <Crosshair size={13} />
        </button>

        {/* Precision Mesh Topology Toggle */}
        <button
          onClick={() => updateSettings({ showFaceMesh: !showMesh })}
          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${showMesh ? iconBtnActive : iconBtnIdle}`}
          title="Toggle mesh topology wireframe"
        >
          <Grid size={13} />
        </button>

        {/* Occluder Depth Tester */}
        <button
          onClick={handleCycleOccluder}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-medium transition-colors cursor-pointer ${
            showOccluder
              ? occluderXray
                ? iconBtnActive
                : t.isLight
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                  : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : iconBtnIdle
          }`}
          title="Cycle Occluder Depth Tester: Off / Depth Mask / X-Ray"
        >
          {showOccluder ? <Shield size={12} /> : <Layers size={12} />}
          <span className="hidden md:inline">
            {showOccluder ? (occluderXray ? 'X-Ray' : 'Mask') : 'Occ'}
          </span>
        </button>

        {/* Live Head Motion Simulation Play / Pause */}
        <button
          onClick={toggleFaceMotionSim}
          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
            faceMotionSimEnabled
              ? t.isLight
                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
              : iconBtnIdle
          }`}
          title={faceMotionSimEnabled ? 'Pause head motion simulation' : 'Play head motion simulation'}
        >
          {faceMotionSimEnabled ? <Pause size={12} /> : <Play size={12} />}
        </button>
      </div>
    </div>
  );
}
