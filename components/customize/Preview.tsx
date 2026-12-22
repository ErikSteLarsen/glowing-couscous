import { useEffect, useRef, useState } from 'react';
import { RotateCcw, RotateCw, Scan } from 'lucide-react';
import { ghostButtonClassName } from '@/components/ui';
import { swatch, type RiderLook } from '@/lib/ride/rider-look';
import type { Part } from './Choices';
import type { createStudio } from './studio';

type Studio = ReturnType<typeof createStudio>;

export function Preview({ look, focus, showAll }: { look: RiderLook; focus: Part; showAll: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [studio, setStudio] = useState<Studio>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let active = true;
    let scene: Studio;
    function fallback() {
      if (!active) return;
      scene?.dispose();
      scene = undefined;
      setFailed(true);
    }
    element.addEventListener('webglcontextlost', fallback);
    void import('./studio').then(({ createStudio }) => {
      if (!active) return;
      scene = createStudio(element, fallback);
      if (scene) setStudio(scene);
      else fallback();
    }).catch(fallback);
    return () => {
      active = false;
      element.removeEventListener('webglcontextlost', fallback);
      scene?.dispose();
    };
  }, []);

  useEffect(() => {
    if (!failed) studio?.update(look, focus);
  }, [studio, look, focus, failed]);

  if (failed) {
    return (
      <div className="m-auto max-w-md space-y-2 p-4 text-center text-sm">
        <p className="font-medium text-[var(--text)]">3D preview unavailable</p>
        <p>You can still choose colors and wheels and save them for your next ride.</p>
        <p aria-live="polite">{swatch('jersey', look.jersey).label} jersey, {swatch('frame', look.frame).label.toLowerCase()} frame, {look.rearWheel} rear wheel</p>
      </div>
    );
  }

  const control = `${ghostButtonClassName('default')} min-h-11! min-w-11!`;
  return (
    <>
      <canvas ref={canvas} role="img" aria-label="Your rider and bike" className="min-h-0 w-full flex-1 cursor-grab touch-pan-y active:cursor-grabbing" />
      {!studio && <span className="absolute inset-0 grid place-items-center text-sm" role="status">Loading preview…</span>}
      <div className="flex items-center justify-between gap-1 border-t border-[var(--border)] px-1 text-[13px] sm:px-3 sm:py-1">
        <div className="flex items-center">
          <button aria-label="Turn left" className={control} onClick={() => studio?.turn(-Math.PI / 6)}><RotateCcw size={17} /></button>
          Drag to turn
          <button aria-label="Turn right" className={control} onClick={() => studio?.turn(Math.PI / 6)}><RotateCw size={17} /></button>
        </div>
        <button className={control} onClick={() => { showAll(); studio?.reset(); }}><Scan size={17} aria-hidden />Full view</button>
      </div>
    </>
  );
}
