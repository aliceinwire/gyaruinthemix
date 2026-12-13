import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { drawJapanEnding } from '../src/games/happy/japan-art.js';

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
  sideCar: sprite('roadster'),
  deckWalkFront: row('crew', 6),
  rivalCars: { miki: sprite('miki'), aya: sprite('aya'), rin: sprite('rin') },
  terrain: row('terrain', 3),
  clouds: row('cloud', 3),
  blocks: row('block', 4),
  tropical: row('palm', 2),
  nature: row('tree', 6),
};

function frame(region, goal, time, reduced = false) {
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
  drawJapanEnding(ctx, assets, region, goal, time, reduced);
  assert.equal(depth, 0);
  assert.equal(ctx.imageSmoothingEnabled, false);
  for (const name of ['crew0', 'crew3', 'roadster'])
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
    assert.equal(
      frame(region, 1, 0, true).hash,
      frame(region, 1, 28, true).hash,
    );
    assert.notEqual(frame(region, 1, 0).hash, frame(region, 1, 1).hash);
  }
});
