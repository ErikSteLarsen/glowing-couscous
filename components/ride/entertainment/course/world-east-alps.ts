import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';
import { beside, cue, endWall, link, panel, pick, railing, roadWall, sash, shift, stand, type Place } from './world-east-parts';

const SNOW = '#f4f8f8', SHADE = '#cfdfe8', LOG = '#6b4535', LOG_LIGHT = '#8a5b40', SLATE = '#5c6670';
const STONE = ['#a9a69f', '#98969a', '#b5b0a6', '#8f8e92'];
const RED = '#c0392f';

/** A fir with snow lying on each tier. */
function snowFir(k: Kit, f: Frame, h: number) {
  const tiers = 4, sides = 7, phase = k.random() * 6;
  k.pillar(f, 0, -0.6, 0, 0.022 * h, 0.35 * h, '#453536', 0.016 * h, 5);
  const [dark, cover] = [pick(k, ['#23474c', '#1d3e47', '#2f5753']), 0.35 + k.random() * 0.4];
  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 1), y = h * (0.12 + 0.5 * t), top = h * (0.42 + 0.58 * t), r = h * (0.2 - 0.12 * t);
    const point = (i: number, share: number) => {
      const angle = phase + tier * 0.5 + (i * 2 * Math.PI) / sides, reach = r * share * (1 + 0.14 * Math.sin(i * 2.4 + tier));
      return f(Math.cos(angle) * reach, top - (top - y) * share, Math.sin(angle) * reach);
    };
    const tip = f(0, top, 0);
    for (let i = 0; i < sides; i++) {
      const snowline = (n: number) => cover + 0.16 * Math.sin(n * 2.1 + tier + phase);
      const [a, b] = [point(i, snowline(i)), point(i + 1, snowline(i + 1))];
      const light = 0.84 + 0.14 * Math.sin(phase + i);
      k.face(i % 3 ? SNOW : SHADE, light + 0.06, tip, a, b);
      k.quad(dark, a, b, point(i + 1, 1), point(i, 1), light);
    }
  }
}
function forest(k: Kit, o: { from: number; to: number; side: 1 | -1; count: number; near?: number; far?: number; keep?: (d: number, x: number) => boolean }) {
  const { from, to, side, count, near = 13, far = 85, keep = () => true } = o;
  for (let i = 0; i < count; i++) {
    const d = from + k.random() * (to - from), x = side * (near + (far - near) * k.random() ** 1.3), h = 6 + k.random() * 9;
    if (keep(d, x)) snowFir(k, stand(k, d, x), Math.abs(x) < 16 ? h * 0.7 : h);
  }
}
/** Rounded snow thrown up by the plough, along the shoulder. It can start or stop gradually. */
function snowbank(k: Kit, from: number, to: number, side: 1 | -1, ends?: 'start' | 'stop') {
  const ring = (d: number) => {
    let left = 1;
    if (ends === 'start') left = Math.min(1, (d - from) / 16);
    if (ends === 'stop') left = Math.min(1, (to - d) / 16);
    const swell = left * (0.75 + 0.3 * Math.sin(d * 0.37 + side) + 0.15 * Math.sin(d * 0.9)) - 0.35 * (1 - left);
    return [[3.75, -0.1], [4.25, 0.45 * swell], [5, 0.7 * swell], [6.1, 0.4 * swell], [7.4, -0.5]].map(([x, y]) => k.along(d, side * x, y));
  };
  let last = ring(from);
  for (let d = from + 2; d <= to; d += 2) {
    const next = ring(d);
    for (let i = 1; i < next.length; i++) k.quad(i === 1 ? SHADE : SNOW, last[i - 1], last[i], next[i], next[i - 1], 0.93 + 0.06 * k.random());
    last = next;
  }
}
function snowRock(k: Kit, f: Frame, size: number) {
  k.ball(f, 0, 0, 0, size, pick(k, [SLATE, '#6d737a', '#7a7578']), size * 0.8, 7, 4);
  k.ball(f, 0, size * 0.42, 0, size * 0.78, SNOW, size * 0.5, 7, 4);
}
function wayside(k: Kit, o: { rocks?: number; firs?: number; keep?: (d: number, x: number) => boolean; ends?: 'start' } = {}) {
  const { rocks = 7, firs = 34, keep, ends } = o;
  for (const side of [-1, 1] as const) {
    snowbank(k, -50, 50, side, ends);
    forest(k, { from: -50, to: 50, side, count: firs, keep });
    for (let i = 0; i < rocks; i++) {
      const d = -48 + k.random() * 96, x = side * (9 + k.random() * 13);
      if (!keep || keep(d, x)) snowRock(k, stand(k, d, x), 0.5 + k.random() * 1.1);
    }
    // Red and white snow poles mark the edge of the road.
    for (let d = -42; d < 50; d += 21) {
      const f = beside(k, d, side * 4.1);
      for (let i = 0; i < 4; i++) k.pillar(f, 0, 0.1 + i * 0.42, 0, 0.045, 0.42, i % 2 ? '#f2ede2' : RED, 0.045, 5, i === 3);
    }
  }
}
function chalet(k: Kit, f: Frame, o: { w?: number; depth?: number; storeys?: number; wood?: string; shutter?: string } = {}) {
  const { w = 11, depth = 9, storeys = 2, wood = LOG, shutter = '#3e6a55' } = o, front = roadWall(f, 0), end = endWall(f, w / 2, depth / 2), h = 2.8 * storeys;
  k.box(f, depth / 2, -3, 0, depth, 5.6, w, '#ece6da');
  k.box(f, depth / 2, 2.6, 0, depth + 0.3, h, w + 0.3, wood);
  for (let y = 3; y < 2.6 + h; y += 0.55) for (const wall of [front, end]) panel(k, wall, 0, y, wall === front ? w : depth, 0.07, '#4d3229', 0.17);
  k.roof(f, depth / 2, 2.6 + h, 0, depth + 3.4, w * 0.3, w + 2.2, '#4a3f42', wood, 'x');
  k.roof(f, depth / 2, 2.95 + h, 0, depth + 3.2, w * 0.3, w + 2, SNOW, SNOW, 'x');
  const framed = (wall: typeof front, u: number, y: number) => {
    sash(k, wall, u, y, 0.95, 1.2, k.random() < 0.45, { lit: '#ffcf83' });
    for (const side of [-1, 1]) panel(k, wall, u + side * 0.78, y - 0.05, 0.42, 1.3, shutter, 0.2);
  };
  const raised = (wall: typeof front) => (u: number, y: number, out = 0) => wall(u, y, out + 0.16);
  for (let storey = 0; storey < storeys; storey++) {
    for (const u of [-0.32, 0, 0.32]) framed(raised(front), u * w, 3.5 + storey * 2.8);
    for (const u of [-0.24, 0.24]) framed(raised(end), u * depth, 3.5 + storey * 2.8);
  }
  for (const u of [-0.3, 0.3]) sash(k, front, u * w, 0.8, 0.9, 1.1, false);
  panel(k, front, 0, 0, 1.2, 2.2, '#5b3a2e', 0.08);
  // Balcony across the front, with a carved rail and window boxes.
  k.box(f, -0.75, 2.75, 0, 1.4, 0.18, w, LOG_LIGHT);
  for (let z = -w / 2 + 0.2; z < w / 2; z += 0.42) k.box(f, -1.35, 2.9, z, 0.07, 0.8, 0.2, LOG_LIGHT);
  k.box(f, -1.35, 3.65, 0, 0.16, 0.1, w, '#4d3229');
  k.box(f, depth * 0.6, 2.6 + h + w * 0.12, w * 0.2, 0.9, 2.4, 0.9, '#b5aea4');
  k.box(f, depth * 0.6, 5 + h + w * 0.12, w * 0.2, 1.1, 0.3, 1.1, SNOW);
}
function logStack(k: Kit, f: Frame, length: number, rows = 5) {
  for (let row = 0; row < rows; row++) for (let i = 0; i < length / 0.34 - (row % 2); i++) {
    const z = -length / 2 + (i + (row % 2) / 2) * 0.34;
    k.beam(f, [-0.45, 0.17 + row * 0.29, z], [0.6, 0.17 + row * 0.29, z], 0.29, pick(k, ['#c69a66', '#b5854f', '#d3ad7c']));
  }
}
function woodStore(k: Kit, f: Frame) {
  for (const z of [-3, 0, 3]) for (const x of [0, 2.6]) k.beam(f, [x, -1, z], [x, x ? 3.8 : 3, z], 0.2, LOG);
  k.quad('#55453f', f(-0.7, 2.9, -3.7), f(-0.7, 2.9, 3.7), f(3.3, 4, 3.7), f(3.3, 4, -3.7));
  k.quad(SNOW, f(-0.8, 3.25, -3.8), f(-0.8, 3.25, 3.8), f(3.4, 4.35, 3.8), f(3.4, 4.35, -3.8));
  k.quad(SHADE, f(-0.8, 2.9, -3.8), f(-0.8, 2.9, 3.8), f(-0.8, 3.25, 3.8), f(-0.8, 3.25, -3.8));
  logStack(k, shift(f, 0.9, 0, 0), 6.2, 7);
}
/** A steel lift support and one red cabin that climbs past it. */
function cableway(k: Kit) {
  const f = stand(k, 0, -23), steel = '#6e7c86', head = 13;
  for (const u of [-1.4, 1.4]) for (const z of [-1, 1]) k.beam(f, [u, -2, z], [u * 0.35, head, z * 0.35], 0.32, steel, 0.2);
  for (const y of [3, 6.5, 9.5]) for (const u of [-1, 1]) k.beam(f, [u * (1.4 - y * 0.08), y, -1 + y * 0.05], [-u * (1.4 - y * 0.08), y + 2.4, 1 - y * 0.05], 0.12, steel);
  k.box(f, 0, head, 0, 5.4, 0.35, 0.5, steel);
  for (const u of [-2.4, 2.4]) for (const z of [-0.6, 0.6]) k.pillar(shift(f, u, head + 0.35, z), 0, 0, 0, 0.3, 0.2, '#2d3439', 0.3, 8);
  const slope = 0.24;
  for (const u of [-2.4, 2.4]) k.beam(f, [u, head + 0.6 - 60 * slope, 60], [u, head + 0.6 + 60 * slope, -60], 0.07, '#30383e');
  k.moving(f, (s, o) => {
    const y = head - 3.6;
    s.beam(o, [-2.4, head + 0.7, 0], [-2.4, y + 2.4, 0], 0.12, steel);
    s.box(o, -2.4, y, 0, 2.1, 2.4, 3, RED);
    s.box(o, -2.4, y + 1.05, 0, 2.16, 0.9, 2.6, '#29404d');
    s.box(o, -2.4, y + 1.05, 0, 1.7, 0.9, 3.06, '#29404d');
    s.box(o, -2.4, y + 2.4, 0, 2.2, 0.2, 3.1, SNOW);
  }, (object, _seconds, gap) => {
    const travel = 12 - 24 * cue(gap);
    object.position.set(0, -travel * slope, travel);
  });
}
function frozenFall(k: Kit, f: Frame) {
  const ice = ['#9fd0de', '#c4e4ea', '#7fbcd0', '#e4f4f4'];
  // A broken rock step, lower towards its ends, with snow on every ledge.
  for (let i = 0; i < 15; i++) {
    const z = -14 + i * 2, h = Math.max(1.6, 7.4 - Math.abs(z) * 0.42 + Math.sin(i * 2.3)), x = 4.6 + Math.sin(i * 1.7) * 0.8;
    k.pillar(f, x, -3, z, 3.4, h + 3, i % 2 ? SLATE : '#72777c', 2.1, 6);
    k.ball(f, x, h, z, 2.3, SNOW, 0.75, 7, 4);
    k.pillar(f, x - 2.1, -3, z + 0.7, 2.2, h * 0.5 + 3, i % 3 ? '#666c73' : '#7a7a7d', 1.3, 6);
    k.ball(f, x - 2.1, h * 0.5, z + 0.7, 1.45, SNOW, 0.5, 7, 4);
  }
  for (let step = 0; step < 3; step++) {
    const y = 7.2 - step * 2.5, x = 1.6 - step * 1.1, wide = 5.2 + step * 1.4;
    for (let i = 0; i < 11; i++) {
      const z = (i / 10 - 0.5) * wide, r = 0.34 + 0.12 * Math.sin(i * 2.3 + step), drop = 2.3 + 0.8 * Math.sin(i * 1.7 + step);
      k.pillar(f, x + 0.25 * Math.sin(i), y - drop, z, 0.06, drop, ice[(i + step) % 4], r, 6);
    }
    k.ball(f, x + 0.4, y, 0, 1.2, SNOW, 0.5, 9, 4);
    k.ball(f, x + 0.4, y, wide * 0.3, 1.1, SNOW, 0.45, 8, 4);
    k.ball(f, x + 0.4, y, -wide * 0.32, 1.1, SNOW, 0.45, 8, 4);
  }
  k.ball(f, -1.4, -0.2, 0, 4, '#bfe0e6', 0.35, 10, 4);
}

/** The bridge deck: metres along it from the road (right is positive), height above the road, and outwards from its middle. */
const VIADUCT = { radius: 115, span: 20, pier: 2.8, spring: 9.5, deck: 20.5, half: 2.1 };
function viaductPoint(f: Frame, along: number, up: number, out: number) {
  const angle = along / VIADUCT.radius, r = VIADUCT.radius - out;
  return f(r * Math.sin(angle), up, VIADUCT.radius - r * Math.cos(angle));
}
/** Six round arches of grey limestone on tall tapering piers. */
function viaduct(k: Kit) {
  const { span, pier, spring, deck, half } = VIADUCT, f = k.road(0), radius = (span - pier) / 2;
  const at = (s: number, y: number, out: number) => viaductPoint(f, s, y, out);
  const first = -2.5 * span, arches = 6;
  for (let arch = 0; arch < arches; arch++) {
    const middle = first + (arch + 0.5) * span;
    const steps = 16;
    for (let i = 0; i < steps; i++) {
      const curve = (n: number, grow = 0) => {
        const angle = Math.PI * (1 - n / steps);
        return [middle + Math.cos(angle) * (radius + grow), spring + Math.sin(angle) * (radius + grow)] as const;
      };
      const [[a, ay], [b, by]] = [curve(i), curve(i + 1)], [[c, cy], [d, dy]] = [curve(i, 0.8), curve(i + 1, 0.8)];
      for (const out of [-half, half]) {
        // Wedge-shaped stones round the opening, then level courses up to the track.
        k.quad(i % 2 ? '#c5bfb2' : '#b3ada3', at(a, ay, out * 1.02), at(b, by, out * 1.02), at(d, dy, out * 1.02), at(c, cy, out * 1.02));
        const rows = 4, e = i === 0 ? middle - span / 2 : c, g = i === steps - 1 ? middle + span / 2 : d;
        for (let row = 0; row < rows; row++) {
          const level = (y: number, n: number) => y + ((deck - y) * n) / rows;
          k.quad(STONE[(row + i + arch) % 4], at(e, level(cy, row), out), at(g, level(dy, row), out), at(g, level(dy, row + 1), out), at(e, level(cy, row + 1), out));
        }
      }
      k.quad(i % 2 ? '#7d7b80' : '#74737a', at(a, ay, -half), at(b, by, -half), at(b, by, half), at(a, ay, half), 0.95);
    }
  }
  for (let i = 0; i <= arches; i++) {
    const s = first + i * span, angle = s / VIADUCT.radius;
    const foot = at(s, 0, 0), centre = f(0, 0, 0), side = Math.sign(s);
    const ground = stand(k, -VIADUCT.radius * (1 - Math.cos(angle)), side * Math.max(8, foot.distanceTo(centre) * 0.97)).base.y - f.base.y - 2.5;
    if (ground > spring) continue;
    const courses = 14;
    for (let row = 0; row < courses; row++) {
      const level = (n: number) => ground + ((spring + 2.5 - ground) * n) / courses;
      const reach = (y: number) => 1 + Math.max(0, spring - y) * 0.022;
      const ring = (y: number) => {
        const [w, d] = [(pier / 2) * reach(y), half * reach(y)];
        return [at(s - w, y, -d), at(s + w, y, -d), at(s + w, y, d), at(s - w, y, d)];
      };
      const [low, high] = [ring(level(row)), ring(level(row + 1))];
      for (let n = 0; n < 4; n++) k.quad(STONE[(row * 3 + i + n) % 4], low[n], low[(n + 1) % 4], high[(n + 1) % 4], high[n], n % 2 ? 0.88 : 1);
    }
  }
  // Past the last arch a solid wall carries the track on until the hillside swallows it.
  const end = first + arches * span, hill = end + 32;
  for (let s = end; s < hill; s += 8) {
    const x = VIADUCT.radius * Math.sin(s / VIADUCT.radius), z = VIADUCT.radius * (1 - Math.cos(s / VIADUCT.radius));
    const low = Math.min(spring, stand(k, -z, x).base.y - f.base.y - 2.5);
    for (const out of [-half, half]) k.quad(STONE[(s / 8 + 4) % 4 | 0], at(s, low, out), at(s + 8, low, out), at(s + 8, deck, out), at(s, deck, out));
  }
  for (let s = first - 14; s < hill; s += 4) {
    const slab = (y: number, out: number) => [at(s, y, out), at(s + 4, y, out)] as const;
    for (const side of [-1, 1]) {
      const [a, b] = slab(deck, side * (half + 0.45)), [c, d] = slab(deck + 0.5, side * (half + 0.45)), [e, g] = slab(deck + 0.5, side * (half - 0.2));
      k.quad('#c8c2b6', a, b, d, c);
      k.quad(SNOW, c, d, g, e);
      const [h, i] = slab(deck, side * half);
      k.quad('#8a888b', a, b, i, h, 0.8);
      const [post, next] = slab(deck + 1.4, side * (half + 0.1));
      link(k, c.clone().lerp(e, 0.6), post, 0.09, '#4d565d');
      link(k, post, next, 0.07, '#4d565d');
    }
    const [a, b] = slab(deck + 0.1, -half), [c, d] = slab(deck + 0.1, half);
    k.quad('#dfe7ea', a, b, d, c);
    if (Math.round((s - first) / 4) % 6 === 0) {
      const top = at(s, deck + 5, half + 0.2);
      link(k, at(s, deck, half + 0.2), top, 0.18, '#525c63');
      link(k, top, at(s, deck + 4.7, -0.4), 0.1, '#525c63');
    }
  }
}
/** A cliff at the left end with the tunnel the track runs into. */
function tunnelCrag(k: Kit) {
  const f = k.road(0), mouth = -2.5 * VIADUCT.span - 13;
  const at = (s: number, y: number, out: number) => viaductPoint(f, s, y, out);
  // A solid wall carries the track from the last arch to the rock.
  for (const out of [-VIADUCT.half, VIADUCT.half]) for (let row = 0; row < 12; row++) for (let i = 0; i < 4; i++) {
    const [a, b] = [i, i + 1].map((n) => mouth - 1 + (n * 15) / 4), y = VIADUCT.deck - 24 + row * 2;
    k.quad(STONE[(row + i) % 4], at(a, y, out), at(b, y, out), at(b, y + 2, out), at(a, y + 2, out));
  }
  const rock = ['#77757b', '#6a6a72', '#868288', '#5f626b'];
  // Leaning slabs of rock, highest behind the portal.
  const slabs = [[-9, 10, 35, 15], [-19, -2, 42, 20], [-7, -13, 31, 15], [-24, 16, 34, 16], [-11, 25, 25, 14], [-9, -26, 24, 13], [-34, 3, 47, 22]];
  for (const [n, [s, out, top, wide]] of slabs.entries()) {
    const ring = (y: number, share: number) => Array.from({ length: 7 }, (_, i) => {
      const angle = (i * 2 * Math.PI) / 7 + n;
      return at(mouth + 4 + s - (1 - share) * 4 + Math.cos(angle) * wide * share * 0.62, y + (y > 20 ? 3 * Math.sin(i * 2.1 + n) : 0), out + Math.sin(angle) * wide * share * 0.6);
    });
    const [low, ledge, shelf, high] = [ring(-10, 1.15), ring(top * 0.55, 0.92), ring(top * 0.58, 0.8), ring(top, 0.45)];
    const peak = at(mouth + 1.8 + s, top + 3, out);
    for (let i = 0; i < 7; i++) {
      const j = (i + 1) % 7;
      k.quad(rock[(i + n) % 4], low[i], low[j], ledge[j], ledge[i]);
      k.quad(SNOW, ledge[i], ledge[j], shelf[j], shelf[i], 0.96);
      k.quad(rock[(i + n + 1) % 4], shelf[i], shelf[j], high[j], high[i], 1.05);
      k.face(SNOW, 0.92 + 0.03 * (i % 3), high[i], high[j], peak);
    }
  }
  const { deck } = VIADUCT, front = mouth + 1.5;
  const outline = (r: number, s: number, n: number) => {
    const angle = Math.PI * (1 - n / 10);
    return at(s, deck + 3.2 + Math.sin(angle) * r, Math.cos(angle) * r);
  };
  for (let n = 0; n < 10; n++) {
    k.quad(n % 2 ? '#c5bfb2' : '#aaa59d', outline(2.6, front, n), outline(2.6, front, n + 1), outline(3.7, front, n + 1), outline(3.7, front, n));
    k.face('#15191f', 1, at(front - 0.1, deck + 3.2, 0), outline(2.6, front - 0.1, n), outline(2.6, front - 0.1, n + 1));
  }
  k.quad('#15191f', at(front - 0.1, deck, -2.6), at(front - 0.1, deck, 2.6), at(front - 0.1, deck + 3.2, 2.6), at(front - 0.1, deck + 3.2, -2.6));
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) k.quad(STONE[i % 4], at(front, deck + i * 0.65, side * 2.6), at(front, deck + i * 0.65, side * 3.7), at(front, deck + (i + 1) * 0.65, side * 3.7), at(front, deck + (i + 1) * 0.65, side * 2.6));
}
function coach(k: Shapes, f: Frame, engine: boolean) {
  const length = 15.4;
  k.box(f, 0, 0.75, 0, 2.6, 2.9, length, RED);
  k.box(f, 0, 0.35, 0, 2.3, 0.45, length * 0.9, '#2b2f35');
  k.box(f, 0, 3.65, 0, 2.3, 0.35, length * 0.98, '#8e979c');
  k.box(f, 0, 3.98, 0, 1.9, 0.12, length * 0.9, SNOW);
  k.box(f, 0, 1.35, 0, 2.64, 0.12, length, '#ece4d2');
  for (const side of [-1, 1]) for (let i = 0; i < (engine ? 4 : 8); i++) k.box(f, side * 1.31, 1.8, -length * 0.42 + i * (engine ? 4.2 : 1.85), 0.05, 1.05, engine ? 1.3 : 1.5, i % 3 ? '#a9d3df' : '#cfe8ec');
  for (const end of [-1, 1]) k.box(f, 0, 1.8, (end * length) / 2, 2, 1.1, 0.05, '#2d4654');
  for (const z of [-5, 5]) k.box(f, 0, -0.05, z, 1.9, 0.55, 2.4, '#1f2328');
  if (engine) k.beam(f, [0, 4.1, -2], [0, 5.5, -3], 0.09, '#30383e');
}
function redTrain(k: Kit) {
  const f = k.road(0);
  for (let car = 0; car < 3; car++)
    k.moving(f, (s, o) => coach(s, shift(o, 0, 0, 0, Math.PI / 2), car === 0), (object, _seconds, gap) => {
      const s = 60 - 160 * cue(gap - 75) + car * 16, angle = s / VIADUCT.radius;
      object.position.set(VIADUCT.radius * Math.sin(angle), VIADUCT.deck + 0.15, VIADUCT.radius * (1 - Math.cos(angle)));
      object.rotation.y = -angle;
    });
}
function avalancheFence(k: Kit) {
  for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) {
    const f = stand(k, -9 + i * 3.6, 17 + row * 6.5);
    for (const z of [-1.6, 1.6]) {
      k.beam(f, [0.9, -0.6, z], [-0.7, 3, z], 0.2, LOG);
      k.beam(f, [-1.9, -0.6, z], [-0.1, 1.9, z], 0.16, LOG);
    }
    for (let slat = 0; slat < 5; slat++) k.beam(f, [0.55 - slat * 0.27, 0.35 + slat * 0.58, -1.8], [0.55 - slat * 0.27, 0.35 + slat * 0.58, 1.8], 0.24, slat % 2 ? LOG_LIGHT : '#7a513b');
    k.box(f, -0.72, 2.95, 0, 0.45, 0.2, 3.6, SNOW);
  }
}
function barn(k: Kit, f: Frame) {
  const front = roadWall(f, 0);
  k.box(f, 4, -3, 0, 8, 4.4, 10, '#a5a29d');
  k.box(f, 4, 1.4, 0, 7.6, 4, 9.6, '#7d5a45');
  for (let z = -4.6; z < 4.8; z += 0.6) panel(k, (u, y, out = 0) => front(u, y, out - 0.2), z, 1.4, 0.06, 4, '#523a2f', 0.03);
  panel(k, (u, y, out = 0) => front(u, y, out - 0.2), 0, 1.4, 3, 3, '#4b342b', 0.06);
  k.roof(f, 4, 5.4, 0, 9.6, 3.4, 11, '#4a3f42', '#7d5a45', 'x');
  k.roof(f, 4, 5.75, 0, 9.4, 3.4, 10.8, SNOW, SNOW, 'x');
  for (const side of [-1, 1]) k.beam(f, [-3.6, 0.15, side * 0.7], [-1.2, 0.15, side * 0.7], 0.14, LOG);
  k.ball(f, -2.4, 0.9, 0, 1.2, '#c9a35c', 0.7, 8, 4);
}
function snowPlough(k: Kit, f: Place) {
  const amber = '#e39a35', dark = '#2a2f35';
  k.box(f, 0, 0.7, 0, 2.2, 0.8, 5, amber);
  k.box(f, 0, 1.5, -0.9, 2, 1.7, 2, amber);
  k.box(f, 0, 2, -0.9, 2.06, 0.9, 1.6, '#33505f');
  k.box(f, 0, 2, -0.9, 1.7, 0.9, 2.06, '#33505f');
  k.box(f, 0, 1.5, 1.4, 2.1, 0.9, 2.2, '#8c9498');
  for (const x of [-1.1, 1.1]) for (const z of [-1.5, 1.6]) for (let i = 0; i < 8; i++) {
    const p = (n: number) => [x, 0.6 + 0.6 * Math.sin((n * Math.PI) / 4), z + 0.6 * Math.cos((n * Math.PI) / 4)] as const;
    k.poly(f, dark, [[x * 1.14, 0.6, z], [x * 1.14, p(i)[1], p(i)[2]], [x * 1.14, p(i + 1)[1], p(i + 1)[2]]]);
    k.beam(f, p(i), p(i + 1), 0.3, dark);
  }
  for (let i = 0; i < 4; i++) {
    const y = (n: number) => 0.1 + n * 0.4, z = (n: number) => -3.6 + 0.45 * Math.sin((n / 4) * Math.PI);
    k.quad('#d2542f', f(-1.7, y(i), z(i)), f(1.7, y(i), z(i) - 0.7), f(1.7, y(i + 1), z(i + 1) - 0.7), f(-1.7, y(i + 1), z(i + 1)), 1 - i * 0.05);
  }
  k.moving(f, (s, o) => s.glow(() => {
    s.box(o, 0, 0, 0, 0.5, 0.22, 0.12, '#ffcb62');
    s.box(o, 0.2, 0, 0, 0.16, 0.24, 0.16, '#fff0bd');
  }), (object, seconds) => {
    object.position.set(0, 3.25, -0.9);
    object.rotation.y = (seconds * 2 * Math.PI) / 3;
  });
}
/** Keeps firs away from the bridge and its arches. */
const openValley = (d: number, x: number) => Math.abs(d) > 30 || Math.abs(x) > 34;

export const alps: Sight[] = [
  { name: 'Mountain chalets', at: 5450, build(k) {
    wayside(k, { firs: 24, ends: 'start', keep: (d, x) => x > 0 || d < -15 || Math.abs(x) > 34 });
    chalet(k, stand(k, 2, -14.5, -0.15));
    chalet(k, stand(k, 24, -15.5, -0.1), { w: 9, depth: 8, wood: LOG_LIGHT, shutter: '#9b3c33' });
    chalet(k, stand(k, 44, 17, 0.2), { w: 8.5, depth: 7, storeys: 1 });
  } },
  { name: 'Wood store', at: 5550, build(k) {
    wayside(k, { firs: 28, keep: (d, x) => x < 0 || Math.abs(d - 5) > 14 || x > 24 });
    woodStore(k, stand(k, 5, 13));
    logStack(k, stand(k, 14, 11.4), 4.5, 4);
    chalet(k, stand(k, -18, -16, -0.2), { w: 9.5, depth: 8, shutter: '#38607a' });
  } },
  { name: 'Cable car', at: 5650, build(k) {
    wayside(k, { firs: 32, keep: (d, x) => x > 0 || Math.abs(x) < 15 || Math.abs(x) > 32 });
    cableway(k);
  } },
  { name: 'Frozen fall', at: 5750, build(k) {
    wayside(k, { firs: 26, keep: (d, x) => x < 0 || Math.abs(d - 5) > 14 || x > 26 });
    frozenFall(k, stand(k, 5, 15));
  } },
  { name: 'Landwasser Viaduct', at: 5860, build(k) {
    viaduct(k);
    tunnelCrag(k);
    redTrain(k);
  } },
  { name: 'Valley floor', at: 5850, build(k) { wayside(k, { firs: 36, rocks: 12, keep: openValley }); } },
  { name: 'Track hut', at: 5950, build(k) {
    wayside(k, { firs: 40, keep: (d, x) => x > 0 || Math.abs(d - 10) > 12 });
    chalet(k, stand(k, 10, -13.5), { w: 6, depth: 5, storeys: 1, wood: '#c9b48c', shutter: '#2f6653' });
    logStack(k, stand(k, 17, -12), 4, 4);
  } },
  { name: 'Avalanche fences', at: 6060, build(k) {
    avalancheFence(k);
  } },
  { name: 'High forest', at: 6050, build(k) { wayside(k, { firs: 38, keep: (d, x) => x < 0 || Math.abs(d - 9) > 15 || x > 38 }); } },
  { name: 'Hay barn', at: 6150, build(k) {
    wayside(k, { firs: 30, keep: (d, x) => x > 0 || Math.abs(d - 10) > 13 });
    barn(k, stand(k, 10, -14.5, -0.15));
    railing(k, { from: 20, to: 47, x: -10, up: -0.2, h: 1.1, step: 3, tint: LOG_LIGHT, thick: 0.12 });
  } },
  { name: 'Snow plough', at: 6245, build(k) {
    snowPlough(k, stand(k, 5, 11.5, 0.5));
    for (const side of [-1, 1] as const) {
      snowbank(k, -45, 14, side, 'stop');
      forest(k, { from: -45, to: 25, side, count: 16, keep: (d, x) => x < 0 || Math.abs(d - 5) > 9 });
    }
  } },
];
