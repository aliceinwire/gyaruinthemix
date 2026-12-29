import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { Model } from '../public/community-demo/model.js';

const { seed, norm, tags, memberCount, toggle, belongs, dissolve } = Model;
test('all authors, comments, memberships, and artwork resolve', async () => {
  const { users, posts, circles, accounts } = seed();
  const ids = new Set(circles.map((c) => c.id));
  assert.equal(ids.size, circles.length);
  assert.equal(new Set(posts.map((p) => p.id)).size, posts.length);
  for (const account of accounts)
    assert.ok(account.joined.every((id) => ids.has(id)));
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
  const c = s.circles.find((c) => !s.accounts[s.current].joined.includes(c.id));
  const p = s.posts.find((p) => p.circle === c.id);
  const count = memberCount(s, c);
  assert.equal(belongs(s, p, 'joined'), false);
  assert.equal(toggle(s.accounts[s.current].joined, c.id), true);
  assert.equal(memberCount(s, c), count + 1);
  assert.equal(belongs(s, p, 'joined'), true);
  assert.equal(toggle(s.accounts[s.current].joined, c.id), false);
  assert.equal(memberCount(s, c), count);
});
test('follow, save and like filters operate independently', () => {
  const s = seed();
  const item = s.posts.find((p) =>
    s.accounts[s.current].following.includes(p.uid),
  );
  assert.equal(belongs(s, item, 'following'), true);
  toggle(s.accounts[s.current].following, item.uid);
  assert.equal(belongs(s, item, 'following'), false);
  toggle(item.likedBy, s.current);
  assert.equal(belongs(s, item, 'likes'), true);
  assert.equal(belongs(s, item, 'saved'), false);
  toggle(item.savedBy, s.current);
  toggle(item.likedBy, s.current);
  assert.equal(belongs(s, item, 'saved'), true);
  assert.equal(belongs(s, item, 'likes'), false);
});
test('only an owner can dissolve a circle and only its own posts disappear', () => {
  const s = seed(500);
  assert.equal(dissolve(s, s.circles[0].id), false);
  s.circles.push({ id: 'new', owner: 0, size: 0 });
  s.posts.push({ id: 'new-post', uid: 0, circle: 'new' });
  s.accounts[s.current].joined.push('new');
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
test('migrates local edits, circle totals, and reactions once', () => {
  const s = seed(100);
  const old = {
    users: s.users,
    posts: [
      {
        id: 'p1',
        uid: 0,
        body: 'new',
        img: 'data:image/webp;base64,AAA',
        liked: true,
        saved: true,
        circle: 'a',
      },
    ],
    circles: [
      { id: 'a', owner: 0, size: 0 },
      { id: 'dj', owner: 6, size: 103 },
    ],
    followers: [1, 3],
    following: [2, 4],
    joined: ['dj', 'a'],
    language: 'en',
    read: true,
  };
  old.users[0].name = 'test';
  old.users[0].extra.push(['New', 'Answer']);
  const copy = Model.upgrade(old, 200);
  assert.equal(copy.users[0].name, 'test');
  assert.equal(copy.users[0].extra[0][1], 'Answer');
  assert.equal(copy.posts[0].img, 'data:image/webp;base64,AAA');
  assert.ok(copy.accounts.every((a) => a.album.length === 0));
  assert.equal(copy.language, 'en');
  assert.deepEqual(copy.accounts[0].following, [2, 4]);
  assert.deepEqual(Model.followers(copy), [1, 3]);
  assert.ok(belongs(copy, copy.posts[0], 'saved'));
  assert.ok(belongs(copy, copy.posts[0], 'likes'));
  assert.equal(memberCount(copy, copy.circles[0]), 1);
  assert.equal(memberCount(copy, copy.circles[1]), 104);
  const persisted = JSON.parse(JSON.stringify(copy));
  assert.deepEqual(Model.upgrade(persisted, 800), copy);
});

test('portrait presets and album covers stay independent of profile edits', () => {
  const s = seed();
  assert.deepEqual(
    Model.portraits,
    Array.from({ length: 9 }, (_, id) => Model.photo(`av${id}`)),
  );
  assert.deepEqual(
    s.users.map((u) => u.picture),
    Model.portraits,
  );
  s.users[0].picture = 'data:image/webp;base64,AAA';
  assert.equal(Model.portraits[0], Model.photo('av0'));
  assert.deepEqual(
    s.accounts.map((a) => a.album),
    [['p1', 'p6'], ['p1'], [], ['p2'], ['p4'], ['p5'], [], [], []],
  );
  assert.equal(Model.album(s)[0], s.posts[0]);
  assert.equal(Model.album(s, 1)[0], s.posts[0]);
});

test('existing accounts update only original defaults and skip replaced photos once', () => {
  const s = seed(100);
  for (const a of s.accounts) delete a.album;
  s.current = 1;
  s.users[0].bio = '平成強めギャル♡ DJ練習中！';
  s.users[0].hobby = 'パラパラ';
  s.users[1].style = '平成ギャル';
  s.users[1].bio = 'うちのプロフ';
  s.users[1].picture = 'data:image/webp;base64,AAA';
  s.posts[0].img = 'data:image/webp;base64,BBB';
  s.posts[0].savedBy.push(1);
  s.posts = s.posts.filter((p) => p.id !== 'p2');
  const updated = Model.upgrade(s);
  assert.equal(updated.users[0].bio, seed().users[0].bio);
  assert.equal(updated.users[0].hobby, 'パラパラ');
  assert.equal(updated.users[1].style, '平成強めギャル');
  assert.equal(updated.users[1].bio, 'うちのプロフ');
  assert.equal(updated.users[1].picture, 'data:image/webp;base64,AAA');
  assert.deepEqual(updated.accounts[0].album, ['p6']);
  assert.deepEqual(updated.accounts[3].album, []);
  assert.deepEqual(Model.album(updated), []);
  assert.ok(belongs(updated, updated.posts[0], 'saved'));
  assert.ok(Model.addPhoto(updated, 'p1'));
  assert.equal(Model.album(updated)[0].img, 'data:image/webp;base64,BBB');
  updated.users[1].style = '平成ギャル';
  updated.current = 0;
  assert.ok(Model.removePhoto(updated, 'p6'));
  assert.deepEqual(Model.upgrade(JSON.parse(JSON.stringify(updated))), updated);
});

test('album edits move covers without duplicates or changes to other members or bookmarks', () => {
  const s = seed();
  const p = s.posts.find((post) => post.id === 'p2');
  assert.ok(Model.addPhoto(s, p.id));
  assert.equal(Model.album(s)[0], p);
  assert.equal(belongs(s, p, 'saved'), false);
  assert.ok(Model.addPhoto(s, 'p6'));
  assert.ok(Model.addPhoto(s, 'p6'));
  assert.deepEqual(s.accounts[0].album, ['p6', 'p2', 'p1']);
  toggle(p.savedBy, 0);
  assert.ok(Model.removePhoto(s, p.id));
  assert.ok(belongs(s, p, 'saved'));
  assert.equal(Model.removePhoto(s, p.id), false);
  assert.ok(Model.removePhoto(s, 'p1'));
  assert.deepEqual(s.accounts[0].album, ['p6']);
  assert.deepEqual(s.accounts[1].album, ['p1']);
  assert.deepEqual(Model.album(s, 3), [p]);
});

test('replacing the image on a post does not replace a photo in anyone’s album', () => {
  const s = seed();
  const p = s.posts[0];
  toggle(p.savedBy, 1);
  Model.pruneAlbums(s, p.id);
  p.img = 'data:image/webp;base64,BBB';
  assert.deepEqual(s.accounts[0].album, ['p6']);
  assert.deepEqual(Model.album(s, 1), []);
  assert.deepEqual(p.savedBy, [1]);
  assert.ok(Model.addPhoto(s, p.id));
  assert.equal(Model.album(s)[0].img, p.img);
});

test('albums reject missing and text-only posts and prune stale entries for all members', () => {
  const s = seed();
  assert.equal(Model.addPhoto(s, 'unknown'), false);
  assert.equal(Model.addPhoto(s, 'p3'), false);
  assert.deepEqual(Model.album(s, 99), []);
  assert.deepEqual(s.accounts[0].album, ['p1', 'p6']);
  s.posts[0].img = '';
  s.posts = s.posts.filter((p) => p.id !== 'p5');
  assert.deepEqual(Model.album(s, 1), []);
  Model.pruneAlbums(s);
  assert.deepEqual(s.accounts[0].album, ['p6']);
  assert.deepEqual(s.accounts[1].album, []);
  assert.deepEqual(s.accounts[5].album, []);
  s.current = 6;
  assert.ok(Model.addPhoto(s, 'p6'));
  assert.ok(dissolve(s, 'dj'));
  assert.deepEqual(s.accounts[0].album, []);
  assert.deepEqual(s.accounts[6].album, []);
  assert.deepEqual(s.accounts[4].album, ['p4']);
});

test('switching demo members keeps saved posts and social actions separate', () => {
  const s = seed();
  const p = s.posts[0];
  toggle(p.savedBy, 0);
  toggle(p.likedBy, 0);
  const count = memberCount(s, s.circles[2]);
  s.current = 1;
  assert.equal(memberCount(s, s.circles[2]), count);
  assert.equal(belongs(s, p, 'saved'), false);
  assert.equal(belongs(s, p, 'likes'), false);
  toggle(p.likedBy, 1);
  toggle(s.accounts[1].following, 0);
  assert.ok(!Model.followers(s, 0).includes(1));
  assert.ok(Model.followers(s, 1).includes(0));
  s.current = 0;
  assert.equal(p.likedBy.length, 2);
  assert.ok(belongs(s, p, 'likes') && belongs(s, p, 'saved'));
});

test('members see each other in a new circle and the host can dissolve it', () => {
  const s = seed();
  const c = { id: 'join-me', size: 0, owner: 3 };
  s.circles.push(c);
  s.accounts[3].joined.push(c.id);
  s.accounts[0].joined.push(c.id);
  assert.deepEqual(
    Model.members(s, c).map((u) => u.id),
    [3, 0],
  );
  assert.equal(memberCount(s, c), 2);
  assert.equal(dissolve(s, c.id), false);
  s.current = 3;
  assert.equal(dissolve(s, c.id), true);
  assert.ok(s.accounts.every((a) => !a.joined.includes(c.id)));
});

test('footprints are per visitor, allow erasure and honor opt-out', () => {
  const s = seed();
  assert.equal(Model.visit(s, 0, 100), false);
  assert.equal(Model.visit(s, 1, 200), true);
  assert.equal(Model.visit(s, 1, 250), true);
  assert.deepEqual(
    s.visits.filter((v) => v.from === 0),
    [{ from: 0, to: 1, at: 250 }],
  );
  s.current = 1;
  Model.eraseVisit(s, 1);
  assert.equal(s.visits[0].at, 250);
  s.current = 0;
  s.accounts[0].leaveTracks = false;
  assert.equal(Model.visit(s, 2, 500), false);
  Model.eraseVisit(s, 1);
  assert.ok(!s.visits.some((v) => v.from === 0));
  assert.ok(s.visits.some((v) => v.to === 0));
});

test('guestbook replies notify the right profile after reload', () => {
  const s = seed(200);
  const msg = {
    id: 'msg',
    to: 1,
    body: '  またね！  ',
    sticker: 'star',
    at: 300,
  };
  assert.ok(Model.signBook(s, msg));
  assert.equal(s.accounts[1].read, false);
  const copy = JSON.parse(JSON.stringify(s));
  copy.current = 1;
  assert.equal(Model.bookActivity(copy)[0].body, 'またね！');
  copy.accounts[0].read = true;
  assert.ok(
    Model.signBook(copy, {
      ...msg,
      parent: 'msg',
      id: 'r1',
      body: 'ありがとう',
      at: 400,
    }),
  );
  assert.equal(copy.accounts[0].read, false);
  copy.current = 0;
  const update = Model.bookActivity(copy)[0];
  assert.equal(update.thread, 'msg');
  assert.equal(update.to, 1);
  assert.equal(update.from, 1);
  assert.equal(update.body, 'ありがとう');
  assert.equal(Model.removeMessage(copy, 'r1'), false);
  assert.equal(Model.removeMessage(copy, 'msg'), true);
  assert.equal(
    Model.bookActivity(copy).some((m) => m.thread === 'msg'),
    false,
  );
});

test('guestbooks reject empty and invalid messages and unrelated replies', () => {
  const s = seed(200);
  const msg = { id: 'note', body: 'Hello', to: 1, sticker: 'flower' };
  for (const changes of [
    { body: ' ' },
    { body: 'x'.repeat(281) },
    { to: 0 },
    { to: 20 },
    { sticker: 'missing' },
    { parent: 'b3' },
  ]) {
    assert.equal(Model.signBook(s, { ...msg, ...changes }), false);
  }
  assert.ok(Model.signBook(s, msg));
  s.current = 2;
  assert.equal(Model.removeMessage(s, 'note'), false);
  assert.equal(Model.signBook(s, { ...msg, parent: 'note', id: 'r1' }), false);
  s.current = 1;
  assert.ok(Model.removeMessage(s, 'note'));
});
