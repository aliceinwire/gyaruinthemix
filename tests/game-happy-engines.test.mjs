import test from 'node:test';
import assert from 'node:assert/strict';
import { createGarage, starterBuild } from '../src/games/happy/garage.js';
import { createRally, stock } from '../src/games/happy/rally.js';
import { CONTROL_WINDOWS, controlAt } from '../src/games/happy/controls.js';
import { offer, readShop } from '../src/games/happy/workshop.js';
import { slingshotSpeed } from '../src/games/happy/engines.js';
import { SCENES } from '../src/games/happy/route.js';
import { roadSnapshot } from '../src/games/happy/road-save.js';
import { createRun, snapshot, step } from '../src/games/happy/simulation.js';

function workshop(car = 'roadster') {
  const data = new Map();
  const db = {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i],
    setItem: (k, v) => data.set(k, v),
    getItem: (k) => data.get(k) ?? null,
  };
  const rally = createRally(db);
  const tour = { champion: () => true };
  const garage = createGarage(db, rally, tour);
  if (car === 'sprint') {
    rally.stamp('SHIBUYA');
    rally.stamp('CHOFU');
  }
  garage.select(car);
  const state = () => garage.state(car);
  const fit = (id, confirm = false) =>
    garage.fitPart(car, 'engine', id, state().shop, confirm);
  let index = 0;
  const finish = (count) => {
    for (let i = 0; i < count; i++)
      garage.clear(state().build, 'tour', index++, true);
  };
  return { db, garage, rally, state, fit, finish, tour };
}

test('a city pays once per driven car across retries, rebuilds and older saves', () => {
  const { db, garage, rally, state, fit, finish } = workshop();
  db.setItem(
    'gyaruinthemix.happy.garage.v1.clear.older.0',
    'roadster.0.steering.steering',
  );
  db.setItem(
    'gyaruinthemix.happy.garage.v1.clear.bad.1',
    'roadster.0.steering:-2',
  );
  db.setItem(
    'gyaruinthemix.happy.garage.v1.clear.bad.2',
    'roadster.0.brakes:999',
  );
  assert.equal(state().shop.points, 1);
  assert.equal(fit('gt'), false);
  assert.equal(fit('missing'), false);
  assert.equal(garage.fitPart('sprint', 'engine', 'gt', state().shop), false);
  rally.stamp('SHIBUYA');
  rally.stamp('CHOFU');
  assert.equal(garage.trainParked('roadster', 'UJI'), 'sprint');
  assert.equal(garage.state('sprint').shop.points, 0);
  finish(2);
  assert.equal(garage.clear(state().build, 'tour', 1), null);
  assert.equal(state().shop.points, 3);
  assert.ok(fit('gt'));
  assert.equal(state().shop.points, 0);
  assert.equal(fit('gt'), false);
  assert.equal(state().total, 6);
  finish(3);
  assert.ok(fit('gt'));
  const before = state();
  assert.ok(garage.rebuild('roadster', 0, 'slalom'));
  const after = createGarage(db, createRally(db)).state();
  assert.equal(after.total, 0);
  assert.deepEqual(after.shop, before.shop);
  assert.deepEqual(after.build.engine, {
    id: 'gt',
    level: 1,
    cruise: 360,
    boost: 436,
  });
  assert.equal(garage.clear(before.build, 'stale', 42), null);
  assert.equal(state().shop.points, 2);
  assert.equal(garage.state('sprint').build.engine, undefined);
});

test('a shared engine model has independent ownership and tuning on each car', () => {
  const { garage, db, rally, fit, finish } = workshop('sprint');
  finish(7);
  assert.ok(fit('turbo'));
  assert.ok(fit('turbo'));
  garage.select('roadster');
  const roadster = () => garage.state('roadster');
  assert.equal(offer(roadster().shop, 'engine', 'turbo').cost, 6);
  for (let i = 0; i < 7; i++) garage.clear(roadster().build, 'second', i);
  for (let i = 0; i < 2; i++)
    assert.ok(garage.fitPart('roadster', 'engine', 'turbo', roadster().shop));
  assert.ok(
    garage.fitPart('roadster', 'engine', 'stock', roadster().shop, true),
  );
  const loaded = createGarage(db, rally);
  assert.equal(loaded.state('sprint').build.engine.level, 1);
  assert.equal(loaded.state().shop.points, 0);
  assert.ok(loaded.fitPart('roadster', 'engine', 'turbo', loaded.state().shop));
  assert.equal(loaded.state().build.engine.level, 0);
  assert.equal(loaded.state('sprint').build.engine.level, 1);
});

test('buying, fitting and upgrading are atomic and stale actions cannot spend twice', () => {
  const { db, rally, state, fit, finish } = workshop();
  finish(14);
  const other = createGarage(db, rally);
  const original = state().shop;
  const save = db.setItem;
  db.setItem = () => {
    throw new Error('Storage full');
  };
  assert.equal(fit('turbo'), false);
  assert.deepEqual(state().shop, original);
  db.setItem = save;
  assert.ok(fit('turbo'));
  assert.equal(other.fitPart('roadster', 'engine', 'turbo', original), false);
  const bought = state().shop;
  assert.equal(bought.points, 8);
  assert.ok(fit('turbo'));
  assert.equal(other.fitPart('roadster', 'engine', 'turbo', bought), false);
  const tuned = state().shop;
  assert.equal(fit('gt'), false);
  assert.deepEqual(state().shop, tuned);
  db.setItem = () => {
    throw new Error('Storage full');
  };
  assert.equal(fit('gt', true), false);
  assert.deepEqual(other.state().shop, tuned);
  db.setItem = save;
  assert.ok(fit('gt', true));
  assert.equal(state().shop.level, 0);
  assert.equal(state().shop.points, 4);
  assert.ok(fit('gt'));
  assert.ok(fit('gt'));
  assert.ok(fit('stock', true));
  assert.equal(state().build.engine, undefined);
  assert.ok(fit('stock'));
  assert.equal(fit('turbo'), false);
  assert.ok(fit('turbo', true));
  assert.equal(other.state().shop.level, 0);
  assert.equal(state().build.engine.boost, 450);
  assert.ok(fit('gt'));
  assert.equal(state().build.engine.cruise, 355);
  assert.equal(state().shop.points, 1);
  assert.equal(other.fitPart('roadster', 'engine', 'gt', tuned, true), false);
});

test('malformed or unaffordable engine data cannot grant speed or spend points', () => {
  for (const value of [
    'broken',
    'null',
    '{"fitted":"gt","levels":{"stock":0}}',
    '{"fitted":"stock","levels":{"stock":-1}}',
    '{"fitted":"stock","levels":{"stock":11}}',
    '{"fitted":"stock","levels":{"stock":0.5}}',
    '{"fitted":"v6","levels":{"stock":0,"v6":0}}',
    '{"fitted":"other","levels":{"stock":0,"other":0}}',
  ])
    assert.deepEqual(
      readShop(value, 5, 'roadster'),
      readShop(null, 5, 'roadster'),
    );
});

function drive(build, input, speed, extra = {}) {
  const run = Object.assign(createRun(null, stock, build), {
    status: 'running',
    speed,
    ...extra,
  });
  step(run, input, 0.25);
  return run;
}

test('each engine level changes actual road and boost speed with a distinct top end', () => {
  for (const [id, price, cruise, boost, dc, db, car] of [
    ['stock', 0, 340, 425, 2, 2],
    ['gt', 3, 355, 433, 5, 3],
    ['turbo', 6, 348, 450, 3, 4],
    ['i6', 7, 352, 466, 3, 6, 'comet'],
    ['v6', 12, 360, 442, 4, 4, 'sprint'],
    ['super', 12, 384, 468, 6, 6, 'roadster'],
    ['rs', 15, 378, 486, 5, 7, 'sprint'],
    ['v8', 20, 415, 495, 6, 7, 'comet'],
    ['twinScroll', 21, 430, 560, 8, 12, 'roadster'],
    ['turboFive', 24, 445, 565, 7, 13, 'sprint'],
    ['twinTurbo', 27, 460, 590, 8, 12, 'comet'],
    ['raceFour', 32, 480, 570, 11, 9, 'roadster'],
    ['raceSix', 35, 495, 585, 10, 9, 'sprint'],
    ['superEight', 38, 510, 600, 9, 10, 'comet'],
  ]) {
    const { state, fit, finish } = workshop(car);
    finish(60);
    if (price) assert.ok(fit(id));
    let previous = 0;
    for (let level = 0; level <= 10; level++) {
      const { build, shop } = state();
      const normal = cruise + level * dc;
      const fast = boost + level * db;
      const run = drive(build, {}, normal);
      assert.equal(run.speed, normal);
      assert.ok(run.progress > previous);
      previous = run.progress;
      assert.equal(drive(build, { boost: true }, fast).speed, fast);
      assert.ok(fast > normal + 55 && fast + 40 < slingshotSpeed(fast));
      if (level === 10) break;
      assert.equal(offer(shop, 'engine', id).cost, 1 + Math.floor(level / 3));
      assert.ok(fit(id));
    }
    assert.equal(fit(id), false);
    assert.equal(state().shop.points, 60 - price - 22);
  }
});

test('a new engine accelerates smoothly from the existing speed and keeps the brake-release advantage', () => {
  const { state, fit, finish } = workshop();
  finish(25);
  for (let i = 0; i <= 10; i++) assert.ok(fit('gt'));
  const build = { ...starterBuild, engine: state().build.engine };
  const base = drive(starterBuild, {}, 340);
  const faster = drive(build, {}, 340);
  assert.ok(faster.speed > 340 && faster.speed < 405);
  assert.ok(faster.progress > base.progress);
  const launch = drive({ ...build, specialty: 'launch' }, {}, 405, {
    exitTime: 1,
  });
  assert.ok(launch.speed > 405 && launch.speed < 460);
});

test('the V8 with overdrive keeps chain and slingshot gains, braking and ferry handling intact', () => {
  const { state, fit, finish, garage } = workshop('comet');
  finish(60);
  for (let i = 0; i <= 10; i++) assert.ok(fit('v8'));
  for (const [slot, id] of [
    ['gearbox', 'overdriveGear'],
    ['front', 'slick'],
    ['rear', 'sport'],
    ['suspension', 'adaptive'],
  ])
    assert.ok(garage.fitPart('comet', slot, id, state().shop));
  const { build } = state();
  const burst = createRun(null, stock, build);
  Object.assign(burst, { status: 'running', speed: 580 });
  burst.chain.points = 5;
  step(burst, {}, 0.25);
  assert.ok(burst.speed > 580 && burst.speed < 620);
  const passing = drive(build, {}, 640, { duel: { phase: 'won', burst: 1 } });
  assert.equal(passing.speed, 640);
  assert.equal(drive(build, { brake: true }, 125).speed, 125);
  const { leg, turn } = CONTROL_WINDOWS[0];
  for (const progress of [turn + 0.1, leg.helm + 1]) {
    const extra = { progress, control: controlAt(progress).kind };
    const speed = extra.control === 'car' ? 340 : 29;
    const base = drive(starterBuild, { boost: true }, speed, extra);
    const tuned = drive(build, { boost: true }, speed, extra);
    assert.equal(tuned.speed, base.speed);
    assert.equal(tuned.progress, base.progress);
  }
});

test('engine and level split records stay separate and a high-speed road save resumes', async () => {
  const { db, state, fit, finish, rally, tour } = workshop('comet');
  finish(42);
  assert.ok(fit('v8'));
  const first = state().build;
  await rally.finishTrial('CHOFU', stock, 33, null, starterBuild);
  await rally.finishTrial('CHOFU', stock, 29, null, first);
  for (let i = 0; i < 10; i++) assert.ok(fit('v8'));
  const { build } = state();
  assert.equal(rally.trialBest('CHOFU', stock, build), 0);
  await rally.finishTrial('CHOFU', stock, 25, null, build);
  assert.equal(rally.trialBest('CHOFU', stock, starterBuild), 33);
  assert.equal(rally.trialBest('CHOFU', stock, first), 29);
  assert.equal(rally.carBest('CHOFU', 'roadster'), 33);
  assert.equal(rally.carBest('CHOFU', 'comet'), 25);
  const run = createRun(null, stock, build);
  assert.ok(run.tuned);
  const checkpoint = snapshot(run);
  Object.assign(run, {
    status: 'running',
    progress: SCENES[0].end - 2.01,
    elapsed: 12,
    speed: 565,
    lane: 1,
  });
  step(run, { boost: true }, 0.04);
  run.lane = 0;
  for (let i = 0; i < 12; i++) step(run, { boost: true }, 0.25);
  const save = roadSnapshot(run, checkpoint);
  const restored = createRun(
    save,
    stock,
    createGarage(db, rally, tour).state().build,
  );
  assert.ok(restored.resumedRoad);
  assert.deepEqual(restored.build.engine, build.engine);
  assert.equal(restored.speed, 565);
  assert.equal(restored.progress, run.progress);
});

test('the 40% gearbox scales tuned cruise and boost once, without changing the ferry', () => {
  const { garage, state, finish, fit, rally, db, tour } = workshop('comet');
  finish(106);
  for (let i = 0; i <= 10; i++) assert.ok(fit('superEight'));
  const bare = state().build;
  assert.equal(bare.engine.cruise, 600);
  assert.equal(bare.engine.boost, 700);
  assert.ok(garage.fitPart('comet', 'gearbox', 'topSpeed', state().shop));
  assert.ok(garage.fitPart('comet', 'brakeKit', 'ceramic', state().shop));
  const { build } = createGarage(db, rally, tour).state();
  assert.equal(build.engine.cruise, 840);
  assert.equal(build.engine.boost, 980);
  assert.equal(drive(build, {}, 840).speed, 840);
  assert.equal(drive(build, { boost: true }, 980).speed, 980);
  assert.ok(drive(build, {}, 600).progress > drive(bare, {}, 600).progress);
  const { leg, turn } = CONTROL_WINDOWS[0];
  for (const progress of [turn + 0.1, leg.helm + 1]) {
    const extra = { progress, control: controlAt(progress).kind };
    const speed = extra.control === 'car' ? 340 : 29;
    const normal = drive(starterBuild, { boost: true }, speed, extra);
    const tuned = drive(build, { boost: true }, speed, extra);
    assert.equal(tuned.progress, normal.progress);
    assert.equal(tuned.speed, normal.speed);
  }
  assert.ok(garage.fitPart('comet', 'gearbox', 'stock', state().shop));
  assert.deepEqual(state().build.engine, bare.engine);
  assert.ok(garage.fitPart('comet', 'gearbox', 'topSpeed', state().shop));
  assert.deepEqual(state().build.engine, build.engine);
});

test('a four-digit rival burst can take a right exit and resume on the connector', () => {
  const { garage, state, finish, fit } = workshop('comet');
  finish(75);
  for (let i = 0; i <= 10; i++) assert.ok(fit('twinTurbo'));
  assert.ok(garage.fitPart('comet', 'gearbox', 'topSpeed', state().shop));
  const { build } = state();
  const run = createRun(null, stock, build);
  const checkpoint = snapshot(run);
  const peak = slingshotSpeed(build.engine.boost);
  assert.equal(peak, 1054);
  Object.assign(run, {
    status: 'running',
    elapsed: 12,
    progress: SCENES[0].end - 2.01,
    speed: peak,
    duel: { phase: 'won', burst: 2 },
    lane: 1,
  });
  step(run, { boost: true }, 0.04);
  assert.equal(run.turn, 1);
  run.lane = 0;
  for (let i = 0; i < 6; i++) step(run, { boost: true }, 0.25);
  assert.equal(run.speed, peak);
  run.duel = null;
  const save = roadSnapshot(run, checkpoint);
  assert.ok(save?.road);
  const restored = createRun(save, stock, build);
  assert.ok(restored.resumedRoad);
  assert.equal(restored.speed, peak);
  assert.equal(restored.turn, 1);
  save.road.speed = peak + 1;
  assert.ok(!createRun(save, stock, build).resumedRoad);
});
