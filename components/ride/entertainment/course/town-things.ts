import * as T from 'three';
import { MAIN, STREET, TRENCH, WOOD, type Car, type City, type Deck, type RiddenStreet, type Tree } from './town-data';
import { KERB } from './town-ground';
import { tree } from './flora';
import { stonePier, truss, trussPiers } from './town-truss';
import { layer, shapes, type Frame, type Shapes } from './kit';
import type { TreeKind } from './land';
import { person } from './props';
import { DASH, ROAD } from './road';
import type { roadPath } from './terrain';

/** A frame at a point, turned `yaw` radians clockwise from north. */
export function standing(x: number, y: number, z: number, yaw = 0): Frame {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return (u, up, v) => new T.Vector3(x + u * c - v * s, y + up, z + u * s + v * c);
}

const KINDS: TreeKind[] = ['oak', 'oak', 'willow', 'oak', 'poplar'];
const CROWNS = ['#4f8248', '#5d8f4c', '#6a9e4a', '#47834f', '#7da355', '#3f7a45'];
const NEEDLES = ['#2b5a4c', '#33644f', '#264f47'];

/** A tree by its measured height. Woods up the hills are mostly spruce, the town has broad crowns. */
export function cityTree(k: Shapes, city: City, t: Tree, x0: number, z0: number, near: boolean) {
  const y = city.height(t.x, t.z), x = t.x - x0, z = t.z - z0;
  const wave = Math.sin(t.x * 12.99 + t.z * 78.23) * 43758.5, random = wave - Math.floor(wave);
  const chance = !city.knowsWoods && y > city.valley + 35 ? 0.6 : 0.06;
  const spruce = t.wood === WOOD.unknown ? random < chance : t.wood === WOOD.spruce;
  if (t.wood === WOOD.pine) {
    pine(k, standing(x, y, z, random * 6), t.h, random, near);
    return;
  }
  const road = near ? city.nearestRoad(t.x, t.z) : undefined;
  if (road) {
    // Low ones are mostly young trees, and some are bushes.
    const bush = !spruce && t.h < 4.5 && random < 0.3;
    let kind = KINDS[Math.floor(random * 97) % KINDS.length];
    if (spruce) kind = 'pine';
    else if (bush) kind = 'hedge';
    tree(k.face, new T.Vector3(x, y, z), kind, Math.min(t.h, bush ? 2.4 : 20), 30, spruce ? 0.17 + random * 0.8 : ((random * 7) % 1) * (kind === 'poplar' ? 0.49 : 1));
    return;
  }
  const f = standing(x, y, z, random * 6);
  if (spruce) {
    k.pillar(f, 0, t.h * 0.12, 0, t.h * 0.2, t.h * 0.88, NEEDLES[Math.floor(random * 31) % 3], 0, 5, false);
    return;
  }
  const tint = CROWNS[Math.floor(random * 53) % CROWNS.length], r = Math.min(4.2, t.h * 0.3);
  if (near) k.pillar(f, 0, -0.4, 0, 0.02 * t.h, t.h * 0.5, '#4b3a37', 0.015 * t.h, 3, false);
  k.ball(f, 0, t.h * 0.6, 0, r, tint, t.h * 0.42, near ? 6 : 5, near ? 4 : 3);
}

const PINE_CROWNS = ['#4a7350', '#547d52', '#416a4d'];
/** A Scots pine: a tall bare trunk, rust-coloured towards the top, under a flat-bottomed crown. */
function pine(k: Shapes, f: Frame, h: number, random: number, near: boolean) {
  const tint = PINE_CROWNS[Math.floor(random * 41) % 3], r = Math.min(3.4, h * 0.2);
  if (near) {
    k.pillar(f, 0, -0.4, 0, 0.018 * h, h * 0.35 + 0.4, '#5b4a42', 0.014 * h, 4, false);
    k.pillar(f, 0, h * 0.33, 0, 0.014 * h, h * 0.4, '#a5673f', 0.01 * h, 4, false);
    k.ball(f, r * 0.45, h * 0.66, r * 0.2, r * 0.75, tint, h * 0.11, 5, 3);
  }
  k.ball(f, 0, h * 0.8, 0, r, tint, h * 0.2, near ? 6 : 5, near ? 4 : 3);
}

const PAINTS = ['#e9e9e6', '#2c2f36', '#8b9096', '#c4c8cc', '#a03a33', '#2f4f78', '#4c5a52', '#f3f1ea', '#5d6168'];
export function parkedCar(k: Shapes, city: City, c: Car, x0: number, z0: number) {
  const paint = PAINTS[Math.abs(Math.round(c.x * 7 + c.z * 3)) % PAINTS.length], f = standing(c.x - x0, city.height(c.x, c.z), c.z - z0, c.turn);
  k.box(f, 0, 0.3, 0, 1.78, 0.6, 4.2, paint);
  const [low, high] = [0.86, 0.72];
  const ring = [[-low, 0.9, -0.75], [low, 0.9, -0.75], [low, 0.9, 1.9], [-low, 0.9, 1.9]] as const, top = [[-high, 1.45, -0.1], [high, 1.45, -0.1], [high, 1.45, 1.35], [-high, 1.45, 1.35]] as const;
  for (let i = 0; i < 4; i++) k.poly(f, '#33424e', [ring[i], ring[(i + 1) % 4], top[(i + 1) % 4], top[i]]);
  k.poly(f, paint, [...top]);
  for (const u of [-0.85, 0.85]) for (const v of [-1.35, 1.35]) k.box(f, u, 0, v, 0.2, 0.62, 0.62, '#22252b');
}

/** A bridge of the open map that the ride does not cross. */
export function plainBridge(k: Shapes, city: City, b: Deck, x0: number, z0: number) {
  const n = b.height.length, half = b.width / 2 + 0.4;
  const rail = b.kind === STREET.rail;
  const row = Array.from({ length: n }, (_, i) => {
    const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1);
    const along = new T.Vector2(b.line[c * 2] - b.line[a * 2], b.line[c * 2 + 1] - b.line[a * 2 + 1]).normalize();
    const p = (side: number, up: number) => new T.Vector3(b.line[i * 2] - x0 - along.y * side, b.height[i] + up, b.line[i * 2 + 1] - z0 + along.x * side);
    return p;
  });
  const framed = city.trusses.has(b.id);
  let long = 0;
  for (let i = 1; i < n; i++) long += Math.hypot(b.line[i * 2] - b.line[i * 2 - 2], b.line[i * 2 + 1] - b.line[i * 2 - 1]);
  const joints = framed ? trussPiers(n, long) : [];
  if (framed) truss(k, n, (i, side, up) => row[i](side, up), half, joints);
  for (let i = 1; i < n; i++) {
    const [p, q] = [row[i - 1], row[i]];
    k.quad(rail ? '#857a71' : ROAD.asphalt, p(-half, 0.06), p(half, 0.06), q(half, 0.06), q(-half, 0.06));
    k.quad('#a7a39c', p(-half, -0.9), p(half, -0.9), q(half, -0.9), q(-half, -0.9), 0.7);
    for (const s of [-half, half]) {
      k.quad('#c6c2ba', p(s, -0.9), q(s, -0.9), q(s, 0.25), p(s, 0.25));
      for (const up of [0.65, 1.1]) k.quad('#8c949b', p(s, up), q(s, up), q(s, up + 0.09), p(s, up + 0.09));
      const base = p(s, 0.2);
      k.box((x, y, z) => new T.Vector3(base.x + x, base.y + y, base.z + z), 0, 0, 0, 0.09, 1, 0.09, '#8c949b');
    }
    const x = b.line[i * 2], z = b.line[i * 2 + 1], drop = b.height[i] - Math.min(city.height(x, z), b.height[i]);
    // Where the bridge meets the land, a wall closes the gap below it.
    if ((i === 1 && b.landed[0]) || (i === n - 1 && b.landed[1])) {
      const e = i === n - 1 ? q : p, at = i === n - 1 ? i : 0, foot = Math.min(-0.9, city.height(b.line[at * 2], b.line[at * 2 + 1]) - b.height[at] - 2.5);
      k.quad('#a7a39c', e(-half, foot), e(half, foot), e(half, 0.06), e(-half, 0.06), 0.85);
    }
    if ((framed ? !joints.includes(i) : i % 3) || i === n - 1 || drop < 3 || (city.nearestRoad(x, z)?.away ?? 99) < 7 || (!framed && city.onLane(x, z, 1.2))) continue;
    if (framed) {
      const next = row[i](0, 0).sub(row[i - 1](0, 0)).setY(0).normalize();
      stonePier(k, (side, along, y) => row[i](side, y).addScaledVector(next, along), half, -drop - 5, -0.85);
      continue;
    }
    k.pillar(standing(x - x0, b.height[i] - drop - 3, z - z0), 0, 0, 0, 0.7, drop + 2.2, '#a7a39c', 0.7, 8, false);
  }
}

/** Floor and walls where the ride dips under another road, drawn with the tile so the hole in the ground is never open. */
export function underpass(k: Shapes, city: City, x0: number, z0: number) {
  const { at, cut: [from, to] } = city;
  const point = (metre: number, side: number, up: number) => at(metre, side, up).sub(new T.Vector3(x0, 0, z0));
  const top = (metre: number, side: number, wall: number) => {
    const p = at(metre, wall), over = city.nearestRoad(p.x, p.z);
    // Under the bridge the wall ends below the deck.
    const covered = over && !city.sunken(over.metre) ? over.y - 0.2 : Infinity;
    return point(metre, side, 0).setY(Math.min(covered, Math.max(at(metre).y, city.drawnHeight(p.x, p.z)) + 0.35));
  };
  const floor = (a: number, b: number) => k.quad('#a79b8e', point(a, -TRENCH, -0.17), point(a, TRENCH, -0.17), point(b, TRENCH, -0.17), point(b, -TRENCH, -0.17));
  // The ends reach a little under the ground around it.
  floor(from - 0.5, from);
  floor(to, to + 0.5);
  for (let d = from; d < to; d += 2) {
    const next = d + 2;
    floor(d, next);
    for (const s of [-1, 1]) {
      const wall = s * TRENCH, edge = s * (TRENCH + 0.5);
      const [a, b, c, e] = [top(d, wall, wall), top(next, wall, wall), top(next, edge, wall), top(d, edge, wall)];
      k.quad('#a7a39c', point(d, wall, -0.6), point(next, wall, -0.6), b, a);
      k.quad('#bdb8af', a, b, c, e);
      k.quad('#a7a39c', e, c, point(next, edge, -0.6), point(d, edge, -0.6));
    }
  }
}

/** Paving of pedestrian streets, and of the walks beside a road. */
const PAVED = '#a79b8e', WALK = '#b4aca3';

/** The asphalt under the wheels, with lines, lamps and street names, 100 m at a time. */
export function riddenRoad(at: ReturnType<typeof roadPath>, lengthM: number, city: City | undefined, start: number, length: number) {
  const group = new T.Group(), origin = at(start);
  group.position.copy(origin);
  const ground = layer(), objects = layer(), light = layer();
  const { kit: earth } = shapes(ground), { kit: k } = shapes(objects, light);
  const local = (d: number, side: number, up: number) => at(d, side, up).sub(origin);
  const street = (metre: number): RiddenStreet => city?.street(metre) ?? { from: 0, name: '', kind: MAIN, width: 6.6 };
  const half = (metre: number) => city?.half(metre) ?? 3.3;
  const end = Math.min(start + length, lengthM);
  const wrap = (metre: number) => (metre >= lengthM ? metre - lengthM : metre);
  /** A strip along the road between two distances out from its edge, in pieces that follow the bends. */
  function strip(side: number, from: number, to: number, [near, nearUp]: readonly [number, number], [far, farUp]: readonly [number, number], tint: string) {
    for (let d = from; d < to; d += 2) {
      const next = Math.min(to, d + 2), a = half(d), b = half(wrap(next));
      earth.quad(tint, local(d, side * (a + near), nearUp), local(d, side * (a + far), farUp), local(next, side * (b + far), farUp), local(next, side * (b + near), nearUp));
    }
  }
  const step = 0.5, crossed = new Set<number>();
  for (const side of [-1, 1]) {
    // Stretches with a kerb, and mouths where another street runs in and the asphalt goes on.
    const joins = (d: number) => city?.joining(wrap(d), side * (half(wrap(d)) + KERB));
    for (let from = start, join = joins(start); from < end;) {
      let to = from, next = join;
      while (to < end && next === join) {
        if (join === 'across') crossed.add(Math.floor(to));
        to = Math.min(end, to + step);
        next = joins(to);
      }
      const { kind } = street(from), bridge = city?.bridged(from) ?? true, paved = kind === STREET.pedestrian;
      if (join) strip(side, from, to, [0, 0], [0.5, -0.17], paved ? PAVED : ROAD.asphalt);
      else if (!bridge) {
        strip(side, from, to, [0, 0], [KERB, -0.02], paved ? PAVED : ROAD.kerb);
        strip(side, from, to, [KERB, -0.02], [KERB + 0.5, -0.17], paved ? PAVED : WALK);
      }
      if ((kind === MAIN || bridge) && join !== 'across') strip(side, from, to, [-0.35, 0.012], [-0.25, 0.012], ROAD.edge);
      from = to;
      join = next;
    }
  }
  const zebras = city?.zebras.filter(({ metre }) => metre >= start && metre < end) ?? [];
  for (let d = start; d < end; d += 2) {
    const { kind } = street(d), next = Math.min(end, d + 2), a = half(d), b = half(wrap(next));
    earth.quad(kind === STREET.pedestrian ? PAVED : ROAD.asphalt, local(d, -a, 0), local(d, a, 0), local(next, b, 0), local(next, -b, 0));
    // The centre line stops at junctions and crossings, as it does on the streets around.
    if (kind !== MAIN || d % (DASH[0] + DASH[1]) >= DASH[0] || crossed.has(d) || crossed.has(d + 1) || zebras.some(({ metre }) => Math.abs(metre - d - 1) < 3)) continue;
    earth.quad(ROAD.line, local(d, -0.06, 0.012), local(d, 0.06, 0.012), local(next, 0.06, 0.012), local(next, -0.06, 0.012));
  }
  for (const { metre, from, to } of zebras)
    for (let x = from + 0.25; x + 0.5 < to; x++) earth.quad(ROAD.edge, local(metre - 1.5, x, 0.013), local(metre - 1.5, x + 0.5, 0.013), local(metre + 1.5, x + 0.5, 0.013), local(metre + 1.5, x, 0.013));
  if (city) {
    for (const metre of city.lamps) {
      if (metre < start || metre >= end) continue;
      const x = half(metre) + 1, p = local(metre, x, -0.12), over = local(metre, x - 1.7, -0.12).sub(p);
      const f: Frame = (u, up, v) => new T.Vector3(p.x + u, p.y + up, p.z + v);
      k.pillar(f, 0, 0, 0, 0.09, 6.2, '#5b636b', 0.06, 6, false);
      k.beam(f, [0, 6.15, 0], [over.x, 6.4, over.z], 0.08, '#5b636b');
      k.beam(f, [over.x * 0.75, 6.36, over.z * 0.75], [over.x * 1.2, 6.42, over.z * 1.2], 0.2, '#d9dde0');
    }
    for (const [metre, side, name] of city.signs) if (metre >= start && metre < end) nameplate(group, k, local(metre, side * (half(metre) + 1.3), -0.12), at(metre, 1).sub(at(metre)), name);
  }
  const walkers: Walker[] = [];
  for (const { metre, side, length } of city?.people ?? []) {
    if (metre < start || metre >= end) continue;
    const parts = shapes(), object = new T.Group(), pickOf = (tints: string[]) => tints[Math.floor(metre / 3) % tints.length];
    person(parts.kit, standing(0, 0, 0, Math.PI / 2), 0, 0, { top: pickOf(['#c8553d', '#38618c', '#e8dfca', '#4f7b5b', '#caa24a', '#6b5876', '#2f3540']), legs: pickOf(['#2c3448', '#6d6558', '#3d4247']), hair: pickOf(['#3a2a28', '#b98d53', '#d9bf8b', '#5b3b2a']) });
    object.add(parts.solid.mesh('object'));
    group.add(object);
    const from = at(metre, side), to = at(metre + length, side);
    for (const point of [from, to]) point.setY(city!.height(point.x, point.z)).sub(origin);
    walkers.push({ object, from, to });
  }
  group.add(ground.mesh('ground'));
  if (objects.vertices.length) group.add(objects.mesh('object'));
  return { group, walkers };
}

type Walker = { object: T.Group; from: T.Vector3; to: T.Vector3 };
/** Strolls to one end, turns and strolls back. */
export function walk({ object, from, to }: Walker, seconds: number) {
  const length = from.distanceTo(to), trip = (seconds * 1.25 + from.x * 3 + 1000) % (2 * length), out = trip < length;
  object.position.lerpVectors(from, to, (out ? trip : 2 * length - trip) / length);
  object.position.y += 0.03 * Math.abs(Math.sin(seconds * 6));
  object.rotation.y = Math.atan2(to.x - from.x, to.z - from.z) + (out ? 0 : Math.PI);
}

/** A white street sign with dark letters, square to the road. */
function nameplate(group: T.Group, k: Shapes, base: T.Vector3, right: T.Vector3, name: string) {
  const board = document.createElement('canvas');
  const wide = Math.min(2.5, 0.35 + name.length * 0.125), high = 0.36;
  board.width = Math.round(wide * 200);
  board.height = high * 200;
  const p = board.getContext('2d')!;
  p.fillStyle = '#f6f5f0';
  p.fillRect(0, 0, board.width, board.height);
  p.strokeStyle = p.fillStyle = '#1d2126';
  p.lineWidth = 4;
  p.strokeRect(4, 4, board.width - 8, board.height - 8);
  p.font = 'bold 40px sans-serif';
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.fillText(name, board.width / 2, board.height * 0.54, board.width - 24);
  const map = new T.CanvasTexture(board);
  map.colorSpace = T.SRGBColorSpace;
  const plate = new T.Mesh(new T.PlaneGeometry(wide, high), new T.MeshBasicMaterial({ map, side: T.DoubleSide }));
  plate.position.copy(base).setY(base.y + 2.75);
  plate.rotation.y = -Math.atan2(right.z, right.x);
  group.add(plate);
  k.pillar((x, y, z) => new T.Vector3(base.x + x, base.y + y, base.z + z), 0, 0, 0, 0.045, 2.6, '#7d858c', 0.045, 5, false);
}
