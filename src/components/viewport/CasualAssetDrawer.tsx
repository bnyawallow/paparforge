import React, { useState, useMemo } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { SceneObject } from '../../types';
import {
  TreePine,
  Car,
  UtensilsCrossed,
  Cpu,
  Shapes,
  Sparkles,
  MousePointerClick,
  ChevronUp,
  ChevronDown,
  Plus,
  Search,
  Box,
  Smile,
  ShoppingBag,
  Wrench,
  Home,
} from 'lucide-react';
import {
  VERIFIED_GLB_ASSETS,
  VerifiedGlbAsset,
} from '../../lib/assets/verifiedCatalog';
import { PRIMITIVE_TEMPLATES, PrimitiveTemplate } from '../../lib/primitiveTemplates';
import { BUTTON_TEMPLATES, ButtonTemplate } from '../../lib/buttonTemplates';
import { playCachedAudio } from '../../lib/audioManager';
import { FACE_STICKER_CATALOG } from '../../lib/face/faceStickerCatalog';
import { STUDIO_HEAD_WIDTH_METERS } from '../../lib/face/faceLandmarks';
import { ModelThumbnailPreview } from '../assets/ModelThumbnailPreview';

type DockCategory =
  | 'all_models'
  | 'face'
  | 'retail'
  | 'nature'
  | 'vehicles'
  | 'electronics'
  | 'household'
  | 'food'
  | 'industrial'
  | 'shapes'
  | 'buttons';

interface CategoryItem {
  id: DockCategory;
  name: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  count: number;
}

interface DockAssetEntry {
  id: string;
  name: string;
  type: 'model' | 'face' | 'primitive' | 'button';
  url?: string;
  thumbnailUrl?: string;
  icon?: string;
  badge?: string;
  raw?: any;
}

function toModelEntry(a: VerifiedGlbAsset): DockAssetEntry {
  return {
    id: a.id,
    name: a.name,
    type: 'model',
    url: a.modelUrl,
    thumbnailUrl: a.thumbnailUrl,
    icon: a.icon || '📦',
    badge: a.sizeLabel,
    raw: a,
  };
}

export function CasualAssetDrawer() {
  const isPreviewMode = useEditorStore((state) => state.isPreviewMode);
  const trackingMode = useEditorStore((state) => state.settings.trackingMode);
  const surfaceSnapEnabled = useEditorStore((state) => state.surfaceSnapEnabled);
  const gridSnapEnabled = useEditorStore((state) => state.gridSnapEnabled);
  const gridSnapIncrement = useEditorStore((state) => state.gridSnapIncrement || 0.5);
  const addObject = useEditorStore((state) => state.addObject);
  const selectObject = useEditorStore((state) => state.selectObject);
  const setIsDraggableDragging = useEditorStore((state) => state.setIsDraggableDragging);
  const objects = useEditorStore((state) => state.objects);

  const [activeCategory, setActiveCategory] = useState<DockCategory>(
    trackingMode === 'face' ? 'face' : 'all_models'
  );
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  React.useEffect(() => {
    if (trackingMode === 'face') {
      setActiveCategory('face');
    }
  }, [trackingMode]);

  const byCat = useMemo(() => {
    const faceModels = VERIFIED_GLB_ASSETS.filter((a) => a.category === 'Face Tracking & Masks');
    const retail = VERIFIED_GLB_ASSETS.filter((a) => a.category === 'Advertising & Retail');
    const nature = VERIFIED_GLB_ASSETS.filter((a) => a.category === 'Nature & Outdoor');
    const vehicles = VERIFIED_GLB_ASSETS.filter((a) => a.category === 'Vehicles');
    const electronics = VERIFIED_GLB_ASSETS.filter((a) => a.category === 'Electronics');
    const household = VERIFIED_GLB_ASSETS.filter((a) => a.category === 'Household');
    const food = VERIFIED_GLB_ASSETS.filter((a) => a.category === 'Realistic Food & Utensils');
    const industrial = VERIFIED_GLB_ASSETS.filter((a) => a.category === 'Machines & Industrial');
    return { faceModels, retail, nature, vehicles, electronics, household, food, industrial };
  }, []);

  // Only show categories that contain real verified assets
  const categories: CategoryItem[] = useMemo(() => {
    const list: CategoryItem[] = [
      { id: 'all_models', name: 'Verified GLBs', icon: Sparkles, count: VERIFIED_GLB_ASSETS.length },
      { id: 'face', name: 'Face AR', icon: Smile, count: byCat.faceModels.length + FACE_STICKER_CATALOG.length },
      { id: 'retail', name: 'Retail & Props', icon: ShoppingBag, count: byCat.retail.length },
      { id: 'nature', name: 'Nature', icon: TreePine, count: byCat.nature.length },
      { id: 'vehicles', name: 'Vehicles', icon: Car, count: byCat.vehicles.length },
      { id: 'electronics', name: 'Electronics', icon: Cpu, count: byCat.electronics.length },
      { id: 'household', name: 'Household', icon: Home, count: byCat.household.length },
      { id: 'food', name: 'Food & Drink', icon: UtensilsCrossed, count: byCat.food.length },
      { id: 'industrial', name: 'Industrial', icon: Wrench, count: byCat.industrial.length },
      { id: 'shapes', name: 'Primitives', icon: Shapes, count: PRIMITIVE_TEMPLATES.length },
      { id: 'buttons', name: 'UI Buttons', icon: MousePointerClick, count: BUTTON_TEMPLATES.length },
    ];
    return list.filter((c) => c.count > 0);
  }, [byCat]);

  const activeAssets = useMemo(() => {
    let list: DockAssetEntry[] = [];

    switch (activeCategory) {
      case 'all_models':
        list = VERIFIED_GLB_ASSETS.map(toModelEntry);
        break;
      case 'face':
        list = [
          ...byCat.faceModels.map(toModelEntry),
          ...FACE_STICKER_CATALOG.map((a) => ({
            id: a.id,
            name: a.name,
            type: 'face' as const,
            thumbnailUrl: a.thumbnailUrl,
            icon: a.icon || '✨',
            badge: a.badge || 'STICKER',
            raw: a,
          })),
        ];
        break;
      case 'retail':
        list = byCat.retail.map(toModelEntry);
        break;
      case 'nature':
        list = byCat.nature.map(toModelEntry);
        break;
      case 'vehicles':
        list = byCat.vehicles.map(toModelEntry);
        break;
      case 'electronics':
        list = byCat.electronics.map(toModelEntry);
        break;
      case 'household':
        list = byCat.household.map(toModelEntry);
        break;
      case 'food':
        list = byCat.food.map(toModelEntry);
        break;
      case 'industrial':
        list = byCat.industrial.map(toModelEntry);
        break;
      case 'shapes':
        list = PRIMITIVE_TEMPLATES.map((p) => ({
          id: p.id,
          name: p.name,
          type: 'primitive' as const,
          icon: p.icon,
          badge: p.badge,
          raw: p,
        }));
        break;
      case 'buttons':
        list = BUTTON_TEMPLATES.map((b) => ({
          id: b.id,
          name: b.name,
          type: 'button' as const,
          icon: '◉',
          badge: 'BUTTON',
          raw: b,
        }));
        break;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return list.filter(
        (a) => a.name.toLowerCase().includes(q) || (a.badge && a.badge.toLowerCase().includes(q))
      );
    }

    return list;
  }, [activeCategory, searchQuery, byCat]);

  const spawnAssetIntoScene = (asset: DockAssetEntry) => {
    const imageTarget = Object.values(objects).find((o) => o.type === 'imageTarget');
    const parentId = imageTarget ? imageTarget.id : null;

    let posX = 0;
    let posY = 0;
    let posZ = surfaceSnapEnabled ? 0.5 : 0;

    if (gridSnapEnabled) {
      posX = Math.round(posX / gridSnapIncrement) * gridSnapIncrement;
      posY = Math.round(posY / gridSnapIncrement) * gridSnapIncrement;
    }

    if (asset.type === 'face' && typeof asset.raw?.createObject === 'function') {
      const faceObj: SceneObject = asset.raw.createObject(crypto.randomUUID(), STUDIO_HEAD_WIDTH_METERS);
      addObject(faceObj);
      selectObject(faceObj.id);
      playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
      useEditorStore.getState().addToast(`Added "${faceObj.name}" (${faceObj.properties?.faceAnchor || 'head'})`);
      return;
    }

    let newObj: SceneObject;

    if (asset.type === 'model' && asset.raw) {
      const created: SceneObject = asset.raw.createObject(crypto.randomUUID());
      newObj = {
        ...created,
        position: created.properties?.isFaceWearable ? [0, 0.14, 0.04] : [posX, posY, posZ],
        parentId,
      };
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
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    useEditorStore.getState().addToast(`Added "${newObj.name}"`);
  };

  if (isPreviewMode) {
    return null;
  }

  return (
    <div className="absolute bottom-0 inset-x-0 z-30 pointer-events-none flex flex-col select-none transition-all duration-200">
      {/* Compact Studio Toggle Tab */}
      <div className="flex justify-center -mb-px pointer-events-auto">
        <button
          onClick={() => setIsCollapsed((prev) => !prev)}
          className="flex items-center gap-1.5 px-3.5 py-1 bg-[#141418]/95 hover:bg-[#1c1c23] text-zinc-200 hover:text-white border-t border-x border-white/12 rounded-t-xl shadow-lg text-[11px] font-medium transition-colors cursor-pointer"
          title={isCollapsed ? 'Open Asset Dock' : 'Collapse Asset Dock'}
        >
          <Box size={12} className="text-indigo-400" />
          <span>Assets</span>
          <span className="text-[10px] px-1.5 rounded bg-white/8 font-mono tabular-nums text-zinc-400">
            {activeAssets.length}
          </span>
          {isCollapsed ? (
            <ChevronUp size={13} className="text-zinc-400" />
          ) : (
            <ChevronDown size={13} className="text-zinc-400" />
          )}
        </button>
      </div>

      {/* Main Asset Dock Body */}
      {!isCollapsed && (
        <div className="h-44 sm:h-48 bg-[#101014]/97 border-t border-white/12 shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
          {/* Top Search & Filter Bar */}
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/8 bg-black/25 gap-2 shrink-0">
            <div className="flex items-center gap-2 flex-1 max-w-xs">
              <div className="relative w-full">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search verified GLBs & primitives..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-[#181822] border border-white/10 rounded-lg pl-7 pr-3 py-1 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-400/60 transition-colors"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-[10px] text-zinc-400 font-medium">
              <span className="hidden sm:inline tabular-nums">Mobile AR ready · All GLBs ≤ 2 MB</span>
              {surfaceSnapEnabled && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-medium border border-emerald-500/30">
                  Surface Snap
                </span>
              )}
            </div>
          </div>

          {/* Dual Column Layout: Left Category Folders, Right Asset Shelf */}
          <div className="flex flex-1 overflow-hidden">
            <div className="w-36 sm:w-44 border-r border-white/10 bg-black/20 overflow-y-auto p-1.5 flex flex-col gap-0.5 scrollbar-none shrink-0">
              {categories.map((cat) => {
                const Icon = cat.icon;
                const isActive = activeCategory === cat.id;

                return (
                  <button
                    key={cat.id}
                    onClick={() => {
                      setActiveCategory(cat.id);
                      playCachedAudio('/sounds/ui/click_soft.wav', false, 0.25);
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/40'
                        : 'text-zinc-400 hover:text-white hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Icon size={13} className={isActive ? 'text-indigo-300 shrink-0' : 'text-zinc-500 shrink-0'} />
                      <span className="truncate">{cat.name}</span>
                    </div>
                    <span className="text-[10px] font-mono tabular-nums opacity-60">
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-x-auto overflow-y-hidden p-2 flex items-center gap-2 scrollbar-thin">
              {activeAssets.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 text-xs py-8">
                  <span>No items matching "{searchQuery}"</span>
                </div>
              ) : (
                activeAssets.map((asset) => (
                  <div
                    key={asset.id}
                    draggable
                    onDragStart={(e) => {
                      setIsDraggableDragging(true);
                      e.dataTransfer.setData(
                        'application/json',
                        JSON.stringify({
                          type: asset.type,
                          name: asset.name,
                          url: asset.url,
                          primitiveType: asset.raw?.type,
                          properties: asset.raw?.properties,
                        })
                      );
                    }}
                    onDragEnd={() => setIsDraggableDragging(false)}
                    onClick={() => spawnAssetIntoScene(asset)}
                    className="w-28 sm:w-32 h-36 bg-[#16161d] hover:bg-[#1e1e28] border border-white/10 hover:border-indigo-400/50 rounded-xl p-2 flex flex-col items-center justify-between cursor-grab active:cursor-grabbing transition-all group shrink-0 shadow-lg relative overflow-hidden select-none"
                    title={`Click to add "${asset.name}" or drag into scene`}
                  >
                    <div className="w-full flex items-center justify-between">
                      <span className="text-[8.5px] font-mono tabular-nums font-semibold uppercase text-zinc-400 bg-white/5 px-1.5 py-0.5 rounded truncate max-w-[82px]">
                        {asset.badge}
                      </span>
                      <div className="w-5 h-5 rounded-full bg-white/5 group-hover:bg-indigo-500 text-zinc-400 group-hover:text-white flex items-center justify-center transition-colors">
                        <Plus size={11} className="stroke-[2.5]" />
                      </div>
                    </div>

                    <div className="w-16 h-16 flex items-center justify-center relative">
                      {asset.thumbnailUrl || (asset.type === 'model' && asset.url) ? (
                        <ModelThumbnailPreview
                          thumbnailUrl={asset.thumbnailUrl}
                          modelUrl={asset.type === 'model' ? asset.url : undefined}
                          alt={asset.name}
                          className="w-full h-full object-contain drop-shadow-md group-hover:scale-110 transition-transform"
                          fallbackIcon={asset.icon}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-2xl font-light text-indigo-200/90 select-none">
                          {asset.icon}
                        </div>
                      )}
                    </div>

                    <div className="w-full text-center">
                      <span className="text-[11px] font-semibold text-gray-200 group-hover:text-white truncate block">
                        {asset.name}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
