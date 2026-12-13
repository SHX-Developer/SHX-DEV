import { animate, motion, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import type { MouseEvent } from 'react';
import { Button } from '../components/ui/Button';
import { ArrowRightIcon, DownloadIcon } from '../components/ui/Icons';
import { socials } from '../data/socials';
import { useLanguage } from '../i18n';
import type { Language } from '../i18n';
import { scrollToSection } from '../utils/scroll';
import { BrandLogo } from '../components/ui/BrandLogo';

const techMarks: Record<string, string> = {
  PYTHON: 'Py',
  TYPESCRIPT: 'TS',
  FASTAPI: 'FA',
  POSTGRESQL: 'PG',
  'TELEGRAM WEB APPS': 'TG',
};

const handleAnchorClick = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
  event.preventDefault();
  scrollToSection(href);
};

const CounterValue = ({ value, locale }: { value: string; locale: Language }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const reducedMotion = useReducedMotion();
  const inView = useInView(ref, { once: true, amount: 0.8 });

  useEffect(() => {
    if (!ref.current || !inView) return;

    const target = Number(value.replace(/\D/g, ''));
    if (!target || reducedMotion) {
      ref.current.textContent = value;
      return;
    }

    const suffix = value.replace(/[0-9,\s]/g, '');
    const controls = animate(0, target, {
      duration: target > 1000 ? 1.65 : 1.1,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        if (!ref.current) return;
        ref.current.textContent = `${Math.round(latest).toLocaleString(
          locale === 'ru' ? 'ru-RU' : locale === 'uz' ? 'uz-UZ' : 'en-US',
        )}${suffix}`;
      },
    });

    return () => controls.stop();
  }, [inView, locale, reducedMotion, value]);

  return <span ref={ref}>{reducedMotion ? value : '0'}</span>;
};

export const HeroSection = () => {
  const reducedMotion = useReducedMotion();
  const { language, t } = useLanguage();

  return (
    <section className="hero">
      <div className="hero-inner">
        <motion.div
          className="hero-copy"
          initial={reducedMotion ? false : { y: 24 }}
          animate={reducedMotion ? undefined : { y: 0 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        >
          <motion.span
            className="pill"
            initial={reducedMotion ? false : { clipPath: 'inset(0 100% 0 0)' }}
            animate={reducedMotion ? undefined : { clipPath: 'inset(0 0% 0 0)' }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="pulse" />
            {t.hero.pill}
          </motion.span>
          <motion.h1
            initial={reducedMotion ? false : { clipPath: 'inset(0 0 100% 0)', y: 70 }}
            animate={reducedMotion ? undefined : { clipPath: 'inset(0 0 0% 0)', y: 0 }}
            transition={{ duration: 1.05, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          >
            {t.hero.title}
          </motion.h1>
          <motion.p
            className="hero-sub"
            initial={reducedMotion ? false : { clipPath: 'inset(0 0 100% 0)', y: 24 }}
            animate={reducedMotion ? undefined : { clipPath: 'inset(0 0 0% 0)', y: 0 }}
            transition={{ duration: 0.8, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            {t.hero.subtitleStart}
            <strong>{t.hero.subtitleStrong}</strong>
            {t.hero.subtitleEnd}
          </motion.p>
          <div className="hero-actions">
            <Button
              variant="primary"
              href="#projects"
              onClick={(event) => handleAnchorClick(event, '#projects')}
            >
              {t.hero.viewProjects}
              <ArrowRightIcon className="arrow" />
            </Button>
            <Button href="#about" onClick={(event) => handleAnchorClick(event, '#about')}>
              {t.hero.about}
            </Button>
            <Button href="/resume/shx-dev-resume.pdf" download="Shahrizod_Ilxomov_Resume.pdf">
              {t.hero.resume}
              <DownloadIcon />
            </Button>
          </div>
          <div className="hero-links">
            <div className="hero-socials">
              {socials.map(({ href, label, Icon }) => (
                <a
                  key={label}
                  href={href}
                  aria-label={label}
                  title={label}
                  {...(href.startsWith('http')
                    ? { target: '_blank', rel: 'noreferrer noopener' }
                    : {})}
                >
                  <Icon aria-hidden="true" />
                </a>
              ))}
            </div>
            <div className="hero-tags">
              {t.hero.tags.map((tag) => (
                <span className="tag" key={tag}>
                  <i aria-hidden="true">{techMarks[tag] ?? tag.slice(0, 2)}</i>
                  <span>{tag}</span>
                </span>
              ))}
            </div>
          </div>
        </motion.div>

        <motion.aside
          className="hero-stats"
          initial={reducedMotion ? false : { opacity: 0, y: 26 }}
          animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="hero-personal-note">
            <BrandLogo size="md" />
            <div>
              <strong>Shahrizod</strong>
              <small>
                {
                  {
                    ru: 'Создаю продукты из Ташкента',
                    uz: 'Toshkentdan turib mahsulotlar yarataman',
                    en: 'Building products from Tashkent',
                  }[language]
                }
              </small>
            </div>
            <i aria-hidden="true" />
          </div>

          <div className="proof-grid">
            {t.hero.metrics.map(([value, label]) => (
              <div key={label}>
                <CounterValue value={value} locale={language} />
                <p>{label}</p>
              </div>
            ))}
          </div>
        </motion.aside>
      </div>
    </section>
  );
};
