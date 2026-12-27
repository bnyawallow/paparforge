import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Search, 
  Download, 
  ExternalLink, 
  Sparkles, 
  Filter, 
  Check, 
  Box, 
  Eye, 
  Layers, 
  Globe, 
  Tag, 
  ShieldCheck, 
  SlidersHorizontal,
  Info,
  PackageOpen,
  Image as ImageIcon,
  Sun,
  Flame,
  X,
  ArrowLeft,
  FolderOpen,
  ChevronRight,
  Upload,
  Trash2,
  Plus
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { OFFICIAL_ASSET_CATALOG, CatalogAssetItem, createSceneObjectFromCatalogAsset, create3DTexturePlaneFromCatalogAsset } from '../../lib/assets/catalog';
import { loadKenneyPackItems, getKenneySubCategories, KENNEY_PACK_COUNTS } from '../../lib/assets/catalog/kenneyPackLoader';
import { importKenneyZipPack, loadImportedKenneyPack, clearImportedKenneyPack, ZipImportProgress } from '../../lib/assets/catalog/kenneyZipImporter';
import { downloadAssetFile } from '../../lib/assets/downloadAssetFile';
import { KenneyQuickSwitcher } from './KenneyQuickSwitcher';
import { ModelThumbnailPreview } from './ModelThumbnailPreview';
import { v4 as uuidv4 } from 'uuid';

interface CatalogBrowserProps {
  onAssetAdded?: () => void;
  externalSearchQuery?: string;
  externalFilterChip?: string;
  requestedPackId?: string | null;
  onClearRequestedPack?: () => void;
}

export function CatalogBrowser({
  onAssetAdded,
  externalSearchQuery,
  externalFilterChip,
  requestedPackId,
  onClearRequestedPack,
}: CatalogBrowserProps) {
  const { 
    addObject, 
    objects, 
    selectedObjectId, 
    selectObject,
    replaceTargetObjectId,
    replaceObjectAsset,
    setReplaceTargetObjectId,
    updateObject, 
    addToast,
    settings,
    updateSettings 
  } = useEditorStore();

  const [searchQuery, setSearchQuery] = useState(externalSearchQuery || '');
  const [selectedSource, setSelectedSource] = useState<string>('All');
  const [selectedType, setSelectedType] = useState<string>('All');
  const [selectedLicense, setSelectedLicense] = useState<string>('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [inspectItem, setInspectItem] = useState<CatalogAssetItem | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [selectedPack, setSelectedPack] = useState<CatalogAssetItem | null>(null);
  const [packSearchQuery, setPackSearchQuery] = useState('');
  const [packSubCategory, setPackSubCategory] = useState<string>('All');
  const [hydratedPackItems, setHydratedPackItems] = useState<CatalogAssetItem[]>([]);
  const [importedPackItems, setImportedPackItems] = useState<CatalogAssetItem[]>([]);
  const [packLoading, setPackLoading] = useState<boolean>(false);
  const [visibleLimit, setVisibleLimit] = useState<number>(72);
  const [zipProgress, setZipProgress] = useState<ZipImportProgress | null>(null);
  const [zipDragOver, setZipDragOver] = useState<boolean>(false);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const sources = ['All', 'Kenney', 'Quaternius', 'Poly Haven', 'Khronos', 'NASA', 'Sketchfab'];
  const categories = ['All', 'Furniture', 'Nature', 'Environment', 'Architecture', 'Character', 'Sci-Fi', 'Medieval', 'Props', 'Vehicle', 'UI', 'Materials', 'Lighting', 'Spacecraft', 'Showcase', 'Classic'];
  const types = ['All', '3D Model', 'Texture', 'HDRI', '2D Sprite', 'UI'];
  const licenses = ['All', 'CC0', 'CC-BY', 'Public Domain', 'NASA'];

  // Sync top AssetBrowser header search into Catalog & active pack search
  useEffect(() => {
    if (externalSearchQuery === undefined) return;
    setSearchQuery(externalSearchQuery);
    if (selectedPack) {
      setPackSearchQuery(externalSearchQuery);
      setVisibleLimit(72);
    }
  }, [externalSearchQuery, selectedPack]);

  // Sync top AssetBrowser header filter chips (Source / Type / License)
  useEffect(() => {
    if (!externalFilterChip) return;
    if (externalFilterChip === 'All') {
      setSelectedSource('All');
      setSelectedType('All');
      setSelectedLicense('All');
      setSelectedCategory('All');
    } else if (sources.includes(externalFilterChip)) {
      setSelectedSource(externalFilterChip);
      setSelectedType('All');
      setSelectedLicense('All');
      setSelectedPack(null);
    } else if (types.includes(externalFilterChip)) {
      setSelectedType(externalFilterChip);
      setSelectedSource('All');
      setSelectedLicense('All');
      setSelectedPack(null);
    } else if (licenses.includes(externalFilterChip)) {
      setSelectedLicense(externalFilterChip);
      setSelectedSource('All');
      setSelectedType('All');
      setSelectedPack(null);
    }
  }, [externalFilterChip]);

  // Open requested Kenney/Catalog pack directly when jumped from another category tab
  useEffect(() => {
    if (!requestedPackId) return;
    const found = OFFICIAL_ASSET_CATALOG.find((a) => a.id === requestedPackId);
    if (found) {
      setSelectedPack(found);
      setPackSearchQuery('');
    }
    onClearRequestedPack?.();
  }, [requestedPackId, onClearRequestedPack]);

  const handleOpenPackById = (packId: string) => {
    const found = OFFICIAL_ASSET_CATALOG.find((a) => a.id === packId);
    if (found) {
      setSelectedPack(found);
      setPackSearchQuery('');
      setVisibleLimit(72);
    }
  };

  const handleDownloadCatalogAsset = async (asset: CatalogAssetItem) => {
    const targetUrl = asset.modelUrl || asset.textureUrl || asset.hdriUrl;
    if (!targetUrl && asset.downloadUrl) {
      await downloadAssetFile({
        url: asset.downloadUrl,
        name: asset.name,
        format: asset.format,
        fallbackPageUrl: asset.downloadUrl,
      });
      addToast(`Opened download for "${asset.name}"`, 'info', 'Assets');
      return;
    }

    setDownloadingId(asset.id);
    try {
      const result = await downloadAssetFile({
        url: targetUrl,
        name: asset.name,
        format: asset.format,
        fallbackPageUrl: asset.downloadUrl,
      });
      if (result.ok) {
        addToast(`Downloaded ${result.filename}`, 'success', 'Assets');
      } else {
        addToast(`Could not download "${asset.name}" directly`, 'error', 'Assets');
      }
    } finally {
      setDownloadingId(null);
    }
  };

  // Lazily load verified individual Kenney mirror assets + any locally imported ZIP pack when drilling into a pack
  useEffect(() => {
    if (!selectedPack) {
      setHydratedPackItems([]);
      setImportedPackItems([]);
      setPackSubCategory('All');
      setVisibleLimit(72);
      setZipProgress(null);
      return;
    }

    let cancelled = false;
    setPackSubCategory('All');
    setVisibleLimit(72);
    setZipProgress(null);

    const isKenney = selectedPack.id in KENNEY_PACK_COUNTS;
    if (!isKenney) {
      setHydratedPackItems(selectedPack.items || []);
      setImportedPackItems([]);
      setPackLoading(false);
      return;
    }

    setPackLoading(true);
    Promise.all([
      loadKenneyPackItems(selectedPack.id, selectedPack.downloadUrl),
      loadImportedKenneyPack(selectedPack.id, selectedPack.category, selectedPack.downloadUrl),
    ]).then(([mirrorItems, localItems]) => {
      if (cancelled) return;
      setHydratedPackItems(mirrorItems);
      setImportedPackItems(localItems);
      setPackLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [selectedPack]);

  const handleZipFileImport = async (file: File) => {
    if (!selectedPack) return;
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setZipProgress({ phase: 'error', completed: 0, total: 0, message: 'Please choose an official .zip pack archive.' });
      return;
    }
    const is2D = selectedPack.type === '2D Sprite' || selectedPack.type === 'UI' || selectedPack.category === 'UI';
    try {
      const items = await importKenneyZipPack(
        file,
        selectedPack.id,
        is2D ? '2d' : '3d',
        selectedPack.category,
        selectedPack.downloadUrl,
        (prog) => setZipProgress(prog)
      );
      setImportedPackItems(items);
      setPackSubCategory('All');
      setVisibleLimit(72);
      addToast(`Imported ${items.length} assets from ${file.name}`, 'success', 'ZIP Pack');
    } catch (err: any) {
      const msg = err?.message || 'Failed to read ZIP archive';
      setZipProgress({ phase: 'error', completed: 0, total: 0, message: msg });
      addToast(msg, 'error', 'ZIP Import Failed');
    }
  };

  const handleClearImportedZip = async () => {
    if (!selectedPack) return;
    await clearImportedKenneyPack(selectedPack.id);
    setImportedPackItems([]);
    setZipProgress(null);
    addToast(`Cleared local ZIP import for ${selectedPack.name}`, 'info', 'ZIP Pack');
  };

  const filteredAssets = useMemo(() => {
    return OFFICIAL_ASSET_CATALOG.filter(asset => {
      // Source filter
      if (selectedSource !== 'All' && asset.source !== selectedSource) return false;
      // Type filter
      if (selectedType !== 'All' && asset.type !== selectedType) return false;
      // License filter
      if (selectedLicense !== 'All' && asset.license !== selectedLicense) return false;
      // Category filter
      if (selectedCategory !== 'All' && asset.category !== selectedCategory) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = asset.name.toLowerCase().includes(q);
        const matchesTags = asset.tags.some(t => t.toLowerCase().includes(q));
        const matchesCategory = asset.category.toLowerCase().includes(q);
        const matchesSource = asset.source.toLowerCase().includes(q);
        const matchesNotes = asset.notes?.toLowerCase().includes(q);
        if (!matchesName && !matchesTags && !matchesCategory && !matchesSource && !matchesNotes) {
          return false;
        }
      }

      return true;
    });
  }, [searchQuery, selectedSource, selectedType, selectedLicense, selectedCategory]);

  // Combine imported local ZIP assets (prioritized first) + verified mirror items inside the open pack
  const activePackItems = useMemo(() => {
    if (!selectedPack) return [];
    if (importedPackItems.length > 0) {
      return [...importedPackItems, ...hydratedPackItems];
    }
    return hydratedPackItems;
  }, [selectedPack, importedPackItems, hydratedPackItems]);

  const packSubCategories = useMemo(
    () => getKenneySubCategories(activePackItems),
    [activePackItems]
  );

  // Sub-items filtered when inside a drilled-down pack
  const filteredPackItems = useMemo(() => {
    if (!selectedPack) return [];
    let items = activePackItems;
    if (packSubCategory !== 'All') {
      items = items.filter((item) => (item.notes?.split(' · ')[0]?.trim() || '') === packSubCategory);
    }
    if (!packSearchQuery.trim()) return items;
    const q = packSearchQuery.toLowerCase();
    return items.filter(item => 
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.tags.some(t => t.toLowerCase().includes(q))
    );
  }, [selectedPack, activePackItems, packSubCategory, packSearchQuery]);

  const visiblePackItems = useMemo(
    () => filteredPackItems.slice(0, visibleLimit),
    [filteredPackItems, visibleLimit]
  );

  const handleAddCatalogAsset = (asset: CatalogAssetItem, asMode: 'default' | '3dPlane' | 'texture' | 'hud' = 'default') => {
    setAddingId(asset.id);

    try {
      if (asMode === 'texture' || (asset.type === 'Texture' && asset.textureUrl)) {
        const texUrl = asset.textureUrl || asset.thumbnail || asset.downloadUrl;
        if (selectedObjectId && objects[selectedObjectId]) {
          updateObject(selectedObjectId, {
            properties: {
              ...objects[selectedObjectId].properties,
              materialType: 'standard',
              textureUrl: texUrl,
              imageUrl: texUrl,
              map: texUrl
            }
          });
          addToast(`Applied 2D texture "${asset.name}" to selected 3D object!`);
        } else {
          addToast(`Texture "${asset.name}" selected. Select a 3D object to apply it.`);
        }
        setAddingId(null);
        onAssetAdded?.();
        return;
      }

      if (asset.type === 'HDRI' && asset.hdriUrl) {
        updateSettings({
          ambientIntensity: 0.8,
          directionalIntensity: 1.2
        });
        addToast(`Environment HDRI "${asset.name}" applied to AR scene!`);
        setAddingId(null);
        onAssetAdded?.();
        return;
      }

      if (replaceTargetObjectId && objects[replaceTargetObjectId]) {
        replaceObjectAsset(replaceTargetObjectId, {
          type: 'model',
          name: asset.name,
          properties: {
            ...objects[replaceTargetObjectId].properties,
            url: asset.modelUrl,
            modelUrl: asset.modelUrl,
            source: asset.source,
            license: asset.license,
            thumbnail: asset.thumbnail,
          }
        });
        addToast(`Replaced object with "${asset.name}" (${asset.source}) [0,0,0]!`);
        setReplaceTargetObjectId(null);
        setAddingId(null);
        onAssetAdded?.();
        return;
      }

      // Calculate AR target width for appropriate scaling
      let arTargetWidth = 5.0;
      const imageTarget = Object.values(objects).find(o => o.type === 'imageTarget');
      if (imageTarget) {
        const rawWidth = imageTarget.properties?.physicalWidth || 0.1;
        arTargetWidth = rawWidth <= 1 ? rawWidth * 50 : rawWidth;
      }

      const newId = uuidv4();
      const newObj = asMode === '3dPlane'
        ? create3DTexturePlaneFromCatalogAsset(asset, newId, arTargetWidth)
        : createSceneObjectFromCatalogAsset(asset, newId, arTargetWidth);

      // Resolve parent container / imageTarget
      let parentId: string | null = null;
      const is2DUI = ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(newObj.type);

      if (selectedObjectId && objects[selectedObjectId]) {
        const sel = objects[selectedObjectId];
        if (is2DUI) {
          if (sel.type === 'hudCanvas') {
            parentId = sel.id;
          }
        } else if (sel.type !== 'hudCanvas' && !['hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(sel.type)) {
          parentId = selectedObjectId;
        }
      }

      if (!parentId && !is2DUI) {
        parentId = imageTarget ? imageTarget.id : null;
      }

      newObj.parentId = parentId;
      addObject(newObj, parentId || undefined);
      selectObject(newId);

      if (asMode === '3dPlane') {
        addToast(`Instantiated 3D Texture Plane "${asset.name}" in 3D scene!`);
      } else if (is2DUI) {
        addToast(`Added 2D HUD asset "${asset.name}" (${asset.source}) to 2D overlay!`);
      } else {
        addToast(`Added "${asset.name}" (${asset.source}) to scene!`);
      }
      setAddingId(null);
      onAssetAdded?.();
    } catch (err) {
      console.error('Failed to instantiate catalog asset:', err);
      addToast(`Failed to add ${asset.name}`);
      setAddingId(null);
    }
  };

  const getSourceBadgeColor = (source: string) => {
    switch (source) {
      case 'Kenney': return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
      case 'Quaternius': return 'bg-purple-500/20 text-purple-300 border-purple-500/40';
      case 'Poly Haven': return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
      case 'Khronos': return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      case 'NASA': return 'bg-blue-500/20 text-blue-300 border-blue-500/40';
      case 'Sketchfab': return 'bg-pink-500/20 text-pink-300 border-pink-500/40';
      default: return 'bg-gray-500/20 text-gray-300 border-gray-500/40';
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#0A0A0E] text-white">
      {/* If Drilled Down Into A Pack / Kit */}
      {selectedPack ? (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Pack Header Banner */}
          <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
            <div className="flex items-start sm:items-center gap-3">
              <button
                onClick={() => {
                  setSelectedPack(null);
                  setPackSearchQuery('');
                }}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center gap-1.5 text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft size={16} />
                <span>All Packs</span>
              </button>

              <div className="w-12 h-12 rounded-xl bg-black/40 border border-white/10 p-1 shrink-0 overflow-hidden flex items-center justify-center">
                <img
                  src={selectedPack.thumbnail}
                  alt={selectedPack.name}
                  className="w-full h-full object-contain"
                />
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${getSourceBadgeColor(selectedPack.source)}`}>
                    {selectedPack.source}
                  </span>
                  <span className="text-xs font-mono text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                    {selectedPack.license}
                  </span>
                  <span className="text-xs text-gray-400">• {selectedPack.category}</span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <span>{selectedPack.name}</span>
                  <span className="text-xs font-normal text-cyan-300 font-mono tabular-nums">
                    {activePackItems.length || selectedPack.packCount || 0} items
                  </span>
                </h3>
              </div>
            </div>

            {/* Pack Search & Actions */}
            <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
              <div className="relative flex-1 sm:w-56">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={packSearchQuery}
                  onChange={(e) => {
                    setPackSearchQuery(e.target.value);
                    setVisibleLimit(72);
                  }}
                  placeholder={`Search in ${selectedPack.name}...`}
                  className="w-full pl-9 pr-8 py-1.5 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500"
                />
                {packSearchQuery && (
                  <button
                    onClick={() => setPackSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {selectedPack.source === 'Kenney' && (
                <>
                  <input
                    ref={zipInputRef}
                    type="file"
                    accept=".zip"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleZipFileImport(f);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => zipInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/30 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                    title="Import an official Kenney .zip pack archive locally into browser storage"
                  >
                    <Upload size={13} />
                    <span>Import Pack ZIP</span>
                  </button>
                  {importedPackItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleClearImportedZip()}
                      className="p-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-400/25 transition-colors cursor-pointer shrink-0"
                      title="Remove locally imported ZIP assets from this pack"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </>
              )}

              <a
                href={selectedPack.downloadUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-gray-300 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                title="Download original kit ZIP from kenney.nl"
              >
                <ExternalLink size={13} />
                <span className="hidden sm:inline">Source Kit</span>
              </a>
            </div>
          </div>

          {/* Sub-Category Filter Bar */}
          {selectedPack.source === 'Kenney' && (
            <div className="px-3.5 sm:px-4 py-2 border-b border-white/10 bg-[#0B0C11] shrink-0">
              <KenneyQuickSwitcher
                activePackId={selectedPack.id}
                onSelectPack={handleOpenPackById}
                compact
              />
            </div>
          )}

          {packSubCategories.length > 2 && (
            <div className="px-3.5 sm:px-4 py-2 border-b border-white/10 bg-[#0E0F15] flex items-center gap-1.5 overflow-x-auto shrink-0">
              {packSubCategories.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => {
                    setPackSubCategory(sub);
                    setVisibleLimit(72);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    packSubCategory === sub
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'bg-white/[0.04] text-gray-400 border border-transparent hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
          )}

          {/* ZIP Extraction Progress / Status Banner */}
          {zipProgress && (
            <div className={`px-4 py-2 border-b border-white/10 text-xs flex items-center justify-between gap-3 shrink-0 ${
              zipProgress.phase === 'error'
                ? 'bg-red-950/50 text-red-200'
                : zipProgress.phase === 'done'
                  ? 'bg-emerald-950/40 text-emerald-200'
                  : 'bg-cyan-950/40 text-cyan-100'
            }`}>
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate font-medium">{zipProgress.message}</span>
                {zipProgress.total > 0 && zipProgress.phase !== 'error' && (
                  <span className="font-mono text-[11px] tabular-nums opacity-80 shrink-0">
                    {Math.round((zipProgress.completed / zipProgress.total) * 100)}%
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setZipProgress(null)}
                className="p-1 hover:bg-white/10 rounded cursor-pointer shrink-0"
              >
                <X size={12} />
              </button>
            </div>
          )}

          {/* Drilled-Down Sub-Assets Grid (Also supports dragging a Kenney .zip directly here) */}
          <div 
            className={`relative flex-1 p-3.5 sm:p-4 overflow-y-auto overflow-x-hidden touch-pan-y transition-colors ${
              zipDragOver ? 'bg-cyan-950/25 ring-2 ring-inset ring-cyan-400/50' : ''
            }`}
            style={{ WebkitOverflowScrolling: 'touch' }}
            onDragOver={(e) => {
              if (selectedPack.source === 'Kenney') {
                e.preventDefault();
                setZipDragOver(true);
              }
            }}
            onDragLeave={() => setZipDragOver(false)}
            onDrop={(e) => {
              if (selectedPack.source !== 'Kenney') return;
              e.preventDefault();
              setZipDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleZipFileImport(file);
            }}
          >
            {packLoading ? (
              <div className="h-64 flex flex-col items-center justify-center text-center p-6 gap-2">
                <div className="w-7 h-7 rounded-full border-2 border-white/15 border-t-cyan-400 animate-spin" />
                <p className="text-xs text-gray-400">Loading {selectedPack.name} assets…</p>
              </div>
            ) : filteredPackItems.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-white/5 rounded-2xl border border-white/10 my-4">
                <FolderOpen size={36} className="text-gray-500 mb-2" />
                <h4 className="text-sm font-bold text-white mb-1">No Items Matching Filter</h4>
                <p className="text-xs text-gray-400 max-w-sm mb-3">
                  Try clearing the search query or switching sub-categories, or drop an official .zip pack here.
                </p>
                <button
                  onClick={() => {
                    setPackSearchQuery('');
                    setPackSubCategory('All');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                  {visiblePackItems.map(item => {
                    const isAdding = addingId === item.id;
                    const needsContrast = item.packId === 'kenney-game-icons' || item.packId === 'kenney-input-prompts';
                    return (
                      <div 
                        key={item.id}
                        className="group relative flex flex-col bg-[#14141A] rounded-xl border border-white/10 hover:border-cyan-500/50 hover:shadow-xl hover:shadow-cyan-500/10 transition-all duration-200 overflow-hidden"
                      >
                        {/* Thumbnail Container */}
                        <div className="relative aspect-square w-full bg-[#0d0d12] overflow-hidden flex items-center justify-center border-b border-white/5">
                          <ModelThumbnailPreview
                            thumbnailUrl={item.thumbnail}
                            modelUrl={item.modelUrl}
                            alt={item.name}
                            isOriginallyZUp={Boolean(item.isOriginallyZUp)}
                            contrastBackdrop={needsContrast}
                            className="w-full h-full object-contain p-2.5 transition-transform duration-300 group-hover:scale-110 drop-shadow-md"
                          />

                          <div className="absolute top-2 right-2">
                            <span className="text-[8.5px] font-mono font-bold bg-black/70 text-gray-300 px-1.5 py-0.5 rounded border border-white/10 backdrop-blur-xs">
                              {item.format}
                            </span>
                          </div>

                          {/* Hover Quick Overlay Actions */}
                          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 p-2">
                            <button
                              onClick={() => handleAddCatalogAsset(item)}
                              disabled={isAdding}
                              className="p-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold shadow-lg transition-transform hover:scale-105 cursor-pointer active:scale-95"
                              title="Add to scene upright (+Z up)"
                            >
                              {isAdding ? <Sparkles size={15} className="animate-spin" /> : <Plus size={15} />}
                            </button>
                            <button
                              onClick={() => void handleDownloadCatalogAsset(item)}
                              disabled={downloadingId === item.id}
                              className="p-2 rounded-xl bg-emerald-500/85 hover:bg-emerald-400 text-black font-bold shadow-lg transition-transform hover:scale-105 cursor-pointer active:scale-95"
                              title={`Download ${item.format} file`}
                            >
                              <Download size={15} />
                            </button>
                            <button
                              onClick={() => setInspectItem(item)}
                              className="p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white shadow-lg transition-transform hover:scale-105 cursor-pointer active:scale-95"
                              title="View Asset Details"
                            >
                              <Eye size={15} />
                            </button>
                          </div>
                        </div>

                        {/* Info Footer */}
                        <div className="p-2.5 flex flex-col justify-between flex-1 gap-1">
                          <div>
                            <div className="flex items-center justify-between text-[10px] text-gray-400 mb-0.5">
                              <span className="truncate">{item.notes?.split(' · ')[0] || item.category}</span>
                            </div>
                            <h4 className="text-xs font-bold text-white truncate group-hover:text-cyan-400 transition-colors" title={item.name}>
                              {item.name}
                            </h4>
                          </div>

                          <div className="mt-1.5 flex items-center gap-1">
                            <button
                              onClick={() => handleAddCatalogAsset(item)}
                              disabled={isAdding}
                              className="flex-1 py-1.5 px-2 rounded-lg bg-white/5 hover:bg-cyan-500 hover:text-black text-gray-200 text-[10px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer border border-white/5 hover:border-cyan-400"
                            >
                              {isAdding ? (
                                <>
                                  <Sparkles size={11} className="animate-spin text-cyan-400" />
                                  <span>Adding...</span>
                                </>
                              ) : (
                                <>
                                  <Plus size={11} />
                                  <span>Add</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadCatalogAsset(item)}
                              disabled={downloadingId === item.id}
                              className="py-1.5 px-2 rounded-lg bg-white/5 hover:bg-emerald-500 hover:text-black text-gray-300 text-[10px] font-bold transition-all flex items-center justify-center cursor-pointer border border-white/5 hover:border-emerald-400"
                              title={`Download ${item.format} asset file`}
                            >
                              <Download size={11} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {filteredPackItems.length > visibleLimit && (
                  <div className="flex items-center justify-center gap-3 py-5">
                    <span className="text-xs text-gray-400 tabular-nums">
                      Showing {visiblePackItems.length} of {filteredPackItems.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((prev) => prev + 72)}
                      className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-cyan-500 hover:text-black text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      Load More
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        /* Main Catalog Browse View */
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Top Control Bar with Kenney Quick Switcher & Contextual Filters */}
          <div className="p-3 sm:p-4 border-b border-white/10 bg-[#0F0F16] space-y-2.5 shrink-0">
            {/* Search Input only shown if standalone (not driven by parent AssetBrowser header) */}
            {externalSearchQuery === undefined && (
              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search official catalog (e.g., city, furniture, trees, rovers, pbr textures)..."
                  className="w-full pl-10 pr-10 py-2 bg-black/50 border border-white/10 rounded-xl text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500 transition-colors"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-white p-1"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            )}

            <KenneyQuickSwitcher
              onSelectPack={handleOpenPackById}
              compact
            />

            {/* Filter Navigation Bar: Sources (Horizontally Scrollable) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none touch-pan-x">
              <span className="text-[10px] font-mono uppercase text-gray-400 font-bold px-1 shrink-0 flex items-center gap-1">
                <Filter size={11} className="text-cyan-400" />
                Source:
              </span>
              {sources.map(src => {
                const isActive = selectedSource === src;
                return (
                  <button
                    key={src}
                    onClick={() => setSelectedSource(src)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                      isActive 
                        ? 'bg-cyan-500 text-white shadow-md shadow-cyan-500/25 border border-cyan-400' 
                        : 'bg-white/5 text-gray-300 hover:text-white hover:bg-white/10 border border-white/5'
                    }`}
                  >
                    {src}
                  </button>
                );
              })}
            </div>

            {/* Filter Navigation Bar: Categories (Organizational Filtering) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none touch-pan-x">
              <span className="text-[10px] font-mono uppercase text-gray-400 font-bold px-1 shrink-0 flex items-center gap-1">
                <Tag size={11} className="text-emerald-400" />
                Category:
              </span>
              {categories.map(cat => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all shrink-0 cursor-pointer ${
                      isActive 
                        ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/60 shadow-xs' 
                        : 'bg-white/5 text-gray-400 hover:text-white hover:bg-white/10 border border-white/5'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Secondary Filters: Type & License */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5 text-xs">
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                <span className="text-[10px] font-mono uppercase text-gray-400 font-bold px-1 shrink-0">
                  Type:
                </span>
                {types.map(t => (
                  <button
                    key={t}
                    onClick={() => setSelectedType(t)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all shrink-0 cursor-pointer ${
                      selectedType === t 
                        ? 'bg-blue-600/30 text-blue-300 border border-blue-500/50' 
                        : 'bg-black/40 text-gray-400 hover:text-white border border-white/5'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-mono uppercase text-gray-400 font-bold px-1 shrink-0">
                  License:
                </span>
                {licenses.map(lic => (
                  <button
                    key={lic}
                    onClick={() => setSelectedLicense(lic)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all shrink-0 cursor-pointer ${
                      selectedLicense === lic 
                        ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/50' 
                        : 'bg-black/40 text-gray-400 hover:text-white border border-white/5'
                    }`}
                  >
                    {lic}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Assets Grid Container (Smoothly Scrollable) */}
          <div 
            className="flex-1 p-3.5 sm:p-4 overflow-y-auto overflow-x-hidden touch-pan-y"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {filteredAssets.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-white/5 rounded-2xl border border-white/10 my-4">
                <PackageOpen size={36} className="text-gray-500 mb-2 animate-bounce" />
                <h4 className="text-sm font-bold text-white mb-1">No Assets Found</h4>
                <p className="text-xs text-gray-400 max-w-sm mb-3">
                  No catalog entries match your active filters or search terms. Try clearing filters or searching for "city", "furniture", "space", or "helmet".
                </p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedSource('All');
                    setSelectedType('All');
                    setSelectedLicense('All');
                    setSelectedCategory('All');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                {filteredAssets.map(asset => {
                  const isAdding = addingId === asset.id;
                  const sourceBadge = getSourceBadgeColor(asset.source);
                  const isPack = !!(asset.isPack || (asset.items && asset.items.length > 0));

                  return (
                    <div 
                      key={asset.id}
                      onClick={() => {
                        if (isPack) {
                          setSelectedPack(asset);
                        }
                      }}
                      className={`group relative flex flex-col bg-[#14141A] rounded-xl border border-white/10 hover:border-cyan-500/50 hover:shadow-xl hover:shadow-cyan-500/10 transition-all duration-200 overflow-hidden ${
                        isPack ? 'cursor-pointer' : ''
                      }`}
                    >
                      {/* Thumbnail Container */}
                      <div className="relative aspect-square w-full bg-[#0d0d12] overflow-hidden flex items-center justify-center border-b border-white/5">
                        <ModelThumbnailPreview
                          thumbnailUrl={asset.thumbnail}
                          modelUrl={asset.modelUrl}
                          alt={asset.name}
                          className="w-full h-full object-contain p-2.5 transition-transform duration-300 group-hover:scale-110 drop-shadow-md"
                        />

                        {/* Source & Format Badges */}
                        <div className="absolute top-2 left-2 flex flex-col gap-1 items-start z-10">
                          <span className={`text-[8.5px] font-mono font-extrabold uppercase px-1.5 py-0.5 rounded border shadow-xs ${sourceBadge}`}>
                            {asset.source}
                          </span>
                          {isPack && (
                            <span className="text-[8px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1 py-0.2 rounded shadow-xs flex items-center gap-0.5 tabular-nums">
                              <FolderOpen size={9} />
                              {asset.packCount || asset.items?.length || 0} KIT
                            </span>
                          )}
                        </div>

                        <div className="absolute top-2 right-2 flex flex-col gap-1 items-end z-10">
                          <span className="text-[8.5px] font-mono font-bold bg-black/70 text-gray-300 px-1.5 py-0.5 rounded border border-white/10 backdrop-blur-xs">
                            {asset.format}
                          </span>
                          {asset.animated && (
                            <span className="text-[8px] font-mono font-bold bg-pink-500/20 text-pink-300 border border-pink-500/30 px-1 py-0.2 rounded shadow-xs">
                              ANIMATED
                            </span>
                          )}
                        </div>

                        {/* Hover Quick Overlay Actions */}
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                          {isPack ? (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPack(asset);
                              }}
                              className="px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold shadow-lg transition-transform hover:scale-105 cursor-pointer flex items-center gap-1.5 text-xs"
                            >
                              <FolderOpen size={14} />
                              <span>Explore Kit</span>
                            </button>
                          ) : (
                            <>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddCatalogAsset(asset);
                                }}
                                disabled={isAdding}
                                className="p-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold shadow-lg transition-transform hover:scale-105 cursor-pointer active:scale-95"
                                title={asset.type === 'Texture' ? 'Apply Texture' : (asset.type === 'HDRI' ? 'Apply HDRI' : 'Add to Scene')}
                              >
                                {isAdding ? <Sparkles size={15} className="animate-spin" /> : <Plus size={15} />}
                              </button>
                              {(asset.modelUrl || asset.textureUrl || asset.hdriUrl) && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleDownloadCatalogAsset(asset);
                                  }}
                                  disabled={downloadingId === asset.id}
                                  className="p-2 rounded-xl bg-emerald-500/85 hover:bg-emerald-400 text-black font-bold shadow-lg transition-transform hover:scale-105 cursor-pointer active:scale-95"
                                  title={`Download ${asset.format} file`}
                                >
                                  <Download size={15} />
                                </button>
                              )}
                            </>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectItem(asset);
                            }}
                            className="p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white shadow-lg transition-transform hover:scale-105 cursor-pointer active:scale-95"
                            title="View Asset Details & License"
                          >
                            <Eye size={16} />
                          </button>
                        </div>
                      </div>

                      {/* Info Footer */}
                      <div className="p-2.5 flex flex-col justify-between flex-1 gap-1">
                        <div>
                          <div className="flex items-center justify-between text-[10px] text-gray-400 mb-0.5">
                            <span className="truncate">{asset.category}</span>
                            <span className="font-mono text-[9px] text-emerald-400/90">{asset.license}</span>
                          </div>
                          <h4 className="text-xs font-bold text-white truncate group-hover:text-cyan-400 transition-colors" title={asset.name}>
                            {asset.name}
                          </h4>
                        </div>

                        {/* Bottom Action Button */}
                        {isPack ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPack(asset);
                            }}
                            className="mt-1.5 w-full py-1.5 px-2 rounded-lg bg-cyan-500/10 hover:bg-cyan-500 hover:text-black text-cyan-300 text-[10px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer border border-cyan-500/30 hover:border-cyan-400"
                          >
                            <FolderOpen size={11} />
                            <span>Explore Kit ({asset.items?.length || asset.packCount || 0})</span>
                          </button>
                        ) : (
                          <div className="mt-1.5 flex items-center gap-1">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddCatalogAsset(asset);
                              }}
                              disabled={isAdding}
                              className="flex-1 py-1.5 px-2 rounded-lg bg-white/5 hover:bg-cyan-500 hover:text-black text-gray-200 text-[10px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer border border-white/5 hover:border-cyan-400"
                            >
                              {isAdding ? (
                                <>
                                  <Sparkles size={11} className="animate-spin text-cyan-400" />
                                  <span>Adding...</span>
                                </>
                              ) : (
                                <>
                                  <Plus size={11} />
                                  <span>{asset.type === 'Texture' ? 'Apply' : (asset.type === 'HDRI' ? 'Apply' : 'Add to Scene')}</span>
                                </>
                              )}
                            </button>
                            {(asset.modelUrl || asset.textureUrl || asset.hdriUrl) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDownloadCatalogAsset(asset);
                                }}
                                disabled={downloadingId === asset.id}
                                className="py-1.5 px-2 rounded-lg bg-white/5 hover:bg-emerald-500 hover:text-black text-gray-300 text-[10px] font-bold transition-all flex items-center justify-center cursor-pointer border border-white/5 hover:border-emerald-400"
                                title={`Download ${asset.format} file`}
                              >
                                <Download size={11} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Inspect Item Modal */}
      {inspectItem && (
        <div 
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setInspectItem(null)}
        >
          <div 
            className="w-full max-w-xl max-h-[90vh] bg-[#14141B] border border-white/20 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#191923] shrink-0">
              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${getSourceBadgeColor(inspectItem.source)}`}>
                  {inspectItem.source}
                </span>
                <span className="text-xs font-bold text-gray-400">• {inspectItem.type}</span>
              </div>
              <button
                onClick={() => setInspectItem(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Content (Scrollable) */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 touch-pan-y">
              <div className="flex flex-col sm:flex-row gap-4">
                {/* Thumbnail Display */}
                <div className="w-full sm:w-48 aspect-square rounded-xl bg-[#0D0D12] border border-white/10 p-3 flex items-center justify-center shrink-0">
                  <ModelThumbnailPreview
                    thumbnailUrl={inspectItem.thumbnail}
                    modelUrl={inspectItem.modelUrl}
                    alt={inspectItem.name}
                    className="w-full h-full object-contain drop-shadow-md"
                  />
                </div>

                {/* Main Details */}
                <div className="flex-1 space-y-2">
                  <h3 className="text-base sm:text-lg font-black text-white">
                    {inspectItem.name}
                  </h3>
                  <p className="text-xs text-gray-300 leading-relaxed">
                    {inspectItem.notes || 'Curated high performance WebXR ready asset formatted for 3D image and spatial plane tracking.'}
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-2">
                    <div className="p-2 rounded-lg bg-white/5 border border-white/5">
                      <span className="text-[10px] text-gray-400 uppercase font-mono block">License</span>
                      <span className="font-bold text-emerald-400">{inspectItem.license}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white/5 border border-white/5">
                      <span className="text-[10px] text-gray-400 uppercase font-mono block">Format</span>
                      <span className="font-bold text-cyan-400">{inspectItem.format}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white/5 border border-white/5">
                      <span className="text-[10px] text-gray-400 uppercase font-mono block">Poly Count</span>
                      <span className="font-bold text-gray-200">{inspectItem.polyCount || 'Low / Optimized'}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white/5 border border-white/5">
                      <span className="text-[10px] text-gray-400 uppercase font-mono block">Orientation</span>
                      <span className="font-bold text-emerald-400">Normalized Z-Up [0, 0, 0]</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Tags */}
              <div>
                <span className="text-[10px] font-mono uppercase text-gray-400 font-bold block mb-1.5">
                  Tags & Metadata
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {inspectItem.tags.map(tag => (
                    <span 
                      key={tag}
                      className="px-2 py-0.5 rounded-md bg-white/5 text-[10px] text-gray-300 font-mono border border-white/5"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="p-4 border-t border-white/10 bg-[#191923] flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <a
                  href={inspectItem.downloadUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-gray-200 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink size={13} />
                  <span>{inspectItem.source} Kit Page</span>
                </a>
                {(inspectItem.modelUrl || inspectItem.textureUrl || inspectItem.hdriUrl) && !inspectItem.isPack && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadCatalogAsset(inspectItem)}
                    disabled={downloadingId === inspectItem.id}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 border border-emerald-400/35 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download size={13} />
                    <span>Download {inspectItem.format}</span>
                  </button>
                )}
              </div>

              {inspectItem.isPack ? (
                <button
                  onClick={() => {
                    setSelectedPack(inspectItem);
                    setInspectItem(null);
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-black text-xs transition-all shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                >
                  <FolderOpen size={14} />
                  <span>Explore Kit</span>
                </button>
              ) : (inspectItem.type === '2D Sprite' || inspectItem.category === 'UI' || inspectItem.format === 'PNG' || inspectItem.format === 'SVG') ? (
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    onClick={() => {
                      handleAddCatalogAsset(inspectItem, '3dPlane');
                      setInspectItem(null);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
                    title="Instantiate 2D Asset as a 3D Plane Mesh in World Space"
                  >
                    <Layers size={13} />
                    <span>Add as 3D Plane</span>
                  </button>
                  <button
                    onClick={() => {
                      handleAddCatalogAsset(inspectItem, 'texture');
                      setInspectItem(null);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
                    title="Apply as Texture Map onto Selected 3D Object"
                  >
                    <ImageIcon size={13} />
                    <span>Apply Texture</span>
                  </button>
                  <button
                    onClick={() => {
                      handleAddCatalogAsset(inspectItem, 'hud');
                      setInspectItem(null);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer"
                    title="Add as 2D HUD Badge on Canvas Overlay"
                  >
                    <Plus size={13} />
                    <span>Add to 2D HUD</span>
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    handleAddCatalogAsset(inspectItem);
                    setInspectItem(null);
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-black text-xs transition-all shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                >
                  <Plus size={14} />
                  <span>Add Directly to Scene</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
