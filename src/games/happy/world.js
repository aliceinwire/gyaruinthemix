import { landmarksFor } from './landmarks.js';
import { TUNNELS } from './tunnels.js';
import * as dep0 from './route.js';
const R = dep0;
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
const rand = random(0x7b3ea62),
  bins = new Map();
let count = 0;
function add(o) {
  const key = Math.floor(o.world / 512);
  if (!bins.has(key)) bins.set(key, []);
  bins.get(key).push(o);
  count++;
}
function choice(a) {
  return a[Math.floor(rand() * a.length)];
}
const heritageZones = R.SCENES.flatMap((scene) =>
  landmarksFor(scene.name).map((site) => {
    const end = Math.min(scene.end, scene.start < 630 ? 630 : scene.end);
    return {
      world:
        R.distanceAt(
          scene.start + (end - scene.start) * (site.order ? 0.76 : 0.38),
        ) + R.PLAYER_Z,
      side: scene.shore && site.kind !== 'volcano' ? 1 : site.order ? 1 : -1,
      radius: Math.max(260, site.width * 0.7 + 180),
    };
  }),
);
function heritagePlaza(world, side) {
  return heritageZones.some(
    (zone) => zone.side === side && Math.abs(zone.world - world) < zone.radius,
  );
}
const inTunnel = (world) =>
  TUNNELS.some((tunnel) => world >= tunnel.start && world <= tunnel.end);
const end = R.distanceAt(718) + 7000;
for (let world = 40; world < end; world += 31)
  for (const side of [-1, 1]) {
    const pos = world + (side > 0 ? 12 : 0) + rand() * 8,
      p = R.profileAt(pos),
      scene = rand() < p.mix ? p.to : p.from,
      type = scene.name === 'KAGOSHIMA' ? 'country' : scene.type;
    if (
      R.bridgeAt(pos) ||
      inTunnel(pos) ||
      (side < 0 && p.shore > 0.5) ||
      heritagePlaza(pos, side)
    )
      continue;
    let family,
      kind,
      category = 'building',
      offset = 42;
    if (type === 'mountain') {
      family = 'nature';
      kind = choice([0, 0, 1, 4, 5]);
      category = 'nature';
      if (rand() < 0.08) {
        family = 'regional';
        kind = choice([1, 2]);
        category = 'building';
      }
    } else if (type === 'country') {
      family = rand() < 0.42 ? 'regional' : 'nature';
      kind = family === 'regional' ? choice([1, 2, 3]) : choice([1, 2, 3, 4]);
      category = family === 'nature' ? 'nature' : 'building';
    } else if (type === 'traditional') {
      family = rand() < 0.8 ? 'regional' : 'nature';
      kind = family === 'regional' ? choice([0, 0, 1, 2]) : choice([1, 2]);
      category = family === 'nature' ? 'nature' : 'building';
    } else if (type === 'tropical') {
      family = 'tropical';
      kind = choice([0, 0, 1, 1, 2, 3]);
      category = kind === 2 ? 'building' : 'nature';
    } else {
      family = rand() < p.urban ? 'shinjuku' : 'roadside';
      kind = choice([0, 1]);
      if (rand() < 0.17) {
        family = 'nature';
        kind = 1;
        category = 'nature';
      }
    }
    add({
      world: pos,
      side,
      family,
      kind,
      type: 'prop',
      category,
      offset: offset + rand() * 10,
      heightScale: 0.96 + rand() * 0.09,
    });
  }
for (let world = 20; world < end; world += 69)
  for (const side of [-1, 1]) {
    const pos = world + (side > 0 ? 31 : 0),
      p = R.profileAt(pos);
    if (
      R.bridgeAt(pos) ||
      inTunnel(pos) ||
      (side < 0 && p.shore > 0.5) ||
      heritagePlaza(pos, side)
    )
      continue;
    if (p.urban > 0.45)
      add({
        world: pos,
        side,
        family: p.urban > 0.75 ? 'shinjuku' : 'roadside',
        kind: 2,
        type: 'prop',
        category: 'street',
        offset: 12,
        heightScale: 1,
      });
    else if (rand() < 0.55)
      add({
        world: pos,
        side,
        family: p.scene.type === 'tropical' ? 'tropical' : 'nature',
        kind: p.scene.type === 'tropical' ? 3 : choice([3, 4, 5]),
        type: 'prop',
        category: 'street',
        offset: 12,
        heightScale: 1,
      });
  }
for (let world = 25; world < end; world += 63)
  for (const side of [-1, 1])
    for (const row of [0, 1, 2, 3]) {
      const pos = world + row * 13 + (side > 0 ? 25 : 0),
        p = R.profileAt(pos),
        bridge = R.bridgeAt(pos);
      if (
        (bridge && bridge.kind !== 'flyover') ||
        (side < 0 && p.shore > 0.5) ||
        heritagePlaza(pos, side)
      )
        continue;
      const scene = rand() < p.mix ? p.to : p.from,
        type = scene.name === 'KAGOSHIMA' ? 'country' : scene.type;
      let family = 'blocks',
        kind = Math.floor(rand() * 4),
        category = 'background';
      if (type === 'mountain') {
        if (rand() > 0.4) continue;
        family = 'nature';
        kind = choice([0, 1]);
        category = 'nature';
      } else if (type === 'country' || type === 'traditional') {
        if (rand() > 0.62) continue;
        family = rand() < 0.65 ? 'regional' : 'nature';
        kind = family === 'regional' ? choice([0, 1, 2]) : choice([0, 1, 2]);
        category = family === 'nature' ? 'nature' : 'background';
      } else if (type === 'tropical') {
        if (rand() > 0.55) continue;
        family = 'tropical';
        kind = choice([0, 1, 2]);
        category = kind === 2 ? 'background' : 'nature';
      }
      add({
        world: pos,
        side,
        family,
        kind,
        type: 'prop',
        category,
        offset: 260 + row * 275 + rand() * 85,
        heightScale: 0.92 + rand() * 0.18,
      });
    }
for (const scene of R.SCENES) {
  const roadEnd = Math.min(scene.end, scene.start < 630 ? 630 : scene.end);
  for (const site of landmarksFor(scene.name)) {
    const time =
      scene.start + (roadEnd - scene.start) * (site.order ? 0.76 : 0.38);
    const side =
      scene.shore && site.kind !== 'volcano' ? 1 : site.order ? 1 : -1;
    add({
      world: R.distanceAt(time) + R.PLAYER_Z,
      lateral: side * (scene.width + site.width / 2 + 180 + site.order * 130),
      family: 'cityLandmarks',
      kind: site.index,
      size: site.width,
      type: 'landmark',
      sceneIndex: scene.index,
      far: site.tall ? 8500 : site.kind === 'dog' ? 650 : 1800,
    });
  }
  if (scene.bridge) {
    const start = R.distanceAt(scene.start + 4),
      stop = R.distanceAt(scene.end - 3);
    for (let world = start + 12; world < stop; world += 31)
      add({ world, start, stop, kind: scene.bridge, type: 'rail' });
    if (scene.bridge === 'suspension')
      for (const q of [0.23, 0.77])
        add({
          world: start + (stop - start) * q,
          start,
          stop,
          kind: scene.bridge,
          type: 'tower',
        });
  }
  if (scene.type === 'mountain' || scene.type === 'coast')
    for (
      let world = R.distanceAt(scene.start) + 20;
      world < R.distanceAt(scene.end);
      world += 39
    )
      if (!R.bridgeAt(world)) add({ world, kind: 'guard', type: 'rail' });
}
function objects(travel) {
  const out = [];
  for (
    let b = Math.floor((travel + 8) / 512);
    b <= Math.floor((travel + 9000) / 512);
    b++
  )
    for (const o of bins.get(b) || []) {
      const z = o.world - travel,
        max =
          o.type === 'landmark'
            ? o.far || 9000
            : o.type === 'rail' || o.type === 'tower'
              ? 1900
              : o.category === 'background'
                ? 1900
                : 1100;
      if (z > 8 && z < max) out.push({ ...o, z });
    }
  return out;
}
export { objects, count };
