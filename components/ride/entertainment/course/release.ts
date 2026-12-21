import * as T from 'three';

/** Frees everything drawn below `root` and takes it out of the scene. */
export function release(root: T.Object3D) {
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        m.map?.dispose();
        m.dispose();
      }
    }
  });
  root.removeFromParent();
}
