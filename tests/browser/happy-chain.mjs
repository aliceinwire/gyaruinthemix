import assert from 'node:assert/strict';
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
  const image = () =>
    page
      .locator('[data-car-art="roadster"]')
      .evaluate((art) => art.toDataURL());
  const previous = await image();
  await paint.selectOption('stock');
  assert.notEqual(await image(), previous);
  await page.locator('[name="garage-car"][value="sprint"]').check();
  assert.equal(
    await page.locator('[data-target="steering"] .earned').count(),
    1,
  );
}
