import assert from 'node:assert/strict';
import { createGarage } from '../../src/games/happy/garage.js';
import { createRally } from '../../src/games/happy/rally.js';
import { createTour } from '../../src/games/happy/tour.js';
import { citySave } from './happy-save.mjs';

export async function checkHappyWorkshop(page) {
  const entries = new Map();
  const keys = [];
  const storage = {
    get length() {
      return entries.size;
    },
    key: (i) => keys[i],
    getItem: (k) => entries.get(k) ?? null,
    setItem(k, v) {
      if (!entries.has(k)) keys.push(k);
      entries.set(k, v);
    },
  };
  const tour = createTour(storage);
  for (const city of ['SHIBUYA', 'HAKONE', 'NAGOYA', 'HIMEJI'])
    tour.burst(city);
  const garage = createGarage(storage, createRally(storage), tour);
  garage.select('comet');
  const { build } = garage.state();
  for (let i = 0; i < 648; i++) garage.clear(build, 'tour', i);
  for (let i = 0; i < 100; i++)
    assert.ok(
      garage.fitPart('comet', 'engine', 'superEight', garage.state().shop),
    );
  const prefix = 'gyaruinthemix.happy.';
  entries.set(prefix + 'journey.v1', JSON.stringify(citySave(1)));
  entries.set(prefix + 'language', 'en');
  entries.set(prefix + 'controls', 'buttons');
  entries.set('store-preference', 'keep');
  await page.evaluate(
    (pairs) => {
      localStorage.clear();
      for (const [k, v] of pairs) localStorage.setItem(k, v);
    },
    [...entries],
  );
  await page.reload();
  const locator = (selector) => page.locator(selector);
  const current = locator('#engine-current');
  const item = (id) => locator('[data-item="' + id + '"]');
  const slot = (key) => locator('[data-slot="' + key + '"]');
  const reveal = async () => {
    const title = locator('#garage-reset-trigger');
    await title.click({ clickCount: 4 });
    assert.ok(await locator('#hard-reset').isHidden());
    await title.click();
    await locator('#hard-reset').click();
    await locator('#reset-dialog').waitFor();
    assert.ok(
      await locator('#reset-cancel').evaluate(
        (button) => document.activeElement === button,
      ),
    );
  };

  await locator('#start:enabled').waitFor();
  await locator('#open-garage').click();
  await locator('#engine-shop summary').click();
  assert.equal(await locator('[data-engine]').count(), 6);
  assert.match(await current.innerText(), /599\.1 \/ 699/);
  assert.match(await item('superEight').innerText(), /99\/100/);
  for (const [engine, price] of [
    ['i6', 70],
    ['v6', 120],
    ['v8', 200],
    ['twinTurbo', 270],
  ]) {
    assert.ok((await item(engine).innerText()).includes(price + ' pt'));
    assert.ok(await item(engine).locator('button').isDisabled());
  }
  await slot('gearbox').click();
  assert.match(await item('topSpeed').innerText(), /838\.7 \/ 978\.6 km\/h/);
  assert.match(await item('topSpeed').innerText(), /\+40%/);
  await item('topSpeed').locator('button').click();
  await current.filter({ hasText: '838.7 / 978.6' }).waitFor();
  await slot('engine').click();
  assert.match(
    await item('superEight').innerText(),
    /\+1\.3 \/ \+1\.4 next level/,
  );
  await item('superEight').locator('button').click();
  await current.filter({ hasText: '840 / 980' }).waitFor();
  assert.match(await item('superEight').innerText(), /100\/100/);
  assert.ok(await item('superEight').locator('button').isDisabled());
  await slot('brakeKit').click();
  await item('ceramic').locator('button').click();
  await slot('brakeKit').filter({ hasText: 'Carbon ceramic' }).waitFor();
  assert.ok(
    await locator('#garage-dialog').evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1,
    ),
  );
  await page.reload();
  await locator('#start:enabled').waitFor();
  await locator('#open-garage').click();
  assert.match(await current.innerText(), /840 \/ 980/);
  assert.match(await slot('brakeKit').textContent(), /Carbon ceramic/);
  const saved = await page.evaluate(() => ({ ...localStorage }));
  await reveal();
  await locator('#reset-cancel').click();
  await locator('#hard-reset').waitFor({ state: 'hidden' });
  assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), saved);

  const other = await page.context().newPage();
  try {
    await other.goto(page.url());
    await other.locator('#start:enabled').waitFor();
    await reveal();
    const refreshed = [page, other].map((tab) =>
      tab.waitForEvent('domcontentloaded'),
    );
    await locator('#reset-confirm').click();
    await Promise.all(refreshed);
    for (const tab of [page, other]) {
      await tab.locator('#start:enabled').waitFor();
      assert.ok(await tab.locator('#resume').isHidden());
      await tab.locator('#open-garage').click();
      assert.equal(await tab.locator('#engine-points').innerText(), '0 pt');
      assert.ok(
        await tab.locator('[name="garage-car"][value="comet"]').isDisabled(),
      );
      assert.match(
        await tab.locator('#engine-current').innerText(),
        /340 \/ 425/,
      );
      assert.ok(await tab.locator('#hard-reset').isHidden());
    }
    const remaining = await page.evaluate(() => ({ ...localStorage }));
    assert.equal(remaining['store-preference'], 'keep');
    const keys = Object.keys(remaining).filter((k) => k.startsWith(prefix));
    assert.deepEqual(keys.sort(), [prefix + 'controls', prefix + 'language']);
    assert.equal(remaining[prefix + 'language'], 'en');
    assert.equal(remaining[prefix + 'controls'], 'buttons');
  } finally {
    await other.close();
  }
}
