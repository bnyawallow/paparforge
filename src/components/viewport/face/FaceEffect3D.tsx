import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SceneObject } from '../../../types';
import { useEditorStore } from '../../../store/useEditorStore';
import { evaluateFaceTriggerWeight } from '../../../lib/face/faceExpressionTrigger';

export type FaceEffectKind =
  | 'sparkles'
  | 'orbit_hearts'
  | 'orbit_stars'
  | 'butterflies'
  | 'fire_aura'
  | 'ice_crystals'
  | 'sakura_petals'
  | 'confetti_burst'
  | 'laser_eyes'
  | 'rain_cloud'
  | 'music_notes'
  | 'neon_rings'
  | 'love_aura'
  | 'blush_glow';

let _miniHeartGeo: THREE.ExtrudeGeometry | null = null;
let _miniStarGeo: THREE.ExtrudeGeometry | null = null;

function getMiniHeartGeo(): THREE.ExtrudeGeometry {
  if (!_miniHeartGeo) {
    const s = 0.01;
    const sh = new THREE.Shape();
    sh.moveTo(0, -s * 0.8);
    sh.bezierCurveTo(s * 1.1, -s * 0.1, s * 1.05, s * 0.95, 0, s * 0.35);
    sh.bezierCurveTo(-s * 1.05, s * 0.95, -s * 1.1, -s * 0.1, 0, -s * 0.8);
    _miniHeartGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.0025, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0008, bevelSegments: 1 });
    _miniHeartGeo.center();
  }
  return _miniHeartGeo;
}

function getMiniStarGeo(): THREE.ExtrudeGeometry {
  if (!_miniStarGeo) {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.012 : 0.0052;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    sh.closePath();
    _miniStarGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.0025, bevelEnabled: false });
    _miniStarGeo.center();
  }
  return _miniStarGeo;
}

/**
 * Animated Snapchat-style Face AR effect system rendered in Z-up studio space
 * with live expression-reactive trigger support (smile, mouthOpen, blink, browRaise).
 */
export function FaceEffect3D({ obj }: { obj: SceneObject }) {
  const rootRef = useRef<THREE.Group>(null);
  const itemsRef = useRef<Array<THREE.Object3D | null>>([]);
  const expressions = useEditorStore((state) => state.settings.faceExpressions);

  const props = obj.properties || {};
  const kind: FaceEffectKind = (props.faceEffectKind || 'sparkles') as FaceEffectKind;
  const primary: string = props.color || '#facc15';
  const secondary: string = props.secondaryColor || '#38bdf8';
  const accent: string = props.accentColor || '#ffffff';
  const trigger: string = props.faceExpressionTrigger || 'always';

  const count =
    kind === 'sparkles' || kind === 'sakura_petals' || kind === 'confetti_burst'
      ? 18
      : kind === 'fire_aura' || kind === 'ice_crystals'
      ? 12
      : kind === 'butterflies' || kind === 'music_notes'
      ? 6
      : kind === 'orbit_hearts' || kind === 'orbit_stars'
      ? 8
      : 4;

  const seeds = useMemo(() => {
    return Array.from({ length: count }, (_, i) => ({
      phase: (i / count) * Math.PI * 2,
      radius: 0.11 + ((i * 37) % 10) * 0.009,
      height: -0.07 + ((i * 53) % 10) * 0.022,
      speed: 0.75 + ((i * 19) % 7) * 0.14,
      scale: 0.7 + ((i * 29) % 6) * 0.15,
    }));
  }, [count]);

  useFrame((state, delta) => {
    if (!rootRef.current) return;
    const t = state.clock.getElapsedTime();
    const dt = Math.min(delta, 0.05);
    const weight = evaluateFaceTriggerWeight(trigger, expressions);

    const targetScale = trigger === 'always' ? 1 : Math.max(0.001, weight);
    const nextS = THREE.MathUtils.damp(rootRef.current.scale.x, targetScale, 12, dt);
    rootRef.current.scale.setScalar(nextS);
    rootRef.current.visible = trigger === 'always' || nextS > 0.03;

    if (!rootRef.current.visible) return;

    itemsRef.current.forEach((node, i) => {
      if (!node) return;
      const sd = seeds[i] || seeds[0];
      if (kind === 'orbit_hearts' || kind === 'orbit_stars') {
        const a = t * sd.speed + sd.phase;
        node.position.set(Math.cos(a) * sd.radius, Math.sin(a) * sd.radius * 0.85, 0.11 + Math.sin(a * 2) * 0.015);
        node.rotation.z = -a + Math.PI / 2;
      } else if (kind === 'sparkles') {
        const a = t * 0.45 + sd.phase;
        const pulse = 0.4 + 0.7 * Math.abs(Math.sin(t * 2.8 + sd.phase * 2));
        node.position.set(
          Math.cos(a) * sd.radius,
          -0.065 + Math.sin(a) * 0.06,
          sd.height + Math.sin(t * 1.4 + sd.phase) * 0.02
        );
        node.scale.setScalar(sd.scale * pulse);
        node.rotation.z = t * 1.6 + sd.phase;
      } else if (kind === 'butterflies') {
        const a = t * 0.55 * sd.speed + sd.phase;
        node.position.set(Math.cos(a) * (sd.radius + 0.02), -0.04 + Math.sin(a) * 0.09, sd.height + 0.05 + Math.sin(t * 2.2 + sd.phase) * 0.025);
        node.rotation.z = -a;
        const flap = Math.sin(t * 14 + sd.phase) * 0.75;
        if (node.children[0]) node.children[0].rotation.y = flap;
        if (node.children[1]) node.children[1].rotation.y = -flap;
      } else if (kind === 'fire_aura') {
        const cycle = (t * sd.speed * 1.3 + sd.phase) % 1;
        node.position.set(
          Math.cos(sd.phase) * (0.045 + cycle * 0.03),
          -0.1 - cycle * 0.09,
          -0.05 + cycle * 0.09
        );
        node.scale.setScalar((1 - cycle * 0.6) * sd.scale);
      } else if (kind === 'ice_crystals') {
        const a = t * 0.6 + sd.phase;
        node.position.set(Math.cos(a) * sd.radius, Math.sin(a) * sd.radius, sd.height + 0.02);
        node.rotation.set(t * 1.1, t * 0.9, sd.phase);
      } else if (kind === 'sakura_petals' || kind === 'confetti_burst') {
        const fall = ((t * 0.35 * sd.speed + sd.phase) % 1);
        const dir = kind === 'confetti_burst' ? 1 : -1;
        node.position.set(
          Math.cos(sd.phase) * (0.09 + Math.sin(t + sd.phase) * 0.03),
          -0.08 + Math.sin(sd.phase * 2) * 0.04,
          dir * (fall - 0.5) * 0.28
        );
        node.rotation.set(t * 2.2 + sd.phase, t * 1.6, sd.phase);
      } else if (kind === 'music_notes') {
        const rise = (t * 0.55 * sd.speed + sd.phase) % 1;
        const side = i % 2 === 0 ? -1 : 1;
        node.position.set(
          side * (0.095 + Math.sin(t * 3 + sd.phase) * 0.014),
          0.0,
          -0.02 + rise * 0.16
        );
        node.scale.setScalar((1 - rise * 0.45) * sd.scale);
      } else if (kind === 'neon_rings') {
        node.rotation.set(t * (0.7 + i * 0.35), t * (0.5 - i * 0.2), sd.phase);
      } else if (kind === 'love_aura') {
        const pulse = 0.85 + Math.sin(t * 3 + sd.phase) * 0.22;
        node.scale.setScalar(pulse);
      }
    });
  });

  if (kind === 'laser_eyes') {
    return (
      <group ref={rootRef}>
        {([-0.03, 0.03] as const).map((x, idx) => (
          <group key={idx} position={[x, -0.085, 0.004]}>
            <mesh position={[0, -0.22, 0]}>
              <cylinderGeometry args={[0.0045, 0.009, 0.44, 12]} />
              <meshBasicMaterial color={primary} transparent opacity={0.92} />
            </mesh>
            <mesh>
              <sphereGeometry args={[0.011, 12, 12]} />
              <meshBasicMaterial color={accent} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (kind === 'rain_cloud') {
    return (
      <group ref={rootRef} position={[0, 0, 0.175]}>
        {[
          [-0.042, 0, 0, 0.032],
          [0, 0.005, 0.014, 0.042],
          [0.042, 0, 0, 0.034],
          [-0.02, -0.014, 0.008, 0.028],
          [0.022, -0.012, 0.008, 0.028],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]}>
            <sphereGeometry args={[r, 14, 14]} />
            <meshStandardMaterial color={primary} roughness={0.88} />
          </mesh>
        ))}
        {[-0.04, -0.018, 0.006, 0.028, 0.046].map((x, i) => (
          <mesh key={i} position={[x, -0.01, -0.07 - (i % 2) * 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.0018, 0.0018, 0.032, 6]} />
            <meshBasicMaterial color={secondary} transparent opacity={0.8} />
          </mesh>
        ))}
      </group>
    );
  }

  if (kind === 'blush_glow') {
    return (
      <group ref={rootRef}>
        {([-0.052, 0.052] as const).map((x, i) => (
          <mesh key={i} position={[x, -0.076, -0.026]} scale={[1.35, 0.4, 0.8]}>
            <sphereGeometry args={[0.018, 16, 12]} />
            <meshBasicMaterial color={primary} transparent opacity={0.34} depthWrite={false} />
          </mesh>
        ))}
      </group>
    );
  }

  if (kind === 'neon_rings') {
    return (
      <group ref={rootRef}>
        {[0, 1, 2].map((i) => (
          <mesh
            key={i}
            ref={(el) => {
              itemsRef.current[i] = el;
            }}
          >
            <torusGeometry args={[0.125 + i * 0.022, 0.0028, 10, 48]} />
            <meshBasicMaterial color={i === 0 ? primary : i === 1 ? secondary : accent} transparent opacity={0.88} />
          </mesh>
        ))}
      </group>
    );
  }

  if (kind === 'love_aura') {
    return (
      <group ref={rootRef}>
        {[0, 1].map((i) => (
          <mesh
            key={i}
            ref={(el) => {
              itemsRef.current[i] = el;
            }}
            position={[0, 0, 0.1 + i * 0.03]}
          >
            <torusGeometry args={[0.088 + i * 0.024, 0.0032, 10, 40]} />
            <meshBasicMaterial color={i === 0 ? primary : secondary} transparent opacity={0.78} />
          </mesh>
        ))}
      </group>
    );
  }

  return (
    <group ref={rootRef}>
      {seeds.map((_, i) => {
        const col = i % 3 === 0 ? primary : i % 3 === 1 ? secondary : accent;
        if (kind === 'orbit_hearts') {
          return (
            <mesh
              key={i}
              ref={(el) => {
                itemsRef.current[i] = el;
              }}
              geometry={getMiniHeartGeo()}
            >
              <meshPhysicalMaterial color={col} emissive={col} emissiveIntensity={0.45} roughness={0.18} clearcoat={0.9} />
            </mesh>
          );
        }
        if (kind === 'orbit_stars' || kind === 'sparkles') {
          return (
            <mesh
              key={i}
              ref={(el) => {
                itemsRef.current[i] = el;
              }}
              geometry={getMiniStarGeo()}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <meshBasicMaterial color={col} transparent opacity={0.95} />
            </mesh>
          );
        }
        if (kind === 'butterflies') {
          return (
            <group
              key={i}
              ref={(el) => {
                itemsRef.current[i] = el;
              }}
            >
              <mesh position={[-0.011, 0, 0]} scale={[1.2, 0.25, 0.8]}>
                <sphereGeometry args={[0.012, 8, 8]} />
                <meshPhysicalMaterial color={col} emissive={col} emissiveIntensity={0.35} roughness={0.3} />
              </mesh>
              <mesh position={[0.011, 0, 0]} scale={[1.2, 0.25, 0.8]}>
                <sphereGeometry args={[0.012, 8, 8]} />
                <meshPhysicalMaterial color={col} emissive={col} emissiveIntensity={0.35} roughness={0.3} />
              </mesh>
            </group>
          );
        }
        if (kind === 'fire_aura') {
          return (
            <mesh
              key={i}
              ref={(el) => {
                itemsRef.current[i] = el;
              }}
            >
              <sphereGeometry args={[0.016, 10, 10]} />
              <meshBasicMaterial color={i % 2 === 0 ? primary : secondary} transparent opacity={0.78} />
            </mesh>
          );
        }
        if (kind === 'ice_crystals') {
          return (
            <mesh
              key={i}
              ref={(el) => {
                itemsRef.current[i] = el;
              }}
            >
              <octahedronGeometry args={[0.014, 0]} />
              <meshPhysicalMaterial color={col} roughness={0.08} metalness={0.25} clearcoat={1} transparent opacity={0.85} emissive={secondary} emissiveIntensity={0.35} />
            </mesh>
          );
        }
        if (kind === 'music_notes') {
          return (
            <group
              key={i}
              ref={(el) => {
                itemsRef.current[i] = el;
              }}
            >
              <mesh>
                <sphereGeometry args={[0.008, 10, 10]} />
                <meshBasicMaterial color={col} />
              </mesh>
              <mesh position={[0.006, 0, 0.014]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.0018, 0.0018, 0.026, 6]} />
                <meshBasicMaterial color={col} />
              </mesh>
            </group>
          );
        }
        // sakura_petals / confetti_burst
        return (
          <mesh
            key={i}
            ref={(el) => {
              itemsRef.current[i] = el;
            }}
          >
            <planeGeometry args={[0.016, 0.009]} />
            <meshBasicMaterial color={col} side={THREE.DoubleSide} transparent opacity={0.9} />
          </mesh>
        );
      })}
    </group>
  );
}
