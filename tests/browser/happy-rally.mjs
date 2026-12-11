import assert from 'node:assert/strict';
import { cityNamed } from '../../src/games/happy/itinerary.js';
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
  const closeBook = () => page.locator('#rally-book form button').click();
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
  await page.locator('#open-rally').click();
  assert.match(await page.locator('#stamp-count').innerText(), /^3 \/ 39$/);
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
  assert.equal(await page.locator('#tank-setup').inputValue(), 'stock');
  await page.locator('#tank-setup').selectOption('base');
  await closeBook();
  await page.locator('#resume').click();
  await page.locator('#pause').click();
  assert.equal(await page.locator('#reserve-status').isVisible(), true);
  const paused = await progress(),
    original = await checkpoint();
  await page.locator('#open-rally').click();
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
  await page.locator('#open-rally').click();
  assert.match(
    await page.locator('[data-exit="' + exit + '"]').innerText(),
    /00:/,
  );
  await closeBook();
  await page.locator('#retry-trial').click();
  await page.locator('#pause').click();
  await page.locator('#leave-trial').click();
  assert.equal(await progress(), paused);
  assert.equal(await checkpoint(), original);
  assert.equal(await page.locator('#city').innerText(), 'KAWASAKI');
  assert.ok(await page.locator('#continue').isVisible());

  const entries = new Map();
  const profile = createRally({
    getItem: (key) => entries.get(key),
    setItem: (key, value) => entries.set(key, value),
  });
  for (const name of ['NAKANO', 'SHINJUKU', 'SHIBUYA']) {
    profile.complete(
      { name, reserveUsed: true },
      { tune: 'base', capacity: 36 },
    );
  }
  await page.evaluate(
    (pairs) => {
      for (const [key, value] of pairs) localStorage.setItem(key, value);
    },
    [...entries],
  );
  await page.locator('#open-rally').click();
  await page.locator('#tank-rebuild').click();
  assert.equal(await page.locator('#tank-setup').inputValue(), 'touring');
  assert.match(await page.locator('#tank-marks').innerText(), /27/);
  await page.locator('#tank-setup').selectOption('traffic');
  await closeBook();
  await page.reload();
  await page.locator('#start:not([disabled])').waitFor();
  await page.locator('#open-rally').click();
  assert.equal(await page.locator('#tank-setup').inputValue(), 'traffic');
  assert.equal(await checkpoint(), original);
  assert.ok(await page.locator('#tank-rebuild').isHidden());
}
