import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { coverLibrary, covers } from '../src/games/happy/ending-covers.js';
import { framing } from '../src/games/happy/arrival-crew.js';
import { RESULTS_BOTTOM } from '../src/games/happy/results.js';
import { japanGoalCopy } from '../src/games/happy/japan-goal-copy.js';

const art = (name) =>
  sharp(
    new URL('../public/game/art/endings/' + name + '.webp', import.meta.url)
      .pathname,
  );

test('every unlockable story has its own high-resolution painting', async () => {
  const stories = [];
  const views = new Set();
  for (const [region, names] of Object.entries(covers)) {
    for (const [goal, name] of names.entries()) {
      stories.push('jpEnd_' + region + goal);
      const image = art(name);
      const { width, height } = await image.metadata();
      assert.equal(width, height, name);
      assert.ok(width >= 1200, name);
      // Compare the actual location above the car, outside the title and the crew.
      const detail = await image
        .extract({ left: 50, top: 340, width: 490, height: 275 })
        .resize(32, 18)
        .removeAlpha()
        .raw()
        .toBuffer();
      assert.ok(new Set(detail).size > 80, name);
      views.add(detail.toString('base64'));
    }
  }
  for (const copy of Object.values(japanGoalCopy)) {
    assert.deepEqual(
      stories.toSorted(),
      Object.keys(copy)
        .filter((k) => k.startsWith('jpEnd_'))
        .sort(),
    );
  }
  assert.equal(views.size, 28);
  const { width, height, hasAlpha } = await art('logo').metadata();
  assert.deepEqual([width, height, hasAlpha], [1536, 1024, true]);
});

test('every painting keeps both profiles below the results and the boots above the caption', async () => {
  const { width, height } = await art('../arrival-crew').metadata();
  assert.deepEqual([width, height], [1254, 1254]);
  assert.deepEqual(
    Object.keys(framing).sort(),
    Object.values(covers).flat().sort(),
  );
  for (const [name, [x, y, edge]] of Object.entries(framing)) {
    assert.ok(y + 300 > 4 * (RESULTS_BOTTOM + 4), name);
    assert.ok(y + 1072 < 1188, name);
    assert.ok(x + 490 >= 0 && x + 1037 < 1280, name);
    assert.ok(name === 'ishigaki' || edge, name);
  }
});

test('poster requests are lazy, shared in flight, and keep only three destinations', async () => {
  const paths = [];
  const read = coverLibrary(async (path) => {
    paths.push(path);
    return path;
  });
  assert.deepEqual(paths, []);
  const first = read('okinawa', 0);
  assert.equal(first, read('okinawa', 0));
  await first.ready;
  assert.equal(first.view, '/game/art/endings/ishigaki.webp');
  assert.equal(first.logo, '/game/art/endings/logo.webp');
  assert.equal(paths.length, 2);
  const next = read('kanto', 2);
  read('hokkaido', 1);
  assert.equal(read('okinawa', 0), first);
  read('tokyo', 0);
  assert.notEqual(read('kanto', 2), next);
  assert.equal(read('okinawa', 0), first);
  assert.equal(paths.filter((p) => p.endsWith('logo.webp')).length, 1);
});

test('a missing cover settles on the arcade fallback and leaves other endings usable', async () => {
  const read = coverLibrary(async (path) => {
    if (path.endsWith('ishigaki.webp')) throw new Error('offline');
    return path;
  });
  const missing = read('okinawa');
  await missing.ready;
  assert.ok(missing.loaded);
  assert.equal(missing.view, undefined);
  const next = read('okinawa', 1);
  await next.ready;
  assert.equal(next.view, '/game/art/endings/ishigaki-friends.webp');
});
