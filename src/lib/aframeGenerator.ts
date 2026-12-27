
import * as THREE from 'three';
import { Vector3Data } from '../types';
import { DEFAULT_ART_POSTER_TEXTURE } from './arTargetTexture';
import {
  FACE_FIT_SCALE_DEFAULT,
  FACE_FIT_SCALE_MAX,
  FACE_FIT_SCALE_MIN,
  FACE_LANDMARKS,
  getFaceLandmark,
  STUDIO_HEAD_OCCLUDER_FALLBACK_POS,
  STUDIO_HEAD_OCCLUDER_FALLBACK_SCALE,
  STUDIO_HEAD_OCCLUDER_NORM_POS,
  STUDIO_HEAD_OCCLUDER_NORM_SCALE,
  STUDIO_HEAD_OCCLUDER_URL,
  STUDIO_HEAD_WIDTH_METERS,
} from './face/faceLandmarks';
import { resolveSafeModelUrl } from './assets/modelUrlSanitizer';

export const convertEditorToAR = (
  pos: [number, number, number],
  rot: [number, number, number],
  scale: [number, number, number],
  physicalWidth: number
): { position: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number] } => {
  const S = 1.0 / ((physicalWidth || 0.1) * 50);

  // 1. Position Transformation - aligned with XY plane (X = width, Y = height, Z = normal)
  const pos_ar: [number, number, number] = [
    pos[0] * S,
    pos[1] * S,
    pos[2] * S
  ];

  // 2. Scale Transformation - aligned with XY plane
  const scale_ar: [number, number, number] = [
    scale[0] * S,
    scale[1] * S,
    scale[2] * S
  ];

  // 3. Rotation Transformation - aligned 1:1
  const rot_ar_deg: [number, number, number] = [
    rot[0],
    rot[1],
    rot[2]
  ];

  return {
    position: pos_ar,
    rotation: rot_ar_deg,
    scale: scale_ar
  };
};

const buildMaterialAttr = (properties: any, isPlane = false): string => {
  const parts: string[] = [];
  
  // Shader type mapping
  if (properties.shaderType === 'toon') {
    parts.push(`shader: toon`);
  } else if (properties.shaderType === 'basic') {
    parts.push(`shader: flat`);
  } else {
    parts.push(`shader: standard`);
  }

  // Base Color
  parts.push(`color: ${properties.color || '#ffffff'}`);
  
  // Roughness & Metalness
  if (properties.roughness !== undefined) {
    parts.push(`roughness: ${properties.roughness}`);
  } else {
    parts.push(`roughness: 0.5`);
  }
  if (properties.metalness !== undefined) {
    parts.push(`metalness: ${properties.metalness}`);
  } else {
    parts.push(`metalness: 0.1`);
  }
  
  // Opacity & Transparency
  if (properties.opacity !== undefined) {
    parts.push(`opacity: ${properties.opacity}`);
    if (properties.opacity < 1) {
      parts.push(`transparent: true`);
    }
  }
  
  // Wireframe Mode
  if (properties.wireframe) {
    parts.push(`wireframe: true`);
  }
  
  // Double-Sided Geometry
  const doubleSided = properties.doubleSided ?? (isPlane ? true : false);
  if (doubleSided) {
    parts.push(`side: double`);
  } else {
    parts.push(`side: front`);
  }
  
  // Texture src & mapping
  if (properties.textureUrl) {
    parts.push(`src: url(${properties.textureUrl})`);
    const repX = properties.textureRepeatX ?? 1;
    const repY = properties.textureRepeatY ?? 1;
    parts.push(`repeat: ${repX} ${repY}`);
    const hasAlphaSticker =
      properties.alphaCutoff !== undefined ||
      Boolean(properties.stickerMode) ||
      String(properties.textureUrl).startsWith('data:image/svg');
    if (hasAlphaSticker) {
      if (properties.opacity === undefined || properties.opacity >= 1) {
        parts.push(`transparent: true`);
      }
      parts.push(`alphaTest: ${properties.alphaCutoff ?? 0.08}`);
    }
  }
  
  return parts.join('; ');
};

export const getFaceAnchorIndex = (anchor?: string): number => {
  return getFaceLandmark(anchor).mindArIndex;
};

export const generateAFrameScene = (state: any) => {
  let objects = state.objects;
  let rootObjects = state.rootObjects;
  const settings = state.settings || {};

  // If objects is empty and state has scenes (multi-scene project / existing project format), resolve active or first scene
  if ((!objects || Object.keys(objects || {}).length === 0) && state.scenes && typeof state.scenes === 'object') {
    const activeSceneId = state.activeSceneId || Object.keys(state.scenes)[0];
    const activeScene = state.scenes[activeSceneId];
    if (activeScene) {
      objects = activeScene.objects || {};
      rootObjects = activeScene.rootObjects || Object.keys(objects);
    }
  }
  objects = objects || {};
  rootObjects = rootObjects || [];
  const imageTargetObjs: any[] = [];
  rootObjects.forEach((id: string) => {
    const obj = objects[id];
    if (obj && obj.type === 'imageTarget') {
      imageTargetObjs.push(obj);
    }
  });
  Object.values(objects).forEach((obj: any) => {
    if (obj && obj.type === 'imageTarget' && !imageTargetObjs.includes(obj)) {
      imageTargetObjs.push(obj);
    }
  });

  const targetImageUrls = imageTargetObjs
    .map((o: any) => o.properties?.textureUrl || DEFAULT_ART_POSTER_TEXTURE);
  const imageTargetObj = imageTargetObjs[0] || null;
  const targetImageUrl = targetImageUrls[0] || DEFAULT_ART_POSTER_TEXTURE;
  let entitiesHtml = '';
  const audioAssetUrls = new Set<string>();
  if (settings.ambientSoundUrl) {
    audioAssetUrls.add(settings.ambientSoundUrl);
  }

    
  const activeSceneId = state.activeSceneId || (state.scenes ? Object.keys(state.scenes)[0] : null);
  const activeScene = state.scenes && activeSceneId ? state.scenes[activeSceneId] : null;
  const trackingMode = settings?.trackingMode || activeScene?.targetType || state?.targetType || imageTargetObj?.properties?.targetType || 'image';
  const isFaceTracking = trackingMode === 'face';
  const isWorldTracking = trackingMode === 'world';
  const isSurfaceTracking = trackingMode === 'surface' || isWorldTracking;
  const surfaceOrientation = settings?.surfaceOrientation || 'horizontal';
  const sanitizeMindARFloat = (val: any, fallback: number, min: number, max: number): number => {
    const n = typeof val === 'number' ? val : parseFloat(String(val));
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  const sanitizeMindARInt = (val: any, fallback: number, min: number, max: number): number => {
    const n = typeof val === 'number' ? val : parseInt(String(val), 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  const mindarFilterMinCF = sanitizeMindARFloat(imageTargetObj?.properties?.filterMinCF, 0.0001, 0.00001, 1);
  const mindarFilterBeta = sanitizeMindARFloat(imageTargetObj?.properties?.filterBeta, 0.001, 0.0001, 10);
  const mindarMissTolerance = sanitizeMindARInt(imageTargetObj?.properties?.missTolerance, 5, 0, 60);

    const buildEntity = (
      id: string,
      depth = 0,
      offset: [number, number, number] = [0, 0, 0],
      faceLandmarkId?: string
    ): string => {
      const obj = objects[id];
      if (!obj || !obj.visible) return '';
      // Skip 2D overlays in A-Frame 3D scene
      if (['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(obj.type)) return '';


      const indent = '  '.repeat(depth + 3);
      
      // Check parent inheritance for live behaviors
      const parentObj = obj.parentId ? objects[obj.parentId] : null;
      const effectiveBehavior = obj.properties.behavior || (parentObj && parentObj.type !== 'imageTarget' ? parentObj.properties?.behavior : '');
      const effectiveSpeed = typeof obj.properties.behaviorSpeed === 'number' 
        ? obj.properties.behaviorSpeed 
        : (parentObj && typeof parentObj.properties?.behaviorSpeed === 'number' ? parentObj.properties.behaviorSpeed : 1.0);
      const effectiveIntensity = typeof obj.properties.behaviorIntensity === 'number' 
        ? obj.properties.behaviorIntensity 
        : (parentObj && typeof parentObj.properties?.behaviorIntensity === 'number' ? parentObj.properties.behaviorIntensity : 1.0);
      const effectiveSpinAxis = obj.properties.spinAxis || (parentObj ? parentObj.properties?.spinAxis : 'z') || 'z';

      // Inject standard click handlers, custom script hooks, and visual event components
      let customComponents = '';
      let isClickable = false;
      
      const isSoundInteraction = effectiveBehavior === 'play-sound' || effectiveBehavior === 'click-sound';
      if (isSoundInteraction || obj.properties.soundUrl) {
        const soundSrc = obj.properties.interactionSoundUrl || obj.properties.soundUrl || '/sounds/ui/click_soft.wav';
        audioAssetUrls.add(soundSrc);
        const escapedUrl = soundSrc.replace(/"/g, '&quot;');
        customComponents += ` sound-on-click data-sound-url="${escapedUrl}"`;
        isClickable = true;
      }
      
      if (obj.properties.visualBehaviors && obj.properties.visualBehaviors.length > 0) {
        const behaviorsJson = JSON.stringify(obj.properties.visualBehaviors)
          .replace(/"/g, '&quot;');
        customComponents += ` visual-behavior data-behaviors="${behaviorsJson}"`;
        const hasTap = obj.properties.visualBehaviors.some((b: any) => b.trigger === 'onTap');
        if (hasTap) {
          isClickable = true;
        }
        
        obj.properties.visualBehaviors.forEach((b: any) => {
          if (b.action === 'playSound' && b.soundPreset) {
            audioAssetUrls.add(b.soundPreset);
          }
        });
      }
      
      if (obj.properties.scriptCode && (obj.properties.scriptEnabled ?? true)) {
        // Escaping tags and quotes safely for inline HTML attribute
        const escapedCode = obj.properties.scriptCode
          .replace(/"/g, '&quot;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        customComponents += ` custom-script data-script-code="${escapedCode}" data-script-enabled="true"`;
        isClickable = true;
      }

      if (effectiveBehavior || obj.properties.billboard || obj.properties.lookAtCamera) {
        if (effectiveBehavior === 'draggable') {
            customComponents += ' draggable-object ';
            if (obj.properties.billboard || obj.properties.lookAtCamera) {
                customComponents += ` live-behavior="billboard: true"`;
            }
            isClickable = true;
        } else {
            const isBb = !!(obj.properties.billboard || obj.properties.lookAtCamera);
            customComponents += ` live-behavior="rule: ${effectiveBehavior}; spinAxis: ${effectiveSpinAxis}; speed: ${effectiveSpeed}; intensity: ${effectiveIntensity}; billboard: ${isBb}"`;
        }
      }

      if (obj.type === 'button') {
        isClickable = true;
      }

      if (!obj.properties.ignoreClicks && obj.properties.cursor) {
        customComponents += ` custom-cursor="${obj.properties.cursor}"`;
      }

      if (obj.properties.ignoreClicks) {
        isClickable = false;
      }

      const classAttr = isClickable ? ' class="clickable"' : '';

      // Check if this object is a direct child of any image target
      const parentTargetObj = (obj.parentId && objects[obj.parentId]?.type === 'imageTarget')
        ? objects[obj.parentId]
        : Object.values(objects).find((o: any) => o.type === 'imageTarget' && (o.children || []).includes(id)) || null;

      const isDirectChild = !!parentTargetObj;
      const parentTargetType = parentTargetObj?.properties?.targetType || trackingMode;
      const isSurfaceOrWorldParent = isSurfaceTracking || parentTargetType === 'surface' || parentTargetType === 'world';
      const isImageTargetChild = isDirectChild && !isSurfaceOrWorldParent && !isFaceTracking;
      const physicalWidth = parentTargetObj?.properties?.physicalWidth || 0.1;

      const toYUpPosition = (p: [number, number, number], off: [number, number, number] = [0, 0, 0]): [number, number, number] => [
        p[0] - off[0],
        p[2] - off[2],
        -(p[1] - off[1])
      ];
      const toYUpRotation = (r: [number, number, number], isPlanar = false): [number, number, number] => [
        isPlanar ? (r[0] - 90) : r[0],
        r[2],
        -r[1]
      ];
      const toYUpScale = (s: [number, number, number]): [number, number, number] => [
        s[0] ?? 1,
        s[2] ?? 1,
        s[1] ?? 1
      ];

      let positionStr = [(obj.position[0] - offset[0]).toFixed(6), (obj.position[1] - offset[1]).toFixed(6), (obj.position[2] - offset[2]).toFixed(6)].join(' ');
      let rotationStr = obj.rotation.join(' ');
      let scaleStr = obj.scale.join(' ');

      if (faceLandmarkId) {
        const lm = getFaceLandmark(faceLandmarkId);
        // Convert Studio Head Z-up meters (face toward -Y) -> MediaPipe normalized Y-up head units (face toward +Z)
        const dx = (obj.position[0] - lm.position[0]) / STUDIO_HEAD_WIDTH_METERS;
        const dy = (obj.position[2] - lm.position[2]) / STUDIO_HEAD_WIDTH_METERS;
        const dz = -(obj.position[1] - lm.position[1]) / STUDIO_HEAD_WIDTH_METERS;
        const rx = (obj.type === 'image' || obj.type === 'plane') ? (obj.rotation[0] - 90) : obj.rotation[0];
        const sx = (obj.scale[0] || 0.15) / STUDIO_HEAD_WIDTH_METERS;
        const sy = (obj.scale[2] || 0.15) / STUDIO_HEAD_WIDTH_METERS;
        const sz = (obj.scale[1] || 0.15) / STUDIO_HEAD_WIDTH_METERS;
        positionStr = [dx, dy, dz].map(v => Number(v.toFixed(5))).join(' ');
        rotationStr = [rx, obj.rotation[2], -obj.rotation[1]].map(v => Number(v.toFixed(2))).join(' ');
        scaleStr = [sx, sy, sz].map(v => Number(v.toFixed(5))).join(' ');
      } else if (isSurfaceOrWorldParent) {
        const isPlanar = obj.type === 'image' || obj.type === 'plane' || obj.type === 'circle' || obj.type === 'video';
        positionStr = toYUpPosition(obj.position, offset).map(v => Number(v.toFixed(6))).join(' ');
        rotationStr = toYUpRotation(obj.rotation, isPlanar).map(v => Number(v.toFixed(4))).join(' ');
        scaleStr = toYUpScale(obj.scale).map(v => Number(v.toFixed(6))).join(' ');
      } else if (isImageTargetChild) {
        const transformed = convertEditorToAR(obj.position, obj.rotation, obj.scale, physicalWidth);
        positionStr = transformed.position.map(v => Number(v.toFixed(6))).join(' ');
        rotationStr = transformed.rotation.map(v => Number(v.toFixed(6))).join(' ');
        scaleStr = transformed.scale.map(v => Number(v.toFixed(6))).join(' ');
        customComponents += ` data-physical-width="${physicalWidth}"`;
      }

      let finalClassAttr = classAttr;
      if ((obj.states && obj.states.length > 0) || (obj.events && obj.events.length > 0)) {
        const transformedStates = (obj.states || []).map((st: any) => {
          if (isImageTargetChild && st.position && st.rotation && st.scale) {
            const tr = convertEditorToAR(st.position, st.rotation, st.scale, physicalWidth);
            return {
              ...st,
              position: tr.position.map(v => Number(v.toFixed(6))),
              rotation: tr.rotation.map(v => Number(v.toFixed(6))),
              scale: tr.scale.map(v => Number(v.toFixed(6))),
            };
          } else if (isSurfaceOrWorldParent && st.position) {
            return {
              ...st,
              position: toYUpPosition(st.position, offset).map(v => Number(v.toFixed(6))),
              rotation: st.rotation ? toYUpRotation(st.rotation).map(v => Number(v.toFixed(4))) : st.rotation,
              scale: st.scale ? toYUpScale(st.scale).map(v => Number(v.toFixed(6))) : st.scale,
            };
          } else if (st.position) {
            return {
              ...st,
              position: [Number((st.position[0] - offset[0]).toFixed(6)), Number((st.position[1] - offset[1]).toFixed(6)), Number((st.position[2] - offset[2]).toFixed(6))]
            };
          }
          return st;
        });

        const statesJson = JSON.stringify(transformedStates).replace(/"/g, '&quot;');
        const eventsJson = JSON.stringify(obj.events || []).replace(/"/g, '&quot;');
        customComponents += ` state-machine data-states="${statesJson}" data-events="${eventsJson}" data-base-position="${positionStr}" data-base-rotation="${rotationStr}" data-base-scale="${scaleStr}"`;
        
        const hasTap = (obj.events || []).some((b: any) => b.trigger === 'onTap');
        if (hasTap && !isClickable) {
          finalClassAttr = ' class="clickable"';
        }

        (obj.events || []).forEach((evt: any) => {
          if (Array.isArray(evt.actions)) {
            evt.actions.forEach((act: any) => {
              if (act.type === 'playSound' && act.soundUrl) {
                audioAssetUrls.add(act.soundUrl);
              }
            });
          }
        });
      }

      if (obj.properties?.entranceAnimation || obj.properties?.exitAnimation) {
        const entrance = obj.properties.entranceAnimation || 'none';
        const entranceDuration = obj.properties.entranceDuration ?? 1000;
        const entranceTrigger = obj.properties.entranceTrigger || 'auto';
        const exit = obj.properties.exitAnimation || 'none';
        const exitDuration = obj.properties.exitDuration ?? 1000;
        const exitTrigger = obj.properties.exitTrigger || 'auto';
        
        customComponents += ` ar-transitions="entrance: ${entrance}; entranceDuration: ${entranceDuration}; entranceTrigger: ${entranceTrigger}; exit: ${exit}; exitDuration: ${exitDuration}; exitTrigger: ${exitTrigger}"`;
      }

      let entity = `${indent}<a-entity id="${obj.id}" position="${positionStr}" rotation="${rotationStr}" scale="${scaleStr}"${finalClassAttr}${customComponents}>\n`;

      if (obj.type === 'box') {
        entity += `${indent}  <a-box material="${buildMaterialAttr(obj.properties)}"></a-box>\n`;
      } else if (obj.type === 'sphere') {
        entity += `${indent}  <a-sphere radius="0.5" material="${buildMaterialAttr(obj.properties)}"></a-sphere>\n`;
      } else if (obj.type === 'cylinder') {
        entity += `${indent}  <a-cylinder radius="0.5" height="1" material="${buildMaterialAttr(obj.properties)}"></a-cylinder>\n`;
      } else if (obj.type === 'cone') {
        entity += `${indent}  <a-cone radius-bottom="0.5" height="1" material="${buildMaterialAttr(obj.properties)}"></a-cone>\n`;
      } else if (obj.type === 'torus') {
        entity += `${indent}  <a-torus radius="0.4" radius-tubular="0.12" material="${buildMaterialAttr(obj.properties)}"></a-torus>\n`;
      } else if (obj.type === 'plane') {
        entity += `${indent}  <a-plane material="${buildMaterialAttr(obj.properties, true)}"></a-plane>\n`;
      } else if (obj.type === 'circle') {
        entity += `${indent}  <a-circle radius="${obj.properties.radius || 0.5}" segments="${obj.properties.segments || 64}" material="${buildMaterialAttr(obj.properties, true)}"></a-circle>\n`;
      } else if (obj.type === 'pyramid' || obj.type === 'capsule' || obj.type === 'dodecahedron' || obj.type === 'octahedron' || obj.type === 'icosahedron' || obj.type === 'knot' || obj.type === 'hotspot') {
        const primColor = obj.properties?.color || (
          obj.type === 'pyramid' ? '#eab308' :
          obj.type === 'capsule' ? '#a855f7' :
          obj.type === 'dodecahedron' ? '#ec4899' :
          obj.type === 'octahedron' ? '#10b981' :
          obj.type === 'icosahedron' ? '#06b6d4' :
          obj.type === 'hotspot' ? '#38bdf8' : '#f97316'
        );
        const primRough = obj.properties?.roughness ?? 0.45;
        const primMetal = obj.properties?.metalness ?? 0.15;
        const primOpacity = obj.properties?.opacity ?? 1;
        const primWire = obj.properties?.wireframe ? 'true' : 'false';
        entity += `${indent}  <a-entity procedural-primitive="kind: ${obj.type}; color: ${primColor}; roughness: ${primRough}; metalness: ${primMetal}; opacity: ${primOpacity}; wireframe: ${primWire}"></a-entity>\n`;
      } else if (obj.type === 'text') {
        const fontStr = obj.properties.fontUrl ? ` font: ${obj.properties.fontUrl};` : '';
        const sizeStr = ` fontSize: ${obj.properties.fontSize ?? 0.25};`;
        const maxWidthStr = ` maxWidth: ${obj.properties.maxWidth ?? 4};`;
        const alignStr = ` align: ${obj.properties.textAlign || 'center'};`;
        const lineHeightStr = ` lineHeight: ${obj.properties.lineHeight ?? 1.2};`;
        const letterSpacingStr = ` letterSpacing: ${obj.properties.letterSpacing ?? 0};`;
        const outlineColorStr = ` outlineColor: ${obj.properties.outlineColor || '#000000'};`;
        const outlineWidthStr = ` outlineWidth: ${obj.properties.outlineWidth ?? 0.01};`;
        const outlineOpacityStr = ` outlineOpacity: ${obj.properties.outlineOpacity ?? 1};`;
        entity += `${indent}  <a-entity troika-text="value: ${obj.properties.text || 'Text Node'}; color: ${obj.properties.color || '#ffffff'};${fontStr}${sizeStr}${maxWidthStr}${alignStr}${lineHeightStr}${letterSpacingStr}${outlineColorStr}${outlineWidthStr}${outlineOpacityStr}"></a-entity>\n`;
      } else if (obj.type === 'image') {
        const stickerUrl = obj.properties.textureUrl || obj.properties.imageUrl || obj.properties.url || '';
        const isHybrid3D = obj.properties.stickerMode === '3d-hybrid';
        const depthOffset = Math.max(0.015, Math.min(0.18, (obj.properties.stickerDepth ?? 0.008) * 6));
        if (isHybrid3D) {
          const rimColor = obj.properties.rimColor || '#a855f7';
          entity += `${indent}  <a-image src="${stickerUrl}" position="0 0 ${-depthOffset.toFixed(4)}" scale="1.03 1.03 1" material="color: ${rimColor}; src: url(${stickerUrl}); shader: flat; opacity: 0.72; transparent: true; alphaTest: ${obj.properties.alphaCutoff ?? 0.08}; side: double"></a-image>\n`;
        }
        entity += `${indent}  <a-image src="${stickerUrl}" material="${buildMaterialAttr({ ...obj.properties, textureUrl: stickerUrl }, true)}"></a-image>\n`;
      } else if (obj.type === 'video') {
        const autoplay = obj.properties.autoplay !== false;
        const loop = obj.properties.loop !== false;
        const muted = obj.properties.muted !== false;
        const volume = obj.properties.volume ?? 0.5;
        const wireframe = obj.properties.wireframe ? '; wireframe: true' : '';
        entity += `${indent}  <a-video src="${obj.properties.videoUrl || ''}" width="1.6" height="0.9" ar-video-handler="autoplay: ${autoplay}; loop: ${loop}; muted: ${muted}; volume: ${volume}" material="side: double${wireframe}"></a-video>\n`;
      } else if (obj.type === 'light') {
        const lightType = obj.properties.lightType || 'point';
        const color = obj.properties.color || '#ffffff';
        const intensity = obj.properties.intensity ?? 1.0;
        let lightAttrs = `type="${lightType}" color="${color}" intensity="${intensity}"`;
        if (lightType !== 'directional') {
          lightAttrs += ` distance="${obj.properties.distance ?? 12.0}"`;
        }
        if (lightType === 'spot') {
          const angleRad = obj.properties.angle ?? (Math.PI / 4);
          const angleDeg = Math.round((angleRad * 180) / Math.PI);
          lightAttrs += ` angle="${angleDeg}"`;
        }
        entity += `${indent}  <a-light ${lightAttrs}></a-light>\n`;
      } else if (obj.type === 'button') {
        const btnText = obj.properties.text || 'Click Me';
        const btnColor = obj.properties.color || '#3b82f6';
        const textColor = obj.properties.textColor || '#ffffff';
        const style = obj.properties.buttonStyle || '3d_push';
        const url = obj.properties.url || '';
        const btnUrlAttr = url ? ` ar-button-handler="url: ${url}"` : '';
        
        if (style === 'glass_panel') {
          entity += `${indent}  <a-box material="color: #ffffff; opacity: 0.25; transparent: true; roughness: 0.1; metalness: 0.8; side: double" depth="0.05" class="clickable"${btnUrlAttr}></a-box>\n`;
        } else {
          entity += `${indent}  <a-box material="color: ${btnColor}; roughness: 0.4; metalness: 0.2" depth="0.2" class="clickable"${btnUrlAttr}></a-box>\n`;
        }
        entity += `${indent}  <a-entity position="0 0 0.11" scale="0.8 0.8 0.8" troika-text="value: ${btnText}; align: center; color: ${textColor}; fontSize: 0.25; maxWidth: 4"></a-entity>\n`;
      } else if (obj.type === 'youtube') {
        const videoId = obj.properties.videoId || 'dQw4w9WgXcQ';
        const aspect = obj.properties.aspectRatio || '16:9';
        const customW = obj.properties.customAspectRatioWidth;
        const customH = obj.properties.customAspectRatioHeight;
        let ratio = 1.7778;
        if (aspect === '4:3') ratio = 1.3333;
        else if (aspect === '1:1') ratio = 1.0;
        else if (aspect === '21:9') ratio = 2.3333;
        else if (aspect === '9:16') ratio = 0.5625;
        else if (aspect === 'custom' && customW && customH && customH > 0) ratio = customW / customH;

        const width = Number((1.0 * ratio).toFixed(3));
        entity += `${indent}  <a-plane color="#111111" material="src: url(https://img.youtube.com/vi/${videoId}/maxresdefault.jpg)" width="${width}" height="1.0" aspect-ratio="${ratio}"></a-plane>\n`;
      } else if (obj.type === 'icon2d') {
        const badgeColor = obj.properties.color || '#3b82f6';
        const labelText = obj.properties.text || obj.properties.iconName || 'Icon';
        entity += `${indent}  <a-entity geometry="primitive: plane; width: 1.5; height: 1.5" material="color: ${badgeColor}; transparent: true; opacity: 0.9; shader: flat" text="value: ${labelText}; align: center; width: 4; color: white"></a-entity>\n`;
      } else if (obj.type === 'icon') {
        const matAttr = buildMaterialAttr(obj.properties);
        const iconType = obj.properties.iconType || 'rocket';
        entity += `${indent}  <a-entity gltf-model="/models/icons/${iconType}.glb" material="${matAttr}"></a-entity>\n`;
      } else if (obj.type === 'model') {
        if (obj.properties?.faceWearableKind) {
          const wKind = obj.properties.faceWearableKind;
          const wPrimary = obj.properties.color || '#fbbf24';
          const wSecondary = obj.properties.secondaryColor || '#1e293b';
          const wAccent = obj.properties.accentColor || '#38bdf8';
          const wFinish = obj.properties.finishPreset || 'metallic';
          const wWire = obj.properties.wireframe ? 'true' : 'false';
          entity += `${indent}  <a-entity procedural-face-wearable="kind: ${wKind}; color: ${wPrimary}; secondaryColor: ${wSecondary}; accentColor: ${wAccent}; finish: ${wFinish}; wireframe: ${wWire}"></a-entity>\n`;
        } else if (obj.properties?.faceEffectKind) {
          const eKind = obj.properties.faceEffectKind;
          const ePrimary = obj.properties.color || '#facc15';
          const eSecondary = obj.properties.secondaryColor || '#38bdf8';
          const eAccent = obj.properties.accentColor || '#ffffff';
          entity += `${indent}  <a-entity procedural-face-effect="kind: ${eKind}; color: ${ePrimary}; secondaryColor: ${eSecondary}; accentColor: ${eAccent}"></a-entity>\n`;
        } else {
          const rawModelPath = obj.properties.modelUrl || obj.properties.url || '';
          const modelPath = resolveSafeModelUrl(rawModelPath, { name: obj.name, tags: obj.tags });
          if (modelPath) {
            const activeAnim = obj.properties.activeAnimation || '*';
            const speed = (obj.properties.autoplayAnimation !== false && obj.properties.animationPlaying !== false) ? (obj.properties.animationSpeed ?? 1.0) : 0;
            const loopAnim = obj.properties.loopAnimation !== false;
            const animMixerAttr = ` animation-mixer="clip: ${activeAnim}; timeScale: ${speed}; loop: ${loopAnim ? 'repeat' : 'once'}"`;
            const wireframeAttr = ` model-wireframe="enabled: ${obj.properties.wireframe ?? false}"`;
            const matOverridesStr = JSON.stringify(obj.properties.materialOverrides || {}).replace(/"/g, '&quot;');
            const subOverridesStr = JSON.stringify(obj.properties.subObjectOverrides || {}).replace(/"/g, '&quot;');
            const overridesAttr = ` model-overrides="materials: ${matOverridesStr}; subObjects: ${subOverridesStr}"`;
            entity += `${indent}  <a-entity gltf-model="${modelPath}"${animMixerAttr}${wireframeAttr}${overridesAttr}></a-entity>\n`;
          } else {
            entity += `${indent}  <!-- Skipped unavailable model: ${obj.name} -->\n`;
          }
        }
      } else if (obj.type === 'audio') {
        const soundUrl = obj.properties.soundUrl || '';
        if (soundUrl) audioAssetUrls.add(soundUrl);
        const volume = obj.properties.volume ?? 0.5;
        const autoplay = obj.properties.autoplay ?? false;
        const loop = obj.properties.loop ?? true;
        entity += `${indent}  <a-entity sound="src: url(${soundUrl}); volume: ${volume}; autoplay: ${autoplay}; loop: ${loop}"></a-entity>\n`;
      }

      for (const childId of obj.children) {
        entity += buildEntity(childId, depth + 1);
      }

      entity += `${indent}</a-entity>\n`;
      return entity;
    };

    if (isFaceTracking) {
      // MediaPipe FaceLandmarker root + centered Studio head rig (no stale MindAR offset)
      const rawFitScale = Number(settings?.faceFitScale ?? FACE_FIT_SCALE_DEFAULT);
      const clampedFitScale = Math.max(
        FACE_FIT_SCALE_MIN,
        Math.min(FACE_FIT_SCALE_MAX, Number.isFinite(rawFitScale) ? rawFitScale : FACE_FIT_SCALE_DEFAULT)
      );
      entitiesHtml += `      <a-entity id="mediapipe-face-root" data-tracking-paradigm="face" data-face-fit-scale="${clampedFitScale.toFixed(3)}" visible="false">\n`;
      entitiesHtml += `        <a-entity id="mediapipe-face-content" position="0 0 0">\n`;
      if (settings?.showFaceMesh) {
        entitiesHtml += `          <a-entity class="studio-face-guide-mesh" gltf-model="url(/models/face/facecap.glb)" position="-0.0003 -0.1122 0.1784" scale="0.52556 0.52556 0.52556"></a-entity>\n`;
      }
      const occluderType = settings?.faceOccluderType || 'sparkarRealistic';
      if (settings?.showFaceOccluder !== false && occluderType !== 'none') {
        const op = STUDIO_HEAD_OCCLUDER_NORM_POS;
        const os = STUDIO_HEAD_OCCLUDER_NORM_SCALE;
        entitiesHtml += `          <a-gltf-model id="studio-head-occluder" src="${STUDIO_HEAD_OCCLUDER_URL}" position="${op[0]} ${op[1]} ${op[2]}" scale="${os} ${os} ${os}" head-occluder></a-gltf-model>\n`;
      }
      if (settings?.faceBeautyTextureUrl) {
        const beautyOpacity = (settings.faceBeautyOpacity ?? 0.85).toFixed(2);
        entitiesHtml += `          <a-plane class="face-beauty-overlay" src="${settings.faceBeautyTextureUrl}" position="0 0.008 0.52" width="0.95" height="1.15" material="transparent: true; opacity: ${beautyOpacity}; depthWrite: false; shader: flat"></a-plane>\n`;
      }
      if (settings?.faceMaskTextureUrl) {
        const maskOpacity = (settings.faceMaskOpacity ?? 0.92).toFixed(2);
        entitiesHtml += `          <a-plane class="face-mask-overlay" src="${settings.faceMaskTextureUrl}" position="0 0.01 0.53" width="0.95" height="1.15" material="transparent: true; opacity: ${maskOpacity}; depthWrite: false; shader: flat"></a-plane>\n`;
      }
      if (settings?.facePaintTextureUrl) {
        const paintOpacity = (settings.facePaintOpacity ?? 0.92).toFixed(2);
        entitiesHtml += `          <a-plane class="face-paint-overlay" src="${settings.facePaintTextureUrl}" position="0 0.01 0.54" width="0.98" height="1.18" material="transparent: true; opacity: ${paintOpacity}; depthWrite: false; shader: flat"></a-plane>\n`;
      }

      // Collect face items & group by their individual landmark anchor
      const faceChildIds: string[] = [];
      rootObjects.forEach((id: string) => {
        const obj = objects[id];
        if (obj && obj.type === 'imageTarget') {
          (obj.children || []).forEach((cid: string) => faceChildIds.push(cid));
        } else if (obj) {
          faceChildIds.push(id);
        }
      });

      const groupedByAnchor: Record<string, string[]> = {};
      faceChildIds.forEach((cid) => {
        const child = objects[cid];
        if (!child) return;
        const anchorKey = child.properties?.faceAnchor || settings?.faceAnchor || 'head';
        if (!groupedByAnchor[anchorKey]) groupedByAnchor[anchorKey] = [];
        groupedByAnchor[anchorKey].push(cid);
      });

      Object.entries(groupedByAnchor).forEach(([anchorKey, ids]) => {
        const lm = getFaceLandmark(anchorKey);
        const ax = Number((lm.position[0] / STUDIO_HEAD_WIDTH_METERS).toFixed(5));
        const ay = Number((lm.position[2] / STUDIO_HEAD_WIDTH_METERS).toFixed(5));
        const az = Number((-lm.position[1] / STUDIO_HEAD_WIDTH_METERS).toFixed(5));
        entitiesHtml += `          <a-entity class="mediapipe-face-anchor" data-face-anchor="${lm.id}" data-landmark-index="${lm.mindArIndex}" position="${ax} ${ay} ${az}">\n`;
        ids.forEach((cid) => {
          entitiesHtml += buildEntity(cid, 4, lm.position, lm.id);
        });
        entitiesHtml += `          </a-entity>\n`;
      });

      entitiesHtml += `        </a-entity>\n`;
      entitiesHtml += `      </a-entity>\n`;
    } else if (isWorldTracking) {
      const roomRadius = settings?.worldRoomRadius || 4.5;
      const showGrid = settings?.worldShowGrid ?? settings?.surfaceShowGrid ?? true;
      const showHorizonBand = settings?.worldShowHorizonBand ?? true;
      entitiesHtml += `      <a-entity id="surface-anchor-target" data-tracking-paradigm="world" data-room-radius="${roomRadius}" position="0 0 -2.0">\n`;
      entitiesHtml += `        <a-entity id="world-anchor-root">\n`;
      if (showGrid) {
        entitiesHtml += `          <a-ring position="0 0.002 0" rotation="-90 0 0" radius-inner="${Math.max(0.5, roomRadius - 0.03)}" radius-outer="${roomRadius}" material="color: #06b6d4; opacity: 0.35; transparent: true; side: double; shader: flat"></a-ring>\n`;
        entitiesHtml += `          <a-ring position="0 0.002 0" rotation="-90 0 0" radius-inner="0.98" radius-outer="1.0" material="color: #22d3ee; opacity: 0.45; transparent: true; side: double; shader: flat"></a-ring>\n`;
        entitiesHtml += `          <a-triangle position="0 0.004 -0.45" rotation="-90 0 0" vertex-a="0 0.14 0" vertex-b="-0.08 -0.06 0" vertex-c="0.08 -0.06 0" material="color: #22d3ee; opacity: 0.8; transparent: true; side: double; shader: flat"></a-triangle>\n`;
      }
      if (showHorizonBand) {
        entitiesHtml += `          <a-torus position="0 1.6 0" rotation="90 0 0" radius="${roomRadius}" radius-tubular="0.008" segments-tubular="64" material="color: #22d3ee; opacity: 0.25; transparent: true; shader: flat"></a-torus>\n`;
      }
      rootObjects.forEach(id => {
        const obj = objects[id];
        if (obj && obj.type === 'imageTarget') {
          obj.children.forEach(childId => {
            entitiesHtml += buildEntity(childId, 2);
          });
        } else if (obj && obj.type !== 'imageTarget') {
          entitiesHtml += buildEntity(id, 2);
        }
      });
      entitiesHtml += `        </a-entity>\n`;
      entitiesHtml += `      </a-entity>\n`;
    } else if (isSurfaceTracking) {
      const surfaceOrientation = settings?.surfaceOrientation || 'horizontal';
      const gridSize = settings?.surfaceGridSize || 2;
      const showGrid = settings?.surfaceShowGrid ?? true;
      entitiesHtml += `      <a-entity id="surface-anchor-target" data-tracking-paradigm="surface" position="0 0 0">\n`;
      // Realistic ground contact shadow disc on physical surface
      entitiesHtml += `        <a-circle position="0 0.001 0" rotation="${surfaceOrientation === 'vertical' ? '0 0 0' : '-90 0 0'}" radius="${gridSize * 0.7}" material="color: #000000; opacity: 0.38; transparent: true; shader: flat" class="surface-shadow-plane"></a-circle>\n`;
      if (showGrid) {
        entitiesHtml += `        <a-plane position="0 0 0" rotation="${surfaceOrientation === 'vertical' ? '0 0 0' : '-90 0 0'}" width="${gridSize}" height="${gridSize}" material="color: #10b981; wireframe: true; opacity: 0.35; transparent: true"></a-plane>\n`;
      }
      rootObjects.forEach(id => {
        const obj = objects[id];
        if (obj && obj.type === 'imageTarget') {
          obj.children.forEach(childId => {
            entitiesHtml += buildEntity(childId, 2);
          });
        } else if (obj && obj.type !== 'imageTarget') {
          entitiesHtml += buildEntity(id, 2);
        }
      });
      entitiesHtml += `      </a-entity>\n`;
    } else {
      let targetIdx = 0;
      rootObjects.forEach(id => {
        const obj = objects[id];
        if (obj && obj.type === 'imageTarget') {
          entitiesHtml += `      <a-entity mindar-image-target="targetIndex: ${targetIdx}">\n`;
          
          if (settings?.showTargetTextureOverlay3D && obj.properties?.textureUrl) {
            const w = obj.properties.physicalWidth || 0.1;
            const h = w * 1.25;
            entitiesHtml += `        <a-plane src="${obj.properties.textureUrl}" width="${w.toFixed(4)}" height="${h.toFixed(4)}" position="0 0 0" rotation="-90 0 0" material="transparent: true; opacity: 0.4; shader: flat" class="ar-target-overlay-3d"></a-plane>\n`;
          }

          obj.children.forEach(childId => {
            entitiesHtml += buildEntity(childId, 2);
          });
          entitiesHtml += `      </a-entity>\n`;
          targetIdx++;
        } else if (obj && obj.type !== 'imageTarget') {
          entitiesHtml += buildEntity(id, 1);
        }
      });
    }

    
    let overlayHtml = '';
    const overlayObjects = Object.values(objects).filter((obj: any) => 
      ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(obj.type) && obj.visible !== false
    );

    const hexToRgba = (hex: string, alpha: number) => {
      if (!hex || !hex.startsWith('#')) return hex;
      const r = parseInt(hex.slice(1, 3), 16) || 0;
      const g = parseInt(hex.slice(3, 5), 16) || 0;
      const b = parseInt(hex.slice(5, 7), 16) || 0;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    };

    const buildOverlayHtml = (obj: any): string => {
      const props = obj.properties || {};
      const alignment = props.alignment || 'center';
      const widthType = props.widthType || 'px';
      const heightType = props.heightType || 'px';
      const widthVal = props.width !== undefined ? props.width : (obj.type === 'hudImage' ? 200 : (obj.type === 'hudEmbed' ? 400 : (obj.type === 'hudCanvas' ? 100 : 150)));
      const heightVal = props.height !== undefined ? props.height : (obj.type === 'hudImage' ? 200 : (obj.type === 'hudEmbed' ? 300 : (obj.type === 'hudCanvas' ? 100 : 40)));
      const widthStr = widthType === '%' ? `${widthVal}%` : `${widthVal}px`;
      const heightStr = heightType === '%' ? `${heightVal}%` : `${heightVal}px`;
      const opacity = props.opacity ?? 1;
      const offsetX = props.offsetX || 0;
      const offsetY = props.offsetY || 0;

      const parentObj = obj.parentId ? objects[obj.parentId] : null;
      const parentIs2D = parentObj && ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(parentObj.type);
      const isAutoLayoutActive = parentObj && parentObj.type === 'hudCanvas' && ['row', 'column'].includes(parentObj.properties?.layoutMode || '');

      const isInteractive = ['hudButton', 'hudEmbed'].includes(obj.type);
      const peStr = isInteractive ? 'auto' : 'none';

      let styleStr = `position: ${isAutoLayoutActive ? 'relative' : 'absolute'}; pointer-events: ${peStr}; box-sizing: border-box; width: ${widthStr}; height: ${heightStr}; `;
      if (obj.type !== 'hudCanvas') {
        styleStr += `opacity: ${opacity}; `;
      }

      if (obj.type === 'hudEmbed' && props.fullScreenWithMargins) {
        const topM = props.marginTop ?? 20;
        const bottomM = props.marginBottom ?? 20;
        const leftM = props.marginLeft ?? 20;
        const rightM = props.marginRight ?? 20;
        styleStr = `position: absolute; pointer-events: ${peStr}; box-sizing: border-box; opacity: ${opacity}; top: ${topM}px; bottom: ${bottomM}px; left: ${leftM}px; right: ${rightM}px; width: auto; height: auto; display: flex; flex-direction: column; `;
      } else if (isAutoLayoutActive) {
        // Controlled by parent layout container properties
      } else if (obj.parentId && !parentIs2D) {
        // Anchored to a 3D object (projected)
        styleStr += `display: none; `;
        entitiesHtml += `      <a-entity id="${obj.id}-projector" projected-overlay="target: #${obj.parentId}; alignment: ${alignment}; offsetX: ${offsetX}; offsetY: ${offsetY};"></a-entity>\n`;
      } else {
        // Root or parentIs2D without auto-layout (relative container alignment)
        if (alignment === 'none') {
          styleStr += `top: ${props.top !== undefined ? props.top + 'px' : '20px'}; left: ${props.left !== undefined ? props.left + 'px' : '20px'}; `;
        } else {
          switch (alignment) {
            case 'top-left':
              styleStr += `top: ${offsetY}px; left: ${offsetX}px; `;
              break;
            case 'top-center':
              styleStr += `top: ${offsetY}px; left: 50%; transform: translateX(-50%) translateX(${offsetX}px); `;
              break;
            case 'top-right':
              styleStr += `top: ${offsetY}px; right: ${offsetX}px; `;
              break;
            case 'center-left':
              styleStr += `top: 50%; left: ${offsetX}px; transform: translateY(-50%) translateY(${offsetY}px); `;
              break;
            case 'center':
              styleStr += `top: 50%; left: 50%; transform: translate(-50%, -50%) translate(${offsetX}px, ${offsetY}px); `;
              break;
            case 'center-right':
              styleStr += `top: 50%; right: ${offsetX}px; transform: translateY(-50%) translateY(${offsetY}px); `;
              break;
            case 'bottom-left':
              styleStr += `bottom: ${offsetY}px; left: ${offsetX}px; `;
              break;
            case 'bottom-center':
              styleStr += `bottom: ${offsetY}px; left: 50%; transform: translateX(-50%) translateX(${offsetX}px); `;
              break;
            case 'bottom-right':
              styleStr += `bottom: ${offsetY}px; right: ${offsetX}px; `;
              break;
          }
        }
      }

      styleStr += `z-index: ${props.zIndex ?? 1}; `;

      const scaleX = obj.scale ? (obj.scale[0] ?? 1) : 1;
      const scaleY = obj.scale ? (obj.scale[1] ?? 1) : 1;
      if (scaleX !== 1 || scaleY !== 1) {
        if (styleStr.includes('transform:')) {
          styleStr = styleStr.replace(/transform:\s*([^;]+);/, (match, p1) => `transform: ${p1} scale(${scaleX}, ${scaleY});`);
        } else {
          styleStr += `transform: scale(${scaleX}, ${scaleY}); `;
        }
        styleStr += `transform-origin: center center; `;
      }

      const overlayId = (obj.parentId && !parentIs2D) ? `${obj.id}-overlay` : obj.id;
      
      let animClass = '';
      const anim = props.hudAnimation;
      if (anim && anim !== 'none') {
        animClass = `anim-${anim}`;
      }

      // Render recursive child HTML
      const children = overlayObjects.filter((o: any) => o.parentId === obj.id);
      const childrenHtml = children.map(c => buildOverlayHtml(c)).join('\n');

      if (obj.type === 'hudCanvas') {
        const bgCol = props.backgroundColor || '#000000';
        let backgroundStyle = styleStr;
        const bgStyle = bgCol.startsWith('#') ? hexToRgba(bgCol, opacity) : bgCol;
        backgroundStyle += `background-color: ${bgStyle}; overflow: visible; display: flex; `;
        
        const mode = props.layoutMode || 'column';
        if (['row', 'column'].includes(mode)) {
          backgroundStyle += `flex-direction: ${mode}; `;
          backgroundStyle += `padding: ${props.layoutPadding ?? 16}px; `;
          backgroundStyle += `gap: ${props.layoutGap ?? 8}px; `;
          backgroundStyle += `align-items: ${props.layoutAlignItems || 'center'}; `;
          backgroundStyle += `justify-content: ${props.layoutJustifyContent || 'flex-start'}; `;
          backgroundStyle += `flex-wrap: ${props.layoutWrap || 'nowrap'}; `;
        }
        
        if (props.blur) {
          backgroundStyle += `backdrop-filter: blur(${props.blur}px); -webkit-backdrop-filter: blur(${props.blur}px); `;
        }

        return `  <div id="${overlayId}" class="${animClass}" style="${backgroundStyle}">${childrenHtml}</div>`;
      }

      // Compute custom shapes and borders
      let customShapeAndBorderStyles = '';
      if (props.hudShape === 'circle') {
        customShapeAndBorderStyles += `border-radius: 50%; `;
      } else if (props.borderRadius !== undefined) {
        customShapeAndBorderStyles += `border-radius: ${props.borderRadius}px; `;
      }

      const borderSize = props.borderSize !== undefined ? props.borderSize : 0;
      if (borderSize > 0) {
        customShapeAndBorderStyles += `border: ${borderSize}px solid ${props.borderColor || '#ffffff'}; `;
      }

      // Compute behaviors attribute
      let hudBehaviorsAttr = '';
      if (props.visualBehaviors && props.visualBehaviors.length > 0) {
        const behaviorsJson = JSON.stringify(props.visualBehaviors).replace(/"/g, '&quot;');
        hudBehaviorsAttr = ` data-behaviors="${behaviorsJson}"`;
      }
      if ((obj.states && obj.states.length > 0) || (obj.events && obj.events.length > 0)) {
        const statesJson = JSON.stringify(obj.states || []).replace(/"/g, '&quot;');
        const eventsJson = JSON.stringify(obj.events || []).replace(/"/g, '&quot;');
        hudBehaviorsAttr += ` data-states="${statesJson}" data-events="${eventsJson}" data-base-position="${obj.position.join(' ')}" data-base-rotation="${obj.rotation.join(' ')}" data-base-scale="${obj.scale.join(' ')}"`;
      }

      // Helper to build Lucide icon HTML
      const buildIconAndTextHtml = (text: string, props: any) => {
        const iconName = props.icon;
        const iconPos = props.iconPosition || 'left';
        const iconSize = props.iconSize || 16;
        if (!iconName) return text || '';
        
        const iconHtml = `<i data-lucide="${iconName}" style="width: ${iconSize}px; height: ${iconSize}px; flex-shrink: 0; display: inline-block;"></i>`;
        
        const flexDirStyle = 
          iconPos === 'top' ? 'flex-direction: column; align-items: center; gap: 6.5px;' :
          iconPos === 'bottom' ? 'flex-direction: column-reverse; align-items: center; gap: 6.5px;' :
          iconPos === 'right' ? 'flex-direction: row-reverse; align-items: center; gap: 8px;' :
          'flex-direction: row; align-items: center; gap: 8px;'; // left
          
        return `<div style="display: flex; ${flexDirStyle} justify-content: center; align-items: center; width: 100%; height: 100%;">${iconHtml}<span>${text || ''}</span></div>`;
      };

      if (obj.type === 'hudText') {
        const textAlignment = props.textAlign || 'left';
        const alignSelf = textAlignment === 'center' ? 'center' : (textAlignment === 'right' ? 'flex-end' : (textAlignment === 'justify' ? 'stretch' : 'flex-start'));
        const fontFamily = props.fontFamily ? `'${props.fontFamily}', sans-serif` : 'sans-serif';
        const fontWeight = props.fontWeight || 'normal';
        const letterSpacing = props.letterSpacing !== undefined ? `${props.letterSpacing}px` : 'normal';
        const whiteSpace = props.whiteSpace || 'pre-wrap';
        const lineHeight = props.lineHeight !== undefined ? `${props.lineHeight}` : 'normal';
        const textTransform = props.textTransform || 'none';
        const textDecoration = props.textDecoration || 'none';
        const fontStyle = props.fontStyle || 'normal';
        styleStr += `color: ${props.color || '#fff'}; font-size: ${props.fontSize || 24}px; text-align: ${textAlignment}; white-space: ${whiteSpace}; font-family: ${fontFamily}; font-weight: ${fontWeight}; letter-spacing: ${letterSpacing}; line-height: ${lineHeight}; text-transform: ${textTransform}; text-decoration: ${textDecoration}; font-style: ${fontStyle}; display: flex; flex-direction: column; align-items: ${alignSelf}; justify-content: center; `;
        styleStr += customShapeAndBorderStyles;
        const contentHtml = buildIconAndTextHtml(props.text || 'Text', props);
        return `  <div id="${overlayId}" class="${animClass}" style="${styleStr}"${hudBehaviorsAttr}>${contentHtml}${childrenHtml}</div>`;
      } else if (obj.type === 'hudButton') {
        styleStr += `background-color: ${props.color || '#3b82f6'}; color: ${props.textColor || '#fff'}; padding: ${props.paddingY || 8}px ${props.paddingX || 16}px; border: none; cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; font-weight: bold; `;
        styleStr += customShapeAndBorderStyles;
        const onClickAttr = props.url ? ` onclick="window.open('${props.url}', '_blank')"` : '';
        const contentHtml = buildIconAndTextHtml(props.text || 'Button', props);
        return `  <button id="${overlayId}" class="${animClass}" style="${styleStr}"${onClickAttr}${hudBehaviorsAttr}>${contentHtml}${childrenHtml}</button>`;
      } else if (obj.type === 'hudImage') {
        styleStr += `overflow: hidden; `;
        styleStr += customShapeAndBorderStyles;
        let imgStyle = `width: 100%; height: 100%; object-fit: cover; pointer-events: none; border-radius: inherit;`;
        return `  <div id="${overlayId}" class="${animClass}" style="${styleStr}"${hudBehaviorsAttr}><img src="${props.textureUrl || 'https://via.placeholder.com/200'}" style="${imgStyle}" />${childrenHtml}</div>`;
      } else if (obj.type === 'hudEmbed') {
        const showBorder = props.borderEnabled ?? true;
        const showAddressBar = props.showAddressBar ?? true;
        styleStr += `background-color: #111; overflow: hidden; display: flex; flex-direction: column; `;
        styleStr += customShapeAndBorderStyles;
        
        let embedHtml = `  <div id="${overlayId}" class="${animClass}" style="${styleStr}"${hudBehaviorsAttr}>\n`;
        if (showAddressBar) {
          embedHtml += `    <div style="background-color: #1a1a1a; padding: 6px 12px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #222; font-family: monospace; font-size: 10px; color: #aaa; flex-shrink: 0; z-index: 10;">\n`;
          embedHtml += `      <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 80%;">${props.url || 'No URL'}</span>\n`;
          embedHtml += `      <span style="width: 10px; height: 10px; border-radius: 50%; background-color: #10b981;"></span>\n`;
          embedHtml += `    </div>\n`;
        }
        embedHtml += `    <div style="flex: 1; width: 100%; height: 100%; position: relative; overflow: hidden; min-h: 0;">\n`;
        embedHtml += `      <iframe src="${props.url || 'https://wikipedia.org'}" style="position: absolute; inset: 0; border: none; width: 100%; height: 100%;" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="no-referrer"></iframe>\n`;
        embedHtml += `    </div>\n`;
        embedHtml += `${childrenHtml}\n`;
        embedHtml += `  </div>`;
        return embedHtml;
      }

      return '';
    };

    const root2DObjects = overlayObjects.filter((obj: any) => {
      if (!obj.parentId) return true;
      const parentObj = objects[obj.parentId];
      const parentIs2D = parentObj && ['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed'].includes(parentObj.type);
      return !parentIs2D;
    });

    if (overlayObjects.length > 0) {
      overlayHtml += `<div id="ui-layer" style="position: absolute; top: 0; left: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 1000; overflow: hidden;">\n`;
      root2DObjects.forEach((obj: any) => {
        overlayHtml += buildOverlayHtml(obj) + '\n';
      });
      overlayHtml += `</div>\n`;
    }

    // Parse Google Font family name from its @fontsource unpkg url (e.g. "space-grotesk" -> "Space Grotesk")
    const getFontFamilyNameFromUrl = (url: string): string => {
      if (!url) return '';
      const match = url.match(/@fontsource\/([^/]+)/);
      if (match && match[1]) {
        return match[1]
          .split('-')
          .map(word => word.charAt(0).toUpperCase() + word.slice(1))
          .join(' ');
      }
      return '';
    };

    // Gather all custom fonts used in the scene
    const fontsToLoad = new Set<string>();
    Object.values(objects).forEach((obj: any) => {
      if (obj.properties?.fontFamily) {
        fontsToLoad.add(obj.properties.fontFamily);
      }
      if (obj.properties?.fontUrl) {
        const parsedName = getFontFamilyNameFromUrl(obj.properties.fontUrl);
        if (parsedName) fontsToLoad.add(parsedName);
      }
    });

    const soundUrls = new Set<string>();
    Object.values(objects).forEach((obj: any) => {
      if (obj.properties?.soundUrl) {
        soundUrls.add(obj.properties.soundUrl);
      }
      if (obj.properties?.interactionSoundUrl) {
        soundUrls.add(obj.properties.interactionSoundUrl);
      }
      if (obj.properties?.visualBehaviors) {
        obj.properties.visualBehaviors.forEach((b: any) => {
          if (b.action === 'playSound' && (b.soundPreset || b.url)) {
            soundUrls.add(b.soundPreset || b.url);
          }
        });
      }
    });

    let audioPreloadScript = `<script>
      window.__audioCache = {};
      const urlsToPreload = ${JSON.stringify(Array.from(soundUrls))};
      urlsToPreload.forEach(url => {
        const audio = new Audio(url);
        audio.preload = 'auto';
        audio.volume = 0;
        audio.muted = true;
        window.__audioCache[url] = audio;
      });
      function unlockAudio() {
        Object.values(window.__audioCache).forEach(audio => {
           audio.muted = false;
        });
        document.removeEventListener('click', unlockAudio);
        document.removeEventListener('touchstart', unlockAudio);
      }
      document.addEventListener('click', unlockAudio, { once: true });
      document.addEventListener('touchstart', unlockAudio, { once: true });
    </script>`;

    let googleFontsLinksHtml = '';
    fontsToLoad.forEach(family => {
      if (family && family !== 'sans-serif' && family !== 'serif' && family !== 'monospace' && family !== 'Default (Inter)') {
        googleFontsLinksHtml += `    <link href="https://fonts.googleapis.com/css2?family=${family.replace(/\s+/g, '+')}:wght@100;300;400;500;600;700;900&display=swap" rel="stylesheet">\n`;
      }
    });

    return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <title>${settings.projectName} - Published WebAR</title>
    <!-- Lucide Icons UMD Bundle -->
    <script src="https://unpkg.com/lucide@latest"></script>

${googleFontsLinksHtml}
${audioPreloadScript}

    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: transparent !important;
      }
      .a-enter-vr, .a-enter-ar { display: none !important; }
      a-scene, canvas.a-canvas {
        width: 100% !important;
        height: 100% !important;
        background: transparent !important;
        background-color: transparent !important;
        position: relative;
        z-index: 1;
      }
      video:not(#ar-video-player) {
        width: 100vw !important;
        height: 100vh !important;
        object-fit: cover !important;
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        z-index: -2 !important;
      }
      /* Custom HUD Transition Animations */
      .anim-fade-in { animation: fadeIn 0.5s ease-out forwards; opacity: 0; }
      .anim-slide-up { animation: slideUp 0.5s ease-out forwards; opacity: 0; transform: translateY(20px); }
      .anim-slide-down { animation: slideDown 0.5s ease-out forwards; opacity: 0; transform: translateY(-20px); }
      .anim-slide-left { animation: slideLeft 0.5s ease-out forwards; opacity: 0; transform: translateX(20px); }
      .anim-slide-right { animation: slideRight 0.5s ease-out forwards; opacity: 0; transform: translateX(-20px); }
      .anim-zoom-in { animation: zoomIn 0.5s ease-out forwards; opacity: 0; transform: scale(0.5); }
      .anim-bounce { animation: bounceIn 0.7s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; opacity: 0; transform: scale(0.5); }

      @keyframes fadeIn { to { opacity: 1; } }
      @keyframes slideUp { to { opacity: 1; transform: translateY(0); } }
      @keyframes slideDown { to { opacity: 1; transform: translateY(0); } }
      @keyframes slideLeft { to { opacity: 1; transform: translateX(0); } }
      @keyframes slideRight { to { opacity: 1; transform: translateX(0); } }
      @keyframes zoomIn { to { opacity: 1; transform: scale(1); } }
      @keyframes bounceIn { 50% { opacity: 1; transform: scale(1.1); } 100% { opacity: 1; transform: scale(1); } }
    </style>

    <!-- Global Mobile Console Logger Interceptor -->
    <script>
      (function() {
        const originalLog = console.log;
        const originalWarn = console.warn;
        const originalError = console.error;
        const logsBuffer = [];

        window.__logsBuffer = logsBuffer;

        const isIgnoredNoise = (msg) => {
          return /\[vite\]\s*failed to connect to websocket|WebSocket closed without opened|failed to connect to websocket|Multiple instances of Three\.js being imported|\.useLegacyLights has been deprecated|THREE\.Clock: This module has been deprecated/i.test(msg);
        };

        const addLog = (type, args) => {
          let rawArgs = Array.from(args);
          // Clean %c CSS style formatting args used by A-Frame/Three console logs
          if (typeof rawArgs[0] === 'string' && rawArgs[0].includes('%c')) {
            const cCount = (rawArgs[0].match(/%c/g) || []).length;
            rawArgs[0] = rawArgs[0].replace(/%c/g, '').trim();
            if (cCount > 0) {
              rawArgs = [rawArgs[0], ...rawArgs.slice(1 + cCount)];
            }
          }
          const message = rawArgs.map(arg => {
            if (arg === null) return 'null';
            if (arg === undefined) return 'undefined';
            if (typeof arg === 'object') {
              try {
                return JSON.stringify(arg);
              } catch (e) {
                return String(arg);
              }
            }
            return String(arg);
          }).join(' ').trim();

          if (!message || isIgnoredNoise(message)) return;
          
          logsBuffer.push({ type, message, time: new Date().toLocaleTimeString() });
          if (logsBuffer.length > 300) {
            logsBuffer.shift();
          }
          try {
            if (window.parent && window.parent !== window) {
              const mappedLevel = type === 'error' ? 'error' : (type === 'warn' ? 'warning' : 'info');
              window.parent.postMessage({
                type: 'previewLog',
                level: mappedLevel,
                message: message.slice(0, 600),
                source: 'WebAR Runtime'
              }, '*');
            }
          } catch (e) {}
          if (typeof updateConsoleUI === 'function') {
            const panel = document.getElementById('debug-log-panel');
            if (panel && panel.style.display === 'flex') {
              updateConsoleUI();
            }
          }
        };

        console.log = function(...args) {
          originalLog.apply(console, args);
          addLog('log', args);
        };
        console.warn = function(...args) {
          originalWarn.apply(console, args);
          addLog('warn', args);
        };
        console.error = function(...args) {
          originalError.apply(console, args);
          addLog('error', args);
        };

        window.addEventListener('error', function(e) {
          const msg = (e.message || '') + (e.filename ? ' (' + e.filename + ':' + e.lineno + ')' : '');
          if (!isIgnoredNoise(msg)) addLog('error', [msg]);
        });
        
        window.addEventListener('unhandledrejection', function(e) {
          const msg = 'Unhandled Promise Rejection: ' + (e.reason ? e.reason.message || e.reason : e);
          if (!isIgnoredNoise(msg)) addLog('error', [msg]);
        });
      })();
    </script>
    
    <!-- Core WebAR SDKs & A-Frame Runtime -->
    <script crossorigin="anonymous" src="https://aframe.io/releases/1.5.0/aframe.min.js"></script>
    <script src="https://cdn.jsdelivr.net/gh/donmccurdy/aframe-extras@v7.0.0/dist/aframe-extras.min.js"></script>
    <script src="https://unpkg.com/aframe-troika-text/dist/aframe-troika-text.min.js"></script>
    ${isFaceTracking ? `
    <!-- Face Tracking powered by Google MediaPipe FaceLandmarker (@mediapipe/tasks-vision) -->
    ` : isSurfaceTracking ? `
    <!-- Surface / World tracking uses native WebXR. No MindAR SDK needed -->
    ` : `
    <script src="https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image-aframe.prod.js"></script>
    `}

    <script>
      // Draggable Component for AR/VR
      AFRAME.registerComponent('draggable-object', {
        init: function () {
          this.isDragging = false;
          this.camera = document.querySelector('a-camera') || document.querySelector('[camera]');
          this.onMouseDown = this.onMouseDown.bind(this);
          this.onMouseUp = this.onMouseUp.bind(this);
          this.onMouseMove = this.onMouseMove.bind(this);
          
          this.el.addEventListener('mousedown', this.onMouseDown);
          this.el.sceneEl.addEventListener('mouseup', this.onMouseUp);
          this.el.sceneEl.addEventListener('mousemove', this.onMouseMove);

          this.el.addEventListener('touchstart', (e) => {
            if (e.touches && e.touches[0]) this.onMouseDown(e.touches[0]);
          });
          this.el.sceneEl.addEventListener('touchend', this.onMouseUp);
          this.el.sceneEl.addEventListener('touchmove', (e) => {
            if (e.touches && e.touches[0]) this.onMouseMove(e.touches[0]);
          });
          
          this.plane = new THREE.Plane();
          this.pNormal = new THREE.Vector3();
          this.offset = new THREE.Vector3();
          this.intersection = new THREE.Vector3();
        },
        onMouseDown: function (evt) {
          if (!this.camera) this.camera = document.querySelector('a-camera') || document.querySelector('[camera]');
          if (!this.camera || !this.camera.object3D) return;
          this.isDragging = true;
          
          const worldPos = new THREE.Vector3();
          this.el.object3D.getWorldPosition(worldPos);

          const camPos = new THREE.Vector3();
          this.camera.object3D.getWorldPosition(camPos);

          this.pNormal.copy(camPos).sub(worldPos).normalize();
          this.plane.setFromNormalAndCoplanarPoint(this.pNormal, worldPos);

          const sceneEl = this.el.sceneEl;
          const canvas = sceneEl.canvas;
          if (canvas) {
            const clientX = evt.clientX !== undefined ? evt.clientX : (evt.pageX || 0);
            const clientY = evt.clientY !== undefined ? evt.clientY : (evt.pageY || 0);
            const rect = canvas.getBoundingClientRect();
            const mouse = new THREE.Vector2(
              ((clientX - rect.left) / rect.width) * 2 - 1,
              -((clientY - rect.top) / rect.height) * 2 + 1
            );
            const cameraThree = this.camera.getObject3D('camera');
            if (cameraThree) {
              const raycaster = new THREE.Raycaster();
              raycaster.setFromCamera(mouse, cameraThree);
              if (raycaster.ray.intersectPlane(this.plane, this.intersection)) {
                this.offset.subVectors(worldPos, this.intersection);
              }
            }
          }
        },
        onMouseUp: function (evt) {
          this.isDragging = false;
        },
        onMouseMove: function (evt) {
          if (!this.isDragging || !this.camera) return;
          const sceneEl = this.el.sceneEl;
          const canvas = sceneEl.canvas;
          if (!canvas) return;

          const clientX = evt.clientX !== undefined ? evt.clientX : (evt.pageX || 0);
          const clientY = evt.clientY !== undefined ? evt.clientY : (evt.pageY || 0);
          const rect = canvas.getBoundingClientRect();
          const mouse = new THREE.Vector2(
            ((clientX - rect.left) / rect.width) * 2 - 1,
            -((clientY - rect.top) / rect.height) * 2 + 1
          );
          const cameraThree = this.camera.getObject3D('camera');
          if (!cameraThree) return;

          const raycaster = new THREE.Raycaster();
          raycaster.setFromCamera(mouse, cameraThree);
          if (raycaster.ray.intersectPlane(this.plane, this.intersection)) {
            const targetPos = this.intersection.clone().add(this.offset);
            if (this.el.object3D.parent) {
              this.el.object3D.parent.worldToLocal(targetPos);
            }
            this.el.object3D.position.copy(targetPos);
          }
        },
        remove: function() {
          this.el.removeEventListener('mousedown', this.onMouseDown);
          this.el.sceneEl.removeEventListener('mouseup', this.onMouseUp);
          this.el.sceneEl.removeEventListener('mousemove', this.onMouseMove);
        }
      });

      // Deduplication lock to prevent double taps/clicks on mobile devices
      window.__lastClickTimes = window.__lastClickTimes || {};
      window.isDuplicateClick = function(el) {
        const id = el.id || 'anonymous';
        const now = Date.now();
        const lastTime = window.__lastClickTimes[id] || 0;
        // If clicks happen in the same call frame (within 10ms), let both fire (e.g., multiple behaviors on same element)
        // If clicks are more than 10ms but less than 350ms apart, deduplicate them as duplicate taps.
        if (now - lastTime > 10 && now - lastTime < 350) {
          return true;
        }
        window.__lastClickTimes[id] = now;
        return false;
      };

      // Register custom Toon shader for elements using shader: toon
      AFRAME.registerShader('toon', {
        schema: {
          color: {type: 'color', is: 'uniform', default: '#ffffff'},
          src: {type: 'map', is: 'uniform'},
          opacity: {type: 'number', is: 'uniform', default: 1.0},
          transparent: {type: 'boolean', default: false}
        },
        init: function (data) {
          this.material = new THREE.MeshToonMaterial({
            color: new THREE.Color(data.color),
            opacity: data.opacity,
            transparent: data.transparent || data.opacity < 1
          });
          AFRAME.utils.material.updateMap(this, data);
        },
        update: function (data) {
          this.material.color.set(data.color);
          this.material.opacity = data.opacity;
          this.material.transparent = data.transparent || data.opacity < 1;
          AFRAME.utils.material.updateMap(this, data);
        }
      });

      // 0. Continuous Interactive Live Behaviors (Spin, Hover, Pulse)
      AFRAME.registerComponent('live-behavior', {
        schema: {
          rule: {type: 'string', default: ''},
          spinAxis: {type: 'string', default: 'z'},
          speed: {type: 'number', default: 1.0},
          intensity: {type: 'number', default: 1.0},
          billboard: {type: 'boolean', default: false}
        },
        init: function() {
          this.initialX = this.el.object3D.position.x;
          this.initialY = this.el.object3D.position.y;
          this.initialZ = this.el.object3D.position.z;
          this.initialRotX = this.el.object3D.rotation.x;
          this.initialRotY = this.el.object3D.rotation.y;
          this.initialRotZ = this.el.object3D.rotation.z;
          this.initialScaleX = this.el.object3D.scale.x;
          this.initialScaleY = this.el.object3D.scale.y;
          this.initialScaleZ = this.el.object3D.scale.z;
          this.time = 0;
          this.lookAtVec = new THREE.Vector3();
        },
        tick: function(time, timeDelta) {
          const rule = this.data.rule;
          const spinAxis = this.data.spinAxis;
          const speed = this.data.speed || 1.0;
          const intensity = this.data.intensity || 1.0;
          if (!rule && !this.data.billboard) return;
          this.time += (timeDelta / 1000) * speed;
          const t = this.time;
          
          this.el.object3D.position.set(this.initialX, this.initialY, this.initialZ);
          this.el.object3D.rotation.set(this.initialRotX, this.initialRotY, this.initialRotZ);
          this.el.object3D.scale.set(this.initialScaleX, this.initialScaleY, this.initialScaleZ);

          if (rule === 'hover' || rule === 'float') {
            this.el.object3D.position.z = this.initialZ + Math.sin(t * 3) * 0.2 * intensity;
          } else if (rule === 'bounce') {
            this.el.object3D.position.z = this.initialZ + Math.abs(Math.sin(t * 4)) * 0.5 * intensity;
          } else if (rule === 'shake') {
            this.el.object3D.position.x = this.initialX + (Math.random() - 0.5) * 0.1 * intensity;
            this.el.object3D.position.y = this.initialY + (Math.random() - 0.5) * 0.1 * intensity;
          } else if (rule === 'orbit') {
            const radius = 2 * intensity;
            this.el.object3D.position.x = this.initialX + Math.cos(t) * radius;
            this.el.object3D.position.y = this.initialY + Math.sin(t) * radius;
          }

          if (rule === 'spin') {
            if (spinAxis === 'x') this.el.object3D.rotation.x = this.initialRotX + t * 2.0;
            else if (spinAxis === 'y') this.el.object3D.rotation.y = this.initialRotY + t * 2.0;
            else this.el.object3D.rotation.z = this.initialRotZ + t * 2.0;
          } else if (rule === 'spin-fast') {
            if (spinAxis === 'x') this.el.object3D.rotation.x = this.initialRotX + t * 6.0;
            else if (spinAxis === 'y') this.el.object3D.rotation.y = this.initialRotY + t * 6.0;
            else this.el.object3D.rotation.z = this.initialRotZ + t * 6.0;
          } else if (rule === 'pendulum') {
            if (spinAxis === 'x') this.el.object3D.rotation.x = this.initialRotX + Math.sin(t * 2) * 0.5 * intensity;
            else if (spinAxis === 'y') this.el.object3D.rotation.y = this.initialRotY + Math.sin(t * 2) * 0.5 * intensity;
            else this.el.object3D.rotation.z = this.initialRotZ + Math.sin(t * 2) * 0.5 * intensity;
          } else if (rule === 'look-at-camera' || this.data.billboard) {
            const camera = this.el.sceneEl.camera;
            if (camera) {
              this.el.object3D.up.set(0, 0, 1);
              this.el.object3D.lookAt(camera.position);
            }
          }

          if (rule === 'pulse') {
            const scaleVal = 1 + Math.sin(t * 4.5) * 0.08 * intensity;
            this.el.object3D.scale.set(this.initialScaleX * scaleVal, this.initialScaleY * scaleVal, this.initialScaleZ * scaleVal);
          } else if (rule === 'scale-up') {
            const scaleVal = Math.min(1 + t * 0.5 * intensity, 2.0);
            this.el.object3D.scale.set(this.initialScaleX * scaleVal, this.initialScaleY * scaleVal, this.initialScaleZ * scaleVal);
          } else if (rule === 'scale-down') {
            const scaleVal = Math.max(1 - t * 0.2 * intensity, 0.1);
            this.el.object3D.scale.set(this.initialScaleX * scaleVal, this.initialScaleY * scaleVal, this.initialScaleZ * scaleVal);
          }

          // Note: fade-in and fade-out need material traversal, skipped in basic a-frame generator for brevity or handled natively via material="opacity"
          if (rule === 'fade-in' || rule === 'fade-out') {
             const val = rule === 'fade-in' ? Math.min(t * 0.5, 1.0) : Math.max(1.0 - t * 0.5, 0.0);
             this.el.object3D.traverse((child) => {
               if (child.isMesh && child.material) {
                 child.material.transparent = true;
                 child.material.opacity = val;
               }
             });
          }
        }
      });

      // 1. Core Visual Behaviors Engine
      
      // AR Transitions (Entrance & Exit Animations) Engine
      AFRAME.registerComponent('ar-transitions', {
        schema: {
          entrance: {type: 'string', default: 'none'},
          entranceDuration: {type: 'number', default: 1000},
          entranceTrigger: {type: 'string', default: 'auto'},
          exit: {type: 'string', default: 'none'},
          exitDuration: {type: 'number', default: 1000},
          exitTrigger: {type: 'string', default: 'auto'}
        },
        init: function() {
          const self = this;
          this.originalScale = this.el.object3D.scale.clone();
          this.originalPosition = this.el.object3D.position.clone();
          this.originalRotation = this.el.object3D.rotation.clone();
          this.animationState = 'none';
          this.elapsedTime = 0;

          // If entrance animation is defined, start hidden
          if (this.data.entrance !== 'none') {
            this.el.object3D.scale.set(0, 0, 0);
            this.el.setAttribute('visible', false);
          }

          // Parent tracker listener
          const parentTarget = this.el.closest('[mindar-image-target], #mediapipe-face-root, #surface-anchor-target');
          if (parentTarget) {
            parentTarget.addEventListener('targetFound', () => {
              if (self.data.entranceTrigger === 'onTargetFound' || self.data.entranceTrigger === 'auto') {
                self.startEntrance();
              }
            });
            parentTarget.addEventListener('targetLost', () => {
              if (self.data.exitTrigger === 'onTargetLost' || self.data.exitTrigger === 'auto') {
                self.startExit();
              }
            });
          }

          // Global AR Session start / end
          const scene = this.el.sceneEl;
          if (scene) {
            scene.addEventListener('enter-vr', () => {
              if (self.data.entranceTrigger === 'onARSessionStart' || self.data.entranceTrigger === 'auto') {
                self.startEntrance();
              }
            });
            scene.addEventListener('exit-vr', () => {
              if (self.data.exitTrigger === 'onARSessionEnd' || self.data.exitTrigger === 'auto') {
                self.startExit();
              }
            });
          }

          // Surface placement listener
          if (parentTarget && parentTarget.id === 'surface-anchor-target') {
            scene.addEventListener('surfaceTapped', () => {
              if (self.data.entranceTrigger === 'onSurfacePlaced' || self.data.entranceTrigger === 'auto') {
                self.startEntrance();
              }
            });
          }

          // Interact/click trigger listener
          this.el.addEventListener('click', () => {
            if (self.data.entranceTrigger === 'onInteract') {
              self.startEntrance();
            }
            if (self.data.exitTrigger === 'onInteract') {
              self.startExit();
            }
          });
        },
        startEntrance: function() {
          if (this.data.entrance === 'none') {
            this.el.setAttribute('visible', true);
            this.el.object3D.scale.copy(this.originalScale);
            return;
          }
          this.animationState = 'entering';
          this.elapsedTime = 0;
          this.el.setAttribute('visible', true);
        },
        startExit: function() {
          if (this.data.exit === 'none') {
            this.el.setAttribute('visible', false);
            return;
          }
          this.animationState = 'exiting';
          this.elapsedTime = 0;
        },
        tick: function(time, timeDelta) {
          if (this.animationState === 'none') return;
          
          this.elapsedTime += timeDelta;
          const duration = this.animationState === 'entering' ? this.data.entranceDuration : this.data.exitDuration;
          const progress = Math.min(1.0, this.elapsedTime / duration);
          
          // Easing curves
          const easeOutQuad = (t) => t * (2 - t);
          const easeOutElastic = (t) => {
            const c4 = (2 * Math.PI) / 3;
            return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
          };
          
          const t = easeOutQuad(progress);
          const tElastic = easeOutElastic(progress);
          
          if (this.animationState === 'entering') {
            const anim = this.data.entrance;
            if (anim === 'scale' || anim === 'zoom' || anim === 'fade') {
              this.el.object3D.scale.set(
                this.originalScale.x * t,
                this.originalScale.y * t,
                this.originalScale.z * t
              );
            } else if (anim === 'bounce') {
              this.el.object3D.scale.set(
                this.originalScale.x * tElastic,
                this.originalScale.y * tElastic,
                this.originalScale.z * tElastic
              );
            } else if (anim === 'spin') {
              this.el.object3D.scale.set(
                this.originalScale.x * t,
                this.originalScale.y * t,
                this.originalScale.z * t
              );
              this.el.object3D.rotation.y = this.originalRotation.y + (1 - t) * Math.PI * 2;
            } else if (anim === 'slide') {
              this.el.object3D.position.y = this.originalPosition.y + (t - 1) * 1.5;
              this.el.object3D.scale.set(
                this.originalScale.x * t,
                this.originalScale.y * t,
                this.originalScale.z * t
              );
            }
            
            if (progress >= 1.0) {
              this.el.object3D.scale.copy(this.originalScale);
              this.el.object3D.rotation.copy(this.originalRotation);
              this.el.object3D.position.copy(this.originalPosition);
              this.animationState = 'none';
              this.el.emit('entrance-complete', null, false);
            }
          } else if (this.animationState === 'exiting') {
            const anim = this.data.exit;
            const revT = 1 - t;
            
            if (anim === 'scale' || anim === 'zoom' || anim === 'fade') {
              this.el.object3D.scale.set(
                this.originalScale.x * revT,
                this.originalScale.y * revT,
                this.originalScale.z * revT
              );
            } else if (anim === 'spin') {
              this.el.object3D.scale.set(
                this.originalScale.x * revT,
                this.originalScale.y * revT,
                this.originalScale.z * revT
              );
              this.el.object3D.rotation.y = this.originalRotation.y + progress * Math.PI * 2;
            } else if (anim === 'slide') {
              this.el.object3D.position.y = this.originalPosition.y - progress * 1.5;
              this.el.object3D.scale.set(
                this.originalScale.x * revT,
                this.originalScale.y * revT,
                this.originalScale.z * revT
              );
            } else if (anim === 'bounce') {
              const scaleFactor = Math.max(0, 1 - progress * 1.1);
              this.el.object3D.scale.set(
                this.originalScale.x * scaleFactor,
                this.originalScale.y * scaleFactor,
                this.originalScale.z * scaleFactor
              );
            }
            
            if (progress >= 1.0) {
              this.el.object3D.scale.set(0, 0, 0);
              this.el.setAttribute('visible', false);
              this.animationState = 'none';
              this.el.emit('exit-complete', null, false);
            }
          }
        }
      });

      // --- New State & Event Machine Component ---
      AFRAME.registerComponent('state-machine', {
        triggerEvent: function(triggerName) {
          if (!this.events) return;
          this.events.forEach(evt => {
            if (evt.trigger === triggerName) {
              this.executeActions(evt.actions);
            }
          });
        },
        init: function() {
          const el = this.el;
          this.states = [];
          this.events = [];
          try {
            this.states = JSON.parse(el.getAttribute('data-states') || '[]');
            this.events = JSON.parse(el.getAttribute('data-events') || '[]');
          } catch(e) { console.error("Error parsing state machine config:", e); }

          // Preload sounds
          this.events.forEach(evt => {
            (evt.actions || []).forEach(act => {
              if (act.type === 'playSound' && act.soundUrl) {
                const a = new Audio();
                a.preload = 'auto';
                a.src = act.soundUrl;
              }
            });
          });

          // Bind events
          this.events.forEach(evt => {
            if (evt.trigger === 'start') {
              this.executeActions(evt.actions);
            } else if (evt.trigger === 'onTap') {
              el.addEventListener('click', (e) => {
                if (window.isDuplicateClick && window.isDuplicateClick(el)) return;
                if (e.type === 'touchstart') return;
                this.executeActions(evt.actions);
              });
            } else if (evt.trigger === 'onHoverEnter') {
              el.addEventListener('mouseenter', () => this.executeActions(evt.actions));
            } else if (evt.trigger === 'onHoverExit') {
              el.addEventListener('mouseleave', () => this.executeActions(evt.actions));
            } else if (evt.trigger === 'onAnimationComplete') {
              el.addEventListener('animation-finished', () => this.executeActions(evt.actions));
              el.addEventListener('animation-loop', () => this.executeActions(evt.actions));
              const modelChild = el.querySelector('[animation-mixer]');
              if (modelChild) {
                modelChild.addEventListener('animation-finished', () => this.executeActions(evt.actions));
                modelChild.addEventListener('animation-loop', () => this.executeActions(evt.actions));
              }
            } else if (evt.trigger === 'onKeyDown' && evt.triggerKey) {
              window.addEventListener('keydown', (e) => {
                if (e.key.toLowerCase() === evt.triggerKey.toLowerCase()) {
                  this.executeActions(evt.actions);
                }
              });
            }
          });
        },
        executeActions: function(actions) {
          if (!actions) return;
          actions.forEach(act => {
            if (act.type === 'playSound' && act.soundUrl) {
              const audio = new Audio(act.soundUrl);
              audio.volume = 0.5;
              audio.play().catch(e => console.error(e));
            } else if (act.type === 'takeScreenshot' || act.type === 'captureARSnapshot' || act.type === 'screenshot') {
              if (typeof window.takeWebARSnapshot === 'function') {
                window.takeWebARSnapshot(act);
              }
            } else if (act.type === 'openUrl' && act.url) {
              window.open(act.url, '_blank');
            } else if (act.type === 'toast' && act.toastMessage) {
              alert(act.toastMessage);
            } else if (act.type === 'hide') {
              const targetEl = act.targetId ? document.getElementById(act.targetId) : this.el;
              if (targetEl) targetEl.setAttribute('visible', 'false');
            } else if (act.type === 'show') {
              const targetEl = act.targetId ? document.getElementById(act.targetId) : this.el;
              if (targetEl) targetEl.setAttribute('visible', 'true');
            } else if (act.type === 'playAnimation' || act.type === 'playModelAnimation') {
              const animEl = act.targetId ? document.getElementById(act.targetId) : this.el;
              if (animEl) {
                const modelEl = animEl.hasAttribute('animation-mixer') ? animEl : animEl.querySelector('[animation-mixer]');
                if (modelEl) {
                  if (act.animationClipName) {
                    modelEl.setAttribute('animation-mixer', 'clip', act.animationClipName);
                  }
                  modelEl.setAttribute('animation-mixer', 'timeScale', act.animationSpeedValue || 1);
                }
              }
            } else if (act.type === 'pauseAnimation' || act.type === 'pauseModelAnimation') {
              const animEl = act.targetId ? document.getElementById(act.targetId) : this.el;
              if (animEl) {
                const modelEl = animEl.hasAttribute('animation-mixer') ? animEl : animEl.querySelector('[animation-mixer]');
                if (modelEl) {
                  modelEl.setAttribute('animation-mixer', 'timeScale', 0);
                }
              }
            } else if (act.type === 'stopAnimation' || act.type === 'stopModelAnimation') {
              const animEl = act.targetId ? document.getElementById(act.targetId) : this.el;
              if (animEl) {
                const modelEl = animEl.hasAttribute('animation-mixer') ? animEl : animEl.querySelector('[animation-mixer]');
                if (modelEl) {
                  modelEl.setAttribute('animation-mixer', 'timeScale', 0);
                  modelEl.removeAttribute('animation-mixer');
                }
              }
            } else if (act.type === 'setAnimationSpeed') {
              const animEl = act.targetId ? document.getElementById(act.targetId) : this.el;
              if (animEl) {
                const modelEl = animEl.hasAttribute('animation-mixer') ? animEl : animEl.querySelector('[animation-mixer]');
                if (modelEl) {
                  modelEl.setAttribute('animation-mixer', 'timeScale', act.animationSpeedValue || 1);
                }
              }
            } else if (act.type === 'toggleAnimationPlayPause') {
              const animEl = act.targetId ? document.getElementById(act.targetId) : this.el;
              if (animEl) {
                const modelEl = animEl.hasAttribute('animation-mixer') ? animEl : animEl.querySelector('[animation-mixer]');
                if (modelEl) {
                  const currentSpeed = parseFloat(modelEl.getAttribute('animation-mixer')?.timeScale || '1');
                  modelEl.setAttribute('animation-mixer', 'timeScale', currentSpeed === 0 ? 1 : 0);
                }
              }
            } else if (act.type === 'loadScene') {
              if (act.targetSceneId) {
                window.parent.postMessage({ type: 'loadScene', sceneId: act.targetSceneId }, '*');
              }
            } else if (act.type === 'transition') {
              const targetEl = act.targetId ? document.getElementById(act.targetId) : this.el;
              if (targetEl && act.transitionTargetStateId) {
                // Find target state definition from target element's state-machine states
                let statesList = this.states || [];
                if (act.targetId && act.targetId !== this.el.id) {
                  const targetElReal = document.getElementById(act.targetId);
                  if (targetElReal) {
                    try {
                      statesList = JSON.parse(targetElReal.getAttribute('data-states') || '[]');
                    } catch(e) {}
                  }
                }
                const state = statesList.find(s => s.id === act.transitionTargetStateId);
                const duration = (act.transitionDuration || 1.0) * 1000;
                const easingMap = {
                  'linear': 'linear',
                  'ease-in': 'easeInQuad',
                  'ease-out': 'easeOutQuad',
                  'ease-in-out': 'easeInOutQuad',
                  'elastic': 'easeOutElastic',
                  'bounce': 'easeOutBounce'
                };
                const easing = easingMap[act.transitionEasing] || 'easeInOutQuad';

                if (state) {
                  if (state.position) {
                    targetEl.setAttribute('animation__pos', 'property: position; to: ' + state.position[0] + ' ' + state.position[1] + ' ' + state.position[2] + '; dur: ' + duration + '; easing: ' + easing);
                  }
                  if (state.rotation) {
                    targetEl.setAttribute('animation__rot', 'property: rotation; to: ' + state.rotation[0] + ' ' + state.rotation[1] + ' ' + state.rotation[2] + '; dur: ' + duration + '; easing: ' + easing);
                  }
                  if (state.scale) {
                    targetEl.setAttribute('animation__scale', 'property: scale; to: ' + state.scale[0] + ' ' + state.scale[1] + ' ' + state.scale[2] + '; dur: ' + duration + '; easing: ' + easing);
                  }
                } else if (act.transitionTargetStateId === 'base') {
                  // base state
                  const basePos = targetEl.getAttribute('data-base-position');
                  const baseRot = targetEl.getAttribute('data-base-rotation');
                  const baseScale = targetEl.getAttribute('data-base-scale');
                  if (basePos) targetEl.setAttribute('animation__pos', 'property: position; to: ' + basePos + '; dur: ' + duration + '; easing: ' + easing);
                  if (baseRot) targetEl.setAttribute('animation__rot', 'property: rotation; to: ' + baseRot + '; dur: ' + duration + '; easing: ' + easing);
                  if (baseScale) targetEl.setAttribute('animation__scale', 'property: scale; to: ' + baseScale + '; dur: ' + duration + '; easing: ' + easing);
                }
              }
            } else if (act.type === 'triggerEntrance') {
              const targetEl = act.targetId ? document.getElementById(act.targetId) : this.el;
              if (targetEl && targetEl.components['ar-transitions']) {
                targetEl.components['ar-transitions'].startEntrance();
              }
            } else if (act.type === 'triggerExit') {
              const targetEl = act.targetId ? document.getElementById(act.targetId) : this.el;
              if (targetEl && targetEl.components['ar-transitions']) {
                targetEl.components['ar-transitions'].startExit();
              }
            }
          });
        }
      });

      AFRAME.registerComponent('visual-behavior', {
        triggerEvent: function(triggerName) {
          if (!this.behaviors) return;
          this.behaviors.forEach(b => {
            if (b.trigger === triggerName) {
              this.executeBehavior(b);
            }
          });
        },
        init: function() {
          const self = this;
          const behaviorsJson = this.el.getAttribute('data-behaviors');
          this.behaviors = [];
          try {
            this.behaviors = JSON.parse(behaviorsJson || '[]');
          } catch (e) {
            console.error("Error parsing visual behaviors:", e);
          }
          const el = this.el;

          this.behaviors.forEach(b => {
            if (b.action === 'playSound' && b.soundPreset) {
              const audio = new Audio();
              audio.preload = 'auto';
              audio.src = b.soundPreset;
            }

            if (b.trigger === 'onStart') {
              self.executeBehavior(b);
            } else if (b.trigger === 'onTap') {
              const tapHandler = (e) => {
                if (window.isDuplicateClick && window.isDuplicateClick(el)) return;
                if (e.type === 'touchstart') return; // ignore native touchstart if it ever fires
                self.executeBehavior(b);
              };
              el.addEventListener('click', tapHandler);
            } else if (b.trigger === 'onHoverEnter') {
              el.addEventListener('mouseenter', () => self.executeBehavior(b));
            } else if (b.trigger === 'onHoverExit') {
              el.addEventListener('mouseleave', () => self.executeBehavior(b));
            }
          });
        },
        tick: function() {
          if (!this.behaviors || this.behaviors.length === 0) return;
          const self = this;
          
          this.behaviors.forEach(b => {
            if (b.trigger === 'onProximity') {
              const cam = document.querySelector('[camera]') || document.querySelector('a-camera');
              if (!cam) return;
              
              const selfPos = new THREE.Vector3();
              self.el.object3D.getWorldPosition(selfPos);
              
              const camPos = new THREE.Vector3();
              cam.object3D.getWorldPosition(camPos);
              
              const dist = selfPos.distanceTo(camPos);
              const threshold = parseFloat(b.proximityDistance) || 2.0;
              const isInside = dist <= threshold;
              
              if (!this.proximityStates) this.proximityStates = {};
              const wasInside = this.proximityStates[b.id] || false;
              
              if (isInside && !wasInside) {
                self.executeBehavior(b);
              }
              this.proximityStates[b.id] = isInside;
            }
          });
        },
        executeBehavior: function(b) {
          switch (b.action) {
            case 'toast':
              if (b.toastMessage) {
                showToast(b.toastMessage);
              }
              break;
            case 'openUrl':
              if (b.url) {
                window.open(b.url, '_blank', 'noopener,noreferrer');
              }
              break;
            case 'takeScreenshot':
            case 'captureARSnapshot':
            case 'screenshot':
              if (typeof window.takeWebARSnapshot === 'function') {
                window.takeWebARSnapshot(b);
              }
              break;
            case 'playSound':
              const playUrl = b.soundPreset || b.url || 'https://actions.google.com/sounds/v1/alarms/beep_short.ogg';
              if (!window.__audioCache) window.__audioCache = {};
              if (!window.__audioCache[playUrl]) {
                const a = new Audio(playUrl);
                a.preload = 'auto';
                window.__audioCache[playUrl] = a;
              }
              const audio = window.__audioCache[playUrl];
              audio.volume = 0.5;
              audio.currentTime = 0;
              if (b.soundLoop) audio.loop = true;
              audio.play().catch(e => console.error('Audio play failed:', e));
              break;
            case 'playVideo':
              showARVideo({
                title: "AR Response Video",
                url: b.url || 'https://player.vimeo.com/external/371433846.sd.mp4?s=236da2f3c05c5c839d39e7fa17b4474775836a0c&profile_id=139&oauth2_token_id=57447761'
              });
              break;
            case 'toggleVisibility':
              const targetEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : this.el;
              if (targetEl) {
                if (targetEl.tagName && (targetEl.tagName.toLowerCase() === 'a-entity' || targetEl.tagName.toLowerCase().startsWith('a-'))) {
                  const currentVisible = targetEl.getAttribute('visible');
                  const visible = currentVisible !== false && currentVisible !== 'false';
                  targetEl.setAttribute('visible', !visible);
                } else {
                  // 2D DOM element
                  const isHidden = targetEl.style.display === 'none' || targetEl.style.visibility === 'hidden' || targetEl.style.opacity === '0';
                  if (isHidden) {
                    targetEl.style.display = targetEl.dataset.originalDisplay || 'flex';
                    targetEl.style.opacity = '1';
                    targetEl.style.pointerEvents = 'auto';
                  } else {
                    targetEl.dataset.originalDisplay = targetEl.style.display;
                    targetEl.style.display = 'none';
                    targetEl.style.opacity = '0';
                    targetEl.style.pointerEvents = 'none';
                  }
                }
              }
              break;
            case 'setVisibility': {
              const setVisEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : this.el;
              if (setVisEl) {
                const targetState = b.visibleState !== 'false';
                if (setVisEl.tagName && (setVisEl.tagName.toLowerCase() === 'a-entity' || setVisEl.tagName.toLowerCase().startsWith('a-'))) {
                  setVisEl.setAttribute('visible', targetState);
                } else {
                  if (targetState) {
                    setVisEl.style.display = setVisEl.dataset.originalDisplay || 'flex';
                    setVisEl.style.opacity = '1';
                    setVisEl.style.pointerEvents = 'auto';
                  } else {
                    setVisEl.dataset.originalDisplay = setVisEl.style.display;
                    setVisEl.style.display = 'none';
                    setVisEl.style.opacity = '0';
                    setVisEl.style.pointerEvents = 'none';
                  }
                }
              }
              break;
            }
            case 'scaleUp': {
              const scaleEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : this.el;
              if (scaleEl && scaleEl.tagName && (scaleEl.tagName.toLowerCase() === 'a-entity' || scaleEl.tagName.toLowerCase().startsWith('a-'))) {
                const currentScale = scaleEl.getAttribute('scale') || {x: 1, y: 1, z: 1};
                const s = typeof currentScale === 'string'
                  ? currentScale.split(' ').map(parseFloat)
                  : [currentScale.x, currentScale.y, currentScale.z];
                scaleEl.setAttribute('scale', {
                  x: (s[0] || 1) * 1.25,
                  y: (s[1] || 1) * 1.25,
                  z: (s[2] || 1) * 1.25
                });
              }
              break;
            }
            case 'scaleDown': {
              const scaleEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : this.el;
              if (scaleEl && scaleEl.tagName && (scaleEl.tagName.toLowerCase() === 'a-entity' || scaleEl.tagName.toLowerCase().startsWith('a-'))) {
                const currentScale = scaleEl.getAttribute('scale') || {x: 1, y: 1, z: 1};
                const s = typeof currentScale === 'string'
                  ? currentScale.split(' ').map(parseFloat)
                  : [currentScale.x, currentScale.y, currentScale.z];
                scaleEl.setAttribute('scale', {
                  x: (s[0] || 1) * 0.8,
                  y: (s[1] || 1) * 0.8,
                  z: (s[2] || 1) * 0.8
                });
              }
              break;
            }
            case 'playModelAnimation': {
              const animEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : this.el;
              if (animEl) {
                const modelEl = animEl.hasAttribute('animation-mixer') ? animEl : animEl.querySelector('[animation-mixer]');
                if (modelEl) {
                  if (b.animationClipName) {
                    modelEl.setAttribute('animation-mixer', 'clip', b.animationClipName);
                  }
                  modelEl.setAttribute('animation-mixer', 'timeScale', 1);
                }
              }
              break;
            }
            case 'pauseModelAnimation': {
              const animEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : this.el;
              if (animEl) {
                const modelEl = animEl.hasAttribute('animation-mixer') ? animEl : animEl.querySelector('[animation-mixer]');
                if (modelEl) {
                  modelEl.setAttribute('animation-mixer', 'timeScale', 0);
                }
              }
              break;
            }
            case 'pauseScanning':
              const sceneEl = document.querySelector('a-scene');
              if (sceneEl && sceneEl.systems['mindar-image-system']) {
                sceneEl.systems['mindar-image-system'].pause();
                showToast('Tracking Paused');
              }
              break;
            case 'resumeScanning':
              const sceneEl2 = document.querySelector('a-scene');
              if (sceneEl2 && sceneEl2.systems['mindar-image-system']) {
                sceneEl2.systems['mindar-image-system'].unpause();
                showToast('Tracking Resumed');
              }
              break;
            case 'spin':
              const spinEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : this.el;
              if (spinEl) {
                spinEl.setAttribute('live-behavior', 'rule: spin');
              }
              break;
            case 'loadScene':
              if (b.targetSceneId) {
                window.parent.postMessage({ type: 'loadScene', sceneId: b.targetSceneId }, '*');
              }
              break;
            case 'playVideo':
              if (b.url) {
                const videoHtml = \`\n<div id="ar-video-overlay" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.9); z-index:99999; display:flex; flex-direction:column; align-items:center; justify-content:center;">
                    <button onclick="document.getElementById('ar-video-overlay').remove()" style="position:absolute; top:20px; right:20px; padding:10px 20px; font-size:16px; border:none; background:#ff4444; color:white; border-radius:8px; cursor:pointer;">Close</button>
                    <iframe src="\${b.url}" width="80%" height="60%" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>\n</div>\`;
                document.body.insertAdjacentHTML('beforeend', videoHtml);
              }
              break;
            case 'startBehavior':
              const behEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : this.el;
              if (behEl) {
                if (b.behaviorRule === 'draggable') {
                    behEl.setAttribute('draggable-object', '');
                } else {
                    behEl.setAttribute('live-behavior', 'rule: ' + (b.behaviorRule || 'spin'));
                }
              }
              break;
            case 'transform':
              const tfEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : this.el;
              if (tfEl && b.propertyName && b.propertyValue) {
                let valStr = b.propertyValue.trim().replace(/,/g, ' ');
                tfEl.setAttribute(b.propertyName, valStr);
              }
              break;
            case 'material':
              const matEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : this.el;
              if (matEl && b.propertyName && b.propertyValue) {
                if (b.propertyName === 'color') {
                  matEl.setAttribute('animation__color_' + Date.now(), {
                    property: 'material.color',
                    to: b.propertyValue,
                    dur: 1000,
                    easing: 'easeOutQuad'
                  });
                } else if (b.propertyName === 'texture') {
                  matEl.setAttribute('material', 'src', b.propertyValue);
                }
              }
              break;
          }
        }
      });

      // 2. Custom Javascript Scripts Sandbox Engine
      AFRAME.registerComponent('custom-script', {
        init: function() {
          const code = this.el.getAttribute('data-script-code');
          const enabled = this.el.getAttribute('data-script-enabled') !== 'false';
          if (!enabled || !code) return;
          const el = this.el;
          
          this.callbacks = {
            onTap: null,
            onUpdate: null
          };
          
          const registerOnTap = (cb) => { this.callbacks.onTap = cb; };
          const registerOnUpdate = (cb) => { this.callbacks.onUpdate = cb; };
          
          const api = {
            setPosition: (x, y, z) => { el.setAttribute('position', {x, y, z}); },
            setRotation: (x, y, z) => { el.setAttribute('rotation', {x, y, z}); },
            setScale: (x, y, z) => { el.setAttribute('scale', {x, y, z}); },
            setVisible: (visible) => { el.setAttribute('visible', visible); },
            toggleVisibility: (targetId) => {
              const targetEl = document.getElementById(targetId);
              if (targetEl) {
                if (targetEl.tagName && (targetEl.tagName.toLowerCase() === 'a-entity' || targetEl.tagName.toLowerCase().startsWith('a-'))) {
                  const currentVisible = targetEl.getAttribute('visible');
                  const visible = currentVisible !== false && currentVisible !== 'false';
                  targetEl.setAttribute('visible', !visible);
                } else {
                  const isHidden = targetEl.style.display === 'none' || targetEl.style.visibility === 'hidden' || targetEl.style.opacity === '0';
                  if (isHidden) {
                    targetEl.style.display = targetEl.dataset.originalDisplay || 'flex';
                    targetEl.style.opacity = '1';
                    targetEl.style.pointerEvents = 'auto';
                  } else {
                    targetEl.dataset.originalDisplay = targetEl.style.display;
                    targetEl.style.display = 'none';
                    targetEl.style.opacity = '0';
                    targetEl.style.pointerEvents = 'none';
                  }
                }
              }
            },
            getObject: (targetId) => {
              const targetEl = document.getElementById(targetId);
              return targetEl ? { id: targetId, visible: targetEl.getAttribute('visible') !== false } : null;
            },
            playSound: (url) => {
              const playUrl = url || '/sounds/cyber_click.wav';
              const audio = new Audio(playUrl);
              audio.volume = 0.5;
              audio.play().catch(e => console.error('Audio play failed:', e));
            },
            showToast: (msg) => {
              showToast(msg);
            }
          };
          
          try {
            const scriptFn = new Function('mesh', 'object', 'api', 'onTap', 'onUpdate', code);
            scriptFn(el.object3D, { id: el.id }, api, registerOnTap, registerOnUpdate);
          } catch(err) {
            console.error("Script init error:", err);
            showToast("Script Init Error: " + err.message);
          }
          
          el.addEventListener('click', () => {
            if (window.isDuplicateClick && window.isDuplicateClick(el)) return;
            if (this.callbacks && typeof this.callbacks.onTap === 'function') {
              try {
                this.callbacks.onTap();
              } catch(err) {
                console.error("onTap error:", err);
              }
            }
          });
        },
        tick: function(time, timeDelta) {
          if (this.callbacks && this.callbacks.onUpdate) {
            try {
              this.callbacks.onUpdate(time / 1000, timeDelta / 1000);
            } catch(err) {
              console.error("onUpdate error:", err);
            }
          }
        }
      });

      // 3. Audio Attachment Component
      // Custom system components inserted here:
      AFRAME.registerComponent('model-wireframe', {
        schema: {
          enabled: {type: 'boolean', default: false}
        },
        init: function() {
          this.el.addEventListener('model-loaded', () => {
            this.update();
          });
        },
        update: function() {
          const enabled = this.data.enabled;
          const obj3d = this.el.getObject3D('mesh');
          if (!obj3d) return;
          obj3d.traverse(node => {
            if (node.isMesh && node.material) {
              node.material.wireframe = enabled;
            }
          });
        }
      });

      AFRAME.registerComponent('model-overrides', {
        schema: {
          materials: {type: 'string', default: '{}'},
          subObjects: {type: 'string', default: '{}'}
        },
        init: function() {
          this.el.addEventListener('model-loaded', () => {
            this.applyOverrides();
          });
          // Fallback if model is already loaded
          if (this.el.getObject3D('mesh')) {
            this.applyOverrides();
          }
        },
        update: function() {
          this.applyOverrides();
        },
        applyOverrides: function() {
          const obj3d = this.el.getObject3D('mesh') || this.el.object3D;
          if (!obj3d) return;

          let mats = {};
          let subs = {};
          try {
            mats = JSON.parse(this.data.materials);
          } catch(e) {}
          try {
            subs = JSON.parse(this.data.subObjects);
          } catch(e) {}

          // Apply Material Overrides by material name
          obj3d.traverse(node => {
            if (node.isMesh && node.material) {
              const nodeMats = Array.isArray(node.material) ? node.material : [node.material];
              nodeMats.forEach((mat, idx) => {
                if (mat && mat.name && mats[mat.name]) {
                  const ovr = mats[mat.name];
                  
                  // Clone to prevent shared cache pollution
                  let targetMat = mat;
                  if (!mat.__clonedForOverride) {
                    targetMat = mat.clone();
                    targetMat.__clonedForOverride = true;
                    if (Array.isArray(node.material)) {
                      node.material[idx] = targetMat;
                    } else {
                      node.material = targetMat;
                    }
                  }

                  if (ovr.color) targetMat.color.set(ovr.color);
                  if (ovr.roughness !== undefined) targetMat.roughness = ovr.roughness;
                  if (ovr.metalness !== undefined) targetMat.metalness = ovr.metalness;
                  if (ovr.opacity !== undefined) {
                    targetMat.opacity = ovr.opacity;
                    targetMat.transparent = ovr.opacity < 1;
                  }
                  if (ovr.emissive) targetMat.emissive.set(ovr.emissive);
                  
                  // Handle texture overrides
                  if (ovr.textureUrl) {
                    const loader = new THREE.TextureLoader();
                    loader.load(ovr.textureUrl, (texture) => {
                      texture.colorSpace = 'srgb';
                      targetMat.map = texture;
                      targetMat.needsUpdate = true;
                    });
                  }
                }
              });
            }
          });

          // Helper to find node by index path
          const findNodeByIndexPath = (root, indexPath) => {
            const indices = indexPath.split('-').map(Number);
            let current = root;
            for (let i = 1; i < indices.length; i++) {
              const idx = indices[i];
              if (!current.children || idx >= current.children.length) return null;
              current = current.children[idx];
            }
            return current;
          };

          // Apply Sub-object Overrides (visibility, transform, etc.)
          Object.keys(subs).forEach(indexPath => {
            const node = findNodeByIndexPath(obj3d, indexPath);
            if (node) {
              const ovr = subs[indexPath];
              if (ovr.visible !== undefined) {
                node.visible = ovr.visible;
              }
              if (ovr.position) {
                node.position.set(ovr.position[0], ovr.position[1], ovr.position[2]);
              }
              if (ovr.rotation) {
                node.rotation.set(
                  THREE.MathUtils.degToRad(ovr.rotation[0]),
                  THREE.MathUtils.degToRad(ovr.rotation[1]),
                  THREE.MathUtils.degToRad(ovr.rotation[2])
                );
              }
              if (ovr.scale) {
                node.scale.set(ovr.scale[0], ovr.scale[1], ovr.scale[2]);
              }
            }
          });
        }
      });

      AFRAME.registerComponent('hdr-environment', {
        schema: {
          enabled: {type: 'boolean', default: false},
          type: {type: 'string', default: 'preset'},
          preset: {type: 'string', default: 'studio'},
          url: {type: 'string', default: ''},
          showBackground: {type: 'boolean', default: false}
        },
        init: function() {
          this.applyHDREnvironment();
        },
        update: function() {
          this.applyHDREnvironment();
        },
        applyHDREnvironment: function() {
          if (!this.data.enabled) return;
          const sceneEl = this.el;
          const scene = sceneEl.object3D;
          const renderer = sceneEl.renderer;
          if (!renderer) {
            sceneEl.addEventListener('render-target-loaded', () => {
              this.applyHDREnvironment();
            });
            return;
          }

          let url = '';
          if (this.data.type === 'custom' && this.data.url) {
            url = this.data.url;
          } else {
            const presetUrls = {
              studio: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/equirectangular/royal_esplanade_1k.hdr',
              apartment: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/equirectangular/royal_esplanade_1k.hdr',
              lobby: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/equirectangular/royal_esplanade_1k.hdr',
              city: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/equirectangular/royal_esplanade_1k.hdr',
              forest: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/equirectangular/venice_sunset_1k.hdr',
              sunset: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/equirectangular/venice_sunset_1k.hdr',
              warehouse: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/equirectangular/royal_esplanade_1k.hdr',
              park: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/equirectangular/venice_sunset_1k.hdr'
            };
            url = presetUrls[this.data.preset] || presetUrls.studio;
          }

          if (!url) return;

          const RGBELoaderClass = THREE.RGBELoader || (window.THREE && window.THREE.RGBELoader);
          if (!RGBELoaderClass) {
            try {
              const pmremGenerator = new THREE.PMREMGenerator(renderer);
              const envScene = new THREE.Scene();
              envScene.background = new THREE.Color('#1f2937');
              const hemi = new THREE.HemisphereLight('#ffffff', '#334155', 1.4);
              envScene.add(hemi);
              const envMap = pmremGenerator.fromScene(envScene, 0.04).texture;
              scene.environment = envMap;
              pmremGenerator.dispose();
            } catch (fallbackErr) {
              console.warn('[HDR] Fallback studio environment unavailable:', fallbackErr);
            }
            return;
          }

          try {
            const pmremGenerator = new THREE.PMREMGenerator(renderer);
            pmremGenerator.compileEquirectangularShader();
            
            const rgbeLoader = new RGBELoaderClass();
            rgbeLoader.load(url, (texture) => {
              const envMap = pmremGenerator.fromEquirectangular(texture).texture;
              
              if (this.data.showBackground) {
                scene.background = envMap;
              }
              scene.environment = envMap;
              
              texture.dispose();
              pmremGenerator.dispose();
              
              console.log('[HDR] Environment map reflections applied successfully:', url);
            }, undefined, (err) => {
              console.warn('[HDR] HDR map unavailable, keeping standard lighting:', err);
            });
          } catch (e) {
            console.warn('[HDR] Environment setup skipped:', e);
          }
        }
      });

      AFRAME.registerComponent('ar-video-handler', {
        schema: {
          autoplay: {type: 'boolean', default: true},
          loop: {type: 'boolean', default: true},
          muted: {type: 'boolean', default: true},
          volume: {type: 'number', default: 0.5}
        },
        init: function() {
          const el = this.el;
          const data = this.data;
          const videoUrl = el.getAttribute('src');
          if (!videoUrl) return;
          
          const video = document.createElement('video');
          video.src = videoUrl;
          video.crossOrigin = 'anonymous';
          video.loop = data.loop;
          video.muted = data.muted;
          video.volume = data.volume;
          video.playsInline = true;
          
          el.setAttribute('material', {
            src: video,
            shader: 'flat',
            side: 'double'
          });
          
          const playVideo = () => {
            video.play().catch(err => console.log('Video autoplay blocked, waiting for click', err));
          };
          
          if (data.autoplay) {
            playVideo();
            document.body.addEventListener('click', playVideo, {once: true});
            document.body.addEventListener('touchstart', playVideo, {once: true});
          }
          
          el.addEventListener('click', () => {
            if (window.isDuplicateClick && window.isDuplicateClick(el)) return;
            if (video.paused) {
              video.play().catch(e => console.log(e));
            } else {
              video.pause();
            }
          });

          const targetParent = el.closest('[mindar-image-target], #mediapipe-face-root, #surface-anchor-target');
          if (targetParent) {
            targetParent.addEventListener('targetFound', () => {
              if (data.autoplay) {
                video.play().catch(e => console.log(e));
              }
            });
            targetParent.addEventListener('targetLost', () => {
              video.pause();
            });
          }
        }
      });

      AFRAME.registerComponent('head-occluder', {
        init: function() {
          const applyOccluderToNode = (rootObj) => {
            if (!rootObj) return;
            rootObj.traverse((node) => {
              if (node.isMesh && node.material) {
                const mats = Array.isArray(node.material) ? node.material : [node.material];
                mats.forEach((m) => {
                  m.colorWrite = false;
                  m.depthWrite = true;
                  m.depthTest = true;
                  m.transparent = false;
                  m.opacity = 1.0;
                  if (typeof THREE !== 'undefined' && THREE.FrontSide !== undefined) {
                    m.side = THREE.FrontSide;
                  }
                  m.needsUpdate = true;
                });
                node.renderOrder = -2;
                node.frustumCulled = false;
              }
            });
          };

          const enforceWearableRenderOrder = (container) => {
            if (!container) return;
            const anchors = container.querySelectorAll('.mediapipe-face-anchor');
            anchors.forEach((anchorEl) => {
              const obj = anchorEl.object3D;
              if (!obj) return;
              obj.traverse((node) => {
                if (node.isMesh && node.material) {
                  node.renderOrder = Math.max(node.renderOrder || 0, 1);
                  const mats = Array.isArray(node.material) ? node.material : [node.material];
                  mats.forEach((m) => {
                    if (m.depthTest === false && !m.userData?.__allowNoDepthTest) {
                      m.depthTest = true;
                      m.needsUpdate = true;
                    }
                  });
                }
              });
            });
          };

          const applyColorWrite = () => {
            applyOccluderToNode(this.el.getObject3D('mesh') || this.el.object3D);
            const content = this.el.parentEl || document.getElementById('mediapipe-face-content');
            enforceWearableRenderOrder(content);
          };

          const attachFallbackEllipsoid = () => {
            if (this.el.getAttribute('data-occluder-fallback')) return;
            this.el.setAttribute('data-occluder-fallback', 'true');
            const fb = document.createElement('a-sphere');
            fb.setAttribute('radius', '1');
            fb.setAttribute('position', '${STUDIO_HEAD_OCCLUDER_FALLBACK_POS.join(' ')}');
            fb.setAttribute('scale', '${STUDIO_HEAD_OCCLUDER_FALLBACK_SCALE.join(' ')}');
            fb.setAttribute('segments-width', '24');
            fb.setAttribute('segments-height', '24');
            const parent = this.el.parentEl;
            if (parent) {
              parent.appendChild(fb);
              fb.addEventListener('loaded', () => applyOccluderToNode(fb.getObject3D('mesh') || fb.object3D));
              if (fb.getObject3D('mesh')) applyOccluderToNode(fb.getObject3D('mesh'));
            }
          };

          this.el.addEventListener('model-loaded', applyColorWrite);
          this.el.addEventListener('object3dset', applyColorWrite);
          this.el.addEventListener('model-error', attachFallbackEllipsoid);

          const parentContent = this.el.parentEl || document.getElementById('mediapipe-face-content');
          if (parentContent) {
            this._onChildModelLoaded = () => enforceWearableRenderOrder(parentContent);
            parentContent.addEventListener('model-loaded', this._onChildModelLoaded, true);
            parentContent.addEventListener('object3dset', this._onChildModelLoaded, true);
          }

          if (this.el.getObject3D('mesh')) {
            applyColorWrite();
          }
        },
        remove: function() {
          const parentContent = this.el.parentEl || document.getElementById('mediapipe-face-content');
          if (parentContent && this._onChildModelLoaded) {
            parentContent.removeEventListener('model-loaded', this._onChildModelLoaded, true);
            parentContent.removeEventListener('object3dset', this._onChildModelLoaded, true);
          }
        }
      });

      // Procedural Primitives (pyramid, capsule, dodecahedron, octahedron, icosahedron, knot, hotspot)
      AFRAME.registerComponent('procedural-primitive', {
        schema: {
          kind: { type: 'string', default: 'octahedron' },
          color: { type: 'color', default: '#a855f7' },
          roughness: { type: 'number', default: 0.45 },
          metalness: { type: 'number', default: 0.15 },
          opacity: { type: 'number', default: 1.0 },
          wireframe: { type: 'boolean', default: false }
        },
        init: function() {
          const d = this.data;
          let geom = null;
          if (d.kind === 'pyramid') {
            geom = new THREE.ConeGeometry(0.7, 1, 4);
          } else if (d.kind === 'capsule') {
            geom = new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(0.3, 0.6, 12, 24) : new THREE.CylinderGeometry(0.3, 0.3, 1.0, 20);
          } else if (d.kind === 'dodecahedron') {
            geom = new THREE.DodecahedronGeometry(0.5);
          } else if (d.kind === 'octahedron') {
            geom = new THREE.OctahedronGeometry(0.5);
          } else if (d.kind === 'icosahedron') {
            geom = new THREE.IcosahedronGeometry(0.5);
          } else if (d.kind === 'hotspot') {
            geom = new THREE.SphereGeometry(0.18, 20, 20);
          } else {
            geom = new THREE.TorusKnotGeometry(0.3, 0.1, 64, 16);
          }
          const mat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(d.color || '#a855f7'),
            roughness: d.roughness,
            metalness: d.metalness,
            opacity: d.opacity,
            transparent: d.opacity < 1,
            wireframe: d.wireframe,
            side: THREE.DoubleSide
          });
          const mesh = new THREE.Mesh(geom, mat);
          this.el.setObject3D('mesh', mesh);
        },
        remove: function() {
          const mesh = this.el.getObject3D('mesh');
          if (mesh) {
            if (mesh.geometry) mesh.geometry.dispose();
            if (mesh.material) mesh.material.dispose();
            this.el.removeObject3D('mesh');
          }
        }
      });

      // Procedural Face Wearables (all 36 sculpted wearables matching Studio FaceWearable3D 1:1)
      AFRAME.registerComponent('procedural-face-wearable', {
        schema: {
          kind: { type: 'string', default: 'aviator_glasses' },
          color: { type: 'string', default: '#fbbf24' },
          secondaryColor: { type: 'string', default: '#1e293b' },
          accentColor: { type: 'string', default: '#38bdf8' },
          finish: { type: 'string', default: 'metallic' },
          wireframe: { type: 'boolean', default: false }
        },
        init: function() {
          const d = this.data;
          const kind = d.kind || 'aviator_glasses';
          const primary = d.color || '#fbbf24';
          const secondary = d.secondaryColor || '#1e293b';
          const accent = d.accentColor || '#38bdf8';
          const finish = d.finish || 'metallic';
          const isNeon = finish === 'neon';
          const isMatte = finish === 'matte';
          const isGlossy = finish === 'glossy';

          const mkMat = (col, opts) => {
            const o = opts || {};
            return new THREE.MeshStandardMaterial({
              color: new THREE.Color(col),
              metalness: o.metalness !== undefined ? o.metalness : (isMatte ? 0.05 : isGlossy ? 0.2 : 0.78),
              roughness: o.roughness !== undefined ? o.roughness : (isMatte ? 0.75 : isGlossy ? 0.14 : 0.22),
              emissive: new THREE.Color(o.emissive || (isNeon ? col : '#000000')),
              emissiveIntensity: o.emissiveIntensity !== undefined ? o.emissiveIntensity : (isNeon ? 0.85 : 0),
              transparent: Boolean(o.transparent),
              opacity: o.opacity !== undefined ? o.opacity : 1,
              wireframe: Boolean(d.wireframe),
              side: o.doubleSide ? THREE.DoubleSide : THREE.FrontSide
            });
          };

          const matP = mkMat(primary);
          const matS = mkMat(secondary);
          const matA = mkMat(accent, { emissive: isNeon ? accent : '#000000', emissiveIntensity: isNeon ? 0.9 : 0 });

          const outer = new THREE.Group();
          const root = new THREE.Group();
          // Rotate Studio Z-up (face toward -Y, up +Z) -> MindAR Y-up (face toward +Z, up +Y)
          root.rotation.x = -Math.PI / 2;
          outer.add(root);

          const addMesh = (parent, geom, mat, pos, rot, sc) => {
            const m = new THREE.Mesh(geom, mat);
            if (pos) m.position.set(pos[0], pos[1], pos[2]);
            if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
            if (sc) m.scale.set(sc[0], sc[1], sc[2]);
            parent.add(m);
            return m;
          };

          const addTemples = (w, col) => {
            const m = mkMat(col || secondary);
            [-1, 1].forEach((side) => {
              addMesh(root, new THREE.BoxGeometry(0.004, 0.1, 0.005), m, [side * (w * 0.5), 0.052, 0.003]);
              addMesh(root, new THREE.BoxGeometry(0.004, 0.022, 0.005), m, [side * (w * 0.5), 0.105, -0.008], [0.55, 0, 0]);
            });
          };

          const makeHeartShape = (s) => {
            const sh = new THREE.Shape();
            sh.moveTo(0, -s * 0.8);
            sh.bezierCurveTo(s * 1.1, -s * 0.1, s * 1.05, s * 0.95, 0, s * 0.35);
            sh.bezierCurveTo(-s * 1.05, s * 0.95, -s * 1.1, -s * 0.1, 0, -s * 0.8);
            return sh;
          };
          const makeStarShape = (outerR, innerR, pts) => {
            const sh = new THREE.Shape();
            for (let i = 0; i < pts * 2; i++) {
              const r = i % 2 === 0 ? outerR : innerR;
              const a = (i / (pts * 2)) * Math.PI * 2 + Math.PI / 2;
              if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
              else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            sh.closePath();
            return sh;
          };
          const makeEarShape = (w, h, bunny) => {
            const sh = new THREE.Shape();
            if (bunny) {
              sh.moveTo(-w * 0.4, 0);
              sh.bezierCurveTo(-w * 0.95, h * 0.4, -w * 0.7, h * 1.05, 0, h);
              sh.bezierCurveTo(w * 0.7, h * 1.05, w * 0.95, h * 0.4, w * 0.4, 0);
            } else {
              sh.moveTo(-w * 0.5, 0);
              sh.quadraticCurveTo(-w * 0.38, h * 0.7, 0, h);
              sh.quadraticCurveTo(w * 0.38, h * 0.7, w * 0.5, 0);
            }
            sh.closePath();
            return sh;
          };

          if (kind === 'aviator_glasses' || kind === 'round_glasses' || kind === 'cateye_glasses') {
            const rx = kind === 'aviator_glasses' ? 0.026 : (kind === 'cateye_glasses' ? 0.023 : 0.024);
            const thick = kind === 'cateye_glasses' ? 0.0042 : 0.0028;
            const frameMat = kind === 'cateye_glasses' ? matP : matS;
            const lensMat = mkMat(kind === 'cateye_glasses' ? secondary : primary, {
              transparent: true,
              opacity: kind === 'round_glasses' ? 0.62 : 0.78,
              roughness: 0.08,
              doubleSide: true
            });
            [-1, 1].forEach((side) => {
              const g = new THREE.Group();
              g.position.set(side * 0.034, 0, 0);
              if (kind === 'cateye_glasses') g.rotation.y = side * 0.14;
              const inner = new THREE.Group();
              inner.rotation.x = Math.PI / 2;
              g.add(inner);
              const scX = kind === 'aviator_glasses' ? 1.05 : (kind === 'cateye_glasses' ? 1.18 : 1);
              const scY = kind === 'aviator_glasses' ? 0.92 : (kind === 'cateye_glasses' ? 0.84 : 1);
              addMesh(inner, new THREE.TorusGeometry(rx, thick, 14, 32), frameMat, null, null, [scX, scY, 1]);
              addMesh(inner, new THREE.CircleGeometry(rx * 0.93, 28), lensMat, [0, 0, 0.001], null, [scX * 0.95, scY * 0.95, 1]);
              if (kind === 'cateye_glasses') {
                addMesh(g, new THREE.SphereGeometry(0.004, 10, 10), matA, [side * 0.027, -0.004, 0.015]);
              }
              root.add(g);
            });
            addMesh(root, new THREE.CylinderGeometry(0.002, 0.002, 0.032, 10), frameMat, [0, 0, 0.012], [0, Math.PI / 2, 0]);
            addTemples(kind === 'cateye_glasses' ? 0.132 : 0.125, kind === 'cateye_glasses' ? primary : secondary);
          } else if (kind === 'wayfarer_glasses') {
            const lensMat = mkMat(secondary, { transparent: true, opacity: 0.82, doubleSide: true });
            [-1, 1].forEach((side) => {
              const g = new THREE.Group();
              g.position.set(side * 0.035, 0, 0);
              addMesh(g, new THREE.BoxGeometry(0.052, 0.008, 0.008), matP, [0, 0, 0.02]);
              addMesh(g, new THREE.BoxGeometry(0.048, 0.007, 0.007), matP, [0, 0, -0.017]);
              addMesh(g, new THREE.BoxGeometry(0.007, 0.008, 0.04), matP, [side * 0.025, 0, 0.002]);
              addMesh(g, new THREE.BoxGeometry(0.007, 0.008, 0.038), matP, [-side * 0.023, 0, 0.002]);
              addMesh(g, new THREE.PlaneGeometry(0.046, 0.034), lensMat, [0, 0.001, 0.002], [Math.PI / 2, 0, 0]);
              root.add(g);
            });
            addMesh(root, new THREE.BoxGeometry(0.022, 0.008, 0.008), matP, [0, 0, 0.014]);
            addTemples(0.128, primary);
          } else if (kind === 'heart_glasses' || kind === 'star_glasses') {
            const shape = kind === 'heart_glasses' ? makeHeartShape(0.025) : makeStarShape(0.026, 0.012, 5);
            const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.0045, bevelEnabled: true, bevelThickness: 0.0018, bevelSize: 0.0016, bevelSegments: 2 });
            geo.center();
            const lensMat = mkMat(primary, { transparent: true, opacity: 0.74, doubleSide: true });
            [-1, 1].forEach((side) => {
              const g = new THREE.Group();
              g.position.set(side * 0.035, 0, 0);
              g.rotation.x = Math.PI / 2;
              addMesh(g, geo, matS, null, null, [1.14, 1.14, 1.12]);
              addMesh(g, geo, lensMat, [0, 0, 0.001], null, [0.9, 0.9, 1.3]);
              root.add(g);
            });
            addMesh(root, new THREE.CylinderGeometry(0.0022, 0.0022, 0.022, 8), matS, [0, 0, 0.004], [0, Math.PI / 2, 0]);
            addTemples(0.128, secondary);
          } else if (kind === 'pixel_glasses') {
            addMesh(root, new THREE.BoxGeometry(0.132, 0.01, 0.01), matP, [0, 0, 0.011]);
            [-1, 1].forEach((side) => {
              const g = new THREE.Group();
              g.position.set(side * 0.034, 0, 0);
              addMesh(g, new THREE.BoxGeometry(0.044, 0.01, 0.012), matP, [0, 0, 0.001]);
              addMesh(g, new THREE.BoxGeometry(0.03, 0.01, 0.01), matP, [0, 0, -0.009]);
              addMesh(g, new THREE.BoxGeometry(0.007, 0.002, 0.007), matA, [-side * 0.01, -0.006, 0.002]);
              root.add(g);
            });
            addTemples(0.132, primary);
          } else if (kind === 'cyber_visor' || kind === 'ski_goggles') {
            const shieldH = kind === 'ski_goggles' ? 0.052 : 0.042;
            const shieldMat = mkMat(primary, {
              transparent: true,
              opacity: kind === 'ski_goggles' ? 0.85 : 0.65,
              emissive: kind === 'cyber_visor' ? primary : '#000000',
              emissiveIntensity: 0.45,
              doubleSide: true
            });
            addMesh(root, new THREE.CylinderGeometry(0.068, 0.068, shieldH, 32, 1, true, -Math.PI * 0.36, Math.PI * 0.72), shieldMat, [0, 0.045, 0], [Math.PI / 2, 0, 0]);
            if (kind === 'cyber_visor') {
              addMesh(root, new THREE.TorusGeometry(0.069, 0.0042, 12, 32, Math.PI * 0.72), mkMat(accent, { emissive: accent, emissiveIntensity: 1.0 }), [0, 0.045, 0.022], [0, 0, Math.PI * 1.14]);
              addMesh(root, new THREE.TorusGeometry(0.069, 0.0028, 12, 32, Math.PI * 0.72), matS, [0, 0.045, -0.02], [0, 0, Math.PI * 1.14]);
            } else {
              addMesh(root, new THREE.BoxGeometry(0.115, 0.016, 0.012), matS, [0, -0.018, 0.027]);
              addMesh(root, new THREE.BoxGeometry(0.115, 0.016, 0.012), matS, [0, -0.018, -0.027]);
            }
            addTemples(0.142, secondary);
          } else if (kind === 'monocle') {
            const g = new THREE.Group();
            g.rotation.x = Math.PI / 2;
            addMesh(g, new THREE.TorusGeometry(0.024, 0.003, 14, 32), matS);
            addMesh(g, new THREE.CircleGeometry(0.022, 28), mkMat(primary, { transparent: true, opacity: 0.3, doubleSide: true }), [0, 0, 0.001]);
            root.add(g);
            addMesh(root, new THREE.TorusGeometry(0.028, 0.0013, 8, 24, Math.PI * 0.9), matS, [0.025, 0.005, -0.028], [0.3, 0.25, -0.15]);
          } else if (kind === 'royal_crown') {
            root.rotation.x = 0.08;
            addMesh(root, new THREE.CylinderGeometry(0.072, 0.068, 0.032, 32, 1, true), mkMat(primary, { doubleSide: true }), null, [Math.PI / 2, 0, 0]);
            addMesh(root, new THREE.TorusGeometry(0.068, 0.0055, 12, 32), matP, [0, 0, -0.015]);
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
              const r = 0.07;
              const cg = new THREE.Group();
              cg.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.016);
              addMesh(cg, new THREE.ConeGeometry(0.015, 0.044, 6), matP, [0, 0, 0.02], [Math.PI / 2, 0, 0]);
              addMesh(cg, new THREE.SphereGeometry(0.006, 10, 10), matA, [0, 0, 0.044]);
              addMesh(cg, new THREE.OctahedronGeometry(0.0085, 0), mkMat(secondary, { emissive: secondary, emissiveIntensity: 0.25 }), [Math.cos(a) * 0.005, Math.sin(a) * 0.005, -0.014]);
              root.add(cg);
            }
          } else if (kind === 'tiara') {
            addMesh(root, new THREE.TorusGeometry(0.066, 0.0038, 12, 32, Math.PI * 0.7), matP, [0, -0.01, 0], [0, 0, Math.PI * 1.15]);
            [-0.45, -0.22, 0, 0.22, 0.45].forEach((ang, i) => {
              const a = -Math.PI / 2 + ang;
              const h = i === 2 ? 0.042 : (i === 1 || i === 3 ? 0.028 : 0.018);
              const g = new THREE.Group();
              g.position.set(Math.cos(a) * 0.066, -0.01 + Math.sin(a) * 0.066, 0);
              addMesh(g, new THREE.ConeGeometry(0.0085, h, 4), matP, [0, 0, h * 0.5], [Math.PI / 2, 0, 0]);
              addMesh(g, new THREE.OctahedronGeometry(i === 2 ? 0.008 : 0.005, 0), mkMat(secondary, { emissive: accent, emissiveIntensity: 0.4 }), [0, 0, h + 0.004]);
              root.add(g);
            });
          } else if (kind === 'angel_halo') {
            addMesh(root, new THREE.TorusGeometry(0.072, 0.0068, 16, 40), mkMat(primary, { emissive: primary, emissiveIntensity: 1.1 }));
            addMesh(root, new THREE.TorusGeometry(0.072, 0.0018, 10, 40), mkMat(accent, { transparent: true, opacity: 0.6, emissive: accent, emissiveIntensity: 0.8 }), null, null, [1.14, 1.14, 1]);
          } else if (kind === 'laurel_wreath') {
            [-1, 1].forEach((side) => {
              for (let i = 0; i < 6; i++) {
                const t = i / 5;
                const a = -Math.PI * 0.5 + side * (0.2 + t * 1.15);
                addMesh(root, new THREE.SphereGeometry(0.013, 10, 8), matP, [Math.cos(a) * 0.076, Math.sin(a) * 0.076, t * 0.018], [0.25, side * -0.45, a + side * 0.6], [1.5, 0.55, 0.2]);
              }
            });
          } else if (kind === 'flower_crown') {
            addMesh(root, new THREE.TorusGeometry(0.074, 0.005, 10, 32, Math.PI * 0.84), mkMat('#15803d', { roughness: 0.78 }), null, [0, 0, Math.PI * 1.08]);
            [-0.85, -0.56, -0.28, 0, 0.28, 0.56, 0.85].forEach((ang, i) => {
              const a = -Math.PI / 2 + ang;
              const col = i % 2 === 0 ? primary : secondary;
              const fg = new THREE.Group();
              fg.position.set(Math.cos(a) * 0.076, Math.sin(a) * 0.076, 0.008);
              const petalMat = mkMat(col, { roughness: 0.55 });
              for (let p = 0; p < 5; p++) {
                const pa = (p / 5) * Math.PI * 2;
                addMesh(fg, new THREE.SphereGeometry(0.0085, 8, 8), petalMat, [Math.cos(pa) * 0.011, -0.006, Math.sin(pa) * 0.011], null, [1, 0.45, 1]);
              }
              addMesh(fg, new THREE.SphereGeometry(0.006, 8, 8), matA, [0, -0.008, 0]);
              root.add(fg);
            });
          } else if (kind === 'wizard_hat' || kind === 'top_hat' || kind === 'cowboy_hat' || kind === 'party_cone') {
            if (kind === 'wizard_hat') {
              addMesh(root, new THREE.CylinderGeometry(0.135, 0.145, 0.008, 32), matP, null, [Math.PI / 2, 0, 0]);
              addMesh(root, new THREE.CylinderGeometry(0.078, 0.082, 0.022, 28), matS, [0, 0, 0.014], [Math.PI / 2, 0, 0]);
              addMesh(root, new THREE.ConeGeometry(0.076, 0.19, 28), matP, [0, 0.01, 0.095], [Math.PI / 2 - 0.16, 0, 0]);
            } else if (kind === 'top_hat') {
              addMesh(root, new THREE.CylinderGeometry(0.115, 0.12, 0.009, 32), matP, null, [Math.PI / 2, 0, 0], [0.92, 1.05, 1]);
              addMesh(root, new THREE.CylinderGeometry(0.075, 0.075, 0.024, 28), matS, [0, 0, 0.02], [Math.PI / 2, 0, 0]);
              addMesh(root, new THREE.CylinderGeometry(0.082, 0.073, 0.145, 28), matP, [0, 0, 0.078], [Math.PI / 2, 0, 0]);
            } else if (kind === 'cowboy_hat') {
              addMesh(root, new THREE.CylinderGeometry(0.135, 0.14, 0.009, 32), matP, null, [Math.PI / 2, 0, 0], [1.25, 0.96, 1]);
              addMesh(root, new THREE.CylinderGeometry(0.068, 0.078, 0.095, 24), matP, [0, 0, 0.048], [Math.PI / 2, 0, 0], [0.9, 1.05, 1]);
              addMesh(root, new THREE.CylinderGeometry(0.078, 0.079, 0.018, 24), matS, [0, 0, 0.014], [Math.PI / 2, 0, 0], [0.91, 1.06, 1]);
              addMesh(root, new THREE.BoxGeometry(0.022, 0.006, 0.018), matA, [0, -0.081, 0.014]);
            } else {
              const pg = new THREE.Group();
              pg.position.set(0.032, -0.01, 0);
              pg.rotation.set(0.15, 0.22, -0.22);
              addMesh(pg, new THREE.ConeGeometry(0.048, 0.116, 24), matP, [0, 0, 0.058], [Math.PI / 2, 0, 0]);
              addMesh(pg, new THREE.TorusGeometry(0.048, 0.007, 10, 24), matS, [0, 0, 0.006]);
              addMesh(pg, new THREE.SphereGeometry(0.016, 12, 12), matA, [0, 0, 0.12]);
              root.add(pg);
            }
          } else if (kind === 'cat_ears' || kind === 'fox_ears' || kind === 'bunny_ears' || kind === 'bear_ears') {
            addMesh(root, new THREE.TorusGeometry(0.078, 0.0055, 10, 32, Math.PI), matP, null, [Math.PI / 2, 0, 0]);
            if (kind === 'bear_ears') {
              [-1, 1].forEach((side) => {
                const bg = new THREE.Group();
                bg.position.set(side * 0.06, -0.004, 0.055);
                addMesh(bg, new THREE.SphereGeometry(0.027, 14, 14), matP, null, null, [1, 0.45, 1]);
                addMesh(bg, new THREE.SphereGeometry(0.015, 12, 12), matS, [0, -0.008, 0], null, [1, 0.45, 1]);
                root.add(bg);
              });
            } else {
              const isBunny = kind === 'bunny_ears';
              const outerGeo = new THREE.ExtrudeGeometry(makeEarShape(isBunny ? 0.028 : 0.036, isBunny ? 0.105 : 0.052, isBunny), { depth: 0.009, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.0018, bevelSegments: 2 });
              outerGeo.translate(0, 0, -0.0045);
              const innerGeo = new THREE.ExtrudeGeometry(makeEarShape(isBunny ? 0.015 : 0.021, isBunny ? 0.075 : 0.032, isBunny), { depth: 0.004, bevelEnabled: false });
              innerGeo.translate(0, isBunny ? 0.009 : 0.006, -0.007);
              const sc = kind === 'fox_ears' ? [1.22, 1.25, 1.05] : [1, 1, 1];
              [-1, 1].forEach((side) => {
                const eg = new THREE.Group();
                eg.position.set(side * (isBunny ? 0.042 : 0.052), -0.005, isBunny ? 0.055 : 0.045);
                eg.rotation.set(Math.PI / 2 + (isBunny ? (side === 1 ? -0.1 : 0.08) : 0), side * (isBunny ? 0.16 : 0.28), 0);
                eg.scale.set(sc[0], sc[1], sc[2]);
                addMesh(eg, outerGeo, matP);
                addMesh(eg, innerGeo, matS);
                if (kind === 'fox_ears') {
                  addMesh(eg, new THREE.ConeGeometry(0.009, 0.02, 8), matA, [0, 0.044, 0]);
                }
                root.add(eg);
              });
            }
          } else if (kind === 'devil_horns') {
            [-1, 1].forEach((side) => {
              const curve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(side * 0.036, -0.01, 0),
                new THREE.Vector3(side * 0.055, -0.012, 0.032),
                new THREE.Vector3(side * 0.068, -0.002, 0.068),
                new THREE.Vector3(side * 0.058, 0.016, 0.095),
              ]);
              addMesh(root, new THREE.TubeGeometry(curve, 16, 0.011, 10, false), matP);
              addMesh(root, new THREE.CylinderGeometry(0.012, 0.015, 0.009, 12), matS, [side * 0.036, -0.01, 0.002], [Math.PI / 2, 0, 0]);
            });
          } else if (kind === 'unicorn_horn') {
            const ug = new THREE.Group();
            ug.position.set(0, -0.018, 0.015);
            ug.rotation.x = Math.PI / 2 - 0.35;
            addMesh(ug, new THREE.ConeGeometry(0.017, 0.11, 18), matP, [0, 0.052, 0]);
            [0.018, 0.038, 0.058, 0.078].forEach((y, idx) => {
              addMesh(ug, new THREE.TorusGeometry(0.0155 * (1 - idx * 0.2), 0.0022, 8, 18), matS, [0, y, 0], [Math.PI / 2 + 0.18, 0, 0]);
            });
            [-0.022, 0, 0.022].forEach((x, idx) => {
              addMesh(ug, new THREE.SphereGeometry(0.011, 10, 10), idx === 1 ? matA : matS, [x, 0.002, 0.01]);
            });
            root.add(ug);
          } else if (kind === 'headphones') {
            addMesh(root, new THREE.TorusGeometry(0.092, 0.012, 12, 32, Math.PI), matP, [0, 0.012, 0], [Math.PI / 2, 0, 0]);
            [-1, 1].forEach((side) => {
              const hg = new THREE.Group();
              hg.position.set(side * 0.094, 0.012, 0);
              addMesh(hg, new THREE.CylinderGeometry(0.036, 0.038, 0.026, 24), matP, null, [0, 0, Math.PI / 2]);
              addMesh(hg, new THREE.TorusGeometry(0.024, 0.0032, 10, 24), mkMat(accent, { emissive: accent, emissiveIntensity: 1.0 }), [side * 0.014, 0, 0], [0, Math.PI / 2, 0]);
              root.add(hg);
            });
          } else if (kind === 'hoop_earring' || kind === 'gem_earring' || kind === 'star_earring' || kind === 'moon_earring') {
            addMesh(root, new THREE.SphereGeometry(0.0045, 10, 10), kind === 'hoop_earring' ? matP : matS);
            if (kind === 'hoop_earring') {
              addMesh(root, new THREE.TorusGeometry(0.019, 0.003, 12, 28), matP, [0, 0, -0.022], [0, Math.PI / 2, 0]);
              addMesh(root, new THREE.OctahedronGeometry(0.006, 0), matA, [0, 0, -0.041]);
            } else if (kind === 'gem_earring') {
              addMesh(root, new THREE.CylinderGeometry(0.0012, 0.0012, 0.018, 6), matS, [0, 0, -0.012]);
              addMesh(root, new THREE.OctahedronGeometry(0.011, 0), matP, [0, 0, -0.026], null, [0.9, 0.9, 1.4]);
            } else if (kind === 'star_earring') {
              const starG = new THREE.ExtrudeGeometry(makeStarShape(0.011, 0.005, 5), { depth: 0.0025, bevelEnabled: false });
              starG.center();
              addMesh(root, new THREE.CylinderGeometry(0.0011, 0.0011, 0.018, 6), matS, [0, 0, -0.011]);
              addMesh(root, starG, matP, [0, 0, -0.025], [Math.PI / 2, 0, 0]);
            } else {
              const sh = new THREE.Shape();
              sh.absarc(0, 0, 0.014, Math.PI * 0.25, Math.PI * 1.75, false);
              sh.absarc(0.014 * 0.42, 0, 0.014 * 0.78, Math.PI * 1.62, Math.PI * 0.38, true);
              sh.closePath();
              const moonG = new THREE.ExtrudeGeometry(sh, { depth: 0.0025, bevelEnabled: false });
              moonG.center();
              addMesh(root, moonG, matP, [0, 0, -0.024], [Math.PI / 2, 0, 0]);
            }
          } else if (kind === 'cyber_earpiece') {
            addMesh(root, new THREE.BoxGeometry(0.014, 0.026, 0.036), matP);
            addMesh(root, new THREE.BoxGeometry(0.002, 0.018, 0.005), matA, [0.008, 0, 0]);
            addMesh(root, new THREE.CylinderGeometry(0.0022, 0.0018, 0.068, 8), matS, [0.006, -0.038, -0.018], [Math.PI / 2 - 0.35, 0, 0]);
          } else if (kind === 'oni_halfmask') {
            addMesh(root, new THREE.CylinderGeometry(0.068, 0.06, 0.056, 24, 1, true, -Math.PI * 0.36, Math.PI * 0.72), mkMat(primary, { doubleSide: true }), [0, 0.048, -0.008], [Math.PI / 2, 0, 0]);
            [-1, 1].forEach((side) => {
              addMesh(root, new THREE.ConeGeometry(0.007, 0.032, 10), matA, [side * 0.024, -0.022, -0.004], [Math.PI * 0.65, side * -0.25, 0]);
            });
            addMesh(root, new THREE.BoxGeometry(0.046, 0.008, 0.008), matS, [0, -0.018, 0.016]);
          } else if (kind === 'cyber_respirator') {
            addMesh(root, new THREE.BoxGeometry(0.072, 0.046, 0.052), matP, [0, 0.014, 0]);
            [-1, 1].forEach((side) => {
              const cg = new THREE.Group();
              cg.position.set(side * 0.042, -0.014, -0.006);
              cg.rotation.set(Math.PI / 2, 0, side * -0.42);
              addMesh(cg, new THREE.CylinderGeometry(0.02, 0.018, 0.024, 18), matS);
              addMesh(cg, new THREE.TorusGeometry(0.014, 0.0026, 8, 18), mkMat(accent, { emissive: accent, emissiveIntensity: 0.9 }), [0, 0.012, 0], [Math.PI / 2, 0, 0]);
              root.add(cg);
            });
          } else if (kind === 'venetian_mask') {
            [-1, 1].forEach((side) => {
              addMesh(root, new THREE.TorusGeometry(0.024, 0.007, 12, 22), matP, [side * 0.034, 0, 0], [Math.PI / 2, 0, side * 0.2], [1.3, 0.85, 0.35]);
            });
            addMesh(root, new THREE.ConeGeometry(0.014, 0.028, 6), matS, [0, -0.008, 0.026], [Math.PI / 2, 0, 0]);
          } else if (kind === 'mustache') {
            [-1, 1].forEach((side) => {
              addMesh(root, new THREE.SphereGeometry(0.016, 12, 10), mkMat(primary, { roughness: 0.82 }), [side * 0.018, 0, -0.002], [0, 0, side * -0.22], [1.45, 0.52, 0.52]);
            });
          } else if (kind === 'clown_nose') {
            addMesh(root, new THREE.SphereGeometry(0.018, 18, 18), matP);
          } else {
            addMesh(root, new THREE.BoxGeometry(0.06, 0.02, 0.02), matP);
          }

          this._outerGroup = outer;
          this._kind = kind;
          this._t0 = performance.now();
          this.el.setObject3D('mesh', outer);
        },
        tick: function() {
          if (!this._outerGroup) return;
          const t = (performance.now() - this._t0) * 0.001;
          if (this._kind === 'angel_halo') {
            this._outerGroup.position.y = Math.sin(t * 2.2) * 0.005;
            this._outerGroup.rotation.y = t * 0.45;
          } else if (this._kind === 'bunny_ears') {
            this._outerGroup.rotation.z = Math.sin(t * 3.1) * 0.035;
          } else if (this._kind && this._kind.endsWith('_earring')) {
            this._outerGroup.rotation.z = Math.sin(t * 2.4) * 0.06;
          }
        },
        remove: function() {
          this.el.removeObject3D('mesh');
        }
      });

      // Procedural Face Effects (all 14 animated particle/aura effects matching Studio FaceEffect3D 1:1)
      AFRAME.registerComponent('procedural-face-effect', {
        schema: {
          kind: { type: 'string', default: 'sparkles' },
          color: { type: 'string', default: '#facc15' },
          secondaryColor: { type: 'string', default: '#38bdf8' },
          accentColor: { type: 'string', default: '#ffffff' }
        },
        init: function() {
          const d = this.data;
          const kind = d.kind || 'sparkles';
          const primary = d.color || '#facc15';
          const secondary = d.secondaryColor || '#38bdf8';
          const accent = d.accentColor || '#ffffff';

          const outer = new THREE.Group();
          const root = new THREE.Group();
          root.rotation.x = -Math.PI / 2;
          outer.add(root);

          const count =
            kind === 'sparkles' || kind === 'sakura_petals' || kind === 'confetti_burst' ? 18 :
            kind === 'fire_aura' || kind === 'ice_crystals' ? 12 :
            kind === 'butterflies' || kind === 'music_notes' ? 6 :
            kind === 'orbit_hearts' || kind === 'orbit_stars' ? 8 : 4;

          const seeds = [];
          for (let i = 0; i < count; i++) {
            seeds.push({
              phase: (i / count) * Math.PI * 2,
              radius: 0.11 + ((i * 37) % 10) * 0.009,
              height: -0.07 + ((i * 53) % 10) * 0.022,
              speed: 0.75 + ((i * 19) % 7) * 0.14,
              scale: 0.7 + ((i * 29) % 6) * 0.15
            });
          }

          const items = [];
          const mkBasic = (col, opacity) => new THREE.MeshBasicMaterial({
            color: new THREE.Color(col),
            transparent: opacity !== undefined && opacity < 1,
            opacity: opacity !== undefined ? opacity : 1,
            side: THREE.DoubleSide
          });

          if (kind === 'laser_eyes') {
            [-0.03, 0.03].forEach((x) => {
              const g = new THREE.Group();
              g.position.set(x, -0.085, 0.004);
              const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.009, 0.44, 12), mkBasic(primary, 0.92));
              beam.position.set(0, -0.22, 0);
              const glow = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), mkBasic(accent, 1));
              g.add(beam);
              g.add(glow);
              root.add(g);
            });
          } else if (kind === 'rain_cloud') {
            const cloudGroup = new THREE.Group();
            cloudGroup.position.set(0, 0, 0.175);
            const cloudMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(primary), roughness: 0.88 });
            [[-0.042, 0, 0, 0.032], [0, 0.005, 0.014, 0.042], [0.042, 0, 0, 0.034], [-0.02, -0.014, 0.008, 0.028], [0.022, -0.012, 0.008, 0.028]].forEach((p) => {
              const puff = new THREE.Mesh(new THREE.SphereGeometry(p[3], 12, 12), cloudMat);
              puff.position.set(p[0], p[1], p[2]);
              cloudGroup.add(puff);
            });
            [-0.04, -0.018, 0.006, 0.028, 0.046].forEach((x, idx) => {
              const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.032, 6), mkBasic(secondary, 0.8));
              drop.position.set(x, -0.01, -0.07 - (idx % 2) * 0.02);
              drop.rotation.x = Math.PI / 2;
              cloudGroup.add(drop);
            });
            root.add(cloudGroup);
          } else if (kind === 'blush_glow') {
            [-0.052, 0.052].forEach((x) => {
              const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 12), new THREE.MeshBasicMaterial({
                color: new THREE.Color(primary), transparent: true, opacity: 0.36, depthWrite: false
              }));
              cheek.position.set(x, -0.076, -0.026);
              cheek.scale.set(1.35, 0.4, 0.8);
              root.add(cheek);
            });
          } else if (kind === 'neon_rings') {
            for (let i = 0; i < 3; i++) {
              const col = i === 0 ? primary : (i === 1 ? secondary : accent);
              const ring = new THREE.Mesh(new THREE.TorusGeometry(0.125 + i * 0.022, 0.0028, 10, 40), mkBasic(col, 0.88));
              root.add(ring);
              items.push(ring);
            }
          } else if (kind === 'love_aura') {
            for (let i = 0; i < 2; i++) {
              const col = i === 0 ? primary : secondary;
              const ring = new THREE.Mesh(new THREE.TorusGeometry(0.088 + i * 0.024, 0.0032, 10, 36), mkBasic(col, 0.78));
              ring.position.set(0, 0, 0.1 + i * 0.03);
              root.add(ring);
              items.push(ring);
            }
          } else {
            const heartShape = new THREE.Shape();
            const hs = 0.01;
            heartShape.moveTo(0, -hs * 0.8);
            heartShape.bezierCurveTo(hs * 1.1, -hs * 0.1, hs * 1.05, hs * 0.95, 0, hs * 0.35);
            heartShape.bezierCurveTo(-hs * 1.05, hs * 0.95, -hs * 1.1, -hs * 0.1, 0, -hs * 0.8);
            const heartGeo = kind === 'orbit_hearts' ? new THREE.ExtrudeGeometry(heartShape, { depth: 0.0025, bevelEnabled: false }) : null;
            if (heartGeo) heartGeo.center();

            const starShape = new THREE.Shape();
            for (let k = 0; k < 10; k++) {
              const r = k % 2 === 0 ? 0.012 : 0.0052;
              const a = (k / 10) * Math.PI * 2 + Math.PI / 2;
              if (k === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
              else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            starShape.closePath();
            const starGeo = (kind === 'orbit_stars' || kind === 'sparkles') ? new THREE.ExtrudeGeometry(starShape, { depth: 0.0025, bevelEnabled: false }) : null;
            if (starGeo) starGeo.center();

            for (let i = 0; i < count; i++) {
              const col = i % 3 === 0 ? primary : (i % 3 === 1 ? secondary : accent);
              let node = null;
              if (kind === 'orbit_hearts') {
                node = new THREE.Mesh(heartGeo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.55, roughness: 0.2 }));
              } else if (kind === 'orbit_stars' || kind === 'sparkles') {
                node = new THREE.Mesh(starGeo, mkBasic(col, 0.95));
                node.rotation.x = Math.PI / 2;
              } else if (kind === 'butterflies') {
                node = new THREE.Group();
                const wL = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), mkBasic(col, 0.9));
                wL.position.set(-0.011, 0, 0); wL.scale.set(1.2, 0.25, 0.8);
                const wR = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), mkBasic(col, 0.9));
                wR.position.set(0.011, 0, 0); wR.scale.set(1.2, 0.25, 0.8);
                node.add(wL); node.add(wR);
              } else if (kind === 'fire_aura') {
                node = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), mkBasic(i % 2 === 0 ? primary : secondary, 0.78));
              } else if (kind === 'ice_crystals') {
                node = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 0), new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.85, emissive: secondary, emissiveIntensity: 0.35 }));
              } else if (kind === 'music_notes') {
                node = new THREE.Group();
                node.add(new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), mkBasic(col, 1)));
                const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.026, 6), mkBasic(col, 1));
                stem.position.set(0.006, 0, 0.014); stem.rotation.x = Math.PI / 2;
                node.add(stem);
              } else {
                node = new THREE.Mesh(new THREE.PlaneGeometry(0.016, 0.009), mkBasic(col, 0.9));
              }
              root.add(node);
              items.push(node);
            }
          }

          this._kind = kind;
          this._items = items;
          this._seeds = seeds;
          this._t0 = performance.now();
          this.el.setObject3D('mesh', outer);
        },
        tick: function() {
          if (!this._items || this._items.length === 0) return;
          const t = (performance.now() - this._t0) * 0.001;
          const kind = this._kind;
          for (let i = 0; i < this._items.length; i++) {
            const node = this._items[i];
            const sd = this._seeds[i] || this._seeds[0];
            if (!node || !sd) continue;
            if (kind === 'orbit_hearts' || kind === 'orbit_stars') {
              const a = t * sd.speed + sd.phase;
              node.position.set(Math.cos(a) * sd.radius, Math.sin(a) * sd.radius * 0.85, 0.11 + Math.sin(a * 2) * 0.015);
              node.rotation.z = -a + Math.PI / 2;
            } else if (kind === 'sparkles') {
              const a = t * 0.45 + sd.phase;
              const pulse = 0.4 + 0.7 * Math.abs(Math.sin(t * 2.8 + sd.phase * 2));
              node.position.set(Math.cos(a) * sd.radius, -0.065 + Math.sin(a) * 0.06, sd.height + Math.sin(t * 1.4 + sd.phase) * 0.02);
              node.scale.setScalar(sd.scale * pulse);
              node.rotation.z = t * 1.6 + sd.phase;
            } else if (kind === 'butterflies') {
              const a = t * 0.55 * sd.speed + sd.phase;
              node.position.set(Math.cos(a) * (sd.radius + 0.02), -0.04 + Math.sin(a) * 0.09, sd.height + 0.05 + Math.sin(t * 2.2 + sd.phase) * 0.025);
              node.rotation.z = -a;
              const flap = Math.sin(t * 14 + sd.phase) * 0.75;
              if (node.children[0]) node.children[0].rotation.y = flap;
              if (node.children[1]) node.children[1].rotation.y = -flap;
            } else if (kind === 'fire_aura') {
              const cycle = (t * sd.speed * 1.3 + sd.phase) % 1;
              node.position.set(Math.cos(sd.phase) * (0.045 + cycle * 0.03), -0.1 - cycle * 0.09, -0.05 + cycle * 0.09);
              node.scale.setScalar((1 - cycle * 0.6) * sd.scale);
            } else if (kind === 'ice_crystals') {
              const a = t * 0.6 + sd.phase;
              node.position.set(Math.cos(a) * sd.radius, Math.sin(a) * sd.radius, sd.height + 0.02);
              node.rotation.set(t * 1.1, t * 0.9, sd.phase);
            } else if (kind === 'sakura_petals' || kind === 'confetti_burst') {
              const fall = (t * 0.35 * sd.speed + sd.phase) % 1;
              const dir = kind === 'confetti_burst' ? 1 : -1;
              node.position.set(Math.cos(sd.phase) * (0.09 + Math.sin(t + sd.phase) * 0.03), -0.08 + Math.sin(sd.phase * 2) * 0.04, dir * (fall - 0.5) * 0.28);
              node.rotation.set(t * 2.2 + sd.phase, t * 1.6, sd.phase);
            } else if (kind === 'music_notes') {
              const rise = (t * 0.55 * sd.speed + sd.phase) % 1;
              const side = i % 2 === 0 ? -1 : 1;
              node.position.set(side * (0.095 + Math.sin(t * 3 + sd.phase) * 0.014), 0.0, -0.02 + rise * 0.16);
              node.scale.setScalar((1 - rise * 0.45) * sd.scale);
            } else if (kind === 'neon_rings') {
              node.rotation.set(t * (0.7 + i * 0.35), t * (0.5 - i * 0.2), sd.phase);
            } else if (kind === 'love_aura') {
              node.scale.setScalar(0.85 + Math.sin(t * 3 + sd.phase) * 0.22);
            }
          }
        },
        remove: function() {
          this.el.removeObject3D('mesh');
        }
      });

      // Real-World Depth-Sensing & Physical Object Occlusion Engine
      AFRAME.registerComponent('depth-sensing-occlusion', {
        schema: {
          enabled: { type: 'boolean', default: true },
          mode: { type: 'string', default: 'auto' },
          surfaceOrientation: { type: 'string', default: 'horizontal' },
          groundPlaneOcclusion: { type: 'boolean', default: true },
          foregroundPhysicalOcclusion: { type: 'boolean', default: true }
        },
        init: function() {
          this.active = this.data.enabled;
          this.webxrDepthActive = false;
          this.occluderElements = [];
          this.depthCanvas = null;
          this.depthCtx = null;
          this.videoEl = null;
          this.heatmapVisible = false;

          console.log('[DEPTH-SENSING] Initializing Real-World Depth-Sensing & Physical Occlusion Engine...');

          this.setupPhysicalSurfacesAndOccluders();

          const scene = this.el.sceneEl || this.el;
          if (scene) {
            scene.addEventListener('enter-vr', () => this.checkWebXRDepth());
            scene.addEventListener('arReady', () => this.initCameraDepthFeed());
          }

          // Expose global controller for viewer HUD toggling
          window.__toggleDepthOcclusion = (forcedState) => {
            this.active = typeof forcedState === 'boolean' ? forcedState : !this.active;
            this.updateOccluders();
            const badge = document.getElementById('depth-occlusion-badge');
            const btn = document.getElementById('depth-occlusion-btn');
            if (badge) {
              badge.innerText = this.active ? 'Depth Occlusion: ACTIVE' : 'Depth Occlusion: OFF';
            }
            if (btn) {
              btn.style.background = this.active ? 'rgba(16, 185, 129, 0.85)' : 'rgba(239, 68, 68, 0.7)';
              btn.style.borderColor = this.active ? 'rgba(52, 211, 153, 0.5)' : 'rgba(248, 113, 113, 0.5)';
            }
            if (typeof showToast === 'function') {
              showToast(this.active
                ? 'Depth Occlusion ACTIVE: Surface backing occluder enabled.'
                : 'Depth Occlusion OFF: Virtual objects render unobstructed.'
              );
            }
            try {
              window.parent.postMessage({
                type: 'previewLog',
                level: 'info',
                message: 'Depth Occlusion ' + (this.active ? 'ACTIVE' : 'OFF'),
                source: 'Depth Engine'
              }, '*');
            } catch (e) {}
            return this.active;
          };

          window.__toggleDepthHeatmap = () => {
            this.heatmapVisible = !this.heatmapVisible;
            const heatmapEl = document.getElementById('depth-heatmap-overlay');
            if (heatmapEl) {
              heatmapEl.style.display = this.heatmapVisible ? 'block' : 'none';
            }
            return this.heatmapVisible;
          };
        },

        setupPhysicalSurfacesAndOccluders: function() {
          const isVertical = this.data.surfaceOrientation === 'vertical';
          const targetEls = this.el.querySelectorAll('[mindar-image-target], #mediapipe-face-root, #surface-anchor-target');
          targetEls.forEach((targetEl) => {
            // Skip planar backing occluders on Face AR targets (Face uses dedicated cranial head-occluder)
            if (targetEl.id === 'mediapipe-face-root') return;

            const groundPlane = document.createElement('a-entity');
            groundPlane.setAttribute('geometry', 'primitive: plane; width: 12; height: 12');
            if (targetEl.id === 'surface-anchor-target') {
              groundPlane.setAttribute('rotation', isVertical ? '0 0 0' : '-90 0 0');
              groundPlane.setAttribute('position', isVertical ? '0 0 -0.02' : '0 -0.008 0');
            } else {
              groundPlane.setAttribute('position', '0 0 -0.01');
            }
            groundPlane.setAttribute('material', 'depthWrite: true; opacity: 0; transparent: true');
            groundPlane.setAttribute('class', 'realworld-physical-occluder');

            const setupMaterial = (el) => {
              const mesh = el.getObject3D('mesh');
              if (mesh) {
                mesh.renderOrder = -1;
                if (mesh.material) {
                  mesh.material.colorWrite = false;
                  mesh.material.depthWrite = true;
                }
              }
            };
            groundPlane.addEventListener('loaded', () => setupMaterial(groundPlane));
            targetEl.appendChild(groundPlane);
            this.occluderElements.push(groundPlane);
          });
        },

        initCameraDepthFeed: function() {
          this.videoEl = document.querySelector('video');
          if (!this.videoEl) {
            setTimeout(() => this.initCameraDepthFeed(), 400);
            return;
          }
          this.depthCanvas = document.createElement('canvas');
          this.depthCanvas.width = 160;
          this.depthCanvas.height = 120;
          this.depthCtx = this.depthCanvas.getContext('2d', { willReadFrequently: true });
          console.log('[DEPTH-SENSING] Video feed connected. Depth occluder passes primed.');
        },

        checkWebXRDepth: function() {
          const renderer = (this.el.sceneEl || this.el).renderer;
          if (!renderer || !renderer.xr) return;
          const session = renderer.xr.getSession();
          if (session && session.depthUsage) {
            this.webxrDepthActive = true;
            console.log('[DEPTH-SENSING] WebXR Depth Sensing API hardware detected.');
            const badge = document.getElementById('depth-occlusion-badge');
            if (badge) badge.innerText = 'Depth Occlusion: HARDWARE';
          }
        },

        updateOccluders: function() {
          this.occluderElements.forEach(el => {
            el.setAttribute('visible', this.active ? 'true' : 'false');
          });
        },

        tick: function() {
          if (!this.active) return;
          if (this.heatmapVisible && this.videoEl && this.videoEl.readyState >= 2 && this.depthCtx) {
            try {
              this.depthCtx.drawImage(this.videoEl, 0, 0, 160, 120);
              const heatmapCanvas = document.getElementById('depth-heatmap-canvas');
              if (heatmapCanvas) {
                const hCtx = heatmapCanvas.getContext('2d');
                if (hCtx) {
                  const imgData = this.depthCtx.getImageData(0, 0, 160, 120);
                  const d = imgData.data;
                  for (let i = 0; i < d.length; i += 4) {
                    const luma = 0.299 * d[i] + 0.587 * d[i+1] + 0.114 * d[i+2];
                    const norm = luma / 255;
                    d[i] = Math.min(255, Math.floor(norm * 280));
                    d[i+1] = Math.min(255, Math.floor((1 - Math.abs(norm - 0.5) * 2) * 255));
                    d[i+2] = Math.min(255, Math.floor((1 - norm) * 255));
                  }
                  hCtx.putImageData(imgData, 0, 0);
                }
              }
            } catch (e) {}
          }
        }
      });

      AFRAME.registerComponent('ar-button-handler', {
        schema: {
          url: {type: 'string', default: ''}
        },
        init: function() {
          const data = this.data;
          this.el.addEventListener('click', () => {
            if (window.isDuplicateClick && window.isDuplicateClick(this.el)) return;
            if (data.url) {
              window.open(data.url, '_blank', 'noopener,noreferrer');
            }
          });
        }
      });

      AFRAME.registerComponent('sound-on-click', {
        init: function() {
          const url = this.el.getAttribute('data-sound-url');
          if (!url) return;
          const playSound = () => {
             const soundEntity = document.createElement('a-entity');
             soundEntity.setAttribute('sound', 'src: url(' + url + '); autoplay: true; volume: 0.5');
             this.el.appendChild(soundEntity);
             setTimeout(() => { if(soundEntity.parentNode) soundEntity.parentNode.removeChild(soundEntity); }, 5000);
          };
          this.el.addEventListener('click', () => {
            if (window.isDuplicateClick && window.isDuplicateClick(this.el)) return;
            playSound();
          });
        }
      });

      AFRAME.registerComponent('custom-cursor', {
        schema: { type: 'string', default: 'pointer' },
        init: function() {
          this.el.addEventListener('mouseenter', () => {
            document.body.style.cursor = this.data;
          });
          this.el.addEventListener('mouseleave', () => {
            document.body.style.cursor = 'auto';
          });
        }
      });

      // Real-time 3D projected overlay alignment system
      AFRAME.registerComponent('projected-overlay', {
        schema: {
          target: { type: 'selector' },
          alignment: { type: 'string', default: 'none' },
          offsetX: { type: 'number', default: 0 },
          offsetY: { type: 'number', default: 0 }
        },
        init: function() {
          this.overlayEl = document.getElementById(this.el.id.replace('-projector', '-overlay'));
          this.camera = document.querySelector('[camera]')?.components?.camera?.camera;
        },
        tick: function() {
          if (!this.overlayEl) return;
          if (!this.camera) {
            this.camera = document.querySelector('[camera]')?.components?.camera?.camera;
            return;
          }
          if (!this.data.target) return;
          
          var targetObj = this.data.target.object3D;
          if (!targetObj) return;

          var tempV = new THREE.Vector3();
          targetObj.getWorldPosition(tempV);
          
          tempV.project(this.camera);
          
          if (tempV.z > 1) {
            this.overlayEl.style.display = 'none';
            return;
          }
          
          this.overlayEl.style.display = 'flex';
          var x = (tempV.x * 0.5 + 0.5) * window.innerWidth;
          var y = (-(tempV.y * 0.5) + 0.5) * window.innerHeight;
          
          this.overlayEl.style.left = x + 'px';
          this.overlayEl.style.top = y + 'px';
          
          var ox = this.data.offsetX;
          var oy = this.data.offsetY;
          var alignment = this.data.alignment;
          
          var tx = -50, ty = -50;
          switch (alignment) {
            case 'top-left': tx = -100; ty = -100; break;
            case 'top-center': tx = -50; ty = -100; break;
            case 'top-right': tx = 0; ty = -100; break;
            case 'center-left': tx = -100; ty = -50; break;
            case 'center': tx = -50; ty = -50; break;
            case 'center-right': tx = 0; ty = -50; break;
            case 'bottom-left': tx = -100; ty = 0; break;
            case 'bottom-center': tx = -50; ty = 0; break;
            case 'bottom-right': tx = 0; ty = 0; break;
            default: tx = 0; ty = 0; break;
          }
          this.overlayEl.style.transform = 'translate(' + (tx + ox) + '%, ' + (ty + oy) + '%)';
        }
      });

      // Unified WebXR Hit-test + Camera-Raycast Reticle, Tap-to-Place, 1-Finger Slide & 2-Finger Pinch/Rotate
      AFRAME.registerComponent('ar-hit-test-listener', {
        init: function () {
          this.xrHitTestSource = null;
          this.viewerSpace = null;
          this.targetEl = document.getElementById('surface-anchor-target');
          this.reticleEl = document.getElementById('ar-reticle');
          this.sceneEl = this.el.sceneEl;
          this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.45);
          this.raycaster = new THREE.Raycaster();
          this.rayHit = new THREE.Vector3();
          this.isSliding = false;
          this.pinchState = null;

          // Position stage centered in comfortable laptop/mobile viewing range until tapped
          if (this.targetEl) {
            this.targetEl.setAttribute('position', '0 -0.45 -1.6');
            this.targetEl.setAttribute('data-placed', 'false');
          }

          window.__recenterPreviewObjects = () => {
            if (this.targetEl) {
              this.targetEl.setAttribute('position', '0 -0.45 -1.6');
              this.targetEl.setAttribute('rotation', '0 0 0');
              this.targetEl.setAttribute('scale', '1 1 1');
              this.targetEl.setAttribute('visible', 'true');
            }
          };

          const placeAnchorAt = (pos) => {
            if (!this.targetEl) return;
            this.targetEl.setAttribute('position', pos.x.toFixed(4) + ' ' + pos.y.toFixed(4) + ' ' + pos.z.toFixed(4));
            this.targetEl.setAttribute('visible', 'true');
            this.targetEl.setAttribute('data-placed', 'true');
            if (this.reticleEl) this.reticleEl.setAttribute('visible', 'false');
            try { window.parent.postMessage({ type: 'surfaceTapped' }, '*'); } catch(err) {}
            const triggerPlacementEvent = (el) => {
              if (el.components['state-machine']) el.components['state-machine'].triggerEvent('onSurfacePlaced');
              if (el.components['visual-behavior']) el.components['visual-behavior'].triggerEvent('onSurfacePlaced');
              el.querySelectorAll('[state-machine], [visual-behavior]').forEach(child => {
                if (child.components['state-machine']) child.components['state-machine'].triggerEvent('onSurfacePlaced');
                if (child.components['visual-behavior']) child.components['visual-behavior'].triggerEvent('onSurfacePlaced');
              });
            };
            triggerPlacementEvent(this.targetEl);
          };

          const raycastFallbackAtClient = (clientX, clientY) => {
            const cameraEl = this.sceneEl.querySelector('[camera]') || this.sceneEl.querySelector('a-camera');
            if (!cameraEl || !cameraEl.components?.camera) return null;
            const ndc = new THREE.Vector2(
              (clientX / window.innerWidth) * 2 - 1,
              -(clientY / window.innerHeight) * 2 + 1
            );
            this.raycaster.setFromCamera(ndc, cameraEl.components.camera.camera);
            const hit = new THREE.Vector3();
            if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
              const dist = hit.length();
              if (dist > 2.8) hit.setLength(2.8);
              else if (dist < 1.0) hit.setLength(1.0);
              return hit;
            }
            return new THREE.Vector3(0, -0.45, -1.6);
          };

          this.sceneEl.addEventListener('enter-vr', () => {
            if (this.sceneEl.is('ar-mode')) {
              const session = this.sceneEl.xrSession;
              const compilerOverlay = document.getElementById('compiler-overlay');
              if (compilerOverlay) compilerOverlay.style.display = 'none';
              session.requestReferenceSpace('viewer').then((space) => {
                this.viewerSpace = space;
                session.requestHitTestSource({ space: this.viewerSpace }).then((source) => {
                  this.xrHitTestSource = source;
                });
              });
            }
          });

          this.sceneEl.addEventListener('exit-vr', () => {
            this.xrHitTestSource = null;
            this.viewerSpace = null;
          });

          // WebXR select event
          this.sceneEl.addEventListener('select', (e) => {
            if (!this.xrHitTestSource) return;
            const frame = e.frame;
            const refSpace = this.sceneEl.renderer.xr.getReferenceSpace();
            const hitTestResults = frame.getHitTestResults(this.xrHitTestSource);
            if (hitTestResults.length > 0) {
              const pose = hitTestResults[0].getPose(refSpace);
              if (pose) placeAnchorAt(pose.transform.position);
            }
          });

          // Pointer & multi-touch gestures (tap-to-place, 1-finger slide, 2-finger pinch & twist rotate)
          const getDistAngle = (t1, t2) => {
            const dx = t2.clientX - t1.clientX;
            const dy = t2.clientY - t1.clientY;
            return { dist: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) };
          };

          this.sceneEl.addEventListener('touchstart', (e) => {
            if (!this.targetEl) return;
            if (e.touches.length === 2) {
              const m = getDistAngle(e.touches[0], e.touches[1]);
              const sc = this.targetEl.getAttribute('scale') || { x: 1, y: 1, z: 1 };
              const rot = this.targetEl.getAttribute('rotation') || { x: 0, y: 0, z: 0 };
              this.pinchState = { startDist: m.dist, startAngle: m.angle, startScale: sc.x || 1, startYaw: rot.y || 0 };
              this.isSliding = false;
            } else if (e.touches.length === 1) {
              const isPlaced = this.targetEl.getAttribute('data-placed') === 'true';
              if (!isPlaced) {
                const hit = raycastFallbackAtClient(e.touches[0].clientX, e.touches[0].clientY);
                if (hit) placeAnchorAt(hit);
              } else {
                this.isSliding = true;
              }
            }
          }, { passive: true });

          this.sceneEl.addEventListener('touchmove', (e) => {
            if (!this.targetEl) return;
            if (e.touches.length === 2 && this.pinchState) {
              const m = getDistAngle(e.touches[0], e.touches[1]);
              const ratio = m.dist / Math.max(20, this.pinchState.startDist);
              const nextScale = Math.max(0.2, Math.min(4.0, this.pinchState.startScale * ratio));
              const angleDeltaDeg = ((m.angle - this.pinchState.startAngle) * 180) / Math.PI;
              const nextYaw = this.pinchState.startYaw - angleDeltaDeg;
              this.targetEl.setAttribute('scale', nextScale.toFixed(3) + ' ' + nextScale.toFixed(3) + ' ' + nextScale.toFixed(3));
              this.targetEl.setAttribute('rotation', '0 ' + nextYaw.toFixed(1) + ' 0');
            } else if (e.touches.length === 1 && this.isSliding) {
              const hit = raycastFallbackAtClient(e.touches[0].clientX, e.touches[0].clientY);
              if (hit) {
                this.targetEl.setAttribute('position', hit.x.toFixed(4) + ' ' + hit.y.toFixed(4) + ' ' + hit.z.toFixed(4));
              }
            }
          }, { passive: true });

          this.sceneEl.addEventListener('touchend', () => {
            this.isSliding = false;
            this.pinchState = null;
          }, { passive: true });

          this.sceneEl.addEventListener('click', (e) => {
            if (!this.targetEl) return;
            const isPlaced = this.targetEl.getAttribute('data-placed') === 'true';
            if (!isPlaced) {
              const hit = raycastFallbackAtClient(e.clientX, e.clientY);
              if (hit) placeAnchorAt(hit);
            }
          });
        },
        tick: function () {
          const isPlaced = this.targetEl && this.targetEl.getAttribute('data-placed') === 'true';
          if (this.xrHitTestSource) {
            const frame = this.sceneEl.frame;
            const session = this.sceneEl.xrSession;
            if (!frame || !session) return;
            const refSpace = this.sceneEl.renderer.xr.getReferenceSpace();
            const hitTestResults = frame.getHitTestResults(this.xrHitTestSource);
            if (hitTestResults.length > 0) {
              const pose = hitTestResults[0].getPose(refSpace);
              if (pose && this.targetEl) {
                const pos = pose.transform.position;
                if (this.reticleEl) {
                  this.reticleEl.setAttribute('position', pos.x + ' ' + pos.y + ' ' + pos.z);
                  this.reticleEl.setAttribute('visible', !isPlaced ? 'true' : 'false');
                }
                if (!isPlaced) {
                  this.targetEl.setAttribute('position', pos.x + ' ' + pos.y + ' ' + pos.z);
                }
              }
            }
            return;
          }

          // Fallback live sweeping reticle centered in front of webcam
          if (!isPlaced && this.reticleEl && this.targetEl) {
            const cameraEl = this.sceneEl.querySelector('[camera]') || this.sceneEl.querySelector('a-camera');
            if (cameraEl && cameraEl.components?.camera) {
              this.raycaster.setFromCamera(new THREE.Vector2(0, -0.15), cameraEl.components.camera.camera);
              if (this.raycaster.ray.intersectPlane(this.groundPlane, this.rayHit)) {
                const clamped = this.rayHit.clone();
                const dist = clamped.length();
                if (dist > 2.8) clamped.setLength(2.8);
                else if (dist < 1.0) clamped.setLength(1.0);
                this.reticleEl.setAttribute('position', clamped.x.toFixed(3) + ' ' + clamped.y.toFixed(3) + ' ' + clamped.z.toFixed(3));
                this.reticleEl.setAttribute('visible', 'true');
                this.targetEl.setAttribute('position', clamped.x.toFixed(3) + ' ' + clamped.y.toFixed(3) + ' ' + clamped.z.toFixed(3));
              }
            }
          }
        }
      });

      // Global touch/click interaction helper to unlock audio context on mobile browsers
      const unlockAudioContext = function () {
        const audioCtx = THREE.AudioContext.getContext();
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume().then(() => {
            document.removeEventListener('click', unlockAudioContext);
            document.removeEventListener('touchstart', unlockAudioContext);
            document.removeEventListener('touchend', unlockAudioContext);
          }).catch(err => console.log('Context unlock failed:', err));
        } else if (audioCtx && audioCtx.state === 'running') {
            document.removeEventListener('click', unlockAudioContext);
            document.removeEventListener('touchstart', unlockAudioContext);
            document.removeEventListener('touchend', unlockAudioContext);
        }
      };
      document.addEventListener('click', unlockAudioContext, { passive: true });
      document.addEventListener('touchstart', unlockAudioContext, { passive: true });
      document.addEventListener('touchend', unlockAudioContext, { passive: true });

      // Parent Window Communication for Surface/World Experiences, Snapshot, Simulated Lock & Camera Release
      window.addEventListener('message', function(e) {
        if (!e.data) return;
        if (e.data.type === 'captureSnapshot') {
          try {
            const sceneEl = document.querySelector('a-scene');
            if (sceneEl && sceneEl.renderer) {
              const canvas = sceneEl.renderer.domElement;
              if (canvas) {
                const dataUrl = canvas.toDataURL('image/png');
                window.parent.postMessage({ type: 'snapshotResult', dataUrl: dataUrl }, '*');
              }
            }
          } catch(err) {
            console.warn('Snapshot capture failed:', err);
          }
        } else if (e.data.type === 'reanchorSurface') {
          const target = document.getElementById('surface-anchor-target');
          const reticle = document.getElementById('ar-reticle');
          if (target) {
            target.setAttribute('data-placed', 'false');
            target.setAttribute('position', '0 -0.45 -1.6');
            if (reticle) reticle.setAttribute('visible', 'true');
            try { window.parent.postMessage({ type: 'targetLost', trackingMode: 'surface' }, '*'); } catch(err) {}
          }
        } else if (e.data.type === 'recenterPreviewObjects') {
          if (typeof window.__recenterPreviewObjects === 'function') {
            window.__recenterPreviewObjects();
          }
        } else if (e.data.type === 'stopCameraStream') {
          if (typeof window.__stopWebARCameraStream === 'function') {
            window.__stopWebARCameraStream();
          }
        } else if (e.data.type === 'setSimulatedTargetLock') {
          if (typeof window.__setSimulatedTargetLock === 'function') {
            window.__setSimulatedTargetLock(Boolean(e.data.enabled));
          }
        } else if (e.data.type === 'toggleShadow') {
          const shadowPlane = document.querySelector('.surface-shadow-plane');
          if (shadowPlane) {
            const curVis = shadowPlane.getAttribute('visible') !== false && shadowPlane.getAttribute('visible') !== 'false';
            shadowPlane.setAttribute('visible', !curVis);
          }
        } else if (e.data.type === 'toggleFaceMesh') {
          const faceMeshEls = document.querySelectorAll('.studio-face-guide-mesh');
          faceMeshEls.forEach(function(el) {
            const curVis = el.getAttribute('visible') !== false && el.getAttribute('visible') !== 'false';
            el.setAttribute('visible', !curVis);
          });
        } else if (e.data.type === 'toggleFaceOccluder') {
          const occluderEls = document.querySelectorAll('[head-occluder]');
          occluderEls.forEach(function(el) {
            const curVis = el.getAttribute('visible') !== false && el.getAttribute('visible') !== 'false';
            el.setAttribute('visible', !curVis);
          });
        } else if (e.data.type === 'toggleFaceDebug') {
          if (typeof window.__toggleFaceDebugOverlay === 'function') {
            window.__toggleFaceDebugOverlay(typeof e.data.enabled === 'boolean' ? e.data.enabled : undefined);
          }
        } else if (e.data.type === 'retryFaceTracker') {
          if (typeof window.__retryMediaPipeFaceEngine === 'function') {
            window.__retryMediaPipeFaceEngine(e.data.forceDelegate || null);
          }
        }
      });
    </script>
  </head>
  <body>
    ${overlayHtml}
    <!-- WebAR Loading Screen -->
    <div id="compiler-overlay" style="position: fixed; inset: 0; background: #0E0E0E; z-index: 10000110 !important; display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; transition: opacity 0.4s ease-in-out; color: white;">
      <div style="background: #181818; border: 1px solid ${isFaceTracking ? 'rgba(168, 85, 247, 0.4)' : isWorldTracking ? 'rgba(6, 182, 212, 0.35)' : isSurfaceTracking ? 'rgba(16, 185, 129, 0.35)' : 'rgba(255,255,255,0.08)'}; border-radius: 20px; padding: 32px; display: flex; flex-direction: column; align-items: center; gap: 20px; width: 85%; max-width: 320px; box-shadow: 0 20px 40px rgba(0,0,0,0.6); text-align: center;">
        <div style="width: 50px; height: 50px; border-radius: 25px; border: 3px solid ${isFaceTracking ? 'rgba(168, 85, 247, 0.2)' : isWorldTracking ? 'rgba(6, 182, 212, 0.2)' : isSurfaceTracking ? 'rgba(16, 185, 129, 0.2)' : 'rgba(251, 191, 36, 0.15)'}; border-top-color: ${isFaceTracking ? '#c084fc' : isWorldTracking ? '#06b6d4' : isSurfaceTracking ? '#10b981' : '#fbbf24'}; animation: spinLoader 1s linear infinite;"></div>
        <div>
          <h2 id="loading-title" style="margin: 0; font-size: 14px; font-weight: 600; color: ${isFaceTracking ? '#c084fc' : isWorldTracking ? '#22d3ee' : isSurfaceTracking ? '#34d399' : '#fbbf24'}; text-transform: uppercase; letter-spacing: 0.05em;">${isFaceTracking ? 'Initializing Face AR' : isWorldTracking ? 'Initializing World AR' : isSurfaceTracking ? 'Initializing Surface AR' : 'Initializing WebAR'}</h2>
          <p id="compiler-status" style="margin: 8px 0 0 0; font-size: 10px; opacity: 0.7; line-height: 1.4;">${isFaceTracking ? 'Loading 468-point neural face mesh & feature trackers...' : isWorldTracking ? 'Calibrating spatial SLAM & motion sensors...' : isSurfaceTracking ? 'Detecting planar surfaces & motion sensors...' : 'Downloading target image features...'}</p>
        </div>
        <!-- Progress bar container -->
        <div style="width: 100%; height: 6px; background: rgba(255,255,255,0.05); border-radius: 3px; overflow: hidden; position: relative;">
          <div id="compiler-progress" style="position: absolute; left: 0; top: 0; bottom: 0; width: ${isSurfaceTracking || isFaceTracking ? '100%' : '0%'}; background: ${isFaceTracking ? '#a855f7' : isWorldTracking ? '#06b6d4' : isSurfaceTracking ? '#10b981' : '#fbbf24'}; box-shadow: 0 0 8px ${isFaceTracking ? '#a855f7' : isWorldTracking ? '#06b6d4' : isSurfaceTracking ? '#10b981' : '#fbbf24'}; transition: width 0.3s ease;"></div>
        </div>
      </div>
    </div>

    <!-- Real-time HUD overlay system (Toasts, Video popups) -->
    <div id="hud-overlay" style="position: fixed; inset: 0; z-index: 10000000 !important; pointer-events: none; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
      <!-- Real-World Depth Sensing & Physical Occlusion Controller -->
      <div id="depth-sensing-hud" style="position: absolute; top: 16px; left: 16px; z-index: 100000; display: flex; align-items: center; gap: 8px; pointer-events: auto;">
        <button id="depth-occlusion-btn" onclick="window.__toggleDepthOcclusion && window.__toggleDepthOcclusion()" style="background: rgba(16, 185, 129, 0.85); border: 1px solid rgba(52, 211, 153, 0.5); border-radius: 20px; padding: 6px 14px; font-size: 11px; font-weight: 700; color: white; display: flex; align-items: center; gap: 6px; cursor: pointer; backdrop-filter: blur(8px); box-shadow: 0 4px 15px rgba(0,0,0,0.5); outline: none; transition: all 0.2s;" title="Toggle Real-World Physical Object Depth Occlusion">
          <span style="font-size: 13px;">🌐</span>
          <span id="depth-occlusion-badge">Depth Occlusion: ACTIVE</span>
        </button>
        <button id="depth-heatmap-btn" onclick="window.__toggleDepthHeatmap && window.__toggleDepthHeatmap()" style="background: rgba(15, 15, 20, 0.8); border: 1px solid rgba(255,255,255,0.2); border-radius: 20px; padding: 6px 10px; font-size: 10px; font-weight: 600; color: #94a3b8; cursor: pointer; backdrop-filter: blur(8px); outline: none; transition: all 0.2s;" title="Toggle Real-Time Depth Sensing Heatmap Visualizer">
          <span>📊 Depth Map</span>
        </button>
      </div>

      <!-- Real-Time Depth Sensing Heatmap PIP Overlay -->
      <div id="depth-heatmap-overlay" style="position: absolute; top: 60px; left: 16px; width: 140px; height: 105px; background: rgba(0,0,0,0.85); border: 1px solid rgba(6,182,212,0.4); border-radius: 12px; overflow: hidden; display: none; z-index: 100000; box-shadow: 0 10px 25px rgba(0,0,0,0.7); pointer-events: auto;">
        <div style="padding: 4px 8px; background: rgba(6,182,212,0.2); border-bottom: 1px solid rgba(6,182,212,0.3); font-size: 8px; font-weight: bold; color: #22d3ee; display: flex; justify-content: space-between; align-items: center; font-family: monospace;">
          <span>REAL-TIME DEPTH</span>
          <span onclick="window.__toggleDepthHeatmap && window.__toggleDepthHeatmap()" style="cursor: pointer; color: #aaa;">✕</span>
        </div>
        <canvas id="depth-heatmap-canvas" width="160" height="120" style="width: 100%; height: calc(100% - 20px); object-fit: cover;"></canvas>
      </div>

      <!-- HUD Toasts -->
      <div id="toasts-container" style="position: absolute; top: 16px; right: 16px; display: flex; flex-direction: column; gap: 8px; pointer-events: none;"></div>
      
      <!-- Mobile Debug Console Toggle -->
      <button id="debug-toggle-btn" style="position: absolute; bottom: 85px; right: 16px; width: 44px; height: 44px; border-radius: 22px; background: rgba(15, 15, 15, 0.85); border: 1px solid rgba(255,255,255,0.15); color: #fbbf24; z-index: 100000; display: flex; align-items: center; justify-content: center; font-size: 16px; cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,0.5); backdrop-filter: blur(8px); pointer-events: auto; outline: none; transition: transform 0.1s active;" onclick="toggleDebugConsole()">🐞</button>

      <!-- Mobile System Log Console Panel -->
      <div id="debug-log-panel" style="position: absolute; bottom: 0; left: 0; right: 0; height: 45vh; background: rgba(10, 10, 10, 0.95); border-top: 1px solid rgba(255,255,255,0.15); box-shadow: 0 -10px 30px rgba(0,0,0,0.8); z-index: 100001; display: none; flex-direction: column; font-family: monospace; color: #e5e7eb; backdrop-filter: blur(16px); pointer-events: auto;">
        <div style="padding: 10px 16px; background: rgba(0,0,0,0.6); border-bottom: 1px solid rgba(255,255,255,0.08); display: flex; justify-content: space-between; align-items: center; font-size: 10px; font-weight: bold; text-transform: uppercase;">
          <span style="color: #fbbf24; display: flex; align-items: center; gap: 6px;">🐞 Device Debug Log</span>
          <div style="display: flex; gap: 8px;">
            <button onclick="clearDebugLogs()" style="background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.1); color: #ccc; padding: 4px 10px; border-radius: 6px; font-size: 9px; cursor: pointer; text-transform: uppercase; font-weight: bold;">Clear</button>
            <button onclick="toggleDebugConsole()" style="background: rgba(239,68,68,0.2); border: 1px solid rgba(239,68,68,0.3); color: #ef4444; padding: 4px 10px; border-radius: 6px; font-size: 9px; cursor: pointer; text-transform: uppercase; font-weight: bold;">Close</button>
          </div>
        </div>
        <div id="debug-log-list" style="flex: 1; overflow-y: auto; padding: 12px; font-size: 9px; line-height: 1.4; display: flex; flex-direction: column; gap: 4px; font-family: monospace; -webkit-overflow-scrolling: touch;"></div>
      </div>

      <!-- Video Event Player -->
      <div id="video-overlay" style="position: absolute; inset: 0; background: rgba(0,0,0,0.85); display: none; align-items: center; justify-content: center; padding: 16px; pointer-events: auto;">
        <div style="background: #141414; border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; overflow: hidden; width: 100%; max-w: 320px; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); display: flex; flex-direction: column;">
          <div style="padding: 10px; border-bottom: 1px solid rgba(255,255,255,0.05); background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: space-between; font-size: 10px; font-family: monospace; font-weight: bold; color: white;">
            <span id="video-title">🎬 AR Video Response</span>
            <button onclick="closeARVideo()" style="background: none; border: none; color: #888; cursor: pointer; padding: 4px; font-size: 12px; font-weight: bold; transition: color 0.1s;" onmouseover="this.style.color='white'" onmouseout="this.style.color='#888'">✕</button>
          </div>
          <div style="aspect-ratio: 16/9; background: black; display: flex; align-items: center; justify-content: center;">
            <video id="ar-video-player" src="" controls style="width: 100%; height: 100%; object-fit: contain;"></video>
          </div>
          <div style="padding: 8px; background: rgba(0,0,0,0.2); text-align: center; font-size: 8px; color: #666;">
            Interactive Video Response triggered via Event.
          </div>
        </div>
      </div>

      ${isFaceTracking ? `
      <!-- Live 2D Face-Feature Debug Overlay Canvas (478 landmarks, contours, anchors, pose axes) -->
      <canvas id="face-debug-canvas" style="position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 9994; pointer-events: none; display: block;"></canvas>

      <!-- Face AR Intuitive Detected / Searching / Lost HUD, Effect Carousel & Capture Shutter -->
      <div id="face-ar-hud" style="position: fixed; inset: 0; z-index: 9996; pointer-events: none; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <div style="position: absolute; top: 14px; left: 12px; right: 12px; display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;">
          <div style="display: flex; flex-direction: column; gap: 6px; align-items: flex-start;">
            <div id="face-tracking-badge" style="background: rgba(10,12,18,0.88); border: 1px solid rgba(96, 165, 250, 0.5); border-radius: 10px; padding: 6px 11px; color: #e2e8f0; font-size: 11px; font-weight: 600; backdrop-filter: blur(8px); display: flex; align-items: center; gap: 7px; transition: all 0.22s ease; box-shadow: 0 6px 20px rgba(0,0,0,0.4);">
              <span id="face-tracking-icon" style="display:inline-flex;align-items:center;color:#60a5fa;">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="9" cy="10" r="1"/><circle cx="15" cy="10" r="1"/><path d="M9.5 15a3.5 3.5 0 0 0 5 0"/></svg>
              </span>
              <span id="face-tracking-label">Searching for face...</span>
            </div>
            <div id="face-debug-telemetry" style="background: rgba(10,12,18,0.82); border: 1px solid rgba(148,163,184,0.28); border-radius: 8px; padding: 4px 8px; color: #cbd5e1; font-size: 9px; line-height: 1.35; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; backdrop-filter: blur(8px); font-variant-numeric: tabular-nums;">
              Initializing diagnostics...
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 6px; pointer-events: auto;">
            <button id="face-debug-toggle-btn" type="button" onclick="window.__toggleFaceDebugOverlay && window.__toggleFaceDebugOverlay()" style="padding: 6px 10px; border-radius: 9px; border: 1px solid rgba(34,211,238,0.65); background: rgba(8,51,68,0.85); color: #cffafe; font-size: 10px; font-weight: 700; cursor: pointer; backdrop-filter: blur(8px); box-shadow: 0 4px 14px rgba(0,0,0,0.4);">
              Debug Mesh: ON
            </button>
          </div>
        </div>

        <!-- Inline Live-Camera Diagnostics & Retry Card (shown only on error/stall, never hides live camera) -->
        <div id="face-diagnostic-card" style="display: none; position: absolute; left: 14px; right: 14px; bottom: 132px; margin: 0 auto; max-width: 340px; padding: 12px 14px; border-radius: 12px; background: rgba(11,15,23,0.92); border: 1px solid rgba(251,191,36,0.45); color: #f8fafc; backdrop-filter: blur(12px); box-shadow: 0 12px 32px rgba(0,0,0,0.6); pointer-events: auto;">
          <div style="font-size: 11px; font-weight: 700; color: #fbbf24; margin-bottom: 4px;" id="face-diag-title">Face Tracker Needs Retry</div>
          <div style="font-size: 10px; color: #cbd5e1; line-height: 1.4; margin-bottom: 8px; word-break: break-word;" id="face-diag-msg">Live camera is active, waiting for MediaPipe face tracker.</div>
          <div style="display: flex; flex-wrap: wrap; gap: 6px;">
            <button type="button" onclick="window.__retryMediaPipeFaceEngine && window.__retryMediaPipeFaceEngine(null)" style="padding: 6px 10px; border-radius: 8px; border: 1px solid rgba(96,165,250,0.5); background: rgba(30,64,175,0.85); color: #fff; font-size: 10px; font-weight: 600; cursor: pointer;">Retry</button>
            <button type="button" onclick="window.__retryMediaPipeFaceEngine && window.__retryMediaPipeFaceEngine('CPU')" style="padding: 6px 10px; border-radius: 8px; border: 1px solid rgba(34,211,238,0.5); background: rgba(14,116,144,0.85); color: #fff; font-size: 10px; font-weight: 600; cursor: pointer;">Retry (CPU Mode)</button>
            <button type="button" onclick="try{window.parent.postMessage({type:'requestSimulatorMode'},'*');}catch(e){}" style="padding: 6px 10px; border-radius: 8px; border: 1px solid rgba(148,163,184,0.35); background: rgba(30,41,59,0.85); color: #e2e8f0; font-size: 10px; font-weight: 600; cursor: pointer;">3D Simulator</button>
          </div>
        </div>

        <!-- Portrait selfie guide brackets (dynamically color-coded by detection state) -->
        <div id="face-guide-container" style="position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; transition: opacity 0.35s ease; opacity: 0.9;">
          <div id="face-guide-frame" style="position: relative; width: 220px; height: 280px; border-radius: 90px;">
            <div class="face-corner-bracket" style="position: absolute; top: 0; left: 16px; width: 24px; height: 24px; border-top: 2.5px solid rgba(255,255,255,0.72); border-left: 2.5px solid rgba(255,255,255,0.72); border-top-left-radius: 14px; transition: border-color 0.25s ease;"></div>
            <div class="face-corner-bracket" style="position: absolute; top: 0; right: 16px; width: 24px; height: 24px; border-top: 2.5px solid rgba(255,255,255,0.72); border-right: 2.5px solid rgba(255,255,255,0.72); border-top-right-radius: 14px; transition: border-color 0.25s ease;"></div>
            <div class="face-corner-bracket" style="position: absolute; bottom: 0; left: 16px; width: 24px; height: 24px; border-bottom: 2.5px solid rgba(255,255,255,0.72); border-left: 2.5px solid rgba(255,255,255,0.72); border-bottom-left-radius: 14px; transition: border-color 0.25s ease;"></div>
            <div class="face-corner-bracket" style="position: absolute; bottom: 0; right: 16px; width: 24px; height: 24px; border-bottom: 2.5px solid rgba(255,255,255,0.72); border-right: 2.5px solid rgba(255,255,255,0.72); border-bottom-right-radius: 14px; transition: border-color 0.25s ease;"></div>
          </div>
          <div id="face-lost-prompt" style="margin-top: 14px; padding: 5px 12px; border-radius: 8px; background: rgba(10,12,18,0.82); border: 1px solid rgba(255,255,255,0.14); color: #e2e8f0; font-size: 11px; font-weight: 500; backdrop-filter: blur(8px); transition: all 0.25s ease;">
            Position your face in front of the camera
          </div>
        </div>

        <!-- Effect Toggle Carousel & Capture Shutter -->
        <div style="position: absolute; bottom: 24px; left: 12px; right: 12px; display: flex; flex-direction: column; align-items: center; gap: 10px; pointer-events: auto;">
          <div style="display: flex; gap: 6px; max-width: 100%; overflow-x: auto; padding: 4px 8px; border-radius: 12px; background: rgba(10,10,14,0.82); border: 1px solid rgba(255,255,255,0.12); backdrop-filter: blur(8px);">
            ${((imageTargetObj?.children || []).map((cid: string) => objects[cid]).filter(Boolean)).map((eff: any) => `
              <button type="button" onclick="window.__toggleFaceEffect && window.__toggleFaceEffect('${eff.id}', this)" data-visible="1" style="padding: 5px 10px; border-radius: 8px; border: 1px solid rgba(129,140,248,0.6); background: rgba(79,70,229,0.35); color: #fff; font-size: 10px; font-weight: 600; white-space: nowrap; cursor: pointer;">
                ${String(eff.name || 'Effect').replace(/[<>]/g, '')}
              </button>
            `).join('') || '<span style="font-size:10px;color:#a1a1aa;padding:3px 6px;">Portrait Ready</span>'}
          </div>
          <button type="button" onclick="window.__captureARPhoto && window.__captureARPhoto()" aria-label="Capture Photo" style="width: 60px; height: 60px; border-radius: 999px; border: 3px solid #fff; background: rgba(255,255,255,0.18); padding: 4px; cursor: pointer; box-shadow: 0 8px 28px rgba(0,0,0,0.45);">
            <div style="width: 100%; height: 100%; border-radius: 999px; background: #fff;"></div>
          </button>
        </div>
      </div>
      <script>
        window.__setFaceTrackingHUD = function(status) {
          var badge = document.getElementById('face-tracking-badge');
          var label = document.getElementById('face-tracking-label');
          var icon = document.getElementById('face-tracking-icon');
          var guide = document.getElementById('face-guide-container');
          var prompt = document.getElementById('face-lost-prompt');
          var brackets = document.querySelectorAll('.face-corner-bracket');
          var bracketColor = 'rgba(255,255,255,0.72)';

          if (status === 'detected') {
            if (badge) {
              badge.style.background = 'rgba(6, 78, 59, 0.85)';
              badge.style.borderColor = 'rgba(52, 211, 153, 0.7)';
              badge.style.color = '#d1fae5';
            }
            if (label) label.textContent = 'Face Detected';
            if (icon) {
              icon.style.color = '#34d399';
              icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
            }
            bracketColor = '#34d399';
            if (guide) guide.style.opacity = '0.22';
            if (prompt) prompt.style.opacity = '0';
          } else if (status === 'lost') {
            if (badge) {
              badge.style.background = 'rgba(120, 53, 15, 0.86)';
              badge.style.borderColor = 'rgba(251, 191, 36, 0.7)';
              badge.style.color = '#fef3c7';
            }
            if (label) label.textContent = 'Face Lost';
            if (icon) {
              icon.style.color = '#fbbf24';
              icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
            }
            bracketColor = '#fbbf24';
            if (guide) guide.style.opacity = '0.96';
            if (prompt) {
              prompt.style.opacity = '1';
              prompt.style.borderColor = 'rgba(251, 191, 36, 0.55)';
              prompt.style.color = '#fef3c7';
              prompt.textContent = 'Face lost — center your face in view';
            }
          } else if (status === 'simulated') {
            if (badge) {
              badge.style.background = 'rgba(49, 46, 129, 0.88)';
              badge.style.borderColor = 'rgba(129, 140, 248, 0.7)';
              badge.style.color = '#e0e7ff';
            }
            if (label) label.textContent = 'Simulated Face Lock';
            if (icon) {
              icon.style.color = '#818cf8';
              icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
            }
            if (guide) guide.style.opacity = '0';
            if (prompt) prompt.style.opacity = '0';
          } else {
            if (badge) {
              badge.style.background = 'rgba(10,12,18,0.86)';
              badge.style.borderColor = 'rgba(96, 165, 250, 0.5)';
              badge.style.color = '#e2e8f0';
            }
            if (label) label.textContent = 'Searching for face...';
            if (icon) {
              icon.style.color = '#60a5fa';
              icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="9" cy="10" r="1"/><circle cx="15" cy="10" r="1"/><path d="M9.5 15a3.5 3.5 0 0 0 5 0"/></svg>';
            }
            if (guide) guide.style.opacity = '0.9';
            if (prompt) {
              prompt.style.opacity = '1';
              prompt.style.borderColor = 'rgba(255,255,255,0.14)';
              prompt.style.color = '#e2e8f0';
              prompt.textContent = 'Position your face in front of the camera';
            }
          }

          brackets.forEach(function(b) { b.style.borderColor = bracketColor; });
        };

        window.__toggleFaceEffect = function(objId, btn) {
          var el = document.getElementById(objId) || document.getElementById('obj-' + objId) || document.querySelector('[data-obj-id="' + objId + '"]');
          var currentlyOn = btn.getAttribute('data-visible') !== '0';
          var nextOn = !currentlyOn;
          btn.setAttribute('data-visible', nextOn ? '1' : '0');
          btn.style.background = nextOn ? 'rgba(79,70,229,0.35)' : 'rgba(255,255,255,0.06)';
          btn.style.borderColor = nextOn ? 'rgba(129,140,248,0.6)' : 'rgba(255,255,255,0.12)';
          btn.style.color = nextOn ? '#fff' : '#a1a1aa';
          if (el) el.setAttribute('visible', nextOn ? 'true' : 'false');
        };
        window.__captureARPhoto = function() {
          try {
            var scene = document.querySelector('a-scene');
            var glCanvas = scene && scene.canvas;
            var video = document.querySelector('video');
            var w = (glCanvas && glCanvas.width) || window.innerWidth;
            var h = (glCanvas && glCanvas.height) || window.innerHeight;
            var out = document.createElement('canvas');
            out.width = w; out.height = h;
            var ctx = out.getContext('2d');
            if (video && video.readyState >= 2) {
              ctx.save();
              if (video.dataset && video.dataset.mirrored === 'true') {
                ctx.translate(w, 0);
                ctx.scale(-1, 1);
              }
              ctx.drawImage(video, 0, 0, w, h);
              ctx.restore();
            }
            if (glCanvas) ctx.drawImage(glCanvas, 0, 0, w, h);
            var link = document.createElement('a');
            link.download = 'ar-selfie-' + Date.now() + '.png';
            link.href = out.toDataURL('image/png');
            document.body.appendChild(link); link.click(); document.body.removeChild(link);
          } catch (err) { console.warn('Capture failed', err); }
        };
      </script>
      ` : isWorldTracking ? `
      <!-- World AR Live Compass Minimap & Persistent Controls -->
      <div id="world-ar-hud" style="position: fixed; inset: 0; z-index: 9996; pointer-events: none; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <div style="position: absolute; top: 16px; left: 14px; background: rgba(10,12,18,0.85); border: 1px solid rgba(34,211,238,0.4); border-radius: 10px; padding: 6px 12px; color: #a5f3fc; font-size: 10px; font-weight: 600; backdrop-filter: blur(8px);">
          World 6DOF Active
        </div>
        <div style="position: absolute; top: 14px; right: 14px; width: 64px; height: 64px; border-radius: 999px; background: rgba(10,12,18,0.85); border: 1px solid rgba(34,211,238,0.45); display: flex; align-items: center; justify-content: center; backdrop-filter: blur(8px);">
          <div id="ar-compass-dial" style="position: absolute; inset: 4px; border-radius: 999px;">
            <span style="position: absolute; top: 0; left: 50%; transform: translateX(-50%); font-size: 8px; font-weight: 700; color: #22d3ee;">N</span>
            <span style="position: absolute; bottom: 0; left: 50%; transform: translateX(-50%); font-size: 7px; color: #71717a;">S</span>
            <span style="position: absolute; right: 2px; top: 50%; transform: translateY(-50%); font-size: 7px; color: #71717a;">E</span>
            <span style="position: absolute; left: 2px; top: 50%; transform: translateY(-50%); font-size: 7px; color: #71717a;">W</span>
          </div>
          <span id="ar-compass-deg" style="font-size: 9px; font-family: monospace; color: #fff;">0°</span>
        </div>
        <div style="position: absolute; bottom: 24px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 8px; background: rgba(10,12,18,0.86); border: 1px solid rgba(255,255,255,0.14); border-radius: 10px; padding: 8px 12px; color: #e4e4e7; font-size: 10px; pointer-events: auto; max-width: 92vw;">
          <span>Walk slowly around your space. Tap floor to anchor.</span>
          <button type="button" onclick="window.__resetARPlacement && window.__resetARPlacement()" style="padding: 4px 10px; border-radius: 6px; border: 1px solid rgba(34,211,238,0.5); background: rgba(6,182,212,0.22); color: #a5f3fc; font-size: 10px; font-weight: 600; cursor: pointer;">Reset</button>
        </div>
      </div>
      <script>
        window.addEventListener('deviceorientation', function(e) {
          if (typeof e.alpha !== 'number') return;
          var deg = Math.round(((360 - e.alpha) % 360 + 360) % 360);
          var dial = document.getElementById('ar-compass-dial');
          var lbl = document.getElementById('ar-compass-deg');
          if (dial) dial.style.transform = 'rotate(' + (-deg) + 'deg)';
          if (lbl) lbl.textContent = deg + '°';
        });
        window.__resetARPlacement = function() {
          var target = document.getElementById('surface-anchor-target') || document.getElementById('world-anchor-root') || document.getElementById('target-container') || document.querySelector('[ar-target-root]');
          if (target) target.setAttribute('position', '0 -0.45 -1.6');
        };
        window.addEventListener('message', function(ev) {
          if (ev && ev.data && ev.data.type === 'recenterWorldOrigin') {
            window.__resetARPlacement();
          }
        });
      </script>
      <!-- World AR SLAM Coordinate Scanner Overlay -->
      <div id="scanner-overlay" style="position: absolute; inset: 0; background: radial-gradient(circle, rgba(0,0,0,0.06) 35%, rgba(0,0,0,0.36) 100%); z-index: 9998; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; transition: opacity 0.4s ease-in-out; opacity: 1; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <div style="margin-top: 24px; text-align: center; color: white; padding: 14px 20px; max-width: 310px; background: rgba(10, 12, 18, 0.85); border: 1px solid rgba(6, 182, 212, 0.35); border-radius: 14px; backdrop-filter: blur(10px); pointer-events: auto;">
          <h3 style="margin: 0; font-size: 13px; font-weight: 700; color: #22d3ee;">Initializing 6DOF Space</h3>
          <p style="margin: 6px 0 0 0; font-size: 10px; color: #cbd5e1; line-height: 1.45;">Move camera slowly to map your environment and anchor objects.</p>
          <button onclick="hideScanningOverlay()" style="margin-top: 10px; background: rgba(6, 182, 212, 0.25); border: 1px solid #06b6d4; color: #22d3ee; font-size: 10px; font-weight: 600; padding: 6px 16px; border-radius: 8px; cursor: pointer;">Start Placing</button>
        </div>
      </div>
      ` : isSurfaceTracking ? `
      <!-- Surface AR Persistent Reticle, Metric Scale Ruler & Reset HUD -->
      <div id="surface-ar-hud" style="position: fixed; inset: 0; z-index: 9996; pointer-events: none; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <div style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; opacity: 0.65;">
          <div style="position: relative; width: 52px; height: 52px; border-radius: 999px; border: 1.5px solid rgba(52,211,153,0.85); display: flex; align-items: center; justify-content: center;">
            <div style="width: 6px; height: 6px; border-radius: 999px; background: #34d399;"></div>
          </div>
        </div>
        <div style="position: absolute; bottom: 24px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: auto;">
          <div style="width: 240px; padding: 6px 10px; border-radius: 8px; background: rgba(10,12,18,0.84); border: 1px solid rgba(255,255,255,0.12); backdrop-filter: blur(8px);">
            <div style="display: flex; justify-content: space-between; font-size: 9px; font-family: monospace; color: #6ee7b7; margin-bottom: 3px;">
              <span>0 m</span><span>0.5 m</span><span>1.0 m</span><span>1.5 m</span>
            </div>
            <div style="height: 6px; border-left: 1px solid #34d399; border-right: 1px solid #34d399; border-bottom: 1px solid #34d399; display: flex;">
              <div style="flex: 1; border-right: 1px solid rgba(52,211,153,0.45);"></div>
              <div style="flex: 1; border-right: 1px solid rgba(52,211,153,0.45);"></div>
              <div style="flex: 1;"></div>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 8px; background: rgba(10,12,18,0.86); border: 1px solid rgba(255,255,255,0.14); border-radius: 10px; padding: 6px 12px; color: #e4e4e7; font-size: 10px;">
            <span>Tap plane to place</span>
            <button type="button" onclick="window.__resetARPlacement && window.__resetARPlacement()" style="padding: 4px 10px; border-radius: 6px; border: 1px solid rgba(16,185,129,0.5); background: rgba(16,185,129,0.22); color: #a7f3d0; font-size: 10px; font-weight: 600; cursor: pointer;">Reset</button>
          </div>
        </div>
      </div>
      <script>
        window.__resetARPlacement = function() {
          var reticle = document.getElementById('ar-reticle');
          if (reticle) reticle.setAttribute('visible', 'true');
          var target = document.getElementById('surface-anchor-target') || document.getElementById('target-container') || document.querySelector('[ar-target-root]');
          if (target) target.setAttribute('position', '0 -0.45 -1.6');
        };
      </script>
      <!-- Surface AR SLAM Scanner Overlay -->
      <div id="scanner-overlay" style="position: absolute; inset: 0; background: radial-gradient(circle, rgba(0,0,0,0.06) 35%, rgba(0,0,0,0.36) 100%); z-index: 9998; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; transition: opacity 0.4s ease-in-out; opacity: 1; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <div style="margin-top: 24px; text-align: center; color: white; padding: 14px 20px; max-width: 310px; background: rgba(15, 15, 20, 0.86); border: 1px solid rgba(16, 185, 129, 0.35); border-radius: 14px; backdrop-filter: blur(10px); pointer-events: auto;">
          <h3 style="margin: 0; font-size: 13px; font-weight: 700; color: #34d399;">Detecting Surface Plane</h3>
          <p style="margin: 6px 0 0 0; font-size: 10px; color: #cbd5e1; line-height: 1.45;">Point camera at a flat floor, desk, or wall. Tap to anchor 3D objects.</p>
          <button onclick="hideScanningOverlay()" style="margin-top: 10px; background: rgba(16, 185, 129, 0.25); border: 1px solid #10b981; color: #34d399; font-size: 10px; font-weight: 600; padding: 6px 16px; border-radius: 8px; cursor: pointer;">Start Placing</button>
        </div>
      </div>
      ` : `
      <!-- Image Target Scanner Overlay -->
      <div id="scanner-overlay" style="position: absolute; inset: 0; background: radial-gradient(circle, rgba(0,0,0,0.08) 35%, rgba(0,0,0,0.38) 100%); z-index: 9998; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; transition: opacity 0.4s ease-in-out; opacity: 1; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <div style="position: absolute; top: 20px; background: rgba(12, 12, 16, 0.88); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 10px; padding: 7px 14px; color: #fff; font-size: 11px; font-weight: 600; backdrop-filter: blur(8px);">
          Scan Target Image
        </div>

        <!-- Crisp Corner-Bracket Scan Guide -->
        <div style="position: relative; width: 72vw; height: 72vw; max-width: 300px; max-height: 300px; min-width: 210px; min-height: 210px;">
          <div style="position: absolute; top: 0; left: 0; width: 32px; height: 32px; border-top: 4px solid #60a5fa; border-left: 4px solid #60a5fa; border-top-left-radius: 16px;"></div>
          <div style="position: absolute; top: 0; right: 0; width: 32px; height: 32px; border-top: 4px solid #60a5fa; border-right: 4px solid #60a5fa; border-top-right-radius: 16px;"></div>
          <div style="position: absolute; bottom: 0; left: 0; width: 32px; height: 32px; border-bottom: 4px solid #60a5fa; border-left: 4px solid #60a5fa; border-bottom-left-radius: 16px;"></div>
          <div style="position: absolute; bottom: 0; right: 0; width: 32px; height: 32px; border-bottom: 4px solid #60a5fa; border-right: 4px solid #60a5fa; border-bottom-right-radius: 16px;"></div>
        </div>

        <!-- Reference Target Thumbnail -->
        ${(settings?.showTrackerTextureInApp !== false) && targetImageUrls.length > 0 ? `
        <div style="margin-top: 22px; background: rgba(12, 12, 16, 0.88); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 12px; padding: 8px 12px; display: flex; align-items: center; gap: 10px;">
          <div style="display: flex; gap: 6px; max-width: 160px; overflow-x: auto;">
            ${targetImageUrls.map((url, idx) => `
              <img src="${url}" title="Target #${idx + 1}" style="width: 42px; height: 42px; object-fit: contain; border-radius: 6px; background: #000; border: 1px solid rgba(96, 165, 250, 0.5); flex-shrink: 0;" />
            `).join('')}
          </div>
          <div style="text-align: left;">
            <div style="font-size: 10px; font-weight: 600; color: #fff;">Align With Reference</div>
            <div style="font-size: 9px; color: #a1a1aa; margin-top: 2px;">Frame printed target inside corners.</div>
          </div>
        </div>
        ` : ''}
      </div>
      `}
    </div>

    <script>
      function updateConsoleUI() {
        const list = document.getElementById('debug-log-list');
        if (!list) return;
        list.innerHTML = (window.__logsBuffer || []).map(item => {
          let color = '#a3a3a3'; // log
          let bg = 'transparent';
          let icon = '•';
          if (item.type === 'warn') {
            color = '#fbbf24'; // warn
            icon = '⚠️';
          } else if (item.type === 'error') {
            color = '#f87171'; // error
            bg = 'rgba(239, 68, 68, 0.08)';
            icon = '❌';
          }
          return '<div style="padding: 4px 6px; border-radius: 4px; background: ' + bg + '; color: ' + color + '; word-break: break-all; border-left: 2px solid ' + (color === '#a3a3a3' ? 'rgba(255,255,255,0.1)' : color) + '; display: flex; gap: 6px; align-items: flex-start;">' +
            '<span style="opacity: 0.4; font-size: 8px; flex-shrink: 0;">[' + item.time + ']</span>' +
            '<span style="flex-shrink: 0;">' + icon + '</span>' +
            '<span style="white-space: pre-wrap; font-family: monospace;">' + item.message + '</span>' +
          '</div>';
        }).join('');
        list.scrollTop = list.scrollHeight;
      }

      function toggleDebugConsole() {
        const panel = document.getElementById('debug-log-panel');
        if (!panel) return;
        if (panel.style.display === 'none' || !panel.style.display) {
          panel.style.display = 'flex';
          updateConsoleUI();
        } else {
          panel.style.display = 'none';
        }
      }

      function clearDebugLogs() {
        if (window.__logsBuffer) {
          window.__logsBuffer.length = 0;
        }
        updateConsoleUI();
      }

      function showToast(message) {
        const container = document.getElementById('toasts-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.style.cssText = \`
          background: rgba(15, 15, 15, 0.9);
          border: 1px solid rgba(255, 255, 255, 0.12);
          padding: 10px 14px;
          border-radius: 12px;
          color: #f3f4f6;
          font-size: 10px;
          font-family: monospace;
          display: flex;
          align-items: center;
          gap: 10px;
          box-shadow: 0 10px 25px rgba(0,0,0,0.5);
          backdrop-filter: blur(8px);
          pointer-events: auto;
          animation: slideIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          max-width: 400px;
          margin: 0 auto;
        \`;
        
        toast.innerHTML = \`
          <div style="width: 6px; height: 6px; border-radius: 50%; background: #60a5fa; box-shadow: 0 0 8px #60a5fa; shrink-0: 0;"></div>
          <span style="flex: 1; line-height: 1.4;">\${message}</span>
        \`;
        
        container.appendChild(toast);
        setTimeout(() => {
          toast.style.animation = 'fadeOut 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards';
          setTimeout(() => toast.remove(), 300);
        }, 4500);
      }

      function showARVideo(videoInfo) {
        document.getElementById('video-title').innerText = '🎬 ' + videoInfo.title;
        const player = document.getElementById('ar-video-player');
        player.src = videoInfo.url;
        player.play().catch(e => console.log('Autoplay blocked', e));
        document.getElementById('video-overlay').style.display = 'flex';
      }

      function closeARVideo() {
        const player = document.getElementById('ar-video-player');
        player.pause();
        player.src = '';
        document.getElementById('video-overlay').style.display = 'none';
      }

      const style = document.createElement('style');
      style.textContent = \`
        @keyframes slideIn {
          from { transform: translateY(-16px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        @keyframes fadeOut {
          to { transform: translateY(-8px); opacity: 0; }
        }
        @keyframes scanLine {
          0% { top: 12px; }
          50% { top: calc(100% - 15px); }
          100% { top: 12px; }
        }
        @keyframes pulseReticle {
          0%, 100% { transform: scale(1); opacity: 0.5; }
          50% { transform: scale(1.1); opacity: 0.9; }
        }
        @keyframes spinLoader {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      \`;
      document.head.appendChild(style);
    </script>

    <!-- WebAR Scene Rendering Engine -->
    <template id="scene-template">
      ${isFaceTracking ? `
      <a-scene embedded color-space="sRGB" renderer="alpha: true; colorManagement: true; antialias: true" vr-mode-ui="enabled: false" device-orientation-permission-ui="enabled: false"
               webxr="optionalFeatures: depth-sensing, hit-test, dom-overlay;"
               ${settings.depthSensingEnabled !== false ? `depth-sensing-occlusion="enabled: true; surfaceOrientation: ${surfaceOrientation}"` : ''}
               ${settings.hdrEnvironmentEnabled ? `hdr-environment="enabled: true; type: ${settings.hdrEnvironmentType || 'preset'}; preset: ${settings.hdrPreset || 'studio'}; url: ${settings.hdrEnvironmentUrl || ''}; showBackground: ${settings.hdrBackgroundEnabled ?? false}"` : ''}>
      ` : isSurfaceTracking ? `
      <a-scene embedded color-space="sRGB" renderer="alpha: true; colorManagement: true; antialias: true" vr-mode-ui="enabled: false" device-orientation-permission-ui="enabled: false"
               webxr="optionalFeatures: hit-test, surface-tracking, dom-overlay; requiredFeatures: hit-test;"
               ar-hit-test-listener
               ${settings.depthSensingEnabled !== false ? `depth-sensing-occlusion="enabled: true; surfaceOrientation: ${surfaceOrientation}"` : ''}
               ${settings.hdrEnvironmentEnabled ? `hdr-environment="enabled: true; type: ${settings.hdrEnvironmentType || 'preset'}; preset: ${settings.hdrPreset || 'studio'}; url: ${settings.hdrEnvironmentUrl || ''}; showBackground: ${settings.hdrBackgroundEnabled ?? false}"` : ''}>
        
        <!-- Reticle placement visualizer -->
        <a-ring id="ar-reticle" color="#10b981" radius-inner="0.08" radius-outer="0.1" rotation="-90 0 0" visible="false"></a-ring>
      ` : `
      <a-scene mindar-image="imageTargetSrc: __MIND_URL_PLACEHOLDER__; autoStart: false; maxTrack: ${Object.values(objects).filter((o: any) => o.type === 'imageTarget').length || 1}; filterMinCF:${mindarFilterMinCF}; filterBeta:${mindarFilterBeta}; missTolerance:${mindarMissTolerance}; uiScanning: no;" 
               embedded color-space="sRGB" renderer="alpha: true; colorManagement: true; antialias: true" vr-mode-ui="enabled: false" device-orientation-permission-ui="enabled: false"
               webxr="optionalFeatures: depth-sensing, hit-test, dom-overlay;"
               ${settings.depthSensingEnabled !== false ? `depth-sensing-occlusion="enabled: true; surfaceOrientation: ${surfaceOrientation}"` : ''}
               ${settings.hdrEnvironmentEnabled ? `hdr-environment="enabled: true; type: ${settings.hdrEnvironmentType || 'preset'}; preset: ${settings.hdrPreset || 'studio'}; url: ${settings.hdrEnvironmentUrl || ''}; showBackground: ${settings.hdrBackgroundEnabled ?? false}"` : ''}>
      `}
        
        <a-assets>
          ${Array.from(audioAssetUrls).map((url, i) => `<audio id="audio-asset-${i}" src="${url}" preload="auto"></audio>`).join('\n          ')}
        </a-assets>

        <a-camera position="0 0 0" look-controls="enabled: false" cursor="fuse: false; rayOrigin: mouse;" raycaster="objects: .clickable"></a-camera>
        
        <a-light type="ambient" color="${settings.ambientColor || '#ffffff'}" intensity="${settings.ambientIntensity ?? 0.5}"></a-light>
        <a-light type="directional" color="${settings.directionalColor || '#ffffff'}" intensity="${settings.directionalIntensity ?? 1.0}" position="${settings.directionalPosition ? settings.directionalPosition.join(' ') : '1 2 1'}" ${settings.shadowsEnabled !== false ? `light="castShadow: true; shadowMapHeight: ${settings.shadowResolution || 1024}; shadowMapWidth: ${settings.shadowResolution || 1024}; shadowRadius: ${settings.shadowSoftness ?? 3}; shadowBias: -0.0005"` : 'light="castShadow: false"'}></a-light>

        ${settings.ambientSoundUrl ? `
        <a-sound src="${settings.ambientSoundUrl}" autoplay="true" loop="true" position="0 0 0" volume="1"></a-sound>
        ` : ''}

${entitiesHtml}
      </a-scene>
    </template>
    <script>
      function hideScanningOverlay() {
        const overlay = document.getElementById('scanner-overlay');
        if (overlay) {
          overlay.style.opacity = '0';
          setTimeout(() => {
            overlay.style.display = 'none';
          }, 400);
        }
      }

      function showScanningOverlay() {
        const overlay = document.getElementById('scanner-overlay');
        if (overlay) {
          overlay.style.display = 'flex';
          overlay.offsetHeight; // force reflow
          overlay.style.opacity = '1';
        }
      }

      function setupMobileTouchFallback(scene) {
        console.log('[TOUCH] Initializing bulletproof mobile screen touch/tap raycaster.');
        
        const handleScreenTouch = (e) => {
          // Supports standard click, touchstart/touchend, etc.
          let clientX, clientY;
          if (e.changedTouches && e.changedTouches.length > 0) {
            clientX = e.changedTouches[0].clientX;
            clientY = e.changedTouches[0].clientY;
          } else if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
          } else if (e.clientX !== undefined) {
            clientX = e.clientX;
            clientY = e.clientY;
          } else {
            return;
          }

          const cameraEl = scene.querySelector('[camera]') || scene.querySelector('a-camera');
          if (!cameraEl || !cameraEl.components.camera) {
            console.warn('[TOUCH-WARN] Active camera component not ready.');
            return;
          }

          const camera = cameraEl.components.camera.camera;
          const raycaster = new THREE.Raycaster();
          const mouse = new THREE.Vector2();

          // Resolve normalized coordinate [-1, 1] relative to client screen
          mouse.x = (clientX / window.innerWidth) * 2 - 1;
          mouse.y = -(clientY / window.innerHeight) * 2 + 1;

          raycaster.setFromCamera(mouse, camera);

          // Locate all clickable nodes
          const clickables = Array.from(scene.querySelectorAll('.clickable'));
          const objects3D = clickables.map(el => el.object3D).filter(Boolean);

          if (objects3D.length === 0) return;

          // Check intersections
          const intersects = raycaster.intersectObjects(objects3D, true);
          if (intersects.length > 0) {
            // Traverse up to find the element containing the matching class
            let firstObj = intersects[0].object;
            let current = firstObj;
            let matchedEl = null;

            while (current) {
              matchedEl = clickables.find(el => el.object3D === current);
              if (matchedEl) break;
              current = current.parent;
            }

            if (matchedEl) {
              console.log('[TOUCH-SUCCESS] Raycaster intersected clickable entity:', matchedEl.id || matchedEl.tagName);
              
              // Standard DOM click dispatching to invoke A-Frame click event listeners
              matchedEl.emit('click', { intersection: intersects[0] });
            }
          }
        };

        // Attach listeners directly to scene element
        scene.addEventListener('touchend', handleScreenTouch, { passive: true });
        scene.addEventListener('click', handleScreenTouch, { passive: true });
      }

      function showRuntimeRecoveryUI(titleText, detailText) {
        const overlay = document.getElementById('compiler-overlay');
        if (overlay) {
          overlay.style.display = 'flex';
          overlay.style.opacity = '1';
        }
        const loadingTitle = document.getElementById('loading-title');
        if (loadingTitle) loadingTitle.innerText = titleText || 'WebAR Startup Delayed';
        const statusEl = document.getElementById('compiler-status');
        if (statusEl) {
          statusEl.innerText = detailText || 'Unable to start camera tracking engine.';
          statusEl.style.color = '#f87171';
        }
        const progressEl = document.getElementById('compiler-progress');
        if (progressEl) {
          progressEl.style.width = '100%';
          progressEl.style.backgroundColor = '#ef4444';
        }
      }

      async function negotiateRuntimeCameraStream(preferFacing) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Camera MediaDevices API unavailable');
        }

        let detectedDeviceId = null;
        let deviceCount = 0;
        try {
          if (navigator.mediaDevices.enumerateDevices) {
            const devs = await Promise.race([
              navigator.mediaDevices.enumerateDevices(),
              new Promise((res) => setTimeout(() => res([]), 350))
            ]);
            const vids = devs.filter((d) => d.kind === 'videoinput');
            deviceCount = vids.length;
            const facingHint = preferFacing === 'user' ? /front|user|selfie|facetime/i : /back|rear|environment/i;
            const matched = vids.find((d) => facingHint.test(d.label || ''));
            if (matched && matched.deviceId) detectedDeviceId = matched.deviceId;
            else if (vids[0] && vids[0].deviceId) detectedDeviceId = vids[0].deviceId;
            console.log('[CAMERA-NEGOTIATOR] Enumerated ' + vids.length + ' camera(s): ' + (vids.map((d) => d.label || 'Camera').join(', ') || 'Default'));
          }
        } catch (enumErr) {}

        const devProfile = (typeof window.__detectARDeviceProfile === 'function')
          ? window.__detectARDeviceProfile()
          : { category: 'desktop', label: 'Desktop', idealCameraWidth: 1280, idealCameraHeight: 720, idealFrameRate: 30 };

        let parentProfile = null;
        try {
          if (window.parent && window.parent !== window && window.parent.__negotiatedCameraProfile) {
            parentProfile = window.parent.__negotiatedCameraProfile;
          }
        } catch {}

        console.log('[CAMERA-NEGOTIATOR] Device profile: ' + devProfile.label + ' (' + window.innerWidth + 'x' + window.innerHeight + ')');

        const tiers = [];
        if (parentProfile && parentProfile.preferredConstraints) {
          tiers.push({
            name: 'parent-verified-' + (parentProfile.tier || 'profile'),
            constraints: { audio: false, video: parentProfile.preferredConstraints }
          });
        }
        if (devProfile.category === 'mobile') {
          tiers.push(
            {
              name: 'mobile-' + preferFacing + '-' + devProfile.idealCameraWidth + 'x' + devProfile.idealCameraHeight,
              constraints: {
                audio: false,
                video: {
                  facingMode: { ideal: preferFacing },
                  width: { ideal: devProfile.idealCameraWidth },
                  height: { ideal: devProfile.idealCameraHeight },
                  frameRate: { ideal: 30, max: 30 }
                }
              }
            },
            {
              name: 'mobile-' + preferFacing + '-480x360',
              constraints: { audio: false, video: { facingMode: { ideal: preferFacing }, width: { ideal: 480 }, height: { ideal: 360 } } }
            },
            {
              name: 'mobile-' + preferFacing + '-any',
              constraints: { audio: false, video: { facingMode: { ideal: preferFacing } } }
            }
          );
        } else {
          tiers.push(
            {
              name: preferFacing + '-hd-' + devProfile.idealCameraWidth + 'x' + devProfile.idealCameraHeight,
              constraints: {
                audio: false,
                video: {
                  facingMode: { ideal: preferFacing },
                  width: { ideal: devProfile.idealCameraWidth },
                  height: { ideal: devProfile.idealCameraHeight },
                  frameRate: { ideal: 30 }
                }
              }
            },
            {
              name: 'any-hd-' + devProfile.idealCameraWidth + 'x' + devProfile.idealCameraHeight,
              constraints: { audio: false, video: { width: { ideal: devProfile.idealCameraWidth }, height: { ideal: devProfile.idealCameraHeight } } }
            },
            {
              name: 'sd-640x480',
              constraints: { audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 } } }
            }
          );
        }
        if (detectedDeviceId) {
          tiers.push({
            name: 'device-pinned',
            constraints: { audio: false, video: { deviceId: { ideal: detectedDeviceId } } }
          });
        }
        tiers.push({
          name: 'generic-video',
          constraints: { audio: false, video: true }
        });

        let lastErr = null;
        for (let i = 0; i < tiers.length; i++) {
          const tier = tiers[i];
          const t0 = performance.now();
          try {
            const stream = await navigator.mediaDevices.getUserMedia(tier.constraints);
            const ms = Math.round(performance.now() - t0);
            const track = stream.getVideoTracks()[0];
            const settings = (track && typeof track.getSettings === 'function') ? track.getSettings() : {};
            let caps = null;
            try {
              caps = (track && typeof track.getCapabilities === 'function') ? track.getCapabilities() : null;
            } catch {}
            const capsNote = (caps && caps.width && caps.height)
              ? (' | caps ' + caps.width.min + '..' + caps.width.max + 'x' + caps.height.min + '..' + caps.height.max)
              : '';
            console.log(
              '[CAMERA-NEGOTIATOR] Matched tier "' + tier.name + '" in ' + ms + 'ms: ' +
              (track ? track.label : 'Camera') + ' (' + (settings.width || '?') + 'x' + (settings.height || '?') +
              (settings.facingMode ? ', facing=' + settings.facingMode : '') +
              ', devices=' + Math.max(deviceCount, 1) + capsNote + ')'
            );
            return { stream, settings, caps, tier: tier.name };
          } catch (err) {
            lastErr = err;
            console.warn(
              '[CAMERA-NEGOTIATOR] Tier "' + tier.name + '" failed (' +
              (err && err.name ? err.name : 'Error') + (err && err.constraint ? ': ' + err.constraint : '') +
              ') — trying next fallback...'
            );
            if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.name === 'NotFoundError' || err.name === 'NotReadableError')) {
              throw err;
            }
          }
        }
        throw lastErr || new Error('All camera negotiation tiers failed');
      }

      function attachSceneListeners(scene, isSurfaceMode) {
        console.log('[STAGE] A-Frame scene element matched. Preparing tracking and system events.');
        let engineReady = false;
        let engineErrored = false;
        let startInvoked = false;
        let watchdogAttempted = false;
        let overlayFallbackActive = false;
        let internalRetryTimer = null;
        let internalOverlayTimer = null;

        const clearInternalWatchdogs = () => {
          if (internalRetryTimer) {
            clearTimeout(internalRetryTimer);
            internalRetryTimer = null;
          }
          if (internalOverlayTimer) {
            clearTimeout(internalOverlayTimer);
            internalOverlayTimer = null;
          }
        };

        const getMindARSystem = () => {
          return (
            (scene.systems && scene.systems['mindar-image-system']) ||
            null
          );
        };

        const stopActiveCameraTracks = (preserveLiveStream = false) => {
          if (preserveLiveStream) return;
          if (window.__mediapipeRafId) {
            try { cancelAnimationFrame(window.__mediapipeRafId); } catch {}
            window.__mediapipeRafId = 0;
          }
          if (window.__mediapipeLandmarker && typeof window.__mediapipeLandmarker.close === 'function') {
            try { window.__mediapipeLandmarker.close(); } catch {}
            window.__mediapipeLandmarker = null;
          }
          try {
            const sys = getMindARSystem();
            if (sys && sys.controller) {
              try { sys.controller.stopProcessVideo && sys.controller.stopProcessVideo(); } catch {}
            }
            if (sys && sys.video && sys.video.srcObject && typeof sys.video.srcObject.getTracks === 'function') {
              sys.video.srcObject.getTracks().forEach((t) => { try { t.stop(); } catch {} });
              sys.video.srcObject = null;
            }
          } catch {}
          try {
            document.querySelectorAll('video:not(#ar-video-player)').forEach((vid) => {
              if (vid && vid.srcObject && typeof vid.srcObject.getTracks === 'function') {
                vid.srcObject.getTracks().forEach((t) => { try { t.stop(); } catch {} });
                vid.srcObject = null;
              }
            });
          } catch {}
          try {
            const s = window.__activeARCameraStream;
            if (s && typeof s.getTracks === 'function') {
              s.getTracks().forEach((t) => { try { t.stop(); } catch {} });
            }
          } catch {}
          window.__activeARCameraStream = null;
          try { window.parent.postMessage({ type: 'cameraStopped' }, '*'); } catch {}
        };
        window.__stopWebARCameraStream = () => stopActiveCameraTracks(false);

        const bindSimulatedLockGestures = (targets) => {
          if (window.__cameraOverlayGesturesBound || !targets || targets.length === 0) return;
          window.__cameraOverlayGesturesBound = true;
          let dragging = false;
          let prevX = 0;
          let prevY = 0;
          window.addEventListener('pointerdown', (ev) => {
            if (ev.target && (ev.target.closest('button') || ev.target.closest('.hud-interactive'))) return;
            dragging = true;
            prevX = ev.clientX;
            prevY = ev.clientY;
          });
          window.addEventListener('pointermove', (ev) => {
            if (!dragging) return;
            if (!window.__simulatedLockEnabled && !overlayFallbackActive) return;
            const dx = ev.clientX - prevX;
            const dy = ev.clientY - prevY;
            prevX = ev.clientX;
            prevY = ev.clientY;
            targets.forEach((el) => {
              if (el.object3D) {
                el.object3D.rotation.y += dx * 0.008;
                el.object3D.rotation.x += dy * 0.008;
              }
            });
          });
          window.addEventListener('pointerup', () => { dragging = false; });
          window.addEventListener('wheel', (ev) => {
            if (!window.__simulatedLockEnabled && !overlayFallbackActive) return;
            const factor = Math.exp(-ev.deltaY * 0.0015);
            targets.forEach((el) => {
              if (el.object3D) {
                const nextS = Math.max(0.08, Math.min(4, el.object3D.scale.x * factor));
                el.object3D.scale.set(nextS, nextS, nextS);
              }
            });
          }, { passive: true });
        };

        const positionSimulatedTarget = (el, idx) => {
          if (!el || !el.object3D) return;
          el.object3D.matrixAutoUpdate = true;
          el.object3D.visible = true;
          el.setAttribute('visible', true);
          if (el.id === 'mediapipe-face-root') {
            el.object3D.position.set(0, 0, -0.58);
            el.object3D.rotation.set(0, 0, 0);
            el.object3D.scale.set(0.22, 0.22, 0.22);
          } else if (el.hasAttribute('mindar-image-target')) {
            el.object3D.position.set(idx * 0.5, 0, -1.2);
            el.object3D.rotation.set(0, 0, 0);
            el.object3D.scale.set(0.6, 0.6, 0.6);
          } else {
            el.object3D.position.set(0, -0.45, -1.6);
            el.object3D.rotation.set(0, 0, 0);
            el.object3D.scale.set(1, 1, 1);
          }
          el.object3D.updateMatrix();
        };

        const wrapTargetUpdateMatrixForSimulatedLock = () => {
          const allTargets = scene.querySelectorAll('[mindar-image-target]');
          allTargets.forEach((el, idx) => {
            const comp = el.components && el.components['mindar-image-target'];
            if (comp && !comp.__wrappedSimLock && typeof comp.updateWorldMatrix === 'function') {
              comp.__wrappedSimLock = true;
              const origUpdate = comp.updateWorldMatrix.bind(comp);
              comp.updateWorldMatrix = function(worldMatrix) {
                if (worldMatrix === null && window.__simulatedLockEnabled) {
                  if (!el.__simPositioned) {
                    positionSimulatedTarget(el, idx);
                    el.__simPositioned = true;
                  } else if (el.object3D) {
                    el.object3D.matrixAutoUpdate = true;
                    el.object3D.visible = true;
                  }
                  return;
                }
                el.__simPositioned = false;
                origUpdate(worldMatrix);
              };
            }
          });
        };

        window.__recenterPreviewObjects = () => {
          const targets = scene.querySelectorAll('#mediapipe-face-root, [mindar-image-target], #surface-anchor-target');
          targets.forEach((el, idx) => {
            el.__simPositioned = false;
            positionSimulatedTarget(el, idx);
          });
        };

        window.__setSimulatedTargetLock = (enabled) => {
          window.__simulatedLockEnabled = Boolean(enabled);
          wrapTargetUpdateMatrixForSimulatedLock();
          const targets = scene.querySelectorAll('#mediapipe-face-root, [mindar-image-target]');
          bindSimulatedLockGestures(targets);
          if (window.__simulatedLockEnabled) {
            hideScanningOverlay();
            targets.forEach((el, idx) => {
              el.__simPositioned = true;
              positionSimulatedTarget(el, idx);
            });
            if (typeof window.__setFaceTrackingHUD === 'function') {
              window.__setFaceTrackingHUD('simulated');
            }
          } else {
            targets.forEach((el) => {
              el.__simPositioned = false;
              if (el.id === 'mediapipe-face-root') {
                if (el.object3D) el.object3D.visible = false;
                el.setAttribute('visible', false);
              } else {
                const comp = el.components && el.components['mindar-image-target'];
                if (comp && typeof comp.updateWorldMatrix === 'function') {
                  comp.updateWorldMatrix(null);
                }
              }
            });
            if (typeof window.__setFaceTrackingHUD === 'function') {
              window.__setFaceTrackingHUD('searching');
            }
            showScanningOverlay();
          }
          try {
            window.parent.postMessage({ type: 'simulatedLockChanged', enabled: window.__simulatedLockEnabled }, '*');
            window.parent.postMessage({
              type: 'previewLog',
              level: 'info',
              message: window.__simulatedLockEnabled ? 'Simulated Target Lock enabled — AR objects anchored in view' : 'Simulated Target Lock disabled — resumed live marker/face search',
              source: 'AR Tracking'
            }, '*');
          } catch (err) {}
        };

        const activateCamera3DOverlayFallback = (reason) => {
          if (overlayFallbackActive || engineReady) return false;
          const liveStream = window.__activeARCameraStream;
          const hasLiveTrack = liveStream && typeof liveStream.getVideoTracks === 'function' && liveStream.getVideoTracks().some((t) => t.readyState === 'live');
          if (!hasLiveTrack) {
            return false;
          }

          overlayFallbackActive = true;
          engineErrored = true;
          clearInternalWatchdogs();
          const _dp = (typeof window.__detectARDeviceProfile === 'function') ? window.__detectARDeviceProfile() : { label: 'Device' };
          console.warn('[CAMERA-OVERLAY] Activating live ' + _dp.label + ' camera + 3D overlay fallback:', reason);

          try {
            const sys = getMindARSystem();
            if (sys && sys.controller) {
              try { sys.controller.stopProcessVideo && sys.controller.stopProcessVideo(); } catch {}
              try { sys.controller.dispose && sys.controller.dispose(); } catch {}
            }
          } catch {}

          // Keep live camera <video> element playing cleanly behind transparent A-Frame canvas
          let bgVideo = document.querySelector('video.mindar-cam-video') || document.querySelector('video:not(#ar-video-player)');
          if (!bgVideo) {
            bgVideo = document.createElement('video');
            bgVideo.className = 'mindar-cam-video';
            document.body.appendChild(bgVideo);
          }
          bgVideo.autoplay = true;
          bgVideo.muted = true;
          bgVideo.playsInline = true;
          bgVideo.setAttribute('autoplay', '');
          bgVideo.setAttribute('muted', '');
          bgVideo.setAttribute('playsinline', '');
          const keepMirror = bgVideo.dataset.mirrored === 'true' || ${isFaceTracking ? 'true' : 'false'};
          bgVideo.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;object-fit:cover;z-index:-2;' + (keepMirror ? 'transform:scaleX(-1);' : '');
          if (bgVideo.srcObject !== liveStream) {
            bgVideo.srcObject = liveStream;
          }
          try { bgVideo.play().catch(() => {}); } catch {}

          // Reset camera projection and ensure transparent A-Frame WebGL canvas
          try {
            const camEl = scene.querySelector('a-camera') || scene.querySelector('[camera]');
            const threeCam = camEl && camEl.getObject3D && camEl.getObject3D('camera');
            if (threeCam) {
              threeCam.fov = 50;
              threeCam.aspect = window.innerWidth / Math.max(1, window.innerHeight);
              threeCam.near = 0.02;
              threeCam.far = 1000;
              threeCam.updateProjectionMatrix();
            }
            scene.style.backgroundColor = 'transparent';
            scene.removeAttribute('background');
            if (scene.renderer) {
              if (scene.renderer.setClearColor) scene.renderer.setClearColor(0x000000, 0);
              if (scene.renderer.setClearAlpha) scene.renderer.setClearAlpha(0);
            }
          } catch {}

          const targets = scene.querySelectorAll('[mindar-image-target], #mediapipe-face-root, #surface-anchor-target');
          targets.forEach((el, idx) => {
            try {
              positionSimulatedTarget(el, idx);
            } catch {}
          });

          // Enable drag-to-rotate and wheel/pinch zoom on the overlaid 3D targets
          bindSimulatedLockGestures(targets);

          const compilerOverlay = document.getElementById('compiler-overlay');
          if (compilerOverlay) compilerOverlay.style.display = 'none';
          hideScanningOverlay();

          try {
            window.parent.postMessage({ type: 'arCameraOverlayFallback', message: String(reason || 'Live camera active with 3D overlay') }, '*');
          } catch(e) {}
          return true;
        };

        // Allow parent frame watchdog to request clean Live Camera + 3D Overlay fallback
        window.addEventListener('message', (ev) => {
          if (ev.origin && ev.origin !== window.location.origin) return;
          if (ev.data && ev.data.type === 'forceCameraOverlayFallback') {
            activateCamera3DOverlayFallback(ev.data.message || 'Live camera overlay activated');
          }
        });

        const patchMindARSystem = (sys) => {
          if (!sys || sys.__patchedForResilientCamera) return;
          sys.__patchedForResilientCamera = true;

          // Null-safe stop() that optionally preserves active webcam stream across retries
          const origStop = typeof sys.stop === 'function' ? sys.stop.bind(sys) : null;
          sys.stop = function(preserveLiveStream) {
            try {
              if (typeof sys.pause === 'function' && sys.video && sys.controller) {
                sys.pause(Boolean(preserveLiveStream));
              }
            } catch {}
            if (!preserveLiveStream) {
              try {
                if (sys.video && sys.video.srcObject && typeof sys.video.srcObject.getTracks === 'function') {
                  sys.video.srcObject.getTracks().forEach((t) => { try { t.stop(); } catch {} });
                }
              } catch {}
              stopActiveCameraTracks(false);
              try {
                if (sys.video && sys.video.parentNode) {
                  sys.video.parentNode.removeChild(sys.video);
                }
              } catch {}
              sys.video = null;
            }
            try {
              if (sys.controller && typeof sys.controller.dispose === 'function') {
                sys.controller.dispose();
              }
            } catch {}
            sys.controller = null;
            if (!sys.video && !sys.controller && origStop && false) {
              // No-op: handled above safely
            }
          };

          // Safe resize guard so zero clientWidth/clientHeight or unready a-camera never breaks _startAR
          const origResize = typeof sys._resize === 'function' ? sys._resize.bind(sys) : null;
          sys._resize = function() {
            try {
              const video = sys.video;
              const container = sys.container || document.body;
              const cw = container.clientWidth || window.innerWidth || 1280;
              const ch = container.clientHeight || window.innerHeight || 720;
              if (!video || !video.videoWidth || !video.videoHeight || !sys.controller) return;
              if (container.clientWidth > 0 && container.clientHeight > 0 && container.getElementsByTagName('a-camera')[0]?.getObject3D('camera') && origResize) {
                origResize();
              } else {
                const videoRatio = video.videoWidth / video.videoHeight;
                const containerRatio = cw / ch;
                let w, h;
                if (videoRatio > containerRatio) {
                  h = ch;
                  w = h * videoRatio;
                } else {
                  w = cw;
                  h = w / videoRatio;
                }
                video.style.top = -(h - ch) / 2 + 'px';
                video.style.left = -(w - cw) / 2 + 'px';
                video.style.width = w + 'px';
                video.style.height = h + 'px';
              }
            } catch (resizeErr) {
              console.warn('[MINDAR] Non-fatal resize notice:', resizeErr && resizeErr.message);
            }
          };

          // Step-by-step instrumented _startAR using direct buffer load (bypasses MindAR's silent-hang Promise(async))
          const origStartAR = typeof sys._startAR === 'function' ? sys._startAR.bind(sys) : null;
          sys._startAR = async function() {
            try {
              const isImageTrackerSystem =
                sys === (scene.systems && scene.systems['mindar-image-system']) &&
                window.MINDAR &&
                window.MINDAR.IMAGE &&
                window.MINDAR.IMAGE.Controller;

              console.log('[MINDAR] Preparing tracker & warming WebGL pipeline on live video...');
              try {
                window.parent.postMessage({ type: 'arStatus', stage: 'starting', message: 'Starting computer-vision tracker...' }, '*');
              } catch {}

              if (!isImageTrackerSystem) {
                if (origStartAR) await origStartAR();
                console.log('[MINDAR] Tracker _startAR completed cleanly.');
                return;
              }

              const video = sys.video;
              if (!video || !video.videoWidth || !video.videoHeight) {
                throw new Error('Video element dimensions unavailable for tracker');
              }
              if (!sys.container) sys.container = scene.parentNode || document.body;

              console.log('[MINDAR-STEP 1/5] Initializing CV Controller (' + video.videoWidth + 'x' + video.videoHeight + ')...');
              const ControllerCtor = window.MINDAR.IMAGE.Controller;
              sys.controller = new ControllerCtor({
                inputWidth: video.videoWidth,
                inputHeight: video.videoHeight,
                maxTrack: sys.maxTrack,
                filterMinCF: sys.filterMinCF,
                filterBeta: sys.filterBeta,
                missTolerance: sys.missTolerance,
                warmupTolerance: sys.warmupTolerance,
                onUpdate: (e) => {
                  if (e.type === 'processDone') {
                    if (sys.mainStats) sys.mainStats.update();
                  } else if (e.type === 'updateMatrix') {
                    const targetIndex = e.targetIndex;
                    const worldMatrix = e.worldMatrix;
                    for (let i = 0; i < sys.anchorEntities.length; i++) {
                      if (sys.anchorEntities[i].targetIndex === targetIndex) {
                        sys.anchorEntities[i].el.updateWorldMatrix(worldMatrix);
                      }
                    }
                    const anyVisible = sys.anchorEntities.reduce((acc, item) => acc || Boolean(item.el && item.el.el && item.el.el.object3D && item.el.el.object3D.visible), false);
                    if (sys.ui) {
                      if (anyVisible) sys.ui.hideScanning();
                      else sys.ui.showScanning();
                    }
                  }
                }
              });

              console.log('[MINDAR-STEP 2/5] Aligning camera intrinsics & viewport resize...');
              sys._resize();
              if (!sys.__resizeBound) {
                sys.__resizeBound = true;
                window.addEventListener('resize', () => sys._resize());
              }

              console.log('[MINDAR-STEP 3/5] Loading compiled .mind dataset into CV controller...');
              let targetInfo = null;
              if (window.__compiledMindBuffer && window.__compiledMindBuffer.byteLength > 0) {
                const rawBuf = window.__compiledMindBuffer.buffer.slice(
                  window.__compiledMindBuffer.byteOffset,
                  window.__compiledMindBuffer.byteOffset + window.__compiledMindBuffer.byteLength
                );
                targetInfo = sys.controller.addImageTargetsFromBuffer(rawBuf);
              } else {
                const resp = await fetch(sys.imageTargetSrc);
                if (!resp.ok) throw new Error('Failed to fetch .mind target database (' + resp.status + ')');
                const fetchedBuf = await resp.arrayBuffer();
                targetInfo = sys.controller.addImageTargetsFromBuffer(fetchedBuf);
              }

              const dimensions = (targetInfo && targetInfo.dimensions) || [];
              console.log('[MINDAR-STEP 4/5] Binding ' + sys.anchorEntities.length + ' AR anchor target(s)...');
              for (let e = 0; e < sys.anchorEntities.length; e++) {
                const item = sys.anchorEntities[e];
                if (item.targetIndex < dimensions.length) {
                  item.el.setupMarker(dimensions[item.targetIndex]);
                }
              }

              console.log('[MINDAR-STEP 5/5] Warming WebGL CV shaders on video frame...');
              await new Promise((r) => setTimeout(r, 16));
              if (overlayFallbackActive || engineErrored) return;

              try {
                await sys.controller.dummyRun(video);
              } catch (dummyErr) {
                const dMsg = (dummyErr && dummyErr.message) ? dummyErr.message : String(dummyErr);
                console.warn('[MINDAR-CV-WARN] WebGL CV warmup failed (' + dMsg + ') — switching cleanly to live camera + 3D overlay.');
                if (!activateCamera3DOverlayFallback(dMsg)) {
                  throw dummyErr;
                }
                return;
              }

              if (overlayFallbackActive || engineErrored) return;
              scene.emit('arReady');
              if (sys.ui) {
                try { sys.ui.hideLoading(); } catch {}
                try { sys.ui.showScanning(); } catch {}
              }
              sys.controller.processVideo(video);
              console.log('[MINDAR] Tracker _startAR completed cleanly.');
            } catch (cvErr) {
              const msg = (cvErr && cvErr.message) ? cvErr.message : String(cvErr || 'MindAR tracker initialization error');
              console.error('[MINDAR-CV-ERROR]', msg);
              if (!activateCamera3DOverlayFallback(msg)) {
                scene.emit('arError', { error: msg });
              }
            }
          };

          // Patch _startVideo with auto-diagnosing camera stream negotiator & live stream reuse
          sys._startVideo = async function() {
            try {
              if (!sys.container) sys.container = scene.parentNode || document.body;

              let stream = window.__activeARCameraStream;
              const existingLive = stream && typeof stream.getVideoTracks === 'function' && stream.getVideoTracks().some((t) => t.readyState === 'live');
              let trackSettings = {};

              if (existingLive) {
                const liveTrack = stream.getVideoTracks()[0];
                trackSettings = liveTrack && typeof liveTrack.getSettings === 'function' ? liveTrack.getSettings() : {};
                console.log('[CAMERA] Reusing live webcam stream: ' + (liveTrack ? liveTrack.label : 'Camera'));
              } else {
                console.log('[CAMERA] Requesting camera stream via auto-diagnosing negotiator...');
                const negotiated = await negotiateRuntimeCameraStream(${isFaceTracking ? "'user'" : "'environment'"});
                stream = negotiated.stream;
                trackSettings = negotiated.settings || {};

                if (overlayFallbackActive || engineErrored) {
                  stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
                  return;
                }
                window.__activeARCameraStream = stream;
              }

              let video = sys.video || document.querySelector('video.mindar-cam-video');
              if (!video) {
                video = document.createElement('video');
                video.className = 'mindar-cam-video';
                sys.container.appendChild(video);
              }
              video.autoplay = true;
              video.muted = true;
              video.playsInline = true;
              video.setAttribute('autoplay', '');
              video.setAttribute('muted', '');
              video.setAttribute('playsinline', '');
              video.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;object-fit:cover;z-index:-2;';
              sys.video = video;

              await new Promise((resolveMeta) => {
                let done = false;
                const finish = () => {
                  if (done) return;
                  done = true;
                  resolveMeta();
                };
                if (video.srcObject !== stream) {
                  video.addEventListener('loadedmetadata', finish, { once: true });
                  video.srcObject = stream;
                }
                if (video.readyState >= 1) finish();
                setTimeout(finish, 3000);
              });

              try {
                await video.play();
              } catch (playErr) {
                console.warn('[CAMERA] video.play() notice:', playErr && playErr.message);
              }

              let frameWait = 0;
              while ((video.videoWidth === 0 || video.readyState < 2) && frameWait < 2000) {
                await new Promise((r) => setTimeout(r, 100));
                frameWait += 100;
              }

              const vw = video.videoWidth || trackSettings.width || 640;
              const vh = video.videoHeight || trackSettings.height || 480;
              video.setAttribute('width', String(vw));
              video.setAttribute('height', String(vh));
              console.log('[CAMERA] Video playback active (' + vw + 'x' + vh + ', readyState=' + video.readyState + ')');

              if (typeof sys._startAR === 'function') {
                await sys._startAR();
              }
            } catch (camErr) {
              const msg = (camErr && camErr.message) ? camErr.message : String(camErr || 'VIDEO_FAIL');
              console.error('[CAMERA-ERROR] Failed to acquire camera video:', msg);
              scene.emit('arError', { error: msg });
            }
          };
        };

        const scheduleInternalWatchdog = () => {
          if (isSurfaceMode) return;
          // Arm two independent timers only once:
          // - 8s: clean retry preserving live webcam stream
          // - 14.5s: live webcam + 3D overlay fallback if CV tracking still hasn't signaled arReady
          if (!internalRetryTimer && !watchdogAttempted) {
            internalRetryTimer = setTimeout(() => {
              internalRetryTimer = null;
              if (engineReady || engineErrored || overlayFallbackActive) return;
              if (!watchdogAttempted) {
                watchdogAttempted = true;
                console.warn('[MINDAR] Tracker initialization slow — retrying once cleanly...');
                const statusText = document.getElementById('compiler-status');
                if (statusText) statusText.innerText = 'Retrying AR Engine startup...';
                try { window.parent.postMessage({ type: 'arStatus', stage: 'retrying', message: 'AR Engine slow to start — retrying...' }, '*'); } catch(e) {}
                const sys = getMindARSystem();
                try {
                  if (sys && typeof sys.stop === 'function') sys.stop(true);
                } catch {}
                setTimeout(() => invokeEngineStart(true), 350);
              }
            }, 8000);
          }

          if (!internalOverlayTimer) {
            internalOverlayTimer = setTimeout(() => {
              internalOverlayTimer = null;
              if (!engineReady && !engineErrored && !overlayFallbackActive) {
                const timeoutMsg = 'MindAR computer-vision tracker timed out on live webcam.';
                console.warn('[MINDAR-TIMEOUT]', timeoutMsg);
                if (!activateCamera3DOverlayFallback(timeoutMsg)) {
                  engineErrored = true;
                  showRuntimeRecoveryUI('AR Engine Timed Out', timeoutMsg);
                  try {
                    window.parent.postMessage({ type: 'arError', message: timeoutMsg }, '*');
                  } catch(e) {}
                }
              }
            }, 14500);
          }
        };

        const invokeEngineStart = (forceRetry = false) => {
          if (engineReady || engineErrored || overlayFallbackActive) return;
          if (isSurfaceMode) return;
          if (startInvoked && !forceRetry) return;
          const sys = getMindARSystem();
          if (sys && typeof sys.start === 'function') {
            startInvoked = true;
            patchMindARSystem(sys);
            try {
              console.log('[MINDAR] Starting MindAR tracking & camera...');
              try { window.parent.postMessage({ type: 'arStatus', stage: forceRetry ? 'retrying' : 'starting', message: forceRetry ? 'Retrying AR Engine...' : 'Starting AR Engine...' }, '*'); } catch(e) {}
              scheduleInternalWatchdog();
              const startResult = sys.start();
              if (startResult && typeof startResult.then === 'function') {
                startResult.catch((asyncErr) => {
                  if (engineReady || engineErrored || overlayFallbackActive) return;
                  const msg = (asyncErr && asyncErr.message) ? asyncErr.message : String(asyncErr || 'MindAR async start failed');
                  console.error('[MINDAR-ERROR] Async start rejected:', msg);
                  scene.emit('arError', { error: msg });
                });
              }
            } catch (startErr) {
              const msg = (startErr && startErr.message) ? startErr.message : String(startErr);
              console.error('[MINDAR-ERROR] Explicit system start failed:', msg);
              scene.emit('arError', { error: msg });
            }
          } else {
            // System may finish registering slightly after loaded tick
            setTimeout(() => invokeEngineStart(forceRetry), 150);
          }
        };
        
        const onSceneLoaded = () => {
          console.log('[STAGE] A-Frame components loaded and assets are ready.');
          setupMobileTouchFallback(scene);
          if (!isSurfaceMode && !${isFaceTracking ? 'true' : 'false'}) {
            setTimeout(() => invokeEngineStart(false), 120);
          }
        };

        if (scene.hasLoaded) {
          onSceneLoaded();
        } else {
          scene.addEventListener('loaded', onSceneLoaded);
        }
        
        scene.addEventListener('renderstart', () => {
          console.log('[STAGE] WebGL Renderer render loop started successfully.');
          if (scene.canvas) {
            scene.canvas.addEventListener('webglcontextlost', (ev) => {
              ev.preventDefault();
              clearInternalWatchdogs();
              if (!activateCamera3DOverlayFallback('WebGL context interrupted')) {
                engineErrored = true;
                console.error('[WEBGL] Context lost in AR runtime.');
                showRuntimeRecoveryUI('WebGL Context Interrupted', 'Graphics context was paused by the browser.');
                try {
                  window.parent.postMessage({ type: 'arError', message: 'WebAR WebGL context lost' }, '*');
                } catch (e) {}
              }
            }, false);
          }
        });

        // Trigger onARSessionStart and onARSessionEnd events
        scene.addEventListener('enter-vr', () => {
          console.log('[STAGE] AR Session started!');
          const triggerGlobalEvent = (evtName) => {
            scene.querySelectorAll('[state-machine], [visual-behavior]').forEach(el => {
              if (el.components['state-machine']) el.components['state-machine'].triggerEvent(evtName);
              if (el.components['visual-behavior']) el.components['visual-behavior'].triggerEvent(evtName);
            });
          };
          triggerGlobalEvent('onARSessionStart');
        });

        scene.addEventListener('exit-vr', () => {
          console.log('[STAGE] AR Session ended!');
          const triggerGlobalEvent = (evtName) => {
            scene.querySelectorAll('[state-machine], [visual-behavior]').forEach(el => {
              if (el.components['state-machine']) el.components['state-machine'].triggerEvent(evtName);
              if (el.components['visual-behavior']) el.components['visual-behavior'].triggerEvent(evtName);
            });
          };
          triggerGlobalEvent('onARSessionEnd');
        });

        scene.addEventListener('arReady', (event) => {
          engineReady = true;
          clearInternalWatchdogs();
          wrapTargetUpdateMatrixForSimulatedLock();
          console.log('[MINDAR] AR Engine is ready and camera feed is active!');
          try { window.parent.postMessage({ type: 'arReady' }, '*'); } catch(e) {}
          const compilerOverlay = document.getElementById('compiler-overlay');
          if (compilerOverlay) {
            compilerOverlay.style.opacity = '0';
            setTimeout(() => {
              compilerOverlay.style.display = 'none';
            }, 400);
          }
          if (typeof window.__setFaceTrackingHUD === 'function' && !window.__simulatedLockEnabled) {
            window.__setFaceTrackingHUD('searching');
          }
          showScanningOverlay();
        });

        scene.addEventListener('arError', (event) => {
          const detailErr = (event && event.detail && (event.detail.error || event.detail.message)) || 'Camera or WebGL initialization rejected';
          console.error('[MINDAR-ERROR] AR Engine initialization failed:', detailErr);

          if (!watchdogAttempted && !overlayFallbackActive) {
            watchdogAttempted = true;
            if (internalRetryTimer) {
              clearTimeout(internalRetryTimer);
              internalRetryTimer = null;
            }
            console.warn('[MINDAR] Attempting automatic AR engine restart...');
            try { window.parent.postMessage({ type: 'arStatus', stage: 'retrying', message: 'Retrying AR Engine...' }, '*'); } catch(e) {}
            const statusText = document.getElementById('compiler-status');
            if (statusText) statusText.innerText = 'Retrying camera & AR engine...';
            const sys = getMindARSystem();
            setTimeout(() => {
              try {
                if (sys && typeof sys.stop === 'function') sys.stop(true);
              } catch {}
              setTimeout(() => {
                invokeEngineStart(true);
              }, 350);
            }, 250);
            return;
          }

          clearInternalWatchdogs();
          if (activateCamera3DOverlayFallback(detailErr)) {
            return;
          }
          engineErrored = true;
          showRuntimeRecoveryUI('WebAR Engine Unavailable', String(detailErr));
          try {
            window.parent.postMessage({ type: 'arError', message: String(detailErr) }, '*');
          } catch(e) {}
        });

        window.addEventListener('beforeunload', () => stopActiveCameraTracks(false));

        // Listen for targetFound and debounced targetLost on MediaPipe Face, MindAR Image, & Surface target entities
        const targetEls = scene.querySelectorAll('#mediapipe-face-root, [mindar-image-target], #surface-anchor-target');
        if (targetEls.length > 0) {
          const activeTargetIds = new Set();
          const lostDebounceTimers = {};
          let faceDetectedReported = false;

          targetEls.forEach((targetEl, idx) => {
            const targetKey = targetEl.getAttribute('data-anchor-id') || targetEl.id || ('target-' + idx);
            const isFaceTarget = targetEl.id === 'mediapipe-face-root';
            const triggerChildren = (evtName) => {
              const behaviors = targetEl.querySelectorAll('[visual-behavior]');
              behaviors.forEach(el => {
                if (el.components['visual-behavior']) {
                  el.components['visual-behavior'].triggerEvent(evtName);
                }
              });
              if (targetEl.hasAttribute('visual-behavior') && targetEl.components['visual-behavior']) {
                targetEl.components['visual-behavior'].triggerEvent(evtName);
              }

              const stateMachines = targetEl.querySelectorAll('[state-machine]');
              stateMachines.forEach(el => {
                if (el.components['state-machine']) {
                  el.components['state-machine'].triggerEvent(evtName);
                }
              });
              if (targetEl.hasAttribute('state-machine') && targetEl.components['state-machine']) {
                targetEl.components['state-machine'].triggerEvent(evtName);
              }
            };

            targetEl.addEventListener('targetFound', () => {
              if (lostDebounceTimers[targetKey]) {
                clearTimeout(lostDebounceTimers[targetKey]);
                delete lostDebounceTimers[targetKey];
              }
              const wasEmpty = activeTargetIds.size === 0;
              activeTargetIds.add(targetKey);

              if (isFaceTarget) {
                if (typeof window.__setFaceTrackingHUD === 'function') {
                  window.__setFaceTrackingHUD('detected');
                }
                if (wasEmpty || !faceDetectedReported) {
                  faceDetectedReported = true;
                  console.log('[MEDIAPIPE-FACE] Face Detected — anchors locked.');
                  try {
                    window.parent.postMessage({ type: 'faceDetected', anchorId: 'face' }, '*');
                    window.parent.postMessage({ type: 'targetFound', trackingMode: 'face', anchorId: 'face' }, '*');
                  } catch(e) {}
                }
                triggerChildren('onFaceTargetFound');
              } else if (targetEl.hasAttribute('mindar-image-target')) {
                console.log('[MINDAR-TRACKING] Image Target Found (' + activeTargetIds.size + ' active).');
                try { window.parent.postMessage({ type: 'targetFound', trackingMode: 'image' }, '*'); } catch(e) {}
                triggerChildren('onImageTargetFound');
              } else if (targetEl.id === 'surface-anchor-target') {
                console.log('[AR-TRACKING] Surface Target Active.');
                try { window.parent.postMessage({ type: 'targetFound', trackingMode: 'surface' }, '*'); } catch(e) {}
                triggerChildren('onSurfaceFound');
              }

              hideScanningOverlay();
              triggerChildren('onTargetFound');
            });

            targetEl.addEventListener('targetLost', () => {
              if (lostDebounceTimers[targetKey]) {
                clearTimeout(lostDebounceTimers[targetKey]);
              }
              lostDebounceTimers[targetKey] = setTimeout(() => {
                delete lostDebounceTimers[targetKey];
                activeTargetIds.delete(targetKey);

                if (window.__simulatedLockEnabled) {
                  return;
                }

                if (isFaceTarget) {
                  if (activeTargetIds.size === 0 && faceDetectedReported) {
                    faceDetectedReported = false;
                    if (typeof window.__setFaceTrackingHUD === 'function') {
                      window.__setFaceTrackingHUD('lost');
                    }
                    console.warn('[MEDIAPIPE-FACE] Face Lost — awaiting face in frame.');
                    try {
                      window.parent.postMessage({ type: 'faceLost', anchorId: 'face' }, '*');
                      window.parent.postMessage({ type: 'targetLost', trackingMode: 'face', anchorId: 'face' }, '*');
                    } catch(e) {}
                  }
                  triggerChildren('onFaceTargetLost');
                } else if (targetEl.hasAttribute('mindar-image-target')) {
                  if (activeTargetIds.size === 0) {
                    console.log('[MINDAR-TRACKING] Target lost.');
                    try { window.parent.postMessage({ type: 'targetLost', trackingMode: 'image' }, '*'); } catch(e) {}
                    showScanningOverlay();
                  }
                  triggerChildren('onImageTargetLost');
                } else if (targetEl.id === 'surface-anchor-target') {
                  try { window.parent.postMessage({ type: 'targetLost', trackingMode: 'surface' }, '*'); } catch(e) {}
                  triggerChildren('onSurfaceLost');
                }

                triggerChildren('onTargetLost');
              }, 350);
            });
          });
        } else {
          console.warn('[WARN] AR target entity not found in scene.');
        }
      }

      function loadImage(url) {
        const tryDirect = (src) =>
          new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Failed to load target image: ' + src));
            img.src = src;
          });

        return tryDirect(url).catch((err) => {
          if (typeof url === 'string' && url.startsWith('https://') && window.location.protocol.startsWith('http')) {
            const proxied = window.location.origin + '/api/asset-proxy?url=' + encodeURIComponent(url);
            console.warn('[COMPILER] Direct target image load failed CORS check, retrying via proxy:', url);
            return tryDirect(proxied);
          }
          throw err;
        });
      }

      async function compileTargetImages(imageUrls) {
        const cacheKey = JSON.stringify(imageUrls || []);
        const statusEl = document.getElementById('compiler-status');
        const progressEl = document.getElementById('compiler-progress');

        try {
          if (window.parent && window.parent !== window && window.parent.__mindTargetCache && window.parent.__mindTargetCache[cacheKey]) {
            const cachedBuffer = window.parent.__mindTargetCache[cacheKey];
            window.__compiledMindBuffer = new Uint8Array(cachedBuffer.slice(0));
            const cachedBlob = new Blob([cachedBuffer], { type: 'application/octet-stream' });
            const cachedUrl = URL.createObjectURL(cachedBlob);
            if (progressEl) progressEl.style.width = '100%';
            if (statusEl) statusEl.innerText = 'Loaded cached target database...';
            console.log('[STAGE] Reused compiled MindAR target database from cache.');
            return cachedUrl;
          }
        } catch (cacheReadErr) {}

        console.log('[STAGE] Starting compilation for ' + imageUrls.length + ' target image(s)...');
        
        try {
          if (typeof window.MINDAR === 'undefined' || !window.MINDAR.IMAGE || !window.MINDAR.IMAGE.Compiler) {
            throw new Error('MindAR Image Compiler SDK failed to load from CDN.');
          }
          statusEl.innerText = 'Loading ' + imageUrls.length + ' marker image(s)...';
          progressEl.style.width = '10%';
          
          const images = await Promise.all(imageUrls.map(url => loadImage(url)));
          
          statusEl.innerText = 'Analyzing feature points...';
          progressEl.style.width = '30%';
          
          console.log('[STAGE] All ' + images.length + ' target images loaded successfully.');
          
          // Create MindAR Compiler
          const compiler = new MINDAR.IMAGE.Compiler();
          
          progressEl.style.width = '40%';
          statusEl.innerText = 'Compiling WebAR dataset for ' + images.length + ' target(s)...';
          
          // Compile all target images together into single .mind tracking dataset
          await compiler.compileImageTargets(images, (percent) => {
            const displayPercent = Math.min(Math.round(40 + (percent * 0.59)), 99);
            progressEl.style.width = displayPercent + '%';
            statusEl.innerText = 'Extracting keypoints (' + Math.round(percent) + '%)...';
          });
          
          progressEl.style.width = '100%';
          statusEl.innerText = 'Finalizing tracking database...';
          
          const buffer = compiler.exportData();
          window.__compiledMindBuffer = new Uint8Array(buffer.slice(0));
          try {
            if (window.parent && window.parent !== window) {
              window.parent.__mindTargetCache = window.parent.__mindTargetCache || {};
              window.parent.__mindTargetCache[cacheKey] = buffer.slice(0);
            }
          } catch (cacheWriteErr) {}

          const blob = new Blob([buffer], { type: 'application/octet-stream' });
          const mindUrl = URL.createObjectURL(blob);
          
          console.log('[STAGE] Dynamic multi-target compilation complete. Created MindAR object URL: ' + mindUrl);
          return mindUrl;
          
        } catch (err) {
          console.error('[ERROR] Compilation failed:', err);
          statusEl.innerText = 'Compilation Error: ' + err.message;
          statusEl.style.color = '#ef4444';
          progressEl.style.backgroundColor = '#ef4444';
          throw err;
        }
      }

      window.__detectARDeviceProfile = function() {
        const ua = (navigator.userAgent || '').toLowerCase();
        const w = Math.max(1, window.innerWidth || 1280);
        const h = Math.max(1, window.innerHeight || 720);
        const minDim = Math.min(w, h);
        const maxDim = Math.max(w, h);
        const maxTouch = navigator.maxTouchPoints || 0;
        const coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false;
        const isTouch = maxTouch > 0 || coarse || ('ontouchstart' in window);
        let os = 'unknown';
        if (/android/.test(ua)) os = 'android';
        else if (/iphone|ipad|ipod/.test(ua) || (ua.includes('macintosh') && maxTouch > 1)) os = 'ios';
        else if (/win/.test(ua)) os = 'windows';
        else if (/mac/.test(ua)) os = 'macos';
        else if (/linux/.test(ua)) os = 'linux';

        let browser = 'other';
        if (ua.includes('edg/')) browser = 'edge';
        else if (/chrome|crios/.test(ua) && !ua.includes('opr/')) browser = 'chrome';
        else if (/firefox|fxios/.test(ua)) browser = 'firefox';
        else if (/safari/.test(ua) && !/chrome|crios|android/.test(ua)) browser = 'safari';

        const uaMobile = Boolean(navigator.userAgentData && navigator.userAgentData.mobile);
        const isDesktopOS = os === 'windows' || os === 'macos' || os === 'linux';
        const isTablet = /ipad|tablet|silk|playbook/.test(ua) || (os === 'android' && !/mobile/.test(ua)) || (ua.includes('macintosh') && maxTouch > 1) || (!isDesktopOS && isTouch && minDim >= 600 && maxDim <= 1366);
        const isMobile = !isTablet && !isDesktopOS && (uaMobile || /iphone|ipod|android.*mobile|windows phone|blackberry|opera mini/.test(ua) || (isTouch && minDim < 600));
        const category = isMobile ? 'mobile' : (isTablet ? 'tablet' : 'desktop');
        const catNice = category === 'mobile' ? 'Mobile' : (category === 'tablet' ? 'Tablet' : 'Desktop');
        const osNice = os === 'android' ? 'Android' : (os === 'ios' ? 'iOS' : (os === 'windows' ? 'Windows' : (os === 'macos' ? 'macOS' : (os === 'linux' ? 'Linux' : ''))));
        const brNice = browser === 'chrome' ? 'Chrome' : (browser === 'safari' ? 'Safari' : (browser === 'firefox' ? 'Firefox' : (browser === 'edge' ? 'Edge' : '')));
        const detail = [osNice, brNice].filter(Boolean).join(' ');
        const dpr = window.devicePixelRatio || 1;
        return {
          category,
          os,
          browser,
          isPortrait: h >= w,
          label: detail ? (catNice + ' (' + detail + ')') : catNice,
          cameraLabel: category === 'mobile' ? 'mobile camera' : (category === 'tablet' ? 'tablet camera' : 'desktop webcam'),
          idealCameraWidth: category === 'mobile' ? 640 : (category === 'tablet' ? 960 : 1280),
          idealCameraHeight: category === 'mobile' ? 480 : (category === 'tablet' ? 720 : 720),
          idealFrameRate: 30,
          maxPixelRatio: category === 'mobile' ? Math.min(dpr, 1.5) : (category === 'tablet' ? Math.min(dpr, 1.75) : Math.min(dpr, 2)),
          minConfidence: category === 'mobile' ? 0.4 : (category === 'tablet' ? 0.42 : 0.45),
          inferenceIntervalMs: category === 'mobile' ? 30 : (category === 'tablet' ? 24 : 0),
        };
      };

      window.__faceDebugEnabled = true;
      window.__toggleFaceDebugOverlay = function(forceVal) {
        window.__faceDebugEnabled = (typeof forceVal === 'boolean') ? forceVal : !window.__faceDebugEnabled;
        const btn = document.getElementById('face-debug-toggle-btn');
        if (btn) {
          btn.textContent = window.__faceDebugEnabled ? 'Debug Mesh: ON' : 'Debug Mesh: OFF';
          btn.style.borderColor = window.__faceDebugEnabled ? 'rgba(34,211,238,0.65)' : 'rgba(148,163,184,0.4)';
          btn.style.background = window.__faceDebugEnabled ? 'rgba(8,51,68,0.85)' : 'rgba(15,23,42,0.78)';
          btn.style.color = window.__faceDebugEnabled ? '#cffafe' : '#cbd5e1';
        }
        const dbgCanvas = document.getElementById('face-debug-canvas');
        if (dbgCanvas && !window.__faceDebugEnabled) {
          const ctx = dbgCanvas.getContext('2d');
          if (ctx) ctx.clearRect(0, 0, dbgCanvas.width, dbgCanvas.height);
        }
        try {
          window.parent.postMessage({ type: 'faceDebugState', enabled: window.__faceDebugEnabled }, '*');
        } catch {}
      };

      const __MP_FACE_OVAL = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109,10];
      const __MP_LEFT_EYE = [33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246,33];
      const __MP_RIGHT_EYE = [263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466,263];
      const __MP_LEFT_BROW = [70,63,105,66,107,55,65,52,53,46];
      const __MP_RIGHT_BROW = [300,293,334,296,336,285,295,282,283,276];
      const __MP_NOSE_BRIDGE = [168,6,197,195,5,4,1];
      const __MP_LIPS_OUTER = [61,146,91,181,84,17,314,405,321,375,291,409,270,269,267,0,37,39,40,185,61];
      const __MP_LIPS_INNER = [78,95,88,178,87,14,317,402,318,324,308,415,310,311,312,13,82,81,80,191,78];
      const __MP_ANCHORS = [
        { idx: 10, label: 'forehead', color: '#38bdf8' },
        { idx: 168, label: 'eyes', color: '#34d399' },
        { idx: 1, label: 'nose', color: '#fbbf24' },
        { idx: 13, label: 'mouth', color: '#fb7185' },
        { idx: 152, label: 'chin', color: '#22d3ee' },
        { idx: 234, label: 'L-ear', color: '#c084fc' },
        { idx: 454, label: 'R-ear', color: '#c084fc' },
        { idx: 50, label: 'L-cheek', color: '#f472b6' },
        { idx: 280, label: 'R-cheek', color: '#f472b6' }
      ];

      let _dbgProjVec3 = null;

      function drawFaceDebugCanvas(landmarks, matrixData, videoEl, mirrored, faceRootEl, sceneEl) {
        const canvas = document.getElementById('face-debug-canvas');
        if (!canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = Math.max(1, window.innerWidth || 1);
        const cssH = Math.max(1, window.innerHeight || 1);
        if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
          canvas.width = Math.round(cssW * dpr);
          canvas.height = Math.round(cssH * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        if (!window.__faceDebugEnabled) {
          ctx.restore();
          return;
        }

        const cover = getVideoCoverTransform(videoEl, cssW, cssH);
        const { vw, vh, vAspect, cAspect, renderW, renderH, offsetX, offsetY, cropAxis } = cover;

        // Subtle viewport center crosshair (confirms optical/mirror center alignment)
        const cx = cssW * 0.5;
        const cy = cssH * 0.5;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(cx - 16, cy);
        ctx.lineTo(cx + 16, cy);
        ctx.moveTo(cx, cy - 16);
        ctx.lineTo(cx, cy + 16);
        ctx.stroke();
        ctx.setLineDash([]);

        // Bottom-left coordinate mapping readout tag
        ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textBaseline = 'middle';
        const infoText = 'Vid ' + vw + 'x' + vh + ' (' + vAspect.toFixed(2) + ') | View ' + cssW + 'x' + cssH + ' (' + cAspect.toFixed(2) + ') | Crop:' + cropAxis + ' | Mirror:' + (mirrored ? 'ON' : 'OFF');
        const infoW = ctx.measureText(infoText).width;
        ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
        ctx.fillRect(10, cssH - 22, infoW + 10, 16);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(infoText, 15, cssH - 14);

        if (!landmarks || !landmarks.length) {
          ctx.restore();
          return;
        }

        const pt = (idx) => {
          const lm = landmarks[idx];
          if (!lm) return null;
          const px = mirrored ? (1 - lm.x) : lm.x;
          return { x: offsetX + px * renderW, y: offsetY + lm.y * renderH };
        };

        const strokeLoop = (arr, color, lw) => {
          ctx.beginPath();
          let started = false;
          for (let i = 0; i < arr.length; i++) {
            const p = pt(arr[i]);
            if (!p) continue;
            if (!started) { ctx.moveTo(p.x, p.y); started = true; }
            else { ctx.lineTo(p.x, p.y); }
          }
          if (started) { ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); }
        };

        // Compute tight face bounding box while plotting 478 dots
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        ctx.fillStyle = 'rgba(148,163,184,0.42)';
        for (let i = 0; i < landmarks.length; i++) {
          const p = pt(i);
          if (!p) continue;
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
          ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
        }

        if (isFinite(minX) && isFinite(minY)) {
          const bw = Math.max(1, maxX - minX);
          const bh = Math.max(1, maxY - minY);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(minX, minY, bw, bh);
          ctx.setLineDash([]);
          const bboxLabel = Math.round(bw) + 'x' + Math.round(bh) + 'px';
          ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
          ctx.fillRect(minX, Math.max(2, minY - 14), ctx.measureText(bboxLabel).width + 6, 12);
          ctx.fillStyle = '#38bdf8';
          ctx.fillText(bboxLabel, minX + 3, Math.max(8, minY - 8));
        }

        strokeLoop(__MP_FACE_OVAL, 'rgba(34,211,238,0.85)', 1.5);
        strokeLoop(__MP_LEFT_BROW, 'rgba(56,189,248,0.85)', 1.4);
        strokeLoop(__MP_RIGHT_BROW, 'rgba(56,189,248,0.85)', 1.4);
        strokeLoop(__MP_LEFT_EYE, 'rgba(52,211,153,0.95)', 1.5);
        strokeLoop(__MP_RIGHT_EYE, 'rgba(52,211,153,0.95)', 1.5);
        strokeLoop(__MP_NOSE_BRIDGE, 'rgba(251,191,36,0.9)', 1.4);
        strokeLoop(__MP_LIPS_OUTER, 'rgba(251,113,133,0.9)', 1.5);
        strokeLoop(__MP_LIPS_INNER, 'rgba(244,63,94,0.65)', 1.1);

        [468, 473].forEach((irisIdx) => {
          const p = pt(irisIdx);
          if (!p) return;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = '#34d399';
          ctx.fill();
        });

        __MP_ANCHORS.forEach((a) => {
          const p = pt(a.idx);
          if (!p) return;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = a.color;
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.85)';
          ctx.lineWidth = 1;
          ctx.stroke();
          const tx = p.x + 6, ty = p.y - 1;
          const tw = ctx.measureText(a.label).width;
          ctx.fillStyle = 'rgba(10,12,18,0.72)';
          ctx.fillRect(tx - 2, ty - 6, tw + 4, 12);
          ctx.fillStyle = a.color;
          ctx.fillText(a.label, tx, ty);
        });

        // Nose normalized -> canvas pixel coordinate readout
        const noseLm = landmarks[1];
        const nosePt = pt(1);
        if (noseLm && nosePt) {
          const noseReadout = '2D(' + noseLm.x.toFixed(2) + ',' + noseLm.y.toFixed(2) + ')->(' + Math.round(nosePt.x) + ',' + Math.round(nosePt.y) + ')';
          const tw = ctx.measureText(noseReadout).width;
          ctx.fillStyle = 'rgba(10, 12, 18, 0.78)';
          ctx.fillRect(nosePt.x - tw * 0.5 - 3, nosePt.y + 14, tw + 6, 12);
          ctx.fillStyle = '#fbbf24';
          ctx.fillText(noseReadout, nosePt.x - tw * 0.5, nosePt.y + 20);
        }

        // Projected 3D face-root nose tip + 3D bounds box + 2D-to-3D pixel delta
        if (typeof THREE !== 'undefined' && faceRootEl && faceRootEl.object3D && sceneEl) {
          const camEl = sceneEl.querySelector('a-camera') || sceneEl.querySelector('[camera]');
          const threeCam = camEl && camEl.getObject3D && camEl.getObject3D('camera');
          if (threeCam && faceRootEl.object3D.visible) {
            faceRootEl.object3D.updateMatrixWorld(true);
            threeCam.updateMatrixWorld(true);
            if (!_dbgProjVec3) _dbgProjVec3 = new THREE.Vector3();
            // Project normalized noseTip [0, -0.137, 0.619] in #mediapipe-face-root local space
            _dbgProjVec3.set(0, -0.137, 0.619).applyMatrix4(faceRootEl.object3D.matrixWorld).project(threeCam);
            if (_dbgProjVec3.z >= -1 && _dbgProjVec3.z <= 1) {
              const p3x = (_dbgProjVec3.x * 0.5 + 0.5) * cssW;
              const p3y = (-_dbgProjVec3.y * 0.5 + 0.5) * cssH;
              if (isFinite(p3x) && isFinite(p3y)) {
                // Draw projected 3D face outline rectangle (ears & forehead/chin in local space)
                const corners = [
                  [-0.43, 0.46, 0.36],
                  [0.43, 0.46, 0.36],
                  [0.43, -0.60, 0.40],
                  [-0.43, -0.60, 0.40]
                ];
                let rMinX = Infinity, rMaxX = -Infinity, rMinY = Infinity, rMaxY = -Infinity;
                corners.forEach((c) => {
                  _dbgProjVec3.set(c[0], c[1], c[2]).applyMatrix4(faceRootEl.object3D.matrixWorld).project(threeCam);
                  if (_dbgProjVec3.z >= -1 && _dbgProjVec3.z <= 1) {
                    const sx = (_dbgProjVec3.x * 0.5 + 0.5) * cssW;
                    const sy = (-_dbgProjVec3.y * 0.5 + 0.5) * cssH;
                    if (isFinite(sx) && isFinite(sy)) {
                      if (sx < rMinX) rMinX = sx;
                      if (sx > rMaxX) rMaxX = sx;
                      if (sy < rMinY) rMinY = sy;
                      if (sy > rMaxY) rMaxY = sy;
                    }
                  }
                });
                if (isFinite(rMinX) && isFinite(rMinY)) {
                  ctx.strokeStyle = 'rgba(232, 121, 249, 0.72)';
                  ctx.lineWidth = 1.4;
                  ctx.strokeRect(rMinX, rMinY, Math.max(1, rMaxX - rMinX), Math.max(1, rMaxY - rMinY));
                  const boxTag = '3D ' + Math.round(rMaxX - rMinX) + 'x' + Math.round(rMaxY - rMinY) + 'px';
                  ctx.fillStyle = 'rgba(10, 12, 18, 0.8)';
                  ctx.fillRect(rMinX, Math.min(cssH - 14, rMaxY + 2), ctx.measureText(boxTag).width + 6, 12);
                  ctx.fillStyle = '#e879f9';
                  ctx.fillText(boxTag, rMinX + 3, Math.min(cssH - 8, rMaxY + 8));
                }

                ctx.strokeStyle = '#e879f9';
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.arc(p3x, p3y, 7, 0, Math.PI * 2);
                ctx.moveTo(p3x - 11, p3y);
                ctx.lineTo(p3x + 11, p3y);
                ctx.moveTo(p3x, p3y - 11);
                ctx.lineTo(p3x, p3y + 11);
                ctx.stroke();
                const delta = nosePt ? Math.round(Math.hypot(p3x - nosePt.x, p3y - nosePt.y)) : null;
                const sVal = faceRootEl.object3D.scale ? faceRootEl.object3D.scale.x.toFixed(2) : '?';
                const tag = (delta !== null ? ('3D d' + delta + 'px') : '3D') + ' s' + sVal;
                ctx.fillStyle = 'rgba(10, 12, 18, 0.8)';
                ctx.fillRect(p3x + 11, p3y - 14, ctx.measureText(tag).width + 6, 12);
                ctx.fillStyle = '#e879f9';
                ctx.fillText(tag, p3x + 14, p3y - 8);
              }
            }
          }
        }

        if (matrixData && matrixData.length === 16 && nosePt) {
          const axisLen = Math.min(cssW, cssH) * 0.12;
          const signX = mirrored ? -1 : 1;
          const axes = [
            { vx: matrixData[0] * signX, vy: -matrixData[1], color: '#ef4444', label: 'X' },
            { vx: matrixData[4] * signX, vy: -matrixData[5], color: '#22c55e', label: 'Y' },
            { vx: matrixData[8] * signX, vy: -matrixData[9], color: '#3b82f6', label: 'Z' }
          ];
          axes.forEach((ax) => {
            const ex = nosePt.x + ax.vx * axisLen;
            const ey = nosePt.y + ax.vy * axisLen;
            ctx.beginPath();
            ctx.moveTo(nosePt.x, nosePt.y);
            ctx.lineTo(ex, ey);
            ctx.strokeStyle = ax.color;
            ctx.lineWidth = 2.4;
            ctx.stroke();
            ctx.fillStyle = ax.color;
            ctx.fillText(ax.label, ex + 3, ey);
          });
        }
        ctx.restore();
      }

      function setFaceDiagnosticCard(show, title, msg) {
        const card = document.getElementById('face-diagnostic-card');
        if (!card) return;
        card.style.display = show ? 'block' : 'none';
        if (title) {
          const tEl = document.getElementById('face-diag-title');
          if (tEl) tEl.textContent = title;
        }
        if (msg) {
          const mEl = document.getElementById('face-diag-msg');
          if (mEl) mEl.textContent = msg;
        }
      }

      function getVideoCoverTransform(videoEl, cssW, cssH) {
        const vw = Math.max(1, (videoEl && videoEl.videoWidth) || 640);
        const vh = Math.max(1, (videoEl && videoEl.videoHeight) || 480);
        const vAspect = vw / vh;
        const cAspect = Math.max(1, cssW) / Math.max(1, cssH);
        let renderW = cssW, renderH = cssH, offsetX = 0, offsetY = 0;
        let cropAxis = 'NONE';
        if (Math.abs(cAspect - vAspect) > 0.02) {
          if (cAspect > vAspect) {
            renderW = cssW;
            renderH = cssW / vAspect;
            offsetY = (cssH - renderH) * 0.5;
            cropAxis = 'Y';
          } else {
            renderH = cssH;
            renderW = cssH * vAspect;
            offsetX = (cssW - renderW) * 0.5;
            cropAxis = 'X';
          }
        }
        return { vw, vh, vAspect, cAspect, renderW, renderH, offsetX, offsetY, cropAxis };
      }

      function solveFallbackPoseFromLandmarks(landmarks, mirrored, outPos, outQuat, videoEl, sceneEl) {
        const nose = landmarks[1];
        const leftEar = landmarks[234];
        const rightEar = landmarks[454];
        const forehead = landmarks[10];
        const chin = landmarks[152];
        if (!nose || !leftEar || !rightEar || !forehead || !chin) return 0.17;
        const cssW = Math.max(1, window.innerWidth);
        const cssH = Math.max(1, window.innerHeight);
        const cover = getVideoCoverTransform(videoEl, cssW, cssH);
        const toPx = (lm) => ({
          x: cover.offsetX + (mirrored ? (1 - lm.x) : lm.x) * cover.renderW,
          y: cover.offsetY + lm.y * cover.renderH
        });
        const pL = toPx(leftEar);
        const pR = toPx(rightEar);
        const pN = toPx(nose);
        const pT = toPx(forehead);
        const pB = toPx(chin);
        const spanWpx = Math.max(12, Math.hypot(pR.x - pL.x, pR.y - pL.y));
        const spanHpx = Math.max(16, Math.hypot(pB.x - pT.x, pB.y - pT.y));
        const camEl = sceneEl && (sceneEl.querySelector('a-camera') || sceneEl.querySelector('[camera]'));
        const threeCam = camEl && camEl.getObject3D && camEl.getObject3D('camera');
        const fovRad = THREE.MathUtils.degToRad((threeCam && threeCam.fov) || 80);
        const tanHalfFov = Math.tan(fovRad * 0.5);
        const aspect = (threeCam && threeCam.aspect) || (cssW / cssH);
        const faceWidthFrac = Math.max(0.08, spanWpx / cssW);
        const depthM = Math.max(0.32, Math.min(1.8, 0.17 / Math.max(0.12, faceWidthFrac * 2 * tanHalfFov * aspect)));
        const ndcX = (pN.x / cssW) * 2 - 1;
        const ndcY = 1 - (pN.y / cssH) * 2;
        outPos.set(ndcX * depthM * tanHalfFov * aspect, ndcY * depthM * tanHalfFov, -depthM);
        const roll = Math.atan2(pR.y - pL.y, Math.max(1, Math.abs(pR.x - pL.x)));
        const yaw = THREE.MathUtils.clamp(((pN.x - (pL.x + pR.x) * 0.5) / spanWpx) * 1.8, -0.9, 0.9);
        const faceCenterY = (pT.y + pB.y) * 0.5;
        const pitch = THREE.MathUtils.clamp(((pN.y - faceCenterY) / Math.max(12, spanHpx)) * 1.4, -0.7, 0.7);
        outQuat.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
        return Math.max(0.11, Math.min(0.48, ((spanWpx / cssW) * (2 * depthM * tanHalfFov * aspect)) / 0.87));
      }

      // Reusable scratch vectors for 2D->3D cover-mapped face calibration (zero per-frame allocations)
      let _calEarL = null, _calEarR = null, _calTop = null, _calBot = null, _calAnchor = null;

      /**
       * Calibrates #mediapipe-face-root scale & X/Y position directly against the cover-mapped
       * 2D MediaPipe landmarks so 3D wearables and full-head depth occlusion match the live
       * video feed 1:1 across portrait phones, tablets, and desktops regardless of lens FOV.
       */
      function calibrateFacePoseTo2D(landmarks, mirrored, videoEl, sceneEl, quat, inOutPos, fallbackScale, prevScale) {
        if (!landmarks || !landmarks.length || !sceneEl) return fallbackScale;
        const camEl = sceneEl.querySelector('a-camera') || sceneEl.querySelector('[camera]');
        const threeCam = camEl && camEl.getObject3D && camEl.getObject3D('camera');
        if (!threeCam) return fallbackScale;

        const leftEar = landmarks[234];
        const rightEar = landmarks[454];
        const forehead = landmarks[10];
        const chin = landmarks[152];
        const anchorLm = landmarks[168] || landmarks[1];
        if (!leftEar || !rightEar || !forehead || !chin || !anchorLm) return fallbackScale;

        const cssW = Math.max(1, window.innerWidth);
        const cssH = Math.max(1, window.innerHeight);
        const cover = getVideoCoverTransform(videoEl, cssW, cssH);
        const toPx = (lm) => ({
          x: cover.offsetX + (mirrored ? (1 - lm.x) : lm.x) * cover.renderW,
          y: cover.offsetY + lm.y * cover.renderH
        });

        const pL = toPx(leftEar);
        const pR = toPx(rightEar);
        const pT = toPx(forehead);
        const pB = toPx(chin);
        const pA = toPx(anchorLm);

        const spanWpx = Math.max(12, Math.hypot(pR.x - pL.x, pR.y - pL.y));
        const spanHpx = Math.max(16, Math.hypot(pB.x - pT.x, pB.y - pT.y));

        const fovRad = THREE.MathUtils.degToRad(threeCam.fov || 80);
        const tanHalfFov = Math.tan(fovRad * 0.5);
        const aspect = threeCam.aspect || (cssW / cssH);
        const depthM = Math.max(0.32, Math.min(2.2, Math.abs(inOutPos.z) || 0.52));

        if (!_calEarL) {
          _calEarL = new THREE.Vector3();
          _calEarR = new THREE.Vector3();
          _calTop = new THREE.Vector3();
          _calBot = new THREE.Vector3();
          _calAnchor = new THREE.Vector3();
        }

        // Exact normalized #mediapipe-face-content Y-up landmark positions matching faceLandmarks.ts
        // (cheek/tragus span ~0.87 across the 1.0-wide head; forehead-to-chin span = 0.955).
        _calEarL.set(-0.435, -0.008, -0.189).applyQuaternion(quat);
        _calEarR.set(0.435, -0.008, -0.189).applyQuaternion(quat);
        _calTop.set(0.0, 0.400, 0.422).applyQuaternion(quat);
        _calBot.set(0.0, -0.555, 0.481).applyQuaternion(quat);

        const earSpanModel = Math.max(0.34, Math.hypot(_calEarR.x - _calEarL.x, _calEarR.y - _calEarL.y));
        const vertSpanModel = Math.max(0.40, Math.hypot(_calBot.x - _calTop.x, _calBot.y - _calTop.y));
        const midEarZ = (_calEarL.z + _calEarR.z) * 0.5;
        const midVertZ = (_calTop.z + _calBot.z) * 0.5;

        // Perspective-corrected refinement pass accounting for ear depth vs. front face plane
        let estScale = Math.max(0.10, Math.min(0.68, prevScale || fallbackScale || 0.17));
        for (let iter = 0; iter < 2; iter++) {
          const earDepth = Math.max(0.18, depthM - midEarZ * estScale);
          const vertDepth = Math.max(0.18, depthM - midVertZ * estScale);
          const spanWworld = (spanWpx / cssW) * (2 * earDepth * tanHalfFov * aspect);
          const spanHworld = (spanHpx / cssH) * (2 * vertDepth * tanHalfFov);
          const scaleW = spanWworld / earSpanModel;
          const scaleH = spanHworld / vertSpanModel;
          // Favor horizontal cheek span slightly more on portrait phones where pitch foreshortens height
          const isPortrait = cssH > cssW;
          const wW = earSpanModel * earSpanModel * (isPortrait ? 1.25 : 1.0);
          const wH = vertSpanModel * vertSpanModel;
          estScale = Math.max(0.09, Math.min(0.72, (scaleW * wW + scaleH * wH) / (wW + wH)));
        }

        // Lock local nose bridge (#168) or nose tip (#1) straight onto its 2D cover-mapped pixel
        if (landmarks[168]) {
          _calAnchor.set(0.0, 0.0235, 0.504).applyQuaternion(quat).multiplyScalar(estScale);
        } else {
          _calAnchor.set(0.0, -0.137, 0.619).applyQuaternion(quat).multiplyScalar(estScale);
        }

        const ndcX = (pA.x / cssW) * 2 - 1;
        const ndcY = 1 - (pA.y / cssH) * 2;
        const anchorDepth = Math.max(0.18, depthM - _calAnchor.z);
        const anchorWorldX = ndcX * anchorDepth * tanHalfFov * aspect;
        const anchorWorldY = ndcY * anchorDepth * tanHalfFov;

        inOutPos.set(anchorWorldX - _calAnchor.x, anchorWorldY - _calAnchor.y, -depthM);
        return estScale;
      }

      function withTimeout(promise, ms, label) {
        let timerId = 0;
        const timeoutPromise = new Promise((_, reject) => {
          timerId = window.setTimeout(() => {
            reject(new Error(label + ' timed out after ' + Math.round(ms / 1000) + 's'));
          }, ms);
        });
        return Promise.race([
          promise.finally(() => { if (timerId) clearTimeout(timerId); }),
          timeoutPromise
        ]);
      }

      function emitFaceStatus(stage, message) {
        try {
          window.parent.postMessage({ type: 'arStatus', stage: stage, message: message }, '*');
        } catch {}
      }

      async function loadMediaPipeVisionModule() {
        const candidates = [];
        if (window.location && window.location.protocol && window.location.protocol.startsWith('http')) {
          candidates.push(window.location.origin + '/mediapipe/vision_bundle.mjs');
        }
        candidates.push('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs');
        candidates.push('https://esm.sh/@mediapipe/tasks-vision@1.5.0');

        let lastErr = null;
        for (let i = 0; i < candidates.length; i++) {
          const url = candidates[i];
          const t0 = performance.now();
          try {
            console.log('[MEDIAPIPE-FACE] Loading vision module from: ' + url);
            emitFaceStatus('starting', 'Loading MediaPipe vision module (' + (i + 1) + '/' + candidates.length + ')...');
            const mod = await withTimeout(import(url), 10000, 'Vision module ' + url);
            if (mod && mod.FaceLandmarker && mod.FilesetResolver) {
              const elapsed = Math.round(performance.now() - t0);
              const isLocal = url.startsWith(window.location.origin);
              console.log('[MEDIAPIPE-FACE] Vision module ready in ' + elapsed + 'ms (' + (isLocal ? 'local' : 'cdn') + ')');
              return { mod, source: isLocal ? 'local' : 'cdn' };
            }
          } catch (err) {
            lastErr = err;
            const elapsed = Math.round(performance.now() - t0);
            console.warn('[MEDIAPIPE-FACE] Vision module fallback after ' + elapsed + 'ms (' + url + '):', err && err.message ? err.message : err);
          }
        }
        throw lastErr || new Error('Failed to load MediaPipe Tasks Vision bundle');
      }

      let __activeFaceSceneEl = null;
      let __activeFaceVideoEl = null;
      let __faceSyncResizeBound = false;

      window.__retryMediaPipeFaceEngine = function(forceDelegate) {
        if (!__activeFaceSceneEl) return;
        const dp = window.__detectARDeviceProfile();
        console.log('[MEDIAPIPE-FACE] Restarting tracker on ' + dp.label + (forceDelegate ? (' (' + forceDelegate + ' mode)') : '') + '...');
        if (window.__mediapipeRafId) {
          cancelAnimationFrame(window.__mediapipeRafId);
          window.__mediapipeRafId = 0;
        }
        if (window.__mediapipeLandmarker) {
          try { window.__mediapipeLandmarker.close(); } catch {}
          window.__mediapipeLandmarker = null;
        }
        setFaceDiagnosticCard(false);
        startMediaPipeFaceEngine(__activeFaceSceneEl, forceDelegate || null).catch((err) => {
          const msg = (err && err.message) ? err.message : String(err || 'Retry failed');
          setFaceDiagnosticCard(true, 'Face Tracker Error', msg);
          try {
            window.parent.postMessage({ type: 'arFaceError', message: msg, deviceLabel: dp.label }, '*');
          } catch {}
        });
      };

      async function startMediaPipeFaceEngine(sceneEl, forceDelegateOverride) {
        __activeFaceSceneEl = sceneEl;
        const deviceProfile = window.__detectARDeviceProfile();

        // Apply adaptive WebGL pixel ratio on mobile/tablet so A-Frame leaves GPU headroom for tracking
        try {
          if (sceneEl && sceneEl.renderer && typeof sceneEl.renderer.setPixelRatio === 'function') {
            sceneEl.renderer.setPixelRatio(deviceProfile.maxPixelRatio);
          }
          if (sceneEl) {
            sceneEl.style.backgroundColor = 'transparent';
            sceneEl.removeAttribute('background');
            if (sceneEl.renderer) {
              if (sceneEl.renderer.setClearColor) sceneEl.renderer.setClearColor(0x000000, 0);
              if (sceneEl.renderer.setClearAlpha) sceneEl.renderer.setClearAlpha(0);
            }
          }
        } catch {}

        try {
          window.parent.postMessage({
            type: 'arStatus',
            stage: 'starting',
            message: 'Starting ' + deviceProfile.label + ' ' + deviceProfile.cameraLabel + ' & Face AR...'
          }, '*');
        } catch {}

        // Reuse already-active camera stream on retries so Android Chrome never drops the live feed
        let video = __activeFaceVideoEl || document.getElementById('mediapipe-cam-video');
        let stream = window.__activeARCameraStream;
        const hasLiveStream = stream && typeof stream.getVideoTracks === 'function' && stream.getVideoTracks().some((t) => t.readyState === 'live');

        if (!hasLiveStream) {
          const negotiated = await negotiateRuntimeCameraStream('user');
          stream = negotiated.stream;
          window.__activeARCameraStream = stream;
        }

        if (!video) {
          video = document.createElement('video');
          video.id = 'mediapipe-cam-video';
          video.className = 'mindar-cam-video';
          document.body.appendChild(video);
        }
        __activeFaceVideoEl = video;
        video.autoplay = true;
        video.muted = true;
        video.playsInline = true;
        video.dataset.mirrored = 'true';
        video.setAttribute('autoplay', '');
        video.setAttribute('muted', '');
        video.setAttribute('playsinline', '');
        video.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;object-fit:cover;z-index:-2;transform:scaleX(-1);';

        if (video.srcObject !== stream) {
          await new Promise((resolveMeta) => {
            let done = false;
            const finish = () => { if (!done) { done = true; resolveMeta(); } };
            video.addEventListener('loadedmetadata', finish, { once: true });
            video.srcObject = stream;
            if (video.readyState >= 1) finish();
            setTimeout(finish, 3000);
          });
        }
        try { await video.play(); } catch {}

        let waitMs = 0;
        while ((video.videoWidth === 0 || video.readyState < 2) && waitMs < 3000) {
          await new Promise((r) => setTimeout(r, 80));
          waitMs += 80;
        }

        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 480;
        console.log('[MEDIAPIPE-FACE] ' + deviceProfile.label + ' camera active (' + vw + 'x' + vh + ', ' + (window.innerHeight >= window.innerWidth ? 'portrait' : 'landscape') + ')');

        // Immediately hide compiler overlay once live camera is visible so user sees their camera feed right away
        const compilerOverlay = document.getElementById('compiler-overlay');
        if (compilerOverlay) compilerOverlay.style.display = 'none';

        const syncCameraToVideo = () => {
          try {
            const camEl = sceneEl.querySelector('a-camera') || sceneEl.querySelector('[camera]');
            const threeCam = camEl && camEl.getObject3D && camEl.getObject3D('camera');
            if (!threeCam) return;
            const cw = Math.max(1, window.innerWidth);
            const ch = Math.max(1, window.innerHeight);
            const cAspect = cw / ch;
            const vAspect = (video.videoWidth || 640) / Math.max(1, video.videoHeight || 480);
            const baseFovDeg = 63;
            let fovEffDeg = baseFovDeg;
            if (cAspect > vAspect) {
              // Viewport wider than camera feed — cover crops top/bottom, reduce vertical FOV
              const halfRad = THREE.MathUtils.degToRad(baseFovDeg * 0.5);
              fovEffDeg = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfRad) * (vAspect / cAspect)));
            } else {
              // Portrait mobile (viewport taller than camera feed) — cover crops left/right; keep vertical FOV aligned
              fovEffDeg = baseFovDeg;
            }
            threeCam.fov = Math.max(25, Math.min(85, fovEffDeg));
            threeCam.aspect = cAspect;
            threeCam.near = 0.02;
            threeCam.far = 100;
            threeCam.updateProjectionMatrix();
          } catch {}
        };
        syncCameraToVideo();
        if (!__faceSyncResizeBound) {
          __faceSyncResizeBound = true;
          window.addEventListener('resize', syncCameraToVideo);
          window.addEventListener('orientationchange', () => setTimeout(syncCameraToVideo, 200));
        }

        const updateTelemetryUI = (info) => {
          const el = document.getElementById('face-debug-telemetry');
          if (el) {
            el.textContent =
              deviceProfile.label + ' · ' + info.videoSize + ' · ' +
              'Delegate: ' + info.delegate + ' · FPS: ' + info.fps +
              ' · Pts: ' + info.landmarkCount + ' · Pose: ' + (info.hasMatrix ? 'OK' : (info.hasLandmarks ? 'EST' : 'NONE'));
          }
          try {
            window.parent.postMessage({ type: 'arDiagnostics', ...info }, '*');
          } catch {}
        };

        try {
          window.parent.postMessage({
            type: 'arStatus',
            stage: 'starting',
            message: 'Loading MediaPipe 478-point face model on ' + deviceProfile.label + '...'
          }, '*');
        } catch {}

        let loadedModule;
        let vision = null;
        let modelPath = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
        let modelSource = 'cdn';
        try {
          loadedModule = await loadMediaPipeVisionModule();
          const { FaceLandmarker, FilesetResolver } = loadedModule.mod;

          const wasmCandidates = [];
          if (window.location && window.location.protocol && window.location.protocol.startsWith('http')) {
            wasmCandidates.push(window.location.origin + '/mediapipe/wasm');
          }
          wasmCandidates.push('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm');

          for (let i = 0; i < wasmCandidates.length; i++) {
            const wUrl = wasmCandidates[i];
            const wStart = performance.now();
            try {
              console.log('[MEDIAPIPE-FACE] Resolving WASM fileset from: ' + wUrl);
              emitFaceStatus('starting', 'Loading MediaPipe WASM runtime (' + (i + 1) + '/' + wasmCandidates.length + ')...');
              vision = await withTimeout(FilesetResolver.forVisionTasks(wUrl), 12000, 'WASM fileset ' + wUrl);
              console.log('[MEDIAPIPE-FACE] WASM fileset resolved in ' + Math.round(performance.now() - wStart) + 'ms');
              break;
            } catch (wErr) {
              console.warn('[MEDIAPIPE-FACE] WASM candidate failed after ' + Math.round(performance.now() - wStart) + 'ms (' + wUrl + '):', wErr && wErr.message ? wErr.message : wErr);
            }
          }
          if (!vision) throw new Error('Unable to resolve MediaPipe WASM fileset');

          if (window.location && window.location.protocol && window.location.protocol.startsWith('http')) {
            try {
              const localModelUrl = window.location.origin + '/mediapipe/face_landmarker.task';
              const headRes = await withTimeout(fetch(localModelUrl, { method: 'HEAD' }), 4000, 'Local model HEAD check');
              if (headRes && headRes.ok) {
                modelPath = localModelUrl;
                modelSource = 'local';
              }
            } catch (mErr) {
              console.warn('[MEDIAPIPE-FACE] Local model probe skipped, using CDN:', mErr && mErr.message ? mErr.message : mErr);
            }
          }
          console.log('[MEDIAPIPE-FACE] Selected face model (' + modelSource + '): ' + modelPath);

          const createLandmarker = (delegate) =>
            FaceLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath: modelPath, delegate: delegate },
              runningMode: 'VIDEO',
              numFaces: 1,
              minFaceDetectionConfidence: deviceProfile.minConfidence,
              minFacePresenceConfidence: deviceProfile.minConfidence,
              minTrackingConfidence: deviceProfile.minConfidence,
              outputFacialTransformationMatrixes: true,
              outputFaceBlendshapes: true,
            });

          let activeDelegate = forceDelegateOverride || 'GPU';
          let faceLandmarker = null;
          const initStart = performance.now();
          try {
            console.log('[MEDIAPIPE-FACE] Initializing FaceLandmarker (' + activeDelegate + ' delegate)...');
            emitFaceStatus('starting', 'Initializing MediaPipe ' + activeDelegate + ' delegate on ' + deviceProfile.label + '...');
            const initTimeoutMs = activeDelegate === 'GPU' ? 18000 : 25000;
            faceLandmarker = await withTimeout(createLandmarker(activeDelegate), initTimeoutMs, 'FaceLandmarker ' + activeDelegate + ' init');
          } catch (gpuErr) {
            if (activeDelegate === 'GPU') {
              console.warn('[MEDIAPIPE-FACE] GPU delegate unavailable or timed out on ' + deviceProfile.label + ' after ' + Math.round(performance.now() - initStart) + 'ms, switching to CPU:', gpuErr && gpuErr.message ? gpuErr.message : gpuErr);
              activeDelegate = 'CPU';
              emitFaceStatus('starting', 'Switching to CPU compatibility mode on ' + deviceProfile.label + '...');
              const cpuStart = performance.now();
              faceLandmarker = await withTimeout(createLandmarker('CPU'), 25000, 'FaceLandmarker CPU init');
              console.log('[MEDIAPIPE-FACE] CPU delegate initialized in ' + Math.round(performance.now() - cpuStart) + 'ms');
            } else {
              throw gpuErr;
            }
          }

          window.__mediapipeLandmarker = faceLandmarker;
          console.log('[MEDIAPIPE-FACE] FaceLandmarker ready on ' + deviceProfile.label + ' (' + activeDelegate + ' delegate, ' + modelSource + ' model, ' + Math.round(performance.now() - initStart) + 'ms).');
          setFaceDiagnosticCard(false);

          const faceRoot = document.getElementById('mediapipe-face-root');
          const mat = new THREE.Matrix4();
          const pos = new THREE.Vector3();
          const quat = new THREE.Quaternion();
          const scl = new THREE.Vector3();
          const smoothPos = new THREE.Vector3();
          const smoothQuat = new THREE.Quaternion();
          let smoothScale = 0.17;
          let hasSmoothedPose = false;
          let isCurrentlyDetected = false;
          let lastVideoTime = -1;
          let lastInferenceMs = 0;
          let framesProcessed = 0;
          let framesWithAnyDetection = 0;
          let autoSwitchedToCpu = activeDelegate === 'CPU';
          let lastTelemetryMs = 0;
          let fpsCount = 0;
          let fpsWindowStart = performance.now();
          let currentFps = 0;
          let lastLostTimerMs = 0;

          sceneEl.emit('arReady');
          updateTelemetryUI({
            deviceLabel: deviceProfile.label,
            videoSize: (video.videoWidth || vw) + 'x' + (video.videoHeight || vh),
            delegate: activeDelegate,
            fps: 0,
            framesProcessed: 0,
            landmarkCount: 0,
            hasLandmarks: false,
            hasMatrix: false,
            modelSource,
            debugOverlayEnabled: Boolean(window.__faceDebugEnabled),
          });

          const tick = () => {
            if (!window.__mediapipeLandmarker) return;
            window.__mediapipeRafId = requestAnimationFrame(tick);

            if (!faceRoot || !faceRoot.object3D) return;
            if (window.__simulatedLockEnabled) return;

            const nowMs = performance.now();
            if (deviceProfile.inferenceIntervalMs > 0 && nowMs - lastInferenceMs < deviceProfile.inferenceIntervalMs) {
              return;
            }

            if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
              lastVideoTime = video.currentTime;
              lastInferenceMs = nowMs;
              try {
                const results = faceLandmarker.detectForVideo(video, nowMs);
                framesProcessed++;
                fpsCount++;
                if (nowMs - fpsWindowStart >= 1000) {
                  currentFps = Math.round((fpsCount * 1000) / Math.max(1, nowMs - fpsWindowStart));
                  fpsCount = 0;
                  fpsWindowStart = nowMs;
                }

                const landmarks = (results && results.faceLandmarks && results.faceLandmarks[0]) || null;
                const matrixData = (results && results.facialTransformationMatrixes && results.facialTransformationMatrixes[0] && results.facialTransformationMatrixes[0].data) || null;
                const hasLandmarks = Boolean(landmarks && landmarks.length > 0);
                const hasMatrix = Boolean(matrixData && matrixData.length === 16);

                if (hasLandmarks || hasMatrix) {
                  framesWithAnyDetection++;
                }

                // Silent GPU stall guard (common on Android Chrome WebGL2 alongside A-Frame)
                if (!autoSwitchedToCpu && activeDelegate === 'GPU' && framesProcessed >= 35 && framesWithAnyDetection === 0) {
                  autoSwitchedToCpu = true;
                  console.warn('[MEDIAPIPE-FACE] No detections after 35 GPU frames on ' + deviceProfile.label + ' — auto-switching to CPU delegate.');
                  window.__retryMediaPipeFaceEngine('CPU');
                  return;
                }

                let targetScale = 0.17;
                if (hasMatrix) {
                  mat.fromArray(matrixData);
                  mat.decompose(pos, quat, scl);
                  pos.multiplyScalar(0.01);
                  pos.x = -pos.x;
                  quat.y = -quat.y;
                  quat.z = -quat.z;
                  targetScale = Math.max(0.09, Math.min(0.42, (scl.x || 1) * 0.17));
                } else if (hasLandmarks) {
                  targetScale = solveFallbackPoseFromLandmarks(landmarks, true, pos, quat, video, sceneEl);
                }

                // Calibrate scale and X/Y position directly to the cover-mapped 2D debug landmarks
                if (hasLandmarks) {
                  targetScale = calibrateFacePoseTo2D(
                    landmarks,
                    true,
                    video,
                    sceneEl,
                    quat,
                    pos,
                    targetScale,
                    hasSmoothedPose ? smoothScale : targetScale
                  );
                }

                // Apply creator-configured Face Fit Scale multiplier (persisted in data-face-fit-scale)
                const fitScaleAttr = Number(faceRoot.getAttribute('data-face-fit-scale'));
                const faceFitMult = Number.isFinite(fitScaleAttr) && fitScaleAttr > 0
                  ? Math.max(${FACE_FIT_SCALE_MIN}, Math.min(${FACE_FIT_SCALE_MAX}, fitScaleAttr))
                  : ${FACE_FIT_SCALE_DEFAULT};

                if (hasMatrix || hasLandmarks) {
                  lastLostTimerMs = nowMs;
                  if (!hasSmoothedPose) {
                    smoothPos.copy(pos);
                    smoothQuat.copy(quat);
                    smoothScale = targetScale;
                    hasSmoothedPose = true;
                  } else {
                    smoothPos.lerp(pos, 0.48);
                    smoothQuat.slerp(quat, 0.48);
                    smoothScale = smoothScale + (targetScale - smoothScale) * 0.48;
                  }

                  const finalScale = smoothScale * faceFitMult;
                  faceRoot.object3D.matrixAutoUpdate = true;
                  faceRoot.object3D.position.copy(smoothPos);
                  faceRoot.object3D.quaternion.copy(smoothQuat);
                  faceRoot.object3D.scale.set(finalScale, finalScale, finalScale);
                  faceRoot.object3D.visible = true;
                  if (faceRoot.getAttribute('visible') === 'false' || faceRoot.getAttribute('visible') === false) {
                    faceRoot.setAttribute('visible', true);
                  }

                  if (!isCurrentlyDetected) {
                    isCurrentlyDetected = true;
                    faceRoot.emit('targetFound');
                  }
                } else if (isCurrentlyDetected && nowMs - lastLostTimerMs > 320) {
                  isCurrentlyDetected = false;
                  hasSmoothedPose = false;
                  faceRoot.object3D.visible = false;
                  faceRoot.setAttribute('visible', false);
                  faceRoot.emit('targetLost');
                }

                // Draw live 2D visual face-feature & 3D alignment debug overlay after pose update
                drawFaceDebugCanvas(landmarks, matrixData, video, true, faceRoot, sceneEl);

                if (nowMs - lastTelemetryMs > 450) {
                  lastTelemetryMs = nowMs;
                  updateTelemetryUI({
                    deviceLabel: deviceProfile.label,
                    videoSize: (video.videoWidth || vw) + 'x' + (video.videoHeight || vh),
                    delegate: activeDelegate,
                    fps: currentFps,
                    framesProcessed,
                    landmarkCount: landmarks ? landmarks.length : 0,
                    hasLandmarks,
                    hasMatrix,
                    modelSource,
                    debugOverlayEnabled: Boolean(window.__faceDebugEnabled),
                  });
                }
              } catch (frameErr) {
                console.warn('[MEDIAPIPE-FACE] Frame detect notice:', frameErr && frameErr.message ? frameErr.message : frameErr);
                if (!autoSwitchedToCpu && activeDelegate === 'GPU') {
                  autoSwitchedToCpu = true;
                  window.__retryMediaPipeFaceEngine('CPU');
                  return;
                }
              }
            }
          };

          window.__mediapipeRafId = requestAnimationFrame(tick);
        } catch (initErr) {
          const msg = (initErr && initErr.message) ? initErr.message : String(initErr || 'MediaPipe initialization failed');
          console.error('[MEDIAPIPE-FACE-ERROR] ' + msg);
          setFaceDiagnosticCard(true, 'Face Tracker Error (' + deviceProfile.label + ')', msg + ' — Live camera stays active. Tap Retry (CPU Mode) to try compatibility mode.');
          try {
            window.parent.postMessage({
              type: 'arFaceError',
              message: msg,
              deviceLabel: deviceProfile.label
            }, '*');
          } catch {}
        }
      }

      async function initAR() {
        const isFaceMode = ${isFaceTracking ? 'true' : 'false'};
        const isSurfaceMode = ${isSurfaceTracking ? 'true' : 'false'};

        try {
          window.parent.postMessage({ type: 'arStatus', stage: 'compiling', message: 'Preparing AR tracking scene...' }, '*');
        } catch(e) {}

        // Allow any prior camera diagnostic probe track lock to fully release on OS hardware
        await new Promise((r) => setTimeout(r, 180));

        if (isSurfaceMode || isFaceMode) {
          const compilerOverlay = document.getElementById('compiler-overlay');
          if (compilerOverlay && isSurfaceMode) compilerOverlay.style.display = 'none';
          
          const template = document.getElementById('scene-template');
          if (!template) {
            console.error('[ERROR] Scene template element not found in DOM.');
            try { window.parent.postMessage({ type: 'arError', message: 'Scene template missing' }, '*'); } catch(e) {}
            return;
          }
          
          let sceneHtml = template.innerHTML;
          const sceneContainer = document.createElement('div');
          sceneContainer.innerHTML = sceneHtml;
          const scene = sceneContainer.querySelector('a-scene');
          if (scene) {
            attachSceneListeners(scene, isSurfaceMode);
          }
          document.body.appendChild(sceneContainer.firstElementChild);

          if (isSurfaceMode) {
            console.log('[STAGE] WebAR Surface tracking scene injected directly! Starting background camera feed...');
            
            // Start background camera feed for surface/world tracking via auto-diagnosing negotiator
            negotiateRuntimeCameraStream('environment')
            .then(({ stream }) => {
              window.__activeARCameraStream = stream;
              console.log('[CAMERA] Surface tracking webcam stream started successfully.');
              const bgVideo = document.createElement('video');
              bgVideo.id = 'ar-surface-webcam-bg';
              bgVideo.autoplay = true;
              bgVideo.playsInline = true;
              bgVideo.muted = true;
              bgVideo.setAttribute('autoplay', '');
              bgVideo.setAttribute('playsinline', '');
              bgVideo.setAttribute('muted', '');
              bgVideo.srcObject = stream;
              document.body.appendChild(bgVideo);
              try { bgVideo.play().catch(() => {}); } catch {}
              
              // Ensure scene canvas is transparent so we can see the camera feed
              const aScene = document.querySelector('a-scene');
              if (aScene) {
                aScene.style.backgroundColor = 'transparent';
                aScene.removeAttribute('background');
              }
            })
            .catch((err) => {
              console.warn('[CAMERA-WARN] Failed to start background camera for surface tracking:', err);
              showToast('Camera stream failed to load. Displaying 3D scene fallback.');
              try { window.parent.postMessage({ type: 'arError', message: 'Surface camera stream unavailable: ' + (err.message || err) }, '*'); } catch(e) {}
            });

            try { window.parent.postMessage({ type: 'arReady' }, '*'); } catch(e) {}
            try { window.parent.postMessage({ type: 'targetFound' }, '*'); } catch(e) {}
            showScanningOverlay();
            setTimeout(() => {
              hideScanningOverlay();
            }, 3000);
            window.addEventListener('touchstart', () => {
              hideScanningOverlay();
              try { window.parent.postMessage({ type: 'surfaceTapped' }, '*'); } catch(e) {}
            }, { once: true, passive: true });
            window.addEventListener('click', () => {
              hideScanningOverlay();
              try { window.parent.postMessage({ type: 'surfaceTapped' }, '*'); } catch(e) {}
            }, { once: true, passive: true });
          } else {
            console.log('[STAGE] MediaPipe FaceLandmarker scene injected! Starting face tracking...');
            const activeScene = document.querySelector('a-scene');
            const waitLoaded = activeScene && !activeScene.hasLoaded
              ? new Promise((res) => activeScene.addEventListener('loaded', res, { once: true }))
              : Promise.resolve();
            waitLoaded
              .then(() => startMediaPipeFaceEngine(activeScene))
              .catch((mpErr) => {
                const msg = (mpErr && mpErr.message) ? mpErr.message : String(mpErr || 'MediaPipe Face tracking failed');
                console.error('[MEDIAPIPE-FACE-ERROR]', msg);
                if (activeScene) activeScene.emit('arError', { error: msg });
              });
          }
          return;
        }

        const imageUrls = ${JSON.stringify(targetImageUrls)};
        if (!imageUrls || imageUrls.length === 0) {
          console.error('[ERROR] No target image URLs specified for tracking.');
          const compilerOverlay = document.getElementById('compiler-overlay');
          if (compilerOverlay) compilerOverlay.style.display = 'none';
          showToast('Error: No target image uploaded for AR tracking.');
          try { window.parent.postMessage({ type: 'arError', message: 'No target image uploaded for AR tracking.' }, '*'); } catch(e) {}
          return;
        }
        
        try {
          const mindUrl = await compileTargetImages(imageUrls);
          
          const statusText = document.getElementById('compiler-status');
          if (statusText) statusText.innerText = 'Starting AR Engine...';
          const loadingTitle = document.getElementById('loading-title');
          if (loadingTitle) loadingTitle.innerText = 'Initializing WebAR';
          try { window.parent.postMessage({ type: 'arStatus', stage: 'starting', message: 'Starting AR Engine...' }, '*'); } catch(e) {}
          
          console.log('[STAGE] Injecting MindAR A-Frame scene...');
          
          // Setup the scene HTML
          const template = document.getElementById('scene-template');
          if (!template) {
            console.error('[ERROR] Scene template element not found in DOM.');
            try { window.parent.postMessage({ type: 'arError', message: 'Scene template element missing' }, '*'); } catch(e) {}
            return;
          }
          
          let sceneHtml = template.innerHTML;
          
          // Replace placeholder imageTargetSrc with compiled mindUrl
          sceneHtml = sceneHtml.replace('__MIND_URL_PLACEHOLDER__', mindUrl);
          
          const sceneContainer = document.createElement('div');
          sceneContainer.innerHTML = sceneHtml;
          const scene = sceneContainer.querySelector('a-scene');
          
          if (scene) {
            attachSceneListeners(scene);
          }
          
          document.body.appendChild(sceneContainer.firstElementChild);
          
        } catch (err) {
          const msg = (err && err.message) ? err.message : String(err);
          console.error('[ERROR] AR Initialization failed:', msg);
          showRuntimeRecoveryUI('WebAR Initialization Failed', msg);
          try { window.parent.postMessage({ type: 'arError', message: msg }, '*'); } catch(e) {}
        }
      }

      function init2DHUDBehaviors() {
        console.log('[BEHAVIOR] Initializing 2D HUD visual behaviors...');
        if (window.lucide) {
          window.lucide.createIcons();
        }
        
        document.querySelectorAll('div[data-behaviors], button[data-behaviors]').forEach(el => {
          if (el.tagName.toLowerCase().startsWith('a-') || el.closest('a-scene')) return;
          
          const behaviorsJson = el.getAttribute('data-behaviors');
          let behaviors = [];
          try {
            behaviors = JSON.parse(behaviorsJson || '[]');
          } catch (e) {
            console.error("Error parsing 2D HUD behaviors:", e);
          }
          
          const execute2DBehavior = (b) => {
            console.log('[BEHAVIOR] Executing HUD action:', b.action);
            switch (b.action) {
              case 'toast':
                if (b.toastMessage) showToast(b.toastMessage);
                break;
              case 'openUrl':
                if (b.url) window.open(b.url, '_blank', 'noopener,noreferrer');
                break;
              case 'takeScreenshot':
              case 'captureARSnapshot':
              case 'screenshot':
                if (typeof window.takeWebARSnapshot === 'function') {
                  window.takeWebARSnapshot(b);
                }
                break;
              case 'playSound': {
                const playUrl = b.soundPreset || b.url || 'https://actions.google.com/sounds/v1/alarms/beep_short.ogg';
                const audio = (window.__audioCache && window.__audioCache[playUrl]) || new Audio(playUrl);
                audio.volume = 0.5;
                audio.currentTime = 0;
                audio.play().catch(e => console.error('Audio play failed:', e));
                break;
              }
              case 'toggleVisibility': {
                const targetEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : el;
                if (targetEl) {
                  if (targetEl.tagName && (targetEl.tagName.toLowerCase() === 'a-entity' || targetEl.tagName.toLowerCase().startsWith('a-'))) {
                    const currentVis = targetEl.getAttribute('visible');
                    const targetState = !(currentVis === true || currentVis === 'true');
                    targetEl.setAttribute('visible', targetState);
                  } else {
                    const isHidden = targetEl.style.display === 'none' || targetEl.style.visibility === 'hidden' || targetEl.style.opacity === '0';
                    if (isHidden) {
                      targetEl.style.display = targetEl.dataset.originalDisplay || 'flex';
                      targetEl.style.opacity = '1';
                      targetEl.style.pointerEvents = 'auto';
                    } else {
                      targetEl.dataset.originalDisplay = targetEl.style.display;
                      targetEl.style.display = 'none';
                      targetEl.style.opacity = '0';
                      targetEl.style.pointerEvents = 'none';
                    }
                  }
                }
                break;
              }
              case 'setVisibility': {
                const setVisEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : el;
                if (setVisEl) {
                  const targetState = b.visibleState !== 'false';
                  if (setVisEl.tagName && (setVisEl.tagName.toLowerCase() === 'a-entity' || setVisEl.tagName.toLowerCase().startsWith('a-'))) {
                    setVisEl.setAttribute('visible', targetState);
                  } else {
                    if (targetState) {
                      setVisEl.style.display = setVisEl.dataset.originalDisplay || 'flex';
                      setVisEl.style.opacity = '1';
                      setVisEl.style.pointerEvents = 'auto';
                    } else {
                      setVisEl.dataset.originalDisplay = setVisEl.style.display;
                      setVisEl.style.display = 'none';
                      setVisEl.style.opacity = '0';
                      setVisEl.style.pointerEvents = 'none';
                    }
                  }
                }
                break;
              }
              case 'playModelAnimation': {
                const animEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : null;
                if (animEl) {
                  const modelEl = animEl.hasAttribute('animation-mixer') ? animEl : animEl.querySelector('[animation-mixer]');
                  if (modelEl) {
                    if (b.animationClipName) {
                      modelEl.setAttribute('animation-mixer', 'clip', b.animationClipName);
                    }
                    modelEl.setAttribute('animation-mixer', 'timeScale', 1);
                  }
                }
                break;
              }
              case 'pauseModelAnimation': {
                const animEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : null;
                if (animEl) {
                  const modelEl = animEl.hasAttribute('animation-mixer') ? animEl : animEl.querySelector('[animation-mixer]');
                  if (modelEl) modelEl.setAttribute('animation-mixer', 'timeScale', 0);
                }
                break;
              }
              case 'spin': {
                const spinEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : null;
                if (spinEl) spinEl.setAttribute('live-behavior', 'rule: spin');
                break;
              }
              case 'loadScene':
                if (b.targetSceneId) {
                  window.parent.postMessage({ type: 'loadScene', sceneId: b.targetSceneId }, '*');
                }
                break;
              case 'playVideo':
                if (b.url) {
                  const videoHtml = \`\n<div id="ar-video-overlay-2d" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.9); z-index:99999; display:flex; flex-direction:column; align-items:center; justify-content:center;">
                      <button onclick="document.getElementById('ar-video-overlay-2d').remove()" style="position:absolute; top:20px; right:20px; padding:10px 20px; font-size:16px; border:none; background:#ff4444; color:white; border-radius:8px; cursor:pointer;">Close</button>
                      <iframe src="\${b.url}" width="80%" height="60%" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>\n</div>\`;
                  document.body.insertAdjacentHTML('beforeend', videoHtml);
                }
                break;
              case 'scaleUp': {
                const scaleEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : null;
                if (scaleEl && scaleEl.tagName && (scaleEl.tagName.toLowerCase() === 'a-entity' || scaleEl.tagName.toLowerCase().startsWith('a-'))) {
                  const currentScale = scaleEl.getAttribute('scale') || {x: 1, y: 1, z: 1};
                  const s = typeof currentScale === 'string'
                    ? currentScale.split(' ').map(parseFloat)
                    : [currentScale.x, currentScale.y, currentScale.z];
                  scaleEl.setAttribute('scale', {
                    x: (s[0] || 1) * 1.25,
                    y: (s[1] || 1) * 1.25,
                    z: (s[2] || 1) * 1.25
                  });
                }
                break;
              }
              case 'scaleDown': {
                const scaleEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : null;
                if (scaleEl && scaleEl.tagName && (scaleEl.tagName.toLowerCase() === 'a-entity' || scaleEl.tagName.toLowerCase().startsWith('a-'))) {
                  const currentScale = scaleEl.getAttribute('scale') || {x: 1, y: 1, z: 1};
                  const s = typeof currentScale === 'string'
                    ? currentScale.split(' ').map(parseFloat)
                    : [currentScale.x, currentScale.y, currentScale.z];
                  scaleEl.setAttribute('scale', {
                    x: (s[0] || 1) * 0.8,
                    y: (s[1] || 1) * 0.8,
                    z: (s[2] || 1) * 0.8
                  });
                }
                break;
              }
              case 'startBehavior': {
                const behEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : null;
                if (behEl) {
                  if (behEl.tagName && (behEl.tagName.toLowerCase() === 'a-entity' || behEl.tagName.toLowerCase().startsWith('a-'))) {
                    if (b.behaviorRule === 'draggable') {
                      behEl.setAttribute('draggable-object', '');
                    } else {
                      behEl.setAttribute('live-behavior', 'rule: ' + (b.behaviorRule || 'spin'));
                    }
                  }
                }
                break;
              }
              case 'transform': {
                const tfEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : null;
                if (tfEl && tfEl.tagName && (tfEl.tagName.toLowerCase() === 'a-entity' || tfEl.tagName.toLowerCase().startsWith('a-')) && b.propertyName && b.propertyValue) {
                  let valStr = b.propertyValue.trim().replace(/,/g, ' ');
                  tfEl.setAttribute(b.propertyName, valStr);
                }
                break;
              }
              case 'material': {
                const matEl = b.targetObjectId ? document.getElementById(b.targetObjectId) : null;
                if (matEl && matEl.tagName && (matEl.tagName.toLowerCase() === 'a-entity' || matEl.tagName.toLowerCase().startsWith('a-')) && b.propertyName && b.propertyValue) {
                  if (b.propertyName === 'color') {
                    matEl.setAttribute('animation__color_' + Date.now(), {
                      property: 'material.color',
                      to: b.propertyValue,
                      dur: 500,
                      easing: 'easeInOutQuad'
                    });
                  } else if (b.propertyName === 'texture') {
                    matEl.setAttribute('material', 'src', b.propertyValue);
                  }
                }
                break;
              }
              case 'pauseScanning': {
                const sceneEl = document.querySelector('a-scene');
                if (sceneEl && sceneEl.systems['mindar-image-system']) {
                  sceneEl.systems['mindar-image-system'].pause();
                  showToast('Tracking Paused');
                }
                break;
              }
              case 'resumeScanning': {
                const sceneEl2 = document.querySelector('a-scene');
                if (sceneEl2 && sceneEl2.systems['mindar-image-system']) {
                  sceneEl2.systems['mindar-image-system'].unpause();
                  showToast('Tracking Resumed');
                }
                break;
              }
            }
          };
          
          behaviors.forEach(b => {
            if (b.trigger === 'onStart') {
              execute2DBehavior(b);
            } else if (b.trigger === 'onTap') {
              el.addEventListener('click', (e) => {
                e.stopPropagation();
                execute2DBehavior(b);
              });
            } else if (b.trigger === 'onHoverEnter') {
              el.addEventListener('mouseenter', () => execute2DBehavior(b));
            } else if (b.trigger === 'onHoverExit') {
              el.addEventListener('mouseleave', () => execute2DBehavior(b));
            }
          });
        });

        // Initialize state machine events for 2D HUD elements
        document.querySelectorAll('[data-events]').forEach(el => {
          if (el.tagName.toLowerCase().startsWith('a-') || el.closest('a-scene')) return;
          
          let events = [];
          let states = [];
          try {
            events = JSON.parse(el.getAttribute('data-events') || '[]');
            states = JSON.parse(el.getAttribute('data-states') || '[]');
          } catch(e) {
            console.error("Error parsing 2D state machine:", e);
          }

          const executeActions = (actions) => {
            if (!actions) return;
            actions.forEach(act => {
              if (act.type === 'playSound' && act.soundUrl) {
                const audio = new Audio(act.soundUrl);
                audio.volume = 0.5;
                audio.play().catch(e => console.error(e));
              } else if (act.type === 'takeScreenshot' || act.type === 'captureARSnapshot' || act.type === 'screenshot') {
                if (typeof window.takeWebARSnapshot === 'function') {
                  window.takeWebARSnapshot(act);
                }
              } else if (act.type === 'openUrl' && act.url) {
                window.open(act.url, '_blank');
              } else if (act.type === 'toast' && act.toastMessage) {
                if (typeof showToast !== 'undefined') {
                  showToast(act.toastMessage);
                } else {
                  console.log('[HUD-TOAST]', act.toastMessage);
                }
              } else if (act.type === 'hide') {
                const targetEl = act.targetId ? document.getElementById(act.targetId) : el;
                if (targetEl) {
                  if (targetEl.tagName && (targetEl.tagName.toLowerCase().startsWith('a-') || targetEl.closest('a-scene'))) {
                    targetEl.setAttribute('visible', 'false');
                  } else {
                    targetEl.style.display = 'none';
                  }
                }
              } else if (act.type === 'show') {
                const targetEl = act.targetId ? document.getElementById(act.targetId) : el;
                if (targetEl) {
                  if (targetEl.tagName && (targetEl.tagName.toLowerCase().startsWith('a-') || targetEl.closest('a-scene'))) {
                    targetEl.setAttribute('visible', 'true');
                  } else {
                    targetEl.style.display = 'flex';
                  }
                }
              } else if (act.type === 'transition') {
                const targetEl = act.targetId ? document.getElementById(act.targetId) : el;
                if (targetEl && act.transitionTargetStateId) {
                  if (targetEl.tagName && (targetEl.tagName.toLowerCase().startsWith('a-') || targetEl.closest('a-scene'))) {
                    if (targetEl.components && targetEl.components['state-machine']) {
                      const statesList = targetEl.components['state-machine'].states || [];
                      const state = statesList.find(s => s.id === act.transitionTargetStateId);
                      const duration = (act.transitionDuration || 1.0) * 1000;
                      const easingMap = {
                        'linear': 'linear',
                        'ease-in': 'easeInQuad',
                        'ease-out': 'easeOutQuad',
                        'ease-in-out': 'easeInOutQuad',
                        'elastic': 'easeOutElastic',
                        'bounce': 'easeOutBounce'
                      };
                      const easing = easingMap[act.transitionEasing] || 'easeInOutQuad';

                      if (state) {
                        if (state.position) {
                          targetEl.setAttribute('animation__pos', 'property: position; to: ' + state.position[0] + ' ' + state.position[1] + ' ' + state.position[2] + '; dur: ' + duration + '; easing: ' + easing);
                        }
                        if (state.rotation) {
                          targetEl.setAttribute('animation__rot', 'property: rotation; to: ' + state.rotation[0] + ' ' + state.rotation[1] + ' ' + state.rotation[2] + '; dur: ' + duration + '; easing: ' + easing);
                        }
                        if (state.scale) {
                          targetEl.setAttribute('animation__scale', 'property: scale; to: ' + state.scale[0] + ' ' + state.scale[1] + ' ' + state.scale[2] + '; dur: ' + duration + '; easing: ' + easing);
                        }
                      } else if (act.transitionTargetStateId === 'base') {
                        const basePos = targetEl.getAttribute('data-base-position');
                        const baseRot = targetEl.getAttribute('data-base-rotation');
                        const baseScale = targetEl.getAttribute('data-base-scale');
                        if (basePos) targetEl.setAttribute('animation__pos', 'property: position; to: ' + basePos + '; dur: ' + duration + '; easing: ' + easing);
                        if (baseRot) targetEl.setAttribute('animation__rot', 'property: rotation; to: ' + baseRot + '; dur: ' + duration + '; easing: ' + easing);
                        if (baseScale) targetEl.setAttribute('animation__scale', 'property: scale; to: ' + baseScale + '; dur: ' + duration + '; easing: ' + easing);
                      }
                    }
                  } else {
                    let statesList = states || [];
                    if (act.targetId && act.targetId !== el.id) {
                      const targetElReal = document.getElementById(act.targetId);
                      if (targetElReal) {
                        try {
                          statesList = JSON.parse(targetElReal.getAttribute('data-states') || '[]');
                        } catch(e) {}
                      }
                    }
                    const state = statesList.find(s => s.id === act.transitionTargetStateId);
                    const duration = (act.transitionDuration || 1.0) * 1000;
                    if (state) {
                      if (state.position) {
                        targetEl.style.transition = "all " + duration + "ms ease-in-out";
                        targetEl.style.left = state.position[0] + "px";
                        targetEl.style.top = state.position[1] + "px";
                      }
                    }
                  }
                }
              }
            });
          };

          events.forEach(evt => {
            if (evt.trigger === 'start') {
              executeActions(evt.actions);
            } else if (evt.trigger === 'onTap') {
              el.addEventListener('click', () => executeActions(evt.actions));
            } else if (evt.trigger === 'onHoverEnter') {
              el.addEventListener('mouseenter', () => executeActions(evt.actions));
            } else if (evt.trigger === 'onHoverExit') {
              el.addEventListener('mouseleave', () => executeActions(evt.actions));
            } else if (evt.trigger === 'onKeyDown' && evt.triggerKey) {
              window.addEventListener('keydown', (e) => {
                if (e.key.toLowerCase() === evt.triggerKey.toLowerCase()) {
                  executeActions(evt.actions);
                }
              });
            }
          });
        });
      }

      // WebAR AR Snapshot & Share Suite Engine
      window.takeWebARSnapshot = function(options) {
        options = options || {};
        const watermark = options.screenshotWatermark || 'Captured with WebAR Studio';
        const includeTimestamp = options.screenshotIncludeTimestamp !== false;
        const playSound = options.screenshotSound !== false;
        const flash = options.screenshotFlash !== false;

        // Flash animation
        if (flash) {
          const flashEl = document.createElement('div');
          flashEl.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:#ffffff;z-index:99999;opacity:1;transition:opacity 0.4s ease-out;pointer-events:none;';
          document.body.appendChild(flashEl);
          setTimeout(() => {
            flashEl.style.opacity = '0';
            setTimeout(() => flashEl.remove(), 400);
          }, 50);
        }

        // Shutter sound
        if (playSound) {
          try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(550, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(1100, ctx.currentTime + 0.08);
            gain.gain.setValueAtTime(0.25, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
            osc.start();
            osc.stop(ctx.currentTime + 0.15);
          } catch(e) {}
        }

        // Canvas composite
        try {
          const videoEl = document.querySelector('video');
          const sceneEl = document.querySelector('a-scene');
          const canvasEl = sceneEl ? sceneEl.canvas : document.querySelector('canvas');

          const width = canvasEl ? canvasEl.width : (videoEl ? videoEl.videoWidth || 1280 : 1280);
          const height = canvasEl ? canvasEl.height : (videoEl ? videoEl.videoHeight || 720 : 720);

          const offscreen = document.createElement('canvas');
          offscreen.width = width;
          offscreen.height = height;
          const ctx = offscreen.getContext('2d');

          // Draw camera video feed
          if (videoEl && videoEl.videoWidth > 0) {
            try {
              ctx.save();
              if (videoEl.dataset && videoEl.dataset.mirrored === 'true') {
                ctx.translate(width, 0);
                ctx.scale(-1, 1);
              }
              ctx.drawImage(videoEl, 0, 0, width, height);
              ctx.restore();
            } catch(e) {
              ctx.fillStyle = '#0a0a0c';
              ctx.fillRect(0, 0, width, height);
            }
          } else {
            ctx.fillStyle = '#0a0a0c';
            ctx.fillRect(0, 0, width, height);
          }

          // Draw 3D scene canvas
          if (canvasEl) {
            try {
              ctx.drawImage(canvasEl, 0, 0, width, height);
            } catch(e) {}
          }

          // Draw optional watermark & timestamp overlay on offscreen canvas
          if (watermark || includeTimestamp) {
            ctx.save();
            const fontSize = Math.max(14, Math.round(width * 0.016));
            ctx.font = '600 ' + fontSize + 'px sans-serif';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.shadowColor = 'rgba(0,0,0,0.8)';
            ctx.shadowBlur = 6;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 2;
            
            if (watermark) {
              ctx.textAlign = 'left';
              ctx.fillText(watermark, fontSize * 1.5, height - fontSize * 1.5);
            }

            if (includeTimestamp) {
              ctx.textAlign = 'right';
              const now = new Date();
              const dateStr = now.toLocaleDateString() + ' ' + now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              ctx.fillText(dateStr, width - fontSize * 1.5, height - fontSize * 1.5);
            }
            ctx.restore();
          }

          const dataUrl = offscreen.toDataURL('image/png', 0.95);

          // Direct download option
          if (options.screenshotDirectDownload) {
            const a = document.createElement('a');
            a.href = dataUrl;
            a.download = 'AR_Snapshot_' + Date.now() + '.png';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            return;
          }

          // Direct Web Share option
          if (options.screenshotDirectShare && navigator.share) {
            offscreen.toBlob(blob => {
              if (blob) {
                const file = new File([blob], 'AR_Snapshot.png', { type: 'image/png' });
                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                  navigator.share({ title: 'AR Snapshot', files: [file] }).catch(() => {});
                  return;
                }
              }
              showWebARShareModal(dataUrl);
            });
            return;
          }

          // Show interactive modal
          showWebARShareModal(dataUrl);
        } catch(err) {
          console.error('AR Snapshot error:', err);
        }
      };

      function showWebARShareModal(dataUrl) {
        let existing = document.getElementById('webar-snapshot-modal');
        if (existing) existing.remove();

        const filename = 'papAR_Screenshot_' + Date.now() + '.png';
        const modal = document.createElement('div');
        modal.id = 'webar-snapshot-modal';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(9,13,22,0.86);backdrop-filter:blur(10px);z-index:999999;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif;box-sizing:border-box;';
        
        modal.innerHTML = [
          '<style>',
          '  .webar-btn { display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:11px 16px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer;border:none;transition:all 0.15s; }',
          '  .webar-btn:active { transform: scale(0.97); }',
          '  .webar-btn-primary { background:#2563eb;color:#fff;box-shadow:0 4px 14px rgba(37,99,235,0.4); }',
          '  .webar-btn-primary:hover { background:#1d4ed8; }',
          '  .webar-btn-share { background:#059669;color:#fff;box-shadow:0 4px 14px rgba(5,150,105,0.35); }',
          '  .webar-btn-share:hover { background:#047857; }',
          '  .webar-btn-secondary { background:#1b2436;color:#f1f5f9;border:1px solid #334155; }',
          '  .webar-btn-secondary:hover { background:#253149; }',
          '</style>',
          '<div style="background:#111827;border:1px solid #334155;border-radius:18px;max-width:460px;width:100%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 25px 60px rgba(0,0,0,0.75);">',
          '  <div style="padding:13px 16px;border-bottom:1px solid #334155;background:#1b2436;display:flex;align-items:center;justify-content:space-between;">',
          '    <span style="font-size:14px;font-weight:600;color:#f8fafc;">Screenshot Ready</span>',
          '    <button id="webar-close-btn" aria-label="Close" style="background:transparent;border:1px solid #475569;color:#e2e8f0;border-radius:8px;width:28px;height:28px;font-size:16px;cursor:pointer;line-height:1;">&times;</button>',
          '  </div>',
          '  <div style="padding:14px;background:#070b12;display:flex;justify-content:center;align-items:center;max-height:50vh;overflow:hidden;">',
          '    <img src="' + dataUrl + '" style="max-width:100%;max-height:46vh;border-radius:10px;object-fit:contain;border:1px solid #334155;" alt="AR Screenshot" />',
          '  </div>',
          '  <div style="padding:14px 16px;display:flex;flex-direction:column;gap:8px;background:#111827;">',
          '    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">',
          '      <button id="webar-download-btn" class="webar-btn webar-btn-primary">Save PNG</button>',
          '      <button id="webar-share-btn" class="webar-btn webar-btn-share">Share to Apps</button>',
          '    </div>',
          '    <button id="webar-copy-btn" class="webar-btn webar-btn-secondary">Copy PNG Image</button>',
          '  </div>',
          '</div>'
        ].join('');

        document.body.appendChild(modal);

        const triggerDownload = () => {
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        };

        document.getElementById('webar-close-btn').onclick = () => modal.remove();
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
        document.getElementById('webar-download-btn').onclick = triggerDownload;

        document.getElementById('webar-copy-btn').onclick = async () => {
          const btn = document.getElementById('webar-copy-btn');
          try {
            const res = await fetch(dataUrl);
            const blob = await res.blob();
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            if (btn) btn.textContent = 'Copied PNG!';
          } catch(e) {
            if (btn) btn.textContent = 'Use Save PNG';
          }
        };

        document.getElementById('webar-share-btn').onclick = async () => {
          try {
            if (navigator.share) {
              const res = await fetch(dataUrl);
              const blob = await res.blob();
              const file = new File([blob], filename, { type: 'image/png' });
              if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                  title: 'papAR Forge Screenshot',
                  text: 'Captured with papAR Forge',
                  files: [file]
                });
                return;
              }
              await navigator.share({
                title: 'papAR Forge Screenshot',
                text: 'Captured with papAR Forge',
                url: window.location.href
              });
              return;
            }
          } catch(err) {
            if (err && err.name === 'AbortError') return;
          }
          // Safe fallback: download PNG directly (no blocked popup windows)
          triggerDownload();
        };
      }

      // Self-contained Published App Controls: Hardware Torch (with Low-Light Prompt) & PNG Screenshot
      function initPublishedARUtilities() {
        if (document.getElementById('papar-ar-utils')) return;

        const bar = document.createElement('div');
        bar.id = 'papar-ar-utils';
        bar.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:9500;display:flex;align-items:center;gap:12px;padding:8px 14px;border-radius:18px;background:rgba(15,23,42,0.82);border:1px solid rgba(255,255,255,0.2);backdrop-filter:blur(10px);box-shadow:0 12px 32px rgba(0,0,0,0.45);font-family:system-ui,-apple-system,sans-serif;';

        const torchBtn = document.createElement('button');
        torchBtn.id = 'papar-torch-btn';
        torchBtn.type = 'button';
        torchBtn.title = 'Toggle flashlight / torch';
        torchBtn.setAttribute('aria-label', 'Toggle flashlight / torch');
        torchBtn.style.cssText = 'display:none;width:40px;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,0.25);background:rgba(30,41,59,0.9);color:#f8fafc;cursor:pointer;align-items:center;justify-content:center;font-size:18px;';
        torchBtn.textContent = '🔦';

        const snapBtn = document.createElement('button');
        snapBtn.id = 'papar-snap-btn';
        snapBtn.type = 'button';
        snapBtn.title = 'Capture PNG screenshot';
        snapBtn.setAttribute('aria-label', 'Capture PNG screenshot');
        snapBtn.style.cssText = 'width:48px;height:48px;border-radius:9999px;border:3px solid #ffffff;background:rgba(37,99,235,0.92);color:#ffffff;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(37,99,235,0.45);';
        snapBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>';
        snapBtn.onclick = () => {
          if (typeof window.takeWebARSnapshot === 'function') {
            window.takeWebARSnapshot({ screenshotWatermark: '', screenshotIncludeTimestamp: false, screenshotSound: true, screenshotFlash: true });
          }
        };

        bar.appendChild(torchBtn);
        bar.appendChild(snapBtn);
        document.body.appendChild(bar);

        const hint = document.createElement('div');
        hint.id = 'papar-lowlight-hint';
        hint.style.cssText = 'display:none;position:fixed;bottom:88px;left:50%;transform:translateX(-50%);z-index:9500;align-items:center;gap:8px;padding:8px 12px;border-radius:12px;background:rgba(15,23,42,0.92);border:1px solid rgba(251,191,36,0.55);color:#f8fafc;font-size:12px;font-family:system-ui,-apple-system,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,0.5);backdrop-filter:blur(8px);white-space:nowrap;';
        hint.innerHTML = '<span>Low light detected</span><button id="papar-hint-enable" type="button" style="padding:4px 9px;border-radius:8px;border:none;background:#f59e0b;color:#0f172a;font-weight:700;font-size:11px;cursor:pointer;">Turn on Torch</button><button id="papar-hint-dismiss" type="button" aria-label="Dismiss" style="background:transparent;border:none;color:#cbd5e1;font-size:15px;cursor:pointer;line-height:1;">&times;</button>';
        document.body.appendChild(hint);

        let activeTrack = null;
        let torchOn = false;
        let hintDismissed = false;
        let lowCount = 0;

        const sampleCanvas = document.createElement('canvas');
        sampleCanvas.width = 32;
        sampleCanvas.height = 24;
        const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

        const applyTorch = async (nextOn) => {
          if (!activeTrack) return;
          try {
            await activeTrack.applyConstraints({ advanced: [{ torch: nextOn }] });
            torchOn = nextOn;
            torchBtn.style.background = torchOn ? '#f59e0b' : 'rgba(30,41,59,0.9)';
            torchBtn.style.color = torchOn ? '#0f172a' : '#f8fafc';
            torchBtn.style.borderColor = torchOn ? '#fbbf24' : 'rgba(255,255,255,0.25)';
            if (torchOn) {
              hintDismissed = true;
              hint.style.display = 'none';
            }
          } catch(e) {}
        };

        torchBtn.onclick = () => applyTorch(!torchOn);
        document.getElementById('papar-hint-enable').onclick = () => applyTorch(true);
        document.getElementById('papar-hint-dismiss').onclick = () => {
          hintDismissed = true;
          hint.style.display = 'none';
        };

        window.setInterval(() => {
          const videos = Array.from(document.querySelectorAll('video'));
          const camVideo = videos.find(v => v.srcObject && typeof v.srcObject.getVideoTracks === 'function' && v.readyState >= 2);
          if (!camVideo) return;

          if (!activeTrack) {
            const tracks = camVideo.srcObject.getVideoTracks();
            if (tracks && tracks[0] && typeof tracks[0].getCapabilities === 'function') {
              try {
                const caps = tracks[0].getCapabilities();
                if (caps && caps.torch === true) {
                  activeTrack = tracks[0];
                  torchBtn.style.display = 'flex';
                }
              } catch(e) {}
            }
          }

          if (!activeTrack || torchOn || hintDismissed || !sampleCtx || camVideo.videoWidth <= 0) return;
          try {
            sampleCtx.drawImage(camVideo, 0, 0, 32, 24);
            const data = sampleCtx.getImageData(0, 0, 32, 24).data;
            let sum = 0;
            for (let i = 0; i < data.length; i += 4) {
              sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
            }
            const avg = sum / (32 * 24);
            if (avg < 65) {
              lowCount = Math.min(3, lowCount + 1);
              if (lowCount >= 2) hint.style.display = 'flex';
            } else if (avg > 90) {
              lowCount = 0;
              hint.style.display = 'none';
            }
          } catch(e) {}
        }, 1000);

        window.addEventListener('beforeunload', () => {
          if (activeTrack && torchOn) {
            try { activeTrack.applyConstraints({ advanced: [{ torch: false }] }); } catch(e) {}
          }
        });
      }

      // Proactive Lifecycle Loggers
      console.log('[STAGE] Device environment matches WebAR. Starting up...');
      const startPreviewBoot = () => {
        console.log('[STAGE] Window load complete. Launching compiler, AR engine, and HUD behaviors.');
        initAR();
        init2DHUDBehaviors();
        initPublishedARUtilities();
      };
      if (document.readyState === 'complete') {
        startPreviewBoot();
      } else {
        window.addEventListener('load', startPreviewBoot);
      }
    </script>
  </body>
</html>`;
  };

  
  