import { landmarksFor } from './landmarks.js';
import { ALL_CITIES, CITY_JUNCTIONS } from './itinerary.js';
import { cityProfile } from './city-profiles.js';
import {
  buildingVariant,
  districtVariant,
  buildingKind,
  buildingSize,
} from './building-layout.js';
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
// Isolate cities so a new road or bridge cannot reshuffle every later town.
const cityRandom = R.SCENES.map((scene) =>
  random(0x7b3ea62 ^ Math.imul(scene.index, 0x9e3779b9)),
);
const bins = new Map();
let count = 0;
const lastBuilding = new Map();
const frontageCount = new Map();
const branches = new Map(CITY_JUNCTIONS.map((j) => [j.alternate.index, j]));

function dressProp(o, scene) {
  const city = cityProfile(scene.name);
  o.city = scene.name;
  const building = o.category === 'building' || o.category === 'background';
  if (building) {
    const key = `${scene.name}/${o.side}/${o.row || 0}`,
      frontage = frontageCount.get(scene.name) || 0;
    let variant =
      o.variant ??
      buildingVariant(
        scene.name,
        o.row ? o.ordinal : frontage,
        o.row ? o.side : 0,
        o.row || 0,
      );
    if (!o.row && o.variant === undefined)
      frontageCount.set(scene.name, frontage + 1);
    if (o.variant === undefined && lastBuilding.get(key) === variant) {
      variant = o.row ? 3 + ((variant - 2) % 6) : (variant + 1) % 9;
      if (variant === districtVariant(scene.name)) variant++;
    }
    lastBuilding.set(key, variant);
    o.family = 'cityBuildings';
    o.kind = buildingKind(scene.name, variant);
    o.size = buildingSize(scene.name, variant);
  } else {
    const variant = o.category === 'street' ? 2 : o.kind < 3 ? 0 : 1;
    o.family = 'cityScenery';
    o.kind = city.index * 3 + variant;
  }
  delete o.variant;
  delete o.ordinal;
  return o;
}
function add(o, stage) {
  if (o.type === 'prop') {
    stage = R.profileAt(o.world).scene;
    // The first eight units are behind the near plane on checkpoint entry.
    if (o.world <= R.distanceAt(stage.start) + 8) return;
    const fork = branches.get(stage.index);
    const deck = fork && R.NAV.cityRoads.get(fork.alternate.name)?.bridge;
    const overRiver = deck && o.world >= deck.start && o.world <= deck.end;
    if (fork && !overRiver && !(fork.alternate.shore && o.side < 0)) {
      storeObject(
        dressProp({ ...o, branch: fork.id, alternate: true }, fork.alternate),
      );
    }
    dressProp(o, stage);
  }
  const fork = stage && branches.get(stage.index);
  if (fork) {
    o.branch = fork.id;
    o.alternate = stage === fork.alternate;
  }
  storeObject(o);
}
function storeObject(o) {
  const key = Math.floor(o.world / 512);
  if (!bins.has(key)) bins.set(key, []);
  bins.get(key).push(o);
  count++;
}
function choice(rand, a) {
  return a[Math.floor(rand() * a.length)];
}
export function landmarkTime(scene, site) {
  const mapped = R.NAV.cityRoads.get(scene.name);
  if (mapped) return mapped.sites.get(site.name).time;
  const end = Math.min(scene.end, scene.start < 630 ? 630 : scene.end),
    desired =
      scene.start +
      (end - scene.start) *
        (site.order ? 0.76 : scene.name === 'ATSUGI' ? 0.5 : 0.38),
    tunnels = TUNNELS.filter((t) => t.city === scene.name),
    clear = (time) =>
      tunnels.every(
        (t) => time < t.startTime - 0.75 || time > t.endTime + 0.75,
      );
  if (clear(desired)) return desired;
  const candidates = tunnels
    .flatMap((t) => [t.startTime - 1.5, t.endTime + 1.5])
    .filter((t) => t >= scene.start + 2 && t <= end - 1.2 && clear(t));
  return (
    candidates.sort(
      (a, b) => Math.abs(a - desired) - Math.abs(b - desired),
    )[0] ?? desired
  );
}
const citySites = new Map(
  ALL_CITIES.map((scene) => [
    scene.name,
    landmarksFor(scene.name)
      .map((site) => {
        const mapped = R.NAV.cityRoads.get(scene.name)?.sites.get(site.name);
        const time = landmarkTime(scene, site);
        const side = mapped
          ? Math.sign(mapped.lateral)
          : scene.shore && site.kind !== 'volcano'
            ? 1
            : site.order
              ? 1
              : -1;
        return {
          site,
          time,
          world: mapped?.world ?? R.distanceAt(time) + R.PLAYER_Z,
          side,
          lateral:
            mapped?.lateral ??
            side * (scene.width + site.width / 2 + 180 + site.order * 130),
          radius: mapped
            ? Math.max(95, site.width * 0.15)
            : Math.max(230, site.width * 0.35 + 100),
        };
      })
      .sort((a, b) => a.time - b.time),
  ]),
);
const heritageZones = [...citySites.values()].flat();
for (const { frontage } of R.NAV.cityRoads.values())
  if (frontage)
    heritageZones.push({
      world: frontage.world,
      side: Math.sign(frontage.lateral),
      radius: 110,
    });
export function cityPlaceAt(scene, time) {
  const road = R.NAV.cityRoads.get(scene.name);
  const deck = road?.bridge;
  // Announce short crossings on approach so the label stays readable.
  if (
    deck &&
    time >= Math.min(deck.entryTime, deck.exitTime - 0.85) &&
    time <= deck.exitTime
  )
    return deck.name;
  if (road?.frontage && Math.abs(time - road.frontage.time) < 1.1)
    return road.frontage.name;
  const nearby = citySites
    .get(scene.name)
    .find(
      ({ time: pass }) =>
        time >= Math.max(scene.start + 0.8, pass - 2.6) &&
        time <= pass + 0.45 &&
        !(deck && time > deck.exitTime && pass <= deck.exitTime + 0.1),
    );
  if (nearby) return nearby.site.name;
  return road?.streetAt(time).district ?? cityProfile(scene.name).district;
}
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
    const rand = cityRandom[R.atTime(world / R.RATE).index],
      pos = world + (side > 0 ? 12 : 0) + rand() * 8,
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
      kind = choice(rand, [0, 0, 1, 4, 5]);
      category = 'nature';
      if (rand() < 0.08) {
        family = 'regional';
        kind = choice(rand, [1, 2]);
        category = 'building';
      }
    } else if (type === 'country') {
      family = rand() < 0.42 ? 'regional' : 'nature';
      kind =
        family === 'regional'
          ? choice(rand, [1, 2, 3])
          : choice(rand, [1, 2, 3, 4]);
      category = family === 'nature' ? 'nature' : 'building';
    } else if (type === 'traditional') {
      family = rand() < 0.8 ? 'regional' : 'nature';
      kind =
        family === 'regional'
          ? choice(rand, [0, 0, 1, 2])
          : choice(rand, [1, 2]);
      category = family === 'nature' ? 'nature' : 'building';
    } else if (type === 'tropical') {
      family = 'tropical';
      kind = choice(rand, [0, 0, 1, 1, 2, 3]);
      category = kind === 2 ? 'building' : 'nature';
    } else {
      family = rand() < p.urban ? 'shinjuku' : 'roadside';
      kind = choice(rand, [0, 1]);
      if (rand() < 0.17) {
        family = 'nature';
        kind = 1;
        category = 'nature';
      }
    }
    if (
      category === 'building' &&
      rand() > cityProfile(scene.name).density * 0.5 + 0.25
    )
      continue;
    add({
      world: pos,
      ordinal: Math.floor(world / 31),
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
      p = R.profileAt(pos),
      rand = cityRandom[p.scene.index];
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
        kind: p.scene.type === 'tropical' ? 3 : choice(rand, [3, 4, 5]),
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
      const rand = cityRandom[p.scene.index],
        scene = rand() < p.mix ? p.to : p.from,
        type = scene.name === 'KAGOSHIMA' ? 'country' : scene.type;
      let family = 'blocks',
        kind = Math.floor(rand() * 4),
        category = 'background';
      if (type === 'mountain') {
        if (rand() > 0.4) continue;
        family = 'nature';
        kind = choice(rand, [0, 1]);
        category = 'nature';
      } else if (type === 'country' || type === 'traditional') {
        if (rand() > 0.62) continue;
        family = rand() < 0.65 ? 'regional' : 'nature';
        kind = choice(rand, [0, 1, 2]);
        category = family === 'nature' ? 'nature' : 'background';
      } else if (type === 'tropical') {
        if (rand() > 0.55) continue;
        family = 'tropical';
        kind = choice(rand, [0, 1, 2]);
        category = kind === 2 ? 'background' : 'nature';
      }
      add({
        world: pos,
        ordinal: Math.floor(world / 63),
        row: row + 1,
        side,
        family,
        kind,
        type: 'prop',
        category,
        offset: 260 + row * 275 + rand() * 85,
        heightScale: 0.92 + rand() * 0.18,
      });
    }
const nakano = R.SCENES.find((scene) => scene.name === 'NAKANO');
add({
  world: R.distanceAt(nakano.start + nakano.duration * 0.55) + R.PLAYER_Z,
  side: 1,
  type: 'prop',
  category: 'building',
  variant: 2,
  districtFeature: true,
  offset: 75,
  heightScale: 1,
});
for (const scene of ALL_CITIES) {
  const addCityObject = (o) => add(o, scene);
  const fork = branches.get(scene.index);
  const alternate = fork?.alternate === scene;
  const choices = alternate ? { [fork.id]: 1 } : undefined;
  // A shorter crossing opens up shop frontage where the main road is elevated.
  if (alternate && R.SCENES[scene.index].bridge) {
    for (
      let world = R.distanceAt(scene.start);
      world < R.distanceAt(scene.end);
      world += 62
    ) {
      for (const side of [-1, 1]) {
        const pos = world + (side > 0 ? 25 : 0);
        if (
          !R.bridgeAt(pos) ||
          (scene.shore && side < 0) ||
          R.bridgeAt(pos, choices) ||
          heritagePlaza(pos, side)
        )
          continue;
        storeObject(
          dressProp(
            {
              world: pos,
              side,
              type: 'prop',
              category: 'building',
              branch: fork.id,
              alternate: true,
              offset: 48,
              heightScale: 1,
            },
            scene,
          ),
        );
      }
    }
  }
  const market = R.NAV.cityRoads.get(scene.name)?.frontage;
  if (market) {
    storeObject(
      dressProp(
        {
          world: market.world,
          side: Math.sign(market.lateral),
          type: 'prop',
          category: 'building',
          variant: market.variant,
          districtFeature: true,
          offset: Math.max(4, Math.abs(market.lateral) - scene.width),
          heightScale: 1,
          branch: fork.id,
          alternate: true,
        },
        scene,
      ),
    );
  }
  for (const { site, world, lateral } of citySites.get(scene.name)) {
    addCityObject({
      world,
      lateral,
      family: 'cityLandmarks',
      kind: site.index,
      size: site.width,
      type: 'landmark',
      sceneIndex: scene.index,
      far: site.tall ? 8500 : site.kind === 'dog' ? 650 : 1800,
    });
  }
  function barriers(start, stop, kind, style) {
    const wall = kind === 'retaining';
    const span = wall ? 25 : kind === 'guard' ? 39 : 31;
    for (let near = start; near < stop; near += span) {
      const length = Math.min(span, stop - near);
      addCityObject({
        world: near + length / 2,
        length,
        start,
        stop,
        ...(wall
          ? { type: 'retaining', side: 1 }
          : { type: 'rail', kind, style }),
      });
    }
  }
  // Short pines edge the open plazas without blocking the temple silhouettes.
  if (scene.shore && R.NAV.cityRoads.has(scene.name)) {
    for (const site of citySites.get(scene.name)) {
      if (site.side < 0) continue;
      for (let offset = -site.radius; offset <= site.radius; offset += 47) {
        const world = site.world + offset;
        if (R.bridgeAt(world, choices)) continue;
        storeObject({
          branch: fork?.id,
          alternate,
          world,
          type: 'prop',
          category: 'nature',
          city: scene.name,
          family: 'cityScenery',
          kind: cityProfile(scene.name).index * 3,
          side: 1,
          offset: 95 + (Math.abs(offset) % 64),
          size: 100,
          heightScale: 0.6,
        });
      }
    }
  }
  const deck = scene.bridge && R.bridgeRange(scene);
  if (deck) {
    const { start, end: stop } = deck;
    const style = R.bridgeAt((start + stop) / 2, choices).style;
    barriers(start, stop, scene.bridge, style);
    if (style === 'hamanako')
      for (let world = start + 260; world < stop - 160; world += 450)
        addCityObject({ world, start, stop, style, type: 'pier' });
    if (scene.bridge === 'suspension')
      for (const q of [1 / 6, 5 / 6])
        addCityObject({
          world: start + (stop - start) * q,
          start,
          stop,
          kind: scene.bridge,
          style,
          type: 'tower',
        });
  }
  if (scene.name === 'HAKONE') {
    // The gallery supplies its own wall. Trim both ends at the portals
    // so even a partial segment cannot project across the openings.
    const gallery = TUNNELS.find(
      (t) => t.city === scene.name && t.kind === 'gallery',
    );
    barriers(R.distanceAt(scene.start) + 7.5, gallery.start, 'retaining');
    barriers(gallery.end, R.distanceAt(scene.end), 'retaining');
  }
  if (scene.type === 'mountain' || scene.type === 'coast') {
    // Keep the guardrails flush with both abutments, including short decks.
    const start = R.distanceAt(scene.start),
      end = R.distanceAt(scene.end);
    if (deck) {
      barriers(start, deck.start, 'guard');
      barriers(deck.end, end, 'guard');
    } else barriers(start, end, 'guard');
  }
}
function objects(travel, choices) {
  const out = [];
  for (
    let b = Math.floor((travel - 20) / 512);
    b <= Math.floor((travel + 9000) / 512);
    b++
  )
    for (const o of bins.get(b) || []) {
      if (o.branch && o.alternate !== (choices?.[o.branch] === 1)) continue;
      const z = o.world - travel,
        max =
          o.type === 'landmark'
            ? o.far || 9000
            : o.type === 'tower'
              ? 6000
              : ['rail', 'pier', 'retaining'].includes(o.type)
                ? 1900
                : o.category === 'background'
                  ? 1900
                  : 1100;
      const span =
        o.type === 'retaining' || o.type === 'rail' ? o.length / 2 : 0;
      if (z + span > 8 && z < max) out.push({ ...o, z });
    }
  return out;
}
export { objects, count };
