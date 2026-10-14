import React, { useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Settings, Grid3x3, Check, Globe, ExternalLink, X, Sparkles, Video, Volume2, VolumeX, Tv, Anchor, Play, Pause } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { HUDCanvas } from './HUDCanvas';
import { FONT_LIBRARY } from '../inspector/InspectorPanel';
import { motion, AnimatePresence } from 'motion/react';
import { GlassButton } from '../ui/HudComponents';
import { playCachedAudio } from '../../lib/audioManager';
import { getYoutubeAspectRatioRatio, sendYoutubeCommand } from './Viewport';

const LucideIcon = ({ name, size = 16, className }: { name: string; size?: number; className?: string }) => {
  if (!name || typeof name !== 'string') return null;
  const normalizedName = name.charAt(0).toUpperCase() + name.slice(1);
  const RawIcon = (LucideIcons as any)[normalizedName] || (LucideIcons as any)[name];
  if (!RawIcon || (typeof RawIcon !== 'function' && typeof RawIcon !== 'object')) return null;
  const IconComponent = RawIcon;
  return <IconComponent size={size} className={className} />;
};

function HUDElementBehaviorListener({ obj, isPreviewMode }: { obj: any; isPreviewMode: boolean }) {
  const hasInitializedOnStart = React.useRef(false);

  React.useEffect(() => {
    if (!isPreviewMode) {
      hasInitializedOnStart.current = false;
      return;
    }

    const executeBehaviorAction = (b: any) => {
      console.log('[Debug Log] 2D behavior triggered:', b.action, 'for', obj.name);
      switch (b.action) {
        case 'toast':
          if (b.toastMessage) {
            useEditorStore.getState().addToast(b.toastMessage);
          }
          break;
        case 'openUrl':
          if (b.url) {
            window.open(b.url, '_blank', 'noopener,noreferrer');
          }
          break;
        case 'playSound': {
          const playUrl = b.soundPreset || '/sounds/success_chime.wav';
          playCachedAudio(playUrl, b.soundLoop, 0.5);
          break;
        }
        case 'playVideo':
          useEditorStore.getState().setARVideoPlaying({
            title: `${obj ? obj.name : 'Object'} Response Video`,
            url: b.url || 'https://player.vimeo.com/external/371433846.sd.mp4?s=236da2f3c05c5c839d39e7fa17b4474775836a0c&profile_id=139&oauth2_token_id=57447761'
          });
          break;
        case 'startBehavior':
          if (b.targetObjectId) {
            const targetObj = useEditorStore.getState().objects[b.targetObjectId];
            if (targetObj) {
              useEditorStore.getState().updateObject(b.targetObjectId, {
                properties: { ...targetObj.properties, behavior: b.behaviorRule || 'spin' }
              });
            }
          } else {
            useEditorStore.getState().updateObject(obj.id, {
              properties: { ...obj.properties, behavior: b.behaviorRule || 'spin' }
            });
          }
          break;
        case 'toggleVisibility':
          if (b.targetObjectId) {
            const target = useEditorStore.getState().objects[b.targetObjectId];
            if (target) {
              useEditorStore.getState().updateObject(b.targetObjectId, { visible: !target.visible });
            }
          } else {
            useEditorStore.getState().updateObject(obj.id, { visible: !obj.visible });
          }
          break;
        case 'setVisibility': {
          const svTargetId = b.targetObjectId || obj.id;
          const svTarget = useEditorStore.getState().objects[svTargetId];
          if (svTarget) {
            useEditorStore.getState().updateObject(svTargetId, { visible: b.visibleState !== 'false' });
          }
          break;
        }
        case 'scaleUp': {
          const suTargetId = b.targetObjectId || obj.id;
          const suTarget = useEditorStore.getState().objects[suTargetId];
          if (suTarget) {
            useEditorStore.getState().updateObject(suTargetId, { 
              scale: [suTarget.scale[0] * 1.25, suTarget.scale[1] * 1.25, suTarget.scale[2] * 1.25] 
            });
          }
          break;
        }
        case 'scaleDown': {
          const sdTargetId = b.targetObjectId || obj.id;
          const sdTarget = useEditorStore.getState().objects[sdTargetId];
          if (sdTarget) {
            useEditorStore.getState().updateObject(sdTargetId, { 
              scale: [sdTarget.scale[0] * 0.8, sdTarget.scale[1] * 0.8, sdTarget.scale[2] * 0.8] 
            });
          }
          break;
        }
        case 'playAnimation':
        case 'playModelAnimation': {
          const pmaTargetId = b.targetObjectId || obj.id;
          const pmaTarget = useEditorStore.getState().objects[pmaTargetId];
          if (pmaTarget && pmaTarget.type === 'model') {
            const updates: any = { animationPlaying: true, animationSpeed: 1.0 };
            if (b.animationClipName) {
              updates.activeAnimation = b.animationClipName;
            }
            useEditorStore.getState().updateObject(pmaTargetId, { 
              properties: { ...pmaTarget.properties, ...updates } 
            });
          }
          break;
        }
        case 'pauseAnimation':
        case 'pauseModelAnimation': {
          const pmaPauseTargetId = b.targetObjectId || obj.id;
          const pmaPauseTarget = useEditorStore.getState().objects[pmaPauseTargetId];
          if (pmaPauseTarget && pmaPauseTarget.type === 'model') {
            useEditorStore.getState().updateObject(pmaPauseTargetId, { 
              properties: { ...pmaPauseTarget.properties, animationPlaying: false, animationSpeed: 0.0 } 
            });
          }
          break;
        }
        case 'spin': {
          const targetId = b.targetObjectId || obj.id;
          const targetObj = useEditorStore.getState().objects[targetId];
          if (targetObj) {
            useEditorStore.getState().updateObject(targetId, {
              properties: { ...targetObj.properties, behavior: 'spin' }
            });
          }
          break;
        }
        case 'takeScreenshot':
        case 'captureARSnapshot':
        case 'screenshot':
          window.dispatchEvent(new CustomEvent('trigger-ar-snapshot', { detail: b }));
          break;
        case 'loadScene':
          if (b.targetSceneId) {
            useEditorStore.getState().loadScene(b.targetSceneId);
          }
          break;
        case 'transform': {
          const targetIdT = b.targetObjectId || obj.id;
          const targetObjT = useEditorStore.getState().objects[targetIdT];
          if (targetObjT) {
             const vals = (b.propertyValue || '0,0,0').split(',').map((v: string) => parseFloat(v) || 0) as [number, number, number];
             if (b.propertyName === 'position') useEditorStore.getState().updateObject(targetIdT, { position: vals });
             else if (b.propertyName === 'rotation') useEditorStore.getState().updateObject(targetIdT, { rotation: vals });
             else if (b.propertyName === 'scale') useEditorStore.getState().updateObject(targetIdT, { scale: vals });
          }
          break;
        }
        case 'material': {
          const targetIdM = b.targetObjectId || obj.id;
          const targetObjM = useEditorStore.getState().objects[targetIdM];
          if (targetObjM) {
             if (b.propertyName === 'color') {
               useEditorStore.getState().updateObject(targetIdM, { properties: { ...targetObjM.properties, color: b.propertyValue } });
             } else if (b.propertyName === 'texture') {
               useEditorStore.getState().updateObject(targetIdM, { properties: { ...targetObjM.properties, textureUrl: b.propertyValue } });
             }
          }
          break;
        }
        default:
          break;
      }
    };

    // 1. Run onStart visual behaviors
    if (!hasInitializedOnStart.current) {
      const behaviors = obj.properties.visualBehaviors || [];
      behaviors.forEach((b: any) => {
        if (b.trigger === 'onStart') {
          executeBehaviorAction(b);
        }
      });
      hasInitializedOnStart.current = true;
    }

    // 2. Listen for custom window triggers
    const handleCustomTap = () => {
      const behaviors = obj.properties.visualBehaviors || [];
      behaviors.forEach((b: any) => {
        if (b.trigger === 'onTap') {
          executeBehaviorAction(b);
        }
      });
    };

    const handleCustomHoverEnter = () => {
      const behaviors = obj.properties.visualBehaviors || [];
      behaviors.forEach((b: any) => {
        if (b.trigger === 'onHoverEnter') {
          executeBehaviorAction(b);
        }
      });
    };

    const handleCustomHoverExit = () => {
      const behaviors = obj.properties.visualBehaviors || [];
      behaviors.forEach((b: any) => {
        if (b.trigger === 'onHoverExit') {
          executeBehaviorAction(b);
        }
      });
    };

    window.addEventListener(`trigger-tap-${obj.id}`, handleCustomTap);
    window.addEventListener(`trigger-hover-enter-${obj.id}`, handleCustomHoverEnter);
    window.addEventListener(`trigger-hover-exit-${obj.id}`, handleCustomHoverExit);

    return () => {
      window.removeEventListener(`trigger-tap-${obj.id}`, handleCustomTap);
      window.removeEventListener(`trigger-hover-enter-${obj.id}`, handleCustomHoverEnter);
      window.removeEventListener(`trigger-hover-exit-${obj.id}`, handleCustomHoverExit);
    };
  }, [isPreviewMode, obj.id, obj.properties.visualBehaviors]);

  return null;
}

function OverlayYoutubePlayer({
  obj,
  isPreviewMode,
  activeStyle,
  animClass,
  handleMouseDown,
  renderResizeHandles,
  isSelected,
  children,
  updateObject,
  renderOverlayObject
}: {
  obj: any;
  isPreviewMode: boolean;
  activeStyle: any;
  animClass: string;
  handleMouseDown: any;
  renderResizeHandles: any;
  isSelected: boolean;
  children: any[];
  updateObject: any;
  renderOverlayObject: (o: any) => React.ReactNode;
}) {
  const props = obj.properties || {};
  const videoId = props.videoId || 'dQw4w9WgXcQ';
  const aspectRatioVal = props.aspectRatio || '16:9';
  const ratio = getYoutubeAspectRatioRatio(aspectRatioVal, props.customAspectRatioWidth, props.customAspectRatioHeight);
  
  const vqMap: Record<string, string> = {
    '1080p': 'hd1080',
    '720p': 'hd720',
    '480p': 'large',
    '360p': 'medium',
    '240p': 'small'
  };
  const vq = vqMap[props.resolution || '240p'] || 'auto';
  const embedUrl = `https://www.youtube.com/embed/${videoId}?enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}&autoplay=${props.autoplay ? 1 : 0}&mute=${props.mute ? 1 : 0}&loop=${props.loop ? 1 : 0}${props.loop ? `&playlist=${videoId}` : ''}&controls=${props.controls !== false ? 1 : 0}&vq=${vq}&rel=0&modestbranding=1`;

  const computedAspectRatio = (props.lockAspectRatio !== false && aspectRatioVal !== 'free')
    ? `${ratio}`
    : undefined;

  const isCurrentlyPlaying = !!props.isPlaying || !!props.autoplay;

  // Sync playing state to the iframe via postMessage whenever the store property changes
  useEffect(() => {
    const timer = setTimeout(() => {
      if (isCurrentlyPlaying) {
        sendYoutubeCommand(obj.id, 'playVideo');
      } else {
        sendYoutubeCommand(obj.id, 'pauseVideo');
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [obj.id, isCurrentlyPlaying]);

  // Sync volume, mute, etc.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (props.mute) {
        sendYoutubeCommand(obj.id, 'mute');
      } else {
        sendYoutubeCommand(obj.id, 'unMute');
        sendYoutubeCommand(obj.id, 'setVolume', [props.volume ?? 100]);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [obj.id, props.mute, props.volume]);

  const togglePlay = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const nextState = !isCurrentlyPlaying;
    updateObject(obj.id, {
      properties: {
        ...props,
        isPlaying: nextState,
        autoplay: nextState
      }
    });
    sendYoutubeCommand(obj.id, nextState ? 'playVideo' : 'pauseVideo');
  };

  const handleDockTo3D = (e: React.MouseEvent) => {
    e.stopPropagation();
    updateObject(obj.id, {
      properties: { ...props, displayMode: '3d', overlayOpen: false }
    });
  };

  const showHeader = props.showOverlayHeader !== false;

  const alignment = props.alignment || props.overlayPosition || 'center';
  let justifyContent = 'center';
  let alignItems = 'center';

  if (alignment.startsWith('top')) {
    justifyContent = 'flex-start';
  } else if (alignment.startsWith('bottom')) {
    justifyContent = 'flex-end';
  } else {
    justifyContent = 'center';
  }

  if (alignment.endsWith('left')) {
    alignItems = 'flex-start';
  } else if (alignment.endsWith('right')) {
    alignItems = 'flex-end';
  } else {
    alignItems = 'center';
  }

  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: alignItems,
        justifyContent: justifyContent,
        pointerEvents: 'none',
        zIndex: props.zIndex ?? 10,
        boxSizing: 'border-box',
      }}
    >
      <div 
        key={obj.id} 
        id={obj.id}
        className={animClass}
        style={{ 
          ...activeStyle, 
          position: 'relative',
          pointerEvents: 'auto',
          backgroundColor: props.backgroundColor || '#0c0d12',
          borderRadius: `${props.borderRadius ?? 12}px`,
          border: (!isPreviewMode && isSelected)
            ? '2px solid #22d3ee'
            : (props.borderEnabled !== false ? `1px solid ${props.borderColor || 'rgba(255,255,255,0.1)'}` : 'none'),
          boxShadow: '0 20px 45px rgba(0,0,0,0.7)',
          backdropFilter: `blur(${props.blur ?? 12}px)`,
          WebkitBackdropFilter: `blur(${props.blur ?? 12}px)`,
          overflow: 'hidden',
          cursor: !isPreviewMode ? 'move' : 'default',
          padding: '0px',
        }}
        onMouseDown={handleMouseDown}
      >
        <HUDElementBehaviorListener obj={obj} isPreviewMode={isPreviewMode} />
        {renderResizeHandles()}
        
        <div 
          className="w-full flex flex-col overflow-hidden"
          style={{
            height: props.heightType === 'auto' ? 'auto' : '100%',
            minHeight: 'fit-content',
            borderRadius: `${props.borderRadius ?? 12}px`,
            backgroundColor: props.backgroundColor || '#0c0d12',
          }}
        >
          {/* Toggleable Top Header Bar */}
          {showHeader && (
            <div className="flex items-center justify-between px-3 py-2 select-none text-xs text-gray-300 font-sans shrink-0 z-10 bg-[#12131a] border-b border-white/5">
              <div className="flex items-center gap-2 overflow-hidden flex-1 mr-2" onClick={togglePlay}>
                <div className="w-5 h-5 rounded flex items-center justify-center shrink-0 bg-red-600/20 border border-red-500/30 text-red-500">
                  <Video size={12} />
                </div>
                <span className="truncate text-[11px] font-bold text-white">
                  {obj.name || 'YouTube Player'}
                </span>
                <span className="text-[9px] text-gray-400 font-mono">
                  ({aspectRatioVal} • {props.resolution || '240p'})
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Play / Pause Toggle button in header */}
                <button
                  onClick={togglePlay}
                  className="hover:bg-white/10 p-1 rounded text-gray-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
                  title={isCurrentlyPlaying ? "Pause Video" : "Play Video"}
                >
                  {isCurrentlyPlaying ? <Pause size={12} /> : <Play size={12} />}
                </button>
                
                <span className="text-[8px] bg-red-500/15 text-red-300 font-mono font-medium px-2 py-0.5 rounded border border-red-500/25 flex items-center gap-1">
                  <Anchor size={9} />
                  <span>ANCHOR LINKED</span>
                </span>
                <button 
                  onClick={handleDockTo3D}
                  className="hover:bg-red-600 hover:text-white p-1 rounded text-gray-400 transition-colors cursor-pointer flex items-center justify-center"
                  title="Dock to 3D Space (Close Overlay)"
                >
                  <X size={12} />
                </button>
              </div>
            </div>
          )}

          {/* Video Viewport Screen (Preserves Aspect Ratio & Resolution) */}
          <div 
            className="w-full relative bg-black overflow-hidden flex items-center justify-center"
            style={{
              flex: props.heightType === 'auto' ? '0 0 auto' : '1',
              aspectRatio: computedAspectRatio
            }}
          >
            <iframe 
              key={videoId}
              data-youtube-object-id={obj.id}
              src={embedUrl} 
              title={obj.name || 'YouTube Video'}
              className="w-full h-full border-none"
              style={{
                aspectRatio: computedAspectRatio,
                minHeight: props.heightType === 'auto' ? '0' : '100%',
                width: '100%'
              }}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
            
            {/* If header is toggled off, we must render floating close button and play/pause buttons */}
            {!showHeader && (
              <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
                <button
                  onClick={togglePlay}
                  className="w-7 h-7 bg-[#12131a]/80 hover:bg-[#12131a] text-white hover:text-red-400 rounded-full flex items-center justify-center border border-white/10 shadow-lg backdrop-blur-sm transition-all cursor-pointer"
                  title={isCurrentlyPlaying ? "Pause Video" : "Play Video"}
                >
                  {isCurrentlyPlaying ? <Pause size={12} /> : <Play size={12} />}
                </button>
                <button
                  onClick={handleDockTo3D}
                  className="w-7 h-7 bg-red-600/80 hover:bg-red-600 text-white rounded-full flex items-center justify-center border border-red-500/30 shadow-lg backdrop-blur-sm transition-all cursor-pointer"
                  title="Dock to 3D Space (Close Overlay)"
                >
                  <X size={12} />
                </button>
              </div>
            )}

            {/* Custom Interactive Drag Overlay - Rendered only in editor mode (to allow select/drag), never in preview mode (allowing full player interaction) */}
            {!isPreviewMode && (
              <div className="absolute inset-0 bg-transparent pointer-events-auto cursor-move" />
            )}
          </div>
        </div>
        {children.map((child: any) => renderOverlayObject(child))}
      </div>
    </div>
  );
}

export function Overlay2DRenderer({ isPreviewMode = false }: { isPreviewMode?: boolean }) {
  const { objects, selectedObjectId, selectedObjectIds, selectObject, updateObject, overlayGridEnabled, setOverlayGridEnabled, overlayGridSize, setOverlayGridSize, settings } = useEditorStore();

  const [containerSize, setContainerSize] = React.useState({ width: 1000, height: 1000 });
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!containerRef.current) return;
    const updateSize = () => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        if (!isPreviewMode) {
          localStorage.setItem('ar_forge_editor_2d_width', String(Math.round(rect.width)));
          localStorage.setItem('ar_forge_editor_2d_height', String(Math.round(rect.height)));
        }
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };

    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(containerRef.current);
      return () => observer.disconnect();
    } else {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }
  }, [isPreviewMode]);

  const savedEditorWidth = React.useMemo(() => {
    const saved = localStorage.getItem('ar_forge_editor_2d_width');
    return saved ? parseInt(saved) : 1000;
  }, [isPreviewMode]);

  const savedEditorHeight = React.useMemo(() => {
    const saved = localStorage.getItem('ar_forge_editor_2d_height');
    return saved ? parseInt(saved) : 1000;
  }, [isPreviewMode]);

  const scale = React.useMemo(() => {
    if (!isPreviewMode) return 1;
    return Math.min(containerSize.width / savedEditorWidth, containerSize.height / savedEditorHeight);
  }, [isPreviewMode, containerSize.width, containerSize.height, savedEditorWidth, savedEditorHeight]);
  const [showGridSettings, setShowGridSettings] = React.useState(false);
  const [activeSnapLines, setActiveSnapLines] = React.useState<Array<{ type: 'v' | 'h'; coord: number }>>([]);
  const [draggingObj, setDraggingObj] = React.useState<{
    id: string;
    startX: number;
    startY: number;
    startTop: number;
    startLeft: number;
    isAligned: boolean;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);

  const [resizingObj, setResizingObj] = React.useState<{
    id: string;
    edge: string;
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
    startLeft: number;
    startTop: number;
    aspectRatio: number;
  } | null>(null);

  // Dynamic Font Loader for 2D UI and 3D text
  React.useEffect(() => {
    const fontsToLoad = new Set<string>();
    
    if (settings.themeFontFamily && settings.themeFontFamily !== 'sans-serif' && settings.themeFontFamily !== 'serif' && settings.themeFontFamily !== 'monospace') {
      fontsToLoad.add(settings.themeFontFamily);
    }
    
    Object.values(objects).forEach((obj: any) => {
      const family = obj.properties?.fontFamily;
      if (family && family !== 'sans-serif' && family !== 'serif' && family !== 'monospace') {
        fontsToLoad.add(family);
      }
      
      const fontUrl = obj.properties?.fontUrl;
      if (fontUrl) {
        const found = FONT_LIBRARY.find(f => f.url === fontUrl);
        if (found && found.name && found.name !== 'Default (Inter)') {
          fontsToLoad.add(found.name);
        }
      }
    });

    fontsToLoad.forEach(family => {
      const id = `font-link-${family.replace(/\s+/g, '-').toLowerCase()}`;
      if (!document.getElementById(id)) {
        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = `https://fonts.googleapis.com/css2?family=${family.replace(/\s+/g, '+')}:wght@100;300;400;500;600;700;900&display=swap`;
        document.head.appendChild(link);
      }
    });
  }, [objects]);

  React.useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (draggingObj) {
        const dragObj = useEditorStore.getState().objects[draggingObj.id];
        const dragParentObj = dragObj?.parentId ? useEditorStore.getState().objects[dragObj.parentId] : null;
        const dragParentIsAutoLayout = dragParentObj && dragParentObj.type === 'hudCanvas' && ['row', 'column'].includes(dragParentObj.properties?.layoutMode || '');
        if (dragParentIsAutoLayout) {
          return;
        }

        const deltaX = e.clientX - draggingObj.startX;
        const deltaY = e.clientY - draggingObj.startY;

        if (draggingObj.isAligned) {
          let newOffsetX = draggingObj.startOffsetX + deltaX;
          let newOffsetY = draggingObj.startOffsetY + deltaY;
          
          if (overlayGridEnabled) {
            newOffsetX = Math.round(newOffsetX / overlayGridSize) * overlayGridSize;
            newOffsetY = Math.round(newOffsetY / overlayGridSize) * overlayGridSize;
          }

          updateObject(draggingObj.id, {
            properties: {
              ...useEditorStore.getState().objects[draggingObj.id].properties,
              offsetX: newOffsetX,
              offsetY: newOffsetY
            }
          });
        } else {
          let newLeft = draggingObj.startLeft + deltaX;
          let newTop = draggingObj.startTop + deltaY;

          const dragId = draggingObj.id;
          const dragObj = useEditorStore.getState().objects[dragId];
          const dragProps = dragObj?.properties || {};
          const dragWidth = dragProps.width !== undefined ? dragProps.width : (dragObj.type === 'hudImage' ? 200 : (dragObj.type === 'hudEmbed' ? 400 : 150));
          const dragHeight = dragProps.height !== undefined ? dragProps.height : (dragObj.type === 'hudImage' ? 200 : (dragObj.type === 'hudEmbed' ? 300 : 40));

          // Retrieve parent width/height if parenting is active
          let parentW = 0;
          let parentH = 0;
          if (dragObj?.parentId) {
            const parentObj = useEditorStore.getState().objects[dragObj.parentId];
            if (parentObj && parentObj.type === 'hudCanvas') {
              parentW = parentObj.properties?.width || 0;
              parentH = parentObj.properties?.height || 0;
            }
          }

          // Filter for snap candidates at same hierarchical level
          const isDescendant = (childId: string, parentId: string): boolean => {
            let curr = useEditorStore.getState().objects[childId];
            while (curr && curr.parentId) {
              if (curr.parentId === parentId) return true;
              curr = useEditorStore.getState().objects[curr.parentId];
            }
            return false;
          };

          const otherOverlays = Object.values(useEditorStore.getState().objects).filter((o: any) => 
            ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(o.type) &&
            o.id !== dragId && 
            o.visible !== false &&
            !isDescendant(o.id, dragId) && 
            o.parentId === dragObj.parentId
          );

          let bestDeltaX = 8; // Snap threshold
          let bestSnapX: number | null = null;
          let bestLineX: number | null = null;

          let bestDeltaY = 8;
          let bestSnapY: number | null = null;
          let bestLineY: number | null = null;

          const targetsX: number[] = [];
          const targetsY: number[] = [];

          if (parentW > 0) {
            targetsX.push(0, parentW / 2, parentW);
          }
          if (parentH > 0) {
            targetsY.push(0, parentH / 2, parentH);
          }

          otherOverlays.forEach((o: any) => {
            const oLeft = o.properties?.left ?? 20;
            const oWidth = o.properties?.width ?? (o.type === 'hudImage' ? 200 : (o.type === 'hudEmbed' ? 400 : 150));
            targetsX.push(oLeft, oLeft + oWidth / 2, oLeft + oWidth);

            const oTop = o.properties?.top ?? 20;
            const oHeight = o.properties?.height ?? (o.type === 'hudImage' ? 200 : (o.type === 'hudEmbed' ? 300 : 40));
            targetsY.push(oTop, oTop + oHeight / 2, oTop + oHeight);
          });

          // Horizontal/Vertical snapping checks
          targetsX.forEach(tx => {
            const dLeft = Math.abs(newLeft - tx);
            if (dLeft < bestDeltaX) {
              bestDeltaX = dLeft;
              bestSnapX = tx;
              bestLineX = tx;
            }
            const dCenter = Math.abs(newLeft + dragWidth / 2 - tx);
            if (dCenter < bestDeltaX) {
              bestDeltaX = dCenter;
              bestSnapX = tx - dragWidth / 2;
              bestLineX = tx;
            }
            const dRight = Math.abs(newLeft + dragWidth - tx);
            if (dRight < bestDeltaX) {
              bestDeltaX = dRight;
              bestSnapX = tx - dragWidth;
              bestLineX = tx;
            }
          });

          targetsY.forEach(ty => {
            const dTop = Math.abs(newTop - ty);
            if (dTop < bestDeltaY) {
              bestDeltaY = dTop;
              bestSnapY = ty;
              bestLineY = ty;
            }
            const dCenterY = Math.abs(newTop + dragHeight / 2 - ty);
            if (dCenterY < bestDeltaY) {
              bestDeltaY = dCenterY;
              bestSnapY = ty - dragHeight / 2;
              bestLineY = ty;
            }
            const dBottom = Math.abs(newTop + dragHeight - ty);
            if (dBottom < bestDeltaY) {
              bestDeltaY = dBottom;
              bestSnapY = ty - dragHeight;
              bestLineY = ty;
            }
          });

          const lines: Array<{ type: 'v' | 'h'; coord: number }> = [];
          if (bestSnapX !== null) {
            newLeft = bestSnapX;
            if (bestLineX !== null) lines.push({ type: 'v', coord: bestLineX });
          }
          if (bestSnapY !== null) {
            newTop = bestSnapY;
            if (bestLineY !== null) lines.push({ type: 'h', coord: bestLineY });
          }

          setActiveSnapLines(lines);

          if (overlayGridEnabled && bestSnapX === null && bestSnapY === null) {
            newLeft = Math.round(newLeft / overlayGridSize) * overlayGridSize;
            newTop = Math.round(newTop / overlayGridSize) * overlayGridSize;
          }

          updateObject(draggingObj.id, {
            properties: {
              ...useEditorStore.getState().objects[draggingObj.id].properties,
              left: newLeft,
              top: newTop
            }
          });
        }
      }

      if (resizingObj) {
        const deltaX = e.clientX - resizingObj.startX;
        const deltaY = e.clientY - resizingObj.startY;

        let newWidth = resizingObj.startWidth;
        let newHeight = resizingObj.startHeight;
        let newLeft = resizingObj.startLeft;
        let newTop = resizingObj.startTop;

        if (resizingObj.edge.includes('e')) newWidth += deltaX;
        if (resizingObj.edge.includes('w')) {
          newWidth -= deltaX;
          newLeft += deltaX;
        }
        if (resizingObj.edge.includes('s')) newHeight += deltaY;
        if (resizingObj.edge.includes('n')) {
          newHeight -= deltaY;
          newTop += deltaY;
        }

        // Apply aspect ratio lock constraint if holding Shift or enabled in properties
        const targetObj = useEditorStore.getState().objects[resizingObj.id];
        const aspectLocked = e.shiftKey || !!targetObj?.properties?.aspectRatioLocked;
        if (aspectLocked && resizingObj.aspectRatio) {
          if (resizingObj.edge === 'e' || resizingObj.edge === 'w') {
            newHeight = newWidth / resizingObj.aspectRatio;
          } else if (resizingObj.edge === 's' || resizingObj.edge === 'n') {
            newWidth = newHeight * resizingObj.aspectRatio;
          } else {
            // Corner handles: use the larger of the two dimension changes to scale proportionally
            const wChange = Math.abs(newWidth - resizingObj.startWidth);
            const hChange = Math.abs(newHeight - resizingObj.startHeight);
            if (wChange > hChange) {
              newHeight = newWidth / resizingObj.aspectRatio;
              if (resizingObj.edge.includes('n')) {
                newTop = resizingObj.startTop + (resizingObj.startHeight - newHeight);
              }
            } else {
              newWidth = newHeight * resizingObj.aspectRatio;
              if (resizingObj.edge.includes('w')) {
                newLeft = resizingObj.startLeft + (resizingObj.startWidth - newWidth);
              }
            }
          }
        }

        newWidth = Math.max(10, newWidth);
        newHeight = Math.max(10, newHeight);

        const currentObjState = useEditorStore.getState().objects[resizingObj.id];
        if (currentObjState?.type === 'youtube') {
          const widthPercent = Math.min(100, Math.max(10, Math.round((newWidth / containerSize.width) * 100)));
          updateObject(resizingObj.id, {
            properties: {
              ...currentObjState.properties,
              widthType: '%',
              width: widthPercent,
              heightType: 'auto',
              overlaySize: 'custom',
              left: undefined,
              top: undefined,
            }
          });
        } else {
          updateObject(resizingObj.id, {
            properties: {
              ...currentObjState.properties,
              width: newWidth,
              height: newHeight,
              left: newLeft,
              top: newTop
            }
          });
        }
      }
    };

    const handleMouseUp = () => {
      setDraggingObj(null);
      setResizingObj(null);
      setActiveSnapLines([]);
    };

    if (draggingObj || resizingObj) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingObj, resizingObj, overlayGridEnabled, overlayGridSize, updateObject]);

  const overlayObjects = Object.values(useEditorStore.getState().objects).filter((obj: any) => 
    (['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(obj.type) || (obj.type === 'youtube' && (obj.properties?.displayMode === '2d' || obj.properties?.overlayOpen))) && obj.visible !== false
  );

  const selectedObj = selectedObjectId ? useEditorStore.getState().objects[selectedObjectId] : null;
  const is2DSelected = selectedObj && (
    ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(selectedObj.type) || (selectedObj.type === 'youtube' && (selectedObj.properties?.displayMode === '2d' || selectedObj.properties?.overlayOpen))
  );



  if (overlayObjects.length === 0) return null;

  const projectedPositions = (useEditorStore.getState() as any).projectedPositions || {};

  const getOverlayStyle = (obj: any, parentProjected: { x: number, y: number, visible: boolean } | null): React.CSSProperties => {
    const props = obj.properties || {};

    if (obj.type === 'youtube') {
      const opacity = props.opacity ?? 1;
      const size = props.overlaySize || 'medium';
      
      const isLockAspect = props.lockAspectRatio !== false;
      const rawAspect = props.aspectRatio || '16:9';
      const cssAspectRatio = (isLockAspect && rawAspect && rawAspect !== 'free') ? rawAspect.replace(':', ' / ') : undefined;

      let widthStr = '50%';
      let heightStr = 'auto';

      if (size === 'compact') {
        widthStr = '30%';
      } else if (size === 'medium') {
        widthStr = '50%';
      } else if (size === 'large') {
        widthStr = '80%';
      } else if (size === 'fill') {
        widthStr = '100%';
      } else if (size === 'full') {
        widthStr = '100%';
        heightStr = '100%';
      } else {
        const widthVal = props.width !== undefined ? props.width : 50;
        widthStr = `${widthVal}%`;
        if (props.heightType === '%') {
          heightStr = `${props.height ?? 50}%`;
        }
      }

      // Percentage margins for fluid layout
      const topM = props.marginTop !== undefined ? `${props.marginTop}%` : '2%';
      const bottomM = props.marginBottom !== undefined ? `${props.marginBottom}%` : '2%';
      const leftM = props.marginLeft !== undefined ? `${props.marginLeft}%` : '2%';
      const rightM = props.marginRight !== undefined ? `${props.marginRight}%` : '2%';

      const baseStyle: React.CSSProperties = {
        opacity,
        width: widthStr,
        height: heightStr,
        maxWidth: `calc(100% - ${leftM} - ${rightM})`,
        maxHeight: `calc(100% - ${topM} - ${bottomM})`,
        boxSizing: 'border-box',
        zIndex: props.zIndex ?? 10,
        marginTop: topM,
        marginBottom: bottomM,
        marginLeft: leftM,
        marginRight: rightM,
      };

      if (cssAspectRatio && heightStr === 'auto') {
        baseStyle.aspectRatio = cssAspectRatio;
      }

      const offsetX = props.offsetX || 0;
      const offsetY = props.offsetY || 0;
      if (offsetX !== 0 || offsetY !== 0) {
        baseStyle.transform = `translate(${offsetX}px, ${offsetY}px)`;
      }

      return baseStyle;
    }

    const alignment = props.alignment || props.overlayPosition || 'center';
    const widthType = props.widthType || 'px';
    const heightType = props.heightType || 'px';
    const widthVal = props.width !== undefined ? props.width : (obj.type === 'hudImage' ? 200 : (obj.type === 'hudEmbed' ? 400 : (obj.type === 'youtube' ? 640 : (obj.type === 'hudCanvas' ? 100 : 150))));
    const heightVal = props.height !== undefined ? props.height : (obj.type === 'hudImage' ? 200 : (obj.type === 'hudEmbed' ? 300 : (obj.type === 'youtube' ? 360 : (obj.type === 'hudCanvas' ? 100 : 40))));
    
    let widthStr: string;
    if (widthType === 'fill') widthStr = '100%';
    else if (widthType === 'auto') widthStr = 'auto';
    else if (widthType === '%') widthStr = `${widthVal}%`;
    else widthStr = `${widthVal}px`;

    let heightStr: string;
    if (heightType === 'fill') heightStr = '100%';
    else if (heightType === 'auto') heightStr = 'auto';
    else if (heightType === '%') heightStr = `${heightVal}%`;
    else heightStr = `${heightVal}px`;

    const opacity = props.opacity ?? 1;

    const isLockAspect = props.lockAspectRatio !== false;
    const rawAspect = props.aspectRatio || (obj.type === 'youtube' ? '16:9' : undefined);
    const cssAspectRatio = (isLockAspect && rawAspect && rawAspect !== 'free') ? rawAspect.replace(':', ' / ') : undefined;

    const parentObj = obj.parentId ? useEditorStore.getState().objects[obj.parentId] : null;
    const isAutoLayoutActive = parentObj && parentObj.type === 'hudCanvas' && ['row', 'column'].includes(parentObj.properties?.layoutMode || '');

    const topM = props.marginTop ?? 16;
    const bottomM = props.marginBottom ?? 16;
    const leftM = props.marginLeft ?? 16;
    const rightM = props.marginRight ?? 16;

    if ((obj.type === 'hudEmbed' || obj.type === 'youtube') && (props.fullScreenWithMargins === true || props.overlaySize === 'full')) {
      const pad = props.padding !== undefined ? props.padding : (props.layoutPadding !== undefined ? props.layoutPadding : 0);
      return {
        position: 'absolute',
        opacity,
        top: `${topM}px`,
        left: `${leftM}px`,
        width: `calc(100% - ${leftM + rightM}px)`,
        height: `calc(100% - ${topM + bottomM}px)`,
        maxWidth: `calc(100% - ${leftM + rightM}px)`,
        maxHeight: `calc(100% - ${topM + bottomM}px)`,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: props.layoutMode || 'column',
        alignItems: props.layoutAlignItems || 'stretch',
        justifyContent: props.layoutJustifyContent || 'center',
        padding: `${pad}px`,
        zIndex: props.zIndex ?? 1,
      };
    }

    const baseStyle: React.CSSProperties = {
      position: isAutoLayoutActive ? 'relative' : 'absolute',
      opacity,
      width: widthStr,
      height: heightStr,
      maxWidth: isAutoLayoutActive ? '100%' : `calc(100% - ${leftM + rightM}px)`,
      maxHeight: isAutoLayoutActive ? '100%' : `calc(100% - ${topM + bottomM}px)`,
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: props.layoutMode || 'column',
      alignItems: props.layoutAlignItems || 'stretch',
      justifyContent: props.layoutJustifyContent || 'flex-start',
      zIndex: props.zIndex ?? 1,
    };

    if (cssAspectRatio) {
      baseStyle.aspectRatio = cssAspectRatio;
    }

    if (props.flex !== undefined) {
      baseStyle.flex = props.flex;
    } else if (props.flexGrow !== undefined) {
      baseStyle.flex = `${props.flexGrow} ${props.flexShrink ?? 1} auto`;
    } else if (isAutoLayoutActive && (widthType === 'fill' || heightType === 'fill')) {
      baseStyle.flex = '1 1 auto';
    }

    if (props.padding !== undefined) baseStyle.padding = typeof props.padding === 'number' ? `${props.padding}px` : props.padding;
    else if (props.layoutPadding !== undefined) baseStyle.padding = `${props.layoutPadding}px`;

    if (props.marginTop !== undefined) baseStyle.marginTop = `${props.marginTop}px`;
    if (props.marginBottom !== undefined) baseStyle.marginBottom = `${props.marginBottom}px`;
    if (props.marginLeft !== undefined) baseStyle.marginLeft = `${props.marginLeft}px`;
    if (props.marginRight !== undefined) baseStyle.marginRight = `${props.marginRight}px`;
    if (props.layoutGap !== undefined) baseStyle.gap = `${props.layoutGap}px`;

    if (obj.type === 'hudCanvas' && ['row', 'column'].includes(props.layoutMode || '')) {
      baseStyle.display = 'flex';
      baseStyle.flexDirection = props.layoutMode;
      baseStyle.padding = `${props.layoutPadding ?? 16}px`;
      baseStyle.gap = `${props.layoutGap ?? 8}px`;
      baseStyle.alignItems = props.layoutAlignItems || 'center';
      baseStyle.justifyContent = props.layoutJustifyContent || 'flex-start';
      baseStyle.flexWrap = props.layoutWrap || 'nowrap';
    }

    if (isAutoLayoutActive) {
      // Position is managed automatically by the flex layout
    } else if (parentProjected) {
      baseStyle.left = `${parentProjected.x}px`;
      baseStyle.top = `${parentProjected.y}px`;
      baseStyle.display = parentProjected.visible ? 'flex' : 'none';

      const offsetX = props.offsetX || 0;
      const offsetY = props.offsetY || 0;

      switch (alignment) {
        case 'top-left':
          baseStyle.transform = `translate(${-100 + offsetX}%, ${-100 + offsetY}%)`;
          break;
        case 'top-center':
          baseStyle.transform = `translate(${-50 + offsetX}%, ${-100 + offsetY}%)`;
          break;
        case 'top-right':
          baseStyle.transform = `translate(${offsetX}%, ${-100 + offsetY}%)`;
          break;
        case 'center-left':
          baseStyle.transform = `translate(${-100 + offsetX}%, ${-50 + offsetY}%)`;
          break;
        case 'center':
          baseStyle.transform = `translate(${-50 + offsetX}%, ${-50 + offsetY}%)`;
          break;
        case 'center-right':
          baseStyle.transform = `translate(${offsetX}%, ${-50 + offsetY}%)`;
          break;
        case 'bottom-left':
          baseStyle.transform = `translate(${-100 + offsetX}%, ${offsetY}%)`;
          break;
        case 'bottom-center':
          baseStyle.transform = `translate(${-50 + offsetX}%, ${offsetY}%)`;
          break;
        case 'bottom-right':
          baseStyle.transform = `translate(${offsetX}%, ${offsetY}%)`;
          break;
        default:
          baseStyle.transform = `translate(${props.left || 0}px, ${props.top || 0}px)`;
          break;
      }
    } else {
      const offsetX = props.offsetX || 0;
      const offsetY = props.offsetY || 0;

      if (alignment === 'none') {
        baseStyle.left = props.left !== undefined ? `${props.left}px` : '0px';
        baseStyle.top = props.top !== undefined ? `${props.top}px` : '0px';
      } else {
        switch (alignment) {
          case 'top-left':
            baseStyle.top = `${offsetY + topM}px`;
            baseStyle.left = `${offsetX + leftM}px`;
            break;
          case 'top-center':
            baseStyle.top = `${offsetY + topM}px`;
            baseStyle.left = '50%';
            baseStyle.transform = `translateX(-50%) translateX(${offsetX}px)`;
            break;
          case 'top-right':
            baseStyle.top = `${offsetY + topM}px`;
            baseStyle.right = `${offsetX + rightM}px`;
            break;
          case 'center-left':
            baseStyle.top = '50%';
            baseStyle.left = `${offsetX + leftM}px`;
            baseStyle.transform = `translateY(-50%) translateY(${offsetY}px)`;
            break;
          case 'center':
            baseStyle.top = '50%';
            baseStyle.left = '50%';
            baseStyle.transform = `translate(-50%, -50%) translate(${offsetX}px, ${offsetY}px)`;
            break;
          case 'center-right':
            baseStyle.top = '50%';
            baseStyle.right = `${offsetX + rightM}px`;
            baseStyle.transform = `translateY(-50%) translateY(${offsetY}px)`;
            break;
          case 'bottom-left':
            baseStyle.bottom = `${offsetY + bottomM}px`;
            baseStyle.left = `${offsetX + leftM}px`;
            break;
          case 'bottom-center':
            baseStyle.bottom = `${offsetY + bottomM}px`;
            baseStyle.left = '50%';
            baseStyle.transform = `translateX(-50%) translateX(${offsetX}px)`;
            break;
          case 'bottom-right':
            baseStyle.bottom = `${offsetY + bottomM}px`;
            baseStyle.right = `${offsetX + rightM}px`;
            break;
        }
      }
    }

    const scaleX = obj.scale?.[0] ?? 1;
    const scaleY = obj.scale?.[1] ?? 1;
    if (scaleX !== 1 || scaleY !== 1) {
      if (baseStyle.transform) {
        baseStyle.transform += ` scale(${scaleX}, ${scaleY})`;
      } else {
        baseStyle.transform = `scale(${scaleX}, ${scaleY})`;
      }
      baseStyle.transformOrigin = 'center center';
    }

    if (props.dropShadowEnabled) {
      const dx = props.dropShadowOffsetX ?? 0;
      const dy = props.dropShadowOffsetY ?? 4;
      const blur = props.dropShadowBlur ?? 8;
      const color = props.dropShadowColor ?? '#000000';
      const opacity = props.dropShadowOpacity ?? 0.3;
      
      let shadowColor = color;
      if (color.startsWith('#') && color.length === 7) {
        const r = parseInt(color.substring(1, 3), 16);
        const g = parseInt(color.substring(3, 5), 16);
        const b = parseInt(color.substring(5, 7), 16);
        shadowColor = `rgba(${r}, ${g}, ${b}, ${opacity})`;
      }
      baseStyle.filter = `drop-shadow(${dx}px ${dy}px ${blur}px ${shadowColor})`;
    }

    // Custom HUD Style, Shape & Border Customizations
    if (props.hudShape === 'circle') {
      baseStyle.borderRadius = '50%';
    } else if (props.borderRadius !== undefined) {
      baseStyle.borderRadius = `${props.borderRadius}px`;
    }

    const borderSize = props.borderSize !== undefined ? props.borderSize : 0;
    if (borderSize > 0) {
      baseStyle.border = `${borderSize}px solid ${props.borderColor || '#ffffff'}`;
    }

    return baseStyle;
  };

  return (
    <div ref={containerRef} className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
      <style>{`
        @keyframes hudFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
        @keyframes hudShake {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-4px); }
          40%, 80% { transform: translateX(4px); }
        }
        @keyframes hudGlowPulse {
          0%, 100% { filter: drop-shadow(0 0 4px rgba(6, 182, 212, 0.4)); }
          50% { filter: drop-shadow(0 0 16px rgba(6, 182, 212, 0.9)); }
        }
        @keyframes hudRotateIn {
          from { transform: rotate(-180deg) scale(0.2); opacity: 0; }
          to { transform: rotate(0deg) scale(1); opacity: 1; }
        }
        @keyframes hudFlipIn {
          from { transform: perspective(400deg) rotateY(90deg); opacity: 0; }
          to { transform: perspective(400deg) rotateY(0deg); opacity: 1; }
        }
        @keyframes hudPopIn {
          0% { transform: scale(0.3); opacity: 0; }
          70% { transform: scale(1.1); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        .hud-anim-float { animation: hudFloat 3s ease-in-out infinite; }
        .hud-anim-shake { animation: hudShake 0.8s ease-in-out infinite; }
        .hud-anim-glow-pulse { animation: hudGlowPulse 2s ease-in-out infinite; }
        .hud-anim-rotate-in { animation: hudRotateIn 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
        .hud-anim-flip-in { animation: hudFlipIn 0.6s ease-out forwards; }
        .hud-anim-pop-in { animation: hudPopIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
      `}</style>
      {!isPreviewMode && is2DSelected && overlayGridEnabled && (
        <div 
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            backgroundImage: `linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)`,
            backgroundSize: `${overlayGridSize}px ${overlayGridSize}px`
          }}
        ></div>
      )}
      {!isPreviewMode && is2DSelected && overlayObjects.length > 0 && (
        <div className="absolute top-4 right-4 pointer-events-auto z-50">
          <div className="relative">
            <button 
              onClick={() => setShowGridSettings(!showGridSettings)}
              className="bg-[#111] border border-[#333] hover:border-[#555] text-white p-2 rounded-lg shadow-lg flex items-center justify-center transition-all"
              title="2D Overlay Grid Settings"
            >
              <Grid3x3 size={16} className={overlayGridEnabled ? 'text-cyan-400' : 'text-[#888]'} />
            </button>
            {showGridSettings && (
              <div className="absolute top-12 right-0 bg-[#161616] border border-[#333] rounded-lg shadow-xl w-48 p-3 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Snap Grid</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" className="sr-only peer" checked={overlayGridEnabled} onChange={(e) => setOverlayGridEnabled(e.target.checked)} />
                    <div className="w-8 h-4 bg-[#333] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-cyan-500"></div>
                  </label>
                </div>

                {overlayGridEnabled && (
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-[#888] font-medium">Grid Size (px)</label>
                    <input 
                      type="number" 
                      value={overlayGridSize} 
                      onChange={(e) => setOverlayGridSize(Math.max(10, parseInt(e.target.value) || 50))}
                      className="bg-[#0A0A0A] text-xs p-1.5 rounded w-full border border-[#222] text-white focus:border-cyan-500 outline-none"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <div
        style={isPreviewMode ? {
          width: `${savedEditorWidth}px`,
          height: `${savedEditorHeight}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          position: 'absolute',
          top: `${(containerSize.height - savedEditorHeight * scale) / 2}px`,
          left: `${(containerSize.width - savedEditorWidth * scale) / 2}px`,
          pointerEvents: 'none',
        } : {
          width: '100%',
          height: '100%',
          position: 'absolute',
          top: 0,
          left: 0,
          pointerEvents: 'none',
        }}
      >
      {(() => {
        // Helper to convert hex to rgba for background transparency so children aren't made transparent
        const hexToRgba = (hex: string, alpha: number) => {
          if (!hex || !hex.startsWith('#')) return hex;
          const r = parseInt(hex.slice(1, 3), 16) || 0;
          const g = parseInt(hex.slice(3, 5), 16) || 0;
          const b = parseInt(hex.slice(5, 7), 16) || 0;
          return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        };

        const renderIconAndText = (text: any, props: any) => {
          const iconName = props.icon;
          const iconPos = props.iconPosition || 'left';
          const iconSize = props.iconSize ?? 16;
          
          const textStr = typeof text === 'string' || typeof text === 'number' ? String(text) : (text && typeof text !== 'object' ? String(text) : '');
          
          if (!iconName) return textStr;
          
          let iconEl = null;
          if (typeof iconName === 'string' && (iconName.startsWith('http') || iconName.startsWith('data:'))) {
            iconEl = <img src={iconName} style={{ width: iconSize, height: iconSize, objectFit: 'contain' }} className="shrink-0 pointer-events-none" alt="" />;
          } else if (typeof iconName === 'string') {
            iconEl = <LucideIcon name={iconName} size={iconSize} className="shrink-0" />;
          }
          
          const flexDirClass = 
            iconPos === 'top' ? 'flex-col items-center gap-1.5' :
            iconPos === 'bottom' ? 'flex-col-reverse items-center gap-1.5' :
            iconPos === 'right' ? 'flex-row-reverse items-center gap-2' :
            'flex-row items-center gap-2'; // left
            
          return (
            <div className={`flex ${flexDirClass} justify-center items-center h-full w-full`}>
              {iconEl}
              {textStr ? <span className="truncate">{textStr}</span> : null}
            </div>
          );
        };

        const renderOverlayObject = (obj: any) => {
          const props = obj.properties || {};
          const alignment = props.alignment || 'center';
          const isSelected = selectedObjectIds.includes(obj.id);
          const parentProjected = obj.parentId ? (projectedPositions[obj.parentId] || null) : null;

          const getAnimClass = () => {
            if (!isPreviewMode) return '';
            const entrance = props.animationEntrance || props.hudAnimation;
            const idle = props.animationIdle;
            const exit = props.animationExit;
            let classes = [];

            if (entrance && entrance !== 'none') {
              switch (entrance) {
                case 'fade-in': classes.push('animate-in fade-in duration-500'); break;
                case 'slide-up': classes.push('animate-in fade-in slide-in-from-bottom-8 duration-500'); break;
                case 'slide-down': classes.push('animate-in fade-in slide-in-from-top-8 duration-500'); break;
                case 'slide-left': classes.push('animate-in fade-in slide-in-from-right-8 duration-500'); break;
                case 'slide-right': classes.push('animate-in fade-in slide-in-from-left-8 duration-500'); break;
                case 'zoom-in': classes.push('animate-in fade-in zoom-in-50 duration-500'); break;
                case 'bounce': classes.push('animate-bounce'); break;
                case 'rotate-in': classes.push('hud-anim-rotate-in'); break;
                case 'flip-in': classes.push('hud-anim-flip-in'); break;
                case 'pop-in': classes.push('hud-anim-pop-in'); break;
                default: break;
              }
            }

            if (idle && idle !== 'none') {
              switch (idle) {
                case 'pulse': classes.push('animate-pulse'); break;
                case 'float': classes.push('hud-anim-float'); break;
                case 'bounce': classes.push('animate-bounce'); break;
                case 'spin': classes.push('animate-spin'); break;
                case 'shake': classes.push('hud-anim-shake'); break;
                case 'shimmer': classes.push('hud-anim-shimmer'); break;
                case 'glow-pulse': classes.push('hud-anim-glow-pulse'); break;
                default: break;
              }
            }

            return classes.join(' ');
          };
          const animClass = getAnimClass();

          const handleMouseDown = (e: React.MouseEvent) => {
            if (isPreviewMode) return;
            e.stopPropagation();
            selectObject(obj.id);
            
            setDraggingObj({
              id: obj.id,
              startX: e.clientX,
              startY: e.clientY,
              startTop: props.top || 0,
              startLeft: props.left || 0,
              isAligned: true,
              startOffsetX: props.offsetX || 0,
              startOffsetY: props.offsetY || 0,
            });
          };

          const handleResizeMouseDown = (e: React.MouseEvent, edge: string) => {
            if (isPreviewMode) return;
            e.stopPropagation();
            selectObject(obj.id);

            const widthVal = props.width !== undefined ? props.width : (obj.type === 'hudImage' ? 200 : (obj.type === 'hudEmbed' ? 400 : (obj.type === 'youtube' ? 640 : (obj.type === 'hudCanvas' ? 100 : 150))));
            const heightVal = props.height !== undefined ? props.height : (obj.type === 'hudImage' ? 200 : (obj.type === 'hudEmbed' ? 300 : (obj.type === 'youtube' ? 360 : (obj.type === 'hudCanvas' ? 100 : 40))));
            
            let startWidthPx = widthVal;
            let startHeightPx = heightVal;

            if (obj.type === 'youtube') {
              const currentPercentWidth = props.width !== undefined ? props.width : 50;
              let pct = currentPercentWidth;
              if (props.overlaySize === 'compact') pct = 30;
              else if (props.overlaySize === 'medium') pct = 50;
              else if (props.overlaySize === 'large') pct = 80;
              else if (props.overlaySize === 'fill') pct = 95;
              else if (props.overlaySize === 'full') pct = 100;

              startWidthPx = (pct / 100) * containerSize.width;
              const ratio = getYoutubeAspectRatioRatio(props.aspectRatio || '16:9', props.customAspectRatioWidth, props.customAspectRatioHeight);
              startHeightPx = startWidthPx / ratio;
            }

            setResizingObj({
              id: obj.id,
              edge,
              startX: e.clientX,
              startY: e.clientY,
              startWidth: startWidthPx,
              startHeight: startHeightPx,
              startLeft: props.left || 0,
              startTop: props.top || 0,
              aspectRatio: startHeightPx > 0 ? startWidthPx / startHeightPx : 1
            });
          };

          const renderResizeHandles = () => {
            if (isPreviewMode || !isSelected || obj.type === 'hudCanvas') return null;
            const edges = ['nw', 'ne', 'se', 'sw', 'n', 's', 'e', 'w'];
            return edges.map(handle => {
              const handleStyle: React.CSSProperties = {
                position: 'absolute',
                width: '10px',
                height: '10px',
                backgroundColor: 'white',
                border: '1px solid #06b6d4',
                zIndex: 60,
              };
              
              if (handle.includes('n')) handleStyle.top = '-5px';
              if (handle.includes('s')) handleStyle.bottom = '-5px';
              if (handle.includes('e')) handleStyle.right = '-5px';
              if (handle.includes('w')) handleStyle.left = '-5px';

              if (handle === 'n' || handle === 's') {
                handleStyle.left = 'calc(50% - 5px)';
                handleStyle.cursor = 'ns-resize';
              } else if (handle === 'e' || handle === 'w') {
                handleStyle.top = 'calc(50% - 5px)';
                handleStyle.cursor = 'ew-resize';
              } else if (handle === 'nw' || handle === 'se') {
                handleStyle.cursor = 'nwse-resize';
              } else {
                handleStyle.cursor = 'nesw-resize';
              }

              return (
                <div 
                  key={handle}
                  onMouseDown={(e) => handleResizeMouseDown(e, handle)}
                  style={handleStyle}
                  className="rounded-sm"
                />
              );
            });
          };

          const hasTapInteraction = isPreviewMode && (
            obj.type === 'hudButton' ||
            props.soundUrl ||
            (props.visualBehaviors && props.visualBehaviors.some((b: any) => b.trigger === 'onTap')) ||
            (props.scriptCode && (props.scriptEnabled ?? true))
          );
          
          const hasHoverInteraction = isPreviewMode && props.visualBehaviors && props.visualBehaviors.some((b: any) => b.trigger === 'onHoverEnter' || b.trigger === 'onHoverExit');

          const isInteractive = ['hudButton', 'hudEmbed'].includes(obj.type) || hasTapInteraction || hasHoverInteraction;

          const handleOverlayClick = (e: React.MouseEvent) => {
            if (!isPreviewMode) return;
            e.stopPropagation();
            window.dispatchEvent(new CustomEvent(`trigger-tap-${obj.id}`));
          };

          const handleOverlayMouseEnter = () => {
            if (!isPreviewMode) return;
            if (props.cursor && !props.ignoreClicks) {
              document.body.style.cursor = props.cursor;
            } else if (obj.type === 'hudButton' || hasTapInteraction) {
              document.body.style.cursor = 'pointer';
            }
            window.dispatchEvent(new CustomEvent(`trigger-hover-enter-${obj.id}`));
          };

          const handleOverlayMouseLeave = () => {
            if (!isPreviewMode) return;
            if (props.cursor && !props.ignoreClicks) {
              document.body.style.cursor = 'auto';
            } else if (obj.type === 'hudButton' || hasTapInteraction) {
              document.body.style.cursor = 'auto';
            }
            window.dispatchEvent(new CustomEvent(`trigger-hover-exit-${obj.id}`));
          };

          const computedStyle = getOverlayStyle(obj, parentProjected);
          const activeStyle: React.CSSProperties = {
            ...computedStyle,
            pointerEvents: !isPreviewMode ? 'auto' : (isInteractive ? 'auto' : 'none'),
            border: !isPreviewMode 
              ? (isSelected ? '2px solid #06b6d4' : (computedStyle.border || '1px dashed rgba(255, 255, 255, 0.25)')) 
              : computedStyle.border,
            outline: (!isPreviewMode && isSelected) ? '2px solid rgba(6, 182, 212, 0.5)' : undefined,
            boxShadow: (!isPreviewMode && isSelected) ? '0 0 10px rgba(6, 182, 212, 0.5)' : undefined,
          };

          // Filter overlayObjects to find children of this object
          const children = overlayObjects.filter((o: any) => o.parentId === obj.id);

          if (obj.type === 'hudCanvas') {
            return (
              <HUDCanvas key={obj.id} obj={obj} isPreviewMode={isPreviewMode}>
                <HUDElementBehaviorListener obj={obj} isPreviewMode={isPreviewMode} />
                {renderResizeHandles()}
                {children.map((child: any) => renderOverlayObject(child))}
              </HUDCanvas>
            );
          }

          if (obj.type === 'hudText') {
            const textGradientStyle: React.CSSProperties = props.useGradient ? {
              backgroundImage: `linear-gradient(${props.gradientDirection || 'to right'}, ${props.gradientColorStart || '#06b6d4'}, ${props.gradientColorEnd || '#3b82f6'})`,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            } : (props.textTextureUrl ? {
              backgroundImage: `url(${props.textTextureUrl})`,
              backgroundSize: 'cover',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            } : {});

            const textStrokeStyle: React.CSSProperties = props.textStrokeWidth ? {
              WebkitTextStroke: `${props.textStrokeWidth}px ${props.textStrokeColor || '#000000'}`,
            } : {};

            return (
              <div 
                key={obj.id} 
                id={obj.id}
                className={animClass}
                style={{ 
                  ...activeStyle, 
                  color: (props.useGradient || props.textTextureUrl) ? undefined : (props.color || settings.themeTextColor || '#fff'), 
                  fontSize: `${props.fontSize || 24}px`,
                  fontFamily: props.fontFamily || settings.themeFontFamily || 'sans-serif',
                  fontWeight: props.fontWeight || 'normal',
                  letterSpacing: props.letterSpacing !== undefined ? `${props.letterSpacing}px` : 'normal',
                  textAlign: props.textAlign || 'left',
                  whiteSpace: props.whiteSpace || 'pre-wrap',
                  lineHeight: props.lineHeight !== undefined ? `${props.lineHeight}` : 'normal',
                  textTransform: props.textTransform || 'none',
                  textDecoration: props.textDecoration || 'none',
                  fontStyle: props.fontStyle || 'normal',
                  cursor: !isPreviewMode ? 'move' : (hasTapInteraction ? 'pointer' : 'default'),
                  alignItems: props.textAlign === 'center' ? 'center' : (props.textAlign === 'right' ? 'flex-end' : (props.textAlign === 'justify' ? 'stretch' : 'flex-start')),
                  justifyContent: 'center',
                  animationDuration: props.animationDuration ? `${props.animationDuration}s` : undefined,
                  animationDelay: props.animationDelay ? `${props.animationDelay}s` : undefined,
                  ...textGradientStyle,
                  ...textStrokeStyle,
                }}
                onMouseDown={handleMouseDown}
                onClick={handleOverlayClick}
                onMouseEnter={handleOverlayMouseEnter}
                onMouseLeave={handleOverlayMouseLeave}
              >
                <HUDElementBehaviorListener obj={obj} isPreviewMode={isPreviewMode} />
                {renderResizeHandles()}
                {renderIconAndText(props.text || 'Text', props)}
                {children.map((child: any) => renderOverlayObject(child))}
              </div>
            );
          }

          if (obj.type === 'hudButton') {
            const currentShape = props.shape || props.hudShape || 'rectangle';
            const currentBorderWidth = props.borderWidth !== undefined ? props.borderWidth : (props.borderSize !== undefined ? props.borderSize : 0);
            return (
              <button 
                key={obj.id} 
                id={obj.id}
                className={animClass}
                style={{ 
                  ...activeStyle, 
                  backgroundColor: props.color || settings.themePrimaryColor || '#3b82f6', 
                  color: props.textColor || settings.themeTextColor || '#fff', 
                  padding: currentShape === 'circle' ? '0px' : `${props.paddingY || 8}px ${props.paddingX || 16}px`, 
                  borderRadius: currentShape === 'circle' 
                    ? '9999px' 
                    : currentShape === 'pill' 
                      ? '9999px' 
                      : (props.borderRadius !== undefined ? `${props.borderRadius}px` : (settings.themeBorderRadius !== undefined ? `${settings.themeBorderRadius}px` : '8px')),
                  border: activeStyle.border || (currentBorderWidth > 0 
                    ? `${currentBorderWidth}px solid ${props.borderColor || '#ffffff'}` 
                    : (settings.themeBorderColor ? `1px solid ${settings.themeBorderColor}` : 'none')),
                  aspectRatio: currentShape === 'circle' ? '1 / 1' : undefined,
                  cursor: isPreviewMode ? 'pointer' : 'move',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 'bold',
                }}
                onMouseDown={handleMouseDown}
                onClick={(e) => {
                  handleOverlayClick(e);
                  if (isPreviewMode && props.url) {
                    window.open(props.url, '_blank');
                  }
                }}
                onMouseEnter={handleOverlayMouseEnter}
                onMouseLeave={handleOverlayMouseLeave}
              >
                <HUDElementBehaviorListener obj={obj} isPreviewMode={isPreviewMode} />
                {renderResizeHandles()}
                {renderIconAndText(props.text || 'Button', props)}
                {children.map((child: any) => renderOverlayObject(child))}
              </button>
            );
          }

          if (obj.type === 'hudImage') {
            const currentShape = props.shape || props.hudShape || 'rectangle';
            const currentBorderWidth = props.borderWidth !== undefined ? props.borderWidth : (props.borderSize !== undefined ? props.borderSize : 0);
            const imgSrc = props.imageUrl || props.textureUrl || props.url || props.thumbnail || '';
            const fitMode = props.objectFit || (props.hudShape === 'circle' ? 'cover' : 'contain');

            return (
              <div 
                key={obj.id} 
                id={obj.id}
                className={animClass}
                style={{ 
                  ...activeStyle, 
                  overflow: 'hidden',
                  borderRadius: currentShape === 'circle' 
                    ? '9999px' 
                    : currentShape === 'pill' 
                      ? '9999px' 
                      : (props.borderRadius !== undefined ? `${props.borderRadius}px` : (settings.themeBorderRadius !== undefined ? `${settings.themeBorderRadius}px` : '8px')),
                  border: activeStyle.border || (currentBorderWidth > 0 
                    ? `${currentBorderWidth}px solid ${props.borderColor || '#ffffff'}` 
                    : 'none'),
                  aspectRatio: currentShape === 'circle' ? '1 / 1' : undefined,
                  cursor: !isPreviewMode ? 'move' : (hasTapInteraction ? 'pointer' : 'default'),
                  background: props.backgroundColor || 'transparent'
                }}
                onMouseDown={handleMouseDown}
                onClick={handleOverlayClick}
                onMouseEnter={handleOverlayMouseEnter}
                onMouseLeave={handleOverlayMouseLeave}
              >
                <HUDElementBehaviorListener obj={obj} isPreviewMode={isPreviewMode} />
                {renderResizeHandles()}
                {imgSrc ? (
                  <img 
                    src={imgSrc}
                    alt={obj.name}
                    className={`w-full h-full ${fitMode === 'cover' ? 'object-cover' : 'object-contain'} select-none pointer-events-none transition-transform duration-200`}
                    draggable={false}
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = 'none';
                      const fallback = e.currentTarget.parentElement?.querySelector('.hud-image-fallback') as HTMLElement | null;
                      if (fallback) fallback.style.display = 'flex';
                    }}
                  />
                ) : null}
                <div 
                  className="hud-image-fallback w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-indigo-950 p-2 text-center"
                  style={{ display: imgSrc ? 'none' : 'flex' }}
                >
                  <Sparkles size={20} className="text-cyan-400 mb-1 animate-pulse" />
                  <span className="text-[10px] font-mono font-bold text-cyan-200 truncate w-full px-1">
                    {obj.name}
                  </span>
                </div>
                {children.map((child: any) => renderOverlayObject(child))}
              </div>
            );
          }

          if (obj.type === 'hudEmbed') {
            const showBorder = props.borderEnabled ?? true;
            const showAddressBar = props.showAddressBar ?? true;
            return (
              <div 
                key={obj.id} 
                id={obj.id}
                className={animClass}
                style={{ 
                  ...activeStyle, 
                  backgroundColor: 'transparent',
                  overflow: 'visible', // Changed to visible for resize handles
                  border: 'none',
                  cursor: !isPreviewMode ? 'move' : 'default',
                  position: activeStyle.position || 'absolute',
                }}
                onMouseDown={handleMouseDown}
              >
                <HUDElementBehaviorListener obj={obj} isPreviewMode={isPreviewMode} />
                {renderResizeHandles()}
                <div 
                  className="w-full h-full flex flex-col"
                  style={{
                    backgroundColor: '#111', 
                    borderRadius: `${props.borderRadius || 12}px`,
                    overflow: 'hidden',
                    border: (!isPreviewMode && isSelected) ? activeStyle.border : (showBorder ? `2px solid ${props.borderColor || '#2563eb'}` : (activeStyle.border || 'none')),
                    boxShadow: '0 10px 25px -5px rgba(0,0,0,0.5)',
                  }}
                >
                  {showAddressBar && (
                  <div className="bg-[#1a1a1a] px-3 py-1.5 flex items-center justify-between border-b border-[#222] select-none text-[10px] text-gray-400 font-mono shrink-0 z-10">
                    <div className="flex items-center gap-1.5 overflow-hidden flex-1 mr-2">
                      <Globe size={12} className="text-cyan-400 shrink-0 animate-pulse" />
                      <span className="truncate text-[10px] font-medium text-gray-300">{props.url || 'No URL'}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isPreviewMode && (
                        <button 
                          onClick={() => window.open(props.url || 'https://wikipedia.org', '_blank')}
                          className="hover:bg-[#333] p-0.5 rounded text-gray-400 hover:text-white transition-colors cursor-pointer"
                          title="Open in new tab"
                        >
                          <ExternalLink size={10} />
                        </button>
                      )}
                      <div className="w-2.5 h-2.5 rounded-full bg-[#10b981]" title="Connected"></div>
                      
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          updateObject(obj.id, { visible: false });
                        }}
                        className="hover:bg-red-600/80 hover:text-white p-0.5 rounded text-gray-400 transition-colors cursor-pointer flex items-center justify-center ml-1"
                        title="Hide / Close Embed"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  </div>
                )}

                {!showAddressBar && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      updateObject(obj.id, { visible: false });
                    }}
                    className="absolute top-2.5 right-2.5 z-30 bg-[#111]/90 hover:bg-red-600 hover:border-red-500 border border-[#333] text-gray-300 hover:text-white w-6 h-6 rounded-full flex items-center justify-center shadow-lg transition-all cursor-pointer select-none"
                    title="Hide / Close Embed"
                  >
                    <X size={12} />
                  </button>
                )}
                
                <div className="flex-1 w-full h-full relative bg-white overflow-hidden min-h-0">
                  <iframe 
                    key={props.url || 'default-embed'}
                    src={props.url || 'https://wikipedia.org'} 
                    title={obj.name}
                    className="absolute inset-0 w-full h-full border-none"
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
                    referrerPolicy="no-referrer"
                  />
                  {!isPreviewMode && (
                    <div className="absolute inset-0 bg-transparent pointer-events-auto cursor-move" />
                  )}
                </div>
                </div>
                {children.map((child: any) => renderOverlayObject(child))}
              </div>
            );
          }

          if (obj.type === 'youtube') {
            return (
              <OverlayYoutubePlayer
                key={obj.id}
                obj={obj}
                isPreviewMode={isPreviewMode}
                activeStyle={activeStyle}
                animClass={animClass}
                handleMouseDown={handleMouseDown}
                renderResizeHandles={renderResizeHandles}
                isSelected={isSelected}
                children={children}
                updateObject={updateObject}
                renderOverlayObject={renderOverlayObject}
              />
            );
          }

          return null;
        };

        const rootOverlayObjects = overlayObjects.filter((obj: any) => {
          if (!obj.parentId) return true;
          const parentObj = useEditorStore.getState().objects[obj.parentId];
          if (!parentObj) return true;
          const parentIs2D = ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed', 'youtube'].includes(parentObj.type);
          return !parentIs2D;
        });

        return rootOverlayObjects.map((obj: any) => renderOverlayObject(obj));
      })()}
      </div>

      {activeSnapLines.map((line, i) => (
        <div
          key={i}
          className="absolute bg-cyan-400 pointer-events-none z-50 shadow-[0_0_4px_#22d3ee]"
          style={{
            left: line.type === 'v' ? `${line.coord}px` : 0,
            right: line.type === 'v' ? undefined : 0,
            top: line.type === 'h' ? `${line.coord}px` : 0,
            bottom: line.type === 'h' ? undefined : 0,
            width: line.type === 'v' ? '1.5px' : '100%',
            height: line.type === 'h' ? '1.5px' : '100%',
          }}
        />
      ))}

      {(() => {
        const activeId = draggingObj?.id || resizingObj?.id;
        if (!activeId) return null;
        const activeElement = document.getElementById(activeId);
        if (!activeElement) return null;
        
        const parentElement = activeElement.parentElement;
        if (!parentElement) return null;

        const activeRect = activeElement.getBoundingClientRect();
        const parentRect = parentElement.getBoundingClientRect();

        // Calculate relative coordinates in pixels
        const left = Math.round(activeRect.left - parentRect.left);
        const top = Math.round(activeRect.top - parentRect.top);
        const right = Math.round(parentRect.right - activeRect.right);
        const bottom = Math.round(parentRect.bottom - activeRect.bottom);
        const width = Math.round(activeRect.width);
        const height = Math.round(activeRect.height);

        return (
          <div className="absolute inset-0 pointer-events-none z-[9999]">
            {/* Center alignment guidelines */}
            {Math.abs((left + width / 2) - parentRect.width / 2) < 6 && (
              <div 
                className="absolute top-0 bottom-0 border-l-2 border-dashed border-emerald-400 z-40 shadow-[0_0_8px_#34d399]" 
                style={{ left: `${left + width / 2}px` }}
              />
            )}
            {Math.abs((top + height / 2) - parentRect.height / 2) < 6 && (
              <div 
                className="absolute left-0 right-0 border-t-2 border-dashed border-emerald-400 z-40 shadow-[0_0_8px_#34d399]" 
                style={{ top: `${top + height / 2}px` }}
              />
            )}

            {/* Tracking Crosshair Lines */}
            <div 
              className="absolute border-l border-dashed border-cyan-400/40 z-10" 
              style={{ left: `${left + width / 2}px`, top: 0, bottom: 0 }} 
            />
            <div 
              className="absolute border-t border-dashed border-cyan-400/40 z-10" 
              style={{ top: `${top + height / 2}px`, left: 0, right: 0 }} 
            />

            {/* Snap-to-grid dot markers (grid divisions) */}
            <div className="absolute inset-0 opacity-40 pointer-events-none">
              {Array.from({ length: 9 }).map((_, idx) => {
                const row = Math.floor(idx / 3) + 1;
                const col = (idx % 3) + 1;
                const markerX = col * 25; // 25%, 50%, 75%
                const markerY = row * 25; // 25%, 50%, 75%
                const isNearIntersection = 
                  Math.abs((left + width / 2) - (parentRect.width * markerX / 100)) < 15 &&
                  Math.abs((top + height / 2) - (parentRect.height * markerY / 100)) < 15;

                return (
                  <div 
                    key={idx} 
                    className={`absolute w-2 h-2 rounded-full border transition-all duration-150 ${
                      isNearIntersection 
                        ? 'border-cyan-400 bg-cyan-400 shadow-[0_0_6px_#22d3ee] scale-125' 
                        : 'border-cyan-500/30 bg-cyan-950/20'
                    }`}
                    style={{
                      left: `${markerX}%`,
                      top: `${markerY}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                  />
                );
              })}
            </div>

            {/* Outline around active HUD object */}
            <div 
              className="absolute border border-dashed border-pink-500 shadow-[0_0_8px_rgba(236,72,153,0.4)]"
              style={{
                left: `${left}px`,
                top: `${top}px`,
                width: `${width}px`,
                height: `${height}px`
              }}
            >
              {/* Dimensions Tooltip */}
              <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-pink-600 text-white text-[9px] font-mono px-1.5 py-0.5 rounded shadow border border-pink-400/30 whitespace-nowrap z-50">
                {width} × {height} px
              </div>
            </div>

            {/* Left Edge Tracker */}
            <div 
              className="absolute border-t border-dashed border-pink-500/60"
              style={{
                left: 0,
                top: `${top + height / 2}px`,
                width: `${left}px`,
                height: 0
              }}
            >
              {left > 15 && (
                <div className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 bg-[#1c1917]/95 border border-pink-500/40 text-pink-400 text-[8px] font-mono px-1 rounded-sm shadow">
                  {left}px
                </div>
              )}
            </div>

            {/* Right Edge Tracker */}
            <div 
              className="absolute border-t border-dashed border-pink-500/60"
              style={{
                left: `${left + width}px`,
                top: `${top + height / 2}px`,
                width: `${right}px`,
                height: 0
              }}
            >
              {right > 15 && (
                <div className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 bg-[#1c1917]/95 border border-pink-500/40 text-pink-400 text-[8px] font-mono px-1 rounded-sm shadow">
                  {right}px
                </div>
              )}
            </div>

            {/* Top Edge Tracker */}
            <div 
              className="absolute border-l border-dashed border-pink-500/60"
              style={{
                left: `${left + width / 2}px`,
                top: 0,
                width: 0,
                height: `${top}px`
              }}
            >
              {top > 15 && (
                <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 bg-[#1c1917]/95 border border-pink-500/40 text-pink-400 text-[8px] font-mono px-1 rounded-sm shadow">
                  {top}px
                </div>
              )}
            </div>

            {/* Bottom Edge Tracker */}
            <div 
              className="absolute border-l border-dashed border-pink-500/60"
              style={{
                left: `${left + width / 2}px`,
                top: `${top + height}px`,
                width: 0,
                height: `${bottom}px`
              }}
            >
              {bottom > 15 && (
                <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 bg-[#1c1917]/95 border border-pink-500/40 text-pink-400 text-[8px] font-mono px-1 rounded-sm shadow">
                  {bottom}px
                </div>
              )}
            </div>
          </div>
        );
      })()}

      <HotspotCardOverlay />
    </div>
  );
}

function HotspotCardOverlay() {
  const activeHotspotCard = useEditorStore(state => state.activeHotspotCard);
  const setActiveHotspotCard = useEditorStore(state => state.setActiveHotspotCard);

  if (!activeHotspotCard) return null;

  const color = activeHotspotCard.color || '#06b6d4';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 pointer-events-auto bg-black/50 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          className="w-full max-w-md bg-[#121215]/95 border border-white/20 rounded-2xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.9)] backdrop-blur-2xl relative overflow-hidden select-none"
        >
          {/* Top colored highlight accent */}
          <div className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: color, boxShadow: `0 0 15px ${color}` }} />

          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-xl border border-white/10 bg-white/5" style={{ color }}>
                <Sparkles size={22} />
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-cyan-400 font-extrabold block">
                  Interactive AR Hotspot
                </span>
                <h3 className="text-xl font-bold text-white tracking-tight leading-snug">{activeHotspotCard.title}</h3>
              </div>
            </div>
            <button
              onClick={() => setActiveHotspotCard(null)}
              className="p-1.5 rounded-full hover:bg-white/10 text-white/60 hover:text-white transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          {activeHotspotCard.mediaUrl && (
            <div className="mb-4 rounded-xl overflow-hidden border border-white/10 max-h-52 bg-black/60">
              <img src={activeHotspotCard.mediaUrl} alt={activeHotspotCard.title} className="w-full h-full object-cover" />
            </div>
          )}

          <p className="text-sm text-gray-200 leading-relaxed font-sans mb-6">
            {activeHotspotCard.description}
          </p>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
            <GlassButton variant="default" size="sm" onClick={() => setActiveHotspotCard(null)}>
              Close
            </GlassButton>

            {activeHotspotCard.buttonUrl && (
              <GlassButton
                variant="cyan"
                size="sm"
                icon={<ExternalLink size={14} />}
                iconPosition="right"
                onClick={() => {
                  window.open(activeHotspotCard.buttonUrl, '_blank', 'noopener,noreferrer');
                }}
              >
                {activeHotspotCard.buttonText || 'Learn More'}
              </GlassButton>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
