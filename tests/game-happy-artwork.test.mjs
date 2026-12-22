import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { RIVALS } from '../src/games/happy/rival-roster.js';
import {
  LANDMARK_SHEETS,
  LANDMARK_ART,
} from '../src/games/happy/landmark-art.js';
import { LANDMARKS, landmarkArtCell } from '../src/games/happy/landmarks.js';
import { CITY_ART_SHEETS } from '../src/games/happy/city-art.js';
import { CRASH_ART } from '../src/games/happy/crash-characters.js';
import { createTranslator } from '../public/game/radio/src/i18n.js';

test('the city stamp plays once and leaves the reduced-motion ticket as its final frame', async () => {
  const art = new URL('../public/game/art/', import.meta.url);
  const animated = await readFile(new URL('city-stamp.gif', art));
  const still = await readFile(new URL('city-stamp.png', art));
  const { pages, loop, delay } = await sharp(animated, {
    animated: true,
  }).metadata();
  assert.ok(pages > 1);
  assert.equal(loop, 1);
  assert.equal(
    delay.reduce((sum, ms) => sum + ms, 0),
    2400,
  );
  assert.deepEqual(
    await sharp(animated, { page: pages - 1 })
      .ensureAlpha()
      .raw()
      .toBuffer(),
    await sharp(still).ensureAlpha().raw().toBuffer(),
  );
});

test('every city landmark owns a distinct transparent sprite with no generic fallback', async () => {
  const expected = LANDMARKS.map((site) => `${site.city}/${site.name}`);
  assert.equal(LANDMARK_ART.size, expected.length);
  assert.deepEqual([...LANDMARK_ART.keys()].sort(), expected.sort());
  assert.equal(new Set(LANDMARKS.map(landmarkArtCell)).size, expected.length);
  assert.throws(
    () => landmarkArtCell({ city: 'HAKONE', name: 'UNKNOWN', kind: 'shrine' }),
    /Missing landmark artwork/,
  );
  const hashes = new Set();
  for (const sheet of LANDMARK_SHEETS) {
    const bytes = await readFile(
      new URL(`../public${sheet.src}`, import.meta.url),
    );
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
    assert.equal(bytes[25], 6, 'The atlas preserves RGBA transparency');
    const { data, info } = await sharp(bytes)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const w = info.width / sheet.columns,
      h = info.height / sheet.rows;
    for (let cell = 0; cell < sheet.sites.length; cell++) {
      if (!sheet.sites[cell]) continue;
      const pixels = [],
        alpha = [];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i =
            ((Math.floor(cell / sheet.columns) * h + y) * info.width +
              (cell % sheet.columns) * w +
              x) *
            4;
          pixels.push(...data.subarray(i, i + 4));
          alpha.push(data[i + 3]);
        }
      assert.ok(
        alpha.filter((a) => a < 16).length > w * h * 0.12,
        `${sheet.sites[cell]} has a clear silhouette`,
      );
      assert.ok(
        alpha.filter((a) => a > 220).length > 150,
        `${sheet.sites[cell]} has visible artwork`,
      );
      hashes.add(
        createHash('sha256').update(Buffer.from(pixels)).digest('hex'),
      );
    }
  }
  assert.equal(
    hashes.size,
    expected.length,
    'No two cities share artwork pixels',
  );
});

test('the artwork loader waits for every city atlas, caches success and retries a missing atlas', async () => {
  const previousImage = globalThis.Image,
    previousDocument = globalThis.document;
  const requested = [];
  let fail = true;
  globalThis.Image = class {
    set src(value) {
      this.path = value;
      requested.push(value);
      queueMicrotask(() =>
        fail && value.endsWith('streets-southern-islands-neighborhoods.png')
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
    assert.deepEqual(
      loaded.landmarkSheets.map((sheet) => sheet.path),
      LANDMARK_SHEETS.map((sheet) => sheet.src),
    );
    assert.equal(await assets(), loaded);
    assert.equal(
      requested.length,
      2 * (6 + RIVALS.length + LANDMARK_SHEETS.length + CITY_ART_SHEETS.length),
    );
    assert.deepEqual(
      loaded.citySheets.map((sheet) => sheet.path),
      CITY_ART_SHEETS.map((sheet) => sheet.src),
    );
    assert.equal(loaded.crashSheet.path, CRASH_ART.src);
    assert.equal(loaded.arrivalCrew.path, '/game/art/arrival-crew.webp');
    assert.equal(loaded.souvenirs.path, '/game/art/japan-souvenirs.png');
    assert.equal(loaded.crossings.path, '/game/art/japan-crossings.png');
    assert.deepEqual(
      Object.values(loaded.rivalCars).map((image) => image.path),
      RIVALS.map(({ id }) => '/game/art/' + id + '-roadster.png'),
    );
    assert.equal(loaded.vegetationSheet.path, '/game/art/vegetation.png');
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

test('each rival has distinct driver and rear artwork matching her collision width', async () => {
  assert.equal(RIVALS.length, 11);
  const art = new Set();
  for (const rival of RIVALS) {
    for (const role of ['portrait', 'roadster']) {
      const file = new URL(
        `../public/game/art/${rival.id}-${role}.png`,
        import.meta.url,
      );
      const { data, info } = await sharp(await readFile(file))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      assert.equal(info.width, role === 'portrait' ? 80 : rival.width);
      assert.ok(data.some((v, i) => i % 4 === 3 && v === 0));
      assert.ok(data.some((v, i) => i % 4 === 3 && v > 245));
      if (role === 'roadster') {
        // Above the windscreen the passenger side is open and the driver is visible.
        const row = Math.floor(info.height * 0.16);
        const opaque = (x) => data[4 * (row * info.width + x) + 3] > 128;
        const columns = Array.from({ length: info.width }, (_, x) => x);
        assert.ok(!columns.slice(0, info.width * 0.4).some(opaque), rival.id);
        assert.ok(
          columns.slice(info.width / 2).filter(opaque).length >= 5,
          rival.id,
        );
      }
      art.add(createHash('sha256').update(data).digest('hex'));
    }
  }
  assert.equal(art.size, 2 * RIVALS.length);
});

test('each of the five crossing scenes has a distinct nonempty panorama', async () => {
  const file = await readFile(
    new URL('../public/game/art/japan-crossings.png', import.meta.url),
  );
  const { data, info } = await sharp(file)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [320, 700]);
  const size = 320 * 140 * info.channels;
  const panels = new Set();
  for (let i = 0; i < 5; i++) {
    const pixels = data.subarray(i * size, (i + 1) * size);
    assert.ok(new Set(pixels).size > 32);
    panels.add(createHash('sha256').update(pixels).digest('hex'));
  }
  assert.equal(panels.size, 5);
});
