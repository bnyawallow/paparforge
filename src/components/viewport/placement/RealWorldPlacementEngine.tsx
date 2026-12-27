import React, { useEffect, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useEditorStore } from '../../../store/useEditorStore';
import { SceneObject, Vector3Data } from '../../../types';
import { playCachedAudio } from '../../../lib/audioManager';
import { SurfaceMetricDimensionOverlay } from '../SurfaceMetricDimensionOverlay';

/**
 * Lightweight architectural wireframe & translucent silhouettes representing real-world
 * physical scale references in World & Surface editor scenes.
 */
export function EditorScaleReferenceCues() {
  const settings = useEditorStore((state) => state.settings);
  const cue = settings.editorScaleCue || 'none';
  const trackingMode = settings.trackingMode || 'image';

  if (cue === 'none' || trackingMode === 'face') return null;

  if (cue === 'person') {
    // 1.75m average human silhouette offset to [-1.15, 0.9, 0] so origin remains clear
    return (
      <group position={[-1.15, 0.9, 0]}>
        {/* Feet / Floor ring */}
        <mesh position={[0, 0, 0.004]}>
          <ringGeometry args={[0.24, 0.27, 32]} />
          <meshBasicMaterial color="#60a5fa" transparent opacity={0.45} side={THREE.DoubleSide} />
        </mesh>
        {/* Legs & Torso column */}
        <mesh position={[0, 0, 0.72]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.19, 1.44, 18]} />
          <meshStandardMaterial color="#3b82f6" transparent opacity={0.14} wireframe={false} roughness={0.6} />
        </mesh>
        <mesh position={[0, 0, 0.72]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.165, 0.195, 1.44, 12]} />
          <meshBasicMaterial color="#60a5fa" wireframe transparent opacity={0.28} />
        </mesh>
        {/* Head sphere (top reaches 1.75m) */}
        <mesh position={[0, 0, 1.61]}>
          <sphereGeometry args={[0.135, 18, 16]} />
          <meshBasicMaterial color="#93c5fd" wireframe transparent opacity={0.35} />
        </mesh>
        <Html position={[0, 0, 1.86]} center style={{ pointerEvents: 'none' }}>
          <div className="px-1.5 py-0.5 rounded bg-zinc-950/90 border border-blue-500/35 text-[9px] font-mono tabular-nums text-blue-300 whitespace-nowrap">
            Person · 1.75 m
          </div>
        </Html>
      </group>
    );
  }

  if (cue === 'desk') {
    // 1.4m x 0.7m x 0.75m standing desk / workstation frame
    return (
      <group position={[0, 0.55, 0]}>
        <mesh position={[0, 0, 0.73]}>
          <boxGeometry args={[1.4, 0.7, 0.04]} />
          <meshStandardMaterial color="#10b981" transparent opacity={0.16} />
        </mesh>
        <mesh position={[0, 0, 0.375]}>
          <boxGeometry args={[1.4, 0.7, 0.75]} />
          <meshBasicMaterial color="#34d399" wireframe transparent opacity={0.3} />
        </mesh>
        <Html position={[0.74, 0, 0.76]} center style={{ pointerEvents: 'none' }}>
          <div className="px-1.5 py-0.5 rounded bg-zinc-950/90 border border-emerald-500/35 text-[9px] font-mono tabular-nums text-emerald-300 whitespace-nowrap">
            Desk · 1.40 × 0.75 m
          </div>
        </Html>
      </group>
    );
  }

  // 'tabletop' — 0.8m x 0.8m x 0.45m coffee table pedestal
  return (
    <group position={[0, 0, 0]}>
      <mesh position={[0, 0, 0.435]}>
        <boxGeometry args={[0.85, 0.85, 0.03]} />
        <meshStandardMaterial color="#f59e0b" transparent opacity={0.16} />
      </mesh>
      <mesh position={[0, 0, 0.225]}>
        <boxGeometry args={[0.85, 0.85, 0.45]} />
        <meshBasicMaterial color="#fbbf24" wireframe transparent opacity={0.32} />
      </mesh>
      <Html position={[0.48, 0, 0.46]} center style={{ pointerEvents: 'none' }}>
        <div className="px-1.5 py-0.5 rounded bg-zinc-950/90 border border-amber-500/35 text-[9px] font-mono tabular-nums text-amber-300 whitespace-nowrap">
          Tabletop · 0.45 m
        </div>
      </Html>
    </group>
  );
}

/**
 * Click-to-place ghost reticle active in Editor when an asset is queued via `pendingPlacementAsset`.
 * Snaps to floor (Z = 0) or vertical wall normal and places with exact metric coordinates.
 */
export function EditorGhostPlacementReticle() {
  const pendingPlacementAsset = useEditorStore((state) => state.pendingPlacementAsset);
  const setPendingPlacementAsset = useEditorStore((state) => state.setPendingPlacementAsset);
  const placePendingAssetAt = useEditorStore((state) => state.placePendingAssetAt);
  const settings = useEditorStore((state) => state.settings);

  const [hoverPos, setHoverPos] = useState<Vector3Data>([0, 0, 0]);
  const [hoverNormal, setHoverNormal] = useState<Vector3Data>([0, 0, 1]);
  const [hasHit, setHasHit] = useState(false);

  useEffect(() => {
    if (!pendingPlacementAsset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingPlacementAsset(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingPlacementAsset, setPendingPlacementAsset]);

  if (!pendingPlacementAsset) return null;

  const isVerticalDefault = settings.surfaceOrientation === 'vertical';

  const handlePlaneMove = (e: any, normal: Vector3Data) => {
    e.stopPropagation();
    const pt = e.point as THREE.Vector3;
    setHoverPos([
      Number(pt.x.toFixed(3)),
      Number(pt.y.toFixed(3)),
      Number(Math.max(0, pt.z).toFixed(3)),
    ]);
    setHoverNormal(normal);
    setHasHit(true);
  };

  const handlePlaneClick = (e: any, normal: Vector3Data) => {
    e.stopPropagation();
    const pt = e.point as THREE.Vector3;
    const pos: Vector3Data = [
      Number(pt.x.toFixed(3)),
      Number(pt.y.toFixed(3)),
      Number((Math.abs(normal[2]) > 0.5 ? 0 : Math.max(0, pt.z)).toFixed(3)),
    ];
    placePendingAssetAt(pos, normal);
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.45);
  };

  const isWallHit = Math.abs(hoverNormal[2]) < 0.45;
  const reticleRot: [number, number, number] = isWallHit ? [Math.PI / 2, 0, 0] : [0, 0, 0];

  return (
    <group>
      {/* Horizontal Floor Capture Plane */}
      <mesh
        position={[0, 0, 0.001]}
        onPointerMove={(e) => handlePlaneMove(e, [0, 0, 1])}
        onClick={(e) => handlePlaneClick(e, [0, 0, 1])}
        onContextMenu={(e) => {
          e.stopPropagation();
          setPendingPlacementAsset(null);
        }}
      >
        <planeGeometry args={[28, 28]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Vertical Wall Capture Plane (for Wall orientation or back wall snapping in World/Surface) */}
      {(isVerticalDefault || settings.trackingMode === 'world' || settings.trackingMode === 'surface') && (
        <mesh
          position={[0, isVerticalDefault ? 0 : 1.6, 1.5]}
          rotation={[Math.PI / 2, 0, 0]}
          onPointerMove={(e) => handlePlaneMove(e, [0, -1, 0])}
          onClick={(e) => handlePlaneClick(e, [0, -1, 0])}
        >
          <planeGeometry args={[8, 3]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={isWallHit ? 0.08 : 0.025}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Ghost Reticle Indicator */}
      {hasHit && (
        <group
          position={[
            hoverPos[0],
            hoverPos[1] + (isWallHit ? -0.008 : 0),
            hoverPos[2] + (isWallHit ? 0 : 0.008),
          ]}
          rotation={reticleRot}
        >
          <mesh>
            <ringGeometry args={[0.24, 0.27, 48]} />
            <meshBasicMaterial color={isWallHit ? '#38bdf8' : '#10b981'} transparent opacity={0.88} side={THREE.DoubleSide} />
          </mesh>
          <mesh>
            <ringGeometry args={[0.08, 0.1, 32]} />
            <meshBasicMaterial color={isWallHit ? '#7dd3fc' : '#34d399'} transparent opacity={0.9} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0, 0.22]}>
            <boxGeometry args={[0.42, 0.42, 0.42]} />
            <meshBasicMaterial color={isWallHit ? '#38bdf8' : '#10b981'} wireframe transparent opacity={0.38} />
          </mesh>

          <Html position={[0, 0.34, 0.08]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-1 rounded bg-zinc-950/92 border border-white/15 text-[10px] font-mono tabular-nums text-white whitespace-nowrap shadow-xl">
              {pendingPlacementAsset.name} · {hoverPos[0].toFixed(2)}, {hoverPos[1].toFixed(2)}, {hoverPos[2].toFixed(2)} m
            </div>
          </Html>
        </group>
      )}
    </group>
  );
}

// Modular WorldTargetStage is used by Viewport.tsx with renderChildren passed directly.

/**
 * Clean WorldTargetRenderer accepting renderChildren so Viewport can pass MemoizedObjectRenderer cleanly
 * without circular imports.
 */
export function WorldTargetStage({
  obj,
  renderChildren,
}: {
  obj: SceneObject;
  renderChildren: React.ReactNode;
}) {
  const settings = useEditorStore((state) => state.settings);
  const objects = useEditorStore((state) => state.objects);
  const editorTheme = useEditorStore((state) => state.editorTheme);
  const isPreviewMode = useEditorStore((state) => state.isPreviewMode);
  const selectObject = useEditorStore((state) => state.selectObject);

  const isLight = editorTheme === 'light';
  const roomRadius = settings.worldRoomRadius || Math.max(3, obj.properties?.surfaceGridSize || settings.surfaceGridSize || 4.5);
  const showGrid = obj.properties?.showGrid ?? settings.worldShowGrid ?? settings.surfaceShowGrid ?? true;
  const showBeacons = settings.worldShowBeacons ?? true;
  const showHorizonBand = settings.worldShowHorizonBand ?? true;
  const showHeightPoles = settings.worldShowHeightPoles ?? true;
  const compassOffsetRad = THREE.MathUtils.degToRad(settings.worldCompassOffsetDeg || 0);
  const shadowOpacity = settings.shadowIntensity ?? 0.42;

  const accentHex = isLight ? '#0e7490' : '#06b6d4';
  const accentBright = isLight ? '#0891b2' : '#22d3ee';
  const floorColor = isLight ? '#e8f0f6' : '#0c1320';
  const poleColor = isLight ? '#64748b' : '#334155';
  const ringOpacity = isLight ? 0.34 : 0.28;

  const ringRadii = [1.0, 2.0, roomRadius * 0.72, roomRadius].filter(
    (v, idx, arr) => v <= roomRadius + 0.05 && arr.findIndex((x) => Math.abs(x - v) < 0.35) === idx
  );

  // Build distance beacon indicators for placed child objects in the 360-degree room
  const childBeacons = obj.children
    .map((id) => objects[id])
    .filter((c): c is SceneObject => Boolean(c && c.visible !== false));

  const cardinals: Array<{ label: string; angle: number; isNorth?: boolean }> = [
    { label: 'N', angle: Math.PI / 2, isNorth: true },
    { label: 'E', angle: 0 },
    { label: 'S', angle: -Math.PI / 2 },
    { label: 'W', angle: Math.PI },
  ];

  const defaultBeaconAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];

  return (
    <group
      position={obj.position}
      rotation={[
        THREE.MathUtils.degToRad(obj.rotation[0]),
        THREE.MathUtils.degToRad(obj.rotation[1]),
        THREE.MathUtils.degToRad(obj.rotation[2]),
      ]}
      scale={obj.scale}
      onClick={(e) => {
        if (!isPreviewMode) {
          e.stopPropagation();
          selectObject(obj.id);
        }
      }}
    >
      {/* Wide 360-degree circular horizon floor */}
      <mesh position={[0, 0, -0.008]} receiveShadow>
        <circleGeometry args={[roomRadius * 1.45, 72]} />
        <meshStandardMaterial
          color={floorColor}
          roughness={0.94}
          metalness={0.04}
          transparent
          opacity={isLight ? 0.65 : 0.72}
        />
      </mesh>
      <mesh position={[0, 0, -0.002]} receiveShadow>
        <circleGeometry args={[roomRadius * 1.35, 64]} />
        <shadowMaterial opacity={shadowOpacity} />
      </mesh>

      {!isPreviewMode && (
        <group rotation={[0, 0, compassOffsetRad]}>
          {/* Open radial horizon distance rings */}
          {showGrid &&
            ringRadii.map((r, i) => (
              <mesh key={`${r}-${i}`} position={[0, 0, 0.002]}>
                <ringGeometry args={[r - 0.012, r + 0.012, 72]} />
                <meshBasicMaterial
                  color={r === roomRadius ? accentBright : accentHex}
                  transparent
                  opacity={r === roomRadius ? ringOpacity + 0.16 : ringOpacity}
                  side={THREE.DoubleSide}
                />
              </mesh>
            ))}

          {/* Cardinal cross-hair axes */}
          {showGrid && (
            <>
              <mesh position={[0, 0, 0.001]} rotation={[0, 0, 0]}>
                <planeGeometry args={[roomRadius * 2, 0.014]} />
                <meshBasicMaterial color={accentHex} transparent opacity={0.22} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, 0, 0.001]} rotation={[0, 0, Math.PI / 2]}>
                <planeGeometry args={[roomRadius * 2, 0.014]} />
                <meshBasicMaterial color={accentHex} transparent opacity={0.22} side={THREE.DoubleSide} />
              </mesh>
            </>
          )}

          {/* Origin 6DOF Anchor Compass Star */}
          <group position={[0, 0, 0.004]}>
            <mesh>
              <circleGeometry args={[0.075, 24]} />
              <meshBasicMaterial color={accentBright} transparent opacity={0.92} />
            </mesh>
            <mesh>
              <ringGeometry args={[0.14, 0.165, 32]} />
              <meshBasicMaterial color={accentHex} transparent opacity={0.55} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, 0.42, 0.002]}>
              <coneGeometry args={[0.055, 0.14, 3]} />
              <meshBasicMaterial color={accentBright} transparent opacity={0.85} />
            </mesh>
          </group>

          {/* N / E / S / W Cardinal Compass Ring Markers */}
          {showGrid &&
            cardinals.map(({ label, angle, isNorth }) => {
              const dist = roomRadius + 0.28;
              const x = Math.cos(angle) * dist;
              const y = Math.sin(angle) * dist;
              return (
                <group key={label} position={[x, y, 0.02]}>
                  <mesh position={[0, 0, -0.01]}>
                    <circleGeometry args={[isNorth ? 0.09 : 0.05, 16]} />
                    <meshBasicMaterial color={isNorth ? accentBright : accentHex} transparent opacity={isNorth ? 0.75 : 0.35} />
                  </mesh>
                  <Html center style={{ pointerEvents: 'none' }}>
                    <div
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold tracking-wider border select-none ${
                        isNorth
                          ? (isLight
                              ? 'bg-[#0891B2] border-[#0E7490] text-white'
                              : 'bg-cyan-500/25 border-cyan-400/60 text-cyan-200')
                          : (isLight
                              ? 'bg-white/95 border-[#A5F3FC] text-[#0E7490]'
                              : 'bg-[#0B0F17]/90 border-cyan-500/30 text-cyan-300')
                      }`}
                    >
                      {label}
                    </div>
                  </Html>
                </group>
              );
            })}

          {/* 1.6m Eye-Level Spatial Horizon Reference Band */}
          {showHorizonBand && (
            <group position={[0, 0, 1.6]}>
              <mesh>
                <torusGeometry args={[roomRadius, 0.012, 8, 96]} />
                <meshBasicMaterial color={accentBright} transparent opacity={isLight ? 0.38 : 0.32} />
              </mesh>
              <Html position={[0, roomRadius, 0.14]} center style={{ pointerEvents: 'none' }}>
                <div
                  className={`px-1.5 py-0.5 rounded font-mono text-[9px] tabular-nums border whitespace-nowrap ${
                    isLight
                      ? 'bg-white/92 border-[#A5F3FC] text-[#0E7490]'
                      : 'bg-[#0B0F17]/88 border-cyan-500/35 text-cyan-300'
                  }`}
                >
                  Eye Level · 1.6 m
                </div>
              </Html>
            </group>
          )}

          {/* Diagonal Vertical Height Poles (2.4m room clearance reference) */}
          {showHeightPoles &&
            defaultBeaconAngles.map((ang, idx) => {
              const px = Math.cos(ang) * roomRadius;
              const py = Math.sin(ang) * roomRadius;
              return (
                <group key={idx} position={[px, py, 0]}>
                  <mesh position={[0, 0, 1.2]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.014, 0.014, 2.4, 8]} />
                    <meshBasicMaterial color={poleColor} transparent opacity={isLight ? 0.38 : 0.42} />
                  </mesh>
                  {/* 1.6m tick ring */}
                  <mesh position={[0, 0, 1.6]}>
                    <ringGeometry args={[0.04, 0.075, 16]} />
                    <meshBasicMaterial color={accentBright} transparent opacity={0.6} side={THREE.DoubleSide} />
                  </mesh>
                  {/* Base anchor ring */}
                  <mesh position={[0, 0, 0.008]}>
                    <ringGeometry args={[0.06, 0.095, 20]} />
                    <meshBasicMaterial color={accentHex} transparent opacity={0.5} side={THREE.DoubleSide} />
                  </mesh>
                </group>
              );
            })}

          {/* Spatial Anchor Beacons — live distance markers for placed objects or room perimeter */}
          {showBeacons && (
            <group>
              {childBeacons.length > 0
                ? childBeacons.map((child) => {
                    const cx = child.position[0];
                    const cy = child.position[1];
                    const dist = Math.hypot(cx, cy);
                    if (dist < 0.05 && Math.abs(child.position[2]) < 0.05) return null;
                    return (
                      <group key={child.id} position={[cx, cy, 0]}>
                        <mesh position={[0, 0, 0.01]}>
                          <ringGeometry args={[0.14, 0.175, 28]} />
                          <meshBasicMaterial color={accentBright} transparent opacity={0.65} side={THREE.DoubleSide} />
                        </mesh>
                        <mesh position={[0, 0, Math.max(0.08, child.position[2] / 2)]} rotation={[Math.PI / 2, 0, 0]}>
                          <cylinderGeometry args={[0.006, 0.006, Math.max(0.16, Math.abs(child.position[2])), 6]} />
                          <meshBasicMaterial color={accentBright} transparent opacity={0.45} />
                        </mesh>
                        <Html position={[0, -0.22, 0.05]} center style={{ pointerEvents: 'none' }}>
                          <div
                            className={`px-1.5 py-0.5 rounded font-mono text-[8.5px] tabular-nums border whitespace-nowrap ${
                              isLight
                                ? 'bg-white/94 border-[#A5F3FC] text-[#0E7490]'
                                : 'bg-[#0B0F17]/90 border-cyan-500/35 text-cyan-200'
                            }`}
                          >
                            {dist.toFixed(1)}m
                          </div>
                        </Html>
                      </group>
                    );
                  })
                : defaultBeaconAngles.map((ang, idx) => {
                    const bx = Math.cos(ang) * Math.min(2.0, roomRadius * 0.6);
                    const by = Math.sin(ang) * Math.min(2.0, roomRadius * 0.6);
                    return (
                      <group key={idx} position={[bx, by, 0.008]}>
                        <mesh>
                          <ringGeometry args={[0.11, 0.14, 24]} />
                          <meshBasicMaterial color={accentHex} transparent opacity={0.35} side={THREE.DoubleSide} />
                        </mesh>
                        <mesh position={[0, 0, 0.18]}>
                          <octahedronGeometry args={[0.045, 0]} />
                          <meshBasicMaterial color={accentBright} wireframe transparent opacity={0.55} />
                        </mesh>
                      </group>
                    );
                  })}
            </group>
          )}
        </group>
      )}

      {renderChildren}

      <SurfaceMetricDimensionOverlay />
    </group>
  );
}

/**
 * Unified Interactive World & Surface Placement Stage for Live Preview Mode:
 * - Sweeping live reticle on floor or wall plane
 * - Tap-to-place anchor
 * - 1-finger drag slide to reposition anchor along plane
 * - 2-finger pinch to scale & twist to rotate scene anchor
 */
export function InteractiveWorldSurfacePreviewStage({
  orbitControlsRef,
}: {
  orbitControlsRef?: React.RefObject<any>;
}) {
  const objects = useEditorStore((state) => state.objects);
  const settings = useEditorStore((state) => state.settings);
  const updateObject = useEditorStore((state) => state.updateObject);
  const addToast = useEditorStore((state) => state.addToast);
  const { gl } = useThree();

  const [reticlePos, setReticlePos] = useState<[number, number, number]>([0, 0, 0.004]);
  const [isHovered, setIsHovered] = useState(false);

  const isSlidingRef = useRef(false);
  const slideStartedPosRef = useRef<[number, number] | null>(null);
  const hasSlidRef = useRef(false);

  const targetObj = Object.values(objects).find(
    (o) =>
      o.type === 'imageTarget' ||
      o.properties?.targetType === 'surface' ||
      o.properties?.targetType === 'world'
  );

  const orientation = targetObj?.properties?.surfaceOrientation || settings.surfaceOrientation || 'horizontal';
  const isVertical = orientation === 'vertical';

  // Touch 2-finger pinch scale & twist rotation directly on the Preview Canvas
  useEffect(() => {
    const dom = gl.domElement;
    if (!dom) return;

    let initialPinchDist = 0;
    let initialScale = 1;
    let initialTwistAngle = 0;
    let initialRotZ = 0;
    let activePinch = false;

    const getTouchMetrics = (touches: TouchList) => {
      const dx = touches[1].clientX - touches[0].clientX;
      const dy = touches[1].clientY - touches[0].clientY;
      return {
        dist: Math.hypot(dx, dy),
        angle: Math.atan2(dy, dx),
      };
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2 && targetObj) {
        activePinch = true;
        const m = getTouchMetrics(e.touches);
        initialPinchDist = Math.max(10, m.dist);
        initialTwistAngle = m.angle;
        initialScale = targetObj.scale?.[0] || 1;
        initialRotZ = targetObj.rotation?.[2] || 0;
        if (orbitControlsRef?.current) {
          orbitControlsRef.current.enabled = false;
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!activePinch || e.touches.length !== 2) return;
      const currentTarget = Object.values(useEditorStore.getState().objects).find(
        (o) =>
          o.type === 'imageTarget' ||
          o.properties?.targetType === 'surface' ||
          o.properties?.targetType === 'world'
      );
      if (!currentTarget) return;

      const m = getTouchMetrics(e.touches);
      const ratio = m.dist / initialPinchDist;
      const clampedScale = Math.max(0.2, Math.min(4.0, Number((initialScale * ratio).toFixed(3))));
      const deltaDeg = ((m.angle - initialTwistAngle) * 180) / Math.PI;
      const nextRotZ = Number((initialRotZ - deltaDeg).toFixed(1));

      useEditorStore.getState().updateObject(currentTarget.id, {
        scale: [clampedScale, clampedScale, clampedScale],
        rotation: [currentTarget.rotation[0], currentTarget.rotation[1], nextRotZ],
      });
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (activePinch && e.touches.length < 2) {
        activePinch = false;
        if (orbitControlsRef?.current) {
          orbitControlsRef.current.enabled = true;
        }
      }
    };

    // Desktop Shift + Wheel scale convenience & Alt + Drag twist convenience
    const onWheel = (e: WheelEvent) => {
      if (!e.shiftKey) return;
      const currentTarget = Object.values(useEditorStore.getState().objects).find(
        (o) =>
          o.type === 'imageTarget' ||
          o.properties?.targetType === 'surface' ||
          o.properties?.targetType === 'world'
      );
      if (!currentTarget) return;
      e.preventDefault();
      const s = currentTarget.scale?.[0] || 1;
      const next = Math.max(0.2, Math.min(4.0, Number((s * (e.deltaY > 0 ? 0.94 : 1.06)).toFixed(3))));
      useEditorStore.getState().updateObject(currentTarget.id, {
        scale: [next, next, next],
      });
    };

    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: true });
    dom.addEventListener('touchend', onTouchEnd);
    dom.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);
      dom.removeEventListener('touchend', onTouchEnd);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl, orbitControlsRef, targetObj?.id]);

  // Raycast helper onto active floor/wall plane
  const handlePlanePointerMove = (e: any) => {
    e.stopPropagation();
    setIsHovered(true);
    const px = Number(e.point.x.toFixed(3));
    const py = Number(e.point.y.toFixed(3));
    const pz = isVertical ? Number(e.point.z.toFixed(3)) : 0.004;
    setReticlePos([px, py, pz]);

    // 1-finger / Shift-drag slide mode when dragging on the placement surface
    if (isSlidingRef.current && targetObj) {
      if (slideStartedPosRef.current) {
        const dist = Math.hypot(e.clientX - slideStartedPosRef.current[0], e.clientY - slideStartedPosRef.current[1]);
        if (dist > 4) hasSlidRef.current = true;
      }
      if (hasSlidRef.current) {
        updateObject(targetObj.id, {
          position: [px, py, isVertical ? Number(e.point.z.toFixed(3)) : 0],
        });
      }
    }
  };

  const handlePlanePointerDown = (e: any) => {
    if (!targetObj) return;
    // Allow 1-finger slide when holding pointer on the floor plane near anchor OR Shift/Alt
    const distToAnchor = Math.hypot(e.point.x - targetObj.position[0], e.point.y - targetObj.position[1]);
    if (distToAnchor < 0.85 || e.shiftKey) {
      e.stopPropagation();
      isSlidingRef.current = true;
      hasSlidRef.current = false;
      slideStartedPosRef.current = [e.clientX || 0, e.clientY || 0];
      if (orbitControlsRef?.current) {
        orbitControlsRef.current.enabled = false;
      }
    }
  };

  const handlePlanePointerUp = (e: any) => {
    if (isSlidingRef.current) {
      isSlidingRef.current = false;
      if (orbitControlsRef?.current) {
        orbitControlsRef.current.enabled = true;
      }
      if (hasSlidRef.current) {
        e.stopPropagation();
        hasSlidRef.current = false;
        return;
      }
    }

    // Standard tap-to-place anchor
    if (!targetObj) return;
    e.stopPropagation();
    const newX = Number(e.point.x.toFixed(3));
    const newY = Number(e.point.y.toFixed(3));
    const newZ = isVertical ? Number(e.point.z.toFixed(3)) : 0;

    updateObject(targetObj.id, {
      position: [newX, newY, newZ],
    });
    playCachedAudio('/sounds/ui/click_soft.wav', false, 0.4);
    addToast(`Placed at ${newX.toFixed(2)}m, ${newY.toFixed(2)}m`);
  };

  return (
    <group>
      {/* Interactive Raycast Floor / Wall Plane */}
      <mesh
        position={[0, 0, 0]}
        rotation={isVertical ? [Math.PI / 2, 0, 0] : [0, 0, 0]}
        onPointerMove={handlePlanePointerMove}
        onPointerLeave={() => {
          setIsHovered(false);
          if (isSlidingRef.current) {
            isSlidingRef.current = false;
            if (orbitControlsRef?.current) orbitControlsRef.current.enabled = true;
          }
        }}
        onPointerDown={handlePlanePointerDown}
        onPointerUp={handlePlanePointerUp}
      >
        <planeGeometry args={[28, 28]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Soft Ground Contact Shadow Receiver */}
      <mesh
        position={[0, 0, -0.002]}
        rotation={isVertical ? [Math.PI / 2, 0, 0] : [0, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[14, 14]} />
        <shadowMaterial opacity={settings.shadowIntensity ?? 0.5} />
      </mesh>

      {/* Sweeping Live Placement Reticle */}
      <group position={reticlePos} rotation={isVertical ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
        <mesh>
          <ringGeometry args={[0.26, 0.285, 48]} />
          <meshBasicMaterial color="#10b981" transparent opacity={0.78} side={THREE.DoubleSide} />
        </mesh>
        <mesh>
          <ringGeometry args={[0.09, 0.11, 32]} />
          <meshBasicMaterial color="#34d399" transparent opacity={0.88} side={THREE.DoubleSide} />
        </mesh>
        <mesh>
          <circleGeometry args={[0.018, 16]} />
          <meshBasicMaterial color="#10b981" />
        </mesh>
        {isHovered && (
          <Html position={[0, 0.36, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="px-2 py-0.5 rounded bg-zinc-950/90 border border-emerald-500/40 text-emerald-300 text-[9px] font-mono tabular-nums whitespace-nowrap shadow-lg">
              Tap to place · {reticlePos[0].toFixed(2)}, {reticlePos[1].toFixed(2)} m
            </div>
          </Html>
        )}
      </group>

      <SurfaceMetricDimensionOverlay />
    </group>
  );
}
