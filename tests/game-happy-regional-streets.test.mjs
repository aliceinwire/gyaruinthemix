import assert from 'node:assert/strict';
import test from 'node:test';
import { JAPAN_SCENES } from '../src/games/happy/itinerary.js';
import { japanRoad, drawJapanFlurries } from '../src/games/happy/japan-road.js';
import { regionalSprites } from '../src/games/happy/regional-art.js';
import { drawStreetRow } from '../src/games/happy/city-roads.js';
import { geometry, PLAYER_Z } from '../src/games/happy/route.js';
import { rasterizeTunnels } from '../src/games/happy/tunnels.js';
import { motion, PALETTE } from '../src/games/happy/renderer.js';

const scene = (name) =>
  Object.values(JAPAN_SCENES)
    .flat()
    .find((s) => s.name === name);
const districts = {
  CHIBA: ['TONYA-CHO', 'SOGA'],
  SENDAI: ['HIROSE', 'ORITATE'],
  SAPPORO: ['KITA 18', 'KITA 34'],
};
function scenery(road) {
  const all = [];
  for (let w = road.start; w < road.end; w += 600)
    all.push(
      ...road.objects(w - 10).filter((o) => o.world >= w && o.world < w + 600),
    );
  return all;
}

test('local artwork stays in bounds and every sprite is used on its own street', (t) => {
  const prev = globalThis.document;
  t.after(() => {
    if (prev === undefined) delete globalThis.document;
    else globalThis.document = prev;
  });
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      const canvas = {
        getContext() {
          const pixels = (canvas.pixels = new Uint32Array(
            canvas.width * canvas.height,
          ));
          return {
            fillRect(x, y, w, h) {
              assert.ok([x, y, w, h].every(Number.isInteger));
              assert.ok(
                w > 0 &&
                  h > 0 &&
                  x >= 0 &&
                  y >= 0 &&
                  x + w <= canvas.width &&
                  y + h <= canvas.height,
                [x, y, w, h, canvas.width, canvas.height].join(','),
              );
              const colour = Number.parseInt(this.fillStyle.slice(1), 16);
              for (let row = y; row < y + h; row++)
                pixels.fill(
                  colour,
                  row * canvas.width + x,
                  row * canvas.width + x + w,
                );
            },
          };
        },
      };
      return canvas;
    },
  };
  const art = regionalSprites(() => {});
  const used = new Set();
  for (const name of Object.keys(districts)) {
    const objects = scenery(japanRoad(scene(name)));
    const local = objects.filter((o) => o.family === 'regional');
    assert.ok(local.some((o) => o.category === 'building'));
    assert.ok(local.some((o) => o.category === 'background'));
    assert.ok(!objects.some((o) => o.family === 'cityBuildings'));
    const kinds = new Set(local.map((o) => o.kind));
    for (const kind of kinds) {
      assert.ok(!used.has(kind), kind);
      used.add(kind);
      const sprite = art[kind];
      assert.ok(new Set(sprite.pixels).size >= 6, kind);
      assert.ok(sprite.pixels.slice(-sprite.width).some(Boolean), kind);
    }
  }
  assert.deepEqual(used, new Set(Object.keys(art)));
});

test('district boards are fixed to driving vertices and clear of water and tunnels', () => {
  for (const [name, labels] of Object.entries(districts)) {
    const road = japanRoad(scene(name));
    const all = scenery(road);
    const boards = all.filter((o) => o.type === 'japanSign');
    assert.deepEqual(
      boards.map((o) => o.district),
      labels,
    );
    for (const o of boards) assert.ok(road.stations.includes(o.world));
    for (const o of all) {
      if (o.type === 'rail') continue;
      assert.ok(!road.bridgeAt(o.world));
      assert.ok(
        !road.tunnels?.some((t) => o.world >= t.start && o.world < t.end),
      );
      if (name === 'CHIBA' && o.type === 'prop') assert.equal(o.side, -1);
    }
  }
});

test('approach shows the same buildings, signs and portals through the city boundary', () => {
  for (const [origin, destination] of [
    ['TOKYO', 'CHIBA'],
    ['FUKUSHIMA', 'SENDAI'],
    ['HAKODATE', 'SAPPORO'],
  ]) {
    const from = scene(origin);
    const routeChoices = { japan: from.region };
    const before = motion(from.end - 0.000001, routeChoices, {
      checkpoint: from.index,
      routeChoices,
      drive: { path: origin === 'TOKYO' ? 'tokyoBay' : from.region },
    });
    const city = japanRoad(scene(destination));
    const visible = (r, travel) =>
      r
        .objects(travel)
        .filter((o) => o.family === 'regional' || o.district)
        .map((o) => [o.district ?? o.kind, o.side, o.z]);
    const a = visible(before.japan, before.travel),
      b = visible(city, city.start - PLAYER_Z);
    assert.ok(a.length > 0);
    assert.equal(a.length, b.length);
    for (const [i, [kind, side, z]] of a.entries()) {
      assert.equal(kind, b[i][0]);
      assert.equal(side, b[i][1]);
      assert.ok(Math.abs(z - b[i][2]) < 0.001);
    }
    for (const [i, tunnel] of (city.tunnels ?? []).entries()) {
      const ahead = before.japan.tunnels[i];
      for (const key of ['start', 'end'])
        assert.ok(
          Math.abs(ahead[key] - before.japan.end - (tunnel[key] - city.start)) <
            0.001,
        );
    }
  }
});

test('Sendai leaves the shopping street before crossing the river and entering the hills', () => {
  const s = scene('SENDAI'),
    road = japanRoad(s);
  const [first, second] = road.tunnels;
  assert.equal(road.deck.kind, 'river');
  assert.equal(road.deck.end, first.start);
  assert.ok(first.end < second.start && second.end < road.end);
  const all = scenery(road);
  assert.ok(
    all
      .filter((o) => o.category === 'building')
      .every((o) => o.world < road.deck.start),
  );
  assert.ok(all.some((o) => o.category === 'nature' && o.world > second.end));
  for (const [start, end] of s.tunnelSpans) {
    const m = motion(s.start + (s.duration * (start + end)) / 2, {
      japan: s.region,
    });
    m.geometry = geometry(m);
    const raster = rasterizeTunnels(m);
    assert.ok(raster.colors.some(Boolean));
    assert.equal(raster.colors[(268 - 32) * 320 + 160], 0);
    let leaves = 0;
    drawJapanFlurries(
      {
        fillRect() {
          leaves++;
        },
      },
      { ...m, tunnel: true },
    );
    assert.equal(leaves, 0);
  }
});

test('verge details stay off the lanes, the bay and bridge decks', () => {
  const cross = { union: [{ left: 86, right: 234 }] };
  for (const name of Object.keys(districts)) {
    const { mat } = japanRoad(scene(name));
    const pixels = (street, world, bridge = false) => {
      const row = new Array(320);
      const ctx = {
        fillRect(x, y, w) {
          for (let i = x; i < x + w; i++) row[i] = this.fillStyle;
        },
      };
      drawStreetRow(
        ctx,
        { world, scale: 0.5, y: 210 },
        cross,
        street,
        PALETTE,
        bridge,
      );
      return row;
    };
    assert.deepEqual(pixels(mat, 0, true), new Array(320));
    for (let world = 0; world < 160; world++) {
      const base = pixels({ ...mat, verge: null }, world),
        withVerge = pixels(mat, world);
      assert.deepEqual(withVerge.slice(86, 234), base.slice(86, 234));
      assert.notDeepEqual(withVerge.slice(0, 86), base.slice(0, 86));
      if (name === 'CHIBA')
        assert.deepEqual(withVerge.slice(234), base.slice(234));
    }
  }
});
