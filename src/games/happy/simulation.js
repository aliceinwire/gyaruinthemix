import {
  attachRoad,
  regionOf,
  connection,
  exitTime,
  nextRoad,
  journeyProgress,
  updateExit,
  validDrive,
  MAX_TOUR_HEARTS,
} from './drive-network.js';
import { ports, roadLink, roadTime, stageTime } from './road-links.js';
import { restoreRoad, roadSnapshot } from './road-save.js';
import { createChain, breakChain, chargeChain, advanceChain } from './chain.js';
import { cityEvent } from './chain-events.js';
import { tourRivals, stepRival } from './rivals.js';
import { heartReach, starterBuild } from './garage.js';
import { ENGINES, slingshotSpeed } from './engines.js';
import { MAX_ROAD_SPEED } from './parts.js';
import {
  PARTS,
  brakeBonus,
  boostDrain,
  boostRecovery,
  tuningPower,
} from './tuning.js';
import { applyRebuildBonus } from './rebuild.js';
import { clamp, SCENES, NAV } from './route.js';
import {
  TRAFFIC,
  random,
  prepareTraffic,
  advanceTraffic,
  resolveTraffic,
  clearRecoveryLane,
} from './traffic.js';
import { ROLL_LIMIT, RETURN_AT, CRASH_SECONDS } from './crash.js';
import {
  controlAt,
  advanceBoat,
  vehicleTime,
  CONTROL_WINDOWS,
} from './controls.js';
import { state as boatState } from './boat.js';
import { restoreResults, completeCity } from './results.js';
import {
  cityIndexAt,
  cityNamed,
  sceneForStage,
  OLD_CITY_NAMES,
  JAPAN_SCENES,
  TOUR_ROADS,
} from './itinerary.js';

import {
  chargeTank,
  makeTank,
  stock,
  trialStart,
  trialFinish,
} from './rally.js';

export const END = 718;
export const SAVE_KEY = 'gyaruinthemix.happy.journey.v1';
export const BEST_KEY = 'gyaruinthemix.happy.best.v1';
const rng = random(0xa116ee);
// Leave the single-file ramp clear, including the lead-in to the turn.
function pickupMode(time) {
  const { phase, kind } = controlAt(time);
  return phase === 'ramp' || kind === 'automatic' ? null : kind;
}
export const PICKUPS = [];
for (let time = 3, id = 0; time < 706; time += 2.35, id++) {
  const mode = pickupMode(time);
  if (
    !mode ||
    pickupMode(time - 0.8) !== mode ||
    pickupMode(time + 0.8) !== mode
  )
    continue;
  const lane = Math.floor(rng() * 3) - 1;
  if (
    TRAFFIC.some((o) => o.lane === lane && Math.abs(o.passTime - time) < 0.65)
  )
    continue;
  PICKUPS.push({ id, time, lane, mode });
}

// The regional port road meets the ramp at the start of the boarding window.
const { leg: ferry, turn: ferryTurn } = CONTROL_WINDOWS[0];
const waterHearts = PICKUPS.filter(
  (heart) => heart.mode === 'boat' && heart.time < ferry.slow,
);

function board(run, type, saved) {
  const time = saved?.time ?? ferryTurn;
  const [from, to] = ports[type];
  run.voyage = { type, from, to, time };
  run.control = controlAt(time).kind;
  run.club = null;
  run.boatYaw = 0;
  // The road visible from the bow must already use the arrival traffic clock.
  prepareTraffic(run);
  if (saved) {
    const driving = run.control === 'car';
    const limit = driving ? 2.1 : 1.6;
    run.lane = run.cameraLane = Number.isFinite(saved.lane)
      ? clamp(saved.lane, -limit, limit)
      : 0;
    run.speed = Number.isFinite(saved.speed)
      ? clamp(saved.speed, 0, driving ? MAX_ROAD_SPEED : 42.5)
      : driving
        ? 340
        : boatState(time).speed;
  }
  run.boosting = false;
  run.brakingTime = run.exitTime = 0;
  run.collected.clear();
}

const chofu = cityNamed('CHOFU');
const shinjukuFork = NAV.FORKS.find((fork) => fork.city === 'SHINJUKU');
let chofuHearts = 0;
const chofuPickups = PICKUPS.map((heart) => {
  if (heart.time < chofu.start || heart.time >= chofu.end) return heart;
  // Pairs along alternating shoulders give the Chofu exit its own driving line.
  const lane = Math.floor(chofuHearts++ / 2) % 2 ? -1 : 1;
  for (const offset of [0, -0.35, 0.35, -0.7, 0.7]) {
    const time = heart.time + offset;
    if (
      time > chofu.start &&
      time < chofu.end &&
      !TRAFFIC.some(
        (car) => car.lane === lane && Math.abs(car.passTime - time) < 0.65,
      )
    )
      return { ...heart, lane, time };
  }
  return heart;
});
// Follow the same line on a checkpoint retry, with a different rhythm per road.
const drives = new Map();
function regionalHearts(region) {
  if (drives.has(region)) return drives.get(region);
  const roads = TOUR_ROADS[region];
  const hearts = [];
  const slalom = [-1, 0, 1, 0],
    sweeping = [-1, -1, 0, 1, 1, 0];
  for (const road of roads) {
    const line =
      road.type === 'city' || road.type === 'mountain' ? slalom : sweeping;
    let beat = Math.round(road.points[0][0] * 100);
    for (const heart of PICKUPS) {
      if (heart.time < road.start || heart.time >= road.end) continue;
      const lane = line[beat++ % line.length];
      const blocked = TRAFFIC.some(
        (car) =>
          car.lane === lane && Math.abs(car.passTime - heart.time) < 0.65,
      );
      hearts.push(blocked ? heart : { ...heart, lane });
    }
  }
  drives.set(region, hearts);
  return hearts;
}

// Keep the final second before the split free of lane-changing incentives.
// Both collection and drawing use this approach, including on a retry.
const approaches = new WeakMap();
const linkHearts = new WeakMap();
function pickupsFor(run, road, link) {
  const line = cityPickups(run, road);
  if (!link) return line;
  if (!linkHearts.has(link)) {
    const hearts = [];
    for (let offset = 2; offset < link.seconds - 1; offset += 2.5) {
      const clock = link.start + offset;
      const lane = [0, -1, 0, 1][hearts.length % 4];
      if (
        TRAFFIC.some(
          (car) =>
            car.lane === lane &&
            Math.abs(roadTime(car.passTime, link) - clock) < 0.85,
        ) ||
        line.some((heart) => Math.abs(roadTime(heart.time, link) - clock) < 1)
      )
        continue;
      const id = road.name + '/' + link.destination + '/' + offset;
      hearts.push({ id, time: stageTime(clock, link), lane, mode: 'car' });
    }
    linkHearts.set(
      link,
      [...line, ...hearts].sort((a, b) => a.time - b.time),
    );
  }
  return linkHearts.get(link);
}
function cityPickups(run, road) {
  const line = run.japan
    ? regionalHearts(run.routeChoices.japan)
    : run.routeChoices?.[shinjukuFork.id] === 1
      ? chofuPickups
      : PICKUPS;
  const gate = road && exitTime(run, road);
  if (gate === undefined) return line;
  if (!approaches.has(road)) {
    approaches.set(
      road,
      line.map((heart) => {
        if (Math.abs(heart.time - gate) >= 1) return heart;
        return { ...heart, time: gate + (heart.time < gate ? -1.5 : 1.1) };
      }),
    );
  }
  return approaches.get(road);
}

export function isTunedCar(build) {
  return (
    build.id !== 'roadster' ||
    PARTS.some((part) => build[part] > 0) ||
    build.specialty !== 'standard' ||
    Boolean(build.draftKit || build.chainPerk || build.engine || build.parts)
  );
}
export function createRun(save, spec = stock, build = starterBuild) {
  save = migrateSave(save);
  const checkpoint = save?.checkpoint || 0;
  const elapsed = save?.elapsed || 0,
    score = save?.score || 0;
  const progress = SCENES[checkpoint].start;
  const routeChoices = NAV.savedChoices(save?.routeChoices, progress);
  const drive = save?.drive && structuredClone(save.drive);
  if (drive && regionOf(drive.path)) routeChoices.japan = regionOf(drive.path);
  const chain = createChain(save?.chain);
  chain.event = cityEvent(sceneForStage(checkpoint, routeChoices).name);
  const tank = makeTank(spec, save?.tank);
  if (!save && spec.tune === 'touring') chargeTank(tank);
  const run = {
    status: 'ready',
    drive,
    driveId:
      typeof save?.driveId === 'string' && /^[a-f0-9]{24}$/.test(save.driveId)
        ? save.driveId
        : Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
            byte.toString(16).padStart(2, '0'),
          ).join(''),
    build,
    chain,
    rivals: tourRivals(0),
    duel: null,
    boosting: false,
    brakingTime: 0,
    exitTime: 0,
    progress,
    elapsed,
    checkpoint,
    crewSeed: Number.isInteger(save?.crewSeed)
      ? save.crewSeed >>> 0
      : Math.floor(Math.random() * 0x100000000),
    lane: 0,
    velocity: 0,
    speed: 0,
    boost: Number.isFinite(save?.tank?.boost)
      ? clamp(save.tank.boost, 0, 100)
      : 100,
    tank,
    tuned: Boolean(spec.capacity || save?.tuned || isTunedCar(build)),
    trial: false,
    health: save ? Math.max(1, save.health) : 100,
    score,
    ledger: restoreResults(save, checkpoint, elapsed, score),
    checkpointResult: null,
    endingElapsed: 0,
    showEndingResults: true,
    control: controlAt(progress).kind,
    controlEpoch: 0,
    boatYaw: 0,
    combo:
      Number.isInteger(save?.combo) &&
      save.combo > 0 &&
      save.combo <= save.hearts
        ? save.combo
        : 0,
    hearts: save?.hearts || 0,
    routeChoices,
    routePreview: null,
    routeEvent: null,
    invulnerable: 0,
    collision: 0,
    cameraLane: 0,
    crash: null,
    recoveries: 0,
    traffic: new Map(),
    resolved: new Set(),
    collected: new Set(),
    event: '',
    eventTime: 0,
    reducedMotion: false,
  };
  // A saved crossing must match both the last completed stage and the arrival pier.
  if (save?.voyage && drive) {
    const { type, time } = save.voyage;
    const scene = sceneForStage(checkpoint, routeChoices);
    if (
      typeof type === 'string' &&
      type === roadLink(run, scene)?.inbound &&
      ports[type][0] === drive.rows.at(-1).name &&
      Number.isFinite(time) &&
      time >= ferryTurn &&
      time < ferry.end
    )
      board(run, type, save.voyage);
  }
  if (save?.road && !save.voyage && restoreRoad(run, save.road))
    run.resumedRoad = true;
  // A reload can put the car directly under passing traffic.
  if (save && !run.voyage) clearRecoveryLane(run);
  return run;
}
export function createForkTrial(spec = stock, build = starterBuild) {
  const run = createRun(undefined, spec, build);
  run.trial = true;
  run.checkpoint = trialStart;
  run.progress = SCENES[trialStart].start;
  run.ledger = restoreResults(null, trialStart, 0, 0);
  run.speed = build.engine?.cruise ?? ENGINES.stock.cruise;
  return run;
}

// Kanto used numeric checkpoints before the E6 stops were added. Keep the
// old slot intact until a successful save, including for pagehide comparisons.
const previousKanto = [
  'CHIBA',
  'MITO',
  'UTSUNOMIYA',
  'MAEBASHI',
  'SAITAMA',
  'TOKYO',
  'YOKOHAMA',
];
export function kantoIndex(index) {
  if (!Number.isInteger(index)) return -1;
  return JAPAN_SCENES.kanto.findIndex((s) => s.name === previousKanto[index]);
}

export function kantoSave(save, path = save?.drive?.path) {
  if (save?.version !== 2 || !['tokyoBay', 'kanto'].includes(path)) return save;
  const old = save.checkpoint;
  if (save.kantoCity !== undefined)
    return JAPAN_SCENES.kanto[old]?.name === save.kantoCity ? save : null;
  const checkpoint = kantoIndex(old);
  if (checkpoint < 0) return null;
  const copy = { ...save, checkpoint, kantoCity: previousKanto[old] };
  if (
    old &&
    Array.isArray(save.ledger?.cities) &&
    save.ledger.cities.length === old
  ) {
    const cities = Array(checkpoint).fill(null);
    for (const [i, row] of save.ledger.cities.entries()) {
      const index = kantoIndex(i);
      if (row?.index === i) cities[index] = { ...row, index };
    }
    copy.ledger = { ...save.ledger, cities };
  }
  const road = save.road;
  if (road && Number.isFinite(road.progress)) {
    // Link progress is measured in the last two seconds of the city clock.
    const progress = road.progress + (SCENES[checkpoint].end - SCENES[old].end);
    copy.road = { ...road, progress };
    if (!old && road.to === 'MITO' && road.turn === null) {
      copy.road.turn = -1;
      // The old express link had a uniform clock before bridge decks.
      const link = roadLink(
        {
          drive: save.drive,
          checkpoint,
          progress,
          turn: -1,
          routeChoices: { japan: 'kanto' },
        },
        JAPAN_SCENES.kanto[0],
      );
      if (link) {
        const previous = { start: link.start, seconds: 18 };
        const time = roadTime(progress, previous) - link.start;
        if (time >= 0 && time <= previous.seconds)
          copy.road.progress = stageTime(
            link.start + link.timeAt((link.meters * time) / previous.seconds),
            link,
          );
      }
    }
  }
  return copy;
}

export function validSave(save) {
  save = kantoSave(save);
  return (
    [1, 2].includes(save?.version) &&
    Number.isInteger(save.checkpoint) &&
    save.checkpoint >= 0 &&
    save.checkpoint <
      (save.version === 1 ? OLD_CITY_NAMES.length : SCENES.length) &&
    ['score', 'health', 'hearts', 'elapsed'].every(
      (k) => Number.isFinite(save[k]) && save[k] >= 0,
    ) &&
    save.score <= Number.MAX_SAFE_INTEGER &&
    save.health <= 100 &&
    validDrive(save.drive, save.checkpoint) &&
    save.hearts <= (save.drive ? MAX_TOUR_HEARTS : 1000) &&
    save.elapsed < 86400
  );
}
function migrateSave(save) {
  if (!validSave(save)) return null;
  if (save.version === 2) return kantoSave(save);
  const checkpoint = cityNamed(OLD_CITY_NAMES[save.checkpoint]).index;
  let ledger;
  if (
    Array.isArray(save.ledger?.cities) &&
    save.ledger.cities.length === save.checkpoint &&
    save.ledger.cities.every(
      (row, index) => row === null || row?.index === index,
    )
  ) {
    const cities = Array(checkpoint).fill(null);
    save.ledger.cities.forEach((row, oldIndex) => {
      if (!row) return;
      const index = cityNamed(OLD_CITY_NAMES[oldIndex]).index;
      cities[index] = { index, time: row.time, score: row.score };
    });
    ledger = { ...save.ledger, cities };
  }
  return {
    ...save,
    version: 2,
    checkpoint,
    ledger,
    health: Math.max(55, save.health),
  };
}
export function snapshot(run) {
  const checkpoint = {
    version: 2,
    ...(run.routeChoices.japan === 'kanto'
      ? { kantoCity: JAPAN_SCENES.kanto[run.checkpoint].name }
      : {}),
    driveId: run.driveId,
    ...(run.drive ? { drive: structuredClone(run.drive) } : {}),
    ...(run.voyage
      ? {
          voyage: {
            type: run.voyage.type,
            time: run.voyage.time,
            lane: run.lane,
            speed: run.speed,
          },
        }
      : {}),
    // Fatal retries also write a save. Keep only the last completed city's chain.
    chain: { ...run.chain.checkpoint },
    ...(run.tuned ? { tuned: true } : {}),
    tank: {
      tune: run.tank.tune,
      capacity: run.tank.capacity,
      charge: run.tank.charge,
      boost: run.boost,
    },
    combo: run.combo,
    checkpoint: run.checkpoint,
    crewSeed: run.crewSeed,
    score: Math.floor(run.score),
    health: Math.round(run.health),
    hearts: run.hearts,
    elapsed: run.elapsed,
    ledger: structuredClone(run.ledger),
    routeChoices: NAV.savedChoices(
      run.routeChoices,
      SCENES[run.checkpoint].start,
    ),
  };
  return roadSnapshot(run, checkpoint) ?? checkpoint;
}
export function loadSave(storage) {
  try {
    const save = JSON.parse(storage.getItem(SAVE_KEY));
    return validSave(save) ? save : null;
  } catch {
    return null;
  }
}
export function saveRun(storage, run) {
  return writeSave(storage, snapshot(run));
}
export function writeSave(storage, data, expected) {
  try {
    // A direct road save still needs to belong to the active drive.
    if (expected === undefined && data.road) {
      const current = loadSave(storage);
      if (current && current.driveId !== data.driveId) return false;
    }
    // A pagehide flush can run after another drive replaced or cleared the slot.
    if (
      expected !== undefined &&
      storage.getItem(SAVE_KEY) !==
        (expected === null ? null : JSON.stringify(expected))
    )
      return false;
    storage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
export function cityAt(run) {
  if (run.voyage) return run.voyage.from;
  const index = run.crash?.fatal ? run.checkpoint : cityIndexAt(run.progress);
  return sceneForStage(index, run.routeChoices).name;
}
export function visiblePickups(run) {
  if (run.voyage) {
    const { time } = run.voyage;
    if (time < ferry.helm) return [];
    return waterHearts.filter(
      (heart) => heart.time > time && heart.time < time + 4,
    );
  }
  const road = sceneForStage(run.checkpoint, run.routeChoices);
  const next =
    road &&
    road.end - run.progress < 4 &&
    (run.drive || run.exitSign || run.turn) &&
    nextRoad(run);
  const join =
    next &&
    (next.crossing ||
      next.region !== (run.routeChoices.japan ?? null) ||
      next.index !== run.checkpoint + 1);
  const link = roadLink(run, road);
  const clock = roadTime(run.progress, link);
  const visible = [];
  const mode = controlAt(run.progress).kind;
  function add(heart, offset) {
    const z = 22 + 170 * (roadTime(heart.time + offset, link) - clock);
    if (z > 12 && z < 650 && heart.mode === mode) visible.push({ ...heart, z });
  }
  for (const heart of pickupsFor(run, road, link)) {
    if (join && heart.time >= road.end) break;
    if (!run.collected.has(heart.id)) add(heart, 0);
  }
  // The next city's clock may restart at zero or run through a return road.
  // Project only its own hearts, and never show them through a sea crossing.
  if (join && !next.crossing) {
    const start = SCENES[next.index].start;
    const line = next.region ? regionalHearts(next.region) : PICKUPS;
    for (const heart of line) {
      if (heart.time >= start + 4) break;
      if (heart.time >= start) add(heart, road.end - start);
    }
  }
  return visible;
}
function notify(run, event) {
  run.event = event;
  run.eventTime = 2.5;
}
function rollover(run, cause) {
  run.airborne = false;
  run.jumpLift = 0;
  if (run.duel) {
    run.duel.burst = run.duel.charge = 0;
    if (run.duel.ended === null) {
      run.duel.phase = 'missed';
      run.duel.ended = run.elapsed;
    }
  }
  if (cause === 'offroad') run.health = Math.max(0, run.health - 24);
  const fatal = run.health <= 0;
  run.crash = {
    age: 0,
    direction: Math.sign(run.lane) || Math.sign(run.velocity) || 1,
    cause,
    returned: false,
    fatal,
  };
  if (fatal) run.crash.scoreAtImpact = Math.floor(run.score);
  run.combo = 0;
  run.score = fatal ? 0 : Math.max(0, run.score - 150);
  if (fatal) {
    run.hearts = 0;
    if (run.drive) for (const row of run.drive.rows) row.score = 0;
    run.ledger.startScore = 0;
    run.ledger.earlierScore = 0;
    run.ledger.cities = run.ledger.cities.map(
      (row) => row && { ...row, score: 0 },
    );
    run.checkpointResult = null;
  }
  notify(run, 'rollover');
}

/** Fixed-size steps keep steering, impacts and pickups stable at any display rate. */
export function step(run, input, dt) {
  if (run.status !== 'running' || !Number.isFinite(dt) || dt <= 0) return;
  const frameInput = run.crash ? {} : input;
  const initialEpoch = run.controlEpoch;
  let left = Math.min(dt, 0.25);
  while (left > 1e-8 && run.status === 'running') {
    const h = Math.min(left, 1 / 120);
    const stage = run.checkpoint,
      voyage = run.voyage;
    tick(run, run.controlEpoch === initialEpoch ? frameInput : {}, h);
    if (voyage && !run.voyage) break;
    // Settle the regional objective before starting the next timed leg.
    if ((run.japan || run.turn || run.drive) && run.checkpoint !== stage) break;
    left -= h;
  }
}
function finishCity(run) {
  completeCity(run);
  const { points, count, linked } = run.chain;
  run.chain.checkpoint = { points, count, linked };
  run.checkpointResult.reserveUsed = run.tank.used;
  run.tank.used = false;
}
function collectHearts(run, hearts, previous, oldLane, frame) {
  const progress = vehicleTime(run);
  const driving = run.control === 'car';
  for (const o of hearts) {
    if (
      run.collected.has(o.id) ||
      o.time < previous ||
      (run.voyage && o.time === previous) ||
      o.time > progress
    )
      continue;
    const u = (o.time - previous) / (progress - previous || 1);
    const reach = heartReach(driving ? run.build.steering : 0);
    if (Math.abs(oldLane + (run.lane - oldLane) * u - o.lane) < reach) {
      run.collected.add(o.id);
      if (frame) frame.heart = true;
      run.hearts++;
      if (driving) {
        chargeTank(run.tank);
        chargeChain(run, 'heart');
      }
      run.combo++;
      run.score += 100 + run.combo * 25;
      const refill = driving && run.build.specialty === 'slalom' ? 16 : 8;
      run.boost = Math.min(100, run.boost + refill);
      applyRebuildBonus(run, 'heartTune');
      notify(run, 'heart');
    }
  }
}
function tick(run, input, dt) {
  run.elapsed += dt;
  run.invulnerable = Math.max(0, run.invulnerable - dt);
  run.collision = Math.max(0, run.collision - dt);
  run.eventTime = Math.max(0, run.eventTime - dt);
  run.cameraLane += (run.lane - run.cameraLane) * (1 - Math.exp(-7 * dt));
  if (run.crash) {
    advanceTraffic(run, dt);
    run.boosting = false;
    run.brakingTime = run.exitTime = 0;
    run.crash.age += dt;
    run.speed *= Math.exp(-dt * 7);
    run.boost = Math.min(100, run.boost + dt * 4);
    if (
      !run.crash.fatal &&
      run.crash.age + 1e-8 >= RETURN_AT &&
      !run.crash.returned
    ) {
      run.crash.returned = true;
      run.lane = 0;
      run.velocity = 0;
      clearRecoveryLane(run);
    }
    if (run.crash.age + 1e-8 >= CRASH_SECONDS) {
      if (run.crash.fatal) {
        run.status = 'crashed';
        run.score = 0;
        run.speed = 0;
        return;
      }
      run.crash = null;
      run.recoveries++;
      run.health = Math.max(45, run.health);
      run.speed = 110;
      run.invulnerable = 2.2;
      notify(run, 'recovered');
    }
    return;
  }
  const previous = vehicleTime(run),
    control = controlAt(previous),
    ramp = control.phase === 'ramp',
    guided = control.kind === 'automatic',
    sailing = control.kind === 'boat';
  if (control.kind !== run.control) {
    run.control = control.kind;
    run.controlEpoch++;
    if (sailing) {
      run.lane = 0;
      run.velocity = 0;
      run.speed = boatState(previous).speed;
    } else if (control.kind === 'car') run.speed = 175;
  }
  // Hold the brake through service, including after entry clears held gestures.
  if (run.club?.servicing) input = { brake: true };
  const steer = guided ? 0 : clamp(Number(input.steer) || 0, -1, 1);
  const driving = control.kind === 'car' && !ramp;
  const parts = driving ? run.build.parts : null;
  // Keep boosts and reserves for the road. The ramp follows the car's
  // throttle and steering until it reaches the parking marks on the deck.
  advanceChain(run, input.brake || ramp, dt);
  const slingshot = driving && !input.brake && run.duel?.burst > 0;
  const freeBoost = slingshot || run.chain.active;
  const throttle = Boolean(input.boost) && !guided && !ramp && !input.brake;
  if (
    driving &&
    throttle &&
    !freeBoost &&
    run.boost === 0 &&
    run.tank.charge === 2
  ) {
    run.boost = run.tank.capacity;
    run.tank.charge = 0;
    run.tank.used = true;
  }
  if (driving && input.brake) {
    run.brakingTime += dt;
    run.exitTime = 0;
  } else {
    if (driving && run.brakingTime >= 0.35 && run.speed < 260)
      run.exitTime = 1.25;
    else run.exitTime = driving ? Math.max(0, run.exitTime - dt) : 0;
    run.brakingTime = 0;
  }
  const launching = run.exitTime > 0 && run.build.specialty === 'launch';
  const boosting = throttle && !freeBoost && run.boost > 0;
  run.boosting = driving && throttle && (freeBoost || run.boost > 0);
  const motor = run.build.engine ?? ENGINES.stock;
  let targetSpeed = driving ? motor.cruise : ENGINES.stock.cruise;
  if (ramp) targetSpeed = input.brake ? 0 : 340;
  else if (guided) {
    if (control.phase === 'docking') targetSpeed = boatState(previous).speed;
  } else if (sailing) targetSpeed = input.brake ? 0 : boosting ? 42.5 : 29;
  else if (freeBoost)
    targetSpeed = slingshot ? slingshotSpeed(motor.boost) : motor.boost + 40;
  else if (input.brake) targetSpeed = 125;
  else if (boosting) targetSpeed = motor.boost;
  else if (launching) targetSpeed = motor.cruise + 55;
  const exitResponse =
    run.exitTime > 0
      ? 0.36 * tuningPower(run.build.acceleration) + (launching ? 0.85 : 0)
      : 0;
  // A taller ratio already raises the target in the acceleration curve.
  // Normalize its launch force so a speed gain doesn't also add torque.
  const acceleration =
    (1 + (parts?.acceleration ?? 0) / 100) /
    (1 + (parts?.speedPercent ?? 0) / 100);
  const response =
    run.speed < targetSpeed
      ? ((freeBoost ? 3 : 0.95) + exitResponse) * acceleration
      : driving && input.brake
        ? 3 * (1 + (brakeBonus(run.build.brakes) + (parts?.braking ?? 0)) / 100)
        : 3;
  run.speed += (targetSpeed - run.speed) * (1 - Math.exp(-response * dt));
  if (targetSpeed === 0 && run.speed < 0.1) run.speed = 0;
  const drain = boostDrain(driving ? run.build.acceleration : 0);
  const recovery = boostRecovery(driving ? run.build.recharge : 0);
  run.boost = clamp(run.boost + dt * (boosting ? -drain : recovery), 0, 100);
  const road = run.voyage
    ? null
    : sceneForStage(cityIndexAt(previous), run.routeChoices);
  const grip = ramp
    ? 2.25 * (run.speed / 340)
    : sailing
      ? 1.8
      : road?.type === 'mountain'
        ? 2.25
        : 2.8;
  const oldLane = run.lane;
  const reversing = steer * run.velocity < 0;
  const steeringResponse = driving
    ? (9 +
        (run.build.id === 'sprint' ? 4 : 0) +
        2.5 * tuningPower(run.build.steering) +
        (reversing && run.build.specialty === 'slalom' ? 15 : 0)) *
      (1 + (parts?.steering ?? 0) / 100)
    : sailing
      ? 3.5
      : 9;
  run.velocity +=
    (steer * grip - run.velocity) * (1 - Math.exp(-steeringResponse * dt));
  // A car on the shoulder rejoins the marked lane as the road narrows.
  const limit = ramp
    ? Math.max(1, Math.abs(oldLane) - 1.1 * dt)
    : sailing
      ? 1.6
      : 2.1;
  run.lane = clamp(run.lane + run.velocity * dt, -limit, limit);
  if (
    (sailing || ramp) &&
    Math.abs(run.lane) === limit &&
    Math.sign(run.velocity) === Math.sign(run.lane)
  )
    run.velocity = 0;
  run.boatYaw +=
    ((sailing ? clamp(run.velocity * 0.12, -0.22, 0.22) : 0) - run.boatYaw) *
    (1 - Math.exp(-4 * dt));
  if (guided) {
    run.lane *= Math.exp(-dt * 4);
    run.velocity *= Math.exp(-dt * 4);
  }
  const pace = driving ? NAV.routePace(previous, run.routeChoices) : 1;
  const link = driving ? roadLink(run, road, previous) : undefined;
  const rate = guided ? (run.voyage ? 2 : 1) : (run.speed / 340) * pace;
  const progress = Math.min(
    run.voyage ? ferry.end : (run.japan?.end ?? END),
    sailing
      ? advanceBoat(previous, run.speed, dt)
      : stageTime(roadTime(previous, link) + dt * rate, link),
  );
  run.score += dt * (guided ? 2 : sailing ? run.speed / 14.5 : run.speed / 34);
  if (run.voyage) {
    run.voyage.time = progress;
    if (sailing) collectHearts(run, waterHearts, previous, oldLane);
    if (progress === ferry.end) {
      run.voyage = null;
      run.control = 'car';
      run.controlEpoch++;
      run.lane = run.velocity = run.cameraLane = run.boatYaw = 0;
      run.speed = 175;
      run.collected.clear();
    }
    return;
  }
  run.progress = progress;
  advanceTraffic(run, dt, previous);
  if (!guided && !sailing) {
    NAV.updateRouteChoice(run, previous);
    updateExit(run, road);
  }
  // A fixed step may straddle a checkpoint. Never run the old city's
  // activity on the new road while the checkpoint is being settled.
  const club =
    run.club?.index === road.index && control.phase === 'road'
      ? run.club
      : null;
  const frame = (club || run.japan) && {
    previous,
    road,
    control,
    dt,
    pace,
    input,
    heart: false,
    pass: false,
    won: null,
  };
  if (driving) {
    club?.activity.beforeTraffic?.(run, frame);
    if (!run.trial && steer && Math.round(oldLane) !== Math.round(run.lane))
      run.chain.movedAt = run.elapsed;
    if (Math.abs(run.lane) > 1.32) {
      breakChain(run);
      run.speed *= Math.exp(-dt * 0.65 * (1 + (parts?.shoulder ?? 0) / 100));
      if (Math.abs(run.lane) > 1.65)
        run.health = Math.max(0, run.health - dt * 6);
      run.combo = 0;
    }
    const passed = club?.passes;
    const contact =
      previous < 630 && !run.airborne ? resolveTraffic(run, previous) : '';
    if (club) frame.pass = club.passes > passed;
    if (contact) notify(run, contact);
    if (run.health <= 0) {
      rollover(run, 'impact');
      return;
    }
    if (Math.abs(run.lane) >= ROLL_LIMIT && run.speed >= 30) {
      rollover(run, 'offroad');
      return;
    }
  }
  if (!guided && !run.airborne) {
    collectHearts(run, pickupsFor(run, road, link), previous, oldLane, frame);
  }
  const victory = run.rivalVictory;
  if (!club?.activity.beforeRival?.(run, frame))
    stepRival(run, road, control, pace, dt);
  if (run.duel?.impactAt === run.elapsed) {
    breakChain(run);
  } else if (run.rivalVictory !== victory) {
    chargeChain(run, 'rival');
    if (frame) frame.won = run.rivalVictory;
    if (club) club.win = run.rivalVictory;
  }
  if (club) club.activity.tick?.(run, frame);
  if (run.japan) run.japan.controls.tick(run, frame);
  if (run.health <= 0 && !guided && !sailing) {
    rollover(run, 'impact');
    return;
  }
  const checkpoint = cityIndexAt(run.progress);
  const atEnd = run.progress >= (run.japan?.end ?? END);
  if (!atEnd && checkpoint <= run.checkpoint) return;
  // Regional finish lines still lead into a new city during a continuous drive.
  // Only a genuine regional finish earns the bonus, never the return leg.
  const onward = !atEnd || (run.drive && connection(run, road));
  if (atEnd) {
    run.status = 'finished';
    if (!onward) run.speed = 0;
  }
  if (onward) {
    run.health = Math.min(100, run.health + 12);
    notify(run, 'checkpoint');
  }
  run.score += atEnd && !run.japan?.connector ? 2000 : 300;
  finishCity(run);
  if (!atEnd) {
    while (run.ledger.cities.length < checkpoint) run.ledger.cities.push(null);
    run.checkpoint = checkpoint;
    if (!run.trial) run.chain.event = cityEvent(cityAt(run));
    run.duel = null;
  }
  if (run.trial && checkpoint === trialFinish) run.status = 'trialComplete';
  else if (
    onward &&
    run.tank.tune === 'touring' &&
    controlAt(run.progress).kind === 'car'
  )
    chargeTank(run.tank);
}

// Settle the road we just drove before changing the scenery and stage clock.
// The same car, input, trip clock and earned resources carry across the join.
export function advanceDrive(run, japan) {
  const result = run.checkpointResult;
  const target = connection(run, result);
  run.turn = null;
  run.exitSign = null;
  if (run.drive) {
    const { name, score, time } = result;
    run.drive.meter = journeyProgress(
      run,
      result.index,
      SCENES[result.index].end,
    );
    run.drive.completed++;
    run.drive.rows.push({ name, score, time });
  }
  if (!target) return;
  if (!run.drive) {
    const rows = [];
    const { earlierTime, earlierScore, cities } = run.ledger;
    if (earlierTime || earlierScore)
      rows.push({
        name: 'EARLIER SAVE',
        time: earlierTime,
        score: earlierScore,
      });
    for (const row of cities)
      if (row)
        rows.push({
          name: sceneForStage(row.index, run.routeChoices).name,
          score: row.score,
          time: row.time,
        });
    run.drive = {
      rows,
      completed: result.index + 1,
      meter: SCENES[result.index].end,
    };
  }
  run.drive.path = target.path;
  // A shared stretch still uses the same road clock and traffic. Only
  // switch maps at the actual connection, not at its direction sign.
  if (!target.region && !run.japan && target.index === result.index + 1) return;
  run.routeChoices = {};
  run.routePreview = run.routeEvent = run.duel = null;
  run.japan = run.japanLeg = null;
  run.traffic = new Map();
  run.resolved.clear();
  run.collected.clear();
  run.checkpoint = target.index;
  run.progress = SCENES[target.index].start;
  run.ledger = restoreResults(null, target.index, run.elapsed, run.score);
  run.chain.event = cityEvent(target.name);
  run.status = 'running';
  run.showEndingResults = true;
  run.endingElapsed = 0;
  run.control = 'car';
  attachRoad(run, japan);
  if (target.crossing) board(run, target.crossing);
  return target.crossing;
}
