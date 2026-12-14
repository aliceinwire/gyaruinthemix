import assert from 'node:assert/strict';
import { resolve } from 'node:path';

// Send native touch input so pointer capture, touch-action and cancellation
// are exercised along with the controller, rather than dispatching DOM events.
export async function checkHappyGestures(context, page, { output, width }) {
  const touch = await context.newCDPSession(page);
  const send = (type, points = []) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((p) => ({ force: 0.5, ...p })),
    });
  const guide = page.locator('#gesture-guide');
  const boosting = () =>
    guide.evaluate((el) => el.classList.contains('boosting'));
  const fuel = () => page.locator('#boost').evaluate((el) => Number(el.value));
  const carCenter = () =>
    page.locator('#happy-road').evaluate((canvas) => {
      const pixels = canvas
        .getContext('2d')
        .getImageData(40, 244, 240, 20).data;
      let sum = 0,
        count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const [r, g, b] = pixels.slice(i, i + 3);
        if (r > 170 && g < 110 && b > 70) {
          sum += 40 + ((i / 4) % 240);
          count++;
        }
      }
      if (count < 8) throw new Error('Player car was not found');
      return sum / count;
    });
  try {
    await page.getByLabel('操作', { exact: true }).selectOption('gestures');
    assert.equal(await page.locator('#drive-controls').isVisible(), false);
    assert.equal(await guide.isVisible(), true);
    const resume = page.locator('#continue');
    const resumeBox = await resume.boundingBox();
    await page.locator('#restart').click();
    await page.waitForTimeout(120);
    const box = await page.locator('#happy-road').boundingBox();
    const origin = {
      id: 1,
      x: box.x + box.width * 0.52,
      y: box.y + box.height * 0.6,
    };
    const distance = Math.max(32, Math.min(64, box.width * 0.12)) + 8;
    const left = { ...origin, x: origin.x - distance };
    assert.equal(
      await page
        .locator('#happy-road')
        .evaluate((el) => getComputedStyle(el).touchAction),
      'none',
    );
    const center = await carCenter();
    await send('touchStart', [origin]);
    await send('touchMove', [left]);
    await send('touchEnd');
    await page.waitForTimeout(600);
    const leftCenter = await carCenter();
    assert.ok(leftCenter < center - 24, 'A real left swipe moves the car left');
    assert.equal(await boosting(), false);

    const before = await fuel();
    await send('touchStart', [origin]);
    await page.waitForFunction(() =>
      document.querySelector('#gesture-guide').classList.contains('boosting'),
    );
    await page.waitForTimeout(180);
    assert.ok((await fuel()) < before - 2, 'Holding consumes boost');
    await send('touchMove', [{ ...origin, x: origin.x + distance }]);
    await page.waitForTimeout(600);
    assert.ok(
      (await carCenter()) > leftCenter + 24,
      'Steering remains available during boost',
    );
    assert.equal(await boosting(), true);
    await send('touchEnd');
    await page.waitForTimeout(140);
    assert.equal(await boosting(), false);
    const released = await fuel();
    await page.waitForTimeout(200);
    assert.ok((await fuel()) > released, 'Releasing stops boost consumption');

    await send('touchStart', [origin]);
    await send('touchMove', [{ ...origin, y: origin.y + distance }]);
    await page.waitForFunction(() =>
      document.querySelector('#gesture-guide').classList.contains('braking'),
    );
    assert.equal(await boosting(), false);
    await send('touchEnd');
    await page.waitForFunction(
      () =>
        !document.querySelector('#gesture-guide').classList.contains('braking'),
    );

    await send('touchStart', [origin]);
    await page.waitForFunction(() =>
      document.querySelector('#gesture-guide').classList.contains('boosting'),
    );
    await send('touchCancel');
    await page.waitForTimeout(140);
    assert.equal(
      await boosting(),
      false,
      'Cancelled touches cannot leave boost held',
    );

    await send('touchStart', [origin]);
    await page.waitForFunction(() =>
      document.querySelector('#gesture-guide').classList.contains('boosting'),
    );
    const viewport = page.viewportSize();
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height + 1,
    });
    await page.setViewportSize(viewport);
    await send('touchEnd');
    await page.waitForTimeout(360);
    assert.equal(await boosting(), false, 'Resizing requires a fresh hold');

    // Two fingers can hold boost and change lanes independently.
    const second = { ...origin, id: 2, x: origin.x + distance };
    await send('touchStart', [origin]);
    await page.waitForFunction(() =>
      document.querySelector('#gesture-guide').classList.contains('boosting'),
    );
    await send('touchStart', [origin, second]);
    await send('touchMove', [origin, { ...second, x: second.x - distance }]);
    assert.equal(await boosting(), true);
    await send('touchEnd');

    // Hold the road at the position the resume button will occupy on pause.
    const x = resumeBox.x + resumeBox.width / 2;
    const y = resumeBox.y + resumeBox.height / 2;
    const overResume =
      x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height;
    await send('touchStart', [overResume ? { ...origin, x, y } : origin]);
    await page.waitForFunction(() =>
      document.querySelector('#gesture-guide').classList.contains('boosting'),
    );
    await page.locator('#pause').click();
    await send('touchEnd');
    assert.ok(
      await resume.isVisible(),
      'Releasing boost must leave the game paused',
    );
    await resume.click();
    await page.waitForTimeout(360);
    assert.equal(await boosting(), false, 'Resuming requires a fresh hold');

    await send('touchStart', [origin]);
    await page.waitForFunction(() =>
      document.querySelector('#gesture-guide').classList.contains('boosting'),
    );
    await page.locator('#control-mode').selectOption('buttons');
    await send('touchEnd');
    assert.equal(await page.locator('#drive-controls').isVisible(), true);
    assert.equal(await guide.isVisible(), false);
    await page.locator('#pause').click();
    await page.locator('#control-mode').selectOption('gestures');
    await page.reload();
    await page.waitForFunction(
      () => !document.querySelector('#start').disabled,
    );
    assert.equal(await page.locator('#control-mode').inputValue(), 'gestures');
    assert.equal(await page.locator('#drive-controls').isVisible(), false);
    await page.locator('#start').click();
    await page.waitForTimeout(360);
    assert.equal(
      await boosting(),
      false,
      'Reloading restores the preference, not a held touch',
    );
    for (const language of ['ja', 'en', 'it']) {
      await page.locator('#language').selectOption(language);
      assert.equal(
        await guide.evaluate((el) => {
          const box = el.getBoundingClientRect();
          return (
            box.bottom <= innerHeight + 2 &&
            document.documentElement.scrollWidth <= innerWidth
          );
        }),
        true,
        `The ${language} gesture guide fits the game viewport`,
      );
    }
    await page.locator('#language').selectOption('ja');
    await page.screenshot({
      path: resolve(output, `${width}-gestures.png`),
      fullPage: true,
    });
    await page.locator('#pause').click();
    await page.locator('#control-mode').selectOption('buttons');
    console.log(`PASS Happy touch gestures at ${width}px`);
  } finally {
    await touch.detach();
  }
}
