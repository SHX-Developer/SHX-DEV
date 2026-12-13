import { cosmos } from './cosmosState';

export type PlanetKind = 'ringed' | 'moon' | 'ice' | 'galaxy' | 'pulsar';

export type PlanetConfig = {
  kind: PlanetKind;
  /** Fraction of the page scroll at which the body is vertically centred. */
  at: number;
  /** 1 = moves with the page, lower = further away. */
  depth: number;
  /** Horizontal centre as a fraction of the viewport width. */
  x: number;
  size: number;
};

export const PLANETS: PlanetConfig[] = [
  { kind: 'ringed', at: 0.17, depth: 0.42, x: 0.9, size: 420 },
  { kind: 'moon', at: 0.29, depth: 0.58, x: 0.07, size: 150 },
  { kind: 'ice', at: 0.5, depth: 0.4, x: 0.92, size: 320 },
  { kind: 'galaxy', at: 0.73, depth: 0.36, x: 0.08, size: 520 },
  { kind: 'pulsar', at: 0.94, depth: 0.46, x: 0.86, size: 420 },
];

export type Placement = {
  /** Top-left of the body's square, in viewport px. */
  x: number;
  y: number;
  size: number;
  visible: boolean;
};

/** Where a body sits in the viewport right now (shared by the CSS sprites and the WebGL bodies). */
export const placeBody = (planet: PlanetConfig, out: Placement) => {
  const { scrollY, vw, vh, maxScroll } = cosmos;
  const narrow = vw < 760;
  const size = planet.size * (narrow ? 0.62 : 1) * cosmos.bodyScale;
  out.size = size;
  out.x =
    (narrow ? (planet.x > 0.5 ? 1.02 : -0.02) : planet.x) * vw -
    size / 2 +
    (cosmos.px - 0.5) * -18 * planet.depth;
  out.y = vh * 0.5 + (planet.at * maxScroll - scrollY) * planet.depth - size / 2;
  // Rings, beams and glows reach well past the square: keep drawing a little beyond the edges.
  const reach = size * 0.45;
  out.visible = out.y < vh + reach && out.y + size > -reach;
  return out;
};
