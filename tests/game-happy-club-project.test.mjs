import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProject,
  projectBody,
  projectCopy,
} from '../src/games/happy/club-project.js';
import atlas from '../src/games/happy/sprites.json' with { type: 'json' };
import { REAR_LAMPS } from '../src/games/happy/vehicle-lights.js';

const en = (key) => projectCopy.en[key];
const menu = (shop) => shop.menu(en);
function enter(shop) {
  const run = { club: {}, elapsed: 2, boost: 45 };
  shop.begin(run);
  return run;
}
function arrive(shop, won = false) {
  shop.finish(enter(shop), { win: won ? { id: 'miki' } : null });
}

test('the first project needs panels and a later win, then keeping it improves the offer and refills boost', () => {
  const data = new Map([['gyaruinthemix.happy.garage.v1.selected', 'comet']]);
  const storage = {
    getItem: (key) => data.get(key),
    setItem: (key, value) => data.set(key, value),
  };
  const shop = createProject(storage);
  assert.equal(shop.act('sell0'), false);
  const debut = enter(shop);
  shop.finish(debut, { win: { id: 'rin' } });
  shop.finish(debut, { win: { id: 'rin' } });
  assert.equal(menu(shop).project.stage, 1);
  arrive(shop);
  assert.equal(shop.act('sell0'), false);
  arrive(shop, true);
  const keep = createProject(storage);
  const run = enter(keep);
  assert.match(keep.cue(run, en), /Rika offers · 5 cr/);
  keep.tick(run, { heart: true });
  assert.equal(run.boost, 49);
  keep.finish(run, { win: { id: 'aya' } });
  assert.match(shop.cue(enter(shop), en), /7 cr/);
  assert.ok(shop.act('sell0'));
  assert.equal(keep.act('sell0'), false);
  assert.match(menu(keep).text, /^7 cr/);
  assert.equal(data.get('gyaruinthemix.happy.garage.v1.selected'), 'comet');
});

test('parallel repairs give only the racing car a win, and chassis plans permanently skip sourcing', () => {
  const shop = createProject();
  const trade = () => {
    arrive(shop);
    arrive(shop, true);
    assert.ok(shop.act('sell' + menu(shop).project.id));
  };
  trade();
  assert.equal(shop.act('buy2'), false);
  assert.ok(shop.act('buy1'));
  assert.ok(shop.act('buy0'));
  assert.equal(shop.act('buy0'), false);
  arrive(shop);
  assert.ok(shop.act('drive1'));
  assert.equal(menu(shop).project.stage, 1);
  arrive(shop, true);
  assert.ok(shop.act('sell1'));
  assert.equal(menu(shop).project.stage, 1);
  assert.equal(shop.act('plans'), false);
  assert.ok(shop.act('buy2'));
  trade();
  assert.match(menu(shop).text, /^23 cr/);
  assert.ok(shop.act('plans'));
  assert.match(menu(shop).text, /^0 cr/);
  assert.equal(shop.act('plans'), false);
  assert.equal(menu(shop).project.model, 0);
  arrive(shop, true);
  assert.ok(shop.act('sell2'));
  assert.ok(shop.act('buy1'));
  assert.equal(menu(shop).project.stage, 1);
  arrive(shop, true);
  const run = enter(shop);
  run.boost = 98;
  shop.tick(run, { heart: true });
  assert.equal(run.boost, 100);
});

test('selling and rebuying the same model during a city cannot transfer its win', () => {
  const shop = createProject();
  arrive(shop);
  arrive(shop, true);
  const run = enter(shop);
  assert.ok(shop.act('sell0'));
  assert.ok(shop.act('buy0'));
  shop.finish(run, { win: { id: 'miki' } });
  assert.equal(menu(shop).project.stage, 0);
  assert.equal(shop.act('sell0'), false);
});

test('each project stage changes the body without repainting the driver, lights or original sprites', (t) => {
  const document = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      getContext() {
        return this;
      },
      drawImage(source) {
        this.base = source;
      },
      pixels: [],
      fillRect(x, y, w, h) {
        this.pixels.push([x, y, w, h, this.fillStyle]);
      },
    }),
  };
  t.after(() => {
    if (document) globalThis.document = document;
    else delete globalThis.document;
  });
  assert.equal(projectBody(atlas), atlas);
  const variants = Array.from({ length: 5 }, () => new Set());
  for (let model = 0; model < 3; model++)
    for (let stage = 0; stage < 3; stage++) {
      const project = { model, stage };
      const body = projectBody(atlas, project);
      assert.equal(projectBody(atlas, { ...project }), body);
      [...body.cars, body.sideCar].forEach((sprite, pose) => {
        assert.equal(sprite.base, atlas.cars[pose] ?? atlas.sideCar);
        variants[pose].add(JSON.stringify(sprite.pixels));
        for (const [x, y, w, h] of sprite.pixels) {
          assert.ok(
            x >= 0 && y >= 0 && x + w <= sprite.width && y + h <= sprite.height,
          );
          if (pose === 3) assert.ok(x + w <= 20 || x >= 52);
          if (pose >= 3) continue;
          assert.ok(y >= Math.round(sprite.height * 0.3));
          for (const lamp of REAR_LAMPS[pose])
            assert.ok(
              x + w <= lamp.x ||
                x >= lamp.x + lamp.w ||
                y + h <= lamp.y ||
                y >= lamp.y + lamp.h,
            );
        }
      });
    }
  assert.ok(variants.every((v) => v.size === 9));
});
