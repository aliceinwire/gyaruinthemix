import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import {
  CITY_PROFILES,
  cityProfile,
} from '../src/games/happy/city-profiles.js';
import { CITY_SHEETS } from '../src/games/happy/city-art.js';
import {
  streetMaterial,
  drawStreetRow,
} from '../src/games/happy/city-roads.js';
import * as R from '../src/games/happy/route.js';
import { objects } from '../src/games/happy/world.js';
import { PALETTE } from '../src/games/happy/renderer.js';
import {
  portCityProp,
  VEGETATION_KINDS,
  createCityScenery,
} from '../src/games/happy/city-scenery.js';

test('all 34 cities own their buildings, district and road treatment', () => {
  assert.deepEqual(
    Object.keys(CITY_PROFILES),
    R.SCENES.map((s) => s.name),
  );
  assert.deepEqual(
    CITY_SHEETS.flatMap((s) => s.cities),
    R.SCENES.map((s) => s.name),
  );
  assert.equal(
    new Set(Object.values(CITY_PROFILES).map((s) => s.district)).size,
    34,
  );
  assert.equal(
    new Set(
      Object.values(CITY_PROFILES).map((s) =>
        JSON.stringify([s.treatment, s.walk, s.dash, s.gap, s.colors, s.ridge]),
      ),
    ).size,
    34,
  );
  assert.throws(() => cityProfile('UNKNOWN'), /Unknown city/);
  assert.equal(PALETTE.length, 64);
});

test('the street atlases contain 102 different transparent building silhouettes', async () => {
  const hashes = new Set();
  let count = 0;
  for (const sheet of CITY_SHEETS) {
    const bytes = await readFile(
      new URL(`../public${sheet.src}`, import.meta.url),
    );
    const image = sharp(bytes),
      metadata = await image.metadata(),
      width = metadata.width / sheet.cities.length,
      height = metadata.height / 3;
    assert.ok(metadata.hasAlpha);
    for (let row = 0; row < 3; row++)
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
        count++;
      }
  }
  assert.equal(count, 102);
  assert.equal(hashes.size, 102);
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
  for (const scene of R.SCENES) {
    const found = new Set(),
      city = cityProfile(scene.name);
    for (const offset of [2, 5, scene.duration * 0.65])
      for (const o of objects(R.distanceAt(scene.start + offset))) {
        if (o.type !== 'prop' || o.city !== scene.name) continue;
        assert.ok(
          ['cityBuildings', 'cityScenery'].includes(o.family),
          `${scene.name}: ${o.family}`,
        );
        assert.ok(o.kind >= city.index * 3 && o.kind < city.index * 3 + 3);
        if (o.family === 'cityBuildings') found.add(o.kind % 3);
      }
    assert.equal(
      found.size,
      3,
      `${scene.name}: all three building designs are used`,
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
          prop.kind >= city.index * 3 && prop.kind < city.index * 3 + 3,
        );
        assert.ok(prop.width > 20 && prop.width < 100);
        if (prop.family === 'cityBuildings') kinds.add(prop.kind);
      }
    assert.equal(kinds.size, 3);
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
