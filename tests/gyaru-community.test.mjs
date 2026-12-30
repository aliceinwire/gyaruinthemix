import test from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { buildCommunity } from '../api/community-app.mjs';
import { Model } from '../public/community/model.js';

const origin = 'https://example.org';
const profile = {
  op: 'profile',
  name: 'りな',
  bio: 'ひとこと',
  theme: 'honey',
  sticker: 'star',
  extra: [['好きな色', 'ピンク']],
  picture: Model.portraits[1],
  version: 1,
};
const post = {
  op: 'post',
  body: '新宿',
  tags: ['ＤＪ部'],
  img: '',
  circle: '',
};
const png = async () =>
  'data:image/png;base64,' +
  (
    await sharp({
      create: { width: 700, height: 650, channels: 3, background: '#ff40ff' },
    })
      .withMetadata()
      .png()
      .toBuffer()
  ).toString('base64');

async function setup(t) {
  const directory = await mkdtemp(join(tmpdir(), 'gyaru-'));
  let app = await buildCommunity({ directory, origin });
  t.after(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  const restart = async (moderators = []) => {
    await app.close();
    app = await buildCommunity({
      directory,
      origin,
      moderators,
      requireExistingModerators: true,
    });
  };
  async function request(path, member, body, status = 200) {
    const r = await app.inject({
      method: body ? 'POST' : 'GET',
      url: path.startsWith('/') ? path : '/api/community/' + path,
      headers: { origin, ...(member ? { cookie: member.cookie } : {}) },
      payload: body,
    });
    assert.equal(r.statusCode, status, path + ' ' + (body?.op || ''));
    assert.match(r.headers['cache-control'], /no-store/);
    return r;
  }
  const action = async (u, data, status) =>
    (await request('action', u, data, status)).json();
  const state = async (u, params = 'home') =>
    (await request('state?view=' + params, u)).json();
  const register = async (handle) => {
    const password = randomBytes(24).toString('base64url');
    const r = await request('register', null, {
      handle,
      password,
      name: handle,
    });
    return {
      id: r.json().id,
      cookie: r.headers['set-cookie'].split(';')[0],
      password,
    };
  };
  return { app, state, request, action, register, restart };
}

test('portrait choices, decorations and Japanese tag handling', async () => {
  for (const asset of [
    ...Model.portraits,
    ...['puri', 'logo', ...Model.deco].map(Model.photo),
  ])
    await access(new URL('../public/community/' + asset, import.meta.url));
  assert.deepEqual(Model.tags('＃パラパラ #渋谷　#パラパラ、ネイル'), [
    'パラパラ',
    '渋谷',
    'ネイル',
  ]);
  assert.equal(Model.norm(' ＤＪ部 '), Model.norm('dj部'));
  assert.deepEqual(Model.tags('   ##'), []);
});

test('the service requires a secure origin, same-origin JSON writes and a valid session', async (t) => {
  await assert.rejects(
    buildCommunity({ directory: ':memory:', origin: 'http://example.org' }),
  );
  const { app, request } = await setup(t);
  await request('state', null, null, 401);
  await request('action', null, post, 401);
  for (const headers of [{}, { origin: 'https://other.example.org' }]) {
    const result = await app.inject({
      method: 'POST',
      url: '/api/community/register',
      headers,
      payload: {},
    });
    assert.equal(result.statusCode, 403);
  }
  const stale = await app.inject({
    method: 'POST',
    url: '/api/community/action',
    headers: { origin, 'x-community-member': '2' },
    payload: post,
  });
  assert.equal(stale.statusCode, 401);
  const badType = await app.inject({
    method: 'POST',
    url: '/api/community/login',
    headers: { origin, 'content-type': 'text/plain' },
    payload: '{}',
  });
  assert.equal(badType.statusCode, 415);
  assert.equal((await request('health')).json().status, 'ok');
});

test('session, profile, photos and album survive a server restart and account deletion clears them', async (t) => {
  const { state, register, request, action, restart } = await setup(t);
  const a = await register('ribbon'),
    b = await register('hibiscus');
  const img = await png();
  await action(a, { ...profile, picture: img });
  await action(a, profile, 409);
  const { id } = await action(a, { ...post, img, toAlbum: true });
  await action(b, { op: 'album', id, value: true });
  await restart([a.id]);
  const owner = await state(a, 'user&id=' + a.id);
  assert.equal(owner.account.moderator, true);
  assert.equal(owner.users[a.id].theme, profile.theme);
  assert.deepEqual(owner.users[a.id].extra, profile.extra);
  assert.deepEqual(owner.account.album, [id]);
  const avatar = owner.users[a.id].picture;
  const source = owner.posts[0].img;
  const bytes = await request(avatar, b);
  assert.equal(bytes.headers['content-type'], 'image/webp');
  const metadata = await sharp(bytes.rawPayload).metadata();
  assert.equal(metadata.width, 512);
  assert.equal(metadata.exif, undefined);
  await request(source, null, null, 401);
  const album = async () => (await state(b, 'user&id=' + b.id)).album;
  assert.equal((await album())[0].img, source);
  await action(a, { op: 'privacy', private: true });
  await request(source, b, null, 404);
  await request(avatar, b, null, 404);
  assert.deepEqual(await album(), []);
  const stranger = await state(b, 'user&id=' + a.id);
  assert.equal(stranger.users[a.id].locked, true);
  assert.equal(JSON.stringify(stranger).includes(profile.bio), false);
  await action(a, { op: 'privacy', private: false });
  await action(a, { op: 'block', uid: b.id, value: true });
  await request(source, b, null, 404);
  await request(avatar, b, null, 404);
  await action(a, { op: 'block', uid: b.id, value: false });
  await request(source, b);
  await request('delete-account', a, { password: a.password });
  await restart([a.id]);
  await request(source, b, null, 404);
  await request(avatar, b, null, 404);
  assert.deepEqual(await album(), []);
  const c = await register('ribbon');
  assert.ok(c.id > b.id);
  assert.equal((await state(c)).account.moderator, false);
  await assert.rejects(restart([c.id + 1]), /unissued/);
});

test('only validated uploads are accepted and replacing content removes its old media and album references', async (t) => {
  const { register, state, action, request } = await setup(t);
  const a = await register('diary'),
    b = await register('style');
  for (const img of [
    'https://example.org/img.jpg',
    'data:image/png;base64,AA==',
    'data:image/svg+xml;base64,PHN2Zy8+',
  ])
    await action(a, { ...post, img }, 400);
  await action(a, { ...profile, picture: 'images/other.webp' }, 400);
  await action(a, { ...post, tags: Array(11).fill('tag') }, 400);
  const img = await png();
  const { id } = await action(a, { ...post, img });
  const source = (await state(b)).posts[0].img;
  await action(b, { ...post, img: source }, 400);
  await action(b, { ...profile, picture: source }, 400);
  await action(b, { op: 'album', id, value: true, img: source });
  await action(a, { ...post, img, id, version: 1 });
  await action(a, { ...post, id, version: 1 }, 409);
  await request(source, a, null, 404);
  assert.deepEqual((await state(b)).account.album, []);
  await action(b, { op: 'album', id, value: true, img: source }, 409);
  const circle = {
    op: 'circle',
    name: 'Jewel',
    description: '新作',
    icon: img,
    theme: 'pink',
  };
  const { id: group } = await action(a, circle);
  const icon = (await state(b, 'circle&id=' + group)).circles[0].icon;
  await request(icon, b);
  await action(a, { ...circle, id: group, version: 1, icon: 'flower' });
  await request(icon, a, null, 404);
  await action(a, { ...circle, id: group, version: 1 }, 409);
});

test('feed pagination, search, tags and notifications respect viewer permissions', async (t) => {
  const { register, state, action } = await setup(t);
  const a = await register('glitter'),
    b = await register('heart');
  assert.deepEqual((await state(a)).posts, []);
  await action(a, { ...profile, style: '豹柄' });
  for (let n = 1; n <= 25; n++) await action(a, { ...post, body: String(n) });
  const home = await state(b);
  assert.equal(home.more, true);
  assert.equal(home.posts[0].body, '25');
  assert.equal((await state(b, 'home&page=2')).posts[0].body, '1');
  assert.deepEqual((await state(b, 'home&filter=following')).posts, []);
  await action(b, { op: 'follow', uid: a.id, value: true });
  assert.equal((await state(b, 'home&filter=following')).posts.length, 24);
  assert.deepEqual((await state(b, 'search&q=豹柄')).people, [a.id]);
  for (const view of ['tag&id=dj部', 'search&q=DJ部'])
    assert.equal((await state(b, view)).posts.length, 24);
  const { id } = home.posts[0];
  await action(b, { op: 'comment', id, body: 'nice' });
  assert.equal((await state(a)).notifications[0].post, id);
  await action(a, { op: 'block', uid: b.id, value: true });
  assert.deepEqual((await state(a)).notifications, []);
  assert.deepEqual((await state(b, 'post&id=' + id)).posts, []);
  assert.deepEqual((await state(b, 'search&q=DJ部')).posts, []);
  assert.deepEqual((await state(b, 'search&q=豹柄')).people, []);
});
