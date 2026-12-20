import React, { useRef, useEffect } from 'react';
import { 
  Search, 
  X, 
  Grid3X3, 
  LayoutGrid, 
  Image as ImageIcon,
  Plus,
  Maximize2,
  PanelBottom
} from 'lucide-react';
import { CategoryTab } from './assetTypes';
import { CANVA_DOCK_CATEGORIES } from './CanvaDock';

interface CanvaHeaderProps {
  activeTab: CategoryTab;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onClearSearch: () => void;
  onOpenUpload: () => void;
  onOpenMarkerManager: () => void;
  onClose: () => void;
  density: 'comfortable' | 'compact';
  onToggleDensity: () => void;
  viewMode?: 'docked' | 'popout';
  onToggleViewMode?: () => void;
  filterChips?: string[];
  activeFilterChip?: string;
  onSelectFilterChip?: (chip: string) => void;
}

export function CanvaHeader({
  activeTab,
  searchQuery,
  onSearchChange,
  onClearSearch,
  onOpenUpload,
  onOpenMarkerManager,
  onClose,
  density,
  onToggleDensity,
  viewMode = 'docked',
  onToggleViewMode,
  filterChips = [],
  activeFilterChip = 'All',
  onSelectFilterChip,
}: CanvaHeaderProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);

  const currentCategory = CANVA_DOCK_CATEGORIES.find(c => c.id === activeTab) || {
    label: 'Assets',
    accentColor: '#3b82f6',
  };

  // Keyboard shortcut '/' to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== searchInputRef.current) {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const isDocked = viewMode === 'docked';

  return (
    <div className="border-b border-white/10 bg-[#121217] flex flex-col shrink-0 z-10 select-none">
      {/* Top action row */}
      <div className={`${isDocked ? 'min-h-11 py-1.5' : 'min-h-13 py-2'} px-3 sm:px-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3`}>
        {/* Left: Category Title */}
        <div className="flex items-center gap-2 shrink-0">
          <div 
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: currentCategory.accentColor }}
          />
          <h2 className="text-[11px] sm:text-xs font-bold tracking-wider text-white uppercase font-mono">
            {currentCategory.label}
          </h2>
        </div>

        {/* Center: Search Bar */}
        <div className="flex-1 w-full sm:w-auto order-last sm:order-none relative min-w-[150px] max-w-xl">
          <div className="relative flex items-center">
            <Search size={14} className="absolute left-3 text-gray-400 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={`Search ${currentCategory.label.toLowerCase()} or all assets...`}
              className="w-full bg-[#181820] hover:bg-[#1E1E28] focus:bg-[#1E1E28] text-xs text-white placeholder-gray-400 pl-8 pr-8 py-1.5 rounded-lg border border-white/10 focus:border-blue-500/80 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
            />
            {searchQuery && (
              <button
                onClick={onClearSearch}
                className="absolute right-2.5 text-gray-400 hover:text-white p-0.5 rounded-md hover:bg-white/10 transition-colors cursor-pointer"
                title="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Right: Quick Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            onClick={onOpenMarkerManager}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white border border-white/10 hover:border-white/20 rounded-lg text-[11px] font-medium transition-all cursor-pointer"
            title="Manage tracking marker posters & images"
          >
            <ImageIcon size={13} className="text-indigo-400" />
            <span>Markers</span>
          </button>

          <button
            onClick={onOpenUpload}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[11px] font-bold transition-all shadow-md shadow-blue-500/20 active:scale-95 cursor-pointer"
            title="Import 3D models, textures, audio or images"
          >
            <Plus size={13} />
            <span className="hidden xs:inline">Upload</span>
          </button>

          {/* Density toggle */}
          <button
            onClick={onToggleDensity}
            className="hidden xs:flex items-center justify-center p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
            title={density === 'comfortable' ? 'Switch to compact grid' : 'Switch to comfortable grid'}
          >
            {density === 'comfortable' ? <LayoutGrid size={15} /> : <Grid3X3 size={15} />}
          </button>

          {/* Pop Out / Dock toggle */}
          {onToggleViewMode && (
            <button
              onClick={onToggleViewMode}
              className="flex items-center gap-1 px-2 py-1.5 text-gray-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.12] border border-white/10 rounded-lg text-[11px] font-medium transition-colors cursor-pointer"
              title={isDocked ? 'Pop out Asset Browser as overlay window' : 'Dock Asset Browser to bottom tray'}
            >
              {isDocked ? <Maximize2 size={13} /> : <PanelBottom size={13} />}
              <span className="hidden md:inline">{isDocked ? 'Pop out' : 'Dock'}</span>
            </button>
          )}

          {/* Close */}
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors ml-0.5 shrink-0 cursor-pointer"
            title="Close asset browser (Esc)"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Filter Chips Sub-Bar */}
      {filterChips.length > 0 && onSelectFilterChip && (
        <div 
          className="px-4 py-1.5 border-t border-white/5 bg-[#0F0F14] flex items-center gap-1.5 overflow-x-auto overflow-y-hidden scrollbar-none touch-pan-x select-none"
          style={{
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none'
          }}
          onWheel={(e) => {
            if (e.currentTarget && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
        >
          {filterChips.map((chip) => {
            const isSelected = activeFilterChip === chip;
            return (
              <button
                key={chip}
                onClick={() => onSelectFilterChip(chip)}
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-white text-black font-bold shadow-sm'
                    : 'bg-white/5 text-gray-300 hover:text-white hover:bg-white/10 border border-white/5'
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
