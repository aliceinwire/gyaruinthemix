import assert from 'node:assert/strict';
import test from 'node:test';
import { drawDriveSign, drawExitRow } from '../src/games/happy/drive-sign.js';
import { motion, PALETTE } from '../src/games/happy/renderer.js';
import { geometry } from '../src/games/happy/route.js';

function paint() {
  return {
    rects: [],
    fillRect(x, y, w, h) {
      this.rects.push({ x, y, w, h, color: this.fillStyle });
    },
  };
}

function board(side, remaining, committed = false) {
  const ctx = paint();
  const labels = [];
  drawDriveSign(
    ctx,
    { left: 'SHIMONOSEKI', right: 'UTSUNOMIYA', side, remaining, committed },
    (_, name, x, y, color, scale) => labels.push({ name, x, y, color, scale }),
    PALETTE,
  );
  return { labels, rects: ctx.rects };
}

test('both destinations stay legible between the HUD and skyline at 320px', () => {
  const { labels, rects } = board(0, 6);
  assert.deepEqual(
    labels.map((l) => l.name),
    ['SHIMONOSEKI', 'UTSUNOMIYA'],
  );
  for (const [i, { x, y, name, scale }] of labels.entries()) {
    assert.equal(scale, 2);
    assert.ok(x > i * 160 && x + (name.length * 6 - 1) * scale < (i + 1) * 160);
    assert.ok(y > 32 && y + 7 * scale < 68);
  }
  assert.ok(
    rects.every(
      ({ x, y, w, h }) => x >= 0 && x + w <= 320 && y >= 32 && y + h <= 68,
    ),
  );
});

test('steering highlights the current lane choice until only the chosen city remains', () => {
  const left = board(-1, 6);
  assert.deepEqual(board(0, 6), left);
  const right = board(1, 3);
  assert.notEqual(left.labels[0].color, left.labels[1].color);
  assert.deepEqual(
    left.labels.map((l) => l.color),
    right.labels.map((l) => l.color).reverse(),
  );
  assert.equal(right.rects.at(-1).w, left.rects.at(-1).w / 2);
  for (const side of [-1, 1]) {
    const { labels } = board(side, -0.4, true);
    assert.deepEqual(
      labels.map((l) => l.name),
      [side === 1 ? 'UTSUNOMIYA' : 'SHIMONOSEKI'],
    );
  }
});

test('the right lane separates at the gate and the paint stops beyond it', () => {
  const row = { center: 160, half: 105, y: 250, z: 27 };
  function lines(distance, committed = false) {
    const ctx = paint();
    drawExitRow(ctx, row, distance, { side: 1, committed }, PALETTE);
    return ctx.rects;
  }
  const far = lines(600);
  const close = lines(20);
  assert.ok(close[0].w > far[0].w);
  assert.ok(
    close.every(({ x, w }) => x > row.center && x + w < row.center + row.half),
  );
  assert.deepEqual(lines(-1), []);
  assert.deepEqual(lines(0, true), []);
});

test('arrows follow all three lanes of the classic and regional roads', () => {
  for (const choices of [{}, { japan: 'kanto' }]) {
    const { rows } = geometry(motion(7, choices));
    const row = rows.find((r) => r && r.z > 43 && r.z < 44);
    const ctx = paint();
    drawExitRow(ctx, row, 500, { side: 1 }, PALETTE);
    for (const lane of [-1, 0, 1]) {
      const x = row.center + (2 * row.half * lane) / 3;
      assert.ok(
        ctx.rects.some(
          (r) =>
            r.y === row.y &&
            r.h === 1 &&
            Math.abs(r.x + r.w / 2 - x) < row.half / 8 &&
            r.color === PALETTE[lane === 1 ? 29 : 9],
        ),
      );
    }
    assert.ok(
      ctx.rects.every(
        ({ x, w }) =>
          x >= row.center - row.half && x + w <= row.center + row.half,
      ),
    );
  }
});

test('the port is a second line under Kumamoto before and after taking the exit', () => {
  for (const committed of [false, true]) {
    for (const side of [-1, 1]) {
      const ctx = paint();
      const labels = [];
      drawDriveSign(
        ctx,
        {
          left: 'KUMAMOTO',
          right: 'KUMAMOTO',
          directions: ['NAHA', 'MOTOBU'],
          side,
          remaining: 1,
          committed,
        },
        (_, name, x, y, color, scale) => labels.push({ name, x, y, scale }),
        PALETTE,
      );
      assert.deepEqual(
        labels.map((l) => l.name),
        committed
          ? ['KUMAMOTO', side === 1 ? 'TO MOTOBU' : 'TO NAHA']
          : ['KUMAMOTO', 'TO NAHA', 'KUMAMOTO', 'TO MOTOBU'],
      );
      for (const { name, x, y, scale } of labels) {
        assert.ok(x > 0 && x + name.length * 6 * scale < 320);
        assert.ok(y >= 32 && y + 7 * scale <= 64);
      }
    }
  }
});
