/**
 * Visual-effects level for the whole site.
 *
 * Four tiers trade spectacle for smoothness. "Auto" (the default) picks a tier
 * from the device, then watches real frame times and steps down if the page
 * stutters. A visitor can pin any tier from the header; the choice is remembered.
 *
 * What a tier controls lives in PROFILES; glass.css reads `html[data-fx]` for the
 * CSS side (flat vs blurred glass, decorative animations).
 */

export type FxTier = 'low' | 'medium' | 'high' | 'ultra';
export type FxChoice = 'auto' | FxTier;

export type FxProfile = {
  /** Ray-marched black hole: pixels rendered per frame (megapixels). */
  holePixels: number;
  holeFps: number;
  holeSteps: number;
  /** 0 drops the haze slab, the lensed nebula and two of the three star layers. */
  holeDetail: 0 | 1;
  /** Idle twinkle rate of the 2D starfield; 0 = static sky, redrawn only on scroll / pointer. */
  starFps: number;
  starDensity: number;
  meteors: boolean;
  /** SVG refraction: the header always has it; High and Ultra give it to every glass surface. */
  refraction: 'header' | 'all';
  /** Planets, galaxy and pulsar: flat CSS sprites, or physically shaded WebGL bodies. */
  bodies: 'css' | 'gl';
  /** WebGL body detail: 1 = shaded, 2 = adds shadows, rays and fine surface detail. */
  bodyDetail: 1 | 2;
  bodyDpr: number;
  bodyFps: number;
  /** The hole bends the starfield around it (gravitational lensing). */
  lensStars: boolean;
  /** Scrolling feeds the sky into the hole: nothing, just stars, or stars + nebula + hero. */
  swallow: 'none' | 'stars' | 'all';
};

export const FX_TIERS: FxTier[] = ['low', 'medium', 'high', 'ultra'];

export const PROFILES: Record<FxTier, FxProfile> = {
  low: {
    holePixels: 0.4,
    holeFps: 24,
    holeSteps: 110,
    holeDetail: 0,
    starFps: 0,
    starDensity: 0.4,
    meteors: false,
    refraction: 'header',
    bodies: 'css',
    bodyDetail: 1,
    bodyDpr: 1,
    bodyFps: 30,
    lensStars: false,
    swallow: 'none',
  },
  medium: {
    holePixels: 1.0,
    holeFps: 30,
    holeSteps: 150,
    holeDetail: 1,
    starFps: 15,
    starDensity: 0.7,
    meteors: false,
    refraction: 'header',
    bodies: 'css',
    bodyDetail: 1,
    bodyDpr: 1,
    bodyFps: 30,
    lensStars: true,
    swallow: 'stars',
  },
  high: {
    holePixels: 1.7,
    holeFps: 40,
    holeSteps: 180,
    holeDetail: 1,
    starFps: 30,
    starDensity: 1,
    meteors: true,
    refraction: 'all',
    bodies: 'gl',
    bodyDetail: 1,
    bodyDpr: 1,
    bodyFps: 30,
    lensStars: true,
    swallow: 'all',
  },
  ultra: {
    holePixels: 2.2,
    holeFps: 60,
    holeSteps: 200,
    holeDetail: 1,
    starFps: 60,
    starDensity: 1,
    meteors: true,
    refraction: 'all',
    bodies: 'gl',
    bodyDetail: 2,
    bodyDpr: 1.5,
    bodyFps: 60,
    lensStars: true,
    swallow: 'all',
  },
};

type NavigatorWithHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
};

const CHOICE_KEY = 'shx-fx';
const AUTO_KEY = 'shx-fx-auto';

const isTier = (value: unknown): value is FxTier => FX_TIERS.includes(value as FxTier);
const isChoice = (value: unknown): value is FxChoice => value === 'auto' || isTier(value);

/** First guess for "Auto", from what the browser tells us about the device. */
const detectTier = (): FxTier => {
  const nav = navigator as NavigatorWithHints;
  const params = new URLSearchParams(window.location.search);
  const effects = params.get('effects');
  if (effects === 'lite') return 'low';
  if (effects === 'full') return 'high';
  if (nav.connection?.saveData === true) return 'low';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'low';

  const cores = nav.hardwareConcurrency ?? 8;
  const memory = nav.deviceMemory ?? 8;
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const apple = /Macintosh|Mac OS X|iPad|iPhone|iPod/i.test(nav.userAgent);
  const safari = /Safari/i.test(nav.userAgent) && !/Chrome|Chromium|CriOS|Edg|OPR|Android/i.test(nav.userAgent);

  if (cores <= 2 || memory <= 2) return 'low';
  if (touch) return cores <= 4 || memory <= 3 ? 'low' : 'medium';
  // Retina Macs push 4x the pixels under every blurred layer: start safe, let people opt up.
  if (apple || safari || cores <= 4 || memory <= 4) return 'medium';
  return 'high';
};

const readStorage = (storage: Storage, key: string) => {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
};

const writeStorage = (storage: Storage, key: string, value: string) => {
  try {
    storage.setItem(key, value);
  } catch {
    /* private mode: the choice simply lasts for this visit */
  }
};

type FxState = {
  choice: FxChoice;
  tier: FxTier;
  /** What Auto detected / settled on; shown next to "Auto" in the picker. */
  autoTier: FxTier;
};

const state: FxState = { choice: 'auto', tier: 'high', autoTier: 'high' };
let snapshot: FxState = { ...state };
const listeners = new Set<() => void>();
let started = false;

const apply = () => {
  const root = document.documentElement;
  root.dataset.fx = state.tier;
  // Older rules (global.css) key their calmer motion off this class.
  root.classList.toggle('performance-lite', state.tier === 'low' || state.tier === 'medium');
  snapshot = { ...state };
  listeners.forEach((listener) => listener());
};

export const initEffects = () => {
  if (started || typeof window === 'undefined') return;
  started = true;

  const params = new URLSearchParams(window.location.search);
  const forced = params.get('quality');
  const stored = readStorage(window.localStorage, CHOICE_KEY);

  const detected = detectTier();
  const remembered = readStorage(window.sessionStorage, AUTO_KEY);
  // A tier the monitor already demoted to this session sticks across reloads.
  state.autoTier = isTier(remembered) && FX_TIERS.indexOf(remembered) < FX_TIERS.indexOf(detected) ? remembered : detected;

  if (isChoice(forced)) {
    state.choice = forced;
  } else if (isChoice(stored)) {
    state.choice = stored;
  }
  state.tier = state.choice === 'auto' ? state.autoTier : state.choice;
  // Shader compile and first paint make the opening frames slow: don't judge them.
  resetMonitor(4500);
  apply();
};

export const getFx = (): FxState => snapshot;
export const getProfile = (): FxProfile => PROFILES[snapshot.tier];

export const subscribeFx = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const setFxChoice = (choice: FxChoice) => {
  state.choice = choice;
  state.tier = choice === 'auto' ? state.autoTier : choice;
  writeStorage(window.localStorage, CHOICE_KEY, choice);
  resetMonitor();
  apply();
};

/* ---- Frame-time monitor (Auto only) -------------------------------------- */

const WINDOW = 72;
const frames: number[] = [];
let sinceCheck = 0;
let quietUntil = 0;

const resetMonitor = (cooldownMs = 3500) => {
  frames.length = 0;
  sinceCheck = 0;
  quietUntil = performance.now() + cooldownMs;
};

/**
 * Called once per animation frame by the cosmos ticker. If the median frame
 * takes longer than 38ms (under ~26fps) the page is struggling on this device,
 * so Auto drops one tier. A steady 33ms is only a 30Hz display / low-power cap,
 * which is no reason to degrade. It never climbs back on its own, so it can't flap.
 */
export const fxFrame = (delta: number, now: number) => {
  if (state.choice !== 'auto' || state.tier === 'low') return;
  if (now < quietUntil) return;
  // A frame this long is a tab switch or a debugger pause, not slowness.
  if (delta > 400) return;

  frames.push(delta);
  if (frames.length > WINDOW) frames.shift();
  sinceCheck += 1;
  if (frames.length < WINDOW || sinceCheck < 24) return;
  sinceCheck = 0;

  const sorted = [...frames].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  if (median <= 38) return;

  const next = FX_TIERS[Math.max(0, FX_TIERS.indexOf(state.tier) - 1)];
  state.autoTier = next;
  state.tier = next;
  writeStorage(window.sessionStorage, AUTO_KEY, next);
  resetMonitor(5000);
  apply();
};

/** Components that only need a yes/no at render time. */
export const isPerformanceLite = () => snapshot.tier === 'low' || snapshot.tier === 'medium';
