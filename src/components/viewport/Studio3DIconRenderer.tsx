import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { SceneObject } from '../../types';
import { useEditorStore } from '../../store/useEditorStore';
import { useSafeGLTF } from '../../lib/assets/safeGltfLoader';
import { resolveSafeModelUrl } from '../../lib/assets/modelUrlSanitizer';

export interface StudioIconMetadata {
  id: string;
  name: string;
  category:
    | 'Sales & Discounts'
    | 'Trust & Guarantees'
    | 'Call to Action'
    | 'Merchandising & Packaging'
    | 'Food & Beverage'
    | 'Finance & Payments'
    | 'Tech & Creative'
    | 'Social & Media'
    | 'Gaming & Awards'
    | 'Nature & Eco';
  previewEmoji: string;
  previewImage?: string;
  modelUrl: string;
  fileSizeBytes: number;
  defaultColor: string;
  secondaryColor: string;
  description: string;
  materialStyle: 'clay' | 'glossy' | 'metallic' | 'glass' | 'neon';
  tags: string[];
}

/**
 * Strictly backed by verified local <= 2 MB GLBs in /public/models/icons/.
 * Zero procedural non-primitive stand-ins or dummy 1.8 KB placeholders.
 */
export const STUDIO_3D_ICONS: StudioIconMetadata[] = [
  {
    id: 'gift',
    name: 'Coin Block',
    category: 'Merchandising & Packaging',
    previewEmoji: '🪙',
    modelUrl: '/models/icons/gift.glb',
    fileSizeBytes: 65872,
    defaultColor: '#f59e0b',
    secondaryColor: '#fbbf24',
    description: 'Golden reward coin block GLB (64 KB).',
    materialStyle: 'metallic',
    tags: ['block', 'coin', 'reward', 'retail', 'promo'],
  },
  {
    id: 'coin',
    name: 'Gold Coin',
    category: 'Finance & Payments',
    previewEmoji: '🪙',
    modelUrl: '/models/icons/coin.glb',
    fileSizeBytes: 821043,
    defaultColor: '#eab308',
    secondaryColor: '#fef08a',
    description: 'Metallic reward coin GLB (802 KB).',
    materialStyle: 'metallic',
    tags: ['coin', 'gold', 'money', 'reward', 'token'],
  },
  {
    id: 'diamond',
    name: 'Diamond',
    category: 'Gaming & Awards',
    previewEmoji: '💎',
    modelUrl: '/models/icons/diamond.glb',
    fileSizeBytes: 232755,
    defaultColor: '#38bdf8',
    secondaryColor: '#e0f2fe',
    description: 'Faceted gemstone diamond GLB (227 KB).',
    materialStyle: 'glass',
    tags: ['diamond', 'gem', 'award', 'luxury'],
  },
  {
    id: 'star',
    name: 'Star Badge',
    category: 'Gaming & Awards',
    previewEmoji: '⭐',
    modelUrl: '/models/icons/star.glb',
    fileSizeBytes: 77107,
    defaultColor: '#facc15',
    secondaryColor: '#fef08a',
    description: 'Five-point star badge GLB (75 KB).',
    materialStyle: 'glossy',
    tags: ['star', 'rating', 'award', 'badge'],
  },
  {
    id: 'padlock',
    name: 'Padlock',
    category: 'Trust & Guarantees',
    previewEmoji: '🔒',
    modelUrl: '/models/icons/padlock.glb',
    fileSizeBytes: 602624,
    defaultColor: '#22c55e',
    secondaryColor: '#d1fae5',
    description: 'Security padlock GLB (589 KB).',
    materialStyle: 'metallic',
    tags: ['lock', 'padlock', 'security', 'trust'],
  },
  {
    id: 'rocket',
    name: 'Rocket',
    category: 'Call to Action',
    previewEmoji: '🚀',
    modelUrl: '/models/icons/rocket.glb',
    fileSizeBytes: 391270,
    defaultColor: '#6366f1',
    secondaryColor: '#f97316',
    description: 'Stylized launch rocket GLB (382 KB).',
    materialStyle: 'glossy',
    tags: ['rocket', 'launch', 'space', 'cta'],
  },
  {
    id: 'flame',
    name: 'Flame',
    category: 'Sales & Discounts',
    previewEmoji: '🔥',
    modelUrl: '/models/icons/flame.glb',
    fileSizeBytes: 40448,
    defaultColor: '#f97316',
    secondaryColor: '#facc15',
    description: 'Hot-deal flame GLB (40 KB).',
    materialStyle: 'neon',
    tags: ['flame', 'fire', 'hot', 'deal'],
  },
  {
    id: 'smartphone',
    name: 'Smartphone',
    category: 'Tech & Creative',
    previewEmoji: '📱',
    modelUrl: '/models/icons/smartphone.glb',
    fileSizeBytes: 392909,
    defaultColor: '#3b82f6',
    secondaryColor: '#1e293b',
    description: 'Modern smartphone device GLB (384 KB).',
    materialStyle: 'glossy',
    tags: ['phone', 'smartphone', 'mobile', 'tech'],
  },
  {
    id: 'cpu',
    name: 'CPU Processor',
    category: 'Tech & Creative',
    previewEmoji: '💻',
    modelUrl: '/models/icons/cpu.glb',
    fileSizeBytes: 964301,
    defaultColor: '#0ea5e9',
    secondaryColor: '#0f172a',
    description: 'Silicon processor chip GLB (942 KB).',
    materialStyle: 'metallic',
    tags: ['cpu', 'chip', 'tech', 'hardware'],
  },
  {
    id: 'gear',
    name: 'Mechanical Gear',
    category: 'Tech & Creative',
    previewEmoji: '⚙️',
    modelUrl: '/models/icons/gear.glb',
    fileSizeBytes: 78336,
    defaultColor: '#94a3b8',
    secondaryColor: '#475569',
    description: 'Industrial cog gear GLB (77 KB).',
    materialStyle: 'metallic',
    tags: ['gear', 'cog', 'settings', 'industrial'],
  },
  {
    id: 'mug',
    name: 'Coffee Mug',
    category: 'Food & Beverage',
    previewEmoji: '☕',
    modelUrl: '/models/icons/mug.glb',
    fileSizeBytes: 528077,
    defaultColor: '#d97706',
    secondaryColor: '#fef3c7',
    description: 'Ceramic coffee mug GLB (516 KB).',
    materialStyle: 'clay',
    tags: ['mug', 'cup', 'coffee', 'drink'],
  },
  {
    id: 'chest_box',
    name: 'Treasure Chest',
    category: 'Gaming & Awards',
    previewEmoji: '🧰',
    modelUrl: '/models/icons/chest_box.glb',
    fileSizeBytes: 930918,
    defaultColor: '#b45309',
    secondaryColor: '#f59e0b',
    description: 'Wooden treasure chest GLB (909 KB).',
    materialStyle: 'clay',
    tags: ['chest', 'box', 'treasure', 'reward'],
  },
  {
    id: 'cloud',
    name: 'Cloud',
    category: 'Nature & Eco',
    previewEmoji: '☁️',
    modelUrl: '/models/icons/cloud.glb',
    fileSizeBytes: 23560,
    defaultColor: '#e2e8f0',
    secondaryColor: '#94a3b8',
    description: 'Low-poly cloud GLB (23 KB).',
    materialStyle: 'clay',
    tags: ['cloud', 'weather', 'sky', 'nature'],
  },
  {
    id: 'portal_ring',
    name: 'Portal Ring',
    category: 'Call to Action',
    previewEmoji: '🌀',
    modelUrl: '/models/icons/portal_ring.glb',
    fileSizeBytes: 388096,
    defaultColor: '#a855f7',
    secondaryColor: '#38bdf8',
    description: 'Futuristic torus portal ring GLB (379 KB).',
    materialStyle: 'neon',
    tags: ['portal', 'ring', 'scifi', 'frame'],
  },
  {
    id: 'game_sword',
    name: 'Fantasy Sword',
    category: 'Gaming & Awards',
    previewEmoji: '⚔️',
    modelUrl: '/models/icons/game_sword.glb',
    fileSizeBytes: 632013,
    defaultColor: '#cbd5e1',
    secondaryColor: '#f59e0b',
    description: 'Stylized fantasy sword GLB (617 KB).',
    materialStyle: 'metallic',
    tags: ['sword', 'game', 'fantasy', 'weapon'],
  },
  {
    id: 'watch',
    name: 'Wrist Watch',
    category: 'Merchandising & Packaging',
    previewEmoji: '⌚',
    modelUrl: '/models/icons/watch.glb',
    fileSizeBytes: 1276211,
    defaultColor: '#64748b',
    secondaryColor: '#f8fafc',
    description: 'Multi-part wrist watch GLB (1.22 MB).',
    materialStyle: 'metallic',
    tags: ['watch', 'accessory', 'timepiece', 'tech'],
  },
  {
    id: 'duck',
    name: 'Rubber Duck',
    category: 'Nature & Eco',
    previewEmoji: '🦆',
    modelUrl: '/models/icons/duck.glb',
    fileSizeBytes: 120525,
    previewImage: '/models/thumbnails/duck.png',
    defaultColor: '#facc15',
    secondaryColor: '#f97316',
    description: 'Khronos reference rubber duck GLB (118 KB).',
    materialStyle: 'glossy',
    tags: ['duck', 'toy', 'khronos', 'nature'],
  },
];

function MissingIconFallback() {
  return (
    <group>
      <mesh>
        <boxGeometry args={[0.7, 0.7, 0.7]} />
        <meshBasicMaterial color="#ef4444" wireframe transparent opacity={0.75} />
      </mesh>
      <Html center distanceFactor={6}>
        <div className="px-2 py-0.5 rounded bg-zinc-950/90 border border-red-500/50 text-red-300 text-[10px] font-medium whitespace-nowrap pointer-events-none">
          Model unavailable
        </div>
      </Html>
    </group>
  );
}

class ModelErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('3D Icon GLB load failed:', error);
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function IconModel({ url }: { url: string }) {
  const sanitizedUrl = useMemo(() => resolveSafeModelUrl(url), [url]);
  const gltfState = useSafeGLTF(sanitizedUrl || null);

  const normalized = useMemo(() => {
    if (gltfState.status !== 'ready' || !gltfState.scene) return null;
    const clone = gltfState.scene.clone(true);
    clone.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry?.morphAttributes) {
        const ma = mesh.geometry.morphAttributes;
        const count = ma.position?.length ?? ma.normal?.length ?? ma.color?.length ?? 0;
        if (count > 0 && (!mesh.morphTargetInfluences || mesh.morphTargetInfluences.length !== count)) {
          mesh.updateMorphTargets();
          if (!mesh.morphTargetInfluences) {
            mesh.morphTargetInfluences = new Array(count).fill(0);
          }
        }
      }
    });
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z);
    const targetScale = maxDim > 0.001 ? 1.4 / maxDim : 1;
    clone.scale.setScalar(targetScale);

    const center = new THREE.Vector3();
    box.getCenter(center);
    clone.position.set(-center.x * targetScale, -center.y * targetScale, -box.min.z * targetScale);
    return clone;
  }, [gltfState.status, gltfState.scene]);

  if (gltfState.status === 'loading' || gltfState.status === 'idle') {
    return (
      <mesh>
        <boxGeometry args={[0.45, 0.45, 0.45]} />
        <meshBasicMaterial color="#64748b" wireframe transparent opacity={0.45} />
      </mesh>
    );
  }

  if (gltfState.status === 'error' || !normalized) {
    return <MissingIconFallback />;
  }

  return <primitive object={normalized} />;
}

export function Studio3DIconRenderer({
  obj,
  isPreviewMode,
}: {
  obj: SceneObject;
  isPreviewMode: boolean;
  onInteract?: (e: any) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const liveInteractionsInDesign = useEditorStore((state) => state.liveInteractionsInDesign);
  const isInteractiveActive = isPreviewMode || liveInteractionsInDesign;

  const iconType = obj.properties?.iconType || '';
  const enableFloat = obj.properties?.floatAnim !== false;
  const rotationSpeed = obj.properties?.rotationSpeed ?? 0.4;

  const iconMetadata = useMemo(
    () => STUDIO_3D_ICONS.find((i) => i.id === iconType),
    [iconType]
  );

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    if (isInteractiveActive) {
      const t = state.clock.getElapsedTime();
      if (enableFloat) {
        groupRef.current.position.z = Math.sin(t * 2) * 0.05;
      }
      if (rotationSpeed > 0) {
        groupRef.current.rotation.z += delta * rotationSpeed;
      }
    } else if (groupRef.current.position.z !== 0) {
      groupRef.current.position.z = 0;
    }
  });

  const modelUrl = (obj.properties?.modelUrl as string) || iconMetadata?.modelUrl || '';

  return (
    <group ref={groupRef}>
      {modelUrl ? (
        <ModelErrorBoundary fallback={<MissingIconFallback />}>
          <React.Suspense fallback={<MissingIconFallback />}>
            <IconModel url={modelUrl} />
          </React.Suspense>
        </ModelErrorBoundary>
      ) : (
        <MissingIconFallback />
      )}
    </group>
  );
}
