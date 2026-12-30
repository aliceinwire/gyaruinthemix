import { buildCommunity } from './community-app.mjs';

import sharp from 'sharp';
sharp.cache(false);
sharp.concurrency(1);
process.umask(0o077);
const app = await buildCommunity({
  directory: process.env.STATE_DIR || './state',
  origin: process.env.SITE_URL,
  moderators: (process.env.COMMUNITY_MODERATORS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  requireExistingModerators: true,
});
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => app.close());
await app.listen({
  port: 3002,
  host: process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1',
});
