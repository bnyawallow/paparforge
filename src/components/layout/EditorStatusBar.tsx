import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Info,
  Redo2,
  Trash2,
  Undo2,
  X,
  XCircle,
  Maximize2,
  Move,
  RotateCw,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useTheme } from '../../lib/theme';

type LogFilter = 'all' | 'info' | 'warning' | 'error';

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '--:--:--';
  }
}

function levelMeta(level: 'info' | 'success' | 'warning' | 'error', isLight = false) {
  switch (level) {
    case 'error':
      return {
        icon: <XCircle size={12} className={isLight ? 'text-[#B91C1C] shrink-0' : 'text-red-400 shrink-0'} />,
        textClass: isLight ? 'text-[#B91C1C]' : 'text-red-300',
        label: 'Error',
      };
    case 'warning':
      return {
        icon: <AlertTriangle size={12} className={isLight ? 'text-[#B45309] shrink-0' : 'text-amber-400 shrink-0'} />,
        textClass: isLight ? 'text-[#B45309]' : 'text-amber-300',
        label: 'Warning',
      };
    case 'success':
      return {
        icon: <CheckCircle2 size={12} className={isLight ? 'text-[#047857] shrink-0' : 'text-emerald-400 shrink-0'} />,
        textClass: isLight ? 'text-[#047857]' : 'text-emerald-300',
        label: 'OK',
      };
    default:
      return {
        icon: <Info size={12} className={isLight ? 'text-[#1D4ED8] shrink-0' : 'text-[#60A5FA] shrink-0'} />,
        textClass: isLight ? 'text-slate-700' : 'text-slate-300',
        label: 'Info',
      };
  }
}

export const EditorStatusBar: React.FC = () => {
  const t = useTheme();
  const isLight = t.isLight;
  const isPreviewMode = useEditorStore((s) => s.isPreviewMode);
  const messageLog = useEditorStore((s) => s.messageLog);
  const unreadAlertCount = useEditorStore((s) => s.unreadAlertCount);
  const previewEngineStatus = useEditorStore((s) => s.previewEngineStatus);
  const markAlertsRead = useEditorStore((s) => s.markAlertsRead);
  const clearMessageLog = useEditorStore((s) => s.clearMessageLog);

  const activeTransformCallout = useEditorStore((s) => s.activeTransformCallout);
  const activeTransformAxis = useEditorStore((s) => s.activeTransformAxis);
  const transformSpace = useEditorStore((s) => s.transformSpace);
  const selectionMetrics = useEditorStore((s) => s.selectionMetrics);
  const selectedObjectId = useEditorStore((s) => s.selectedObjectId);
  const selectedObjectIds = useEditorStore((s) => s.selectedObjectIds);

  const pastCount = useEditorStore((s) => s.past.length);
  const futureCount = useEditorStore((s) => s.future.length);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);

  const [isLogOpen, setIsLogOpen] = useState(false);
  const [filter, setFilter] = useState<LogFilter>('all');
  const [copied, setCopied] = useState(false);

  const filteredMessages = useMemo(() => {
    const list = filter === 'all'
      ? messageLog
      : filter === 'info'
        ? messageLog.filter((m) => m.level === 'info' || m.level === 'success')
        : messageLog.filter((m) => m.level === filter);
    return [...list].reverse();
  }, [messageLog, filter]);

  const counts = useMemo(() => {
    let warnings = 0;
    let errors = 0;
    for (const m of messageLog) {
      if (m.level === 'warning') warnings += 1;
      if (m.level === 'error') errors += 1;
    }
    return { warnings, errors };
  }, [messageLog]);

  const latest = messageLog.length > 0 ? messageLog[messageLog.length - 1] : null;
  const hasSelection = !isPreviewMode && Boolean(selectedObjectId || selectedObjectIds.length > 0);
  const showMetrics = hasSelection && selectionMetrics && selectionMetrics.objectId === selectedObjectId;

  const toggleLog = (nextFilter?: LogFilter) => {
    if (nextFilter) {
      setFilter(nextFilter);
      setIsLogOpen(true);
      if (unreadAlertCount > 0) markAlertsRead();
      return;
    }
    const next = !isLogOpen;
    setIsLogOpen(next);
    if (next && unreadAlertCount > 0) {
      markAlertsRead();
    }
  };

  const handleCopyLog = async () => {
    const text = messageLog
      .map(
        (m) =>
          `[${formatTime(m.timestamp)}] [${m.level.toUpperCase()}] ${m.message}${
            m.count > 1 ? ` (x${m.count})` : ''
          }`
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(text || 'No status messages logged.');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable inside restricted iframes
    }
  };

  const renderLiveTransform = () => {
    if (activeTransformCallout && activeTransformCallout.active) {
      const { mode, axis, x, y, z, deltaX, deltaY, deltaZ, unit, isSnapped, snapLabel, space } =
        activeTransformCallout;
      const resolvedSpace = (space || transformSpace).toUpperCase();
      const rawAxis = (axis || activeTransformAxis || '').toUpperCase();
      const formatVal = (n: number) => (Number.isFinite(n) ? n.toFixed(mode === 'rotate' ? 1 : 2) : '0.00');
      const fmtDelta = (d?: number) => {
        if (d === undefined || Math.abs(d) < 0.005) return '';
        return ` (${d > 0 ? '+' : ''}${d.toFixed(mode === 'rotate' ? 1 : 2)})`;
      };

      const modeIcon =
        mode === 'translate' ? (
          <Move size={12} className="text-indigo-400 shrink-0" />
        ) : mode === 'rotate' ? (
          <RotateCw size={12} className="text-emerald-400 shrink-0" />
        ) : (
          <Maximize2 size={12} className="text-purple-400 shrink-0" />
        );

      const primaryValue =
        rawAxis === 'Y'
          ? `Y ${formatVal(y)}${unit}${fmtDelta(deltaY)}`
          : rawAxis === 'Z'
            ? `Z ${formatVal(z)}${unit}${fmtDelta(deltaZ)}`
            : rawAxis === 'X'
              ? `X ${formatVal(x)}${unit}${fmtDelta(deltaX)}`
              : `${formatVal(x)} / ${formatVal(y)} / ${formatVal(z)}${unit}`;

      return (
        <div className={`flex items-center gap-1.5 min-w-0 tabular-nums ${isLight ? 'text-zinc-900' : 'text-zinc-100'}`}>
          {modeIcon}
          <span className="font-semibold capitalize">{mode}</span>
          {rawAxis && (
            <>
              <span className={isLight ? 'text-zinc-400' : 'text-zinc-600'}>·</span>
              <span className={`font-mono ${isLight ? 'text-indigo-600' : 'text-indigo-300'}`}>{rawAxis}</span>
            </>
          )}
          <span className={isLight ? 'text-zinc-400' : 'text-zinc-600'}>·</span>
          <span className={`text-[10px] font-mono hidden sm:inline ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>{resolvedSpace}</span>
          <span className={`${isLight ? 'text-zinc-400' : 'text-zinc-600'} hidden sm:inline`}>·</span>
          <span className="font-mono truncate">{primaryValue}</span>
          {isSnapped && (
            <>
              <span className={`${isLight ? 'text-zinc-400' : 'text-zinc-600'} hidden md:inline`}>·</span>
              <span className={`${isLight ? 'text-amber-600' : 'text-amber-300'} text-[10px] font-mono hidden md:inline`}>
                {snapLabel || 'Snap'}
              </span>
            </>
          )}
        </div>
      );
    }

    if (activeTransformAxis) {
      return (
        <div className={`flex items-center gap-1.5 min-w-0 tabular-nums ${isLight ? 'text-zinc-700' : 'text-zinc-300'}`}>
          <Move size={12} className="text-indigo-500 shrink-0" />
          <span className={`font-mono ${isLight ? 'text-indigo-600' : 'text-indigo-300'}`}>{activeTransformAxis}</span>
          <span className={isLight ? 'text-zinc-400' : 'text-zinc-600'}>·</span>
          <span className="truncate">
            Drag to transform in {transformSpace} space
          </span>
        </div>
      );
    }

    return null;
  };

  const liveTransformNode = renderLiveTransform();

  return (
    <div className="relative z-40 shrink-0 w-full select-none">
      {/* Expandable Message History Drawer */}
      {isLogOpen && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setIsLogOpen(false)}
          />
          <div
            className={`absolute bottom-full left-0 sm:left-2 right-0 sm:right-auto sm:w-[540px] max-w-full z-40 mb-0 sm:mb-1 rounded-none sm:rounded-xl border-t sm:border shadow-2xl flex flex-col max-h-[42vh] backdrop-blur-xl ${
              isLight
                ? 'bg-white/98 border-zinc-200 shadow-zinc-900/15'
                : 'bg-[#111116]/98 border-white/12 shadow-black/80'
            }`}
          >
            <div className={`flex items-center justify-between gap-2 px-3 py-2 border-b ${isLight ? 'border-zinc-200' : 'border-white/10'}`}>
              <div className="flex items-center gap-1">
                {(['all', 'info', 'warning', 'error'] as LogFilter[]).map((key) => {
                  const active = filter === key;
                  const label =
                    key === 'all'
                      ? `All (${messageLog.length})`
                      : key === 'warning'
                        ? `Warn (${counts.warnings})`
                        : key === 'error'
                          ? `Err (${counts.errors})`
                          : 'Info';
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer tabular-nums ${
                        active
                          ? (isLight ? 'bg-zinc-900 text-white' : 'bg-white/12 text-white')
                          : (isLight ? 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100' : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5')
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyLog}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${isLight ? 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100' : 'text-zinc-400 hover:text-white hover:bg-white/8'}`}
                  title={copied ? 'Copied log' : 'Copy log'}
                >
                  <Copy size={12} className={copied ? 'text-emerald-500' : ''} />
                </button>
                <button
                  type="button"
                  onClick={() => clearMessageLog()}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${isLight ? 'text-zinc-500 hover:text-red-600 hover:bg-red-50' : 'text-zinc-400 hover:text-red-300 hover:bg-white/8'}`}
                  title="Clear message log"
                >
                  <Trash2 size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsLogOpen(false)}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${isLight ? 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100' : 'text-zinc-400 hover:text-white hover:bg-white/8'}`}
                  title="Close message log"
                >
                  <X size={13} />
                </button>
              </div>
            </div>

            <div className={`flex-1 overflow-y-auto divide-y ${isLight ? 'divide-zinc-100' : 'divide-white/5'}`}>
              {filteredMessages.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-zinc-500">
                  No messages in this view.
                </div>
              ) : (
                filteredMessages.map((entry) => {
                  const meta = levelMeta(entry.level, isLight);
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-start gap-2 px-3 py-2 text-[11px] leading-snug ${isLight ? 'hover:bg-zinc-50' : 'hover:bg-white/[0.03]'}`}
                    >
                      <span className="mt-0.5">{meta.icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className={`${meta.textClass} break-words`}>
                          {entry.message}
                          {entry.count > 1 && (
                            <span className="ml-1.5 text-[10px] font-mono text-zinc-500 tabular-nums">
                              ×{entry.count}
                            </span>
                          )}
                        </div>
                        {entry.source && (
                          <div className="text-[10px] text-zinc-500 mt-0.5">{entry.source}</div>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0 tabular-nums">
                        {formatTime(entry.timestamp)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      {/* Slim Docked Bottom Status Bar */}
      <div
        id="editor-status-bar"
        className={`h-8 sm:h-7 px-2.5 sm:px-3 border-t backdrop-blur-md flex items-center justify-between gap-2 text-[11px] ${
          isLight
            ? 'bg-white/95 border-zinc-200 text-zinc-700'
            : 'bg-[#0e0e13]/96 border-white/10 text-zinc-300'
        }`}
      >
        {/* Left: Preview Status Badge + Message / Live Transform Readout */}
        <button
          type="button"
          onClick={() => toggleLog()}
          className={`flex items-center gap-1.5 min-w-0 flex-1 text-left transition-colors cursor-pointer ${
            isLight ? 'hover:text-zinc-950' : 'hover:text-white'
          }`}
          title={isPreviewMode ? 'Toggle live preview console & error logs' : 'Toggle message history log'}
        >
          {isPreviewMode && (
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-mono shrink-0 border ${
                previewEngineStatus.state === 'detected' || previewEngineStatus.state === 'ready'
                  ? (isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25')
                  : previewEngineStatus.state === 'lost' || previewEngineStatus.state === 'fallback'
                    ? (isLight ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-amber-500/15 text-amber-300 border-amber-500/25')
                    : previewEngineStatus.state === 'error'
                      ? (isLight ? 'bg-red-50 text-red-700 border-red-200' : 'bg-red-500/15 text-red-300 border-red-500/25')
                      : (isLight ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25')
              }`}
            >
              {previewEngineStatus.label}
            </span>
          )}
          {!isPreviewMode && liveTransformNode ? (
            liveTransformNode
          ) : latest ? (
            <>
              {levelMeta(latest.level, isLight).icon}
              <span className={`truncate ${levelMeta(latest.level, isLight).textClass}`}>
                {latest.message}
              </span>
              {latest.count > 1 && (
                <span className="text-[10px] font-mono text-zinc-500 shrink-0 tabular-nums">
                  ×{latest.count}
                </span>
              )}
            </>
          ) : (
            <>
              <Info size={12} className="text-zinc-500 shrink-0" />
              <span className="text-zinc-500 truncate">
                {isPreviewMode ? 'Listening for AR runtime & console logs…' : 'Ready'}
              </span>
            </>
          )}
          <span className="text-zinc-500 shrink-0 ml-0.5">
            {isLogOpen ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
          </span>
        </button>

        {/* Right: Live Dimensions · Alert Counts · Undo/Redo */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 tabular-nums">
          {showMetrics && selectionMetrics && (
            <>
              <span
                className={`font-mono text-[10px] sm:text-[10.5px] whitespace-nowrap ${isLight ? 'text-zinc-600' : 'text-zinc-300'}`}
                title={`Bounding box in meters and percentage of ${selectionMetrics.referenceLabel}`}
              >
                <span className="hidden md:inline">
                  {selectionMetrics.width.toFixed(2)}×{selectionMetrics.height.toFixed(2)}×
                  {selectionMetrics.depth.toFixed(2)} m ·{' '}
                </span>
                <span className={isLight ? 'text-indigo-600' : 'text-indigo-300'}>{selectionMetrics.coveragePercent}%</span>
                <span className="hidden sm:inline text-zinc-500"> {selectionMetrics.referenceLabel}</span>
              </span>
              <span className={`w-px h-3.5 ${isLight ? 'bg-zinc-200' : 'bg-white/10'}`} />
            </>
          )}

          {(counts.errors > 0 || counts.warnings > 0) && (
            <>
              <button
                type="button"
                onClick={() => toggleLog(counts.errors > 0 ? 'error' : 'warning')}
                className="flex items-center gap-1.5 text-[10.5px] font-mono cursor-pointer hover:opacity-90"
                title="Inspect warnings and errors"
              >
                {counts.errors > 0 && (
                  <span className={`flex items-center gap-0.5 ${isLight ? 'text-red-600' : 'text-red-400'}`}>
                    <XCircle size={11} />
                    {counts.errors}
                  </span>
                )}
                {counts.warnings > 0 && (
                  <span className={`flex items-center gap-0.5 ${isLight ? 'text-amber-600' : 'text-amber-400'}`}>
                    <AlertTriangle size={11} />
                    {counts.warnings}
                  </span>
                )}
                {unreadAlertCount > 0 && (
                  <span className="sr-only">{unreadAlertCount} unread alerts</span>
                )}
              </button>
              <span className={`w-px h-3.5 ${isLight ? 'bg-zinc-200' : 'bg-white/10'}`} />
            </>
          )}

          {isPreviewMode ? (
            <button
              type="button"
              onClick={() => toggleLog()}
              className={`px-2 py-0.5 rounded font-mono text-[10.5px] transition-colors cursor-pointer ${
                isLogOpen
                  ? (isLight ? 'bg-zinc-900 text-white' : 'bg-white/15 text-white')
                  : (isLight ? 'text-zinc-700 hover:bg-zinc-100' : 'text-zinc-300 hover:bg-white/10')
              }`}
              title="Open preview runtime console"
            >
              Console ({messageLog.length})
            </button>
          ) : (
            <div className="flex items-center gap-1 text-[10.5px] font-mono">
              <button
                type="button"
                onClick={() => undo()}
                disabled={pastCount === 0}
                className={`flex items-center gap-0.5 px-1 py-0.5 rounded transition-colors cursor-pointer disabled:cursor-default disabled:hover:bg-transparent ${
                  isLight
                    ? 'text-zinc-700 hover:bg-zinc-100 disabled:text-zinc-400'
                    : 'text-zinc-300 hover:bg-white/8 disabled:text-zinc-600'
                }`}
                title="Undo [⌘Z / Ctrl+Z]"
              >
                <Undo2 size={11} />
                <span>{pastCount}</span>
              </button>
              <span className={isLight ? 'text-zinc-300' : 'text-zinc-600'}>·</span>
              <button
                type="button"
                onClick={() => redo()}
                disabled={futureCount === 0}
                className={`flex items-center gap-0.5 px-1 py-0.5 rounded transition-colors cursor-pointer disabled:cursor-default disabled:hover:bg-transparent ${
                  isLight
                    ? 'text-zinc-700 hover:bg-zinc-100 disabled:text-zinc-400'
                    : 'text-zinc-300 hover:bg-white/8 disabled:text-zinc-600'
                }`}
                title="Redo [⌘⇧Z / Ctrl+Y]"
              >
                <Redo2 size={11} />
                <span>{futureCount}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
