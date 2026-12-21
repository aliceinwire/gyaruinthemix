import assert from 'node:assert/strict';
import test from 'node:test';
import { createClub } from '../src/games/happy/club.js';
import { nextStop } from '../src/games/happy/drive-network.js';
import { createGarage } from '../src/games/happy/garage.js';
import { createJapan } from '../src/games/happy/japan.js';
import { createRally } from '../src/games/happy/rally.js';
import { rivalCue } from '../src/games/happy/rival-ui.js';
import { restoreRoadActivity } from '../src/games/happy/road-activity.js';
import { roadLabel, roadSnapshot } from '../src/games/happy/road-save.js';
import { NAV, SCENES } from '../src/games/happy/route.js';
import { createTour } from '../src/games/happy/tour.js';
import {
  advanceDrive,
  cityAt,
  createRun,
  loadSave,
  saveRun,
  snapshot,
  step,
  visiblePickups,
  writeSave,
} from '../src/games/happy/simulation.js';

function rightExit() {
  const run = createRun(null, { tune: 'base', capacity: 18 });
  const checkpoint = snapshot(run);
  Object.assign(run, {
    status: 'running',
    progress: SCENES[0].end - 2.01,
    elapsed: 12,
    speed: 340,
    lane: 1,
  });
  step(run, {}, 0.04);
  assert.equal(run.turn, 1);
  run.lane = 0;
  for (let i = 0; i < 16; i++) step(run, {}, 0.25);
  return { run, checkpoint };
}

test('a final road autosave cannot overwrite a different drive selected before reload', () => {
  const { run, checkpoint } = rightExit();
  const saved = new Map();
  const storage = {
    getItem: (k) => saved.get(k),
    setItem: (k, v) => saved.set(k, v),
  };
  const next = createRun();
  assert.ok(saveRun(storage, next));
  assert.equal(writeSave(storage, roadSnapshot(run, checkpoint)), false);
  assert.equal(loadSave(storage).driveId, next.driveId);
});

test('a road save keeps the selected exit, car, pickups and split until a single arrival', () => {
  const { run, checkpoint } = rightExit();
  run.tank.charge = 2;
  run.tank.used = true;
  Object.assign(run.chain, { points: 3, count: 1, linked: true });
  step(run, { steer: -1, brake: true }, 0.2);
  const memory = new Map();
  const storage = {
    setItem: (k, v) => memory.set(k, v),
    getItem: (k) => memory.get(k),
  };
  assert.ok(writeSave(storage, roadSnapshot(run, checkpoint)));
  const save = loadSave(storage);
  assert.ok(save.road);
  assert.equal(checkpoint.road, undefined);
  const copy = createRun(save, { tune: 'base', capacity: 18 });
  for (const key of [
    'progress',
    'driveId',
    'elapsed',
    'health',
    'score',
    'hearts',
    'combo',
    'lane',
    'velocity',
    'speed',
    'cameraLane',
    'turn',
    'boost',
    'crewSeed',
  ])
    assert.equal(copy[key], run[key], key);
  assert.equal(nextStop(copy), 'TOKYO');
  assert.equal(roadLabel(copy), roadLabel(run));
  assert.deepEqual(copy.tank, run.tank);
  const upgraded = createRun(save, { tune: 'base', capacity: 36 });
  assert.equal(upgraded.tank.capacity, 36);
  assert.equal(upgraded.tank.charge, 2);
  assert.deepEqual(copy.collected, run.collected);
  assert.deepEqual(visiblePickups(copy), visiblePickups(run));
  assert.equal(copy.chain.points, 3);
  assert.equal(copy.chain.movedAt, run.chain.movedAt);
  assert.deepEqual(copy.chain.pending, run.chain.pending);
  assert.equal(copy.chain.checkpoint.points, 0);
  assert.deepEqual(copy.ledger, run.ledger);
  copy.status = 'running';
  assert.ok(saveRun(storage, copy));
  assert.equal(createRun(loadSave(storage)).progress, copy.progress);
  const japan = createJapan(storage);
  for (let i = 0; i < 100 && !copy.checkpointResult; i++) step(copy, {}, 0.1);
  advanceDrive(copy, japan);
  assert.equal(cityAt(copy), 'TOKYO');
  assert.equal(snapshot(copy).road, undefined);
  assert.equal(copy.drive.rows.length, 1);
  assert.equal(copy.drive.rows[0].name, 'NAKANO');
  assert.equal(copy.drive.rows[0].time, copy.elapsed);
  assert.equal(copy.drive.rows[0].score, Math.floor(copy.score));
  assert.equal(copy.checkpointResult.reserveUsed, true);
});

test('a late road autosave preserves a newer checkpoint or a cleared slot', () => {
  const { run, checkpoint } = rightExit();
  const memory = new Map();
  const storage = {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, value),
  };
  assert.ok(writeSave(storage, checkpoint));
  const first = roadSnapshot(run, checkpoint);
  assert.ok(writeSave(storage, first, checkpoint));
  step(run, {}, 0.1);
  const latest = roadSnapshot(run, checkpoint);
  assert.ok(writeSave(storage, latest, first));
  assert.equal(writeSave(storage, first, first), false);
  assert.equal(loadSave(storage).road.progress, run.progress);

  const other = snapshot(createRun());
  assert.ok(writeSave(storage, other));
  assert.equal(writeSave(storage, latest, latest), false);
  assert.equal(loadSave(storage).driveId, other.driveId);
  memory.clear();
  assert.equal(writeSave(storage, latest, latest), false);
  assert.equal(memory.size, 0);
});

test('city forks restore the committed side, never an unconfirmed preview', () => {
  const fork = NAV.FORKS.find((f) => f.city === 'SHINJUKU');
  for (const lane of [-1, 1]) {
    const run = createRun();
    Object.assign(run, {
      checkpoint: 1,
      progress: fork.time - 0.1,
      lane,
      speed: 340,
      status: 'running',
    });
    step(run, {}, 0.03);
    assert.ok(run.routePreview);
    assert.equal(snapshot(run).road, undefined);
    step(run, {}, 0.18);
    run.lane = -lane;
    const copy = createRun(JSON.parse(JSON.stringify(snapshot(run))));
    assert.equal(copy.progress, run.progress);
    assert.equal(copy.routeChoices[fork.id], lane);
    assert.equal(nextStop(copy), lane === 1 ? 'CHOFU' : 'SHIBUYA');
    assert.equal(copy.routePreview, null);
    assert.equal(copy.duel.rival, run.duel.rival);
    assert.equal(copy.duel.position, run.duel.position);
    copy.status = 'running';
    step(run, {}, 0.05);
    step(copy, {}, 0.05);
    assert.equal(copy.duel.position, run.duel.position);
  }
});

test('resuming a Shinjuku duel keeps the draft preview and passing direction', () => {
  const run = createRun();
  const fork = NAV.FORKS.find((f) => f.city === 'SHINJUKU');
  Object.assign(run, {
    checkpoint: 1,
    progress: fork.time - 0.1,
    lane: 1,
    speed: 340,
    status: 'running',
  });
  step(run, {}, 0.2);
  for (const [state, cue] of [
    [{ phase: 'drafting', preview: 'right', charge: 0.8 }, 'hold_right'],
    [
      { phase: 'ready', preview: null, passDirection: 'left', charge: 1 },
      'swipe_left',
    ],
  ]) {
    Object.assign(run.duel, state);
    const copy = createRun(JSON.parse(JSON.stringify(snapshot(run))));
    assert.equal(rivalCue(copy, 'gestures', String), cue);
  }
  const save = snapshot(run);
  save.road.duel.passDirection = 'invalid';
  assert.equal(createRun(save).duel.phase, 'drafting');
});

test('resuming a won duel keeps the leg credit without repeating the pass or fork bonus', () => {
  const items = new Map();
  const storage = {
    getItem: (k) => items.get(k),
    setItem: (k, v) => items.set(k, v),
  };
  const tour = createTour(storage);
  const club = createClub(storage, {
    tour,
    garage: createGarage(storage, createRally(storage), tour),
  });
  const run = createRun();
  const fork = NAV.FORKS.find((f) => f.city === 'SHINJUKU');
  Object.assign(run, {
    checkpoint: 1,
    progress: fork.time - 0.1,
    lane: 1,
    speed: 340,
    status: 'running',
  });
  club.begin(run);
  step(run, {}, 0.2);
  run.duel.position = run.progress - 1;
  run.lane = -1;
  step(run, {}, 0.05);
  assert.equal(run.duel.phase, 'won');
  Object.assign(run.club.show, { gold: 2, jumps: 1 });
  run.club.pit.done = run.elapsed;
  const save = JSON.parse(JSON.stringify(snapshot(run)));
  const copy = createRun(save);
  club.begin(copy);
  restoreRoadActivity(copy, save.road);
  assert.deepEqual(copy.club.win, run.club.win);
  assert.equal(copy.club.show.gold, 2);
  assert.equal(copy.club.show.jumps, 1);
  assert.equal(copy.club.show.hits, 3);
  assert.equal(copy.club.pit.done, run.club.pit.done);
  assert.equal(copy.club.meet.count, 1);
  assert.deepEqual(copy.club.series.beaten, run.club.series.beaten);
  assert.equal(copy.club.series.fork, null);
  assert.equal(copy.duel.phase, 'won');
  copy.status = 'running';
  step(copy, {}, 0.05);
  assert.ok(!copy.rivalVictory);
  assert.equal(copy.chain.points, run.chain.points);
  assert.equal(copy.chain.count, run.chain.count);
});

test('corrupt road data falls back to the unmodified city checkpoint', () => {
  const { run, checkpoint } = rightExit();
  const save = roadSnapshot(run, checkpoint);
  for (const invalid of [
    { progress: -1 },
    { progress: SCENES[0].end },
    { progress: NaN },
    { turn: -1 },
    { from: 'TOKYO' },
    { path: 'okinawa' },
    { to: 'CHIBA' },
    { speed: Infinity },
    { lane: 9 },
    { hearts: -2 },
    { collected: {} },
    { elapsed: -1 },
    { score: null },
  ]) {
    const copy = createRun({ ...save, road: { ...save.road, ...invalid } });
    assert.equal(copy.progress, 0);
    assert.equal(copy.turn, undefined);
    assert.equal(copy.score, checkpoint.score);
    assert.equal(copy.hearts, checkpoint.hearts);
    assert.equal(copy.driveId, run.driveId);
  }
  const withoutTank = createRun(save);
  assert.equal(withoutTank.tank.charge, 0);
  assert.equal(
    writeSave(
      {
        setItem() {
          throw Error('quota');
        },
      },
      save,
    ),
    false,
  );
});

test('trials, rollovers and ferry saves never replace the road checkpoint with an unsafe position', () => {
  const { run, checkpoint } = rightExit();
  for (const flags of [
    { trial: true },
    { crash: { fatal: false } },
    { voyage: { time: 640 } },
    { airborne: true },
    { status: 'finished' },
  ])
    assert.equal(roadSnapshot({ ...run, ...flags }, checkpoint), undefined);
  run.health = 1;
  run.lane = 2;
  step(run, {}, 0.05);
  assert.ok(run.crash.fatal);
  const retry = snapshot({ ...run, health: 100 });
  assert.equal(retry.road, undefined);
  assert.equal(createRun(retry).progress, 0);
  assert.equal(createRun(retry).score, 0);
});
