import assert from 'node:assert/strict';
import test from 'node:test';
import { createClub } from '../src/games/happy/club.js';
import { createGarage } from '../src/games/happy/garage.js';
import { JAPAN_SCENES } from '../src/games/happy/itinerary.js';
import { chapters, createJapan } from '../src/games/happy/japan.js';
import { createRally } from '../src/games/happy/rally.js';
import { resultsRows } from '../src/games/happy/results.js';
import {
  cityAt,
  visiblePickups,
  createRun,
  SAVE_KEY,
  saveRun,
  step,
} from '../src/games/happy/simulation.js';
import { createTour } from '../src/games/happy/tour.js';
import { TRAFFIC } from '../src/games/happy/traffic.js';
import { citySave } from './browser/happy-save.mjs';

function memory() {
  const data = new Map();
  return {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i],
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
  };
}

function drive(db, trip, stopAt) {
  const japan = createJapan(db);
  const tour = createTour(db);
  const garage = createGarage(db, createRally(db), tour);
  const club = createClub(db, { garage, tour });
  const run = japan.open(trip);
  run.status = 'running';
  japan.begin(run, club);
  let lane = 0;
  for (let frame = 0; frame < 28000 && run.status === 'running'; frame++) {
    const before = run.checkpoint;
    const blocked = TRAFFIC.filter(
      (car) =>
        car.passTime > run.progress && car.passTime < run.progress + 1.35,
    );
    if (blocked.some((car) => car.lane === lane)) {
      const free = [-1, 0, 1].filter((l) =>
        blocked.every((car) => car.lane !== l),
      );
      lane =
        free.sort(
          (a, b) => Math.abs(a - run.lane) - Math.abs(b - run.lane),
        )[0] ?? lane;
    }
    step(run, { steer: (lane - run.lane) * 3 - run.velocity * 0.65 }, 1 / 60);
    if (before === run.checkpoint && run.status !== 'finished') continue;
    const result = run.checkpointResult;
    assert.equal(result.name, JAPAN_SCENES[trip.region][before].name);
    club.finish(run, result);
    japan.settle(run, result);
    if (run.status !== 'finished') {
      japan.begin(run, club);
      japan.save(run);
      if (run.checkpoint === stopAt) return run;
    }
  }
  assert.equal(run.status, 'finished', trip.region);
  return run;
}

test('legacy Kanto chapters keep their start, split times and cities after E6 opens', () => {
  const db = memory();
  const prefix = 'gyaruinthemix.happy.japan.v1.';
  db.setItem(prefix + 'garage.kanto', '1');
  db.setItem(
    prefix + 'drive.kanto',
    JSON.stringify({
      region: 'kanto',
      goal: 0,
      objective: 'kanto',
      start: 1,
      save: citySave(3),
    }),
  );
  const japan = createJapan(db);
  const run = japan.open({ region: 'kanto', resume: true });
  assert.equal(cityAt(run), 'MAEBASHI');
  assert.equal(JAPAN_SCENES.kanto[run.japan.start].name, 'MITO');
  assert.deepEqual(
    resultsRows(run).map((row) => [row.name, row.time]),
    [
      ['MITO', 15],
      ['UTSUNOMIYA', 15],
      ['MAEBASHI', null],
      ['SAITAMA', null],
      ['TOKYO', null],
      ['YOKOHAMA', null],
    ],
  );
  assert.equal(run.ledger.cities[run.japan.start].time, 15);
  japan.save(run);
  assert.equal(japan.saved('kanto').save.checkpoint, run.checkpoint);
});

test('nine driven campaigns preserve the classic save, unlock a missed ending and open Tokyo once', () => {
  const db = memory();
  saveRun(db, createRun());
  const original = db.getItem(SAVE_KEY);
  const route = [
    'okinawa',
    'kanto',
    'hokkaido',
    'shikoku',
    'kyushu',
    'tohoku',
    'chubu',
    'chugoku',
    'kansai',
  ];
  assert.deepEqual(new Set(route), new Set(chapters));
  for (const [i, region] of route.entries()) {
    const game = drive(db, { region, goal: region === 'okinawa' ? 2 : 0 });
    const scenes = JAPAN_SCENES[region];
    assert.equal(game.checkpoint, scenes.length - 1);
    assert.equal(cityAt(game), scenes.at(-1).name);
    assert.deepEqual(game.japan.ending, { region, goal: 0 });
    const rows = resultsRows(game);
    assert.deepEqual(
      rows.map((r) => r.name),
      scenes.map((s) => s.name),
    );
    assert.equal(
      rows.reduce((n, r) => n + r.score, 0),
      Math.floor(game.score),
    );
    assert.equal(
      rows.reduce((n, r) => n + Math.round(r.time * 100), 0),
      Math.floor(game.elapsed * 100 + 1e-6),
    );
    const profile = createJapan(db);
    assert.equal(profile.saved(region), undefined);
    assert.equal(profile.latest(), region);
    assert.equal(profile.visited().length, i + 1);
    assert.ok(profile.available(region, 0));
    // A chapter on each of the four main islands earns the earlier island objective.
    assert.equal(profile.available('okinawa', 2), i >= 4);
    assert.equal(profile.available('tokyo', 0), i === 8);
    assert.equal(game.japan.homecoming, i === 8);
    if (i === 4 || i === 8) assert.ok(game.japan.added >= 2);
    else assert.ok(game.japan.added >= 1);
    assert.equal(db.getItem(SAVE_KEY), original);
  }
  const profile = createJapan(db);
  assert.deepEqual(profile.gallery().at(-1), { region: 'tokyo', goal: 0 });
  const start = JAPAN_SCENES.kansai.length - 1;
  const last = drive(db, { region: 'kansai', start });
  assert.equal(last.japan.homecoming, false);
  assert.equal(
    last.japan.added,
    profile
      .gallery()
      .filter(
        (item) =>
          !last.japan.album.some(
            (old) => old.region === item.region && old.goal === item.goal,
          ),
      ).length,
  );
  assert.deepEqual(
    resultsRows(last).map((r) => r.name),
    ['OSAKA'],
  );
  assert.ok(last.japan.best > last.score);
  assert.equal(profile.gallery().filter((e) => e.region === 'tokyo').length, 1);
});

test('regional saves resume independently with the original goal and recorded splits', () => {
  const db = memory();
  const partial = drive(db, { region: 'hokkaido', goal: 2 }, 1);
  const other = drive(db, { region: 'kyushu' }, 1);
  const profile = createJapan(db);
  const next = profile.open({ region: 'hokkaido', resume: true });
  assert.equal(next.japan.goal, 2);
  assert.equal(next.driveId, partial.driveId);
  assert.equal(next.score, Math.floor(partial.score));
  assert.equal(next.checkpoint, 1);
  assert.equal(cityAt(next), JAPAN_SCENES.hokkaido[1].name);
  assert.deepEqual(next.ledger.cities, partial.ledger.cities);
  assert.deepEqual(next.routeChoices, { japan: 'hokkaido' });
  const done = drive(db, { region: 'hokkaido', resume: true });
  assert.deepEqual(done.ledger.cities[0], partial.ledger.cities[0]);
  assert.equal(profile.saved('kyushu').save.driveId, other.driveId);
  assert.equal(profile.saved('hokkaido'), undefined);
  assert.equal(profile.onward('tohoku'), 'chubu');
});

test('invalid saves, unknown regions and unearned hub starts cannot launch a regional drive', () => {
  const db = memory();
  const profile = createJapan(db);
  const region = 'hokkaido';
  assert.equal(profile.open({ region, start: 1 }), undefined);
  assert.equal(profile.open({ region: 'constructor' }), undefined);
  assert.equal(profile.open({ region, goal: 3 }), undefined);
  profile.save(profile.open({ region }));
  const value = profile.saved(region);
  for (const data of [
    '{',
    JSON.stringify({ ...value, region: 'tohoku' }),
    JSON.stringify({ ...value, start: 1 }),
    JSON.stringify({ ...value, goal: -1 }),
    JSON.stringify({
      ...value,
      save: { ...value.save, checkpoint: JAPAN_SCENES[region].length },
    }),
    JSON.stringify({ ...value, save: { ...value.save, health: -1 } }),
  ]) {
    db.setItem('gyaruinthemix.happy.japan.v1.drive.' + region, data);
    assert.equal(profile.saved(region), undefined);
    assert.equal(profile.open({ region, resume: true }), undefined);
    assert.deepEqual(profile.gallery(), []);
  }
});

test('a different region can host an unfinished objective without replacing the local destination', () => {
  const db = memory();
  const japan = createJapan(db);
  const plan = { region: 'shikoku', objective: 'hokkaido', goal: 1 };
  assert.equal(japan.open(plan), undefined);
  drive(db, { region: 'hokkaido' });
  const run = drive(db, plan, 1);
  assert.ok(run.club.show && run.club.meet);
  assert.equal(run.japanLeg.key, 'landings');
  const resumed = drive(db, { region: 'shikoku', resume: true });
  assert.equal(resumed.japan.objective, 'hokkaido');
  assert.equal(resumed.japan.ending.region, 'shikoku');
  assert.equal(cityAt(resumed), 'MATSUYAMA');
});

test('national island races count once and the original transfers give no paint', () => {
  const db = memory();
  const tour = createTour(db);
  for (const city of ['NAHA', 'ISHIGAKI']) {
    assert.equal(tour.win(city, 'miki'), false);
    assert.equal(tour.win(city, 'miki', true, 'okinawa'), true);
    assert.equal(tour.win(city, 'miki', false, 'okinawa'), false);
  }
  assert.equal(createTour(db).state().wins.miki, 2);
});

test('heart lines vary by road, stay clear of traffic and survive resume', () => {
  const j = createJapan();
  const lines = new Set();
  for (const region of chapters) {
    const run = j.open({ region });
    j.save(run);
    function hearts(game) {
      const seen = new Map();
      for (
        game.progress = 0;
        game.progress < game.japan.end;
        game.progress += 3
      ) {
        for (const heart of visiblePickups(game)) {
          assert.ok(heart.time < game.japan.end);
          assert.ok(
            !TRAFFIC.some(
              (car) =>
                car.lane === heart.lane &&
                Math.abs(car.passTime - heart.time) < 0.65,
            ),
          );
          seen.set(heart.id, heart.lane);
        }
      }
      return [...seen.values()].join(',');
    }
    const line = hearts(run);
    assert.equal(hearts(j.open({ region, resume: true })), line);
    lines.add(line);
  }
  assert.equal(lines.size, chapters.length);
});

test('an island crash retries the same goal without awarding an ending or touching another drive', () => {
  const db = memory();
  saveRun(db, createRun());
  const classic = db.getItem(SAVE_KEY);
  const japan = createJapan(db);
  const other = drive(db, { region: 'chubu' }, 1);
  const run = drive(db, { region: 'okinawa', goal: 1 }, 3);
  assert.equal(cityAt(run), 'ISHIGAKI');
  Object.assign(run, { lane: 2.1, speed: 340, health: 10 });
  step(run, { steer: 1 }, 1 / 60);
  assert.ok(run.crash.fatal);
  japan.save({ ...run, health: 100 });
  const recovered = createJapan(db);
  assert.deepEqual(recovered.gallery(), []);
  const retry = recovered.open({ region: 'okinawa', resume: true });
  assert.equal(retry.driveId, run.driveId);
  assert.equal(retry.japan.goal, 1);
  assert.equal(retry.checkpoint, 3);
  assert.equal(retry.score, 0);
  assert.equal(retry.health, 100);
  assert.equal(recovered.saved('chubu').save.driveId, other.driveId);
  const finished = drive(db, { region: 'okinawa', resume: true });
  assert.equal(finished.japan.ending.region, 'okinawa');
  assert.equal(recovered.saved('okinawa'), undefined);
  assert.equal(recovered.gallery().filter((card) => card.goal === 0).length, 1);
  assert.equal(db.getItem(SAVE_KEY), classic);
});

test('when browser storage throws, regional checkpoints, endings and perks work for the current session', () => {
  const blocked = () => {
    throw new Error('Storage unavailable');
  };
  const db = { getItem: blocked, setItem: blocked };
  const japan = createJapan(db);
  const tour = createTour(db);
  const club = createClub(db, {
    garage: createGarage(db, createRally(db), tour),
    tour,
  });
  const first = japan.open({ region: 'shikoku', goal: 1 });
  first.checkpoint = JAPAN_SCENES.shikoku.length - 1;
  japan.save(first);
  const run = japan.open({ region: 'shikoku', resume: true });
  assert.equal(run.japan.goal, 1);
  assert.equal(cityAt(run), 'MATSUYAMA');
  japan.begin(run, club);
  Object.assign(run, {
    status: 'running',
    progress: run.japan.end - 0.001,
    speed: 340,
  });
  step(run, {}, 1 / 60);
  club.finish(run, run.checkpointResult);
  japan.settle(run, run.checkpointResult);
  assert.equal(japan.saved('shikoku'), undefined);
  assert.deepEqual(japan.gallery(), [{ region: 'shikoku', goal: 0 }]);
  const next = japan.open({ region: 'hokkaido', goal: 2 });
  japan.begin(next, club);
  assert.equal(next.club.pit.paired, true);
});
