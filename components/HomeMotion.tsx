'use client';

import { useEffect, useRef } from 'react';

export function HomeMotion() {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const overview = marker.current?.parentElement;
    if (!overview) return;

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (!motion.matches) {
      try {
        if (!sessionStorage.getItem('tempo-home-seen')) {
          sessionStorage.setItem('tempo-home-seen', '1');
          overview.dataset.homeIntro = '';
        }
      } catch {
        // This effect is cosmetic when session storage is disabled.
      }
    }

    let active: HTMLElement | null = null;
    function clear() {
      active?.removeAttribute('data-home-spotlight');
      active = null;
    }
    function move(event: PointerEvent) {
      if (motion.matches || event.pointerType !== 'mouse') return;
      const surface = (event.target as Element).closest<HTMLElement>('.home-spotlight');
      if (surface !== active) clear();
      if (!surface) return;

      const bounds = surface.getBoundingClientRect();
      surface.style.setProperty('--spot-x', `${event.clientX - bounds.left}px`);
      surface.style.setProperty('--spot-y', `${event.clientY - bounds.top}px`);
      surface.dataset.homeSpotlight = '';
      active = surface;
    }

    overview.addEventListener('pointermove', move, { passive: true });
    overview.addEventListener('pointerleave', clear);
    motion.addEventListener('change', clear);
    return () => {
      clear();
      overview.removeEventListener('pointermove', move);
      overview.removeEventListener('pointerleave', clear);
      motion.removeEventListener('change', clear);
    };
  }, []);

  return <span hidden ref={marker} />;
}
