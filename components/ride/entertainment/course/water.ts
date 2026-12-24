import * as T from 'three';
import type { VirtualCourse } from '@/lib/ride/virtual-course';
import type { Mood } from './mood';

export function lakeLevel(course: VirtualCourse) {
  // A real river lies at sea level; an invented lake just below the road.
  return course.road ? 0 : course.minElevationM - 2.5;
}

/** One unbroken waterline: [x, z] per row. */
export type Shore = { edges: Array<[number, number]>; out: number };

export function water(course: VirtualCourse) {
  const level = lakeLevel(course);
  const time = { value: 0 };
  // The shader mixes display colours directly, like the backdrop it has to meet.
  const raw = (tint: string) => new T.Color().setStyle(tint, T.LinearSRGBColorSpace);
  const tints = Object.fromEntries(['near', 'far', 'foam', 'horizon', 'below', 'glitter'].map((name) => [name, { value: new T.Color() }]));
  const material = new T.ShaderMaterial({
    uniforms: { time, sunward: { value: course.road ? new T.Vector2(-0.887, -0.462) : new T.Vector2(-0.1376, -0.9905) }, ...tints },
    vertexShader: `
      varying vec3 lake;
      varying float level;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        lake = vec3(world.xz, uv.x);
        level = world.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float time;
      uniform vec2 sunward;
      uniform vec3 near, far, foam, horizon, below, glitter;
      varying vec3 lake;
      varying float level;
      void main() {
        vec2 ray = lake.xy - cameraPosition.xz;
        float range = length(ray);
        float height = cameraPosition.y - level;
        float d = length(vec2(range, height));
        vec2 p = lake.xy;
        float phase = sin(p.x * 1.6 + p.y * .7 + time * .38) + sin(p.y * 1.9 - p.x * .4);
        float wave = sin(p.y * 5. + phase + time)
                   + sin(p.x * 3. - p.y * 4. + phase + time * .83)
                   + sin(p.y * 8. + p.x * .7 + time * .54);
        float detail = (1. - smoothstep(35., 140., d)) * (1. - smoothstep(.12,.54,length(fwidth(p))));
        float light = max(0., dot(ray / range, sunward));
        float sun = pow(smoothstep(.95, 1., light), 3.);
        vec3 color = mix(near, far, smoothstep(0.,96.,d));
        color += (.024 * wave + .12 * smoothstep(1.7,2.8,wave)) * detail;
        color += glitter * sun * (.2 + .73 * smoothstep(1.35,2.5,wave) * detail);
        float edge = lake.z + .045 * wave;
        color = mix(color, foam, .48 * (1. - smoothstep(0.,3.5,edge)));
        color += .22 * (1. - smoothstep(.03,.27 + .08*sin(time + lake.x),edge));
        // Broad bands of wind keep the far lake from turning into flat sky.
        float breeze = sin(p.y * .33 + 2. * sin(p.x * .045 + time * .05)) * sin(p.y * .1 - p.x * .03);
        color += .035 * breeze * smoothstep(20.,90.,d) * (1. - smoothstep(1.5,5.,length(fwidth(p))));
        vec3 haze = mix(horizon, below, smoothstep(0.,1.,height / (.2 * range)));
        color = mix(color, haze, smoothstep(60.,330.,d));
        gl_FragColor = vec4(color, 1.);
      }`,
  });
  const span = course.road ? 5000 : 1400;
  const plane = new T.PlaneGeometry(span, span).rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) plane.attributes.uv.setX(i, 10);
  const mesh = new T.Mesh(plane, material);
  mesh.renderOrder = 2;
  /** Foam and shallows beside runs of shoreline: each point with the direction out over the water. */
  function fringe(runs: Array<ReadonlyArray<readonly [x: number, z: number, outX: number, outZ: number]>>, surface: number | ((x: number, z: number) => number)) {
    // Share the bank's exact waterline and bias the coplanar strip towards
    // the viewer so the deep surface never overwrites the foam.
    const position: number[] = [], uv: number[] = [], index: number[] = [];
    for (const run of runs)
      for (const [i, [x, z, outX, outZ]] of run.entries()) {
        const n = uv.length / 2;
        for (const offset of [-0.5, 5]) {
          position.push(x + outX * offset, typeof surface === 'number' ? surface : surface(x, z), z + outZ * offset);
          uv.push(offset, 0);
        }
        if (i) index.push(n - 2, n - 1, n, n - 1, n + 1, n);
      }
    const strip = new T.BufferGeometry();
    strip.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    strip.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    strip.setIndex(index);
    const shallow = material.clone();
    shallow.uniforms = material.uniforms;
    shallow.side = T.DoubleSide;
    shallow.polygonOffset = true;
    shallow.polygonOffsetFactor = shallow.polygonOffsetUnits = -1;
    const ribbon = new T.Mesh(strip, shallow);
    ribbon.renderOrder = 1;
    return ribbon;
  }
  /** Open water above the sea, as squares with their first corner at each place. */
  function sheet(places: ReadonlyArray<readonly number[]>, size: number, surface: (x: number, z: number) => number) {
    const position = places.flatMap(([x, z]) => [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]].flatMap(([a, b]) => [x + a * size, surface(x + a * size, z + b * size), z + b * size]));
    const squares = new T.BufferGeometry();
    squares.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    squares.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(places.length * 12).fill(10), 2));
    const pool = new T.Mesh(squares, material.clone());
    pool.material.uniforms = material.uniforms;
    pool.renderOrder = 2;
    return pool;
  }
  return {
    mesh,
    level,
    fringe,
    sheet,
    /** Takes the water colours part of the way from one mood to another. */
    tint(from: Mood, to: Mood, mix: number) {
      const colours = ({ water, haze, glitter }: Mood) => [...water, ...haze, glitter];
      const target = colours(to);
      for (const [i, tint] of colours(from).entries()) {
        const { value } = Object.values(tints)[i];
        value.copy(raw(tint)).lerp(raw(target[i]), mix);
      }
    },
    update(camera: T.Camera, dt: number) {
      time.value += dt;
      mesh.position.copy(camera.position).y = level;
    },
    /** Foam and shallows along each run of waterline. The bank is at `x`, the water towards `out`, both relative to the section like `surface`. */
    shallows(runs: Shore[], surface: number) {
      return fringe(runs.map(({ edges, out }) => edges.map(([x, z]) => [x, z, out, 0] as const)), surface);
    },
  };
}
