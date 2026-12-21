import { createChain } from './chain.js';
import { controlAt } from './controls.js';
import {
  exitTime,
  MAX_TOUR_HEARTS,
  nextRoad,
  updateExit,
} from './drive-network.js';
import { cityRoutes } from './japan-routes.js';
import { END, sceneForStage } from './itinerary.js';
import { MAX_ROAD_SPEED } from './parts.js';
import { matchesTank } from './rally.js';
import { roadActivity, roadDuel } from './road-activity.js';
import { NAV } from './route.js';
import { roadLink, roadPosition } from './road-links.js';
import { prepareTraffic, TRAFFIC } from './traffic.js';

const between = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const forkAt = (scene, progress) =>
  !scene.region &&
  NAV.FORKS.find((f) => f.city === scene.name && progress >= f.time);

// Save the stage clock, not the rounded distance on the sign. The same
// clock drives the map, bridge spans, traffic and pickup positions.
function segment(run) {
  const { checkpoint, routeChoices, progress } = run;
  const scene = sceneForStage(checkpoint, routeChoices);
  if (!scene || progress <= scene.start || progress >= scene.end) return;
  const link = roadLink(run, scene);
  const gate = exitTime(run, scene);
  const locked = gate !== undefined && progress >= gate;
  const turn = locked ? run.turn : null;
  if (locked && turn !== -1 && turn !== 1) return;
  const fork = forkAt(scene, progress);
  const choice = fork ? routeChoices[fork.id] : null;
  if (fork && choice !== -1 && choice !== 1) return;
  // A confirmed city exit can precede the measured road. Never commit
  // a lane that is still only a preview on the approach to the sign.
  if (!link && !turn && !fork?.alternate) return;
  return {
    from: scene.name,
    to: link?.inbound ? scene.name : nextRoad(run)?.name,
    path: run.drive?.path ?? 'main',
    turn,
    choice,
  };
}

// The city checkpoint stays intact. A single storage write replaces the
// previous road position, or leaves both intact if storage is unavailable.
export function roadSnapshot(run, checkpoint) {
  if (
    run.status !== 'running' ||
    run.trial ||
    run.crash ||
    run.voyage ||
    run.airborne ||
    run.club?.show?.ramp?.started ||
    run.club?.servicing ||
    (run.japan && !run.drive) ||
    controlAt(run.progress).phase !== 'road' ||
    !checkpoint ||
    checkpoint.driveId !== run.driveId ||
    checkpoint.checkpoint !== run.checkpoint ||
    checkpoint.voyage
  )
    return;
  const route = segment(run);
  if (!route) return;
  const {
    progress,
    lane,
    cameraLane,
    velocity,
    speed,
    score,
    health,
    elapsed,
    hearts,
    combo,
    boost,
    tank,
    chain,
  } = run;
  return {
    ...checkpoint,
    road: {
      ...route,
      progress,
      lane,
      cameraLane,
      velocity,
      speed,
      score,
      health,
      elapsed,
      hearts,
      combo,
      boost,
      tuned: run.tuned,
      tank: {
        tune: tank.tune,
        capacity: tank.capacity,
        charge: tank.charge,
        used: tank.used,
      },
      chain: {
        points: chain.points,
        count: chain.count,
        linked: chain.linked,
        burst: chain.burst,
        movedAt: chain.movedAt,
        pending: chain.pending,
      },
      duel: roadDuel(run.duel),
      activity: roadActivity(run),
      collected: [...run.collected],
      resolved: [...run.resolved],
    },
  };
}

export function restoreRoad(run, road) {
  if (
    !road ||
    !between(road.progress, 0, END) ||
    controlAt(road.progress).phase !== 'road'
  )
    return false;
  const {
    progress,
    lane,
    cameraLane,
    velocity,
    speed,
    score,
    health,
    elapsed,
    hearts,
    combo,
    boost,
    tank,
    chain,
    collected,
    resolved,
  } = road;
  if (
    !between(lane, -2.1, 2.1) ||
    !between(cameraLane, -2.1, 2.1) ||
    !between(velocity, -10, 10) ||
    !between(speed, 0, MAX_ROAD_SPEED) ||
    !between(score, 0, Number.MAX_SAFE_INTEGER) ||
    !between(health, 0, 100) ||
    !health ||
    !between(elapsed, run.elapsed, 86400) ||
    elapsed >= 86400 ||
    !Number.isInteger(hearts) ||
    !between(hearts, run.hearts, run.drive ? MAX_TOUR_HEARTS : 1000) ||
    !Number.isInteger(combo) ||
    !between(combo, 0, hearts) ||
    !between(boost, 0, 100) ||
    !Array.isArray(collected) ||
    collected.length > hearts ||
    !collected.every(
      (id) =>
        Number.isInteger(id) || (typeof id === 'string' && id.length < 96),
    ) ||
    !Array.isArray(resolved) ||
    resolved.length > TRAFFIC.length ||
    !resolved.every(Number.isInteger)
  )
    return false;

  // Rebuild the route from the checkpoint's own map. A mismatched path,
  // invalid branch or changed destination falls back to the city start.
  const scene = sceneForStage(run.checkpoint, run.routeChoices);
  const routeChoices = { ...run.routeChoices };
  const fork = forkAt(scene, progress);
  if (fork) routeChoices[fork.id] = road.choice;
  // Older saves on the through road predate the local exit. The segment
  // check below still has to match the original path and both endpoints.
  if (
    road.turn === null &&
    progress >= scene.end - 2 &&
    exitTime(run, scene) !== undefined &&
    cityRoutes.has(nextRoad({ ...run, turn: 1 }, routeChoices)?.path)
  )
    road = { ...road, turn: -1 };
  const expected = segment({ ...run, progress, turn: road.turn, routeChoices });
  if (
    !expected ||
    !Object.keys(expected).every((key) => expected[key] === road[key])
  )
    return false;

  Object.assign(run, {
    progress,
    lane,
    cameraLane,
    velocity,
    speed,
    score,
    health,
    elapsed,
    hearts,
    combo,
    boost,
    turn: expected.turn,
    routeChoices,
    collected: new Set(collected),
    resolved: new Set(resolved),
  });
  if (road.tuned === true) run.tuned = true;
  run.duel = roadDuel(road.duel, scene);
  if (matchesTank(run.tank, tank)) {
    if ([0, 1, 2].includes(tank.charge)) run.tank.charge = tank.charge;
    run.tank.used = tank.used === true;
  }
  Object.assign(run.chain, createChain(chain).checkpoint);
  if (between(chain?.burst, 0, 2.5)) run.chain.burst = chain.burst;
  if (between(chain?.movedAt, 0, elapsed)) run.chain.movedAt = chain.movedAt;
  const pending = chain?.pending;
  if (
    ['heart', 'pass'].includes(pending?.kind) &&
    between(pending.at, 0, elapsed)
  )
    run.chain.pending = { kind: pending.kind, at: pending.at };
  updateExit(run, scene);
  prepareTraffic(run);
  return true;
}

export function roadLabel(run) {
  const route = segment(run);
  if (!route) return;
  const scene = sceneForStage(run.checkpoint, run.routeChoices);
  const point = roadPosition(roadLink(run, scene), run.progress);
  if (point) return point.label;
  return route.from === route.to ? route.from : route.from + ' → ' + route.to;
}
