import { v4 as uuidv4 } from 'uuid';
import { PendingPlacementAsset, SceneObject, Vector3Data } from '../../types';

/**
 * Compute Z-up rotation & surface offset when placing an object onto a floor or vertical wall hit normal.
 */
export function computeSurfaceAlignedTransform(
  hitPoint: Vector3Data,
  normal: Vector3Data = [0, 0, 1],
  objType: string = 'box',
  scale: Vector3Data = [1, 1, 1]
): { position: Vector3Data; rotation: Vector3Data } {
  const [nx, ny, nz] = normal;
  const isVerticalWall = Math.abs(nz) < 0.45;

  if (isVerticalWall) {
    // Align front (-Y or +Z depending on object) outward along wall normal
    const yawDeg = (Math.atan2(nx, -ny) * 180) / Math.PI;
    const offset = 0.03;
    return {
      position: [
        Number((hitPoint[0] + nx * offset).toFixed(4)),
        Number((hitPoint[1] + ny * offset).toFixed(4)),
        Number(hitPoint[2].toFixed(4)),
      ],
      rotation: objType === 'plane' || objType === 'image' ? [90, 0, Number(yawDeg.toFixed(1))] : [0, 0, Number(yawDeg.toFixed(1))],
    };
  }

  // Horizontal floor / tabletop placement (Z-up)
  const zScale = typeof scale[2] === 'number' ? scale[2] : 1;
  let zLift = 0;
  if (['box', 'cylinder', 'cone', 'sphere', 'pyramid', 'prism', 'model'].includes(objType)) {
    zLift = objType === 'model' ? 0 : zScale / 2;
  } else if (['plane', 'circle', 'image'].includes(objType)) {
    zLift = 0.015;
  }

  return {
    position: [
      Number(hitPoint[0].toFixed(4)),
      Number(hitPoint[1].toFixed(4)),
      Number((hitPoint[2] + zLift).toFixed(4)),
    ],
    rotation: [0, 0, 0],
  };
}

/**
 * Instantiate a SceneObject from a PendingPlacementAsset at a raycasted 3D coordinate.
 */
export function buildObjectFromPendingPlacement(
  pending: PendingPlacementAsset,
  hitPoint: Vector3Data,
  normal: Vector3Data = [0, 0, 1],
  parentId: string | null = null
): SceneObject {
  const id = uuidv4();
  const payload = pending.payload || {};

  if (typeof payload.createObject === 'function') {
    const base: SceneObject = payload.createObject(id, payload.arTargetWidth ?? 1.0);
    const aligned = computeSurfaceAlignedTransform(hitPoint, normal, base.type, base.scale);
    return {
      ...base,
      parentId,
      position: aligned.position,
      rotation: aligned.rotation,
    };
  }

  const objType = (payload.type || pending.assetType || 'box') as SceneObject['type'];
  const defaultScale: Vector3Data = objType === 'model' ? [1, 1, 1] : [0.5, 0.5, 0.5];
  const scale: Vector3Data =
    objType === 'model'
      ? [1, 1, 1]
      : Array.isArray(payload.scale)
        ? (payload.scale as Vector3Data)
        : defaultScale;
  const aligned = computeSurfaceAlignedTransform(hitPoint, normal, objType, scale);

  return {
    id,
    name: pending.name || payload.name || 'Placed Asset',
    type: objType,
    position: aligned.position,
    rotation: aligned.rotation,
    scale,
    visible: true,
    children: [],
    parentId,
    properties: {
      ...(payload.properties || {}),
      ...(payload.url ? { url: payload.url, modelUrl: payload.url, gltfUrl: payload.url } : {}),
    },
  };
}
