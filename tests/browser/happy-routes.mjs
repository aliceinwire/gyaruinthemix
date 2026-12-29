import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { cityNamed } from '../../src/games/happy/itinerary.js';
import { createRun } from '../../src/games/happy/simulation.js';
import {
  advanceTraffic,
  passingLaneClear,
} from '../../src/games/happy/traffic.js';
import { FORKS } from '../../src/games/happy/navigation.js';
import { citySave } from './happy-save.mjs';

export async function checkHappyRoutes(page, { output }) {
  const number = (id) =>
    page.locator(`#${id}`).evaluate((el) => Number(el.value));
  const progress = () => number('journey-progress');
  const combo = async () =>
    Number((await page.locator('#combo').innerText()).replace('×', ''));
  const advanceUntil = async (condition, limit = 25000) => {
    for (let advanced = 0; advanced <= limit; advanced += 100) {
      if (await condition()) return;
      await page.clock.runFor(100);
    }
    throw new Error(`Route state did not arrive within ${limit}ms`);
  };
  await page.addInitScript(() => {
    window.happyPickupTones = [];
    const NativeAudioContext = window.AudioContext;
    window.AudioContext = class extends NativeAudioContext {
      createOscillator() {
        const tone = super.createOscillator();
        const start = tone.start.bind(tone);
        tone.start = (time) => {
          window.happyPickupTones.push({ type: tone.type, state: this.state });
          return start(time);
        };
        return tone;
      }
    };
  });
  const loadCity = async (city, additions = {}) => {
    await page.evaluate(
      (save) =>
        localStorage.setItem(
          'gyaruinthemix.happy.journey.v1',
          JSON.stringify(save),
        ),
      citySave(cityNamed(city).index, additions),
    );
    await page.reload();
    await page.locator('#start:not([disabled])').waitFor();
    await page.locator('#language').selectOption('en');
    await page.locator('#control-mode').selectOption('buttons');
    await page.locator('#resume').click();
    await page.clock.runFor(100);
  };

  await loadCity('NAKANO');
  assert.equal(await page.evaluate(() => window.happyPickupTones.length), 0);
  await advanceUntil(() => combo().then((n) => n > 0), 7000);
  assert.deepEqual(await page.evaluate(() => window.happyPickupTones[0]), {
    type: 'triangle',
    state: 'running',
  });
  await page.locator('#music').click();
  const tones = await page.evaluate(() => window.happyPickupTones.length);
  const hearts = await combo();
  await advanceUntil(() => combo().then((n) => n > hearts), 6000);
  assert.equal(
    await page.evaluate(() => window.happyPickupTones.length),
    tones,
    'Muted hearts add points without a sound',
  );

  for (const side of [-1, 1]) {
    const stage = cityNamed('SHINJUKU');
    const fork = FORKS.find((f) => f.city === stage.name);
    await loadCity(stage.name);
    await advanceUntil(() => progress().then((t) => t > fork.time - 1.8));
    const directions = await page.locator('#road-message').innerText();
    assert.match(directions, /Chana.*Shinjuku 4-chome.*SHIBUYA.*CHOFU/);
    assert.equal(
      await page.locator('#chain-cue').innerText(),
      '← Pass +1 · Burst +0.5s →',
    );
    const destination = side < 0 ? 'SHIBUYA' : 'CHOFU';
    const key = side < 0 ? 'ArrowLeft' : 'ArrowRight';
    await page.keyboard.down(key);
    await page.clock.runFor(350);
    await page.keyboard.up(key);
    await advanceUntil(() => progress().then((t) => t > fork.time + 0.25));
    assert.match(
      await page.locator('#road-message').innerText(),
      side < 0 ? /Meiji-dori.*SHIBUYA/ : /Koshu Kaido.*CHOFU/,
    );
    await advanceUntil(() => progress().then((t) => t > fork.time + 2));
    assert.equal(await page.locator('#next-city').textContent(), destination);
    await page.screenshot({
      path: resolve(output, `junction-${side < 0 ? 'left' : 'right'}.png`),
    });
    // Return to the centre of the chosen road; the route stays locked.
    const opposite = side < 0 ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(opposite);
    await page.clock.runFor(350);
    await page.keyboard.up(opposite);
    await advanceUntil(() => progress().then((t) => t >= stage.end));
    assert.equal(
      await page.evaluate(
        (id) =>
          JSON.parse(localStorage.getItem('gyaruinthemix.happy.journey.v1'))
            .routeChoices[id],
        fork.id,
      ),
      side,
    );
    assert.equal(await page.locator('#city').textContent(), destination);
    await page.reload();
    await page.locator('#resume:not([disabled])').click();
    assert.equal(await page.locator('#city').textContent(), destination);
    assert.ok((await number('health')) > 0);
  }

  for (const [origin, destination, district, next] of [
    ['KYOTO', 'UJI', 'Keihan Uji', 'KOBE'],
    ['KOBE', 'AKASHI', 'Akashi Route 2', 'OKAYAMA'],
  ]) {
    const fork = FORKS.find((f) => f.city === origin);
    await loadCity(origin);
    assert.match(
      await page.locator('#road-message').innerText(),
      new RegExp('Chana:.*' + destination),
    );
    await page.locator('#control-mode').selectOption('gestures');
    let lane = 0;
    // Track moving cars on the same road clock as the browser driver.
    let traffic = createRun(citySave(cityNamed(origin).index));
    async function driveTo(time) {
      const road = page.locator('#happy-road');
      await road.scrollIntoViewIfNeeded();
      const box = await road.boundingBox();
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      const width = Math.max(32, Math.min(64, box.width * 0.12)) + 1;
      await advanceUntil(async () => {
        const now = await progress();
        if (now >= time) return true;
        const previous = traffic.progress;
        traffic.progress = now;
        if (now >= fork.time) traffic.routeChoices[fork.id] = 1;
        advanceTraffic(traffic, 0.1, previous);
        // Leave time for cars nudged sideways by a rival to clear the lane.
        const free = [lane, 0, -1, 1].find((l) =>
          passingLaneClear(traffic, l, 1.1),
        );
        const target =
          now >= fork.time - 2 && now <= fork.time + 0.2 ? 1 : (free ?? lane);
        if (target !== lane) {
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x + (target - lane) * width, y);
          await page.mouse.up();
          lane = target;
        }
        return false;
      }, 40000);
    }
    await driveTo(fork.time + 0.25);
    assert.equal(await page.locator('#next-city').textContent(), destination);
    const scene = cityNamed(destination);
    await driveTo(scene.start + 0.05);
    assert.equal(await page.locator('#city').textContent(), destination);
    await page.reload();
    await page.locator('#resume:not([disabled])').click();
    lane = 0;
    traffic = createRun(
      citySave(scene.index, { routeChoices: { [fork.id]: 1 } }),
    );
    assert.equal(await page.locator('#city-place').textContent(), district);
    const places =
      destination === 'UJI'
        ? [
            [10, 'UJI BRIDGE'],
            [19, 'BYODOIN PHOENIX HALL'],
          ]
        : [
            [4, 'AKASHI PLANETARIUM'],
            [12, 'UONOTANA MARKET'],
            [14, 'AKASHI CASTLE'],
          ];
    for (const [seconds, label] of places) {
      await driveTo(scene.start + seconds);
      assert.equal(await page.locator('#city-place').textContent(), label);
    }
    await page.screenshot({
      path: resolve(output, destination.toLowerCase() + '-drive.png'),
    });
    await driveTo(scene.end + 0.05);
    assert.equal(await page.locator('#city').textContent(), next);
    assert.equal(await page.locator('#stamp-city').textContent(), destination);
  }

  await loadCity('NAKANO', { health: 1, score: 4000 });
  await page.keyboard.down('ArrowRight');
  await advanceUntil(
    () =>
      page
        .locator('#road-message')
        .innerText()
        .then((s) => s.includes('Rollover')),
    6000,
  );
  await page.keyboard.up('ArrowRight');
  await page.clock.runFor(3200);
  assert.equal(await page.locator('#overlay').isVisible(), true);
  assert.equal(await page.locator('#score').innerText(), '0');
  assert.equal(await page.locator('#retry-checkpoint').isVisible(), true);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('gyaruinthemix.happy.journey.v1')),
  );
  assert.equal(saved.score, 0);
  assert.equal(saved.health, 100);
  await page.screenshot({ path: resolve(output, 'zero-life-continue.png') });
  const [, earned] = /^Run score ([\d,]+)$/.exec(
    await page.locator('#result').innerText(),
  );
  assert.ok(Number(earned.replaceAll(',', '')) >= 4000);
  assert.equal(await page.locator('#result-share').isVisible(), false);
  assert.equal(await page.locator('#ending-share').isVisible(), false);
  assert.equal(await page.locator('#score-share-dialog').isVisible(), false);
  await page.locator('#retry-checkpoint').click();
  await page.clock.runFor(100);
  assert.equal(await number('health'), 100);
  assert.ok((await progress()) < 1);
  assert.ok(
    Number((await page.locator('#score').innerText()).replaceAll(',', '')) < 10,
  );
  assert.equal(await page.locator('#overlay').isVisible(), false);
  console.log(
    'PASS Happy road selection, short city stages, heart audio, mute and zero-score continue',
  );
}
