import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { Model } from '../public/community-demo/model.js';

const { seed, norm, tags, memberCount, toggle, belongs, dissolve } = Model;
test('all authors, comments, memberships, and artwork resolve', async () => {
  const { users, posts, circles, joined } = seed();
  const ids = new Set(circles.map((c) => c.id));
  assert.equal(ids.size, circles.length);
  assert.equal(new Set(posts.map((p) => p.id)).size, posts.length);
  assert.ok(joined.every((id) => ids.has(id)));
  const images = new Set(['logo', ...Model.deco].map(Model.photo));
  for (const profile of users) {
    assert.ok(Model.themes.includes(profile.theme));
    assert.ok(Model.deco.includes(profile.sticker));
    images.add(profile.picture);
  }
  for (const circle of circles) {
    assert.ok(users[circle.owner]);
    images.add(Model.photo(circle.icon));
  }
  for (const post of posts) {
    assert.ok(users[post.uid]);
    assert.ok(!post.circle || ids.has(post.circle));
    assert.ok(post.comments.every((c) => users[c.uid]));
    if (post.img) images.add(post.img);
  }
  for (const asset of images)
    await access(new URL('../public/community-demo/' + asset, import.meta.url));
});
test('profile edits survive a round trip and apply to past posts', () => {
  const data = seed(100);
  const u = data.users[0];
  u.name = 'りな♡';
  u.extra.push(['マイブーム', '盛り髪']);
  u.theme = 'aqua';
  const copy = JSON.parse(JSON.stringify(data));
  const own = copy.posts.find((p) => p.uid === 0);
  assert.deepEqual(copy.users[own.uid], u);
  assert.notDeepEqual(seed(100).users[0], u);
});
test('tags handle Japanese input and search normalizes width and case', () => {
  assert.deepEqual(tags('＃パラパラ #渋谷　#パラパラ、ネイル'), [
    'パラパラ',
    '渋谷',
    'ネイル',
  ]);
  assert.equal(norm(' ＤＪ部 '), norm('dj部'));
  assert.deepEqual(tags('   ##'), []);
});
test('membership updates both member counts and the circle feed', () => {
  const s = seed();
  const c = s.circles.find((c) => !s.joined.includes(c.id));
  const p = s.posts.find((p) => p.circle === c.id);
  const count = memberCount(s, c);
  assert.equal(belongs(s, p, 'joined'), false);
  assert.equal(toggle(s.joined, c.id), true);
  assert.equal(memberCount(s, c), count + 1);
  assert.equal(belongs(s, p, 'joined'), true);
  assert.equal(toggle(s.joined, c.id), false);
  assert.equal(memberCount(s, c), count);
});
test('follow, save and like filters operate independently', () => {
  const s = seed();
  const item = s.posts.find((p) => s.following.includes(p.uid));
  assert.equal(belongs(s, item, 'following'), true);
  toggle(s.following, item.uid);
  assert.equal(belongs(s, item, 'following'), false);
  item.liked = true;
  assert.equal(belongs(s, item, 'likes'), true);
  assert.equal(belongs(s, item, 'saved'), false);
  item.saved = true;
  item.liked = false;
  assert.equal(belongs(s, item, 'saved'), true);
  assert.equal(belongs(s, item, 'likes'), false);
});
test('only an owner can dissolve a circle and only its own posts disappear', () => {
  const s = seed(500);
  assert.equal(dissolve(s, s.circles[0].id), false);
  s.circles.push({ id: 'new', owner: 0, size: 0 });
  s.posts.push({ id: 'new-post', uid: 0, circle: 'new' });
  s.joined.push('new');
  assert.equal(dissolve(s, 'new'), true);
  assert.deepEqual(s, seed(500));
});

test('saves in both inline-key and external-key object stores', () => {
  const state = { joined: ['dj'] };
  const put = (...args) => args;
  assert.deepEqual(Model.storeState({ keyPath: null, put }, state), [
    state,
    'current',
  ]);
  assert.deepEqual(Model.storeState({ keyPath: 'key', put }, state), [
    { ...state, key: 'current' },
  ]);
  assert.equal(state.key, undefined);
});
