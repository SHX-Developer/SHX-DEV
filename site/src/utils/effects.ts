/**
 * Visual-effects level for the whole site.
 *
 * Four tiers trade spectacle for smoothness. "Auto" (the default) picks a tier
 * from the device, then watches real frame times and steps down if the page
 * stutters. A visitor can pin any tier from the header; the choice is remembered.
 *
 * Phones get a second, harder layer on top of the tier: whatever tier is picked, a
 * phone never gets the desktop budgets (see phoneProfile), because a phone that
 * runs out of GPU or memory does not stutter, it reloads the page. A crash guard
 * notices when that happened and drops the next visit into "safe mode".
 *
 * What a tier controls lives in PROFILES; glass.css reads `html[data-fx]` and
 * `html[data-phone]` for the CSS side (flat vs blurred glass, decorative animations).
 */

export type FxTier = 'low' | 'medium' | 'high' | 'ultra';
export type FxChoice = 'auto' | FxTier;

export type FxProfile = {
  /** Ray-marched black hole on: false falls back to the flat CSS hole. */
  hole: boolean;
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
  /**
   * SVG refraction: the header always has it; High and Ultra give it to every glass surface.
   * 'small' is the first step down (everything except the big cards and panels): the frame
   * monitor takes it when the big refracting surfaces turn out to be too heavy for the GPU.
   */
  refraction: 'header' | 'small' | 'all';
  /** Planets, galaxy and pulsar: flat CSS sprites, or physically shaded WebGL bodies. */
  bodies: 'css' | 'gl';
  /** WebGL body detail: 1 = shaded, 2 = adds shadows, rays and fine surface detail. */
  bodyDetail: 1 | 2;
  bodyDpr: number;
  bodyFps: number;
  /** The hole bends the starfield around it (gravitational lensing). */
  lensStars: boolean;
  /** Scrolling spaghettifies stars into the hole. */
  swallowStars: boolean;
  /** ...and the gas clouds. */
  swallowNebula: boolean;
  /**
   * The hero blocks are torn into this many tidal strips as the hole eats them
   * (the more strips, the smoother the stretch). 0 leaves the hero alone.
   */
  heroBands: number;
};

export const FX_TIERS: FxTier[] = ['low', 'medium', 'high', 'ultra'];

export const PROFILES: Record<FxTier, FxProfile> = {
  low: {
    hole: true,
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
    swallowStars: false,
    swallowNebula: false,
    heroBands: 3,
  },
  medium: {
    hole: true,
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
    swallowStars: true,
    swallowNebula: false,
    heroBands: 8,
  },
  high: {
    hole: true,
    holePixels: 1.7,
    holeFps: 40,
    holeSteps: 180,
    holeDetail: 1,
    starFps: 24,
    starDensity: 1,
    meteors: true,
    refraction: 'all',
    bodies: 'gl',
    bodyDetail: 1,
    bodyDpr: 1,
    bodyFps: 30,
    lensStars: true,
    swallowStars: true,
    swallowNebula: true,
    heroBands: 14,
  },
  ultra: {
    hole: true,
    holePixels: 2.2,
    holeFps: 60,
    holeSteps: 200,
    holeDetail: 1,
    starFps: 30,
    starDensity: 1,
    meteors: true,
    refraction: 'all',
    bodies: 'gl',
    bodyDetail: 2,
    bodyDpr: 1.5,
    bodyFps: 60,
    lensStars: true,
    swallowStars: true,
    swallowNebula: true,
    heroBands: 22,
  },
};

/**
 * The hard phone cap. Whatever tier is chosen, a phone gets a tiny, cropped,
 * low-rate hole, a still sky, flat CSS planets and few strips. Nothing here may
 * grow with the tier by more than a small step.
 */
const phoneProfile = (base: FxProfile, tier: FxTier): FxProfile => {
  const low = tier === 'low';
  const medium = tier === 'medium';
  return {
    ...base,
    holePixels: low ? 0.11 : medium ? 0.16 : 0.22,
    holeFps: low ? 20 : 24,
    // The rays that draw the arc over the top of the shadow loop round the hole for a long way
    // before they meet the disk. With too few steps they run out of road (and are drawn as
    // nothing), so the disk reads as two cut wings. The picture is a tiny crop, so steps are cheap.
    holeSteps: low ? 100 : 132,
    holeDetail: 0,
    starFps: 0,
    starDensity: low ? 0.3 : 0.45,
    meteors: false,
    refraction: 'header',
    bodies: 'css',
    bodyDetail: 1,
    bodyDpr: 1,
    bodyFps: 24,
    lensStars: !low,
    swallowStars: !low,
    swallowNebula: false,
    heroBands: low ? 3 : medium ? 5 : 7,
  };
};

/** What a phone gets after it has crashed (or crawled at the bottom tier): almost nothing animated. */
const safeProfile = (base: FxProfile): FxProfile => ({
  ...base,
  hole: false,
  holePixels: 0.05,
  holeFps: 12,
  holeSteps: 40,
  holeDetail: 0,
  starFps: 0,
  starDensity: 0.25,
  meteors: false,
  refraction: 'header',
  bodies: 'css',
  bodyDpr: 1,
  bodyFps: 12,
  lensStars: false,
  swallowStars: false,
  swallowNebula: false,
  heroBands: 1,
});

type NavigatorWithHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
};

const CHOICE_KEY = 'shx-fx';
const AUTO_KEY = 'shx-fx-auto';
const BOOT_KEY = 'shx-boot';
const CRASH_KEY = 'shx-crashes';
const GLASS_KEY = 'shx-fx-glass';

const isTier = (value: unknown): value is FxTier => FX_TIERS.includes(value as FxTier);
const isChoice = (value: unknown): value is FxChoice => value === 'auto' || isTier(value);

/** A touch phone (or small tablet): the class of device that reloads the page when it runs out of memory. */
const detectPhone = () => {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.screen.width, window.screen.height) <= 900;
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  // iPadOS reports a desktop Mac UA: it is still touch + a handheld GPU.
  const ipad = /Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  return (touch && small) || mobileUa || ipad;
};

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

const removeStorage = (storage: Storage, key: string) => {
  try {
    storage.removeItem(key);
  } catch {
    /* ignore */
  }
};

type FxState = {
  choice: FxChoice;
  tier: FxTier;
  /** What Auto detected / settled on; shown next to "Auto" in the picker. */
  autoTier: FxTier;
  /** A phone-class device: hard budgets on top of the tier. */
  phone: boolean;
  /** The last visit crashed, or even Low crawled: the hole and the heavy effects stay off. */
  safe: boolean;
};

const state: FxState = { choice: 'auto', tier: 'high', autoTier: 'high', phone: false, safe: false };
let snapshot: FxState = { ...state };
let profile: FxProfile = PROFILES.high;
const listeners = new Set<() => void>();
let started = false;

/** Dev only (localhost): tweak single budgets from the console while profiling, see `__fx` in cosmosState. */
let override: Partial<FxProfile> = {};

export const overrideProfile = (patch: Partial<FxProfile>) => {
  override = { ...override, ...patch };
  apply();
};

/**
 * How far the frame monitor has already taken the refracting glass down this visit:
 * 0 = as the tier says, 1 = no refraction on big surfaces, 2 = header only.
 */
let glassCap: 0 | 1 | 2 = 0;

const capGlass = (refraction: FxProfile['refraction']): FxProfile['refraction'] => {
  if (glassCap === 2 || refraction === 'header') return 'header';
  return glassCap === 1 ? 'small' : refraction;
};

const buildProfile = (): FxProfile => {
  const base = PROFILES[state.tier];
  const capped = state.phone ? phoneProfile(base, state.tier) : base;
  const built = state.safe ? safeProfile(capped) : capped;
  return { ...built, refraction: capGlass(built.refraction), ...override };
};

const apply = () => {
  const root = document.documentElement;
  root.dataset.fx = state.tier;
  if (state.phone) root.dataset.phone = '1';
  else delete root.dataset.phone;
  if (state.safe) root.dataset.fxSafe = '1';
  else delete root.dataset.fxSafe;
  // Older rules (global.css) key their calmer motion off this class.
  root.classList.toggle('performance-lite', state.tier === 'low' || state.tier === 'medium' || state.phone);
  profile = buildProfile();
  snapshot = { ...state };
  listeners.forEach((listener) => listener());
};

/**
 * Crash guard. A mobile browser that runs out of memory or GPU time kills the
 * page without any event, so "the page was alive and visible, and never said
 * goodbye" is the signature of a crash. We mark the page as running while it is
 * visible and clear the mark when it is hidden or unloaded; finding the mark
 * still set on the next load means the last visit died. Surviving 90 seconds
 * clears the record, so one bad moment does not punish the device forever.
 */
const armCrashGuard = (): boolean => {
  const now = Date.now();
  const marked = Number(readStorage(window.localStorage, BOOT_KEY) ?? 0);
  const crashes = Number(readStorage(window.localStorage, CRASH_KEY) ?? 0);
  const crashed = marked > 0 && now - marked < 30 * 60 * 1000;
  const total = crashed ? crashes + 1 : crashes;
  if (crashed) writeStorage(window.localStorage, CRASH_KEY, String(total));

  const mark = () => writeStorage(window.localStorage, BOOT_KEY, String(Date.now()));
  const clear = () => removeStorage(window.localStorage, BOOT_KEY);
  mark();
  window.addEventListener('pagehide', clear);
  document.addEventListener('visibilitychange', () => (document.hidden ? clear() : mark()));
  window.setTimeout(() => removeStorage(window.localStorage, CRASH_KEY), 90_000);

  return total > 0;
};

export const initEffects = () => {
  if (started || typeof window === 'undefined') return;
  started = true;

  const params = new URLSearchParams(window.location.search);
  const forced = params.get('quality');
  const stored = readStorage(window.localStorage, CHOICE_KEY);

  state.phone = params.get('phone') === '1' || detectPhone();
  if (params.get('safe') === '1') state.safe = true;
  else if (state.phone && params.get('safe') !== '0') state.safe = armCrashGuard();

  const detected = detectTier();
  const remembered = readStorage(window.sessionStorage, AUTO_KEY);
  // A tier the monitor already demoted to this session sticks across reloads.
  state.autoTier = isTier(remembered) && FX_TIERS.indexOf(remembered) < FX_TIERS.indexOf(detected) ? remembered : detected;
  // So does a glass step the monitor already took: a reload must not replay the stutter that caused it.
  const glass = Number(readStorage(window.sessionStorage, GLASS_KEY) ?? 0);
  glassCap = glass >= 2 ? 2 : glass >= 1 ? 1 : 0;

  if (isChoice(forced)) {
    state.choice = forced;
  } else if (isChoice(stored)) {
    state.choice = stored;
  }
  state.tier = state.choice === 'auto' ? state.autoTier : state.choice;
  // After a crash, never trust a pinned high tier.
  if (state.safe) state.tier = 'low';
  // Shader compile and first paint make the opening frames slow: don't judge them.
  resetMonitor(4500);
  apply();
};

export const getFx = (): FxState => snapshot;
export const getProfile = (): FxProfile => profile;
export const isPhone = () => snapshot.phone;
export const isSafeMode = () => snapshot.safe;

export const subscribeFx = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const setFxChoice = (choice: FxChoice) => {
  state.choice = choice;
  state.tier = choice === 'auto' ? state.autoTier : choice;
  // Picking a tier by hand is an explicit "I know my device": lift a crash-induced safe mode.
  if (state.safe && !(state.phone && state.tier === 'low')) {
    state.safe = false;
    removeStorage(window.localStorage, CRASH_KEY);
  }
  writeStorage(window.localStorage, CHOICE_KEY, choice);
  // Choosing again is "try it once more": give the glass its full budget back and let the monitor re-judge.
  glassCap = 0;
  removeStorage(window.sessionStorage, GLASS_KEY);
  resetMonitor();
  apply();
};

/** The page cannot hold the frame rate even at the bottom: turn the heavy effects off for good (this visit). */
export const enterSafeMode = () => {
  if (state.safe) return;
  state.safe = true;
  state.tier = 'low';
  apply();
};

/* ---- Frame-time monitor ---------------------------------------------------- */

/** Median frame time (ms) past which the glass steps down / Auto drops a whole tier. */
const GLASS_SLOW = 30;
const TIER_SLOW = 38;
const WINDOW = 48;
const MIN_FRAMES = 32;
const CHECK_EVERY = 16;
const frames: number[] = [];
let sinceCheck = 0;
let quietUntil = 0;

const resetMonitor = (cooldownMs = 3500) => {
  frames.length = 0;
  sinceCheck = 0;
  quietUntil = performance.now() + cooldownMs;
};

/** Something else (the hole's resolution governor) just changed the cost of a frame: judge afresh. */
export const fxAdjusted = () => resetMonitor(2200);

/**
 * Called once per animation frame by the cosmos ticker. If the median frame takes longer than
 * 30ms (glass) / 38ms (whole tier) the page is struggling on this device. A steady 33ms is only
 * a 30Hz display / low-power cap, which is no reason to degrade a whole tier. It never climbs
 * back on its own, so it can't flap. The ladder, cheapest sacrifice first:
 *
 *   1. refraction off on the big cards and panels (the SVG backdrop filter is by far the most
 *      expensive glass there is, and its cost explodes once two large surfaces are on screen),
 *   2. refraction on the header only,
 *   3. Auto drops one whole tier (a pinned tier is never taken away from the visitor).
 *
 * The first two steps are watched on every desktop tier, pinned or not, and only while the hole
 * is out of the picture: while it is on screen it is the hole that costs, and the hole has its
 * own resolution governor. Phones are watched on every tier, and when even Low crawls (median
 * over 50ms) the heavy effects go off entirely rather than risk a reload.
 */
export const fxFrame = (delta: number, now: number, holeVisible = false) => {
  if (state.safe) return;
  const auto = state.choice === 'auto' || state.phone;
  const glassHeavy = profile.refraction !== 'header';
  if (!auto && !glassHeavy) return;
  if (state.tier === 'low' && !state.phone) return;
  if (now < quietUntil) return;
  // A frame this long is a tab switch or a debugger pause, not slowness.
  if (delta > 400) return;

  if (holeVisible && !auto) {
    // A pinned tier is only judged on its glass, and the hole's frames say nothing about that.
    frames.length = 0;
    sinceCheck = 0;
    return;
  }

  frames.push(delta);
  if (frames.length > WINDOW) frames.shift();
  sinceCheck += 1;
  if (frames.length < MIN_FRAMES || sinceCheck < CHECK_EVERY) return;
  sinceCheck = 0;

  const sorted = [...frames].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];

  if (state.tier === 'low') {
    if (state.phone && median > 50) enterSafeMode();
    return;
  }
  // Glass is judged more strictly than a whole tier: giving up the big cards' refraction costs a
  // little polish, and a page that scrolls at 30fps already feels heavy.
  if (glassHeavy && !holeVisible && median > GLASS_SLOW) {
    glassCap = profile.refraction === 'all' ? 1 : 2;
    writeStorage(window.sessionStorage, GLASS_KEY, String(glassCap));
    resetMonitor(3000);
    apply();
    return;
  }
  if (median <= TIER_SLOW || !auto) return;

  const next = FX_TIERS[Math.max(0, FX_TIERS.indexOf(state.tier) - 1)];
  state.autoTier = next;
  state.tier = next;
  writeStorage(window.sessionStorage, AUTO_KEY, next);
  resetMonitor(5000);
  apply();
};

/** Components that only need a yes/no at render time. */
export const isPerformanceLite = () =>
  snapshot.tier === 'low' || snapshot.tier === 'medium' || snapshot.phone;
