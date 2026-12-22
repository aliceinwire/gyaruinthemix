import assert from 'node:assert/strict';
import test from 'node:test';
import { createClub } from '../src/games/happy/club.js';
import { createGarage } from '../src/games/happy/garage.js';
import { createRally } from '../src/games/happy/rally.js';
import { createTour } from '../src/games/happy/tour.js';
import {
  attachRoad,
  connectorCue,
  exitCue,
  updateExit,
  journeyProgress,
  nextRoad,
  nextStop,
  tourDirections,
  regionGuide,
} from '../src/games/happy/drive-network.js';
import { LEGS } from '../src/games/happy/boat.js';
import {
  prefectures,
  localRoutes,
  crossings,
} from '../src/games/happy/road-atlas.js';
import { CONTROL_WINDOWS } from '../src/games/happy/controls.js';
import {
  roadLink,
  roadPosition,
  stageTime,
} from '../src/games/happy/road-links.js';
import { advanceTraffic, trafficAt } from '../src/games/happy/traffic.js';
import { COPY } from '../src/games/happy/i18n.js';
import { NAV } from '../src/games/happy/route.js';
import {
  CITY_JUNCTIONS,
  SCENES,
  cityNamed,
  JAPAN_SCENES,
  sceneForStage,
} from '../src/games/happy/itinerary.js';
import { chapters, createJapan } from '../src/games/happy/japan.js';
import { resultsRows } from '../src/games/happy/results.js';
import {
  advanceDrive,
  cityAt,
  createRun,
  snapshot,
  step,
  validSave,
  visiblePickups,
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
    const destination = nextRoad(run);
    assert.equal(nextStop(run), destination?.name);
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
    if (run.status === 'finished') {
      assert.equal(destination, null);
      return;
    }
    assert.equal(
      cityAt(run),
      crossing ? scene.name : destination.name,
      scene.name,
    );
    assert.equal(run.checkpoint, destination.index);
    assert.equal(run.drive?.path ?? 'main', destination.path);
    assert.equal(
      run.japan?.region ?? null,
      sceneForStage(run.checkpoint, run.routeChoices).district ??
        destination.region,
    );
    assert.equal(crossing, destination.crossing);
    assert.equal(run.score, score);
    assert.equal(run.health, health);
    assert.equal(run.elapsed, elapsed);
    assert.equal(run.driveId, driveId);
    if (!crossing) assert.ok(run.speed > 0);
    assert.ok(!run.exitSign);
    assert.ok(journeyProgress(run) > before);
    const save = snapshot(run);
    assert.ok(validSave(save));
    const resumed = createRun(save);
    attachRoad(resumed, japan);
    assert.equal(cityAt(resumed), cityAt(run));
    assert.equal(resumed.driveId, driveId);
    assert.deepEqual(resumed.drive, run.drive);
    if (run.drive)
      assert.deepEqual(
        run.drive.rows.map((row) => row.name),
        stops,
      );
    if (crossing) {
      assert.deepEqual(resumed.voyage, run.voyage);
      assert.equal(run.control, 'car');
      const modes = [run.control];
      const start = run.progress;
      const preview = trafficAt(start, run.traffic);
      assert.deepEqual(trafficAt(start, resumed.traffic), preview);
      const rows = run.drive.rows.length;
      for (let i = 0; i < 160 && run.voyage; i++) {
        step(run, {}, 0.25);
        if (modes.at(-1) !== run.control) modes.push(run.control);
        assert.equal(run.progress, start);
        assert.equal(run.drive.rows.length, rows);
        assert.equal(run.duel, null);
      }
      assert.equal(run.voyage, null, crossing);
      assert.deepEqual(modes, ['car', 'automatic', 'boat', 'automatic', 'car']);
      assert.equal(cityAt(run), destination.name);
      assert.equal(run.control, 'car');
      assert.equal(run.lane, 0);
      assert.equal(run.speed, 175);
      assert.equal(snapshot(run).voyage, undefined);
      advanceTraffic(run, 0);
      assert.deepEqual(trafficAt(start, run.traffic), preview, crossing);
    } else assert.ok(!run.voyage);
    begin();
  }
  return { run, drive, stops, japan, crossings, rally, club };
}

test('the city guide leads from Nakano through every municipal road and back onto Tour', () => {
  const routes = tourDirections();
  const completed = new Set(),
    boats = new Set();
  const cityNames = prefectures.flatMap((pref) =>
    [...pref.existing, ...pref.cities].map((c) => c.name),
  );
  assert.equal(prefectures.length, 47);
  assert.equal(new Set(cityNames).size, 815);
  const wards = prefectures.find((p) => p.name === 'Tokyo');
  const codes = [...wards.existing, ...wards.cities].map((c) => c.code);
  for (let i = 13101; i <= 13123; i++) assert.ok(codes.includes(i), String(i));
  for (const name of cityNames) assert.ok(routes.has(name), name);
  for (const pref of localRoutes) {
    const { run, drive, stops, crossings: sea, rally } = roadTrip();
    const turns = [...routes.get(pref.cities[0].name)];
    while (turns.length && stops.length < 100) {
      const name = cityAt(run);
      const right =
        turns[0].at === name && turns[0].path === (run.drive?.path ?? 'main');
      const fork = !run.japan && CITY_JUNCTIONS.find((j) => j.city === name);
      if (fork) {
        run.progress = fork.time - 0.01;
        run.lane = right ? 1 : 0;
        step(run, {}, 0.05);
      }
      drive(right && !fork);
      if (right) assert.equal(cityAt(run), turns.shift().to, pref.name);
    }
    assert.equal(turns.length, 0, pref.name);
    for (const { name, code } of pref.cities) {
      assert.equal(cityAt(run), name, pref.name);
      assert.equal(cityNamed(name).code, code);
      assert.equal(run.club.index, run.checkpoint, name);
      assert.equal(run.japanLeg.index, run.checkpoint, name);
      drive();
      assert.equal(run.checkpointResult.name, name);
      completed.add(name);
    }
    assert.equal(cityAt(run), pref.exit[1], pref.name);
    assert.equal(run.drive.path, pref.exit[0]);
    rally.importJourney(run);
    for (const { name } of pref.cities) assert.ok(rally.stamped(name), name);
    for (const type of sea) if (crossings[type]) boats.add(type);
  }
  assert.equal(completed.size, 731);
  assert.deepEqual(boats, new Set(Object.keys(crossings)));
});

test('Nakano follows the lane at the split, never a discarded preview', () => {
  const { run } = roadTrip();
  run.progress = 6;
  run.speed = 340;
  run.lane = 0.9;
  step(run, {}, 0.04);
  assert.equal(run.exitSign.right, 'TOKYO');
  assert.equal(run.exitSign.directions[1], 'CHIBA');
  assert.equal(nextStop(run), 'TOKYO');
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
  assert.deepEqual(stops.slice(0, 5), [
    'NAKANO',
    'TOKYO',
    'CHIBA',
    'MITO',
    'UTSUNOMIYA',
  ]);
  assert.deepEqual(stops.slice(5, 27), [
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
  const osaka = stops.indexOf('OSAKA');
  assert.deepEqual(stops.slice(osaka, osaka + 5), [
    'OSAKA',
    'KOBE',
    'HIMEJI',
    'OKAYAMA',
    'TOTTORI',
  ]);
  assert.deepEqual(crossings, ['north', 'south', 'motobu', 'ishigaki']);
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

test('right exits keep the connecting cities playable and resume on the same road', () => {
  for (const [from, through, end, path] of [
    ['NAKANO', ['TOKYO'], 'CHIBA', 'kanto'],
    ['MISHIMA', ['NUMAZU'], 'SHIZUOKA', 'chubu'],
    ['TOYOHASHI', ['NAGOYA'], 'TSU', 'kansai'],
    ['OSAKA', ['KOBE', 'HIMEJI'], 'OKAYAMA', 'chugoku'],
    ['SHIMONOSEKI', ['KITAKYUSHU'], 'FUKUOKA', 'kyushu'],
  ]) {
    const { run, drive, japan, stops, rally } = roadTrip();
    while (cityAt(run) !== from && stops.length < 40) drive();
    assert.equal(cityAt(run), from);
    const first = stops.length;
    drive(true);
    for (const [i, name] of through.entries()) {
      assert.equal(cityAt(run), name);
      assert.equal(run.drive.completed, first + 1 + i);
      const save = JSON.parse(JSON.stringify(snapshot(run)));
      const restored = createRun(save);
      attachRoad(restored, japan);
      assert.equal(nextStop(restored), through[i + 1] ?? end);
      assert.equal(restored.drive.rows.at(-1).name, i ? through[i - 1] : from);
      assert.equal(
        restored.drive.rows.some((r) => r.name === end),
        false,
      );
      assert.deepEqual(japan.visited(), []);
      drive();
    }
    assert.equal(cityAt(run), end);
    assert.equal(run.drive.path, path);
    assert.deepEqual(stops.slice(first), [from, ...through]);
    rally.importJourney(run);
    for (const name of through) assert.ok(rally.stamped(name), name);
    assert.equal(rally.stamped(end), false);
  }
});

test('the Osaka turn survives the Kobe fork without stamping the other fork', () => {
  const { run, drive, japan, stops, rally } = roadTrip();
  while (cityAt(run) !== 'OSAKA' && stops.length < 40) drive();
  drive(true);
  assert.equal(cityAt(run), 'KOBE');
  const fork = CITY_JUNCTIONS.find((j) => j.city === 'KOBE');
  run.progress = fork.time - 0.01;
  run.lane = 1;
  step(run, {}, 0.05);
  assert.equal(nextStop(run), 'AKASHI');
  drive();
  assert.equal(cityAt(run), 'AKASHI');
  const restored = createRun(snapshot(run));
  attachRoad(restored, japan);
  assert.equal(cityAt(restored), 'AKASHI');
  assert.equal(nextStop(restored), 'OKAYAMA');
  drive();
  assert.equal(run.drive.path, 'chugoku');
  rally.importJourney(run);
  assert.equal(rally.stamped('HIMEJI'), false);
  assert.equal(rally.stamped('AKASHI'), true);
});

test('the port connector never awards a skipped region and the mountain route rejoins at Otsu', () => {
  const { drive, run, japan, crossings, stops } = roadTrip();
  while (run.status === 'running' && stops.length < 60) {
    const name = cityAt(run);
    drive(!run.japan && ['MISHIMA', 'KURUME'].includes(name));
  }
  assert.equal(run.status, 'finished');
  assert.deepEqual(japan.visited(), ['chubu', 'okinawa']);
  assert.deepEqual(crossings, ['motobu', 'ishigaki']);
  const end = stops.indexOf('KANAZAWA');
  assert.deepEqual(stops.slice(end, end + 4), [
    'KANAZAWA',
    'FUKUI',
    'NAGOYA',
    'OTSU',
  ]);
  for (const region of chapters) assert.ok(regionGuide(region).includes('→'));
});

test('the Chiba turn adds six complete city checkpoints before rejoining the Mito road', () => {
  const { run, drive, stops, rally, crossings, japan } = roadTrip();
  drive(true);
  drive();
  assert.equal(cityAt(run), 'CHIBA');
  drive(true);
  const extra = [
    'MISATO',
    'KASHIWA',
    'MORIYA',
    'TSUKUBA',
    'TSUCHIURA',
    'ISHIOKA',
  ];
  for (const city of extra) {
    assert.equal(cityAt(run), city);
    assert.equal(run.club.index, run.checkpoint);
    assert.equal(run.japanLeg.index, run.checkpoint);
    assert.equal(snapshot(run).kantoCity, city);
    drive();
  }
  assert.equal(cityAt(run), 'MITO');
  assert.equal(nextStop(run), 'UTSUNOMIYA');
  assert.deepEqual(stops, ['NAKANO', 'TOKYO', 'CHIBA', ...extra]);
  assert.equal(run.drive.completed, stops.length);
  assert.deepEqual(crossings, []);
  assert.deepEqual(japan.visited(), []);
  rally.importJourney(run);
  assert.deepEqual(new Set(rally.cities), new Set(stops));
});

test('old Kanto roads resume at the same location without granting the new stops', () => {
  const { run, drive, japan, rally } = roadTrip();
  drive(true);
  const tokyo = JAPAN_SCENES.kanto[run.checkpoint];
  run.progress = tokyo.end - 0.48;
  const expected = roadPosition(roadLink(run, tokyo), run.progress);
  const oldTokyo = snapshot(run);
  delete oldTokyo.kantoCity;
  oldTokyo.checkpoint = 5;
  oldTokyo.road.progress = SCENES[5].end - 0.48;
  const resume = createRun(oldTokyo);
  attachRoad(resume, japan);
  assert.equal(cityAt(resume), 'TOKYO');
  assert.equal(nextStop(resume), 'CHIBA');
  assert.ok(resume.resumedRoad);
  const position = roadPosition(roadLink(resume, tokyo), resume.progress);
  assert.ok(Math.abs(position.remaining - expected.remaining) < 0.001);
  drive();
  const chiba = JAPAN_SCENES.kanto[0];
  run.turn = -1;
  run.progress = chiba.end - 0.5;
  const through = snapshot(run);
  delete through.kantoCity;
  through.road.turn = null;
  const original = { start: chiba.end, seconds: 18 };
  through.road.progress = stageTime(chiba.end + 9, original);
  const restored = createRun(through);
  assert.equal(restored.turn, -1);
  assert.equal(nextStop(restored), 'MITO');
  const link = roadLink(restored, chiba);
  assert.ok(
    Math.abs(roadPosition(link, restored.progress).fraction - 0.5) < 1e-8,
  );
  drive();
  const oldMito = snapshot(run);
  oldMito.checkpoint = 1;
  delete oldMito.kantoCity;
  const mito = createRun(oldMito);
  assert.equal(cityAt(mito), 'MITO');
  assert.equal(cityAt(createRun(snapshot(mito))), 'MITO');
  rally.importJourney(mito);
  assert.deepEqual(
    new Set(rally.cities),
    new Set(['NAKANO', 'TOKYO', 'CHIBA']),
  );
});

test('a save from before the Nagareyama exit keeps its road to Kashiwa', () => {
  const { run, drive } = roadTrip();
  drive(true);
  drive();
  drive(true);
  assert.equal(cityAt(run), 'MISATO');
  run.turn = -1;
  run.progress = SCENES[run.checkpoint].end - 0.5;
  const save = snapshot(run);
  save.road.turn = null;
  const restored = createRun(save);
  assert.ok(restored.resumedRoad);
  assert.equal(restored.progress, run.progress);
  assert.equal(nextStop(restored), 'KASHIWA');
  save.road.to = 'NAGAREYAMA';
  assert.ok(!createRun(save).resumedRoad);
});

test('long nationwide drives retain their history and hearts through a mid-road save', () => {
  const { run, drive } = roadTrip();
  drive(true);
  run.drive.rows = prefectures
    .flatMap((p) => p.cities)
    .slice(0, 330)
    .map(({ name }) => ({ name, score: 300, time: 20 }));
  run.drive.completed = run.drive.rows.length;
  run.hearts = 4620;
  run.elapsed = 6600;
  run.progress = SCENES[run.checkpoint].end - 0.5;
  const saved = snapshot(run);
  assert.ok(validSave(saved));
  const restored = createRun(saved);
  assert.ok(restored.resumedRoad);
  assert.deepEqual(restored.drive, run.drive);
  assert.equal(restored.hearts, run.hearts);
});

test('older Chiba saves resume without replaying or stamping Tokyo', () => {
  const { run, drive, japan, rally } = roadTrip();
  drive(true);
  const save = snapshot(run);
  save.drive.path = 'kanto';
  save.checkpoint = 0;
  delete save.kantoCity;
  const resumed = createRun(save);
  attachRoad(resumed, japan);
  assert.equal(cityAt(resumed), 'CHIBA');
  assert.equal(nextStop(resumed), 'MITO');
  rally.importJourney(resumed);
  assert.ok(rally.stamped('NAKANO'));
  assert.equal(rally.stamped('TOKYO'), false);
});

test('regional saves reject invalid roads, checkpoint numbers and corrupt city histories', () => {
  const { run, drive } = roadTrip();
  drive(true);
  assert.equal(validSave({ ...snapshot(run), checkpoint: 4 }), false);
  drive();
  const save = snapshot(run);
  assert.equal(cityAt(createRun(save)), 'CHIBA');
  assert.equal(validSave({ ...save, checkpoint: 10 }), false);
  for (const path of ['constructor', '__proto__', 'saga', 'not-a-road'])
    assert.equal(validSave({ ...save, drive: { ...save.drive, path } }), false);
  save.drive.rows[0].name = 'UNVISITED';
  assert.equal(validSave(save), false);
  assert.equal(cityAt(createRun(save)), 'NAKANO');
});

test('every connected city repairs the car and charges Touring without paying for Aomori twice', () => {
  const { run, drive, stops, japan } = roadTrip();
  const turns = ['NAKANO', 'UTSUNOMIYA', 'AOMORI'];
  let visits = 0;
  while (stops.length < 30 && visits < 2) {
    const name = cityAt(run);
    const right = turns[0] === name;
    if (right) turns.shift();
    if (name === 'AOMORI') {
      run.health = 50;
      run.tank = { tune: 'touring', capacity: 27, charge: 0, used: true };
    }
    // The inbound crossing is part of the split. Isolate the city reward.
    run.score = Math.floor(run.score);
    const sailing = run.score - run.ledger.startScore;
    drive(right);
    if (name === 'AOMORI') {
      visits++;
      assert.equal(run.event, 'checkpoint');
      assert.equal(run.health, 62);
      assert.equal(run.tank.charge, 1);
      assert.equal(run.tank.used, false);
      assert.equal(run.checkpointResult.reserveUsed, true);
      const score = run.checkpointResult.score - sailing;
      assert.ok(visits === 1 ? score >= 2000 : score >= 300 && score < 301);
      assert.equal(japan.visited().filter((id) => id === 'tohoku').length, 1);
    }
  }
  assert.equal(visits, 2);
});

test('checkpoint reload keeps the heart combo and current stock boost, including on detours', () => {
  const { run, drive } = roadTrip();
  for (const region of [false, true]) {
    if (region) drive(true);
    run.hearts = 7;
    run.combo = 5;
    run.boost = 23.5;
    const save = JSON.parse(JSON.stringify(snapshot(run)));
    const restored = createRun(save);
    assert.equal(restored.combo, 5);
    assert.equal(restored.boost, 23.5);
    for (const combo of [undefined, -1, 2.5, 8])
      assert.equal(createRun({ ...save, combo }).combo, 0);
    assert.equal(createRun({ ...save, tank: undefined }).boost, 100);
  }
});

test('the exit stays clear of pickups and the next heart follows the selected road', () => {
  const { run, japan } = roadTrip();
  run.progress = 9.7;
  run.lane = 1;
  run.speed = 340;
  step(run, {}, 0.01);
  const approach = visiblePickups(run);
  assert.ok(approach.length);
  assert.ok(approach.every((h) => Math.abs(h.time - 10) >= 1));
  run.progress = 11.98;
  step(run, {}, 1 / 120);
  const preview = visiblePickups(run);
  assert.ok(preview.length);
  step(run, {}, 0.04);
  advanceDrive(run, japan);
  assert.equal(cityAt(run), 'TOKYO');
  const after = visiblePickups(run);
  for (const [i, heart] of preview.entries()) {
    assert.equal(after[i].id, heart.id);
    assert.equal(after[i].lane, heart.lane);
    assert.ok(Math.abs(after[i].z - heart.z) < 3);
  }
});

test('the same pickup moves away from a live Osaka exit for drawing and collection', () => {
  const { run, japan } = roadTrip();
  const road = JAPAN_SCENES.kansai.at(-1);
  run.drive = { path: 'kansai', completed: 15, rows: [], meter: 200 };
  run.checkpoint = road.index;
  attachRoad(run, japan);
  run.progress = road.end - 4;
  const [heart] = visiblePickups(run);
  assert.ok(heart.time <= road.end - 3);
  run.progress = heart.time - 0.001;
  run.speed = 340;
  run.lane = heart.lane;
  step(run, {}, 1 / 120);
  assert.ok(run.collected.has(heart.id));
});

test('regional signs and city junctions commit at the right lane boundary', () => {
  for (const lane of [0.549, 0.55]) {
    const right = lane === 0.55;
    for (const [path, city, straight, turn] of [
      ['main', 'NAKANO', 'SHINJUKU', 'TOKYO'],
      ['main', 'MISHIMA', 'NUMAZU', 'NUMAZU'],
      ['main', 'TOYOHASHI', 'NAGOYA', 'NAGOYA'],
      ['main', 'OSAKA', 'KOBE', 'KOBE'],
      ['main', 'ONOMICHI', 'HIROSHIMA', 'IMABARI'],
      ['main', 'SHIMONOSEKI', 'KITAKYUSHU', 'KITAKYUSHU'],
      ['main', 'KURUME', 'KUMAMOTO', 'KUMAMOTO'],
      ['kanto', 'CHIBA', 'MITO', 'MISATO'],
      ['kanto', 'UTSUNOMIYA', 'MAEBASHI', 'FUKUSHIMA'],
      ['kansai', 'OSAKA', 'KOBE', 'KOBE'],
      ['tohoku', 'AOMORI', 'MORIOKA', 'HAKODATE'],
      ['chugoku', 'ONOMICHI', 'HIROSHIMA', 'IMABARI'],
      ['fukui', 'NAGOYA', 'OTSU', 'TSU'],
    ]) {
      const run = createRun();
      const region = path === 'fukui' ? 'chubu' : path;
      const scene =
        path === 'main'
          ? cityNamed(city)
          : JAPAN_SCENES[region].find((s) => s.name === city);
      if (path !== 'main') {
        run.drive = { path };
        run.routeChoices.japan = region;
      } else if (city === 'ONOMICHI') run.routeChoices['okayama-cities'] = 1;
      run.checkpoint = scene.index;
      run.progress = scene.end - 2;
      run.lane = lane;
      updateExit(run, scene);
      const expected = right ? turn : straight;
      assert.equal(run.exitSign.committed, true);
      assert.equal(run.exitSign.side, right ? 1 : -1);
      assert.equal(nextStop(run), expected);
      if (straight === turn) {
        const [leftward, rightward] = run.exitSign.directions;
        assert.ok(leftward && rightward && leftward !== rightward);
      }
      for (const copy of Object.values(COPY)) {
        const cue = exitCue(run.exitSign, (key) => copy[key]);
        assert.ok(cue.startsWith(copy.next + ' ' + expected), cue);
        const direction = run.exitSign.directions?.[Number(right)];
        if (direction) assert.ok(cue.includes(direction), cue);
        if (city === 'KURUME')
          assert.ok(cue.includes(right ? 'MOTOBU' : 'NAHA'));
      }
    }
    for (const junction of CITY_JUNCTIONS) {
      const run = createRun();
      run.checkpoint = cityNamed(junction.city).index;
      run.lane = lane;
      run.progress = junction.time;
      NAV.updateRouteChoice(run, junction.time - 0.01);
      assert.equal(nextStop(run), (right ? junction.right : junction.left)[1]);
    }
  }
});

test('the helm moves the ferry while the road, rivals and city objectives wait at the pier', () => {
  const trip = roadTrip();
  const { run, japan } = trip;
  const departures = ['NAKANO', 'UTSUNOMIYA'];
  while (cityAt(run) !== 'AOMORI' && run.status === 'running') {
    const right = departures[0] === cityAt(run);
    if (right) departures.shift();
    trip.drive(right);
  }
  const scene = sceneForStage(run.checkpoint, run.routeChoices);
  assert.equal(scene.name, 'AOMORI');
  run.turn = 1;
  run.lane = 1.25;
  run.speed = 425;
  run.progress = scene.end - 0.01;
  step(run, {}, 0.05);
  const { lane, speed } = run;
  advanceDrive(run, japan);
  assert.equal(run.lane, lane);
  assert.equal(run.speed, speed);
  assert.equal(run.voyage.from, 'AOMORI');
  assert.equal(run.voyage.to, 'HAKODATE');
  assert.equal(run.control, 'car');
  assert.equal(run.voyage.time, CONTROL_WINDOWS[0].turn);
  const approachLane = run.lane;
  const pier = run.progress;
  const { hearts, health } = run;
  for (let i = 0; i < 2; i++) step(run, { steer: -1 }, 0.2);
  assert.ok(run.lane < approachLane);
  for (let i = 0; i < 12; i++) step(run, { brake: true }, 0.25);
  const stopped = run.voyage.time;
  assert.ok(stopped < LEGS[0].board);
  assert.equal(run.speed, 0);
  step(run, { brake: true }, 0.25);
  assert.equal(run.voyage.time, stopped);
  const ramp = createRun(snapshot(run));
  attachRoad(ramp, japan);
  assert.equal(ramp.control, 'car');
  assert.deepEqual(ramp.voyage, run.voyage);
  assert.equal(ramp.lane, run.lane);
  assert.equal(ramp.speed, run.speed);
  assert.equal(visiblePickups(run).length, 0);
  for (let i = 0; i < 300 && run.control !== 'boat'; i++) step(run, {}, 0.05);
  assert.equal(run.control, 'boat');
  assert.equal(run.hearts, hearts);
  const helm = run.voyage.time;
  assert.ok(helm >= LEGS[0].helm && helm < LEGS[0].helm + 0.4);
  const saved = snapshot(run);
  const cruise = createRun(saved);
  attachRoad(cruise, japan);
  cruise.status = 'running';
  for (let i = 0; i < 20; i++) step(run, { brake: true }, 0.25);
  assert.ok(run.voyage.time < helm + 0.5);
  assert.equal(run.speed, 0);
  assert.equal(run.progress, pier);
  assert.ok(visiblePickups(run).every((pick) => pick.mode === 'boat'));
  for (let i = 0; i < 8; i++) {
    step(run, { boost: true, steer: i < 2 ? 1 : 0 }, 0.25);
    step(cruise, {}, 0.25);
    if (i === 1) assert.ok(run.boatYaw > 0);
  }
  assert.ok(run.voyage.time > cruise.voyage.time);
  assert.ok(run.boost < cruise.boost);
  assert.ok(run.hearts > hearts);
  assert.ok(run.lane > 0);
  assert.equal(run.health, health);
  assert.equal(run.duel, null);
  assert.equal(run.japanLeg, null);
  assert.equal(run.progress, pier);
  run.status = 'paused';
  const paused = snapshot(run);
  step(run, { boost: true }, 0.25);
  assert.deepEqual(snapshot(run), paused);
  const resume = createRun(paused);
  attachRoad(resume, japan);
  assert.deepEqual(resume.voyage, run.voyage);
  assert.equal(resume.lane, run.lane);
  assert.equal(resume.speed, run.speed);
  assert.equal(cityAt(resume), 'AOMORI');
  resume.status = 'running';
  const rows = structuredClone(resume.drive.rows);
  const epoch = resume.controlEpoch;
  for (let i = 0; resume.voyage && i < 120; i++)
    step(resume, { steer: -1 }, 0.25);
  assert.equal(resume.control, 'car');
  assert.equal(cityAt(resume), 'HAKODATE');
  assert.ok(resume.controlEpoch >= epoch + 2);
  assert.equal(resume.progress, pier);
  assert.deepEqual(resume.drive.rows, rows);
  assert.equal(resume.lane, 0);
  assert.equal(resume.boatYaw, 0);
  const landing = roadLink(
    resume,
    sceneForStage(resume.checkpoint, resume.routeChoices),
  );
  assert.equal(landing.inbound, 'north');
  assert.equal(landing.destination, 'HAKODATE');
  assert.equal(resume.collected.size, 0);
  assert.equal(snapshot(resume).voyage, undefined);
  for (const voyage of [
    { type: 'ishigaki', time: 650 },
    { type: 'north', time: 900 },
    { type: 'north', time: null },
  ]) {
    assert.ok(!createRun({ ...paused, voyage }).voyage);
  }
});

test('Kurume keeps the selected port through Kumamoto and a checkpoint reload', () => {
  for (const right of [false, true]) {
    const { run, drive, japan, crossings } = roadTrip();
    while (cityAt(run) !== 'KURUME' && run.status === 'running') drive();
    assert.equal(cityAt(run), 'KURUME');
    drive(right);
    const resumed = createRun(snapshot(run));
    attachRoad(resumed, japan);
    assert.equal(cityAt(resumed), 'KUMAMOTO');
    assert.equal(nextStop(resumed), 'KAGOSHIMA');
    assert.equal(resumed.drive?.path ?? 'main', right ? 'kumamoto' : 'main');
    if (right)
      assert.match(
        connectorCue(resumed, (key) => COPY.ja[key]),
        /KAGOSHIMA.*MOTOBU方面/,
      );
    drive();
    assert.equal(cityAt(run), 'KAGOSHIMA');
    drive();
    assert.equal(cityAt(run), right ? 'NAGO' : 'NAHA');
    assert.deepEqual(crossings, right ? ['motobu'] : []);
  }
});
