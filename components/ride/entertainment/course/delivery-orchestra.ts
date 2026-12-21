import { MathUtils } from 'three';
import { BRASS, CREAM, disc, eye, fringe, hoop, hovering, INK, mushroom, onCue, shifted, standing, TURN, tube, turned } from './delivery-hot-parts';
import { pip } from './delivery-pip';
import type { Kit } from './kit';
import type { Sight } from './land';

const { sin, cos, PI } = Math;
const CAPS = ['#b04b9e', '#f06260', '#904cc1', '#d74b62'];

function toadConductor(k: Kit) {
  const f = standing(k, 0, 16);
  turned(k, f, 0, -1.5, 0, [[4.6, 0, '#4b2b52'], [4.6, 2.1, '#6d3f6c'], [4.2, 2.6, '#8a5480']], 10);
  const toad = shifted(f, 0, 1.1, 0);
  for (const side of [-1, 1]) {
    k.ball(toad, 2.3 * side, 0.9, 0.9, 1.5, '#6bb047', 1.1, 8, 4);
    k.ball(toad, 2.6 * side, 0.3, 2.3, 1, '#97d36a', 0.35, 7, 3);
  }
  k.ball(toad, 0, 3.1, 0, 2.9, INK, 2.9, 10, 6);
  k.ball(toad, 0, 3, 0.9, 2.25, CREAM, 2.5, 9, 6);
  // Lapels, bow tie and two buttons.
  for (const side of [-1, 1]) {
    k.poly(toad, '#343660', [[0.5 * side, 1.2, 3.15], [2.3 * side, 3.4, 2.6], [1.7 * side, 5, 2.35], [0.8 * side, 3.6, 3.25]]);
    k.poly(toad, '#ff395d', [[0, 4.75, 3.3], [1.25 * side, 5.35, 3.2], [1.25 * side, 4.15, 3.2]]);
  }
  for (const up of [2, 3]) k.ball(toad, 0, up, 3.15, 0.18, INK, 0.18, 6, 3);
  k.ball(toad, 0, 6.5, 0.4, 3, '#83c557', 1.75, 11, 6);
  k.ball(toad, 0, 5.75, 0.9, 2.65, '#c8e88f', 0.95, 10, 4);
  hoop(k, toad, 0, 7.6, 3.4, 1.9, 0.1, '#35552f', PI * 1.18, PI * 1.82, 8);
  for (const side of [-1, 1]) {
    k.ball(toad, 1.55 * side, 7.9, 0.9, 1.05, '#83c557', 1.05, 8, 5);
    eye(k, toad, 1.55 * side, 8.05, 1.45, 0.78, 0.3);
  }
  tube(k, toad, [[2.5, 4.4, 0.5, 0.6], [4, 5, 1, 0.45], [4.6, 6.7, 1.3, 0.4]], INK);
  k.ball(toad, 4.7, 7.1, 1.4, 0.6, CREAM);
  k.moving(shifted(toad, -2.4, 4.5, 0.8), (m, at) => {
    tube(m, at, [[0, 0, 0, 0.6], [-1.5, 0.7, 0.6, 0.45], [-2.1, 2.2, 0.9, 0.4]], INK);
    m.ball(at, -2.2, 2.6, 0.9, 0.62, CREAM);
    m.beam(at, [-2.2, 2.4, 0.9], [-3.6, 6.2, 1.3], 0.26, '#ffffff', 0.12);
  }, (arm, seconds) => {
    const beat = (seconds / 1.8) * TURN;
    arm.rotation.z = 0.05 + 0.48 * sin(beat);
    arm.rotation.x = 0.22 * sin(beat * 2);
  });
}

function gramophone(k: Kit) {
  const f = standing(k, 0, -22);
  k.box(f, 0, -2, 0, 10.4, 3, 8.4, '#3c2147');
  k.box(f, 0, 1, 0, 9.4, 4.6, 7.4, '#7a3d74');
  k.box(f, 0, 5.6, 0, 10.2, 0.6, 8.2, '#a7588f');
  for (const side of [-1, 1]) {
    k.box(f, 2.3 * side, 1.7, 3.72, 3.7, 3, 0.16, '#944c86');
    disc(k, f, BRASS, 2.3 * side, 3.2, 3.88, 0.55, 8);
    k.pillar(f, 4.6 * side, -0.4, 3.6, 0.5, 6.4, BRASS, 0.4, 7);
  }
  // The horn climbs behind the record and opens towards the rider.
  tube(k, f, [[3.6, 6.4, -2, 0.55], [4.2, 9, -3.6, 0.7], [2.4, 11.4, -4.2, 1], [0.4, 12, -2, 1.7], [-0.8, 12, 0.6, 2.9], [-1.4, 12, 2.4, 4.7], [-1.6, 12, 3, 5.7]], ['#a64a32', '#c86a48', '#db7f57', '#c86a48', '#e39163', '#c86a48'], 8, false);
  tube(k, f, [[-0.8, 12, 0.9, 1.9], [-1.4, 12, 2.6, 4.2], [-1.6, 12, 3.05, 5.4]], ['#7c2e35', '#ffc36d'], 8, false);
  k.glow(() => disc(k, f, '#ffd98a', -0.8, 12, 1, 1.9, 8));
  hoop(k, f, -1.6, 12, 3.05, 5.75, 0.24, BRASS, 0, TURN, 8);
  k.moving(shifted(f, -1.2, 6.5, 1.2), (m, at) => {
    m.pillar(at, 0, 0, 0, 3.2, 0.28, '#17152c', 3.2, 16);
    m.pillar(at, 0, 0.29, 0, 1.1, 0.06, '#ffc75a', 1.1, 10);
    m.pillar(at, 0, 0.3, 0, 0.16, 0.7, CREAM, 0.12, 6);
    for (const side of [-1, 1]) m.poly(at, '#4a4672', [[side * 1.3, 0.32, 0], [side * 3, 0.32, -0.55], [side * 3, 0.32, 0.55]]);
  }, (record, seconds) => { record.rotation.y = -seconds * 2.2; });
}

function harp(k: Kit) {
  const f = standing(k, 0, 19);
  turned(k, f, 0, -1.6, 0, [[4.6, 0, '#5b3568'], [4.6, 2, '#7f4a7d'], [3.6, 2.9, '#a5608f']], 10);
  tube(k, f, [[-4, 0.8, 0, 0.75], [-4.4, 5, 0, 0.5], [-4.2, 11, 0, 0.5], [-4.4, 14.4, 0, 0.8]], BRASS, 8);
  k.ball(f, -4.4, 14.9, 0, 1.1, '#ffdf8b', 1.1, 8, 5);
  tube(k, f, [[-4.4, 14, 0, 0.7], [-2.4, 14.7, 0, 0.62], [-0.2, 13.2, 0, 0.58], [2, 12.3, 0, 0.6], [4.2, 13.4, 0, 0.75], [5.2, 12.2, 0, 0.35]], ['#ffb942', '#f3a02f'], 8);
  tube(k, f, [[4.4, 13, 0, 0.7], [2.2, 7, 0, 1], [-3.8, 1.2, 0, 1.25]], ['#d98629', '#b9652b'], 8);
  for (let i = 0; i < 7; i++) {
    const x = -3.2 + i * 1.05, foot = 2.2 + (x + 3.6) * 0.98 + Math.max(0, x - 2) * 1.6, head = 14 - Math.abs(x + 2.4) * 0.42;
    if (i % 2 === 0) k.glow(() => k.beam(f, [x, foot, 0], [x, head, 0], 0.13, '#8effcf'));
    // A string bent to one side, flipped back and forth fast enough to hum.
    else k.moving(shifted(f, x, foot, 0), (m, at) => m.glow(() => {
      const length = head - foot, bend = (n: number) => [0.55 * sin((n / 6) * PI), (n / 6) * length, 0] as const;
      for (let n = 0; n < 6; n++) m.beam(at, bend(n), bend(n + 1), 0.17, '#c9ffe8');
    }), (string, seconds, gap) => {
      const pluck = Math.max(0, sin(seconds * 1.6 - i * 0.8)) * (0.45 + 0.55 * onCue(gap));
      string.scale.x = pluck * sin(seconds * 24 + i) || 0.001;
    });
  }
  k.ball(f, 2.6, 2.4, 2.2, 1.1, '#f06260', 0.6, 8, 4);
}

const PIPES = [
  { x: 12, back: 0, h: 9 }, { x: 15, back: -2, h: 13 }, { x: 18, back: 0, h: 18 }, { x: 21.5, back: -2, h: 22 }, { x: 25, back: 0, h: 28 },
];
/** Two banks of mushroom organ pipes open one after the other, joined by a staff of notes over the road. */
function mushroomOrgan(k: Kit) {
  const banks = [-1, 1].map((side) => ({ side, along: 2.5 * side }));
  for (const { side, along } of banks) {
    for (const [i, { x, back, h }] of PIPES.entries()) {
      const f = hovering(k, along - back, x * side, 0, 0.1), foot = k.rise(along - back, x * side);
      turned(k, f, 0, foot - 1.5, 0, [[1.9, 0, '#4c3069'], [1.9, 2.3, '#674688'], [1.35, 3.1, '#8a63a8']], 8);
      k.pillar(f, 0, foot + 1.5, 0, 1.15, h - foot - 1.5, i % 2 ? '#edd6b9' : '#f8e6cb', 0.85, 9);
      k.box(f, 0, foot + 4, 1.02, 0.75, Math.max(1.5, h * 0.18), 0.24, INK);
      k.box(f, 0, foot + 3.6, 1.12, 1.25, 0.4, 0.4, BRASS);
      k.box(f, 0, h * 0.72, 0, 2.15, 0.35, 2.15, '#d9a441');
    }
    k.moving(hovering(k, along, 12 * side, 0, 0.1), (m, at) => {
      for (const [i, { x, back, h }] of PIPES.entries()) {
        const px = x - 12, tint = i % 2 ? '#d74b62' : '#904cc1';
        m.glow(() => {
          m.pillar(at, px, h - 2, back, 0.72, 2.1, '#fff0a8', 0.72, 8);
          m.pillar(at, px, h, back, 1.2, 0.5, '#ffc34f', 2.5, 9);
        });
        turned(m, at, px, h + 0.5, back, [[2.6, 0, tint], [2.6, 0.4, tint], [2.1, 1.4, tint], [1.1, 2.1, tint], [0.02, 2.3, tint]], 9);
        for (const spot of [0.6, 1.6, 2.5]) m.ball(at, px + cos(spot) * 2, h + 1.8, back + sin(spot) * 2, 0.36, CREAM, 0.3, 6, 3);
      }
    }, (caps, seconds, gap) => {
      const opening = 1 - MathUtils.smoothstep(gap, side < 0 ? 62 : 38, side < 0 ? 95 : 72);
      caps.position.y = 1.8 * opening + 0.28 * (1 + sin(seconds * 3.5 + side)) * (0.4 + 0.6 * opening);
    });
  }
  k.moving(shifted(k.road(-6), 0, 0, 0), (m, at) => m.glow(() => {
    const staff = (x: number) => 13 + 4 * (x / 13) ** 2;
    for (let line = 0; line < 5; line++)
      tube(m, at, Array.from({ length: 15 }, (_, i) => {
        const x = -14 + i * 2;
        return [x, staff(x) + line * 0.95, 0, 0.09] as const;
      }), line % 2 ? '#ffd77d' : '#ffb05c', 4);
    for (const [i, x] of [-10, -5.2, -0.4, 4.6, 9.6].entries()) {
      const y = staff(x) + [0.5, 1.9, 2.9, 1.4, 2.4][i];
      m.ball(at, x, y, 0.4, 1, ['#fff0a8', '#76f6ca', '#ff9ad5', '#76f6ca', '#fff0a8'][i], 0.72, 8, 4);
      m.beam(at, [x + 0.85, y, 0.4], [x + 0.85, y + 4, 0.4], 0.24, '#fff0c9');
      m.poly(at, '#fff0c9', [[x + 0.85, y + 4, 0.42], [x + 2.2, y + 3, 0.42], [x + 0.85, y + 2.9, 0.42]]);
    }
  }), (staff, seconds, gap) => {
    staff.position.y = 0.6 * onCue(gap) * (1 + sin(seconds * 3.5)) + 0.35 * (1 + sin(seconds * 1.4));
    staff.rotation.x = 0.05 * sin(seconds * 2.3);
  });
  // A small frog in white gloves holds both arms up.
  const frog = standing(k, 12, -11);
  k.ball(frog, 0, 1.4, 0, 1.3, '#4aa36c', 1.5, 8, 5);
  k.ball(frog, 0, 1.3, 0.45, 1, CREAM, 1.2, 7, 5);
  k.ball(frog, 0, 3.1, 0.1, 1.25, '#5fbd7c', 0.85, 8, 5);
  for (const side of [-1, 1]) {
    eye(k, frog, 0.7 * side, 3.85, 0.3, 0.42);
    tube(k, frog, [[1.1 * side, 2.1, 0, 0.25], [2 * side, 3, 0.2, 0.2], [1.9 * side, 4.4, 0.3, 0.18]], '#4aa36c', 6);
    k.ball(frog, 1.9 * side, 4.7, 0.3, 0.42, '#ffffff', 0.42, 7, 4);
  }
}

function sleepingBat(k: Kit) {
  const f = standing(k, 0, -20);
  mushroom(k, f, { h: 15, r: 8.5, cap: '#7b3c9a', stem: '#d9c3d8' });
  for (const side of [-1, 1]) k.beam(f, [0.6 * side, 14.6, 4.6], [0.6 * side, 12.4, 4.6], 0.28, '#5b3f7a');
  const bat = shifted(f, 0, 9.4, 4.6);
  k.ball(bat, 0, 0.6, 0, 1.9, '#a584de', 2.9, 9, 6);
  k.ball(bat, 0, 0.7, 0.6, 1.45, '#d4bff2', 2.3, 8, 5);
  k.ball(bat, 0, -2.9, 0.2, 1.85, '#b494ea', 1.65, 9, 6);
  k.ball(bat, 0, -2.4, 1.9, 0.36, '#ff8fb0', 0.28, 6, 3);
  for (const side of [-1, 1]) {
    k.poly(bat, '#8c68c9', [[0.5 * side, -4.2, 0.2], [1.75 * side, -3.6, 0.2], [1.7 * side, -6.2, 0.4]]);
    k.poly(bat, '#ffb0c8', [[0.75 * side, -4.2, 0.3], [1.5 * side, -3.8, 0.3], [1.55 * side, -5.4, 0.5]]);
    k.moving(shifted(bat, 1.2 * side, 0.4, 0.1), (m, at) => {
      const tips = [[0, 2.6], [2.8, 3.6], [5.6, 2.4], [4.9, -0.6], [3.4, -1.2], [2.4, -2.6], [1.2, -1.7], [0, -2.4]];
      for (let i = 1; i < tips.length - 1; i++) {
        const [a, b] = [tips[i], tips[i + 1]];
        m.poly(at, i % 2 ? '#4b3270' : '#5d3f88', [[side * tips[0][0], tips[0][1], 0], [side * a[0], a[1], 0.4], [side * b[0], b[1], 0.4]]);
        m.beam(at, [0, 2.4, 0.1], [side * a[0], a[1], 0.45], 0.2, '#8c68c9', 0.08);
      }
    }, (wing, seconds, gap) => {
      const open = 0.24 + 0.76 * onCue(gap) + 0.05 * sin(seconds * 1.5);
      wing.scale.x = open;
      wing.rotation.y = side * (1 - open) * -0.9;
    });
  }
  k.moving(shifted(bat, 0, -3, 1.55), (m, at) => m.glow(() => {
    for (const side of [-1, 1]) {
      m.ball(at, 0.75 * side, 0, 0, 0.55, '#fff6cf', 0.6, 8, 5);
      m.ball(at, 0.75 * side, 0, 0.42, 0.26, INK, 0.36, 7, 4);
    }
  }), (eyes, seconds, gap) => {
    const blink = sin(seconds * 0.9) > 0.985 ? 0.1 : 1;
    eyes.scale.y = Math.max(0.08, onCue(gap)) * blink;
  });
}

function snailDrum(k: Kit) {
  const f = standing(k, 0, 21);
  for (const z of [-2, 2]) for (const side of [-1, 1]) k.beam(f, [5.4 * side, -1.6, z], [-3.4 * side, 6, z], 0.65, '#8d5a3c');
  tube(k, f, [[0, 6.8, -2.6, 5.6], [0, 6.8, 2.6, 5.6]], '#3d3b86', 8, false);
  disc(k, f, '#28265e', 0, 6.8, -2.6, 5.6, 8);
  disc(k, f, CREAM, 0, 6.8, 2.5, 5.4, 16);
  for (const z of [-2.6, 2.6]) hoop(k, f, 0, 6.8, z, 5.7, 0.35, BRASS, 0, TURN, 12);
  const spiral = (i: number) => {
    const angle = i * 0.62, r = 0.25 + i * 0.2;
    return [cos(angle) * r, 6.8 + sin(angle) * r, 2.62] as const;
  };
  for (let i = 0; i < 21; i++) k.beam(f, spiral(i), spiral(i + 1), 0.2 + i * 0.016, i % 2 ? '#d98a4a' : '#e8a35c');
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * TURN + 0.4;
    k.beam(f, [cos(angle) * 5.7, 6.8 + sin(angle) * 5.7, -2.5], [cos(angle + 0.4) * 5.7, 6.8 + sin(angle + 0.4) * 5.7, 2.5], 0.2, '#ffe39c');
  }
  for (const side of [-1, 1]) {
    k.pillar(f, 7.4 * side, -1.5, 3, 0.5, 5.5, '#674688', 0.4, 7);
    k.moving(shifted(f, 7.4 * side, 4.2, 4.2), (m, at) => {
      m.beam(at, [0, 0, 0], [-4 * side, 2.2, 0.6], 0.34, '#f0d6a8');
      m.ball(at, -4.4 * side, 2.4, 0.6, 1.05, '#ff5546', 1.05, 8, 5);
    }, (mallet, seconds) => {
      const strike = Math.max(0, sin(seconds * 3.4 + (side > 0 ? PI : 0)));
      mallet.rotation.y = side * (0.65 - 0.75 * strike ** 3);
    });
  }
  pip(k, shifted(f, 0, 12.6, 0), { scale: 1.05 });
}

function bellFlowers(k: Kit) {
  for (const [i, { along, x, h }] of [{ along: 8, x: -19, h: 11 }, { along: 1, x: -15.5, h: 9.5 }, { along: -6, x: -20.5, h: 13 }].entries()) {
    const f = standing(k, along, x);
    tube(k, f, [[2, -1.4, 0, 0.6], [2.6, h * 0.5, 0, 0.48], [1.8, h * 0.92, 0, 0.4], [0.2, h + 0.7, 0, 0.34], [-1.4, h - 0.1, 0, 0.3]], ['#3f8a73', '#52a583'], 7);
    for (const side of [-1, 1]) k.poly(f, side < 0 ? '#67b58a' : '#3f8a73', [[2.4, 0.4, 0], [2.4 + 2.2 * side, 2.6, 0.6], [2.4 + 3.4 * side, 4.4, 0.9], [2.4 + 1.2 * side, 3.2, 0.2]]);
    k.moving(shifted(f, -1.4, h, 0), (m, at) => {
      turned(m, at, 0, -5.6, 0, [[2.9, 0, '#f0b562'], [2.2, 0.7, '#c9823f'], [1.75, 2.6, '#b06a38'], [1.35, 4.4, '#d1904a'], [0.4, 5.5, '#ffcf77']], 9);
      m.glow(() => {
        m.beam(at, [0, -1.5, 0], [0, -5.6, 0], 0.22, '#ffb347');
        m.ball(at, 0, -6, 0, 0.85, '#ff9a3c', 0.85, 8, 5);
        m.pillar(at, 0, -5.5, 0, 2.7, 0.12, '#ffcb6b', 2.7, 9);
      });
    }, (bell, seconds) => {
      bell.rotation.z = 0.3 * sin(seconds * 2.3 - i * 0.9);
      bell.rotation.x = 0.1 * cos(seconds * 2.3 - i * 0.9);
    });
  }
}

/** Hollow basalt where the stems were: light climbs their slots and the next world begins. */
function basaltChimneys(k: Kit) {
  const chimneys = [
    { along: -8, x: -15, h: 10 }, { along: 6, x: -21, h: 17 },
    { along: -10, x: 15, h: 12 }, { along: 2, x: 20, h: 21 }, { along: 13, x: 15.5, h: 15 },
  ];
  for (const [i, { along, x, h }] of chimneys.entries()) {
    const f = standing(k, along, x);
    turned(k, f, 0, -2, 0, [[3, 0, '#35253f'], [2.5, h * 0.35, '#44324e'], [2.9, h * 0.36, '#5c4562'], [2.2, h * 0.7, '#44324e'], [2.6, h * 0.71, '#5c4562'], [1.9, h + 1, '#6d5170'], [2.4, h + 2, '#7b5d78']], 6);
    k.box(f, 0, 0.6, 2.3, 0.9, h - 1.2, 0.7, '#1d1427');
    k.glow(() => k.pillar(f, 0, h + 0.05, 0, 1.6, 0.1, '#ff9447', 1.6, 6));
    k.moving(shifted(f, 0, 0.8, 2.72), (m, at) => m.glow(() => {
      for (let step = 0; step < 6; step++) m.box(at, 0, (step / 6) * (h - 1.6), 0, 0.72 - 0.05 * step, (h - 1.6) / 6 - 0.25, 0.14, ['#fff0a0', '#ffcf6a', '#ffb052', '#ff8f42', '#ff7636', '#f65d33'][step]);
    }), (light, seconds, gap) => { light.scale.y = 0.18 + 0.05 * sin(seconds * 3 + i) + 0.77 * (1 - MathUtils.smoothstep(gap, 20 + i * 6, 70 + i * 6)); });
    if (i === 4) mushroom(k, shifted(f, 0, h, 0), { h: 1.4, r: 1.7, cap: '#f06260' });
  }
}

const landmarks: Sight[] = [
  { name: 'Toad conductor', at: 2750, clear: [[-6, 14, 9, 23]], build: toadConductor },
  { name: 'Gramophone', at: 2860, clear: [[-7, 14, -30, -12]], build: gramophone },
  { name: 'Harp', at: 2970, clear: [[-5, 14, 10, 28]], build: harp },
  { name: 'Mushroom organ', at: 3090, clear: [[-18, 18, -30, 30]], build: mushroomOrgan },
  { name: 'Sleeping bat', at: 3210, clear: [[-10, 14, -30, -9]], build: sleepingBat },
  { name: 'Snail-shell drum', at: 3320, clear: [[-6, 14, 10, 31]], build: snailDrum },
  { name: 'Bell flowers', at: 3430, clear: [[-10, 16, -26, -9]], build: bellFlowers },
  { name: 'Basalt chimneys', at: 3550, clear: [[-14, 20, -26, 26]], build: basaltChimneys },
];

function mushrooms(k: Kit, x: number, index: number) {
  const side = Math.sign(x);
  for (const [i, off] of [0, 2.9, -2.2].entries()) {
    const h = [3.4, 1.7, 2.3][i] * (0.75 + k.random() * 0.8);
    mushroom(k, k.ground(i * 2.4 - 2.4, x + off * side), { h, r: h * (0.5 + k.random() * 0.2), cap: CAPS[(index + i) % 4], lean: (k.random() - 0.5) * h * 0.35 });
  }
  if (index % 3 === 0) mushroom(k, k.ground(-6, x + 14 * side), { h: 15, r: 6.4, cap: CAPS[(index / 3) % 2], lean: 1.5, stem: '#cdb5cf' });
}

export const orchestra: Sight[] = [
  ...landmarks,
  ...fringe(landmarks, 'Mushrooms', 2712, 3590, 33, [-13, -28], mushrooms),
  ...fringe(landmarks, 'Mushrooms', 2728, 3590, 33, [13, 28], mushrooms),
];
