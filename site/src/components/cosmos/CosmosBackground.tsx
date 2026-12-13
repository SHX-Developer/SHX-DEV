import { useEffect, useRef } from 'react';
import { BlackHole } from './BlackHole';
import { Starfield } from './Starfield';
import { clamp, cosmos, lerp, remeasureCosmos, subscribeCosmos } from './cosmosState';

type PlanetKind = 'ringed' | 'moon' | 'ice' | 'galaxy' | 'pulsar';

type PlanetConfig = {
  kind: PlanetKind;
  /** Fraction of the page scroll at which the body is vertically centred. */
  at: number;
  /** 1 = moves with the page, lower = further away. */
  depth: number;
  /** Horizontal centre as a fraction of the viewport width. */
  x: number;
  size: number;
};

const PLANETS: PlanetConfig[] = [
  { kind: 'ringed', at: 0.17, depth: 0.42, x: 0.9, size: 420 },
  { kind: 'moon', at: 0.29, depth: 0.58, x: 0.07, size: 150 },
  { kind: 'ice', at: 0.5, depth: 0.4, x: 0.92, size: 320 },
  { kind: 'galaxy', at: 0.73, depth: 0.36, x: 0.08, size: 520 },
  { kind: 'pulsar', at: 0.94, depth: 0.46, x: 0.86, size: 420 },
];

/** Nebula hue at the centre of each page section, in order. */
const SECTION_HUES = [268, 250, 284, 204, 262, 314, 272];
const SECTION_NAMES = ['ORIGIN', 'PROJECTS', 'ABOUT', 'PROCESS', 'ECOSYSTEM', 'JOURNEY', 'CONTACT'];

const NEBULAE = [
  { x: 0.78, y: 0.12, size: 1.05, parallax: 0.05, shift: 90 },
  { x: 0.08, y: 0.5, size: 0.9, parallax: 0.09, shift: -70 },
  { x: 0.62, y: 0.88, size: 0.95, parallax: 0.13, shift: 40 },
];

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

      // --- nebulae --------------------------------------------------------
      nebulaEls.forEach((el, index) => {
        const n = NEBULAE[index];
        const size = n.size * Math.max(vw, vh) * (narrow ? 1.1 : 1);
        const x = n.x * vw - size / 2 + (cosmos.px - 0.5) * n.shift;
        const y = n.y * vh - size / 2 - scrollY * n.parallax;
        const wrapped = ((y % (vh * 2.4)) + vh * 2.4) % (vh * 2.4) - vh * 0.7;
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;
        el.style.transform = `translate3d(${x}px, ${wrapped}px, 0)`;
      });

      // --- planets --------------------------------------------------------
      planetEls.forEach((el, index) => {
        const p = PLANETS[index];
        const scale = narrow ? 0.62 : 1;
        const size = p.size * scale;
        const x = (narrow ? (p.x > 0.5 ? 1.02 : -0.02) : p.x) * vw - size / 2 + (cosmos.px - 0.5) * -18 * p.depth;
        const y = vh * 0.5 + (p.at * maxScroll - scrollY) * p.depth - size / 2;
        const visible = y < vh + 40 && y + size > -40;
        el.style.visibility = visible ? 'visible' : 'hidden';
        if (visible) {
          el.style.width = `${size}px`;
          el.style.height = `${size}px`;
          el.style.setProperty('--u', `${size / 100}px`);
          el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        }
      });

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

    return unsubscribe;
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
