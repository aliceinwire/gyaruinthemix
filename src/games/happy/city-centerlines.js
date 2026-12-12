import tokai from './tokai-routes.json' with { type: 'json' };
import shonan from './shonan-routes.json' with { type: 'json' };
import kansai from './kansai-routes.json' with { type: 'json' };
import { cityNamed } from './itinerary.js';
import { sampleRoad, projectRoad } from './mapped-road.js';

function makeRoad(line, data, distanceAt, playerZ) {
  const { city, ref, streets = [] } = line.properties;
  const scene = cityNamed(city);
  const start = distanceAt(scene.start) + playerZ,
    end = distanceAt(scene.end) + playerZ;
  const [lon, lat] = line.geometry.coordinates[0];
  const eastMeters = 111195 * Math.cos((lat * Math.PI) / 180);
  const local = ([x, y]) => ({
    east: (x - lon) * eastMeters,
    north: (y - lat) * 111195,
  });
  let length = 0;
  const points = line.geometry.coordinates.map(local);
  for (let i = 0; i < points.length; i++) {
    if (i)
      length += Math.hypot(
        points[i].east - points[i - 1].east,
        points[i].north - points[i - 1].north,
      );
    points[i].meters = length;
  }
  const scale = (end - start) / length;
  const vertices = points.map((p) => ({
    east: p.east * scale,
    north: p.north * scale,
    world: start + p.meters * scale,
  }));
  const position = sampleRoad(vertices, start, start, end);
  function timeAt(world) {
    let a = scene.start,
      b = scene.end;
    for (let i = 0; i < 28; i++) {
      const mid = (a + b) / 2;
      if (distanceAt(mid) + playerZ < world) a = mid;
      else b = mid;
    }
    return (a + b) / 2;
  }
  // Project onto the nearest road segment. Positive lateral distance is on the driver’s right.
  function locate(coordinates) {
    const p = local(coordinates);
    let nearest = Infinity,
      result;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        dx = b.east - a.east,
        dy = b.north - a.north,
        span = b.meters - a.meters;
      if (!span) continue;
      const x = p.east - a.east,
        y = p.north - a.north;
      const u = Math.max(0, Math.min(1, (x * dx + y * dy) / (span * span)));
      const distance = Math.hypot(x - u * dx, y - u * dy);
      if (distance >= nearest) continue;
      nearest = distance;
      const world = start + (a.meters + u * span) * scale;
      result = { world, lateral: (scale * (x * dy - y * dx)) / span };
    }
    return { ...result, time: timeAt(result.world) };
  }
  const sites = new Map();
  let bridge, frontage;
  for (const feature of data.features.filter(
    (f) => f.properties.city === city && f !== line,
  )) {
    const { kind, name, variant } = feature.properties;
    const coords = feature.geometry.coordinates;
    if (kind === 'bridge') {
      const entry = locate(coords[0]),
        exit = locate(coords.at(-1));
      bridge = {
        name,
        start: entry.world,
        end: exit.world,
        entryTime: entry.time,
        exitTime: exit.time,
      };
    } else if (kind === 'frontage')
      frontage = { name, variant, ...locate(coords) };
    else sites.set(name, locate(coords));
  }
  const sections = [
    { time: scene.start, ref },
    ...streets.map((s) => ({ ...s, time: timeAt(vertices[s.index].world) })),
  ];
  return {
    start,
    end,
    sites,
    bridge,
    frontage,
    streetAt: (t) => sections.findLast((s) => t >= s.time) ?? sections[0],
    lateral: (travel, z) =>
      projectRoad(position, travel + playerZ, travel + z, z),
  };
}

export function createCityRoads(distanceAt, playerZ) {
  const roads = new Map();
  for (const data of [shonan, tokai, kansai]) {
    for (const line of data.features) {
      if (line.properties.kind !== 'road') continue;
      roads.set(
        line.properties.city,
        makeRoad(line, data, distanceAt, playerZ),
      );
    }
  }
  return roads;
}
