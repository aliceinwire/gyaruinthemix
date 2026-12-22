import atlas from './road-links.json' with { type: 'json' };
import municipalities from './municipal-roads.json' with { type: 'json' };

// Geometry is stored as encoded polylines at six decimal places. Keep only
// the roads actually driven in memory, in longitude/latitude like the city data.
const decoded = new WeakMap();
export function roadLine(record) {
  if (decoded.has(record)) return decoded.get(record);
  const { line } = record;
  let i = 0,
    lat = 0,
    lon = 0;
  function delta() {
    let v = 0,
      shift = 0,
      byte;
    do {
      byte = line.charCodeAt(i++) - 63;
      v |= (byte & 31) << shift;
      shift += 5;
    } while (byte >= 32);
    return (v >>> 1) ^ -(v & 1);
  }
  const points = [];
  while (i < line.length) {
    lat += delta();
    lon += delta();
    points.push([lon / 1e6, lat / 1e6]);
  }
  decoded.set(record, points);
  return points;
}

export const localRoad = (name) =>
  atlas.local[name] && roadLine(atlas.local[name]);
export const roadKey = (scene) => (scene.region ? 'j.' : '') + scene.name;
export const roads = { ...atlas.links, ...municipalities.links };
// Keep each branch on its own stage clock so adding a road never renumbers
// checkpoints from an earlier drive through the same prefecture.
export const localRoutes = municipalities.prefectures.flatMap((pref) => [
  pref,
  ...(pref.detours ?? []).map((route) => ({
    ...route,
    name: pref.name,
    district: pref.district,
  })),
]);
export const prefectures = municipalities.prefectures.map((pref) => ({
  ...pref,
  cities: [
    ...pref.cities,
    ...(pref.detours ?? []).flatMap((road) => road.cities),
  ],
}));
export const crossings = municipalities.crossings;
