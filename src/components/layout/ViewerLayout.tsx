import React, { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { SupabaseService } from '../../services/supabaseService';
import { generateAFrameScene } from '../../lib/aframeGenerator';
import { 
  ArrowLeft, 
  Sparkles, 
  Move, 
  RotateCw, 
  Camera, 
  Smile, 
  Grid, 
  ScanLine, 
  Box, 
  Hand, 
  Info,
  Globe,
  Compass,
  Scan,
  Ruler,
  RefreshCw,
  Sun,
  Download,
  Check,
  Shield
} from 'lucide-react';

function getProjectType(projectData: any): 'image' | 'surface' | 'face' | 'world' {
  if (!projectData) return 'image';
  const settings = projectData.settings || {};
  const objects = projectData.objects || {};
  
  // Try to find the active scene
  const activeSceneId = projectData.activeSceneId || (projectData.scenes ? Object.keys(projectData.scenes)[0] : null);
  const activeScene = projectData.scenes && activeSceneId ? projectData.scenes[activeSceneId] : null;

  // Let's inspect objects in the active scene if objects is empty
  let resolvedObjects = objects;
  if ((!resolvedObjects || Object.keys(resolvedObjects).length === 0) && activeScene) {
    resolvedObjects = activeScene.objects || {};
  }

  const imageTargetObj = Object.values(resolvedObjects).find((o: any) => o?.type === 'imageTarget') as any;

  const trackingMode = settings?.trackingMode || activeScene?.targetType || projectData?.targetType || imageTargetObj?.properties?.targetType || 'image';

  if (trackingMode === 'face') return 'face';
  if (trackingMode === 'surface') return 'surface';
  if (trackingMode === 'world') return 'world';

  return 'image';
}

export function ViewerLayout() {
  const { projectId } = useParams<{ projectId: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [projectType, setProjectType] = useState<'image' | 'surface' | 'face' | 'world'>('image');
  const [arFeedActive, setArFeedActive] = useState(false);
  const [targetFound, setTargetFound] = useState(false);
  const [dismissedGuidance, setDismissedGuidance] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isPlaced, setIsPlaced] = useState(false);
  const [isRealScale, setIsRealScale] = useState(true);
  const [showDimensions, setShowDimensions] = useState(false);
  const [shadowEnabled, setShadowEnabled] = useState(true);
  const [faceMeshVisible, setFaceMeshVisible] = useState(true);
  const [faceOccluderVisible, setFaceOccluderVisible] = useState(true);
  const [snapshotFlash, setSnapshotFlash] = useState(false);
  const [snapshotSuccess, setSnapshotSuccess] = useState(false);

  useEffect(() => {
    async function fetchProject() {
      if (!projectId) return;
      
      try {
        setLoading(true);
        let projectData: any = null;

        // 1. Try loading from Supabase if configured
        if (SupabaseService.isConfigured()) {
          try {
            projectData = await SupabaseService.loadProject(projectId);
          } catch (err) {
            console.warn('Supabase fetch failed, falling back to server API:', err);
          }
        }

        // 2. Fetch from server SQLite database API (essential for mobile devices scanning QR codes)
        if (!projectData) {
          try {
            const res = await fetch(`/api/projects/view/${projectId}`);
            if (res.ok) {
              const serverJson = await res.json();
              if (serverJson && serverJson.data) {
                projectData = serverJson.data;
                console.log('Successfully loaded project from server API:', projectId);
              }
            }
          } catch (serverErr) {
            console.warn('Server API fetch failed, falling back to local storage:', serverErr);
          }
        }

        // 3. Fallback to local storage
        if (!projectData) {
          try {
            const localKey = `ar_forge_project_${projectId}`;
            const localDataStr = localStorage.getItem(localKey);
            if (localDataStr) {
              projectData = JSON.parse(localDataStr);
              console.log('Successfully loaded project from local storage:', projectId);
            }
          } catch (localErr) {
            console.error('Local storage fetch failed:', localErr);
          }
        }
        
        if (projectData) {
          // Resolve correct project type and enforce on settings
          const type = getProjectType(projectData);
          setProjectType(type);
          
          if (!projectData.settings) {
            projectData.settings = {};
          }
          projectData.settings.trackingMode = type;

          // Generate the AR scene from the saved project data
          const html = generateAFrameScene(projectData);
          setHtmlContent(html);
        } else {
          if (!SupabaseService.isConfigured()) {
            setError('Project not found in local storage, and Supabase is not configured. Please verify the project ID or save the project in the editor.');
          } else {
            setError('Project not found or contains no data.');
          }
        }
      } catch (err: any) {
        console.error('Error fetching project:', err);
        setError(err.message || 'Failed to load project.');
      } finally {
        setLoading(false);
      }
    }
    fetchProject();
  }, [projectId]);

  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  // Generate a same-origin Blob URL for the iframe.
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'loadScene' && event.data?.sceneId) {
        if (!projectId) return;
        const targetSceneId = event.data.sceneId;
        
        setLoading(true);
        (async () => {
          try {
            let projectData: any = null;
            if (SupabaseService.isConfigured()) {
              try {
                projectData = await SupabaseService.loadProject(projectId);
              } catch (err) {}
            }
            if (!projectData) {
              try {
                const res = await fetch(`/api/projects/view/${projectId}`);
                if (res.ok) {
                  const serverJson = await res.json();
                  if (serverJson && serverJson.data) projectData = serverJson.data;
                }
              } catch {}
            }
            if (!projectData) {
              const localDataStr = localStorage.getItem(`ar_forge_project_${projectId}`);
              if (localDataStr) projectData = JSON.parse(localDataStr);
            }
            
            if (projectData && projectData.scenes && projectData.scenes[targetSceneId]) {
              const targetScene = projectData.scenes[targetSceneId];
              projectData.objects = targetScene.objects;
              projectData.rootObjects = targetScene.rootObjects;
              projectData.activeSceneId = targetSceneId;
              
              const type = getProjectType(projectData);
              setProjectType(type);
              
              if (!projectData.settings) {
                projectData.settings = {};
              }
              projectData.settings.trackingMode = type;
              
              const html = generateAFrameScene(projectData);
              setHtmlContent(html);
            } else {
              console.warn('Target scene not found');
            }
          } finally {
            setLoading(false);
          }
        })();
      }
    };
    
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [projectId]);

  useEffect(() => {
    if (htmlContent) {
      const blob = new Blob([htmlContent], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      setBlobUrl(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    }
  }, [htmlContent]);

  // Listen for AR state and target tracking notifications from A-Frame iframe
  useEffect(() => {
    const handleARMessage = (event: MessageEvent) => {
      if (event.data?.type === 'arReady') {
        setArFeedActive(true);
      } else if (event.data?.type === 'targetFound') {
        setTargetFound(true);
        setIsPlaced(true);
      } else if (event.data?.type === 'targetLost') {
        setTargetFound(false);
      } else if (event.data?.type === 'surfaceTapped') {
        setDismissedGuidance(true);
        setIsPlaced(true);
        setTargetFound(true);
      } else if (event.data?.type === 'snapshotResult' && event.data?.dataUrl) {
        setSnapshotFlash(true);
        setTimeout(() => setSnapshotFlash(false), 200);
        setSnapshotSuccess(true);
        setTimeout(() => setSnapshotSuccess(false), 3000);
        try {
          const a = document.createElement('a');
          a.href = event.data.dataUrl;
          a.download = `ar_experience_snapshot_${Date.now()}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        } catch (e) {
          console.warn('Direct download fallback error:', e);
        }
      }
    };
    window.addEventListener('message', handleARMessage);
    return () => window.removeEventListener('message', handleARMessage);
  }, []);

  const handleCaptureSnapshot = () => {
    setSnapshotFlash(true);
    setTimeout(() => setSnapshotFlash(false), 200);
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({ type: 'captureSnapshot' }, '*');
    }
  };

  const handleReanchor = () => {
    setIsPlaced(false);
    setTargetFound(false);
    setDismissedGuidance(false);
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({ type: 'reanchorSurface' }, '*');
    }
  };

  const handleToggleShadow = () => {
    setShadowEnabled(!shadowEnabled);
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({ type: 'toggleShadow' }, '*');
    }
  };

  const handleToggleFaceMesh = () => {
    setFaceMeshVisible(!faceMeshVisible);
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({ type: 'toggleFaceMesh' }, '*');
    }
  };

  const handleToggleFaceOccluder = () => {
    setFaceOccluderVisible(!faceOccluderVisible);
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({ type: 'toggleFaceOccluder' }, '*');
    }
  };

  if (loading) {
    return (
      <div className="w-full h-screen bg-black flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="font-mono text-sm tracking-wide text-neutral-400">Loading AR Experience...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full h-screen bg-black flex flex-col items-center justify-center text-red-500 p-8 text-center">
        <h2 className="text-2xl font-bold mb-4">Error Loading Experience</h2>
        <p className="bg-red-900/20 text-red-400 p-4 rounded-xl font-mono text-xs max-w-lg text-center border border-red-500/20 shadow-xl">{error}</p>
        <button 
          onClick={() => window.history.back()} 
          className="mt-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-900 border border-white/10 text-white text-xs font-bold transition-all shadow-lg"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Go Back</span>
        </button>
      </div>
    );
  }

  if (!blobUrl) return null;

  return (
    <div className="w-full h-screen bg-black overflow-hidden relative font-sans">
      <iframe 
        ref={iframeRef}
        src={blobUrl}
        className="w-full h-full border-none"
        title="AR Experience"
        allow="camera; microphone; accelerometer; gyroscope; magnetometer; xr-spatial-tracking; xr; display-capture"
      />

      {/* Shutter snapshot flash effect */}
      {snapshotFlash && (
        <div className="absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-300" />
      )}

      {/* Snapshot saved toast notification */}
      {snapshotSuccess && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-emerald-950/95 border border-emerald-500/50 text-white px-4 py-2 rounded-xl text-xs font-mono font-bold shadow-2xl backdrop-blur-md flex items-center gap-2">
          <Check size={14} className="text-emerald-400" />
          <span>Snapshot downloaded to device</span>
        </div>
      )}

      {/* Floating Header Bar */}
      <div className="absolute top-4 left-4 right-4 z-40 flex items-center justify-between pointer-events-none">
        <button 
          onClick={() => window.history.back()} 
          className="pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-950/90 hover:bg-neutral-900 text-white border border-white/10 text-[11px] font-bold tracking-wide backdrop-blur-md shadow-2xl transition-all cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Exit AR</span>
        </button>

        {/* Surface / World Anchored Status Bar */}
        {(projectType === 'surface' || projectType === 'world') && (targetFound || isPlaced) && (
          <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-xl bg-neutral-950/90 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono font-bold shadow-2xl backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>{projectType === 'world' ? 'World Anchored' : 'Surface Anchored'} · 1:1 Scale</span>
          </div>
        )}

        {/* Face Tracked Status Bar */}
        {projectType === 'face' && targetFound && (
          <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-xl bg-neutral-950/90 border border-purple-500/40 text-purple-300 text-[10px] font-mono font-bold shadow-2xl backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-purple-400" />
            <span>Face Tracked · Landmark Anchors Active</span>
          </div>
        )}

        {/* Experience Mode Label */}
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-950/90 text-white border border-white/10 text-[10px] font-bold tracking-widest uppercase backdrop-blur-md shadow-2xl">
          <span className={`w-2 h-2 rounded-full ${
            projectType === 'surface' ? 'bg-emerald-500 shadow-[0_0_8px_#10b981]' : 
            projectType === 'face' ? 'bg-purple-500 shadow-[0_0_8px_#a855f7]' : 
            projectType === 'world' ? 'bg-cyan-500 shadow-[0_0_8px_#06b6d4]' : 
            'bg-amber-500 shadow-[0_0_8px_#f59e0b]'
          }`} />
          <span>
            {projectType === 'surface' && 'Surface Mode'}
            {projectType === 'face' && 'Face Mode'}
            {projectType === 'world' && 'World Mode'}
            {projectType === 'image' && 'Image Mode'}
          </span>
        </div>
      </div>

      {/* CONDITIONAL UI OVERLAY LAYER */}
      {arFeedActive && (
        <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-6 z-30 select-none">
          
          {/* TOP PORTION: Status alerts */}
          <div className="flex flex-col items-center mt-12">
            {!targetFound && (
              <div className="flex flex-col items-center gap-1.5 text-center bg-neutral-950/90 border border-white/10 px-5 py-3 rounded-2xl backdrop-blur-md max-w-xs shadow-2xl animate-[fadeIn_0.3s_ease-out]">
                <span className={`text-[10px] font-bold uppercase tracking-widest ${
                  projectType === 'surface' ? 'text-emerald-400' :
                  projectType === 'face' ? 'text-purple-400' :
                  projectType === 'world' ? 'text-cyan-400' :
                  'text-amber-400'
                }`}>
                  {projectType === 'surface' && 'Scanning Environment'}
                  {projectType === 'face' && 'Locating Face'}
                  {projectType === 'world' && 'Mapping Space'}
                  {projectType === 'image' && 'Searching for Marker'}
                </span>
                <span className="text-[9px] text-neutral-300 leading-normal font-medium">
                  {projectType === 'surface' && 'Point camera at table, ground, or flat surface'}
                  {projectType === 'face' && 'Position your face fully inside the camera frame'}
                  {projectType === 'world' && 'Point your camera around your room to map space'}
                  {projectType === 'image' && 'Point your camera directly at the printed target image'}
                </span>
              </div>
            )}
          </div>

          {/* MIDDLE PORTION: Specialized Tracking Scanning Reticles */}
          <div className="flex-1 flex items-center justify-center">
            {!targetFound && (
              <div>
                {(projectType === 'surface' || projectType === 'world') && (
                  <div className="relative w-64 h-64 flex flex-col items-center justify-center">
                    <div className={`relative w-56 h-56 border ${projectType === 'world' ? 'border-cyan-500/25' : 'border-emerald-500/25'} rounded-full flex items-center justify-center`}>
                      <div className={`absolute inset-0 border ${projectType === 'world' ? 'border-cyan-500/35' : 'border-emerald-500/35'} rounded-full scale-95`} />
                      <div className={`absolute w-10 h-10 border-t-2 border-l-2 ${projectType === 'world' ? 'border-cyan-400' : 'border-emerald-400'} top-0 left-0 rounded-tl-xl`} />
                      <div className={`absolute w-10 h-10 border-t-2 border-r-2 ${projectType === 'world' ? 'border-cyan-400' : 'border-emerald-400'} top-0 right-0 rounded-tr-xl`} />
                      <div className={`absolute w-10 h-10 border-b-2 border-l-2 ${projectType === 'world' ? 'border-cyan-400' : 'border-emerald-400'} bottom-0 left-0 rounded-bl-xl`} />
                      <div className={`absolute w-10 h-10 border-b-2 border-r-2 ${projectType === 'world' ? 'border-cyan-400' : 'border-emerald-400'} bottom-0 right-0 rounded-br-xl`} />
                      {projectType === 'world' ? (
                        <Globe className="w-8 h-8 text-cyan-400" />
                      ) : (
                        <Scan className="w-8 h-8 text-emerald-400" />
                      )}
                    </div>
                    <div className={`mt-4 px-3 py-1 rounded-lg bg-neutral-950/85 border ${projectType === 'world' ? 'border-cyan-500/40 text-cyan-300' : 'border-emerald-500/40 text-emerald-300'} text-[10px] font-mono font-bold tracking-wide shadow-lg backdrop-blur-md`}>
                      Tap Surface to Place
                    </div>
                  </div>
                )}

                {projectType === 'face' && (
                  <div className="relative w-64 h-80 flex flex-col items-center justify-center select-none">
                    <div className="relative w-56 h-72 border-2 border-purple-500/40 rounded-[90px] flex flex-col items-center justify-between p-4 bg-purple-950/15 backdrop-blur-[2px]">
                      <div className="absolute top-2 left-6 w-5 h-5 border-t-2 border-l-2 border-cyan-400 rounded-tl-lg" />
                      <div className="absolute top-2 right-6 w-5 h-5 border-t-2 border-r-2 border-cyan-400 rounded-tr-lg" />
                      <div className="absolute bottom-2 left-6 w-5 h-5 border-b-2 border-l-2 border-cyan-400 rounded-bl-lg" />
                      <div className="absolute bottom-2 right-6 w-5 h-5 border-b-2 border-r-2 border-cyan-400 rounded-br-lg" />

                      <div className="w-full flex items-center justify-center pt-2">
                        <div className="w-2 h-2 rounded-full bg-cyan-400/80" />
                      </div>

                      <div className="w-full flex items-center justify-around px-2 my-auto">
                        <div className="w-8 h-6 border border-dashed border-purple-400/60 rounded-full flex items-center justify-center">
                          <div className="w-1.5 h-1.5 rounded-full bg-purple-400/70" />
                        </div>
                        <div className="w-2 h-2 border border-purple-400/40 rounded-full" />
                        <div className="w-8 h-6 border border-dashed border-purple-400/60 rounded-full flex items-center justify-center">
                          <div className="w-1.5 h-1.5 rounded-full bg-purple-400/70" />
                        </div>
                      </div>

                      <div className="absolute left-6 right-6 h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_10px_#22d3ee]" style={{ top: '48%' }} />

                      <div className="w-12 h-3 border-b-2 border-purple-400/50 rounded-b-full pb-1" />
                    </div>

                    <div className="mt-4 px-3 py-1 rounded-lg bg-neutral-950/85 border border-purple-500/40 text-purple-300 text-[10px] font-mono font-bold tracking-wide shadow-lg backdrop-blur-md">
                      Center Face in Frame
                    </div>
                  </div>
                )}

                {projectType === 'image' && (
                  <div className="relative w-56 h-56 border border-amber-500/20 rounded-3xl flex items-center justify-center">
                    <div className="absolute w-8 h-8 border-t-4 border-l-4 border-amber-400 top-0 left-0 rounded-tl-lg" />
                    <div className="absolute w-8 h-8 border-t-4 border-r-4 border-amber-400 top-0 right-0 rounded-tr-lg" />
                    <div className="absolute w-8 h-8 border-b-4 border-l-4 border-amber-400 bottom-0 left-0 rounded-bl-lg" />
                    <div className="absolute w-8 h-8 border-b-4 border-r-4 border-amber-400 bottom-0 right-0 rounded-br-lg" />
                    <ScanLine className="w-8 h-8 text-amber-400" />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* BOTTOM PORTION: Custom Instruction Cards & Dynamic Icons Toolbar */}
          <div className="flex flex-col items-center gap-4 w-full max-w-sm mx-auto pointer-events-auto">
            
            {/* Guidance Card (Dismissible) */}
            {!dismissedGuidance && (
              <div className="w-full bg-neutral-950/95 border border-white/10 rounded-2xl p-4 shadow-2xl backdrop-blur-lg animate-[slideUp_0.4s_cubic-bezier(0.16,1,0.3,1)]">
                <div className="flex items-start gap-3">
                  <div className={`p-2 rounded-xl flex-shrink-0 ${
                    projectType === 'surface' ? 'bg-emerald-500/10 text-emerald-400' :
                    projectType === 'world' ? 'bg-cyan-500/10 text-cyan-400' :
                    projectType === 'face' ? 'bg-purple-500/10 text-purple-400' :
                    'bg-amber-500/10 text-amber-400'
                  }`}>
                    <Info className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-[11px] font-bold text-white uppercase tracking-wider">
                      {projectType === 'surface' && 'How to Use Surface Tracking'}
                      {projectType === 'world' && 'How to Use World Tracking'}
                      {projectType === 'face' && 'How to Use Face Filters'}
                      {projectType === 'image' && 'How to Use Image Markers'}
                    </h4>
                    <p className="text-[10px] text-neutral-400 mt-1 leading-normal">
                      {projectType === 'surface' && 'Look for a flat, well-lit surface. Move camera slightly. Tap the screen to place and anchor virtual models directly on top of the surface.'}
                      {projectType === 'world' && 'Look around your room to map surroundings. AR objects will anchor stably in 6-degrees-of-freedom relative to your space.'}
                      {projectType === 'face' && 'Keep your face steady and fully visible under good lighting. AR assets and masks will instantly anchor to facial feature indices.'}
                      {projectType === 'image' && 'Keep the printed marker image flat and flatly lit. Point your camera steady and parallel to overlay interactive digital scenes.'}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-2 mt-3.5 border-t border-white/5 pt-3">
                  <button 
                    onClick={() => setDismissedGuidance(true)}
                    className={`px-3 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      projectType === 'surface' ? 'bg-emerald-500 text-neutral-950 hover:bg-emerald-400' :
                      projectType === 'world' ? 'bg-cyan-500 text-neutral-950 hover:bg-cyan-400' :
                      projectType === 'face' ? 'bg-purple-600 text-white hover:bg-purple-500' :
                      'bg-amber-500 text-neutral-950 hover:bg-amber-400'
                    }`}
                  >
                    Got it, start
                  </button>
                </div>
              </div>
            )}

            {/* INTERACTION TOOLBAR: Swaps based on mode */}
            <div className="w-full bg-neutral-950/90 border border-white/10 rounded-2xl p-3 flex items-center justify-around shadow-2xl backdrop-blur-md">
              {projectType === 'surface' && (
                <div className="w-full flex items-center justify-between gap-2 px-1">
                  {/* 1:1 True Scale Indicator & Toggle */}
                  <button
                    onClick={() => setIsRealScale(!isRealScale)}
                    className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                      isRealScale ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35' : 'bg-white/5 text-slate-400 hover:bg-white/10'
                    }`}
                    title="Real-World 1:1 Physical Scale"
                  >
                    <span className="text-[10px] font-mono font-extrabold text-emerald-400 tabular-nums">100%</span>
                    <span className="text-[7px] uppercase tracking-wider font-bold text-slate-200">1:1 Scale</span>
                  </button>

                  {/* Ground Contact Shadow Toggle */}
                  <button
                    onClick={handleToggleShadow}
                    className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                      shadowEnabled ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-white/5 text-slate-400 hover:bg-white/10'
                    }`}
                    title="Toggle Ground Contact Shadow"
                  >
                    <Sun size={14} className={shadowEnabled ? 'text-amber-400' : ''} />
                    <span className="text-[7px] uppercase tracking-wider font-bold text-slate-200">Shadow</span>
                  </button>

                  {/* Prominent AR Photo Shutter Capture Button */}
                  <button
                    onClick={handleCaptureSnapshot}
                    className="w-12 h-12 rounded-full border-4 border-emerald-300/80 bg-emerald-500/20 active:scale-90 hover:bg-emerald-500/30 flex items-center justify-center text-white shadow-2xl transition-all cursor-pointer shrink-0"
                    title="Capture Surface AR Photo"
                  >
                    <Camera size={18} className="fill-current text-white" />
                  </button>

                  {/* 3D Metric Dimensions Toggle */}
                  <button
                    onClick={() => setShowDimensions(!showDimensions)}
                    className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                      showDimensions ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35' : 'bg-white/5 text-slate-400 hover:bg-white/10'
                    }`}
                    title="Toggle Real-World Metric Dimensions"
                  >
                    <Ruler size={14} className={showDimensions ? 'text-emerald-400' : ''} />
                    <span className="text-[7px] uppercase tracking-wider font-bold text-slate-200">Metrics</span>
                  </button>

                  {/* Re-Place on Flat Surface */}
                  <button
                    onClick={handleReanchor}
                    className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-emerald-500/15 text-slate-300 hover:text-white transition-all cursor-pointer"
                    title="Pick up and re-place flush on another surface"
                  >
                    <Scan size={14} className="text-emerald-400" />
                    <span className="text-[7px] uppercase tracking-wider font-bold text-slate-200">Re-Place</span>
                  </button>
                </div>
              )}

              {projectType === 'world' && (
                <div className="w-full flex items-center justify-between gap-2 px-1">
                  {/* Origin / Horizon Lock Toggle */}
                  <button
                    onClick={() => setIsRealScale(!isRealScale)}
                    className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                      isRealScale ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40' : 'bg-white/5 text-slate-400 hover:bg-white/10'
                    }`}
                    title="Lock World Origin Scale"
                  >
                    <Globe size={14} className={isRealScale ? 'text-cyan-300' : ''} />
                    <span className="text-[7px] uppercase tracking-wider font-bold text-slate-200">Origin</span>
                  </button>

                  {/* Compass / Minimap Guides Toggle */}
                  <button
                    onClick={() => setShowDimensions(!showDimensions)}
                    className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                      showDimensions ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40' : 'bg-white/5 text-slate-400 hover:bg-white/10'
                    }`}
                    title="Toggle 360° Compass & Distance Guides"
                  >
                    <Compass size={14} className={showDimensions ? 'text-cyan-300' : ''} />
                    <span className="text-[7px] uppercase tracking-wider font-bold text-slate-200">Compass</span>
                  </button>

                  {/* Prominent World AR Photo Shutter */}
                  <button
                    onClick={handleCaptureSnapshot}
                    className="w-12 h-12 rounded-full border-4 border-cyan-300/80 bg-cyan-500/20 active:scale-90 hover:bg-cyan-500/30 flex items-center justify-center text-white shadow-2xl transition-all cursor-pointer shrink-0"
                    title="Capture 360° World AR Photo"
                  >
                    <Camera size={18} className="fill-current text-white" />
                  </button>

                  {/* Spatial Beacons / Lighting Toggle */}
                  <button
                    onClick={handleToggleShadow}
                    className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                      shadowEnabled ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40' : 'bg-white/5 text-slate-400 hover:bg-white/10'
                    }`}
                    title="Toggle Anchor Beacons & Grounding Guides"
                  >
                    <Sun size={14} className={shadowEnabled ? 'text-cyan-300' : ''} />
                    <span className="text-[7px] uppercase tracking-wider font-bold text-slate-200">Guides</span>
                  </button>

                  {/* Recenter 360° World Space */}
                  <button
                    onClick={() => {
                      handleReanchor();
                      try {
                        iframeRef.current?.contentWindow?.postMessage({ type: 'recenterWorldOrigin' }, '*');
                      } catch {}
                    }}
                    className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-cyan-500/15 text-slate-300 hover:text-white transition-all cursor-pointer"
                    title="Recenter 360° origin directly in front of camera"
                  >
                    <RefreshCw size={14} className="text-cyan-300" />
                    <span className="text-[7px] uppercase tracking-wider font-bold text-slate-200">Recenter</span>
                  </button>
                </div>
              )}

              {projectType === 'face' && (
                <div className="w-full flex items-center justify-between gap-2 px-1">
                  {/* Face Mesh Guide Toggle */}
                  <button
                    onClick={handleToggleFaceMesh}
                    className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                      faceMeshVisible ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40' : 'bg-white/5 text-gray-400 hover:bg-white/10'
                    }`}
                    title="Toggle Face Mesh Guide"
                  >
                    <Grid size={14} className={faceMeshVisible ? 'text-purple-400' : ''} />
                    <span className="text-[7px] uppercase tracking-wider font-bold text-gray-300">Face Mesh</span>
                  </button>

                  {/* Head Occluder Toggle */}
                  <button
                    onClick={handleToggleFaceOccluder}
                    className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                      faceOccluderVisible ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40' : 'bg-white/5 text-gray-400 hover:bg-white/10'
                    }`}
                    title="Toggle 3D Head Occlusion (Hides glasses & hats behind skull)"
                  >
                    <Shield size={14} className={faceOccluderVisible ? 'text-blue-400' : ''} />
                    <span className="text-[7px] uppercase tracking-wider font-bold text-gray-300">Occluder</span>
                  </button>

                  {/* Prominent AR Photo Shutter Capture Button */}
                  <button
                    onClick={handleCaptureSnapshot}
                    className="w-12 h-12 rounded-full border-4 border-white/80 bg-white/20 active:scale-90 hover:bg-white/30 flex items-center justify-center text-white shadow-2xl transition-all cursor-pointer shrink-0"
                    title="Capture AR Face Photo"
                  >
                    <Camera size={18} className="fill-current text-white" />
                  </button>

                  {/* Biometric Status Pill */}
                  <div className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/5 text-purple-300">
                    <Smile size={14} className="text-purple-400" />
                    <span className="text-[7px] uppercase tracking-wider font-bold text-gray-300">468 Pts</span>
                  </div>

                  {/* Reset / Recenter Filter Button */}
                  <button
                    onClick={() => {
                      setTargetFound(false);
                      setTimeout(() => setTargetFound(true), 300);
                    }}
                    className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-all cursor-pointer"
                    title="Recenter AR Face tracking"
                  >
                    <RefreshCw size={14} className="text-purple-400" />
                    <span className="text-[7px] uppercase tracking-wider font-bold text-gray-300">Recenter</span>
                  </button>
                </div>
              )}

              {projectType === 'image' && (
                <>
                  <div className="flex flex-col items-center gap-1 flex-1 border-r border-white/5 text-center">
                    <div className="p-1.5 rounded-xl bg-amber-500/10 text-amber-400 mb-1">
                      <ScanLine className="w-4 h-4" />
                    </div>
                    <span className="text-[9px] font-bold text-white">Scan Marker</span>
                    <span className="text-[8px] text-neutral-400 leading-none">Locate target</span>
                  </div>
                  <div className="flex flex-col items-center gap-1 flex-1 border-r border-white/5 text-center">
                    <div className="p-1.5 rounded-xl bg-amber-500/10 text-amber-400 mb-1">
                      <Box className="w-4 h-4" />
                    </div>
                    <span className="text-[9px] font-bold text-white">3D Scenes</span>
                    <span className="text-[8px] text-neutral-400 leading-none">Overlays marker</span>
                  </div>
                  <div className="flex flex-col items-center gap-1 flex-1 text-center">
                    <div className="p-1.5 rounded-xl bg-amber-500/10 text-amber-400 mb-1">
                      <Hand className="w-4 h-4" />
                    </div>
                    <span className="text-[9px] font-bold text-white">Interact</span>
                    <span className="text-[8px] text-neutral-400 leading-none">Tap models</span>
                  </div>
                </>
              )}
            </div>

            {/* Gesture Tip Bar for Surface & World Spatial Experiences */}
            {(projectType === 'surface' || projectType === 'world') && (
              <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-neutral-950/85 border border-white/10 text-[9px] font-mono text-gray-300 shadow-xl backdrop-blur-md">
                <span>Tap floor to place · 1-finger slide · 2-finger pinch & rotate</span>
              </div>
            )}

            {/* Gesture Tip Bar for Face Filters */}
            {projectType === 'face' && (
              <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-neutral-950/85 border border-white/10 text-[9px] font-mono text-gray-300 shadow-xl backdrop-blur-md">
                <span>Center face in frame · Auto-anchored to 468 landmarks</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
