import assert from 'node:assert/strict';
import test from 'node:test';
import map from '../src/games/happy/shonan-routes.json' with { type: 'json' };
import { cityNamed } from '../src/games/happy/itinerary.js';
import {
  NAV,
  distanceAt,
  baseHeightAt,
  heightAt,
  bridgeAt,
  lateralAt,
} from '../src/games/happy/route.js';
import { cityPlaceAt, objects } from '../src/games/happy/world.js';
import { landmarksFor } from '../src/games/happy/landmarks.js';

const kamakura = { 'yokohama-cities': 1 };
const segments = [
  ['KAMAKURA', kamakura, 6790, 49, 'NAMERIKAWA BRIDGE'],
  ['FUJISAWA', undefined, 1730, 116, 'KATASE BRIDGE'],
];
const line = (city, kind) =>
  map.features.find(
    (f) => f.properties.city === city && f.properties.kind === kind,
  ).geometry.coordinates;
function meters(coords) {
  let length = 0;
  for (let i = 1; i < coords.length; i++) {
    const [x, y] = coords[i],
      [px, py] = coords[i - 1];
    length +=
      111195 * Math.hypot((x - px) * Math.cos((y * Math.PI) / 180), y - py);
  }
  return length;
}
test('each Shonan exit follows its own westbound section of Route 134', () => {
  assert.deepEqual(line('KAMAKURA', 'road').at(-1), [139.4887002, 35.3082953]);
  assert.deepEqual(
    line('KAMAKURA', 'road').at(-1),
    line('FUJISAWA', 'road')[0],
  );
  for (const [name, choices, length] of segments) {
    const scene = cityNamed(name),
      road = NAV.cityRoads.get(name);
    assert.ok(Math.abs(meters(line(name, 'road')) - length) < 10);
    for (const dt of [2, 8, 13]) {
      const t = scene.start + dt,
        travel = distanceAt(t);
      assert.equal(NAV.routeAtTime(t, choices)[0], 'R134');
      assert.equal(lateralAt(travel, 750, choices), road.lateral(travel, 750));
    }
  }
});
test('river decks use the selected banks, railings and elevation on both exits', () => {
  for (const [name, choices, , span, title] of segments) {
    const scene = cityNamed(name),
      road = NAV.cityRoads.get(name),
      { start, end, entryTime, exitTime } = road.bridge;
    const other = choices ? undefined : kamakura;
    const w = (start + end) / 2;
    assert.ok(Math.abs(meters(line(name, 'bridge')) - span) < 2);
    assert.ok(
      Math.abs(
        ((end - start) / (road.end - road.start)) * meters(line(name, 'road')) -
          span,
      ) < 2,
    );
    assert.equal(bridgeAt(w, choices).name, title);
    assert.equal(cityPlaceAt(scene, (entryTime + exitTime) / 2), title);
    assert.equal(bridgeAt(w, other), null);
    assert.equal(heightAt(w, other), baseHeightAt(w, other));
    assert.ok(heightAt(w, choices) > baseHeightAt(w, choices));
    assert.equal(bridgeAt(start - 0.01, choices), null);
    assert.equal(bridgeAt(end + 0.01, choices), null);
    const visible = objects(start - 100, choices);
    assert.ok(
      !visible.some(
        (o) => o.type === 'prop' && o.world >= start && o.world <= end,
      ),
    );
    const rails = visible
      .filter(
        (o) => o.type === 'rail' && o.kind === 'river' && o.start === start,
      )
      .sort((a, b) => a.world - b.world);
    assert.ok(rails.length);
    let next = start;
    for (const rail of rails) {
      assert.ok(Math.abs(rail.world - rail.length / 2 - next) < 1e-6);
      next += rail.length;
    }
    assert.ok(Math.abs(next - end) < 1e-6);
    assert.ok(landmarksFor(name).every((site) => site.name !== title));
  }
});
test('Kamakura temples lie inland and the Enoshima landmarks lie seaward', () => {
  for (const [name, choices] of segments) {
    const road = NAV.cityRoads.get(name),
      scene = cityNamed(name);
    const side = name === 'KAMAKURA' ? 1 : -1;
    const labels = new Set();
    for (let t = scene.start; t < scene.end; t += 0.05)
      labels.add(cityPlaceAt(scene, t));
    for (const site of landmarksFor(name)) {
      const { world, lateral } = road.sites.get(site.name);
      const rendered = objects(world - 500, choices).find(
        (o) => o.type === 'landmark' && o.kind === site.index,
      );
      assert.equal(rendered.world, world);
      assert.equal(rendered.lateral, lateral);
      assert.ok(lateral * side > scene.width + site.width / 2);
      assert.ok(labels.has(site.name));
    }
  }
});
