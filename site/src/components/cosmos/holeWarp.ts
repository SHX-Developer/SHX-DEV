/**
 * Tidal infall: the displacement field the black hole applies to everything it eats.
 *
 * Think of the page as a cloud of dust at rest around the hole, and let it fall
 * freely. A dust grain starting at distance u reaches the centre after a time
 * proportional to u^1.5 (Kepler), and on the way its radius is the textbook
 * free-fall solution
 *
 *     r(u, t) = ur * ( (u/ur)^1.5 - t )^(2/3)
 *
 * with t the infall clock (0 = nothing has moved, 1 = everything inside ur is gone).
 * Nothing else is needed for spaghettification, it falls out of the maths:
 *
 *   - radial stretch   dr/du = w^0.5 / (w^1.5 - t)^(1/3)    (w = u/ur) -> grows without
 *     bound as a shell approaches the centre: the near end is pulled harder than the far end
 *   - tangential scale r/u                                  -> < 1: neighbours are squeezed
 *     together as they converge on the centre
 *
 * so a block is drawn out into a long, thin noodle that points at the hole. On top of
 * that sits a swirl that grows with how far a point has fallen (angular momentum), so the
 * strands wind into a spiral instead of dropping straight down.
 *
 * Everything is a pure function of (position, clock): scroll back and the sky is returned.
 */

export type WarpField = {
  /** Centre of the hole, viewport px. */
  hx: number;
  hy: number;
  /** Reference distance: the shell at this distance is the last to arrive at t = 1. */
  ur: number;
  /** Infall clock 0..1. */
  t: number;
  /** Total swirl (radians) of a point that has fallen all the way in. */
  swirl: number;
};

export type WarpOut = {
  x: number;
  y: number;
  /** Distance of the displaced point from the hole's centre. */
  r: number;
  /** Where it started: distance from the centre before the fall. */
  u: number;
};

/** Smoothness of the floor below the singularity (in units of the infall clock). */
const FLOOR = 0.004;

export const createWarp = (): WarpField => ({ hx: 0, hy: 0, ur: 1, t: 0, swirl: 1.1 });

/** Displace one point. Allocation-free: pass an output object and reuse it. */
export const warpAt = (field: WarpField, px: number, py: number, out: WarpOut): WarpOut => {
  const dx = px - field.hx;
  const dy = py - field.hy;
  const u = Math.sqrt(dx * dx + dy * dy);
  out.u = u;

  if (field.t <= 0 || u < 0.001) {
    out.x = px;
    out.y = py;
    out.r = u;
    return out;
  }

  const w = u / field.ur;
  const raw = w * Math.sqrt(w) - field.t;
  // Past the singularity (raw <= 0) everything that started here has fallen in. It is not collapsed to
  // one exact point though: a smooth floor keeps it a hair away from the centre, on its own bearing, so
  // a strip that is half swallowed stays a proper (wedge-shaped) quad instead of degenerating to a
  // triangle that cannot be drawn.
  const k = 0.5 * (raw + Math.sqrt(raw * raw + FLOOR * FLOOR));

  const r = field.ur * Math.pow(k, 2 / 3);
  const shrink = r / u;
  // The further a point has fallen, the further it has wound round the hole.
  const phi = field.swirl * Math.pow(Math.max(0, 1 - shrink), 1.15);
  const cs = Math.cos(phi);
  const sn = Math.sin(phi);
  out.x = field.hx + (dx * cs - dy * sn) * shrink;
  out.y = field.hy + (dx * sn + dy * cs) * shrink;
  out.r = r;
  return out;
};

/** Smoothstep. */
export const ease = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/**
 * Homography taking the rectangle [x0,x1] x [y0,y1] (element-local px) onto an arbitrary
 * convex quadrilateral q (corner order: top-left, top-right, bottom-right, bottom-left,
 * as screen px). Returned as a CSS `matrix3d(...)` string, or null when the quad is
 * degenerate or folded. Because adjacent strips share corner points, the strips of one
 * block meet exactly: a piecewise-projective mesh warp with no seams.
 */
export const quadMatrix = (
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  q: ArrayLike<number>,
): string | null => {
  const bw = x1 - x0;
  const bh = y1 - y0;
  if (bw <= 0 || bh <= 0) return null;

  const [ax, ay, bx, by, cx, cy, dx, dy] = [q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7]];

  // The quad must stay convex and keep its winding, or the strip would flip inside out.
  const c1 = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
  const c2 = (cx - bx) * (dy - cy) - (cy - by) * (dx - cx);
  const c3 = (dx - cx) * (ay - dy) - (dy - cy) * (ax - dx);
  const c4 = (ax - dx) * (by - ay) - (ay - dy) * (bx - ax);
  const positive = c1 > 0 && c2 > 0 && c3 > 0 && c4 > 0;
  const negative = c1 < 0 && c2 < 0 && c3 < 0 && c4 < 0;
  if (!positive && !negative) return null;
  if (Math.abs(c1) + Math.abs(c3) < 0.4) return null;

  // Unit square -> quad (Heckbert).
  const sx = ax - bx + cx - dx;
  const sy = ay - by + cy - dy;
  let a: number;
  let b: number;
  let d: number;
  let e: number;
  let g = 0;
  let h = 0;
  if (Math.abs(sx) < 1e-6 && Math.abs(sy) < 1e-6) {
    a = bx - ax;
    b = dx - ax;
    d = by - ay;
    e = dy - ay;
  } else {
    const dx1 = bx - cx;
    const dx2 = dx - cx;
    const dy1 = by - cy;
    const dy2 = dy - cy;
    const den = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(den) < 1e-9) return null;
    g = (sx * dy2 - dx2 * sy) / den;
    h = (dx1 * sy - sx * dy1) / den;
    a = bx - ax + g * bx;
    b = dx - ax + h * dx;
    d = by - ay + g * by;
    e = dy - ay + h * dy;
  }

  // ...composed with element-local px -> unit square.
  const m00 = a / bw;
  const m01 = b / bh;
  const m02 = ax - (a * x0) / bw - (b * y0) / bh;
  const m10 = d / bw;
  const m11 = e / bh;
  const m12 = ay - (d * x0) / bw - (e * y0) / bh;
  const m20 = g / bw;
  const m21 = h / bh;
  const m22 = 1 - (g * x0) / bw - (h * y0) / bh;

  return `matrix3d(${m00},${m10},0,${m20},${m01},${m11},0,${m21},0,0,1,0,${m02},${m12},0,${m22})`;
};
