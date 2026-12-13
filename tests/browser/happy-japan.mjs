import assert from 'node:assert/strict';
import { chapters, createJapan } from '../../src/games/happy/japan.js';

export async function checkHappyJapan(page) {
  const q = (id) => page.locator('#' + id);
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#start:enabled').waitFor();
  await q('language').selectOption('en');
  await q('start').click();
  await page.clock.runFor(100);
  await q('pause').click();
  const journey = () =>
    page.evaluate(() => localStorage.getItem('gyaruinthemix.happy.journey.v1'));
  const classic = await journey();
  assert.ok(classic);

  await q('jp-open').click();
  assert.equal(await page.locator('#jp-region option').count(), 9);
  await q('jp-banner').evaluate((img) => img.decode());
  const banners = new Set();
  const stickers = new Set();
  for (const region of chapters) {
    await q('jp-region').selectOption(region);
    banners.add(
      await q('jp-banner').evaluate(
        (img) => getComputedStyle(img).objectPosition,
      ),
    );
    const icons = await page
      .locator('#jp-goals canvas')
      .evaluateAll((nodes) => nodes.map((c) => c.toDataURL()));
    assert.equal(icons.length, 3);
    icons.forEach((icon) => stickers.add(icon));
  }
  assert.equal(banners.size, 9);
  assert.equal(stickers.size, 27);
  await q('jp-records').click();
  assert.match(await q('jp-records').innerText(), /1\/9/);
  assert.equal(await page.locator('#jp-tracks button.locked').count(), 8);
  assert.match(
    await page.locator('#jp-tracks button:not(.locked)').innerText(),
    /Happy Retro Bounce Reactor/,
  );
  assert.doesNotMatch(await q('jp-tracks').innerText(), /Chrome Bounce Ritual/);
  await page.locator('[data-song=kansai]').click();
  assert.equal(await q('jp-mix').inputValue(), 'arinee');
  assert.match(
    await page.locator('#jp-mix option:checked').innerText(),
    /1\/3/,
  );
  assert.ok(await q('jp-play-set').isHidden());
  await q('jp-mix').selectOption('miki');
  assert.ok(await page.locator('#jp-dj canvas').isVisible());
  assert.ok(await q('jp-play-set').isHidden());
  await page.locator('[data-song=chubu]').click();
  assert.equal(await q('jp-region').inputValue(), 'chubu');
  assert.equal(await journey(), classic);
  await q('jp-album').click();
  assert.ok(await q('jp-empty').isVisible());
  await q('jp-plan').click();
  await q('jp-region').selectOption('hokkaido');
  assert.ok(await q('jp-hub').isHidden());
  await page.locator('[name=jp-goal][value="1"]').click();
  await q('jp-start').click();
  await page.clock.runFor(2200);
  assert.equal(await q('city').innerText(), 'HAKODATE');
  assert.match(await q('route-heading').textContent(), /Hokkaido.*WAKKANAI/);
  assert.match(await q('route-goal').textContent(), /three cities/);
  assert.match(await q('chain-cue').innerText(), /Ramp.*Right/);
  await q('pause').click();
  assert.match(await q('overlay-copy').innerText(), /three cities/);
  await q('jp-open').click();
  await q('jp-start').click();
  assert.ok(await q('jp-confirm').isVisible());
  await q('jp-back').click();
  await q('jp-resume').click();
  await page.clock.runFor(100);
  assert.match(await q('chain-cue').innerText(), /Ramp.*Right/);
  await q('pause').click();
  // A returning player can depart from the last road of a cleared region.
  await page.evaluate(() =>
    localStorage.setItem('gyaruinthemix.happy.japan.v1.garage.hokkaido', '1'),
  );
  await q('open-garage').click();
  await q('jp-garage').click();
  await q('jp-hub').selectOption('3');
  await page.locator('[name=jp-goal][value="0"]').click();
  await q('jp-start').click();
  await q('jp-replace').click();
  await page.clock.runFor(21000);
  assert.equal(await q('city').innerText(), 'WAKKANAI');
  assert.equal(await q('jp-achievement').innerText(), 'First light');
  await q('jp-show').click();
  assert.ok(await q('jp-postcard').isVisible());
  const savedCar = await page.evaluate(() =>
    JSON.parse(
      localStorage.getItem('gyaruinthemix.happy.japan.v1.photo.hokkaido.0'),
    ),
  );
  assert.equal(savedCar.id, 'roadster');
  assert.match(await q('jp-radio').innerText(), /ちゃな/);
  await page.locator('#jp-radio button').click();
  assert.match(await q('jp-radio').innerText(), /ありねぇ/);
  assert.match(await q('jp-radio').innerText(), /Miki · 1\/3/);
  assert.doesNotMatch(await q('jp-radio').innerText(), /Chrome Floor Magnet/);
  await page.locator('#jp-radio button').click();
  assert.equal(await q('jp-mix').inputValue(), 'miki');
  assert.ok(await page.locator('[data-song=hokkaido]').isDisabled());
  assert.ok(await page.locator('[data-song=chubu]').isEnabled());
  assert.ok(
    await q('jp-dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await page.locator('#jp-dialog form button').click();
  await q('jp-next').click();
  assert.equal(await q('jp-region').inputValue(), 'chubu');
  assert.match(await q('jp-progress').innerText(), /1\/47/);
  await q('jp-extra').selectOption('hokkaido-1');
  assert.match(await q('jp-away-hint').innerText(), /three cities/);
  await q('jp-start').click();
  await page.clock.runFor(2200);
  assert.equal(await q('city').innerText(), 'SHIZUOKA');
  assert.match(await q('chain-cue').innerText(), /Ramp/);
  assert.equal(await journey(), classic);
  await q('pause').click();
  await q('jp-open').click();
  await q('jp-original').click();
  await page.clock.runFor(100);
  assert.equal(await q('city').innerText(), 'NAKANO');
  assert.match(await q('route-heading').textContent(), /34 cities/);
  // Resuming in the upgraded car moves this drive to the tuned leaderboard.
  const resumed = await journey();
  assert.deepEqual(JSON.parse(resumed), {
    ...JSON.parse(classic),
    tuned: true,
  });

  // Resume the last crossing with eight regions complete and the stereo off.
  const data = {};
  const db = {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
  const japan = createJapan(db);
  for (const id of chapters)
    if (id !== 'okinawa')
      db.setItem('gyaruinthemix.happy.japan.v1.garage.' + id, '1');
  const trip = japan.open({ region: 'okinawa', goal: 2 });
  trip.checkpoint = 2;
  trip.ledger.cities = [null, null];
  japan.save(trip);
  await page.evaluate((data) => {
    for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
  }, data);
  await page.reload();
  await page.locator('#start:enabled').waitFor();
  await q('language').selectOption('ja');
  await q('jp-open').click();
  await q('jp-album').click();
  assert.equal(
    await page.locator('#jp-ending option[value=tokyo-0]').count(),
    0,
  );
  await q('jp-plan').click();
  await q('jp-resume').click();
  assert.equal(await q('city').innerText(), 'NAHA');
  for (let i = 0; i < 27 && !(await q('jp-skip').isVisible()); i++)
    await page.clock.runFor(1000);
  await q('jp-skip').click();
  await page.clock.runFor(23000);
  if (await q('retry-checkpoint').isVisible()) {
    await q('retry-checkpoint').click();
    await page.clock.runFor(21000);
  }
  assert.equal(await q('city').innerText(), 'ISHIGAKI');
  assert.match(await q('jp-show').innerText(), /ただいま/);
  assert.match(await q('jp-reward').innerText(), /ラジオ \+2.*ちゃな/);
  await q('jp-reward').click();
  assert.equal(await q('jp-mix').inputValue(), 'chana');
  assert.match(await q('jp-tracks').innerText(), /おーりとーりギャル/);
  assert.match(await q('jp-records').innerText(), /7\/9/);
  await page.locator('#jp-dialog form button').click();
  await q('jp-show').click();
  assert.equal(await q('jp-ending').inputValue(), 'tokyo-0');
  await q('jp-ending').selectOption('okinawa-2');
  await page.locator('#jp-radio button').click();
  assert.match(await q('jp-radio').innerText(), /おーりとーりギャル/);
  assert.ok(await page.locator('#jp-radio button').isDisabled());
  await page.reload();
  await page.locator('#start:enabled').waitFor();
  await q('jp-open').click();
  assert.ok(await q('jp-resume').isHidden());
  await q('jp-album').click();
  assert.equal(await q('jp-ending').inputValue(), 'tokyo-0');
  assert.equal(await journey(), resumed);
}
