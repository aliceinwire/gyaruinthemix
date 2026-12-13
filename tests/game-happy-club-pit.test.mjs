import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPit,
  drawMechanics,
  drawPit,
  pitCopy,
} from '../src/games/happy/club-pit.js';
import { SCENES, NAV } from '../src/games/happy/route.js';
import { cityNamed } from '../src/games/happy/itinerary.js';
import { tourRivals } from '../src/games/happy/rivals.js';
import { createRun, step } from '../src/games/happy/simulation.js';
import { TRAFFIC } from '../src/games/happy/traffic.js';

const t = (key) => pitCopy.en[key];
const frame = { input: { brake: true }, dt: 1 / 120 };
function enter(pit, city) {
  const run = createRun();
  Object.assign(run, {
    club: {},
    checkpoint: cityNamed(city).index,
    boost: 20,
    health: 40,
    elapsed: 4,
    speed: 340,
  });
  pit.begin(run);
  const bay = run.club.state;
  run.progress = bay.time;
  run.lane = bay.lane;
  return run;
}
function service(pit, run) {
  pit.beforeTraffic(run, frame);
  pit.tick(run);
  const bay = run.club.state;
  assert.equal(bay.started, run.elapsed);
  run.elapsed += 2;
  pit.beforeTraffic(run, frame);
  pit.finish(run, { name: bay.city });
  assert.equal(bay.done, run.elapsed);
}

test('each mainland pit follows its junction and skips occupied lanes', () => {
  const pit = createPit();
  for (const road of SCENES.slice(0, cityNamed('KAGOSHIMA').index + 1)) {
    const run = enter(pit, road.name);
    const fork = NAV.FORKS.find((f) => f.city === road.name);
    const { time, lane } = run.club.state;
    assert.ok(time - 3.3 > (fork?.time ?? road.start) && time < road.end - 1);
    assert.ok(
      !TRAFFIC.some(
        (o) => o.lane === lane && Math.abs(o.passTime - time) < 1.8,
      ),
    );
    assert.match(pit.cue(run, t), /Brake/);
  }
  const run = enter(pit, 'NAKANO');
  run.progress -= 1;
  assert.equal(pit.cue(run, t), t('pitApproachRight'));
  pit.beforeTraffic(run, frame);
  assert.equal(run.club.state.started, undefined);
  run.progress += 1;
  const car = TRAFFIC.find((o) => o.passTime > run.progress);
  run.traffic.set(car.id, {
    lateral: run.lane - car.lane,
    depth: -(car.passTime - run.progress) * car.relative,
  });
  assert.equal(pit.cue(run, t), '');
  pit.beforeTraffic(run, frame);
  assert.equal(run.club.state.started, undefined);
});

test('braking in the bay shows wheel then body work and pays once per stop', () => {
  const pit = createPit();
  const run = enter(pit, 'NAKANO');
  const colors = [];
  const ctx = {
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {
      colors.push(this.fillStyle);
    },
  };
  drawPit(ctx, run, () => ({ half: 110, center: 150, y: 200, scale: 0.5 }));
  assert.ok(colors.includes('#67ffe5'));
  pit.beforeTraffic(run, { ...frame, input: {} });
  const bay = run.club.state;
  run.lane = 0;
  pit.beforeTraffic(run, frame);
  assert.equal(bay.started, undefined);
  run.lane = bay.lane;
  pit.beforeTraffic(run, frame);
  assert.equal(pit.cue(run, t), t('pitWheel'));
  drawMechanics(ctx, run, 160, 268);
  assert.ok(colors.includes('#6af7ea') && !colors.includes('#ff85b9'));
  run.elapsed += 1;
  pit.beforeTraffic(run, frame);
  assert.equal(pit.cue(run, t), t('pitBody'));
  drawMechanics(ctx, run, 160, 268);
  assert.ok(colors.includes('#ff85b9'));
  run.elapsed += 0.81;
  pit.beforeTraffic(run, frame);
  pit.beforeTraffic(run, frame);
  assert.equal(run.health, 70);
  assert.equal(run.boost, 55);
  assert.equal(run.speed, 310);
});

test('new city stops shorten the wait and earn a permanent pair after promotion', () => {
  const map = new Map();
  const storage = {
    getItem: (k) => map.get(k),
    setItem: (k, v) => map.set(k, v),
  };
  const pit = createPit(storage);
  service(pit, enter(pit, 'NAKANO'));
  service(pit, enter(pit, 'NAKANO'));
  assert.equal(pit.act('chief'), false);
  const run = enter(pit, 'SHINJUKU');
  pit.beforeTraffic(run, frame);
  pit.tick(run);
  assert.equal(pit.cue(run, t), t('pitPair'));
  run.elapsed += 0.91;
  pit.beforeTraffic(run, frame);
  assert.equal(run.health, 70);
  pit.finish(run, { name: 'SHINJUKU' });
  const pro = enter(pit, 'SHIBUYA');
  service(pit, pro);
  assert.equal(pro.health, 88);
  assert.equal(pit.act('chief'), true);
  assert.equal(pit.act('chief'), false);
  const renewed = enter(createPit(storage), 'KAWASAKI');
  assert.ok(renewed.club.state.paired);
  assert.ok(!renewed.club.state.pro);
});

test('publishing saves the early call while Chana learns a second subject in new cities', () => {
  const pit = createPit();
  const observe = (name) => {
    const run = enter(pit, name);
    run.duel = { notes: 0 };
    pit.tick(run);
    pit.finish(run, { name });
    return run.club.state.lead;
  };
  const original = observe('NAKANO');
  const learned = observe('SHINJUKU');
  assert.ok(learned > original);
  assert.equal(pit.act('pitGap'), true);
  assert.equal(enter(pit, 'SHIBUYA').club.state.lead, original);
  assert.equal(pit.act('publish'), false);
  pit.act('pitBay');
  assert.equal(pit.act('publish'), true);
  assert.ok(observe('SHIBUYA') > learned);
  observe('KAWASAKI');
  assert.equal(pit.act('publish'), true);
  const run = enter(pit, 'YOKOHAMA');
  run.duel = { notes: 0 };
  pit.beforeRival(run);
  assert.equal(run.duel.notes, 2);
  run.duel.notes = 3;
  pit.beforeRival(run);
  assert.equal(run.duel.notes, 3);
  assert.ok(pit.menu(t).actions.every((a) => a.disabled));
});

test('Aya keeps moving during a stop, so paired work gives a shorter chase', () => {
  const pit = createPit();
  function gapAtExit() {
    const run = enter(pit, 'FUJISAWA');
    Object.assign(run.club, {
      id: 'pit',
      index: run.checkpoint,
      activity: pit,
      passes: 0,
    });
    run.progress -= 2.5;
    run.rivals = tourRivals(2, 'aya');
    run.status = 'running';
    const bay = run.club.state;
    for (let i = 0; i < 300 && !bay.done; i++) {
      step(
        run,
        { brake: run.progress >= bay.time - 0.5 && !bay.started },
        1 / 60,
      );
    }
    assert.ok(bay.done);
    assert.equal(run.health, 70);
    return run.duel.position - run.progress;
  }
  const solo = gapAtExit();
  service(pit, enter(pit, 'NAKANO'));
  const paired = gapAtExit();
  assert.ok(paired > 0 && paired < solo - 0.6);
});
