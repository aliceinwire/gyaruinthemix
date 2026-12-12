import assert from 'node:assert/strict';
import { cityNamed } from '../../src/games/happy/itinerary.js';
import { SAVE_KEY } from '../../src/games/happy/simulation.js';
import { citySave } from './happy-save.mjs';

export async function checkHappyMiki(page) {
  const cue = page.locator('#rival-cue');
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
    for (const bump of [false, true]) {
      await page.evaluate(
        ([key, save]) => {
          localStorage.clear();
          localStorage.setItem(key, JSON.stringify(save));
        },
        [SAVE_KEY, citySave(cityNamed('SHINJUKU').index)],
      );
      await page.reload();
      await page.locator('#resume:not([disabled])').waitFor();
      await page.locator('#language').selectOption('en');
      await page.locator('#control-mode').selectOption('gestures');
      await page.locator('#resume').click();
      await untilCue(/Follow Miki/);
      assert.ok(
        await page
          .locator('#rival-portrait')
          .evaluate((img) => img.naturalWidth > 0),
      );
      await swipe(1);
      await untilCue(/In Miki’s draft/);
      await untilCue(/Swipe left to pass/);
      assert.equal(
        await page.locator('#rival-draft').getAttribute('data-level'),
        '3',
      );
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
        await untilCue(/You passed Miki.*City wins 1\/3/);
      }
    }
  } finally {
    await touch.detach();
  }
}
