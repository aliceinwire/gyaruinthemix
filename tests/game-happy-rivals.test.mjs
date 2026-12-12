import test from 'node:test';
import assert from 'node:assert/strict';
import { createGestureInput } from '../src/games/happy/gestures.js';
import {
  MIKI_WIDTH,
  rivalSprite,
  stepRival,
  tourRivals,
} from '../src/games/happy/rivals.js';
import {
  CONTACT_DEPTH,
  contactWidth,
  TRAFFIC,
} from '../src/games/happy/traffic.js';
import { PLAYER_Z, profileAtTime } from '../src/games/happy/route.js';
import {
  createRun,
  createForkTrial,
  step,
  snapshot,
} from '../src/games/happy/simulation.js';
import { starterBuild } from '../src/games/happy/garage.js';
import { cityNamed } from '../src/games/happy/itinerary.js';
import { CONTROL_WINDOWS } from '../src/games/happy/controls.js';

function enter(city, build = starterBuild) {
  const run = createRun(null, undefined, build);
  const road = cityNamed(city);
  Object.assign(run, {
    progress: road.start,
    checkpoint: road.index,
    speed: 340,
    status: 'running',
  });
  return run;
}
const dt = 1 / 60;
function until(run, condition, input = () => ({}), limit = 1800) {
  for (let i = 0; i < limit; i++) {
    step(run, input(), dt);
    if (condition()) return;
  }
  assert.fail(
    'Condition not reached at ' + run.progress + ', phase ' + run.duel?.phase,
  );
}
function swipe(gestures, run, direction) {
  const now = run.elapsed * 1000;
  gestures.begin({ id: 1, x: 0, y: 0, now, width: 320 });
  gestures.move({
    id: 1,
    x: direction * 45,
    y: 0,
    now: now + 1,
    lane: run.lane,
  });
  gestures.end(1);
}

test('gesture lane changes build a tow and win a rolling duel on the first visit', () => {
  const run = enter('SHINJUKU'),
    gestures = createGestureInput();
  const input = () =>
    gestures.sample(run.elapsed * 1000, run.lane, run.velocity);
  until(run, () => run.duel?.phase === 'chase');
  assert.equal(rivalSprite(run).rival.id, 'miki');
  assert.ok(run.routeChoices['shinjuku-cities'], 'The fork choice comes first');
  swipe(gestures, run, 1);
  until(run, () => run.duel?.phase === 'ready', input);
  assert.equal(run.rivalVictory, undefined);
  swipe(gestures, run, -1);
  until(run, () => run.duel?.phase === 'passing', input);
  until(run, () => run.duel?.phase === 'won', input);
  assert.ok(run.speed > 400);
  assert.deepEqual(run.rivalVictory, {
    car: 'roadster',
    city: 'SHINJUKU',
    id: 'miki',
  });
  run.rivals = tourRivals(1, 'aya');
  until(
    run,
    () => run.duel?.city === 'SHIBUYA' || run.duel?.city === 'CHOFU',
    input,
  );
  assert.equal(run.duel.rival.id, 'aya');
  assert.equal(run.status, 'running');
});

test('missing the rival still advances to the chosen exit and a new challenge', () => {
  const run = enter('SHINJUKU');
  until(
    run,
    () => run.duel?.phase === 'missed',
    () => ({ brake: true }),
    5000,
  );
  assert.equal(run.rivalVictory, undefined);
  run.routeChoices['shinjuku-cities'] = 1;
  until(
    run,
    () => run.duel?.city === 'CHOFU',
    () => ({}),
    2400,
  );
  const saved = createRun(snapshot(run));
  assert.equal(saved.checkpoint, cityNamed('CHOFU').index);
  saved.status = 'running';
  until(saved, () => saved.duel?.city === 'CHOFU');
  assert.equal(saved.duel.rival.id, 'miki');
});

test('the rebuilt car charges its tow sooner and trials and sea legs have no challengers', () => {
  const readyAt = (build) => {
    const run = enter('SHINJUKU', build);
    run.lane = 1;
    until(run, () => run.duel?.phase === 'ready');
    return run.elapsed;
  };
  assert.ok(
    readyAt(starterBuild) - readyAt({ ...starterBuild, draftKit: true }) > 0.6,
  );
  const trial = createForkTrial();
  trial.status = 'running';
  until(trial, () => trial.progress > cityNamed('SHINJUKU').start + 4);
  assert.equal(trial.duel, null);
  const sea = enter('KAGOSHIMA');
  sea.progress = CONTROL_WINDOWS[0].leg.helm + 1;
  step(sea, {}, 0.2);
  assert.equal(sea.duel, null);
});

function mikiAt(progress) {
  const run = enter('SHINJUKU');
  run.progress = progress;
  run.routeChoices['shinjuku-cities'] = 1;
  stepRival(run, cityNamed('SHINJUKU'), { phase: 'road' }, 1, dt);
  return run;
}
function placeMiki(run, gap, lane) {
  run.lane = lane;
  run.duel.position = run.progress + gap;
  stepRival(run, cityNamed('SHINJUKU'), { phase: 'road' }, 1, 0);
}

test('boosting into Miki costs speed and health and a held contact cannot deal repeated damage', () => {
  const run = mikiAt(18.1);
  run.lane = 1;
  until(
    run,
    () => run.duel.phase === 'bumper',
    () => ({ boost: true }),
  );
  assert.equal(run.health, 90);
  assert.ok(run.speed < 300);
  assert.equal(run.duel.charge, 0);
  assert.equal(run.duel.burst, 0);
  assert.equal(run.rivalVictory, undefined);
  const hit = run.duel.impactAt;
  run.invulnerable = 0;
  run.elapsed += 1;
  placeMiki(run, 0.02, 1);
  assert.equal(run.duel.impactAt, hit);
  assert.equal(run.health, 90);
  placeMiki(run, 0.5, 1);
  placeMiki(run, 0.02, 1);
  assert.equal(run.health, 80);
});

test('a sideswipe separates the bodies and a clean pass only counts after the rear clears', () => {
  const run = mikiAt(19);
  const width = contactWidth(
    MIKI_WIDTH,
    profileAtTime(run.progress, run.routeChoices).width,
  );
  placeMiki(run, 0, 1 - width * 0.92);
  assert.equal(run.duel.phase, 'scrape');
  assert.equal(run.health, 96);
  assert.ok(run.velocity < 0 && run.lane <= 1 - width);
  assert.equal(run.rivalVictory, undefined);
  run.elapsed += 1;
  placeMiki(run, -0.025, 0);
  assert.equal(run.duel.phase, 'alongside');
  assert.equal(run.rivalVictory, undefined);
  assert.ok(rivalSprite(run).z > PLAYER_Z - CONTACT_DEPTH);
  placeMiki(run, -0.09, 0);
  assert.ok(rivalSprite(run).z < PLAYER_Z - CONTACT_DEPTH);
  assert.equal(run.duel.phase, 'won');
  run.rivalVictory = null;
  placeMiki(run, -0.12, 0);
  assert.equal(run.rivalVictory, null);
});

test('Miki holds a full draft behind centre-lane traffic and withdraws the cue if traffic moves across', () => {
  const run = mikiAt(18.1);
  run.progress = 24.9;
  run.duel.charge = 1;
  placeMiki(run, 0.65, 1);
  assert.equal(run.duel.phase, 'wait');
  assert.equal(run.duel.charge, 1);
  const car = TRAFFIC.find((c) => c.lane === 0 && c.passTime > run.progress);
  run.traffic.set(car.id, { lateral: -1, depth: 0 });
  placeMiki(run, 0.65, 1);
  assert.equal(run.duel.phase, 'ready');
  run.traffic.clear();
  placeMiki(run, 0.65, 0);
  assert.equal(run.duel.burst, 0);
  assert.equal(run.duel.charge, 0);
});
