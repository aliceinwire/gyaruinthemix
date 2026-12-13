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

test('a touring activity starts at departure and switches only on arrival', () => {
  const db = memory();
  const club = setup(db);
  assert.equal(club.selected(), 'tour');
  const stock = drive(club);
  assert.equal(stock.club, null);
  assert.equal(stock.tuned, false);
  club.select('meet');
  const run = drive(club);
  const start = snapshot(run);
  assert.equal(start.tuned, true);
  assert.ok(!('club' in start));
  assert.equal(run.club.id, 'meet');
  club.select('show');
  club.act('show', 'truck');
  assert.equal(run.club.id, 'meet');
  const result = cross(run);
  club.finish(run, result);
  assert.equal(result.clubReward.key, 'meetCrowd');
  assert.ok(result.clubReward.value > 0);
  club.begin(run);
  assert.equal(run.club.id, 'show');
  assert.equal(run.club.state.style, 'truck');
  const restored = setup(db);
  const fresh = drive(restored, snapshot(run));
  assert.equal(fresh.club.id, 'show');
  assert.equal(fresh.club.state.style, 'truck');
  restored.select('meet');
  const payment = restored.menu(english).text;
  assert.match(payment, /Tickets 2/);
  const duplicate = drive(restored, start);
  restored.finish(duplicate, cross(duplicate));
  assert.equal(restored.menu(english).text, payment);
});

test('touring activities keep time trials, post-mainland stages and stock saves separate', () => {
  const db = memory();
  db.setItem('gyaruinthemix.happy.club.v1.selected', 'constructor');
  const club = setup(db);
  assert.equal(club.selected(), 'tour');
  club.select('series');
  club.select('__proto__');
  const trial = createForkTrial();
  club.begin(trial);
  assert.equal(trial.club, null);
  assert.equal(trial.tuned, false);
  const run = createRun();
  run.checkpoint = cityNamed('KAGOSHIMA').index + 1;
  club.begin(run);
  assert.equal(run.club, null);
  assert.equal(run.tuned, false);
  assert.equal(club.selected(), 'series');
});

test('all activities can run without persistent storage and have localized controls', () => {
  const club = setup();
  for (const mode of ['team', 'pit', 'show', 'series', 'project', 'meet']) {
    club.select(mode);
    const run = drive(club);
    assert.equal(run.club.id, mode);
    for (const lang of ['ja', 'en', 'it']) {
      const t = (key) => {
        assert.equal(typeof COPY[lang][key], 'string', lang + ' ' + key);
        return COPY[lang][key];
      };
      t('club_' + mode);
      const menu = club.menu(t);
      assert.ok(menu.title && menu.text);
      for (const option of menu.actions) assert.ok(option.label);
      run.club.activity.cue?.(run, t);
    }
    club.finish(run, cross(run));
  }
});

test('a trial preserves live standings but restarting outside the league drops provisional winnings', () => {
  const club = setup(memory());
  club.select('series');
  const run = drive(club);
  run.club.activity.tick(run, { won: { id: 'miki' } });
  const live = club.menu(english);
  assert.ok(live.actions.some((a) => a.id === 'risk'));
  club.begin(createForkTrial());
  assert.deepEqual(club.menu(english), live);
  club.select('tour');
  drive(club);
  club.select('series');
  const fresh = club.menu(english);
  assert.equal(fresh.order.at(-1), 'player');
  assert.deepEqual(fresh.actions, []);
});

test('a pit holds the burst until release even when a gesture clears during a frame', () => {
  const club = setup(memory());
  club.select('pit');
  const run = drive(club);
  const bay = run.club.state;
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
