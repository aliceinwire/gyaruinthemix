import test from 'node:test';
import assert from 'node:assert/strict';
import map from '../src/games/happy/kansai-routes.json' with { type: 'json' };
import { cityNamed } from '../src/games/happy/itinerary.js';
import {
  bridgeAt,
  distanceAt,
  lateralAt,
  NAV,
  PLAYER_Z,
} from '../src/games/happy/route.js';
import { landmarksFor } from '../src/games/happy/landmarks.js';
import { buildingKind } from '../src/games/happy/building-layout.js';
import { cityPlaceAt, objects } from '../src/games/happy/world.js';

function meters(line) {
  let length = 0;
  for (let i = 1; i < line.length; i++) {
    const [lon, lat] = line[i],
      [prevLon, prevLat] = line[i - 1];
    length +=
      111195 *
      Math.hypot(
        (lon - prevLon) * Math.cos((lat * Math.PI) / 180),
        lat - prevLat,
      );
  }
  return length;
}
test('the Uji car deck spans the mapped riverbanks before Phoenix Hall on the left', () => {
  const route = NAV.kansaiRoads.get('UJI'),
    bridge = route.bridge,
    scene = cityNamed('UJI'),
    choices = { 'kyoto-cities': 1 };
  const features = map.features.filter((f) => f.properties.city === 'UJI');
  const deck = features.find((f) => f.properties.kind === 'bridge').geometry
    .coordinates;
  const line = features.find((f) => f.properties.kind === 'road').geometry
    .coordinates;
  assert.deepEqual(deck[0], [135.806885, 34.893411]);
  assert.deepEqual(deck.at(-1), [135.805598, 34.892534]);
  assert.ok(meters(deck) > 150 && meters(deck) < 155);
  assert.ok(
    Math.abs(
      (bridge.end - bridge.start) / (route.end - route.start) -
        meters(deck) / meters(line),
    ) < 0.001,
  );
  assert.deepEqual(
    landmarksFor('UJI').map((s) => s.name),
    ['BYODOIN PHOENIX HALL'],
  );
  const time = (bridge.entryTime + bridge.exitTime) / 2,
    travel = distanceAt(time);
  assert.equal(cityPlaceAt(scene, time), 'UJI BRIDGE');
  assert.equal(bridgeAt(travel + PLAYER_Z, choices).style, 'uji');
  assert.equal(bridgeAt(bridge.start - 0.01, choices), null);
  assert.equal(bridgeAt(bridge.end + 0.01, choices), null);
  const deckObjects = objects(bridge.start - 10, choices).filter(
    (o) => o.world >= bridge.start && o.world <= bridge.end,
  );
  assert.ok(deckObjects.some((o) => o.type === 'rail' && o.style === 'uji'));
  assert.ok(
    deckObjects.every((o) => o.type !== 'prop' && o.type !== 'landmark'),
  );
  assert.ok(objects(travel).every((o) => o.style !== 'uji'));
  const hall = route.sites.get('BYODOIN PHOENIX HALL');
  assert.ok(hall.world > bridge.end && hall.lateral < 0);
  assert.equal(NAV.routeAtTime(bridge.entryTime, choices)[0], 'P7');
  assert.equal(NAV.routeAtTime(hall.time, choices)[0], 'P241');
});
test('westbound Route 2 keeps the market gate on the left and the two monuments inland on the right', () => {
  const scene = cityNamed('AKASHI'),
    road = NAV.kansaiRoads.get(scene.name),
    choices = { 'kobe-cities': 1 };
  const tower = road.sites.get('AKASHI PLANETARIUM'),
    castle = road.sites.get('AKASHI CASTLE'),
    market = road.frontage;
  assert.equal(cityPlaceAt(scene, market.time), market.name);
  assert.ok(tower.world < market.world && market.world < castle.world);
  assert.ok(
    market.lateral < 0 && castle.lateral > tower.lateral && tower.lateral > 0,
  );
  const metersPerUnit =
    meters(
      map.features.find(
        (f) => f.properties.city === 'AKASHI' && f.properties.kind === 'road',
      ).geometry.coordinates,
    ) /
    (road.end - road.start);
  assert.ok(
    tower.lateral * metersPerUnit > 275 && tower.lateral * metersPerUnit < 315,
  );
  assert.ok(
    castle.lateral * metersPerUnit > 480 &&
      castle.lateral * metersPerUnit < 530,
  );
  const gates = new Set();
  for (let t = scene.start; t < scene.end; t += 0.4) {
    for (const o of objects(distanceAt(t), choices))
      if (
        o.family === 'cityBuildings' &&
        o.kind === buildingKind('AKASHI', 0)
      ) {
        assert.equal(o.side, -1);
        gates.add(o.world);
      }
  }
  assert.deepEqual([...gates], [market.world]);
  for (const site of [tower, castle]) {
    const rendered = objects(site.world - 100, choices).find(
      (o) => o.type === 'landmark' && o.world === site.world,
    );
    assert.equal(rendered.lateral, site.lateral);
  }
});
test('the selected centerline controls the actual road at driving and horizon distances', () => {
  for (const [name, fork] of [
    ['UJI', 'kyoto-cities'],
    ['AKASHI', 'kobe-cities'],
  ]) {
    const road = NAV.kansaiRoads.get(name),
      scene = cityNamed(name);
    for (const z of [55, 450, 1900]) {
      const travel = distanceAt(scene.start + scene.duration * 0.45);
      assert.equal(
        lateralAt(travel, z, { [fork]: 1 }),
        road.lateral(travel, z),
      );
      assert.notEqual(lateralAt(travel, z), road.lateral(travel, z));
    }
  }
});
