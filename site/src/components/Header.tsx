import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { Language } from '../i18n';
import { useLanguage } from '../i18n';
import { scrollToSection } from '../utils/scroll';
import { useFx } from '../hooks/useFx';
import { useLiquidGlass } from '../hooks/useLiquidGlass';
import { EffectsPicker } from './EffectsPicker';
import { BrandLogo } from './ui/BrandLogo';

const languages: Array<{
  value: Language;
  flag: string;
  label: string;
  disabled?: boolean;
}> = [
  { value: 'ru', flag: '🇷🇺', label: 'Русский' },
  { value: 'uz', flag: '🇺🇿', label: 'O‘zbekcha' },
  { value: 'en', flag: '🇺🇸', label: 'English' },
];

export const Header = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [mobileMenuTop, setMobileMenuTop] = useState(80);
  const [isLanguageOpen, setIsLanguageOpen] = useState(false);
  const [activeHref, setActiveHref] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const languageButtonRef = useRef<HTMLButtonElement>(null);
  const languageRef = useRef<HTMLDivElement>(null);
  const { language, setLanguage, t } = useLanguage();
  const languageMenuLabel = {
    ru: 'Язык интерфейса',
    uz: 'Interfeys tili',
    en: 'Interface language',
  }[language];
  const soonLabel = {
    ru: 'Скоро',
    uz: 'Tez orada',
    en: 'Soon',
  }[language];

  // Same edge width / strength as the CYBER DONATE storefront header (GLASS_EDGE 20, GLASS_SCALE 44).
  const { profile } = useFx();
  const refracts = profile.refraction !== 'none';
  useLiquidGlass(innerRef, { radius: 'full', bezel: 20, strength: 44 }, refracts);
  useLiquidGlass(burgerRef, { radius: 'full', bezel: 16, strength: 34 }, refracts);
  useLiquidGlass(languageButtonRef, { radius: 'full', bezel: 16, strength: 34 }, refracts);

  useEffect(() => {
    const clearActiveAtTop = () => {
      if (window.scrollY < 180) setActiveHref(null);
      setIsScrolled(window.scrollY > 12);
    };

    clearActiveAtTop();

    window.addEventListener('scroll', clearActiveAtTop, { passive: true });
    return () => window.removeEventListener('scroll', clearActiveAtTop);
  }, []);

  useEffect(() => {
    const sections = t.header.nav
      .map((link) => document.querySelector<HTMLElement>(link.href))
      .filter((section): section is HTMLElement => Boolean(section));

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntry = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

        if (visibleEntry) setActiveHref(`#${visibleEntry.target.id}`);
      },
      {
        rootMargin: '-24% 0px -62% 0px',
        threshold: [0, 0.08, 0.2],
      },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [t.header.nav]);

  useEffect(() => {
    if (!isOpen) return;

    const updateMobileMenuPosition = () => {
      const headerBottom = headerRef.current?.getBoundingClientRect().bottom;
      if (headerBottom !== undefined) setMobileMenuTop(Math.round(headerBottom + 10));
    };

    updateMobileMenuPosition();
    window.addEventListener('resize', updateMobileMenuPosition);
    window.addEventListener('scroll', updateMobileMenuPosition, { passive: true });
    return () => {
      window.removeEventListener('resize', updateMobileMenuPosition);
      window.removeEventListener('scroll', updateMobileMenuPosition);
    };
  }, [isOpen]);

  useEffect(() => {
    document.documentElement.classList.toggle('menu-open', isOpen);
    if (!isOpen) return;

    const closeOnDesktop = () => {
      if (window.innerWidth >= 900) setIsOpen(false);
    };
    window.addEventListener('resize', closeOnDesktop);
    return () => {
      window.removeEventListener('resize', closeOnDesktop);
      document.documentElement.classList.remove('menu-open');
    };
  }, [isOpen]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setIsLanguageOpen(false);
      }
    };

    const closeLanguageMenu = (event: PointerEvent) => {
      if (
        isLanguageOpen &&
        languageRef.current &&
        event.target instanceof Node &&
        !languageRef.current.contains(event.target)
      ) {
        setIsLanguageOpen(false);
      }
    };

    window.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeLanguageMenu);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeLanguageMenu);
    };
  }, [isLanguageOpen]);

  const closeAndScroll = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    event.preventDefault();
    setActiveHref(href === '#top' ? null : href);

    if (isOpen) {
      setIsOpen(false);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => scrollToSection(href)));
      return;
    }

    scrollToSection(href);
  };

  const handleHeaderLight = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--gl', '1');
    event.currentTarget.style.setProperty('--gx', `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty('--gy', `${event.clientY - rect.top}px`);
  };

  const resetHeaderLight = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.setProperty('--gl', '0');
  };

  const chooseLanguage = (nextLanguage: Language) => {
    setLanguage(nextLanguage);
    setIsLanguageOpen(false);
  };

  return (
    <header className={`nav${isScrolled ? ' is-scrolled' : ''}${isOpen ? ' is-open' : ''}`} ref={headerRef}>
      <div
        className="nav-inner"
        ref={innerRef}
        onPointerMove={handleHeaderLight}
        onPointerLeave={resetHeaderLight}
      >
        <a className="brand" href="#top" onClick={(event) => closeAndScroll(event, '#top')}>
          <BrandLogo size="sm" />
          <span className="brand-name">
            SHX<span>DEV</span>
          </span>
        </a>

        <nav className="nav-links" aria-label={t.header.primaryNav}>
          <LayoutGroup id="primary-nav">
            {t.header.nav.map((link) => {
              const isActive = activeHref === link.href;
              return (
                <a
                  className={`nav-link${isActive ? ' is-active' : ''}`}
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={(event) => closeAndScroll(event, link.href)}
                >
                  {isActive ? (
                    <motion.span
                      className="nav-pill"
                      layoutId="nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="nav-link-label">{link.label}</span>
                </a>
              );
            })}
          </LayoutGroup>
        </nav>

        <div className="nav-actions">
          <EffectsPicker />
          <div className="language-picker" ref={languageRef}>
            <button
              className="language-toggle"
              ref={languageButtonRef}
              type="button"
              aria-label={t.header.languageLabel}
              aria-expanded={isLanguageOpen}
              aria-haspopup="menu"
              onClick={() => {
                setIsOpen(false);
                setIsLanguageOpen((value) => !value);
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M3 12h18M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7-3.9-5.7-3.9-9S9.4 5.7 12 3Z" />
              </svg>
              <strong>{language.toUpperCase()}</strong>
            </button>

            <AnimatePresence>
              {isLanguageOpen ? (
                <motion.div
                  className="language-menu"
                  role="menu"
                  initial={{ opacity: 0, scale: 0.94, y: -6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: -4 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                >
                  <span className="language-menu-label">{languageMenuLabel}</span>
                  {languages.map((item) => {
                    const isSelected = item.value === language;
                    return (
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        disabled={item.disabled}
                        className={isSelected ? 'is-selected' : ''}
                        onClick={() => {
                          if (!item.disabled) chooseLanguage(item.value);
                        }}
                        key={item.value}
                      >
                        <span className="language-flag" aria-hidden="true">
                          {item.flag}
                        </span>
                        <span>{item.label}</span>
                        {item.disabled ? (
                          <small>{soonLabel}</small>
                        ) : (
                          <i aria-hidden="true">{isSelected ? '✓' : ''}</i>
                        )}
                      </button>
                    );
                  })}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <a
            className="nav-cta"
            href="#contact"
            onClick={(event) => closeAndScroll(event, '#contact')}
          >
            {t.header.cta}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </a>

          <button
            className="menu-toggle"
            ref={burgerRef}
            type="button"
            aria-expanded={isOpen}
            aria-controls="mobile-navigation"
            aria-label={isOpen ? t.header.menuClose : t.header.menu}
            onClick={() => {
              setIsLanguageOpen(false);
              setIsOpen((value) => !value);
            }}
          >
            <span />
            <span />
          </button>
        </div>
      </div>

      {createPortal(
        <AnimatePresence>
          {isOpen ? (
            <>
              <motion.div
                className="mobile-scrim"
                key="scrim"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
                onClick={() => setIsOpen(false)}
                aria-hidden="true"
              />
              <motion.nav
                className="mobile-menu"
                key="menu"
                id="mobile-navigation"
                style={{ top: mobileMenuTop }}
                initial={{ opacity: 0, scale: 0.94, y: -14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -8 }}
                transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                aria-label={t.header.mobileNav}
              >
                {t.header.nav.map((link, index) => (
                  <a
                    className={activeHref === link.href ? 'is-active' : ''}
                    key={link.href}
                    href={link.href}
                    onClick={(event) => closeAndScroll(event, link.href)}
                  >
                    <span className="mobile-menu-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="mobile-menu-label">{link.label}</span>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </a>
                ))}
                <a
                  className="mobile-menu-cta"
                  href="#contact"
                  onClick={(event) => closeAndScroll(event, '#contact')}
                >
                  {t.header.cta}
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </a>
              </motion.nav>
            </>
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </header>
  );
};
