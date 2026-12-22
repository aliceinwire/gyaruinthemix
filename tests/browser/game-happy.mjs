import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { checkHappyGestures } from './happy-gestures.mjs';
import { checkHappyCrashes } from './happy-crashes.mjs';
import { checkHappyResults } from './happy-results.mjs';
import { checkHappyRoutes } from './happy-routes.mjs';
import { checkHappyChain } from './happy-chain.mjs';
import { checkHappyClub } from './happy-club.mjs';
import { checkHappyJapan } from './happy-japan.mjs';
import { checkHappyMiki } from './happy-miki.mjs';
import { checkHappyRally } from './happy-rally.mjs';
import { checkHappyWorkshop } from './happy-workshop.mjs';
import { checkHappyRadio } from './happy-radio.mjs';
import { checkHappyScenery } from './happy-scenery.mjs';
import { checkHappyStamps } from './happy-stamps.mjs';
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
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
  };
  const output = resolve(root, 'artifacts/browser/game');
  await mkdir(output, { recursive: true });
  for (const [width, height, phone] of [
    [320, 640, true],
    [390, 844, true],
    [1440, 1000, false],
    [568, 320, true],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      locale: 'ja-JP',
      hasTouch: phone,
      isMobile: phone,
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
      await context.addInitScript(() => {
        window.happyCsp = [];
        document.addEventListener('securitypolicyviolation', (e) =>
          window.happyCsp.push(e.effectiveDirective),
        );
      });
      await page.goto(origin + '/game/');
      await page.locator('body[data-controls]').waitFor();
      const mode = page.getByLabel('操作', { exact: true });
      assert.equal(await mode.inputValue(), phone ? 'gestures' : 'buttons');
      assert.equal(await page.locator('#gesture-guide').isVisible(), phone);
      assert.equal(await page.locator('#drive-controls').isVisible(), !phone);
      assert.equal(
        await page.evaluate(() =>
          localStorage.getItem('gyaruinthemix.happy.controls'),
        ),
        null,
      );
      const chosen = phone ? 'buttons' : 'gestures';
      await mode.selectOption(chosen);
      await page.reload();
      await page.locator('#start:not([disabled])').waitFor();
      assert.equal(await mode.inputValue(), chosen);
      assert.equal(await page.locator('#gesture-guide').isVisible(), !phone);
      await mode.selectOption('buttons');
      assert.equal(
        await page
          .locator('#soundtrack')
          .evaluate((el) => el.paused && !el.getAttribute('src')),
        true,
      );
      const fits = await page.evaluate(() => {
        const canvas = document
          .querySelector('#happy-road')
          .getBoundingClientRect();
        const controls = document
          .querySelector('#drive-controls')
          .getBoundingClientRect();
        return (
          canvas.width > 160 &&
          canvas.right <= innerWidth &&
          controls.top >= canvas.bottom &&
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
      if (width === 320) await checkHappyStamps(page);
      assert.deepEqual(await page.evaluate(() => window.happyCsp), []);
      if (width === 390 || width === 1440) {
        await page.close();
        const rallyPage = await context.newPage();
        rallyPage.on('pageerror', (error) => errors.push(error.message));
        await rallyPage.goto(origin + '/game/');
        await checkHappyRally(rallyPage);
        assert.deepEqual(await rallyPage.evaluate(() => window.happyCsp), []);
        if (width === 390) {
          const chainPage = await context.newPage();
          chainPage.on('pageerror', (error) => errors.push(error.message));
          await chainPage.goto(origin + '/game/');
          await checkHappyChain(chainPage);
          assert.deepEqual(await chainPage.evaluate(() => window.happyCsp), []);
          await chainPage.close();
          const mikiPage = await context.newPage();
          mikiPage.on('pageerror', (error) => errors.push(error.message));
          await mikiPage.goto(origin + '/game/');
          await checkHappyMiki(mikiPage);
          assert.deepEqual(await mikiPage.evaluate(() => window.happyCsp), []);
          await mikiPage.close();
          const clubPage = await context.newPage();
          clubPage.on('pageerror', (error) => errors.push(error.message));
          await clubPage.goto(origin + '/game/');
          await checkHappyClub(clubPage);
          assert.deepEqual(await clubPage.evaluate(() => window.happyCsp), []);
          await clubPage.close();
          const japanPage = await context.newPage();
          japanPage.on('pageerror', (error) => errors.push(error.message));
          await japanPage.goto(origin + '/game/');
          await checkHappyJapan(japanPage);
          assert.deepEqual(await japanPage.evaluate(() => window.happyCsp), []);
          await japanPage.close();
        }
        await rallyPage.close();
        if (width === 390) {
          const workshopPage = await context.newPage();
          workshopPage.on('pageerror', (error) => errors.push(error.message));
          await workshopPage.goto(origin + '/game/');
          await checkHappyWorkshop(workshopPage);
          assert.deepEqual(
            await workshopPage.evaluate(() => window.happyCsp),
            [],
          );
          await workshopPage.close();
        }
      }
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
  console.log(
    'PASS Happy Retro buttons, touch gestures, boost, cancellation, pause, save, languages, harbours and responsive layout with production CSP',
  );
}
