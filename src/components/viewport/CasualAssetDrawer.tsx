import React, { useState, useMemo, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { SceneObject } from '../../types';
import {
  ChevronUp,
  ChevronDown,
  Plus,
  Search,
  Glasses,
  Crown,
  Sparkles,
  Shapes,
  MousePointerClick,
  Layers,
  X,
  Gem,
  Drama,
  Wand2,
  Cat,
  Zap,
  Box,
  Check,
} from 'lucide-react';
import {
  VERIFIED_GLB_ASSETS,
  VerifiedGlbAsset,
} from '../../lib/assets/verifiedCatalog';
import { PRIMITIVE_TEMPLATES, PrimitiveTemplate } from '../../lib/primitiveTemplates';
import { BUTTON_TEMPLATES, ButtonTemplate } from '../../lib/buttonTemplates';
import { playCachedAudio } from '../../lib/audioManager';
import { FACE_STICKER_CATALOG, FaceAssetSourceType } from '../../lib/face/faceStickerCatalog';
import { getTriggerShortLabel } from '../../lib/face/faceExpressionTrigger';
import {
  getFaceLandmark,
  isFaceTrackingMode,
} from '../../lib/face/faceLandmarks';
import { ModelThumbnailPreview } from '../assets/ModelThumbnailPreview';
import { useTheme } from '../../lib/theme';

type DockCategory =
  | 'face_all'
  | 'face_eyewear'
  | 'face_headwear'
  | 'face_ears_horns'
  | 'face_earrings'
  | 'face_masks'
  | 'face_beauty'
  | 'face_fx'
  | 'face_glbs'
  | 'all_models'
  | 'shapes'
  | 'buttons';

interface CategoryTab {
  id: DockCategory;
  name: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  count: number;
}

interface DockAssetEntry {
  id: string;
  name: string;
  type: 'face-asset' | 'model' | 'primitive' | 'button';
  sourceType?: FaceAssetSourceType;
  url?: string;
  thumbnailUrl?: string;
  icon?: string;
  metaText: string;
  isApplied?: boolean;
  raw?: any;
}

function toModelEntry(a: VerifiedGlbAsset): DockAssetEntry {
  const anchorText = a.faceAnchor
    ? `${getFaceLandmark(a.faceAnchor).shortLabel} #${getFaceLandmark(a.faceAnchor).mindArIndex}`
    : a.sourceLabel;
  return {
    id: a.id,
    name: a.name,
    type: 'model',
    url: a.modelUrl,
    thumbnailUrl: a.thumbnailUrl,
    icon: a.icon || '📦',
    metaText: `${anchorText} · ${a.sizeLabel}`,
    raw: a,
  };
}

export function CasualAssetDrawer() {
  const isPreviewMode = useEditorStore((state) => state.isPreviewMode);
  const settings = useEditorStore((state) => state.settings);
  const objects = useEditorStore((state) => state.objects);
  const activeSceneTargetType = useEditorStore((state) => {
    const id = state.activeSceneId;
    return id && state.scenes?.[id] ? state.scenes[id].targetType : null;
  });
  const surfaceSnapEnabled = useEditorStore((state) => state.surfaceSnapEnabled);
  const gridSnapEnabled = useEditorStore((state) => state.gridSnapEnabled);
  const gridSnapIncrement = useEditorStore((state) => state.gridSnapIncrement || 0.5);
  const addObject = useEditorStore((state) => state.addObject);
  const selectObject = useEditorStore((state) => state.selectObject);
  const updateSettings = useEditorStore((state) => state.updateSettings);
  const selectedFaceOverlay = useEditorStore((state) => state.selectedFaceOverlay);
  const selectFaceOverlay = useEditorStore((state) => state.selectFaceOverlay);
  const clearFaceOverlay = useEditorStore((state) => state.clearFaceOverlay);
  const addToast = useEditorStore((state) => state.addToast);
  const setIsDraggableDragging = useEditorStore((state) => state.setIsDraggableDragging);

  const t = useTheme();
  const isFaceMode = isFaceTrackingMode(settings, objects, activeSceneTargetType);

  const [activeCategory, setActiveCategory] = useState<DockCategory>(
    isFaceMode ? 'face_all' : 'all_models'
  );
  // Open by default in Face AR mode so wearables, masks, beauty, and FX are one-click accessible
  const [isCollapsed, setIsCollapsed] = useState<boolean>(!isFaceMode);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (isFaceMode) {
      setActiveCategory('face_all');
      setIsCollapsed(false);
    }
  }, [isFaceMode]);

  // Precompute metadata for the 114+ Face AR catalog once
  const faceEntries = useMemo<DockAssetEntry[]>(() => {
    return FACE_STICKER_CATALOG.map((a) => {
      const previewObj = a.createObject('__meta__');
      const props = previewObj.properties || {};
      const sourceType = (props.sourceType || 'wearable3d') as FaceAssetSourceType;
      const lm = getFaceLandmark(a.faceAnchor);
      const trigger = props.faceExpressionTrigger as string | undefined;

      let metaText = `${lm.shortLabel} #${lm.mindArIndex} · ${a.badge}`;
      if (sourceType === 'faceMask') {
        metaText = 'UV · Mask';
      } else if (sourceType === 'beauty') {
        metaText = 'UV · Beauty';
      } else if (sourceType === 'faceEffect') {
        metaText = `${trigger && trigger !== 'always' ? getTriggerShortLabel(trigger) : 'Live'} · FX`;
      } else if (sourceType === 'glb') {
        metaText = `${lm.shortLabel} #${lm.mindArIndex} · ${a.badge}`;
      }

      return {
        id: a.id,
        name: a.name,
        type: 'face-asset' as const,
        sourceType,
        url: a.modelUrl,
        thumbnailUrl: a.thumbnailUrl,
        icon: a.icon || '✨',
        metaText,
        raw: { ...a, __previewProps: props },
      };
    });
  }, []);

  const decoratedFaceEntries = useMemo<DockAssetEntry[]>(() => {
    const activeMaskId = settings.faceMaskId;
    const activeBeautyId = settings.faceBeautyId;
    return faceEntries.map((entry) => ({
      ...entry,
      isApplied:
        (entry.sourceType === 'faceMask' && entry.id === activeMaskId) ||
        (entry.sourceType === 'beauty' && entry.id === activeBeautyId),
    }));
  }, [faceEntries, settings.faceMaskId, settings.faceBeautyId]);

  const categories = useMemo<CategoryTab[]>(() => {
    const countSub = (sub: string) =>
      FACE_STICKER_CATALOG.filter((a) => a.subCategory === sub).length;
    const glbCount = faceEntries.filter((e) => e.sourceType === 'glb').length;

    const faceTabs: CategoryTab[] = [
      { id: 'face_all', name: 'All', icon: Sparkles, count: FACE_STICKER_CATALOG.length },
      { id: 'face_eyewear', name: 'Eyewear', icon: Glasses, count: countSub('Eyewear & Visors') },
      { id: 'face_headwear', name: 'Headwear', icon: Crown, count: countSub('Crowns & Headwear') },
      { id: 'face_ears_horns', name: 'Ears & Horns', icon: Cat, count: countSub('Ears & Horns') },
      { id: 'face_earrings', name: 'Earrings', icon: Gem, count: countSub('Earrings & Ear FX') },
      { id: 'face_masks', name: 'Masks', icon: Drama, count: countSub('Masks & Half-Masks') },
      { id: 'face_beauty', name: 'Beauty', icon: Wand2, count: countSub('Beauty & Makeup') },
      { id: 'face_fx', name: 'FX', icon: Zap, count: countSub('FX & Auras') },
      { id: 'face_glbs', name: 'GLBs', icon: Box, count: glbCount },
    ];

    const generalTabs: CategoryTab[] = [
      { id: 'all_models', name: 'All 3D', icon: Layers, count: VERIFIED_GLB_ASSETS.length },
      { id: 'shapes', name: 'Primitives', icon: Shapes, count: PRIMITIVE_TEMPLATES.length },
      { id: 'buttons', name: 'Buttons', icon: MousePointerClick, count: BUTTON_TEMPLATES.length },
    ];

    return isFaceMode ? [...faceTabs, ...generalTabs] : [...generalTabs, ...faceTabs];
  }, [isFaceMode, faceEntries]);

  const activeAssets = useMemo<DockAssetEntry[]>(() => {
    let list: DockAssetEntry[] = [];

    switch (activeCategory) {
      case 'face_all':
        list = decoratedFaceEntries;
        break;
      case 'face_eyewear':
        list = decoratedFaceEntries.filter((e) => e.raw?.subCategory === 'Eyewear & Visors');
        break;
      case 'face_headwear':
        list = decoratedFaceEntries.filter((e) => e.raw?.subCategory === 'Crowns & Headwear');
        break;
      case 'face_ears_horns':
        list = decoratedFaceEntries.filter((e) => e.raw?.subCategory === 'Ears & Horns');
        break;
      case 'face_earrings':
        list = decoratedFaceEntries.filter((e) => e.raw?.subCategory === 'Earrings & Ear FX');
        break;
      case 'face_masks':
        list = decoratedFaceEntries.filter((e) => e.raw?.subCategory === 'Masks & Half-Masks');
        break;
      case 'face_beauty':
        list = decoratedFaceEntries.filter((e) => e.raw?.subCategory === 'Beauty & Makeup');
        break;
      case 'face_fx':
        list = decoratedFaceEntries.filter((e) => e.raw?.subCategory === 'FX & Auras');
        break;
      case 'face_glbs':
        list = decoratedFaceEntries.filter((e) => e.sourceType === 'glb');
        break;
      case 'all_models':
        list = VERIFIED_GLB_ASSETS.map(toModelEntry);
        break;
      case 'shapes':
        list = PRIMITIVE_TEMPLATES.map((p) => ({
          id: p.id,
          name: p.name,
          type: 'primitive' as const,
          icon: p.icon,
          metaText: 'Primitive · 3D',
          raw: p,
        }));
        break;
      case 'buttons':
        list = BUTTON_TEMPLATES.map((b) => ({
          id: b.id,
          name: b.name,
          type: 'button' as const,
          icon: '◉',
          metaText: 'UI Control',
          raw: b,
        }));
        break;
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.metaText.toLowerCase().includes(q) ||
          (Array.isArray(a.raw?.tags) &&
            a.raw.tags.some((tag: string) => tag.toLowerCase().includes(q)))
      );
    }

    return list;
  }, [activeCategory, searchQuery, decoratedFaceEntries]);

  const spawnAssetIntoScene = (asset: DockAssetEntry) => {
    const imageTarget = Object.values(objects).find((o) => o.type === 'imageTarget');
    const parentId = imageTarget ? imageTarget.id : null;

    if (asset.type === 'face-asset' && typeof asset.raw?.createObject === 'function') {
      const props = asset.raw.__previewProps || {};
      const sourceType = (asset.sourceType || props.sourceType || 'wearable3d') as FaceAssetSourceType;

      // Full-face UV masks apply directly to the animated head mesh
      if (sourceType === 'faceMask') {
        if (settings.faceMaskId === asset.id) {
          clearFaceOverlay('mask');
          playCachedAudio('/sounds/ui/click_soft.wav', false, 0.25);
          return;
        }
        updateSettings({
          faceMaskId: asset.id,
          faceMaskName: asset.name,
          faceMaskTextureUrl: props.maskTextureUrl || asset.thumbnailUrl || '',
          faceMaskOpacity: props.opacity ?? 0.92,
        });
        playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);
        addToast(`Applied ${asset.name} mask`);
        return;
      }

      // Beauty & makeup overlays layer cleanly beneath full masks
      if (sourceType === 'beauty') {
        if (settings.faceBeautyId === asset.id) {
          clearFaceOverlay('beauty');
          playCachedAudio('/sounds/ui/click_soft.wav', false, 0.25);
          return;
        }
        updateSettings({
          faceBeautyId: asset.id,
          faceBeautyName: asset.name,
          faceBeautyTextureUrl: props.maskTextureUrl || asset.thumbnailUrl || '',
          faceBeautyOpacity: props.opacity ?? 0.85,
        });
        playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);
        addToast(`Applied ${asset.name} beauty filter`);
        return;
      }

      // GLBs, sculpted 3D wearables, and live animated FX spawn auto-fitted on their landmark anchor
      const created: SceneObject = asset.raw.createObject(crypto.randomUUID());
      const anchorId = created.properties?.faceAnchor || 'head';
      const lm = getFaceLandmark(anchorId);
      const nextObj: SceneObject = {
        ...created,
        parentId,
      };
      addObject(nextObj, parentId || undefined);
      selectObject(nextObj.id);
      updateSettings({ faceAnchor: anchorId });
      playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);

      const trigger = created.properties?.faceExpressionTrigger as string | undefined;
      const triggerHint =
        trigger && trigger !== 'always' ? ` · Try ${getTriggerShortLabel(trigger)} expression` : '';
      addToast(`Fitted ${nextObj.name} on ${lm.shortLabel} #${lm.mindArIndex}${triggerHint}`);
      return;
    }

    let posX = 0;
    let posY = 0;
    let posZ = surfaceSnapEnabled ? 0.5 : 0;
    if (gridSnapEnabled) {
      posX = Math.round(posX / gridSnapIncrement) * gridSnapIncrement;
      posY = Math.round(posY / gridSnapIncrement) * gridSnapIncrement;
    }

    let newObj: SceneObject;

    if (asset.type === 'model' && asset.raw) {
      const created: SceneObject = asset.raw.createObject(crypto.randomUUID());
      const hasCalibratedPos =
        created.position &&
        (created.position[0] !== 0 || created.position[1] !== 0 || created.position[2] !== 0);
      newObj = {
        ...created,
        position: hasCalibratedPos ? [...created.position] : [posX, posY, posZ],
        parentId,
      };
      if (created.properties?.faceAnchor) {
        updateSettings({ faceAnchor: created.properties.faceAnchor });
      }
    } else if (asset.type === 'primitive') {
      const prim = asset.raw as PrimitiveTemplate;
      newObj = {
        id: crypto.randomUUID(),
        name: prim.name,
        type: prim.type as any,
        position: [posX, posY, posZ],
        rotation: [0, 0, 0],
        scale: prim.scale || [1, 1, 1],
        visible: true,
        children: [],
        parentId,
        properties: { ...prim.properties },
      };
    } else if (asset.type === 'button') {
      const btn = asset.raw as ButtonTemplate;
      newObj = {
        id: crypto.randomUUID(),
        name: btn.name,
        type: 'button',
        position: [posX, posY, posZ],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        children: [],
        parentId,
        properties: { ...btn },
      };
    } else {
      return;
    }

    addObject(newObj, parentId || undefined);
    selectObject(newObj.id);
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.35);
    addToast(`Placed ${newObj.name}`);
  };

  if (isPreviewMode) {
    return null;
  }

  // Deep Cobalt + Cool Slate dual-theme tokens (no backdrop-blur over WebGL)
  const dockBg = t.isLight
    ? 'bg-white border-[#D8E0EB] text-slate-800 shadow-[0_-6px_24px_rgba(15,23,42,0.08)]'
    : 'bg-[#0F1420] border-[#232C40] text-slate-100 shadow-[0_-8px_28px_rgba(0,0,0,0.45)]';

  const tabBarBg = t.isLight
    ? 'bg-[#F4F7FB] border-[#D8E0EB]'
    : 'bg-[#0B0F19] border-[#1E273B]';

  const handleCls = t.isLight
    ? 'bg-white hover:bg-[#F4F7FB] border-[#D8E0EB] text-slate-700'
    : 'bg-[#0F1420] hover:bg-[#161D2E] border-[#232C40] text-slate-200';

  const tabIdle = t.isLight
    ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]';

  const tabActive = t.isLight
    ? 'bg-[#1D4ED8] text-white'
    : 'bg-[#2563EB] text-white';

  const cardIdleCls = t.isLight
    ? 'bg-[#F8FAFC] hover:bg-blue-50/70 border-[#D8E0EB] hover:border-[#1D4ED8]'
    : 'bg-[#151C2C] hover:bg-[#1B2438] border-[#232C40] hover:border-[#3B82F6]';

  const cardAppliedCls = t.isLight
    ? 'bg-blue-50 border-[#1D4ED8] ring-1 ring-[#1D4ED8]/30'
    : 'bg-[#1B2A4A] border-[#3B82F6] ring-1 ring-[#3B82F6]/35';

  const thumbWellBg = t.isLight
    ? 'bg-white border-[#E2E8F0]'
    : 'bg-[#0B0F19] border-[#1F293D]';

  const inputCls = t.isLight
    ? 'bg-white border-[#CBD5E1] text-slate-800 placeholder-slate-400 focus:border-[#1D4ED8]'
    : 'bg-[#151C2C] border-[#28334A] text-slate-100 placeholder-slate-500 focus:border-[#3B82F6]';

  const clearBtnCls = t.isLight
    ? 'border-[#CBD5E1] bg-white hover:bg-slate-100 text-slate-700'
    : 'border-[#28334A] bg-[#151C2C] hover:bg-[#1E273B] text-slate-200';

  const metaColor = t.isLight ? 'text-slate-500' : 'text-slate-400';
  const hasActiveMask = Boolean(settings.faceMaskTextureUrl);
  const hasActiveBeauty = Boolean(settings.faceBeautyTextureUrl);
  const hasActivePaint = Boolean(settings.facePaintTextureUrl);
  const activeChipCls = t.isLight
    ? 'border-[#0E7490] bg-cyan-50 text-[#0E7490]'
    : 'border-[#22D3EE]/70 bg-cyan-500/15 text-[#22D3EE]';

  return (
    <div className="absolute bottom-0 inset-x-0 z-30 pointer-events-none flex flex-col select-none">
      {/* Compact Center Toggle Handle */}
      <div className="flex justify-center -mb-px pointer-events-auto">
        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          className={`flex items-center gap-1.5 px-3.5 py-1 border-t border-x rounded-t-xl text-[11px] font-medium transition-colors cursor-pointer ${handleCls}`}
          title={isCollapsed ? 'Open Assets Dock' : 'Collapse Assets Dock'}
        >
          <Sparkles size={12} className={t.isLight ? 'text-[#1D4ED8]' : 'text-[#60A5FA]'} />
          <span>{isFaceMode ? 'Face Assets' : 'Assets'}</span>
          <span className={`text-[10px] font-mono tabular-nums ${metaColor}`}>
            · {activeAssets.length}
          </span>
          {isCollapsed ? (
            <ChevronUp size={13} className={metaColor} />
          ) : (
            <ChevronDown size={13} className={metaColor} />
          )}
        </button>
      </div>

      {/* Main Dock Panel */}
      {!isCollapsed && (
        <div className={`border-t pointer-events-auto flex flex-col ${dockBg}`}>
          {/* Top Bar: Single-Line Category Tabs + Active Layer Clear Buttons + Compact Search */}
          <div className={`flex items-center justify-between gap-2 px-3 py-1.5 border-b ${tabBarBg}`}>
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none min-w-0">
              {categories.map((cat) => {
                const Icon = cat.icon;
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCategory(cat.id);
                      playCachedAudio('/sounds/ui/click_soft.wav', false, 0.22);
                    }}
                    className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive ? tabActive : tabIdle
                    }`}
                  >
                    <Icon size={12} />
                    <span>{cat.name}</span>
                    <span
                      className={`text-[9.5px] font-mono tabular-nums ${
                        isActive ? 'text-white/80' : metaColor
                      }`}
                    >
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {hasActiveMask && (
                <div
                  className={`flex items-center rounded-lg border text-[10px] font-medium whitespace-nowrap transition-colors overflow-hidden ${
                    selectedFaceOverlay === 'mask' ? activeChipCls : clearBtnCls
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectFaceOverlay(selectedFaceOverlay === 'mask' ? null : 'mask')}
                    className="px-2 py-1 cursor-pointer max-w-[100px] truncate"
                    title={`Select mask: ${settings.faceMaskName || 'Active'}`}
                  >
                    Mask
                  </button>
                  <button
                    type="button"
                    onClick={() => clearFaceOverlay('mask')}
                    className={`px-1.5 py-1 border-l cursor-pointer hover:text-red-400 ${
                      t.isLight ? 'border-slate-200' : 'border-white/10'
                    }`}
                    title={`Remove mask: ${settings.faceMaskName || 'Active'}`}
                    aria-label="Remove face mask"
                  >
                    <X size={10} />
                  </button>
                </div>
              )}
              {hasActiveBeauty && (
                <div
                  className={`flex items-center rounded-lg border text-[10px] font-medium whitespace-nowrap transition-colors overflow-hidden ${
                    selectedFaceOverlay === 'beauty' ? activeChipCls : clearBtnCls
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectFaceOverlay(selectedFaceOverlay === 'beauty' ? null : 'beauty')}
                    className="px-2 py-1 cursor-pointer"
                    title={`Select beauty filter: ${settings.faceBeautyName || 'Active'}`}
                  >
                    Beauty
                  </button>
                  <button
                    type="button"
                    onClick={() => clearFaceOverlay('beauty')}
                    className={`px-1.5 py-1 border-l cursor-pointer hover:text-red-400 ${
                      t.isLight ? 'border-slate-200' : 'border-white/10'
                    }`}
                    title={`Remove beauty filter: ${settings.faceBeautyName || 'Active'}`}
                    aria-label="Remove beauty filter"
                  >
                    <X size={10} />
                  </button>
                </div>
              )}
              {hasActivePaint && (
                <div
                  className={`flex items-center rounded-lg border text-[10px] font-medium whitespace-nowrap transition-colors overflow-hidden ${
                    selectedFaceOverlay === 'paint' ? activeChipCls : clearBtnCls
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectFaceOverlay(selectedFaceOverlay === 'paint' ? null : 'paint')}
                    className="px-2 py-1 cursor-pointer"
                    title="Select UV face paint layer"
                  >
                    Paint
                  </button>
                  <button
                    type="button"
                    onClick={() => clearFaceOverlay('paint')}
                    className={`px-1.5 py-1 border-l cursor-pointer hover:text-red-400 ${
                      t.isLight ? 'border-slate-200' : 'border-white/10'
                    }`}
                    title="Remove UV face paint"
                    aria-label="Remove UV face paint"
                  >
                    <X size={10} />
                  </button>
                </div>
              )}
              <div className="relative w-36 sm:w-44 shrink-0">
                <Search
                  size={12}
                  className={`absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${metaColor}`}
                />
                <input
                  type="text"
                  placeholder="Search assets..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-full border rounded-lg pl-7 pr-6 py-1 text-[11px] focus:outline-none transition-colors ${inputCls}`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className={`absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer ${metaColor}`}
                    aria-label="Clear search"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* One-Click Horizontal Asset Shelf */}
          <div className="h-[132px] overflow-x-auto overflow-y-hidden px-3 py-2 flex items-center gap-2.5 scrollbar-thin">
            {activeAssets.length === 0 ? (
              <div className={`flex-1 flex items-center justify-center text-xs ${metaColor}`}>
                No assets match “{searchQuery}”
              </div>
            ) : (
              activeAssets.map((asset) => {
                const canDrag = asset.sourceType !== 'faceMask' && asset.sourceType !== 'beauty';
                return (
                  <button
                    key={asset.id}
                    type="button"
                    draggable={canDrag}
                    onDragStart={(e) => {
                      if (!canDrag) return;
                      setIsDraggableDragging(true);
                      e.dataTransfer.setData(
                        'application/json',
                        JSON.stringify({
                          type: asset.type === 'face-asset' ? 'model' : asset.type,
                          name: asset.name,
                          url: asset.url,
                          primitiveType: asset.raw?.type,
                          properties: asset.raw?.__previewProps || asset.raw?.properties,
                        })
                      );
                    }}
                    onDragEnd={() => setIsDraggableDragging(false)}
                    onClick={() => spawnAssetIntoScene(asset)}
                    className={`group relative w-[128px] h-[112px] shrink-0 rounded-xl border p-1.5 flex flex-col justify-between text-left transition-colors cursor-pointer ${
                      asset.isApplied ? cardAppliedCls : cardIdleCls
                    }`}
                    title={
                      asset.sourceType === 'faceMask' || asset.sourceType === 'beauty'
                        ? `Click to ${asset.isApplied ? 'remove' : 'apply'} "${asset.name}"`
                        : `Click to fit "${asset.name}" onto face`
                    }
                  >
                    {/* Thumbnail well */}
                    <div className={`relative w-full h-[66px] rounded-lg border flex items-center justify-center overflow-hidden ${thumbWellBg}`}>
                      {asset.thumbnailUrl || (asset.url && asset.type === 'model') ? (
                        <ModelThumbnailPreview
                          thumbnailUrl={asset.thumbnailUrl}
                          modelUrl={asset.url}
                          alt={asset.name}
                          className="w-full h-full object-contain p-1 transition-transform duration-150 group-hover:scale-105"
                          fallbackIcon={asset.icon}
                        />
                      ) : (
                        <span className="text-2xl select-none">{asset.icon}</span>
                      )}

                      {/* Active check or hover plus action */}
                      {asset.isApplied ? (
                        <span
                          className={`absolute top-1 right-1 w-5 h-5 rounded-md flex items-center justify-center ${
                            t.isLight ? 'bg-[#1D4ED8] text-white' : 'bg-[#2563EB] text-white'
                          }`}
                        >
                          <Check size={11} strokeWidth={3} />
                        </span>
                      ) : (
                        <span
                          className={`absolute top-1 right-1 w-5 h-5 rounded-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity ${
                            t.isLight ? 'bg-[#1D4ED8] text-white' : 'bg-[#2563EB] text-white'
                          }`}
                        >
                          <Plus size={12} strokeWidth={2.5} />
                        </span>
                      )}
                    </div>

                    {/* Clean two-line label with zero-pill metadata */}
                    <div className="min-w-0 px-0.5">
                      <div className="text-[11px] font-semibold truncate leading-tight">
                        {asset.name}
                      </div>
                      <div className={`text-[9.5px] font-mono tabular-nums truncate leading-tight mt-0.5 ${metaColor}`}>
                        {asset.isApplied ? 'Active · Click to clear' : asset.metaText}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
