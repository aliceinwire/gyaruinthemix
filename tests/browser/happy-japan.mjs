import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chapters } from '../../src/games/happy/japan.js';
import { JAPAN_SCENES, SCENES } from '../../src/games/happy/itinerary.js';
import { SAVE_KEY } from '../../src/games/happy/simulation.js';
import { LEGS } from '../../src/games/happy/boat.js';
import { citySave } from './happy-save.mjs';

export async function checkHappyJapan(page) {
  const q = (id) => page.locator('#' + id);
  const chapter = (id) =>
    page.locator('#jp-chapters details[data-chapter="' + id + '"]');
  const journey = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  const progress = () => q('journey-progress').evaluate((el) => el.value);
  const advanceUntil = async (condition, limit = 25000) => {
    for (let ms = 0; ms < limit; ms += 200) {
      if (await condition()) return;
      await page.clock.runFor(200);
    }
    throw new Error('Drive stalled in ' + (await q('city').innerText()));
  };
  const reload = async () => {
    await page.reload();
    await page.locator('#start:enabled').waitFor();
  };
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await page.evaluate(() => localStorage.clear());
  await reload();
  await q('language').selectOption('en');
  await q('start').click();
  await page.clock.runFor(100);
  assert.equal(await q('city').innerText(), 'NAKANO');
  await q('pause').click();
  const original = await journey();
  assert.equal(original.checkpoint, 0);
  await q('jp-open').click();
  assert.equal(await q('jp-title').innerText(), 'Travel log');
  assert.equal(await page.locator('#jp-chapters details').count(), 9);
  assert.equal(
    await page
      .locator(
        '#jp-trips :is(select, input, button), #jp-start, #jp-resume, #jp-garage, #launch-trial',
      )
      .count(),
    0,
  );
  assert.match(await q('jp-progress').innerText(), /0\/47/);
  assert.match(await q('jp-regions').innerText(), /0\/9/);
  await q('jp-cities').click();
  assert.equal(await q('jp-city-count').innerText(), '0 / 815');
  assert.equal(await q('jp-prefecture').locator('option').count(), 47);
  await q('jp-search-city').fill('府中市');
  assert.equal(await q('jp-prefecture').innerText(), 'All Japan');
  const cities = q('jp-city-list').locator('button');
  assert.equal(await cities.count(), 2);
  await cities.filter({ hasText: 'HIROSHIMA' }).click();
  assert.match(await q('jp-directions').textContent(), /HIROSHIMA/);
  await q('jp-search-city').fill('Nishitokyo');
  assert.equal(await cities.count(), 1);
  assert.match(
    await q('jp-directions').textContent(),
    /SHINJUKU.*CHOFU.*INAGI/,
  );
  await q('jp-search-city').fill('13111');
  assert.equal(await cities.count(), 1);
  assert.match(
    await q('jp-directions').textContent(),
    /大田区.*SHIBUYA.*MEGURO/,
  );
  await q('jp-search-city').fill('');
  assert.equal(await q('jp-prefecture').inputValue(), 'Tokyo');
  await q('jp-prefecture').selectOption('Hokkaido');
  assert.equal(await cities.count(), 35);
  assert.ok(
    await q('jp-dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await q('jp-log').click();
  assert.deepEqual(await journey(), original);
  const banners = new Set();
  const stickers = new Set();
  for (const region of chapters) {
    const entry = chapter(region);
    banners.add(
      await entry.locator('.jp-banner').evaluate(async (img) => {
        await img.decode();
        return getComputedStyle(img).objectPosition;
      }),
    );
    assert.deepEqual(
      await entry.locator('.jp-stops li').allTextContents(),
      JAPAN_SCENES[region].map((s) => s.name),
    );
    const icons = await entry
      .locator('.jp-goals canvas')
      .evaluateAll((nodes) => nodes.map((c) => c.toDataURL()));
    assert.equal(icons.length, 3);
    icons.forEach((icon) => stickers.add(icon));
  }
  assert.equal(banners.size, 9);
  assert.equal(stickers.size, 27);
  assert.match(
    await chapter('kanto').locator('.jp-guide').textContent(),
    /NAKANO.*TOKYO.*CHIBA/,
  );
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
  assert.ok(
    await chapter('chubu').locator('[data-goal="0"]:focus').isVisible(),
  );
  assert.ok(
    await q('jp-dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await q('jp-album').click();
  assert.ok(await q('jp-empty').isVisible());
  await q('jp-log').click();
  await chapter('okinawa').locator('summary').click();
  await page.locator('#jp-dialog form button').click();
  assert.deepEqual(await journey(), original);
  await q('open-garage').click();
  await q('garage-drive').click();
  assert.equal(await q('city').innerText(), 'NAKANO');
  const gate = SCENES[0].end - 2;
  await advanceUntil(async () => (await progress()) >= gate + 0.25);
  assert.equal(await q('next-city').textContent(), 'SHINJUKU');
  await advanceUntil(async () => (await q('city').innerText()) !== 'NAKANO');
  assert.equal(await q('city').innerText(), 'SHINJUKU');

  // A second drive takes the right lane at the same junction.
  await reload();
  await q('control-mode').selectOption('buttons');
  await q('start').click();
  const start = await journey();
  await advanceUntil(async () => (await progress()) >= gate - 1.8);
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(350);
  await page.keyboard.up('ArrowRight');
  await advanceUntil(async () => (await progress()) >= gate + 0.25);
  assert.equal(await q('city').innerText(), 'NAKANO');
  assert.equal(await q('next-city').textContent(), 'TOKYO');
  assert.match(await q('live-status').textContent(), /TOKYO.*CHIBA/);
  const exit = await journey();
  assert.equal(exit.road.turn, 1);
  // Changing lanes after committing the exit must not change the destination
  // on a cold start, even before the first city has been recorded.
  await page.keyboard.down('ArrowLeft');
  await page.clock.runFor(400);
  await page.keyboard.up('ArrowLeft');
  await page.clock.runFor(1900);
  const automatic = await journey();
  assert.ok(automatic.road.progress > exit.road.progress);
  assert.ok(automatic.road.lane < 0.55);
  await q('pause').click();
  const pausedRoad = await journey();
  const pausedAt = await progress();
  const pausedPlace = await q('city-place').textContent();
  assert.ok(pausedRoad.road.progress > automatic.road.progress);
  assert.equal(pausedRoad.road.turn, 1);
  const savedPlace = 'Drive saved · ' + pausedPlace;
  assert.equal(await q('load-status').innerText(), savedPlace);
  await reload();
  assert.equal(await q('load-status').innerText(), savedPlace);
  assert.equal(await progress(), pausedAt);
  await q('resume').click();
  assert.equal(await progress(), pausedAt);
  assert.equal(await q('city-place').textContent(), pausedPlace);
  assert.equal(await q('next-city').textContent(), 'TOKYO');
  assert.deepEqual((await journey()).road, pausedRoad.road);
  await advanceUntil(async () => (await q('city').innerText()) !== 'NAKANO');
  assert.equal(await q('city').innerText(), 'TOKYO');
  assert.equal(await q('next-city').textContent(), 'CHIBA');
  const tokyo = await journey();
  assert.equal(tokyo.road, undefined);
  assert.deepEqual(
    tokyo.drive.rows.map((r) => r.name),
    ['NAKANO'],
  );
  await reload();
  await q('resume').click();
  assert.equal(await q('city').innerText(), 'TOKYO');
  assert.equal(await q('next-city').textContent(), 'CHIBA');
  // Start the overtake as Miki draws level in Tokyo.
  await page.clock.runFor(2000);
  await page.keyboard.down('ArrowUp');
  await page.clock.runFor(8000);
  await page.keyboard.up('ArrowUp');
  await advanceUntil(
    async () => (await q('city-place').textContent()).includes('CHIBA '),
    30000,
  );
  const remaining = async () =>
    Number(
      (await q('city-place').textContent()).match(/CHIBA ([0-9.]+) KM/)[1],
    );
  const distance = await remaining();
  assert.ok(distance > 35);
  await page.clock.runFor(1500);
  assert.equal(await q('city').innerText(), 'TOKYO');
  assert.ok((await remaining()) < distance);
  assert.equal((await journey()).drive.rows.length, 1);
  // Closing the page flushes the last frames between periodic writes.
  const beforeHide = (await journey()).road.progress;
  await reload();
  const hidden = await journey();
  assert.ok(hidden.road.progress > beforeHide);
  assert.equal(hidden.road.to, 'CHIBA');
  assert.equal(await q('city').textContent(), 'TOKYO');
  assert.equal(await q('next-city').textContent(), 'CHIBA');
  await q('resume').click();
  assert.equal(await q('city').textContent(), 'TOKYO');
  assert.ok((await remaining()) < distance);
  assert.deepEqual((await journey()).drive.rows, tokyo.drive.rows);
  await advanceUntil(async () => (await q('city').innerText()) !== 'TOKYO');
  assert.equal(await q('city').innerText(), 'CHIBA');
  assert.ok(await q('overlay').isHidden());
  const chiba = await journey();
  assert.equal(chiba.road, undefined);
  assert.equal(chiba.driveId, start.driveId);
  assert.deepEqual(
    chiba.drive.rows.map((r) => r.name),
    ['NAKANO', 'TOKYO'],
  );
  assert.ok(chiba.score > 0 && chiba.elapsed > 0);

  // An old regional save and a collected postcard cannot change the drive.
  await page.evaluate((save) => {
    const key = 'gyaruinthemix.happy.japan.v1.';
    localStorage.setItem(key + 'garage.hokkaido', '1');
    localStorage.setItem(key + 'last', 'hokkaido');
    localStorage.setItem(
      key + 'drive.hokkaido',
      JSON.stringify({
        region: 'hokkaido',
        objective: 'hokkaido',
        goal: 0,
        start: 0,
        save,
      }),
    );
  }, citySave(3));
  await reload();
  await q('jp-open').click();
  assert.match(await q('jp-regions').innerText(), /1\/9/);
  await q('jp-album').click();
  assert.ok(await q('jp-postcard').isVisible());
  assert.equal(await q('jp-postcard').evaluate((el) => el.width), 1280);
  await q('jp-replay').click();
  await page.clock.runFor(250);
  assert.ok(await q('jp-arrival').isVisible());
  assert.ok(await q('jp-postcard').isHidden());
  const driveIn = await q('jp-arrival').evaluate((el) => el.toDataURL());
  await page.clock.fastForward(11000);
  assert.ok(await q('jp-arrival').isVisible());
  assert.notEqual(
    await q('jp-arrival').evaluate((el) => el.toDataURL()),
    driveIn,
  );
  // Saving during the arrival downloads the original poster.
  const [poster] = await Promise.all([
    page.waitForEvent('download'),
    q('jp-save-cover').click(),
  ]);
  const png = await readFile(await poster.path());
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1280, 1280]);
  assert.match(
    poster.suggestedFilename(),
    /^bounce-reactor-[a-z]+-[123]\.png$/,
  );
  await page.clock.fastForward(3000);
  assert.ok(await q('jp-arrival').isHidden());
  assert.ok(await q('jp-postcard').isVisible());
  assert.match(await q('jp-radio').innerText(), /ちゃな/);
  await page.locator('#jp-radio button').click();
  assert.match(await q('jp-radio').innerText(), /ありねぇ/);
  assert.match(await q('jp-radio').innerText(), /Miki · 1\/3/);
  assert.doesNotMatch(await q('jp-radio').innerText(), /Chrome Floor Magnet/);
  await page.locator('#jp-radio button').click();
  assert.equal(await q('jp-mix').inputValue(), 'miki');
  assert.ok(await page.locator('[data-song=hokkaido]').isDisabled());
  assert.ok(await page.locator('[data-song=chubu]').isEnabled());
  await page.locator('#jp-dialog form button').click();
  await q('resume').click();
  assert.equal(await q('city').innerText(), 'CHIBA');
  assert.equal((await journey()).driveId, start.driveId);
  assert.deepEqual((await journey()).drive.rows, chiba.drive.rows);
  await advanceUntil(
    async () => (await q('city').innerText()) !== 'CHIBA',
    45000,
  );
  assert.equal(await q('city').innerText(), 'MITO');
  assert.deepEqual(
    (await journey()).drive.rows.map((r) => r.name),
    ['NAKANO', 'TOKYO', 'CHIBA'],
  );

  // Take the longer route from the same Chiba checkpoint and resume on the road to Misato.
  await q('pause').click();
  await page.evaluate(
    ([key, save]) => localStorage.setItem(key, JSON.stringify(save)),
    [SAVE_KEY, chiba],
  );
  await reload();
  await q('resume').click();
  await advanceUntil(async () =>
    (await q('live-status').textContent()).includes('MISATO'),
  );
  await page.clock.runFor(4000);
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(350);
  await page.keyboard.up('ArrowRight');
  await advanceUntil(async () => (await journey()).road?.to === 'MISATO');
  await q('pause').click();
  const east = await journey();
  assert.equal(east.road.turn, 1);
  assert.ok(east.road.lane > 0.55);
  await reload();
  await q('resume').click();
  assert.equal(await q('next-city').textContent(), 'MISATO');
  await advanceUntil(async () => (await q('city').innerText()) !== 'CHIBA');
  assert.equal(await q('city').innerText(), 'MISATO');
  assert.equal(await q('next-city').textContent(), 'KASHIWA');
  assert.equal((await journey()).driveId, start.driveId);
  assert.ok(await q('overlay').isHidden());

  await advanceUntil(async () =>
    (await q('live-status').textContent()).includes('NAGAREYAMA'),
  );
  // The right lane from Chiba carries through both forks.
  assert.equal(await q('next-city').textContent(), 'NAGAREYAMA');
  await advanceUntil(
    async () => (await q('city').innerText()) === 'NAGAREYAMA',
  );
  assert.equal(await q('next-city').textContent(), 'MATSUDO');
  await advanceUntil(async () => (await journey()).road?.from === 'NAGAREYAMA');
  await q('pause').click();
  await reload();
  await q('resume').click();
  assert.equal(await q('city').innerText(), 'NAGAREYAMA');
  await advanceUntil(async () => (await q('city').innerText()) === 'MATSUDO');
  assert.equal((await journey()).driveId, start.driveId);
  await q('pause').click();
  await q('jp-open').click();
  await q('jp-cities').click();
  await q('jp-search-city').fill('流山市');
  assert.equal(await cities.count(), 1);
  assert.ok(await cities.locator('canvas').isVisible());
  await page.locator('#jp-dialog form button').click();

  // A regional finish shows the earned photo without stopping the drive.
  const kanto = JAPAN_SCENES.kanto;
  const yokohama = citySave(kanto.length - 1, {
    kantoCity: 'YOKOHAMA',
    drive: {
      path: 'kanto',
      completed: kanto.length,
      meter: 100,
      rows: ['NAKANO', ...kanto.slice(0, -1).map((city) => city.name)].map(
        (name) => ({ name, time: 12, score: 500 }),
      ),
    },
  });
  await page.evaluate(
    ({ key, save }) => localStorage.setItem(key, JSON.stringify(save)),
    { key: SAVE_KEY, save: yokohama },
  );
  await reload();
  await q('resume').click();
  assert.equal(await q('city').innerText(), 'YOKOHAMA');
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(350);
  await page.keyboard.up('ArrowRight');
  await advanceUntil(() => q('checkpoint-card').isVisible(), 30000);
  assert.equal(await q('city').innerText(), 'FUJISAWA');
  assert.ok(
    await q('checkpoint-card').evaluate(
      (canvas) =>
        canvas.getContext('2d').getImageData(160, 160, 1, 1).data[3] > 0,
    ),
  );
  await q('pause').click();
  await q('jp-open').click();
  await q('jp-album').click();
  // The Tokyo pass also completed the restoration goal on this Tour.
  assert.deepEqual(
    await q('jp-ending')
      .locator('option[value^="kanto-"]')
      .evaluateAll((options) => options.map((o) => o.value)),
    ['kanto-0', 'kanto-2'],
  );
  assert.equal(await q('jp-ending').inputValue(), 'kanto-2');
  await page.locator('#jp-dialog form button').click();

  // Resume before the last crossing with the other eight regions complete.
  const naha = citySave(2, {
    drive: {
      path: 'okinawa',
      completed: 3,
      meter: 650,
      rows: [
        { name: 'NAKANO', time: 12, score: 500 },
        { name: 'NAGO', time: 8, score: 500 },
        { name: 'OKINAWA', time: 7, score: 1000 },
      ],
    },
  });
  await page.evaluate(
    ({ key, save, chapters }) => {
      localStorage.clear();
      for (const id of chapters)
        if (id !== 'okinawa')
          localStorage.setItem(
            'gyaruinthemix.happy.japan.v1.garage.' + id,
            '1',
          );
      localStorage.setItem(key, JSON.stringify(save));
    },
    { key: SAVE_KEY, save: naha, chapters },
  );
  await reload();
  await q('language').selectOption('ja');
  await q('jp-open').click();
  await q('jp-album').click();
  assert.equal(
    await page.locator('#jp-ending option[value=tokyo-0]').count(),
    0,
  );
  await page.locator('#jp-dialog form button').click();
  await q('resume').click();
  assert.equal(await q('city').innerText(), 'NAHA');
  const control = () => page.locator('body').getAttribute('data-control');
  const place = () => q('city-place').textContent();
  await advanceUntil(async () => (await place()) === 'FERRY RAMP', 35000);
  assert.equal(await control(), 'car');
  assert.equal(await q('city').innerText(), 'NAHA');
  assert.equal(await q('next-city').innerText(), 'ISHIGAKI');
  assert.equal(await q('drive-controls').evaluate((el) => el.inert), false);
  assert.ok(await q('jp-crossing').isHidden());
  const atSea = await progress();
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(400);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowDown');
  await page.clock.runFor(1300);
  await page.keyboard.up('ArrowDown');
  await q('pause').click();
  const ramp = await journey();
  assert.ok(ramp.voyage.time < LEGS[0].board && ramp.voyage.lane > 0);
  assert.ok(await q('jp-crossing').isHidden());
  await reload();
  await q('resume').click();
  assert.equal(await control(), 'car');
  assert.deepEqual((await journey()).voyage, ramp.voyage);
  await advanceUntil(async () => (await place()) === 'CAR DECK');
  assert.equal(await control(), 'car');
  await advanceUntil(async () => (await control()) === 'automatic');
  await advanceUntil(async () => (await control()) === 'boat');
  assert.equal(await progress(), atSea);
  assert.ok(await q('jp-crossing').isHidden());
  assert.equal(await q('drive-controls').evaluate((el) => el.inert), false);
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('ArrowUp');
  await page.clock.runFor(650);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowUp');
  assert.ok((await q('boost').evaluate((el) => el.value)) < 100);
  await q('pause').click();
  const underway = await journey();
  assert.ok(await q('jp-crossing').isVisible());
  await q('language').selectOption('en');
  assert.match(await q('overlay-copy').innerText(), /Naha to Ishigaki/);
  await q('language').selectOption('ja');
  assert.equal(underway.voyage.type, 'ishigaki');
  assert.ok(underway.voyage.lane > 0);
  await reload();
  await q('resume').click();
  assert.equal(await control(), 'boat');
  assert.deepEqual((await journey()).voyage, underway.voyage);
  assert.equal(await q('city').innerText(), 'NAHA');
  await page.keyboard.down('ArrowDown');
  await page.clock.runFor(4100);
  assert.equal(await control(), 'boat');
  assert.equal(await progress(), atSea);
  await page.keyboard.up('ArrowDown');
  await advanceUntil(async () => (await control()) === 'car');
  assert.equal((await journey()).voyage, undefined);
  assert.equal(await q('city').innerText(), 'ISHIGAKI');
  await advanceUntil(
    async () =>
      (await q('ending-actions').isVisible()) ||
      (await q('retry-checkpoint').isVisible()),
    30000,
  );
  if (await q('retry-checkpoint').isVisible()) {
    await q('retry-checkpoint').click();
    await advanceUntil(() => q('ending-actions').isVisible(), 30000);
  }
  assert.equal(await q('city').innerText(), 'ISHIGAKI');
  assert.equal(await journey(), null);
  const road = q('happy-road');
  const size = () => road.evaluate((canvas) => canvas.width);
  assert.equal(await size(), 320);
  const score = await q('score').innerText();
  const approach = await road.evaluate((canvas) => canvas.toDataURL());
  await page.clock.runFor(3500);
  assert.equal(await size(), 320);
  assert.notEqual(
    await road.evaluate((canvas) => canvas.toDataURL()),
    approach,
  );
  await page.clock.runFor(7000);
  assert.equal(await size(), 320, 'Hold the seated pose after both step out');
  const seats = () =>
    road.evaluate((canvas) =>
      Array.from(
        canvas.getContext('2d').getImageData(130, 200, 80, 50).data,
      ).join(','),
    );
  const parked = await seats();
  await page.clock.runFor(2500);
  assert.equal(await size(), 320);
  assert.equal(await seats(), parked);
  await advanceUntil(async () => (await size()) === 1280, 2000);
  assert.equal(await q('score').innerText(), score);
  // A scaled-up road sprite has very few colours, even on a large canvas.
  const portraits = await road.evaluate((canvas) => {
    const g = canvas.getContext('2d');
    return [
      [761, 387],
      [1096, 431],
    ].map(([x, y]) => {
      const patch = g.getImageData(x, y, 56, 80);
      return new Set(new Uint32Array(patch.data.buffer)).size;
    });
  });
  assert.ok(
    portraits.every((count) => count > 1000),
    String(portraits),
  );
  assert.equal(await page.locator('body').getAttribute('data-ending'), 'scene');
  await q('ending-results').click();
  await q('replay-results').click();
  await page.clock.runFor(200);
  assert.equal(await size(), 320);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.runFor(250);
  assert.equal(await size(), 1280);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await reload();
  assert.ok(await q('resume').isHidden());
  await q('jp-open').click();
  assert.match(await q('jp-regions').innerText(), /9\/9/);
  assert.match(await q('jp-records').innerText(), /7\/9/);
  await q('jp-album').click();
  assert.equal(await q('jp-ending').inputValue(), 'tokyo-0');
  await q('jp-replay').click();
  await page.clock.runFor(200);
  assert.ok(await q('jp-arrival').isVisible());
  await q('jp-ending').selectOption('okinawa-2');
  assert.ok(await q('jp-arrival').isHidden());
  assert.ok(await q('jp-postcard').isVisible());
  await q('jp-replay').click();
  await page.clock.runFor(200);
  await q('jp-replay').click();
  assert.ok(await q('jp-postcard').isVisible());
  await page.locator('#jp-radio button').click();
  assert.match(await q('jp-radio').innerText(), /おーりとーりギャル/);
  assert.ok(await page.locator('#jp-radio button').isDisabled());
}
