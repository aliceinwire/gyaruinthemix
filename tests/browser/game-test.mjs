import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { checkHappyGame } from './game-happy.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const headers = await readFile(
  resolve(root, 'deploy/game-security-headers.conf'),
  'utf8',
);
const csp = headers.match(/Content-Security-Policy "([^"]+)"/)[1];
const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox'],
});
try {
  await checkHappyGame(browser, { root, csp });
} finally {
  await browser.close();
}
