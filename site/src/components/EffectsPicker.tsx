import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useFx } from '../hooks/useFx';
import { useLiquidGlass } from '../hooks/useLiquidGlass';
import { useLanguage } from '../i18n';
import type { Language } from '../i18n';
import { FX_TIERS } from '../utils/effects';
import type { FxChoice, FxTier } from '../utils/effects';

const TIER_NAMES: Record<FxTier, string> = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };

const COPY: Record<
  Language,
  { label: string; auto: string; autoHint: string; tiers: Record<FxTier, string> }
> = {
  en: {
    label: 'Visual effects',
    auto: 'Auto',
    autoHint: 'Matches your device',
    tiers: {
      low: 'Header glass, flat panels, still sky',
      medium: 'Lensed stars, lighter glass',
      high: 'Glass everywhere, real planets',
      ultra: 'Max detail, shadows and rays',
    },
  },
  ru: {
    label: 'Визуальные эффекты',
    auto: 'Авто',
    autoHint: 'Под ваше устройство',
    tiers: {
      low: 'Стекло в шапке, статичное небо',
      medium: 'Линзирование звёзд, лёгкое стекло',
      high: 'Стекло везде, реалистичные планеты',
      ultra: 'Максимум деталей, тени и лучи',
    },
  },
  uz: {
    label: 'Vizual effektlar',
    auto: 'Avto',
    autoHint: 'Qurilmangizga mos',
    tiers: {
      low: 'Sarlavhada shisha, qimirlamas osmon',
      medium: 'Yulduzlar linzalanadi, yengil shisha',
      high: 'Hamma joyda shisha, real sayyoralar',
      ultra: 'Maksimal tafsilot, soya va nurlar',
    },
  },
};

const Bars = ({ level }: { level: number }) => (
  <span className="fx-bars" aria-hidden="true">
    {[1, 2, 3, 4].map((bar) => (
      <em key={bar} className={bar <= level ? 'is-on' : ''} style={{ height: 4 + bar * 3 }} />
    ))}
  </span>
);

/** Header control: pick Auto / Low / Medium / High / Ultra visual effects. */
export const EffectsPicker = () => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { language } = useLanguage();
  const { choice, tier, autoTier, setChoice } = useFx();
  const copy = COPY[language];

  useLiquidGlass(buttonRef, { radius: 'full', bezel: 16, strength: 34 });

  useEffect(() => {
    if (!isOpen) return;
    const close = (event: PointerEvent) => {
      if (rootRef.current && event.target instanceof Node && !rootRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  const choose = (next: FxChoice) => {
    setChoice(next);
    setIsOpen(false);
  };

  const rows: Array<{ value: FxChoice; name: string; hint: string; level: number }> = [
    {
      value: 'auto',
      name: `${copy.auto} · ${TIER_NAMES[autoTier]}`,
      hint: copy.autoHint,
      level: FX_TIERS.indexOf(autoTier) + 1,
    },
    ...FX_TIERS.map((value) => ({
      value,
      name: TIER_NAMES[value],
      hint: copy.tiers[value],
      level: FX_TIERS.indexOf(value) + 1,
    })),
  ];

  return (
    <div className="language-picker fx-picker" ref={rootRef}>
      <button
        className="language-toggle fx-toggle"
        ref={buttonRef}
        type="button"
        aria-label={`${copy.label}: ${choice === 'auto' ? copy.auto : TIER_NAMES[choice]}`}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        onClick={() => setIsOpen((value) => !value)}
      >
        <Bars level={FX_TIERS.indexOf(tier) + 1} />
      </button>

      <AnimatePresence>
        {isOpen ? (
          <motion.div
            className="language-menu fx-menu"
            role="menu"
            initial={{ opacity: 0, scale: 0.94, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="language-menu-label">{copy.label}</span>
            {rows.map((row) => {
              const isSelected = row.value === choice;
              return (
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  className={isSelected ? 'is-selected' : ''}
                  key={row.value}
                  onClick={() => choose(row.value)}
                >
                  <Bars level={row.level} />
                  <span className="fx-row-text">
                    <span>{row.name}</span>
                    <small>{row.hint}</small>
                  </span>
                  <i aria-hidden="true">{isSelected ? '✓' : ''}</i>
                </button>
              );
            })}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};
