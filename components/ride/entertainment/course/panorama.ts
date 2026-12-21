import * as T from 'three';
import type { Mood } from './mood';

// A cylindrical matte painting. One degree of sky occupies the same width on every turn.
export function panorama(mood: Mood) {
  const canvas = document.createElement('canvas');
  canvas.width = 4096;
  canvas.height = 1024;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Course panorama unavailable');
  const p = context;
  p.scale(0.5, 0.5);
  const w = 8192,
    horizon = 1024;
  let seed = 734;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = p.createLinearGradient(0, 400, 0, horizon);
  for (const [y, c] of mood.sky) sky.addColorStop(y, c);
  p.fillStyle = sky;
  p.fillRect(0, 0, w, horizon);
  if (mood.stars)
    for (let i = 0; i < 1500; i++) {
      const y = random() * (horizon - 40);
      p.globalAlpha = (0.25 + 0.75 * random()) * (1 - (y / horizon) ** 3);
      p.fillStyle = ['#ffffff', '#cfe0ff', '#ffe9c9'][i % 3];
      p.beginPath();
      p.arc(random() * w, y, i % 40 ? 1 + random() * 1.7 : 4, 0, Math.PI * 2);
      p.fill();
    }
  p.globalAlpha = 1;
  if (mood.sun) {
    const { disc, glow: tints, size = 46, height = 229 } = mood.sun;
    const x = w / 2 - 180, y = horizon - height;
    const glow = p.createRadialGradient(x, y, size * 0.63, x, y, size * 8);
    for (const [i, stop] of [0, 0.35, 1].entries()) glow.addColorStop(stop, tints[i]);
    p.fillStyle = glow;
    p.fillRect(0, 0, w, horizon);
    p.fillStyle = disc;
    p.beginPath();
    p.arc(x, y, size, 0, Math.PI * 2);
    p.fill();
  }
  function polygon(color: string, ...xy: number[]) {
    p.beginPath();
    for (let i = 0; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
    p.closePath();
    p.fillStyle = color;
    p.fill();
  }
  function streaks() {
    for (let i = 0; i < 90; i++) {
      const x = random() * w,
        y = 560 + random() * 310,
        size = 50 + random() * 255;
      polygon('#ffe1c944', x, y, x + size * 0.57, y - random() * 11, x + size, y - 4, x + size * 0.25, y + 4);
    }
  }
  function peaks() {
    // Subdivide ridgelines into crags, then split each face into lit and shaded scree.
    for (let layer = 0; layer < 3; layer++) {
      const palettes = [
        ['#ac8994', '#e4ae9b', '#c0959a'],
        ['#57617e', '#b88182', '#78738b'],
        ['#304d64', '#586475', '#40596b'],
      ];
      const [dark, lit, mid] = palettes[layer];
      let x = -350,
        y = 900;
      const ridge = (a: number, b: number, u: number, v: number, depth: number) => {
        if (depth) {
          const m = (a + u) / 2,
            n = (b + v) / 2 + (random() - 0.5) * (u - a) * 0.32;
          ridge(a, b, m, n, depth - 1);
          ridge(m, n, u, v, depth - 1);
          return;
        }
        const foot = a - 65 + 45 * Math.sin(a * 0.035);
        polygon(v < b ? lit : dark, a - 1, b, u + 1, v, foot + 24, horizon + 2, foot - 20, horizon + 2);
        polygon(mid + '80', u, v, foot + 24, horizon, foot, horizon);
        if (layer < 2 && b < 855) {
          const snow = (860 - b) * (0.25 + random() * 0.55);
          polygon(v < b ? '#ffe7ce' : '#d6cad4', a - 1, b, u + 1, v, u - snow * 0.28, v + snow * 0.45, a - snow * 0.36, b + snow);
        }
      };
      while (x < w + 300) {
        const end = x + 90 + random() * 230,
          peak = x + (end - x) * (0.2 + random() * 0.6);
        const bottom = 1008 - random() * (115 - layer * 35);
        const top = Math.min(y, bottom) - 36 - random() * (240 - layer * 94);
        ridge(x, y, peak, top, 4);
        ridge(peak, top, end, bottom, 4);
        x = end;
        y = bottom;
      }
    }
  }
  /** Soft wooded hills with fields on their near slopes. */
  function hills() {
    const far = mood.ridges ?? ['#9fc0cf', '#7faeae', '#679a80', '#528763'];
    for (const [layer, tint] of far.entries()) {
      // Whole numbers of waves, so the picture joins up behind the rider.
      const top = (x: number) => {
        const a = (x / w) * Math.PI * 2;
        const swell = Math.sin(a * (5 + layer * 2) + layer * 2) + 0.6 * Math.sin(a * (11 + layer * 3) + layer) + 0.25 * Math.sin(a * (29 + layer * 5));
        return horizon - 128 + layer * 27 - swell * (36 - layer * 5);
      };
      const bumpy = (x: number) => top(x) - (layer > 1 ? 4 * Math.abs(Math.sin(x * 0.13)) + 3 * Math.abs(Math.sin(x * 0.071)) : 0);
      p.beginPath();
      p.moveTo(0, horizon + 2);
      for (let x = 0; x <= w; x += 4) p.lineTo(x, bumpy(x));
      p.lineTo(w, horizon + 2);
      p.closePath();
      p.fillStyle = tint;
      p.fill();
      if (layer < 2 || mood.ridges) continue;
      for (let i = 0; i < 46; i++) {
        const x = 200 + random() * (w - 500), width = 60 + random() * 130, y = Math.max(top(x), top(x + width)) + 14 + random() * 26;
        const height = 7 + random() * 11;
        if (y + height > horizon - 2) continue;
        polygon(['#a9bf6acc', '#d3c878bb', '#86ad69cc', '#bccb84bb'][i % 4], x, y + 3, x + width * 0.7, y - 2, x + width, y + height * 0.6, x + width * 0.24, y + height);
      }
    }
  }
  function puffs() {
    for (let i = 0; i < 34; i++) {
      const x = 260 + (i / 34) * (w - 700) + random() * 120, y = 520 + random() * 300, size = (0.35 + (850 - y) / 480) * (50 + random() * 55);
      const lobes = Array.from({ length: 6 }, (_, j) => [x + (j - 2.5) * size * 0.62, y - random() * size * 0.35, size * (0.75 - Math.abs(j - 2.5) * 0.17)]);
      for (const [tint, drop, grow] of [['#a9cbe0', 0.17, 1], ['#e3eff2', 0.05, 0.98], ['#ffffff', -0.05, 0.86]] as const) {
        p.save();
        p.beginPath();
        p.rect(x - size * 3, 0, size * 6, y + size * (0.18 + drop));
        p.clip();
        p.fillStyle = tint;
        for (const [cx, cy, radius] of lobes) {
          p.beginPath();
          p.arc(cx, cy + drop * size, radius * grow, 0, Math.PI * 2);
          p.fill();
        }
        p.restore();
      }
    }
  }
  /** Towers with lit windows. */
  function city() {
    const tints = mood.ridges ?? ['#3b2f6b', '#2a2454', '#1b1a3d'];
    for (const [layer, tint] of tints.entries())
      for (let x = 0; x < w; ) {
        const width = 34 + random() * 62, tall = (330 - layer * 75) * (0.3 + 0.7 * random() ** 1.6);
        p.fillStyle = tint;
        p.fillRect(x, horizon - tall, Math.min(width, w - x), tall + 2);
        if (random() < 0.3) p.fillRect(x + width * 0.48, horizon - tall - 40, 4, 42);
        p.fillStyle = ['#ffd27a', '#7fe3ff', '#ff8ad6'][Math.floor(random() * 3)];
        for (let v = horizon - tall + 10; v < horizon - 8; v += 15)
          for (let u = x + 7; u < x + width - 10; u += 13) if (random() < 0.3) p.fillRect(u, v, 6, 8);
        x += width + 3;
      }
  }
  const nothing = () => {};
  ({ streaks, puffs, none: nothing })[mood.clouds]();
  ({ peaks, hills, city, none: nothing })[mood.horizon]();
  // Match the distant water by depression angle, including beyond the far clip.
  const haze = p.createLinearGradient(0, horizon, 0, horizon + 260);
  haze.addColorStop(0, mood.haze[0]);
  haze.addColorStop(1, mood.haze[1]);
  p.fillStyle = haze;
  p.fillRect(0, horizon, w, horizon);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  // At the front of the cylinder, +X is to the right.
  map.repeat.x = -1;
  map.offset.x = 1;
  const mesh = new T.Mesh(
    new T.CylinderGeometry(450, 450, 707, 128, 1, true),
    new T.MeshBasicMaterial({ map, side: T.BackSide, fog: false, depthWrite: false, depthTest: false }),
  );
  // Custom blending lets one sky fade over another before anything else is drawn.
  mesh.material.blending = T.CustomBlending;
  return mesh;
}
