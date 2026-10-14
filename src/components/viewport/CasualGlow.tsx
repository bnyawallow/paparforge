import React, { useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useEditorStore } from '../../store/useEditorStore';
import { SceneObject } from '../../types';

interface CasualGlowProps {
  id: string;
  obj: SceneObject;
  target: THREE.Object3D;
}

export function CasualGlowContainer() {
  const { scene } = useThree();
  const selectedObjectIds = useEditorStore(state => state.selectedObjectIds);
  const objects = useEditorStore(state => state.objects);
  const isPreviewMode = useEditorStore(state => state.isPreviewMode);
  const editorMode = useEditorStore(state => state.editorMode);

  if (isPreviewMode || editorMode !== 'casual' || !selectedObjectIds || selectedObjectIds.length === 0) {
    return null;
  }

  return (
    <>
      {selectedObjectIds.map(id => {
        const obj = objects[id];
        if (!obj || !obj.visible) return null;
        if (['hudCanvas', 'hudText', 'hudButton', 'hudImage', 'hudEmbed', 'icon2d'].includes(obj.type)) return null;

        const target = scene.getObjectByName(id);
        if (!target) return null;

        return <CasualGlow key={`casual-glow-${id}`} id={id} obj={obj} target={target} />;
      })}
    </>
  );
}

export function CasualGlow({ obj, target }: CasualGlowProps) {
  const haloRef = useRef<THREE.Mesh>(null);
  const auraRef = useRef<THREE.Mesh>(null);
  const [bounds, setBounds] = useState<{ center: [number, number, number]; size: [number, number, number]; minZ: number } | null>(null);

  useFrame((state) => {
    if (!target) return;
    const box = new THREE.Box3().setFromObject(target);
    if (box.isEmpty()) return;

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    const minZ = box.min.z;
    setBounds({
      center: [center.x, center.y, center.z],
      size: [Math.max(size.x, 0.2), Math.max(size.y, 0.2), Math.max(size.z, 0.2)],
      minZ: Number.isFinite(minZ) ? minZ : 0
    });

    const time = state.clock.getElapsedTime();
    const pulse = 1 + Math.sin(time * 3) * 0.05;
    const opacityPulse = 0.25 + Math.sin(time * 3) * 0.1;

    if (haloRef.current) {
      haloRef.current.scale.set(pulse, pulse, 1);
      (haloRef.current.material as THREE.MeshBasicMaterial).opacity = opacityPulse + 0.15;
    }

    if (auraRef.current) {
      auraRef.current.scale.set(pulse, pulse, pulse);
      (auraRef.current.material as THREE.MeshBasicMaterial).opacity = opacityPulse * 0.5;
    }
  });

  if (!bounds) return null;

  const [cx, cy, cz] = bounds.center;
  const [sx, sy, sz] = bounds.size;
  const radius = Math.max(sx, sy) * 0.65;
  const glowColor = '#38bdf8'; // Soft playful cyan-sky glow
  const auraColor = '#0284c7';

  return (
    <group position={[cx, cy, cz]} raycast={() => null}>
      {/* 1. Ground Surface Pedestal Halo Ring */}
      <mesh
        ref={haloRef}
        position={[0, 0, bounds.minZ - cz + 0.005]}
        rotation={[0, 0, 0]}
      >
        <ringGeometry args={[radius * 0.85, radius * 1.15, 48]} />
        <meshBasicMaterial
          color={glowColor}
          transparent
          opacity={0.35}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 2. Soft Concentric Dot Reticle under object */}
      <mesh position={[0, 0, bounds.minZ - cz + 0.004]}>
        <circleGeometry args={[radius * 0.25, 24]} />
        <meshBasicMaterial
          color={glowColor}
          transparent
          opacity={0.25}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 3. Volumetric Gentle Aura Hugging Object Bounds */}
      <mesh ref={auraRef}>
        <boxGeometry args={[sx * 1.08, sy * 1.08, sz * 1.08]} />
        <meshBasicMaterial
          color={auraColor}
          transparent
          opacity={0.12}
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 4. Rounded playful perimeter frame */}
      <mesh>
        <boxGeometry args={[sx * 1.05, sy * 1.05, sz * 1.05]} />
        <meshBasicMaterial
          color={glowColor}
          wireframe
          transparent
          opacity={0.22}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
