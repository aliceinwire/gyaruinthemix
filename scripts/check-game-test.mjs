import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

export async function checkServedHlsModule(response) {
  assert.equal(response.status, 200, 'HLS module must be served');
  assert.match(
    response.headers.get('content-type') || '',
    /^(?:application|text)\/javascript(?:\s*;|$)/i,
    'HLS module needs a JavaScript MIME type under nosniff',
  );
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const source = await response.text();
  assert.doesNotMatch(source, /<(?:!doctype|html|head|body)\b/i);
  assert.match(source, /export\s*\{[^}]*\bas default\b/);
  // Parse only; never execute the received module or load media in this check.
  execFileSync(process.execPath, ['--input-type=module', '--check'], {
    input: source,
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: 15000,
    maxBuffer: 1024 * 1024,
  });
}

export async function checkGameTest(origin) {
  const get = (path) =>
    fetch(new URL(path, origin), {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });
  for (const [from, to] of [
    ['/game', '/game/'],
    ['/game?lang=en', '/game/?lang=en'],
    ['/game-happy', '/game/'],
    ['/game-happy/?lang=it', '/game/?lang=it'],
    ['/game-happy/art/sprites.png', '/game/art/sprites.png'],
    ...[
      '/game-test',
      '/game-test/',
      '/game-test/index.html',
      '/game-nightfall',
      '/game-nightfall/',
      '/game-nightfall/index.html',
    ].flatMap((path) => [
      [path, '/game/'],
      [path + '?lang=en', '/game/?lang=en'],
    ]),
  ]) {
    const redirect = await get(from);
    assert.equal(redirect.status, 308, from);
    assert.equal(redirect.headers.get('location'), to, from);
    assert.equal((await get(to)).status, 200, to);
  }
  const page = await get('/game/');
  assert.equal(page.status, 200);
  assert.equal(
    page.headers.get('x-robots-tag'),
    'noindex, nofollow, noarchive',
  );
  assert.match(
    page.headers.get('content-security-policy'),
    /script-src 'self';/,
  );
  assert.match(
    page.headers.get('content-security-policy'),
    /frame-src 'none';/,
  );
  assert.match(
    page.headers.get('content-security-policy'),
    /media-src 'self' blob:;/,
  );
  assert.match(
    await page.text(),
    /name="robots" content="noindex, nofollow, noarchive"/,
  );
  for (const path of [
    '/game/art/sprites.png',
    '/game/art/landmarks-tokyo-kanagawa.png',
    '/game/art/landmarks-hakone-tokai.png',
    '/game/art/landmarks-kansai-chugoku.png',
    '/game/art/landmarks-iwakuni-kyushu.png',
    '/game/art/landmarks-okinawa.png',
    '/game/radio/car-stereo.css',
    '/game/radio/src/car-stereo.js',
    '/game/radio/src/stream-audio.js',
    '/game/radio/src/game-audio-config.js',
    '/game/radio/src/i18n.js',
    '/game/radio/locales/ja.json',
    '/game/radio/src/vendor/HLS-LICENSE.txt',
  ]) {
    const resource = await get(path);
    assert.equal(resource.status, 200, path);
    assert.equal(resource.headers.get('x-content-type-options'), 'nosniff');
  }
  await checkServedHlsModule(
    await get('/game/radio/src/vendor/hls.light.min.mjs'),
  );
  for (const path of [
    '/game-nightfall/main.js',
    '/game-nightfall/style.css',
    '/game-nightfall/assets/brand/gyaruinthemix-logo.png',
    '/game-test/main.js',
    '/game-test/src/stream-audio.js',
  ]) {
    assert.equal((await get(path)).status, 404, path);
  }
  const main = await get('/');
  assert.doesNotMatch(
    main.headers.get('content-security-policy'),
    /soundcloud|media-src|blob:/,
  );
  assert.doesNotMatch(await main.text(), /\/game(?:-nightfall)?(?:\/|["\s<>])/);
  assert.doesNotMatch(
    await (await get('/sitemap.xml')).text(),
    /\/game(?:-happy|-nightfall)?(?:\/|["\s<>])/,
  );
  assert.match(await (await get('/robots.txt')).text(), /Disallow: \/game\//);
  assert.match(
    await (await get('/robots.txt')).text(),
    /Disallow: \/game-nightfall\//,
  );
  assert.equal((await get('/game-nightfall/not-a-real-asset.png')).status, 404);
  console.log(
    'PASS unlisted game route, subpath assets, scoped CSP and existing home isolation',
  );
}
