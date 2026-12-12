import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import {
  CITY_PROFILES,
  cityProfile,
} from '../src/games/happy/city-profiles.js';
import { CITY_SHEETS, CITY_ART_SHEETS } from '../src/games/happy/city-art.js';
import {
  CITY_BUILDING_VARIANTS,
  buildingVariant,
  buildingKind,
  propDimensions,
  skylineBuildings,
} from '../src/games/happy/building-layout.js';
import {
  streetMaterial,
  drawStreetRow,
} from '../src/games/happy/city-roads.js';
import * as R from '../src/games/happy/route.js';
import { ALL_CITIES, CITY_JUNCTIONS } from '../src/games/happy/itinerary.js';
import { objects } from '../src/games/happy/world.js';
import { PALETTE } from '../src/games/happy/renderer.js';
import {
  portCityProp,
  VEGETATION_KINDS,
  createCityScenery,
} from '../src/games/happy/city-scenery.js';

test('all available cities own their buildings, district and road treatment', () => {
  assert.deepEqual(
    Object.keys(CITY_PROFILES),
    ALL_CITIES.map((s) => s.name),
  );
  assert.deepEqual(
    CITY_SHEETS.flatMap((s) => s.cities),
    ALL_CITIES.map((s) => s.name),
  );
  assert.equal(
    new Set(Object.values(CITY_PROFILES).map((s) => s.district)).size,
    ALL_CITIES.length,
  );
  assert.equal(
    new Set(
      Object.values(CITY_PROFILES).map((s) =>
        JSON.stringify([s.treatment, s.walk, s.dash, s.gap, s.colors, s.ridge]),
      ),
    ).size,
    ALL_CITIES.length,
  );
  assert.throws(() => cityProfile('UNKNOWN'), /Unknown city/);
  assert.equal(PALETTE.length, 64);
});

test('the street atlases contain distinct transparent building silhouettes for every destination', async () => {
  const hashes = new Set(),
    silhouettes = new Set();
  let count = 0;
  for (const sheet of CITY_ART_SHEETS) {
    const bytes = await readFile(
      new URL(`../public${sheet.src}`, import.meta.url),
    );
    const image = sharp(bytes),
      metadata = await image.metadata(),
      width = metadata.width / sheet.cities.length,
      height = metadata.height / sheet.rows;
    assert.ok(metadata.hasAlpha);
    for (let row = 0; row < sheet.rows; row++)
      for (let col = 0; col < sheet.cities.length; col++) {
        const data = await image
          .clone()
          .extract({ left: col * width, top: row * height, width, height })
          .raw()
          .toBuffer();
        let clear = 0,
          solid = 0;
        for (let i = 3; i < data.length; i += 4) {
          clear += data[i] < 16;
          solid += data[i] > 220;
        }
        assert.ok(
          clear > width * height * 0.08,
          `${sheet.cities[col]} ${row}: clear background`,
        );
        assert.ok(solid > 300, `${sheet.cities[col]} ${row}: visible building`);
        hashes.add(createHash('sha256').update(data).digest('hex'));
        silhouettes.add(
          createHash('sha256')
            .update(
              Uint8Array.from({ length: width * height }, (_, i) =>
                data[i * 4 + 3] >= 128 ? 255 : 0,
              ),
            )
            .digest('hex'),
        );
        count++;
      }
  }
  assert.equal(count, ALL_CITIES.length * CITY_BUILDING_VARIANTS);
  assert.equal(hashes.size, count);
  assert.equal(
    silhouettes.size,
    count,
    'Architecture varies in shape, not just colour',
  );
});

test('each street shuffles its city architecture without adjacent duplicates or a three-house cycle', () => {
  for (const name of Object.keys(CITY_PROFILES))
    for (const side of [-1, 1])
      for (const row of [0, 1, 2, 3]) {
        const variants = Array.from({ length: 72 }, (_, i) =>
          buildingVariant(name, i - 18, side, row),
        );
        assert.equal(
          new Set(variants).size,
          row ? 6 : ['NAKANO', 'AKASHI'].includes(name) ? 8 : 9,
        );
        for (let i = 1; i < variants.length; i++)
          assert.notEqual(variants[i], variants[i - 1]);
        assert.ok(
          variants.slice(3).filter((v, i) => v === variants[i]).length < 24,
        );
        assert.deepEqual(
          variants,
          Array.from({ length: 72 }, (_, i) =>
            buildingVariant(name, i - 18, side, row),
          ),
        );
      }
});

test('the Sun Mall entrance occurs once and never fills the ordinary housing rows', () => {
  const entrances = new Set();
  for (let t = 0; t < 12; t += 0.5)
    for (const prop of objects(R.distanceAt(t)))
      if (
        prop.family === 'cityBuildings' &&
        prop.kind === buildingKind('NAKANO', 2)
      ) {
        assert.equal(prop.districtFeature, true);
        entrances.add(prop.world);
      }
  assert.equal(entrances.size, 1);
});

test('horizon houses stay small, grounded and irregularly grouped', () => {
  for (const city of Object.values(CITY_PROFILES)) {
    const skyline = skylineBuildings(city.name),
      max = city.density > 0.75 ? 17 : 9;
    assert.ok(skyline.length > 0);
    assert.ok(skyline.every((b) => b.baseline === 119 && b.height <= max));
    assert.ok(
      skyline.every(
        (b) => (b.height * (city.density > 0.75 ? 48 : 57)) / 120 < 7,
      ),
    );
    assert.ok(
      new Set(skyline.slice(1).map((b, i) => b.x - skyline[i].x)).size > 1,
    );
    assert.ok(skyline.every((b) => city.name !== 'NAKANO' || b.variant !== 2));
  }
});

test('ordinary and background buildings follow the same depth scale down to the horizon', () => {
  const sprite = { width: 120, height: 144, referenceWidth: 160 },
    object = { size: 180, heightScale: 1 },
    near = propDimensions(sprite, object, 22 / 100),
    middle = propDimensions(sprite, object, 22 / 400),
    far = propDimensions(sprite, object, 22 / 1600);
  assert.ok(Math.abs(near.h / middle.h - 4) < 0.1);
  assert.ok(Math.abs(near.w / middle.w - 4) < 0.3);
  assert.ok(
    far.w < 3 && far.h < 3,
    'Distant homes do not grow to a minimum three-pixel facade',
  );
  assert.deepEqual(
    propDimensions(sprite, { ...object, category: 'background' }, 22 / 400),
    middle,
  );
});

test('all city vegetation has detailed transparent artwork for its species', async () => {
  assert.deepEqual(
    new Set(Object.values(CITY_PROFILES).map((s) => s.vegetation)),
    new Set(VEGETATION_KINDS),
  );
  assert.throws(
    () => createCityScenery(PALETTE),
    /Vegetation artwork unavailable/,
  );
  const image = sharp(
      new URL('../public/game/art/vegetation.png', import.meta.url).pathname,
    ),
    metadata = await image.metadata(),
    width = metadata.width / 4,
    height = metadata.height / 4,
    hashes = new Set();
  for (let i = 0; i < 16; i++) {
    const data = await image
      .clone()
      .extract({
        left: (i % 4) * width,
        top: Math.floor(i / 4) * height,
        width,
        height,
      })
      .raw()
      .toBuffer();
    let clear = 0,
      solid = 0;
    for (let j = 3; j < data.length; j += 4) {
      clear += data[j] < 16;
      solid += data[j] > 220;
    }
    assert.ok(
      clear > width * height * 0.08,
      `${VEGETATION_KINDS[i]} transparency`,
    );
    assert.ok(solid > 500, `${VEGETATION_KINDS[i]} visible foliage`);
    hashes.add(createHash('sha256').update(data).digest('hex'));
  }
  assert.equal(hashes.size, 16);
});

test('ordinary buildings and street props are selected from their own city only', () => {
  for (const scene of ALL_CITIES) {
    const fork = CITY_JUNCTIONS.find((j) => j.alternate === scene);
    const choices = fork ? { [fork.id]: 1 } : {};
    const found = new Set(),
      city = cityProfile(scene.name);
    for (let offset = 0; offset < scene.duration; offset += 2)
      for (const o of objects(R.distanceAt(scene.start + offset), choices)) {
        if (o.type !== 'prop' || o.city !== scene.name) continue;
        assert.ok(
          ['cityBuildings', 'cityScenery'].includes(o.family),
          `${scene.name}: ${o.family}`,
        );
        const variants =
          o.family === 'cityBuildings' ? CITY_BUILDING_VARIANTS : 3;
        assert.ok(
          o.kind >= city.index * variants &&
            o.kind < (city.index + 1) * variants,
        );
        if (o.family === 'cityBuildings')
          found.add(o.kind % CITY_BUILDING_VARIANTS);
      }
    assert.equal(
      found.size,
      CITY_BUILDING_VARIANTS,
      `${scene.name}: every building design is used`,
    );
  }
});

test('both ferry shores use the buildings and vegetation of their own city', () => {
  const seen = new Map();
  for (const name of ['KAGOSHIMA', 'NAHA', 'ISHIGAKI']) {
    const city = cityProfile(name),
      kinds = new Set();
    for (let row = 0; row < 3; row++)
      for (let ordinal = -12; ordinal <= 12; ordinal++) {
        const prop = portCityProp(name, ordinal, row);
        assert.equal(prop.city, name);
        assert.ok(
          prop.kind >=
            city.index *
              (prop.family === 'cityBuildings' ? CITY_BUILDING_VARIANTS : 3) &&
            prop.kind <
              (city.index + 1) *
                (prop.family === 'cityBuildings' ? CITY_BUILDING_VARIANTS : 3),
        );
        assert.ok(prop.width > 20 && prop.width < 100);
        if (prop.family === 'cityBuildings') kinds.add(prop.kind);
      }
    assert.equal(kinds.size, CITY_BUILDING_VARIANTS);
    for (const other of seen.values())
      assert.ok([...kinds].every((kind) => !other.has(kind)));
    seen.set(name, kinds);
  }
});

test('road material blends by world location and retains the three drivable lanes', () => {
  for (const scene of R.SCENES) {
    for (const dt of [-0.01, 0, 0.01, 2, scene.duration - 2]) {
      const material = streetMaterial(R.profileAtTime(scene.start + dt));
      for (const key of [
        'land',
        'paving',
        'asphalt',
        'water',
        'curb',
        'stripe',
      ])
        assert.doesNotMatch(material[key], /NaN|undefined/);
      assert.ok(material.walk > 0 && material.dash > 0 && material.gap > 0);
      assert.ok(
        Number.isFinite(material.tileSpacing) && material.tileSpacing > 0,
      );
    }
    const world = R.distanceAt(scene.start + scene.duration / 2);
    assert.equal(R.profileAt(world).width, scene.width);
  }
});

test('tram rails, water channels and harbor curbs draw as separate road features', () => {
  const colors = [];
  const ctx = {
    globalAlpha: 1,
    fillRect() {
      colors.push(this.fillStyle);
    },
  };
  const row = { y: 220, world: 1000, scale: 0.3 },
    cross = { union: [{ left: 60, right: 260 }] };
  for (const [city, expected] of [
    ['MISHIMA', 50],
    ['TOYOHASHI', 37],
    ['NUMAZU', 28],
    ['KYOTO', 59],
  ]) {
    colors.length = 0;
    const profile = cityProfile(city),
      street = streetMaterial({
        from: { name: city },
        to: { name: city },
        mix: 0,
      });
    row.world = city === 'NUMAZU' ? 25 : city === 'KYOTO' ? 0 : 1000;
    drawStreetRow(ctx, row, cross, street, PALETTE, false);
    if (city === 'MISHIMA') assert.ok(colors.includes(street.water));
    else assert.ok(colors.includes(PALETTE[expected]), profile.district);
    colors.length = 0;
    drawStreetRow(ctx, row, cross, street, PALETTE, true);
    assert.equal(colors.length, 0, 'Bridge decks keep their own structure');
  }
});
