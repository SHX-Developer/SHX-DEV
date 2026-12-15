import { motion, useReducedMotion } from 'framer-motion';
import type { ComponentType, CSSProperties, SVGProps } from 'react';
import { AnimatedSection } from '../components/ui/AnimatedSection';
import {
  ExternalLinkIcon,
  InstagramIcon,
  SendIcon,
  YouTubeIcon,
} from '../components/ui/Icons';
import { Scramble } from '../components/ui/Scramble';
import { channels } from '../data/channels';
import type { ChannelId } from '../data/channels';
import { useLanguage } from '../i18n';

type Stat = [value: string, label: string];

type Item = {
  id: ChannelId;
  platform: string;
  name: string;
  description: string;
  stats?: Stat[];
};

type Category = {
  id: 'music' | 'gaming';
  label: string;
  note: string;
  items: Item[];
};

type Copy = {
  eyebrow: string;
  title: string;
  accent: string;
  lead: string;
  summary: Stat[];
  categories: Category[];
  interestsLabel: string;
  interests: string[];
  note: string;
  open: string;
};

const copy: Record<'ru' | 'uz' | 'en', Copy> = {
  en: {
    eyebrow: 'Beyond Engineering / Personal world',
    title: 'More than',
    accent: 'an engineer.',
    lead: 'Music, gaming, science and creativity. Different interests, one endless curiosity.',
    summary: [
      ['25K+', 'Subscribers'],
      ['10M+', 'Music listens'],
      ['Weekly', 'New videos'],
    ],
    categories: [
      {
        id: 'music',
        label: 'Music',
        note: 'Releases, community and the creative process',
        items: [
          {
            id: 'music',
            platform: 'YouTube',
            name: 'ShaHriX Music',
            description: 'Music, atmosphere and emotions through sound.',
            stats: [
              ['20K+', 'Subscribers'],
              ['10M+', 'Listens'],
            ],
          },
          {
            id: 'instagram',
            platform: 'Instagram',
            name: '@shahrixmusic',
            description: 'Music updates, behind the scenes and creative moments.',
          },
          {
            id: 'telegram',
            platform: 'Telegram · Channel',
            name: 'SHX | MUSIC',
            description: 'Official channel: my tracks, experiments and music news.',
          },
          {
            id: 'bot',
            platform: 'Telegram · Bot',
            name: 'SHX MUSIC BOT',
            description: 'The official ShaHriX music bot, right inside Telegram.',
          },
          {
            id: 'remixes',
            platform: 'Telegram · Channel',
            name: 'SHX | REMIXES',
            description: 'Space for my music remixes: hear familiar tracks in a new way.',
          },
        ],
      },
      {
        id: 'gaming',
        label: 'Gaming',
        note: 'My favorite game and a weekly release rhythm',
        items: [
          {
            id: 'gd',
            platform: 'YouTube',
            name: 'ShaHriX GD',
            description: 'Geometry Dash: personal challenges and completions every week.',
            stats: [
              ['5K+', 'Subscribers'],
              ['Weekly', 'New videos'],
            ],
          },
        ],
      },
    ],
    interestsLabel: 'Always curious about',
    interests: ['Music', 'Gaming', 'Science', 'Creativity'],
    note: 'Audience building, release cadence and long-term consistency — the same habits I bring to every product.',
    open: 'Open',
  },
  ru: {
    eyebrow: 'За пределами кода / Личный мир',
    title: 'Больше, чем',
    accent: 'инженер.',
    lead: 'Музыка, игры, наука и творчество. Разные интересы — одно бесконечное любопытство.',
    summary: [
      ['25K+', 'Подписчиков'],
      ['10M+', 'Прослушиваний'],
      ['Weekly', 'Новые видео'],
    ],
    categories: [
      {
        id: 'music',
        label: 'Музыка',
        note: 'Релизы, сообщество и творческий процесс',
        items: [
          {
            id: 'music',
            platform: 'YouTube',
            name: 'ShaHriX Music',
            description: 'Музыка, атмосфера и эмоции через звук.',
            stats: [
              ['20K+', 'Подписчиков'],
              ['10M+', 'Прослушиваний'],
            ],
          },
          {
            id: 'instagram',
            platform: 'Instagram',
            name: '@shahrixmusic',
            description: 'Музыкальные новости, закулисье и творческие моменты.',
          },
          {
            id: 'telegram',
            platform: 'Telegram · Канал',
            name: 'SHX | MUSIC',
            description: 'Официальный канал: мои треки, эксперименты и музыкальные новости.',
          },
          {
            id: 'bot',
            platform: 'Telegram · Бот',
            name: 'SHX MUSIC BOT',
            description: 'Официальный музыкальный бот ShaHriX прямо в Telegram.',
          },
          {
            id: 'remixes',
            platform: 'Telegram · Канал',
            name: 'SHX | REMIXES',
            description: 'Пространство моих музыкальных ремиксов: знакомая музыка по-новому.',
          },
        ],
      },
      {
        id: 'gaming',
        label: 'Игры',
        note: 'Любимая игра и еженедельный ритм релизов',
        items: [
          {
            id: 'gd',
            platform: 'YouTube',
            name: 'ShaHriX GD',
            description: 'Geometry Dash: личные челленджи и прохождения каждую неделю.',
            stats: [
              ['5K+', 'Подписчиков'],
              ['Weekly', 'Новые видео'],
            ],
          },
        ],
      },
    ],
    interestsLabel: 'Всегда интересно',
    interests: ['Музыка', 'Игры', 'Наука', 'Творчество'],
    note: 'Рост аудитории, регулярные релизы и долгая последовательность — те же привычки, с которыми я делаю каждый продукт.',
    open: 'Открыть',
  },
  uz: {
    eyebrow: 'Koddan tashqari / Shaxsiy dunyo',
    title: 'Muhandisdan',
    accent: 'ko‘proq.',
    lead: 'Musiqa, o‘yinlar, fan va ijod. Turli qiziqishlar — bitta cheksiz qiziquvchanlik.',
    summary: [
      ['25K+', 'Obunachilar'],
      ['10M+', 'Tinglashlar'],
      ['Weekly', 'Yangi videolar'],
    ],
    categories: [
      {
        id: 'music',
        label: 'Musiqa',
        note: 'Relizlar, hamjamiyat va ijodiy jarayon',
        items: [
          {
            id: 'music',
            platform: 'YouTube',
            name: 'ShaHriX Music',
            description: 'Musiqa, kayfiyat va tovush orqali his-tuyg‘ular.',
            stats: [
              ['20K+', 'Obunachilar'],
              ['10M+', 'Tinglashlar'],
            ],
          },
          {
            id: 'instagram',
            platform: 'Instagram',
            name: '@shahrixmusic',
            description: 'Musiqa yangiliklari, sahna ortidagi lahzalar va ijod.',
          },
          {
            id: 'telegram',
            platform: 'Telegram · Kanal',
            name: 'SHX | MUSIC',
            description: 'Rasmiy kanal: treklarim, tajribalar va musiqa yangiliklari.',
          },
          {
            id: 'bot',
            platform: 'Telegram · Bot',
            name: 'SHX MUSIC BOT',
            description: 'ShaHriX’ning rasmiy musiqa boti, to‘g‘ridan-to‘g‘ri Telegramda.',
          },
          {
            id: 'remixes',
            platform: 'Telegram · Kanal',
            name: 'SHX | REMIXES',
            description: 'Musiqiy remikslarim maskani: tanish musiqani yangicha eshiting.',
          },
        ],
      },
      {
        id: 'gaming',
        label: 'O‘yinlar',
        note: 'Sevimli o‘yin va haftalik relizlar ritmi',
        items: [
          {
            id: 'gd',
            platform: 'YouTube',
            name: 'ShaHriX GD',
            description: 'Geometry Dash: shaxsiy chellenjlar va har haftalik o‘tishlar.',
            stats: [
              ['5K+', 'Obunachilar'],
              ['Weekly', 'Yangi videolar'],
            ],
          },
        ],
      },
    ],
    interestsLabel: 'Doim qiziqtiradi',
    interests: ['Musiqa', 'O‘yinlar', 'Fan', 'Ijod'],
    note: 'Auditoriya o‘sishi, muntazam relizlar va uzoq muddatli izchillik — har bir mahsulotda qo‘llaydigan odatlarim.',
    open: 'Ochish',
  },
};

const platformIcon = (platform: string): ComponentType<SVGProps<SVGSVGElement>> => {
  if (platform.startsWith('YouTube')) return YouTubeIcon;
  if (platform.startsWith('Instagram')) return InstagramIcon;
  return SendIcon;
};

export const BeyondSection = () => {
  const { language } = useLanguage();
  const reducedMotion = useReducedMotion();
  const c = copy[language];

  return (
    <AnimatedSection id="beyond" className="beyond-v2">
      <div className="beyond-v2-head">
        <div>
          <span className="eyebrow">
            <Scramble text={c.eyebrow} />
          </span>
          <h2 className="section-title">
            {c.title}
            <br />
            <em>{c.accent}</em>
          </h2>
          <p className="beyond-v2-lead">{c.lead}</p>
        </div>

        <dl className="beyond-v2-summary">
          {c.summary.map(([value, label]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="beyond-v2-categories">
        {c.categories.map((category, categoryIndex) => (
          <motion.div
            className={`beyond-cat is-${category.id}`}
            initial={reducedMotion ? false : { opacity: 0, y: 22 }}
            whileInView={reducedMotion ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.65, delay: categoryIndex * 0.06, ease: [0.22, 1, 0.36, 1] }}
            key={category.id}
          >
            <header className="beyond-cat-head">
              <span>{String(categoryIndex + 1).padStart(2, '0')}</span>
              <h3>{category.label}</h3>
              <p>{category.note}</p>
            </header>

            <div className="beyond-cat-grid">
              {category.items.map((item, index) => {
                const meta = channels[item.id];
                const Icon = platformIcon(item.platform);
                const featured = Boolean(item.stats);

                return (
                  <a
                    className={`beyond-card${featured ? ' is-featured' : ''}`}
                    style={
                      meta.banner
                        ? ({ '--banner': `url(${meta.banner})` } as CSSProperties)
                        : undefined
                    }
                    href={meta.href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${c.open}: ${item.name}`}
                    key={item.id}
                    data-index={index}
                  >
                    {meta.banner ? <span className="beyond-card-banner" aria-hidden="true" /> : null}

                    <img
                      className="beyond-card-avatar"
                      src={meta.avatar}
                      alt=""
                      width={72}
                      height={72}
                      loading="lazy"
                      decoding="async"
                    />

                    <div className="beyond-card-text">
                      <small>
                        <Icon aria-hidden="true" />
                        {item.platform}
                      </small>
                      <h4>{item.name}</h4>
                      <p>{item.description}</p>
                    </div>

                    {item.stats ? (
                      <dl className="beyond-card-stats">
                        {item.stats.map(([value, label]) => (
                          <div key={label}>
                            <dd>{value}</dd>
                            <dt>{label}</dt>
                          </div>
                        ))}
                      </dl>
                    ) : null}

                    <ExternalLinkIcon className="beyond-card-arrow" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          </motion.div>
        ))}
      </div>

      <div className="beyond-v2-foot">
        <div className="beyond-v2-interests">
          <small>{c.interestsLabel}</small>
          <div>
            {c.interests.map((interest) => (
              <span className="tag" key={interest}>
                {interest}
              </span>
            ))}
          </div>
        </div>
        <p>{c.note}</p>
      </div>
    </AnimatedSection>
  );
};
