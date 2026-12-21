import * as T from 'three';
import { courseCamera } from '@/lib/ride/course-camera';
import { advanceStop, departureDistance, pushSpeed, riding } from '@/lib/ride/dismount';
import { curvatureAt, gradientAt, headingAt, type VirtualCourse } from '@/lib/ride/virtual-course';
import { createCyclist } from './cyclist';
import { realTown } from './drammen';
import { peloton } from './peloton';
import { release } from './release';
import { reflector } from './roadside';
import { courseMap } from './maps';
import { countryside, finish, roadPath, SECTION, type Section } from './terrain';
import { atmosphere } from './atmosphere';
import { water } from './water';
import type { SceneFrame } from './scene';

export function nordicPass(canvas: HTMLCanvasElement, course: VirtualCourse) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!context) return null;
  context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
  context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const map = courseMap(course);
  const lake = water(course);
  const air = atmosphere(course, map, lake);
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.fog = air.fog;
  const camera = course.road ? new T.PerspectiveCamera(38, 1, 0.2, 9000) : new T.PerspectiveCamera(38, 1, 0.075, 650);
  const { sun } = air;
  sun.castShadow = true;
  const shadowSize = canvas.clientWidth < 768 ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, { left: -56, right: 56, top: 56, bottom: -56, near: 1, far: 190 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.06;
  scene.add(sun.target);
  const bike = new T.Group();
  const cyclist = createCyclist();
  const marker = reflector();
  bike.add(cyclist.group);
  const verge = new T.Group();
  verge.add(marker.post);
  scene.add(verge);
  let stop = riding;
  let distance: number | undefined;
  let glide = 0, chase = 5;
  let focus = 0, opacity = 0;
  const close = new T.Vector3();
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 24),
    new T.MeshBasicMaterial({ color: '#131429', opacity: 0.52, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(0.18, 1.05, 1);
  shadow.position.set(0.09, 0.014, 0);
  bike.add(shadow);
  scene.add(air.group, sun, air.fill, bike);
  const at = roadPath(course);
  scene.add(lake.mesh);
  const others = peloton(scene, course, at);
  const town = course.road && realTown({ course, at, lake, scene, renderer, small: canvas.clientWidth < 768 });
  const build = countryside(course, map, at, lake);
  const sections = new Map<number, Section>();
  /** The section after the last one in view, built a little every frame. */
  let upcoming: { key: number; work: ReturnType<typeof build>; section?: Section } | undefined;
  let clock = 0;
  const follow = new T.Euler(0, 0, 0, 'YXZ');
  const cameraOffset = new T.Vector3();
  const aim = new T.Vector3();
  const updateCamera = courseCamera(course);
  function showSections(d: number) {
    const base = Math.floor(d / SECTION) * SECTION;
    for (const [key, section] of sections)
      if (key < base - SECTION || key > base + SECTION * 3) {
        release(section.group);
        sections.delete(key);
      }
    for (let key = base - SECTION; key <= base + SECTION * 3; key += SECTION)
      if (!sections.has(key)) {
        const section = upcoming?.key === key ? upcoming.section ?? finish(upcoming.work) : finish(build(key));
        sections.set(key, section);
        scene.add(section.group);
      }
    const next = base + SECTION * 4;
    if (upcoming?.key !== next) upcoming = { key: next, work: build(next) };
    if (!upcoming.section) {
      const { done, value } = upcoming.work.next();
      if (done) upcoming.section = value;
    }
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
      const previous = stop;
      stop = advanceStop(stop, frame.speedMps, frame.powerWatts, paused, dt);
      const resting = paused || stop.waiting > 0 || stop.seconds > 0;
      // The trainer can already be advancing during remount. Keep feet anchored
      // and repay the visual distance gradually once clipped in.
      distance ??= frame.distanceM;
      if (previous.returning && !stop.seconds) {
        distance += departureDistance(0);
        glide = pushSpeed;
        chase = 0;
      }
      // Roll on from the push and build up to the ride's speed, never stalling
      // between the scoot and the first strokes or leaping to full pace.
      if (resting || frame.powerWatts <= 0) glide = 0;
      if (glide) {
        const cruise = Math.max(frame.speedMps, 1.6);
        glide = Math.min(cruise, glide + 2.5 * dt);
        distance += glide * dt;
        if (glide === frame.speedMps || distance - frame.distanceM > 18) glide = 0;
      } else if (!stop.seconds) {
        const gap = frame.distanceM - distance;
        const step = frame.speedMps * dt;
        if (gap < 0 && gap > -20) distance += step * 0.8;
        else if (gap > step + 0.1) {
          // After a remount the catch-up builds gently instead of lurching.
          chase = Math.min(5, chase + 0.8 * dt);
          distance += Math.min(gap, step + Math.min(chase, gap * 0.6) * dt);
        }
        else distance = frame.distanceM;
      }
      const advance = stop.returning ? departureDistance(stop.seconds) : 0;
      const d = distance + advance, s = resting ? 0 : frame.speedMps;
      focus += (Number(resting) - focus) * (1 - Math.exp(-dt * 1.5));
      opacity += (Number(stop.waiting > 0 || stop.seconds > 3.5) - opacity) * (1 - Math.exp(-dt * 4));
      marker.fade(T.MathUtils.smoothstep(opacity, 0.08, 0.95));
      if (!town) showSections(d);
      clock += dt;
      if (town) town.update(d, clock);
      for (const { movers } of sections.values())
        for (const { object, at, update } of movers) update(object, clock, at - d);
      const grade = Math.atan(gradientAt(d, course));
      const yaw = headingAt(d, course);
      bike.position.copy(at(d, 1.22, 0.012));
      sun.target.position.copy(at(d + 26));
      sun.position.copy(sun.target.position).add(new T.Vector3(-74, 51.5, -38.6));
      bike.rotation.set(grade, -yaw, 0, 'YXZ');
      if (marker.post.visible && !advance) {
        verge.position.copy(bike.position);
        verge.quaternion.copy(bike.quaternion);
      }
      cyclist.group.rotation.z = -Math.atan((s * s * curvatureAt(d, course)) / 9.81);
      cyclist.update(frame.position, glide ? Math.min(frame.cadenceRpm, 34 + 16 * glide) : frame.cadenceRpm, d, dt, resting, stop, !frame.powerWatts && s < 1.5);
      const parked = cyclist.frame;
      shadow.position.set(parked.position.x + 0.09, 0.014, parked.position.z);
      shadow.rotation.order = 'YXZ';
      shadow.rotation.y = parked.rotation.y;
      others.update(frame.others ?? [], d, dt);
      const view = updateCamera({ distanceM: d, speedMps: s }, dt, paused);
      follow.set(view.pitch, -view.yaw, 0);
      camera.fov = 41.5 + Math.max(0, 1.4 - camera.aspect) * 16;
      camera.updateProjectionMatrix();
      cameraOffset.set(0, 3.65, view.back);
      camera.position.copy(bike.position).add(cameraOffset.applyEuler(follow));
      aim.copy(bike.position);
      const ahead = 2.5 * Math.min(1, camera.aspect);
      aim.x += ahead * Math.sin(yaw);
      aim.z -= ahead * Math.cos(yaw);
      aim.y += 2 - 0.16 * ahead;
      const zoom = T.MathUtils.smoothstep(focus, 0, 1);
      close.copy(parked.position);
      close.x -= 0.18;
      close.y = 0.91;
      close.applyQuaternion(bike.quaternion).add(bike.position);
      aim.lerp(close, zoom);
      const orbit = 0.85 + 1.24 * T.MathUtils.smoothstep(stop.seconds, 3.45, 9.8);
      const range = 4.05 / Math.min(1, Math.max(0.55, camera.aspect));
      cameraOffset.set(-range * Math.sin(orbit), 0.65, range * Math.cos(orbit)).applyQuaternion(bike.quaternion);
      camera.position.lerp(close.add(cameraOffset), zoom);
      camera.lookAt(aim);
      air.group.position.copy(camera.position);
      air.update(d);
      lake.update(camera, dt);
      renderer.render(scene, camera);
    },
    tags: () => others.tags(camera, canvas.clientWidth, canvas.clientHeight),
    dispose() {
      if (town) town.dispose();
      sun.shadow.dispose();
      release(scene);
      renderer.dispose();
    },
  };
}
