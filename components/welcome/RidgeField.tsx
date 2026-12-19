'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

const foldDuration = 620;

export function RidgeField({ placement = 'welcome' }: { placement?: 'welcome' | 'hero' }) {
  return placement === 'hero' ? <RideTerrain /> : <WelcomeRidges />;
}

function WelcomeRidges() {
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const setFold = useRef<((folded: boolean) => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let trace: string;
    let ground: string;
    let width = 0;
    let height = 0;
    let fold = location.pathname === '/' ? 0 : 1;
    let target = fold;
    let from = fold;
    let changedAt = 0;
    let frame = 0;
    let lastDraw = 0;
    let pointerX = -1000;
    let pointerY = -1000;
    let points: Array<{ x: number; u: number; edge: number }> = [];

    function draw(ctx: CanvasRenderingContext2D, now: number) {
      const progress = motion.matches ? 1 : Math.min(1, (now - changedAt) / foldDuration);
      fold = from + (target - from) * (1 - (1 - progress) ** 3);
      const time = motion.matches ? 0 : now / 1000;
      const narrow = width < 640;
      const count = narrow ? 27 : 48;
      const gap = height * 0.77 / count;
      const terrain = 1 - fold;
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = trace;
      ctx.lineWidth = 1;

      if (terrain > 0.01) {
        for (let line = 0; line < count; line++) {
          const depth = line / (count - 1);
          const base = (height * 0.18 + gap * line) * terrain + height * 0.53 * fold;
          const peak = 0.5 + Math.sin(line * 0.41) * 0.13;
          const drift = time * (0.28 + depth * 0.13);
          const pointerDistance = (base - pointerY) / 120;
          const lift = motion.matches ? 0 : Math.exp(-(pointerDistance ** 2)) * (26 + depth * 44);
          ctx.beginPath();
          ctx.moveTo(0, base);
          for (const { x, u, edge } of points) {
            const envelope = edge * (0.32 + 0.68 * Math.exp(-(((u - peak) / 0.23) ** 2)));
            const wave = Math.sin(u * 19 - drift + line * 1.37) * 0.52
              + Math.sin(u * 43 + drift + line * 0.86) * 0.24
              + Math.sin(u * 87 - drift + line * 1.95) * 0.11;
            const localLift = lift * Math.exp(-(((x - pointerX) / 100) ** 2));
            ctx.lineTo(x, base - terrain * (Math.max(0, wave) * envelope * gap * (narrow ? 5 : 8) + localLift));
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = ground;
          ctx.lineTo(width, height);
          ctx.lineTo(0, height);
          ctx.fill();
          ctx.globalAlpha = (0.18 + depth * 0.44) * terrain;
          ctx.stroke();
        }
      }

      if (fold > 0.01) {
        ctx.beginPath();
        ctx.moveTo(0, height * 0.53);
        for (const { x, u, edge } of points) {
          const y = height * 0.53 - edge * (Math.abs(Math.sin(u * 13)) * 17 + Math.sin(u * 30) * 4);
          ctx.lineTo(x, y);
        }
        ctx.globalAlpha = fold * 0.64;
        ctx.lineWidth = 1.5;
        ctx.shadowColor = trace;
        ctx.shadowBlur = 14;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
    }

    function tick(now: number) {
      frame = 0;
      if (document.hidden) return;
      const moving = !motion.matches && (target === 0 || now - changedAt < foldDuration);
      if (now - lastDraw >= 30 || !moving) {
        draw(context!, now);
        lastDraw = now;
      }
      if (moving) frame = requestAnimationFrame(tick);
    }

    function schedule() {
      if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
    }

    function applyTheme() {
      const style = getComputedStyle(canvas!);
      trace = style.getPropertyValue('--brand').trim();
      ground = style.getPropertyValue('--background').trim();
      schedule();
    }

    function resize() {
      width = canvas!.clientWidth;
      height = canvas!.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(width * ratio);
      canvas!.height = Math.round(height * ratio);
      context!.setTransform(ratio, 0, 0, ratio, 0, 0);
      const steps = width < 640 ? 54 : 112;
      points = Array.from({ length: steps }, (_, index) => {
        const u = (index + 1) / steps;
        return { x: u * width, u, edge: Math.sin(Math.PI * u) ** 2 };
      });
      schedule();
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || motion.matches || target !== 0) return;
      pointerX = event.clientX;
      pointerY = event.clientY;
    }

    function leave() {
      pointerX = -1000;
      pointerY = -1000;
    }

    setFold.current = (folded) => {
      const next = Number(folded);
      if (target === next) return;
      from = fold;
      target = next;
      changedAt = performance.now();
      leave();
      schedule();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const themeObserver = new MutationObserver(applyTheme);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-workspace-theme'] });
    applyTheme();
    resize();
    motion.addEventListener('change', schedule);
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);

    return () => {
      setFold.current = null;
      cancelAnimationFrame(frame);
      observer.disconnect();
      themeObserver.disconnect();
      motion.removeEventListener('change', schedule);
      document.removeEventListener('visibilitychange', schedule);
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, []);

  useEffect(() => {
    setFold.current?.(pathname !== '/');
  }, [pathname]);

  return <canvas ref={canvasRef} aria-hidden="true" className="welcome-ridges" />;
}

function ridgePaths(seed: number, width: number, height: number, base: number, amplitude: number, frequency: number) {
  const phases = Array.from({ length: 3 }, () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296 * 6;
  });
  const points = Array.from({ length: 145 }, (_, index) => {
    const position = index / 144;
    const wave = 0.55 * Math.sin(position * frequency + phases[0])
      + 0.3 * Math.sin(position * frequency * 2.3 + phases[1])
      + 0.15 * Math.sin(position * frequency * 5.1 + phases[2]);
    return `${(position * width).toFixed(1)},${(base - amplitude * (wave + 0.4)).toFixed(1)}`;
  }).join('L');
  return { fill: `M0,${height}L${points}L${width},${height}Z`, line: `M${points}` };
}

const terrainLayers = [
  { seed: 11, base: 150, amplitude: 70, frequency: 6, tint: 18, opacity: 0.55 },
  { seed: 23, base: 210, amplitude: 60, frequency: 8, tint: 12, opacity: 0.42 },
  { seed: 37, base: 270, amplitude: 46, frequency: 4.5, tint: 7, opacity: 0.34 },
  { seed: 41, base: 326, amplitude: 18, frequency: 3, tint: 3, opacity: 0.28 },
].map((layer) => ({ ...layer, ...ridgePaths(layer.seed, 1440, 340, layer.base, layer.amplitude, layer.frequency) }));

function RideTerrain() {
  const floor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    function paint() {
      frame = 0;
      floor.current?.style.setProperty('--floor-offset', `${motion.matches ? 0 : window.scrollY * 0.2}px`);
    }
    function onScroll() {
      if (!motion.matches && !frame) frame = requestAnimationFrame(paint);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    motion.addEventListener('change', paint);
    paint();
    return () => {
      window.removeEventListener('scroll', onScroll);
      motion.removeEventListener('change', paint);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="ride-terrain" aria-hidden="true">
      <div className="ride-terrain__sky" />
      <div className="ride-terrain__ridges">
        <svg viewBox="0 0 1440 340" preserveAspectRatio="none">
          {terrainLayers.map(({ seed, fill, line, tint, opacity }) => (
            <g key={seed}>
              <path d={fill} fill={`color-mix(in srgb, var(--brand) ${tint}%, var(--background))`} />
              {[10, 22, 38].map((offset, index) => (
                <path key={offset} d={line} transform={`translate(0 ${offset})`} fill="none" stroke="var(--brand)"
                  strokeOpacity={opacity * (0.42 - index * 0.12)} vectorEffect="non-scaling-stroke" />
              ))}
              <path d={line} fill="none" stroke="var(--brand)" strokeOpacity={opacity} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </svg>
      </div>
      <div className="ride-terrain__floor" ref={floor} />
    </div>
  );
}

const road = ridgePaths(5, 600, 100, 70, 26, 4);

export function RidgeStrip() {
  return (
    <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={road.fill} fill="color-mix(in srgb, var(--brand) 8%, transparent)" />
      {[0, 12, 26].map((offset, index) => (
        <path key={offset} d={road.line} transform={`translate(0 ${offset})`} fill="none" stroke="var(--brand)"
          strokeOpacity={0.5 - index * 0.14} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
