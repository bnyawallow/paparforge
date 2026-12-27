import React from 'react';
import { Sparkles, Maximize2, Layers, Crosshair } from 'lucide-react';
import { FaceAnchorId, SceneObject } from '../../types';
import { useEditorStore } from '../../store/useEditorStore';
import { FACE_LANDMARK_LIST, STUDIO_HEAD_WIDTH_METERS } from '../../lib/face/faceLandmarks';
import { FACE_EXPRESSION_TRIGGERS, FaceExpressionTrigger } from '../../lib/face/faceExpressionTrigger';

interface FaceStickerInspectorSectionProps {
  obj: SceneObject;
  onChangeProp: (key: string, value: any) => void;
}

const RIM_SWATCHES = ['#fde047', '#38bdf8', '#f472b6', '#22d3ee', '#a855f7', '#ffffff', '#18181b'];

const FINISH_PRESETS: Array<{
  id: 'matte' | 'glossy' | 'metallic' | 'neon';
  label: string;
  props: Record<string, any>;
}> = [
  {
    id: 'matte',
    label: 'Matte',
    props: { roughness: 0.72, metalness: 0.04, clearcoat: 0.1, emissiveIntensity: 0 },
  },
  {
    id: 'glossy',
    label: 'Glossy',
    props: { roughness: 0.14, metalness: 0.15, clearcoat: 0.85, clearcoatRoughness: 0.1, emissiveIntensity: 0 },
  },
  {
    id: 'metallic',
    label: 'Metallic',
    props: { roughness: 0.2, metalness: 0.88, clearcoat: 0.8, emissiveIntensity: 0 },
  },
  {
    id: 'neon',
    label: 'Neon',
    props: { roughness: 0.25, metalness: 0.08, clearcoat: 0.35, emissiveIntensity: 0.85 },
  },
];

export const FaceStickerInspectorSection: React.FC<FaceStickerInspectorSectionProps> = ({
  obj,
  onChangeProp,
}) => {
  const trackingMode = useEditorStore((state) => state.settings.trackingMode);
  const snapSelectedToFaceAnchor = useEditorStore((state) => state.snapSelectedToFaceAnchor);
  const autoScaleSelectedToHead = useEditorStore((state) => state.autoScaleSelectedToHead);
  const updateObject = useEditorStore((state) => state.updateObject);

  const isSculptedOrFx =
    Boolean(obj.properties?.faceWearableKind) ||
    Boolean(obj.properties?.faceEffectKind);

  const isRelevant =
    trackingMode === 'face' ||
    Boolean(obj.properties?.faceAnchor) ||
    Boolean(obj.properties?.stickerMode) ||
    isSculptedOrFx;

  if (!isRelevant) return null;

  const activeAnchor = (obj.properties?.faceAnchor || 'head') as FaceAnchorId;
  const activeTrigger = (obj.properties?.faceExpressionTrigger || 'always') as FaceExpressionTrigger;
  const stickerMode = (obj.properties?.stickerMode || '2d-decal') as '2d-decal' | '3d-hybrid';
  const stickerDepthMm = Math.round((obj.properties?.stickerDepth ?? 0.008) * 1000);
  const rimColor = obj.properties?.rimColor || '#a855f7';
  const finishPreset = (obj.properties?.finishPreset || 'glossy') as 'matte' | 'glossy' | 'metallic' | 'neon';

  const applyFinish = (preset: (typeof FINISH_PRESETS)[number]) => {
    updateObject(obj.id, {
      properties: {
        ...obj.properties,
        ...preset.props,
        finishPreset: preset.id,
        emissiveColor:
          preset.id === 'neon'
            ? obj.properties?.rimColor || obj.properties?.emissiveColor || '#38bdf8'
            : '#000000',
      },
    });
  };

  return (
    <div className="flex flex-col gap-3 p-3 rounded-xl bg-purple-950/20 border border-purple-500/30">
      <div className="flex items-center justify-between pb-2 border-b border-purple-500/20">
        <div className="flex items-center gap-1.5">
          <Sparkles size={13} className="text-purple-400" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-purple-200">
            Face AR Sticker & Landmark
          </span>
        </div>
        <span className="text-[9px] font-mono text-purple-300/80 tabular-nums">
          {Math.round(STUDIO_HEAD_WIDTH_METERS * 100)} cm Head
        </span>
      </div>

      {/* 10-Point Landmark Quick-Snap Grid */}
      <div className="flex flex-col gap-1.5">
        <label className="text-[10px] font-semibold text-gray-300 flex items-center gap-1">
          <Crosshair size={11} className="text-purple-400" />
          <span>Snap to Facial Landmark</span>
        </label>
        <div className="grid grid-cols-2 gap-1">
          {FACE_LANDMARK_LIST.map((lm) => {
            const selected = activeAnchor === lm.id;
            return (
              <button
                key={lm.id}
                type="button"
                onClick={() => snapSelectedToFaceAnchor(lm.id)}
                className={`px-2 py-1.5 rounded-lg border text-[10px] font-semibold text-left flex items-center justify-between transition-colors cursor-pointer ${
                  selected
                    ? 'bg-purple-600/30 border-purple-400 text-white'
                    : 'bg-[#121218] border-white/10 text-gray-400 hover:text-white hover:border-white/20'
                }`}
              >
                <span className="truncate">{lm.shortLabel}</span>
                <span className="text-[8px] font-mono opacity-60 tabular-nums">#{lm.mindArIndex}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Expression-Reactive Trigger */}
      {isSculptedOrFx && (
        <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
          <label className="text-[10px] font-semibold text-gray-300 flex items-center justify-between">
            <span>Expression Trigger</span>
            <span className="text-[9px] font-mono text-blue-300/80 uppercase">
              {FACE_EXPRESSION_TRIGGERS.find((t) => t.id === activeTrigger)?.shortLabel || 'Always'}
            </span>
          </label>
          <div className="grid grid-cols-5 gap-1">
            {FACE_EXPRESSION_TRIGGERS.map((trig) => (
              <button
                key={trig.id}
                type="button"
                onClick={() => onChangeProp('faceExpressionTrigger', trig.id)}
                className={`py-1 rounded-md border text-[9px] font-semibold transition-colors cursor-pointer ${
                  activeTrigger === trig.id
                    ? 'bg-blue-600/40 border-blue-400 text-white'
                    : 'bg-[#121218] border-white/10 text-gray-400 hover:text-white'
                }`}
              >
                {trig.shortLabel}
              </button>
            ))}
          </div>
          <p className="text-[9px] text-gray-400 leading-snug">
            Test live triggers using the Expressions &amp; Pose sliders in Face Studio.
          </p>
        </div>
      )}

      {/* 2D Decal vs 3D Hybrid Mode Toggle */}
      <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
        <label className="text-[10px] font-semibold text-gray-300 flex items-center gap-1">
          <Layers size={11} className="text-cyan-400" />
          <span>Sticker Geometry Mode</span>
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onChangeProp('stickerMode', '2d-decal')}
            className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer ${
              stickerMode === '2d-decal'
                ? 'bg-purple-600/30 border-purple-400 text-white'
                : 'bg-[#121218] border-white/10 text-gray-400 hover:text-white'
            }`}
          >
            2D Decal
          </button>
          <button
            type="button"
            onClick={() => {
              updateObject(obj.id, {
                properties: {
                  ...obj.properties,
                  stickerMode: '3d-hybrid',
                  stickerDepth: obj.properties?.stickerDepth ?? 0.008,
                },
              });
            }}
            className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer ${
              stickerMode === '3d-hybrid'
                ? 'bg-cyan-600/30 border-cyan-400 text-white'
                : 'bg-[#121218] border-white/10 text-gray-400 hover:text-white'
            }`}
          >
            3D Hybrid Depth
          </button>
        </div>
      </div>

      {/* 3D Hybrid Extrusion Controls */}
      {stickerMode === '3d-hybrid' && (
        <div className="flex flex-col gap-2.5 pt-2 border-t border-white/10">
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-gray-400">Extrusion Depth</span>
              <span className="text-cyan-300 font-mono tabular-nums">{stickerDepthMm} mm</span>
            </div>
            <input
              type="range"
              min="2"
              max="25"
              step="1"
              value={stickerDepthMm}
              onChange={(e) => onChangeProp('stickerDepth', parseInt(e.target.value, 10) / 1000)}
              className="accent-cyan-400 w-full h-1 cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-gray-400">Rim / Backing Accent</span>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={rimColor}
                onChange={(e) => onChangeProp('rimColor', e.target.value)}
                className="w-6 h-6 rounded border border-white/15 bg-transparent cursor-pointer"
              />
              <div className="flex items-center gap-1 flex-wrap">
                {RIM_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onChangeProp('rimColor', hex)}
                    className={`w-4 h-4 rounded border transition-transform cursor-pointer ${
                      rimColor.toLowerCase() === hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-gray-400">Finish Preset</span>
            <div className="grid grid-cols-4 gap-1">
              {FINISH_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyFinish(preset)}
                  className={`py-1 rounded-md border text-[9px] font-bold transition-colors cursor-pointer ${
                    finishPreset === preset.id
                      ? 'bg-cyan-500/25 border-cyan-400 text-white'
                      : 'bg-[#121218] border-white/10 text-gray-400 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Auto-Scale Action */}
      <button
        type="button"
        onClick={() => autoScaleSelectedToHead(obj.properties?.headWidthRatio)}
        className="w-full py-1.5 px-2.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/40 text-purple-100 text-[10px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
      >
        <Maximize2 size={12} />
        <span>Fit to 17 cm Studio Head</span>
      </button>
    </div>
  );
};
