import assert from 'node:assert/strict';
import test from 'node:test';
import { createCarArt } from '../src/games/happy/car-evolution.js';
import { cometArt } from '../src/games/happy/comet-art.js';
import { CARS } from '../src/games/happy/garage.js';
import atlas from '../src/games/happy/sprites.json' with { type: 'json' };
import { RIVALS } from '../src/games/happy/rivals.js';
import {
  drawChainBurst,
  EXHAUSTS,
  REAR_LAMPS,
} from '../src/games/happy/vehicle-lights.js';

function canvas() {
  return {
    pixels: [],
    globalAlpha: 0.5,
    getContext() {
      return this;
    },
    copies: [],
    drawImage(...args) {
      this.copies.push(args);
    },
    fillRect(x, y, w, h) {
      this.pixels.push({ x, y, w, h, color: this.fillStyle });
    },
  };
}

test('Comet bodywork fits the chassis, both lamp masks and the parked crew', (t) => {
  const previous = globalThis.document;
  globalThis.document = { createElement: canvas };
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  const { cars, sideCar } = cometArt(atlas);
  for (const sprite of [...cars, sideCar]) {
    for (const { x, y } of sprite.pixels) {
      assert.ok(x >= 0 && x < sprite.width && y >= 0 && y < sprite.height);
    }
  }
  for (const [pose, lamps] of REAR_LAMPS.entries()) {
    const frame = new Map(
      cars[pose].pixels.map(({ x, y, color }) => [x + 100 * y, color]),
    );
    for (const lamp of lamps) {
      const bulbs = Array.from({ length: lamp.w }, (_, x) =>
        frame.get(lamp.x + x + 100 * (lamp.y + 1)),
      );
      assert.equal(
        bulbs.filter((color) => color === '#ffad25').length,
        2,
        'two amber bulbs per light in pose ' + pose,
      );
    }
    const pipes = EXHAUSTS[pose];
    for (const x of [pipes.left, pipes.right])
      assert.ok(frame.has(x + 100 * pipes.y));
  }
  const crew = cars[3].copies.filter(([source]) => source === atlas.cars[3]);
  for (const x of [29, 43]) {
    for (const y of [5, 20, 29, 37]) {
      assert.ok(
        crew.some(
          ([, left, top, w, h]) =>
            x >= left && x < left + w && y >= top && y < top + h,
        ),
      );
    }
  }
});

test('every rebuild and rival wrap is distinct in the garage and on every turn', (t) => {
  const previous = globalThis.document;
  globalThis.document = { createElement: canvas };
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  const art = createCarArt(Object.fromEntries(CARS.map((id) => [id, atlas])));
  for (const id of CARS) {
    assert.equal(art({ id, livery: 'unknown' }), atlas);
    const variants = Array.from({ length: 5 }, () => new Set());
    for (const generation of [0, 1, 2, 3]) {
      for (const livery of ['stock', ...RIVALS.map((r) => r.id)]) {
        const body = art({ id, generation, livery });
        assert.equal(body, art({ id, generation, livery }));
        if (generation === 3)
          assert.equal(body, art({ id, generation: 100, livery }));
        const views = [...body.cars, body.sideCar];
        views.forEach((sprite, pose) => {
          const pixels = sprite.pixels ?? [];
          variants[pose].add(JSON.stringify(pixels));
          for (const { x, y, w, h } of pixels) {
            assert.ok(x >= 0 && x + w <= sprite.width);
            assert.ok(y >= 0 && y + h <= sprite.height);
            if (pose === 3) assert.ok(x + w <= 20 || x >= 52);
            if (pose >= 3) continue;
            assert.ok(y >= Math.round(sprite.height * 0.3));
            for (const lamp of REAR_LAMPS[pose]) {
              assert.ok(
                x + w <= lamp.x ||
                  x >= lamp.x + lamp.w ||
                  y + h <= lamp.y ||
                  y >= lamp.y + lamp.h,
              );
            }
          }
        });
      }
    }
    assert.ok(variants.every((set) => set.size === 4 * (RIVALS.length + 1)));
  }
});

test('chain jets follow the pipes, respect the HUD and stay still for reduced motion', () => {
  for (const [pose, pipes] of EXHAUSTS.entries()) {
    const top = 268 - atlas.cars[pose].height;
    const fire = (options) => {
      const ctx = canvas();
      const run = {
        build: { id: 'roadster' },
        chain: { active: true, burst: 1 },
        elapsed: 1,
        ...options,
      };
      drawChainBurst(ctx, run, pose, 0, top, 268);
      assert.equal(ctx.globalAlpha, 0.5);
      return ctx.pixels;
    };
    const pixels = fire();
    for (const x of [pipes.left, pipes.right])
      assert.ok(pixels.some((p) => p.x === x && p.y === top + pipes.y));
    assert.equal(Math.max(...pixels.map((p) => p.y + p.h)), 282);
    const reduced = fire({ reducedMotion: true });
    assert.deepEqual(reduced, fire({ reducedMotion: true, elapsed: 2 }));
    assert.ok(reduced.every((p) => p.y + p.h <= 268));
    assert.deepEqual(fire({ brakingTime: 1 }), []);
    assert.deepEqual(fire({ chain: { active: false, burst: 1 } }), []);
  }
});
