import { sampleRoad, projectRoad } from './mapped-road.js';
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
  return { position: sampleRoad(vertices, start, split, end), signs };
}

export function createTokyoRoads(distanceAt, playerZ) {
  const start = distanceAt(cityNamed('SHINJUKU').start) + playerZ;
  const split = distanceAt(shinjuku.time) + playerZ;
  const end = distanceAt(shinjuku.alternate.end) + playerZ;
  const approach = fitLine(features.approach, start, split);
  const left = makeCourse(approach, features.shibuya, split, end);
  const right = makeCourse(approach, features.chofu, split, end);
  const course = (choices) => (choices?.[shinjuku.id] === 1 ? right : left);
  return {
    start,
    split,
    end,
    signs: (choices) => course(choices).signs,
    separation(world) {
      if (world <= split) return 0;
      const z = world - split + playerZ;
      const gap =
        projectRoad(right.position, split, world, z) -
        projectRoad(left.position, split, world, z);
      // The branch renderer expects half the spacing in world units.
      return (Math.max(0, gap) * z) / 44;
    },
    lateral(travel, z, choices) {
      return projectRoad(
        course(choices).position,
        travel + playerZ,
        travel + z,
        z,
      );
    },
  };
}
