import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { buildCommunity } from '../api/community-app.mjs';

const origin = 'https://example.org';
const circle = {
  name: 'ネイル部',
  description: '新作の見せ合い',
  icon: 'flower',
  theme: 'pink',
};
const entry = { body: '今日のネイル', tags: ['ネイル'], img: '', circle: '' };
const message = { body: 'また来るね', sticker: 'flower' };

async function members(t) {
  const app = await buildCommunity({
    directory: ':memory:',
    origin,
    moderators: [3],
  });
  t.after(() => app.close());
  const request = (route, member, payload) =>
    app.inject({
      url: '/api/community/' + route,
      method: payload ? 'POST' : 'GET',
      headers: { origin, ...(member ? { cookie: member.cookie } : {}) },
      payload,
    });
  async function register(handle) {
    const password = randomBytes(24).toString('base64url');
    const response = await request('register', null, {
      handle,
      name: handle,
      password,
    });
    assert.equal(response.statusCode, 200);
    return {
      id: response.json().id,
      cookie: response.headers['set-cookie'].split(';')[0],
      password,
    };
  }
  async function act(member, op, fields, status = 200) {
    const response = await request('action', member, { op, ...fields });
    assert.equal(response.statusCode, status, op + ' ' + response.body);
    if (status === 200) assert.equal(response.json().ok, true);
    return response.json().id;
  }
  async function state(member, view = 'home', id) {
    const response = await request(
      'state?view=' + view + (id ? '&id=' + id : ''),
      member,
    );
    assert.equal(response.statusCode, 200, response.body);
    const data = response.json();
    assert.equal(data.current, member.id);
    return data;
  }
  const owner = await register('sunny');
  const visitor = await register('moon');
  return { owner, visitor, register, state, act, request };
}

test('private profiles enforce pending, rejected and approved follow requests on reads and writes', async (t) => {
  const { owner, visitor, state, act } = await members(t);
  const id = await act(owner, 'post', entry);
  const uid = owner.id;
  await act(owner, 'privacy', { private: true });
  await act(visitor, 'follow', { uid, value: true });
  const pending = await state(owner);
  assert.deepEqual(
    pending.account.requests.map((r) => r.id),
    [visitor.id],
  );
  assert.deepEqual(pending.account.followers, []);
  assert.deepEqual((await state(visitor)).posts, []);
  await act(visitor, 'like', { id, value: true }, 404);
  await act(visitor, 'comment', { id, body: 'ネイルいいね' }, 404);
  await act(visitor, 'message', { ...message, to: uid }, 404);
  await act(visitor, 'request', { uid, approve: true }, 404);
  await act(owner, 'request', { uid: visitor.id, approve: false });
  assert.deepEqual((await state(owner)).account.requests, []);
  await act(visitor, 'follow', { uid, value: true });
  await act(owner, 'request', { uid: visitor.id, approve: true });
  const permitted = await state(visitor, 'user', uid);
  assert.deepEqual(permitted.account.following, [uid]);
  assert.deepEqual((await state(owner)).account.followers, [visitor.id]);
  assert.equal(permitted.posts[0].body, entry.body);
  await act(visitor, 'save', { id, value: true });
  await act(owner, 'remove-follower', { uid: visitor.id });
  assert.deepEqual((await state(visitor)).account.following, []);
  await act(visitor, 'follow', { uid, value: true });
  await act(visitor, 'follow', { uid, value: false });
  assert.deepEqual((await state(owner)).account.requests, []);
  assert.deepEqual((await state(visitor, 'saved')).posts, []);
  await act(visitor, 'like', { id, value: true }, 404);
});

test('post ownership, private saves, idempotent likes and comment removal are enforced across sessions', async (t) => {
  const { owner, visitor, act, state, register } = await members(t);
  const third = await register('stars');
  await act(null, 'post', entry, 401);
  const id = await act(owner, 'post', entry);
  const comment = await act(visitor, 'comment', { id, body: 'いいね' });
  await act(visitor, 'delete-post', { id }, 404);
  await act(third, 'delete-comment', { id: comment }, 404);
  await act(visitor, 'like', { id, value: true });
  await act(visitor, 'like', { id, value: true });
  await act(visitor, 'save', { id, value: true });
  const [post] = (await state(owner)).posts;
  assert.equal(post.uid, owner.id);
  assert.equal(post.hearts, 1);
  assert.equal(post.liked, false);
  assert.equal(post.saved, false);
  assert.equal(post.comments[0].id, comment);
  assert.equal(post.comments[0].uid, visitor.id);
  const [saved] = (await state(visitor, 'saved')).posts;
  assert.equal(saved.id, id);
  assert.equal(saved.saved, true);
  assert.equal(saved.liked, true);
  await act(owner, 'delete-comment', { id: comment });
  await act(visitor, 'like', { id, value: false });
  const [updated] = (await state(visitor)).posts;
  assert.equal(updated.hearts, 0);
  assert.deepEqual(updated.comments, []);
  await act(owner, 'delete-post', { id });
  assert.deepEqual((await state(visitor, 'saved')).posts, []);
});

test('only members can post to a circle and only its owner can dissolve it', async (t) => {
  const { owner, visitor, act, state } = await members(t);
  const id = await act(owner, 'circle', circle);
  const post = { ...entry, circle: id };
  await act(visitor, 'circle', { ...circle, name: ' ネイル部 ' }, 409);
  await act(visitor, 'post', post, 403);
  await act(owner, 'join', { id, value: false }, 403);
  await act(visitor, 'join', { id, value: true });
  const postId = await act(visitor, 'post', post);
  await act(visitor, 'dissolve', { id }, 404);
  const joined = await state(visitor, 'circle', id);
  assert.ok(joined.account.joined.includes(id));
  const group = joined.circles.find((c) => c.id === id);
  assert.equal(group.owner, owner.id);
  assert.equal(group.size, 2);
  assert.deepEqual(new Set(group.members), new Set([owner.id, visitor.id]));
  assert.equal(joined.posts[0].id, postId);
  await act(visitor, 'join', { id, value: false });
  await act(visitor, 'post', post, 403);
  await act(owner, 'dissolve', { id });
  assert.deepEqual((await state(visitor)).posts, []);
  assert.deepEqual((await state(owner)).account.joined, []);
  await act(visitor, 'join', { id, value: true }, 404);
});

test('guestbook threads restrict replies and deletion to participants, visits require opt-in', async (t) => {
  const { owner, visitor, act, state, register } = await members(t);
  const third = await register('stars');
  const uid = owner.id;
  const parent = await act(visitor, 'message', { ...message, to: uid });
  const reply = { ...message, to: uid, parent, body: 'ありがとう' };
  await act(third, 'message', reply, 403);
  await act(third, 'delete-message', { id: parent }, 404);
  await act(owner, 'message', reply);
  const [thread] = (await state(visitor, 'user', uid)).book;
  assert.equal(thread.id, parent);
  assert.equal(thread.from, visitor.id);
  assert.equal(thread.replies[0].body, reply.body);
  await act(visitor, 'delete-message', { id: parent });
  assert.deepEqual((await state(owner, 'user', uid)).book, []);
  await act(visitor, 'visit', { uid });
  assert.deepEqual((await state(owner, 'visits')).visits, []);
  await act(visitor, 'tracks', { value: true });
  await act(visitor, 'visit', { uid });
  await act(visitor, 'visit', { uid });
  const { visits } = await state(owner, 'visits');
  assert.equal(visits.length, 1);
  assert.equal(visits[0].from, visitor.id);
  assert.equal(visits[0].to, uid);
  assert.deepEqual((await state(third, 'visits')).visits, []);
  await act(visitor, 'erase', { uid });
  assert.deepEqual((await state(owner, 'visits')).visits, []);
});

test('blocking severs relationships in both directions and prevents direct interaction', async (t) => {
  const { owner, visitor, act, state } = await members(t);
  const id = await act(owner, 'circle', circle);
  const post = await act(owner, 'post', entry);
  await act(visitor, 'join', { id, value: true });
  for (const [member, other] of [
    [owner, visitor],
    [visitor, owner],
  ]) {
    await act(member, 'follow', { uid: other.id, value: true });
    await act(member, 'tracks', { value: true });
    await act(member, 'visit', { uid: other.id });
  }
  await act(owner, 'block', { uid: visitor.id, value: true });
  for (const [member, other] of [
    [owner, visitor],
    [visitor, owner],
  ]) {
    const { account, users } = await state(member);
    assert.equal(users[other.id], undefined);
    assert.deepEqual(account.following, []);
    assert.deepEqual(account.followers, []);
    await act(member, 'message', { ...message, to: other.id }, 404);
    await act(member, 'follow', { uid: other.id, value: true }, 404);
  }
  await act(visitor, 'join', { id, value: true }, 404);
  await act(visitor, 'like', { id: post, value: true }, 404);
  await act(owner, 'block', { uid: visitor.id, value: false });
  assert.deepEqual((await state(visitor)).account.joined, []);
  assert.deepEqual((await state(owner, 'visits')).visits, []);
  assert.deepEqual((await state(visitor)).account.following, []);
});

test('account deletion removes authored and dependent content while retaining unrelated posts', async (t) => {
  const { owner, visitor, act, state, request } = await members(t);
  const id = await act(owner, 'circle', circle);
  await act(visitor, 'join', { id, value: true });
  await act(visitor, 'post', { ...entry, circle: id });
  const independent = await act(visitor, 'post', entry);
  await act(owner, 'comment', { id: independent, body: 'またね' });
  await act(owner, 'like', { id: independent, value: true });
  await act(owner, 'message', { ...message, to: visitor.id });
  await act(visitor, 'follow', { uid: owner.id, value: true });
  const response = await request('delete-account', owner, {
    password: owner.password,
  });
  assert.equal(response.statusCode, 200);
  await act(owner, 'post', entry, 401);
  const { users, posts, account } = await state(visitor);
  assert.equal(users[owner.id], undefined);
  assert.deepEqual(account.joined, []);
  assert.deepEqual(account.following, []);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].id, independent);
  assert.equal(posts[0].hearts, 0);
  assert.deepEqual(posts[0].comments, []);
  assert.deepEqual((await state(visitor, 'user', visitor.id)).book, []);
});
