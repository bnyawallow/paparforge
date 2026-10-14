import React, { useState } from 'react';
import { 
  Smile, 
  Grid, 
  Sparkles, 
  Check, 
  ChevronDown, 
  Eye, 
  EyeOff, 
  Smartphone, 
  Play, 
  Pause, 
  Copy, 
  Shield, 
  Crosshair,
  ArrowDownToLine,
  Sliders,
  Glasses,
  Crown
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { playCachedAudio } from '../../lib/audioManager';

export function FaceExperienceHUD() {
  const {
    settings,
    updateSettings,
    objects,
    selectedObjectId,
    selectedObjectIds,
    updateObject,
    snapSelectedToFaceAnchor,
    faceMotionSimEnabled,
    toggleFaceMotionSim,
    setPreviewMode,
    openQRCodeModal,
    openAssetBrowser,
    addToast
  } = useEditorStore();

  const [isOpenMenu, setIsOpenMenu] = useState<'mesh' | 'occluder' | 'anchors' | 'quickAdd' | null>(null);

  // Check if current project or selected object is configured for face tracking
  const targetObj = Object.values(objects).find(o => o.type === 'imageTarget');
  const isFaceMode = settings.trackingMode === 'face' || targetObj?.properties?.targetType === 'face';

  // Face Anchor options with intuitive anatomical labels and emojis
  const anchorDefinitions: Record<string, { label: string; icon: string; short: string }> = {
    head: { label: 'Center Head / Skull', icon: '👤', short: 'Head' },
    forehead: { label: 'Forehead / Crown', icon: '👑', short: 'Crown' },
    nose: { label: 'Nose Bridge / Tip', icon: '👃', short: 'Nose' },
    leftEye: { label: 'Left Eye Orbit', icon: '👁️', short: 'L Eye' },
    rightEye: { label: 'Right Eye Orbit', icon: '👁️', short: 'R Eye' },
    mouth: { label: 'Lips & Mouth', icon: '👄', short: 'Mouth' },
    chin: { label: 'Chin / Jawline', icon: '🗿', short: 'Chin' },
    leftEar: { label: 'Left Ear (Audio/Piercing)', icon: '👂', short: 'L Ear' },
    rightEar: { label: 'Right Ear (Audio/Piercing)', icon: '👂', short: 'R Ear' }
  };

  const currentAnchor = settings.faceAnchor || 'head';
  const currentMeshType = settings.faceMeshType || 'sparkar';
  const showMesh = settings.showFaceMesh !== false;
  const currentOccluderType = settings.faceOccluderType || 'sparkarRealistic';
  const showOccluder = settings.showFaceOccluder !== false && currentOccluderType !== 'none';
  const occluderGhost = settings.faceOccluderGhost ?? false;

  const selectedCount = selectedObjectIds.length > 0 ? selectedObjectIds.length : (selectedObjectId ? 1 : 0);

  const handleSelectAnchor = (anchorKey: string) => {
    updateSettings({ faceAnchor: anchorKey as any });
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(`Face Anchor: ${anchorDefinitions[anchorKey]?.label || anchorKey.toUpperCase()}`);
    setIsOpenMenu(null);
  };

  const handleSnapSelectedToAnchor = () => {
    if (selectedCount === 0) {
      addToast('Select a 3D object first to snap it directly to the active face anchor!');
      return;
    }
    snapSelectedToFaceAnchor(currentAnchor);
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
  };

  const handleMirrorSymmetry = () => {
    const targetIds = selectedObjectIds.length > 0 ? selectedObjectIds : (selectedObjectId ? [selectedObjectId] : []);
    if (targetIds.length === 0) {
      addToast('Select an object first to mirror across facial symmetry axis');
      return;
    }

    targetIds.forEach(id => {
      const obj = objects[id];
      if (obj && !obj.locked && obj.type !== 'imageTarget' && obj.type !== 'hudCanvas') {
        const mirroredX = parseFloat((-obj.position[0]).toFixed(4));
        const mirroredRotY = parseFloat((-obj.rotation[1]).toFixed(2));
        const mirroredRotZ = parseFloat((-obj.rotation[2]).toFixed(2));
        updateObject(id, {
          position: [mirroredX, obj.position[1], obj.position[2]],
          rotation: [obj.rotation[0], mirroredRotY, mirroredRotZ]
        });
      }
    });

    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(`Mirrored ${targetIds.length} object(s) across facial symmetry axis`);
  };

  const handleMeshTextureSelect = (type: any, url?: string) => {
    updateSettings({
      faceMeshType: type,
      faceMeshTextureUrl: url || '',
      showFaceMesh: true
    });
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(`Face Mesh set to ${type}`);
    setIsOpenMenu(null);
  };

  const handleToggleMeshVisibility = () => {
    const nextVal = !showMesh;
    updateSettings({ showFaceMesh: nextVal });
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(`Face Mesh ${nextVal ? 'Visible' : 'Hidden'}`);
  };

  const handleToggleOccluder = () => {
    const nextVal = !showOccluder;
    updateSettings({ 
      showFaceOccluder: nextVal,
      faceOccluderType: nextVal ? 'sparkarRealistic' : 'none'
    });
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(`Head Occluder ${nextVal ? 'Enabled (Hides back of glasses/hats)' : 'Disabled'}`);
  };

  const handleToggleOccluderGhost = () => {
    const nextVal = !occluderGhost;
    updateSettings({ faceOccluderGhost: nextVal });
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(`Occluder Ghost Mode ${nextVal ? 'ON (Translucent guide)' : 'OFF (Pure depth mask)'}`);
  };

  // Only render if active scene or tracking mode is face-based
  if (!isFaceMode) return null;

  return (
    <div className="absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto select-none max-w-full px-2">
      <div className="bg-[#121218]/90 backdrop-blur-xl border border-purple-500/30 rounded-2xl p-1.5 shadow-2xl flex items-center gap-1 sm:gap-1.5 text-white">
        
        {/* Face Mode Pill & Active Anchor Switcher */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'anchors' ? null : 'anchors')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/40 text-xs font-semibold hover:bg-purple-500/30 transition-all cursor-pointer shadow-sm"
            title="Click to change active facial landmark anchor"
          >
            <Smile size={14} className="text-purple-400" />
            <span className="font-mono font-bold tracking-wider">{anchorDefinitions[currentAnchor]?.short || currentAnchor}</span>
            <ChevronDown size={11} className={`transition-transform duration-200 ${isOpenMenu === 'anchors' ? 'rotate-180' : ''}`} />
          </button>

          {/* Anchor Dropdown Grid */}
          {isOpenMenu === 'anchors' && (
            <div className="absolute top-full left-0 mt-2 w-64 bg-[#14141E]/95 backdrop-blur-xl border border-purple-500/30 rounded-2xl p-2.5 shadow-2xl z-50 flex flex-col gap-1.5 animate-in fade-in zoom-in-95 duration-150">
              <div className="text-[10px] font-mono font-bold text-purple-300 uppercase tracking-widest px-1 pb-1 border-b border-white/5 flex items-center justify-between">
                <span>Facial Landmark Anchors</span>
                <span className="text-[9px] text-gray-400">468 Pts</span>
              </div>
              <div className="grid grid-cols-2 gap-1 max-h-56 overflow-y-auto pr-0.5 custom-scrollbar">
                {Object.entries(anchorDefinitions).map(([key, def]) => {
                  const isActive = currentAnchor === key;
                  return (
                    <button
                      key={key}
                      onClick={() => handleSelectAnchor(key)}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all cursor-pointer text-left ${
                        isActive 
                          ? 'bg-purple-600 text-white font-bold shadow-md' 
                          : 'bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white'
                      }`}
                    >
                      <span className="text-xs">{def.icon}</span>
                      <span className="truncate">{def.short}</span>
                      {isActive && <Check size={11} className="ml-auto text-cyan-300 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Snap Selected Object to Active Face Anchor */}
        <button
          onClick={handleSnapSelectedToAnchor}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            selectedCount > 0
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/30 shadow-sm'
              : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
          }`}
          title="Snap selected 3D asset directly to active facial anchor (Z-Up)"
        >
          <ArrowDownToLine size={13} className={selectedCount > 0 ? 'text-cyan-400' : 'text-gray-400'} />
          <span className="hidden sm:inline">Snap to Anchor</span>
        </button>

        {/* Symmetry / Mirror Across Face */}
        <button
          onClick={handleMirrorSymmetry}
          className="flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/10 border border-white/5 transition-all cursor-pointer"
          title="Mirror selected accessory across face symmetry axis (e.g. glasses, earrings, horns)"
        >
          <Copy size={13} className="text-purple-400" />
          <span className="hidden md:inline">Mirror Symmetry</span>
        </button>

        {/* Head Motion Simulator Toggle (Spark AR / Lens Studio Style Kinematics) */}
        <button
          onClick={toggleFaceMotionSim}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            faceMotionSimEnabled
              ? 'bg-amber-500/25 text-amber-300 border border-amber-500/50 shadow-md animate-pulse'
              : 'text-gray-300 hover:text-white hover:bg-white/10 border border-white/5'
          }`}
          title={faceMotionSimEnabled ? 'Pause simulated head motion' : 'Simulate natural head movement (nod, tilt, yaw) in 3D'}
        >
          {faceMotionSimEnabled ? <Pause size={12} className="text-amber-400" /> : <Play size={12} className="text-amber-400 fill-current" />}
          <span className="hidden sm:inline">{faceMotionSimEnabled ? 'Motion ON' : 'Head Sim'}</span>
        </button>

        <div className="w-px h-5 bg-white/10 mx-0.5" />

        {/* Face Mesh Appearance Menu */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'mesh' ? null : 'mesh')}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              showMesh 
                ? 'bg-white/5 text-purple-300 hover:bg-white/10 border border-purple-500/20' 
                : 'text-gray-500 hover:text-gray-300 hover:bg-white/5 border border-transparent'
            }`}
            title="Face Mesh Guide & Texture Library"
          >
            <Grid size={13} className={showMesh ? 'text-purple-400' : 'text-gray-500'} />
            <span className="hidden lg:inline">Mesh Guide</span>
            <ChevronDown size={10} className={`transition-transform duration-200 ${isOpenMenu === 'mesh' ? 'rotate-180' : ''}`} />
          </button>

          {isOpenMenu === 'mesh' && (
            <div className="absolute top-full right-0 sm:left-0 mt-2 w-56 bg-[#14141E]/95 backdrop-blur-xl border border-purple-500/30 rounded-2xl p-2.5 shadow-2xl z-50 flex flex-col gap-1 animate-in fade-in zoom-in-95 duration-150 text-xs">
              <div className="flex items-center justify-between pb-1.5 border-b border-white/5 text-[10px] font-mono font-bold text-purple-300 uppercase">
                <span>Face Mesh Texture</span>
                <button
                  onClick={handleToggleMeshVisibility}
                  className="text-[9px] text-cyan-300 hover:underline flex items-center gap-1"
                >
                  {showMesh ? <EyeOff size={10} /> : <Eye size={10} />}
                  <span>{showMesh ? 'Hide Mesh' : 'Show Mesh'}</span>
                </button>
              </div>

              <button
                onClick={() => handleMeshTextureSelect('sparkar')}
                className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition-all ${
                  currentMeshType === 'sparkar' ? 'bg-purple-600 text-white font-bold' : 'hover:bg-white/5 text-gray-300'
                }`}
              >
                <span>Spark AR Canonical UV</span>
                {currentMeshType === 'sparkar' && <Check size={11} />}
              </button>

              <button
                onClick={() => handleMeshTextureSelect('wireframe')}
                className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition-all ${
                  currentMeshType === 'wireframe' ? 'bg-purple-600 text-white font-bold' : 'hover:bg-white/5 text-gray-300'
                }`}
              >
                <span>Cyber Wireframe Grid</span>
                {currentMeshType === 'wireframe' && <Check size={11} />}
              </button>

              <button
                onClick={() => handleMeshTextureSelect('robbieTrackingMap')}
                className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition-all ${
                  currentMeshType === 'robbieTrackingMap' ? 'bg-purple-600 text-white font-bold' : 'hover:bg-white/5 text-gray-300'
                }`}
              >
                <span>Biometric Tracker Dots</span>
                {currentMeshType === 'robbieTrackingMap' && <Check size={11} />}
              </button>

              <button
                onClick={() => handleMeshTextureSelect('robbieFeminine')}
                className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition-all ${
                  currentMeshType === 'robbieFeminine' ? 'bg-purple-600 text-white font-bold' : 'hover:bg-white/5 text-gray-300'
                }`}
              >
                <span>Feminine Makeup Guide</span>
                {currentMeshType === 'robbieFeminine' && <Check size={11} />}
              </button>

              <button
                onClick={() => handleMeshTextureSelect('robbieMasculine')}
                className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition-all ${
                  currentMeshType === 'robbieMasculine' ? 'bg-purple-600 text-white font-bold' : 'hover:bg-white/5 text-gray-300'
                }`}
              >
                <span>Masculine Contour Guide</span>
                {currentMeshType === 'robbieMasculine' && <Check size={11} />}
              </button>

              <button
                onClick={() => handleMeshTextureSelect('robbieMask')}
                className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition-all ${
                  currentMeshType === 'robbieMask' ? 'bg-purple-600 text-white font-bold' : 'hover:bg-white/5 text-gray-300'
                }`}
              >
                <span>Robbie Skull Mask</span>
                {currentMeshType === 'robbieMask' && <Check size={11} />}
              </button>
            </div>
          )}
        </div>

        {/* Head Occluder Toggle & Ghost Mode */}
        <div className="relative">
          <button
            onClick={() => setIsOpenMenu(isOpenMenu === 'occluder' ? null : 'occluder')}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              showOccluder 
                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30 hover:bg-blue-500/30' 
                : 'text-gray-500 hover:text-gray-300 hover:bg-white/5 border border-transparent'
            }`}
            title="3D Head Occluder (Hides glasses stems & hats behind head)"
          >
            <Shield size={13} className={showOccluder ? 'text-blue-400' : 'text-gray-500'} />
            <span className="hidden xl:inline">Occluder</span>
            <ChevronDown size={10} className={`transition-transform duration-200 ${isOpenMenu === 'occluder' ? 'rotate-180' : ''}`} />
          </button>

          {isOpenMenu === 'occluder' && (
            <div className="absolute top-full right-0 mt-2 w-60 bg-[#14141E]/95 backdrop-blur-xl border border-blue-500/30 rounded-2xl p-2.5 shadow-2xl z-50 flex flex-col gap-1.5 animate-in fade-in zoom-in-95 duration-150 text-xs">
              <div className="text-[10px] font-mono font-bold text-blue-300 uppercase tracking-widest pb-1 border-b border-white/5 flex items-center justify-between">
                <span>3D Head Occlusion</span>
                <span className="text-[9px] text-gray-400">Depth Mask</span>
              </div>

              <button
                onClick={handleToggleOccluder}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-all ${
                  showOccluder ? 'bg-blue-600 text-white font-bold' : 'bg-white/5 text-gray-300 hover:bg-white/10'
                }`}
              >
                <span>Head Occluder Active</span>
                {showOccluder && <Check size={12} />}
              </button>

              <button
                onClick={handleToggleOccluderGhost}
                disabled={!showOccluder}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-all ${
                  !showOccluder ? 'opacity-40 cursor-not-allowed' :
                  occluderGhost ? 'bg-cyan-600 text-white font-bold' : 'bg-white/5 text-gray-300 hover:bg-white/10'
                }`}
                title="Renders the occluder as a translucent blue wireframe ghost for inspection"
              >
                <span>Ghost Inspection Mode</span>
                {occluderGhost && <Check size={12} />}
              </button>
            </div>
          )}
        </div>

        {/* Quick Add Face Accessory (Glasses, Hat, Horns) */}
        <button
          onClick={() => openAssetBrowser('models')}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md transition-all cursor-pointer active:scale-95"
          title="Browse 3D Face Accessories (Glasses, Hats, Crowns, Masks)"
        >
          <Sparkles size={12} className="text-amber-300" />
          <span className="hidden sm:inline">Add Accessory</span>
        </button>

        {/* Live AR Simulator Preview */}
        <button
          onClick={() => {
            setPreviewMode(true);
            playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
          }}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-purple-500/20 text-purple-200 hover:bg-purple-500/30 border border-purple-500/40 text-xs font-bold transition-all cursor-pointer"
          title="Launch Live AR Face Filter Simulator"
        >
          <Smartphone size={13} className="text-purple-300" />
          <span className="hidden md:inline">AR Preview</span>
        </button>
      </div>
    </div>
  );
}
