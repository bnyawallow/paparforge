import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Sun,
  Palette,
  Sliders,
  Eye,
  RotateCcw,
  Eraser,
  FlipHorizontal2,
  Trash2,
  Glasses,
  ChevronDown,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useTheme } from '../../lib/theme';
import {
  FACE_EXPRESSION_PRESETS,
  FACE_LIGHT_PRESETS,
  FACE_MORPH_CONTROLS,
  FACE_SKIN_PRESETS,
} from '../../lib/face/faceExpressions';
import {
  FACE_FIT_SCALE_DEFAULT,
  FACE_FIT_SCALE_MAX,
  FACE_FIT_SCALE_MIN,
} from '../../lib/face/faceLandmarks';
import { VERIFIED_GLB_ASSETS } from '../../lib/assets/verifiedCatalog';

type StudioSectionKey = 'head' | 'expressions' | 'material' | 'paint' | 'wearables' | 'occluder';

export const FaceStudioInspectorSection: React.FC = () => {
  const settings = useEditorStore((state) => state.settings);
  const updateSettings = useEditorStore((state) => state.updateSettings);
  const addObject = useEditorStore((state) => state.addObject);
  const objects = useEditorStore((state) => state.objects);
  const rootObjects = useEditorStore((state) => state.rootObjects);
  const selectObject = useEditorStore((state) => state.selectObject);
  const selectedFaceOverlay = useEditorStore((state) => state.selectedFaceOverlay);
  const selectFaceOverlay = useEditorStore((state) => state.selectFaceOverlay);
  const clearFaceOverlay = useEditorStore((state) => state.clearFaceOverlay);
  const t = useTheme();

  const [openSection, setOpenSection] = useState<StudioSectionKey>('expressions');
  const [paintMode, setPaintMode] = useState<'brush' | 'eraser'>('brush');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const headModel = settings.faceHeadModel || 'facecap';
  const skinTone = settings.faceSkinTone || (t.isLight ? '#e4c7b4' : '#e2b596');
  const skinRoughness = settings.faceSkinRoughness ?? 0.58;
  const skinSheen = settings.faceSkinSheen ?? 0.3;
  const lightPreset = settings.faceLightPreset || 'studio';
  const expressionPreset = settings.faceExpressionPreset || 'neutral';
  const expressions = settings.faceExpressions || {};
  const poseOffset = settings.facePoseOffset || [0, 0, 0];
  const paintColor = settings.facePaintColor || '#2563eb';
  const brushSize = settings.facePaintBrushSize ?? 14;
  const mirrorPaint = settings.facePaintMirrored ?? true;
  const showMeshGuide = settings.showFaceMesh ?? false;
  const showLandmarks = settings.faceLandmarkWireframe ?? true;
  const showOccluder = settings.showFaceOccluder ?? true;
  const occluderXray = settings.faceOccluderXray ?? false;
  const faceFitScale = Math.max(
    FACE_FIT_SCALE_MIN,
    Math.min(FACE_FIT_SCALE_MAX, settings.faceFitScale ?? FACE_FIT_SCALE_DEFAULT)
  );

  const panelCls = t.isLight
    ? 'border-[#D8E0EB] bg-white divide-[#E5EBF2]'
    : 'border-[#232C40] bg-[#111622] divide-white/[0.06]';

  const headerStripCls = t.isLight
    ? 'bg-slate-50 text-slate-800'
    : 'bg-[#161D2E] text-slate-100';

  const accentText = t.isLight ? 'text-[#1D4ED8]' : 'text-[#60A5FA]';
  const labelText = t.isLight ? 'text-slate-500' : 'text-slate-400';
  const valText = t.isLight ? 'text-slate-700' : 'text-slate-200';
  const activeChip = t.isLight
    ? 'bg-[#1D4ED8] border-[#1E40AF] text-white'
    : 'bg-[#2563EB] border-[#60A5FA]/70 text-white';
  const idleChip = t.isLight
    ? 'bg-slate-50 border-[#D8E0EB] text-slate-700 hover:bg-slate-100'
    : 'bg-[#161D2E] border-[#232C40] text-slate-300 hover:bg-[#1E273D]';
  const activeCard = t.isLight
    ? 'bg-blue-50 border-[#1D4ED8]/50 text-[#1D4ED8]'
    : 'bg-blue-600/20 border-blue-400/60 text-white';
  const sliderCls = t.isLight
    ? 'w-full h-1 accent-[#1D4ED8] bg-slate-200 rounded cursor-pointer'
    : 'w-full h-1 accent-[#3B82F6] bg-white/10 rounded cursor-pointer';

  useEffect(() => {
    if (openSection !== 'paint' || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    if (settings.facePaintTextureUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, 256, 256);
        ctx.drawImage(img, 0, 0, 256, 256);
      };
      img.src = settings.facePaintTextureUrl;
    } else {
      ctx.clearRect(0, 0, 256, 256);
    }
  }, [openSection, settings.facePaintTextureUrl]);

  const flushPaintCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    updateSettings({ facePaintTextureUrl: canvas.toDataURL('image/png') });
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const drawStroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize;
    if (paintMode === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = paintColor;
    }

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    if (mirrorPaint) {
      const w = canvas.width;
      ctx.beginPath();
      ctx.moveTo(w - from.x, from.y);
      ctx.lineTo(w - to.x, to.y);
      ctx.stroke();
    }
    ctx.restore();
  };

  const faceWearables = VERIFIED_GLB_ASSETS.filter(
    (a) => a.category === 'Face Tracking & Masks' || a.faceAnchor
  );

  const handleSpawnWearable = (assetId: string) => {
    const asset = faceWearables.find((w) => w.id === assetId);
    if (!asset) return;
    const obj = asset.createObject(crypto.randomUUID());
    const targetParent =
      rootObjects.find((id) => objects[id]?.type === 'imageTarget') || null;
    obj.parentId = targetParent;
    if (!obj.position || (obj.position[0] === 0 && obj.position[1] === 0 && obj.position[2] === 0)) {
      obj.position = [0, -0.011, -0.011];
    }
    addObject(obj, targetParent || undefined);
    selectObject(obj.id);
    if (asset.faceAnchor) {
      updateSettings({ faceAnchor: asset.faceAnchor });
    }
  };

  const applyPreset = (presetId: string) => {
    const preset = FACE_EXPRESSION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    updateSettings({
      faceExpressionPreset: preset.id,
      faceExpressions: { ...preset.values },
    });
  };

  const SectionHeader = ({
    id,
    icon,
    label,
  }: {
    id: StudioSectionKey;
    icon: React.ReactNode;
    label: string;
  }) => {
    const isOpen = openSection === id;
    return (
      <button
        type="button"
        onClick={() => setOpenSection(id)}
        className={`w-full flex items-center justify-between px-2.5 py-2 text-[11px] font-semibold transition-colors cursor-pointer ${
          t.isLight ? 'text-slate-800 hover:bg-slate-50' : 'text-slate-200 hover:bg-white/[0.04]'
        }`}
      >
        <span className="flex items-center gap-2">
          <span className={accentText}>{icon}</span>
          <span>{label}</span>
        </span>
        {isOpen ? (
          <ChevronDown size={13} className="text-slate-400" />
        ) : (
          <ChevronRight size={13} className="text-slate-400" />
        )}
      </button>
    );
  };

  return (
    <div className={`border rounded-xl overflow-hidden divide-y ${panelCls}`}>
      {/* Clean Studio Title Strip */}
      <div className={`px-3 py-2 flex items-center justify-between ${headerStripCls}`}>
        <div className="flex items-center gap-1.5">
          <Sparkles size={13} className={accentText} />
          <span className="text-[11px] font-semibold tracking-wide">Face Studio</span>
        </div>
        <span className={`text-[10px] font-mono ${labelText}`}>
          {headModel === 'facecap' ? 'ARKit 52' : '3D Scan'}
        </span>
      </div>

      {/* Active Mask, Beauty & Paint Layers (bidirectionally synced with 3D viewport selection) */}
      {(settings.faceMaskTextureUrl || settings.faceBeautyTextureUrl || settings.facePaintTextureUrl) && (
        <div className="px-3 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className={`text-[10px] font-semibold tracking-wide uppercase ${labelText}`}>
              Active UV Layers
            </div>
            {selectedFaceOverlay && (
              <button
                type="button"
                onClick={() => selectFaceOverlay(null)}
                className={`text-[9.5px] cursor-pointer hover:underline ${labelText}`}
              >
                Deselect
              </button>
            )}
          </div>
          {settings.faceMaskTextureUrl && (
            <div
              role="button"
              tabIndex={0}
              onClick={() => selectFaceOverlay(selectedFaceOverlay === 'mask' ? null : 'mask')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  selectFaceOverlay(selectedFaceOverlay === 'mask' ? null : 'mask');
                }
              }}
              className={`p-2 rounded-lg border space-y-1.5 cursor-pointer transition-colors ${
                selectedFaceOverlay === 'mask' ? activeCard : idleChip
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={settings.faceMaskTextureUrl}
                    alt=""
                    className={`w-7 h-7 rounded border object-cover shrink-0 ${
                      t.isLight ? 'border-slate-200 bg-slate-100' : 'border-white/10 bg-black/40'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className={`text-[10.5px] font-semibold truncate ${valText}`}>
                      {settings.faceMaskName || 'Full Face Mask'}
                    </div>
                    <div className={`text-[9px] ${labelText}`}>
                      {selectedFaceOverlay === 'mask' ? 'Selected · Press Del' : 'Mask layer'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearFaceOverlay('mask');
                  }}
                  className={`p-1 rounded border text-[9.5px] cursor-pointer transition-colors shrink-0 ${
                    t.isLight
                      ? 'border-slate-200 hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-slate-600'
                      : 'border-white/10 hover:bg-red-500/15 hover:border-red-500/30 hover:text-red-300 text-slate-300'
                  }`}
                  title="Remove full face mask"
                  aria-label="Remove full face mask"
                >
                  <Trash2 size={11} />
                </button>
              </div>
              <label className="block space-y-0.5" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between text-[9.5px]">
                  <span className={labelText}>Mask Opacity</span>
                  <span className={`font-mono tabular-nums ${valText}`}>
                    {Math.round((settings.faceMaskOpacity ?? 0.92) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.02}
                  value={settings.faceMaskOpacity ?? 0.92}
                  onChange={(e) => updateSettings({ faceMaskOpacity: parseFloat(e.target.value) })}
                  className={sliderCls}
                />
              </label>
            </div>
          )}
          {settings.faceBeautyTextureUrl && (
            <div
              role="button"
              tabIndex={0}
              onClick={() => selectFaceOverlay(selectedFaceOverlay === 'beauty' ? null : 'beauty')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  selectFaceOverlay(selectedFaceOverlay === 'beauty' ? null : 'beauty');
                }
              }}
              className={`p-2 rounded-lg border space-y-1.5 cursor-pointer transition-colors ${
                selectedFaceOverlay === 'beauty' ? activeCard : idleChip
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={settings.faceBeautyTextureUrl}
                    alt=""
                    className={`w-7 h-7 rounded border object-cover shrink-0 ${
                      t.isLight ? 'border-slate-200 bg-slate-100' : 'border-white/10 bg-black/40'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className={`text-[10.5px] font-semibold truncate ${valText}`}>
                      {settings.faceBeautyName || 'Beauty Filter'}
                    </div>
                    <div className={`text-[9px] ${labelText}`}>
                      {selectedFaceOverlay === 'beauty' ? 'Selected · Press Del' : 'Beauty layer'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearFaceOverlay('beauty');
                  }}
                  className={`p-1 rounded border text-[9.5px] cursor-pointer transition-colors shrink-0 ${
                    t.isLight
                      ? 'border-slate-200 hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-slate-600'
                      : 'border-white/10 hover:bg-red-500/15 hover:border-red-500/30 hover:text-red-300 text-slate-300'
                  }`}
                  title="Remove beauty filter"
                  aria-label="Remove beauty filter"
                >
                  <Trash2 size={11} />
                </button>
              </div>
              <label className="block space-y-0.5" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between text-[9.5px]">
                  <span className={labelText}>Filter Intensity</span>
                  <span className={`font-mono tabular-nums ${valText}`}>
                    {Math.round((settings.faceBeautyOpacity ?? 0.85) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.02}
                  value={settings.faceBeautyOpacity ?? 0.85}
                  onChange={(e) => updateSettings({ faceBeautyOpacity: parseFloat(e.target.value) })}
                  className={sliderCls}
                />
              </label>
            </div>
          )}
          {settings.facePaintTextureUrl && (
            <div
              role="button"
              tabIndex={0}
              onClick={() => selectFaceOverlay(selectedFaceOverlay === 'paint' ? null : 'paint')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  selectFaceOverlay(selectedFaceOverlay === 'paint' ? null : 'paint');
                }
              }}
              className={`p-2 rounded-lg border space-y-1.5 cursor-pointer transition-colors ${
                selectedFaceOverlay === 'paint' ? activeCard : idleChip
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={settings.facePaintTextureUrl}
                    alt=""
                    className={`w-7 h-7 rounded border object-cover shrink-0 ${
                      t.isLight ? 'border-slate-200 bg-slate-100' : 'border-white/10 bg-black/40'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className={`text-[10.5px] font-semibold truncate ${valText}`}>
                      UV Face Paint
                    </div>
                    <div className={`text-[9px] ${labelText}`}>
                      {selectedFaceOverlay === 'paint' ? 'Selected · Press Del' : 'Paint layer'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const ctx = canvasRef.current?.getContext('2d');
                    if (ctx && canvasRef.current) {
                      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
                    }
                    clearFaceOverlay('paint');
                  }}
                  className={`p-1 rounded border text-[9.5px] cursor-pointer transition-colors shrink-0 ${
                    t.isLight
                      ? 'border-slate-200 hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-slate-600'
                      : 'border-white/10 hover:bg-red-500/15 hover:border-red-500/30 hover:text-red-300 text-slate-300'
                  }`}
                  title="Remove UV face paint"
                  aria-label="Remove UV face paint"
                >
                  <Trash2 size={11} />
                </button>
              </div>
              <label className="block space-y-0.5" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between text-[9.5px]">
                  <span className={labelText}>Paint Opacity</span>
                  <span className={`font-mono tabular-nums ${valText}`}>
                    {Math.round((settings.facePaintOpacity ?? 0.95) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.02}
                  value={settings.facePaintOpacity ?? 0.95}
                  onChange={(e) => updateSettings({ facePaintOpacity: parseFloat(e.target.value) })}
                  className={sliderCls}
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* Head Mesh */}
      <div>
        <SectionHeader id="head" icon={<Layers size={13} />} label="Head Mesh" />
        {openSection === 'head' && (
          <div className="px-3 pb-3 pt-1 space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'facecap' as const, name: 'ARKit Head', sub: '52 blendshapes' },
                { id: 'classicScan' as const, name: 'Classic Scan', sub: 'LeePerrySmith' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ faceHeadModel: m.id })}
                  className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    headModel === m.id ? activeCard : idleChip
                  }`}
                >
                  <div className="text-[11px] font-semibold">{m.name}</div>
                  <div className={`text-[9.5px] ${headModel === m.id ? (t.isLight ? 'text-[#1D4ED8]/80' : 'text-blue-200/80') : labelText}`}>
                    {m.sub}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Expressions & Pose Rig */}
      <div>
        <SectionHeader id="expressions" icon={<Sliders size={13} />} label="Expressions & Pose" />
        {openSection === 'expressions' && (
          <div className="px-3 pb-3 pt-1 space-y-3">
            <div className="grid grid-cols-3 gap-1">
              {FACE_EXPRESSION_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`px-2 py-1.5 rounded-md text-[10px] font-medium border transition-colors cursor-pointer ${
                    expressionPreset === preset.id ? activeChip : idleChip
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {headModel === 'facecap' ? (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {FACE_MORPH_CONTROLS.slice(0, 8).map((ctrl) => {
                  const val = expressions[ctrl.key] ?? 0;
                  return (
                    <label key={ctrl.key} className="block space-y-0.5">
                      <div className="flex justify-between text-[10px]">
                        <span className={labelText}>{ctrl.label}</span>
                        <span className={`font-mono tabular-nums ${valText}`}>
                          {Math.round(val * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={val}
                        onChange={(e) =>
                          updateSettings({
                            faceExpressionPreset: 'custom',
                            faceExpressions: {
                              ...expressions,
                              [ctrl.key]: parseFloat(e.target.value),
                            },
                          })
                        }
                        className={sliderCls}
                      />
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className={`text-[10px] leading-relaxed ${labelText}`}>
                Switch to <span className={`font-medium ${valText}`}>ARKit Head</span> for live
                blendshape expressions. Pose rig works with all head scans.
              </p>
            )}

            <div className={`pt-2 border-t space-y-1.5 ${t.isLight ? 'border-slate-200' : 'border-white/[0.06]'}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-semibold ${valText}`}>Head Pose Rig</span>
                <button
                  type="button"
                  onClick={() => updateSettings({ facePoseOffset: [0, 0, 0] })}
                  className={`text-[10px] flex items-center gap-1 cursor-pointer hover:underline ${accentText}`}
                >
                  <RotateCcw size={10} /> Reset
                </button>
              </div>
              {(['Pitch', 'Yaw', 'Roll'] as const).map((axis, idx) => (
                <label key={axis} className="block space-y-0.5">
                  <div className="flex justify-between text-[10px]">
                    <span className={labelText}>{axis}</span>
                    <span className={`font-mono tabular-nums ${valText}`}>{poseOffset[idx]}°</span>
                  </div>
                  <input
                    type="range"
                    min={-35}
                    max={35}
                    step={1}
                    value={poseOffset[idx]}
                    onChange={(e) => {
                      const next: [number, number, number] = [...poseOffset];
                      next[idx] = parseInt(e.target.value, 10);
                      updateSettings({ facePoseOffset: next });
                    }}
                    className={sliderCls}
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Skin Material & Lighting */}
      <div>
        <SectionHeader id="material" icon={<Sun size={13} />} label="Skin & Lighting" />
        {openSection === 'material' && (
          <div className="px-3 pb-3 pt-1 space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className={`text-[10px] ${labelText}`}>Skin Tone</span>
                <input
                  type="color"
                  value={skinTone}
                  onChange={(e) => updateSettings({ faceSkinTone: e.target.value })}
                  className={`w-5 h-4 rounded border bg-transparent cursor-pointer ${t.isLight ? 'border-slate-300' : 'border-white/20'}`}
                />
              </div>
              <div className="grid grid-cols-8 gap-1">
                {FACE_SKIN_PRESETS.map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    title={tone.label}
                    onClick={() => updateSettings({ faceSkinTone: tone.hex })}
                    className={`h-5 rounded border transition-transform cursor-pointer ${
                      skinTone.toLowerCase() === tone.hex.toLowerCase()
                        ? t.isLight
                          ? 'border-[#1D4ED8] scale-110 ring-1 ring-[#1D4ED8]'
                          : 'border-white scale-110'
                        : t.isLight
                          ? 'border-slate-300 hover:scale-105'
                          : 'border-white/15 hover:scale-105'
                    }`}
                    style={{ backgroundColor: tone.hex }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px]">
                  <span className={labelText}>Roughness</span>
                  <span className={`font-mono tabular-nums ${valText}`}>{skinRoughness.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.18}
                  max={0.95}
                  step={0.02}
                  value={skinRoughness}
                  onChange={(e) => updateSettings({ faceSkinRoughness: parseFloat(e.target.value) })}
                  className={sliderCls}
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px]">
                  <span className={labelText}>Soft Sheen</span>
                  <span className={`font-mono tabular-nums ${valText}`}>{skinSheen.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={skinSheen}
                  onChange={(e) => updateSettings({ faceSkinSheen: parseFloat(e.target.value) })}
                  className={sliderCls}
                />
              </label>
            </div>

            <div>
              <span className={`block text-[10px] mb-1.5 ${labelText}`}>3-Point Light Rig</span>
              <div className="grid grid-cols-5 gap-1">
                {FACE_LIGHT_PRESETS.map((lp) => (
                  <button
                    key={lp.id}
                    type="button"
                    onClick={() => updateSettings({ faceLightPreset: lp.id })}
                    className={`py-1.5 rounded-md text-[9.5px] font-medium border transition-colors cursor-pointer ${
                      lightPreset === lp.id ? activeChip : idleChip
                    }`}
                  >
                    {lp.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Interactive UV Face-Paint Brush */}
      <div>
        <SectionHeader id="paint" icon={<Palette size={13} />} label="UV Face Paint" />
        {openSection === 'paint' && (
          <div className="px-3 pb-3 pt-1 space-y-2.5">
            <div className={`relative rounded-lg overflow-hidden border ${t.isLight ? 'border-[#D8E0EB] bg-slate-100' : 'border-white/15 bg-[#0B0F17]'}`}>
              <div
                className="absolute inset-0 pointer-events-none opacity-30"
                style={{
                  backgroundImage: t.isLight
                    ? 'linear-gradient(to right, rgba(15,23,42,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.12) 1px, transparent 1px)'
                    : 'linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px)',
                  backgroundSize: '32px 32px',
                }}
              />
              {mirrorPaint && (
                <div className={`absolute inset-y-0 left-1/2 w-px pointer-events-none ${t.isLight ? 'bg-[#1D4ED8]/50' : 'bg-[#60A5FA]/60'}`} />
              )}
              <canvas
                ref={canvasRef}
                width={256}
                height={256}
                className="w-full aspect-square block touch-none cursor-crosshair relative z-10"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  isDrawingRef.current = true;
                  const pt = getCanvasPoint(e);
                  lastPointRef.current = pt;
                  drawStroke(pt, pt);
                }}
                onPointerMove={(e) => {
                  if (!isDrawingRef.current || !lastPointRef.current) return;
                  const pt = getCanvasPoint(e);
                  drawStroke(lastPointRef.current, pt);
                  lastPointRef.current = pt;
                }}
                onPointerUp={() => {
                  if (!isDrawingRef.current) return;
                  isDrawingRef.current = false;
                  lastPointRef.current = null;
                  flushPaintCanvas();
                }}
                onPointerLeave={() => {
                  if (!isDrawingRef.current) return;
                  isDrawingRef.current = false;
                  lastPointRef.current = null;
                  flushPaintCanvas();
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <input
                  type="color"
                  value={paintColor}
                  onChange={(e) => {
                    setPaintMode('brush');
                    updateSettings({ facePaintColor: e.target.value });
                  }}
                  className={`w-6 h-6 rounded border bg-transparent cursor-pointer ${t.isLight ? 'border-slate-300' : 'border-white/20'}`}
                />
                <button
                  type="button"
                  onClick={() => setPaintMode((m) => (m === 'eraser' ? 'brush' : 'eraser'))}
                  className={`p-1.5 rounded border cursor-pointer ${
                    paintMode === 'eraser'
                      ? t.isLight
                        ? 'bg-amber-50 border-amber-400 text-amber-700'
                        : 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                      : idleChip
                  }`}
                  title="Toggle eraser"
                >
                  <Eraser size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ facePaintMirrored: !mirrorPaint })}
                  className={`p-1.5 rounded border cursor-pointer ${mirrorPaint ? activeCard : idleChip}`}
                  title="Symmetry mirror"
                >
                  <FlipHorizontal2 size={12} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const ctx = canvasRef.current?.getContext('2d');
                  if (ctx && canvasRef.current) {
                    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
                  }
                  clearFaceOverlay('paint');
                }}
                className={`px-2 py-1 rounded border text-[10px] flex items-center gap-1 cursor-pointer transition-colors ${idleChip}`}
              >
                <Trash2 size={11} /> Clear
              </button>
            </div>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10px]">
                <span className={labelText}>Brush Size</span>
                <span className={`font-mono tabular-nums ${valText}`}>{brushSize}px</span>
              </div>
              <input
                type="range"
                min={3}
                max={36}
                step={1}
                value={brushSize}
                onChange={(e) => updateSettings({ facePaintBrushSize: parseInt(e.target.value, 10) })}
                className={sliderCls}
              />
            </label>
          </div>
        )}
      </div>

      {/* Verified 3D Wearables */}
      <div>
        <SectionHeader id="wearables" icon={<Glasses size={13} />} label="3D Wearables" />
        {openSection === 'wearables' && (
          <div className="px-3 pb-3 pt-1 space-y-2">
            <div className="grid grid-cols-1 gap-1.5">
              {faceWearables.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSpawnWearable(item.id)}
                  className={`p-2 rounded-lg border flex items-center justify-between text-left transition-colors cursor-pointer ${idleChip}`}
                >
                  <div className="min-w-0">
                    <div className={`text-[11px] font-semibold truncate ${valText}`}>{item.name}</div>
                    <div className={`text-[9.5px] truncate ${labelText}`}>
                      {item.sourceLabel} · {item.faceAnchor || 'head'}
                    </div>
                  </div>
                  <span className={`text-[9.5px] font-mono tabular-nums px-1.5 py-0.5 rounded shrink-0 border ${
                    t.isLight
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                  }`}>
                    {item.sizeLabel}
                  </span>
                </button>
              ))}
            </div>
            <p className={`text-[9.5px] leading-relaxed ${labelText}`}>
              Browse all 114 wearables, UV masks, beauty filters, live FX, and GLBs in the bottom Face Assets dock.
            </p>
          </div>
        )}
      </div>

      {/* Fit & Occlusion */}
      <div>
        <SectionHeader id="occluder" icon={<Eye size={13} />} label="Fit & Occlusion" />
        {openSection === 'occluder' && (
          <div className="px-3 pb-3 pt-1 space-y-3">
            {/* Mobile Face Fit Scale Fine-Tune Slider */}
            <div className={`space-y-1.5 pb-2.5 border-b ${t.isLight ? 'border-slate-200' : 'border-white/[0.06]'}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[10.5px] font-medium ${valText}`}>Face Fit Scale</span>
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-mono tabular-nums ${accentText}`}>
                    {Math.round(faceFitScale * 100)}%
                  </span>
                  {Math.abs(faceFitScale - FACE_FIT_SCALE_DEFAULT) > 0.005 && (
                    <button
                      type="button"
                      onClick={() => {
                        updateSettings({ faceFitScale: FACE_FIT_SCALE_DEFAULT });
                        useEditorStore.getState().addToast('Face Fit Scale reset to 100%');
                      }}
                      className={`text-[9.5px] flex items-center gap-0.5 cursor-pointer hover:underline ${labelText}`}
                      title="Reset to calibrated auto-fit baseline"
                    >
                      <RotateCcw size={9} /> Reset
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={FACE_FIT_SCALE_MIN}
                max={FACE_FIT_SCALE_MAX}
                step={0.01}
                value={faceFitScale}
                onChange={(e) => updateSettings({ faceFitScale: parseFloat(e.target.value) })}
                className={sliderCls}
                aria-label="Face Fit Scale"
              />
              <p className={`text-[9.5px] leading-relaxed ${labelText}`}>
                Fine-tunes the recalibrated phone camera auto-fit for glasses, masks, and headwear.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[10px] ${labelText}`}>Full-Head Depth Shell</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { label: 'Off', occlude: false, xray: false, type: 'none' as const },
                  { label: 'Depth Mask', occlude: true, xray: false, type: 'sparkarRealistic' as const },
                  { label: 'X-Ray', occlude: true, xray: true, type: 'sparkarRealistic' as const },
                ].map((opt) => {
                  const active =
                    showOccluder === opt.occlude && (!opt.occlude || occluderXray === opt.xray);
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() =>
                        updateSettings({
                          showFaceOccluder: opt.occlude,
                          faceOccluderXray: opt.xray,
                          faceOccluderType: opt.type,
                        })
                      }
                      className={`py-1.5 rounded-md text-[10px] font-medium border transition-colors cursor-pointer ${
                        active ? activeChip : idleChip
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className={`flex items-center justify-between text-[10.5px] cursor-pointer pt-0.5 ${valText}`}>
              <span>Show Anchor Reticles</span>
              <input
                type="checkbox"
                checked={showLandmarks}
                onChange={(e) => updateSettings({ faceLandmarkWireframe: e.target.checked })}
                className={`${t.isLight ? 'accent-[#1D4ED8]' : 'accent-[#3B82F6]'} cursor-pointer`}
              />
            </label>
            <label className={`flex items-center justify-between text-[10.5px] cursor-pointer ${valText}`}>
              <span>Show Mesh Topology Wireframe</span>
              <input
                type="checkbox"
                checked={showMeshGuide}
                onChange={(e) => updateSettings({ showFaceMesh: e.target.checked })}
                className={`${t.isLight ? 'accent-[#1D4ED8]' : 'accent-[#3B82F6]'} cursor-pointer`}
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
