import assert from 'node:assert/strict';
import test from 'node:test';
import { resetProgress } from '../src/games/happy/reset.js';

const prefix = 'gyaruinthemix.happy.';
const keep = [
  [prefix + 'language', 'it'],
  [prefix + 'controls', 'gestures'],
  ['gyaruinthemix-language-v1', 'it'],
  ['gyaruinthemix.cart', 'keep'],
  ['gyaruinthemix.happyExtra.best', '20'],
];
const progress = [
  'journey.v1',
  'best.v1',
  'tuned-best.v1',
  'rally.v1.stamp.SHIBUYA',
  'garage.v1.roadster.engines',
  'garage.v1.comet.rebuild.2',
  'club.v1.meet.score',
  'club.v1.project.shop',
  'rally.v1.rebuild',
  'tour.v1.region.kanto',
  'japan.v1.garage.disc',
  'japan.goals.v1.cities',
].map((k) => [prefix + k, '1']);
function profile() {
  const data = new Map([...keep, ...progress]);
  const storage = {
    get length() {
      return data.size;
    },
    key: (i) => Array.from(data.keys())[i],
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  return { storage, data };
}

test('hard reset removes all Bounce Reactor progress and preserves preferences and site data', () => {
  const { storage, data } = profile();
  assert.ok(resetProgress(storage));
  assert.deepEqual([...data], keep);
  assert.ok(resetProgress(storage));
  assert.deepEqual([...data], keep);
});

test('a browser that allows deletion but refuses new writes can still reset progress', () => {
  const { storage, data } = profile();
  storage.setItem = () => {
    throw new Error('quota');
  };
  assert.ok(resetProgress(storage));
  assert.deepEqual([...data], keep);
});

test('blocked storage or an interrupted reset does not report success or lose the earlier keys', () => {
  assert.equal(resetProgress(undefined), false);
  for (const silent of [true, false]) {
    const { storage, data } = profile();
    const before = new Map(data);
    const remove = storage.removeItem;
    storage.removeItem = (key) => {
      if (key !== progress[3][0]) return remove(key);
      if (!silent) throw new Error('blocked');
    };
    assert.equal(resetProgress(storage), false);
    assert.deepEqual(data, before);
    storage.removeItem = remove;
    assert.ok(resetProgress(storage));
    assert.deepEqual([...data], keep);
  }
});
