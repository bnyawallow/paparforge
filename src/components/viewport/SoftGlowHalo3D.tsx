import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const HALO_SPHERE_VERT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

/**
 * Volumetric BackSide outer glow halo:
 * Bright behind the object silhouette (naturally occluded by the object itself via depthTest)
 * and smoothly fading to zero at the outer rim for a soft, borderless halo with no post-processing.
 */
const HALO_SPHERE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uPower;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vec3 viewDir = normalize(vViewPos);
    // BackSide normals point away from viewer when facing inward; abs ensures safe double-sided math
    float alignment = abs(dot(normalize(vNormalView), viewDir));
    float falloff = pow(clamp(alignment, 0.0, 1.0), uPower);
    float alpha = smoothstep(0.0, 1.0, falloff) * uOpacity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const HALO_RECT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Soft rounded outer glow halo for flat 2D planes, images, cards, and HUD-like world objects.
 * Transparent inside the inner content box and smoothly feathered outward.
 */
const HALO_RECT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uInnerX;
  uniform float uInnerY;
  uniform float uSoftness;
  varying vec2 vUv;
  void main() {
    vec2 p = abs(vUv - 0.5) * 2.0;
    vec2 q = max(p - vec2(uInnerX, uInnerY), 0.0);
    float dist = length(q) / max(0.001, uSoftness);
    float outerFade = 1.0 - smoothstep(0.0, 1.0, dist);
    outerFade = outerFade * outerFade;
    // Soft rim lift right along the perimeter while keeping the interior ultra-subtle
    float insideMask = smoothstep(0.0, 0.06, dist + 0.01);
    float innerWash = (1.0 - insideMask) * 0.14;
    float alpha = (outerFade * 0.86 + innerWash) * uOpacity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const HALO_RIM_VERT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

/**
 * Subtle front-facing Fresnel edge shimmer used on selected contoured meshes (e.g., face overlays).
 */
const HALO_RIM_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uPower;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vec3 viewDir = normalize(vViewPos);
    float fresnel = pow(1.0 - abs(dot(normalize(vNormalView), viewDir)), uPower);
    float alpha = clamp(fresnel, 0.0, 1.0) * uOpacity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

export function createSoftGlowSphereMaterial(
  colorHex: string,
  isLight: boolean,
  opacity = 0.65,
  power = 2.6
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uPower: { value: power },
    },
    vertexShader: HALO_SPHERE_VERT,
    fragmentShader: HALO_SPHERE_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.BackSide,
    blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
}

export function createSoftGlowRectMaterial(
  colorHex: string,
  isLight: boolean,
  opacity = 0.72
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uInnerX: { value: 0.68 },
      uInnerY: { value: 0.68 },
      uSoftness: { value: 0.32 },
    },
    vertexShader: HALO_RECT_VERT,
    fragmentShader: HALO_RECT_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
}

export function createSoftRimGlowMaterial(
  colorHex: string,
  isLight: boolean,
  opacity = 0.62,
  power = 2.2
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uPower: { value: power },
    },
    vertexShader: HALO_RIM_VERT,
    fragmentShader: HALO_RIM_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
    blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface SoftOverlayGlowMeshProps {
  geometry: THREE.BufferGeometry;
  morphTargetInfluences?: number[];
  primaryMesh: THREE.Mesh | null;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: [number, number, number];
  colorHex: string;
  isLight: boolean;
  syncMorphTargets: (target: THREE.Mesh | null, source: THREE.Mesh | null | undefined) => void;
  overlayMeshRef: React.MutableRefObject<THREE.Mesh | null>;
}

/**
 * Renders a soft outer glow halo directly hugging an active selected face overlay
 * (mask, beauty filter, or UV paint) so users see clear soft feedback when editing overlays.
 */
export const SoftOverlayGlowMesh: React.FC<SoftOverlayGlowMeshProps> = ({
  geometry,
  morphTargetInfluences,
  primaryMesh,
  position,
  quaternion,
  scale,
  colorHex,
  isLight,
  syncMorphTargets,
  overlayMeshRef,
}) => {
  const rimMat = useMemo(
    () => createSoftRimGlowMaterial(colorHex, isLight, isLight ? 0.52 : 0.72, 1.85),
    [colorHex, isLight]
  );
  const auraMat = useMemo(
    () => createSoftGlowSphereMaterial(colorHex, isLight, isLight ? 0.42 : 0.62, 2.3),
    [colorHex, isLight]
  );
  const baseAuraRef = useRef<THREE.Mesh>(null);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    reducedMotionRef.current = prefersReducedMotion();
  }, []);

  useEffect(() => {
    return () => {
      rimMat.dispose();
      auraMat.dispose();
    };
  }, [rimMat, auraMat]);

  useFrame((state) => {
    const pulse = reducedMotionRef.current
      ? 1.0
      : 0.9 + 0.1 * Math.sin(state.clock.getElapsedTime() * 2.4);
    rimMat.uniforms.uOpacity.value = (isLight ? 0.52 : 0.72) * pulse;
    auraMat.uniforms.uOpacity.value = (isLight ? 0.42 : 0.62) * pulse;
  });

  return (
    <>
      <mesh
        ref={(el) => {
          overlayMeshRef.current = el;
          syncMorphTargets(el, primaryMesh);
        }}
        dispose={null}
        geometry={geometry}
        material={rimMat}
        morphTargetInfluences={morphTargetInfluences}
        position={position}
        quaternion={quaternion}
        scale={[scale[0] * 1.012, scale[1] * 1.012, scale[2] * 1.012]}
        raycast={() => null}
        renderOrder={6}
      />
      <mesh
        ref={baseAuraRef}
        position={[0, -0.012, 0]}
        scale={[0.132, 0.132, 0.155]}
        material={auraMat}
        raycast={() => null}
        renderOrder={1}
      >
        <sphereGeometry args={[1, 28, 20]} />
      </mesh>
    </>
  );
};
