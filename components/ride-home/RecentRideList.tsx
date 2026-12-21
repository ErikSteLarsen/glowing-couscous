'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function RecentRideList({ children, total, more }: { children: ReactNode; total: number; more: ReactNode }) {
  const container = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const footer = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const area = container.current!;
    const rides = list.current!;
    const link = footer.current!;
    const rows = Array.from(rides.children);

    function fit() {
      // Keep every row measurable, including wrapped titles, when the panel grows again.
      const { top, bottom } = area.getBoundingClientRect();
      const ends = rows.map(row => row.getBoundingClientRect().bottom);
      const overflow = total > rows.length || ends[ends.length - 1] > bottom;
      const limit = overflow ? bottom - link.getBoundingClientRect().height : bottom;
      rows.forEach((row, index) => row.toggleAttribute('data-fits', ends[index] <= limit));
      area.toggleAttribute('data-overflow', overflow);
      // The link follows the last ride shown, not the bottom of the panel.
      const lastEnd = ends.findLast(end => end <= limit) ?? top;
      area.style.setProperty('--rides-end', `${lastEnd - top}px`);
    }

    const observer = new ResizeObserver(fit);
    observer.observe(area);
    rows.forEach(row => observer.observe(row));
    observer.observe(link);
    fit();
    return () => observer.disconnect();
  }, [children, total]);

  return (
    <div className="ride-home__list" ref={container} data-more-mobile={total > 3 || undefined}>
      <ul className="ride-home__rides" ref={list}>{children}</ul>
      <div className="ride-home__more" ref={footer}>{more}</div>
    </div>
  );
}
