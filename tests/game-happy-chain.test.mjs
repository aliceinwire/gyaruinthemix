import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createForkTrial,
  createRun,
  PICKUPS,
  snapshot,
  step,
} from '../src/games/happy/simulation.js';
import { CHAIN_GOAL, chargeChain } from '../src/games/happy/chain.js';
import { controlAt, CONTROL_WINDOWS } from '../src/games/happy/controls.js';
import { starterBuild } from '../src/games/happy/garage.js';
import { cityIndexAt, SCENES } from '../src/games/happy/itinerary.js';
import { TRAFFIC } from '../src/games/happy/traffic.js';

function drive(build = {}) {
  return Object.assign(
    createRun(null, undefined, { ...starterBuild, ...build }),
    {
      status: 'running',
      speed: 340,
    },
  );
}
const dt = 1 / 120;
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' vs ' + expected);
}
function place(run, progress, lane) {
  Object.assign(run, { progress, checkpoint: cityIndexAt(progress), lane });
}

test('the opening two hearts and a clean pass release a linked burst at every frame rate', () => {
  for (const fps of [30, 60, 120]) {
    const run = drive();
    for (let i = 0; i < 5 * fps; i++) step(run, { boost: true }, 1 / fps);
    assert.equal(run.hearts, 2);
    assert.equal(run.chain.count, 1);
    assert.equal(run.chain.points, 0);
    assert.equal(run.chain.last, 'burst');
    assert.equal(run.chain.lastLinked, true);
    assert.equal(run.chain.gain, 3);
    near(run.chain.burst + run.elapsed - run.chain.lastAt + dt, 1.75);
    assert.ok(run.speed > 425 && run.speed < 465);
  }
});

test('centered adjacent passes need a recent lane change or boost, and both bumpers clear', () => {
  const car = TRAFFIC[0];
  const pass = (lane, input, movedAt) => {
    const run = drive();
    place(run, car.passTime - 0.01, lane);
    run.elapsed = 5;
    run.chain.movedAt = movedAt;
    step(run, input, 0.015);
    assert.equal(run.chain.points, 0);
    step(run, input, 0.1);
    return run.chain.points;
  };
  assert.equal(pass(0, {}, 2.9), 0);
  assert.equal(pass(0, {}, 3.2), 1);
  assert.equal(pass(0, { boost: true }, 0), 1);
  assert.equal(pass(1, { boost: true }, 0), 0);
  const pushed = drive();
  place(pushed, car.passTime - 0.01, 0);
  pushed.traffic.set(car.id, {
    lateral: 0,
    velocity: 0,
    depth: 18,
    push: -100,
    impact: 0,
    cooldown: 0,
  });
  step(pushed, { boost: true }, 0.055);
  assert.equal(pushed.chain.points, 0);
  step(pushed, { boost: true }, 0.1);
  assert.equal(pushed.chain.points, 1);
  const run = drive();
  place(run, car.passTime - 1, 1);
  for (let i = 0; i < 140; i++) {
    const steer = -run.lane * 7 - run.velocity * 0.5;
    step(run, { steer }, dt);
  }
  assert.equal(run.hearts, 1);
  assert.equal(run.chain.last, 'link');
  assert.equal(run.chain.points, 4);
});

test('pass bonuses pay once after clearing an adjacent vehicle, never for contact, distant passes or trials', () => {
  const car = TRAFFIC[0];
  function pass(rank, lane, trial, seconds) {
    const run = drive({ ranks: { passTune: rank } });
    place(run, car.passTime - 0.01, lane);
    Object.assign(run, { boost: 25, trial });
    step(run, {}, seconds);
    return run;
  }
  for (const [lane, trial, duration, pays] of [
    [0, false, 0.015, false],
    [0, false, 0.12, true],
    [0, false, 0.5, true],
    [car.lane, false, 0.5, false],
    [-car.lane, false, 0.5, false],
    [0, true, 0.5, false],
  ]) {
    const base = pass(0, lane, trial, duration);
    const tuned = pass(3, lane, trial, duration);
    near(tuned.score - base.score, pays ? 150 : 0);
    near(tuned.boost - base.boost, pays ? 3 : 0);
  }
});

test('armor absorbs one HP per level without cancelling traffic impacts', () => {
  const car = TRAFFIC[0];
  for (let armor = 0; armor <= 3; armor++) {
    const run = drive({ armor });
    place(run, car.passTime - 0.01, car.lane);
    step(run, {}, 0.02);
    assert.equal(run.health, 82 + armor);
    assert.ok(run.collision > 0 && run.speed < 200);
  }
});

test('each chain timing level adds 200 ms for linking hearts and passes in either order', () => {
  for (const first of ['pass', 'heart']) {
    for (let level = 0; level <= 3; level++) {
      for (const delay of [0, dt]) {
        const run = drive({ chainWindow: level });
        run.boosting = true;
        chargeChain(run, first);
        run.elapsed = 1 + level / 5 + delay;
        chargeChain(run, first === 'heart' ? 'pass' : 'heart');
        assert.equal(run.chain.linked, delay === 0);
        assert.equal(run.chain.points, delay === 0 ? 4 : 2);
      }
    }
  }
});

test('a heart and pass link in either order for one second, once per pair', () => {
  for (const [first, second] of [
    ['heart', 'pass'],
    ['pass', 'heart'],
  ]) {
    const run = drive();
    run.boosting = true;
    chargeChain(run, first);
    run.elapsed = 1;
    chargeChain(run, second);
    assert.equal(run.chain.points, 4);
    assert.equal(run.chain.linked, true);
    chargeChain(run, first);
    assert.equal(run.chain.last, first);
    assert.equal(run.chain.points, CHAIN_GOAL);
    const late = drive();
    late.boosting = true;
    chargeChain(late, first);
    late.elapsed = 1 + dt;
    chargeChain(late, second);
    assert.equal(late.chain.points, 2);
    assert.equal(late.chain.linked, false);
  }
});

test('Sprint gains an extra pass point and each road event affects its own reward', () => {
  const run = drive({ id: 'sprint' });
  run.boosting = true;
  run.chain.event = 'mountain';
  chargeChain(run, 'pass');
  assert.equal(run.chain.points, 3);
  run.chain.event = 'coast';
  run.elapsed = 2;
  chargeChain(run, 'heart');
  assert.equal(run.chain.points, CHAIN_GOAL);
  run.chain.event = 'express';
  step(run, {}, dt);
  near(run.chain.burst, 1.75 - dt);
});

test('chain perks extend the current burst or pay once on release, within limits', () => {
  for (const chainPerk of ['recovery', 'reserve', 'overdrive']) {
    const run = drive({ chainPerk });
    assert.equal(run.tuned, true);
    run.health = run.boost = 60;
    run.chain.points = CHAIN_GOAL;
    step(run, { boost: true }, 0.1);
    near(run.health, chainPerk === 'recovery' ? 65 : 60);
    near(run.boost, chainPerk === 'reserve' ? 80.9 : 60.9);
    chargeChain(run, 'pass');
    near(run.chain.burst, chainPerk === 'overdrive' ? 1.55 : 1.15);
    run.chain.burst = 2.4;
    chargeChain(run, 'pass');
    near(run.chain.burst, chainPerk === 'overdrive' ? 2.5 : 2.4);
  }
});

test('stacked bonuses pay for each road heart and each released burst, once per event', () => {
  const ranks = { heartTune: 2, burstTune: 3 };
  const pickup = PICKUPS[0];
  function cross(bonus, trial = false, boost = 10) {
    const run = drive({ specialty: 'slalom', ranks: bonus });
    place(run, pickup.time - 0.001, pickup.lane);
    Object.assign(run, { boost, trial });
    step(run, {}, dt);
    assert.equal(run.hearts, 1);
    return run;
  }
  near(cross(ranks).boost - cross().boost, 2);
  near(cross(ranks).score - cross().score, 50);
  near(cross(ranks, false, 99).boost, 100);
  near(cross(ranks, true).boost, cross(undefined, true).boost);
  near(cross(ranks, true).score, cross(undefined, true).score);
  function burst(bonus, hp = 40) {
    const run = drive({ chainPerk: 'recovery', ranks: bonus });
    run.health = hp;
    run.chain.points = CHAIN_GOAL;
    step(run, { brake: true }, 0.1);
    assert.equal(run.health, hp);
    for (let i = 0; i < 30; i++) step(run, {}, dt);
    assert.equal(run.chain.count, 1);
    return run;
  }
  near(burst(ranks).score - burst().score, 375);
  near(burst(ranks).health, 48);
  near(burst(ranks, 98).health, 100);
});

test('braking and rival maneuvers defer bursts, and neither free boost spends the tank', () => {
  const run = createRun(null, { tune: 'base', capacity: 18 });
  run.status = 'running';
  run.speed = 340;
  run.tank.charge = 2;
  run.chain.points = CHAIN_GOAL;
  step(run, { brake: true, boost: true }, 0.1);
  assert.ok(run.speed < 340);
  for (const phase of ['drafting', 'wait', 'ready', 'passing']) {
    run.duel = { phase, burst: 0 };
    step(run, {}, dt);
    assert.equal(run.chain.count, 0);
  }
  run.duel = { phase: 'won', burst: 1 };
  run.boost = 0;
  step(run, { boost: true }, 0.25);
  assert.equal(run.chain.points, CHAIN_GOAL);
  assert.equal(run.tank.charge, 2);
  near(run.boost, 2.25);
  run.duel = null;
  run.boost = 0;
  step(run, { boost: true }, 0.25);
  assert.equal(run.chain.count, 1);
  assert.equal(run.tank.charge, 2);
  near(run.boost, 2.25);
  step(run, { brake: true }, 0.1);
  near(run.chain.burst, 1);
  assert.equal(run.chain.active, false);
});

test('a rival win pays once, while rival contact, traffic and the shoulder break the chain', () => {
  for (const hit of [true, false]) {
    const run = drive();
    place(run, 18.1, hit ? 1 : 0);
    run.routeChoices['shinjuku-cities'] = 1;
    step(run, {}, dt);
    run.chain.points = 1;
    run.duel.position = run.progress - (hit ? 0 : 0.15);
    step(run, {}, 0.1);
    assert.equal(run.chain.last, hit ? 'break' : 'rival');
    assert.equal(run.chain.points, hit ? 0 : 4);
  }
  for (const lane of [TRAFFIC[0].lane, 1.38]) {
    const run = drive();
    place(run, TRAFFIC[0].passTime - 0.01, lane);
    chargeChain(run, 'heart');
    run.chain.points = 3;
    step(run, { boost: true }, 0.1);
    assert.equal(run.chain.last, 'break');
    assert.equal(run.chain.points, 0);
    assert.equal(run.chain.pending, null);
  }
});

test('sea crossings, guided sections and trials never trigger or charge the chain', () => {
  const { turn } = CONTROL_WINDOWS[0];
  const boatHeart = PICKUPS.find((heart) => heart.mode === 'boat');
  for (const progress of [turn + 0.1, boatHeart.time - 0.001]) {
    const run = drive();
    place(run, progress, boatHeart.lane);
    run.control = controlAt(progress).kind;
    run.chain.points = CHAIN_GOAL;
    step(run, {}, 0.1);
    assert.equal(run.chain.count, 0);
    if (run.control === 'boat') assert.equal(run.hearts, 1);
  }
  const trial = createForkTrial();
  trial.status = 'running';
  const heart = PICKUPS.find((item) => item.time > trial.progress);
  place(trial, heart.time - 0.001, heart.lane);
  step(trial, { boost: true }, dt);
  assert.equal(trial.hearts, 1);
  assert.equal(trial.chain.points, 0);
});

test('only banked points, links and burst counts survive checkpoint retries', () => {
  const run = drive();
  place(run, SCENES[0].end - 0.001, 1);
  Object.assign(run.chain, { points: 4, count: 2, linked: true, burst: 0.8 });
  step(run, {}, dt);
  assert.equal(run.checkpoint, 1);
  const saved = snapshot(run);
  assert.deepEqual(saved.chain, { points: 4, count: 2, linked: true });
  run.chain.points = CHAIN_GOAL;
  step(run, {}, 0.1);
  run.health = 1;
  run.lane = 2;
  step(run, {}, dt);
  assert.equal(run.crash.fatal, true);
  assert.deepEqual(snapshot(run).chain, saved.chain);
  const restored = createRun(saved);
  assert.equal(restored.chain.points, 4);
  assert.equal(restored.chain.count, 2);
  assert.equal(restored.chain.linked, true);
  assert.equal(restored.chain.burst, 0);
  for (const chain of [undefined, { points: 6, linked: true, count: -2 }]) {
    assert.deepEqual(createRun({ ...saved, chain }).chain, createRun().chain);
  }
});

test('Overdrive rewards the same clean pass during a free burst after letting go', () => {
  function driveOpening(hold) {
    const run = drive({
      generation: 1,
      specialty: 'launch',
      chainPerk: 'overdrive',
    });
    run.speed = 0;
    for (let i = 0; i < 426; i++)
      step(run, { boost: hold || run.chain.count === 0 }, 1 / 60);
    return run;
  }
  const held = driveOpening(true),
    released = driveOpening(false);
  assert.ok(held.chain.burst > 0.5);
  assert.equal(held.chain.points, 1);
  near(released.chain.burst, held.chain.burst);
  assert.equal(released.chain.points, held.chain.points);
  near(released.speed, held.speed);
});

test('only a winning slingshot gives the Comet a full chain', () => {
  for (const id of ['comet', 'roadster', 'sprint']) {
    for (const slingshot of [true, false]) {
      const run = drive({ id });
      run.rivalVictory = { id: 'miki', car: id, city: 'SHINJUKU', slingshot };
      chargeChain(run, 'rival');
      assert.equal(
        run.chain.points,
        id === 'comet' && slingshot ? CHAIN_GOAL : 3,
      );
    }
  }
});
