import { Suspense, lazy, useEffect, useRef } from 'react';
import { useFx } from '../../hooks/useFx';
import { getProfile } from '../../utils/effects';
import { BlackHole } from './BlackHole';
import { Starfield } from './Starfield';
import { PLANETS, placeBody } from './cosmosLayout';
import type { Placement, PlanetKind } from './cosmosLayout';
import { clamp, cosmos, lerp, remeasureCosmos, smoothstep, subscribeCosmos } from './cosmosState';

/** Nebula hue at the centre of each page section, in order. */
const SECTION_HUES = [268, 250, 284, 204, 262, 314, 272];
const SECTION_NAMES = ['ORIGIN', 'PROJECTS', 'ABOUT', 'PROCESS', 'ECOSYSTEM', 'JOURNEY', 'CONTACT'];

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

    const planetEls = Array.from(root.querySelectorAll<HTMLElement>('[data-planet]'));
    const nebulaEls = Array.from(root.querySelectorAll<HTMLElement>('[data-nebula]'));
    const placement: Placement = { x: 0, y: 0, size: 0, visible: false };

    // Hero blocks the hole drinks as the page scrolls (High / Ultra). Each remembers where it
    // rests, in document space, so the pull is a pure function of scroll: scroll back and
    // everything is returned.
    type Victim = { el: HTMLElement; x: number; y: number; applied: boolean };
    let victims: Victim[] = [];
    const releaseVictims = () => {
      victims.forEach((victim) => {
        if (!victim.applied) return;
        victim.el.style.translate = '';
        victim.el.style.scale = '';
        victim.el.style.rotate = '';
        victim.el.style.opacity = '';
        victim.applied = false;
      });
    };
    const readVictims = () => {
      const found = Array.from(
        document.querySelectorAll<HTMLElement>('.hero-copy > *, .hero-stats'),
      );
      victims = found.map((el) => {
        const known = victims.find((victim) => victim.el === el);
        const wasApplied = known?.applied ?? false;
        // Measure the resting position, free of the pull.
        const { translate, scale, rotate } = el.style;
        el.style.translate = '';
        el.style.scale = '';
        el.style.rotate = '';
        const rect = el.getBoundingClientRect();
        el.style.translate = translate;
        el.style.scale = scale;
        el.style.rotate = rotate;
        return {
          el,
          x: rect.left + rect.width / 2,
          y: rect.top + window.scrollY + rect.height / 2,
          applied: wasApplied,
        };
      });
    };
    let sectionCenters: number[] = [];
    let lastRead = -1000;
    let lastSector = -1;
    let lastHud = 0;

    const readSections = () => {
      const sections = Array.from(document.querySelectorAll<HTMLElement>('main > section'));
      sectionCenters = sections.map((section) => {
        const rect = section.getBoundingClientRect();
        return rect.top + window.scrollY + rect.height / 2;
      });
      remeasureCosmos();
      readVictims();
    };

    const unsubscribe = subscribeCosmos((time) => {
      if (time * 1000 - lastRead > 700) {
        lastRead = time * 1000;
        readSections();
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
      root.style.setProperty('--cosmos-hue', hue.toFixed(1));

      const profile = getProfile();
      const hole = cosmos.hole;
      const feeding =
        profile.swallow === 'all' && cosmos.mode !== 'lite' && !cosmos.reducedMotion && hole.shadow > 0;

      // --- nebulae --------------------------------------------------------
      nebulaEls.forEach((el, index) => {
        const n = NEBULAE[index];
        const size = n.size * Math.max(vw, vh) * (narrow ? 1.1 : 1);
        let x = n.x * vw - size / 2 + (cosmos.px - 0.5) * n.shift;
        const y0 = n.y * vh - size / 2 - scrollY * n.parallax;
        let y = ((y0 % (vh * 2.4)) + vh * 2.4) % (vh * 2.4) - vh * 0.7;
        let scale = 1;
        let opacity = 1;
        if (feeding && hole.swallow > 0.002) {
          // The gas cloud is stretched towards the hole and drained into it.
          const cx = x + size / 2;
          const cy = y + size / 2;
          const reach = Math.max(vw, vh) * 0.9;
          const near = Math.exp(-Math.pow(Math.hypot(cx - hole.x, cy - hole.y) / reach, 2));
          const pull = hole.swallow * near;
          const k = 1 - pull * 0.85;
          x = hole.x + (cx - hole.x) * k - size / 2;
          y = hole.y + (cy - hole.y) * k - size / 2;
          scale = 1 - pull * 0.55;
          opacity = 1 - pull * 0.85;
        }
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;
        el.style.opacity = opacity < 1 ? opacity.toFixed(3) : '';
        el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
      });

      // --- hero: pulled in, spiralled and swallowed -----------------------
      if (feeding) {
        victims.forEach((victim) => {
          const baseX = victim.x;
          const baseY = victim.y - scrollY;
          const ox = baseX - hole.x;
          const oy = baseY - hole.y;
          // Whatever sits nearest the hole goes first.
          const delay = clamp(Math.hypot(ox, oy) / (vh * 1.6), 0, 1) * 0.24;
          const a = smoothstep(0.1 + delay, 0.88 + delay, hole.progress);
          if (a <= 0.001) {
            if (victim.applied) {
              victim.el.style.translate = '';
              victim.el.style.scale = '';
              victim.el.style.rotate = '';
              victim.el.style.opacity = '';
              victim.applied = false;
            }
            return;
          }
          const pull = Math.pow(a, 1.5);
          // Phones are narrow: a smaller spiral keeps the copy on screen while it falls in.
          const swirl = a * (narrow ? 0.5 : 1.25);
          const cs = Math.cos(swirl);
          const sn = Math.sin(swirl);
          const nx = hole.x + (ox * cs - oy * sn) * (1 - pull);
          const ny = hole.y + (ox * sn + oy * cs) * (1 - pull);
          victim.el.style.translate = `${(nx - baseX).toFixed(1)}px ${(ny - baseY).toFixed(1)}px`;
          victim.el.style.scale = Math.max(0.03, 1 - pull * 0.96).toFixed(3);
          victim.el.style.rotate = `${(swirl * 0.6).toFixed(3)}rad`;
          victim.el.style.opacity = (1 - smoothstep(0.42, 0.96, a)).toFixed(3);
          victim.applied = true;
        });
      } else {
        releaseVictims();
      }

      // --- planets (flat CSS sprites; High / Ultra draw them in WebGL instead) ----
      const glBodies = profile.bodies === 'gl' && !cosmos.bodiesFailed;
      const want = glBodies ? 'gl' : 'css';
      if (root.dataset.bodies !== want) root.dataset.bodies = want;
      if (!glBodies) {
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
    });

    return () => {
      unsubscribe();
      releaseVictims();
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
