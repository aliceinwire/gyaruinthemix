import assert from 'node:assert/strict';
import test from 'node:test';
import { cityNamed, JAPAN_SCENES } from '../src/games/happy/itinerary.js';
import { createRun } from '../src/games/happy/simulation.js';
import {
  TRAFFIC,
  advanceTraffic,
  passingLaneClear,
  resolveTraffic,
  trafficAt,
} from '../src/games/happy/traffic.js';

function approach(scene, path = 'main') {
  const run = createRun();
  run.checkpoint = scene.index;
  run.progress = scene.end - 6;
  if (scene.region) {
    run.drive = { path };
    run.routeChoices.japan = scene.region;
  } else if (scene.name === 'ONOMICHI') run.routeChoices['okayama-cities'] = 1;
  advanceTraffic(run, 1 / 120);
  return run;
}

test('signed approaches clear the junction while keeping earlier traffic visible', () => {
  for (const [path, names] of Object.entries({
    main: [
      'NAKANO',
      'MISHIMA',
      'TOYOHASHI',
      'OSAKA',
      'ONOMICHI',
      'SHIMONOSEKI',
      'KURUME',
    ],
    kanto: ['UTSUNOMIYA'],
    kansai: ['OSAKA'],
    tohoku: ['AOMORI'],
    chugoku: ['ONOMICHI'],
    fukui: ['NAGOYA'],
  })) {
    for (const name of names) {
      const scene =
        path === 'main'
          ? cityNamed(name)
          : JAPAN_SCENES[path === 'fukui' ? 'chubu' : path].find(
              (s) => s.name === name,
            );
      const run = approach(scene, path);
      const visible = trafficAt(run.progress, run.traffic);
      const cars = TRAFFIC.filter(
        (c) => c.passTime > run.progress && c.passTime < scene.end,
      );
      assert.ok(
        cars.some((c) => c.passTime > scene.end - 4),
        name,
      );
      for (const car of cars) {
        assert.equal(
          visible.some((c) => c.id === car.id),
          car.passTime <= scene.end - 4,
          name,
        );
      }
    }
  }
});

test('the same car stays solid in Fukuyama and leaves the Onomichi exit clear', () => {
  const road = cityNamed('ONOMICHI');
  const car = TRAFFIC.find(
    (c) => c.lane === 1 && Math.abs(c.passTime - (road.end - 2)) < 1,
  );
  for (const scene of [road, cityNamed('FUKUYAMA')]) {
    const run = approach(scene);
    const clear = scene === road;
    run.progress = car.passTime;
    run.lane = car.lane;
    assert.equal(passingLaneClear(run, car.lane, 0.1), clear);
    assert.equal(
      resolveTraffic(run, run.progress - 1 / 120),
      clear ? '' : 'impact',
    );
    assert.equal(run.health, clear ? 100 : 82);
  }
});

test('returning south through Aomori keeps the regular traffic schedule', () => {
  const scene = JAPAN_SCENES.tohoku.at(-1);
  const run = approach(scene, 'morioka');
  assert.deepEqual(
    trafficAt(run.progress, run.traffic),
    trafficAt(run.progress),
  );
});
