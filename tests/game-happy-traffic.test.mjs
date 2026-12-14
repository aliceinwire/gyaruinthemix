import assert from 'node:assert/strict';
import test from 'node:test';
import { cityNamed, JAPAN_SCENES } from '../src/games/happy/itinerary.js';
import { createRun, snapshot, step } from '../src/games/happy/simulation.js';
import { PLAYER_Z } from '../src/games/happy/route.js';
import {
  CONTACT_DEPTH,
  TRAFFIC,
  advanceTraffic,
  passingLaneClear,
  resolveTraffic,
  trafficAt,
  trafficOnRoad,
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

test('traffic approaching a turn keeps its lane and depth as the road clock changes', () => {
  const tokyo = JAPAN_SCENES.kanto.find((s) => s.name === 'TOKYO');
  for (const [scene, next] of [
    [cityNamed('NAKANO'), tokyo],
    [tokyo, JAPAN_SCENES.kanto[0]],
    [cityNamed('HIMEJI'), JAPAN_SCENES.chugoku[0]],
    [cityNamed('OSAKA'), cityNamed('KOBE')],
  ]) {
    const run = approach(scene, scene.region ? 'tokyoBay' : 'main');
    const preview = trafficOnRoad(scene.end - 0.01, run.traffic, scene, next);
    const after = trafficAt(next.start);
    assert.ok(after.length);
    assert.deepEqual(
      preview.map((car) => car.id),
      after.map((car) => car.id),
    );
    for (const [i, car] of after.entries()) {
      assert.equal(preview[i].lane, car.lane);
      assert.ok(Math.abs(preview[i].z - car.z - car.relative * 0.01) < 0.001);
    }
  }
});

test('resuming in Osaka leaves the starting lane clear without removing distant traffic', () => {
  const run = approach(cityNamed('OSAKA'));
  const save = snapshot(run);
  const resumed = createRun(save);
  assert.equal(resumed.checkpoint, run.checkpoint);
  const cars = trafficAt(resumed.progress);
  assert.ok(
    cars.some(
      (car) => car.lane === 0 && Math.abs(car.z - PLAYER_Z) < CONTACT_DEPTH,
    ),
  );
  assert.deepEqual(
    trafficAt(resumed.progress, resumed.traffic),
    cars.filter((car) => Math.abs(car.z - PLAYER_Z) >= 100),
  );
  resumed.status = 'running';
  step(resumed, {}, 0.25);
  assert.equal(resumed.health, save.health);
  assert.equal(resumed.lane, 0);
  assert.equal(resumed.collision, 0);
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

test('Fujieda traffic brakes in order at all display rates without hitting the player', () => {
  for (const fps of [30, 60, 120]) {
    const run = Object.assign(createRun(), {
      checkpoint: cityNamed('FUJIEDA').index,
      progress: 226.6,
      lane: -1,
      speed: 340,
      status: 'running',
    });
    for (let frame = 0; frame < fps; frame++) {
      step(run, {}, 1 / fps);
      const cars = trafficAt(run.progress, run.traffic);
      const front = cars.find((c) => c.id === 139);
      const rear = cars.find((c) => c.id === 140);
      assert.ok(front.z - rear.z >= CONTACT_DEPTH);
      assert.equal(front.lane, rear.lane);
      if (frame > fps / 3) assert.equal(rear.braking, true);
    }
    assert.equal(run.health, 100);
    assert.equal(run.combo, 0);
    assert.equal(run.chain.points, 0);
    assert.equal(run.resolved.has(140), false);
  }
});

test('a slowed car blocks the passing cue until its real pass and cannot reappear or score twice', () => {
  const run = createRun();
  run.checkpoint = cityNamed('FUJIEDA').index;
  run.progress = 226.6;
  run.lane = -0.85;
  run.club = { passes: 0 };
  const pair = TRAFFIC.filter((car) => car.id === 139 || car.id === 140);
  const expired = new Set();
  while (run.progress < 234) {
    const previous = run.progress;
    run.progress += 1 / 120;
    advanceTraffic(run, 1 / 120, previous);
    if (run.progress < 230.7) continue;
    if (run.progress < 230.9)
      assert.equal(passingLaneClear(run, 0, 0.4), false);
    resolveTraffic(run, previous);
    for (const car of pair) {
      const shown = trafficAt(run.progress, run.traffic).some(
        (o) => o.id === car.id,
      );
      if (!shown) expired.add(car.id);
      else assert.equal(expired.has(car.id), false);
    }
    if (run.progress > 231.25) {
      assert.equal(expired.size, 2);
      assert.equal(run.club.passes, 2);
      assert.equal(run.score, 150);
    }
  }
});

test('a sideways impact into a queue separates only visible overlapping bodies', () => {
  const run = createRun();
  run.progress = 226.6;
  run.checkpoint = cityNamed('FUJIEDA').index;
  const place = (id, lane, z, hidden = false) => {
    const car = TRAFFIC.find((c) => c.id === id);
    run.traffic.set(id, {
      lateral: lane - car.lane,
      depth: z - 22 - car.relative * (car.passTime - run.progress),
      push: 0,
      velocity: 0,
      impact: 0,
      cooldown: 0,
      hidden,
    });
  };
  place(137, -1, 100);
  place(138, 0.1, 100);
  place(139, 0, 101);
  place(140, 0, 102, true);
  place(141, 0, 103);
  advanceTraffic(run, 1 / 120);
  const cars = trafficAt(run.progress, run.traffic);
  const position = (id) => cars.find((c) => c.id === id);
  assert.equal(position(140), undefined);
  assert.equal(position(137).z, 100);
  assert.equal(position(141).z, 103);
  assert.ok(position(141).z - position(139).z >= CONTACT_DEPTH);
  assert.ok(position(139).z - position(138).z >= CONTACT_DEPTH);
  assert.ok(position(139).impact > 0);
  assert.equal(run.health, 100);
});
