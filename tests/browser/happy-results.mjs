import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { SCENES, cityNamed } from '../../src/games/happy/itinerary.js';
import { citySave } from './happy-save.mjs';
import { formatDuration } from '../../src/games/happy/results.js';

export async function checkHappyResults(context, page, { output }) {
  const number = (id) =>
    page.locator(`#${id}`).evaluate((el) => Number(el.value));
  const progress = () => number('journey-progress');
  const control = () => page.locator('body').getAttribute('data-control');
  const phase = () => page.locator('body').getAttribute('data-ending');
  const advanceUntil = async (condition, limit) => {
    for (let advanced = 0; advanced <= limit; advanced += 200) {
      if (await condition()) return;
      await page.clock.runFor(200);
    }
    throw new Error(`Game state did not arrive within ${limit}ms`);
  };
  const loadCity = async (checkpoint) => {
    await page.evaluate(
      (save) =>
        localStorage.setItem(
          'gyaruinthemix.happy.journey.v1',
          JSON.stringify(save),
        ),
      citySave(checkpoint),
    );
    await page.reload();
    await page.locator('#start:not([disabled])').waitFor();
    await page.locator('#control-mode').selectOption('buttons');
    await page.locator('#resume').click();
    await page.clock.runFor(200);
  };
  const url = page.url();
  await page.goto('about:blank');
  await page.clock.install({ time: new Date('2026-11-30T00:00:00Z') });
  await page.goto(url);
  await page.locator('#start:not([disabled])').waitFor();
  await loadCity(0);
  assert.equal(await page.locator('#result-share').isVisible(), false);
  assert.equal(await page.locator('#ending-share').isVisible(), false);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await advanceUntil(() => progress().then((p) => p >= SCENES[0].end), 25000);
  assert.equal(await page.locator('#checkpoint-result').isVisible(), true);
  assert.match(await page.locator('#checkpoint-city').innerText(), /NAKANO/);
  assert.ok(
    Number(
      (await page.locator('#checkpoint-score').innerText()).replaceAll(',', ''),
    ) >= 300,
  );
  assert.match(
    await page.locator('#checkpoint-time').innerText(),
    /^00:1[0-9]\./,
  );
  await page.locator('#pause').click();
  assert.equal(await page.locator('#result-share').isVisible(), false);
  const frozen = await progress();
  await page.clock.runFor(1000);
  assert.equal(await progress(), frozen);
  await page.screenshot({ path: resolve(output, 'city-checkpoint.png') });

  await loadCity(cityNamed('KAGOSHIMA').index);
  assert.equal(await control(), 'car', 'The straight harbour road is playable');
  assert.equal(
    await page.locator('#drive-controls').evaluate((el) => el.inert),
    false,
  );
  await page.keyboard.down('ArrowLeft');
  await page.clock.runFor(180);
  await page.keyboard.up('ArrowLeft');
  await advanceUntil(() => control().then((c) => c === 'automatic'), 36000);
  assert.equal(
    await page.locator('#drive-controls').evaluate((el) => el.inert),
    true,
    'Walking to the helm is automatic',
  );
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('Space');
  await advanceUntil(() => control().then((c) => c === 'boat'), 16000);
  await page.clock.runFor(200);
  assert.ok((await number('boost')) > 99, 'Cutscene input does not carry over');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('Space');
  await page.locator('#control-mode').selectOption('gestures');
  const touch = await context.newCDPSession(page);
  try {
    const box = await page.locator('#happy-road').boundingBox();
    const point = {
      id: 1,
      x: box.x + box.width / 2,
      y: box.y + box.height * 0.6,
      force: 0.5,
    };
    const send = (type, points = []) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await send('touchStart', [point]);
    await page.clock.runFor(1000);
    assert.equal(
      await page
        .locator('#gesture-guide')
        .evaluate((el) => el.classList.contains('boosting')),
      true,
    );
    assert.ok((await number('boost')) < 90, 'Holding boosts the playable boat');
    const before = await page
      .locator('#happy-road')
      .evaluate((el) => el.toDataURL());
    await send('touchMove', [{ ...point, x: point.x + 80 }]);
    await page.clock.runFor(600);
    assert.notEqual(
      await page.locator('#happy-road').evaluate((el) => el.toDataURL()),
      before,
    );
    await send('touchEnd');
    await page.clock.runFor(200);
    await page.screenshot({ path: resolve(output, 'playable-boat.png') });
  } finally {
    await touch.detach();
  }
  await page.locator('#control-mode').selectOption('buttons');
  await advanceUntil(() => control().then((c) => c === 'automatic'), 20000);
  assert.equal(
    await page.locator('#drive-controls').evaluate((el) => el.inert),
    true,
  );
  await page.keyboard.down('Space');
  await advanceUntil(() => control().then((c) => c === 'car'), 20000);
  await page.clock.runFor(200);
  assert.ok(
    (await progress()) >= 671,
    'Control returns after unloading and the exit turn',
  );
  assert.ok((await number('boost')) > 99, 'Unloading clears held boost');
  await page.keyboard.up('Space');

  await loadCity(cityNamed('ISHIGAKI').index);
  await advanceUntil(() => phase().then((p) => p !== null), 40000);
  assert.equal(await page.locator('#overlay').isVisible(), false);
  assert.equal(await phase(), 'scene');
  assert.equal(await page.locator('#ending-actions').isVisible(), true);
  assert.equal(await page.locator('#drive-controls').isVisible(), false);
  assert.equal(
    await page.locator('#happy-road').evaluate((el) => el.width),
    1280,
  );
  const posePixels = () =>
    page
      .locator('#happy-road')
      .evaluate((canvas) =>
        Array.from(
          canvas.getContext('2d').getImageData(660, 480, 580, 95).data,
        ).join(','),
      );
  const pose = await posePixels();
  const score = await page.locator('#score').innerText();
  await page.locator('#ending-share').click();
  const share = page.locator('#score-share-dialog');
  assert.equal(await share.isVisible(), true);
  const save = share.locator('#save-score-card');
  await save.waitFor();
  const caption = await share.locator('#share-caption').inputValue();
  assert.ok(caption.includes(score));
  assert.ok(caption.includes('#HappyRetroBounceReactor'));
  const draft = new URL(
    await share.locator('#open-x-draft').getAttribute('href'),
  );
  assert.equal(draft.origin, 'https://x.com');
  assert.equal(
    draft.searchParams.get('text') + '\n' + draft.searchParams.get('url'),
    caption,
  );
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    save.click(),
  ]);
  assert.equal(
    download.suggestedFilename(),
    `happy-retro-score-${score.replaceAll(',', '')}.png`,
  );
  const png = await readFile(await download.path());
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 1280);
  assert.ok(png.readUInt32BE(20) > png.readUInt32BE(16));
  const card = share.locator('#score-card');
  assert.deepEqual(await card.evaluate((el) => [el.width, el.height]), [
    png.readUInt32BE(16),
    png.readUInt32BE(20),
  ]);
  assert.ok(
    await share
      .locator('#share-preview')
      .evaluate((el) => el.scrollHeight > el.clientHeight),
  );
  const sharedRows = (await share.locator('#score-splits').textContent())
    .split('\n')
    .slice(1);
  const beachCard = await card.evaluate((el) => el.toDataURL());
  assert.ok(
    await card.evaluate(async (canvas, encoded) => {
      const bytes = Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0));
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: 'image/png' }),
      );
      const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext(
        '2d',
      );
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const preview = canvas
        .getContext('2d')
        .getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels.every((value, index) => value === preview[index]);
    }, png.toString('base64')),
  );
  await page.keyboard.press('Escape');
  assert.equal(await share.isVisible(), false);
  await page.clock.runFor(2400);
  assert.equal(
    await phase(),
    'scene',
    'The final pose stays unobstructed first',
  );
  await page.clock.runFor(800);
  assert.equal(await phase(), 'cities');
  await page.clock.runFor(17000);
  await page.screenshot({ path: resolve(output, 'city-results-scroll.png') });
  await advanceUntil(() => phase().then((p) => p === 'gap'), 65000);
  await page.clock.runFor(1500);
  assert.equal(
    await phase(),
    'gap',
    'City rows clear before the total appears',
  );
  await page.clock.runFor(700);
  assert.equal(await phase(), 'total');
  assert.equal(
    await posePixels(),
    pose,
    'The beach pose stays intact behind the results',
  );
  assert.equal(
    await page.locator('#score').innerText(),
    score,
    'Results do not add play time or points',
  );
  await page.screenshot({ path: resolve(output, 'city-results-total.png') });
  await page.locator('#ending-results').click();
  await page.locator('#result-share').click();
  await save.waitFor();
  assert.equal(await card.evaluate((el) => el.toDataURL()), beachCard);
  assert.equal(await share.locator('#share-caption').inputValue(), caption);
  await share.locator('form button').click();
  const rows = await page
    .locator('#city-results-rows tr')
    .evaluateAll((rows) =>
      rows.map((row) => [...row.cells].map((cell) => cell.textContent)),
    );
  assert.equal(rows.length, SCENES.length);
  assert.deepEqual(
    sharedRows,
    rows.map((row) => row.join(' / ')),
  );
  assert.deepEqual(
    rows.map((r) => r[0]),
    SCENES.map((s) => s.name),
  );
  assert.equal(
    rows.reduce((sum, r) => sum + Number(r[2].replaceAll(',', '')), 0),
    Number(score.replaceAll(',', '')),
  );
  const ledger = rows.reduce((sum, row) => {
    const [minutes, seconds] = row[1].split(':');
    return sum + Number(minutes) * 60 + Number(seconds);
  }, 0);
  assert.equal(
    await page.locator('#total-time').innerText(),
    formatDuration(ledger),
  );
  assert.ok(caption.includes(await page.locator('#total-time').innerText()));
  assert.ok(caption.includes(await page.locator('#total-score').innerText()));
  await page.locator('#replay-results').click();
  await page.clock.runFor(200);
  assert.equal(await phase(), 'scene');
  const roadWidth = () =>
    page.locator('#happy-road').evaluate((el) => el.width);
  assert.equal(await roadWidth(), 320, 'Replay includes the original drive-in');
  await page.locator('#ending-sunset').click();
  await page.clock.runFor(10000);
  assert.equal(await phase(), 'sunset');
  assert.equal(await roadWidth(), 1280);
  assert.equal(await page.locator('#overlay').isVisible(), false);
  await page.locator('#ending-restart').click();
  await page.clock.runFor(200);
  assert.equal(await page.locator('#city').innerText(), 'NAKANO');
  assert.ok((await progress()) < 1);
  assert.equal(
    await page.locator('#happy-road').evaluate((el) => el.width),
    320,
  );
  assert.equal(await page.locator('#ending-actions').isVisible(), false);
  assert.equal(await page.locator('#drive-controls').isVisible(), true);
  console.log(
    'PASS Happy city checkpoints, playable boats, automatic transfers and beach results',
  );
}
