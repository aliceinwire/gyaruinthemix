import assert from 'node:assert/strict';
import { DRIVE_CITIES, cityNamed } from '../../src/games/happy/itinerary.js';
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
  const checkpoint = () =>
    page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
  await page.evaluate(
    ({ key, save }) => {
      localStorage.clear();
      localStorage.setItem(key, JSON.stringify(save));
    },
    { key: SAVE_KEY, save },
  );
  await page.reload();
  await page.locator('#resume:not([disabled])').waitFor();
  await page.locator('#language').selectOption('en');
  await page.locator('#open-garage').click();
  assert.equal(await page.locator('#garage-title').innerText(), 'Garage');
  assert.ok(
    await page.locator('[name="garage-car"][value="sprint"]').isDisabled(),
  );
  assert.match(await page.locator('#garage-exits').innerText(), /CHOFU/);
  const carArt = await page
    .locator('[data-car-art]')
    .evaluateAll((els) => els.map((el) => el.toDataURL()));
  assert.notEqual(carArt[0], carArt[1]);
  await page.locator('[data-target="acceleration"]').click();
  await page.locator('.garage-album summary').click();
  await page.locator('summary[data-copy="tankBase"]').click();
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
  await page.locator('#tank-setup').selectOption('base');
  await page.locator('#garage-drive').click();
  await page.locator('#pause').click();
  assert.equal(await page.locator('#reserve-status').isVisible(), true);
  const paused = await progress(),
    original = await checkpoint();
  await page.locator('#open-garage').click();
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await page.locator('#launch-trial').click();
  assert.equal(await page.locator('#city').innerText(), 'SHINJUKU');
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(230);
  await page.keyboard.up('ArrowRight');
  await page.clock.runFor(42000);
  assert.equal(
    await page.locator('#overlay-heading').innerText(),
    'Finish line',
  );
  assert.match(
    await page.locator('#overlay-copy').innerText(),
    /SHIBUYA|CHOFU/,
  );
  assert.match(
    await page.locator('#result').innerText(),
    /Personal best · 00:/,
  );
  const exit = (await page.locator('#overlay-copy').innerText()).split(
    ' · ',
  )[0];
  await page.locator('#open-garage').click();
  assert.equal(exit, 'CHOFU');
  assert.match(await page.locator('#car-records').innerText(), /CHOFU 00:/);
  assert.match(
    await page.locator('[data-part-progress="acceleration"]').innerText(),
    /2\/3/,
  );
  // Shinjuku was already stamped. The new Chofu exit adds two points.
  assert.equal(
    await page.locator('[data-target="acceleration"] .earned').count(),
    3,
  );
  await page.locator('[name="garage-car"][value="sprint"]').check();
  assert.match(
    await page.locator('[data-part-progress="acceleration"]').innerText(),
    /0\/3/,
  );
  await page.locator('#launch-trial').click();
  assert.equal(await page.locator('#car-name').innerText(), 'Shinjuku Sprint');
  assert.equal(await page.locator('#chain-strip').isVisible(), false);
  await page.locator('#pause').click();
  await page.locator('#leave-trial').click();
  assert.equal(await progress(), paused);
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
  for (const name of ['NAKANO', 'SHINJUKU', 'SHIBUYA']) {
    profile.complete(
      { name, reserveUsed: true },
      { tune: 'base', capacity: 36 },
    );
  }
  for (let i = 0; i < 12; i++)
    garage.clear(garage.state('roadster').build, 'earlier' + i, 2);
  await page.evaluate(
    (pairs) => {
      for (const [key, value] of pairs) localStorage.setItem(key, value);
    },
    [...entries],
  );
  await page.locator('#open-garage').click();
  await page.locator('[name="garage-car"][value="roadster"]').check();
  await page.locator('#rebuild-specialty').selectOption('launch');
  assert.match(await page.locator('#rebuild-effect').innerText(), /Brake/);
  await page.locator('#garage-rebuild').click();
  await page.waitForFunction(
    () => document.querySelector('#garage-specialty').value === 'launch',
  );
  assert.match(
    await page.locator('[data-part-progress="acceleration"]').innerText(),
    /0\/3/,
  );
  assert.match(await page.locator('#garage-rate').innerText(), /\+2/);
  assert.equal(await page.locator('#garage-chain').inputValue(), 'overdrive');
  await page.locator('#garage-auto').check();
  assert.equal(
    await page.locator('[data-generation="roadster"]').innerText(),
    'GEN 1',
  );
  assert.equal(await page.locator('.tune-meter .earned').count(), 0);
  await page.locator('#tank-rebuild').click();
  assert.equal(await page.locator('#tank-setup').inputValue(), 'touring');
  assert.match(await page.locator('#tank-marks').innerText(), /27/);
  await page.locator('#tank-setup').selectOption('traffic');
  await page.locator('#garage-dialog form button').click();
  await page.reload();
  await page.locator('#start:not([disabled])').waitFor();
  await page.locator('#open-garage').click();
  assert.equal(await page.locator('#garage-specialty').inputValue(), 'launch');
  assert.ok(await page.locator('#garage-auto').isChecked());
  assert.equal(await page.locator('#tank-setup').inputValue(), 'traffic');
  assert.match(await page.locator('#car-records').innerText(), /CHOFU 00:/);
  assert.ok(
    await page.locator('[name="garage-car"][value="sprint"]').isEnabled(),
  );
  assert.equal(await checkpoint(), original);
  assert.ok(await page.locator('#tank-rebuild').isHidden());

  // Regional stamps earned in previous sessions appear alongside classic stamps.
  await page.locator('#garage-dialog form button').click();
  await page.evaluate((cities) => {
    for (const name of cities)
      localStorage.setItem('gyaruinthemix.happy.rally.v1.stamp.' + name, '1');
  }, Object.keys(JAPAN_STAMPS));
  await page.reload();
  await page.locator('#start:enabled').waitFor();
  await page.locator('#open-garage').click();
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
  assert.equal(await checkpoint(), original);
}
