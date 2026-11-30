import assert from 'node:assert/strict';
import test from 'node:test';
import * as R from '../src/games/happy/route.js';
import { cityNamed } from '../src/games/happy/itinerary.js';
import { LANDMARKS, landmarksFor } from '../src/games/happy/landmarks.js';
import { LANDMARK_ART } from '../src/games/happy/landmark-art.js';
import { objects, landmarkTime } from '../src/games/happy/world.js';
import {
  ayumiArchHeight,
  createRoadStructures,
  structureSpan,
} from '../src/games/happy/road-structures.js';
import { motion } from '../src/games/happy/renderer.js';

const atsugi = cityNamed('ATSUGI'),
  range = R.bridgeRange(atsugi);

test('Ayumi is the drivable Atsugi river crossing and has no roadside monument sprite', () => {
  const bridge = R.bridgeAt((range.start + range.end) / 2);
  assert.equal(bridge.scene.name, 'ATSUGI');
  assert.equal(bridge.kind, 'arch');
  assert.equal(bridge.style, 'ayumi');
  assert.equal(R.bridgeAt(range.start - 1), null);
  assert.equal(R.bridgeAt(range.end + 1), null);
  assert.equal(
    LANDMARKS.some((site) => site.name === 'AYUMI BRIDGE'),
    false,
  );
  assert.equal(LANDMARK_ART.has('ATSUGI/AYUMI BRIDGE'), false);
  assert.deepEqual(
    landmarksFor('ATSUGI').map((site) => site.name),
    ['IIYAMA KANNON'],
  );
  const templeTime = landmarkTime(atsugi, landmarksFor('ATSUGI')[0]);
  assert.equal(R.bridgeAt(R.distanceAt(templeTime)), null);
  for (const site of LANDMARKS) {
    const art = LANDMARK_ART.get(`${site.city}/${site.name}`);
    assert.ok(art);
    assert.notDeepEqual(art, { sheetIndex: 0, cell: 13 }, site.name);
  }
});

test('the red bridge arch has one crest and ties into the deck at both river banks', () => {
  assert.ok(Math.abs(ayumiArchHeight(0) - 26) < 1e-7);
  assert.ok(Math.abs(ayumiArchHeight(1) - 26) < 1e-7);
  assert.ok(ayumiArchHeight(0.5) > 250);
  for (let u = 0; u < 0.5; u += 0.02)
    assert.ok(ayumiArchHeight(u + 0.02) >= ayumiArchHeight(u));
  for (let u = 0.5; u < 0.98; u += 0.02)
    assert.ok(ayumiArchHeight(u + 0.02) <= ayumiArchHeight(u));
});

test('Ayumi bridge sections join from bank to bank and survive the camera near plane', () => {
  const travel = range.start - 100,
    rails = objects(travel)
      .filter((o) => o.type === 'rail' && o.style === 'ayumi')
      .sort((a, b) => a.world - b.world);
  assert.ok(rails.length > 10);
  assert.ok(
    Math.abs(
      structureSpan(rails[0], { travel }).near - (range.start - travel),
    ) < 1e-7,
  );
  assert.ok(
    Math.abs(
      structureSpan(rails.at(-1), { travel }).far - (range.end - travel),
    ) < 1e-7,
  );
  for (let i = 1; i < rails.length; i++)
    assert.ok(
      Math.abs(
        structureSpan(rails[i - 1], { travel }).far -
          structureSpan(rails[i], { travel }).near,
      ) < 1e-7,
    );
  for (let camera = range.start; camera < range.end - 8; camera += 7.3) {
    const nearest = objects(camera)
      .filter((o) => o.type === 'rail' && o.style === 'ayumi')
      .sort((a, b) => a.world - b.world)[0];
    assert.equal(structureSpan(nearest, { travel: camera }).near, 8);
  }
});

test('the crossing renders red arch steel and hangers throughout the drive', () => {
  const palette = Array.from({ length: 32 }, (_, i) => i),
    calls = [];
  const ctx = {
    fillRect(x, y, w, h) {
      calls.push({ color: this.fillStyle, values: [x, y, w, h] });
    },
    beginPath() {},
    moveTo(x, y) {
      calls.push({ values: [x, y] });
    },
    lineTo(x, y) {
      calls.push({ values: [x, y] });
    },
    closePath() {},
    fill() {
      calls.push({ color: this.fillStyle, values: [] });
    },
    stroke() {},
  };
  const structures = createRoadStructures(ctx, palette);
  for (const offset of [3.5, 4.05, 4.6, 5.2, 6, 6.45]) {
    calls.length = 0;
    const m = motion(atsugi.start + offset);
    for (const rail of objects(m.travel).filter(
      (o) => o.type === 'rail' && o.style === 'ayumi',
    ))
      structures.ayumi(rail, m);
    assert.ok(
      calls.some((c) => c.color === 24),
      `red steel at ${offset}`,
    );
    assert.ok(
      calls.some((c) => c.color === 25),
      `steel highlights at ${offset}`,
    );
    assert.ok(calls.every((c) => c.values.every(Number.isFinite)));
  }
});
