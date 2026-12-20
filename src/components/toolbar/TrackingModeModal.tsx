import React, { useState } from 'react';
import {
  X,
  Image,
  Smile,
  Check,
  Lock,
  Sliders,
  Layers,
  User,
  Eye,
  Shield,
  Globe,
  Grid,
  Plus,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { GlassModal } from '../ui/HudComponents';
import { PrintMediaPresetPicker } from '../ui/PrintMediaPresetPicker';
import { FACE_LANDMARK_LIST, STUDIO_HEAD_WIDTH_METERS } from '../../lib/face/faceLandmarks';

interface TrackingModeModalProps {
  onClose: () => void;
}

type TrackingType = 'image' | 'face' | 'surface' | 'world';

const TRACKING_META: Record<
  TrackingType,
  {
    label: string;
    short: string;
    engine: string;
    description: string;
    colorClass: string;
    badgeClass: string;
  }
> = {
  image: {
    label: 'Image Target AR',
    short: 'Image AR',
    engine: 'MindAR Image',
    description: 'Tracks printed posters, cards, packaging, and flat markers.',
    colorClass: 'text-blue-400',
    badgeClass: 'bg-blue-500/10 border-blue-500/30 text-blue-300',
  },
  face: {
    label: 'Face Tracking AR',
    short: 'Face AR',
    engine: 'MindAR Face',
    description: 'Tracks real 3D face landmarks for glasses, hats, masks, and makeup.',
    colorClass: 'text-indigo-400',
    badgeClass: 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300',
  },
  surface: {
    label: 'Surface Tracking AR',
    short: 'Surface AR',
    engine: 'WebXR Hit-Test',
    description: 'Places 3D objects onto floors, desks, tabletops, and walls.',
    colorClass: 'text-emerald-400',
    badgeClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300',
  },
  world: {
    label: 'World Spatial AR',
    short: 'World AR',
    engine: 'WebXR 6DOF',
    description: 'Anchors content in room-scale 6DOF coordinates with elevation.',
    colorClass: 'text-cyan-400',
    badgeClass: 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300',
  },
};

export function TrackingModeModal({ onClose }: TrackingModeModalProps) {
  const {
    settings,
    updateSettings,
    objects,
    updateObject,
    saveCurrentProject,
    createScene,
    scenes,
    activeSceneId,
    addToast,
  } = useEditorStore();

  const activeScene = scenes[activeSceneId];
  const imageTarget = Object.values(objects).find((o) => o.type === 'imageTarget');
  const lockedMode = (
    imageTarget?.properties?.targetType ||
    activeScene?.targetType ||
    (settings.trackingMode === 'world'
      ? 'world'
      : settings.trackingMode === 'face'
        ? 'face'
        : settings.trackingMode === 'surface'
          ? 'surface'
          : 'image')
  ) as TrackingType;

  const meta = TRACKING_META[lockedMode];

  const [faceAnchor, setFaceAnchor] = useState<string>(settings.faceAnchor || 'head');
  const [showFaceMesh, setShowFaceMesh] = useState<boolean>(settings.showFaceMesh || false);
  const [showFaceOccluder, setShowFaceOccluder] = useState<boolean>(settings.showFaceOccluder ?? true);

  const [surfaceOrientation, setSurfaceOrientation] = useState<'horizontal' | 'vertical' | 'any'>(
    settings.surfaceOrientation || 'horizontal'
  );
  const [surfaceReticleStyle, setSurfaceReticleStyle] = useState<
    'modern_ring' | 'cyber_brackets' | 'minimal_dot' | 'crosshair'
  >((settings.surfaceReticleStyle as any) || 'modern_ring');
  const [surfaceGridSize, setSurfaceGridSize] = useState<number>(settings.surfaceGridSize || 2);
  const [surfaceShowGrid, setSurfaceShowGrid] = useState<boolean>(settings.surfaceShowGrid ?? true);

  const [worldGroundOffset, setWorldGroundOffset] = useState<number>(settings.worldGroundOffset ?? 0);
  const [worldShowGrid, setWorldShowGrid] = useState<boolean>(settings.worldShowGrid ?? true);
  const [worldLightEstimation, setWorldLightEstimation] = useState<boolean>(settings.worldLightEstimation ?? true);

  const initialWidth = imageTarget?.properties?.physicalWidth || 0.1;
  const [physicalWidth, setPhysicalWidth] = useState(initialWidth.toString());

  const [newSceneMode, setNewSceneMode] = useState<TrackingType | null>(null);
  const [newSceneName, setNewSceneName] = useState('');

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    updateSettings({
      faceAnchor: faceAnchor as any,
      showFaceMesh,
      showFaceOccluder,
      surfaceOrientation,
      surfaceReticleStyle,
      surfaceGridSize,
      surfaceShowGrid,
      worldGroundOffset,
      worldShowGrid,
      worldLightEstimation,
    });

    if (imageTarget) {
      const parsedWidth = lockedMode === 'face' ? STUDIO_HEAD_WIDTH_METERS : parseFloat(physicalWidth);
      if (!isNaN(parsedWidth) && parsedWidth > 0) {
        updateObject(imageTarget.id, {
          properties: {
            ...imageTarget.properties,
            physicalWidth: parsedWidth,
            targetType: lockedMode,
          },
        });
      }
    }

    setTimeout(() => {
      saveCurrentProject();
      addToast(`${meta.label} calibration saved`);
      onClose();
    }, 50);
  };

  const handleCreateNewScene = (mode: TrackingType) => {
    const trimmed = newSceneName.trim();
    const defaultLabel = `${TRACKING_META[mode].short} Scene`;
    const sceneTitle = trimmed || defaultLabel;
    createScene(sceneTitle, mode, 'single');
    addToast(`Created new ${TRACKING_META[mode].label} scene`);
    onClose();
  };

  const ModeIcon =
    lockedMode === 'face' ? Smile : lockedMode === 'surface' ? Sliders : lockedMode === 'world' ? Globe : Image;

  return (
    <GlassModal
      isOpen={true}
      onClose={onClose}
      hideHeader={true}
      maxWidth="max-w-xl"
      className="animate-in fade-in zoom-in-95 duration-150 p-0"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between bg-[#141416]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/[0.08] flex items-center justify-center">
            <ModeIcon size={16} className={meta.colorClass} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-white">Tracking Settings</h2>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium ${meta.badgeClass}`}
              >
                <Lock size={9} />
                Locked: {meta.short}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              {activeScene?.name || 'Current Scene'} · {meta.engine}
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 hover:bg-white/[0.06] rounded-md text-zinc-400 hover:text-white transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      {/* Calibration Form */}
      <form onSubmit={handleSave} className="p-5 space-y-5 max-h-[78vh] overflow-y-auto">
        {/* Locked Mode Explanation */}
        <div className="p-3 rounded-xl bg-white/[0.025] border border-white/[0.07] flex items-start gap-2.5 text-[11px] text-zinc-300 leading-relaxed">
          <Lock size={14} className="text-zinc-400 shrink-0 mt-0.5" />
          <span>
            This scene is permanently locked to <strong className="text-white">{meta.label}</strong> to preserve
            tracking calibration, scale, and exported runtime fidelity. To build for another tracking type, create a
            new scene below.
          </span>
        </div>

        {/* Active Locked Mode Calibration Panel */}
        {lockedMode === 'image' ? (
          <div className="p-4 bg-[#18181b] rounded-xl border border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
              <h4 className="text-xs font-semibold text-blue-300 flex items-center gap-1.5">
                <Image size={14} />
                Image Target Calibration
              </h4>
              <span className="text-[10px] font-mono text-zinc-500">Physical Scale</span>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                <Layers size={12} className="text-blue-400" />
                Target Physical Width & Print Preset
              </label>
              <PrintMediaPresetPicker
                value={parseFloat(physicalWidth) || 0.1}
                onChange={(val) => setPhysicalWidth(val.toString())}
              />
            </div>
          </div>
        ) : lockedMode === 'surface' ? (
          <div className="p-4 bg-[#18181b] rounded-xl border border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
              <h4 className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                <Sliders size={14} />
                Surface Hit-Test Calibration
              </h4>
              <span className="text-[10px] font-mono text-zinc-500">Ground & Wall Planes</span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">Surface Alignment</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'horizontal', label: 'Floor / Desk' },
                  { id: 'vertical', label: 'Wall / Door' },
                  { id: 'any', label: 'Any Surface' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSurfaceOrientation(item.id as any)}
                    className={`p-2 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                      surfaceOrientation === item.id
                        ? 'bg-emerald-500/15 border-emerald-500/60 text-white'
                        : 'bg-[#121214] border-white/[0.08] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">Reticle Indicator Style</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'modern_ring', label: 'Laser Ring' },
                  { id: 'cyber_brackets', label: 'Corner Brackets' },
                  { id: 'minimal_dot', label: 'Minimal Dot' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSurfaceReticleStyle(item.id as any)}
                    className={`p-2 rounded-lg border text-[11px] font-medium transition-all cursor-pointer ${
                      surfaceReticleStyle === item.id
                        ? 'bg-emerald-500/15 border-emerald-500/60 text-white'
                        : 'bg-[#121214] border-white/[0.08] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-xs font-medium text-zinc-200">Studio Grid & Scale Ruler</span>
                <p className="text-[10px] text-zinc-500 tabular-nums">Grid extent: {surfaceGridSize.toFixed(1)} m</p>
              </div>
              <button
                type="button"
                onClick={() => setSurfaceShowGrid(!surfaceShowGrid)}
                className={`px-3 py-1 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                  surfaceShowGrid
                    ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                    : 'bg-[#121214] border-white/[0.08] text-zinc-500'
                }`}
              >
                {surfaceShowGrid ? 'Visible' : 'Hidden'}
              </button>
            </div>

            <input
              type="range"
              min="1"
              max="6"
              step="0.5"
              value={surfaceGridSize}
              onChange={(e) => setSurfaceGridSize(parseFloat(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-zinc-900 rounded-lg appearance-none"
            />
          </div>
        ) : lockedMode === 'world' ? (
          <div className="p-4 bg-[#18181b] rounded-xl border border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
              <h4 className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                <Globe size={14} />
                World Spatial 6DOF Calibration
              </h4>
              <span className="text-[10px] font-mono text-zinc-500">Metric Coordinates</span>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <label className="font-medium text-zinc-400">Ground Height Offset</label>
                <span className="font-mono text-cyan-300 tabular-nums">{worldGroundOffset.toFixed(2)} m</span>
              </div>
              <input
                type="range"
                min="-2.0"
                max="2.0"
                step="0.05"
                value={worldGroundOffset}
                onChange={(e) => setWorldGroundOffset(parseFloat(e.target.value))}
                className="w-full accent-cyan-500 cursor-pointer h-1.5 bg-zinc-900 rounded-lg appearance-none"
              />
            </div>

            <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-200 flex items-center gap-1.5">
                <Grid size={12} className="text-cyan-400" />
                Spatial Ground Grid
              </span>
              <button
                type="button"
                onClick={() => setWorldShowGrid(!worldShowGrid)}
                className={`px-3 py-1 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                  worldShowGrid
                    ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-300'
                    : 'bg-[#121214] border-white/[0.08] text-zinc-500'
                }`}
              >
                {worldShowGrid ? 'Visible' : 'Hidden'}
              </button>
            </div>

            <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-200">Environmental Light Estimation</span>
              <button
                type="button"
                onClick={() => setWorldLightEstimation(!worldLightEstimation)}
                className={`px-3 py-1 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                  worldLightEstimation
                    ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-300'
                    : 'bg-[#121214] border-white/[0.08] text-zinc-500'
                }`}
              >
                {worldLightEstimation ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 bg-[#18181b] rounded-xl border border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
              <h4 className="text-xs font-semibold text-indigo-300 flex items-center gap-1.5">
                <Smile size={14} />
                Face AR Calibration
              </h4>
              <span className="text-[10px] font-mono text-zinc-500">468 Landmarks · ARKit Rig</span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400 flex items-center gap-1.5">
                <User size={12} className="text-indigo-400" />
                Default Attachment Landmark
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {FACE_LANDMARK_LIST.map((lm) => (
                  <button
                    key={lm.id}
                    type="button"
                    onClick={() => setFaceAnchor(lm.id)}
                    className={`p-2 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      faceAnchor === lm.id
                        ? 'bg-indigo-500/15 border-indigo-500/60 text-white'
                        : 'bg-[#121214] border-white/[0.08] text-zinc-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-[11px] font-medium">{lm.shortLabel}</span>
                      <span className="text-[9px] font-mono text-zinc-500 tabular-nums">#{lm.mindArIndex}</span>
                    </div>
                    <span className="text-[10px] text-zinc-500 truncate">{lm.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-white/[0.06] grid grid-cols-2 gap-3">
              <label className="p-2.5 rounded-lg border border-white/[0.08] bg-[#121214] cursor-pointer flex items-center justify-between">
                <div>
                  <span className="text-xs font-medium text-zinc-100 flex items-center gap-1.5">
                    <Eye size={12} className="text-indigo-400" />
                    UV Wireframe
                  </span>
                  <p className="text-[10px] text-zinc-500">Show topology guide</p>
                </div>
                <input
                  type="checkbox"
                  checked={showFaceMesh}
                  onChange={(e) => setShowFaceMesh(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-500 cursor-pointer"
                />
              </label>

              <label className="p-2.5 rounded-lg border border-white/[0.08] bg-[#121214] cursor-pointer flex items-center justify-between">
                <div>
                  <span className="text-xs font-medium text-zinc-100 flex items-center gap-1.5">
                    <Shield size={12} className="text-blue-400" />
                    Head Occluder
                  </span>
                  <p className="text-[10px] text-zinc-500">Depth-clip temples</p>
                </div>
                <input
                  type="checkbox"
                  checked={showFaceOccluder}
                  onChange={(e) => setShowFaceOccluder(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-500 cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}

        {/* Save Calibration Row */}
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 bg-transparent hover:bg-white/[0.05] text-xs font-medium rounded-lg text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Check size={13} />
            Save Calibration
          </button>
        </div>

        {/* Create New Scene for Another Tracking Type */}
        <div className="pt-4 border-t border-white/[0.07] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
              <Plus size={13} className="text-indigo-400" />
              Create New Scene for Another Tracking Type
            </h3>
            <span className="text-[10px] text-zinc-500">Independent locked mode</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['image', 'face', 'surface', 'world'] as TrackingType[]).map((mode) => {
              const info = TRACKING_META[mode];
              const Icon = mode === 'face' ? Smile : mode === 'surface' ? Sliders : mode === 'world' ? Globe : Image;
              const isSelected = newSceneMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setNewSceneMode(mode);
                    setNewSceneName(`${info.short} Scene`);
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                    isSelected
                      ? 'bg-indigo-500/15 border-indigo-400/70 text-white'
                      : 'bg-[#18181b] border-white/[0.07] text-zinc-300 hover:border-white/20'
                  }`}
                >
                  <Icon size={15} className={info.colorClass} />
                  <span className="text-[11px] font-semibold leading-tight">{info.short}</span>
                  <span className="text-[9px] text-zinc-500 leading-tight">{info.engine}</span>
                </button>
              );
            })}
          </div>

          {newSceneMode && (
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newSceneName}
                onChange={(e) => setNewSceneName(e.target.value)}
                placeholder={`New ${TRACKING_META[newSceneMode].short} scene name`}
                className="flex-1 bg-[#121214] border border-white/[0.1] rounded-lg px-3 py-1.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => handleCreateNewScene(newSceneMode)}
                className="px-3.5 py-1.5 bg-white text-zinc-950 hover:bg-zinc-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Create {TRACKING_META[newSceneMode].short}
              </button>
            </div>
          )}
        </div>
      </form>
    </GlassModal>
  );
}
