import React, { useRef, useState, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useEditorStore } from '../../store/useEditorStore';

interface DimensionData {
  center: [number, number, number];
  size: [number, number, number];
  minZ: number;
  maxZ: number;
  footprintArea: number;
}

export function SurfaceMetricDimensionOverlay() {
  const { selectedObjectId, selectedObjectIds, objects, surfaceDimensionOverlayEnabled, settings } = useEditorStore();
  const { scene } = useThree();

  const [dimData, setDimData] = useState<DimensionData | null>(null);

  const activeId = selectedObjectId || (selectedObjectIds.length > 0 ? selectedObjectIds[0] : null);

  useFrame(() => {
    if (!surfaceDimensionOverlayEnabled) {
      if (dimData !== null) setDimData(null);
      return;
    }

    if (!activeId) {
      // If no single object selected, compute union of all root objects on surface
      const targetObj = Object.values(objects).find(o => o.type === 'imageTarget');
      if (targetObj && targetObj.children.length > 0) {
        const unionBox = new THREE.Box3();
        let hasObj = false;

        targetObj.children.forEach(childId => {
          const childMesh = scene.getObjectByName(childId);
          if (childMesh) {
            const b = new THREE.Box3().setFromObject(childMesh);
            if (!b.isEmpty()) {
              unionBox.union(b);
              hasObj = true;
            }
          }
        });

        if (hasObj && !unionBox.isEmpty()) {
          const center = new THREE.Vector3();
          const size = new THREE.Vector3();
          unionBox.getCenter(center);
          unionBox.getSize(size);

          setDimData({
            center: [center.x, center.y, center.z],
            size: [size.x, size.y, size.z],
            minZ: unionBox.min.z,
            maxZ: unionBox.max.z,
            footprintArea: size.x * size.y
          });
          return;
        }
      }

      if (dimData !== null) setDimData(null);
      return;
    }

    const objMesh = scene.getObjectByName(activeId);
    if (!objMesh) {
      if (dimData !== null) setDimData(null);
      return;
    }

    const box = new THREE.Box3().setFromObject(objMesh);
    if (box.isEmpty()) {
      if (dimData !== null) setDimData(null);
      return;
    }

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    setDimData({
      center: [center.x, center.y, center.z],
      size: [size.x, size.y, size.z],
      minZ: box.min.z,
      maxZ: box.max.z,
      footprintArea: size.x * size.y
    });
  });

  if (!surfaceDimensionOverlayEnabled || !dimData) return null;

  const [cx, cy, cz] = dimData.center;
  const [sx, sy, sz] = dimData.size;

  const widthCm = (sx * 100).toFixed(1);
  const depthCm = (sy * 100).toFixed(1);
  const heightCm = (sz * 100).toFixed(1);

  const halfX = sx / 2;
  const halfY = sy / 2;
  const halfZ = sz / 2;

  return (
    <group position={[cx, cy, cz]}>
      {/* 1. Bounding Wireframe Box */}
      <mesh>
        <boxGeometry args={[sx, sy, sz]} />
        <meshBasicMaterial color="#f59e0b" wireframe transparent opacity={0.35} />
      </mesh>

      {/* 2. Surface Footprint Outline on Base Plane */}
      <mesh position={[0, 0, -halfZ + 0.002]}>
        <planeGeometry args={[sx, sy]} />
        <meshBasicMaterial color="#10b981" transparent opacity={0.12} side={THREE.DoubleSide} />
      </mesh>

      {/* 3. Width (X-axis) measurement pill */}
      <Html position={[0, -halfY - 0.08, -halfZ]} center>
        <div className="px-2 py-0.5 rounded-full bg-neutral-950/90 border border-amber-500/50 text-amber-300 text-[10px] font-mono font-bold shadow-xl backdrop-blur-md whitespace-nowrap pointer-events-none select-none flex items-center gap-1">
          <span className="text-[8px] text-amber-400/80">W:</span>
          <span>{widthCm} cm</span>
          <span className="text-[8px] text-gray-400">({sx.toFixed(2)}m)</span>
        </div>
      </Html>

      {/* 4. Depth (Y-axis) measurement pill */}
      <Html position={[halfX + 0.08, 0, -halfZ]} center>
        <div className="px-2 py-0.5 rounded-full bg-neutral-950/90 border border-emerald-500/50 text-emerald-300 text-[10px] font-mono font-bold shadow-xl backdrop-blur-md whitespace-nowrap pointer-events-none select-none flex items-center gap-1">
          <span className="text-[8px] text-emerald-400/80">D:</span>
          <span>{depthCm} cm</span>
          <span className="text-[8px] text-gray-400">({sy.toFixed(2)}m)</span>
        </div>
      </Html>

      {/* 5. Height (Z-axis) measurement pill */}
      <Html position={[-halfX - 0.08, 0, 0]} center>
        <div className="px-2 py-0.5 rounded-full bg-neutral-950/90 border border-blue-500/50 text-blue-300 text-[10px] font-mono font-bold shadow-xl backdrop-blur-md whitespace-nowrap pointer-events-none select-none flex items-center gap-1">
          <span className="text-[8px] text-blue-400/80">H:</span>
          <span>{heightCm} cm</span>
          <span className="text-[8px] text-gray-400">({sz.toFixed(2)}m)</span>
        </div>
      </Html>

      {/* 6. Top Center Summary Pill */}
      <Html position={[0, 0, halfZ + 0.12]} center>
        <div className="px-2.5 py-1 rounded-xl bg-neutral-950/95 border border-white/20 text-white text-[10px] font-mono font-bold shadow-2xl backdrop-blur-md whitespace-nowrap pointer-events-none select-none flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-gray-300">Surface Footprint:</span>
          <span className="text-emerald-400">{dimData.footprintArea.toFixed(2)} m²</span>
        </div>
      </Html>
    </group>
  );
}
