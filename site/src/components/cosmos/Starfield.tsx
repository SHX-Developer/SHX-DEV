import { useEffect, useRef } from 'react';
import { getProfile, isPhone, subscribeFx } from '../../utils/effects';
import { clamp, cosmos, smoothstep, subscribeCosmos } from './cosmosState';
import { createWarp, ease, warpAt } from './holeWarp';
import type { WarpOut } from './holeWarp';

type Star = {
  x: number;
  y: number;
  layer: number;
  size: number;
  phase: number;
  speed: number;
  tint: number;
  base: number;
};

type Meteor = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  length: number;
};

const LAYERS = [
  { parallax: 0.025, drift: 6, speed: 0.4 },
  { parallax: 0.07, drift: 14, speed: 0.8 },
  { parallax: 0.16, drift: 30, speed: 1.4 },
];

const TINTS = ['255,255,255', '198,184,255', '160,200,255', '255,196,236'];
const TINT_RGB = TINTS.map((tint) => tint.split(',').map(Number));
/** What a star turns into as it is stretched into the horizon: redshifted, then gone. */
const EMBER = [255, 112, 70];

const makeSprite = (rgb: string) => {
  const size = 64;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext('2d');
  if (!ctx) return sprite;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, `rgba(${rgb},1)`);
  gradient.addColorStop(0.12, `rgba(${rgb},0.9)`);
  gradient.addColorStop(0.35, `rgba(${rgb},0.18)`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return sprite;
};

/**
 * Fixed 2D starfield: three parallax depth layers, twinkling, scroll-velocity
 * "warp" streaks and the occasional shooting star.
 */
export const Starfield = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const sprites = TINTS.map(makeSprite);
    const lite = cosmos.mode === 'lite';
    const phone = isPhone();
    const field = createWarp();
    const w0: WarpOut = { x: 0, y: 0, r: 0, u: 0 };
    const w1: WarpOut = { x: 0, y: 0, r: 0, u: 0 };
    const w2: WarpOut = { x: 0, y: 0, r: 0, u: 0 };
    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars: Star[] = [];
    let meteors: Meteor[] = [];
    let nextMeteor = 3 + Math.random() * 3;

    const build = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);

      const density = (lite ? 0.00026 : 0.00058) * getProfile().starDensity;
      const count = Math.round(clamp(width * height * density, 60, phone ? 300 : 760));
      stars = Array.from({ length: count }, () => {
        const layer = Math.random() < 0.58 ? 0 : Math.random() < 0.72 ? 1 : 2;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          layer,
          size: layer === 0 ? 0.5 + Math.random() * 0.6 : layer === 1 ? 0.8 + Math.random() * 0.8 : 1.2 + Math.random() * 1.2,
          phase: Math.random() * Math.PI * 2,
          speed: 0.6 + Math.random() * 1.8,
          tint: Math.random() < 0.7 ? 0 : 1 + Math.floor(Math.random() * 3),
          base: layer === 0 ? 0.35 + Math.random() * 0.3 : layer === 1 ? 0.5 + Math.random() * 0.35 : 0.75 + Math.random() * 0.25,
        };
      });
    };
    let lastDraw = -1;
    let lastScroll = -1;
    let lastPx = -1;
    let lastHole = -1;
    const rebuild = () => {
      build();
      lastDraw = -1;
    };
    rebuild();
    window.addEventListener('resize', rebuild);
    const unsubscribeFx = subscribeFx(rebuild);

    const draw = (time: number, delta: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const profile = getProfile();
      // Low tier: a still sky (it only moves with scroll and the pointer).
      const still = cosmos.reducedMotion || profile.starFps === 0;
      const warp = still ? 0 : clamp(cosmos.velocity, -90, 90);
      const px = (cosmos.px - 0.5) * (still ? 0 : 1);

      // The hole bends the light of everything behind it (point-mass lens), and while
      // the page scrolls it drags nearby stars into a spiral and swallows them.
      const hole = cosmos.hole;
      const lens = profile.lensStars && !lite && hole.strength > 0.02 && hole.shadow > 4;
      // The infall clock: the same free-fall field that tears the hero apart (holeWarp.ts).
      const eat = profile.swallowStars && !lite && !cosmos.reducedMotion ? hole.fall : 0;
      const presence = smoothstep(0, 0.35, hole.strength);
      const einstein = hole.shadow * hole.kappa * presence;
      const horizon = Math.max(4, hole.shadow * 0.95);
      field.hx = hole.x;
      field.hy = hole.y;
      field.ur = Math.max(width, height) * 0.95;
      field.t = eat * 0.96;
      field.swirl = width < 760 ? 0.7 : 1.35;

      for (const star of stars) {
        const layer = LAYERS[star.layer];
        let y = (star.y - cosmos.scrollY * layer.parallax) % height;
        if (y < 0) y += height;
        let x = star.x - px * layer.drift;

        const twinkle = still ? 1 : 0.7 + 0.3 * Math.sin(time * star.speed * layer.speed + star.phase);
        let alpha = star.base * twinkle;
        let magnify = 1;
        let trail = 0;
        let tx = 0;
        let ty = 0;
        let heat = 0;

        if (lens && einstein > 1) {
          let dx = x - hole.x;
          let dy = y - hole.y;
          let b = Math.hypot(dx, dy) || 0.001;

          if (eat > 0.002 && b < field.ur * 1.05) {
            // Free fall: the star drops along a spiral, and tidal forces draw it out along the
            // pull (radially) while it is squeezed across it, a spaghetti strand of light.
            const nx = dx / b;
            const ny = dy / b;
            const eps = 4 + star.size * 2;
            warpAt(field, x, y, w0);
            warpAt(field, x - nx * eps, y - ny * eps, w1);
            warpAt(field, x + nx * eps, y + ny * eps, w2);
            const sx = w2.x - w1.x;
            const sy = w2.y - w1.y;
            const sl = Math.hypot(sx, sy) || 1;
            const stretch = sl / (2 * eps);
            // Long strands are capped and get dimmer the longer they are: a stretched point of light spreads
            // its energy over its length, it must never flare up into a bright line.
            trail = Math.min(clamp(stretch - 1, 0, 60) * (3 + star.size * 1.6), 110);
            tx = sx / sl;
            ty = sy / sl;
            // Redshift and dimming into the horizon; a last flare of tidal heating on the way.
            heat = 1 - ease(horizon * 1.1, horizon * 7, w0.r);
            alpha *= ease(horizon * 0.8, horizon * 3.2, w0.r) * (0.5 + 0.5 / Math.sqrt(Math.max(1, stretch)));
            alpha = Math.min(0.9, alpha * (1 + heat * 0.25)) / (1 + trail * 0.012);
            dx = w0.x - hole.x;
            dy = w0.y - hole.y;
            b = Math.hypot(dx, dy) || 0.001;
          }

          // Lens equation for a point mass: the visible image is pushed out to
          // (b + sqrt(b^2 + 4 thetaE^2)) / 2 and magnified by mu+.
          const u = b / einstein;
          const root = Math.sqrt(b * b + 4 * einstein * einstein);
          const image = (b + root) / 2;
          magnify = clamp((u * u + 2) / (2 * u * Math.sqrt(u * u + 4)) + 0.5, 1, 3.2);
          x = hole.x + (dx / b) * image;
          y = hole.y + (dy / b) * image;
          if (alpha < 0.01) continue;
          alpha = Math.min(1, alpha * (0.6 + 0.4 * magnify));
        }

        const streak = Math.abs(warp) * layer.parallax * 9;

        if (trail > 1.5) {
          const base = TINT_RGB[star.tint];
          const cr = Math.round(base[0] + (EMBER[0] - base[0]) * heat);
          const cg = Math.round(base[1] + (EMBER[1] - base[1]) * heat);
          const cb = Math.round(base[2] + (EMBER[2] - base[2]) * heat);
          // Thinner as it is stretched: the strand narrows while it lengthens.
          const thin = clamp(1.6 / (1 + trail * 0.05), 0.35, 1);
          ctx.strokeStyle = `rgba(${cr},${cg},${cb},${alpha * 0.85})`;
          ctx.lineWidth = Math.max(0.7, star.size * 0.85 * thin);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x + tx * trail * 0.5, y + ty * trail * 0.5);
          ctx.lineTo(x - tx * trail * 0.5, y - ty * trail * 0.5);
          ctx.stroke();
        } else if (streak > 1.2 && !lite) {
          ctx.strokeStyle = `rgba(${TINTS[star.tint]},${alpha * 0.85})`;
          ctx.lineWidth = star.size * 0.9;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + (warp > 0 ? streak : -streak));
          ctx.stroke();
        } else if (star.layer === 2 && !lite) {
          const glow = star.size * 7 * (0.8 + 0.2 * magnify);
          ctx.globalAlpha = alpha;
          ctx.drawImage(sprites[star.tint], x - glow / 2, y - glow / 2, glow, glow);
          ctx.globalAlpha = 1;
        } else {
          const size = star.size * (0.85 + 0.15 * magnify);
          ctx.fillStyle = `rgba(${TINTS[star.tint]},${alpha})`;
          ctx.fillRect(x - size / 2, y - size / 2, size, size);
        }
      }

      if (cosmos.reducedMotion || lite || !profile.meteors) return;

      nextMeteor -= delta / 1000;
      if (nextMeteor <= 0) {
        nextMeteor = 4 + Math.random() * 6;
        const fromLeft = Math.random() < 0.5;
        const speed = 11 + Math.random() * 6;
        meteors.push({
          x: fromLeft ? Math.random() * width * 0.5 : width * (0.5 + Math.random() * 0.5),
          y: Math.random() * height * 0.4,
          vx: (fromLeft ? 1 : -1) * speed * 0.62,
          vy: speed * 0.38,
          life: 1,
          length: 120 + Math.random() * 120,
        });
      }

      meteors = meteors.filter((meteor) => meteor.life > 0);
      for (const meteor of meteors) {
        meteor.x += meteor.vx * (delta / 16.7);
        meteor.y += meteor.vy * (delta / 16.7);
        meteor.life -= 0.012 * (delta / 16.7);
        const mag = Math.hypot(meteor.vx, meteor.vy);
        const tx = meteor.x - (meteor.vx / mag) * meteor.length;
        const ty = meteor.y - (meteor.vy / mag) * meteor.length;
        const gradient = ctx.createLinearGradient(meteor.x, meteor.y, tx, ty);
        gradient.addColorStop(0, `rgba(235,225,255,${0.95 * meteor.life})`);
        gradient.addColorStop(0.25, `rgba(167,139,250,${0.45 * meteor.life})`);
        gradient.addColorStop(1, 'rgba(167,139,250,0)');
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(meteor.x, meteor.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.globalAlpha = meteor.life;
        ctx.drawImage(sprites[1], meteor.x - 9, meteor.y - 9, 18, 18);
        ctx.globalAlpha = 1;
      }
    };

    // Everything under the glass panels is re-blurred whenever this canvas
    // changes, so it only redraws as often as it has to: every frame while the
    // page scrolls or the pointer drifts, otherwise at the tier's idle twinkle rate.
    const unsubscribe = subscribeCosmos((time, delta) => {
      const profile = getProfile();
      const holeSig =
        profile.lensStars && cosmos.mode !== 'lite'
          ? cosmos.hole.shadow + cosmos.hole.fall * 300 + cosmos.hole.strength * 200 + cosmos.hole.y * 0.01
          : 0;
      const moving =
        cosmos.scrollY !== lastScroll ||
        Math.abs(cosmos.px - lastPx) > 0.0015 ||
        Math.abs(cosmos.velocity) > 0.05 ||
        Math.abs(holeSig - lastHole) > 0.05;
      const idleGap = cosmos.reducedMotion || profile.starFps === 0 ? Infinity : 1 / profile.starFps;
      if (lastDraw >= 0 && !moving && time - lastDraw < idleGap) return;

      // Meteors advance by real elapsed time, not by the (throttled) draw count.
      const elapsed = lastDraw >= 0 ? Math.min(64, (time - lastDraw) * 1000) : delta;
      lastScroll = cosmos.scrollY;
      lastPx = cosmos.px;
      lastHole = holeSig;
      lastDraw = time;
      draw(time, elapsed);
    }, 'stars');

    return () => {
      unsubscribe();
      unsubscribeFx();
      window.removeEventListener('resize', rebuild);
    };
  }, []);

  return <canvas className="cosmos-stars" ref={canvasRef} aria-hidden="true" />;
};
