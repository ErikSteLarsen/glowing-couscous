import * as T from 'three';
import { COVER, drivable, FLOOR, GRID, HOUSE, marked, STREET, TILE, TRENCH, type City, type Outline } from './town-data';
import { DASH, ROAD } from './road';
import type { water } from './water';

const COVERS: Record<number, string> = {
  [COVER.wood]: '#4d7043', [COVER.grass]: '#86a95c', [COVER.farm]: '#b3b169', [COVER.paved]: '#b5aea4', [COVER.pitch]: '#5f9a55',
  [COVER.sand]: '#d6c193', [COVER.bed]: '#b0675c', [COVER.pond]: '#4d8ba3', [COVER.works]: '#a5a099', [COVER.platform]: '#a29a90', [COVER.town]: '#b1a99e', [COVER.bare]: '#a19d96',
};
const SURFACES: Record<number, string> = {
  [STREET.road]: ROAD.asphalt, [STREET.service]: '#50535f', [STREET.pedestrian]: '#bcaf9f', [STREET.path]: '#b9aa94',
  [STREET.cycleway]: '#7d6f72', [STREET.track]: '#a08e70', [STREET.motorway]: ROAD.asphalt, [STREET.rail]: '#857a71',
};
const LAWN = '#7f9f5b', PAVING = '#aca59b', WALK = '#b4aca3', PAINT = '#efe7da', SHORE = '#7f8656';

/** Edge lines are two pixels wide to stay smooth, and paler asphalt instead of white to look as thin as they are. */
const EDGE = '#a19fa3';
/** Metres of kerb beside the asphalt. */
export const KERB = 0.4;

/** Paints the streets, yards, parks and railways of one tile, seen from straight above. The river is left clear. */
function paint(p: CanvasRenderingContext2D, city: City, i: number, j: number, pixels: number, detailed: boolean, landings: readonly Outline[]) {
  const scale = pixels / TILE;
  p.setTransform(1, 0, 0, 1, 0, 0);
  p.globalCompositeOperation = 'source-over';
  p.fillStyle = LAWN;
  p.fillRect(0, 0, pixels, pixels);
  p.setTransform(scale, 0, 0, scale, -i * TILE * scale, -j * TILE * scale);
  p.lineJoin = p.lineCap = 'round';
  const trace = (line: Outline, close: boolean) => {
    p.moveTo(line[0], line[1]);
    for (let n = 2; n < line.length; n += 2) p.lineTo(line[n], line[n + 1]);
    if (close) p.closePath();
  };
  const stroke = (line: Outline, width: number, tint: string, close = false) => {
    p.beginPath();
    trace(line, close);
    p.lineWidth = width;
    p.strokeStyle = tint;
    p.stroke();
  };
  for (const { kind, lines } of city.areas(i, j)) {
    p.beginPath();
    for (const line of lines) trace(line, true);
    p.fillStyle = COVERS[kind];
    p.fill('evenodd');
    if (kind === COVER.pitch && detailed) stroke(lines[0], 0.3, PAINT, true);
  }
  p.fillStyle = COVERS[COVER.wood];
  p.beginPath();
  for (const { x, z } of city.woods(i, j)) {
    p.moveTo(x + FLOOR, z);
    p.arc(x, z, FLOOR, 0, Math.PI * 2);
  }
  p.fill();
  const buildings = city.footprints(i, j);
  const apron: Partial<Record<number, number>> = { [HOUSE.block]: 11, [HOUSE.office]: 16, [HOUSE.shop]: 18, [HOUSE.works]: 18, [HOUSE.school]: 9, [HOUSE.church]: 6, [HOUSE.home]: 1.6 };
  for (const { kind, outline } of buildings) if (apron[kind]) stroke(outline, apron[kind], PAVING, true);
  // The ground is a little darker right beside a wall, so houses stand in the grass instead of on it.
  if (detailed) {
    p.beginPath();
    for (const { outline } of buildings) trace(outline, true);
    p.strokeStyle = 'rgba(58, 50, 44, 0.16)';
    for (const width of [3, 1.8, 0.9]) {
      p.lineWidth = width;
      p.stroke();
    }
  }
  p.fillStyle = WALK;
  p.beginPath();
  for (const landing of landings) trace(landing, true);
  p.fill();
  const streets = city.streets(i, j);
  for (const { kind, width, line } of streets)
    if (kind === STREET.road) stroke(line, width + 4.4, WALK);
  for (const { kind, width, line } of streets) {
    if (drivable(kind)) continue;
    stroke(line, kind === STREET.rail ? 6 : width, SURFACES[kind]);
    if (kind !== STREET.rail || !detailed) continue;
    p.lineCap = 'butt';
    p.setLineDash([0.3, 0.5]);
    stroke(line, 2.5, '#5b4c46');
    p.setLineDash([]);
    stroke(line, 1.62, '#d8d2cb');
    stroke(line, 1.42, '#766a62');
    p.lineCap = 'round';
  }
  // Every kerb first, then all the asphalt, so streets open into each other and no kerb runs across a junction.
  const paved = streets.filter(({ kind }) => drivable(kind)), main = paved.filter(({ kind, width }) => marked(kind, width));
  if (detailed) for (const { width, line } of paved) stroke(line, width + 2 * KERB, ROAD.kerb);
  for (const { kind, width, line } of paved) if (kind === STREET.service) stroke(line, width, SURFACES[kind]);
  for (const { kind, width, line } of paved) if (kind !== STREET.service) stroke(line, width, SURFACES[kind]);
  if (detailed) {
    // Edge lines are a white road with a slightly narrower one on top. Side streets then cover them where they come in.
    for (const { width, line } of main) stroke(line, width - 0.4, EDGE);
    for (const { kind, width, line } of paved) if (kind !== STREET.service) stroke(line, marked(kind, width) ? width - 1.04 : width, SURFACES[kind]);
  }
  if (detailed) {
    p.lineCap = 'butt';
    p.setLineDash([...DASH]);
    for (const { line } of main) stroke(line, 0.16, ROAD.line);
    p.setLineDash([]);
    for (const { line } of city.crossings(i, j)) {
      p.setLineDash([0.5, 0.5]);
      stroke(line, 3, PAINT);
      p.setLineDash([]);
    }
    p.lineCap = 'round';
  }
  const water = city.water(i, j);
  if (!water.length && !city.trench.length) return;
  for (const [stone, width, tint] of [[false, 3.4, SHORE], [true, 5, '#968f86']] as const) {
    p.beginPath();
    for (const { line } of water)
      for (let n = 0; n < line.length; n += 2) {
        const m = (n + 2) % line.length;
        if (city.quay((line[n] + line[m]) / 2, (line[n + 1] + line[m + 1]) / 2) !== stone) continue;
        p.moveTo(line[n], line[n + 1]);
        p.lineTo(line[m], line[m + 1]);
      }
    p.lineWidth = width;
    p.strokeStyle = tint;
    p.stroke();
  }
  // All outlines at once, so islands stay dry.
  p.globalCompositeOperation = 'destination-out';
  p.beginPath();
  for (const { line } of water) trace(line, true);
  p.fill('evenodd');
  if (!city.trench.length) return;
  p.lineCap = 'butt';
  stroke(city.trench, TRENCH * 2, '#000');
}

/** Metres across one square of water above the sea. */
const SQUARE = 10;

/** The ground of the city, a tile at a time. */
export function cityGround(city: City, renderer: T.WebGLRenderer, lake: ReturnType<typeof water>, small: boolean, landings: readonly Outline[]) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  function texture(i: number, j: number, near: boolean) {
    const pixels = (near ? 1024 : 256) / (small ? 2 : 1);
    canvas.width = canvas.height = pixels;
    paint(context, city, i, j, pixels, near, landings);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = near ? 8 : 4;
    map.flipY = false;
    // Hand it to the graphics card now, so one canvas serves every tile.
    renderer.initTexture(map);
    return map;
  }

  function land(i: number, j: number, near: boolean) {
    const cells = near ? TILE / GRID : 8, step = TILE / cells, row = cells + 3;
    const position = new Float32Array(row * row * 3), uv = new Float32Array(row * row * 2), normal = new Float32Array(row * row * 3);
    const x0 = i * TILE, z0 = j * TILE;
    const slope = new T.Vector3();
    for (let v = 0, n = 0; v < row; v++)
      for (let u = 0; u < row; u++, n++) {
        // The outermost ring hangs down and hides the seam to a coarser neighbour.
        const a = T.MathUtils.clamp(u - 1, 0, cells), b = T.MathUtils.clamp(v - 1, 0, cells);
        const hem = u === 0 || v === 0 || u === row - 1 || v === row - 1;
        const x = x0 + a * step, z = z0 + b * step;
        position.set([a * step, city.height(x, z) - (hem ? 7 : 0), b * step], n * 3);
        uv.set([a / cells, b / cells], n * 2);
        slope.set(city.natural(x - 6, z) - city.natural(x + 6, z), 12, city.natural(x, z - 6) - city.natural(x, z + 6)).normalize().toArray(normal, n * 3);
      }
    const faces: number[] = [];
    for (let v = 0; v < row - 1; v++)
      for (let u = 0; u < row - 1; u++) {
        const n = v * row + u;
        faces.push(n, n + row, n + 1, n + 1, n + row, n + row + 1);
      }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new T.BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geometry.setIndex(faces);
    const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ map: texture(i, j, near), alphaTest: 0.5, side: T.DoubleSide }));
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Banks of stone or earth down to the water along the true shoreline, and foam where they meet it. */
  function banks(i: number, j: number, near: boolean, wall: (tint: string, a: T.Vector3, b: T.Vector3, low: number) => void) {
    const x0 = i * TILE, z0 = j * TILE;
    const runs: Array<Array<[number, number, number, number]>> = [];
    for (const { line } of city.water(i, j)) {
      let turn = 0;
      for (let n = 0; n < line.length; n += 2) {
        const m = (n + 2) % line.length;
        turn += line[n] * line[m + 1] - line[m] * line[n + 1];
      }
      let run: Array<[number, number, number, number]> | undefined;
      for (let n = 0; n < line.length; n += 2) {
        const m = (n + 2) % line.length;
        const a = [line[n], line[n + 1]], along = [line[m] - a[0], line[m + 1] - a[1]];
        const length = Math.hypot(along[0], along[1]), parts = Math.ceil(length / (near ? 6 : 20));
        const inward = [(-along[1] / length) * Math.sign(turn), (along[0] / length) * Math.sign(turn)];
        for (let q = 0; q < parts; q++) {
          const [p, r] = [q / parts, (q + 1) / parts].map((t) => [a[0] + along[0] * t, a[1] + along[1] * t]);
          const inside = p[0] >= x0 && p[0] < x0 + TILE && p[1] >= z0 && p[1] < z0 + TILE;
          if (!inside) { run = undefined; continue; }
          wall(city.quay(a[0] + along[0] / 2, a[1] + along[1] / 2) ? '#8f8a84' : '#6f7349', new T.Vector3(p[0] - x0, city.height(p[0], p[1]) + 0.02, p[1] - z0), new T.Vector3(r[0] - x0, city.height(r[0], r[1]) + 0.02, r[1] - z0), city.waterLevel(p[0], p[1]) - 1.5);
          if (!near) continue;
          if (!run) runs.push((run = [[p[0] - x0, p[1] - z0, inward[0], inward[1]]]));
          run.push([r[0] - x0, r[1] - z0, inward[0], inward[1]]);
        }
      }
    }
    return runs.length ? lake.fringe(runs, city.lakes ? (x, z) => city.waterLevel(x + x0, z + z0) : lake.level) : undefined;
  }

  /** Water above the sea in one tile, at its measured height: squares over the water, whose shore the ground covers. */
  function pool(i: number, j: number) {
    const water = city.water(i, j);
    if (!city.lakes || !water.length) return;
    const cells = TILE / SQUARE, x0 = i * TILE, z0 = j * TILE, wet = new Set<number>();
    const mark = (x: number, z: number) => {
      const a = Math.floor((x - x0) / SQUARE), b = Math.floor((z - z0) / SQUARE);
      if (a >= 0 && b >= 0 && a < cells && b < cells) wet.add(b * cells + a);
    };
    for (const { line } of water)
      for (let n = 0; n < line.length; n += 2) {
        const m = (n + 2) % line.length, dx = line[m] - line[n], dz = line[m + 1] - line[n + 1], parts = Math.ceil(Math.hypot(dx, dz) / (SQUARE / 3));
        for (let q = 0; q <= parts; q++) mark(line[n] + (dx * q) / (parts || 1), line[n + 1] + (dz * q) / (parts || 1));
      }
    for (let b = 0; b < cells; b++) for (let a = 0; a < cells; a++) {
      const x = x0 + (a + 0.5) * SQUARE, z = z0 + (b + 0.5) * SQUARE;
      if (!wet.has(b * cells + a) && city.wet(x, z)) wet.add(b * cells + a);
    }
    const squares = [...wet].map((n) => [n % cells, Math.floor(n / cells)]).filter(([a, b]) => !lake.mesh.visible || city.waterLevel(x0 + (a + 0.5) * SQUARE, z0 + (b + 0.5) * SQUARE) > 0);
    return squares.length ? lake.sheet(squares.map(([a, b]) => [a * SQUARE, b * SQUARE]), SQUARE, (x, z) => city.waterLevel(x + x0, z + z0)) : undefined;
  }

  /** The hills around the city, with a hole wherever a tile of the city is shown. */
  function hills() {
    const { x, z, step, nx, nz, h, cover } = city.hills;
    const geometry = new T.PlaneGeometry((nx - 1) * step, (nz - 1) * step, nx - 1, nz - 1).rotateX(-Math.PI / 2);
    geometry.translate(x + ((nx - 1) * step) / 2, 0, z + ((nz - 1) * step) / 2);
    const colours = new Float32Array(nx * nz * 3), tone = new T.Color(), wood = new T.Color('#587a50'), field = new T.Color('#93a56c'), town = new T.Color('#a7a58c'), lakes = new T.Color('#6f9fb4'), rock = new T.Color('#9b978f');
    const forest = new T.Color('#3d5f3c'), covers = [field, forest, town, lakes];
    for (let n = 0; n < h.length; n++) {
      const rough = Math.sin(n * 12.9898) * 43758.5453, random = rough - Math.floor(rough);
      if (cover) {
        geometry.attributes.position.setY(n, h[n] + (cover[n] === '1' ? random * 12 : 0));
        tone.copy(covers[Number(cover[n])]);
        // Bare rock above the trees.
        if (cover[n] === '0') tone.lerp(rock, T.MathUtils.smoothstep(h[n], 750, 1000));
      } else {
        geometry.attributes.position.setY(n, h[n] + (h[n] > 60 ? random * 12 : 0));
        tone.copy(town).lerp(field, T.MathUtils.smoothstep(h[n], 12, 40)).lerp(wood, T.MathUtils.smoothstep(h[n], 45, 95));
      }
      // Forest seen from afar is uneven, with darker and lighter crowns.
      tone.multiplyScalar(cover?.[n] === '3' ? 1 : cover?.[n] === '1' ? 0.8 + random * 0.4 : 0.92 + random * 0.14);
      tone.toArray(colours, n * 3);
    }
    geometry.setAttribute('color', new T.BufferAttribute(colours, 3));
    const shape = geometry.toNonIndexed();
    geometry.dispose();
    shape.computeVertexNormals();
    const SIDE = Math.max(128, 2 ** Math.ceil(Math.log2((Math.max(nx, nz) * step) / TILE + 2))), west = Math.floor(x / TILE), north = Math.floor(z / TILE);
    const holes = new Uint8Array(SIDE * SIDE);
    const shown = new T.DataTexture(holes, SIDE, SIDE, T.RedFormat);
    shown.needsUpdate = true;
    const material = new T.MeshLambertMaterial({ vertexColors: true });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.shown = { value: shown };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 tile;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\ntile = (position.xz / ${TILE}. - vec2(${west}., ${north}.)) / ${SIDE}.;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 tile; uniform sampler2D shown;')
        .replace('void main() {', 'void main() {\nif (texture2D(shown, tile).r > .5) discard;');
    };
    const mesh = new T.Mesh(shape, material);
    if (cover) {
      // The same hills deeper down, seen instead of the sky where a steep one stands higher than the last tile of the town.
      const under = new T.Mesh(shape, new T.MeshLambertMaterial({ vertexColors: true }));
      under.position.y = -40;
      under.renderOrder = 1;
      mesh.add(under);
    }
    return {
      mesh,
      cut(i: number, j: number, hole: boolean) {
        const n = (j - north) * SIDE + i - west;
        if (i < west || j < north || i >= west + SIDE || j >= north + SIDE) return;
        holes[n] = hole ? 255 : 0;
        shown.needsUpdate = true;
      },
      dispose: () => shown.dispose(),
    };
  }
  return { land, banks, pool, hills };
}
