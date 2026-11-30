import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { LANDMARKS, landmarkArtCell } from '../src/games/happy/landmarks.js';
import { createTranslator } from '../public/game/radio/src/i18n.js';

test('the landmark atlas contains transparent artwork and distinct castle styles', async () => {
  const bytes = await readFile(
    new URL('../public/game/art/landmarks.png', import.meta.url),
  );
  assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
  assert.equal(bytes.readUInt32BE(16), bytes.readUInt32BE(20));
  assert.ok(bytes.readUInt32BE(16) >= 1024);
  assert.equal(bytes[25], 6, 'The atlas preserves RGBA transparency');
  const cells = LANDMARKS.map(landmarkArtCell).filter(
    (cell) => cell !== undefined,
  );
  assert.equal(new Set(cells).size, 16);
  const castles = ['HIMEJI', 'KUMAMOTO', 'OSAKA'].map((city) =>
    landmarkArtCell(
      LANDMARKS.find((site) => site.city === city && site.kind === 'castle'),
    ),
  );
  assert.equal(
    new Set(castles).size,
    3,
    'White plaster, black timber and copper roofs have distinct artwork',
  );
});

test('the artwork loader waits for both atlases, caches success and retries a missing atlas', async () => {
  const previousImage = globalThis.Image,
    previousDocument = globalThis.document;
  const requested = [];
  let fail = true;
  globalThis.Image = class {
    set src(value) {
      this.path = value;
      requested.push(value);
      queueMicrotask(() =>
        fail && value.endsWith('landmarks.png')
          ? this.onerror()
          : this.onload(),
      );
    }
  };
  globalThis.document = {
    createElement: () => ({ getContext: () => ({ drawImage() {} }) }),
  };
  try {
    const { assets } = await import('../src/games/happy/assets.js');
    await assert.rejects(assets(), /Artwork unavailable/);
    fail = false;
    const first = assets(),
      second = assets();
    assert.equal(first, second);
    const loaded = await first;
    assert.ok(loaded.cars.length > 1);
    assert.equal(loaded.landmarkSheet.path, '/game/art/landmarks.png');
    assert.equal(await assets(), loaded);
    assert.equal(requested.length, 4);
  } finally {
    if (previousImage === undefined) delete globalThis.Image;
    else globalThis.Image = previousImage;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('the independent radio keeps Japanese and Italian controls without retired game text', async () => {
  const translator = createTranslator({
    loadCatalog: async (code) =>
      JSON.parse(
        await readFile(
          new URL(`../public/game/radio/locales/${code}.json`, import.meta.url),
          'utf8',
        ),
      ),
  });
  for (const [language, expected] of [
    ['ja', '音量'],
    ['it', 'Volume'],
  ]) {
    await translator.setLanguage(language);
    assert.equal(translator.t('Volume'), expected);
    const catalog = JSON.parse(
      await readFile(
        new URL(
          `../public/game/radio/locales/${language}.json`,
          import.meta.url,
        ),
        'utf8',
      ),
    );
    assert.ok(Object.keys(catalog).length < 50);
    assert.ok(Object.keys(catalog).every((key) => !key.includes('NIGHTFALL')));
  }
});
