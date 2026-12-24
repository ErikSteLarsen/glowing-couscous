import * as T from 'three';
import { HOUSE, type Building, type City } from './town-data';
import type { Point, Shapes } from './kit';

const HOMES = ['#f2ede2', '#f2ede2', '#ece4d3', '#f4f0e8', '#e6bd6e', '#dcaa58', '#a8463a', '#96392f', '#b9bfbf', '#8ca0aa', '#8f9f80', '#5b5d62', '#d8cdb8'];
const PLASTER = ['#ead9b5', '#e8cfa0', '#efe6d6', '#d9a878', '#b56f50', '#a85c44', '#c98a66', '#cfd0c9', '#e3c4a4', '#bdb6a8'];
const MODERN = ['#c9ccce', '#a4614b', '#dedbd2', '#8b9298', '#6d747b', '#b7a690', '#e8e5dd', '#94553f'];
const SHEDS = ['#c9cdca', '#a9b3b6', '#d8d4c8', '#8e9a9e', '#b9a78f', '#9c4b3d'];
const TILES = ['#a5553e', '#8f4637', '#4d4a50', '#3f4147', '#6d625d', '#56585f'];
const FLAT = ['#6f6d6e', '#7d7a76', '#5f6065', '#8b867f'];
const GLASS = ['#4a6379', '#56718a', '#3f5568', '#6b8798'];

/** The slope of a roof on an angled building. The same as in cell.py. */
const HIP = 0.7;

const TRIM = '#f7f3ea';
const FRONTS = ['#7a3b34', '#2f5648', '#34506e', '#8d6a3a', '#53475f', '#3d4247'];

const pick = <Item>(from: readonly Item[], random: number) => from[Math.floor(random * from.length) % from.length];

/** The shape and colours of one building, from its outline and measured heights. `detailed` adds windows, doors and trim. */
export function house(k: Shapes, city: City, b: Building, x0: number, z0: number, detailed: boolean) {
  let seed = (Math.abs(b.id) % 2147483646) + 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  random();
  const { outline: o, kind } = b;
  const count = o.length / 2;
  const middle = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  const road = city.nearestRoad(middle[0], middle[1]);
  // Beside the ridden road the ground is level with it, and the house comes along.
  let ground = b.base;
  if (road) ground = Math.max(b.base - 1.5, Math.min(b.base + 1.5, city.height(middle[0], middle[1])));
  const y = (up: number) => ground + up;
  const corner = (n: number, up: number): Point => new T.Vector3(o[(n % count) * 2] - x0, y(up), o[(n % count) * 2 + 1] - z0);
  const walls = { [HOUSE.home]: HOMES, [HOUSE.shed]: [...HOMES, ...SHEDS], [HOUSE.block]: PLASTER, [HOUSE.office]: MODERN, [HOUSE.shop]: [...MODERN, ...PLASTER], [HOUSE.works]: SHEDS, [HOUSE.school]: [...PLASTER, ...MODERN], [HOUSE.church]: ['#efe9dc', '#b0644b'], [HOUSE.glass]: ['#b7d3cf'] }[kind] ?? PLASTER;
  const painted = pick(walls, random()), wall = b.tint || painted, pitched = b.ridge > b.eave + 0.05;
  const laid = pitched ? pick(TILES, random()) : pick(FLAT, random()), roof = b.roof || laid;
  const low = Math.min(...Array.from({ length: count }, (_, n) => city.height(o[n * 2], o[n * 2 + 1]))) - ground - 0.6;
  const storeyHeight = { [HOUSE.home]: 2.75, [HOUSE.block]: 3.05, [HOUSE.shed]: 3 }[kind] ?? 3.5;
  const storeys = Math.max(1, b.storeys && Math.abs(b.storeys * storeyHeight - b.eave) < 4 ? b.storeys : Math.round(b.eave / storeyHeight));
  const glassTint = pick(GLASS, random());
  const shaded = new T.Color(wall).lerp(new T.Color(glassTint), 0.42);
  const band = `#${shaded.getHexString()}`;
  const modern = kind === HOUSE.office || (kind === HOUSE.school && random() < 0.4) || (kind === HOUSE.shop && random() < 0.5);
  // Rows of glass belong under a flat roof. Older houses have a window at a time.
  const ribbon = modern && !pitched;
  const homely = kind === HOUSE.home || kind === HOUSE.shed;

  /** The wall between two corners. */
  function facade(n: number) {
    const a = corner(n, 0), c = corner(n + 1, 0), along = c.clone().sub(a), length = along.length();
    if (length < 0.05) return;
    along.divideScalar(length);
    const out = new T.Vector3(along.z, 0, -along.x);
    const at = (u: number, up: number, proud = 0) => new T.Vector3(a.x + along.x * u + out.x * proud, y(up), a.z + along.z * u + out.z * proud);
    const pane = (tint: string, u: number, up: number, w: number, h: number, proud: number, shade = 1) =>
      k.quad(tint, at(u, up, proud), at(u + w, up, proud), at(u + w, up + h, proud), at(u, up + h, proud), shade);
    k.quad(wall, at(0, low), at(length, low), at(length, b.eave), at(0, b.eave));
    if (kind === HOUSE.shed && length < 7 && !detailed) return;
    const floor = b.eave / storeys;
    if (!detailed) {
      if (length > 5 && kind !== HOUSE.works && kind !== HOUSE.shed) for (let s = 0; s < storeys; s++) pane(band, 0.7, s * floor + floor * 0.33, length - 1.4, floor * 0.42, 0.07);
      return;
    }
    const street = city.nearestRoad(a.x + x0 + along.x * length / 2, a.z + z0 + along.z * length / 2);
    const facesRoad = street !== undefined && city.nearestRoad(a.x + x0 + (along.x * length) / 2 + out.x * 4, a.z + z0 + (along.z * length) / 2 + out.z * 4)!?.away < street.away - 2;
    pane(homely ? '#8b8781' : '#7d7873', 0, low, length, 0.35 - low, 0.05);
    if (homely && length > 2.5) for (const u of [0, length - 0.16]) pane(TRIM, u, 0.35, 0.16, b.eave - 0.35, 0.04);
    if (!homely) pane(TRIM, 0, b.eave - 0.35, length, 0.35, 0.09, 0.96);
    const closeUp = street !== undefined && street.away < 22;
    if (kind === HOUSE.glass) {
      for (let u = 0.8; u < length; u += 1.6) pane(TRIM, u, 0.3, 0.09, b.eave - 0.3, 0.05);
      return;
    }
    if (kind === HOUSE.shed) {
      if (length > 2.6 && facesRoad) pane(TRIM, length / 2 - 1.2, 0.05, 2.4, Math.min(2.1, b.eave - 0.2), 0.06, 0.93);
      return;
    }
    if (kind === HOUSE.works) {
      if (length < 9) return;
      for (let u = 5; u < length - 5; u += 11) pane('#6d7a83', u, 0.05, 3.6, Math.min(3.8, b.eave * 0.7), 0.06);
      pane(band, 1, b.eave * 0.74, length - 2, Math.min(1.1, b.eave * 0.16), 0.06);
      return;
    }
    // On a slope the ground can lie well up the wall, and nobody has a shop window there.
    const buried = () => city.drawnHeight(a.x + x0 + (along.x * length) / 2 + out.x * 1.5, a.z + z0 + (along.z * length) / 2 + out.z * 1.5) > ground + 2.6;
    const shops = facesRoad && closeUp && !homely && kind !== HOUSE.school && kind !== HOUSE.church && length > 5 && !buried();
    if (shops) {
      const front = pick(FRONTS, random()), bays = Math.max(1, Math.round(length / 4.4)), wide = length / bays;
      pane(front, 0.15, 0.15, length - 0.3, floor - 0.25, 0.07);
      for (let i = 0; i < bays; i++) {
        const entrance = i % 3 === 1;
        pane(entrance ? '#d8c9a8' : '#8fb0bb', i * wide + 0.35, entrance ? 0.15 : 0.55, wide - 0.7, floor - (entrance ? 0.95 : 1.35), 0.13);
        if (entrance) pane('#3b3f45', i * wide + wide / 2 - 0.6, 0.15, 1.2, 2.2, 0.19);
        else pane(TRIM, i * wide + wide / 2 - 0.04, 0.55, 0.08, floor - 1.35, 0.17);
        if (random() < 0.4) {
          const awning = pick(['#b8473d', '#e8dfca', '#2f6a5a', '#38618c'], random());
          k.quad(awning, at(i * wide + 0.25, floor - 0.35, 0.1), at((i + 1) * wide - 0.25, floor - 0.35, 0.1), at((i + 1) * wide - 0.25, floor - 1, 1.3), at(i * wide + 0.25, floor - 1, 1.3));
        }
      }
    }
    if (length < 1.7) return;
    if (ribbon) {
      for (let s = shops ? 1 : 0; s < storeys; s++) {
        pane(glassTint, 0.5, s * floor + floor * 0.3, length - 1, floor * 0.5, 0.07);
        for (let u = 0.5 + 1.8; u < length - 0.7; u += 1.8) pane(wall, u, s * floor + floor * 0.3, 0.14, floor * 0.5, 0.12);
      }
      return;
    }
    const pitch = homely ? 2.7 : 2.5, columns = Math.max(1, Math.floor((length - 0.7) / pitch)), gap = length / columns;
    const [w, h] = homely ? [1.05, 1.25] : [1.15, Math.min(1.8, floor * 0.55)];
    const door = facesRoad && !shops ? Math.floor(columns / 2) : -1;
    for (let s = shops ? 1 : 0; s < storeys; s++)
      for (let i = 0; i < columns; i++) {
        const u = gap * (i + 0.5) - w / 2;
        if (s === 0 && i === door) {
          pane(TRIM, u - 0.12, 0.05, w + 0.24, 2.3, 0.06);
          pane(pick(FRONTS, random()), u, 0.1, w, 2.1, 0.11);
          continue;
        }
        const up = s * floor + (floor - h) * 0.55;
        pane(TRIM, u - 0.13, up - 0.13, w + 0.26, h + 0.26, 0.06);
        pane(random() < 0.06 ? '#f0cf8e' : glassTint, u, up, w, h, 0.1);
        if (closeUp) {
          pane(TRIM, u + w / 2 - 0.04, up, 0.08, h, 0.14);
          pane(TRIM, u, up + h * 0.6, w, 0.07, 0.14);
        }
      }
    if (kind === HOUSE.block && storeys > 2 && random() < 0.55 && length > 12 && (street?.away ?? 99) > 9)
      for (let s = 1; s < storeys; s++)
        for (let i = 1; i < columns; i += 3) {
          const u = gap * (i + 0.5) - 1.5, up = s * floor - 0.05;
          k.quad(TRIM, at(u, up, 0), at(u + 3, up, 0), at(u + 3, up, 1.3), at(u, up, 1.3), 0.85);
          k.quad(TRIM, at(u, up, 1.3), at(u + 3, up, 1.3), at(u + 3, up + 1, 1.3), at(u, up + 1, 1.3));
          for (const v of [0, 3]) k.quad(TRIM, at(u + v, up, 0), at(u + v, up, 1.3), at(u + v, up + 1, 1.3), at(u + v, up + 1, 0), 0.92);
        }
  }

  function gables() {
    const c = Array.from({ length: 4 }, (_, n) => corner(n, b.eave));
    const long = c[0].distanceTo(c[1]) >= c[1].distanceTo(c[2]) !== b.across;
    const [p, q, r, s] = long ? c : [c[1], c[2], c[3], c[0]];
    const rise = new T.Vector3(0, b.ridge - b.eave, 0);
    const start = p.clone().add(s).multiplyScalar(0.5).add(rise), end = q.clone().add(r).multiplyScalar(0.5).add(rise);
    k.face(wall, 1, p, s, start);
    k.face(wall, 1, q, r, end);
    const over = end.clone().sub(start).setLength(homely ? 0.45 : 0.25);
    for (const [u, v] of [[p, q], [s, r]] as const) {
      const spill = (eave: Point, top: Point) => eave.clone().add(eave.clone().sub(top).multiplyScalar(homely ? 0.1 : 0.05));
      const [a, d] = [spill(u, start).sub(over), spill(v, end).add(over)], [e, f] = [end.clone().add(over), start.clone().sub(over)];
      for (const point of [a, d, e, f]) point.y += 0.1;
      k.quad(roof, a, d, e, f);
      if (!detailed) continue;
      const edge = (from: Point, to: Point) => k.quad(TRIM, from, to, to.clone().setY(to.y - 0.24), from.clone().setY(from.y - 0.24));
      edge(a, d);
      edge(d, e);
      edge(f, a);
    }
    if (!detailed) return;
    if (homely && kind === HOUSE.home) {
      const t = 0.25 + random() * 0.5, m = start.clone().lerp(end, t), f = (x: number, up: number, z: number) => new T.Vector3(m.x + x, m.y + up, m.z + z);
      k.box(f, 0, -0.7, 0, 0.65, 1.6, 0.65, '#8d5a4a');
      k.box(f, 0, 0.9, 0, 0.8, 0.14, 0.8, '#5c5557');
    }
    // Windows in each gable, as many as there is room for under the slopes.
    const attic = b.ridge - b.eave;
    if (attic > 2.3)
      for (const [u, v, away] of [[p, s, start.clone().sub(end)], [q, r, end.clone().sub(start)]] as const) {
        const side = v.clone().sub(u).normalize(), centre = u.clone().add(v).multiplyScalar(0.5);
        away.setY(0).normalize();
        const room = (u.distanceTo(v) / 2) * (1 - 1.9 / attic) - 0.5, beside = Math.min(3, Math.floor(room / 2.4));
        for (let n = -beside; n <= beside; n++)
          for (const [tint, w, h, proud] of [[TRIM, 0.62, 1.4, 0.06], [glassTint, 0.5, 1.16, 0.1]] as const) {
            const at = (s: number, up: number) => centre.clone().addScaledVector(side, n * 2.4 + s * w).addScaledVector(away, proud).setY(centre.y + 1.05 + up * h * 0.5);
            k.quad(tint, at(-1, -1), at(1, -1), at(1, 1), at(-1, 1));
          }
      }
  }

  /** A roof that slopes in from every wall of an angled building, flat on top. */
  function hipped() {
    const inset = (b.ridge - b.eave) / HIP, spill = 0.35;
    const ring = (by: number, up: number) => Array.from({ length: count }, (_, n) => {
      const a = corner((n + count - 1) % count, up), c = corner(n, up), d = corner(n + 1, up);
      const before = c.clone().sub(a).normalize(), after = d.clone().sub(c).normalize();
      // Both walls move in by the same distance.
      const turn = before.x * after.z - before.z * after.x;
      if (Math.abs(turn) < 0.02) return c.add(new T.Vector3(-after.z * by, 0, after.x * by));
      return c.add(after.sub(before).multiplyScalar(by / turn));
    });
    const eaves = ring(-spill, b.eave - spill * HIP + 0.1), top = ring(inset, b.ridge + 0.1);
    for (let n = 0; n < count; n++) {
      const m = (n + 1) % count;
      k.quad(roof, eaves[n], eaves[m], top[m], top[n]);
      if (detailed) k.quad(TRIM, eaves[n].clone().setY(eaves[n].y - 0.24), eaves[m].clone().setY(eaves[m].y - 0.24), eaves[m], eaves[n]);
    }
    for (const face of T.ShapeUtils.triangulateShape(top.map((v) => new T.Vector2(v.x, v.z)), [])) k.face(roof, 1, ...face.map((n) => top[n]));
  }

  function flatRoof() {
    const points = Array.from({ length: count }, (_, n) => new T.Vector2(o[n * 2] - x0, o[n * 2 + 1] - z0));
    const top = y(b.eave - (detailed && !homely ? 0.3 : 0));
    for (const face of T.ShapeUtils.triangulateShape(points, [])) k.face(roof, 1, ...face.map((n) => new T.Vector3(points[n].x, top, points[n].y)));
    if (!detailed || b.x1 - b.x0 < 14 || b.z1 - b.z0 < 14) return;
    const f = (x: number, up: number, z: number) => new T.Vector3(middle[0] - x0 + x, top + up, middle[1] - z0 + z);
    if (kind !== HOUSE.glass) k.box(f, 1.5 - random() * 3, 0, 1.5 - random() * 3, 3 + random() * 3, 1.6 + random(), 3, pick(MODERN, random()));
  }

  /** Posts instead of walls, and the edge of the roof. */
  function open() {
    for (let n = 0; n < count; n++) {
      const a = corner(n, b.eave), c = corner(n + 1, b.eave), length = a.distanceTo(c);
      k.quad(TRIM, a.clone().setY(a.y - 0.35), c.clone().setY(c.y - 0.35), c, a);
      k.quad(TRIM, c.clone().setY(c.y - 0.35), a.clone().setY(a.y - 0.35), a, c);
      const posts = Math.max(1, Math.round(length / 5));
      for (let i = 0; i < posts; i++) {
        const p = a.clone().lerp(c, i / posts), foot = (x: number, up: number, z: number) => new T.Vector3(p.x + x, y(low) + up, p.z + z);
        k.box(foot, 0, 0, 0, 0.2, b.eave - low - 0.2, 0.2, '#5d5a57');
      }
    }
  }

  if (kind === HOUSE.canopy) open();
  else for (let n = 0; n < count; n++) facade(n);
  if (pitched && count === 4) gables();
  else if (pitched) hipped();
  else flatRoof();
}
