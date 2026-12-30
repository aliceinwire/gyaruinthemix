import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildCommunity } from '../api/community-app.mjs';

const origin = 'https://example.org';
const post = {
  op: 'post',
  body: '今日のコーデ',
  tags: ['ネイル'],
  img: '',
  circle: '',
};
const circle = {
  op: 'circle',
  theme: 'pink',
  name: 'ネイル部',
  description: '見せ合い',
  icon: 'flower',
};

async function members(t) {
  const app = await buildCommunity({
    directory: ':memory:',
    origin,
    moderators: [3],
  });
  t.after(() => app.close());
  const request = async (member, route, payload, status = 200) => {
    const response = await app.inject({
      url: route.startsWith('/') ? route : '/api/community/' + route,
      method: payload ? 'POST' : 'GET',
      headers: { origin, ...(member ? { cookie: member.cookie } : {}) },
      payload,
    });
    assert.equal(response.statusCode, status, route);
    return response;
  };
  async function register(handle) {
    const credentials = {
      handle,
      password: randomBytes(24).toString('base64url'),
    };
    const response = await request(null, 'register', {
      ...credentials,
      name: handle,
    });
    return {
      id: response.json().id,
      credentials,
      cookie: response.headers['set-cookie'].split(';')[0],
    };
  }
  const owner = await register('sun');
  const visitor = await register('moon');
  const staff = await register('stars');
  const act = async (member, payload, status) =>
    (await request(member, 'action', payload, status)).json();
  const report = (type, id, status, reason = '規約違反') =>
    act(visitor, { op: 'report', type, id: String(id), reason }, status);
  const queue = async () => (await request(staff, 'moderation')).json();
  const decide = (decision, id, status) =>
    request(
      staff,
      'moderate',
      decision === 'restore' ? { decision, uid: id } : { decision, id },
      status,
    );
  return { owner, visitor, staff, act, request, report, queue, decide };
}

test('report access, scope, duplicate checks and moderator role are enforced on the server', async (t) => {
  const { owner, visitor, staff, act, request, report, queue, decide } =
    await members(t);
  const { id } = await act(owner, post);
  await request(null, 'moderation', null, 401);
  await request(owner, 'moderation', null, 403);
  await request(visitor, 'moderate', { id: 1, decision: 'suspend' }, 403);
  await report('user', visitor.id, 403);
  await report('likes', id, 400);
  await report('post', id, 400, '   ');
  await report('post', id, 400, 'x'.repeat(501));
  await report('post', '0' + id, 400);
  await report('post', id);
  assert.equal((await report('post', id, 409)).error, 'duplicate_report');
  const { reports } = await queue();
  assert.equal(reports.length, 1);
  const first = reports[0];
  assert.equal(first.authorId, owner.id);
  assert.equal(first.author, 'sun');
  assert.equal(first.reporter, 'moon');
  assert.equal(first.target, id);
  assert.equal(first.text, '今日のコーデ #ネイル');
  assert.equal(first.reason, '規約違反');
  await decide('unknown', first.id, 400);
  await decide('dismiss', first.id);
  await decide('remove', first.id, 404);
  await report('post', id);
  await report('user', staff.id);
  const second = (await queue()).reports[1];
  await decide('suspend', second.id, 403);
  await decide('remove', second.id, 403);
  await decide('dismiss', second.id);
  assert.equal((await queue()).reports.length, 1);
});

test('invisible profiles can be reported by handle but hidden posts, conversations and blocked members cannot', async (t) => {
  const { owner, visitor, staff, act, report, queue } = await members(t);
  const group = await act(owner, circle);
  await act(staff, { op: 'join', id: group.id, value: true });
  const entry = await act(staff, { ...post, circle: group.id });
  const comment = await act(staff, {
    op: 'comment',
    id: entry.id,
    body: 'コメント',
  });
  const thread = await act(staff, {
    op: 'message',
    to: owner.id,
    body: 'ゲスブ',
    sticker: 'flower',
  });
  await act(owner, { op: 'privacy', private: true });
  await report('circle', group.id, 404);
  await report('post', entry.id, 404);
  await report('comment', comment.id, 404);
  await report('message', thread.id, 404);
  await report('user', owner.id);
  await act(owner, { op: 'block', uid: visitor.id, value: true });
  await report('user', owner.id, 404);
  assert.equal((await queue()).reports.length, 1);
});

test('reviewers can remove only live content and cannot sanction a missing subject', async (t) => {
  const { owner, visitor, act, request, report, queue, decide } =
    await members(t);
  const group = await act(owner, circle);
  const entry = await act(owner, { ...post, circle: group.id });
  const comment = await act(owner, {
    op: 'comment',
    id: entry.id,
    body: 'コメント',
  });
  const thread = await act(owner, {
    op: 'message',
    to: visitor.id,
    body: 'ゲスブ',
    sticker: 'star',
  });
  await report('comment', comment.id);
  await report('message', thread.id);
  await report('post', entry.id);
  await report('circle', group.id);
  const { reports } = await queue();
  assert.deepEqual(
    reports.map((r) => r.text),
    ['コメント', 'ゲスブ', '今日のコーデ #ネイル', 'ネイル部\n見せ合い'],
  );
  for (const r of reports) await decide('remove', r.id);
  const state = (
    await request(visitor, 'state?view=user&id=' + visitor.id)
  ).json();
  assert.deepEqual(state.book, []);
  assert.deepEqual(state.circles, []);
  assert.deepEqual(state.posts, []);
  const obsolete = await act(owner, post);
  await report('post', obsolete.id);
  await act(owner, { op: 'delete-post', id: obsolete.id });
  const [stale] = (await queue()).reports;
  assert.equal(stale.authorId, null);
  assert.equal(stale.text, '');
  await decide('suspend', stale.id, 404);
  await decide('remove', stale.id, 404);
  await decide('dismiss', stale.id);
  assert.deepEqual((await queue()).reports, []);
});

test('only the exact image under review can bypass normal visibility and only until the decision', async (t) => {
  const { owner, visitor, staff, act, request, report, queue, decide } =
    await members(t);
  const asset = await readFile(
    new URL('../public/community/images/av0.webp', import.meta.url),
  );
  const img = 'data:image/webp;base64,' + asset.toString('base64');
  const first = await act(owner, { ...post, img });
  await act(owner, { ...post, img });
  const { posts } = (await request(visitor, 'state')).json();
  const [other, image] = posts.map((p) => p.img);
  assert.notEqual(other, image);
  await report('post', first.id);
  await act(owner, { op: 'privacy', private: true });
  await request(visitor, image, null, 404);
  await request(staff, other, null, 404);
  const response = await request(staff, image);
  assert.equal(response.headers['content-type'], 'image/webp');
  assert.match(response.headers['cache-control'], /no-store/);
  const [item] = (await queue()).reports;
  assert.equal(item.image, image);
  await decide('dismiss', item.id);
  await request(staff, image, null, 404);
});

test('suspension hides a member and revokes every session even after restoration', async (t) => {
  const { owner, visitor, act, request, report, queue, decide } =
    await members(t);
  const session = await request(null, 'login', owner.credentials);
  const other = { cookie: session.headers['set-cookie'].split(';')[0] };
  await act(owner, post);
  await report('user', owner.id);
  const [item] = (await queue()).reports;
  await decide('suspend', item.id);
  assert.deepEqual((await queue()).suspended, [
    { id: owner.id, name: 'sun', handle: 'sun' },
  ]);
  assert.deepEqual((await request(visitor, 'state')).json().posts, []);
  await request(owner, 'state', null, 401);
  await request(null, 'login', owner.credentials, 401);
  await decide('restore', owner.id);
  await request(owner, 'state', null, 401);
  await request(other, 'state', null, 401);
  await request(null, 'login', owner.credentials);
  assert.deepEqual((await queue()).suspended, []);
  assert.equal((await request(visitor, 'state')).json().posts.length, 1);
});
