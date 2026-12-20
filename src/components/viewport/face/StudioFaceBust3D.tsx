import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useEditorStore } from '../../../store/useEditorStore';
import { FaceAnchorId, SceneObject } from '../../../types';
import {
  FACE_LANDMARK_LIST,
  STUDIO_HEAD_WIDTH_METERS,
  getFaceLandmark,
} from '../../../lib/face/faceLandmarks';
import {
  getFaceLightPreset,
  resolveMorphTargetValue,
} from '../../../lib/face/faceExpressions';
import { useSafeGLTF } from '../../../lib/assets/safeGltfLoader';
import { ErrorBoundary } from '../ErrorBoundary';

export const FACECAP_MODEL_URL = '/models/face/facecap.glb';
export const CLASSIC_SCAN_MODEL_URL = '/models/face/LeePerrySmith.glb';

interface RealHeadMeshProps {
  headModel: 'facecap' | 'classicScan';
  skinTone: string;
  skinRoughness: number;
  skinSheen: number;
  showMeshGuide: boolean;
  showOccluder: boolean;
  occluderXray: boolean;
  paintTexture: THREE.Texture | null;
  expressions: Record<string, number>;
  motionSim: boolean;
}

const RealHeadMeshContent: React.FC<RealHeadMeshProps> = ({
  headModel,
  skinTone,
  skinRoughness,
  skinSheen,
  showMeshGuide,
  showOccluder,
  occluderXray,
  paintTexture,
  expressions,
  motionSim,
}) => {
  const url = headModel === 'classicScan' ? CLASSIC_SCAN_MODEL_URL : FACECAP_MODEL_URL;
  const gltf = useSafeGLTF(url);
  const morphMeshesRef = useRef<THREE.Mesh[]>([]);
  const skinMaterialsRef = useRef<THREE.MeshPhysicalMaterial[]>([]);

  // Safely clone scene so we NEVER mutate or dispose cached geometry/material/textures
  const prepared = useMemo(() => {
    if (!gltf.scene) return null;

    const root = gltf.scene.clone(true);
    const createdMats: THREE.MeshPhysicalMaterial[] = [];
    const disposableMats: THREE.Material[] = [];
    const morphMeshes: THREE.Mesh[] = [];
    const geos: THREE.BufferGeometry[] = [];

    let bestMorphCount = -1;
    let primaryMesh: THREE.Mesh | null = null;
    let fallbackSkinMesh: THREE.Mesh | null = null;
    let largestVerts = -1;

    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const nameCombined = `${mesh.name || ''} ${mesh.parent?.name || ''} ${mesh.parent?.parent?.name || ''}`.toLowerCase();
        const isEye = nameCombined.includes('eye') && !nameCombined.includes('brow') && !nameCombined.includes('lash');
        const isTeeth = nameCombined.includes('teeth') || nameCombined.includes('tongue') || nameCombined.includes('gum');

        if (isEye) {
          const eyeMat = new THREE.MeshPhysicalMaterial({
            color: '#f4f6f9',
            roughness: 0.06,
            metalness: 0.02,
            clearcoat: 1,
            clearcoatRoughness: 0.03,
          });
          mesh.material = eyeMat;
          disposableMats.push(eyeMat);
        } else if (isTeeth) {
          const teethMat = new THREE.MeshStandardMaterial({
            color: '#ece6dc',
            roughness: 0.25,
            metalness: 0.0,
          });
          mesh.material = teethMat;
          disposableMats.push(teethMat);
        } else {
          // Primary skin surface — preserve classic scan diffuse/normal maps when available
          const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          const origMap = (origMat as THREE.MeshStandardMaterial)?.map || null;
          const origNormal = (origMat as THREE.MeshStandardMaterial)?.normalMap || null;

          const skinMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(skinTone),
            map: headModel === 'classicScan' ? origMap : null,
            normalMap: origNormal,
            normalScale: origNormal ? new THREE.Vector2(0.85, 0.85) : undefined,
            roughness: skinRoughness,
            metalness: 0.02,
            sheen: skinSheen,
            sheenRoughness: 0.55,
            sheenColor: new THREE.Color('#ffd8c2'),
            clearcoat: 0.08,
            clearcoatRoughness: 0.65,
          });
          mesh.material = skinMat;
          createdMats.push(skinMat);
          disposableMats.push(skinMat);
          geos.push(mesh.geometry);

          const vertCount = mesh.geometry?.attributes?.position?.count || 0;
          if (vertCount > largestVerts) {
            largestVerts = vertCount;
            fallbackSkinMesh = mesh;
          }
        }

        if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
          morphMeshes.push(mesh);
          const count = Object.keys(mesh.morphTargetDictionary).length;
          if (count > bestMorphCount) {
            bestMorphCount = count;
            primaryMesh = mesh;
          }
        }
      }
    });

    if (!primaryMesh) {
      primaryMesh = fallbackSkinMesh;
    }

    // Normalize orientation from glTF Y-up (+Z front) -> App Z-up (-Y front)
    root.rotation.set(Math.PI / 2, 0, 0);
    root.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const width = Math.max(0.001, size.x);
    const scale = STUDIO_HEAD_WIDTH_METERS / width;

    // Position so head sits centered with face surface forward toward -Y
    const offset = new THREE.Vector3(
      -center.x * scale,
      -center.y * scale - 0.006,
      -center.z * scale + 0.005
    );

    return {
      clonedScene: root,
      normScale: scale,
      normOffset: offset,
      headMeshGeometries: geos,
      morphMeshes,
      skinMaterials: createdMats,
      disposableMats,
      primaryMesh: primaryMesh as THREE.Mesh | null,
    };
  }, [gltf.scene, headModel]);

  useEffect(() => {
    morphMeshesRef.current = prepared?.morphMeshes || [];
    skinMaterialsRef.current = prepared?.skinMaterials || [];
  }, [prepared]);

  // Update PBR skin properties without re-cloning the GLTF hierarchy
  useEffect(() => {
    if (!prepared) return;
    const color = new THREE.Color(skinTone);
    prepared.skinMaterials.forEach((mat) => {
      mat.color.copy(color);
      mat.roughness = skinRoughness;
      mat.sheen = skinSheen;
      if (showOccluder && !occluderXray) {
        // Real AR Depth-Buffer Occlusion mode: writes depth, hides color so behind-head items clip accurately
        mat.colorWrite = false;
        mat.depthWrite = true;
        mat.transparent = false;
        mat.opacity = 1;
      } else if (showOccluder && occluderXray) {
        mat.colorWrite = true;
        mat.depthWrite = false;
        mat.transparent = true;
        mat.opacity = 0.28;
        mat.color.set('#818cf8');
      } else {
        mat.colorWrite = true;
        mat.depthWrite = true;
        mat.transparent = false;
        mat.opacity = 1;
      }
      mat.needsUpdate = true;
    });
  }, [prepared, skinTone, skinRoughness, skinSheen, showOccluder, occluderXray]);

  // Dispose only the cloned materials we allocated on unmount / headModel switch
  useEffect(() => {
    if (!prepared) return;
    return () => {
      prepared.disposableMats.forEach((m) => m.dispose());
    };
  }, [prepared]);

  // Smoothly damp ARKit morph targets every frame
  useFrame((state, delta) => {
    if (!morphMeshesRef.current.length) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const autoBlink = motionSim ? Math.pow(Math.max(0, Math.sin(t * 0.85) - 0.96) / 0.04, 2) : 0;
    const autoBreathSmile = motionSim ? Math.max(0, Math.sin(t * 0.45) * 0.14) : 0;

    morphMeshesRef.current.forEach((mesh) => {
      const dict = mesh.morphTargetDictionary;
      const infl = mesh.morphTargetInfluences;
      if (!dict || !infl) return;

      for (const [morphName, idx] of Object.entries(dict)) {
        let target = resolveMorphTargetValue(morphName, expressions);
        if (motionSim) {
          if (morphName === 'eyeBlink_L' || morphName === 'eyeBlink_R') {
            target = Math.max(target, autoBlink);
          } else if (morphName === 'mouthSmile_L' || morphName === 'mouthSmile_R') {
            target = Math.min(1, target + autoBreathSmile);
          }
        }
        infl[idx] = THREE.MathUtils.damp(infl[idx], target, 10, dt);
      }
    });
  });

  if (gltf.status === 'error') {
    return (
      <group>
        <mesh position={[0, 0, 0.005]} scale={[0.085, 0.1, 0.115]}>
          <sphereGeometry args={[1, 28, 28]} />
          <meshStandardMaterial color={skinTone} roughness={skinRoughness} />
        </mesh>
        <Html center position={[0, 0, 0.16]} zIndexRange={[50, 0]}>
          <div className="px-2.5 py-1 rounded-md bg-zinc-900/90 border border-amber-500/30 text-[10px] font-medium text-amber-200 whitespace-nowrap select-none pointer-events-none">
            Head mesh unavailable — using fallback
          </div>
        </Html>
      </group>
    );
  }

  if (!prepared) {
    return <HeadLoadingFallback />;
  }

  const { clonedScene, normScale, normOffset, headMeshGeometries, primaryMesh } = prepared;

  return (
    <group position={[normOffset.x, normOffset.y, normOffset.z]} scale={[normScale, normScale, normScale]}>
      <primitive object={clonedScene} />

      {/* Live UV Face-Paint Overlay */}
      {paintTexture && primaryMesh && (
        <mesh
          geometry={primaryMesh.geometry}
          position={primaryMesh.position}
          rotation={primaryMesh.rotation}
          scale={primaryMesh.scale.clone().multiplyScalar(1.003)}
          renderOrder={3}
        >
          <meshStandardMaterial
            map={paintTexture}
            transparent
            opacity={0.95}
            depthWrite={false}
            roughness={0.55}
            metalness={0.05}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      )}

      {/* UV Wireframe Topology Guide */}
      {showMeshGuide && primaryMesh && headMeshGeometries.length > 0 && (
        <mesh
          geometry={primaryMesh.geometry}
          position={primaryMesh.position}
          rotation={primaryMesh.rotation}
          scale={primaryMesh.scale.clone().multiplyScalar(1.006)}
          renderOrder={4}
        >
          <meshBasicMaterial
            color="#a78bfa"
            wireframe
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
};

/**
 * Clean minimal placeholder shown strictly while the real GLB head mesh fetches.
 */
const HeadLoadingFallback: React.FC = () => (
  <group>
    <mesh position={[0, 0, 0.005]} scale={[0.085, 0.102, 0.116]}>
      <sphereGeometry args={[1, 24, 24]} />
      <meshStandardMaterial color="#3f3f46" wireframe transparent opacity={0.35} />
    </mesh>
    <Html center position={[0, 0, 0.16]} zIndexRange={[50, 0]}>
      <div className="px-2.5 py-1 rounded-md bg-zinc-900/90 border border-white/10 text-[10px] font-medium text-zinc-200 whitespace-nowrap select-none pointer-events-none">
        Loading 3D head mesh…
      </div>
    </Html>
  </group>
);

export const StudioFaceBust3D: React.FC<{ obj: SceneObject; children?: React.ReactNode }> = ({
  obj,
  children,
}) => {
  const settings = useEditorStore((state) => state.settings);
  const updateSettings = useEditorStore((state) => state.updateSettings);
  const selectObject = useEditorStore((state) => state.selectObject);
  const isPreviewMode = useEditorStore((state) => state.isPreviewMode);

  const [hoveredAnchor, setHoveredAnchor] = useState<FaceAnchorId | null>(null);
  const [paintTexture, setPaintTexture] = useState<THREE.Texture | null>(null);

  const headRigRef = useRef<THREE.Group>(null);

  const activeAnchor: FaceAnchorId = settings.faceAnchor || 'head';
  const showMeshGuide = settings.showFaceMesh ?? false;
  const showLandmarks = settings.faceLandmarkWireframe ?? true;
  const showOccluder = settings.showFaceOccluder ?? false;
  const occluderXray = settings.faceOccluderXray ?? settings.faceOccluderGhost ?? false;
  const motionSim = settings.faceMotionSimEnabled ?? true;

  const headModel = settings.faceHeadModel || 'facecap';
  const skinTone = settings.faceSkinTone || '#e2b596';
  const skinRoughness = settings.faceSkinRoughness ?? 0.56;
  const skinSheen = settings.faceSkinSheen ?? 0.35;
  const lightPreset = getFaceLightPreset(settings.faceLightPreset);
  const expressions = settings.faceExpressions || {};
  const poseOffset = settings.facePoseOffset || [0, 0, 0];
  const paintDataUrl = settings.facePaintTextureUrl || '';

  // Load live UV paint data URL into a Three.js CanvasTexture cleanly
  useEffect(() => {
    if (!paintDataUrl) {
      setPaintTexture((prev) => {
        prev?.dispose();
        return null;
      });
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false;
      tex.needsUpdate = true;
      setPaintTexture((prev) => {
        prev?.dispose();
        return tex;
      });
    };
    img.src = paintDataUrl;

    return () => {
      cancelled = true;
    };
  }, [paintDataUrl]);

  // Smooth pose rig + optional gentle tracking motion simulation (children ride WITH the head!)
  useFrame((state, delta) => {
    if (!headRigRef.current) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();

    const [pitchDeg, yawDeg, rollDeg] = poseOffset;
    const targetX = THREE.MathUtils.degToRad(pitchDeg) + (motionSim ? Math.sin(t * 0.72) * 0.045 : 0);
    const targetZ = THREE.MathUtils.degToRad(yawDeg) + (motionSim ? Math.sin(t * 0.55) * 0.14 : 0);
    const targetY = THREE.MathUtils.degToRad(rollDeg) + (motionSim ? Math.sin(t * 0.43) * 0.035 : 0);

    headRigRef.current.rotation.x = THREE.MathUtils.damp(headRigRef.current.rotation.x, targetX, 8, dt);
    headRigRef.current.rotation.z = THREE.MathUtils.damp(headRigRef.current.rotation.z, targetZ, 8, dt);
    headRigRef.current.rotation.y = THREE.MathUtils.damp(headRigRef.current.rotation.y, targetY, 8, dt);
  });

  const activeLandmarkMeta = getFaceLandmark(activeAnchor);

  return (
    <group
      position={obj.position}
      rotation={obj.rotation}
      scale={obj.scale}
      onClick={(e) => {
        if (!isPreviewMode) {
          e.stopPropagation();
          selectObject(obj.id);
        }
      }}
    >
      {/* Dedicated 3-Point Face Studio Lighting Rig (Key / Fill / Rim) */}
      <hemisphereLight
        args={[lightPreset.hemiSky, lightPreset.hemiGround, lightPreset.hemiIntensity]}
      />
      <directionalLight
        position={lightPreset.keyPos}
        color={lightPreset.keyColor}
        intensity={lightPreset.keyIntensity}
      />
      <directionalLight
        position={lightPreset.fillPos}
        color={lightPreset.fillColor}
        intensity={lightPreset.fillIntensity}
      />
      <directionalLight
        position={lightPreset.rimPos}
        color={lightPreset.rimColor}
        intensity={lightPreset.rimIntensity}
      />

      {/* Minimalist Architectural Studio Pedestal Disc */}
      <group position={[0, 0, -0.205]}>
        <mesh receiveShadow>
          <cylinderGeometry args={[0.16, 0.175, 0.012, 48]} />
          <meshStandardMaterial color="#18181b" roughness={0.62} metalness={0.32} />
        </mesh>
        <mesh position={[0, 0, 0.0068]}>
          <ringGeometry args={[0.145, 0.149, 64]} />
          <meshBasicMaterial color="#6366f1" transparent opacity={0.45} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Subtle forward -Y camera indicator tick */}
      <group position={[0, -0.205, -0.197]} rotation={[0, 0, Math.PI]}>
        <mesh>
          <coneGeometry args={[0.009, 0.022, 3]} />
          <meshBasicMaterial color="#818cf8" transparent opacity={0.75} />
        </mesh>
      </group>

      {/* Animated Real Head Rig — All wearables & stickers are parented inside here */}
      <group ref={headRigRef}>
        <ErrorBoundary
          fallback={
            <mesh position={[0, 0, 0.005]} scale={[0.085, 0.1, 0.115]}>
              <sphereGeometry args={[1, 28, 28]} />
              <meshStandardMaterial color={skinTone} roughness={skinRoughness} />
            </mesh>
          }
        >
          <Suspense fallback={<HeadLoadingFallback />}>
            <RealHeadMeshContent
              headModel={headModel}
              skinTone={skinTone}
              skinRoughness={skinRoughness}
              skinSheen={skinSheen}
              showMeshGuide={showMeshGuide}
              showOccluder={showOccluder}
              occluderXray={occluderXray}
              paintTexture={paintTexture}
              expressions={expressions}
              motionSim={motionSim}
            />
          </Suspense>
        </ErrorBoundary>

        {/* Active Anchor Halo Ring */}
        {!isPreviewMode && showLandmarks && (
          <group position={activeLandmarkMeta.position} rotation={[Math.PI / 2, 0, 0]}>
            <mesh>
              <ringGeometry args={[0.011, 0.014, 28]} />
              <meshBasicMaterial color="#a5b4fc" transparent opacity={0.85} side={THREE.DoubleSide} />
            </mesh>
          </group>
        )}

        {/* Clickable Facial Landmark Pins */}
        {!isPreviewMode && showLandmarks && (
          <group>
            {FACE_LANDMARK_LIST.map((lm) => {
              const isActive = lm.id === activeAnchor;
              const isHovered = lm.id === hoveredAnchor;
              if (lm.id === 'head') return null;

              return (
                <group key={lm.id} position={lm.position}>
                  <mesh
                    onPointerOver={(e) => {
                      e.stopPropagation();
                      setHoveredAnchor(lm.id);
                    }}
                    onPointerOut={() => setHoveredAnchor(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      updateSettings({ faceAnchor: lm.id });
                      selectObject(obj.id);
                    }}
                  >
                    <sphereGeometry args={[isActive ? 0.0052 : 0.0036, 12, 12]} />
                    <meshBasicMaterial
                      color={isActive ? '#818cf8' : isHovered ? '#38bdf8' : '#e4e4e7'}
                      transparent
                      opacity={isActive ? 0.95 : isHovered ? 0.9 : 0.55}
                      depthTest={false}
                    />
                  </mesh>

                  {(isHovered || isActive) && (
                    <Html center distanceFactor={0.55} position={[0, -0.012, 0.014]} zIndexRange={[80, 0]}>
                      <div
                        className={`px-1.5 py-0.5 rounded text-[9px] font-medium whitespace-nowrap select-none pointer-events-none border ${
                          isActive
                            ? 'bg-indigo-600/95 border-indigo-400/70 text-white'
                            : 'bg-zinc-950/90 border-white/15 text-zinc-200'
                        }`}
                      >
                        {lm.shortLabel}
                      </div>
                    </Html>
                  )}
                </group>
              );
            })}
          </group>
        )}

        {/* Attached stickers, glasses, masks & headwear */}
        {children}
      </group>
    </group>
  );
};
