import assert from 'node:assert/strict';
import test from 'node:test';
import * as R from '../src/games/happy/route.js';
import { motion } from '../src/games/happy/renderer.js';
import { objects } from '../src/games/happy/world.js';
import { structureSpan } from '../src/games/happy/road-structures.js';
import { TUNNELS } from '../src/games/happy/tunnels.js';

const gallery = TUNNELS.find(
  (t) => t.city === 'HAKONE' && t.kind === 'gallery',
);

test('Old Tokaido opens away from the bypass, with only a low rail between portals', () => {
  for (const tunnel of TUNNELS) {
    if (tunnel.fork && tunnel.kind === 'gallery')
      assert.equal(tunnel.openSide, tunnel.side);
  }
  const travel = gallery.start - 100;
  const spans = objects(travel, { hakone: -1 })
    .filter((o) => o.type === 'retaining' || o.kind === 'guard')
    .map((o) => ({ ...o, ...structureSpan(o, { travel }) }))
    .sort((a, b) => a.near - b.near);
  const walls = spans.filter((o) => o.type === 'retaining');
  assert.ok(
    walls.every(
      (o) => travel + o.far <= gallery.start || travel + o.near >= gallery.end,
    ),
  );
  assert.ok(walls.some((o) => travel + o.far === gallery.start));
  assert.ok(walls.some((o) => travel + o.near === gallery.end));
  let edge = gallery.start;
  for (const o of spans) {
    if (o.type === 'rail' && o.kind === 'guard' && travel + o.near <= edge)
      edge = Math.max(edge, travel + o.far);
  }
  assert.ok(edge >= gallery.end);
});

test('mountain and bridge barriers meet at shared endpoints without gaps', () => {
  for (const city of [
    'ATSUGI',
    'HAKONE',
    'FUJISAWA',
    'HAMAMATSU',
    'SHIMONOSEKI',
  ]) {
    const scene = R.SCENES.find((s) => s.name === city),
      m = motion(scene.start + 5, { hakone: -1 }),
      barriers = objects(m.travel).filter((o) =>
        ['retaining', 'rail'].includes(o.type),
      );
    for (const type of ['retaining', 'rail']) {
      const spans = barriers
        .filter((o) => o.type === type)
        .sort((a, b) => a.world - b.world);
      for (let i = 1; i < spans.length; i++) {
        const a = spans[i - 1],
          b = spans[i];
        if (a.style !== b.style || a.kind !== b.kind || b.world - a.world > 40)
          continue;
        const far = structureSpan(a, m).far,
          near = structureSpan(b, m).near;
        assert.ok(
          Math.abs(far - near) < 1e-7,
          `${city} ${type} leaves no seam`,
        );
        const aPoint = R.point(far, m),
          bPoint = R.point(near, m);
        for (const key of ['center', 'half', 'y'])
          assert.ok(
            Math.abs(aPoint[key] - bPoint[key]) < 1e-7,
            `${city} ${type} ${key}`,
          );
      }
    }
  }
});

test('the nearest wall segment survives crossing the camera plane and a world bin', () => {
  const scene = R.SCENES.find((s) => s.name === 'HAKONE');
  for (
    let travel = R.distanceAt(scene.start + 1);
    travel < R.distanceAt(scene.end - 1);
    travel += 3.1
  ) {
    const walls = objects(travel)
      .filter((o) => o.type === 'retaining')
      .sort((a, b) => a.z - b.z);
    if (travel + 8 >= gallery.start && travel + 8 < gallery.end) {
      assert.ok(
        walls.every(
          (o) => travel + structureSpan(o, { travel }).near >= gallery.end,
        ),
      );
      continue;
    }
    assert.ok(walls.length > 1);
    assert.equal(structureSpan(walls[0], { travel }).near, 8);
    assert.ok(structureSpan(walls[0], { travel }).far > 8);
  }
});

test('Hakone wall visibility includes its near half below the segment centre', () => {
  const scene = R.SCENES.find((s) => s.name === 'HAKONE');
  for (const offset of [5, 7.8, 10.2, 13.2, 15]) {
    const m = motion(scene.start + offset, { hakone: -1 });
    m.geometry = R.geometry(m);
    const walls = objects(m.travel).filter(
      (o) => o.type === 'retaining' && o.z > 40 && o.z < 100,
    );
    if (m.travel >= gallery.start && m.travel + 100 <= gallery.end) {
      assert.equal(walls.length, 0);
      continue;
    }
    assert.ok(walls.some((wall) => wall.length === 25));
    for (const wall of walls) {
      const near = structureSpan(wall, m).near,
        foot = R.point(near, m).y;
      // The short cap at a portal may project to less than a pixel.
      if (wall.length === 25)
        assert.ok(
          foot > m.geometry.clipAt(wall.z) + 3,
          'The old centre mask cut off the wall foot',
        );
      assert.ok(
        m.geometry.clipAt(near) >= foot - 1,
        'The near edge remains visible',
      );
    }
  }
});
