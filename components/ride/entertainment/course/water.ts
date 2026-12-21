import * as T from 'three';
import type { VirtualCourse } from '@/lib/ride/virtual-course';

function lakeLevel(course: VirtualCourse) {
  return course.minElevationM - 2.5;
}

// Both routes always advance towards -Z. Extending west from the verge keeps
// the rows ordered even when the slope is wider than the bend radius.
function waterline(top: T.Vector3, d: number, level: number) {
  const h = top.y - level;
  const reach = 5 + 1.24 * h + (2 + h * 0.17) * Math.sin(d * 0.067)
    + 1.25 * Math.sin(d * 0.27) + 0.56 * Math.sin(d * 0.8);
  return new T.Vector3(top.x - reach, level, top.z);
}

type Point = T.Vector3;
type Face = (tint: string, light: number, ...points: Point[]) => void;

export function shoreline(
  start: number,
  length: number,
  course: VirtualCourse,
  verge: (d: number, side: number) => Point,
  face: Face,
) {
  const level = lakeLevel(course);
  const edges: Point[] = [];
  const rows = Array.from({ length: length + 1 }, (_, i) => {
    const d = start + i;
    const top = verge(d, -6.5);
    const edge = waterline(top, d, level);
    const beach = edge.clone().add(new T.Vector3(1, 0.46, 0));
    const ledge = top.clone().lerp(beach, 0.32 + 0.08 * Math.sin(d * 0.19));
    const rock = top.clone().lerp(beach, 0.69 + 0.08 * Math.cos(d * 0.12));
    const relief = (top.y - level) * 0.09;
    ledge.y += relief * Math.sin(d * 0.14);
    rock.y -= relief * Math.cos(d * 0.21);
    return [verge(d, -3.5), verge(d, -5), top, ledge, rock, beach, edge, edge.clone().add(new T.Vector3(-2, -1, 0))];
  });
  const tints = ['#c68647', '#ae7948', '#956c49', '#705953', '#625459', '#483d43', '#38434a'];
  function panel(a: Point[], b: Point[], i: number, shade: number) {
    face(tints[i], shade, a[i], a[i + 1], b[i]);
    face(tints[i], shade * 0.91, a[i + 1], b[i + 1], b[i]);
  }
  let anchor = rows[0];
  return {
    edges,
    pine(d: number, fraction: number) {
      return rows[d - start][2].clone().lerp(anchor[3], fraction);
    },
    draw(d: number, random: () => number) {
      const j = d - start;
      const a = rows[j], b = rows[j + 1];
      const shade = () => 0.82 + 0.12 * Math.sin(d * 0.16) + random() * 0.18;
      panel(a, b, 0, shade());
      panel(a, b, 1, shade());
      // Fan the metre-spaced verge into broad facets on the high cliffs.
      const step = rows[j - j % 5][2].y > level + 18 ? 5 : 1;
      if (j % step === 0) anchor = a;
      face(tints[2], shade(), a[2], anchor[3], b[2]);
      const light = shade();
      if ((j + 1) % step === 0) {
        face(tints[2], light, anchor[3], b[3], b[2]);
        for (let i = 3; i < tints.length; i++) panel(anchor, b, i, light);
        edges.push(anchor[6]);
        if (j + 1 === length) edges.push(b[6]);
      }
      return { left: a[0], right: b[0], stone: step === 1 ? a[6] : null };
    },
  };
}

export function water(course: VirtualCourse) {
  const level = lakeLevel(course);
  const time = { value: 0 };
  const material = new T.ShaderMaterial({
    uniforms: { time, level: { value: level } },
    vertexShader: `
      varying vec3 lake;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        lake = vec3(world.xz, uv.x);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float time, level;
      varying vec3 lake;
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
        float light = max(0., dot(ray / range, vec2(-.1376, -.9905)));
        float sun = pow(smoothstep(.95, 1., light), 3.);
        vec3 color = mix(vec3(.08,.25,.31), vec3(.26,.51,.57), smoothstep(0.,96.,d));
        color += (.024 * wave + .12 * smoothstep(1.7,2.8,wave)) * detail;
        color += vec3(1.,.56,.22) * sun * (.2 + .73 * smoothstep(1.35,2.5,wave) * detail);
        float edge = lake.z + .045 * wave;
        color = mix(color, vec3(.32,.63,.6), .48 * (1. - smoothstep(0.,3.5,edge)));
        color += .22 * (1. - smoothstep(.03,.27 + .08*sin(time + lake.x),edge));
        // Broad bands of wind keep the far lake from turning into flat sky.
        float breeze = sin(p.y * .33 + 2. * sin(p.x * .045 + time * .05)) * sin(p.y * .1 - p.x * .03);
        color += .035 * breeze * smoothstep(20.,90.,d) * (1. - smoothstep(1.5,5.,length(fwidth(p))));
        vec3 haze = mix(vec3(.894,.667,.627), vec3(.29,.48,.56), smoothstep(0.,1.,height / (.2 * range)));
        color = mix(color, haze, smoothstep(60.,330.,d));
        gl_FragColor = vec4(color, 1.);
      }`,
  });
  const plane = new T.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) plane.attributes.uv.setX(i, 10);
  const mesh = new T.Mesh(plane, material);
  mesh.renderOrder = 2;
  return {
    mesh,
    update(camera: T.Camera, dt: number) {
      time.value += dt;
      mesh.position.copy(camera.position).y = level;
    },
    shallows(edges: Point[]) {
      // Share the bank's exact waterline and bias the coplanar strip towards
      // the viewer so the deep surface never overwrites the foam.
      const strip = new T.PlaneGeometry(1, 1, 1, edges.length - 1);
      for (const [i, edge] of edges.entries()) {
        for (const j of [0, 1]) {
          const offset = j ? 5 : -0.5;
          strip.attributes.position.setXYZ(i * 2 + j, edge.x - offset, level, edge.z);
          strip.attributes.uv.setX(i * 2 + j, offset);
        }
      }
      const shallow = material.clone();
      shallow.uniforms.time = time;
      shallow.side = T.DoubleSide;
      shallow.polygonOffset = true;
      shallow.polygonOffsetFactor = shallow.polygonOffsetUnits = -1;
      const ribbon = new T.Mesh(strip, shallow);
      ribbon.renderOrder = 1;
      return ribbon;
    },
  };
}
