import * as T from 'three';
import { SNAP_M } from '@/lib/ride/course-follow';
import { curvatureAt, gradientAt, headingAt, POSITION_THRESHOLDS, type VirtualCourse } from '@/lib/ride/virtual-course';
import { createCyclist } from './cyclist';
import { landscape, roadPath, SECTION } from './terrain';
import { panorama } from './panorama';
import type { SceneFrame } from './scene';

export function nordicPass(canvas: HTMLCanvasElement, course: VirtualCourse) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!context) return null;
  context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
  context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const sky = panorama();
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.fog = new T.FogExp2('#b09b9e', 0.0105);
  const camera = new T.PerspectiveCamera(38, 1, 0.075, 650);
  const sun = new T.DirectionalLight('#ffdcad', 2.35);
  sun.castShadow = true;
  const shadowSize = canvas.clientWidth < 768 ? 512 : 1024;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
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
  const follow = new T.Euler(0, 0, 0, 'YXZ');
  const cameraOffset = new T.Vector3();
  const aim = new T.Vector3();
  let lastDistance: number | undefined;
  let zoom = 0;
  let swing = 0;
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
    /** `coveredBottom`: pixels hidden by a panel along the bottom. The picture moves up so the rider stays clear of it. */
    resize(width: number, height: number, dpr: number, coveredBottom = 0) {
      const lift = Math.min(coveredBottom * 0.65, height * 0.15);
      camera.setViewOffset(width, Math.max(1, height), 0, lift, width, Math.max(1, height));
      renderer.setPixelRatio(Math.min(1.5, dpr));
      renderer.setSize(width, height, false);
    },
    draw(frame: SceneFrame, dt: number, paused: boolean) {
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
      if (!paused) clock += dt;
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
      // Follow the rider immediately, easing only the camera angles and framing.
      // The two ends of the speed range match Chase and Summit.
      const reset = lastDistance === undefined || Math.abs(d - lastDistance) > SNAP_M;
      lastDistance = d;
      const targetZoom = T.MathUtils.smoothstep(s, POSITION_THRESHOLDS.dropsSpeedMps, 52 / 3.6);
      const turn = T.MathUtils.clamp(curvatureAt(d, course) * 48, -1, 1);
      if (reset || !paused) {
        zoom = reset ? targetZoom : T.MathUtils.damp(zoom, targetZoom, 1.25, dt);
        swing = reset ? turn : T.MathUtils.damp(swing, turn, 2.5, dt);
        follow.x = reset ? grade : T.MathUtils.damp(follow.x, grade, 3, dt);
        follow.y = reset ? -yaw : T.MathUtils.damp(follow.y, -yaw, 4, dt);
      }
      camera.fov = 38 + zoom * 6 + Math.max(0, 1.4 - camera.aspect) * 16;
      camera.updateProjectionMatrix();
      cameraOffset.set(-swing * (1 + zoom * 1.7), 2.03 + zoom * 2.77, 6.6 + zoom * 4.4);
      camera.position.copy(bike.position).add(cameraOffset.applyEuler(follow));
      aim.copy(bike.position);
      aim.y += 1.48 + zoom * 0.87;
      camera.lookAt(aim);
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
