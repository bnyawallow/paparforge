import React, { useState } from 'react';
import {
  Scan,
  Grid,
  ArrowDownToLine,
  Ruler,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Compass,
  Layers,
  Smartphone,
  UserCheck,
  Plus,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { playCachedAudio } from '../../lib/audioManager';
import { ScaleReferenceCue } from '../../types';

export function SurfaceExperienceHUD() {
  const {
    settings,
    updateSettings,
    objects,
    selectedObjectId,
    selectedObjectIds,
    updateObject,
    snapSelectedToGround,
    surfaceDimensionOverlayEnabled,
    toggleSurfaceDimensionOverlay,
    setPreviewMode,
    openAssetBrowser,
    addToast,
  } = useEditorStore();

  const [isOpenMenu, setIsOpenMenu] = useState<'grid' | 'elevation' | 'scaleCue' | null>(null);

  const targetObj = Object.values(objects).find((o) => o.type === 'imageTarget');
  const mode = settings.trackingMode || targetObj?.properties?.targetType || 'image';
  const isSpatialMode = mode === 'surface' || mode === 'world';

  if (!isSpatialMode) return null;

  const isWorld = mode === 'world';
  const currentOrientation = targetObj?.properties?.surfaceOrientation || settings.surfaceOrientation || 'horizontal';
  const currentGridSize = targetObj?.properties?.surfaceGridSize || settings.surfaceGridSize || (isWorld ? 3 : 2);
  const currentShowGrid = targetObj?.properties?.showGrid ?? settings.surfaceShowGrid ?? true;
  const currentReticleStyle = targetObj?.properties?.reticleStyle || settings.surfaceReticleStyle || 'modern_ring';
  const currentScaleCue: ScaleReferenceCue = settings.editorScaleCue || 'none';

  const selectedCount = selectedObjectIds.length > 0 ? selectedObjectIds.length : selectedObjectId ? 1 : 0;

  const handleOrientationToggle = (newOrientation: 'horizontal' | 'vertical') => {
    updateSettings({ surfaceOrientation: newOrientation });
    if (targetObj) {
      updateObject(targetObj.id, {
        properties: {
          ...targetObj.properties,
          surfaceOrientation: newOrientation,
        },
      });
    }
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(`Placement plane: ${newOrientation === 'horizontal' ? 'Horizontal Floor' : 'Vertical Wall'}`);
  };

  const handleDropToSurface = () => {
    if (selectedCount === 0) {
      addToast('Select an object first to snap it flush to the floor plane (Z = 0)');
      return;
    }
    snapSelectedToGround();
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
  };

  const handleElevationPreset = (elevationCm: number) => {
    const targetIds = selectedObjectIds.length > 0 ? selectedObjectIds : selectedObjectId ? [selectedObjectId] : [];
    if (targetIds.length === 0) {
      addToast('Select an object to set its elevation');
      return;
    }

    const elevationM = elevationCm / 100;
    targetIds.forEach((id) => {
      const obj = objects[id];
      if (obj && !obj.locked && obj.type !== 'imageTarget') {
        updateObject(id, {
          position: [obj.position[0], obj.position[1], parseFloat(elevationM.toFixed(3))],
        });
      }
    });

    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(`Elevated ${targetIds.length} object(s) to ${elevationCm} cm`);
    setIsOpenMenu(null);
  };

  const handleScaleCueSelect = (cue: ScaleReferenceCue) => {
    updateSettings({ editorScaleCue: cue });
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    setIsOpenMenu(null);
  };

  const scaleCueLabels: Record<ScaleReferenceCue, string> = {
    none: 'Scale Cue',
    person: '1.75m Person',
    desk: '0.75m Desk',
    tabletop: '0.45m Table',
  };

  return (
    <div className="absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto select-none max-w-full px-2">
      <div className="bg-[#121218]/92 backdrop-blur-xl border border-white/10 rounded-xl p-1 shadow-2xl flex items-center gap-1 text-white">
        {/* Floor vs Wall Orientation */}
        <div className="flex items-center bg-[#1A1A24] rounded-lg p-0.5 border border-white/5">
          <button
            onClick={() => handleOrientationToggle('horizontal')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              currentOrientation === 'horizontal'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
            title="Horizontal Surface Plane (Floor, Table, Desk)"
          >
            <Scan size={13} className={currentOrientation === 'horizontal' ? 'text-emerald-400' : ''} />
            <span className="hidden sm:inline">Floor</span>
          </button>

          <button
            onClick={() => handleOrientationToggle('vertical')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              currentOrientation === 'vertical'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
            title="Vertical Surface Plane (Wall, Poster, Door)"
          >
            <Compass size={13} className={currentOrientation === 'vertical' ? 'text-cyan-400' : ''} />
            <span className="hidden sm:inline">Wall</span>
          </button>
        </div>

        <div className="w-px h-5 bg-white/10 mx-0.5" />

        {/* Drop to Floor */}
        <button
          onClick={handleDropToSurface}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border ${
            selectedCount > 0
              ? 'bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border-blue-500/40'
              : 'bg-white/5 text-gray-400 border-transparent hover:bg-white/10'
          }`}
          title="Drop selected object flush to floor plane (Z = 0)"
        >
          <ArrowDownToLine size={13} className={selectedCount > 0 ? 'text-blue-400' : ''} />
          <span className="hidden md:inline">Drop to Floor</span>
          <span className="md:hidden">Drop</span>
        </button>

        {/* Scale Reference Cue Popover */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'scaleCue' ? null : 'scaleCue')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border ${
              currentScaleCue !== 'none' || isOpenMenu === 'scaleCue'
                ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                : 'bg-white/5 text-gray-400 border-transparent hover:bg-white/10 hover:text-white'
            }`}
            title="Toggle Human / Furniture Scale Reference Silhouette"
          >
            <UserCheck size={13} className={currentScaleCue !== 'none' ? 'text-blue-400' : ''} />
            <span className="hidden lg:inline font-mono tabular-nums text-[11px]">{scaleCueLabels[currentScaleCue]}</span>
            <ChevronDown size={11} className="text-gray-400" />
          </button>

          {isOpenMenu === 'scaleCue' && (
            <div className="absolute top-full mt-2 left-0 w-56 bg-[#14141C] border border-white/15 rounded-xl p-2 shadow-2xl z-50 flex flex-col gap-1">
              <span className="text-[10px] text-gray-400 uppercase font-mono tracking-wider px-2 py-1 border-b border-white/10">
                Real-World Scale Cue
              </span>
              {[
                { id: 'none' as ScaleReferenceCue, label: 'None', sub: 'Clean stage' },
                { id: 'person' as ScaleReferenceCue, label: 'Standing Person', sub: '1.75 m height reference' },
                { id: 'desk' as ScaleReferenceCue, label: 'Studio Desk', sub: '1.40 × 0.70 × 0.75 m' },
                { id: 'tabletop' as ScaleReferenceCue, label: 'Coffee Table', sub: '0.85 × 0.85 × 0.45 m' },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleScaleCueSelect(item.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-left transition-all flex items-center justify-between ${
                    currentScaleCue === item.id
                      ? 'bg-blue-600/25 text-blue-200 border border-blue-500/40'
                      : 'hover:bg-white/5 text-gray-300'
                  }`}
                >
                  <div>
                    <div className="text-xs font-medium">{item.label}</div>
                    <div className="text-[10px] font-mono tabular-nums text-gray-400">{item.sub}</div>
                  </div>
                  {currentScaleCue === item.id && <Check size={12} className="text-blue-400" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Metric Dimensions Overlay */}
        <button
          onClick={() => {
            toggleSurfaceDimensionOverlay();
            playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border ${
            surfaceDimensionOverlayEnabled
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              : 'bg-white/5 text-gray-400 border-transparent hover:bg-white/10 hover:text-white'
          }`}
          title="Toggle 3D Metric Dimensions"
        >
          <Ruler size={13} className={surfaceDimensionOverlayEnabled ? 'text-amber-400' : ''} />
          <span className="hidden xl:inline">Metrics</span>
        </button>

        {/* Grid & Reticle Settings */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'grid' ? null : 'grid')}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-all border ${
              isOpenMenu === 'grid' || currentShowGrid
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                : 'bg-white/5 text-gray-400 border-transparent hover:bg-white/10'
            }`}
            title="Configure Metric Grid & Reticle"
          >
            <Grid size={13} className="text-emerald-400" />
            <span className="font-mono tabular-nums text-[11px] hidden sm:inline">{currentGridSize.toFixed(1)}m</span>
            <ChevronDown size={11} className="text-gray-400" />
          </button>

          {isOpenMenu === 'grid' && (
            <div className="absolute top-full mt-2 left-0 w-64 bg-[#14141C] border border-white/15 rounded-xl p-3 shadow-2xl z-50 flex flex-col gap-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Grid size={13} className="text-emerald-400" />
                  Stage Grid & Reticle
                </span>
                <button
                  onClick={() => {
                    const newVal = !currentShowGrid;
                    updateSettings({ surfaceShowGrid: newVal });
                    if (targetObj) updateObject(targetObj.id, { properties: { ...targetObj.properties, showGrid: newVal } });
                  }}
                  className={`p-1 rounded-md text-xs transition-colors ${currentShowGrid ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-gray-400'}`}
                  title="Toggle Grid Visibility"
                >
                  {currentShowGrid ? <Eye size={12} /> : <EyeOff size={12} />}
                </button>
              </div>

              <div>
                <span className="text-[10px] text-gray-400 uppercase font-mono tracking-wider block mb-1.5">Grid Span</span>
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 5].map((size) => (
                    <button
                      key={size}
                      onClick={() => {
                        updateSettings({ surfaceGridSize: size });
                        if (targetObj) updateObject(targetObj.id, { properties: { ...targetObj.properties, surfaceGridSize: size } });
                        playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
                      }}
                      className={`py-1 rounded-md text-xs font-mono tabular-nums font-semibold transition-all ${
                        currentGridSize === size
                          ? 'bg-emerald-500 text-black'
                          : 'bg-white/5 hover:bg-white/10 text-gray-300'
                      }`}
                    >
                      {size}m
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] text-gray-400 uppercase font-mono tracking-wider block mb-1.5">Reticle Style</span>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {[
                    { id: 'modern_ring', label: 'Concentric Ring' },
                    { id: 'cyber_brackets', label: 'Corner Brackets' },
                    { id: 'minimal_dot', label: 'Minimal Dot' },
                    { id: 'crosshair', label: 'Crosshair' },
                  ].map((style) => (
                    <button
                      key={style.id}
                      onClick={() => {
                        updateSettings({ surfaceReticleStyle: style.id as any });
                        if (targetObj) updateObject(targetObj.id, { properties: { ...targetObj.properties, reticleStyle: style.id } });
                        playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
                      }}
                      className={`px-2 py-1.5 rounded-md text-left text-[11px] font-medium transition-all flex items-center justify-between ${
                        currentReticleStyle === style.id
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-white/5 hover:bg-white/10 text-gray-400'
                      }`}
                    >
                      <span>{style.label}</span>
                      {currentReticleStyle === style.id && <Check size={11} className="text-emerald-400" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Elevation Presets */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'elevation' ? null : 'elevation')}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-all border ${
              isOpenMenu === 'elevation'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                : 'bg-white/5 text-gray-400 border-transparent hover:bg-white/10'
            }`}
            title="Elevation Presets"
          >
            <Layers size={13} className="text-purple-400" />
            <span className="hidden xl:inline">Elevation</span>
            <ChevronDown size={11} className="text-gray-400" />
          </button>

          {isOpenMenu === 'elevation' && (
            <div className="absolute top-full mt-2 left-0 w-52 bg-[#14141C] border border-white/15 rounded-xl p-2 shadow-2xl z-50 flex flex-col gap-1">
              <span className="text-[10px] text-gray-400 uppercase font-mono tracking-wider px-2 py-1 border-b border-white/10">
                Height Presets
              </span>
              {[
                { cm: 0, label: 'Floor Level (0 cm)', desc: 'Ground plane' },
                { cm: 45, label: 'Coffee Table (45 cm)', desc: 'Low tabletop' },
                { cm: 75, label: 'Studio Desk (75 cm)', desc: 'Workstation' },
                { cm: 120, label: 'Plinth (1.2 m)', desc: 'Gallery display' },
                { cm: 160, label: 'Eye Level (1.6 m)', desc: 'Floating showcase' },
              ].map((item) => (
                <button
                  key={item.cm}
                  onClick={() => handleElevationPreset(item.cm)}
                  className="px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 text-gray-300 hover:text-white transition-all flex flex-col"
                >
                  <span className="text-xs font-medium">{item.label}</span>
                  <span className="text-[10px] text-gray-500">{item.desc}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="w-px h-5 bg-white/10 mx-0.5" />

        {/* Place Asset in Space */}
        <button
          onClick={() => openAssetBrowser('models')}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-all"
          title="Pick an asset to place onto floor or wall"
        >
          <Plus size={13} className="text-cyan-400" />
          <span className="hidden md:inline">Place Asset</span>
        </button>

        {/* Live AR Preview */}
        <button
          onClick={() => {
            setPreviewMode(true);
            playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-all shadow-md"
          title={isWorld ? 'Test World AR Placement' : 'Test Surface Placement'}
        >
          <Smartphone size={13} />
          <span className="hidden sm:inline">{isWorld ? 'Test World' : 'Test Surface'}</span>
        </button>
      </div>
    </div>
  );
}
