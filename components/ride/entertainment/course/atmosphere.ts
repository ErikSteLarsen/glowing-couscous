import * as T from 'three';
import { lapDistance, type VirtualCourse } from '@/lib/ride/virtual-course';
import type { CourseLook } from './looks';
import type { Mood } from './mood';
import { panorama } from './panorama';
import type { water } from './water';

/** Half the distance over which one area's sky and light fade into the next. */
const FADE = 60;

/** Sky, fog and light. A map whose areas have their own moods fades between them along the road. */
export function atmosphere(course: VirtualCourse, { mood: usual, map: { areas } }: CourseLook, lake: ReturnType<typeof water>) {
  const group = new T.Group();
  // On a real map the painted sun stands where the light comes from, in the west-north-west.
  if (course.road) group.rotation.y = 0.95;
  const fog = new T.FogExp2(usual.fog);
  const sun = new T.DirectionalLight();
  const fill = new T.HemisphereLight();
  const skies = new Map<Mood, ReturnType<typeof panorama>>();
  const tone = new T.Color();

  function sky(mood: Mood) {
    let mesh = skies.get(mood);
    if (!mesh) {
      mesh = panorama(mood);
      skies.set(mood, mesh);
      group.add(mesh);
    }
    return mesh;
  }

  /** The mood at a distance, the one it is fading into, and how much of that shows. */
  function moodsAt(d: number) {
    if (!areas.length) return { from: usual, to: usual, mix: 0 };
    const metre = lapDistance(d, course);
    let i = areas.length - 1;
    while (i > 0 && areas[i].from > metre) i--;
    const mood = (n: number) => areas[(n + areas.length) % areas.length].mood ?? usual;
    const since = metre - areas[i].from;
    const until = (areas[i + 1]?.from ?? course.lengthM) - metre;
    if (since < FADE) return { from: mood(i - 1), to: mood(i), mix: T.MathUtils.smoothstep(since, -FADE, FADE) };
    return { from: mood(i), to: mood(i + 1), mix: T.MathUtils.smoothstep(-until, -FADE, FADE) };
  }

  return {
    group,
    fog,
    sun,
    fill,
    update(d: number) {
      const { from, to, mix } = moodsAt(d);
      const blend = (into: T.Color, pick: (mood: Mood) => string) => into.set(pick(from)).lerp(tone.set(pick(to)), mix);
      const number = (pick: (mood: Mood) => number) => T.MathUtils.lerp(pick(from), pick(to), mix);
      blend(fog.color, (m) => m.fog);
      fog.density = number((m) => m.density ?? 0.0078);
      blend(sun.color, (m) => m.light.sun);
      sun.intensity = number((m) => m.light.strength);
      blend(fill.color, (m) => m.light.above);
      blend(fill.groundColor, (m) => m.light.below);
      fill.intensity = number((m) => m.light.fill);
      lake.tint(from, to, mix);
      // Paint the next sky well before it shows, and drop the ones behind.
      const wanted = new Set([from, to, moodsAt(d + 250).to]);
      for (const [mood, mesh] of skies)
        if (!wanted.has(mood)) {
          mesh.material.map?.dispose();
          mesh.material.dispose();
          mesh.geometry.dispose();
          mesh.removeFromParent();
          skies.delete(mood);
        }
      for (const mood of wanted) sky(mood).visible = false;
      const back = sky(from), front = sky(to);
      back.visible = true;
      back.material.opacity = 1;
      back.renderOrder = -2;
      if (mix > 0 && front !== back) {
        front.visible = true;
        front.material.opacity = mix;
        front.renderOrder = -1;
      }
    },
  };
}
