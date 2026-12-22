import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import sharp from 'sharp';
import { drawJapanEnding, drawSouvenir } from '../src/games/happy/japan-art.js';
import { chapters } from '../src/games/happy/japan.js';
import { overlookAt } from '../src/games/happy/finale.js';
import {
  ARRIVAL_END,
  BEACH,
  project,
  viewAt,
} from '../src/games/happy/ports.js';

test('regional arrivals pull in before the doors open and both sit down', () => {
  const x = (t) => {
    const view = overlookAt(t);
    return project(view.car, view).x;
  };
  assert.ok(x(BEACH.turn) < 0);
  assert.ok(x(BEACH.turn + 2) > 0);
  assert.ok(x(BEACH.turn + 2) < x(BEACH.stop));
  assert.ok(Math.abs(x(BEACH.stop) - x(ARRIVAL_END)) < 0.01);
  for (const shot of [viewAt, overlookAt]) {
    const parked = shot(BEACH.stop).ending;
    assert.equal(parked.doors, 0);
    assert.deepEqual(
      parked.actors.map((a) => a.exit),
      [0, 0],
    );
    assert.equal(shot(BEACH.exit[0]).ending.doors, 1);
    const walking = shot(BEACH.pose - 1).ending;
    assert.equal(walking.doors, 0);
    assert.ok(
      walking.actors.every((a) => a.exit === 1 && a.walk > 0 && a.walk < 1),
    );
    const seated = shot(BEACH.settled);
    assert.equal(seated.ending.pose, 1);
    assert.ok(seated.ending.actors.every((a) => a.walk === 1));
    const p = project(seated.car, seated);
    const radius = (BEACH.sideLength * p.scale) / 2;
    assert.ok(p.x > radius && p.x + radius < 320);
  }
  assert.ok(ARRIVAL_END - BEACH.settled >= 4);
});

const regions = [
  'hokkaido',
  'tohoku',
  'kanto',
  'chubu',
  'kansai',
  'chugoku',
  'shikoku',
  'kyushu',
  'okinawa',
  'tokyo',
];
const sprite = (name) => ({ name, width: 15, height: 40 });
const row = (id, n) => Array.from({ length: n }, (_, i) => sprite(id + i));
const assets = {
  souvenirs: sprite('souvenirs'),
  sideCar: sprite('roadster'),
  deckWalkFront: row('crew', 6),
  rivalCars: { miki: sprite('miki'), aya: sprite('aya'), rin: sprite('rin') },
  terrain: row('terrain', 3),
  clouds: row('cloud', 3),
  blocks: row('block', 4),
  tropical: row('palm', 2),
  nature: row('tree', 6),
};

function frame(
  region,
  goal,
  time,
  reduced = false,
  car = assets.sideCar,
  crown,
) {
  const hash = createHash('sha256');
  const shown = [];
  let depth = 0;
  function add(...values) {
    hash.update(values.join(','));
  }
  const ctx = {
    save() {
      depth++;
    },
    restore() {
      depth--;
    },
    beginPath() {},
    rect(...r) {
      assert.deepEqual(r, [0, 0, 320, 320]);
    },
    clip() {},
    createLinearGradient(...args) {
      add(...args);
      return { addColorStop: add };
    },
    drawImage(image, ...args) {
      assert.ok(args.every(Number.isInteger));
      shown.push(image.name);
      add(image.name, ...args);
    },
    fillRect(x, y, w, h) {
      assert.ok(
        Number.isInteger(x) &&
          Number.isInteger(y) &&
          Number.isInteger(w) &&
          Number.isInteger(h),
      );
      add(this.fillStyle, x, y, w, h);
    },
  };
  drawJapanEnding(ctx, assets, region, goal, time, reduced, car, crown);
  assert.equal(depth, 0);
  assert.equal(ctx.imageSmoothingEnabled, false);
  for (const name of ['crew0', 'crew3', car.name, 'souvenirs'])
    assert.ok(shown.includes(name));
  return { hash: hash.digest('hex'), shown };
}

test('each regional ending uses a different scene and keeps both protagonists beside their roadster', () => {
  const images = new Set();
  for (const region of regions) {
    for (const goal of region === 'tokyo' ? [0] : [0, 1, 2])
      images.add(frame(region, goal, 3).hash);
  }
  assert.equal(images.size, 28);
});

test('the final group photos include all three rival cars and the original island cruise stays private', () => {
  for (const [region, goal] of [
    ['tokyo', 0],
    ['okinawa', 1],
    ['kansai', 2],
  ]) {
    const { shown } = frame(region, goal, 4);
    for (const name of Object.keys(assets.rivalCars))
      assert.ok(shown.includes(name));
  }
  const original = frame('okinawa', 0, 4);
  assert.ok(
    !original.shown.some((name) => Object.hasOwn(assets.rivalCars, name)),
  );
});

test('reduced motion freezes the complete image in every region while normal playback moves', () => {
  for (const region of regions) {
    const goal = region === 'tokyo' ? 0 : 1;
    assert.equal(
      frame(region, goal, 0, true).hash,
      frame(region, goal, 28, true).hash,
    );
    assert.notEqual(frame(region, goal, 0).hash, frame(region, goal, 1).hash);
  }
});

test('a customized car appears on the overlook and the magazine cover', () => {
  const { shown } = frame('kanto', 2, 3, true, sprite('sprint'));
  assert.equal(shown.filter((name) => name === 'sprint').length, 2);
  assert.ok(!shown.includes('roadster'));
});

test('destination strips and souvenir stickers have distinct, complete artwork in chapter order', async () => {
  assert.deepEqual(chapters, regions.slice(0, -1));
  const sheet = (name) =>
    sharp(
      new URL('../public/game/art/japan-' + name + '.png', import.meta.url)
        .pathname,
    );
  const destinations = sheet('destinations');
  const stickers = sheet('souvenirs');
  const banner = await destinations.metadata();
  const sticker = await stickers.metadata();
  assert.deepEqual([banner.width, banner.height], [480, 108 * chapters.length]);
  assert.deepEqual([sticker.width, sticker.height], [4 * 64, 7 * 64]);
  const banners = new Set();
  const tokens = new Set();
  const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
  for (const [row, region] of regions.entries()) {
    if (region !== 'tokyo') {
      const data = await destinations
        .clone()
        .extract({ left: 0, top: row * 108, width: 480, height: 108 })
        .raw()
        .toBuffer();
      assert.ok(new Set(data).size > 64);
      banners.add(digest(data));
    }
    for (const goal of region === 'tokyo' ? [0] : [0, 1, 2]) {
      const calls = [];
      drawSouvenir(
        { drawImage: (...args) => calls.push(args) },
        stickers,
        region,
        goal,
        0,
        0,
        64,
      );
      const [[source, left, top, width, height]] = calls;
      assert.equal(left + 4 * top, (row * 3 + goal) * 64);
      const data = await source
        .clone()
        .extract({ left, top, width, height })
        .ensureAlpha()
        .raw()
        .toBuffer();
      const alphas = data.filter((_, i) => i % 4 === 3);
      assert.ok(alphas.filter((a) => a > 210).length > 850, region);
      assert.ok(alphas.filter((a) => a === 0).length > 500, region);
      tokens.add(digest(data));
    }
  }
  assert.equal(banners.size, 9);
  assert.equal(tokens.size, 28);
});

test('each tuning crown has its own colour and keeps the postcard cast intact', () => {
  const original = frame('tokyo', 0, 3, true);
  const frames = new Set([original.hash]);
  for (const id of ['roadster', 'sprint', 'comet']) {
    const card = frame('tokyo', 0, 3, true, assets.sideCar, id);
    assert.deepEqual(card.shown, original.shown);
    frames.add(card.hash);
  }
  assert.equal(frames.size, 4);
});
