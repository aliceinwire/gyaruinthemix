import assert from 'node:assert/strict';
import test from 'node:test';
import { createClub } from '../src/games/happy/club.js';
import { createGarage } from '../src/games/happy/garage.js';
import { COPY } from '../src/games/happy/i18n.js';
import { cityNamed } from '../src/games/happy/itinerary.js';
import { createRally } from '../src/games/happy/rally.js';
import {
  createForkTrial,
  createRun,
  snapshot,
  advanceDrive,
  step,
} from '../src/games/happy/simulation.js';
import { createTour } from '../src/games/happy/tour.js';

function memory() {
  const entries = new Map();
  return {
    get length() {
      return entries.size;
    },
    key: (i) => [...entries.keys()][i],
    getItem: (k) => entries.get(k),
    setItem: (k, v) => entries.set(k, v),
  };
}
function setup(db) {
  const rally = createRally(db);
  const tour = createTour(db);
  const garage = createGarage(db, rally, tour);
  return createClub(db, { tour, garage });
}
const english = (key) => COPY.en[key];
function drive(club, save) {
  const run = createRun(save);
  run.status = 'running';
  run.speed = 340;
  club.begin(run);
  return run;
}
function cross(run) {
  const index = run.checkpoint;
  for (let i = 0; i < 2000 && run.checkpoint === index; i++)
    step(run, {}, 1 / 60);
  assert.equal(run.checkpoint, index + 1);
  assert.equal(run.checkpointResult.index, index);
  return run.checkpointResult;
}

test('old selections all start the same tour and one arrival settles all rewards once', () => {
  for (const old of [
    'tour',
    'show',
    'pit',
    'series',
    'team',
    'project',
    'meet',
    'constructor',
  ]) {
    const db = memory();
    db.setItem('gyaruinthemix.happy.club.v1.selected', old);
    db.setItem('gyaruinthemix.happy.club.v1.show.style', 'truck');
    const club = setup(db);
    const run = drive(club);
    const start = snapshot(run);
    assert.ok(!start.tuned);
    assert.ok(!('club' in start));
    step(run, {}, 1 / 60);
    assert.ok(run.club.show.ramp);
    assert.ok(run.club.pit && run.club.meet && run.club.team);
    assert.equal(run.club.shop.project.stage, 0);
    assert.deepEqual(run.club.series.beaten, []);
    const result = cross(run);
    club.finish(run, result);
    const after = setup(db);
    const rewards = after.menu(english, 'meet').text;
    assert.match(rewards, /Tickets 2/);
    assert.equal(after.menu(english, 'project').project.stage, 1);
    const retry = drive(after, start);
    after.finish(retry, cross(retry));
    assert.equal(after.menu(english, 'meet').text, rewards);
    advanceDrive(run);
    after.begin(run);
    for (let i = 0; i < 700 && !run.duel; i++) step(run, {}, 1 / 60);
    assert.ok(run.duel && !run.duel.teammate);
    assert.equal(run.duel.rival.id, 'miki');
  }
});

test('pink hearts, a gold follow-up and a clean ramp landing all work without opening the garage', () => {
  const db = memory();
  const club = setup(db);
  const run = drive(club);
  const advance = (time, lane) => {
    for (let i = 0; i < 900 && run.progress < time; i++)
      step(run, { steer: (lane - run.lane) * 7 - run.velocity * 0.5 }, 1 / 120);
    assert.ok(run.progress >= time);
  };
  advance(3.05, 0);
  assert.equal(run.hearts, 1);
  const { target, ramp } = run.club.show;
  assert.deepEqual(target.lanes, [-1]);
  assert.equal(ramp.lane, 1);
  advance(target.time + 0.04, -1);
  assert.equal(run.club.show.gold, 1);
  assert.equal(run.club.show.jumps, 0);
  assert.equal(run.hearts, 2);
  club.finish(run, cross(run));
  const next = drive(club);
  for (let i = 0; i < 900 && next.progress < ramp.time + 1.5; i++)
    step(
      next,
      { steer: (ramp.lane - next.lane) * 7 - next.velocity * 0.5 },
      1 / 120,
    );
  assert.ok(next.airborne && next.jumpLift > 40);
  for (let i = 0; i < 400 && next.progress < ramp.time + 3; i++)
    step(next, {}, 1 / 120);
  assert.equal(next.club.show.jumps, 1);
  assert.equal(next.club.show.gold, 0);
  club.finish(next, cross(next));
  const fresh = drive(setup(db));
  assert.equal(fresh.club.show.parts, 1);
  assert.equal(fresh.club.show.landings, 1);
});

test('time trials and water crossings suspend Tour events', () => {
  const club = setup(memory());
  const trial = createForkTrial();
  club.begin(trial);
  assert.equal(trial.club, null);
  assert.equal(trial.tuned, false);
  const run = createRun();
  run.checkpoint = cityNamed('KAGOSHIMA').index + 1;
  club.begin(run);
  assert.equal(run.club, null);
  assert.equal(run.tuned, false);
  run.checkpoint = 0;
  run.voyage = { type: 'south' };
  club.begin(run);
  assert.equal(run.club, null);
});

test('Tour runs without persistent storage and localizes every earned upgrade', () => {
  const club = setup();
  const run = drive(club);
  for (const lang of ['ja', 'en', 'it']) {
    const t = (key) => {
      assert.equal(typeof COPY[lang][key], 'string', lang + ' ' + key);
      return COPY[lang][key];
    };
    t('clubTour');
    for (const key of ['team', 'pit', 'show', 'series', 'project', 'meet']) {
      const menu = club.menu(t, key);
      assert.ok(menu.title && menu.text);
      for (const option of menu.actions) assert.ok(option.label);
    }
    run.club.activity.cue(run, t);
  }
  club.finish(run, cross(run));
});

test('a trial preserves live standings but a fresh Tour drops provisional winnings', () => {
  const club = setup(memory());
  const run = drive(club);
  run.club.activity.tick(run, { won: { id: 'miki' } });
  const live = club.menu(english, 'series');
  assert.ok(live.actions.some((a) => a.id === 'risk'));
  club.begin(createForkTrial());
  assert.deepEqual(club.menu(english, 'series'), live);
  drive(club);
  const fresh = club.menu(english, 'series');
  assert.equal(fresh.order.at(-1), 'player');
  assert.deepEqual(fresh.actions, []);
});

test('a pit holds the burst until release even when a gesture clears during a frame', () => {
  const club = setup(memory());
  const run = drive(club);
  run.checkpoint = cityNamed('SHIBUYA').index;
  club.begin(run);
  const bay = run.club.pit;
  assert.ok(Number.isFinite(bay.time));
  run.progress = bay.time - 0.12;
  run.lane = bay.lane;
  run.chain.points = 5;
  run.boost = 30;
  step(run, { brake: true }, 0.01);
  assert.ok(run.club.servicing);
  for (let i = 0; i < 90; i++) step(run, { boost: true, steer: -1 }, 1 / 60);
  assert.equal(run.chain.count, 0);
  assert.equal(run.chain.points, 5);
  assert.ok(run.boost >= 30);
  assert.equal(run.lane, bay.lane);
  for (let i = 0; i < 22; i++) step(run, {}, 1 / 60);
  assert.ok(bay.done);
  assert.equal(run.chain.count, 1);
  assert.ok(run.chain.active);
});
