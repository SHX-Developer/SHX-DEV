import { createWarp, ease, quadMatrix, warpAt } from './holeWarp';
import type { WarpField, WarpOut } from './holeWarp';

/**
 * The hero blocks as the hole eats them.
 *
 * Each block (the pill, headline, copy, buttons, links and the stats bar) is cut into
 * narrow strips across the direction of the pull. Every strip is a live copy of the block
 * clipped to its slice, and each frame its four corners are run through the tidal infall
 * field (holeWarp.ts) and the strip is projected onto the resulting quadrilateral with a
 * CSS matrix3d. Neighbouring strips share corners, so together they form a smooth mesh
 * warp of the real page: the near end of a block is drawn out into a long thin noodle,
 * the far end follows, everything bends round the hole in a spiral, and what reaches the
 * horizon is red-dimmed to nothing.
 *
 * Copies exist only while the page is scrolled and are removed again at the top, so the
 * real elements stay the single source of truth (they are merely hidden while torn).
 */

const BLEED = 48;
/** Below this average thickness (px) a wound-up strip is gone; above THIN_FULL it is fully there. */
const THIN_MIN = 2;
const THIN_FULL = 11;
/** Neighbouring strips overlap by twice this (px): a hair, so no gap can open where they meet. */
const OVERLAP = 0.25;
const SELECTOR = '.hero-copy > *, .hero-stats';

type Ghost = {
  axisX: boolean;
  count: number;
  /** Positions of the strip boundaries along the axis, local px (count + 1 entries). */
  edges: number[];
  strips: HTMLElement[];
  root: HTMLElement;
};

type Victim = {
  el: HTMLElement;
  /** Border box at rest, in document space. */
  left: number;
  top: number;
  width: number;
  height: number;
  ghost: Ghost | null;
};

const out: WarpOut = { x: 0, y: 0, r: 0, u: 0 };

export const createHeroTear = () => {
  let layer: HTMLDivElement | null = null;
  let victims: Victim[] = [];
  let builtLang = '';
  let builtBands = 0;
  let hero: HTMLElement | null = null;
  /** Lowest edge of the blocks at rest, in document space. */
  let restBottom = 0;
  let layerHidden = false;
  const field: WarpField = createWarp();

  const getLayer = () => {
    if (layer?.isConnected) return layer;
    layer = document.createElement('div');
    layer.className = 'swallow-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.setAttribute('inert', '');
    (document.querySelector('main') ?? document.body).append(layer);
    return layer;
  };

  /** Where each victim rests (free of any transform), and how far the farthest reaches from the hole. */
  const measure = (restX: number, restY: number, vw: number, vh: number) => {
    const found = Array.from(document.querySelectorAll<HTMLElement>(SELECTOR)).filter(
      (el) => !el.closest('.swallow-layer'),
    );
    let reach = 0;
    restBottom = 0;
    victims = found.map((el) => {
      const known = victims.find((victim) => victim.el === el);
      const rect = el.getBoundingClientRect();
      const left = rect.left;
      const top = rect.top + window.scrollY;
      restBottom = Math.max(restBottom, top + rect.height);
      for (const [cx, cy] of [
        [left, top],
        [left + rect.width, top],
        [left, top + rect.height],
        [left + rect.width, top + rect.height],
      ]) {
        reach = Math.max(reach, Math.hypot(cx - restX, cy - restY));
      }
      return { el, left, top, width: rect.width, height: rect.height, ghost: known?.ghost ?? null };
    });
    // The shell at this distance is the last to arrive: just past the farthest corner.
    field.ur = Math.max(reach * 1.06, Math.max(vw, vh) * 0.5);
  };

  const destroyGhost = (victim: Victim) => {
    if (victim.ghost) {
      victim.ghost.root.remove();
      victim.ghost = null;
    }
    victim.el.style.visibility = '';
  };

  const release = () => {
    victims.forEach(destroyGhost);
    builtBands = 0;
    layerHidden = false;
    if (layer) layer.style.display = '';
    if (!hero?.isConnected) hero = document.querySelector<HTMLElement>('.hero');
    hero?.style.removeProperty('--hero-veil');
  };

  const build = (victim: Victim, bands: number, hx: number, hy: number, scrollY: number) => {
    const { el, left, top, width, height } = victim;
    if (width < 2 || height < 2) return;

    // Strips run across the pull: vertical strips when the hole is mostly to the side,
    // horizontal strips when it is mostly above or below.
    const dx = hx - (left + width / 2);
    const dy = hy - (top - scrollY + height / 2);
    // A wide block is always cut into columns and a tall one into rows: the cut never has to flip while
    // the hole drifts across the screen. Only a squarish block follows the direction of the pull.
    const axisX = width >= height * 1.6 ? true : height >= width * 1.6 ? false : Math.abs(dx) * 0.6 >= Math.abs(dy);
    const length = axisX ? width : height;
    const count = Math.max(1, Math.min(bands, Math.ceil(length / 22)));
    // Cuts land on whole pixels: where a block is still nearly at rest, two neighbours then meet
    // exactly on a pixel boundary instead of both half-covering the same pixel (a faint dark seam).
    const edges = Array.from({ length: count + 1 }, (_, i) =>
      i === count ? length : Math.round((length * i) / count),
    );

    // The copies sit under the same ancestors as the original (as empty, box-less shells) so every
    // descendant selector in the stylesheet still matches them.
    const chain: HTMLElement[] = [];
    for (let node = el.parentElement; node && node.tagName !== 'MAIN'; node = node.parentElement) {
      const shell = node.cloneNode(false) as HTMLElement;
      shell.removeAttribute('style');
      shell.removeAttribute('id');
      shell.classList.add('swallow-anc');
      chain.unshift(shell);
    }
    const root = chain[0] ?? document.createElement('div');
    let parent: HTMLElement = root;
    for (let i = 1; i < chain.length; i += 1) {
      parent.append(chain[i]);
      parent = chain[i];
    }

    const strips: HTMLElement[] = [];
    for (let i = 0; i < count; i += 1) {
      const copy = el.cloneNode(true) as HTMLElement;
      copy.removeAttribute('id');
      copy.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
      // Copies are flat: no SVG refraction filters (they would each get their own filter pass).
      [copy, ...Array.from(copy.querySelectorAll<HTMLElement>('.is-refracting'))].forEach((node) => {
        node.classList.remove('is-refracting');
        node.style.removeProperty('--glass-filter');
      });
      copy.classList.add('swallow-clone');
      const style = copy.style;
      style.position = 'absolute';
      // The copy keeps its full size, but sits shifted so this strip's slice is at the wrapper's origin.
      style.left = axisX ? `${-edges[i]}px` : '0';
      style.top = axisX ? '0' : `${-edges[i]}px`;
      style.width = `${width}px`;
      style.height = `${height}px`;
      style.boxSizing = 'border-box';
      // The layer is 0px wide, so any percentage limit inherited from the page's rules
      // (the stats bar has max-width: 100%) would squash the copy: size is explicit.
      style.maxWidth = 'none';
      style.maxHeight = 'none';
      style.minWidth = '0';
      style.minHeight = '0';
      style.flex = 'none';
      style.margin = '0';
      style.transformOrigin = '0 0';
      style.translate = 'none';
      style.scale = 'none';
      style.rotate = 'none';
      style.visibility = 'visible';
      style.pointerEvents = 'none';

      const start = i === 0 ? -BLEED : edges[i] - OVERLAP;
      const end = i === count - 1 ? -BLEED : length - edges[i + 1] - OVERLAP;
      style.clipPath = axisX
        ? `inset(${-BLEED}px ${end}px ${-BLEED}px ${start}px)`
        : `inset(${start}px ${-BLEED}px ${end}px ${-BLEED}px)`;

      // Each strip is its own small, strip-sized box: the matrix is computed from the strip's own
      // corner (small numbers, w always > 0) and its layer is the size of the slice, not of the block.
      const strip = document.createElement('div');
      strip.className = 'swallow-strip';
      const ss = strip.style;
      ss.position = 'absolute';
      ss.left = '0';
      ss.top = '0';
      ss.width = axisX ? `${edges[i + 1] - edges[i]}px` : `${width}px`;
      ss.height = axisX ? `${height}px` : `${edges[i + 1] - edges[i]}px`;
      ss.transformOrigin = '0 0';
      ss.opacity = '0';
      ss.pointerEvents = 'none';
      ss.willChange = 'transform, opacity';
      strip.append(copy);
      parent.append(strip);
      strips.push(strip);
    }

    getLayer().append(root);
    el.style.visibility = 'hidden';
    victim.ghost = { axisX, count, edges, strips, root };
  };

  const quad = new Float64Array(8);

  /** Blend a bent quad towards its best-fit parallelogram, the more so the closer it is to folding. */
  const straighten = (q: Float64Array) => {
    const abx = q[2] - q[0];
    const aby = q[3] - q[1];
    const bcx = q[4] - q[2];
    const bcy = q[5] - q[3];
    const cdx = q[6] - q[4];
    const cdy = q[7] - q[5];
    const dax = q[0] - q[6];
    const day = q[1] - q[7];
    const c1 = abx * bcy - aby * bcx;
    const c2 = bcx * cdy - bcy * cdx;
    const c3 = cdx * day - cdy * dax;
    const c4 = dax * aby - day * abx;
    const peak = Math.max(Math.abs(c1), Math.abs(c2), Math.abs(c3), Math.abs(c4));
    if (peak < 1e-6) return;
    const sign = c1 + c2 + c3 + c4 >= 0 ? 1 : -1;
    const margin = Math.min(c1 * sign, c2 * sign, c3 * sign, c4 * sign) / peak;
    const w = 1 - ease(0, 0.3, margin);
    if (w <= 0.001) return;

    // Best-fit parallelogram: mean width vector, mean height vector, mean centre.
    const ux = (abx - cdx) / 2;
    const uy = (aby - cdy) / 2;
    const vx = (q[6] - q[0] + (q[4] - q[2])) / 2;
    const vy = (q[7] - q[1] + (q[5] - q[3])) / 2;
    const mx = (q[0] + q[2] + q[4] + q[6]) / 4;
    const my = (q[1] + q[3] + q[5] + q[7]) / 4;
    const px0 = mx - (ux + vx) / 2;
    const py0 = my - (uy + vy) / 2;
    const px1 = mx + (ux - vx) / 2;
    const py1 = my + (uy - vy) / 2;
    const px2 = mx + (ux + vx) / 2;
    const py2 = my + (uy + vy) / 2;
    const px3 = mx + (vx - ux) / 2;
    const py3 = my + (vy - uy) / 2;
    q[0] += (px0 - q[0]) * w;
    q[1] += (py0 - q[1]) * w;
    q[2] += (px1 - q[2]) * w;
    q[3] += (py1 - q[3]) * w;
    q[4] += (px2 - q[4]) * w;
    q[5] += (py2 - q[5]) * w;
    q[6] += (px3 - q[6]) * w;
    q[7] += (py3 - q[7]) * w;
  };

  /**
   * @param t        infall clock 0..1
   * @param hx,hy    the hole's centre now
   * @param rh       apparent radius of the shadow
   */
  const update = (opts: {
    t: number;
    hx: number;
    hy: number;
    rh: number;
    scrollY: number;
    bands: number;
    swirl: number;
    restX: number;
    restY: number;
    vw: number;
    vh: number;
    remeasure: boolean;
  }) => {
    const { t, hx, hy, rh, scrollY, bands, swirl } = opts;

    if (opts.remeasure || !victims.length) measure(opts.restX, opts.restY, opts.vw, opts.vh);

    if (t < 0.0015 || bands < 1) {
      if (builtBands) release();
      return;
    }

    field.hx = hx;
    field.hy = hy;
    field.t = t;
    field.swirl = swirl;

    const lang = document.documentElement.lang;
    if (builtBands && (builtBands !== bands || builtLang !== lang)) release();
    if (!builtBands) {
      builtBands = bands;
      builtLang = lang;
      victims.forEach((victim) => build(victim, bands, hx, hy, scrollY));
    }

    // The dark veil behind the headline goes with it.
    if (!hero?.isConnected) hero = document.querySelector<HTMLElement>('.hero');
    hero?.style.setProperty('--hero-veil', (1 - ease(0.05, 0.7, t)).toFixed(3));

    // Once the whole hero has fallen in and the page is well past it, nothing of the tear can be on
    // screen. Take the copies out of rendering altogether: each strip is its own compositor layer,
    // and dozens of them idling for the rest of the page are memory for nothing. Scrolling back up
    // shows the layer again before the next strip positions are written, so nothing pops.
    const gone = t >= 0.999 && scrollY > restBottom + opts.vh * 0.25;
    if (gone !== layerHidden && layer) {
      layerHidden = gone;
      layer.style.display = gone ? 'none' : '';
    }
    if (gone) return;

    for (const victim of victims) {
      const ghost = victim.ghost;
      if (!ghost) continue;
      const { left, top, width, height, } = victim;
      const baseY = top - scrollY;
      const { axisX, count, edges, strips } = ghost;

      // Grid of displaced points along the axis, on both sides of the block.
      const px = new Float64Array((count + 1) * 2);
      const py = new Float64Array((count + 1) * 2);
      const pr = new Float64Array((count + 1) * 2);
      const pu = new Float64Array((count + 1) * 2);
      for (let i = 0; i <= count; i += 1) {
        const s = edges[i];
        for (let side = 0; side < 2; side += 1) {
          const lx = axisX ? s : side * width;
          const ly = axisX ? side * height : s;
          warpAt(field, left + lx, baseY + ly, out);
          const k = i * 2 + side;
          px[k] = out.x;
          py[k] = out.y;
          pr[k] = out.r;
          pu[k] = out.u;
        }
      }

      for (let i = 0; i < count; i += 1) {
        const a = i * 2;
        const b = (i + 1) * 2;
        // Corners: top-left, top-right, bottom-right, bottom-left of the strip (local space).
        if (axisX) {
          quad[0] = px[a];
          quad[1] = py[a];
          quad[2] = px[b];
          quad[3] = py[b];
          quad[4] = px[b + 1];
          quad[5] = py[b + 1];
          quad[6] = px[a + 1];
          quad[7] = py[a + 1];
        } else {
          quad[0] = px[a];
          quad[1] = py[a];
          quad[2] = px[a + 1];
          quad[3] = py[a + 1];
          quad[4] = px[b + 1];
          quad[5] = py[b + 1];
          quad[6] = px[b];
          quad[7] = py[b];
        }

        const el = strips[i];

        // A strand that winds round the hole bends, and four corners cannot describe a bend: the quad
        // folds over itself. Rather than lose such a strand, it relaxes towards the straight
        // parallelogram that best fits its corners, smoothly, as it nears the point of folding.
        straighten(quad);

        // How thick the strip still is once wound up. A strand squeezed into a few pixels is a flickering
        // hairline (the browser can only point-sample it) and it can no longer be drawn as one projected
        // rectangle, so it fades out smoothly well before it gets there instead of popping.
        const area =
          Math.abs(
            quad[0] * quad[3] - quad[2] * quad[1] +
              (quad[2] * quad[5] - quad[4] * quad[3]) +
              (quad[4] * quad[7] - quad[6] * quad[5]) +
              (quad[6] * quad[1] - quad[0] * quad[7]),
          ) / 2;
        const longest = Math.max(
          Math.hypot(quad[2] - quad[0], quad[3] - quad[1]),
          Math.hypot(quad[4] - quad[2], quad[5] - quad[3]),
          Math.hypot(quad[6] - quad[4], quad[7] - quad[5]),
          Math.hypot(quad[0] - quad[6], quad[1] - quad[7]),
        );
        const thick = longest > 0.001 ? area / longest : 0;
        const slender = ease(THIN_MIN, THIN_FULL, thick);

        const matrix =
          slender > 0.004
            ? axisX
              ? quadMatrix(0, 0, edges[i + 1] - edges[i], height, quad)
              : quadMatrix(0, 0, width, edges[i + 1] - edges[i], quad)
            : null;
        if (!matrix) {
          el.style.opacity = '0';
          continue;
        }

        // Dim into the horizon: the closer the strip's corners are to the hole, the darker. Only what
        // has actually fallen dims (a block that merely sits near the hole at rest keeps its colour),
        // so the dimming is weighted by how much of its distance the strip has already lost.
        const r = (pr[a] + pr[a + 1] + pr[b] + pr[b + 1]) / 4;
        const u = (pu[a] + pu[a + 1] + pu[b] + pu[b + 1]) / 4;
        const fallen = u > 1 ? ease(0.04, 0.5, 1 - r / u) : 1;
        const visible = 1 - (1 - ease(rh * 0.7, rh * 2.8, r)) * fallen;
        el.style.transform = matrix;
        el.style.opacity = (visible * slender).toFixed(3);
      }
    }
  };

  return { update, release, measure };
};
