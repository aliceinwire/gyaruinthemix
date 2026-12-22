import { engineSpeeds } from '../src/games/happy/engines.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { CHAIN_GOAL } from '../src/games/happy/chain.js';
import {
  createShow,
  drawShow,
  showCopy,
} from '../src/games/happy/club-show.js';
import { createRun, step } from '../src/games/happy/simulation.js';
import { SCENES, NAV } from '../src/games/happy/route.js';
import { TRAFFIC } from '../src/games/happy/traffic.js';

const prefix = 'gyaruinthemix.happy.club.v1.show.';
const t = (key) => showCopy.en[key] || key;

function session(values = {}, road = SCENES[0]) {
  const data = new Map(
    Object.entries(values).map(([k, v]) => [prefix + k, String(v)]),
  );
  const db = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
  const mode = createShow(db);
  const run = createRun();
  Object.assign(run, {
    club: {},
    progress: road.start,
    speed: 340,
    checkpoint: road.index,
  });
  mode.begin(run);
  function advance(time, lane = 0, heart = false, brake = false) {
    const previous = run.progress;
    run.progress = time;
    run.elapsed += time - previous;
    run.lane = lane;
    const frame = { previous, road, input: { brake }, heart };
    mode.beforeTraffic(run, frame);
    mode.tick(run, frame);
  }
  return { run, mode, db, advance, state: run.club.show };
}

test('Echo sends one adjacent heart, keeps it clear of traffic and pays only once at the city exit', () => {
  const { mode, run, state, db, advance } = session();
  assert.equal(state.split, false);
  advance(3, 0, true);
  assert.deepEqual(state.target.lanes, [-1]);
  advance(state.target.time, -1);
  assert.equal(state.hits, 1);
  assert.equal(run.hearts, 1);
  assert.equal(run.chain.points, 1);
  assert.equal(state.target, null);
  advance(5.35, 0, true);
  assert.ok(!state.target);
  assert.ok(!db.getItem(prefix + 'parts'));
  mode.finish(run);
  mode.finish(run);
  assert.equal(db.getItem(prefix + 'parts'), '1');
  createShow(db).begin(run);
  assert.equal(run.club.show.split, true);
});

test('an Echo heart pays the equipped car’s stacked road bonus once', () => {
  const { run, advance, state } = session();
  run.build = { ...run.build, ranks: { heartTune: 2, burstTune: 0 } };
  run.boost = 30;
  advance(3, 0, true);
  advance(state.target.time, -1);
  assert.equal(run.hearts, 1);
  assert.equal(run.boost, 42);
  assert.equal(run.score, 200);
});

test('Split hearts bank left, link right and unlock a permanent bonus without consuming regular hearts', () => {
  for (const side of [-1, 1]) {
    const { mode, run, state, db, advance } = session({
      parts: 2,
      style: 'split',
    });
    advance(1.2, 0, true);
    assert.deepEqual(state.target.lanes, [-1, 1]);
    assert.equal(mode.cue(run, t), showCopy.en.showBoth);
    advance(state.target.time, side);
    if (side === -1) {
      assert.equal(state.target, null);
      assert.equal(run.chain.points, CHAIN_GOAL);
    } else {
      assert.deepEqual(state.target.lanes, [0]);
      assert.equal(run.chain.points, 1);
    }
    mode.finish(run);
    assert.equal(db.getItem(prefix + 'parts'), '3');
    assert.equal(run.hearts, 1);
    const restored = createShow(db);
    restored.begin(run);
    assert.equal(run.club.show.split, true);
    assert.equal(run.club.show.echo, true);
  }
});

test('every mainland show offers a marked ramp and a traffic-free landing away from forks', () => {
  for (const road of SCENES.filter((s) => s.start < 630)) {
    const { state, advance, run } = session(
      { style: 'truck', landings: 1 },
      road,
    );
    advance(road.start + 0.01);
    const { time, lane, pads } = state.ramp;
    assert.ok(
      time > road.start && time + 2.9 < Math.min(road.end, 630),
      road.name,
    );
    assert.ok(
      !NAV.FORKS.some((f) => time < f.time + 2.5 && time + 2.9 > f.time - 6),
    );
    assert.ok(pads.includes(lane));
    assert.ok(
      !TRAFFIC.some(
        (c) =>
          pads.includes(c.lane) && Math.abs(c.passTime - (time + 2.9)) < 0.7,
      ),
    );
    advance(time, lane);
    advance(time + 1.45, lane);
    assert.equal(run.airborne, true);
    assert.ok(run.jumpLift > 45);
    advance(time + 2.91, lane);
    assert.equal(state.hits, 1);
    assert.equal(run.airborne, false);
    assert.equal(run.jumpLift, 0);
  }
});

test('a high-speed approach keeps its speed over the jump', () => {
  const road = SCENES.find((s) => s.name === 'SHIBUYA');
  const { run, state, advance } = session(
    { style: 'truck', landings: 1 },
    road,
  );
  advance(road.start + 0.1);
  const { time, lane } = state.ramp;
  run.speed = 580;
  advance(time, lane);
  assert.equal(run.speed, 580);
  advance(time + 1.45, lane);
  assert.ok(run.airborne);
  assert.equal(run.speed, 580);
  advance(time + 2.91, lane);
  assert.equal(state.hits, 1);
});

test('braking skips the ramp, linked jumps and reduced motion still use real touchdown timing', () => {
  const road = SCENES.find((s) => s.name === 'YOKOHAMA');
  const { run, mode, state, db, advance } = session(
    {
      style: 'truck',
      landings: 2,
    },
    road,
  );
  run.reducedMotion = true;
  advance(road.start + 0.1);
  const first = state.ramp;
  advance(first.time, first.lane);
  advance(first.time + 1.45, first.lane);
  assert.ok(run.airborne && run.jumpLift < 20);
  advance(first.time + 2.91, first.lane);
  assert.equal(state.hits, 1);
  const second = state.ramp;
  assert.ok(second.time > run.progress);
  advance(second.time, second.lane, false, true);
  assert.ok(!state.ramp && !run.airborne);
  mode.finish(run);
  mode.act('boost');
  mode.act('switch');
  assert.equal(db.getItem(prefix + 'landings'), '0');
  assert.equal(db.getItem(prefix + 'signature'), 'boost');
});

test('landing ranks repair and score only once on a clean touchdown', () => {
  for (const miss of [true, false]) {
    const { run, state, advance } = session();
    run.build = { ...run.build, ranks: { landingTune: 3, heartTune: 1 } };
    run.health = 98;
    run.boost = 10;
    advance(1);
    const { time, lane } = state.ramp;
    advance(time, lane);
    advance(time + 1.45, lane);
    assert.equal(run.health, 98);
    advance(time + 2.91, miss ? 0 : lane);
    advance(time + 3, lane);
    assert.equal(run.health, miss ? 98 : 100);
    assert.equal(run.boost, miss ? 10 : 21);
    assert.equal(run.score, miss ? 0 : 150 + 25 + 3 * 150);
  }
});

test('the permanent boost pays only for a clean landing and the ramp stays on the road', () => {
  for (const miss of [false, true]) {
    const { run, state, advance } = session({
      style: 'truck',
      signature: 'boost',
    });
    advance(1);
    const { time, lane } = state.ramp;
    const calls = [];
    const ctx = {
      save() {},
      restore() {},
      translate() {},
      scale() {},
      fillRect(...args) {
        calls.push(args);
      },
    };
    drawShow(ctx, run, () => ({ scale: 0.6, center: 160, half: 65, y: 180 }));
    assert.ok(calls.length > 12 && calls.flat().every(Number.isFinite));
    advance(time, lane);
    advance(time + 2.91, miss ? 0 : lane);
    assert.equal(run.chain.points, miss ? 0 : CHAIN_GOAL);
  }
});

test('the Shibuya ramp clears Miki in the same lane and returns to normal driving', () => {
  for (const fps of [30, 60, 120]) {
    const { run, mode, state } = session(
      { style: 'truck' },
      SCENES.find((road) => road.name === 'SHIBUYA'),
    );
    Object.assign(run, { status: 'running', lane: 1 });
    run.build = { ...run.build, engine: engineSpeeds('super', 100) };
    Object.assign(run.club, {
      id: 'show',
      activity: mode,
      index: run.checkpoint,
    });
    let wonInAir = false;
    for (let i = 0; i < 8 * fps && !state.hits; i++) {
      step(run, {}, 1 / fps);
      if (run.airborne && run.rivalVictory?.id === 'miki') wonInAir = true;
    }
    assert.ok(wonInAir);
    assert.equal(run.rivalVictory.slingshot, false);
    assert.equal(run.health, 100);
    assert.equal(state.hits, 1);
    assert.equal(run.airborne, false);
    assert.equal(run.jumpLift, 0);
  }
});

test('Nakano keeps the early ramp but leaves its exit free of linked jumps and Echo targets', () => {
  const truck = session({ style: 'truck', landings: 2 });
  truck.advance(0.1);
  const first = truck.state.ramp;
  truck.advance(first.time, first.lane);
  truck.advance(first.time + 2.91, first.lane);
  assert.equal(truck.state.hits, 1);
  assert.ok(!truck.state.ramp);
  const echo = session({ style: 'echo' });
  echo.advance(8.5, 0, true);
  assert.ok(!echo.state.target);
});
