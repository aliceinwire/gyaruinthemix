import assert from 'node:assert/strict';
import { SCENES } from '../../src/games/happy/itinerary.js';

export async function checkHappyClub(page) {
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('gyaruinthemix.happy.club.v1.selected', 'pit');
    localStorage.setItem('gyaruinthemix.happy.club.v1.show.style', 'echo');
  });
  await page.reload();
  await page.locator('#start:enabled').waitFor();
  await page.locator('#control-mode').selectOption('gestures');
  await page.locator('#language').selectOption('en');
  const garage = page.locator('#garage-dialog');
  await page.locator('#open-garage').click();
  assert.equal(await garage.locator('[data-mode]').count(), 0);
  assert.match(
    await garage.locator('.tour-guide').innerText(),
    /pink hearts.*gold.*jump.*rivals/i,
  );
  assert.ok(await garage.locator('#garage-drive').isVisible());
  await garage.locator('#club summary').click();
  assert.equal(await garage.locator('#club-order li').count(), 8);
  await garage.locator('#open-restoration').click();
  assert.ok(await garage.locator('#restoration').isVisible());
  assert.ok(await garage.locator('#tank-buy').isDisabled());
  assert.equal(await garage.locator('[data-entry=player]').innerText(), 'P8');
  assert.ok(
    await garage.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  assert.equal(
    await garage.locator('[data-action=truck], [data-action=Relay]').count(),
    0,
  );
  await garage.locator('#garage-drive').click();
  const cue = page.locator('#chain-cue');
  await page.clock.runFor(2000);
  assert.match(await cue.innerText(), /Ramp.*Right/);
  let touch = await page.context().newCDPSession(page);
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
    assert.equal(await garage.locator('[data-mode]').count(), 0);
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
    /Single ramp.*1\/3/,
  );
  // Continue through the same junction. Miki should start a normal duel.
  for (
    let i = 0;
    i < 90 && !(await page.locator('#rival-call').isVisible());
    i++
  )
    await page.clock.runFor(200);
  assert.ok(await page.locator('#rival-call').isVisible());
  assert.equal(
    await page.locator('#rival-portrait').getAttribute('alt'),
    'Miki',
  );
  await page.reload();
  await page.locator('#start:enabled').waitFor();
  await page.locator('#open-garage').click();
  await garage.locator('#club summary').click();
  assert.match(
    await garage.locator('#club-progress').innerText(),
    /Extra landing lanes.*1\/3/,
  );
  await garage.locator('form button').click();
  await page.locator('#control-mode').selectOption('gestures');
  await page.locator('#start').click();
  const progress = () =>
    page.locator('#journey-progress').evaluate((el) => el.value);
  const advance = async (time) => {
    for (let i = 0; i < 100 && (await progress()) < time; i++)
      await page.clock.runFor(100);
    assert.ok((await progress()) >= time);
  };
  await advance(3.05);
  assert.match(await cue.innerText(), /Gold heart.*Left/);
  touch = await page.context().newCDPSession(page);
  try {
    await changeLane(-55);
    await advance(4.65);
    assert.equal(await page.locator('#combo').innerText(), '×2');
    await changeLane(55);
    await advance(SCENES[0].end - 3.8);
    await changeLane(55);
    await advance(SCENES[0].end - 1.65);
    await changeLane(-55);
  } finally {
    await touch.detach();
  }
  for (const city of ['CHIBA', 'MITO']) {
    for (
      let i = 0;
      i < 250 && (await page.locator('#city').innerText()) !== city;
      i++
    )
      await page.clock.runFor(200);
    assert.equal(await page.locator('#city').innerText(), city);
    await page.locator('#pause').click();
    await page.locator('#open-garage').click();
    assert.equal(await garage.locator('[data-mode]').count(), 0);
    assert.equal(await garage.locator('#club-order li').count(), 8);
    await garage.locator('#garage-drive').click();
    assert.ok(await page.locator('#overlay').isHidden());
  }
}
