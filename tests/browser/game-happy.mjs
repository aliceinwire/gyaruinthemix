import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { checkHappyGestures } from './happy-gestures.mjs';
import { checkHappyCrashes } from './happy-crashes.mjs';
import { checkHappyResults } from './happy-results.mjs';
import { checkHappyRoutes } from './happy-routes.mjs';
import { checkHappyRadio } from './happy-radio.mjs';
import { checkHappyScenery } from './happy-scenery.mjs';
import { cityNamed } from '../../src/games/happy/itinerary.js';
import { citySave } from './happy-save.mjs';

export async function checkHappyGame(browser, { root, csp }) {
  await checkHappyRadio(browser, { root, csp });
  await checkHappyScenery(browser, { root, csp });
  const origin = 'http://happy-game.local';
  const mime = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.png': 'image/png',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
  };
  const output = resolve(root, 'artifacts/browser/game');
  await mkdir(output, { recursive: true });
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [1440, 1000],
    [568, 320],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      locale: 'ja-JP',
      hasTouch: true,
    });
    context.setDefaultTimeout(10000);
    try {
      const errors = [];
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === '/game-audio/v1/config')
          return route.fulfill({
            contentType: 'application/json',
            body: '{"enabled":false}',
          });
        const path = url.pathname.endsWith('/')
          ? url.pathname + 'index.html'
          : url.pathname;
        try {
          await route.fulfill({
            body: await readFile(resolve(root, 'dist', path.slice(1))),
            contentType: mime[extname(path)] || 'application/octet-stream',
            headers: {
              'content-security-policy': csp,
              'x-content-type-options': 'nosniff',
            },
          });
        } catch {
          errors.push('Missing asset: ' + path);
          await route.fulfill({ status: 404, body: 'Not found' });
        }
      });
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(() => {
        window.happyCsp = [];
        document.addEventListener('securitypolicyviolation', (e) =>
          window.happyCsp.push(e.effectiveDirective),
        );
      });
      await page.goto(origin + '/game/');
      await page.waitForFunction(
        () => !document.querySelector('#start').disabled,
      );
      assert.equal(
        await page
          .locator('#soundtrack')
          .evaluate((el) => el.paused && !el.getAttribute('src')),
        true,
      );
      const fits = await page.evaluate(() => {
        const canvas = document.querySelector('canvas').getBoundingClientRect();
        const controls = document
          .querySelector('#drive-controls')
          .getBoundingClientRect();
        const radio = document
          .querySelector('.happy-radio-dock')
          .getBoundingClientRect();
        const footer = document
          .querySelector('.game-copyright')
          .getBoundingClientRect();
        return (
          canvas.width > 140 &&
          canvas.right <= innerWidth &&
          controls.bottom <= innerHeight + 2 &&
          radio.bottom <= innerHeight + 2 &&
          footer.bottom <= innerHeight + 2 &&
          document.documentElement.scrollWidth <= innerWidth
        );
      });
      assert.equal(fits, true, `Game and controls fit ${width} × ${height}`);
      await page.locator('#start').click();
      await page.waitForFunction(
        () => Number(document.querySelector('#journey-progress').value) > 0.1,
      );
      const before = await page
        .locator('#happy-road')
        .evaluate((el) => el.toDataURL());
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(180);
      await page.keyboard.up('ArrowRight');
      await page.keyboard.down('Space');
      await page.waitForFunction(
        () => Number(document.querySelector('#boost').value) < 98,
      );
      await page.keyboard.up('Space');
      assert.notEqual(
        await page.locator('#happy-road').evaluate((el) => el.toDataURL()),
        before,
      );
      await page.locator('#pause').click();
      const paused = await page
        .locator('#journey-progress')
        .evaluate((el) => el.value);
      await page.waitForTimeout(180);
      assert.equal(
        await page.locator('#journey-progress').evaluate((el) => el.value),
        paused,
      );
      await checkHappyGestures(context, page, { output, width });
      await checkHappyCrashes(page, { output, width });
      await page.locator('#language').selectOption('it');
      assert.equal(
        await page.locator('#continue').innerText(),
        'Continua a guidare',
      );
      await page.locator('#continue').click();
      await page.waitForFunction(
        (value) =>
          Number(document.querySelector('#journey-progress').value) > value,
        paused,
      );
      await page.locator('#pause').click();
      await page.reload();
      await page.waitForFunction(
        () => !document.querySelector('#start').disabled,
      );
      assert.equal(await page.locator('#resume').isVisible(), true);
      await page.locator('#language').selectOption('en');
      await page.screenshot({
        path: resolve(output, `${width}-menu.png`),
        fullPage: true,
      });
      if (width === 1440) {
        // Load each saved coastal checkpoint through the same continue control.
        for (const city of ['KAGOSHIMA', 'ISHIGAKI']) {
          const checkpoint = cityNamed(city).index;
          await page.evaluate(
            (save) =>
              localStorage.setItem(
                'gyaruinthemix.happy.journey.v1',
                JSON.stringify(save),
              ),
            citySave(checkpoint),
          );
          await page.reload();
          await page.waitForFunction(
            () => !document.querySelector('#resume').disabled,
          );
          await page.locator('#resume').click();
          await page.waitForFunction(
            () =>
              Number(document.querySelector('#journey-progress').value) > 630,
            null,
            { timeout: 35000 },
          );
          await page.locator('#pause').click();
          await page.screenshot({
            path: resolve(output, `${checkpoint}-harbour.png`),
            fullPage: true,
          });
        }
        await checkHappyResults(context, page, { output });
        await checkHappyRoutes(page, { output });
      }
      assert.deepEqual(await page.evaluate(() => window.happyCsp), []);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
  console.log(
    'PASS Happy Retro buttons, touch gestures, boost, cancellation, pause, save, languages, harbours and responsive layout with production CSP',
  );
}
