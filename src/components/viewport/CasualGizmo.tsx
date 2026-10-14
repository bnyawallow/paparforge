import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { useThree, useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useEditorStore } from '../../store/useEditorStore';
import { 
  Move, 
  RotateCw, 
  Maximize2, 
  Magnet, 
  Grid, 
  Lock, 
  Unlock, 
  Trash2, 
  Copy, 
  ArrowDownToLine, 
  Settings2, 
  X, 
  Check,
  Eye,
  SlidersHorizontal
} from 'lucide-react';
import { playCachedAudio } from '../../lib/audioManager';

interface CasualGizmoProps {
  orbitControlsRef: any;
}

export function CasualGizmo({ orbitControlsRef }: CasualGizmoProps) {
  const { scene, camera, raycaster, gl } = useThree();
  const selectedObjectId = useEditorStore(state => state.selectedObjectId);
  const objects = useEditorStore(state => state.objects);
  const transformMode = useEditorStore(state => state.transformMode);
  const setTransformMode = useEditorStore(state => state.setTransformMode);
  const isPreviewMode = useEditorStore(state => state.isPreviewMode);
  const editorMode = useEditorStore(state => state.editorMode);
  const surfaceSnapEnabled = useEditorStore(state => state.surfaceSnapEnabled);
  const toggleSurfaceSnap = useEditorStore(state => state.toggleSurfaceSnap);
  const gridSnapEnabled = useEditorStore(state => state.gridSnapEnabled);
  const setGridSnapEnabled = useEditorStore(state => state.setGridSnapEnabled);
  const gridSnapIncrement = useEditorStore(state => state.gridSnapIncrement || 0.5);
  const rotationSnapEnabled = useEditorStore(state => state.rotationSnapEnabled);
  const setRotationSnapEnabled = useEditorStore(state => state.setRotationSnapEnabled);
  const scaleSnapEnabled = useEditorStore(state => state.scaleSnapEnabled);
  const setScaleSnapEnabled = useEditorStore(state => state.setScaleSnapEnabled);
  const lockedAxes = useEditorStore(state => state.lockedAxes);
  const toggleLockAxis = useEditorStore(state => state.toggleLockAxis);
  const snapObjectToGround = useEditorStore(state => state.snapObjectToGround);
  const duplicateSelection = useEditorStore(state => state.duplicateSelection);
  const deleteSelection = useEditorStore(state => state.deleteSelection);
  const updateObject = useEditorStore(state => state.updateObject);

  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [activeHandle, setActiveHandle] = useState<string | null>(null);
  const [hoveredHandle, setHoveredHandle] = useState<string | null>(null);

  // Active object reference and bounds
  const targetObj = selectedObjectId ? objects[selectedObjectId] : null;
  const isTransformable = targetObj && !targetObj.locked && targetObj.type !== 'imageTarget' && !targetObj.type.startsWith('hud');

  // Find corresponding Object3D in Three.js scene
  const targetObject3D = useMemo(() => {
    if (!selectedObjectId) return null;
    return scene.getObjectByName(selectedObjectId) || null;
  }, [selectedObjectId, scene]);

  // Track bounding box info in real-time
  const [bounds, setBounds] = useState<{
    center: THREE.Vector3;
    size: THREE.Vector3;
    minZ: number;
    maxZ: number;
    radius: number;
  }>({
    center: new THREE.Vector3(),
    size: new THREE.Vector3(1, 1, 1),
    minZ: 0,
    maxZ: 1,
    radius: 0.8
  });

  useFrame(() => {
    if (!targetObject3D) return;
    const box = new THREE.Box3().setFromObject(targetObject3D);
    if (!box.isEmpty()) {
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      const rad = Math.max(size.x, size.y) * 0.65 + 0.2;
      setBounds({
        center,
        size,
        minZ: box.min.z,
        maxZ: box.max.z,
        radius: Math.max(0.6, Math.min(rad, 3.5))
      });
    } else if (targetObj) {
      setBounds({
        center: new THREE.Vector3(...targetObj.position),
        size: new THREE.Vector3(...targetObj.scale),
        minZ: targetObj.position[2] - targetObj.scale[2] / 2,
        maxZ: targetObj.position[2] + targetObj.scale[2] / 2,
        radius: 0.8
      });
    }
  });

  // Dragging state tracking
  const dragPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0));
  const dragStartPointRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const initialObjectPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const initialObjectRotRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const initialObjectScaleRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const initialAngleRef = useRef<number>(0);
  const initialDistanceRef = useRef<number>(1);

  // Start drag handler for 3D handles
  const handlePointerDown = useCallback((e: any, handleType: string) => {
    e.stopPropagation();
    if (!targetObj || !selectedObjectId) return;

    setActiveHandle(handleType);
    if (orbitControlsRef && orbitControlsRef.current) {
      orbitControlsRef.current.enabled = false;
    }

    initialObjectPosRef.current.set(...targetObj.position);
    initialObjectRotRef.current.set(...targetObj.rotation);
    initialObjectScaleRef.current.set(...targetObj.scale);

    // Set up raycasting plane
    if (handleType === 'translate-z') {
      // Camera facing vertical plane
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      camDir.z = 0;
      camDir.normalize();
      dragPlaneRef.current.setFromNormalAndCoplanarPoint(camDir, initialObjectPosRef.current);
    } else {
      // Horizontal ground/XY plane at object level
      dragPlaneRef.current.set(new THREE.Vector3(0, 0, 1), -initialObjectPosRef.current.z);
    }

    const intersect = new THREE.Vector3();
    raycaster.ray.intersectPlane(dragPlaneRef.current, intersect);
    dragStartPointRef.current.copy(intersect);

    // Initial angle for rotation
    const dx = intersect.x - initialObjectPosRef.current.x;
    const dy = intersect.y - initialObjectPosRef.current.y;
    initialAngleRef.current = Math.atan2(dy, dx);

    // Initial distance for scale
    initialDistanceRef.current = Math.max(0.01, Math.hypot(dx, dy));

    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
  }, [targetObj, selectedObjectId, orbitControlsRef, camera, raycaster]);

  // Window pointer move and up listeners for smooth non-blocking dragging
  useEffect(() => {
    if (!activeHandle || !selectedObjectId || !targetObj) return;

    const handlePointerMove = (ev: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      const x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      const currentIntersect = new THREE.Vector3();

      if (!raycaster.ray.intersectPlane(dragPlaneRef.current, currentIntersect)) return;

      const delta = new THREE.Vector3().subVectors(currentIntersect, dragStartPointRef.current);

      if (activeHandle.startsWith('translate')) {
        let newX = initialObjectPosRef.current.x;
        let newY = initialObjectPosRef.current.y;
        let newZ = initialObjectPosRef.current.z;

        if (activeHandle === 'translate-xy' || activeHandle === 'translate-ring') {
          if (!lockedAxes.x) newX += delta.x;
          if (!lockedAxes.y) newY += delta.y;
        } else if (activeHandle === 'translate-x') {
          if (!lockedAxes.x) newX += delta.x;
        } else if (activeHandle === 'translate-y') {
          if (!lockedAxes.y) newY += delta.y;
        } else if (activeHandle === 'translate-z') {
          if (!lockedAxes.z) newZ += delta.z;
        }

        // Apply grid snapping
        if (gridSnapEnabled) {
          if (!lockedAxes.x && (activeHandle === 'translate-x' || activeHandle.includes('xy'))) {
            newX = Math.round(newX / gridSnapIncrement) * gridSnapIncrement;
          }
          if (!lockedAxes.y && (activeHandle === 'translate-y' || activeHandle.includes('xy'))) {
            newY = Math.round(newY / gridSnapIncrement) * gridSnapIncrement;
          }
          if (!lockedAxes.z && activeHandle === 'translate-z') {
            newZ = Math.round(newZ / gridSnapIncrement) * gridSnapIncrement;
          }
        }

        // Apply surface snapping (keep on surface Z=0 or target floor)
        if (surfaceSnapEnabled && activeHandle !== 'translate-z') {
          // Keep bottom of object resting exactly at Z=0
          const halfHeight = Math.max(0.01, bounds.size.z / 2);
          newZ = halfHeight;
        }

        updateObject(selectedObjectId, {
          position: [
            Number(newX.toFixed(3)),
            Number(newY.toFixed(3)),
            Number(newZ.toFixed(3))
          ]
        });
      } else if (activeHandle.startsWith('rotate')) {
        // Compute current angle around Z axis
        const dx = currentIntersect.x - initialObjectPosRef.current.x;
        const dy = currentIntersect.y - initialObjectPosRef.current.y;
        const currentAngle = Math.atan2(dy, dx);
        let deltaAngleDeg = THREE.MathUtils.radToDeg(currentAngle - initialAngleRef.current);

        let newRotZ = initialObjectRotRef.current.z + deltaAngleDeg;

        // Apply rotation snap
        if (rotationSnapEnabled) {
          const snapStep = 15; // 15-degree clean game snap
          newRotZ = Math.round(newRotZ / snapStep) * snapStep;
        }

        // Normalize between 0 and 360
        newRotZ = ((newRotZ % 360) + 360) % 360;

        if (!lockedAxes.z) {
          updateObject(selectedObjectId, {
            rotation: [
              initialObjectRotRef.current.x,
              initialObjectRotRef.current.y,
              Number(newRotZ.toFixed(1))
            ]
          });
        }
      } else if (activeHandle.startsWith('scale')) {
        const dx = currentIntersect.x - initialObjectPosRef.current.x;
        const dy = currentIntersect.y - initialObjectPosRef.current.y;
        const currentDist = Math.max(0.01, Math.hypot(dx, dy));
        const scaleMultiplier = currentDist / Math.max(0.01, initialDistanceRef.current);

        let newScaleX = initialObjectScaleRef.current.x * scaleMultiplier;
        let newScaleY = initialObjectScaleRef.current.y * scaleMultiplier;
        let newScaleZ = initialObjectScaleRef.current.z * scaleMultiplier;

        // Apply scale snap
        if (scaleSnapEnabled) {
          const step = 0.1;
          newScaleX = Math.max(0.05, Math.round(newScaleX / step) * step);
          newScaleY = Math.max(0.05, Math.round(newScaleY / step) * step);
          newScaleZ = Math.max(0.05, Math.round(newScaleZ / step) * step);
        }

        updateObject(selectedObjectId, {
          scale: [
            lockedAxes.x ? initialObjectScaleRef.current.x : Number(newScaleX.toFixed(3)),
            lockedAxes.y ? initialObjectScaleRef.current.y : Number(newScaleY.toFixed(3)),
            lockedAxes.z ? initialObjectScaleRef.current.z : Number(newScaleZ.toFixed(3))
          ]
        });
      }
    };

    const handlePointerUp = () => {
      setActiveHandle(null);
      if (orbitControlsRef && orbitControlsRef.current) {
        orbitControlsRef.current.enabled = true;
      }
      playCachedAudio('/sounds/ui/click_soft.wav', false, 0.3);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [
    activeHandle, 
    selectedObjectId, 
    targetObj, 
    camera, 
    gl, 
    raycaster, 
    orbitControlsRef, 
    gridSnapEnabled, 
    gridSnapIncrement, 
    surfaceSnapEnabled, 
    rotationSnapEnabled, 
    scaleSnapEnabled, 
    lockedAxes, 
    bounds.size.z, 
    updateObject
  ]);

  if (isPreviewMode || editorMode !== 'casual' || !selectedObjectId || !targetObj || !isTransformable) {
    return null;
  }

  const { center, minZ, maxZ, radius } = bounds;
  const currentPos = targetObj.position;
  const currentRot = targetObj.rotation;
  const currentScale = targetObj.scale;

  // Values display string
  const currentAngleZ = Math.round(((currentRot[2] % 360) + 360) % 360);
  const displayValue = 
    transformMode === 'translate'
      ? `(${currentPos[0].toFixed(2)}, ${currentPos[1].toFixed(2)}, ${currentPos[2].toFixed(2)}) m`
      : transformMode === 'rotate'
      ? `${currentAngleZ}°`
      : `${currentScale[0].toFixed(2)}×`;

  return (
    <group position={[center.x, center.y, center.z]}>
      {/* ============================================================ */}
      {/* 1. LOCATION (TRANSLATE) GIZMO: THICK ARROWS & GROUND RING */}
      {/* ============================================================ */}
      {transformMode === 'translate' && (
        <group position={[0, 0, minZ - center.z + 0.02]}>
          {/* A. Thick Colorful Outer Ring on Ground */}
          <mesh
            onPointerOver={() => setHoveredHandle('translate-ring')}
            onPointerOut={() => setHoveredHandle(null)}
            onPointerDown={(e) => handlePointerDown(e, 'translate-ring')}
          >
            <ringGeometry args={[radius * 0.94, radius * 1.06, 64]} />
            <meshStandardMaterial
              color={hoveredHandle === 'translate-ring' || activeHandle === 'translate-ring' ? '#fde047' : '#f59e0b'}
              emissive={hoveredHandle === 'translate-ring' ? '#f59e0b' : '#b45309'}
              emissiveIntensity={0.6}
              roughness={0.2}
              metalness={0.3}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* B. Center Playful Planar Move Disc */}
          <mesh
            position={[0, 0, 0.005]}
            onPointerOver={() => setHoveredHandle('translate-xy')}
            onPointerOut={() => setHoveredHandle(null)}
            onPointerDown={(e) => handlePointerDown(e, 'translate-xy')}
          >
            <circleGeometry args={[radius * 0.35, 32]} />
            <meshStandardMaterial
              color={hoveredHandle === 'translate-xy' || activeHandle === 'translate-xy' ? '#38bdf8' : '#0284c7'}
              emissive={hoveredHandle === 'translate-xy' ? '#0ea5e9' : '#0369a1'}
              emissiveIntensity={0.5}
              transparent
              opacity={hoveredHandle === 'translate-xy' ? 0.85 : 0.6}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* C. Thick Red X Arrow (+X) */}
          <group position={[radius * 1.15, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <mesh
              onPointerOver={() => setHoveredHandle('translate-x')}
              onPointerOut={() => setHoveredHandle(null)}
              onPointerDown={(e) => handlePointerDown(e, 'translate-x')}
            >
              <coneGeometry args={[radius * 0.16, radius * 0.42, 24]} />
              <meshStandardMaterial
                color={hoveredHandle === 'translate-x' || activeHandle === 'translate-x' ? '#fca5a5' : '#ef4444'}
                emissive="#b91c1c"
                emissiveIntensity={0.4}
                roughness={0.2}
              />
            </mesh>
            <mesh
              position={[0, -radius * 0.28, 0]}
              onPointerOver={() => setHoveredHandle('translate-x')}
              onPointerOut={() => setHoveredHandle(null)}
              onPointerDown={(e) => handlePointerDown(e, 'translate-x')}
            >
              <cylinderGeometry args={[radius * 0.065, radius * 0.065, radius * 0.32, 16]} />
              <meshStandardMaterial color="#ef4444" roughness={0.2} />
            </mesh>
          </group>

          {/* D. Thick Green Y Arrow (+Y) */}
          <group position={[0, radius * 1.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh
              onPointerOver={() => setHoveredHandle('translate-y')}
              onPointerOut={() => setHoveredHandle(null)}
              onPointerDown={(e) => handlePointerDown(e, 'translate-y')}
            >
              <coneGeometry args={[radius * 0.16, radius * 0.42, 24]} />
              <meshStandardMaterial
                color={hoveredHandle === 'translate-y' || activeHandle === 'translate-y' ? '#86efac' : '#10b981'}
                emissive="#047857"
                emissiveIntensity={0.4}
                roughness={0.2}
              />
            </mesh>
            <mesh
              position={[0, -radius * 0.28, 0]}
              onPointerOver={() => setHoveredHandle('translate-y')}
              onPointerOut={() => setHoveredHandle(null)}
              onPointerDown={(e) => handlePointerDown(e, 'translate-y')}
            >
              <cylinderGeometry args={[radius * 0.065, radius * 0.065, radius * 0.32, 16]} />
              <meshStandardMaterial color="#10b981" roughness={0.2} />
            </mesh>
          </group>

          {/* E. Thick Blue Z Vertical Up Arrow (+Z) */}
          <group position={[0, 0, radius * 0.95]}>
            <mesh
              onPointerOver={() => setHoveredHandle('translate-z')}
              onPointerOut={() => setHoveredHandle(null)}
              onPointerDown={(e) => handlePointerDown(e, 'translate-z')}
            >
              <coneGeometry args={[radius * 0.16, radius * 0.42, 24]} />
              <meshStandardMaterial
                color={hoveredHandle === 'translate-z' || activeHandle === 'translate-z' ? '#93c5fd' : '#3b82f6'}
                emissive="#1d4ed8"
                emissiveIntensity={0.4}
                roughness={0.2}
              />
            </mesh>
            <mesh
              position={[0, -radius * 0.32, 0]}
              onPointerOver={() => setHoveredHandle('translate-z')}
              onPointerOut={() => setHoveredHandle(null)}
              onPointerDown={(e) => handlePointerDown(e, 'translate-z')}
            >
              <cylinderGeometry args={[radius * 0.065, radius * 0.065, radius * 0.36, 16]} />
              <meshStandardMaterial color="#3b82f6" roughness={0.2} />
            </mesh>
          </group>
        </group>
      )}

      {/* ============================================================ */}
      {/* 2. ROTATION TRANSFORM GIZMO: ANGLE DIAL WITH TICK MARKS */}
      {/* ============================================================ */}
      {transformMode === 'rotate' && (
        <group position={[0, 0, minZ - center.z + 0.02]}>
          {/* A. Outer Dial Disc */}
          <mesh
            onPointerOver={() => setHoveredHandle('rotate-z')}
            onPointerOut={() => setHoveredHandle(null)}
            onPointerDown={(e) => handlePointerDown(e, 'rotate-z')}
          >
            <ringGeometry args={[radius * 0.9, radius * 1.1, 64]} />
            <meshStandardMaterial
              color={hoveredHandle === 'rotate-z' || activeHandle === 'rotate-z' ? '#a7f3d0' : '#10b981'}
              emissive={hoveredHandle === 'rotate-z' ? '#059669' : '#047857'}
              emissiveIntensity={0.5}
              roughness={0.2}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* B. Dial Angle Ticks (0, 45, 90, 135, 180, 225, 270, 315) */}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = THREE.MathUtils.degToRad(deg);
            const isCardinal = deg % 90 === 0;
            const tickR = radius * 1.0;
            const tx = Math.cos(rad) * tickR;
            const ty = Math.sin(rad) * tickR;

            return (
              <mesh
                key={`tick-${deg}`}
                position={[tx, ty, 0.008]}
                rotation={[0, 0, rad]}
              >
                <boxGeometry args={[radius * (isCardinal ? 0.22 : 0.12), radius * 0.03, 0.01]} />
                <meshBasicMaterial color={isCardinal ? '#ffffff' : '#6ee7b7'} />
              </mesh>
            );
          })}

          {/* C. Current Angle Pointer Needle */}
          <group rotation={[0, 0, THREE.MathUtils.degToRad(currentAngleZ)]}>
            {/* Pointer Arm */}
            <mesh position={[radius * 0.6, 0, 0.01]}>
              <boxGeometry args={[radius * 0.8, radius * 0.06, 0.015]} />
              <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.5} />
            </mesh>
            {/* Pointer Arrow Tip */}
            <mesh position={[radius * 1.18, 0, 0.015]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[radius * 0.15, radius * 0.32, 20]} />
              <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.6} />
            </mesh>
          </group>
        </group>
      )}

      {/* ============================================================ */}
      {/* 3. SCALE TRANSFORM GIZMO: PLAYFUL CHUNKY CORNER HANDLES */}
      {/* ============================================================ */}
      {transformMode === 'scale' && (
        <group position={[0, 0, minZ - center.z + 0.02]}>
          {/* A. Outer Scale Ring */}
          <mesh
            onPointerOver={() => setHoveredHandle('scale-uniform')}
            onPointerOut={() => setHoveredHandle(null)}
            onPointerDown={(e) => handlePointerDown(e, 'scale-uniform')}
          >
            <ringGeometry args={[radius * 0.94, radius * 1.06, 48]} />
            <meshStandardMaterial
              color={hoveredHandle === 'scale-uniform' || activeHandle === 'scale-uniform' ? '#fdba74' : '#f97316'}
              emissive={hoveredHandle === 'scale-uniform' ? '#ea580c' : '#c2410c'}
              emissiveIntensity={0.5}
              roughness={0.2}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* B. 4 Playful Chunky Scale Corner Handles */}
          {[0, 90, 180, 270].map((deg) => {
            const rad = THREE.MathUtils.degToRad(deg);
            const hx = Math.cos(rad) * radius * 1.05;
            const hy = Math.sin(rad) * radius * 1.05;

            return (
              <mesh
                key={`scale-handle-${deg}`}
                position={[hx, hy, 0.02]}
                onPointerOver={() => setHoveredHandle('scale-handle')}
                onPointerOut={() => setHoveredHandle(null)}
                onPointerDown={(e) => handlePointerDown(e, 'scale-uniform')}
              >
                <boxGeometry args={[radius * 0.22, radius * 0.22, radius * 0.22]} />
                <meshStandardMaterial
                  color="#fbbf24"
                  emissive="#d97706"
                  emissiveIntensity={0.5}
                  roughness={0.15}
                  metalness={0.2}
                />
              </mesh>
            );
          })}
        </group>
      )}

      {/* ============================================================ */}
      {/* 4. IN-VIEWPORT CONTEXTUAL OPTIONS TOGGLE & FLOATING MENU */}
      {/* ============================================================ */}
      <Html
        position={[radius * 0.75, radius * 0.75, maxZ - center.z + 0.2]}
        center
        distanceFactor={6}
        style={{ pointerEvents: 'auto', userSelect: 'none' }}
      >
        <div className="flex flex-col items-center gap-1.5 select-none pointer-events-auto">
          {/* Main Floating Island: Current Value Badge + Options Toggle Button */}
          <div className="flex items-center gap-1 bg-[#121217]/95 border border-white/20 shadow-2xl rounded-2xl p-1 backdrop-blur-xl ring-1 ring-black/50">
            {/* Quick Transform Mode Buttons: Move | Rotate | Scale */}
            <div className="flex items-center bg-black/40 rounded-xl p-0.5 border border-white/10">
              <button
                onClick={() => setTransformMode('translate')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  transformMode === 'translate'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-400 hover:text-white'
                }`}
                title="Location / Move Tool"
              >
                <Move size={13} />
              </button>
              <button
                onClick={() => setTransformMode('rotate')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  transformMode === 'rotate'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-gray-400 hover:text-white'
                }`}
                title="Rotation Dial Tool"
              >
                <RotateCw size={13} />
              </button>
              <button
                onClick={() => setTransformMode('scale')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  transformMode === 'scale'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-gray-400 hover:text-white'
                }`}
                title="Scale Tool"
              >
                <Maximize2 size={13} />
              </button>
            </div>

            {/* Current Value Display Badge */}
            <div className="px-2 py-1 bg-white/5 border border-white/10 rounded-xl text-[11px] font-mono font-bold text-gray-200 tracking-tight whitespace-nowrap">
              {displayValue}
            </div>

            {/* Options Toggle Trigger Icon */}
            <button
              onClick={() => setIsOptionsOpen(prev => !prev)}
              className={`p-1.5 rounded-xl border transition-all cursor-pointer active:scale-95 ${
                isOptionsOpen
                  ? 'bg-amber-500 text-black border-amber-400 shadow-md shadow-amber-500/30'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
              }`}
              title="Toggle Object Options & Snapping Menu"
            >
              <Settings2 size={14} className={isOptionsOpen ? 'rotate-90 transition-transform' : 'transition-transform'} />
            </button>
          </div>

          {/* Expanded Context Menu of Quick Action Icons */}
          {isOptionsOpen && (
            <div className="flex flex-col gap-1.5 bg-[#14141A]/98 border border-white/20 rounded-2xl p-2 shadow-2xl backdrop-blur-2xl ring-1 ring-black/70 animate-in fade-in zoom-in-95 duration-150 max-w-xs">
              {/* Row 1: Surface Snap & Snapping Toggles */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => toggleSurfaceSnap()}
                  className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    surfaceSnapEnabled
                      ? 'bg-emerald-600/30 text-emerald-300 border-emerald-500/50 shadow-sm'
                      : 'bg-white/5 text-gray-400 border-white/10 hover:text-white'
                  }`}
                  title="Snap to Surface: Keeps object grounded on floor/table automatically"
                >
                  <Magnet size={13} className={surfaceSnapEnabled ? 'text-emerald-400' : ''} />
                  <span>Surface Snap</span>
                  {surfaceSnapEnabled && <Check size={11} className="stroke-[3]" />}
                </button>

                <button
                  onClick={() => {
                    if (transformMode === 'translate') setGridSnapEnabled(!gridSnapEnabled);
                    else if (transformMode === 'rotate') setRotationSnapEnabled(!rotationSnapEnabled);
                    else setScaleSnapEnabled(!scaleSnapEnabled);
                  }}
                  className={`flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    (transformMode === 'translate' && gridSnapEnabled) ||
                    (transformMode === 'rotate' && rotationSnapEnabled) ||
                    (transformMode === 'scale' && scaleSnapEnabled)
                      ? 'bg-blue-600/30 text-blue-300 border-blue-500/50 shadow-sm'
                      : 'bg-white/5 text-gray-400 border-white/10 hover:text-white'
                  }`}
                  title="Increment Snapping (Grid / 15° Angles / 0.1x Scale)"
                >
                  <Grid size={13} />
                  <span>Snap</span>
                </button>
              </div>

              {/* Row 2: Axis Lock Buttons (X, Y, Z) */}
              <div className="flex items-center justify-between gap-1 p-1 bg-black/40 rounded-xl border border-white/10 text-xs">
                <span className="text-[10px] text-gray-400 font-mono font-bold px-1">Lock Axis:</span>
                <div className="flex items-center gap-1">
                  {(['x', 'y', 'z'] as const).map(axis => {
                    const isLocked = lockedAxes[axis];
                    return (
                      <button
                        key={axis}
                        onClick={() => toggleLockAxis(axis)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-extrabold uppercase transition-all cursor-pointer ${
                          isLocked
                            ? 'bg-amber-500 text-black shadow-sm font-black'
                            : 'bg-white/5 text-gray-400 hover:text-white hover:bg-white/10'
                        }`}
                        title={`Lock ${axis.toUpperCase()} axis movement`}
                      >
                        {axis} {isLocked ? '🔒' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 3: Common Actions (Drop to Ground, Duplicate, Lock, Delete) */}
              <div className="flex items-center justify-between gap-1 pt-0.5">
                <button
                  onClick={() => {
                    snapObjectToGround(selectedObjectId);
                    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
                  }}
                  className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-gray-200 text-xs font-semibold border border-white/10 transition-all cursor-pointer"
                  title="Drop object cleanly onto the floor surface"
                >
                  <ArrowDownToLine size={13} className="text-emerald-400" />
                  <span>Drop</span>
                </button>

                <button
                  onClick={() => {
                    duplicateSelection();
                    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
                  }}
                  className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-gray-200 text-xs font-semibold border border-white/10 transition-all cursor-pointer"
                  title="Duplicate this object"
                >
                  <Copy size={13} className="text-cyan-400" />
                  <span>Clone</span>
                </button>

                <button
                  onClick={() => {
                    updateObject(selectedObjectId, { locked: !targetObj.locked });
                    setIsOptionsOpen(false);
                    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
                    useEditorStore.getState().addToast(targetObj.locked ? `Unlocked "${targetObj.name}"` : `Locked "${targetObj.name}"`);
                  }}
                  className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-gray-200 border border-white/10 transition-all cursor-pointer"
                  title={targetObj.locked ? "Unlock object" : "Lock object position"}
                >
                  {targetObj.locked ? <Unlock size={13} className="text-amber-400" /> : <Lock size={13} className="text-gray-300" />}
                </button>

                <button
                  onClick={() => {
                    deleteSelection();
                    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
                  }}
                  className="p-1.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 transition-all cursor-pointer"
                  title="Delete object"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </Html>
    </group>
  );
}
