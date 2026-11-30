import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  createRun,
  step,
  PICKUPS,
  snapshot,
  validSave,
  loadSave,
  saveRun,
  END,
} from '../src/games/happy/simulation.js';
import { TRAFFIC } from '../src/games/happy/traffic.js';
import {
  SCENES,
  point,
  distanceAt,
  camera,
  PLAYER_Z,
} from '../src/games/happy/route.js';
import { viewAt, BEACH } from '../src/games/happy/ports.js';
import { fixture } from '../src/games/happy/signage.js';
import { classify } from '../scripts/ci-plan.mjs';
import { createSound, TRACK_ID } from '../src/games/happy/sound.js';

const driving = () => {
  const run = createRun();
  run.status = 'running';
  run.speed = 340;
  return run;
};
test('steering is bounded, boost is finite, and braking reduces actual road travel', () => {
  const boosted = driving(),
    braking = driving();
  for (let n = 0; n < 120; n++) {
    step(boosted, { steer: 0.2, boost: true }, 1 / 60);
    step(braking, { brake: true }, 1 / 60);
  }
  assert.ok(boosted.lane > 0.5 && boosted.lane < 1.32);
  assert.ok(boosted.boost < 100 && boosted.boost >= 0);
  assert.ok(braking.progress < boosted.progress);
  assert.ok(braking.speed < 160);
  const progress = braking.progress;
  braking.status = 'paused';
  step(braking, { steer: -1 }, 0.1);
  assert.equal(braking.progress, progress);
});
test('swept collision resolves once, while a different lane avoids the same car', () => {
  const car = TRAFFIC[0],
    hit = driving(),
    miss = driving();
  for (const run of [hit, miss]) run.progress = car.passTime - 0.02;
  hit.lane = car.lane;
  miss.lane = car.lane === 1 ? -1 : 1;
  step(hit, {}, 0.1);
  step(miss, {}, 0.1);
  assert.equal(hit.health, 82);
  assert.equal(miss.health, 100);
  assert.ok(hit.speed < miss.speed);
  step(hit, {}, 0.2);
  assert.equal(hit.health, 82);
});
test('hearts build score and combo only when the car crosses their lane', () => {
  const heart = PICKUPS[0],
    run = driving();
  run.progress = heart.time - 0.01;
  run.lane = heart.lane;
  run.boost = 30;
  step(run, {}, 0.04);
  assert.equal(run.hearts, 1);
  assert.equal(run.combo, 1);
  assert.ok(run.score >= 125 && run.boost > 38);
  step(run, {}, 0.1);
  assert.equal(run.hearts, 1);
});
test('checkpoint saves survive reload; malformed or blocked storage never breaks play', () => {
  const run = driving();
  run.progress = SCENES[0].end - 0.01;
  run.health = 60;
  step(run, {}, 0.1);
  assert.equal(run.checkpoint, 1);
  assert.equal(run.health, 72);
  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key),
    setItem: (key, value) => store.set(key, value),
  };
  assert.equal(saveRun(storage, run), true);
  const resumed = createRun(loadSave(storage));
  assert.equal(resumed.progress, SCENES[1].start);
  assert.equal(resumed.score, Math.floor(run.score));
  assert.equal(validSave({ ...snapshot(run), checkpoint: 999 }), false);
  assert.equal(validSave({ ...snapshot(run), elapsed: NaN }), false);
  assert.equal(createRun({ elapsed: -2 }).elapsed, 0);
  assert.equal(
    loadSave({
      getItem() {
        throw Error();
      },
    }),
    null,
  );
  assert.equal(saveRun(undefined, run), false);
});
test('34 cities connect to both harbours and the twilight beach without an early finish', () => {
  assert.equal(SCENES.length, 34);
  assert.equal(SCENES[0].name, 'NAKANO');
  assert.equal(SCENES.at(-1).name, 'ISHIGAKI');
  for (const t of [0, 12, 85, 134, 300, 348, 512, 624]) {
    const travel = distanceAt(t),
      m = { travel, ...camera(travel, 0) },
      p = point(PLAYER_Z, m);
    assert.ok([p.center, p.half, p.y].every(Number.isFinite));
    assert.ok(Math.abs(p.y - 268) < 0.01);
  }
  for (const t of [
    630, 639, 648, 662, 671, 678, 687.5, 695, 701, 704, 710.6, 717.9,
  ]) {
    const view = viewAt(t);
    assert.ok(view, String(t));
    assert.ok([view.cam.x, view.cam.z, view.cam.yaw].every(Number.isFinite));
  }
  const run = driving();
  run.progress = 717.9;
  step(run, {}, 0.05);
  assert.equal(run.status, 'running');
  step(run, {}, 0.1);
  assert.equal(run.progress, END);
  assert.equal(run.status, 'finished');
  assert.equal(viewAt(717.9).ending.car.x, BEACH.carX);
});
test('road signs keep fixed feet and comfortable clearances; game builds in both website images', async () => {
  for (const kind of ['gantry', 'route', 'curve', 'signal']) {
    const sign = fixture(distanceAt(82), kind);
    assert.ok(sign.feet.every((p) => Math.abs(p.x) > 130));
    assert.ok(sign.lift <= 205);
    assert.ok(sign.corners.every((p) => Number.isFinite(p.y)));
  }
  const docker = await readFile(
    new URL('../Dockerfile.web', import.meta.url),
    'utf8',
  );
  const nginx = await readFile(
    new URL('../deploy/nginx.conf', import.meta.url),
    'utf8',
  );
  assert.match(docker, /COPY public\/game/);
  assert.match(nginx, /location \^~ \/game\//);
  assert.deepEqual(classify('src/games/happy/simulation.js').build, [
    'web',
    'web-api',
  ]);
  assert.deepEqual(classify('public/game/art/sprites.png').scopes, [
    'site',
    'game',
  ]);
});
test('physics does not depend on 30, 60 or 120 Hz display timing', () => {
  const samples = [30, 60, 120].map((fps) => {
    const run = driving();
    for (let n = 0; n < fps * 2; n++) step(run, { steer: 0.2 }, 1 / fps);
    return run;
  });
  for (const run of samples) {
    assert.ok(Math.abs(run.lane - samples[0].lane) < 0.01);
    assert.ok(Math.abs(run.progress - 2) < 0.01);
  }
});

test('a complete drive reaches every checkpoint and both crossings with finite state', () => {
  const run = driving(),
    checkpoints = new Set();
  let lane = 0;
  for (let i = 0; i < 120000 && run.status === 'running'; i++) {
    const approaching = TRAFFIC.filter(
      (o) => o.passTime > run.progress && o.passTime < run.progress + 1.3,
    );
    const available = [-1, 0, 1].filter(
      (a) => !approaching.some((o) => o.lane === a),
    );
    if (available.length && !available.includes(lane))
      lane = available.sort(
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
    checkpoints.add(run.checkpoint);
    assert.ok(
      [run.speed, run.lane, run.progress, run.health, run.score].every(
        Number.isFinite,
      ),
    );
  }
  assert.equal(run.status, 'finished');
  assert.equal(run.progress, END);
  assert.equal(checkpoints.size, SCENES.length);
});

test('soundtrack selection never substitutes another song or resumes after a late manual pause', async () => {
  let resolveClient,
    calls = 0,
    options;
  const client = {
    state: { playing: false, currentTime: 0 },
    setVolume() {},
    setMuted() {},
    pause() {},
    destroy() {},
    async loadCatalog() {
      return [{ id: TRACK_ID }];
    },
    async selectTrack() {},
    async play() {
      calls++;
      return true;
    },
    seek() {},
  };
  const sound = createSound(
    {},
    () => true,
    () => {},
    {
      loadClient: () =>
        new Promise((resolve) => {
          resolveClient = resolve;
        }),
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            tracks: [
              { id: 'unrelated', title: 'Another song' },
              { id: TRACK_ID, title: 'Happy Retro Bounce Reactor' },
            ],
          }),
        ),
    },
  );
  const pending = sound.play(0);
  sound.pause();
  resolveClient([
    {
      createStreamAudio(value) {
        options = value;
        return client;
      },
    },
    { loadGameAudioConfig: async () => true },
  ]);
  assert.equal(await pending, false);
  assert.equal(calls, 0);
  const catalog = await (
    await options.fetchImpl('/game-audio/v1/catalog')
  ).json();
  assert.deepEqual(
    catalog.tracks.map((t) => t.id),
    [TRACK_ID],
  );
  assert.equal(await sound.play(0), true);
  assert.equal(calls, 1);
  sound.destroy();
  assert.equal(await sound.play(0), false);
});
