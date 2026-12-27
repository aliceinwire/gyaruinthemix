import { ENGINES } from '../src/games/happy/engines.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createJapanGoals,
  japanGoalCopy,
} from '../src/games/happy/japan-goals.js';
import { createJapan, chapters } from '../src/games/happy/japan.js';
import { JAPAN_SCENES } from '../src/games/happy/itinerary.js';
import { createClub } from '../src/games/happy/club.js';
import { createGarage } from '../src/games/happy/garage.js';
import { createTour } from '../src/games/happy/tour.js';
import { createRally } from '../src/games/happy/rally.js';
import { step } from '../src/games/happy/simulation.js';
import { passingLaneClear } from '../src/games/happy/traffic.js';

function setup() {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key),
    setItem: (key, value) => data.set(key, value),
    key: (i) => [...data.keys()][i],
    get length() {
      return data.size;
    },
  };
  const tour = createTour(storage);
  const garage = createGarage(storage, createRally(storage), tour);
  const club = createClub(storage, { garage, tour });
  const japan = createJapan(storage);
  function enter(region, goal, index = 0, visited = []) {
    const run = japan.open({ region, goal });
    const scene = JAPAN_SCENES[region][index];
    Object.assign(run, {
      status: 'running',
      speed: 340,
      progress: scene.start,
      checkpoint: index,
    });
    run.japan.controls.prepare(run, visited);
    club.begin(run);
    run.japan.controls.equip(run, visited);
    return run;
  }
  function finish(run) {
    const { region } = run.japan;
    const { index, name } = JAPAN_SCENES[region][run.checkpoint];
    const result = { index, name };
    if (index === JAPAN_SCENES[region].length - 1) run.status = 'finished';
    else run.checkpoint++;
    club.finish(run, result);
    japan.settle(run, result);
  }
  return { club, japan, garage, storage, enter, finish };
}
function pass(run, id = run.rivals.preferred.id, slingshot = true) {
  const won = { id, slingshot };
  run.club.win = won;
  run.club.activity.tick?.(run, { won });
  run.japan.controls.tick(run, { won });
}
const en = (key) => japanGoalCopy.en[key];

test('postcards keep the finish car and its fitted panels across reloads and later trips', () => {
  const { japan, enter, finish, storage } = setup();
  const trip = enter('chubu', 1, JAPAN_SCENES.chubu.length - 1);
  trip.build = { ...trip.build, id: 'sprint', generation: 2, livery: 'aya' };
  trip.club.shop.project = { id: 9, model: 1, stage: 4 };
  finish(trip);
  const card = { region: 'chubu', goal: 0 };
  const appearance = {
    id: 'sprint',
    generation: 2,
    livery: 'aya',
    project: { model: 1, stage: 2 },
  };
  assert.deepEqual(japan.photoCar(card), appearance);
  finish(enter('okinawa', 0, JAPAN_SCENES.okinawa.length - 1));
  assert.deepEqual(createJapan(storage).photoCar(card), appearance);
  assert.equal(japan.photoCar({ region: 'kanto', goal: 0 }), undefined);
  const key = 'gyaruinthemix.happy.japan.v1.photo.chubu.0';
  const veteran = { id: 'sprint', livery: 'rin', generation: 12, crown: true };
  storage.setItem(key, JSON.stringify(veteran));
  const reopened = createJapan(storage);
  assert.equal(reopened.photoCar(card).generation, 12);
  assert.equal(reopened.photoCar(card).crown, true);
  for (const generation of [-1, 3.5, '4', null]) {
    storage.setItem(key, JSON.stringify({ ...veteran, generation }));
    assert.equal(reopened.photoCar(card), undefined);
  }
  for (const item of [
    'broken',
    JSON.stringify({ ...appearance, id: 'unknown' }),
    JSON.stringify({ ...appearance, project: { model: 99, stage: 1 } }),
  ]) {
    storage.setItem(key, item);
    assert.equal(japan.photoCar(card), undefined);
    assert.ok(japan.available('chubu', 0));
  }
});

test('nine regions each have three localized endings, plus the Tokyo finale', () => {
  const goals = createJapanGoals();
  for (const lang of ['ja', 'en', 'it']) {
    const titles = new Set();
    const translate = (k) => japanGoalCopy[lang][k];
    for (const region of [...chapters, 'tokyo']) {
      const choices = goals.options(region, translate);
      assert.equal(choices.length, region === 'tokyo' ? 1 : 3);
      for (const [id, option] of choices.entries()) {
        assert.ok(!('activity' in option));
        for (const key of ['title', 'scene', 'objective', 'perk'])
          assert.ok(option[key]?.length > 0, key);
        assert.equal(goals.earned(region, id), id === 0);
        assert.equal(option.progress, id ? '0/' + option.target : '');
        titles.add(option.title);
      }
    }
    assert.equal(titles.size, 28);
  }
  assert.ok(!goals.earned('nonsense', 0));
  assert.ok(!goals.earned('tohoku', 3));
  assert.ok(
    !goals.earned('okinawa', 2, ['kanto', 'chubu', 'kansai', 'tohoku']),
  );
  assert.ok(
    goals.earned('okinawa', 2, ['kanto', 'hokkaido', 'shikoku', 'kyushu']),
  );
});

test('a failed goal becomes available on a later road without revisiting the cleared region', () => {
  const { japan, club, storage, enter, finish } = setup();
  const jump = enter('hokkaido', 1, 0);
  assert.ok(jump.club.show && jump.club.pit);
  jump.lane = 1;
  for (let i = 0; i < 500 && !jump.club.show.jumps; i++) step(jump, {}, 1 / 60);
  assert.equal(jump.club.show.jumps, 1);
  finish(jump);
  for (const i of [1, 2, 3]) finish(enter('hokkaido', 1, i));
  assert.equal(japan.available('hokkaido', 0), true);
  assert.equal(japan.available('hokkaido', 1), false);
  assert.equal(japan.options('hokkaido', en)[1].progress, '1/3');
  const retry = enter('hokkaido', 1);
  retry.club.show.jumps = 2;
  finish(retry);
  assert.equal(japan.options('hokkaido', en)[1].progress, '1/3');
  const next = japan.open({ region: 'tohoku', goal: 0 });
  for (let i = 0; i < 2; i++) {
    japan.begin(next, club);
    assert.ok(next.club.show.landings >= 1);
    next.club.show.jumps = 1;
    finish(next);
  }
  assert.equal(createJapan(storage).available('hokkaido', 1), true);
  assert.equal(japan.options('hokkaido', en)[1].progress, '3/3');
  const echo = enter('chugoku', 2);
  assert.ok(echo.club.show && echo.club.series);
  echo.club.show.gold = 3;
  finish(echo);
  assert.ok(echo.japan.controls.earned('chugoku', 2));
});

test('a single Tour checkpoint credits gold hearts, a landing and a duel together', () => {
  const { enter, finish, japan } = setup();
  const run = enter('kanto', 0, 1);
  Object.assign(run.club.show, { jumps: 1, gold: 2 });
  pass(run);
  finish(run);
  assert.equal(japan.options('chugoku', en)[2].progress, '2/3');
  assert.equal(japan.options('hokkaido', en)[1].progress, '1/3');
  assert.equal(japan.options('kansai', en)[1].progress, '1/2');
});

test('actual teammates and relay drivers must pass before checkpoint settlement', () => {
  for (const [region, goal] of [
    ['chubu', 2],
    ['shikoku', 1],
  ]) {
    const { club, japan, enter } = setup();
    const run = enter(region, goal, 3);
    run.build = { ...run.build, engine: ENGINES.twinScroll, draftKit: true };
    for (let i = 0; i < 3200 && run.checkpoint === 3; i++) {
      const d = run.duel;
      let lane =
        d?.phase === 'ready'
          ? d.draftLane + (d.passDirection === 'right' ? 1 : -1)
          : ['chase', 'drafting'].includes(d?.phase)
            ? d.lane
            : Math.round(run.lane);
      // Keep steering through traffic between the winning pass and the exit.
      if (d?.phase === 'won' && !passingLaneClear(run, lane, 1.35))
        lane = [0, -1, 1].find((l) => passingLaneClear(run, l, 1.35)) ?? lane;
      step(run, { steer: (lane - run.lane) * 7 - run.velocity * 0.5 }, 1 / 60);
      run.rivalVictory = null;
    }
    assert.equal(run.checkpoint, 4);
    const goals = run.japan.controls;
    assert.ok(!goals.earned(region, goal));
    club.finish(run, run.checkpointResult);
    japan.settle(run, run.checkpointResult);
    assert.ok(goals.earned(region, goal), region);
    if (region === 'chubu') {
      assert.equal(run.japanLeg.winIds.size, 1);
      assert.equal(japan.options('tohoku', en)[1].progress, '1/2');
      assert.equal(japan.options('chugoku', en)[1].progress, '1/2');
    } else assert.equal(run.japanLeg.winIds.size, 2);
  }
});

test('a manually invited challenger stays in the race on team and regional objectives', () => {
  const { enter, garage } = setup();
  for (const city of Object.values(JAPAN_SCENES).flat().slice(0, 10))
    garage.winRival('roadster', city.name, 'miki');
  garage.preferRival('runa');
  for (const [region, goal] of [
    ['okinawa', 1],
    ['kansai', 2],
    ['tohoku', 1],
  ]) {
    const run = enter(region, goal, 1);
    assert.equal(run.rivals.preferred.id, 'runa');
    assert.notEqual(run.club.team.lead?.id, 'runa');
    assert.equal(run.club.series.rival.id, 'runa');
  }
  garage.preferRival('miki');
  const run = enter('tohoku', 1, 1);
  assert.equal(run.rivals.preferred.id, 'miki');
  assert.equal(run.club.team.lead.id, 'aya');
});

test('team invitations rotate guest leads, crediting each driver once', () => {
  const { enter, finish } = setup();
  for (const [index, id] of [
    [1, 'miki'],
    [2, 'aya'],
  ]) {
    const run = enter('tohoku', 1, index);
    const lead = run.club.team.lead;
    assert.equal(lead.id, id);
    assert.notEqual(run.rivals.preferred.id, id);
    run.duel = { rival: lead, teammate: true, assisted: true };
    run.japan.controls.tick(run, {});
    pass(run);
    finish(run);
    for (const [region, goal] of [
      ['tohoku', 1],
      ['chugoku', 1],
    ]) {
      assert.equal(run.japan.controls.earned(region, goal), index === 2);
    }
  }
});

test('only three different rivals earn the island photograph, and passes on cue earn the Osaka ending', () => {
  const { enter, finish, japan } = setup();
  for (let i = 1; i <= 3; i++) {
    const run = enter('okinawa', 1, i);
    assert.equal(run.rivals.preferred.id, ['miki', 'aya', 'rin'][i - 1]);
    pass(run, run.rivals.preferred.id, i !== 1);
    finish(run);
  }
  assert.ok(japan.available('okinawa', 1));
  const last = enter('kansai', 2, 1);
  assert.equal(last.rivals.preferred.id, 'miki');
  assert.ok(!last.japan.controls.earned('kansai', 2));
  pass(last);
  finish(last);
  assert.ok(last.japan.controls.earned('kansai', 2));
});

test('league position, clean passes and an explicitly risked purse count separately', () => {
  const { enter, finish, club } = setup();
  const first = enter('kanto', 1, 1);
  first.club.passes = 4;
  for (let i = 0; i < 4; i++) first.club.activity.tick(first, { pass: true });
  pass(first, 'miki');
  finish(first);
  const goals = first.japan.controls;
  assert.ok(goals.earned('tohoku', 2));
  assert.ok(!goals.earned('kyushu', 1));
  club.act('series', 'risk');
  const second = enter('kanto', 1, 2);
  assert.equal(second.club.series.risk, true);
  pass(second, 'aya');
  finish(second);
  assert.ok(goals.earned('kyushu', 1));
  assert.ok(!goals.earned('kanto', 1));
  const third = enter('kanto', 1, 3);
  pass(third, 'rin');
  finish(third);
  assert.ok(goals.earned('kanto', 1));
});

test('project endings distinguish a repaired car, an improved bid and a second model', () => {
  const { enter, finish, club } = setup();
  finish(enter('chubu', 1, 0));
  const debut = enter('chubu', 1, 1);
  const goals = debut.japan.controls;
  pass(debut);
  finish(debut);
  assert.ok(goals.earned('kanto', 2));
  assert.ok(!goals.earned('kyushu', 2));
  const keep = enter('chubu', 1, 2);
  pass(keep);
  finish(keep);
  assert.ok(goals.earned('kyushu', 2));
  assert.ok(!goals.earned('chubu', 1));
  club.act('project', 'sell0');
  club.act('project', 'buy1');
  finish(enter('chubu', 1, 3));
  const next = enter('chubu', 1, 4);
  pass(next);
  finish(next);
  assert.ok(goals.earned('chubu', 1));
});

test('crew training, local duel wins and nine regional perks use the relevant activity', () => {
  const { enter, finish } = setup();
  const all = chapters;
  for (let i = 0; i < 2; i++) {
    const pit = enter('hokkaido', 2, i);
    assert.equal(pit.club.pit.paired, i === 1);
    pit.club.pit.done = 3;
    finish(pit);
    assert.equal(pit.japan.controls.earned('hokkaido', 2), i === 1);
    assert.equal(pit.japan.controls.earned('shikoku', 2), i === 1);
    const host = enter('kansai', 1, i + 1);
    pass(host);
    finish(host);
    assert.equal(host.japan.controls.earned('kansai', 1), i === 1);
  }
  assert.equal(enter('kansai', 1, 2, all).club.meet.fee, 0);
  assert.equal(enter('tohoku', 2, 1, all).chain.points, 1);
  const show = enter('hokkaido', 1, 0, all);
  assert.equal(show.club.show.echo, true);
  assert.equal(show.club.show.landings, 1);
  const car = enter('chubu', 1, 1, all);
  Object.assign(car, { health: 60, boost: 40 });
  car.japan.controls.tick(car, { heart: true });
  car.japan.controls.tick(car, { heart: true });
  pass(car);
  assert.equal(car.boost, 65);
  assert.equal(car.health, 65);
  // Tohoku's starting charge stacks with Okinawa's first heart.
  assert.equal(car.chain.points, 2);
  assert.equal(setup().enter('hokkaido', 2, 0, all).club.pit.paired, true);
});

test('a sold restoration and invalid progress cannot unlock postcards', () => {
  const { enter, finish, storage, club } = setup();
  finish(enter('chubu', 1));
  const debut = enter('chubu', 1, 1);
  pass(debut);
  finish(debut);
  const sold = enter('chubu', 1, 2);
  club.act('project', 'sell0');
  pass(sold);
  finish(sold);
  assert.ok(!sold.japan.controls.earned('kyushu', 2));
  const prefix = 'gyaruinthemix.happy.japan.goals.v1.';
  storage.setItem(prefix + 'friends', '["miki","miki","unknown"]');
  storage.setItem(prefix + 'places', '["0","1","2","3","4","5","6x"]');
  storage.setItem(prefix + 'stops', '["NAKANO","SHINJUKU"]');
  storage.setItem(prefix + 'models', '{');
  const restored = createJapanGoals(storage);
  assert.equal(restored.options('okinawa', en)[1].count, 1);
  assert.equal(restored.options('kanto', en)[1].count, 6);
  assert.equal(restored.options('hokkaido', en)[2].count, 0);
  assert.equal(restored.options('chubu', en)[1].count, 0);
});

test('postcards retain the crown of the car at the finish without decorating earlier saves', () => {
  const { enter, finish, storage } = setup();
  const trip = enter('chubu', 0, JAPAN_SCENES.chubu.length - 1);
  trip.build = {
    ...trip.build,
    generation: 3,
    steering: 3,
    acceleration: 3,
    crown: true,
  };
  finish(trip);
  const card = { region: 'chubu', goal: 0 };
  const reopened = createJapan(storage);
  assert.equal(reopened.photoCar(card).crown, true);
  const key = 'gyaruinthemix.happy.japan.v1.photo.chubu.0';
  for (const older of [{ generation: 3 }, { generation: 2, crown: true }]) {
    storage.setItem(
      key,
      JSON.stringify({ id: 'roadster', livery: 'stock', ...older }),
    );
    assert.equal(reopened.photoCar(card).crown, undefined);
  }
});
