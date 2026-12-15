import { Suspense, lazy, useEffect, useRef } from 'react';
import { useFx } from '../../hooks/useFx';
import { getProfile, isPhone } from '../../utils/effects';
import { BlackHole } from './BlackHole';
import { createHeroTear } from './heroTear';
import { createWarp, ease, warpAt } from './holeWarp';
import type { WarpOut } from './holeWarp';
import { Starfield } from './Starfield';
import { PLANETS, placeBody } from './cosmosLayout';
import type { Placement, PlanetKind } from './cosmosLayout';
import { clamp, cosmos, lerp, remeasureCosmos, subscribeCosmos } from './cosmosState';

/** Nebula hue at the centre of each page section, in order. */
const SECTION_HUES = [268, 250, 284, 204, 262, 314, 330, 272];
const SECTION_NAMES = ['ORIGIN', 'PROJECTS', 'ABOUT', 'PROCESS', 'ECOSYSTEM', 'JOURNEY', 'BEYOND', 'CONTACT'];

const NEBULAE = [
  { x: 0.78, y: 0.12, size: 1.05, parallax: 0.05, shift: 90 },
  { x: 0.08, y: 0.5, size: 0.9, parallax: 0.09, shift: -70 },
  { x: 0.62, y: 0.88, size: 0.95, parallax: 0.13, shift: 40 },
];

// The WebGL bodies (and their shaders) only ship to browsers that use them.
const Bodies = lazy(() => import('./Bodies').then((module) => ({ default: module.Bodies })));

const Galaxy = () => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const size = 520;
    canvas.width = size;
    canvas.height = size;
    const c = size / 2;

    const halo = ctx.createRadialGradient(c, c, 0, c, c, c);
    halo.addColorStop(0, 'rgba(255,238,255,0.95)');
    halo.addColorStop(0.08, 'rgba(214,190,255,0.55)');
    halo.addColorStop(0.3, 'rgba(120,80,230,0.16)');
    halo.addColorStop(1, 'rgba(60,30,140,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);

    ctx.globalCompositeOperation = 'lighter';
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };

    for (let i = 0; i < 9000; i += 1) {
      const arm = i % 2;
      const t = Math.pow(rand(), 0.7);
      const radius = t * (c - 14);
      const angle = arm * Math.PI + t * 5.4 + (rand() - 0.5) * (0.55 - t * 0.2);
      const spread = (rand() - 0.5) * 18 * (1 - t * 0.4);
      const x = c + Math.cos(angle) * radius + spread;
      const y = c + Math.sin(angle) * radius * 0.5 + spread * 0.4;
      const warm = 1 - t;
      const r = Math.round(150 + warm * 105);
      const g = Math.round(120 + warm * 110);
      const b = 255;
      ctx.fillStyle = `rgba(${r},${g},${b},${0.1 + rand() * 0.35})`;
      const s = rand() < 0.04 ? 2 : 1;
      ctx.fillRect(x, y, s, s);
    }
  }, []);

  return <canvas ref={ref} className="planet-galaxy-canvas" />;
};

const PlanetBody = ({ kind }: { kind: PlanetKind }) => {
  switch (kind) {
    case 'ringed':
      return (
        <>
          <span className="planet-ring planet-ring-back" />
          <span className="planet-body planet-gas" />
          <span className="planet-ring planet-ring-front" />
        </>
      );
    case 'moon':
      return <span className="planet-body planet-moon" />;
    case 'ice':
      return (
        <>
          <span className="planet-orbit" />
          <span className="planet-body planet-ice" />
          <span className="planet-satellite">
            <span className="sat-x">
              <span className="sat-y" />
            </span>
          </span>
        </>
      );
    case 'galaxy':
      return (
        <span className="planet-galaxy">
          <Galaxy />
        </span>
      );
    case 'pulsar':
      return (
        <>
          <span className="pulsar-ring pulsar-ring-one" />
          <span className="pulsar-ring pulsar-ring-two" />
          <span className="pulsar-beams" />
          <span className="pulsar-core" />
        </>
      );
  }
};

export const CosmosBackground = () => {
  const { profile } = useFx();
  const rootRef = useRef<HTMLDivElement>(null);
  const hudNameRef = useRef<HTMLSpanElement>(null);
  const hudIndexRef = useRef<HTMLSpanElement>(null);
  const hudSpeedRef = useRef<HTMLSpanElement>(null);
  const hudPosRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const phone = isPhone();
    const planetEls = Array.from(root.querySelectorAll<HTMLElement>('[data-planet]'));
    const nebulaEls = Array.from(root.querySelectorAll<HTMLElement>('[data-nebula]'));
    const placement: Placement = { x: 0, y: 0, size: 0, visible: false };

    // Phones draw two small clouds instead of three big ones: a composited layer is a full
    // texture of the element at device resolution, and at 3x DPR three screen-sized layers
    // are the kind of allocation that gets a tab killed.
    const nebulaCount = phone ? 2 : NEBULAE.length;
    nebulaEls.forEach((el, index) => {
      if (index >= nebulaCount) el.style.display = 'none';
    });

    // The hero blocks the hole tears apart as the page scrolls.
    const tear = createHeroTear();
    // Gas clouds: same infall field, applied to whole elements.
    const gas = createWarp();
    const wa: WarpOut = { x: 0, y: 0, r: 0, u: 0 };
    const wb: WarpOut = { x: 0, y: 0, r: 0, u: 0 };
    const wc: WarpOut = { x: 0, y: 0, r: 0, u: 0 };
    const wp: WarpOut = { x: 0, y: 0, r: 0, u: 0 };
    const wq: WarpOut = { x: 0, y: 0, r: 0, u: 0 };

    let sectionCenters: number[] = [];
    let lastRead = -1000;
    let lastSector = -1;
    let lastHud = 0;
    let lastHue = -1;
    let lastPlanetKey = Number.NaN;
    let nebulaTorn = false;

    const readSections = () => {
      const sections = Array.from(document.querySelectorAll<HTMLElement>('main > section'));
      sectionCenters = sections.map((section) => {
        const rect = section.getBoundingClientRect();
        return rect.top + window.scrollY + rect.height / 2;
      });
      remeasureCosmos();
    };

    const unsubscribe = subscribeCosmos((time) => {
      let remeasure = false;
      if (time * 1000 - lastRead > 1000) {
        lastRead = time * 1000;
        readSections();
        remeasure = true;
      }

      const { scrollY, vw, vh, maxScroll } = cosmos;
      const narrow = vw < 760;
      const mid = scrollY + vh / 2;

      // --- hue + sector --------------------------------------------------
      let hue = SECTION_HUES[0];
      let sector = 0;
      if (sectionCenters.length) {
        let i = 0;
        while (i < sectionCenters.length - 1 && mid > sectionCenters[i + 1]) i += 1;
        const next = Math.min(sectionCenters.length - 1, i + 1);
        const span = Math.max(1, sectionCenters[next] - sectionCenters[i]);
        const t = clamp((mid - sectionCenters[i]) / span, 0, 1);
        hue = lerp(SECTION_HUES[i] ?? 268, SECTION_HUES[next] ?? 268, t);
        sector = t > 0.5 ? next : i;
      }
      // The nebulae are repainted whenever this changes: whole degrees only (phones: every 3).
      const hueStep = phone ? 3 : 1;
      const quantized = Math.round(hue / hueStep) * hueStep;
      if (quantized !== lastHue) {
        lastHue = quantized;
        root.style.setProperty('--cosmos-hue', String(quantized));
      }

      const profile = getProfile();
      const hole = cosmos.hole;
      const calm = cosmos.mode === 'lite' || cosmos.reducedMotion;

      // --- hero: stretched into noodles and swallowed ----------------------
      tear.update({
        t: calm || profile.heroBands < 1 ? 0 : hole.fall,
        hx: hole.x,
        hy: hole.y,
        rh: Math.max(6, hole.shadow * 0.92),
        scrollY,
        bands: profile.heroBands,
        swirl: narrow ? 0.55 : 1.1,
        restX: hole.restX,
        restY: hole.restY,
        vw,
        vh,
        remeasure: remeasure && scrollY < vh * 1.5,
      });

      // --- nebulae --------------------------------------------------------
      const feedingGas = profile.swallowNebula && !calm && hole.fall > 0.002 && hole.shadow > 0;
      if (feedingGas || nebulaTorn) {
        gas.hx = hole.x;
        gas.hy = hole.y;
        gas.ur = Math.max(vw, vh) * 1.1;
        gas.t = feedingGas ? hole.fall * 0.85 : 0;
        gas.swirl = 0.6;
      }
      nebulaEls.forEach((el, index) => {
        if (index >= nebulaCount) return;
        const n = NEBULAE[index];
        const size = n.size * (phone ? Math.max(vw, vh * 0.62) * 0.95 : Math.max(vw, vh) * (narrow ? 1.1 : 1));
        const x = n.x * vw - size / 2 + (cosmos.px - 0.5) * n.shift;
        const y0 = n.y * vh - size / 2 - scrollY * n.parallax;
        const y = ((y0 % (vh * 2.4)) + vh * 2.4) % (vh * 2.4) - vh * 0.7;
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;

        if (!feedingGas) {
          el.style.opacity = '';
          el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
          return;
        }

        // The cloud is a patch of gas: its centre falls in, it is stretched along the pull and
        // squeezed across it, and what reaches the horizon is drained.
        const cx = x + size / 2;
        const cy = y + size / 2;
        const dx = cx - hole.x;
        const dy = cy - hole.y;
        const d = Math.hypot(dx, dy) || 1;
        const nx = dx / d;
        const ny = dy / d;
        const e = size * 0.22;
        warpAt(gas, cx, cy, wc);
        warpAt(gas, cx - nx * e, cy - ny * e, wa);
        warpAt(gas, cx + nx * e, cy + ny * e, wb);
        warpAt(gas, cx - ny * e, cy + nx * e, wp);
        warpAt(gas, cx + ny * e, cy - nx * e, wq);
        const along = Math.hypot(wb.x - wa.x, wb.y - wa.y) / (2 * e);
        const across = Math.hypot(wq.x - wp.x, wq.y - wp.y) / (2 * e);
        const angle = Math.atan2(wb.y - wa.y, wb.x - wa.x);
        const rh = Math.max(6, hole.shadow);
        const drained = ease(rh * 0.4, rh * 4.5, wc.r) * (1 - 0.55 * gas.t);
        el.style.opacity = drained.toFixed(3);
        el.style.transform = `translate3d(${(wc.x - size / 2).toFixed(1)}px, ${(wc.y - size / 2).toFixed(1)}px, 0) rotate(${angle.toFixed(
          3,
        )}rad) scale(${clamp(along, 0.3, 3.2).toFixed(3)}, ${clamp(across, 0.22, 1.15).toFixed(3)})`;
      });
      nebulaTorn = feedingGas;

      // --- planets (flat CSS sprites; High / Ultra draw them in WebGL instead) ----
      const glBodies = profile.bodies === 'gl' && !cosmos.bodiesFailed;
      const want = glBodies ? 'gl' : 'css';
      if (root.dataset.bodies !== want) root.dataset.bodies = want;
      if (!glBodies) {
        // Phones: the planets only move with the page, so skip frames where nothing changed.
        const key = scrollY * 7 + cosmos.px * 3 + vw + vh;
        if (key !== lastPlanetKey) {
          lastPlanetKey = key;
          planetEls.forEach((el, index) => {
            const p = PLANETS[index];
            placeBody(p, placement);
            el.style.visibility = placement.visible ? 'visible' : 'hidden';
            if (placement.visible) {
              el.style.width = `${placement.size}px`;
              el.style.height = `${placement.size}px`;
              el.style.setProperty('--u', `${placement.size / 100}px`);
              el.style.transform = `translate3d(${placement.x}px, ${placement.y}px, 0)`;
            }
          });
        }
      } else {
        lastPlanetKey = Number.NaN;
      }

      // --- HUD ------------------------------------------------------------
      if (sector !== lastSector) {
        lastSector = sector;
        if (hudNameRef.current) hudNameRef.current.textContent = SECTION_NAMES[sector] ?? '';
        if (hudIndexRef.current) hudIndexRef.current.textContent = String(sector + 1).padStart(2, '0');
      }
      if (time - lastHud > 0.12) {
        lastHud = time;
        const speed = clamp(Math.abs(cosmos.velocity) / 70, 0, 0.99);
        if (hudSpeedRef.current) hudSpeedRef.current.textContent = `${speed.toFixed(2)}c`;
        if (hudPosRef.current) {
          const progress = clamp(scrollY / maxScroll, 0, 1);
          hudPosRef.current.textContent = `${(progress * 100).toFixed(1).padStart(5, '0')}%`;
        }
      }
    }, 'background');

    return () => {
      unsubscribe();
      tear.release();
    };
  }, []);

  return (
    <>
      <div className="cosmos" ref={rootRef} aria-hidden="true">
        <div className="cosmos-nebulae">
          {NEBULAE.map((_, index) => (
            <span className={`cosmos-nebula cosmos-nebula-${index + 1}`} data-nebula key={index} />
          ))}
        </div>
        <Starfield />
        <div className="cosmos-planets">
          {PLANETS.map((planet) => (
            <div className={`planet planet-slot-${planet.kind}`} data-planet key={planet.kind}>
              <PlanetBody kind={planet.kind} />
            </div>
          ))}
        </div>
        {profile.bodies === 'gl' ? (
          <Suspense fallback={null}>
            <Bodies />
          </Suspense>
        ) : null}
        <BlackHole />
      </div>
      <div className="cosmos-hud" aria-hidden="true">
        <span className="cosmos-hud-dot" />
        <span>
          SECTOR <b ref={hudIndexRef}>01</b> / <b ref={hudNameRef}>ORIGIN</b>
        </span>
        <span className="cosmos-hud-sep" />
        <span>
          Δv <b ref={hudSpeedRef}>0.00c</b>
        </span>
        <span className="cosmos-hud-sep" />
        <span>
          POS <b ref={hudPosRef}>000.0%</b>
        </span>
      </div>
    </>
  );
};
