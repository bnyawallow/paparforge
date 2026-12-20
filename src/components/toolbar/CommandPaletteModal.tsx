import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Box,
  Crosshair,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  Play,
  Download,
  Layers,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
  ArrowDownToLine,
  Sparkles,
  Focus,
  Film,
  Compass,
  RotateCcw,
  Maximize2,
  Link,
  Unlink,
  Sun,
  Moon,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useTheme } from '../../lib/theme';
import { VERIFIED_GLB_ASSETS } from '../../lib/assets/verifiedCatalog';
import { PRIMITIVE_TEMPLATES } from '../../lib/primitiveTemplates';

interface PaletteAction {
  id: string;
  group: 'Actions' | 'Object' | 'Camera' | 'Add Verified GLB' | 'Add Primitive';
  label: string;
  meta?: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPaletteModal: React.FC = () => {
  const { isLight } = useTheme();
  const isOpen = useEditorStore((s) => s.isCommandPaletteOpen);
  const setIsOpen = useEditorStore((s) => s.setIsCommandPaletteOpen);
  const selectedObjectId = useEditorStore((s) => s.selectedObjectId);
  const selectedObjectIds = useEditorStore((s) => s.selectedObjectIds);
  const objects = useEditorStore((s) => s.objects);
  const isolatedObjectIds = useEditorStore((s) => s.isolatedObjectIds);
  const editorTheme = useEditorStore((s) => s.editorTheme);

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selIds = selectedObjectIds.length > 0
    ? selectedObjectIds
    : (selectedObjectId ? [selectedObjectId] : []);
  const primaryObj = selectedObjectId ? objects[selectedObjectId] : null;
  const isIsolated = isolatedObjectIds.length > 0;

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  const actions = useMemo<PaletteAction[]>(() => {
    const store = useEditorStore.getState();
    const imageTarget = Object.values(store.objects).find((o) => o.type === 'imageTarget');
    const parentId = imageTarget ? imageTarget.id : null;

    const list: PaletteAction[] = [];

    // Selected object actions
    if (selIds.length > 0) {
      list.push({
        id: 'obj-focus',
        group: 'Object',
        label: 'Focus Selected Object',
        shortcut: 'F',
        icon: <Crosshair size={14} className="text-cyan-400" />,
        run: () => window.dispatchEvent(new CustomEvent('trigger-frame-selected')),
      });
      list.push({
        id: 'obj-solo',
        group: 'Object',
        label: isIsolated ? 'Exit Solo / Show All' : 'Solo / Isolate Selected',
        shortcut: 'I',
        icon: <Focus size={14} className="text-amber-400" />,
        run: () => store.toggleIsolateSelected(),
      });
      list.push({
        id: 'obj-duplicate',
        group: 'Object',
        label: 'Duplicate Selection',
        shortcut: '⌘D',
        icon: <Copy size={14} className="text-indigo-400" />,
        run: () => store.duplicateSelection(),
      });
      list.push({
        id: 'obj-ground',
        group: 'Object',
        label: 'Ground to Floor (Z = 0)',
        icon: <ArrowDownToLine size={14} className="text-emerald-400" />,
        run: () => store.snapSelectedToGround(),
      });
      list.push({
        id: 'obj-fit-target',
        group: 'Object',
        label: 'Fit Selected to Target Proportion',
        meta: 'Image 40% · Face 85% · Surface 0.5m',
        icon: <Maximize2 size={14} className="text-indigo-400" />,
        run: () => window.dispatchEvent(new CustomEvent('trigger-fit-to-target')),
      });
      list.push({
        id: 'obj-reset-transform',
        group: 'Object',
        label: 'Reset Transform (Pos/Rot/Scale)',
        icon: <RotateCcw size={14} className="text-cyan-400" />,
        run: () => {
          selIds.forEach((id) =>
            store.updateObject(id, {
              position: [0, 0, 0],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
            })
          );
          store.addToast(`Reset transform for ${selIds.length} object(s)`, 'success', 'Transform');
        },
      });
      list.push({
        id: 'obj-scale-lock',
        group: 'Object',
        label: store.uniformScaleLocked
          ? 'Unlock Aspect Ratio Scaling (Free Axis)'
          : 'Lock Aspect Ratio Scaling (Uniform)',
        meta: 'Shift overrides drag',
        icon: store.uniformScaleLocked ? (
          <Unlink size={14} className="text-zinc-300" />
        ) : (
          <Link size={14} className="text-indigo-400" />
        ),
        run: () => {
          const next = !store.uniformScaleLocked;
          store.setUniformScaleLocked(next);
          store.addToast(
            next ? 'Aspect ratio scale lock enabled' : 'Free axis scaling enabled',
            'info',
            'Scale Lock'
          );
        },
      });
      list.push({
        id: 'obj-vis',
        group: 'Object',
        label: primaryObj?.visible === false ? 'Show Selected' : 'Hide Selected',
        icon: primaryObj?.visible === false ? <Eye size={14} /> : <EyeOff size={14} />,
        run: () => {
          const next = primaryObj?.visible === false;
          selIds.forEach((id) => store.updateObject(id, { visible: next }));
        },
      });
      list.push({
        id: 'obj-lock',
        group: 'Object',
        label: primaryObj?.locked ? 'Unlock Selected' : 'Lock Selected',
        icon: primaryObj?.locked ? <Unlock size={14} /> : <Lock size={14} />,
        run: () => {
          const next = !primaryObj?.locked;
          selIds.forEach((id) => store.updateObject(id, { locked: next }));
        },
      });
      if (selIds.length >= 2) {
        list.push({
          id: 'obj-align-x',
          group: 'Object',
          label: 'Align Centers Horizontally (X)',
          icon: <AlignCenterHorizontal size={14} />,
          run: () => store.alignSelectedObjects('x', 'center'),
        });
        list.push({
          id: 'obj-align-y',
          group: 'Object',
          label: 'Align Centers Vertically (Y)',
          icon: <AlignCenterVertical size={14} />,
          run: () => store.alignSelectedObjects('y', 'center'),
        });
        list.push({
          id: 'obj-align-z',
          group: 'Object',
          label: 'Align Centers Elevation (Z)',
          icon: <AlignCenterVertical size={14} />,
          run: () => store.alignSelectedObjects('z', 'center'),
        });
      }
      if (selIds.length >= 3) {
        list.push({
          id: 'obj-dist-x',
          group: 'Object',
          label: 'Distribute Evenly Along X',
          icon: <AlignHorizontalDistributeCenter size={14} />,
          run: () => store.distributeSelectedObjects('x'),
        });
        list.push({
          id: 'obj-dist-y',
          group: 'Object',
          label: 'Distribute Evenly Along Y',
          icon: <AlignVerticalDistributeCenter size={14} />,
          run: () => store.distributeSelectedObjects('y'),
        });
      }
      list.push({
        id: 'obj-delete',
        group: 'Object',
        label: 'Delete Selection',
        shortcut: 'Del',
        icon: <Trash2 size={14} className="text-red-400" />,
        run: () => store.deleteSelection(),
      });
    } else if (isIsolated) {
      list.push({
        id: 'obj-exit-solo',
        group: 'Object',
        label: 'Exit Solo / Show All',
        shortcut: 'Esc',
        icon: <Focus size={14} className="text-amber-400" />,
        run: () => store.clearIsolation(),
      });
    }

    // Editor actions
    list.push(
      {
        id: 'act-preview',
        group: 'Actions',
        label: 'Enter Live Preview Mode',
        icon: <Play size={14} className="text-emerald-400" />,
        run: () => store.setPreviewMode(true),
      },
      {
        id: 'act-publish',
        group: 'Actions',
        label: 'Publish & Export AR App',
        icon: <Download size={14} className="text-indigo-400" />,
        run: () => window.dispatchEvent(new CustomEvent('trigger-open-publish-modal')),
      },
      {
        id: 'act-wireframe',
        group: 'Actions',
        label: store.wireframeEnabled ? 'Disable Global Wireframe' : 'Enable Global Wireframe',
        icon: <Layers size={14} />,
        run: () => store.setWireframeEnabled(!store.wireframeEnabled),
      },
      {
        id: 'act-new-scene',
        group: 'Actions',
        label: 'Create New Scene (Choose Tracking Mode)',
        icon: <Film size={14} className="text-purple-400" />,
        run: () => store.openCreateSceneModal(),
      },
      {
        id: 'act-toggle-theme',
        group: 'Actions',
        label: editorTheme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        shortcut: 'Alt+Shift+T',
        icon: editorTheme === 'dark' ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} className="text-indigo-500" />,
        run: () => {
          const next = store.editorTheme === 'dark' ? 'light' : 'dark';
          store.toggleEditorTheme();
          store.addToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} theme`, 'info', 'Theme');
        },
      }
    );

    // Camera actions
    list.push(
      {
        id: 'cam-reset',
        group: 'Camera',
        label: 'Reset Camera View',
        shortcut: 'Home',
        icon: <RotateCcw size={14} />,
        run: () => window.dispatchEvent(new CustomEvent('trigger-reset-camera')),
      },
      {
        id: 'cam-proj',
        group: 'Camera',
        label: `Switch to ${store.cameraType === 'perspective' ? 'Orthographic' : 'Perspective'} Camera`,
        icon: <Compass size={14} />,
        run: () =>
          store.setCameraType(store.cameraType === 'perspective' ? 'orthographic' : 'perspective'),
      }
    );

    // Verified GLB models (<= 2 MB)
    for (const asset of VERIFIED_GLB_ASSETS) {
      list.push({
        id: `add-glb-${asset.id}`,
        group: 'Add Verified GLB',
        label: `Add ${asset.name}`,
        meta: `${asset.category} · ${asset.sizeLabel}`,
        icon: <Sparkles size={13} className="text-indigo-400" />,
        run: () => {
          const obj = asset.createObject(crypto.randomUUID());
          obj.parentId = parentId;
          if (obj.properties?.isFaceWearable) {
            obj.position = [0, 0.14, 0.04];
          }
          store.addObject(obj, parentId || undefined);
          store.selectObject(obj.id);
          store.addToast(`Added ${asset.name} (${asset.sizeLabel})`);
        },
      });
    }

    // Standard geometric primitives
    for (const prim of PRIMITIVE_TEMPLATES) {
      list.push({
        id: `add-prim-${prim.id}`,
        group: 'Add Primitive',
        label: `Add ${prim.name}`,
        meta: 'Standard Primitive',
        icon: <Box size={13} className="text-zinc-400" />,
        run: () => {
          const id = crypto.randomUUID();
          store.addObject(
            {
              id,
              name: prim.name,
              type: prim.type as any,
              position: [0, 0, 0],
              rotation: [0, 0, 0],
              scale: prim.scale || [1, 1, 1],
              visible: true,
              children: [],
              parentId,
              properties: { ...prim.properties },
            },
            parentId || undefined
          );
          store.selectObject(id);
          store.addToast(`Added ${prim.name}`);
        },
      });
    }

    return list;
  }, [selIds, primaryObj, isIsolated, editorTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        (a.meta && a.meta.toLowerCase().includes(q))
    );
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector(`[data-idx="${activeIndex}"]`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!isOpen) return null;

  const execute = (action?: PaletteAction) => {
    if (!action) return;
    setIsOpen(false);
    action.run();
  };

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-start justify-center pt-[14vh] px-4 backdrop-blur-xs ${
        isLight ? 'bg-zinc-900/25' : 'bg-black/55'
      }`}
      onClick={() => setIsOpen(false)}
    >
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${
          isLight
            ? 'bg-white/98 border-zinc-200 shadow-zinc-900/20'
            : 'bg-[#121217]/98 border-white/12 shadow-black/80'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`flex items-center gap-2.5 px-4 py-3 border-b ${isLight ? 'border-zinc-200' : 'border-white/10'}`}>
          <Search size={15} className="text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setIsOpen(false);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                execute(filtered[activeIndex]);
              }
            }}
            placeholder="Search actions, verified GLBs, primitives..."
            className={`w-full bg-transparent text-sm placeholder-zinc-500 focus:outline-none ${isLight ? 'text-zinc-900' : 'text-white'}`}
          />
          <kbd className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${isLight ? 'text-zinc-500 bg-zinc-100 border-zinc-200' : 'text-zinc-400 bg-white/8 border-white/10'}`}>
            Esc
          </kbd>
        </div>

        <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-1.5 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              No matching commands or assets
            </div>
          ) : (
            filtered.map((item, idx) => {
              const showGroup = idx === 0 || filtered[idx - 1].group !== item.group;
              const isSelected = idx === activeIndex;
              return (
                <React.Fragment key={item.id}>
                  {showGroup && (
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    data-idx={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => execute(item)}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? (isLight
                            ? 'bg-indigo-50 text-indigo-900 border border-indigo-300'
                            : 'bg-indigo-600/25 text-white border border-indigo-400/40')
                        : (isLight
                            ? 'text-zinc-700 hover:bg-zinc-100 border border-transparent'
                            : 'text-zinc-200 hover:bg-white/5 border border-transparent')
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0">{item.icon}</span>
                      <span className="truncate font-medium">{item.label}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.meta && (
                        <span className="text-[10px] font-mono tabular-nums text-zinc-500">
                          {item.meta}
                        </span>
                      )}
                      {item.shortcut && (
                        <kbd className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${isLight ? 'text-zinc-600 bg-zinc-100 border-zinc-200' : 'text-zinc-300 bg-white/8 border-white/10'}`}>
                          {item.shortcut}
                        </kbd>
                      )}
                    </div>
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
