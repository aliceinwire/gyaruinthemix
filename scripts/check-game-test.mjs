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
    ['/game-nightfall', '/game-nightfall/'],
    ['/game-nightfall?lang=en', '/game-nightfall/?lang=en'],
    ['/game', '/game/'],
    ['/game?lang=en', '/game/?lang=en'],
    ['/game-happy', '/game/'],
    ['/game-happy/?lang=it', '/game/?lang=it'],
    ['/game-happy/art/sprites.png', '/game/art/sprites.png'],
    ['/game-test', '/game-nightfall/'],
    ['/game-test?lang=en', '/game-nightfall/?lang=en'],
    ['/game-test/', '/game-nightfall/'],
    ['/game-test/?lang=en', '/game-nightfall/?lang=en'],
    ['/game-test/index.html?lang=it', '/game-nightfall/index.html?lang=it'],
    [
      '/game-test/src/stream-audio.js?v=1%202',
      '/game-nightfall/src/stream-audio.js?v=1%202',
    ],
    [
      '/game-test/assets/brand/gyaruinthemix-logo.png',
      '/game-nightfall/assets/brand/gyaruinthemix-logo.png',
    ],
  ]) {
    const redirect = await get(from);
    assert.equal(redirect.status, 308, from);
    assert.equal(redirect.headers.get('location'), to, from);
    assert.equal((await get(to)).status, 200, to);
  }
  const page = await get('/game-nightfall/');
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
    '/game-nightfall/main.js',
    '/game-nightfall/style.css',
    '/game-nightfall/frame.css',
    '/game-nightfall/car-stereo.css',
    '/game-nightfall/src/audio.js',
    '/game-nightfall/src/game-audio-config.js',
    '/game-nightfall/src/car-stereo.js',
    '/game-nightfall/src/stream-audio.js',
    '/game-nightfall/src/journey.js',
    '/game-nightfall/src/frame.js',
    '/game-nightfall/src/pace.js',
    '/game-nightfall/src/street-culture.js',
    '/game-nightfall/src/street-culture-art.js',
    '/game-nightfall/src/encounter-director.js',
    '/game-nightfall/src/run-build.js',
    '/game-nightfall/src/tour-rpg.js',
    '/game-nightfall/src/tour-story.js',
    '/game-nightfall/src/tour-director.js',
    '/game-nightfall/src/tour-settings.js',
    '/game-nightfall/src/performance.js',
    '/game-nightfall/src/road-feedback.js',
    '/game-nightfall/src/road-surface.js',
    '/game-nightfall/src/umbrella-art.js',
    '/game-nightfall/assets/brand/gyaruinthemix-logo.png',
    '/game-nightfall/build-info.json',
  ]) {
    const resource = await get(path);
    assert.equal(resource.status, 200, path);
    assert.equal(resource.headers.get('x-content-type-options'), 'nosniff');
  }
  await checkServedHlsModule(
    await get('/game-nightfall/src/vendor/hls.light.min.mjs'),
  );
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
