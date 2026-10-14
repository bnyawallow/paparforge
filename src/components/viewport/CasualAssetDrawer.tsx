import React, { useState, useMemo } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { SceneObject } from '../../types';
import { 
  Building2, 
  Armchair, 
  TreePine, 
  Car, 
  UtensilsCrossed, 
  Cpu, 
  Shapes, 
  Sparkles, 
  MousePointerClick, 
  Folder, 
  ChevronUp, 
  ChevronDown, 
  Plus, 
  Check, 
  Search,
  Box
} from 'lucide-react';
import { 
  BUILDING_ASSETS, 
  FURNITURE_ASSETS, 
  NATURE_ASSETS, 
  VEHICLES_ASSETS, 
  FOOD_UTENSIL_ASSETS, 
  ELECTRONICS_ASSETS 
} from '../../lib/assets';
import { ARCHITECTURAL_ASSETS } from '../../lib/architecturalAssets';
import { PRIMITIVE_TEMPLATES, PrimitiveTemplate } from '../../lib/primitiveTemplates';
import { SPLINE_3D_ICONS } from './Spline3DIconRenderer';
import { BUTTON_TEMPLATES, ButtonTemplate } from '../../lib/buttonTemplates';
import { playCachedAudio } from '../../lib/audioManager';

type CasualCategory = 
  | 'architecture'
  | 'furniture'
  | 'nature'
  | 'vehicles'
  | 'food'
  | 'electronics'
  | 'shapes'
  | 'icons'
  | 'buttons';

interface CategoryItem {
  id: CasualCategory;
  name: string;
  icon: any;
  count: number;
}

export function CasualAssetDrawer() {
  const isPreviewMode = useEditorStore(state => state.isPreviewMode);
  const editorMode = useEditorStore(state => state.editorMode);
  const surfaceSnapEnabled = useEditorStore(state => state.surfaceSnapEnabled);
  const gridSnapEnabled = useEditorStore(state => state.gridSnapEnabled);
  const gridSnapIncrement = useEditorStore(state => state.gridSnapIncrement || 0.5);
  const addObject = useEditorStore(state => state.addObject);
  const selectObject = useEditorStore(state => state.selectObject);
  const setIsDraggableDragging = useEditorStore(state => state.setIsDraggableDragging);
  const objects = useEditorStore(state => state.objects);

  const [activeCategory, setActiveCategory] = useState<CasualCategory>('furniture');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Categories list with counts
  const categories: CategoryItem[] = useMemo(() => [
    { id: 'furniture', name: 'Furniture', icon: Armchair, count: FURNITURE_ASSETS.length },
    { id: 'nature', name: 'Nature', icon: TreePine, count: NATURE_ASSETS.length },
    { id: 'architecture', name: 'Structures', icon: Building2, count: ARCHITECTURAL_ASSETS.length + BUILDING_ASSETS.length },
    { id: 'vehicles', name: 'Vehicles', icon: Car, count: VEHICLES_ASSETS.length },
    { id: 'food', name: 'Food & Items', icon: UtensilsCrossed, count: FOOD_UTENSIL_ASSETS.length },
    { id: 'electronics', name: 'Electronics', icon: Cpu, count: ELECTRONICS_ASSETS.length },
    { id: 'shapes', name: '3D Primitives', icon: Shapes, count: PRIMITIVE_TEMPLATES.length },
    { id: 'icons', name: '3D Icons', icon: Sparkles, count: SPLINE_3D_ICONS.length },
    { id: 'buttons', name: 'Interactive UI', icon: MousePointerClick, count: BUTTON_TEMPLATES.length },
  ], []);

  // Filtered assets for active category
  const activeAssets = useMemo(() => {
    let list: Array<{
      id: string;
      name: string;
      type: string;
      url?: string;
      thumbnailUrl?: string;
      icon?: string;
      badge?: string;
      raw?: any;
    }> = [];

    switch (activeCategory) {
      case 'furniture':
        list = FURNITURE_ASSETS.map(a => ({
          id: a.id,
          name: a.name,
          type: 'model',
          url: (a as any).modelUrl || (a as any).url || '',
          thumbnailUrl: a.thumbnailUrl,
          icon: a.icon || '🪑',
          badge: 'FURNITURE',
          raw: a
        }));
        break;
      case 'nature':
        list = NATURE_ASSETS.map(a => ({
          id: a.id,
          name: a.name,
          type: 'model',
          url: (a as any).modelUrl || (a as any).url || '',
          thumbnailUrl: a.thumbnailUrl,
          icon: a.icon || '🌳',
          badge: 'NATURE',
          raw: a
        }));
        break;
      case 'architecture':
        const combinedArch = [...ARCHITECTURAL_ASSETS, ...BUILDING_ASSETS];
        list = combinedArch.map(a => ({
          id: a.id,
          name: a.name,
          type: 'model',
          url: (a as any).modelUrl || (a as any).url || '',
          thumbnailUrl: a.thumbnailUrl,
          icon: a.icon || '🏛️',
          badge: 'STRUCTURE',
          raw: a
        }));
        break;
      case 'vehicles':
        list = VEHICLES_ASSETS.map(a => ({
          id: a.id,
          name: a.name,
          type: 'model',
          url: (a as any).modelUrl || (a as any).url || '',
          thumbnailUrl: a.thumbnailUrl,
          icon: a.icon || '🚗',
          badge: 'VEHICLE',
          raw: a
        }));
        break;
      case 'food':
        list = FOOD_UTENSIL_ASSETS.map(a => ({
          id: a.id,
          name: a.name,
          type: 'model',
          url: (a as any).modelUrl || (a as any).url || '',
          thumbnailUrl: a.thumbnailUrl,
          icon: a.icon || '🍕',
          badge: 'FOOD',
          raw: a
        }));
        break;
      case 'electronics':
        list = ELECTRONICS_ASSETS.map(a => ({
          id: a.id,
          name: a.name,
          type: 'model',
          url: (a as any).modelUrl || (a as any).url || '',
          thumbnailUrl: a.thumbnailUrl,
          icon: a.icon || '📱',
          badge: 'TECH',
          raw: a
        }));
        break;
      case 'shapes':
        list = PRIMITIVE_TEMPLATES.map(p => ({
          id: p.id,
          name: p.name,
          type: 'primitive',
          icon: p.icon || '🔷',
          badge: p.type.toUpperCase(),
          raw: p
        }));
        break;
      case 'icons':
        list = SPLINE_3D_ICONS.map(i => ({
          id: i.id,
          name: i.name,
          type: 'icon',
          icon: '✨',
          badge: '3D ICON',
          raw: i
        }));
        break;
      case 'buttons':
        list = BUTTON_TEMPLATES.map(b => ({
          id: b.id,
          name: b.name,
          type: 'button',
          icon: '🔘',
          badge: 'UI BUTTON',
          raw: b
        }));
        break;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return list.filter(a => a.name.toLowerCase().includes(q) || (a.badge && a.badge.toLowerCase().includes(q)));
    }

    return list;
  }, [activeCategory, searchQuery]);

  // Spawn an asset directly into the 3D scene (Z-up convention)
  const spawnAssetIntoScene = (asset: any) => {
    const imageTarget = Object.values(objects).find(o => o.type === 'imageTarget');
    const parentId = imageTarget ? imageTarget.id : null;

    let posX = 0;
    let posY = 0;
    let posZ = 0;

    // Apply surface snapping if enabled
    if (surfaceSnapEnabled) {
      posZ = 0.5; // Set base resting on ground
    }

    if (gridSnapEnabled) {
      posX = Math.round(posX / gridSnapIncrement) * gridSnapIncrement;
      posY = Math.round(posY / gridSnapIncrement) * gridSnapIncrement;
    }

    let newObj: SceneObject;

    if (asset.type === 'model') {
      const modelUrl = asset.url || asset.raw?.modelUrl || '';
      if (typeof asset.raw?.createObject === 'function') {
        const created = asset.raw.createObject(crypto.randomUUID(), 5.0);
        newObj = {
          ...created,
          position: [posX, posY, posZ],
          rotation: [0, 0, 0], // App convention: instantiated Z-up
          parentId: parentId,
          properties: {
            ...created.properties,
            url: modelUrl || created.properties?.url
          }
        };
      } else {
        newObj = {
          id: crypto.randomUUID(),
          name: asset.name.split('.')[0],
          type: 'model',
          position: [posX, posY, posZ],
          rotation: [0, 0, 0], // Normalized Z-up convention
          scale: [1, 1, 1],
          visible: true,
          children: [],
          parentId: parentId,
          properties: {
            url: modelUrl
          }
        };
      }
    } else if (asset.type === 'primitive') {
      const prim = asset.raw as PrimitiveTemplate;
      newObj = {
        id: crypto.randomUUID(),
        name: prim.name,
        type: prim.type as any,
        position: [posX, posY, posZ],
        rotation: [0, 0, 0], // Normalized Z-up convention
        scale: prim.scale || [1, 1, 1],
        visible: true,
        children: [],
        parentId: parentId,
        properties: {
          ...prim.properties
        }
      };
    } else if (asset.type === 'icon') {
      newObj = {
        id: crypto.randomUUID(),
        name: asset.name,
        type: 'icon',
        position: [posX, posY, posZ],
        rotation: [0, 0, 0],
        scale: [0.8, 0.8, 0.8],
        visible: true,
        children: [],
        parentId: parentId,
        properties: {
          iconType: asset.raw.iconType || 'Sparkles',
          iconName: asset.name,
          color: asset.raw.color || '#38bdf8'
        }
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
        parentId: parentId,
        properties: {
          ...btn
        }
      };
    } else {
      return;
    }

    addObject(newObj, parentId || undefined);
    selectObject(newObj.id);
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    useEditorStore.getState().addToast(`Added "${newObj.name}" to scene!`);
  };

  if (isPreviewMode || editorMode !== 'casual') {
    return null;
  }

  return (
    <div className="absolute bottom-0 inset-x-0 z-30 pointer-events-auto flex flex-col select-none transition-all duration-300">
      {/* Toggle Pill Tab */}
      <div className="flex justify-center -mb-px">
        <button
          onClick={() => setIsCollapsed(prev => !prev)}
          className="flex items-center gap-1.5 px-4 py-1.5 bg-[#14141B]/95 hover:bg-[#1C1C24] text-gray-200 hover:text-white border-t border-x border-white/15 rounded-t-2xl shadow-xl backdrop-blur-xl text-xs font-bold transition-all cursor-pointer group active:scale-95 ring-1 ring-black/40"
          title={isCollapsed ? "Expand Casual Asset Shelf" : "Minimize Shelf"}
        >
          <Box size={13} className="text-amber-400 group-hover:scale-110 transition-transform" />
          <span>3D Library</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/10 font-mono text-gray-300">
            {activeAssets.length}
          </span>
          {isCollapsed ? (
            <ChevronUp size={14} className="text-gray-400" />
          ) : (
            <ChevronDown size={14} className="text-gray-400" />
          )}
        </button>
      </div>

      {/* Main Drawer Body */}
      {!isCollapsed && (
        <div className="h-48 sm:h-52 bg-[#101016]/96 border-t border-white/15 backdrop-blur-2xl shadow-2xl flex flex-col overflow-hidden">
          {/* Top Search & Filter Bar */}
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/10 bg-black/30 gap-2 shrink-0">
            <div className="flex items-center gap-2 flex-1 max-w-xs">
              <div className="relative w-full">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search 3D items..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-[#181822] border border-white/10 rounded-xl pl-7 pr-3 py-1 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-400/60 transition-colors"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-[10px] text-gray-400 font-medium">
              <span className="hidden sm:inline">Tip: Drag into 3D scene or tap to place</span>
              {surfaceSnapEnabled && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30">
                  🧲 Surface Snapped
                </span>
              )}
            </div>
          </div>

          {/* Dual Column Layout: Left Category Folders, Right Wide Shelf */}
          <div className="flex flex-1 overflow-hidden">
            {/* Left Folders Column */}
            <div className="w-36 sm:w-44 border-r border-white/10 bg-black/20 overflow-y-auto p-1.5 flex flex-col gap-1 scrollbar-none shrink-0">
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
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                        : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Icon size={14} className={isActive ? 'text-amber-400 shrink-0' : 'text-gray-400 shrink-0'} />
                      <span className="truncate">{cat.name}</span>
                    </div>
                    <span className="text-[10px] font-mono opacity-60">
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right Wide Asset Preview Shelf */}
            <div className="flex-1 overflow-x-auto overflow-y-hidden p-2 flex items-center gap-2.5 scrollbar-thin">
              {activeAssets.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-500 text-xs py-8">
                  <span>No items found matching "{searchQuery}"</span>
                </div>
              ) : (
                activeAssets.map((asset) => (
                  <div
                    key={asset.id}
                    draggable={true}
                    onDragStart={(e) => {
                      setIsDraggableDragging(true);
                      e.dataTransfer.setData('application/json', JSON.stringify({
                        type: asset.type,
                        name: asset.name,
                        url: asset.url,
                        primitiveType: asset.raw?.type,
                        properties: asset.raw?.properties,
                        iconType: asset.raw?.iconType,
                        color: asset.raw?.color
                      }));
                    }}
                    onDragEnd={() => {
                      setIsDraggableDragging(false);
                    }}
                    onClick={() => spawnAssetIntoScene(asset)}
                    className="w-28 sm:w-32 h-36 bg-[#16161F] hover:bg-[#1F1F2C] border border-white/10 hover:border-amber-400/50 rounded-2xl p-2 flex flex-col items-center justify-between cursor-grab active:cursor-grabbing transition-all hover:scale-105 active:scale-95 group shrink-0 shadow-lg relative overflow-hidden select-none"
                    title={`Click to place "${asset.name}" or drag directly into 3D scene`}
                  >
                    {/* Badge */}
                    <div className="w-full flex items-center justify-between">
                      <span className="text-[8px] font-mono font-bold uppercase text-gray-400 bg-white/5 px-1.5 py-0.5 rounded-md truncate max-w-[80px]">
                        {asset.badge}
                      </span>
                      <div className="w-5 h-5 rounded-full bg-white/5 group-hover:bg-amber-500 text-gray-400 group-hover:text-black flex items-center justify-center transition-colors">
                        <Plus size={11} className="stroke-[3]" />
                      </div>
                    </div>

                    {/* Preview Image or Icon */}
                    <div className="w-16 h-16 flex items-center justify-center relative">
                      {asset.thumbnailUrl ? (
                        <img
                          src={asset.thumbnailUrl}
                          alt={asset.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain drop-shadow-md group-hover:scale-110 transition-transform"
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                            const fallback = e.currentTarget.parentElement?.querySelector('.casual-fallback') as HTMLElement | null;
                            if (fallback) fallback.style.display = 'flex';
                          }}
                        />
                      ) : null}
                      <div
                        className="casual-fallback w-full h-full flex items-center justify-center text-3xl select-none"
                        style={{ display: asset.thumbnailUrl ? 'none' : 'flex' }}
                      >
                        {asset.icon}
                      </div>
                    </div>

                    {/* Title */}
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
