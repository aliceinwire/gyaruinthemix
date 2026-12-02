import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step, snapshot } from '../src/games/happy/simulation.js';
import {
  TRAFFIC,
  trafficAt,
  trafficPosition,
  CONTACT_DEPTH,
  advanceTraffic,
  resolveTraffic,
} from '../src/games/happy/traffic.js';
import { PLAYER_Z, clamp } from '../src/games/happy/route.js';
import {
  ROLL_LIMIT,
  RETURN_AT,
  CRASH_SECONDS,
  crashPose,
} from '../src/games/happy/crash.js';

const drive = () =>
  Object.assign(createRun(), { status: 'running', speed: 340 });
function advance(run, seconds, input = {}, fps = 120) {
  for (let i = 0; i < Math.round(seconds * fps); i++) step(run, input, 1 / fps);
}
function atContact(car, gap = 0) {
  const run = drive();
  run.progress = car.passTime - (PLAYER_Z + gap - 22) / car.relative;
  run.lane = car.lane;
  return run;
}

test('front contact separates depth, pushes both cars and gives a brief damage grace', () => {
  const car = TRAFFIC[0],
    run = atContact(car, CONTACT_DEPTH - 0.5);
  step(run, {}, 1 / 120);
  const b = run.traffic.get(car.id);
  const actual = trafficPosition(car, run.progress, run.traffic);
  const scripted = trafficPosition(car, run.progress);
  assert.ok(actual.z > scripted.z);
  assert.ok(Math.abs(actual.z - PLAYER_Z) >= CONTACT_DEPTH);
  assert.ok(b.velocity * run.velocity < 0);
  assert.equal(run.health, 82);
  assert.ok(run.speed < 180);
  advance(run, 0.4);
  assert.equal(run.health, 82);
  assert.equal(run.crash, null);
});
test('catching and repeatedly bumping the same car causes damage through to a fatal crash at every frame rate', () => {
  for (const fps of [30, 60, 120]) {
    const car = TRAFFIC[0],
      run = atContact(car, CONTACT_DEPTH - 0.5),
      health = [];
    run.score = 5000;
    let previous = 100;
    for (let frame = 0; frame < fps * 5; frame++) {
      const target = trafficPosition(car, run.progress, run.traffic).lane;
      step(
        run,
        {
          boost: true,
          steer: clamp((target - run.lane) * 2.5 - run.velocity * 0.3, -1, 1),
        },
        1 / fps,
      );
      if (run.health < previous) {
        assert.ok(
          run.traffic.get(car.id).impact > 0.3,
          'The original car is still causing the impacts',
        );
        health.push(run.health);
        previous = run.health;
      }
    }
    assert.deepEqual(health, [82, 64, 46, 28, 10, 0]);
    assert.equal(run.crash.cause, 'impact');
    assert.equal(run.crash.fatal, true);
    assert.equal(run.score, 0);
  }
});
test('side contact moves both cars apart using their visible lane positions', () => {
  const car = TRAFFIC[0],
    run = atContact(car);
  run.lane += 0.52;
  const initial = run.lane;
  step(run, {}, 1 / 120);
  const actual = trafficAt(run.progress, run.traffic).find(
    (o) => o.id === car.id,
  );
  assert.ok(run.lane > initial);
  assert.ok(actual.lane < car.lane);
  assert.ok(actual.lane < run.lane - 0.55);
  assert.ok(run.velocity > 0 && run.traffic.get(car.id).velocity < 0);
  const other = drive();
  assert.equal(
    trafficPosition(car, other.progress, other.traffic).lane,
    car.lane,
  );
});
test('a car pushed ahead stays solid after its original passing time', () => {
  const car = TRAFFIC[0],
    run = atContact(car, CONTACT_DEPTH - 0.5);
  step(run, {}, 1 / 120);
  const body = run.traffic.get(car.id);
  run.progress = car.passTime + 3.1;
  run.invulnerable = 0;
  run.velocity = 0;
  run.speed = 340;
  Object.assign(body, {
    depth:
      PLAYER_Z +
      CONTACT_DEPTH -
      0.5 -
      22 -
      car.relative * (car.passTime - run.progress),
    push: 0,
    lateral: 0,
    velocity: 0,
    cooldown: 0,
  });
  run.lane = car.lane;
  advanceTraffic(run, 1 / 120);
  assert.equal(run.traffic.has(car.id), true);
  assert.equal(resolveTraffic(run, run.progress - 1 / 120), 'impact');
  assert.equal(run.health, 64);
  run.progress += 10;
  advanceTraffic(run, 1 / 120);
  assert.equal(
    run.traffic.has(car.id),
    false,
    'A genuinely distant car can be discarded',
  );
});
test('immunity prevents repeated damage while retaining solid contact', () => {
  const car = TRAFFIC[0],
    run = atContact(car, CONTACT_DEPTH - 0.5);
  run.invulnerable = 2;
  step(run, {}, 1 / 120);
  assert.equal(run.health, 100);
  assert.ok(run.traffic.get(car.id).depth > 0);
  assert.ok(run.speed < 180);
});
test('small shoulder excursions remain recoverable without a rollover or health loss', () => {
  for (const side of [-1, 1]) {
    const run = drive();
    run.lane = side * 1.46;
    advance(run, 0.5);
    assert.equal(run.crash, null);
    assert.equal(run.health, 100);
    advance(run, 0.5, { steer: -side });
    assert.ok(Math.abs(run.lane) < 0.5);
    assert.equal(run.crash, null);
  }
});
test('deep off-road departures roll on either side, pause safely and respawn at the road centre', () => {
  for (const direction of [-1, 1]) {
    const run = drive();
    run.lane = direction * (ROLL_LIMIT + 0.03);
    step(run, {}, 1 / 120);
    assert.equal(run.crash.direction, direction);
    const progress = run.progress,
      health = run.health;
    advance(run, 0.7, { steer: direction, boost: true });
    assert.equal(run.progress, progress);
    assert.equal(run.health, health);
    const age = run.crash.age;
    run.status = 'paused';
    advance(run, 1);
    assert.equal(run.crash.age, age);
    run.status = 'running';
    advance(run, CRASH_SECONDS - 0.7);
    assert.equal(run.crash, null);
    assert.equal(run.status, 'running');
    assert.equal(run.lane, 0);
    assert.equal(run.velocity, 0);
    assert.equal(run.recoveries, 1);
    assert.ok(run.invulnerable > 2);
    assert.equal(run.progress, progress);
    step(run, {}, 0.1);
    assert.ok(run.progress > progress);
  }
});
test('braking still rolls a car that has gone fully off the road', () => {
  const run = drive();
  run.speed = 75;
  run.lane = ROLL_LIMIT + 0.03;
  step(run, { brake: true }, 0.05);
  assert.equal(run.crash.cause, 'offroad');
});
test('fatal traffic impacts reset the score and wait at the continue screen', () => {
  const car = TRAFFIC[0],
    run = atContact(car, CONTACT_DEPTH - 0.5);
  run.health = 10;
  run.score = 7654;
  step(run, {}, 1 / 120);
  assert.equal(run.crash.cause, 'impact');
  assert.equal(run.crash.fatal, true);
  assert.equal(run.score, 0);
  advance(run, CRASH_SECONDS);
  assert.equal(run.status, 'crashed');
  assert.equal(run.crash.scoreAtImpact, 7654);
  const pose = crashPose(run.crash);
  assert.equal(pose.alpha, 1);
  assert.ok(pose.people.every((person) => person.landed));
  assert.equal(run.health, 0);
  assert.equal(run.score, 0);
  assert.equal(run.crash.returned, false);
  const progress = run.progress,
    elapsed = run.elapsed;
  step(run, { boost: true, steer: 1 }, 0.25);
  assert.equal(run.progress, progress);
  assert.equal(run.elapsed, elapsed);
  assert.equal(Object.hasOwn(snapshot(run), 'traffic'), false);
  assert.equal(Object.hasOwn(snapshot(run), 'crash'), false);
});
test('contact and rollover recovery are stable at 30, 60 and 120 Hz', () => {
  const samples = [30, 60, 120].map((fps) => {
    const run = atContact(TRAFFIC[0], CONTACT_DEPTH - 0.5);
    advance(run, 0.4, {}, fps);
    return run;
  });
  for (const run of samples) {
    assert.equal(run.health, samples[0].health);
    assert.ok(Math.abs(run.lane - samples[0].lane) < 0.001);
    assert.ok(Math.abs(run.progress - samples[0].progress) < 0.001);
  }
  for (const fps of [30, 60, 120]) {
    const run = drive();
    run.lane = ROLL_LIMIT + 0.04;
    advance(run, 3.2, {}, fps);
    assert.equal(run.recoveries, 1);
    assert.equal(run.lane, 0);
    assert.ok(Number.isFinite(run.speed) && Number.isFinite(run.cameraLane));
  }
});
test('guided harbour and boat sections do not trigger road rollovers', () => {
  const run = drive();
  run.progress = 640;
  run.lane = 2;
  advance(run, 3, { steer: 1, boost: true });
  assert.equal(run.crash, null);
  assert.equal(run.recoveries, 0);
  assert.ok(Math.abs(run.lane) < 0.05);
});
test('both ejected actors and the car have finite poses throughout the recovery', () => {
  for (const direction of [-1, 1])
    for (let age = 0; age <= CRASH_SECONDS + 0.1; age += 0.01) {
      const pose = crashPose({ age, direction });
      assert.ok(
        [pose.alpha, pose.angle, pose.lift, pose.drift].every(Number.isFinite),
      );
      assert.ok(pose.alpha >= 0 && pose.alpha <= 1);
      assert.equal(pose.people.length, 2);
      assert.ok(pose.people[0].x - pose.people[1].x >= 20 - 1e-8);
      assert.equal(pose.reforming, age >= RETURN_AT);
      for (const p of pose.people)
        assert.ok([p.x, p.y, p.angle].every(Number.isFinite));
    }
  const normal = crashPose({ age: 0.5, direction: 1 }),
    gentle = crashPose({ age: 0.5, direction: 1 }, true);
  assert.ok(Math.abs(gentle.angle) < Math.abs(normal.angle));
  assert.ok(gentle.lift < normal.lift);
});
