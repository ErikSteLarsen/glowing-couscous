import * as T from 'three';

/**
 * Frees everything drawn below `root` and takes it out of the scene. Geometry and materials marked
 * `userData.shared` belong to whoever shares them and stay.
 */
export function release(root: T.Object3D) {
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      if (!o.geometry.userData.shared) o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.userData.shared) continue;
        m.map?.dispose();
        m.dispose();
      }
    }
  });
  root.removeFromParent();
}
