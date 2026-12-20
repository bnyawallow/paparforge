import type { SceneObject } from '../../types';

const HUD_CHILD_TYPES = new Set(['hudText', 'hudButton', 'hudImage', 'hudEmbed']);

export function isDescendantOf(
  objects: Record<string, SceneObject>,
  potentialChildId: string,
  potentialAncestorId: string
): boolean {
  let cursor = objects[potentialChildId]?.parentId || null;
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor)) {
    if (cursor === potentialAncestorId) return true;
    visited.add(cursor);
    cursor = objects[cursor]?.parentId || null;
  }
  return false;
}

export function validateParentingDrop(
  objects: Record<string, SceneObject>,
  draggedId: string,
  targetParentId: string | null
): { allowed: boolean; reason?: string } {
  const dragged = objects[draggedId];
  if (!dragged) return { allowed: false, reason: 'Object not found' };

  if (dragged.type === 'imageTarget') {
    return { allowed: false, reason: 'Tracking target anchors stay at scene root' };
  }

  if (targetParentId === null) {
    return { allowed: true };
  }

  if (draggedId === targetParentId) {
    return { allowed: false, reason: 'Cannot parent an object to itself' };
  }

  if (isDescendantOf(objects, targetParentId, draggedId)) {
    return { allowed: false, reason: 'Cannot nest a parent inside its own child' };
  }

  const targetParent = objects[targetParentId];
  if (!targetParent) return { allowed: false, reason: 'Target parent not found' };

  const isDraggedHudChild = HUD_CHILD_TYPES.has(dragged.type);
  const isTargetHudCanvas = targetParent.type === 'hudCanvas';

  if (isDraggedHudChild && !isTargetHudCanvas) {
    return { allowed: false, reason: '2D HUD elements belong inside a HUD Canvas' };
  }

  if (!isDraggedHudChild && isTargetHudCanvas) {
    return { allowed: false, reason: 'Only 2D HUD layers can nest inside a HUD Canvas' };
  }

  if (dragged.type === 'hudCanvas' && targetParent.type !== 'imageTarget') {
    return { allowed: false, reason: 'HUD Canvas can only attach to root or the tracking target' };
  }

  return { allowed: true };
}
