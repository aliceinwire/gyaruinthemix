import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS, createGarage, starterBuild } from '../src/games/happy/garage.js';
import {
  ENGINES,
  MAX_ENGINE_LEVEL,
  slingshotSpeed,
} from '../src/games/happy/engines.js';
import {
  CATALOG,
  SLOTS,
  MAX_ROAD_SPEED,
  equipment,
  fits,
} from '../src/games/happy/parts.js';
import { changePart, offer, readShop } from '../src/games/happy/workshop.js';
import { shopCopy } from '../src/games/happy/workshop-copy.js';
import { createRally, stock } from '../src/games/happy/rally.js';
import { createRun, step } from '../src/games/happy/simulation.js';

const initial = (car = 'roadster', earned = 100) => readShop(null, earned, car);
function fit(shop, slot, id) {
  const result = changePart(shop, slot, id, shop);
  assert.ok(result, slot + ' ' + id);
  return readShop(JSON.stringify(result), shop.spent + shop.points, shop.car);
}

test('every car offers at least three distinct engines beyond its stock motor', () => {
  for (const car of CARS) {
    const choices = Object.keys(ENGINES).filter(
      (id) => offer(initial(car), 'engine', id)?.action === 'buyPart',
    );
    assert.ok(choices.length >= 3, car);
    const ratings = choices.map((id) => {
      const { cruise, boost, gains } = ENGINES[id];
      return [cruise, boost, ...gains].join('/');
    });
    assert.equal(new Set(ratings).size, choices.length);
  }
  const comet = initial('comet', 120);
  const turbo = equipment(fit(comet, 'engine', 'i6')).engine;
  const v6 = equipment(fit(comet, 'engine', 'v6')).engine;
  assert.ok(turbo.cruise < v6.cruise && turbo.boost > v6.boost);
});

test('each chassis restricts every slot and denies incompatible purchases and saves', () => {
  for (const car of CARS) {
    const base = initial(car, 380);
    for (const slot of SLOTS) {
      const ids = Object.keys(CATALOG[slot]);
      const compatible = ids.filter((id) => fits(car, slot, id));
      assert.ok(compatible.length >= 3 && compatible.length < ids.length);
      for (const id of ids) {
        if (compatible.includes(id)) {
          if (id !== 'stock')
            assert.equal(fit(base, slot, id).fitted[slot], id);
          continue;
        }
        assert.equal(offer(base, slot, id), null);
        assert.equal(changePart(base, slot, id, base, true), null);
        const invalid = {
          ...base,
          spent: base.points,
          owned: [slot + '.' + id],
          fitted: { ...base.fitted, [slot]: id },
        };
        assert.deepEqual(
          readShop(JSON.stringify(invalid), base.points, car),
          base,
        );
      }
    }
    assert.equal(fits(car, 'engine', 'v8'), car === 'comet');
    assert.equal(fits(car, 'engine', 'i6'), car === 'comet');
    assert.equal(fits(car, 'engine', 'super'), car === 'roadster');
    assert.equal(fits(car, 'engine', 'rs'), car === 'sprint');
  }
  for (const [slot, id] of [
    ['front', 'v8'],
    ['engine', 'constructor'],
    ['__proto__', 'sport'],
    ['gearbox', ['stock']],
  ]) {
    assert.equal(changePart(initial(), slot, id, initial()), null);
  }
  assert.equal(changePart(initial(), 'rear', 'sport', initial('comet')), null);
});

test('engine-only saves migrate to one tuned engine and release incompatible purchases', () => {
  const previous = JSON.stringify({
    fitted: 'turbo',
    levels: { stock: 0, gt: 1, turbo: 2, v6: 3 },
  });
  const roadster = readShop(previous, 100, 'roadster');
  assert.deepEqual(roadster.owned, ['engine.gt', 'engine.turbo']);
  assert.equal(roadster.level, 20);
  assert.equal(roadster.points, 88);
  const comet = readShop(previous, 100, 'comet');
  assert.deepEqual(comet.owned, ['engine.v6']);
  assert.equal(comet.fitted.engine, 'stock');
  assert.equal(comet.level, 0);
  assert.equal(fit(comet, 'engine', 'v6').level, 0);
});

test('existing Comet purchases keep their cost and tuned speed through upgrades, reloads and swaps', () => {
  const old = {
    fitted: {
      ...initial('comet').fitted,
      engine: 'superEight',
      gearbox: 'topSpeed',
    },
    owned: ['engine.superEight', 'gearbox.topSpeed'],
    revision: 11,
    level: 9,
    spent: 38 + 26 + 18,
  };
  const load = (saved, earned = 86) =>
    readShop(JSON.stringify(saved), earned, 'comet');
  const shop = load(old);
  assert.equal(shop.level, 90);
  assert.equal(shop.points, 4);
  assert.equal(equipment(shop).engine.cruise, 827);
  assert.equal(equipment(shop).engine.boost, 966);
  const tuned = fit(shop, 'engine', 'superEight');
  assert.equal(tuned.level, 91);
  assert.equal(tuned.points, 0);
  assert.equal(equipment(tuned).engine.cruise, 828.3);
  assert.equal(equipment(tuned).engine.boost, 967.4);
  assert.deepEqual(load(tuned), tuned);
  assert.deepEqual(load({ ...tuned, spent: 85 }), initial('comet', 86));
  const reset = load(changePart(tuned, 'engine', 'stock', tuned, true), 206);
  assert.equal(reset.legacyLevel, 0);
  assert.equal(reset.points, 120);
  assert.equal(offer(reset, 'engine', 'superEight').cost, 0);
  assert.equal(
    changePart({ ...reset, points: 119 }, 'engine', 'v6', reset),
    null,
  );
  const newEngine = fit(reset, 'engine', 'v6');
  assert.equal(newEngine.points, 0);
  assert.equal(newEngine.level, 0);
  assert.equal(newEngine.spent, 206);
  assert.deepEqual(
    load({ ...newEngine, spent: 38 + 26 + 119 }, 206),
    initial('comet', 206),
  );
  assert.deepEqual(
    load({ ...newEngine, legacyLevel: 1, level: 10, spent: 207 }, 207),
    initial('comet', 207),
  );
  assert.equal(fit(newEngine, 'engine', 'superEight').level, 0);
});

test('invalid ownership, balances and levels cannot equip parts', () => {
  const good = fit(initial(), 'front', 'sport');
  for (const changes of [
    { spent: 0 },
    { spent: 101 },
    { spent: 2.5 },
    { revision: -1 },
    { owned: [] },
    { level: 1 },
    { level: -1 },
    { level: 101, spent: 100 },
    { legacyCount: -1 },
    { legacyCount: 2 },
    { legacyLevel: 1 },
    { owned: ['front.sport', 'front.sport'], spent: 4 },
    { owned: ['front.sport.bad'] },
    { fitted: { ...good.fitted, rear: 'sport' } },
    { fitted: { ...good.fitted, extra: 'sport' } },
  ])
    assert.deepEqual(
      readShop(JSON.stringify({ ...good, ...changes }), 100, 'roadster'),
      initial(),
    );
});

test('axle pairs, gearbox and suspension stack independently and keep engine tuning across car changes', async () => {
  const data = new Map();
  const db = {
    get length() {
      return data.size;
    },
    key: (i) => Array.from(data.keys())[i],
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
  };
  const rally = createRally(db);
  rally.stamp('SHIBUYA');
  rally.stamp('CHOFU');
  const garage = createGarage(db, rally);
  const state = () => garage.state('roadster');
  for (let i = 0; i < 37; i++) garage.clear(state().build, 'tour', i);
  const install = (slot, id) =>
    assert.ok(garage.fitPart('roadster', slot, id, state().shop));
  install('engine', 'turbo');
  install('engine', 'turbo');
  install('front', 'semiSlick');
  install('rear', 'endurance');
  install('gearbox', 'closeRatio');
  install('suspension', 'sportDampers');
  const { build, shop } = state();
  assert.equal(shop.points, 2);
  assert.deepEqual(build.engine, {
    id: 'turbo',
    level: 1,
    cruise: 353.3,
    boost: 455.4,
  });
  assert.deepEqual(build.parts, {
    steering: 26,
    braking: 28,
    acceleration: 13,
    shoulder: 15,
    speed: 5,
    key: 'semiSlick.endurance.closeRatio.sportDampers',
  });
  await rally.finishTrial('CHOFU', stock, 26, null, build);
  assert.equal(garage.fitPart('roadster', 'rear', 'semiSlick', shop), false);
  assert.equal(garage.fitPart('roadster', 'front', 'semiSlick', shop), false);
  install('front', 'stock');
  assert.equal(rally.trialBest('CHOFU', stock, state().build), 0);
  install('front', 'semiSlick');
  assert.equal(rally.trialBest('CHOFU', stock, state().build), 26);
  assert.equal(state().shop.points, 2);
  garage.select('sprint');
  assert.equal(garage.state().build.parts, undefined);
  assert.equal(garage.state().shop.points, 0);
  garage.select('roadster');
  assert.deepEqual(createGarage(db, rally).state().build, build);
  assert.ok(garage.rebuild('roadster', 0, 'slalom'));
  assert.deepEqual(state().build.parts, build.parts);
  assert.deepEqual(state().build.engine, build.engine);
});

function drive(shop, input = {}, speed = 180, lane = 0) {
  const run = createRun(null, stock, {
    ...starterBuild,
    id: shop.car,
    ...equipment(shop),
  });
  Object.assign(run, { status: 'running', speed, lane });
  step(run, input, 0.1);
  return run;
}

test('tires and suspension change steering, braking, traction and shoulder loss in motion', () => {
  const base = initial();
  const front = fit(base, 'front', 'sport');
  const rear = fit(base, 'rear', 'sport');
  const both = fit(front, 'rear', 'sport');
  const suspension = fit(both, 'suspension', 'coilovers');
  const turn = (shop) => drive(shop, { steer: 1 }).lane;
  const brake = (shop) => drive(shop, { brake: true }, 340).speed;
  assert.equal(drive(base).tuned, false);
  assert.ok(drive(front).tuned);
  assert.ok(turn(front) > turn(base));
  assert.equal(turn(rear), turn(base));
  assert.ok(turn(suspension) > turn(both));
  assert.ok(brake(both) < brake(front) && brake(front) < brake(base));
  assert.ok(drive(rear).speed > drive(base).speed);
  assert.equal(drive(front).speed, drive(base).speed);
  const shoulder = (shop) => drive(shop, {}, 340, 1.5).speed;
  assert.ok(shoulder(suspension) < shoulder(both));
  const sprint = initial('sprint');
  const gravel = fit(fit(sprint, 'front', 'gravel'), 'rear', 'gravel');
  assert.ok(shoulder(gravel) > shoulder(sprint));
  assert.ok(
    shoulder(fit(gravel, 'suspension', 'rallySprings')) > shoulder(gravel),
  );
});

test('gearing trades acceleration against cruise and boost, even on an untuned engine', () => {
  const sprint = initial('sprint');
  const short = fit(sprint, 'gearbox', 'shortRatio');
  const long = fit(sprint, 'gearbox', 'overdriveGear');
  const top = fit(sprint, 'gearbox', 'topSpeed');
  const race = fit(sprint, 'gearbox', 'raceSeven');
  const sport = fit(sprint, 'gearbox', 'sportSix');
  assert.ok(drive(sport, {}, 0).speed > drive(sprint, {}, 0).speed);
  assert.ok(drive(race, {}, 0).speed < drive(sprint, {}, 0).speed);
  assert.ok(drive(top).speed < drive(sprint).speed);
  assert.ok(drive(top, {}, 340).speed > drive(sprint, {}, 340).speed);
  assert.ok(drive(short).speed > drive(sprint).speed);
  assert.ok(drive(long).speed < drive(sprint).speed);
  assert.equal(drive(short, {}, 330).speed, 330);
  assert.equal(drive(long, { boost: true }, 440).speed, 440);
  assert.deepEqual(equipment(fit(short, 'gearbox', 'stock')), {});
});

test('all legal builds have usable handling, distinct boost stages and resumable speeds', () => {
  let fastest = 0;
  for (const car of CARS) {
    let builds = [{}];
    for (const slot of SLOTS) {
      const ids = Object.keys(CATALOG[slot]).filter((id) =>
        fits(car, slot, id),
      );
      builds = builds.flatMap((build) =>
        ids.map((id) => ({ ...build, [slot]: id })),
      );
    }
    for (const fitted of builds) {
      const { engine, parts } = equipment({ fitted, level: MAX_ENGINE_LEVEL });
      if (parts) {
        for (const stat of ['steering', 'braking', 'acceleration', 'shoulder'])
          assert.ok(parts[stat] > -100);
      }
      assert.ok(engine.cruise + 55 < engine.boost);
      const peak = slingshotSpeed(engine.boost);
      assert.ok(engine.boost + 40 < peak && peak <= MAX_ROAD_SPEED);
      fastest = Math.max(fastest, peak);
    }
  }
  assert.equal(fastest, MAX_ROAD_SPEED);
});

test('all part and stat names are available in every shop language', () => {
  for (const copy of Object.values(shopCopy)) {
    for (const [slot, items] of Object.entries(CATALOG)) {
      assert.ok(copy['slot_' + slot]);
      if (items === ENGINES) continue;
      for (const [id, item] of Object.entries(items)) {
        assert.ok(copy['part_' + id]);
        for (const stat in item.stats) assert.ok(copy['stat_' + stat]);
      }
    }
  }
});

test('older garages gain stock brakes without losing purchases or time trial keys', () => {
  let old = fit(initial(), 'engine', 'turbo');
  old = fit(fit(old, 'engine', 'turbo'), 'gearbox', 'closeRatio');
  const data = JSON.parse(JSON.stringify(old));
  delete data.fitted.brakeKit;
  const restored = readShop(JSON.stringify(data), 100, 'roadster');
  assert.deepEqual(restored, old);
  const build = equipment(restored);
  assert.equal(build.parts.key, 'stock.stock.closeRatio.stock');
  const upgraded = fit(restored, 'brakeKit', 'fourPiston');
  assert.notEqual(equipment(upgraded).parts.key, build.parts.key);
  assert.ok(
    drive(upgraded, { brake: true }, 510).speed <
      drive(restored, { brake: true }, 510).speed,
  );
  assert.deepEqual(equipment(fit(upgraded, 'brakeKit', 'stock')), build);
});

test('every car has three higher ratios and two new engines with different strengths', () => {
  for (const [car, fast, boost] of [
    ['roadster', 'raceFour', 'twinScroll'],
    ['sprint', 'raceSix', 'turboFive'],
    ['comet', 'superEight', 'twinTurbo'],
  ]) {
    const full = (id) => ({
      ...fit(initial(car, 380), 'engine', id),
      level: MAX_ENGINE_LEVEL,
    });
    const top = full(fast);
    const motor = equipment(top).engine;
    assert.ok(motor.cruise >= 590 && motor.cruise <= 600);
    assert.ok(motor.boost < equipment(full(boost)).engine.boost);
    const choices = Object.entries(CATALOG.gearbox).filter(
      ([id, box]) => fits(car, 'gearbox', id) && box.stats.speedPercent,
    );
    assert.deepEqual(
      choices.map(([, box]) => box.stats.speedPercent),
      [12, 25, 40],
    );
    for (const [id, box] of choices) {
      const { engine } = equipment({
        ...top,
        fitted: { ...top.fitted, gearbox: id },
      });
      for (const key of ['cruise', 'boost'])
        assert.equal(
          engine[key],
          Math.round((motor[key] * (100 + box.stats.speedPercent)) / 100),
        );
    }
  }
});
