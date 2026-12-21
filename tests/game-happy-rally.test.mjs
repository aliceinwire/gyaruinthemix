import assert from 'node:assert/strict';
import test from 'node:test';
import { createProject } from '../src/games/happy/club-project.js';
import { createRally, stock, trialFinish } from '../src/games/happy/rally.js';
import {
  createRun,
  createForkTrial,
  visiblePickups,
  PICKUPS,
  snapshot,
  step,
} from '../src/games/happy/simulation.js';
import { SCENES, cityIndexAt } from '../src/games/happy/itinerary.js';
import { resolveTraffic, TRAFFIC } from '../src/games/happy/traffic.js';
import { FORKS } from '../src/games/happy/navigation.js';
import { controlAt, CONTROL_WINDOWS } from '../src/games/happy/controls.js';
import { citySave } from './browser/happy-save.mjs';

const base = { tune: 'base', capacity: 18 };
const touring = { tune: 'touring', capacity: 27 };
const traffic = { tune: 'traffic', capacity: 27 };

function storage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key),
    setItem: (key, value) => data.set(key, value),
  };
}

test('confirmed route stamps migrate from tours and survive duplicate imports across tabs', () => {
  const backing = storage(),
    a = createRally(backing),
    b = createRally(backing);
  const save = citySave(trialFinish, {
    routeChoices: { 'shinjuku-cities': 1 },
  });
  a.importJourney(createRun(save));
  b.importJourney(createRun(save));
  assert.deepEqual(new Set(b.cities), new Set(['NAKANO', 'SHINJUKU', 'CHOFU']));
  a.importJourney(createRun({ ...save, ledger: null }));
  assert.equal(b.stamped('SHIBUYA'), false);
  a.stamp('UNKNOWN');
  assert.equal(a.cities.length, 3);
  const shop = createProject(backing);
  assert.equal(shop.selectReserve('base'), false);
  assert.equal(shop.buyReserve(0), false);
  assert.deepEqual(shop.reserve().spec, stock);
});

const shopKey = 'gyaruinthemix.happy.club.v1.project.shop';
function sellStarter(shop) {
  for (const win of [null, { id: 'miki' }]) {
    const run = { club: {}, elapsed: 0 };
    shop.begin(run);
    shop.finish(run, { win });
  }
  assert.ok(shop.act('sell0'));
}

test('Rika pays for the first reserve, with no free upgrades from stamps, use, or fitting', () => {
  const backing = storage();
  const rally = createRally(backing);
  const shop = createProject(backing);
  sellStarter(shop);
  assert.equal(shop.reserve().credits, 5);
  assert.ok(shop.buyReserve(0));
  assert.deepEqual(shop.reserve().spec, base);
  assert.equal(shop.reserve().credits, 0);
  assert.equal(shop.buyReserve(1), false);
  assert.equal(shop.selectReserve('traffic'), false);
  for (const city of SCENES) rally.stamp(city.name);
  assert.ok(shop.selectReserve('stock'));
  assert.deepEqual(shop.reserve().spec, stock);
  assert.ok(shop.selectReserve('base'));
  assert.deepEqual(createProject(backing).reserve().spec, base);
  assert.equal(shop.act('buy1'), false);
  assert.ok(shop.act('buy0'));
  assert.equal(shop.reserve().capacity, 18);
});

test('the credit balance and tank level commit together, including a retry or a stale quote', () => {
  const backing = storage();
  const a = createProject(backing),
    b = createProject(backing);
  sellStarter(a);
  const initial = { ...JSON.parse(backing.getItem(shopKey)), credits: 200 };
  backing.setItem(shopKey, JSON.stringify(initial));
  const blocked = createProject({
    ...backing,
    setItem() {
      throw new Error('full');
    },
  });
  assert.equal(blocked.buyReserve(0), false);
  assert.deepEqual(blocked.reserve().spec, stock);
  assert.deepEqual(JSON.parse(backing.getItem(shopKey)), initial);
  let credits = initial.credits;
  for (const [level, capacity] of [18, 27, 36, 48, 64, 80, 100].entries()) {
    const quote = a.reserve();
    assert.ok(quote.next.price > 0);
    assert.ok(a.buyReserve(level));
    assert.equal(b.buyReserve(level), false);
    credits -= quote.next.price;
    assert.equal(b.reserve().credits, credits);
    assert.equal(b.reserve().spec.capacity, capacity);
    if (level === 1) {
      assert.ok(b.selectReserve('traffic'));
      assert.deepEqual(b.reserve().spec, traffic);
    }
  }
  assert.equal(a.buyReserve(7), false);
  assert.equal(a.reserve().next, undefined);
  assert.equal(a.reserve().spec.tune, 'traffic');
  assert.ok(a.act('buy2'));
  assert.equal(b.reserve().credits, credits - 10);
  assert.equal(b.reserve().capacity, 100);
  assert.equal(b.selectReserve('invalid'), false);
  const run = createRun(null, b.reserve().spec);
  Object.assign(run, { status: 'running', boost: 0, speed: 340 });
  run.tank.charge = 2;
  step(run, { boost: true }, 1 / 120);
  assert.ok(run.boost > 99 && run.boost <= 100);
  assert.equal(run.tank.charge, 0);
});

test('a pre-shop tank retains its capacity and tune, without reviving free progression', () => {
  const backing = storage();
  const key = 'gyaruinthemix.happy.rally.v1.';
  const shop = createProject(backing);
  backing.setItem(key + 'tune', 'base');
  assert.deepEqual(shop.reserve().spec, base);
  backing.setItem(key + 'base.NAKANO', '1');
  assert.equal(shop.reserve().capacity, 27);
  backing.setItem(key + 'base.SHINJUKU', '1');
  backing.setItem(key + 'base.SHIBUYA', '1');
  assert.equal(shop.reserve().capacity, 36);
  backing.setItem(key + 'rebuild', '1');
  assert.deepEqual(shop.reserve().spec, touring);
  backing.setItem(key + 'tune', 'traffic');
  assert.deepEqual(shop.reserve().spec, traffic);
  backing.setItem(key + 'rebuilt.NAKANO', '1');
  assert.equal(shop.reserve().capacity, 36);
  assert.ok(shop.selectReserve('stock'));
  assert.equal(shop.reserve().capacity, 36);
  assert.ok(shop.selectReserve('traffic'));
  assert.equal(shop.buyReserve(3), false);
  assert.equal(createProject(backing).reserve().capacity, 36);
});

test('road hearts fill the tank even at full boost, and only active road boost spends it', () => {
  const run = createRun(null, base);
  run.status = 'running';
  run.speed = 340;
  for (const heart of PICKUPS.filter((h) => h.mode === 'car').slice(0, 2)) {
    run.lane = heart.lane;
    run.progress = heart.time - 0.001;
    step(run, {}, 1 / 120);
  }
  assert.equal(run.tank.charge, 2);
  run.boost = 0;
  step(run, { boost: true, brake: true }, 1 / 120);
  assert.equal(run.tank.charge, 2);
  run.boost = 0;
  step(run, { boost: true }, 1 / 120);
  assert.equal(run.tank.charge, 0);
  assert.equal(run.tank.used, true);
  assert.ok(run.boost > 17 && run.boost < 18);
  run.progress = SCENES[0].end - 0.001;
  step(run, {}, 1 / 120);
  assert.equal(run.checkpointResult.reserveUsed, true);
  assert.equal(run.tank.used, false);
  run.tank.charge = 1;
  const saved = snapshot(run);
  assert.equal(createRun(saved, base).tank.charge, 1);
  assert.equal(createRun(saved, { tune: 'base', capacity: 27 }).tank.charge, 1);
  assert.equal(createRun(saved, touring).tank.charge, 0);
  assert.equal(createRun(saved, base).boost, run.boost);
  assert.equal(createRun(saved, stock).tank.charge, 0);
  assert.equal(createRun(saved, stock).tuned, true);
  for (const time of [
    CONTROL_WINDOWS[0].turn + 0.1,
    CONTROL_WINDOWS[0].leg.helm + 1,
  ]) {
    run.progress = time;
    run.checkpoint = cityIndexAt(time);
    run.control = controlAt(time).kind;
    run.tank.charge = 2;
    run.boost = 0;
    step(run, { boost: true }, 1 / 120);
    assert.equal(run.tank.charge, 2);
  }
});

test('Traffic charges once per close pass and Touring charges at road-city entries', () => {
  const car = TRAFFIC[0];
  for (const [spec, expected] of [
    [traffic, 1],
    [base, 0],
  ]) {
    const run = createRun(null, spec);
    run.progress = car.passTime;
    run.lane = car.lane + 0.85;
    assert.equal(resolveTraffic(run, run.progress - 0.01), 'near');
    resolveTraffic(run, run.progress - 0.01);
    assert.equal(run.tank.charge, expected);
  }
  const run = createForkTrial(touring);
  assert.equal(run.tank.charge, 1);
  run.status = 'running';
  run.progress = SCENES[run.checkpoint].end - 0.001;
  step(run, {}, 1 / 120);
  assert.equal(run.tank.charge, 2);
});

test('each Shinjuku exit stops its own clock and stores the fastest time per exact setup', async () => {
  const backing = storage(),
    rally = createRally(backing);
  const fork = FORKS.find((f) => f.city === 'SHINJUKU');
  for (const [side, exit] of [
    [-1, 'SHIBUYA'],
    [1, 'CHOFU'],
  ]) {
    const run = createForkTrial();
    assert.equal(run.elapsed, 0);
    run.status = 'running';
    run.progress = fork.time - 0.001;
    run.lane = side;
    step(run, {}, 1 / 120);
    for (const index of [trialFinish - 1, trialFinish]) {
      run.progress = SCENES[index].start - 0.001;
      step(run, {}, 1 / 120);
    }
    assert.equal(run.status, 'trialComplete');
    assert.equal(run.checkpointResult.name, exit);
    const elapsed = run.elapsed;
    step(run, {}, 0.25);
    assert.equal(run.elapsed, elapsed);
    assert.equal(await rally.finishTrial(exit, stock, 32), 32);
    assert.equal(await rally.finishTrial(exit, stock, 33), 32);
  }
  await rally.finishTrial('SHIBUYA', stock, 28);
  await rally.finishTrial('SHIBUYA', base, 31);
  assert.equal(createRally(backing).trialBest('CHOFU', stock), 32);
  assert.equal(rally.trialBest('SHIBUYA', stock), 28);
  assert.equal(rally.trialBest('SHIBUYA', base), 31);
  assert.equal(rally.trialBest('SHIBUYA', { ...base, capacity: 27 }), 0);
});

test('a blocked storage write still preserves this session’s collection', () => {
  const rally = createRally({
    getItem: () => null,
    setItem() {
      throw new Error('full');
    },
  });
  rally.stamp('NAKANO');
  assert.deepEqual(rally.cities, ['NAKANO']);
});

test('Chofu has paired shoulder hearts at the same positions for rendering and collection', () => {
  const run = createForkTrial(base);
  const start = SCENES[trialFinish - 1].start;
  const end = SCENES[trialFinish].start;
  run.routeChoices['shinjuku-cities'] = 1;
  run.progress = start;
  run.checkpoint = trialFinish - 1;
  run.status = 'running';
  const hearts = new Map();
  for (let t = start; t < end; t += 1) {
    run.progress = t;
    for (const h of visiblePickups(run))
      if (h.time >= start && h.time < end) hearts.set(h.id, h);
  }
  assert.deepEqual(
    [...hearts.values()].map((h) => h.lane),
    [1, 1, -1, -1],
  );
  for (const h of hearts.values()) {
    assert.ok(
      TRAFFIC.every(
        (car) => car.lane !== h.lane || Math.abs(car.passTime - h.time) >= 0.65,
      ),
    );
    run.progress = h.time - 0.001;
    run.lane = h.lane;
    step(run, {}, 1 / 120);
    assert.ok(run.collected.has(h.id));
  }
});
