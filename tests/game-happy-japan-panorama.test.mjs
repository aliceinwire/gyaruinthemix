import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { TOUR_ROADS } from '../src/games/happy/itinerary.js';
import {
  paintPanorama,
  drawPanorama,
} from '../src/games/happy/japan-panorama.js';
import { japanRoad } from '../src/games/happy/japan-road.js';

const stages = Object.values(TOUR_ROADS).flat();

function picture(stage, sky, seed) {
  const pixels = new Uint32Array(360 * 64);
  const ctx = {
    fillRect(x, y, w, h) {
      assert.ok([x, y, w, h].every(Number.isInteger));
      assert.ok(w > 0 && h > 0 && y >= 0 && y + h <= 64, stage.name);
      const colour = Number.parseInt(this.fillStyle.slice(1), 16);
      assert.ok(colour > 0);
      for (let j = y; j < y + h; j++) {
        if (x + w <= 0 || x >= 360) continue;
        pixels.fill(
          colour,
          j * 360 + Math.max(0, x),
          j * 360 + Math.min(360, x + w),
        );
      }
    },
  };
  paintPanorama(ctx, stage, sky, seed);
  assert.ok(pixels.slice(-360).every(Boolean), stage.name);
  // Ignore the overscan on both edges when comparing the visible scenes.
  const hash = createHash('sha256');
  for (let y = 0; y < 64; y++)
    hash.update(pixels.subarray(y * 360 + 20, y * 360 + 340));
  return hash.digest('hex');
}

test('each tour panorama has its own composition, independent of lighting and noise', () => {
  const visible = new Set();
  for (const stage of stages) {
    const { seed, weather } = japanRoad(stage);
    picture(stage, weather.to, seed);
    visible.add(picture(stage, 'clear', 0));
  }
  assert.equal(visible.size, stages.length);
});

test('revisiting a distant city rebuilds the same streets without retaining the entire tour', () => {
  const cities = stages.filter((s) => s.code);
  const scene = cities[0];
  const first = japanRoad(scene);
  assert.equal(japanRoad(scene), first);
  for (const other of cities.slice(1, 32)) japanRoad(other);
  const again = japanRoad(scene);
  assert.notEqual(again, first);
  assert.deepEqual(again.objects(again.start), first.objects(first.start));
  assert.equal(again.seed, first.seed);
});

test('bends move the panorama without repainting it or uncovering an edge', (t) => {
  let count = 0;
  const prev = globalThis.document;
  t.after(() => {
    if (prev === undefined) delete globalThis.document;
    else globalThis.document = prev;
  });
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      count++;
      return {
        getContext() {
          return { fillRect() {} };
        },
      };
    },
  };
  const scene = stages[0],
    japan = japanRoad(scene);
  const frames = [];
  for (const bend of [-100, 0, 100]) {
    drawPanorama(
      {
        drawImage(canvas, x, y) {
          assert.ok(x <= 0 && x + canvas.width >= 320);
          assert.equal(y + canvas.height, 103);
          frames.push(x);
        },
      },
      { scene, japan, bend },
      103,
    );
  }
  assert.equal(count, 1);
  assert.ok(frames[0] > frames[1] && frames[1] > frames[2]);
});
