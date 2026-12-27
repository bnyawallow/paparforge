import React, { useState } from 'react';
import {
  Compass,
  Globe,
  RotateCcw,
  Radio,
  MoveVertical,
  UserCheck,
  ChevronDown,
  Check,
  Plus,
  Smartphone,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useTheme } from '../../lib/theme';
import { playCachedAudio } from '../../lib/audioManager';
import { ScaleReferenceCue } from '../../types';

const EyeBandIcon = Globe;

export function WorldExperienceHUD() {
  const {
    settings,
    updateSettings,
    objects,
    setPreviewMode,
    openAssetBrowser,
    addToast,
  } = useEditorStore();
  const t = useTheme();
  const [openMenu, setOpenMenu] = useState<'radius' | 'scaleCue' | null>(null);

  const targetObj = Object.values(objects).find((o) => o.type === 'imageTarget');
  const mode = settings.trackingMode || targetObj?.properties?.targetType || 'image';

  if (mode !== 'world') return null;

  const roomRadius = settings.worldRoomRadius || 4.5;
  const showBeacons = settings.worldShowBeacons ?? true;
  const showHorizonBand = settings.worldShowHorizonBand ?? true;
  const showHeightPoles = settings.worldShowHeightPoles ?? true;
  const currentScaleCue: ScaleReferenceCue = settings.editorScaleCue || 'none';

  const radiusPresets = [
    { value: 2.5, label: 'Intimate', sub: '2.5 m radius' },
    { value: 4.5, label: 'Room Scale', sub: '4.5 m radius' },
    { value: 7.0, label: 'Courtyard', sub: '7.0 m radius' },
  ];

  const handleResetOrigin = () => {
    updateSettings({ worldCompassOffsetDeg: 0 });
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast('World origin & North heading reset');
  };

  const activeRadiusLabel =
    roomRadius <= 3 ? '2.5m' : roomRadius <= 5.5 ? '4.5m' : '7.0m';

  const scaleCueLabels: Record<ScaleReferenceCue, string> = {
    none: 'Scale Cue',
    person: '1.75m Person',
    desk: '0.75m Desk',
    tabletop: '0.45m Table',
  };

  const surfaceCls = t.isLight
    ? 'bg-white/95 border-[#A5F3FC] text-[#0F172A] shadow-xl'
    : 'bg-[#0B0F17]/92 border-cyan-500/30 text-white shadow-2xl';
  const inactiveBtn = t.isLight
    ? 'bg-[#F1F5F9] text-[#475569] border-transparent hover:bg-[#E2E8F0] hover:text-[#0F172A]'
    : 'bg-white/5 text-slate-400 border-transparent hover:bg-white/10 hover:text-white';
  const activeBtn = t.isLight
    ? 'bg-[#ECFEFF] text-[#0E7490] border-[#67E8F9]'
    : 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45';
  const dropdownCls = t.isLight
    ? 'bg-white border-[#CBD5E1] text-[#0F172A] shadow-xl'
    : 'bg-[#111622] border-white/15 text-white shadow-2xl';

  return (
    <div className="absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto select-none max-w-full px-2">
      <div className={`backdrop-blur-xl border rounded-xl p-1 flex items-center gap-1 ${surfaceCls}`}>
        {/* 360° Mode Identity Badge */}
        <div
          className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
            t.isLight
              ? 'bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]'
              : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
          }`}
        >
          <Compass size={13} className="shrink-0" />
          <span>360° Space</span>
        </div>

        {/* Room Radius / Space Scale Selector */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'radius' ? null : 'radius')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border cursor-pointer ${
              openMenu === 'radius' ? activeBtn : inactiveBtn
            }`}
            title="Set 360° World AR room radius"
          >
            <Globe size={13} className={t.modeWorldText} />
            <span className="font-mono tabular-nums text-[11px]">{activeRadiusLabel}</span>
            <ChevronDown size={11} />
          </button>

          {openMenu === 'radius' && (
            <div className={`absolute top-full mt-2 left-0 w-52 border rounded-xl p-2 z-50 flex flex-col gap-1 ${dropdownCls}`}>
              <span className={`text-[10px] uppercase font-mono tracking-wider px-2 py-1 border-b ${t.border} ${t.textMuted}`}>
                Space Radius
              </span>
              {radiusPresets.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => {
                    updateSettings({ worldRoomRadius: p.value });
                    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
                    setOpenMenu(null);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-left transition-all flex items-center justify-between cursor-pointer ${
                    Math.abs(roomRadius - p.value) < 0.3
                      ? activeBtn
                      : (t.isLight ? 'hover:bg-[#F1F5F9] text-[#334155]' : 'hover:bg-white/5 text-slate-300')
                  }`}
                >
                  <div>
                    <div className="text-xs font-medium">{p.label}</div>
                    <div className={`text-[10px] font-mono tabular-nums ${t.textMuted}`}>{p.sub}</div>
                  </div>
                  {Math.abs(roomRadius - p.value) < 0.3 && <Check size={12} className={t.modeWorldText} />}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={`w-px h-5 mx-0.5 ${t.isLight ? 'bg-[#E2E8F0]' : 'bg-white/10'}`} />

        {/* Anchor Beacons Toggle */}
        <button
          type="button"
          onClick={() => {
            updateSettings({ worldShowBeacons: !showBeacons });
            playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border cursor-pointer ${
            showBeacons ? activeBtn : inactiveBtn
          }`}
          title="Toggle spatial anchor beacons & distance markers"
        >
          <Radio size={13} />
          <span className="hidden md:inline">Beacons</span>
        </button>

        {/* Eye-Level Horizon Band Toggle */}
        <button
          type="button"
          onClick={() => {
            updateSettings({ worldShowHorizonBand: !showHorizonBand });
            playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border cursor-pointer ${
            showHorizonBand ? activeBtn : inactiveBtn
          }`}
          title="Toggle 1.6 m eye-level horizon reference band"
        >
          <EyeBandIcon size={13} />
          <span className="hidden lg:inline">Horizon 1.6m</span>
        </button>

        {/* Height Poles Toggle */}
        <button
          type="button"
          onClick={() => {
            updateSettings({ worldShowHeightPoles: !showHeightPoles });
            playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
          }}
          className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-all border cursor-pointer ${
            showHeightPoles ? activeBtn : inactiveBtn
          }`}
          title="Toggle vertical clearance poles (2.4 m)"
        >
          <MoveVertical size={13} />
          <span className="hidden xl:inline">Poles</span>
        </button>

        {/* Scale Cue Popover */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'scaleCue' ? null : 'scaleCue')}
            className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-all border cursor-pointer ${
              currentScaleCue !== 'none' || openMenu === 'scaleCue' ? activeBtn : inactiveBtn
            }`}
            title="Toggle person/furniture scale reference"
          >
            <UserCheck size={13} />
            <span className="hidden xl:inline font-mono tabular-nums text-[11px]">{scaleCueLabels[currentScaleCue]}</span>
            <ChevronDown size={11} />
          </button>

          {openMenu === 'scaleCue' && (
            <div className={`absolute top-full mt-2 left-0 w-52 border rounded-xl p-2 z-50 flex flex-col gap-1 ${dropdownCls}`}>
              <span className={`text-[10px] uppercase font-mono tracking-wider px-2 py-1 border-b ${t.border} ${t.textMuted}`}>
                Scale Reference
              </span>
              {[
                { id: 'none' as ScaleReferenceCue, label: 'None', sub: 'Open horizon' },
                { id: 'person' as ScaleReferenceCue, label: 'Standing Person', sub: '1.75 m reference' },
                { id: 'desk' as ScaleReferenceCue, label: 'Studio Desk', sub: '1.40 × 0.75 m' },
                { id: 'tabletop' as ScaleReferenceCue, label: 'Pedestal Table', sub: '0.85 × 0.45 m' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    updateSettings({ editorScaleCue: item.id });
                    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
                    setOpenMenu(null);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-left transition-all flex items-center justify-between cursor-pointer ${
                    currentScaleCue === item.id
                      ? activeBtn
                      : (t.isLight ? 'hover:bg-[#F1F5F9] text-[#334155]' : 'hover:bg-white/5 text-slate-300')
                  }`}
                >
                  <div>
                    <div className="text-xs font-medium">{item.label}</div>
                    <div className={`text-[10px] font-mono tabular-nums ${t.textMuted}`}>{item.sub}</div>
                  </div>
                  {currentScaleCue === item.id && <Check size={12} className={t.modeWorldText} />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Reset Origin / Heading */}
        <button
          type="button"
          onClick={handleResetOrigin}
          className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-all border cursor-pointer ${inactiveBtn}`}
          title="Reset world origin & compass North heading"
        >
          <RotateCcw size={13} />
          <span className="hidden xl:inline">Reset North</span>
        </button>

        <div className={`w-px h-5 mx-0.5 ${t.isLight ? 'bg-[#E2E8F0]' : 'bg-white/10'}`} />

        {/* Place Asset in 360° Space */}
        <button
          type="button"
          onClick={() => openAssetBrowser('models')}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer border ${
            t.isLight
              ? 'bg-[#F8FAFC] hover:bg-[#EFF6FF] border-[#CBD5E1] text-[#0F172A]'
              : 'bg-white/10 hover:bg-white/15 border-transparent text-white'
          }`}
          title="Add a 3D object into the 360° space"
        >
          <Plus size={13} className={t.modeWorldText} />
          <span className="hidden md:inline">Add Anchor</span>
        </button>

        {/* Test World AR */}
        <button
          type="button"
          onClick={() => {
            setPreviewMode(true);
            playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-md cursor-pointer ${t.modeWorldBtn}`}
          title="Test 360° World AR Experience"
        >
          <Smartphone size={13} />
          <span className="hidden sm:inline">Test World</span>
        </button>
      </div>
    </div>
  );
}
