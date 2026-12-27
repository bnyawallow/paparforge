import React, { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp, Hand, Mouse, Navigation, Smartphone } from 'lucide-react';
import { ViewportNavMode } from '../../types';
import { cn } from '../../lib/utils';

interface ViewportGestureHintProps {
  navMode: ViewportNavMode;
  isOrthographic?: boolean;
}

const STORAGE_KEY = 'papar_gesture_hint_collapsed';

export function ViewportGestureHint({
  navMode,
  isOrthographic = false,
}: ViewportGestureHintProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [inputTab, setInputTab] = useState<'trackpad' | 'touch'>(() => {
    if (typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)) {
      return window.innerWidth < 768 ? 'touch' : 'trackpad';
    }
    return 'trackpad';
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? 'true' : 'false');
    } catch {
      // Ignore storage quota errors
    }
  }, [collapsed]);

  const effectiveTab = navMode === 'mouse' ? 'trackpad' : inputTab;

  if (collapsed) {
    return (
      <div className="hidden sm:block absolute bottom-4 right-3.5 z-30 pointer-events-auto select-none">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0B0F17]/88 hover:bg-[#111622]/95 border border-white/12 text-slate-200 hover:text-white text-[11px] font-medium shadow-xl backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Show trackpad & touch navigation hints"
        >
          <Hand size={13} className="text-[#60A5FA]" />
          <span>Gestures</span>
          <ChevronUp size={12} className="text-slate-400" />
        </button>
      </div>
    );
  }

  return (
    <div className="hidden sm:block absolute bottom-4 right-3.5 z-30 pointer-events-auto select-none w-[236px]">
      <div className="bg-[#0B0F17]/88 backdrop-blur-md border border-white/12 rounded-xl shadow-2xl overflow-hidden text-slate-200">
        {/* Compact Header */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
          <div className="flex items-center gap-1.5 min-w-0">
            {navMode === 'fly' ? (
              <Navigation size={12} className="text-[#60A5FA] shrink-0" />
            ) : navMode === 'mouse' ? (
              <Mouse size={12} className="text-[#60A5FA] shrink-0" />
            ) : (
              <Hand size={12} className="text-[#60A5FA] shrink-0" />
            )}
            <span className="text-[11px] font-semibold text-zinc-100 whitespace-nowrap truncate">
              {navMode === 'mouse'
                ? 'Mouse Controls'
                : navMode === 'fly'
                ? 'Fly & Trackpad'
                : 'Trackpad & Touch'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {navMode !== 'mouse' && (
              <div className="flex items-center bg-white/5 rounded-lg p-0.5 border border-white/8">
                <button
                  type="button"
                  onClick={() => setInputTab('trackpad')}
                  className={cn(
                    'px-1.5 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                    effectiveTab === 'trackpad'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  )}
                  title="Trackpad gestures"
                >
                  Pad
                </button>
                <button
                  type="button"
                  onClick={() => setInputTab('touch')}
                  className={cn(
                    'px-1.5 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap flex items-center gap-0.5',
                    effectiveTab === 'touch'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  )}
                  title="Touchscreen gestures"
                >
                  <Smartphone size={9} />
                  <span>Touch</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Minimize gesture guide"
              aria-label="Minimize gesture guide"
            >
              <ChevronDown size={13} />
            </button>
          </div>
        </div>

        {/* Gesture Rows */}
        <div className="p-2.5 space-y-2 text-[11px]">
          {effectiveTab === 'touch' ? (
            <>
              <GestureRow
                icon={<TouchPanGlyph />}
                label="Pan"
                detail="2-finger drag"
              />
              <GestureRow
                icon={<TouchOrbitGlyph />}
                label={isOrthographic ? 'Pan View' : 'Orbit'}
                detail="1-finger drag"
              />
              <GestureRow
                icon={<PinchZoomGlyph />}
                label="Zoom"
                detail="2-finger pinch"
              />
              <GestureRow
                icon={<FocusTapGlyph />}
                label="Focus"
                detail="Double-tap empty"
              />
            </>
          ) : navMode === 'mouse' ? (
            <>
              <GestureRow
                icon={<TouchPanGlyph />}
                label="Pan"
                detail="Right / Space + Drag"
              />
              <GestureRow
                icon={<TouchOrbitGlyph />}
                label={isOrthographic ? 'Pan View' : 'Orbit'}
                detail="Left-Drag"
              />
              <GestureRow
                icon={<PinchZoomGlyph />}
                label="Zoom"
                detail="Wheel / + −"
              />
              <GestureRow
                icon={<FlyKeysGlyph />}
                label="Fly"
                detail="Right-Hold + WASD"
              />
            </>
          ) : (
            <>
              <GestureRow
                icon={<TouchPanGlyph />}
                label="Pan"
                detail="2-finger scroll · Space+Drag"
              />
              <GestureRow
                icon={<TouchOrbitGlyph />}
                label={isOrthographic ? 'Pan View' : 'Orbit'}
                detail="Drag · Alt+Drag"
              />
              <GestureRow
                icon={<PinchZoomGlyph />}
                label="Zoom"
                detail="Pinch · Ctrl+Scroll · + −"
              />
              <GestureRow
                icon={<FlyKeysGlyph />}
                label="Fly"
                detail={navMode === 'fly' ? 'WASD + Q/E · Shift fast' : 'Right-Hold + WASD · Arrows'}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function GestureRow({
  icon,
  label,
  detail,
}: {
  icon: React.ReactNode;
  label: string;
  detail: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 leading-tight">
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-5 h-5 rounded-md bg-white/[0.05] border border-white/8 flex items-center justify-center text-indigo-300 shrink-0">
          {icon}
        </span>
        <span className="font-medium text-zinc-200 whitespace-nowrap">{label}</span>
      </div>
      <span className="text-[10.5px] text-zinc-400 font-mono tabular-nums whitespace-nowrap truncate">
        {detail}
      </span>
    </div>
  );
}

function TouchPanGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 9V5.5a1 1 0 0 1 2 0V9" />
      <path d="M9 9V5.5a1 1 0 0 1 2 0V11" />
      <path d="M3 7.5 1.5 9 3 10.5" />
      <path d="M13 7.5 14.5 9 13 10.5" />
    </svg>
  );
}

function TouchOrbitGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="8" cy="8" rx="6" ry="3.2" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" />
      <path d="M12.5 5.2 14 6.5l-1.6 1" />
    </svg>
  );
}

function PinchZoomGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5.5 5.5 2.5 2.5M2.5 2.5h2.6M2.5 2.5v2.6" />
      <path d="M10.5 10.5 13.5 13.5M13.5 13.5h-2.6M13.5 13.5v-2.6" />
      <circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FlyKeysGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5.7" y="2.2" width="4.6" height="4.2" rx="0.9" />
      <rect x="1.8" y="8.8" width="4.2" height="4.2" rx="0.9" />
      <rect x="6.5" y="8.8" width="4.2" height="4.2" rx="0.9" />
      <rect x="11.2" y="8.8" width="3.2" height="4.2" rx="0.9" />
    </svg>
  );
}

function FocusTapGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="8" r="4.5" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" />
      <path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2" />
    </svg>
  );
}
