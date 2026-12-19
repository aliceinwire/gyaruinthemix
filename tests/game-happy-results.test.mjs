import {
  SCENES,
  cityNamed,
  sceneForStage,
} from '../src/games/happy/itinerary.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createRun,
  step,
  PICKUPS,
  snapshot,
  validSave,
  END,
} from '../src/games/happy/simulation.js';
import { TRAFFIC } from '../src/games/happy/traffic.js';
import { scorePost } from '../src/games/happy/score-share.js';
import { LEGS, state as boatState } from '../src/games/happy/boat.js';
import { controlAt, CONTROL_WINDOWS } from '../src/games/happy/controls.js';
import {
  viewAt,
  cameraPoint,
  project,
  CHASE_Z,
} from '../src/games/happy/ports.js';
import {
  currentCityResult,
  resultsRows,
  endingPresentation,
  formatDuration,
  ENDING_DELAY,
  ENDING_GAP,
  SCROLL_SPEED,
  RESULTS_TOP,
  RESULTS_BOTTOM,
  RESULT_ROW,
} from '../src/games/happy/results.js';

function drive(t = 0) {
  const run = createRun();
  run.status = 'running';
  run.progress = t;
  run.control = controlAt(t).kind;
  run.speed = run.control === 'boat' ? 29 : 340;
  return run;
}
function advance(run, seconds, input = {}, fps = 120) {
  for (let i = 0; i < Math.round(seconds * fps); i++) step(run, input, 1 / fps);
}
test('heart rewards continue increasing beyond the tenth heart', () => {
  const run = drive();
  run.combo = 10;
  const heart = PICKUPS[0];
  run.progress = heart.time - 0.001;
  run.lane = heart.lane;
  const before = run.score;
  step(run, {}, 0.01);
  assert.equal(run.combo, 11);
  assert.ok(run.score - before >= 375 && run.score - before < 376);
  const next = PICKUPS[1];
  run.progress = next.time - 0.001;
  run.lane = next.lane;
  const previous = run.score;
  step(run, {}, 0.01);
  assert.equal(run.combo, 12);
  assert.ok(run.score - previous >= 400 && run.score - previous < 401);
});
test('checkpoint results contain elapsed play time and the completed city bonus', () => {
  const run = drive();
  run.progress = SCENES[0].end - 0.01;
  run.elapsed = 28;
  run.score = 500;
  step(run, {}, 0.03);
  const result = run.ledger.cities[0];
  assert.equal(result.index, 0);
  assert.ok(result.time > 28 && result.time < 28.04);
  assert.ok(result.score >= 800);
  assert.equal(run.checkpointResult.name, 'NAKANO');
  assert.equal(run.checkpoint, 1);
  assert.equal(currentCityResult(run).name, 'SHINJUKU');
  assert.ok(currentCityResult(run).time < 0.03);
  assert.equal(
    result.score + currentCityResult(run).score,
    Math.floor(run.score),
  );
  run.status = 'paused';
  const time = currentCityResult(run).time;
  step(run, {}, 0.2);
  assert.equal(currentCityResult(run).time, time);
});
test('city splits round-trip through checkpoint saves and preserve net score losses', () => {
  const run = drive();
  run.progress = SCENES[0].end - 0.01;
  run.elapsed = 30;
  run.score = 500;
  step(run, {}, 0.02);
  const save = snapshot(run);
  assert.equal(validSave(save), true);
  const resumed = createRun(JSON.parse(JSON.stringify(save)));
  assert.deepEqual(resumed.ledger, run.ledger);
  assert.notEqual(resumed.ledger.cities, run.ledger.cities);
  resumed.score -= 150;
  assert.equal(currentCityResult(resumed).score, -150);
  assert.equal(run.ledger.startScore, save.score);
});
test('old saves preserve combined totals without inventing city splits', () => {
  const run = createRun({
    version: 1,
    checkpoint: 4,
    score: 1800,
    health: 75,
    hearts: 10,
    elapsed: 116,
  });
  assert.deepEqual(
    run.ledger.cities,
    Array(cityNamed('HAKONE').index).fill(null),
  );
  assert.equal(run.ledger.earlierTime, 116);
  assert.equal(run.ledger.earlierScore, 1800);
  assert.equal(currentCityResult(run).score, 0);
  const rows = resultsRows(run);
  assert.equal(rows[0].time, null);
  assert.equal(rows[0].score, null);
  assert.equal(rows.at(-1).name, 'EARLIER SAVE');
  assert.equal(rows.at(-1).score, 1800);
});
test('invalid ledger additions fall back safely while retaining the saved journey', () => {
  const save = {
    version: 1,
    checkpoint: 1,
    score: 600,
    health: 75,
    hearts: 2,
    elapsed: 30,
  };
  for (const ledger of [
    null,
    { cities: 'bad' },
    { cities: [null], startedAt: NaN },
    {
      cities: [{ index: 9, score: 600, time: 30 }],
      startedAt: 30,
      startScore: 600,
      earlierScore: 0,
      earlierTime: 0,
    },
  ]) {
    const run = createRun({ ...save, ledger });
    assert.equal(run.progress, SCENES[1].start);
    assert.equal(run.score, 600);
    assert.deepEqual(run.ledger.cities, [null]);
  }
});
test('all city scores and times reconcile exactly after a complete journey', () => {
  const run = drive();
  let lane = 0;
  for (let n = 0; n < 120000 && run.status === 'running'; n++) {
    const cars = TRAFFIC.filter(
        (o) => o.passTime > run.progress && o.passTime < run.progress + 1.3,
      ),
      free = [-1, 0, 1].filter((a) => !cars.some((o) => o.lane === a));
    if (free.length && !free.includes(lane))
      lane = free.sort(
        (a, b) => Math.abs(a - run.lane) - Math.abs(b - run.lane),
      )[0];
    step(
      run,
      {
        steer: Math.max(
          -1,
          Math.min(1, (lane - run.lane) * 3 - run.velocity * 0.65),
        ),
      },
      1 / 60,
    );
  }
  assert.equal(run.status, 'finished');
  assert.equal(run.progress, END);
  assert.equal(run.ledger.cities.length, SCENES.length);
  assert.ok(run.ledger.cities.every((r, i) => r && r.index === i));
  const { result } = scorePost(run, 'ja');
  let displayedHundredths = 0;
  for (const [index, row] of result.rows.entries()) {
    const city = run.ledger.cities[index];
    const [min, sec, cs] = row.time.split(/[:.]/).map(Number);
    const displayed = min * 6000 + sec * 100 + cs;
    assert.equal(row.name, sceneForStage(index, run.routeChoices).name);
    assert.equal(row.score, city.score);
    assert.ok(Math.abs(displayed / 100 - city.time) < 0.010001);
    displayedHundredths += displayed;
  }
  assert.equal(formatDuration(displayedHundredths / 100), result.time);
  assert.equal(result.score, Math.floor(run.score));
  assert.equal(result.time, formatDuration(run.elapsed));
  assert.equal(
    run.ledger.cities.reduce((n, r) => n + r.score, 0),
    Math.floor(run.score),
  );
  assert.ok(
    Math.abs(run.ledger.cities.reduce((n, r) => n + r.time, 0) - run.elapsed) <
      1e-6,
  );
  assert.deepEqual(currentCityResult(run), {
    ...run.ledger.cities.at(-1),
    name: 'ISHIGAKI',
  });
  const score = run.score,
    time = run.elapsed;
  step(run, { boost: true }, 0.1);
  assert.equal(run.score, score);
  assert.equal(run.elapsed, time);
});
test('ending waits three seconds, scrolls upward and waits two seconds before totals', () => {
  const start = endingPresentation(ENDING_DELAY, 24);
  assert.equal(endingPresentation(ENDING_DELAY - 0.001, 24).phase, 'scene');
  assert.equal(start.phase, 'cities');
  assert.equal(start.y, RESULTS_BOTTOM);
  assert.equal(
    start.y - endingPresentation(ENDING_DELAY + 1, 24).y,
    SCROLL_SPEED,
  );
  const end = start.totalAt - ENDING_GAP;
  assert.equal(endingPresentation(end - 0.001, 24).phase, 'cities');
  assert.equal(endingPresentation(end, 24).phase, 'gap');
  assert.equal(endingPresentation(start.totalAt - 0.001, 24).phase, 'gap');
  assert.equal(endingPresentation(start.totalAt, 24).phase, 'total');
  const lastBottom = endingPresentation(end, 24).y + 36 + 23 * RESULT_ROW + 8;
  assert.ok(Math.abs(lastBottom - RESULTS_TOP) < 1e-8);
});
test('time formatting handles centiseconds, long journeys and unavailable legacy splits', () => {
  assert.equal(formatDuration(0), '00:00.00');
  assert.equal(formatDuration(62.349), '01:02.34');
  assert.equal(formatDuration(3600), '60:00.00');
  assert.equal(formatDuration(null), '--:--.--');
  assert.equal(formatDuration(NaN), '--:--.--');
});
test('city times retain fractional centiseconds across checkpoints and legacy totals', () => {
  const run = createRun();
  run.ledger.earlierTime = 10.006;
  run.ledger.cities = [
    null,
    { index: 1, time: 1.006, score: 12 },
    { index: 2, time: 0.006, score: 0 },
  ];
  const rows = resultsRows(run);
  assert.deepEqual(
    rows.slice(0, 3).map((row) => formatDuration(row.time)),
    ['--:--.--', '00:01.01', '00:00.00'],
  );
  assert.equal(formatDuration(rows.at(-1).time), '00:10.00');
  assert.equal(
    formatDuration(rows[1].time + rows[2].time + rows.at(-1).time),
    '00:11.01',
  );
});
test('both harbours give control on approach, at the helm and after the exit turn', () => {
  for (const { leg, turn } of CONTROL_WINDOWS) {
    assert.equal(controlAt(leg.start + 0.1).kind, 'car');
    assert.equal(controlAt(turn - 0.01).kind, 'car');
    for (const t of [turn, leg.board, leg.park - 0.01]) {
      assert.equal(controlAt(t).kind, 'car');
      assert.equal(controlAt(t).phase, 'ramp');
    }
    for (const t of [leg.park, leg.helm - 0.01])
      assert.equal(controlAt(t).kind, 'automatic');
    assert.equal(controlAt(leg.helm).kind, 'boat');
    assert.equal(controlAt(leg.slow - 0.01).kind, 'boat');
    for (const t of [leg.slow, leg.dock, leg.unload, leg.end - 0.01])
      assert.equal(controlAt(t).kind, 'automatic');
    assert.equal(controlAt(leg.end).kind, 'car');
  }
  assert.equal(controlAt(675.5).kind, 'car');
  assert.equal(controlAt(704.5).kind, 'car');
  assert.equal(controlAt(706).kind, 'automatic');
});
test('steering, boost and brake change the boat path and actual water travel', () => {
  const fast = drive(650),
    slow = drive(650),
    left = drive(650),
    right = drive(650);
  advance(fast, 1, { boost: true });
  advance(slow, 1, { brake: true });
  advance(left, 1, { steer: -1 });
  advance(right, 1, { steer: 1 });
  assert.ok(fast.speed > slow.speed);
  assert.ok(fast.progress > slow.progress);
  assert.ok(
    boatState(fast.progress).distance > boatState(slow.progress).distance,
  );
  assert.ok(fast.boost < 100);
  assert.ok(left.lane < -0.8 && left.boatYaw < 0);
  assert.ok(right.lane > 0.8 && right.boatYaw > 0);
  assert.equal(left.crash, null);
  assert.equal(right.crash, null);
});
test('open-water hearts can be collected while piloting the boat', () => {
  const heart = PICKUPS.find((o) => o.mode === 'boat'),
    run = drive(heart.time - 0.001);
  run.lane = heart.lane;
  run.boost = 20;
  step(run, {}, 0.05);
  assert.equal(run.hearts, 1);
  assert.equal(run.combo, 1);
  assert.ok(run.boost > 28);
});
test('the car can brake and steer onto either deck until the parking stop', () => {
  for (const { leg } of CONTROL_WINDOWS) {
    const run = drive(leg.board - 0.25);
    const braking = drive(run.progress);
    advance(run, 0.6, { steer: 1, boost: true });
    advance(braking, 0.6, { brake: true });
    const { car } = viewAt(run.progress, run);
    assert.ok(run.progress > leg.board && run.progress > braking.progress);
    assert.equal(run.control, 'car');
    assert.ok(car.x > 0 && car.z > 0);
    assert.equal(run.boost, 100);
    advance(run, leg.park - run.progress + 0.2, { steer: 1 });
    assert.equal(run.control, 'automatic');
    assert.equal(viewAt(run.progress, run).car.x, 0);
    assert.equal(run.crash, null);
  }
});
test('crew transfer and disembarking keep the handoff centred', () => {
  for (const t of [643, 663, 666, 685, 695, 698]) {
    const run = drive(t);
    run.lane = 1;
    run.boost = 70;
    advance(run, 0.5, { steer: 1, boost: true });
    assert.equal(run.control, 'automatic');
    assert.ok(run.lane < 0.2);
    assert.ok(run.boost > 70);
    assert.equal(run.crash, null);
  }
});
test('playable harbour roads respond to steering and retain rollover recovery', () => {
  for (const t of [631, 672, 676, 702, 704.1]) {
    const run = drive(t),
      base = viewAt(t, run);
    advance(run, 0.2, { steer: 1 });
    const moved = viewAt(run.progress, run),
      point = project(moved.car, moved),
      middle = project(base.car, base);
    assert.ok(run.lane > 0.1);
    assert.ok(point.x > middle.x + 8);
  }
  const run = drive(631);
  run.lane = 1.92;
  step(run, {}, 0.05);
  assert.equal(run.crash.cause, 'offroad');
});
test('boat navigation moves the world while the crew, wheel and parked car stay aboard', () => {
  const run = drive(650),
    view = viewAt(650, run);
  const car = project(view.car, view),
    crew = project({ x: 16, z: 39, y: 3 }, view);
  run.lane = 1;
  run.boatYaw = 0.15;
  const steered = viewAt(650, run);
  assert.deepEqual(project(steered.car, steered), car);
  assert.deepEqual(project({ x: 16, z: 39, y: 3 }, steered), crew);
  view.worldSpace = true;
  steered.worldSpace = true;
  const target = { x: 0, z: 170, y: 0 };
  assert.notDeepEqual(project(target, steered), project(target, view));
  assert.ok(project(target, steered).x < project(target, view).x);
  assert.ok(
    [
      cameraPoint(target, steered).x,
      cameraPoint(target, steered).z,
      CHASE_Z,
    ].every(Number.isFinite),
  );
});
test('boat distance and steering stay consistent at 30, 60 and 120 Hz', () => {
  const runs = [30, 60, 120].map((fps) => {
    const run = drive(650);
    advance(run, 1, { steer: 0.2, boost: true }, fps);
    return run;
  });
  for (const run of runs) {
    assert.ok(Math.abs(run.progress - runs[0].progress) < 0.001);
    assert.ok(Math.abs(run.lane - runs[0].lane) < 0.001);
    assert.ok(Math.abs(run.boatYaw - runs[0].boatYaw) < 0.001);
  }
});
test('boat departure and arrival remain finite at every control boundary', () => {
  for (const leg of LEGS) {
    const run = drive(leg.start);
    for (let n = 0; n < 120 * 90 && run.progress < leg.exit; n++) {
      step(run, { steer: -run.lane * 3, boost: true }, 1 / 120);
      assert.ok(
        [run.speed, run.progress, run.lane, run.boatYaw].every(Number.isFinite),
      );
    }
    assert.ok(run.progress >= leg.exit);
  }
});
