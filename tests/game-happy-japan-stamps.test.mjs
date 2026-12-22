import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_CITIES, DRIVE_CITIES } from '../src/games/happy/itinerary.js';
import {
  JAPAN_STAMPS,
  MUNICIPAL_STAMPS,
  drawJapanStamp,
} from '../src/games/happy/japan-stamps.js';

test('each city has exactly one album slot, keeping all original stamp designs', () => {
  const slots = [
    ...ALL_CITIES.map((city) => city.name),
    ...Object.keys(JAPAN_STAMPS),
    ...MUNICIPAL_STAMPS.keys(),
  ];
  assert.deepEqual(slots.sort(), DRIVE_CITIES.map((city) => city.name).sort());
  assert.equal(slots.length, 817);
  assert.equal(MUNICIPAL_STAMPS.size, 731);
  assert.equal(Object.keys(JAPAN_STAMPS).length, 45);
});

test('regional stamps have distinct silhouettes with integer pixels inside the garage canvas', () => {
  const shapes = new Set();
  for (const [city, caption] of [
    ...Object.entries(JAPAN_STAMPS),
    ...Array.from(MUNICIPAL_STAMPS, ([name, data]) => [name, data.ja]),
  ]) {
    assert.ok(caption.trim());
    const pixels = new Uint8Array(80 * 64);
    const ctx = {
      fillRect(x, y, w, h) {
        assert.match(this.fillStyle, /^#[a-f0-9]{6}$/);
        assert.ok([x, y, w, h].every(Number.isInteger), city);
        assert.ok(
          x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 80 && y + h <= 64,
          city,
        );
        for (let row = y; row < y + h; row++)
          pixels.fill(1, row * 80 + x, row * 80 + x + w);
      },
    };
    drawJapanStamp({ getContext: () => ctx }, city);
    assert.ok(pixels.includes(1), city);
    const shape = pixels.join('');
    assert.ok(!shapes.has(shape), city);
    shapes.add(shape);
  }
});
