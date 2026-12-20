import { SceneObject } from '../types';

export interface PrimitiveTemplate {
  id: string;
  name: string;
  category: 'Basic Geometry';
  type: 'empty' | 'box' | 'sphere' | 'icosahedron' | 'cylinder' | 'cone' | 'plane' | 'torus' | 'capsule' | 'circle' | 'ring';
  description: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  properties: {
    color?: string;
    roughness?: number;
    metalness?: number;
    doubleSided?: boolean;
    radius?: number;
    segments?: number;
  };
  previewColor: string;
  previewGradient?: string;
  badge: string;
  badgeColor?: string;
  icon: string;
}

/**
 * Standard geometric primitives only.
 * All non-primitive procedural models and themed stand-ins have been removed.
 */
export const PRIMITIVE_TEMPLATES: PrimitiveTemplate[] = [
  {
    id: 'prim-empty-anchor',
    name: 'Empty Anchor',
    category: 'Basic Geometry',
    type: 'empty',
    description: 'Spatial transform node used as a parent group or pivot anchor.',
    properties: {},
    previewColor: '#8b5cf6',
    previewGradient: 'radial-gradient(circle, #a855f7 0%, #6b21a8 100%)',
    badge: 'EMPTY',
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    icon: '⊕',
  },
  {
    id: 'prim-basic-cube',
    name: 'Box',
    category: 'Basic Geometry',
    type: 'box',
    description: 'Standard 6-sided box primitive.',
    properties: { color: '#3b82f6', roughness: 0.4, metalness: 0.1 },
    previewColor: '#3b82f6',
    previewGradient: 'linear-gradient(135deg, #60a5fa 0%, #2563eb 100%)',
    badge: 'BOX',
    badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    icon: '▢',
  },
  {
    id: 'prim-basic-sphere',
    name: 'Sphere',
    category: 'Basic Geometry',
    type: 'sphere',
    description: 'Smooth UV sphere primitive.',
    properties: { color: '#ec4899', roughness: 0.3, metalness: 0.2 },
    previewColor: '#ec4899',
    previewGradient: 'radial-gradient(circle at 35% 35%, #f472b6, #db2777)',
    badge: 'SPHERE',
    badgeColor: 'bg-pink-500/20 text-pink-300 border-pink-500/30',
    icon: '●',
  },
  {
    id: 'prim-basic-cylinder',
    name: 'Cylinder',
    category: 'Basic Geometry',
    type: 'cylinder',
    description: 'Vertical cylinder primitive with flat caps.',
    properties: { color: '#10b981', roughness: 0.35, metalness: 0.15 },
    previewColor: '#10b981',
    previewGradient: 'linear-gradient(180deg, #34d399 0%, #059669 100%)',
    badge: 'CYLINDER',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    icon: '▮',
  },
  {
    id: 'prim-basic-cone',
    name: 'Cone',
    category: 'Basic Geometry',
    type: 'cone',
    description: 'Tapered circular cone primitive.',
    properties: { color: '#f59e0b', roughness: 0.35, metalness: 0.15 },
    previewColor: '#f59e0b',
    previewGradient: 'linear-gradient(135deg, #fbbf24 0%, #d97706 100%)',
    badge: 'CONE',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    icon: '▲',
  },
  {
    id: 'prim-basic-plane',
    name: 'Plane',
    category: 'Basic Geometry',
    type: 'plane',
    description: 'Flat double-sided quadrilateral plane.',
    properties: { color: '#64748b', roughness: 0.5, metalness: 0.0, doubleSided: true },
    previewColor: '#64748b',
    previewGradient: 'linear-gradient(135deg, #94a3b8 0%, #475569 100%)',
    badge: 'PLANE',
    badgeColor: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
    icon: '▭',
  },
  {
    id: 'prim-basic-torus',
    name: 'Torus',
    category: 'Basic Geometry',
    type: 'torus',
    description: 'Circular ring torus primitive.',
    properties: { color: '#8b5cf6', roughness: 0.25, metalness: 0.4 },
    previewColor: '#8b5cf6',
    previewGradient: 'radial-gradient(circle, #a78bfa 0%, #7c3aed 100%)',
    badge: 'TORUS',
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    icon: '◎',
  },
  {
    id: 'prim-basic-capsule',
    name: 'Capsule',
    category: 'Basic Geometry',
    type: 'capsule',
    description: 'Cylindrical body with hemispherical caps.',
    properties: { color: '#a855f7', roughness: 0.25, metalness: 0.3 },
    previewColor: '#a855f7',
    previewGradient: 'linear-gradient(180deg, #d8b4fe, #9333ea)',
    badge: 'CAPSULE',
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    icon: '⬭',
  },
  {
    id: 'prim-basic-icosahedron',
    name: 'Icosahedron',
    category: 'Basic Geometry',
    type: 'icosahedron',
    description: '20-sided geodesic polyhedron primitive.',
    properties: { color: '#14b8a6', roughness: 0.2, metalness: 0.5 },
    previewColor: '#14b8a6',
    previewGradient: 'radial-gradient(circle, #5eead4, #0f766e)',
    badge: 'ICO',
    badgeColor: 'bg-teal-500/20 text-teal-300 border-teal-500/30',
    icon: '◇',
  },
  {
    id: 'prim-basic-circle',
    name: 'Circle',
    category: 'Basic Geometry',
    type: 'circle',
    description: 'Flat circular disc primitive.',
    properties: { color: '#06b6d4', roughness: 0.4, metalness: 0.1, doubleSided: true, radius: 0.5, segments: 64 },
    previewColor: '#06b6d4',
    previewGradient: 'radial-gradient(circle, #67e8f9 0%, #0891b2 100%)',
    badge: 'CIRCLE',
    badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    icon: '○',
  },
  {
    id: 'prim-basic-ring',
    name: 'Ring',
    category: 'Basic Geometry',
    type: 'ring',
    description: 'Flat concentric ring washer primitive.',
    properties: { color: '#38bdf8', roughness: 0.3, metalness: 0.4, doubleSided: true },
    previewColor: '#38bdf8',
    previewGradient: 'radial-gradient(circle, #7dd3fc 0%, #0284c7 100%)',
    badge: 'RING',
    badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
    icon: '◯',
  },
];

export function createSceneObjectFromPrimitive(prim: PrimitiveTemplate): Partial<SceneObject> {
  return {
    type: prim.type as any,
    name: prim.name,
    properties: { ...prim.properties },
    scale: [1, 1, 1],
    position: [0, 0, 0],
    rotation: [0, 0, 0],
  };
}
