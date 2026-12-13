import assert from 'node:assert/strict';
import test from 'node:test';
import { createClub } from '../src/games/happy/club.js';
import { createGarage } from '../src/games/happy/garage.js';
import { createRally } from '../src/games/happy/rally.js';
import { createTour } from '../src/games/happy/tour.js';
import {
  attachRoad,
  journeyProgress,
  nextStop,
  regionGuide,
} from '../src/games/happy/drive-network.js';
import { JAPAN_SCENES, sceneForStage } from '../src/games/happy/itinerary.js';
import { chapters, createJapan } from '../src/games/happy/japan.js';
import { resultsRows } from '../src/games/happy/results.js';
import {
  advanceDrive,
  cityAt,
  createRun,
  snapshot,
  step,
  validSave,
} from '../src/games/happy/simulation.js';

function roadTrip() {
  const items = new Map();
  const storage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    key: (i) => [...items.keys()][i],
    get length() {
      return items.size;
    },
  };
  const japan = createJapan(storage);
  const tour = createTour(storage);
  const rally = createRally(storage);
  const club = createClub(storage, {
    garage: createGarage(storage, rally, tour),
    tour,
  });
  let run = createRun();
  const stops = [],
    crossings = [];
  function begin() {
    run.status = 'running';
    if (run.japan) japan.begin(run, club);
    else club.begin(run);
  }
  begin();
  function drive(right = false) {
    assert.equal(run.status, 'running');
    const before = journeyProgress(run);
    const scene = sceneForStage(run.checkpoint, run.routeChoices);
    stops.push(scene.name);
    const gate = scene.end - 2;
    run.speed = 340;
    run.invulnerable = 10;
    run.progress = gate - 0.01;
    run.lane = right ? 1 : 0;
    step(run, {}, 0.05);
    if (right) assert.equal(run.exitSign?.side, 1, scene.name);
    const destination = nextStop(run);
    // Crossing a gate locks its exit before the player changes lanes again.
    run.lane = right ? 0 : 1;
    run.progress = scene.end - 0.01;
    step(run, {}, 0.06);
    const result = run.checkpointResult;
    assert.equal(result.name, scene.name);
    club.finish(run, result);
    if (run.japan) japan.settle(run, result);
    const { score, health, elapsed, driveId } = run;
    const crossing = advanceDrive(run, japan);
    if (crossing) crossings.push(crossing);
    if (run.status === 'finished') return;
    assert.equal(cityAt(run), destination, scene.name);
    assert.equal(run.score, score);
    assert.equal(run.health, health);
    assert.equal(run.elapsed, elapsed);
    assert.equal(run.driveId, driveId);
    assert.ok(run.speed > 0);
    assert.ok(!run.exitSign);
    assert.ok(journeyProgress(run) > before);
    const save = snapshot(run);
    assert.ok(validSave(save));
    const resumed = createRun(save);
    attachRoad(resumed, japan);
    assert.equal(cityAt(resumed), destination);
    assert.equal(resumed.driveId, driveId);
    assert.deepEqual(resumed.drive, run.drive);
    if (run.drive)
      assert.deepEqual(
        run.drive.rows.map((row) => row.name),
        stops,
      );
    begin();
  }
  return { run, drive, stops, japan, crossings, rally, club };
}

test('Nakano follows the lane at the split, never a discarded preview', () => {
  const { run } = roadTrip();
  run.progress = 6;
  run.speed = 340;
  run.lane = 0.9;
  step(run, {}, 0.04);
  assert.equal(run.exitSign.right, 'CHIBA');
  assert.equal(nextStop(run), 'CHIBA');
  run.lane = 0;
  run.progress = 9.99;
  step(run, {}, 0.04);
  assert.equal(run.exitSign.committed, true);
  assert.equal(nextStop(run), 'SHINJUKU');
  run.lane = 1;
  run.progress = 11.99;
  step(run, {}, 0.04);
  advanceDrive(run);
  assert.equal(cityAt(run), 'SHINJUKU');
  assert.ok(!run.drive);
  assert.ok(!run.routeChoices.japan);
});

test('drive to Wakkanai and back, then cross Shikoku and Kyushu without a second launch', () => {
  const { run, drive, stops, japan, crossings, rally } = roadTrip();
  const turns = [
    'NAKANO',
    'UTSUNOMIYA',
    'AOMORI',
    'MISHIMA',
    'NAGOYA',
    'OSAKA',
    'ONOMICHI',
    'SHIMONOSEKI',
  ];
  while (run.status === 'running' && stops.length < 96) {
    const name = cityAt(run);
    const right = turns[0] === name && run.drive?.path !== 'chubu';
    if (right) turns.shift();
    drive(right);
  }
  assert.deepEqual(turns, []);
  assert.equal(run.status, 'finished');
  assert.deepEqual(stops.slice(0, 4), [
    'NAKANO',
    'CHIBA',
    'MITO',
    'UTSUNOMIYA',
  ]);
  assert.deepEqual(stops.slice(4, 26), [
    ...JAPAN_SCENES.tohoku.map((s) => s.name),
    ...JAPAN_SCENES.hokkaido.map((s) => s.name),
    'ASAHIKAWA',
    'SAPPORO',
    'HAKODATE',
    'AOMORI',
    'MORIOKA',
    'AKITA',
    'YAMAGATA',
    'SENDAI',
    'FUKUSHIMA',
    'MAEBASHI',
    'SAITAMA',
    'TOKYO',
  ]);
  assert.deepEqual(crossings, [
    'north',
    'south',
    'hiroshima',
    'motobu',
    'flight',
  ]);
  assert.deepEqual(stops.slice(-8), [
    'NAGASAKI',
    'SAGA',
    'KUMAMOTO',
    'KAGOSHIMA',
    'NAGO',
    'OKINAWA',
    'NAHA',
    'ISHIGAKI',
  ]);
  assert.deepEqual(japan.visited(), chapters);
  const rows = resultsRows(run);
  assert.deepEqual(
    rows.map((r) => r.name),
    stops,
  );
  assert.equal(
    rows.reduce((n, r) => n + r.score, 0),
    Math.floor(run.score),
  );
  assert.ok(
    Math.abs(rows.reduce((n, r) => n + r.time, 0) - run.elapsed) < 0.011,
  );
  rally.importJourney(run);
  assert.equal(rally.stamped('CHIBA'), true);
  assert.equal(rally.stamped('SHINJUKU'), false);
});

test('the port connector never awards a skipped region and the mountain route rejoins at Otsu', () => {
  const { drive, run, japan, crossings, stops } = roadTrip();
  while (run.status === 'running' && stops.length < 60) {
    const name = cityAt(run);
    drive(!run.japan && ['MISHIMA', 'KURUME'].includes(name));
  }
  assert.equal(run.status, 'finished');
  assert.deepEqual(japan.visited(), ['chubu', 'okinawa']);
  assert.deepEqual(crossings, ['motobu', 'flight']);
  const end = stops.indexOf('KANAZAWA');
  assert.deepEqual(stops.slice(end, end + 4), [
    'KANAZAWA',
    'FUKUI',
    'NAGOYA',
    'OTSU',
  ]);
  for (const region of chapters) assert.ok(regionGuide(region).includes('→'));
});

test('regional saves reject invalid roads, checkpoint numbers and corrupt city histories', () => {
  const { run, drive } = roadTrip();
  drive(true);
  const save = snapshot(run);
  assert.equal(validSave({ ...save, checkpoint: 10 }), false);
  for (const path of ['constructor', '__proto__', 'saga', 'not-a-road'])
    assert.equal(validSave({ ...save, drive: { ...save.drive, path } }), false);
  save.drive.rows[0].name = 'UNVISITED';
  assert.equal(validSave(save), false);
  assert.equal(cityAt(createRun(save)), 'NAKANO');
});
