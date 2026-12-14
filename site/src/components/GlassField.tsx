import { useEffect } from 'react';
import { cosmos } from './cosmos/cosmosState';
import { attachLiquidGlass, supportsRefraction } from '../hooks/useLiquidGlass';
import { getProfile, subscribeFx } from '../utils/effects';
import { GLASS_SELECTOR } from './glassSurfaces';

/** Shape of the refracting rim for an element of the given size and corner radius. */
const rimFor = (element: HTMLElement) => (width: number, height: number) => {
  const small = Math.min(width, height);
  const radius = getComputedStyle(element).borderTopLeftRadius;
  const corner = parseFloat(radius) || 0;
  const full = corner >= small / 2 - 0.5 || /%/.test(radius);
  // ~30% of the short side, capped at the header's 20px: pills and discs keep a calm centre.
  const bezel = Math.max(6, Math.min(20, Math.round(small * 0.3)));
  return {
    radius: full ? ('full' as const) : corner,
    bezel,
    strength: Math.round(bezel * 2.2),
  };
};

/**
 * Past this area (CSS px squared) a surface counts as a big card or panel. Two or more of them
 * refracting at once is where the SVG backdrop filter stops scaling on many GPUs (a measured
 * 60 -> 12 fps cliff), so the 'small' step of the effects ladder leaves them out.
 */
const BIG_SURFACE = 150_000;

/** Refracts every glass surface as it mounts / nears the viewport; returns the teardown. */
const refractAllSurfaces = (onlySmall: boolean) => {
  const attached = new Map<HTMLElement, () => void>();
  const watched = new Set<HTMLElement>();

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const element = entry.target as HTMLElement;
        if (!entry.isIntersecting || attached.has(element)) return;
        if (Math.min(element.offsetWidth, element.offsetHeight) < 34) return;
        if (onlySmall && element.offsetWidth * element.offsetHeight > BIG_SURFACE) return;
        attached.set(element, attachLiquidGlass(element, rimFor(element)));
      });
    },
    { rootMargin: '200px 0px' },
  );

  const scan = () => {
    document.querySelectorAll<HTMLElement>(GLASS_SELECTOR).forEach((element) => {
      // The hole's torn copies of the hero are flat on purpose.
      if (watched.has(element) || element.closest('.swallow-layer')) return;
      watched.add(element);
      io.observe(element);
    });
    watched.forEach((element) => {
      if (element.isConnected) return;
      attached.get(element)?.();
      attached.delete(element);
      watched.delete(element);
      io.unobserve(element);
    });
  };

  let timer = 0;
  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(scan, 120);
  };

  scan();
  // The HUD rewrites its text every few frames; that is not a new surface.
  const mutations = new MutationObserver((records) => {
    const relevant = records.some((record) => !(record.target as Element).closest?.('.cosmos-hud, .cosmos, .swallow-layer'));
    if (relevant) schedule();
  });
  mutations.observe(document.body, { childList: true, subtree: true });

  return () => {
    window.clearTimeout(timer);
    mutations.disconnect();
    io.disconnect();
    attached.forEach((detach) => detach());
    attached.clear();
    watched.clear();
  };
};

/**
 * Gives every glass surface on the page the same refracting edge as the header.
 * Only surfaces near the viewport pay for it. It is the most expensive glass
 * effect there is, so it runs on the High and Ultra effects tiers only, and the frame
 * monitor takes the big surfaces away first if the GPU cannot carry them (see fxFrame).
 */
export const GlassField = () => {
  useEffect(() => {
    if (!supportsRefraction() || cosmos.mode === 'lite') return;

    let stop: (() => void) | null = null;
    let running: 'small' | 'all' | null = null;
    const sync = () => {
      const level = getProfile().refraction;
      const wanted = level === 'header' ? null : level;
      if (wanted === running) return;
      stop?.();
      stop = wanted ? refractAllSurfaces(wanted === 'small') : null;
      running = wanted;
    };
    sync();
    const unsubscribe = subscribeFx(sync);
    return () => {
      unsubscribe();
      stop?.();
    };
  }, []);

  return null;
};
