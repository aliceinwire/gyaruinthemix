import assert from 'node:assert/strict';
import test from 'node:test';
import {
  drawRoadHaze,
  drawWetRoad,
  drawWaterRow,
} from '../src/games/happy/city-roads.js';
import {
  drawDriveLights,
  drawImpactLights,
  drawRivalSkill,
  drawTrafficBrakes,
  rebuildColor,
} from '../src/games/happy/vehicle-lights.js';
import { drawLooseHair } from '../src/games/happy/rival-art.js';
import { CARS } from '../src/games/happy/garage.js';
import { RIVALS } from '../src/games/happy/rivals.js';

function paint() {
  return {
    globalAlpha: 1,
    pixels: [],
    fillRect(x, y, w, h) {
      this.pixels.push({ x, y, w, h, color: this.fillStyle });
    },
  };
}

test('the car keeps its rebuild color during boost and leaves the road clear when stock', () => {
  for (const id of CARS) {
    const colors = new Set();
    for (let generation = 0; generation <= 3; generation++) {
      const ctx = paint();
      const run = { build: { id, generation } };
      ctx.globalAlpha = 0.5;
      drawDriveLights(ctx, run, 160, 268, 0);
      if (generation === 0) {
        assert.equal(ctx.pixels.length, 0);
        continue;
      }
      const color = rebuildColor(id, generation);
      assert.equal(ctx.pixels[0].color, color);
      colors.add(color);
      ctx.pixels.length = 0;
      drawDriveLights(ctx, { ...run, boosting: true }, 160, 268, 0);
      assert.equal(ctx.pixels[0].color, color);
      assert.equal(ctx.globalAlpha, 0.5);
    }
    assert.equal(colors.size, 3);
  }
});

test('passing lights stop at the HUD and shorten for reduced motion and braking', () => {
  const bottom = (data) => {
    const ctx = paint();
    drawDriveLights(
      ctx,
      { build: { id: 'roadster' }, duel: { burst: 1 }, ...data },
      160,
      268,
      1,
    );
    return Math.max(...ctx.pixels.map((p) => p.y + p.h));
  };
  assert.equal(bottom({}), 282);
  assert.ok(bottom({ reducedMotion: true }) < 275);
  assert.ok(bottom({ brakingTime: 1 }) < 276);
});

test('contact lights stay on the rear of each vehicle and disappear at distance', () => {
  for (const model of [0, 1, 2, 3, 4, 5, ...RIVALS.map((rival) => rival.id)]) {
    const ctx = paint();
    drawImpactLights(ctx, model, 8, 6);
    assert.equal(ctx.pixels.length, 0);
    drawImpactLights(ctx, model, 48, 40);
    assert.ok(ctx.pixels.some(({ x }) => x > 0));
    assert.ok(ctx.pixels.some(({ x }) => x < 0));
    assert.ok(
      ctx.pixels.every(
        ({ x, y, w, h }) => x >= -24 && x + w <= 24 && y >= 0 && y + h <= 20,
      ),
    );
  }
});

test('road haze and reflections stay inside the asphalt and skip overlapping curbs', () => {
  const ctx = paint();
  const row = { scale: 0.2, world: 12, y: 136 };
  const roads = [
    { left: 80, right: 115 },
    { left: 140, right: 175 },
  ];
  const cross = { roads, union: roads };
  drawRoadHaze(ctx, row, cross, 0.4, [0, 1, 2, 3, 4]);
  assert.equal(ctx.pixels.length, 2);
  drawWetRoad(ctx, row, cross, 1, 'wet');
  assert.equal(ctx.pixels.length, 6);
  assert.equal(ctx.globalAlpha, 1);
  for (const { x, w } of ctx.pixels) {
    assert.ok(roads.some(({ left, right }) => x >= left && x + w <= right));
  }
  ctx.pixels.length = 0;
  drawWetRoad(ctx, row, { ...cross, overlap: true }, 1, 'wet');
  drawWetRoad(ctx, row, cross, 0, 'wet');
  drawRoadHaze(ctx, { ...row, scale: 1 }, cross, 0.4, [0, 1, 2, 3, 4]);
  assert.equal(ctx.pixels.length, 0);
});

test('water highlights stay offshore and never alter the alpha of later road paint', () => {
  const ctx = paint();
  for (const y of [101, 135, 182, 269]) {
    const row = { y, scale: (y - 100) / 150 };
    drawWaterRow(ctx, row, 'sea', 0, 0, 0);
    assert.equal(ctx.pixels.length, 0);
    drawWaterRow(ctx, row, 'river', 215, 320, 19);
    assert.ok(ctx.pixels.length > 1);
    assert.ok(ctx.pixels.every(({ x, w }) => x >= 215 && x + w <= 320));
    assert.equal(ctx.globalAlpha, 1);
    ctx.pixels.length = 0;
  }
});

test('braking follows each lamp cluster and stays distinct from the impact flash', () => {
  const clusters = new Set();
  for (const model of [0, 1, 2, 3, 4, 5, ...RIVALS.map((r) => r.id)]) {
    const brake = paint();
    const impact = paint();
    drawTrafficBrakes(brake, model, 8, 6);
    assert.deepEqual(brake.pixels, []);
    drawTrafficBrakes(brake, model, 48, 40);
    drawImpactLights(impact, model, 48, 40);
    assert.notDeepEqual(brake.pixels, impact.pixels);
    assert.ok(brake.pixels.some(({ x }) => x < 0));
    assert.ok(brake.pixels.some(({ x }) => x > 0));
    assert.ok(
      brake.pixels.every(
        ({ x, y, w, h }) => x >= -24 && x + w <= 24 && y >= 0 && y + h <= 20,
      ),
    );
    if (typeof model === 'string') clusters.add(JSON.stringify(brake.pixels));
  }
  assert.equal(clusters.size, RIVALS.length);
});

test('rivals signal on the chosen side and show paired exhaust jets only for sprints', () => {
  for (const rival of RIVALS) {
    const full = paint(),
      reduced = paint();
    drawRivalSkill(full, rival, 0, rival.width, 44, false);
    drawRivalSkill(reduced, rival, 0, rival.width, 44, true);
    if (rival.sprint) {
      for (const side of [-1, 1])
        assert.ok(
          full.pixels.some(
            (p) => Math.sign(p.x) === side && p.color === rival.color,
          ),
        );
      const end = (ctx) => Math.max(...ctx.pixels.map((p) => p.y + p.h));
      assert.ok(end(reduced) < end(full));
    } else assert.deepEqual(full.pixels, []);
    if (['escape', 'dodge', 'sweep'].includes(rival.skill))
      for (const side of [-1, 1]) {
        const turning = paint();
        drawRivalSkill(turning, rival, side, 40, 32, true);
        assert.ok(turning.pixels.length);
        assert.ok(turning.pixels.every((p) => Math.sign(p.x) === side));
      }
  }
});

test('loose hair stays above the bodywork and inside the open cockpit', () => {
  for (const { id, width } of RIVALS) {
    const frames = new Set();
    for (const sway of [-2, -1, 0, 1, 2]) {
      const ctx = paint();
      drawLooseHair(ctx, id, sway);
      assert.equal(ctx.pixels.length === 0, sway === 0);
      assert.ok(
        ctx.pixels.every(
          ({ x, y, w, h }) =>
            x > width / 4 && x + w < width - 3 && y >= 0 && y + h <= 22,
        ),
      );
      frames.add(JSON.stringify(ctx.pixels));
    }
    assert.equal(frames.size, 5);
  }
});
