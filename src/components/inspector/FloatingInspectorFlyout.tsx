import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { cn } from '../../lib/utils';

export interface FloatingFlyoutPosition {
  right: number;
  top: number;
  maxHeight: number;
  isNarrowViewport: boolean;
}

/**
 * Computes fixed coordinates anchored cleanly to the left edge of the right Properties sidebar,
 * automatically respecting the viewport height and any docked bottom Asset Dock.
 */
export function useFloatingFlyoutPosition(anchorEl: HTMLElement | null): FloatingFlyoutPosition {
  const isAssetBrowserOpen = useEditorStore((s) => s.isAssetBrowserOpen);
  const assetBrowserMode = useEditorStore((s) => s.assetBrowserMode);
  const assetBrowserHeight = useEditorStore((s) => s.assetBrowserHeight);

  const compute = (): FloatingFlyoutPosition => {
    if (typeof window === 'undefined') {
      return { right: 340, top: 64, maxHeight: 600, isNarrowViewport: false };
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isNarrowViewport = vw < 768;

    const dockReserve =
      isAssetBrowserOpen && assetBrowserMode === 'docked'
        ? Math.min(assetBrowserHeight, Math.round(vh * 0.75)) + 36
        : 36;

    if (isNarrowViewport || !anchorEl) {
      return {
        right: 12,
        top: 64,
        maxHeight: Math.max(260, vh - 64 - dockReserve - 16),
        isNarrowViewport,
      };
    }

    const rect = anchorEl.getBoundingClientRect();
    const gap = 12;
    const right = Math.max(12, Math.round(vw - rect.left + gap));
    const top = Math.max(52, Math.min(Math.round(rect.top + 8), Math.max(52, vh - 260)));
    const maxHeight = Math.max(260, vh - top - dockReserve - 12);

    return { right, top, maxHeight, isNarrowViewport: false };
  };

  const [pos, setPos] = useState<FloatingFlyoutPosition>(compute);

  useEffect(() => {
    const update = () => setPos(compute());
    update();

    let ro: ResizeObserver | null = null;
    if (anchorEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(update);
      ro.observe(anchorEl);
    }

    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [anchorEl, isAssetBrowserOpen, assetBrowserMode, assetBrowserHeight]);

  return pos;
}

interface FloatingInspectorFlyoutProps {
  open: boolean;
  onClose: () => void;
  anchorEl: HTMLElement | null;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  width?: number;
  zIndex?: number;
  testId?: string;
  children: React.ReactNode;
}

/**
 * Single floating fly-out overlay rendered via document.body portal so it always floats
 * cleanly above the 3D WebGL viewport and HUD without being clipped by sidebar overflow.
 */
export function FloatingInspectorFlyout({
  open,
  onClose,
  anchorEl,
  title,
  subtitle,
  icon,
  width = 360,
  zIndex = 75,
  testId,
  children,
}: FloatingInspectorFlyoutProps) {
  const editorTheme = useEditorStore((s) => s.editorTheme);
  const pos = useFloatingFlyoutPosition(anchorEl);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const isLight = editorTheme === 'light';
  const clampedWidth = pos.isNarrowViewport
    ? Math.max(260, window.innerWidth - 24)
    : Math.min(width, Math.max(280, window.innerWidth - pos.right - 16));

  return createPortal(
    <>
      {/* Soft backdrop only on narrow/mobile screens */}
      {pos.isNarrowViewport && (
        <div
          className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          style={{ zIndex: zIndex - 1 }}
          onClick={onClose}
        />
      )}

      <div
        role="dialog"
        aria-label={title}
        data-floating-flyout={testId || 'inspector'}
        style={{
          position: 'fixed',
          top: pos.top,
          right: pos.right,
          width: clampedWidth,
          maxHeight: pos.maxHeight,
          zIndex,
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        className={cn(
          'rounded-xl border flex flex-col overflow-hidden backdrop-blur-xl pointer-events-auto ui-panel no-pointer-miss animate-in fade-in slide-in-from-right-2 duration-150',
          isLight
            ? 'bg-white/95 border-zinc-200 text-zinc-900 shadow-[0_18px_48px_rgba(15,23,42,0.16)]'
            : 'bg-[#141418]/96 border-white/[0.12] text-zinc-100 shadow-[0_20px_56px_rgba(0,0,0,0.68)]'
        )}
      >
        {/* Crisp single-row header */}
        <div
          className={cn(
            'px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0',
            isLight ? 'border-zinc-200/80 bg-zinc-50/90' : 'border-white/[0.08] bg-[#18181d]/90'
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            {icon && <div className="shrink-0 flex items-center justify-center">{icon}</div>}
            <div className="min-w-0">
              <h3 className={cn('text-xs font-semibold tracking-tight truncate', isLight ? 'text-zinc-900' : 'text-white')}>
                {title}
              </h3>
              {subtitle && (
                <p className={cn('text-[10px] truncate', isLight ? 'text-zinc-500' : 'text-zinc-400')}>
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={cn(
              'p-1.5 rounded-lg transition-colors cursor-pointer shrink-0',
              isLight ? 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70' : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
            )}
            title="Close panel (Esc)"
          >
            <X size={14} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto overscroll-contain min-h-0">
          {children}
        </div>
      </div>
    </>,
    document.body
  );
}
