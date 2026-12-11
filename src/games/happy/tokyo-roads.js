import data from './tokyo-routes.json' with { type: 'json' };
import { CITY_JUNCTIONS, cityNamed } from './itinerary.js';

export const shinjuku = CITY_JUNCTIONS.find((fork) => fork.city === 'SHINJUKU');
const features = Object.fromEntries(data.features.map((f) => [f.id, f]));
const junction = features.approach.geometry.coordinates.at(-1);
const longitudeScale = Math.cos((junction[1] * Math.PI) / 180);

// Fit each measured line to its share of the stage clock. Both pieces use
// the junction as their origin, so their positions and bearings join there.
function fitLine(feature, start, end) {
  let length = 0;
  const points = feature.geometry.coordinates.map(([lon, lat], i, coords) => {
    if (i) {
      const [lastLon, lastLat] = coords[i - 1];
      length += Math.hypot((lon - lastLon) * longitudeScale, lat - lastLat);
    }
    return {
      east: (lon - junction[0]) * longitudeScale,
      north: lat - junction[1],
      length,
    };
  });
  const scale = (end - start) / length;
  return points.map((p) => ({
    east: p.east * scale,
    north: p.north * scale,
    world: start + p.length * scale,
  }));
}

function makeCourse(approach, feature, split, end) {
  const start = approach[0].world;
  const road = fitLine(feature, split, end);
  const vertices = [...approach.slice(0, -1), ...road];
  const signs = Object.entries(feature.properties.crossings).map(
    ([i, name]) => ({
      world: road[i].world,
      type: 'routeSign',
      route: [feature.properties.ref, name],
    }),
  );
  // Equal-distance samples keep road projection constant-time per scanline.
  const spacing = 24;
  const forkIndex = Math.ceil((split - start) / spacing);
  const first = split - forkIndex * spacing;
  const count = Math.ceil((end - first) / spacing);
  const raw = [];
  let segment = 0;
  for (let i = 0; i <= count; i++) {
    const w = first + i * spacing;
    while (segment < vertices.length - 2 && vertices[segment + 1].world < w)
      segment++;
    const a = vertices[segment],
      b = vertices[segment + 1];
    const u = (w - a.world) / (b.world - a.world);
    raw.push([
      a.east + (b.east - a.east) * u,
      a.north + (b.north - a.north) * u,
    ]);
  }
  // Round surveyed corners over a few pixels of travel for the chase camera.
  const path = raw.map((p, i) => {
    const radius = Math.min(3, i, count - i, Math.abs(i - forkIndex));
    return p.map(
      (v, axis) => (raw[i - radius][axis] + 2 * v + raw[i + radius][axis]) / 4,
    );
  });
  function position(world, axis) {
    const index = (world - first) / spacing;
    const i = Math.max(0, Math.min(count - 1, Math.floor(index)));
    return path[i][axis] + (path[i + 1][axis] - path[i][axis]) * (index - i);
  }
  return { position, signs };
}

export function createTokyoRoads(distanceAt, playerZ) {
  const start = distanceAt(cityNamed('SHINJUKU').start) + playerZ;
  const split = distanceAt(shinjuku.time) + playerZ;
  const end = distanceAt(shinjuku.alternate.end) + playerZ;
  const approach = fitLine(features.approach, start, split);
  const left = makeCourse(approach, features.shibuya, split, end);
  const right = makeCourse(approach, features.chofu, split, end);
  const course = (choices) => (choices?.[shinjuku.id] === 1 ? right : left);
  function project(course, here, ahead, z) {
    const p = course.position;
    // Look along the approach at the decision line. Both exits then share
    // a camera until the driver actually turns onto one of them.
    const east = p(here, 0) - p(here - 192, 0);
    const north = p(here, 1) - p(here - 192, 1);
    const across =
      (p(ahead, 0) - p(here, 0)) * north - (p(ahead, 1) - p(here, 1)) * east;
    // Exaggerate the actual bearing changes for the 320px arcade view.
    return (
      145 * Math.tanh((110 * across) / (Math.hypot(east, north) * z * 145))
    );
  }
  return {
    start,
    split,
    end,
    signs: (choices) => course(choices).signs,
    separation(world) {
      if (world <= split) return 0;
      const z = world - split + playerZ;
      const gap =
        project(right, split, world, z) - project(left, split, world, z);
      // The branch renderer expects half the spacing in world units.
      return (Math.max(0, gap) * z) / 44;
    },
    lateral(travel, z, choices) {
      return project(course(choices), travel + playerZ, travel + z, z);
    },
  };
}
