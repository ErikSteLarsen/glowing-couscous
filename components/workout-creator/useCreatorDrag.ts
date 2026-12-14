import { useEffect, useEffectEvent, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { stepName, type CreatorNode } from '@/lib/workout-creator/tree';
import { canPlace, nodeAt, type Destination } from './creator-editing';

type Gap = Destination & { x: number; y: number; width: number };
type Lifted = { left: number; width: number; height: number; offsetY: number };
type DragView = { source: number[]; x: number; y: number; label: string; touch: boolean; lifted: Lifted | null; gap?: Gap; dropLabel?: string };
type Press = {
  id: number;
  touch: boolean;
  from: number[];
  x: number;
  y: number;
  timer?: number;
  gap?: Gap;
  settledAt: number;
  active: boolean;
  lifted: Lifted | null;
};

export function useCreatorDrag(items: CreatorNode[], onMove: (from: number[], to: Destination) => void, onCancel: () => void) {
  const root = useRef<HTMLDivElement>(null);
  const press = useRef<Press | null>(null);
  const [view, setView] = useState<DragView | null>(null);
  const suppressed = useRef(0);

  function viewAt(current: Press, x: number, y: number): DragView | null {
    const node = nodeAt(items, current.from);
    const wrapper = root.current;
    if (!node || !wrapper) return null;
    const gap = pickGap(wrapper, current.from, node, x, y);
    if (gap?.parent.join('.') !== current.gap?.parent.join('.') || gap?.index !== current.gap?.index) current.settledAt = performance.now();
    current.gap = gap;
    const parent = gap?.parent.length ? nodeAt(items, gap.parent) : null;
    const same = current.from.slice(0, -1).join('.') === gap?.parent.join('.');
    const dropLabel = same ? 'Reorder' : parent?.kind === 'repeat' ? `Into Repeat ${parent.reps}×` : 'Out to top level';
    const label = node.kind === 'repeat' ? `Repeat ${node.reps}×` : stepName(node);
    return { source: current.from, x, y, label, touch: current.touch, lifted: current.lifted, gap, dropLabel };
  }

  const update = useEffectEvent((current: Press, x: number, y: number) => {
    const next = viewAt(current, x, y);
    if (next) setView(next);
  });

  const finish = useEffectEvent((current: Press, drop: boolean) => {
    if (current.timer) window.clearTimeout(current.timer);
    press.current = null;
    if (!current.active) return;
    setView(null);
    suppressed.current = Date.now() + 350;
    if (drop && current.gap) onMove(current.from, current.gap);
    else onCancel();
  });

  useEffect(() => {
    function move(event: PointerEvent) {
      const current = press.current;
      if (!current || current.id !== event.pointerId) return;
      const distance = Math.hypot(event.clientX - current.x, event.clientY - current.y);
      if (!current.active && current.touch && distance >= 8) return finish(current, false);
      if (!current.active && (current.touch || distance < 6)) return;
      current.active = true;
      const scroll = root.current?.querySelector<HTMLElement>('.creator-scroll');
      if (scroll) {
        const bounds = scroll.getBoundingClientRect();
        if (event.clientY > bounds.bottom - 32) scroll.scrollTop += 16;
        else if (event.clientY < bounds.top + 32) scroll.scrollTop -= 16;
      }
      update(current, event.clientX, event.clientY);
    }
    function end(event: PointerEvent) {
      const current = press.current;
      if (!current || current.id !== event.pointerId) return;
      const settled = !current.touch || performance.now() - current.settledAt >= 200;
      finish(current, event.type === 'pointerup' && settled);
    }
    function touchmove(event: TouchEvent) {
      if (press.current?.active) event.preventDefault();
    }
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape' && press.current) finish(press.current, false);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('touchmove', touchmove, { passive: false });
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('touchmove', touchmove);
      window.removeEventListener('keydown', key);
      if (press.current?.timer) window.clearTimeout(press.current.timer);
    };
  }, []);

  function start(event: ReactPointerEvent, path: number[]) {
    if (event.button !== 0 || !event.isPrimary) return;
    const touch = event.pointerType === 'touch';
    const current: Press = {
      id: event.pointerId, touch, from: path, x: event.clientX, y: event.clientY, active: false, settledAt: performance.now(),
      lifted: liftedRow(event.currentTarget, event.clientY),
    };
    press.current = current;
    if (touch) {
      current.timer = window.setTimeout(() => {
        if (press.current !== current) return;
        current.active = true;
        navigator.vibrate?.(12);
        // Show the insertion line at once, before the finger has moved.
        const next = viewAt(current, current.x, current.y);
        if (next) setView(next);
      }, 400);
    } else event.preventDefault();
  }

  return { root, start, view, suppressClick: () => Date.now() < suppressed.current };
}

/** The row being dragged, measured once so the clone keeps its size and the finger keeps its grip point. */
function liftedRow(grip: Element, pointerY: number): Lifted | null {
  const rect = grip.closest('[data-creator-row]')?.getBoundingClientRect();
  return rect ? { left: rect.left, width: rect.width, height: rect.height, offsetY: pointerY - rect.top } : null;
}

function pickGap(root: HTMLElement, from: number[], node: CreatorNode, x: number, y: number) {
  const scroll = root.querySelector('.creator-scroll')?.getBoundingClientRect();
  if (!scroll || x < scroll.left || x > scroll.right || y < scroll.top || y > scroll.bottom) return;
  const gaps: Gap[] = [];
  for (const list of root.querySelectorAll<HTMLElement>('[data-creator-list]')) {
    const path = list.dataset.creatorList;
    const parent = path ? path.split('.').map(Number) : [];
    if (from.every((part, index) => parent[index] === part) || !canPlace(node, parent)) continue;
    const { left, width, top, height } = list.getBoundingClientRect();
    const rows = [...list.children].filter((child) => child.hasAttribute('data-creator-node'));
    if (!rows.length) gaps.push({ parent, index: 0, x: left, y: top + height / 2, width });
    rows.forEach((row, index) => {
      const rect = row.getBoundingClientRect();
      gaps.push({ parent, index, x: left, y: rect.top - 2, width });
      if (index === rows.length - 1) gaps.push({ parent, index: index + 1, x: left, y: rect.bottom + 2, width });
    });
  }
  let winner: Gap | undefined;
  let best = 70;
  for (const gap of gaps) {
    if (gap.y < scroll.top || gap.y > scroll.bottom) continue;
    const score = Math.abs(y - gap.y) + Math.max(0, gap.x - x) * 0.8 - gap.parent.length * 0.5;
    if (score < best) {
      winner = gap;
      best = score;
    }
  }
  return winner;
}
