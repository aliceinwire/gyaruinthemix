import { cityProfile } from './city-profiles.js';
import {
  buildingKind,
  buildingSize,
  buildingVariant,
  sceneryNoise,
} from './building-layout.js';
import { streetMaterial } from './city-roads.js';
import { TOUR_ROADS, cityNamed } from './itinerary.js';
import { createCanvas } from './canvas.js';
import { DEFINITIONS } from './weather.js';
import {
  japanCourse,
  drivingCourse,
  RATE,
  PLAYER_Z,
  bridgeAt,
  distanceAt,
  heightAt,
  lateralAt,
  mix,
  smooth,
} from './route.js';
import { objects as highwayObjects } from './world.js';
import { drawPanorama } from './japan-panorama.js';
import { KANMON_TOWERS } from './road-structures.js';
import { regionalStreet } from './regional-streets.js';

// Base asphalt and road markings. Streets without local art also use
// the corresponding neighbourhood's residential buildings.
const neighbourhoods = {
  HAKODATE: 'KITAKYUSHU',
  SAPPORO: 'NAGOYA',
  ASAHIKAWA: 'HAMAMATSU',
  WAKKANAI: 'NUMAZU',
  FUKUSHIMA: 'MISHIMA',
  SENDAI: 'CHOFU',
  YAMAGATA: 'HITA',
  AKITA: 'ODAWARA',
  MORIOKA: 'IWAKUNI',
  AOMORI: 'NUMAZU',
  CHIBA: 'KAWASAKI',
  MISATO: 'KITAKYUSHU',
  KASHIWA: 'CHOFU',
  MORIYA: 'ATSUGI',
  TSUKUBA: 'KURUME',
  TSUCHIURA: 'TOYOHASHI',
  ISHIOKA: 'FUJIEDA',
  MITO: 'ATSUGI',
  UTSUNOMIYA: 'TOYOHASHI',
  MAEBASHI: 'FUKUYAMA',
  SAITAMA: 'CHOFU',
  TOKYO: 'SHINJUKU',
  KOFU: 'MISHIMA',
  NAGANO: 'FUJIEDA',
  NIIGATA: 'NUMAZU',
  TOYAMA: 'TOYOHASHI',
  GIFU: 'KURUME',
  FUKUI: 'MISHIMA',
  KANAZAWA: 'KYOTO',
  TSU: 'HAMAMATSU',
  WAKAYAMA: 'FUKUYAMA',
  NARA: 'UJI',
  TOTTORI: 'FUJISAWA',
  MATSUE: 'UJI',
  IMABARI: 'SHIMONOSEKI',
  TAKAMATSU: 'AKASHI',
  TOKUSHIMA: 'ATSUGI',
  KOCHI: 'TOYOHASHI',
  MATSUYAMA: 'KUMAMOTO',
  OITA: 'NUMAZU',
  MIYAZAKI: 'KAGOSHIMA',
  SAGA: 'KURUME',
  NAGASAKI: 'KOBE',
  NAGO: 'ISHIGAKI',
  OKINAWA: 'NAHA',
};
const skies = {
  hokkaido: ['cloudy', 'clear', 'overcast', 'twilight'],
  tohoku: ['clear', 'cloudy', 'clear', 'sunset'],
  kanto: ['clear', 'showers', 'sunset', 'twilight'],
  chubu: ['clear', 'cloudy', 'rain', 'showers'],
  kansai: ['clear', 'cloudy', 'sunset', 'twilight'],
  chugoku: ['clear', 'clear', 'cloudy', 'sunset'],
  shikoku: ['clear', 'cloudy', 'clear', 'sunset'],
  kyushu: ['showers', 'clear', 'sunset', 'twilight'],
  okinawa: ['clear', 'showers', 'clear', 'sunset'],
};

const materials = {
  city: ['KAWASAKI', 'NAGOYA', 'SHINJUKU'],
  coast: ['KAMAKURA', 'NUMAZU', 'AKASHI'],
  tropical: ['NAHA', 'ISHIGAKI'],
  traditional: ['UJI', 'KYOTO', 'HITA'],
  mountain: ['HAKONE', 'MISHIMA'],
  country: ['FUJIEDA', 'KURUME', 'TOYOHASHI'],
};
export function streetProfile(name) {
  const city = cityNamed(name);
  if (!city?.code) return cityProfile(neighbourhoods[name] ?? name);
  const skins = materials[city.type];
  return cityProfile(skins[city.code % skins.length]);
}

const towerRange = 5500;
const backgroundRange = 1900;
// The atlas retains its scene and link keys for the whole session. Keep
// scenery for nearby roads, including both candidates at a junction.
const roads = new Map();
function rememberRoad(key, route) {
  if (roads.size >= 8) roads.delete(roads.keys().next().value);
  roads.set(key, route);
}
export function japanRoad(scene) {
  if (roads.has(scene)) return roads.get(scene);
  const course = japanCourse(scene);
  const skin = streetProfile(scene.name);
  const mat = { ...streetMaterial({ from: skin, to: skin, mix: 0 }) };
  const district = scene.district ?? scene.region;
  const snow = district === 'hokkaido';
  if (snow)
    Object.assign(mat, {
      land: '#c8dbeb',
      tile: '#a5b6ca',
      paving: '#9aa7b3',
      curb: '#e4ebe9',
      edge: '#f8cd70',
    });
  if (district === 'tohoku')
    Object.assign(mat, { land: '#966e4d', tile: '#db9065' });
  if (district === 'okinawa') mat.water = '#368e9b';
  const sequence = skies[district];
  const sky =
    sequence[
      Math.floor((3 * scene.index) / (TOUR_ROADS[scene.region].length - 1))
    ];
  const weather = {
    ...DEFINITIONS[sky],
    from: sky,
    to: sky,
    mix: 0,
    finale: sky === 'sunset',
    sunAlpha: 0.9,
    sunDrop: 0,
    twilight: 0,
  };
  const seed = [...scene.name].reduce(
    (a, b) => Math.imul(a, 31) + b.charCodeAt(0),
    0,
  );
  const tunnels = scene.tunnelSpans?.map(([from, to]) => ({
    kind: 'closed',
    start: mix(course.start, course.end, from),
    end: mix(course.start, course.end, to),
  }));
  const route = { ...course, skin, mat, weather, seed, tunnels };
  rememberRoad(scene, route);
  return withScenery(scene, route);
}

function withScenery(scene, route) {
  const props = scenery(scene, route);
  route.objects = (travel) => {
    const visible = [];
    for (const o of props) {
      const z = o.world - travel;
      if (
        z + (o.length || 0) / 2 > 8 &&
        z <
          (o.type === 'tower'
            ? towerRange
            : o.category === 'background'
              ? backgroundRange
              : 1100)
      )
        visible.push({ ...o, z });
    }
    return visible;
  };
  return route;
}

function mainRoad(scene, choices) {
  const end = distanceAt(scene.end) + PLAYER_Z;
  return {
    start: distanceAt(scene.start) + PLAYER_Z,
    end,
    mat: streetMaterial({ from: scene, to: scene, mix: 0 }),
    bridgeAt: (world) => bridgeAt(world, choices),
    height: (world) => heightAt(world, choices),
    lateral: (camera, z) => lateralAt(camera, z, choices),
    objects: (camera) =>
      highwayObjects(camera, choices).filter((obj) => obj.world < end),
  };
}

function highwayRoad(scene, link) {
  if (roads.has(link)) return roads.get(link);
  const start = distanceAt(link.start) + PLAYER_Z;
  const end = start + RATE * link.seconds;
  const at = (meters) => start + RATE * link.timeAt(meters);
  const decks = (link.bridges ?? []).map(([a, b, kind]) => ({
    start: at(a),
    end: at(b),
    kind,
  }));
  const urban = Math.min(0.75, (scene.urban + link.next.urban) / 2);
  const port = link.crossing || link.inbound ? japanRoad(scene) : null;
  const skin =
    port?.skin ?? cityProfile(urban > 0.6 ? 'KAWASAKI' : 'TOYOHASHI');
  const route = {
    start,
    end,
    decks,
    link,
    skin,
    weather: scene.region ? japanRoad(scene).weather : undefined,
    seed: link.meters,
    mat: port?.mat ?? streetMaterial({ from: skin, to: skin, mix: 0 }),
    lateral: drivingCourse(link.points, start, end, link.times),
    bridgeAt: (w) => decks.find((deck) => w >= deck.start && w <= deck.end),
    height(w) {
      const u = (w - start) / (end - start);
      return u > 0 && u < 1
        ? Math.min(50, link.seconds * 3) *
            Math.sin(u * Math.PI * 3) *
            Math.sin(u * Math.PI) ** 2
        : 0;
    },
  };
  rememberRoad(link, route);
  return withScenery(
    {
      name: link.destination,
      region: scene.district ?? scene.region,
      urban,
      road: link.signs.find(([, ref]) => ref)?.[1] || scene.road,
    },
    route,
  );
}

// The measured road sits between the two city clocks. Only project objects
// from the next stretch once they are in sight of the car.
export function connectedRoad(scene, travel, run, link) {
  const road = scene.region ? japanRoad(scene) : undefined;
  if (!link) return road;
  const highway = highwayRoad(scene, link);
  let route = highway;
  if (!link.crossing) {
    const next = link.next;
    const ahead = next.region
      ? japanRoad(next)
      : mainRoad(next, scene.region ? {} : run.routeChoices);
    route = joinRoad(highway, ahead, next);
  }
  if (travel + PLAYER_Z >= highway.start) return route;
  const blend = smooth(
    distanceAt(scene.end - 2),
    distanceAt(scene.end - 1),
    travel,
  );
  return joinRoad(
    road ?? mainRoad(scene, run.routeChoices),
    route,
    undefined,
    blend,
  );
}

function joinRoad(road, ahead, next, blend = 1) {
  const shift = road.end - ahead.start;
  const rise = road.height(road.end) - ahead.height(ahead.start);
  return {
    ...road,
    tunnels:
      road.tunnels ??
      ahead.tunnels?.map((t) => ({
        ...t,
        start: t.start + shift,
        end: t.end + shift,
      })),
    approach: {
      scene: next,
      road: ahead,
      mat: ahead.mat,
      shoreSide: next?.shoreSide ?? (next?.shore ? -1 : 0),
    },
    bridgeAt(world) {
      return world < road.end
        ? road.bridgeAt(world)
        : ahead.bridgeAt(world - shift);
    },
    height(world) {
      if (world < road.end) return road.height(world);
      const h = ahead.height(world - shift) + rise;
      return blend === 1 ? h : mix(road.height(world), h, blend);
    },
    lateral(camera, z) {
      const until = road.end - camera - PLAYER_Z;
      const local = road.lateral(camera, z) * smooth(0, 192, until);
      if (camera + z <= road.end) return local;
      // Join tangents at the car, keeping the destination's bends at their
      // own depth even when the next road runs back through an earlier city.
      const depth = z - until;
      return (
        local +
        (blend * (ahead.lateral(ahead.start - PLAYER_Z, depth) * depth)) / z
      );
    },
    objects(camera) {
      const visible = road.objects(camera);
      if (
        road.end - camera > backgroundRange &&
        next?.bridge !== 'suspension' &&
        !ahead.decks?.length
      )
        return visible;
      for (const obj of ahead.objects(camera - shift)) {
        if (
          obj.world < ahead.start ||
          !['prop', 'rail', 'tower', 'japanSign'].includes(obj.type)
        )
          continue;
        obj.world += shift;
        if (obj.start !== undefined) obj.start += shift;
        if (obj.stop !== undefined) obj.stop += shift;
        visible.push(obj);
      }
      return visible;
    },
  };
}

// Street furniture, trees and shop fronts are pinned to the road rather than
// to the viewport. Their shared depth buffer also clips traffic behind crests.
function neighbourhood(
  scene,
  { start, end, bridgeAt, skin, seed, link },
  objects,
) {
  const trees = ['hokkaido', 'tohoku', 'shikoku', 'okinawa'].indexOf(
    scene.district ?? scene.region,
  );
  const shore = scene.shore ? scene.shoreSide || -1 : 0;
  const rows = scene.urban > 0.65 ? 3 : 1;
  const noise = (k) => sceneryNoise(seed + k);
  for (const side of [-1, 1]) {
    if (side === shore) continue;
    for (let i = 0; ; i++) {
      const world = start + 33 * i + (side === 1 ? 17 : 0) + noise(i) * 7;
      if (world > end) break;
      if (bridgeAt(world)) continue;
      const id = i * 137 + side * 227;
      const prop = { type: 'prop', world, side };
      if (noise(id) < scene.urban) {
        // Use residential and commercial façades without a named district sign.
        for (let row = 0; row <= rows; row++) {
          const variant = buildingVariant(skin.name, i, side, row + 1);
          objects.push({
            ...prop,
            category: row ? 'background' : 'building',
            family: 'cityBuildings',
            kind: buildingKind(skin.name, variant),
            size: buildingSize(skin.name, variant),
            offset: 46 + row * 260 + noise(id + row + 2) * 35,
            heightScale: 0.8 + noise(id + row + 7) * 0.4,
          });
        }
      } else {
        const special = trees >= 0 && (trees < 2 || noise(id + 1) < 0.67);
        objects.push({
          ...prop,
          category: 'nature',
          offset: 28 + noise(id + 2) * 45,
          family: special ? 'japanTrees' : 'cityScenery',
          kind: special ? trees : skin.index * 3 + (i % 2),
          size: 110 + noise(id + 4) * 50,
        });
      }
      if (i % 3 === 1) {
        objects.push({
          ...prop,
          category: 'street',
          offset: 10,
          family: 'cityScenery',
          kind: skin.index * 3 + 2,
        });
      }
      if (i % 11 === 4 && scene.urban > 0.43) {
        objects.push({
          ...prop,
          category: 'street',
          offset: 12,
          family: 'japanCrowd',
          kind: (i + side) % 4,
          size: 24,
        });
      }
    }
  }
  for (const f of [0.23, 0.72]) {
    const world = start + f * (end - start);
    const ref = link?.signs.findLast(
      ([at]) => link.timeAt(at) <= f * link.seconds,
    )?.[1];
    if (!bridgeAt(world))
      objects.push({
        world,
        type: 'japanSign',
        route: [ref ?? scene.road, scene.name],
      });
  }
}

function scenery(scene, route) {
  const { start, end, deck, decks, link } = route;
  const local = !link && regionalStreet(scene, route);
  const objects = local?.objects ?? [];
  if (local) Object.assign(route.mat, local.material);
  else neighbourhood(scene, route, objects);
  function rails(a, b, kind, cable) {
    for (let w = a; w < b; w += 31) {
      const length = Math.min(31, b - w);
      objects.push({
        world: w + length / 2,
        type: 'rail',
        length,
        start: a,
        stop: b,
        kind,
        cable,
      });
    }
  }
  for (const span of decks ?? (deck ? [deck] : [])) {
    if (span.kind === 'suspension') {
      // Fit each approach, main span and exit to the mapped crossing, in
      // driving order. Kurushima is a chain of three suspension bridges.
      const spans =
        scene.name === 'IMABARI' && !decks
          ? [190, 600, 170, 250, 1020, 245, 260, 1030, 280]
          : [960, 1991, 960];
      const profile = [0, ...KANMON_TOWERS, 1];
      const meters = spans.reduce((sum, n) => sum + n, 0);
      let before = span.start;
      for (const [i, length] of spans.entries()) {
        const part = i % 3;
        const after = before + ((span.end - span.start) * length) / meters;
        rails(before, after, span.kind, [profile[part], profile[part + 1]]);
        if (part !== 2)
          objects.push({ world: after, type: 'tower', kind: span.kind });
        before = after;
      }
    } else rails(span.start, span.end, span.kind);
  }
  if (scene.shore || scene.type === 'mountain') {
    rails(start, deck?.start ?? end, 'guard');
    if (deck) rails(deck.end, end, 'guard');
  }
  return objects;
}

// Distant ridges, waterfront silhouettes and lights sit behind the streets.
// Movement tracks the panorama, keeping the playable lanes unobstructed.
export function drawJapanHorizon(ctx, m) {
  const { japan, bend } = m;
  const horizon = Math.max(m.horizon, Math.ceil(m.geometry.minY));
  const night = japan.weather.to === 'twilight';
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 32, 320, Math.round(horizon) - 32);
  ctx.clip();
  if (night) {
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = i % 3 ? '#c394df' : '#ffeeaa';
      ctx.fillRect(
        Math.round(sceneryNoise(japan.seed + i) * 320 - bend * 0.03),
        36 + Math.round(sceneryNoise(i) * 42),
        1,
        1,
      );
    }
    const moon = Math.round(64 - bend * 0.05);
    for (let y = -6; y <= 6; y++) {
      const h = Math.round(Math.sqrt(38 - y * y));
      ctx.fillStyle = '#ffe7b0';
      ctx.fillRect(moon - h, 55 + y, 2 * h + 1, 1);
    }
  }
  drawPanorama(ctx, m, horizon);
  ctx.restore();
}

function illustration(w, h, paint) {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  paint((color, x, y, width = 1, height = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(x),
      Math.round(y),
      Math.round(width),
      Math.round(height),
    );
  });
  return canvas;
}
export function japanTrees() {
  const bark = '#4b3541';
  return ['#30726a', '#cd5128', '#638548', '#378762', '#608b61'].map(
    (green, kind) =>
      illustration(48, 72, (box) => {
        box(bark, 22, 20, 5, 52);
        box('#bc8163', 23, 28, 1, 43);
        if (kind === 0) {
          for (let i = 5; i >= 0; i--) {
            const spread = 6 + i * 3;
            for (let x = -spread; x <= spread; x++) {
              const n = sceneryNoise((i + 1) * 85 + x);
              const y = 1 + i * 9 + Math.round((Math.abs(x) * 12) / spread);
              const deep = Math.floor(n * 4);
              box('#223f38', 24 + x, y, 1, 7 + deep);
              box(x < 0 ? '#48765a' : green, 24 + x, y, 1, 4 + deep);
              box('#72909f', 24 + x, y, 1, 3 + (deep % 2));
              box(
                x < 3 ? '#f3fbf8' : '#8fc8bd',
                24 + x,
                y,
                1,
                2 + Math.floor(n * 2),
              );
              if (n > 0.75) box('#eeeecc', 24 + x, y + 5);
            }
          }
          box('#72909f', 16, 69, 16, 3);
          box('#eeeecc', 18, 68, 10, 2);
        } else if (kind === 1 || kind === 4) {
          for (const side of [-1, 1])
            for (let x = 0; x < 16; x++) {
              const y = 49 - x - Math.floor((x * x) / 20);
              box(bark, 23 + x * side, y, 3, 6);
              box('#876a58', 24 + x * side, y, 1, 4);
            }
          const tones =
            kind === 1
              ? ['#773344', '#aa5544', '#cc7755', '#ffcc88']
              : ['#223f38', '#315747', '#608b61', '#b4b37a'];
          for (let i = 0; i < 43; i++) {
            const a = i * 2.4,
              r = 17 - i * 0.34;
            const x = 24 + Math.cos(a) * r,
              y = 22 + Math.sin(a) * r * 0.87;
            for (let j = -5; j <= 5; j++) {
              const dy = Math.sqrt(26 - j * j);
              const n = sceneryNoise(13 * i + j);
              box(tones[0], x + j, y - dy, 1, 2 * dy + 1);
              box(tones[1], x + j, y - dy - 1, 1, dy + 3 + n * 2);
              box(tones[2], x + j, y - dy - 1, 1, dy * n + 1);
              if (n > 0.5) box(tones[3], x + j, y - dy, 1, 1 + n);
            }
          }
        } else if (kind === 3) {
          for (let k = 0; k < 10; k++) {
            const side = k % 2 ? 1 : -1;
            for (let j = 0; j < 19; j++) {
              const y = 20 - j * (1.65 - 0.19 * k) + j * j * 0.057;
              const x = 24 + side * j * (k < 2 ? 0.44 : 1);
              box(j % 4 ? '#1b5749' : '#294c44', x, y, 3, 5);
              box(k % 3 ? '#65ac46' : '#98b45d', x, y, 3, 2);
            }
          }
          for (let i = 0; i < 5; i++)
            box('#8c513b', 19 + (i % 3) * 3, 21 + Math.floor(i / 3) * 3, 3, 3);
        } else {
          for (let i = 0; i < 35; i++) {
            const theta = i * 2.4,
              r = 21 - i * 0.48;
            const x = 24 + Math.cos(theta) * r * 0.77,
              y = 29 + Math.sin(theta) * r;
            box('#2d5543', x - 6, y, 12, 9);
            box(green, x - 6, y - 4, 11, 9);
            box('#93b549', x - 6, y - 4, 6, 3);
            box('#ff9b3a', x, y, 3, 3);
          }
        }
      }),
  );
}

export function crowdSprites() {
  return ['#e975a2', '#68b9d2', '#e8ad53', '#a88cce'].map((coat, k) =>
    illustration(17, 38, (box) => {
      const hair = ['#876a58', '#443355', '#cc7755', '#614c48'][k];
      const ink = '#221133',
        skin = '#ffdbbc',
        light = '#eeeecc';
      for (const x of [4, 10]) {
        box(ink, x, 22, 4, 15);
        box('#554466', x + 1, 25, 1, 9);
        box(ink, x - 1, 35, 6, 3);
        box(light, x, 35, 5, 2);
      }
      box(hair, 3, 4, 11, k % 2 ? 6 : 14);
      box(ink, 2, 12, 13, 14);
      box(coat, 3, 13, 11, 12);
      box(light, 8, 13, 2, 12);
      box(ink, 4, 2, 10, 10);
      box(skin, 5, 4, 8, 7);
      box(hair, 3, 2, 12, 4);
      box(hair, 5, 1, 8);
      box('#dd9977', 5, 3, 5);
      box(hair, 3, 4, 3, 6);
      box(ink, 8, 6, 1, 2);
      box(ink, 11, 6, 1, 2);
      box('#aa5544', 9, 9, 2);
      box(light, 5, 12, 8, 2);
      box(ink, 1, 15, 4, 9);
      box(coat, 2, 15, 2, 6);
      box(skin, 2, 21, 2, 2);
      if (k % 2) {
        box(coat, 3, 1, 11, 3);
        box(ink, 4, 4, 12);
        box(light, 8, 1, 3, 2);
      } else {
        for (let j = 0; j < 8; j++) box(ink, 5 + j, 14 + j, 2);
        box(ink, 10, 20, 7, 8);
        box('#aa5544', 11, 21, 5, 6);
        box(light, 12, 23, 3);
      }
    }),
  );
}

export function drawJapanFlurries(ctx, m) {
  const district = m.scene.district ?? m.scene.region;
  const snow = district === 'hokkaido';
  if ((!snow && district !== 'tohoku') || m.player?.reducedMotion || m.tunnel)
    return;
  for (let i = 0; i < (snow ? 74 : 20); i++) {
    const phase = sceneryNoise(i + 27);
    const y = (Math.round(phase * 250 + m.t * (12 + phase * 71)) % 250) + 32;
    const x =
      Math.round(i * 173 + m.t * 18 + Math.sin(y * 0.04 + i) * 12) % 320;
    if (!snow && y > 140 && x > 84 && x < 240) continue;
    ctx.fillStyle = snow
      ? phase > 0.7
        ? '#fff4df'
        : '#b8d4e8'
      : i % 2
        ? '#df6f37'
        : '#ffc06a';
    ctx.fillRect(x, y, phase > 0.75 || !snow ? 2 : 1, snow ? 1 : 2);
  }
}
