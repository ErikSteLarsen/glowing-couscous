import { MathUtils } from 'three';
import { BRASS, cloud, CREAM, disc, eye, fringe, hoop, hovering, INK, onCue, shifted, standing, TURN, tube, turned } from './delivery-hot-parts';
import { pip } from './delivery-pip';
import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';

const { sin, cos, PI } = Math;
const CLAY = '#b54c37', CLAY_LIGHT = '#d9694a', CLAY_DARK = '#87352f', IRON = '#2b2533', HOT = '#ff8923';

function potter(k: Kit) {
  const f = standing(k, 0, 20);
  turned(k, f, 0, -2, 0, [[3, 0, CLAY_DARK], [3.2, 2, CLAY_DARK], [5, 4.4, CLAY], [4.8, 5.8, '#f0b277'], [4.6, 6.4, CLAY], [3, 8.2, CLAY_LIGHT]], 11);
  turned(k, f, 0, 5.8, 0, [[2.8, 0, CLAY_DARK], [3.9, 1.4, CLAY_LIGHT], [3.5, 2.6, CREAM], [3.3, 2.9, CLAY_LIGHT], [2, 3.8, CLAY]], 11);
  for (const side of [-1, 1]) {
    tube(k, f, [[3.6 * side, 7.6, 0.4, 0.6], [5.6 * side, 6.2, 1.8, 0.5], [3.4 * side, 4.6, 4.4, 0.45]], CLAY_LIGHT);
    k.ball(f, 3 * side, 4.6, 4.7, 0.75, '#e98360', 0.6, 7, 4);
  }
  // The little bowl it is working on.
  turned(k, f, 0, 3.6, 5.4, [[0.9, 0, '#55a7a0'], [1.9, 1.6, '#7fd0c2'], [1.5, 1.7, INK]], 9);
  k.moving(shifted(f, 0, 9.4, 0), (m, at) => {
    turned(m, at, 0, 0, 0, [[1.9, 0, CLAY_DARK], [3.1, 1.2, CLAY_LIGHT], [3.1, 2.7, CLAY], [2, 3.8, '#f0b277'], [2.5, 4.4, CLAY_LIGHT], [1.9, 4.5, '#4a2230']], 11);
    for (const side of [-1, 1]) {
      hoop(m, at, 3.2 * side, 2.1, 0, 1.25, 0.32, CLAY_DARK, side > 0 ? -PI / 2 : PI / 2, side > 0 ? PI / 2 : PI * 1.5, 7);
      eye(m, at, 1.15 * side, 2.2, 2.55, 0.95);
      m.beam(at, [0.5 * side, 3.5, 3], [1.9 * side, 3.75, 2.7], 0.24, CLAY_DARK);
    }
    hoop(m, at, 0, 1.2, 2.95, 0.6, 0.12, '#4a2230', PI * 1.1, PI * 1.9, 5);
  }, (head, seconds, gap) => {
    head.rotation.y = 0.12 * sin(seconds * 0.8) - 0.52 * onCue(gap);
    head.rotation.z = 0.06 * sin(seconds * 1.3);
  });
}

function cauldron(k: Kit) {
  const f = k.afloat(0, -36);
  turned(k, f, 0, -2.5, 0, [[6, 0, IRON], [9.4, 4, '#3b3344'], [9.8, 8, '#4a4052'], [8.6, 12, '#3b3344'], [8.4, 13, '#5f5265'], [10.4, 14, '#75667a'], [9, 14.1, '#4a4052'], [8.6, 13.2, HOT]], 12);
  k.glow(() => k.pillar(f, 0, 10.9, 0, 8.7, 0.25, '#ff7b2a', 8.7, 12));
  for (const side of [-1, 1]) {
    k.beam(f, [9.4 * side, 9, 0], [12.4 * side, 9.6, 0], 0.9, '#5f5265');
    k.beam(f, [12.4 * side, 9.6, 0], [12.2 * side, 5.4, 0], 0.9, '#5f5265');
    k.beam(f, [12.2 * side, 5.4, 0], [9.4 * side, 5, 0], 0.9, '#5f5265');
    for (const up of [3, 6]) k.ball(f, 6 * side, up, 7.4, 0.5, '#8a7b8e', 0.5, 6, 3);
  }
  tube(k, f, [[-1, 9, 1, 0.8], [6, 19, 3.6, 0.65], [9.4, 24, 5, 0.75]], ['#a56b3d', '#c98a4e']);
  k.ball(f, 9.8, 24.6, 5.1, 1.1, '#e0a45c', 1.1, 7, 4);
  for (const i of [0, 1, 2]) k.moving(shifted(f, [-4.6, 0.4, 4.4][i], 11.1, [2.4, 4.6, 0.6][i]), (m, at) => m.glow(() => {
    m.ball(at, 0, 0.6, 0, 2.7, ['#ffb03a', '#ff8d2e', '#ffc750'][i], 2.4, 9, 5);
    m.ball(at, -0.9, 2, 1.2, 0.5, '#fff0b0', 0.4, 6, 3);
  }), (bubble, seconds) => {
    const swell = 0.12 + 0.88 * Math.max(0, sin(seconds * 1.1 + i * 2.1));
    bubble.scale.setScalar(swell);
  });
}

function bellows(k: Kit) {
  const f = standing(k, 0, 25), wood = '#5b3228', trim = '#8a4d35';
  for (const side of [-1, 1]) for (const z of [-3, 3]) k.beam(f, [5.5 * side, -3, z], [4.8 * side, 3, z], 1, trim);
  const board = (m: Shapes, at: Frame, y: number, tint: string) => {
    const outline = [[-8.5, 1.3], [-3, 4.2], [5, 4.6], [8.6, 2.4], [8.6, -2.4], [5, -4.6], [-3, -4.2], [-8.5, -1.3]];
    for (const up of [y, y + 0.8]) m.poly(at, tint, outline.map(([x, z]) => [x + 8.5, up, z] as const));
    outline.forEach(([x, z], i) => {
      const [u, v] = outline[(i + 1) % outline.length];
      m.quad(trim, at(x + 8.5, y, z), at(u + 8.5, y, v), at(u + 8.5, y + 0.8, v), at(x + 8.5, y + 0.8, z));
      m.ball(at, x * 0.92 + 8.5, y + 0.45, z * 1.02, 0.34, BRASS, 0.34, 6, 3);
    });
  };
  const hinge = shifted(f, -8.5, 3.4, 0);
  board(k, hinge, 0, wood);
  tube(k, f, [[-7.8, 4, 0, 1.4], [-10, 4, 0, 0.9], [-12.4, 4, 0, 0.6]], ['#c98a3a', BRASS]);
  k.glow(() => k.ball(f, -12.6, 4, 0, 0.62, '#ffb347', 0.62, 7, 4));
  tube(k, f, [[8.4, 3.8, 0, 0.7], [11.6, 3.8, 0, 0.55]], trim);
  const squeeze = (seconds: number, gap: number) => 0.42 + 0.11 * sin(seconds * 1.7) - 0.28 * onCue(gap) * Math.max(0, sin(seconds * 3.2));
  k.moving(shifted(hinge, 0, 0.8, 0), (m, at) => {
    board(m, at, 0, '#6f3e30');
    tube(m, at, [[16.8, 0.4, 0, 0.7], [20, 0.4, 0, 0.55]], trim);
    m.pillar(at, 9.5, 0.8, 0, 1.5, 0.25, BRASS, 1.5, 8);
  }, (top, seconds, gap) => { top.rotation.z = squeeze(seconds, gap); });
  // Leather pleats fan out between the boards; a taller wedge simply stretches.
  k.moving(shifted(hinge, 0, 0.8, 0), (m, at) => {
    for (const side of [-1, 1]) for (let fold = 0; fold < 6; fold++) {
      const low = fold / 6, high = (fold + 1) / 6, out = 1 - 0.14 * (fold % 2), next = 1 - 0.14 * ((fold + 1) % 2);
      const tint = fold % 2 ? '#c5312f' : '#e8503f';
      m.quad(tint, at(0.6, 0, 1.1 * side), at(13.5, 13.5 * low, 4.4 * side * out), at(13.5, 13.5 * high, 4.4 * side * next), at(0.6, 0, 1.1 * side));
      m.quad(tint, at(13.5, 13.5 * low, 4.4 * side * out), at(16.6, 16.6 * low, 2.2 * side * out), at(16.6, 16.6 * high, 2.2 * side * next), at(13.5, 13.5 * high, 4.4 * side * next));
    }
  }, (pleats, seconds, gap) => { pleats.scale.y = Math.max(0.05, Math.tan(squeeze(seconds, gap))); });
}

function oven(k: Kit) {
  const f = standing(k, 0, -15);
  k.box(f, 0, -1.5, 0, 9.6, 2.4, 8, '#4d3240');
  turned(k, f, 0, 0.9, 0, [[4.7, 0, '#a5523f'], [4.7, 2.4, '#bd6548'], [4, 4.4, '#cf7a55'], [2.4, 5.8, '#bd6548'], [0.02, 6.4, '#a5523f']], 12);
  for (let i = 0; i < 9; i++) {
    const angle = (i / 8) * PI;
    k.box(f, cos(angle) * 2.7, 1.5 + sin(angle) * 2.7, 4.2, 1, 0.85, 1.3, i % 2 ? '#ffd2a0' : '#e79a6b');
  }
  k.glow(() => {
    k.poly(f, '#ffae3d', Array.from({ length: 9 }, (_, i) => [cos((i / 8) * PI) * 2.4, 1.6 + sin((i / 8) * PI) * 2.4, 4.75] as const));
    k.poly(f, '#fff0a0', Array.from({ length: 9 }, (_, i) => [cos((i / 8) * PI) * 1.4, 1.6 + sin((i / 8) * PI) * 1.3, 4.8] as const));
  });
  k.box(f, 0, 0.8, 5, 6.4, 0.6, 1.8, '#6b4550');
  for (const x of [-1.5, 0.3, 1.8]) k.ball(f, x, 1.8, 5.2, 0.85, '#d98a3c', 0.6, 8, 4);
  for (const z of [-1.8, 1.8]) turned(k, f, 2.4, 4.4, z, [[0.85, 0, '#7a4048'], [0.75, 4.2, '#c06a50'], [1.1, 4.3, '#ffd2a0'], [1.1, 5, '#7a4048']], 7);
  k.moving(shifted(f, -0.6, 6.6, 0.6), (m, at) => {
    m.ball(at, 0, 0.9, 0, 2.9, '#d98a3c', 1.25, 10, 5);
    m.ball(at, 0, 0.6, 0, 2.95, '#b3652c', 0.95, 10, 4);
    for (const x of [-1.5, 0, 1.5]) m.beam(at, [x - 0.5, 1.7, 1.6], [x + 0.5, 2, 0.4], 0.3, CREAM);
    pip(m, at, { y: 1.9, scale: 0.85 });
  }, (loaf, seconds, gap) => {
    const bounce = Math.abs(sin(seconds * 2.4));
    loaf.position.y = 0.6 * bounce + 5.6 * onCue(gap);
    loaf.rotation.z = 0.1 * sin(seconds * 2.4) * (1 - 0.4 * onCue(gap));
  });
}

function balloon(m: Shapes, at: Frame, x: number, y: number, z: number, size: number, tint: string, band: string) {
  const r = size * 0.36;
  m.ball(at, x, y + size * 0.6, z, r, tint, size * 0.4, 10, 6);
  m.pillar(at, x, y + size * 0.12, z, r * 0.3, size * 0.2, band, r * 0.74, 10, false);
  m.pillar(at, x, y + size * 0.55, z, r * 1.02, size * 0.1, band, r * 1.02, 10, false);
  for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) m.beam(at, [x + u * r * 0.28, y + size * 0.15, z + v * r * 0.28], [x + u * size * 0.06, y - size * 0.03, z + v * size * 0.06], 0.13, '#5b3228');
  m.box(at, x, y - size * 0.14, z, size * 0.17, size * 0.12, size * 0.17, '#c98a4e');
  m.box(at, x, y - size * 0.03, z, size * 0.2, size * 0.03, size * 0.2, '#8a4d35');
}

/** A mountain with a cold: it sniffs, sneezes a cloud and out come the balloons. */
function sneezingVolcano(k: Kit) {
  const f = hovering(k, 0, 47, 0, 0.35);
  const rings = [[29, -34], [27, 1], [21, 13], [15, 26], [10, 39]] as const;
  const rock = ['#5a3345', '#a24b39', '#69394b', '#8c4138', '#422e42'];
  const point = (ring: number, i: number) => {
    const [r, y] = rings[ring], angle = ((i % 12) / 12) * TURN + PI / 12;
    const craggy = 1 + (ring > 0 && ring < 4 ? 0.07 * sin(i % 12 * 2.6 + ring) : 0);
    return [cos(angle) * r * craggy, y + (ring === 4 ? 1.1 * sin((i % 12) * 2.1) : 0), sin(angle) * r * craggy] as const;
  };
  for (let ring = 1; ring < rings.length; ring++) for (let i = 0; i < 12; i++) {
    k.poly(f, rock[(i * 2 + ring) % 5], [point(ring - 1, i), point(ring - 1, i + 1), point(ring, i + 1)]);
    k.poly(f, rock[(i * 2 + ring + 1) % 5], [point(ring - 1, i), point(ring, i + 1), point(ring, i)]);
  }
  for (let i = 0; i < 12; i++) {
    const [a, b] = [point(4, i), point(4, i + 1)];
    k.beam(f, a, b, 1.5, i % 2 ? '#35253a' : '#4d3448');
  }
  k.glow(() => {
    k.pillar(f, 0, 37.6, 0, 9.6, 0.4, '#ffc13d', 9.6, 12);
    // Three gullies of lava down the face, wider towards the bottom.
    for (const [angle, end] of [[0.62, 3], [1.18, 14], [2.42, 1]] as const) for (let step = 0; step < 7; step++) {
      const y = 38 - ((38 - end) * step) / 7, below = 38 - ((38 - end) * (step + 0.86)) / 7;
      const out = (up: number) => 10.4 + ((39 - up) / 38) * 17.4;
      const bend = angle + 0.05 * sin(step * 2.2), next = angle + 0.05 * sin((step + 1) * 2.2), wide = 0.045 + step * 0.006;
      k.poly(f, step % 2 ? '#ffd750' : '#ff721a', [
        [cos(bend - wide) * out(y), y, sin(bend - wide) * out(y)], [cos(bend + wide) * out(y), y, sin(bend + wide) * out(y)],
        [cos(next + wide) * out(below), below, sin(next + wide) * out(below)], [cos(next - wide) * out(below), below, sin(next - wide) * out(below)],
      ]);
    }
  });
  for (const side of [-1, 1]) {
    eye(k, f, 5 * side, 28.5, 14.2, 2.7, -0.5);
    k.beam(f, [2.6 * side, 32.4, 14.6], [8 * side, 33.6, 12.6], 1.3, '#35253a');
  }
  k.ball(f, 0, 23, 17, 3.7, '#d9583c', 2.9, 9, 5);
  for (const side of [-1, 1]) k.ball(f, 1.5 * side, 21.6, 19.9, 0.75, '#5a2430', 0.6, 6, 3);
  hoop(k, f, 0, 15.5, 21.4, 3.4, 0.6, '#35253a', PI * 0.12, PI * 0.88, 7);
  k.moving(shifted(f, 0, 40, 0), (m, at) => {
    m.ball(at, -4, 1.5, 1, 5, '#ffcdb4', 4.2, 9, 6);
    m.ball(at, 4, 1.2, 0.5, 5.2, '#ffb99f', 4, 9, 6);
    m.ball(at, 0, 4.2, 0, 5.6, '#ffe1cc', 4.8, 9, 6);
  }, (steam, seconds, gap) => {
    const sneeze = 1 - MathUtils.smoothstep(gap, 85, 145), lift = 1 - MathUtils.smoothstep(gap, 40, 95);
    steam.scale.setScalar(0.35 + 0.06 * sin(seconds * 4) + 0.75 * sneeze);
    steam.position.set(6 * lift, 9 * lift, -4 * lift);
  });
  // Two flocks leave the crater as the rider comes closer. They start small and hidden inside it.
  for (const [i, start] of [128, 108].entries()) k.moving(shifted(f, 0, 27, 0), (m, at) => {
    if (i === 0) {
      balloon(m, at, 0, 0, 1, 14, '#e8402f', '#ffd35a');
      balloon(m, at, -9, 4, -2, 9, '#35bdb2', CREAM);
      balloon(m, at, 8.5, 2, -3, 8.5, '#ffc93e', '#e8402f');
    } else {
      balloon(m, at, -2, 0, 0, 11, '#ff8ab0', CREAM);
      balloon(m, at, 7, 5, -2, 9, '#6f7ff0', '#ffd35a');
    }
  }, (flock, seconds, gap) => {
    const rise = 1 - MathUtils.smoothstep(gap, start - 78, start);
    flock.scale.setScalar(0.3 + 0.7 * Math.min(1, rise * 2));
    flock.position.set((i ? -14 : 5) * rise + sin(seconds * 0.5 + i) * rise, (i ? 25 : 17) * rise + 0.7 * sin(seconds * 0.9 + i * 2), 7 * rise);
    flock.rotation.y = 0.12 * sin(seconds * 0.4 + i);
  });
  // A clay pot across the road cannot believe it either.
  const pot = standing(k, 4, -14.5);
  turned(k, pot, 0, -1, 0, [[1.8, 0, CLAY_DARK], [3.1, 2.4, CLAY], [3, 4, '#f0b277'], [2.9, 4.4, CLAY_LIGHT], [1.9, 5.6, CLAY_DARK], [2.3, 6.4, CLAY_LIGHT], [1.7, 6.5, '#4a2230']], 10);
  for (const side of [-1, 1]) {
    eye(k, pot, 1.1 * side, 3.9, 2.55, 0.95, 0.5);
    hoop(k, pot, 3 * side, 3.4, 0, 1.1, 0.28, CLAY_DARK, side > 0 ? -PI / 2 : PI / 2, side > 0 ? PI / 2 : PI * 1.5, 7);
  }
  k.ball(pot, 0, 2.2, 2.75, 0.55, '#4a2230', 0.7, 7, 4);
}

function smith(k: Kit, x: number, beat: number) {
  const f = standing(k, 0, x);
  k.box(f, 0, -2, 0, 7.6, 2.6, 5, '#4d3240');
  for (const side of [-1, 1]) k.box(f, 1.3 * side, 0.6, 0, 1.6, 2.8, 1.8, '#39323f');
  k.box(f, 0, 3.4, 0, 5, 4, 3, '#4c4455');
  k.box(f, 0, 3.9, 1.55, 3.6, 2.7, 0.2, '#a5523f');
  k.box(f, 0, 7.4, 0, 5.6, 0.4, 3.3, BRASS);
  k.box(f, 0, 7.8, 0.2, 3.2, 2.4, 2.6, '#5e5568');
  k.box(f, 0, 10.2, 0.2, 2, 0.6, 1.8, BRASS);
  k.glow(() => {
    for (const side of [-1, 1]) k.box(f, 0.75 * side, 8.8, 1.52, 0.9, 0.55, 0.12, '#ffd34d');
    k.box(f, 0, 4.3, 1.68, 1.8, 1.4, 0.1, '#ff8a2e');
  });
  for (const u of [-2.2, 2.2]) for (const up of [3.8, 7]) k.ball(f, u, up, 1.6, 0.22, BRASS, 0.22, 5, 3);
  tube(k, f, [[-2.7, 6.7, 0, 0.6], [-3.6, 4.6, 0.8, 0.5], [-2.8, 3.6, 2.6, 0.45]], '#5e5568');
  turned(k, f, 2.6, -1.5, 4.6, [[1.4, 0, '#7a4a35'], [1, 2.7, '#7a4a35']], 8);
  k.box(f, 2.6, 1.2, 4.6, 4.2, 1.1, 1.7, '#c06a3f');
  k.poly(f, '#e08a52', [[0.5, 2.3, 3.8], [0.5, 2.3, 5.4], [-0.9, 2.1, 4.6]]);
  k.glow(() => k.box(f, 2.8, 2.3, 4.6, 1.7, 0.4, 0.8, '#ffc750'));
  k.moving(shifted(f, 2.7, 6.6, 0.2), (m, at) => {
    m.ball(at, 0, 0, 0, 0.95, BRASS, 0.95, 7, 4);
    m.beam(at, [0, 0, 0], [0.2, -0.6, 3.2], 0.85, '#5e5568');
    m.beam(at, [0.1, -2.6, 3.6], [0.1, 1.4, 3.4], 0.42, '#a56b3d');
    m.box(at, 0.1, -3.9, 3.7, 1.7, 1.5, 2.8, '#75667a');
    m.box(at, 0.1, -3.95, 3.7, 1.8, 0.3, 2.9, BRASS);
  }, (arm, seconds) => { arm.rotation.x = -1.25 * Math.max(0, sin(seconds * 2.6 + beat)) ** 0.7; });
}

function kettleBalloon(k: Kit) {
  const f = hovering(k, 0, -28, 14);
  k.moving(f, (m, at) => {
    turned(m, at, 0, -5.4, 0, [[4.6, 0, '#8f2733'], [6.4, 1.2, '#dc473e'], [6.6, 3.4, '#f05f4d'], [5.2, 6.4, '#dc473e'], [3.2, 7.6, CREAM], [3, 8, '#f05f4d'], [0.4, 9.2, '#f05f4d']], 12);
    m.ball(at, 0, 4.3, 0, 0.75, BRASS, 0.75, 7, 4);
    tube(m, at, [[-4.8, -2.6, 0.6, 1.5], [-7.6, -1.4, 1, 1.05], [-8.8, 1.8, 1.2, 0.8], [-10.2, 2.7, 1.3, 0.95]], ['#dc473e', '#f05f4d', '#dc473e'], 8);
    hoop(m, at, 0, 1.6, 0, 6.3, 0.42, '#5b3228', PI * 0.06, PI * 0.94, 10);
    for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) m.beam(at, [3.4 * u, -5.2, 3 * v], [1.3 * u, -8.2, 1.3 * v], 0.16, '#ffe3b5');
    m.box(at, 0, -10, 0, 3, 1.9, 3, '#c98a4e');
    m.box(at, 0, -8.2, 0, 3.4, 0.4, 3.4, '#8a4d35');
    for (const x of [-1, 0, 1]) m.box(at, x, -9.9, 1.52, 0.35, 1.6, 0.1, '#e3ab6b');
    eye(m, at, -1.7, 0.2, 6, 0.95);
    eye(m, at, 1.7, 0.2, 6, 0.95);
  }, (kettle, seconds) => {
    kettle.position.y = 1.6 * sin(seconds * 0.8);
    kettle.rotation.z = 0.08 * sin(seconds * 0.65);
  });
  k.moving(shifted(f, -10.2, 3.6, 1.2), (m, at) => cloud(m, at, 0, 1.6, 0, 7, ['#fff4e2', '#ffdcc0']), (steam, seconds) => {
    const drift = (seconds * 0.22) % 1;
    steam.scale.setScalar(0.15 + 1.1 * sin(drift * PI));
    steam.position.set(5 * drift, 8 * drift, 0);
  });
}

function eggFurnace(k: Kit) {
  const f = standing(k, 0, 20);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * TURN;
    tube(k, f, [[cos(angle) * 6, -2, sin(angle) * 6, 0.8], [cos(angle) * 5.4, 2.4, sin(angle) * 5.4, 0.5]], IRON, 5);
  }
  turned(k, f, 0, 0.6, 0, [[5.6, 0, IRON], [6.2, 1.2, '#4c4455'], [5.8, 1.5, '#ff7a2a']], 12);
  const zigzag = (i: number) => (i % 2 ? 8.2 : 6.7);
  const at12 = (i: number, r: number, y: number) => [cos((i / 14) * TURN) * r, y, sin((i / 14) * TURN) * r] as const;
  for (let i = 0; i < 14; i++) {
    k.poly(f, i % 2 ? '#fff1ca' : '#f7dfb4', [at12(i, 4.4, 1.6), at12(i + 1, 4.4, 1.6), at12(i + 1, 5.9, 4.4), at12(i, 5.9, 4.4)]);
    k.poly(f, i % 2 ? '#ffe9bd' : '#fff1ca', [at12(i, 5.9, 4.4), at12(i + 1, 5.9, 4.4), at12(i + 1, 5.9, zigzag(i + 1)), at12(i, 5.9, zigzag(i))]);
  }
  for (const [x, y, z] of [[-3, 3.4, 4.6], [2.2, 4.6, 5.4], [4.2, 3, 3.6], [-1, 5.4, 5.8]]) k.ball(f, x, y, z, 0.7, '#c99adf', 0.6, 6, 3);
  k.glow(() => k.pillar(f, 0, 4.5, 0, 5.2, 4.6, '#ffb13b', 4.6, 12));
  for (const side of [-1, 1]) eye(k, f, 1.6 * side, 8.9, 4.7, 0.8);
  k.moving(shifted(f, 0, 0, 0), (m, at) => {
    for (let i = 0; i < 14; i++) {
      m.poly(at, i % 2 ? '#fff1ca' : '#f7dfb4', [at12(i, 5.8, zigzag(i)), at12(i + 1, 5.8, zigzag(i + 1)), at12(i + 1, 4.6, 11.4), at12(i, 4.6, 11.4)]);
      m.poly(at, i % 2 ? '#fff6dc' : '#fff1ca', [at12(i, 4.6, 11.4), at12(i + 1, 4.6, 11.4), at12(i + 1, 2.4, 13.8), at12(i, 2.4, 13.8)]);
      m.poly(at, '#fff6dc', [at12(i, 2.4, 13.8), at12(i + 1, 2.4, 13.8), [0, 14.5, 0]]);
    }
    for (const [x, y, z] of [[-2.6, 11, 4], [2, 12.6, 2.8]]) m.ball(at, x, y, z, 0.7, '#c99adf', 0.6, 6, 3);
    for (const side of [-1, 1]) tube(m, at, [[2 * side, 12.6, 0.6, 0.95], [3.2 * side, 15, 0.6, 0.7], [2.8 * side, 17.2, 0.6, 0.12]], ['#8b5cc7', '#a97be0'], 7);
  }, (lid, seconds, gap) => {
    lid.position.y = 0.35 + 0.35 * sin(seconds * 2.2) + 2.6 * onCue(gap);
    lid.rotation.z = 0.05 * sin(seconds * 5) + 0.1 * onCue(gap);
  });
}

/** Two chimneys hold up a cloud. Something purple is asleep in it. */
function cloudGate(k: Kit) {
  for (const x of [-16.5, 16.5]) {
    const f = hovering(k, 0, x, 0, 0), foot = k.rise(0, x);
    const bands = ['#2b2533', '#4a3843', '#7a5a5c', '#b48f80', '#e3cdb4', '#fff6e6'];
    k.pillar(f, 0, foot - 3, 0, 3.6, 3.4, '#38283d', 3.2, 10);
    const base = Math.max(0, foot);
    for (const [i, tint] of bands.entries()) k.pillar(f, 0, base + ((21 - base) * i) / 6, 0, 2.9 - i * 0.16, (21 - base) / 6, tint, 2.74 - i * 0.16, 10);
    k.pillar(f, 0, 20.2, 0, 2.7, 1.2, '#ffe0c0', 2.9, 10);
  }
  const gate = k.road(0);
  for (let i = 0; i < 9; i++) {
    const x = -18 + i * 4.5, r = 4 + 1.5 * sin(i * 1.9 + 1);
    k.ball(gate, x, 21.4 + 0.9 * sin(i * 2.3), i % 2 ? 1.2 : -0.8, r, i % 3 ? '#ffe8d2' : '#ffd6be', r * 0.86, 9, 6);
  }
  k.moving(shifted(gate, 6, 24.5, 1), (m, at) => {
    tube(m, at, [[-3, -3, 0, 1.5], [0, 1.4, 0, 1.2], [3.8, 4.2, 0, 0.8], [7.4, 4.6, 0.4, 0.45]], ['#9d70d8', '#b18ae6'], 8);
    for (const [x, y] of [[-0.4, 2.4], [3.4, 5]]) m.poly(at, '#6b3fae', [[x - 1.1, y - 0.7, 0.2], [x + 1.2, y + 0.1, 0.2], [x - 0.9, y + 2.6, 0.2]]);
    m.poly(at, '#6b3fae', [[7, 5.4, 0.4], [10, 6, 0.4], [7.6, 3, 0.4]]);
  }, (tail, seconds) => { tail.rotation.z = 0.2 * sin(seconds * 1.5); });
}

const landmarks: Sight[] = [
  { name: 'Clay potter', at: 3650, clear: [[-7, 14, 10, 28]], build: potter },
  { name: 'Cauldron', at: 3760, clear: [[-6, 16, -50, -11]], build: cauldron },
  { name: 'Bellows', at: 3860, clear: [[-7, 14, 11, 38]], build: bellows },
  { name: 'Bread oven', at: 3960, clear: [[-6, 14, -23, -9]], build: oven },
  { name: 'Sneezing volcano', at: 4060, clear: [[-32, 42, 16, 80], [-2, 14, -20, -9]], build: sneezingVolcano },
  { name: 'Robot smiths', at: 4170, clear: [[-6, 16, -22, -9], [-6, 16, 9, 22]], build: (k) => [-15.5, 15.5].forEach((x, i) => smith(k, x, i * PI)) },
  { name: 'Kettle balloon', at: 4270, clear: [[-6, 6, -36, -20]], build: kettleBalloon },
  { name: 'Egg furnace', at: 4370, clear: [[-7, 16, 11, 30]], build: eggFurnace },
  { name: 'Cloud gate', at: 4480, clear: [[-6, 16, -22, -9], [-6, 16, 9, 22]], build: cloudGate },
];

/** Leaning six-sided basalt, split by hot seams. */
function basalt(k: Kit, x: number, index: number) {
  const side = Math.sign(x), count = 3 + (index % 3);
  for (let i = 0; i < count; i++) {
    const f = k.ground(i * 2.1 - count, x + side * (i % 2) * 2.2), h = 2.4 + k.random() * 5 * (i === 1 ? 1.3 : 0.7);
    const r = 0.95 + k.random() * 0.5, lean = (k.random() - 0.4) * 1.6 * side, split = h * (0.35 + 0.3 * k.random());
    tube(k, f, [[0, -1.6, 0, r], [lean * 0.4, split, 0, r]], ['#3f3040', '#4d3a49'][i % 2], 6);
    k.glow(() => tube(k, f, [[lean * 0.4, split, 0, r * 0.84], [lean * 0.45, split + 0.45, 0, r * 0.84]], HOT, 6, false));
    tube(k, f, [[lean * 0.45, split + 0.45, 0, r], [lean, h, 0, r * 0.94]], ['#54404d', '#614a55'][i % 2], 6);
  }
}

/** Hot seams along the lip of the cliff, so the lava shows even high above the lake. */
function hotSeam(k: Kit) {
  k.glow(() => {
    for (let i = 0; i < 15; i++) {
      const edge = (n: number) => -17.2 - 1.3 * sin(n * 1.3) - 0.8 * sin(n * 0.7);
      const thick = 0.45 + 0.4 * Math.abs(sin(i * 2.1));
      const corner = (n: number, out: number) => k.ground(n * 3 - 22, edge(n) + out, 0, 0.16)(0, 0, 0);
      k.quad(i % 3 ? '#ff7a1f' : '#ffc23a', corner(i, 0), corner(i, thick), corner(i + 1, thick), corner(i + 1, 0));
    }
  });
}

/** Lava running down the slope on the right and gathering at its foot. */
function lavaStream(k: Kit, index: number) {
  k.glow(() => {
    let previous: ReturnType<ReturnType<Kit['ground']>>[] | null = null;
    for (const [i, x] of [58, 52, 45, 40, 35, 31, 27, 24, 21, 18.5].entries()) {
      const middle = 2.2 * sin(i * 0.9 + index), wide = 1 + i * 0.16;
      const row = [-wide, wide].map((off) => k.ground(middle + off, x, 0, 0.35)(0, 0, 0));
      if (previous) k.quad(['#ff6a1f', '#ff8a2a', '#ffb53a'][i % 3], previous[0], previous[1], row[1], row[0]);
      previous = row;
    }
  });
}

export const kiln: Sight[] = [
  ...landmarks,
  ...fringe(landmarks, 'Basalt', 3625, 4470, 36, [-12.5, -14.5], basalt),
  ...fringe(landmarks, 'Basalt', 3640, 4470, 34, [14, 30], basalt),
  ...Array.from({ length: 19 }, (_, i): Sight => ({ name: 'Hot seam', at: 3640 + i * 45, build: hotSeam })),
  ...fringe(landmarks, 'Lava stream', 3700, 4440, 80, [22, 24], (k, _, index) => lavaStream(k, index)),
];
