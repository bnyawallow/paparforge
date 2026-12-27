import React from 'react';
import { FolderOpen, ArrowRight, Package } from 'lucide-react';
import { OFFICIAL_ASSET_CATALOG, CatalogAssetItem } from '../../lib/assets/catalog';
import { CategoryTab } from './assetTypes';

export const CATEGORY_TO_KENNEY_PACKS: Partial<Record<CategoryTab, string[]>> = {
  buildings: ['kenney-building-kit', 'kenney-city-suburban', 'kenney-city-industrial', 'kenney-castle-kit'],
  vehicles: ['kenney-car-kit', 'kenney-space-kit'],
  food: ['kenney-food-kit'],
  furniture: ['kenney-furniture-kit'],
  nature: ['kenney-nature-kit'],
  machines: ['kenney-city-industrial', 'kenney-space-kit', 'kenney-platformer-kit'],
  architecture: [
    'kenney-furniture-kit',
    'kenney-nature-kit',
    'kenney-building-kit',
    'kenney-city-suburban',
    'kenney-city-industrial',
    'kenney-car-kit',
    'kenney-food-kit',
    'kenney-space-kit',
    'kenney-castle-kit',
    'kenney-platformer-kit',
  ],
  'ui-kits': ['kenney-ui-pack', 'kenney-input-prompts', 'kenney-game-icons'],
  elements: ['kenney-game-icons', 'kenney-ui-pack', 'kenney-input-prompts'],
  buttons: ['kenney-ui-pack', 'kenney-input-prompts'],
};

export const ALL_KENNEY_PACKS: CatalogAssetItem[] = OFFICIAL_ASSET_CATALOG.filter(
  (a) => a.source === 'Kenney' && a.isPack
);

export function getKenneyPacksForTab(tab: CategoryTab): CatalogAssetItem[] {
  const ids = CATEGORY_TO_KENNEY_PACKS[tab];
  if (!ids || ids.length === 0) return ALL_KENNEY_PACKS;
  return ids
    .map((id) => ALL_KENNEY_PACKS.find((p) => p.id === id))
    .filter((p): p is CatalogAssetItem => Boolean(p));
}

interface KenneyQuickSwitcherProps {
  tab?: CategoryTab;
  activePackId?: string | null;
  onSelectPack: (packId: string) => void;
  onViewAllKenney?: () => void;
  compact?: boolean;
}

export function KenneyQuickSwitcher({
  tab = 'catalog',
  activePackId = null,
  onSelectPack,
  onViewAllKenney,
  compact = false,
}: KenneyQuickSwitcherProps) {
  const packs = getKenneyPacksForTab(tab);
  if (packs.length === 0) return null;

  return (
    <div
      className={`rounded-xl border border-cyan-500/20 bg-[#12151e]/90 ${
        compact ? 'px-3 py-2' : 'p-3'
      } flex flex-col gap-2`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-5 h-5 rounded-md bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300 shrink-0">
            <Package size={12} />
          </div>
          <span className="text-[11px] font-semibold text-zinc-100 truncate">
            Kenney.nl CC0 Kits
          </span>
          <span className="text-[10px] font-mono text-zinc-400 tabular-nums shrink-0">
            {packs.reduce((sum, p) => sum + (p.packCount || 0), 0).toLocaleString()} assets
          </span>
        </div>

        {onViewAllKenney && (
          <button
            type="button"
            onClick={onViewAllKenney}
            className="text-[11px] font-medium text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
          >
            <span>All 13 Kenney Kits</span>
            <ArrowRight size={11} />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none touch-pan-x">
        {packs.map((pack) => {
          const isActive = activePackId === pack.id;
          return (
            <button
              key={pack.id}
              type="button"
              onClick={() => onSelectPack(pack.id)}
              className={`group flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-white'
                  : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 hover:border-cyan-400/40 text-zinc-200'
              }`}
              title={`Open ${pack.name} (${pack.packCount || 0} CC0 assets)`}
            >
              <img
                src={pack.thumbnail}
                alt={pack.name}
                className="w-5 h-5 rounded object-contain bg-black/50 shrink-0"
              />
              <span className="text-[11px] font-medium whitespace-nowrap">{pack.name}</span>
              <span className="text-[10px] font-mono text-cyan-300/90 tabular-nums whitespace-nowrap">
                {pack.packCount || 0}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
