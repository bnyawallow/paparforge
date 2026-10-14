import React, { useState } from 'react';
import { 
  Scan, 
  Grid, 
  ArrowDownToLine, 
  Ruler, 
  Sun, 
  Sliders, 
  Eye, 
  EyeOff, 
  Sparkles, 
  Check, 
  ChevronDown, 
  Maximize2,
  Compass,
  Layers,
  Smartphone
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { playCachedAudio } from '../../lib/audioManager';

export function SurfaceExperienceHUD() {
  const {
    settings,
    updateSettings,
    objects,
    selectedObjectId,
    selectedObjectIds,
    updateObject,
    snapSelectedToGround,
    surfaceSnapEnabled,
    toggleSurfaceSnap,
    surfaceDimensionOverlayEnabled,
    toggleSurfaceDimensionOverlay,
    setPreviewMode,
    openQRCodeModal,
    addToast
  } = useEditorStore();

  const [isOpenMenu, setIsOpenMenu] = useState<'grid' | 'lighting' | 'elevation' | null>(null);

  // Check if current project or selected object is configured for surface tracking
  const targetObj = Object.values(objects).find(o => o.type === 'imageTarget');
  const isSurfaceMode = settings.trackingMode === 'surface' || targetObj?.properties?.targetType === 'surface';

  // Even if not strictly surface mode, we allow users to access the surface workspace tools
  const currentOrientation = targetObj?.properties?.surfaceOrientation || settings.surfaceOrientation || 'horizontal';
  const currentGridSize = targetObj?.properties?.surfaceGridSize || settings.surfaceGridSize || 2;
  const currentShowGrid = targetObj?.properties?.showGrid ?? settings.surfaceShowGrid ?? true;
  const currentReticleStyle = targetObj?.properties?.reticleStyle || settings.surfaceReticleStyle || 'modern_ring';
  const currentShadowIntensity = settings.shadowIntensity ?? 0.6;
  const currentLighting = settings.lightingPreset || 'studio';

  const selectedCount = selectedObjectIds.length > 0 ? selectedObjectIds.length : (selectedObjectId ? 1 : 0);

  const handleOrientationToggle = (newOrientation: 'horizontal' | 'vertical') => {
    updateSettings({ surfaceOrientation: newOrientation });
    if (targetObj) {
      updateObject(targetObj.id, {
        properties: {
          ...targetObj.properties,
          surfaceOrientation: newOrientation
        }
      });
    }
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(`Surface orientation set to ${newOrientation === 'horizontal' ? 'Horizontal (Floor/Desk)' : 'Vertical (Wall)'}`);
  };

  const handleDropToSurface = () => {
    if (selectedCount === 0) {
      addToast('Select an object first to drop it flush to the surface plane (Z=0)');
      return;
    }
    snapSelectedToGround();
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
  };

  const handleElevationPreset = (elevationCm: number) => {
    const targetIds = selectedObjectIds.length > 0 ? selectedObjectIds : (selectedObjectId ? [selectedObjectId] : []);
    if (targetIds.length === 0) {
      addToast('Select an object to set its elevation');
      return;
    }

    const elevationM = elevationCm / 100;
    targetIds.forEach(id => {
      const obj = objects[id];
      if (obj && !obj.locked && obj.type !== 'imageTarget') {
        updateObject(id, {
          position: [obj.position[0], obj.position[1], parseFloat(elevationM.toFixed(3))]
        });
      }
    });

    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(`Elevated ${targetIds.length} object(s) to ${elevationCm} cm (${elevationCm === 0 ? 'Floor level' : elevationCm === 45 ? 'Coffee table' : elevationCm === 75 ? 'Desk height' : 'Eye level'})`);
    setIsOpenMenu(null);
  };

  return (
    <div className="absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto select-none max-w-full px-2">
      <div className="bg-[#121218]/90 backdrop-blur-xl border border-white/10 rounded-2xl p-1.5 shadow-2xl flex items-center gap-1 sm:gap-1.5 text-white">
        
        {/* Surface Badge & Orientation Toggle */}
        <div className="flex items-center bg-[#1A1A24] rounded-xl p-0.5 border border-white/5">
          <button
            onClick={() => handleOrientationToggle('horizontal')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              currentOrientation === 'horizontal'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
            title="Horizontal Surface Plane (Floor, Table, Desk)"
          >
            <Scan size={13} className={currentOrientation === 'horizontal' ? 'text-emerald-400' : ''} />
            <span className="hidden sm:inline">Floor</span>
          </button>

          <button
            onClick={() => handleOrientationToggle('vertical')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              currentOrientation === 'vertical'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
            title="Vertical Surface Plane (Wall, Poster, Door)"
          >
            <Compass size={13} className={currentOrientation === 'vertical' ? 'text-emerald-400' : ''} />
            <span className="hidden sm:inline">Wall</span>
          </button>
        </div>

        {/* Divider */}
        <div className="w-px h-5 bg-white/10 mx-0.5" />

        {/* Drop to Surface (Snap Z=0) */}
        <button
          onClick={handleDropToSurface}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
            selectedCount > 0
              ? 'bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border-blue-500/40 active:scale-95'
              : 'bg-white/5 text-gray-400 border-transparent hover:bg-white/10'
          }`}
          title="Drop selected object flush to the surface plane (Z=0)"
        >
          <ArrowDownToLine size={13} className={selectedCount > 0 ? 'text-blue-400' : ''} />
          <span className="hidden md:inline">Drop to Surface</span>
          <span className="md:hidden">Drop</span>
        </button>

        {/* Real-World 3D Dimensions Overlay Toggle */}
        <button
          onClick={() => {
            toggleSurfaceDimensionOverlay();
            playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
            addToast(`Surface metric dimensions ${!surfaceDimensionOverlayEnabled ? 'enabled' : 'disabled'}`);
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
            surfaceDimensionOverlayEnabled
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
              : 'bg-white/5 text-gray-400 border-transparent hover:bg-white/10 hover:text-white'
          }`}
          title="Toggle 3D Metric Bounding Dimensions on Surface"
        >
          <Ruler size={13} className={surfaceDimensionOverlayEnabled ? 'text-amber-400' : ''} />
          <span className="hidden lg:inline">Dimensions</span>
        </button>

        {/* Surface Grid & Reticle Settings Popover Toggle */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'grid' ? null : 'grid')}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
              isOpenMenu === 'grid' || currentShowGrid
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                : 'bg-white/5 text-gray-400 border-transparent hover:bg-white/10'
            }`}
            title="Configure Surface Metric Grid & Reticle"
          >
            <Grid size={13} className="text-emerald-400" />
            <span className="font-mono text-[11px] hidden sm:inline">{currentGridSize.toFixed(1)}m</span>
            <ChevronDown size={11} className="text-gray-400" />
          </button>

          {isOpenMenu === 'grid' && (
            <div className="absolute top-full mt-2 left-0 w-64 bg-[#14141C] border border-white/15 rounded-2xl p-3 shadow-2xl backdrop-blur-xl z-50 animate-in fade-in zoom-in-95 duration-100 flex flex-col gap-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Grid size={13} className="text-emerald-400" />
                  Surface Grid & Reticle
                </span>
                <button
                  onClick={() => {
                    const newVal = !currentShowGrid;
                    updateSettings({ surfaceShowGrid: newVal });
                    if (targetObj) updateObject(targetObj.id, { properties: { ...targetObj.properties, showGrid: newVal } });
                  }}
                  className={`p-1 rounded-lg text-xs transition-colors ${currentShowGrid ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-gray-400'}`}
                  title="Toggle Grid Visibility"
                >
                  {currentShowGrid ? <Eye size={12} /> : <EyeOff size={12} />}
                </button>
              </div>

              {/* Grid Size Presets */}
              <div>
                <span className="text-[10px] text-gray-400 uppercase font-mono tracking-wider block mb-1.5">Grid Span</span>
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 5].map(size => (
                    <button
                      key={size}
                      onClick={() => {
                        updateSettings({ surfaceGridSize: size });
                        if (targetObj) updateObject(targetObj.id, { properties: { ...targetObj.properties, surfaceGridSize: size } });
                        playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
                      }}
                      className={`py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                        currentGridSize === size
                          ? 'bg-emerald-500 text-black font-extrabold shadow'
                          : 'bg-white/5 hover:bg-white/10 text-gray-300'
                      }`}
                    >
                      {size}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Reticle Style Presets */}
              <div>
                <span className="text-[10px] text-gray-400 uppercase font-mono tracking-wider block mb-1.5">Reticle Style</span>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {[
                    { id: 'modern_ring', label: 'Concentric Ring' },
                    { id: 'cyber_brackets', label: 'Cyber Brackets' },
                    { id: 'minimal_dot', label: 'Minimal Dot' },
                    { id: 'crosshair', label: 'Ruler Crosshair' }
                  ].map(style => (
                    <button
                      key={style.id}
                      onClick={() => {
                        updateSettings({ surfaceReticleStyle: style.id as any });
                        if (targetObj) updateObject(targetObj.id, { properties: { ...targetObj.properties, reticleStyle: style.id } });
                        playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
                      }}
                      className={`px-2 py-1.5 rounded-lg text-left text-[11px] font-medium transition-all flex items-center justify-between ${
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

        {/* Elevation Presets Popover */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'elevation' ? null : 'elevation')}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
              isOpenMenu === 'elevation'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                : 'bg-white/5 text-gray-400 border-transparent hover:bg-white/10'
            }`}
            title="Surface Elevation Presets (Floor, Table, Desk, Eye Level)"
          >
            <Layers size={13} className="text-purple-400" />
            <span className="hidden xl:inline">Elevation</span>
            <ChevronDown size={11} className="text-gray-400" />
          </button>

          {isOpenMenu === 'elevation' && (
            <div className="absolute top-full mt-2 left-0 w-52 bg-[#14141C] border border-white/15 rounded-2xl p-2.5 shadow-2xl backdrop-blur-xl z-50 animate-in fade-in zoom-in-95 duration-100 flex flex-col gap-1.5">
              <span className="text-[10px] text-gray-400 uppercase font-mono tracking-wider px-2 py-1 border-b border-white/10">
                Height Presets
              </span>
              {[
                { cm: 0, label: 'Floor Level (0 cm)', desc: 'Ground plane' },
                { cm: 45, label: 'Coffee Table (45 cm)', desc: 'Low furniture' },
                { cm: 75, label: 'Dining Desk (75 cm)', desc: 'Tabletop' },
                { cm: 120, label: 'Display Plinth (1.2 m)', desc: 'Gallery pedestal' },
                { cm: 160, label: 'Eye Level (1.6 m)', desc: 'Floating showcase' }
              ].map(item => (
                <button
                  key={item.cm}
                  onClick={() => handleElevationPreset(item.cm)}
                  className="px-2.5 py-1.5 rounded-xl text-left hover:bg-white/10 text-gray-300 hover:text-white transition-all flex flex-col group"
                >
                  <span className="text-xs font-semibold group-hover:text-purple-300">{item.label}</span>
                  <span className="text-[9px] text-gray-500">{item.desc}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Divider */}
        <div className="w-px h-5 bg-white/10 mx-0.5" />

        {/* Live Preview Button */}
        <button
          onClick={() => {
            setPreviewMode(true);
            playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-md active:scale-95 cursor-pointer"
          title="Simulate Surface Placement in AR Live Preview"
        >
          <Sparkles size={13} />
          <span className="hidden sm:inline">Test Surface</span>
        </button>

      </div>
    </div>
  );
}
