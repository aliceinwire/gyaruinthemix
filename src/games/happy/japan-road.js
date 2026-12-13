import { cityProfile } from './city-profiles.js';
import {
  buildingKind,
  buildingSize,
  buildingVariant,
  sceneryNoise,
} from './building-layout.js';
import { streetMaterial } from './city-roads.js';
import { JAPAN_SCENES } from './itinerary.js';
import { createCanvas } from './canvas.js';
import { DEFINITIONS } from './weather.js';
import { japanCourse } from './route.js';
import { KANMON_TOWERS } from './road-structures.js';

// Reuse the original street atlases for neighbourhoods of similar character.
// Only local road references and mapped bridge spans belong to a tour stage.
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

const roads = new WeakMap();
export function japanRoad(scene) {
  if (roads.has(scene)) return roads.get(scene);
  const course = japanCourse(scene);
  const skin = cityProfile(neighbourhoods[scene.name] ?? scene.name);
  const mat = { ...streetMaterial({ from: skin, to: skin, mix: 0 }) };
  const snow = scene.region === 'hokkaido';
  if (snow)
    Object.assign(mat, {
      land: '#c8dbeb',
      tile: '#a5b6ca',
      paving: '#9aa7b3',
      curb: '#e4ebe9',
      edge: '#f8cd70',
    });
  if (scene.region === 'tohoku')
    Object.assign(mat, { land: '#966e4d', tile: '#db9065' });
  if (scene.region === 'okinawa') mat.water = '#368e9b';
  const sequence = skies[scene.region];
  const sky =
    sequence[
      Math.floor((3 * scene.index) / (JAPAN_SCENES[scene.region].length - 1))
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
  const route = { ...course, skin, mat, weather, seed };
  const props = scenery(scene, route);
  route.objects = (travel) => {
    const visible = [];
    for (const o of props) {
      const z = o.world - travel;
      if (
        z + (o.length || 0) / 2 > 8 &&
        z <
          (o.type === 'tower'
            ? 5500
            : o.category === 'background'
              ? 1900
              : 1100)
      )
        visible.push({ ...o, z });
    }
    return visible;
  };
  roads.set(scene, route);
  return route;
}

// Street furniture, trees and shop fronts are pinned to the road rather than
// to the viewport. Their shared depth buffer also clips traffic behind crests.
function scenery(scene, { start, end, bridgeAt, skin, seed, deck }) {
  const objects = [];
  const trees = ['hokkaido', 'tohoku', 'shikoku', 'okinawa'].indexOf(
    scene.region,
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
  if (deck?.kind === 'suspension') {
    // Fit each approach, main span and exit to the mapped crossing, in
    // driving order. Kurushima is a chain of three suspension bridges.
    const spans =
      scene.name === 'IMABARI'
        ? [190, 600, 170, 250, 1020, 245, 260, 1030, 280]
        : [960, 1991, 960];
    const profile = [0, ...KANMON_TOWERS, 1];
    const meters = spans.reduce((sum, n) => sum + n, 0);
    let before = deck.start;
    for (const [i, length] of spans.entries()) {
      const part = i % 3;
      const after = before + ((deck.end - deck.start) * length) / meters;
      rails(before, after, deck.kind, [profile[part], profile[part + 1]]);
      if (part !== 2)
        objects.push({ world: after, type: 'tower', kind: deck.kind });
      before = after;
    }
  } else if (deck) rails(deck.start, deck.end, deck.kind);
  if (scene.shore || scene.type === 'mountain') {
    rails(start, deck?.start ?? end, 'guard');
    if (deck) rails(deck.end, end, 'guard');
  }
  for (const f of [0.23, 0.72]) {
    const world = start + f * (end - start);
    if (!bridgeAt(world))
      objects.push({
        world,
        type: 'japanSign',
        route: [scene.road, scene.name],
      });
  }
  return objects;
}

// Distant ridges, waterfront silhouettes and lights sit behind the streets.
// Movement tracks the panorama, keeping the playable lanes unobstructed.
export function drawJapanHorizon(ctx, m) {
  const { scene, japan, bend } = m;
  const horizon = Math.max(m.horizon, Math.ceil(m.geometry.minY));
  const night = japan.weather.to === 'twilight';
  const cols = night
    ? ['#493974', '#362755', '#251e39']
    : ['#81799d', '#616485', '#49496b'];
  const snow = scene.region === 'hokkaido';
  const alps =
    scene.region === 'chubu' &&
    ['KOFU', 'NAGANO', 'TOYAMA', 'GIFU'].includes(scene.name);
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
  if (snow || alps) {
    for (let x = 0; x < 320; x += 2) {
      const p = x + bend * 0.09;
      const hill = Math.round(
        (alps ? 16 : 9) *
          (1.6 + Math.cos(0.063 * p) + 0.46 * Math.sin(0.153 * p)) +
          sceneryNoise(Math.round(p / 3)) * 4,
      );
      const y = Math.round(horizon) - hill;
      ctx.fillStyle = cols[0];
      ctx.fillRect(x, y, 2, hill);
      if (hill >= (alps ? 30 : 17)) {
        ctx.fillStyle = night ? '#ae96ca' : '#f0e2cf';
        ctx.fillRect(
          x,
          y,
          2,
          1 +
            Math.round(
              (hill - (alps ? 28 : 16)) * 0.6 * sceneryNoise(Math.floor(p)),
            ),
        );
      }
    }
  }
  if (scene.urban > 0.67) {
    for (let i = -3; i < 45; i++) {
      const seed = japan.seed + i * 223;
      const x = Math.round(i * 8 - bend * 0.14),
        h = Math.round((6 + sceneryNoise(seed) * 30) * scene.urban);
      const y = Math.round(horizon) - h;
      ctx.fillStyle = cols[1];
      ctx.fillRect(x, y, 8, h);
      ctx.fillStyle = cols[2];
      ctx.fillRect(x + 6, y, 2, h);
      if (i % 4 === 1) {
        ctx.fillRect(x + 4, y - 7, 1, 7);
        ctx.fillStyle = '#ff6f92';
        ctx.fillRect(x + 4, y - 8, 1, 1);
      }
      ctx.fillStyle = night ? (i % 2 ? '#ffa875' : '#84d6d8') : '#a09abc';
      for (let j = 2; j < h; j += 3)
        if (sceneryNoise(seed + j) > 0.38) ctx.fillRect(x + 1, y + j, 4, 1);
    }
  }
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
  return ['#30726a', '#cd5128', '#638548', '#378762'].map((green, kind) =>
    illustration(48, 72, (box) => {
      box(bark, 22, 20, 5, 52);
      box('#bc8163', 23, 28, 1, 43);
      if (kind === 0) {
        for (let i = 0; i < 5; i++) {
          const y = 3 + i * 9;
          for (let j = 0; j < 20; j++) {
            const n = 1 + (j >> 1) + i * 2;
            box(
              j < 7 ? '#f3fbf8' : j < 12 ? '#aacbd5' : green,
              24 - n,
              y + j,
              n * 2,
              1,
            );
          }
          box('#f0f7ff', 17 - i * 2, y + 12, 5 + i, 3);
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
          box(kind === 1 ? '#872e38' : '#2d5543', x - 6, y, 12, 9);
          box(green, x - 6, y - 4, 11, 9);
          box(kind === 1 ? '#ffb449' : '#93b549', x - 6, y - 4, 6, 3);
          if (kind === 2) box('#ff9b3a', x, y, 3, 3);
        }
      }
    }),
  );
}

export function crowdSprites() {
  return ['#e975a2', '#68b9d2', '#e8ad53', '#a88cce'].map((coat, k) =>
    illustration(13, 35, (box) => {
      const hair = k % 2 ? '#3b2633' : '#7b5240';
      box('#282238', 3, 21, 7, 13);
      box('#f3dfcc', 1, 32, 5, 3);
      box('#f3dfcc', 8, 32, 5, 3);
      box(coat, 2, 10, 9, 14);
      box('#ffdbbc', 3, 3, 7, 8);
      box(hair, 2, 1, 9, 5);
      box(hair, 1, 3, 3, k % 2 ? 5 : 12);
      box('#282238', 6, 6, 1, 2);
      box('#282238', 9, 6, 1, 2);
      box('#ffdbbc', 11, 11, 2, 6);
      box(coat, 1, 13, 2, 7);
      box('#ffdbbc', 1, 20, 2, 3);
    }),
  );
}

export function drawJapanFlurries(ctx, m) {
  const snow = m.scene.region === 'hokkaido';
  if ((!snow && m.scene.region !== 'tohoku') || m.player?.reducedMotion) return;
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
