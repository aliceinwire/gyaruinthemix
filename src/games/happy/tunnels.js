import * as R from './route.js';
import { cityNamed } from './itinerary.js';
import { createCanvas } from './canvas.js';
import { createDepthRaster } from './depth-raster.js';

const definitions = [
  ['KAWASAKI', 9, 14, 'closed', 1],
  ['HAKONE', 8, 14, 'gallery', -1],
  ['HAKONE', 8, 14, 'closed', 1],
  ['NUMAZU', 8, 14, 'gallery', -1],
  ['NUMAZU', 8, 14, 'closed', 1],
  ['TOYOHASHI', 3, 10, 'gallery', 0],
  ['OTSU', 3, 10, 'closed', 0],
  ['KOBE', 9, 14, 'gallery', -1],
  ['KOBE', 9, 14, 'closed', 1],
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
    // A split road has another tunnel on the inside of the bend.
    // Face the columns out over the valley, clear of the other bore.
    openSide: kind === 'gallery' && fork ? side : scene.shore ? -1 : 1,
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

export function tunnelObjects(travel, tunnels = TUNNELS) {
  const out = [];
  for (const tunnel of tunnels) {
    const from = Math.max(travel + 8, tunnel.start),
      to = Math.min(travel + 3200, tunnel.end);
    if (from >= to) continue;
    let near = from;
    while (near < to) {
      const index = Math.floor((near - tunnel.start) / 16 + 1e-7),
        far = Math.min(to, tunnel.start + (index + 1) * 16);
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
  if (v < 7) return 3;
  if (v < 10) return 8;
  if (v < 15) return 6;
  // Recessed amber fixtures and a cool stripe below the cable duct.
  const lamp = Math.abs(((u + 56) % 120) - 60);
  if (v > 164) return v > 168 ? 3 : 5;
  if (v > 143 && v < 163) {
    if (lamp < 7) return v > 146 && v < 161 ? 28 : 59;
    if (lamp < 15) return 58;
    return v < 146 || v > 160 ? 2 : 4;
  }
  if (v > 47 && v < 54) return v > 51 ? 50 : 48;
  if (v > 26 && v < 36 && u % 240 < 20) return u % 240 < 3 ? 29 : 6;
  if (u % 120 < 3) return 6;
  if (v > 20 && v < 24 && u % 72 < 3) return 29;
  const row = Math.floor(v / 25),
    joint = ((u + (row % 2) * 50) % 100) / 100;
  if (v % 25 < 0.8 || joint < 0.008) return 2;
  if (lamp < 12 && v > 115) return 6;
  if (v > 54 && v < 84) return side < 0 ? 5 : 6;
  return (Math.floor(u / 8) + row * 3) % 13 === 0 ? 5 : side < 0 ? 3 : 4;
};
const roofMaterial = (u, v) => {
  if (u % 120 < 4) return 6;
  if (v > 201 && v < 208) return 1;
  if (v > 187 && v < 197 && u % 120 < 28) return 5;
  return v > 215 ? 2 : 3;
};

const outlineFor = (tunnel) =>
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

// Build the cutting in the portal plane. The same depth mask that hides
// the tunnel walls behind a crest also keeps the hillside off the lanes.
function woodedCutting(p, world, raster) {
  const texture = (u, v) => {
    const x = Math.abs(u);
    const top = 277 - 0.36 * Math.max(0, x - 142);
    if (v > top) {
      const leaf = Math.floor(u / 5) + 7 * Math.floor(v / 6);
      const edge = Math.sin(leaf * 73) + Math.cos(u * 0.11);
      if (v > top + 56 + edge * 9) return edge > 0.5 ? 28 : 25;
      if (v > top + 29 + edge * 8) return edge > 0 ? 24 : 23;
      return edge > 0 ? 41 : 40;
    }
    if (top - v < 6) return 35;
    if (v < 8) return 3;
    if (x > 169 && x < 184 && v < 72) return v % 22 < 11 ? 28 : 32;
    if (v % 24 < 2 || (x + Math.floor(v / 24) * 22) % 44 < 2) return 34;
    return v % 24 < 4 ? 36 : 35;
  };
  for (const side of [-1, 1]) {
    const section = [
      [0, 248, 388],
      [0.72 * 1.11, 248, 367],
      [1.11, 193, 381],
      [1.11, 0, 381],
      [1.67, 0, 322],
      [2.33, 0, 287],
      [2.95, 0, 215],
      [3.8, 0, 166],
      [5.2, 0, 0],
    ];
    const at = ([x, lo, hi], high) => ({
      ...vertex(p, world, side * x, high ? hi : lo),
      u: x * side * 150,
    });
    for (let i = 1; i < section.length; i++) {
      const a = section[i - 1],
        b = section[i];
      raster.face(
        [at(a, false), at(b, false), at(b, true), at(a, true)],
        texture,
      );
    }
  }
}

function portal(m, tunnel, world, raster) {
  const p = tunnelCrossSection(world, tunnel, m),
    outline = outlineFor(tunnel),
    outer = ([side, height]) => [side * 1.11, height + (height ? 18 : 0)],
    stone = (u, v) =>
      v % 18 < 1 || (u + Math.floor(v / 18) * 16) % 32 < 1 ? 6 : 8;
  if (m.japan && world === tunnel.start) woodedCutting(p, world, raster);
  for (let i = 0; i < outline.length - 1; i++) {
    if (
      tunnel.kind === 'gallery' &&
      ((i === 0 && tunnel.openSide === -1) ||
        (i === 2 && tunnel.openSide === 1))
    )
      continue;
    const a = outline[i],
      b = outline[i + 1],
      c = outer(b),
      d = outer(a);
    raster.face(
      [a, b, c, d].map(([side, height]) => ({
        ...vertex(p, world, side, height),
        u: side * 150,
      })),
      stone,
    );
  }
}

function decorations(m, tunnel, raster) {
  const from = Math.max(tunnel.start, m.travel + 8),
    to = Math.min(tunnel.end, m.travel + 3200);
  for (
    let world = Math.ceil((from - 8) / 120) * 120;
    world < to;
    world += 120
  ) {
    const near = Math.max(from, world),
      far = Math.min(to, world + 8);
    if (near >= far) continue;
    const a = tunnelCrossSection(near, tunnel, m),
      b = tunnelCrossSection(far, tunnel, m),
      span = (side, low, high, color) =>
        raster.face(
          [
            vertex(a, near, side, low),
            vertex(a, near, side, high),
            vertex(b, far, side, high),
            vertex(b, far, side, low),
          ],
          color,
        );
    for (const side of [-1, 1]) {
      if (tunnel.kind === 'closed') span(side * 0.992, 148, 159, 29);
      else if (side === tunnel.openSide) {
        raster.face(
          [
            vertex(a, near, side, 0),
            vertex(a, near, side, 230),
            vertex(a, near, side * 1.07, 230),
            vertex(a, near, side * 1.07, 0),
          ],
          7,
        );
        span(side, 0, 230, 5);
        span(side * 1.07, 0, 230, 6);
      }
    }
  }
}

export function rasterizeTunnels(m, raster = createDepthRaster()) {
  raster.clear(m.geometry.rows);
  const sideMaterials = { '-1': wallMaterial(-1), 1: wallMaterial(1) },
    visible = new Set();
  for (const o of tunnelObjects(
    m.travel,
    m.japan ? (m.japan.tunnels ?? []) : TUNNELS,
  )) {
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
    } else span(-1, 230, 1, 230, (u) => (u % 120 < 5 ? 6 : 3));
    // The slab and parapet continue over both portal faces.
    const rim = outlineFor(tunnel);
    for (let i = 0; i < rim.length - 1; i++) {
      const [s0, h0] = rim[i],
        [s1, h1] = rim[i + 1];
      if (!h0 && !h1) continue;
      if (tunnel.kind === 'gallery' && (!h0 || !h1)) continue;
      span(s0 * 1.11, h0 + (h0 ? 18 : 0), s1 * 1.11, h1 + (h1 ? 18 : 0), 6);
    }
    for (const side of [-1, 1]) {
      if (tunnel.kind === 'closed' || side !== tunnel.openSide) {
        span(
          side,
          0,
          side,
          tunnel.kind === 'closed' ? 175 : 230,
          sideMaterials[side],
        );
      }
    }
    if (tunnel.kind === 'gallery')
      for (const side of [-1, 1]) span(side * 1.11, 230, side * 1.11, 248, 7);
    visible.add(tunnel);
    if (o.portal) portal(m, tunnel, o.near, raster);
    if (o.far === tunnel.end) portal(m, tunnel, o.far, raster);
  }
  for (const tunnel of visible) decorations(m, tunnel, raster);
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
