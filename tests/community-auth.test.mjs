import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { createAuth } from '../api/community-auth.mjs';

const origin = 'https://community.example';
const handle = 'sunny_123';
const password = randomBytes(20).toString('base64url');
const registration = { handle, name: 'ひまわり', password };
const cookieOf = (response) => response.headers['set-cookie'].split(';')[0];

async function fixture(t, filename = ':memory:') {
  const app = Fastify();
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA foreign_keys=ON');
  let now = Date.now();
  const auth = createAuth({
    db,
    origin,
    clock: () => now,
    deleteAccount: (id) =>
      db.prepare('DELETE FROM community_users WHERE id=?').run(id),
  });
  await app.register(rateLimit);
  auth.register(app);
  await app.ready();
  const close = async () => {
    if (!db.isOpen) return;
    await app.close();
    db.close();
  };
  t.after(close);
  const post = (route, payload, cookie, remoteAddress) =>
    app.inject({
      url: '/api/community/' + route,
      method: 'POST',
      payload,
      remoteAddress,
      headers: { origin, ...(cookie ? { cookie } : {}) },
    });
  return {
    db,
    auth,
    close,
    post,
    who: (cookie) => auth.userId({ headers: { cookie } }),
    advance: (ms) => {
      now += ms;
    },
  };
}

test('registration issues a secure session while storing only salted passwords and token hashes', async (t) => {
  const { db, post, who } = await fixture(t);
  const one = await post('register', registration);
  const two = await post('register', { ...registration, handle: 'moon' });
  assert.equal(one.statusCode, 200);
  const { id, recoveryCode } = one.json();
  assert.match(recoveryCode, /^[\w-]{32}$/);
  assert.match(one.headers['cache-control'], /no-store/);
  assert.match(
    one.headers['set-cookie'],
    /^__Host-gyaru_community=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=1209600$/,
  );
  const cookie = cookieOf(one);
  assert.equal(who(cookie), id);
  assert.equal(who('unrelated=1; ' + cookie), id);
  assert.equal(who(cookie + '; ' + cookie), null);
  assert.equal(who(cookie + '!'), null);
  assert.equal(who(undefined), null);
  assert.equal(who(cookieOf(two)), two.json().id);
  assert.notEqual(id, two.json().id);
  const [first, other] = db
    .prepare('SELECT * FROM community_users ORDER BY id')
    .all();
  assert.notDeepEqual(first.salt, other.salt);
  assert.notDeepEqual(first.password_hash, other.password_hash);
  assert.equal(first.password_hash.byteLength, 32);
  assert.equal(first.recovery_hash.byteLength, 32);
  assert.deepEqual(
    Buffer.from(first.recovery_hash),
    createHash('sha256').update(recoveryCode).digest(),
  );
  const session = db
    .prepare('SELECT hash FROM community_sessions WHERE user_id=?')
    .get(id);
  assert.deepEqual(
    Buffer.from(session.hash),
    createHash('sha256').update(cookie.split('=')[1]).digest(),
  );
});

test('strict credential fields, body size and route quota reject malformed signups', async (t) => {
  const { post, db } = await fixture(t);
  const malformed = [
    { handle: 'a/b' },
    { handle: 'too_long'.repeat(4) },
    { name: '   ' },
    { password: 'short' },
    { password: 'a'.repeat(129) },
    { suspended: 0 },
    { password: 22 },
    { handle: { handle } },
    { name: 'a\u0000b' },
    { password: ' '.repeat(16) },
  ];
  for (const [index, fields] of malformed.entries()) {
    const response = await post(
      'register',
      { ...registration, ...fields },
      null,
      '192.0.2.' + (index + 1),
    );
    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error, 'invalid_input');
  }
  assert.equal(
    (await post('register', { ...registration, name: 'x'.repeat(5000) }))
      .statusCode,
    413,
  );
  for (let i = 0; i < 4; i++)
    assert.equal((await post('register', {})).statusCode, 400);
  assert.equal((await post('register', registration)).statusCode, 429);
  assert.equal(db.prepare('SELECT count(*) n FROM community_users').get().n, 0);
});

test('parallel registration bounds worker use and enforces case-insensitive uniqueness', async (t) => {
  const { post, who } = await fixture(t);
  const attempts = await Promise.all(
    [handle, handle.toUpperCase(), handle].map((name) =>
      post('register', { ...registration, handle: name }),
    ),
  );
  assert.deepEqual(attempts.map((r) => r.statusCode).sort(), [200, 409, 429]);
  const limited = attempts.find((r) => r.statusCode === 429);
  assert.equal(limited.headers['retry-after'], '1');
  assert.equal(limited.json().error, 'rate_limited');
  const conflict = attempts.find((r) => r.statusCode === 409);
  assert.equal(conflict.json().error, 'handle_taken');
  assert.equal(conflict.headers['set-cookie'], undefined);
  const cookie = cookieOf(attempts.find((r) => r.statusCode === 200));
  for (const body of [
    { handle, password: password + '!' },
    { handle: 'no_one', password },
  ]) {
    const response = await post('login', body, cookie);
    assert.equal(response.statusCode, 401);
    assert.deepEqual(response.json(), { error: 'invalid_credentials' });
    assert.equal(response.headers['set-cookie'], undefined);
  }
  const login = await post(
    'login',
    { handle: handle.toUpperCase(), password },
    cookie,
  );
  assert.equal(who(cookie), null);
  assert.equal(who(cookieOf(login)), login.json().id);
});

test('password changes require current credentials, rotate recovery code and revoke other browsers', async (t) => {
  const { post, who } = await fixture(t);
  const first = await post('register', registration);
  const second = await post('login', { handle, password });
  const cookie = cookieOf(first);
  const newPassword = password + '2';
  const body = { password, newPassword };
  assert.equal((await post('password', body)).json().error, 'unauthorized');
  assert.equal(
    (await post('password', { ...body, password: newPassword }, cookie)).json()
      .error,
    'invalid_credentials',
  );
  const rotated = await post('password', body, cookie);
  assert.equal(rotated.statusCode, 200);
  assert.notEqual(rotated.json().recoveryCode, first.json().recoveryCode);
  assert.equal(who(cookie), null);
  assert.equal(who(cookieOf(second)), null);
  assert.equal(who(cookieOf(rotated)), first.json().id);
  assert.equal((await post('login', { handle, password })).statusCode, 401);
  assert.equal(
    (
      await post('recover', {
        handle,
        recoveryCode: first.json().recoveryCode,
        newPassword,
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (await post('login', { handle, password: newPassword })).statusCode,
    200,
  );
});

test('a recovery code is single-use even in a race and prior sessions cannot be replayed', async (t) => {
  const { post, who } = await fixture(t);
  const original = await post('register', registration);
  const { id, recoveryCode } = original.json();
  const request = { handle, recoveryCode, newPassword: password + '3' };
  const results = await Promise.all([
    post('recover', request),
    post('recover', request),
  ]);
  assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 401]);
  const result = results.find((r) => r.statusCode === 200);
  assert.notEqual(result.json().recoveryCode, recoveryCode);
  assert.equal(who(cookieOf(original)), null);
  assert.equal(who(cookieOf(result)), id);
  assert.equal((await post('recover', request)).statusCode, 401);
  assert.equal(
    (await post('login', { handle, password: request.newPassword })).statusCode,
    200,
  );
});

test('suspension immediately prevents sign-in, recovery and use of existing sessions', async (t) => {
  const { post, db, auth, who } = await fixture(t);
  const member = await post('register', registration);
  const { id, recoveryCode } = member.json();
  db.prepare('UPDATE community_users SET suspended=1 WHERE id=?').run(id);
  assert.equal(who(cookieOf(member)), null);
  assert.equal((await post('login', { handle, password })).statusCode, 401);
  assert.equal(
    (
      await post('recover', {
        handle,
        recoveryCode,
        newPassword: password + '2',
      })
    ).statusCode,
    401,
  );
  auth.revokeAll(id);
  db.prepare('UPDATE community_users SET suspended=0 WHERE id=?').run(id);
  assert.equal(who(cookieOf(member)), null);
});

test('deletion checks the password, cascades sessions and never reuses a retired ID', async (t) => {
  const { post, db, who } = await fixture(t);
  const member = await post('register', registration);
  const second = await post('login', { handle, password });
  const cookie = cookieOf(member);
  assert.equal((await post('delete-account', { password })).statusCode, 401);
  assert.equal(
    (await post('delete-account', { password: password + '!' }, cookie))
      .statusCode,
    401,
  );
  assert.equal(who(cookie), member.json().id);
  const response = await post('delete-account', { password }, cookie);
  assert.equal(response.statusCode, 200);
  assert.match(response.headers['set-cookie'], /Max-Age=0/);
  assert.equal(who(cookieOf(second)), null);
  assert.equal(
    db.prepare('SELECT count(*) n FROM community_sessions').get().n,
    0,
  );
  const next = await post('register', registration);
  assert.notEqual(next.json().id, member.json().id);
  assert.equal(who(cookie), null);
});

test('sessions survive a restart and expire independently of logout in a different browser', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'community-auth-'));
  const filename = join(dir, 'community.sqlite');
  try {
    const first = await fixture(t, filename);
    const member = await first.post('register', registration);
    const cookie = cookieOf(member);
    await first.close();
    const other = await fixture(t, filename);
    assert.equal(other.who(cookie), member.json().id);
    const another = await other.post('login', { handle, password });
    const response = await other.post('logout', {}, cookie);
    assert.match(response.headers['set-cookie'], /Max-Age=0/);
    assert.equal(other.who(cookie), null);
    assert.equal(other.who(cookieOf(another)), member.json().id);
    other.advance(14 * 86400000 + 1);
    assert.equal(other.who(cookieOf(another)), null);
    await other.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('signing in beyond the per-account session limit retires the oldest token', async (t) => {
  const { db, post, who } = await fixture(t);
  const original = await post('register', registration);
  const id = original.json().id;
  const insert = db.prepare(
    'INSERT INTO community_sessions(hash,user_id,expires) VALUES(?,?,?)',
  );
  for (let i = 0; i < 7; i++)
    insert.run(randomBytes(32), id, Date.now() + 86400000);
  assert.equal(who(cookieOf(original)), id);
  const latest = await post('login', { handle, password });
  assert.equal(who(cookieOf(original)), null);
  assert.equal(who(cookieOf(latest)), id);
  assert.equal(
    db
      .prepare('SELECT count(*) n FROM community_sessions WHERE user_id=?')
      .get(id).n,
    8,
  );
});
