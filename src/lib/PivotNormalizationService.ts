import * as THREE from 'three';

/**
 * Global Pivot Normalization Service
 * 
 * Forces 3D objects (such as newly instantiated primitives and imported FBX/GLTF models)
 * to set their local anchor/pivot point to their exact geometric center (0,0,0 relative to parent),
 * regardless of the original geometry offsets or imported coordinate systems.
 */
export class PivotNormalizationService {
  /**
   * Normalizes the pivot of any Three.js Object3D by calculating its bounding box
   * and translating its child components so that the collective geometric center
   * is positioned exactly at the local origin (0, 0, 0).
   */
  static computeBoxWithoutSceneObjects(object: THREE.Object3D, box: THREE.Box3): void {
    if (object.userData?.isSceneObject) return;

    if ((object as THREE.Mesh).isMesh) {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) {
        if (!mesh.geometry.boundingBox) {
          mesh.geometry.computeBoundingBox();
        }
        const localBox = mesh.geometry.boundingBox.clone();
        localBox.applyMatrix4(mesh.matrixWorld);
        box.union(localBox);
      }
    }

    for (let i = 0; i < object.children.length; i++) {
      this.computeBoxWithoutSceneObjects(object.children[i], box);
    }
  }

  static normalizePivot(object: THREE.Object3D, isOriginallyZUp: boolean = false): void {
    if (!object || object.userData?.__pivotNormalized) return;

    // For originally Z-up assets, retain native authored pivot without translating child transforms
    if (isOriginallyZUp) {
      object.userData.__pivotNormalized = true;
      return;
    }

    // 1. Force world matrix update so we get accurate bounding box calculations
    object.updateMatrixWorld(true);

    // 2. Compute the bounding box of the object hierarchy, ignoring child scene objects
    const bbox = new THREE.Box3();
    this.computeBoxWithoutSceneObjects(object, bbox);
    if (bbox.isEmpty()) {
      return;
    }

    // 3. Find the bottom center of the bounding box
    // In AR / 3D space, bottom center is centered in X and Y, and at minimum Z
    const bottomCenter = new THREE.Vector3(
      (bbox.min.x + bbox.max.x) / 2,
      (bbox.min.y + bbox.max.y) / 2,
      bbox.min.z
    );

    // 4. Convert the bottom center from world coordinates to the local coordinate system of the object itself
    object.worldToLocal(bottomCenter);

    // If the bottom center is already extremely close to (0,0,0), it's already normalized
    if (bottomCenter.lengthSq() < 1e-6) {
      object.userData.__pivotNormalized = true;
      return;
    }

    // 5. Shift all direct children of the object in the opposite direction (-bottomCenter), ignoring child scene objects
    // This shifts the geometry visually so its bottom center sits at (0, 0, 0)
    object.children.forEach((child) => {
      if (child.userData?.isSceneObject) return;
      child.position.sub(bottomCenter);
    });

    // 6. If the object itself is a Mesh with an active geometry, normalize its geometry to bottom center too
    if ((object as THREE.Mesh).isMesh) {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) {
        mesh.geometry.computeBoundingBox();
        const gBox = mesh.geometry.boundingBox;
        if (gBox) {
          const gBottomCenter = new THREE.Vector3(
            (gBox.min.x + gBox.max.x) / 2,
            (gBox.min.y + gBox.max.y) / 2,
            gBox.min.z
          );
          mesh.geometry.translate(-gBottomCenter.x, -gBottomCenter.y, -gBottomCenter.z);
          mesh.geometry.computeBoundingBox();
        }
      }
    }

    object.userData.__pivotNormalized = true;

    // 7. Force matrix and world matrix updates to apply translations cleanly
    object.updateMatrix();
    object.updateMatrixWorld(true);
  }

  /**
   * Reconciles any glTF model's root object to normalize its orientation to Z-up immediately upon instantiation.
   * Standard glTF coordinate system is Y-up (+Y is up, +Z is forward/out).
   * ARForge conventions mandate that all 3D assets are instantiated Z-up (+Z is up, XY is the target surface).
   * 
   * When an asset is originally authored in Z-up orientation (isOriginallyZUp = true):
   * It is instantiated as-is with rotation (0,0,0) and NO transform changes to prevent distortion.
   * 
   * When billboard is active (billboard=true or lookAtCamera=true):
   * Billboard objects face the camera using Three.js lookAt with up=(0,0,1).
   */
  static reconcileGLTFZUpOrientation(object: THREE.Object3D, isBillboard: boolean = false, isOriginallyZUp: boolean = false): void {
    if (!object) return;

    if (isOriginallyZUp) {
      // Originally Z-up assets are instantiated directly with 0 rotation and no transform modifications
      object.rotation.set(0, 0, 0);
      object.userData.__zUpOrientation = 'originally-z-up';
      object.updateMatrix();
      object.updateMatrixWorld(true);
      return;
    }

    const targetMode = isBillboard ? 'billboard' : 'z-up';
    if (object.userData?.__zUpOrientation === targetMode) return;

    // Reset rotation before applying normalization
    object.rotation.set(0, 0, 0);

    if (isBillboard) {
      // In Three.js, lookAt(camera) with up=(0,0,1) maps local +Y to camera up and -Z to camera direction.
      // For a standard GLTF model (head at +Y, front at +Z):
      // Rotating 180 deg around Y aligns the model's front (+Z) with the camera direction (-Z), keeping head upright.
      object.rotation.set(0, Math.PI, 0);
    } else {
      // Standard AR scene: target surface is XY plane, +Z is vertical up from surface.
      // Rotating +90 deg around X maps model's +Y (up) directly to scene +Z (up), and +Z to -Y.
      object.rotation.set(Math.PI / 2, 0, 0);
    }

    object.userData.__zUpOrientation = targetMode;
    object.updateMatrix();
    object.updateMatrixWorld(true);
  }
}

export type ModelOrientationMode = 'auto' | 'y-up' | 'z-up' | 'x-neg-90' | 'flip-y';

export const MODEL_ORIENTATION_OPTIONS: Array<{
  value: ModelOrientationMode;
  label: string;
  hint: string;
}> = [
  { value: 'auto', label: 'Auto Upright (Z-Up)', hint: 'Uses asset metadata; defaults glTF Y-up to scene +Z up' },
  { value: 'y-up', label: 'Y-Up → Z-Up (+90° X)', hint: 'Standard glTF 2.0 vertical alignment' },
  { value: 'z-up', label: 'Native Z-Up (0°)', hint: 'For models already exported with +Z vertical' },
  { value: 'x-neg-90', label: 'Invert Up (-90° X)', hint: 'For inverted or rotated exports' },
  { value: 'flip-y', label: 'Turn Front 180°', hint: 'Standard Y-up rotated to face opposite side' },
];

/**
 * Resolves the Euler rotation (in radians) for the outer, un-animated orientation wrapper group
 * that aligns a loaded GLTF scene upright to the editor's Z-up coordinate system (+Z vertical).
 */
export function resolveModelOrientationEuler(
  mode?: string,
  isBillboard: boolean = false,
  isOriginallyZUp: boolean = false
): [number, number, number] {
  if (isBillboard) {
    return [0, Math.PI, 0];
  }

  switch (mode) {
    case 'z-up':
      return [0, 0, 0];
    case 'y-up':
      return [Math.PI / 2, 0, 0];
    case 'x-neg-90':
      return [-Math.PI / 2, 0, 0];
    case 'flip-y':
      return [Math.PI / 2, 0, Math.PI];
    case 'auto':
    default:
      return isOriginallyZUp ? [0, 0, 0] : [Math.PI / 2, 0, 0];
  }
}

/**
 * Standalone reconciliation function for the editor's model loader.
 * Ensures any glTF model's root object is normalized to Z-up orientation immediately upon instantiation.
 */
export function reconcileModelLoaderZUp(rootObject: THREE.Object3D, isBillboard: boolean = false, isOriginallyZUp: boolean = false): void {
  PivotNormalizationService.reconcileGLTFZUpOrientation(rootObject, isBillboard, isOriginallyZUp);
}
