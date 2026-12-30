import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { transaction } from './community-db.mjs';

const derive = promisify(scrypt);
const digest = (value) => createHash('sha256').update(value).digest();
const sessionSeconds = 14 * 86400;
const loginFields = ['handle', 'password'];
const badCredentials = (reply) =>
  reply.code(401).send({ error: 'invalid_credentials' });
const busy = (reply, seconds) =>
  reply
    .header('Retry-After', seconds)
    .code(429)
    .send({ error: 'rate_limited' });

function validInput(body, fields) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).length !== fields.length
  )
    return false;
  for (const key of fields) {
    const value = body[key];
    if (typeof value !== 'string' || !value.isWellFormed()) return false;
    if (key === 'name') {
      if (!value.trim() || value.trim().length > 24 || /\p{Cc}/u.test(value))
        return false;
    } else if (key === 'handle') {
      if (!/^[a-zA-Z0-9_.]{3,24}$/.test(value)) return false;
    } else if (key === 'recoveryCode') {
      if (!/^[A-Za-z0-9_-]{32}$/.test(value)) return false;
    } else {
      const length = [...value].length;
      if (!value.trim() || length < 12 || length > 128) return false;
    }
  }
  return true;
}

// Each derivation uses 16 MiB of working memory off the event loop.
const passwordHash = (password, salt) =>
  derive(password, salt, 32, {
    N: 16384,
    r: 8,
    p: 5,
    maxmem: 24 * 1024 * 1024,
  });

async function newCredentials(password) {
  const salt = randomBytes(16);
  const hash = await passwordHash(password, salt);
  const recoveryCode = randomBytes(24).toString('base64url');
  return { salt, hash, recoveryCode };
}

export function createAuth({ db, origin, deleteAccount, clock = Date.now }) {
  const secure = new URL(origin).protocol === 'https:';
  const cookieName = secure ? '__Host-gyaru_community' : 'gyaru_community';
  const dummySalt = randomBytes(16);
  db.exec(`
    CREATE TABLE IF NOT EXISTS community_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      handle TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      suspended INTEGER NOT NULL DEFAULT 0,
      created INTEGER NOT NULL,
      salt BLOB NOT NULL,
      password_hash BLOB NOT NULL,
      recovery_hash BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS community_sessions (
      hash BLOB PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS community_sessions_user ON community_sessions(user_id);
    CREATE INDEX IF NOT EXISTS community_sessions_expiry ON community_sessions(expires);
  `);

  function sessionHash(request) {
    const cookies = (request.headers.cookie || '')
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.startsWith(cookieName + '='));
    if (cookies.length !== 1) return null;
    const token = cookies[0].slice(cookieName.length + 1);
    return /^[a-zA-Z0-9_-]{43}$/.test(token) ? digest(token) : null;
  }

  function userId(request) {
    const hash = sessionHash(request);
    if (!hash) return null;
    return (
      db
        .prepare(
          `SELECT u.id FROM community_sessions s
      JOIN community_users u ON u.id=s.user_id
      WHERE s.hash=? AND s.expires>? AND u.suspended=0`,
        )
        .get(hash, clock())?.id ?? null
    );
  }

  function revokeAll(id) {
    db.prepare('DELETE FROM community_sessions WHERE user_id=?').run(id);
  }

  function revokeCurrent(request) {
    const hash = sessionHash(request);
    if (hash)
      db.prepare('DELETE FROM community_sessions WHERE hash=?').run(hash);
  }

  function setCookie(reply, token = '') {
    reply.header(
      'Set-Cookie',
      `${cookieName}=${token}; Path=/; HttpOnly;${secure ? ' Secure;' : ''} SameSite=Strict; Max-Age=${token ? sessionSeconds : 0}`,
    );
  }

  // Commit account changes, revocations and new sessions together. No transaction
  // stays open while a password is being derived in the worker pool.
  function signIn(request, reply, apply) {
    const token = randomBytes(32).toString('base64url');
    const now = clock();
    const id = transaction(db, () => {
      const uid = apply();
      if (!uid) return null;
      revokeCurrent(request);
      db.prepare('DELETE FROM community_sessions WHERE expires<=?').run(now);
      db.prepare(
        `DELETE FROM community_sessions WHERE rowid IN (
          SELECT rowid FROM community_sessions WHERE user_id=? ORDER BY rowid DESC LIMIT -1 OFFSET 7
        )`,
      ).run(uid);
      db.prepare(
        'INSERT INTO community_sessions (hash,user_id,expires) VALUES (?,?,?)',
      ).run(digest(token), uid, now + sessionSeconds * 1000);
      return uid;
    });
    if (id) setCookie(reply, token);
    return id;
  }

  async function checkPassword(user, password) {
    const hash = await passwordHash(password, user?.salt || dummySalt);
    return user && timingSafeEqual(hash, user.password_hash);
  }

  async function rotate(request, reply, user, recovering) {
    const { salt, hash, recoveryCode } = await newCredentials(
      request.body.newPassword,
    );
    const id = signIn(request, reply, () => {
      if (!recovering && userId(request) !== user.id) return null;
      // The old salt changes with every rotation. Recheck it under the write
      // lock so exactly one concurrent recovery/password change can succeed.
      const result = db
        .prepare(
          `UPDATE community_users SET salt=?, password_hash=?, recovery_hash=?
        WHERE id=? AND salt=? AND suspended=0`,
        )
        .run(salt, hash, digest(recoveryCode), user.id, user.salt);
      if (!result.changes) return null;
      revokeAll(user.id);
      return user.id;
    });
    return id ? { recoveryCode } : badCredentials(reply);
  }

  function register(app) {
    let running = 0;
    const loginQuota = app.createRateLimit({
      max: 20,
      timeWindow: '5 minutes',
      keyGenerator: (request) => request.body.handle.toLowerCase(),
    });
    function post(name, max, fields, action) {
      app.post(
        '/api/community/' + name,
        {
          bodyLimit: 4096,
          config: { rateLimit: { max, timeWindow: '1 minute' } },
        },
        async (request, reply) => {
          reply.header('Cache-Control', 'private, no-store');
          if (!validInput(request.body, fields))
            return reply.code(400).send({ error: 'invalid_input' });
          if (name === 'logout') return action(request, reply);
          if (running >= 2) return busy(reply, 1);
          running++;
          try {
            return await action(request, reply);
          } finally {
            running--;
          }
        },
      );
    }

    post('register', 5, [...loginFields, 'name'], async (request, reply) => {
      const { handle, name, password } = request.body;
      const { salt, hash, recoveryCode } = await newCredentials(password);
      const id = signIn(
        request,
        reply,
        () =>
          db
            .prepare(
              `INSERT INTO community_users
        (handle,name,created,salt,password_hash,recovery_hash) VALUES (?,?,?,?,?,?)
        ON CONFLICT(handle) DO NOTHING RETURNING id`,
            )
            .get(
              handle.toLowerCase(),
              name.trim(),
              clock(),
              salt,
              hash,
              digest(recoveryCode),
            )?.id,
      );
      return id
        ? { id, recoveryCode }
        : reply.code(409).send({ error: 'handle_taken' });
    });

    post('login', 10, loginFields, async (request, reply) => {
      const limit = await loginQuota(request);
      if (limit.isExceeded) return busy(reply, limit.ttlInSeconds);
      const { handle, password } = request.body;
      const user = db
        .prepare(
          'SELECT id, salt, password_hash FROM community_users WHERE handle=? AND suspended=0',
        )
        .get(handle.toLowerCase());
      if (!(await checkPassword(user, password))) return badCredentials(reply);
      const id = signIn(
        request,
        reply,
        () =>
          db
            .prepare(
              'SELECT id FROM community_users WHERE id=? AND salt=? AND suspended=0',
            )
            .get(user.id, user.salt)?.id,
      );
      return id ? { id } : badCredentials(reply);
    });

    post('logout', 30, [], (request, reply) => {
      revokeCurrent(request);
      setCookie(reply);
      return { ok: true };
    });

    post(
      'recover',
      5,
      ['handle', 'recoveryCode', 'newPassword'],
      async (request, reply) => {
        const { handle, recoveryCode } = request.body;
        const user = db
          .prepare(
            'SELECT id, salt, recovery_hash FROM community_users WHERE handle=? AND suspended=0',
          )
          .get(handle.toLowerCase());
        if (!user || !timingSafeEqual(user.recovery_hash, digest(recoveryCode)))
          return badCredentials(reply);
        return rotate(request, reply, user, true);
      },
    );

    async function reauthenticate(request, reply) {
      const id = userId(request);
      if (!id) {
        reply.code(401).send({ error: 'unauthorized' });
        return null;
      }
      const user = db
        .prepare(
          'SELECT id, salt, password_hash FROM community_users WHERE id=?',
        )
        .get(id);
      if (
        !(await checkPassword(user, request.body.password)) ||
        userId(request) !== id
      ) {
        badCredentials(reply);
        return null;
      }
      return user;
    }

    post('password', 5, ['password', 'newPassword'], async (request, reply) => {
      const user = await reauthenticate(request, reply);
      if (user) return rotate(request, reply, user, false);
    });

    post('delete-account', 5, ['password'], async (request, reply) => {
      const user = await reauthenticate(request, reply);
      if (!user) return;
      deleteAccount(user.id);
      setCookie(reply);
      return { ok: true };
    });
  }
  return { register, userId, revokeAll };
}
