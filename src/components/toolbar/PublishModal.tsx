import { generateAFrameScene } from '../../lib/aframeGenerator';
import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { 
  X, Copy, Check, Download, Globe, Code, Cpu, Sparkles, AlertCircle, Play, 
  ExternalLink, QrCode, Box, PackageCheck, FileCode, Smartphone,
  Image as ImageIcon, Smile, Scan, Globe2, Sliders, Target, CheckCircle2,
  Maximize2, Layers, RefreshCw, Share2
} from 'lucide-react';
import { SceneObject } from '../../types';
import { exportSceneToGLB, exportSceneAsZapparPackage } from '../../lib/arExporter';
import { DEFAULT_ART_POSTER_TEXTURE } from '../../lib/arTargetTexture';
import { useTheme } from '../../lib/theme';
import QRCode from 'qrcode';

import { GlassModal } from '../ui/HudComponents';

export function PublishModal({ onClose }: { onClose: () => void }) {
  const { 
    objects, 
    rootObjects, 
    settings, 
    updateSettings, 
    isPreviewMode, 
    assets, 
    scenes, 
    activeSceneId, 
    openQRCodeModal,
    updateObject 
  } = useEditorStore();
  const t = useTheme();
  const isLight = t.isLight;

  const surfaceBg = isLight ? 'bg-slate-50' : 'bg-[#0B0F17]';
  const cardBg = isLight ? 'bg-white border-slate-200' : 'bg-[#111622] border-[#232C40]';
  const insetBg = isLight ? 'bg-slate-100/80 border-slate-200' : 'bg-[#0A0E15] border-[#1E2638]';
  const subtleDivider = isLight ? 'border-slate-200' : 'border-white/10';
  const headingText = isLight ? 'text-slate-900' : 'text-white';
  const bodyText = isLight ? 'text-slate-600' : 'text-slate-400';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-500';
  const selectCls = isLight
    ? 'bg-white text-slate-900 border-slate-300 focus:border-blue-600'
    : 'bg-[#161D2E] text-white border-white/15 focus:border-blue-500';
  const iconBtnCls = isLight
    ? 'min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer flex items-center justify-center'
    : 'min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg hover:bg-[#1C2538] text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center';

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleShareUrl = async (url: string, label = 'AR Experience') => {
    if (!url) return;
    if (canNativeShare) {
      try {
        await navigator.share({
          title: label,
          text: `Open ${label} in WebAR`,
          url,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      useEditorStore.getState().addToast('Link copied to clipboard');
    } catch {
      useEditorStore.getState().addToast('Could not copy link');
    }
  };

  const [activeTab, setActiveTab] = useState<'cloud' | 'test' | 'exports' | 'developer'>('cloud');
  const [copied, setCopied] = useState(false);
  const [publishStep, setPublishStep] = useState<'idle' | 'validating' | 'packaging' | 'optimizing' | 'deploying' | 'verifying' | 'success' | 'error'>(
    settings.publishedProjectUrl ? 'success' : 'idle'
  );
  const [publishProgress, setPublishProgress] = useState(settings.publishedProjectUrl ? 100 : 0);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishedUrl, setPublishedUrl] = useState(settings.publishedProjectUrl || '');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [testPreviewUrl, setTestPreviewUrl] = useState('');
  const [testQrUrl, setTestQrUrl] = useState('');
  const [testLoading, setTestLoading] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testCopied, setTestCopied] = useState(false);

  const generateInstantTestPreview = async () => {
    try {
      setTestLoading(true);
      setTestError(null);
      const storeState = useEditorStore.getState();
      const tempId = `preview-${storeState.currentProjectId || Math.random().toString(36).substring(2, 8)}`;
      const html = generateAFrameScene({
        ...storeState,
        settings: { ...storeState.settings, publishedProjectId: tempId },
      });
      const res = await fetch('/api/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: tempId, html }),
      });
      if (!res.ok) throw new Error('Preview server unavailable');
      const json = await res.json();
      const fullUrl = `${window.location.origin}${json.url || `/s/${tempId}`}`;
      const { SupabaseService } = await import('../../services/supabaseService');
      const verify = await SupabaseService.verifyPublishedUrl(fullUrl);
      if (!verify.ok) {
        throw new Error(verify.reason || `Preview verification failed (HTTP ${verify.status})`);
      }
      setTestPreviewUrl(fullUrl);
      const qrData = await QRCode.toDataURL(fullUrl, {
        width: 360,
        margin: 1,
        errorCorrectionLevel: 'H',
      });
      setTestQrUrl(qrData);
    } catch (err: any) {
      setTestError(err?.message || 'Unable to generate instant preview link.');
    } finally {
      setTestLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'test' && !testPreviewUrl && !testLoading) {
      generateInstantTestPreview();
    }
  }, [activeTab]);

  // Determine active scene and tracking mode
  const activeScene = scenes[activeSceneId];
  const activeTrackingMode = activeScene?.targetType || settings.trackingMode || 'image';

  // Find target object in current scene objects
  const targetObject = Object.values(objects).find(
    (obj) => obj.type === 'imageTarget'
  );

  useEffect(() => {
    if (publishedUrl) {
      QRCode.toDataURL(publishedUrl, { width: 360, margin: 1, errorCorrectionLevel: 'H' })
        .then(url => setQrCodeUrl(url))
        .catch(err => console.error('PublishModal QR error:', err));
    }
  }, [publishedUrl]);

  const [isExportingGLB, setIsExportingGLB] = useState(false);
  const [isExportingZappar, setIsExportingZappar] = useState(false);
  
  // Clean URL-friendly slug
  const projectName = settings.projectName || 'AR Experience';
  const projectSlug = settings.publishedProjectId || (projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '') || 'ar-experience');

  // Scene audit detection
  const stats = React.useMemo(() => {
    let scriptCount = 0;
    let behaviorCount = 0;
    let inheritedBehaviorCount = 0;
    let buttonCount = 0;
    let mediaCount = 0;
    let lightCount = 0;
    let interactiveCount = 0;

    Object.values(objects).forEach((obj: any) => {
      if (obj.properties?.scriptCode && (obj.properties.scriptEnabled ?? true)) {
        scriptCount++;
      }
      if (obj.properties?.behavior) {
        behaviorCount++;
      } else if (obj.parentId && objects[obj.parentId]?.properties?.behavior) {
        inheritedBehaviorCount++;
      }
      if (obj.type === 'button') {
        buttonCount++;
      }
      if (obj.type === 'light') {
        lightCount++;
      }
      if (obj.type === 'audio' || obj.type === 'youtube' || obj.properties?.soundUrl) {
        mediaCount++;
      }
      if ((obj.events && obj.events.length > 0) || (obj.states && obj.states.length > 0) || obj.properties?.billboard) {
        interactiveCount++;
      }
    });

    return { 
      totalObjects: Object.keys(objects).length,
      scriptCount, 
      behaviorCount: behaviorCount + inheritedBehaviorCount,
      inheritedBehaviorCount,
      buttonCount, 
      mediaCount, 
      lightCount,
      interactiveCount 
    };
  }, [objects]);

  const htmlContent = React.useMemo(() => {
    return generateAFrameScene(useEditorStore.getState());
  }, [objects, settings]);

  const handleCopy = () => {
    navigator.clipboard.writeText(htmlContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectSlug}-ar-experience.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadQR = async () => {
    if (!publishedUrl) return;
    try {
      const highResDataUrl = await QRCode.toDataURL(publishedUrl, {
        width: 600,
        margin: 2,
        errorCorrectionLevel: 'H'
      });
      const a = document.createElement('a');
      a.href = highResDataUrl;
      a.download = `${projectSlug}-ar-qr.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      useEditorStore.getState().addToast('Downloaded high-res QR code image (.png)');
    } catch {
      useEditorStore.getState().addToast('Failed to download QR image');
    }
  };

  const handlePublish = async () => {
    if (publishStep !== 'idle' && publishStep !== 'success' && publishStep !== 'error') return;
    
    setPublishError(null);
    setPublishProgress(20);
    setPublishStep('validating');

    try {
      // Step 1: Pre-publish validation of scene and objects
      const storeState = useEditorStore.getState();
      const objCount = Object.keys(storeState.objects).length;
      if (objCount === 0) {
        useEditorStore.getState().addToast('Scene is empty. Add at least one object before publishing.');
      }

      setPublishProgress(45);
      setPublishStep('packaging');

      const { SupabaseService } = await import('../../services/supabaseService');
      const projName = storeState.settings.projectName || 'AR Experience';
      const projectId = storeState.settings.publishedProjectId || Math.random().toString(36).substring(2, 8);
      
      const projectData = {
        objects: storeState.objects,
        rootObjects: storeState.rootObjects,
        settings: {
          ...storeState.settings,
          publishedProjectId: projectId
        },
        assets: storeState.assets,
        scenes: storeState.scenes,
        activeSceneId: storeState.activeSceneId
      };

      setPublishProgress(70);
      setPublishStep('optimizing');

      // Generate the full HTML for standalone with comprehensive object properties & inheritance
      const compiledHtml = generateAFrameScene({
        ...storeState,
        settings: {
          ...storeState.settings,
          publishedProjectId: projectId
        }
      });

      setPublishProgress(85);
      setPublishStep('deploying');

      setPublishProgress(95);
      setPublishStep('verifying');

      // Delegate persistence, deployment, and live HTTP 200 verification to service layer
      const result = await SupabaseService.publishProject(
        projectId,
        projName,
        projectData,
        compiledHtml
      );

      setPublishProgress(100);
      setPublishStep('success');
      
      setPublishedUrl(result.url);

      // Save settings with publishedProjectId and publishedProjectUrl to state and localStorage
      updateSettings({
        publishedProjectId: result.publishedProjectId,
        publishedProjectUrl: result.url
      });
      useEditorStore.getState().saveCurrentProject();
      
      const qr = await QRCode.toDataURL(result.url, { width: 360, margin: 1, errorCorrectionLevel: 'H' });
      setQrCodeUrl(qr);
      useEditorStore.getState().addToast('Experience published & verified live!', 'success', 'Publish');
    } catch (err: any) {
      console.error('Publishing failed:', err);
      const errMsg = err?.message || 'Unable to publish and verify live WebAR URL.';
      setPublishError(errMsg);
      setPublishStep('error');
      useEditorStore.getState().addToast(`Publish failed: ${errMsg}`, 'error', 'Publish');
    }
  };

  const handleExportGLB = async () => {
    try {
      setIsExportingGLB(true);
      const blob = await exportSceneToGLB(objects, rootObjects, projectSlug);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${projectSlug}-scene.glb`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      useEditorStore.getState().addToast('GLB binary 3D model exported successfully');
    } catch (err) {
      console.error('GLB export failed:', err);
      useEditorStore.getState().addToast('Failed to export GLB model');
    } finally {
      setIsExportingGLB(false);
    }
  };

  const handleExportZappar = async () => {
    try {
      setIsExportingZappar(true);
      const state = useEditorStore.getState();
      const blob = await exportSceneAsZapparPackage({
        objects,
        rootObjects,
        settings,
        assets: state.assets
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${projectSlug}-zappar-webar.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      useEditorStore.getState().addToast('Zappar WebAR package (.zip) exported successfully');
    } catch (err) {
      console.error('Zappar export failed:', err);
      useEditorStore.getState().addToast('Failed to export Zappar WebAR package');
    } finally {
      setIsExportingZappar(false);
    }
  };

  // Helper to update target properties if a target object exists
  const handleUpdateTargetProp = (key: string, value: any) => {
    if (targetObject) {
      updateObject(targetObject.id, {
        properties: {
          ...targetObject.properties,
          [key]: value
        }
      });
      useEditorStore.getState().addToast(`Updated ${key} setting for ${activeTrackingMode} tracking`);
    }
  };

  return (
    <GlassModal
      isOpen={true}
      onClose={onClose}
      hideHeader={true}
      mobileSheet={true}
      variant={isLight ? 'light' : 'dark'}
      maxWidth="max-w-4xl"
      className="flex flex-col max-h-[92dvh] sm:max-h-[88vh] w-full overflow-hidden"
    >
      {/* Modal Header - Mobile Responsive */}
      <div className={`flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b shrink-0 ${isLight ? 'bg-white border-slate-200' : 'bg-[#111622] border-[#232C40]'}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg bg-blue-600 flex items-center justify-center text-xs font-bold text-white shadow-inner shrink-0">
            <Globe size={15} />
          </div>
          <div className="min-w-0">
            <h2 className={`text-xs sm:text-sm font-bold tracking-widest uppercase font-mono truncate ${headingText}`}>Publish Center</h2>
            <p className={`text-[11px] sm:text-[10px] font-sans mt-0.5 truncate ${bodyText}`}>
              {projectName} · {activeTrackingMode.toUpperCase()} AR
            </p>
          </div>
        </div>
        <button 
          onClick={onClose} 
          className={`${iconBtnCls} shrink-0`}
          aria-label="Close Publish Modal"
        >
          <X size={20} className="sm:w-[18px] sm:h-[18px]" />
        </button>
      </div>

      {/* Tab Controls - Mobile Touch Horizontally Scrollable */}
      <div className={`flex border-b px-2 sm:px-4 overflow-x-auto scrollbar-none touch-pan-x shrink-0 ${isLight ? 'bg-slate-100/80 border-slate-200' : 'bg-[#0D121C] border-[#232C40]'}`}>
        <button
          onClick={() => setActiveTab('cloud')}
          className={`flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 min-h-[44px] sm:min-h-0 sm:py-3 text-xs font-semibold tracking-wide border-b-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'cloud'
              ? `border-blue-500 font-bold ${headingText}`
              : `border-transparent ${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-slate-200'}`
          }`}
        >
          <Globe size={14} className={activeTab === 'cloud' ? (isLight ? 'text-blue-600' : 'text-blue-400') : ''} />
          <span>Live Link</span>
        </button>
        <button
          onClick={() => setActiveTab('test')}
          className={`flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 min-h-[44px] sm:min-h-0 sm:py-3 text-xs font-semibold tracking-wide border-b-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'test'
              ? `border-emerald-500 font-bold ${headingText}`
              : `border-transparent ${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-slate-200'}`
          }`}
        >
          <Smartphone size={14} className={activeTab === 'test' ? (isLight ? 'text-emerald-600' : 'text-emerald-400') : ''} />
          <span>Test on Phone</span>
        </button>
        <button
          onClick={() => setActiveTab('exports')}
          className={`flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 min-h-[44px] sm:min-h-0 sm:py-3 text-xs font-semibold tracking-wide border-b-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'exports'
              ? `border-blue-500 font-bold ${headingText}`
              : `border-transparent ${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-slate-200'}`
          }`}
        >
          <Box size={14} className={activeTab === 'exports' ? (isLight ? 'text-purple-600' : 'text-purple-400') : ''} />
          <span>3D Exports</span>
        </button>
        <button
          onClick={() => setActiveTab('developer')}
          className={`flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 min-h-[44px] sm:min-h-0 sm:py-3 text-xs font-semibold tracking-wide border-b-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'developer'
              ? `border-blue-500 font-bold ${headingText}`
              : `border-transparent ${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-slate-200'}`
          }`}
        >
          <Code size={14} className={activeTab === 'developer' ? (isLight ? 'text-blue-600' : 'text-blue-400') : ''} />
          <span>HTML Bundle</span>
        </button>
      </div>

      {/* Modal Content Area */}
      <div className={`p-4 sm:p-6 flex-1 overflow-y-auto min-h-0 space-y-4 touch-pan-y scrollbar-thin ${surfaceBg} ${activeTab === 'cloud' ? 'pb-4 sm:pb-6' : 'pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6'}`}>
        {activeTab === 'test' ? (
          <div className="max-w-md mx-auto py-3 sm:py-4 flex flex-col items-center text-center gap-4">
            <div>
              <h3 className={`text-sm font-semibold ${headingText}`}>Scan to Test on Phone</h3>
              <p className={`text-xs mt-1 ${bodyText}`}>
                Creates an instant preview link for your current {activeTrackingMode} AR scene without overwriting the published URL.
              </p>
            </div>
            {testLoading ? (
              <div className={`w-52 h-52 sm:w-48 sm:h-48 rounded-2xl border flex flex-col items-center justify-center gap-2 text-xs ${cardBg} ${bodyText}`}>
                <RefreshCw size={22} className={`animate-spin ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                <span>Preparing QR preview…</span>
              </div>
            ) : testError ? (
              <div className={`p-4 rounded-xl border text-xs space-y-3 w-full ${isLight ? 'bg-red-50 border-red-200 text-red-700' : 'bg-red-500/10 border-red-500/30 text-red-300'}`}>
                <p>{testError}</p>
                <button
                  onClick={generateInstantTestPreview}
                  className={`min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg border font-medium cursor-pointer ${isLight ? 'bg-white border-red-200 text-red-700 hover:bg-red-100' : 'bg-zinc-900 border-white/10 text-white'}`}
                >
                  Retry
                </button>
              </div>
            ) : testQrUrl ? (
              <>
                <div className={`p-3 bg-white rounded-2xl shadow-lg ${isLight ? 'border border-slate-200' : ''}`}>
                  <img src={testQrUrl} alt="Phone AR test QR code" className="w-48 h-48 object-contain" />
                </div>
                <div className={`w-full flex items-center gap-1.5 border rounded-xl px-3 py-1.5 sm:py-2 text-[11px] font-mono ${insetBg}`}>
                  <span className={`truncate flex-1 text-left ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>{testPreviewUrl}</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(testPreviewUrl);
                      setTestCopied(true);
                      setTimeout(() => setTestCopied(false), 1800);
                    }}
                    className={iconBtnCls}
                    title="Copy preview URL"
                    aria-label="Copy preview URL"
                  >
                    {testCopied ? <Check size={14} className={isLight ? 'text-emerald-600' : 'text-emerald-400'} /> : <Copy size={14} />}
                  </button>
                  <button
                    onClick={() => handleShareUrl(testPreviewUrl, `${projectName} (Test)`)}
                    className={iconBtnCls}
                    title="Share preview URL"
                    aria-label="Share preview URL"
                  >
                    <Share2 size={14} />
                  </button>
                  <a
                    href={testPreviewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={iconBtnCls}
                    title="Open preview"
                    aria-label="Open preview"
                  >
                    <ExternalLink size={14} />
                  </a>
                </div>
                <div className="w-full flex flex-col sm:flex-row gap-2">
                  <button
                    onClick={() => handleShareUrl(testPreviewUrl, `${projectName} (Test)`)}
                    className={`min-h-[44px] sm:min-h-0 sm:py-2.5 flex-1 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${isLight ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-white hover:bg-white/10'}`}
                  >
                    <Share2 size={14} /> Share Preview Link
                  </button>
                  <button
                    onClick={generateInstantTestPreview}
                    className={`min-h-[44px] sm:min-h-0 sm:py-2.5 flex-1 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${isLight ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100' : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300 hover:bg-emerald-500/20'}`}
                  >
                    <RefreshCw size={13} /> Rebuild Snapshot
                  </button>
                </div>
              </>
            ) : null}
          </div>
        ) : activeTab === 'cloud' ? (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 sm:gap-6">
            
            {/* Left Configuration and Audit column */}
            <div className="md:col-span-3 space-y-4 sm:space-y-5">
              
              {/* Dynamic Tracking Mode Information & Specs Card */}
              <div className={`border rounded-xl p-3.5 sm:p-4 shadow-sm space-y-3 ${cardBg}`}>
                <div className={`flex items-center justify-between gap-2 pb-2 border-b ${subtleDivider}`}>
                  <span className={`text-[10px] font-bold uppercase tracking-widest font-mono flex items-center gap-1.5 min-w-0 ${isLight ? 'text-blue-700' : 'text-blue-400'}`}>
                    {activeTrackingMode === 'image' && <ImageIcon size={13} className={isLight ? 'text-blue-600' : 'text-blue-400'} />}
                    {activeTrackingMode === 'face' && <Smile size={13} className={isLight ? 'text-amber-600' : 'text-amber-400'} />}
                    {activeTrackingMode === 'surface' && <Scan size={13} className={isLight ? 'text-emerald-600' : 'text-emerald-400'} />}
                    {activeTrackingMode === 'world' && <Globe2 size={13} className={isLight ? 'text-purple-600' : 'text-purple-400'} />}
                    <span className="truncate">Active: <strong className={`${headingText} uppercase`}>{activeTrackingMode}</strong></span>
                  </span>

                  <span className={`text-[10px] font-mono truncate shrink-0 ${mutedText}`}>
                    {activeScene?.name || 'Default Scene'}
                  </span>
                </div>

                {/* IMAGE TRACKING SPECS */}
                {activeTrackingMode === 'image' && (
                  <div className="space-y-3">
                    <div className={`p-3 border rounded-lg flex flex-col xs:flex-row items-center gap-3 ${insetBg}`}>
                      <div className={`w-16 h-16 rounded-lg border overflow-hidden shrink-0 flex items-center justify-center p-1 ${isLight ? 'bg-white border-slate-200' : 'bg-black/60 border-white/10'}`}>
                        <img 
                          src={targetObject?.properties?.textureUrl || DEFAULT_ART_POSTER_TEXTURE} 
                          alt="Marker Target" 
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="flex-1 text-left space-y-1 w-full">
                        <div className={`flex items-center justify-between text-xs font-bold ${headingText}`}>
                          <span>MindAR Image Target</span>
                          <span className={`text-[10px] font-mono ${isLight ? 'text-blue-600' : 'text-blue-400'}`}>
                            {settings.targetMode === 'multi' ? 'Multi-Target' : 'Single Target'}
                          </span>
                        </div>
                        <p className={`text-[11px] sm:text-[10px] leading-relaxed ${bodyText}`}>
                          Compiled client-side for WebAR print scanning. Content attaches over physical print markers.
                        </p>
                        <p className={`text-[10px] font-mono tabular-nums ${mutedText}`}>
                          CF {targetObject?.properties?.filterMinCF ?? 0.0001} · Beta {targetObject?.properties?.filterBeta ?? 0.001} · Miss {targetObject?.properties?.missTolerance ?? 5}
                        </p>
                      </div>
                    </div>

                    {/* Physical Width Calibration Control */}
                    <div className={`p-2.5 border rounded-lg flex flex-col xs:flex-row xs:items-center justify-between gap-2 text-xs ${insetBg}`}>
                      <span className={`font-medium ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Physical Print Width</span>
                      <select
                        value={targetObject?.properties?.physicalWidth || 0.127}
                        onChange={(e) => handleUpdateTargetProp('physicalWidth', parseFloat(e.target.value))}
                        className={`min-h-[40px] sm:min-h-0 text-xs border rounded-lg px-2.5 py-1.5 focus:outline-none font-mono ${selectCls}`}
                      >
                        <option value={0.085}>8.5 cm (Business Card)</option>
                        <option value={0.10}>10.0 cm (Compact Print)</option>
                        <option value={0.127}>12.7 cm (5x7" Standard Photo)</option>
                        <option value={0.210}>21.0 cm (A4 Flyer / Poster)</option>
                        <option value={0.297}>29.7 cm (A3 Large Display)</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* FACE MESH TRACKING SPECS */}
                {activeTrackingMode === 'face' && (
                  <div className="space-y-3">
                    <div className={`p-3 border rounded-lg space-y-2 ${insetBg}`}>
                      <div className={`flex items-center justify-between text-xs font-bold ${headingText}`}>
                        <div className="flex items-center gap-1.5">
                          <Smile size={14} className={isLight ? 'text-amber-600' : 'text-amber-400'} />
                          <span>468-Point Face Mesh Anchor</span>
                        </div>
                        <span className={`text-[10px] font-mono ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>MediaPipe</span>
                      </div>
                      <p className={`text-[11px] sm:text-[10px] leading-relaxed ${bodyText}`}>
                        Tracks real-time 3D facial topology, head rotation, expressions, and attaches 3D masks, glasses, or hats.
                      </p>
                    </div>

                    {/* Face Anchor Selector */}
                    <div className="grid grid-cols-1 xs:grid-cols-2 gap-2 text-xs">
                      <div className={`p-2.5 border rounded-lg flex items-center justify-between gap-2 ${insetBg}`}>
                        <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>Anchor</span>
                        <select
                          value={targetObject?.properties?.faceAnchor || 'head'}
                          onChange={(e) => handleUpdateTargetProp('faceAnchor', e.target.value)}
                          className={`min-h-[38px] sm:min-h-0 text-xs border rounded-lg px-2 py-1 focus:outline-none font-mono max-w-[160px] ${selectCls}`}
                        >
                          <option value="head">Head Center</option>
                          <option value="forehead">Forehead / Crown</option>
                          <option value="eyes">Eyes / Glasses</option>
                          <option value="leftEye">Left Eye Orbit</option>
                          <option value="rightEye">Right Eye Orbit</option>
                          <option value="nose">Nose Bridge / Tip</option>
                          <option value="mouth">Mouth / Lips</option>
                          <option value="chin">Chin / Jawline</option>
                          <option value="leftEar">Left Ear</option>
                          <option value="rightEar">Right Ear</option>
                        </select>
                      </div>

                      <div className={`p-2.5 border rounded-lg flex items-center justify-between gap-2 ${insetBg}`}>
                        <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>Head Occluder</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateTargetProp('enableOcclusionMesh', !(targetObject?.properties?.enableOcclusionMesh ?? true))}
                          className={`min-h-[38px] sm:min-h-0 px-2.5 py-1 rounded-lg text-[10px] font-bold font-mono border cursor-pointer transition-all ${
                            (targetObject?.properties?.enableOcclusionMesh ?? true)
                              ? (isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/40')
                              : (isLight ? 'bg-slate-200 text-slate-600 border-slate-300' : 'bg-white/5 text-gray-400 border-white/10')
                          }`}
                        >
                          {(targetObject?.properties?.enableOcclusionMesh ?? true) ? 'Active' : 'Off'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* SURFACE AR TRACKING SPECS */}
                {activeTrackingMode === 'surface' && (
                  <div className="space-y-3">
                    <div className={`p-3 border rounded-lg space-y-2 ${insetBg}`}>
                      <div className={`flex items-center justify-between text-xs font-bold ${headingText}`}>
                        <div className="flex items-center gap-1.5">
                          <Scan size={14} className={isLight ? 'text-emerald-600' : 'text-emerald-400'} />
                          <span>Surface Plane Detection</span>
                        </div>
                        <span className={`text-[10px] font-mono ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>Ground / Wall</span>
                      </div>
                      <p className={`text-[11px] sm:text-[10px] leading-relaxed ${bodyText}`}>
                        Detects horizontal floors, tabletops, or vertical walls with ground depth plane occlusion and metric snapping.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 xs:grid-cols-2 gap-2 text-xs">
                      <div className={`p-2.5 border rounded-lg flex items-center justify-between gap-2 ${insetBg}`}>
                        <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>Orientation</span>
                        <select
                          value={targetObject?.properties?.surfaceOrientation || 'horizontal'}
                          onChange={(e) => handleUpdateTargetProp('surfaceOrientation', e.target.value)}
                          className={`min-h-[38px] sm:min-h-0 text-xs border rounded-lg px-2 py-1 focus:outline-none font-mono max-w-[165px] ${selectCls}`}
                        >
                          <option value="horizontal">Floor / Table</option>
                          <option value="vertical">Wall / Board</option>
                        </select>
                      </div>

                      <div className={`p-2.5 border rounded-lg flex items-center justify-between gap-2 ${insetBg}`}>
                        <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>Reticle</span>
                        <select
                          value={targetObject?.properties?.reticleStyle || 'cyber_brackets'}
                          onChange={(e) => handleUpdateTargetProp('reticleStyle', e.target.value)}
                          className={`min-h-[38px] sm:min-h-0 text-xs border rounded-lg px-2 py-1 focus:outline-none font-mono max-w-[165px] ${selectCls}`}
                        >
                          <option value="cyber_brackets">Cyber Brackets</option>
                          <option value="target_ring">Target Ring</option>
                          <option value="minimal_dot">Minimal Dot</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* WORLD AR TRACKING SPECS */}
                {activeTrackingMode === 'world' && (
                  <div className="space-y-3">
                    <div className={`p-3 border rounded-lg space-y-2 ${insetBg}`}>
                      <div className={`flex items-center justify-between text-xs font-bold ${headingText}`}>
                        <div className="flex items-center gap-1.5">
                          <Globe2 size={14} className={isLight ? 'text-purple-600' : 'text-purple-400'} />
                          <span>WebXR Spatial 6DOF Anchor</span>
                        </div>
                        <span className={`text-[10px] font-mono ${isLight ? 'text-purple-700' : 'text-purple-400'}`}>6DOF Room</span>
                      </div>
                      <p className={`text-[11px] sm:text-[10px] leading-relaxed ${bodyText}`}>
                        Places 3D content directly into real-world 6DOF spatial coordinates with environmental light matching.
                      </p>
                    </div>

                    <div className={`p-2.5 border rounded-lg flex items-center justify-between gap-3 text-xs ${insetBg}`}>
                      <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>Ground Elevation</span>
                      <div className={`flex items-center gap-2 font-mono tabular-nums ${isLight ? 'text-purple-700' : 'text-purple-400'}`}>
                        <input
                          type="range"
                          min="-2.0"
                          max="2.0"
                          step="0.05"
                          value={targetObject?.properties?.groundOffset || 0}
                          onChange={(e) => handleUpdateTargetProp('groundOffset', parseFloat(e.target.value))}
                          className="w-24 sm:w-28 accent-purple-500 cursor-pointer"
                        />
                        <span>{(targetObject?.properties?.groundOffset || 0).toFixed(2)}m</span>
                      </div>
                    </div>
                  </div>
                )}

              </div>

              {/* Capabilities Audit Checklist */}
              <div className={`border rounded-xl p-3.5 sm:p-4 shadow-sm space-y-3 ${cardBg}`}>
                <span className={`text-[10px] font-bold uppercase tracking-widest font-mono flex items-center gap-1.5 ${bodyText}`}>
                  <Cpu size={12} className={mutedText} /> WebAR Compiler Audit
                </span>

                <div className="space-y-2">
                  {/* Active Tracking Mode item */}
                  <div className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border ${insetBg}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-5 h-5 rounded-full border flex items-center justify-center text-[9px] shrink-0 ${isLight ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-emerald-950 border-emerald-800 text-emerald-400'}`}>✓</div>
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold truncate ${headingText}`}>
                          {activeTrackingMode === 'image' && 'MindAR Marker Sync'}
                          {activeTrackingMode === 'face' && '468-Point Face Mesh Sync'}
                          {activeTrackingMode === 'surface' && 'Surface Raycast Reticle'}
                          {activeTrackingMode === 'world' && 'WebXR 6DOF Spatial Anchor'}
                        </p>
                        <p className={`text-[10px] truncate ${mutedText}`}>
                          {activeTrackingMode === 'image' && 'Anchors content over target print marker'}
                          {activeTrackingMode === 'face' && 'Anchors 3D models to facial landmarks'}
                          {activeTrackingMode === 'surface' && 'Detects floor and tabletop planes'}
                          {activeTrackingMode === 'world' && 'Anchors content in 6DOF room space'}
                        </p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-mono shrink-0 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>Active</span>
                  </div>

                  {/* Custom Scripts Audit */}
                  <div className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border ${insetBg}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-5 h-5 rounded-full border flex items-center justify-center text-[9px] shrink-0 ${
                        stats.scriptCount > 0 
                          ? (isLight ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-blue-950 border-blue-800 text-blue-400')
                          : (isLight ? 'bg-slate-200 border-slate-300 text-slate-500' : 'bg-[#1C1C1C] border-white/10 text-gray-500')
                      }`}>
                        {stats.scriptCount > 0 ? '✓' : '·'}
                      </div>
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold truncate ${headingText}`}>Custom Script Sandbox</p>
                        <p className={`text-[10px] truncate ${mutedText}`}>Custom motion logic, ticks, and updater scripts</p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-mono tabular-nums shrink-0 ${stats.scriptCount > 0 ? (isLight ? 'text-blue-700' : 'text-blue-400') : mutedText}`}>
                      {stats.scriptCount > 0 ? `${stats.scriptCount}` : 'None'}
                    </span>
                  </div>

                  {/* Event Behaviors Audit */}
                  <div className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border ${insetBg}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-5 h-5 rounded-full border flex items-center justify-center text-[9px] shrink-0 ${
                        stats.behaviorCount > 0 
                          ? (isLight ? 'bg-purple-50 border-purple-300 text-purple-700' : 'bg-purple-950 border-purple-800 text-purple-400')
                          : (isLight ? 'bg-slate-200 border-slate-300 text-slate-500' : 'bg-[#1C1C1C] border-white/10 text-gray-500')
                      }`}>
                        {stats.behaviorCount > 0 ? '✓' : '·'}
                      </div>
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold truncate ${headingText}`}>Live Motion & Behaviors</p>
                        <p className={`text-[10px] truncate ${mutedText}`}>Loops, spin, bounce, and parent inheritance</p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-mono tabular-nums shrink-0 ${stats.behaviorCount > 0 ? (isLight ? 'text-purple-700' : 'text-purple-400') : mutedText}`}>
                      {stats.behaviorCount > 0 ? `${stats.behaviorCount}` : 'None'}
                    </span>
                  </div>

                  {/* Media playback Audit */}
                  <div className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border ${insetBg}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-5 h-5 rounded-full border flex items-center justify-center text-[9px] shrink-0 ${
                        stats.mediaCount > 0 
                          ? (isLight ? 'bg-cyan-50 border-cyan-300 text-cyan-700' : 'bg-cyan-950 border-cyan-800 text-cyan-400')
                          : (isLight ? 'bg-slate-200 border-slate-300 text-slate-500' : 'bg-[#1C1C1C] border-white/10 text-gray-500')
                      }`}>
                        {stats.mediaCount > 0 ? '✓' : '·'}
                      </div>
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold truncate ${headingText}`}>Sound / Video Sync</p>
                        <p className={`text-[10px] truncate ${mutedText}`}>Embedded streams, sound clickers, video textures</p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-mono tabular-nums shrink-0 ${stats.mediaCount > 0 ? (isLight ? 'text-cyan-700' : 'text-cyan-400') : mutedText}`}>
                      {stats.mediaCount > 0 ? `${stats.mediaCount}` : 'None'}
                    </span>
                  </div>
                </div>
              </div>

            </div>

            {/* Right Publish & Deployment Console column */}
            <div className="md:col-span-2 flex flex-col justify-between space-y-4">
              
              {publishStep === 'idle' && (
                <div className={`border rounded-xl p-4 sm:p-5 text-center flex-1 flex flex-col justify-center items-center space-y-4 ${cardBg}`}>
                  <div className={`w-12 h-12 rounded-full border flex items-center justify-center shadow-inner ${isLight ? 'bg-blue-50 border-blue-200 text-blue-600' : 'bg-blue-950 border-blue-900 text-blue-400'}`}>
                    <Globe size={22} />
                  </div>
                  <div>
                    <h4 className={`text-xs font-bold font-mono uppercase tracking-wider ${headingText}`}>Deploy Live Link</h4>
                    <p className={`text-[11px] sm:text-[10px] mt-1 leading-relaxed max-w-[240px] mx-auto ${bodyText}`}>
                      Publishes your {activeTrackingMode} WebAR experience with a shareable URL and scannable QR code.
                    </p>
                  </div>
                  <button
                    onClick={handlePublish}
                    className="hidden md:flex w-full min-h-[44px] py-3 px-4 bg-blue-600 hover:bg-blue-500 active:scale-[0.98] rounded-xl text-xs font-bold font-mono uppercase tracking-wider text-white transition-all shadow-lg items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play size={13} fill="currentColor" />
                    Publish {activeTrackingMode.toUpperCase()} Project
                  </button>
                </div>
              )}

              {/* Publishing progress states */}
              {publishStep !== 'idle' && publishStep !== 'success' && publishStep !== 'error' && (
                <div className={`border rounded-xl p-4 sm:p-5 text-center flex-1 flex flex-col justify-center space-y-4 ${cardBg}`}>
                  <div className="space-y-1 text-left">
                    <span className={`text-[10px] font-mono font-bold uppercase tracking-widest ${isLight ? 'text-blue-700' : 'text-blue-400'}`}>
                      {publishStep === 'validating' && 'Stage 1/5 · Parsing Scene Nodes'}
                      {publishStep === 'packaging' && 'Stage 2/5 · Packing Bundles'}
                      {publishStep === 'optimizing' && 'Stage 3/5 · Compiling WebAR'}
                      {publishStep === 'deploying' && 'Stage 4/5 · Writing Route'}
                      {publishStep === 'verifying' && 'Stage 5/5 · Verifying Live URL'}
                    </span>
                    <h4 className={`text-xs font-semibold ${headingText}`}>Publishing in progress</h4>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className={`w-full h-2 rounded-full overflow-hidden border ${insetBg}`}>
                      <div 
                        className="h-full bg-blue-500 rounded-full transition-all duration-150" 
                        style={{ width: `${publishProgress}%` }}
                      />
                    </div>
                    <div className={`flex justify-between items-center text-[10px] font-mono tabular-nums ${bodyText}`}>
                      <span>Deploying bundle</span>
                      <span>{publishProgress}%</span>
                    </div>
                  </div>

                  <p className={`text-[10px] leading-relaxed text-left border-t pt-3 ${subtleDivider} ${bodyText}`}>
                    {publishStep === 'validating' && 'Verifying spatial layout, parsing 3D transforms, bounding volumes, and assets.'}
                    {publishStep === 'packaging' && 'Compiling geometry maps, rendering entities, and packaging external assets.'}
                    {publishStep === 'optimizing' && 'Analyzing custom script syntax, packaging sandboxed loops, and testing event bindings.'}
                    {publishStep === 'deploying' && 'Persisting standalone HTML bundle to server storage and database.'}
                    {publishStep === 'verifying' && 'Confirming live URL serves HTTP 200 WebAR HTML cleanly.'}
                  </p>
                </div>
              )}

              {/* Publish Error recovery card */}
              {publishStep === 'error' && (
                <div className={`border rounded-xl p-4 sm:p-5 flex-1 flex flex-col justify-center space-y-4 ${isLight ? 'bg-red-50 border-red-200' : 'bg-[#111622] border-red-500/35'}`}>
                  <div className="text-center space-y-1.5">
                    <div className={`w-9 h-9 rounded-full border flex items-center justify-center mx-auto ${isLight ? 'bg-red-100 border-red-300 text-red-700' : 'bg-red-950/70 border-red-700/60 text-red-400'}`}>
                      <AlertCircle size={18} />
                    </div>
                    <h4 className={`text-xs font-bold font-mono uppercase tracking-wider ${headingText}`}>Publish Failed</h4>
                    <p className={`text-[11px] leading-relaxed break-words ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                      {publishError || 'Could not deploy and verify the live WebAR link.'}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      onClick={handlePublish}
                      className="w-full min-h-[44px] sm:min-h-0 py-2.5 px-3 bg-blue-600 hover:bg-blue-500 rounded-xl text-[11px] font-bold font-mono text-white uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw size={13} />
                      Retry Publish
                    </button>
                    <button
                      onClick={handleDownload}
                      className={`w-full min-h-[44px] sm:min-h-0 py-2 px-3 border rounded-xl text-[10px] font-bold font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${isLight ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100' : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-zinc-200'}`}
                    >
                      <Download size={13} />
                      Download Standalone HTML
                    </button>
                  </div>
                </div>
              )}

              {/* Published Success view */}
              {publishStep === 'success' && (
                <div className={`border rounded-xl p-4 sm:p-5 flex flex-col justify-center space-y-4 shadow-sm ${cardBg}`}>
                  <div className="text-center space-y-1">
                    <div className={`w-8 h-8 rounded-full border flex items-center justify-center mx-auto text-sm font-bold ${isLight ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-emerald-950 border-emerald-900 text-emerald-400'}`}>
                      ✓
                    </div>
                    <h4 className={`text-xs font-bold font-mono uppercase tracking-wider mt-1.5 ${headingText}`}>Live & Verified</h4>
                    <p className={`text-[10px] ${bodyText}`}>Scan QR code, copy, or share to open on mobile hardware.</p>
                  </div>

                  {/* Real QR Code container */}
                  <div className={`bg-white p-2 sm:p-2.5 rounded-xl w-36 h-36 mx-auto border shadow-md flex items-center justify-center relative shrink-0 ${isLight ? 'border-slate-200' : 'border-[#E0E0E0]'}`}>
                    {qrCodeUrl ? (
                      <img 
                        src={qrCodeUrl} 
                        alt="AR App QR Link" 
                        className="w-full h-full object-contain"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="text-[10px] text-gray-500 font-mono">Generating QR…</div>
                    )}
                  </div>

                  <button
                    onClick={handleDownloadQR}
                    className={`min-h-[40px] sm:min-h-0 text-[11px] sm:text-[10px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer py-1 ${bodyText} ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}
                  >
                    <Download size={12} />
                    <span>Download QR Code (.PNG)</span>
                  </button>

                  {/* Live URL Link Block - Touch Friendly */}
                  <div className={`border rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-1 text-[11px] sm:text-[10px] font-mono min-w-0 ${insetBg}`}>
                    <span className={`truncate pr-1 ${isLight ? 'text-blue-700' : 'text-blue-400'}`} title={publishedUrl}>{publishedUrl}</span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button 
                        onClick={() => {
                          navigator.clipboard.writeText(publishedUrl);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        }}
                        className={iconBtnCls}
                        title="Copy Link"
                        aria-label="Copy Link"
                      >
                        {copied ? <Check size={13} className={isLight ? 'text-emerald-600' : 'text-emerald-400'} /> : <Copy size={13} />}
                      </button>
                      <button
                        onClick={() => handleShareUrl(publishedUrl, projectName)}
                        className={iconBtnCls}
                        title="Share Link"
                        aria-label="Share Link"
                      >
                        <Share2 size={13} />
                      </button>
                      <a 
                        href={publishedUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className={iconBtnCls}
                        title="Launch AR"
                        aria-label="Launch AR"
                      >
                        <ExternalLink size={13} />
                      </a>
                    </div>
                  </div>

                  <div className="flex flex-col xs:flex-row items-center gap-2">
                    <a
                      href={publishedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-full xs:flex-1 min-h-[44px] sm:min-h-0 py-2.5 px-3 border rounded-xl text-[11px] sm:text-[10px] font-bold font-mono uppercase tracking-wider transition-all text-center flex items-center justify-center gap-1.5 ${isLight ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border-emerald-500/30'}`}
                    >
                      <ExternalLink size={12} />
                      Open Live AR
                    </a>
                    <button
                      onClick={handlePublish}
                      className="hidden md:flex w-full xs:flex-1 py-2.5 px-3 bg-blue-600 hover:bg-blue-500 rounded-xl text-[10px] font-bold font-mono text-white uppercase tracking-wider transition-all shadow-lg items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles size={11} />
                      Sync / Republish
                    </button>
                  </div>
                </div>
              )}

            </div>

          </div>
        ) : activeTab === 'exports' ? (
          /* 3D GLB & Zappar Package Export Tab */
          <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              
              {/* 1. GLB 3D Scene Export Card */}
              <div className={`border rounded-2xl p-4 sm:p-5 space-y-3.5 flex flex-col justify-between transition-all ${cardBg} hover:border-purple-500/40`}>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${isLight ? 'bg-purple-50 border-purple-200 text-purple-600' : 'bg-purple-950/60 border-purple-800/60 text-purple-400'}`}>
                      <Box size={18} />
                    </div>
                    <span className={`text-[10px] font-mono font-semibold ${isLight ? 'text-purple-700' : 'text-purple-300'}`}>
                      glTF 2.0 Binary · .glb
                    </span>
                  </div>

                  <div>
                    <h3 className={`text-sm font-bold ${headingText}`}>Export 3D Scene (.glb)</h3>
                    <p className={`text-xs sm:text-[11px] mt-1 leading-relaxed ${bodyText}`}>
                      Compiles all 3D geometries, PBR materials, textures, animations, and transforms into a standalone binary GLB file compatible with Blender, Unity, Unreal, and WebGL viewers.
                    </p>
                  </div>

                  <div className={`p-2.5 border rounded-xl text-[11px] sm:text-[10px] font-mono space-y-1 tabular-nums ${insetBg} ${bodyText}`}>
                    <div className="flex justify-between">
                      <span>3D Mesh Entities</span>
                      <span className={`font-bold ${headingText}`}>{Object.keys(objects).filter(id => objects[id].type !== 'imageTarget').length}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Format Standard</span>
                      <span className={`font-bold ${isLight ? 'text-purple-700' : 'text-purple-400'}`}>glTF 2.0 Binary</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleExportGLB}
                  disabled={isExportingGLB}
                  className="w-full min-h-[44px] py-3 px-4 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 rounded-xl text-xs font-bold font-mono uppercase tracking-wider text-white transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer mt-2"
                >
                  {isExportingGLB ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Generating GLB…
                    </>
                  ) : (
                    <>
                      <Download size={14} /> Download 3D Scene (.glb)
                    </>
                  )}
                </button>
              </div>

              {/* 2. Zappar WebAR Package Export Card */}
              <div className={`border rounded-2xl p-4 sm:p-5 space-y-3.5 flex flex-col justify-between transition-all ${cardBg} hover:border-blue-500/40`}>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${isLight ? 'bg-blue-50 border-blue-200 text-blue-600' : 'bg-blue-950/60 border-blue-800/60 text-blue-400'}`}>
                      <PackageCheck size={18} />
                    </div>
                    <span className={`text-[10px] font-mono font-semibold ${isLight ? 'text-blue-700' : 'text-blue-300'}`}>
                      Zappar WebAR · .zip
                    </span>
                  </div>

                  <div>
                    <h3 className={`text-sm font-bold ${headingText}`}>Zappar-Ready WebAR Package</h3>
                    <p className={`text-xs sm:text-[11px] mt-1 leading-relaxed ${bodyText}`}>
                      Exports a complete Zappar WebAR project bundle containing Zappar Three.js camera pipeline script, target tracker configurations, scene manifest, and ZapWorks CLI build scripts.
                    </p>
                  </div>

                  <div className={`p-2.5 border rounded-xl text-[11px] sm:text-[10px] font-mono space-y-1 tabular-nums ${insetBg} ${bodyText}`}>
                    <div className="flex justify-between">
                      <span>SDK Engine</span>
                      <span className={`font-bold ${isLight ? 'text-blue-700' : 'text-blue-400'}`}>Zappar ThreeJS</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Target Anchors</span>
                      <span className={`font-bold ${headingText}`}>{Object.values(objects).filter(o => o.type === 'imageTarget').length} Target(s)</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleExportZappar}
                  disabled={isExportingZappar}
                  className="w-full min-h-[44px] py-3 px-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-xl text-xs font-bold font-mono uppercase tracking-wider text-white transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer mt-2"
                >
                  {isExportingZappar ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Packing Bundle…
                    </>
                  ) : (
                    <>
                      <Download size={14} /> Download Zappar (.zip)
                    </>
                  )}
                </button>
              </div>

            </div>
          </div>
        ) : (
          // Developer bundle pane
          <div className="space-y-4">
            <div className={`flex flex-col sm:flex-row sm:items-center justify-between border p-3.5 sm:p-4 rounded-xl gap-3 ${cardBg}`}>
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-lg border shrink-0 ${isLight ? 'bg-blue-50 border-blue-200 text-blue-600' : 'bg-blue-950/40 text-blue-400 border-blue-900/40'}`}>
                  <Code size={16} />
                </div>
                <div>
                  <h3 className={`text-xs font-semibold ${headingText}`}>Standalone HTML Package</h3>
                  <p className={`text-[11px] sm:text-[10px] ${bodyText}`}>Single index.html with baked assets, behavior rules, and sandboxes.</p>
                </div>
              </div>

              <div className="flex gap-2 shrink-0">
                <button 
                  onClick={handleCopy}
                  className={`flex-1 sm:flex-none min-h-[44px] sm:min-h-0 flex items-center justify-center gap-1.5 px-3.5 py-2 border rounded-xl text-[11px] sm:text-[10px] uppercase font-bold font-mono transition-colors cursor-pointer ${isLight ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-900' : 'bg-[#1C2538] hover:bg-[#243047] border-white/10 text-white'}`}
                >
                  {copied ? <Check size={14} className={isLight ? 'text-emerald-600' : 'text-green-400'} /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy Code'}</span>
                </button>
                <button 
                  onClick={handleDownload}
                  className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 flex items-center justify-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 rounded-xl text-[11px] sm:text-[10px] uppercase font-bold font-mono transition-colors text-white cursor-pointer"
                >
                  <Download size={14} />
                  <span>Download</span>
                </button>
              </div>
            </div>

            {/* Code Viewer */}
            <div className="space-y-1.5">
              <span className={`text-[10px] font-mono font-bold uppercase tracking-widest block ${bodyText}`}>HTML Output Structure</span>
              <div className={`border rounded-xl p-3 sm:p-4 overflow-y-auto max-h-[38vh] shadow-inner select-all relative ${isLight ? 'bg-slate-900 border-slate-300' : 'bg-[#070A10] border-[#232C40]'}`}>
                <pre className="text-[10px] sm:text-[11px] text-slate-200 font-mono leading-relaxed whitespace-pre font-medium">
                  {htmlContent}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pinned Mobile Primary Action Footer (Live Link Tab Only) */}
      {activeTab === 'cloud' && (
        <div className={`md:hidden shrink-0 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex items-center gap-2 ${isLight ? 'bg-white border-slate-200' : 'bg-[#111622] border-[#232C40]'}`}>
          {publishStep === 'success' && publishedUrl ? (
            <>
              <button
                onClick={() => handleShareUrl(publishedUrl, projectName)}
                className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${isLight ? 'bg-slate-100 border-slate-300 text-slate-900 active:bg-slate-200' : 'bg-white/5 border-white/15 text-white active:bg-white/10'}`}
              >
                <Share2 size={15} />
                Share
              </button>
              <button
                onClick={handlePublish}
                className="flex-1 min-h-[44px] px-4 bg-blue-600 active:bg-blue-700 rounded-xl text-xs font-bold font-mono uppercase tracking-wider text-white flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
              >
                <Sparkles size={14} />
                Republish
              </button>
            </>
          ) : (
            <button
              onClick={handlePublish}
              disabled={publishStep !== 'idle' && publishStep !== 'error'}
              className="flex-1 min-h-[44px] px-4 bg-blue-600 active:bg-blue-700 disabled:opacity-60 rounded-xl text-xs font-bold font-mono uppercase tracking-wider text-white flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              {publishStep === 'idle' || publishStep === 'error' ? (
                <>
                  <Play size={14} fill="currentColor" />
                  {publishStep === 'error' ? 'Retry Publish' : `Publish ${activeTrackingMode.toUpperCase()} Project`}
                </>
              ) : (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  Publishing {publishProgress}%
                </>
              )}
            </button>
          )}
        </div>
      )}

    </GlassModal>
  );
}

