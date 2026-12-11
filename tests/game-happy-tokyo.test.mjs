import assert from 'node:assert/strict';
import test from 'node:test';
import map from '../src/games/happy/tokyo-routes.json' with { type: 'json' };
import {
  NAV,
  PLAYER_Z,
  distanceAt,
  lateralAt,
} from '../src/games/happy/route.js';
import { cityNamed } from '../src/games/happy/itinerary.js';
import { createRun, snapshot } from '../src/games/happy/simulation.js';

const fork = NAV.FORKS.find((f) => f.city === 'SHINJUKU');
const anchor = [139.704152, 35.689711];
const routes = [
  {
    side: -1,
    id: 'shibuya',
    code: 'P305',
    endpoint: [139.702472, 35.659558],
    km: 3.62,
    places: ['KITA-SANDO', 'JINGUMAE', 'MIYASHITA PARK', 'MIYAMASUZAKA'],
  },
  {
    side: 1,
    id: 'chofu',
    code: 'R20',
    endpoint: [139.546633, 35.654601],
    km: 15.63,
    places: [
      'HATAGAYA STA',
      'SHIMOTAKAIDO',
      'KYUDEN',
      'TSUTSUJIGAOKA',
      'CHOFUGAOKA 1',
    ],
  },
];
test('both Tokyo centerlines join the same intersection and retain the lengths of the mapped corridors', () => {
  const approach = map.features.find((f) => f.id === 'approach');
  assert.deepEqual(approach.geometry.coordinates.at(-1), anchor);
  for (const { id, endpoint, km } of routes) {
    const points = map.features.find((f) => f.id === id).geometry.coordinates;
    assert.deepEqual(points[0], anchor);
    assert.deepEqual(points.at(-1), endpoint);
    let meters = 0;
    for (let i = 1; i < points.length; i++) {
      const [lon, lat] = points[i],
        [lastLon, lastLat] = points[i - 1];
      meters +=
        Math.hypot(
          (lon - lastLon) * Math.cos((lat * Math.PI) / 180),
          lat - lastLat,
        ) * 111195;
    }
    assert.ok(Math.abs(meters / 1000 - km) < km * 0.01);
  }
});

test('road signs follow the selected trace across the city checkpoint and resume in the same order', () => {
  for (const { side, id, code, places } of routes) {
    const choices = { [fork.id]: side };
    const stage = cityNamed(id.toUpperCase());
    const run = createRun();
    run.checkpoint = stage.index;
    run.routeChoices = choices;
    const restored = createRun(snapshot(run));
    assert.deepEqual(restored.routeChoices, choices);
    const crossingSigns = new Map();
    for (let t = fork.time; t < stage.end; t += 0.5) {
      const time = distanceAt(t);
      const selected = t < stage.start ? choices : restored.routeChoices;
      assert.deepEqual(NAV.routeAtTime(t, selected), [code, stage.name]);
      for (const obj of NAV.objects(time, selected)) {
        if (obj.route) crossingSigns.set(obj.world, obj.route);
      }
      assert.ok(Math.abs(lateralAt(time, PLAYER_Z, selected)) < 1e-8);
    }
    assert.deepEqual(
      [...crossingSigns.values()],
      places.map((place) => [code, place]),
    );
    assert.equal(NAV.routeAtTime(stage.end, choices)[0], 'R1');
  }
});

test('the Shibuya turn bears left of the westbound route and both handoffs are continuous', () => {
  const left = { [fork.id]: -1 },
    right = { [fork.id]: 1 };
  const t = distanceAt(fork.time);
  assert.ok(lateralAt(t, 900, left) < lateralAt(t, 900, right) - 20);
  for (const choices of [left, right])
    for (const boundary of [
      cityNamed('SHINJUKU').start,
      cityNamed('SHIBUYA').end,
    ]) {
      const where = distanceAt(boundary);
      for (const depth of [100, 600, 1800]) {
        assert.ok(
          Math.abs(
            lateralAt(where - 0.01, depth, choices) -
              lateralAt(where + 0.01, depth, choices),
          ) < 0.1,
        );
      }
    }
});
