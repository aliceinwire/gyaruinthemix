import { createRun, step, visiblePickups } from '../happy/simulation.js';
import { cityNamed } from '../happy/itinerary.js';
import { shinjuku } from '../happy/tokyo-roads.js';
import { clamp, distanceAt, NAV, PLAYER_Z } from '../happy/route.js';
import { TRAFFIC, trafficPosition } from '../happy/traffic.js';
import { rivalSprite } from '../happy/rivals.js';

export const recordKey = 'gyaruinthemix.flyer.shibuya.v1';
const origin = cityNamed('SHINJUKU');
const city = cityNamed('SHIBUYA');
const route = { [shinjuku.id]: -1 };
const road = NAV.tokyoRoads;
export const markers = [
  { world: road.start, name: '新宿' },
  { world: road.split, name: '新宿四丁目' },
  ...road
    .signs(route)
    .slice(0, 3)
    .map(({ world, route }) => ({
      world,
      name: {
        'KITA-SANDO': '北参道',
        JINGUMAE: '神宮前',
        'MIYASHITA PARK': '宮下公園',
      }[route[1]],
    })),
];
export const goal = markers.at(-1).world;
const cars = TRAFFIC.filter(
  (car) =>
    car.passTime >= origin.start && distanceAt(car.passTime) + PLAYER_Z < goal,
);

export function newDrive(reducedMotion = false) {
  // Isolate the short drive from the tour, garage, saves and achievements.
  const run = createRun({
    version: 2,
    checkpoint: origin.index,
    health: 100,
    hearts: 0,
    score: 0,
    elapsed: 0,
  });
  Object.assign(run.routeChoices, route);
  run.status = 'running';
  run.target = 0;
  run.reducedMotion = reducedMotion;
  return run;
}
export const worldAt = (run) => distanceAt(run.progress) + PLAYER_Z;
export const fraction = (run) =>
  clamp((worldAt(run) - road.start) / (goal - road.start));
export const locationName = (run) =>
  markers.findLast((mark) => mark.world <= worldAt(run))?.name || origin.name;
export const scoreOf = (run) =>
  Math.floor(run.score) +
  run.chain.count * 150 +
  Math.max(0, Math.floor(35 * fraction(run) - run.elapsed)) * 25;
export const numberText = (score) => String(score).padStart(6, '0');
export const timeText = (elapsed) => elapsed.toFixed(2) + 's';
export const moveLane = (target, side) => clamp(target + side, -1, 1);

export function advance(run, dt) {
  if (run.status !== 'running') return;
  // Keep the live collision, slow-down and chain penalties. Every guest can finish.
  run.health = Math.max(55, run.health);
  const steer = clamp((run.target - run.lane) * 7 - run.velocity * 0.5, -1, 1);
  const collision = run.collision;
  step(run, { steer }, Math.min(dt, 1 / 30));
  if (run.collision > collision) {
    // Guide back into a free lane after contact instead of repeatedly rear-ending the same car.
    const ahead = objects(run).filter(
      (car) => !car.heart && !car.player && car.z < 120,
    );
    const lanes = run.target === 0 ? [-1, 1] : [0, -run.target];
    run.target =
      lanes.find((lane) =>
        ahead.every((car) => Math.abs(car.lane - lane) > 0.62),
      ) ?? lanes[0];
  }
  if (worldAt(run) >= goal && run.checkpoint === city.index)
    run.status = 'finished';
}

export function objects(run) {
  // Keep a passed vehicle visible until it has crossed the bottom of this camera.
  const items = cars
    .map((o) => trafficPosition(o, run.progress, run.traffic))
    .filter((o) => !o.hidden && o.z > -32 && o.z < 1480);
  const rival = rivalSprite(run);
  if (rival) items.push(rival);
  for (const pickup of visiblePickups(run)) {
    if (distanceAt(pickup.time) + PLAYER_Z < goal)
      items.push({ ...pickup, heart: true });
  }
  items.push({ z: PLAYER_Z, lane: run.lane, player: true });
  return items.sort((a, b) => b.z - a.z);
}
