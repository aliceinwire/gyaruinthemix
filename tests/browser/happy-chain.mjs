import assert from 'node:assert/strict';
import { cityNamed } from '../../src/games/happy/itinerary.js';
import { SAVE_KEY } from '../../src/games/happy/simulation.js';
import { citySave } from './happy-save.mjs';
import { createTour } from '../../src/games/happy/tour.js';
import { createRally } from '../../src/games/happy/rally.js';

export async function checkHappyChain(page) {
  const entries = new Map();
  const backing = {
    getItem: (key) => entries.get(key),
    setItem: (key, value) => entries.set(key, value),
  };
  const tour = createTour(backing);
  const rally = createRally(backing);
  rally.stamp('SHIBUYA');
  rally.stamp('CHOFU');
  for (const city of ['SHINJUKU', 'SHIBUYA', 'KAWASAKI'])
    tour.win(city, 'miki');
  await page.evaluate(
    (pairs) => {
      localStorage.clear();
      for (const [key, value] of pairs) localStorage.setItem(key, value);
    },
    [...entries],
  );
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await page.reload();
  await page.locator('#start:enabled').waitFor();
  await page.locator('#language').selectOption('en');
  await page.locator('#control-mode').selectOption('gestures');
  await page.locator('#start').click();
  const touch = await page.context().newCDPSession(page);
  const road = await page.locator('#happy-road').boundingBox();
  const strip = page.locator('#chain-strip');
  try {
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: road.x + road.width / 2, y: road.y + road.height / 2 },
      ],
    });
    for (
      let i = 0;
      i < 40 &&
      !(await strip.locator('#chain-cue').innerText()).includes('Linked burst');
      i++
    )
      await page.clock.runFor(200);
    assert.match(await strip.innerText(), /Linked burst/);
    assert.equal(await strip.locator('i.earned').count(), 5);
    const box = await strip.boundingBox();
    assert.ok(box.y + box.height <= road.y);
    const boost = () => page.locator('#boost').evaluate((el) => el.value);
    const charge = await boost();
    await page.clock.runFor(350);
    assert.ok((await boost()) >= charge);
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  } finally {
    await touch.detach();
  }
  await page.locator('#pause').click();
  await page.locator('#open-garage').click();
  assert.ok(await page.locator('[data-region="tokyo"].earned').isVisible());
  assert.match(
    await page.locator('#perfect-goal').innerText(),
    /Miki · Aya · Rin/,
  );
  const paint = page.locator('#garage-paint');
  assert.equal(await paint.inputValue(), 'miki');
  const preview = page.locator('#paint-preview');
  assert.ok(await preview.isVisible());
  const finish = () => preview.evaluate((canvas) => canvas.toDataURL());
  const hibiscus = await finish();
  const image = () =>
    page
      .locator('[data-car-art="roadster"]')
      .evaluate((art) => art.toDataURL());
  const previous = await image();
  await paint.selectOption('stock');
  const original = await finish();
  assert.notEqual(original, hibiscus);
  assert.notEqual(await image(), previous);
  await paint.selectOption('miki');
  assert.equal(await finish(), hibiscus);
  await paint.selectOption('stock');
  await page.locator('[name="garage-car"][value="sprint"]').check();
  assert.notEqual(await finish(), original);
  assert.equal(
    await page
      .locator('[data-target="steering"] meter')
      .evaluate((el) => el.value),
    1,
  );
  assert.equal(
    await page.locator('[data-part-progress="steering"]').innerText(),
    'Lv 1/100 · 1 pt',
  );

  const comet = page.locator('[name="garage-car"][value="comet"]');
  assert.ok(await comet.isDisabled());
  assert.match(await page.locator('#comet-goal').innerText(), /1\/4/);

  // Resume a first tour at the fourth region with a burst ready to release.
  const first = new Map();
  const profile = createTour({
    getItem: (key) => first.get(key),
    setItem: (key, v) => first.set(key, v),
  });
  for (const city of ['NAKANO', 'YOKOHAMA', 'NAGOYA']) profile.burst(city);
  const save = citySave(cityNamed('OTSU').index, {
    chain: { points: 5, count: 3 },
  });
  first.set(SAVE_KEY, JSON.stringify(save));
  await page.evaluate(
    (pairs) => {
      localStorage.clear();
      for (const [key, v] of pairs) localStorage.setItem(key, v);
    },
    [...first],
  );
  await page.reload();
  await page.locator('#resume:enabled').waitFor();
  await page.locator('#language').selectOption('en');
  await page.locator('#resume').click();
  await page.clock.runFor(500);
  await page.locator('#pause').click();
  assert.match(await strip.innerText(), /Kansai Comet unlocked/);
  await page.locator('#open-garage').click();
  assert.ok(await preview.isHidden());
  assert.ok(
    await page.locator('[name="garage-car"][value="sprint"]').isDisabled(),
  );
  assert.ok(
    await page.locator('[name="garage-car"][value="roadster"]').isChecked(),
  );
  assert.ok(await comet.isEnabled());
  const previews = await page
    .locator('[data-car-art]')
    .evaluateAll((arts) => arts.map((a) => a.toDataURL()));
  assert.equal(new Set(previews).size, 3);
  await comet.check();
  await page.locator('#garage-drive').click();
  assert.equal(await page.locator('#car-name').innerText(), 'Kansai Comet');
  assert.equal(await page.locator('#city').innerText(), 'OTSU');
  await page.reload();
  await page.locator('#resume:enabled').waitFor();
  await page.locator('#open-garage').click();
  assert.ok(await comet.isChecked());
  assert.ok(await page.locator('#comet-goal').isHidden());
}
