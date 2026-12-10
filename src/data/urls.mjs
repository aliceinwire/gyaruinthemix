import { localizePath } from './i18n.mjs';
// Public metadata is fixed at build time. API SITE_URL remains deployment-specific.
export const siteOrigin = 'https://gyaruinthemix.com';

// Checkout returns, game-only streaming rules, the sandbox and errors stay unindexed.
export const defaultPublicPaths = [
  '/',
  '/about/',
  '/music/',
  '/podcast/',
  '/playlist/',
  '/live/',
  '/news/',
  '/fanclub/',
  '/shop/',
  '/contact/',
  '/legal/',
  '/privacy/',
];

export const localizedPublicPaths = [
  ...defaultPublicPaths,
  ...defaultPublicPaths.map((path) => localizePath(path, 'en')),
];

// The arcade serves its language options from one shared URL.
export const publicPaths = [...localizedPublicPaths, '/game/'];

export const gameEntryPath = (locale) =>
  locale === 'en' ? '/game/?lang=en' : '/game/';

export const canonicalUrl = (path) => new URL(path, siteOrigin).href;
