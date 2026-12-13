import { useEffect } from 'react';
import { GLASS_SELECTOR } from './glassSurfaces';

/**
 * Sets --gx / --gy / --gl on the glass surface under the pointer. The CSS in
 * glass.css turns those into a soft light that slides across the material.
 */
export const GlassLight = () => {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    let current: HTMLElement | null = null;
    let frame = 0;
    let lastEvent: PointerEvent | null = null;

    const release = () => {
      if (current) current.style.setProperty('--gl', '0');
      current = null;
    };

    const update = () => {
      frame = 0;
      const event = lastEvent;
      if (!event) return;

      const next = (event.target as Element | null)?.closest<HTMLElement>(GLASS_SELECTOR) ?? null;
      if (next !== current) {
        release();
        current = next;
      }
      if (!current) return;

      const rect = current.getBoundingClientRect();
      current.style.setProperty('--gx', `${event.clientX - rect.left}px`);
      current.style.setProperty('--gy', `${event.clientY - rect.top}px`);
      current.style.setProperty('--gl', '1');
    };

    const onMove = (event: PointerEvent) => {
      // The moving highlight repaints the blurred layer under it: skip it on Low.
      if (document.documentElement.dataset.fx === 'low') return;
      lastEvent = event;
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', release);
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', release);
      if (frame) window.cancelAnimationFrame(frame);
      release();
    };
  }, []);

  return null;
};
