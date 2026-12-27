import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useEditorStore } from '../../../store/useEditorStore';
import { FaceAnchorId, SceneObject } from '../../../types';
import {
  FACE_LANDMARK_LIST,
  FACE_LANDMARKS,
  STUDIO_HEAD_OCCLUDER_FALLBACK_POS,
  STUDIO_HEAD_OCCLUDER_FALLBACK_SCALE,
  STUDIO_HEAD_OCCLUDER_NORM_POS,
  STUDIO_HEAD_OCCLUDER_NORM_SCALE,
  STUDIO_HEAD_OCCLUDER_URL,
  STUDIO_HEAD_WIDTH_METERS,
} from '../../../lib/face/faceLandmarks';
import {
  getFaceLightPreset,
  resolveMorphTargetValue,
} from '../../../lib/face/faceExpressions';
import { useSafeGLTF } from '../../../lib/assets/safeGltfLoader';
import { useTheme } from '../../../lib/theme';
import { liveMediaPipeFaceState } from '../../../lib/face/mediapipeFaceTracker';
import { ErrorBoundary } from '../ErrorBoundary';
import { SoftOverlayGlowMesh } from '../SoftGlowHalo3D';

export const FACECAP_MODEL_URL = '/models/face/facecap.glb';
export const CLASSIC_SCAN_MODEL_URL = '/models/face/LeePerrySmith.glb';

interface LiveLandmarkPoint {
  position: [number, number, number];
  quaternion: THREE.Quaternion;
}

type LiveLandmarkMap = Record<FaceAnchorId, LiveLandmarkPoint>;

const _tmpV = new THREE.Vector3();
const _tmpN = new THREE.Vector3();
const _ringDefaultNormal = new THREE.Vector3(0, 0, 1);
const _defaultQuat = new THREE.Quaternion().setFromUnitVectors(
  _ringDefaultNormal,
  new THREE.Vector3(0, -1, 0)
);

// Shared unit geometries across all 9 facial landmark reticles (avoids 27 per-mount buffers)
const _landmarkHitGeo = new THREE.CircleGeometry(0.011, 16);
const _landmarkDotGeo = new THREE.CircleGeometry(1, 16);
const _landmarkRingGeo = new THREE.RingGeometry(0.76, 1, 24);

function getVertexBox(mesh: THREE.Mesh, filter?: (v: THREE.Vector3) => boolean): THREE.Box3 {
  const box = new THREE.Box3();
  const pos = mesh.geometry?.attributes?.position;
  if (!pos) return box;
  for (let i = 0; i < pos.count; i++) {
    _tmpV.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    if (!filter || filter(_tmpV)) {
      box.expandByPoint(_tmpV);
    }
  }
  return box;
}

function makeTangentQuat(normal: THREE.Vector3): THREE.Quaternion {
  const n = normal.clone().normalize();
  if (!Number.isFinite(n.lengthSq()) || n.lengthSq() < 0.001) {
    return _defaultQuat.clone();
  }
  return new THREE.Quaternion().setFromUnitVectors(_ringDefaultNormal, n);
}

/**
 * Computes exact surface-projected facial landmarks directly from the normalized
 * head mesh vertices & eyeball geometry so anchor markers sit flush on the skin
 * with zero floating gap or offset across both ARKit Head and Classic Scan.
 */
function computeLiveLandmarks(
  primaryMesh: THREE.Mesh | null,
  eyeLeftMesh: THREE.Mesh | null,
  eyeRightMesh: THREE.Mesh | null,
  teethMesh: THREE.Mesh | null,
  isClassicScan: boolean
): LiveLandmarkMap {
  const result = {} as LiveLandmarkMap;

  // Seed with calibrated canonical coordinates
  FACE_LANDMARK_LIST.forEach((lm) => {
    result[lm.id] = {
      position: [...lm.position],
      quaternion: _defaultQuat.clone(),
    };
  });

  if (!primaryMesh) return result;

  const posAttr = primaryMesh.geometry?.attributes?.position;
  if (!posAttr) return result;

  const raycaster = new THREE.Raycaster();
  const normalOffset = 0.0018;

  const snapFrontRay = (
    id: FaceAnchorId,
    x: number,
    z: number,
    fallbackPos: [number, number, number]
  ) => {
    raycaster.set(new THREE.Vector3(x, -0.5, z), new THREE.Vector3(0, 1, 0));
    const hits = raycaster.intersectObject(primaryMesh, false);
    if (hits.length > 0 && hits[0].point.y < 0.02) {
      const h = hits[0];
      _tmpN.set(0, -1, 0);
      if (h.face) {
        _tmpN.copy(h.face.normal).transformDirection(primaryMesh.matrixWorld).normalize();
        // Ensure normal points outward toward -Y camera
        if (_tmpN.y > 0) _tmpN.negate();
      }
      const p = h.point.clone().addScaledVector(_tmpN, normalOffset);
      result[id] = {
        position: [p.x, p.y, p.z],
        quaternion: makeTangentQuat(_tmpN),
      };
      return;
    }
    result[id] = {
      position: fallbackPos,
      quaternion: _defaultQuat.clone(),
    };
  };

  // Sample exact vertex extrema within cranial bounds (skip neck/shoulders on Classic Scan)
  const zMinFilter = isClassicScan ? -0.105 : -1;
  let noseTip = new THREE.Vector3(0, Infinity, 0);
  let leftEar = new THREE.Vector3(Infinity, 0, 0);
  let rightEar = new THREE.Vector3(-Infinity, 0, 0);
  let chinBot = new THREE.Vector3(0, 0, Infinity);
  let crownTop = new THREE.Vector3(0, 0, -Infinity);

  for (let i = 0; i < posAttr.count; i++) {
    _tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(primaryMesh.matrixWorld);
    if (_tmpV.z < zMinFilter) continue;
    if (Math.abs(_tmpV.x) < 0.01 && _tmpV.y < noseTip.y) noseTip.copy(_tmpV);
    if (_tmpV.x < leftEar.x) leftEar.copy(_tmpV);
    if (_tmpV.x > rightEar.x) rightEar.copy(_tmpV);
    if (Math.abs(_tmpV.x) < 0.015 && _tmpV.z < chinBot.z) chinBot.copy(_tmpV);
    if (Math.abs(_tmpV.x) < 0.015 && _tmpV.z > crownTop.z) crownTop.copy(_tmpV);
  }

  // Eyes: use real cornea front for facecap.glb, raycast surface for closed-eye Classic Scan
  let eyeZ = 0.004;
  if (eyeLeftMesh && eyeRightMesh) {
    const eLb = getVertexBox(eyeLeftMesh);
    const eRb = getVertexBox(eyeRightMesh);
    const eLc = new THREE.Vector3();
    const eRc = new THREE.Vector3();
    eLb.getCenter(eLc);
    eRb.getCenter(eRc);
    eyeZ = (eLc.z + eRc.z) * 0.5;

    const lFront = new THREE.Vector3(0, -1, 0);
    result.leftEye = {
      position: [eLc.x, eLb.min.y - normalOffset, eyeZ],
      quaternion: makeTangentQuat(lFront),
    };
    result.rightEye = {
      position: [eRc.x, eRb.min.y - normalOffset, eyeZ],
      quaternion: makeTangentQuat(lFront),
    };
  } else {
    snapFrontRay('leftEye', -0.0294, eyeZ, [...FACE_LANDMARKS.leftEye.position]);
    snapFrontRay('rightEye', 0.0294, eyeZ, [...FACE_LANDMARKS.rightEye.position]);
  }

  // Nose bridge at eye line
  snapFrontRay('nose', 0, eyeZ, [...FACE_LANDMARKS.nose.position]);

  // Forehead (~64mm above eye line)
  snapFrontRay('forehead', 0, Math.min(crownTop.z - 0.032, eyeZ + 0.064), [
    ...FACE_LANDMARKS.forehead.position,
  ]);

  // Nose tip (exact most-forward midline vertex)
  if (Number.isFinite(noseTip.y)) {
    const tipNorm = new THREE.Vector3(0, -1, 0);
    result.noseTip = {
      position: [noseTip.x, noseTip.y - normalOffset, noseTip.z],
      quaternion: makeTangentQuat(tipNorm),
    };
  }

  // Mouth (teeth center Z when present, otherwise calibrated -0.053m)
  let mouthZ = -0.053;
  if (teethMesh) {
    const tb = getVertexBox(teethMesh);
    const tc = new THREE.Vector3();
    tb.getCenter(tc);
    if (Number.isFinite(tc.z)) mouthZ = tc.z;
  }
  snapFrontRay('mouth', 0, mouthZ, [...FACE_LANDMARKS.mouth.position]);

  // Chin (~10-12mm above lowest chin contour)
  const chinZ = Number.isFinite(chinBot.z) ? Math.max(-0.095, chinBot.z + 0.01) : -0.094;
  snapFrontRay('chin', 0, chinZ, [...FACE_LANDMARKS.chin.position]);

  // Left & Right Ears (exact lateral cranial extrema, oriented outward ±X)
  if (Number.isFinite(leftEar.x)) {
    result.leftEar = {
      position: [leftEar.x - normalOffset, leftEar.y, leftEar.z],
      quaternion: makeTangentQuat(new THREE.Vector3(-1, 0, 0)),
    };
  }
  if (Number.isFinite(rightEar.x)) {
    result.rightEar = {
      position: [rightEar.x + normalOffset, rightEar.y, rightEar.z],
      quaternion: makeTangentQuat(new THREE.Vector3(1, 0, 0)),
    };
  }

  return result;
}

interface RealHeadMeshProps {
  headModel: 'facecap' | 'classicScan';
  skinTone: string;
  skinRoughness: number;
  skinSheen: number;
  showMeshGuide: boolean;
  showOccluder: boolean;
  occluderXray: boolean;
  isLight: boolean;
  paintTexture: THREE.Texture | null;
  maskTexture: THREE.Texture | null;
  maskOpacity: number;
  beautyTexture: THREE.Texture | null;
  beautyOpacity: number;
  expressions: Record<string, number>;
  motionSim: boolean;
  isPreviewMode: boolean;
  onLandmarksReady: (landmarks: LiveLandmarkMap) => void;
}

function getGeometryMorphCount(geom: THREE.BufferGeometry | null | undefined): number {
  if (!geom?.morphAttributes) return 0;
  return (
    geom.morphAttributes.position?.length ??
    geom.morphAttributes.normal?.length ??
    geom.morphAttributes.color?.length ??
    0
  );
}

function syncOverlayMorphTargets(
  overlay: THREE.Mesh | null,
  source: THREE.Mesh | null | undefined
) {
  if (!overlay) return;
  const geom = overlay.geometry as THREE.BufferGeometry | undefined;
  const morphCount = getGeometryMorphCount(geom);
  if (morphCount > 0) {
    if (!overlay.morphTargetInfluences || overlay.morphTargetInfluences.length !== morphCount) {
      overlay.updateMorphTargets();
    }
    if (!overlay.morphTargetInfluences || overlay.morphTargetInfluences.length !== morphCount) {
      overlay.morphTargetInfluences = new Array(morphCount).fill(0);
    }
    if (source?.morphTargetInfluences) {
      const dst = overlay.morphTargetInfluences;
      const src = source.morphTargetInfluences;
      for (let i = 0; i < Math.min(dst.length, src.length); i++) {
        dst[i] = src[i];
      }
    }
  } else {
    overlay.morphTargetInfluences = undefined;
    overlay.morphTargetDictionary = undefined;
  }
}

const RealHeadMeshContent: React.FC<RealHeadMeshProps> = ({
  headModel,
  skinTone,
  skinRoughness,
  skinSheen,
  showMeshGuide,
  showOccluder,
  occluderXray,
  isLight,
  paintTexture,
  maskTexture,
  maskOpacity,
  beautyTexture,
  beautyOpacity,
  expressions,
  motionSim,
  isPreviewMode,
  onLandmarksReady,
}) => {
  const url = headModel === 'classicScan' ? CLASSIC_SCAN_MODEL_URL : FACECAP_MODEL_URL;
  const [reloadNonce, setReloadNonce] = useState(0);
  const gltf = useSafeGLTF(url, reloadNonce);
  const morphMeshesRef = useRef<THREE.Mesh[]>([]);
  const maskOverlayRef = useRef<THREE.Mesh | null>(null);
  const beautyOverlayRef = useRef<THREE.Mesh | null>(null);
  const paintOverlayRef = useRef<THREE.Mesh | null>(null);
  const wireframeOverlayRef = useRef<THREE.Mesh | null>(null);
  const skinMaterialsRef = useRef<THREE.MeshPhysicalMaterial[]>([]);

  // Safely clone, level, and normalize from ACTUAL head vertices (never morph-inflated Box3 or bust shoulders)
  const prepared = useMemo(() => {
    if (!gltf.scene) return null;

    const root = gltf.scene.clone(true);
    // Strip the baked off-axis tilt inside facecap.glb so the head sits dead-level & symmetrical
    root.traverse((n) => {
      if (n.name === 'grp_transform') {
        n.quaternion.identity();
      }
    });

    const createdMats: THREE.MeshPhysicalMaterial[] = [];
    const disposableMats: THREE.Material[] = [];
    const morphMeshes: THREE.Mesh[] = [];
    const geos: THREE.BufferGeometry[] = [];

    let bestMorphCount = -1;
    let primaryMesh: THREE.Mesh | null = null;
    let fallbackSkinMesh: THREE.Mesh | null = null;
    let eyeLeftMesh: THREE.Mesh | null = null;
    let eyeRightMesh: THREE.Mesh | null = null;
    let teethMesh: THREE.Mesh | null = null;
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
          if (nameCombined.includes('left')) eyeLeftMesh = mesh;
          else if (nameCombined.includes('right')) eyeRightMesh = mesh;

          const eyeMat = new THREE.MeshPhysicalMaterial({
            color: '#f4f6f9',
            roughness: 0.08,
            metalness: 0.02,
            clearcoat: 0.9,
            clearcoatRoughness: 0.05,
          });
          mesh.material = eyeMat;
          disposableMats.push(eyeMat);
        } else if (isTeeth) {
          teethMesh = mesh;
          const teethMat = new THREE.MeshStandardMaterial({
            color: '#ece6dc',
            roughness: 0.28,
            metalness: 0.0,
          });
          mesh.material = teethMat;
          disposableMats.push(teethMat);
        } else {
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
            clearcoat: 0.06,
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

        const morphCount = getGeometryMorphCount(mesh.geometry);
        if (morphCount > 0 && (!mesh.morphTargetInfluences || mesh.morphTargetInfluences.length !== morphCount)) {
          mesh.updateMorphTargets();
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

    // Measure ACTUAL cranial vertices (excludes morph-target bounds inflation & bust shoulders)
    const isClassicScan = headModel === 'classicScan';
    const cranialBox = primaryMesh
      ? getVertexBox(primaryMesh, isClassicScan ? (v) => v.z > -0.8 : undefined)
      : new THREE.Box3().setFromObject(root);

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    cranialBox.getSize(size);
    cranialBox.getCenter(center);

    const width = Math.max(0.001, size.x);
    const scale = STUDIO_HEAD_WIDTH_METERS / width;

    // Position inside wrapper so cranial center sits cleanly at [0, 0, 0]
    const wrapper = new THREE.Group();
    wrapper.scale.setScalar(scale);
    wrapper.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
    wrapper.add(root);
    wrapper.updateMatrixWorld(true);

    // Compute exact surface-projected landmarks right after normalization (uses primaryMesh raycast)
    const liveLandmarks = computeLiveLandmarks(
      primaryMesh,
      eyeLeftMesh,
      eyeRightMesh,
      teethMesh,
      isClassicScan
    );

    // Make all base head, eye, and teeth meshes click-through in the 3D viewport
    // so clicks pass through to background deselection, behind-head objects, wearables, or overlays.
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        (child as THREE.Mesh).raycast = () => {};
      }
    });

    // Build a frontal planar UV projection copy of primaryMesh so Snapchat-style masks
    // & beauty overlays align identically across facecap.glb and LeePerrySmith.glb and deform with morph targets.
    let frontalOverlayGeo: THREE.BufferGeometry | null = null;
    if (primaryMesh && primaryMesh.geometry?.attributes?.position) {
      const srcGeo = primaryMesh.geometry;
      frontalOverlayGeo = srcGeo.clone();
      const posAttr = srcGeo.attributes.position;
      const uvArr = new Float32Array(posAttr.count * 2);
      const vTmp = new THREE.Vector3();
      const vEyeY = -0.02;
      for (let i = 0; i < posAttr.count; i++) {
        vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(primaryMesh.matrixWorld);
        if (vTmp.y < vEyeY) {
          const u = Math.max(0.01, Math.min(0.99, (vTmp.x + 0.088) / 0.176));
          const v = Math.max(0.01, Math.min(0.99, (vTmp.z + 0.11) / 0.22));
          uvArr[i * 2] = u;
          uvArr[i * 2 + 1] = v;
        } else {
          // Send rear vertices to a guaranteed transparent corner pixel
          uvArr[i * 2] = 0.001;
          uvArr[i * 2 + 1] = 0.001;
        }
      }
      frontalOverlayGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    }

    return {
      wrapper,
      headMeshGeometries: geos,
      morphMeshes,
      skinMaterials: createdMats,
      disposableMats,
      primaryMesh: primaryMesh as THREE.Mesh | null,
      frontalOverlayGeo,
      liveLandmarks,
    };
  }, [gltf.scene, headModel]);

  const primaryMorphCount = getGeometryMorphCount(prepared?.primaryMesh?.geometry);
  const frontalMorphCount = getGeometryMorphCount(prepared?.frontalOverlayGeo);

  const beautyInfluences = useMemo(
    () => (frontalMorphCount > 0 ? new Array<number>(frontalMorphCount).fill(0) : undefined),
    [frontalMorphCount]
  );
  const maskInfluences = useMemo(
    () => (frontalMorphCount > 0 ? new Array<number>(frontalMorphCount).fill(0) : undefined),
    [frontalMorphCount]
  );
  const paintInfluences = useMemo(
    () => (primaryMorphCount > 0 ? new Array<number>(primaryMorphCount).fill(0) : undefined),
    [primaryMorphCount]
  );
  const wireframeInfluences = useMemo(
    () => (primaryMorphCount > 0 ? new Array<number>(primaryMorphCount).fill(0) : undefined),
    [primaryMorphCount]
  );
  const selectedGlowInfluences = useMemo(
    () => (frontalMorphCount > 0 ? new Array<number>(frontalMorphCount).fill(0) : undefined),
    [frontalMorphCount]
  );
  const selectedPaintGlowInfluences = useMemo(
    () => (primaryMorphCount > 0 ? new Array<number>(primaryMorphCount).fill(0) : undefined),
    [primaryMorphCount]
  );
  const selectedGlowRef = useRef<THREE.Mesh | null>(null);
  const selectedFaceOverlay = useEditorStore((state) => state.selectedFaceOverlay);
  const selectFaceOverlay = useEditorStore((state) => state.selectFaceOverlay);
  const paintOpacity = useEditorStore((state) => state.settings.facePaintOpacity ?? 0.95);

  useEffect(() => {
    morphMeshesRef.current = prepared?.morphMeshes || [];
    skinMaterialsRef.current = prepared?.skinMaterials || [];
    if (prepared?.liveLandmarks) {
      onLandmarksReady(prepared.liveLandmarks);
    }
  }, [prepared, onLandmarksReady]);

  // Update PBR skin properties without re-cloning the GLTF hierarchy.
  // Full-head depth occlusion is handled by FullHeadOccluderShell so the authoring bust
  // stays cleanly visible in the 3D Editor while X-Ray displays the exact cranial shell.
  useEffect(() => {
    if (!prepared) return;
    const color = new THREE.Color(skinTone);
    prepared.skinMaterials.forEach((mat) => {
      mat.color.copy(color);
      mat.roughness = skinRoughness;
      mat.sheen = skinSheen;
      mat.colorWrite = true;
      mat.depthWrite = true;
      mat.depthTest = true;
      mat.transparent = false;
      mat.opacity = 1;
      mat.needsUpdate = true;
    });
  }, [prepared, skinTone, skinRoughness, skinSheen]);

  useEffect(() => {
    if (!prepared) return;
    return () => {
      prepared.disposableMats.forEach((m) => m.dispose());
      prepared.frontalOverlayGeo?.dispose();
    };
  }, [prepared]);

  useLayoutEffect(() => {
    const src = prepared?.primaryMesh;
    syncOverlayMorphTargets(beautyOverlayRef.current, src);
    syncOverlayMorphTargets(maskOverlayRef.current, src);
    syncOverlayMorphTargets(paintOverlayRef.current, src);
    syncOverlayMorphTargets(wireframeOverlayRef.current, src);
    syncOverlayMorphTargets(selectedGlowRef.current, src);
  }, [prepared, beautyTexture, maskTexture, paintTexture, showMeshGuide, selectedFaceOverlay]);

  // Smoothly damp ARKit morph targets every frame & hide opaque bust mesh during live webcam face tracking
  const prevLiveWebcamRef = useRef<boolean | null>(null);
  const prevLiveOccluderRef = useRef<boolean | null>(null);
  useFrame((state, delta) => {
    const isLiveWebcam = isPreviewMode && liveMediaPipeFaceState.active;

    if (prepared?.wrapper) {
      if (isLiveWebcam) {
        // Hide the visible studio bust during live webcam tracking — FullHeadOccluderShell
        // provides exact depth occlusion matching Phone AR 1:1.
        prepared.wrapper.visible = false;
        prevLiveWebcamRef.current = true;
        prevLiveOccluderRef.current = showOccluder;
      } else if (prevLiveWebcamRef.current === true) {
        prepared.wrapper.visible = true;
        prepared.wrapper.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            child.visible = true;
          }
        });
        const color = new THREE.Color(skinTone);
        prepared.skinMaterials.forEach((mat) => {
          mat.color.copy(color);
          mat.colorWrite = true;
          mat.depthWrite = true;
          mat.depthTest = true;
          mat.transparent = false;
          mat.opacity = 1;
          mat.needsUpdate = true;
        });
        prevLiveWebcamRef.current = false;
        prevLiveOccluderRef.current = showOccluder;
      }
    }

    if (!morphMeshesRef.current.length) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const useLiveBlendshapes = isLiveWebcam && liveMediaPipeFaceState.detected;
    const liveScores = useLiveBlendshapes ? liveMediaPipeFaceState.blendshapes : null;
    const autoBlink = !isLiveWebcam && motionSim ? Math.pow(Math.max(0, Math.sin(t * 0.85) - 0.96) / 0.04, 2) : 0;
    const autoBreathSmile = !isLiveWebcam && motionSim ? Math.max(0, Math.sin(t * 0.45) * 0.14) : 0;

    morphMeshesRef.current.forEach((mesh) => {
      const dict = mesh.morphTargetDictionary;
      const infl = mesh.morphTargetInfluences;
      if (!dict || !infl) return;

      for (const [morphName, idx] of Object.entries(dict)) {
        let target = resolveMorphTargetValue(morphName, expressions);
        if (liveScores) {
          const camelKey = morphName.replace(/_L$/, 'Left').replace(/_R$/, 'Right');
          const liveVal = liveScores[morphName] ?? liveScores[camelKey];
          if (typeof liveVal === 'number') {
            target = Math.max(target, liveVal);
          }
        } else if (motionSim && !isLiveWebcam) {
          if (morphName === 'eyeBlink_L' || morphName === 'eyeBlink_R') {
            target = Math.max(target, autoBlink);
          } else if (morphName === 'mouthSmile_L' || morphName === 'mouthSmile_R') {
            target = Math.min(1, target + autoBreathSmile);
          }
        }
        infl[idx] = THREE.MathUtils.damp(infl[idx], target, useLiveBlendshapes ? 18 : 10, dt);
      }

      // Keep frontal mask, beauty, paint, wireframe & selection glow overlay morph influences locked to primary head mesh
      if (mesh === prepared?.primaryMesh) {
        syncOverlayMorphTargets(maskOverlayRef.current, mesh);
        syncOverlayMorphTargets(beautyOverlayRef.current, mesh);
        syncOverlayMorphTargets(paintOverlayRef.current, mesh);
        syncOverlayMorphTargets(wireframeOverlayRef.current, mesh);
        syncOverlayMorphTargets(selectedGlowRef.current, mesh);
      }
    });
  });

  if (gltf.status === 'error') {
    return (
      <Html center position={[0, 0, 0.02]} zIndexRange={[60, 0]}>
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-center shadow-xl min-w-[200px] select-none ${
            isLight
              ? 'bg-white/95 border-red-300 text-slate-800'
              : 'bg-[#111622]/95 border-red-500/40 text-slate-100'
          }`}
        >
          <p className={`text-[11px] font-semibold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
            Could not load local head mesh
          </p>
          {gltf.errorMessage && (
            <p className={`mt-1 text-[10px] font-mono truncate max-w-[220px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {gltf.errorMessage}
            </p>
          )}
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="mt-2 px-3 py-1 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[10px] font-semibold transition-colors cursor-pointer"
          >
            Retry Load
          </button>
        </div>
      </Html>
    );
  }

  if (!prepared) {
    return <HeadLoadingStatus progress={gltf.progress ?? 0} isLight={isLight} />;
  }

  const { wrapper, headMeshGeometries, primaryMesh } = prepared;

  // Render paint/wireframe overlays in the exact normalized transform of primaryMesh (sibling of wrapper)
  const overlayTransforms = (() => {
    if (!primaryMesh) return null;
    wrapper.updateMatrixWorld(true);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    primaryMesh.matrixWorld.decompose(pos, quat, scl);
    return { pos, quat, scl };
  })();

  const isFrontalHit = (uv?: THREE.Vector2) => Boolean(uv && (uv.x > 0.02 || uv.y > 0.02));
  const setOverlayCursor = (active: boolean) => {
    if (typeof document !== 'undefined') {
      document.body.style.cursor = active ? 'pointer' : '';
    }
  };
  const overlayGlowColor = isLight ? '#0e7490' : '#22d3ee';

  return (
    <group>
      <primitive object={wrapper} />

      {/* Live Frontal-UV Beauty & Makeup Filter Layer (deforms with ARKit blendshapes) */}
      {beautyTexture && prepared.frontalOverlayGeo && overlayTransforms && (
        <mesh
          ref={(el) => {
            beautyOverlayRef.current = el;
            syncOverlayMorphTargets(el, primaryMesh);
          }}
          dispose={null}
          geometry={prepared.frontalOverlayGeo}
          morphTargetInfluences={beautyInfluences}
          position={overlayTransforms.pos}
          quaternion={overlayTransforms.quat}
          scale={[
            overlayTransforms.scl.x * 1.0035,
            overlayTransforms.scl.y * 1.0035,
            overlayTransforms.scl.z * 1.0035,
          ]}
          renderOrder={2}
          onClick={
            !isPreviewMode
              ? (e) => {
                  if (!isFrontalHit(e.uv)) return;
                  e.stopPropagation();
                  selectFaceOverlay('beauty');
                }
              : undefined
          }
          onPointerOver={
            !isPreviewMode
              ? (e) => {
                  if (!isFrontalHit(e.uv)) return;
                  e.stopPropagation();
                  setOverlayCursor(true);
                }
              : undefined
          }
          onPointerOut={!isPreviewMode ? () => setOverlayCursor(false) : undefined}
        >
          <meshStandardMaterial
            key={beautyTexture.uuid}
            map={beautyTexture}
            transparent
            opacity={beautyOpacity}
            depthWrite={false}
            roughness={0.48}
            metalness={0.08}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      )}

      {/* Live Frontal-UV Snapchat-Style Full-Face Mask Layer (deforms with ARKit blendshapes) */}
      {maskTexture && prepared.frontalOverlayGeo && overlayTransforms && (
        <mesh
          ref={(el) => {
            maskOverlayRef.current = el;
            syncOverlayMorphTargets(el, primaryMesh);
          }}
          dispose={null}
          geometry={prepared.frontalOverlayGeo}
          morphTargetInfluences={maskInfluences}
          position={overlayTransforms.pos}
          quaternion={overlayTransforms.quat}
          scale={[
            overlayTransforms.scl.x * 1.0055,
            overlayTransforms.scl.y * 1.0055,
            overlayTransforms.scl.z * 1.0055,
          ]}
          renderOrder={3}
          onClick={
            !isPreviewMode
              ? (e) => {
                  if (!isFrontalHit(e.uv)) return;
                  e.stopPropagation();
                  selectFaceOverlay('mask');
                }
              : undefined
          }
          onPointerOver={
            !isPreviewMode
              ? (e) => {
                  if (!isFrontalHit(e.uv)) return;
                  e.stopPropagation();
                  setOverlayCursor(true);
                }
              : undefined
          }
          onPointerOut={!isPreviewMode ? () => setOverlayCursor(false) : undefined}
        >
          <meshStandardMaterial
            key={maskTexture.uuid}
            map={maskTexture}
            transparent
            opacity={maskOpacity}
            depthWrite={false}
            roughness={0.38}
            metalness={0.2}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      )}

      {/* Live UV Face-Paint Overlay */}
      {paintTexture && primaryMesh && overlayTransforms && (
        <mesh
          ref={(el) => {
            paintOverlayRef.current = el;
            syncOverlayMorphTargets(el, primaryMesh);
          }}
          dispose={null}
          geometry={primaryMesh.geometry}
          morphTargetInfluences={paintInfluences}
          position={overlayTransforms.pos}
          quaternion={overlayTransforms.quat}
          scale={[
            overlayTransforms.scl.x * 1.0065,
            overlayTransforms.scl.y * 1.0065,
            overlayTransforms.scl.z * 1.0065,
          ]}
          renderOrder={4}
          onClick={
            !isPreviewMode
              ? (e) => {
                  e.stopPropagation();
                  selectFaceOverlay('paint');
                }
              : undefined
          }
          onPointerOver={
            !isPreviewMode
              ? (e) => {
                  e.stopPropagation();
                  setOverlayCursor(true);
                }
              : undefined
          }
          onPointerOut={!isPreviewMode ? () => setOverlayCursor(false) : undefined}
        >
          <meshStandardMaterial
            map={paintTexture}
            transparent
            opacity={paintOpacity}
            depthWrite={false}
            roughness={0.55}
            metalness={0.05}
            polygonOffset
            polygonOffsetFactor={-3}
          />
        </mesh>
      )}

      {/* Soft Outer Glow Halo when a Face Overlay layer (Mask / Beauty / Paint) is selected */}
      {!isPreviewMode &&
        selectedFaceOverlay === 'beauty' &&
        beautyTexture &&
        prepared.frontalOverlayGeo &&
        overlayTransforms && (
          <SoftOverlayGlowMesh
            geometry={prepared.frontalOverlayGeo}
            morphTargetInfluences={selectedGlowInfluences}
            primaryMesh={primaryMesh}
            position={overlayTransforms.pos}
            quaternion={overlayTransforms.quat}
            scale={[
              overlayTransforms.scl.x * 1.0035,
              overlayTransforms.scl.y * 1.0035,
              overlayTransforms.scl.z * 1.0035,
            ]}
            colorHex={overlayGlowColor}
            isLight={isLight}
            syncMorphTargets={syncOverlayMorphTargets}
            overlayMeshRef={selectedGlowRef}
          />
        )}
      {!isPreviewMode &&
        selectedFaceOverlay === 'mask' &&
        maskTexture &&
        prepared.frontalOverlayGeo &&
        overlayTransforms && (
          <SoftOverlayGlowMesh
            geometry={prepared.frontalOverlayGeo}
            morphTargetInfluences={selectedGlowInfluences}
            primaryMesh={primaryMesh}
            position={overlayTransforms.pos}
            quaternion={overlayTransforms.quat}
            scale={[
              overlayTransforms.scl.x * 1.0055,
              overlayTransforms.scl.y * 1.0055,
              overlayTransforms.scl.z * 1.0055,
            ]}
            colorHex={overlayGlowColor}
            isLight={isLight}
            syncMorphTargets={syncOverlayMorphTargets}
            overlayMeshRef={selectedGlowRef}
          />
        )}
      {!isPreviewMode &&
        selectedFaceOverlay === 'paint' &&
        paintTexture &&
        primaryMesh &&
        overlayTransforms && (
          <SoftOverlayGlowMesh
            geometry={primaryMesh.geometry}
            morphTargetInfluences={selectedPaintGlowInfluences}
            primaryMesh={primaryMesh}
            position={overlayTransforms.pos}
            quaternion={overlayTransforms.quat}
            scale={[
              overlayTransforms.scl.x * 1.0065,
              overlayTransforms.scl.y * 1.0065,
              overlayTransforms.scl.z * 1.0065,
            ]}
            colorHex={overlayGlowColor}
            isLight={isLight}
            syncMorphTargets={syncOverlayMorphTargets}
            overlayMeshRef={selectedGlowRef}
          />
        )}

      {/* Clean Precision Topology Wireframe Guide (click-through) */}
      {showMeshGuide && primaryMesh && overlayTransforms && headMeshGeometries.length > 0 && (
        <mesh
          ref={(el) => {
            wireframeOverlayRef.current = el;
            syncOverlayMorphTargets(el, primaryMesh);
          }}
          dispose={null}
          geometry={primaryMesh.geometry}
          morphTargetInfluences={wireframeInfluences}
          position={overlayTransforms.pos}
          quaternion={overlayTransforms.quat}
          scale={[
            overlayTransforms.scl.x * 1.002,
            overlayTransforms.scl.y * 1.002,
            overlayTransforms.scl.z * 1.002,
          ]}
          raycast={() => null}
          renderOrder={4}
        >
          <meshBasicMaterial
            color={isLight ? '#1d4ed8' : '#60a5fa'}
            wireframe
            transparent
            opacity={isLight ? 0.18 : 0.2}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
};

/**
 * Clean progress indicator shown strictly while the real local GLB head mesh loads.
 */
const HeadLoadingStatus: React.FC<{ progress?: number; isLight?: boolean }> = ({
  progress = 0,
  isLight = false,
}) => {
  const pct = Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <Html center position={[0, 0, 0.02]} zIndexRange={[50, 0]}>
      <div
        className={`px-3.5 py-2.5 rounded-xl border shadow-xl min-w-[172px] select-none pointer-events-none ${
          isLight
            ? 'bg-white/95 border-[#D8E0EB] text-slate-800'
            : 'bg-[#111622]/95 border-[#232C40] text-slate-100'
        }`}
      >
        <div className="flex items-center justify-between gap-3 text-[10px] font-medium">
          <span>Loading head mesh…</span>
          <span className={`font-mono tabular-nums ${isLight ? 'text-[#1D4ED8]' : 'text-[#60A5FA]'}`}>
            {pct > 0 ? `${pct}%` : ''}
          </span>
        </div>
        <div className={`mt-1.5 h-1 w-full rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-white/10'}`}>
          <div
            className="h-full bg-[#2563EB] transition-all duration-150 rounded-full"
            style={{ width: `${Math.max(8, pct)}%` }}
          />
        </div>
      </div>
    </Html>
  );
};

interface LandmarkReticleProps {
  id: FaceAnchorId;
  shortLabel: string;
  position: [number, number, number];
  quaternion: THREE.Quaternion;
  visible: boolean;
  isActive: boolean;
  isLinked: boolean;
  isHovered: boolean;
  isLight: boolean;
  markerColor: string;
  onHover: (id: FaceAnchorId | null) => void;
  onSelect: (id: FaceAnchorId) => void;
}

const LandmarkReticle: React.FC<LandmarkReticleProps> = React.memo(({
  id,
  shortLabel,
  position,
  quaternion,
  visible,
  isActive,
  isLinked,
  isHovered,
  isLight,
  markerColor,
  onHover,
  onSelect,
}) => {
  const dotRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const highlighted = isActive || isLinked;
  const baseDotRadius = highlighted ? 0.0022 : isHovered ? 0.0018 : 0.0014;
  const baseRingRadius = highlighted ? 0.0058 : isHovered ? 0.0044 : 0.0033;
  const baseRingOpacity = highlighted ? 0.92 : isHovered ? 0.85 : 0.42;

  useEffect(() => {
    if (dotRef.current) dotRef.current.scale.setScalar(baseDotRadius);
    if (ringRef.current) ringRef.current.scale.setScalar(baseRingRadius);
    if (ringMatRef.current) ringMatRef.current.opacity = baseRingOpacity;
  }, [baseDotRadius, baseRingRadius, baseRingOpacity]);

  useFrame((state) => {
    if (!visible || !highlighted) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) return;

    const t = state.clock.getElapsedTime();
    const wave = 0.5 + 0.5 * Math.sin(t * 2.6);
    if (dotRef.current) {
      dotRef.current.scale.setScalar(baseDotRadius * (0.94 + wave * 0.16));
    }
    if (ringRef.current) {
      ringRef.current.scale.setScalar(baseRingRadius * (0.95 + wave * 0.24));
    }
    if (ringMatRef.current) {
      ringMatRef.current.opacity = 0.55 + wave * 0.4;
    }
  });

  useEffect(() => {
    if (!isHovered) return;
    return () => {
      if (typeof document !== 'undefined' && document.body.style.cursor === 'pointer') {
        document.body.style.cursor = '';
      }
    };
  }, [isHovered]);

  return (
    <group
      name={`__face_landmark_${id}__`}
      position={position}
      quaternion={quaternion}
      onPointerOver={
        visible
          ? (e) => {
              e.stopPropagation();
              onHover(id);
              if (typeof document !== 'undefined') {
                document.body.style.cursor = 'pointer';
              }
            }
          : undefined
      }
      onPointerOut={
        visible
          ? () => {
              onHover(null);
              if (typeof document !== 'undefined') {
                document.body.style.cursor = '';
              }
            }
          : undefined
      }
      onClick={
        visible
          ? (e) => {
              if (e.delta > 6) return;
              e.stopPropagation();
              onSelect(id);
            }
          : undefined
      }
    >
      {visible && (
        <>
          {/* Raycastable invisible generous hit target (visible must stay true for Three.js raycasting) */}
          <mesh position={[0, 0, 0.002]} renderOrder={10} geometry={_landmarkHitGeo}>
            <meshBasicMaterial
              transparent
              opacity={0}
              colorWrite={false}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Crisp surface-tangent center dot */}
          <mesh ref={dotRef} position={[0, 0, 0.0005]} renderOrder={8} geometry={_landmarkDotGeo} scale={baseDotRadius}>
            <meshBasicMaterial
              color={markerColor}
              transparent
              opacity={highlighted ? 1 : isHovered ? 0.95 : 0.7}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>

          {/* Subtle surface-tangent reticle ring */}
          <mesh ref={ringRef} position={[0, 0, 0.0005]} renderOrder={8} geometry={_landmarkRingGeo} scale={baseRingRadius}>
            <meshBasicMaterial
              ref={ringMatRef}
              color={markerColor}
              transparent
              opacity={baseRingOpacity}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>

          {(isHovered || highlighted) && (
            <Html center distanceFactor={0.48} position={[0, 0, 0.014]} zIndexRange={[80, 0]}>
              <div
                className={`px-1.5 py-0.5 rounded text-[9px] font-medium whitespace-nowrap select-none pointer-events-none border shadow-sm ${
                  isLinked
                    ? isLight
                      ? 'bg-cyan-700 border-cyan-800 text-white'
                      : 'bg-cyan-600 border-cyan-300/70 text-white'
                    : isActive
                      ? isLight
                        ? 'bg-[#1D4ED8] border-[#1E40AF] text-white'
                        : 'bg-[#2563EB] border-[#60A5FA]/70 text-white'
                      : isLight
                        ? 'bg-white/95 border-[#D8E0EB] text-slate-700'
                        : 'bg-[#111622]/95 border-[#232C40] text-slate-200'
                }`}
              >
                {shortLabel}
              </div>
            </Html>
          )}
        </>
      )}
    </group>
  );
});

/**
 * Shared full-head cranial depth shell matching the A-Frame Phone AR occluder 1:1.
 * A-Frame Y-up `(x, y, z)` -> Studio Z-up `(x, -z, y)` via Rx(+90°).
 */
const FullHeadOccluderShell: React.FC<{
  xray: boolean;
  isLight: boolean;
}> = ({ xray, isLight }) => {
  const gltf = useSafeGLTF(STUDIO_HEAD_OCCLUDER_URL, 0);

  const shellObject = useMemo(() => {
    if (!gltf.scene) return null;
    const clone = gltf.scene.clone(true);
    clone.rotation.set(Math.PI / 2, 0, 0);
    const s = STUDIO_HEAD_OCCLUDER_NORM_SCALE * STUDIO_HEAD_WIDTH_METERS;
    clone.scale.setScalar(s);
    clone.position.set(
      STUDIO_HEAD_OCCLUDER_NORM_POS[0] * STUDIO_HEAD_WIDTH_METERS,
      -STUDIO_HEAD_OCCLUDER_NORM_POS[2] * STUDIO_HEAD_WIDTH_METERS,
      STUDIO_HEAD_OCCLUDER_NORM_POS[1] * STUDIO_HEAD_WIDTH_METERS
    );
    clone.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.raycast = () => {};
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
      }
    });
    return clone;
  }, [gltf.scene]);

  useEffect(() => {
    if (!shellObject) return;
    const mat = new THREE.MeshBasicMaterial(
      xray
        ? {
            color: isLight ? '#1d4ed8' : '#60a5fa',
            transparent: true,
            opacity: 0.24,
            depthWrite: false,
            depthTest: true,
            side: THREE.FrontSide,
            wireframe: true,
          }
        : {
            color: '#000000',
            colorWrite: false,
            depthWrite: true,
            depthTest: true,
            transparent: false,
            side: THREE.FrontSide,
          }
    );

    shellObject.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.material = mat;
        mesh.renderOrder = xray ? 6 : -2;
      }
    });

    return () => {
      mat.dispose();
    };
  }, [shellObject, xray, isLight]);

  if (shellObject) {
    return <primitive object={shellObject} />;
  }

  // Fallback full-head ellipsoid matching Phone AR fallback dimensions
  return (
    <mesh
      position={[
        STUDIO_HEAD_OCCLUDER_FALLBACK_POS[0] * STUDIO_HEAD_WIDTH_METERS,
        -STUDIO_HEAD_OCCLUDER_FALLBACK_POS[2] * STUDIO_HEAD_WIDTH_METERS,
        STUDIO_HEAD_OCCLUDER_FALLBACK_POS[1] * STUDIO_HEAD_WIDTH_METERS,
      ]}
      scale={[
        STUDIO_HEAD_OCCLUDER_FALLBACK_SCALE[0] * STUDIO_HEAD_WIDTH_METERS,
        STUDIO_HEAD_OCCLUDER_FALLBACK_SCALE[2] * STUDIO_HEAD_WIDTH_METERS,
        STUDIO_HEAD_OCCLUDER_FALLBACK_SCALE[1] * STUDIO_HEAD_WIDTH_METERS,
      ]}
      renderOrder={xray ? 6 : -2}
      raycast={() => null}
    >
      <sphereGeometry args={[1, 24, 24]} />
      {xray ? (
        <meshBasicMaterial
          color={isLight ? '#1d4ed8' : '#60a5fa'}
          transparent
          opacity={0.24}
          depthWrite={false}
          depthTest
          side={THREE.FrontSide}
          wireframe
        />
      ) : (
        <meshBasicMaterial
          color="#000000"
          colorWrite={false}
          depthWrite
          depthTest
          transparent={false}
          side={THREE.FrontSide}
        />
      )}
    </mesh>
  );
};

export const StudioFaceBust3D: React.FC<{ obj: SceneObject; children?: React.ReactNode }> = ({
  obj,
  children,
}) => {
  const settings = useEditorStore((state) => state.settings);
  const updateSettings = useEditorStore((state) => state.updateSettings);
  const selectedObjectIds = useEditorStore((state) => state.selectedObjectIds);
  const selectedObjectId = useEditorStore((state) => state.selectedObjectId);
  const objects = useEditorStore((state) => state.objects);
  const isPreviewMode = useEditorStore((state) => state.isPreviewMode);
  const faceMotionSimEnabled = useEditorStore((state) => state.faceMotionSimEnabled);
  const t = useTheme();

  const [hoveredAnchor, setHoveredAnchor] = useState<FaceAnchorId | null>(null);
  const [paintTexture, setPaintTexture] = useState<THREE.Texture | null>(null);
  const [maskTexture, setMaskTexture] = useState<THREE.Texture | null>(null);
  const [beautyTexture, setBeautyTexture] = useState<THREE.Texture | null>(null);
  const [liveLandmarks, setLiveLandmarks] = useState<LiveLandmarkMap | null>(null);

  const headRigRef = useRef<THREE.Group>(null);

  const activeAnchor: FaceAnchorId = settings.faceAnchor || 'head';
  const linkedAnchor: FaceAnchorId | null = useMemo(() => {
    const ids = selectedObjectIds.length > 0 ? selectedObjectIds : selectedObjectId ? [selectedObjectId] : [];
    for (const id of ids) {
      const sel = objects[id];
      if (sel && sel.type !== 'imageTarget' && sel.properties?.faceAnchor) {
        return sel.properties.faceAnchor as FaceAnchorId;
      }
    }
    return null;
  }, [selectedObjectIds, selectedObjectId, objects]);

  const showMeshGuide = settings.showFaceMesh ?? false;
  const showLandmarks = settings.faceLandmarkWireframe ?? true;
  const showOccluder = settings.showFaceOccluder ?? true;
  const occluderXray = settings.faceOccluderXray ?? settings.faceOccluderGhost ?? false;
  const motionSim = faceMotionSimEnabled;

  const headModel = settings.faceHeadModel || 'facecap';
  const skinTone = settings.faceSkinTone || (t.isLight ? '#e4c7b4' : '#e2b596');
  const skinRoughness = settings.faceSkinRoughness ?? 0.58;
  const skinSheen = settings.faceSkinSheen ?? 0.3;
  const lightPreset = getFaceLightPreset(settings.faceLightPreset);
  const expressions = settings.faceExpressions || {};
  const poseOffset = settings.facePoseOffset || [0, 0, 0];
  const paintDataUrl = settings.facePaintTextureUrl || '';
  const maskDataUrl = settings.faceMaskTextureUrl || '';
  const maskOpacity = settings.faceMaskOpacity ?? 0.9;
  const beautyDataUrl = settings.faceBeautyTextureUrl || '';
  const beautyOpacity = settings.faceBeautyOpacity ?? 0.85;

  // Ensure no leftover Default 3D Box ever sits on top of the Face AR studio bust
  useEffect(() => {
    const state = useEditorStore.getState();
    const staleBoxIds = Object.values(state.objects)
      .filter((o) => o && o.type === 'box' && o.name === 'Default 3D Box')
      .map((o) => o.id);
    if (staleBoxIds.length > 0) {
      staleBoxIds.forEach((boxId) => state.removeObject(boxId));
    }
  }, [obj.id]);

  // Helper to load SVG/PNG overlay data URLs cleanly into SRGB Three.js textures
  const loadOverlayTex = (
    url: string,
    flipY: boolean,
    setter: React.Dispatch<React.SetStateAction<THREE.Texture | null>>
  ) => {
    if (!url) {
      setter(null);
      return () => {};
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = flipY;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      setter(tex);
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  };

  useEffect(() => loadOverlayTex(paintDataUrl, false, setPaintTexture), [paintDataUrl]);
  useEffect(() => loadOverlayTex(maskDataUrl, true, setMaskTexture), [maskDataUrl]);
  useEffect(() => loadOverlayTex(beautyDataUrl, true, setBeautyTexture), [beautyDataUrl]);

  // Dispose overlay textures on replacement AND unmount so leaving Face mode never leaks GPU textures
  useEffect(() => () => { paintTexture?.dispose(); }, [paintTexture]);
  useEffect(() => () => { maskTexture?.dispose(); }, [maskTexture]);
  useEffect(() => () => { beautyTexture?.dispose(); }, [beautyTexture]);

  // Smooth pose rig — driven by MediaPipe FaceLandmarker in Simulator webcam mode, otherwise studio bust simulation
  useFrame((state, delta) => {
    if (!headRigRef.current) return;
    const dt = Math.min(delta, 0.05);

    if (isPreviewMode && liveMediaPipeFaceState.active) {
      headRigRef.current.visible = liveMediaPipeFaceState.detected && liveMediaPipeFaceState.hasPose;
      if (liveMediaPipeFaceState.hasPose) {
        const lerpAlpha = 1 - Math.exp(-18 * dt);
        headRigRef.current.position.lerp(liveMediaPipeFaceState.position, lerpAlpha);
        headRigRef.current.quaternion.slerp(liveMediaPipeFaceState.quaternion, lerpAlpha);
        const targetScale = liveMediaPipeFaceState.scale;
        const nextScale = THREE.MathUtils.lerp(headRigRef.current.scale.x, targetScale, lerpAlpha);
        headRigRef.current.scale.setScalar(nextScale);
      }
      return;
    }

    headRigRef.current.visible = true;
    headRigRef.current.position.set(0, 0, 0);
    headRigRef.current.scale.setScalar(1);

    const time = state.clock.getElapsedTime();
    const [pitchDeg, yawDeg, rollDeg] = poseOffset;
    const targetX = THREE.MathUtils.degToRad(pitchDeg) + (motionSim ? Math.sin(time * 0.72) * 0.045 : 0);
    const targetZ = THREE.MathUtils.degToRad(yawDeg) + (motionSim ? Math.sin(time * 0.55) * 0.14 : 0);
    const targetY = THREE.MathUtils.degToRad(rollDeg) + (motionSim ? Math.sin(time * 0.43) * 0.035 : 0);

    headRigRef.current.rotation.x = THREE.MathUtils.damp(headRigRef.current.rotation.x, targetX, 8, dt);
    headRigRef.current.rotation.z = THREE.MathUtils.damp(headRigRef.current.rotation.z, targetZ, 8, dt);
    headRigRef.current.rotation.y = THREE.MathUtils.damp(headRigRef.current.rotation.y, targetY, 8, dt);
  });

  const activeColor = t.isLight ? '#1d4ed8' : '#60a5fa';
  const hoverColor = t.isLight ? '#0e7490' : '#22d3ee';
  const idleColor = t.isLight ? '#334155' : '#cbd5e1';

  return (
    <group
      position={obj.position}
      rotation={obj.rotation}
      scale={obj.scale}
    >
      {/* Dedicated Clean 3-Point Portrait Studio Lighting Rig */}
      <hemisphereLight
        args={[
          lightPreset.hemiSky,
          t.isLight ? '#cbd5e1' : lightPreset.hemiGround,
          t.isLight ? Math.max(0.85, lightPreset.hemiIntensity) : lightPreset.hemiIntensity,
        ]}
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

      {/* Clean Head Rig — zero pedestals, cones, or floating procedural artifacts */}
      <group ref={headRigRef}>
        <ErrorBoundary
          fallback={(err, reset) => (
            <Html center position={[0, 0, 0.02]} zIndexRange={[60, 0]}>
              <div
                className={`px-3.5 py-2.5 rounded-xl border text-center shadow-xl min-w-[200px] select-none ${
                  t.isLight
                    ? 'bg-white/95 border-red-300 text-slate-800'
                    : 'bg-[#111622]/95 border-red-500/40 text-slate-100'
                }`}
              >
                <p className={`text-[11px] font-semibold ${t.isLight ? 'text-red-700' : 'text-red-300'}`}>
                  Head mesh render error
                </p>
                <p className={`mt-1 text-[10px] font-mono truncate max-w-[220px] ${t.isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {err?.message || 'Unexpected rendering error'}
                </p>
                <button
                  type="button"
                  onClick={() => reset()}
                  className="mt-2 px-3 py-1 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[10px] font-semibold transition-colors cursor-pointer"
                >
                  Retry
                </button>
              </div>
            </Html>
          )}
        >
          <Suspense fallback={<HeadLoadingStatus progress={0} isLight={t.isLight} />}>
            <RealHeadMeshContent
              headModel={headModel}
              skinTone={skinTone}
              skinRoughness={skinRoughness}
              skinSheen={skinSheen}
              showMeshGuide={showMeshGuide}
              showOccluder={showOccluder}
              occluderXray={occluderXray}
              isLight={t.isLight}
              paintTexture={paintTexture}
              maskTexture={maskTexture}
              maskOpacity={maskOpacity}
              beautyTexture={beautyTexture}
              beautyOpacity={beautyOpacity}
              expressions={expressions}
              motionSim={motionSim}
              isPreviewMode={isPreviewMode}
              onLandmarksReady={setLiveLandmarks}
            />
          </Suspense>
        </ErrorBoundary>

        {/* Surface-Aligned Facial Anchor Reticles + Named Live Anchor Nodes for 3D Selection Tethers */}
        {liveLandmarks && (
          <group>
            {FACE_LANDMARK_LIST.map((lm) => {
              if (lm.id === 'head') return null;
              const live = liveLandmarks[lm.id];
              if (!live) return null;
              const isActive = lm.id === activeAnchor;
              const isLinked = lm.id === linkedAnchor;
              const isHovered = lm.id === hoveredAnchor;
              const markerColor = isLinked
                ? hoverColor
                : isActive
                  ? activeColor
                  : isHovered
                    ? hoverColor
                    : idleColor;

              return (
                <LandmarkReticle
                  key={lm.id}
                  id={lm.id}
                  shortLabel={lm.shortLabel}
                  position={live.position}
                  quaternion={live.quaternion}
                  visible={!isPreviewMode && showLandmarks}
                  isActive={isActive}
                  isLinked={isLinked}
                  isHovered={isHovered}
                  isLight={t.isLight}
                  markerColor={markerColor}
                  onHover={setHoveredAnchor}
                  onSelect={(anchor) => {
                    const store = useEditorStore.getState();
                    store.selectFaceOverlay(null);
                    updateSettings({ faceAnchor: anchor });
                    const lm = FACE_LANDMARKS[anchor];
                    if (lm) {
                      store.addToast(`Face Anchor set to ${lm.label}`);
                    }
                  }}
                />
              );
            })}
          </group>
        )}

        {/* Full-Head Depth Occluder Shell (matched 1:1 with Phone AR) */}
        {showOccluder && settings.faceOccluderType !== 'none' && (
          <ErrorBoundary fallback={null}>
            <Suspense fallback={null}>
              <FullHeadOccluderShell xray={occluderXray} isLight={t.isLight} />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* Attached stickers, glasses, masks & headwear */}
        {children}
      </group>
    </group>
  );
};
