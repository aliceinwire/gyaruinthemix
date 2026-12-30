import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import sharp from 'sharp';
import { createAuth } from './community-auth.mjs';
import {
  openCommunity,
  initCommunity,
  scope,
  transaction,
  fail,
  deny,
  missing,
  integer,
} from './community-db.mjs';
import { act } from './community-actions.mjs';
import { readState } from './community-state.mjs';
import { moderation, moderate, reviewPhoto } from './community-moderation.mjs';

const prefix = '/api/community/';
async function encodePhoto(uri, large) {
  const match = /^data:image\/(jpeg|webp|png);base64,/.exec(uri);
  if (!match || uri.length > 1900000) fail();
  const data = Buffer.from(uri.slice(match[0].length), 'base64');
  if (!data.length || data.toString('base64') !== uri.slice(match[0].length))
    fail();
  try {
    const input = sharp(data, { limitInputPixels: 4194304, failOn: 'warning' });
    const info = await input.metadata();
    if (info.format !== match[1] || info.pages > 1) fail();
    const size = large ? 1440 : 512;
    return await input
      .rotate()
      .resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    fail();
  }
}

function photoData(ctx, path, isModerator) {
  const visible = ctx.get(
    `SELECT 1 FROM visible_users WHERE picture=?
    UNION ALL SELECT 1 FROM visible_posts WHERE img=?
    UNION ALL SELECT 1 FROM visible_circles WHERE icon=? LIMIT 1`,
    path,
    path,
    path,
  );
  if (!visible && !(isModerator && reviewPhoto(ctx, path))) missing();
  return (
    ctx.get('SELECT data FROM photos WHERE path=?', path)?.data || missing()
  );
}

export async function buildCommunity({
  directory,
  origin,
  moderators = [],
  requireExistingModerators = false,
}) {
  const site = new URL(origin);
  if (
    (site.protocol !== 'https:' &&
      !(
        site.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(site.hostname)
      )) ||
    site.username ||
    site.password ||
    site.pathname !== '/' ||
    site.search ||
    site.hash
  )
    throw new Error('Invalid community origin');
  const roles = new Set(moderators.map(integer));
  const app = Fastify({ bodyLimit: 2 * 1024 * 1024, requestTimeout: 30000 });
  const db = openCommunity(directory);
  const auth = createAuth({
    db,
    origin,
    deleteAccount(id) {
      transaction(db, () =>
        db.prepare('DELETE FROM community_users WHERE id=?').run(id),
      );
    },
  });
  initCommunity(db);
  if (requireExistingModerators) {
    // AUTOINCREMENT never reuses a deleted account's ID. Retired IDs are safe
    // to ignore, but an unissued ID could give the next registrant privileges.
    const last =
      db
        .prepare("SELECT seq FROM sqlite_sequence WHERE name='community_users'")
        .get()?.seq ?? 0;
    if ([...roles].some((uid) => uid > last)) {
      db.close();
      throw new Error('COMMUNITY_MODERATORS contains an unissued member ID');
    }
  }
  app.addHook('onClose', async () => db.close());
  app.addHook('onRequest', async (request, reply) => {
    reply.headers({
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    if (request.method === 'POST') {
      if (request.headers.origin !== site.origin) deny();
      // A sign-in from another tab must not redirect an open draft to a different account.
      const expected = request.headers['x-community-member'];
      if (expected !== undefined && String(auth.userId(request)) !== expected)
        fail('unauthorized', 401);
      if (
        request.headers['content-type']?.split(';')[0].trim().toLowerCase() !==
        'application/json'
      )
        fail('invalid_input', 415);
    }
  });
  app.setErrorHandler((err, request, reply) => {
    const status = err.statusCode || 500;
    if (status >= 500)
      console.error(
        'Community request failed',
        request.id,
        err.code || err.name,
      );
    return reply.code(status).send({
      error:
        err.communityCode ||
        (status === 429
          ? 'rate_limited'
          : status >= 500
            ? 'unavailable'
            : 'invalid_input'),
    });
  });
  await app.register(rateLimit, {
    max: 240,
    timeWindow: '1 minute',
    keyGenerator: (req) => req.headers['x-store-client-ip'] || req.ip,
  });
  auth.register(app);
  const viewer = (request, staff = false) => {
    const id = auth.userId(request);
    if (!id) fail('unauthorized', 401);
    if (staff && !roles.has(id)) deny();
    return scope(db, id);
  };
  const body = (request) => {
    if (
      !request.body ||
      typeof request.body !== 'object' ||
      Array.isArray(request.body)
    )
      fail();
    return request.body;
  };
  app.get(prefix + 'health', { config: { rateLimit: false } }, async () => {
    db.prepare('SELECT 1 FROM profiles LIMIT 1').get();
    return { status: 'ok' };
  });
  app.get(prefix + 'state', async (request) => {
    const ctx = viewer(request);
    return readState(ctx, request.query, roles.has(ctx.id));
  });
  app.get(
    prefix + 'photos/:id',
    { config: { rateLimit: { max: 900 } } },
    async (request, reply) => {
      const ctx = viewer(request);
      const data = photoData(
        ctx,
        prefix + 'photos/' + request.params.id,
        roles.has(ctx.id),
      );
      return reply.type('image/webp').send(Buffer.from(data));
    },
  );
  let encoding = 0;
  app.post(
    prefix + 'action',
    { config: { rateLimit: { max: 90 } } },
    async (request) => {
      const ctx = viewer(request);
      const b = body(request);
      const source =
        b.op === 'profile'
          ? b.picture
          : b.op === 'circle'
            ? b.icon
            : b.op === 'post'
              ? b.img
              : null;
      let photo;
      if (typeof source === 'string' && source.startsWith('data:')) {
        if (encoding >= 1) fail('rate_limited', 429);
        encoding++;
        try {
          photo = await encodePhoto(source, b.op === 'post');
        } finally {
          encoding--;
        }
        if (auth.userId(request) !== ctx.id) fail('unauthorized', 401);
      }
      return transaction(db, () => act(ctx, b, photo));
    },
  );
  app.get(prefix + 'moderation', async (request) =>
    moderation(viewer(request, true)),
  );
  app.post(prefix + 'moderate', { bodyLimit: 4096 }, async (request) => {
    const ctx = viewer(request, true);
    return transaction(db, () =>
      moderate(ctx, body(request), roles, auth.revokeAll),
    );
  });
  return app;
}
