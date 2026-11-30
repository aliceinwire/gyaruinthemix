import { clamp, SCENES, NAV } from './route.js';
import {
  TRAFFIC,
  random,
  advanceTraffic,
  resolveTraffic,
  clearRecoveryLane,
} from './traffic.js';
import { ROLL_LIMIT, RETURN_AT, CRASH_SECONDS } from './crash.js';
import { controlAt, advanceBoat } from './controls.js';
import { state as boatState } from './boat.js';
import { restoreResults, completeCity } from './results.js';

export const END = 718;
export const SAVE_KEY = 'gyaruinthemix.happy.journey.v1';
export const BEST_KEY = 'gyaruinthemix.happy.best.v1';
const rng = random(0xa116ee);
export const PICKUPS = [];
for (let time = 3, id = 0; time < 706; time += 2.35, id++) {
  const control = controlAt(time);
  if (
    control.kind === 'automatic' ||
    controlAt(time - 0.8).kind !== control.kind ||
    controlAt(time + 0.8).kind !== control.kind
  )
    continue;
  const lane = Math.floor(rng() * 3) - 1;
  if (
    TRAFFIC.some((o) => o.lane === lane && Math.abs(o.passTime - time) < 0.65)
  )
    continue;
  PICKUPS.push({ id, time, lane, mode: control.kind });
}

export function createRun(save) {
  const checkpoint = validSave(save) ? save.checkpoint : 0;
  const elapsed = validSave(save) ? save.elapsed : 0,
    score = validSave(save) ? save.score : 0;
  return {
    status: 'ready',
    progress: checkpoint * 30,
    elapsed,
    checkpoint,
    lane: 0,
    velocity: 0,
    speed: 0,
    boost: 100,
    health: validSave(save) ? Math.max(55, save.health) : 100,
    score,
    ledger: restoreResults(
      validSave(save) ? save : null,
      checkpoint,
      elapsed,
      score,
    ),
    checkpointResult: null,
    endingElapsed: 0,
    showEndingResults: true,
    control: controlAt(checkpoint * 30).kind,
    controlEpoch: 0,
    boatYaw: 0,
    combo: 0,
    hearts: validSave(save) ? save.hearts : 0,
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
}
export function validSave(save) {
  return (
    save?.version === 1 &&
    Number.isInteger(save.checkpoint) &&
    save.checkpoint >= 0 &&
    save.checkpoint < 24 &&
    ['score', 'health', 'hearts', 'elapsed'].every(
      (k) => Number.isFinite(save[k]) && save[k] >= 0,
    ) &&
    save.score <= Number.MAX_SAFE_INTEGER &&
    save.health <= 100 &&
    save.hearts <= 1000 &&
    save.elapsed < 86400
  );
}
export function snapshot(run) {
  return {
    version: 1,
    checkpoint: run.checkpoint,
    score: Math.floor(run.score),
    health: Math.round(run.health),
    hearts: run.hearts,
    elapsed: run.elapsed,
    ledger: structuredClone(run.ledger),
  };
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
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(snapshot(run)));
    return true;
  } catch {
    return false;
  }
}
export function cityAt(run) {
  const scene = SCENES[Math.min(23, Math.floor(run.progress / 30))];
  return NAV.cityAt(run.progress, scene.name);
}
export function visiblePickups(run) {
  return PICKUPS.filter(
    (o) => !run.collected.has(o.id) && o.mode === controlAt(run.progress).kind,
  )
    .map((o) => ({ ...o, z: 22 + 170 * (o.time - run.progress) }))
    .filter((o) => o.z > 12 && o.z < 650);
}
function notify(run, event) {
  run.event = event;
  run.eventTime = 2.5;
}
function rollover(run, cause) {
  run.crash = {
    age: 0,
    direction: Math.sign(run.lane) || Math.sign(run.velocity) || 1,
    cause,
    returned: false,
  };
  run.combo = 0;
  run.score = Math.max(0, run.score - 150);
  if (cause === 'offroad') run.health = Math.max(0, run.health - 24);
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
    tick(run, run.controlEpoch === initialEpoch ? frameInput : {}, h);
    left -= h;
  }
}
function tick(run, input, dt) {
  run.elapsed += dt;
  run.invulnerable = Math.max(0, run.invulnerable - dt);
  run.collision = Math.max(0, run.collision - dt);
  run.eventTime = Math.max(0, run.eventTime - dt);
  advanceTraffic(run, dt);
  run.cameraLane += (run.lane - run.cameraLane) * (1 - Math.exp(-7 * dt));
  if (run.crash) {
    run.crash.age += dt;
    run.speed *= Math.exp(-dt * 7);
    run.boost = Math.min(100, run.boost + dt * 4);
    if (run.crash.age + 1e-8 >= RETURN_AT && !run.crash.returned) {
      run.crash.returned = true;
      run.lane = 0;
      run.velocity = 0;
      clearRecoveryLane(run);
    }
    if (run.crash.age + 1e-8 >= CRASH_SECONDS) {
      run.crash = null;
      run.recoveries++;
      run.health = Math.max(45, run.health);
      run.speed = 110;
      run.invulnerable = 2.2;
      notify(run, 'recovered');
    }
    return;
  }
  const previous = run.progress,
    control = controlAt(previous),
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
  const steer = guided ? 0 : clamp(Number(input.steer) || 0, -1, 1);
  const boosting =
    Boolean(input.boost) && run.boost > 0 && !guided && !input.brake;
  const targetSpeed = guided
    ? control.phase === 'docking'
      ? boatState(previous).speed
      : 340
    : sailing
      ? input.brake
        ? 0
        : boosting
          ? 42.5
          : 29
      : input.brake
        ? 125
        : boosting
          ? 425
          : 340;
  const response = run.speed < targetSpeed ? 0.95 : 3;
  run.speed += (targetSpeed - run.speed) * (1 - Math.exp(-response * dt));
  run.boost = clamp(run.boost + dt * (boosting ? -27 : 9), 0, 100);
  const road = SCENES[Math.min(23, Math.floor(previous / 30))];
  const grip = sailing ? 1.8 : road.type === 'mountain' ? 2.25 : 2.8;
  const oldLane = run.lane;
  run.velocity +=
    (steer * grip - run.velocity) * (1 - Math.exp(-(sailing ? 3.5 : 9) * dt));
  run.lane = clamp(
    run.lane + run.velocity * dt,
    sailing ? -1.6 : -2.1,
    sailing ? 1.6 : 2.1,
  );
  if (
    sailing &&
    Math.abs(run.lane) === 1.6 &&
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
  run.progress = Math.min(
    END,
    sailing
      ? advanceBoat(previous, run.speed, dt)
      : previous + dt * (guided ? 1 : run.speed / 340),
  );
  run.score += dt * (guided ? 2 : sailing ? run.speed / 14.5 : run.speed / 34);
  if (!guided && !sailing) {
    if (Math.abs(run.lane) > 1.32) {
      run.speed *= Math.exp(-dt * 0.65);
      if (Math.abs(run.lane) > 1.65)
        run.health = Math.max(0, run.health - dt * 6);
      run.combo = 0;
    }
    const contact = previous < 630 ? resolveTraffic(run, previous) : '';
    if (contact) notify(run, contact);
    if (Math.abs(run.lane) >= ROLL_LIMIT && run.speed >= 30) {
      rollover(run, 'offroad');
      return;
    }
  }
  if (!guided) {
    for (const o of PICKUPS) {
      if (run.collected.has(o.id) || o.time < previous || o.time > run.progress)
        continue;
      const u = (o.time - previous) / (run.progress - previous || 1);
      if (Math.abs(oldLane + (run.lane - oldLane) * u - o.lane) < 0.48) {
        run.collected.add(o.id);
        run.hearts++;
        run.combo++;
        run.score += 100 + run.combo * 25;
        run.boost = Math.min(100, run.boost + 8);
        notify(run, 'heart');
      }
    }
  }
  const checkpoint = Math.min(23, Math.floor(run.progress / 30));
  if (checkpoint > run.checkpoint) {
    run.health = Math.min(100, run.health + 12);
    run.score += 300;
    completeCity(run);
    while (run.ledger.cities.length < checkpoint) run.ledger.cities.push(null);
    run.checkpoint = checkpoint;
    notify(run, 'checkpoint');
  }
  if (run.health <= 0 && !guided && !sailing) rollover(run, 'impact');
  else if (run.progress >= END) {
    run.status = 'finished';
    run.speed = 0;
    run.score += 2000;
    completeCity(run);
  }
}
