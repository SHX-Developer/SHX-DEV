/**
 * Personal channels shown in the "Beyond Engineering" section.
 * Images live in public/channels (avatars and banners taken from the channels themselves).
 */
export type ChannelId = 'music' | 'telegram' | 'bot' | 'remixes' | 'instagram' | 'gd';

export type ChannelMeta = {
  href: string;
  avatar: string;
  banner?: string;
};

export const channels: Record<ChannelId, ChannelMeta> = {
  music: {
    href: 'https://www.youtube.com/@shahrixmusic',
    avatar: '/channels/music-avatar.webp',
    banner: '/channels/music-banner.webp',
  },
  telegram: {
    href: 'https://t.me/ShaHriX_Music',
    avatar: '/channels/tg-avatar.webp',
  },
  bot: {
    href: 'https://t.me/ShaHriXMusicBot',
    avatar: '/channels/bot-avatar.webp',
  },
  remixes: {
    href: 'https://t.me/SHXRemixes',
    avatar: '/channels/remixes-avatar.webp',
  },
  instagram: {
    href: 'https://www.instagram.com/shahrixmusic/',
    avatar: '/channels/ig-avatar.webp',
  },
  gd: {
    href: 'https://www.youtube.com/@ShaHriXGD',
    avatar: '/channels/gd-avatar.webp',
    banner: '/channels/gd-banner.webp',
  },
};
