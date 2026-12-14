import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Project } from '../data/projects';
import { useLanguage } from '../i18n';
import { SHEET_IMAGE_SIZES, imageSrcSet, imageThumb } from '../utils/images';
import { ArrowRightIcon, CloseIcon, ExternalLinkIcon } from './ui/Icons';
import { BrandLogo } from './ui/BrandLogo';

type ProjectModalLabels = {
  close: string;
  overview: string;
  gallery: readonly [string, string, string];
  result: string;
  stack: string;
  surface: string;
  business: string;
  role: string;
  delivered: string;
  openLive: string;
  inDevelopment: string;
  timeline: string;
  challenges: string;
  outcomes: string;
};

type ProjectModalProps = {
  project: Project | null;
  labels: ProjectModalLabels;
  onClose: () => void;
};

const ProductPreview = ({
  project,
  active,
  imageSource,
  previewLabel,
}: {
  project: Project;
  active: number;
  imageSource?: string;
  previewLabel: string;
}) => {
  const { language } = useLanguage();
  const [imageFailed, setImageFailed] = useState(false);
  const copy = {
    ru: {
      liveInterface: 'рабочий интерфейс',
      architecture: 'АРХИТЕКТУРА ПРОДУКТА',
      experience: 'ОПЫТ',
      product: 'ПРОДУКТ',
      system: 'СИСТЕМА',
      adminLive: 'АДМИН / В РАБОТЕ',
      productStatus: 'Статус продукта',
      productSurfaces: 'Интерфейсы продукта',
      coreModules: 'Основные модули',
      surface: 'ИНТЕРФЕЙС ПРОДУКТА',
      status: 'СТАТУС',
      activity: 'АКТИВНОСТЬ',
      active: 'АКТИВЕН',
      screenshotsSoon: 'Скриншоты скоро',
    },
    uz: {
      liveInterface: 'ishlaydigan interfeys',
      architecture: 'MAHSULOT ARXITEKTURASI',
      experience: 'TAJRIBA',
      product: 'MAHSULOT',
      system: 'TIZIM',
      adminLive: 'ADMIN / JONLI',
      productStatus: 'Mahsulot holati',
      productSurfaces: 'Mahsulot interfeyslari',
      coreModules: 'Asosiy modullar',
      surface: 'MAHSULOT INTERFEYSI',
      status: 'HOLAT',
      activity: 'FAOLLIK',
      active: 'FAOL',
      screenshotsSoon: 'Skrinshotlar tez orada',
    },
    en: {
      liveInterface: 'live interface',
      architecture: 'PRODUCT ARCHITECTURE',
      experience: 'EXPERIENCE',
      product: 'PRODUCT',
      system: 'SYSTEM',
      adminLive: 'ADMIN / LIVE',
      productStatus: 'Product status',
      productSurfaces: 'Product surfaces',
      coreModules: 'Core modules',
      surface: 'PRODUCT SURFACE',
      status: 'STATUS',
      activity: 'ACTIVITY',
      active: 'ACTIVE',
      screenshotsSoon: 'Screenshots coming soon',
    },
  }[language];
  const renderProjectMark = () =>
    project.title === 'SHX DEV' ? (
      <BrandLogo size="md" />
    ) : (
      project.title.slice(0, 2)
    );

  useEffect(() => {
    setImageFailed(false);
  }, [active, imageSource, project.title]);

  if (imageSource && !imageFailed) {
    return (
      <img
        className="showcase-live-shot is-gallery"
        src={imageSource}
        srcSet={imageSrcSet(imageSource)}
        sizes={SHEET_IMAGE_SIZES}
        decoding="async"
        onError={() => setImageFailed(true)}
        alt={`${project.title} — ${previewLabel}`}
      />
    );
  }

  if (!imageSource && !project.screenshot) {
    return (
      <div
        className="showcase-coming-soon"
        role="img"
        aria-label={`${project.title}: ${copy.screenshotsSoon}`}
      >
        <BrandLogo size="md" />
        <strong>{project.title}</strong>
        <span>{copy.screenshotsSoon}</span>
      </div>
    );
  }

  if (active === 0) {
    if (!project.screenshot || imageFailed) {
      return (
        <div className="showcase-ui" aria-hidden="true">
          <div className="showcase-sidebar">
            <span className="showcase-brand">{renderProjectMark()}</span>
            <i />
            <i />
            <i />
          </div>
          <div className="showcase-content">
            <div className="showcase-topbar">
              <span>{project.headline ?? project.meta}</span>
              <i />
            </div>
            <div className="showcase-hero-card">
              <small>{project.meta}</small>
              <strong>{project.metric ?? project.title}</strong>
              <span>{project.description}</span>
            </div>
            <div className="showcase-mini-grid">
              {project.products.slice(0, 3).map((item) => (
                <div key={item}>
                  <i />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    return (
      <img
        className="showcase-live-shot"
        src={project.screenshot}
        srcSet={imageSrcSet(project.screenshot)}
        sizes={SHEET_IMAGE_SIZES}
        decoding="async"
        alt={`${project.title} — ${copy.liveInterface}`}
      />
    );
  }

  if (active === 1) {
    return (
      <div className="showcase-flow" aria-hidden="true">
        {project.products.slice(0, 3).map((product, index) => (
          <div className="flow-step" key={product}>
            <span>0{index + 1}</span>
            <strong>{product}</strong>
          </div>
        ))}
        <div className="flow-line" />
      </div>
    );
  }

  if (active === 2) {
    return (
      <div className="showcase-system" aria-hidden="true">
        <div className="system-core">
          <BrandLogo size="lg" />
          <strong>{project.title}</strong>
        </div>
        {(project.stack ?? project.tags).slice(0, 5).map((item, index) => (
          <div className={`system-node system-node-${index + 1}`} key={item}>
            {item}
          </div>
        ))}
      </div>
    );
  }

  if (active === 3) {
    return (
      <div className="showcase-architecture" aria-hidden="true">
        <div className="architecture-heading">
          <span>{renderProjectMark()}</span>
          <div>
            <small>{copy.architecture}</small>
            <strong>{project.title}</strong>
          </div>
        </div>
        <div className="architecture-layers">
          <div>
            <small>01 / {copy.experience}</small>
            <strong>{project.headline ?? project.meta}</strong>
          </div>
          <i />
          <div>
            <small>02 / {copy.product}</small>
            <strong>{project.products.slice(0, 2).join(' · ')}</strong>
          </div>
          <i />
          <div>
            <small>03 / {copy.system}</small>
            <strong>{(project.stack ?? project.tags).slice(0, 3).join(' · ')}</strong>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="showcase-admin" aria-hidden="true">
      <div className="showcase-admin-bar">
        <div>
          <span>{renderProjectMark()}</span>
          <strong>{project.title}</strong>
        </div>
        <small>{copy.adminLive}</small>
      </div>
      <div className="showcase-admin-metrics">
        {(
          project.stats ?? [
            [project.metric ?? 'LIVE', copy.productStatus],
            [String(project.products.length), copy.productSurfaces],
            [String(project.tags.length), copy.coreModules],
          ]
        )
          .slice(0, 3)
          .map(([value, label]) => (
            <div key={`${value}-${label}`}>
              <small>{label}</small>
              <strong>{value}</strong>
              <i />
            </div>
          ))}
      </div>
      <div className="showcase-admin-table">
        <div className="showcase-admin-table-head">
          <span>{copy.surface}</span>
          <span>{copy.status}</span>
          <span>{copy.activity}</span>
        </div>
        {project.products.slice(0, 4).map((item, index) => (
          <div className="showcase-admin-row" key={item}>
            <span>
              <i>{String(index + 1).padStart(2, '0')}</i>
              {item}
            </span>
            <strong>{copy.active}</strong>
            <span>
              <i style={{ width: `${84 - index * 13}%` }} />
            </span>
          </div>
        ))}
      </div>
      <div className="showcase-admin-footer">
        {(project.stack ?? project.tags).slice(0, 4).map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>
    </div>
  );
};

const PreviewThumbnail = ({
  source,
  label,
  index,
  active,
  onSelect,
}: {
  source?: string;
  label: string;
  index: number;
  active: boolean;
  onSelect: () => void;
}) => {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [source]);

  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      aria-label={label}
      className={active ? 'active' : ''}
      onClick={onSelect}
    >
      {!imageFailed && source ? (
        <img
          src={imageThumb(source)}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <span className="showcase-thumbnail-fallback" aria-hidden="true">
          {String(index + 1).padStart(2, '0')}
        </span>
      )}
      <span className="showcase-thumbnail-index" aria-hidden="true">
        {String(index + 1).padStart(2, '0')}
      </span>
    </button>
  );
};

export const ProjectModal = ({ project, labels, onClose }: ProjectModalProps) => {
  const { language, t } = useLanguage();
  // The sheet header names the group the project sits in, in the same words as the tabs.
  const categoryLabels: Record<string, string> = {
    'Main Projects': t.projects.main,
    'SHX Ecosystem': t.projects.ecosystem,
    'Experimental & Entertainment': t.projects.experiments,
  };
  const [activePreview, setActivePreview] = useState(0);
  const reducedMotion = useReducedMotion();
  const titleId = useId();
  const descriptionId = useId();
  const modalRef = useRef<HTMLElement>(null);
  const fallbackLabels = {
    ru: {
      surfaces: 'Интерфейсы продукта',
      areas: 'Ключевые области',
      inDevelopment: 'В РАЗРАБОТКЕ',
      status: 'Статус',
      preview: 'Превью',
      focus: 'Фокус проекта',
      liveProduct: 'Доступен онлайн',
      liveDescription: 'Откройте рабочий продукт в новой вкладке.',
      conceptDescription: 'Проект находится на стадии разработки концепции.',
      previous: 'Предыдущее изображение',
      next: 'Следующее изображение',
      galleryNames: ['Обзор продукта', 'Основной сценарий', 'Интерфейсы', 'Оплата и архитектура'],
    },
    uz: {
      surfaces: 'Mahsulot interfeyslari',
      areas: 'Asosiy yo‘nalishlar',
      inDevelopment: 'ISHLAB CHIQILMOQDA',
      status: 'Holat',
      preview: 'Ko‘rinish',
      focus: 'Loyiha yo‘nalishi',
      liveProduct: 'Onlayn mavjud',
      liveDescription: 'Ishlayotgan mahsulotni yangi oynada oching.',
      conceptDescription: 'Loyiha konsepsiya ishlab chiqish bosqichida.',
      previous: 'Oldingi tasvir',
      next: 'Keyingi tasvir',
      galleryNames: ['Mahsulot sharhi', 'Asosiy ssenariy', 'Interfeyslar', 'To‘lov va arxitektura'],
    },
    en: {
      surfaces: 'Product surfaces',
      areas: 'Core areas',
      inDevelopment: 'IN DEV',
      status: 'Status',
      preview: 'Preview',
      focus: 'Project focus',
      liveProduct: 'Available online',
      liveDescription: 'Open the live product in a new tab.',
      conceptDescription: 'This project is currently in concept development.',
      previous: 'Previous image',
      next: 'Next image',
      galleryNames: [
        'Product overview',
        'Core experience',
        'Product surfaces',
        'Payments and architecture',
      ],
    },
  }[language];
  const previewSources = useMemo(
    () =>
      project
        ? [project.screenshot, ...(project.gallery ?? [])].filter((source): source is string =>
            Boolean(source),
          )
        : [],
    [project],
  );
  const previewCount = Math.max(previewSources.length, 1);
  const previewLabels = Array.from(
    { length: previewCount },
    (_, index) => fallbackLabels.galleryNames[index] ?? `${fallbackLabels.preview} ${index + 1}`,
  );
  const hasPreviewMedia = previewSources.length > 0;
  const modalStats =
    project?.stats ??
    (project
      ? [
          [String(project.products.length), fallbackLabels.surfaces],
          [String(project.tags.length), fallbackLabels.areas],
          [fallbackLabels.inDevelopment, fallbackLabels.status],
        ]
      : []);
  const detailBlocks = project
    ? project.roles?.length
      ? [
          { label: labels.role, items: project.roles, variant: 'tags' },
          {
            label: labels.delivered,
            items: project.delivered?.length ? project.delivered : project.products,
            variant: 'list',
          },
          {
            label: labels.stack,
            items: project.stack?.length ? project.stack : project.tags,
            variant: 'tags',
          },
        ]
      : [
          { label: labels.surface, items: project.products, variant: 'list' },
          {
            label: labels.business,
            items: project.monetization?.length
              ? project.monetization
              : [fallbackLabels.inDevelopment],
            variant: 'list',
          },
          { label: fallbackLabels.focus, items: project.tags, variant: 'tags' },
        ]
    : [];

  const showPrevious = useCallback(() => {
    setActivePreview((current) => (current - 1 + previewCount) % previewCount);
  }, [previewCount]);

  const showNext = useCallback(() => {
    setActivePreview((current) => (current + 1) % previewCount);
  }, [previewCount]);

  useEffect(() => {
    if (!project) return;

    setActivePreview(0);
    // Warm the carousel, but with the same candidate the visible <img> will pick (sizes and srcset
    // first, then src), so a phone fetches the 960px copies and not four full-size originals.
    previewSources.forEach((source) => {
      const image = new Image();
      image.sizes = SHEET_IMAGE_SIZES;
      image.srcset = imageSrcSet(source) ?? '';
      image.src = source;
    });
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const backgroundElements = Array.from(document.body.children)
      .filter((element) => !element.classList.contains('project-modal-backdrop'))
      .map((element) => {
        const htmlElement = element as HTMLElement;
        const state = {
          element: htmlElement,
          inert: htmlElement.inert,
          ariaHidden: htmlElement.getAttribute('aria-hidden'),
        };
        htmlElement.inert = true;
        htmlElement.setAttribute('aria-hidden', 'true');
        return state;
      });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (previewCount > 1 && event.key === 'ArrowLeft') showPrevious();
      if (previewCount > 1 && event.key === 'ArrowRight') showNext();

      if (event.key === 'Tab' && modalRef.current) {
        const focusable = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((element) => !element.hidden && element.offsetParent !== null);
        const first = focusable[0];
        const last = focusable.at(-1);
        if (!first || !last) return;

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      backgroundElements.forEach(({ element, inert, ariaHidden }) => {
        element.inert = inert;
        if (ariaHidden === null) element.removeAttribute('aria-hidden');
        else element.setAttribute('aria-hidden', ariaHidden);
      });
    };
  }, [project, onClose, previewCount, previewSources, showNext, showPrevious]);

  return createPortal(
    <AnimatePresence>
      {project ? (
        <motion.div
          className="project-modal-backdrop"
          initial={reducedMotion ? false : { opacity: 0, backdropFilter: 'blur(0px)' }}
          animate={{ opacity: 1, backdropFilter: 'blur(18px)' }}
          exit={{ opacity: 0, backdropFilter: 'blur(0px)' }}
          transition={{ duration: 0.35 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.section
            ref={modalRef}
            className="project-modal"
            data-theme={project.theme ?? 'violet'}
            layoutId={`project-${project.title}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            initial={reducedMotion ? false : { opacity: 0, y: 36, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.94 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="project-modal-header">
              <div>
                <span className="project-modal-kicker">{categoryLabels[project.category] ?? project.category}</span>
                <h2 id={titleId}>{project.title}</h2>
              </div>
              <button
                className="project-modal-close"
                type="button"
                onClick={onClose}
                aria-label={labels.close}
                autoFocus
              >
                <CloseIcon />
              </button>
            </div>

            <div className="project-modal-layout">
              <div className="project-showcase">
                <div className="showcase-window">
                  <div className="showcase-window-bar">
                    <span />
                    <span />
                    <span />
                    <small>
                      {String(activePreview + 1).padStart(2, '0')} /{' '}
                      {String(previewCount).padStart(2, '0')} · {previewLabels[activePreview]}
                    </small>
                  </div>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      className="showcase-slide"
                      key={activePreview}
                      initial={reducedMotion ? false : { opacity: 0, x: 34, scale: 0.985 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      exit={{ opacity: 0, x: -28, scale: 0.985 }}
                      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                      drag={reducedMotion ? false : 'x'}
                      dragListener={previewCount > 1}
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.12}
                      onDragEnd={(_, info) => {
                        if (info.offset.x < -55 || info.velocity.x < -450) showNext();
                        if (info.offset.x > 55 || info.velocity.x > 450) showPrevious();
                      }}
                    >
                      <ProductPreview
                        project={project}
                        active={activePreview}
                        imageSource={previewSources[activePreview]}
                        previewLabel={previewLabels[activePreview]}
                      />
                    </motion.div>
                  </AnimatePresence>

                  {previewCount > 1 ? (
                    <>
                      <button
                        className="showcase-carousel-arrow is-previous"
                        type="button"
                        onClick={showPrevious}
                        aria-label={`${fallbackLabels.previous}: ${previewLabels[(activePreview - 1 + previewCount) % previewCount]}`}
                      >
                        <ArrowRightIcon />
                      </button>
                      <button
                        className="showcase-carousel-arrow is-next"
                        type="button"
                        onClick={showNext}
                        aria-label={`${fallbackLabels.next}: ${previewLabels[(activePreview + 1) % previewCount]}`}
                      >
                        <ArrowRightIcon />
                      </button>
                    </>
                  ) : null}
                </div>
                {hasPreviewMedia ? (
                  <div className="showcase-thumbnails" role="tablist" aria-label={labels.overview}>
                    {previewLabels.map((label, index) => (
                      <PreviewThumbnail
                        source={previewSources[index]}
                        label={label}
                        index={index}
                        active={activePreview === index}
                        onSelect={() => setActivePreview(index)}
                        key={label}
                      />
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="project-modal-info">
                <div className="project-modal-intro">
                  <span className="project-modal-eyebrow">{project.meta}</span>
                  <h3>{project.headline ?? project.title}</h3>
                  <p id={descriptionId}>{project.description}</p>
                </div>

                {modalStats.length ? (
                  <div className="modal-result-grid" aria-label={labels.result}>
                    {modalStats.map(([value, label]) => (
                      <div key={`${value}-${label}`}>
                        <strong>{value}</strong>
                        <span>{label}</span>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div className="project-detail-grid">
                  {detailBlocks.map((block, blockIndex) => (
                    <section
                      className={`project-detail-card${blockIndex === 0 ? ' is-accent' : ''}`}
                      key={block.label}
                    >
                      <span>{block.label}</span>
                      {block.variant === 'tags' ? (
                        <div className="project-detail-tags">
                          {block.items.map((item) => (
                            <i key={item}>{item}</i>
                          ))}
                        </div>
                      ) : (
                        <ul>
                          {block.items.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ))}
                </div>

                {project.timeline?.length ||
                project.challenges?.length ||
                project.outcomes?.length ? (
                  <div className="project-case-study">
                    {project.timeline?.length ? (
                      <section className="project-case-card is-timeline">
                        <span>{labels.timeline}</span>
                        <ol>
                          {project.timeline.map(([stage, item]) => (
                            <li key={`${stage}-${item}`}>
                              <strong>{stage}</strong>
                              <p>{item}</p>
                            </li>
                          ))}
                        </ol>
                      </section>
                    ) : null}
                    {project.challenges?.length ? (
                      <section className="project-case-card">
                        <span>{labels.challenges}</span>
                        <ul>
                          {project.challenges.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </section>
                    ) : null}
                    {project.outcomes?.length ? (
                      <section className="project-case-card is-outcomes">
                        <span>{labels.outcomes}</span>
                        <ul>
                          {project.outcomes.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </section>
                    ) : null}
                  </div>
                ) : null}

                <div className="project-modal-cta">
                  <div>
                    <span>{project.href ? fallbackLabels.liveProduct : fallbackLabels.status}</span>
                    <p>
                      {project.href
                        ? fallbackLabels.liveDescription
                        : fallbackLabels.conceptDescription}
                    </p>
                  </div>
                  {project.href ? (
                    <a
                      className="project-live-link"
                      href={project.href}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {labels.openLive}
                      <ExternalLinkIcon />
                    </a>
                  ) : (
                    <span className="project-live-link is-disabled">{labels.inDevelopment}</span>
                  )}
                </div>
              </div>
            </div>
          </motion.section>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
};
