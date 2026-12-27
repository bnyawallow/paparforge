import React, { useState, useRef, useEffect } from 'react';
import {
  Settings, Edit3, Camera, Undo2, Redo2, Globe,
  FolderOpen, Edit2, Check, Save, Sun, Moon, LogOut, ShieldAlert, History, QrCode,
  Sliders, Gauge, Maximize, Minimize,
  Keyboard, Smartphone, BookOpen, MoreHorizontal, Layers, Lock
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useAuthStore } from '../../store/useAuthStore';
import { PublishModal } from './PublishModal';
import { TestInARModal } from './TestInARModal';
import { SettingsModal } from './SettingsModal';
import { ProjectDashboardModal } from './ProjectDashboardModal';
import { VersionHistoryModal } from './VersionHistoryModal';
import { MarkerManagerModal } from './MarkerManagerModal';
import { TemplatesLibraryModal } from '../templates/TemplatesLibraryModal';
import { TrackingModeModal } from './TrackingModeModal';
import { UIOptimizerModal } from './UIOptimizerModal';
import { OnboardingModal } from '../onboarding/OnboardingModal';
import { ProjectQRCodeModal } from '../qrcode/ProjectQRCodeModal';
import { SnapToGridMenu } from '../layout/SnapToGridMenu';
import { AlignmentMenu } from '../layout/AlignmentMenu';
import { QuickAddMenu } from './QuickAddMenu';
import { PapARForgeLogo } from '../common/PapARForgeLogo';
import { useTheme } from '../../lib/theme';
import { useNavigate } from 'react-router-dom';

export function Toolbar() {
  const t = useTheme();
  const {
    isPreviewMode,
    setPreviewMode,
    past,
    future,
    undo,
    redo,
    hasUnsavedChanges,
    currentProjectId,
    settings,
    renameProject,
    saveCurrentProject,
    addToast,
    editorTheme,
    toggleEditorTheme,
    isUIOptimizerOpen,
    setIsUIOptimizerOpen,
    isQRCodeModalOpen,
    qrCodeModalProject,
    closeQRCodeModal,
    setIsShortcutsModalOpen,
    isOnboardingModalOpen,
    setIsOnboardingModalOpen,
    optimizeAllSceneMeshesForMobile,
  } = useEditorStore();

  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const [showPublish, setShowPublish] = useState(false);
  const [showTestInAR, setShowTestInAR] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [showMarkerStudio, setShowMarkerStudio] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const showTrackingMode = useEditorStore((s) => s.isTrackingModeModalOpen);
  const setShowTrackingMode = useEditorStore((s) => s.setIsTrackingModeModalOpen);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const [isEditingName, setIsEditingName] = useState(false);
  const [tempProjectName, setTempProjectName] = useState(settings.projectName);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  useEffect(() => {
    if (!showMoreMenu) return;
    const onOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [showMoreMenu]);

  useEffect(() => {
    const onThemeShortcut = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.key.toLowerCase() !== 't') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;
      e.preventDefault();
      const nextTheme = useEditorStore.getState().editorTheme === 'dark' ? 'light' : 'dark';
      toggleEditorTheme();
      addToast(`Switched to ${nextTheme === 'dark' ? 'Dark' : 'Light'} theme`, 'info', 'Theme');
    };
    window.addEventListener('keydown', onThemeShortcut);
    return () => window.removeEventListener('keydown', onThemeShortcut);
  }, [toggleEditorTheme, addToast]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const completed = localStorage.getItem('ar_onboarding_completed');
      if (completed !== 'true') {
        const timer = setTimeout(() => setIsOnboardingModalOpen(true), 800);
        return () => clearTimeout(timer);
      }
    }
  }, [setIsOnboardingModalOpen]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      localStorage.setItem('ar_editor_fullscreen_user_pref', 'enabled');
    } else {
      document.exitFullscreen?.().catch(() => {});
      localStorage.setItem('ar_editor_fullscreen_user_pref', 'disabled');
    }
  };

  const handleSaveName = () => {
    const trimmed = tempProjectName.trim();
    if (trimmed && trimmed !== settings.projectName && currentProjectId) {
      renameProject(currentProjectId, trimmed);
      addToast(`Renamed to "${trimmed}"`);
    }
    setIsEditingName(false);
  };

  const trackingLabel =
    settings.trackingMode === 'face'
      ? 'Face'
      : settings.trackingMode === 'world'
      ? 'World'
      : settings.trackingMode === 'surface'
      ? 'Surface'
      : 'Image';

  const subtleBtn = t.isLight
    ? 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 border-transparent'
    : 'text-zinc-300 hover:text-white hover:bg-white/[0.07] border-transparent';

  return (
    <>
      <header
        className={`h-[52px] sm:h-12 border-b flex items-center justify-between gap-2 px-2 sm:px-3.5 shrink-0 relative z-30 select-none w-full ${
          t.isLight
            ? 'bg-white border-zinc-200 text-zinc-900'
            : 'bg-[#111114] border-white/[0.08] text-zinc-100'
        }`}
      >
        {/* LEFT: Brand, Projects & Editable Project Name */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink min-w-0">
          <div className="hidden sm:flex items-center shrink-0">
            <PapARForgeLogo size="sm" />
          </div>
          <div className={`hidden sm:block h-4 w-px ${t.isLight ? 'bg-zinc-200' : 'bg-white/10'}`} />
          <button
            onClick={() => useEditorStore.getState().closeProject()}
            className={`min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 px-2 py-1 rounded-lg sm:rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer shrink-0 ${subtleBtn}`}
            title="Back to Projects"
            aria-label="Back to Projects"
          >
            <FolderOpen size={15} className="text-zinc-400" />
            <span className="hidden md:inline whitespace-nowrap">Projects</span>
          </button>

          {isEditingName ? (
            <div className={`flex items-center gap-1 border px-2 py-0.5 rounded-md ${t.isLight ? 'border-[#1D4ED8] bg-[#EFF6FF]' : 'border-[#3B82F6]/60 bg-white/[0.04]'}`}>
              <input
                type="text"
                value={tempProjectName}
                onChange={(e) => setTempProjectName(e.target.value)}
                onBlur={handleSaveName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveName();
                  if (e.key === 'Escape') {
                    setTempProjectName(settings.projectName);
                    setIsEditingName(false);
                  }
                }}
                className="bg-transparent text-xs font-medium focus:outline-none w-24 sm:w-36"
                autoFocus
              />
              <button onMouseDown={handleSaveName} className="text-emerald-400 cursor-pointer">
                <Check size={12} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (isPreviewMode) return;
                setTempProjectName(settings.projectName);
                setIsEditingName(true);
              }}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-md group transition-colors min-w-0 ${
                isPreviewMode ? 'cursor-default' : 'cursor-pointer hover:bg-white/[0.05]'
              }`}
              title={isPreviewMode ? settings.projectName : 'Rename project'}
            >
              <span className="text-xs font-semibold tracking-tight truncate max-w-[105px] sm:max-w-[160px]">
                {settings.projectName}
              </span>
              {!isPreviewMode && (
                <Edit2 size={10} className="opacity-0 group-hover:opacity-60 transition-opacity shrink-0" />
              )}
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  hasUnsavedChanges ? 'bg-amber-400' : 'bg-emerald-500'
                }`}
                title={hasUnsavedChanges ? 'Unsaved changes' : 'All changes saved'}
              />
            </button>
          )}
        </div>

        {/* CENTER: Focused Studio Tools (Single Clean Row, Zero Scroll Arrows) */}
        <div className="hidden lg:flex items-center gap-1 shrink-0">
          {!isPreviewMode && (
            <>
              <QuickAddMenu compact={true} align="left" />

              <button
                onClick={() => useEditorStore.getState().openAssetBrowser('models')}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1.5 border transition-colors cursor-pointer ${subtleBtn}`}
                title="Open 3D & Face Asset Library"
              >
                <Layers size={13} className={t.brandIcon} />
                <span>Assets</span>
              </button>

              <button
                onClick={() => setShowTrackingMode(true)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1.5 border transition-colors cursor-pointer ${subtleBtn}`}
                title="View locked tracking type or create a new scene with another tracking mode"
              >
                <Lock size={11} className={t.brandIcon} />
                <span>{trackingLabel} AR</span>
              </button>

              <div className={`h-4 w-px mx-1 ${t.isLight ? 'bg-[#CBD5E1]' : 'bg-white/10'}`} />

              <SnapToGridMenu />
              <AlignmentMenu />

              <button
                onClick={() => setIsUIOptimizerOpen(true)}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1.5 border transition-colors cursor-pointer ${subtleBtn}`}
                title="UI Optimizer & Viewport Presets"
              >
                <Gauge size={13} className="text-zinc-400" />
                <span>Optimize</span>
              </button>

              <button
                onClick={() => setShowVersions(true)}
                className={`p-1.5 rounded-md border transition-colors cursor-pointer ${subtleBtn}`}
                title="Version History"
              >
                <History size={14} />
              </button>
            </>
          )}
        </div>

        {/* RIGHT: Undo/Redo, Single Editor/Preview Switch, Save, Unified Publish & AR */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Undo / Redo */}
          <div className="hidden sm:flex items-center gap-0.5 mr-0.5">
            <button
              onClick={() => undo()}
              disabled={past.length === 0 || isPreviewMode}
              className={`p-1.5 rounded-md disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer ${subtleBtn}`}
              title="Undo (Ctrl+Z)"
            >
              <Undo2 size={14} />
            </button>
            <button
              onClick={() => redo()}
              disabled={future.length === 0 || isPreviewMode}
              className={`p-1.5 rounded-md disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer ${subtleBtn}`}
              title="Redo (Ctrl+Y)"
            >
              <Redo2 size={14} />
            </button>
          </div>

          {/* Single Editor / Preview Switch */}
          <div
            className={`p-0.5 rounded-lg flex items-center border ${
              t.isLight ? 'bg-zinc-100 border-zinc-200' : 'bg-zinc-900 border-white/10'
            }`}
          >
            <button
              id="toolbar-mode-editor-btn"
              onClick={() => setPreviewMode(false)}
              className={`min-h-[34px] sm:min-h-0 flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                !isPreviewMode
                  ? t.brandBtn
                  : t.isLight
                  ? 'text-[#475569] hover:text-[#0F172A]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
              aria-label="Edit mode"
            >
              <Edit3 size={13} />
              <span className="hidden sm:inline">Edit</span>
            </button>
            <button
              id="toolbar-mode-preview-btn"
              onClick={() => setPreviewMode(true)}
              className={`min-h-[34px] sm:min-h-0 flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isPreviewMode
                  ? 'bg-emerald-600 text-white'
                  : t.isLight
                  ? 'text-zinc-600 hover:text-zinc-900'
                  : 'text-zinc-400 hover:text-white'
              }`}
              aria-label="AR Preview mode"
            >
              <Camera size={13} />
              <span className="hidden sm:inline">Preview</span>
            </button>
          </div>

          {/* Theme Toggle (Dark / Light) — desktop inline, mobile inside menu */}
          <button
            type="button"
            onClick={() => {
              const nextTheme = editorTheme === 'dark' ? 'light' : 'dark';
              toggleEditorTheme();
              addToast(`Switched to ${nextTheme === 'dark' ? 'Dark' : 'Light'} theme`, 'info', 'Theme');
            }}
            className={`hidden sm:flex p-1.5 rounded-md border transition-colors cursor-pointer shrink-0 ${subtleBtn}`}
            title={`Switch to ${editorTheme === 'dark' ? 'Light' : 'Dark'} theme (Alt+Shift+T)`}
            aria-label={`Switch to ${editorTheme === 'dark' ? 'Light' : 'Dark'} theme`}
          >
            {editorTheme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>

          {/* Save */}
          <button
            onClick={() => {
              if (hasUnsavedChanges) {
                saveCurrentProject();
                addToast('Project saved');
              }
            }}
            disabled={!hasUnsavedChanges}
            className={`min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 p-1.5 rounded-lg sm:rounded-md flex items-center justify-center border transition-colors shrink-0 ${
              hasUnsavedChanges
                ? (t.isLight
                    ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-700 cursor-pointer'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-amber-300 cursor-pointer')
                : 'border-transparent text-zinc-500 cursor-not-allowed'
            }`}
            title={hasUnsavedChanges ? 'Save changes' : 'All changes saved'}
            aria-label={hasUnsavedChanges ? 'Save changes' : 'All changes saved'}
          >
            {hasUnsavedChanges ? <Save size={15} /> : <Check size={15} className="text-emerald-500" />}
          </button>

          {/* Unified Publish & AR Studio CTA (desktop/tablet; mobile uses primary bottom bar slot) */}
          <button
            onClick={() => setShowPublish(true)}
            className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${t.brandBtn}`}
            title="Publish live link, test on phone via QR, or export 3D bundles"
          >
            <Globe size={13} />
            <span>Publish &amp; AR</span>
          </button>

          {/* Compact Overflow Menu for Secondary Tools */}
          <div className="relative" ref={moreMenuRef}>
            <button
              onClick={() => setShowMoreMenu((v) => !v)}
              className={`min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 p-1.5 rounded-lg sm:rounded-md flex items-center justify-center border transition-colors cursor-pointer ${subtleBtn}`}
              title="More workspace tools"
              aria-label="More workspace tools"
            >
              <MoreHorizontal size={16} />
            </button>
            {showMoreMenu && (
              <div
                className={`absolute right-0 top-full mt-1.5 w-56 rounded-xl border p-1.5 shadow-2xl z-50 text-xs sm:text-[11px] space-y-0.5 ${
                  t.isLight
                    ? 'bg-white border-zinc-200 text-zinc-800'
                    : 'bg-[#141418] border-white/12 text-zinc-200'
                }`}
              >
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    setShowPublish(true);
                  }}
                  className={`w-full flex sm:hidden items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer text-left ${t.isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.06]'}`}
                >
                  <Globe size={14} className="text-blue-500" />
                  <span>Publish &amp; Test AR</span>
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    setShowVersions(true);
                  }}
                  className={`w-full flex lg:hidden items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer text-left ${t.isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.06]'}`}
                >
                  <History size={14} />
                  <span>Version History</span>
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    setIsUIOptimizerOpen(true);
                  }}
                  className={`w-full flex lg:hidden items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer text-left ${t.isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.06]'}`}
                >
                  <Gauge size={14} />
                  <span>Optimize Viewport</span>
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    setShowTrackingMode(true);
                  }}
                  className={`w-full flex lg:hidden items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer text-left ${t.isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.06]'}`}
                >
                  <Lock size={14} />
                  <span>Scene Tracking ({trackingLabel} AR)</span>
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    optimizeAllSceneMeshesForMobile();
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 sm:py-1.5 rounded-lg cursor-pointer text-left ${t.isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.06]'}`}
                >
                  <Smartphone size={14} />
                  <span>Optimize Meshes for Mobile</span>
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    setIsShortcutsModalOpen(true);
                  }}
                  className={`hidden sm:flex w-full items-center gap-2.5 px-2.5 py-1.5 rounded-lg cursor-pointer text-left ${t.isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.06]'}`}
                >
                  <Keyboard size={14} />
                  <span>Keyboard Shortcuts</span>
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    setIsOnboardingModalOpen(true);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 sm:py-1.5 rounded-lg cursor-pointer text-left ${t.isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.06]'}`}
                >
                  <BookOpen size={14} />
                  <span>Getting Started Guide</span>
                </button>
                <div className={`h-px my-1 ${t.isLight ? 'bg-zinc-200' : 'bg-white/10'}`} />
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    toggleEditorTheme();
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 sm:py-1.5 rounded-lg cursor-pointer text-left ${t.isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.06]'}`}
                >
                  {editorTheme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                  <span>{editorTheme === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    toggleFullscreen();
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 sm:py-1.5 rounded-lg cursor-pointer text-left ${t.isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.06]'}`}
                >
                  {isFullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
                  <span>{isFullscreen ? 'Exit Full Screen' : 'Full Screen'}</span>
                </button>
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    setShowSettings(true);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 sm:py-1.5 rounded-lg cursor-pointer text-left ${t.isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.06]'}`}
                >
                  <Settings size={14} />
                  <span>Project Settings</span>
                </button>
                {user?.role === 'admin' && (
                  <button
                    onClick={() => {
                      setShowMoreMenu(false);
                      navigate('/admin');
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 sm:py-1.5 rounded-lg hover:bg-purple-500/15 text-purple-500 dark:text-purple-300 cursor-pointer text-left"
                  >
                    <ShieldAlert size={14} />
                    <span>Admin Dashboard</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 sm:py-1.5 rounded-lg hover:bg-red-500/15 text-red-500 cursor-pointer text-left"
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Modals & Unified Studio */}
      {showPublish && <PublishModal onClose={() => setShowPublish(false)} />}
      {showTestInAR && <TestInARModal onClose={() => setShowTestInAR(false)} />}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      {showProjects && <ProjectDashboardModal onClose={() => setShowProjects(false)} />}
      {showMarkerStudio && <MarkerManagerModal onClose={() => setShowMarkerStudio(false)} />}
      {showTemplates && <TemplatesLibraryModal onClose={() => setShowTemplates(false)} />}
      {showTrackingMode && <TrackingModeModal onClose={() => setShowTrackingMode(false)} />}
      {isUIOptimizerOpen && <UIOptimizerModal onClose={() => setIsUIOptimizerOpen(false)} />}
      <VersionHistoryModal isOpen={showVersions} onClose={() => setShowVersions(false)} />
      <ProjectQRCodeModal
        isOpen={isQRCodeModalOpen}
        onClose={closeQRCodeModal}
        projectId={qrCodeModalProject?.id}
        projectName={qrCodeModalProject?.name}
      />
      <OnboardingModal
        isOpen={isOnboardingModalOpen}
        onClose={() => setIsOnboardingModalOpen(false)}
      />
    </>
  );
}
