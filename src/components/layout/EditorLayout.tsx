import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Toolbar } from '../toolbar/Toolbar';
import { HierarchyPanel } from '../hierarchy/HierarchyPanel';
import { InspectorPanel } from '../inspector/InspectorPanel';
import { Viewport } from '../viewport/Viewport';
import { AssetBrowser } from '../assets/AssetBrowser';
import { ScriptEditorPanel } from './ScriptEditorPanel';
import { AnimationControllerPanel } from '../animation/AnimationControllerPanel';
import { PublishModal } from '../toolbar/PublishModal';
import { UIOptimizerModal } from '../toolbar/UIOptimizerModal';
import { SceneManagerModal } from '../scenes/SceneManagerModal';
import { KeyboardShortcutsModal } from '../ui/KeyboardShortcutsModal';
import { EditorStatusBar } from './EditorStatusBar';
import { SnapToGridMenu } from './SnapToGridMenu';
import { AlignmentToolbar } from '../toolbar/AlignmentToolbar';
import { generateAFrameScene } from '../../lib/aframeGenerator';
import { negotiateCameraStream } from '../../lib/cameraNegotiator';
import { detectDeviceProfile } from '../../lib/deviceProfile';
import { CasualAssetDrawer } from '../viewport/CasualAssetDrawer';
import { CommandPaletteModal } from '../toolbar/CommandPaletteModal';
import { useEditorStore } from '../../store/useEditorStore';
import { 
  Layers, 
  Sliders, 
  Move, 
  RotateCw, 
  Maximize2, 
  Undo2, 
  Redo2, 
  FolderOpen, 
  Camera, 
  Edit3, 
  X, 
  ChevronLeft, 
  ChevronRight,
  Sparkles,
  Magnet,
  Eye,
  EyeOff,
  Smile,
  AlertTriangle,
  PanelLeft,
  PanelRight,
  Gauge,
  Globe,
  Maximize,
  Minimize,
  Plus,
  CheckSquare,
  Copy,
  Trash2,
  FolderPlus,
  Film,
  Box,
  BookOpen,
  ShieldAlert,
  Terminal,
  AlertCircle,
  CheckCircle2,
  Lock,
  RefreshCw,
  HelpCircle,
  Video,
  Smartphone,
  Laptop,
  Check,
  Gamepad2
} from 'lucide-react';
import { useTheme } from '../../lib/theme';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../lib/utils';

export function EditorLayout() {
  const t = useTheme();

  const isPreviewMode = useEditorStore(state => state.isPreviewMode);
  const setPreviewMode = useEditorStore(state => state.setPreviewMode);
  const editingScriptObjectId = useEditorStore(state => state.editingScriptObjectId);
  const transformMode = useEditorStore(state => state.transformMode);
  const setTransformMode = useEditorStore(state => state.setTransformMode);
  const selectedObjectId = useEditorStore(state => state.selectedObjectId);
  const objects = useEditorStore(state => state.objects);
  const rootObjects = useEditorStore(state => state.rootObjects);
  const undo = useEditorStore(state => state.undo);
  const redo = useEditorStore(state => state.redo);
  const past = useEditorStore(state => state.past);
  const future = useEditorStore(state => state.future);
  const openAssetBrowser = useEditorStore(state => state.openAssetBrowser);
  const gridSnapEnabled = useEditorStore(state => state.gridSnapEnabled);
  const setGridSnapEnabled = useEditorStore(state => state.setGridSnapEnabled);
  const setRotationSnapEnabled = useEditorStore(state => state.setRotationSnapEnabled);
  const selectedObjectIds = useEditorStore(state => state.selectedObjectIds);
  const selectObject = useEditorStore(state => state.selectObject);
  const isMultiSelectMode = useEditorStore(state => state.isMultiSelectMode);
  const toggleMultiSelectMode = useEditorStore(state => state.toggleMultiSelectMode);
  const deleteSelection = useEditorStore(state => state.deleteSelection);
  const groupSelection = useEditorStore(state => state.groupSelection);
  const duplicateSelection = useEditorStore(state => state.duplicateSelection);
  const scenes = useEditorStore(state => state.scenes);
  const activeSceneId = useEditorStore(state => state.activeSceneId);
  const openCreateSceneModal = useEditorStore(state => state.openCreateSceneModal);
  const activeSceneName = scenes[activeSceneId]?.name || 'Scene 1';
  const activeTrackingMode = useEditorStore(state => state.settings?.trackingMode || 'image');

  // Camera checking, Telemetry Logging & Real-time AR Preview setup
  const [cameraAccess, setCameraAccess] = useState<'checking' | 'granted' | 'denied'>('checking');
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [telemetryLogs, setTelemetryLogs] = useState<{ timestamp: string; level: 'info' | 'warn' | 'error'; category: string; message: string }[]>([]);
  const [diagnostics, setDiagnostics] = useState<{
    status: string;
    step: string;
    errorCategory?: string;
    errorDetails?: string;
    actionStep?: string;
    hardwareInfo?: string;
  }>({
    status: 'Idle',
    step: 'Standing By'
  });
  const [showTelemetryConsole, setShowTelemetryConsole] = useState(false);
  const [showPermissionGuideModal, setShowPermissionGuideModal] = useState(false);
  const [isSimulatorBannerDismissed, setIsSimulatorBannerDismissed] = useState(false);
  const [browserPermState, setBrowserPermState] = useState<'prompt' | 'granted' | 'denied' | 'unsupported'>('prompt');
  const [permissionGuideTab, setPermissionGuideTab] = useState<'chrome' | 'safari' | 'ios' | 'android'>(() => {
    if (typeof navigator !== 'undefined') {
      const ua = navigator.userAgent.toLowerCase();
      if (/iphone|ipad|ipod/.test(ua)) return 'ios';
      if (/android/.test(ua)) return 'android';
      if (/safari/.test(ua) && !/chrome|chromium|edg/.test(ua)) return 'safari';
    }
    return 'chrome';
  });

  const [previewSimulatorOverride, setPreviewSimulatorOverride] = useState(false);
  const [previewRetryCount, setPreviewRetryCount] = useState(0);
  const [previewReloadKey, setPreviewReloadKey] = useState(0);
  const [simulatedLockActive, setSimulatedLockActive] = useState(false);
  const [faceTrackingStatus, setFaceTrackingStatus] = useState<'idle' | 'searching' | 'detected' | 'lost' | 'simulated'>('idle');
  const [faceDebugOverlayEnabled, setFaceDebugOverlayEnabled] = useState(true);
  const deviceProfile = useMemo(() => detectDeviceProfile(), []);
  const previewRetryCountRef = useRef(0);
  const arReadyRef = useRef(false);
  const previewWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewIframeRef = useRef<HTMLIFrameElement | null>(null);
  const previewEngineStatus = useEditorStore(state => state.previewEngineStatus);
  const setPreviewEngineStatus = useEditorStore(state => state.setPreviewEngineStatus);

  const stopPreviewIframeCamera = useCallback(() => {
    try {
      previewIframeRef.current?.contentWindow?.postMessage(
        { type: 'stopCameraStream' },
        window.location.origin
      );
    } catch {
      // Ignore cross-frame close errors
    }
  }, []);

  const addTelemetryLog = useCallback((level: 'info' | 'warn' | 'error', category: string, message: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setTelemetryLogs(prev => [...prev, { timestamp, level, category, message }].slice(-100));
    if (useEditorStore.getState().isPreviewMode) {
      const storeLevel = level === 'warn' ? 'warning' : level;
      useEditorStore.getState().appendLogMessage(message, storeLevel, category);
    }
    if (level === 'error') {
      console.warn(`[Telemetry - ${category}] ${message}`);
    } else if (level === 'warn') {
      console.warn(`[Telemetry - ${category}] ${message}`);
    } else {
      console.log(`[Telemetry - ${category}] ${message}`);
    }
  }, []);

  const runCameraDiagnostics = useCallback(async (isUserGesture = false) => {
    if (previewWatchdogRef.current) {
      clearTimeout(previewWatchdogRef.current);
      previewWatchdogRef.current = null;
    }

    if (!useEditorStore.getState().isPreviewMode) {
      stopPreviewIframeCamera();
      setCameraAccess('checking');
      setPreviewBlobUrl(null);
      setPreviewSimulatorOverride(false);
      setSimulatedLockActive(false);
      setFaceTrackingStatus('idle');
      previewRetryCountRef.current = 0;
      setPreviewRetryCount(0);
      arReadyRef.current = false;
      setDiagnostics({ status: 'Idle', step: 'Standing By' });
      return;
    }

    stopPreviewIframeCamera();
    setPreviewSimulatorOverride(false);
    setSimulatedLockActive(false);
    setFaceTrackingStatus('idle');
    previewRetryCountRef.current = 0;
    setPreviewRetryCount(0);
    arReadyRef.current = false;
    setCameraAccess('checking');
    setIsSimulatorBannerDismissed(false);
    setPreviewEngineStatus({ mode: 'simulator', state: 'starting', label: 'Checking Camera…' });
    setDiagnostics({ status: 'Initializing', step: isUserGesture ? 'User-Initiated Camera Request' : 'Checking Camera Capabilities' });
    addTelemetryLog('info', 'Hardware Detection', isUserGesture ? 'User clicked Request Camera Permission' : 'Requesting camera stream...');

    let hasVideoDevices = true;

    // Asynchronously enumerate devices in the background without blocking the direct user gesture
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      navigator.mediaDevices.enumerateDevices()
        .then(devices => {
          const videoDevices = devices.filter(d => d.kind === 'videoinput');
          hasVideoDevices = videoDevices.length > 0;
          const availableCameras = videoDevices.map(d => d.label || 'Webcam Device');
          addTelemetryLog('info', 'Hardware Detection', `Found ${videoDevices.length} camera(s): ${availableCameras.join(', ') || 'unnamed/unlabeled'}`);
          setDiagnostics(prev => ({
            ...prev,
            hardwareInfo: `${videoDevices.length} camera(s) detected. Labels: ${availableCameras.slice(0, 3).join(', ') || 'Available'}`
          }));
        })
        .catch(err => {
          addTelemetryLog('warn', 'Hardware Detection', `Hardware query notification: ${err.message}`);
        });
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      addTelemetryLog('warn', 'Hardware Compatibility', 'navigator.mediaDevices.getUserMedia unavailable in this browser context.');
      setCameraAccess('denied');
      setPreviewEngineStatus({ mode: 'simulator', state: 'fallback', label: '3D Simulator (No Camera API)' });
      setDiagnostics({
        status: 'Simulator Fallback',
        step: 'Camera API unavailable',
        errorCategory: 'Browser Context Restriction',
        errorDetails: 'Camera MediaDevices API is unavailable. Interactive 3D Simulator is active.',
        actionStep: 'Use the interactive 3D Simulator or open on HTTPS in a supported browser.'
      });
      return;
    }

    addTelemetryLog('info', 'Camera Negotiator', 'Auto-diagnosing supported camera constraints & resolution fallbacks...');
    setDiagnostics(prev => ({ ...prev, status: 'Testing Hardware', step: 'Negotiating Camera Stream' }));

    const trackingMode = useEditorStore.getState().settings?.trackingMode || 'image';
    negotiateCameraStream({
      preferFacing: trackingMode === 'face' ? 'user' : 'environment',
      deviceProfile,
      log: (lvl, cat, msg) => addTelemetryLog(lvl, cat, msg),
    })
      .then(async ({ stream, profile }) => {
        const videoTrack = stream.getVideoTracks()[0];
        const trackLabel = videoTrack ? videoTrack.label : profile.label;
        const trackSettings = videoTrack ? JSON.stringify(videoTrack.getSettings()) : '{}';

        addTelemetryLog('info', 'Media Stream Success', `Granted camera stream: ${trackLabel}. Settings: ${trackSettings}`);
        setDiagnostics(prev => ({
          ...prev,
          hardwareInfo: `${profile.deviceCount} camera(s) · ${profile.label} (${profile.width}x${profile.height}${
            profile.facingMode ? `, ${profile.facingMode}` : ''
          })`
        }));

        stream.getTracks().forEach(track => {
          track.stop();
          addTelemetryLog('info', 'Hardware Unlock', `Closed negotiation track to release lock: ${track.label}`);
        });

        setDiagnostics(prev => ({ ...prev, status: 'Publishing Stage', step: 'Compiling scene and generating same-origin route' }));
        addTelemetryLog('info', 'Scene Generation', 'Generating standalone WebAR compiled HTML...');

        try {
          const compiledHtml = generateAFrameScene(useEditorStore.getState());
          addTelemetryLog('info', 'Network Upload', 'POSTing preview html payload to Express backend...');
          
          const response = await fetch('/api/preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ html: compiledHtml })
          });

          if (!response.ok) {
            throw new Error(`Server responded with ${response.status} status`);
          }

          const data = await response.json();
          if (data.url) {
            addTelemetryLog('info', 'Route Ready', `Same-origin preview created successfully: ${data.url}`);
            setPreviewBlobUrl(data.url);
            setPreviewReloadKey(k => k + 1);
            setCameraAccess('granted');
            setShowPermissionGuideModal(false);
            setPreviewEngineStatus({
              mode: 'camera',
              state: 'starting',
              label: trackingMode === 'face' ? 'Starting Face AR…' : 'Starting WebAR…',
            });
            setDiagnostics({ status: 'Success', step: 'Active AR Feed Started' });
          }
        } catch (err: any) {
          addTelemetryLog('warn', 'Scene Generation', `Failed to upload preview: ${err.message}`);
          setCameraAccess('denied');
          setPreviewEngineStatus({ mode: 'simulator', state: 'fallback', label: '3D Simulator (Compile Error)' });
          setDiagnostics({
            status: 'Library/Server Error',
            step: 'Asset compilation & Route registration failed',
            errorCategory: 'Library / Same-Origin Initialization Failure',
            errorDetails: err.message,
            actionStep: 'Check backend server status or continue using the interactive 3D Simulator.'
          });
          useEditorStore.getState().addToast('Preview compilation failed. Switched to 3D Simulator.', 'warning', 'AR Preview');
        }
      })
      .catch((err: any) => {
        let errorCategory = 'Unknown Failure';
        let actionStep = 'Restart browser or refresh the editor session.';
        
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          errorCategory = 'Browser-Level Blocking (Permission Denied)';
          actionStep = 'Click the lock or camera icon in your browser URL bar, toggle camera access to "Allow", then click "Request Camera Permission".';
          addTelemetryLog('warn', 'Security Blocked', 'Camera access blocked by browser-level permission rules.');
        } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError' || !hasVideoDevices) {
          errorCategory = 'Hardware Compatibility (Camera Device Not Found)';
          actionStep = 'No camera sensors were detected on this machine. Plug in an external webcam or use a device with an integrated camera.';
          addTelemetryLog('warn', 'Hardware Missing', 'No videoinput devices found on system.');
        } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
          errorCategory = 'Hardware Conflict (Webcam Locked)';
          actionStep = 'The camera is currently locked or being used by another application (Zoom, Teams) or another browser tab. Please close other apps and retry.';
          addTelemetryLog('warn', 'Hardware Locked', 'Camera track start failed. Hardware resource busy.');
        } else if (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError') {
          errorCategory = 'Constraints Mismatch (Hardware Compatibility)';
          actionStep = 'The camera requested standard constraints that are incompatible with your webcam device.';
          addTelemetryLog('warn', 'Constraints Failed', `Requested video dimensions are out of range: ${err.constraint || ''}`);
        } else {
          addTelemetryLog('warn', 'Initialization Error', `Camera getUserMedia rejected: ${err.message}`);
        }

        setCameraAccess('denied');
        setPreviewEngineStatus({ mode: 'simulator', state: 'fallback', label: '3D Simulator (Fallback)' });
        setDiagnostics({
          status: 'Access Blocked',
          step: 'Hardware acquisition aborted',
          errorCategory,
          errorDetails: err.message || String(err),
          actionStep,
          hardwareInfo: `Query complete.`
        });
      });
  }, [addTelemetryLog, setPreviewEngineStatus]);

  useEffect(() => {
    runCameraDiagnostics(false);
  }, [isPreviewMode, runCameraDiagnostics]);

  // Auto-retry + 3D Simulator watchdog & cross-frame WebAR runtime log bridge
  useEffect(() => {
    if (!isPreviewMode) {
      stopPreviewIframeCamera();
      if (previewWatchdogRef.current) {
        clearTimeout(previewWatchdogRef.current);
        previewWatchdogRef.current = null;
      }
      setSimulatedLockActive(false);
      setFaceTrackingStatus('idle');
      setPreviewEngineStatus({ mode: 'simulator', state: 'idle', label: 'Ready' });
      return;
    }

    const triggerRetryOrFallback = (reason: string) => {
      if (previewWatchdogRef.current) {
        clearTimeout(previewWatchdogRef.current);
        previewWatchdogRef.current = null;
      }
      if (!useEditorStore.getState().isPreviewMode) return;

      const trackingModeNow = useEditorStore.getState().settings?.trackingMode || 'image';
      // In Face AR mode, always keep the live mirrored camera feed active with diagnostics + retry controls
      if (trackingModeNow === 'face' && cameraAccess === 'granted') {
        setPreviewEngineStatus({ mode: 'camera', state: 'lost', label: 'Face Tracker Retry' });
        useEditorStore.getState().appendLogMessage(
          `Face AR stalled on ${deviceProfile.label} (${reason}) — keeping live ${deviceProfile.cameraLabel} active. Use Retry or Retry (CPU).`,
          'warning',
          'Face Tracking'
        );
        return;
      }

      // Before dropping live camera for 3D Simulator (image/surface modes), ask iframe to keep live camera + 3D overlay
      if (cameraAccess === 'granted' && previewIframeRef.current?.contentWindow) {
        try {
          previewIframeRef.current.contentWindow.postMessage(
            { type: 'forceCameraOverlayFallback', message: reason },
            window.location.origin
          );
          previewWatchdogRef.current = setTimeout(() => {
            if (!arReadyRef.current && useEditorStore.getState().isPreviewMode) {
              setPreviewSimulatorOverride(true);
              setPreviewEngineStatus({ mode: 'simulator', state: 'fallback', label: '3D Simulator (Fallback)' });
              useEditorStore.getState().appendLogMessage(
                `WebAR failed after overlay attempt on ${deviceProfile.label} (${reason}) — switched to interactive 3D Simulator.`,
                'error',
                'AR Watchdog'
              );
              useEditorStore.getState().addToast('WebAR could not start — switched to 3D Simulator', 'warning', 'AR Preview');
            }
          }, 1400);
          return;
        } catch {
          // Fall through to retry/simulator
        }
      }

      if (previewRetryCountRef.current < 1) {
        previewRetryCountRef.current += 1;
        setPreviewRetryCount(previewRetryCountRef.current);
        arReadyRef.current = false;
        setPreviewEngineStatus({ mode: 'camera', state: 'retrying', label: 'Retrying WebAR…' });
        useEditorStore.getState().appendLogMessage(
          `WebAR startup stalled (${reason}) — retrying initialization once…`,
          'warning',
          'AR Watchdog'
        );
        setPreviewReloadKey(k => k + 1);
      } else {
        setPreviewSimulatorOverride(true);
        setPreviewEngineStatus({ mode: 'simulator', state: 'fallback', label: '3D Simulator (Fallback)' });
        useEditorStore.getState().appendLogMessage(
          `WebAR failed after retry (${reason}) — switched to interactive 3D Simulator.`,
          'error',
          'AR Watchdog'
        );
        useEditorStore.getState().addToast('WebAR could not start — switched to 3D Simulator', 'warning', 'AR Preview');
      }
    };

    const armParentWatchdog = (timeoutMs: number, reasonLabel: string) => {
      if (previewWatchdogRef.current) {
        clearTimeout(previewWatchdogRef.current);
        previewWatchdogRef.current = null;
      }
      if (cameraAccess === 'granted' && !previewSimulatorOverride && !arReadyRef.current) {
        previewWatchdogRef.current = setTimeout(() => {
          if (!arReadyRef.current && useEditorStore.getState().isPreviewMode) {
            triggerRetryOrFallback(reasonLabel);
          }
        }, timeoutMs);
      }
    };

    const isIgnoredHostNoise = (msg: string) => {
      return /\[vite\]\s*failed to connect to websocket|WebSocket closed without opened|failed to connect to websocket|Multiple instances of Three\.js being imported|\.useLegacyLights has been deprecated|THREE\.Clock: This module has been deprecated/i.test(msg);
    };

    const handlePreviewMessage = (event: MessageEvent) => {
      if (event.origin && event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      const store = useEditorStore.getState();

      if (data.type === 'previewLog') {
        const msg = String(data.message || '');
        if (isIgnoredHostNoise(msg)) return;
        const lvl = data.level === 'error' || data.level === 'warning' || data.level === 'success' ? data.level : 'info';
        store.appendLogMessage(msg, lvl, data.source || 'WebAR Runtime');
      } else if (data.type === 'arStatus') {
        store.setPreviewEngineStatus({
          mode: 'camera',
          state: data.state === 'retrying' || data.stage === 'retrying' ? 'retrying' : 'starting',
          label: String(data.message || 'Starting WebAR…')
        });
        if (data.stage === 'starting' || data.stage === 'retrying') {
          const isFace = (store.settings?.trackingMode || 'image') === 'face';
          const timeoutMs = isFace
            ? (deviceProfile.category === 'mobile' ? 55000 : 45000)
            : 24000;
          armParentWatchdog(timeoutMs, `No arReady heartbeat within ${Math.round(timeoutMs / 1000)}s (${data.stage})`);
        } else if (data.stage === 'compiling') {
          armParentWatchdog(28000, 'Target image compilation timed out after 28s');
        }
        if (data.message) {
          store.appendLogMessage(String(data.message), 'info', 'AR Engine');
        }
      } else if (data.type === 'arReady') {
        arReadyRef.current = true;
        if (previewWatchdogRef.current) {
          clearTimeout(previewWatchdogRef.current);
          previewWatchdogRef.current = null;
        }
        const trackingModeNow = store.settings?.trackingMode || 'image';
        if (trackingModeNow === 'face') {
          setFaceTrackingStatus('searching');
          store.setPreviewEngineStatus({ mode: 'camera', state: 'searching', label: 'Searching Face…' });
          store.appendLogMessage('Face AR Engine Ready — Searching for face in camera view', 'info', 'Face Tracking');
        } else if (trackingModeNow === 'image') {
          store.setPreviewEngineStatus({ mode: 'camera', state: 'searching', label: 'Searching Target…' });
          store.appendLogMessage('Image AR Engine Ready — Point camera at reference image', 'info', 'AR Tracking');
        } else {
          store.setPreviewEngineStatus({ mode: 'camera', state: 'ready', label: 'Live AR Ready' });
          store.appendLogMessage('WebAR Engine Ready — Camera tracking active', 'success', 'AR Engine');
        }
      } else if (data.type === 'faceDetected') {
        setFaceTrackingStatus('detected');
        store.setPreviewEngineStatus({ mode: 'camera', state: 'detected', label: 'Face Detected' });
        store.appendLogMessage('Face detected — Face AR anchors locked', 'success', 'Face Tracking');
      } else if (data.type === 'faceLost') {
        setFaceTrackingStatus('lost');
        store.setPreviewEngineStatus({ mode: 'camera', state: 'lost', label: 'Face Lost' });
        store.appendLogMessage('Face lost — center your face in view', 'warning', 'Face Tracking');
      } else if (data.type === 'simulatedLockChanged') {
        const enabled = Boolean(data.enabled);
        setSimulatedLockActive(enabled);
        const trackingModeNow = store.settings?.trackingMode || 'image';
        if (enabled) {
          setFaceTrackingStatus('simulated');
          store.setPreviewEngineStatus({ mode: 'camera', state: 'simulated', label: 'Simulated Lock' });
          store.appendLogMessage('Objects pinned in camera view (Preview Lock enabled)', 'info', 'Preview Mode');
        } else if (trackingModeNow === 'face') {
          setFaceTrackingStatus('searching');
          store.setPreviewEngineStatus({ mode: 'camera', state: 'searching', label: 'Searching Face…' });
          store.appendLogMessage('Preview Lock disabled — searching for face', 'info', 'Face Tracking');
        } else {
          store.setPreviewEngineStatus({ mode: 'camera', state: 'searching', label: 'Searching Target…' });
          store.appendLogMessage('Preview Lock disabled — returned to live tracking', 'info', 'AR Tracking');
        }
      } else if (data.type === 'cameraStopped') {
        store.appendLogMessage('Live camera feed stopped', 'info', 'Camera Preview');
      } else if (data.type === 'arCameraOverlayFallback') {
        arReadyRef.current = true;
        if (previewWatchdogRef.current) {
          clearTimeout(previewWatchdogRef.current);
          previewWatchdogRef.current = null;
        }
        const reasonMsg = String(data.message || 'Tracking engine unavailable — live camera overlay active');
        store.setPreviewEngineStatus({ mode: 'camera-overlay', state: 'fallback', label: 'Camera + 3D Overlay' });
        store.appendLogMessage(`Kept live ${deviceProfile.cameraLabel} active with 3D overlay (${reasonMsg})`, 'warning', 'Camera Preview');
        store.addToast('Live camera active with 3D scene overlay', 'info', 'AR Preview');
      } else if (data.type === 'faceDebugState') {
        setFaceDebugOverlayEnabled(Boolean(data.enabled));
      } else if (data.type === 'arFaceError') {
        const msg = String(data.message || 'Face tracker error');
        if (previewWatchdogRef.current) {
          clearTimeout(previewWatchdogRef.current);
          previewWatchdogRef.current = null;
        }
        setFaceTrackingStatus('lost');
        store.setPreviewEngineStatus({ mode: 'camera', state: 'lost', label: 'Face Tracker Error' });
        store.appendLogMessage(`Face tracker error on ${data.deviceLabel || deviceProfile.label}: ${msg} — live camera kept active`, 'error', 'Face Tracking');
      } else if (data.type === 'requestSimulatorMode') {
        stopPreviewIframeCamera();
        setSimulatedLockActive(false);
        setPreviewSimulatorOverride(true);
        store.setPreviewEngineStatus({ mode: 'simulator', state: 'ready', label: '3D Simulator' });
      } else if (data.type === 'arError') {
        const msg = String(data.message || 'WebAR initialization failed');
        store.appendLogMessage(msg, 'error', 'AR Engine');
        triggerRetryOrFallback(msg);
      } else if (data.type === 'targetFound') {
        if (data.trackingMode !== 'face') {
          const isSurfaceOrWorld = data.trackingMode === 'surface' || data.trackingMode === 'world';
          store.setPreviewEngineStatus({
            mode: 'camera',
            state: 'detected',
            label: isSurfaceOrWorld ? 'Surface Anchored' : 'Target Detected',
          });
          store.appendLogMessage(
            isSurfaceOrWorld ? 'Surface anchor active in camera view' : 'Target Marker Detected',
            'success',
            'AR Tracking'
          );
        }
      } else if (data.type === 'targetLost') {
        if (data.trackingMode !== 'face') {
          store.setPreviewEngineStatus({ mode: 'camera', state: 'lost', label: 'Target Lost' });
          store.appendLogMessage('Target Marker Lost — point camera at target image', 'warning', 'AR Tracking');
        }
      } else if (data.type === 'surfaceTapped') {
        store.appendLogMessage('Surface Placement Tap Triggered', 'info', 'AR Tracking');
      }
    };

    window.addEventListener('message', handlePreviewMessage);

    // Parent watchdog for live camera iframe initial load + marker compilation
    if (cameraAccess === 'granted' && !previewSimulatorOverride && !arReadyRef.current) {
      armParentWatchdog(28000, 'No WebAR initialization signal within 28s');
    }

    // Scoped host/3D Simulator console & unhandled error forwarding into docked Status Bar logs
    const origWarn = console.warn;
    const origError = console.error;
    let forwarding = false;
    const formatArgs = (args: unknown[]) =>
      args
        .map((arg) => {
          if (typeof arg === 'string') return arg;
          if (arg instanceof Error) return arg.message;
          try {
            return JSON.stringify(arg);
          } catch {
            return String(arg);
          }
        })
        .join(' ')
        .slice(0, 500);

    const scheduleLog = (msg: string, level: 'warning' | 'error') => {
      if (!msg || msg.startsWith('[Telemetry -') || isIgnoredHostNoise(msg)) return;
      queueMicrotask(() => {
        if (!useEditorStore.getState().isPreviewMode) return;
        const src = previewSimulatorOverride || cameraAccess !== 'granted' ? '3D Simulator' : 'Preview Host';
        useEditorStore.getState().appendLogMessage(msg, level, src);
      });
    };

    console.warn = (...args: unknown[]) => {
      origWarn.apply(console, args);
      if (forwarding) return;
      forwarding = true;
      try {
        scheduleLog(formatArgs(args), 'warning');
      } finally {
        forwarding = false;
      }
    };

    console.error = (...args: unknown[]) => {
      origError.apply(console, args);
      if (forwarding) return;
      forwarding = true;
      try {
        scheduleLog(formatArgs(args), 'error');
      } finally {
        forwarding = false;
      }
    };

    const handleHostError = (ev: ErrorEvent) => {
      if (ev.message && !isIgnoredHostNoise(ev.message)) scheduleLog(ev.message, 'error');
    };
    const handleHostRejection = (ev: PromiseRejectionEvent) => {
      const msg = ev.reason instanceof Error ? ev.reason.message : String(ev.reason || 'Unhandled promise rejection');
      if (!isIgnoredHostNoise(msg)) scheduleLog(msg, 'error');
    };
    window.addEventListener('error', handleHostError);
    window.addEventListener('unhandledrejection', handleHostRejection);

    return () => {
      window.removeEventListener('message', handlePreviewMessage);
      window.removeEventListener('error', handleHostError);
      window.removeEventListener('unhandledrejection', handleHostRejection);
      console.warn = origWarn;
      console.error = origError;
      if (previewWatchdogRef.current) {
        clearTimeout(previewWatchdogRef.current);
        previewWatchdogRef.current = null;
      }
    };
  }, [isPreviewMode, cameraAccess, previewSimulatorOverride, previewReloadKey, setPreviewEngineStatus, stopPreviewIframeCamera]);

  // Window event listener for preview & publish requests triggered from toolbar, command palette, or shortcuts
  useEffect(() => {
    const handlePreviewRequest = () => {
      runCameraDiagnostics(true);
    };
    const handlePublishRequest = () => {
      setShowPublishModal(true);
    };
    window.addEventListener('ar-request-camera-preview', handlePreviewRequest);
    window.addEventListener('trigger-open-publish-modal', handlePublishRequest);
    return () => {
      window.removeEventListener('ar-request-camera-preview', handlePreviewRequest);
      window.removeEventListener('trigger-open-publish-modal', handlePublishRequest);
    };
  }, [runCameraDiagnostics]);

  // Automatic Permissions API listener - re-triggers camera as soon as user unblocks in browser bar
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'camera' as PermissionName })
        .then((perm) => {
          setBrowserPermState(perm.state as any);
          perm.onchange = () => {
            setBrowserPermState(perm.state as any);
            addTelemetryLog('info', 'Permission Status Change', `Browser permission changed: ${perm.state}`);
            if (perm.state === 'granted') {
              if (useEditorStore.getState().isPreviewMode) {
                runCameraDiagnostics(true);
              }
            } else if (perm.state === 'denied') {
              setCameraAccess('denied');
            }
          };
        })
        .catch(() => {
          setBrowserPermState('unsupported');
        });
    }
  }, [addTelemetryLog, runCameraDiagnostics]);

  const [bottomHeight, setBottomHeight] = useState(224); // default 224px (h-56)
  const [leftWidth, setLeftWidth] = useState(240); // default 240px
  const [rightWidth, setRightWidth] = useState(288); // default 288px (w-72)
  const [isDraggingBottom, setIsDraggingBottom] = useState(false);
  const [isDraggingLeft, setIsDraggingLeft] = useState(false);
  const [isDraggingRight, setIsDraggingRight] = useState(false);

  // Collapsible panels state for desktop/tablet
  const [isLeftCollapsed, setIsLeftCollapsed] = useState(false);
  const [isRightCollapsed, setIsRightCollapsed] = useState(false);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenPref, setFullscreenPref] = useState<'enabled' | 'disabled' | null>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('ar_editor_fullscreen_user_pref');
      if (saved === 'enabled' || saved === 'disabled') return saved;
    }
    return null;
  });

  // Mobile active drawer state: 'none' | 'hierarchy' | 'inspector'
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'hierarchy' | 'inspector'>('none');
  const [showMobileTools, setShowMobileTools] = useState(false);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else if ((document.documentElement as any).webkitRequestFullscreen) {
        (document.documentElement as any).webkitRequestFullscreen();
      }
      localStorage.setItem('ar_editor_fullscreen_user_pref', 'enabled');
      setFullscreenPref('enabled');
      useEditorStore.getState().addToast('Full Screen enabled (saved)');
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if ((document as any).webkitExitFullscreen) {
        (document as any).webkitExitFullscreen();
      }
      localStorage.setItem('ar_editor_fullscreen_user_pref', 'disabled');
      setFullscreenPref('disabled');
      useEditorStore.getState().addToast('Full Screen disabled (saved)');
    }
  };

  // Comprehensive responsive metrics (detect portrait vs landscape on mobile/tablet)
  const [screenMetrics, setScreenMetrics] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1200,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
    isMobile: false,
    isLandscape: false,
    isPortrait: false,
  });

  useEffect(() => {
    const handleResize = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const isMobile = width < 768 || (width < 960 && height < 550);
      
      const isInputActive = typeof document !== 'undefined' && 
        ['input', 'textarea', 'select'].includes(document.activeElement?.tagName.toLowerCase() || '');

      setScreenMetrics(prev => {
        // Prefer physical screen orientation API over window inner dimensions (which collapse when soft keyboard opens)
        let isLandscape = prev.isLandscape;
        if (typeof screen !== 'undefined' && (screen as any).orientation && (screen as any).orientation.type) {
          isLandscape = (screen as any).orientation.type.includes('landscape');
        } else if (typeof window !== 'undefined' && typeof window.orientation !== 'undefined') {
          isLandscape = Math.abs(Number(window.orientation)) === 90;
        } else if (!isInputActive) {
          isLandscape = width > height && (width < 1024 || height < 600);
        }

        const isPortrait = !isLandscape && isMobile;
        return { width, height, isMobile, isLandscape, isPortrait };
      });
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  const { isMobile, isLandscape, isPortrait } = screenMetrics;

  // Mobile bottom dock drag-to-scroll support & scroll state
  const bottomNavRef = useRef<HTMLElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const isDraggingNav = useRef(false);
  const startXNav = useRef(0);
  const startScrollLeftNav = useRef(0);

  const checkNavScroll = useCallback(() => {
    const el = bottomNavRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 6);
  }, []);

  useEffect(() => {
    const el = bottomNavRef.current;
    if (!el) return;
    checkNavScroll();
    el.addEventListener('scroll', checkNavScroll, { passive: true });
    window.addEventListener('resize', checkNavScroll);
    const timer = setTimeout(checkNavScroll, 150);
    return () => {
      clearTimeout(timer);
      el.removeEventListener('scroll', checkNavScroll);
      window.removeEventListener('resize', checkNavScroll);
    };
  }, [checkNavScroll, isMobile, isPreviewMode]);

  const scrollNav = (direction: 'left' | 'right') => {
    const el = bottomNavRef.current;
    if (!el) return;
    const scrollAmount = direction === 'left' ? -220 : 220;
    el.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    setTimeout(checkNavScroll, 300);
  };

  const handleNavPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    // If it's a touch event, allow native browser touch pan-x scrolling
    if (e.pointerType === 'touch') return;
    const el = bottomNavRef.current;
    if (!el) return;
    isDraggingNav.current = true;
    startXNav.current = e.clientX;
    startScrollLeftNav.current = el.scrollLeft;
  };

  const handleNavPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!isDraggingNav.current || e.pointerType === 'touch') return;
    const el = bottomNavRef.current;
    if (!el) return;
    const deltaX = e.clientX - startXNav.current;
    if (Math.abs(deltaX) > 4) {
      el.scrollLeft = startScrollLeftNav.current - deltaX;
      checkNavScroll();
    }
  };

  const handleNavPointerUp = () => {
    isDraggingNav.current = false;
  };

  // Ensure that full screen mode selection is strictly preserved across device orientation changes
  useEffect(() => {
    const syncFullscreenState = () => {
      const currentPref = localStorage.getItem('ar_editor_fullscreen_user_pref');
      
      // If user explicitly enabled full screen mode, preserve full screen state on orientation change
      if (currentPref === 'enabled') {
        if (!document.fullscreenElement) {
          if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(() => {});
          } else if ((document.documentElement as any).webkitRequestFullscreen) {
            (document.documentElement as any).webkitRequestFullscreen();
          }
        }
      }
    };

    window.addEventListener('orientationchange', syncFullscreenState);
    return () => {
      window.removeEventListener('orientationchange', syncFullscreenState);
    };
  }, [fullscreenPref]);

  // Touch gesture listener to restore full screen on touch if browser blocked initial request when pref is 'enabled'
  useEffect(() => {
    const handleTouchRestore = () => {
      const pref = localStorage.getItem('ar_editor_fullscreen_user_pref');
      if (pref === 'enabled' && !document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else if ((document.documentElement as any).webkitRequestFullscreen) {
          (document.documentElement as any).webkitRequestFullscreen();
        }
      }
    };

    window.addEventListener('touchstart', handleTouchRestore, { passive: true });
    window.addEventListener('click', handleTouchRestore, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchRestore);
      window.removeEventListener('click', handleTouchRestore);
    };
  }, [fullscreenPref]);

  // Global Keyboard Shortcuts for Snap-to-Grid and Advertising Alignment
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      if (e.key === 'g' || e.key === 'G') {
        if (e.shiftKey) {
          e.preventDefault();
          useEditorStore.getState().snapSelectedToGrid();
        } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          const current = useEditorStore.getState().gridSnapEnabled;
          useEditorStore.getState().setGridSnapEnabled(!current);
          useEditorStore.getState().setRotationSnapEnabled(!current);
          useEditorStore.getState().addToast(!current ? 'Snap to Grid: ON' : 'Snap to Grid: OFF');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const startResizeBottom = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingBottom(true);
  };

  const startResizeLeft = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingLeft(true);
  };

  const startResizeRight = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingRight(true);
  };

  useEffect(() => {
    if (!isDraggingBottom && !isDraggingLeft && !isDraggingRight) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingBottom) {
        const newHeight = window.innerHeight - e.clientY;
        if (newHeight > 100 && newHeight < window.innerHeight - 200) {
          setBottomHeight(newHeight);
        }
      } else if (isDraggingLeft) {
        const newWidth = e.clientX;
        if (newWidth > 180 && newWidth < 500) {
          setLeftWidth(newWidth);
        }
      } else if (isDraggingRight) {
        const newWidth = window.innerWidth - e.clientX;
        if (newWidth > 240 && newWidth < 600) {
          setRightWidth(newWidth);
        }
      }
    };

    const handleMouseUp = () => {
      setIsDraggingBottom(false);
      setIsDraggingLeft(false);
      setIsDraggingRight(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingBottom, isDraggingLeft, isDraggingRight]);

  // Global Keyboard Shortcuts for Undo/Redo and Tools
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isPreviewMode) return;

      const activeElement = document.activeElement;
      if (activeElement) {
        const tagName = activeElement.tagName.toLowerCase();
        if (
          tagName === 'input' || 
          tagName === 'textarea' || 
          tagName === 'select' || 
          activeElement.hasAttribute('contenteditable')
        ) {
          return;
        }
      }

      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const isCmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      if (isCmdOrCtrl && !e.altKey) {
        if (e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) {
            useEditorStore.getState().redo();
          } else {
            useEditorStore.getState().undo();
          }
        } else if (e.key.toLowerCase() === 'y') {
          e.preventDefault();
          useEditorStore.getState().redo();
        } else if (e.key.toLowerCase() === 'c') {
          const state = useEditorStore.getState();
          if (state.selectedObjectId) {
            e.preventDefault();
            state.copyObject(state.selectedObjectId);
          }
        } else if (e.key.toLowerCase() === 'v') {
          e.preventDefault();
          useEditorStore.getState().pasteObject();
        } else if (e.key.toLowerCase() === 'd') {
          const state = useEditorStore.getState();
          if (state.selectedObjectId || state.selectedObjectIds.length > 0) {
            e.preventDefault();
            state.duplicateSelection();
          }
        } else if (e.key.toLowerCase() === 'k') {
          e.preventDefault();
          const state = useEditorStore.getState();
          state.setIsCommandPaletteOpen(!state.isCommandPaletteOpen);
        } else if (e.key.toLowerCase() === 'g') {
          e.preventDefault();
          const state = useEditorStore.getState();
          if (e.shiftKey) {
            state.ungroupSelection();
          } else {
            state.groupSelection();
          }
        }
      } else if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key.toLowerCase() === 'm') {
          e.preventDefault();
          useEditorStore.getState().optimizeAllSceneMeshesForMobile();
        }
      } else if (!e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === '?' || (e.shiftKey && e.key === '/')) {
          e.preventDefault();
          useEditorStore.getState().setIsShortcutsModalOpen(true);
          return;
        }
        const lowerKey = e.key.toLowerCase();
        if (lowerKey === 'w' || lowerKey === 't') {
          e.preventDefault();
          useEditorStore.getState().setTransformMode('translate');
        } else if (lowerKey === 'e') {
          e.preventDefault();
          useEditorStore.getState().setTransformMode('rotate');
        } else if (lowerKey === 'r' || lowerKey === 's') {
          e.preventDefault();
          useEditorStore.getState().setTransformMode('scale');
        } else if (lowerKey === 'i') {
          e.preventDefault();
          const state = useEditorStore.getState();
          state.toggleIsolateSelected();
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          const state = useEditorStore.getState();
          if (state.selectedFaceOverlay) {
            e.preventDefault();
            state.clearFaceOverlay(state.selectedFaceOverlay);
          } else if (state.selectedObjectId) {
            const obj = state.objects[state.selectedObjectId];
            if (obj && obj.type !== 'imageTarget') {
              e.preventDefault();
              state.removeObject(state.selectedObjectId);
            }
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          const state = useEditorStore.getState();
          if (state.isCommandPaletteOpen) {
            state.setIsCommandPaletteOpen(false);
          } else if (state.isolatedObjectIds.length > 0) {
            state.clearIsolation();
          } else if (state.selectedFaceOverlay) {
            state.selectFaceOverlay(null);
          } else {
            state.selectObject(null);
            setMobileDrawer('none');
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPreviewMode]);

  const [showAnimationController, setShowAnimationController] = useState(false);
  const toasts = useEditorStore(state => state.toasts);
  const removeToast = useEditorStore(state => state.removeToast);

  // Auto-save mechanism
  useEffect(() => {
    const handleAutoSave = () => {
      try {
        const state = useEditorStore.getState();
        if (state.hasUnsavedChanges) {
          state.saveCurrentProject();
          state.addToast('Scene auto-saved successfully');
        }
      } catch (error) {
        console.error('Auto-save failed:', error);
      }
    };

    const interval = setInterval(handleAutoSave, 30000);
    return () => clearInterval(interval);
  }, []);

  const totalObjectCount = Object.keys(objects).length;
  const selectedObject = selectedObjectId ? objects[selectedObjectId] : null;

  return (
    <div className={`flex flex-col h-screen font-sans overflow-hidden transition-colors duration-200 ${t.bgMain} ${t.textMain}`}>
      <Toolbar />
      <AssetBrowser />
      <CommandPaletteModal />

      <div className="flex flex-1 overflow-hidden relative">
        <div className={`flex-1 flex flex-col overflow-hidden transition-colors duration-200 ${t.isLight ? 'bg-[#F9F9FB]' : 'bg-[#111111]'}`}>
          {/* Top segment: Hierarchy Panel and Viewport (3D Editor) side-by-side */}
          <div className="flex-1 flex overflow-hidden relative">
            
            {/* Desktop Collapsible Hierarchy Panel */}
            {!isMobile && (
              <AnimatePresence mode="wait">
                {!isPreviewMode && !isLeftCollapsed && (
                  <motion.div
                    key="hierarchy-panel"
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: leftWidth }}
                    exit={{ opacity: 0, width: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="flex h-full shrink-0 overflow-hidden"
                  >
                    <HierarchyPanel width={leftWidth} onClose={() => setIsLeftCollapsed(true)} />
                    <div 
                      onMouseDown={startResizeLeft}
                      className={`w-1.5 cursor-col-resize transition-all shrink-0 z-40 relative group ${t.isLight ? 'bg-gray-200 hover:bg-blue-500' : 'bg-[#222] hover:bg-blue-500'}`}
                      title="Drag to resize / Click to collapse hierarchy"
                    >
                      <div className="absolute inset-y-0 -left-1.5 -right-1.5 cursor-col-resize"></div>
                      <button
                        onClick={() => setIsLeftCollapsed(true)}
                        className="absolute top-1/2 -translate-y-1/2 -right-2.5 z-50 w-5 h-6 bg-[#1C1C20] border border-[#333] hover:border-blue-500 text-gray-400 hover:text-white rounded flex items-center justify-center shadow-lg transition-all opacity-0 group-hover:opacity-100"
                        title="Collapse Hierarchy Panel"
                      >
                        <ChevronLeft size={12} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            )}

            {/* Desktop Left Edge Uncollapse Button (When Left Panel is Collapsed) */}
            {!isMobile && !isPreviewMode && isLeftCollapsed && (
              <button
                onClick={() => setIsLeftCollapsed(false)}
                className="absolute left-2 top-3 z-40 px-2.5 py-1.5 rounded-lg bg-[#141417]/90 hover:bg-[#1f1f24] border border-[#333] hover:border-blue-500/50 text-gray-300 hover:text-white text-xs font-bold flex items-center gap-1.5 shadow-xl backdrop-blur-md transition-all cursor-pointer group"
                title="Expand Scene Hierarchy Panel"
              >
                <Layers size={13} className="text-blue-400 group-hover:scale-110 transition-transform" />
                <span>Scene</span>
                <ChevronRight size={12} className="text-gray-500 group-hover:text-blue-400" />
              </button>
            )}

            {/* Redesigned Mobile Top Bar & Multi-Select Action Island */}
            {isMobile && !isPreviewMode && (
              <>
                <div 
                  className="absolute top-2 inset-x-2 z-40 flex items-center gap-1.5 overflow-x-auto overflow-y-hidden scrollbar-none touch-pan-x pointer-events-auto select-none p-1.5 bg-[#101014]/92 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-xl shadow-black/50"
                  style={{
                    WebkitOverflowScrolling: 'touch',
                    scrollbarWidth: 'none',
                    msOverflowStyle: 'none'
                  }}
                  onWheel={(e) => {
                    if (e.currentTarget && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                      e.currentTarget.scrollLeft += e.deltaY;
                    }
                  }}
                >


                  {/* Integrated View Mode Toggle Pill (Editor / Preview) - Ergonomic position in Mobile Nav without overlapping */}
                  <div className="flex items-center bg-[#1B1B22] p-0.5 rounded-xl border border-white/10 shrink-0 shadow-inner">
                    <button
                      id="mobile-top-editor-btn"
                      onClick={() => setPreviewMode(false)}
                      className={cn(
                        "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer select-none active:scale-95 shrink-0",
                        !isPreviewMode 
                          ? "bg-blue-600 text-white shadow-md shadow-blue-500/30 font-extrabold" 
                          : "text-gray-400 hover:text-white"
                      )}
                      title="Editor Mode"
                    >
                      <Box size={12} />
                      <span>Editor</span>
                    </button>
                    <button
                      id="mobile-top-preview-btn"
                      onClick={() => {
                        setPreviewMode(true);
                        runCameraDiagnostics(true);
                      }}
                      className={cn(
                        "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer select-none active:scale-95 shrink-0",
                        isPreviewMode 
                          ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/30 font-extrabold ring-1 ring-emerald-400/40" 
                          : "text-gray-400 hover:text-white"
                      )}
                      title="Preview Mode"
                    >
                      <Camera size={12} />
                      <span>Preview</span>
                    </button>
                  </div>

                    <>
                      <div className="h-5 w-px bg-white/10 shrink-0 mx-0.5" />

                      {/* Scene Hierarchy Trigger */}
                      <button
                        onClick={() => setMobileDrawer(d => d === 'hierarchy' ? 'none' : 'hierarchy')}
                        className={cn(
                          "h-8.5 px-2.5 rounded-xl border backdrop-blur-xl flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer select-none active:scale-95 shrink-0",
                          mobileDrawer === 'hierarchy'
                            ? "bg-blue-600 text-white border-blue-400 shadow-blue-500/30"
                            : "bg-white/5 text-gray-200 hover:text-white border-white/10 hover:border-blue-500/40"
                        )}
                        title="Scene Objects & Hierarchy"
                      >
                        <Layers size={13} className={mobileDrawer === 'hierarchy' ? "text-white" : "text-blue-400"} />
                        <span>Scene</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/15 font-mono font-bold">
                          {totalObjectCount}
                        </span>
                      </button>

                      {/* Active Scene Pill with Add Scene shortcut */}
                      <button
                        onClick={() => openCreateSceneModal()}
                        className="h-8.5 px-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white flex items-center gap-1.5 text-xs font-semibold cursor-pointer active:scale-95 transition-all shrink-0 max-w-[140px]"
                        title={`Current Scene: "${activeSceneName}". Tap to add or manage scenes.`}
                      >
                        <Film size={12} className="text-purple-400 shrink-0" />
                        <span className="truncate">{activeSceneName}</span>
                        <Plus size={11} className="text-gray-400 shrink-0 stroke-[3]" />
                      </button>

                      {/* Animation Controller Toggle */}
                      <button
                        onClick={() => setShowAnimationController(v => !v)}
                        className={cn(
                          "h-8.5 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer select-none active:scale-95 shrink-0",
                          showAnimationController
                            ? "bg-cyan-600 text-white border-cyan-400 shadow-cyan-500/30"
                            : "bg-white/5 text-gray-200 hover:text-white border-white/10 hover:border-cyan-500/40"
                        )}
                        title="Toggle Keyframe Animation Controller Panel"
                      >
                        <Film size={12} className={showAnimationController ? "text-white" : "text-cyan-400"} />
                        <span>Anim</span>
                      </button>

                      {/* Object Properties Inspector */}
                      <button
                        onClick={() => setMobileDrawer(d => d === 'inspector' ? 'none' : 'inspector')}
                        className={cn(
                          "h-8.5 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer select-none active:scale-95 shrink-0 max-w-[140px]",
                          mobileDrawer === 'inspector'
                            ? "bg-blue-600 text-white border-blue-400 shadow-blue-500/30"
                            : "bg-white/5 text-gray-200 hover:text-white border-white/10 hover:border-blue-500/40"
                        )}
                        title="Toggle Object Properties Inspector"
                      >
                        <Sliders size={12} className={mobileDrawer === 'inspector' ? "text-white" : "text-blue-400"} />
                        <span className="truncate">
                          {selectedObject ? selectedObject.name : 'Properties'}
                        </span>
                      </button>
                    </>
                </div>

                {/* Floating Multi-Selection Action Island (Visible when 2+ objects selected, scrollable) */}
                {selectedObjectIds.length >= 2 && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 20 }}
                    className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 bg-[#17171C]/95 border border-[#33333C] backdrop-blur-xl shadow-2xl rounded-2xl p-1.5 flex items-center justify-start gap-1.5 max-w-[96vw] overflow-x-auto overflow-y-hidden scrollbar-none touch-pan-x select-none"
                    style={{
                      WebkitOverflowScrolling: 'touch',
                      scrollbarWidth: 'none',
                      msOverflowStyle: 'none'
                    }}
                    onWheel={(e) => {
                      if (e.currentTarget && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                        e.currentTarget.scrollLeft += e.deltaY;
                      }
                    }}
                  >
                    <div className="flex items-center gap-1 px-2 py-1 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-xl text-xs font-bold shrink-0">
                      <CheckSquare size={13} />
                      <span>{selectedObjectIds.length}</span>
                    </div>

                    {/* Integrated Alignment Controls */}
                    <AlignmentToolbar compact showTitle={false} className="border-0 bg-transparent p-0 shadow-none shrink-0" />

                    <div className="h-4 w-px bg-white/10 mx-0.5 shrink-0" />

                    <button
                      onClick={() => groupSelection()}
                      className="px-2 py-1 rounded-xl bg-white/5 hover:bg-white/10 text-gray-200 hover:text-white text-xs font-semibold flex items-center gap-1 border border-white/10 cursor-pointer active:scale-95 transition-all shrink-0"
                      title="Group Selected Objects"
                    >
                      <FolderPlus size={13} className="text-amber-400" />
                      <span>Group</span>
                    </button>
                    <button
                      onClick={() => duplicateSelection()}
                      className="px-2 py-1 rounded-xl bg-white/5 hover:bg-white/10 text-gray-200 hover:text-white text-xs font-semibold flex items-center gap-1 border border-white/10 cursor-pointer active:scale-95 transition-all shrink-0"
                      title="Duplicate Selected Objects"
                    >
                      <Copy size={13} className="text-cyan-400" />
                      <span>Clone</span>
                    </button>
                    <button
                      onClick={() => deleteSelection()}
                      className="px-2 py-1 rounded-xl bg-red-600/15 hover:bg-red-600/25 text-red-400 hover:text-red-300 text-xs font-semibold flex items-center gap-1 border border-red-500/30 cursor-pointer active:scale-95 transition-all shrink-0"
                      title="Delete Selected Objects"
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </button>
                    <button
                      onClick={() => selectObject(null)}
                      className="p-1 rounded-xl text-gray-400 hover:text-white cursor-pointer active:scale-95 shrink-0"
                      title="Clear Selection"
                    >
                      <X size={14} />
                    </button>
                  </motion.div>
                )}
              </>
            )}

            {/* Main 3D Viewport */}
            <div className="flex-1 relative overflow-hidden">
              {!isPreviewMode && (
                <div 
                  className="absolute inset-0 opacity-10 pointer-events-none" 
                  style={{ backgroundImage: 'radial-gradient(#666 1px, transparent 1px)', backgroundSize: '20px 20px' }}
                ></div>
              )}

              {/* Non-Blocking Preview Simulator Bar (shown only during Preview Mode) */}
              {isPreviewMode && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 px-2 py-1 rounded-xl bg-zinc-950/92 border border-white/12 shadow-xl pointer-events-auto text-[11px] font-medium text-zinc-200 max-w-[95vw]">
                  <span className={`px-2 py-0.5 rounded-md border whitespace-nowrap ${
                    cameraAccess === 'granted' && !previewSimulatorOverride
                      ? (previewEngineStatus.mode === 'camera-overlay'
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/25'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25')
                      : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25'
                  }`}>
                    {cameraAccess === 'granted' && !previewSimulatorOverride
                      ? (previewEngineStatus.mode === 'camera-overlay'
                          ? 'Camera + 3D Overlay'
                          : previewRetryCount > 0 ? 'Live Camera (Retry)' : 'Live Camera')
                      : '3D Simulator'}
                  </span>
                  {cameraAccess !== 'granted' ? (
                    <button
                      onClick={() => runCameraDiagnostics(true)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white cursor-pointer transition-colors whitespace-nowrap"
                      title="Switch to live webcam AR preview"
                    >
                      <Camera size={12} />
                      <span>{cameraAccess === 'checking' ? 'Checking…' : 'Enable Camera'}</span>
                    </button>
                  ) : previewSimulatorOverride ? (
                    <button
                      onClick={() => {
                        setPreviewSimulatorOverride(false);
                        runCameraDiagnostics(true);
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/30 text-emerald-300 cursor-pointer transition-colors whitespace-nowrap"
                      title="Retry Live WebAR Camera Engine"
                    >
                      <RefreshCw size={11} />
                      <span>Retry Live AR</span>
                    </button>
                  ) : (
                    <>
                      {activeTrackingMode === 'face' && (
                        <span
                          className={`flex items-center gap-1 px-2 py-0.5 rounded-md border whitespace-nowrap ${
                            faceTrackingStatus === 'detected'
                              ? 'bg-emerald-500/18 text-emerald-300 border-emerald-500/35'
                              : faceTrackingStatus === 'lost'
                                ? 'bg-amber-500/18 text-amber-300 border-amber-500/35'
                                : faceTrackingStatus === 'simulated'
                                  ? 'bg-indigo-500/18 text-indigo-300 border-indigo-500/35'
                                  : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                          }`}
                          title="Live Face AR detection status"
                        >
                          {faceTrackingStatus === 'detected' ? (
                            <CheckCircle2 size={11} />
                          ) : faceTrackingStatus === 'lost' ? (
                            <AlertTriangle size={11} />
                          ) : (
                            <Smile size={11} />
                          )}
                          <span>
                            {faceTrackingStatus === 'detected'
                              ? 'Face Detected'
                              : faceTrackingStatus === 'lost'
                                ? 'Face Lost'
                                : faceTrackingStatus === 'simulated'
                                  ? 'Objects Pinned'
                                  : 'Searching Face…'}
                          </span>
                        </span>
                      )}

                      {activeTrackingMode === 'face' && (
                        <>
                          <button
                            onClick={() => {
                              const next = !faceDebugOverlayEnabled;
                              setFaceDebugOverlayEnabled(next);
                              try {
                                previewIframeRef.current?.contentWindow?.postMessage(
                                  { type: 'toggleFaceDebug', enabled: next },
                                  window.location.origin
                                );
                              } catch {}
                            }}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer transition-colors whitespace-nowrap ${
                              faceDebugOverlayEnabled
                                ? 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200 hover:bg-cyan-500/30'
                                : 'bg-white/[0.06] border-white/10 text-zinc-200 hover:bg-white/[0.12]'
                            }`}
                            title="Show or hide live 478-point face feature debug overlay"
                          >
                            <span>{faceDebugOverlayEnabled ? 'Debug Mesh: ON' : 'Debug Mesh'}</span>
                          </button>
                          <button
                            onClick={() => {
                              try {
                                previewIframeRef.current?.contentWindow?.postMessage(
                                  { type: 'retryFaceTracker', forceDelegate: 'CPU' },
                                  window.location.origin
                                );
                                useEditorStore.getState().appendLogMessage(
                                  `Retrying Face AR in CPU compatibility mode on ${deviceProfile.label}…`,
                                  'info',
                                  'Face Tracking'
                                );
                              } catch {}
                            }}
                            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 cursor-pointer transition-colors whitespace-nowrap"
                            title="Restart MediaPipe face tracker using CPU compatibility mode"
                          >
                            <span>CPU Retry</span>
                          </button>
                        </>
                      )}

                      {(activeTrackingMode === 'face' || activeTrackingMode === 'image') && (
                        <button
                          onClick={() => {
                            const next = !simulatedLockActive;
                            setSimulatedLockActive(next);
                            try {
                              previewIframeRef.current?.contentWindow?.postMessage(
                                { type: 'setSimulatedTargetLock', enabled: next },
                                window.location.origin
                              );
                            } catch {}
                          }}
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer transition-colors whitespace-nowrap ${
                            simulatedLockActive
                              ? 'bg-indigo-500/25 border-indigo-400/45 text-indigo-200 hover:bg-indigo-500/35'
                              : 'bg-white/[0.06] border-white/10 text-zinc-200 hover:bg-white/[0.12]'
                          }`}
                          title="Pin augmented objects in front of camera even without a physical face or target marker"
                        >
                          {simulatedLockActive ? <EyeOff size={11} /> : <Eye size={11} />}
                          <span>{simulatedLockActive ? 'Unpin Objects' : 'Show Objects'}</span>
                        </button>
                      )}

                      <button
                        onClick={() => {
                          try {
                            previewIframeRef.current?.contentWindow?.postMessage(
                              { type: 'recenterPreviewObjects' },
                              window.location.origin
                            );
                            useEditorStore.getState().appendLogMessage('Recentered augmented objects in camera view', 'info', 'Preview Mode');
                          } catch {}
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 cursor-pointer transition-colors whitespace-nowrap"
                        title="Recenter augmented objects in front of camera"
                      >
                        <RotateCw size={11} />
                        <span>Recenter</span>
                      </button>

                      <button
                        onClick={() => runCameraDiagnostics(true)}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 cursor-pointer transition-colors whitespace-nowrap"
                        title="Restart live camera preview"
                      >
                        <RefreshCw size={11} />
                        <span>Restart</span>
                      </button>
                      <button
                        onClick={() => {
                          stopPreviewIframeCamera();
                          setSimulatedLockActive(false);
                          setFaceTrackingStatus('idle');
                          setPreviewSimulatorOverride(true);
                          setPreviewEngineStatus({ mode: 'simulator', state: 'ready', label: '3D Simulator' });
                          useEditorStore.getState().appendLogMessage('Switched manually to interactive 3D Simulator', 'info', 'Preview Mode');
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/30 border border-indigo-500/25 text-indigo-300 cursor-pointer transition-colors whitespace-nowrap"
                        title="Switch to interactive 3D Simulator"
                      >
                        <Box size={11} />
                        <span>3D Simulator</span>
                      </button>
                    </>
                  )}
                  {cameraAccess === 'denied' && (
                    <button
                      onClick={() => setShowPermissionGuideModal(true)}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg text-amber-300 hover:bg-amber-500/15 cursor-pointer transition-colors whitespace-nowrap"
                      title="Camera permission guide"
                    >
                      <Lock size={11} />
                      <span>Guide</span>
                    </button>
                  )}
                </div>
              )}

              {isPreviewMode && cameraAccess === 'granted' && !previewSimulatorOverride ? (
                <div className="absolute inset-0 z-10 w-full h-full bg-black select-none pointer-events-auto">
                  <iframe
                    ref={previewIframeRef}
                    key={`${previewBlobUrl || 'none'}-${previewReloadKey}`}
                    src={previewBlobUrl || undefined}
                    className="w-full h-full border-none"
                    title="Real-Time AR Viewport"
                    allow="camera; microphone; accelerometer; gyroscope; magnetometer; xr-spatial-tracking; xr; display-capture"
                  />
                </div>
              ) : isPreviewMode && cameraAccess === 'checking' && !previewSimulatorOverride ? (
                <div className="absolute inset-0 z-10 w-full h-full bg-[#09090d] flex flex-col items-center justify-center gap-3 text-center px-6">
                  <div className="w-10 h-10 rounded-full border-2 border-emerald-500/30 border-t-emerald-400 animate-spin" />
                  <p className="text-xs font-semibold text-zinc-200">Checking camera & preparing WebAR preview…</p>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewSimulatorOverride(true);
                      setPreviewEngineStatus({ mode: 'simulator', state: 'ready', label: '3D Simulator' });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-[11px] font-medium text-zinc-200 cursor-pointer transition-colors"
                  >
                    Open 3D Simulator Now
                  </button>
                </div>
              ) : (
                <div className="absolute inset-0 z-10 w-full h-full">
                  <Viewport />
                </div>
              )}

              {/* Floating Animation Controller Overlay */}
              {!isPreviewMode && showAnimationController && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-xl w-[94%] sm:w-full pointer-events-auto shadow-2xl">
                  <AnimationControllerPanel onClose={() => setShowAnimationController(false)} />
                </div>
              )}

              {/* Bottom Collapsible Asset Dock */}
              {!isPreviewMode && (
                <CasualAssetDrawer />
              )}
            </div>

            {/* Desktop Right Edge Uncollapse Button (When Right Panel is Collapsed) */}
            {!isMobile && !isPreviewMode && isRightCollapsed && (
              <button
                onClick={() => setIsRightCollapsed(false)}
                className="absolute right-2 top-3 z-40 px-2.5 py-1.5 rounded-lg bg-[#141417]/90 hover:bg-[#1f1f24] border border-[#333] hover:border-indigo-500/50 text-gray-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 shadow-xl transition-all cursor-pointer group"
                title="Expand Properties Inspector Panel"
              >
                <ChevronLeft size={12} className="text-gray-500 group-hover:text-indigo-400" />
                <Sliders size={13} className="text-indigo-400" />
                <span>Properties</span>
              </button>
            )}

            {/* Desktop Collapsible Inspector Panel */}
            {!isMobile && (
              <AnimatePresence mode="wait">
                {!isPreviewMode && !isRightCollapsed && (
                  <motion.div
                    key="inspector-panel"
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: rightWidth }}
                    exit={{ opacity: 0, width: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="flex h-full shrink-0 relative z-[45] overflow-visible"
                  >
                    <div 
                      onMouseDown={startResizeRight}
                      className={`w-1.5 cursor-col-resize transition-all shrink-0 z-40 relative group ${t.isLight ? 'bg-gray-200 hover:bg-blue-500' : 'bg-[#222] hover:bg-blue-500'}`}
                      title="Drag to resize / Click to collapse inspector"
                    >
                      <div className="absolute inset-y-0 -left-1.5 -right-1.5 cursor-col-resize"></div>
                      <button
                        onClick={() => setIsRightCollapsed(true)}
                        className="absolute top-1/2 -translate-y-1/2 -left-2.5 z-50 w-5 h-6 bg-[#1C1C20] border border-[#333] hover:border-blue-500 text-gray-400 hover:text-white rounded flex items-center justify-center shadow-lg transition-all opacity-0 group-hover:opacity-100"
                        title="Collapse Inspector Panel"
                      >
                        <ChevronRight size={12} />
                      </button>
                    </div>
                    <InspectorPanel width={rightWidth} onClose={() => setIsRightCollapsed(true)} />
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </div>

          {/* Bottom segment: ScriptEditorPanel */}
          <AnimatePresence>
            {!isPreviewMode && editingScriptObjectId && (
              <motion.div
                key="script-editor-panel"
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 40 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="flex flex-col shrink-0 overflow-hidden"
              >
                <div 
                  onMouseDown={startResizeBottom}
                  className={`h-1 cursor-row-resize transition-all shrink-0 z-40 relative group ${t.isLight ? 'bg-gray-200 hover:bg-blue-500' : 'bg-[#222] hover:bg-blue-500'}`}
                  title="Drag to resize script panel"
                >
                  <div className="absolute inset-x-0 -top-1 -bottom-1 cursor-row-resize"></div>
                  <div className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 top-1/2 flex gap-1 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="w-1.5 h-1 rounded-full bg-blue-400"></div>
                    <div className="w-1.5 h-1 rounded-full bg-blue-400"></div>
                  </div>
                </div>
                <div style={{ height: `${bottomHeight}px` }} className="shrink-0 flex flex-col overflow-hidden">
                  <ScriptEditorPanel />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Mobile Thumb-Zone Bottom Bar (5 clean slots) + Floating Quick Transform Pill */}
      {isMobile && !isPreviewMode && (
        <div className="relative w-full shrink-0 z-40 select-none">
          {/* Toggleable Floating Quick Tools Strip */}
          <AnimatePresence>
            {showMobileTools && (
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  "absolute bottom-full left-2 right-2 mb-2 p-1.5 rounded-2xl border backdrop-blur-xl shadow-2xl flex items-center justify-between gap-1 overflow-x-auto no-scrollbar",
                  t.isLight
                    ? "bg-white/95 border-zinc-200 text-zinc-800"
                    : "bg-[#141418]/95 border-white/[0.12] text-zinc-100"
                )}
              >
                <button
                  type="button"
                  onClick={() => setTransformMode('translate')}
                  className={cn(
                    "min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex flex-col items-center justify-center text-[10px] font-medium transition-colors cursor-pointer shrink-0",
                    transformMode === 'translate'
                      ? "bg-blue-600/20 text-blue-500 border border-blue-500/40"
                      : t.isLight ? "text-zinc-600 hover:bg-zinc-100" : "text-zinc-400 hover:bg-white/[0.06]"
                  )}
                >
                  <Move size={16} />
                  <span className="mt-0.5">Move</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTransformMode('rotate')}
                  className={cn(
                    "min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex flex-col items-center justify-center text-[10px] font-medium transition-colors cursor-pointer shrink-0",
                    transformMode === 'rotate'
                      ? "bg-emerald-600/20 text-emerald-500 border border-emerald-500/40"
                      : t.isLight ? "text-zinc-600 hover:bg-zinc-100" : "text-zinc-400 hover:bg-white/[0.06]"
                  )}
                >
                  <RotateCw size={16} />
                  <span className="mt-0.5">Rotate</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTransformMode('scale')}
                  className={cn(
                    "min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex flex-col items-center justify-center text-[10px] font-medium transition-colors cursor-pointer shrink-0",
                    transformMode === 'scale'
                      ? "bg-purple-600/20 text-purple-500 border border-purple-500/40"
                      : t.isLight ? "text-zinc-600 hover:bg-zinc-100" : "text-zinc-400 hover:bg-white/[0.06]"
                  )}
                >
                  <Maximize2 size={16} />
                  <span className="mt-0.5">Scale</span>
                </button>
                <div className="shrink-0 flex items-center">
                  <SnapToGridMenu direction="up" compact={true} align="center" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    toggleMultiSelectMode();
                    useEditorStore.getState().addToast(
                      !isMultiSelectMode ? 'Multi-select ON: Tap objects to select' : 'Multi-select OFF'
                    );
                  }}
                  className={cn(
                    "min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex flex-col items-center justify-center text-[10px] font-medium transition-colors cursor-pointer shrink-0 relative",
                    isMultiSelectMode
                      ? "bg-blue-600 text-white"
                      : t.isLight ? "text-zinc-600 hover:bg-zinc-100" : "text-zinc-400 hover:bg-white/[0.06]"
                  )}
                >
                  <CheckSquare size={16} />
                  <span className="mt-0.5">Multi</span>
                </button>
                <div className={cn("h-7 w-px shrink-0", t.isLight ? "bg-zinc-200" : "bg-white/10")} />
                <button
                  type="button"
                  onClick={() => undo()}
                  disabled={past.length === 0}
                  className={cn(
                    "min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center disabled:opacity-25 cursor-pointer shrink-0",
                    t.isLight ? "text-zinc-700 hover:bg-zinc-100" : "text-zinc-300 hover:bg-white/[0.06]"
                  )}
                  aria-label="Undo"
                >
                  <Undo2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => redo()}
                  disabled={future.length === 0}
                  className={cn(
                    "min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center disabled:opacity-25 cursor-pointer shrink-0",
                    t.isLight ? "text-zinc-700 hover:bg-zinc-100" : "text-zinc-300 hover:bg-white/[0.06]"
                  )}
                  aria-label="Redo"
                >
                  <Redo2 size={16} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <nav
            ref={bottomNavRef}
            aria-label="Mobile Navigation Bar"
            className={cn(
              "grid grid-cols-5 items-center border-t backdrop-blur-xl px-1 shrink-0 pb-[env(safe-area-inset-bottom)] w-full",
              isLandscape ? "h-12" : "h-16",
              t.isLight
                ? "bg-white/95 border-zinc-200 text-zinc-700"
                : "bg-[#111114]/95 border-white/[0.08] text-zinc-400"
            )}
          >
            {/* 1. Scene Hierarchy */}
            <button
              type="button"
              onClick={() => {
                setShowMobileTools(false);
                setMobileDrawer((d) => (d === 'hierarchy' ? 'none' : 'hierarchy'));
              }}
              className={cn(
                "min-h-[44px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer active:scale-[0.96]",
                mobileDrawer === 'hierarchy'
                  ? (t.isLight ? "text-blue-600 font-semibold" : "text-blue-400 font-semibold")
                  : (t.isLight ? "text-zinc-600" : "text-zinc-400")
              )}
            >
              <Layers size={19} />
              <span className="text-[10px] mt-0.5 leading-none whitespace-nowrap">Scene</span>
            </button>

            {/* 2. Edit / Properties Inspector */}
            <button
              type="button"
              onClick={() => {
                setShowMobileTools(false);
                setMobileDrawer((d) => (d === 'inspector' ? 'none' : 'inspector'));
              }}
              className={cn(
                "min-h-[44px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer active:scale-[0.96]",
                mobileDrawer === 'inspector'
                  ? (t.isLight ? "text-blue-600 font-semibold" : "text-blue-400 font-semibold")
                  : (t.isLight ? "text-zinc-600" : "text-zinc-400")
              )}
            >
              <Sliders size={19} />
              <span className="text-[10px] mt-0.5 leading-none whitespace-nowrap">Edit</span>
            </button>

            {/* 3. Add Asset (Central Primary Touch Action) */}
            <button
              type="button"
              onClick={() => {
                setShowMobileTools(false);
                setMobileDrawer('none');
                openAssetBrowser('architecture');
              }}
              className="min-h-[44px] flex flex-col items-center justify-center rounded-xl cursor-pointer active:scale-[0.96]"
            >
              <div className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shadow-md shadow-blue-600/25">
                <Plus size={19} className="stroke-[2.5]" />
              </div>
            </button>

            {/* 4. Transform & Quick Tools */}
            <button
              type="button"
              onClick={() => {
                setMobileDrawer('none');
                setShowMobileTools((v) => !v);
              }}
              className={cn(
                "min-h-[44px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer active:scale-[0.96]",
                showMobileTools
                  ? (t.isLight ? "text-blue-600 font-semibold" : "text-blue-400 font-semibold")
                  : (t.isLight ? "text-zinc-600" : "text-zinc-400")
              )}
            >
              <Move size={19} />
              <span className="text-[10px] mt-0.5 leading-none whitespace-nowrap">Tools</span>
            </button>

            {/* 5. Publish & Test AR */}
            <button
              type="button"
              onClick={() => {
                setShowMobileTools(false);
                setMobileDrawer('none');
                setShowPublishModal(true);
              }}
              className={cn(
                "min-h-[44px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer active:scale-[0.96]",
                t.isLight ? "text-emerald-600" : "text-emerald-400"
              )}
            >
              <Globe size={19} />
              <span className="text-[10px] mt-0.5 leading-none whitespace-nowrap font-medium">Publish</span>
            </button>
          </nav>
        </div>
      )}

      {/* Mobile Floating Preview Controller when in Preview Mode */}
      {isMobile && isPreviewMode && (
        <div className="fixed bottom-11 left-1/2 -translate-x-1/2 z-50 pointer-events-auto flex items-center gap-2.5 bg-[#111114]/95 backdrop-blur-2xl border border-emerald-500/40 px-4 py-2 rounded-2xl shadow-2xl ring-1 ring-black/60 select-none animate-in fade-in slide-in-from-bottom-3 duration-200">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span>AR Preview Mode</span>
          </div>
          <div className="h-4 w-px bg-white/20" />
          <button
            id="mobile-exit-preview-btn"
            onClick={() => setPreviewMode(false)}
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-blue-500/30 cursor-pointer active:scale-95 transition-all"
          >
            <Edit3 size={13} />
            <span>Return to Editor</span>
          </button>
        </div>
      )}

      {/* Compact Docked Bottom Status Bar (Messages, Live Gizmo, Dimensions, Undo/Redo) */}
      <EditorStatusBar />

      {/* Mobile Drawer (Portrait: Bottom Sheet, Landscape: Side Overlay Sheet) */}
      {isMobile && (
        <AnimatePresence>
          {mobileDrawer !== 'none' && (
            <>
              {/* Backdrop */}
              <motion.div
                key="mobile-drawer-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    setMobileDrawer('none');
                  }
                }}
              />

              {/* Landscape Side Panel or Portrait Bottom Sheet */}
              {isLandscape ? (
                /* Landscape: Left or Right Slide-over sheet */
                <motion.div
                  key="mobile-landscape-drawer"
                  initial={{ x: mobileDrawer === 'hierarchy' ? '-100%' : '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: mobileDrawer === 'hierarchy' ? '-100%' : '100%' }}
                  transition={{ type: 'spring', damping: 28, stiffness: 300 }}
                  className={cn(
                    "fixed inset-y-0 z-50 w-80 sm:w-96 shadow-2xl flex flex-col overflow-hidden ui-panel no-pointer-miss",
                    t.isLight ? "bg-white border-zinc-200 text-zinc-900" : "bg-[#121215] border-[#2A2A30] text-zinc-100",
                    mobileDrawer === 'hierarchy' ? "left-0 border-r" : "right-0 border-l"
                  )}
                >
                  {/* Header */}
                  <div className={cn(
                    "flex items-center justify-between px-3.5 py-2.5 border-b shrink-0",
                    t.isLight ? "bg-zinc-50 border-zinc-200" : "bg-[#17171C] border-[#25252B]"
                  )}>
                    <div className="flex items-center gap-2">
                      {mobileDrawer === 'hierarchy' ? (
                        <>
                          <Layers size={15} className="text-blue-500" />
                          <span className={cn("text-xs font-semibold", t.isLight ? "text-zinc-900" : "text-white")}>Scene Objects</span>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                            {totalObjectCount}
                          </span>
                        </>
                      ) : (
                        <>
                          <Sliders size={15} className="text-blue-500" />
                          <span className={cn("text-xs font-semibold", t.isLight ? "text-zinc-900" : "text-white")}>Properties</span>
                        </>
                      )}
                    </div>
                    <button
                      onClick={() => setMobileDrawer('none')}
                      className={cn(
                        "min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center transition-colors cursor-pointer",
                        t.isLight ? "text-zinc-500 hover:bg-zinc-200/70" : "text-zinc-400 hover:text-white hover:bg-white/10"
                      )}
                      title="Close"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {/* Panel Content */}
                  <div className="flex-1 flex flex-col min-h-0 h-full overflow-hidden">
                    {mobileDrawer === 'hierarchy' && <HierarchyPanel hideHeader={true} onClose={() => setMobileDrawer('none')} />}
                    {mobileDrawer === 'inspector' && <InspectorPanel onClose={() => setMobileDrawer('none')} />}
                  </div>
                </motion.div>
              ) : (
                /* Portrait: Bottom Sheet */
                <motion.div
                  key="mobile-portrait-drawer"
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', damping: 28, stiffness: 300 }}
                  className={cn(
                    "fixed inset-x-0 bottom-0 z-50 max-h-[88vh] h-[78vh] border-t rounded-t-3xl shadow-2xl flex flex-col overflow-hidden ui-panel no-pointer-miss pb-[env(safe-area-inset-bottom)]",
                    t.isLight ? "bg-white border-zinc-200 text-zinc-900" : "bg-[#121215] border-[#2A2A30] text-zinc-100"
                  )}
                >
                  {/* Drag Handle & Header */}
                  <div className={cn(
                    "flex flex-col items-center px-4 pt-2.5 pb-2 border-b shrink-0",
                    t.isLight ? "bg-zinc-50 border-zinc-200" : "bg-[#17171C] border-[#25252B]"
                  )}>
                    <div className={cn("w-10 h-1.5 rounded-full mb-2", t.isLight ? "bg-zinc-300" : "bg-zinc-600/60")} />
                    <div className="w-full flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {mobileDrawer === 'hierarchy' ? (
                          <>
                            <Layers size={15} className="text-blue-500" />
                            <span className={cn("text-xs font-semibold", t.isLight ? "text-zinc-900" : "text-white")}>Scene Objects</span>
                            <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                              {totalObjectCount}
                            </span>
                          </>
                        ) : (
                          <>
                            <Sliders size={15} className="text-blue-500" />
                            <span className={cn("text-xs font-semibold", t.isLight ? "text-zinc-900" : "text-white")}>Properties</span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {mobileDrawer === 'hierarchy' && (
                          <button
                            onClick={() => {
                              openAssetBrowser('architecture');
                              setMobileDrawer('none');
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer active:scale-95"
                            title="Add Asset"
                          >
                            <Plus size={13} className="stroke-[2.5]" />
                            <span>Add Asset</span>
                          </button>
                        )}
                        <button
                          onClick={() => setMobileDrawer('none')}
                          className={cn(
                            "min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center transition-colors cursor-pointer",
                            t.isLight ? "text-zinc-500 hover:bg-zinc-200/70" : "text-zinc-400 hover:text-white hover:bg-white/10"
                          )}
                          title="Close drawer"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Drawer Content */}
                  <div className="flex-1 flex flex-col min-h-0 h-full overflow-hidden">
                    {mobileDrawer === 'hierarchy' && <HierarchyPanel hideHeader={true} onClose={() => setMobileDrawer('none')} />}
                    {mobileDrawer === 'inspector' && <InspectorPanel onClose={() => setMobileDrawer('none')} />}
                  </div>
                </motion.div>
              )}
            </>
          )}
        </AnimatePresence>
      )}

      {/* Publish Modal for Mobile Dock Trigger */}
      {showPublishModal && <PublishModal onClose={() => setShowPublishModal(false)} />}

      {/* Centralized Scene Manager Modal (Create, Rename, Delete) */}
      <SceneManagerModal />

      {/* Accessible Keyboard Shortcuts Modal */}
      <KeyboardShortcutsModal />

      {/* Real-time Diagnostics & Camera Telemetry Console Modal */}
      {showTelemetryConsole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="bg-[#121215] border border-[#2A2A30] w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl flex flex-col h-[80vh] animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#25252B] bg-[#17171C] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal className="text-amber-500" size={16} />
                <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-widest text-white font-mono">Camera Hardware Diagnostics</h3>
              </div>
              <button 
                onClick={() => setShowTelemetryConsole(false)}
                className="p-1 hover:bg-[#252528] rounded-md text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 p-5 overflow-y-auto space-y-4 font-sans text-xs text-gray-300">
              {/* Telemetry Summary Card */}
              <div className="p-4 bg-[#1A1A1E] border border-[#2A2A30] rounded-xl space-y-2.5">
                <div className="flex items-center gap-2 text-amber-400 font-bold font-mono text-[10px] uppercase">
                  <ShieldAlert size={14} />
                  <span>Telemetry Category: {diagnostics.errorCategory || "Unknown Block"}</span>
                </div>
                <div className="text-[11px] text-gray-200 font-semibold leading-relaxed">
                  <strong>Diagnostic Status:</strong> {diagnostics.step}
                </div>
                <div className="text-[10px] text-red-400 font-mono bg-red-950/20 border border-red-900/30 p-2.5 rounded-lg break-all">
                  <strong>Exception Details:</strong> {diagnostics.errorDetails || "No exception thrown yet."}
                </div>
                {diagnostics.hardwareInfo && (
                  <div className="text-[10px] text-cyan-400 font-mono">
                    <strong>Hardware Info:</strong> {diagnostics.hardwareInfo}
                  </div>
                )}
                <div className="p-3 bg-emerald-950/20 border border-emerald-900/30 text-emerald-300 rounded-lg space-y-1">
                  <strong className="text-[9px] uppercase tracking-wider text-emerald-400 block font-bold">Recommended Resolution Steps:</strong>
                  <p className="text-[10px] leading-relaxed">{diagnostics.actionStep || "Ensure no other app is locked onto the webcam."}</p>
                </div>
              </div>

              {/* Logs Title */}
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 font-mono flex items-center justify-between">
                <span>Detailed Telemetry Timeline</span>
                <span className="text-[9px] text-neutral-500 font-mono">Logs: {telemetryLogs.length}</span>
              </div>

              {/* Sequential Logs Window */}
              <div className="bg-[#0A0A0C] border border-[#1E1E22] rounded-xl p-3 h-56 overflow-y-auto font-mono text-[10px] space-y-1.5 scrollbar-thin">
                {telemetryLogs.length === 0 ? (
                  <div className="text-gray-500 italic text-center py-16">No telemetry checks executed yet. Enter preview mode to initiate.</div>
                ) : (
                  telemetryLogs.map((log, index) => (
                    <div key={index} className={`flex items-start gap-2 ${
                      log.level === 'error' ? 'text-red-400' : log.level === 'warn' ? 'text-amber-400' : 'text-neutral-400'
                    }`}>
                      <span className="text-neutral-600 shrink-0 font-bold font-mono">[{log.timestamp}]</span>
                      <span className={`px-1.5 py-0.2 rounded text-[8px] font-extrabold font-mono shrink-0 uppercase tracking-wider ${
                        log.level === 'error' ? 'bg-red-950/35 text-red-400 border border-red-900/40' : log.level === 'warn' ? 'bg-amber-950/35 text-amber-400 border border-amber-900/40' : 'bg-neutral-800 text-neutral-300 border border-neutral-700'
                      }`}>
                        {log.category}
                      </span>
                      <span className="break-all text-neutral-200">{log.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-[#25252B] bg-[#141417] flex justify-end gap-2">
              <button 
                onClick={() => {
                  setShowTelemetryConsole(false);
                  useEditorStore.getState().setPreviewMode(false);
                  setTimeout(() => useEditorStore.getState().setPreviewMode(true), 150);
                }}
                className="px-4 py-1.5 bg-[#1F1F24] hover:bg-[#2A2A30] text-[10px] font-bold rounded-lg text-white transition-colors cursor-pointer border border-[#333]"
              >
                Re-Run Diagnostics
              </button>
              <button 
                onClick={() => setShowTelemetryConsole(false)}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-[10px] font-bold rounded-lg text-white transition-colors cursor-pointer"
              >
                Close Diagnostic Console
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Camera Permission Helper Guide Modal */}
      {showPermissionGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#141418] border border-[#2B2B34] w-full max-w-xl rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh] ring-1 ring-white/10">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-[#25252E] bg-[#191920] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                  <Camera size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Allow Camera Access in Your Browser</h3>
                  <p className="text-[11px] text-gray-400">WebAR requires camera permission to display AR objects in your space</p>
                </div>
              </div>
              <button
                onClick={() => setShowPermissionGuideModal(false)}
                className="p-1.5 hover:bg-white/10 rounded-lg text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Browser Selector Tabs */}
            <div className="flex items-center border-b border-[#25252E] bg-[#101014] px-3 gap-1 overflow-x-auto scrollbar-none py-1.5">
              <button
                onClick={() => setPermissionGuideTab('chrome')}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
                  permissionGuideTab === 'chrome'
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-gray-400 hover:text-white hover:bg-white/5"
                )}
              >
                <Laptop size={13} />
                <span>Chrome & Edge</span>
              </button>
              <button
                onClick={() => setPermissionGuideTab('safari')}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
                  permissionGuideTab === 'safari'
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-gray-400 hover:text-white hover:bg-white/5"
                )}
              >
                <Laptop size={13} />
                <span>Safari (macOS)</span>
              </button>
              <button
                onClick={() => setPermissionGuideTab('ios')}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
                  permissionGuideTab === 'ios'
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-gray-400 hover:text-white hover:bg-white/5"
                )}
              >
                <Smartphone size={13} />
                <span>iOS Safari</span>
              </button>
              <button
                onClick={() => setPermissionGuideTab('android')}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
                  permissionGuideTab === 'android'
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-gray-400 hover:text-white hover:bg-white/5"
                )}
              >
                <Smartphone size={13} />
                <span>Android Chrome</span>
              </button>
            </div>

            {/* Tab Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Browser Address Bar Illustration */}
              <div className="p-3.5 bg-[#0C0C0F] border border-[#22222A] rounded-xl flex flex-col gap-2">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono">Browser Address Bar</span>
                <div className="flex items-center gap-2 bg-[#1A1A22] border border-[#33333F] rounded-lg px-3 py-2 text-gray-300 font-mono text-xs">
                  <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/40 text-[10px] font-bold animate-pulse">
                    <Lock size={11} />
                    <span>Click Here</span>
                  </div>
                  <span className="text-gray-500">https://</span>
                  <span className="text-white font-medium truncate flex-1">your-ar-app.run.app</span>
                  <span className="text-[10px] text-amber-400 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/30">Camera 🚫</span>
                </div>
              </div>

              {/* Step by step list */}
              {permissionGuideTab === 'chrome' && (
                <div className="space-y-2.5 text-gray-300">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">1</span>
                    <p className="leading-relaxed">Click the <strong>Tune / Settings icon</strong> (or <strong>Lock / Camera icon</strong>) directly to the left of the website address in your browser bar.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">2</span>
                    <p className="leading-relaxed">Find the <strong>Camera</strong> toggle and switch it from <em>Blocked</em> to <strong>Allow</strong> (or click <em>Reset permission</em>).</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">3</span>
                    <p className="leading-relaxed">Click <strong>"Test Camera Now"</strong> below. The editor will instantly start the real-time camera feed!</p>
                  </div>
                </div>
              )}

              {permissionGuideTab === 'safari' && (
                <div className="space-y-2.5 text-gray-300">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">1</span>
                    <p className="leading-relaxed">In the top macOS menu bar, click <strong>Safari</strong> and select <strong>Settings for This Website...</strong></p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">2</span>
                    <p className="leading-relaxed">In the popover next to <strong>Camera</strong>, change the setting to <strong>Allow</strong>.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">3</span>
                    <p className="leading-relaxed">Click <strong>"Test Camera Now"</strong> below to begin testing in AR.</p>
                  </div>
                </div>
              )}

              {permissionGuideTab === 'ios' && (
                <div className="space-y-2.5 text-gray-300">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">1</span>
                    <p className="leading-relaxed">Tap the <strong>"aA"</strong> or <strong>Page Settings</strong> icon on the left side of Safari's address bar.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">2</span>
                    <p className="leading-relaxed">Tap <strong>Website Settings</strong>, then tap <strong>Camera</strong> and choose <strong>Allow</strong>.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">3</span>
                    <p className="leading-relaxed">Tap <em>Done</em> and tap <strong>"Test Camera Now"</strong> below.</p>
                  </div>
                </div>
              )}

              {permissionGuideTab === 'android' && (
                <div className="space-y-2.5 text-gray-300">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">1</span>
                    <p className="leading-relaxed">Tap the <strong>Lock / Tune icon</strong> next to the web address at the top.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">2</span>
                    <p className="leading-relaxed">Tap <strong>Permissions</strong> &rarr; <strong>Camera</strong>, and select <strong>Allow</strong>.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600/30 text-blue-400 font-bold flex items-center justify-center shrink-0 text-xs">3</span>
                    <p className="leading-relaxed">Tap <strong>"Test Camera Now"</strong> below.</p>
                  </div>
                </div>
              )}

              {/* Informative Note */}
              <div className="p-3 bg-neutral-900/60 border border-neutral-800 rounded-xl text-[11px] text-gray-400 leading-relaxed">
                💡 <strong>Why does the browser ask?</strong> Web browsers enforce strict security rules to prevent websites from accessing cameras without explicit consent. Once allowed, the browser remembers this site and you will not have to repeat these steps.
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-[#25252E] bg-[#191920] flex items-center justify-between gap-2">
              <button
                onClick={() => setShowPermissionGuideModal(false)}
                className="px-3.5 py-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer text-xs font-semibold"
              >
                Use 3D Simulator
              </button>
              <button
                onClick={() => {
                  runCameraDiagnostics(true);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-600/30 transition-all cursor-pointer active:scale-95"
              >
                <RefreshCw size={13} />
                <span>Test Camera Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
