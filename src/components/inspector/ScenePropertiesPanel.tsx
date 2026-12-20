import React, { useState, useEffect } from 'react';
import {
  ChevronRight,
  Sun,
  Layers,
  Camera,
  CloudFog,
  Lock,
  Smile,
  Scan,
  Compass,
  Image as ImageIcon,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { ProjectSettings } from '../../types';
import { getStudioThemeDefaults } from '../viewport/StudioEnvironment';
import { FloatingInspectorFlyout } from './FloatingInspectorFlyout';

type SceneSubPanel = null | 'tracking' | 'background' | 'ground' | 'lighting' | 'camera';

interface ScenePropertiesPanelProps {
  trackingControls?: React.ReactNode;
  anchorEl?: HTMLElement | null;
  onFlyoutOpenChange?: (open: boolean) => void;
}

const HDR_PRESETS: Array<{ id: NonNullable<ProjectSettings['hdrPreset']>; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'apartment', label: 'Apartment' },
  { id: 'lobby', label: 'Lobby' },
  { id: 'city', label: 'City' },
  { id: 'forest', label: 'Forest' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'warehouse', label: 'Warehouse' },
  { id: 'park', label: 'Park' },
];

export function ScenePropertiesPanel({
  trackingControls,
  anchorEl = null,
  onFlyoutOpenChange,
}: ScenePropertiesPanelProps) {
  const settings = useEditorStore((s) => s.settings);
  const updateSettings = useEditorStore((s) => s.updateSettings);
  const editorTheme = useEditorStore((s) => s.editorTheme);
  const [subPanel, setSubPanel] = useState<SceneSubPanel>(null);

  useEffect(() => {
    onFlyoutOpenChange?.(Boolean(subPanel));
  }, [subPanel, onFlyoutOpenChange]);

  const isLight = editorTheme === 'light';
  const defaults = getStudioThemeDefaults(editorTheme);

  const bgMode = settings.sceneBackgroundMode || (settings.hdrBackgroundEnabled ? 'hdri' : 'gradient');
  const topColor = settings.sceneBackgroundTopColor || defaults.topColor;
  const horizonColor = settings.sceneBackgroundHorizonColor || defaults.horizonColor;
  const solidColor = settings.sceneBackgroundColor || defaults.solidColor;
  const fogEnabled = settings.sceneFogEnabled ?? true;
  const fogColor = settings.sceneFogColor || (bgMode === 'solid' ? solidColor : horizonColor);
  const fogDensity = settings.sceneFogDensity ?? 0.012;

  const groundStyle = settings.sceneGroundStyle || 'studio';
  const groundColor = settings.sceneGroundColor || defaults.groundInner;
  const gridVisible = settings.sceneGridVisible ?? true;
  const gridOpacity = settings.sceneGridOpacity ?? 0.85;
  const contactShadowsEnabled = settings.sceneContactShadowsEnabled ?? true;
  const contactShadowsOpacity = settings.sceneContactShadowsOpacity ?? 0.42;

  const lightingPreset = settings.lightingPreset || 'studio';
  const hdrEnabled = settings.hdrEnvironmentEnabled ?? true;
  const hdrPreset = settings.hdrPreset || 'studio';
  const hdrIntensity = settings.hdrEnvironmentIntensity ?? 0.85;

  const cameraFov = settings.sceneCameraFov ?? 50;
  const exposure = settings.sceneExposure ?? 1.05;

  const cardBg = isLight
    ? 'bg-black/[0.03] border-black/[0.08]'
    : 'bg-white/[0.03] border-white/[0.08]';
  const rowHover = isLight ? 'hover:bg-black/[0.05]' : 'hover:bg-white/[0.06]';
  const rowActive = isLight
    ? 'bg-blue-50 text-blue-700'
    : 'bg-blue-500/15 text-blue-200';
  const inputBg = isLight
    ? 'bg-white border-black/15 text-zinc-900 placeholder-zinc-400'
    : 'bg-black/40 border-white/10 text-white placeholder-zinc-500';
  const labelText = isLight ? 'text-zinc-500' : 'text-zinc-400';
  const titleText = isLight ? 'text-zinc-900' : 'text-zinc-100';
  const mutedText = 'text-zinc-500';
  const divider = isLight ? 'border-black/[0.08]' : 'border-white/[0.07]';
  const pillIdle = isLight
    ? 'bg-black/[0.04] text-zinc-600 hover:bg-black/[0.08] border-black/[0.08]'
    : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.08] border-white/[0.08]';
  const pillActive = isLight
    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
    : 'bg-blue-500/20 text-blue-300 border-blue-500/40';

  const trackingLabel =
    settings.trackingMode === 'face'
      ? 'Face AR'
      : settings.trackingMode === 'surface'
        ? 'Surface AR'
        : settings.trackingMode === 'world'
          ? 'World AR'
          : 'Image Target';

  const trackingSub =
    settings.trackingMode === 'face'
      ? 'MindAR Face'
      : settings.trackingMode === 'surface'
        ? 'WebXR Hit-Test'
        : settings.trackingMode === 'world'
          ? 'WebXR 6DOF'
          : (settings.targetMode || 'single') === 'single'
            ? 'Single Target'
            : 'Multi-Target';

  const TrackingIcon =
    settings.trackingMode === 'face'
      ? Smile
      : settings.trackingMode === 'surface'
        ? Scan
        : settings.trackingMode === 'world'
          ? Compass
          : ImageIcon;

  const subPanelMeta: Record<Exclude<SceneSubPanel, null>, { title: string; subtitle: string; icon: React.ReactNode; width: number }> = {
    tracking: { title: 'AR Tracking', subtitle: 'Locked mode & anchors', icon: <TrackingIcon size={14} className="text-blue-400" />, width: 350 },
    background: { title: 'Background & Fog', subtitle: 'Sky dome & atmosphere', icon: <CloudFog size={14} className="text-sky-400" />, width: 340 },
    ground: { title: 'Ground & Grid', subtitle: 'Studio disc & shadows', icon: <Layers size={14} className="text-emerald-400" />, width: 340 },
    lighting: { title: 'Lighting & HDR', subtitle: 'Key, fill & reflections', icon: <Sun size={14} className="text-amber-400" />, width: 360 },
    camera: { title: 'Camera & Color', subtitle: 'Lens FOV & exposure', icon: <Camera size={14} className="text-violet-400" />, width: 330 },
  };

  const rows: Array<{
    id: Exclude<SceneSubPanel, null>;
    title: string;
    value: string;
    preview: React.ReactNode;
  }> = [
    {
      id: 'tracking',
      title: 'AR Tracking',
      value: trackingLabel,
      preview: (
        <div className={`w-6 h-6 rounded-md border ${cardBg} flex items-center justify-center shrink-0`}>
          <TrackingIcon size={12} className="text-blue-400" />
        </div>
      ),
    },
    {
      id: 'background',
      title: 'Background & Fog',
      value: bgMode === 'gradient' ? 'Gradient' : bgMode === 'solid' ? solidColor : 'HDRI',
      preview: (
        <div
          className="w-6 h-6 rounded-md border border-white/15 shrink-0"
          style={{
            background:
              bgMode === 'gradient'
                ? `linear-gradient(180deg, ${topColor} 0%, ${horizonColor} 100%)`
                : bgMode === 'solid'
                  ? solidColor
                  : 'radial-gradient(circle at 30% 30%, #93c5fd, #1e293b)',
          }}
        />
      ),
    },
    {
      id: 'ground',
      title: 'Ground & Grid',
      value:
        groundStyle === 'studio'
          ? 'Studio + Grid'
          : groundStyle === 'grid'
            ? 'Radial Grid'
            : groundStyle === 'matte'
              ? 'Matte Disc'
              : 'Hidden',
      preview: (
        <div className={`w-6 h-6 rounded-md border ${cardBg} flex items-center justify-center shrink-0`}>
          <Layers size={12} className="text-emerald-400" />
        </div>
      ),
    },
    {
      id: 'lighting',
      title: 'Lighting & HDR',
      value: `${lightingPreset[0].toUpperCase()}${lightingPreset.slice(1)} · ${Math.round(hdrIntensity * 100)}%`,
      preview: (
        <div className={`w-6 h-6 rounded-md border ${cardBg} flex items-center justify-center shrink-0`}>
          <Sun size={12} className="text-amber-400" />
        </div>
      ),
    },
    {
      id: 'camera',
      title: 'Camera & Color',
      value: `${Math.round(cameraFov)}° · ${exposure.toFixed(2)} EV`,
      preview: (
        <div className={`w-6 h-6 rounded-md border ${cardBg} flex items-center justify-center shrink-0`}>
          <Camera size={12} className="text-violet-400" />
        </div>
      ),
    },
  ];

  const activeMeta = subPanel ? subPanelMeta[subPanel] : null;

  return (
    <div className="p-3.5 flex flex-col gap-4">
      {/* Experience Name */}
      <div className="flex flex-col gap-1.5">
        <span className={`text-[10px] font-semibold uppercase tracking-wider ${labelText}`}>Scene Name</span>
        <input
          type="text"
          value={settings.projectName || 'My AR Experience'}
          onChange={(e) => updateSettings({ projectName: e.target.value })}
          className={`text-[11px] px-2.5 py-2 rounded-lg border font-medium outline-none focus:border-blue-500 transition-colors ${inputBg}`}
          placeholder="Name your experience..."
        />
      </div>

      {/* Unified Scene Summary Rows (always visible; clicking opens floating fly-out left of sidebar) */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className={`text-[10px] font-semibold uppercase tracking-wider ${labelText}`}>Environment</span>
          <span className={`text-[9px] flex items-center gap-1 ${mutedText}`}>
            <Sparkles size={10} />
            <span>Studio</span>
          </span>
        </div>

        <div className={`rounded-xl border overflow-hidden divide-y ${cardBg} ${divider}`}>
          {rows.map((row) => {
            const isActive = subPanel === row.id;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => setSubPanel(isActive ? null : row.id)}
                className={`w-full px-2.5 py-2.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                  isActive ? rowActive : rowHover
                }`}
              >
                {row.preview}
                <div className="flex-1 min-w-0">
                  <p className={`text-[11px] font-medium truncate ${isActive ? '' : titleText}`}>{row.title}</p>
                  <p className={`text-[10px] truncate tabular-nums ${isActive ? 'opacity-80' : mutedText}`}>{row.value}</p>
                </div>
                <ChevronRight size={13} className={isActive ? 'text-blue-400' : mutedText} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Subtle Quick Tip */}
      <div className={`rounded-lg border ${cardBg} p-2.5 flex items-start gap-2`}>
        <Lock size={11} className={`${mutedText} mt-0.5 shrink-0`} />
        <p className={`text-[10px] leading-relaxed ${mutedText}`}>
          Select any object in the hierarchy or double-click a sub-mesh in the viewport to edit its materials, transform, and AR behaviors.
        </p>
      </div>

      {/* Floating Fly-Out Popup Overlay left of Properties sidebar */}
      <FloatingInspectorFlyout
        open={Boolean(subPanel && activeMeta)}
        onClose={() => setSubPanel(null)}
        anchorEl={anchorEl}
        title={activeMeta?.title || ''}
        subtitle={activeMeta?.subtitle}
        icon={activeMeta?.icon}
        width={activeMeta?.width || 350}
        testId="inspector"
      >
        <div className="p-3.5 flex flex-col gap-3.5">
          {subPanel === 'tracking' && (
            <>
              <div className={`p-3 rounded-xl border ${cardBg} flex items-center justify-between gap-2`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-7 h-7 rounded-lg border ${cardBg} flex items-center justify-center shrink-0`}>
                    <TrackingIcon size={14} className="text-blue-400" />
                  </div>
                  <div className="min-w-0">
                    <p className={`text-[11px] font-semibold truncate ${titleText}`}>{trackingLabel}</p>
                    <p className={`text-[10px] truncate ${mutedText}`}>{trackingSub} · Locked</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => useEditorStore.getState().setIsTrackingModeModalOpen(true)}
                  className={`px-2 py-1 rounded-md border text-[10px] font-medium transition-colors cursor-pointer shrink-0 ${pillIdle}`}
                >
                  New Scene
                </button>
              </div>
              {trackingControls}
            </>
          )}

          {subPanel === 'background' && (
            <>
              <div className="flex flex-col gap-1.5">
                <span className={`text-[10px] font-semibold uppercase tracking-wider ${labelText}`}>Backdrop Mode</span>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { id: 'gradient', label: 'Gradient' },
                    { id: 'solid', label: 'Solid' },
                    { id: 'hdri', label: 'HDRI' },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updateSettings({ sceneBackgroundMode: m.id, hdrBackgroundEnabled: m.id === 'hdri' })}
                      className={`py-1.5 rounded-lg text-[10px] font-semibold border transition-all cursor-pointer ${
                        bgMode === m.id ? pillActive : pillIdle
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {bgMode === 'gradient' && (
                <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2.5`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-semibold ${titleText}`}>Sky Gradient</span>
                    <button
                      type="button"
                      onClick={() => updateSettings({ sceneBackgroundTopColor: undefined, sceneBackgroundHorizonColor: undefined })}
                      className={`text-[9px] flex items-center gap-1 cursor-pointer ${mutedText} hover:text-blue-400`}
                      title="Adapt automatically to Dark/Light theme"
                    >
                      <RotateCcw size={10} />
                      <span>Auto Theme</span>
                    </button>
                  </div>
                  <div className="h-7 rounded-lg border border-white/10" style={{ background: `linear-gradient(180deg, ${topColor} 0%, ${horizonColor} 100%)` }} />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className={`text-[9px] ${labelText}`}>Zenith</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={topColor}
                          onChange={(e) => updateSettings({ sceneBackgroundTopColor: e.target.value })}
                          className="w-6 h-6 rounded cursor-pointer border border-white/15 bg-transparent"
                        />
                        <input
                          type="text"
                          value={topColor}
                          onChange={(e) => updateSettings({ sceneBackgroundTopColor: e.target.value })}
                          className={`text-[10px] font-mono px-1.5 py-1 rounded border w-full outline-none ${inputBg}`}
                        />
                      </div>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className={`text-[9px] ${labelText}`}>Horizon</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={horizonColor}
                          onChange={(e) => updateSettings({ sceneBackgroundHorizonColor: e.target.value })}
                          className="w-6 h-6 rounded cursor-pointer border border-white/15 bg-transparent"
                        />
                        <input
                          type="text"
                          value={horizonColor}
                          onChange={(e) => updateSettings({ sceneBackgroundHorizonColor: e.target.value })}
                          className={`text-[10px] font-mono px-1.5 py-1 rounded border w-full outline-none ${inputBg}`}
                        />
                      </div>
                    </label>
                  </div>
                </div>
              )}

              {bgMode === 'solid' && (
                <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-semibold ${titleText}`}>Background Color</span>
                    <button
                      type="button"
                      onClick={() => updateSettings({ sceneBackgroundColor: undefined })}
                      className={`text-[9px] flex items-center gap-1 cursor-pointer ${mutedText} hover:text-blue-400`}
                    >
                      <RotateCcw size={10} />
                      <span>Auto</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={solidColor}
                      onChange={(e) => updateSettings({ sceneBackgroundColor: e.target.value })}
                      className="w-7 h-7 rounded cursor-pointer border border-white/15 bg-transparent"
                    />
                    <input
                      type="text"
                      value={solidColor}
                      onChange={(e) => updateSettings({ sceneBackgroundColor: e.target.value })}
                      className={`text-[10px] font-mono px-2 py-1.5 rounded border flex-1 outline-none ${inputBg}`}
                    />
                  </div>
                </div>
              )}

              {bgMode === 'hdri' && (
                <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2`}>
                  <span className={`text-[10px] font-medium ${labelText}`}>
                    Using active HDR environment skybox as background. Adjust preset and intensity in Lighting &amp; HDR.
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubPanel('lighting')}
                    className={`py-1.5 px-2.5 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer ${pillActive}`}
                  >
                    Open Lighting &amp; HDR
                  </button>
                </div>
              )}

              {/* Atmospheric Fog */}
              <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2.5`}>
                <div className="flex items-center justify-between">
                  <span className={`text-[10px] font-semibold ${titleText}`}>Atmospheric Fog</span>
                  <input
                    type="checkbox"
                    checked={fogEnabled}
                    onChange={(e) => updateSettings({ sceneFogEnabled: e.target.checked })}
                    className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
                  />
                </div>
                {fogEnabled && (
                  <>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={fogColor}
                        onChange={(e) => updateSettings({ sceneFogColor: e.target.value })}
                        className="w-6 h-6 rounded cursor-pointer border border-white/15 bg-transparent"
                      />
                      <input
                        type="text"
                        value={fogColor}
                        onChange={(e) => updateSettings({ sceneFogColor: e.target.value })}
                        className={`text-[10px] font-mono px-2 py-1 rounded border flex-1 outline-none ${inputBg}`}
                      />
                      <button
                        type="button"
                        onClick={() => updateSettings({ sceneFogColor: undefined })}
                        className={`text-[9px] px-1.5 py-1 rounded border cursor-pointer ${pillIdle}`}
                      >
                        Sync
                      </button>
                    </div>
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[10px]">
                        <span className={labelText}>Fog Density</span>
                        <span className="font-mono tabular-nums text-blue-400">{fogDensity.toFixed(3)}</span>
                      </div>
                      <input
                        type="range"
                        min="0.002"
                        max="0.06"
                        step="0.001"
                        value={fogDensity}
                        onChange={(e) => updateSettings({ sceneFogDensity: parseFloat(e.target.value) })}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {subPanel === 'ground' && (
            <>
              <div className="flex flex-col gap-1.5">
                <span className={`text-[10px] font-semibold uppercase tracking-wider ${labelText}`}>Ground Style</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { id: 'studio', label: 'Studio + Grid' },
                    { id: 'grid', label: 'Radial Grid' },
                    { id: 'matte', label: 'Matte Disc' },
                    { id: 'none', label: 'None' },
                  ] as const).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => updateSettings({ sceneGroundStyle: g.id })}
                      className={`py-1.5 px-2 rounded-lg text-[10px] font-semibold border transition-all cursor-pointer ${
                        groundStyle === g.id ? pillActive : pillIdle
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              {(groundStyle === 'studio' || groundStyle === 'matte') && (
                <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-semibold ${titleText}`}>Floor Surface Tint</span>
                    <button
                      type="button"
                      onClick={() => updateSettings({ sceneGroundColor: undefined })}
                      className={`text-[9px] flex items-center gap-1 cursor-pointer ${mutedText} hover:text-blue-400`}
                    >
                      <RotateCcw size={10} />
                      <span>Auto</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={groundColor}
                      onChange={(e) => updateSettings({ sceneGroundColor: e.target.value })}
                      className="w-6 h-6 rounded cursor-pointer border border-white/15 bg-transparent"
                    />
                    <input
                      type="text"
                      value={groundColor}
                      onChange={(e) => updateSettings({ sceneGroundColor: e.target.value })}
                      className={`text-[10px] font-mono px-2 py-1 rounded border flex-1 outline-none ${inputBg}`}
                    />
                  </div>
                </div>
              )}

              {(groundStyle === 'studio' || groundStyle === 'grid') && (
                <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2.5`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-semibold ${titleText}`}>Architectural Grid</span>
                    <input
                      type="checkbox"
                      checked={gridVisible}
                      onChange={(e) => updateSettings({ sceneGridVisible: e.target.checked })}
                      className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
                    />
                  </div>
                  {gridVisible && (
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[10px]">
                        <span className={labelText}>Grid Opacity</span>
                        <span className="font-mono tabular-nums text-blue-400">{Math.round(gridOpacity * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0.1"
                        max="1.5"
                        step="0.05"
                        value={gridOpacity}
                        onChange={(e) => updateSettings({ sceneGridOpacity: parseFloat(e.target.value) })}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2.5`}>
                <div className="flex items-center justify-between">
                  <span className={`text-[10px] font-semibold ${titleText}`}>Soft Contact Shadows</span>
                  <input
                    type="checkbox"
                    checked={contactShadowsEnabled}
                    onChange={(e) => updateSettings({ sceneContactShadowsEnabled: e.target.checked })}
                    className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
                  />
                </div>
                {contactShadowsEnabled && (
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px]">
                      <span className={labelText}>Shadow Opacity</span>
                      <span className="font-mono tabular-nums text-blue-400">{Math.round(contactShadowsOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.05"
                      max="1.0"
                      step="0.05"
                      value={contactShadowsOpacity}
                      onChange={(e) => updateSettings({ sceneContactShadowsOpacity: parseFloat(e.target.value) })}
                      className="accent-blue-500 w-full h-1 cursor-pointer"
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {subPanel === 'lighting' && (
            <>
              <div className="flex flex-col gap-1.5">
                <span className={`text-[10px] font-semibold uppercase tracking-wider ${labelText}`}>Lighting Preset</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { id: 'studio', label: 'Studio' },
                    { id: 'daylight', label: 'Daylight' },
                    { id: 'sunset', label: 'Sunset' },
                    { id: 'soft', label: 'Soft Diffused' },
                  ] as const).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => updateSettings({
                        lightingPreset: p.id,
                        ambientIntensity: undefined,
                        ambientColor: undefined,
                        directionalIntensity: undefined,
                        directionalColor: undefined,
                      })}
                      className={`py-1.5 px-2 rounded-lg text-[10px] font-semibold border transition-all cursor-pointer ${
                        lightingPreset === p.id ? pillActive : pillIdle
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2.5`}>
                <div className="flex items-center justify-between">
                  <span className={`text-[10px] font-semibold ${titleText}`}>HDR Environment</span>
                  <input
                    type="checkbox"
                    checked={hdrEnabled}
                    onChange={(e) => updateSettings({ hdrEnvironmentEnabled: e.target.checked })}
                    className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
                  />
                </div>
                {hdrEnabled && (
                  <>
                    <select
                      value={hdrPreset}
                      onChange={(e) => updateSettings({ hdrPreset: e.target.value as ProjectSettings['hdrPreset'] })}
                      className={`text-[11px] px-2 py-1.5 rounded-lg border outline-none ${inputBg}`}
                    >
                      {HDR_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>{preset.label}</option>
                      ))}
                    </select>
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[10px]">
                        <span className={labelText}>HDR Intensity</span>
                        <span className="font-mono tabular-nums text-blue-400">{hdrIntensity.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min="0.0"
                        max="2.5"
                        step="0.05"
                        value={hdrIntensity}
                        onChange={(e) => updateSettings({ hdrEnvironmentIntensity: parseFloat(e.target.value) })}
                        className="accent-blue-500 w-full h-1 cursor-pointer"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2.5`}>
                <span className={`text-[10px] font-semibold ${titleText}`}>Ambient Light</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={settings.ambientColor || '#ffffff'}
                    onChange={(e) => updateSettings({ ambientColor: e.target.value })}
                    className="w-6 h-6 rounded cursor-pointer border border-white/15 bg-transparent"
                  />
                  <input
                    type="range"
                    min="0.0"
                    max="2.0"
                    step="0.05"
                    value={settings.ambientIntensity ?? 0.55}
                    onChange={(e) => updateSettings({ ambientIntensity: parseFloat(e.target.value) })}
                    className="accent-amber-400 flex-1 h-1 cursor-pointer"
                  />
                  <span className="text-[10px] font-mono tabular-nums text-amber-400 w-8 text-right">
                    {(settings.ambientIntensity ?? 0.55).toFixed(2)}
                  </span>
                </div>
              </div>

              <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2.5`}>
                <span className={`text-[10px] font-semibold ${titleText}`}>Key Directional Light</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={settings.directionalColor || '#ffffff'}
                    onChange={(e) => updateSettings({ directionalColor: e.target.value })}
                    className="w-6 h-6 rounded cursor-pointer border border-white/15 bg-transparent"
                  />
                  <input
                    type="range"
                    min="0.0"
                    max="4.0"
                    step="0.05"
                    value={settings.directionalIntensity ?? 1.35}
                    onChange={(e) => updateSettings({ directionalIntensity: parseFloat(e.target.value) })}
                    className="accent-blue-500 flex-1 h-1 cursor-pointer"
                  />
                  <span className="text-[10px] font-mono tabular-nums text-blue-400 w-8 text-right">
                    {(settings.directionalIntensity ?? 1.35).toFixed(2)}
                  </span>
                </div>
                <div className={`flex items-center justify-between pt-2 border-t ${divider}`}>
                  <span className={`text-[10px] ${labelText}`}>Real-Time Cast Shadows</span>
                  <input
                    type="checkbox"
                    checked={settings.shadowsEnabled ?? true}
                    onChange={(e) => updateSettings({ shadowsEnabled: e.target.checked })}
                    className="accent-blue-500 cursor-pointer w-3.5 h-3.5"
                  />
                </div>
              </div>
            </>
          )}

          {subPanel === 'camera' && (
            <>
              <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2.5`}>
                <div className="flex items-center justify-between text-[10px]">
                  <span className={`font-semibold ${titleText}`}>Lens Field of View (FOV)</span>
                  <span className="font-mono tabular-nums text-blue-400">{Math.round(cameraFov)}°</span>
                </div>
                <input
                  type="range"
                  min="25"
                  max="85"
                  step="1"
                  value={cameraFov}
                  onChange={(e) => updateSettings({ sceneCameraFov: parseFloat(e.target.value) })}
                  className="accent-blue-500 w-full h-1 cursor-pointer"
                />
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { fov: 35, label: '35° Tele' },
                    { fov: 50, label: '50° Std' },
                    { fov: 68, label: '68° Wide' },
                  ].map((p) => (
                    <button
                      key={p.fov}
                      type="button"
                      onClick={() => updateSettings({ sceneCameraFov: p.fov })}
                      className={`py-1 rounded-md text-[10px] font-medium border cursor-pointer ${
                        Math.round(cameraFov) === p.fov ? pillActive : pillIdle
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`p-3 rounded-xl border ${cardBg} flex flex-col gap-2.5`}>
                <div className="flex items-center justify-between text-[10px]">
                  <span className={`font-semibold ${titleText}`}>Tone Mapping Exposure</span>
                  <span className="font-mono tabular-nums text-blue-400">{exposure.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="2.0"
                  step="0.05"
                  value={exposure}
                  onChange={(e) => updateSettings({ sceneExposure: parseFloat(e.target.value) })}
                  className="accent-blue-500 w-full h-1 cursor-pointer"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => updateSettings({ sceneCameraFov: 50, sceneExposure: 1.05 })}
                    className={`text-[10px] flex items-center gap-1 px-2 py-1 rounded-md border cursor-pointer ${pillIdle}`}
                  >
                    <RotateCcw size={10} />
                    <span>Reset Camera</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </FloatingInspectorFlyout>
    </div>
  );
}
