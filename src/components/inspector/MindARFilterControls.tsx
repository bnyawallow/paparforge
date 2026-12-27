import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';

export const MINDAR_FILTER_DEFAULTS = {
  filterMinCF: 0.0001,
  filterBeta: 0.001,
  missTolerance: 5,
} as const;

export const MINDAR_FILTER_BOUNDS = {
  filterMinCF: { min: 0.00001, max: 1 },
  filterBeta: { min: 0.0001, max: 10 },
  missTolerance: { min: 0, max: 60 },
} as const;

const PRESETS = [
  {
    id: 'steady',
    label: 'Steady',
    filterMinCF: 0.00005,
    filterBeta: 0.0005,
    missTolerance: 10,
  },
  {
    id: 'balanced',
    label: 'Balanced',
    filterMinCF: 0.0001,
    filterBeta: 0.001,
    missTolerance: 5,
  },
  {
    id: 'snappy',
    label: 'Snappy',
    filterMinCF: 0.001,
    filterBeta: 0.01,
    missTolerance: 3,
  },
] as const;

function sanitizeFloat(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' ? val : parseFloat(String(val));
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeInt(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' ? val : parseInt(String(val), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function formatFilterNumber(val: number): string {
  if (!Number.isFinite(val)) return '';
  if (val >= 0.01) return String(Number(val.toFixed(4)));
  return String(Number(val.toFixed(6)));
}

function toLogSlider(value: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  const lo = Math.log10(min);
  const hi = Math.log10(max);
  return Math.round(((Math.log10(clamped) - lo) / (hi - lo)) * 100);
}

function fromLogSlider(pos: number, min: number, max: number): number {
  const lo = Math.log10(min);
  const hi = Math.log10(max);
  const raw = Math.pow(10, lo + (Math.min(100, Math.max(0, pos)) / 100) * (hi - lo));
  if (raw < 0.0001) return Number(raw.toFixed(5));
  if (raw < 0.001) return Number(raw.toFixed(4));
  if (raw < 0.01) return Number(raw.toFixed(4));
  if (raw < 0.1) return Number(raw.toFixed(3));
  return Number(raw.toFixed(2));
}

interface MindARFilterControlsProps {
  targetId?: string;
}

export function MindARFilterControls({ targetId }: MindARFilterControlsProps) {
  const objects = useEditorStore((s) => s.objects);
  const rootObjects = useEditorStore((s) => s.rootObjects);
  const updateObject = useEditorStore((s) => s.updateObject);
  const editorTheme = useEditorStore((s) => s.editorTheme);
  const isLight = editorTheme === 'light';

  const imageTargets = useMemo(() => {
    const ordered: Array<typeof objects[string]> = [];
    rootObjects.forEach((id) => {
      const obj = objects[id];
      if (obj && obj.type === 'imageTarget') ordered.push(obj);
    });
    Object.values(objects).forEach((obj) => {
      if (obj && obj.type === 'imageTarget' && !ordered.includes(obj)) {
        ordered.push(obj);
      }
    });
    return ordered;
  }, [objects, rootObjects]);

  const activeTarget = useMemo(() => {
    if (targetId && objects[targetId]?.type === 'imageTarget') {
      return objects[targetId];
    }
    return imageTargets[0] || null;
  }, [targetId, objects, imageTargets]);

  const currentMinCF = sanitizeFloat(
    activeTarget?.properties?.filterMinCF,
    MINDAR_FILTER_DEFAULTS.filterMinCF,
    MINDAR_FILTER_BOUNDS.filterMinCF.min,
    MINDAR_FILTER_BOUNDS.filterMinCF.max
  );
  const currentBeta = sanitizeFloat(
    activeTarget?.properties?.filterBeta,
    MINDAR_FILTER_DEFAULTS.filterBeta,
    MINDAR_FILTER_BOUNDS.filterBeta.min,
    MINDAR_FILTER_BOUNDS.filterBeta.max
  );
  const currentMiss = sanitizeInt(
    activeTarget?.properties?.missTolerance,
    MINDAR_FILTER_DEFAULTS.missTolerance,
    MINDAR_FILTER_BOUNDS.missTolerance.min,
    MINDAR_FILTER_BOUNDS.missTolerance.max
  );

  const [draftMinCF, setDraftMinCF] = useState(() => formatFilterNumber(currentMinCF));
  const [draftBeta, setDraftBeta] = useState(() => formatFilterNumber(currentBeta));
  const [draftMiss, setDraftMiss] = useState(() => String(currentMiss));
  const [focusedField, setFocusedField] = useState<'minCF' | 'beta' | 'miss' | null>(null);

  useEffect(() => {
    if (focusedField !== 'minCF') {
      setDraftMinCF(formatFilterNumber(currentMinCF));
    }
  }, [currentMinCF, activeTarget?.id, focusedField]);

  useEffect(() => {
    if (focusedField !== 'beta') {
      setDraftBeta(formatFilterNumber(currentBeta));
    }
  }, [currentBeta, activeTarget?.id, focusedField]);

  useEffect(() => {
    if (focusedField !== 'miss') {
      setDraftMiss(String(currentMiss));
    }
  }, [currentMiss, activeTarget?.id, focusedField]);

  const applyUpdates = (updates: Partial<{ filterMinCF: number; filterBeta: number; missTolerance: number }>) => {
    if (imageTargets.length === 0) return;
    // MindAR configures One-Euro smoothing and miss tolerance on the scene-level
    // mindar-image component, so keep all image targets synchronized.
    imageTargets.forEach((tgt) => {
      updateObject(tgt.id, {
        properties: {
          ...tgt.properties,
          ...updates,
        },
      });
    });
  };

  if (!activeTarget) {
    return null;
  }

  const isDefault =
    Math.abs(currentMinCF - MINDAR_FILTER_DEFAULTS.filterMinCF) < 1e-7 &&
    Math.abs(currentBeta - MINDAR_FILTER_DEFAULTS.filterBeta) < 1e-7 &&
    currentMiss === MINDAR_FILTER_DEFAULTS.missTolerance;

  const activePreset = PRESETS.find(
    (p) =>
      Math.abs(currentMinCF - p.filterMinCF) < 1e-7 &&
      Math.abs(currentBeta - p.filterBeta) < 1e-7 &&
      currentMiss === p.missTolerance
  )?.id;

  const cardClass = isLight
    ? 'bg-black/[0.03] border-black/[0.08]'
    : 'bg-[#141418] border-white/[0.08]';
  const headingClass = isLight ? 'text-zinc-800' : 'text-zinc-200';
  const labelClass = isLight ? 'text-zinc-700' : 'text-zinc-300';
  const hintClass = isLight ? 'text-zinc-500' : 'text-zinc-500';
  const inputClass = isLight
    ? 'bg-white border-black/15 text-zinc-900 focus:border-blue-500'
    : 'bg-[#0A0A0C] border-white/[0.12] text-zinc-100 focus:border-blue-500';
  const pillIdle = isLight
    ? 'bg-white border-black/10 text-zinc-600 hover:bg-black/[0.04]'
    : 'bg-[#1C1C22] border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/[0.16]';
  const pillActive = isLight
    ? 'bg-blue-600 border-blue-600 text-white'
    : 'bg-blue-500/20 border-blue-500/50 text-blue-300';
  const dividerClass = isLight ? 'border-black/[0.07]' : 'border-white/[0.07]';

  return (
    <div className={`flex flex-col gap-2.5 p-2.5 rounded-xl border ${cardClass}`}>
      <div className={`flex items-center justify-between gap-2 pb-1.5 border-b ${dividerClass}`}>
        <span className={`text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1.5 ${headingClass}`}>
          <SlidersHorizontal size={11} className="text-blue-400 shrink-0" />
          MindAR Tracking Filters
        </span>
        <button
          type="button"
          onClick={() => {
            applyUpdates({ ...MINDAR_FILTER_DEFAULTS });
            setDraftMinCF(formatFilterNumber(MINDAR_FILTER_DEFAULTS.filterMinCF));
            setDraftBeta(formatFilterNumber(MINDAR_FILTER_DEFAULTS.filterBeta));
            setDraftMiss(String(MINDAR_FILTER_DEFAULTS.missTolerance));
          }}
          disabled={isDefault}
          className={`flex items-center gap-1 text-[9px] font-medium px-1.5 py-0.5 rounded border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default ${pillIdle}`}
          title="Reset MindAR filters to defaults (0.0001 / 0.001 / 5)"
        >
          <RotateCcw size={9} />
          Reset
        </button>
      </div>

      {/* Quick Tuning Presets */}
      <div className="grid grid-cols-3 gap-1">
        {PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              applyUpdates({
                filterMinCF: preset.filterMinCF,
                filterBeta: preset.filterBeta,
                missTolerance: preset.missTolerance,
              });
              setDraftMinCF(formatFilterNumber(preset.filterMinCF));
              setDraftBeta(formatFilterNumber(preset.filterBeta));
              setDraftMiss(String(preset.missTolerance));
            }}
            className={`py-1 px-1.5 rounded-md text-[10px] font-medium border transition-colors cursor-pointer ${
              activePreset === preset.id ? pillActive : pillIdle
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* filterMinCF */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`mindar-mincf-${activeTarget.id}`} className={`text-[10px] font-medium ${labelClass}`}>
            filterMinCF
          </label>
          <input
            id={`mindar-mincf-${activeTarget.id}`}
            type="text"
            inputMode="decimal"
            value={draftMinCF}
            onFocus={() => setFocusedField('minCF')}
            onChange={(e) => {
              const raw = e.target.value;
              setDraftMinCF(raw);
              const parsed = parseFloat(raw);
              if (Number.isFinite(parsed) && parsed > 0) {
                const clamped = Math.min(MINDAR_FILTER_BOUNDS.filterMinCF.max, Math.max(MINDAR_FILTER_BOUNDS.filterMinCF.min, parsed));
                applyUpdates({ filterMinCF: clamped });
              }
            }}
            onBlur={() => {
              setFocusedField(null);
              const parsed = parseFloat(draftMinCF);
              const next =
                Number.isFinite(parsed) && parsed > 0
                  ? Math.min(MINDAR_FILTER_BOUNDS.filterMinCF.max, Math.max(MINDAR_FILTER_BOUNDS.filterMinCF.min, parsed))
                  : currentMinCF;
              applyUpdates({ filterMinCF: next });
              setDraftMinCF(formatFilterNumber(next));
            }}
            className={`w-24 px-1.5 py-1 rounded border text-[10px] font-mono tabular-nums text-right outline-none transition-colors ${inputClass}`}
          />
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          aria-label="filterMinCF slider"
          value={toLogSlider(currentMinCF, MINDAR_FILTER_BOUNDS.filterMinCF.min, 0.1)}
          onChange={(e) => {
            const val = fromLogSlider(Number(e.target.value), MINDAR_FILTER_BOUNDS.filterMinCF.min, 0.1);
            applyUpdates({ filterMinCF: val });
            setDraftMinCF(formatFilterNumber(val));
          }}
          className="accent-blue-500 w-full h-1 cursor-pointer"
        />
        <span className={`text-[9px] leading-tight ${hintClass}`}>
          Jitter reduction (0.00001–1). Lower = steadier when still.
        </span>
      </div>

      {/* filterBeta */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`mindar-beta-${activeTarget.id}`} className={`text-[10px] font-medium ${labelClass}`}>
            filterBeta
          </label>
          <input
            id={`mindar-beta-${activeTarget.id}`}
            type="text"
            inputMode="decimal"
            value={draftBeta}
            onFocus={() => setFocusedField('beta')}
            onChange={(e) => {
              const raw = e.target.value;
              setDraftBeta(raw);
              const parsed = parseFloat(raw);
              if (Number.isFinite(parsed) && parsed > 0) {
                const clamped = Math.min(MINDAR_FILTER_BOUNDS.filterBeta.max, Math.max(MINDAR_FILTER_BOUNDS.filterBeta.min, parsed));
                applyUpdates({ filterBeta: clamped });
              }
            }}
            onBlur={() => {
              setFocusedField(null);
              const parsed = parseFloat(draftBeta);
              const next =
                Number.isFinite(parsed) && parsed > 0
                  ? Math.min(MINDAR_FILTER_BOUNDS.filterBeta.max, Math.max(MINDAR_FILTER_BOUNDS.filterBeta.min, parsed))
                  : currentBeta;
              applyUpdates({ filterBeta: next });
              setDraftBeta(formatFilterNumber(next));
            }}
            className={`w-24 px-1.5 py-1 rounded border text-[10px] font-mono tabular-nums text-right outline-none transition-colors ${inputClass}`}
          />
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          aria-label="filterBeta slider"
          value={toLogSlider(currentBeta, MINDAR_FILTER_BOUNDS.filterBeta.min, 1)}
          onChange={(e) => {
            const val = fromLogSlider(Number(e.target.value), MINDAR_FILTER_BOUNDS.filterBeta.min, 1);
            applyUpdates({ filterBeta: val });
            setDraftBeta(formatFilterNumber(val));
          }}
          className="accent-blue-500 w-full h-1 cursor-pointer"
        />
        <span className={`text-[9px] leading-tight ${hintClass}`}>
          Speed response (0.0001–10). Higher = less lag on fast moves.
        </span>
      </div>

      {/* missTolerance */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`mindar-miss-${activeTarget.id}`} className={`text-[10px] font-medium ${labelClass}`}>
            missTolerance
          </label>
          <input
            id={`mindar-miss-${activeTarget.id}`}
            type="text"
            inputMode="numeric"
            value={draftMiss}
            onFocus={() => setFocusedField('miss')}
            onChange={(e) => {
              const raw = e.target.value;
              setDraftMiss(raw);
              if (/^\d+$/.test(raw.trim())) {
                const parsed = parseInt(raw, 10);
                if (Number.isFinite(parsed)) {
                  const clamped = Math.min(MINDAR_FILTER_BOUNDS.missTolerance.max, Math.max(MINDAR_FILTER_BOUNDS.missTolerance.min, parsed));
                  applyUpdates({ missTolerance: clamped });
                }
              }
            }}
            onBlur={() => {
              setFocusedField(null);
              const parsed = parseInt(draftMiss, 10);
              const next = Number.isFinite(parsed)
                ? Math.min(MINDAR_FILTER_BOUNDS.missTolerance.max, Math.max(MINDAR_FILTER_BOUNDS.missTolerance.min, parsed))
                : currentMiss;
              applyUpdates({ missTolerance: next });
              setDraftMiss(String(next));
            }}
            className={`w-24 px-1.5 py-1 rounded border text-[10px] font-mono tabular-nums text-right outline-none transition-colors ${inputClass}`}
          />
        </div>
        <input
          type="range"
          min={MINDAR_FILTER_BOUNDS.missTolerance.min}
          max={30}
          step={1}
          aria-label="missTolerance slider"
          value={Math.min(30, currentMiss)}
          onChange={(e) => {
            const val = sanitizeInt(e.target.value, MINDAR_FILTER_DEFAULTS.missTolerance, 0, 60);
            applyUpdates({ missTolerance: val });
            setDraftMiss(String(val));
          }}
          className="accent-blue-500 w-full h-1 cursor-pointer"
        />
        <span className={`text-[9px] leading-tight ${hintClass}`}>
          Missed frames tolerated before hiding content (0–60).
        </span>
      </div>

      {imageTargets.length > 1 && (
        <p className={`text-[9px] leading-snug pt-1 border-t ${dividerClass} ${hintClass}`}>
          Applies scene-wide to all {imageTargets.length} image targets in MindAR export.
        </p>
      )}
    </div>
  );
}
