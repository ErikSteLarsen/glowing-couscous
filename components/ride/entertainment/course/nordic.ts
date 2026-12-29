import type { RiderLook } from '@/lib/ride/rider-look';
import * as T from 'three';
import { courseCamera } from '@/lib/ride/course-camera';
import { riderMotion } from '@/lib/ride/rider-motion';
import { curvatureAt, gradientAt, headingAt, isRealRoute, type CourseId, type VirtualCourse } from '@/lib/ride/virtual-course';
import { createCyclist } from './cyclist';
import { realTown } from './town';
import { drift, slotSideM } from '@/lib/ride-together/formation';
import { GROUP_LANE, SOLO_LANE, peloton } from './peloton';
import { release } from './release';
import { reflector } from './roadside';
import { courseLook } from './looks';
import { countryside, finish, roadPath, SECTION, type Section } from './terrain';
import { atmosphere } from './atmosphere';
import { water } from './water';
import type { SceneFrame } from './scene';

export function nordicPass(canvas: HTMLCanvasElement, course: VirtualCourse & { id: CourseId }, look: RiderLook) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!context) return null;
  context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
  context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const scenery = courseLook(course.id);
  const lake = water(course);
  const air = atmosphere(course, scenery, lake);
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
  const cyclist = createCyclist(look);
  const marker = reflector();
  bike.add(cyclist.group);
  const verge = new T.Group();
  verge.add(marker.post);
  scene.add(verge);
  const rider = riderMotion();
  let focus = 0, opacity = 0;
  // How far the rider has moved into their place in a group, and the place across the road it has there.
  let joined = 0, file = GROUP_LANE;
  // Kept from the last resize, so names need no layout read in a frame.
  let shownWidth = 1, shownHeight = 1;
  const wander = { sideM: 0, alongM: 0 };
  const own = { place: 0, lane: SOLO_LANE, speedMps: 0 };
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
  const town = isRealRoute(course.id) && realTown({ id: course.id, course, at, lake, scene, renderer, small: canvas.clientWidth < 768 });
  const build = countryside(course, scenery.map, at, lake);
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
      shownWidth = width;
      shownHeight = height;
      camera.setViewOffset(width, Math.max(1, height), 0, lift, width, Math.max(1, height));
      renderer.setPixelRatio(Math.min(1.5, dpr));
      renderer.setSize(width, height, false);
    },
    /** The rider was moved along the road: go there at once, with nothing sliding after. */
    hop(metres: number) {
      rider.shift(metres);
      updateCamera.reset();
    },
    /** Drawing stopped for a while: rider and camera start again at the ride's place. */
    resume() {
      rider.reset();
      updateCamera.reset();
    },
    draw(frame: SceneFrame, dt: number, paused: boolean) {
      const moved = rider.advance(frame, dt, paused);
      const { stop, resting, glide, advance, speedMps: s } = moved;
      const group = frame.together;
      // In a group the rider holds their file and wanders a little, the same on every screen. Alone, or
      // getting off at the roadside, they ride the usual line.
      const grouped = !!group && group.slot >= 0 && !resting;
      if (group && group.slot >= 0) {
        drift(group.ownId, group.serverMs, wander);
        const wanted = GROUP_LANE + slotSideM(group.slot);
        file = joined < 0.01 ? wanted : file + (wanted - file) * (1 - Math.exp(-2 * dt));
      }
      joined += (Number(grouped) - joined) * (1 - Math.exp(-dt * 1.2));
      const lane = SOLO_LANE + (file + wander.sideM - SOLO_LANE) * joined;
      const d = moved.distanceM + wander.alongM * joined;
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
      bike.position.copy(at(d, lane, 0.012));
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
      own.place = d;
      // Waiting at the post, the rider stands beside the road, not in the way.
      own.lane = lane + (resting ? 1.2 : 0);
      own.speedMps = s;
      others.update(frame.others ?? [], own, group?.serverMs ?? 0, dt);
      const view = updateCamera({ distanceM: d, speedMps: s }, dt, paused, others.company);
      follow.set(view.pitch, -view.yaw, 0);
      camera.fov = 41.5 + Math.max(0, 1.4 - camera.aspect) * 16;
      camera.updateProjectionMatrix();
      cameraOffset.set(view.side, 3.65 + view.lift, view.back);
      camera.position.copy(bike.position).add(cameraOffset.applyEuler(follow));
      aim.copy(bike.position);
      aim.x += view.side * Math.cos(yaw);
      aim.z += view.side * Math.sin(yaw);
      // With company the view tips down a little, so someone behind clears the panels along the bottom.
      aim.y -= view.lift * 0.35;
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
    tags: () => others.tags(camera, shownWidth, shownHeight, cyclist.group),
    dispose() {
      others.dispose();
      if (town) town.dispose();
      sun.shadow.dispose();
      release(scene);
      renderer.dispose();
    },
  };
}
