import assert from 'node:assert/strict';
import test from 'node:test';
import { cityNamed } from '../src/games/happy/itinerary.js';
import { NAV, distanceAt, lateralAt } from '../src/games/happy/route.js';
import { tunnelAt } from '../src/games/happy/tunnels.js';
import { cityPlaceAt, objects } from '../src/games/happy/world.js';

for (const [name, ref, meters, first, last, sites] of [
  [
    'ODAWARA',
    'R1',
    1518,
    'Honcho',
    'Itabashi',
    [
      ['ODAWARA CASTLE', 404, 9.4],
      ['HOTOKU NINOMIYA', 326, 10.3],
    ],
  ],
  [
    'MISHIMA',
    'P22',
    1866,
    'Hinodecho',
    'Kayamachi',
    [
      ['MISHIMA TAISHA', 282, 4.8],
      ['RAKUJUEN', 443, 10.2],
    ],
  ],
]) {
  test(
    name + ' follows ' + ref + ' and passes both mapped sites on the right',
    () => {
      const scene = cityNamed(name);
      const road = NAV.cityRoads.get(name);
      assert.equal(cityPlaceAt(scene, scene.start), first);
      assert.equal(cityPlaceAt(scene, scene.end - 0.5), last);
      for (let t = scene.start + 1.5; t < scene.end - 1.5; t += 0.5) {
        assert.equal(NAV.routeAtTime(t)[0], ref);
        assert.equal(tunnelAt(t), null);
        const travel = distanceAt(t);
        assert.equal(lateralAt(travel, 500), road.lateral(travel, 500));
      }
      const scale = (road.end - road.start) / meters;
      for (const [site, offset, arrival] of sites) {
        const { time, world, lateral } = road.sites.get(site);
        assert.ok(Math.abs(time - scene.start - arrival) < 0.1);
        assert.equal(cityPlaceAt(scene, time), site);
        const sprite = objects(world - 150).find(
          (o) => o.type === 'landmark' && o.world === world,
        );
        assert.equal(sprite.lateral, lateral);
        assert.ok(Math.abs(lateral / scale - offset) < 2);
      }
    },
  );
}
