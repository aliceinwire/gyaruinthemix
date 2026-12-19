import assert from 'node:assert/strict';
import test from 'node:test';
import { drawTransfer } from '../src/games/happy/japan-transfer.js';

function sample(region, time, reduced = false) {
  const crew = [];
  let roadster;
  let depth = 0;
  const rects = [];
  const ctx = {
    save() {
      depth++;
    },
    restore() {
      depth--;
    },
    beginPath() {},
    rect(...box) {
      assert.deepEqual(box, [0, 0, 320, 140]);
    },
    clip() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    fillRect(x, y, w, h) {
      assert.ok([x, y, w, h].every(Number.isInteger));
      rects.push([x, y, w, h]);
      if (w === 10 && h === 8) crew.push({ x, y });
      if (w === 35 && h === 6) roadster = { x, y };
    },
  };
  drawTransfer(ctx, region, time, reduced);
  assert.equal(depth, 0);
  assert.equal(crew.length, 2);
  assert.ok(roadster.x >= 0 && roadster.x + 35 <= 320);
  assert.ok(
    crew.every(
      ({ x, y }) => x >= 0 && x + 10 <= 320 && y >= 0 && y < roadster.y,
    ),
  );
  return { crew, roadster, rects };
}
test('the duo stay aboard with their roadster on both northern and island routes', () => {
  const distance = (region) => {
    const first = sample(region, 0);
    const last = sample(region, 3.5);
    const dx = last.roadster.x - first.roadster.x;
    assert.ok(dx > 0);
    return last.crew[0].x - first.crew[0].x - dx;
  };
  for (const route of ['north', 'ishigaki', 'motobu'])
    assert.equal(distance(route), 0);
});
test('reduced motion freezes the crossing and the final frame holds until dismissal', () => {
  for (const region of ['north', 'ishigaki']) {
    assert.deepEqual(sample(region, 0, true), sample(region, 3.5, true));
    assert.deepEqual(sample(region, 3.5), sample(region, 12));
  }
});

test('the ship carries the selected car past the right coast on each leg', () => {
  const art = {
    coasts: 'atlas',
    sideCar: 'custom',
    portraits: ['driver', 'passenger'],
  };
  const legs = ['north', 'south', null, 'motobu', 'ishigaki'];
  for (const [index, leg] of legs.entries()) {
    if (!leg) continue;
    const images = [];
    const scales = [];
    const ctx = {
      save() {},
      restore() {},
      beginPath() {},
      rect() {},
      clip() {},
      fillRect() {},
      translate() {},
      scale(...args) {
        scales.push(args);
      },
      drawImage(...args) {
        images.push(args);
      },
    };
    drawTransfer(ctx, leg, 1, false, art);
    assert.deepEqual(images.shift(), [
      'atlas',
      0,
      140 * index,
      320,
      140,
      0,
      0,
      320,
      140,
    ]);
    assert.deepEqual(scales, leg === 'south' ? [[-1, 1]] : []);
    assert.deepEqual(images.map(([id]) => id).sort(), [
      'custom',
      'driver',
      'passenger',
    ]);
    const y = (id) => images.find(([name]) => name === id)[2];
    assert.equal(y('driver'), y('passenger'));
    assert.ok(y('custom') - y('driver') < 35);
  }
});
