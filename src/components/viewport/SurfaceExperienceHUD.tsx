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
import { useTheme } from '../../lib/theme';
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

  if (mode !== 'surface') return null;

  const isWorld = false;
  const currentOrientation = targetObj?.properties?.surfaceOrientation || settings.surfaceOrientation || 'horizontal';
  const currentGridSize = targetObj?.properties?.surfaceGridSize || settings.surfaceGridSize || 2;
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

  const t = useTheme();
  const shellCls = t.isLight
    ? 'bg-white/95 border-[#A7F3D0] text-[#0F172A] shadow-xl'
    : 'bg-[#0B0F17]/92 border-emerald-500/30 text-white shadow-2xl';
  const inactiveBtn = t.isLight
    ? 'bg-[#F1F5F9] text-[#475569] border-transparent hover:bg-[#E2E8F0] hover:text-[#0F172A]'
    : 'bg-white/5 text-slate-400 border-transparent hover:bg-white/10 hover:text-white';
  const activeEmeraldBtn = t.isLight
    ? 'bg-[#ECFDF5] text-[#047857] border-[#6EE7B7]'
    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  const activeCobaltBtn = t.isLight
    ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]'
    : 'bg-blue-600/20 text-blue-300 border-blue-500/40';

  return (
    <div className="absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto select-none max-w-full px-2">
      <div className={`backdrop-blur-xl border rounded-xl p-1 flex items-center gap-1 ${shellCls}`}>
        {/* Floor vs Wall Orientation */}
        <div className={`flex items-center rounded-lg p-0.5 border ${t.isLight ? 'bg-[#F1F5F9] border-[#E2E8F0]' : 'bg-[#161D2E] border-white/5'}`}>
          <button
            onClick={() => handleOrientationToggle('horizontal')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all border cursor-pointer ${
              currentOrientation === 'horizontal'
                ? activeEmeraldBtn
                : inactiveBtn
            }`}
            title="Horizontal Surface Plane (Floor, Table, Desk)"
          >
            <Scan size={13} className={currentOrientation === 'horizontal' ? t.modeSurfaceText : ''} />
            <span className="hidden sm:inline">Floor</span>
          </button>

          <button
            onClick={() => handleOrientationToggle('vertical')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all border cursor-pointer ${
              currentOrientation === 'vertical'
                ? activeEmeraldBtn
                : inactiveBtn
            }`}
            title="Vertical Surface Plane (Wall, Poster, Door)"
          >
            <Compass size={13} className={currentOrientation === 'vertical' ? t.modeSurfaceText : ''} />
            <span className="hidden sm:inline">Wall</span>
          </button>
        </div>

        <div className={`w-px h-5 mx-0.5 ${t.isLight ? 'bg-[#E2E8F0]' : 'bg-white/10'}`} />

        {/* Drop to Floor */}
        <button
          onClick={handleDropToSurface}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border cursor-pointer ${
            selectedCount > 0
              ? activeCobaltBtn
              : inactiveBtn
          }`}
          title="Drop selected object flush to floor plane (Z = 0)"
        >
          <ArrowDownToLine size={13} className={selectedCount > 0 ? t.brandIcon : ''} />
          <span className="hidden md:inline">Drop to Floor</span>
          <span className="md:hidden">Drop</span>
        </button>

        {/* Scale Reference Cue Popover */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'scaleCue' ? null : 'scaleCue')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border cursor-pointer ${
              currentScaleCue !== 'none' || isOpenMenu === 'scaleCue'
                ? activeCobaltBtn
                : inactiveBtn
            }`}
            title="Toggle Human / Furniture Scale Reference Silhouette"
          >
            <UserCheck size={13} className={currentScaleCue !== 'none' ? t.brandIcon : ''} />
            <span className="hidden lg:inline font-mono tabular-nums text-[11px]">{scaleCueLabels[currentScaleCue]}</span>
            <ChevronDown size={11} />
          </button>

          {isOpenMenu === 'scaleCue' && (
            <div className={`absolute top-full mt-2 left-0 w-56 border rounded-xl p-2 shadow-2xl z-50 flex flex-col gap-1 ${t.isLight ? 'bg-white border-[#CBD5E1] text-[#0F172A]' : 'bg-[#111622] border-white/15 text-white'}`}>
              <span className={`text-[10px] uppercase font-mono tracking-wider px-2 py-1 border-b ${t.border} ${t.textMuted}`}>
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
                  className={`px-2.5 py-1.5 rounded-lg text-left transition-all flex items-center justify-between border cursor-pointer ${
                    currentScaleCue === item.id
                      ? activeCobaltBtn
                      : (t.isLight ? 'border-transparent hover:bg-[#F1F5F9] text-[#334155]' : 'border-transparent hover:bg-white/5 text-slate-300')
                  }`}
                >
                  <div>
                    <div className="text-xs font-medium">{item.label}</div>
                    <div className={`text-[10px] font-mono tabular-nums ${t.textMuted}`}>{item.sub}</div>
                  </div>
                  {currentScaleCue === item.id && <Check size={12} className={t.brandIcon} />}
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
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border cursor-pointer ${
            surfaceDimensionOverlayEnabled
              ? (t.isLight ? 'bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]' : 'bg-amber-500/20 text-amber-300 border-amber-500/40')
              : inactiveBtn
          }`}
          title="Toggle 3D Metric Dimensions"
        >
          <Ruler size={13} className={surfaceDimensionOverlayEnabled ? (t.isLight ? 'text-[#B45309]' : 'text-amber-400') : ''} />
          <span className="hidden xl:inline">Metrics</span>
        </button>

        {/* Grid & Reticle Settings */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'grid' ? null : 'grid')}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-all border cursor-pointer ${
              isOpenMenu === 'grid' || currentShowGrid
                ? activeEmeraldBtn
                : inactiveBtn
            }`}
            title="Configure Metric Grid & Reticle"
          >
            <Grid size={13} className={t.modeSurfaceText} />
            <span className="font-mono tabular-nums text-[11px] hidden sm:inline">{currentGridSize.toFixed(1)}m</span>
            <ChevronDown size={11} />
          </button>

          {isOpenMenu === 'grid' && (
            <div className={`absolute top-full mt-2 left-0 w-64 border rounded-xl p-3 shadow-2xl z-50 flex flex-col gap-2.5 ${t.isLight ? 'bg-white border-[#CBD5E1] text-[#0F172A]' : 'bg-[#111622] border-white/15 text-white'}`}>
              <div className={`flex items-center justify-between pb-2 border-b ${t.border}`}>
                <span className={`text-xs font-semibold flex items-center gap-1.5 ${t.textHeading}`}>
                  <Grid size={13} className={t.modeSurfaceText} />
                  Stage Grid & Reticle
                </span>
                <button
                  onClick={() => {
                    const newVal = !currentShowGrid;
                    updateSettings({ surfaceShowGrid: newVal });
                    if (targetObj) updateObject(targetObj.id, { properties: { ...targetObj.properties, showGrid: newVal } });
                  }}
                  className={`p-1 rounded-md text-xs transition-colors cursor-pointer ${currentShowGrid ? activeEmeraldBtn : inactiveBtn}`}
                  title="Toggle Grid Visibility"
                >
                  {currentShowGrid ? <Eye size={12} /> : <EyeOff size={12} />}
                </button>
              </div>

              <div>
                <span className={`text-[10px] uppercase font-mono tracking-wider block mb-1.5 ${t.textMuted}`}>Grid Span</span>
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 5].map((size) => (
                    <button
                      key={size}
                      onClick={() => {
                        updateSettings({ surfaceGridSize: size });
                        if (targetObj) updateObject(targetObj.id, { properties: { ...targetObj.properties, surfaceGridSize: size } });
                        playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
                      }}
                      className={`py-1 rounded-md text-xs font-mono tabular-nums font-semibold transition-all cursor-pointer ${
                        currentGridSize === size
                          ? t.modeSurfaceBtn
                          : (t.isLight ? 'bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155]' : 'bg-white/5 hover:bg-white/10 text-slate-300')
                      }`}
                    >
                      {size}m
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className={`text-[10px] uppercase font-mono tracking-wider block mb-1.5 ${t.textMuted}`}>Reticle Style</span>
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
                      className={`px-2 py-1.5 rounded-md text-left text-[11px] font-medium transition-all flex items-center justify-between border cursor-pointer ${
                        currentReticleStyle === style.id
                          ? activeEmeraldBtn
                          : (t.isLight ? 'border-transparent bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155]' : 'border-transparent bg-white/5 hover:bg-white/10 text-slate-400')
                      }`}
                    >
                      <span>{style.label}</span>
                      {currentReticleStyle === style.id && <Check size={11} className={t.modeSurfaceText} />}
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
            className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-all border cursor-pointer ${
              isOpenMenu === 'elevation'
                ? (t.isLight ? 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]' : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40')
                : inactiveBtn
            }`}
            title="Elevation Presets"
          >
            <Layers size={13} className={isOpenMenu === 'elevation' ? t.modeFaceText : ''} />
            <span className="hidden xl:inline">Elevation</span>
            <ChevronDown size={11} />
          </button>

          {isOpenMenu === 'elevation' && (
            <div className={`absolute top-full mt-2 left-0 w-52 border rounded-xl p-2 shadow-2xl z-50 flex flex-col gap-1 ${t.isLight ? 'bg-white border-[#CBD5E1] text-[#0F172A]' : 'bg-[#111622] border-white/15 text-white'}`}>
              <span className={`text-[10px] uppercase font-mono tracking-wider px-2 py-1 border-b ${t.border} ${t.textMuted}`}>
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
                  className={`px-2.5 py-1.5 rounded-lg text-left transition-all flex flex-col cursor-pointer ${
                    t.isLight ? 'hover:bg-[#F1F5F9] text-[#0F172A]' : 'hover:bg-white/10 text-slate-200'
                  }`}
                >
                  <span className="text-xs font-medium">{item.label}</span>
                  <span className={`text-[10px] ${t.textMuted}`}>{item.desc}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={`w-px h-5 mx-0.5 ${t.isLight ? 'bg-[#E2E8F0]' : 'bg-white/10'}`} />

        {/* Place Asset in Space */}
        <button
          onClick={() => openAssetBrowser('models')}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer border ${
            t.isLight
              ? 'bg-[#F8FAFC] hover:bg-[#ECFDF5] border-[#CBD5E1] text-[#0F172A]'
              : 'bg-white/10 hover:bg-white/15 border-transparent text-white'
          }`}
          title="Pick an asset to place onto floor or wall"
        >
          <Plus size={13} className={t.modeSurfaceText} />
          <span className="hidden md:inline">Place Asset</span>
        </button>

        {/* Live AR Preview */}
        <button
          onClick={() => {
            setPreviewMode(true);
            playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-md cursor-pointer ${t.modeSurfaceBtn}`}
          title={isWorld ? 'Test World AR Placement' : 'Test Surface Placement'}
        >
          <Smartphone size={13} />
          <span className="hidden sm:inline">{isWorld ? 'Test World' : 'Test Surface'}</span>
        </button>
      </div>
    </div>
  );
}
