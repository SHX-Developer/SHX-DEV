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
};

type Subscriber = (time: number, delta: number) => void;

const subscribers = new Set<Subscriber>();
let frame = 0;
let lastTime = 0;
let lastScrollY = 0;
let targetPx = 0.5;
let targetPy = 0.5;
let started = false;

const measure = () => {
  cosmos.vw = window.innerWidth;
  cosmos.vh = window.innerHeight;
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
