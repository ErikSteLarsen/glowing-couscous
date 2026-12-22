import * as T from 'three';
import { createCyclist } from '@/components/ride/entertainment/course/cyclist';
import { release } from '@/components/ride/entertainment/course/release';
import type { RiderLook } from '@/lib/ride/rider-look';

// Height, fore/aft center and vertical field of view in the course rider’s meter scale.
const framing = {
  body: [0.77, 0, 1.82], hair: [1.37, -0.16, 0.86], helmet: [1.46, -0.36, 0.64], jersey: [1.21, -0.07, 1.08], sleeveStripe: [1.21, -0.2, 0.72],
  shorts: [0.89, 0.13, 0.92], socks: [0.39, 0.08, 0.76], shoes: [0.29, 0.05, 0.72],
  frame: [0.58, 0, 1.26], frontWheel: [0.36, -0.5, 0.91], rearWheel: [0.36, 0.5, 0.91],
  rims: [0.36, 0.5, 0.91], wheelLettering: [0.36, 0.5, 0.91],
};

export function createStudio(canvas: HTMLCanvasElement, fallback: () => void) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!context) return;
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  const sun = new T.DirectionalLight(0xfff4e4, 2.5);
  sun.position.set(3, 5, -4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 2, bottom: -1, near: 1, far: 15 });
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.002;
  sun.shadow.bias = -0.00025;
  const rim = new T.DirectionalLight(0xdceaff, 1.9);
  rim.position.set(-2, 2, 4);
  // Bake the falloff into the floor so the studio light doesn't wash out the kit.
  const ground = new T.PlaneGeometry(40, 40, 96, 96);
  const points = ground.getAttribute('position');
  const colors = new T.BufferAttribute(new Float32Array(points.count * 3), 3);
  for (let i = 0; i < points.count; i++) {
    const distance = Math.hypot(points.getX(i), points.getY(i));
    const level = 0.38 + 0.62 * Math.exp(-distance * distance / 18);
    colors.setXYZ(i, level, level, level);
  }
  ground.setAttribute('color', colors);
  const floor = new T.Mesh(ground, new T.MeshStandardMaterial({ roughness: 1, vertexColors: true }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor, sun, rim, new T.HemisphereLight(0xeef6ff, 0xc4bfbc, 1.65));

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let model: T.Group | undefined;
  let current: RiderLook | undefined;
  let focus: keyof RiderLook = 'body';
  const view = new T.Vector3(...framing.body);
  const startAngle = -0.48;
  const behind = 1.1;
  let angle = startAngle;
  let targetAngle = startAngle;
  let visible = false;
  let frame = 0;
  let previous = 0;

  function request() {
    if (visible && !document.hidden && !frame && model) frame = requestAnimationFrame(draw);
  }

  // Render only while the camera is moving or something changed.
  function draw(now: number) {
    frame = 0;
    if (!visible || document.hidden) return;
    const part = focus === 'wheelLettering' && current?.rearWheel === 'standard' ? 'frontWheel' : focus;
    const target = new T.Vector3(...framing[part]);
    const elapsed = Math.min(50, now - previous);
    previous = now;
    const settled = view.distanceTo(target) < 0.002 && Math.abs(targetAngle - angle) < 0.002;
    if (reduced.matches || settled) {
      view.copy(target);
      angle = targetAngle;
    } else {
      const ease = 1 - Math.exp(-elapsed / 74);
      view.lerp(target, ease);
      angle += (targetAngle - angle) * ease;
      request();
    }
    const aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
    const height = view.z * Math.max(1, 1.1 / aspect);
    camera.top = height / 2;
    camera.bottom = -camera.top;
    camera.right = camera.top * aspect;
    camera.left = -camera.right;
    camera.position.set(Math.cos(angle) * 6, view.x + 1.17, view.y + Math.sin(angle) * 6);
    camera.lookAt(0, view.x, view.y);
    camera.updateProjectionMatrix();
    try {
      renderer.render(scene, camera);
    } catch {
      fallback();
    }
  }

  function turn(delta: number) {
    angle += delta;
    targetAngle += delta;
    request();
  }
  function start(event: PointerEvent) {
    canvas.setPointerCapture(event.pointerId);
  }
  function drag(event: PointerEvent) {
    if (canvas.hasPointerCapture(event.pointerId)) turn(event.movementX * 0.012);
  }
  function theme() {
    floor.material.color.set(document.documentElement.dataset.workspaceTheme === 'light' ? 0xc5c9d0 : 0x515966);
    request();
  }
  const themeObserver = new MutationObserver(theme);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-workspace-theme'] });
  theme();
  const resize = new ResizeObserver(() => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    request();
  });
  resize.observe(canvas);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    request();
  });
  intersection.observe(canvas);
  document.addEventListener('visibilitychange', request);
  canvas.addEventListener('pointerdown', start);
  canvas.addEventListener('pointermove', drag);

  return {
    turn,
    reset() { targetAngle = startAngle; request(); },
    update(look: RiderLook, part: keyof RiderLook) {
      if (current !== look) {
        if (model) release(model);
        model = createCyclist(look).group;
        scene.add(model);
        current = look;
      }
      // Hair shows from behind, everything else from the front.
      if (part !== focus && (part === 'hair' || focus === 'hair')) targetAngle = part === 'hair' ? behind : startAngle;
      focus = part;
      request();
    },
    dispose() {
      cancelAnimationFrame(frame);
      intersection.disconnect();
      resize.disconnect();
      themeObserver.disconnect();
      document.removeEventListener('visibilitychange', request);
      canvas.removeEventListener('pointerdown', start);
      canvas.removeEventListener('pointermove', drag);
      release(scene);
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}
