import assert from 'node:assert/strict';
import { createGarage } from '../../src/games/happy/garage.js';
import { cityNamed } from '../../src/games/happy/itinerary.js';
import { SAVE_KEY } from '../../src/games/happy/simulation.js';
import { createTour } from '../../src/games/happy/tour.js';
import { citySave } from './happy-save.mjs';

export async function checkHappyMiki(page) {
  const cue = page.locator('#rival-cue');
  const meter = page.locator('#rival-draft');
  const road = page.locator('#happy-road');
  const touch = await page.context().newCDPSession(page);
  const send = (type, touchPoints = []) =>
    touch.send('Input.dispatchTouchEvent', { type, touchPoints });
  async function untilCue(pattern) {
    for (let i = 0; i < 120; i++) {
      if ((await cue.isVisible()) && pattern.test(await cue.innerText()))
        return;
      await page.clock.runFor(100);
    }
    assert.fail(
      'Missing ' + pattern + ', last call: ' + (await cue.innerText()),
    );
  }
  async function swipe(direction) {
    const box = await road.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await send('touchStart', [{ x, y }]);
    await send('touchMove', [{ x: x + direction * 50, y }]);
    await send('touchEnd');
  }
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  try {
    const rewards = [/Line learned/, /Gap preview unlocked/, /Paint unlocked/];
    for (const [wins, bump] of [
      [0, false],
      [0, true],
      [1, false],
      [2, false],
    ]) {
      const entries = new Map([
        [SAVE_KEY, JSON.stringify(citySave(cityNamed('SHINJUKU').index))],
      ]);
      if (wins) {
        const storage = {
          getItem: (key) => entries.get(key),
          setItem: (key, value) => entries.set(key, value),
        };
        const tour = createTour(storage);
        const garage = createGarage(storage);
        for (const city of ['SHIBUYA', 'KAWASAKI'].slice(0, wins)) {
          tour.win(city, 'miki');
          garage.winRival('roadster', city, 'miki');
        }
        garage.preferRival('miki');
      }
      await page.evaluate(
        (pairs) => {
          localStorage.clear();
          for (const [key, value] of pairs) localStorage.setItem(key, value);
        },
        [...entries],
      );
      await page.reload();
      await page.locator('#resume:not([disabled])').waitFor();
      assert.equal(
        await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY),
        entries.get(SAVE_KEY),
        'leaving the previous drive must preserve the new Shinjuku save',
      );
      await page.locator('#language').selectOption('en');
      await page.locator('#control-mode').selectOption('gestures');
      await page.locator('#resume').click();
      await untilCue(wins ? /Miki holds right/ : /Follow Miki/);
      assert.ok(
        await page
          .locator('#rival-portrait')
          .evaluate((img) => img.naturalWidth > 0),
      );
      await swipe(1);
      if (wins === 2) {
        await untilCue(/Hold.*Left gap/i);
        assert.doesNotMatch(await cue.innerText(), /Swipe|←|→/);
        assert.match(await meter.getAttribute('data-level'), /^[0-2]$/);
      } else await untilCue(/In Miki’s draft/);
      await untilCue(/Swipe left to pass/);
      assert.equal(await meter.getAttribute('data-level'), '3');
      if (bump) {
        const health = await page.locator('#health').evaluate((el) => el.value);
        const box = await road.boundingBox();
        await send('touchStart', [
          { x: box.x + box.width / 2, y: box.y + box.height / 2 },
        ]);
        await untilCue(/Bumper hit/);
        await send('touchEnd');
        assert.ok(
          (await page.locator('#health').evaluate((el) => el.value)) < health,
        );
      } else {
        await swipe(-1);
        await untilCue(/Slingshot/);
        await untilCue(
          new RegExp('You passed Miki.*City wins ' + (wins + 1) + '/3'),
        );
        assert.match(
          await page.locator('#chain-cue').innerText(),
          rewards[wins],
        );
      }
    }
  } finally {
    await touch.detach();
  }
}
