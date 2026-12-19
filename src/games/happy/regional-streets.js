import { sceneryNoise } from './building-layout.js';

// Indices refer to vertices of each local driving line. The distance between
// vertices varies considerably, especially along the Sendai West Road.
const streets = {
  CHIBA: {
    material: { walk: 32, land: '#59616a', paving: '#78828a', tile: '#72909f' },
    signs: [
      [3, 'TONYA-CHO'],
      [6, 'SOGA'],
    ],
  },
  SENDAI: {
    material: { walk: 43, land: '#876a58', paving: '#958a91', tile: '#b4916c' },
    signs: [
      [1, 'HIROSE'],
      [8, 'ORITATE'],
    ],
  },
  SAPPORO: {
    material: { walk: 46, land: '#d8d2b6', paving: '#72909f', tile: '#a1ada6' },
    signs: [
      [2, 'KITA 18'],
      [7, 'KITA 34'],
    ],
  },
};

export function regionalStreet(scene, road) {
  const data = streets[scene.name];
  if (!data) return;
  const { start, end, stations, seed, bridgeAt } = road;
  const objects = [];
  const random = (n) => sceneryNoise(seed + n);
  for (const [index, district] of data.signs)
    objects.push({
      world: stations[index],
      type: 'japanSign',
      route: [scene.road, scene.name],
      district,
    });
  for (const side of [-1, 1]) {
    if (scene.shoreSide === side) continue;
    for (let i = 0; ; i++) {
      const id = i * 137 + side * 227;
      const world = start + i * 52 + (side === 1 ? 26 : 0) + random(id) * 10;
      if (world >= end) break;
      if (
        bridgeAt(world) ||
        road.tunnels?.some((t) => world >= t.start && world < t.end)
      )
        continue;
      function put(
        kind,
        size,
        offset,
        category = 'building',
        family = 'regional',
      ) {
        objects.push({
          type: 'prop',
          world,
          side,
          family,
          kind,
          size,
          offset,
          category,
        });
      }
      const tree = (kind, size, offset) =>
        put(kind, size, offset, 'nature', 'japanTrees');
      const crowd = () =>
        put((i + side + 4) % 4, 21, 14, 'street', 'japanCrowd');
      const back = (kind) =>
        put(kind, 195, 290 + random(id + 1) * 130, 'background');
      const setback = 58 + random(id + 2) * 38;
      const pick = (kinds) => kinds[Math.floor(random(id + 3) * kinds.length)];
      if (scene.name === 'CHIBA') {
        const docks = world >= stations[3];
        back(
          docks
            ? pick(['silos', 'crane', 'silos'])
            : pick(['quayOffice', 'portTower']),
        );
        if (i % 5 !== 4)
          put(
            docks
              ? [
                  'depot',
                  'crane',
                  'wharf',
                  'quayOffice',
                  'silos',
                  'wharf',
                  'crane',
                ][i % 7]
              : pick(['quayOffice', 'portTower', 'depot']),
            190,
            setback,
          );
        if (i % 3 === 0) put('fence', 108, 33, 'street');
        else if (!docks && i % 5 === 2) crowd();
      } else if (scene.name === 'SENDAI') {
        if (world < stations[2]) {
          back('avenue');
          put(
            ['books', 'tea', 'bakery', 'avenue'][
              (i + (side === 1 ? 2 : 0)) % 4
            ],
            164,
            setback,
          );
          if (i % 3 === 0) tree(1, 102, 32);
          else if (i % 3 === 1) crowd();
        } else {
          tree(
            i % 3 ? 1 : 4,
            112 + random(id + 4) * 59,
            35 + random(id + 5) * 102,
          );
          put(
            i % 2 ? 4 : 1,
            204,
            218 + random(id + 6) * 95,
            'background',
            'japanTrees',
          );
        }
      } else {
        const downtown = world < stations[6];
        const gap = stations.some((w) => Math.abs(world - w) < 34);
        if (!gap) {
          const corner = stations.some((w) => world > w && world - w < 94);
          if (downtown || i % 4 !== 1)
            put(
              corner
                ? 'corner'
                : pick(
                    downtown
                      ? ['glass', 'north', 'corner', 'brick']
                      : ['brick', 'north', 'brick'],
                  ),
              169,
              setback,
            );
          else tree(0, 98, 64);
          if (i % 3 === 0) tree(0, 72, 39);
          if (i % 7 === 1) crowd();
          if (i % 5 === 2) put('marker', 17, 9, 'street');
        }
        back(downtown ? 'glass' : pick(['brick', 'north']));
      }
    }
  }
  return { material: { ...data.material, verge: scene.name }, objects };
}
