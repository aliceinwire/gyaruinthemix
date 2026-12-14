import assert from 'node:assert/strict';
import { SCENES } from '../../src/games/happy/itinerary.js';

export async function checkHappyClub(page) {
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#start:enabled').waitFor();
  await page.locator('#control-mode').selectOption('gestures');
  await page.locator('#language').selectOption('en');
  const garage = page.locator('#garage-dialog');
  const choose = (id) => garage.locator('[data-mode="' + id + '"]').click();
  await page.locator('#open-garage').click();
  assert.equal(
    await garage.locator('#club').getAttribute('data-selected'),
    'tour',
  );
  for (const id of ['team', 'pit', 'meet', 'project', 'series', 'show']) {
    await choose(id);
    assert.ok(await garage.locator('#club-title').innerText());
    assert.equal(
      await garage.locator('#club-project-art').isVisible(),
      id === 'project',
    );
    assert.ok(
      await garage.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    if (id === 'series') {
      assert.equal(await garage.locator('#club-order li').count(), 8);
      assert.equal(
        await garage.locator('[data-entry=player]').innerText(),
        'P8',
      );
    }
  }
  await garage.locator('[data-action=truck]').click();
  await garage.locator('#garage-drive').click();
  const cue = page.locator('#chain-cue');
  await page.clock.runFor(2000);
  assert.match(await cue.innerText(), /Ramp.*Right/);
  const touch = await page.context().newCDPSession(page);
  const send = (type, touchPoints = []) =>
    touch.send('Input.dispatchTouchEvent', { type, touchPoints });
  async function changeLane(offset) {
    const box = await page.locator('#happy-road').boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await send('touchStart', [{ x, y }]);
    await send('touchMove', [{ x: x + offset, y }]);
    await send('touchEnd');
  }
  try {
    await changeLane(55);
    await page.clock.runFor(3500);
    assert.match(await cue.innerText(), /Land.*Right/);
    await page.clock.runFor(1600);
    assert.match(await cue.innerText(), /Clean landing/);
    await page.locator('#pause').click();
    await page.locator('#open-garage').click();
    await choose('series');
    assert.match(
      await garage.locator('#club-note').innerText(),
      /Stunts.*next city/,
    );
    await garage.locator('#garage-drive').click();
    assert.match(await cue.innerText(), /Clean landing/);
    // Return to the through lane before the Chiba exit.
    await page.clock.runFor(1450);
    await changeLane(-55);
  } finally {
    await touch.detach();
  }
  for (
    let i = 0;
    i < 46 && (await page.locator('#city').innerText()) === 'NAKANO';
    i++
  )
    await page.clock.runFor(250);
  assert.equal(await page.locator('#city').innerText(), 'SHINJUKU');
  assert.match(
    await page.locator('#garage-reward').innerText(),
    /Stunt truck.*1\/3/,
  );
  assert.match(await cue.innerText(), /^P[1-8].*CHOFU/);
  await page.reload();
  await page.locator('#start:enabled').waitFor();
  await page.locator('#open-garage').click();
  assert.equal(
    await garage.locator('#club').getAttribute('data-selected'),
    'series',
  );

  // A matching regional goal must not trap the player in League.
  await garage.locator('form button').click();
  await page.locator('#control-mode').selectOption('buttons');
  await page.locator('#start').click();
  const progress = () =>
    page.locator('#journey-progress').evaluate((el) => el.value);
  for (let i = 0; i < 100 && (await progress()) < SCENES[0].end - 3.8; i++)
    await page.clock.runFor(200);
  assert.match(await cue.innerText(), /Rin ↑ SHINJUKU \+1/);
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(350);
  await page.keyboard.up('ArrowRight');
  for (const [city, mode, next] of [
    ['CHIBA', 'League', 'show'],
    ['MITO', 'Stunts', 'tour'],
  ]) {
    for (
      let i = 0;
      i < 100 && (await page.locator('#city').innerText()) !== city;
      i++
    )
      await page.clock.runFor(200);
    assert.equal(await page.locator('#city').innerText(), city);
    await page.locator('#pause').click();
    await page.locator('#open-garage').click();
    await choose(next);
    assert.equal(
      await garage.locator('#club').getAttribute('data-selected'),
      next,
    );
    assert.match(
      await garage.locator('#club-note').innerText(),
      new RegExp(mode + '.*next city'),
    );
    await garage.locator('#garage-drive').click();
  }
}
