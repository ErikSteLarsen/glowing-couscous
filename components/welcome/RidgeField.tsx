'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

const foldDuration = 620;

export function RidgeField({ placement = 'welcome' }: { placement?: 'welcome' | 'hero' }) {
  const hero = placement === 'hero';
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
    let fold = hero || location.pathname === '/' ? 0 : 1;
    let target = fold;
    let from = fold;
    let changedAt = 0;
    let frame = 0;
    let lastDraw = 0;
    const introStartedAt = performance.now();
    let inView = !hero;
    let pointerX = -1000;
    let pointerY = -1000;
    let points: Array<{ x: number; u: number; edge: number }> = [];

    function draw(ctx: CanvasRenderingContext2D, now: number) {
      const progress = motion.matches ? 1 : Math.min(1, (now - changedAt) / foldDuration);
      fold = from + (target - from) * (1 - (1 - progress) ** 3);
      const time = motion.matches ? 0 : (hero ? Math.min(now - introStartedAt, foldDuration) : now) / 1000;
      const narrow = width < 640;
      const count = hero ? 17 : narrow ? 27 : 48;
      const gap = height * (hero ? 0.6 : 0.77) / count;
      const terrain = 1 - fold;
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = trace;
      ctx.lineWidth = 1;

      if (terrain > 0.01) {
        for (let line = 0; line < count; line++) {
          const depth = line / (count - 1);
          const base = (height * (hero ? 0.38 : 0.18) + gap * line) * terrain + height * 0.53 * fold;
          const peak = 0.5 + Math.sin(line * 0.41) * 0.13;
          const drift = time * (hero ? 0.12 : 0.28 + depth * 0.13);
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
            ctx.lineTo(x, base - terrain * (Math.max(0, wave) * envelope * gap * (hero ? 9 : narrow ? 5 : 8) + localLift));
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
      if (document.hidden || !inView) return;
      const moving = !motion.matches && (hero
        ? now - introStartedAt < foldDuration
        : target === 0 || now - changedAt < foldDuration);
      if (now - lastDraw >= 30 || !moving) {
        draw(context!, now);
        lastDraw = now;
      }
      if (moving) frame = requestAnimationFrame(tick);
    }

    function schedule() {
      if (!frame && !document.hidden && inView) frame = requestAnimationFrame(tick);
    }

    function applyTheme() {
      const style = getComputedStyle(canvas!);
      trace = style.getPropertyValue('--brand').trim();
      ground = style.getPropertyValue(hero ? '--surface' : '--background').trim();
      schedule();
    }

    function resize() {
      width = canvas!.clientWidth;
      height = canvas!.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(width * ratio);
      canvas!.height = Math.round(height * ratio);
      context!.setTransform(ratio, 0, 0, ratio, 0, 0);
      const steps = hero ? 140 : width < 640 ? 54 : 112;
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

    const visibilityObserver = hero ? new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) {
        schedule();
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    }) : null;
    visibilityObserver?.observe(canvas);

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const themeObserver = new MutationObserver(applyTheme);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-workspace-theme'] });
    applyTheme();
    resize();
    motion.addEventListener('change', schedule);
    document.addEventListener('visibilitychange', schedule);
    if (!hero) {
      window.addEventListener('pointermove', move, { passive: true });
      document.documentElement.addEventListener('pointerleave', leave);
    }

    return () => {
      setFold.current = null;
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibilityObserver?.disconnect();
      themeObserver.disconnect();
      motion.removeEventListener('change', schedule);
      document.removeEventListener('visibilitychange', schedule);
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [hero]);

  useEffect(() => {
    setFold.current?.(!hero && pathname !== '/');
  }, [hero, pathname]);

  return <canvas ref={canvasRef} aria-hidden="true" className={hero ? "ride-home__ridge" : "welcome-ridges"} />;
}
