import assert from 'node:assert/strict';
import { checkGameAudioRuntime } from './check-game-audio-runtime.mjs';
import { checkWwwRedirect } from './check-www-redirect.mjs';
import { checkGameTest } from './check-game-test.mjs';

// Run once in a fresh process for each container lifecycle phase. Never retain
// fetch/http keep-alive pools across the parent's synchronous Docker restarts.
const base = new URL(process.argv[2] || 'http://127.0.0.1:8089');
assert.equal(base.protocol, 'http:');
assert.equal(base.hostname, '127.0.0.1');
assert.equal(base.username, '');
assert.equal(base.password, '');
assert.ok(['false', 'true'].includes(process.env.GAME_AUDIO_ENABLED));
await checkGameAudioRuntime(base, {
  enabled: process.env.GAME_AUDIO_ENABLED === 'true',
});
await checkWwwRedirect(base);
await checkGameTest(base);
const communityEnabled = process.env.COMMUNITY_ENABLED === 'true';
const legacy = await fetch(new URL('/community-demo/', base), {
  redirect: 'manual',
});
assert.equal(legacy.status, 308);
assert.equal(legacy.headers.get('location'), '/community/');
if (communityEnabled) {
  const english = await fetch(new URL('/en/community/', base), {
    redirect: 'manual',
  });
  assert.equal(english.headers.get('location'), '/community/?lang=en');
  const status = await fetch(new URL('/community/status.json', base));
  assert.deepEqual(await status.json(), { enabled: true });
}
const page = await fetch(new URL('/community/', base));
const health = await fetch(new URL('/api/community/health', base));
assert.equal(page.status, communityEnabled ? 200 : 404);
assert.equal(health.status, communityEnabled ? 200 : 404);
if (communityEnabled) {
  const csp = page.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self';/);
  assert.match(csp, /img-src 'self' data: blob:;/);
  assert.doesNotMatch(csp, /unsafe-inline/);
  assert.match(health.headers.get('cache-control'), /no-store/);
  assert.deepEqual(await health.json(), { status: 'ok' });
  const photo = await fetch(new URL('/api/community/photos/example', base));
  assert.equal(photo.status, 401);
  assert.match(photo.headers.get('cache-control'), /no-store/);
  for (const asset of [
    'app.js',
    'model.js',
    'panels.js',
    'style.css',
    'panels.css',
  ]) {
    const response = await fetch(new URL(asset, page.url));
    assert.equal(response.status, 200, asset);
    await response.body.cancel();
  }
}
