import { clamp, SCENES, NAV } from './route.js';
import {
  TRAFFIC,
  random,
  advanceTraffic,
  resolveTraffic,
  clearRecoveryLane,
} from './traffic.js';
import { ROLL_LIMIT, RETURN_AT, CRASH_SECONDS } from './crash.js';

export const END = 718;
export const SAVE_KEY = 'gyaruinthemix.happy.journey.v1';
export const BEST_KEY = 'gyaruinthemix.happy.best.v1';
const rng = random(0xa116ee);
export const PICKUPS = [];
for (let time = 3, id = 0; time < 628; time += 2.35, id++) {
  const lane = Math.floor(rng() * 3) - 1;
  if (
    TRAFFIC.some((o) => o.lane === lane && Math.abs(o.passTime - time) < 0.65)
  )
    continue;
  PICKUPS.push({ id, time, lane });
}

export function createRun(save) {
  const checkpoint = validSave(save) ? save.checkpoint : 0;
  return {
    status: 'ready',
    progress: checkpoint * 30,
    elapsed: validSave(save) ? save.elapsed : 0,
    checkpoint,
    lane: 0,
    velocity: 0,
    speed: 0,
    boost: 100,
    health: validSave(save) ? Math.max(55, save.health) : 100,
    score: validSave(save) ? save.score : 0,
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
    save.score <= 10000000 &&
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
  return PICKUPS.filter((o) => !run.collected.has(o.id))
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
  let left = Math.min(dt, 0.25);
  while (left > 1e-8 && run.status === 'running') {
    const h = Math.min(left, 1 / 120);
    tick(run, frameInput, h);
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
    guided = previous >= 630;
  const steer = guided ? 0 : clamp(Number(input.steer) || 0, -1, 1);
  const boosting =
    Boolean(input.boost) && run.boost > 0 && !guided && !input.brake;
  const targetSpeed = guided ? 340 : input.brake ? 125 : boosting ? 425 : 340;
  const response = run.speed < targetSpeed ? 0.95 : 3;
  run.speed += (targetSpeed - run.speed) * (1 - Math.exp(-response * dt));
  run.boost = clamp(run.boost + dt * (boosting ? -27 : 9), 0, 100);
  const road = SCENES[Math.min(23, Math.floor(previous / 30))];
  const grip = road.type === 'mountain' ? 2.25 : 2.8;
  const oldLane = run.lane;
  run.velocity += (steer * grip - run.velocity) * (1 - Math.exp(-9 * dt));
  run.lane = clamp(run.lane + run.velocity * dt, -2.1, 2.1);
  if (guided) {
    run.lane *= Math.exp(-dt * 4);
    run.velocity *= Math.exp(-dt * 4);
  }
  run.progress = Math.min(END, previous + dt * (guided ? 1 : run.speed / 340));
  run.score += dt * (guided ? 2 : run.speed / 34);
  if (!guided) {
    if (Math.abs(run.lane) > 1.32) {
      run.speed *= Math.exp(-dt * 0.65);
      if (Math.abs(run.lane) > 1.65)
        run.health = Math.max(0, run.health - dt * 6);
      run.combo = 0;
    }
    const contact = resolveTraffic(run, previous);
    if (contact) notify(run, contact);
    if (Math.abs(run.lane) >= ROLL_LIMIT && run.speed >= 30) {
      rollover(run, 'offroad');
      return;
    }
    for (const o of PICKUPS) {
      if (run.collected.has(o.id) || o.time < previous || o.time > run.progress)
        continue;
      const u = (o.time - previous) / (run.progress - previous || 1);
      if (Math.abs(oldLane + (run.lane - oldLane) * u - o.lane) < 0.48) {
        run.collected.add(o.id);
        run.hearts++;
        run.combo++;
        run.score += 100 + Math.min(10, run.combo) * 25;
        run.boost = Math.min(100, run.boost + 8);
        notify(run, 'heart');
      }
    }
  }
  const checkpoint = Math.min(23, Math.floor(run.progress / 30));
  if (checkpoint > run.checkpoint) {
    run.checkpoint = checkpoint;
    run.health = Math.min(100, run.health + 12);
    run.score += 300;
    notify(run, 'checkpoint');
  }
  if (run.health <= 0 && !guided) rollover(run, 'impact');
  else if (run.progress >= END) {
    run.status = 'finished';
    run.speed = 0;
    run.score += 2000;
  }
}
