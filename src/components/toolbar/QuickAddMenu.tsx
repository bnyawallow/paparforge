import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Circle,
  Cylinder,
  Cone,
  Square,
  Donut,
  FolderPlus,
  Type,
  Sun,
  Image as ImageIcon,
  MousePointerClick,
  Sparkles,
  Volume2,
  Plus,
  ChevronRight,
  Library,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { useEditorStore } from '../../store/useEditorStore';
import { useTheme } from '../../lib/theme';
import { getReferenceTargetMetrics } from '../../lib/ar/targetSizing';
import { SceneObject } from '../../types';

interface QuickAddMenuProps {
  /** Compact icon-only button for headers/docks */
  compact?: boolean;
  /** Menu horizontal alignment */
  align?: 'left' | 'right';
  /** Optional callback after inserting or opening library */
  onAfterAction?: () => void;
}

export const QuickAddMenu: React.FC<QuickAddMenuProps> = ({
  compact = true,
  align = 'left',
  onAfterAction,
}) => {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const spawnObject = (
    name: string,
    type: SceneObject['type'],
    extraProps: Record<string, any> = {},
    isFlat = false
  ) => {
    const store = useEditorStore.getState();
    const targetParent = Object.values(store.objects).find((o) => o.type === 'imageTarget');
    const parentId = targetParent ? targetParent.id : null;
    const metrics = getReferenceTargetMetrics(store.settings, store.objects);
    const s = Number(Math.max(0.05, metrics.targetSpawnSceneSize).toFixed(3));
    const scale: [number, number, number] =
      type === 'group' || type === 'empty' || type === 'light' || type === 'audio'
        ? [1, 1, 1]
        : isFlat
          ? [s, s, 1]
          : [s, s, s];

    const id = uuidv4();
    const isSpatial = metrics.mode === 'surface' || metrics.mode === 'world';
    const position: [number, number, number] =
      isSpatial && !isFlat && type !== 'light' && type !== 'audio' && type !== 'group'
        ? [0, 0, Number((s / 2).toFixed(3))]
        : [0, 0, type === 'light' ? Math.max(1.5, s * 2) : 0];

    store.addObject(
      {
        id,
        name,
        type,
        position,
        rotation: [0, 0, 0],
        scale,
        visible: true,
        children: [],
        parentId,
        properties: {
          color: '#818cf8',
          roughness: 0.45,
          metalness: 0.1,
          ...extraProps,
        },
      },
      parentId || undefined
    );
    store.selectObject(id);
    store.setSelectedSubMesh(null);
    store.addToast(`Added ${name}`, 'success', 'Quick Insert');
    setOpen(false);
    onAfterAction?.();
  };

  const primitives = [
    { label: 'Cube', icon: Box, run: () => spawnObject('Cube', 'box') },
    { label: 'Sphere', icon: Circle, run: () => spawnObject('Sphere', 'sphere') },
    { label: 'Cylinder', icon: Cylinder, run: () => spawnObject('Cylinder', 'cylinder') },
    { label: 'Cone', icon: Cone, run: () => spawnObject('Cone', 'cone') },
    { label: 'Torus', icon: Donut, run: () => spawnObject('Torus', 'torus') },
    { label: 'Plane', icon: Square, run: () => spawnObject('Plane', 'plane', { side: 'double' }, true) },
  ];

  const elements = [
    { label: 'Group', icon: FolderPlus, run: () => spawnObject('Group', 'group') },
    { label: '3D Text', icon: Type, run: () => spawnObject('Text', 'text', { text: 'Hello AR', color: '#ffffff' }, true) },
    { label: 'Point Light', icon: Sun, run: () => spawnObject('Point Light', 'light', { lightType: 'point', intensity: 1.5, color: '#fff7ed' }) },
    { label: 'Image / Media', icon: ImageIcon, run: () => spawnObject('Image Plane', 'image', { color: '#ffffff' }, true) },
    { label: 'AR Button', icon: MousePointerClick, run: () => spawnObject('Button', 'button', { text: 'Learn More', color: '#4f46e5', textColor: '#ffffff' }, true) },
    { label: 'Hotspot', icon: Sparkles, run: () => spawnObject('Hotspot', 'hotspot', { title: 'Info Point', description: 'Tap to inspect.', beaconColor: '#6366f1' }) },
    { label: 'Audio', icon: Volume2, run: () => spawnObject('Audio', 'audio', { volume: 0.8 }) },
  ];

  const btnSurface = t.isLight
    ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-800'
    : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-zinc-100';

  const menuSurface = t.isLight
    ? 'bg-white/98 border-zinc-200 text-zinc-800 shadow-xl shadow-zinc-900/12'
    : 'bg-[#121217]/98 border-white/12 text-zinc-200 shadow-2xl shadow-black/75';

  const itemHover = t.isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.07]';
  const sectionLabel = t.isLight ? 'text-zinc-500' : 'text-zinc-500';

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`flex items-center justify-center gap-1 rounded-lg border transition-colors cursor-pointer ${
          compact ? 'w-7 h-7' : 'h-7 px-2 text-[11px] font-medium'
        } ${
          open
            ? 'bg-indigo-600 border-indigo-500 text-white'
            : btnSurface
        }`}
        title="Add object or open Asset Library"
        aria-label="Add object"
      >
        <Plus size={14} strokeWidth={2.2} />
        {!compact && <span>Add</span>}
      </button>

      {open && (
        <div
          className={`absolute top-full mt-1.5 z-[80] w-60 rounded-xl border p-1.5 backdrop-blur-xl ${menuSurface} ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className={`px-2 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider ${sectionLabel}`}>
            Primitives
          </div>
          <div className="grid grid-cols-3 gap-0.5 mb-1">
            {primitives.map((p) => {
              const Icon = p.icon;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={p.run}
                  className={`flex flex-col items-center justify-center gap-1 py-2 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer ${itemHover}`}
                >
                  <Icon size={14} className={t.isLight ? 'text-zinc-700' : 'text-zinc-300'} />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>

          <div className={`h-px my-1 ${t.isLight ? 'bg-zinc-200' : 'bg-white/8'}`} />

          <div className={`px-2 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider ${sectionLabel}`}>
            Scene & AR
          </div>
          <div className="flex flex-col gap-0.5">
            {elements.map((el) => {
              const Icon = el.icon;
              return (
                <button
                  key={el.label}
                  type="button"
                  onClick={el.run}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] font-medium text-left transition-colors cursor-pointer ${itemHover}`}
                >
                  <Icon size={13} className="text-indigo-400 shrink-0" />
                  <span>{el.label}</span>
                </button>
              );
            })}
          </div>

          <div className={`h-px my-1.5 ${t.isLight ? 'bg-zinc-200' : 'bg-white/8'}`} />

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              useEditorStore.getState().openAssetBrowser('catalog');
              onAfterAction?.();
            }}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[11px] font-semibold bg-indigo-600/15 hover:bg-indigo-600/25 text-indigo-400 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Library size={13} />
              Open Asset Library
            </span>
            <ChevronRight size={13} />
          </button>
        </div>
      )}
    </div>
  );
};
