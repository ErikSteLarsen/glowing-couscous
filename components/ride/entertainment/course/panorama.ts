import * as T from 'three';

// A cylindrical matte painting. One degree of sky occupies the same width on every turn.
export function panorama() {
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
  for (const [y, c] of [
    [0, '#275176'],
    [0.43, '#6899ad'],
    [0.75, '#f6b59e'],
    [1, '#ffe5ae'],
  ] as const)
    sky.addColorStop(y, c);
  p.fillStyle = sky;
  p.fillRect(0, 0, w, horizon);
  const sunX = w / 2 - 180;
  const sunY = horizon - 229;
  const glow = p.createRadialGradient(sunX, sunY, 29, sunX, sunY, 370);
  glow.addColorStop(0, '#ffefa7');
  glow.addColorStop(0.35, '#ffb67b88');
  glow.addColorStop(1, '#ffa18300');
  p.fillStyle = glow;
  p.fillRect(0, 0, w, horizon);
  p.fillStyle = '#fffbdc';
  p.beginPath();
  p.arc(sunX, sunY, 46, 0, Math.PI * 2);
  p.fill();
  function polygon(color: string, ...xy: number[]) {
    p.beginPath();
    for (let i = 0; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
    p.closePath();
    p.fillStyle = color;
    p.fill();
  }
  for (let i = 0; i < 90; i++) {
    const x = random() * w,
      y = 560 + random() * 310,
      size = 50 + random() * 255;
    polygon('#ffe1c944', x, y, x + size * 0.57, y - random() * 11, x + size, y - 4, x + size * 0.25, y + 4);
  }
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
  const water = p.createLinearGradient(0, horizon, 0, horizon + 300);
  water.addColorStop(0, '#efa694');
  water.addColorStop(0.14, '#6b96a7');
  water.addColorStop(0.55, '#30687a');
  water.addColorStop(1, '#143549');
  p.fillStyle = water;
  p.fillRect(0, horizon, w, horizon);
  for (let i = 0; i < 12500; i++) {
    const x = random() * w,
      y = random() ** 2 * 400;
    p.fillStyle = Math.abs(x - sunX) < random() * (55 + y * 0.7) ? '#ffdb9fa0' : random() < 0.5 ? '#adc9ce38' : '#1b405933';
    p.fillRect(x, horizon + y, 2 + random() * (14 + y * 0.2), 1 + y * 0.009);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  // At the front of the cylinder, +X is to the right.
  map.repeat.x = -1;
  map.offset.x = 1;
  const mesh = new T.Mesh(
    new T.CylinderGeometry(450, 450, 707, 128, 1, true),
    new T.MeshBasicMaterial({ map, side: T.BackSide, fog: false, depthWrite: false }),
  );
  mesh.renderOrder = -1;
  return mesh;
}
