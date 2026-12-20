import React, { useState } from 'react';
import {
  Copy,
  Crosshair,
  Focus,
  ArrowDownToLine,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
  ChevronDown,
  Link,
  Unlink,
  Maximize2,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';

export const ContextualObjectBar: React.FC = () => {
  const isPreviewMode = useEditorStore((s) => s.isPreviewMode);
  const selectedObjectId = useEditorStore((s) => s.selectedObjectId);
  const selectedObjectIds = useEditorStore((s) => s.selectedObjectIds);
  const objects = useEditorStore((s) => s.objects);
  const isolatedObjectIds = useEditorStore((s) => s.isolatedObjectIds);
  const transformMode = useEditorStore((s) => s.transformMode);
  const uniformScaleLocked = useEditorStore((s) => s.uniformScaleLocked);
  const toggleUniformScaleLocked = useEditorStore((s) => s.toggleUniformScaleLocked);

  const duplicateSelection = useEditorStore((s) => s.duplicateSelection);
  const toggleIsolateSelected = useEditorStore((s) => s.toggleIsolateSelected);
  const snapSelectedToGround = useEditorStore((s) => s.snapSelectedToGround);
  const alignSelectedObjects = useEditorStore((s) => s.alignSelectedObjects);
  const distributeSelectedObjects = useEditorStore((s) => s.distributeSelectedObjects);
  const updateObject = useEditorStore((s) => s.updateObject);
  const deleteSelection = useEditorStore((s) => s.deleteSelection);

  const [alignOpen, setAlignOpen] = useState(false);

  if (isPreviewMode) return null;

  const selIds = selectedObjectIds.length > 0
    ? selectedObjectIds
    : (selectedObjectId ? [selectedObjectId] : []);

  if (selIds.length === 0) return null;

  const primaryObj = objects[selIds[0]];
  if (!primaryObj || (selIds.length === 1 && primaryObj.type === 'imageTarget')) return null;

  const isHidden = primaryObj.visible === false;
  const isLocked = !!primaryObj.locked;
  const isIsolated = isolatedObjectIds.length > 0;
  const canDelete = selIds.some((id) => objects[id]?.type !== 'imageTarget');

  return (
    <div className="hidden sm:flex absolute bottom-[72px] left-1/2 -translate-x-1/2 z-40 items-center gap-0.5 px-1.5 py-1 rounded-xl bg-[#121217]/95 backdrop-blur-xl border border-white/12 shadow-xl shadow-black/70 select-none pointer-events-auto">
      <button
        type="button"
        onClick={() => duplicateSelection()}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
        title="Duplicate [⌘D]"
      >
        <Copy size={13} />
      </button>

      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('trigger-frame-selected'))}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-300 hover:text-cyan-300 hover:bg-white/8 transition-colors cursor-pointer"
        title="Focus / Frame [F]"
      >
        <Crosshair size={13} />
      </button>

      <button
        type="button"
        onClick={() => toggleIsolateSelected()}
        className={`h-7 px-2 rounded-lg flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
          isIsolated
            ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
            : 'text-zinc-300 hover:text-white hover:bg-white/8 border border-transparent'
        }`}
        title={isIsolated ? 'Exit Solo / Isolate [Esc]' : 'Solo / Isolate Selected [I]'}
      >
        <Focus size={13} />
        <span className="hidden md:inline">Solo</span>
      </button>

      <button
        type="button"
        onClick={() => snapSelectedToGround()}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-300 hover:text-emerald-300 hover:bg-white/8 transition-colors cursor-pointer"
        title="Ground to Floor (Z = 0)"
      >
        <ArrowDownToLine size={13} />
      </button>

      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('trigger-fit-to-target'))}
        disabled={isLocked}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-300 hover:text-indigo-300 hover:bg-white/8 disabled:opacity-40 transition-colors cursor-pointer"
        title="Fit to Target Proportion (Image 40%, Face 85%, Surface 0.5m)"
      >
        <Maximize2 size={13} />
      </button>

      {transformMode === 'scale' && (
        <button
          type="button"
          onClick={() => toggleUniformScaleLocked()}
          className={`h-7 px-2 rounded-lg flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
            uniformScaleLocked
              ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/40'
              : 'text-zinc-400 hover:text-white hover:bg-white/8 border border-transparent'
          }`}
          title={
            uniformScaleLocked
              ? 'Aspect Ratio Locked (Shift overrides during drag)'
              : 'Free Axis Scaling (Shift locks during drag)'
          }
        >
          {uniformScaleLocked ? <Link size={12} /> : <Unlink size={12} />}
          <span className="hidden md:inline">{uniformScaleLocked ? 'Ratio' : 'Free'}</span>
        </button>
      )}

      {selIds.length >= 2 && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setAlignOpen((v) => !v)}
            className={`h-7 px-2 rounded-lg flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
              alignOpen
                ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/40'
                : 'text-zinc-300 hover:text-white hover:bg-white/8 border border-transparent'
            }`}
            title="Align & Distribute"
          >
            <AlignCenterHorizontal size={13} />
            <span className="hidden md:inline">Align</span>
            <ChevronDown size={10} />
          </button>

          {alignOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setAlignOpen(false)} />
              <div className="absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 z-50 min-w-[180px] rounded-xl bg-[#121217]/98 border border-white/12 shadow-2xl p-1.5 flex flex-col gap-0.5 text-[11px]">
                <div className="px-2 py-0.5 text-[9.5px] uppercase tracking-wider text-zinc-500 font-semibold">
                  Align Centers
                </div>
                <button
                  type="button"
                  onClick={() => {
                    alignSelectedObjects('x', 'center');
                    setAlignOpen(false);
                  }}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-zinc-200 hover:bg-white/8 cursor-pointer"
                >
                  <AlignCenterHorizontal size={12} /> Align X Center
                </button>
                <button
                  type="button"
                  onClick={() => {
                    alignSelectedObjects('y', 'center');
                    setAlignOpen(false);
                  }}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-zinc-200 hover:bg-white/8 cursor-pointer"
                >
                  <AlignCenterVertical size={12} /> Align Y Center
                </button>
                <button
                  type="button"
                  onClick={() => {
                    alignSelectedObjects('z', 'center');
                    setAlignOpen(false);
                  }}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-zinc-200 hover:bg-white/8 cursor-pointer"
                >
                  <AlignCenterVertical size={12} /> Align Z Center
                </button>

                {selIds.length >= 3 && (
                  <>
                    <div className="h-px bg-white/8 my-1" />
                    <div className="px-2 py-0.5 text-[9.5px] uppercase tracking-wider text-zinc-500 font-semibold">
                      Distribute Evenly
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        distributeSelectedObjects('x');
                        setAlignOpen(false);
                      }}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-zinc-200 hover:bg-white/8 cursor-pointer"
                    >
                      <AlignHorizontalDistributeCenter size={12} /> Distribute X
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        distributeSelectedObjects('y');
                        setAlignOpen(false);
                      }}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-zinc-200 hover:bg-white/8 cursor-pointer"
                    >
                      <AlignVerticalDistributeCenter size={12} /> Distribute Y
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        distributeSelectedObjects('z');
                        setAlignOpen(false);
                      }}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-zinc-200 hover:bg-white/8 cursor-pointer"
                    >
                      <AlignVerticalDistributeCenter size={12} /> Distribute Z
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <div className="w-px h-4 bg-white/10 mx-0.5" />

      <button
        type="button"
        onClick={() => {
          const next = isHidden;
          selIds.forEach((id) => updateObject(id, { visible: next }));
        }}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
        title={isHidden ? 'Show Object' : 'Hide Object'}
      >
        {isHidden ? <EyeOff size={13} className="text-zinc-500" /> : <Eye size={13} />}
      </button>

      <button
        type="button"
        onClick={() => {
          const next = !isLocked;
          selIds.forEach((id) => updateObject(id, { locked: next }));
        }}
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
          isLocked
            ? 'text-amber-300 bg-amber-500/15 hover:bg-amber-500/25'
            : 'text-zinc-300 hover:text-white hover:bg-white/8'
        }`}
        title={isLocked ? 'Unlock Object' : 'Lock Object'}
      >
        {isLocked ? <Lock size={13} /> : <Unlock size={13} />}
      </button>

      {canDelete && (
        <button
          type="button"
          onClick={() => deleteSelection()}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-red-300 hover:bg-red-500/15 transition-colors cursor-pointer"
          title="Delete [Del]"
        >
          <Trash2 size={13} />
        </button>
      )}
    </div>
  );
};
