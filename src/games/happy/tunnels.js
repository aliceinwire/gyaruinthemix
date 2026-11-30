import * as R from './route.js';
import { cityNamed } from './itinerary.js';
import { createCanvas } from './canvas.js';
import { createDepthRaster } from './depth-raster.js';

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
export const TUNNELS = definitions.map(([city, from, to, kind, side], id) => {
  const scene = cityNamed(city),
    fork = side ? R.NAV.FORKS.find((f) => f.city === city) : null,
    startTime = Math.max(scene.start + from, fork ? fork.time + 2 : 0),
    endTime = Math.min(scene.start + to, fork ? fork.endTime - 2 : Infinity);
  return Object.freeze({
    id,
    city,
    kind,
    side,
    fork,
    startTime,
    endTime,
    start: R.distanceAt(startTime) + R.PLAYER_Z,
    end: R.distanceAt(endTime) + R.PLAYER_Z,
    openSide: scene.shore ? -1 : 1,
  });
});
const selected = (tunnel, choices) =>
  !tunnel.fork || R.NAV.selectedSide(tunnel.fork, choices) === tunnel.side;
export function tunnelAt(t, choices) {
  return (
    TUNNELS.find(
      (s) => t >= s.startTime && t < s.endTime && selected(s, choices),
    ) || null
  );
}
export function tunnelAtWorld(world, choices) {
  return (
    TUNNELS.find(
      (s) => world >= s.start && world < s.end && selected(s, choices),
    ) || null
  );
}
export function tunnelCover(t, choices) {
  const s = tunnelAt(t, choices);
  return s
    ? R.smooth(s.startTime, s.startTime + 0.65, t) *
        (1 - R.smooth(s.endTime - 0.65, s.endTime, t))
    : 0;
}

export function tunnelObjects(travel) {
  const out = [];
  for (const tunnel of TUNNELS) {
    const from = Math.max(travel + 8, tunnel.start),
      to = Math.min(travel + 3200, tunnel.end);
    if (from >= to) continue;
    let near = from;
    while (near < to) {
      const far = Math.min(
        to,
        near + Math.max(2, Math.min(36, (near - travel) * 0.14)),
      );
      out.push({
        type: 'tunnel',
        tunnel,
        near,
        far,
        portal: near === tunnel.start,
        z: near - travel,
      });
      near = far;
    }
  }
  return out;
}

export function tunnelCrossSection(world, tunnel, m) {
  const z = Math.max(8, world - m.travel),
    p = R.point(z, m);
  let center = p.center;
  if (tunnel.fork && !selected(tunnel, m.routeChoices))
    center += R.NAV.branchOffset(tunnel.fork, world, p.scale, m.routeChoices);
  const half = p.half * 1.3;
  return {
    z,
    center,
    left: center - half,
    right: center + half,
    y: p.y,
    roof: p.y - 230 * p.scale,
    scale: p.scale,
    half,
  };
}

function vertex(p, world, side, height) {
  return {
    x: p.center + side * p.half,
    y: p.y - height * p.scale,
    z: p.z,
    u: world,
    v: height,
  };
}
const wallMaterial = (side) => (u, v) => {
  if (v < 13) return 7;
  if (v < 15 || v > 168) return 8;
  const row = Math.floor(v / 25),
    joint = ((u + (row % 2) * 50) % 100) / 100;
  if (v % 25 < 0.8 || joint < 0.008) return 2;
  return (Math.floor(u / 8) + row * 3) % 13 === 0 ? 5 : side < 0 ? 3 : 4;
};
const roofMaterial = (u, v) => {
  if (u % 120 < 4) return 6;
  return v > 215 ? 11 : 2;
};

export function rasterizeTunnels(m, raster = createDepthRaster()) {
  raster.clear(m.geometry.rows);
  const sideMaterials = { '-1': wallMaterial(-1), 1: wallMaterial(1) };
  for (const o of tunnelObjects(m.travel)) {
    const { tunnel } = o,
      a = tunnelCrossSection(o.near, tunnel, m),
      b = tunnelCrossSection(o.far, tunnel, m),
      at = (p, world, side, height) => vertex(p, world, side, height),
      span = (s0, h0, s1, h1, material) =>
        raster.face(
          [
            at(a, o.near, s0, h0),
            at(a, o.near, s1, h1),
            at(b, o.far, s1, h1),
            at(b, o.far, s0, h0),
          ],
          material,
        );
    if (tunnel.kind === 'closed') {
      span(-1, 175, -0.72, 230, roofMaterial);
      span(-0.72, 230, 0.72, 230, roofMaterial);
      span(0.72, 230, 1, 175, roofMaterial);
    } else span(-1, 230, 1, 230, (u) => (u % 120 < 5 ? 7 : 4));
    for (const side of [-1, 1]) {
      if (tunnel.kind === 'closed' || side !== tunnel.openSide) {
        span(
          side,
          0,
          side,
          tunnel.kind === 'closed' ? 175 : 230,
          sideMaterials[side],
        );
        const lampWorld = Math.ceil(o.near / 120) * 120;
        if (tunnel.kind === 'closed' && lampWorld < o.far) {
          const p = tunnelCrossSection(lampWorld, tunnel, m);
          raster.face(
            [
              at(p, lampWorld, side * 0.992, 148),
              at(p, lampWorld, side * 0.992, 159),
              at(
                tunnelCrossSection(lampWorld + 8, tunnel, m),
                lampWorld + 8,
                side * 0.992,
                159,
              ),
              at(
                tunnelCrossSection(lampWorld + 8, tunnel, m),
                lampWorld + 8,
                side * 0.992,
                148,
              ),
            ],
            29,
          );
        }
      } else {
        const world = Math.ceil(o.near / 120) * 120;
        if (world < o.far) {
          const p = tunnelCrossSection(world, tunnel, m),
            q = tunnelCrossSection(world + 8, tunnel, m);
          raster.face(
            [
              at(p, world, side, 0),
              at(p, world, side, 230),
              at(p, world, side + side * 0.045, 230),
              at(p, world, side + side * 0.045, 0),
            ],
            8,
          );
          raster.face(
            [
              at(p, world, side, 0),
              at(p, world, side, 230),
              at(q, world + 8, side, 230),
              at(q, world + 8, side, 0),
            ],
            7,
          );
        }
      }
    }
    if (o.portal || o.far === tunnel.end) {
      const p = o.portal ? a : b,
        world = o.portal ? o.near : o.far;
      const outline =
        tunnel.kind === 'closed'
          ? [
              [-1, 0],
              [-1, 175],
              [-0.72, 230],
              [0.72, 230],
              [1, 175],
              [1, 0],
            ]
          : [
              [-1, 0],
              [-1, 230],
              [1, 230],
              [1, 0],
            ];
      for (let i = 0; i < outline.length - 1; i++) {
        if (
          tunnel.kind === 'gallery' &&
          ((i === 0 && tunnel.openSide === -1) ||
            (i === 2 && tunnel.openSide === 1))
        )
          continue;
        const [s0, h0] = outline[i],
          [s1, h1] = outline[i + 1];
        raster.face(
          [
            at(p, world, s0, h0),
            at(p, world, s1, h1),
            at(p, world, s1 * 1.075, h1 + (h1 ? 12 : 0)),
            at(p, world, s0 * 1.075, h0 + (h0 ? 12 : 0)),
          ],
          o.portal ? 8 : 6,
        );
      }
    }
  }
  return raster;
}

export function createTunnelRenderer(ctx, palette) {
  const raster = createDepthRaster(),
    canvas = createCanvas(320, 250),
    g = canvas.getContext('2d'),
    image = g.createImageData(320, 250),
    words = new Uint32Array(image.data.buffer),
    colors = palette.map((color) => {
      const n = Number.parseInt(color.slice(1), 16);
      return (
        ((255 << 24) |
          (n >>> 16) |
          (((n >>> 8) & 255) << 8) |
          ((n & 255) << 16)) >>>
        0
      );
    });
  return (m) => {
    rasterizeTunnels(m, raster);
    for (let i = 0; i < words.length; i++)
      words[i] = raster.colors[i] ? colors[raster.colors[i] - 1] : 0;
    g.putImageData(image, 0, 0);
    ctx.drawImage(canvas, 0, 32);
    return raster.clip;
  };
}
