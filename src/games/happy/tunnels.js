import * as R from './route.js';
import { cityNamed } from './itinerary.js';
import { Path2D } from './canvas.js';

const definitions = [
  ['KAWASAKI', 9, 14, 'closed', 1],
  ['HAKONE', 8, 14, 'gallery', -1],
  ['HAKONE', 8, 14, 'closed', 1],
  ['MISHIMA', 3, 10, 'closed', 0],
  ['NUMAZU', 8, 14, 'gallery', -1],
  ['NUMAZU', 8, 14, 'closed', 1],
  ['TOYOHASHI', 3, 10, 'gallery', 0],
  ['OTSU', 3, 10, 'closed', 0],
  ['KOBE', 8, 14, 'gallery', -1],
  ['KOBE', 8, 14, 'closed', 1],
  ['YAMAGUCHI', 8, 14, 'gallery', -1],
  ['YAMAGUCHI', 8, 14, 'closed', 1],
  ['KUMAMOTO', 8, 14, 'gallery', -1],
  ['KUMAMOTO', 8, 14, 'closed', 1],
  ['KAGOSHIMA', 4, 11, 'gallery', 0],
];
export const TUNNELS = definitions.map(
  ([city, from, to, kind, side], index) => {
    const scene = cityNamed(city),
      startTime = scene.start + from,
      endTime = scene.start + to;
    return Object.freeze({
      id: index,
      city,
      kind,
      side,
      startTime,
      endTime,
      start: R.distanceAt(startTime) + R.PLAYER_Z,
      end: R.distanceAt(endTime) + R.PLAYER_Z,
      fork: side ? R.NAV.FORKS.find((f) => f.city === city) : null,
      openSide: scene.shore ? -1 : 1,
    });
  },
);
export function tunnelAt(t, choices) {
  return (
    TUNNELS.find(
      (s) =>
        t >= s.startTime &&
        t < s.endTime &&
        (!s.fork || R.NAV.selectedSide(s.fork, choices) === s.side),
    ) || null
  );
}
export function tunnelCover(t, choices) {
  const s = tunnelAt(t, choices);
  if (!s) return 0;
  return (
    R.smooth(s.startTime, s.startTime + 0.65, t) *
    (1 - R.smooth(s.endTime - 0.65, s.endTime, t))
  );
}
export function tunnelObjects(travel) {
  const result = [];
  for (const tunnel of TUNNELS) {
    if (tunnel.end < travel + 3 || tunnel.start > travel + 3200) continue;
    for (let world = tunnel.start; world < tunnel.end; world += 120) {
      const near = Math.max(travel + 3, world),
        far = Math.min(world + 120, tunnel.end);
      if (far <= near || near > travel + 3200) continue;
      result.push({
        type: 'tunnel',
        tunnel,
        near,
        far,
        portal: world === tunnel.start && near === world,
        z: (near + far) / 2 - travel,
      });
    }
  }
  return result;
}
export function tunnelCrossSection(world, tunnel, m) {
  const z = Math.max(3, world - m.travel),
    p = R.point(z, m);
  let center = p.center;
  if (
    tunnel.fork &&
    R.NAV.selectedSide(tunnel.fork, m.routeChoices) !== tunnel.side
  )
    center += R.NAV.branchOffset(tunnel.fork, world, p.scale, m.routeChoices);
  const half = p.half * 1.4;
  return {
    z,
    center,
    left: center - half,
    right: center + half,
    y: p.y,
    roof: p.y - 220 * p.scale,
    scale: p.scale,
    half,
  };
}
export function tunnelSilhouettes(depth, m) {
  const polygons = [];
  for (const tunnel of TUNNELS) {
    const from = Math.max(m.travel + 3, tunnel.start),
      to = Math.min(m.travel + depth - 0.01, m.travel + 3200, tunnel.end);
    if (from >= to) continue;
    const rows = [];
    for (let world = from; world < to; world += 60)
      rows.push(tunnelCrossSection(world, tunnel, m));
    rows.push(tunnelCrossSection(to, tunnel, m));
    polygons.push([
      ...rows.map((p) => [p.left, p.roof]),
      ...rows.toReversed().map((p) => [p.right, p.roof]),
    ]);
    for (const side of [-1, 1]) {
      if (tunnel.kind !== 'closed' && side === tunnel.openSide) continue;
      const edge = side < 0 ? 'left' : 'right';
      polygons.push([
        ...rows.map((p) => [p[edge], p.y]),
        ...rows.toReversed().map((p) => [p[edge], p.roof]),
      ]);
    }
  }
  return polygons;
}
export function createTunnelOcclusion(m) {
  const cache = new Map();
  return (ctx, depth) => {
    const key = Math.floor(Math.log2(Math.max(3, depth)) * 8);
    if (!cache.has(key))
      cache.set(
        key,
        tunnelSilhouettes(2 ** (key / 8), m).map((points) => {
          const path = new Path2D();
          path.rect(0, 32, 320, 250);
          path.moveTo(...points[0]);
          for (const point of points.slice(1)) path.lineTo(...point);
          path.closePath();
          return path;
        }),
      );
    for (const path of cache.get(key)) ctx.clip(path, 'evenodd');
  };
}
export function createTunnelRenderer(ctx, palette) {
  const poly = (points, color) => {
    ctx.fillStyle = palette[color];
    ctx.beginPath();
    points.forEach(([x, y], i) =>
      i
        ? ctx.lineTo(Math.round(x), Math.round(y))
        : ctx.moveTo(Math.round(x), Math.round(y)),
    );
    ctx.closePath();
    ctx.fill();
  };
  const wall = (a, b, side, color) => {
    const x = side < 0 ? 'left' : 'right';
    poly(
      [
        [a[x], a.y],
        [a[x], a.roof],
        [b[x], b.roof],
        [b[x], b.y],
      ],
      color,
    );
    poly(
      [
        [a[x], a.y - 7 * a.scale],
        [a[x], a.y - 11 * a.scale],
        [b[x], b.y - 11 * b.scale],
        [b[x], b.y - 7 * b.scale],
      ],
      28,
    );
  };
  return (o, m) => {
    const { tunnel } = o,
      a = tunnelCrossSection(o.near, tunnel, m),
      b = tunnelCrossSection(o.far, tunnel, m);
    poly(
      [
        [a.left, a.roof],
        [a.right, a.roof],
        [b.right, b.roof],
        [b.left, b.roof],
      ],
      11,
    );
    for (const side of [-1, 1]) {
      poly(
        [
          [a.center + (side * a.half) / 1.4, a.y],
          [a.center + side * a.half, a.y],
          [b.center + side * b.half, b.y],
          [b.center + (side * b.half) / 1.4, b.y],
        ],
        7,
      );
      if (tunnel.kind === 'closed' || side !== tunnel.openSide)
        wall(a, b, side, side < 0 ? 3 : 4);
      else {
        const x = side < 0 ? a.left : a.right,
          w = Math.max(1, 7 * a.scale);
        poly(
          [
            [x - w, a.y],
            [x - w, a.roof],
            [x + w, a.roof],
            [x + w, a.y],
          ],
          8,
        );
        poly(
          [
            [x + w, a.y],
            [x + w, a.roof],
            [x + w + 3 * a.scale, a.roof],
            [x + w + 3 * a.scale, a.y],
          ],
          7,
        );
      }
      const lightA = a.center + side * a.half * 0.62,
        lightB = b.center + side * b.half * 0.62;
      if (
        tunnel.kind === 'closed' &&
        Math.floor((o.near - tunnel.start) / 120) % 2 === 0
      )
        poly(
          [
            [lightA - 2 * a.scale, a.roof + 4 * a.scale],
            [lightA + 2 * a.scale, a.roof + 4 * a.scale],
            [lightB + 2 * b.scale, b.roof + 4 * b.scale],
            [lightB - 2 * b.scale, b.roof + 4 * b.scale],
          ],
          29,
        );
    }
    const beam = Math.max(1, 5 * a.scale);
    poly(
      [
        [a.left, a.roof],
        [a.right, a.roof],
        [a.right, a.roof + beam],
        [a.left, a.roof + beam],
      ],
      7,
    );
    if (o.portal) {
      const rim = Math.max(1, 15 * a.scale);
      for (const side of [-1, 1]) {
        const x = side < 0 ? a.left : a.right;
        poly(
          [
            [x - side * rim, a.y],
            [x - side * rim, a.roof - rim],
            [x + side * rim, a.roof - rim],
            [x + side * rim, a.y],
          ],
          8,
        );
      }
      poly(
        [
          [a.left - rim, a.roof - rim],
          [a.right + rim, a.roof - rim],
          [a.right, a.roof],
          [a.left, a.roof],
        ],
        8,
      );
      poly(
        [
          [a.left - rim, a.roof - rim],
          [a.right + rim, a.roof - rim],
          [a.right + rim, a.roof - rim - 4 * a.scale],
          [a.left - rim, a.roof - rim - 4 * a.scale],
        ],
        9,
      );
    }
  };
}
