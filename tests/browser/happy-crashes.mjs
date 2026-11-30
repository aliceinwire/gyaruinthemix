import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { TRAFFIC } from '../../src/games/happy/traffic.js';

async function playerCenter(page) {
  return page.locator('#happy-road').evaluate((canvas) => {
    const pixels = canvas.getContext('2d').getImageData(40, 244, 240, 20).data;
    let count = 0,
      sum = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] > 170 && pixels[i + 1] < 110 && pixels[i + 2] > 70) {
        sum += 40 + ((i / 4) % 240);
        count++;
      }
    if (count < 8) throw new Error('Player car was not found after recovery');
    return sum / count;
  });
}

export async function checkHappyCrashes(page, { output, width }) {
  await page.locator('#language').selectOption('en');
  if (width === 1440) {
    await page.locator('#restart').click();
    const lane = TRAFFIC[0].lane;
    if (lane) {
      const key = lane < 0 ? 'ArrowLeft' : 'ArrowRight';
      await page.keyboard.down(key);
      await page.waitForTimeout(350);
      await page.keyboard.up(key);
    }
    await page.waitForFunction(
      () => Number(document.querySelector('#health').value) < 95,
    );
    assert.equal(await page.locator('#overlay').isVisible(), false);
    assert.ok(
      Number(await page.locator('#health').getAttribute('value')) >= 70,
    );
    await page.screenshot({
      path: resolve(output, 'contact.png'),
      fullPage: true,
    });
    await page.locator('#pause').click();
  }
  await page.locator('#restart').click();
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() =>
    document.querySelector('#road-message').textContent.includes('Rollover'),
  );
  assert.equal(
    await page.locator('#drive-controls').evaluate((el) => el.inert),
    true,
  );
  const progress = await page
    .locator('#journey-progress')
    .evaluate((el) => Number(el.value));
  // Repeated steering and boost presses during the crash must not carry over.
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('Space');
  await page.waitForTimeout(350);
  await page.screenshot({
    path: resolve(output, `${width}-rollover.png`),
    fullPage: true,
  });
  await page.locator('#pause').click();
  await page.waitForTimeout(120);
  const frozen = await page
    .locator('#happy-road')
    .evaluate((el) => el.toDataURL());
  await page.waitForTimeout(180);
  assert.equal(
    await page.locator('#happy-road').evaluate((el) => el.toDataURL()),
    frozen,
  );
  await page.locator('#continue').click();
  await page.waitForFunction(
    () => !document.querySelector('#drive-controls').inert,
  );
  await page.waitForTimeout(180);
  assert.ok(
    Math.abs((await playerCenter(page)) - 160) < 18,
    'The car respawns in the middle',
  );
  assert.ok(
    (await page.locator('#boost').evaluate((el) => Number(el.value))) > 98,
    'Held boost is cleared',
  );
  assert.ok(
    (await page
      .locator('#journey-progress')
      .evaluate((el) => Number(el.value))) >= progress,
  );
  assert.equal(await page.locator('#overlay').isVisible(), false);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('Space');
  const centre = await playerCenter(page);
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(180);
  await page.keyboard.up('ArrowLeft');
  await page.waitForTimeout(180);
  assert.ok(
    (await playerCenter(page)) < centre - 15,
    'Fresh input works after recovery',
  );
  await page.locator('#pause').click();
  await page.locator('#language').selectOption('ja');
  console.log(
    `PASS Happy contact and automatic rollover recovery at ${width}px`,
  );
}
