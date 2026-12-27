import React, { useEffect, useRef } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import { useEditorStore } from '../../store/useEditorStore';
import * as THREE from 'three';

export function CameraController({ 
  activeAxisView, 
  axisUpdateId, 
  orbitControlsRef, 
  onResetTo3D 
}: { 
  activeAxisView: string; 
  axisUpdateId: number; 
  orbitControlsRef: React.RefObject<any>; 
  onResetTo3D?: () => void; 
}) {
  const { camera, scene, gl } = useThree();

  const isAnimatingRef = useRef(false);
  const animStartTimeRef = useRef(0);
  const animDuration = 0.35; // 350ms smooth transition
  const startPosRef = useRef(new THREE.Vector3());
  const targetPosRef = useRef(new THREE.Vector3());
  const startTargetRef = useRef(new THREE.Vector3());
  const targetLookRef = useRef(new THREE.Vector3());
  const startUpRef = useRef(new THREE.Vector3(0, 0, 1));
  const targetUpRef = useRef(new THREE.Vector3(0, 0, 1));
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const rightMouseHeldRef = useRef(false);
  const altKeyHeldRef = useRef(false);
  const saveDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Helper to apply smooth zoom factor around current target
  const applyZoomFactor = (factor: number) => {
    const controls = orbitControlsRef.current;
    if (!controls) return;
    const target = controls.target || new THREE.Vector3(0, 0, 0);

    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
      const orthoCam = camera as THREE.OrthographicCamera;
      orthoCam.zoom = Math.max(4, Math.min(2000, orthoCam.zoom / factor));
      orthoCam.updateProjectionMatrix();
    } else {
      const offset = camera.position.clone().sub(target);
      const currentDist = offset.length();
      if (currentDist > 0.0001) {
        const nextDist = Math.max(0.18, Math.min(200, currentDist * factor));
        offset.setLength(nextDist);
        camera.position.copy(target).add(offset);
      }
    }
    controls.update();
  };

  // Helper to pan camera + target in camera screen-space
  const applyScreenPan = (deltaX: number, deltaY: number) => {
    const controls = orbitControlsRef.current;
    if (!controls) return;
    const target = controls.target || new THREE.Vector3(0, 0, 0);

    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();

    let panScale = 0.003;
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
      const orthoCam = camera as THREE.OrthographicCamera;
      panScale = 1 / Math.max(10, orthoCam.zoom);
    } else {
      const dist = Math.max(0.3, camera.position.distanceTo(target));
      panScale = dist * 0.00145;
    }

    const move = new THREE.Vector3()
      .addScaledVector(right, deltaX * panScale)
      .addScaledVector(up, -deltaY * panScale);

    camera.position.add(move);
    target.add(move);
    controls.update();
  };

  // Function to initiate smooth camera transition
  const transitionTo = (
    destPos: THREE.Vector3, 
    destTarget: THREE.Vector3,
    destUp: THREE.Vector3 = new THREE.Vector3(0, 0, 1)
  ) => {
    startPosRef.current.copy(camera.position);
    targetPosRef.current.copy(destPos);
    startUpRef.current.copy(camera.up);
    targetUpRef.current.copy(destUp);
    
    if (orbitControlsRef.current?.target) {
      startTargetRef.current.copy(orbitControlsRef.current.target);
    } else {
      startTargetRef.current.set(0, 0, 0);
    }
    targetLookRef.current.copy(destTarget);

    animStartTimeRef.current = performance.now();
    isAnimatingRef.current = true;
  };

  const activeSceneId = useEditorStore((state) => state.activeSceneId);
  const currentScene = useEditorStore((state) => state.scenes[activeSceneId]);
  const trackingMode = useEditorStore((state) => state.settings.trackingMode);
  const lastActiveSceneIdRef = useRef<string | null>(null);
  const lastTrackingModeRef = useRef<string | null>(null);

  // Restore camera position when scene is opened, closed & re-opened, or switched
  useEffect(() => {
    if (!orbitControlsRef.current) return;
    if (lastActiveSceneIdRef.current !== activeSceneId) {
      lastActiveSceneIdRef.current = activeSceneId;

      if (trackingMode === 'face') {
        const hasValidFaceCam =
          currentScene?.cameraPosition &&
          currentScene?.cameraTarget &&
          new THREE.Vector3(...currentScene.cameraPosition).length() < 1.35;
        if (hasValidFaceCam && currentScene?.cameraPosition && currentScene?.cameraTarget) {
          onResetTo3D?.();
          transitionTo(
            new THREE.Vector3(...currentScene.cameraPosition),
            new THREE.Vector3(...currentScene.cameraTarget),
            new THREE.Vector3(0, 0, 1)
          );
        } else {
          onResetTo3D?.();
          transitionTo(new THREE.Vector3(0, -0.48, 0.01), new THREE.Vector3(0, 0, -0.005), new THREE.Vector3(0, 0, 1));
        }
        return;
      }

      if (currentScene?.cameraPosition && currentScene?.cameraTarget) {
        const [px, py, pz] = currentScene.cameraPosition;
        const [tx, ty, tz] = currentScene.cameraTarget;
        if (
          Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz) &&
          Number.isFinite(tx) && Number.isFinite(ty) && Number.isFinite(tz)
        ) {
          const destPos = new THREE.Vector3(px, py, pz);
          const destTarget = new THREE.Vector3(tx, ty, tz);
          onResetTo3D?.();
          transitionTo(destPos, destTarget, new THREE.Vector3(0, 0, 1));
        }
      }
    }
  }, [activeSceneId, currentScene?.cameraPosition, currentScene?.cameraTarget, trackingMode, orbitControlsRef, onResetTo3D]);

  // Auto-frame viewport smoothly when trackingMode switches (e.g. Image/Surface -> Face portrait bust)
  useEffect(() => {
    if (!orbitControlsRef.current) return;
    if (lastTrackingModeRef.current === trackingMode) return;
    const prevMode = lastTrackingModeRef.current;
    lastTrackingModeRef.current = trackingMode;

    if (trackingMode === 'face') {
      const distFromOrigin = camera.position.length();
      if (prevMode !== null || distFromOrigin > 1.35) {
        onResetTo3D?.();
        transitionTo(new THREE.Vector3(0, -0.48, 0.01), new THREE.Vector3(0, 0, -0.005), new THREE.Vector3(0, 0, 1));
      }
    } else if (prevMode === 'face' || (prevMode !== null && camera.position.length() < 1.1)) {
      onResetTo3D?.();
      if (trackingMode === 'surface' || trackingMode === 'world') {
        transitionTo(new THREE.Vector3(0, -3.2, 2.2), new THREE.Vector3(0, 0, 0.35), new THREE.Vector3(0, 0, 1));
      } else {
        transitionTo(new THREE.Vector3(0, -4, 4), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1));
      }
    }
  }, [trackingMode, camera, orbitControlsRef, onResetTo3D]);

  // Trackpad two-finger pan & pinch-to-zoom capture router on WebGL canvas
  useEffect(() => {
    const domEl = gl?.domElement;
    if (!domEl) return;

    const scheduleSave = () => {
      if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
      saveDebounceRef.current = setTimeout(() => {
        const controls = orbitControlsRef.current;
        if (!controls) return;
        const pos = camera.position;
        const target = controls.target || new THREE.Vector3(0, 0, 0);
        const sceneId = useEditorStore.getState().activeSceneId;
        if (sceneId && Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z)) {
          useEditorStore.getState().updateSceneCamera(
            sceneId,
            [Number(pos.x.toFixed(3)), Number(pos.y.toFixed(3)), Number(pos.z.toFixed(3))],
            [Number(target.x.toFixed(3)), Number(target.y.toFixed(3)), Number(target.z.toFixed(3))]
          );
        }
      }, 250);
    };

    const handleWheel = (e: WheelEvent) => {
      const state = useEditorStore.getState();
      if (state.cameraOrbitLocked || state.isDraggableDragging) return;
      const navMode = state.viewportNavMode;

      // Trackpad pinch gestures emit ctrlKey: true across browsers
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        isAnimatingRef.current = false;
        const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
        applyZoomFactor(Math.exp(clampedDelta * 0.008));
        scheduleSave();
        return;
      }

      if (navMode === 'trackpad' || navMode === 'fly') {
        e.preventDefault();
        e.stopImmediatePropagation();
        isAnimatingRef.current = false;
        // Normalize line-mode wheel deltas
        const mult = e.deltaMode === 1 ? 18 : 1;
        applyScreenPan(e.deltaX * mult, e.deltaY * mult);
        scheduleSave();
      } else if (e.shiftKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        isAnimatingRef.current = false;
        const mult = e.deltaMode === 1 ? 18 : 1;
        applyScreenPan(e.deltaX * mult, e.deltaY * mult);
        scheduleSave();
      }
    };

    domEl.addEventListener('wheel', handleWheel, { passive: false, capture: true });
    return () => {
      domEl.removeEventListener('wheel', handleWheel, { capture: true } as any);
      if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    };
  }, [gl, camera, orbitControlsRef]);

  // Keyboard flight & pointer navigation hold state
  useEffect(() => {
    const isEditableFocused = () => {
      const activeEl = document.activeElement;
      if (!activeEl) return false;
      const tag = activeEl.tagName.toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeEl.hasAttribute('contenteditable');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableFocused()) {
        pressedKeysRef.current.clear();
        return;
      }
      if (e.altKey) altKeyHeldRef.current = true;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown'].includes(k)) {
        pressedKeysRef.current.add(k);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!e.altKey) altKeyHeldRef.current = false;
      pressedKeysRef.current.delete(e.key.toLowerCase());
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2) rightMouseHeldRef.current = true;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 2) rightMouseHeldRef.current = false;
    };

    const onBlur = () => {
      pressedKeysRef.current.clear();
      rightMouseHeldRef.current = false;
      altKeyHeldRef.current = false;
    };

    const onZoomStep = (ev: Event) => {
      const custom = ev as CustomEvent<{ direction: 'in' | 'out' }>;
      isAnimatingRef.current = false;
      applyZoomFactor(custom.detail?.direction === 'in' ? 0.82 : 1.22);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('trigger-zoom-step', onZoomStep);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('trigger-zoom-step', onZoomStep);
    };
  }, [camera, orbitControlsRef]);

  // Persist camera position & target whenever user finishes moving, orbiting, panning, or zooming
  useEffect(() => {
    const controls = orbitControlsRef.current;
    if (!controls) return;

    let timeoutId: any = null;

    const saveCameraState = () => {
      if (isAnimatingRef.current) return;
      const pos = camera.position;
      const target = controls.target || new THREE.Vector3(0, 0, 0);
      const sceneId = useEditorStore.getState().activeSceneId;
      if (sceneId && Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z)) {
        useEditorStore.getState().updateSceneCamera(
          sceneId,
          [Number(pos.x.toFixed(3)), Number(pos.y.toFixed(3)), Number(pos.z.toFixed(3))],
          [Number(target.x.toFixed(3)), Number(target.y.toFixed(3)), Number(target.z.toFixed(3))]
        );
      }
    };

    const onControlsChange = () => {
      if (isAnimatingRef.current) return;
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(saveCameraState, 250);
    };

    controls.addEventListener('end', saveCameraState);
    controls.addEventListener('change', onControlsChange);

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      saveCameraState();
      controls.removeEventListener('end', saveCameraState);
      controls.removeEventListener('change', onControlsChange);
    };
  }, [orbitControlsRef, camera]);

  // Listen to activeAxisView and axisUpdateId changes
  useEffect(() => {
    if (!orbitControlsRef.current) return;
    const isFace = useEditorStore.getState().settings.trackingMode === 'face';
    const currentTarget = orbitControlsRef.current.target 
      ? orbitControlsRef.current.target.clone() 
      : new THREE.Vector3(0, 0, isFace ? 0.02 : 0);
    const dist = isFace
      ? Math.max(0.45, Math.min(2.2, camera.position.distanceTo(currentTarget) || 0.6))
      : Math.max(2, Math.min(25, camera.position.distanceTo(currentTarget) || 5));

    const destPos = new THREE.Vector3();
    const destTarget = currentTarget.clone();
    const destUp = new THREE.Vector3(0, 0, 1);

    switch (activeAxisView) {
      case 'Z':
      case 'Top':
        // Top view looking straight down +Z. Camera up points along +Y
        destPos.set(currentTarget.x, currentTarget.y, currentTarget.z + dist);
        destUp.set(0, 1, 0);
        break;
      case '-Z':
      case 'Bottom':
        // Bottom view looking straight up -Z. Camera up points along -Y
        destPos.set(currentTarget.x, currentTarget.y, currentTarget.z - dist);
        destUp.set(0, -1, 0);
        break;
      case 'Y':
      case 'Front':
        // Front view looking along +Y in Z-up system
        destPos.set(currentTarget.x, currentTarget.y - dist, currentTarget.z);
        destUp.set(0, 0, 1);
        break;
      case '-Y':
      case 'Back':
        // Back view looking along -Y
        destPos.set(currentTarget.x, currentTarget.y + dist, currentTarget.z);
        destUp.set(0, 0, 1);
        break;
      case 'X':
      case 'Right':
      case 'Side':
        // Right / Side view looking along +X
        destPos.set(currentTarget.x + dist, currentTarget.y, currentTarget.z);
        destUp.set(0, 0, 1);
        break;
      case '-X':
      case 'Left':
        // Left view looking along -X
        destPos.set(currentTarget.x - dist, currentTarget.y, currentTarget.z);
        destUp.set(0, 0, 1);
        break;
      case 'Isometric':
      case 'ISO':
      case '3D':
      default:
        // 3D Perspective Isometric view
        const d = dist * 0.577;
        destPos.set(currentTarget.x + d, currentTarget.y - d, currentTarget.z + d);
        destUp.set(0, 0, 1);
        break;
    }

    transitionTo(destPos, destTarget, destUp);
  }, [activeAxisView, axisUpdateId, camera, orbitControlsRef]);

  // Frame selected object or reset camera handlers
  useEffect(() => {
    const handleFrameSelected = () => {
      if (!orbitControlsRef.current) return;
      const selectedObjectId = useEditorStore.getState().selectedObjectId;
      if (selectedObjectId) {
        const obj3d = scene.getObjectByName(selectedObjectId);
        const objStore = useEditorStore.getState().objects[selectedObjectId];
        const targetPos = new THREE.Vector3();

        if (obj3d) {
          obj3d.getWorldPosition(targetPos);
        } else if (objStore) {
          targetPos.set(objStore.position[0], objStore.position[1], objStore.position[2]);
        }

        const isFace = useEditorStore.getState().settings.trackingMode === 'face';
        let fitDist = isFace ? 0.38 : 3.5;
        if (obj3d) {
          const box = new THREE.Box3().setFromObject(obj3d);
          const size = box.getSize(new THREE.Vector3()).length();
          if (size > 0.01 && size < 50) {
            fitDist = Math.max(isFace ? 0.28 : 1.5, size * 1.8);
          }
        }

        const d = fitDist * 0.707;
        const destPos = new THREE.Vector3(targetPos.x, targetPos.y - d, targetPos.z + (isFace ? d * 0.25 : d));
        onResetTo3D?.();
        transitionTo(destPos, targetPos, new THREE.Vector3(0, 0, 1));
      } else {
        // When no object is selected, recenter the scene
        const isFace = useEditorStore.getState().settings.trackingMode === 'face';
        if (isFace) {
          onResetTo3D?.();
          transitionTo(new THREE.Vector3(0, -0.58, 0.05), new THREE.Vector3(0, 0, 0.02), new THREE.Vector3(0, 0, 1));
          return;
        }

        const objects = useEditorStore.getState().objects;
        const box = new THREE.Box3();
        let validCount = 0;

        Object.values(objects).forEach((obj) => {
          if (!obj.visible) return;
          if (obj.type.startsWith('hud') || obj.type === 'icon2d') return;
          const obj3d = scene.getObjectByName(obj.id);
          if (obj3d) {
            box.expandByObject(obj3d);
            validCount++;
          }
        });

        const targetPos = new THREE.Vector3(0, 0, 0);
        let fitDist = 4.0;

        if (validCount > 0 && !box.isEmpty()) {
          box.getCenter(targetPos);
          const size = box.getSize(new THREE.Vector3()).length();
          if (size > 0.1 && size < 100) {
            fitDist = Math.max(2.5, size * 1.6);
          }
        }

        const d = fitDist * 0.707;
        const destPos = new THREE.Vector3(targetPos.x, targetPos.y - d, targetPos.z + d);
        onResetTo3D?.();
        transitionTo(destPos, targetPos, new THREE.Vector3(0, 0, 1));
      }
    };

    const handleResetCamera = () => {
      if (!orbitControlsRef.current) return;
      const mode = useEditorStore.getState().settings.trackingMode;
      onResetTo3D?.();
      if (mode === 'face') {
        transitionTo(new THREE.Vector3(0, -0.58, 0.05), new THREE.Vector3(0, 0, 0.02), new THREE.Vector3(0, 0, 1));
      } else if (mode === 'surface' || mode === 'world') {
        transitionTo(new THREE.Vector3(0, -3.2, 2.2), new THREE.Vector3(0, 0, 0.35), new THREE.Vector3(0, 0, 1));
      } else {
        transitionTo(new THREE.Vector3(0, -4, 4), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1));
      }
    };

    window.addEventListener('trigger-frame-selected', handleFrameSelected);
    window.addEventListener('trigger-reset-camera', handleResetCamera);

    return () => {
      window.removeEventListener('trigger-frame-selected', handleFrameSelected);
      window.removeEventListener('trigger-reset-camera', handleResetCamera);
    };
  }, [camera, scene, orbitControlsRef, onResetTo3D]);

  // Interrupt animation when user begins manually interacting with OrbitControls
  useEffect(() => {
    const controls = orbitControlsRef.current;
    if (!controls) return;

    const onStart = () => {
      isAnimatingRef.current = false;
    };

    controls.addEventListener('start', onStart);
    return () => {
      controls.removeEventListener('start', onStart);
    };
  }, [orbitControlsRef]);

  // Per-frame smooth interpolation + 60fps keyboard fly & arrow navigation
  useFrame((_, delta) => {
    const controls = orbitControlsRef.current;
    if (!controls) return;

    // 1. Handle active camera flight / keyboard panning
    const keys = pressedKeysRef.current;
    if (keys.size > 0) {
      const state = useEditorStore.getState();
      if (!state.cameraOrbitLocked && !state.isDraggableDragging) {
        const flyActive = state.viewportNavMode === 'fly' || rightMouseHeldRef.current || altKeyHeldRef.current;
        const dt = Math.min(delta, 0.05);
        const dist = Math.max(0.6, camera.position.distanceTo(controls.target || new THREE.Vector3()));
        const speed = Math.min(28, Math.max(1.2, dist * 0.9)) * (keys.has('shift') ? 2.4 : 1) * dt;

        const forward = new THREE.Vector3();
        camera.getWorldDirection(forward).normalize();
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
        const camUp = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();
        const worldUp = new THREE.Vector3(0, 0, 1);

        const move = new THREE.Vector3();

        if (flyActive) {
          if (keys.has('w')) move.addScaledVector(forward, speed);
          if (keys.has('s')) move.addScaledVector(forward, -speed);
          if (keys.has('d')) move.addScaledVector(right, speed);
          if (keys.has('a')) move.addScaledVector(right, -speed);
          if (keys.has('e')) move.addScaledVector(worldUp, speed);
          if (keys.has('q')) move.addScaledVector(worldUp, -speed);
        }

        // Arrow keys & PageUp/PageDown always navigate
        if (keys.has('arrowup')) move.addScaledVector(flyActive ? forward : camUp, speed);
        if (keys.has('arrowdown')) move.addScaledVector(flyActive ? forward : camUp, -speed);
        if (keys.has('arrowright')) move.addScaledVector(right, speed);
        if (keys.has('arrowleft')) move.addScaledVector(right, -speed);
        if (keys.has('pageup')) move.addScaledVector(worldUp, speed);
        if (keys.has('pagedown')) move.addScaledVector(worldUp, -speed);

        if (move.lengthSq() > 0) {
          isAnimatingRef.current = false;
          camera.position.add(move);
          if (controls.target) controls.target.add(move);
          controls.update();
        }
      }
    }

    // 2. Smooth animated transitions
    if (!isAnimatingRef.current) return;

    const elapsed = (performance.now() - animStartTimeRef.current) / (animDuration * 1000);
    if (elapsed >= 1) {
      camera.position.copy(targetPosRef.current);
      if (controls.target) {
        controls.target.copy(targetLookRef.current);
      }
      camera.up.copy(targetUpRef.current);
      if (controls.object) {
        controls.object.up.copy(targetUpRef.current);
      }
      camera.lookAt(targetLookRef.current);
      controls.update();
      isAnimatingRef.current = false;
      return;
    }

    // Cubic ease-out
    const progress = 1 - Math.pow(1 - elapsed, 3);

    camera.position.lerpVectors(startPosRef.current, targetPosRef.current, progress);
    if (controls.target) {
      controls.target.lerpVectors(startTargetRef.current, targetLookRef.current, progress);
    }
    camera.up.lerpVectors(startUpRef.current, targetUpRef.current, progress).normalize();
    if (controls.object) {
      controls.object.up.copy(camera.up);
    }
    camera.lookAt(controls.target || targetLookRef.current);
    controls.update();
  });

  return null;
}

