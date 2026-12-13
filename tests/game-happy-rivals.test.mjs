import test from 'node:test';
import assert from 'node:assert/strict';
import { createGestureInput } from '../src/games/happy/gestures.js';
import {
  RIVALS,
  rivalSprite,
  stepRival,
  tourRivals,
} from '../src/games/happy/rivals.js';
import {
  CONTACT_DEPTH,
  contactWidth,
  TRAFFIC,
  trafficPosition,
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
  assert.equal(run.duel.passDirection, 'left');
  swipe(gestures, run, -1);
  until(run, () => run.duel?.phase === 'passing', input);
  until(run, () => run.duel?.phase === 'won', input);
  assert.ok(run.speed > 400);
  assert.deepEqual(run.rivalVictory, {
    car: 'roadster',
    city: 'SHINJUKU',
    id: 'miki',
    slingshot: true,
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

function rivalAt(progress, id = 'miki') {
  const run = enter('SHINJUKU');
  run.progress = progress;
  run.rivals = tourRivals(2, id);
  run.routeChoices['shinjuku-cities'] = 1;
  stepRival(run, cityNamed('SHINJUKU'), { phase: 'road' }, 1, dt);
  return run;
}
function placeRival(run, gap, lane) {
  run.lane = lane;
  run.duel.position = run.progress + gap;
  stepRival(run, cityNamed('SHINJUKU'), { phase: 'road' }, 1, 0);
}

test('boosting into Miki costs speed and health and a held contact cannot deal repeated damage', () => {
  const run = rivalAt(18.1);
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
  placeRival(run, 0.02, 1);
  assert.equal(run.duel.impactAt, hit);
  assert.equal(run.health, 90);
  placeRival(run, 0.5, 1);
  placeRival(run, 0.02, 1);
  assert.equal(run.health, 80);
});

test('a sideswipe separates the bodies and a clean pass only counts after the rear clears', () => {
  const run = rivalAt(19);
  const width = contactWidth(
    run.duel.rival.width,
    profileAtTime(run.progress, run.routeChoices).width,
  );
  placeRival(run, 0, 1 - width * 0.92);
  assert.equal(run.duel.phase, 'scrape');
  assert.equal(run.health, 96);
  assert.ok(run.velocity < 0 && run.lane <= 1 - width);
  assert.equal(run.rivalVictory, undefined);
  run.elapsed += 1;
  placeRival(run, -0.025, 0);
  assert.equal(run.duel.phase, 'alongside');
  assert.equal(run.rivalVictory, undefined);
  assert.ok(rivalSprite(run).z > PLAYER_Z - CONTACT_DEPTH);
  placeRival(run, -0.09, 0);
  assert.ok(rivalSprite(run).z < PLAYER_Z - CONTACT_DEPTH);
  assert.equal(run.duel.phase, 'won');
  run.rivalVictory = null;
  placeRival(run, -0.12, 0);
  assert.equal(run.rivalVictory, null);
});

test('Miki holds a full draft behind centre-lane traffic and withdraws the cue if traffic moves across', () => {
  const run = rivalAt(18.1);
  run.progress = 24.9;
  run.duel.charge = 1;
  placeRival(run, 0.65, 1);
  assert.equal(run.duel.phase, 'wait');
  assert.equal(run.duel.charge, 1);
  const car = TRAFFIC.find((c) => c.lane === 0 && c.passTime > run.progress);
  run.traffic.set(car.id, { lateral: -1, depth: 0 });
  placeRival(run, 0.65, 1);
  assert.equal(run.duel.phase, 'ready');
  run.traffic.clear();
  placeRival(run, 0.65, 0);
  assert.equal(run.duel.burst, 0);
  assert.equal(run.duel.charge, 0);
});

test('Aya waits behind blocked centre traffic even when the far right lane is clear', () => {
  const run = rivalAt(18.1, 'aya');
  run.progress = 25.25;
  run.duel.charge = 1;
  placeRival(run, 0.65, -1);
  assert.equal(run.duel.phase, 'wait');
  assert.equal(run.duel.charge, 1);
  placeRival(run, 0.65, 1);
  assert.equal(run.duel.burst, 0);
});

test('Rin points to an open lane, holds the cue and checks the swipe again', () => {
  const run = rivalAt(18.1, 'rin');
  run.progress = 22.1;
  run.duel.charge = 1;
  const car = TRAFFIC.find((c) => c.passTime > run.progress);
  run.traffic.set(car.id, { hidden: true });
  placeRival(run, 0.4, 0);
  assert.equal(run.duel.passDirection, 'right');
  run.traffic.clear();
  placeRival(run, 0.4, 0);
  assert.equal(run.duel.passDirection, 'left');
  run.traffic.set(car.id, { hidden: true });
  placeRival(run, 0.4, 0);
  assert.equal(run.duel.passDirection, 'left');
  run.traffic.set(car.id, { lateral: -1 - car.lane });
  placeRival(run, 0.4, -1);
  assert.equal(run.duel.burst, 0);
});

test('a car between driver and rival breaks a full tow before a burst', () => {
  const run = rivalAt(18.1, 'rin');
  const car = TRAFFIC.find((c) => c.passTime > run.progress);
  run.progress = car.passTime - 0.12;
  run.traffic.set(car.id, { hidden: true });
  run.duel.charge = 1;
  placeRival(run, 0.35, 0);
  assert.equal(run.duel.passDirection, 'left');
  run.traffic.set(car.id, { lateral: -car.lane });
  placeRival(run, 0.35, -1);
  assert.equal(run.duel.charge, 0);
  assert.equal(run.duel.burst, 0);
  assert.equal(run.duel.phase, 'wait');
});

test('short coastal transfers cannot start a challenge that ends mid-pass', () => {
  for (const [city, progress] of [
    ['NAHA', 675],
    ['ISHIGAKI', 704],
  ]) {
    const run = enter(city);
    run.progress = progress;
    step(run, {}, dt);
    assert.equal(run.duel, null);
  }
});

test('a traffic impact does not send the rival into the recommended passing lane', () => {
  const run = enter('HIMEJI');
  run.lane = 1;
  run.rivals = tourRivals(2, 'miki');
  const gestures = createGestureInput();
  const input = () =>
    gestures.sample(run.elapsed * 1000, run.lane, run.velocity);
  until(run, () => run.duel?.phase === 'ready', input, 260);
  assert.equal(run.duel.passDirection, 'left');
  swipe(gestures, run, -1);
  until(run, () => run.duel?.phase === 'won', input, 240);
  assert.ok(run.duel.trafficHit);
  assert.equal(run.health, 100);
});

for (const rival of RIVALS) {
  function encounter() {
    const run = enter('SHINJUKU');
    run.rivals = tourRivals(2, rival.id);
    run.progress = 18.1;
    run.routeChoices = { 'shinjuku-cities': 1 };
    step(run, {}, dt);
    return run;
  }

  test(
    rival.name + ' can be passed with one swipe in the indicated direction',
    () => {
      const run = encounter();
      run.lane = rival.lane;
      const gestures = createGestureInput();
      const input = () =>
        gestures.sample(run.elapsed * 1000, run.lane, run.velocity);
      until(run, () => run.duel?.phase === 'ready', input, 260);
      const direction = run.duel.passDirection;
      assert.ok(['left', 'right'].includes(direction));
      swipe(gestures, run, direction === 'left' ? -1 : 1);
      until(run, () => run.duel?.phase === 'passing', input, 60);
      until(run, () => run.duel?.phase === 'won', input, 240);
      assert.equal(run.rivalVictory.slingshot, true);
      assert.equal(run.health, 100);
    },
  );

  test(
    rival.name + ' approaches from down the road before reaching draft range',
    () => {
      const run = encounter();
      let previous = rivalSprite(run);
      assert.ok(previous.z > 200 && previous.opacity < 0.1);
      for (let i = 0; i < 90; i++) {
        step(run, {}, dt);
        const sprite = rivalSprite(run);
        assert.ok(Math.abs(previous.z - sprite.z) < 5);
        assert.ok(sprite.opacity >= previous.opacity);
        previous = sprite;
      }
      assert.equal(previous.opacity, 1);
      assert.ok(previous.z < 80 && previous.z > PLAYER_Z + CONTACT_DEPTH);
    },
  );

  test(
    rival.name +
      ' collides with moving traffic and deflects it without charging the player for the impact',
    () => {
      const run = encounter();
      until(run, () => run.duel.trafficHit);
      const sprite = rivalSprite(run);
      const car = TRAFFIC.find((o) => run.traffic.get(o.id)?.impact > 0);
      assert.ok(car);
      const position = trafficPosition(car, run.progress, run.traffic);
      assert.ok(
        Math.abs(position.z - sprite.z) >= CONTACT_DEPTH ||
          Math.abs(position.lane - sprite.lane) > 0.45,
      );
      assert.equal(run.health, 100);
      assert.notEqual(sprite.contactSide, null);
      assert.equal(run.rivalVictory, undefined);
      const first = run.duel.trafficHit.at;
      step(run, {}, 0.15);
      assert.equal(run.duel.trafficHit.at, first);
      assert.ok(
        Math.abs(
          trafficPosition(car, run.progress, run.traffic).lane - car.lane,
        ) > 0.1,
      );
    },
  );

  test(
    rival.name + ' has solid bumpers and sides in a player encounter',
    () => {
      for (const [offset, expected] of [
        [0, 'bumper'],
        [0.49, 'scrape'],
      ]) {
        const run = encounter();
        run.lane = rival.lane + (rival.lane === 1 ? -offset : offset);
        run.duel.position = run.progress + 0.01;
        stepRival(run, cityNamed('SHINJUKU'), { phase: 'road' }, 1, 0);
        assert.equal(run.duel.phase, expected);
        assert.ok(run.health < 100 && run.speed < 340);
        assert.equal(run.rivalVictory, undefined);
      }
    },
  );
}

test('a Comet slingshot queues one free burst until Miki is clear', () => {
  const run = enter('SHINJUKU', { ...starterBuild, id: 'comet' });
  const gestures = createGestureInput();
  const input = () =>
    gestures.sample(run.elapsed * 1000, run.lane, run.velocity);
  until(run, () => run.duel?.phase === 'chase');
  swipe(gestures, run, 1);
  until(run, () => run.duel?.phase === 'ready', input);
  swipe(gestures, run, -1);
  until(run, () => run.duel?.phase === 'passing', input);
  const before = run.chain.count;
  until(run, () => run.duel?.phase === 'won', input);
  assert.ok(run.rivalVictory.slingshot);
  assert.equal(run.chain.points, 5);
  assert.equal(run.chain.count, before);
  until(run, () => run.chain.count > before, input, 300);
  assert.ok(!run.duel?.burst);
  assert.equal(run.chain.count, before + 1);
  assert.ok(run.chain.active);
});
