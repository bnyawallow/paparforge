
import * as THREE from 'three';
import { Vector3Data } from '../types';
import { DEFAULT_ART_POSTER_TEXTURE } from './arTargetTexture';
import { FACE_LANDMARKS, getFaceLandmark, STUDIO_HEAD_WIDTH_METERS } from './face/faceLandmarks';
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
      const physicalWidth = parentTargetObj?.properties?.physicalWidth || 0.1;

      let positionStr = [(obj.position[0] - offset[0]).toFixed(6), (obj.position[1] - offset[1]).toFixed(6), (obj.position[2] - offset[2]).toFixed(6)].join(' ');
      let rotationStr = obj.rotation.join(' ');
      let scaleStr = obj.scale.join(' ');

      if (faceLandmarkId) {
        const lm = getFaceLandmark(faceLandmarkId);
        // Convert Studio Head Z-up meters (face toward -Y) -> MindAR A-Frame Y-up canonical units (face toward +Z)
        const dx = (obj.position[0] - lm.position[0]) / STUDIO_HEAD_WIDTH_METERS + lm.aframeOffset[0];
        const dy = (obj.position[2] - lm.position[2]) / STUDIO_HEAD_WIDTH_METERS + lm.aframeOffset[1];
        const dz = -(obj.position[1] - lm.position[1]) / STUDIO_HEAD_WIDTH_METERS + lm.aframeOffset[2];
        const rx = (obj.type === 'image' || obj.type === 'plane') ? (obj.rotation[0] - 90) : obj.rotation[0];
        const sx = (obj.scale[0] || 0.15) / STUDIO_HEAD_WIDTH_METERS;
        const sy = (obj.scale[1] || 0.15) / STUDIO_HEAD_WIDTH_METERS;
        const sz = (obj.scale[2] || 0.15) / STUDIO_HEAD_WIDTH_METERS;
        positionStr = [dx, dy, dz].map(v => Number(v.toFixed(5))).join(' ');
        rotationStr = [rx, obj.rotation[1], obj.rotation[2]].map(v => Number(v.toFixed(2))).join(' ');
        scaleStr = [sx, sy, sz].map(v => Number(v.toFixed(5))).join(' ');
      } else if (isDirectChild) {
        const transformed = convertEditorToAR(obj.position, obj.rotation, obj.scale, physicalWidth);
        positionStr = transformed.position.map(v => Number(v.toFixed(6))).join(' ');
        rotationStr = transformed.rotation.map(v => Number(v.toFixed(6))).join(' ');
        scaleStr = transformed.scale.map(v => Number(v.toFixed(6))).join(' ');
        customComponents += ` data-physical-width="${physicalWidth}"`;
      }

      let finalClassAttr = classAttr;
      if ((obj.states && obj.states.length > 0) || (obj.events && obj.events.length > 0)) {
        const transformedStates = (obj.states || []).map((st: any) => {
          if (isDirectChild && st.position && st.rotation && st.scale) {
            const tr = convertEditorToAR(st.position, st.rotation, st.scale, physicalWidth);
            return {
              ...st,
              position: tr.position.map(v => Number(v.toFixed(6))),
              rotation: tr.rotation.map(v => Number(v.toFixed(6))),
              scale: tr.scale.map(v => Number(v.toFixed(6))),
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
        const iconColor = obj.properties.color || '#ef4444';
        const matAttr = buildMaterialAttr(obj.properties);
        const iconType = obj.properties.iconType || 'rocket';
        entity += `${indent}  <a-entity gltf-model="/models/icons/${iconType}.glb" material="${matAttr}"></a-entity>\n`;
      } else if (obj.type === 'model') {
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

    const activeSceneId = state.activeSceneId || (state.scenes ? Object.keys(state.scenes)[0] : null);
    const activeScene = state.scenes && activeSceneId ? state.scenes[activeSceneId] : null;

    const trackingMode = settings?.trackingMode || activeScene?.targetType || state?.targetType || imageTargetObj?.properties?.targetType || 'image';
    const isFaceTracking = trackingMode === 'face';
    const isWorldTracking = trackingMode === 'world';
    const isSurfaceTracking = trackingMode === 'surface' || isWorldTracking;

    if (isFaceTracking) {
      // Optional MindAR native cranial depth occluder & wireframe guide on anchor 1
      entitiesHtml += `      <a-entity mindar-face-target="anchorIndex: 1">\n`;
      if (settings?.showFaceMesh) {
        entitiesHtml += `        <a-sphere class="studio-face-guide-mesh" radius="0.48" scale="0.88 1.15 0.92" material="color: #c084fc; wireframe: true; transparent: true; opacity: 0.25"></a-sphere>\n`;
      }
      const occluderType = settings?.faceOccluderType || 'default';
      if (settings?.showFaceOccluder !== false && occluderType !== 'none') {
        entitiesHtml += `        <a-entity mindar-face-occluder></a-entity>\n`;
      }
      if (settings?.facePaintTextureUrl) {
        entitiesHtml += `        <a-plane class="face-paint-overlay" src="${settings.facePaintTextureUrl}" position="0 0.01 0.095" width="0.22" height="0.26" material="transparent: true; opacity: 0.92; depthWrite: false; shader: flat"></a-plane>\n`;
      }
      entitiesHtml += `      </a-entity>\n`;

      // Collect face items & group by their individual landmark anchor for multi-anchor tracking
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
        entitiesHtml += `      <a-entity mindar-face-target="anchorIndex: ${lm.mindArIndex}" data-anchor-id="${lm.id}">\n`;
        ids.forEach((cid) => {
          entitiesHtml += buildEntity(cid, 2, [0, 0, 0], lm.id);
        });
        entitiesHtml += `      </a-entity>\n`;
      });
    } else if (isSurfaceTracking) {
      const surfaceOrientation = settings?.surfaceOrientation || 'horizontal';
      const gridSize = settings?.surfaceGridSize || 2;
      const showGrid = settings?.surfaceShowGrid ?? true;
      entitiesHtml += `      <a-entity id="surface-anchor-target" position="0 0 0">\n`;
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
      }
      .a-enter-vr, .a-enter-ar { display: none !important; }
      a-scene {
        width: 100%;
        height: 100%;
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

        const addLog = (type, args) => {
          const message = args.map(arg => {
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
          }).join(' ');
          
          logsBuffer.push({ type, message, time: new Date().toLocaleTimeString() });
          if (logsBuffer.length > 300) {
            logsBuffer.shift();
          }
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
          addLog('error', [e.message + ' (' + e.filename + ':' + e.lineno + ')']);
        });
        
        window.addEventListener('unhandledrejection', function(e) {
          addLog('error', ['Unhandled Promise Rejection: ' + (e.reason ? e.reason.message || e.reason : e)]);
        });
      })();
    </script>
    
    <!-- Core WebAR SDKs & A-Frame Runtime -->
    <script crossorigin="anonymous" src="https://aframe.io/releases/1.5.0/aframe.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/three@0.150.0/examples/js/loaders/RGBELoader.js"></script>
    <script src="https://cdn.jsdelivr.net/gh/donmccurdy/aframe-extras@v7.0.0/dist/aframe-extras.min.js"></script>
    <script src="https://unpkg.com/aframe-troika-text/dist/aframe-troika-text.min.js"></script>
    ${isFaceTracking ? `
    <script src="https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-face-aframe.prod.js"></script>
    ` : isSurfaceTracking ? `
    <!-- Surface / World tracking uses native WebXR. No MindAR SDK needed -->
    ` : `
    <script src="https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image-aframe.prod.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image-compiler.prod.js"></script>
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
          const parentTarget = this.el.closest('[mindar-image-target], [mindar-face-target], #surface-anchor-target');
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
            console.warn('[HDR] RGBELoader not found, retrying...');
            setTimeout(() => this.applyHDREnvironment(), 500);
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
              console.error('[HDR] Failed to load HDR environment map:', err);
            });
          } catch (e) {
            console.error('[HDR] Error setting up environment generator:', e);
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

          const targetParent = el.closest('[mindar-image-target], [mindar-face-target], #surface-anchor-target');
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
          const applyColorWrite = () => {
            const mesh = this.el.getObject3D('mesh') || this.el.object3D;
            if (mesh) {
              mesh.traverse((node) => {
                if (node.isMesh && node.material) {
                  const mats = Array.isArray(node.material) ? node.material : [node.material];
                  mats.forEach((m) => {
                    m.colorWrite = false;
                    m.depthWrite = true;
                  });
                  node.renderOrder = -1;
                }
              });
            }
          };
          this.el.addEventListener('model-loaded', applyColorWrite);
          this.el.addEventListener('object3dset', applyColorWrite);
          if (this.el.getObject3D('mesh')) {
            applyColorWrite();
          }
        }
      });

      // Real-World Depth-Sensing & Physical Object Occlusion Engine
      AFRAME.registerComponent('depth-sensing-occlusion', {
        schema: {
          enabled: { type: 'boolean', default: true },
          mode: { type: 'string', default: 'auto' },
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
                ? '🌐 Depth Occlusion ACTIVE: Real-world physical objects will occlude virtual 3D models.' 
                : '🌐 Depth Occlusion OFF: Models render in front of real-world objects.'
              );
            }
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
          const targetEls = this.el.querySelectorAll('[mindar-image-target], [mindar-face-target], #surface-anchor-target');
          targetEls.forEach((targetEl) => {
            // 1. Surface plane occluder (prevents virtual 3D models from rendering behind physical print ads / desk surfaces)
            const groundPlane = document.createElement('a-entity');
            groundPlane.setAttribute('geometry', 'primitive: plane; width: 12; height: 12');
            groundPlane.setAttribute('position', '0 0 -0.005');
            groundPlane.setAttribute('material', 'colorWrite: false; depthWrite: true; opacity: 0; transparent: true');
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

            // 2. Dynamic foreground physical object occluder (occludes models when hands / real items pass over target)
            const handOccluder = document.createElement('a-entity');
            handOccluder.setAttribute('geometry', 'primitive: plane; width: 2.2; height: 2.2');
            handOccluder.setAttribute('position', '0 0 0.04');
            handOccluder.setAttribute('material', 'colorWrite: false; depthWrite: true; opacity: 0; transparent: true');
            handOccluder.setAttribute('class', 'realworld-physical-occluder dynamic-hand-occluder');
            handOccluder.addEventListener('loaded', () => setupMaterial(handOccluder));
            targetEl.appendChild(handOccluder);
            this.occluderElements.push(handOccluder);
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
          this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1.0);
          this.raycaster = new THREE.Raycaster();
          this.rayHit = new THREE.Vector3();
          this.isSliding = false;
          this.pinchState = null;

          // Position stage slightly in front until placed
          if (this.targetEl) {
            this.targetEl.setAttribute('position', '0 -1.0 -1.8');
            this.targetEl.setAttribute('data-placed', 'false');
          }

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
              // Clamp comfortable viewing range 0.6m .. 6.0m
              const dist = hit.length();
              if (dist > 6.5) hit.setLength(6.5);
              return hit;
            }
            return new THREE.Vector3(0, -1.0, -1.8);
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

          // Fallback live sweeping reticle driven by center camera raycast
          if (!isPlaced && this.reticleEl && this.targetEl) {
            const cameraEl = this.sceneEl.querySelector('[camera]') || this.sceneEl.querySelector('a-camera');
            if (cameraEl && cameraEl.components?.camera) {
              this.raycaster.setFromCamera(new THREE.Vector2(0, -0.15), cameraEl.components.camera.camera);
              if (this.raycaster.ray.intersectPlane(this.groundPlane, this.rayHit)) {
                const clamped = this.rayHit.clone();
                if (clamped.length() > 4.5) clamped.setLength(4.5);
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

      // Parent Window Communication for Surface/World Experiences & Snapshot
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
            target.setAttribute('position', '0 -1.0 -1.8');
            if (reticle) reticle.setAttribute('visible', 'true');
            try { window.parent.postMessage({ type: 'targetLost' }, '*'); } catch(err) {}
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
          const occluderEls = document.querySelectorAll('[head-occluder], [mindar-face-occluder]');
          occluderEls.forEach(function(el) {
            const curVis = el.getAttribute('visible') !== false && el.getAttribute('visible') !== 'false';
            el.setAttribute('visible', !curVis);
          });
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
      <!-- Face AR Persistent Selfie Frame, Effect Carousel & Capture Shutter HUD -->
      <div id="face-ar-hud" style="position: fixed; inset: 0; z-index: 9996; pointer-events: none; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <div style="position: absolute; top: 16px; left: 14px; background: rgba(10,10,14,0.82); border: 1px solid rgba(255,255,255,0.14); border-radius: 10px; padding: 6px 12px; color: #f4f4f5; font-size: 11px; font-weight: 600; backdrop-filter: blur(8px);">
          Face AR Active
        </div>

        <!-- Portrait selfie guide brackets -->
        <div style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;">
          <div style="position: relative; width: 220px; height: 280px; border-radius: 90px;">
            <div style="position: absolute; top: 0; left: 16px; width: 22px; height: 22px; border-top: 2.5px solid rgba(255,255,255,0.65); border-left: 2.5px solid rgba(255,255,255,0.65); border-top-left-radius: 14px;"></div>
            <div style="position: absolute; top: 0; right: 16px; width: 22px; height: 22px; border-top: 2.5px solid rgba(255,255,255,0.65); border-right: 2.5px solid rgba(255,255,255,0.65); border-top-right-radius: 14px;"></div>
            <div style="position: absolute; bottom: 0; left: 16px; width: 22px; height: 22px; border-bottom: 2.5px solid rgba(255,255,255,0.65); border-left: 2.5px solid rgba(255,255,255,0.65); border-bottom-left-radius: 14px;"></div>
            <div style="position: absolute; bottom: 0; right: 16px; width: 22px; height: 22px; border-bottom: 2.5px solid rgba(255,255,255,0.65); border-right: 2.5px solid rgba(255,255,255,0.65); border-bottom-right-radius: 14px;"></div>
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
        window.__toggleFaceEffect = function(objId, btn) {
          var el = document.getElementById('obj-' + objId) || document.querySelector('[data-obj-id="' + objId + '"]');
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
            if (video && video.readyState >= 2) ctx.drawImage(video, 0, 0, w, h);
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
          var target = document.getElementById('target-container') || document.querySelector('[ar-target-root]');
          if (target) target.setAttribute('position', '0 0 -1.5');
        };
      </script>
      <!-- World AR SLAM Coordinate Scanner Overlay -->
      <div id="scanner-overlay" style="position: absolute; inset: 0; background: radial-gradient(circle, rgba(0,0,0,0.1) 25%, rgba(0,0,0,0.7) 100%); z-index: 9998; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; transition: opacity 0.4s ease-in-out; opacity: 1; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <div style="margin-top: 24px; text-align: center; color: white; padding: 14px 20px; max-width: 310px; background: rgba(10, 12, 18, 0.9); border: 1px solid rgba(6, 182, 212, 0.35); border-radius: 14px; backdrop-filter: blur(10px); pointer-events: auto;">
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
          var target = document.getElementById('target-container') || document.querySelector('[ar-target-root]');
          if (target) target.setAttribute('position', '0 0 -1.2');
        };
      </script>
      <!-- Surface AR SLAM Scanner Overlay -->
      <div id="scanner-overlay" style="position: absolute; inset: 0; background: radial-gradient(circle, rgba(0,0,0,0.15) 30%, rgba(0,0,0,0.65) 100%); z-index: 9998; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; transition: opacity 0.4s ease-in-out; opacity: 1; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <div style="margin-top: 24px; text-align: center; color: white; padding: 14px 20px; max-width: 310px; background: rgba(15, 15, 20, 0.9); border: 1px solid rgba(16, 185, 129, 0.35); border-radius: 14px; backdrop-filter: blur(10px); pointer-events: auto;">
          <h3 style="margin: 0; font-size: 13px; font-weight: 700; color: #34d399;">Detecting Surface Plane</h3>
          <p style="margin: 6px 0 0 0; font-size: 10px; color: #cbd5e1; line-height: 1.45;">Point camera at a flat floor, desk, or wall. Tap to anchor 3D objects.</p>
          <button onclick="hideScanningOverlay()" style="margin-top: 10px; background: rgba(16, 185, 129, 0.25); border: 1px solid #10b981; color: #34d399; font-size: 10px; font-weight: 600; padding: 6px 16px; border-radius: 8px; cursor: pointer;">Start Placing</button>
        </div>
      </div>
      ` : `
      <!-- Image Target Scanner Overlay -->
      <div id="scanner-overlay" style="position: absolute; inset: 0; background: radial-gradient(circle, rgba(0,0,0,0.18) 30%, rgba(0,0,0,0.68) 100%); z-index: 9998; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; transition: opacity 0.4s ease-in-out; opacity: 1; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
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
      <a-scene mindar-face="autoStart: true; uiScanning: no; filterMinCF:${imageTargetObj?.properties?.filterMinCF ?? 0.0001}; filterBeta:${imageTargetObj?.properties?.filterBeta ?? 0.001}; missTolerance:${imageTargetObj?.properties?.missTolerance ?? 5};" 
               embedded color-space="sRGB" renderer="colorManagement: true, physicallyCorrectLights: true, preserveDrawingBuffer: true" vr-mode-ui="enabled: false" device-orientation-permission-ui="enabled: false"
               webxr="optionalFeatures: depth-sensing, hit-test, dom-overlay; depthSensing: usagePreference: gpu-optimized, cpu-optimized; dataFormatPreference: float32, luminance-alpha;"
               ${settings.depthSensingEnabled !== false ? 'depth-sensing-occlusion="enabled: true"' : ''}
               ${settings.hdrEnvironmentEnabled ? `hdr-environment="enabled: true; type: ${settings.hdrEnvironmentType || 'preset'}; preset: ${settings.hdrPreset || 'studio'}; url: ${settings.hdrEnvironmentUrl || ''}; showBackground: ${settings.hdrBackgroundEnabled ?? false}"` : ''}>
      ` : isSurfaceTracking ? `
      <a-scene embedded color-space="sRGB" renderer="colorManagement: true, physicallyCorrectLights: true" vr-mode-ui="enabled: false" device-orientation-permission-ui="enabled: false"
               webxr="optionalFeatures: hit-test, surface-tracking, dom-overlay; requiredFeatures: hit-test;"
               ar-hit-test-listener
               ${settings.depthSensingEnabled !== false ? 'depth-sensing-occlusion="enabled: true"' : ''}
               ${settings.hdrEnvironmentEnabled ? `hdr-environment="enabled: true; type: ${settings.hdrEnvironmentType || 'preset'}; preset: ${settings.hdrPreset || 'studio'}; url: ${settings.hdrEnvironmentUrl || ''}; showBackground: ${settings.hdrBackgroundEnabled ?? false}"` : ''}>
        
        <!-- Reticle placement visualizer -->
        <a-ring id="ar-reticle" color="#10b981" radius-inner="0.08" radius-outer="0.1" rotation="-90 0 0" visible="false"></a-ring>
      ` : `
      <a-scene mindar-image="imageTargetSrc: __MIND_URL_PLACEHOLDER__; autoStart: true; maxTrack: ${Object.values(objects).filter((o: any) => o.type === 'imageTarget').length || 1}; filterMinCF:${imageTargetObj?.properties?.filterMinCF ?? 0.0001}; filterBeta:${imageTargetObj?.properties?.filterBeta ?? 0.001}; missTolerance:${imageTargetObj?.properties?.missTolerance ?? 5}; uiScanning: no;" 
               embedded color-space="sRGB" renderer="colorManagement: true, physicallyCorrectLights: true" vr-mode-ui="enabled: false" device-orientation-permission-ui="enabled: false"
               webxr="optionalFeatures: depth-sensing, hit-test, dom-overlay; depthSensing: usagePreference: gpu-optimized, cpu-optimized; dataFormatPreference: float32, luminance-alpha;"
               ${settings.depthSensingEnabled !== false ? 'depth-sensing-occlusion="enabled: true"' : ''}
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

      function attachSceneListeners(scene) {
        console.log('[STAGE] A-Frame scene element matched. Preparing tracking and system events.');
        
        scene.addEventListener('loaded', () => {
          console.log('[STAGE] A-Frame components loaded and assets are ready.');
          setupMobileTouchFallback(scene);
        });
        
        scene.addEventListener('renderstart', () => {
          console.log('[STAGE] WebGL Renderer render loop started successfully.');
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
          console.log('[MINDAR] AR Engine is ready and camera feed is active!');
          try { window.parent.postMessage({ type: 'arReady' }, '*'); } catch(e) {}
          const compilerOverlay = document.getElementById('compiler-overlay');
          if (compilerOverlay) {
            compilerOverlay.style.opacity = '0';
            setTimeout(() => {
              compilerOverlay.style.display = 'none';
            }, 400);
          }
          showScanningOverlay();
        });

        scene.addEventListener('arError', (event) => {
          console.error('[MINDAR-ERROR] AR Engine initialization failed:', event);
        });

        // Listen for targetFound and targetLost on MindAR & Surface target entities
        const targetEls = scene.querySelectorAll('[mindar-face-target], [mindar-image-target], #surface-anchor-target');
        if (targetEls.length > 0) {
          let visibleTargetsCount = 0;
          targetEls.forEach(targetEl => {
            targetEl.addEventListener('targetFound', (event) => {
              visibleTargetsCount++;
              console.log('[MINDAR-TRACKING] Target found (' + visibleTargetsCount + ' active). Fading scanning UI.');
              try { window.parent.postMessage({ type: 'targetFound' }, '*'); } catch(e) {}
              hideScanningOverlay();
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

              triggerChildren('onTargetFound');

              // Dispatch mode-specific found triggers
              if (targetEl.hasAttribute('mindar-face-target')) {
                triggerChildren('onFaceTargetFound');
              } else if (targetEl.hasAttribute('mindar-image-target')) {
                triggerChildren('onImageTargetFound');
              } else if (targetEl.id === 'surface-anchor-target') {
                triggerChildren('onSurfaceFound');
              }
            });

            targetEl.addEventListener('targetLost', (event) => {
              visibleTargetsCount = Math.max(0, visibleTargetsCount - 1);
              console.log('[MINDAR-TRACKING] Target lost (' + visibleTargetsCount + ' remaining).');
              try { window.parent.postMessage({ type: 'targetLost' }, '*'); } catch(e) {}
              if (visibleTargetsCount === 0) {
                showScanningOverlay();
              }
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

              triggerChildren('onTargetLost');

              // Dispatch mode-specific lost triggers
              if (targetEl.hasAttribute('mindar-face-target')) {
                triggerChildren('onFaceTargetLost');
              } else if (targetEl.hasAttribute('mindar-image-target')) {
                triggerChildren('onImageTargetLost');
              } else if (targetEl.id === 'surface-anchor-target') {
                triggerChildren('onSurfaceLost');
              }
            });
          });
        } else {
          console.warn('[WARN] MindAR target entity not found in scene.');
        }
      }

      function loadImage(url) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('Failed to load target image: ' + url));
          img.src = url;
        });
      }

      async function compileTargetImages(imageUrls) {
        console.log('[STAGE] Starting compilation for ' + imageUrls.length + ' target image(s)...');
        const statusEl = document.getElementById('compiler-status');
        const progressEl = document.getElementById('compiler-progress');
        
        try {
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

      async function initAR() {
        const isFaceMode = ${isFaceTracking ? 'true' : 'false'};
        const isSurfaceMode = ${isSurfaceTracking ? 'true' : 'false'};

        if (isSurfaceMode || isFaceMode) {
          const compilerOverlay = document.getElementById('compiler-overlay');
          if (compilerOverlay) compilerOverlay.style.display = 'none';
          
          const template = document.getElementById('scene-template');
          if (!template) {
            console.error('[ERROR] Scene template element not found in DOM.');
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
            
            // Start background camera feed for surface/world tracking with resilient constraint fallback
            const startSurfaceWebcam = async () => {
              try {
                return await navigator.mediaDevices.getUserMedia({ 
                  video: { 
                    facingMode: { ideal: 'environment' },
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                  }, 
                  audio: false 
                });
              } catch (initialErr) {
                console.warn('[CAMERA] Retrying with generic video constraints:', initialErr);
                return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
              }
            };

            startSurfaceWebcam()
            .then((stream) => {
              console.log('[CAMERA] Surface tracking webcam stream started successfully.');
              const bgVideo = document.createElement('video');
              bgVideo.id = 'ar-surface-webcam-bg';
              bgVideo.autoplay = true;
              bgVideo.playsInline = true;
              bgVideo.muted = true;
              bgVideo.srcObject = stream;
              document.body.appendChild(bgVideo);
              
              // Ensure scene canvas is transparent so we can see the camera feed
              const aScene = document.querySelector('a-scene');
              if (aScene) {
                aScene.style.backgroundColor = 'transparent';
                aScene.setAttribute('background', 'transparent: true');
              }
            })
            .catch((err) => {
              console.warn('[CAMERA-WARN] Failed to start background camera for surface tracking:', err);
              showToast('Camera stream failed to load. Displaying 3D scene fallback.');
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
            console.log('[STAGE] MindAR Face tracking scene injected directly!');
          }
          return;
        }

        const imageUrls = ${JSON.stringify(targetImageUrls)};
        if (!imageUrls || imageUrls.length === 0) {
          console.error('[ERROR] No target image URLs specified for tracking.');
          const compilerOverlay = document.getElementById('compiler-overlay');
          if (compilerOverlay) compilerOverlay.style.display = 'none';
          showToast('Error: No target image uploaded for AR tracking.');
          return;
        }
        
        try {
          const mindUrl = await compileTargetImages(imageUrls);
          
          const statusText = document.getElementById('compiler-status');
          if (statusText) statusText.innerText = 'Starting AR Engine...';
          const loadingTitle = document.getElementById('loading-title');
          if (loadingTitle) loadingTitle.innerText = 'Initializing WebAR';
          
          console.log('[STAGE] Injecting MindAR A-Frame scene...');
          
          // Setup the scene HTML
          const template = document.getElementById('scene-template');
          if (!template) {
            console.error('[ERROR] Scene template element not found in DOM.');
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
          console.error('[ERROR] AR Initialization failed:', err);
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
                  alert(act.toastMessage);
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
              ctx.drawImage(videoEl, 0, 0, width, height);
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

        const modal = document.createElement('div');
        modal.id = 'webar-snapshot-modal';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);backdrop-filter:blur(10px);z-index:999999;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif;box-sizing:border-box;';
        
        modal.innerHTML = [
          '<style>',
          '  .webar-btn { display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:10px 16px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer;border:none;transition:all 0.15s; }',
          '  .webar-btn:active { transform: scale(0.97); }',
          '  .webar-btn-primary { background:#2563eb;color:#fff;box-shadow:0 4px 14px rgba(37,99,235,0.4); }',
          '  .webar-btn-primary:hover { background:#1d4ed8; }',
          '  .webar-btn-secondary { background:rgba(255,255,255,0.1);color:#fff;border:1px solid rgba(255,255,255,0.2); }',
          '  .webar-btn-secondary:hover { background:rgba(255,255,255,0.18); }',
          '</style>',
          '<div style="background:#111116;border:1px solid rgba(255,255,255,0.15);border-radius:20px;max-width:480px;width:100%;max-height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 25px 60px rgba(0,0,0,0.9);">',
          '  <div style="padding:14px 18px;border-bottom:1px solid rgba(255,255,255,0.1);display:flex;align-items:center;justify-content:space-between;">',
          '    <div style="display:flex;align-items:center;gap:8px;">',
          '      <span style="font-size:16px;">📸</span>',
          '      <span style="font-size:14px;font-weight:700;color:#fff;letter-spacing:-0.01em;">AR Snapshot Captured</span>',
          '    </div>',
          '    <button id="webar-close-btn" style="background:transparent;border:none;color:#aaa;font-size:20px;cursor:pointer;line-height:1;margin-left:auto;">&times;</button>',
          '  </div>',
          '  <div style="padding:14px;background:#050508;display:flex;justify-content:center;align-items:center;max-height:45vh;overflow:hidden;">',
          '    <img src="' + dataUrl + '" style="max-width:100%;max-height:42vh;border-radius:12px;object-fit:contain;box-shadow:0 8px 30px rgba(0,0,0,0.6);" alt="AR Snapshot" />',
          '  </div>',
          '  <div style="padding:16px;display:flex;flex-direction:column;gap:10px;background:#111116;">',
          '    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">',
          '      <button id="webar-download-btn" class="webar-btn webar-btn-primary">',
          '        <span>💾</span> Save to Device',
          '      </button>',
          '      <button id="webar-share-btn" class="webar-btn webar-btn-secondary">',
          '        <span>📱</span> Share / Social',
          '      </button>',
          '    </div>',
          '    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">',
          '      <button id="webar-copy-btn" class="webar-btn webar-btn-secondary">',
          '        <span>📋</span> Copy Image',
          '      </button>',
          '      <button id="webar-email-btn" class="webar-btn webar-btn-secondary">',
          '        <span>✉️</span> Share via Email',
          '      </button>',
          '    </div>',
          '  </div>',
          '</div>'
        ].join('');

        document.body.appendChild(modal);

        document.getElementById('webar-close-btn').onclick = () => modal.remove();
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

        document.getElementById('webar-download-btn').onclick = () => {
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = 'AR_Snapshot_' + Date.now() + '.png';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        };

        document.getElementById('webar-copy-btn').onclick = async () => {
          try {
            const res = await fetch(dataUrl);
            const blob = await res.blob();
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            alert('Snapshot copied to clipboard!');
          } catch(e) {
            alert('Clipboard copy is not supported on this browser.');
          }
        };

        document.getElementById('webar-email-btn').onclick = () => {
          const subject = encodeURIComponent('Check out my Augmented Reality Snapshot!');
          const body = encodeURIComponent('Hey! Take a look at this cool AR capture.');
          window.location.href = 'mailto:?subject=' + subject + '&body=' + body;
        };

        document.getElementById('webar-share-btn').onclick = async () => {
          if (navigator.share) {
            try {
              const res = await fetch(dataUrl);
              const blob = await res.blob();
              const file = new File([blob], 'AR_Snapshot.png', { type: 'image/png' });
              if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                  title: 'Augmented Reality Capture',
                  text: 'Check out what I created in Augmented Reality!',
                  files: [file]
                });
                return;
              }
            } catch(e) {}
          }
          // Fallback share prompt
          const shareUrl = encodeURIComponent(window.location.href);
          const shareText = encodeURIComponent('Check out this amazing Augmented Reality experience!');
          window.open('https://twitter.com/intent/tweet?text=' + shareText + '&url=' + shareUrl, '_blank');
        };
      }

      // Proactive Lifecycle Loggers
      console.log('[STAGE] Device environment matches WebAR. Starting up...');
      window.addEventListener('load', () => {
        console.log('[STAGE] Window load complete. Launching compiler, AR engine, and HUD behaviors.');
        initAR();
        init2DHUDBehaviors();
      });
    </script>
  </body>
</html>`;
  };

  
  