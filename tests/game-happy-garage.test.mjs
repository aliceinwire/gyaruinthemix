import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createGarage,
  starterBuild,
  heartReach,
} from '../src/games/happy/garage.js';
import { createTour } from '../src/games/happy/tour.js';
import { createRally, stock } from '../src/games/happy/rally.js';
import {
  createRun,
  PICKUPS,
  createForkTrial,
  snapshot,
  step,
} from '../src/games/happy/simulation.js';
import { CONTROL_WINDOWS } from '../src/games/happy/controls.js';

import {
  boostDrain,
  boostRecovery,
  brakeBonus,
  impactDamage,
  linkSeconds,
  tuningPower,
} from '../src/games/happy/tuning.js';

const levels = (steering = 0, acceleration = 0) => ({
  steering,
  acceleration,
  brakes: 0,
  armor: 0,
  recharge: 0,
  chainWindow: 0,
});
const bonuses = ['heartTune', 'burstTune', 'passTune', 'landingTune'];

function storage() {
  const map = new Map(),
    keys = [];
  return {
    get length() {
      return map.size;
    },
    key: (i) => keys[i],
    setItem(k, v) {
      if (!map.has(k)) keys.push(k);
      map.set(k, v);
    },
    getItem: (k) => map.get(k) ?? null,
  };
}
function seedTuning(db, car, points) {
  for (const part of Object.keys(levels()))
    db.setItem(
      'gyaruinthemix.happy.garage.v1.clear.seed.' + car + '.' + part,
      car + '.0.' + part + ':' + points,
    );
}

function finish(garage, car, id, index = 2) {
  const reward = garage.clear(garage.state(car).build, id, index);
  return reward ? reward.awards[0] : null;
}

test('the two distinct completed exits award the Sprint across tours and reloads', () => {
  const db = storage(),
    rally = createRally(db),
    garage = createGarage(db, rally);
  for (const name of ['SHINJUKU', 'CHOFU', 'CHOFU']) rally.stamp(name);
  garage.select('sprint');
  assert.equal(garage.active(), 'roadster');
  assert.equal(
    garage.clear({ ...starterBuild, id: 'sprint' }, 'trial', 1),
    null,
  );
  rally.stamp('SHIBUYA');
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
    points: 1,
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
    points: 1,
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
  assert.deepEqual(g.state().progress, levels(12, 0));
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

test('a mixed build reaches the same rebuild goal and can keep tuning all six parts', () => {
  const db = storage();
  const rally = createRally(db);
  const garage = createGarage(db, rally);
  const parts = Object.keys(levels());
  for (const [i, part] of parts.entries()) {
    garage.target('roadster', part);
    const before = garage.state();
    assert.equal(before.target, part);
    assert.deepEqual(before.choices, []);
    const result = garage.clear(before.build, 'mix', i, true);
    assert.equal(result.reachedGoal, i === parts.length - 1);
    assert.equal(createGarage(db, rally).state().build[part], 1);
    assert.equal(garage.clear(before.build, 'mix', i, true), null);
  }
  assert.equal(garage.state().total, 12);
  assert.deepEqual(garage.state().choices, ['slalom', 'launch']);
  seedTuning(db, 'roadster', 292);
  for (let i = 0; i < 9; i++)
    garage.clear(garage.state().build, 'extra', i, true);
  const full = garage.state();
  assert.equal(full.total, 6 * 297);
  assert.equal(full.target, undefined);
  assert.deepEqual(garage.clear(full.build, 'extra', 12).awards, []);
  assert.equal(garage.state().shop.points, full.shop.points + 1);
  assert.equal(garage.clear(full.build, 'extra', 12), null);
  for (const part of parts) assert.equal(full.build[part], 100);
  assert.ok(garage.rebuild('roadster', 0, 'launch'));
  assert.deepEqual(garage.state().progress, levels());
  assert.equal(garage.clear(full.build, 'stale', 0), null);
});

test('every Garage level improves road stats without infinite boost, immunity or cross-lane pickups', () => {
  const db = storage();
  const garage = createGarage(db, createRally(db));
  const { thresholds, rebuildCost } = garage.state();
  assert.equal(rebuildCost, 12);
  assert.equal(thresholds.length, 101);
  assert.deepEqual(thresholds.slice(0, 5), [0, 1, 3, 6, 9]);
  for (let level = 1; level <= 100; level++) {
    seedTuning(db, 'roadster', thresholds[level]);
    const { build } = garage.state();
    for (const part of Object.keys(levels())) assert.equal(build[part], level);
    for (const value of [
      tuningPower,
      heartReach,
      brakeBonus,
      boostRecovery,
      linkSeconds,
    ])
      assert.ok(value(level) > value(level - 1));
    assert.ok(boostDrain(level) < boostDrain(level - 1));
    assert.ok(impactDamage(18, level) < impactDamage(18, level - 1));
  }
  assert.ok(heartReach(100) < 1);
  assert.ok(boostDrain(100) > 0);
  assert.equal(impactDamage(2, 100), 1);
});

test('brakes and recharge improve every level on the road without changing the ferry', () => {
  const sea = {
    progress: CONTROL_WINDOWS[0].leg.helm + 2,
    control: 'boat',
    speed: 30,
    boost: 20,
  };
  const brake = { brake: true };
  const boat = drive({}, brake, 0.25, sea);
  const spending = drive({}, { boost: true }, 0.5).boost;
  let previous = Infinity;
  for (let level = 0; level <= 3; level++) {
    const build = { brakes: level, recharge: level };
    const car = drive(build, brake, 0.25, { boost: 20 });
    assert.ok(car.speed < previous && car.speed > 125);
    previous = car.speed;
    assert.ok(Math.abs(car.boost - 20 - (9 + level * 2) * 0.25) < 1e-6);
    assert.equal(drive(build, {}, 0.5, { boost: 99 }).boost, 100);
    assert.equal(drive(build, { boost: true }, 0.5).boost, spending);
    const tunedBoat = drive(build, brake, 0.25, sea);
    assert.equal(tunedBoat.speed, boat.speed);
    assert.equal(tunedBoat.boost, boat.boost);
  }
});

test('every new part separates tuned scores and split times without changing historical keys', async () => {
  const db = storage();
  const rally = createRally(db);
  db.setItem(
    'gyaruinthemix.happy.rally.v1.trial.CHOFU.stock.0.roadster.1.0.standard',
    '39',
  );
  assert.equal(
    rally.trialBest('CHOFU', stock, { ...starterBuild, steering: 1 }),
    39,
  );
  await rally.finishTrial('CHOFU', stock, 40, null, starterBuild);
  for (const [i, part] of [
    'brakes',
    'armor',
    'recharge',
    'chainWindow',
  ].entries()) {
    const build = { ...starterBuild, [part]: 1 };
    assert.ok(createRun(null, stock, build).tuned);
    assert.equal(rally.trialBest('CHOFU', stock, build), 0);
    await rally.finishTrial('CHOFU', stock, 38 - i, null, build);
    assert.equal(rally.trialBest('CHOFU', stock, build), 38 - i);
  }
  assert.equal(rally.trialBest('CHOFU', stock, starterBuild), 40);
  assert.equal(rally.carBest('CHOFU', 'roadster'), 35);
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

test('new stamps and each permanent rebuild shorten tuning across Nakano restarts', () => {
  const db = storage(),
    rally = createRally(db),
    garage = createGarage(db, rally);
  let drive, index;
  for (const [generation, perk] of [
    'slalom',
    'launch',
    'draftKit',
    null,
  ].entries()) {
    drive = createRun().driveId;
    index = 0;
    while (garage.state().total < 12) {
      assert.equal(garage.state().build.crown, undefined);
      const { build } = garage.state();
      const receipt = garage.clear(build, drive, index, true);
      assert.equal(garage.clear(build, drive, index, true), null);
      assert.equal(
        receipt.awards.reduce((sum, award) => sum + award.points, 0),
        generation + 2,
      );
      assert.equal(receipt.reachedGoal, garage.state().total >= 12);
      index++;
    }
    assert.equal(index, [6, 4, 3, 3][generation]);
    assert.equal(Boolean(garage.state().build.crown), generation === 3);
    if (perk === 'draftKit') {
      for (const city of ['SHINJUKU', 'SHIBUYA', 'KAWASAKI'])
        garage.winRival('roadster', city, 'miki');
    }
    if (perk) assert.ok(garage.rebuild('roadster', generation, perk));
  }
  rally.stamp('SHIBUYA');
  rally.stamp('CHOFU');
  garage.select('sprint');
  const reopened = createGarage(db, rally);
  assert.equal(reopened.state().build.crown, undefined);
  assert.equal(reopened.state('roadster').build.crown, true);
  reopened.select('roadster');
  assert.deepEqual(reopened.state().choices, bonuses);
  assert.equal(
    garage.clear(garage.state().build, drive, index, true).reachedGoal,
    false,
  );
  assert.equal(reopened.state().build.crown, true);
  assert.deepEqual(reopened.state().choices, bonuses);
});

function crowned(db) {
  const prefix = 'gyaruinthemix.happy.garage.v1.';
  for (const [n, id] of ['slalom', 'draftKit', 'launch'].entries())
    db.setItem(prefix + 'roadster.rebuild.' + n, id);
  db.setItem(prefix + 'roadster.3.specialty', 'slalom');
  db.setItem(prefix + 'roadster.3.chain', 'reserve');
  for (const part of ['steering', 'acceleration'])
    db.setItem(
      prefix + 'clear.legacy.' + part,
      'roadster.3.' + Array(6).fill(part).join('.'),
    );
  return createGarage(db, createRally(db));
}

test('a crowned save can rebuild repeatedly, stack all four rewards and keep the other cars intact', () => {
  const db = storage();
  const garage = crowned(db);
  const rally = createRally(db);
  rally.stamp('SHIBUYA');
  rally.stamp('CHOFU');
  finish(garage, 'sprint', 'sprint');
  const other = garage.state('sprint');
  garage.target('roadster', 'auto');
  const ranks = { heartTune: 0, burstTune: 0, passTune: 0, landingTune: 0 };
  let index = 0;
  for (let gen = 3; gen < 20; gen++) {
    const before = garage.state();
    assert.equal(before.build.crown, true);
    assert.deepEqual(before.choices, bonuses);
    assert.equal(garage.rebuild('roadster', gen, 'launch'), false);
    const perk = bonuses[gen % bonuses.length];
    assert.ok(garage.rebuild('roadster', gen, perk));
    ranks[perk]++;
    assert.equal(garage.clear(before.build, 'road', index), null);
    assert.equal(garage.rebuild('roadster', gen, perk), false);
    assert.equal(garage.rebuild('roadster', gen + 1, perk), false);
    const reopened = createGarage(db, rally);
    const { build, chainPerk, progress, thresholds, auto } = reopened.state();
    assert.equal(build.generation, gen + 1);
    assert.deepEqual(build.ranks, ranks);
    assert.deepEqual(progress, levels());
    assert.equal(build.crown, true);
    assert.equal(build.draftKit, true);
    assert.equal(build.specialty, gen === 3 ? 'slalom' : 'launch');
    assert.equal(chainPerk, gen === 3 ? 'reserve' : 'overdrive');
    assert.ok(auto);
    assert.deepEqual(reopened.state('sprint'), other);
    if (gen === 3) {
      reopened.specialize('roadster', 'launch');
      reopened.equipChain('roadster', 'overdrive');
    }
    const firstStamp = gen % 2 === 1;
    const rate = gen + 2 + Number(firstStamp);
    const cost = reopened.state().rebuildCost;
    assert.equal(cost, 2 * thresholds[3]);
    const cities = Math.ceil(cost / rate);
    assert.ok(cities >= 2 && cities <= 3);
    for (let n = 0; n < cities; n++, index++) {
      const { awards, reachedGoal } = garage.clear(
        build,
        'road',
        index,
        firstStamp,
      );
      assert.equal(reopened.clear(build, 'road', index, firstStamp), null);
      assert.equal(reachedGoal, n === cities - 1);
      assert.equal(
        awards.reduce((sum, a) => sum + a.points, 0),
        rate,
      );
    }
    assert.equal(garage.state().total, cities * rate);
    assert.deepEqual(garage.state().choices, bonuses);
  }
});

test('older rank saves keep their generation and progress when adding a new bonus', () => {
  const db = storage();
  const garage = crowned(db);
  const prefix = 'gyaruinthemix.happy.garage.v1.';
  const old = { heartTune: 2, burstTune: 1 };
  db.setItem(prefix + 'roadster.ranks', JSON.stringify(old));
  db.setItem(prefix + 'clear.saved.0', 'roadster.6.steering:7');
  const { build, total } = garage.state();
  assert.equal(build.generation, 6);
  assert.deepEqual(build.ranks, { ...old, passTune: 0, landingTune: 0 });
  assert.equal(total, 7);
  garage.target('roadster', 'brakes');
  assert.ok(garage.clear(build, 'saved', 1).reachedGoal);
  assert.ok(garage.rebuild('roadster', 6, 'passTune'));
  const reopened = createGarage(db, createRally(db)).state();
  assert.equal(reopened.build.generation, 7);
  assert.deepEqual(reopened.build.ranks, {
    ...old,
    passTune: 1,
    landingTune: 0,
  });
  assert.equal(reopened.total, 0);
});

test('a failed bonus save can be retried once without losing the crown or duplicating ranks', () => {
  const db = storage();
  const garage = crowned(db);
  const other = createGarage(db, createRally(db));
  const before = garage.state();
  const set = db.setItem;
  db.setItem = (key, value) => {
    if (key.endsWith('roadster.ranks')) throw new Error('Full');
    set(key, value);
  };
  assert.equal(garage.rebuild('roadster', 3, 'heartTune'), false);
  assert.deepEqual(garage.state(), before);
  assert.deepEqual(other.state(), before);
  db.setItem = set;
  assert.ok(garage.rebuild('roadster', 3, 'burstTune'));
  assert.equal(other.rebuild('roadster', 3, 'heartTune'), false);
  assert.deepEqual(other.state().build.ranks, {
    heartTune: 0,
    burstTune: 1,
    passTune: 0,
    landingTune: 0,
  });
});

test('rank data cannot bypass a missing perk and late tuning receipts stay compact', () => {
  const db = storage();
  const key = 'gyaruinthemix.happy.garage.v1.roadster.ranks';
  db.setItem(key, JSON.stringify({ heartTune: 10000, burstTune: 0 }));
  assert.deepEqual(
    createGarage(db, createRally(db)).state().build,
    starterBuild,
  );
  const garage = crowned(db);
  const { build } = garage.state();
  assert.equal(build.generation, 10003);
  garage.clear(build, 'long', 0);
  assert.ok(
    db.getItem('gyaruinthemix.happy.garage.v1.clear.long.0').length < 60,
  );
  assert.deepEqual(garage.state().progress, levels(10004, 0));
  for (const invalid of [
    '{',
    'null',
    '{"heartTune":3}',
    '{"heartTune":-1,"burstTune":4}',
    '{"heartTune":1.5,"burstTune":0}',
    '{"heartTune":1e30,"burstTune":0}',
    '{"heartTune":1,"burstTune":2,"passTune":-1}',
    '{"heartTune":1,"burstTune":2,"landingTune":"3"}',
  ]) {
    db.setItem(key, invalid);
    assert.equal(garage.state().build.generation, 3);
    assert.equal(garage.state().build.crown, true);
  }
});

test('legacy receipts stack with a new city and overflow goes to the other part exactly once', () => {
  const db = storage(),
    rally = createRally(db);
  for (let i = 0; i < 296; i++)
    db.setItem(
      'gyaruinthemix.happy.garage.v1.clear.old.' + i,
      'roadster.0.steering',
    );
  const garage = createGarage(db, rally);
  assert.deepEqual(garage.clear(garage.state().build, 'new', 0, true).awards, [
    { part: 'steering', level: 100, upgraded: true, points: 1 },
    { part: 'acceleration', level: 1, upgraded: true, points: 1 },
  ]);
  const reopened = createGarage(db, rally);
  assert.equal(reopened.clear(reopened.state().build, 'new', 0, true), null);
  assert.equal(reopened.state().target, 'acceleration');
  assert.deepEqual(reopened.state().progress, levels(297, 1));
});

test('tuning helps without manual steering and the same perks leave boat controls alone', () => {
  const pickup = PICKUPS[0];
  const cross = (build, distance) =>
    drive(build, {}, 1 / 120, {
      boost: 10,
      progress: pickup.time - 0.001,
      lane: pickup.lane + (pickup.lane > 0 ? -distance : distance),
    });
  assert.equal(cross({}, 0.54).hearts, 0);
  assert.equal(cross({ steering: 1 }, 0.54).hearts, 1);
  assert.equal(cross({ steering: 2 }, 0.68).hearts, 0);
  assert.equal(cross({ steering: 3 }, 0.68).hearts, 1);
  assert.equal(cross({ specialty: 'slalom' }, 0).boost - cross({}, 0).boost, 8);
  for (const acceleration of [0, 1, 2, 3]) {
    const car = drive({ acceleration }, { boost: true }, 1);
    assert.ok(car.boosting);
    assert.ok(Math.abs(car.boost - (73 + 3 * acceleration)) < 1e-6);
    const boat = drive({ acceleration }, { boost: true }, 1, {
      progress: CONTROL_WINDOWS[0].leg.helm + 2,
      control: 'boat',
      speed: 30,
    });
    assert.ok(!boat.boosting);
    assert.ok(Math.abs(boat.boost - 73) < 1e-6);
  }
});

test('a chain can tune the other car just once per city across swaps and rebuilds', () => {
  const db = storage();
  const rally = createRally(db);
  const g = createGarage(db, rally);
  assert.equal(g.trainParked('roadster', 'UJI'), null);
  rally.stamp('SHIBUYA');
  rally.stamp('CHOFU');
  g.target('sprint', 'acceleration');
  assert.equal(g.trainParked('roadster', 'UJI'), 'sprint');
  assert.equal(g.trainParked('sprint', 'UJI'), null);
  assert.equal(g.trainParked('roadster', 'unknown'), null);
  assert.equal(g.trainParked('unknown', 'KYOTO'), null);
  const other = createGarage(db, rally);
  assert.equal(other.state('sprint').progress.acceleration, 1);
  assert.equal(other.trainParked('roadster', 'UJI'), null);
  assert.equal(other.state('roadster').progress.steering, 0);
  seedTuning(db, 'sprint', 297);
  assert.equal(other.state('sprint').total, 6 * 297);
  assert.equal(other.state('sprint').target, undefined);
  assert.equal(other.trainParked('roadster', 'AKASHI'), null);
  assert.ok(g.rebuild('sprint', 0, 'launch'));
  assert.equal(other.trainParked('roadster', 'UJI'), null);
  assert.equal(other.trainParked('roadster', 'KOBE'), 'sprint');
  assert.equal(other.state('sprint').progress.acceleration, 1);
});

test('rebuilds unlock individual burst choices and optional tuning by Chana', () => {
  const db = storage();
  const rally = createRally(db);
  const g = createGarage(db, rally);
  const id = 'roadster';
  g.target(id, 'auto');
  assert.equal(g.state().auto, false);
  for (let i = 0; i < 6; i++) g.clear(g.state().build, 'first', i, true);
  assert.ok(g.rebuild(id, 0, 'slalom'));
  assert.equal(g.state().chainPerk, 'reserve');
  g.equipChain(id, 'overdrive');
  assert.equal(g.state().chainPerk, 'reserve');
  g.target(id, 'auto');
  g.clear(g.state().build, 'next', 1, true);
  assert.equal(g.state().target, 'acceleration');
  g.clear(g.state().build, 'next', 2, true);
  assert.deepEqual(g.state().progress, levels(3, 3));
  assert.equal(g.state().target, 'brakes');
  for (let i = 3; i <= 4; i++) g.clear(g.state().build, 'next', i, true);
  assert.ok(g.rebuild(id, 1, 'launch'));
  assert.equal(g.state().chainPerk, 'overdrive');
  assert.equal(g.state().auto, true);
  g.target(id, 'steering');
  assert.equal(g.state().auto, false);
  for (const city of ['SHINJUKU', 'SHIBUYA', 'KAWASAKI'])
    g.winRival(id, city, 'miki');
  assert.ok(g.rebuild(id, 2, 'draftKit'));
  assert.equal(g.state().chainPerk, 'recovery');
  g.equipChain(id, 'reserve');
  const other = createGarage(db, rally);
  assert.deepEqual(other.state().perks, ['reserve', 'overdrive', 'recovery']);
  assert.equal(other.state().chainPerk, 'reserve');
  assert.equal(other.state().build.specialty, 'launch');
  assert.equal(other.state('sprint').chainPerk, undefined);
});

test('four different regions unlock the Comet on the first tour, independent of Shinjuku exits', () => {
  const db = storage();
  const rally = createRally(db);
  const tour = createTour(db);
  const g = createGarage(db, rally, tour);
  rally.stamp('CHOFU');
  for (const city of ['SHINJUKU', 'CHOFU', 'YOKOHAMA', 'MISHIMA', 'NAGOYA'])
    tour.burst(city);
  assert.equal(g.owns('comet'), false);
  assert.equal(finish(g, 'comet', 'locked'), null);
  g.select('comet');
  assert.equal(g.active(), 'roadster');
  tour.burst('OTSU');
  assert.equal(g.owns('comet'), true);
  assert.equal(g.owns('sprint'), false);
  assert.equal(g.active(), 'roadster');
  g.select('comet');
  for (let i = 0; i < 6; i++) g.clear(g.state().build, 'drive', i, true);
  const restored = createGarage(db, createRally(db), createTour(db));
  assert.equal(restored.active(), 'comet');
  assert.ok(restored.rebuild('comet', 0, 'launch'));
  assert.equal(restored.state().chainPerk, 'overdrive');
  assert.equal(restored.state('roadster').build.generation, 0);
  assert.equal(restored.state('sprint').build.generation, 0);
  assert.equal(restored.owns('sprint'), false);
  assert.equal(restored.trainParked('comet', 'OSAKA'), 'roadster');
  assert.equal(restored.trainParked('roadster', 'OSAKA'), null);
});

test('parked training shares progress and skips a full or locked car', () => {
  const db = storage();
  const rally = createRally(db);
  const tour = createTour(db);
  const g = createGarage(db, rally, tour);
  for (const city of ['NAKANO', 'HAKONE', 'NAGOYA', 'UJI']) tour.burst(city);
  assert.equal(g.trainParked('roadster', 'UJI'), 'comet');
  rally.stamp('SHIBUYA');
  rally.stamp('CHOFU');
  assert.equal(g.trainParked('roadster', 'KOBE'), 'sprint');
  assert.equal(g.trainParked('sprint', 'KOBE'), null);
  assert.equal(g.trainParked('roadster', 'AKASHI'), 'sprint');
  assert.equal(g.trainParked('roadster', 'OKAYAMA'), 'comet');
  seedTuning(db, 'sprint', 297);
  assert.equal(g.trainParked('roadster', 'HIROSHIMA'), 'comet');
  assert.equal(g.trainParked('roadster', 'IWAKUNI'), 'comet');
  assert.ok(g.rebuild('sprint', 0, 'launch'));
  assert.equal(g.trainParked('roadster', 'FUKUOKA'), 'comet');
  assert.deepEqual(g.state('roadster').progress, levels());
});

test('a failed rebuild leaves the current generation intact and can be retried once', () => {
  for (const key of ['1.chain', '1.specialty', 'rebuild.0']) {
    const db = storage();
    const open = () => createGarage(db, createRally(db));
    const garage = open();
    for (let i = 0; i < 6; i++) garage.clear(starterBuild, 'first', i, true);
    const before = garage.state();
    const set = db.setItem;
    db.setItem = (name, value) => {
      if (name.endsWith('roadster.' + key))
        throw new DOMException('Full', 'QuotaExceededError');
      set(name, value);
    };
    assert.equal(garage.rebuild('roadster', 0, 'launch'), false);
    assert.deepEqual(garage.state(), before);
    assert.deepEqual(open().state(), before);

    db.setItem = set;
    const other = open();
    assert.ok(garage.rebuild('roadster', 0, 'launch'));
    assert.equal(other.rebuild('roadster', 0, 'slalom'), false);
    assert.deepEqual(open().state().build, {
      ...starterBuild,
      generation: 1,
      specialty: 'launch',
    });
    assert.equal(other.state().chainPerk, 'overdrive');
    assert.deepEqual(other.state().progress, levels());
  }
});

test('legacy equipment and an early draft kit survive a partial write and reload', () => {
  const db = storage();
  const prefix = 'gyaruinthemix.happy.garage.v1.roadster.';
  for (const [key, value] of Object.entries({
    'rebuild.0': 'slalom',
    'rebuild.1': 'launch',
    specialty: 'slalom',
    chain: 'reserve',
  }))
    db.setItem(prefix + key, value);
  const garage = createGarage(db, createRally(db));
  for (const city of ['SHINJUKU', 'CHOFU', 'KAWASAKI'])
    garage.winRival('roadster', city, 'miki');
  const before = garage.state();
  assert.equal(before.build.specialty, 'slalom');
  assert.equal(before.chainPerk, 'reserve');
  const set = db.setItem;
  db.setItem = (key, value) => {
    if (key === prefix + 'rebuild.2') throw new Error('interrupted');
    set(key, value);
  };
  assert.equal(garage.rebuild('roadster', 2, 'draftKit'), false);
  assert.deepEqual(garage.state(), before);
  db.setItem = set;
  assert.ok(garage.rebuild('roadster', 2, 'draftKit'));
  const restored = createGarage(db, createRally(db)).state();
  assert.equal(restored.build.generation, 3);
  assert.equal(restored.build.specialty, 'slalom');
  assert.equal(restored.chainPerk, 'recovery');
  assert.equal(restored.build.draftKit, true);
});
