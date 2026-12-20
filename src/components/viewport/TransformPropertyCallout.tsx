import * as THREE from 'three';

/**
 * Live transform axis/delta feedback is rendered directly inside the compact
 * bottom EditorStatusBar so floating pills never overlap the viewport or mobile UI.
 */
export function TransformHUDCallout() {
  return null;
}

export function TransformGizmoCallout3D(_props: { target: THREE.Object3D | null }) {
  return null;
}

export function MobileTransformHUD() {
  return null;
}
