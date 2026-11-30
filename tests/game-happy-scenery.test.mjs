import assert from 'node:assert/strict';
import test from 'node:test';
class PathProbe {
  shapes = [];
  current = [];
  rect(x, y, w, h) {
    this.shapes.push([
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]);
  }
  moveTo(x, y) {
    this.current = [[x, y]];
  }
  lineTo(x, y) {
    this.current.push([x, y]);
  }
  closePath() {
    this.shapes.push(this.current);
    this.current = [];
  }
  contains(x, y) {
    let inside = false;
    for (const points of this.shapes)
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const a = points[i],
          b = points[j];
        if (
          a[1] > y !== b[1] > y &&
          x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]
        )
          inside = !inside;
      }
    return inside;
  }
}
globalThis.Path2D = PathProbe;
const R = await import('../src/games/happy/route.js');
const { motion } = await import('../src/games/happy/renderer.js');
const { KANMON_TOWERS, suspensionCableHeight } = await import(
  '../src/games/happy/road-structures.js'
);
const { cityNamed } = await import('../src/games/happy/itinerary.js');
const { objects, landmarkTime } = await import('../src/games/happy/world.js');
const { LANDMARKS } = await import('../src/games/happy/landmarks.js');
const { TUNNELS } = await import('../src/games/happy/tunnels.js');
const { createDepthRaster } = await import(
  '../src/games/happy/depth-raster.js'
);
const { createRoadOcclusion } = await import('../src/games/happy/occlusion.js');
const quad = (x0, y0, x1, y1, z) => [
  { x: x0, y: y0, z },
  { x: x1, y: y0, z },
  { x: x1, y: y1, z },
  { x: x0, y: y1, z },
];
test('landmarks are encountered on open road rather than hidden inside tunnels', () => {
  for (const site of LANDMARKS) {
    const scene = cityNamed(site.city),
      time = landmarkTime(scene, site);
    assert.ok(time >= scene.start + 1 && time < scene.end, site.name);
    assert.ok(
      TUNNELS.filter((t) => t.city === site.city).every(
        (t) => time < t.startTime - 0.75 || time > t.endTime + 0.75,
      ),
      site.name,
    );
  }
});

test('surface depth is independent of drawing order and adjacent triangles have no gaps', () => {
  const raster = createDepthRaster(8, 0, 8);
  raster.face(quad(0, 0, 8, 8, 100), 2);
  raster.face(quad(2, 2, 6, 6, 20), 8);
  raster.face(quad(0, 0, 8, 8, 150), 5);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const close = x >= 2 && x < 6 && y >= 2 && y < 6,
        i = y * 8 + x;
      assert.equal(raster.colors[i], close ? 9 : 3);
      assert.equal(raster.depth[i], close ? 20 : 100);
    }
});
test('surface interpolation uses reciprocal depth and keeps nearer terrain visible', () => {
  const r = createDepthRaster(8, 0, 8);
  r.face(
    [
      { x: 0, y: 0, z: 10 },
      { x: 8, y: 0, z: 40 },
      { x: 0, y: 8, z: 40 },
    ],
    3,
  );
  // The pixel centre (2.5,2.5) has barycentric weights 3/8,5/16,5/16.
  assert.ok(
    Math.abs(r.depth[2 * 8 + 2] - 1 / (0.375 / 10 + 0.625 / 40)) < 1e-5,
  );
  const rows = Array.from({ length: 8 }, () => ({ z: 15 }));
  r.clear(rows);
  r.face(quad(-100, -100, 100, 100, 20), 7);
  assert.ok(r.colors.every((c) => c === 0));
  r.face(quad(-100, -100, 100, 100, 10), 7);
  assert.ok(r.colors.every((c) => c === 8));
});
test('tunnel masks hide distant sprites, retain foreground sprites and reset between frames', () => {
  const raster = createDepthRaster(8, 0, 8),
    calls = [],
    ctx = { clip: (path, rule) => calls.push({ path, rule }) };
  raster.face(quad(2, 1, 6, 7, 20), 3);
  assert.equal(raster.clip(ctx, 10), true);
  assert.equal(calls.length, 0);
  assert.equal(raster.clip(ctx, 30), true);
  assert.equal(calls[0].rule, 'evenodd');
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++)
      assert.equal(
        calls[0].path.contains(x + 0.5, y + 0.5),
        !(x >= 2 && x < 6 && y >= 1 && y < 7),
      );
  assert.equal(raster.clip(ctx, 30, { x: 2, y: 1, w: 4, h: 6 }), false);
  raster.clear();
  assert.equal(raster.clip(ctx, 30), true);
  assert.equal(calls.length, 1);
});
test('below-deck structures use exact road occlusion instead of a coarser sign mask', () => {
  const rows = [];
  for (let y = 100; y < 120; y++)
    rows[y] = { z: 95, world: 95, center: 160, half: 30, scale: 22 / 95 };
  const masks = createRoadOcclusion({ travel: 0, geometry: { rows } });
  assert.equal(masks.mask(100, true).contains(160, 110), false);
  assert.equal(masks.mask(100, true).contains(40, 110), true);
  assert.equal(masks.mask(100).contains(160, 110), true);
});
test('Kanmon cable anchors meet both towers and sag above road clearance', () => {
  for (const u of KANMON_TOWERS)
    assert.ok(Math.abs(suspensionCableHeight(u) - 860) < 1e-8);
  assert.equal(suspensionCableHeight(0.5), 90);
  for (let u = 0; u <= 1; u += 0.01)
    assert.ok(suspensionCableHeight(u) >= 90 - 1e-8);
  const s = cityNamed('SHIMONOSEKI'),
    range = R.bridgeRange(s),
    towers = objects(range.start - 1).filter(
      (o) => o.type === 'tower' && o.style === 'kanmon',
    );
  assert.equal(towers.length, 2);
});
test('lake bridge piers, red girders and mountain retaining walls belong to drivable road geometry', () => {
  const lake = cityNamed('HAMAMATSU'),
    range = R.bridgeRange(lake),
    bridge = R.bridgeAt((range.start + range.end) / 2);
  assert.equal(bridge.style, 'hamanako');
  assert.ok(
    objects(range.start - 1).some(
      (o) => o.type === 'pier' && o.style === 'hamanako',
    ),
  );
  const t = cityNamed('HAKONE').start + 10,
    travel = R.distanceAt(t),
    left = motion(t, { hakone: -1 }),
    right = motion(t, { hakone: 1 });
  assert.ok(objects(travel).some((o) => o.type === 'retaining'));
  assert.notEqual(R.point(500, left).center, R.point(500, right).center);
  assert.equal(
    R.bridgeAt(R.distanceAt(cityNamed('IWAKUNI').start + 5)).kind,
    'river',
  );
});
