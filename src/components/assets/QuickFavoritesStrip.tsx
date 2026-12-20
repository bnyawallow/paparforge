import React from 'react';
import { Clock, Star } from 'lucide-react';
import { VERIFIED_GLB_ASSETS } from '../../lib/assets/verifiedCatalog';
import { PRIMITIVE_TEMPLATES } from '../../lib/primitiveTemplates';

export interface QuickStripItem {
  id: string;
  name: string;
  type: string;
  thumbnail?: string;
  url?: string;
  isFavorite: boolean;
}

interface QuickFavoritesStripProps {
  favorites: Record<string, boolean>;
  recentAssets: any[];
  onSelect: (item: QuickStripItem) => void;
  onToggleFavorite: (id: string) => void;
}

export const QuickFavoritesStrip: React.FC<QuickFavoritesStripProps> = ({
  favorites,
  recentAssets,
  onSelect,
  onToggleFavorite,
}) => {
  const items: QuickStripItem[] = React.useMemo(() => {
    const seen = new Set<string>();
    const favItems: QuickStripItem[] = [];
    const recItems: QuickStripItem[] = [];

    // Resolve favorited IDs first from recents, verified GLBs, and standard primitives
    const favIds = Object.keys(favorites).filter((id) => favorites[id]);
    for (const id of favIds) {
      if (seen.has(id)) continue;
      const fromRecent = recentAssets.find((r) => r.id === id);
      if (fromRecent) {
        seen.add(id);
        favItems.push({
          id: fromRecent.id,
          name: fromRecent.name,
          type: fromRecent.type || 'Asset',
          thumbnail: typeof fromRecent.thumbnail === 'string' ? fromRecent.thumbnail : undefined,
          url: fromRecent.url,
          isFavorite: true,
        });
        continue;
      }
      const fromGlb = VERIFIED_GLB_ASSETS.find((g) => g.id === id);
      if (fromGlb) {
        seen.add(id);
        favItems.push({
          id: fromGlb.id,
          name: fromGlb.name,
          type: '3D Model',
          thumbnail: fromGlb.thumbnailUrl || undefined,
          url: fromGlb.modelUrl,
          isFavorite: true,
        });
        continue;
      }
      const fromPrim = PRIMITIVE_TEMPLATES.find((p) => p.id === id);
      if (fromPrim) {
        seen.add(id);
        favItems.push({
          id: fromPrim.id,
          name: fromPrim.name,
          type: 'Primitive',
          isFavorite: true,
        });
      }
    }

    // Then append recent items not already shown in favorites
    for (const r of recentAssets) {
      if (!r?.id || seen.has(r.id)) continue;
      seen.add(r.id);
      recItems.push({
        id: r.id,
        name: r.name,
        type: r.type || 'Asset',
        thumbnail: typeof r.thumbnail === 'string' ? r.thumbnail : undefined,
        url: r.url,
        isFavorite: Boolean(favorites[r.id]),
      });
      if (recItems.length >= 10) break;
    }

    return [...favItems.slice(0, 8), ...recItems];
  }, [favorites, recentAssets]);

  if (items.length === 0) return null;

  return (
    <div className="shrink-0 flex items-center gap-2 px-3 sm:px-4 py-1.5 bg-[#0d0d13] border-b border-white/8 overflow-x-auto scrollbar-none">
      <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-zinc-500 shrink-0 pr-1 border-r border-white/10">
        <Clock size={11} className="text-zinc-500" />
        <span className="hidden sm:inline">Quick</span>
      </div>

      <div className="flex items-center gap-1.5 min-w-0">
        {items.map((item) => (
          <div
            key={`${item.isFavorite ? 'fav' : 'rec'}-${item.id}`}
            className="group flex items-center gap-1.5 h-7 pl-1.5 pr-1 rounded-lg bg-[#15151d] hover:bg-[#1e1e29] border border-white/8 hover:border-indigo-400/40 transition-colors shrink-0"
          >
            <button
              type="button"
              onClick={() => onSelect(item)}
              className="flex items-center gap-1.5 text-[11px] text-zinc-200 hover:text-white cursor-pointer max-w-[150px]"
              title={`Insert ${item.name} · ${item.type}`}
            >
              {item.thumbnail && (item.thumbnail.startsWith('http') || item.thumbnail.startsWith('/') || item.thumbnail.startsWith('data:')) ? (
                <img
                  src={item.thumbnail}
                  alt=""
                  className="w-4 h-4 rounded object-cover shrink-0 bg-black/40"
                />
              ) : (
                <span className="w-4 h-4 rounded bg-indigo-500/15 text-indigo-300 text-[9px] font-mono flex items-center justify-center shrink-0">
                  {item.type.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="truncate font-medium">{item.name}</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(item.id);
              }}
              className="p-0.5 rounded hover:bg-white/10 text-zinc-500 hover:text-amber-300 cursor-pointer transition-colors"
              title={item.isFavorite ? 'Remove favorite' : 'Pin to favorites'}
            >
              <Star
                size={11}
                className={item.isFavorite ? 'text-amber-400 fill-amber-400' : ''}
              />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
