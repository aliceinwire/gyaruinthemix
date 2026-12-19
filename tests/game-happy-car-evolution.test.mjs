import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { createCarArt } from '../src/games/happy/car-evolution.js';
import { paintDoor } from '../src/games/happy/car-door-art.js';
import { PARKED_CREW, paintPanels } from '../src/games/happy/car-paint.js';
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
    get canvas() {
      return this;
    },
    getImageData() {
      return { data: new Uint8ClampedArray(this.width * this.height * 4) };
    },
    putImageData() {},
    copies: [],
    drawImage(...args) {
      this.copies.push(args);
    },
    fillRect(x, y, w, h) {
      this.pixels.push({ x, y, w, h, color: this.fillStyle });
    },
  };
}

test('rival paint follows the native body shading without tinting the crew, lights or transparent pixels', async () => {
  const source = fileURLToPath(
    new URL('../public/game/art/sprites.png', import.meta.url),
  );
  for (const [pose, cell] of [...atlas.cars, atlas.sideCar].entries()) {
    const { x: left, y: top, width, height } = cell;
    const original = await sharp(source)
      .extract({ left, top, width, height })
      .ensureAlpha()
      .raw()
      .toBuffer();
    const coat = (input, model, finish) => {
      let pixels;
      paintPanels(
        {
          canvas: cell,
          getImageData: () => ({ data: Buffer.from(input) }),
          putImageData: (image) => {
            pixels = image.data;
          },
        },
        pose,
        model,
        finish,
      );
      const shades = new Set();
      let changed = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        assert.equal(pixels[i + 3], original[i + 3]);
        const x = (i / 4) % width,
          y = Math.floor(i / 4 / width);
        const lamp = REAR_LAMPS[pose]?.some(
          (l) => x >= l.x && x < l.x + l.w && y >= l.y && y < l.y + l.h,
        );
        const crew =
          pose === 3 &&
          PARKED_CREW.some(
            ([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h,
          );
        const color = pixels.readUInt32BE(i);
        if (crew || lamp || !original[i + 3])
          assert.equal(color, original.readUInt32BE(i));
        if (color !== input.readUInt32BE(i)) {
          changed++;
          shades.add(color);
        }
      }
      assert.ok(changed > 150, finish + ' on pose ' + pose);
      assert.ok(shades.size >= 6);
      return pixels;
    };
    const sprint = coat(original, 'roadster', 'sprint');
    for (const { id } of RIVALS) {
      const base = coat(original, 'roadster', id);
      assert.deepEqual(coat(sprint, 'sprint', id), base);
    }
  }
});

test('each detailed door design stays inside the panel and matches the driving sprite', (t) => {
  const previous = globalThis.document;
  globalThis.document = { createElement: canvas };
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  for (const { id } of RIVALS) {
    const car = Object.assign(canvas(), atlas.sideCar);
    const detail = paintDoor(car, id);
    assert.equal(detail.width, 3 * car.width);
    assert.equal(detail.height, 3 * car.height);
    const sampled = new Map();
    const tones = new Set();
    for (const { x, y, color } of detail.pixels) {
      assert.ok(x >= 21 * 3 && x < 52 * 3 && y >= 10 * 3 && y < 20 * 3);
      tones.add(color);
      if (x % 3 === 1 && y % 3 === 1)
        sampled.set(Math.floor(y / 3) * car.width + Math.floor(x / 3), color);
    }
    assert.ok(tones.size >= 6);
    assert.ok(sampled.size > 100);
    assert.deepEqual(
      new Map(car.pixels.map(({ x, y, color }) => [y * car.width + x, color])),
      sampled,
    );
  }
});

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
