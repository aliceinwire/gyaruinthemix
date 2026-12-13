import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { TRACK_ID } from '../../src/games/happy/sound.js';
import { secretSong, stations } from '../../src/games/happy/japan-radio.js';
import { releaseVersion } from '../../src/data/release.mjs';

function tone(seconds = 90) {
  const samples = 8000 * seconds,
    wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++)
    wav.writeInt16LE(
      Math.round(Math.sin((2 * Math.PI * 220 * i) / 8000) * 4000),
      44 + i * 2,
    );
  return wav;
}
function bounds() {
  const rect = (s) => document.querySelector(s).getBoundingClientRect();
  const road = rect('#happy-road'),
    viewport = rect('.viewport'),
    column = rect('.play-column'),
    mode = rect('.control-mode-label'),
    actions = rect('.play-actions'),
    controls = rect('#drive-controls'),
    radio = rect('#car-stereo'),
    scores = [...document.querySelectorAll('.score-panel strong')].map(
      (el) => ({
        id: el.id,
        top: el.getBoundingClientRect().top,
      }),
    );
  return {
    width: innerWidth,
    height: innerHeight,
    roadWidth: road.width,
    roadBottom: road.bottom,
    viewportWidth: viewport.width,
    columnWidth: column.width,
    radioWidth: radio.width,
    radioHeight: radio.height,
    radioTop: radio.top,
    modeRight: mode.right,
    actionsLeft: actions.left,
    controlsBottom: controls.bottom,
    controlsTop: controls.top,
    scores,
    scrollWidth: document.documentElement.scrollWidth,
  };
}
function carCenter(canvas) {
  const pixels = canvas.getContext('2d').getImageData(40, 244, 240, 20).data;
  let sum = 0,
    count = 0;
  for (let i = 0; i < pixels.length; i += 4)
    if (pixels[i] > 170 && pixels[i + 1] < 110 && pixels[i + 2] > 70) {
      sum += 40 + ((i / 4) % 240);
      count++;
    }
  if (count < 8) throw new Error('Player car was not found');
  return sum / count;
}
export async function checkHappyRadio(browser, { root, csp }) {
  const output = resolve(root, 'artifacts/browser/game');
  const origin = 'http://happy-radio.local',
    session = 'r'.repeat(32);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const errors = [],
    sessions = [];
  let wav = tone();
  const stops = ['kansai', 'kyushu', 'shikoku'];
  const setIds = stops.map((region) => stations[region][0]);
  const [single, singleTitle] = stations.kansai;
  const recordings = new Map([...Object.values(stations), secretSong]);
  const tracks = [...recordings].map(([id, title]) => ({
    id,
    title,
    duration: 90,
  }));
  const spectrum = Buffer.alloc(8 + 1800 * 5);
  spectrum.write('GEQ1');
  spectrum.writeUInt32LE(1800, 4);
  for (let i = 8; i < spectrum.length; i++) spectrum[i] = 100;
  await context.addInitScript(() => {
    const original = HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType = function (type) {
      return type === 'application/vnd.apple.mpegurl'
        ? 'probably'
        : original.call(this, type);
    };
    window.happyRadioCsp = [];
    document.addEventListener('securitypolicyviolation', (event) =>
      window.happyRadioCsp.push(event.effectiveDirective),
    );
  });
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/game-audio/v1/config')
      return route.fulfill({ json: { enabled: true } });
    if (url.pathname === '/game-audio/v1/catalog')
      return route.fulfill({ json: { tracks } });
    if (url.pathname === '/game-audio/v1/session') {
      const { trackId } = route.request().postDataJSON();
      sessions.push(trackId);
      return route.fulfill({
        json: {
          trackId,
          sessionId: session,
          expiresAt: Date.now() + 120000,
          renewAfterMs: 60000,
          manifestUrl: `${origin}/game-audio/v1/stream/${trackId}/${session}/tone.wav`,
          spectrumUrl: `/game-audio/v1/stream/${trackId}/${session}/spectrum.bin`,
        },
      });
    }
    if (url.pathname.endsWith('/tone.wav'))
      return route.fulfill({ body: wav, contentType: 'audio/wav' });
    if (url.pathname.endsWith('/spectrum.bin'))
      return route.fulfill({
        body: spectrum,
        contentType: 'application/octet-stream',
      });
    const path = url.pathname.endsWith('/')
      ? url.pathname + 'index.html'
      : url.pathname;
    try {
      return route.fulfill({
        body: await readFile(resolve(root, 'dist', path.slice(1))),
        contentType: {
          '.js': 'application/javascript',
          '.mjs': 'application/javascript',
          '.css': 'text/css',
          '.png': 'image/png',
          '.html': 'text/html',
          '.svg': 'image/svg+xml',
          '.json': 'application/json',
        }[extname(path)],
        headers: {
          'content-security-policy': csp,
          'x-content-type-options': 'nosniff',
        },
      });
    } catch {
      errors.push(`Missing radio asset: ${path}`);
      return route.fulfill({ status: 404, body: 'Not found' });
    }
  });
  try {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const radio = page.locator('#car-stereo'),
      media = page.locator('#soundtrack');
    const checkPlaylist = async (ids) => {
      await page.waitForFunction(
        () =>
          document.querySelector('[data-stereo=title]')?.textContent ===
          'Happy Retro Bounce Reactor',
      );
      const listed = await radio
        .locator('select option')
        .evaluateAll((items) => items.map((option) => option.value));
      assert.deepEqual(listed.sort(), [...ids].sort());
    };
    const finishRegions = async (...regions) => {
      await page.evaluate((regions) => {
        for (const id of regions)
          localStorage.setItem(
            'gyaruinthemix.happy.japan.v1.garage.' + id,
            '1',
          );
      }, regions);
      await page.reload();
      await page.locator('#start:enabled').waitFor();
    };
    await page.goto(origin + '/game/');
    await page.locator('#start:enabled').waitFor();
    await checkPlaylist([TRACK_ID]);
    assert.deepEqual(sessions, []);
    await page.locator('#radio-toggle').click();
    await radio.locator('[data-action=play]').click();
    await page.waitForFunction(
      () => document.querySelector('#soundtrack').currentTime > 0.1,
    );
    assert.deepEqual(sessions, [TRACK_ID]);
    await radio.locator('[data-action=list]').click();
    await page.locator('#radio-sets').click();
    assert.match(await page.locator('#jp-records').innerText(), /1\/9/);
    assert.equal(await page.locator('#jp-mix').inputValue(), 'all');
    assert.ok(await media.evaluate((el) => !el.paused));
    await finishRegions('kansai', 'shikoku');
    await checkPlaylist([TRACK_ID]);
    await page.locator('#jp-open').click();
    await page.locator('#jp-records').click();
    await page.locator('#jp-mix').selectOption('arinee');
    assert.match(await page.locator('#jp-records').innerText(), /1\/9/);
    assert.ok(await page.locator('#jp-play-set').isHidden());
    await finishRegions('kyushu');
    await checkPlaylist(setIds);
    await page.locator('#control-mode').selectOption('buttons');
    await page.locator('#language').selectOption('en');
    assert.equal(await page.locator('#car-stereo').isVisible(), false);
    assert.equal(
      await page.locator('#radio-toggle').getAttribute('aria-expanded'),
      'false',
    );
    await page.locator('#radio-toggle').click();
    assert.equal(await page.locator('audio').count(), 1);
    assert.equal(
      await media.evaluate((el) => el.paused && !el.getAttribute('src')),
      true,
    );
    assert.deepEqual(sessions, [TRACK_ID]);
    const originalMedia = await media.elementHandle();
    await radio.locator('[data-action=play]').click();
    await page.waitForFunction(
      () =>
        !document.querySelector('#soundtrack').paused &&
        document.querySelector('#soundtrack').currentTime > 0.1,
    );
    const toggle = page.locator('#radio-toggle');
    const gameWidth = (await page.locator('#happy-road').boundingBox()).width;
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await toggle.getAttribute('aria-label'), 'Show radio');
    assert.equal(await radio.isVisible(), false);
    const hiddenTime = await media.evaluate((el) => el.currentTime);
    await page.waitForFunction(
      (time) =>
        !document.querySelector('#soundtrack').paused &&
        document.querySelector('#soundtrack').currentTime > time + 0.15,
      hiddenTime,
    );
    assert.equal(
      (await page.locator('#happy-road').boundingBox()).width,
      gameWidth,
    );
    await page.locator('#language').selectOption('ja');
    assert.equal(await toggle.getAttribute('aria-label'), 'ラジオを表示');
    await page.locator('#language').selectOption('it');
    assert.equal(await toggle.getAttribute('aria-label'), 'Mostra radio');
    await page.locator('#language').selectOption('en');
    await toggle.click();
    assert.equal(await radio.isVisible(), true);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await toggle.getAttribute('aria-label'), 'Hide radio');
    assert.equal(
      await media.evaluate((el, previous) => el === previous, originalMedia),
      true,
    );
    await radio.locator('[data-action=list]').click();
    await checkPlaylist(setIds);
    await radio.locator('select').selectOption(single);
    await page.waitForFunction(
      (name) =>
        document.querySelector('[data-stereo=title]').textContent === name &&
        !document.querySelector('#soundtrack').paused,
      singleTitle,
    );
    assert.equal(sessions.at(-1), single);
    await radio.locator('.stereo-seek input').evaluate((el) => {
      el.value = '5';
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForFunction(
      () => document.querySelector('#soundtrack').currentTime >= 4.9,
    );
    await radio.locator('[data-action=play]').click();
    await page.locator('#start').click();
    await page.waitForFunction(
      () => Number(document.querySelector('#journey-progress').value) > 0.2,
    );
    assert.equal(
      await media.evaluate((el) => el.paused),
      true,
      'Starting a game respects a manually paused radio',
    );
    await radio.locator('[data-action=play]').click();
    await page.waitForFunction(
      () => !document.querySelector('#soundtrack').paused,
    );
    await page.locator('#pause').click();
    assert.equal(
      await media.evaluate((el) => el.paused),
      false,
      'A game pause leaves the radio playing',
    );
    await page.locator('#continue').click();
    assert.equal(
      await radio.locator('[data-stereo=title]').innerText(),
      singleTitle,
    );
    await radio.locator('[data-action=mute]').click();
    assert.equal(await media.evaluate((el) => el.muted), true);
    assert.equal(
      await page.locator('#music').getAttribute('aria-pressed'),
      'false',
    );
    await radio.locator('[data-action=mute]').click();
    const knob = radio.locator('[role=slider]');
    await knob.focus();
    await knob.press('Home');
    assert.equal(await media.evaluate((el) => el.volume), 0);
    await knob.press('End');
    const center = await page.locator('#happy-road').evaluate(carCenter);
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(220);
    await page.keyboard.up('ArrowLeft');
    assert.ok(
      Math.abs(
        (await page.locator('#happy-road').evaluate(carCenter)) - center,
      ) < 10,
      'Radio arrow keys do not steer the car',
    );
    await page.locator('#language').selectOption('it');
    const italian = JSON.parse(
      await readFile(
        resolve(root, 'public/game/radio/locales/it.json'),
        'utf8',
      ),
    );
    await page.waitForFunction(
      (text) =>
        document
          .querySelector('[data-action=play]')
          .getAttribute('aria-label') === text,
      italian['Pause music'],
    );
    assert.equal(
      await media.evaluate((el, previous) => el === previous, originalMedia),
      true,
    );
    assert.equal(
      await radio.locator('[data-stereo=title]').innerText(),
      singleTitle,
    );
    assert.equal(
      await page.locator('#streaming-guidelines').getAttribute('href'),
      '/en/streaming-guidelines/',
    );
    await page.locator('#language').selectOption('ja');
    assert.equal(
      await page.locator('#streaming-guidelines').innerText(),
      '実況・配信ルール',
    );
    assert.equal(
      await page.locator('#streaming-guidelines').getAttribute('href'),
      '/streaming-guidelines/',
    );
    assert.equal(
      await page
        .locator('[data-release-version]')
        .getAttribute('data-release-version'),
      releaseVersion,
    );
    assert.match(
      await page.locator('.game-copyright').innerText(),
      /copyright 2026 ギャルインザミックス\. all rights reserved\./,
    );
    await radio.locator('[data-action=list]').click();
    await page.locator('#pause').click();
    await mkdir(output, { recursive: true });
    for (const [width, height] of [
      [320, 640],
      [390, 844],
      [375, 667],
      [430, 740],
      [768, 1024],
      [568, 320],
      [1440, 1000],
      [1366, 768],
      [1024, 768],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      const hud = await page.locator('.score-panel').evaluate((panel) => {
        const cells = [...panel.children].map((el) =>
            el.getBoundingClientRect(),
          ),
          meters = [...panel.querySelectorAll('.meter')].map((el) =>
            el.getBoundingClientRect(),
          ),
          values = [...panel.querySelectorAll('strong')];
        return {
          oneRow: cells.every(
            (cell) =>
              Math.abs(
                cell.top + cell.height / 2 - cells[0].top - cells[0].height / 2,
              ) < 1,
          ),
          stacked: meters.length === 2 && meters[0].bottom <= meters[1].top,
          fits: values.every((el) => el.scrollWidth <= el.clientWidth),
        };
      });
      assert.equal(hud.oneRow, true, `HUD stays on one line at ${width}px`);
      assert.equal(
        hud.stacked,
        true,
        `Car health sits above boost at ${width}px`,
      );
      assert.equal(hud.fits, true, `Score values fit at ${width}px`);
      const b = await page.evaluate(bounds);
      const reserve =
        height <= 620 && width > height
          ? 152
          : width <= 850
            ? height >= width
              ? 322
              : 287
            : 260;
      assert.ok(
        b.roadWidth > 160 &&
          b.controlsTop >= b.roadBottom &&
          b.radioWidth <= 640 &&
          b.radioHeight <= (width <= 480 ? 110 : 72) &&
          b.radioTop >= b.controlsBottom &&
          b.modeRight < b.actionsLeft &&
          Math.abs(
            b.viewportWidth - Math.min(b.columnWidth, height - reserve),
          ) < 1 &&
          b.scrollWidth <= width,
        JSON.stringify(b),
      );
      assert.deepEqual(
        b.scores.map((s) => s.id),
        ['score', 'best', 'combo'],
      );
      assert.ok(b.scores.every((s) => Math.abs(s.top - b.scores[0].top) < 1));
      assert.equal(await page.locator('#city-score, #city-time').count(), 0);
      await page.locator('#control-mode').selectOption('gestures');
      assert.equal(
        await page.evaluate(
          () =>
            document
              .querySelector('.control-mode-label')
              .getBoundingClientRect().right <
            document.querySelector('.play-actions').getBoundingClientRect()
              .left,
        ),
        true,
        'The radio toggle fits beside gesture controls',
      );
      await page.locator('#control-mode').selectOption('buttons');
      await toggle.click();
      assert.equal(
        (await page.locator('#happy-road').boundingBox()).width,
        b.roadWidth,
      );
      await toggle.click();
      assert.equal(
        (await page.locator('#happy-road').boundingBox()).width,
        b.roadWidth,
      );
      await page.screenshot({
        path: resolve(output, `${width}-radio.png`),
        fullPage: true,
      });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await radio.isVisible(), true);
    await page.reload();
    await page.locator('#start:not([disabled])').waitFor();
    assert.equal(
      await radio.isVisible(),
      false,
      'Each new visit starts with the radio hidden',
    );
    assert.equal(await toggle.getAttribute('aria-label'), 'ラジオを表示');
    await toggle.press('Enter');
    assert.equal(await radio.isVisible(), true);
    assert.deepEqual(await page.evaluate(() => window.happyRadioCsp), []);

    await checkPlaylist(setIds);
    await toggle.click();
    // Let the browser reach the end naturally, including on non-seekable streams.
    wav = tone(2);
    const before = sessions.length;
    await page.locator('#language').selectOption('en');
    await page.locator('#jp-open').click();
    await page.locator('#jp-records').click();
    await page.locator('#jp-mix').selectOption('arinee');
    const playSet = page.locator('#jp-play-set');
    assert.match(await page.locator('#jp-records').innerText(), /3\/9/);
    assert.equal(sessions.length, before);
    await playSet.click();
    const onAir = (title) =>
      page.waitForFunction(
        (name) =>
          document.querySelector('[data-stereo=title]').textContent === name &&
          !document.querySelector('#soundtrack').paused &&
          document.querySelector('#soundtrack').currentTime > 0.05,
        title,
      );
    await onAir(stations.kansai[1]);
    await playSet.click();
    assert.ok(await media.evaluate((el) => el.paused));
    await playSet.click();
    await onAir(stations.kansai[1]);
    await page.locator('#jp-dialog form button').click();
    await page.locator('#start').click();
    assert.equal(await page.locator('audio').count(), 1);
    for (const region of stops.slice(1)) {
      await onAir(stations[region][1]);
    }
    await page.waitForFunction(
      () =>
        document.querySelector('#soundtrack').ended &&
        document
          .querySelector('[data-action=play]')
          .getAttribute('aria-label') === 'Play music',
    );
    assert.deepEqual(sessions.slice(before), setIds);
    assert.deepEqual(await page.evaluate(() => window.happyRadioCsp), []);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
  console.log(
    'PASS Happy radio playback, track selection, seek, pause, mute, volume, keyboard isolation, languages, credits and mobile layouts',
  );
}
