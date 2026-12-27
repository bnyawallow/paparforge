import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Folder, Plus, Upload, Trash2, Copy, FileDown, Search, ArrowRight, Sparkles, 
  Layers, User as UserIcon, ShoppingBag, GraduationCap, Check, AlertTriangle, 
  Sun, Moon, LogOut, Box, Clock, Edit2, Tv, Car, Utensils, Crown, Building2,
  Globe, X, Download, ExternalLink, Lock, LayoutTemplate, BookmarkPlus, Smile, Image as ImageIcon, Target,
  QrCode, Smartphone, BookOpen, Eye, SlidersHorizontal, RefreshCw, MoreVertical, Share2
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useTheme } from '../../lib/theme';
import { motion, AnimatePresence } from 'motion/react';
import { TemplateType } from '../../types';
import { ProjectQRCodeModal } from '../qrcode/ProjectQRCodeModal';
import { PapARForgeLogo } from '../common/PapARForgeLogo';
import { getDefaultPapARThumbnail } from '../../lib/thumbnails/projectThumbnail';
import { TemplatesLibraryModal } from '../templates/TemplatesLibraryModal';
import { TemplateVisualBadge } from '../templates/TemplateVisualBadge';
import { OnboardingModal } from '../onboarding/OnboardingModal';
import {
  getNextDefaultProjectName,
  resolveProjectTrackingMode,
  TRACKING_MODE_SHORT_LABELS,
} from '../../lib/projects/projectNaming';
import QRCode from 'qrcode';

function LocalQRImage({ url, className = 'w-40 h-40 rounded-lg' }: { url: string; className?: string }) {
  const [dataUrl, setDataUrl] = useState('');
  useEffect(() => {
    let cancelled = false;
    if (!url) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(url, { width: 320, margin: 1, errorCorrectionLevel: 'H' })
      .then((res) => { if (!cancelled) setDataUrl(res); })
      .catch(() => { if (!cancelled) setDataUrl(''); });
    return () => { cancelled = true; };
  }, [url]);
  if (!dataUrl) {
    return <div className={`${className} bg-zinc-100 flex items-center justify-center text-[10px] text-zinc-500`}>Generating QR…</div>;
  }
  return <img src={dataUrl} alt="WebAR QR Code" className={className} />;
}

export function ProjectManagerView() {
  const t = useTheme();
  const {
    projectsList,
    createProject,
    openProject,
    deleteProject,
    duplicateProject,
    importProject,
    renameProject,
    addToast,
    editorTheme,
    toggleEditorTheme,
    isQRCodeModalOpen,
    qrCodeModalProject,
    openQRCodeModal,
    closeQRCodeModal,
    isOnboardingModalOpen,
    setIsOnboardingModalOpen,
    upgradeAllProjects
  } = useEditorStore();

  const { user, logout } = useAuthStore();

  const [activeTab, setActiveTab] = useState<'saved' | 'new' | 'templates'>(() =>
    projectsList.length > 0 ? 'saved' : 'new'
  );
  const [newProjectName, setNewProjectName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('empty');
  const [showTemplatesLibrary, setShowTemplatesLibrary] = useState(false);
  const [selectedTrackingMode, setSelectedTrackingMode] = useState<'image' | 'face' | 'surface' | 'world'>('image');
  const [selectedTargetMode, setSelectedTargetMode] = useState<'single' | 'multi'>('single');
  const [searchQuery, setSearchQuery] = useState('');
  const [trackingFilter, setTrackingFilter] = useState<'all' | 'image' | 'face' | 'surface' | 'world'>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'newest' | 'name'>('updated');
  const [templateFilter, setTemplateFilter] = useState<string>('all');
  const [projectToDelete, setProjectToDelete] = useState<{ id: string; name: string } | null>(null);
  const [renamingProjectId, setRenamingProjectId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Custom templates state
  const [customTemplates, setCustomTemplates] = useState<any[]>([]);

  // Publish details modal state
  const [publishModalProject, setPublishModalProject] = useState<any | null>(null);
  const [mobileActionProject, setMobileActionProject] = useState<any | null>(null);
  const [isUpgradingAll, setIsUpgradingAll] = useState(false);

  const handleUpgradeAllProjects = async () => {
    if (isUpgradingAll) return;
    setIsUpgradingAll(true);
    try {
      const stats = await upgradeAllProjects();
      const totalUpgraded = stats.localUpgraded + stats.serverUpgraded;
      if (totalUpgraded > 0) {
        addToast(
          `Upgraded ${totalUpgraded} project record(s) to latest features (v${stats.schemaVersion}).`,
          'success',
          'Projects Updated'
        );
      } else {
        addToast(
          `All ${stats.total} project(s) are already up to date (v${stats.schemaVersion}).`,
          'info',
          'Projects Up to Date'
        );
      }
    } catch {
      addToast('Could not upgrade projects right now.', 'error', 'Upgrade Failed');
    } finally {
      setIsUpgradingAll(false);
    }
  };

  // Admin Save as Template modal state
  const [saveTemplateProject, setSaveTemplateProject] = useState<any | null>(null);
  const [templateTitle, setTemplateTitle] = useState('');
  const [templateBadge, setTemplateBadge] = useState('Custom');
  const [templateDescription, setTemplateDescription] = useState('');
  const [templateColor, setTemplateColor] = useState('from-purple-600 to-indigo-800 text-purple-400 bg-purple-500/10 border-purple-500/20');

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load custom templates on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem('ar_forge_custom_templates');
      if (stored) {
        setCustomTemplates(JSON.parse(stored));
      }
    } catch (e) {
      console.error('Failed to parse custom templates:', e);
    }
  }, []);

  // Auto-generate default project name ("Image Target 1", "Face AR 2", ...) until user edits it
  useEffect(() => {
    if (!nameTouched) {
      setNewProjectName(getNextDefaultProjectName(selectedTrackingMode, projectsList));
    }
  }, [selectedTrackingMode, projectsList, nameTouched]);

  // Global Alt+Shift+T shortcut to toggle Dark / Light theme in Projects Manager
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.key.toLowerCase() !== 't') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;
      e.preventDefault();
      const next = useEditorStore.getState().editorTheme === 'dark' ? 'light' : 'dark';
      toggleEditorTheme();
      addToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} theme`, 'info', 'Theme');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleEditorTheme, addToast]);

  const builtinTemplates = [
    {
      id: 'empty',
      name: 'Empty Canvas',
      badge: 'Starter',
      description: 'Clean canvas with a trackable Image Target ready for custom 3D models & overlays.',
      icon: Layers,
      color: 'from-slate-600 to-slate-800 text-slate-400 bg-slate-500/10 border-slate-500/20'
    },
    {
      id: 'product_showcase',
      name: 'Tech Gadget Launch',
      badge: 'Product Demo',
      description: 'Interactive 3D tech reveal with rotating pedestal, specs & pre-order button.',
      icon: ShoppingBag,
      color: t.isLight
        ? 'from-cyan-700 to-blue-900 text-[#0E7490] bg-[#ECFEFF] border-[#A5F3FC]'
        : 'from-cyan-600 to-blue-800 text-cyan-300 bg-cyan-500/12 border-cyan-500/25'
    },
    {
      id: 'billboard_poster',
      name: 'AR Holographic Billboard',
      badge: 'Entertainment',
      description: '3D floating billboard display with YouTube trailer, neon typography & coupon overlay.',
      icon: Tv,
      color: t.isLight
        ? 'from-pink-700 to-rose-900 text-pink-700 bg-pink-50 border-pink-200'
        : 'from-pink-600 to-rose-800 text-pink-300 bg-pink-500/12 border-pink-500/25'
    },
    {
      id: 'automobile_showroom',
      name: '3D EV Showroom Ad',
      badge: 'Automobile',
      description: 'Electric vehicle stage with specs, color picker & Test Drive CTA.',
      icon: Car,
      color: t.isLight
        ? 'from-red-700 to-orange-800 text-red-700 bg-red-50 border-red-200'
        : 'from-red-600 to-orange-800 text-red-300 bg-red-500/12 border-red-500/25'
    },
    {
      id: 'fast_food_beverage',
      name: 'Food & Beverage Promo',
      badge: 'FMCG & Dining',
      description: '3D soda & burger combo with particle rings, 25% discount voucher & order CTA.',
      icon: Utensils,
      color: t.isLight
        ? 'from-amber-700 to-yellow-800 text-amber-800 bg-amber-50 border-amber-200'
        : 'from-amber-600 to-yellow-800 text-amber-300 bg-amber-500/12 border-amber-500/25'
    },
    {
      id: 'luxury_fashion',
      name: 'Luxury Fragrance & Fashion',
      badge: 'Luxury & Beauty',
      description: 'Marble display pedestal with gold halo lights & collection showcase.',
      icon: Crown,
      color: t.isLight
        ? 'from-yellow-700 to-amber-800 text-amber-800 bg-yellow-50 border-amber-200'
        : 'from-yellow-600 to-amber-800 text-yellow-300 bg-yellow-500/12 border-yellow-500/25'
    },
    {
      id: 'real_estate',
      name: 'Architectural Villa & Property',
      badge: 'Real Estate',
      description: '3D penthouse villa model on dark glass stage with amenity hotspots.',
      icon: Building2,
      color: t.isLight
        ? 'from-blue-700 to-blue-900 text-[#1D4ED8] bg-[#EFF6FF] border-[#BFDBFE]'
        : 'from-blue-600 to-blue-900 text-[#93C5FD] bg-blue-500/12 border-blue-500/25'
    },
    {
      id: 'business_card',
      name: 'AR Business Card & Identity',
      badge: 'Networking',
      description: 'Interactive social identity card with contact buttons, website links & video pitch reel.',
      icon: UserIcon,
      color: t.isLight
        ? 'from-indigo-700 to-blue-900 text-[#4338CA] bg-[#EEF2FF] border-[#C7D2FE]'
        : 'from-indigo-600 to-blue-900 text-indigo-300 bg-indigo-500/12 border-indigo-500/25'
    },
    {
      id: 'educational',
      name: 'Spatial Interactive Journey',
      badge: 'Education',
      description: 'Interactive spatial solar orbit with Earth core & annotated labels.',
      icon: GraduationCap,
      color: t.isLight
        ? 'from-purple-700 to-indigo-900 text-purple-700 bg-purple-50 border-purple-200'
        : 'from-purple-600 to-pink-800 text-purple-300 bg-purple-500/12 border-purple-500/25'
    }
  ];

  const getProjectPublishInfo = (proj: any) => {
    let url = proj.publishedProjectUrl;
    let id = proj.publishedProjectId;
    let disabled = proj.isPublishDisabled;

    if (url === undefined || id === undefined || disabled === undefined) {
      try {
        const fullSavedKey = `ar_forge_project_${proj.id}`;
        const userState = useAuthStore.getState().user;
        const storageKey = userState ? `${userState.id}_${fullSavedKey}` : fullSavedKey;
        const savedDataStr = localStorage.getItem(storageKey) || localStorage.getItem(fullSavedKey);
        if (savedDataStr) {
          const parsed = JSON.parse(savedDataStr);
          if (url === undefined) url = parsed.settings?.publishedProjectUrl;
          if (id === undefined) id = parsed.settings?.publishedProjectId;
          if (disabled === undefined) disabled = parsed.settings?.isPublishDisabled;
        }
      } catch (e) {
        console.error('Failed to parse publish info:', e);
      }
    }

    return { 
      publishedProjectUrl: url || '', 
      publishedProjectId: id || '', 
      isPublishDisabled: !!disabled 
    };
  };

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projectsList.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q)) return false;
      if (trackingFilter !== 'all' && resolveProjectTrackingMode(p) !== trackingFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'newest') return (b.createdAt || b.updatedAt || 0) - (a.createdAt || a.updatedAt || 0);
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, [projectsList, searchQuery, trackingFilter, sortBy]);

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName =
      newProjectName.trim() || getNextDefaultProjectName(selectedTrackingMode, projectsList);

    const matchedCustom = customTemplates.find((ct) => ct.id === selectedTemplate);
    createProject(
      finalName,
      selectedTemplate as TemplateType,
      matchedCustom,
      {
        trackingMode: selectedTrackingMode,
        targetMode: selectedTargetMode,
      }
    );
    addToast(`Created "${finalName}" (${TRACKING_MODE_SHORT_LABELS[selectedTrackingMode]})`, 'success', 'Projects');
    setNameTouched(false);
    setNewProjectName('');
  };

  const handleOpenProject = (id: string) => {
    openProject(id);
    addToast('Opening project editor...');
  };

  const handleDeleteConfirm = async () => {
    if (!projectToDelete) return;
    setIsDeleting(true);
    try {
      const { SupabaseService } = await import('../../services/supabaseService');
      if (SupabaseService.isConfigured()) {
        const assetUrls: string[] = [];
        const savedDataStr = localStorage.getItem(`ar_forge_project_${projectToDelete.id}`);
        if (savedDataStr) {
          const parsed = JSON.parse(savedDataStr);
          if (parsed.assets && Array.isArray(parsed.assets)) {
            parsed.assets.forEach((asset: any) => {
              if (asset.url) assetUrls.push(asset.url);
            });
          }
        }
        await SupabaseService.deleteProject(projectToDelete.id, projectToDelete.name, assetUrls);
      }
    } catch (err) {
      console.error('Cleanup error:', err);
    }

    deleteProject(projectToDelete.id);
    addToast(`Deleted "${projectToDelete.name}"`);
    setProjectToDelete(null);
    setIsDeleting(false);
  };

  const handleRenameSubmit = (projectId: string) => {
    if (renameValue.trim()) {
      renameProject(projectId, renameValue.trim());
      addToast(`Renamed project to "${renameValue.trim()}"`);
    }
    setRenamingProjectId(null);
    setRenameValue('');
  };

  const handleDuplicate = (id: string, name: string) => {
    duplicateProject(id);
    addToast(`Duplicated "${name}"`);
  };

  const handleExport = (id: string, name: string) => {
    try {
      const savedDataStr = localStorage.getItem(`ar_forge_project_${id}`);
      if (!savedDataStr) {
        addToast('Could not locate project save data');
        return;
      }
      const blob = new Blob([savedDataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${name.replace(/\s+/g, '_')}_ar_forge.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      addToast(`Exported "${name}"`);
    } catch (e) {
      addToast('Export failed');
    }
  };

  // Admin Save as Template Handler
  const handleOpenSaveTemplateModal = (proj: any) => {
    setSaveTemplateProject(proj);
    setTemplateTitle(proj.name);
    setTemplateBadge('Custom');
    setTemplateDescription(`Custom AR experience template based on ${proj.name}.`);
    setTemplateColor('from-purple-600 to-indigo-800 text-purple-400 bg-purple-500/10 border-purple-500/20');
  };

  const handleSaveAsTemplateSubmit = () => {
    if (!saveTemplateProject) return;
    try {
      const fullSavedKey = `ar_forge_project_${saveTemplateProject.id}`;
      const userState = useAuthStore.getState().user;
      const storageKey = userState ? `${userState.id}_${fullSavedKey}` : fullSavedKey;
      const savedDataStr = localStorage.getItem(storageKey) || localStorage.getItem(fullSavedKey);
      
      if (!savedDataStr) {
        addToast('Could not load project data to save as template');
        return;
      }

      const parsed = JSON.parse(savedDataStr);
      const newTemplate = {
        id: `custom_${Date.now()}`,
        name: templateTitle.trim() || saveTemplateProject.name,
        badge: templateBadge.trim() || 'Custom',
        description: templateDescription.trim() || 'Custom pre-configured AR experience template.',
        color: templateColor,
        isCustom: true,
        createdBy: userState?.username || 'Admin',
        createdAt: Date.now(),
        objects: parsed.objects || {},
        rootObjects: parsed.rootObjects || [],
        settings: parsed.settings || {},
        assets: parsed.assets || []
      };

      const existingCustomStr = localStorage.getItem('ar_forge_custom_templates');
      const existingCustom = existingCustomStr ? JSON.parse(existingCustomStr) : [];
      const updatedCustom = [newTemplate, ...existingCustom];
      localStorage.setItem('ar_forge_custom_templates', JSON.stringify(updatedCustom));

      setCustomTemplates(updatedCustom);
      setSelectedTemplate(newTemplate.id);
      addToast(`Saved "${newTemplate.name}" as workspace template!`);
      setSaveTemplateProject(null);
    } catch (e) {
      console.error('Failed to save template:', e);
      addToast('Error saving template');
    }
  };

  const handleDeleteCustomTemplate = (templateId: string, templateName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const existingCustomStr = localStorage.getItem('ar_forge_custom_templates');
      if (!existingCustomStr) return;
      const existingCustom = JSON.parse(existingCustomStr);
      const updated = existingCustom.filter((t: any) => t.id !== templateId);
      localStorage.setItem('ar_forge_custom_templates', JSON.stringify(updated));
      setCustomTemplates(updated);
      if (selectedTemplate === templateId) {
        setSelectedTemplate('empty');
      }
      addToast(`Deleted template "${templateName}"`);
    } catch (err) {
      addToast('Failed to delete custom template');
    }
  };

  const handleDownloadQRCode = async (url: string, projectName: string) => {
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 600,
        margin: 2,
        errorCorrectionLevel: 'H'
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${projectName.toLowerCase().replace(/\s+/g, '_')}_qrcode.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      addToast('Downloaded high-res QR Code image!');
    } catch (err) {
      addToast('Failed to download QR code image');
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.name.endsWith('.json')) {
      addToast('Please drop a valid .json project file');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = event.target?.result as string;
        const importedId = importProject(json);
        if (importedId) {
          addToast('Project imported successfully');
        } else {
          addToast('Invalid project JSON structure');
        }
      } catch (err) {
        addToast('Failed to read project file');
      }
    };
    reader.readAsText(file);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = event.target?.result as string;
        const importedId = importProject(json);
        if (importedId) {
          addToast('Project imported successfully');
        } else {
          addToast('Invalid project JSON structure');
        }
      } catch (err) {
        addToast('Failed to read project file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div 
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`min-h-screen flex flex-col font-sans transition-colors duration-200 relative ${t.isLight ? 'bg-[#F8F9FA] text-gray-900' : 'bg-[#0A0A0B] text-white'}`}
    >
      {/* File Drag Overlay */}
      <AnimatePresence>
        {isDraggingFile && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-blue-600/90 backdrop-blur-md flex flex-col items-center justify-center text-white p-8"
          >
            <Upload size={64} className="animate-bounce mb-4 text-white" />
            <h2 className="text-3xl font-extrabold tracking-tight mb-2">Drop Project File Here</h2>
            <p className="text-blue-100 font-medium">Release to import your .json AR Forge experience into your workspace</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden Import Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileImport}
        accept=".json"
        className="hidden"
      />

      {/* Clean Top Header with Tabbed Hub Switcher */}
      <header
        className={`sticky top-0 z-30 h-14 border-b px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 backdrop-blur-md ${
          t.isLight ? 'bg-white/95 border-zinc-200' : 'bg-[#0F0F13]/95 border-white/[0.08]'
        }`}
      >
        <div className="flex items-center gap-4 min-w-0">
          <PapARForgeLogo size="sm" showBadge={false} />

          {/* Segmented Tab Navigation */}
          <nav
            aria-label="Projects navigation"
            className={`hidden md:flex items-center p-0.5 rounded-lg border ${
              t.isLight ? 'bg-zinc-100 border-zinc-200' : 'bg-white/[0.04] border-white/[0.08]'
            }`}
          >
            {([
              { id: 'saved', label: 'Saved', count: projectsList.length },
              { id: 'new', label: 'New Project' },
              { id: 'templates', label: 'Templates', count: builtinTemplates.length + customTemplates.length },
            ] as const).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? (t.isLight
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'bg-white/[0.12] text-white')
                      : (t.isLight
                          ? 'text-zinc-600 hover:text-zinc-900'
                          : 'text-zinc-400 hover:text-zinc-100')
                  }`}
                >
                  <span>{tab.label}</span>
                  {'count' in tab && (
                    <span className="text-[10px] font-mono tabular-nums opacity-60">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              t.isLight
                ? 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-700'
                : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.1] text-zinc-200'
            }`}
            title="Import .json project"
            aria-label="Import JSON project"
          >
            <Upload size={14} />
            <span className="hidden lg:inline whitespace-nowrap">Import .JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setIsOnboardingModalOpen(true)}
            className={`min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 p-2 sm:px-2.5 sm:py-1.5 flex items-center justify-center gap-1.5 border rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              t.isLight
                ? 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-700'
                : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.1] text-zinc-200'
            }`}
            title="Quick Guide"
            aria-label="Quick Guide"
          >
            <BookOpen size={14} />
            <span className="hidden lg:inline whitespace-nowrap">Guide</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = editorTheme === 'dark' ? 'light' : 'dark';
              toggleEditorTheme();
              addToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} theme`, 'info', 'Theme');
            }}
            className={`min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 p-2 sm:p-1.5 flex items-center justify-center border rounded-lg transition-colors cursor-pointer ${
              t.isLight
                ? 'bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-700'
                : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/[0.1] text-zinc-200'
            }`}
            title={`Switch to ${editorTheme === 'dark' ? 'Light' : 'Dark'} theme (Alt+Shift+T)`}
            aria-label={`Switch to ${editorTheme === 'dark' ? 'Light' : 'Dark'} theme`}
          >
            {editorTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <button
            type="button"
            onClick={logout}
            className={`min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 p-2 sm:px-2.5 sm:py-1.5 flex items-center justify-center gap-1.5 border rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              t.isLight
                ? 'text-red-600 bg-red-50 hover:bg-red-100 border-red-200'
                : 'text-red-400 bg-red-500/10 hover:bg-red-500/20 border-red-500/20'
            }`}
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut size={14} />
            <span className="hidden xl:inline whitespace-nowrap">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Mobile Tab Bar */}
      <div
        className={`md:hidden flex border-b px-3 py-2 gap-1 ${
          t.isLight ? 'bg-white border-zinc-200' : 'bg-[#0F0F13] border-white/[0.08]'
        }`}
      >
        {([
          { id: 'saved', label: `Saved (${projectsList.length})` },
          { id: 'new', label: 'New Project' },
          { id: 'templates', label: 'Templates' },
        ] as const).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-h-[40px] py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? (t.isLight ? 'bg-zinc-900 text-white' : 'bg-white/[0.12] text-white')
                  : (t.isLight ? 'text-zinc-600 hover:bg-zinc-100' : 'text-zinc-400 hover:bg-white/[0.05]')
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Content Area — Single Focused Tab */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
        {/* TAB 1: SAVED PROJECTS */}
        {activeTab === 'saved' && (
          <section className="flex flex-col gap-5">
            {/* Search · Filter · Sort Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0 flex-1 max-w-md relative">
                <Search size={14} className="absolute left-3 text-zinc-500 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search saved projects…"
                  className={`w-full pl-9 pr-3 py-2 rounded-lg border text-xs outline-none focus:border-[#1D4ED8] transition-colors ${
                    t.isLight
                      ? 'bg-white border-zinc-200 text-zinc-900 placeholder-zinc-400'
                      : 'bg-[#131318] border-white/[0.1] text-white placeholder-zinc-500'
                  }`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Tracking-Type Filter (Horizontally scrollable on narrow mobile) */}
                <div
                  className={`flex items-center p-0.5 rounded-lg border overflow-x-auto no-scrollbar max-w-full ${
                    t.isLight ? 'bg-zinc-100 border-zinc-200' : 'bg-[#131318] border-white/[0.08]'
                  }`}
                >
                  {(['all', 'image', 'face', 'surface', 'world'] as const).map((mode) => {
                    const active = trackingFilter === mode;
                    const label =
                      mode === 'all' ? 'All' : mode.charAt(0).toUpperCase() + mode.slice(1);
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setTrackingFilter(mode)}
                        className={`px-2.5 py-1.5 sm:py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? (t.isLight ? 'bg-white text-zinc-900 shadow-xs' : 'bg-white/[0.12] text-white')
                            : (t.isLight ? 'text-zinc-600 hover:text-zinc-900' : 'text-zinc-400 hover:text-white')
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {/* Sort Select */}
                <div className="flex items-center gap-1.5">
                  <SlidersHorizontal size={13} className="text-zinc-500" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg border text-xs outline-none cursor-pointer ${
                      t.isLight
                        ? 'bg-white border-zinc-200 text-zinc-800'
                        : 'bg-[#131318] border-white/[0.1] text-zinc-200'
                    }`}
                  >
                    <option value="updated">Recently Updated</option>
                    <option value="newest">Newest Created</option>
                    <option value="name">Name A–Z</option>
                  </select>
                </div>

                <span className="text-[11px] font-mono tabular-nums text-zinc-500 pl-1">
                  {filteredProjects.length} / {projectsList.length}
                </span>

                <button
                  type="button"
                  onClick={handleUpgradeAllProjects}
                  disabled={isUpgradingAll || projectsList.length === 0}
                  className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-45 whitespace-nowrap ${
                    t.isLight
                      ? 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-700'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.1] text-zinc-200'
                  }`}
                  title="Upgrade all existing projects to support the latest AR tracking & studio features"
                >
                  <RefreshCw size={12} className={isUpgradingAll ? 'animate-spin' : ''} />
                  <span>{isUpgradingAll ? 'Upgrading…' : 'Upgrade All'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('new')}
                  className="min-h-[38px] sm:min-h-0 px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Plus size={13} />
                  <span>New</span>
                </button>
              </div>
            </div>

            {filteredProjects.length === 0 ? (
              <div
                className={`py-16 px-6 text-center rounded-2xl border flex flex-col items-center gap-3 ${
                  t.isLight ? 'bg-white border-zinc-200' : 'bg-[#121216] border-white/[0.08]'
                }`}
              >
                <Box size={34} className="text-zinc-500 opacity-50" />
                <h3 className="text-sm font-semibold">
                  {projectsList.length === 0 ? 'No projects yet' : 'No matching projects'}
                </h3>
                <p className="text-xs text-zinc-500 max-w-sm">
                  {projectsList.length === 0
                    ? 'Create your first AR project to start building.'
                    : 'Try clearing your search or switching the tracking filter.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (projectsList.length === 0) setActiveTab('new');
                    else {
                      setSearchQuery('');
                      setTrackingFilter('all');
                    }
                  }}
                  className="mt-1 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium cursor-pointer"
                >
                  {projectsList.length === 0 ? 'Create New Project' : 'Reset Filters'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredProjects.map((proj) => {
                  const isRenaming = renamingProjectId === proj.id;
                  const pubInfo = getProjectPublishInfo(proj);
                  const isPublished = !!pubInfo.publishedProjectUrl;
                  const projMode = resolveProjectTrackingMode(proj);
                  const dateLabel = proj.updatedAt
                    ? new Date(proj.updatedAt).toLocaleDateString()
                    : 'Recent';

                  return (
                    <article
                      key={proj.id}
                      className={`rounded-xl border overflow-hidden flex flex-col group transition-colors ${
                        t.isLight
                          ? 'bg-white border-zinc-200 hover:border-[#1D4ED8]'
                          : 'bg-[#121217] border-white/[0.08] hover:border-[#1D4ED8]/50'
                      }`}
                    >
                      {/* Thumbnail */}
                      <div
                        onClick={() => handleOpenProject(proj.id)}
                        className={`relative w-full h-36 overflow-hidden cursor-pointer flex items-center justify-center border-b ${
                          t.isLight ? 'bg-zinc-100 border-zinc-200' : 'bg-[#09090D] border-white/[0.06]'
                        }`}
                      >
                        <img
                          src={proj.thumbnail || getDefaultPapARThumbnail()}
                          alt={proj.name}
                          onError={(e) => {
                            const fallback = getDefaultPapARThumbnail();
                            if (e.currentTarget.src !== fallback) {
                              e.currentTarget.src = fallback;
                            }
                          }}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      </div>

                      {/* Content */}
                      <div className="p-3.5 flex flex-col gap-2.5 flex-1">
                        {isRenaming ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              onBlur={() => handleRenameSubmit(proj.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleRenameSubmit(proj.id);
                                if (e.key === 'Escape') setRenamingProjectId(null);
                              }}
                              autoFocus
                              className={`flex-1 px-2 py-1 rounded-md border text-sm font-semibold outline-none focus:border-[#1D4ED8] ${
                                t.isLight
                                  ? 'bg-zinc-50 border-indigo-400 text-zinc-900'
                                  : 'bg-black/40 border-indigo-500 text-white'
                              }`}
                            />
                            <button
                              type="button"
                              onMouseDown={() => handleRenameSubmit(proj.id)}
                              className="px-2 py-1 rounded-md bg-[#1D4ED8] text-white text-[11px] font-medium cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenProject(proj.id)}
                              className="text-left text-sm font-semibold truncate hover:text-indigo-500 transition-colors cursor-pointer"
                              title={proj.name}
                            >
                              {proj.name}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingProjectId(proj.id);
                                setRenameValue(proj.name);
                              }}
                              className={`p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0 ${
                                t.isLight
                                  ? 'text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100'
                                  : 'text-zinc-500 hover:text-white hover:bg-white/[0.08]'
                              }`}
                              title="Quick Rename"
                            >
                              <Edit2 size={12} />
                            </button>
                          </div>
                        )}

                        {/* Zero-pill crisp metadata line */}
                        <div className="text-[11px] text-zinc-500 flex items-center gap-1.5 flex-wrap tabular-nums">
                          <span>{TRACKING_MODE_SHORT_LABELS[projMode]}</span>
                          <span>·</span>
                          <span>{dateLabel}</span>
                          {isPublished && (
                            <>
                              <span>·</span>
                              <button
                                type="button"
                                onClick={() => setPublishModalProject(proj)}
                                className={`cursor-pointer hover:underline ${
                                  pubInfo.isPublishDisabled ? 'text-amber-500' : 'text-emerald-500'
                                }`}
                              >
                                {pubInfo.isPublishDisabled ? 'Paused' : 'Live'}
                              </button>
                            </>
                          )}
                        </div>

                        {/* Actions row — compact icon row on desktop, touch Action Sheet trigger on mobile */}
                        <div
                          className={`mt-auto pt-2.5 border-t flex items-center justify-between gap-2 ${
                            t.isLight ? 'border-zinc-100' : 'border-white/[0.06]'
                          }`}
                        >
                          {/* Desktop inline icons */}
                          <div className="hidden sm:flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleDuplicate(proj.id, proj.name)}
                              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                t.isLight
                                  ? 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100'
                                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                              }`}
                              title="Duplicate project"
                            >
                              <Copy size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openQRCodeModal({ id: proj.id, name: proj.name })}
                              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                t.isLight
                                  ? 'text-zinc-500 hover:text-indigo-600 hover:bg-indigo-50'
                                  : 'text-zinc-400 hover:text-indigo-300 hover:bg-white/[0.08]'
                              }`}
                              title="Share / QR Code"
                            >
                              <QrCode size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExport(proj.id, proj.name)}
                              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                t.isLight
                                  ? 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100'
                                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                              }`}
                              title="Export .JSON"
                            >
                              <FileDown size={13} />
                            </button>
                            {user?.role === 'admin' && (
                              <button
                                type="button"
                                onClick={() => handleOpenSaveTemplateModal(proj)}
                                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                  t.isLight
                                    ? 'text-zinc-500 hover:text-purple-600 hover:bg-purple-50'
                                    : 'text-zinc-400 hover:text-purple-300 hover:bg-white/[0.08]'
                                }`}
                                title="Save as Template"
                              >
                                <BookmarkPlus size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setProjectToDelete({ id: proj.id, name: proj.name })}
                              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                t.isLight
                                  ? 'text-zinc-400 hover:text-red-600 hover:bg-red-50'
                                  : 'text-zinc-500 hover:text-red-400 hover:bg-red-500/10'
                              }`}
                              title="Delete project"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>

                          {/* Mobile quick Share/Publish + Actions Sheet trigger */}
                          <div className="flex sm:hidden items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPublishModalProject(proj)}
                              className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                                t.isLight
                                  ? 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                                  : 'border-white/[0.1] bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]'
                              }`}
                              aria-label="Publish and QR details"
                            >
                              <Globe size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setMobileActionProject(proj)}
                              className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                                t.isLight
                                  ? 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                                  : 'border-white/[0.1] bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]'
                              }`}
                              aria-label={`More actions for ${proj.name}`}
                            >
                              <MoreVertical size={16} />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenProject(proj.id)}
                            className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-none justify-center px-4 sm:px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors active:scale-[0.98]"
                          >
                            <span>Open</span>
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: NEW PROJECT */}
        {activeTab === 'new' && (
          <form onSubmit={handleCreateProject} className="max-w-4xl mx-auto flex flex-col gap-6">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Create a new AR project</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Choose a locked tracking mode for this project. Names auto-number by mode until you customize them.
              </p>
            </div>

            {/* 4 Tracking Mode Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {([
                {
                  id: 'image',
                  title: 'Image Target',
                  desc: 'Posters, packaging, cards, or print media.',
                  icon: ImageIcon,
                },
                {
                  id: 'face',
                  title: 'Face AR',
                  desc: 'Glasses, hats, masks, and face landmark FX.',
                  icon: Smile,
                },
                {
                  id: 'surface',
                  title: 'Surface AR',
                  desc: 'Place objects on floors, desks, and walls.',
                  icon: Box,
                },
                {
                  id: 'world',
                  title: 'World AR',
                  desc: 'Room-scale 6DOF spatial placement.',
                  icon: Globe,
                },
              ] as const).map((m) => {
                const Icon = m.icon;
                const active = selectedTrackingMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedTrackingMode(m.id);
                      if (m.id !== 'image') setSelectedTargetMode('single');
                    }}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col gap-2 ${
                      active
                        ? (t.isLight
                            ? 'bg-[#EFF6FF] border-[#1D4ED8] ring-1 ring-[#1D4ED8]/25'
                            : 'bg-[#2563EB]/16 border-[#60A5FA] ring-1 ring-[#60A5FA]/30')
                        : (t.isLight
                            ? 'bg-white border-[#D8E0EB] hover:border-[#93C5FD]'
                            : 'bg-[#111622] border-white/[0.08] hover:border-white/[0.2]')
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon size={17} className={active ? t.brandIcon : 'text-slate-400'} />
                      {active && <Check size={14} className={t.brandIcon} />}
                    </div>
                    <div className="text-sm font-semibold">{m.title}</div>
                    <div className={`text-[11px] leading-relaxed ${t.textMuted}`}>{m.desc}</div>
                    {m.id === 'image' && active && (
                      <div
                        className={`pt-2 mt-auto border-t flex items-center gap-1.5 ${
                          t.isLight ? 'border-[#BFDBFE]' : 'border-[#3B82F6]/25'
                        }`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {(['single', 'multi'] as const).map((tm) => (
                          <span
                            key={tm}
                            onClick={() => setSelectedTargetMode(tm)}
                            className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                              selectedTargetMode === tm
                                ? 'bg-[#1D4ED8] text-white'
                                : (t.isLight ? 'bg-white text-zinc-600' : 'bg-white/[0.06] text-zinc-400')
                            }`}
                          >
                            {tm === 'single' ? 'Single' : 'Multi'}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Project Name + Starter Template + Submit */}
            <div
              className={`p-5 rounded-xl border flex flex-col gap-4 ${
                t.isLight ? 'bg-white border-zinc-200' : 'bg-[#121217] border-white/[0.08]'
              }`}
            >
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-400">Project Name</label>
                  {nameTouched && (
                    <button
                      type="button"
                      onClick={() => {
                        setNameTouched(false);
                        setNewProjectName(getNextDefaultProjectName(selectedTrackingMode, projectsList));
                      }}
                      className={`text-[11px] font-medium hover:underline cursor-pointer ${t.brandText}`}
                    >
                      Use default name
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={newProjectName}
                  onChange={(e) => {
                    setNameTouched(true);
                    setNewProjectName(e.target.value);
                  }}
                  placeholder={getNextDefaultProjectName(selectedTrackingMode, projectsList)}
                  className={`w-full px-3.5 py-2.5 rounded-lg border text-sm outline-none focus:border-[#1D4ED8] transition-colors ${
                    t.isLight
                      ? 'bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-400'
                      : 'bg-black/30 border-white/[0.1] text-white placeholder-zinc-500'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-400">Starter Template</span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('templates')}
                    className={`text-[11px] font-medium hover:underline cursor-pointer ${t.brandText}`}
                  >
                    Browse all templates →
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[...builtinTemplates, ...customTemplates].slice(0, 6).map((tpl) => {
                    const active = selectedTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSelectedTemplate(tpl.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                            : (t.isLight
                                ? 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                                : 'bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:bg-white/[0.08]')
                        }`}
                      >
                        {tpl.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                    t.isLight ? 'text-zinc-600 hover:text-zinc-900' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Upload size={13} />
                  <span>Or import an existing .JSON file</span>
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Plus size={15} />
                  <span>Create & Open</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* TAB 3: TEMPLATES */}
        {activeTab === 'templates' && (
          <section className="flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">Templates</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Start quickly with a pre-built AR scene or preview interactive 3D layouts.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={templateFilter}
                  onChange={(e) => setTemplateFilter(e.target.value)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs outline-none cursor-pointer ${
                    t.isLight
                      ? 'bg-white border-zinc-200 text-zinc-800'
                      : 'bg-[#131318] border-white/[0.1] text-zinc-200'
                  }`}
                >
                  <option value="all">All Categories</option>
                  {Array.from(
                    new Set([...builtinTemplates, ...customTemplates].map((tpl) => tpl.badge || 'Custom'))
                  ).map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowTemplatesLibrary(true)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                    t.isLight
                      ? 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-700'
                      : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1] text-zinc-200'
                  }`}
                >
                  <Eye size={13} />
                  <span>3D Showcase</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...builtinTemplates, ...customTemplates]
                .filter((tpl) => templateFilter === 'all' || (tpl.badge || 'Custom') === templateFilter)
                .map((tpl) => {
                  const isCustom = !!(tpl as any).isCustom;
                  return (
                    <article
                      key={tpl.id}
                      className={`rounded-xl border overflow-hidden flex flex-col transition-colors ${
                        t.isLight
                          ? 'bg-white border-zinc-200 hover:border-[#1D4ED8]'
                          : 'bg-[#121217] border-white/[0.08] hover:border-[#1D4ED8]/50'
                      }`}
                    >
                      <div className="relative">
                        <TemplateVisualBadge templateId={isCustom ? 'custom' : tpl.id} size="md" />
                        {isCustom && user?.role === 'admin' && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteCustomTemplate(tpl.id, tpl.name, e)}
                            className="absolute top-2 right-2 p-1.5 rounded-md bg-black/60 text-zinc-300 hover:text-red-400 cursor-pointer"
                            title="Delete custom template"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                      <div className="p-4 flex flex-col gap-2 flex-1">
                        <div className="text-sm font-semibold truncate">{tpl.name}</div>
                        <div className="text-[11px] text-zinc-500">
                          {tpl.badge || 'Custom'}
                          {isCustom ? ' · Saved' : ''}
                        </div>
                        <p className="text-xs text-zinc-500 leading-relaxed line-clamp-2">
                          {tpl.description}
                        </p>
                        <div className="mt-auto pt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTemplate(tpl.id);
                              setActiveTab('new');
                              if (!nameTouched) {
                                setNewProjectName(
                                  getNextDefaultProjectName(selectedTrackingMode, projectsList)
                                );
                              }
                            }}
                            className="flex-1 py-1.5 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium cursor-pointer transition-colors"
                          >
                            Use Template
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowTemplatesLibrary(true)}
                            className={`py-1.5 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                              t.isLight
                                ? 'bg-zinc-50 hover:bg-zinc-100 border-zinc-200 text-zinc-700'
                                : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-zinc-300'
                            }`}
                          >
                            Preview
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
            </div>
          </section>
        )}
      </main>

      {/* Mobile Project Actions Bottom Sheet */}
      <AnimatePresence>
        {mobileActionProject && (
          <div className="fixed inset-0 z-50 sm:hidden flex items-end bg-black/60 backdrop-blur-xs" onClick={() => setMobileActionProject(null)}>
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className={`w-full rounded-t-3xl border-t p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl ${
                t.isLight ? 'bg-white border-zinc-200 text-zinc-900' : 'bg-[#141418] border-white/[0.1] text-zinc-100'
              }`}
            >
              <div className="w-10 h-1.5 rounded-full bg-zinc-500/40 mx-auto mb-3" />
              <div className="flex items-center justify-between pb-3 mb-2 border-b border-zinc-500/15">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{mobileActionProject.name}</p>
                  <p className="text-[11px] text-zinc-500">
                    {TRACKING_MODE_SHORT_LABELS[resolveProjectTrackingMode(mobileActionProject)]}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileActionProject(null)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-400 hover:bg-zinc-500/10 cursor-pointer"
                  aria-label="Close actions"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const p = mobileActionProject;
                    setMobileActionProject(null);
                    setRenamingProjectId(p.id);
                    setRenameValue(p.name);
                  }}
                  className="min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium hover:bg-zinc-500/10 active:bg-zinc-500/15 cursor-pointer text-left"
                >
                  <Edit2 size={16} className="text-zinc-400" />
                  <span>Rename Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = mobileActionProject;
                    setMobileActionProject(null);
                    handleDuplicate(p.id, p.name);
                  }}
                  className="min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium hover:bg-zinc-500/10 active:bg-zinc-500/15 cursor-pointer text-left"
                >
                  <Copy size={16} className="text-zinc-400" />
                  <span>Duplicate Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = mobileActionProject;
                    setMobileActionProject(null);
                    setPublishModalProject(p);
                  }}
                  className="min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium hover:bg-zinc-500/10 active:bg-zinc-500/15 cursor-pointer text-left"
                >
                  <Globe size={16} className="text-blue-400" />
                  <span>Publish &amp; QR Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = mobileActionProject;
                    setMobileActionProject(null);
                    openQRCodeModal({ id: p.id, name: p.name });
                  }}
                  className="min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium hover:bg-zinc-500/10 active:bg-zinc-500/15 cursor-pointer text-left"
                >
                  <QrCode size={16} className="text-indigo-400" />
                  <span>Share / QR Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = mobileActionProject;
                    setMobileActionProject(null);
                    handleExport(p.id, p.name);
                  }}
                  className="min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium hover:bg-zinc-500/10 active:bg-zinc-500/15 cursor-pointer text-left"
                >
                  <FileDown size={16} className="text-zinc-400" />
                  <span>Export .JSON Backup</span>
                </button>
                {user?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      const p = mobileActionProject;
                      setMobileActionProject(null);
                      handleOpenSaveTemplateModal(p);
                    }}
                    className="min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium hover:bg-zinc-500/10 active:bg-zinc-500/15 cursor-pointer text-left"
                  >
                    <BookmarkPlus size={16} className="text-purple-400" />
                    <span>Save as Template</span>
                  </button>
                )}
                <div className="h-px bg-zinc-500/15 my-1" />
                <button
                  type="button"
                  onClick={() => {
                    const p = mobileActionProject;
                    setMobileActionProject(null);
                    setProjectToDelete({ id: p.id, name: p.name });
                  }}
                  className="min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-red-500 hover:bg-red-500/10 cursor-pointer text-left"
                >
                  <Trash2 size={16} />
                  <span>Delete Project</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* PUBLISH DETAILS POPUP MODAL */}
      <AnimatePresence>
        {publishModalProject && (() => {
          const pubInfo = getProjectPublishInfo(publishModalProject);
          const isPublished = !!pubInfo.publishedProjectUrl;
          const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

          return (
            <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/70 backdrop-blur-md" onClick={() => setPublishModalProject(null)}>
              <motion.div
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 40, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className={`max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] rounded-t-3xl sm:rounded-3xl border shadow-2xl relative ${
                  t.isLight ? 'bg-white border-zinc-200 text-zinc-900' : 'bg-[#141418] border-[#262632] text-zinc-100'
                }`}
              >
                <div className="w-10 h-1.5 rounded-full bg-zinc-500/40 mx-auto mb-3 sm:hidden" />
                {/* Modal Header */}
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-gray-500/20">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 shrink-0">
                      <Globe size={20} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-base tracking-tight truncate">
                        {publishModalProject.name}
                      </h3>
                      <p className="text-xs text-zinc-500">WebAR Publishing &amp; QR Code Details</p>
                    </div>
                  </div>

                  <button
                    onClick={() => setPublishModalProject(null)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-gray-500/10 text-gray-400 transition-colors cursor-pointer shrink-0"
                  >
                    <X size={18} />
                  </button>
                </div>

                {isPublished ? (
                  <div className="flex flex-col gap-5">
                    {/* Status & Real-time Toggle */}
                    <div className={`p-4 rounded-2xl border flex items-center justify-between ${
                      pubInfo.isPublishDisabled 
                        ? 'bg-amber-500/5 border-amber-500/20' 
                        : 'bg-emerald-500/5 border-emerald-500/20'
                    }`}>
                      <div className="flex items-center gap-2.5">
                        <div className={`w-3 h-3 rounded-full shrink-0 ${
                          pubInfo.isPublishDisabled ? 'bg-amber-500' : 'bg-emerald-500'
                        }`} />
                        <div>
                          <span className="text-xs font-extrabold block">
                            {pubInfo.isPublishDisabled ? 'Experience Paused' : 'Experience Live'}
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            {pubInfo.isPublishDisabled ? 'Public access temporarily suspended' : 'Anyone with link or QR can view'}
                          </span>
                        </div>
                      </div>

                      {/* Toggle Switch */}
                      <button
                        onClick={async () => {
                          const success = await useEditorStore.getState().togglePublishStatus(publishModalProject.id, pubInfo.isPublishDisabled);
                          if (success) {
                            addToast(pubInfo.isPublishDisabled ? 'Published experience is now live!' : 'Published experience has been paused.');
                            setPublishModalProject({ ...publishModalProject });
                          } else {
                            addToast('Failed to change publish status.');
                          }
                        }}
                        className={`w-12 h-7 rounded-full p-1 transition-colors duration-200 cursor-pointer focus:outline-none flex items-center shrink-0 ${
                          pubInfo.isPublishDisabled ? 'bg-gray-700 justify-start' : 'bg-emerald-500 justify-end'
                        }`}
                        title={pubInfo.isPublishDisabled ? "Activate public link" : "Temporarily pause public access"}
                      >
                        <motion.div layout className="w-5 h-5 rounded-full bg-white shadow-md" />
                      </button>
                    </div>

                    {/* Sharable Shortlink Section */}
                    <div className="flex flex-col gap-2">
                      <label className="text-xs font-semibold text-zinc-500">Shareable WebAR Shortlink</label>
                      <div className={`p-2.5 rounded-2xl border flex items-center gap-2 ${
                        t.isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#0E0E11] border-[#22222A]'
                      }`}>
                        <input
                          type="text"
                          readOnly
                          value={pubInfo.publishedProjectUrl}
                          className="bg-transparent text-xs font-mono text-blue-500 flex-1 outline-none truncate min-w-0"
                        />

                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(pubInfo.publishedProjectUrl);
                            addToast('Copied shortlink to clipboard!');
                          }}
                          className="min-h-[40px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-all flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Copy size={13} />
                          <span>Copy</span>
                        </button>

                        {canShare && (
                          <button
                            onClick={() => {
                              navigator.share({
                                title: publishModalProject.name,
                                url: pubInfo.publishedProjectUrl,
                              }).catch(() => {});
                            }}
                            className="min-h-[40px] min-w-[40px] rounded-xl bg-gray-500/10 hover:bg-gray-500/20 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            title="Share link"
                          >
                            <Share2 size={14} />
                          </button>
                        )}

                        <a
                          href={pubInfo.publishedProjectUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[40px] min-w-[40px] rounded-xl bg-gray-500/10 hover:bg-gray-500/20 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          title="Open in new tab"
                        >
                          <ExternalLink size={14} />
                        </a>
                      </div>
                    </div>

                    {/* Downloadable QR Code Section */}
                    <div className={`p-5 rounded-2xl border flex flex-col items-center text-center gap-3 ${
                      t.isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#0E0E11] border-[#22222A]'
                    }`}>
                      <div className="p-3 bg-white rounded-2xl shadow-xl border border-white/10">
                        <LocalQRImage url={pubInfo.publishedProjectUrl} className="w-40 h-40 rounded-lg" />
                      </div>

                      <div>
                        <p className="text-xs font-bold mb-0.5">Scan on Smartphone Camera</p>
                        <p className="text-[11px] text-zinc-500">Launches WebAR experience instantly without app install</p>
                      </div>

                      <button
                        onClick={() => handleDownloadQRCode(pubInfo.publishedProjectUrl, publishModalProject.name)}
                        className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-blue-600/10 hover:bg-blue-600 text-blue-500 hover:text-white border border-blue-500/20 hover:border-blue-600 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer mt-1"
                      >
                        <Download size={14} />
                        <span>Download QR Code Image (.PNG)</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Not yet published prompt */
                  <div className="p-6 sm:p-8 text-center flex flex-col items-center justify-center gap-3">
                    <Globe size={40} className="text-blue-500/40" />
                    <h4 className="font-extrabold text-base">Not Yet Published</h4>
                    <p className="text-xs text-zinc-500 max-w-xs">
                      Open this project in the editor and tap <strong className="text-blue-500">Publish</strong> to generate a shareable WebAR shortlink &amp; QR Code.
                    </p>
                    <button
                      onClick={() => {
                        setPublishModalProject(null);
                        handleOpenProject(publishModalProject.id);
                      }}
                      className="mt-2 min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-500/20 transition-all flex items-center gap-2 cursor-pointer"
                    >
                      <span>Open in Editor</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                )}
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* ADMIN SAVE AS TEMPLATE MODAL */}
      <AnimatePresence>
        {saveTemplateProject && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/70 backdrop-blur-md" onClick={() => setSaveTemplateProject(null)}>
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className={`max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] rounded-t-3xl sm:rounded-3xl border shadow-2xl relative ${
                t.isLight ? 'bg-white border-zinc-200 text-zinc-900' : 'bg-[#141418] border-[#2A243A] text-zinc-100'
              }`}
            >
              <div className="w-10 h-1.5 rounded-full bg-zinc-500/40 mx-auto mb-3 sm:hidden" />
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-purple-500/20">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
                    <LayoutTemplate size={20} />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base tracking-tight">Save as Admin Template</h3>
                    <p className="text-xs text-zinc-500">Publish scene structure to workspace templates</p>
                  </div>
                </div>

                <button
                  onClick={() => setSaveTemplateProject(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-gray-500/10 text-gray-400 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex flex-col gap-4">
                <div>
                  <label className="text-xs font-bold block mb-1">Template Name</label>
                  <input
                    type="text"
                    value={templateTitle}
                    onChange={(e) => setTemplateTitle(e.target.value)}
                    placeholder="Template Title..."
                    className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/40 ${
                      t.isLight ? 'bg-gray-50 border-gray-300 text-gray-900' : 'bg-[#0E0E11] border-[#2A2A35] text-white'
                    }`}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1">Badge Tag</label>
                  <input
                    type="text"
                    value={templateBadge}
                    onChange={(e) => setTemplateBadge(e.target.value)}
                    placeholder="e.g. Featured, Custom, Showcase..."
                    className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/40 ${
                      t.isLight ? 'bg-gray-50 border-gray-300 text-gray-900' : 'bg-[#0E0E11] border-[#2A2A35] text-white'
                    }`}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={templateDescription}
                    onChange={(e) => setTemplateDescription(e.target.value)}
                    placeholder="Describe what is pre-configured in this template..."
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/40 ${
                      t.isLight ? 'bg-gray-50 border-gray-300 text-gray-900' : 'bg-[#0E0E11] border-[#2A2A35] text-white'
                    }`}
                  />
                </div>

                <div className="flex items-center justify-end gap-3 mt-2">
                  <button
                    onClick={() => setSaveTemplateProject(null)}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      t.isLight ? 'bg-gray-100 hover:bg-gray-200 border-gray-300 text-gray-700' : 'bg-[#222228] hover:bg-[#2A2A32] border-[#33333E] text-gray-300'
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveAsTemplateSubmit}
                    className="min-h-[44px] px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <BookmarkPlus size={14} />
                    <span>Save Template</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {projectToDelete && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" onClick={() => !isDeleting && setProjectToDelete(null)}>
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className={`max-w-md w-full p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] rounded-t-3xl sm:rounded-2xl border shadow-2xl ${
                t.isLight ? 'bg-white border-zinc-200 text-zinc-900' : 'bg-[#18181C] border-[#2C2C35] text-zinc-100'
              }`}
            >
              <div className="w-10 h-1.5 rounded-full bg-zinc-500/40 mx-auto mb-3 sm:hidden" />
              <div className="flex items-center gap-3 text-red-500 mb-4">
                <div className="p-3 bg-red-500/10 rounded-xl border border-red-500/20">
                  <AlertTriangle size={24} />
                </div>
                <div>
                  <h4 className={`font-extrabold text-base ${t.isLight ? 'text-zinc-900' : 'text-white'}`}>Delete Project?</h4>
                  <p className="text-xs text-zinc-500">This action cannot be undone.</p>
                </div>
              </div>
              <p className={`text-sm mb-6 ${t.isLight ? 'text-zinc-600' : 'text-zinc-300'}`}>
                Are you sure you want to permanently delete <strong className={t.isLight ? 'text-zinc-900' : 'text-white'}>&ldquo;{projectToDelete.name}&rdquo;</strong>?
              </p>
              <div className="flex items-center justify-end gap-3">
                <button
                  onClick={() => setProjectToDelete(null)}
                  disabled={isDeleting}
                  className={`min-h-[44px] flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    t.isLight ? 'bg-gray-100 hover:bg-gray-200 border-gray-300 text-gray-700' : 'bg-[#222228] hover:bg-[#2A2A32] border-[#33333E] text-gray-300'
                  }`}
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteConfirm}
                  disabled={isDeleting}
                  className="min-h-[44px] flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-500/20 transition-all cursor-pointer"
                >
                  {isDeleting ? 'Deleting...' : 'Delete Project'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Dynamic QR Code Live AR Test Modal */}
      <ProjectQRCodeModal 
        isOpen={isQRCodeModalOpen} 
        onClose={closeQRCodeModal}
        projectId={qrCodeModalProject?.id}
        projectName={qrCodeModalProject?.name}
      />

      {/* Rich 3D Template Showcase & Previews Modal */}
      <TemplatesLibraryModal 
        isOpen={showTemplatesLibrary} 
        onClose={() => setShowTemplatesLibrary(false)} 
      />

      {/* Interactive Step-by-Step Onboarding Modal */}
      <OnboardingModal 
        isOpen={isOnboardingModalOpen} 
        onClose={() => setIsOnboardingModalOpen(false)} 
      />
    </div>
  );
}
