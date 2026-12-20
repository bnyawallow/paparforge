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
import {
  FACE_EXPRESSION_PRESETS,
  FACE_LIGHT_PRESETS,
  FACE_MORPH_CONTROLS,
  FACE_SKIN_PRESETS,
} from '../../lib/face/faceExpressions';
import { VERIFIED_GLB_ASSETS } from '../../lib/assets/verifiedCatalog';

type StudioSectionKey = 'head' | 'expressions' | 'material' | 'paint' | 'wearables' | 'occluder';

export const FaceStudioInspectorSection: React.FC = () => {
  const settings = useEditorStore((state) => state.settings);
  const updateSettings = useEditorStore((state) => state.updateSettings);
  const addObject = useEditorStore((state) => state.addObject);
  const objects = useEditorStore((state) => state.objects);
  const rootObjects = useEditorStore((state) => state.rootObjects);
  const selectObject = useEditorStore((state) => state.selectObject);

  const [openSection, setOpenSection] = useState<StudioSectionKey>('expressions');
  const [paintMode, setPaintMode] = useState<'brush' | 'eraser'>('brush');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const headModel = settings.faceHeadModel || 'facecap';
  const skinTone = settings.faceSkinTone || '#e2b596';
  const skinRoughness = settings.faceSkinRoughness ?? 0.56;
  const skinSheen = settings.faceSkinSheen ?? 0.35;
  const lightPreset = settings.faceLightPreset || 'studio';
  const expressionPreset = settings.faceExpressionPreset || 'neutral';
  const expressions = settings.faceExpressions || {};
  const poseOffset = settings.facePoseOffset || [0, 0, 0];
  const paintColor = settings.facePaintColor || '#f43f5e';
  const brushSize = settings.facePaintBrushSize ?? 14;
  const mirrorPaint = settings.facePaintMirrored ?? true;
  const showMeshGuide = settings.showFaceMesh ?? false;
  const showOccluder = settings.showFaceOccluder ?? false;
  const occluderXray = settings.faceOccluderXray ?? false;

  // Hydrate UV paint canvas when opening Paint section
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
  }, [openSection]);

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
    obj.position = [0, 0.14, 0.04];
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

  const toggle = (key: StudioSectionKey) =>
    setOpenSection((prev) => (prev === key ? key : key));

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
        onClick={() => toggle(id)}
        className="w-full flex items-center justify-between px-2.5 py-2 text-[11px] font-semibold text-zinc-200 hover:bg-white/[0.04] transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2">
          <span className="text-indigo-400">{icon}</span>
          <span>{label}</span>
        </span>
        {isOpen ? (
          <ChevronDown size={13} className="text-zinc-500" />
        ) : (
          <ChevronRight size={13} className="text-zinc-500" />
        )}
      </button>
    );
  };

  return (
    <div className="border border-white/10 rounded-xl bg-zinc-950/70 overflow-hidden divide-y divide-white/[0.06]">
      {/* Studio Title Strip */}
      <div className="px-3 py-2 flex items-center justify-between bg-indigo-500/[0.07]">
        <div className="flex items-center gap-1.5">
          <Sparkles size={13} className="text-indigo-400" />
          <span className="text-[11px] font-semibold tracking-wide text-zinc-100">
            Face Studio
          </span>
        </div>
        <span className="text-[10px] font-mono text-zinc-400">
          {headModel === 'facecap' ? 'ARKit 52' : '3D Scan'}
        </span>
      </div>

      {/* Head Mesh */}
      <div>
        <SectionHeader id="head" icon={<Layers size={13} />} label="Head Mesh" />
        {openSection === 'head' && (
          <div className="px-3 pb-3 pt-1 space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'facecap' as const, name: 'ARKit Head', sub: '52 blendshapes' },
                { id: 'classicScan' as const, name: 'Classic Scan', sub: 'Photo normal map' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ faceHeadModel: m.id })}
                  className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    headModel === m.id
                      ? 'bg-indigo-600/20 border-indigo-400/60 text-white'
                      : 'bg-white/[0.02] border-white/10 text-zinc-300 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="text-[11px] font-semibold">{m.name}</div>
                  <div className="text-[9.5px] text-zinc-400">{m.sub}</div>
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
            {/* Expression Presets */}
            <div className="grid grid-cols-3 gap-1">
              {FACE_EXPRESSION_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`px-2 py-1.5 rounded-md text-[10px] font-medium border transition-colors cursor-pointer ${
                    expressionPreset === preset.id
                      ? 'bg-indigo-600 border-indigo-400 text-white'
                      : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Key ARKit Morph Sliders */}
            {headModel === 'facecap' ? (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {FACE_MORPH_CONTROLS.slice(0, 8).map((ctrl) => {
                  const val = expressions[ctrl.key] ?? 0;
                  return (
                    <label key={ctrl.key} className="block space-y-0.5">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-zinc-400">{ctrl.label}</span>
                        <span className="font-mono text-zinc-300 tabular-nums">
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
                        className="w-full h-1 accent-indigo-500 bg-white/10 rounded cursor-pointer"
                      />
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="text-[10px] text-zinc-400 leading-relaxed">
                Switch to <span className="text-zinc-200 font-medium">ARKit Head</span> for live
                blendshape expressions. Pose rig works with all head scans.
              </p>
            )}

            {/* Head Pose Rig */}
            <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-zinc-300">Head Pose Rig</span>
                <button
                  type="button"
                  onClick={() => updateSettings({ facePoseOffset: [0, 0, 0] })}
                  className="text-[10px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={10} /> Reset
                </button>
              </div>
              {(['Pitch', 'Yaw', 'Roll'] as const).map((axis, idx) => (
                <label key={axis} className="block space-y-0.5">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-zinc-400">{axis}</span>
                    <span className="font-mono text-zinc-300 tabular-nums">
                      {poseOffset[idx]}°
                    </span>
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
                    className="w-full h-1 accent-indigo-500 bg-white/10 rounded cursor-pointer"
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
                <span className="text-[10px] text-zinc-400">Skin Tone</span>
                <input
                  type="color"
                  value={skinTone}
                  onChange={(e) => updateSettings({ faceSkinTone: e.target.value })}
                  className="w-5 h-4 rounded border border-white/20 bg-transparent cursor-pointer"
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
                        ? 'border-white scale-110'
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
                  <span className="text-zinc-400">Roughness</span>
                  <span className="font-mono text-zinc-300 tabular-nums">
                    {skinRoughness.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.18}
                  max={0.95}
                  step={0.02}
                  value={skinRoughness}
                  onChange={(e) =>
                    updateSettings({ faceSkinRoughness: parseFloat(e.target.value) })
                  }
                  className="w-full h-1 accent-indigo-500 bg-white/10 rounded cursor-pointer"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px]">
                  <span className="text-zinc-400">Soft Sheen</span>
                  <span className="font-mono text-zinc-300 tabular-nums">
                    {skinSheen.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={skinSheen}
                  onChange={(e) =>
                    updateSettings({ faceSkinSheen: parseFloat(e.target.value) })
                  }
                  className="w-full h-1 accent-indigo-500 bg-white/10 rounded cursor-pointer"
                />
              </label>
            </div>

            <div>
              <span className="block text-[10px] text-zinc-400 mb-1.5">3-Point Light Rig</span>
              <div className="grid grid-cols-5 gap-1">
                {FACE_LIGHT_PRESETS.map((lp) => (
                  <button
                    key={lp.id}
                    type="button"
                    onClick={() => updateSettings({ faceLightPreset: lp.id })}
                    className={`py-1.5 rounded-md text-[9.5px] font-medium border transition-colors cursor-pointer ${
                      lightPreset === lp.id
                        ? 'bg-indigo-600 border-indigo-400 text-white'
                        : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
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
            <div className="relative rounded-lg overflow-hidden border border-white/15 bg-zinc-900">
              {/* Subtle symmetry guide grid */}
              <div
                className="absolute inset-0 pointer-events-none opacity-25"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px)',
                  backgroundSize: '32px 32px',
                }}
              />
              {mirrorPaint && (
                <div className="absolute inset-y-0 left-1/2 w-px bg-indigo-400/60 pointer-events-none" />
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
                  className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setPaintMode((m) => (m === 'eraser' ? 'brush' : 'eraser'))}
                  className={`p-1.5 rounded border cursor-pointer ${
                    paintMode === 'eraser'
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                      : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.08]'
                  }`}
                  title="Toggle eraser"
                >
                  <Eraser size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ facePaintMirrored: !mirrorPaint })}
                  className={`p-1.5 rounded border cursor-pointer ${
                    mirrorPaint
                      ? 'bg-indigo-500/20 border-indigo-400/60 text-indigo-300'
                      : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.08]'
                  }`}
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
                  updateSettings({ facePaintTextureUrl: '' });
                }}
                className="px-2 py-1 rounded border border-white/10 bg-white/[0.03] hover:bg-red-500/15 hover:border-red-500/40 text-zinc-300 hover:text-red-300 text-[10px] flex items-center gap-1 cursor-pointer"
              >
                <Trash2 size={11} /> Clear
              </button>
            </div>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10px]">
                <span className="text-zinc-400">Brush Size</span>
                <span className="font-mono text-zinc-300 tabular-nums">{brushSize}px</span>
              </div>
              <input
                type="range"
                min={3}
                max={36}
                step={1}
                value={brushSize}
                onChange={(e) =>
                  updateSettings({ facePaintBrushSize: parseInt(e.target.value, 10) })
                }
                className="w-full h-1 accent-indigo-500 bg-white/10 rounded cursor-pointer"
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
                  className="p-2 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-indigo-600/20 hover:border-indigo-400/50 flex items-center justify-between text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-zinc-100 truncate">
                      {item.name}
                    </div>
                    <div className="text-[9.5px] text-zinc-400 truncate">
                      {item.sourceLabel} · Nose anchor
                    </div>
                  </div>
                  <span className="text-[9.5px] font-mono tabular-nums text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded shrink-0">
                    {item.sizeLabel}
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[9.5px] text-zinc-400 leading-relaxed">
              Add custom eyewear GLBs (&lt; 2 MB) or 2D face stickers from the bottom Assets dock.
            </p>
          </div>
        )}
      </div>

      {/* Occluder Depth Tester & Wireframe */}
      <div>
        <SectionHeader id="occluder" icon={<Eye size={13} />} label="Occluder & Wireframe" />
        {openSection === 'occluder' && (
          <div className="px-3 pb-3 pt-1 space-y-2">
            <div className="grid grid-cols-3 gap-1">
              {[
                { label: 'Normal', occlude: false, xray: false },
                { label: 'Depth Mask', occlude: true, xray: false },
                { label: 'X-Ray Ghost', occlude: true, xray: true },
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
                      })
                    }
                    className={`py-1.5 rounded-md text-[10px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-600 border-indigo-400 text-white'
                        : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <label className="flex items-center justify-between text-[10.5px] text-zinc-300 cursor-pointer pt-1">
              <span>Show UV Wireframe Guide</span>
              <input
                type="checkbox"
                checked={showMeshGuide}
                onChange={(e) => updateSettings({ showFaceMesh: e.target.checked })}
                className="accent-indigo-500 cursor-pointer"
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
