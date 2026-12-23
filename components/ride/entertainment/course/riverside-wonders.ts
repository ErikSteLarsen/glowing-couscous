import { smoothstep, facing, flag, line, link, loop, pick, shift, TEAM, TINT, travel } from './riverside-parts';
import type { Frame, Kit, Shapes } from './kit';
import { person } from './props';
import { beast, HORSE } from './riverside-animals';
import { disc } from './riverside-buildings';

/** A stone abutment under one end of a deck, down into the bank, with a pier on its outer corner. `into` points along the deck. */
function abutment(k: Kit, end: number, into: number, x: number, reach: number) {
  const a = end - into * 0.4, b = end + into * 3, outer = reach + 0.3, side = Math.sign(x);
  const foot = Math.min(...[a, b].flatMap((d) => [3.61, outer].map((u) => k.rise(d, side * u)))) - 0.6;
  const p = (d: number, u: number, up: number) => k.along(d, side * u, up);
  const wall = (d: number, u: number, e: number, v: number, shade: number) => k.quad(TINT.stone, p(d, u, foot), p(e, v, foot), p(e, v, -0.1), p(d, u, -0.1), shade);
  wall(a, 3.61, a, outer, 0.95);
  wall(a, outer, b, outer, 0.85);
  wall(b, outer, b, 3.61, 0.75);
  k.quad(TINT.stone, p(a, 3.61, -0.08), p(a, outer, -0.08), p(end, outer, -0.08), p(end, 3.61, -0.08));
  link(k, p(end - into * 0.05, reach - 0.1, -1.4), p(end - into * 0.05, reach - 0.1, 1.15), 0.8, TINT.stone);
}
/** A deck beside the road over open water, with an edge beam and a low rail. */
function wings(k: Kit, reach: number, half: number, deck: string, edge: string, cap: string) {
  for (const side of [-1, 1]) for (let d = -half; d < half; d += 3) {
    const next = Math.min(d + 3, half);
    const p = (at: number, x: number, up: number) => k.along(at, side * x, up);
    k.quad(deck, p(d, 3.61, -0.09), p(d, reach, -0.09), p(next, reach, -0.09), p(next, 3.61, -0.09), (d / 3) % 2 ? 1 : 0.95);
    k.quad(edge, p(d, reach, 0.12), p(d, reach, -1.2), p(next, reach, -1.2), p(next, reach, 0.12));
    k.quad(cap, p(d, reach - 0.35, 0.13), p(d, reach + 0.05, 0.13), p(next, reach + 0.05, 0.13), p(next, reach - 0.35, 0.13));
    link(k, p(d, 4.2, -0.1), p(d, 4.2, 0.9), 0.1, TINT.milk);
    for (const y of [0.5, 0.92]) link(k, p(d, 4.2, y), p(next, 4.2, y), y > 0.6 ? 0.13 : 0.07, y > 0.6 ? cap : TINT.milk);
  }
  for (const side of [-1, 1]) for (const into of [-1, 1]) {
    abutment(k, -into * half, into, side, reach);
    // The rail bends down into the bank.
    link(k, k.along(-into * half, side * 4.2, 0.92), k.along(-into * (half + 2.4), side * 4.2, -0.25), 0.13, cap);
  }
}
export function steelBridge(k: Kit) {
  const rib = (d: number) => 0.6 + 19 * (1 - (d / 48) ** 2), deep = '#1b6a92', bright = '#45bbbd';
  wings(k, 10.4, 57, '#9fb4b6', '#24495a', bright);
  for (const side of [-1, 1]) {
    for (let d = -48; d < 48; d += 3) {
      link(k, k.along(d, side * 9.6, rib(d)), k.along(d + 3, side * 9.6, rib(d + 3)), 0.85, deep);
      link(k, k.along(d, side * 9.6, rib(d) + 0.5), k.along(d + 3, side * 9.6, rib(d + 3) + 0.5), 0.24, bright);
    }
    for (let d = -42; d <= 42; d += 6) {
      link(k, k.along(d, side * 9.6, 0.1), k.along(d, side * 9.6, rib(d)), 0.17, TINT.milk);
      for (const y of [0.2, rib(d) - 0.5]) link(k, k.along(d, side * 9.6, y), k.along(d, side * 9.6, y + 0.5), 0.6, TINT.brass);
    }
    for (const d of [-46, 46]) { link(k, k.along(d, side * 9.6, -16), k.along(d, side * 9.6, 0.6), 2.6, TINT.stone); link(k, k.along(d, side * 9.6, 0.4), k.along(d, side * 9.6, 1.1), 3, TINT.milk); }
  }
  for (let d = -30; d <= 30; d += 12) {
    link(k, k.along(d, -9.6, rib(d)), k.along(d, 9.6, rib(d)), 0.5, deep);
    if (d < 30) for (const v of [-1, 1]) link(k, k.along(d, v * 9.6, rib(d)), k.along(d + 12, -v * 9.6, rib(d + 12)), 0.2, bright);
  }
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) flag(k, k.ground(-24 + i * 16, side * 9.6), 0, -k.rise(-24 + i * 16, side * 9.6) + rib(-24 + i * 16), 0, 2.4, i % 2 ? TINT.brass : TINT.red, 1.1);
}
export function coveredBridge(k: Kit) {
  const timber = '#a8382f', roof = '#28606b', half = 33;
  wings(k, 11, half + 4, TINT.plank, TINT.wood, TINT.brass);
  for (let d = -half; d <= half; d += 6) {
    for (const side of [-1, 1]) {
      link(k, k.along(d, side * 10, -0.1), k.along(d, side * 10, 9), 0.6, timber);
      link(k, k.along(d, side * 10, 6.7), k.along(d, side * 7.4, 8.8), 0.36, TINT.milk);
      link(k, k.along(d, side * 11, 8.9), k.along(d, 0, 13), 0.3, timber);
      if (d % 12 === half % 12 - 12 || d === half) k.glow(() => link(k, k.along(d, side * 10.6, 3), k.along(d, side * 10.6, 3.7), 0.42, '#ffd27a'));
    }
    link(k, k.along(d, -10, 8.8), k.along(d, 10, 8.8), 0.42, timber);
  }
  for (let d = -half; d < half; d += 3) for (const side of [-1, 1]) {
    const strip = (d + half) % 6 ? 1 : 0.92;
    k.quad(roof, k.along(d, side * 11.6, 8.7), k.along(d + 3, side * 11.6, 8.7), k.along(d + 3, 0, 13.2), k.along(d, 0, 13.2), strip);
    link(k, k.along(d, side * 11.6, 8.72), k.along(d, 0, 13.24), 0.14, '#3f8088');
    link(k, k.along(d, side * 11.6, 8.6), k.along(d + 3, side * 11.6, 8.6), 0.34, TINT.milk);
    link(k, k.along(d, side * 10, 0.3), k.along(d + 3, side * 10, 0.3), 0.4, timber);
    link(k, k.along(d, side * 10, 8.6), k.along(d + 3, side * 10, 8.6), 0.5, timber);
    if ((d + half) % 6 === 0) for (const [a, b] of [[1, 8], [8, 1]]) link(k, k.along(d, side * 10, a), k.along(d + 6, side * 10, b), 0.28, timber);
  }
  for (const d of [-half, half]) {
    k.face(timber, 1, k.along(d, -11, 8.8), k.along(d, 11, 8.8), k.along(d, 0, 13.1));
    for (const side of [-1, 1]) link(k, k.along(d, side * 11.9, 8.6), k.along(d, 0, 13.4), 0.5, TINT.milk);
    disc(k, k.road(d), 0, 10.5, d < 0 ? 0.1 : -0.2, 1.15, TINT.brass);
    disc(k, k.road(d), 0, 10.5, d < 0 ? 0.2 : -0.3, 0.85, TINT.blue, 0.2);
    for (let i = -4; i <= 4; i++) k.ball(k.road(d), i * 2.2, 8.6 - 0.35 * Math.cos(i * 1.6), 0.4, 0.42, i % 2 ? TINT.red : '#7dbb4e', 0.42, 6, 3);
  }
}

const TRACK = -16;
export function rails(k: Kit, from = -50, to = 50) {
  const p = (d: number, x: number, up: number) => k.along(d, TRACK + x, up);
  for (let d = from; d < to; d += 2) {
    k.quad('#8d8178', p(d, -1.9, 0.95), p(d, 1.9, 0.95), p(d + 2, 1.9, 0.95), p(d + 2, -1.9, 0.95), (d / 2) % 2 ? 1 : 0.95);
    for (const v of [-1, 1]) {
      k.quad('#706e65', p(d, v * 1.9, 0.95), p(d, v * 3.4, -1.8), p(d + 2, v * 3.4, -1.8), p(d + 2, v * 1.9, 0.95));
      link(k, p(d, v * 0.83, 1.14), p(d + 2, v * 0.83, 1.14), 0.14, '#d7dee0');
    }
    link(k, p(d, -1.35, 1), p(d, 1.35, 1), 0.24, TINT.wood);
  }
}
export function gallery(k: Kit, tint: string = TINT.stone) {
  const p = (d: number, x: number, up: number) => k.along(d, TRACK + x, up);
  for (let d = -13; d < 13; d += 2) for (let i = 0; i < 6; i++) {
    const arc = (n: number, r: number) => [Math.cos((n * Math.PI) / 6) * -r, 1.2 + Math.max(-2.5, Math.sin((n * Math.PI) / 6) * (r + 2))] as const;
    const [a, b] = [arc(i, 3.4), arc(i + 1, 3.4)], [c, e] = [arc(i, 2.95), arc(i + 1, 2.95)];
    k.quad(i % 2 ? '#7da04f' : '#8aae58', p(d, a[0], a[1]), p(d, b[0], b[1]), p(d + 2, b[0], b[1]), p(d + 2, a[0], a[1]));
    k.quad('#3a3f45', p(d, c[0], c[1]), p(d, e[0], e[1]), p(d + 2, e[0], e[1]), p(d + 2, c[0], c[1]));
    if (d === -13 || d === 11) {
      const z = d < 0 ? d : d + 2, [g, h] = [arc(i, 4), arc(i + 1, 4)];
      k.quad(i % 2 ? tint : TINT.milk, p(z, c[0], c[1]), p(z, e[0], e[1]), p(z, h[0], h[1]), p(z, g[0], g[1]));
      for (const side of [-1, 1]) link(k, p(z, side * 3.5, -2), p(z, side * 3.5, 1.5), 1.1, tint);
    }
  }
  for (let i = 0; i < 9; i++) { const f = k.ground(-12 + i * 3, TRACK - 5.4); k.ball(f, 0, 0.5, 0, 1.5, i % 2 ? '#5b9148' : '#6fa552', 1.5, 7, 4); }
}
function coach(k: Shapes, f: Frame, lead: boolean, rear: boolean) {
  for (const z of [-3.4, 3.4]) { k.box(f, 0, 0.15, z, 2.3, 0.65, 2.3, '#2b2f36'); for (const x of [-1, 1]) for (const v of [-0.7, 0.7]) k.ball(f, x, 0.35, z + v, 0.4, '#59636b', 0.4, 6, 4); }
  k.box(f, 0, 0.7, 0, 3.1, 1.15, 10.6, TINT.red);
  k.box(f, 0, 1.85, 0, 3.16, 1.35, 10.6, TINT.milk);
  k.box(f, 0, 0.78, 0, 3.2, 0.14, 10.7, TINT.brass);
  for (const x of [-1.6, 1.6]) for (let i = 0; i < 6; i++) k.box(f, x, 2, -4.1 + i * 1.64, 0.06, 0.95, 1.25, '#23425a');
  const roof = [[-1.6, 3.2], [-1.15, 3.8], [1.15, 3.8], [1.6, 3.2]];
  for (let i = 1; i < 4; i++) k.poly(f, '#c7d2d6', [[roof[i - 1][0], roof[i - 1][1], -5.35], [roof[i][0], roof[i][1], -5.35], [roof[i][0], roof[i][1], 5.35], [roof[i - 1][0], roof[i - 1][1], 5.35]], i === 2 ? 1.05 : 0.88);
  for (const z of [-5.32, 5.32]) k.poly(f, TINT.milk, roof.map(([x, y]) => [x, y, z] as [number, number, number]));
  if (lead) {
    k.poly(f, '#23425a', [[-1.45, 1.95, -5.45], [1.45, 1.95, -5.45], [1.2, 3.3, -5.38], [-1.2, 3.3, -5.38]]);
    k.box(f, 0, 1.5, -5.42, 3.1, 0.22, 0.14, TINT.brass);
    k.box(f, 0, 0.25, -5.6, 2.8, 0.6, 0.5, TINT.blue);
    k.glow(() => { for (const x of [-1.05, 1.05]) k.ball(f, x, 1.2, -5.45, 0.24, '#fff0b0', 0.24, 7, 4); });
  }
  if (rear) for (const x of [-0.5, 0.5]) { k.beam(f, [x, 3.8, 1], [x, 4.5, 0], 0.08, TINT.dark); k.beam(f, [x, 4.5, 0], [x, 5.2, 0.9], 0.08, TINT.dark); }
}
/** A train that comes the other way and meets the rider here, from one gallery to the other. */
export function express(k: Kit) {
  const points = line(-142, 142, 2, (d) => k.along(142 - (d + 142), TRACK, 1.25));
  for (const car of [0, 1, 2, 3])
    travel(k, points, (s, o) => coach(s, o, car === 0, car === 3), (_, gap) => {
      const d = 1.25 * (gap - 36) + car * 11.4;
      return (142 - d) / 284;
    });
}
export function semaphore(k: Kit, along: number, x: number) {
  const f = k.ground(along, x);
  k.pillar(f, 0, -1, 0, 0.14, 7, TINT.milk, 0.1, 6);
  k.ball(f, 0, 6.1, 0, 0.22, TINT.red, 0.3, 6, 4);
  k.moving(k.ground(along, x, 0, 5.2), (s, o) => { s.box(o, 0.9, -0.2, 0.15, 1.9, 0.4, 0.1, TINT.red); s.box(o, 1.4, -0.2, 0.2, 0.25, 0.4, 0.1, TINT.milk); }, (object, _, gap) => { object.rotation.z = (1 - smoothstep(gap, 25, 65)) * 0.9; });
}

export function ferrisWheel(k: Kit, along: number, x: number) {
  const f = k.ground(along, x, 0.35), r = 16, axle = 19.5;
  for (const z of [-2.3, 2.3]) for (const u of [-1, 1]) {
    k.beam(f, [u * 9, -2, z * 1.7], [0, axle, z], 0.75, TINT.blue, 0.5);
    k.beam(f, [u * 5.8, 5.2, z * 1.45], [-u * 0.2, 5.2, z * 1.45], 0.3, TINT.brass);
  }
  k.box(f, 0, -2, 0, 12, 2.8, 8, TINT.plank);
  k.box(f, 0, 0.8, 4, 12, 0.5, 0.2, TINT.brass);
  k.moving(k.ground(along, x, 0.35, axle), (s, o) => {
    const p = (i: number, radius: number, z: number): [number, number, number] => [Math.cos((i * Math.PI) / 8) * radius, Math.sin((i * Math.PI) / 8) * radius, z];
    for (let i = 0; i < 16; i++) {
      for (const z of [-1.1, 1.1]) {
        s.beam(o, p(i, r, z), p(i + 1, r, z), 0.34, TINT.milk);
        s.beam(o, p(i, r * 0.72, z), p(i + 1, r * 0.72, z), 0.18, TINT.brass);
        s.beam(o, [0, 0, z], p(i, r, z), i % 2 ? 0.14 : 0.3, i % 2 ? TINT.milk : TINT.sky);
        s.beam(o, p(i, r * 0.72, z), p(i + 1, r, z), 0.13, TINT.red);
      }
      s.beam(o, p(i, r, -1.1), p(i, r, 1.1), 0.2, TINT.red);
      s.glow(() => s.ball(o, ...p(i + 0.5, r * 0.98, 1.35), 0.2, '#fff0a8', 0.2, 5, 3));
    }
    for (let i = 0; i < 12; i++) {
      const [gx, gy] = p((i * 4) / 3, r + 0.2, 0), tint = [TINT.red, TINT.brass, TINT.blue, TINT.lilac][i % 4];
      s.ball(o, gx, gy, 0, 1.6, tint, 1.6, 10, 6);
      for (const [radius, z, paint] of [[1.15, 1.2, TINT.milk], [0.85, 1.4, '#23425a'], [0.22, 1.52, TINT.brass]] as const) disc(s, o, gx, gy, z, radius, paint);
    }
    s.pillar(facing(o, 0, 0, -2.4), 0, 0, 0, 1.4, 4.8, TINT.brass, 1.4, 10);
    for (let i = 0; i < 5; i++) { const a = (i * 2 * Math.PI) / 5; s.poly(o, TINT.red, [[Math.cos(a - 0.6) * 0.8, Math.sin(a - 0.6) * 0.8, 2.5], [Math.cos(a) * 2.7, Math.sin(a) * 2.7, 2.5], [Math.cos(a + 0.6) * 0.8, Math.sin(a + 0.6) * 0.8, 2.5]]); }
  }, (object, seconds) => { object.rotation.z = seconds * 0.12; });
}
export function carousel(k: Kit, along: number, x: number) {
  const f = k.ground(along, x);
  k.pillar(f, 0, -2.5, 0, 7.4, 2.9, TINT.blue, 7.4, 16);
  k.moving(f, (s, o) => {
    s.pillar(o, 0, 0.4, 0, 7, 0.3, TINT.plank, 7, 16);
    s.pillar(o, 0, 0.7, 0, 1.5, 4.8, TINT.milk, 1.5, 10);
    for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5; s.box(shift(o, Math.sin(a) * 1.5, 0, Math.cos(a) * 1.5, -a), 0, 1.4, 0, 0.7, 3, 0.1, i % 2 ? TINT.brass : TINT.sky); }
    for (let i = 0; i < 16; i++) {
      const p = (n: number, radius: number, y: number): [number, number, number] => [Math.cos((n * Math.PI) / 8) * radius, y, Math.sin((n * Math.PI) / 8) * radius];
      s.poly(o, i % 2 ? TINT.milk : TINT.red, [p(i, 7.4, 5.4), p(i + 1, 7.4, 5.4), [0, 8.8, 0]]);
      s.poly(o, i % 2 ? TINT.brass : TINT.blue, [p(i, 7.4, 5.5), p(i + 1, 7.4, 5.5), p(i + 1, 7.4, 4.9), p(i + 0.5, 7.4, 4.5), p(i, 7.4, 4.9)]);
      s.glow(() => s.ball(o, ...p(i, 7.5, 5.5), 0.16, '#fff0a8', 0.16, 5, 3));
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, [px, pz] = [Math.cos(a) * 5.4, Math.sin(a) * 5.4], y = 1.1 + (i % 2) * 0.7;
      s.pillar(o, px, 0.7, pz, 0.08, 4.7, TINT.brass, 0.08, 5);
      const g = shift(o, px, y, pz, a + Math.PI);
      beast(s, g, 1.15, { body: '#fff6e4', legs: '#f0dcc0' }, { mane: TEAM[i % 5], neck: 0.4 });
      s.box(g, 0, 1.18, 0, 0.62, 0.22, 0.7, TEAM[i % 6]);
      if (i % 2) person(s, shift(g, 0, 0.75, 0, Math.PI / 2), 0, 0, { top: TEAM[(i + 2) % 8], scale: 0.7, cheer: true });
    }
    s.ball(o, 0, 9, 0, 0.45, TINT.brass, 0.6, 7, 4);
  }, (object, seconds) => { object.rotation.y = seconds * 0.45; });
}
export function swingRide(k: Kit, along: number, x: number) {
  const f = k.ground(along, x);
  k.pillar(f, 0, -2, 0, 3, 2.8, TINT.blue, 3, 10);
  k.pillar(f, 0, 0.8, 0, 1, 11, TINT.milk, 0.7, 10);
  for (let y = 2; y < 11; y += 2) k.pillar(f, 0, y, 0, 1.02, 0.6, TINT.red, 0.98, 10, false);
  k.moving(k.ground(along, x, 0, 11), (s, o) => {
    for (let i = 0; i < 14; i++) {
      const p = (n: number, r: number, y: number): [number, number, number] => [Math.cos((n * Math.PI) / 7) * r, y, Math.sin((n * Math.PI) / 7) * r];
      s.poly(o, i % 2 ? TINT.brass : TINT.lilac, [p(i, 5, 0), p(i + 1, 5, 0), [0, 2.6, 0]]);
      s.poly(o, i % 2 ? TINT.brass : TINT.lilac, [p(i, 5, 0), p(i + 1, 5, 0), [0, -1.2, 0]], 0.85);
      const seat = p(i, 8.3, -5.6);
      for (const v of [-0.15, 0.15]) s.beam(o, p(i + v * 0.3, 4.7, 0), p(i + v * 0.3, 8.3, -4.6), 0.04, TINT.dark);
      s.box(o, seat[0], seat[1], seat[2], 0.6, 0.12, 0.6, TINT.red);
      person(s, shift(o, seat[0], seat[1] - 0.5, seat[2], (i * Math.PI) / 7), 0, 0, { top: TEAM[i % 8], cheer: i % 3 === 0, scale: 0.75 });
    }
    s.ball(o, 0, 2.9, 0, 0.5, TINT.brass, 0.7, 7, 4);
  }, (object, seconds) => { object.rotation.y = seconds * 0.8; object.position.y = Math.sin(seconds * 0.4) * 0.5; object.rotation.z = Math.sin(seconds * 0.5) * 0.06; });
}
/** A small roller coaster: a closed track with hills and a train that never stops. */
export function coaster(k: Kit, along: number, x: number) {
  const f = k.ground(along, x), n = 72;
  const track = Array.from({ length: n + 1 }, (_, i) => {
    const a = (i * 2 * Math.PI) / n;
    return f(Math.sin(a) * 11 + Math.sin(a * 2) * 2, 7.5 + 5.5 * Math.cos(a * 2 + 0.4) + 1.6 * Math.sin(a * 3), Math.cos(a) * 29);
  });
  for (let i = 0; i < n; i++) {
    const [a, b] = [track[i], track[i + 1]], out = b.clone().sub(a).setY(0).normalize();
    [out.x, out.z] = [-out.z, out.x];
    for (const v of [-0.6, 0.6]) link(k, a.clone().addScaledVector(out, v), b.clone().addScaledVector(out, v), 0.2, TINT.red);
    link(k, a.clone().addScaledVector(out, -0.7), a.clone().addScaledVector(out, 0.7), 0.12, TINT.milk);
    if (i % 3 === 0) {
      const foot = a.clone();
      foot.y = f.base.y - 3;
      for (const v of [-1.3, 1.3]) link(k, a.clone().addScaledVector(out, v * 0.4), foot.clone().addScaledVector(out, v), 0.22, TINT.milk);
      if (a.y - foot.y > 8) link(k, a.clone().addScaledVector(out, -0.8).setY(a.y - 3), a.clone().addScaledVector(out, 0.8).setY(a.y - 3), 0.14, TINT.milk);
    }
  }
  for (const car of [0, 1, 2]) travel(k, track, (s, o) => {
    s.box(o, 0, 0.2, 0, 1.3, 0.75, 1.9, car ? TINT.blue : TINT.brass);
    s.box(o, 0, 0.5, -1, 1.1, 0.7, 0.3, TINT.milk);
    for (const v of [-0.3, 0.3]) person(s, shift(o, v, 0, 0.2, Math.PI / 2), 0, 0, { top: TEAM[car * 2 + (v > 0 ? 1 : 0)], cheer: true, scale: 0.9 });
  }, (seconds) => 0.001 + 0.998 * loop(seconds + Math.sin(seconds * 0.7) * 0.5, 13, 1 - car * 0.021));
}

export function balloonShape(k: Shapes, f: Frame, tints: readonly string[], size = 1, bands = false) {
  const g = shift(f, 0, 0, 0, 0, size), rings = [[3, 1.4], [6, 3.9], [9.5, 6.4], [13.5, 7.7], [17.5, 7.2], [20.6, 5], [22.4, 2.2], [22.9, 0]];
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < 16; i++) {
    const p = (n: number, [y, r]: number[]): [number, number, number] => [Math.cos((n * Math.PI) / 8) * r, y, Math.sin((n * Math.PI) / 8) * r];
    k.poly(g, tints[(bands ? j + (i % 2) : i) % tints.length], [p(i, rings[j - 1]), p(i + 1, rings[j - 1]), p(i + 1, rings[j]), p(i, rings[j])], 0.8 + j * 0.035);
  }
  for (const u of [-1, 1]) for (const v of [-1, 1]) k.beam(g, [u * 1.1, 1, v * 1.1], [u * 1, 3.1, v * 1], 0.07, TINT.dark);
  k.box(g, 0, -0.6, 0, 2.3, 1.6, 2.3, '#a86b3c');
  k.box(g, 0, 0.9, 0, 2.5, 0.18, 2.5, TINT.dark);
  k.glow(() => k.pillar(g, 0, 2.2, 0, 0.3, 1.2, '#ffb347', 0.05, 6));
  for (const v of [-0.5, 0.5]) { k.box(g, 0, 0.9, v, 0.45, 0.6, 0.4, v > 0 ? TINT.red : TINT.blue); k.ball(g, 0, 1.75, v, 0.2, '#e0a37e', 0.24, 6, 4); }
}
/** Floats at a height above the road, and climbs from the ground when `launch` is set. */
export function balloon(k: Kit, along: number, x: number, up: number, tints: readonly string[], o: { size?: number; launch?: boolean; bands?: boolean } = {}) {
  const phase = k.random() * 6, ground = k.rise(along, x);
  k.moving(k.ground(along, x, 0, o.launch ? 0.8 : up - ground), (s, f) => balloonShape(s, f, tints, o.size, o.bands), (object, seconds, gap) => {
    object.position.y = Math.sin(seconds * 0.24 + phase) * (o.launch ? 0.3 : 2) + (o.launch ? up * (1 - smoothstep(gap + along, 15, 150)) : 0);
    object.position.x = Math.sin(seconds * 0.13 + phase) * 2;
    object.rotation.z = Math.sin(seconds * 0.6 + phase) * 0.04;
    object.rotation.y = seconds * 0.05;
  });
}
export function kite(k: Kit, along: number, x: number, h: number, tints: readonly string[]) {
  const f = k.ground(along, x), side = Math.sign(x);
  person(k, f, 0, 0, { top: tints[0], cheer: true, scale: 0.75 });
  const phase = k.random() * 6;
  k.moving(k.ground(along, x, 0, 1.4), (s, o) => {
    const top: [number, number, number] = [h * 0.4, h, h * 0.1], g = shift(o, ...top, 0, 1.4);
    s.beam(o, [0, 0, 0], top, 0.035, TINT.milk);
    for (const u of [-1, 1]) { s.poly(g, tints[u < 0 ? 0 : 1], [[0, 1.4, 0], [u, 0.2, -0.25], [0, 0.2, 0.1]]); s.poly(g, tints[u < 0 ? 1 : 0], [[0, 0.2, 0.1], [u, 0.2, -0.25], [0, -1.6, 0]]); }
    for (let i = 0; i < 8; i++) {
      const p = (n: number): [number, number, number] => [Math.sin(n * 0.9) * 0.45, -1.6 - n * 0.65, 0];
      s.beam(g, p(i), p(i + 1), 0.04, TINT.dark);
      const [px, py] = p(i + 1);
      for (const u of [-1, 1]) s.poly(g, TEAM[(i + 1) % 8], [[px, py, 0], [px + u * 0.4, py + 0.24, 0], [px + u * 0.4, py - 0.24, 0]]);
    }
  }, (object, seconds) => { object.rotation.z = Math.sin(seconds * 0.7 + phase) * 0.09 * side; object.rotation.x = Math.sin(seconds * 1.1 + phase) * 0.07; });
}
/** A little biplane that swoops past the rider and loops. */
export function biplane(k: Kit, x: number, up: number, tint: string = TINT.red) {
  const points = Array.from({ length: 91 }, (_, i) => {
    const t = i / 90, looping = Math.max(0, Math.min(1, (t - 0.35) / 0.3)), a = looping * 2 * Math.PI;
    const d = -170 + 400 * (t - looping * 0.3 + (looping >= 1 ? 0.12 : looping * 0.12)) + Math.sin(a) * 17;
    return k.along(d, x, up + 17 * (1 - Math.cos(a)));
  });
  travel(k, points, (s, o) => {
    s.beam(o, [0, 0, 3.6], [0, 0, -2], 0.6, tint, 1.25);
    s.pillar(facing(o, 0, 0, -2.6), 0, 0, 0, 0.55, 0.7, TINT.brass, 0.68, 8);
    for (const y of [-0.5, 1.3]) { s.box(o, 0, y, -0.8, 9, 0.14, 1.5, y > 0 ? tint : TINT.milk); for (const u of [-1, 1]) s.box(o, u * 3.9, y + 0.02, -0.8, 1.2, 0.16, 1.52, TINT.brass); }
    for (const u of [-3, -1, 1, 3]) for (const z of [-1.3, -0.3]) s.beam(o, [u, -0.4, z], [u, 1.35, z], 0.09, TINT.wood);
    s.box(o, 0, 0, 3.4, 3, 0.12, 0.9, TINT.milk);
    s.poly(o, TINT.milk, [[0, 0, 2.8], [0, 1.5, 3.5], [0, 1.4, 4], [0, 0, 4]]);
    s.box(o, 0, -0.08, -2.75, 2.6, 0.16, 0.08, TINT.wood);
    s.box(o, 0, -1.3, -2.75, 0.16, 2.6, 0.08, TINT.wood);
    s.ball(o, 0, 0.85, 0.5, 0.3, '#e0a37e', 0.32, 6, 4);
    for (const u of [-1, 1]) s.pillar((a, b, c) => o(u * 0.8 + b, -1.2 + a, -1 + c), 0, 0, 0, 0.35, 0.2, '#2b2f36', 0.35, 8);
  }, (seconds) => loop(seconds, 17), (object, seconds) => { object.rotation.z = Math.sin(seconds * 1.3) * 0.25; });
}
export function airship(k: Kit, x: number, up: number) {
  travel(k, line(-60, 260, 20, (d) => k.along(d, x, up)), (s, o) => {
    const rings = [[-15, 0], [-13, 2.2], [-8, 4.3], [-1, 5], [7, 4], [12, 2.1], [15, 0.4]];
    for (let j = 1; j < rings.length; j++) for (let i = 0; i < 14; i++) {
      const p = (n: number, [z, r]: number[]): [number, number, number] => [Math.cos((n * Math.PI) / 7) * r, Math.sin((n * Math.PI) / 7) * r, z];
      s.poly(o, j === 3 ? TINT.red : i % 7 === 3 ? TINT.brass : i % 2 ? TINT.milk : '#f7e3bd', [p(i, rings[j - 1]), p(i + 1, rings[j - 1]), p(i + 1, rings[j]), p(i, rings[j])], 0.82 + 0.18 * Math.max(0, Math.sin((i * Math.PI) / 7)));
    }
    for (let i = 0; i < 4; i++) { const c = Math.cos((i * Math.PI) / 2), n = Math.sin((i * Math.PI) / 2); s.poly(o, TINT.blue, [[c * 2.6, n * 2.6, 10], [c * 6, n * 6, 13], [c * 6, n * 6, 16], [c * 0.5, n * 0.5, 15]]); }
    s.box(o, 0, -7, -1, 2.2, 1.9, 7, TINT.blue);
    for (const u of [-1.12, 1.12]) for (let i = 0; i < 5; i++) s.box(o, u, -6.2, -3.6 + i * 1.3, 0.06, 0.7, 0.9, TINT.milk);
  }, (seconds, gap) => Math.max(0.001, Math.min(0.999, 0.42 - gap / 420 + Math.sin(seconds * 0.12) * 0.05)));
}
/** Parachutists drifting down in bright canopies. */
export function parachutes(k: Kit, along: number, x: number, count = 3) {
  for (let i = 0; i < count; i++) {
    const tint = [TINT.orange, TINT.lilac, TINT.sky][i % 3], start = i / count;
    k.moving(k.ground(along + i * 14, x + Math.sign(x) * i * 7), (s, o) => {
      for (let n = 0; n < 9; n++) {
        const a = (n / 9 - 0.5) * 2.4, b = ((n + 1) / 9 - 0.5) * 2.4;
        s.poly(o, n % 2 ? TINT.milk : tint, [[Math.sin(a) * 4, 5 + Math.cos(a) * 2.6, -1.2], [Math.sin(b) * 4, 5 + Math.cos(b) * 2.6, -1.2], [Math.sin(b) * 4, 4.8 + Math.cos(b) * 2.6, 1.3], [Math.sin(a) * 4, 4.8 + Math.cos(a) * 2.6, 1.3]]);
        if (n % 2 === 0) s.beam(o, [Math.sin(a) * 4, 5 + Math.cos(a) * 2.6, 0], [0, 1.5, 0], 0.03, TINT.dark);
      }
      person(s, o, 0, 0, { top: tint, cheer: true });
    }, (object, seconds) => { const t = loop(seconds, 32, start); object.position.y = 46 * (1 - t); object.position.x = Math.sin(t * 9) * 6; object.rotation.y = seconds * 0.4; object.visible = t < 0.98; });
  }
}
export function balloonSeller(k: Kit, along: number, x: number) {
  const f = k.ground(along, x);
  k.box(f, 0, 0.3, 0, 1.2, 0.9, 1.8, TINT.lilac);
  person(k, f, 0.9, 0, { top: TINT.red });
  k.moving(k.ground(along, x, 0, 1.2), (s, o) => {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, r = 0.35 * Math.sqrt(i) + 0.2, y = 4.2 - r * 0.7 + (i % 3) * 0.6;
      s.beam(o, [0, 0, 0], [Math.cos(a) * r, y, Math.sin(a) * r], 0.025, TINT.milk);
      s.ball(o, Math.cos(a) * r, y + 0.5, Math.sin(a) * r, 0.5, TEAM[i % 8], 0.62, 7, 5);
    }
  }, (object, seconds) => { object.rotation.z = Math.sin(seconds * 0.8) * 0.07; object.rotation.x = Math.sin(seconds * 0.6) * 0.06; });
}
export function bandstand(k: Kit, along: number, x: number) {
  const f = k.ground(along, x), p = (i: number, r: number, y: number): [number, number, number] => [Math.cos((i * Math.PI) / 4) * r, y, Math.sin((i * Math.PI) / 4) * r];
  k.pillar(f, 0, -2, 0, 5.4, 2.9, TINT.blue, 5.4, 8);
  for (let i = 0; i < 8; i++) {
    k.beam(f, p(i, 4.9, 0.9), p(i, 4.9, 5), 0.24, TINT.milk);
    if (i !== 4) k.beam(f, p(i, 4.9, 1.8), p(i + 1, 4.9, 1.8), 0.14, TINT.milk);
    k.poly(f, i % 2 ? TINT.brass : '#f3b13a', [p(i, 5.8, 5), p(i + 1, 5.8, 5), [0, 8, 0]]);
    k.beam(f, p(i, 5.8, 4.9), p(i + 1, 5.8, 4.9), 0.3, TINT.red);
  }
  k.ball(f, 0, 8.2, 0, 0.45, TINT.red, 0.6, 7, 4);
  k.moving(k.ground(along, x, 0, 0.9), (s, o) => {
    for (let i = 0; i < 5; i++) {
      const [z, px] = [-2.6 + i * 1.3, -1.4 + Math.abs(i - 2) * 0.8];
      person(s, o, px, z, { top: i % 2 ? TINT.red : TINT.milk, legs: TINT.dark, skin: pick(k, ['#e0a37e', '#8d5a3f', '#f1c7a4']) });
      if (i === 2) { s.pillar((a, b, c) => o(px - 0.9 + b, 0.95 + a, z + c), 0, 0, 0, 0.62, 0.5, TINT.red, 0.62, 10); s.pillar((a, b, c) => o(px - 0.93 + b, 0.95 + a, z + c), 0, 0, 0, 0.55, 0.02, TINT.milk, 0.55, 10); }
      else { s.beam(o, [px - 0.25, 1.5, z], [px - 0.85, 1.65, z], 0.08, TINT.brass, 0.16); s.beam(o, [px - 0.85, 1.65, z], [px - 1.15, 1.7, z], 0.16, TINT.brass, 0.5); }
    }
  }, (object, seconds) => { object.position.y = Math.abs(Math.sin(seconds * 4)) * 0.12; object.rotation.y = Math.sin(seconds * 2) * 0.05; });
}
export function horsePaddock(k: Kit, along: number, x: number) {
  for (let i = 0; i < 3; i++) beast(k, k.ground(along + i * 6 - 5, x + Math.sign(x) * (i % 2) * 5, i * 1.9 + 0.6), 1.65, i === 1 ? { body: '#e9dcc4' } : { ...HORSE, legs: TINT.milk }, { mane: i === 1 ? '#fffaf0' : '#3b2a26', graze: i !== 1, neck: 0.42 });
}
