/**
 * Every element that is painted as liquid glass. glass.css lists the same
 * selectors for the material itself (clear body, rim light); GlassField uses
 * this list to give them the refracting rim as well.
 */
export const GLASS_SURFACES = [
  '.card',
  '.project-tabs',
  '.product-os',
  '.product-os-node',
  '.hero-stats',
  '.process-v2-route article',
  '.project-case-card',
  '.project-detail-card',
  '.about-v2-profile',
  '.timeline-v2-event-copy',
  '.timeline-v2-roadmap',
  '.contact-v2-path',
  '.beyond-card',
  '.contact-v2-channels',
  '.project-modal',
  '.language-menu',
  '.mobile-menu',
  '.tag',
  '.pill',
  '.hero-socials a',
  '.btn.ghost',
  '.back-to-top-core',
  '.brand-logo',
] as const;

export const GLASS_SELECTOR = GLASS_SURFACES.join(',');
