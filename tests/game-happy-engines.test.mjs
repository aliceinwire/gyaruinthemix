import test from 'node:test';
import assert from 'node:assert/strict';
import { createGarage, starterBuild } from '../src/games/happy/garage.js';
import { createRally, stock } from '../src/games/happy/rally.js';
import { CONTROL_WINDOWS, controlAt } from '../src/games/happy/controls.js';
import { engineOffer, readEngines } from '../src/games/happy/engines.js';
import { SCENES } from '../src/games/happy/route.js';
import { roadSnapshot } from '../src/games/happy/road-save.js';
import { createRun, snapshot, step } from '../src/games/happy/simulation.js';

function workshop() {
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
  const garage = createGarage(db, rally);
  const state = () => garage.state('roadster');
  const fit = (id) => garage.fitEngine('roadster', id, state().engines);
  let index = 0;
  const finish = (count) => {
    for (let i = 0; i < count; i++)
      garage.clear(state().build, 'tour', index++, true);
  };
  return { db, garage, rally, state, fit, finish };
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
  assert.equal(state().engines.points, 1);
  assert.equal(fit('gt'), false);
  assert.equal(fit('missing'), false);
  assert.equal(garage.fitEngine('sprint', 'gt', state().engines), false);
  rally.stamp('SHIBUYA');
  rally.stamp('CHOFU');
  assert.equal(garage.trainParked('roadster', 'UJI'), 'sprint');
  assert.equal(garage.state('sprint').engines.points, 0);
  finish(2);
  assert.equal(garage.clear(state().build, 'tour', 1), null);
  assert.equal(state().engines.points, 3);
  assert.ok(fit('gt'));
  assert.equal(state().engines.points, 0);
  assert.equal(fit('gt'), false);
  assert.equal(state().total, 6);
  finish(3);
  assert.ok(fit('gt'));
  const before = state();
  assert.ok(garage.rebuild('roadster', 0, 'slalom'));
  const after = createGarage(db, createRally(db)).state();
  assert.equal(after.total, 0);
  assert.deepEqual(after.engines, before.engines);
  assert.deepEqual(after.build.engine, {
    id: 'gt',
    level: 1,
    cruise: 360,
    boost: 436,
  });
  assert.equal(garage.clear(before.build, 'stale', 42), null);
  assert.equal(state().engines.points, 2);
  assert.equal(garage.state('sprint').build.engine, undefined);
});

test('buying, fitting and upgrading are atomic and stale actions cannot spend twice', () => {
  const { db, rally, state, fit, finish } = workshop();
  finish(14);
  const other = createGarage(db, rally);
  const original = state().engines;
  const save = db.setItem;
  db.setItem = () => {
    throw new Error('Storage full');
  };
  assert.equal(fit('turbo'), false);
  assert.deepEqual(state().engines, original);
  db.setItem = save;
  assert.ok(fit('turbo'));
  assert.equal(other.fitEngine('roadster', 'turbo', original), false);
  const bought = state().engines;
  assert.equal(bought.points, 8);
  assert.ok(fit('turbo'));
  assert.equal(other.fitEngine('roadster', 'turbo', bought), false);
  assert.ok(fit('gt'));
  assert.ok(fit('gt'));
  assert.ok(fit('gt'));
  assert.ok(fit('stock'));
  assert.equal(state().build.engine, undefined);
  assert.ok(fit('stock'));
  assert.ok(fit('turbo'));
  assert.deepEqual(other.state().engines, {
    fitted: 'turbo',
    levels: { stock: 1, turbo: 1, gt: 2 },
    points: 1,
  });
  assert.equal(state().build.engine.boost, 454);
  assert.ok(fit('gt'));
  assert.equal(state().build.engine.cruise, 365);
  assert.equal(state().engines.points, 1);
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
    assert.deepEqual(readEngines(value, 5), {
      fitted: 'stock',
      levels: { stock: 0 },
      points: 5,
    });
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
  for (const [id, price, cruise, boost, dc, db] of [
    ['stock', 0, 340, 425, 2, 2],
    ['gt', 3, 355, 433, 5, 3],
    ['turbo', 6, 348, 450, 3, 4],
    ['v6', 12, 360, 442, 4, 4],
  ]) {
    const { state, fit, finish } = workshop();
    finish(40);
    if (price) assert.ok(fit(id));
    let previous = 0;
    for (let level = 0; level <= 10; level++) {
      const { build, engines } = state();
      const normal = cruise + level * dc;
      const fast = boost + level * db;
      const run = drive(build, {}, normal);
      assert.equal(run.speed, normal);
      assert.ok(run.progress > previous);
      previous = run.progress;
      assert.equal(drive(build, { boost: true }, fast).speed, fast);
      assert.ok(fast > normal + 55 && fast + 40 < 535);
      if (level === 10) break;
      assert.equal(engineOffer(engines, id).cost, 1 + Math.floor(level / 3));
      assert.ok(fit(id));
    }
    assert.equal(fit(id), false);
    assert.equal(state().engines.points, 40 - price - 22);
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

test('the fastest boost keeps chain and slingshot gains, braking and ferry handling intact', () => {
  const { state, fit, finish } = workshop();
  finish(32);
  for (let i = 0; i <= 10; i++) assert.ok(fit('turbo'));
  const { engine } = state().build;
  const build = { ...starterBuild, engine };
  const burst = createRun(null, stock, build);
  Object.assign(burst, { status: 'running', speed: 490 });
  burst.chain.points = 5;
  step(burst, {}, 0.25);
  assert.ok(burst.speed > 490 && burst.speed < 530);
  const passing = drive(build, {}, 535, { duel: { phase: 'won', burst: 1 } });
  assert.equal(passing.speed, 535);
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
  const { db, state, fit, finish, rally } = workshop();
  finish(28);
  assert.ok(fit('turbo'));
  const first = { ...starterBuild, engine: state().build.engine };
  await rally.finishTrial('CHOFU', stock, 33, null, starterBuild);
  await rally.finishTrial('CHOFU', stock, 29, null, first);
  for (let i = 0; i < 10; i++) assert.ok(fit('turbo'));
  const build = { ...starterBuild, engine: state().build.engine };
  assert.equal(rally.trialBest('CHOFU', stock, build), 0);
  await rally.finishTrial('CHOFU', stock, 25, null, build);
  assert.equal(rally.trialBest('CHOFU', stock, starterBuild), 33);
  assert.equal(rally.trialBest('CHOFU', stock, first), 29);
  assert.equal(rally.carBest('CHOFU', 'roadster'), 25);
  const run = createRun(null, stock, build);
  assert.ok(run.tuned);
  const checkpoint = snapshot(run);
  Object.assign(run, {
    status: 'running',
    progress: SCENES[0].end - 2.01,
    elapsed: 12,
    speed: 490,
    lane: 1,
  });
  step(run, { boost: true }, 0.04);
  run.lane = 0;
  for (let i = 0; i < 12; i++) step(run, { boost: true }, 0.25);
  const save = roadSnapshot(run, checkpoint);
  const restored = createRun(
    save,
    stock,
    createGarage(db, rally).state().build,
  );
  assert.ok(restored.resumedRoad);
  assert.deepEqual(restored.build.engine, build.engine);
  assert.equal(restored.speed, 490);
  assert.equal(restored.progress, run.progress);
});
