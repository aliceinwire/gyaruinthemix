import assert from 'node:assert/strict';
import test from 'node:test';
import { createGarage, starterBuild } from '../src/games/happy/garage.js';
import { createRally, stock } from '../src/games/happy/rally.js';
import {
  createRun,
  createForkTrial,
  snapshot,
  step,
} from '../src/games/happy/simulation.js';
import { CONTROL_WINDOWS } from '../src/games/happy/controls.js';

function storage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i],
    setItem: (k, v) => map.set(k, v),
    getItem: (k) => map.get(k) ?? null,
  };
}
function finish(garage, car, id, index = 2) {
  return garage.clear(garage.state(car).build, id, index);
}

test('the two distinct completed exits award the Sprint across tours and reloads', () => {
  const db = storage(),
    rally = createRally(db),
    garage = createGarage(db, rally);
  for (const name of ['SHINJUKU', 'CHOFU', 'CHOFU'])
    rally.complete({ name }, stock);
  garage.select('sprint');
  assert.equal(garage.active(), 'roadster');
  assert.equal(
    garage.clear({ ...starterBuild, id: 'sprint' }, 'trial', 1),
    null,
  );
  rally.complete({ name: 'SHIBUYA' }, stock);
  garage.select('sprint');
  assert.equal(createGarage(db, createRally(db)).active(), 'sprint');
});

test('city receipts survive checkpoint retries and pages while real replays advance the selected part', () => {
  const db = storage(),
    garage = createGarage(db, createRally(db)),
    second = createGarage(db, createRally(db));
  const tour = createRun();
  garage.target('roadster', 'acceleration');
  assert.deepEqual(finish(garage, 'roadster', tour.driveId), {
    part: 'acceleration',
    level: 1,
    upgraded: true,
  });
  second.target('roadster', 'steering');
  assert.equal(
    finish(second, 'roadster', createRun(snapshot(tour)).driveId),
    null,
  );
  assert.deepEqual(finish(second, 'roadster', tour.driveId, 3), {
    part: 'steering',
    level: 1,
    upgraded: true,
  });
  assert.equal(
    finish(garage, 'roadster', createForkTrial().driveId).upgraded,
    false,
  );
  assert.equal(finish(garage, 'roadster', createForkTrial().driveId).level, 2);
  assert.equal(garage.state().progress.acceleration, 1);
});

test('both rebuilds reset just the chosen car, preserve the album and records, and reject stale attempts', async () => {
  const db = storage(),
    rally = createRally(db),
    g = createGarage(db, rally);
  rally.stamp('CHOFU');
  rally.stamp('SHIBUYA');
  g.target('sprint', 'acceleration');
  finish(g, 'sprint', 'other');
  const sprint = g.state('sprint');
  const stale = g.state('roadster').build;
  await rally.finishTrial('CHOFU', stock, 30, null, stale);
  assert.equal(g.rebuild('roadster', 0, 'slalom'), false);
  for (let i = 0; i < 12; i++) finish(g, 'roadster', 'first' + i);
  assert.deepEqual(g.state().progress, { steering: 6, acceleration: 6 });
  assert.ok(g.rebuild('roadster', 0, 'slalom'));
  assert.equal(g.rebuild('roadster', 0, 'launch'), false);
  assert.equal(g.clear(stale, 'older', 2), null);
  assert.equal(finish(g, 'roadster', 'first0'), null);
  const rebuilt = g.state().build;
  assert.deepEqual(rebuilt, {
    ...starterBuild,
    generation: 1,
    specialty: 'slalom',
  });
  assert.deepEqual(g.state('sprint'), sprint);
  assert.equal(rally.trialBest('CHOFU', stock, stale), 30);
  assert.equal(rally.trialBest('CHOFU', stock, rebuilt), 0);
  await rally.finishTrial('CHOFU', stock, 29, null, rebuilt);
  assert.equal(rally.carBest('CHOFU', 'roadster'), 29);
  assert.deepEqual(rally.cities.sort(), ['CHOFU', 'SHIBUYA']);
  for (let i = 0; i < 12; i++) finish(g, 'roadster', 'second' + i);
  assert.equal(g.rebuild('roadster', 1, 'slalom'), false);
  assert.ok(g.rebuild('roadster', 1, 'launch'));
  g.specialize('roadster', 'slalom');
  assert.deepEqual(createGarage(db, rally).state().unlocks, [
    'slalom',
    'launch',
  ]);
  assert.equal(g.state().build.specialty, 'slalom');
  for (let i = 0; i < 12; i++) finish(g, 'roadster', 'third' + i);
  assert.equal(g.rebuild('roadster', 2, 'launch'), false);
  assert.equal(g.rebuild('sprint', 0, 'slalom'), false);
});

function drive(build, input, seconds, initial = {}) {
  const run = createRun(null, stock, { ...starterBuild, ...build });
  Object.assign(run, { status: 'running', speed: 340 }, initial);
  for (let i = 0; i < seconds * 120; i++) step(run, input, 1 / 120);
  return run;
}
test('cars, tuning levels and both permanent specialties change road driving on the first run', () => {
  const turn = (build) => drive(build, { steer: 1 }, 0.15).lane;
  assert.ok(turn({ id: 'sprint' }) > turn({}));
  assert.ok(turn({ steering: 3 }) > turn({ steering: 1 }));
  const reverse = (build) =>
    drive(build, { steer: -1 }, 0.075, { velocity: 2.8 }).velocity;
  assert.ok(reverse({ specialty: 'slalom' }) < reverse({}));
  const exit = (build) => {
    const run = drive(build, { brake: true }, 0.6);
    step(run, {}, 0.25);
    return run.speed;
  };
  assert.ok(exit({ acceleration: 3 }) > exit({ acceleration: 1 }));
  assert.ok(exit({ specialty: 'launch' }) > exit({}));
  const tapping = drive({ specialty: 'launch' }, { brake: true }, 0.1);
  step(tapping, {}, 0.1);
  assert.equal(tapping.exitTime, 0);
  const sea = CONTROL_WINDOWS[0].leg.helm + 2;
  const boat = (build) =>
    drive(build, { steer: 1, boost: true }, 0.1, {
      progress: sea,
      control: 'boat',
      speed: 30,
    });
  const standard = boat({}),
    tuned = boat({
      id: 'sprint',
      steering: 3,
      acceleration: 3,
      specialty: 'launch',
    });
  assert.equal(tuned.lane, standard.lane);
  assert.equal(tuned.speed, standard.speed);
});

test('wins in distinct cities qualify only the winning car for its permanent draft kit', () => {
  const db = storage(),
    rally = createRally(db),
    garage = createGarage(db, rally);
  const first = garage.state().build;
  assert.deepEqual(
    garage.rivals().invited.map((r) => r.id),
    ['miki'],
  );
  garage.preferRival('rin');
  assert.equal(garage.rivals().preferred, undefined);
  garage.clear(first, 'tour', 1);
  for (const city of ['SHINJUKU', 'CHOFU', 'CHOFU'])
    garage.winRival('roadster', city, 'miki');
  assert.equal(garage.state().wins, 2);
  assert.equal(garage.rebuild('roadster', 0, 'draftKit'), false);
  for (const city of ['SHIBUYA', 'CHOFU']) rally.stamp(city);
  garage.winRival('sprint', 'KAWASAKI', 'aya');
  const sprint = garage.state('sprint');
  assert.equal(garage.rebuild('roadster', 0, 'draftKit'), false);
  garage.winRival('roadster', 'KAWASAKI', 'aya');
  garage.preferRival('rin');
  assert.ok(garage.rebuild('roadster', 0, 'draftKit'));
  const restored = createGarage(db, createRally(db));
  assert.equal(restored.rivals().preferred.id, 'rin');
  assert.equal(restored.state().wins, 3);
  assert.deepEqual(restored.state().build, {
    ...starterBuild,
    generation: 1,
    draftKit: true,
  });
  assert.deepEqual(restored.state('sprint'), sprint);
  assert.equal(restored.clear(first, 'late', 2), null);
  assert.equal(restored.rebuild('roadster', 1, 'draftKit'), false);
  for (const perk of ['launch', 'slalom']) {
    for (let i = 0; i < 12; i++) finish(restored, 'roadster', perk + i);
    assert.ok(
      restored.rebuild('roadster', restored.state().build.generation, perk),
    );
  }
  assert.equal(restored.state().build.draftKit, true);
  assert.equal(restored.state().build.generation, 3);
});
