import { bunting, house, person } from './props';
import type { Frame, Kit, Shapes } from './kit';
import { STATIONS } from './land';
import { approach, crag, hue, pine, settle, shifted, triple, world, type Place } from './lakeside-parts';

const { sin, cos, PI } = Math;

type AnimalLook = { coat: string; belly: string; legs: string; antlers?: boolean; horns?: boolean; spots?: boolean };
const DEER: AnimalLook = { coat: '#a45532', belly: '#d8a878', legs: '#4a322c' };
const GOAT: AnimalLook = { coat: '#f2e6cf', belly: '#fff5e2', legs: '#565563', horns: true };

/** Body and legs, standing along z with its chest at -z. */
function body(k: Shapes, f: Frame, s: number, look: AnimalLook) {
  k.beam(f, [0, 1.12 * s, -0.72 * s], [0, 1.08 * s, 0.72 * s], 0.63 * s, look.coat, 0.48 * s);
  k.beam(f, [0, 0.88 * s, -0.6 * s], [0, 0.9 * s, 0.6 * s], 0.42 * s, look.belly, 0.34 * s);
  k.beam(f, [0, 1.2 * s, 0.7 * s], [0, 1 * s, 0.92 * s], 0.18 * s, look.belly, 0.08 * s);
  for (const x of [-0.17, 0.17]) for (const z of [-0.55, 0.55]) {
    k.beam(f, [x * s, 0.95 * s, z * s], [x * s, 0.42 * s, (z + 0.05) * s], 0.15 * s, look.coat, 0.1 * s);
    k.beam(f, [x * s, 0.45 * s, (z + 0.05) * s], [x * s, 0, z * s], 0.1 * s, look.legs);
  }
  if (look.spots) for (let i = 0; i < 6; i++) k.box(f, (i % 2 ? 0.27 : -0.27) * s, (1.12 + (i % 3) * 0.08) * s, (-0.4 + i * 0.17) * s, 0.06 * s, 0.07 * s, 0.07 * s, '#f6dfb8');
}

/** Neck, head and horns around the shoulder at (0, 0, 0), looking along -z. */
function head(k: Shapes, f: Frame, s: number, look: AnimalLook) {
  k.beam(f, [0, -0.1 * s, 0.1 * s], [0, 0.66 * s, -0.32 * s], 0.36 * s, look.coat, 0.22 * s);
  k.box(f, 0, 0.6 * s, -0.4 * s, 0.26 * s, 0.26 * s, 0.32 * s, look.coat);
  k.beam(f, [0, 0.72 * s, -0.5 * s], [0, 0.62 * s, -0.86 * s], 0.2 * s, look.belly, 0.13 * s);
  k.box(f, 0, 0.6 * s, -0.88 * s, 0.13 * s, 0.09 * s, 0.05 * s, '#2a2226');
  for (const v of [-1, 1]) {
    k.box(f, v * 0.135 * s, 0.73 * s, -0.46 * s, 0.02 * s, 0.06 * s, 0.06 * s, '#17151c');
    k.poly(f, look.coat, [[v * 0.1 * s, 0.84 * s, -0.3 * s], [v * 0.36 * s, 0.98 * s, -0.24 * s], [v * 0.13 * s, 0.78 * s, -0.2 * s]]);
    if (look.antlers) {
      k.beam(f, [v * 0.07 * s, 0.84 * s, -0.32 * s], [v * 0.4 * s, 1.35 * s, -0.12 * s], 0.075 * s, '#f0dfba', 0.05 * s);
      k.beam(f, [v * 0.4 * s, 1.35 * s, -0.12 * s], [v * 0.34 * s, 1.75 * s, -0.38 * s], 0.055 * s, '#f0dfba', 0.02 * s);
      k.beam(f, [v * 0.24 * s, 1.1 * s, -0.22 * s], [v * 0.3 * s, 1.35 * s, -0.55 * s], 0.05 * s, '#f0dfba', 0.02 * s);
      k.beam(f, [v * 0.4 * s, 1.33 * s, -0.12 * s], [v * 0.62 * s, 1.62 * s, -0.02 * s], 0.05 * s, '#f0dfba', 0.02 * s);
    }
    if (look.horns) {
      k.beam(f, [v * 0.08 * s, 0.84 * s, -0.34 * s], [v * 0.17 * s, 1.2 * s, -0.12 * s], 0.1 * s, '#6f5b53', 0.07 * s);
      k.beam(f, [v * 0.17 * s, 1.2 * s, -0.12 * s], [v * 0.24 * s, 1.1 * s, 0.2 * s], 0.07 * s, '#6f5b53', 0.02 * s);
    }
  }
  if (look.horns) k.poly(f, look.belly, [[-0.06 * s, 0.6 * s, -0.75 * s], [0.06 * s, 0.6 * s, -0.75 * s], [0, 0.32 * s, -0.68 * s]]);
}

/** Grazing animals. The leader looks up at the rider; another nods while it eats. */
export function herd(k: Kit, o: { kind: 'deer' | 'goat'; count: number; x: number; along?: number; fawns?: number; ledges?: boolean }) {
  const { kind, count, x, along = 0, fawns = 0, ledges = kind === 'goat' } = o;
  const base = kind === 'deer' ? DEER : GOAT;
  for (let i = 0; i < count; i++) {
    const young = i >= count - fawns;
    const size = (kind === 'deer' ? 1.12 : 0.84) * (young ? 0.62 : 0.92 + k.random() * 0.2);
    const ledge = ledges ? 0.5 + k.random() * 0.9 : 0;
    const out = x + Math.sign(x) * ((i % 2) * 2.4 + k.random());
    // Turned mostly across the road, so the whole animal shows.
    const f = k.ground(along + (i - (count - 1) / 2) * 3.4, out, (i % 2 ? 1 : -1) * (1.05 + k.random() * 0.45), ledge);
    if (ledges) k.pillar(f, 0, -2.2, 0, 1.9, 2.2, [hue.stone, hue.slate, '#8d7c80'][i % 3], 1.3, 7);
    const look = { ...base, antlers: kind === 'deer' && i % 3 === 0 && !young, spots: young && kind === 'deer' };
    body(k, f, size, look);
    const shoulder = shifted(f, 0, 1.22 * size, -0.66 * size);
    if (i === 0) k.moving(shoulder, (s, p) => head(s, p, size, look), (neck, _, gap) => { neck.rotation.y = 0.8 * approach(gap); neck.rotation.x = -0.75 * (1 - approach(gap)); });
    else if (i === 1) k.moving(shoulder, (s, p) => head(s, p, size, look), (neck, t) => { neck.rotation.x = -1.35 + 0.16 * sin(t * 2.2); });
    else head(k, shoulder, size, look);
  }
}

/** Sheep in a field, some of them bobbing as they graze. */
export function sheep(k: Kit, along: number, x: number, count: number) {
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + (k.random() - 0.5) * 24, x + Math.sign(x) * k.random() * 11, k.random() * 6);
    k.ball(f, 0, 0.72, 0, 0.55, i % 5 ? '#f7ead0' : '#6b5a55', 0.44, 7, 4);
    k.ball(f, 0, 0.78, 0.35, 0.42, i % 5 ? '#fff6e2' : '#77655f', 0.36, 6, 4);
    k.box(f, 0, 0.6, -0.68, 0.24, 0.32, 0.34, '#3a3238');
    for (const u of [-0.24, 0.24]) for (const z of [-0.3, 0.32]) k.beam(f, [u, 0.5, z], [u, 0, z], 0.1, '#3a3238');
  }
}

/** One mesh of birds whose wings beat together: squashing the group flat moves only the wings. */
export function flock(k: Shapes, f: Frame, o: { count: number; span?: number; vee?: boolean; body?: string; wing?: string; tip?: string; spread?: number }) {
  const { count, span = 2, vee, body: coat = '#f6efe0', wing = '#d5d2cd', tip = '#3b3d48', spread = 3 } = o;
  for (let i = 0; i < count; i++) {
    const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
    const x = vee ? -rank * spread : cos(i * 2.4) * spread * (1 + (i % 3)), z = vee ? side * rank * spread : sin(i * 2.4) * spread * (1 + (i % 3));
    k.beam(f, [x - 0.55 * span * 0.5, 0, z], [x + 0.35 * span * 0.5, 0, z], 0.2 * span * 0.5, coat, 0.14 * span * 0.5);
    k.beam(f, [x + 0.3 * span * 0.5, 0, z], [x + 0.85 * span * 0.5, 0.02, z], 0.11 * span * 0.5, vee ? tip : coat, 0.07 * span * 0.5);
    for (const v of [-1, 1]) {
      k.poly(f, wing, [[x + 0.22 * span * 0.5, 0.02, z], [x - 0.3 * span * 0.5, 0.02, z], [x - 0.28 * span * 0.5, 0.42 * span * 0.5, z + v * 0.55 * span * 0.5], [x + 0.08 * span * 0.5, 0.42 * span * 0.5, z + v * 0.55 * span * 0.5]]);
      k.poly(f, tip, [[x - 0.28 * span * 0.5, 0.42 * span * 0.5, z + v * 0.55 * span * 0.5], [x + 0.08 * span * 0.5, 0.42 * span * 0.5, z + v * 0.55 * span * 0.5], [x - 0.4 * span * 0.5, 0.2 * span * 0.5, z + v * span * 0.5]]);
    }
  }
}

/** Gulls circling over a spot. */
export function gulls(k: Kit, f: Place, count = 6, radius = 9) {
  k.moving(f, (s, o) => flock(s, (x, y, z) => o(z, y, x + radius), { count, span: 1.7, spread: 1.8 }), (birds, t) => {
    birds.rotation.y = -t * 0.32;
    birds.scale.y = 0.35 + sin(t * 7.5);
  });
}

/** Geese crossing over the road just ahead of the rider, towards the right when `heading` is 1. */
export function geese(k: Kit, o: { count?: number; height?: number; heading?: 1 | -1; span?: number } = {}) {
  const { count = 8, height = 14, heading = 1, span = 2.3 } = o;
  const look = { count, span, vee: true, body: '#d8c7ad', wing: '#5b5961', tip: '#2f313c', spread: span * 0.85 };
  k.moving(k.road(0), (s, f) => flock(s, (x, y, z) => f(x * heading, y, z), look), (birds, t, gap) => {
    birds.position.x = heading * ((95 - gap) / 105 - 0.5) * 50;
    birds.position.y = height + 1.2 * sin(t);
    birds.scale.y = 0.3 + sin(t * 6);
  });
}

/** Tents around a fire. */
export function camp(k: Kit, o: { x: number; along?: number; tents?: readonly string[]; people?: number; fire?: boolean }) {
  const { x, along = 0, tents = [hue.gold, hue.red, hue.petrol], people = 3, fire = true } = o;
  tents.forEach((tint, i) => {
    const f = k.ground(along + (i - (tents.length - 1) / 2) * 5.4, x + Math.sign(x) * (3 + (i % 2) * 1.6), 0.5 - i * 0.35);
    k.box(f, 0, -0.5, 0, 3.8, 0.56, 4.4, '#6e5a48');
    for (const u of [-1, 1]) {
      k.quad(tint, f(u * 1.7, 0.05, -2), f(u * 1.7, 0.05, 2), f(0, 2.1, 2), f(0, 2.1, -2), u < 0 ? 1 : 0.8);
      k.quad(hue.cream, f(u * 1.72, 0.05, 1.7), f(u * 1.72, 0.05, 2.02), f(0, 2.14, 2.02), f(0, 2.14, 1.7));
      k.beam(f, [0, 2.1, u * 2], [0, 0, u * 3.4], 0.035, hue.cream);
    }
    for (const z of [-2, 2]) k.poly(f, tint, [[-1.7, 0.05, z], [1.7, 0.05, z], [0, 2.1, z]], 0.85);
    k.poly(f, hue.cream, [[-0.75, 0.05, 2.03], [0.75, 0.05, 2.03], [0, 1.75, 2.03]]);
    k.poly(f, '#3a2f3a', [[-0.6, 0.05, 2.05], [0.6, 0.05, 2.05], [0, 1.55, 2.05]]);
  });
  const hearth = k.ground(along + 0.5, x - Math.sign(x) * 1.2);
  if (fire) campfire(k, hearth);
  for (let i = 0; i < people; i++) {
    const a = 0.6 + i * 1.9;
    sitting(k, shifted(hearth, cos(a) * 2, 0, sin(a) * 2), [hue.scarlet, hue.petrol, hue.gold, hue.cream][i % 4], cos(a) > 0 ? 1 : -1);
  }
}

export function campfire(k: Kit, f: Place) {
  for (let i = 0; i < 9; i++) k.ball(f, 1.05 * cos(i * 0.7), 0.1, 1.05 * sin(i * 0.7), 0.24, i % 2 ? hue.stone : hue.slate, 0.2, 5, 3);
  for (let i = 0; i < 3; i++) k.beam(f, [0.7 * cos(i * 2.1), 0.1, 0.7 * sin(i * 2.1)], [-0.4 * cos(i * 2.1), 0.5, -0.4 * sin(i * 2.1)], 0.2, hue.bark);
  k.moving(shifted(f, 0, 0.2, 0), (s, o) => s.glow(() => {
    for (let i = 0; i < 5; i++) s.pillar(o, 0.24 * cos(i * 1.26), 0, 0.24 * sin(i * 1.26), 0.3, 0.6 + (i % 3) * 0.32, i % 2 ? '#ff8a32' : hue.gold, 0, 5);
    s.pillar(o, 0, 0, 0, 0.22, 1.3, '#fff0a8', 0, 5);
  }), (flame, t) => { flame.scale.y = 0.9 + 0.16 * sin(9 * t) + 0.09 * sin(16 * t); });
}

/** Someone sitting on a log, facing -x when `facing` is 1. */
export function sitting(k: Shapes, f: Frame, top: string, facing = 1) {
  k.beam(f, [0.1, 0.3, -0.8], [0.1, 0.3, 0.8], 0.42, hue.bark);
  for (const z of [-0.12, 0.12]) {
    k.beam(f, [0.1, 0.62, z], [-0.42 * facing, 0.62, z], 0.16, '#2c3448');
    k.beam(f, [-0.42 * facing, 0.62, z], [-0.5 * facing, 0, z], 0.14, '#2c3448');
  }
  k.box(f, 0.1, 0.55, 0, 0.28, 0.62, 0.42, top);
  for (const z of [-0.24, 0.24]) k.beam(f, [0.1, 1.05, z], [-0.35 * facing, 0.85, z * 0.6], 0.11, top);
  k.ball(f, 0.08, 1.33, 0, 0.15, '#e0a37e', 0.17, 6, 4);
  k.ball(f, 0.12, 1.42, 0, 0.16, hue.bark, 0.12, 6, 3);
}

/** Stones stacked beside the path, with a marker pole. */
export function cairn(k: Shapes, f: Frame, s = 1) {
  const tints = [hue.stone, hue.slate, '#ad9182', '#8d7c80', '#b9a497'], radii = [1.3, 1.05, 0.8, 0.55, 0.32];
  let y = -0.3;
  radii.forEach((r, i) => {
    k.pillar(f, 0.12 * sin(i * 2.3) * s, y * s, 0.12 * cos(i * 2.3) * s, r * s, 0.56 * s, tints[i], r * 0.86 * s, 6);
    y += 0.55;
  });
  for (let i = 0; i < 6; i++) k.box(f, 0.7 * s, (i * 0.6 - 0.2) * s, -1.1 * s, 0.13, 0.6 * s, 0.13, i % 2 ? hue.cream : hue.red);
  k.poly(f, hue.scarlet, [[0.75 * s, 3.2 * s, -1.1 * s], [2 * s, 3.35 * s, -1 * s], [1.7 * s, 3 * s, -1.1 * s], [0.75 * s, 2.85 * s, -1.1 * s]]);
}

/** A pile of logs beside the road, the cut ends facing the rider. */
export function logStack(k: Shapes, f: Frame, o: { x?: number; z?: number; length?: number; tiers?: number } = {}) {
  const { x = 0, z = 0, length = 6, tiers = 3 } = o;
  for (let tier = 0; tier < tiers; tier++) for (let i = 0; i < tiers + 3 - tier; i++) {
    const cx = x + (i - (tiers + 2 - tier) / 2) * 0.64, cy = 0.31 + tier * 0.55;
    const lying: Frame = (u, up, v) => f(cx + u, cy + v, z + up - length / 2);
    k.pillar(lying, 0, 0, 0, 0.31, length, i % 2 ? hue.bark : '#5d4238', 0.31, 7, false);
    k.pillar(lying, 0, length, 0, 0.31, 0.02, '#dd9855', 0.31, 7);
    k.pillar(lying, 0, length + 0.02, 0, 0.13, 0.02, '#a8623a', 0.13, 6);
  }
  for (const u of [-1, 1]) k.beam(f, [x + u * (tiers + 3) * 0.33, -0.2, z + length * 0.3], [x + u * (tiers + 3) * 0.33, 1.1, z + length * 0.3], 0.16, hue.wood);
}

/** Water falling over a cliff lip and into a pool. Its strips follow the land, and streaks run down it. */
export function waterfall(k: Kit, o: { side: number; width: number; top?: number; height?: number; streaks?: number }) {
  const { side, width, top = 27, streaks = 2 } = o;
  const strips = Math.max(4, Math.round(width / 1.8)), water = ['#a5d6d1', '#cdeae2', '#86c3c6', '#bfe3db', '#98cfcd'];
  const heightAt = (along: number, x: number) => k.ground(along, side * x);
  const [lipX, midX, footX] = [top - 6, 15, 14];
  const point = (along: number, step: number) => {
    const wobble = 0.35 * sin(along * 2.3 + step);
    if (step === 0) return heightAt(along, top + 1)(0, 0.25, 0);
    const lip = heightAt(along, lipX + 0.6)(-0.9 + wobble, 0.3, 0);
    if (step === 1) return lip;
    const foot = heightAt(along, footX)(wobble, -0.3, 0), share = [0, 0, 0.33, 0.68, 1][step];
    const middle = foot.clone().lerp(lip, 1 - share);
    // The water drops steeply at first and leans out towards the road at the foot.
    middle.lerp(heightAt(along, midX)(1.6 + wobble, middle.y - heightAt(along, midX).base.y, 0), step === 4 ? 0 : 0.55);
    return middle;
  };
  for (let i = 0; i < strips; i++) {
    const a = -width / 2 + (i * width) / strips, b = a + width / strips;
    for (let step = 0; step < 4; step++) k.quad(water[(i * 2 + step) % 5], point(a, step), point(b, step), point(b, step + 1), point(a, step + 1), 1);
  }
  const pool = heightAt(0, 12.6);
  for (let i = 0; i < 14; i++) {
    const [a, b] = [i, i + 1].map((n) => (n * PI) / 7);
    const edge = (angle: number, r: number) => { const d = sin(angle) * width * 0.62 * r; return heightAt(d, 12.8 + cos(angle) * 2.4 * r)(0, 0.12, 0); };
    k.face('#3f8f97', 1, pool(0, 0.2, 0), edge(a, 1), edge(b, 1));
    k.quad('#bfe5dc', edge(a, 1), edge(b, 1), edge(b, 1.12), edge(a, 1.12));
  }
  for (let i = 0; i < width * 1.1; i++) {
    const d = -width / 2 + i / 1.1 + k.random() * 0.6, r = 0.5 + k.random() * 0.8;
    k.ball(heightAt(d, footX - 0.4 + k.random()), 0, 0.15, 0, r, i % 2 ? '#e2f4df' : '#fff9ef', r * 0.55, 7, 4);
  }
  // Streaks slide down the face and start again behind the lip.
  const upper = point(0, 1), lower = point(0, 3), drop = lower.clone().sub(upper);
  const f = heightAt(0, lipX);
  for (let g = 0; g < streaks; g++)
    k.moving(f, (s, p) => {
      for (let i = 0; i < strips; i++) {
        const z = -(-width / 2 + ((i + 0.5) * width) / strips), y = -((i * 7 + g * 3) % 5) * 0.12 * Math.abs(drop.y);
        s.poly(p, '#fffdf3', [[-1.5, y + 0.2, z - 0.1], [-1.5, y + 0.2, z + 0.12], [-2.6, y - 2.4, z + 0.04]]);
      }
    }, (streak, t) => {
      const share = (t * 0.42 + g / streaks) % 1;
      streak.position.set(-share * 3.1, -share * Math.abs(drop.y) * 0.55, 0);
      streak.scale.y = 0.4 + 0.6 * sin(share * PI);
    });
}

/** Rough rock walls along one side of a gorge. */
export function crags(k: Kit, o: { side: number; from: number; to: number; x: number; low?: number; high?: number; gold?: boolean }) {
  const { side, from, to, x, low = 7, high = 15 } = o;
  for (let d = from; d < to; d += 5 + k.random() * 4) {
    const w = 3.5 + k.random() * 3;
    const out = x + w * 0.6 + k.random() * 3, f = k.ground(d, side * out, k.random() * 6);
    // On a steep wall the side towards the road has to reach much further down.
    const root = Math.max(4, 1 - settle(k, f, d, side * (x - 4)));
    crag(k, f, 0, 0, w, low + k.random() * (high - low), [[hue.slate, hue.stone, '#886e74'], ['#5b5360', '#8a747a', '#a08a88'], [hue.stone, '#8f7a78', '#a99391']][Math.floor(k.random() * 3)], root);
  }
}

/** Snow lying in thin tongues on the slope. */
export function snowfields(k: Kit, o: { side: number; from: number; to: number; near: number; far: number; count: number }) {
  const { side, from, to, near, far, count } = o;
  for (let i = 0; i < count; i++) {
    const middle = from + ((i + k.random()) / count) * (to - from), length = 7 + k.random() * 12, out = near + k.random() * (far - near), wide = 2.5 + k.random() * 4;
    const steps = Math.max(3, Math.round(length / 2.8));
    const d = (n: number) => middle + (n / steps - 0.5) * length;
    const reach = (n: number, v: number) => Math.max(5.2, out + v * wide * sin((PI * n) / steps) * (0.8 + 0.2 * sin(n * 2.1 + i)));
    for (let n = 0; n < steps; n++) for (const [from, to, tint] of [[-1, 0.1, hue.snow], [0.1, 1, '#d6e2e7']] as const) {
      // Cut where the slope bends, so the snow lies on it instead of spanning it.
      for (let s = 1; s < STATIONS.length; s++) {
        const at = (m: number, x: number) => Math.min(reach(m, to), Math.max(reach(m, from), x));
        const [a, b, c, e] = [at(n, STATIONS[s - 1]), at(n + 1, STATIONS[s - 1]), at(n + 1, STATIONS[s]), at(n, STATIONS[s])];
        if (e - a < 0.01 && c - b < 0.01) continue;
        const p = (m: number, x: number) => k.ground(d(m), side * x)(0, 0.14, 0);
        k.quad(tint, p(n, a), p(n + 1, b), p(n + 1, c), p(n, e));
      }
    }
  }
}

/** A tree lying on the ground, with toadstools. */
export function fallenBirch(k: Shapes, f: Frame) {
  k.beam(f, [-0.6, 0.5, 4.5], [0.8, 0.75, -4.5], 0.9, '#e8dfd0', 0.6);
  for (let i = 0; i < 7; i++) k.box(f, -0.55 + i * 0.2, 0.55 + i * 0.03, 3.8 - i * 1.25, 0.96, 0.42, 0.14, '#4a3f42');
  k.beam(f, [0.3, 0.7, -1.5], [2.2, 2, -2.6], 0.3, '#e8dfd0', 0.1);
  k.box(f, -0.6, 0.12, 4.55, 0.8, 0.8, 0.06, '#b9633a');
  for (let i = 0; i < 8; i++) {
    const x = -1.4 - (i % 3) * 0.5, z = 3.4 - i * 0.85, r = 0.22 + (i % 4) * 0.12;
    k.pillar(f, x, -0.1, z, r * 0.35, r * 1.7, hue.cream, r * 0.28, 6);
    k.pillar(f, x, r * 1.4, z, r, r * 0.75, hue.scarlet, r * 0.2, 8);
    for (let j = 0; j < 3; j++) k.box(f, x + r * 0.5 * cos(j * 2.1), r * 1.72, z + r * 0.5 * sin(j * 2.1), r * 0.2, r * 0.16, r * 0.2, hue.cream);
  }
}

/** A lookout on stilts among the trees. */
export function hide(k: Shapes, f: Frame) {
  for (const x of [-1.6, 1.6]) for (const z of [-1.6, 1.6]) k.beam(f, [x * 1.2, -1, z * 1.2], [x, 4, z], 0.26, hue.bark);
  for (const z of [-1.8, 1.8]) for (const v of [-1, 1]) k.beam(f, [v * 1.8, 0.4, z], [-v * 1.7, 3.8, z], 0.13, hue.wood);
  k.box(f, 0, 4, 0, 4.4, 0.25, 4.4, hue.plank);
  k.box(f, 0, 4.25, 0, 4, 1.1, 4, hue.wood);
  for (const x of [-1.9, 1.9]) for (const z of [-1.9, 1.9]) k.box(f, x, 5.3, z, 0.2, 0.9, 0.2, hue.bark);
  k.box(f, 0, 5.35, 0, 3.4, 0.8, 3.4, '#2f2830');
  k.box(f, 0, 6.15, 0, 4, 0.5, 4, hue.wood);
  k.roof(f, 0, 6.6, 0, 4.8, 1.8, 4.8, '#7a8a3f', hue.wood, 'z');
  for (const x of [-0.35, 0.35]) k.beam(f, [x - 0.4, 0, 3.6], [x - 0.4, 4.2, 2.2], 0.1, hue.plank);
  for (let i = 0; i < 8; i++) k.beam(f, [-0.8, 0.4 + i * 0.5, 3.47 - i * 0.167], [0, 0.4 + i * 0.5, 3.47 - i * 0.167], 0.08, hue.plank);
}

/** A stone spring with a carved dragon spout. */
export function spring(k: Shapes, f: Frame) {
  k.box(f, 0, -0.6, 0, 2.2, 1.4, 4, hue.stone);
  k.box(f, 0, 0.8, 0, 2.5, 0.2, 4.3, hue.cream);
  k.box(f, 0, 0.95, 0, 1.7, 0.08, 3.4, '#5aa6ae');
  k.box(f, 1.5, -0.6, 0, 1, 3.6, 3, hue.slate);
  k.roof(f, 1.2, 3, 0, 2.6, 1.1, 3.6, hue.navy, hue.wood, 'z');
  k.beam(f, [1.2, 2.1, 0], [0.1, 2.5, 0], 0.5, hue.wood, 0.34);
  k.beam(f, [0.1, 2.5, 0], [-0.5, 2.35, 0], 0.32, hue.plank, 0.18);
  for (const z of [-0.12, 0.12]) k.beam(f, [0.3, 2.6, z], [0.8, 3, z * 2.4], 0.1, hue.gold, 0.02);
  for (let i = 0; i < 4; i++) {
    const at = (n: number): [number, number] => [-0.5 - n * 0.09, 2.3 - 0.085 * n * n];
    const [a, b] = [at(i), at(i + 1)];
    k.quad('#c9ebe2', f(a[0], a[1], -0.13), f(a[0], a[1], 0.13), f(b[0], b[1], 0.17), f(b[0], b[1], -0.17));
  }
}

/** Kayaks on a timber rack. */
export function kayakRack(k: Shapes, f: Frame) {
  for (const z of [-1.8, 1.8]) {
    for (const x of [-1.1, 1.1]) k.beam(f, [x, -0.4, z], [x, 2.6, z], 0.16, hue.wood);
    for (const y of [0.7, 1.9]) k.beam(f, [-1.4, y, z], [1.4, y, z], 0.14, hue.plank);
  }
  [hue.scarlet, hue.gold, hue.petrol, '#e07a34'].forEach((tint, i) => {
    const x = i % 2 ? 0.6 : -0.65, y = i < 2 ? 1.05 : 2.25;
    for (const v of [-1, 1]) k.beam(f, [x, y, 0], [x, y + 0.18, v * 2.4], 0.6, tint, 0.06);
    k.box(f, x, y + 0.27, 0, 0.4, 0.07, 1, '#25222b');
    k.beam(f, [x - 0.4, y + 0.05, 1.5], [x - 0.4, y + 0.05, -1.4], 0.07, hue.cream);
  });
}

/** A small grove or skerry with pines, for the water. */
export function skerry(k: Kit, along: number, x: number, o: { r?: number; pines?: number; hut?: string } = {}) {
  const { r = 6, pines = 4, hut } = o;
  const f = k.afloat(along, x);
  k.pillar(f, 0, -5, 0, r * 1.15, 5.7, hue.slate, r, 9);
  k.pillar(f, r * 0.1, 0.6, 0, r * 0.9, 1, '#96806f', r * 0.62, 8);
  k.pillar(f, r * 0.1, 1.45, 0, r * 0.62, 0.35, '#8a8a48', r * 0.45, 8);
  for (let i = 0; i < pines; i++) pine(k, f, r * 0.42 * cos(i * 2.2), r * 0.42 * sin(i * 2.2), 4 + k.random() * 4, { y: 1.6, tint: i % 3 ? '#1f4a48' : '#c0762f' });
  if (hut) house(k, shifted(f, 0, 1.4, 0), { w: 3.4, depth: 4, h: 2.4, wall: hut });
}

/** A dry-stone or timber wall that steps up behind the verge. */
export function terraceWalls(k: Kit, o: { side: number; from: number; to: number; x: number; h?: number }) {
  const { side, from, to, x, h = 1.3 } = o;
  for (let d = from; d < to; d += 2) {
    const a = k.ground(d, side * x)(0, 0, 0), b = k.ground(d + 2, side * x)(0, 0, 0), up = (p: typeof a, y: number) => triple(p).map((v, i) => (i === 1 ? v + y : v)) as [number, number, number];
    for (let row = 0; row < 3; row++) k.quad([hue.stone, '#99857c', '#877477', '#a5938a'][(d / 2 + row * 3 + 400) & 3], world(...up(a, (row * h) / 3 - 0.3)), world(...up(b, (row * h) / 3 - 0.3)), world(...up(b, ((row + 1) * h) / 3 - 0.3)), world(...up(a, ((row + 1) * h) / 3 - 0.3)));
    k.beam(world, up(a, h - 0.25), up(b, h - 0.25), 0.38, '#bfa996');
  }
}

/** Rows of apple trees and ladders. */
export function orchard(k: Kit, o: { along: number; x: number; rows?: number; perRow?: number; fruit?: string }) {
  const { along, x, rows = 2, perRow = 5, fruit = hue.scarlet } = o;
  for (let row = 0; row < rows; row++) for (let i = 0; i < perRow; i++) {
    const f = k.ground(along + (i - (perRow - 1) / 2) * 5.5, x + Math.sign(x) * row * 6), size = 0.85 + k.random() * 0.35;
    k.pillar(f, 0, -0.4, 0, 0.2, 1.9, hue.bark, 0.14, 5, false);
    k.ball(f, 0, 2.5 * size, 0, 1.6 * size, ['#8a9a45', '#a9a844', '#c39a3c'][(i + row) % 3], 1.25 * size, 7, 5);
    k.ball(f, -0.7, 2.1 * size, 0.6, 0.95 * size, ['#9cab50', '#7d8c3e', '#d0a946'][(i + row) % 3], 0.8 * size, 6, 4);
    for (let j = 0; j < 9; j++) { const a = j * 2.4, e = 0.4 + (j % 4) * 0.45; k.ball(f, -1.55 * size * sin(e) * Math.abs(cos(a)), (2.4 + 1.1 * cos(e)) * size, 1.55 * size * sin(e) * sin(a), 0.16, fruit, 0.16, 5, 3); }
    if (i % 3 === 1) {
      for (const z of [-0.25, 0.25]) k.beam(f, [-2, 0, z], [-0.9, 3, z], 0.08, hue.plank);
      for (let j = 0; j < 5; j++) k.beam(f, [-1.85 + j * 0.2, 0.45 + j * 0.55, -0.25], [-1.85 + j * 0.2, 0.45 + j * 0.55, 0.25], 0.07, hue.plank);
      person(k, f, -2.6, 0.8, { top: hue.scarlet, cheer: true });
    } else k.box(f, -1.9, 0, 0.6, 0.7, 0.45, 0.9, hue.plank);
  }
}

/** A maypole with ribbons down to stakes. */
export function maypole(k: Shapes, f: Frame) {
  k.beam(f, [0, -0.5, 0], [0, 7, 0], 0.22, hue.cream);
  k.ball(f, 0, 7.2, 0, 0.3, hue.gold, 0.3, 7, 4);
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4, b = a + PI / 4;
    k.beam(f, [0, 6.7, 0], [3 * cos(a), 0.2, 3 * sin(a)], 0.07, i % 2 ? hue.scarlet : hue.cream);
    k.beam(f, [0.9 * cos(a), 5.6, 0.9 * sin(a)], [0.9 * cos(b), 5.6, 0.9 * sin(b)], 0.18, i % 2 ? '#8a9a45' : hue.red);
  }
  bunting(k, f, [0, 6, 0], [-3, 2.4, 3], 0.3);
}
