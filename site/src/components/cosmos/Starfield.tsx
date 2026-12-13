import { useEffect, useRef } from 'react';
import { getProfile, subscribeFx } from '../../utils/effects';
import { clamp, cosmos, subscribeCosmos } from './cosmosState';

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
      const count = Math.round(clamp(width * height * density, 60, 760));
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

      for (const star of stars) {
        const layer = LAYERS[star.layer];
        let y = (star.y - cosmos.scrollY * layer.parallax) % height;
        if (y < 0) y += height;
        const x = star.x - px * layer.drift;

        const twinkle = still ? 1 : 0.7 + 0.3 * Math.sin(time * star.speed * layer.speed + star.phase);
        const alpha = star.base * twinkle;
        const streak = Math.abs(warp) * layer.parallax * 9;

        if (streak > 1.2 && !lite) {
          ctx.strokeStyle = `rgba(${TINTS[star.tint]},${alpha * 0.85})`;
          ctx.lineWidth = star.size * 0.9;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + (warp > 0 ? streak : -streak));
          ctx.stroke();
        } else if (star.layer === 2 && !lite) {
          const glow = star.size * 7;
          ctx.globalAlpha = alpha;
          ctx.drawImage(sprites[star.tint], x - glow / 2, y - glow / 2, glow, glow);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = `rgba(${TINTS[star.tint]},${alpha})`;
          ctx.fillRect(x - star.size / 2, y - star.size / 2, star.size, star.size);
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
      const moving =
        cosmos.scrollY !== lastScroll ||
        Math.abs(cosmos.px - lastPx) > 0.0015 ||
        Math.abs(cosmos.velocity) > 0.05;
      const idleGap = cosmos.reducedMotion || profile.starFps === 0 ? Infinity : 1 / profile.starFps;
      if (lastDraw >= 0 && !moving && time - lastDraw < idleGap) return;

      // Meteors advance by real elapsed time, not by the (throttled) draw count.
      const elapsed = lastDraw >= 0 ? Math.min(64, (time - lastDraw) * 1000) : delta;
      lastScroll = cosmos.scrollY;
      lastPx = cosmos.px;
      lastDraw = time;
      draw(time, elapsed);
    });

    return () => {
      unsubscribe();
      unsubscribeFx();
      window.removeEventListener('resize', rebuild);
    };
  }, []);

  return <canvas className="cosmos-stars" ref={canvasRef} aria-hidden="true" />;
};
