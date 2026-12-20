import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { SceneObject } from '../../../types';
import { useEditorStore } from '../../../store/useEditorStore';

interface HybridStickerMesh3DProps {
  obj: SceneObject;
}

/**
 * Renders 2D alpha-cutout decals and 3D hybrid depth-card stickers with razor-sharp
 * transparent vector silhouettes, SRGB textures, and layered specular/metallic rims.
 */
export function HybridStickerMesh3D({ obj }: HybridStickerMesh3DProps) {
  const props = obj.properties || {};
  const textureUrl = props.textureUrl || props.imageUrl || props.url || '';
  const stickerMode: '2d-decal' | '3d-hybrid' = props.stickerMode || '2d-decal';
  const stickerDepth = typeof props.stickerDepth === 'number' ? props.stickerDepth : 0.008;
  const rimColor = props.rimColor || '#22d3ee';
  const opacity = props.opacity ?? 1;
  const doubleSided = props.doubleSided ?? true;
  const alphaCutoff = props.alphaCutoff ?? 0.08;
  const finishPreset = props.finishPreset || 'glossy';
  const wireframeEnabled = useEditorStore((state) => state.wireframeEnabled) || Boolean(props.wireframe);

  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!textureUrl) {
      setTexture(null);
      return;
    }

    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');

    loader.load(
      textureUrl,
      (loaded) => {
        if (cancelled) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = 8;
        loaded.needsUpdate = true;
        setTexture((prev) => {
          if (prev && prev !== loaded) prev.dispose();
          return loaded;
        });
      },
      undefined,
      () => {
        if (!cancelled) setTexture(null);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [textureUrl]);

  const isHybrid3D = stickerMode === '3d-hybrid';
  const isMetallic = finishPreset === 'metallic';
  const isNeon = finishPreset === 'neon';
  const isGlossy = finishPreset === 'glossy';

  // Local offset: plane lies on XY, facing +Z when rotated [90, 0, 0] (towards -Y camera)
  const side = doubleSided ? THREE.DoubleSide : THREE.FrontSide;
  const depthFactor = Math.max(0.002, Math.min(0.04, stickerDepth));
  // Normalize back offset against object's Z scale if tiny
  const localBackOffset = -Math.max(0.015, depthFactor * 2.2);

  return (
    <group>
      {/* Front high-res alpha-cutout sticker face */}
      <mesh position={[0, 0, 0.002]} castShadow={isHybrid3D}>
        <planeGeometry args={[1, 1]} />
        {texture ? (
          <meshPhysicalMaterial
            key={texture.uuid}
            map={texture}
            color={props.color || '#ffffff'}
            transparent
            opacity={opacity}
            alphaTest={alphaCutoff}
            roughness={props.roughness ?? (isGlossy ? 0.16 : isMetallic ? 0.24 : 0.6)}
            metalness={props.metalness ?? (isMetallic ? 0.72 : 0.08)}
            clearcoat={props.clearcoat ?? (isGlossy || isMetallic ? 0.8 : 0.1)}
            clearcoatRoughness={0.12}
            emissive={isNeon ? props.emissiveColor || rimColor : '#000000'}
            emissiveIntensity={isNeon ? (props.emissiveIntensity ?? 0.55) : 0}
            side={side}
            wireframe={wireframeEnabled}
          />
        ) : (
          <meshStandardMaterial
            color={props.color || '#8b5cf6'}
            transparent
            opacity={opacity}
            roughness={0.4}
            side={side}
            wireframe={wireframeEnabled}
          />
        )}
      </mesh>

      {/* 3D Hybrid Layered Silhouette Rim & Bevel Shadow Backing */}
      {isHybrid3D && texture && (
        <mesh position={[0, 0, localBackOffset]} scale={[1.015, 1.015, 1]}>
          <planeGeometry args={[1, 1]} />
          <meshPhysicalMaterial
            key={`${texture.uuid}_rim`}
            map={texture}
            color={rimColor}
            transparent
            opacity={Math.min(1, opacity * 0.92)}
            alphaTest={alphaCutoff}
            roughness={isMetallic ? 0.18 : 0.28}
            metalness={isMetallic ? 0.9 : 0.4}
            emissive={isNeon ? rimColor : '#000000'}
            emissiveIntensity={isNeon ? 0.45 : 0}
            side={side}
            wireframe={wireframeEnabled}
          />
        </mesh>
      )}
    </group>
  );
}
