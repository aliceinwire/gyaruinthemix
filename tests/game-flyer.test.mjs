import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advance,
  newDrive,
  moveLane,
  fraction,
  objects,
  locationName,
  scoreOf,
  markers,
  goal,
  worldAt,
  recordKey,
} from '../src/games/flyer/course.js';
import { cityAt, SAVE_KEY, BEST_KEY } from '../src/games/happy/simulation.js';
import { NAV } from '../src/games/happy/route.js';
import { shinjuku } from '../src/games/happy/tokyo-roads.js';

test('the flyer stays on Meiji-dori in every lane and ends before the next road', () => {
  for (const lane of [-1, 0, 1]) {
    const r = newDrive();
    r.target = lane;
    const visited = new Set();
    assert.equal(fraction(r), 0);
    let last = worldAt(r);
    for (let i = 0; i < 3000 && r.status === 'running'; i++) {
      visited.add(locationName(r));
      advance(r, 1 / 60);
      assert.ok(worldAt(r) >= last);
      last = worldAt(r);
      assert.equal(r.routeChoices[shinjuku.id], -1);
      assert.ok(!r.crash);
    }
    assert.equal(r.status, 'finished');
    assert.deepEqual([...visited], ['新宿', '新宿四丁目', '北参道', '神宮前']);
    assert.equal(locationName(r), '宮下公園');
    assert.equal(cityAt(r), 'SHIBUYA');
    assert.equal(fraction(r), 1);
    assert.ok(r.elapsed > 24 && r.elapsed < 42);
    const final = scoreOf(r);
    advance(r, 1 / 30);
    assert.equal(scoreOf(r), final);
  }
  assert.equal(
    goal,
    NAV.tokyoRoads
      .signs({ [shinjuku.id]: -1 })
      .find((m) => m.route[1] === 'MIYASHITA PARK').world,
  );
  assert.ok(markers.every((o, i) => !i || markers[i - 1].world < o.world));
});

test('the roadster can change lanes, collect hearts, chain and pass traffic', () => {
  let target = 0;
  assert.equal(moveLane(-1, -1), -1);
  assert.equal(moveLane(1, 1), 1);
  const r = newDrive();
  let boost = false,
    traffic = false,
    rival = false,
    impact = false;
  for (let i = 0; i < 2700 && r.status === 'running'; i++) {
    const onRoad = objects(r);
    assert.equal(onRoad.filter((o) => o.player).length, 1);
    const next = onRoad.findLast((o) => o.heart && o.time > r.progress);
    if (next) target = next.lane;
    traffic ||= onRoad.some((o) => o.kind !== undefined);
    rival ||= onRoad.some((o) => o.rival);
    r.target = target;
    advance(r, 1 / 60);
    impact ||= r.collision > 0;
    boost ||= r.chain.active;
  }
  assert.equal(r.status, 'finished');
  assert.ok(traffic && rival && impact);
  assert.ok(boost);
  assert.ok(r.hearts >= 6);
  assert.ok(scoreOf(r) > 1300);
});

test('restart is independent from the campaign, garage and previous run', () => {
  const first = newDrive();
  first.target = 1;
  for (let i = 0; i < 90; i++) advance(first, 1 / 60);
  assert.ok(first.hearts > 0);
  assert.notEqual(recordKey, SAVE_KEY);
  assert.notEqual(recordKey, BEST_KEY);
  const second = newDrive(true);
  assert.equal(second.reducedMotion, true);
  assert.equal(scoreOf(second), 0);
  assert.equal(second.hearts, 0);
  assert.equal(second.lane, 0);
  assert.notEqual(second.traffic, first.traffic);
  assert.ok(
    !objects(second).some((o) => o.z < 60 && o.lane === 0 && !o.player),
  );
});
