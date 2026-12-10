import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { requestServer } from '../playlist/requests.mjs';

const origin = 'https://gyaruinthemix.com';
const song = {
  artist: 'Artist',
  title: 'Song',
  url: 'https://music.apple.com/jp/song/example/123',
};

async function start(t, filename) {
  const server = requestServer({ filename, origin });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const endpoint =
    'http://127.0.0.1:' + server.address().port + '/api/playlist-requests';
  return (fields = song, headers = {}, method = 'POST') =>
    fetch(endpoint, {
      method,
      headers: { origin, accept: 'application/json', ...headers },
      body: method === 'POST' ? new URLSearchParams(fields) : undefined,
    });
}

test('song submissions persist across instances and simultaneous retries store one copy', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'playlist-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'inbox.sqlite');
  const post = await start(t, file);
  const again = await start(t, file);
  for (const response of await Promise.all([post(), again()])) {
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { received: true });
  }
  for (const reason of ['artist', 'theme', 'both']) {
    const res = await post(
      { ...song, reason, locale: 'en' },
      { origin: 'null', 'sec-fetch-site': 'same-origin', accept: 'text/html' },
    );
    assert.equal(res.status, 201);
    assert.match(await res.text(), /href="\/en\/playlist\/"/);
  }
  const db = new DatabaseSync(file, { readOnly: true });
  const rows = db
    .prepare('SELECT artist, title, url, reason FROM requests ORDER BY id')
    .all();
  db.close();
  assert.deepEqual(
    rows.map((row) => ({ ...row })),
    ['general', 'artist', 'theme', 'both'].map((reason) => ({
      ...song,
      reason,
    })),
  );
});

test('inbox rejects invalid, oversized and cross-site posts and cannot be read over HTTP', async (t) => {
  const post = await start(t, ':memory:');
  for (const invalid of [
    { artist: ' ' },
    { title: '' },
    { artist: 'x'.repeat(161) },
    { url: 'javascript:alert(1)' },
    { url: 'http://example.org' },
    { url: 'https://me:pw@example.org' },
    { reason: 'other' },
  ])
    assert.equal((await post({ ...song, ...invalid })).status, 400);
  assert.equal((await post({ ...song, title: 'a'.repeat(17000) })).status, 413);
  assert.equal(
    (await post(song, { origin: 'https://another.example' })).status,
    403,
  );
  assert.equal(
    (await post(song, { origin: 'null', 'sec-fetch-site': 'cross-site' }))
      .status,
    403,
  );
  assert.equal(
    (await post(song, { 'content-type': 'text/plain' })).status,
    415,
  );
  assert.equal((await post(song, {}, 'GET')).status, 405);
});

test('unavailable storage never acknowledges a request', async (t) => {
  const post = await start(
    t,
    join(tmpdir(), 'missing-playlist-dir', 'inbox.sqlite'),
  );
  assert.equal((await post()).status, 503);
});
