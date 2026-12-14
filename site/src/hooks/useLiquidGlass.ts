import { useEffect } from 'react';
import type { RefObject } from 'react';
import { cosmos } from '../components/cosmos/cosmosState';
import { isPhone } from '../utils/effects';

export type LiquidGlassOptions = {
  /** Corner radius in px, or 'full' for a pill / circle. */
  radius: number | 'full';
  /** Width of the refracting rim in px. */
  bezel: number;
  /** Peak displacement in px (the rim bends the backdrop by up to half of it). */
  strength: number;
};

const SVG_NS = 'http://www.w3.org/2000/svg';
let counter = 0;
let defs: SVGDefsElement | null = null;

/**
 * SVG-filter refraction inside `backdrop-filter` is only reliable on Chromium;
 * everywhere else the CSS glass (blur + saturation + rim light) stands alone.
 */
export const supportsRefraction = () => {
  if (typeof navigator === 'undefined') return false;
  // Phones never run it: an SVG displacement filter over a moving backdrop is a per-frame GPU pass
  // for every glass surface, and the page is already doing the black hole.
  if (isPhone()) return false;
  const ua = navigator.userAgent;
  return /Chrome\//.test(ua) && !/CriOS|EdgiOS|FxiOS/.test(ua);
};

/** One hidden <svg> holds every filter, so dozens of glass surfaces stay cheap. */
const getDefs = () => {
  if (defs?.isConnected) return defs;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
  defs = document.createElementNS(SVG_NS, 'defs');
  svg.append(defs);
  document.body.append(svg);
  return defs;
};

const mapCache = new Map<string, string>();

/**
 * Displacement map for a rounded rectangle: neutral grey in the middle, and
 * near the rim a vector pointing inwards whose length falls off cubically. This
 * is the same map the CYBER DONATE storefront header uses.
 */
const buildMap = (width: number, height: number, radiusOption: number | 'full', bezel: number) => {
  const key = `${width}x${height}:${radiusOption}:${bezel}`;
  const cached = mapCache.get(key);
  if (cached) return cached;

  // Big panels get a half-resolution map: it is only a smooth gradient, and
  // feImage stretches it back over the element.
  const scale = width * height > 60000 ? 0.5 : 1;
  const w = Math.max(2, Math.round(width * scale));
  const h = Math.max(2, Math.round(height * scale));
  const rim = bezel * scale;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const radius =
    radiusOption === 'full' ? Math.min(w, h) / 2 : Math.min(radiusOption * scale, w / 2, h / 2);
  const image = ctx.createImageData(w, h);
  const data = image.data;
  const halfW = w / 2;
  const halfH = h / 2;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const px = x + 0.5 - halfW;
      const py = y + 0.5 - halfH;
      const qx = Math.abs(px) - (halfW - radius);
      const qy = Math.abs(py) - (halfH - radius);
      const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const inside = Math.min(Math.max(qx, qy), 0);
      const depth = -(outside + inside - radius); // distance from the rim, > 0 inside

      let r = 128;
      let g = 128;
      if (depth >= 0 && depth < rim) {
        const t = 1 - depth / rim;
        const magnitude = t * t * t;
        let nx: number;
        let ny: number;
        if (qx > 0 && qy > 0) {
          nx = (Math.sign(px) * qx) / (outside || 1);
          ny = (Math.sign(py) * qy) / (outside || 1);
        } else if (qx > qy) {
          nx = Math.sign(px);
          ny = 0;
        } else {
          nx = 0;
          ny = Math.sign(py);
        }
        r = 128 - nx * magnitude * 127;
        g = 128 - ny * magnitude * 127;
      }

      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);
  const url = canvas.toDataURL();
  mapCache.set(key, url);
  return url;
};

/**
 * Turns an element's backdrop into refracting "liquid glass": the rim bends the
 * content behind it like a thick lens. glass.css reads `--glass-filter` on the
 * element's ::before (the glass body) while `.is-refracting` is set.
 *
 * `options` may be a function so the shape can follow the element when it
 * resizes (radius and bezel are re-read on every size change).
 */
export const attachLiquidGlass = (
  element: HTMLElement,
  options: LiquidGlassOptions | ((width: number, height: number) => LiquidGlassOptions),
) => {
  if (!supportsRefraction() || cosmos.mode === 'lite') return () => undefined;

  counter += 1;
  const id = `liquid-glass-${counter}`;
  const filter = document.createElementNS(SVG_NS, 'filter');
  filter.setAttribute('id', id);
  filter.setAttribute('filterUnits', 'userSpaceOnUse');
  filter.setAttribute('primitiveUnits', 'userSpaceOnUse');
  filter.setAttribute('color-interpolation-filters', 'sRGB');
  const image = document.createElementNS(SVG_NS, 'feImage');
  image.setAttribute('result', 'map');
  image.setAttribute('preserveAspectRatio', 'none');
  const displacement = document.createElementNS(SVG_NS, 'feDisplacementMap');
  displacement.setAttribute('in', 'SourceGraphic');
  displacement.setAttribute('in2', 'map');
  displacement.setAttribute('xChannelSelector', 'R');
  displacement.setAttribute('yChannelSelector', 'G');
  filter.append(image, displacement);
  getDefs().append(filter);

  const value = `url(#${id})`;
  let lastKey = '';

  const update = () => {
    const width = Math.round(element.offsetWidth);
    const height = Math.round(element.offsetHeight);
    if (!width || !height) return;

    const { radius, bezel, strength } =
      typeof options === 'function' ? options(width, height) : options;
    const key = `${width}x${height}:${radius}:${bezel}:${strength}`;
    if (key === lastKey) return;
    lastKey = key;

    for (const node of [filter, image]) {
      node.setAttribute('x', '0');
      node.setAttribute('y', '0');
      node.setAttribute('width', String(width));
      node.setAttribute('height', String(height));
    }
    displacement.setAttribute('scale', String(strength));
    image.setAttribute('href', buildMap(width, height, radius, bezel));
    element.style.setProperty('--glass-filter', value);
    element.classList.add('is-refracting');
  };

  update();
  const observer = new ResizeObserver(update);
  observer.observe(element);

  return () => {
    observer.disconnect();
    element.style.removeProperty('--glass-filter');
    element.classList.remove('is-refracting');
    filter.remove();
  };
};

export const useLiquidGlass = (
  ref: RefObject<HTMLElement | null>,
  { radius, bezel, strength }: LiquidGlassOptions,
  enabled = true,
) => {
  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;
    return attachLiquidGlass(element, { radius, bezel, strength });
  }, [ref, enabled, radius, bezel, strength]);
};
