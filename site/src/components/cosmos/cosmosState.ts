/**
 * Shared state + a single requestAnimationFrame ticker for every cosmic layer
 * (black hole, starfield, planets, nebulae, HUD). One loop, one set of reads.
 */

import { fxFrame } from '../../utils/effects';

export type CosmosMode = 'full' | 'lite';

type NavigatorWithHints = Navigator & { connection?: { saveData?: boolean } };

export const cosmos = {
  scrollY: 0,
  /** Smoothed scroll velocity in px per 16.7ms frame (signed). */
  velocity: 0,
  vw: 0,
  vh: 0,
  maxScroll: 1,
  /** Pointer position, 0..1, smoothed. */
  px: 0.5,
  py: 0.5,
  reducedMotion: false,
  mode: 'full' as CosmosMode,
  /** Set when the WebGL planets cannot run, so the flat CSS ones take over. */
  bodiesFailed: false,
  /** Multiplies every body's size (1 normally; raised from the dev console to inspect them). */
  bodyScale: 1,
  /**
   * The black hole as the rest of the sky sees it, in viewport pixels. Published by
   * BlackHole every frame so the starfield, nebulae and hero can bend around it.
   */
  hole: {
    x: 0,
    y: 0,
    /** Apparent radius of the shadow. */
    shadow: 0,
    /** Einstein radius / shadow radius for the current camera distance. */
    kappa: 2.5,
    /** 0..1: how present the hole is (intro fade-in, scroll fade-out). */
    strength: 0,
    /** 0..1: how hard it is feeding on the sky (peaks mid-scroll, zero at the top). */
    swallow: 0,
    /** Scroll progress through the hole's lifetime, 0..1. */
    progress: 0,
    /** Where the hole rests at the top of the page (progress 0), in viewport px. */
    restX: 0,
    restY: 0,
    /** 0..1: how much of the hole exists right now (birth on load, death on scroll); scales everything. */
    presence: 0,
    /**
     * Tidal infall clock, 0..1: how far the free-fall of the sky has run (see holeWarp.ts).
     * Zero at the top of the page, one when the whole hero has gone in.
     */
    fall: 0,
  },
};

type Subscriber = (time: number, delta: number) => void;

const subscribers = new Set<Subscriber>();
let frame = 0;
let lastTime = 0;
let lastScrollY = 0;
let targetPx = 0.5;
let targetPy = 0.5;
let started = false;

const coarsePointer =
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
let stableWidth = 0;
let stableHeight = 0;

const measure = () => {
  const width = window.innerWidth;
  let height = window.innerHeight;
  // On a phone the address bar slides away while scrolling, which resizes the viewport by
  // 50-100px on every flick. Re-allocating every canvas on each of those is the classic way to
  // make a mobile browser run out of memory, so the viewport only counts as changed when its
  // width changed (rotation) or its height moved by far more than a toolbar.
  if (coarsePointer && stableWidth === width && Math.abs(height - stableHeight) < 180) {
    height = Math.max(height, stableHeight);
  } else {
    stableWidth = width;
    stableHeight = height;
  }
  cosmos.vw = width;
  cosmos.vh = height;
  cosmos.maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
};

const tick = (now: number) => {
  frame = 0;
  if (!subscribers.size) return;

  const rawDelta = now - lastTime || 16.7;
  const delta = Math.min(64, rawDelta);
  lastTime = now;
  fxFrame(rawDelta, now);

  cosmos.scrollY = window.scrollY;
  const instant = ((cosmos.scrollY - lastScrollY) / delta) * 16.7;
  lastScrollY = cosmos.scrollY;
  cosmos.velocity += (instant - cosmos.velocity) * 0.18;
  if (Math.abs(cosmos.velocity) < 0.01) cosmos.velocity = 0;

  const follow = 1 - Math.pow(0.002, delta / 1000);
  cosmos.px += (targetPx - cosmos.px) * follow;
  cosmos.py += (targetPy - cosmos.py) * follow;

  subscribers.forEach((subscriber) => subscriber(now / 1000, delta));
  frame = window.requestAnimationFrame(tick);
};

const onPointerMove = (event: PointerEvent) => {
  targetPx = event.clientX / Math.max(1, window.innerWidth);
  targetPy = event.clientY / Math.max(1, window.innerHeight);
};

const onVisibility = () => {
  if (document.hidden) {
    window.cancelAnimationFrame(frame);
    frame = 0;
  } else if (subscribers.size && !frame) {
    lastTime = performance.now();
    frame = window.requestAnimationFrame(tick);
  }
};

const start = () => {
  if (started) return;
  started = true;

  const params = new URLSearchParams(window.location.search);
  const hints = navigator as NavigatorWithHints;
  cosmos.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  cosmos.mode =
    params.get('effects') === 'lite' || hints.connection?.saveData === true ? 'lite' : 'full';

  // Handy for inspecting the sky from the console while developing locally.
  if (window.location.hostname === 'localhost') {
    (window as unknown as { __cosmos: typeof cosmos }).__cosmos = cosmos;
  }

  measure();
  cosmos.scrollY = window.scrollY;
  lastScrollY = cosmos.scrollY;

  window.addEventListener('resize', measure, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  // Page height changes as sections animate in / images load.
  if ('ResizeObserver' in window) {
    new ResizeObserver(measure).observe(document.body);
  }
};

export const remeasureCosmos = measure;

export const subscribeCosmos = (subscriber: Subscriber) => {
  start();
  subscribers.add(subscriber);
  if (!frame && !document.hidden) {
    lastTime = performance.now();
    frame = window.requestAnimationFrame(tick);
  }

  return () => {
    subscribers.delete(subscriber);
    if (!subscribers.size && frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
  };
};

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};
