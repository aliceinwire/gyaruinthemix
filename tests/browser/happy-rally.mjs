import assert from 'node:assert/strict';
import { DRIVE_CITIES, cityNamed } from '../../src/games/happy/itinerary.js';
import { FORKS } from '../../src/games/happy/navigation.js';
import { JAPAN_STAMPS } from '../../src/games/happy/japan-stamps.js';
import { createGarage } from '../../src/games/happy/garage.js';
import { createRally } from '../../src/games/happy/rally.js';
import { SAVE_KEY } from '../../src/games/happy/simulation.js';
import { citySave } from './happy-save.mjs';

export async function checkHappyRally(page) {
  const save = citySave(cityNamed('KAWASAKI').index, {
    routeChoices: { 'shinjuku-cities': -1 },
  });
  const progress = () =>
    page.locator('#journey-progress').evaluate((el) => el.value);
  async function driveTo(time) {
    for (let i = 0; i < 250; i++) {
      if ((await progress()) >= time) return;
      await page.clock.runFor(100);
    }
    assert.fail('Drive stalled before ' + time);
  }
  const checkpoint = () =>
    page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
  const failNextSave = (suffix) =>
    page.evaluate((ending) => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.endsWith(ending)) {
          Storage.prototype.setItem = set;
          throw new DOMException('Full', 'QuotaExceededError');
        }
        return set.call(this, key, value);
      };
    }, suffix);
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await page.evaluate(
    ({ key, save }) => {
      localStorage.clear();
      localStorage.setItem(
        'gyaruinthemix.happy.club.v1.project.shop',
        JSON.stringify({
          credits: 0,
          serial: 0,
          paired: false,
          plans: false,
          bays: [{ id: 0, model: 0, stage: 2 }],
        }),
      );
      localStorage.setItem(key, JSON.stringify(save));
    },
    { key: SAVE_KEY, save },
  );
  await page.reload();
  await page.locator('#resume:not([disabled])').waitFor();
  await page.locator('#language').selectOption('en');
  await page.locator('#open-garage').click();
  assert.equal(await page.locator('#garage-title').innerText(), 'Garage');
  const balance = page.locator('#engine-points');
  const current = page.locator('#engine-current');
  const engine = (id) => page.locator('[data-engine="' + id + '"] button');
  assert.equal(await balance.innerText(), '0 pt');
  assert.ok(await engine('gt').isDisabled());
  assert.match(await current.innerText(), /340 \/ 425 km\/h/);
  assert.equal(await page.locator('#jp-garage, #launch-trial').count(), 0);
  assert.equal(
    await page
      .locator('[aria-labelledby="trial-title"] :is(button, input, select, a)')
      .count(),
    0,
  );
  assert.ok(
    await page.locator('[name="garage-car"][value="sprint"]').isDisabled(),
  );
  assert.match(await page.locator('#garage-exits').innerText(), /CHOFU/);
  const carArt = await page
    .locator('[data-car-art]')
    .evaluateAll((els) => els.map((el) => el.toDataURL()));
  assert.notEqual(carArt[0], carArt[1]);
  assert.equal(await page.locator('.garage-parts [data-target]').count(), 6);
  assert.match(await page.locator('#tuning-total').innerText(), /0\/12 pt/);
  for (const [part, values] of [
    ['brakes', '+0% → +20%'],
    ['armor', '0 HP → 1 HP'],
    ['recharge', '+9/s → +11/s'],
    ['chainWindow', '1 s → 1.2 s'],
  ]) {
    const button = page.locator('[data-target="' + part + '"]');
    assert.equal(await button.locator('.part-value').innerText(), values);
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    assert.ok(
      (await page.locator('#garage-next').innerText()).startsWith(
        await button.locator('strong').innerText(),
      ),
    );
  }
  await page.locator('[data-target="acceleration"]').click();
  await page.locator('.garage-album summary').click();
  await page.locator('#tank-shop summary').click();
  assert.equal(
    await page.locator('#stamp-count').innerText(),
    `3 / ${DRIVE_CITIES.length}`,
  );
  assert.equal(
    await page.locator('[data-stamp="SHIBUYA"] canvas').evaluate((el) =>
      el
        .getContext('2d')
        .getImageData(0, 0, el.width, el.height)
        .data.some((channel, i) => i % 4 === 3 && channel > 0),
    ),
    true,
  );
  assert.ok(await page.locator('[data-stamp="CHOFU"] small').isHidden());
  assert.ok(await page.locator('[data-stamp="SAPPORO"] canvas').isHidden());
  assert.ok(await page.locator('[data-stamp="SAPPORO"] small').isHidden());
  assert.equal(await page.locator('#tank-setup').inputValue(), 'stock');
  const buy = page.locator('#tank-buy');
  const credits = page.locator('#tank-credits');
  assert.equal(await credits.textContent(), '0 cr');
  assert.ok(await buy.isDisabled());
  assert.ok(await page.locator('#tank-setup').isHidden());
  assert.ok(await page.locator('#restoration').isVisible());
  await page.locator('[data-action=sell0]').click();
  await page.locator('#tank-buy:enabled').waitFor();
  assert.equal(await credits.innerText(), '5 cr');
  assert.match(await buy.innerText(), /0 → 18.*5 cr/);
  await failNextSave('project.shop');
  await buy.click();
  await page.locator('#tank-error').waitFor();
  assert.equal(await credits.innerText(), '5 cr');
  await buy.click();
  await page.locator('#tank-setup:enabled').waitFor();
  assert.equal(await page.locator('#tank-setup').inputValue(), 'base');
  assert.equal(await credits.innerText(), '0 cr');
  assert.ok(await buy.isDisabled());
  assert.equal(await balance.innerText(), '0 pt');
  await page.locator('#garage-drive').click();
  await page.clock.runFor(1000);
  await page.locator('#pause').click();
  assert.equal(await page.locator('#city').innerText(), 'KAWASAKI');
  assert.equal(await page.locator('#reserve-status').isVisible(), true);
  const saved = await checkpoint();
  const paused = await progress();
  await page.locator('#open-garage').click();
  await page.locator('#garage-drive').click();
  assert.equal(await progress(), paused);
  await page.clock.runFor(500);
  assert.ok((await progress()) > paused);
  assert.equal(await checkpoint(), saved);
  assert.equal(await page.locator('#city').innerText(), 'KAWASAKI');

  const fork = FORKS.find((f) => f.city === 'SHINJUKU');
  await page.evaluate(
    ([key, save]) => localStorage.setItem(key, JSON.stringify(save)),
    [SAVE_KEY, citySave(cityNamed(fork.city).index)],
  );
  await page.reload();
  await page.locator('#resume:enabled').waitFor();
  await page.locator('#open-garage').click();
  await page.locator('#garage-drive').click();
  assert.equal(await page.locator('#city').innerText(), 'SHINJUKU');
  await driveTo(fork.time - 1.8);
  assert.match(
    await page.locator('#road-message').innerText(),
    /SHIBUYA.*CHOFU/,
  );
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(352);
  await page.keyboard.up('ArrowRight');
  await driveTo(fork.time + 0.25);
  assert.equal(await page.locator('#next-city').innerText(), 'CHOFU');
  await driveTo(cityNamed('CHOFU').start);
  assert.equal(await page.locator('#city').innerText(), 'CHOFU');
  assert.equal(JSON.parse(await checkpoint()).routeChoices[fork.id], 1);
  // Move back to the through lane before the Inagi exit.
  await driveTo(cityNamed('CHOFU').end - 3.2);
  assert.equal(await page.locator('#next-city').innerText(), 'INAGI');
  await page.keyboard.down('ArrowLeft');
  await page.clock.runFor(352);
  await page.keyboard.up('ArrowLeft');
  await driveTo(cityNamed('CHOFU').end - 1.9);
  assert.equal(await page.locator('#next-city').innerText(), 'KAWASAKI');
  // Return to the clear lane on the connector after committing to Kawasaki.
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(352);
  await page.keyboard.up('ArrowRight');
  await driveTo(cityNamed('KAWASAKI').start);
  assert.equal(await page.locator('#city').innerText(), 'KAWASAKI');
  assert.ok(await page.locator('#overlay').isHidden());
  assert.equal(await page.locator('#stamp-city').innerText(), 'CHOFU');
  const original = await checkpoint();
  assert.equal(JSON.parse(original).checkpoint, cityNamed('KAWASAKI').index);
  await page.locator('#pause').click();
  await page.locator('#open-garage').click();
  assert.ok(await page.locator('#trial-records').isVisible());
  await page.locator('#car-records').waitFor();
  assert.match(await page.locator('#car-records').innerText(), /CHOFU 00:/);
  assert.match(
    await page.locator('[data-part-progress="acceleration"]').innerText(),
    /2\/100/,
  );
  // Shinjuku was already stamped. The new Chofu exit adds two points.
  assert.equal(await balance.innerText(), '2 pt');
  assert.equal(
    await page
      .locator('[data-target="acceleration"] meter')
      .evaluate((el) => el.value),
    2,
  );
  await page.locator('[name="garage-car"][value="sprint"]').check();
  assert.equal(await balance.innerText(), '0 pt');
  assert.equal(await engine('rs').count(), 1);
  assert.equal(await engine('super').count(), 0);
  assert.equal(await engine('v8').count(), 0);
  assert.match(
    await page.locator('[data-part-progress="acceleration"]').innerText(),
    /0\/100/,
  );
  await page.locator('#garage-drive').click();
  await page.clock.runFor(100);
  assert.equal(await page.locator('#car-name').innerText(), 'Shinjuku Sprint');
  assert.ok(await page.locator('#chain-strip').isVisible());
  await page.locator('#pause').click();
  assert.equal(await checkpoint(), original);
  assert.equal(await page.locator('#city').innerText(), 'KAWASAKI');
  assert.ok(await page.locator('#continue').isVisible());

  const entries = new Map();
  const backing = {
    getItem: (key) => entries.get(key),
    setItem: (key, value) => entries.set(key, value),
  };
  const profile = createRally(backing);
  const garage = createGarage(backing, profile);
  for (let i = 0; i < 24; i++)
    garage.clear(garage.state('roadster').build, 'earlier' + i, 2);
  await page.evaluate(
    (pairs) => {
      for (const [key, value] of pairs) localStorage.setItem(key, value);
    },
    [...entries],
  );
  await page.locator('#open-garage').click();
  await page.locator('[name="garage-car"][value="roadster"]').check();
  await page.locator('#engine-shop summary').click();
  assert.equal(await balance.innerText(), '26 pt');
  assert.match(await engine('turbo').innerText(), /Buy and fit\s+18 pt/);
  await failNextSave('roadster.engines');
  await engine('turbo').click();
  await page.locator('#engine-error').waitFor();
  assert.equal(await balance.innerText(), '26 pt');
  assert.match(await current.innerText(), /340 \/ 425/);
  await engine('turbo').click();
  await page.locator('[data-engine="turbo"].installed').waitFor();
  assert.ok(await page.locator('#engine-error').isHidden());
  assert.equal(await balance.innerText(), '8 pt');
  assert.equal(await engine('v8').count(), 0);
  assert.equal(await engine('v6').count(), 0);
  assert.ok(await engine('super').isDisabled());
  await engine('turbo').click();
  await page
    .locator('#engine-current')
    .filter({ hasText: '348.3 / 450.4' })
    .waitFor();
  await engine('stock').click();
  assert.match(
    await page.locator('#swap-message').innerText(),
    /2\.0 Turbo Lv 1.*lose all upgrades.*Lv 0 on this car only/,
  );
  await page.locator('#cancel-swap').click();
  assert.match(await current.innerText(), /348\.3 \/ 450\.4/);
  await engine('stock').click();
  await page.locator('#confirm-swap').click();
  await page.locator('[data-engine="stock"].installed').waitFor();
  assert.equal(await engine('turbo').innerText(), 'Fit free');
  await engine('turbo').click();
  await page.locator('[data-engine="turbo"].installed').waitFor();
  assert.equal(await balance.innerText(), '7 pt');
  assert.match(await current.innerText(), /2\.0 Turbo.*Lv 0.*348 \/ 450/);
  const slot = (key) => page.locator('[data-slot="' + key + '"]');
  const part = (id) => page.locator('[data-item="' + id + '"] button');
  await slot('front').click();
  assert.equal(await part('slick').count(), 0);
  await part('sport').click();
  await slot('front').filter({ hasText: 'Sport' }).waitFor();
  await slot('rear').click();
  await part('endurance').click();
  await slot('rear').filter({ hasText: 'Endurance' }).waitFor();
  assert.match(
    await page.locator('#part-stats').innerText(),
    /Steering\s+\+12%.*Braking\s+\+15%.*Acceleration\s+\+3%/,
  );
  assert.equal(await balance.innerText(), '2 pt');
  assert.ok(
    await page
      .locator('#garage-dialog')
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await page.locator('#engine-shop summary').click();

  assert.match(
    await page.locator('#tuning-total').innerText(),
    /Rebuild ready.*27 pt/,
  );
  assert.ok(await page.locator('[data-target="brakes"]').isEnabled());
  const dialog = page.locator('#rebuild-dialog');
  const restart = page.locator('#garage-restart');
  const confirm = page.locator('#garage-rebuild');
  assert.ok(await dialog.isHidden());
  await confirm.dispatchEvent('click');
  assert.equal(await checkpoint(), original);
  await restart.click();
  await dialog.waitFor();
  await page.locator('#cancel-rebuild').click();
  assert.equal(await checkpoint(), original);
  assert.ok(await page.locator('#garage-dialog').isVisible());
  assert.equal(
    await page.locator('[data-generation="roadster"]').innerText(),
    'GEN 0',
  );
  await restart.click();
  await page.locator('#rebuild-specialty').selectOption('launch');
  assert.match(await page.locator('#rebuild-effect').innerText(), /Brake/);
  const comparison = (key) =>
    page.locator('[data-compare="' + key + '"] td').allTextContents();
  assert.deepEqual(await comparison('steering'), ['Lv 9', 'Lv 0']);
  assert.deepEqual(await comparison('reach'), ['73.5%', '48%']);
  assert.deepEqual(await comparison('repeatPoints'), ['+1', '+2']);
  assert.deepEqual(await comparison('stampPoints'), ['+2', '+3']);
  await failNextSave('roadster.rebuild.0');
  await page.locator('#garage-rebuild').click();
  await page.locator('#rebuild-error').waitFor();
  assert.equal(await page.locator('#rebuild-specialty').inputValue(), 'launch');
  assert.equal(await checkpoint(), original);
  assert.equal(
    await page
      .locator('[data-target="steering"] meter')
      .evaluate((el) => el.value),
    9,
  );
  async function rebuildFromNakano(before) {
    await confirm.click();
    await dialog.waitFor({ state: 'hidden' });
    assert.ok(await page.locator('#garage-dialog').isHidden());
    await page.clock.runFor(100);
    assert.equal(await page.locator('#city').innerText(), 'NAKANO');
    const saved = await checkpoint();
    assert.notEqual(saved, before);
    assert.equal(JSON.parse(saved).checkpoint, 0);
    await page.locator('#pause').click();
    await page.locator('#open-garage').click();
    return saved;
  }
  const restarted = await rebuildFromNakano(original);
  await page.waitForFunction(
    () => document.querySelector('#garage-specialty').value === 'launch',
  );
  assert.match(
    await page.locator('[data-part-progress="acceleration"]').innerText(),
    /0\/100/,
  );
  assert.match(await page.locator('#garage-rate').innerText(), /\+2/);
  assert.ok(await page.locator('#rebuild-error').isHidden());
  assert.match(await page.locator('#heart-reach').innerText(), /48%/);
  assert.equal(await page.locator('#garage-chain').inputValue(), 'overdrive');
  await page.locator('#garage-auto').check();
  assert.equal(
    await page.locator('[data-generation="roadster"]').innerText(),
    'GEN 1',
  );
  assert.ok(
    await page
      .locator('.tune-meter')
      .evaluateAll(
        (items) => items.length === 6 && items.every((el) => el.value === 0),
      ),
  );
  await page.locator('#tank-shop summary').click();
  assert.ok(await buy.isDisabled());
  assert.match(await page.locator('#tank-capacity').innerText(), /18 \/ 100/);
  await page.evaluate(() => {
    const key = 'gyaruinthemix.happy.club.v1.project.shop';
    const project = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...project, credits: 8 }));
  });
  await page.locator('#garage-dialog form button').click();
  await page.locator('#open-garage').click();
  await buy.click();
  await page
    .locator('#tank-capacity')
    .filter({ hasText: '27 / 100' })
    .waitFor();
  assert.equal(await credits.innerText(), '0 cr');
  assert.equal(await balance.innerText(), '2 pt');
  await page.locator('#tank-setup').selectOption('traffic');
  await page.locator('#tank-setup:enabled').waitFor();
  await page.locator('#garage-dialog form button').click();
  await page.reload();
  await page.locator('#start:not([disabled])').waitFor();
  await page.locator('#open-garage').click();
  assert.equal(await page.locator('#garage-specialty').inputValue(), 'launch');
  assert.equal(await balance.innerText(), '2 pt');
  assert.match(await current.innerText(), /2\.0 Turbo.*Lv 0.*348 \/ 450/);
  assert.match(await slot('front').textContent(), /Sport/);
  assert.match(await slot('rear').textContent(), /Endurance/);
  assert.ok(await page.locator('#garage-auto').isChecked());
  assert.equal(await page.locator('#tank-setup').inputValue(), 'traffic');
  assert.match(await page.locator('#car-records').innerText(), /CHOFU 00:/);
  assert.ok(
    await page.locator('[name="garage-car"][value="sprint"]').isEnabled(),
  );
  assert.equal(await checkpoint(), restarted);
  assert.match(await page.locator('#tank-capacity').textContent(), /27 \/ 100/);
  assert.equal(await page.locator('[data-crown]:visible').count(), 0);
  const rivalProgress = await page.locator('#rival-title').innerText();
  assert.match(rivalProgress, /draft kit/);

  // Regional stamps earned in previous sessions appear alongside classic stamps.
  await page.locator('#garage-dialog form button').click();
  for (const [round, perk] of ['launch', 'slalom', 'draftKit'].entries()) {
    assert.ok(garage.rebuild('roadster', round, perk));
    if (round === 2) garage.target('roadster', 'chainWindow');
    for (let i = 0; i < 6; i++)
      garage.clear(garage.state().build, 'tuning' + round, i);
    if (round === 1) {
      await page.evaluate(
        (pairs) => {
          for (const [key, value] of pairs) localStorage.setItem(key, value);
        },
        [...entries],
      );
      await page.locator('#open-garage').click();
      assert.equal(
        await page.locator('#tuning-total').innerText(),
        rivalProgress,
      );
      assert.ok(await page.locator('#rebuild-choices').isHidden());
      await page.locator('#garage-dialog form button').click();
      for (const city of ['SHINJUKU', 'CHOFU', 'KAWASAKI'])
        garage.winRival('roadster', city, 'miki');
    }
  }
  await page.evaluate(
    ({ cities, pairs }) => {
      for (const name of cities)
        localStorage.setItem('gyaruinthemix.happy.rally.v1.stamp.' + name, '1');
      for (const [key, value] of pairs) localStorage.setItem(key, value);
    },
    { cities: Object.keys(JAPAN_STAMPS), pairs: [...entries] },
  );
  await page.reload();
  await page.locator('#start:enabled').waitFor();
  await page.locator('#open-garage').click();
  assert.equal(await page.locator('[data-crown]:visible').count(), 1);
  const crown = page.locator('[data-crown="roadster"] canvas');
  const box = await crown.boundingBox();
  assert.ok(Math.abs(box.width / box.height - 29 / 16) < 0.05);
  const gen = page.locator('[data-generation="roadster"]');
  assert.equal(await gen.innerText(), 'GEN 3');
  assert.match(await page.locator('#chain-guide').textContent(), /1\.66 s/);
  // Resuming bypasses the rebuild. Restarting also allows keeping all tuning.
  await page.locator('#garage-drive').click();
  await page.clock.runFor(100);
  assert.ok(await dialog.isHidden());
  await page.locator('#pause').click();
  await page.locator('#restart').click();
  await page.locator('#skip-rebuild').click();
  await page.clock.runFor(100);
  assert.equal(await page.locator('#city').innerText(), 'NAKANO');
  const skipped = await checkpoint();
  assert.notEqual(skipped, restarted);
  await page.locator('#pause').click();
  await page.locator('#open-garage').click();
  assert.equal(await gen.innerText(), 'GEN 3');
  await restart.click();
  await dialog.waitFor();
  assert.deepEqual(await comparison('chainWindow'), ['Lv 9', 'Lv 0']);
  assert.match(await page.locator('#prestige-guide').innerText(), /Gen 4/);
  assert.deepEqual(await comparison('repeatPoints'), ['+4', '+5']);
  assert.deepEqual(await comparison('stampPoints'), ['+5', '+6']);
  assert.deepEqual(await comparison('partCost'), ['297', '297']);
  assert.deepEqual(await comparison('heartTune'), ['+0', '+1']);
  assert.deepEqual(await comparison('score'), ['+0', '+25']);
  assert.match(
    await page.locator('#rebuild-effect').innerText(),
    /\+1 boost.*\+25/,
  );
  for (const [perk, points, unit] of [
    ['passTune', 50, 'boost'],
    ['landingTune', 150, 'HP'],
  ]) {
    await page.locator('#rebuild-specialty').selectOption(perk);
    assert.ok(await page.locator('[data-compare="' + perk + '"]').isVisible());
    assert.deepEqual(await comparison(perk), ['+0', '+1']);
    assert.deepEqual(await comparison('score'), ['+0', '+' + points]);
    assert.ok(
      (await page.locator('#rebuild-effect').innerText()).includes(
        '+1 ' + unit,
      ),
    );
  }
  await page.locator('#rebuild-specialty').selectOption('burstTune');
  assert.ok(await page.locator('[data-compare="heartTune"]').isHidden());
  assert.deepEqual(await comparison('burstTune'), ['+0', '+1']);
  assert.deepEqual(await comparison('score'), ['+0', '+125']);
  assert.match(
    await page.locator('#rebuild-effect').innerText(),
    /\+1 HP.*\+125/,
  );
  const nextDrive = await rebuildFromNakano(skipped);
  await page.locator('#rebuild-bonuses').waitFor();
  assert.equal(await gen.innerText(), 'GEN 4');
  assert.match(await page.locator('#chain-guide').textContent(), /within 1 s/);
  assert.ok(await crown.isVisible());
  assert.ok(
    await page
      .locator('.tune-meter')
      .evaluateAll(
        (items) => items.length === 6 && items.every((el) => el.value === 0),
      ),
  );
  assert.ok(await page.locator('#rebuild-choices').isHidden());
  assert.equal(await checkpoint(), nextDrive);
  await page.reload();
  await page.locator('#start:enabled').waitFor();
  await page.locator('#open-garage').click();
  assert.equal(await gen.innerText(), 'GEN 4');
  assert.ok(await crown.isVisible());
  assert.match(await page.locator('#prestige-guide').innerText(), /Gen 5/);
  assert.match(
    await page.locator('#rebuild-bonuses').innerText(),
    /\+1 HP.*\+125/,
  );
  assert.equal(await page.locator('#garage-chain').inputValue(), 'recovery');
  assert.equal(await page.locator('#garage-specialty').inputValue(), 'slalom');
  await page.locator('.garage-album summary').click();
  const stamps = page.locator('[data-stamp] canvas:not([data-sprite])');
  assert.equal(await stamps.count(), Object.keys(JAPAN_STAMPS).length);
  assert.equal(
    await stamps.evaluateAll(
      (items) => new Set(items.map((item) => item.toDataURL())).size,
    ),
    Object.keys(JAPAN_STAMPS).length,
  );
  assert.ok(await page.locator('[data-stamp="SAPPORO"] canvas').isVisible());
  assert.equal(
    await page.locator('[data-stamp="SAPPORO"] small').innerText(),
    JAPAN_STAMPS.SAPPORO,
  );
  assert.equal(
    await page.locator('#stamp-count').innerText(),
    (await page.locator('[data-stamp].earned').count()) +
      ' / ' +
      DRIVE_CITIES.length,
  );
  assert.equal(await checkpoint(), nextDrive);
}
