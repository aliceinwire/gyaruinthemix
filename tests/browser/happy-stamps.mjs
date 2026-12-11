import assert from 'node:assert/strict';
import { SAVE_KEY } from '../../src/games/happy/simulation.js';
import { cityNamed } from '../../src/games/happy/itinerary.js';
import { citySave } from './happy-save.mjs';

export async function checkHappyStamps(page) {
  const notice = page.locator('#stamp-notice');
  async function resumeCity(city) {
    await page.evaluate(
      ([key, save]) => localStorage.setItem(key, JSON.stringify(save)),
      [SAVE_KEY, citySave(cityNamed(city).index)],
    );
    await page.reload();
    await page.locator('#resume:not([disabled])').waitFor();
    await page.locator('#language').selectOption('en');
    await page.locator('#resume').click();
    assert.equal(await notice.isVisible(), false);
  }
  async function enter(city) {
    for (let i = 0; i < 110; i++) {
      if ((await page.locator('#city').textContent()) === city) return;
      await page.clock.runFor(250);
    }
    assert.fail('Did not reach ' + city);
  }
  await page.evaluate(() => {
    for (const city of ['NAKANO', 'SHINJUKU', 'SHIBUYA'])
      localStorage.removeItem('gyaruinthemix.happy.rally.v1.stamp.' + city);
  });
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await resumeCity('NAKANO');
  await enter('SHINJUKU');
  assert.equal(await notice.isVisible(), true);
  assert.match(await notice.innerText(), /New stamp\s+NAKANO/);
  const imageSource = () =>
    notice.locator('img').evaluate(async (img) => {
      await img.decode();
      return img.currentSrc;
    });
  assert.match(await imageSource(), /city-stamp\.gif$/);
  const badge = await notice.boundingBox();
  const road = await page.locator('#happy-road').boundingBox();
  assert.ok(
    badge.y + badge.height <= road.y ||
      badge.y >= road.y + road.height ||
      badge.x >= road.x + road.width ||
      badge.x + badge.width <= road.x,
    'The stamp leaves the whole driving canvas visible',
  );
  await page.clock.runFor(1200);
  assert.equal(await notice.isVisible(), true);
  await page.clock.runFor(1300);
  assert.equal(await notice.isVisible(), false);
  assert.match(
    await imageSource(),
    /city-stamp\.png$/,
    'Release the played GIF',
  );
  await enter('SHIBUYA');
  assert.equal(await notice.isVisible(), true);
  assert.match(await notice.innerText(), /New stamp\s+SHINJUKU/);
  assert.match(await imageSource(), /city-stamp\.gif$/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await resumeCity('SHIBUYA');
  await enter('KAWASAKI');
  assert.equal(await notice.isVisible(), true);
  assert.match(await notice.innerText(), /New stamp\s+SHIBUYA/);
  assert.match(await imageSource(), /city-stamp\.png$/);
  await resumeCity('NAKANO');
  await enter('SHINJUKU');
  assert.equal(await notice.isVisible(), false, 'The album already has Nakano');
}
