import * as T from 'three';
import { curvatureAt, gradientAt, headingAt, type VirtualCourse } from '@/lib/ride/virtual-course';
import { createCyclist } from './cyclist';
import { landscape, roadPath, SECTION } from './terrain';
import { panorama } from './panorama';
import type { SceneFrame } from './scene';

export const cameras = ['Chase', 'Summit', 'Road'] as const;
export function nordicPass(canvas: HTMLCanvasElement, course: VirtualCourse) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!context) return null;
  context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
  context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.fog = new T.FogExp2('#b09b9e', 0.0105);
  const camera = new T.PerspectiveCamera(38, 1, 0.075, 650);
  const sky = panorama();
  const sun = new T.DirectionalLight('#ffdcad', 2.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 125 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.025;
  scene.add(sun.target);
  const bike = new T.Group();
  const cyclist = createCyclist();
  bike.add(cyclist.group);
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 24),
    new T.MeshBasicMaterial({ color: '#131429', opacity: 0.52, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(0.18, 1.05, 1);
  shadow.position.set(0.09, 0.014, 0);
  bike.add(shadow);
  scene.add(sky, sun, new T.HemisphereLight('#fff6ed', '#bfa2ab', 1.65), bike);
  const at = roadPath(course);
  const sections = new Map<number, T.Group>();
  const flies = new T.TextureLoader().load('/nordic-motes.png');
  flies.colorSpace = T.SRGBColorSpace;
  flies.minFilter = flies.magFilter = T.NearestFilter;
  flies.repeat.set(1 / 7, 0.8 / 11);
  let clock = 0;
  function release(root: T.Object3D) {
    root.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Sprite) {
        if (o instanceof T.Mesh) o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m.map && m.map !== flies) m.map.dispose();
          m.dispose();
        }
      }
    });
    root.removeFromParent();
  }
  return {
    resize(width: number, height: number, dpr: number) {
      camera.aspect = width / Math.max(1, height);
      renderer.setPixelRatio(Math.min(1.5, dpr));
      renderer.setSize(width, height, false);
    },
    draw(frame: SceneFrame, dt: number, paused: boolean, variant: number) {
      const { distanceM: d, speedMps: s } = frame;
      const base = Math.floor(d / SECTION) * SECTION;
      for (const [key, section] of sections)
        if (key < base - SECTION || key > base + SECTION * 3) {
          release(section);
          sections.delete(key);
        }
      for (let key = base - SECTION; key <= base + SECTION * 3; key += SECTION)
        if (!sections.has(key)) {
          const terrain = landscape(key, course, at, flies);
          sections.set(key, terrain);
          scene.add(terrain);
        }
      if (!frame.reducedMotion && !paused) clock += dt;
      const index = Math.floor(clock * 6) % 72;
      flies.offset.set((index % 7) / 7, 1 - (Math.floor(index / 7) + 0.8) / 11);
      const grade = Math.atan(gradientAt(d, course));
      const yaw = headingAt(d, course);
      bike.position.copy(at(d, 1.22, 0.012));
      sun.target.position.copy(at(d + 17));
      sun.position.copy(sun.target.position).add(new T.Vector3(-46, 32, -24));
      bike.rotation.set(grade, -yaw, 0, 'YXZ');
      cyclist.group.rotation.z = -Math.atan((s * s * curvatureAt(d, course)) / 9.81);
      cyclist.update(frame.position, frame.cadenceRpm, d, dt, paused);
      const high = variant === 1,
        road = variant === 2;
      bike.visible = !road;
      const back = high ? 11 : 6.6;
      // Swing to the outside of bends so the rider never hides the exit.
      const offset = high ? -2.7 : -48 * curvatureAt(d, course);
      camera.fov = (high ? 44 : 38) + Math.max(0, 1.4 - camera.aspect) * 16;
      camera.updateProjectionMatrix();
      if (road) {
        camera.position.copy(at(d, 1.22, 1.54));
        camera.lookAt(at(d + 13, 1.22, 0.54));
      } else {
        camera.position.copy(bike.position).add(new T.Vector3(offset, high ? 4.8 : 2.03, back).applyQuaternion(bike.quaternion));
        camera.lookAt(bike.position.clone().add(new T.Vector3(0, high ? 2.35 : 1.48, 0)));
      }
      sky.position.copy(camera.position);
      renderer.render(scene, camera);
    },
    dispose() {
      sun.shadow.dispose();
      release(scene);
      flies.dispose();
      renderer.dispose();
    },
  };
}
