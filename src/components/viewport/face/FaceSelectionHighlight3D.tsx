import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SceneObject } from '../../../types';
import { useEditorStore } from '../../../store/useEditorStore';
import {
  createSoftGlowSphereMaterial,
  prefersReducedMotion,
} from '../SoftGlowHalo3D';

// Module-level scratchpads to ensure zero per-frame garbage collection
const _box = new THREE.Box3();
const _center = new THREE.Vector3();
const _size = new THREE.Vector3();

function findChildByIndexPath(root: THREE.Object3D, indexPath: string): THREE.Object3D | null {
  const parts = indexPath.split('-').map(Number);
  let cur: THREE.Object3D | null = root;
  for (let i = 1; i < parts.length; i++) {
    const idx = parts[i];
    if (!cur || !cur.children || idx < 0 || idx >= cur.children.length) return null;
    cur = cur.children[idx];
  }
  return cur;
}

interface FaceSelectionHighlight3DProps {
  obj: SceneObject;
  target: THREE.Object3D;
}

/**
 * Soft outer glow halo selection highlight for Face Tracking scenes.
 * - For wearables, GLBs, stickers, and FX: soft volumetric Fresnel outer halo hugging the object.
 * - For the Face Target itself (when selected via Hierarchy): soft cranial outer halo only,
 *   with no harsh wireframe corner brackets, orbital ticks, or dashed tethers.
 */
export const FaceSelectionHighlight3D: React.FC<FaceSelectionHighlight3DProps> = ({ obj, target }) => {
  const editorTheme = useEditorStore((state) => state.editorTheme);
  const selectedObjectIds = useEditorStore((state) => state.selectedObjectIds);

  const isLight = editorTheme === 'light';
  const isLocked = Boolean(obj.locked);
  const isFaceTarget = obj.type === 'imageTarget';
  const isPrimary = selectedObjectIds[0] === obj.id || selectedObjectIds.length === 1;
  const subPath = obj.properties?.selectedSubObjectPath as string | null | undefined;

  const accentHex = isLocked
    ? (isLight ? '#b45309' : '#fbbf24')
    : subPath
      ? (isLight ? '#0e7490' : '#22d3ee')
      : (isLight ? '#1d4ed8' : '#60a5fa');

  const haloRef = useRef<THREE.Mesh>(null);
  const reducedMotionRef = useRef(false);

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 28, 20), []);
  const outerHaloMat = useMemo(
    () =>
      createSoftGlowSphereMaterial(
        accentHex,
        isLight,
        isPrimary ? (isLight ? 0.44 : 0.62) : 0.28,
        2.5
      ),
    [accentHex, isLight, isPrimary]
  );

  useEffect(() => {
    reducedMotionRef.current = prefersReducedMotion();
  }, []);

  useEffect(() => {
    return () => {
      sphereGeo.dispose();
    };
  }, [sphereGeo]);

  useEffect(() => {
    return () => {
      outerHaloMat.dispose();
    };
  }, [outerHaloMat]);

  useFrame((state) => {
    if (!target || !haloRef.current) return;

    const baseOpacity = isPrimary ? (isLight ? 0.44 : 0.62) : 0.28;
    const pulse = reducedMotionRef.current
      ? 1.0
      : 0.9 + 0.1 * Math.sin(state.clock.getElapsedTime() * 2.2);
    outerHaloMat.uniforms.uOpacity.value = baseOpacity * pulse;

    if (isFaceTarget) {
      target.getWorldPosition(_center);
      haloRef.current.position.set(_center.x, _center.y - 0.008, _center.z);
      haloRef.current.scale.set(0.128, 0.132, 0.156);
      haloRef.current.visible = true;
      return;
    }

    let measureTarget: THREE.Object3D = target;
    if (subPath && obj.type === 'model') {
      let found: THREE.Object3D | null = null;
      target.traverse((node) => {
        if (!found && node.userData && node.userData.__isGltfRoot) {
          found = findChildByIndexPath(node, subPath);
        }
      });
      if (!found) {
        const direct = target.children.find((c) => c.children?.length > 0);
        if (direct && direct.children[0]) {
          found = findChildByIndexPath(direct.children[0], subPath);
        }
      }
      if (found) measureTarget = found;
    }

    _box.setFromObject(measureTarget);
    if (_box.isEmpty()) {
      haloRef.current.visible = false;
      return;
    }

    _box.getCenter(_center);
    _box.getSize(_size);

    const pad = Math.max(0.018, Math.max(_size.x, _size.y, _size.z) * 0.26);
    const rx = Math.max(0.028, _size.x * 0.62 + pad);
    const ry = Math.max(0.028, _size.y * 0.62 + pad);
    const rz = Math.max(0.028, _size.z * 0.62 + pad);

    haloRef.current.position.copy(_center);
    haloRef.current.scale.set(rx, ry, rz);
    haloRef.current.visible = true;
  });

  return (
    <mesh
      ref={haloRef}
      geometry={sphereGeo}
      material={outerHaloMat}
      raycast={() => null}
      renderOrder={1}
      visible={false}
    />
  );
};
