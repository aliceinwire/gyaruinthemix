import test from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../src/games/happy/i18n.js';
import { rivalCue } from '../src/games/happy/rival-ui.js';
import { roadDuel } from '../src/games/happy/road-activity.js';
import { createGestureInput } from '../src/games/happy/gestures.js';
import {
  RIVALS,
  rivalPullingAway,
  rivalSprite,
  stepRival,
  tourRivals,
} from '../src/games/happy/rivals.js';
import {
  CONTACT_DEPTH,
  contactWidth,
  TRAFFIC,
  trafficAt,
  trafficPosition,
} from '../src/games/happy/traffic.js';
import { NAV, PLAYER_Z, profileAtTime } from '../src/games/happy/route.js';
import {
  createRun,
  createForkTrial,
  step,
  snapshot,
} from '../src/games/happy/simulation.js';
import { CATALOG } from '../src/games/happy/parts.js';
import { engineSpeeds } from '../src/games/happy/engines.js';
import { starterBuild } from '../src/games/happy/garage.js';
import { cityNamed } from '../src/games/happy/itinerary.js';
import { CONTROL_WINDOWS } from '../src/games/happy/controls.js';

function tuned(id, level = 0, gearbox = 'stock') {
  const parts = CATALOG.gearbox[gearbox].stats;
  return {
    ...starterBuild,
    parts,
    engine: { id, level, ...engineSpeeds(id, level, parts) },
  };
}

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

function passMiki(run) {
  const gestures = createGestureInput();
  const input = () =>
    gestures.sample(run.elapsed * 1000, run.lane, run.velocity);
  until(run, () => run.duel?.phase === 'chase');
  assert.equal(rivalSprite(run).rival.id, 'miki');
  assert.ok(run.routeChoices['shinjuku-cities'], 'The fork choice comes first');
  swipe(gestures, run, 1);
  // Hold boost until the stock engine closes the speed gap, then swipe.
  gestures.begin({ id: 2, x: 0, y: 0, now: run.elapsed * 1000, width: 320 });
  until(run, () => run.duel?.phase === 'ready', input);
  assert.equal(run.rivalVictory, undefined);
  assert.equal(run.duel.passDirection, 'left');
  until(run, () => run.speed >= 415, input);
  swipe(gestures, run, -1);
  until(run, () => run.duel?.phase === 'passing', input);
  gestures.end(2);
  return input;
}

test('gesture lane changes build a tow and win a rolling duel on the first visit', () => {
  const run = enter('SHINJUKU');
  const input = passMiki(run);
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

function rivalAt(progress, id = 'miki', notes = {}) {
  const run = enter('SHINJUKU');
  run.progress = progress;
  run.rivals = tourRivals(RIVALS.length - 1, id);
  run.rivalNotes = notes;
  run.routeChoices['shinjuku-cities'] = 1;
  stepRival(run, cityNamed('SHINJUKU'), { phase: 'road' }, 1, dt);
  return run;
}
function placeRival(run, gap, lane) {
  run.lane = lane;
  run.duel.position = run.progress + gap;
  stepRival(run, cityNamed('SHINJUKU'), { phase: 'road' }, 1, 0);
}

const cue = (run, mode = 'gestures', copy = COPY.en) =>
  rivalCue(run, mode, (key) => copy[key]);

test('a learned line extends drafting reach only against that rival and respects her current lane', () => {
  for (const { id, lane } of RIVALS) {
    const range = id === 'miki' ? 1.65 : 2.2;
    const run = rivalAt(18.1, id, { [id]: 1 });
    assert.equal(cue(run), COPY.en[id + 'Line']);
    run.duel.age = 2;
    placeRival(run, range * 1.21, lane);
    assert.equal(cue(run), 'Boost to catch ' + run.duel.rival.name + '!');
    run.chain.active = true;
    assert.doesNotMatch(cue(run), /Boost/);
    run.chain.active = false;
    placeRival(run, range * 1.19, lane);
    assert.equal(run.duel.phase, 'drafting');
    assert.equal(run.duel.preview, null);
    const beginner = rivalAt(18.1, id, { [id === 'aya' ? 'rin' : 'aya']: 2 });
    placeRival(beginner, range * 1.01, lane);
    assert.equal(beginner.duel.phase, 'chase');
    assert.doesNotMatch(cue(beginner), /Boost/);
    beginner.duel.age = 2;
    assert.match(cue(beginner), /Boost/);
  }
  const aya = rivalAt(18.1, 'aya', { aya: 1 });
  aya.progress += 6;
  aya.duel.lane = 0;
  placeRival(aya, 0.6, -1);
  assert.match(cue(aya), /middle lane/);
  const miki = rivalAt(18.1, 'miki', { miki: 1 });
  miki.duel.trafficHit = { at: miki.elapsed, lane: 0.48 };
  miki.duel.lane = 0.48;
  placeRival(miki, 0.6, -1);
  assert.match(cue(miki), /middle lane/);
});

test('a preview adapts to traffic without authorizing a pass or switching back needlessly', () => {
  const run = rivalAt(18.1, 'rin', { rin: 2 });
  run.progress = 22.1;
  const car = TRAFFIC.find((c) => c.passTime > run.progress);
  run.traffic.set(car.id, { hidden: true });
  run.duel.charge = 0.8;
  placeRival(run, 0.4, 0);
  assert.equal(run.duel.preview, 'right');
  assert.equal(run.duel.passDirection, null);
  run.traffic.clear();
  placeRival(run, 0.4, 0);
  // The next left-lane car also blocks the exit until less charging time remains.
  assert.equal(run.duel.preview, null);
  run.duel.charge = 0.95;
  placeRival(run, 0.4, 0);
  assert.equal(run.duel.preview, 'left');
  for (const copy of Object.values(COPY)) {
    assert.equal(cue(run, 'gestures', copy), copy.hold_left);
    assert.doesNotMatch(cue(run, 'buttons', copy), /←|→/);
  }
  run.traffic.set(car.id, { hidden: true });
  run.duel.charge = 1;
  placeRival(run, 0.4, 0);
  assert.equal(run.duel.preview, null);
  assert.equal(cue(run), COPY.en.swipe_left);
  assert.equal(cue(run, 'buttons'), COPY.en.steer_left);
  run.progress = car.passTime - 0.08;
  run.traffic.set(car.id, { lateral: -car.lane });
  placeRival(run, 0.4, 0);
  assert.equal(run.duel.phase, 'wait');
  assert.equal(run.duel.passDirection, null);
  assert.doesNotMatch(cue(run), /Swipe|Hold/);
});

test('Chana does not preview the lane Aya is about to occupy', () => {
  const run = rivalAt(18.1, 'aya', { aya: 2 });
  run.duel.charge = 0.5;
  placeRival(run, 0.2, -1);
  assert.equal(run.duel.preview, 'right');
  run.progress = run.duel.start + 4.8;
  placeRival(run, 0.2, -1);
  assert.equal(run.duel.phase, 'drafting');
  assert.equal(run.duel.preview, null);
});

test('from the middle, Chana favors the side that stays clear through a delayed swipe', () => {
  const run = enter('KAGOSHIMA', tuned('twinScroll'));
  run.rivals = tourRivals(2, 'rin');
  until(run, () => run.duel?.phase === 'ready');
  assert.equal(run.duel.passDirection, 'left');
  for (let i = 0; i < 20; i++) step(run, {}, dt);
  const gestures = createGestureInput();
  swipe(gestures, run, -1);
  until(
    run,
    () => run.duel?.phase === 'won',
    () => gestures.sample(run.elapsed * 1000, run.lane, run.velocity),
    200,
  );
  assert.equal(run.rivalVictory.slingshot, true);
  assert.equal(run.health, 100);
});

test('a jump preserves a live slingshot but never grants one for a normal pass', () => {
  for (const [phase, burst, charged] of [
    ['passing', 1.2, true],
    ['passing', 0, false],
    ['ready', 0, false],
  ]) {
    const run = rivalAt(18.1);
    Object.assign(run.duel, { phase, burst, draftLane: 1 });
    run.airborne = true;
    placeRival(run, 0.1, 0);
    placeRival(run, -0.6, 0);
    assert.equal(run.rivalVictory?.slingshot, charged);
  }
});

test('leaving early for a previewed lane never triggers a slingshot', () => {
  const run = rivalAt(18.1, 'miki', { miki: 3 });
  run.duel.charge = 0.5;
  placeRival(run, 0.45, 1);
  assert.equal(run.duel.preview, 'left');
  placeRival(run, 0.45, 0);
  assert.equal(run.duel.preview, null);
  assert.equal(run.duel.burst, 0);
  assert.equal(run.duel.charge, 0);
  assert.equal(run.duel.phase, 'chase');
});

test('Rin cannot outrun a correct swipe at the edge of drafting range after a long chase', () => {
  const run = enter('KAWASAKI', { ...tuned('twinScroll', 20), draftKit: true });
  run.rivals = tourRivals(2, 'rin');
  const gestures = createGestureInput();
  for (let i = 0; i < 180; i++) step(run, { brake: true }, dt);
  until(
    run,
    () => run.duel.phase === 'ready',
    () => ({
      boost: rivalPullingAway(run),
    }),
  );
  assert.ok(run.duel.position - run.progress > 2.18);
  swipe(gestures, run, run.duel.passDirection === 'left' ? -1 : 1);
  const input = () =>
    gestures.sample(run.elapsed * 1000, run.lane, run.velocity);
  until(run, () => run.duel.phase === 'passing', input, 45);
  assert.ok(run.duel.position - run.progress > 2.2);
  until(run, () => run.duel.phase === 'won', input, 360);
  assert.equal(run.rivalVictory.slingshot, true);
});

test('boosting into Miki costs speed and health and a held contact cannot deal repeated damage', () => {
  const run = rivalAt(18.1);
  run.build = tuned('twinScroll');
  run.lane = 1;
  until(
    run,
    () => run.duel.phase === 'bumper',
    () => ({ boost: true }),
  );
  assert.equal(run.health, 90);
  assert.ok(run.speed < run.build.engine.boost * 0.63);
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

test('armor softens direct rival hits and scrapes but never erases contact', () => {
  for (const scrape of [false, true]) {
    const run = rivalAt(19);
    run.build = { ...run.build, armor: 3 };
    const width = contactWidth(
      run.duel.rival.width,
      profileAtTime(run.progress, run.routeChoices).width,
    );
    placeRival(run, 0, scrape ? 1 - width * 0.92 : 1);
    assert.equal(run.health, scrape ? 99 : 93);
    assert.equal(run.rivalVictory, undefined);
  }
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
  const fast = ['miu', 'rei', 'mei', 'kira', 'runa'].includes(rival.id);
  function encounter(build = starterBuild) {
    const run = enter('SHINJUKU', build);
    if (build.engine) run.speed = build.engine.cruise;
    run.rivals = tourRivals(RIVALS.length - 1, rival.id);
    run.progress = 18.1;
    run.routeChoices = { 'shinjuku-cities': 1 };
    step(run, {}, dt);
    assert.equal(run.duel.rival.id, rival.id);
    return run;
  }

  test(
    rival.name +
      ' can be passed with a timed swipe ' +
      (fast
        ? 'with a tuned Race I4 and race gearbox'
        : 'with a Twin-Scroll I4'),
    () => {
      const run = encounter(
        fast ? tuned('raceFour', 25, 'raceSeven') : tuned('twinScroll'),
      );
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

  if (fast)
    test(
      rival.name +
        ' can escape a stock car attempting the first available pass',
      () => {
        const run = encounter();
        run.lane = rival.lane;
        const gestures = createGestureInput();
        let swiped = false;
        until(
          run,
          () => run.duel?.phase === 'missed',
          () => {
            if (!swiped && run.duel?.phase === 'ready') {
              swipe(gestures, run, run.duel.passDirection === 'left' ? -1 : 1);
              swiped = true;
            }
            return gestures.sample(run.elapsed * 1000, run.lane, run.velocity);
          },
          900,
        );
        assert.equal(swiped, !['mei', 'runa'].includes(rival.id));
        assert.equal(run.rivalVictory, undefined);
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
      assert.ok(previous.z > PLAYER_Z + CONTACT_DEPTH);
      const gap =
        (rival.id === 'miki' ? 0.45 : 0.62) +
        rival.pace *
          NAV.routePace(run.duel.start, run.routeChoices) *
          run.duel.age -
        (run.progress - run.duel.start);
      assert.ok(Math.abs(previous.z - (PLAYER_Z + 64 * gap)) < 2);
    },
  );

  test(
    rival.name +
      ' collides with moving traffic and deflects it without charging the player for the impact',
    () => {
      const run = encounter();
      if (rival.id === 'sora') {
        const target = trafficAt(run.progress, run.traffic)[0];
        run.traffic.set(target.id, {
          lateral: rival.lane - target.lane,
          depth: rivalSprite(run).z + 42 - target.z,
        });
      }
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

  test(rival.name + ' keeps the braking cue when motion is reduced', () => {
    const run = encounter();
    const direction = rival.lane > 0 ? -1 : 1;
    run.duel.trafficHit = {
      at: run.elapsed,
      lane: rival.lane + direction * 0.7,
      side: 0,
    };
    assert.equal(rivalSprite(run).contactSide, 0);
    step(run, {}, 0.2);
    step(run, {}, 0.06);
    const sprite = rivalSprite(run);
    assert.equal(sprite.contactSide, null);
    assert.equal(sprite.braking, true);
    assert.equal(Math.sign(sprite.sway), -direction);
    assert.equal(Math.sign(sprite.yaw), direction);
    run.reducedMotion = true;
    assert.deepEqual(rivalSprite(run), { ...sprite, sway: 0, yaw: 0 });
    step(run, {}, 0.25);
    assert.equal(rivalSprite(run).braking, false);
  });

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
  const input = passMiki(run);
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

function skillRace(id, age = 2) {
  const run = rivalAt(18.1, id);
  for (const car of trafficAt(run.progress))
    run.traffic.set(car.id, { hidden: true });
  run.lane = run.duel.rival.lane === 0 ? 1 : 0;
  run.elapsed = age;
  Object.assign(run.duel, {
    age,
    phase: 'chase',
    position: run.progress + 0.8,
  });
  return run;
}

function rivalSpeed(run) {
  const before = run.duel.position;
  stepRival(run, cityNamed('SHINJUKU'), { phase: 'road' }, 1, dt);
  return Math.round(((run.duel.position - before) * 340) / dt);
}

test('each Tour driver has her own cruise speed and localized skill, racing line and paint', () => {
  assert.equal(RIVALS.length, 11);
  assert.equal(new Set(RIVALS.map((r) => r.skill)).size, RIVALS.length);
  assert.equal(
    new Set(RIVALS.map((r) => Math.round(r.pace * 340))).size,
    RIVALS.length,
  );
  for (const { id } of RIVALS)
    for (const copy of [COPY.ja, COPY.en, COPY.it])
      for (const suffix of ['Skill', 'Line', 'Paint'])
        assert.ok(copy[id + suffix], id + suffix);
});

test('line holders accelerate on guard and Aya accelerates during the merge', () => {
  for (const [id, cruise, boost] of [
    ['miki', 410, 492],
    ['rin', 422, 507],
  ]) {
    assert.equal(rivalSpeed(skillRace(id, 3)), cruise);
    assert.equal(rivalSpeed(skillRace(id, 4.1)), boost);
    assert.equal(rivalSpeed(skillRace(id, 4.9)), cruise);
  }
  const aya = skillRace('aya', 5.1);
  assert.equal(rivalSpeed(aya), 416);
  aya.duel.start = aya.progress - 5.1;
  assert.equal(rivalSpeed(aya), 499);
  aya.duel.lane = 0;
  assert.equal(rivalSpeed(aya), 416);
});

test('launch, pulse and finish boosts change measured road speed only during their windows', () => {
  assert.equal(rivalSpeed(skillRace('yui', 2)), 514);
  assert.equal(rivalSpeed(skillRace('yui', 3)), 412);
  for (const start of [2, 6]) {
    const miu = skillRace('miu', start);
    assert.equal(rivalSpeed(miu), 672);
    assert.match(cue(miu), /Pulse boost/);
    assert.equal(rivalSpeed(skillRace('miu', start + 1)), 540);
  }
  const runa = skillRace('runa');
  assert.equal(rivalSpeed(runa), 648);
  runa.progress = cityNamed('SHINJUKU').end - 3;
  runa.duel.position = runa.progress + 0.8;
  runa.duel.phase = 'ready';
  assert.equal(rivalSpeed(runa), 828);
});

test('Mei loses speed on traffic contact before rebounding, Kira responds only to a player boost', () => {
  const mei = skillRace('mei');
  mei.duel.trafficHit = { at: mei.elapsed, lane: 0, side: 0 };
  assert.equal(rivalSpeed(mei), 490);
  mei.elapsed += 0.6;
  assert.equal(rivalSpeed(mei), 768);
  mei.elapsed += 1;
  assert.equal(rivalSpeed(mei), 612);
  const kira = skillRace('kira');
  assert.equal(rivalSpeed(kira), 588);
  kira.boosting = true;
  assert.equal(rivalSpeed(kira), 732);
  kira.chain.active = true;
  assert.equal(rivalSpeed(kira), 588);
  kira.chain.active = false;
  Object.assign(kira.duel, { phase: 'passing', burst: 1, draftLane: -1 });
  assert.equal(rivalSpeed(kira), 732);
});

test('Nao steers into the open gap around traffic and keeps that choice across a road save', () => {
  const run = skillRace('nao');
  assert.equal(rivalSpeed(run), 414);
  assert.equal(run.duel.skillLane, undefined);
  const ahead = rivalSprite(run).z + 60;
  const cars = trafficAt(run.progress);
  for (const [lane, car] of [
    [0, cars[0]],
    [-1, cars[1]],
    [1, cars[2]],
  ])
    run.traffic.set(car.id, { lateral: lane - car.lane, depth: ahead - car.z });
  rivalSpeed(run);
  assert.equal(run.duel.skillLane, undefined);
  run.traffic.set(cars[2].id, { hidden: true });
  assert.equal(rivalSpeed(run), 497);
  assert.equal(run.duel.skillLane, 1);
  assert.ok(Math.abs(run.duel.lane - 1.75 * dt) < 1e-8);
  const scene = cityNamed('SHINJUKU');
  const saved = roadDuel(run.duel);
  run.duel = roadDuel(saved, scene);
  assert.equal(run.duel.skillLane, 1);
  assert.equal(run.duel.rival.id, 'nao');
  rivalSpeed(run);
  assert.ok(run.duel.lane > 0.05);
  for (const skillLane of [9, 0, 0.4])
    assert.equal(roadDuel({ ...saved, skillLane }, scene).skillLane, undefined);
  assert.equal(
    roadDuel({ ...saved, rival: 'miki' }, scene).skillLane,
    undefined,
  );
});

test('Sora sweeps one clear lane at a time and Rei moves only after a sustained draft', () => {
  const sora = skillRace('sora', 3);
  assert.equal(rivalSpeed(sora), 418);
  assert.equal(sora.duel.lane, 1);
  sora.duel.age = 3.5;
  assert.equal(rivalSpeed(sora), 501);
  assert.equal(sora.duel.skillLane, 0);
  assert.ok(Math.abs(sora.duel.lane - (1 - dt * 1.28)) < 1e-8);
  Object.assign(sora.duel, { age: 5.6, lane: 0 });
  assert.equal(rivalSpeed(sora), 501);
  assert.equal(sora.duel.skillLane, -1);
  const rei = skillRace('rei');
  rei.lane = -1;
  Object.assign(rei.duel, { phase: 'drafting', charge: 0.1 });
  assert.equal(rivalSpeed(rei), 564);
  assert.equal(rei.duel.lane, -1);
  rei.duel.charge = 0.45;
  assert.equal(rivalSpeed(rei), 677);
  assert.equal(rei.duel.skillLane, 0);
  assert.ok(Math.abs(rei.duel.lane + 1 - dt * 1.48) < 1e-8);
  Object.assign(rei.duel, {
    phase: 'ready',
    charge: 1,
    lane: -0.8,
    draftLane: -1,
  });
  rivalSpeed(rei);
  assert.equal(rei.duel.lane, -0.8);
  assert.equal(rei.duel.usingSkill, false);
});
