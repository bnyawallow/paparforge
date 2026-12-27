import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SceneObject } from '../../../types';
import { useEditorStore } from '../../../store/useEditorStore';
import { evaluateFaceTriggerWeight } from '../../../lib/face/faceExpressionTrigger';

export type FaceWearableKind =
  | 'aviator_glasses'
  | 'wayfarer_glasses'
  | 'round_glasses'
  | 'cateye_glasses'
  | 'heart_glasses'
  | 'star_glasses'
  | 'pixel_glasses'
  | 'cyber_visor'
  | 'ski_goggles'
  | 'monocle'
  | 'royal_crown'
  | 'tiara'
  | 'angel_halo'
  | 'laurel_wreath'
  | 'wizard_hat'
  | 'top_hat'
  | 'cowboy_hat'
  | 'party_cone'
  | 'flower_crown'
  | 'cat_ears'
  | 'bunny_ears'
  | 'bear_ears'
  | 'fox_ears'
  | 'devil_horns'
  | 'unicorn_horn'
  | 'headphones'
  | 'hoop_earring'
  | 'gem_earring'
  | 'star_earring'
  | 'moon_earring'
  | 'cyber_earpiece'
  | 'oni_halfmask'
  | 'cyber_respirator'
  | 'venetian_mask'
  | 'mustache'
  | 'clown_nose';

function makeHeartShape(s = 0.022): THREE.Shape {
  const sh = new THREE.Shape();
  sh.moveTo(0, -s * 0.8);
  sh.bezierCurveTo(s * 1.1, -s * 0.1, s * 1.05, s * 0.95, 0, s * 0.35);
  sh.bezierCurveTo(-s * 1.05, s * 0.95, -s * 1.1, -s * 0.1, 0, -s * 0.8);
  return sh;
}

function makeStarShape(outer = 0.024, inner = 0.011, points = 5): THREE.Shape {
  const sh = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) sh.moveTo(x, y);
    else sh.lineTo(x, y);
  }
  sh.closePath();
  return sh;
}

function makeCatEarShape(w = 0.032, h = 0.048): THREE.Shape {
  const sh = new THREE.Shape();
  sh.moveTo(-w * 0.5, 0);
  sh.quadraticCurveTo(-w * 0.38, h * 0.7, 0, h);
  sh.quadraticCurveTo(w * 0.38, h * 0.7, w * 0.5, 0);
  sh.closePath();
  return sh;
}

function makeBunnyEarShape(w = 0.024, h = 0.095): THREE.Shape {
  const sh = new THREE.Shape();
  sh.moveTo(-w * 0.4, 0);
  sh.bezierCurveTo(-w * 0.95, h * 0.4, -w * 0.7, h * 1.05, 0, h);
  sh.bezierCurveTo(w * 0.7, h * 1.05, w * 0.95, h * 0.4, w * 0.4, 0);
  sh.closePath();
  return sh;
}

function makeCrescentShape(r = 0.014): THREE.Shape {
  const sh = new THREE.Shape();
  sh.absarc(0, 0, r, Math.PI * 0.25, Math.PI * 1.75, false);
  sh.absarc(r * 0.42, 0, r * 0.78, Math.PI * 1.62, Math.PI * 0.38, true);
  sh.closePath();
  return sh;
}

// Lazy module-level geometry cache: each sculpted shape is extruded once on demand and shared across clones
let _heartGeo: THREE.ExtrudeGeometry | null = null;
let _starGeo: THREE.ExtrudeGeometry | null = null;
let _catEarOuterGeo: THREE.ExtrudeGeometry | null = null;
let _catEarInnerGeo: THREE.ExtrudeGeometry | null = null;
let _bunnyOuterGeo: THREE.ExtrudeGeometry | null = null;
let _bunnyInnerGeo: THREE.ExtrudeGeometry | null = null;
let _crescentGeo: THREE.ExtrudeGeometry | null = null;
let _hornGeoL: THREE.TubeGeometry | null = null;
let _hornGeoR: THREE.TubeGeometry | null = null;
let _smallStarGeo: THREE.ExtrudeGeometry | null = null;

function getHeartGeo() {
  if (!_heartGeo) {
    _heartGeo = new THREE.ExtrudeGeometry(makeHeartShape(0.025), {
      depth: 0.0045,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.0018,
      bevelSegments: 2,
    });
    _heartGeo.center();
  }
  return _heartGeo;
}

function getStarGeo() {
  if (!_starGeo) {
    _starGeo = new THREE.ExtrudeGeometry(makeStarShape(0.026, 0.012, 5), {
      depth: 0.0045,
      bevelEnabled: true,
      bevelThickness: 0.0018,
      bevelSize: 0.0016,
      bevelSegments: 2,
    });
    _starGeo.center();
  }
  return _starGeo;
}

function getCatEarOuterGeo() {
  if (!_catEarOuterGeo) {
    _catEarOuterGeo = new THREE.ExtrudeGeometry(makeCatEarShape(0.036, 0.052), {
      depth: 0.01,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    _catEarOuterGeo.translate(0, 0, -0.005);
  }
  return _catEarOuterGeo;
}

function getCatEarInnerGeo() {
  if (!_catEarInnerGeo) {
    _catEarInnerGeo = new THREE.ExtrudeGeometry(makeCatEarShape(0.021, 0.032), {
      depth: 0.004,
      bevelEnabled: false,
    });
    _catEarInnerGeo.translate(0, 0.006, -0.007);
  }
  return _catEarInnerGeo;
}

function getBunnyOuterGeo() {
  if (!_bunnyOuterGeo) {
    _bunnyOuterGeo = new THREE.ExtrudeGeometry(makeBunnyEarShape(0.028, 0.105), {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.002,
      bevelSegments: 3,
    });
    _bunnyOuterGeo.translate(0, 0, -0.0045);
  }
  return _bunnyOuterGeo;
}

function getBunnyInnerGeo() {
  if (!_bunnyInnerGeo) {
    _bunnyInnerGeo = new THREE.ExtrudeGeometry(makeBunnyEarShape(0.016, 0.072), {
      depth: 0.004,
      bevelEnabled: false,
    });
    _bunnyInnerGeo.translate(0, 0.012, -0.0065);
  }
  return _bunnyInnerGeo;
}

function getCrescentGeo() {
  if (!_crescentGeo) {
    _crescentGeo = new THREE.ExtrudeGeometry(makeCrescentShape(0.014), {
      depth: 0.0035,
      bevelEnabled: true,
      bevelThickness: 0.0012,
      bevelSize: 0.001,
      bevelSegments: 2,
    });
    _crescentGeo.center();
  }
  return _crescentGeo;
}

function getHornGeoL() {
  if (!_hornGeoL) {
    const hornCurveL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.036, -0.01, 0),
      new THREE.Vector3(-0.05, 0.0, 0.024),
      new THREE.Vector3(-0.055, -0.012, 0.048),
      new THREE.Vector3(-0.042, -0.022, 0.066),
    ]);
    _hornGeoL = new THREE.TubeGeometry(hornCurveL, 20, 0.009, 12, false);
  }
  return _hornGeoL;
}

function getHornGeoR() {
  if (!_hornGeoR) {
    const hornCurveR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.036, -0.01, 0),
      new THREE.Vector3(0.05, 0.0, 0.024),
      new THREE.Vector3(0.055, -0.012, 0.048),
      new THREE.Vector3(0.042, -0.022, 0.066),
    ]);
    _hornGeoR = new THREE.TubeGeometry(hornCurveR, 20, 0.009, 12, false);
  }
  return _hornGeoR;
}

function getSmallStarGeo() {
  if (!_smallStarGeo) {
    _smallStarGeo = new THREE.ExtrudeGeometry(makeStarShape(0.013, 0.006, 5), {
      depth: 0.003,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.0008,
      bevelSegments: 2,
    });
    _smallStarGeo.center();
  }
  return _smallStarGeo;
}

/**
 * Shared eyewear ear-temple bars stretching back from the front rim toward both ears (+Y).
 */
function EyewearTemples({
  width,
  yBack = 0.095,
  z = 0.002,
  color,
  metalness = 0.8,
  roughness = 0.22,
}: {
  width: number;
  yBack?: number;
  z?: number;
  color: string;
  metalness?: number;
  roughness?: number;
}) {
  const half = width * 0.5;
  return (
    <group>
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * half, 0, z]}>
          <mesh position={[side * 0.004, yBack * 0.48, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.0024, 0.002, yBack, 10]} />
            <meshPhysicalMaterial color={color} metalness={metalness} roughness={roughness} clearcoat={0.7} />
          </mesh>
          <mesh position={[side * 0.004, yBack * 0.96, -0.012]} rotation={[Math.PI / 2 - 0.65, 0, 0]}>
            <cylinderGeometry args={[0.002, 0.0018, 0.026, 8]} />
            <meshPhysicalMaterial color={color} metalness={metalness} roughness={roughness} clearcoat={0.6} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Sculpted multi-part composite 3D Face AR wearable rendered directly in Z-up
 * studio coordinates (face oriented toward -Y camera, width proportional to 0.17m head).
 */
export function FaceWearable3D({ obj }: { obj: SceneObject }) {
  const groupRef = useRef<THREE.Group>(null);
  const expressions = useEditorStore((state) => state.settings.faceExpressions);
  const props = obj.properties || {};

  const kind: FaceWearableKind = (props.faceWearableKind || 'aviator_glasses') as FaceWearableKind;
  const primary: string = props.color || '#1d4ed8';
  const secondary: string = props.secondaryColor || '#f59e0b';
  const accent: string = props.accentColor || '#60a5fa';
  const finish: string = props.finishPreset || 'metallic';
  const trigger: string = props.faceExpressionTrigger || 'always';

  const isNeon = finish === 'neon';
  const isMetal = finish === 'metallic';
  const isMatte = finish === 'matte';

  const matPrimary = useMemo(
    () => ({
      color: primary,
      metalness: isMetal ? 0.88 : isMatte ? 0.08 : 0.35,
      roughness: isMetal ? 0.2 : isMatte ? 0.68 : 0.22,
      clearcoat: isMatte ? 0.08 : 0.82,
      clearcoatRoughness: 0.14,
      emissive: isNeon ? primary : '#000000',
      emissiveIntensity: isNeon ? 0.95 : 0,
    }),
    [primary, isMetal, isMatte, isNeon]
  );

  const matSecondary = useMemo(
    () => ({
      color: secondary,
      metalness: isMetal ? 0.72 : 0.2,
      roughness: isMatte ? 0.62 : 0.24,
      clearcoat: isMatte ? 0.05 : 0.65,
      emissive: isNeon ? secondary : '#000000',
      emissiveIntensity: isNeon ? 0.6 : 0,
    }),
    [secondary, isMetal, isMatte, isNeon]
  );

  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.getElapsedTime();
    const w = evaluateFaceTriggerWeight(trigger, expressions);

    if (trigger !== 'always') {
      const s = THREE.MathUtils.lerp(0.001, 1, w);
      groupRef.current.scale.setScalar(s);
      groupRef.current.visible = w > 0.02;
    } else {
      groupRef.current.scale.setScalar(1);
      groupRef.current.visible = true;
    }

    // Subtle alive motion for halos & hanging charms
    if (kind === 'angel_halo') {
      groupRef.current.position.z = Math.sin(t * 2.2) * 0.006;
      groupRef.current.rotation.z = t * 0.55;
    } else if (kind === 'bunny_ears') {
      groupRef.current.rotation.x = Math.sin(t * 1.9) * 0.035;
    } else if (kind.endsWith('_earring')) {
      groupRef.current.rotation.y = Math.sin(t * 2.4) * 0.06;
    }
  });

  const renderContent = () => {
    switch (kind) {
      case 'aviator_glasses':
        return (
          <group>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.034, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <mesh scale={[1.05, 0.92, 1]}>
                  <torusGeometry args={[0.026, 0.0028, 14, 36]} />
                  <meshPhysicalMaterial {...matSecondary} />
                </mesh>
                <mesh position={[0, 0, 0.001]} scale={[1.0, 0.88, 1]}>
                  <circleGeometry args={[0.0245, 32]} />
                  <meshPhysicalMaterial color={primary} transparent opacity={0.78} roughness={0.08} metalness={0.35} clearcoat={1} side={THREE.DoubleSide} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0, 0.015]} rotation={[0, Math.PI / 2, 0]}>
              <cylinderGeometry args={[0.0018, 0.0018, 0.036, 10]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <mesh position={[0, 0, 0.004]} rotation={[0, Math.PI / 2, 0]}>
              <cylinderGeometry args={[0.0016, 0.0016, 0.018, 10]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <EyewearTemples width={0.125} color={secondary} />
          </group>
        );

      case 'wayfarer_glasses':
        return (
          <group>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.035, 0, 0]}>
                <mesh position={[0, 0, 0.02]}>
                  <boxGeometry args={[0.052, 0.008, 0.008]} />
                  <meshPhysicalMaterial {...matPrimary} />
                </mesh>
                <mesh position={[0, 0, -0.017]}>
                  <boxGeometry args={[0.048, 0.007, 0.007]} />
                  <meshPhysicalMaterial {...matPrimary} />
                </mesh>
                <mesh position={[side * 0.025, 0, 0.002]}>
                  <boxGeometry args={[0.007, 0.008, 0.04]} />
                  <meshPhysicalMaterial {...matPrimary} />
                </mesh>
                <mesh position={[-side * 0.023, 0, 0.002]}>
                  <boxGeometry args={[0.007, 0.008, 0.038]} />
                  <meshPhysicalMaterial {...matPrimary} />
                </mesh>
                <mesh position={[side * 0.023, -0.005, 0.016]}>
                  <boxGeometry args={[0.007, 0.002, 0.003]} />
                  <meshPhysicalMaterial color={accent} metalness={0.9} roughness={0.2} />
                </mesh>
                <mesh position={[0, 0.001, 0.002]} rotation={[Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[0.046, 0.034]} />
                  <meshPhysicalMaterial color={secondary} transparent opacity={0.82} roughness={0.08} metalness={0.25} clearcoat={1} side={THREE.DoubleSide} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0, 0.014]}>
              <boxGeometry args={[0.022, 0.008, 0.008]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            <EyewearTemples width={0.128} color={primary} metalness={0.25} roughness={0.3} />
          </group>
        );

      case 'round_glasses':
        return (
          <group>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.033, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <mesh>
                  <torusGeometry args={[0.024, 0.0024, 14, 36]} />
                  <meshPhysicalMaterial {...matSecondary} />
                </mesh>
                <mesh position={[0, 0, 0.001]}>
                  <circleGeometry args={[0.0225, 32]} />
                  <meshPhysicalMaterial color={primary} transparent opacity={0.62} roughness={0.08} metalness={0.12} clearcoat={1} side={THREE.DoubleSide} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0, 0.006]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.009, 0.002, 10, 18, Math.PI]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <EyewearTemples width={0.118} color={secondary} />
          </group>
        );

      case 'cateye_glasses':
        return (
          <group>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.035, 0, 0]} rotation={[0, side * 0.14, 0]}>
                <group rotation={[Math.PI / 2, 0, 0]}>
                  <mesh scale={[1.18, 0.84, 1]}>
                    <torusGeometry args={[0.023, 0.0042, 14, 32]} />
                    <meshPhysicalMaterial {...matPrimary} />
                  </mesh>
                  <mesh position={[0, 0, 0.001]} scale={[1.12, 0.78, 1]}>
                    <circleGeometry args={[0.021, 28]} />
                    <meshPhysicalMaterial color={secondary} transparent opacity={0.78} roughness={0.1} metalness={0.2} clearcoat={1} side={THREE.DoubleSide} />
                  </mesh>
                </group>
                {/* Winged corner sparkle stud */}
                <mesh position={[side * 0.027, -0.004, 0.015]}>
                  <sphereGeometry args={[0.004, 10, 10]} />
                  <meshPhysicalMaterial color={accent} metalness={0.9} roughness={0.15} emissive={isNeon ? accent : '#000000'} emissiveIntensity={isNeon ? 0.8 : 0} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0, 0.008]}>
              <boxGeometry args={[0.022, 0.007, 0.006]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            <EyewearTemples width={0.132} color={primary} />
          </group>
        );

      case 'heart_glasses': {
        const heartGeo = getHeartGeo();
        return (
          <group>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.035, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <mesh geometry={heartGeo} scale={[1.14, 1.14, 1.15]}>
                  <meshPhysicalMaterial {...matSecondary} />
                </mesh>
                <mesh geometry={heartGeo} scale={[0.92, 0.92, 1.3]} position={[0, 0, 0.001]}>
                  <meshPhysicalMaterial color={primary} transparent opacity={0.72} roughness={0.08} clearcoat={1} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0, 0.004]} rotation={[0, Math.PI / 2, 0]}>
              <cylinderGeometry args={[0.0022, 0.0022, 0.022, 8]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <EyewearTemples width={0.128} color={secondary} />
          </group>
        );
      }

      case 'star_glasses': {
        const starGeo = getStarGeo();
        return (
          <group>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.036, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <mesh geometry={starGeo} scale={[1.15, 1.15, 1.05]}>
                  <meshPhysicalMaterial {...matSecondary} />
                </mesh>
                <mesh geometry={starGeo} scale={[0.88, 0.88, 1.3]} position={[0, 0, 0.001]}>
                  <meshPhysicalMaterial color={primary} transparent opacity={0.75} roughness={0.1} clearcoat={1} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0, 0.004]} rotation={[0, Math.PI / 2, 0]}>
              <cylinderGeometry args={[0.0024, 0.0024, 0.024, 8]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <EyewearTemples width={0.13} color={secondary} />
          </group>
        );
      }

      case 'pixel_glasses':
        return (
          <group>
            <mesh position={[0, 0, 0.011]}>
              <boxGeometry args={[0.132, 0.01, 0.01]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.034, 0, 0]}>
                <mesh position={[0, 0, 0.001]}>
                  <boxGeometry args={[0.044, 0.01, 0.012]} />
                  <meshPhysicalMaterial {...matPrimary} />
                </mesh>
                <mesh position={[0, 0, -0.009]}>
                  <boxGeometry args={[0.03, 0.01, 0.01]} />
                  <meshPhysicalMaterial {...matPrimary} />
                </mesh>
                <mesh position={[-side * 0.01, -0.006, 0.002]}>
                  <boxGeometry args={[0.007, 0.002, 0.007]} />
                  <meshBasicMaterial color={accent} />
                </mesh>
                <mesh position={[-side * 0.002, -0.006, -0.004]}>
                  <boxGeometry args={[0.007, 0.002, 0.007]} />
                  <meshBasicMaterial color={accent} />
                </mesh>
              </group>
            ))}
            <EyewearTemples width={0.132} color={primary} metalness={0.15} roughness={0.35} />
          </group>
        );

      case 'cyber_visor':
        return (
          <group>
            {/* Curved wrap shield facing -Y front with vertical axis along +Z */}
            <mesh position={[0, 0.045, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.068, 0.068, 0.042, 32, 1, true, -Math.PI * 0.36, Math.PI * 0.72]} />
              <meshPhysicalMaterial
                color={primary}
                transparent
                opacity={0.62}
                roughness={0.08}
                metalness={0.45}
                clearcoat={1}
                emissive={primary}
                emissiveIntensity={0.45}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Glowing brow bar centered on -Y front */}
            <mesh position={[0, 0.045, 0.022]} rotation={[0, 0, Math.PI * 1.14]}>
              <torusGeometry args={[0.069, 0.0042, 12, 36, Math.PI * 0.72]} />
              <meshPhysicalMaterial color={accent} emissive={accent} emissiveIntensity={1.1} metalness={0.8} roughness={0.15} />
            </mesh>
            {/* Lower LED rim centered on -Y front */}
            <mesh position={[0, 0.045, -0.02]} rotation={[0, 0, Math.PI * 1.14]}>
              <torusGeometry args={[0.069, 0.0028, 12, 36, Math.PI * 0.72]} />
              <meshPhysicalMaterial color={secondary} emissive={secondary} emissiveIntensity={0.95} metalness={0.7} roughness={0.2} />
            </mesh>
            <EyewearTemples width={0.142} color={secondary} />
          </group>
        );

      case 'ski_goggles':
        return (
          <group>
            <mesh position={[0, 0.045, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.072, 0.072, 0.052, 32, 1, true, -Math.PI * 0.35, Math.PI * 0.7]} />
              <meshPhysicalMaterial color={primary} transparent opacity={0.85} roughness={0.06} metalness={0.65} clearcoat={1} iridescence={0.9} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, -0.018, 0.027]} rotation={[Math.PI / 2, 0, 0]}>
              <capsuleGeometry args={[0.008, 0.105, 8, 16]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <mesh position={[0, -0.018, -0.027]} rotation={[Math.PI / 2, 0, 0]}>
              <capsuleGeometry args={[0.008, 0.105, 8, 16]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <EyewearTemples width={0.148} color={secondary} metalness={0.1} roughness={0.72} />
          </group>
        );

      case 'monocle':
        return (
          <group>
            <group rotation={[Math.PI / 2, 0, 0]}>
              <mesh>
                <torusGeometry args={[0.024, 0.003, 14, 36]} />
                <meshPhysicalMaterial {...matSecondary} />
              </mesh>
              <mesh position={[0, 0, 0.001]}>
                <circleGeometry args={[0.022, 32]} />
                <meshPhysicalMaterial color={primary} transparent opacity={0.28} roughness={0.05} metalness={0.15} clearcoat={1} side={THREE.DoubleSide} />
              </mesh>
            </group>
            {/* Hanging brass chain */}
            <mesh position={[0.025, 0.005, -0.028]} rotation={[0.3, 0.25, -0.15]}>
              <torusGeometry args={[0.028, 0.0013, 8, 28, Math.PI * 0.9]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
          </group>
        );

      case 'royal_crown':
        return (
          <group rotation={[0.08, 0, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.072, 0.068, 0.032, 32, 1, true]} />
              <meshPhysicalMaterial {...matPrimary} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, 0, -0.015]}>
              <torusGeometry args={[0.068, 0.0055, 12, 36]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
              const r = 0.07;
              return (
                <group key={i} position={[Math.cos(a) * r, Math.sin(a) * r, 0.016]}>
                  <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
                    <coneGeometry args={[0.015, 0.044, 6]} />
                    <meshPhysicalMaterial {...matPrimary} />
                  </mesh>
                  <mesh position={[0, 0, 0.044]}>
                    <sphereGeometry args={[0.006, 12, 12]} />
                    <meshPhysicalMaterial color={accent} metalness={0.5} roughness={0.1} clearcoat={1} />
                  </mesh>
                  <mesh position={[Math.cos(a) * 0.005, Math.sin(a) * 0.005, -0.014]}>
                    <octahedronGeometry args={[0.0085, 0]} />
                    <meshPhysicalMaterial color={secondary} metalness={0.25} roughness={0.08} clearcoat={1} emissive={secondary} emissiveIntensity={0.22} />
                  </mesh>
                </group>
              );
            })}
          </group>
        );

      case 'tiara':
        return (
          <group position={[0, -0.01, 0]}>
            <mesh rotation={[0, 0, Math.PI * 1.15]}>
              <torusGeometry args={[0.066, 0.0038, 12, 36, Math.PI * 0.7]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            {[-0.45, -0.22, 0, 0.22, 0.45].map((ang, i) => {
              const a = -Math.PI / 2 + ang;
              const h = i === 2 ? 0.042 : i === 1 || i === 3 ? 0.028 : 0.018;
              return (
                <group key={i} position={[Math.cos(a) * 0.066, Math.sin(a) * 0.066, 0]}>
                  <mesh position={[0, 0, h * 0.5]} rotation={[Math.PI / 2, 0, 0]}>
                    <coneGeometry args={[0.0085, h, 4]} />
                    <meshPhysicalMaterial {...matPrimary} />
                  </mesh>
                  <mesh position={[0, 0, h + 0.004]}>
                    <octahedronGeometry args={[i === 2 ? 0.008 : 0.005, 0]} />
                    <meshPhysicalMaterial color={secondary} roughness={0.05} metalness={0.2} clearcoat={1} emissive={accent} emissiveIntensity={0.35} />
                  </mesh>
                </group>
              );
            })}
          </group>
        );

      case 'angel_halo':
        return (
          <group>
            <mesh>
              <torusGeometry args={[0.072, 0.0068, 16, 48]} />
              <meshPhysicalMaterial
                color={primary}
                emissive={primary}
                emissiveIntensity={1.15}
                metalness={0.75}
                roughness={0.14}
              />
            </mesh>
            <mesh scale={[1.14, 1.14, 1]}>
              <torusGeometry args={[0.072, 0.0018, 10, 48]} />
              <meshBasicMaterial color={accent} transparent opacity={0.6} />
            </mesh>
          </group>
        );

      case 'laurel_wreath':
        return (
          <group>
            {([-1, 1] as const).map((side) =>
              [0, 1, 2, 3, 4, 5].map((i) => {
                const t = i / 5;
                const a = -Math.PI * 0.5 + side * (0.2 + t * 1.15);
                return (
                  <mesh
                    key={`${side}-${i}`}
                    position={[Math.cos(a) * 0.076, Math.sin(a) * 0.076, t * 0.018]}
                    rotation={[0.25, side * -0.45, a + side * 0.6]}
                    scale={[1.5, 0.55, 0.2]}
                  >
                    <sphereGeometry args={[0.013, 12, 10]} />
                    <meshPhysicalMaterial {...matPrimary} />
                  </mesh>
                );
              })
            )}
          </group>
        );

      case 'flower_crown':
        return (
          <group>
            <mesh rotation={[0, 0, Math.PI * 1.08]}>
              <torusGeometry args={[0.074, 0.005, 10, 36, Math.PI * 0.84]} />
              <meshStandardMaterial color="#15803d" roughness={0.78} />
            </mesh>
            {[-0.85, -0.56, -0.28, 0, 0.28, 0.56, 0.85].map((ang, i) => {
              const a = -Math.PI / 2 + ang;
              const col = i % 2 === 0 ? primary : secondary;
              return (
                <group key={i} position={[Math.cos(a) * 0.076, Math.sin(a) * 0.076, 0.008]}>
                  {[0, 1, 2, 3, 4].map((p) => {
                    const pa = (p / 5) * Math.PI * 2;
                    return (
                      <mesh key={p} position={[Math.cos(pa) * 0.011, -0.006, Math.sin(pa) * 0.011]} scale={[1, 0.45, 1]}>
                        <sphereGeometry args={[0.0085, 10, 8]} />
                        <meshStandardMaterial color={col} roughness={0.55} />
                      </mesh>
                    );
                  })}
                  <mesh position={[0, -0.008, 0]}>
                    <sphereGeometry args={[0.006, 10, 10]} />
                    <meshStandardMaterial color={accent} roughness={0.35} />
                  </mesh>
                </group>
              );
            })}
          </group>
        );

      case 'wizard_hat':
        return (
          <group rotation={[0.08, 0, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.135, 0.145, 0.008, 36]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            <mesh position={[0, 0, 0.014]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.078, 0.082, 0.022, 32]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <mesh position={[0, 0.01, 0.095]} rotation={[Math.PI / 2 - 0.16, 0, 0]}>
              <coneGeometry args={[0.076, 0.19, 28]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            <mesh position={[0, -0.078, 0.016]} rotation={[Math.PI / 2, 0, 0]} geometry={getSmallStarGeo()}>
              <meshPhysicalMaterial color={accent} metalness={0.85} roughness={0.2} emissive={accent} emissiveIntensity={0.35} />
            </mesh>
          </group>
        );

      case 'top_hat':
        return (
          <group rotation={[0.06, 0, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} scale={[0.92, 1.05, 1]}>
              <cylinderGeometry args={[0.115, 0.12, 0.009, 36]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.075, 0.075, 0.024, 32]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <mesh position={[0, 0, 0.078]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.082, 0.073, 0.145, 32]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
          </group>
        );

      case 'cowboy_hat':
        return (
          <group rotation={[0.08, 0, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1.25, 0.96, 1]}>
              <cylinderGeometry args={[0.135, 0.14, 0.009, 36]} />
              <meshPhysicalMaterial {...matPrimary} roughness={0.72} metalness={0.05} />
            </mesh>
            <mesh position={[0, 0, 0.048]} rotation={[Math.PI / 2, 0, 0]} scale={[0.9, 1.05, 1]}>
              <cylinderGeometry args={[0.068, 0.078, 0.095, 28]} />
              <meshPhysicalMaterial {...matPrimary} roughness={0.72} metalness={0.05} />
            </mesh>
            <mesh position={[0, 0, 0.014]} rotation={[Math.PI / 2, 0, 0]} scale={[0.91, 1.06, 1]}>
              <cylinderGeometry args={[0.078, 0.079, 0.018, 28]} />
              <meshPhysicalMaterial {...matSecondary} roughness={0.5} />
            </mesh>
            <mesh position={[0, -0.081, 0.014]}>
              <boxGeometry args={[0.022, 0.006, 0.018]} />
              <meshPhysicalMaterial color={accent} metalness={0.92} roughness={0.18} />
            </mesh>
          </group>
        );

      case 'party_cone':
        return (
          <group position={[0.032, -0.01, 0]} rotation={[0.15, 0.22, -0.22]}>
            <mesh position={[0, 0, 0.058]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.048, 0.116, 28]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            <mesh position={[0, 0, 0.006]}>
              <torusGeometry args={[0.048, 0.007, 10, 28]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <mesh position={[0, 0, 0.12]}>
              <sphereGeometry args={[0.016, 14, 14]} />
              <meshStandardMaterial color={accent} roughness={0.85} />
            </mesh>
          </group>
        );

      case 'cat_ears':
      case 'fox_ears': {
        const earScale = kind === 'fox_ears' ? [1.22, 1.25, 1.05] : [1, 1, 1];
        const catEarOuter = getCatEarOuterGeo();
        const catEarInner = getCatEarInnerGeo();
        return (
          <group>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.078, 0.0055, 10, 32, Math.PI]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.052, -0.005, 0.045]} rotation={[Math.PI / 2, side * 0.28, 0]} scale={earScale as [number, number, number]}>
                <mesh geometry={catEarOuter}>
                  <meshPhysicalMaterial {...matPrimary} />
                </mesh>
                <mesh geometry={catEarInner}>
                  <meshStandardMaterial color={secondary} roughness={0.62} />
                </mesh>
                {kind === 'fox_ears' && (
                  <mesh position={[0, 0.044, 0]}>
                    <coneGeometry args={[0.009, 0.02, 8]} />
                    <meshStandardMaterial color={accent} roughness={0.75} />
                  </mesh>
                )}
              </group>
            ))}
          </group>
        );
      }

      case 'bunny_ears': {
        const bunnyOuter = getBunnyOuterGeo();
        const bunnyInner = getBunnyInnerGeo();
        return (
          <group>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.078, 0.0055, 10, 32, Math.PI]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.042, -0.004, 0.055]} rotation={[Math.PI / 2 + (side === 1 ? -0.1 : 0.08), side * 0.16, 0]}>
                <mesh geometry={bunnyOuter}>
                  <meshPhysicalMaterial {...matPrimary} />
                </mesh>
                <mesh geometry={bunnyInner}>
                  <meshStandardMaterial color={secondary} roughness={0.65} />
                </mesh>
              </group>
            ))}
          </group>
        );
      }

      case 'bear_ears':
        return (
          <group>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.078, 0.006, 10, 32, Math.PI]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.06, -0.004, 0.055]}>
                <mesh scale={[1, 0.45, 1]}>
                  <sphereGeometry args={[0.027, 16, 16]} />
                  <meshPhysicalMaterial {...matPrimary} roughness={0.78} metalness={0.02} />
                </mesh>
                <mesh position={[0, -0.008, 0]} scale={[1, 0.45, 1]}>
                  <sphereGeometry args={[0.015, 14, 14]} />
                  <meshStandardMaterial color={secondary} roughness={0.72} />
                </mesh>
              </group>
            ))}
          </group>
        );

      case 'devil_horns':
        return (
          <group>
            <mesh geometry={getHornGeoL()}>
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            <mesh geometry={getHornGeoR()}>
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <mesh key={side} position={[side * 0.036, -0.01, 0.002]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.012, 0.015, 0.009, 14]} />
                <meshPhysicalMaterial {...matSecondary} />
              </mesh>
            ))}
          </group>
        );

      case 'unicorn_horn':
        return (
          <group position={[0, -0.018, 0.015]} rotation={[Math.PI / 2 - 0.35, 0, 0]}>
            <mesh position={[0, 0.052, 0]}>
              <coneGeometry args={[0.017, 0.11, 20]} />
              <meshPhysicalMaterial color={primary} metalness={0.55} roughness={0.14} iridescence={1} clearcoat={1} />
            </mesh>
            {[0.018, 0.038, 0.058, 0.078].map((y, idx) => (
              <mesh key={idx} position={[0, y, 0]} rotation={[Math.PI / 2 + 0.18, 0, 0]}>
                <torusGeometry args={[0.0155 * (1 - idx * 0.2), 0.0022, 8, 20]} />
                <meshPhysicalMaterial color={secondary} metalness={0.85} roughness={0.18} />
              </mesh>
            ))}
            {[-0.022, 0, 0.022].map((x, idx) => (
              <mesh key={idx} position={[x, 0.002, 0.01]}>
                <sphereGeometry args={[0.011, 10, 10]} />
                <meshStandardMaterial color={idx === 1 ? accent : secondary} roughness={0.45} />
              </mesh>
            ))}
          </group>
        );

      case 'headphones':
        return (
          <group>
            <mesh position={[0, 0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.092, 0.012, 12, 36, Math.PI]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.094, 0.012, 0]}>
                <mesh rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.036, 0.038, 0.026, 28]} />
                  <meshPhysicalMaterial {...matPrimary} />
                </mesh>
                <mesh position={[side * 0.014, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
                  <torusGeometry args={[0.024, 0.0032, 10, 28]} />
                  <meshPhysicalMaterial color={accent} emissive={accent} emissiveIntensity={1.1} metalness={0.6} roughness={0.2} />
                </mesh>
              </group>
            ))}
          </group>
        );

      case 'hoop_earring':
        return (
          <group>
            <mesh>
              <sphereGeometry args={[0.0045, 10, 10]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            <mesh position={[0, 0, -0.022]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.019, 0.003, 12, 32]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            <mesh position={[0, 0, -0.041]}>
              <octahedronGeometry args={[0.006, 0]} />
              <meshPhysicalMaterial color={accent} metalness={0.3} roughness={0.08} clearcoat={1} />
            </mesh>
          </group>
        );

      case 'gem_earring':
        return (
          <group>
            <mesh>
              <sphereGeometry args={[0.005, 10, 10]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <mesh position={[0, 0, -0.012]}>
              <cylinderGeometry args={[0.0012, 0.0012, 0.018, 6]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <mesh position={[0, 0, -0.026]} scale={[0.9, 0.9, 1.4]}>
              <octahedronGeometry args={[0.011, 0]} />
              <meshPhysicalMaterial color={primary} metalness={0.18} roughness={0.06} clearcoat={1} emissive={primary} emissiveIntensity={0.28} />
            </mesh>
          </group>
        );

      case 'star_earring':
        return (
          <group>
            <mesh>
              <sphereGeometry args={[0.004, 10, 10]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <mesh position={[0, 0, -0.011]}>
              <cylinderGeometry args={[0.0011, 0.0011, 0.018, 6]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <mesh position={[0, 0, -0.025]} rotation={[Math.PI / 2, 0, 0]} geometry={getSmallStarGeo()}>
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
          </group>
        );

      case 'moon_earring':
        return (
          <group>
            <mesh>
              <sphereGeometry args={[0.004, 10, 10]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
            <mesh position={[0, 0, -0.024]} rotation={[Math.PI / 2, 0, 0]} geometry={getCrescentGeo()}>
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
          </group>
        );

      case 'cyber_earpiece':
        return (
          <group>
            <mesh>
              <boxGeometry args={[0.014, 0.026, 0.036]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            <mesh position={[0.008, 0, 0]}>
              <boxGeometry args={[0.002, 0.018, 0.005]} />
              <meshBasicMaterial color={accent} />
            </mesh>
            <mesh position={[0.006, -0.038, -0.018]} rotation={[Math.PI / 2 - 0.35, 0, 0]}>
              <cylinderGeometry args={[0.0022, 0.0018, 0.068, 8]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
          </group>
        );

      case 'oni_halfmask':
        return (
          <group>
            <mesh position={[0, 0.048, -0.008]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.068, 0.06, 0.056, 28, 1, true, -Math.PI * 0.36, Math.PI * 0.72]} />
              <meshPhysicalMaterial {...matPrimary} side={THREE.DoubleSide} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <mesh key={side} position={[side * 0.024, -0.022, -0.004]} rotation={[Math.PI * 0.65, side * -0.25, 0]}>
                <coneGeometry args={[0.007, 0.032, 10]} />
                <meshPhysicalMaterial color={accent} roughness={0.22} metalness={0.12} clearcoat={0.8} />
              </mesh>
            ))}
            <mesh position={[0, -0.018, 0.016]}>
              <boxGeometry args={[0.046, 0.008, 0.008]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
          </group>
        );

      case 'cyber_respirator':
        return (
          <group>
            <mesh position={[0, 0.014, 0]}>
              <boxGeometry args={[0.072, 0.046, 0.052]} />
              <meshPhysicalMaterial {...matPrimary} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.042, -0.014, -0.006]} rotation={[Math.PI / 2, 0, side * -0.42]}>
                <mesh>
                  <cylinderGeometry args={[0.02, 0.018, 0.024, 20]} />
                  <meshPhysicalMaterial {...matSecondary} />
                </mesh>
                <mesh position={[0, 0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.014, 0.0026, 8, 20]} />
                  <meshBasicMaterial color={accent} />
                </mesh>
              </group>
            ))}
          </group>
        );

      case 'venetian_mask':
        return (
          <group>
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.034, 0, 0]}>
                <mesh rotation={[Math.PI / 2, 0, side * 0.2]} scale={[1.3, 0.85, 0.35]}>
                  <torusGeometry args={[0.024, 0.007, 12, 24]} />
                  <meshPhysicalMaterial {...matPrimary} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, -0.008, 0.026]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.014, 0.028, 6]} />
              <meshPhysicalMaterial {...matSecondary} />
            </mesh>
          </group>
        );

      case 'mustache':
        return (
          <group>
            {([-1, 1] as const).map((side) => (
              <mesh
                key={side}
                position={[side * 0.018, 0, -0.002]}
                rotation={[0, 0, side * -0.22]}
                scale={[1.45, 0.52, 0.52]}
              >
                <sphereGeometry args={[0.016, 14, 10]} />
                <meshStandardMaterial color={primary} roughness={0.82} />
              </mesh>
            ))}
          </group>
        );

      case 'clown_nose':
        return (
          <mesh>
            <sphereGeometry args={[0.018, 20, 20]} />
            <meshPhysicalMaterial color={primary} roughness={0.14} metalness={0.05} clearcoat={1} />
          </mesh>
        );

      default:
        return null;
    }
  };

  return <group ref={groupRef}>{renderContent()}</group>;
}
